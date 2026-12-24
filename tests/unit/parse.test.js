import { expect, test } from 'vitest';
import { answersId, isRoomCode } from '../../js/data/types.js';
import { LOBBY, PRESENT, parseAnswer, parseQuestion, parseRoom } from '../../js/data/firebase/parse.js';

const live = {
  questionId: 'q1',
  type: 'choice',
  text: '문제',
  options: ['가', '나'],
  open: true,
  showResult: false,
};

test('올바른 방은 그대로 읽는다', () => {
  const read = (extra = {}) =>
    parseRoom('1234', { ownerUid: 't', title: '수업', live: { ...live, ...extra } });
  // 정답을 공개하기 전이거나 예전 방이면 answer가 없다.
  expect(read()).toEqual({
    code: '1234',
    title: '수업',
    settings: { once: false, auto: false, reveal: true, stats: false, chart: 'bar' },
    entry: 'open',
    clearedAt: 0,
    lobby: false,
    live: {
      ...live,
      baseId: 'q1',
      round: 1,
      shown: 'both',
      once: false,
      timer: null,
      qr: false,
      review: false,
      answer: null,
      en: null,
    },
  });
  expect(read({ answer: 1 }).live?.answer).toBe(1);
  expect(read({ answer: 5 }).live?.answer).toBeNull();
});

test('문제가 없거나 깨져 있으면 대기 상태로 본다', () => {
  for (const broken of [
    null,
    'x',
    {},
    { ...live, type: 'other' },
    { ...live, options: [1] },
    { ...live, questionId: '' },
  ]) {
    expect(parseRoom('1234', { title: '수업', live: broken }).live).toBeNull();
  }
  expect(parseRoom('1234', undefined)).toMatchObject({ code: '1234', title: '', live: null, lobby: false });
  // 입장한 학생을 세는 동안도 문제가 없는 대기 상태다.
  expect(parseRoom('1234', { live: LOBBY })).toMatchObject({ live: null, lobby: true });
});

test('방 설정과 입장 상태는 아는 값만 받아들인다', () => {
  const room = (data) => parseRoom('123456', data);
  expect(room({ settings: { once: true, auto: 1 }, entry: 'locked' })).toMatchObject({
    settings: { once: true, auto: false },
    entry: 'locked',
  });
  expect(room({ settings: 3, entry: 'x' })).toMatchObject({
    settings: { once: false, auto: false },
    entry: 'open',
  });
  expect(room({ settings: { reveal: false, stats: true, chart: 'pie' }, entry: 'left' })).toMatchObject({
    settings: { reveal: false, stats: true, chart: 'pie' },
    entry: 'left',
  });
  expect(['1234', '123456', '12345', '1234567', 'abcdef', 'library-t'].filter(isRoomCode)).toEqual([
    '1234',
    '123456',
  ]);
});

test('다시 투표한 답의 자리에서 문제를 찾고, 남은 시간을 이 기기의 시계에 맞춘다', () => {
  const timer = { total: 30_000, endsAt: 100_000, left: 30_000, at: 70_000 };
  const read = (extra) =>
    parseRoom('1234', { live: { ...live, ...extra } }, (at) => (at === 70_000 ? 5000 : 0)).live;
  expect(read({ questionId: answersId('q1', 2), shown: 'first' })).toMatchObject({
    baseId: 'q1',
    round: 2,
    shown: 'first',
  });
  expect(read({ timer })?.timer).toEqual({ total: 30_000, endsAt: 95_000, left: 30_000 });
  expect(read({ timer: { ...timer, endsAt: null, left: 9000 } })?.timer).toEqual({
    total: 30_000,
    endsAt: null,
    left: 9000,
  });
  expect(read({ timer: { total: 'x' } })?.timer).toBeNull();
});

test('풀이 시간이 없는 예전 문제는 제한 없이 읽는다', () => {
  const seconds = (value) => parseQuestion('q', { ...live, seconds: value })?.seconds;
  expect([seconds(), seconds(30), seconds(0), seconds(-5), seconds('30')]).toEqual([
    null,
    30,
    null,
    null,
    null,
  ]);
});

test('답은 숫자와 글자만 읽는다', () => {
  expect(parseAnswer({ value: 0 })).toBe(0);
  expect(parseAnswer({ value: '봄' })).toBe('봄');
  expect(parseAnswer({ value: { a: 1 } })).toBeNull();
  expect(parseAnswer(undefined)).toBeNull();
  // 보고 있다는 표시는 답이 아니다.
  expect(parseAnswer({ value: PRESENT })).toBeNull();
});

test('영어는 모양이 맞고 보기 수가 원문과 같을 때만 읽는다', () => {
  const en = (value) => parseRoom('1234', { live: { ...live, en: value } }).live?.en;
  expect(en({ text: 'Question', options: ['A', 'B'] })).toEqual({ text: 'Question', options: ['A', 'B'] });
  for (const broken of [undefined, 3, { text: 'Question', options: ['A'] }, { options: ['A', 'B'] }])
    expect(en(broken)).toBeNull();
  const saved = parseQuestion('q', {
    ...live,
    english: [{ from: '가', to: 'A', edited: true }, { from: 1 }, null],
  });
  expect(saved?.english).toEqual([{ from: '가', to: 'A', edited: true }]);
  expect(parseQuestion('q', live)?.english).toEqual([]);
});
