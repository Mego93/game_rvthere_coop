import * as THREE from 'three';
import { box, cylinder, lump, rope, sheet, type Part } from './campGeometry';
import { CAMP, DOOR_POSTS, TENT_POLES } from './campLayout';

// The great tent: sagging goat-hair cloth on poles over the course's four walls, with a patterned lining, ropes to pegs and the door's flaps tied back.

const { x0, x1, z0, z1 } = CAMP.tent;
export const OVERHANG = 0.75;
const EAVE = CAMP.wall + 0.04;
// The cloth folds in and out by this much: within the walls' own thickness.
const FOLD = 0.08;
const HAIR = [0x6a4a37, 0x4f372b, 0x6a4a37, 0x9c5f3a, 0x6a4a37, 0xd4b47c, 0x6a4a37];
const hairAt = (s: number) => HAIR[((Math.floor(s / 0.45) % HAIR.length) + HAIR.length) % HAIR.length]!;
const WOOD = 0x8a5a32;
const ROPE = 0xd8c49a;

// The roof's height: pitched up on the two great poles, sagging between them and towards the eaves, and drooping beyond the walls.
export function roofY(x: number, z: number): number {
  const out = Math.max(x0 - x, x - x1, z0 - z, z - z1, 0);
  const cx = Math.min(x1, Math.max(x0, x));
  const cz = Math.min(z1, Math.max(z0, z));
  const inward = Math.min(cx - x0, x1 - cx, cz - z0, z1 - cz);
  let lift = 0;
  for (const pole of TENT_POLES) lift = Math.max(lift, (pole.height - EAVE) * Math.max(0, 1 - Math.hypot((cx - pole.x) / 4.6, (cz - pole.z) / 5.2)) ** 1.2);
  // The ridge rope between the poles holds the cloth up, a little slack in the middle.
  const span = TENT_POLES[TENT_POLES.length - 1]!.x;
  if (Math.abs(cx) <= span) {
    const ridge = (TENT_POLES[0]!.height - EAVE - 0.45 * (1 - (cx / span) ** 2)) * Math.max(0, 1 - Math.abs(cz - TENT_POLES[0]!.z) / 5) ** 1.15;
    lift = Math.max(lift, ridge);
  }
  const scallop = 0.12 * Math.abs(Math.sin((cx + cz) * 1.25)) * Math.max(0, 1 - inward / 1.5);
  // Over the door the eave is held up as a porch.
  const porch = Math.abs(x) < 2.6 && z > z1 ? 0.35 * out : 0;
  return EAVE + lift - (inward > 0.05 ? scallop : 0) - 0.55 * out + porch;
}

export interface TentParts {
  // The outside cloth, the lining seen from within, and the wood, rope and trim.
  cloth: Part[];
  lining: Part[];
  solid: Part[];
}

interface Run {
  from: [number, number];
  to: [number, number];
  // Into the tent.
  inward: [number, number];
}

const RUNS: readonly Run[] = [
  { from: [x0, z0], to: [x1, z0], inward: [0, 1] },
  { from: [x1, z0], to: [x1, z1], inward: [-1, 0] },
  { from: [x1, z1], to: [CAMP.door.x1, z1], inward: [0, -1] },
  { from: [CAMP.door.x0, z1], to: [x0, z1], inward: [0, -1] },
  { from: [x0, z1], to: [x0, z0], inward: [1, 0] },
];

export function tent(): TentParts {
  const cloth: Part[] = [];
  const lining: Part[] = [];
  const solid: Part[] = [];
  const wx = x1 - x0 + 2 * OVERHANG;
  const wz = z1 - z0 + 2 * OVERHANG;
  const roofAt = (lift: number) => (u: number, v: number) => {
    const x = x0 - OVERHANG + u * wx;
    const z = z0 - OVERHANG + v * wz;
    return { p: new THREE.Vector3(x, roofY(x, z) + lift, z), colour: hairAt(z + 0.2), uv: [x / 2.4, z / 2.4] as [number, number] };
  };
  // Seen from above on the outside and from below in the lining.
  cloth.push(...sheet(40, 28, roofAt(0.03), true));
  lining.push(...sheet(40, 28, roofAt(-0.01)));

  for (const run of RUNS) {
    const length = Math.hypot(run.to[0] - run.from[0], run.to[1] - run.from[1]);
    const wall = (depth: number) => (u: number, v: number) => {
      const x = run.from[0] + (run.to[0] - run.from[0]) * u;
      const z = run.from[1] + (run.to[1] - run.from[1]) * u;
      const fold = FOLD * Math.sin(u * length * 3.4) * (1 - 0.6 * v) + depth;
      const y = v * (roofY(x, z) - 0.01);
      return { p: new THREE.Vector3(x + run.inward[0] * fold, y, z + run.inward[1] * fold), colour: hairAt(y * 1.1), uv: [(u * length) / 2.4, y / 2.4] as [number, number] };
    };
    const cols = Math.ceil(length / 0.35);
    cloth.push(...sheet(cols, 6, wall(-0.02), true));
    lining.push(...sheet(cols, 6, wall(0.03)));
    // The hem of the eave, a red braid.
    const flaps = Math.ceil(length / 0.7);
    for (let i = 0; i < flaps; i++) {
      const u = (i + 0.5) / flaps;
      const x = run.from[0] + (run.to[0] - run.from[0]) * u - run.inward[0] * OVERHANG;
      const z = run.from[1] + (run.to[1] - run.from[1]) * u - run.inward[1] * OVERHANG;
      solid.push(box(i % 2 ? 0xa33b2b : 0xd9a441, 0.16, 0.22, 0.04, x, roofY(x, z) - 0.2, z));
    }
  }
  for (const pole of TENT_POLES) {
    solid.push(cylinder(WOOD, 0.07, 0.1, pole.height + 0.25, pole.x, 0, pole.z));
    solid.push(lump(0xd9a441, 0.12, 0.14, 0.12, pole.x, pole.height + 0.32, pole.z));
  }
  for (const x of DOOR_POSTS) {
    solid.push(cylinder(WOOD, 0.06, 0.07, roofY(x, z1) + 0.05, x, 0, z1 + 0.04));
    // The door's flap, rolled and tied back against its post.
    const side = Math.sign(x);
    cloth.push(cylinder(0x8d4430, 0.08, 0.15, 2.5, x + side * 0.22, 0.1, z1 + 0.1, 7), cylinder(0x3f2b22, 0.12, 0.12, 0.12, x + side * 0.22, 1.25, z1 + 0.1, 7));
  }
  // Ropes from the eaves to pegs.
  const pegs: [number, number, number, number][] = [];
  for (const x of [x0, -4, 4, x1]) pegs.push([x, z0 - OVERHANG, x, z0 - OVERHANG - 1.1]);
  for (const x of [x0, -5, 5, x1]) pegs.push([x, z1 + OVERHANG, x, z1 + OVERHANG + 1.2]);
  for (const z of [z0 + 2.5, z1 - 2.5]) pegs.push([x0 - OVERHANG, z, x0 - OVERHANG - 1.2, z], [x1 + OVERHANG, z, x1 + OVERHANG + 1.2, z]);
  for (const [ex, ez, px, pz] of pegs) {
    solid.push(rope(ROPE, new THREE.Vector3(ex, roofY(ex, ez), ez), new THREE.Vector3(px, 0.1, pz)), cylinder(WOOD, 0.03, 0.05, 0.22, px, 0, pz, 5));
  }
  return { cloth, lining, solid };
}
