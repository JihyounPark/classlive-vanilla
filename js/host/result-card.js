import { attr, html } from '../core/html.js';
import { t } from '../i18n/index.js';
import { alertText, correctBadge, viewSwitch } from '../ui/parts.js';
import { bar, chartOptions, color, pie } from './charts.js';
import { tallyChoices, tallyScale } from './tally.js';
import { tallyWords } from './words.js';

const WORDS = 8;

/**
 * 한 문제의 결과를 줄여 보이는 칸. onPick이 있으면 어디를 눌러도 이 문제를 고른다.
 * count: 숨긴 답을 미리 뺀 values를 넘길 때, 빼기 전의 응답 수
 * hidden: 화면에서 숨긴 답. null이면 아직 읽는 중. shown: 강의실 화면에 떠 있다.
 * onChart: 있으면 이 문제의 차트 모양을 고르는 버튼을 보인다.
 */
export function resultCard(key, props) {
  const { question, number, values, count = values.length, chart, onPick, onChart } = props;
  const { shown = false, problem, disabled = false } = props;
  const title = `${number}. ${question.text}`;
  return html`<li
    class="result-card ${shown ? 'shown' : ''} ${onPick && !disabled ? 'pickable' : ''}"
    data-key="${key}"
  >
    <div class="result-head">
      <span class="nums">
        ${t('응답')} ${count}${t('명')}${question.revoted && t(' · 다시 투표함')}
      </span>
      ${shown && html`<span class="blue">${t('강의실에 표시 중')}</span>`}
      ${onChart &&
      question.type !== 'short' &&
      viewSwitch({
        compact: true,
        label: t('{1}번 차트 모양', number),
        options: chartOptions(),
        value: chart,
        onChange: onChart,
      })}
    </div>
    <h3 class="text-lg snug strong">
      ${onPick
        ? html`<button
            type="button"
            class="result-pick three-lines"
            aria-pressed="${shown}"
            ${attr('disabled', disabled)}
            onclick="${onPick}"
          >
            ${title}
          </button>`
        : title}
    </h3>
    ${problem ? alertText(problem, 'text-base') : small(props)}
  </li>`;
}

function small({ question, values, hidden, chart }) {
  if (question.type === 'short') return wordRanks(values, hidden);
  if (question.type === 'scale') return smallScale(values, chart);
  const rows = tallyChoices(question.options, values);
  if (chart === 'pie') return pieList(numbered(rows), question.answer);
  return html`<ol class="small-bars">
    ${numbered(rows).map(
      (row, index) => html`<li>
        <p class="two-lines semi">${row.label}${index === question.answer && correctBadge()}</p>
        <div>
          ${bar(row.percent, 'thin')}
          <span class="small-count nums">
            <strong>${t('{1}명', row.count)}</strong> <span>${row.percent}%</span>
          </span>
        </div>
      </li>`,
    )}
  </ol>`;
}

export const numbered = (rows) =>
  rows.map((row, index) => ({ ...row, label: `${index + 1}. ${row.label}` }));
export const scored = (rows) => rows.map((row) => ({ ...row, label: t('{1}점', row.label) }));

/** 원그래프와, 조각마다 이름과 수를 적은 목록 */
export const pieList = (rows, correct) => html`<div class="pie-list">
  ${pie(rows, 'small')}
  <ol>
    ${rows.map(
      (row, index) => html`<li>
        <span class="mark" aria-hidden="true" style="background: ${color(index)}"></span>
        <span class="two-lines grow">${row.label}${index === correct && correctBadge()}</span>
        <span class="nowrap nums">
          <strong>${t('{1}명', row.count)}</strong> <span class="soft">${row.percent}%</span>
        </span>
      </li>`,
    )}
  </ol>
</div>`;

function smallScale(values, chart) {
  const { rows, average } = tallyScale(values);
  const most = Math.max(1, ...rows.map((row) => row.count));
  return html`<div>
    <p class="semi">
      ${t('평균')} <strong class="text-2xl nums">${average === null ? '-' : average.toFixed(1)}</strong
      >${t('점')}
    </p>
    ${chart === 'pie'
      ? pieList(scored(rows), null)
      : html`<ol class="small-columns nums">
          ${rows.map(
            (row, index) => html`<li>
              <p class="strong nowrap">${t('{1}명', row.count)}</p>
              <div class="column-box">
                <div class="column" style="height: ${(row.count / most) * 100}%"></div>
              </div>
              <p class="soft">${index + 1}</p>
            </li>`,
          )}
        </ol>`}
  </div>`;
}

/** 많이 나온 답을 크게 적는다. 숨긴 답은 여기에도 나오지 않는다. */
export function wordRanks(values, hidden) {
  if (!hidden) return html`<p class="soft">${t('불러오는 중')}</p>`;
  const words = tallyWords(values).filter((word) => !hidden.includes(word.key));
  if (words.length === 0) return html`<p class="soft">${t('보여 줄 답이 없습니다.')}</p>`;
  const most = words[0].count;
  return html`<div>
    <ul class="word-ranks">
      ${words.slice(0, WORDS).map(
        (word) => html`<li style="font-size: ${1 + Math.sqrt(word.count / most) * 0.75}rem">
          ${word.label} <span class="nums">${t('{1}명', word.count)}</span>
        </li>`,
      )}
    </ul>
    ${words.length > WORDS && html`<p class="soft mt-2">${t('외 {1}가지', words.length - WORDS)}</p>`}
  </div>`;
}
