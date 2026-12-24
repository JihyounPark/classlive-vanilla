/**
 * 5단계까지는 마지막으로 연 방 번호를 브라우저에만 적어 두었다.
 * 그 방을 이전 방 목록으로 한 번 옮기는 데만 쓴다.
 */
const KEY = 'classlive:last-room';

export function readLastRoom() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function forgetLastRoom() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 남아 있어도 다음에 다시 옮길 뿐이다.
  }
}
