import { parseSettings } from '../data/index.js';

const KEY = 'classlive:room-settings';

/** 마지막에 고른 진행 방식을 다음에 만드는 방에도 쓴다. */
export function readSettings() {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return parseSettings(null);
  }
}

export function rememberSettings(settings) {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
