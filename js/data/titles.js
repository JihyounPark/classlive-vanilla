import { t } from '../i18n/index.js';

/** 띄어쓰기나 대소문자만 다른 이름은 목록에서 구별하기 어려우므로 같은 이름으로 본다. */
const titleKey = (title) => title.normalize('NFC').replace(/\s+/g, '').toLowerCase();

/** 같은 이름의 다른 기본틀. setId는 이름을 바꾸는 중인 기본틀이다. */
export function findSameTitle(rooms, title, setId) {
  const key = titleKey(title);
  return key ? rooms.find((room) => room.setId !== setId && titleKey(room.title) === key) : undefined;
}

/** 이름을 정하지 않은 기본틀의 이름. 설문1부터 세어 이미 있는 번호는 건너뛴다. */
export function nextTitle(rooms) {
  let number = 1;
  while (findSameTitle(rooms, t('설문{1}', number))) number++;
  return t('설문{1}', number);
}
