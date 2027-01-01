import { mulberry32 } from '@lodgy/shared';
import * as THREE from 'three';
import type { ModelKey } from '../modelManifest';
import type { TerminalAssets } from '../terminal/terminalAssets';
import type { Surface } from '../terminal/terminalBatch';
import { suitcase } from '../terminal/terminalGoods';
import { lattice } from '../terminal/terminalLattice';
import { boundsOf, pourModel, type Pour } from '../terminal/terminalModels';
import { at, ball, block, panel, shape, slab, type Brush } from '../terminal/terminalShapes';
import { posterCell } from '../terminal/terminalSigns';
import type { LANE_MODEL_NAMES } from './laneAssets';
import { cutOut, pour, rod, sheet, soft, turned } from './laneKit';
import { LAMP_EVERY, LAMP_HEIGHT } from './laneLight';
import { SIGN_RATIO, laneSign } from './laneSigns';
import { LANE_AREAS, LANE_BELTS, LANE_BRIDGE, LANE_END, LANE_OBSTACLES, LANE_PITS, LANE_PLATFORMS, LANE_RAMP, LANE_STAIRS, LANE_TOILETS, LANE_WALKWAYS, LOUNGE_HEIGHT, PIT_DEPTH, PLANE_HEIGHT, areaAt, floorAt, slopeAt, type LanePlatform } from './shared';

// What stands still along the lane: a cut through the airport, its floor open to the camera, with the rooms and the airfield behind.

export interface SetSources {
  assets: TerminalAssets;
  game(key: ModelKey): THREE.Object3D | null;
}

export interface SetSurfaces {
  signs: Surface;
  posters: Surface;
  sun: Surface;
  halo: Surface;
  glazing: Surface;
}

export interface SetOptions {
  lite: boolean;
}

// The floor's cut edge toward the camera, and the back wall.
export const FRONT = 2.2;
export const BACK = -7;
// Where a friend on a higher way is drawn.
export const PLATFORM_Z = -1.15;
const PLATFORM_DEPTH = 0.9;
const WALL_TOP = 12.5;
const BAY = 5;
// The picture sees further along the lane at the back than at the lane itself.
const FROM = -10;
const TO = LANE_END + 10;
const APRON = -0.7;
const DOOR_X = 294.6;

const STEEL = 0x7d8b91;
const WHITE = 0xf4f3ee;
const METAL = 0xaab4bb;
const SLATE = 0x34485c;
const PLINTH = 0xaeb7be;

type LaneModelName = (typeof LANE_MODEL_NAMES)[number];

interface Work {
  p: Pour;
  pen: Brush;
  signs: SetSurfaces;
  sources: SetSources | null;
  lite: boolean;
}

function model(w: Work, name: LaneModelName, x: number, z: number, yaw = 0, y = floorAt(x), scale = 1, outdoors = false, gain = 1): void {
  const found = w.sources?.assets.model(name);
  if (!found) return;
  const matrix = at(x, y, z, yaw).multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  pourModel(w.p, found, matrix, w.pen.group, w.pen.zone, { outdoors, gain });
}

function gameModel(w: Work, key: ModelKey, x: number, z: number, yaw = 0, y = floorAt(x)): void {
  const found = w.sources?.game(key);
  if (!found) return;
  const box = boundsOf(found);
  pourModel(w.p, found, at(x, y, z, yaw).multiply(at(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)), w.pen.group, w.pen.zone);
}

function shadowUnder(w: Work, x: number, z: number, wide: number, deep: number, y = floorAt(x)): void {
  const geometry = new THREE.PlaneGeometry(wide, deep);
  geometry.rotateX(-Math.PI / 2);
  pour(w.pen, w.p.s.blob, geometry, at(x, y + 0.012, z).multiply(new THREE.Matrix4().makeRotationZ(Math.atan(slopeAt(x)))));
}

// The glow in the air round a lamp.
function halo(w: Work, x: number, y: number, z: number, wide: number, colour = 0xffd08a): void {
  if (w.signs.halo.map) panel(w.pen, w.signs.halo, x, y, z, wide, wide, 0, { colour });
}

function diamond(w: Work, surface: Surface, x: number, y: number, z: number, rx: number, ry: number, colour: number): void {
  const o = new THREE.Shape();
  o.moveTo(0, -ry);
  o.lineTo(rx, 0);
  o.lineTo(0, ry);
  o.lineTo(-rx, 0);
  o.closePath();
  shape(w.pen, surface, o, 0.02, at(x, y, z), colour);
}

// ---------- The floor and its cut edge ----------

const FLOORS = { lounge: 'carpet', 'duty-free': 'stone', belts: 'stone', walkways: 'stone', 'jet-bridge': 'rubber' } as const;
const FLOOR_TINTS = { lounge: 0xffffff, 'duty-free': 0xf4f1ea, belts: 0xa9b4b8, walkways: 0xeef1f3, 'jet-bridge': 0xffffff } as const;

function floorPiece(w: Work, x0: number, x1: number, y0: number, y1: number, z0 = BACK, z1 = FRONT): void {
  const { s } = w.p;
  const area = areaAt(Math.min(LANE_END - 1, Math.max(0, (x0 + x1) / 2))).id;
  const y = (u: number) => y0 + (y1 - y0) * u;
  const tint = FLOOR_TINTS[area];
  sheet(w.pen, s[FLOORS[area]], Math.ceil((x1 - x0) / 1.2), Math.ceil((z1 - z0) / 1.2), (u, v) => [x0 + (x1 - x0) * u, y(u), z1 + (z0 - z1) * v], () => tint);
  if (z1 < FRONT) return;
  const face = (top: number, bottom: number, out: number, surface: Surface, colour: number, bottomColour = colour) =>
    sheet(w.pen, surface, Math.ceil((x1 - x0) / 2.5), 1, (u, v) => [x0 + (x1 - x0) * u, y(u) - bottom + (bottom - top) * v, FRONT + out], (_u, v) => (v > 0.5 ? colour : bottomColour));
  face(0, 0.1, 0.03, s.plain, WHITE);
  face(0.1, 0.52, 0.01, s.plain, SLATE);
  face(0.52, 0.6, 0.03, s.plain, METAL);
  face(0.6, 5, 0, s.plain, area === 'belts' ? 0x4b565b : 0x78848d, area === 'belts' ? 0x1b2023 : 0x262e36);
  // Small white diamonds set in the dark band.
  for (let x = x0 + 0.6; x < x1; x += 1.2) diamond(w, s.plain, x, y((x - x0) / (x1 - x0)) - 0.31, FRONT + 0.02, 0.13, 0.15, 0xd5dde2);
}

function floors(w: Work): void {
  const cuts = new Set<number>([FROM, LANE_STAIRS.x0, LANE_RAMP.x1, LANE_BRIDGE.x0, LANE_BRIDGE.x1, TO, ...LANE_AREAS.slice(1).map((a) => a.x0), ...LANE_PITS.flatMap((p) => [p.x0, p.x1])]);
  for (let x = FROM; x < TO; x += BAY) cuts.add(x);
  const xs = [...cuts].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    const [x0, x1] = [xs[i - 1]!, xs[i]!];
    if (x0 >= LANE_STAIRS.x0 && x1 <= LANE_RAMP.x1) continue;
    const pit = LANE_PITS.some((p) => x0 >= p.x0 - 0.01 && x1 <= p.x1 + 0.01);
    if (pit) {
      floorPiece(w, x0, x1, 0, 0, BACK, -1.75);
      floorPiece(w, x0, x1, -PIT_DEPTH, -PIT_DEPTH, -1.75, FRONT);
      block(w.pen, w.p.s.plain, (x0 + x1) / 2, -PIT_DEPTH / 2, -1.78, x1 - x0, PIT_DEPTH, 0.06, 0x333b3f);
      for (const [x, side] of [[x0, -1], [x1, 1]] as const) block(w.pen, w.p.s.plain, x + side * 0.03, -PIT_DEPTH / 2, 0.22, 0.06, PIT_DEPTH, 3.96, 0x3d474c);
      // Rollers seen down in the gap.
      for (const z of [-1, 0, 1]) rod(w.pen, w.p.s.plain, [x0, -0.45, z], [x1, -0.45, z], 0.05, METAL);
    } else floorPiece(w, x0, x1, floorAt(x0), floorAt(x1));
  }
  // The lounge's stairs, under the ramp.
  for (let i = 0; i < LANE_STAIRS.steps * 2; i++) {
    const x0 = LANE_STAIRS.x0 + i * LANE_STAIRS.tread;
    const top = Math.max(0, LOUNGE_HEIGHT - (i + 1) * LANE_STAIRS.rise);
    const before = Math.max(0, top + LANE_STAIRS.rise);
    floorPiece(w, x0, x0 + LANE_STAIRS.tread, top, top);
    if (i < LANE_STAIRS.steps) {
      block(w.pen, w.p.s.plain, x0 - 0.01, (top + before) / 2, (BACK + FRONT) / 2, 0.02, LANE_STAIRS.rise, FRONT - BACK, 0xc7ccd0);
      block(w.pen, w.p.s.plain, x0 - 0.03, before - 0.012, (BACK + FRONT) / 2, 0.07, 0.03, FRONT - BACK, SLATE);
    }
  }
}

// What is seen of the basement in the cut under the floor.
function basement(w: Work): void {
  const { s } = w.p;
  for (let x = FROM + 1.25; x < TO; x += 2.5) {
    const floor = Math.min(floorAt(x - 1), floorAt(x + 1));
    if (areaAt(Math.min(299, Math.max(0, x))).id === 'belts') {
      for (const [y, r, colour] of [[1.05, 0.13, 0x8a98a2], [1.45, 0.09, 0x6d8f96], [1.7, 0.09, 0xc9a23c]] as const) rod(w.pen, s.plain, [x - 1.25, -y, FRONT + 0.1], [x + 1.25, -y, FRONT + 0.1], r, colour, 8);
      soft(w.pen, s.plain, x, -1.35, FRONT + 0.1, 0.12, 1, 0.3, 0x2c3438);
      continue;
    }
    if (x > LANE_RAMP.x0 - 1 && x < LANE_RAMP.x1 + 1) continue;
    // A row of small diamond niches, a lamp in every other one.
    const lit = Math.round((x - FROM) / 2.5) % 2 === 1;
    diamond(w, s.plain, x, floor - 1.1, FRONT + 0.01, 0.27, 0.34, 0x9aa6af);
    diamond(w, s.plain, x, floor - 1.1, FRONT + 0.03, 0.2, 0.26, lit ? 0x45596b : 0x1d262e);
    if (lit) {
      ball(w.pen, s.glow, x, floor - 1.1, FRONT + 0.06, 0.06, 0xfff0cc);
      halo(w, x, floor - 1.07, FRONT + 0.14, 0.9);
    }
  }
}

// ---------- The wall behind ----------

type BayKind = 'window' | 'solid';

// Each area's white: at the foot and high up, so that the wall has depth and the lane stands out against it.
const WALLS: Record<string, readonly [number, number]> = { lounge: [0xc9cac8, 0xf2efe8], 'duty-free': [0xcdcbc6, 0xf4f1ea], belts: [0xaebdc7, 0xdde5ea], walkways: [0xc3ccd3, 0xeef1f2], 'jet-bridge': [0xdfe2e2, 0xf4f4f1] };

const TOILETS = LANE_TOILETS.map((t) => t.x);
const bayKind = (x0: number): BayKind => {
  const x = x0 + BAY / 2;
  if (TOILETS.some((t) => t >= x0 - 0.8 && t <= x0 + BAY + 0.8)) return 'solid';
  const area = areaAt(Math.min(299, Math.max(0, x))).id;
  if (area === 'lounge') return x > 35 || x < 0 ? 'solid' : 'window';
  if (area === 'duty-free' || area === 'belts' || x > LANE_BRIDGE.x1) return 'solid';
  return 'window';
};

// White panels, darker toward the floor.
function wallSheet(w: Work, x0: number, x1: number, y0: number, y1: number, area: string): void {
  const [foot, high] = WALLS[area]!;
  const colour = new THREE.Color();
  const shade = (y: number) => colour.setHex(foot).lerp(new THREE.Color(high), Math.min(1, Math.max(0, (y - 0.5) / 4.5))).getHex();
  const up = Math.max(1, Math.ceil((y1 - y0) / 1.5));
  sheet(w.pen, w.p.s.panel, Math.max(1, Math.round((x1 - x0) / 2.5)), up, (u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, BACK], (_u, v) => shade(y0 + (y1 - y0) * v - floorAt(Math.max(0, x0))), 1.25);
}

// A tall window behind the white diamonds, patterned glass in it.
function latticeWindow(w: Work, middle: number, floor: number, area: string, top: number): void {
  const { s } = w.p;
  const [half, sill, head] = [2.3, 0.55, 6.6];
  const x0 = middle - BAY / 2;
  wallSheet(w, x0, middle + BAY / 2, floor, floor + sill, area);
  wallSheet(w, x0, middle + BAY / 2, floor + head, top, area);
  for (const side of [-1, 1]) block(w.pen, s.plain, middle + side * ((half + BAY / 2) / 2), floor + (sill + head) / 2, BACK - 0.05, BAY / 2 - half, head - sill, 0.1, WHITE);
  // Unlit, so that the frames stay white in the hall's dim back.
  lattice(w.pen, s.glow, { x: middle, y: floor + (sill + head) / 2, z: BACK - 0.1, w: half * 2, h: head - sill, yaw: 0 }, [], 0.2, { colour: 0xeeede8 });
  panel(w.pen, w.signs.glazing, middle, floor + (sill + head) / 2, BACK - 0.22, half * 2, head - sill, 0, { cell: [0, 0.5, 1, 1] });
  soft(w.pen, s.plain, middle, floor + sill, BACK + 0.06, half * 2 + 0.1, 0.12, 0.3, METAL, { radius: 0.05 });
}

// Daylight falling through the lattice onto the floor, its glass end at the wall.
function sunPatch(w: Work, middle: number, floor: number, wide: number, long: number): void {
  sheet(w.pen, w.signs.sun, 1, 4, (u, v) => [middle + (u - 0.5) * wide + (1 - v) * 1.7, floor + 0.02, BACK + 0.2 + (1 - v) * long], () => 0xfff6e2);
}

// A high diamond window in a solid wall, the sky in it.
function clerestory(w: Work, middle: number, floor: number): void {
  const { s } = w.p;
  const [y, wide, high] = [floor + 6, BAY - 0.8, 1.6];
  sheet(w.pen, s.glow, 1, 2, (u, v) => [middle + (u - 0.5) * wide, y + (v - 0.5) * high, BACK + 0.02], (_u, v) => [0xb4d0e8, 0xcfe2f1, 0xeaf4fa][Math.round(v * 2)]!);
  lattice(w.pen, s.glow, { x: middle, y, z: BACK + 0.1, w: wide, h: high, yaw: 0 }, [], 0.14, { colour: 0xe6e6e2 });
}

function wallBay(w: Work, x0: number): void {
  const { s } = w.p;
  const middle = x0 + BAY / 2;
  const area = areaAt(Math.min(299, Math.max(0, middle))).id;
  // The stairs fall faster than the ramp over them, so the wall there goes down to the lower floor.
  const floor = x0 + BAY > LANE_RAMP.x0 && x0 < LANE_RAMP.x1 ? 0 : Math.min(floorAt(Math.max(0, x0)), floorAt(x0 + BAY));
  const top = WALL_TOP + Math.max(floorAt(Math.max(0, x0)), floorAt(x0 + BAY));
  const kind = bayKind(x0);
  const jet = area === 'jet-bridge';
  if (x0 >= DOOR_X - 1) return;
  if (kind === 'window' && jet) {
    const [half, sill, spring] = [1.95, 1.0, 2.7];
    const o = new THREE.Shape();
    o.moveTo(-BAY / 2, 0);
    o.lineTo(BAY / 2, 0);
    o.lineTo(BAY / 2, top - floor);
    o.lineTo(-BAY / 2, top - floor);
    o.closePath();
    const rise = (x: number) => (floorAt(middle + x) - floor);
    const hole = new THREE.Path();
    hole.moveTo(-half, sill + rise(-half));
    hole.lineTo(half, sill + rise(half));
    hole.lineTo(half, spring + rise(half));
    hole.bezierCurveTo(half, spring + 1.1 + rise(half), 0.7, spring + 0.7 + rise(0), 0, spring + 0.75 + rise(0));
    hole.bezierCurveTo(-0.7, spring + 0.7 + rise(0), -half, spring + 1.1 + rise(-half), -half, spring + rise(-half));
    o.holes.push(hole);
    cutOut(w.pen, s.plain, o, 0.4, at(middle, floor, BACK - 0.2), WALLS[area]![1]);
    // Mullions, and a sill to lean on.
    block(w.pen, s.plain, middle, floor + rise(0) + (sill + spring + 0.9) / 2, BACK - 0.2, 0.07, spring + 0.9 - sill, 0.08, METAL);
    rod(w.pen, s.plain, [middle - half, floor + rise(-half) + spring, BACK - 0.2], [middle + half, floor + rise(half) + spring, BACK - 0.2], 0.035, METAL);
    rod(w.pen, s.plain, [middle - half - 0.12, floor + rise(-half) + sill, BACK + 0.05], [middle + half + 0.12, floor + rise(half) + sill, BACK + 0.05], 0.09, WHITE, 8);
    panel(w.pen, s.glass, middle, floor + rise(0) + (sill + spring + 1.4) / 2, BACK - 0.25, half * 2, spring + 1.4 - sill, 0, { colour: 0xcfe6ee });
  } else if (kind === 'window') {
    latticeWindow(w, middle, floor, area, top);
    sunPatch(w, middle, floor, 4.6, 6);
  } else {
    wallSheet(w, x0, x0 + BAY, floor, top, area);
    const toilet = TOILETS.some((t) => t >= x0 - 0.8 && t <= x0 + BAY + 0.8);
    if (!toilet && (area === 'duty-free' || area === 'lounge')) {
      clerestory(w, middle, floorAt(Math.max(0, middle)));
      if (area === 'duty-free' && Math.round((x0 - FROM) / BAY) % 2 === 0) sunPatch(w, middle, floor, 3.6, 5);
    }
  }
  const ground = (x: number) => (floor === 0 && area === 'lounge' ? 0 : floorAt(Math.max(0, x)));
  if (jet) {
    // The tunnel's lining: a painted panel to the sill and a line along it.
    for (const [from, to, c, out] of [[0, 0.86, 0x66798a, 0.03], [0.86, 0.96, WHITE, 0.05], [4.55, 4.8, 0x1f7f86, 0.03]] as const) sheet(w.pen, s.plain, 4, 1, (u, v) => [x0 + BAY * u, ground(x0 + BAY * u) + from + (to - from) * v, BACK + out], () => c);
  } else {
    // A slim round column between the bays, on a stone foot.
    const y = ground(x0);
    turned(w.pen, s.plain, x0, y, BACK + 0.32, [[0.19, 0], [0.19, 6.9]], area === 'belts' ? 0xc8d2d8 : 0xffffff, 12);
    soft(w.pen, s.plain, x0, y + 0.3, BACK + 0.32, 0.54, 0.6, 0.54, PLINTH, { radius: 0.05 });
    soft(w.pen, s.plain, x0, y + 6.85, BACK + 0.32, 0.56, 0.12, 0.56, WHITE, { radius: 0.04 });
    if (kind === 'solid') {
      block(w.pen, s.plain, middle, floor + 0.25, BACK + 0.03, BAY - 0.5, 0.5, 0.06, PLINTH);
      block(w.pen, s.plain, middle, floor + 0.53, BACK + 0.04, BAY - 0.5, 0.07, 0.06, SLATE);
    }
    if (area === 'belts') for (const [y0, h, c] of [[4.35, 0.42, 0x7d93a6], [4.85, 0.12, 0xb4c2cc]] as const) sheet(w.pen, s.plain, 2, 1, (u, v) => [x0 + BAY * u, y0 + h * v, BACK + 0.02], () => c);
  }
  // The cornice with its light line, and over it a row of diamond coffers with daylight in them.
  const line = (x: number) => floorAt(Math.max(0, x));
  for (const [dy, h, d, c] of [[6.95, 0.16, 0.5, WHITE], [7.11, 0.07, 0.56, METAL]] as const) sheet(w.pen, s.plain, 2, 1, (u, v) => [x0 + BAY * u, line(x0 + BAY * u) + dy + h * v, BACK + d], () => c);
  sheet(w.pen, s.glow, 2, 1, (u, v) => [x0 + BAY * u, line(x0 + BAY * u) + 7.22 + 0.07 * v, BACK + 0.55], () => (area === 'belts' ? 0xdff0f5 : 0xfff6e4));
  for (const dx of [-1.25, 1.25]) {
    const y = line(middle + dx) + 7.85;
    diamond(w, s.plain, middle + dx, y, BACK + 0.12, 1.15, 0.52, METAL);
    diamond(w, s.glow, middle + dx, y, BACK + 0.15, 0.95, 0.4, 0xd8eaf6);
  }
}

// ---------- The airfield ----------

const ridge = (x: number, seed: number) => Math.sin(x * 0.045 + seed) * 0.5 + Math.sin(x * 0.11 + seed * 2.3) * 0.28 + Math.sin(x * 0.27 + seed * 5.1) * 0.14 + Math.sin(x * 0.61 + seed) * 0.08;

function airfield(w: Work): void {
  const { s } = w.p;
  // Seen only through glass: the lounge, then from the walkways to the plane.
  for (const [from, to] of [[-30, 65], [160, 330]] as const) {
    for (let x0 = from; x0 < to; x0 += 25) {
      const x1 = x0 + 25;
      const sky = [0xf4efe2, 0xe6eef0, 0xc9dfe8, 0x8fc3e2, 0x5fa3d3, 0x4a90c6];
      sheet(w.pen, s.glow, 1, 5, (u, v) => [x0 + (x1 - x0) * u, APRON - 1 + v ** 1.4 * 44, -96], (_u, v) => sky[Math.round(v * 5)]!);
      // The Atlas under its snow, then nearer hills and the palm grove.
      sheet(w.pen, s.glow, 25, 3, (u, v) => {
        const x = x0 + (x1 - x0) * u;
        return [x, APRON + [0, 3.4, 5.6, 7.6][Math.round(v * 3)]! + (v > 0.2 ? ridge(x, 1.7) * (1.2 + v * 2.6) : 0), -92];
      }, (_u, v) => [0xd9b9a2, 0xb7a3ad, 0x9fa6c0, 0xf7f4f4][Math.round(v * 3)]!);
      sheet(w.pen, s.glow, 16, 1, (u, v) => [x0 + (x1 - x0) * u, APRON + v * (2.9 + ridge(x0 + (x1 - x0) * u, 4.4) * 1.1), -86], (_u, v) => (v > 0.5 ? 0xc98d6c : 0xd9a27c));
      sheet(w.pen, s.glow, 36, 1, (u, v) => {
        const x = x0 + (x1 - x0) * u;
        return [x, APRON + v * (1.25 + Math.abs(Math.sin(x * 1.9)) * 0.55 + ridge(x, 8) * 0.4), -80];
      }, (_u, v) => (v > 0.5 ? 0x71875a : 0x54704a));
      sheet(w.pen, s.glow, 1, 3, (u, v) => [x0 + (x1 - x0) * u, APRON, BACK - 0.6 - v * 74], (_u, v) => [0xb7ab98, 0xc9bda6, 0xd8c7a6, 0xdcbf96][Math.round(v * 3)]!);
      for (const z of [-19, -40]) sheet(w.pen, s.glow, 1, 1, (u, v) => [x0 + 25 * u, APRON + 0.02, z - v * 0.3], () => 0xf6d24a);
    }
  }
  model(w, 'airliner', 14, -34, 0, APRON, 1, true);
  model(w, 'baggage-tug', 27, -15, Math.PI / 2, APRON, 1, true);
  model(w, 'fuel-truck', 5, -17, Math.PI / 2 + 0.2, APRON, 1, true);
  model(w, 'airliner', 205, -36, Math.PI, APRON, 1, true);
  model(w, 'aircraft-stair', 190, -20, Math.PI / 2, APRON, 1, true);
  model(w, 'baggage-tug', 222, -15, -Math.PI / 2, APRON, 1, true);
  model(w, 'fuel-truck', 238, -18, Math.PI / 2, APRON, 1, true);
  if (!w.lite) model(w, 'airliner', 272, -48, 0, APRON, 1, true);
  model(w, 'baggage-tug', 262, -17, Math.PI / 2, APRON, 1, true);
}

// ---------- The higher ways ----------

const HUNG: Record<number, string> = { 23.5: 'last', 86: 'sale', 177: 'walkways', 207: 'calm', 225.5: 'boarding' };
const AWNINGS = [0xb5473a, 0x2a7d7a, 0xc9862f, 0x6b2f5e];

function higherWay(w: Work, p: LanePlatform, n: number): void {
  const { s } = w.p;
  const width = p.x1 - p.x0;
  const x = (p.x0 + p.x1) / 2;
  const floor = floorAt(x);
  const z = PLATFORM_Z;
  const h = p.top - floor;
  if (p.kind !== 'sign') shadowUnder(w, x, z + 0.1, width + 0.7, PLATFORM_DEPTH + 0.9);
  if (p.kind === 'counter') {
    soft(w.pen, s.plain, x, floor + 0.06, z, width - 0.2, 0.12, PLATFORM_DEPTH - 0.2, SLATE);
    soft(w.pen, s.wood, x, floor + h / 2, z, width - 0.08, h - 0.14, PLATFORM_DEPTH - 0.1, [0xc98a68, 0x7fa79a, 0xd1a35a][n % 3], { radius: 0.12, smooth: 2 });
    // The café's own counter keeps its tiles.
    if (areaAt(p.x0).id === 'lounge') soft(w.pen, s.zellige, x, floor + h * 0.45, z + PLATFORM_DEPTH / 2 - 0.05, width - 0.5, 0.36, 0.06, s.zellige.map ? undefined : 0x2f7d7a, { radius: 0.025 });
    else soft(w.pen, s.plain, x, floor + h * 0.45, z + PLATFORM_DEPTH / 2 - 0.05, width - 0.5, 0.36, 0.06, SLATE, { radius: 0.025 });
    soft(w.pen, s.plain, x, p.top - 0.045, z, width + 0.08, 0.09, PLATFORM_DEPTH + 0.08, SLATE, { radius: 0.04, smooth: 2 });
    rod(w.pen, s.plain, [p.x0 + 0.15, floor + 0.2, z + PLATFORM_DEPTH / 2 + 0.06], [p.x1 - 0.15, floor + 0.2, z + PLATFORM_DEPTH / 2 + 0.06], 0.025, SLATE);
  } else if (p.kind === 'kiosk') {
    // A stand with a round-cornered roof that can be stood on, its goods lit from inside.
    soft(w.pen, s.wood, x, floor + 0.5, z, width - 0.3, 1, PLATFORM_DEPTH - 0.1, 0xb98460, { radius: 0.14, smooth: 2 });
    soft(w.pen, s.plain, x, floor + 1.02, z, width - 0.14, 0.07, PLATFORM_DEPTH, WHITE, { radius: 0.03 });
    soft(w.pen, s.plain, x, floor + 1.45, z - PLATFORM_DEPTH / 2 + 0.08, width - 0.4, 0.86, 0.08, 0x7d4a3a);
    for (const side of [-1, 1]) rod(w.pen, s.plain, [x + side * (width / 2 - 0.16), floor + 1, z + 0.32], [x + side * (width / 2 - 0.16), p.top - 0.1, z + 0.32], 0.035, SLATE, 8);
    soft(w.pen, s.glow, x, p.top - 0.16, z + 0.1, width - 0.6, 0.05, 0.3, 0xffd99a, { radius: 0.02 });
    soft(w.pen, s.plain, x, p.top - 0.06, z, width, 0.12, PLATFORM_DEPTH + 0.06, SLATE, { radius: 0.055, smooth: 2 });
    const scallops = Math.round(width / 0.3);
    const colour = AWNINGS[n % AWNINGS.length]!;
    for (let i = 0; i < scallops; i++) {
      const sx = p.x0 + (width * (i + 0.5)) / scallops;
      const o = new THREE.Shape();
      const r = width / scallops / 2;
      o.moveTo(-r, 0);
      o.lineTo(-r, -0.14);
      o.absarc(0, -0.14, r, Math.PI, 0, false);
      o.lineTo(r, 0);
      shape(w.pen, s.plain, o, 0.03, at(sx, p.top - 0.08, z + PLATFORM_DEPTH / 2 + 0.05), i % 2 ? WHITE : colour);
    }
    const rand = mulberry32(n * 7 + 3);
    for (let i = 0; i < width * 3.4; i++) {
      const gx = p.x0 + 0.4 + ((width - 0.8) * i) / (width * 3.4 - 1);
      const [r, gh] = [0.06 + rand() * 0.04, 0.16 + rand() * 0.22];
      turned(w.pen, s.plain, gx, floor + 1.055, z + 0.05 + rand() * 0.2, [[r * 0.7, 0], [r, gh * 0.2], [r, gh * 0.6], [r * 0.35, gh * 0.8], [r * 0.4, gh]], [0xd9a23c, 0xb5473a, 0x2a7d7a, 0xe8d6b0, 0x6b2f5e, 0x7fa650][Math.floor(rand() * 6)], 8);
    }
  } else if (p.kind === 'sign') {
    const height = Math.min(0.75, width / SIGN_RATIO);
    soft(w.pen, s.plain, x, p.top - height / 2 - 0.05, z, width + 0.1, height + 0.1, 0.62, SLATE, { radius: 0.09, smooth: 2 });
    soft(w.pen, s.plain, x, p.top - 0.03, z, width + 0.12, 0.06, 0.7, METAL, { radius: 0.028 });
    laneSign(w.pen, w.signs.signs, HUNG[p.x0] ?? 'gate', x, p.top - height / 2 - 0.07, z + 0.325, Math.min(width - 0.06, height * SIGN_RATIO));
    for (const side of [-1, 1]) rod(w.pen, s.plain, [x + side * (width / 2 - 0.25), p.top, z - 0.2], [x + side * (width / 2 - 0.25), floor + WALL_TOP, z - 0.2], 0.022, SLATE);
  } else {
    // The jet bridge's: stacked transport trunks, their tops level.
    const trunks = h > 1.3 ? 2 : 1;
    for (let i = 0; i < trunks; i++) {
      const base = floor - 0.12 + ((h + 0.12) * i) / trunks;
      const th = (h + 0.12) / trunks;
      soft(w.pen, s.plain, x, base + th / 2, z, width, th - 0.02, PLATFORM_DEPTH, [0x34657a, 0x9c5a3c][(n + i) % 2], { radius: 0.16, smooth: 2 });
      for (const dx of [-0.32, 0.32]) soft(w.pen, s.plain, x + dx * width, base + th / 2, z, 0.07, th, PLATFORM_DEPTH + 0.03, METAL, { radius: 0.03 });
      soft(w.pen, s.plain, x, base + th * 0.62, z + PLATFORM_DEPTH / 2 + 0.01, 0.2, 0.12, 0.05, SLATE, { radius: 0.02 });
    }
    soft(w.pen, s.plain, x, p.top - 0.02, z, width - 0.1, 0.04, PLATFORM_DEPTH - 0.1, SLATE, { radius: 0.018 });
  }
}

// ---------- Rooms ----------

function lamps(w: Work): void {
  for (let x = 0; x <= LANE_END; x += LAMP_EVERY) {
    const y = floorAt(x) + LAMP_HEIGHT;
    const area = areaAt(x).id;
    if (area === 'belts' || area === 'jet-bridge') {
      soft(w.pen, w.p.s.plain, x, y + 0.75, -1.6, 2.2, 0.14, 0.4, SLATE, { radius: 0.06 });
      soft(w.pen, w.p.s.glow, x, y + 0.67, -1.6, 2, 0.06, 0.26, 0xf4fbff, { radius: 0.025 });
      continue;
    }
    if (x === 0 || x === 18) {
      // The café's and the lounge's own lanterns, three together.
      for (const [dx, dy, k] of [[0, 0, 1], [-0.75, 0.55, 0.75], [0.7, 0.8, 0.7]] as const) {
        rod(w.pen, w.p.s.plain, [x + dx, y + dy + 0.85 * k, -2.4], [x + dx, y + 4, -2.4], 0.018, SLATE);
        model(w, 'lantern', x + dx, -2.4, 0, y + dy, k, false, 2.1);
        ball(w.pen, w.p.s.glow, x + dx, y + dy + 0.1, -2.4, 0.14 * k, 0xffe9bd);
      }
      halo(w, x, y + 0.45, -1.9, 2.6);
      continue;
    }
    // A flat round light on a thin stem.
    rod(w.pen, w.p.s.plain, [x, y + 0.45, -2.4], [x, y + 4, -2.4], 0.018, SLATE);
    turned(w.pen, w.p.s.glow, x, y + 0.22, -2.4, [[0, 0], [0.5, 0.03], [0.62, 0.1]], 0xfffaee, 20);
    turned(w.pen, w.p.s.plain, x, y + 0.22, -2.4, [[0.62, 0.1], [0.66, 0.17], [0.3, 0.25], [0, 0.26]], SLATE, 20);
    halo(w, x, y + 0.25, -1.9, 2.2, 0xfff0d2);
  }
}

function poster(w: Work, name: string, x: number, y: number, width = 1.3): void {
  const h = width * 1.4;
  soft(w.pen, w.p.s.plain, x, y, BACK + 0.06, width + 0.14, h + 0.14, 0.08, SLATE, { radius: 0.03 });
  panel(w.pen, w.signs.posters, x, y, BACK + 0.11, width, h, 0, { cell: posterCell(name) });
}

function lounge(w: Work): void {
  const { s } = w.p;
  const f = LOUNGE_HEIGHT;
  model(w, 'cafe-counter', -2.6, -4.6, 0, f);
  laneSign(w.pen, w.signs.signs, 'bar', -2.5, f + 3.1, BACK + 0.12, 3.4);
  for (const [name, x, z, yaw] of [
    ['lounge-chesterfield', 2.6, -4.4, 0.12], ['cafe-table', 5, -4.4, 0], ['lounge-armchair', 6.8, -4.6, -0.5], ['potted-palm', 9.2, -5.6, 0], ['lounge-sofa', 11.6, -4.9, 0], ['lounge-armchair', 14.6, -4.7, -0.4],
    ['potted-palm', 17.6, -5.6, 1.3], ['vending-machine', 19.6, -6.2, 0], ['potted-palm', 25.6, -5.6, 2.1], ['lounge-chesterfield', 28.4, -4.7, 0], ['lounge-armchair', 31, -4.6, -0.5], ['lounge-sofa', 33.6, -5.1, 0], ['potted-palm', 46.6, -5.4, 0.7],
  ] as const) {
    shadowUnder(w, x, z, name === 'potted-palm' ? 1.4 : 2.6, 1.5);
    model(w, name, x, z, yaw);
  }
  // Rugs along the lane; the last one's edge is the bump at 30, the room's one terracotta, so that it is seen.
  for (const [x, surface] of [[5, s.mat], [21, s.mat], [31.6, s.rug]] as const) {
    const geometry = new THREE.PlaneGeometry(1.9, 3.2);
    geometry.rotateX(-Math.PI / 2);
    geometry.rotateY(Math.PI / 2);
    pour(w.pen, surface, geometry, at(x, f + 0.015, 0));
  }
  // Photographs down the stairs.
  for (const [name, x, y] of [['poster-atlas', 37.5, 3.9], ['poster-palms', 41.5, 3.1]] as const) poster(w, name, x, y, 1.3);
  laneSign(w.pen, w.signs.signs, 'duty', 47.5, 3.4, BACK + 0.1, 3.6);
}

function dutyFree(w: Work): void {
  const { s } = w.p;
  const clear = (x: number, by: number) => TOILETS.every((t) => Math.abs(x - t) > 1.6 + by);
  let n = 0;
  for (let x = 51.4; x < 109; x += 2.4, n++) {
    if (!clear(x, 0.2)) continue;
    const kind = (['shelf-bottles', 'shelf-goods', 'shelf-bottles', 'book-rack', 'shelf-goods'] as const)[n % 5]!;
    model(w, kind, x, -6.35);
    // A lit canopy over each stretch of shelves.
    soft(w.pen, s.plain, x, 2.0, -6.4, 2.3, 0.34, 0.7, [0xb5607c, 0x6b2f5e, 0xc9862f][n % 3], { radius: 0.12, smooth: 2 });
    soft(w.pen, s.glow, x, 1.8, -6.3, 2.0, 0.04, 0.4, 0xffe6bd, { radius: 0.015 });
  }
  for (const [name, x] of [['scents', 57.5], ['welcome', 62.5], ['duty', 72.5], ['sale', 82.5], ['scents', 97.5], ['duty', 107.5]] as const) laneSign(w.pen, w.signs.signs, name, x, 3.5, BACK + 0.12, 3.4);
  for (const [name, x, z, yaw] of [['dutyfree-display', 53, -3.6, 0.3], ['sweets-stand', 60.5, -3.9, 0], ['dutyfree-display', 73.5, -3.7, 0.8], ['dutyfree-display', 80.5, -4, 0.2], ['sweets-stand', 98.6, -3.9, 0], ['dutyfree-display', 101.8, -3.6, 0.5], ['potted-palm', 107.4, -4.8, 0]] as const) {
    shadowUnder(w, x, z, 2, 1.8);
    model(w, name, x, z, yaw);
  }
  for (const [name, x] of [['poster-koutoubia', 52.5], ['poster-desert', 67.5], ['poster-majorelle', 87.5], ['poster-palms', 92.5], ['poster-atlas', 102.5]] as const) poster(w, name, x, 3.9, 1.25);
  // The cable cover at 100.
  soft(w.pen, s.plain, 100, 0.02, 0, 0.36, 0.07, 3.6, 0xe0b23c, { radius: 0.03 });
}

function beltsHall(w: Work): void {
  const { s } = w.p;
  // Ducts under the ceiling, and hatches with rubber curtains.
  for (const [y, z, r, colour] of [[6.1, -5.4, 0.34, 0xd5dadc], [6.7, -4.2, 0.2, 0x9aa8b2], [5.4, -6.3, 0.14, 0x4f8a90]] as const) for (let x = 107.5; x < 182; x += 5) rod(w.pen, s.plain, [x, y, z], [x + 5, y, z], r, colour, 12);
  for (let x = 110; x < 180; x += 5) for (const y of [6.1]) pour(w.pen, s.plain, new THREE.TorusGeometry(0.36, 0.05, 6, 14).rotateY(Math.PI / 2), at(x, y, -5.4), 0x8b979a);
  for (const x of [117.5, 132.5, 147.5, 162.5]) {
    soft(w.pen, s.plain, x, 1.35, BACK + 0.1, 3, 1.9, 0.2, 0xe0b23c, { radius: 0.09 });
    soft(w.pen, s.plain, x, 1.35, BACK + 0.16, 2.6, 1.5, 0.2, 0x15191b, { radius: 0.05 });
    for (let i = 0; i < 9; i++) soft(w.pen, s.plain, x - 1.16 + i * 0.29, 1.35, BACK + 0.29, 0.25, 1.46, 0.03, i % 2 ? 0x2d3336 : 0x353c40, { radius: 0.01 });
  }
  let n = 0;
  for (const x of [114.5, 129.5, 140, 150.5, 161, 175.5]) {
    shadowUnder(w, x, -4.6, 9, 3);
    model(w, 'baggage-belt', x, -4.6);
    for (const dx of [-2.8, -1.1, 0.4, 2.2]) suitcase(w.pen, s, x + dx, 0.62, -4.1 + (n % 2) * 0.2, 0.3 * Math.sin(n * 2.1), n++, n % 3 === 0);
  }
  for (const [name, x] of [['belts', 112.5], ['staff', 127.5], ['fragile', 142.5], ['belts', 157.5], ['mind', 172.5]] as const) laneSign(w.pen, w.signs.signs, name, x, 3.6, BACK + 0.12, 3.2);
  gameModel(w, 'airport.baggageCart', 168.6, -4.6, Math.PI / 2);
  // The three belts: a frame along each side, lower than the lane is high.
  for (const belt of LANE_BELTS) {
    const x = (belt.x0 + belt.x1) / 2;
    const long = belt.x1 - belt.x0;
    slab(w.pen, s.rubber, belt.x0, belt.x1, -1.45, 1.45, 0.012);
    for (const z of [-1.6, 1.6]) {
      soft(w.pen, s.plain, x, 0.05, z, long, 0.2, 0.26, STEEL, { radius: 0.08 });
      for (let i = 0; i < long; i += 1.5) soft(w.pen, s.plain, belt.x0 + 0.75 + i, 0.155, z, 0.7, 0.02, 0.12, 0xe0b23c, { radius: 0.008 });
    }
  }
}

function walkways(w: Work): void {
  const { s } = w.p;
  for (const walk of LANE_WALKWAYS) {
    const x = (walk.x0 + walk.x1) / 2;
    const long = walk.x1 - walk.x0;
    slab(w.pen, s.rubber, walk.x0, walk.x1, -0.62, 1.25, 0.012);
    soft(w.pen, s.plain, x, 0.04, 1.42, long, 0.16, 0.3, STEEL, { radius: 0.06 });
    // The handrail stands behind the lane only.
    soft(w.pen, s.glass, x, 0.5, -0.64, long, 0.8, 0.03, 0xbfe0ea, { radius: 0.01 });
    soft(w.pen, s.plain, x, 0.93, -0.64, long + 0.3, 0.09, 0.13, 0x22282b, { radius: 0.04 });
    for (const end of [walk.x0, walk.x1]) soft(w.pen, s.plain, end, 0.03, 0.3, 0.5, 0.05, 1.9, 0xe0b23c, { radius: 0.02 });
  }
  const seats = [187, 191, 201, 219.6, 235.5, 241];
  for (const x of seats) {
    shadowUnder(w, x, -4.6, 2.6, 1.4);
    gameModel(w, 'airport.seatsRow', x, -4.6, 0);
  }
  for (const [x, turn] of [[183.4, 0], [195.4, 1], [213, 2], [227.5, 0.4], [244, 1.7]] as const) {
    shadowUnder(w, x, -5.2, 1.4, 1.4);
    model(w, 'potted-palm', x, -5.2, turn);
  }
  model(w, 'vending-machine', 205.2, -6.2);
  model(w, 'info-desk', 223.4, -5.4);
}

function jetBridge(w: Work): void {
  const { s } = w.p;
  // Ribs round the tunnel, cut off toward the camera.
  for (let x = 252.5; x < DOOR_X - 1; x += 5) {
    const y = floorAt(x);
    soft(w.pen, s.plain, x, y + 3.1, BACK + 1.1, 0.3, 6.4, 0.3, 0xc3ccd0, { radius: 0.1 });
    soft(w.pen, s.plain, x, y + 6.2, -2.8, 0.3, 0.3, 6.6, 0xc3ccd0, { radius: 0.1 });
      }
  // The handrail along the back of the slope.
  for (let x = LANE_BRIDGE.x0; x < LANE_BRIDGE.x1; x += 2.5) {
    rod(w.pen, s.plain, [x, floorAt(x) + 0.95, -5.4], [x + 2.5, floorAt(x + 2.5) + 0.95, -5.4], 0.045, SLATE, 8);
    rod(w.pen, s.plain, [x, floorAt(x), -5.4], [x, floorAt(x) + 0.95, -5.4], 0.03, STEEL);
  }
  laneSign(w.pen, w.signs.signs, 'gate', 252.5, floorAt(252) + 4.6, -4.6, 3);
  laneSign(w.pen, w.signs.signs, 'mind', 270, floorAt(268) + 5, -4.6, 3);
  laneSign(w.pen, w.signs.signs, 'boarding', 285, floorAt(285) + 4.8, -4.6, 3);
  cabin(w);
}

// The plane, cut open like the rest: its door, then the first rows.
function cabin(w: Work): void {
  const { s } = w.p;
  const f = PLANE_HEIGHT;
  // The skin and the door's frame, a round-topped opening in it.
  const skin = new THREE.Shape();
  skin.moveTo(-6.6, -2.6);
  skin.lineTo(-1.35, -2.6);
  skin.lineTo(-1.35, 2.2);
  skin.quadraticCurveTo(-1.35, 3.1, -2.2, 3.1);
  skin.lineTo(-2.2, 7.4);
  skin.lineTo(-6.6, 7.4);
  skin.closePath();
  shape(w.pen, s.plain, skin, 0.36, at(DOOR_X, f, 0, -Math.PI / 2), 0xf6f4ee);
  soft(w.pen, s.plain, DOOR_X, f + 2.95, -0.35, 0.34, 0.22, 3.2, 0xf6f4ee, { radius: 0.1 });
  soft(w.pen, s.plain, DOOR_X, f + 6, -2, 0.36, 5.9, 6.5, 0xf6f4ee, { radius: 0.17 });
  soft(w.pen, s.plain, DOOR_X, f + 3.55, -1.4, 0.4, 0.3, 5.4, 0x1f6f8c, { radius: 0.08 });
  soft(w.pen, s.plain, DOOR_X - 0.1, f + 0.02, 0, 0.7, 0.05, 3.2, 0xe0b23c, { radius: 0.02 });
  // The cabin's lining curves over from the wall to the ceiling.
  const lining = (v: number): [number, number] => {
    const turn = Math.max(0, (v - 0.45) / 0.55) * (Math.PI / 2);
    return v <= 0.45 ? [(v / 0.45) * 2.2, -4.6] : [2.2 + Math.sin(turn) * 1.7, -4.6 + (1 - Math.cos(turn)) * 3];
  };
  sheet(w.pen, s.plain, 6, 12, (u, v) => {
    const [y, z] = lining(v);
    return [DOOR_X + (TO - DOOR_X) * u, f + y, z];
  }, (_u, v) => (v < 0.2 ? 0x8fa9b5 : 0xf1ece0));
  sheet(w.pen, s.glow, 2, 1, (u, v) => [DOOR_X + 0.2 + (TO - DOOR_X) * u, f + 3.52 + v * 0.07, -2.6], () => 0xffe2b4);
  for (let x = DOOR_X + 1.1; x < TO; x += 1.1) {
    const o = new THREE.Shape();
    o.absellipse(0, 0, 0.19, 0.27, 0, Math.PI * 2, false, 0);
    shape(w.pen, s.glow, o, 0.02, at(x, f + 1.62, -4.57), 0xbfe0f4);
    pour(w.pen, s.plain, new THREE.TorusGeometry(0.24, 0.045, 6, 18).scale(0.9, 1.25, 1), at(x, f + 1.62, -4.57), 0xffffff);
    model(w, 'plane-seats', x, -3.6, Math.PI / 2, f);
  }
  // Over the lining, the cut through the plane's skin and its outside.
  for (const [from, to, c] of [[3.85, 4.1, 0xd9a86a], [4.1, 4.3, 0x8d979b], [4.3, 5.6, 0xf6f4ee], [5.6, 5.9, 0x1f7f86], [5.9, 12, 0xf6f4ee]] as const) sheet(w.pen, s.plain, 5, 1, (u, v) => [DOOR_X + (TO - DOOR_X) * u, f + from + (to - from) * v, -1.62], () => c);
  soft(w.pen, s.plain, (DOOR_X + TO) / 2 + 0.6, f + 2.75, -3.7, TO - DOOR_X, 0.62, 1.2, 0xe4ddcd, { radius: 0.2, smooth: 2 });
  model(w, 'galley', DOOR_X + 1.2, -2.1, 0, f);
}

// ---------- Fittings on the lane ----------

function toilets(w: Work): void {
  for (const t of LANE_TOILETS) {
    const y = floorAt(t.x);
    model(w, 'toilet-door', t.x, BACK + 0.12, 0, y);
    if (!w.sources) soft(w.pen, w.p.s.plain, t.x, y + 1.1, BACK + 0.1, 1.2, 2.2, 0.12, 0x2f7d7a);
    laneSign(w.pen, w.signs.signs, 'toilets', t.x, y + 2.95, BACK + 0.16, 2.4);
  }
}

// Posts with the levers and buttons, beside the lane; their lights are drawn with what moves.
export const CONTROL_POSTS = LANE_OBSTACLES.filter((o) => o.kind === 'ramp' || o.kind === 'belts' || o.kind === 'shutter').map((o) => ({ id: o.id, x: o.control, y: floorAt(o.control) + 1.12, z: -0.95 }));

function fittings(w: Work): void {
  const { s } = w.p;
  for (const c of CONTROL_POSTS) {
    const y = c.y - 1.12;
    shadowUnder(w, c.x, c.z, 0.9, 0.7);
    turned(w.pen, s.plain, c.x, y, c.z, [[0, 0], [0.24, 0], [0.24, 0.05], [0.08, 0.1], [0.06, 0.8], [0.17, 0.9]], SLATE, 12);
    soft(w.pen, s.plain, c.x, y + 1.1, c.z - 0.06, 0.44, 0.5, 0.2, 0xe0b23c, { radius: 0.08, smooth: 2 });
  }
  // Each shutter's housing and its post at the back.
  for (const o of LANE_OBSTACLES.filter((o) => o.kind === 'shutter')) {
    const x = (o.x0 + o.x1) / 2;
    soft(w.pen, s.plain, x, 6.85, -2.6, 0.38, 0.62, 8.4, 0x5b6a70, { radius: 0.18, smooth: 2 });
    soft(w.pen, s.plain, x, 3.3, BACK + 0.6, 0.4, 6.6, 0.4, 0x5b6a70, { radius: 0.1 });
  }
}

export function buildLaneSet(p: Pour, signs: SetSurfaces, sources: SetSources | null, options: SetOptions): void {
  const w: Work = { p, pen: { batch: p.batch, group: 'shell', zone: 'hall' }, signs, sources, lite: options.lite };
  floors(w);
  basement(w);
  for (let x = FROM; x < TO; x += BAY) wallBay(w, x);
  airfield(w);
  LANE_PLATFORMS.forEach((platform, i) => higherWay(w, platform, i));
  lamps(w);
  lounge(w);
  dutyFree(w);
  beltsHall(w);
  walkways(w);
  jetBridge(w);
  toilets(w);
  fittings(w);
}
