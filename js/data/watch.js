import { state as remembered, watched } from '../core/page.js';
import { getLang } from '../i18n/index.js';
import { collectEnglish, localize, missingEnglish } from './english.js';
import { backend } from './index.js';
import { translatorState, wantEnglish } from './translator.js';

/*
  화면이 데이터를 지켜보는 함수들. page.use로 구독하므로, 화면이 더 쓰지 않으면 저절로 끊긴다.
  store는 방을 진행하는 저장소다. 연습할 때는 가상 학생이 답하는 저장소로 바꿔 끼운다.
*/

/** 진행 중인 문제를 화면의 말로 바꾼다. */
export function localLive(live) {
  if (!live) return null;
  const { text, options, en } = live;
  // 교사 화면에서는 방에 적기 전의 번역도 바로 보인다.
  return getLang() === 'en' && en ? { ...live, ...en, original: { text, options } } : localize(live);
}

const localRoom = (state) =>
  state.status === 'ready' ? { ...state, room: { ...state.room, live: localLive(state.room.live) } } : state;

const LOADING = { status: 'loading' };

/** 학생이 보는 방 */
export const watchRoom = (page, code) =>
  localRoom(watched(page, `room/${code}`, LOADING, (set) => backend.watchRoom(code, set)).value);

/** 선생님이 만든 방 */
export const watchOwnRoom = (page, store, code) =>
  localRoom(
    watched(page, `own/${store.name}/${code}`, LOADING, (set) => store.watchOwnRoom(code, set)).value,
  );

/** undefined는 아직 읽는 중, null은 낸 답이 없음. */
export const watchMyAnswer = (page, code, questionId) =>
  watched(page, `mine/${code}/${questionId}`, undefined, (set) =>
    backend.watchMyAnswer(code, questionId, set),
  ).value;

const NO_ANSWERS = { values: [], present: 0 };

/** 한 문제에 모인 답 { values, present, failed }. present는 문제를 휴대폰에 띄운 학생 수다. */
export function watchAnswers(page, store, code, questionId) {
  const it = watched(page, `answers/${store.name}/${code}/${questionId}`, NO_ANSWERS, (set, fail) =>
    store.watchAnswers(code, questionId, set, fail),
  );
  return { ...it.value, failed: it.failed };
}

/** 지금 받는 답과, 다시 투표한 문제이면 처음 낸 답. 처음 투표뿐이면 first는 null */
export function watchRounds(page, store, code, live) {
  const now = watchAnswers(page, store, code, live.questionId);
  if (live.round !== 2) return { ...now, first: null };
  const before = watchAnswers(page, store, code, live.baseId);
  return { ...now, first: before.values, failed: now.failed || before.failed };
}

/** 입장한 학생 수. null이면 아직 읽는 중이거나 셀 수 없다. */
export function watchJoined(page, store, code) {
  const it = watched(page, `joined/${store.name}/${code}`, null, (set, fail) =>
    store.watchJoined(code, set, fail),
  );
  return it.failed ? null : it.value;
}

/** 화면에서 숨긴 답 { hidden, failed }. hidden이 null이면 아직 읽는 중 */
export function watchHiddenWords(page, store, code, questionId) {
  const it = watched(page, `hidden/${store.name}/${code}/${questionId}`, null, (set, fail) =>
    store.watchHiddenWords(code, questionId, set, fail),
  );
  return { hidden: it.value, failed: it.failed };
}

/** 같은 번역을 여러 화면이 함께 저장하지 않게 한다. */
const saving = new Set();

/**
 * 문제를 화면의 말로 바꾸고, 영어가 없는 글은 번역을 맡긴다.
 * 한국어 화면에서도 번역기를 이미 내려받았으면 조용히 옮겨 둔다. 영어로 보는 학생이 있을 수 있기 때문이다.
 */
function translated(page, place, questions, save) {
  const memo = page.use(`english/${place}`, () => ({}));
  const lang = getLang();
  const { version } = translatorState();
  if (!questions) return null;
  const changed = memo.questions !== questions || memo.lang !== lang;
  if (changed || memo.version !== version) {
    Object.assign(memo, { questions, lang, version });
    if (changed) wantEnglish(questions.flatMap(missingEnglish), lang === 'ko');
    if (save) saveEnglish(place, questions, save);
    memo.local = questions.map((question) => localize(question, lang));
  }
  return memo.local;
}

function saveEnglish(place, questions, save) {
  for (const question of questions) {
    const added = collectEnglish(question).filter(
      ({ from }) => !question.english?.some((entry) => entry.from === from),
    );
    // 한 문제를 다 옮긴 뒤에 한 번만 쓴다. 한국어로만 쓰는 선생님의 문제는 건드리지 않는다.
    if (added.length === 0 || missingEnglish(question).length > 0) continue;
    if (getLang() === 'ko' && translatorState().version === 0) continue;
    const key = JSON.stringify([place, question.id, added]);
    if (saving.has(key)) continue;
    saving.add(key);
    // 저장하지 못해도 화면에는 보이고, 다음에 열 때 다시 저장한다.
    save(question.id, added).catch(() => {});
  }
}

/** 만들어 둔 문제, 그룹, 연 방 { library, failed }. library가 null이면 아직 읽는 중 */
export function watchLibrary(page) {
  const it = watched(page, 'library', null, (set, fail) => backend.watchLibrary(set, fail));
  const questions = translated(page, 'library', it.value?.questions, (id, english) =>
    backend.saveEnglish(null, id, english),
  );
  return { library: it.value && { ...it.value, questions }, failed: it.failed };
}

/** 방의 문제 목록 { questions, failed }. questions가 null이면 아직 읽는 중 */
export function watchQuestions(page, store, code) {
  const it = watched(page, `questions/${store.name}/${code}`, null, (set, fail) =>
    store.watchQuestions(code, set, fail),
  );
  // 연습은 저장하지 않는다.
  const save = store === backend ? (id, english) => backend.saveEnglish(code, id, english) : undefined;
  return {
    questions: translated(page, `${store.name}/${code}`, it.value, save),
    failed: it.failed,
  };
}

/** 여러 방의 결과를 한 번에 읽는다. 방은 열지 않는다. results가 null이면 아직 읽는 중 */
export function readResults(page, codes) {
  const key = codes.join(' ');
  const it = watched(page, `results/${key}`, null, (set, fail) => {
    Promise.all(codes.map(async (code) => [code, await backend.readResults(code)])).then(set, fail);
  });
  // 옛 방의 결과는 보기만 하므로 번역을 저장하지 않는다.
  const all = remembered(page, `results/${key}/questions`, null);
  if (it.value && !all.value) all.value = it.value.flatMap(([, list]) => list.map(({ question }) => question));
  const questions = translated(page, `results/${key}`, all.value);
  if (!it.value) return { results: null, failed: it.failed };
  let index = 0;
  const local = it.value.map(([code, list]) => [
    code,
    list.map((result) => ({ ...result, question: questions[index++] })),
  ]);
  return { results: new Map(local), failed: it.failed };
}
