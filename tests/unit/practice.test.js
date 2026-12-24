import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { answerer, normal, shortAnswers } from '../../js/practice/answers.js';
import { answersId, DEFAULT_SETTINGS } from '../../js/data/types.js';
import { createSimulation } from '../../js/practice/simulation.js';

const room = {
  code: '1234',
  title: '수업',
  settings: DEFAULT_SETTINGS,
  entry: 'open',
  clearedAt: 0,
  lobby: false,
  live: null,
};
const options = { showResult: false, once: false };

const question = (extra) => ({
  id: 'q',
  order: 1,
  type: 'choice',
  text: '문제',
  options: ['가', '나', '다'],
  answer: null,
  samples: [],
  asked: false,
  revoted: false,
  seconds: null,
  ...extra,
});

test('답하는 시간은 평균 5초의 정규분포를 따른다', () => {
  const times = Array.from({ length: 20_000 }, () => normal(5, 1.5));
  const mean = times.reduce((sum, time) => sum + time, 0) / times.length;
  const deviation = Math.sqrt(times.reduce((sum, time) => sum + (time - mean) ** 2, 0) / times.length);
  expect(mean).toBeCloseTo(5, 0);
  expect(deviation).toBeGreaterThan(1.4);
  expect(deviation).toBeLessThan(1.6);
});

test('가상 학생의 답은 문제 형식에 맞는다', () => {
  const many = (extra) => {
    const next = answerer(question(extra));
    return Array.from({ length: 500 }, next);
  };
  expect(many({}).every((value) => [0, 1, 2].includes(value))).toBe(true);
  expect(many({ type: 'scale' }).every((value) => [1, 2, 3, 4, 5].includes(value))).toBe(true);
  expect(new Set(many({ type: 'short', samples: ['서울', '부산'] }))).toEqual(new Set(['서울', '부산']));
});

test('주관식은 질문에 맞는 답을 고르고, 모르는 질문은 모른다고 알린다', () => {
  const pick = (text) => shortAnswers({ text, samples: [] });
  expect(pick('오늘 수업을 한 단어로 표현한다면?').answers).toContain('재미있어요');
  expect(pick('오늘 가장 어려웠던 부분은?').answers).toContain('용어');
  expect(pick('좋아하는 색은?').answers).toContain('파란색');
  expect(pick('점심 메뉴 추천해 주세요').answers).toContain('김치찌개');
  expect(pick('이번 방학에 하고 싶은 것은?').answers).toContain('여행');
  for (const text of ['대한민국의 수도는?', '글자의 색을 바꾸는 언어는?', 'HTML은 무엇의 줄임말인가요?']) {
    expect(pick(text).fits, text).toBe(false);
  }
  expect(shortAnswers({ text: '대한민국의 수도는?', samples: ['서울'] })).toEqual({
    answers: ['서울'],
    fits: true,
  });
});

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('50명이 들어와 답하고, 마감하면 멈췄다가 다시 받으면 이어진다', async () => {
  const saved = question({});
  const simulation = createSimulation(room, [saved]);
  let joined = 0;
  let count = 0;
  simulation.watchJoined(
    '1234',
    (value) => (joined = value),
    () => {},
  );
  await simulation.startQuestion('1234', saved, options);
  simulation.watchAnswers(
    '1234',
    'q',
    ({ values }) => (count = values.length),
    () => {},
  );
  vi.advanceTimersByTime(5000);
  expect(joined).toBe(50);
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(50);
  await simulation.updateLive('1234', { open: false });
  const closed = count;
  vi.advanceTimersByTime(20_000);
  expect(count).toBe(closed);
  await simulation.updateLive('1234', { open: true });
  vi.advanceTimersByTime(30_000);
  expect(count).toBe(50);
  simulation.stop();
});

test('다음 문제로 넘어가도 앞 문제의 답이 남아 결과를 모아 볼 수 있다', async () => {
  const [one, two] = [question({ id: 'one' }), question({ id: 'two' })];
  const simulation = createSimulation(room, [one, two]);
  const counts = {};
  for (const { id } of [one, two]) {
    simulation.watchAnswers(
      '1234',
      id,
      ({ values }) => (counts[id] = values.length),
      () => {},
    );
  }
  await simulation.startQuestion('1234', one, options);
  vi.advanceTimersByTime(30_000);
  await simulation.startQuestion('1234', two, options);
  expect(counts).toEqual({ one: 50, two: 0 });
  vi.advanceTimersByTime(30_000);
  await simulation.endQuestion('1234');
  let live;
  simulation.watchSnapshot((snapshot) => (live = { ...snapshot.live, count: snapshot.answers.one?.length }));
  await simulation.reviewQuestion('1234', one);
  expect(live).toMatchObject({
    questionId: 'one',
    open: false,
    showResult: true,
    review: true,
    answer: null,
    count: 50,
  });
  expect(counts).toEqual({ one: 50, two: 50 });
  simulation.stop();
});

test('다시 투표해도 처음 답이 그대로 남는다', async () => {
  const saved = question({ id: 'one', answer: 0, seconds: 20 });
  const simulation = createSimulation(room, [saved]);
  await simulation.startQuestion('1234', saved, options);
  vi.advanceTimersByTime(30_000);
  let first = [];
  let second = [];
  simulation.watchAnswers(
    '1234',
    'one',
    ({ values }) => (first = values),
    () => {},
  );
  simulation.watchAnswers(
    '1234',
    answersId('one', 2),
    ({ values }) => (second = values),
    () => {},
  );
  const before = [...first];
  await simulation.startQuestion('1234', saved, { ...options, round: 2 });
  let live = null;
  let questions = [];
  simulation.watchSnapshot((snapshot) => (live = snapshot.live));
  simulation.watchQuestions(
    '1234',
    (next) => (questions = next),
    () => {},
  );
  expect(live).toMatchObject({ baseId: 'one', round: 2, shown: 'both', timer: { total: 20_000 } });
  vi.advanceTimersByTime(30_000);
  expect(first).toEqual(before);
  expect(second).toHaveLength(50);
  expect(questions[0]).toMatchObject({ asked: true, revoted: true });
  simulation.stop();
});
