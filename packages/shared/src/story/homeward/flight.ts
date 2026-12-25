import { mulberry32 } from '../../ambient';
import type { CharacterId } from '../../characters';
import { deepFreeze } from '../../math';
import { beatPlausible, type BeatPress } from '../beat';
import { BEAT_LATE_SECONDS } from '../constants';
import {
  FLIGHT_PARTS, FLIGHT_PART_SECONDS, FLYING_MAX, FLYING_PER_MISS, LANDING_COFFEE_AT, LANDING_TOUCH_AT, LANDING_WAKE_AT, LUIZ_SLEEPS_AT, LUIZ_THINGS,
  TURBULENCE_BEATS, TURBULENCE_LEAD, TURBULENCE_PERIOD,
} from './constants';
import { chooseMoments, validMoments } from './moments';
import type { FlightEffect, FlightView, LuizThing, WeekMoment, WeekPicture } from './types';

export const COFFEE_LINES: readonly string[] = deepFreeze([
  'This coffee is a crime.',
  'I was healed, and then I tasted this coffee.',
  'Who made this coffee? I only want to talk.',
  'This is not coffee. This is a rumour of coffee.',
  'Cold. Bitter. Perfect for complaining.',
]);

const EPSILON = 1e-6;

export interface Flight {
  seed: number;
  moments: WeekMoment[];
  // Who was there at the last step.
  present: CharacterId[];
  started: boolean;
  done: boolean;
  // Index into FLIGHT_PARTS, and s into that part.
  part: number;
  t: number;
  // Who pressed each beat, the beats settled so far and the sum of their missed shares.
  hits: CharacterId[][];
  settled: number;
  misses: number;
  held: Record<LuizThing, boolean>;
  pictures: WeekPicture[];
  picture: number | null;
}

const allHeld = (): Record<LuizThing, boolean> => ({ water: true, blanket: true, bag: true });
const beatAt = (beat: number): number => TURBULENCE_LEAD + beat * TURBULENCE_PERIOD;
const thingOf = (beat: number): LuizThing => LUIZ_THINGS[beat % LUIZ_THINGS.length]!;

export const newFlight = ({ seed, moments, present }: { seed: number; moments: readonly unknown[]; present: readonly CharacterId[] }): Flight => ({
  seed, moments: validMoments(moments), present: [...present], started: false, done: false, part: 0, t: 0,
  hits: Array.from({ length: TURBULENCE_BEATS }, () => []), settled: 0, misses: 0, held: allHeld(), pictures: [], picture: null,
});

export function flightBeat(flight: Flight, id: CharacterId, press: BeatPress): boolean {
  if (flight.done || FLIGHT_PARTS[flight.part] !== 'turbulence' || !flight.present.includes(id)) return false;
  const beat = press.beat;
  if (!Number.isInteger(beat) || beat < flight.settled || beat >= TURBULENCE_BEATS || !beatPlausible(press, beatAt(beat), flight.t)) return false;
  const mine = flight.hits[beat]!;
  if (mine.includes(id)) return false;
  mine.push(id);
  return true;
}

function settle(flight: Flight, out: FlightEffect[]) {
  const beat = flight.settled++;
  const thing = thingOf(beat);
  const there = flight.present.length;
  const pressed = flight.present.filter((id) => flight.hits[beat]!.includes(id)).length;
  const share = there > 0 ? (there - pressed) / there : 0;
  if (share > 0) {
    flight.misses += share;
    out.push({ kind: 'missed', beat, thing, share });
  }
  const held = pressed * 2 >= there;
  if (held !== flight.held[thing]) {
    flight.held[thing] = held;
    out.push({ kind: held ? 'caught' : 'slipped', thing });
  }
}

// Tells what happens after `from` and up to the flight's time now.
function play(flight: Flight, from: number, out: FlightEffect[]) {
  const passed = (at: number) => from < at - EPSILON && flight.t >= at - EPSILON;
  const part = FLIGHT_PARTS[flight.part]!;
  if (part === 'turbulence') {
    while (flight.settled < TURBULENCE_BEATS && flight.t >= beatAt(flight.settled) + BEAT_LATE_SECONDS - EPSILON) settle(flight, out);
  } else if (part === 'lookback') {
    if (passed(LUIZ_SLEEPS_AT)) out.push({ kind: 'asleep' });
    const each = FLIGHT_PART_SECONDS.lookback / flight.pictures.length;
    for (let next = flight.picture! + 1; next < flight.pictures.length && flight.t >= next * each - EPSILON; next++) {
      flight.picture = next;
      out.push({ kind: 'picture', index: next });
    }
  } else {
    if (passed(LANDING_WAKE_AT)) out.push({ kind: 'woke' });
    if (passed(LANDING_COFFEE_AT)) out.push({ kind: 'coffee', line: COFFEE_LINES[Math.floor(mulberry32(flight.seed)() * COFFEE_LINES.length)]! });
    if (passed(LANDING_TOUCH_AT)) out.push({ kind: 'touchdown' });
  }
}

function enter(flight: Flight, out: FlightEffect[]) {
  const part = FLIGHT_PARTS[flight.part]!;
  out.push({ kind: 'part', part });
  flight.picture = null;
  if (part !== 'lookback') return;
  flight.held = allHeld();
  flight.pictures = chooseMoments(flight.moments, { seed: flight.seed, present: flight.present });
  flight.picture = 0;
  out.push({ kind: 'picture', index: 0 });
}

export function stepFlight(flight: Flight, dt: number, present: readonly CharacterId[]): FlightEffect[] {
  const out: FlightEffect[] = [];
  if (flight.done || !(dt > 0)) return out;
  flight.present = [...present];
  if (!flight.started) {
    flight.started = true;
    enter(flight, out);
  }
  let left = dt;
  for (;;) {
    const length = FLIGHT_PART_SECONDS[FLIGHT_PARTS[flight.part]!];
    const from = flight.t;
    flight.t = Math.min(length, from + left);
    left -= flight.t - from;
    play(flight, from, out);
    if (flight.t < length - EPSILON) break;
    if (flight.part === FLIGHT_PARTS.length - 1) {
      flight.t = length;
      flight.done = true;
      out.push({ kind: 'done' });
      break;
    }
    flight.part += 1;
    flight.t = 0;
    enter(flight, out);
  }
  return out;
}

export function flightView(flight: Flight): FlightView {
  const part = FLIGHT_PARTS[flight.part]!;
  const t = flight.t;
  const rough = part === 'turbulence';
  const next = Math.max(0, Math.ceil((t - TURBULENCE_LEAD) / TURBULENCE_PERIOD - EPSILON));
  const each = FLIGHT_PART_SECONDS.lookback / flight.pictures.length;
  return {
    part,
    t,
    left: Math.max(0, FLIGHT_PART_SECONDS[part] - t),
    done: flight.done,
    flying: rough ? Math.min(FLYING_MAX, Math.floor(flight.misses * FLYING_PER_MISS + EPSILON)) : 0,
    held: { ...flight.held },
    beat: rough && next < TURBULENCE_BEATS ? { index: next, thing: thingOf(next), in: beatAt(next) - t } : null,
    pictures: flight.pictures.map((p) => ({ ...p, friends: [...p.friends] })),
    picture: flight.picture,
    through: flight.picture === null ? 0 : Math.min(1, Math.max(0, t / each - flight.picture)),
    luiz: rough || (part === 'lookback' && t < LUIZ_SLEEPS_AT - EPSILON) ? 'ill' : part === 'lookback' || t < LANDING_WAKE_AT - EPSILON ? 'asleep' : 'cured',
    landed: part === 'landing' && t >= LANDING_TOUCH_AT - EPSILON,
  };
}
