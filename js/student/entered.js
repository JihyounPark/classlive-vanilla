const key = (code) => `classlive:entered:${code}`;
/** 저장이 막힌 브라우저에서는 이 탭이 열려 있는 동안만 기억한다. */
const memory = new Set();

/** 이 휴대폰이 입장을 마감하기 전에 들어온 적이 있는지. 새로고침해도 이어진다. */
export function hasEntered(code) {
  try {
    return memory.has(code) || localStorage.getItem(key(code)) !== null;
  } catch {
    return memory.has(code);
  }
}

export function rememberEntry(code) {
  memory.add(code);
  try {
    localStorage.setItem(key(code), 'yes');
  } catch {
    // 위와 같다.
  }
}
