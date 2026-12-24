import { originalOf } from '../data/english.js';
import { wordKey } from './words.js';
import { getLang, t } from '../i18n/index.js';

export const sameTitle = () => t('같은 이름의 기본틀이 이미 있습니다. 다른 이름을 써 주세요.');

/** 방 목록을 같은 문제로 연 것끼리 묶는다. 최근에 연 묶음부터 */
export function groupRooms(rooms) {
  const sets = new Map();
  for (const room of rooms) sets.set(room.setId, [...(sets.get(room.setId) ?? []), room]);
  return [...sets].map(([id, list]) => {
    // 처음 만든 방이 본이다. 지웠으면 그다음에 연 것이 대신한다.
    const original = list.at(-1);
    return { id, title: original.title || t('이름 없는 기본틀'), size: original.size, rooms: list };
  });
}

export const findSet = (sets, code) =>
  sets.find(({ id, rooms }) => id === code || rooms.some((room) => room.code === code));

const formats = {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
};
const when = {
  ko: new Intl.DateTimeFormat('ko-KR', formats),
  en: new Intl.DateTimeFormat('en-US', formats),
};
export const openedText = (room) => when[getLang()].format(room.openedAt);
/** 분반 이름을 쓰지 않았으면 연 날짜와 시각으로 부른다. */
export const roomName = (room) => room.name || openedText(room);

/** 참여한 학생 수. 열려 있는 방은 아직 세지 않았으므로 문제를 본 학생 수로 어림한다. */
export const participants = ({ room, results }) =>
  Math.max(room.joined ?? 0, ...results.map(({ present }) => present));

/** 다른 방에서 유형이나 보기를 고쳤으면 답의 뜻이 달라져 합칠 수 없다. */
const mergeKey = (question) =>
  JSON.stringify([
    question.id,
    question.type,
    question.type === 'choice' ? originalOf(question).options : null,
  ]);

/** 여러 방의 결과를 문제별로 모은다. 방에서의 순서를 따른다. */
export function mergeResults(all) {
  const merged = new Map();
  for (const { room, results } of all) {
    for (const { question, position, values, hidden } of results) {
      const key = mergeKey(question);
      const visible = values.filter((value) => typeof value !== 'string' || !hidden.includes(wordKey(value)));
      const entry = merged.get(key) ?? { key, question, values: [], count: 0, rooms: new Map(), position };
      entry.values = [...entry.values, ...visible];
      entry.count += values.length;
      entry.rooms.set(room.code, { values: visible, count: values.length });
      entry.position = Math.min(entry.position, position);
      merged.set(key, entry);
    }
  }
  return [...merged.values()].sort((a, b) => a.position - b.position);
}
