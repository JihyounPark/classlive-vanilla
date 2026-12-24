import { html } from '../core/html.js';
import { t } from '../i18n/index.js';
import { viewSwitch } from '../ui/parts.js';
import { bar, chartOptions } from './charts.js';
import { TYPE_NAMES } from './question-types.js';
import { numbered, pieList, scored, wordRanks } from './result-card.js';
import { roomName } from './room-sets.js';
import { tallyChoices, tallyScale } from './tally.js';

/** 한 문제의 결과를 방마다 나란히 견준다. 인원이 달라 막대는 비율로 그린다. */
export function compareRooms({ number, merged, rooms, chart, onChart }) {
  const { question } = merged;
  const { type } = question;
  // answers가 null이면 이 방에서는 내지 않은 문제다.
  const columns = [
    { key: 'all', name: t('모두 합침'), answers: merged },
    ...rooms.map((room) => ({
      key: room.code,
      name: roomName(room),
      answers: merged.rooms.get(room.code) ?? null,
    })),
  ];

  function result() {
    if (type === 'short') return sections(columns, (values) => wordRanks(values, []));
    if (chart !== 'pie') return table(columns, question);
    if (type === 'choice') {
      return sections(columns, (values) =>
        pieList(numbered(tallyChoices(question.options, values)), question.answer),
      );
    }
    return sections(columns, (values) => {
      const { rows, average } = tallyScale(values);
      return html`<p class="text-lg strong mb-3">${t('평균 {1}점', average?.toFixed(1) ?? '-')}</p>
        ${pieList(scored(rows), question.answer)}`;
    });
  }

  return html`<div class="row between">
      <p class="semi soft">${t('{1}번 · {2}', number, TYPE_NAMES[type])}</p>
      ${type !== 'short' &&
      viewSwitch({
        compact: true,
        label: t('{1}번 차트 모양', number),
        options: chartOptions(),
        value: chart,
        onChange: onChart,
      })}
    </div>
    <h2 class="compare-title">${question.text}</h2>
    ${result()}
    <p class="soft mt-4">
      ${type === 'short'
        ? t('숨긴 답은 나오지 않습니다. 다시 투표한 문제는 마지막 투표로 비교합니다.')
        : t('방마다 인원이 달라 차트는 비율로 그립니다. 다시 투표한 문제는 마지막 투표로 비교합니다.')}
    </p>`;
}

const answeredText = (answers) => (answers ? t('{1}명 응답', answers.count) : t('내지 않음'));

/** 보기는 줄, 방은 칸. 휴대폰에서는 보기마다 방을 위아래로 놓는다. */
function table(columns, { type, options, answer }) {
  const isScale = type === 'scale';
  const labels = isScale ? [t('1점'), t('2점'), t('3점'), t('4점'), t('5점')] : options;
  const notes = isScale ? [options[0], '', '', '', options[1]] : [];
  const tallied = columns.map((column) => {
    const values = column.answers?.values;
    if (!values) return { ...column, rows: null, average: null };
    return { ...column, ...(isScale ? tallyScale(values) : { rows: tallyChoices(options, values) }) };
  });
  const cell = (name, row) => html`<td>
    <p class="nums">
      <span class="compare-room">${name}</span>
      ${row
        ? html`<strong>${row.percent}%</strong> <span class="soft">${t('{1}명', row.count)}</span>`
        : html`<span class="soft">${t('내지 않음')}</span>`}
    </p>
    ${bar(row?.percent ?? 0, 'thin')}
  </td>`;
  return html`<div class="compare-table">
    <table>
      <thead>
        <tr>
          <td></td>
          ${tallied.map(
            ({ name, answers }) => html`<th scope="col">
              <span class="block text-lg strong">${name}</span>
              <span class="block soft">${answeredText(answers)}</span>
            </th>`,
          )}
        </tr>
      </thead>
      <tbody>
        ${isScale &&
        html`<tr class="compare-average">
          <th scope="row">${t('평균')}</th>
          ${tallied.map(
            ({ name, average }) => html`<td class="nums">
              <span class="compare-room">${name}</span>
              ${average === null ? '-' : t('{1}점', average.toFixed(1))}
            </td>`,
          )}
        </tr>`}
        ${labels.map(
          (label, index) => html`<tr>
            <th scope="row">
              <span class="compare-label">
                <span class="number">${index + 1}</span>
                <span class="text-lg snug strong">
                  ${label}
                  ${notes[index] && html`<span class="block text-base soft">${notes[index]}</span>`}
                  ${index === answer && html`<span class="block text-base good">${t('✓ 정답')}</span>`}
                </span>
              </span>
            </th>
            ${tallied.map(({ name, rows }) => cell(name, rows?.[index]))}
          </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
}

/** 방마다 한 칸씩 나란히 놓는다. */
const sections = (columns, draw) => html`<div class="compare-sections">
  ${columns.map(
    ({ name, answers }) => html`<section aria-label="${name}">
      <h3 class="text-lg strong">${name}</h3>
      <p class="soft mb-3">${answeredText(answers)}</p>
      ${answers && draw(answers.values)}
    </section>`,
  )}
</div>`;
