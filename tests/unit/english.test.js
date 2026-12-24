import { expect, test } from 'vitest';
import {
  englishOf,
  localize,
  mergeEnglish,
  missingEnglish,
  originalOf,
  rememberEnglish,
  splitEdit,
} from '../../js/data/english.js';

const entry = (from, to, edited = false) => ({ from, to, edited });
const question = {
  text: '하늘의 색은?',
  options: ['파랑', 'Red'],
  english: [entry('하늘의 색은?', 'What color is the sky?')],
};

test('영어로 바꿔도 원문을 잃지 않고, 다시 한국어로 돌아온다', () => {
  expect(missingEnglish(question)).toEqual(['파랑']);
  const shown = localize({ ...question, english: [...question.english, entry('파랑', 'Blue', true)] }, 'en');
  expect(shown).toMatchObject({ text: 'What color is the sky?', options: ['Blue', 'Red'] });
  expect(originalOf(shown)).toEqual({ text: '하늘의 색은?', options: ['파랑', 'Red'] });
  expect(localize(shown, 'en')).toEqual(shown);
  expect(localize(shown, 'ko')).toMatchObject({ text: '하늘의 색은?', options: ['파랑', 'Red'] });
});

test('원문이 바뀐 글의 영어는 쓰지 않고, 방금 번역한 글은 저장하기 전에도 쓴다', () => {
  const changed = { ...question, text: '바다의 색은?' };
  expect(missingEnglish(changed)).toEqual(['바다의 색은?', '파랑']);
  expect(localize(changed, 'en').text).toBe('바다의 색은?');
  rememberEnglish('바다의 색은?', 'What color is the sea?');
  expect(localize(changed, 'en').text).toBe('What color is the sea?');
  // 처음부터 영어로 쓴 문제는 옮길 것이 없다.
  expect(englishOf({ text: 'Hi', options: ['O', 'X'] })).toBeNull();
});

test('자동 번역은 선생님이 고친 영어를 덮어쓰지 않는다', () => {
  const mine = entry('파랑', 'Sky blue', true);
  expect(mergeEnglish([mine], [entry('파랑', 'Blue'), entry('빨강', 'Red')])).toEqual([
    mine,
    entry('빨강', 'Red'),
  ]);
});

test('영어 화면에서 고친 칸을 원문과 영어로 나눈다', () => {
  expect(splitEdit('Blue', 'Blue', '파랑')).toEqual({ from: '파랑' });
  expect(splitEdit('Sky blue', 'Blue', '파랑')).toEqual({
    from: '파랑',
    english: entry('파랑', 'Sky blue', true),
  });
  // 번역하지 못해 한국어가 보이던 칸
  expect(splitEdit('Blue', '파랑', '파랑')).toEqual({ from: '파랑', english: entry('파랑', 'Blue', true) });
  expect(splitEdit('하늘색', '파랑', '파랑')).toEqual({ from: '하늘색' });
  // 새로 더한 칸과 처음부터 영어로 쓴 칸
  expect(splitEdit('Green')).toEqual({ from: 'Green' });
  expect(splitEdit('Dark red', 'Red', 'Red')).toEqual({ from: 'Dark red' });
});
