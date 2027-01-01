import type { SetSources } from '../trolley/laneSet';
import * as THREE from 'three';
import type { ModelKey } from '../modelManifest';
import { canvasTexture } from '../signTexture';
import type { TerminalAssets } from '../terminal/terminalAssets';
import type { Surface } from '../terminal/terminalBatch';
import { suitcase } from '../terminal/terminalGoods';
import { lattice } from '../terminal/terminalLattice';
import { boundsOf, pourModel, type Pour } from '../terminal/terminalModels';
import { at, ball, block, panel, shape, type Brush } from '../terminal/terminalShapes';
import { posterCell, signSurfaces } from '../terminal/terminalSigns';
import type { Surfaces } from '../terminal/terminalSurfaces';
import { laneSign, laneSignSurface } from '../trolley/laneSigns';
import type { LOUNGE_MODEL_NAMES } from './loungeAssets';
import { piece, pour, rod, sheet, soft, turned } from './loungeKit';
import { LAMP_HEIGHT } from './loungeLight';

// What stands still in the lounge: a cut through the airport, its floor open to the camera, with the airfield behind.

export interface SetSurfaces {
  signs: Surface;
  posters: Surface;
  sun: Surface;
  halo: Surface;
  glazing: Surface;
}

// The floor's cut edge toward the camera, and the back wall.
export const FRONT = 2.2;
export const BACK = -7;
const WALL_TOP = 12.5;
const BAY = 5;
// Wider than a 19.5:9 phone shows, with the depth behind.
const FROM = -22.5;
const TO = 22.5;
const APRON = -0.7;
// His armchair stands on a low round step, so that his face shows over whoever walks in front.
export const LUIZ_CHAIR = { x: 2.2, z: -2.75, height: 0.34 };

// The trolley run's colours (laneSet.ts keeps them to itself).
const STEEL = 0x7d8b91;
const WHITE = 0xf4f3ee;
const METAL = 0xaab4bb;
const SLATE = 0x34485c;
const PLINTH = 0xaeb7be;
// The wall at its foot and high up.
const WALL = [0xc9cac8, 0xf2efe8] as const;

type Name = (typeof LOUNGE_MODEL_NAMES)[number];

interface Work {
  p: Pour;
  pen: Brush;
  signs: SetSurfaces;
  sources: SetSources | null;
}

function model(w: Work, name: Name, x: number, z: number, yaw = 0, y = 0, scale = 1, outdoors = false, gain = 1): boolean {
  const found = w.sources?.assets.model(name);
  if (!found) return false;
  pourModel(w.p, found, at(x, y, z, yaw).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)), w.pen.group, w.pen.zone, { outdoors, gain });
  return true;
}

export function shadowUnder(pen: Brush, blob: Surface, x: number, z: number, wide: number, deep: number): void {
  const geometry = new THREE.PlaneGeometry(wide, deep);
  geometry.rotateX(-Math.PI / 2);
  pour(pen, blob, geometry, at(x, 0.012, z));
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

// The carpet, and its cut edge: a dark band with small pale diamonds.
function floor(w: Work): void {
  const { s } = w.p;
  for (let x0 = FROM; x0 < TO; x0 += BAY) {
    sheet(w.pen, s.carpet, 4, 8, (u, v) => [x0 + BAY * u, 0, FRONT + (BACK - FRONT) * v]);
    const face = (top: number, bottom: number, out: number, colour: number, bottomColour = colour) =>
      sheet(w.pen, s.plain, 2, 1, (u, v) => [x0 + BAY * u, -bottom + (bottom - top) * v, FRONT + out], (_u, v) => (v > 0.5 ? colour : bottomColour));
    face(0, 0.1, 0.03, WHITE);
    face(0.1, 0.52, 0.01, SLATE);
    face(0.52, 0.6, 0.03, METAL);
    face(0.6, 6, 0, 0x78848d, 0x262e36);
    for (let x = x0 + 0.6; x < x0 + BAY; x += 1.2) diamond(w, s.plain, x, -0.31, FRONT + 0.02, 0.13, 0.15, 0xd5dde2);
  }
}

// A row of small diamond niches under the floor, a lamp in every other one.
function basement(w: Work): void {
  const { s } = w.p;
  for (let i = 0, x = FROM + 1.25; x < TO; x += 2.5, i++) {
    const lit = i % 2 === 1;
    diamond(w, s.plain, x, -1.1, FRONT + 0.01, 0.27, 0.34, 0x9aa6af);
    diamond(w, s.plain, x, -1.1, FRONT + 0.03, 0.2, 0.26, lit ? 0x45596b : 0x1d262e);
    if (lit) {
      ball(w.pen, s.glow, x, -1.1, FRONT + 0.06, 0.06, 0xfff0cc);
      halo(w, x, -1.07, FRONT + 0.14, 0.9);
    }
  }
}

// ---------- The wall behind ----------

// Bays without a window: the café at the far left and a wall for photographs on the right.
const SOLID = new Set([-10, 10]);

// White panels, darker toward the floor.
function wallSheet(w: Work, x0: number, x1: number, y0: number, y1: number): void {
  const colour = new THREE.Color();
  const high = new THREE.Color(WALL[1]);
  const shade = (y: number) => colour.setHex(WALL[0]).lerp(high, Math.min(1, Math.max(0, (y - 0.5) / 4.5))).getHex();
  const up = Math.max(1, Math.ceil((y1 - y0) / 1.5));
  sheet(w.pen, w.p.s.panel, Math.max(1, Math.round((x1 - x0) / 2.5)), up, (u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, BACK], (_u, v) => shade(y0 + (y1 - y0) * v), 1.25);
}

// A tall window behind the white diamonds, patterned glass in it.
function latticeWindow(w: Work, middle: number): void {
  const { s } = w.p;
  const [half, sill, head] = [2.3, 0.55, 6.6];
  wallSheet(w, middle - BAY / 2, middle + BAY / 2, 0, sill);
  wallSheet(w, middle - BAY / 2, middle + BAY / 2, head, WALL_TOP);
  for (const side of [-1, 1]) block(w.pen, s.plain, middle + side * ((half + BAY / 2) / 2), (sill + head) / 2, BACK - 0.05, BAY / 2 - half, head - sill, 0.1, WHITE);
  // Unlit, so that the frames stay white in the hall's dim back.
  lattice(w.pen, s.glow, { x: middle, y: (sill + head) / 2, z: BACK - 0.1, w: half * 2, h: head - sill, yaw: 0 }, [], 0.2, { colour: 0xeeede8 });
  panel(w.pen, w.signs.glazing, middle, (sill + head) / 2, BACK - 0.22, half * 2, head - sill, 0, { cell: [0, 0.5, 1, 1] });
  soft(w.pen, s.plain, middle, sill, BACK + 0.06, half * 2 + 0.1, 0.12, 0.3, METAL, { radius: 0.05 });
  // Daylight falling through the lattice onto the floor, its glass end at the wall.
  sheet(w.pen, w.signs.sun, 1, 4, (u, v) => [middle + (u - 0.5) * 4.6 + (1 - v) * 1.7, 0.02, BACK + 0.2 + (1 - v) * 6], () => 0xfff6e2);
}

// A high diamond window in a solid wall, the sky in it.
function clerestory(w: Work, middle: number): void {
  const { s } = w.p;
  const [y, wide, high] = [6, BAY - 0.8, 1.6];
  sheet(w.pen, s.glow, 1, 2, (u, v) => [middle + (u - 0.5) * wide, y + (v - 0.5) * high, BACK + 0.02], (_u, v) => [0xb4d0e8, 0xcfe2f1, 0xeaf4fa][Math.round(v * 2)]!);
  lattice(w.pen, s.glow, { x: middle, y, z: BACK + 0.1, w: wide, h: high, yaw: 0 }, [], 0.14, { colour: 0xe6e6e2 });
}

// A slim round column between two bays, on a stone foot.
function column(w: Work, x: number): void {
  const { s } = w.p;
  turned(w.pen, s.plain, x, 0, BACK + 0.32, [[0.19, 0], [0.19, 6.9]], 0xffffff, 12);
  soft(w.pen, s.plain, x, 0.3, BACK + 0.32, 0.54, 0.6, 0.54, PLINTH, { radius: 0.05 });
  soft(w.pen, s.plain, x, 6.85, BACK + 0.32, 0.56, 0.12, 0.56, WHITE, { radius: 0.04 });
}

function wallBay(w: Work, middle: number): void {
  const { s } = w.p;
  const x0 = middle - BAY / 2;
  if (!SOLID.has(middle)) latticeWindow(w, middle);
  else {
    wallSheet(w, x0, x0 + BAY, 0, WALL_TOP);
    clerestory(w, middle);
    block(w.pen, s.plain, middle, 0.25, BACK + 0.03, BAY - 0.5, 0.5, 0.06, PLINTH);
    block(w.pen, s.plain, middle, 0.53, BACK + 0.04, BAY - 0.5, 0.07, 0.06, SLATE);
  }
  // The cornice with its light line, and over it a row of diamond coffers with daylight in them.
  for (const [dy, h, d, c] of [[6.95, 0.16, 0.5, WHITE], [7.11, 0.07, 0.56, METAL]] as const) sheet(w.pen, s.plain, 2, 1, (u, v) => [x0 + BAY * u, dy + h * v, BACK + d], () => c);
  sheet(w.pen, s.glow, 2, 1, (u, v) => [x0 + BAY * u, 7.22 + 0.07 * v, BACK + 0.55], () => 0xfff6e4);
  for (const dx of [-1.25, 1.25]) {
    diamond(w, s.plain, middle + dx, 7.85, BACK + 0.12, 1.15, 0.52, METAL);
    diamond(w, s.glow, middle + dx, 7.85, BACK + 0.15, 0.95, 0.4, 0xd8eaf6);
  }
}

// ---------- The airfield ----------

const ridge = (x: number, seed: number) => Math.sin(x * 0.045 + seed) * 0.5 + Math.sin(x * 0.11 + seed * 2.3) * 0.28 + Math.sin(x * 0.27 + seed * 5.1) * 0.14 + Math.sin(x * 0.61 + seed) * 0.08;

function airfield(w: Work): void {
  const { s } = w.p;
  for (let x0 = -75; x0 < 75; x0 += 25) {
    const x1 = x0 + 25;
    const sky = [0xf4efe2, 0xe6eef0, 0xc9dfe8, 0x8fc3e2, 0x5fa3d3, 0x4a90c6];
    sheet(w.pen, s.glow, 1, 5, (u, v) => [x0 + (x1 - x0) * u, APRON - 1 + v ** 1.4 * 44, -96], (_u, v) => sky[Math.round(v * 5)]!);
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
  model(w, 'airliner', -6, -34, 0, APRON, 1, true);
  model(w, 'baggage-tug', 12, -15, Math.PI / 2, APRON, 1, true);
  model(w, 'fuel-truck', -9, -17, Math.PI / 2 + 0.2, APRON, 1, true);
}

function lamps(w: Work): void {
  const { s } = w.p;
  for (let x = -21; x <= 21; x += 6) {
    if (x === -9) {
      // The café's own lanterns, three together.
      for (const [dx, dy, k] of [[0, 0, 1], [-0.75, 0.55, 0.75], [0.7, 0.8, 0.7]] as const) {
        rod(w.pen, s.plain, [x + dx, LAMP_HEIGHT + dy + 0.85 * k, -2.4], [x + dx, LAMP_HEIGHT + 4, -2.4], 0.018, SLATE);
        model(w, 'lantern', x + dx, -2.4, 0, LAMP_HEIGHT + dy, k, false, 2.1);
        ball(w.pen, s.glow, x + dx, LAMP_HEIGHT + dy + 0.1, -2.4, 0.14 * k, 0xffe9bd);
      }
      halo(w, x, LAMP_HEIGHT + 0.45, -1.9, 2.6);
      continue;
    }
    // A flat round light on a thin stem.
    rod(w.pen, s.plain, [x, LAMP_HEIGHT + 0.45, -2.4], [x, LAMP_HEIGHT + 4, -2.4], 0.018, SLATE);
    turned(w.pen, s.glow, x, LAMP_HEIGHT + 0.22, -2.4, [[0, 0], [0.5, 0.03], [0.62, 0.1]], 0xfffaee, 20);
    turned(w.pen, s.plain, x, LAMP_HEIGHT + 0.22, -2.4, [[0.62, 0.1], [0.66, 0.17], [0.3, 0.25], [0, 0.26]], SLATE, 20);
    halo(w, x, LAMP_HEIGHT + 0.25, -1.9, 2.2, 0xfff0d2);
  }
}

function poster(w: Work, name: string, x: number, y: number, width = 1.3): void {
  const h = width * 1.4;
  soft(w.pen, w.p.s.plain, x, y, BACK + 0.06, width + 0.14, h + 0.14, 0.08, SLATE, { radius: 0.03 });
  panel(w.pen, w.signs.posters, x, y, BACK + 0.11, width, h, 0, { cell: posterCell(name) });
}

function furniture(w: Work): void {
  const { s } = w.p;
  const place = (name: Name, x: number, z: number, yaw: number, wide: number) => {
    shadowUnder(w.pen, s.blob, x, z, wide, wide > 2 ? 1.5 : 1.3);
    if (!model(w, name, x, z, yaw) && name !== 'potted-palm') soft(w.pen, s.plain, x, 0.42, z, wide * 0.75, 0.84, 0.8, name === 'cafe-table' ? STEEL : 0x2a7d7a, { radius: 0.2, yaw, smooth: 2 });
  };
  place('cafe-counter', -10, -5.6, 0, 3.8);
  laneSign(w.pen, w.signs.signs, 'bar', -10, 3.1, BACK + 0.12, 3.4);
  place('potted-palm', -7.6, -5.8, 1.3, 1.4);
  place('lounge-chesterfield', -5.5, -4.8, 0.12, 2.6);
  place('cafe-table', -3.2, -4.7, 0, 2);
  place('lounge-sofa', 5.2, -4.9, -0.08, 2.6);
  place('potted-palm', 7.4, -5.7, 0, 1.4);
  place('lounge-armchair', 9.2, -4.6, -0.5, 1.4);
  place('cafe-table', 11.6, -4.9, 0, 2);
  place('potted-palm', 13, -5.6, 2.1, 1.4);
  place('vending-machine', -14.5, -6.2, 0, 1.6);
  place('lounge-sofa', 15.6, -4.9, 0, 2.6);
  place('lounge-chesterfield', -18, -4.8, 0, 2.6);
  for (const [x, z, yaw, n] of [[-6.9, -3.9, 0.4, 1], [6.8, -4.1, -0.3, 4]] as const) suitcase(w.pen, s, x, 0, z, yaw, n);
  poster(w, 'poster-atlas', 9, 3.5);
  poster(w, 'poster-palms', 11, 3.5);
  // Rugs along the lane, the room's one red one in the middle.
  for (const [x, surface] of [[-6, s.mat], [0, s.rug], [6, s.mat]] as const) {
    const geometry = new THREE.PlaneGeometry(1.9, 3.2);
    geometry.rotateX(-Math.PI / 2);
    geometry.rotateY(Math.PI / 2);
    pour(w.pen, surface, geometry, at(x, 0.015, -0.1));
  }
}

// The terminal's and the trolley run's surfaces; `surfaces` are the terminal's own.
export function loungeSignSurfaces(surfaces: Surfaces): SetSurfaces {
  const halo = canvasTexture(128, 128, (c) => {
    const round = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [stop, alpha] of [[0, 0.75], [0.25, 0.32], [0.6, 0.08], [1, 0]] as const) round.addColorStop(stop, `rgba(255,255,255,${alpha})`);
    c.fillStyle = round;
    c.fillRect(0, 0, 128, 128);
  });
  if (halo) halo.anisotropy = 8;
  return {
    signs: laneSignSurface(),
    posters: signSurfaces().posters,
    sun: { ...surfaces.sun, key: 'sunpatch', layer: 4, opacity: surfaces.sun.map ? 0.55 : 0.1, doubleSide: true },
    // As faint as the trolley run's.
    glazing: { ...surfaces.glazing, key: 'lounge-glazing', opacity: surfaces.glazing.map ? 0.55 : 0.16 },
    halo: { key: 'halo', kind: 'decal', map: halo, layer: 1, opacity: 0.6 },
  };
}

export function buildLoungeSet(p: Pour, signs: SetSurfaces, sources: SetSources | null): void {
  const w: Work = { p, pen: { batch: p.batch, group: 'shell', zone: 'hall' }, signs, sources };
  floor(w);
  basement(w);
  for (let middle = -20; middle <= 20; middle += BAY) wallBay(w, middle);
  for (let x = FROM; x <= TO; x += BAY) column(w, x);
  airfield(w);
  lamps(w);
  furniture(w);
}

// Luiz's own armchair on its step: apart from the rest, so that it can come forward for his video.
export function luizSeat(p: Pour, sources: SetSources | null): THREE.Group {
  const { x, z, height } = LUIZ_CHAIR;
  return piece(p, 'luiz-seat', new THREE.Vector3(x, 0, z), (pen, own) => {
    const { s } = own;
    turned(pen, s.plain, x, 0, z, [[0, 0], [0.82, 0], [0.84, 0.05], [0.78, 0.1], [0.78, height - 0.05], [0.74, height], [0, height]], SLATE, 32);
    pour(pen, s.plain, new THREE.TorusGeometry(0.79, 0.028, 8, 36).rotateX(Math.PI / 2), at(x, height - 0.04, z), WHITE);
    shadowUnder(pen, s.blob, x, z, 2.1, 1.9);
    model({ p: own, pen, signs: null as unknown as SetSurfaces, sources }, 'lounge-armchair', x, z, 0.12, height);
  });
}

export const modelSize = (root: THREE.Object3D): THREE.Vector3 => boundsOf(root).getSize(new THREE.Vector3());
