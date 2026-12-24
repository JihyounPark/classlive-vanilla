import { attr, html } from '../core/html.js';
import { readResults, watchLibrary } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { message, viewSwitch } from '../ui/parts.js';
import { chartChoices } from './chart-choices.js';
import { chartOptions } from './charts.js';
import { compareRooms } from './compare-rooms.js';
import { TYPE_NAMES } from './question-types.js';
import { resultCard } from './result-card.js';
import { findSet, groupRooms, mergeResults, openedText, participants, roomName } from './room-sets.js';

const ALL = 'all';

/** 방을 열지 않고 결과만 본다. 주소에 room이 있으면 그 방만, 없으면 기본틀로 연 방을 모두 합치거나 견준다. */
export function resultsPage(page, address) {
  const { library, failed: listFailed } = watchLibrary(page);
  const my = page.use('results-page', () => ({ way: 'room', picked: null, pickedRoom: ALL }));
  const change = (part) => {
    Object.assign(my, part);
    page.redraw();
  };
  const charts = chartChoices(page);

  const set = findSet(library ? groupRooms(library.rooms) : [], address.code);
  // 분반 순서대로 보이게 먼저 연 방부터 놓는다.
  const inSet = [...(set?.rooms ?? [])].reverse();
  const single = inSet.find((room) => room.code === address.room);
  const rooms = single ? [single] : inSet;
  const { results, failed } = readResults(
    page,
    rooms.map((room) => room.code),
  );

  if (listFailed || failed) return message(t('결과를 읽지 못했습니다. 화면을 새로고침해 주세요.'));
  if (!library || (set && !results)) return message(t('결과를 읽는 중'));
  if (!set) {
    return message(
      t('없는 기본틀입니다'),
      html`<a class="button secondary" href="#/host/previous">${t('이전 방으로')}</a>`,
    );
  }

  const all = rooms.map((room) => ({ room, results: results.get(room.code) ?? [] }));
  const chosen = single ? all[0] : all.find(({ room }) => room.code === my.pickedRoom);

  function content() {
    if (single) return html`<section class="card roomy">${resultList(all, chosen, charts)}</section>`;
    if (my.way === 'room') {
      const total = all.reduce((sum, one) => sum + participants(one), 0);
      const items = all.map((one) => ({
        value: one.room.code,
        title: roomName(one.room),
        note: t('{1}명 참여{2}', participants(one), one.room.name ? ` · ${openedText(one.room)}` : ''),
      }));
      const note = t('{1}명 참여 · 방 {2}개', total, rooms.length);
      return split({
        label: t('연 방'),
        title: t('연 방 {1}개', rooms.length),
        value: chosen?.room.code ?? ALL,
        onChange: (pickedRoom) => change({ pickedRoom }),
        items: [{ value: ALL, title: t('모두 합침'), note }, ...items],
        body: resultList(all, chosen, charts),
      });
    }
    const merged = mergeResults(all);
    const question = merged.find(({ key }) => key === my.picked) ?? merged[0];
    if (!question) return html`<section class="card">${nothing()}</section>`;
    return split({
      label: t('문제'),
      title: t('문제 {1}개', merged.length),
      value: question.key,
      onChange: (picked) => change({ picked }),
      items: merged.map((entry, index) => ({
        value: entry.key,
        title: `${index + 1}. ${entry.question.text}`,
        note: TYPE_NAMES[entry.question.type],
      })),
      body: compareRooms({
        number: merged.indexOf(question) + 1,
        merged: question,
        rooms,
        chart: charts.chartOf(question.key),
        onChart: (chart) => charts.setChart(question.key, chart),
      }),
    });
  }

  return html`<header class="results-header">
      <div class="row">
        <a class="button secondary compact" href="#/host/previous/${set.id}">${t('나가기')}</a>
        <h1 class="text-xl strong">
          ${t('{1} {2}결과', set.title, single && `· ${roomName(single)} `)}
        </h1>
      </div>
      <div class="row results-way">
        <p class="soft">${t('방은 열리지 않습니다. 이 화면은 교수님만 봅니다.')}</p>
        ${!single &&
        viewSwitch({
          compact: true,
          label: t('결과 보는 방법'),
          options: [
            { value: 'room', label: t('방별로 보기') },
            { value: 'question', label: t('문제별로 보기') },
          ],
          value: my.way,
          onChange: (way) => change({ way }),
        })}
      </div>
    </header>
    <main class="results">${content()}</main>`;
}

const nothing = () =>
  html`<p class="text-lg soft mt-4">${t('아직 낸 문제가 없어 보여 줄 결과가 없습니다.')}</p>`;

/** 문제마다 한 칸씩. chosen이 없으면 모든 방을 합친 결과다. */
function resultList(all, chosen, { chartOf, setChart, setAll }) {
  const total = all.reduce((sum, one) => sum + participants(one), 0);
  const cards = mergeResults(chosen ? [chosen] : all).map((entry, index) => ({
    ...entry,
    number: chosen
      ? chosen.results.find((result) => result.question.id === entry.question.id).position + 1
      : index + 1,
  }));
  const shown = cards.filter(({ question }) => question.type !== 'short').map(({ key }) => chartOf(key));
  return html`<div class="row between">
      <h2 class="text-2xl strong">
        ${chosen ? roomName(chosen.room) : t('모두 합침')}
        <span class="text-lg semi soft">
          ${chosen
            ? t('{1}명 참여', participants(chosen))
            : t('방 {1}개 · {2}명 참여', all.length, total)}
        </span>
      </h2>
      ${shown.length > 1 &&
      html`<div class="row semi soft">
        ${t('차트 한꺼번에')}
        ${viewSwitch({
          compact: true,
          label: t('모든 문제의 차트 모양'),
          options: chartOptions(),
          value: shown.every((chart) => chart === shown[0]) ? shown[0] : null,
          onChange: setAll,
        })}
      </div>`}
    </div>
    ${cards.length === 0
      ? nothing()
      : html`<ol class="all-results large" aria-label="${t('문제별 결과')}">
          ${cards.map(({ key, question, number, values, count }) =>
            resultCard(key, {
              question,
              number,
              values,
              count,
              hidden: [],
              chart: chartOf(key),
              onChart: (chart) => setChart(key, chart),
            }),
          )}
        </ol>`}`;
}

/** 왼쪽에서 고르고 오른쪽에서 본다. 휴대폰에서는 고르는 목록을 한 줄로 줄인다. */
const split = ({ label, title, items, value, onChange, body }) => html`<div class="split">
  <select
    class="narrow-only"
    aria-label="${label}"
    onchange="${({ target }) => onChange(target.value)}"
  >
    ${items.map(
      (item) =>
        html`<option value="${item.value}" ${attr('selected', item.value === value)}>
          ${item.title}
        </option>`,
    )}
  </select>
  <nav class="card wide-only" aria-label="${label}">
    <h2 class="text-xl strong mb-3">${title}</h2>
    <ul class="stack">
      ${items.map(
        (item) => html`<li data-key="${item.value}">
          <button
            type="button"
            class="pick-card"
            aria-pressed="${item.value === value}"
            onclick="${() => onChange(item.value)}"
          >
            <span class="block text-lg snug strong">${item.title}</span>
            <span class="block soft">${item.note}</span>
          </button>
        </li>`,
      )}
    </ul>
  </nav>
  <section class="card roomy" data-key="${value}">${body}</section>
</div>`;
