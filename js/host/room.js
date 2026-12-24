import { go } from '../core/go.js';
import { html } from '../core/html.js';
import { action, state } from '../core/page.js';
import { backend } from '../data/index.js';
import { watchLibrary, watchOwnRoom } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { practicePage } from '../practice/practice-page.js';
import { alertText, connectionNotice, message, roomProblem } from '../ui/parts.js';
import { classroom } from './classroom.js';
import { editor } from './editor.js';
import { panel } from './panel.js';
import { translationNotice } from './translation-notice.js';

/** 수업 중에 노트북이나 휴대폰 화면이 저절로 꺼지지 않게 한다. 지원하지 않는 기기에서는 아무 일도 없다. */
const stayAwake = (page) =>
  page.use('wake-lock', () => {
    let lock = null;
    let done = false;
    // 다른 창을 보고 오면 풀려 있으므로 돌아올 때마다 다시 켠다.
    const keep = async () => {
      if (document.hidden || !navigator.wakeLock) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (done) lock.release();
      } catch {
        // 배터리가 부족하면 거절한다. 수업에는 지장이 없다.
      }
    };
    keep();
    document.addEventListener('visibilitychange', keep);
    return {
      stop() {
        done = true;
        document.removeEventListener('visibilitychange', keep);
        lock?.release();
      },
    };
  });

/** 방 하나를 여는 화면. 제어판, 문제 쓰기, 연습, 강의실 화면으로 나뉜다. */
export function hostRoom(page, { code, view }) {
  stayAwake(page);
  const found = watchOwnRoom(page, backend, code);
  return html`${found.status === 'ready' && connectionNotice(page, found.stale)}
  ${view !== 'screen' && translationNotice()} ${roomView(page, code, view, found)}`;
}

function roomView(page, code, view, found) {
  /** 나가거나 끝내는 중. 다 정리될 때까지 다른 화면을 비치지 않는다. */
  const leaving = state(page, `leaving/${code}`, null);
  const leave = async (how) => {
    leaving.set({ how, failed: false });
    try {
      await backend[how](code);
      go(`/host/previous/${code}`);
    } catch (reason) {
      console.error(reason);
      leaving.set({ how, failed: true });
    }
  };

  if (found.status === 'loading') return message(t('불러오는 중'));
  if (found.status === 'offline' || found.status === 'error') return roomProblem(found.status);
  if (found.status === 'missing') {
    return message(
      t('{1}번 방을 열 수 없습니다', code),
      html`<p class="text-lg soft">
          ${t('없는 방이거나 다른 계정으로 만든 방입니다. 번호와 로그인한 계정을 확인해 주세요.')}
        </p>
        <a class="button primary mt-2" href="#/host/previous">${t('방 목록 보기')}</a>`,
    );
  }

  const { room } = found;
  // 목록에 올리지 못해도 방은 쓸 수 있고, 다음에 열 때 다시 올린다.
  page.use(`remember/${code}`, () => {
    backend.rememberRoom(code).catch(() => {});
    return {};
  });
  countLobby(page, found, view !== 'screen' && !leaving.value);

  if (view === 'screen') return classroom(page, room);
  if (leaving.value) {
    const { how, failed } = leaving.value;
    if (!failed) return message(t('방을 정리하는 중'));
    return message(
      t('방을 다 정리하지 못했습니다'),
      html`<p class="text-lg soft">
          ${t('인터넷 연결을 확인하고 다시 눌러 주세요. 받은 답은 그대로 있습니다.')}
        </p>
        <button type="button" class="button secondary" onclick="${() => leave(how)}">
          ${t('다시 하기')}
        </button>`,
    );
  }
  // 답을 받는 중에는 편집이나 연습 대신 제어판으로 간다.
  if ((view === 'edit' && room.live?.open) || (view === 'practice' && room.live)) {
    go(`/host/${code}`, { replace: true });
    return '';
  }
  if (view === 'edit') return editor(page, room);
  if (room.entry === 'left' || room.entry === 'ended') return closedRoom(page, room);
  if (view === 'practice') return practicePage(page, room);
  return panel(page, { store: backend, room, onLeave: leave });
}

/** 문제를 진행하지 않는 동안 입장한 학생을 센다. 강의실 화면은 보기만 한다. */
function countLobby(page, { room, stale }, allowed) {
  const lobby = page.use(`lobby/${room.code}`, () => ({ idle: false }));
  const enterable = room.entry === 'open' || room.entry === 'locked';
  const idle = allowed && enterable && !stale && !room.live && !room.lobby;
  if (idle && !lobby.idle) backend.openLobby(room.code).catch(() => {});
  lobby.idle = idle;
}

/** 나가거나 끝낸 방의 주소로 바로 들어왔을 때 */
function closedRoom(page, room) {
  const { busy, error, run } = action(page, 'resume');
  const { library, failed } = watchLibrary(page);
  const saved = library?.rooms.find(({ code }) => code === room.code);
  const left = room.entry === 'left';
  // 모든 문제를 마친 방은 이어서 열지 않는다. 목록을 읽지 못했거나 목록에 없으면 막지 않는다.
  const resumable = left && (failed || (library !== null && saved?.finished !== true));
  const why = !left
    ? t('이 방은 다시 열 수 없습니다. 결과를 보거나, 이전 방에서 같은 문제로 새로 열 수 있습니다.')
    : saved?.finished
      ? t(
          '모든 문제를 마친 방이라 이어서 열지 않습니다. 결과를 보거나, 이전 방에서 같은 문제로 새로 열 수 있습니다.',
        )
      : t('들어왔던 학생과 받은 답이 그대로 있습니다. 이어서 열면 같은 번호로 계속합니다.');
  return message(
    left ? t('나간 방입니다') : t('끝난 방입니다'),
    html`<p class="text-lg soft">${why}</p>
      ${resumable &&
      html`<button
        type="button"
        class="button primary"
        ${busy ? 'disabled' : ''}
        onclick="${() => run(() => backend.resumeRoom(room.code))}"
      >
        ${t('이어서 다시 열기')}
      </button>`}
      <a class="button secondary" href="#/host/previous/${room.code}/results?room=${room.code}">
        ${t('결과 보기')}
      </a>
      <a class="link-button" href="#/host/previous/${room.code}">${t('이전 방으로')}</a>
      ${alertText(error)}`,
  );
}
