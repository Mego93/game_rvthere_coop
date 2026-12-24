import * as THREE from 'three';
import { SoukKit } from './soukKit';
import type { SoukModel } from './soukModels';

export type PropName = SoukModel | 'atm' | 'laptop' | 'moped' | 'palm';

// A model to stand somewhere; soukScene clones and merges them.
export interface Prop {
  model: PropName;
  matrix: THREE.Matrix4;
  tint?: number;
}

export interface Put {
  scale?: number;
  tint?: number;
  // Turns about x and z, before the turn about y.
  tip?: number;
  roll?: number;
}

export interface Souk {
  kit: SoukKit;
  props: Prop[];
  // Where the lit lanterns glow.
  halos: THREE.Vector3[];
  put(model: PropName, x: number, y: number, z: number, yaw?: number, options?: Put): void;
}

export function createSouk(kit: SoukKit): Souk {
  const props: Prop[] = [];
  return {
    kit,
    props,
    halos: [],
    put(model, x, y, z, yaw = 0, { scale = 1, tint, tip = 0, roll = 0 } = {}) {
      const matrix = kit.matrixAt(x, y, z, new THREE.Euler(tip, yaw, roll, 'YXZ')).scale(new THREE.Vector3(scale, scale, scale));
      props.push({ model, matrix, tint });
    },
  };
}

export const SPICES = [0xc8641c, 0xe0a818, 0x9e2f1c, 0x6f7a2c, 0x7a4a22, 0xd88a10, 0xb0372a, 0x3f5a8c, 0xe6c35a, 0x5a3a1a] as const;
export const DYES = [0x8f2a20, 0x22558c, 0x1f7a70, 0xc98a2c, 0xb8506a, 0x5a3a7a, 0x3f7a3a, 0xe8dcc0, 0x2a2f45, 0xd2622a] as const;
export const LEATHER = [0xffffff, 0xf0b890, 0xc97a5a, 0xffd9a0, 0x9a8a7a, 0xe05a4a, 0x6a8ab0, 0x7a9a60] as const;
export const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!;

const BRASS = 0xd8a950;
const PIERCED_TINTS = [0xffd9a0, 0xffc070, 0xff9a50, 0xffe9c0, 0x7fd0c0, 0xff7a70, 0x90b8ff, 0xffd9a0, 0xffc070] as const;
// Four lantern bodies as [radius, height] from the bottom, of a lantern 1 m tall.
const BODIES: readonly (readonly [number, number])[][] = [
  [[0.02, 0.06], [0.16, 0.16], [0.33, 0.38], [0.3, 0.6], [0.14, 0.78]],
  [[0.02, 0.05], [0.24, 0.18], [0.24, 0.66], [0.1, 0.8]],
  [[0.02, 0.04], [0.14, 0.14], [0.3, 0.46], [0.14, 0.66], [0.2, 0.74], [0.08, 0.82]],
  [[0.02, 0.08], [0.22, 0.2], [0.38, 0.36], [0.22, 0.56], [0.08, 0.72]],
];

// A lit pierced lantern hanging with its top at `y` (without its chain).
export function lantern(souk: Souk, x: number, y: number, z: number, size: number, shape: number, hue: number): void {
  const { kit } = souk;
  const body = BODIES[shape % BODIES.length]!;
  const base = y - size;
  const top = body[body.length - 1]!;
  souk.halos.push(new THREE.Vector3().setFromMatrixPosition(kit.matrixAt(x, y - size * 0.6, z)));
  kit.softly(() => {
    kit.turned('pierced', PIERCED_TINTS[hue % PIERCED_TINTS.length]!, body, x, base, z, 8, size);
    kit.turned('metal', BRASS, [[top[0] + 0.05, top[1]], [top[0] * 0.5, top[1] + 0.09], [0.015, 1]], x, base, z, 8, size);
    if (!kit.lite) kit.turned('metal', BRASS, [[0.005, -0.03], [0.05, 0.02], [body[0]![0] + 0.04, body[0]![1]]], x, base, z, 6, size);
  });
}

// A cone of ground spice heaped in its dish.
export function spiceCone(souk: Souk, x: number, y: number, z: number, radius: number, hue: number): void {
  souk.kit.turned('wood', 0xb98a5a, [[0.01, 0], [radius * 0.9, 0], [radius * 1.12, 0.07], [radius, 0.075]], x, y, z, 12);
  souk.kit.turned('plain', hue, [[radius, 0.06], [radius * 0.72, radius * 0.55], [radius * 0.36, radius * 1.3], [0.012, radius * 1.85]], x, y, z, 12);
}

export function jar(souk: Souk, x: number, y: number, z: number, h: number, tint: number, name: 'plain' | 'metal' = 'plain'): void {
  souk.kit.turned(name, tint, [[0.01, 0], [0.22, 0.02], [0.34, 0.3], [0.3, 0.62], [0.13, 0.82], [0.18, 1], [0.01, 0.97]], x, y, z, 9, h);
}

// A bolt of cloth lying along local x or standing.
export function roll(souk: Souk, x: number, y: number, z: number, length: number, radius: number, tint: number, way: 'x' | 'z' | 'up' = 'x'): void {
  const turn = way === 'x' ? new THREE.Euler(0, 0, Math.PI / 2) : way === 'z' ? new THREE.Euler(Math.PI / 2, 0, 0) : undefined;
  const geometry = new THREE.CylinderGeometry(radius, radius, length, souk.kit.lite ? 7 : 11);
  souk.kit.add('fabric', geometry, tint, x, way === 'up' ? y + length / 2 : y + radius, z, turn);
  if (way === 'x') for (const end of [-1, 1]) souk.kit.cylinder('wood', 0xd9b98a, radius * 0.28, radius * 0.28, 0.03, x + end * (length / 2 + 0.01), y + radius - 0.015, z, 6, turn);
}

// A round leather cushion with its stitched seams.
export function pouffe(souk: Souk, x: number, y: number, z: number, r: number, h: number, tint: number): void {
  souk.kit.turned('fabric', tint, [[0.01, 0], [r * 0.82, 0.01], [r, h * 0.28], [r * 0.99, h * 0.7], [r * 0.8, h * 0.96], [0.01, h]], x, y, z, 14);
  souk.kit.turned('metal', 0xd9b36a, [[r * 0.3, h + 0.002], [r * 0.24, h + 0.012], [r * 0.18, h + 0.004]], x, y, z, 12);
}

// Tea on its tray: a pot and small glasses.
export function teaTray(souk: Souk, x: number, y: number, z: number, random: () => number): void {
  const { kit } = souk;
  kit.turned('metal', 0xd9d6cc, [[0.01, 0.005], [0.24, 0.005], [0.27, 0.035], [0.25, 0.04], [0.23, 0.014], [0.01, 0.016]], x, y, z, 20);
  souk.put('teapot', x - 0.06, y + 0.015, z, random() * 6.28, { scale: 0.62, tint: 0xd8dce0 });
  for (let i = 0; i < 4; i++) {
    const a = -1.1 + i * 0.75;
    const gx = x - 0.06 + Math.cos(a) * 0.19;
    const gz = z + Math.sin(a) * 0.19;
    kit.cylinder('glass', 0xbfe8d0, 0.028, 0.022, 0.085, gx, y + 0.016, gz, 8);
    kit.cylinder('plain', pick([0xb9741c, 0x8a9a2c, 0xc98a2c], random), 0.022, 0.02, 0.055, gx, y + 0.018, gz, 8);
  }
}
