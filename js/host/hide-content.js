import { state } from '../core/page.js';

const KEY = 'classlive:hide-questions';

/** 화면을 공유 중일 때 아직 내지 않은 문제와 정답을 가린다. 고른 것은 다른 화면에서도 이어진다. */
export function hideContent(page) {
  const hidden = state(page, 'hide-content', () => localStorage.getItem(KEY) === 'yes');
  const toggle = () => {
    localStorage.setItem(KEY, hidden.value ? 'no' : 'yes');
    hidden.set(!hidden.value);
  };
  return [hidden.value, toggle];
}
