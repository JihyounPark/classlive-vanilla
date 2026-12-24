import { attr, html } from '../core/html.js';
import { state } from '../core/page.js';
import { t } from '../i18n/index.js';
import {
  insertTicked,
  listedQuestions,
  move,
  NO_PICKS,
  removeRow,
  tickAll,
  tickOne,
  toggleRow,
  ungroupedQuestions,
} from './pick.js';
import { TYPE_NAMES } from './question-types.js';
import { timeSelect } from './time-select.js';

/** 고른 문제와, 이 방에서만 바꾼 풀이 시간 */
export function readPicks(page, library) {
  const my = page.use('picks', () => ({ picks: NO_PICKS, times: {} }));
  const { picks, times } = my;
  const change = (part) => {
    Object.assign(my, part);
    page.redraw();
  };
  const listed = library
    ? listedQuestions(library, picks).map((question) =>
        times[question.id] === undefined ? question : { ...question, seconds: times[question.id] },
      )
    : [];
  return {
    picks,
    listed,
    picked: listed.filter(({ id }) => !picks.off.includes(id)),
    setPicks: (next) => change({ picks: next }),
    setTime: (ids, seconds) =>
      change({ times: { ...my.times, ...Object.fromEntries(ids.map((id) => [id, seconds])) } }),
    /** 만들어 둔 문제의 시간을 고쳤으면 그 값을 따른다. */
    forgetTime: (id) =>
      change({ times: Object.fromEntries(Object.entries(my.times).filter(([key]) => key !== id)) }),
  };
}

/** 이미 넣은 문제에 체크상자 대신 두는 표시 */
const added = () => html`<span class="added" role="img" aria-label="${t('이미 넣음')}">✓</span>`;

function groupBox(page, { key, title, questions, picks, hidden, onChange }) {
  const open = state(page, `group-open/${key}`, false);
  const ids = questions.map(({ id }) => id);
  const inside = ids.filter((id) => picks.rows.includes(id)).length;
  const left = ids.length - inside;
  const ticked = ids.filter((id) => picks.ticked.includes(id)).length;
  const done = ids.length > 0 && left === 0;
  const counts = [
    inside > 0 && (left === 0 ? t('{1}개 모두 넣음', inside) : t('{1}개 넣음', inside)),
    ticked > 0 ? t('{1} / {2}개', ticked, left) : inside === 0 && t('{1}개', ids.length),
  ].filter(Boolean);

  const row = (question, index) => {
    const already = picks.rows.includes(question.id);
    const name = html`<span class="grow snug semi">
      ${hidden ? t('문제 {1} (내용 가림)', index + 1) : question.text}
    </span>`;
    return html`<li data-key="${question.id}">
      ${already
        ? html`<div class="group-row soft">${added()} ${name}</div>`
        : html`<label class="group-row">
            <input
              type="checkbox"
              ${attr('checked', picks.ticked.includes(question.id))}
              onchange="${() => onChange(tickOne(picks, question.id))}"
            />
            ${name}
          </label>`}
    </li>`;
  };

  return html`<div class="group-box ${ticked ? 'ticked' : ''}" data-key="${key}">
    <div class="group-head">
      ${done
        ? added()
        : html`<input
            type="checkbox"
            aria-label="${t('{1} 전체', title)}"
            ${attr('disabled', ids.length === 0)}
            ${attr('checked', ticked > 0 && ticked === left)}
            ${attr('data-partly', ticked > 0 && ticked < left)}
            onchange="${() => onChange(tickAll(picks, ids))}"
          />`}
      <button
        type="button"
        class="group-open"
        aria-expanded="${open.value}"
        onclick="${() => open.set(!open.value)}"
      >
        <span class="grow text-lg snug strong ${done ? 'soft' : ''}">${title}</span>
        <span class="group-count soft">${counts.join('\n')}</span>
        <span class="blue" aria-hidden="true">${open.value ? '▴' : '▾'}</span>
      </button>
    </div>
    ${open.value &&
    html`<ul class="group-rows" aria-label="${t('{1} 문제', title)}">
      ${questions.map(row)}
    </ul>`}
  </div>`;
}

/** 만들어 둔 그룹을 펼쳐 문제를 고르고, "넣기"로 낼 문제 목록에 보낸다. 넣은 뒤로 두 목록은 따로 움직인다. */
export function groupPicker(page, { library, picks, hidden = false, onChange }) {
  const { questions, groups } = library;
  if (questions.length === 0) {
    return html`<div>
      <p class="text-lg soft">${t('아직 만들어 둔 문제가 없습니다.')}</p>
      <a class="button secondary mt-3" href="#/host/questions">${t('문제 만들러 가기')}</a>
    </div>`;
  }
  const loose = ungroupedQuestions(library);
  const count = picks.ticked.length;
  const box = (key, title, list) =>
    groupBox(page, { key, title, questions: list, picks, hidden, onChange });
  return html`<div class="stack">
    ${groups.map(({ id, title, questionIds }) =>
      box(
        id,
        title,
        questionIds.flatMap((each) => questions.find((question) => question.id === each) ?? []),
      ),
    )}
    ${loose.length > 0 && box('loose', t('그룹에 없는 문제'), loose)}
    <button
      type="button"
      class="button primary full mt-1"
      ${attr('disabled', count === 0)}
      onclick="${() => onChange(insertTicked(picks))}"
    >
      ${count ? t('고른 문제 {1}개 넣기', count) : t('넣을 문제를 체크하세요')}
    </button>
  </div>`;
}

/**
 * 낼 문제의 목록. 체크를 풀어도 자리에 남아 다시 체크할 수 있다.
 * rows의 풀이 시간은 이 방에서 바꾼 값이고, current는 아래에 미리 보고 있는 문제의 id다.
 */
export function pickedRows(page, { rows, picks, hidden = false, current, onChange, onTime, onPreview }) {
  // 휴대폰에서는 체크만 먼저 보이고, 시간과 순서는 펼쳐서 바꾼다.
  const detail = state(page, 'picked-detail', false);
  if (rows.length === 0) return '';
  const common = new Set(rows.map(({ seconds }) => seconds));
  const fold = detail.value ? '' : 'folded';
  let number = 0;

  const row = (question, index) => {
    const { id } = question;
    const on = !picks.off.includes(id);
    if (on) number += 1;
    const seen = id === current;
    const name = hidden ? t('문제 {1} (내용 가림)', index + 1) : question.text;
    const text = html`<span class="block text-lg snug semi ${on ? '' : 'soft'}">${name}</span>
      <span class="block snug soft">
        ${TYPE_NAMES[question.type]}${!on && t(' · 이번에는 내지 않음')}
      </span>`;
    const mover = (by, mark, label) => html`<button
      type="button"
      class="small-button"
      data-key="${mark}"
      aria-label="${label}"
      ${attr('disabled', index + by < 0 || index + by >= rows.length)}
      onclick="${() => onChange({ ...picks, rows: move(rows.map((each) => each.id), index, by) })}"
    >
      ${mark}
    </button>`;
    const remove = (look) => html`<button
      type="button"
      class="remove ${look}"
      data-key="remove"
      aria-label="${t('{1}번째 문제 목록에서 빼기', index + 1)}"
      onclick="${() => onChange(removeRow(picks, id))}"
    >
      ✕
    </button>`;
    return html`<li class="picked-row ${seen ? 'seen' : ''}" data-key="${id}">
      <div class="picked-main">
        <input
          type="checkbox"
          aria-label="${t('{1} 내기', name)}"
          ${attr('checked', on)}
          onchange="${() => onChange(toggleRow(picks, id))}"
        />
        <span class="number ${seen && on ? 'now' : ''}">${on ? number : '–'}</span>
        ${onPreview
          ? html`<button
              type="button"
              class="picked-name"
              aria-pressed="${seen}"
              onclick="${() => onPreview(id)}"
            >
              ${text}
            </button>`
          : html`<span class="grow">${text}</span>`}
        ${remove('narrow-only')}
      </div>
      <div class="picked-tools ${fold}">
        ${timeSelect({
          label: t('{1}번째 문제 풀이 시간', index + 1),
          value: question.seconds,
          onChange: (seconds) => onTime([id], seconds),
        })}
        ${mover(-1, '▲', t('{1}번째 문제 위로', index + 1))}
        ${mover(1, '▼', t('{1}번째 문제 아래로', index + 1))} ${remove('wide-only')}
      </div>
    </li>`;
  };

  return html`<ol class="picked-rows" aria-label="${t('낼 문제')}">
      ${rows.map(row)}
    </ol>
    <button
      type="button"
      class="link-button narrow-only mt-2"
      onclick="${() => detail.set(!detail.value)}"
    >
      ${detail.value ? t('시간과 순서 접기') : t('시간과 순서 바꾸기')}
    </button>
    <label class="picked-tools all text-lg soft mt-3 ${fold}">
      ${t('풀이 시간 한꺼번에 바꾸기')}
      ${timeSelect({
        value: common.size === 1 ? [...common][0] : undefined,
        onChange: (seconds) => onTime(rows.map(({ id }) => id), seconds),
      })}
    </label>`;
}
