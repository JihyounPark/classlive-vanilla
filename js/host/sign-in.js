import { attr, html } from '../core/html.js';
import { action } from '../core/page.js';
import { backend, SignInError } from '../data/index.js';
import { startTranslator } from '../data/translator.js';
import { t } from '../i18n/index.js';
import { langSwitch } from '../ui/lang-switch.js';
import { alertText, appName } from '../ui/parts.js';

function describe(reason) {
  switch (reason instanceof SignInError ? reason.reason : 'unknown') {
    case 'cancelled':
      return null;
    case 'popupBlocked':
      return t('로그인 창이 막혔습니다. 주소창에서 팝업을 허용한 뒤 다시 눌러 주세요.');
    case 'network':
      return t('인터넷에 연결되지 않았습니다. 연결을 확인하고 다시 눌러 주세요.');
    default:
      return t('로그인하지 못했습니다. 크롬에서 이 주소를 열어 다시 눌러 주세요.');
  }
}

export function signIn(page, code) {
  const { busy, error, run } = action(page, 'sign-in');
  return html`<main class="message">
    <div class="message-head">${appName()} ${langSwitch(startTranslator)}</div>
    <div class="message-body">
      <h1 class="text-3xl strong">${t('선생님 화면')}</h1>
      <p class="text-lg soft">
        ${t('구글 계정으로 로그인하면 문제와 방을 만들 수 있습니다. 학생은 로그인하지 않습니다.')}
      </p>
      <button
        type="button"
        class="button primary mt-2"
        ${attr('disabled', busy)}
        onclick="${() => run(() => backend.signInTeacher(), describe)}"
      >
        ${busy ? t('로그인하는 중') : t('구글로 로그인')}
      </button>
      ${error && alertText(error)}
    </div>
    <div class="sign-in-student">
      <p class="text-lg semi">${t('학생인가요?')}</p>
      <a class="button secondary mt-3" href="#${code ? `/r/${code}` : '/'}">
        ${t('학생 화면으로 가기')}
      </a>
    </div>
  </main>`;
}
