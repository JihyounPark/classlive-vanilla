import { attr, html } from '../core/html.js';
import { backend } from '../data/index.js';
import { t } from '../i18n/index.js';
import { appName } from '../ui/parts.js';

/** 누르면 선생님 홈으로 간다. */
export const brand = () => html`<a class="brand" href="#/host">${appName()}</a>`;

export const signOutButton = () => html`<button
  type="button"
  class="sign-out"
  onclick="${() => backend.signOutTeacher()}"
>
  ${t('로그아웃')}
</button>`;

/** 준비 화면의 머리. 휴대폰에서는 메뉴를 둘째 줄에 놓는다. */
export function hostHeader(current) {
  const pages = [
    { key: 'questions', label: t('문제 만들기##menu') },
    { key: 'rooms', label: t('문제 내기') },
    { key: 'previous', label: t('이전 방') },
  ];
  return html`<header class="host-header">
    ${brand()}
    <nav aria-label="${t('메뉴')}">
      ${pages.map(
        ({ key, label }) =>
          html`<a href="#/host/${key}" ${attr('aria-current', key === current && 'page')}>${label}</a>`,
      )}
    </nav>
    ${signOutButton()}
  </header>`;
}
