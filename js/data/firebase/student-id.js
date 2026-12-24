const PREFIX = 'classlive:student:';
const memory = new Map();

/**
 * 이 휴대폰의 임의 번호. 새로고침해도 내 답을 다시 찾기 위해 쓴다.
 * 방마다 다르게 만들어 여러 수업의 답이 한 사람으로 이어지지 않게 한다.
 */
export function studentId(code) {
  const key = PREFIX + code;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
  } catch {
    // 저장이 막힌 브라우저에서는 이 탭이 열려 있는 동안만 기억한다.
  }
  const id = memory.get(key) ?? crypto.randomUUID();
  memory.set(key, id);
  try {
    localStorage.setItem(key, id);
  } catch {
    // 위와 같다.
  }
  return id;
}
