import { SHELTER, STRING_POLES } from '@lodgy/shared';
import * as THREE from 'three';
import { box, cylinder, hash, rope, turned, type Part } from './campGeometry';

// What hangs over the terrace and shades it: the adobe shelter's roof, the straw parasols, and the strings of lights with their woven shades.

const WOOD = 0x8a6542;
const STRAW = 0xc9a86a;
const POLE_TOP = 4.4;

// The shelter's flat roof of poles and reeds, and a rail between its posts and wall.
export function shelterRoof(): Part[] {
  const { x, z, halfX, halfZ, height } = SHELTER;
  const out: Part[] = [];
  for (const dz of [-halfZ + 0.1, 0, halfZ - 0.1]) out.push(box(WOOD, 2 * halfX + 0.7, 0.1, 0.12, x - 0.2, height - 0.05, z + dz));
  for (let i = 0; i < 26; i++) {
    const rz = z - halfZ - 0.15 + (i * (2 * halfZ + 0.3)) / 25;
    out.push(box([STRAW, 0xb8955a, 0xd6b87c][i % 3]!, 2 * halfX + 0.5 + 0.25 * hash(i, 4), 0.07, 0.2, x - 0.2, height + 0.05 + 0.02 * hash(i, 5), rz));
  }
  return out;
}

export function parasol(x: number, z: number): Part[] {
  return [
    { geometry: new THREE.ConeGeometry(1.35, 0.55, 14, 1, true).translate(x, 2.3, z), colour: STRAW },
    { geometry: new THREE.ConeGeometry(1.37, 0.16, 14, 1, true).translate(x, 2.01, z).scale(1, 1, 1), colour: 0x8f7442 },
    cylinder(WOOD, 0.05, 0.05, 0.35, x, 2.4, z),
  ];
}

export interface Strings {
  solid: Part[];
  glow: Part[];
  // Where the bulbs under the basket shades hang.
  shades: THREE.Vector3[];
}

// Poles wrapped in pink and red cloth, and cords of bulbs sagging between them with a woven basket shade here and there.
export function stringLights(): Strings {
  const solid: Part[] = [];
  const glow: Part[] = [];
  const shades: THREE.Vector3[] = [];
  for (const [x, z] of STRING_POLES) {
    solid.push(cylinder(WOOD, 0.07, 0.1, POLE_TOP, x, 0, z), box(WOOD, 0.6, 0.06, 0.1, x, POLE_TOP - 0.05, z));
    for (let k = 0; k < 9; k++) solid.push(cylinder([0xd2457a, 0xb52f3a, 0xe0708f][k % 3]!, 0.115, 0.13, 0.3, x, 1.5 + k * 0.29, z, 7));
    // The loose end of the cloth.
    solid.push(box(0xd2457a, 0.14, 1.5, 0.02, x + 0.16, 1.4, z));
  }
  const top = STRING_POLES.map(([x, z]) => new THREE.Vector3(x, POLE_TOP, z));
  const [nw, ne, sw, se] = top as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  [[nw, ne], [sw, se], [nw, sw], [ne, se], [nw, se], [ne, sw]].forEach(([a, b], run) => {
    const length = a!.distanceTo(b!);
    const count = Math.round(length / 0.75);
    const at = (t: number) => a!.clone().lerp(b!, t).add(new THREE.Vector3(0, -(0.5 + run * 0.07) * Math.sin(Math.PI * t), 0));
    for (let i = 0; i < 14; i++) solid.push(rope(0x3a4634, at(i / 14), at((i + 1) / 14), 0.012));
    for (let i = 1; i < count; i++) {
      const p = at(i / count);
      if (i % 5 === 2) {
        // A basket shade: wide or tall by turns.
        const tall = (i + run) % 2 === 0;
        const shade = turned(0xb8945c, tall ? [[0.17, 0], [0.19, 0.06], [0.09, 0.3], [0.02, 0.36]] : [[0.12, 0], [0.23, 0.1], [0.2, 0.2], [0.03, 0.28]], 9);
        shade.geometry.translate(p.x, p.y - 0.42, p.z);
        solid.push(shade, rope(0x3a4634, p, new THREE.Vector3(p.x, p.y - 0.1, p.z), 0.01));
        shades.push(new THREE.Vector3(p.x, p.y - 0.43, p.z));
        glow.push({ geometry: new THREE.IcosahedronGeometry(0.07, 1).translate(p.x, p.y - 0.43, p.z), colour: 0xffc766 });
      } else {
        glow.push({ geometry: new THREE.IcosahedronGeometry(0.042, 0).translate(p.x, p.y - 0.07, p.z), colour: 0xffe0a0 });
      }
    }
  });
  return { solid, glow, shades };
}

