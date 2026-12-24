import { watched } from '../core/page.js';

const channel = (code) => new BroadcastChannel(`classlive:screen:${code}`);
/** 창이 말없이 사라졌을 때를 위해 되물어 보는 간격 */
const ASK_MS = 4000;

/** 강의실 창이 떠 있다고 같은 브라우저의 교수 화면에 알린다. */
export function tellClassroomOpen(page, code) {
  page.use(`classroom-here/${code}`, () => {
    const line = channel(code);
    const say = (signal) => line.postMessage(signal);
    line.onmessage = ({ data }) => {
      if (data === 'who') say('here');
    };
    const bye = () => say('bye');
    addEventListener('pagehide', bye);
    say('here');
    return {
      stop() {
        removeEventListener('pagehide', bye);
        bye();
        line.close();
      },
    };
  });
}

/** 이 브라우저에서 연 강의실 창이 떠 있는지 */
export function isClassroomOpen(page, code) {
  return watched(page, `classroom-open/${code}`, false, (show) => {
    const line = channel(code);
    let heard = false;
    line.onmessage = ({ data }) => {
      if (data === 'who') return;
      heard = data === 'here';
      show(heard);
    };
    const ask = () => line.postMessage('who');
    ask();
    // 답이 오지 않았으면 닫힌 것이다. 물어본 답은 다음에 물을 때까지 온다.
    const timer = setInterval(() => {
      show(heard);
      heard = false;
      ask();
    }, ASK_MS);
    return () => {
      clearInterval(timer);
      line.close();
    };
  }).value;
}

/** 프로젝터에 띄울 창을 연다. 이미 열려 있으면 그 창을 앞으로 가져온다. 브라우저가 막으면 false */
export function openClassroom(code) {
  const url = `${location.pathname}${location.search}#/host/${code}/screen`;
  const opened = window.open(url, `classlive-screen-${code}`, 'popup,width=1280,height=720');
  opened?.focus();
  return opened !== null;
}

/** 휴대폰과 태블릿은 창을 나란히 둘 수 없어, 새 탭을 열면 교수 화면이 가려진다. */
export const isTouchDevice = () => matchMedia('(hover: none) and (pointer: coarse)').matches;
