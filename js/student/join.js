import { attr, html } from '../core/html.js';
import { state } from '../core/page.js';
import { isRoomCode } from '../data/types.js';
import { t } from '../i18n/index.js';
import { langSwitch } from '../ui/lang-switch.js';
import { appName } from '../ui/parts.js';

/** 학생의 첫 화면. 방 번호를 입력한다. */
export function joinPage(page) {
  const code = state(page, 'code', '');

  function join(event) {
    event.preventDefault();
    if (isRoomCode(code.value)) location.hash = `#/r/${code.value}`;
  }

  return html`<main class="join">
    <div class="message-head">${appName()} ${langSwitch()}</div>
    <form class="join-form" onsubmit="${join}">
      <label for="code" class="text-3xl strong">${t('방 번호를 입력하세요')}</label>
      <p class="text-lg soft mt-2">${t('교실 화면에 보이는 숫자 6자리입니다.')}</p>
      <input
        id="code"
        class="join-code"
        value="${code.value}"
        oninput="${(event) => {
          const digits = event.target.value.replace(/\D/g, '').slice(0, 6);
          event.target.value = digits;
          code.set(digits);
        }}"
        inputmode="numeric"
        autocomplete="off"
        placeholder="000000"
      />
      <button type="submit" class="big-button mt-4" ${attr('disabled', !isRoomCode(code.value))}>
        ${t('들어가기')}
      </button>
    </form>
    <footer class="join-footer soft">
      <p>${t('로그인 없이 참여하며, 이름과 연락처를 받지 않습니다.')}</p>
      <p class="mt-1">${t('참여 표시와 낸 답은 선생님이 삭제할 때까지 보관됩니다.')}</p>
      <a class="blue strong" href="#/host">${t('선생님 화면 열기')}</a>
      <a href="./licenses.txt">${t('오픈소스 라이선스')}</a>
    </footer>
  </main>`;
}
