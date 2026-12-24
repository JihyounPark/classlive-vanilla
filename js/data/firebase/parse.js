import { answersId } from '../types.js';
import { parseSettings } from '../settings.js';

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBody(data) {
  const { type, text, options } = data;
  if (type !== 'choice' && type !== 'scale' && type !== 'short') return null;
  if (typeof text !== 'string') return null;
  if (!Array.isArray(options) || !options.every((option) => typeof option === 'string')) return null;
  return { type, text, options };
}

/** 6단계 전에 만든 문제에는 정답과 예상 답이 없다. */
function parseCorrect(value, { type, options }) {
  return type === 'choice' && typeof value === 'number' && options[value] !== undefined ? value : null;
}

/** 영어 화면이 생기기 전에 만든 문제에는 없다. */
export function parseEnglish(value) {
  return (Array.isArray(value) ? value : []).flatMap((entry) =>
    isRecord(entry) && typeof entry.from === 'string' && typeof entry.to === 'string'
      ? { from: entry.from, to: entry.to, edited: entry.edited === true }
      : [],
  );
}

/** 보기의 수가 원문과 다르면 답의 번호가 어긋나므로 쓰지 않는다. */
function parseLiveEnglish(data, { type, options }) {
  const english = isRecord(data) ? parseBody({ ...data, type }) : null;
  return english?.options.length === options.length ? { text: english.text, options: english.options } : null;
}

const MAX_SECONDS = 3600;

/** 풀이 시간이 생기기 전에 만든 문제는 제한이 없다. */
const parseSeconds = (value) =>
  typeof value === 'number' && value > 0 && value <= MAX_SECONDS ? value : null;

function parseDraft(data) {
  const body = parseBody(data);
  if (!body) return null;
  const samples = Array.isArray(data.samples) ? data.samples : [];
  return {
    ...body,
    answer: parseCorrect(data.answer, body),
    samples: samples.filter((sample) => typeof sample === 'string'),
    seconds: parseSeconds(data.seconds),
    english: parseEnglish(data.english),
  };
}

function parseTimer(data, shift) {
  if (!isRecord(data)) return null;
  const { total, endsAt, left, at } = data;
  if (typeof total !== 'number' || typeof left !== 'number') return null;
  if (typeof endsAt !== 'number' || typeof at !== 'number') return { total, endsAt: null, left };
  return { total, endsAt: endsAt - shift(at), left };
}

/** 문제 대신 두면 학생이 답 자리에 입장 표시를 남길 수 있다. 문제의 형식이 아니라 대기 상태로 읽힌다. */
export const LOBBY = { questionId: 'lobby', open: true };

function parseLive(data, shift) {
  if (!isRecord(data)) return null;
  const { questionId, open, showResult } = data;
  if (typeof questionId !== 'string' || questionId === '') return null;
  const body = parseBody(data);
  if (!body) return null;
  // 다시 투표한 답이 모이는 자리에서 처음 자리를 찾는다.
  const suffix = answersId('', 2);
  const round = questionId.endsWith(suffix) ? 2 : 1;
  const { shown } = data;
  return {
    questionId,
    baseId: round === 2 ? questionId.slice(0, -suffix.length) : questionId,
    round,
    shown: shown === 'first' || shown === 'second' ? shown : 'both',
    once: data.once === true,
    timer: parseTimer(data.timer, shift),
    qr: data.qr === true,
    ...body,
    en: parseLiveEnglish(data.en, body),
    open: open === true,
    showResult: showResult === true,
    review: data.review === true,
    answer: parseCorrect(data.answer, body),
  };
}

export function parseQuestion(id, data) {
  if (!isRecord(data)) return null;
  const draft = parseDraft(data);
  if (!draft) return null;
  const order = typeof data.order === 'number' ? data.order : 0;
  return {
    id,
    order,
    ...draft,
    asked: typeof data.askedAt === 'number',
    revoted: typeof data.revotedAt === 'number',
  };
}

/** 보관함 문서를 종류별로 나누고 최근 것부터 놓는다. */
export function parseLibrary(docs) {
  const library = { questions: [], groups: [], rooms: [] };
  const sorted = docs
    .map(({ id, data }) => ({ id, data: isRecord(data) ? data : {} }))
    .map((entry) => ({ ...entry, order: typeof entry.data.order === 'number' ? entry.data.order : 0 }))
    .sort((a, b) => b.order - a.order);
  for (const { id, data, order } of sorted) {
    const title = typeof data.title === 'string' ? data.title : '';
    if (data.kind === 'question') {
      const draft = parseDraft(data);
      if (draft) library.questions.push({ id, ...draft });
    } else if (data.kind === 'group') {
      const ids = Array.isArray(data.questionIds) ? data.questionIds : [];
      library.groups.push({ id, title, questionIds: ids.filter((item) => typeof item === 'string') });
    } else if (data.kind === 'room' && typeof data.code === 'string') {
      library.rooms.push({
        code: data.code,
        title,
        // 같은 문제로 다시 여는 기능이 생기기 전에 만든 방은 저마다 하나의 묶음이다.
        setId: typeof data.setId === 'string' ? data.setId : data.code,
        name: typeof data.name === 'string' ? data.name : '',
        openedAt: order,
        state: data.state === 'left' || data.state === 'ended' ? data.state : 'open',
        size: typeof data.size === 'number' ? data.size : null,
        joined: typeof data.joined === 'number' ? data.joined : null,
        finished: typeof data.finished === 'boolean' ? data.finished : null,
      });
    }
  }
  const known = new Set(library.questions.map((question) => question.id));
  for (const group of library.groups) {
    group.questionIds = group.questionIds.filter((id) => known.has(id));
  }
  return library;
}

/** DB에서 읽은 값은 믿지 않고 형식을 확인한다. 문제가 깨져 있으면 대기 상태로 본다. */
export function parseRoom(code, data, shift = () => 0) {
  const room = isRecord(data) ? data : {};
  return {
    code,
    title: typeof room.title === 'string' ? room.title : '',
    settings: parseSettings(room.settings),
    entry: room.entry === 'locked' || room.entry === 'left' || room.entry === 'ended' ? room.entry : 'open',
    clearedAt: typeof room.clearedAt === 'number' ? room.clearedAt : 0,
    lobby: isRecord(room.live) && room.live.questionId === LOBBY.questionId,
    live: parseLive(room.live, shift),
  };
}

/**
 * 답 자리에 적는 "문제를 보고 있음" 표시. 보기 번호(0~5)와 점수(1~5)에 없는 수를 쓴다.
 * 학생은 답 말고는 쓸 수 없는 보안 규칙 안에서 전체 인원을 세는 방법이다.
 */
export const PRESENT = 10;

export function parseAnswer(data) {
  const value = isRecord(data) ? data.value : null;
  if (value === PRESENT) return null;
  return typeof value === 'number' || typeof value === 'string' ? value : null;
}

export function parseHidden(data) {
  const hidden = isRecord(data) ? data.hidden : null;
  return Array.isArray(hidden) ? hidden.filter((word) => typeof word === 'string') : [];
}
