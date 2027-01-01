import * as THREE from 'three';
import type { ModelKey } from '../modelManifest';
import { canvasTexture } from '../signTexture';
import type { TerminalAssets } from '../terminal/terminalAssets';
import type { Surface } from '../terminal/terminalBatch';
import { suitcase } from '../terminal/terminalGoods';
import { boundsOf, pourModel, type Pour } from '../terminal/terminalModels';
import { at, ball, panel, shape, type Brush } from '../terminal/terminalShapes';
import { PALETTE } from '../terminal/terminalShell';
import type { LOUNGE_MODEL_NAMES } from './loungeAssets';
import { piece, cutOut, pour, rod, sheet, soft, turned } from './loungeKit';
import { LAMP_HEIGHT } from './loungeLight';

// What stands still in the lounge: a cut through the airport, its floor open to the camera, with the airfield behind.

export interface SetSources {
  assets: TerminalAssets;
  game(key: ModelKey): THREE.Object3D | null;
}

export interface SetSurfaces {
  sun: Surface;
  halo: Surface;
  bar: Surface;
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

const PINK = 0xd99a78;
const WALL = 0xe2a583;
// The carved plaster's picture is dark: its colours are lifted to come out as they are meant.
const PLASTER_GAIN = 1.75;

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

function halo(w: Work, x: number, y: number, z: number, wide: number): void {
  if (w.signs.halo.map) panel(w.pen, w.signs.halo, x, y, z, wide, wide, 0, { colour: 0xffd08a });
}

function floor(w: Work): void {
  const { s } = w.p;
  for (let x0 = FROM; x0 < TO; x0 += BAY) {
    const x1 = x0 + BAY;
    sheet(w.pen, s.carpet, 4, 8, (u, v) => [x0 + BAY * u, 0, FRONT + (BACK - FRONT) * v]);
    const face = (top: number, bottom: number, out: number, surface: Surface, colour: number, bottomColour = colour) =>
      sheet(w.pen, surface, 2, 1, (u, v) => [x0 + (x1 - x0) * u, -bottom + (bottom - top) * v, FRONT + out], (_u, v) => (v > 0.5 ? colour : bottomColour));
    face(0, 0.1, 0.03, s.plain, PALETTE.brass);
    face(0.1, 0.52, 0.01, s.zellige, s.zellige.map ? 0xffffff : 0x2f7d7a);
    face(0.52, 0.6, 0.03, s.plain, PALETTE.cream);
    face(0.6, 6, 0, s.plain, 0x7b4538, 0x2a1714);
  }
}

// The row of small niches seen in the cut under the floor, a lamp in every other one.
function basement(w: Work): void {
  const { s } = w.p;
  for (let i = 0, x = FROM + 1.25; x < TO; x += 2.5, i++) {
    const niche = (grow: number, colour: number, out: number) => {
      const o = new THREE.Shape();
      const h = 0.17 + grow;
      o.moveTo(-h, -0.3 - grow);
      o.lineTo(h, -0.3 - grow);
      o.lineTo(h, 0);
      o.quadraticCurveTo(h, h * 0.8, 0, h * 1.35);
      o.quadraticCurveTo(-h, h * 0.8, -h, 0);
      shape(w.pen, s.plain, o, 0.02, at(x, -0.95, FRONT + out), colour);
    };
    const lit = i % 2 === 1;
    niche(0.05, 0xd39a70, 0.01);
    niche(0, lit ? 0x6a2f1c : 0x2b1512, 0.03);
    if (lit) {
      ball(w.pen, s.glow, x, -1.08, FRONT + 0.06, 0.06, 0xffdf9c);
      halo(w, x, -1.05, FRONT + 0.14, 0.9);
    } else turned(w.pen, s.plain, x, -1.25, FRONT + 0.1, [[0.05, 0], [0.1, 0.11], [0.05, 0.2], [0.065, 0.25]], 0x3f86b8, 10);
  }
}

// Bays without a window: the café at the far left and a wall for hangings on the right.
const SOLID = new Set([-10, 10]);

function wallBay(w: Work, middle: number): void {
  const { s } = w.p;
  const x0 = middle - BAY / 2;
  if (!SOLID.has(middle)) {
    const [half, sill, spring] = [2.05, 0.55, 4.6];
    const o = new THREE.Shape();
    o.moveTo(-BAY / 2, 0);
    o.lineTo(BAY / 2, 0);
    o.lineTo(BAY / 2, WALL_TOP);
    o.lineTo(-BAY / 2, WALL_TOP);
    o.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-half, sill);
    hole.lineTo(half, sill);
    hole.lineTo(half, spring);
    hole.bezierCurveTo(half, spring + 1.1, 0.7, spring + 1.75, 0, spring + 2);
    hole.bezierCurveTo(-0.7, spring + 1.75, -half, spring + 1.1, -half, spring);
    o.holes.push(hole);
    cutOut(w.pen, s.plaster, o, 0.4, at(middle, 0, BACK - 0.2), WALL, PLASTER_GAIN);
    for (const dx of [-0.7, 0.7]) soft(w.pen, s.plain, middle + dx, (sill + spring + 0.9) / 2, BACK - 0.2, 0.07, spring + 0.9 - sill, 0.08, PALETTE.brass, { radius: 0.03 });
    rod(w.pen, s.plain, [middle - half, spring, BACK - 0.2], [middle + half, spring, BACK - 0.2], 0.035, PALETTE.brass);
    rod(w.pen, s.plain, [middle - half - 0.12, sill, BACK + 0.05], [middle + half + 0.12, sill, BACK + 0.05], 0.09, PALETTE.cream, 8);
    panel(w.pen, s.glass, middle, (sill + spring + 1.4) / 2, BACK - 0.25, half * 2, spring + 1.4 - sill, 0, { colour: 0xcfe6ee });
    // The sun through it, slanting over the floor.
    for (const side of [-1, 1]) sheet(w.pen, w.signs.sun, 1, 4, (u, v) => [middle + side * 1.05 + (u - 0.5) * 1.8 + v * 1.6, 0.02, BACK + 0.3 + v * 5.2], (_u, v) => (v < 0.9 ? 0xffe1ac : 0xffd08c));
  } else {
    sheet(w.pen, s.plaster, 4, 7, (u, v) => [x0 + BAY * u, WALL_TOP * v, BACK], () => WALL, PLASTER_GAIN);
    soft(w.pen, s.zellige, middle, 0.45, BACK + 0.03, BAY - 0.5, 0.9, 0.06, s.zellige.map ? undefined : 0x2f7d7a, { radius: 0.025 });
    rod(w.pen, s.plain, [x0 + 0.3, 0.93, BACK + 0.06], [x0 + BAY - 0.3, 0.93, BACK + 0.06], 0.05, PALETTE.cream);
  }
  // The cornice, lit from behind.
  for (const [dy, h, d, c] of [[6.95, 0.16, 0.5, PALETTE.cream], [7.1, 0.1, 0.62, PALETTE.brass]] as const) sheet(w.pen, s.plain, 2, 1, (u, v) => [x0 + BAY * u, dy + h * v, BACK + d], () => c);
  sheet(w.pen, s.glow, 2, 1, (u, v) => [x0 + BAY * u, 7.22 + 0.07 * v, BACK + 0.55], () => 0xffd99a);
}

function pier(w: Work, x: number): void {
  const { s } = w.p;
  soft(w.pen, s.plaster, x, (WALL_TOP - 1) / 2 + 0.5, BACK + 0.12, 0.56, WALL_TOP - 1, 0.5, PINK, { radius: 0.12, gain: PLASTER_GAIN });
  soft(w.pen, s.zellige, x, 0.5, BACK + 0.15, 0.66, 1, 0.6, s.zellige.map ? undefined : 0x2f7d7a, { radius: 0.05 });
  soft(w.pen, s.plain, x, 1.05, BACK + 0.15, 0.72, 0.1, 0.66, PALETTE.brass, { radius: 0.04 });
}

const ridge = (x: number, seed: number) => Math.sin(x * 0.045 + seed) * 0.5 + Math.sin(x * 0.11 + seed * 2.3) * 0.28 + Math.sin(x * 0.27 + seed * 5.1) * 0.14 + Math.sin(x * 0.61 + seed) * 0.08;

function airfield(w: Work): void {
  const { s } = w.p;
  for (let x0 = -75; x0 < 75; x0 += 25) {
    const x1 = x0 + 25;
    const sky = [0xffe6c2, 0xf8dcc0, 0xc9dfe8, 0x8fc3e2, 0x5fa3d3, 0x4a90c6];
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
  for (let x = -21; x <= 21; x += 6) {
    rod(w.pen, w.p.s.plain, [x, LAMP_HEIGHT + 0.85, -2.4], [x, LAMP_HEIGHT + 4, -2.4], 0.018, PALETTE.frame);
    model(w, 'lantern', x, -2.4, 0, LAMP_HEIGHT, 1.15, false, 2.1);
    ball(w.pen, w.p.s.glow, x, LAMP_HEIGHT + 0.1, -2.4, 0.17, 0xffe9bd);
    halo(w, x, LAMP_HEIGHT + 0.25, -1.9, 2.6);
  }
}

function hanging(w: Work, x: number, y: number): void {
  rod(w.pen, w.p.s.plain, [x - 0.8, y + 1.08, BACK + 0.12], [x + 0.8, y + 1.08, BACK + 0.12], 0.04, PALETTE.brass);
  panel(w.pen, w.p.s.rug, x, y, BACK + 0.1, 1.4, 2.1, 0);
}

function furniture(w: Work): void {
  const { s } = w.p;
  const place = (name: Name, x: number, z: number, yaw: number, wide: number) => {
    shadowUnder(w.pen, s.blob, x, z, wide, wide > 2 ? 1.5 : 1.3);
    if (!model(w, name, x, z, yaw) && name !== 'potted-palm') soft(w.pen, s.plain, x, 0.42, z, wide * 0.75, 0.84, 0.8, name === 'cafe-table' ? 0x8a5a35 : 0x2a7d7a, { radius: 0.2, yaw, smooth: 2 });
  };
  place('cafe-counter', -10, -5.6, 0, 3.8);
  if (w.signs.bar.map) panel(w.pen, w.signs.bar, -10, 3.2, BACK + 0.12, 3.4, 0.85, 0);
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
  hanging(w, 9, 3.7);
  hanging(w, 11, 3.7);
  // Rugs along the lane.
  for (const x of [-6, 0, 6]) {
    const geometry = new THREE.PlaneGeometry(1.9, 3.2);
    geometry.rotateX(-Math.PI / 2);
    geometry.rotateY(Math.PI / 2);
    pour(w.pen, s.rug, geometry, at(x, 0.015, -0.1));
  }
}

export function loungeSignSurfaces(): SetSurfaces {
  const text = (key: string, width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, extra: Partial<Surface> = {}): Surface => {
    const map = canvasTexture(width, height, draw);
    if (map) map.anisotropy = 8;
    return { key, kind: 'glow', map, ...extra };
  };
  return {
    sun: { key: 'sunpatch', kind: 'decal', map: null, layer: 4, opacity: 0.22, doubleSide: true },
    halo: text('halo', 128, 128, (c) => {
      const round = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [stop, alpha] of [[0, 0.75], [0.25, 0.32], [0.6, 0.08], [1, 0]] as const) round.addColorStop(stop, `rgba(255,255,255,${alpha})`);
      c.fillStyle = round;
      c.fillRect(0, 0, 128, 128);
    }, { kind: 'decal', layer: 1, opacity: 0.6 }),
    bar: text('lounge-bar', 512, 128, (c) => {
      c.fillStyle = '#2c2420';
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = '#ffd36b';
      c.textAlign = 'center';
      c.font = '800 58px "Rubik Variable", system-ui, sans-serif';
      c.fillText('Café Atlas', 256, 70);
      c.font = '500 30px "Rubik Variable", system-ui, sans-serif';
      c.fillText('Tea and pastries', 256, 110);
    }),
  };
}

export function buildLoungeSet(p: Pour, signs: SetSurfaces, sources: SetSources | null): void {
  const w: Work = { p, pen: { batch: p.batch, group: 'shell', zone: 'hall' }, signs, sources };
  floor(w);
  basement(w);
  for (let middle = -20; middle <= 20; middle += BAY) wallBay(w, middle);
  for (let x = FROM; x <= TO; x += BAY) pier(w, x);
  airfield(w);
  lamps(w);
  furniture(w);
}

// Luiz's own armchair on its step: apart from the rest, so that it can come forward for his video.
export function luizSeat(p: Pour, sources: SetSources | null): THREE.Group {
  const { x, z, height } = LUIZ_CHAIR;
  return piece(p, 'luiz-seat', new THREE.Vector3(x, 0, z), (pen, own) => {
    const { s } = own;
    turned(pen, s.plain, x, 0, z, [[0, 0], [0.82, 0], [0.84, 0.05], [0.78, 0.1], [0.78, height - 0.05], [0.74, height], [0, height]], 0x2a7d7a, 32);
    pour(pen, s.plain, new THREE.TorusGeometry(0.79, 0.028, 8, 36).rotateX(Math.PI / 2), at(x, height - 0.04, z), PALETTE.brass);
    shadowUnder(pen, s.blob, x, z, 2.1, 1.9);
    model({ p: own, pen, signs: null as unknown as SetSurfaces, sources }, 'lounge-armchair', x, z, 0.12, height);
  });
}

export const modelSize = (root: THREE.Object3D): THREE.Vector3 => boundsOf(root).getSize(new THREE.Vector3());
