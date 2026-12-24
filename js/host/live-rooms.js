import { go } from '../core/go.js';
import { timeText } from '../core/clock-view.js';
import { html } from '../core/html.js';
import { state } from '../core/page.js';
import { backend } from '../data/index.js';
import { watchOwnRoom, watchRounds } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { roomCode } from '../ui/parts.js';
import { openMark } from './classroom.js';
import { confirmStop } from './confirm.js';
import { autopilot, readProgress } from './progress.js';

/** 투표 중인지 지켜볼 방의 수. 열어 둔 채 잊은 옛 방까지 모두 지켜보지 않는다. */
const WATCHED = 8;

/** 투표를 멈추지 않고 잠깐 나온 방. 바로 다시 들어가거나 여기서 끝낸다. */
export const liveRooms = (page, rooms) =>
  rooms
    .filter((room) => room.state === 'open')
    .slice(0, WATCHED)
    .map(({ code }) => {
      const found = watchOwnRoom(page, backend, code);
      if (found.status !== 'ready') return '';
      const { room } = found;
      if (!room.live || room.live.review || room.entry === 'left' || room.entry === 'ended') return '';
      return liveCard(page, room, room.live);
    });

function liveCard(page, room, live) {
  const progress = readProgress(page, backend, room, live);
  // 이 화면이 열려 있는 동안에도 시간이 끝나면 마감한다.
  autopilot(page, room.code, live, progress);
  const { values, present } = watchRounds(page, backend, room.code, live);
  const stopping = state(page, `stopping/${room.code}`, false);
  const { questions, at, next } = progress;
  // 모든 문제를 내고 마감했으면 진행 중이 아니다. 이전 방에서 다시 들어갈 수 있다.
  if (!live.open && questions && !next) return '';
  return html`<section class="live-card" data-key="${room.code}" aria-label="${t('투표 진행 중')}">
    <div class="live-name">
      <h2 class="strong good">${t('투표 진행 중')}</h2>
      <p class="text-xl snug strong">${room.title}</p>
      ${roomCode(room.code, 'small')}
    </div>
    <p class="live-now nums">
      ${questions && at >= 0 && html`<span>${t('{1}번 문제 / 모두 {2}개', at + 1, questions.length)}</span>`}
      ${openMark(live.open)} ${live.open && live.timer && timeText(live.timer, 'text-3xl')}
      <span><strong class="text-2xl">${values.length}</strong> / ${present}${t('명 응답')}</span>
    </p>
    <div class="live-buttons">
      <button type="button" class="button danger-line" onclick="${() => stopping.set(true)}">
        ${t('투표 종료')}
      </button>
      <button type="button" class="button primary" onclick="${() => go(`/host/${room.code}`)}">
        ${t('다시 들어가기')}
      </button>
    </div>
    ${stopping.value &&
    confirmStop(page, {
      onConfirm: async () => {
        await backend.leaveRoom(room.code);
        go(`/host/previous/${room.code}`);
      },
      onClose: () => stopping.set(false),
    })}
  </section>`;
}
