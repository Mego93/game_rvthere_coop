import type { CampKind, CampSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { bent, box, cylinder, hash, lump, rope, sheet, turned, type Part } from './campGeometry';

// The camp's code-built things. A solid one is made in its own frame to fill its box; the others are drawn from the models.

const WOOD = 0x8a5a32;
const DARK_WOOD = 0x5f3d22;
const IRON = 0x33302d;
const SILVER = 0xd8d8d2;
const BRASS = 0xb8860b;

export interface CampModel {
  key: string;
  // Copies side by side along the box's width, each turned a little.
  copies?: number;
  // The drawn size and where its middle is from the box's, in the item's frame, where a thin part has its own box.
  size?: readonly [number, number, number];
  off?: readonly [number, number];
}

// Drawn by another item's model, or by the great tent.
export const CAMP_PARTS: Partial<Record<CampKind, CampKind | 'tent'>> = { 'camel-neck': 'camel', 'cart-shaft': 'handcart', 'tent-pole': 'tent' };

export const CAMP_MODELS: Partial<Record<CampKind, CampModel>> = {
  'small-tent': { key: 'decor.camp.tent', size: [3, 1.55, 3] },
  'fire-pit': { key: 'decor.camp.firePit' },
  well: { key: 'decor.street.well', size: [1.75, 2.4, 1.5], off: [0.2, 0] },
  jar: { key: 'decor.camp.jarTall' },
  'jar-vase': { key: 'decor.camp.jarVase' },
  sacks: { key: 'decor.camp.sack', copies: 3 },
  firewood: { key: 'decor.camp.firewood' },
  handcart: { key: 'decor.camp.handcart', size: [1.05, 1.05, 2.2], off: [0, -0.365] },
  camel: { key: 'decor.camel', size: [2.9, 2.34, 0.9], off: [0.475, 0] },
  'floor-lantern': { key: 'decor.camp.lantern' },
};

const log = ({ w, h, d }: CampSolid): Part[] => [
  { geometry: new THREE.CylinderGeometry(0.5, 0.5, 1, 9).rotateZ(Math.PI / 2).scale(w, h, d).translate(0, h / 2, 0), colour: WOOD },
  ...[-1, 1].map((s) => ({ geometry: new THREE.CylinderGeometry(0.36, 0.36, 0.01, 9).rotateZ(Math.PI / 2).scale(1, h, d).translate((s * w) / 2, h / 2, 0), colour: 0xd2a56b })),
];

const lanternPost = ({ w, h }: CampSolid): Part[] => [
  cylinder(IRON, w / 2, w / 2, 0.05, 0, 0, 0, 8),
  cylinder(IRON, 0.025, 0.025, h * 0.52, 0, 0.05),
  cylinder(IRON, w / 2, w * 0.34, 0.05, 0, h * 0.57),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(IRON, 0.02, h * 0.26, 0.02, x * w * 0.3, h * 0.61, z * w * 0.3))),
  cylinder(BRASS, 0.02, w / 2, h * 0.13, 0, h * 0.87, 0, 8),
];

// The lit glass of a lantern post, in its frame.
export const postGlow = ({ w, h }: CampSolid): Part => box(0xffb547, w * 0.56, h * 0.24, w * 0.56, 0, h * 0.62);

const sideTable = ({ w, h, d }: CampSolid): Part[] => [
  box(DARK_WOOD, w, 0.08, d, 0, h - 0.08),
  box(0xd9a441, w - 0.1, 0.02, d - 0.1, 0, h - 0.015),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(DARK_WOOD, 0.08, h - 0.08, 0.08, x * (w / 2 - 0.08), 0, z * (d / 2 - 0.08)))),
];

const chest = ({ w, h, d }: CampSolid): Part[] => [
  box(0x6b3f23, w, h - 0.08, d),
  box(0x7d4a2a, w, 0.08, d, 0, h - 0.08),
  ...[-0.32, 0.32].map((s) => box(BRASS, w + 0.02, h + 0.01, 0.06, 0, 0, s * d)),
];

export const CAMP_BUILDERS: Partial<Record<CampKind, (item: CampSolid) => Part[]>> = {
  'shade-post': ({ w, h }) => [cylinder(WOOD, w / 2, w / 2, h, 0, 0, 0, 8)],
  log,
  'lantern-post': lanternPost,
  'side-table': sideTable,
  'low-table': ({ w, h, d }) => [box(DARK_WOOD, w, h, d)],
  pouf: () => pouf(0x8a4b26),
  chest,
};

// The logs laid in the fire pit, leaning on each other.
export const fireLogs = (): Part[] =>
  [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI;
    return rope(DARK_WOOD, new THREE.Vector3(Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4), new THREE.Vector3(-Math.cos(a) * 0.4, 0.18, -Math.sin(a) * 0.4), 0.06);
  });

export function flames(): Part[] {
  return [0, 1, 2, 3, 4].map((i) => {
    const h = 0.35 + 0.35 * hash(i, 2);
    return { geometry: new THREE.ConeGeometry(0.1, h, 6).translate((hash(i, 3) - 0.5) * 0.4, h / 2 + 0.08, (hash(i, 5) - 0.5) * 0.4), colour: i % 2 ? 0xffc23d : 0xff6a1f };
  });
}

// A berrad: a silver belly on a foot, a curved spout, an ear of a handle and a tall pointed lid. Its spout points along +x.
export function teapot(): Part[] {
  return [
    turned(SILVER, [[0.001, 0], [0.055, 0], [0.04, 0.025], [0.075, 0.05], [0.098, 0.09], [0.092, 0.125], [0.055, 0.165], [0.045, 0.18], [0.001, 0.18]]),
    turned(BRASS, [[0.099, 0.084], [0.101, 0.094], [0.097, 0.1]]),
    turned(SILVER, [[0.052, 0.178], [0.05, 0.19], [0.032, 0.225], [0.016, 0.265], [0.007, 0.29], [0.001, 0.295]]),
    lump(BRASS, 0.016, 0.02, 0.016, 0, 0.3, 0, 1),
    bent(SILVER, [[0.075, 0.07, 0], [0.13, 0.09, 0], [0.145, 0.14, 0], [0.165, 0.18, 0], [0.2, 0.195, 0]], 0.014),
    bent(SILVER, [[-0.075, 0.14, 0], [-0.14, 0.17, 0], [-0.155, 0.11, 0], [-0.12, 0.06, 0], [-0.085, 0.07, 0]], 0.01),
  ];
}

const GLASS_TEA = [0xc98a2e, 0x9c6b22, 0xb97b28];

// A slim tea glass: mint tea in it, a gilt band and lip.
const teaGlass = (i: number): Part[] => [
  cylinder(GLASS_TEA[i % 3]!, 0.028, 0.022, 0.06, 0, 0, 0, 9),
  cylinder(0x6fbf73, 0.0295, 0.028, 0.012, 0, 0.06, 0, 9),
  cylinder(0xcfe3dd, 0.031, 0.0295, 0.018, 0, 0.072, 0, 9),
  cylinder(BRASS, 0.0318, 0.0318, 0.005, 0, 0.088, 0, 9),
];

// The pot and its glasses on a round silver tray.
export function teaSet(): Part[] {
  const tray = [turned(SILVER, [[0.001, 0.01], [0.27, 0.012], [0.29, 0.03], [0.3, 0.028], [0.28, 0.004], [0.001, 0]], 20), turned(BRASS, [[0.29, 0.03], [0.302, 0.033], [0.3, 0.027]], 20)];
  const pot = teapot();
  for (const part of pot) part.geometry.translate(-0.06, 0.012, -0.03);
  const glasses = [[0.19, -0.07], [0.16, 0.08], [0.06, 0.17], [-0.09, 0.18]].flatMap(([x, z], i) => {
    const parts = teaGlass(i);
    for (const part of parts) part.geometry.translate(x!, 0.012, z!);
    return parts;
  });
  return [...tray, ...pot, ...glasses];
}

// A round leather pouf: stitched wedges, a flat top with its star.
export function pouf(colour: number): Part[] {
  // 0.66 across and 0.31 high.
  const seam = 0x3f2415;
  return [
    turned(colour, [[0.001, 0], [0.24, 0], [0.31, 0.07], [0.33, 0.16], [0.3, 0.25], [0.22, 0.3], [0.001, 0.31]], 16),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i / 8) * Math.PI * 2;
      const at = (r: number, y: number): [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r];
      return bent(seam, [at(0.243, 0.004), at(0.314, 0.07), at(0.333, 0.16), at(0.303, 0.25), at(0.22, 0.302), at(0.02, 0.314)], 0.006, 4);
    }),
    cylinder(0xd9a441, 0.07, 0.07, 0.008, 0, 0.308, 0, 8),
  ];
}

// The open shade's cloth, sagging between its posts.
export function shadeCloth(x: number, z: number, halfX: number, halfZ: number, height: number): Part[] {
  const out = sheet(12, 10, (u, v) => ({
    p: new THREE.Vector3(x + (u * 2 - 1) * (halfX + 0.25), height + 0.06 - 0.24 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), z + (v * 2 - 1) * (halfZ + 0.25)),
    colour: Math.floor(u * 12) % 3 === 0 ? 0xa33b2b : 0xe2c48c,
  }));
  // A fringe along the two open ends.
  for (const side of [-1, 1]) for (let i = 0; i < 14; i++) out.push(box(i % 2 ? 0xa33b2b : 0xd9a441, 0.12, 0.16, 0.03, x - halfX - 0.2 + (i * (2 * halfX + 0.4)) / 13, height - 0.1, z + side * (halfZ + 0.25)));
  return out;
}
