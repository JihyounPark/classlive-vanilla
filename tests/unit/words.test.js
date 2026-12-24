import { expect, test } from 'vitest';
import { tallyScale } from '../../js/host/tally.js';
import { tallyWords } from '../../js/host/words.js';

test('띄어쓰기와 대소문자만 다른 답은 합치고, 가장 많이 쓴 모양을 보인다', () => {
  expect(tallyWords(['웹 앱', '웹앱', ' 웹앱 ', 'HTML', 'html', 'ㅋㅋ', '  ', 3])).toEqual([
    { key: '웹앱', label: '웹앱', count: 3 },
    { key: 'html', label: 'html', count: 2 },
    { key: 'ㅋㅋ', label: 'ㅋㅋ', count: 1 },
  ]);
});

test('척도는 점수별 인원과 평균을 낸다', () => {
  const { rows, average } = tallyScale([5, 4, 4, 0, 6, '3']);
  expect(rows.map((row) => row.count)).toEqual([0, 0, 0, 2, 1]);
  expect(average).toBeCloseTo(13 / 3);
  expect(tallyScale([]).average).toBeNull();
});
