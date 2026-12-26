import { describe, expect, it } from 'vitest';
import { getCourse } from '@lodgy/shared';
import { gateGoalLabel, gateWait, SPOT_LABELS, markerShown, nearAtm, spotPrompt, usableSpot } from './spots';

const spots = getCourse('villa').spots!;
const at = (id: string) => spots.find((spot) => spot.id === id)!;

describe('spots', () => {
  it('labels every kind of spot the villa has', () => {
    for (const spot of spots) expect(SPOT_LABELS[spot.kind], spot.id).toBeTruthy();
  });

  it('has a prompt for the spots that act and none for the couch or a bed by day', () => {
    expect(spotPrompt('kitchen', false)).toContain('F');
    expect(spotPrompt('couch', true)).toBeNull();
    expect(spotPrompt('bed', false)).toBeNull();
    expect(spotPrompt('bed', true)).toContain('bed');
  });

  it('draws a marker within 6 m and not for the couch', () => {
    const kitchen = at('kitchen');
    expect(markerShown(kitchen, { x: kitchen.pos.x + 5.9, y: 0, z: kitchen.pos.z })).toBe(true);
    expect(markerShown(kitchen, { x: kitchen.pos.x + 6.1, y: 0, z: kitchen.pos.z })).toBe(false);
    expect(markerShown(kitchen, null)).toBe(false);
    expect(markerShown(at('couch-0'), { ...at('couch-0').pos })).toBe(false);
  });

  it('takes the sign of one’s own laptop out of the way of its screen', () => {
    const laptop = at('laptop-0');
    expect(markerShown(laptop, { ...laptop.pos })).toBe(false);
    expect(markerShown(laptop, { x: laptop.pos.x, y: laptop.pos.y, z: laptop.pos.z + 1.2 })).toBe(true);
    expect(markerShown(at('laptop-1'), { ...laptop.pos })).toBe(true);
    const kitchen = at('kitchen');
    expect(markerShown(kitchen, { ...kitchen.pos })).toBe(true);
  });

  it('takes the sign of the lounger one lies on out of the picture', () => {
    const lounger = at('lounger-0');
    expect(markerShown(lounger, { x: lounger.pos.x, y: lounger.pos.y + 0.43, z: lounger.pos.z - 1.5 })).toBe(false);
    expect(markerShown(lounger, { x: lounger.pos.x, y: lounger.pos.y, z: lounger.pos.z + 2.5 })).toBe(true);
    expect(markerShown(at('lounger-1'), { x: lounger.pos.x, y: lounger.pos.y + 0.43, z: lounger.pos.z - 1.5 })).toBe(true);
  });

  it('finds the spot a use press would reach, as the world does', () => {
    const laptop = at('laptop-0');
    expect(usableSpot(spots, { ...laptop.pos })?.id).toBe('laptop-0');
    expect(usableSpot(spots, { x: laptop.pos.x, y: laptop.pos.y + 3, z: laptop.pos.z })).toBeNull();
    expect(usableSpot(spots, { x: 0, y: 0, z: 0 })).toBeNull();
    expect(usableSpot(spots, null)).toBeNull();
  });

  it('lets the phone withdraw only near the ATM', () => {
    const atm = at('atm');
    expect(nearAtm(spots, { x: atm.pos.x + 1, y: 0, z: atm.pos.z })).toBe(true);
    expect(nearAtm(spots, { x: atm.pos.x + 10, y: 0, z: atm.pos.z })).toBe(false);
    expect(nearAtm(spots, null)).toBe(false);
  });

  it('names the goal the gate would start, from the goal label', () => {
    expect(gateGoalLabel(2, [{ id: 'buggy', status: 'pending' }, { id: 'lunch', status: 'pending' }])).toBe('Buggy race in Agafay');
    expect(gateGoalLabel(2, [{ id: 'buggy', status: 'done' }, { id: 'lunch', status: 'pending' }])).toBe('Go to the camp');
    expect(gateGoalLabel(1, [{ id: 'tajine', status: 'done' }, { id: 'primegolf', status: 'pending' }])).toBe('Play PrimeGolf');
    expect(gateGoalLabel(99, [])).toBeNull();
    expect(spotPrompt('gate', false, 'Buggy race in Agafay')).toBe('F: Buggy race in Agafay');
    expect(spotPrompt('gate', false)).not.toContain('Lodgy');
  });
});

it('says how the gym and the pool are worked', () => {
  expect(spotPrompt('gym', false)).toBe('F on the beat to train');
  expect(spotPrompt('pool', false)).toBe('Hold F in the water to float');
  expect(SPOT_LABELS.gym).toBe('GYM');
  expect(SPOT_LABELS.pool).toBe('POOL');
});

it('names the place a reopened evening’s gate leads to', () => {
  const done = (ids: string[]) => ['restaurant', 'dinner', 'casino'].map((id) => ({ id, status: ids.includes(id) ? ('done' as const) : ('pending' as const) }));
  expect(gateGoalLabel(3, done(['restaurant']))).toBe('Go to the Palais Jade Mahalle');
  expect(gateGoalLabel(3, done(['restaurant', 'dinner']))).toBe('Go to the casino');
  expect(gateGoalLabel(3, done(['restaurant', 'dinner', 'casino']))).toBeNull();
});

it("step 41e: Tuesday's gate offers the drive to dinner", () => {
  const goals = [{ id: 'restaurant', label: 'Find the restaurant', status: 'pending' as const }];
  expect(gateGoalLabel(3, goals)).toBe('Find the restaurant');
  expect(gateGoalLabel(3, [{ ...goals[0]!, status: 'done' }])).toBeNull();
});

it("step 47: a day resumed at the villa's gate names where it leads, but not at night", () => {
  const goals = [
    { id: 'buggy', label: 'Buggy race in Agafay', status: 'done' as const },
    { id: 'lunch', label: 'Lunch at the desert camp', status: 'pending' as const },
    { id: 'tailor', label: 'See the tailor', status: 'pending' as const },
    { id: 'souk', label: 'Explore the souk', status: 'pending' as const },
  ];
  expect(gateGoalLabel(2, goals)).toBe('Go to the camp');
  expect(gateGoalLabel(2, goals.map((goal) => (goal.id === 'lunch' ? { ...goal, status: 'done' as const } : goal)))).toBe('Go to the souk');
  expect(gateGoalLabel(2, goals, true)).toBeNull();
});

describe('the gate on Wednesday', () => {
  const goals = [{ id: 'breakfast', status: 'done' as const }, { id: 'riad', status: 'pending' as const }];
  it('tells the time before 14:00 and leads to the riad from then, but not at night', () => {
    expect(gateGoalLabel(4, goals, false, 239)).toBeNull();
    expect(gateWait(4, goals, false, 239)).toBe('The appointment is at 14:00');
    expect(gateGoalLabel(4, goals, false, 240)).toBe('Go to the riad');
    expect(gateWait(4, goals, false, 240)).toBeNull();
    expect(gateGoalLabel(4, goals, true, 600)).toBeNull();
    expect(gateWait(4, goals, true, 100)).toBeNull();
    expect(gateWait(3, goals, false, 0)).toBeNull();
    expect(spotPrompt('gate', false, null, 'The appointment is at 14:00')).toBe('The appointment is at 14:00');
  });
});

it('the gate names Saturday’s way to the airport', () => {
  expect(gateGoalLabel(7, [{ id: 'pack', status: 'pending' }, { id: 'returnCar', status: 'pending' }])).toBe('Give back the rental car');
});
