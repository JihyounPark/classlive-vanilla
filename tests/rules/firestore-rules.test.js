import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

const ROOM = 'rooms/1234';
const ANSWERS = `${ROOM}/questions/q1/answers`;
const room = { ownerUid: 't', title: '수업', live: { questionId: 'q1', open: true, showResult: false } };

let env;
const dbs = new Map();
/** t로 시작하면 구글로 로그인한 선생님, g는 구글이 아닌 계정, 나머지는 로그인하지 않은 학생 */
function connect(name) {
  if (!/^[tg]/.test(name)) return env.unauthenticatedContext().firestore();
  const provider = name.startsWith('t') ? 'google.com' : 'anonymous';
  return env.authenticatedContext(name, { firebase: { sign_in_provider: provider } }).firestore();
}
function db(name) {
  const found = dbs.get(name) ?? connect(name);
  dbs.set(name, found);
  return found;
}
/** 휴대폰마다 만드는 임의 번호와 같은 모양 */
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = id(1);
const answer = (value, extra = {}) => ({ value, at: serverTimestamp(), ...extra });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-classlive-rules',
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('../firestore.rules', 'utf8') },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
  await assertSucceeds(setDoc(doc(db('t'), ROOM), room));
});
afterAll(() => env.cleanup());

test('방은 구글로 로그인한 선생님만 만들고, 남의 방은 바꿀 수 없다', async () => {
  await assertFails(setDoc(doc(db('a'), 'rooms/5678'), { ...room, ownerUid: 'a' }));
  await assertFails(setDoc(doc(db('g'), 'rooms/5678'), { ...room, ownerUid: 'g' }));
  await assertFails(setDoc(doc(db('t2'), ROOM), { ...room, ownerUid: 't2' }));
  await assertFails(updateDoc(doc(db('a'), ROOM), { 'live.open': true }));
  await assertFails(deleteDoc(doc(db('t2'), ROOM)));
  await assertFails(deleteDoc(doc(db('a'), ROOM)));
});

test('방은 번호로 하나씩만 읽고, 목록은 볼 수 없다', async () => {
  await assertSucceeds(getDoc(doc(db('a'), ROOM)));
  await assertFails(getDocs(collection(db('a'), 'rooms')));
  await assertFails(getDocs(collection(db('t2'), 'rooms')));
});

test('학생은 다음 문제를 미리 볼 수 없다', async () => {
  await assertSucceeds(setDoc(doc(db('t'), `${ROOM}/questions/q2`), { text: '다음' }));
  await assertFails(getDocs(collection(db('a'), `${ROOM}/questions`)));
  await assertFails(getDoc(doc(db('a'), `${ROOM}/questions/q2`)));
  await assertSucceeds(deleteDoc(doc(db('t'), `${ROOM}/questions/q2`)));
});

test('선생님의 보관함은 본인만 읽고 쓴다', async () => {
  const library = 'rooms/library-t';
  await assertSucceeds(setDoc(doc(db('t'), library), { ownerUid: 't', title: '', live: null }));
  const saved = `${library}/questions/x`;
  await assertSucceeds(setDoc(doc(db('t'), saved), { kind: 'group', title: '비밀', questionIds: [] }));
  await assertSucceeds(getDocs(collection(db('t'), `${library}/questions`)));
  for (const other of ['a', 't2']) {
    await assertFails(getDoc(doc(db(other), saved)));
    await assertFails(getDocs(collection(db(other), `${library}/questions`)));
    await assertFails(setDoc(doc(db(other), saved), { kind: 'group' }));
    await assertFails(deleteDoc(doc(db(other), saved)));
  }
  await assertFails(setDoc(doc(db('a'), `${saved}/answers/${A}`), answer(0)));
});

test('학생은 답을 내고 고치지만, 다른 답을 찾아보거나 지울 수 없다', async () => {
  const mine = doc(db('a'), `${ANSWERS}/${A}`);
  await assertSucceeds(setDoc(mine, answer('봄')));
  await assertSucceeds(setDoc(mine, answer(3)));
  await assertSucceeds(getDoc(mine));
  await assertFails(getDocs(collection(db('a'), ANSWERS)));
  await assertFails(getDocs(collection(db('t2'), ANSWERS)));
  await assertFails(deleteDoc(mine));
  await assertSucceeds(getDocs(collection(db('t'), ANSWERS)));
  await assertSucceeds(deleteDoc(doc(db('t'), `${ANSWERS}/${A}`)));
});

test('형식에 맞지 않는 답은 거부한다', async () => {
  const mine = doc(db('a'), `${ANSWERS}/${A}`);
  await assertFails(setDoc(doc(db('a'), `${ANSWERS}/a`), answer(0)));
  await assertFails(setDoc(mine, answer('가'.repeat(41))));
  await assertFails(setDoc(mine, answer(11)));
  await assertFails(setDoc(mine, answer('봄', { name: '이름' })));
});

test('마감 뒤와 지금 문제가 아닌 곳에는 답할 수 없다', async () => {
  const mine = doc(db('a'), `${ANSWERS}/${A}`);
  await assertFails(setDoc(doc(db('a'), `${ROOM}/questions/q2/answers/${A}`), answer(0)));
  await assertSucceeds(updateDoc(doc(db('t'), ROOM), { 'live.open': false }));
  await assertFails(setDoc(mine, answer(0)));
  await assertSucceeds(updateDoc(doc(db('t'), ROOM), { live: null }));
  await assertFails(setDoc(mine, answer(0)));
});

test('학생 120명이 동시에 내도 선생님 화면에 모두 도착한다', async () => {
  let seen = 0;
  const stop = onSnapshot(collection(db('t'), ANSWERS), (snapshot) => (seen = snapshot.size));
  await Promise.all(
    Array.from({ length: 120 }, (_, i) =>
      assertSucceeds(setDoc(doc(db(`s${i}`), `${ANSWERS}/${id(100 + i)}`), answer(i % 4))),
    ),
  );
  await expect.poll(() => seen, { timeout: 20_000 }).toBe(120);
  stop();
});

test('선생님은 답 120개를 세고 한 번에 지운 뒤 문제와 방을 지운다', async () => {
  await assertSucceeds(setDoc(doc(db('t'), `${ROOM}/questions/q1`), { text: '문제' }));
  await Promise.all(
    Array.from({ length: 120 }, (_, i) => setDoc(doc(db(`s${i}`), `${ANSWERS}/${id(300 + i)}`), answer(0))),
  );
  const teacher = db('t');
  expect((await getCountFromServer(collection(teacher, ANSWERS))).data().count).toBe(120);
  await assertFails(getCountFromServer(collection(db('a'), ANSWERS)));
  const batch = writeBatch(teacher);
  for (const found of (await getDocs(collection(teacher, ANSWERS))).docs) batch.delete(found.ref);
  await assertSucceeds(batch.commit());
  await assertSucceeds(deleteDoc(doc(teacher, `${ROOM}/questions/q1`)));
  await assertSucceeds(deleteDoc(doc(teacher, ROOM)));
});

test('입장 표시와 다시 투표는 그때만 쓸 수 있고, 끝난 방에는 아무것도 쓸 수 없다', async () => {
  const live = (value) => assertSucceeds(updateDoc(doc(db('t'), ROOM), { live: value }));
  const lobby = doc(db('a'), `${ROOM}/questions/lobby/answers/${A}`);
  const second = doc(db('a'), `${ROOM}/questions/q1-r2/answers/${A}`);
  await assertFails(setDoc(lobby, answer(10)));
  await live({ questionId: 'lobby', open: true });
  await assertSucceeds(setDoc(lobby, answer(10)));
  await assertFails(setDoc(second, answer(0)));
  // 다시 투표하는 동안 처음 답은 고칠 수 없다.
  await live({ questionId: 'q1-r2', open: true });
  await assertSucceeds(setDoc(second, answer(0)));
  await assertFails(setDoc(doc(db('a'), `${ANSWERS}/${A}`), answer(0)));
  await assertSucceeds(updateDoc(doc(db('t'), ROOM), { live: null, entry: 'ended' }));
  await assertFails(setDoc(lobby, answer(10)));
  await assertFails(setDoc(second, answer(1)));
  // 입장 마감과 설정은 방 주인만 바꾼다.
  await assertFails(updateDoc(doc(db('a'), ROOM), { entry: 'open' }));
  await assertFails(updateDoc(doc(db('t2'), ROOM), { entry: 'open' }));
});
