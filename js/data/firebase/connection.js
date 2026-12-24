import { disableNetwork, enableNetwork } from 'firebase/firestore';

/** 화면을 이보다 오래 껐다 켜면 연결이 죽어 있을 수 있다고 본다. */
const ASLEEP = 20_000;
/** 끊긴 동안 새로 연결해 보는 간격 */
const RETRY = 15_000;

/**
 * 연결을 새로 맺는다. 보내던 답은 그대로 남아 이어서 보낸다.
 * Firestore는 실패할수록 최대 1분까지 기다렸다 다시 시도하는데, 새로 맺으면 바로 시도한다.
 */
async function reconnect(db) {
  await disableNetwork(db);
  await enableNetwork(db);
}

/**
 * 휴대폰을 잠갔다 켜면 끊긴 연결을 1분 가까이 살아 있는 줄 아는 일이 있다.
 * 그동안 지난 문제가 보이지 않게, 오래 쉬었다 돌아오면 바로 새로 연결한다.
 */
export function reconnectOnWake(db) {
  let hiddenAt = document.hidden ? Date.now() : null;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      return;
    }
    const slept = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = null;
    if (slept > ASLEEP) void reconnect(db);
  });
}

/** 끊긴 동안 일정한 간격으로 다시 연결해 본다. 켜고 끄는 함수를 돌려준다. */
export function createRetry(db) {
  let timer;
  return (lost) => {
    if (!lost) {
      clearInterval(timer);
      timer = undefined;
    } else {
      timer ??= setInterval(() => {
        if (!document.hidden) void reconnect(db);
      }, RETRY);
    }
  };
}
