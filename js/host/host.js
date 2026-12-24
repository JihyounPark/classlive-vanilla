import { html } from '../core/html.js';
import { watched } from '../core/page.js';
import { backend } from '../data/index.js';
import { onTranslatorChange } from '../data/translator.js';
import { HOST_ENGLISH } from '../i18n/en-host.js';
import { addEnglish, t } from '../i18n/index.js';
import { connectionNotice, message } from '../ui/parts.js';
import { homePage } from './home.js';
import { libraryPage } from './library-page.js';
import { previousPage } from './previous-page.js';
import { resultsPage } from './results-page.js';
import { hostRoom } from './room.js';
import { roomsPage } from './rooms-page.js';
import { signIn } from './sign-in.js';
import { translationNotice } from './translation-notice.js';

addEnglish(HOST_ENGLISH);

const PAGES = {
  home: homePage,
  questions: libraryPage,
  rooms: roomsPage,
  previous: previousPage,
  results: resultsPage,
};

/** 교사 화면 전체. 로그인했는지 보고, 주소에 맞는 화면을 그린다. */
export function hostPage(page, address) {
  const { view, code } = address;
  const teacher = watched(page, 'teacher', { status: 'loading' }, (set) => backend.watchTeacher(set)).value;
  page.use('translator', () => ({ stop: onTranslatorChange(page.redraw) }));

  if (teacher.status === 'loading') return message(t('불러오는 중'));
  if (teacher.status === 'signedOut') return signIn(page, code);
  const draw = PAGES[view];
  // 화면이 바뀌면 이름(data-key)이 달라져 앞 화면의 요소를 돌려쓰지 않는다.
  if (!draw) return html`<div data-key="room/${code}/${view}">${hostRoom(page, address)}</div>`;
  return html`<div data-key="${view}">
    ${connectionNotice(page)} ${translationNotice()} ${draw(page, address)}
  </div>`;
}
