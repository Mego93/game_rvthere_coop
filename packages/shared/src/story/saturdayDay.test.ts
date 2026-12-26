import { expect, test } from 'vitest';
import { STORY_DAYS, resumeAtGate, resumeGoals, savedBeforeDay, startGoals } from './days';

const day = STORY_DAYS[7]!;

test('Saturday has the packing and the car return, neither waiting for the other', () => {
  expect(day.goals.map((goal) => [goal.id, goal.label, goal.kind, goal.spot, goal.venue, goal.after])).toEqual([
    ['pack', 'Pack the suitcases', 'pack', undefined, undefined, undefined],
    ['returnCar', 'Give back the rental car', 'carReturn', 'gate', 'airport-road', undefined],
  ]);
  expect(startGoals(day, ['huu']).map((state) => state.status)).toEqual(['pending', 'pending']);
});

test('the gate has a rule of its own for the car return', () => {
  expect(resumeAtGate(day, startGoals(day, ['huu']))).toBeNull();
});

test('a day 7 saved before there was a Saturday starts from its morning, and a packed one stays packed', () => {
  expect(savedBeforeDay(day, [{ id: 'eat', status: 'done' }, { id: 'vibecode', status: 'pending' }])).toBe(true);
  expect(resumeGoals(day, [{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'pending' }], ['huu']).map((s) => s.status)).toEqual(['done', 'pending']);
});
