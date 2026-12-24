import {
  BLOCKAGE_SECONDS,
  CALM_REACH,
  CALM_SECONDS,
  JAM_RIAD,
  QUARTER_BLOCKS,
  QUARTER_BOUNDS,
  QUARTER_LANDMARKS,
  QUARTER_PARK,
  QUARTER_ROADS,
  QUARTER_ROUNDABOUTS,
  type BlockageKind,
  type CharacterId,
  type CourseJam,
  type JamView,
  type TrafficSnapshot,
  type Vec3,
} from '@lodgy/shared';
import { bearingTo } from '../hud/compass';
import type { HudModel } from '../hud/hudModel';
import { mapModel, type TouristMapModel } from './touristMap';

// Wednesday's way to the riad: what one friend's screen says about it.

export interface JamModelInput {
  jam: JamView;
  place: Pick<CourseJam, 'blockages'>;
  me: { id: CharacterId; pos: Vec3; seat: string | null; downed: number | null } | null;
  present: number;
}

export interface JamModel {
  time: { text: string; urgent: boolean };
  line: string | null;
  // The part of the drivers' time that has passed at the next blockage, null before it is reached.
  drivers: number | null;
  // Beside a man to be calmed: which one, and the seconds done of those wanted.
  calm: { who: 0 | 1; done: number; of: number } | null;
  atDoor: string | null;
  ending: boolean;
}

const URGENT_SECONDS = 30;

export function timeLine(jam: JamView): { text: string; urgent: boolean } {
  if (jam.late) return { text: 'Late, but they are waiting', urgent: true };
  const text = `Appointment in ${Math.floor(jam.left / 60)}:${String(jam.left % 60).padStart(2, '0')}`;
  return { text, urgent: jam.left < URGENT_SECONDS };
}

const NAMES: Record<BlockageKind, string> = { scooter: 'the scooter', cart: 'the fruit cart', argument: 'the argument' };
const DOOR_LINE = 'Go to the riad’s door';

function nextThing({ jam, place, me, present }: JamModelInput): string | null {
  if (jam.ending || !me || me.downed !== null) return null;
  const driver = me.seat === 'driver';
  if (jam.stopped) {
    if (me.seat !== null) return 'Out of the car, the riad is on the right';
    return jam.atDoor.includes(me.id) ? 'Wait at the door for the others' : DOOR_LINE;
  }
  const next = jam.open.indexOf(false);
  const blockage = place.blockages[next];
  if (!blockage) return driver ? 'Stop in the marked place at the riad' : me.seat === null ? DOOR_LINE : 'On to the riad';
  const reached = jam.reached[next] !== null;
  const clear = blockage.kind === 'argument' ? 'Clear the way: calm the two drivers' : `Clear the way: ${NAMES[blockage.kind]}`;
  if (!driver) return clear;
  if (!reached) return 'Squeeze past the queue';
  return present === 1 ? `Get out and clear the way: ${NAMES[blockage.kind]}` : `Wait while they clear ${NAMES[blockage.kind]}`;
}

function calming({ jam, place, me }: JamModelInput): JamModel['calm'] {
  if (jam.ending || !me || me.seat !== null || me.downed !== null) return null;
  const index = place.blockages.findIndex((blockage) => blockage.men);
  const men = place.blockages[index]?.men;
  if (!men || jam.open[index]) return null;
  const away = (who: 0 | 1) => Math.hypot(me.pos.x - men[who].x, me.pos.z - men[who].z);
  const who = ([0, 1] as const).filter((n) => jam.calm[n] < CALM_SECONDS && away(n) <= CALM_REACH).sort((a, b) => away(a) - away(b))[0];
  return who === undefined ? null : { who, done: jam.calm[who], of: CALM_SECONDS };
}

export function jamModel(input: JamModelInput): JamModel {
  const { jam, present } = input;
  const since = jam.ending || jam.stopped ? null : (jam.reached[jam.open.indexOf(false)] ?? null);
  return {
    time: timeLine(jam),
    line: nextThing(input),
    drivers: since === null ? null : since / BLOCKAGE_SECONDS,
    calm: calming(input),
    atDoor: jam.stopped && !jam.ending ? `At the door: ${jam.atDoor.length} of ${present}` : null,
    ending: jam.ending,
  };
}

// As the server counts them.
export const connectedCount = (players: readonly { connected: boolean }[]): number => players.filter((player) => player.connected).length;

export const vibeLine = (vibing: readonly CharacterId[] | undefined, present: number): string | null =>
  vibing && vibing.length > 0 ? `${vibing.length} of ${present} ${vibing.length === 1 ? 'is' : 'are'} vibecoding` : null;

// The radar and compass on the way: friends and traffic, and the riad for everyone; no checkpoint.
export function jamHud<T extends Pick<HudModel, 'goal' | 'mapEntities'>>(model: T, opts: { marker: Vec3; from: Vec3 | null; traffic: readonly TrafficSnapshot[] }): T {
  const { marker, from, traffic } = opts;
  const mapEntities: HudModel['mapEntities'] = model.mapEntities.filter((entity) => entity.kind !== 'checkpoint');
  for (const vehicle of traffic) mapEntities.push({ id: `traffic-${vehicle.id}`, kind: 'traffic', x: vehicle.x, z: vehicle.z });
  mapEntities.push({ id: 'riad', kind: 'restaurant', x: marker.x, z: marker.z });
  const goal = from ? { bearing: bearingTo(from, marker), distance: Math.hypot(marker.x - from.x, marker.z - from.z) } : null;
  return { ...model, goal, mapEntities };
}

// The tourist map with the riad where Tuesday's map has the restaurant.
export function riadMap(): TouristMapModel {
  const blocks = [...QUARTER_BLOCKS.map((block) => (block.kind === 'restaurant' ? { ...block, kind: 'wall' } : block)), { ...JAM_RIAD, kind: 'restaurant' }];
  return mapModel({ roads: QUARTER_ROADS, blocks, park: QUARTER_PARK, bounds: QUARTER_BOUNDS, landmarks: QUARTER_LANDMARKS, rounds: QUARTER_ROUNDABOUTS }, 'Riad Aïe Aïe');
}
