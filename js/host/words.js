/** 띄어쓰기와 영문 대소문자만 다른 답은 같은 답으로 본다. */
export const wordKey = (text) => text.normalize('NFC').toLowerCase().replace(/\s+/gu, '');

/** 많이 나온 답부터 센다. */
export function tallyWords(values) {
  const spellings = new Map();
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const key = wordKey(value);
    if (!key) continue;
    const label = value.normalize('NFC').toLowerCase().trim().replace(/\s+/gu, ' ');
    const labels = spellings.get(key) ?? new Map();
    labels.set(label, (labels.get(label) ?? 0) + 1);
    spellings.set(key, labels);
  }
  // 답이 도착한 순서에 상관없이 같은 결과가 나오게 한다.
  const byCount = (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko');
  return [...spellings]
    .map(([key, labels]) => ({
      key,
      label: [...labels].sort(byCount)[0][0],
      count: [...labels.values()].reduce((sum, n) => sum + n, 0),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'));
}
