import { startTimer } from '../data/index.js';
import { watchQuestions } from '../data/watch.js';

/** 자동으로 넘길 때 마감하고 기다리는 시간 */
export const RESULT_SECONDS = 10;
/** 저장에 실패했을 때 다시 해 보기까지 기다리는 시간 */
const RETRY_MS = 3000;

/** 진행 중인 문제의 앞뒤와, 마감하고 다음으로 넘어가는 방법 */
export function readProgress(page, store, room, live) {
  const { questions, failed } = watchQuestions(page, store, room.code);
  const at = questions?.findIndex((question) => question.id === live?.baseId) ?? -1;
  // 지금 문제 뒤에서 아직 내지 않은 첫 문제
  const later = questions?.findIndex((question, i) => i > at && !question.asked) ?? -1;
  // 순서를 건너뛰고 냈으면 앞에 남은 문제로 돌아간다.
  const nextIndex = later >= 0 ? later : (questions?.findIndex((question) => !question.asked) ?? -1);
  const next = questions?.[nextIndex];
  const current = questions?.[at];
  const { once, auto, reveal, stats } = room.settings;

  const close = () =>
    store.updateLive(room.code, {
      open: false,
      // 자동으로 넘기는 방이면 다음 문제까지 시간을 잰다. 마지막 문제는 그대로 띄워 둔다.
      timer: auto && next ? startTimer(RESULT_SECONDS) : null,
      ...(reveal && { showResult: true, qr: false }),
      // 자동으로 넘기면 정답을 공개할 틈이 없으므로 결과와 함께 보인다.
      ...(reveal && auto && { answer: current?.answer ?? null }),
    });
  /** 다시 답을 받는다. 마감하면서 바뀐 강의실 화면도 되돌린다. */
  const reopen = () =>
    store.updateLive(room.code, { open: true, answer: null, timer: null, showResult: stats });
  const advance = async () => {
    if (next) await store.startQuestion(room.code, next, { showResult: stats, once });
  };
  return { questions, failed, at, current, next, nextIndex, close, reopen, advance };
}

/**
 * 시간이 끝나면 마감하고, 자동으로 넘기는 방이면 다음 문제를 시작한다.
 * 교수 화면이 가려져 느려질 때를 위해 강의실 화면도 조금 늦게(grace) 같은 일을 한다.
 */
export function autopilot(page, code, live, { questions, close, advance }, grace = 0) {
  const pilot = page.use(`autopilot/${code}`, () => {
    const it = { endsAt: null, waitUntil: 0, act: null };
    const check = setInterval(() => {
      if (it.endsAt === null || Date.now() < it.waitUntil) return;
      it.waitUntil = Date.now() + RETRY_MS;
      it.act().catch(console.error);
    }, 200);
    it.stop = () => clearInterval(check);
    return it;
  });
  const ready = live !== null && !live.review && questions !== null;
  const endsAt = ready ? (live.timer?.endsAt ?? null) : null;
  if (endsAt !== pilot.endsAt) {
    pilot.endsAt = endsAt;
    pilot.waitUntil = endsAt + grace;
  }
  pilot.act = live?.open ? close : advance;
}
