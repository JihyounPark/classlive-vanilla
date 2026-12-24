import { attr, html } from '../core/html.js';
import { action } from '../core/page.js';
import { backend } from '../data/index.js';
import { watchJoined } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { alertText, roomCode, step } from '../ui/parts.js';
import { joinAddress } from './classroom.js';
import { joinQr, qrCanvas } from './qr.js';
import { saveQrImage } from './save-qr.js';

/** 학생이 들어오는 방법과 들어온 인원. 연습 중에는 실제 방의 입장을 바꾸지 않는다. */
export function entryCard(page, { store, room, practice }) {
  const { code, entry } = room;
  const joined = watchJoined(page, store, code);
  const { busy, error, run } = action(page, 'entry');
  const open = entry === 'open';
  const saveImage = () =>
    run(
      () => saveQrImage(qrCanvas(code), { address: joinAddress(), code }),
      () => t('QR 이미지를 저장하지 못했습니다. 다시 눌러 주세요.'),
    );
  return html`<section class="card entry-card" aria-label="${t('학생 입장')}">
    <div class="row between">
      ${step(1, t('학생 입장'))}
      <p class="semi nums">
        <strong class="text-3xl good" data-testid="joined-count">${joined ?? '-'}</strong>${t('명')}
      </p>
    </div>
    <div class="entry-how">
      ${joinQr(code)}
      <div>
        <p class="entry-address">${joinAddress()}</p>
        ${roomCode(code, 'mini')}
        <p class="strong ${open ? 'good' : 'bad'}">${open ? t('입장 받는 중') : t('입장 마감됨')}</p>
      </div>
    </div>
    <div class="entry-buttons">
      <button type="button" class="button secondary" ${attr('disabled', busy)} onclick="${saveImage}">
        ${t('QR 이미지 저장')}
      </button>
      <button
        type="button"
        class="button ${open ? 'secondary' : 'primary'}"
        ${attr('disabled', busy || practice)}
        onclick="${() => run(() => backend.setEntry(code, open ? 'locked' : 'open'))}"
      >
        ${open ? t('입장 마감') : t('입장 다시 허용')}
      </button>
    </div>
    ${!open &&
    html`<p class="soft mt-2">
      ${t('들어온 학생은 계속 답할 수 있고, 새로 들어올 수는 없습니다.')}
    </p>`}
    ${alertText(error, 'text-base mt-2')}
  </section>`;
}
