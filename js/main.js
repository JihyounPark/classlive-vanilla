import { broken, openPage } from './core/page.js';
import { patch } from './core/html.js';
import { t } from './i18n/index.js';
import { loadPage } from './load-page.js';
import { joinPage } from './student/join.js';
import { studentPage } from './student/room.js';
import { message } from './ui/parts.js';

/*
  주소의 # 뒤를 보고 화면을 고른다.
  GitHub Pages는 없는 경로를 앱으로 돌려보내지 않으므로 #/r/123456처럼 쓴다.
*/

const app = document.getElementById('app');

const ROUTES = [
  { path: /^\/$/, screen: 'join' },
  { path: /^\/r\/([^/]+)$/, screen: 'student' },
  { path: /^\/host$/, screen: 'host', view: 'home' },
  { path: /^\/host\/(questions|rooms|previous)$/, screen: 'host' },
  { path: /^\/host\/previous\/([^/]+)$/, screen: 'host', view: 'previous' },
  { path: /^\/host\/previous\/([^/]+)\/results$/, screen: 'host', view: 'results' },
  { path: /^\/host\/([^/]+)$/, screen: 'host', view: 'room' },
  { path: /^\/host\/([^/]+)\/(edit|screen|practice)$/, screen: 'host' },
];

function readAddress() {
  const [path, query = ''] = (location.hash.slice(1) || '/').split('?');
  for (const { path: pattern, screen, view } of ROUTES) {
    const found = path.match(pattern);
    if (!found) continue;
    if (screen !== 'host') return { screen, code: found[1] };
    const named = ['questions', 'rooms', 'previous'].includes(found[1]) && !view;
    return {
      screen,
      view: view ?? (named ? found[1] : found[2]),
      code: named ? null : (found[1] ?? null),
      room: new URLSearchParams(query).get('room'),
    };
  }
  return null;
}

let page = null;
/** 지금 열려 있는 화면. 같은 화면이면 새로 열지 않고 주소만 바꿔 다시 그린다. */
let opened = null;
let address = null;

async function show() {
  // 예전에 따로 있던 결과 화면은 제어판에 합쳐졌다.
  const old = location.hash.match(/^#\/host\/(?!previous\/)([^/]+)\/results$/);
  if (old) return location.replace(`#/host/${old[1]}`);
  address = readAddress();
  if (!address) return location.replace('#/');
  const { screen, code } = address;
  const name = screen === 'student' ? `${screen}/${code}` : screen;
  if (name === opened) return page?.redraw();
  opened = name;
  page?.close();
  page = null;
  let view = { join: joinPage, student: studentPage }[screen];
  if (!view) {
    patch(app, message(t('불러오는 중')));
    // 학생 휴대폰이 교사 화면 코드를 내려받지 않도록 따로 불러온다.
    try {
      ({ hostPage: view } = await loadPage(() => import('./host/host.js')));
    } catch (error) {
      console.error(error);
      patch(app, broken());
      return;
    }
    // 내려받는 사이 다른 화면으로 갔다.
    if (opened !== name) return;
  }
  page = openPage(app, (current) => view(current, address));
}

addEventListener('hashchange', show);
show();
