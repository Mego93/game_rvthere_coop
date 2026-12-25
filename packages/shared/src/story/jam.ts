import type { CharacterId } from '../characters';
import type { CourseJam } from '../course';
import { rotate, vec3, type Quat, type Vec3 } from '../math';
import { VEHICLES } from '../vehicles';
import {
  APPOINTMENT_SECONDS,
  APPOINTMENT_SMALL_GROUP,
  APPOINTMENT_SMALL_SECONDS,
  BLOCKAGE_REACH,
  BLOCKAGE_SECONDS,
  CALM_REACH,
  CALM_SECONDS,
  COMPLAINT_REACH,
  RIAD_STOP_SECONDS,
  RIAD_STOP_SPEED,
} from './constants';
import { atDoor } from './drive';

export type JamPlace = Pick<CourseJam, 'door' | 'stop' | 'blockages'>;

export interface JamFriend {
  id: CharacterId;
  pos: Vec3;
  seat: string | null;
  downed: number | null;
  using: boolean;
}

export interface JamInput {
  place: JamPlace;
  car: { pos: Vec3; rot: Quat; speed: number };
  friends: JamFriend[];
  // Per blockage: the way through has room; ignored for the argument.
  clear: boolean[];
  // Whether anyone may move yet.
  moving: boolean;
  // Luiz complained since the last step.
  complained: boolean;
}

export type JamEffect =
  | { kind: 'open'; index: number; by: 'friends' | 'drivers' }
  | { kind: 'calmed'; who: 0 | 1 }
  | { kind: 'agree' }
  | { kind: 'arrived'; late: boolean };

export interface JamView {
  // s to the appointment, 0 once late.
  left: number;
  late: boolean;
  open: boolean[];
  // s since each blockage was reached, null before; the drivers clear it at BLOCKAGE_SECONDS.
  reached: (number | null)[];
  // s of calming done on each man.
  calm: [number, number];
  atDoor: CharacterId[];
  stopped: boolean;
  ending: boolean;
}

interface Man {
  by: CharacterId | null;
  held: number;
}

export interface Jam {
  // null until the group can first move, when the number present fixes it.
  duration: number | null;
  present: number;
  elapsed: number;
  reached: (number | null)[];
  open: boolean[];
  men: [Man, Man];
  still: number;
  arrived: boolean;
  atDoor: CharacterId[];
}

const BLOCKAGES = 3;
const EPSILON = 1e-6;
const durationFor = (present: number) => (present <= APPOINTMENT_SMALL_GROUP ? APPOINTMENT_SMALL_SECONDS : APPOINTMENT_SECONDS);

export const newJam = (present: number): Jam => ({
  duration: null,
  present,
  elapsed: 0,
  reached: Array.from({ length: BLOCKAGES }, () => null),
  open: Array.from({ length: BLOCKAGES }, () => false),
  men: [{ by: null, held: 0 }, { by: null, held: 0 }],
  still: 0,
  arrived: false,
  atDoor: [],
});

const late = (jam: Jam) => jam.duration !== null && jam.elapsed >= jam.duration - EPSILON;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
const calmed = (man: Man) => man.held >= CALM_SECONDS - EPSILON;

// Each friend holding use calms the nearest man still angry, one man at a time.
function stepMen(men: [Man, Man], at: [Vec3, Vec3], friends: readonly JamFriend[], dt: number): JamEffect[] {
  const effects: JamEffect[] = [];
  const aimed = friends.flatMap((friend) => {
    if (!friend.using || friend.seat !== null || friend.downed !== null) return [];
    const near = ([0, 1] as const).filter((who) => !calmed(men[who]) && flat(friend.pos, at[who]) <= CALM_REACH).sort((a, b) => flat(friend.pos, at[a]) - flat(friend.pos, at[b]));
    return near.length > 0 ? [{ id: friend.id, who: near[0]! }] : [];
  });
  for (const who of [0, 1] as const) {
    const man = men[who];
    if (calmed(man)) continue;
    const here = aimed.filter((entry) => entry.who === who);
    const by = (here.find((entry) => entry.id === man.by) ?? here[0])?.id ?? null;
    if (by !== man.by) man.held = 0;
    man.by = by;
    if (by === null) continue;
    man.held += dt;
    if (calmed(man)) effects.push({ kind: 'calmed', who });
  }
  return effects;
}

export function stepJam(jam: Jam, input: JamInput, dt: number): JamEffect[] {
  if (jam.arrived || !input.moving) return [];
  const effects: JamEffect[] = [];
  const { place, car, friends } = input;
  jam.duration ??= durationFor(friends.length);
  jam.elapsed += dt;

  const nose = rotate(car.rot, vec3(0, 0, -VEHICLES.lodgy.halfExtents.z));
  const front = vec3(car.pos.x + nose.x, car.pos.y, car.pos.z + nose.z);
  place.blockages.forEach((blockage, index) => {
    if (jam.open[index]) return;
    const since = jam.reached[index] ?? null;
    if (since !== null) jam.reached[index] = since + dt;
    else if (flat(front, blockage.pos) <= BLOCKAGE_REACH) jam.reached[index] = 0;
    let done = input.clear[index] === true;
    if (blockage.men) {
      const luiz = friends.find((friend) => friend.id === 'luiz' && friend.downed === null);
      if (input.complained && luiz && !jam.men.every(calmed) && blockage.men.some((man) => flat(luiz.pos, man) <= COMPLAINT_REACH)) {
        for (const man of jam.men) man.held = CALM_SECONDS;
        effects.push({ kind: 'agree' });
      } else effects.push(...stepMen(jam.men, blockage.men, friends, dt));
      done = jam.men.every(calmed);
    }
    const by = done ? 'friends' : (jam.reached[index] ?? 0) >= BLOCKAGE_SECONDS - EPSILON ? 'drivers' : null;
    if (by === null) return;
    jam.open[index] = true;
    effects.push({ kind: 'open', index, by });
  });

  const { stop } = place;
  const inside = Math.abs(car.pos.x - stop.center.x) <= stop.halfExtents.x && Math.abs(car.pos.z - stop.center.z) <= stop.halfExtents.z;
  jam.still = inside && car.speed < RIAD_STOP_SPEED ? jam.still + dt : 0;
  jam.atDoor = atDoor(place.door, friends);
  if (jam.still >= RIAD_STOP_SECONDS - EPSILON && friends.length > 0 && jam.atDoor.length === friends.length) {
    jam.arrived = true;
    effects.push({ kind: 'arrived', late: late(jam) });
  }
  return effects;
}

export const jamView = (jam: Jam): JamView => ({
  left: Math.max(0, Math.ceil((jam.duration ?? durationFor(jam.present)) - jam.elapsed - EPSILON)),
  late: late(jam),
  open: [...jam.open],
  reached: jam.reached.map((since) => (since === null ? null : Math.min(BLOCKAGE_SECONDS, Math.floor(since + EPSILON)))),
  calm: [Math.floor(jam.men[0].held + EPSILON), Math.floor(jam.men[1].held + EPSILON)],
  atDoor: [...jam.atDoor],
  stopped: jam.still >= RIAD_STOP_SECONDS - EPSILON,
  ending: jam.arrived,
});
