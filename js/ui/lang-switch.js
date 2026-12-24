import { html } from '../core/html.js';
import { getLang, setLang } from '../i18n/index.js';

const LANGS = [
  { value: 'ko', label: '한국어' },
  { value: 'en', label: 'English' },
];

/** 화면의 말을 고른다. 고른 말은 이 브라우저에 남는다. */
export const langSwitch = (onEnglish) => html`<div
  class="lang-switch"
  role="group"
  aria-label="언어 / Language"
>
  ${LANGS.map(
    ({ value, label }) => html`<button
      type="button"
      lang="${value}"
      aria-pressed="${getLang() === value}"
      onclick="${() => {
        setLang(value);
        if (value === 'en') onEnglish?.();
      }}"
    >
      ${label}
    </button>`,
  )}
</div>`;
