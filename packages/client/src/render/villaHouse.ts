import { VILLA_BUILDING_WALLS, VILLA_DOORS, VILLA_DOOR_HEIGHT, VILLA_FLOOR, VILLA_GYM_RECT, VILLA_HOUSE_RECT, VILLA_SOLIDS, VILLA_WALL_HEIGHT, VILLA_WALL_HALF, type Box, type VillaDoor } from '@lodgy/shared';
import * as THREE from 'three';
import { cup, leaves, tableLamp, bottle } from './villaThings';
import { Kit, seeded } from './villaKit';
import type { MaterialName, VillaMaterials } from './villaMaterials';

const tilt = (x: number, y = 0, z = 0) => new THREE.Euler(x, y, z);
const H = VILLA_HOUSE_RECT;
const G = VILLA_GYM_RECT;
const TOP = VILLA_WALL_HEIGHT;
const PARAPET = 0.55;
const SKIN = 0.012;

// Which faces of a building wall look outdoors: +1 or -1 along the wall's thin axis, 0 for a wall between two rooms.
function outside(along: 'x' | 'z', at: number): -1 | 0 | 1 {
  if (along === 'x') return at === H.z0 || at === G.z0 ? -1 : 1;
  if (at === H.x0 || at === G.x0) return -1;
  return at === H.x1 || at === G.x1 ? 1 : 0;
}

// A thin facing on one side of a wall stretch.
function facing(kit: Kit, m: VillaMaterials, material: MaterialName, along: 'x' | 'z', at: number, side: number, mid: number, length: number, y: number, height: number, deep = SKIN): void {
  const offset = at + side * (VILLA_WALL_HALF + deep / 2);
  if (along === 'x') kit.box(m.get(material), length, height, deep, mid, y, offset);
  else kit.box(m.get(material), deep, height, length, offset, y, mid);
}

// The core of a wall, faced with render outside and pale plaster inside.
function dressWall(kit: Kit, m: VillaMaterials, box: Box): void {
  const along = box.halfExtents.x > box.halfExtents.z ? 'x' : 'z';
  const at = along === 'x' ? box.center.z : box.center.x;
  const mid = along === 'x' ? box.center.x : box.center.z;
  const length = 2 * (along === 'x' ? box.halfExtents.x : box.halfExtents.z);
  const out = outside(along, at);
  if (isGym(along, at, mid)) return gymSide(kit, m, along, at, mid, length);
  if (along === 'x') kit.box(m.get('render'), length, TOP, VILLA_WALL_HALF * 2, mid, 0, at);
  else kit.box(m.get('render'), VILLA_WALL_HALF * 2 - 0.004, TOP, length - 0.004, at, 0, mid);
  for (const side of [-1, 1]) {
    if (side === out) {
      facing(kit, m, 'plinth', along, at, side, mid, length + 0.02, 0, 0.42, 0.04);
    } else {
      facing(kit, m, 'renderInside', along, at, side, mid, length - 0.01, 0, TOP - 0.01);
      facing(kit, m, 'woodLight', along, at, side, mid, length - 0.01, 0, 0.09, 0.03);
    }
  }
}

// The lintel, frame and sliding leaves of one opening.
function dressDoor(kit: Kit, m: VillaMaterials, door: VillaDoor): void {
  const { along, at, centre, width } = door;
  const out = outside(along, at);
  const above = TOP - VILLA_DOOR_HEIGHT;
  const put = (material: MaterialName, mid: number, length: number, y: number, height: number, deep: number, off = 0) => {
    if (along === 'x') kit.box(m.get(material), length, height, deep, mid, y, at + off);
    else kit.box(m.get(material), deep, height, length, at + off, y, mid);
  };
  const gym = isGym(along, at, centre);
  put(gym ? 'black' : 'render', centre, width, VILLA_DOOR_HEIGHT, above, VILLA_WALL_HALF * 2 - 0.004);
  for (const side of [-1, 1]) if (side !== out && !gym) facing(kit, m, 'renderInside', along, at, side, centre, width, VILLA_DOOR_HEIGHT, above - 0.01);
  const frame: MaterialName = door.leaf === 'none' && !gym ? 'beam' : 'black';
  for (const end of [-1, 1]) put(frame, centre + (end * (width - 0.07)) / 2, 0.07, 0, VILLA_DOOR_HEIGHT, VILLA_WALL_HALF * 2 + 0.06);
  put(frame, centre, width, VILLA_DOOR_HEIGHT - 0.07, 0.07, VILLA_WALL_HALF * 2 + 0.06);
  if (door.leaf === 'none') return;
  put('chrome', centre, width, 0, VILLA_FLOOR.terrace + 0.006, VILLA_WALL_HALF * 2 + 0.08);
  if (door.leaf === 'half') return;
  // Both leaves slid back outside, one over the wall on either side of the opening.
  for (const end of [-1, 1]) {
    const mid = centre + end * (width / 2 + width / 4);
    const off = out * (VILLA_WALL_HALF + 0.07);
    for (const edge of [-1, 0, 1]) put('black', mid + edge * (width / 4 - 0.045), edge ? 0.09 : 0.04, VILLA_FLOOR.terrace, VILLA_DOOR_HEIGHT - 0.1, 0.05, off);
    for (const y of [VILLA_FLOOR.terrace, VILLA_DOOR_HEIGHT - 0.1]) put('black', mid, width / 2 - 0.1, y, 0.1, 0.05, off);
    put('window', mid, width / 2 - 0.12, VILLA_FLOOR.terrace + 0.06, VILLA_DOOR_HEIGHT - 0.22, 0.012, off);
  }
  put('black', centre, width * 2, VILLA_DOOR_HEIGHT - 0.04, 0.05, 0.05, out * (VILLA_WALL_HALF + 0.07));
}

// A framed window on the outer face of a wall, and, where the room is free behind it, on the inner face too.
function window_(kit: Kit, m: VillaMaterials, along: 'x' | 'z', at: number, mid: number, width: number, inside: boolean): void {
  const out = outside(along, at);
  for (const side of inside ? [out, -out] : [out]) {
    const deep = side === out ? 0.05 : 0.04;
    facing(kit, m, 'window', along, at, side, mid, width, 0.95, 1.35, 0.02);
    for (const edge of [-1, 0, 1]) facing(kit, m, 'black', along, at, side, mid + (edge * width) / 2, 0.05, 0.93, 1.39, deep);
    for (const y of [0.91, 2.28]) facing(kit, m, 'black', along, at, side, mid, width + 0.1, y, 0.06, deep);
    facing(kit, m, 'coping', along, at, side, mid, width + 0.24, 0.84, 0.07, 0.11);
  }
  facing(kit, m, 'render', along, at, out, mid, width + 0.5, 2.42, 0.12, 0.09);
}

function wallLamp(kit: Kit, m: VillaMaterials, x: number, z: number, faceX: number, faceZ: number): void {
  kit.box(m.get('iron'), 0.12, 0.28, 0.12, x + faceX * 0.06, 2.0, z + faceZ * 0.06, 0.02);
  kit.box(m.get('lamp'), 0.13, 0.12, 0.13, x + faceX * 0.07, 2.04, z + faceZ * 0.07, 0.03);
}

export interface Building { rect: typeof H; floor: number }

// The flat roof: the ceiling seen from inside with its beams and lights, the roof's own tiles, and the parapet with its coping.
function roof(kit: Kit, m: VillaMaterials, rect: typeof H, beams: boolean): void {
  const w = rect.x1 - rect.x0 + VILLA_WALL_HALF * 2;
  const d = rect.z1 - rect.z0 + VILLA_WALL_HALF * 2;
  const x = (rect.x0 + rect.x1) / 2;
  const z = (rect.z0 + rect.z1) / 2;
  const under = new THREE.PlaneGeometry(w - 0.3, d - 0.3);
  kit.add(m.get('ceiling'), under, x, TOP, z, tilt(Math.PI / 2));
  const top = new THREE.PlaneGeometry(w, d);
  kit.add(m.get('roofTop'), top, x, TOP + 0.14, z, tilt(-Math.PI / 2));
  for (const [px, pz, pw, pd] of [[x, rect.z0, w, 0.3], [x, rect.z1, w, 0.3], [rect.x0, z, 0.3, d - 0.6], [rect.x1, z, 0.3, d - 0.6]] as const) {
    kit.box(m.get('render'), pw, PARAPET, pd, px, TOP, pz);
    kit.box(m.get('coping'), pw + 0.08, 0.08, pd + 0.08, px, TOP + PARAPET, pz, 0.02);
  }
  if (beams) for (let bx = rect.x0 + 2; bx < rect.x1 - 1; bx += 2.4) kit.box(m.get('beam'), 0.14, 0.1, d - 0.4, bx, TOP - 0.099, z, 0.015);
  for (let bx = rect.x0 + 3.2; bx < rect.x1 - 1; bx += 4.8)
    for (let bz = rect.z0 + 4; bz < rect.z1 - 2; bz += 6.5) {
      kit.cyl(m.get('brass'), 0.17, 0.2, 0.04, bx, TOP - 0.04, bz, 14);
      kit.ball(m.get('lamp'), 0.14, bx, TOP - 0.05, bz, 1, 0.45, 1);
    }
}

function solarPanels(kit: Kit, m: VillaMaterials): void {
  // Water tank, a dish and two air units.
  kit.add(m.get('white'), new THREE.CylinderGeometry(0.55, 0.55, 2, 18), 6, TOP + 0.85, -20, tilt(0, 0, Math.PI / 2));
  for (const dx of [-0.6, 0.6]) kit.box(m.get('iron'), 0.1, 0.45, 1, 6 + dx, TOP + 0.14, -20);
  for (const [x, z] of [[-10, -19], [-2, -16]] as const) {
    kit.box(m.get('white'), 1, 0.7, 0.55, x, TOP + 0.2, z, 0.06);
    kit.add(m.get('black'), new THREE.TorusGeometry(0.24, 0.03, 6, 18), x, TOP + 0.55, z + 0.29);
  }
  kit.add(m.get('white'), new THREE.SphereGeometry(0.55, 16, 6, 0, Math.PI * 2, 0, 0.9), 2, TOP + 1.15, -8, tilt(Math.PI * 0.75));
  kit.rod(m.get('iron'), 0.04, [2, TOP + 0.14, -8], [2, TOP + 0.75, -8]);
}

// Skylights, cooling units and their pipes on the gym's roof.
function gymRoof(kit: Kit, m: VillaMaterials): void {
  const y = TOP + 0.14;
  for (const x of [21.5, 26, 30.5]) {
    kit.box(m.get('coping'), 2.2, 0.22, 1.4, x, y, 13.4, 0);
    kit.box(m.get('window'), 2, 0.06, 1.2, x, y + 0.22, 13.4, 0);
  }
  for (const [x, z] of [[20.6, 19.6], [22.4, 19.6], [31.6, 18.4]] as const) {
    kit.box(m.get('white'), 1.2, 0.75, 0.8, x, y, z, 0);
    kit.add(m.get('black'), new THREE.CircleGeometry(0.28, 16), x, y + 0.76, z, tilt(-Math.PI / 2));
    kit.rod(m.get('chrome'), 0.06, [x, y + 0.3, z - 0.4], [x, y + 0.08, z - 2.2], 6);
  }
  kit.add(m.get('white'), new THREE.CylinderGeometry(0.5, 0.5, 1.6, 16), 26.5, y + 0.75, 20, tilt(0, 0, Math.PI / 2));
  for (const dx of [-0.5, 0.5]) kit.box(m.get('iron'), 0.1, 0.35, 0.9, 26.5 + dx, y, 20, 0);
}

function pergola(kit: Kit, m: VillaMaterials): void {
  for (const x of [-21.6, -16, -10.4]) kit.box(m.get('beam'), 0.14, 0.18, 8.1, x, 2.72, 1.9, 0.02);
  kit.box(m.get('beam'), 11.6, 0.18, 0.14, -16, 2.56, 5.8, 0.02);
  kit.box(m.get('beam'), 11.6, 0.18, 0.14, -16, 2.56, -1.78, 0.02);
  for (let z = -1.5; z < 6; z += 0.55) kit.box(m.get('woodLight'), 12, 0.07, 0.09, -16, 2.9, z, 0.012);
  // A vine creeping over one end, with lanterns hanging under the beams.
  const random = seeded(41);
  for (let i = 0; i < 26; i++) leaves(kit, m.get(i % 4 === 0 ? 'flowerPink' : 'leaf'), -21.8 + random() * 3.2, 2.97 + random() * 0.08, -1.2 + random() * 7, 0.45, 26, 0.1, random, 0.25);
  for (let i = 0; i < 10; i++) leaves(kit, m.get('leaf'), -21.6, 0.4 + i * 0.26, 5.9 + random() * 0.1, 0.18, 16, 0.08, random);
  for (const x of [-18.5, -13.5]) {
    kit.rod(m.get('iron'), 0.008, [x, 2.9, 3], [x, 2.35, 3]);
    kit.cyl(m.get('brass'), 0.04, 0.12, 0.08, x, 2.3, 3, 8);
    kit.cyl(m.get('lamp'), 0.11, 0.08, 0.2, x, 2.1, 3, 8);
  }
}

const isGym = (along: 'x' | 'z', at: number, mid: number): boolean =>
  along === 'x' ? (at === G.z0 || at === G.z1) && mid > G.x0 && mid < G.x1 : (at === G.x0 || at === G.x1) && mid > G.z0 && mid < G.z1;

// The gym is an open pavilion: black steel posts and beams with clear glass between, so the machines show from outside.
function gymSide(kit: Kit, m: VillaMaterials, along: 'x' | 'z', at: number, mid: number, length: number): void {
  const put = (material: MaterialName, from: number, long: number, y: number, height: number, deep: number) => {
    if (along === 'x') kit.box(m.get(material), long, height, deep, from, y, at);
    else kit.box(m.get(material), deep, height, long, at, y, from);
  };
  const panes = Math.max(1, Math.round(length / 2.4));
  for (let i = 0; i <= panes; i++) put('black', mid - length / 2 + (i * length) / panes, 0.1, 0, TOP, 0.14);
  put('black', mid, length, 0, 0.1, 0.16);
  for (const y of [2.5, TOP - 0.14]) put('black', mid, length, y, 0.14, 0.14);
  for (let i = 0; i < panes; i++) put('glass', mid - length / 2 + ((i + 0.5) * length) / panes, length / panes - 0.1, 0.1, 2.4, 0.012);
}

// Red and white striped awnings over the pavilion's two sides toward the pool, and a lit edge under them.
function gymAwnings(kit: Kit, m: VillaMaterials): void {
  const out = 1.5;
  const slope = Math.atan2(0.45, out);
  const sheet = (long: number, deep: number, x: number, y: number, z: number, yaw: number) => kit.with(x, y, z, yaw, () => {
    const cloth = new THREE.PlaneGeometry(long, Math.hypot(deep, 0.45), 1, 1);
    const uv = cloth.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * long) / 1.2, uv.getY(i));
    kit.add(m.get('awning'), cloth, 0, -0.225, -deep / 2, tilt(Math.PI / 2 - slope));
    for (let u = -long / 2 + 0.15; u < long / 2; u += 0.3) kit.box(m.get(Math.floor((u + long / 2) / 0.3) % 2 ? 'white' : 'fabricRed'), 0.3, 0.2, 0.015, u, -0.65, -deep);
    for (let u = -long / 2 + 0.05; u <= long / 2; u += long / 4 - 0.02) kit.rod(m.get('black'), 0.025, [u, -0.45, -deep + 0.03], [u, -0.45, -0.05]);
  });
  const [cx, cz] = [(G.x0 + G.x1) / 2, (G.z0 + G.z1) / 2];
  sheet(G.x1 - G.x0, out, cx, TOP + 0.05, G.z0 - VILLA_WALL_HALF, 0);
  sheet(G.z1 - G.z0, out, G.x0 - VILLA_WALL_HALF, TOP + 0.05, cz, Math.PI / 2);
  kit.box(m.get('strip'), G.x1 - G.x0 - 0.3, 0.05, 0.03, cx, 2.62, G.z0 - VILLA_WALL_HALF - 0.02);
}

// Inside the glazed pavilion: the mirror, the mats and the things on the walls of the gym.
function gymInside(kit: Kit, m: VillaMaterials): void {
  const y = VILLA_FLOOR.gym;
  for (const x of [21, 26, 31]) kit.box(m.get('strip'), 2.6, 0.06, 0.18, x, TOP - 0.12, (G.z0 + G.z1) / 2);
  kit.box(m.get('mirror'), 8, 2, 0.02, 25, 0.35, G.z1 - VILLA_WALL_HALF - 0.025);
  for (let x = 21; x <= 29; x += 2) kit.box(m.get('black'), 0.04, 2.04, 0.04, x, 0.33, G.z1 - VILLA_WALL_HALF - 0.04);
  for (const [x, z, material] of [[22.5, 17.5, 'towelBlue'], [23.8, 17.8, 'velvet'], [21, 19.8, 'fabricMustard']] as const) kit.box(m.get(material), 0.7, 0.025, 1.8, x, y, z, 0.012, tilt(0, 0.12));
  for (const [x, z] of [[29.5, 20.9], [30, 21.3]] as const) kit.cyl(m.get('black'), 0.13, 0.17, 0.3, x, y, z, 12);
  for (let k = 0; k < 3; k++) kit.box(m.get('white'), 0.5, 0.06, 0.32, 33.4, 0.95 + k * 0.065, 17, 0.02);
  kit.box(m.get('woodLight'), 0.4, 0.05, 1.2, 33.5, 0.88, 17.2, 0.01);
  for (let k = 0; k < 3; k++) bottle(kit, m, 33.45, 0.93, 17.55 + k * 0.12, 'glass');
  kit.box(m.get('screen'), 0.04, 0.8, 1.4, 33.83, 1.5, 14.5, 0.01);
  // A turf lane to sprint on, kettlebells and plates along the walls, pictures and a clock.
  kit.box(m.get('court'), 8.5, 0.008, 1.3, 24.5, y, 11.3);
  for (let x = 20.8; x < 28.6; x += 0.8) kit.box(m.get('white'), 0.04, 0.009, 1.3, x, y, 11.3);
  for (let k = 0; k < 5; k++) {
    const [x, r] = [30.2 + k * 0.42, 0.1 + k * 0.012];
    kit.ball(m.get(k % 2 ? 'black' : 'velvet'), r, x, y + r, 21.55);
    kit.add(m.get('black'), new THREE.TorusGeometry(r * 0.6, 0.022, 6, 10), x, y + r * 2, 21.55);
  }
  for (let k = 0; k < 4; k++) kit.cyl(m.get(k % 2 ? 'fabricRed' : 'black'), 0.24 - k * 0.03, 0.24 - k * 0.03, 0.07, 33.45, y + k * 0.075, 20.6, 18);
  for (const [z, material] of [[12.2, 'artThree'], [18.9, 'artTwo']] as const) {
    kit.box(m.get('black'), 0.03, 1.1, 1.8, 33.83, 1.1, z);
    kit.add(m.get(material), new THREE.PlaneGeometry(1.7, 1), 33.8, 1.65, z, tilt(0, -Math.PI / 2));
  }
  kit.add(m.get('white'), new THREE.CircleGeometry(0.28, 24), G.x0 + VILLA_WALL_HALF + 0.03, 2.25, 12.5, tilt(0, Math.PI / 2));
  kit.add(m.get('black'), new THREE.TorusGeometry(0.28, 0.025, 6, 24), G.x0 + VILLA_WALL_HALF + 0.035, 2.25, 12.5, tilt(0, Math.PI / 2));
  kit.box(m.get('black'), 0.015, 0.19, 0.02, G.x0 + VILLA_WALL_HALF + 0.05, 2.24, 12.5);
  kit.box(m.get('black'), 0.015, 0.02, 0.15, G.x0 + VILLA_WALL_HALF + 0.05, 2.24, 12.57);
}

// x, z, width, depth and which weave.
const RUGS: readonly (readonly [number, number, number, number, number])[] = [
  [-11.5, -19, 14, 4.6, 0], [-12, -10.2, 6.6, 4.4, 2], [-17, -5.2, 5, 4.4, 3], [-7.6, -5.4, 4.6, 3.6, 1], [-16.3, -14.3, 4, 4, 1],
  [3, -18, 12, 4.6, 2], [3, -12.6, 11.6, 3.4, 3], [3, -7.4, 5.4, 4, 1], [8.2, -15, 2.8, 4.6, 0], [6.8, -4.2, 3.4, 2.8, 0],
  [-27, -14.3, 6.4, 4.4, 2], [-28, -7.2, 4.2, 3.6, 3], [-27.6, -21.6, 10, 1.8, 0], [-23.1, -4.6, 4.2, 2.4, 1],
];

// Two brass rings of candles with strings of crystal, on a chain over the long table.
function chandelier(kit: Kit, m: VillaMaterials, x: number, z: number): void {
  kit.rod(m.get('brass'), 0.014, [x, 2.7, z], [x, TOP, z]);
  kit.cyl(m.get('brass'), 0.035, 0.05, 0.6, x, 2.12, z, 10);
  kit.ball(m.get('crystal'), 0.11, x, 2.05, z);
  for (const [r, y, arms] of [[0.62, 2.22, 10], [0.36, 2.55, 6]] as const) {
    kit.add(m.get('brass'), new THREE.TorusGeometry(r, 0.016, 6, 36), x, y, z, tilt(Math.PI / 2));
    for (let k = 0; k < arms; k++) {
      const a = (k / arms) * Math.PI * 2;
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      kit.rod(m.get('brass'), 0.01, [x, y + 0.14, z], [px, y, pz], 5);
      kit.cyl(m.get('white'), 0.015, 0.015, 0.1, px, y + 0.01, pz, 6);
      kit.ball(m.get('lamp'), 0.033, px, y + 0.14, pz, 1, 1.5, 1);
      for (let d = 0; d < 4; d++) kit.ball(m.get('crystal'), 0.024 - d * 0.002, x + Math.cos(a + 0.3) * r, y - 0.05 - d * 0.055, z + Math.sin(a + 0.3) * r, 1, 1.4, 1);
    }
  }
}

// Things that hang on the rooms' walls and lie on their floors: pictures, curtains, rugs, the chandelier.
function roomTrim(kit: Kit, m: VillaMaterials): void {
  const y = VILLA_FLOOR.house;
  const frame = (material: MaterialName, x: number, z: number, faceX: number, faceZ: number, w: number, h: number) => {
    const turn = tilt(0, Math.atan2(faceX, faceZ), 0);
    kit.add(m.get('brass'), new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.03), x + faceX * 0.02, 1.75, z + faceZ * 0.02, turn);
    kit.add(m.get(material), new THREE.PlaneGeometry(w, h), x + faceX * 0.042, 1.75, z + faceZ * 0.042, turn);
  };
  const north = H.z0 + VILLA_WALL_HALF + SKIN;
  frame('artOne', -15.1, north, 0, 1, 2.4, 1.2);
  frame('artTwo', -7.9, north, 0, 1, 2.4, 1.2);
  frame('artThree', -19.85, -13, 1, 0, 1.4, 1);
  frame('artTwo', -4.15, -17, -1, 0, 1.2, 0.9);
  frame('artOne', -3.85, -4.5, 1, 0, 1.3, 0.9);
  frame('artThree', 9.85, -16, -1, 0, 1.6, 1);
  frame('artTwo', -20.15, -13.4, -1, 0, 1.2, 0.9);
  frame('artOne', -33.85, -13, 1, 0, 1.4, 1);
  frame('artThree', 3, H.z0 + 0.17, 0, 1, 2.6, 1);
  frame('artOne', -4.15, -11, -1, 0, 1.4, 1);
  frame('artThree', -3.85, -12, 1, 0, 1.4, 1);
  // Each rug takes one of the four weaves on the sheet.
  for (const [i, [x, z, w, d, weave]] of RUGS.entries()) {
    const carpet = new THREE.PlaneGeometry(w, d);
    const uv = carpet.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) + (weave % 2)) / 2, (uv.getY(k) + 1 - Math.floor(weave / 2)) / 2);
    kit.add(m.get('rugs'), carpet, x, y + 0.008 + (i % 3) * 0.001, z, tilt(-Math.PI / 2));
  }
  // Heavy curtains to the floor either side of the south doors, on a rod.
  for (const door of VILLA_DOORS.filter((d) => d.along === 'x')) {
    const z = H.z1 - VILLA_WALL_HALF - 0.11;
    for (const end of [-1, 1]) {
      const cloth = new THREE.PlaneGeometry(1.05, 2.5, 30, 1);
      const at = cloth.getAttribute('position');
      for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 24) * 0.07);
      cloth.computeVertexNormals();
      kit.add(m.get('curtain'), cloth, door.centre + end * (door.width / 2 + 0.3), 1.29, z);
    }
    kit.rod(m.get('black'), 0.022, [door.centre - 2.4, 2.56, z], [door.centre + 2.4, 2.56, z], 8);
    // A black mat just inside the sill.
    kit.box(m.get('black'), 1.7, 0.018, 0.75, door.centre, VILLA_FLOOR.house, z - 0.45, 0.008);
  }
  chandelier(kit, m, -12, -10.2);
  // Pendant lamps low over the places people gather.
  for (const [x, z] of [[-28.3, -14.5], [-27, -14.5], [-25.7, -14.5], [-28, -7.2], [-23.1, -4.6], [-16.3, -14.3], [-17, -5.6], [-8, -15.4], [-15.1, -19.6], [-7.9, -19.6], [3, -7.4], [6.8, -4.3], [8.9, -15]] as const) {
    kit.rod(m.get('iron'), 0.006, [x, 2.45, z], [x, TOP, z], 5);
    kit.cyl(m.get('brass'), 0.06, 0.24, 0.18, x, 2.3, z, 16);
    kit.ball(m.get('lamp'), 0.085, x, 2.32, z, 1, 0.7, 1);
  }
  // Shoes and slippers by the wing's door to the terrace, towels over the chairs' end of the desk.
  for (const [x, z, a] of [[0.4, -3, 0.4], [0.62, -3.05, 0.2], [4.3, -2.7, -0.3], [4.52, -2.68, -0.1]] as const) kit.box(m.get('black'), 0.13, 0.07, 0.3, x, y, z, 0.035, tilt(0, a));
  tableLamp(kit, m, -4.5, y + 0.85, -15.2);
  cup(kit, m, -4.5, y + 0.85, -12.8, 'white');
}

// The small things too plain to be worth a model: bedside lamps, paddles, the clothes in the open cases.
function smallThings(kit: Kit, m: VillaMaterials): void {
  for (let i = 0; i < 6; i++) tableLamp(kit, m, -2.5 + 1.8 * i + 0.9, VILLA_FLOOR.house + 0.55, -14.42);
  for (const [z, yaw, colour] of [[-14.4, 1.1, 'fabricRed'], [-15.6, -0.6, 'towelBlue'], [-15.2, 0.2, 'fabricMustard']] as const) {
    kit.with(32.85, VILLA_FLOOR.lawn + 0.49, z, yaw, () => {
      kit.box(m.get(colour), 0.2, 0.018, 0.25, 0, 0, -0.06, 0.008);
      kit.box(m.get('black'), 0.036, 0.022, 0.13, 0, 0, 0.13, 0.008);
    });
  }
  VILLA_SOLIDS.filter((s) => s.key === 'villa.suitcase').forEach((s, i) => {
    const colours = (['towelBlue', 'white', 'fabricRed', 'fabricMustard', 'linen'] as const);
    for (const [x, row] of [[-0.17, 0], [0.13, 1]] as const) {
      for (let k = 0; k < 2 + ((i + row) % 2); k++) kit.box(m.get(colours[(i * 2 + row + k) % 5]!), 0.27 - k * 0.015, 0.035, 0.24, s.x + x, s.floor + 0.12 + k * 0.036, s.z + 0.1, 0.012);
    }
  });
}

export function buildHouse(kit: Kit, m: VillaMaterials): void {
  smallThings(kit, m);
  for (const box of VILLA_BUILDING_WALLS) dressWall(kit, m, box);
  for (const door of VILLA_DOORS) dressDoor(kit, m, door);
  roof(kit, m, H, true);
  roof(kit, m, G, false);
  solarPanels(kit, m);
  pergola(kit, m);
  gymAwnings(kit, m);
  gymRoof(kit, m);
  gymInside(kit, m);
  roomTrim(kit, m);
  // Windows between the doors and round the back and sides.
  for (const [mid, width, inside] of [[-32, 2, true], [-23.2, 2.4, true], [-16.5, 3, true], [-12, 1.6, false], [6.6, 1.6, false], [-2.2, 1.4, false]] as const) window_(kit, m, 'x', H.z1, mid, width, inside);
  for (const mid of [-30, -23, -16, -10, -2, 5]) window_(kit, m, 'x', H.z0, mid, 1.8, false);
  for (const mid of [-18.5, -8]) window_(kit, m, 'z', H.x0, mid, 1.8, false);
  for (const mid of [-18, -13]) window_(kit, m, 'z', H.x1, mid, 1.8, true);
  // Outdoor wall lights beside the doors, on the corners and round the gym.
  for (const x of [-29.6, -25.4, -9.6, -5.4, 0.4, 4.6, 8.6, -33]) wallLamp(kit, m, x, H.z1 + VILLA_WALL_HALF, 0, 1);
  for (const z of [-9.7, -5.3]) wallLamp(kit, m, H.x1 + VILLA_WALL_HALF, z, 1, 0);
  for (const z of [13.2, 17.8]) wallLamp(kit, m, G.x0 - VILLA_WALL_HALF, z, -1, 0);
}
