import { t } from '../i18n/index.js';

/** 밀리초를 0:18처럼 적는다. 0:00은 시간이 다 됐을 때만 보인다. */
export function clockText(left) {
  const seconds = Math.ceil(left / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** 풀이 시간을 30초, 1분 30초처럼 적는다. */
export function secondsText(seconds) {
  if (seconds === null) return t('제한 없음');
  const [minutes, rest] = [Math.floor(seconds / 60), seconds % 60];
  return [minutes && t('{1}분', minutes), rest && t('{1}초', rest)].filter(Boolean).join(' ');
}
