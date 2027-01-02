import type { CharacterId } from '../characters';
import type { Vec3 } from '../math';
import { TOGETHER_RADIUS, type StoryItemKind } from './constants';
import { OUTFIT_BUYERS } from './outfit';

export const SPOT_KINDS = Object.freeze(['kitchen', 'chef', 'laptop', 'bed', 'couch', 'board', 'atm', 'shop', 'gate', 'tailor', 'gym', 'pool', 'lounger'] as const);
export type SpotKind = (typeof SPOT_KINDS)[number];

export interface GoalDef {
  id: string;
  label: string;
  // 'opening' goals are done by finishing their world in the day's opening, never at a spot.
  // 'tailor' and 'souk' are done by what happens in their venue; 'gym', 'pool' and 'drive' by what the friends do there, 'dinner' and 'casino' by their evening running out.
  // 'vibeTogether' is done by everyone at a laptop at once, 'jam' by the way to the riad, 'massage' by the song and 'storm' by the way home.
  // Saturday: 'pack' by every suitcase in the car, 'carReturn' by the inspection, 'trolley' by Luiz at the plane.
  // Friday: 'shuttle' by everyone at the right one, 'flight' by the landing, 'nap' and 'ownGame' by each friend's own, 'demo' by the vote.
  kind: 'spot' | 'outing' | 'minigame' | 'opening' | 'tailor' | 'souk' | 'gym' | 'pool' | 'drive' | 'dinner' | 'casino' | 'vibeTogether' | 'jam' | 'massage' | 'storm' | 'shuttle' | 'nap' | 'ownGame' | 'demo' | 'flight' | 'pack' | 'carReturn' | 'lounge' | 'trolley' | 'flightHome' | 'walkHome';
  spot?: SpotKind;
  courseId?: string;
  minigame?: 'primegolf' | 'buggyRace' | 'quarter';
  // The course id of the world where a spot goal is done; the villa when absent.
  venue?: string;
  // Completing a together goal gives every present friend this meal for free.
  meal?: StoryItemKind;
  needs?: CharacterId[];
  // Skipped only when none of these is present.
  needsAny?: readonly CharacterId[];
  together?: boolean;
  after?: string;
}

export interface DayDef {
  goals: GoalDef[];
  // Worlds played in order at the start of the day, before the villa; finishing one marks its goal done.
  opening?: { goalId: string; courseId: string }[];
}

export type GoalStatus = 'pending' | 'done' | 'missed' | 'skipped';
export interface GoalState {
  id: string;
  status: GoalStatus;
}

// The days nobody plays, with what is said instead.
export const SKIPPED_DAYS: Record<number, string> = { 5: 'Thursday: the Ourika road is in the races' };

// Day 0 is the test day (tests and ?storytest); day 1 is Sunday; sleeping is implicit and not a goal.
export const STORY_DAYS: Record<number, DayDef> = {
  0: {
    goals: [
      { id: 'vibecode', label: 'Vibecode at a laptop', kind: 'spot', spot: 'laptop' },
      { id: 'eat', label: 'Eat together in the kitchen', kind: 'spot', spot: 'kitchen', together: true },
      { id: 'outing', label: 'Take the Lodgy to the desert', kind: 'outing', spot: 'gate', courseId: 'desert', after: 'eat' },
    ],
  },
  1: {
    opening: [
      { goalId: 'arrive', courseId: 'arrival' },
      { goalId: 'driveHome', courseId: 'airport-home' },
    ],
    goals: [
      { id: 'arrive', label: 'Reach the rental car', kind: 'opening' },
      { id: 'driveHome', label: 'Drive home to the villa', kind: 'opening' },
      { id: 'tajine', label: 'Eat the tajine together', kind: 'spot', spot: 'kitchen', together: true, meal: 'tajine' },
      { id: 'primegolf', label: 'Play PrimeGolf', kind: 'minigame', spot: 'gate', minigame: 'primegolf', after: 'tajine' },
    ],
  },
  2: {
    goals: [
      { id: 'buggy', label: 'Buggy race in Agafay', kind: 'minigame', spot: 'gate', minigame: 'buggyRace' },
      { id: 'lunch', label: 'Lunch at the desert camp', kind: 'spot', spot: 'kitchen', venue: 'camp', together: true, meal: 'tajine', after: 'buggy' },
      { id: 'tailor', label: 'See the tailor', kind: 'tailor', venue: 'souk', after: 'lunch', needsAny: OUTFIT_BUYERS },
      { id: 'souk', label: 'Explore the souk and get back to the car', kind: 'souk', venue: 'souk', after: 'lunch' },
    ],
  },
  // Tuesday. The restaurant has no `after`: the gate opens by the clock.
  3: {
    goals: [
      { id: 'workout', label: 'Work out together', kind: 'gym', spot: 'gym' },
      { id: 'pool', label: 'Pool until sunset', kind: 'pool', spot: 'pool' },
      { id: 'restaurant', label: 'Find the restaurant', kind: 'drive', spot: 'gate', venue: 'quarter', minigame: 'quarter' },
      { id: 'dinner', label: "Luiz's birthday dinner", kind: 'dinner', venue: 'palais', after: 'restaurant' },
      { id: 'casino', label: 'Casino night', kind: 'casino', venue: 'casino', after: 'dinner' },
    ],
  },
  // Wednesday. The riad has no `after`: the gate opens by the clock.
  4: {
    goals: [
      { id: 'breakfast', label: 'Hangover breakfast together', kind: 'spot', spot: 'kitchen', together: true, meal: 'nutellaCrepe' },
      { id: 'vibeTogether', label: 'Vibecode together', kind: 'vibeTogether', spot: 'laptop' },
      { id: 'riad', label: 'Get to the riad', kind: 'jam', spot: 'gate', venue: 'jam' },
      { id: 'massage', label: 'Massage', kind: 'massage', venue: 'riad', after: 'riad' },
      { id: 'storm', label: 'Home through the storm', kind: 'storm', venue: 'storm-home', after: 'massage' },
    ],
  },
  // Friday. Day 5 is not played. The morning is one chain from the alarm; demo night has its own hour.
  6: {
    goals: [
      { id: 'shuttle', label: 'Catch the balloon shuttle', kind: 'shuttle', venue: 'lanes' },
      { id: 'flight', label: 'Get your clothes back from the sky', kind: 'flight', venue: 'balloon', after: 'shuttle' },
      { id: 'nap', label: 'Take a nap', kind: 'nap' },
      { id: 'ownGame', label: 'Vibecode your own game', kind: 'ownGame' },
      { id: 'demo', label: 'Demo night', kind: 'demo' },
    ],
  },
  // Saturday. The car return has no `after`: leaving unpacked is allowed.
  7: {
    goals: [
      { id: 'pack', label: 'Pack the suitcases', kind: 'pack' },
      { id: 'returnCar', label: 'Give back the rental car', kind: 'carReturn', spot: 'gate', venue: 'airport-road' },
      { id: 'lounge', label: 'Film in the lounge', kind: 'lounge', after: 'returnCar' },
      { id: 'plane', label: 'Get Luiz to the plane', kind: 'trolley', after: 'lounge' },
      { id: 'flightHome', label: 'Fly home', kind: 'flightHome', after: 'plane' },
      { id: 'walkHome', label: 'Go home', kind: 'walkHome', after: 'flightHome' },
    ],
  },
};

export const VILLA_VENUE = 'villa';

// Goals needing a friend who is absent, or one of several who are all absent, are skipped.
export function startGoals(day: DayDef, present: readonly CharacterId[]): GoalState[] {
  const skipped = (goal: GoalDef): boolean => goal.needs?.some((id) => !present.includes(id)) === true || goal.needsAny?.every((id) => !present.includes(id)) === true;
  return day.goals.map((goal) => ({ id: goal.id, status: skipped(goal) ? 'skipped' : 'pending' }));
}

// What is charged at the day's end; a goal may have been marked missed before it.
export const missedGoals = (states: readonly GoalState[]): string[] => states.filter((state) => state.status === 'pending' || state.status === 'missed').map((state) => state.id);

export function goalReady(day: DayDef, states: readonly GoalState[], goalId: string): boolean {
  const goal = day.goals.find((g) => g.id === goalId);
  if (!goal) return false;
  if (states.find((s) => s.id === goalId)?.status !== 'pending') return false;
  return goal.after === undefined || states.find((s) => s.id === goal.after)?.status === 'done';
}

// Every present friend within TOGETHER_RADIUS (3D) of the spot; a friend with no position is not near.
export function togetherNear(spot: Vec3, positions: Partial<Record<CharacterId, Vec3>>, present: readonly CharacterId[]): boolean {
  return present.length > 0 && present.every((id) => {
    const p = positions[id];
    return p !== undefined && Math.hypot(p.x - spot.x, p.y - spot.y, p.z - spot.z) <= TOGETHER_RADIUS;
  });
}

// Ids of the spot goals that this use of `spotKind` completes. Outing goals are never completed by a spot.
export function spotGoalsDone(day: DayDef, states: readonly GoalState[], spotKind: SpotKind, spot: Vec3, positions: Partial<Record<CharacterId, Vec3>>, present: readonly CharacterId[], venue: string = VILLA_VENUE): string[] {
  return day.goals
    .filter((goal) => goal.kind === 'spot' && goal.spot === spotKind && (goal.venue ?? VILLA_VENUE) === venue && goalReady(day, states, goal.id) && (!goal.together || togetherNear(spot, positions, present)))
    .map((goal) => goal.id);
}

// The outing goal the gate starts: pending, with its `after` goal done.
export function outingAtGate(day: DayDef, states: readonly GoalState[]): GoalDef | null {
  return day.goals.find((goal) => goal.kind === 'outing' && goalReady(day, states, goal.id)) ?? null;
}

// The minigame goal the gate starts: pending, with its `after` goal done.
export function minigameAtGate(day: DayDef, states: readonly GoalState[]): GoalDef | null {
  return day.goals.find((goal) => goal.kind === 'minigame' && goalReady(day, states, goal.id)) ?? null;
}

// A day reopened in its middle: done goals stay done, the others are worked out again from who is present.
export function resumeGoals(day: DayDef, saved: readonly GoalState[], present: readonly CharacterId[]): GoalState[] {
  const done = (id: string) => saved.some((s) => s.id === id && s.status === 'done');
  // A week saved before there was a flight had landed by the time it was saved.
  const flew = (id: string) => day.goals.some((goal) => goal.id === id && goal.kind === 'flight' && goal.after !== undefined && done(goal.after) && !saved.some((s) => s.id === id));
  // One saved with the plane done and before there was a lounge has been through it.
  const filmed = (id: string) => day.goals.some((goal) => goal.id === id && goal.kind === 'lounge' && !saved.some((s) => s.id === id) && day.goals.some((next) => next.after === id && done(next.id)));
  return startGoals(day, present).map((state) => (done(state.id) || flew(state.id) || filmed(state.id) ? { id: state.id, status: 'done' } : state));
}

// A week saved in the middle of this day while it had other goals.
export const savedBeforeDay = (day: DayDef, saved: readonly GoalState[]): boolean => saved.length > 0 && !saved.some((state) => day.goals.some((goal) => goal.id === state.id));

// The goal at a place only reached through another one, which the villa's gate leads to; its `venue` is that place. The evening, the riad and the airport have their own gate rule.
export function resumeAtGate(day: DayDef, states: readonly GoalState[]): GoalDef | null {
  return day.goals.find((goal) => goal.venue !== undefined && goal.kind !== 'drive' && goal.kind !== 'jam' && goal.kind !== 'carReturn' && goalReady(day, states, goal.id)) ?? null;
}
