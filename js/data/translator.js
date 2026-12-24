import { rememberEnglish } from './english.js';

/**
 * 크롬에 들어 있는 번역기(Translator API). 무료이고 열쇠가 없으며,
 * 문제를 서버로 보내지 않고 이 기기 안에서 옮긴다. 없는 브라우저에서는 저장해 둔 영어만 보인다.
 */

const PAIR = { sourceLanguage: 'ko', targetLanguage: 'en' };

/** 옮길 글 */
const waiting = new Set();
/**
 * status: idle(쉼), working(옮기는 중), press(처음 내려받으려면 사람이 한 번 눌러야 한다),
 *         unsupported(번역기가 없는 브라우저), failed(실패)
 * progress: 내려받는 중이면 0~100. version: 번역을 하나 마칠 때마다 는다. pending: 옮기지 못한 글이 있다.
 */
let state = { status: 'idle', progress: null, version: 0, pending: false };
const listeners = new Set();
const update = (change) => {
  state = { ...state, ...change, pending: waiting.size > 0 };
  listeners.forEach((listener) => listener());
};

let translator = null;
let running = false;
let again = false;

const api = () => globalThis.Translator;

/** 번역기가 있다고 하면서 대답하지 않는 브라우저가 있다. */
const giveUp = () => new Promise((resolve) => setTimeout(resolve, 5000, 'unavailable'));

async function open(quiet) {
  if (translator) return translator;
  const found = api();
  const ready = found ? await Promise.race([found.availability(PAIR), giveUp()]) : 'unavailable';
  if (!found || ready === 'unavailable') {
    if (!quiet) update({ status: 'unsupported' });
    return null;
  }
  if (ready !== 'available') {
    if (quiet) return null;
    if (navigator.userActivation?.isActive === false) {
      update({ status: 'press' });
      return null;
    }
  }
  update({ status: 'working', progress: ready === 'available' ? null : 0 });
  try {
    translator = await found.create({
      ...PAIR,
      monitor: (monitor) =>
        monitor.addEventListener('downloadprogress', (event) =>
          update({ progress: Math.round(event.loaded * 100) }),
        ),
    });
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'NotAllowedError') throw error;
    update({ status: 'press' });
    return null;
  } finally {
    update({ progress: null });
  }
  return translator;
}

/** quiet이면 이미 내려받은 번역기가 있을 때만 옮기고, 없어도 알리지 않는다. */
async function run(quiet) {
  if (running) {
    // 조용히 살펴보는 중에 영어를 골랐으면, 마치는 대로 제대로 한 번 더 한다.
    again ||= !quiet;
    return;
  }
  running = true;
  try {
    const ready = await open(quiet);
    if (!ready) return;
    update({ status: 'working' });
    for (const text of waiting) {
      rememberEnglish(text, (await ready.translate(text)).trim() || text);
      waiting.delete(text);
      update({ version: state.version + 1 });
    }
    update({ status: 'idle' });
  } catch (error) {
    console.error(error);
    translator = null;
    update({ status: quiet ? 'idle' : 'failed' });
  } finally {
    running = false;
    if (again) {
      again = false;
      void run(false);
    }
  }
}

/** 옮길 글을 더한다. 실패한 뒤에는 사람이 다시 누를 때까지 되풀이하지 않는다. */
export function wantEnglish(texts, quiet) {
  // 번역기가 없으면 선생님이 직접 옮긴 글이 계속 남아 있지 않게 새로 센다.
  if (state.status === 'unsupported') waiting.clear();
  const added = texts.filter((text) => !waiting.has(text));
  added.forEach((text) => waiting.add(text));
  if (waiting.size > 0 !== state.pending) update({});
  if (waiting.size === 0) return;
  if (quiet ? added.length > 0 : state.status === 'idle') void run(quiet);
}

/** 버튼을 누른 순간에 부른다. 번역기를 내려받고 밀린 글을 옮긴다. */
export const startTranslator = () => void run(false);

export const translatorState = () => state;

/** 번역기의 상태가 바뀌면 알린다. 그만 듣는 함수를 돌려준다. */
export function onTranslatorChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
