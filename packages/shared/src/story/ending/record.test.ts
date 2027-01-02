import { expect, test } from 'vitest';
import type { WeekMoment } from '../homeward/types';
import { newWeek } from '../week';
import { withMoment } from './record';

const coffee = (dh: number, friend: 'huu' | 'luiz' = 'huu'): WeekMoment => ({ day: 'sunday', kind: 'coffeePaid', friends: [friend], numbers: { dh } });

test('a moment takes the place of the same kind about the same friends, and no other', () => {
  const week = withMoment(withMoment(withMoment(newWeek(), coffee(10)), coffee(30, 'luiz')), coffee(20));
  expect(week.moments).toEqual([coffee(30, 'luiz'), coffee(20)]);
});

test('one that is not a result is not kept, and the week given is left as it was', () => {
  const week = newWeek();
  expect(withMoment(week, coffee(0)).moments).toEqual([]);
  withMoment(week, coffee(5));
  expect(week.moments).toEqual([]);
});

test('what it replaces can be said', () => {
  const won: WeekMoment = { day: 'tuesday', kind: 'casinoWon', friends: ['huu'], numbers: { dh: 50 } };
  const week = withMoment(withMoment(newWeek(), won), { ...won, kind: 'casinoLost' }, (old) => old.kind.startsWith('casino'));
  expect(week.moments.map((m) => m.kind)).toEqual(['casinoLost']);
});
