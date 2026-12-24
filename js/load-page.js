const KEY = 'classlive:reloaded-at';

/** 끝없이 되풀이하지 않도록, 방금 새로고침했거나 그것을 기록할 수 없으면 새로고침하지 않는다. */
function mayReload() {
  // 인터넷이 끊긴 것이면 새로고침해도 빈 화면만 나온다.
  if (!navigator.onLine) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY)) < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/**
 * 따로 나눠 둔 화면을 불러온다. 사이트가 새로 배포되면 열어 둔 옛 화면이 찾는 파일이 사라지므로,
 * 그때 한 번 새로고침해 새 화면을 받는다.
 */
export async function loadPage(load) {
  try {
    return await load();
  } catch (error) {
    if (!mayReload()) throw error;
    location.reload();
    // 새로고침되는 동안 오류 화면이 스치지 않게 기다린다.
    return new Promise(() => {});
  }
}
