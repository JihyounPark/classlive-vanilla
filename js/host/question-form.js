import { attr, html } from '../core/html.js';
import { action } from '../core/page.js';
import { isKorean, originalOf, splitEdit } from '../data/english.js';
import { getLang, t } from '../i18n/index.js';
import { alertText, dialog, viewSwitch } from '../ui/parts.js';
import { phonePreview } from './phone-preview.js';
import { TYPE_NAMES } from './question-types.js';
import { timeSelect } from './time-select.js';

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;
const MAX_SAMPLES = 30;

/** 쉼표나 줄바꿈으로 나눈 예상 답. 학생이 쓸 수 있는 40자를 넘지 않게 한다. */
const splitSamples = (text) =>
  text
    .split(/[,\n]/)
    .map((sample) => sample.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, MAX_SAMPLES);

/** 입력란의 처음 상태 */
function startForm(question) {
  const saved = question?.type === 'choice' ? question.options : [];
  const form = {
    type: question?.type ?? 'choice',
    text: question?.text ?? '',
    options: [...saved, ...Array(Math.max(0, 4 - saved.length)).fill('')],
    ends: question?.type === 'scale' ? question.options : [t('전혀 아니다'), t('매우 그렇다')],
    /** 정답 보기의 입력란 번호 */
    correct: question?.answer ?? null,
    samples: question?.samples.join(', ') ?? '',
    seconds: question?.seconds ?? null,
  };
  return {
    form,
    first: JSON.stringify(form),
    // 쓰는 도중 다른 창에서 말을 바꿔도 처음 연 말로 끝까지 나눈다.
    english: getLang() === 'en',
    // 영어로 고치는 문제는 칸마다 원문과 고치기 전의 영어를 기억해 두었다가, 저장할 때 다시 나눈다.
    source: question && {
      shown: question,
      origin: originalOf(question),
      saved: question.english ?? [],
    },
  };
}

/** 입력란의 글을 저장할 문제로 바꾼다. */
function readForm({ form, english, source }) {
  const { type, text, options, ends, correct, samples, seconds } = form;
  // 비워 둔 보기는 빼고 낸다.
  const filled = options.map((option) => option.trim()).filter(Boolean);
  // 비워 둔 보기를 빼면 번호가 당겨진다. 정답 칸을 비웠으면 정답이 없는 문제로 본다.
  const answer =
    type === 'choice' && correct !== null && options[correct]?.trim()
      ? options.slice(0, correct).filter((option) => option.trim()).length
      : null;
  /** 지금 화면에 쓴 그대로. 미리보기에 쓴다. */
  const written = {
    type,
    text: text.trim(),
    options: { choice: filled, scale: ends.map((end) => end.trim()), short: [] }[type],
    answer,
    samples: type === 'short' ? splitSamples(samples) : [],
    seconds,
  };

  // 영어 화면에서 고친 글은 원문과 영어로 나눈다.
  const same = source?.shown.type === type;
  const splitText =
    english && source
      ? splitEdit(written.text, source.shown.text, source.origin.text)
      : { from: written.text };
  const splitOptions = { choice: options, scale: ends, short: [] }[type]
    .map((option, index) => ({ now: option.trim(), index }))
    .filter(({ now }) => now || type === 'scale')
    .map(({ now, index }) =>
      english && same
        ? splitEdit(now, source.shown.options[index], source.origin.options[index])
        : { from: now },
    );
  const edits = [splitText, ...splitOptions].flatMap((edit) => edit.english ?? []);
  const saved = source?.saved ?? [];
  const draft = {
    ...written,
    text: splitText.from,
    options: splitOptions.map(({ from }) => from),
    english: [...edits, ...saved.filter(({ from }) => !edits.some((edit) => edit.from === from))],
  };
  const kept = new Set([draft.text, ...draft.options]);
  return {
    written,
    draft,
    same,
    empty: text.trim() === '' && filled.length === 0,
    ready: text.trim() !== '' && (type !== 'choice' || filled.length >= MIN_OPTIONS),
    /** 원문을 바꿔서 쓸 수 없게 된, 직접 고친 영어 */
    lost: saved.filter(({ from, edited }) => edited && !kept.has(from)),
  };
}

/**
 * question이 있으면 고치고, 없으면 새로 만든다. 새로 만들 때는 저장한 뒤 입력란을 비운다.
 * onStart: 저장하고 바로 시작한다. 방 안에서만 쓴다. onDirty: 저장하지 않은 내용이 있는지 알린다.
 * preview: 옆에 학생 화면 모양을 함께 보인다. extra: 버튼 줄 끝에 더 놓을 것
 */
export function questionForm(page, key, { question, onSave, onCancel, onStart, onDirty, preview, extra }) {
  const my = page.use(`question-form/${key}`, () => startForm(question));
  const { busy, error, run } = action(page, `question-form/${key}`);
  const { form, english, source } = my;
  const { written, draft, same, empty, ready, lost } = readForm(my);
  const translated = source?.shown.original !== undefined;

  // 저장하는 동안에는 이미 보낸 내용이므로 버릴지 묻지 않는다.
  onDirty?.(!busy && (question ? JSON.stringify(form) !== my.first : !empty));

  const change = (part) => {
    Object.assign(form, part);
    page.redraw();
  };
  const send = (save) =>
    run(async () => {
      await save(draft);
      if (!question) change({ text: '', options: ['', '', '', ''], correct: null, samples: '' });
    });
  const replace = (list, index, value) => list.map((old, i) => (i === index ? value : old));
  /** 영어로 고치는 칸 아래에 보일 원문 */
  const korean = (origin) =>
    translated &&
    origin &&
    isKorean(origin) &&
    html`<p class="origin soft mt-1" lang="ko">${t('한국어: {1}', origin)}</p>`;

  const optionRow = (option, index) => html`<div class="option">
    <div class="option-row">
      <input
        class="field"
        aria-label="${t('보기 {1}', index + 1)}"
        value="${option}"
        oninput="${({ target }) => change({ options: replace(form.options, index, target.value) })}"
        maxlength="${english ? 100 : 40}"
        autocomplete="off"
        placeholder="${t('보기 {1}', index + 1)}"
      />
      <button
        type="button"
        class="correct-button"
        aria-label="${t('{1}번을 정답으로', index + 1)}"
        aria-pressed="${form.correct === index}"
        ${attr('disabled', !option.trim())}
        onclick="${() => change({ correct: form.correct === index ? null : index })}"
      >
        ${t('✓ 정답')}
      </button>
    </div>
    ${same && korean(source?.origin.options[index])}
  </div>`;

  const choice = () => html`<div class="options ${preview ? 'two' : ''}">
      ${form.options.map(optionRow)}
    </div>
    ${form.options.length < MAX_OPTIONS &&
    html`<button
      type="button"
      class="link-button mt-1"
      onclick="${() => change({ options: [...form.options, ''] })}"
    >
      ${t('보기 추가')}
    </button>`}
    <p class="soft mt-2">
      ${t(
        '보기는 2개 이상 쓰세요. 비워 둔 보기는 학생에게 보이지 않습니다. 정답은 고르지 않아도 되며, 답변을 마감하고 “정답 표시”를 체크해야 학생에게 보입니다.',
      )}
    </p>`;

  const scale = () => html`<div class="ends">
    ${[t('1점의 뜻'), t('5점의 뜻')].map(
      (label, index) => html`<label class="semi soft">
        ${label}
        <input
          class="field mt-1"
          value="${form.ends[index]}"
          oninput="${({ target }) => change({ ends: replace(form.ends, index, target.value) })}"
          maxlength="${english ? 40 : 20}"
          autocomplete="off"
        />
        ${same && korean(source?.origin.options[index])}
      </label>`,
    )}
  </div>`;

  const short = () => html`<div class="mt-4">
    <p class="soft">${t('학생이 40자까지 직접 씁니다. 결과는 워드클라우드로 나타납니다.')}</p>
    <label for="samples" class="block semi soft mt-4">${t('연습용 예상 답 (선택)')}</label>
    <input
      id="samples"
      class="field mt-1"
      value="${form.samples}"
      oninput="${({ target }) => change({ samples: target.value })}"
      maxlength="400"
      autocomplete="off"
      placeholder="${t('예: 재미있어요, 어려워요, 신기해요')}"
    />
    <p class="soft mt-2">
      ${t('쉼표로 나눠 쓰면 연습할 때 가상 학생이 이 답을 씁니다. 학생에게는 보이지 않습니다.')}
    </p>
  </div>`;

  const body = html`<form
    class="question-form"
    data-key="${key}"
    onsubmit="${(event) => {
      event.preventDefault();
      if (ready) send(onSave);
    }}"
  >
    <fieldset ${attr('disabled', busy)}>
      <div class="row between">
        <label for="question" class="text-2xl strong">${t('문제##one')}</label>
        ${viewSwitch({
          label: t('문제 유형'),
          options: [
            { value: 'choice', label: TYPE_NAMES.choice },
            { value: 'scale', label: t('척도 1~5') },
            { value: 'short', label: TYPE_NAMES.short },
          ],
          value: form.type,
          onChange: (type) => change({ type }),
        })}
      </div>
      <textarea
        id="question"
        class="field mt-3"
        oninput="${({ target }) => change({ text: target.value })}"
        maxlength="${english ? 300 : 120}"
        rows="2"
        placeholder="${t('학생에게 물어볼 내용을 쓰세요')}"
      >
${form.text}</textarea
      >
      ${korean(source?.origin.text)} ${{ choice, scale, short }[form.type]()}
      <div class="row mt-5">
        <label for="seconds" class="text-lg strong">${t('풀이 시간')}</label>
        ${timeSelect({ id: 'seconds', value: form.seconds, onChange: (seconds) => change({ seconds }) })}
        <span class="soft">${t('시간이 끝나면 저절로 마감됩니다.')}</span>
      </div>
      ${translated &&
      html`<p class="hint mt-4">
        ${t(
          '영어는 자동 번역입니다. 여기서 고치면 영어만 따로 저장되고 한국어 원문은 바뀌지 않습니다. 보기를 지우거나 더하면 한국어에서도 함께 바뀝니다.',
        )}
      </p>`}
      ${!english &&
      lost.length > 0 &&
      html`<p class="hint mt-4" role="status">
        ${t(
          '한국어를 바꾼 부분은 영어를 새로 번역합니다. 직접 고쳐 둔 영어: {1}',
          lost.map(({ to }) => `“${to}”`).join(', '),
        )}
      </p>`}
      <div class="form-buttons">
        <button type="submit" class="button primary" ${attr('disabled', !ready || busy)}>
          ${busy ? t('저장하는 중') : question ? t('고친 내용 저장') : t('목록에 저장')}
        </button>
        ${onStart &&
        !question &&
        html`<button
          type="button"
          class="button secondary"
          data-key="start"
          ${attr('disabled', !ready || busy)}
          onclick="${() => send(onStart)}"
        >
          ${t('저장하고 바로 시작')}
        </button>`}
        ${onCancel &&
        html`<button
          type="button"
          class="button secondary"
          data-key="cancel"
          ${attr('disabled', busy)}
          onclick="${onCancel}"
        >
          ${question ? t('취소') : t('닫기')}
        </button>`}
        ${extra}
      </div>
      ${alertText(error, 'mt-3')}
    </fieldset>
  </form>`;

  if (!preview) return body;
  return html`<div class="form-and-phone">${body} ${phonePreview(written)}</div>`;
}

export const editQuestionDialog = (page, { question, onSave, onClose }) =>
  dialog(
    { label: t('문제 고치기'), onClose, size: 'large' },
    html`<h2 class="text-2xl strong mb-4">${t('문제 고치기')}</h2>
      ${questionForm(page, `dialog/${question.id}`, {
        question,
        onSave: async (draft) => {
          await onSave(draft);
          onClose();
        },
        onCancel: onClose,
      })}`,
  );
