import { getLang } from '../i18n/index.js';

export const isKorean = (text) => /[\u3131-\u318E\uAC00-\uD7A3]/.test(text);

/** 앱이 채워 주는 말은 번역기를 쓰지 않는다. */
const FIXED = new Map([
  ['전혀 아니다', 'Strongly disagree'],
  ['매우 그렇다', 'Strongly agree'],
]);

/** 이 창에서 번역한 글. 저장하지 못했거나 저장하기 전에도 바로 보인다. */
const fresh = new Map();
export const rememberEnglish = (from, to) => void fresh.set(from, to);

/** 선생님이 처음 쓴 글. 저장할 때와 방끼리 견줄 때는 늘 이것을 쓴다. */
export const originalOf = ({ text, options, original }) => original ?? { text, options };

const texts = (question) => {
  const { text, options } = originalOf(question);
  return [...new Set([text, ...options])].filter(isKorean);
};

function find(question, from) {
  const saved = question.english?.find((entry) => entry.from === from);
  if (saved) return saved;
  const to = FIXED.get(from) ?? fresh.get(from);
  return to === undefined ? undefined : { from, to, edited: false };
}

/** 아직 영어가 없는 글 */
export const missingEnglish = (question) => texts(question).filter((from) => !find(question, from));

/** 지금 글에 맞는 영어만 모은다. 원문에서 사라진 글의 영어는 버린다. */
export const collectEnglish = (question) => texts(question).flatMap((from) => find(question, from) ?? []);

/** 학생 화면에 함께 보낼 영어. 한 글자도 옮기지 못했거나 옮길 것이 없으면 null */
export function englishOf(question) {
  if (collectEnglish(question).length === 0) return null;
  const { text, options } = originalOf(question);
  const english = (from) => find(question, from)?.to ?? from;
  return { text: english(text), options: options.map(english) };
}

/** 문제를 화면의 말로 바꾼다. 이미 바꾼 문제를 다시 넣어도 된다. */
export function localize(question, lang = getLang()) {
  const original = originalOf(question);
  const english = collectEnglish(question);
  const { original: _, ...rest } = question;
  const plain = { ...rest, ...original, english };
  const shown = lang === 'en' ? englishOf(plain) : null;
  return shown ? { ...plain, ...shown, original } : plain;
}

/** 저장된 영어에 새 번역을 더한다. 그 사이 선생님이 고친 영어는 덮어쓰지 않는다. */
export function mergeEnglish(saved, added) {
  const known = new Set(saved.map(({ from }) => from));
  return [...saved, ...added.filter(({ from }) => !known.has(from))];
}

/**
 * 영어 화면에서 고친 한 칸을 원문과 영어로 나눈다.
 * shown은 고치기 전에 보이던 글, origin은 그 칸의 원문이다. 새로 더한 칸에는 둘 다 없다.
 */
export function splitEdit(now, shown = '', origin = '') {
  if (!origin || !isKorean(origin)) return { from: now };
  if (now === shown) return { from: origin };
  // 영어가 없어 한국어가 보이던 칸에 한국어를 썼으면 원문을 고친 것이다.
  if (shown === origin && isKorean(now)) return { from: now };
  return { from: origin, english: { from: origin, to: now, edited: true } };
}
