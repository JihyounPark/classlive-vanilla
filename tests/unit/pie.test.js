import { expect, test } from 'vitest';
import { pieSlices, slicePath } from '../../js/host/pie.js';
import { tallyChoices } from '../../js/host/tally.js';

test('고른 사람이 있는 보기만 빈틈없이 한 바퀴를 나눈다', () => {
  expect(pieSlices(tallyChoices(['가', '나', '다'], [0, 2, 2, 2]))).toEqual([
    { index: 0, start: 0, end: 0.25 },
    { index: 2, start: 0.25, end: 1 },
  ]);
});

test('답이 없으면 조각이 없다', () => {
  expect(pieSlices(tallyChoices(['가', '나'], []))).toEqual([]);
});

test('반 바퀴가 넘는 조각은 긴 호로 그린다', () => {
  expect(slicePath({ index: 0, start: 0, end: 0.75 }, 10)).toContain('A10 10 0 1 1');
  expect(slicePath({ index: 0, start: 0, end: 0.25 }, 10)).toContain('A10 10 0 0 1');
});
