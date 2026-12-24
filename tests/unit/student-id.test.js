import { beforeEach, expect, test } from 'vitest';
import { studentId } from '../../js/data/firebase/student-id.js';

beforeEach(() => localStorage.clear());

test('같은 방에서는 같은 번호를, 다른 방에서는 다른 번호를 쓴다', () => {
  const id = studentId('1234');
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(studentId('1234')).toBe(id);
  expect(studentId('5678')).not.toBe(id);
});
