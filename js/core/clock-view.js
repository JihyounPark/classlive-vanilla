import { timeLeft } from '../data/clock.js';
import { t } from '../i18n/index.js';
import { clockText } from '../ui/time.js';
import { html } from './html.js';

/** 남은 시간은 초마다 바뀐다. 화면 전체를 다시 그리지 않고 이 두 가지만 1초에 다섯 번 고친다. */
const DATA = (timer) => JSON.stringify(timer);
const width = (timer) => `${Math.min(100, (timeLeft(timer) / timer.total) * 100)}%`;
const lateClass = (timer) => (timeLeft(timer) <= 5000 ? 'late' : '');

/** 남은 시간. 5초가 남으면 색으로도 알린다. */
export const timeText = (timer, look = '') => html`<span
    class="time-text ${look} ${lateClass(timer)}"
    role="timer"
    aria-label="${t('남은 시간')}"
    data-timer="${DATA(timer)}"
    >${clockText(timeLeft(timer))}</span
  >`;

/** 남은 시간만큼 채운 막대 */
export const timeBar = (timer) => html`<div class="time-bar" aria-hidden="true">
  <div class="time-bar-left" data-timer="${DATA(timer)}" style="width: ${width(timer)}"></div>
</div>`;

export function showTimes(root) {
  for (const element of root.querySelectorAll('[data-timer]')) {
    const timer = JSON.parse(element.dataset.timer);
    if (element.classList.contains('time-bar-left')) element.style.width = width(timer);
    else {
      element.textContent = clockText(timeLeft(timer));
      element.classList.toggle('late', lateClass(timer) !== '');
    }
  }
}
