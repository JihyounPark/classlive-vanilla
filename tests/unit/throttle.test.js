import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { throttle } from '../../js/data/throttle.js';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('처음 값은 바로, 그 뒤에는 간격마다 마지막 값만 전한다', () => {
  const seen = [];
  const { push } = throttle((value) => seen.push(value), 500);
  for (let i = 1; i <= 80; i++) push(i);
  expect(seen).toEqual([1]);
  vi.advanceTimersByTime(500);
  expect(seen).toEqual([1, 80]);
  push(81);
  expect(seen).toEqual([1, 80]);
  vi.advanceTimersByTime(500);
  expect(seen).toEqual([1, 80, 81]);
  vi.advanceTimersByTime(5000);
  push(82);
  expect(seen).toEqual([1, 80, 81, 82]);
});

test('구독을 끊으면 남은 값을 전하지 않는다', () => {
  const seen = [];
  const { push, cancel } = throttle((value) => seen.push(value), 500);
  push(1);
  push(2);
  cancel();
  vi.advanceTimersByTime(5000);
  expect(seen).toEqual([1]);
});
