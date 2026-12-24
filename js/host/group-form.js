import { attr, html } from '../core/html.js';
import { action } from '../core/page.js';
import { t } from '../i18n/index.js';
import { alertText } from '../ui/parts.js';
import { move } from './pick.js';

/** 고른 문제의 순서를 바꾼다. */
const orderedQuestions = (label, questions, onChange) => {
  const ids = questions.map(({ id }) => id);
  const mover = (index, by, mark, name) => html`<button
    type="button"
    class="small-button"
    data-key="${mark}"
    aria-label="${name}"
    ${attr('disabled', index + by < 0 || index + by >= ids.length)}
    onclick="${() => onChange(move(ids, index, by))}"
  >
    ${mark}
  </button>`;
  return html`<ol class="ordered" aria-label="${label}">
    ${questions.map(
      (question, index) => html`<li data-key="${question.id}">
        <span class="number">${index + 1}</span>
        <span class="grow text-lg snug semi">${question.text}</span>
        ${mover(index, -1, '▲', t('{1}번 문제 위로', index + 1))}
        ${mover(index, 1, '▼', t('{1}번 문제 아래로', index + 1))}
      </li>`,
    )}
  </ol>`;
};

/** 그룹의 이름, 들어갈 문제, 내는 순서를 정한다. onCancel이 없으면 취소 버튼을 두지 않는다. */
export function groupForm(page, key, { group, questions, onSave, onCancel, onDirty, extra }) {
  const first = { title: group?.title ?? '', ids: group?.questionIds ?? [] };
  const form = page.use(`group-form/${key}`, () => ({ ...first }));
  const { busy, error, run } = action(page, `group-form/${key}`);
  const { title, ids } = form;
  const chosen = ids.flatMap((id) => questions.find((question) => question.id === id) ?? []);
  const ready = title.trim() !== '' && chosen.length > 0;
  // 저장하는 동안에는 이미 보낸 내용이므로 버릴지 묻지 않는다.
  onDirty?.(!busy && (title !== first.title || ids.join() !== first.ids.join()));

  const change = (part) => {
    Object.assign(form, part);
    page.redraw();
  };
  const toggle = (id) => change({ ids: ids.includes(id) ? ids.filter((old) => old !== id) : [...ids, id] });
  function submit(event) {
    event.preventDefault();
    if (ready) run(() => onSave({ title: title.trim(), questionIds: chosen.map(({ id }) => id) }));
  }

  return html`<form class="group-form" data-key="${key}" onsubmit="${submit}">
    <fieldset ${attr('disabled', busy)}>
      <label for="group-title" class="block text-2xl strong">${t('그룹 이름')}</label>
      <input
        id="group-title"
        class="field tall-field mt-3"
        value="${title}"
        oninput="${({ target }) => change({ title: target.value })}"
        maxlength="40"
        autocomplete="off"
        placeholder="${t('예: 3주차 복습 퀴즈')}"
      />
      <div class="group-columns">
        <section>
          <h3 class="text-xl strong">${t('문제 고르기')}</h3>
          <div class="stack mt-3">
            ${questions.map(
              (question) => html`<label class="check-card" data-key="${question.id}">
                <input
                  type="checkbox"
                  ${attr('checked', ids.includes(question.id))}
                  onchange="${() => toggle(question.id)}"
                />
                <span class="grow text-lg snug semi">${question.text}</span>
              </label>`,
            )}
          </div>
        </section>
        <section>
          <h3 class="text-xl strong">${t('내는 순서 ({1}개)', chosen.length)}</h3>
          <p class="soft mt-1 mb-3">
            ${chosen.length
              ? t('위에서부터 차례로 냅니다.')
              : t('넣을 문제를 체크하면 여기에 차례로 나타납니다.')}
          </p>
          ${orderedQuestions(t('그룹에 넣은 문제'), chosen, (next) => change({ ids: next }))}
        </section>
      </div>
      <div class="form-buttons">
        <button type="submit" class="button primary" ${attr('disabled', !ready || busy)}>
          ${busy ? t('저장하는 중') : t('그룹 저장')}
        </button>
        ${onCancel &&
        html`<button
          type="button"
          class="button secondary"
          data-key="cancel"
          ${attr('disabled', busy)}
          onclick="${onCancel}"
        >
          ${t('취소')}
        </button>`}
        ${extra}
      </div>
      ${alertText(error, 'mt-3')}
    </fieldset>
  </form>`;
}
