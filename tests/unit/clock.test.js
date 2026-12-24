import { expect, test } from 'vitest';
import {
  createClock,
  extendTimer,
  pauseTimer,
  resumeTimer,
  startTimer,
  timeLeft,
} from '../../js/data/clock.js';
import { clockText, secondsText } from '../../js/ui/time.js';

test('방금 도착한 내용으로 시계 차이를 알아낸다', () => {
  // 휴대폰 시계가 30초 빠르다.
  const clock = createClock();
  expect(clock(1000, true, 31_000)).toBe(-30_000);
  // 같은 내용이 다시 와도 바뀌지 않는다.
  expect(clock(1000, true, 99_000)).toBe(-30_000);
});

test('중간에 들어오면 두 시계가 맞다고 보되 남은 시간이 처음보다 길어지지 않는다', () => {
  expect(createClock()(1000, false, 21_000)).toBe(0);
  // 휴대폰 시계가 적어도 9초 느리다는 것은 알 수 있다.
  expect(createClock()(10_000, false, 1000)).toBe(9000);
  // 새로고침하기 전에 알아낸 차이를 이어 쓴다.
  expect(createClock(-30_000)(1000, false, 41_000)).toBe(-30_000);
});

test('시간을 멈추고, 다시 재고, 늘린다', () => {
  expect(startTimer(null)).toBeNull();
  const timer = startTimer(30, 0);
  expect(timeLeft(timer, 12_000)).toBe(18_000);
  const paused = pauseTimer(timer, 12_000);
  expect(timeLeft(paused, 500_000)).toBe(18_000);
  expect(timeLeft(extendTimer(paused, 10), 0)).toBe(28_000);
  expect(timeLeft(resumeTimer(paused, 500_000), 508_000)).toBe(10_000);
  expect(extendTimer(timer, 10, 5000)).toEqual({ total: 35_000, endsAt: 40_000, left: 35_000 });
  expect(timeLeft(timer, 99_000)).toBe(0);
});

test('시간을 읽기 쉽게 적는다', () => {
  expect([0, 1, 18_000, 60_000, 89_001].map(clockText)).toEqual(['0:00', '0:01', '0:18', '1:00', '1:30']);
  expect([null, 10, 60, 90].map(secondsText)).toEqual(['제한 없음', '10초', '1분', '1분 30초']);
});
