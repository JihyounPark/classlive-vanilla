/** 다른 화면으로 간다. replace이면 뒤로 가기에 지금 화면을 남기지 않는다. */
export function go(path, { replace = false } = {}) {
  if (replace) location.replace(`#${path}`);
  else location.hash = `#${path}`;
}
