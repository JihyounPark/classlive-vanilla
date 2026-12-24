/**
 * 시간을 정한 컴퓨터와 이 기기의 시계 차이를 어림한다. 휴대폰 시계가 틀려도 남은 시간이 맞게 보인다.
 * 바뀐 내용이 막 도착했으면 방금 쓴 것이므로 그 시각과 지금의 차이가 곧 시계 차이다.
 * 중간에 들어와 언제 쓴 것인지 모르면 두 시계가 맞다고 보되, 앞으로 쓸 시각이 적혀 있으면 그만큼 당긴다.
 */
export function createClock(known = null, remember = () => {}) {
  let shift = known;
  let last = null;
  return (writtenAt, justArrived, now = Date.now()) => {
    if (writtenAt !== last) {
      last = writtenAt;
      const gap = writtenAt - now;
      shift = justArrived ? gap : Math.max(shift ?? 0, gap);
      remember(shift);
    }
    return shift ?? 0;
  };
}

export function startTimer(seconds, now = Date.now()) {
  if (seconds === null) return null;
  const total = seconds * 1000;
  return { total, endsAt: now + total, left: total };
}

export const timeLeft = ({ endsAt, left }, now = Date.now()) =>
  endsAt === null ? left : Math.max(0, endsAt - now);

export const pauseTimer = (timer, now = Date.now()) => ({
  ...timer,
  endsAt: null,
  left: timeLeft(timer, now),
});

export const resumeTimer = (timer, now = Date.now()) => ({
  ...timer,
  endsAt: now + timer.left,
});

/** 남은 시간을 늘린다. 막대가 넘치지 않게 전체 시간도 함께 맞춘다. */
export function extendTimer(timer, seconds, now = Date.now()) {
  const left = timeLeft(timer, now) + seconds * 1000;
  return {
    total: Math.max(timer.total, left),
    endsAt: timer.endsAt === null ? null : now + left,
    left,
  };
}
