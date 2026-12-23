import { ARRIVAL_FURNITURE, LOUNGE_FLOOR, type ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import type { ModelKey } from '../modelManifest';
import { boundsOf, pourModel, type Pour } from './terminalModels';
import { at, ball, block, panel, tube, type Brush } from './terminalShapes';
import { CEILING, PALETTE } from './terminalShell';
import { zoneAt } from './terminalZones';

// The small things that make it lived in, composed by hand. None is solid: what stands on the floor keeps to a wall or a solid thing's side, where no player's body reaches; the rest lies on something, hangs, or is flat.

export type DressKind =
  | 'case-brown' | 'case-trunk' | 'case-roll' | 'case-stack' | 'bin' | 'plant' | 'cleaner' | 'wet-floor'
  | 'cups' | 'paper' | 'pastries' | 'tray'
  | 'rug' | 'wall-rug' | 'sconce' | 'clock' | 'banner';

export interface Dress {
  kind: DressKind;
  x: number;
  // The height of what it rests on: a floor, a table top, a belt. Hung things: their middle.
  y: number;
  z: number;
  yaw: number;
  // Width and depth of a rug or a textile.
  w?: number;
  d?: number;
}

export const CASE_MODELS: Partial<Record<DressKind, ModelKey>> = {
  'case-brown': 'airport.suitcaseBrown',
  'case-trunk': 'airport.suitcaseTrunk',
  'case-roll': 'airport.suitcaseRolling',
  'case-stack': 'airport.suitcaseStack',
  bin: 'airport.bin',
};

// What is flat, hung or on a wall; everything else rests on a floor or on furniture.
export const HUNG: readonly DressKind[] = ['rug', 'wall-rug', 'sconce', 'clock', 'banner'];
// Kept on phones too: they are flat or big and give the rooms their colour.
export const KEPT_ON_PHONES: readonly DressKind[] = ['rug', 'wall-rug', 'sconce', 'clock', 'banner', 'plant'];

export const TABLE_TOP = 0.74;
export const COUNTER_TOP = 1.05;
export const BAR_TOP = 1.2;
export const BELT_TOP = 0.62;
export const TROLLEY_BED = 0.34;
export const SEAT_TOP = 0.46;

const d = (kind: DressKind, x: number, y: number, z: number, yaw = 0, w?: number, depth?: number): Dress => ({ kind, x, y, z, yaw, w, d: depth });
const U = LOUNGE_FLOOR;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const BACK = Math.PI;
const CASES: readonly DressKind[] = ['case-brown', 'case-trunk', 'case-roll'];

const tables = ARRIVAL_FURNITURE.filter((f) => f.kind === 'cafe-table');

export const DRESSING: readonly Dress[] = [
  // Café: cups and papers on the tables, pastries on the counter.
  ...tables.map((t, i) => d('cups', t.center.x, TABLE_TOP, t.center.z, i * 1.3)),
  d('paper', tables[1]!.center.x - 0.15, TABLE_TOP, tables[1]!.center.z + 0.12, 0.5),
  d('paper', tables[3]!.center.x + 0.1, TABLE_TOP, tables[3]!.center.z - 0.1, 2),
  d('pastries', 23.2, COUNTER_TOP, -5.05),
  d('tray', 24.6, COUNTER_TOP, -5),
  // Luggage: going round on the belts, on the trolleys, beside the seats.
  ...[10, 15.5].flatMap((z, k) => [-23.6, -22.3, -20.4, -19.1, -17.9].map((x, i) => d(CASES[(i + k) % 3]!, x, BELT_TOP, z + (i % 2 ? 0.72 : -0.72), i * 0.8 + k))),
  ...[[-14.5, 6], [-31.5, 8], [-39, 6]].flatMap(([x, z], i) => [d(CASES[i % 3]!, x!, TROLLEY_BED, z! - 0.15, 0.2), d(CASES[(i + 1) % 3]!, x!, TROLLEY_BED, z! + 0.28, 1.7)]),
  d('case-stack', -39.55, 0, 12, EAST),
  d('case-stack', -39.55, 0, 16.5, EAST),
  d('case-roll', -9.2, 0, -12.05, 0.4),
  d('case-brown', 9.3, 0, -14.4, 1.2),
  d('case-trunk', -31.3, 0, -13.1, 0.2),
  d('case-roll', -26.95, 0, -8.05, 1.9),
  d('case-brown', -26.95, 0, -16.1, 0.6),
  d('case-roll', 4.2, U, 14.05, 0.3),
  d('case-trunk', -3.2, U, 18.05, 1),
  d('case-brown', 12.25, U, 14, 0.8),
  d('case-roll', -28.5, U, 12.1, 2.2),
  d('case-brown', -13.6, U, 16.1, 0.1),
  // Bins beside the columns and the machines.
  ...[[-39.6, -8.3], [39.6, -15.7], [-9.95, -20.95], [6.6, 3.7], [-21.45, 3.7]].map(([x, z]) => d('bin', x!, 0, z!)),
  d('bin', 11.6, 0, 22.5),
  d('bin', -39.55, U, 17),
  // Potted plants along the walls and the columns.
  ...[-20.5, -15, -10.5, 0.5].flatMap((z) => [d('plant', -39.6, 0, z), d('plant', 39.6, 0, z)]),
  ...[-21.5, -16.2, -9.2, 9.2, 16.2, 21.5].map((x) => d('plant', x, 0, -23.55)),
  ...[-20.3, -15, -9, 9, 15, 20.3].map((x) => d('plant', x, 0, 3.6)),
  ...[-11.55, 11.55].flatMap((x) => [d('plant', x, 0, 4.5), d('plant', x, 0, 25.55)]),
  d('plant', -12.45, 0, 25.55),
  d('plant', 12.45, 0, 4.5),
  d('plant', 39.55, 0, 25.55),
  d('plant', -39.55, 0, 25.55),
  ...[-30, -21.5, -11.5, 1.5, 15.5, 36].map((x) => d('plant', x, U, 25.55)),
  d('plant', -39.55, U, 8),
  d('plant', 39.55, U, 14),
  // The cleaner's corner.
  d('cleaner', 11.55, 0, 7, WEST),
  d('wet-floor', 11.45, 0, 8.4, 0.3),
  // Lounge: newspapers on the sofas, coffee and glasses on the bar.
  d('paper', -26.4, U + SEAT_TOP, 12, 0.3),
  d('paper', 17.6, U + SEAT_TOP, 16, 2.4),
  d('paper', 1.2, U + SEAT_TOP, 18, 1),
  d('cups', -23, U + BAR_TOP, 22.8),
  d('tray', -17.6, U + BAR_TOP, 22.8),
  // Rugs: under each group of sofas and under the waiting seats.
  ...[-27, -15, 17].map((x) => d('rug', x, U, 14, 0, 6.2, 6)),
  ...[[-8, -13.25], [8, -13.25], [-30, -14.25]].map(([x, z]) => d('rug', x!, 0, z!, 0, 3.4, 4.6)),
  d('rug', 0, 0, 23.4, BACK, 4.6, 3.6),
  // Textiles hung high on the walls.
  ...[-18.8, -8.8].flatMap((z) => [d('wall-rug', -39.82, 5.4, z + 4, EAST, 2.2, 3.2), d('wall-rug', 39.82, 5.4, z + 4, WEST, 2.2, 3.2)]),
  d('wall-rug', -39.82, 5.6, 21, EAST, 2.2, 3),
  d('wall-rug', 39.82, 5.6, 23.5, WEST, 2, 2.8),
  d('wall-rug', -11.83, 2.2, 13.5, EAST, 1.4, 2),
  d('wall-rug', 11.83, 2.2, 13.5, WEST, 1.4, 2),
  // Banners from the hall's ceiling.
  ...[-27, -13, 13, 27].map((x, i) => d('banner', x, 6.1, i % 2 ? -12 : -16, 0, 1.5, 2.8)),
  // Wall lanterns in the rooms and upstairs.
  ...[-28, -16].map((x) => d('sconce', x, 2.55, 25.83, BACK)),
  ...[-9, -4, 4, 9].map((x) => d('sconce', x, 2.55, 25.83, BACK)),
  ...[20, 33.5].map((x) => d('sconce', x, 2.55, 25.83, BACK)),
  ...[7, 14, 23.5].flatMap((z) => [d('sconce', -39.83, 2.55, z, EAST), d('sconce', 39.83, 2.55, z, WEST), d('sconce', -12.17, 2.55, z, WEST), d('sconce', -11.83, 2.55, z, EAST), d('sconce', 11.83, 2.55, z, WEST), d('sconce', 12.17, 2.55, z, EAST)]),
  ...[-19, -9, 9, 19].map((x) => d('sconce', x, 2.6, 3.83, BACK)),
  // The hall's clock.
  d('clock', 13, 2.75, 3.82, BACK),
];

function caseModel(p: Pour, game: (key: ModelKey) => THREE.Object3D | null, item: Dress, zone: ZoneName): void {
  const model = game(CASE_MODELS[item.kind]!);
  if (!model) return;
  const bounds = boundsOf(model);
  const centre = at(-(bounds.min.x + bounds.max.x) / 2, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
  const small = item.y > 0.05 && item.y !== LOUNGE_FLOOR ? 0.8 : 1;
  pourModel(p, model, at(item.x, item.y, item.z, item.yaw).multiply(new THREE.Matrix4().makeScale(small, small, small)).multiply(centre), zone, zone);
}

export function buildDressing(p: Pour, game: ((key: ModelKey) => THREE.Object3D | null) | null, lite: boolean): void {
  const { s } = p;
  for (const item of DRESSING) {
    if (lite && !KEPT_ON_PHONES.includes(item.kind)) continue;
    const { x, y, z, yaw } = item;
    const zone = zoneAt(x + Math.sin(yaw) * (HUNG.includes(item.kind) ? 0.3 : 0), y > 3.4 ? y : y + 0.1, z + Math.cos(yaw) * (HUNG.includes(item.kind) ? 0.3 : 0));
    const pen: Brush = { batch: p.batch, group: zone, zone };
    const off = (dx: number, dz: number): [number, number] => [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z - dx * Math.sin(yaw) + dz * Math.cos(yaw)];
    const put = (surface: (typeof s)['plain'], dx: number, dy: number, dz: number, w: number, h: number, depth: number, colour: number) => {
      const [wx, wz] = off(dx, dz);
      block(pen, surface, wx, y + dy, wz, w, h, depth, colour, yaw);
    };
    const cylinder = (dx: number, dy: number, dz: number, radius: number, height: number, colour: number, top = radius, segments = 8) => {
      const [wx, wz] = off(dx, dz);
      tube(pen, s.plain, wx, y + dy, wz, radius, height, colour, segments, top);
    };
    if (CASE_MODELS[item.kind]) {
      if (game) caseModel(p, game, item, zone);
    } else if (item.kind === 'plant') {
      cylinder(0, 0.2, 0, 0.13, 0.4, 0xb65f3a, 0.2, 10);
      cylinder(0, 0.39, 0, 0.21, 0.05, 0xc97a4e, 0.21, 10);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const r = i === 0 ? 0 : 0.11;
        const [wx, wz] = off(Math.cos(a) * r, Math.sin(a) * r);
        ball(pen, s.plain, wx, y + 0.54 + (i % 4) * 0.09, wz, 0.13 - (i % 3) * 0.015, i % 2 ? 0x4f7a3a : 0x3e6b34);
      }
    } else if (item.kind === 'cups') {
      for (const [dx, dz] of [[-0.14, 0.06], [0.12, -0.09]] as const) {
        cylinder(dx, 0.008, dz, 0.075, 0.012, 0xf5f1e6, 0.075, 12);
        cylinder(dx, 0.06, dz, 0.032, 0.09, 0xf5f1e6, 0.045);
        cylinder(dx, 0.107, dz, 0.038, 0.006, 0x5a3418);
      }
      // The mint tea pot.
      cylinder(0.04, 0.09, 0.14, 0.065, 0.14, 0xc9ced2, 0.045);
      cylinder(0.04, 0.19, 0.14, 0.045, 0.06, 0xc9ced2, 0.008);
    } else if (item.kind === 'paper') {
      put(s.plain, 0, 0.008, 0, 0.34, 0.012, 0.26, 0xe9e6dc);
      put(s.plain, -0.04, 0.017, -0.07, 0.22, 0.004, 0.05, 0x3a3f46);
      put(s.plain, 0.04, 0.017, 0.04, 0.2, 0.004, 0.11, 0xb4b2aa);
    } else if (item.kind === 'pastries' || item.kind === 'tray') {
      put(s.plain, 0, 0.012, 0, 0.6, 0.02, 0.4, PALETTE.brass);
      for (let i = 0; i < 8; i++) {
        const [wx, wz] = off(-0.21 + (i % 4) * 0.14, i < 4 ? -0.09 : 0.09);
        if (item.kind === 'pastries') ball(pen, s.plain, wx, y + 0.055, wz, 0.05, i % 2 ? 0xc98a3f : 0xa8652a);
        else tube(pen, s.plain, wx, y + 0.075, wz, 0.028, 0.1, 0xbfe0d0, 8, 0.04);
      }
    } else if (item.kind === 'cleaner') {
      put(s.plain, 0, 0.16, 0, 0.9, 0.08, 0.45, 0x5b6468);
      put(s.plain, -0.22, 0.4, 0, 0.34, 0.4, 0.38, 0xe0b23c);
      put(s.plain, 0.24, 0.42, 0, 0.36, 0.06, 0.4, 0x5b6468);
      put(s.plain, 0.24, 0.62, 0, 0.3, 0.3, 0.34, 0x2f6d9a);
      for (const dx of [-0.38, 0.38]) for (const dz of [-0.16, 0.16]) {
        const [wx, wz] = off(dx, dz);
        ball(pen, s.plain, wx, y + 0.07, wz, 0.07, 0x22262a);
      }
      cylinder(0.46, 0.75, 0.1, 0.018, 1.2, 0xb98a3c);
      cylinder(0.46, 0.14, 0.1, 0.13, 0.12, 0xd8d3c6, 0.04);
    } else if (item.kind === 'wet-floor') {
      cylinder(0, 0.3, 0, 0.2, 0.6, 0xf2c230, 0.04, 4);
    } else if (item.kind === 'rug') {
      panelFlat(pen, p, x, y + 0.03, z, item.w!, item.d!, yaw);
    } else if (item.kind === 'wall-rug' || item.kind === 'banner') {
      if (!item.w) continue;
      panel(pen, s.rug, x, y, z, item.w, item.d!, yaw);
      const top = y + item.d! / 2;
      block(pen, s.plain, x, top + 0.04, z, item.w + 0.24, 0.07, 0.07, PALETTE.brass, yaw);
      if (item.kind === 'banner') {
        for (const side of [-1, 1]) tube(pen, s.plain, x + side * (item.w / 2 - 0.1), (top + CEILING) / 2, z, 0.012, CEILING - top, PALETTE.frame, 5);
      }
    } else if (item.kind === 'sconce') {
      put(s.plain, 0, 0, 0.02, 0.18, 0.34, 0.03, PALETTE.brass);
      put(s.plain, 0, -0.02, 0.09, 0.04, 0.04, 0.12, PALETTE.brass);
      const [wx, wz] = off(0, 0.14);
      tube(pen, s.glow, wx, y + 0.02, wz, 0.07, 0.2, 0xffd27a, 6, 0.09);
      tube(pen, s.plain, wx, y + 0.16, wz, 0.1, 0.08, PALETTE.brass, 6, 0.01);
      tube(pen, s.plain, wx, y - 0.11, wz, 0.02, 0.07, PALETTE.brass, 6, 0.07);
    } else if (item.kind === 'clock') {
      panel(pen, s.plain, x, y, z, 1.1, 1.1, yaw, { colour: PALETTE.brass });
      const [wx, wz] = off(0, 0.02);
      panel(pen, s.zellige, wx, y, wz, 1, 1, yaw);
      const [fx, fz] = off(0, 0.04);
      panel(pen, s.plain, fx, y, fz, 0.68, 0.68, yaw, { colour: PALETTE.cream });
      const [hx, hz] = off(0, 0.05);
      block(pen, s.plain, hx, y + 0.12, hz, 0.045, 0.26, 0.01, PALETTE.frame, yaw);
      const [mx, mz] = off(0.09, 0.055);
      block(pen, s.plain, mx, y, mz, 0.22, 0.04, 0.01, PALETTE.frame, yaw);
    }
  }
}

// A rug lying flat: the textile picture on a floor.
function panelFlat(pen: Brush, p: Pour, x: number, y: number, z: number, w: number, depth: number, yaw: number): void {
  const geometry = new THREE.PlaneGeometry(w, depth, 6, 6);
  geometry.rotateX(-Math.PI / 2);
  p.batch.add(pen.group, pen.zone, p.s.rug, geometry, { matrix: at(x, y, z, yaw) });
  geometry.dispose();
}

