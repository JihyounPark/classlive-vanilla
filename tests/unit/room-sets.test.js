import { expect, test } from 'vitest';

import { findSet, groupRooms, mergeResults, participants, roomName } from '../../js/host/room-sets.js';

const room = (code, setId, openedAt, extra = {}) => ({
  ...{ code, setId, openedAt, title: '수업', name: '', state: 'open', size: 2, joined: null, finished: null },
  ...extra,
});
const question = (id, extra = {}) => ({
  ...{ id, order: 0, type: 'choice', text: id, options: ['O', 'X'], answer: 0, samples: [], seconds: null },
  ...{ asked: true, revoted: false },
  ...extra,
});
const result = (of, position, values, hidden = []) => ({
  ...{ question: of, position, values, present: values.length + 1, hidden },
});

test('같은 문제로 연 방을 묶고, 처음 만든 방의 제목과 문제 수를 쓴다', () => {
  const sets = groupRooms([
    room('300000', '100000', 3, { size: 3 }),
    room('200000', '200000', 2),
    room('100000', '100000', 1, { title: '3주차' }),
  ]);
  expect(sets.map(({ id, title, size, rooms }) => [id, title, size, rooms.length])).toEqual([
    ['100000', '3주차', 2, 2],
    ['200000', '수업', 2, 1],
  ]);
  expect(findSet(sets, '300000')?.id).toBe('100000');
  expect(findSet(sets, '999999')).toBeUndefined();
});

test('이름을 쓰지 않은 방은 연 날짜와 시각으로 부른다', () => {
  expect(roomName(room('1', '1', 0, { name: '가반' }))).toBe('가반');
  expect(roomName(room('1', '1', new Date(2026, 11, 16, 14, 5).getTime()))).toBe('12월 16일 (수) 14:05');
});

test('방들의 답을 문제별로 합치고, 보기가 달라진 문제는 섞지 않는다', () => {
  const [first, word] = [question('가'), question('말', { type: 'short', options: [], answer: null })];
  const a = {
    room: room('1', '1', 1, { joined: 9 }),
    results: [result(first, 0, [0, 1]), result(word, 2, ['좋아요', '나쁜 말'], ['나쁜말'])],
  };
  const b = {
    room: room('2', '1', 2),
    results: [
      result(question('가', { text: '글자만 고침' }), 0, [0]),
      result(question('나'), 1, [1]),
      result(word, 2, ['좋아요']),
    ],
  };
  const c = { room: room('3', '1', 3), results: [result(question('가', { options: ['X', 'O'] }), 0, [0])] };
  const merged = mergeResults([a, b, c]);
  expect(merged.map(({ question, values, count }) => [question.text, values, count])).toEqual([
    ['가', [0, 1, 0], 3],
    ['가', [0], 1],
    ['나', [1], 1],
    ['말', ['좋아요', '좋아요'], 3],
  ]);
  expect(merged[2].rooms.has('1')).toBe(false);
  // 열려 있는 방은 문제를 본 학생으로 어림한다.
  expect([a, b].map(participants)).toEqual([9, 2]);
});
