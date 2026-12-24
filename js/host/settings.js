import { attr, html } from '../core/html.js';
import { t } from '../i18n/index.js';
import { viewSwitch } from '../ui/parts.js';
import { RESULT_SECONDS } from './progress.js';
import { timeSelect } from './time-select.js';

const choice = ({ name, legend, value, options, onChange }) => html`<fieldset>
  <legend class="text-lg semi">${legend}</legend>
  <div class="stack mt-2">
    ${options.map(
      (option) => html`<label class="check-card">
        <input
          type="radio"
          name="${name}"
          ${attr('checked', value === option.value)}
          onchange="${() => onChange(option.value)}"
        />
        <span>
          <span class="block text-lg snug strong">${option.label}</span>
          <span class="block snug soft">${option.note}</span>
        </span>
      </label>`,
    )}
  </div>
</fieldset>`;

/** 방을 만들 때 정하는 진행 방식 두 가지 */
export const settingsFields = (settings, onChange) => html`<div class="stack loose">
  ${choice({
    name: 'once',
    legend: t('답 내는 방식'),
    value: settings.once,
    onChange: (once) => onChange({ ...settings, once }),
    options: [
      { value: false, label: t('시간 안에 계속 바꿀 수 있음'), note: t('마지막에 낸 답을 셉니다.') },
      { value: true, label: t('한 번만 낼 수 있음'), note: t('내고 나면 바꿀 수 없습니다.') },
    ],
  })}
  ${choice({
    name: 'auto',
    legend: t('다음 문제로 넘어가기'),
    value: settings.auto,
    onChange: (auto) => onChange({ ...settings, auto }),
    options: [
      { value: false, label: t('직접 넘기기'), note: t('결과를 보고 버튼을 누릅니다.') },
      {
        value: true,
        label: t('자동으로 넘기기'),
        note: t('마감하고 {1}초 뒤 넘어갑니다.', RESULT_SECONDS),
      },
    ],
  })}
</div>`;

/** 시작 버튼 바로 위에서 바꾸는 진행 방식. left는 아직 내지 않은 문제다. */
export function quickSettings({ settings, left, onChange, onTime }) {
  const times = new Set(left.map(({ seconds }) => seconds));
  return html`<div class="quick-settings">
    ${left.length > 0 &&
    html`<label class="row between">
      ${t('풀이 시간')}
      ${timeSelect({
        value: times.size === 1 ? [...times][0] : undefined,
        onChange: (seconds) => onTime(left.map(({ id }) => id), seconds),
      })}
    </label>`}
    <p>${t('답 내는 방식')}</p>
    ${viewSwitch({
      compact: true,
      label: t('답 내는 방식'),
      options: [
        { value: 'free', label: t('계속 바꿀 수 있음') },
        { value: 'once', label: t('한 번만') },
      ],
      value: settings.once ? 'once' : 'free',
      onChange: (value) => onChange({ ...settings, once: value === 'once' }),
    })}
    <p>${t('다음 문제로')}</p>
    ${viewSwitch({
      compact: true,
      label: t('다음 문제로'),
      options: [
        { value: 'manual', label: t('직접 넘기기') },
        { value: 'auto', label: t('자동으로') },
      ],
      value: settings.auto ? 'auto' : 'manual',
      onChange: (value) => onChange({ ...settings, auto: value === 'auto' }),
    })}
  </div>`;
}
