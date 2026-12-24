import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocsFromServer,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AnswerClosedError, answersId, isRoomCode, SameTitleError, SignInError } from '../types.js';
import { createClock, startTimer } from '../clock.js';
import { throttle } from '../throttle.js';
import { collectEnglish, englishOf, mergeEnglish, originalOf } from '../english.js';
import { findSameTitle } from '../titles.js';
import { USE_EMULATOR } from '../../firebase-config.js';
import { studentDb, teacherClient } from './client.js';
import { createRetry } from './connection.js';
import {
  LOBBY,
  PRESENT,
  parseAnswer,
  parseEnglish,
  parseHidden,
  parseLibrary,
  parseQuestion,
  parseRoom,
} from './parse.js';
import { studentId } from './student-id.js';

const CODE_ATTEMPTS = 20;
/** 한 번에 묶어 쓸 수 있는 문서 수(500)보다 작게 */
const BATCH_SIZE = 400;
/** 답이 한꺼번에 들어와도 화면은 1초에 두 번까지만 다시 그린다. */
const ANSWER_INTERVAL = 500;

const roomRef = (db, code) => doc(db, 'rooms', code);
const questionsRef = (db, code) => collection(db, 'rooms', code, 'questions');
const answersRef = (db, code, questionId) =>
  collection(db, 'rooms', code, 'questions', questionId, 'answers');

/** 새로고침해도 알아낸 시계 차이를 이어 쓴다. */
function roomClock(code) {
  const key = `classlive:clock:${code}`;
  let saved = null;
  try {
    saved = sessionStorage.getItem(key);
  } catch {
    // 저장이 막힌 브라우저에서는 새로 어림한다.
  }
  return createClock(saved === null ? null : Number(saved), (shift) => {
    try {
      sessionStorage.setItem(key, String(shift));
    } catch {
      // 위와 같다.
    }
  });
}

/** 시계가 다른 기기가 남은 시간을 맞출 수 있게 쓴 시각을 함께 적는다. */
const timerFields = (timer) => timer && { ...timer, at: Date.now() };

// 구글 주소에서 받는 파일마다 FirebaseError가 따로 들어 있어 instanceof로는 가릴 수 없다.
const errorCode = (error) => error?.code ?? '';

function subscribeRoom(db, code, onChange, allowed = () => true) {
  const retry = createRetry(db);
  const clock = roomClock(code);
  /** 바로 앞까지 연결되어 있었다. 그러면 지금 온 내용은 방금 쓴 것이다. */
  let following = false;
  const stop = onSnapshot(
    roomRef(db, code),
    // 내용이 그대로여도 연결이 끊기고 이어진 것을 알기 위해 받는다. 읽기 횟수는 늘지 않는다.
    { includeMetadataChanges: true },
    (snapshot) => {
      const data = snapshot.data();
      const stale = snapshot.metadata.fromCache;
      retry(stale);
      const justArrived = following && !stale;
      following = !stale;
      if (data && allowed(data)) {
        const room = parseRoom(code, data, (writtenAt) => clock(writtenAt, justArrived));
        onChange({ status: 'ready', room, stale });
      }
      // 서버에 닿지 못해 비어 있는 것과 정말 없는 방을 구분한다.
      else if (!data && stale) onChange({ status: 'offline' });
      else onChange({ status: 'missing' });
    },
    () => {
      retry(false);
      onChange({ status: 'error' });
    },
  );
  return () => {
    retry(false);
    stop();
  };
}

/** 서버가 저장한 내용이 화면 구독까지 돌아올 때를 기다린다. */
function settled(ref) {
  return new Promise((resolve, reject) => {
    const stop = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.hasPendingWrites) return;
        resolve();
        // 첫 알림이 구독 함수가 돌아오기 전에 올 수 있어 한 박자 뒤에 끊는다.
        queueMicrotask(() => stop());
      },
      reject,
    );
  });
}

/** 다음 번호를 짐작할 수 없게 암호용 난수로 뽑는다. */
const randomCode = () => String(100_000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900_000));

/** 문서를 여러 묶음으로 나눠 차례로 처리한다. */
async function inBatches(db, refs, apply) {
  for (let i = 0; i < refs.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + BATCH_SIZE)) apply(batch, ref);
    await batch.commit();
  }
}

/** 서버에 있는 답을 모두 지운다. 이 기기에 남은 목록만 보고 지우면 빠지는 답이 생긴다. */
async function deleteAnswers(db, code, questionId) {
  const answers = await getDocsFromServer(answersRef(db, code, questionId));
  await inBatches(
    db,
    answers.docs.map((answer) => answer.ref),
    (batch, ref) => batch.delete(ref),
  );
}

/** 새 답이 들어오지 않게 진행 중인 문제부터 내린 뒤, 모든 문제의 답을 지운다. */
async function deleteAllAnswers(db, code) {
  await updateDoc(roomRef(db, code), { live: null });
  const questions = await getDocsFromServer(questionsRef(db, code));
  const places = [LOBBY.questionId, ...questions.docs.map((question) => question.id)];
  for (const place of places) await deleteAnswers(db, code, place);
  return questions.docs.map((question) => question.ref);
}

/** 저장할 항목만 고른다. 영어로 보고 있어도 원문을 저장한다. */
const draftFields = (draft) => ({
  type: draft.type,
  ...originalOf(draft),
  answer: draft.answer,
  samples: draft.samples,
  seconds: draft.seconds,
  english: collectEnglish(draft),
});

/** 학생에게 보낼 문제. 영어가 있으면 함께 보내고 어느 쪽을 볼지는 휴대폰이 고른다. */
const liveBody = (question) => ({
  type: question.type,
  ...originalOf(question),
  en: englishOf(question),
});

const sameAnswers = (a, b) =>
  a.type === b.type &&
  // 척도의 보기는 1점과 5점의 뜻이라 바꿔도 받은 점수는 그대로다.
  (a.type !== 'choice' || JSON.stringify(originalOf(a).options) === JSON.stringify(originalOf(b).options));

function teacherUid() {
  const uid = teacherClient().auth.currentUser?.uid;
  if (!uid) throw new Error('teacher is signed out');
  return uid;
}

/**
 * 선생님의 보관함. 학생이 들어올 수 없는 이름의 방을 하나 두고 그 `questions`에 저장한다.
 * 방의 문제는 방 주인만 읽고 쓸 수 있으므로 보안 규칙을 바꾸지 않아도 남에게 보이지 않는다.
 * 방 문서 자체는 누구나 읽을 수 있으니 거기에는 아무 내용도 쓰지 않는다.
 */
const libraryCode = (uid) => `library-${uid}`;
const libraryRef = (db, uid) => questionsRef(db, libraryCode(uid));
const roomEntryId = (code) => `room-${code}`;

const openLibraries = new Map();
/** 규칙이 방 주인을 확인하므로, 보관함을 읽거나 쓰기 전에 방 문서가 있어야 한다. */
async function openLibrary() {
  const { db } = teacherClient();
  const uid = teacherUid();
  let opening = openLibraries.get(uid);
  if (!opening) {
    opening = (async () => {
      const ref = roomRef(db, libraryCode(uid));
      if (!(await getDoc(ref)).exists()) await setDoc(ref, { ownerUid: uid, title: '', live: null });
    })();
    openLibraries.set(uid, opening);
    opening.catch(() => openLibraries.delete(uid));
  }
  await opening;
  return { db, uid, library: libraryRef(db, uid) };
}

/** 방의 문제 목록 끝에 순서대로 더한다. id가 있으면 그대로 써서 다른 분반의 같은 문제와 견줄 수 있게 한다. */
function putQuestions(batch, db, code, drafts) {
  const now = Date.now();
  drafts.forEach((draft, index) => {
    const ref = draft.id ? doc(questionsRef(db, code), draft.id) : doc(questionsRef(db, code));
    batch.set(ref, { order: now + index, ...draftFields(draft) });
  });
}

async function readQuestions(db, code) {
  const questions = await getDocsFromServer(questionsRef(db, code));
  return parseQuestions(questions.docs);
}

const parseQuestions = (docs) =>
  docs
    .map((question) => parseQuestion(question.id, question.data()))
    .filter((question) => question !== null)
    .sort((a, b) => a.order - b.order);

/** 참여한 학생 수. 입장 표시와 문제마다 남은 표시 가운데 가장 많은 것을 쓴다. */
async function countJoined(db, code) {
  const questions = await readQuestions(db, code);
  const places = [
    LOBBY.questionId,
    ...questions.filter(({ asked }) => asked).map(({ id }) => id),
    ...questions.filter(({ revoted }) => revoted).map(({ id }) => answersId(id, 2)),
  ];
  const counts = await Promise.all(
    places.map(async (place) => (await getCountFromServer(answersRef(db, code, place))).data().count),
  );
  return Math.max(...counts);
}

/** 문제를 더하거나 뺀 뒤 방 목록에 적힌 문제 수를 맞춘다. 목록에 없는 방이면 그대로 둔다. */
async function updateSize(code) {
  const { db, library } = await openLibrary();
  const size = (await readQuestions(db, code)).length;
  const entry = doc(library, roomEntryId(code));
  if ((await getDoc(entry)).exists()) await updateDoc(entry, { size });
}

/** 쓰이지 않는 번호로 방을 만들고 문제를 넣은 뒤 방 목록에 올린다. */
async function makeRoom({ title, settings, setId, name }, questions) {
  const { db, uid: ownerUid, library } = await openLibrary();
  for (let i = 0; i < CODE_ATTEMPTS; i++) {
    const code = randomCode();
    const ref = roomRef(db, code);
    const created = await runTransaction(db, async (transaction) => {
      if ((await transaction.get(ref)).exists()) return false;
      transaction.set(ref, { ownerUid, title, settings, entry: 'open', live: LOBBY });
      return true;
    });
    if (!created) continue;
    try {
      // 규칙이 방 주인을 확인하므로 방을 만든 다음에 문제를 넣는다.
      const batch = writeBatch(db);
      putQuestions(batch, db, code, questions);
      // 방 문서는 누구나 읽을 수 있어, 분반 이름 같은 정보는 선생님만 읽는 목록에 적는다.
      batch.set(doc(library, roomEntryId(code)), {
        kind: 'room',
        code,
        title,
        name,
        setId: setId ?? code,
        state: 'open',
        size: questions.length,
        order: Date.now(),
      });
      await batch.commit();
    } catch (error) {
      // 문제가 빠진 방을 남기지 않는다.
      await deleteDoc(ref).catch(() => {});
      throw error;
    }
    return code;
  }
  throw new Error('no free room code');
}

/** 방 목록. 최근에 연 것부터 */
async function readRooms() {
  const { library } = await openLibrary();
  const entries = await getDocsFromServer(query(library, where('kind', '==', 'room')));
  const { rooms } = parseLibrary(entries.docs.map((entry) => ({ id: entry.id, data: entry.data() })));
  return rooms;
}

/** 방 목록에서 같은 문제로 연 방들. 먼저 연 것부터 */
const readSet = async (setId) => (await readRooms()).filter((room) => room.setId === setId).reverse();

export function createFirebaseBackend() {
  return {
    /** 연습용 저장소와 구별하는 이름 */
    name: 'saved',

    watchRoom(code, onChange) {
      if (!isRoomCode(code)) {
        onChange({ status: 'missing' });
        return () => {};
      }
      return subscribeRoom(studentDb(), code, onChange);
    },

    watchMyAnswer(code, questionId, onChange) {
      return onSnapshot(
        doc(answersRef(studentDb(), code, questionId), studentId(code)),
        { includeMetadataChanges: true },
        (snapshot) => {
          // 서버가 확인하기 전의 값은 "제출됨"으로 보이면 안 된다.
          if (snapshot.metadata.hasPendingWrites) return;
          if (!snapshot.exists() && snapshot.metadata.fromCache) return;
          onChange(parseAnswer(snapshot.data()));
        },
        () => onChange(null),
      );
    },

    async markJoined(code) {
      const ref = doc(answersRef(studentDb(), code, LOBBY.questionId), studentId(code));
      await setDoc(ref, { value: PRESENT, at: serverTimestamp() });
    },

    async markPresent(code, questionId) {
      const db = studentDb();
      const ref = doc(answersRef(db, code, questionId), studentId(code));
      // 같은 휴대폰의 다른 탭에서 낸 답을 덮어쓰지 않도록 없을 때만 쓴다.
      await runTransaction(db, async (transaction) => {
        if ((await transaction.get(ref)).exists()) return;
        transaction.set(ref, { value: PRESENT, at: serverTimestamp() });
      });
    },

    async submitAnswer(code, questionId, value) {
      const ref = doc(answersRef(studentDb(), code, questionId), studentId(code));
      try {
        await setDoc(ref, { value, at: serverTimestamp() });
      } catch (error) {
        // 규칙은 마감된 문제와 지나간 문제의 답을 거부한다.
        if (errorCode(error) === 'permission-denied') throw new AnswerClosedError();
        throw error;
      }
      await settled(ref);
    },

    watchTeacher(onChange) {
      return onAuthStateChanged(teacherClient().auth, (user) =>
        onChange({ status: user ? 'signedIn' : 'signedOut' }),
      );
    },

    async signInTeacher() {
      const { auth } = teacherClient();
      try {
        if (USE_EMULATOR) {
          // 가상 서버는 구글 창 없이 시험용 계정을 받아 준다.
          const account = JSON.stringify({
            sub: 'teacher',
            email: 'teacher@example.com',
            email_verified: true,
          });
          await signInWithCredential(auth, GoogleAuthProvider.credential(account));
          return;
        }
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await signInWithPopup(auth, provider);
      } catch (error) {
        const code = errorCode(error);
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          throw new SignInError('cancelled');
        }
        if (code === 'auth/popup-blocked') throw new SignInError('popupBlocked');
        if (code === 'auth/network-request-failed') throw new SignInError('network');
        console.error(error);
        throw new SignInError('unknown');
      }
    },

    signOutTeacher: () => signOut(teacherClient().auth),

    watchLibrary(onChange, onError) {
      let stop = null;
      let cancelled = false;
      openLibrary().then(
        ({ library }) => {
          if (cancelled) return;
          stop = onSnapshot(
            library,
            (snapshot) =>
              onChange(parseLibrary(snapshot.docs.map((entry) => ({ id: entry.id, data: entry.data() })))),
            onError,
          );
        },
        () => !cancelled && onError(),
      );
      return () => {
        cancelled = true;
        stop?.();
      };
    },

    async saveLibraryQuestion(draft, id) {
      const { library } = await openLibrary();
      if (id) await updateDoc(doc(library, id), draftFields(draft));
      else await setDoc(doc(library), { kind: 'question', order: Date.now(), ...draftFields(draft) });
    },

    async saveEnglish(code, questionId, english) {
      const { db, library } = await openLibrary();
      const ref = doc(code === null ? library : questionsRef(db, code), questionId);
      await runTransaction(db, async (transaction) => {
        const data = (await transaction.get(ref)).data();
        if (!data) return;
        const saved = parseEnglish(data.english);
        const merged = mergeEnglish(saved, english);
        if (merged.length > saved.length) transaction.update(ref, { english: merged });
      });
    },

    async deleteLibraryQuestion(id) {
      const { db, library } = await openLibrary();
      const entries = await getDocsFromServer(library);
      const batch = writeBatch(db);
      batch.delete(doc(library, id));
      for (const entry of entries.docs) {
        const { kind, questionIds } = entry.data();
        if (kind === 'group' && Array.isArray(questionIds) && questionIds.includes(id)) {
          batch.update(entry.ref, { questionIds: arrayRemove(id) });
        }
      }
      await batch.commit();
    },

    async copyToLibrary(drafts) {
      const { db, library } = await openLibrary();
      const key = (question) => {
        const { text, options } = originalOf(question);
        return JSON.stringify([question.type, text, options, question.answer]);
      };
      const entries = await getDocsFromServer(library);
      const saved = parseLibrary(entries.docs.map((entry) => ({ id: entry.id, data: entry.data() })));
      const known = new Set(saved.questions.map(key));
      const added = drafts.filter((draft) => !known.has(key(draft)) && known.add(key(draft)));
      const batch = writeBatch(db);
      // 최근 것이 위에 오므로, 방에서의 순서대로 보이게 거꾸로 센다.
      const last = Date.now() + added.length;
      added.forEach((draft, index) =>
        batch.set(doc(library), { kind: 'question', order: last - index, ...draftFields(draft) }),
      );
      await batch.commit();
      return added.length;
    },

    async saveGroup({ title, questionIds }, id) {
      const { library } = await openLibrary();
      if (id) await updateDoc(doc(library, id), { title, questionIds });
      else await setDoc(doc(library), { kind: 'group', order: Date.now(), title, questionIds });
    },

    async deleteGroup(id) {
      const { library } = await openLibrary();
      await deleteDoc(doc(library, id));
    },

    async rememberRoom(code) {
      const { db, uid, library } = await openLibrary();
      const ref = doc(library, roomEntryId(code));
      const [room, entry] = await Promise.all([getDoc(roomRef(db, code)), getDoc(ref)]);
      const data = room.data();
      if (data?.ownerUid !== uid) return;
      const saved = entry.data();
      // 방의 상태는 나가거나 끝낼 때 적는다. 이미 다 적힌 방은 건드리지 않는다.
      const checked = saved?.state !== 'left' || typeof saved.finished === 'boolean';
      if (saved?.state && typeof saved.size === 'number' && checked) return;
      const { title, entry: state } = parseRoom(code, data);
      const questions = await readQuestions(db, code);
      await setDoc(
        ref,
        {
          kind: 'room',
          code,
          title,
          state: state === 'left' || state === 'ended' ? state : 'open',
          size: questions.length,
          // 모든 문제를 마치고 나간 방도 나간 방으로 적던 때의 기록을 채운다.
          ...(state === 'left' && {
            finished: questions.length > 0 && questions.every(({ asked }) => asked),
          }),
          ...(!saved && { order: Date.now() }),
        },
        { merge: true },
      );
    },

    async createRoom(title, name, questions, settings) {
      if (findSameTitle(await readRooms(), title)) throw new SameTitleError();
      // 만들어 둔 문제의 id를 쓰지 않는다. 같은 문제를 다른 방에 다시 넣어도 서로 다른 결과다.
      return makeRoom({ title, settings, name }, questions.map(draftFields));
    },

    async openCopy(setId, name) {
      const { db } = teacherClient();
      // 처음 만든 방을 본으로 쓰고, 지웠으면 그다음 것을 쓴다.
      const [original] = await readSet(setId);
      if (!original) throw new Error('no room to copy');
      const { title, settings } = parseRoom(original.code, (await getDoc(roomRef(db, original.code))).data());
      return makeRoom({ title, settings, setId, name }, await readQuestions(db, original.code));
    },

    async renameCopy(code, name) {
      const { library } = await openLibrary();
      await updateDoc(doc(library, roomEntryId(code)), { name });
    },

    async renameSet(setId, title) {
      const { db, library } = await openLibrary();
      const rooms = await readRooms();
      if (findSameTitle(rooms, title, setId)) throw new SameTitleError();
      const batch = writeBatch(db);
      for (const { code } of rooms.filter((room) => room.setId === setId)) {
        batch.update(roomRef(db, code), { title });
        batch.update(doc(library, roomEntryId(code)), { title });
      }
      await batch.commit();
    },

    async readResults(code) {
      const { db } = teacherClient();
      const all = await getDocsFromServer(questionsRef(db, code));
      const hidden = new Map(all.docs.map((question) => [question.id, parseHidden(question.data())]));
      const asked = parseQuestions(all.docs)
        .map((question, position) => ({ question, position }))
        .filter(({ question }) => question.asked);
      return Promise.all(
        asked.map(async ({ question, position }) => {
          const place = answersId(question.id, question.revoted ? 2 : 1);
          const answers = await getDocsFromServer(answersRef(db, code, place));
          return {
            question,
            position,
            values: answers.docs
              .map((answer) => parseAnswer(answer.data()))
              .filter((value) => value !== null),
            present: answers.size,
            hidden: hidden.get(place) ?? [],
          };
        }),
      );
    },

    async saveSettings(code, settings) {
      await updateDoc(roomRef(teacherClient().db, code), { settings });
    },

    async setEntry(code, entry) {
      await updateDoc(roomRef(teacherClient().db, code), { entry });
    },

    async leaveRoom(code) {
      const { db, library } = await openLibrary();
      const ref = roomRef(db, code);
      const { entry } = parseRoom(code, (await getDoc(ref)).data());
      if (entry === 'ended') return;
      // 먼저 답을 막은 뒤에 센다. 중간에 끊기면 다시 눌러 이어서 할 수 있다.
      await updateDoc(ref, { live: null, entry: 'left', ...(entry !== 'left' && { entryBefore: entry }) });
      const joined = await countJoined(db, code);
      await setDoc(
        doc(library, roomEntryId(code)),
        { state: 'left', joined, finished: false },
        { merge: true },
      );
    },

    async resumeRoom(code) {
      const { db, library } = await openLibrary();
      const ref = roomRef(db, code);
      const entry = await runTransaction(db, async (transaction) => {
        const room = (await transaction.get(ref)).data();
        if (room?.entry !== 'left') return room?.entry;
        const before = room.entryBefore === 'locked' ? 'locked' : 'open';
        transaction.update(ref, { entry: before, live: LOBBY });
        return before;
      });
      if (entry === 'ended') throw new Error('room has ended');
      await setDoc(doc(library, roomEntryId(code)), { state: 'open' }, { merge: true });
    },

    async endRoom(code) {
      const { db, library } = await openLibrary();
      // 진행 중인 문제가 없으면 보안 규칙도 새 답을 거부한다.
      await updateDoc(roomRef(db, code), { live: null, entry: 'ended' });
      const joined = await countJoined(db, code);
      await deleteAnswers(db, code, LOBBY.questionId);
      // 목록에는 기록을 다 지운 뒤에 끝났다고 적어, 중간에 끊기면 다시 끝낼 수 있게 한다.
      await setDoc(doc(library, roomEntryId(code)), { state: 'ended', joined }, { merge: true });
    },

    async openLobby(code) {
      const { db } = teacherClient();
      const ref = roomRef(db, code);
      // 그 사이 다른 기기에서 시작한 문제를 내리지 않는다.
      await runTransaction(db, async (transaction) => {
        const room = (await transaction.get(ref)).data();
        if (room?.live === null && room.entry !== 'ended' && room.entry !== 'left')
          transaction.update(ref, { live: LOBBY });
      });
    },

    watchOwnRoom(code, onChange) {
      if (!isRoomCode(code)) {
        onChange({ status: 'missing' });
        return () => {};
      }
      const uid = teacherUid();
      return subscribeRoom(teacherClient().db, code, onChange, (data) => data.ownerUid === uid);
    },

    watchJoined(code, onChange, onError) {
      const counts = throttle(onChange, ANSWER_INTERVAL);
      const stop = onSnapshot(
        answersRef(teacherClient().db, code, LOBBY.questionId),
        (snapshot) => counts.push(snapshot.size),
        onError,
      );
      return () => {
        counts.cancel();
        stop();
      };
    },

    watchAnswers(code, questionId, onChange, onError) {
      const answers = throttle(onChange, ANSWER_INTERVAL);
      const stop = onSnapshot(
        answersRef(teacherClient().db, code, questionId),
        (snapshot) =>
          answers.push({
            values: snapshot.docs
              .map((answer) => parseAnswer(answer.data()))
              .filter((value) => value !== null),
            present: snapshot.size,
          }),
        onError,
      );
      return () => {
        answers.cancel();
        stop();
      };
    },

    watchHiddenWords(code, questionId, onChange, onError) {
      return onSnapshot(
        doc(questionsRef(teacherClient().db, code), questionId),
        (snapshot) => onChange(parseHidden(snapshot.data())),
        onError,
      );
    },

    async hideWord(code, questionId, word) {
      const question = doc(questionsRef(teacherClient().db, code), questionId);
      await updateDoc(question, { hidden: arrayUnion(word) });
    },

    async showAllWords(code, questionId) {
      await updateDoc(doc(questionsRef(teacherClient().db, code), questionId), { hidden: [] });
    },

    watchQuestions(code, onChange, onError) {
      return onSnapshot(
        questionsRef(teacherClient().db, code),
        (snapshot) => onChange(parseQuestions(snapshot.docs)),
        onError,
      );
    },

    async addQuestion(code, draft) {
      const ref = doc(questionsRef(teacherClient().db, code));
      const order = Date.now();
      await setDoc(ref, { order, ...draftFields(draft) });
      await updateSize(code);
      return { id: ref.id, order, ...draftFields(draft), asked: false, revoted: false };
    },

    async addQuestions(code, drafts) {
      const { db } = teacherClient();
      const batch = writeBatch(db);
      putQuestions(batch, db, code, drafts.map(draftFields));
      await batch.commit();
      await updateSize(code);
    },

    async updateQuestion(code, question, draft) {
      const { db } = teacherClient();
      const ref = doc(questionsRef(db, code), question.id);
      if (sameAnswers(question, draft)) {
        await updateDoc(ref, draftFields(draft));
        return;
      }
      await deleteAnswers(db, code, question.id);
      await deleteAnswers(db, code, answersId(question.id, 2));
      const batch = writeBatch(db);
      batch.update(ref, {
        ...draftFields(draft),
        hidden: [],
        askedAt: deleteField(),
        revotedAt: deleteField(),
      });
      batch.delete(doc(questionsRef(db, code), answersId(question.id, 2)));
      await batch.commit();
    },

    async setSeconds(code, questionIds, seconds) {
      const { db } = teacherClient();
      const batch = writeBatch(db);
      for (const id of questionIds) batch.update(doc(questionsRef(db, code), id), { seconds });
      await batch.commit();
    },

    async deleteQuestion(code, questionId) {
      const { db } = teacherClient();
      // 문서를 지워도 그 아래 답은 남으므로 답부터 지운다.
      const ids = [questionId, answersId(questionId, 2)];
      for (const id of ids) await deleteAnswers(db, code, id);
      const batch = writeBatch(db);
      for (const id of ids) batch.delete(doc(questionsRef(db, code), id));
      await batch.commit();
      await updateSize(code);
    },

    async swapQuestions(code, a, b) {
      const { db } = teacherClient();
      const batch = writeBatch(db);
      batch.update(doc(questionsRef(db, code), a.id), { order: b.order });
      batch.update(doc(questionsRef(db, code), b.id), { order: a.order });
      await batch.commit();
    },

    async startQuestion(code, question, { showResult, once, round = 1, fresh = false }) {
      const { id, seconds } = question;
      const { db } = teacherClient();
      if (fresh) await deleteAnswers(db, code, answersId(id, round));
      const batch = writeBatch(db);
      const now = Date.now();
      batch.update(doc(questionsRef(db, code), id), {
        askedAt: now,
        ...(round === 2 && { revotedAt: now }),
      });
      const questionId = answersId(id, round);
      // 숨긴 단어를 적고, 답을 지울 때 빠뜨리지 않으려면 문서가 있어야 한다. 문제의 형식이 아니라 목록에는 없다.
      if (round === 2) {
        batch.set(doc(questionsRef(db, code), questionId), { kind: 'revote' }, { merge: true });
      }
      batch.update(roomRef(db, code), {
        // 정답은 선생님이 공개할 때만 넣는다. 방 문서는 학생이 읽기 때문이다.
        live: {
          questionId,
          ...liveBody(question),
          open: true,
          showResult,
          review: false,
          answer: null,
          once,
          shown: 'both',
          qr: false,
          timer: timerFields(startTimer(seconds)),
        },
      });
      await batch.commit();
    },

    async reviewQuestion(code, question) {
      const { id, revoted } = question;
      await updateDoc(roomRef(teacherClient().db, code), {
        live: {
          questionId: answersId(id, revoted ? 2 : 1),
          ...liveBody(question),
          open: false,
          showResult: true,
          review: true,
          answer: null,
          once: false,
          shown: 'both',
          qr: false,
          timer: null,
        },
      });
    },

    async countAnswers(code, questionId) {
      const { db } = teacherClient();
      const ids = questionId
        ? [questionId, answersId(questionId, 2)]
        : (await getDocsFromServer(questionsRef(db, code))).docs.map((question) => question.id);
      const counts = await Promise.all(
        ids.map(async (id) => {
          const answered = query(answersRef(db, code, id), where('value', '!=', PRESENT));
          return (await getCountFromServer(answered)).data().count;
        }),
      );
      return counts.reduce((sum, count) => sum + count, 0);
    },

    async clearAnswers(code) {
      const { db, library } = await openLibrary();
      const questions = await deleteAllAnswers(db, code);
      // 숨긴 단어에도 학생이 쓴 글자가 있으므로 함께 지운다.
      await inBatches(db, questions, (batch, ref) =>
        batch.update(ref, { hidden: [], askedAt: deleteField(), revotedAt: deleteField() }),
      );
      // 들어와 있는 학생이 입장 표시를 다시 남기게 한다.
      const batch = writeBatch(db);
      batch.update(roomRef(db, code), { clearedAt: Date.now() });
      batch.set(doc(library, roomEntryId(code)), { joined: 0 }, { merge: true });
      await batch.commit();
    },

    async deleteRoom(code) {
      const { db, library } = await openLibrary();
      // 지우는 동안 들어온 학생의 표시가 남지 않게 입장부터 막는다.
      await updateDoc(roomRef(db, code), { live: null, entry: 'ended' });
      const questions = await deleteAllAnswers(db, code);
      await inBatches(db, questions, (batch, ref) => batch.delete(ref));
      const batch = writeBatch(db);
      batch.delete(roomRef(db, code));
      batch.delete(doc(library, roomEntryId(code)));
      await batch.commit();
    },

    async updateLive(code, change) {
      const saved = change.timer === undefined ? change : { ...change, timer: timerFields(change.timer) };
      const fields = Object.entries(saved).map(([key, value]) => [`live.${key}`, value]);
      await updateDoc(roomRef(teacherClient().db, code), Object.fromEntries(fields));
    },

    async endQuestion(code) {
      await updateDoc(roomRef(teacherClient().db, code), { live: null });
    },
  };
}
