/**
 * 잇따라 불러도 정한 간격보다 자주 전하지 않는다. 처음 것은 바로, 마지막 것은 빠짐없이 전한다.
 */
export function throttle(send, interval) {
  let timer;
  let waiting = null;
  function tick() {
    timer = undefined;
    if (!waiting) return;
    const { value } = waiting;
    waiting = null;
    timer = setTimeout(tick, interval);
    send(value);
  }
  return {
    push(value) {
      waiting = { value };
      if (timer === undefined) tick();
    },
    cancel() {
      clearTimeout(timer);
      waiting = null;
    },
  };
}
