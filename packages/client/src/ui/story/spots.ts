import { MIDDAY_CLOCK, minigameAtGate, outingAtGate, resumeAtGate, STORY_DAYS, type GoalState, type Spot, type SpotKind, type Vec3 } from '@lodgy/shared';

// Metres within which a spot's marker and prompt show.
export const SPOT_MARKER_RANGE = 6;

const PROMPTS: Record<SpotKind, string> = {
  kitchen: 'F to eat in the kitchen',
  chef: 'F to ask the chef for pizza',
  laptop: 'Hold F to vibecode',
  bed: 'F to go to bed',
  couch: 'The couch',
  board: 'F to read the goals',
  atm: 'F to withdraw 500 dh',
  shop: 'F to shop at the kiosk',
  gate: 'F to go out',
  tailor: 'F to see the tailor',
  gym: 'F on the beat to train',
  pool: 'Hold F in the water to float',
  lounger: 'F to take a nap',
};

const EVENING_GATE: Readonly<Record<string, string>> = { palais: 'Go to the Palais Jade Mahalle', casino: 'Go to the casino' };

const jamPending = (day: number, goals: readonly GoalState[]): boolean =>
  STORY_DAYS[day]?.goals.some((goal) => goal.kind === 'jam' && goals.some((state) => state.id === goal.id && state.status === 'pending')) === true;

// What the gate says while the way to the riad is not yet open.
export const gateWait = (day: number, goals: readonly GoalState[], night: boolean, clock: number): string | null =>
  !night && clock < MIDDAY_CLOCK && jamPending(day, goals) ? 'The appointment is at 14:00' : null;

// The goal the gate would start today, by its label; null when it starts nothing.
export function gateGoalLabel(day: number, goals: readonly GoalState[], night = false, clock = Infinity): string | null {
  const def = STORY_DAYS[day];
  if (!def) return null;
  if (jamPending(day, goals)) return night || clock < MIDDAY_CLOCK ? null : 'Go to the riad';
  const drive = def.goals.find((goal) => (goal.kind === 'drive' || goal.kind === 'carReturn') && goals.some((state) => state.id === goal.id && state.status === 'pending'));
  const goal = outingAtGate(def, goals) ?? minigameAtGate(def, goals) ?? drive;
  if (goal) return goal.label;
  // A reopened day: the gate leads straight to the place. At night only the evening's places are still open.
  const venue = resumeAtGate(def, goals)?.venue;
  if (!venue) return null;
  return EVENING_GATE[venue] ?? (night ? null : `Go to the ${venue}`);
}

// The marker's short label above a spot.
export const SPOT_LABELS: Record<SpotKind, string> = { kitchen: 'EAT', chef: 'PIZZA', laptop: 'CODE', bed: 'BED', couch: 'SOFA', board: 'GOALS', atm: 'ATM', shop: 'SHOP', gate: 'GO', tailor: 'TAILOR', gym: 'GYM', pool: 'POOL', lounger: 'NAP' };

// What the use key does at a spot; a bed does nothing before night and a couch nothing at all, so they have no key.
export function spotPrompt(kind: SpotKind, night: boolean, gateLabel: string | null = null, wait: string | null = null): string | null {
  if (kind === 'couch') return null;
  if (kind === 'gate' && wait !== null) return wait;
  if (kind === 'gate') return gateLabel === null ? PROMPTS.gate : `F: ${gateLabel}`;
  if (kind === 'bed' && !night) return null;
  return PROMPTS[kind];
}

// m from a lounger's spot to the middle of one lying on it.
const LYING = 1.6;

// Whether a spot's marker is drawn: not for the couch seats, only within range, and not over the laptop or lounger one is at.
export const markerShown = (spot: Spot, feet: Vec3 | null): boolean => {
  if (spot.kind === 'couch' || feet === null) return false;
  const distance = Math.hypot(spot.pos.x - feet.x, spot.pos.z - feet.z);
  const own = spot.kind === 'laptop' ? spot.radius : spot.kind === 'lounger' ? LYING : 0;
  return distance <= SPOT_MARKER_RANGE && !(own > 0 && distance <= own);
};

// The spot a use press would reach: the nearest whose radius holds the feet, as the world picks it.
export function usableSpot(spots: readonly Spot[], feet: Vec3 | null, reachHeight = 1.5): Spot | null {
  if (feet === null) return null;
  let best: Spot | null = null;
  let bestDistance = Infinity;
  for (const spot of spots) {
    const distance = Math.hypot(spot.pos.x - feet.x, spot.pos.z - feet.z);
    if (distance <= spot.radius && Math.abs(spot.pos.y - feet.y) <= reachHeight && distance < bestDistance) {
      best = spot;
      bestDistance = distance;
    }
  }
  return best;
}

// The ATM is reachable for the phone's withdraw within its radius plus a step.
export const ATM_PHONE_REACH = 1.5;
export function nearAtm(spots: readonly Spot[], feet: Vec3 | null): boolean {
  return feet !== null && spots.some((spot) => spot.kind === 'atm' && Math.hypot(spot.pos.x - feet.x, spot.pos.z - feet.z) <= spot.radius + ATM_PHONE_REACH);
}
