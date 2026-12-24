import { html } from '../core/html.js';
import { t } from '../i18n/index.js';
import {
  choiceCompare,
  choiceResult,
  pieResult,
  scaleCompare,
  scaleResult,
  shortCompare,
} from './charts.js';
import { shortResult } from './short-result.js';
import { tallyChoices } from './tally.js';

/**
 * 문제와 보기. showResult이면 통계도 함께 보인다.
 * first는 다시 투표한 문제에서 처음 낸 답이고, 처음 투표뿐이면 null이다.
 * readOnly는 강의실 화면이다. 버튼 없이 보기만 한다. chart는 객관식 차트 모양이다.
 */
export function questionBoard(page, props) {
  const { live, first, showResult, readOnly } = props;
  const shown = { first: t('처음 결과'), second: t('다시 투표한 결과'), both: t('처음과 다시') };
  return html`<section class="board ${readOnly ? 'read-only' : ''}" data-key="${live.questionId}">
    <div class="board-inner">
      <h1 class="board-title">
        ${live.text}
        ${first &&
        html`<span class="board-round">
          ${live.open || !showResult ? t('두 번째 투표') : shown[live.shown]}
        </span>`}
      </h1>
      ${result(page, props)}
    </div>
  </section>`;
}

function result(page, { store, code, live, values, first, showResult, readOnly, chart, place }) {
  const { type, options, answer } = live;
  const words = (questionId, answers) =>
    shortResult(page, { store, code, questionId, values: answers, readOnly, place });

  if (showResult && first !== null && live.shown === 'both') {
    if (type === 'scale') return scaleCompare(options, first, values);
    if (type === 'short') return shortCompare(words(live.baseId, first), words(live.questionId, values));
    return choiceCompare(options, first, values, answer);
  }
  const onlyFirst = first !== null && live.shown === 'first';
  const answers = onlyFirst ? first : values;
  if (type === 'scale') return scaleResult(options, answers, showResult);
  if (type === 'short') {
    return showResult
      ? words(onlyFirst ? live.baseId : live.questionId, answers)
      : html`<p class="middle write-hint">${t('휴대폰에 답을 써 주세요.')}</p>`;
  }
  const rows = tallyChoices(options, answers);
  return showResult && chart === 'pie' ? pieResult(rows, answer) : choiceResult(rows, showResult, answer);
}
