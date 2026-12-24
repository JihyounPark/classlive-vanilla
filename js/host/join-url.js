export function joinUrl({ origin, pathname }, code) {
  return `${origin}${pathname}#/r/${code}`;
}
