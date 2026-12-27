import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../characters';
import { SKIPPED_DAYS, STORY_DAYS, goalReady, minigameAtGate, outingAtGate, spotGoalsDone, startGoals, togetherNear, resumeAtGate, resumeGoals, savedBeforeDay, type DayDef } from './days';

const day = STORY_DAYS[0]!;
const spot = { x: 0, y: 0, z: 0 };

describe('days', () => {
  it('day 0 has the three goals in order', () => {
    expect(day.goals.map((g) => g.id)).toEqual(['vibecode', 'eat', 'outing']);
  });

  it('skips a goal when a needed friend is absent', () => {
    const custom: DayDef = { goals: [{ id: 'a', label: 'a', kind: 'spot', spot: 'couch', needs: ['rafael'] }, { id: 'b', label: 'b', kind: 'spot', spot: 'couch' }] };
    expect(startGoals(custom, ['luiz']).map((s) => s.status)).toEqual(['skipped', 'pending']);
    expect(startGoals(custom, ['luiz', 'rafael']).map((s) => s.status)).toEqual(['pending', 'pending']);
  });

  it('gates a goal on its after goal', () => {
    const states = startGoals(day, CHARACTER_IDS);
    expect(goalReady(day, states, 'outing')).toBe(false);
    expect(outingAtGate(day, states)).toBeNull();
    states[1]!.status = 'done';
    expect(goalReady(day, states, 'outing')).toBe(true);
    expect(outingAtGate(day, states)?.courseId).toBe('desert');
    states[2]!.status = 'done';
    expect(outingAtGate(day, states)).toBeNull();
  });

  it('completes a together goal only with every present friend near', () => {
    const present = ['luiz', 'huu'] as const;
    const states = startGoals(day, present);
    const near = { luiz: { x: 1, y: 0, z: 0 }, huu: { x: 0, y: 0, z: 2.5 } };
    expect(spotGoalsDone(day, states, 'kitchen', spot, { ...near, huu: { x: 0, y: 0, z: 4 } }, present)).toEqual([]);
    expect(spotGoalsDone(day, states, 'kitchen', spot, { luiz: near.luiz }, present)).toEqual([]);
    expect(spotGoalsDone(day, states, 'kitchen', spot, near, present)).toEqual(['eat']);
    expect(togetherNear(spot, near, present)).toBe(true);
  });

  it('completes the laptop goal for any single friend and ignores a wrong spot', () => {
    const states = startGoals(day, ['luiz', 'huu']);
    expect(spotGoalsDone(day, states, 'laptop', spot, {}, ['luiz', 'huu'])).toEqual(['vibecode']);
    expect(spotGoalsDone(day, states, 'bed', spot, {}, ['luiz'])).toEqual([]);
    states[0]!.status = 'done';
    expect(spotGoalsDone(day, states, 'laptop', spot, {}, ['luiz'])).toEqual([]);
  });

  it('day 1 is Sunday: an opening on foot then by road, the tajine, then PrimeGolf at the gate', () => {
    const sunday = STORY_DAYS[1]!;
    expect(sunday.opening).toEqual([{ goalId: 'arrive', courseId: 'arrival' }, { goalId: 'driveHome', courseId: 'airport-home' }]);
    expect(sunday.goals.map((g) => g.id)).toEqual(['arrive', 'driveHome', 'tajine', 'primegolf']);
    for (const entry of sunday.opening!) expect(sunday.goals.find((g) => g.id === entry.goalId)?.kind).toBe('opening');
    const tajine = sunday.goals.find((g) => g.id === 'tajine')!;
    expect(tajine).toMatchObject({ kind: 'spot', spot: 'kitchen', together: true, meal: 'tajine' });
    const golf = sunday.goals.find((g) => g.id === 'primegolf')!;
    expect(golf).toMatchObject({ kind: 'minigame', spot: 'gate', minigame: 'primegolf', after: 'tajine' });
    expect(day.opening).toBeUndefined();
  });

  it('the gate offers PrimeGolf only once the tajine is done, and never an outing on Sunday', () => {
    const sunday = STORY_DAYS[1]!;
    const states = startGoals(sunday, CHARACTER_IDS);
    expect(goalReady(sunday, states, 'primegolf')).toBe(false);
    expect(minigameAtGate(sunday, states)).toBeNull();
    states.find((s) => s.id === 'tajine')!.status = 'done';
    expect(minigameAtGate(sunday, states)?.id).toBe('primegolf');
    expect(outingAtGate(sunday, states)).toBeNull();
    states.find((s) => s.id === 'primegolf')!.status = 'done';
    expect(minigameAtGate(sunday, states)).toBeNull();
  });

  it('the tajine is a kitchen goal done together, and an opening goal is never done at a spot', () => {
    const sunday = STORY_DAYS[1]!;
    const present = ['luiz', 'huu'] as const;
    const states = startGoals(sunday, present);
    const near = { luiz: { x: 1, y: 0, z: 0 }, huu: { x: 0, y: 0, z: 2 } };
    expect(spotGoalsDone(sunday, states, 'kitchen', spot, near, present)).toEqual(['tajine']);
    expect(spotGoalsDone(sunday, states, 'gate', spot, near, present)).toEqual([]);
  });

  it('day 2 is Monday: the race, lunch at the camp, then the tailor and the souk after it', () => {
    const monday = STORY_DAYS[2]!;
    expect(monday.opening).toBeUndefined();
    expect(monday.goals.map((g) => g.id)).toEqual(['buggy', 'lunch', 'tailor', 'souk']);
    expect(monday.goals[2]).toMatchObject({ kind: 'tailor', venue: 'souk', after: 'lunch', needsAny: ['nandan', 'alexander'] });
    expect(monday.goals[3]).toMatchObject({ kind: 'souk', venue: 'souk', after: 'lunch' });
    expect(monday.goals[0]).toMatchObject({ kind: 'minigame', spot: 'gate', minigame: 'buggyRace', label: 'Buggy race in Agafay' });
    expect(monday.goals[1]).toMatchObject({ kind: 'spot', spot: 'kitchen', venue: 'camp', after: 'buggy', together: true, meal: 'tajine', label: 'Lunch at the desert camp' });
    expect(STORY_DAYS[1]!.goals.some((g) => g.venue !== undefined)).toBe(false);
  });

  it('the gate offers the race at the start, and lunch waits for it', () => {
    const monday = STORY_DAYS[2]!;
    const states = startGoals(monday, CHARACTER_IDS);
    expect(minigameAtGate(monday, states)?.id).toBe('buggy');
    expect(goalReady(monday, states, 'lunch')).toBe(false);
    states.find((s) => s.id === 'buggy')!.status = 'done';
    expect(minigameAtGate(monday, states)).toBeNull();
    expect(goalReady(monday, states, 'lunch')).toBe(true);
  });

  it('a spot goal is done only at its venue', () => {
    const monday = STORY_DAYS[2]!;
    const present = ['luiz'] as const;
    const states = startGoals(monday, present);
    states.find((s) => s.id === 'buggy')!.status = 'done';
    const near = { luiz: { x: 1, y: 0, z: 0 } };
    expect(spotGoalsDone(monday, states, 'kitchen', spot, near, present)).toEqual([]);
    expect(spotGoalsDone(monday, states, 'kitchen', spot, near, present, 'villa')).toEqual([]);
    expect(spotGoalsDone(monday, states, 'kitchen', spot, near, present, 'camp')).toEqual(['lunch']);
    const sunday = STORY_DAYS[1]!;
    const sundayStates = startGoals(sunday, present);
    expect(spotGoalsDone(sunday, sundayStates, 'kitchen', spot, near, present, 'camp')).toEqual([]);
  });

  it('skips the tailor only when both buyers are absent', () => {
    const monday = STORY_DAYS[2]!;
    const tailor = (present: readonly CharacterId[]) => startGoals(monday, present).find((s) => s.id === 'tailor')!.status;
    expect(tailor(['luiz', 'huu'])).toBe('skipped');
    expect(tailor(['nandan'])).toBe('pending');
    expect(tailor(['alexander', 'huu'])).toBe('pending');
    expect(tailor(CHARACTER_IDS)).toBe('pending');
  });
});

describe('Tuesday', () => {
  const tuesday = STORY_DAYS[3]!;
  it('is the workout, the pool and the restaurant, with nothing gating the restaurant', () => {
    expect(tuesday.goals.slice(0, 3)).toEqual([
      { id: 'workout', label: 'Work out together', kind: 'gym', spot: 'gym' },
      { id: 'pool', label: 'Pool until sunset', kind: 'pool', spot: 'pool' },
      { id: 'restaurant', label: 'Find the restaurant', kind: 'drive', spot: 'gate', venue: 'quarter', minigame: 'quarter' },
    ]);
  });

  it('is never completed by using a spot', () => {
    const states = startGoals(tuesday, ['luiz']);
    for (const kind of ['gym', 'pool', 'gate'] as const) expect(spotGoalsDone(tuesday, states, kind, spot, {}, ['luiz'])).toEqual([]);
  });
});

describe('resuming a day', () => {
  const monday = STORY_DAYS[2]!;
  const done = (states: ReturnType<typeof startGoals>, ...ids: string[]) => states.map((s) => (ids.includes(s.id) ? { ...s, status: 'done' as const } : s));

  it('keeps done goals and works the others out again from who is present', () => {
    const saved = done(startGoals(monday, ['rafael']), 'buggy');
    expect(saved.map((s) => s.status)).toEqual(['done', 'pending', 'skipped', 'pending']);
    expect(resumeGoals(monday, saved, ['luiz', 'nandan']).map((s) => s.status)).toEqual(['done', 'pending', 'pending', 'pending']);
    expect(resumeGoals(monday, done(saved, 'tailor'), ['rafael']).map((s) => s.status)).toEqual(['done', 'pending', 'done', 'pending']);
    expect(resumeGoals(monday, [], CHARACTER_IDS)).toEqual(startGoals(monday, CHARACTER_IDS));
  });

  it('leads from the gate to a place only reached through another', () => {
    const states = startGoals(monday, CHARACTER_IDS);
    expect(resumeAtGate(monday, states)).toBeNull();
    expect(resumeAtGate(monday, done(states, 'buggy'))?.venue).toBe('camp');
    expect(resumeAtGate(monday, done(states, 'buggy', 'lunch'))?.venue).toBe('souk');
    expect(resumeAtGate(monday, done(states, 'buggy', 'lunch', 'tailor', 'souk'))).toBeNull();
    const tuesday = STORY_DAYS[3]!;
    expect(resumeAtGate(tuesday, startGoals(tuesday, CHARACTER_IDS))).toBeNull();
  });
});

describe('the birthday night', () => {
  const tuesday = STORY_DAYS[3]!;

  it('adds the dinner after the restaurant and the casino after the dinner', () => {
    expect(tuesday.goals.slice(3)).toEqual([
      { id: 'dinner', label: "Luiz's birthday dinner", kind: 'dinner', venue: 'palais', after: 'restaurant' },
      { id: 'casino', label: 'Casino night', kind: 'casino', venue: 'casino', after: 'dinner' },
    ]);
  });

  it('leads from the gate to the one that is pending', () => {
    const states = (done: string[]) => startGoals(tuesday, CHARACTER_IDS).map((s) => (done.includes(s.id) ? { ...s, status: 'done' as const } : s));
    expect(resumeAtGate(tuesday, states([]))).toBeNull();
    expect(resumeAtGate(tuesday, states(['restaurant']))?.venue).toBe('palais');
    expect(resumeAtGate(tuesday, states(['restaurant', 'dinner']))?.venue).toBe('casino');
  });
});

describe('day 4, the rainy morning and the way to the riad', () => {
  const wednesday = STORY_DAYS[4]!;
  const states = startGoals(wednesday, ['luiz']);

  it('T1: its goals in order', () => {
    expect(wednesday.goals).toEqual([
      { id: 'breakfast', label: 'Hangover breakfast together', kind: 'spot', spot: 'kitchen', together: true, meal: 'nutellaCrepe' },
      { id: 'vibeTogether', label: 'Vibecode together', kind: 'vibeTogether', spot: 'laptop' },
      { id: 'riad', label: 'Get to the riad', kind: 'jam', spot: 'gate', venue: 'jam' },
      { id: 'massage', label: 'Massage', kind: 'massage', venue: 'riad', after: 'riad' },
      { id: 'storm', label: 'Home through the storm', kind: 'storm', venue: 'storm-home', after: 'massage' },
    ]);
    expect(wednesday.opening).toBeUndefined();
  });

  it('T1: the morning and the way are ready from the start; a laptop use alone does none, and the gate has its own rule', () => {
    for (const goal of wednesday.goals.slice(0, 3)) expect(goalReady(wednesday, states, goal.id)).toBe(true);
    expect(spotGoalsDone(wednesday, states, 'laptop', { x: 0, y: 0, z: 0 }, {}, ['luiz'])).toEqual([]);
    expect(resumeAtGate(wednesday, states)).toBeNull();
    expect(outingAtGate(wednesday, states)).toBeNull();
    expect(minigameAtGate(wednesday, states)).toBeNull();
  });

  it('the gate leads on to the massage once the riad is reached, then to the road home', () => {
    const at = (...done: string[]) => resumeAtGate(wednesday, states.map((state) => (done.includes(state.id) ? { ...state, status: 'done' as const } : state)))?.id;
    expect([at('riad'), at('riad', 'massage')]).toEqual(['massage', 'storm']);
  });

  it('T1: a week of day 4 saved before the day existed opens as a morning', () => {
    expect(savedBeforeDay(wednesday, [{ id: 'vibecode', status: 'done' }, { id: 'outing', status: 'pending' }])).toBe(true);
    expect(savedBeforeDay(wednesday, [{ id: 'breakfast', status: 'done' }])).toBe(false);
    expect(savedBeforeDay(wednesday, [])).toBe(false);
  });
});

it('Friday is day 6, with the morning first; day 5 is skipped', () => {
  expect(STORY_DAYS[6]!.goals.map((goal) => [goal.id, goal.kind])).toEqual([['shuttle', 'shuttle'], ['flight', 'flight'], ['nap', 'nap'], ['ownGame', 'ownGame'], ['demo', 'demo']]);
  expect(STORY_DAYS[5]).toBeUndefined();
  expect(SKIPPED_DAYS[5]).toBe('Thursday: the Ourika road is in the races');
});
