import { attr, html } from '../core/html.js';
import { t } from '../i18n/index.js';
import { secondsText } from '../ui/time.js';

const CHOICES = [null, 10, 20, 30, 45, 60, 90, 120, 180, 300];

/** 풀이 시간을 고른다. value가 undefined이면 문제마다 다르다는 뜻이다. label은 이름표가 따로 없을 때 읽어 줄 이름 */
export function timeSelect({ id, label, value, onChange, look = '' }) {
  const choices = value === undefined || CHOICES.includes(value) ? CHOICES : [...CHOICES, value];
  return html`<select
    class="time-select ${look}"
    ${attr('id', id)}
    ${attr('aria-label', label)}
    onchange="${({ target }) => onChange(target.value === 'null' ? null : Number(target.value))}"
  >
    ${value === undefined && html`<option value="mixed" disabled selected>${t('문항별로')}</option>`}
    ${choices.map(
      (seconds) =>
        html`<option value="${String(seconds)}" ${attr('selected', seconds === value)}>
          ${secondsText(seconds)}
        </option>`,
    )}
  </select>`;
}
