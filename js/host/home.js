import { html } from '../core/html.js';
import { startTranslator } from '../data/translator.js';
import { t } from '../i18n/index.js';
import { langSwitch } from '../ui/lang-switch.js';

import { brand, signOutButton } from './header.js';

const card = (path, look, title, text) => html`<a class="home-card ${look}" href="#${path}">
  <span class="home-title">${title}</span>
  <span class="home-text">${text}</span>
</a>`;

/** 교사 홈 */
export const homePage = () => html`<main class="home">
  <div class="row between nowrap">
    ${brand()}
    <div class="row">${langSwitch(startTranslator)} ${signOutButton()}</div>
  </div>
  <nav class="home-cards" aria-label="${t('홈')}">
    ${card('/host/questions', '', t('문제 만들기'), t('수업 전에 문제와 문제 그룹을 준비합니다.'))}
    ${card('/host/rooms', 'main', t('문제 내기'), t('준비한 문제를 골라 방을 만듭니다.'))}
    ${card(
      '/host/previous',
      'low',
      t('이전 방'),
      t('기본틀로 분반마다 방을 새로 열고, 중간에 나간 방을 이어서 열고, 결과를 봅니다.'),
    )}
  </nav>
</main>`;
