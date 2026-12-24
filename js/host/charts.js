import { html } from '../core/html.js';
import { t } from '../i18n/index.js';
import { correctBadge } from '../ui/parts.js';
import { pieSlices, slicePath } from './pie.js';
import { tallyChoices, tallyScale } from './tally.js';

/** 한 문제의 결과를 크게 보이는 차트. 모두 HTML과 SVG로 직접 그린다. */

export const chartOptions = () => [
  { value: 'bar', label: t('막대') },
  { value: 'pie', label: t('원') },
];

/** 폭이 비율인 가로 막대. 처음 나타날 때 자라고, 값이 바뀌면 부드럽게 따라간다. */
export const bar = (percent, look = '') =>
  html`<div class="bar-track ${look}"><div class="bar" style="width: ${percent}%"></div></div>`;

/** 보기 목록. 결과를 켜면 그 자리에서 막대가 자란다. correct는 공개한 정답의 보기 번호다. */
export const choiceResult = (rows, showResult, correct) => html`<ol
  class="choice-result ${showResult ? 'with-result' : 'plain'}"
>
  ${rows.map(
    (row, index) => html`<li>
      <span class="chart-number">${index + 1}</span>
      <div class="grow">
        <p class="choice-label">${row.label}${index === correct && correctBadge()}</p>
        ${showResult && bar(row.percent)}
      </div>
      ${showResult &&
      html`<p class="choice-count nums">
        <strong>${t('{1}명', row.count)}</strong> <span>${row.percent}%</span>
      </p>`}
    </li>`,
  )}
</ol>`;

/** 1~5점 분포를 세로 막대로 보이고 평균을 함께 적는다. */
export function scaleResult(ends, values, showResult) {
  const { rows, average } = tallyScale(values);
  const most = Math.max(1, ...rows.map((row) => row.count));
  return html`<div class="scale-result">
    ${showResult &&
    html`<p class="average">
      ${t('평균')}
      <strong class="nums" data-testid="average">${average === null ? '-' : average.toFixed(1)}</strong
      >${t('점')}
    </p>`}
    <ol class="columns">
      ${rows.map(
        (row, index) => html`<li>
          ${showResult &&
          html`<p class="column-count nums">${t('{1}명', row.count)}</p>
            <div class="column-box">
              <div class="column" style="height: ${(row.count / most) * 100}%"></div>
            </div>`}
          <span class="chart-number">${index + 1}</span>
        </li>`,
      )}
    </ol>
    ${endsLine(ends)}
  </div>`;
}

export const endsLine = (ends) =>
  html`<p class="chart-ends"><span>${ends[0]}</span><span>${ends[1]}</span></p>`;

// 색을 구분하기 어려운 사람도 이웃 조각을 가를 수 있게 순서를 정해 검사한 색. 번호를 함께 적는다.
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];
export const color = (index) => COLORS[index % COLORS.length];
const RADIUS = 100;

/** 원그래프만. look으로 크기를 정한다. */
export function pie(rows, look) {
  const slices = pieSlices(rows);
  const shape = (slice) =>
    slice.end - slice.start === 1
      ? html`<circle r="${RADIUS}" fill="${color(slice.index)}" />`
      : html`<path class="slice" d="${slicePath(slice, RADIUS)}" fill="${color(slice.index)}" />`;
  const number = (slice) => {
    // 좁은 조각에는 번호를 넣지 않는다. 옆 목록에 인원이 있다.
    if (slice.end - slice.start < 0.06) return '';
    const angle = (slice.start + slice.end) * Math.PI;
    const distance = slice.end - slice.start === 1 ? 0 : RADIUS * 0.64;
    const [x, y] = [distance * Math.sin(angle), -distance * Math.cos(angle)];
    return html`<g class="slice-number" aria-hidden="true" transform="translate(${x} ${y})">
      <circle r="13" />
      <text>${slice.index + 1}</text>
    </g>`;
  };
  return html`<svg
    class="pie ${look}"
    viewBox="-102 -102 204 204"
    role="img"
    aria-label="${t('원그래프')}"
  >
    ${slices.length === 0 && html`<circle class="empty" r="${RADIUS}" />`} ${slices.map(shape)}
    ${slices.map(number)}
  </svg>`;
}

export const pieResult = (rows, correct) => html`<div class="pie-result">
  ${pie(rows, 'large')}
  <ol>
    ${rows.map(
      (row, index) => html`<li>
        <span class="chart-number" style="border-color: ${color(index)}">${index + 1}</span>
        <p class="grow text-2xl semi">${row.label}${index === correct && correctBadge()}</p>
        <p class="pie-count nums">
          <strong>${t('{1}명', row.count)}</strong> <span>${row.percent}%</span>
        </p>
      </li>`,
    )}
  </ol>
</div>`;

/** 처음 투표와 다시 투표를 보기마다 위아래로 나란히 놓는다. */
export function choiceCompare(options, first, second, correct) {
  const [before, after] = [tallyChoices(options, first), tallyChoices(options, second)];
  const line = (name, row, look) => html`<div class="compare-line ${look}">
    <span class="compare-name">${name}</span>
    ${bar(row.percent)}
    <p class="compare-count nums">
      <strong>${t('{1}명', row.count)}</strong> <span>${row.percent}%</span>
    </p>
  </div>`;
  return html`<ol class="choice-compare">
    ${options.map(
      (option, index) => html`<li>
        <span class="chart-number">${index + 1}</span>
        <div class="grow">
          <p class="compare-label">${option}${index === correct && correctBadge()}</p>
          ${line(t('처음'), before[index], 'first')} ${line(t('다시'), after[index], '')}
        </div>
      </li>`,
    )}
  </ol>`;
}

/** 점수마다 처음과 다시를 나란히 세우고 두 평균을 함께 적는다. */
export function scaleCompare(ends, first, second) {
  const [before, after] = [tallyScale(first), tallyScale(second)];
  const most = Math.max(1, ...[...before.rows, ...after.rows].map((row) => row.count));
  const average = (name, value, look) => html`<span class="compare-average">
    <span class="mark ${look}" aria-hidden="true"></span>
    ${name} ${t('평균')}
    <strong class="nums">${value === null ? '-' : value.toFixed(1)}</strong>${t('점')}
  </span>`;
  const column = (row, name, look) => html`<div class="pair-column">
    <p class="nums"><span class="sr-only">${name} </span>${row.count}<span class="unit">${t('명')}</span></p>
    <div class="column ${look}" style="height: ${(row.count / most) * 82}%"></div>
  </div>`;
  return html`<div class="scale-result">
    <p class="compare-averages">
      ${average(t('처음'), before.average, 'first')} ${average(t('다시'), after.average, '')}
    </p>
    <ol class="columns">
      ${after.rows.map(
        (row, index) => html`<li>
          <div class="column-pair">
            ${column(before.rows[index], t('처음'), 'first')} ${column(row, t('다시'), '')}
          </div>
          <span class="chart-number">${index + 1}</span>
        </li>`,
      )}
    </ol>
    ${endsLine(ends)}
  </div>`;
}

/** 주관식은 두 워드클라우드를 나란히 놓는다. */
export const shortCompare = (first, second) => html`<div class="short-compare">
  ${[
    { name: t('처음'), look: 'first', result: first },
    { name: t('다시'), look: '', result: second },
  ].map(
    ({ name, look, result }) => html`<section aria-label="${t('{1} 낸 답', name)}">
      <h2 class="row text-2xl strong">
        <span class="mark ${look}" aria-hidden="true"></span>
        ${name}
      </h2>
      ${result}
    </section>`,
  )}
</div>`;
