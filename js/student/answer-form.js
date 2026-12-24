import { timeBar, timeText } from '../core/clock-view.js';
import { attr, html } from '../core/html.js';
import { lasting } from '../core/page.js';
import { AnswerClosedError, backend } from '../data/index.js';
import { watchMyAnswer } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { langSwitch } from '../ui/lang-switch.js';
import { appName, correctBadge } from '../ui/parts.js';

/** 문제에 답하는 화면 */
export function answerForm(page, room, connected) {
  const { live } = room;
  // 문제가 바뀌면 이름이 달라져, 고르던 답을 비우고 새로 시작한다.
  const my = page.use(`form/${live.questionId}`, () => ({
    draft: null,
    sending: false,
    error: null,
    told: false,
    open: live.open,
  }));
  const saved = watchMyAnswer(page, room.code, live.questionId);
  // 다시 투표할 때는 처음 낸 답을 옆에 표시해 준다.
  const before = live.round === 2 ? watchMyAnswer(page, room.code, live.baseId) : null;
  const slow = lasting(page, 'sending', my.sending, 5000);

  // 답하기 전이라도 보고 있는 학생으로 센다. 연결이 끊겨 세지 못했으면 이어진 뒤에 다시 알린다.
  const present = connected && live.open && saved === null;
  if (present && !my.told) backend.markPresent(room.code, live.questionId).catch(() => {});
  my.told = present;
  // 다시 받기 시작하면 늦었다는 안내를 지운다.
  if (live.open && !my.open) my.error = null;
  my.open = live.open;

  const submitted = saved !== undefined && saved !== null;
  // 마감 뒤에는 고르기만 하고 내지 않은 답이 낸 답처럼 보이지 않게 한다.
  const selected = live.open ? (my.draft ?? saved ?? null) : (saved ?? null);
  // 주관식은 앞뒤 공백을 뺀 글자를 보낸다.
  const value = typeof my.draft === 'string' ? my.draft.trim() : my.draft;
  const changed = value !== null && value !== '' && value !== saved;
  // 한 번만 낼 수 있으면 낸 뒤로는 바꾸지 못한다.
  const locked = live.once && submitted;
  const disabled = !live.open || my.sending || saved === undefined || locked;
  const right = !live.open && live.answer !== null && saved === live.answer;

  function pick(next) {
    my.draft = next;
    my.error = null;
    page.redraw();
  }

  async function submit(event) {
    event.preventDefault();
    if (!changed || my.sending || locked) return;
    my.sending = true;
    my.error = null;
    page.redraw();
    try {
      await backend.submitAnswer(room.code, live.questionId, value);
      my.draft = null;
    } catch (reason) {
      my.error =
        reason instanceof AnswerClosedError
          ? t('마감된 뒤에 도착해 저장되지 않았습니다.')
          : t('저장하지 못했습니다. 다시 눌러 주세요.');
    } finally {
      my.sending = false;
      page.redraw();
    }
  }

  function status() {
    if (my.sending && (!connected || slow)) return t('연결되면 저절로 보냅니다. 이 화면을 닫지 마세요.');
    if (!live.open && live.answer !== null) {
      return right ? t('정답입니다.') : t('정답은 {1}번입니다.', live.answer + 1);
    }
    if (my.error) return my.error;
    if (!live.open) return submitted ? t('표시된 답으로 제출되었습니다.') : t('제출한 답이 없습니다.');
    if (locked) return t('제출되었습니다. 한 번 낸 답은 바꿀 수 없습니다.');
    if (submitted && !changed) return t('제출되었습니다. 마감 전까지 바꿀 수 있습니다.');
    if (submitted) return t('아직 바뀌지 않았습니다. 아래 버튼을 눌러 주세요.');
    if (value !== null && value !== '') return t('아래 버튼을 눌러야 제출됩니다.');
    return live.type === 'short' ? t('답을 쓰세요.') : t('답을 하나 고르세요.');
  }

  function buttonLabel() {
    if (my.sending) return t('보내는 중');
    if (!submitted) return t('제출하기');
    return changed ? t('이 답으로 바꾸기') : html`<span aria-hidden="true">✓ </span>${t('제출됨')}`;
  }

  const inputs = { choice: choiceInput, scale: scaleInput, short: shortInput };
  const input = inputs[live.type]({ live, selected, before, disabled, pick });
  const done = live.open && submitted && !changed;
  const statusLook = my.error ? 'bad' : right || done ? 'good' : 'soft';

  return html`<main>
    <form class="answer" data-key="${live.questionId}" onsubmit="${submit}">
      <header class="answer-head">
        ${appName()} ${langSwitch()}
        <p class="answer-room semi soft">${t('{1} · {2}번 방', room.title, room.code)}</p>
      </header>
      <div class="answer-body">
        <section class="answer-question">
          ${live.open &&
          live.timer &&
          html`<div class="answer-time">
            <p class="text-lg semi soft"><span>${t('남은 시간')}</span> ${timeText(live.timer)}</p>
            ${timeBar(live.timer)}
          </div>`}
          ${live.round === 2 &&
          live.open &&
          html`<p class="answer-again">
            ${t('두 번째 투표입니다. 이야기를 나눈 뒤 다시 골라 주세요.')}
          </p>`}
          <h1>${live.text}</h1>
          ${live.once &&
          live.open &&
          !submitted &&
          html`<p class="text-lg semi soft mt-3">${t('답은 한 번만 낼 수 있습니다.')}</p>`}
        </section>
        <div class="answer-side">
          <div class="answer-input">
            ${input}
            ${typeof before === 'string' &&
            html`<p class="text-lg soft mt-3">${t('처음 낸 답: {1}', before)}</p>`}
            <p class="text-sm soft mt-5">
              ${t('참여 표시와 낸 답은 선생님이 삭제할 때까지 보관됩니다.')}
            </p>
          </div>
          <div class="answer-send">
            ${!live.open && html`<p class="text-xl strong">${t('답변이 마감되었습니다')}</p>`}
            <p role="status" class="${live.answer === null ? 'text-base' : 'text-lg'} semi ${statusLook}">
              ${status()}
            </p>
            ${live.open &&
            html`<button
              type="submit"
              class="big-button mt-3 ${done ? 'done' : ''}"
              ${attr('disabled', !changed || my.sending || locked)}
            >
              ${buttonLabel()}
            </button>`}
          </div>
        </div>
      </div>
    </form>
  </main>`;
}

const choiceInput = ({ live, selected, before, disabled, pick }) => html`<div
  class="choices"
  role="radiogroup"
  aria-label="${t('보기')}"
>
  ${live.options.map(
    (option, index) => html`<button
      type="button"
      class="choice ${live.open ? '' : 'closed'}"
      role="radio"
      aria-checked="${selected === index}"
      ${attr('disabled', disabled)}
      onclick="${() => pick(index)}"
    >
      <span class="choice-number">${index + 1}</span>
      <span>
        ${option}
        ${index === before && html`<span class="choice-first">${t('처음 낸 답')}</span>`}
        ${!live.open && index === live.answer && correctBadge()}
      </span>
    </button>`,
  )}
</div>`;

const scaleInput = ({ live, selected, before, disabled, pick }) => html`<div class="answer-scale">
  <div class="scores" role="radiogroup" aria-label="${t('점수')}">
    ${[1, 2, 3, 4, 5].map(
      (score) => html`<button
        type="button"
        class="score"
        role="radio"
        aria-checked="${selected === score}"
        ${attr('disabled', disabled)}
        onclick="${() => pick(score)}"
      >
        ${score} ${score === before && html`<span class="score-first">${t('처음')}</span>`}
      </button>`,
    )}
  </div>
  <p class="scale-ends semi soft mt-2">
    <span>1 ${live.options[0]}</span>
    <span>5 ${live.options[1]}</span>
  </p>
</div>`;

const shortInput = ({ selected, disabled, pick }) => html`<div class="answer-short">
  <input
    class="field"
    aria-label="${t('내 답')}"
    value="${typeof selected === 'string' ? selected : ''}"
    oninput="${(event) => pick(event.target.value)}"
    maxlength="40"
    ${attr('disabled', disabled)}
    autocomplete="off"
    enterkeyhint="send"
    placeholder="${t('짧게 쓰세요 (40자까지)')}"
  />
  <p class="soft mt-3">
    ${t('답은 교실 화면에 보일 수 있습니다. 이름이나 연락처는 쓰지 마세요.')}
  </p>
</div>`;
