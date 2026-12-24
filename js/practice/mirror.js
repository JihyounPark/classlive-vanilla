import { watched } from '../core/page.js';
import { DEFAULT_SETTINGS } from '../data/types.js';
import { cell } from './simulation.js';

const channel = (code) => new BroadcastChannel(`classlive:practice:${code}`);

/** 연습하는 모습을 같은 브라우저에 열린 강의실 화면으로 보낸다. */
export function castPractice(code, simulation) {
  const line = channel(code);
  let latest = null;
  const send = (message) => line.postMessage(message);
  const stop = simulation.watchSnapshot((snapshot) => {
    latest = snapshot;
    send({ type: 'state', snapshot });
  });
  line.onmessage = ({ data }) => {
    if (data.type === 'hello' && latest) send({ type: 'state', snapshot: latest });
  };
  const bye = () => send({ type: 'bye' });
  // 연습하던 창을 그냥 닫아도 강의실 화면이 실제 방으로 돌아가게 한다.
  addEventListener('pagehide', bye);
  return () => {
    removeEventListener('pagehide', bye);
    stop();
    bye();
    line.close();
  };
}

/** 다른 창의 연습을 비춘다. 연습하고 있지 않으면 null */
export function watchPractice(page, code) {
  return watched(page, `practice/${code}`, null, (show) => {
    const line = channel(code);
    const state = cell({ live: null, settings: DEFAULT_SETTINGS, present: 0, answers: {}, hidden: {} });
    /** 강의실 화면은 보기만 하므로 읽는 것만 있다. */
    const store = {
      name: 'mirror',
      watchJoined: (_code, onChange) => state.watch(({ present }) => onChange(present)),
      watchAnswers: (_code, questionId, onChange) =>
        state.watch(({ answers, present }) => onChange({ values: answers[questionId] ?? [], present })),
      watchHiddenWords: (_code, questionId, onChange) =>
        state.watch(({ hidden }) => onChange(hidden[questionId] ?? [])),
    };
    line.onmessage = ({ data }) => {
      if (data.type === 'bye') show(null);
      if (data.type !== 'state') return;
      state.set(data.snapshot);
      show({ store, live: data.snapshot.live, settings: data.snapshot.settings });
    };
    line.postMessage({ type: 'hello' });
    return () => line.close();
  }).value;
}
