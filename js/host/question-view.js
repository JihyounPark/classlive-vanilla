import { attr, html } from '../core/html.js';
import { state } from '../core/page.js';
import { t } from '../i18n/index.js';
import { dialog } from '../ui/parts.js';
import { secondsText } from '../ui/time.js';
import { editQuestionDialog } from './question-form.js';
import { TYPE_NAMES } from './question-types.js';

const row = (mark, label, correct = false) => html`<li class="view-row ${correct ? 'correct' : ''}">
  <span class="number">${mark}</span>
  <span class="grow">${label}</span>
  ${correct && html`<span class="strong good">${t('✓ 정답')}</span>`}
</li>`;

/** 문제를 정답까지 보여 준다. 교수 화면에만 쓴다. */
export function questionView({ type, text, options, answer, samples, seconds }, large = false) {
  return html`<p class="soft mt-1">
      ${t('{1} · 풀이 시간 {2}', TYPE_NAMES[type], secondsText(seconds))}
    </p>
    <p class="view-text ${large ? 'large' : ''}">${text}</p>
    ${type === 'choice' &&
    html`<ol class="view-rows">
        ${options.map((option, index) => row(index + 1, option, index === answer))}
      </ol>
      ${answer === null && html`<p class="soft mt-3">${t('정답을 정하지 않은 문제입니다.')}</p>`}`}
    ${type === 'scale' &&
    html`<ol class="view-rows">
      ${row(1, options[0] ?? '')} ${row(5, options[1] ?? '')}
    </ol>`}
    ${type === 'short' &&
    html`<p class="text-lg soft mt-4">
      ${t('학생이 40자까지 직접 씁니다.')}${samples.length > 0 &&
      t(' 연습용 예상 답: {1}', samples.join(', '))}
    </p>`}`;
}

/**
 * 방에 넣은 문제를 정답까지 차례로 넘겨 본다. 교수 화면에만 띄운다.
 * edit은 { can(문제), save(문제, 고친 내용) }이고, 없으면 보기만 한다.
 */
export function previewDialog(page, { questions, edit, onClose }) {
  const index = state(page, 'preview/index', 0);
  const editing = state(page, 'preview/editing', false);
  const question = questions[Math.min(index.value, questions.length - 1)];
  if (!question) return '';
  if (editing.value && edit) {
    return editQuestionDialog(page, {
      question,
      onSave: (draft) => edit.save(question, draft),
      onClose: () => editing.set(false),
    });
  }
  return dialog(
    { label: t('문제 미리보기'), onClose, size: 'large' },
    html`<div class="row between">
        <h2 class="text-2xl strong">${t('문제 미리보기')}</h2>
        <div class="row">
          <span class="text-lg semi soft nums">${index.value + 1} / ${questions.length}</span>
          <button type="button" class="button secondary" onclick="${onClose}">${t('닫기')}</button>
        </div>
      </div>
      ${questionView(question, true)}
      <p class="soft mt-5">
        ${t('이 창은 교수 화면에만 보입니다. 화면을 그대로 공유 중이면 학생에게도 정답이 보입니다.')}
      </p>
      <div class="row between mt-5">
        <button
          type="button"
          class="button secondary"
          ${attr('disabled', index.value === 0)}
          onclick="${() => index.set(index.value - 1)}"
        >
          ${t('이전 문제')}
        </button>
        <div class="row">
          ${edit?.can(question) &&
          html`<button type="button" class="link-button" onclick="${() => editing.set(true)}">
            ${t('이 문제 고치기')}
          </button>`}
          <button
            type="button"
            class="button secondary"
            ${attr('disabled', index.value >= questions.length - 1)}
            onclick="${() => index.set(index.value + 1)}"
          >
            ${t('다음 문제')}
          </button>
        </div>
      </div>`,
  );
}
