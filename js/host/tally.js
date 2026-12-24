/** 보기마다 몇 명이 골랐는지 센다. 보기에 없는 값은 버린다. */
export function tallyChoices(options, values) {
  const counts = options.map(() => 0);
  let total = 0;
  for (const value of values) {
    if (typeof value !== 'number' || counts[value] === undefined) continue;
    counts[value] += 1;
    total += 1;
  }
  return options.map((label, index) => {
    const count = counts[index] ?? 0;
    return { label, count, percent: total === 0 ? 0 : Math.round((count / total) * 100) };
  });
}

export const SCALE = [1, 2, 3, 4, 5];

/** 척도 답을 점수별로 센다. 답이 없으면 평균은 null. */
export function tallyScale(values) {
  const rows = tallyChoices(
    SCALE.map(String),
    values.map((value) => (typeof value === 'number' ? value - 1 : value)),
  );
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const points = rows.reduce((sum, row, index) => sum + row.count * (index + 1), 0);
  return { rows, average: total === 0 ? null : points / total };
}
