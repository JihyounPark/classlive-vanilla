import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { addEnglish, setLang, t } from '../../js/i18n/index.js';
import { ENGLISH } from '../../js/i18n/en.js';
import { HOST_ENGLISH } from '../../js/i18n/en-host.js';

afterEach(() => setLang('ko'));

const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
/** 화면 문구가 아니라 자료로 쓰는 한국어가 있는 파일 */
const DATA = ['i18n/', 'practice/answers.js', 'data/english.js', 'ui/lang-switch.js'];
const files = readdirSync('../js', { recursive: true, encoding: 'utf8' })
  .filter((name) => /\.js$/.test(name) && !DATA.some((data) => name.startsWith(data)))
  .map((name) => ({ name, code: readFileSync(join('../js', name), 'utf8') }));
const CALL = /\bt\(\s*'((?:[^'\\]|\\.)*)'/g;
const keys = files.flatMap(({ name, code }) =>
  [...code.matchAll(CALL)].map(([, key]) => ({ name, key: key.replace(/\\(.)/g, '$1') })),
);

test('화면의 모든 한국어 문구에 영어가 있다', () => {
  const all = { ...ENGLISH, ...HOST_ENGLISH };
  expect(keys.length).toBeGreaterThan(400);
  expect(keys.filter(({ key }) => all[key] === undefined)).toEqual([]);
  // 학생 휴대폰은 교사 화면의 문구를 내려받지 않으므로 학생 화면의 문구는 따로 있어야 한다.
  const student = keys.filter(({ name }) => /^(student|ui)\/|^main/.test(name));
  expect(student.filter(({ key }) => ENGLISH[key] === undefined)).toEqual([]);
  // 쓰지 않는 문구를 남기지 않는다.
  const used = new Set(keys.map(({ key }) => key));
  expect(Object.keys(all).filter((key) => !used.has(key))).toEqual([]);
});

test('t()를 거치지 않은 한국어 문구가 없다', () => {
  const bare = files.flatMap(({ name, code }) =>
    code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(CALL, '')
      .split('\n')
      .map((line) => line.replace(/(^|\s)\/\/.*$/, ''))
      .filter((line) => HANGUL.test(line))
      .map((line) => `${name}: ${line.trim()}`),
  );
  expect(bare).toEqual([]);
});

test('영어 문구에 한국어가 남지 않고, 값의 자리가 빠지지 않는다', () => {
  for (const [korean, english] of Object.entries({ ...ENGLISH, ...HOST_ENGLISH })) {
    expect(HANGUL.test(english), korean).toBe(false);
    const places = (text) => [...new Set([...text.matchAll(/\{(\d)\}/g)].map(([, at]) => at))].sort();
    expect(places(english), korean).toEqual(places(korean));
  }
});

test('값과 단수, 복수를 채운다', () => {
  addEnglish(HOST_ENGLISH);
  expect(t('문제 {1}개', 3)).toBe('문제 3개');
  expect(t('문제##one')).toBe('문제');
  setLang('en');
  expect([t('문제 {1}개', 1), t('문제 {1}개', 3)]).toEqual(['1 question', '3 questions']);
  expect(t('문제##one')).toBe('Question');
  expect(t('명')).toBe('');
  expect(t('사전에 없는 말')).toBe('사전에 없는 말');
  expect(document.documentElement.lang).toBe('en');
});
