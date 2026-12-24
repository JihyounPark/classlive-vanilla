import { attr, html } from '../core/html.js';
import { lasting } from '../core/page.js';
import { t } from '../i18n/index.js';

/** 여러 화면이 함께 쓰는 작은 부품 */

/** 앱 아이콘과 이름. compact는 좁은 화면에서 이름을 숨기고 아이콘만 남긴다. */
export const appName = (compact = false) => html`<span class="app-name ${compact ? 'compact' : ''}">
  <img src="./icons/app-icon.svg" alt="" width="28" height="28" />
  <span>${t('클래스라이브')}</span>
</span>`;

/** 화면 가운데에 상태 한 가지를 알리는 화면. aside는 앱 이름 맞은편에 놓는다. */
export const message = (title, body = '', aside = '') => html`<main class="message">
  <div class="message-head">${appName()} ${aside}</div>
  <div class="message-body">
    <h1 class="text-2xl strong balance">${title}</h1>
    ${body}
  </div>
</main>`;

/** 방을 읽지 못했을 때 할 일을 알린다. */
export function roomProblem(status) {
  if (status === 'offline') {
    return message(
      t('인터넷에 연결하는 중'),
      html`<p class="text-lg soft">
        ${t('와이파이나 데이터를 확인해 주세요. 연결되면 저절로 들어갑니다.')}
      </p>`,
    );
  }
  return message(
    t('방에 연결하지 못했습니다'),
    html`<p class="text-lg soft">${t('잠시 뒤 아래 버튼을 눌러 주세요.')}</p>
      <button type="button" class="button primary" onclick="${() => location.reload()}">
        ${t('다시 연결')}
      </button>`,
  );
}

/** 연결이 끊긴 동안 화면 위에 알린다. 보이던 내용은 그대로 두고, 이어지면 저절로 사라진다. */
export function connectionNotice(page, stale = false) {
  const lost = lasting(page, 'connection', !navigator.onLine || stale, 1500);
  return html`<div class="connection-notice" role="status">
    ${lost && html`<p>${t('연결이 끊겼습니다. 다시 연결하는 중입니다.')}</p>`}
  </div>`;
}

/** 방 번호를 점수판처럼 한 자리씩 보여 준다. size는 mini, small, large */
export const roomCode = (code, size) => html`<span
  class="room-code ${size}"
  role="img"
  aria-label="${t('방 번호 {1}', code)}"
  >${[...code].map((digit) => html`<span>${digit}</span>`)}</span
>`;

/** 공개한 정답 표시. 색만이 아니라 글자로도 알린다. */
export const correctBadge = () => html`<span class="correct-badge">${t('✓ 정답')}</span>`;

/** 할 일을 알리는 오류. 없으면 자리도 차지하지 않는다. */
export const alertText = (text, look = '') =>
  html`<p class="alert ${look}" role="alert">${text}</p>`;

/** 같은 것을 보는 방법을 고른다. options는 [{ value, label, disabled }], value가 null이면 고른 것이 없다. */
export const viewSwitch = ({ label, options, value, onChange, compact = false }) => html`<div
  class="switch ${compact ? 'compact' : ''}"
  role="group"
  aria-label="${label}"
>
  ${options.map(
    (option) => html`<button
      type="button"
      data-key="${option.value}"
      aria-pressed="${value === option.value}"
      ${attr('disabled', option.disabled)}
      onclick="${() => onChange(option.value)}"
    >
      ${option.label}
    </button>`,
  )}
</div>`;

/** 제어판 칸의 번호와 제목 */
export const step = (number, title) => html`<h2 class="step"><span>${number}</span>${title}</h2>`;

/** 지금 상태를 색과 글자로 알리는 작은 표시. tone은 good, plain, blue, bad */
export const chip = (tone, text) => html`<span class="chip ${tone}">${text}</span>`;

/** 다른 것을 누를 수 없는 창. Esc로 닫는다. 화면에 그려지면 page.js가 연다. */
export const dialog = ({ label, onClose, size = 'narrow' }, body) => html`<dialog
  class="dialog ${size}"
  data-key="${label}"
  aria-label="${label}"
  oncancel="${(event) => {
    event.preventDefault();
    onClose();
  }}"
>
  ${body}
</dialog>`;
