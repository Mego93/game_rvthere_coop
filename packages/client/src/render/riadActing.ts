import { SONG_BEAT_SECONDS, type Lane, type SongMove } from '@lodgy/shared';
import * as THREE from 'three';

// What the masseurs' hands do, as numbers: where each is over a friend's back, against the beat.

// Knead, chop, press, stretch: the colour of each move, for the mark on the back and for its lane on screen.
export const LANE_COLOURS = [0xffb02e, 0xff4d6d, 0x35c8ff, 0x6ee05a] as const;

// s before its beat that a move is got ready, and s after it that it is still seen.
const LEAD = 0.36;
const TAIL = 0.24;

// The masseur stands on the side of a table away from the middle of the room's long axis, so that his friend's camera looks past him to the others.
export const masseurSide = (tableX: number): -1 | 1 => (tableX < 0 ? 1 : -1);

// Where a friend's cry is shown: above his pillow, where his own camera sees it over the lanes.
export const cryAt = (table: { x: number; y: number; z: number }): THREE.Vector3 => new THREE.Vector3(table.x + masseurSide(table.x) * 0.1, table.y + 1.13, table.z - 0.45);

export interface Stroke {
  // The left hand's move and the right hand's; the same for a single move.
  lanes: readonly [Lane, Lane];
  // s since the beat; below 0 before it.
  u: number;
}

export function strokeAt(song: readonly SongMove[], songTime: number | null): Stroke | null {
  if (songTime === null) return null;
  let best: number | null = null;
  for (const move of song) {
    const u = songTime - move.beat * SONG_BEAT_SECONDS;
    if (u < -LEAD || u > TAIL) continue;
    // A move to come takes the hands from one gone by as soon as it is as near.
    if (best === null || Math.abs(u) <= Math.abs(best)) best = u;
  }
  if (best === null) return null;
  const beat = Math.round((songTime - best) / SONG_BEAT_SECONDS);
  const lanes = song.filter((move) => move.beat === beat).map((move) => move.lane).sort();
  return { lanes: [lanes[0]!, lanes[lanes.length - 1]!], u: Math.abs(best) < 1e-9 ? 0 : best };
}

const ramp = (u: number, from: number, to: number) => THREE.MathUtils.smoothstep(u, from, to);
// Keyed heights: [s from the beat, value].
function keyed(u: number, keys: readonly (readonly [number, number])[]): number {
  if (u <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [to, value] = keys[i]!;
    const [from, before] = keys[i - 1]!;
    if (u <= to) return before + (value - before) * ramp(u, from, to);
  }
  return keys[keys.length - 1]![1];
}

// Where a hand is: y above the back, z along the body from the middle of the upper back (the head is at -z), x across, toward the far side.
// `side` is -1 for the hand toward the head, 1 for the one toward the feet.
export function handAt(lane: Lane, u: number, side: -1 | 1): THREE.Vector3 {
  switch (lane) {
    // Knead: the hands roll round each other, fingers digging in on the beat.
    case 0: {
      const turn = keyed(u, [[-LEAD, -Math.PI * 1.5], [0, 0], [TAIL, Math.PI]]);
      return new THREE.Vector3(Math.sin(turn) * 0.1 * side, 0.02 + (1 - Math.cos(turn)) * 0.09, side * (0.17 + 0.07 * Math.sin(turn)));
    }
    // Chop: up past the masseur's shoulder, then down on its edge.
    case 1:
      return new THREE.Vector3(keyed(u, [[-LEAD, 0], [-0.16, -0.14], [0, 0]]), keyed(u, [[-LEAD, 0.14], [-0.17, 0.42], [-0.1, 0.4], [0, 0], [0.08, 0.2], [TAIL, 0.14]]), side * keyed(u, [[-LEAD, 0.2], [-0.16, 0.24], [0, 0.14]]));
    // Press: both hands together, high, then the whole weight down and held.
    case 2:
      return new THREE.Vector3(side * 0.02, keyed(u, [[-LEAD, 0.26], [-0.16, 0.34], [0, 0], [0.08, -0.05], [0.18, -0.05], [TAIL, 0.02]]), side * 0.055);
    // Stretch: down together, then drawn apart to the neck and the hips.
    default:
      return new THREE.Vector3(0, keyed(u, [[-LEAD, 0.2], [-0.15, 0.03], [0, 0], [TAIL, 0.01]]), side * keyed(u, [[-LEAD, 0.07], [-0.15, 0.06], [0, 0.17], [0.2, 0.46], [TAIL, 0.46]]));
  }
}

// The elbow of an arm from `shoulder` to `hand`, bent toward `pole`.
export function elbowAt(shoulder: THREE.Vector3, hand: THREE.Vector3, upper: number, lower: number, pole: THREE.Vector3): THREE.Vector3 {
  const way = hand.clone().sub(shoulder);
  const reach = way.length();
  way.normalize();
  if (reach >= upper + lower) return shoulder.clone().addScaledVector(way, upper);
  const long = Math.max(reach, Math.abs(upper - lower) + 1e-4);
  const along = (upper * upper - lower * lower + long * long) / (2 * long);
  const out = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
  return shoulder.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, upper * upper - along * along)));
}
