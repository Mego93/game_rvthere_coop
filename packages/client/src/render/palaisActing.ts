import { CHARACTER_IDS, DANCE_LEAD, PALAIS_DANCES, PALAIS_LUIZ, PALAIS_PEOPLE, PALAIS_SEATS, dinnerSeat, type CharacterId, type DinnerPart, type DinnerView } from '@lodgy/shared';
import type { PalaisAct } from './palaisPeople';

// Where a friend who is here stands or sits.
export interface ActFriend {
  id: CharacterId;
  x: number;
  z: number;
}

const ACTS: Readonly<Record<DinnerPart, PalaisAct>> = {
  arrival: 'evening', meal: 'evening', dances1: 'dances', fire: 'fire', photo: 'photo', dances2: 'dances', candles: 'candles', waiter: 'waiter', finale: 'finale', board: 'evening',
};
export const actOfPart = (part: DinnerPart): PalaisAct => ACTS[part];
// The share of the room's lamps that stays on.
export const lightOfPart = (part: DinnerPart): number => (part === 'finale' ? 0.5 : part.startsWith('dances') ? 1.25 : 1);
// A soft light everywhere, so that a face far from any lamp still reads.
export const fillOfPart = (part: DinnerPart | undefined): number => (part === 'finale' ? 0.04 : part?.startsWith('dances') ? 0.26 : 0.14);
export const cakeShown = (part: DinnerPart): boolean => part === 'finale';

export interface DancerGoal {
  kind: 'home' | 'invite' | 'dance';
  x: number;
  z: number;
  yaw: number;
}

const HOME = PALAIS_PEOPLE.filter((p) => p.role === 'dancer').map((p) => p.at);

// How far behind a chair she stands to ask.
const ASK_BEHIND = 0.75;

// What one of the dancers is about while a wave runs: the first two serve the two invited.
export function dancerGoal(nth: number, view: DinnerView | null, friends: readonly ActFriend[]): DancerGoal {
  const home = HOME[nth]!;
  const wave = view?.wave;
  const id = wave?.invited[nth];
  if (!wave || !id) return { kind: 'home', x: home.x, z: home.z, yaw: home.yaw };
  if (wave.accepted.includes(id)) {
    // The accepted take the spots nearest to where each stands, never the same one.
    const taken = new Set<number>();
    for (const other of wave.invited.filter((entry) => wave.accepted.includes(entry))) {
      const at = friends.find((f) => f.id === other);
      const free = PALAIS_DANCES.map((spot, i) => ({ i, far: at ? Math.hypot(spot.friend.x - at.x, spot.friend.z - at.z) : Math.abs(i - wave.invited.indexOf(other)) })).filter((s) => !taken.has(s.i));
      const best = free.sort((a, b) => a.far - b.far)[0]!.i;
      taken.add(best);
      if (other === id) {
        const { x, z, yaw } = PALAIS_DANCES[best]!.dancer;
        return { kind: 'dance', x, z, yaw };
      }
    }
  }
  // The answer is open until the music's lead; after that no answer is a polite no.
  if (wave.beatStartIn <= DANCE_LEAD) return { kind: 'home', x: home.x, z: home.z, yaw: home.yaw };
  const { seat } = PALAIS_SEATS.find((s) => s.id === dinnerSeat(id))!;
  const [fx, fz] = [-Math.sin(seat.yaw), -Math.cos(seat.yaw)];
  // Behind the chair and a little to one side, facing the friend.
  const [x, z] = [seat.x - fx * ASK_BEHIND + fz * 0.3, seat.z - fz * ASK_BEHIND - fx * 0.3];
  return { kind: 'invite', x, z, yaw: Math.atan2(x - seat.x, z - seat.z) };
}

// South of this lie the table and its chairs.
const TABLE_NORTH = 1.6;
const CLEAR_X = 3.7;
const CLEAR_Z = 5;
// The way from one spot to another round the table, the goal included.
export function way(from: { x: number; z: number }, to: { x: number; z: number }): [number, number][] {
  const out: [number, number][] = [];
  const behind = (p: { x: number; z: number }) => p.z > TABLE_NORTH + 0.6;
  if (behind(from) || behind(to)) {
    const far = behind(to) ? to : from;
    const side = far.x >= 0 ? 1 : -1;
    const round: [number, number][] = [[side * CLEAR_X, TABLE_NORTH - 0.3]];
    // Along the back of the table only for who is behind it, not beside it.
    if (Math.abs(far.x) < 2.9) round.push([side * CLEAR_X, CLEAR_Z], [far.x, CLEAR_Z]);
    if (behind(from) && behind(to)) {
      const other = from.x >= 0 ? 1 : -1;
      if (other === side && Math.abs(from.x) < 2.9 && Math.abs(to.x) < 2.9) out.push([from.x, CLEAR_Z], [to.x, CLEAR_Z]);
      else {
        if (Math.abs(from.x) < 2.9) out.push([from.x, CLEAR_Z]);
        out.push([other * CLEAR_X, CLEAR_Z]);
        if (other !== side) out.push([other * CLEAR_X, TABLE_NORTH - 0.3], [side * CLEAR_X, TABLE_NORTH - 0.3]);
        if (Math.abs(to.x) < 2.9) out.push([side * CLEAR_X, CLEAR_Z], [to.x, CLEAR_Z]);
      }
    } else out.push(...(behind(to) ? round : round.reverse()));
  }
  out.push([to.x, to.z]);
  return out;
}

// What stands before each friend once dinner is served.
export function foodAt(part: DinnerPart, friends: readonly ActFriend[], luizGuest: boolean): { seat: string; kind: 'tajine' | 'pizza' }[] {
  if (part === 'arrival') return [];
  const out = CHARACTER_IDS.filter((id) => friends.some((f) => f.id === id)).map((id) => ({ seat: dinnerSeat(id), kind: id === 'nandan' ? ('pizza' as const) : ('tajine' as const) }));
  if (luizGuest) out.push({ seat: PALAIS_LUIZ.seat, kind: 'tajine' });
  return out;
}
