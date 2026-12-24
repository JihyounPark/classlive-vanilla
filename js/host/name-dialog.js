import { attr, html } from '../core/html.js';
import { action, state } from '../core/page.js';
import { SameTitleError } from '../data/index.js';
import { t } from '../i18n/index.js';
import { alertText, dialog } from '../ui/parts.js';
import { sameTitle } from './room-sets.js';

/** 이름 하나를 묻는 창. required가 아니면 비워 둘 수 있다. */
export function nameDialog(page, props) {
  const { title, text, label, value = '', placeholder, note, required = false } = props;
  const { confirm, onSave, onClose } = props;
  const name = state(page, 'name-dialog', value);
  const { busy, error, run } = action(page, 'name-dialog');

  function submit(event) {
    event.preventDefault();
    run(
      async () => {
        await onSave(name.value.trim());
        onClose();
      },
      (reason) =>
        reason instanceof SameTitleError
          ? sameTitle()
          : t('저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'),
    );
  }

  return dialog(
    { label: title, onClose: () => !busy && onClose() },
    html`<form onsubmit="${submit}">
      <h2 class="text-2xl strong">${title}</h2>
      ${text && html`<p class="text-lg mt-3">${text}</p>`}
      <label class="block text-lg semi mt-4">
        ${label}
        <input
          class="field mt-2"
          value="${name.value}"
          oninput="${({ target }) => name.set(target.value)}"
          maxlength="40"
          autocomplete="off"
          ${attr('placeholder', placeholder)}
        />
      </label>
      ${note && html`<p class="soft mt-2">${note}</p>`} ${alertText(error, 'mt-2')}
      <div class="dialog-buttons">
        <button type="button" class="button secondary" ${attr('disabled', busy)} onclick="${onClose}">
          ${t('취소')}
        </button>
        <button
          type="submit"
          class="button primary"
          ${attr('disabled', busy || (required && !name.value.trim()))}
        >
          ${confirm}
        </button>
      </div>
    </form>`,
  );
}
