import { attr, html } from '../core/html.js';
import { action } from '../core/page.js';
import { watchLibrary } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { alertText, dialog } from '../ui/parts.js';
import { groupPicker, pickedRows, readPicks } from './picker.js';

/** 이미 만든 방에 만들어 둔 문제를 더 넣는다. */
export function importDialog(page, { onImport, onClose }) {
  const { library, failed } = watchLibrary(page);
  const { picks, setPicks, setTime, listed, picked } = readPicks(page, library);
  const { busy, error, run } = action(page, 'import');
  const bring = () =>
    run(async () => {
      await onImport(picked);
      onClose();
    });
  return dialog(
    { label: t('만들어 둔 문제 가져오기'), onClose: () => !busy && onClose(), size: 'large' },
    html`<h2 class="text-2xl strong mb-4">${t('만들어 둔 문제 가져오기')}</h2>
      ${library &&
      html`<div class="stack loose">
        ${groupPicker(page, { library, picks, onChange: setPicks })}
        <div>${pickedRows(page, { rows: listed, picks, onChange: setPicks, onTime: setTime })}</div>
      </div>`}
      ${!library && !failed && html`<p class="text-lg soft">${t('불러오는 중')}</p>`}
      ${alertText(failed ? t('문제를 읽지 못했습니다. 화면을 새로고침해 주세요.') : error, 'mt-2')}
      <div class="dialog-buttons">
        <button type="button" class="button secondary" ${attr('disabled', busy)} onclick="${onClose}">
          ${t('취소')}
        </button>
        <button
          type="button"
          class="button primary"
          ${attr('disabled', busy || picked.length === 0)}
          onclick="${bring}"
        >
          ${picked.length ? t('문제 {1}개 가져오기', picked.length) : t('가져오기')}
        </button>
      </div>`,
  );
}
