import { expect, test } from 'vitest';
import { MISSED_GOAL_HAPPINESS } from './constants';
import { STORY_DAYS, missedGoals, resumeAtGate, resumeGoals, savedBeforeDay, startGoals } from './days';
import { endDay, newWeek } from './week';

const day = STORY_DAYS[7]!;

test('Saturday has the packing and the car return, neither waiting for the other, then the lounge, the plane, the flight and the way home', () => {
  expect(day.goals.map((goal) => [goal.id, goal.label, goal.kind, goal.spot, goal.venue, goal.after])).toEqual([
    ['pack', 'Pack the suitcases', 'pack', undefined, undefined, undefined],
    ['returnCar', 'Give back the rental car', 'carReturn', 'gate', 'airport-road', undefined],
    ['lounge', 'Film in the lounge', 'lounge', undefined, undefined, 'returnCar'],
    ['plane', 'Get Luiz to the plane', 'trolley', undefined, undefined, 'lounge'],
    ['flightHome', 'Fly home', 'flightHome', undefined, undefined, 'plane'],
    ['walkHome', 'Go home', 'walkHome', undefined, undefined, 'flightHome'],
  ]);
  expect(startGoals(day, ['huu']).map((state) => state.status)).toEqual(['pending', 'pending', 'pending', 'pending', 'pending', 'pending']);
});

test('the gate has a rule of its own for the car return', () => {
  expect(resumeAtGate(day, startGoals(day, ['huu']))).toBeNull();
});

test('a day 7 saved before there was a Saturday starts from its morning, and a packed one stays packed', () => {
  expect(savedBeforeDay(day, [{ id: 'eat', status: 'done' }, { id: 'vibecode', status: 'pending' }])).toBe(true);
  expect(resumeGoals(day, [{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'pending' }], ['huu']).map((s) => s.status)).toEqual(['done', 'pending', 'pending', 'pending', 'pending', 'pending']);
});

test('a week saved with the plane done and before there was a lounge has filmed', () => {
  const statuses = (saved: Parameters<typeof resumeGoals>[1]) => resumeGoals(day, saved, ['huu']).map((s) => s.status);
  expect(statuses([{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'done' }, { id: 'plane', status: 'done' }])).toEqual(['done', 'done', 'done', 'done', 'pending', 'pending']);
  expect(statuses([{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'done' }, { id: 'plane', status: 'pending' }])).toEqual(['done', 'done', 'pending', 'pending', 'pending', 'pending']);
  expect(statuses([{ id: 'returnCar', status: 'done' }, { id: 'lounge', status: 'pending' }, { id: 'plane', status: 'done' }])).toEqual(['pending', 'done', 'pending', 'done', 'pending', 'pending']);
});

test('a packing marked missed when the group left is charged once, at the day\'s end', () => {
  const week = { ...newWeek(), day: 7, goals: [{ id: 'pack', status: 'missed' as const }, { id: 'returnCar', status: 'done' as const }] };
  expect(missedGoals(week.goals)).toEqual(['pack']);
  expect(missedGoals([{ id: 'a', status: 'pending' }, { id: 'b', status: 'skipped' }])).toEqual(['a']);
  expect(endDay(week, missedGoals(week.goals), ['huu']).friends.huu.happiness).toBe(week.friends.huu.happiness + MISSED_GOAL_HAPPINESS);
});
