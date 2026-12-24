import { expect, test } from 'vitest';
import { tallyChoices } from '../../js/host/tally.js';

test('보기마다 인원과 비율을 센다', () => {
  expect(tallyChoices(['가', '나'], [0, 1, 1, 1])).toEqual([
    { label: '가', count: 1, percent: 25 },
    { label: '나', count: 3, percent: 75 },
  ]);
});

test('답이 없으면 모두 0이다', () => {
  expect(tallyChoices(['가', '나'], []).map((row) => row.percent)).toEqual([0, 0]);
});

test('보기에 없는 값은 세지 않는다', () => {
  expect(tallyChoices(['가', '나'], [0, 5, -1, 0.5, '가']).map((row) => row.count)).toEqual([1, 0]);
});
