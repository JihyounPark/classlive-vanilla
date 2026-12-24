import { attr, html } from '../core/html.js';
import { action, state } from '../core/page.js';
import { watchHiddenWords } from '../data/watch.js';
import { t } from '../i18n/index.js';
import { alertText, viewSwitch } from '../ui/parts.js';
import { wordCloud } from './word-cloud.js';
import { tallyWords } from './words.js';

/**
 * 주관식의 결과. 구름과 목록 가운데 하나로 본다.
 * place는 한 화면에 같은 문제가 두 번 나올 때(제어판과 작은 강의실 화면) 서로 가르는 이름이다.
 */
export function shortResult(page, { store, code, questionId, values, readOnly, place }) {
  const key = `${place}/${questionId}`;
  const view = state(page, `short-view/${key}`, 'cloud');
  const { error, run } = action(page, `hide-word/${key}`);
  const { hidden, failed } = watchHiddenWords(page, store, code, questionId);

  // 숨긴 목록을 읽기 전에는 아무 답도 띄우지 않는다.
  if (failed) {
    return html`<p class="alert middle text-2xl" role="alert">
      ${t('결과를 불러오지 못했습니다. 화면을 새로고침해 주세요.')}
    </p>`;
  }
  if (!hidden) return html`<p class="middle text-2xl soft">${t('불러오는 중')}</p>`;

  const all = tallyWords(values);
  const words = all.filter((word) => !hidden.includes(word.key));
  const hiddenCount = all.length - words.length;
  const hide = (word) => run(() => store.hideWord(code, questionId, word.key));

  return html`<div class="short-result">
    ${!readOnly &&
    html`<div class="row between">
      <p class="text-xl soft">${t('답을 누르면 두 화면에서 숨깁니다.')}</p>
      <div class="row push-right">
        ${hiddenCount > 0 &&
        html`<button
          type="button"
          class="link-button"
          onclick="${() => run(() => store.showAllWords(code, questionId))}"
        >
          ${t('숨긴 답 {1}개 다시 보이기', hiddenCount)}
        </button>`}
        ${viewSwitch({
          label: t('결과 모양'),
          options: [
            { value: 'cloud', label: t('구름') },
            { value: 'list', label: t('목록') },
          ],
          value: view.value,
          onChange: (next) => view.set(next),
        })}
      </div>
    </div>`}
    ${alertText(error)}
    ${view.value === 'cloud'
      ? wordCloud(page, key, words, readOnly ? undefined : hide)
      : html`<ul class="word-list">
          ${words.map(
            (word) => html`<li data-key="${word.key}">
              <button type="button" ${attr('disabled', readOnly)} onclick="${() => hide(word)}">
                ${word.label} <span class="soft nums">${t('{1}명', word.count)}</span>
              </button>
            </li>`,
          )}
        </ul>`}
  </div>`;
}
