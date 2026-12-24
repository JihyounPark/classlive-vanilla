import { html } from '../core/html.js';
import { backend } from '../data/index.js';
import { watchRoom } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { langSwitch } from '../ui/lang-switch.js';
import { connectionNotice, message, roomProblem } from '../ui/parts.js';
import { answerForm } from './answer-form.js';
import { hasEntered, rememberEntry } from './entered.js';

/** 입장을 마감했거나 선생님이 나간 뒤에는 먼저 들어온 휴대폰만 계속 쓴다. */
const mayEnter = (code, entry) =>
  entry === 'open' || ((entry === 'locked' || entry === 'left') && hasEntered(code));

const note = (text) => html`<p class="text-lg soft balance">${text}</p>`;

/** 학생 화면. 선생님이 진행하는 대로 저절로 바뀐다. */
export function studentPage(page, { code }) {
  const state = watchRoom(page, code);
  const ready = state.status === 'ready';
  return html`${ready && connectionNotice(page, state.stale)} ${studentRoom(page, code, state)}`;
}

function studentRoom(page, code, state) {
  if (state.status === 'loading') return message(t('들어가는 중'), '', langSwitch());
  if (state.status === 'offline' || state.status === 'error') return roomProblem(state.status);
  if (state.status === 'missing') {
    return message(
      t('{1}번 방을 찾을 수 없습니다', code),
      html`${note(t('교실 화면의 번호를 다시 확인해 주세요.'))}
        <a class="button primary" href="#/">${t('번호 다시 입력')}</a>`,
      langSwitch(),
    );
  }

  const { room } = state;
  const connected = navigator.onLine && !state.stale;
  const entered = mayEnter(code, room.entry);
  if (entered && !hasEntered(code)) rememberEntry(code);
  tellJoined(page, room, connected && entered && room.lobby);

  if (room.entry === 'ended') {
    return message(
      t('끝난 퀴즈입니다'),
      note(t('{1} 수업의 퀴즈가 끝났습니다. 참여해 주셔서 고맙습니다.', room.title)),
      langSwitch(),
    );
  }
  if (!entered) {
    return message(
      t('입장이 마감되었습니다'),
      note(t('들어오려면 선생님께 말씀해 주세요. 입장을 다시 열면 이 화면이 저절로 바뀝니다.')),
      langSwitch(),
    );
  }
  if (room.entry === 'left') {
    return message(
      t('잠시 쉬고 있습니다'),
      note(t('선생님이 방을 다시 열면 이 화면에서 저절로 이어집니다. 지금은 화면을 닫아도 됩니다.')),
      langSwitch(),
    );
  }
  if (!room.live) return waiting(room);
  return answerForm(page, room, connected);
}

/** 들어왔다고 알린다. 답을 모두 지운 뒤에는(clearedAt) 아직 있는 학생을 다시 센다. */
function tellJoined(page, room, counting) {
  const told = page.use('told-joined', () => ({ at: undefined }));
  // 문제가 끝날 때마다 다시 적지 않는다.
  if (!counting || told.at === room.clearedAt) return;
  told.at = room.clearedAt;
  // 세지 못해도 답하는 데는 지장이 없다.
  backend.markJoined(room.code).catch(() => {
    told.at = undefined;
  });
}

const waiting = (room) =>
  message(
    t('곧 문제가 시작됩니다'),
    html`<div class="waiting-dots" aria-hidden="true"><span></span><span></span><span></span></div>
      <p class="text-xl semi balance">${t('{1}에 들어왔습니다.', room.title)}</p>
      ${note(t('이 화면을 켜 두면 문제가 저절로 나타납니다.'))}
      <p class="soft balance mt-6">
        ${t('이름은 받지 않으며, 참여 표시와 낸 답은 선생님이 삭제할 때까지 보관됩니다.')}
      </p>`,
    langSwitch(),
  );
