import { html } from '../core/html.js';
import { startTranslator, translatorState } from '../data/translator.js';
import { getLang, t } from '../i18n/index.js';

/** 영어 화면에서 아직 한국어로 보이는 문제가 있을 때만 까닭과 할 일을 알린다. */
export function translationNotice() {
  if (getLang() !== 'en') return '';
  const text = notice(translatorState());
  return html`<div class="translation-notice" role="status">${text && html`<p>${text}</p>`}</div>`;
}

const button = (label) =>
  html`<button type="button" class="notice-button" onclick="${startTranslator}">${label}</button>`;

function notice({ status, progress, pending }) {
  if (progress !== null && progress < 100) {
    return t('번역 준비 중 {1}%. 처음 한 번만 내려받습니다.', progress);
  }
  if (!pending) return null;
  if (status === 'press') {
    return html`${t('문제를 영어로 옮기려면 한 번 눌러 주세요. 번역은 이 컴퓨터 안에서만 합니다.')}
    ${button(t('문제 번역하기'))}`;
  }
  if (status === 'failed') {
    return html`${t('번역하지 못한 문제가 있습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.')}
    ${button(t('다시 번역하기'))}`;
  }
  if (status === 'unsupported') {
    return t(
      '이 브라우저는 자동 번역을 하지 못해 한국어로 보이는 문제가 있습니다. 컴퓨터의 크롬에서 열거나, 문제를 고쳐 영어를 직접 써 주세요.',
    );
  }
  return null;
}
