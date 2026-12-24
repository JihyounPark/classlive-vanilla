import { ENGLISH } from './en.js';

const KEY = 'classlive:lang';
const words = new Map(Object.entries(ENGLISH));
const listeners = new Set();

function read() {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'ko';
  } catch {
    return 'ko';
  }
}

let lang = read();

function apply(next) {
  lang = next;
  document.documentElement.lang = next;
  document.title = t('클래스라이브');
  listeners.forEach((listener) => listener());
}

if (lang === 'en') apply(lang);
// 강의실 창처럼 같은 브라우저에 열어 둔 다른 창도 함께 바뀐다.
addEventListener('storage', (event) => {
  if (event.key === KEY || event.key === null) apply(read());
});

export const getLang = () => lang;

export function setLang(next) {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // 저장이 막힌 브라우저에서는 이 창을 닫을 때까지만 기억한다.
  }
  apply(next);
}

/** 언어가 바뀌면 알린다. 그만 듣는 함수를 돌려준다. */
export function onLangChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 교사 화면의 문구를 더한다. 학생 휴대폰은 이 문구를 내려받지 않는다. */
export function addEnglish(more) {
  for (const [korean, english] of Object.entries(more)) words.set(korean, english);
}

/**
 * 한국어 문구를 지금 언어로 바꾼다. {1}은 첫째 값이다.
 * 영어에서 {1|question|questions}는 첫째 값이 1이면 앞, 아니면 뒤의 낱말이 된다.
 * ##는 한국어가 같고 영어가 다른 문구를 가르는 이름표이며 화면에는 나오지 않는다.
 */
export function t(korean, ...values) {
  const text = (lang === 'en' ? words.get(korean) : undefined) ?? korean.replace(/##.*$/, '');
  return text.replace(/\{(\d)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, at, one, many) => {
    const value = values[Number(at) - 1];
    if (one !== undefined) return Number(value) === 1 ? one : many;
    return value === false || value === null || value === undefined ? '' : String(value);
  });
}
