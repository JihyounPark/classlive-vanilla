import { expect, test } from 'vitest';
import { findSameTitle, nextTitle } from '../../js/data/titles.js';

test('띄어쓰기와 대소문자만 다른 이름도 같은 기본틀 이름으로 본다', () => {
  const rooms = [
    { title: 'HTML 3주차', setId: '1' },
    { title: '', setId: '2' },
  ];
  expect(findSameTitle(rooms, ' html  3주차')?.setId).toBe('1');
  expect(findSameTitle(rooms, 'HTML 4주차')).toBeUndefined();
  // 자기 이름을 그대로 두거나 띄어쓰기만 고치는 것은 막지 않는다.
  expect(findSameTitle(rooms, 'HTML3주차', '1')).toBeUndefined();
  expect(findSameTitle(rooms, ' ')).toBeUndefined();
});

test('기본 이름은 설문1부터 세고 이미 있는 번호는 건너뛴다', () => {
  const named = (...titles) => titles.map((title, index) => ({ title, setId: String(index) }));
  expect(nextTitle([])).toBe('설문1');
  expect(nextTitle(named('설문1', '3주차', '설문 2', '설문4'))).toBe('설문3');
  expect(nextTitle(named('설문1', '설문2', '설문3', '설문4'))).toBe('설문5');
});
