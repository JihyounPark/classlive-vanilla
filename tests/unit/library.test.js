import { expect, test } from 'vitest';
import { parseLibrary } from '../../js/data/firebase/parse.js';
import {
  insertTicked,
  listedQuestions,
  move,
  NO_PICKS,
  pickedQuestions,
  removeRow,
  tickAll,
  tickOne,
  toggleRow,
  ungroupedQuestions,
} from '../../js/host/pick.js';

const question = (id, order) => ({
  id,
  data: { kind: 'question', order, type: 'short', text: id, options: [] },
});
const library = parseLibrary([
  question('a', 1),
  question('b', 2),
  question('c', 3),
  { id: 'g', data: { kind: 'group', order: 4, title: '복습', questionIds: ['b', 'a', '지운 문제', 7] } },
  { id: 'room-1234', data: { kind: 'room', order: 5, code: '1234', title: '수업' } },
  { id: '깨진 문제', data: { kind: 'question', order: 6, type: '?', text: 1 } },
  { id: '빈 문서', data: null },
]);

test('보관함을 종류별로 나누고 최근 것부터 놓는다', () => {
  expect(library.questions.map(({ id }) => id)).toEqual(['c', 'b', 'a']);
  expect(library.groups).toEqual([{ id: 'g', title: '복습', questionIds: ['b', 'a'] }]);
  expect(library.rooms).toEqual([
    {
      code: '1234',
      title: '수업',
      openedAt: 5,
      setId: '1234',
      name: '',
      state: 'open',
      size: null,
      joined: null,
      finished: null,
    },
  ]);
});

const ids = (picks) => pickedQuestions(library, picks).map(({ id }) => id);
const listed = (picks) => listedQuestions(library, picks).map(({ id }) => id);

test('고른 문제는 넣어야 목록에 들어가고, 넣은 뒤로 두 목록은 따로 움직인다', () => {
  const group = library.groups[0];
  let picks = tickAll(NO_PICKS, group.questionIds);
  expect(listed(picks)).toEqual([]);
  // 모두 체크된 그룹을 다시 누르면 풀린다.
  expect(tickAll(picks, group.questionIds).ticked).toEqual([]);
  picks = insertTicked(tickOne(picks, 'c'));
  expect(listed(picks)).toEqual(['b', 'a', 'c']);
  expect(picks.ticked).toEqual([]);
  // 이미 넣은 문제는 다시 고를 수 없다.
  expect(tickOne(picks, 'a')).toBe(picks);
  // 체크를 풀어도 자리에 남고, 순서를 바꾼 뒤 다시 체크하면 옮긴 자리로 들어간다.
  picks = toggleRow(picks, 'b');
  expect(ids(picks)).toEqual(['a', 'c']);
  picks = toggleRow({ ...picks, rows: move(picks.rows, 0, 1) }, 'b');
  expect(ids(picks)).toEqual(['a', 'b', 'c']);
  // 목록에서 빼면 다시 고를 수 있고, 그룹을 고르면 남은 것만 체크된다.
  picks = removeRow(picks, 'b');
  expect(listed(picks)).toEqual(['a', 'c']);
  expect(tickAll(picks, group.questionIds).ticked).toEqual(['b']);
  expect(group.questionIds).toEqual(['b', 'a']);
});

test('그룹에 없는 문제에는 어느 그룹에도 없는 문제만 나온다', () => {
  expect(ungroupedQuestions(library).map(({ id }) => id)).toEqual(['c']);
});
