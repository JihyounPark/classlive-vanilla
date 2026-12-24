import { timeText } from '../core/clock-view.js';
import { html } from '../core/html.js';
import { backend } from '../data/index.js';
import { localLive, watchJoined, watchRounds } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { watchPractice } from '../practice/mirror.js';
import { alertText, appName, roomCode } from '../ui/parts.js';
import { tellClassroomOpen } from './classroom-window.js';
import { autopilot, readProgress } from './progress.js';
import { joinQr } from './qr.js';
import { questionBoard } from './question-board.js';

/** 교수 화면이 먼저 마감하고 넘기도록 기다리는 시간 */
const GRACE_MS = 2500;

/** 이 화면이 떠 있는 동안 글자와 간격을 화면 폭에 맞춰 키운다. */
const enlarge = (page) =>
  page.use('stage', () => {
    const root = document.documentElement;
    const follow = () => page.redraw();
    root.toggleAttribute('data-stage', true);
    document.addEventListener('fullscreenchange', follow);
    return {
      stop() {
        root.toggleAttribute('data-stage', false);
        document.removeEventListener('fullscreenchange', follow);
      },
    };
  });

/**
 * 프로젝터에 띄우는 강의실 화면. 진행 버튼이 없고 교수 화면을 따라 바뀐다.
 * 같은 컴퓨터에서 연습하는 동안에는 연습을 비추고, 실제 문제가 시작되면 그것을 먼저 보여 준다.
 */
export function classroom(page, room) {
  enlarge(page);
  tellClassroomOpen(page, room.code);
  const practice = watchPractice(page, room.code);
  // 이 창이 교수 화면을 덮고 있으면 브라우저가 교수 화면의 시계를 늦춘다.
  autopilot(page, room.code, room.live, readProgress(page, backend, room, room.live), GRACE_MS);
  const place = 'screen';
  if (!room.live && practice?.live) {
    const shown = { ...room, settings: practice.settings, live: localLive(practice.live) };
    return classroomView(page, { store: practice.store, room: shown, practice: true, place });
  }
  return classroomView(page, { store: backend, room, place });
}

/**
 * 진행 중이면 문제를, 아니면 들어오는 방법을 보인다.
 * still은 교수 화면의 미리 보기다. 누를 것을 두지 않는다.
 */
export function classroomView(page, { store, room, practice = false, still = false, place }) {
  const { code, live } = room;
  if (!live || live.qr) {
    return html`<main class="stage joining" data-key="joining">
      <div class="stage-head">
        <p class="stage-name">${appName()} ${room.title}</p>
        ${!still && fullScreenButton()}
      </div>
      ${joinGuide(room, watchJoined(page, store, code))}
    </main>`;
  }
  const { values, present, first, failed } = watchRounds(page, store, code, live);
  return html`<main class="stage" data-key="${live.questionId}">
    ${questionHeader(room, values.length, present, [
      practice && html`<span class="text-xl semi soft">${t('연습 중')}</span>`,
      !still && fullScreenButton(),
    ])}
    ${failed &&
    alertText(t('응답을 받지 못하고 있습니다. 화면을 새로고침해 주세요.'), 'stage-problem')}
    ${questionBoard(page, {
      store,
      code,
      live,
      values,
      first,
      showResult: live.showResult,
      readOnly: true,
      chart: room.settings.chart,
      place,
    })}
  </main>`;
}

export const joinAddress = () => `${location.host}${location.pathname}`.replace(/\/$/, '');

/** 강의실 화면에 크게 띄우는 입장 안내. 입장을 마감하면 QR과 번호를 내린다. */
function joinGuide({ code, entry }, joined) {
  const count =
    joined !== null && html`<p class="stage-joined nums">${t('들어온 학생 {1}명', joined)}</p>`;
  if (entry !== 'open') {
    return html`<div class="join-closed">
      <h1>${entry === 'ended' ? t('끝난 퀴즈입니다') : t('입장이 마감되었습니다')}</h1>
      ${entry !== 'ended' && count}
    </div>`;
  }
  return html`<div class="join-guide">
    ${joinQr(code)}
    <section>
      <h1>${t('카메라로 QR을 찍거나')}<br />${t('접속해 방 번호를 입력하세요')}</h1>
      <p class="stage-address">${joinAddress()}</p>
      ${roomCode(code, 'large')} ${count}
    </section>
  </div>`;
}

/** 답을 받는 중인지 색과 글자로 알린다. */
export const openMark = (open) => html`<span class="open-mark ${open ? 'open' : ''}">
  ${open ? t('답변 받는 중') : t('마감')}
</span>`;

/** 방 번호, 남은 시간, 몇 명이 답했는지 */
const questionHeader = ({ code, live }, answered, present, extra) => html`<header
  class="question-header"
>
  <div>
    <span class="question-brand">${appName(true)}</span>
    <span class="question-code-label">${t('방 번호')}</span>
    ${roomCode(code, 'small')} ${extra}
  </div>
  <div class="question-now">
    ${live.open && live.timer && timeText(live.timer, 'stage-time')} ${openMark(live.open)}
    <span class="nowrap nums">
      ${t('응답')} <strong data-testid="answer-count">${answered}</strong> /
      <span data-testid="present-count">${present}</span>${t('명')}
    </span>
  </div>
</header>`;

function fullScreenButton() {
  if (document.fullscreenElement || !document.fullscreenEnabled) return '';
  return html`<button
    type="button"
    class="link-button"
    data-key="full"
    onclick="${() => document.documentElement.requestFullscreen().catch(() => {})}"
  >
    ${t('전체 화면')}
  </button>`;
}
