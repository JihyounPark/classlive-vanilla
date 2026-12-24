import { attr, html } from '../core/html.js';
import { action, watched } from '../core/page.js';
import { t } from '../i18n/index.js';
import { alertText, dialog } from '../ui/parts.js';

/**
 * 지우기 전에 무엇이 사라지는지 보여 주고 한 번 더 묻는다.
 * count는 함께 지워질 답의 수를 서버에서 센다. 답과 상관없는 것을 지울 때는 없다.
 */
export function confirmDelete(page, { title, confirm, count, describe, onConfirm, onClose }) {
  const { busy, error, run } = action(page, `delete/${title}`);
  // 창을 연 순간의 수를 한 번만 센다.
  const counted = watched(page, `count/${title}`, count ? null : 0, (set, fail) => {
    count?.().then(set, fail);
  });
  const answers = counted.value;
  const text = counted.failed
    ? t('받은 답을 세지 못했습니다. 인터넷을 확인하고 창을 닫은 뒤 다시 눌러 주세요.')
    : answers === null
      ? t('받은 답을 세는 중')
      : describe(answers);

  const remove = () =>
    run(
      async () => {
        await onConfirm();
        onClose();
      },
      () => t('다 지우지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'),
    );
  return dialog(
    { label: title, onClose: () => !busy && onClose() },
    html`<h2 class="text-2xl strong">${title}</h2>
      <p class="text-lg mt-3">${text}</p>
      <p class="text-lg semi bad mt-2">${t('지우면 되돌릴 수 없습니다.')}</p>
      ${alertText(error, 'mt-2')}
      <div class="dialog-buttons">
        <button type="button" class="button secondary" ${attr('disabled', busy)} onclick="${onClose}">
          ${t('취소')}
        </button>
        <button
          type="button"
          class="button danger"
          ${attr('disabled', busy || counted.failed || answers === null)}
          onclick="${remove}"
        >
          ${busy ? t('지우는 중') : confirm}
        </button>
      </div>`,
  );
}

/**
 * 되돌리기 어려운 진행을 하기 전에 무엇이 달라지는지 알리고 묻는다.
 * other는 멈추거나 진행하는 것 말고 고를 수 있는 다른 길 { label, onChoose }이다.
 */
export function confirmStep(page, { title, text, cancel, confirm, danger, other, onConfirm, onClose }) {
  const { busy, error, run } = action(page, `confirm/${title}`);
  const choose = (work) => () =>
    run(async () => {
      await work();
      onClose();
    });
  const button = (label, look, onClick) => html`<button
    type="button"
    class="button ${look}"
    data-key="${label}"
    ${attr('disabled', busy)}
    onclick="${onClick}"
  >
    ${label}
  </button>`;
  return dialog(
    { label: title, onClose: () => !busy && onClose(), size: other ? 'wide' : 'medium' },
    html`<h2 class="text-2xl strong">${title}</h2>
      <p class="text-lg mt-3">${text}</p>
      ${alertText(error, 'mt-2')}
      <div class="dialog-buttons stacked">
        ${button(cancel ?? t('취소'), 'secondary', onClose)}
        ${other && button(other.label, 'secondary', choose(other.onChoose))}
        ${button(confirm, danger ? 'danger' : 'primary', choose(onConfirm))}
      </div>`,
  );
}

/** 투표 중에 나갈 때 */
export const confirmStop = (page, { onConfirm, onClose }) =>
  confirmStep(page, {
    onConfirm,
    onClose,
    danger: true,
    title: t('퀴즈가 진행 중입니다'),
    text: t(
      '지금 나가면 진행 중인 투표가 중지되고, 학생은 더 답하거나 새로 들어올 수 없습니다. 받은 답과 들어온 학생은 그대로 남아, 이전 방에서 이어서 다시 열 수 있습니다.',
    ),
    cancel: t('계속 진행하기'),
    confirm: t('투표 종료하고 나가기'),
  });

const leaveLabel = () => t('끝내지 않고 그냥 나가기');
const leaveNote = () =>
  t(
    '“{1}”를 누르면 학생 기록까지 그대로 남아, 이전 방에서 같은 번호로 이어서 열 수 있습니다.',
    leaveLabel(),
  );

/** 방을 끝낼 때. onLeave는 방 안에서 물을 때만 있다. 끝내지 않고 나간다. */
export const confirmEnd = (page, { onConfirm, onLeave, onClose }) =>
  confirmStep(page, {
    onConfirm,
    onClose,
    other: onLeave && { label: leaveLabel(), onChoose: onLeave },
    danger: true,
    title: t('이 방을 끝낼까요?'),
    text: t(
      '들어왔던 학생 기록을 지워 이 방은 이어서 다시 열 수 없습니다. 결과는 남고, 같은 문제로 새 방은 언제든 열 수 있습니다.{1}',
      onLeave ? ` ${leaveNote()}` : '',
    ),
    confirm: t('방 끝내기'),
  });

/** 모든 문제를 마치고 나갈 때 */
export const confirmFinish = (page, { onConfirm, onLeave, onClose }) =>
  confirmStep(page, {
    onConfirm,
    onClose,
    other: { label: leaveLabel(), onChoose: onLeave },
    danger: true,
    title: t('방을 끝내고 나갈까요?'),
    text: t(
      '모든 문제를 마쳤습니다. 끝내면 들어왔던 학생 기록은 지워지고 이어서 다시 열 수 없습니다. 결과는 이전 방에서 계속 볼 수 있습니다. {1}',
      leaveNote(),
    ),
    confirm: t('끝내고 나가기'),
  });
