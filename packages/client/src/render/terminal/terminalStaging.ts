import { LOUNGE_FLOOR, ROOM_HEIGHT, TERMINAL, type ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { board } from './terminalBoards';
import { openCase, papers, suitcase } from './terminalGoods';
import type { Surface } from './terminalBatch';
import type { Pour } from './terminalModels';
import { posterCell, type SignSurfaces } from './terminalSigns';
import { at, ball, block, panel, slab, tube, type Brush } from './terminalShapes';
import { CEILING, PALETTE } from './terminalShell';
import { zoneAt } from './terminalZones';

// The staging: what each room is seen for, and the traces of everyone leaving in a hurry. Nothing here is solid: it hangs, is flat on a wall or the floor, or is small enough to step past.

const U = LOUNGE_FLOOR;

// x, y, z of cases dropped flat, and of the ones that burst.
export const DROPPED: readonly (readonly [number, number, number])[] = [
  [-2.4, 0, 19.4], [4.1, 0, 9.6], [-6.2, 0, 10.4], [2.2, 0, 1.4], [-4.6, 0, -2.6], [5.4, 0, -11.2], [-2.6, 0, -19.6], [9.6, 0, -15.8],
  [-15, 0, -7], [-27, 0, -12], [-33.6, 0, -16.5], [15, 0, -2.6], [31.5, 0, -6.5], [-17.5, 0, 20.5], [-26.5, 0, 7], [26.8, 0, 8.6],
  [-24, U, 7], [-4, U, 6.4], [4.6, U, 17.5], [19.5, U, 9.8], [9.4, U, 23.6], [-18, U, 17],
];
export const BURST: readonly (readonly [number, number, number])[] = [[3.2, 0, 17.6], [-7, 0, -13.6], [-19.6, 0, 18.6], [2.8, U, 10.5]];
const PAPERS: readonly (readonly [number, number, number])[] = [
  [-1.6, 0, 17.6], [6, 0, 9], [-8.8, 0, 20.8], [0.8, 0, -8.2], [-3, 0, -16.8], [11, 0, -13], [-21, 0, -11], [-12, 0, -2.8], [24, 0, -15.6], [33, 0, -12],
  [-24.5, 0, 19], [-33, 0, 9.5], [20, 0, 16.5], [34, 0, 16], [0, U, 8], [-11, U, 18.5], [8, U, 20], [21, U, 18], [-27, U, 20],
];
// A queue post knocked flat, its belt trailing: x, y, z and which way it fell.
const FALLEN: readonly (readonly [number, number, number, number])[] = [
  [-4.6, 0, 18.4, 0.7], [1.2, 0, 17.1, 2.3], [6.4, 0, 16.9, 4], [-1.8, 0, 10.2, 1.4], [-20.5, 0, -3.8, 0.4], [5.6, U, 21.4, 2.9], [-24, 0, 7.6, 5],
];
const TIPPED_CHAIRS: readonly (readonly [number, number, number])[] = [[18.4, -9.2, 0.6], [24.8, -12.2, 2.4], [20.6, -14.9, 4.1]];

const pen = (p: Pour, zone: ZoneName): Brush => ({ batch: p.batch, group: zone, zone });
const penAt = (p: Pour, x: number, y: number, z: number): Brush => pen(p, zoneAt(x, y + 0.3, z));

function fallenPost(p: Pour, x: number, y: number, z: number, yaw: number): void {
  const b = penAt(p, x, y, z);
  const frame = at(x, y, z, yaw);
  const add = (geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, colour: number) => {
    p.batch.add(b.group, b.zone, p.s.plain, geometry, { matrix: frame.clone().multiply(matrix), colour });
    geometry.dispose();
  };
  add(new THREE.CylinderGeometry(0.028, 0.028, 0.96, 8), at(0, 0.05, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)), 0xc3c8cc);
  add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), at(-0.5, 0.16, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)), 0x8f969b);
  add(new THREE.BoxGeometry(1.1, 0.006, 0.07), at(0.75, 0.01, 0.22, 0.45), 0x8a3327);
}

// A café chair on its side.
function tippedChair(p: Pour, x: number, z: number, yaw: number): void {
  const b = pen(p, 'hall');
  const frame = at(x, 0, z, yaw);
  const part = (x0: number, y: number, z0: number, w: number, h: number, d: number, colour: number) => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    p.batch.add(b.group, b.zone, p.s.plain, geometry, { matrix: frame.clone().multiply(at(x0, y, z0)), colour });
    geometry.dispose();
  };
  part(0, 0.21, 0, 0.42, 0.42, 0.05, PALETTE.clay);
  for (const sx of [-0.19, 0.19]) {
    part(sx, 0.4, 0.22, 0.035, 0.035, 0.42, PALETTE.frame);
    part(sx, 0.02, 0.22, 0.035, 0.035, 0.42, PALETTE.frame);
    part(sx, 0.21, -0.22, 0.035, 0.035, 0.44, PALETTE.frame);
  }
  part(0, 0.21, -0.45, 0.4, 0.36, 0.035, PALETTE.clay);
}

// A board hung on two cords, lettered on the side it faces and on the back.
function hung(p: Pour, zone: ZoneName, name: Parameters<typeof board>[1], x: number, y: number, z: number, w: number, h: number, yaw: number, roof: number): void {
  const b = pen(p, zone);
  block(b, p.s.plain, x, y, z, w + 0.16, h + 0.16, 0.12, PALETTE.frame, yaw);
  block(b, p.s.plain, x, y + h / 2 + 0.11, z, w + 0.24, 0.07, 0.18, PALETTE.steel, yaw);
  block(b, p.s.plain, x, y - h / 2 - 0.11, z, w + 0.24, 0.07, 0.18, PALETTE.steel, yaw);
  for (const side of [1, -1]) board(b, name, x + Math.sin(yaw) * side * 0.066, y, z + Math.cos(yaw) * side * 0.066, w, h, yaw + (side > 0 ? 0 : Math.PI));
  const top = y + h / 2 + 0.14;
  if (roof - top < 0.04) return;
  for (const side of [-1, 1]) tube(b, p.s.plain, x + Math.cos(yaw) * side * (w / 2 - 0.2), (top + roof) / 2, z - Math.sin(yaw) * side * (w / 2 - 0.2), 0.015, roof - top, PALETTE.frame, 5);
}

function focals(p: Pour): void {
  // The hall: the great departures board over the information desk, met on coming out of passport control.
  hung(p, 'hall', 'departures', 0, 5.0, -6.4, 5.8, 3.26, 0, CEILING);
  hung(p, 'hall', 'screen', -22, 4.6, -10, 2.2, 2.06, Math.PI / 2, CEILING);
  hung(p, 'hall', 'screen', 33, 4.6, -10, 2.2, 2.06, -Math.PI / 2, CEILING);
  // The café's menus over its counter.
  for (const x of [20, 23.6]) hung(p, 'hall', 'menu', x, 2.75, -4.45, 1.9, 0.95, Math.PI, CEILING);
  // The duty free's entrance, lit all round.
  const hall = pen(p, 'hall');
  board(hall, 'duty', 26, 3.36, 3.82, 5.2, 0.62, Math.PI);
  for (const x of [22.9, 29.1]) block(hall, p.s.glow, x, 1.5, 3.82, 0.12, 3, 0.05, 0xffc766);
  block(hall, p.s.glow, 26, 3.02, 3.8, 6.3, 0.07, 0.05, 0xffc766);
  hung(p, 'baggage', 'screen', -21, 2.9, 12.75, 1.3, 1.22, 0, ROOM_HEIGHT);
  hung(p, 'lounge', 'departures', 7.5, 6.55, 21.6, 2.9, 1.63, Math.PI, CEILING);
  // A lit strip along the floor of the jet bridge and the gate's frame lead on to the plane.
  const lounge = pen(p, 'lounge');
  for (const x of [5.85, 9.15]) block(lounge, p.s.glow, x, U + 1.3, TERMINAL.z0 - 0.18, 0.12, 2.6, 0.05, 0x9fe0ff);
}

// Big patterns laid into the bare floors, and rugs under the seating.
function inlays(p: Pour): void {
  const { s } = p;
  const lay = (x: number, z: number, w: number, d: number, y = 0) => {
    const b = penAt(p, x, y, z);
    const edge = { ...s.plain, key: 'inlay', layer: 2 };
    slab(b, edge, x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + 0.024, 0xd3d8dc);
    for (const side of [-1, 1]) {
      slab(b, edge, x - w / 2 - 0.14, x + w / 2 + 0.14, z + side * (d / 2) - 0.07, z + side * (d / 2) + 0.07, y + 0.028, PALETTE.inlay);
      slab(b, edge, x + side * (w / 2) - 0.07, x + side * (w / 2) + 0.07, z - d / 2, z + d / 2, y + 0.028, PALETTE.inlay);
    }
  };
  for (const [x, z, w, d] of [[-18, -10.8, 9, 2.2], [-11.5, -11.5, 1.8, 12], [-33, -10.5, 4, 3], [-25, -20, 5, 3], [20, -20.3, 7, 2.6]] as const) lay(x, z, w, d);
  for (const [x, z] of [[0, 21.4], [-20, 22], [-33, 7]] as const) lay(x, z, 3.2, 3.2);
  const rug = (x: number, y: number, z: number, w: number, d: number, yaw = 0) => {
    const b = penAt(p, x, y, z);
    const geometry = new THREE.PlaneGeometry(w, d, 4, 4);
    geometry.rotateX(-Math.PI / 2);
    p.batch.add(b.group, b.zone, s.mat, geometry, { matrix: at(x, y + 0.034, z, yaw) });
    geometry.dispose();
  };
  for (const [x, z] of [[-15, -20.9], [-28, -8.4], [-28, -19.4], [17, -20.4], [-21, -1.4], [21, -1.6]] as const) rug(x, 0, z, 3.4, 4.6, Math.PI / 2);
  for (const [x, z] of [[-7, 11], [25, 13], [35, 13]] as const) rug(x, U, z, 6, 6.2);
}

// Shallow things on the walls: cash machines, information screens and lit display cases.
function walls(p: Pour): void {
  const { s } = p;
  const flat = (x: number, z: number, yaw: number, y: number, kind: number) => {
    const b = penAt(p, x + Math.sin(yaw) * 0.4, y, z + Math.cos(yaw) * 0.4);
    const off = (dx: number, dz: number): [number, number] => [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z - dx * Math.sin(yaw) + dz * Math.cos(yaw)];
    const put = (surface: (typeof s)['plain'], dx: number, dy: number, dz: number, w: number, h: number, d: number, colour: number) => {
      const [wx, wz] = off(dx, dz);
      block(b, surface, wx, y + dy, wz, w, h, d, colour, yaw);
    };
    if (kind === 0) {
      // A cash machine.
      put(s.plain, 0, 0.95, 0.08, 0.8, 1.9, 0.16, 0x2f4f6e);
      put(s.glow, 0, 1.42, 0.165, 0.46, 0.34, 0.01, 0x8fd0e0);
      put(s.plain, 0, 1.04, 0.18, 0.5, 0.06, 0.08, PALETTE.steel);
      put(s.glow, 0, 1.8, 0.165, 0.6, 0.16, 0.01, 0xffd27a);
    } else if (kind === 1) {
      // A lit display case of pottery and lanterns.
      put(s.wood, 0, 1.3, 0.06, 1.7, 1.6, 0.12, 0xb08a68);
      put(s.glow, 0, 1.3, 0.125, 1.54, 1.44, 0.01, 0xffe3ac);
      for (const row of [0.82, 1.4]) {
        put(s.plain, 0, row - 0.02, 0.18, 1.54, 0.04, 0.12, PALETTE.steel);
        for (let i = 0; i < 4; i++) {
          const [wx, wz] = off(-0.54 + i * 0.36, 0.18);
          tube(b, s.plain, wx, y + row + 0.12, wz, 0.07 + (i % 2) * 0.02, 0.24, [0xb65f3a, 0x2f6d9a, 0x1f7a78, 0x8c3b30][(i + Math.round(row)) % 4], 10, 0.04);
        }
      }
    } else {
      // A fire point: extinguisher, hose cabinet and sign.
      put(s.plain, 0, 0.9, 0.07, 0.6, 0.8, 0.14, 0xb8322a);
      put(s.plain, 0, 1.55, 0.02, 0.3, 0.3, 0.02, 0xb8322a);
      const [wx, wz] = off(0.45, 0.12);
      tube(b, s.plain, wx, y + 0.75, wz, 0.09, 0.5, 0xc7362b, 10);
      tube(b, s.plain, wx, y + 1.06, wz, 0.03, 0.12, 0x22262a, 6);
    }
  };
  const E = Math.PI / 2;
  for (const [z, kind] of [[-16.5, 1], [-8.6, 0], [-1, 2]] as const) flat(-39.85, z, E, 0, kind);
  for (const [z, kind] of [[-20, 0], [-8.6, 1], [-1, 2]] as const) flat(39.85, z, -E, 0, kind);
  for (const [x, kind] of [[-37.5, 2], [-20.8, 1], [-16.8, 1], [-10, 0], [-6, 1], [6, 1], [14.5, 0], [32, 1], [36, 1]] as const) flat(x, 3.85, Math.PI, 0, kind);
  for (const [z, kind] of [[6, 2], [11.6, 1], [24, 1]] as const) flat(-12.15, z, -E, 0, kind);
  for (const [z, kind] of [[6, 2], [11.6, 1], [24, 1]] as const) flat(-11.85, z, E, 0, kind);
  for (const [z, kind] of [[11.6, 1], [15, 0]] as const) flat(11.85, z, -E, 0, kind);
  for (const [x, kind] of [[-35, 2], [-21, 0], [-9.5, 1], [13.5, 2], [20, 1], [34, 1]] as const) flat(x, 25.85, Math.PI, 0, kind);
  for (const [x, kind] of [[-34, 1], [-28, 1], [-8, 0], [-4, 2], [3, 1], [17, 1], [37, 0]] as const) flat(x, 25.85, Math.PI, U, kind);
}

// Lamps on the baggage belts that still turn: their lights blink (see the scene).
export const BEACONS: readonly (readonly [number, number, number])[] = [[-17.4, 1.55, 10], [-17.4, 1.55, 15.5]];

function evacuation(p: Pour, lite: boolean): void {
  const { s } = p;
  const one = (pour: () => void) => p.batch.one(pour);
  DROPPED.forEach(([x, y, z], i) => one(() => suitcase(penAt(p, x, y, z), s, x, y + 0.02, z, i * 1.9, i + 2, true)));
  BURST.forEach(([x, y, z], i) => one(() => openCase(penAt(p, x, y, z), s, x, y + 0.02, z, i * 1.3, i * 3 + 1)));
  for (const [x, y, z, yaw] of FALLEN) one(() => fallenPost(p, x, y, z, yaw));
  for (const [x, z, yaw] of TIPPED_CHAIRS) one(() => tippedChair(p, x, z, yaw));
  if (!lite) PAPERS.forEach(([x, y, z], i) => one(() => papers(penAt(p, x, y, z), s, x, y + 0.036, z, i)));
  for (const [x, , z] of BEACONS) tube(pen(p, 'baggage'), s.plain, x, 1.22, z, 0.025, 0.56, PALETTE.frame, 6);
  // Jackets dropped where they were.
  for (const [x, y, z, colour] of [[-3.4, 0, 8.4, 0x2b4a7a], [17.4, 0, -11.8, 0x8c3b30], [1.8, U, 19.6, 0x3a3f46], [-23, 0, 13, 0x2e6b55]] as const) {
    const b = penAt(p, x, y, z);
    one(() => {
      for (let i = 0; i < 3; i++) ball(b, s.plain, x + (i - 1) * 0.16, y + 0.01, z + (i % 2) * 0.12, 0.09 - i * 0.008, colour);
      block(b, s.plain, x, y + 0.045, z + 0.02, 0.56, 0.05, 0.36, colour, 0.5);
      block(b, s.plain, x + 0.34, y + 0.035, z + 0.2, 0.4, 0.035, 0.11, colour, -0.7);
    });
  }
}

// The airliner's windows: rounded panes in a frame, over the model's own, which the curve of the liner cuts into.
function cabinWindows(p: Pour): void {
  const b = pen(p, 'bridge+cabin');
  const rounded = (w: number, h: number) => {
    const r = w * 0.45;
    const outline = new THREE.Shape();
    outline.moveTo(-w / 2, -h / 2 + r);
    outline.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    outline.lineTo(w / 2 - r, -h / 2);
    outline.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    outline.lineTo(w / 2, h / 2 - r);
    outline.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    outline.lineTo(-w / 2 + r, h / 2);
    outline.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    return new THREE.ShapeGeometry(outline, 6);
  };
  // The model's window places: from its origin at x -7, z 58, at 0.14 rad over the cabin's axis.
  const tilt = 0.14;
  for (let x = -16.2; x < 15.8; x += 0.85) {
    for (const side of [1, -1]) {
      if ((side < 0 && x > 12.4 && x < 16) || (side > 0 && x > -16.2 && x < -13.9)) continue;
      for (const [geometry, radius, surface, colour] of [[rounded(0.4, 0.56), 1.898, p.s.plain, 0xb9b5aa], [rounded(0.3, 0.46), 1.89, p.s.glow, 0xcfe6f6]] as const) {
        const matrix = at(x - 7, 4.45 + radius * Math.sin(tilt), 58 + side * radius * Math.cos(tilt), side > 0 ? Math.PI : 0).multiply(new THREE.Matrix4().makeRotationX(tilt));
        p.batch.add(b.group, b.zone, surface, geometry, { matrix, colour });
        geometry.dispose();
      }
    }
  }
}

// The jet bridge: a handrail and a lit strip down each side, posters and the warning at the step into the cabin.
function jetbridge(p: Pour, poster: (name: string) => [number, number, number, number], posters: Surface): void {
  const b = pen(p, 'bridge+cabin');
  const { s } = p;
  const from = 26.4;
  const to = 55.8;
  const floor = (z: number) => 4 - (0.5 * (z - 26)) / 30.3;
  const run = (x: number, lift: number, w: number, h: number, surface: Surface, colour: number) => {
    const geometry = new THREE.BoxGeometry(w, h, to - from, 1, 1, 20);
    const matrix = at(x, floor((from + to) / 2) + lift, (from + to) / 2).multiply(new THREE.Matrix4().makeRotationX(Math.atan2(0.5, 30.3)));
    p.batch.add(b.group, b.zone, surface, geometry, { matrix, colour });
    geometry.dispose();
  };
  for (const [wall, side] of [[6, 1], [9, -1]] as const) {
    run(wall + side * 0.09, 0.95, 0.05, 0.06, s.plain, PALETTE.steel);
    run(wall + side * 0.12, 0.02, 0.07, 0.02, s.glow, 0x9fe0ff);
    for (let z = 27.5; z < to; z += 2.4) block(b, s.plain, wall + side * 0.045, floor(z) + 0.93, z, 0.09, 0.03, 0.04, PALETTE.frame);
  }
  const names = ['poster-koutoubia', 'poster-majorelle', 'poster-desert', 'poster-atlas', 'poster-palms'];
  [30, 35, 40, 45, 50].forEach((z, i) => {
    const side = i % 2 ? -1 : 1;
    const x = (i % 2 ? 9 : 6) + side * 0.075;
    panel(b, posters, x, floor(z) + 1.6, z, 0.72, 0.98, (side * Math.PI) / 2, { cell: poster(names[i]!) });
    block(b, s.plain, x - side * 0.015, floor(z) + 1.6, z, 0.02, 1.06, 0.8, PALETTE.steel);
  });
  for (const [x, yaw] of [[6.085, Math.PI / 2], [8.915, -Math.PI / 2]] as const) board(b, 'step', x, floor(54) + 1.75, 54, 1.3, 0.33, yaw);
}

// Low things that fill the waiting lounge's floor: rugs, tables with magazines and cups, a play mat, charging posts under the windows.
function lounge(p: Pour): void {
  const { s } = p;
  const b = pen(p, 'lounge');
  const table = (x: number, z: number, n: number) => {
    tube(b, s.wood, x, U + 0.36, z, 0.5, 0.06, 0xc9a684, 18);
    tube(b, s.plain, x, U + 0.33, z, 0.51, 0.02, PALETTE.steel, 18);
    tube(b, s.plain, x, U + 0.17, z, 0.06, 0.32, PALETTE.steel, 8);
    tube(b, s.plain, x, U + 0.02, z, 0.26, 0.04, PALETTE.frame, 14);
    for (let i = 0; i < 3; i++) block(b, s.plain, x - 0.14 + i * 0.05, U + 0.397 + i * 0.012, z + 0.08, 0.26, 0.012, 0.34, [0x2b4a7a, 0xf1eee4, 0xb8322a][(i + n) % 3], n + i * 0.4);
    for (const [dx, dz] of [[0.22, -0.14], [0.12, -0.3]] as const) {
      tube(b, s.plain, x + dx, U + 0.398, z + dz, 0.065, 0.012, 0xf5f1e6, 12);
      tube(b, s.plain, x + dx, U + 0.45, z + dz, 0.03, 0.09, 0xf5f1e6, 8, 0.04);
    }
  };
  const rug = (x: number, z: number, w: number, d: number, yaw = 0) => {
    const geometry = new THREE.PlaneGeometry(w, d, 4, 4);
    geometry.rotateX(-Math.PI / 2);
    p.batch.add(b.group, b.zone, s.mat, geometry, { matrix: at(x, U + 0.036, z, yaw) });
    geometry.dispose();
  };
  const pouf = (x: number, z: number, colour: number) => {
    tube(b, s.plain, x, U + 0.16, z, 0.27, 0.3, colour, 14, 0.24);
    tube(b, s.plain, x, U + 0.32, z, 0.24, 0.03, PALETTE.cream, 14);
  };
  [[-27, 14], [-15, 14], [17, 14], [-7, 11], [25, 13], [35, 13]].forEach(([x, z], i) => p.batch.one(() => table(x!, z!, i)));
  // Before the gate and the windows.
  for (const [x, z, n] of [[-3.6, 11, 1], [1.6, 10.6, 2], [13.4, 10.4, 0], [-6.2, 17.4, 2], [-5.8, 21.6, 0], [4.4, 15.4, 1], [15, 16.2, 2]] as const) {
    rug(x, z, 3, 3.8, Math.PI / 2);
    p.batch.one(() => table(x, z, n));
    p.batch.one(() => pouf(x - 0.95, z + 0.5, 0xa8432f));
    p.batch.one(() => pouf(x + 0.9, z - 0.55, 0x1f6f6d));
  }
  rug(5.2, 17.5, 2.2, 9);
  rug(-4.5, 24.2, 3, 2.4, Math.PI / 2);
  // The play corner: a mat of squares and its blocks.
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 4; j++) slab(b, s.plain, 19.6 + i * 0.6, 20.18 + i * 0.6, 22 + j * 0.6, 22.58 + j * 0.6, U + 0.03, [0xe0b23c, 0x2f8a88, 0xc9583f, 0x5a7ab0][(i + j * 3) % 4]);
  }
  for (let i = 0; i < 11; i++) block(b, s.plain, 19.8 + ((i * 1.31) % 2.7), U + 0.1, 22.2 + ((i * 0.83) % 2), 0.16, 0.14, 0.16, [0xb8322a, 0x2b4a7a, 0xd9a23c, 0x2e6b55][i % 4], i);
  ball(b, s.plain, 22.1, U + 0.2, 23.6, 0.17, 0xc9583f);
  // Phone-charging posts flush under the windows.
  for (const x of [-27, -12.5, -5.5, 2.5, 19, 35]) {
    block(b, s.plain, x, U + 0.55, TERMINAL.z0 - 0.21, 0.22, 1.1, 0.1, PALETTE.teal);
    block(b, s.glow, x, U + 0.9, TERMINAL.z0 - 0.265, 0.12, 0.2, 0.01, 0x9fe0c8);
    block(b, s.plain, x, U + 1.12, TERMINAL.z0 - 0.21, 0.26, 0.04, 0.14, PALETTE.steel);
  }
}

export function buildStaging(p: Pour, lite: boolean, signs: SignSurfaces): void {
  lounge(p);
  cabinWindows(p);
  jetbridge(p, posterCell, signs.posters);
  inlays(p);
  walls(p);
  focals(p);
  evacuation(p, lite);
}
