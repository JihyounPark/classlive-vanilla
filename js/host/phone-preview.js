import { html } from '../core/html.js';
import { t } from '../i18n/index.js';
import { secondsText } from '../ui/time.js';

const answers = {
  choice: ({ options, answer }) => html`<div class="phone-options">
    ${options.map(
      (option, index) => html`<p>
        <span class="number">${index + 1}</span>
        <span>
          ${option}
          ${index === answer && html`<span class="strong good nowrap">${t('✓ 정답')}</span>`}
        </span>
      </p>`,
    )}
  </div>`,
  scale: ({ options }) => html`<div class="phone-scores">
      ${[1, 2, 3, 4, 5].map((score) => html`<span>${score}</span>`)}
    </div>
    <p class="scale-ends soft mt-2"><span>1 ${options[0]}</span><span>5 ${options[1]}</span></p>`,
  short: () => html`<p class="phone-short text-lg soft">${t('짧게 쓰세요 (40자까지)')}</p>`,
};

/** 쓰는 대로 바뀌는 학생 화면 모양. 정답은 교수에게만 보인다고 함께 알린다. */
export const phonePreview = (draft) => html`<section
  class="phone-preview"
  aria-label="${t('문제 미리보기')}"
>
  <h2 class="text-xl strong">${t('문제 미리보기')}</h2>
  <div class="phone">
    <p class="semi soft">
      ${draft.seconds === null ? t('시간 제한 없음') : t('남은 시간 {1}', secondsText(draft.seconds))}
    </p>
    <p class="text-xl snug strong mt-2 ${draft.text ? '' : 'soft'}">
      ${draft.text || t('문제를 쓰면 여기에 보입니다')}
    </p>
    ${answers[draft.type](draft)}
    <p class="phone-send">${t('제출하기')}</p>
  </div>
  <p class="soft mt-3">${t('쓰는 대로 바로 바뀝니다. 정답 표시는 교수 화면에만 보입니다.')}</p>
</section>`;
