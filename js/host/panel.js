import { timeBar, timeText } from '../core/clock-view.js';
import { go } from '../core/go.js';
import { attr, html } from '../core/html.js';
import { action, isWide, state } from '../core/page.js';
import { englishOf, missingEnglish, originalOf } from '../data/english.js';
import {
  answersId,
  backend as savedBackend,
  extendTimer,
  pauseTimer,
  resumeTimer,
} from '../data/index.js';
import { watchAnswers, watchHiddenWords, watchJoined, watchRounds } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { alertText, chip, roomCode, step, viewSwitch } from '../ui/parts.js';
import { secondsText } from '../ui/time.js';
import { confirmEnd, confirmFinish, confirmStep, confirmStop } from './confirm.js';
import { entryCard } from './entry-card.js';
import { brand } from './header.js';
import { hideContent } from './hide-content.js';
import { importDialog } from './import-dialog.js';
import { moreMenu } from './more-menu.js';
import { autopilot, readProgress } from './progress.js';
import { questionBoard } from './question-board.js';
import { previewDialog } from './question-view.js';
import { resultCard } from './result-card.js';
import { rememberSettings } from './room-settings.js';
import { screenCard } from './screen-card.js';
import { quickSettings } from './settings.js';
import { timeSelect } from './time-select.js';

/** 버튼 자리가 바뀐 뒤 누르기를 받지 않는 시간 */
const SETTLE_MS = 700;

/**
 * 마감되거나 다음 문제로 넘어가면 버튼 자리가 바뀐다. 시간이 끝나는 순간 누르거나 두 번 누른 것이
 * 새로 그 자리에 온 버튼으로 가지 않게 잠깐 기다린다.
 */
function isSettled(page, now) {
  // 처음 열었을 때는 기다릴 것이 없다.
  const it = page.use('settled', () => ({
    step: now,
    settled: true,
    timer: undefined,
    stop() {
      clearTimeout(this.timer);
    },
  }));
  if (it.step !== now) {
    it.step = now;
    it.settled = false;
    clearTimeout(it.timer);
    it.timer = setTimeout(() => {
      it.settled = true;
      page.redraw();
    }, SETTLE_MS);
  }
  return it.settled;
}

/**
 * 방을 연 뒤 끝낼 때까지 쓰는 교수 화면. 학생 입장, 퀴즈 진행, 투표 현황이 늘 한 화면에 있고,
 * 퀴즈를 시작해도 화면이 바뀌지 않는다. 휴대폰에서는 아래 탭 세 개로 나눈다.
 * practice는 가상 학생으로 연습하는 중일 때만 있다 { note, onRestart, onExit }.
 * onLeave는 나가거나 방을 끝낸다. 연습에는 없다.
 */
export function panel(page, { store, room, practice, onLeave }) {
  const { code, live, settings } = room;
  const progress = readProgress(page, store, room, live);
  autopilot(page, code, live, progress);
  const { questions, at, current, next, nextIndex, close, reopen, advance } = progress;

  const { busy: saving, error, run } = action(page, 'panel');
  const busy = !isSettled(page, `${live?.questionId} ${live?.open}`) || saving;
  const [hidden, toggleHidden] = hideContent(page);
  const dialog = state(page, 'panel-dialog', null);
  const adjusting = state(page, 'panel-adjusting', false);
  const closeDialog = () => dialog.set(null);

  const asked = questions?.some((question) => question.asked) ?? false;
  const open = live?.open ?? false;
  /** 문제를 내기 시작했고 아직 낼 것이 남았거나 답을 받는 중 */
  const running = open || (asked && next !== undefined);
  const done = asked && !next && !open;

  // 투표를 시작하면 그 문제의 현황을, 이어서 연 방에서는 지난 결과를 먼저 보인다.
  const view = page.use('panel-view', () => ({
    results: live && !live.review ? 'one' : 'all',
    tab: live || practice ? 'run' : 'entry',
    voting: null,
  }));
  const voting = open ? live.questionId : null;
  if (voting !== null && voting !== view.voting) Object.assign(view, { results: 'one', tab: 'run' });
  view.voting = voting;
  const setView = (part) => {
    Object.assign(view, part);
    page.redraw();
  };
  const showAll = view.results === 'all' && asked;

  sendLateEnglish(page, store, code, live, current);

  const change = (part) => run(() => store.updateLive(code, part));
  const saveSettings = (changed) =>
    run(async () => {
      if (!practice) rememberSettings(changed);
      await store.saveSettings(code, changed);
    });
  const setTime = (ids, seconds) => run(() => store.setSeconds(code, ids, seconds));
  const revote = (question) =>
    store.startQuestion(code, question, {
      showResult: false,
      once: settings.once,
      round: 2,
      fresh: question.revoted,
    });

  // 모든 문제를 마쳤으면 방을 끝낼지, 끝내지 않고 나갈지 묻는다.
  const leave = async () => void onLeave('leaveRoom');
  const end = async () => void onLeave('endRoom');
  const exit = () => (done ? dialog.set('finish') : leave());

  // 이름(key)이 없으면 마감 전 버튼을 마감 뒤의 다른 버튼으로 바꿔 써서, 누르던 것이 엉뚱한 일을 한다.
  const button = (key, label, onClick, look = 'secondary compact') => html`<button
    type="button"
    class="button ${look}"
    data-key="${key}"
    ${attr('disabled', busy)}
    onclick="${onClick}"
  >
    ${label}
  </button>`;

  function status() {
    if (open) return chip('good', t('답변 받는 중'));
    if (done) return chip('plain', t('모두 마침'));
    if (live && !live.review) return chip('plain', t('마감'));
    return chip('plain', asked ? t('다음 문제 대기') : t('시작 전'));
  }

  /** 답을 받는 동안 할 수 있는 일 */
  function openActions() {
    const { timer } = live;
    const paused = timer?.endsAt === null;
    return html`<div class="actions-open" data-key="open">
      ${timer &&
      html`<div class="pair">
        ${button('extend', t('+ 10초'), () => change({ timer: extendTimer(timer, 10) }))}
        ${button('pause', paused ? t('시간 다시 재기') : t('시간 멈추기'), () =>
          change({ timer: paused ? resumeTimer(timer) : pauseTimer(timer) }),
        )}
      </div>`}
      ${button('close', t('지금 마감'), () => run(close), 'primary main')}
    </div>`;
  }

  const emptyActions = () => html`<div class="stack" data-key="empty">
    <p class="text-lg semi">${t('아직 문제가 없습니다.')}</p>
    ${button('import', t('만들어 둔 문제 넣기'), () => dialog.set('import'), 'primary')}
    <a class="button secondary compact" href="#/host/${code}/edit">${t('새 문제 쓰기')}</a>
  </div>`;

  /** 마감한 뒤 할 수 있는 일 */
  function closedActions() {
    const again =
      current &&
      button('revote', current.revoted ? t('두 번째 투표 다시') : t('토론하고 다시 투표'), () =>
        // 두 번째 투표를 다시 하면 그때 받은 답이 지워지므로 먼저 묻는다.
        current.revoted ? dialog.set('again') : run(() => revote(current)),
      );
    const back = live && !live.review && button('reopen', t('마감 취소'), () => run(reopen));
    const nextLabel = live
      ? t('다음 문제 ({1}번)', nextIndex + 1)
      : t('{1}번 문제부터 이어서 시작', nextIndex + 1);
    return html`<div class="stack" data-key="closed">
      ${done && html`<p class="text-lg strong wide-only">${t('모든 문제를 냈습니다')}</p>`}
      ${next && button('next', nextLabel, () => run(advance), 'primary')}
      ${live &&
      live.timer &&
      next &&
      html`<p class="countdown text-lg semi" data-key="countdown">
        <span>${timeText(live.timer)} ${t('뒤 다음 문제')}</span>
        <button
          type="button"
          class="text-link"
          ${attr('disabled', busy)}
          onclick="${() => change({ timer: null })}"
        >
          ${t('자동 넘기기 멈추기')}
        </button>
      </p>`}
      ${(back || again) && html`<div class="pair" data-key="undo">${back} ${again}</div>`}
      ${done && practice && button('restart', t('처음부터 다시'), practice.onRestart, 'primary')}
      ${done &&
      !practice &&
      html`${button('end', t('방 끝내기'), () => dialog.set('end'), 'primary')}
        <p class="snug soft wide-only">
          ${t('끝내면 결과만 남고 이어서 열 수 없습니다. 끝내지 않고 나갈 수도 있습니다.')}
        </p>
        ${button('import', t('문제 더 넣기'), () => dialog.set('import'))}`}
    </div>`;
  }

  /** 지금 할 수 있는 일. 가장 많이 쓰는 것을 크게 둔다. */
  function actions() {
    if (!questions) return '';
    if (open) return openActions();
    if (questions.length === 0) return practice ? '' : emptyActions();
    if (!asked && next) return button('start', t('퀴즈 시작'), () => run(advance), 'primary main full');
    return closedActions();
  }

  const quick = () =>
    quickSettings({
      settings,
      left: questions?.filter((question) => !question.asked) ?? [],
      onChange: saveSettings,
      onTime: setTime,
    });

  const editable = !asked || adjusting.value;
  const questionRow = (question, index) => {
    const now = index === at && live !== null;
    const past = question.asked && !now;
    const note = () => {
      if (now && open) return t('진행 중');
      if (question.revoted) return t('다시 투표함');
      return question.asked ? t('완료') : secondsText(question.seconds);
    };
    return html`<li
      class="order-row ${now ? 'now' : ''}"
      data-key="${question.id}"
      ${attr('aria-current', now && 'step')}
    >
      <span class="number">${past ? '✓' : index + 1}</span>
      <span class="order-text ${past ? 'soft' : ''}">
        ${hidden && !question.asked ? t('문제 {1} (내용 가림)', index + 1) : question.text}
      </span>
      ${!question.asked && editable
        ? timeSelect({
            label: t('{1}번 풀이 시간', index + 1),
            value: question.seconds,
            onChange: (seconds) => setTime([question.id], seconds),
            look: 'bare',
          })
        : html`<span class="order-note">${note()}</span>`}
    </li>`;
  };
  const list = () =>
    questions?.length > 0 &&
    html`<section class="order-list" aria-label="${t('문제 순서')}">
      <div class="row between">
        <h3 class="text-lg strong">${t('문제 {1}개', questions.length)}</h3>
        <span class="row">
          <button type="button" class="text-link" onclick="${toggleHidden}">
            ${hidden ? t('내용 보이기') : t('내용 가리기')}
          </button>
          <button type="button" class="text-link" onclick="${() => dialog.set('preview')}">
            ${t('미리보기')}
          </button>
        </span>
      </div>
      <ol class="mt-1">
        ${questions.map(questionRow)}
      </ol>
    </section>`;

  const adjust = () =>
    asked &&
    !done &&
    html`<div>
      <button
        type="button"
        class="link-button"
        aria-expanded="${adjusting.value}"
        onclick="${() => adjusting.set(!adjusting.value)}"
      >
        <span aria-hidden="true">${adjusting.value ? '▾' : '▸'}</span> ${t('퀴즈 설정 바꾸기')}
      </button>
      ${adjusting.value &&
      html`${quick()}
        <p class="soft mt-2">${t('다음에 시작하는 문제부터 적용됩니다.')}</p>`}
    </div>`;

  const problem = () =>
    alertText(
      progress.failed ? t('문제를 읽지 못했습니다. 화면을 새로고침해 주세요.') : error,
    );

  const which = () =>
    viewSwitch({
      compact: true,
      label: t('투표 현황 보기'),
      options: [
        { value: 'one', label: t('이 문제') },
        { value: 'all', label: t('전체 결과'), disabled: !asked },
      ],
      value: showAll ? 'all' : 'one',
      onChange: (results) => setView({ results }),
    });

  const board = () => {
    if (showAll) {
      return allResults(page, {
        store,
        room,
        questions: questions ?? [],
        disabled: busy || open,
        onPick: (question) => run(() => store.reviewQuestion(code, question)),
      });
    }
    return live ? liveBoard(page, store, room, current?.answer ?? null) : waiting(asked);
  };

  const screen = () =>
    screenCard(page, {
      store,
      room,
      correct: current?.answer ?? null,
      practice: practice !== undefined,
      onChange: change,
      onSettings: saveSettings,
    });
  const entry = () => entryCard(page, { store, room, practice: practice !== undefined });

  /** 나가는 방법. PC에서는 머리에, 휴대폰에서는 ⋯ 메뉴에 둔다. */
  const canPractice = !practice && !running && !asked && questions?.length > 0;
  const exits = practice
    ? [{ key: 'exit', label: t('연습 끝내기'), onClick: practice.onExit }]
    : running
      ? [
          { key: 'away', label: t('잠깐 나갔다 오기'), onClick: () => go('/host/rooms') },
          {
            key: 'stop',
            label: t('투표 종료하고 나가기'),
            danger: true,
            onClick: () => dialog.set('stop'),
          },
        ]
      : [{ key: 'leave', label: t('나가기'), onClick: exit }];

  function dialogs() {
    switch (dialog.value) {
      case 'preview':
        return (
          questions &&
          previewDialog(page, {
            questions,
            edit: {
              // 이미 낸 문제는 고치면 받은 답과 맞지 않게 된다.
              can: (question) => !practice && !question.asked,
              save: (question, draft) => savedBackend.updateQuestion(code, question, draft),
            },
            onClose: closeDialog,
          })
        );
      case 'stop':
        return confirmStop(page, { onConfirm: leave, onClose: closeDialog });
      case 'end':
        return confirmEnd(page, { onConfirm: end, onLeave: leave, onClose: closeDialog });
      case 'finish':
        return confirmFinish(page, { onConfirm: end, onLeave: leave, onClose: closeDialog });
      case 'import':
        return importDialog(page, {
          onImport: (drafts) => savedBackend.addQuestions(code, drafts),
          onClose: closeDialog,
        });
      case 'again':
        return (
          current &&
          confirmStep(page, {
            danger: true,
            title: t('두 번째 투표를 다시 할까요?'),
            text: t(
              '두 번째 투표에서 받은 답을 지우고 새로 받습니다. 처음 투표의 답은 그대로 남습니다.',
            ),
            confirm: t('지우고 다시 투표'),
            onConfirm: () => revote(current),
            onClose: closeDialog,
          })
        );
      default:
        return '';
    }
  }

  const answered = () => {
    const { values, present } = watchRounds(page, store, code, live);
    return html`<p class="answered nums">
      <strong data-testid="answer-count">${values.length}</strong> /
      <span data-testid="present-count">${present}</span>${t('명 응답')}
    </p>`;
  };

  const before = !asked && questions?.length > 0;
  if (isWide()) {
    return html`<main class="panel-wide">
      <header>
        <div class="panel-name">
          ${brand()}
          <h1>${room.title}</h1>
          ${practice && html`<div class="panel-note">${practice.note}</div>`}
        </div>
        <div class="row nowrap">
          ${canPractice &&
          html`<a class="link-button" href="#/host/${code}/practice">${t('가상 학생으로 연습')}</a>`}
          ${exits.map(({ key, label, danger, onClick }) =>
            button(key, label, onClick, `${danger ? 'danger-line' : 'secondary'} compact`),
          )}
        </div>
      </header>
      <div class="panel-columns">
        <div class="panel-left">${entry()} ${screen()}</div>
        <section class="card panel-run" aria-label="${t('퀴즈 진행')}">
          <div class="row between">${step(2, t('퀴즈 진행'))} ${status()}</div>
          ${open &&
          live.timer &&
          html`<div class="stack">${timeText(live.timer, 'panel-time')} ${timeBar(live.timer)}</div>`}
          ${before && quick()} ${problem()} ${actions()}
          ${list() && html`<div class="panel-list">${list()}</div>`} ${adjust()}
        </section>
        <section class="card panel-results" aria-label="${t('투표 현황')}">
          <div class="row between">
            ${step(3, t('투표 현황'))}
            <div class="row push-right">${live && !showAll && answered()} ${which()}</div>
          </div>
          ${board()}
        </section>
      </div>
      ${dialogs()}
    </main>`;
  }

  const runTab = () => html`<div class="phone-run" data-key="run">
    ${live &&
    !showAll &&
    html`<div class="row between tight">
        <span class="row semi soft">
          ${open && live.timer && timeText(live.timer, 'text-3xl')} ${t('{1}번 문제', at + 1)}
        </span>
        <span class="row">${answered()} ${status()}</span>
      </div>
      ${open && live.timer && timeBar(live.timer)}`}
    ${asked && !open && which()} ${asked ? board() : status()} ${before && quick()}
    ${asked && open && which()} ${list()} ${adjust()} ${practice?.note}
  </div>`;
  const tabs = [
    { value: 'entry', label: t('입장') },
    { value: 'run', label: t('진행') },
    { value: 'screen', label: t('강의실 화면') },
  ];
  const { tab } = view;
  return html`<main class="panel-phone">
    <header>
      <h1 class="sr-only">${room.title}</h1>
      ${roomCode(code, 'mini')}
      <span class="push-right strong good nums">
        ${t('{1}명 들어옴', watchJoined(page, store, code) ?? '-')}
      </span>
      ${moreMenu(page, 'panel', t('나가기와 다른 메뉴'), [
        canPractice && { label: t('가상 학생으로 연습'), onClick: () => go(`/host/${code}/practice`) },
        ...exits,
      ])}
    </header>
    <div class="phone-body">
      ${tab === 'entry' && entry()} ${tab === 'screen' && screen()} ${tab === 'run' && runTab()}
    </div>
    <footer>
      ${tab === 'run' && html`<div class="phone-actions">${problem()} ${actions()}</div>`}
      ${tab === 'entry' &&
      !asked &&
      (next || questions?.length === 0) &&
      html`<div class="phone-actions">${actions()}</div>`}
      <div class="phone-tabs" role="tablist" aria-label="${t('제어판')}">
        ${tabs.map(
          ({ value, label }) => html`<button
            type="button"
            role="tab"
            aria-selected="${tab === value}"
            onclick="${() => {
              setView({ tab: value });
              scrollTo(0, 0);
            }}"
          >
            ${label}
          </button>`,
        )}
      </div>
    </footer>
    ${dialogs()}
  </main>`;
}

/** 문제를 낸 뒤에 번역이 끝났으면 영어로 보는 학생에게도 보낸다. 그 사이 원문을 고친 문제는 그대로 둔다. */
function sendLateEnglish(page, store, code, live, current) {
  const sent = page.use('late-english', () => ({ text: null }));
  const english = current && englishOf(current);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const late =
    live &&
    english &&
    missingEnglish(current).length === 0 &&
    same(originalOf(live), originalOf(current)) &&
    !(live.en && same(live.en, english));
  const text = late ? JSON.stringify(english) : null;
  if (text && text !== sent.text) store.updateLive(code, { en: english }).catch(() => {});
  sent.text = text;
}

/** 지금 문제의 답. 교수에게는 늘 보이고, 마감하면 정답도 표시한다. */
function liveBoard(page, store, room, correct) {
  const { code, live, settings } = room;
  const { values, first, failed } = watchRounds(page, store, code, live);
  if (failed) return alertText(t('응답을 받지 못하고 있습니다. 화면을 새로고침해 주세요.'));
  return questionBoard(page, {
    store,
    code,
    // 강의실 화면에 무엇을 보이든 교수는 두 투표를 모두 본다.
    live: { ...live, shown: 'both', answer: live.open ? null : correct },
    values,
    first,
    showResult: true,
    readOnly: false,
    chart: settings.chart,
    place: 'panel',
  });
}

/** 낸 문제의 결과를 바둑판처럼 모아 본다. 하나를 누르면 그 결과가 강의실 화면에 뜬다. */
function allResults(page, { store, room, questions, disabled, onPick }) {
  const { code, live, settings } = room;
  const card = (question, index) => {
    if (!question.asked) return '';
    // 다시 투표했으면 마지막 결과를 보이고, 처음 결과와의 비교는 하나씩 볼 때 보인다.
    const place = answersId(question.id, question.revoted ? 2 : 1);
    const { values, failed } = watchAnswers(page, store, code, place);
    const words = watchHiddenWords(page, store, code, place);
    return resultCard(question.id, {
      question,
      number: index + 1,
      values,
      hidden: words.hidden,
      // 강의실 화면의 척도는 늘 막대이므로 여기서도 막대로 둔다.
      chart: question.type === 'choice' ? settings.chart : 'bar',
      problem:
        failed || words.failed ? t('결과를 불러오지 못했습니다. 화면을 새로고침해 주세요.') : null,
      shown: question.id === live?.baseId && !live.open && !live.qr && live.showResult,
      disabled,
      onPick: () => onPick(question),
    });
  };
  return html`<p class="soft" data-key="all-note">
      ${live?.open
        ? t('투표를 마감하면 문제를 눌러 강의실 화면에 띄울 수 있습니다.')
        : t('문제를 누르면 그 결과가 강의실 화면에 나타납니다.')}
    </p>
    <ol class="all-results" aria-label="${t('문제별 결과')}">
      ${questions.map(card)}
    </ol>`;
}

const waiting = (asked) => html`<div class="panel-waiting" data-key="waiting">
  <p class="text-2xl snug strong soft">
    ${asked ? t('다음 문제를 시작하면 여기에') : t('퀴즈를 시작하면 여기에')}<br />${t(
      '답이 실시간으로 쌓입니다',
    )}
  </p>
  <div aria-hidden="true">
    ${[1, 2, 3, 4].map(() => html`<p><span></span><span></span></p>`)}
  </div>
</div>`;
