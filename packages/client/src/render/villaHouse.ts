import { VILLA_BUILDING_WALLS, VILLA_DOORS, VILLA_DOOR_HEIGHT, VILLA_FLOOR, VILLA_GYM_CLOTH, VILLA_GYM_RECT, VILLA_HOUSE_RECT, VILLA_SOLIDS, VILLA_WALL_HEIGHT, VILLA_WALL_HALF, type Box, type VillaDoor } from '@lodgy/shared';
import * as THREE from 'three';
import { leaves, tableLamp, bottle } from './villaThings';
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
  if (along === 'x') return at === H.z0 || at === G.z0 ? -1 : at === H.z1 || at === G.z1 ? 1 : 0;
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
  // The wide opening to the kitchen is plain plaster.
  // The wide door has its own glass leaves, solid things inside the opening.
  const glazed = width > 3 && door.leaf === 'open';
  const frame: MaterialName = glazed ? 'black' : width > 3 ? 'renderInside' : door.leaf === 'none' && !gym ? 'beam' : 'black';
  for (const end of [-1, 1]) put(frame, centre + (end * (width - 0.07)) / 2, 0.07, 0, VILLA_DOOR_HEIGHT, VILLA_WALL_HALF * 2 + 0.06);
  put(frame, centre, width, VILLA_DOOR_HEIGHT - 0.07, 0.07, VILLA_WALL_HALF * 2 + 0.06);
  if (door.leaf === 'none') return;
  put('chrome', centre, width, 0, VILLA_FLOOR.terrace + 0.006, VILLA_WALL_HALF * 2 + 0.08);
  if (door.leaf === 'half' || glazed) return;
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
    facing(kit, m, side === out ? 'window' : 'daylight', along, at, side, mid, width, 0.95, 1.35, 0.02);
    for (const edge of [-1, 0, 1]) facing(kit, m, 'black', along, at, side, mid + (edge * width) / 2, 0.05, 0.93, 1.39, deep);
    for (const y of [0.91, 2.28]) facing(kit, m, 'black', along, at, side, mid, width + 0.1, y, 0.06, deep);
    facing(kit, m, side === out ? 'coping' : 'white', along, at, side, mid, width + 0.24, 0.84, 0.07, 0.11);
  }
  facing(kit, m, 'render', along, at, out, mid, width + 0.5, 2.42, 0.12, 0.09);
}

function wallLamp(kit: Kit, m: VillaMaterials, x: number, z: number, faceX: number, faceZ: number): void {
  kit.box(m.get('iron'), 0.12, 0.28, 0.12, x + faceX * 0.06, 2.0, z + faceZ * 0.06, 0.02);
  kit.box(m.get('lamp'), 0.13, 0.12, 0.13, x + faceX * 0.07, 2.04, z + faceZ * 0.07, 0.03);
}

export interface Building { rect: typeof H; floor: number }

// The walls of the games room, the library and the breakfast room: windows with curtains, lights and pictures.
function furnishWalls(kit: Kit, m: VillaMaterials): void {
  const half = VILLA_WALL_HALF;
  const picture = (material: MaterialName, x: number, z: number, faceX: number, faceZ: number, w: number) => {
    const turn = tilt(0, Math.atan2(faceX, faceZ));
    kit.add(m.get('brass'), new THREE.BoxGeometry(w + 0.1, w * 0.7 + 0.1, 0.03), x + faceX * 0.02, 1.7, z + faceZ * 0.02, turn);
    kit.add(m.get(material), new THREE.PlaneGeometry(w, w * 0.7), x + faceX * 0.042, 1.7, z + faceZ * 0.042, turn);
  };
  // A window on a wall's inner face, between two curtains on their rail; (x, z) is on that face.
  const window = (x: number, z: number, faceX: number, faceZ: number, wide: number) =>
    kit.with(x, 0, z, Math.atan2(faceX, faceZ), () => {
      kit.box(m.get('daylight'), wide, 1.4, 0.02, 0, 0.9, 0.01);
      for (const dx of [-wide / 2, 0, wide / 2]) kit.box(m.get('black'), 0.07, 1.5, 0.06, dx, 0.85, 0.03);
      for (const y of [0.85, 2.3]) kit.box(m.get('black'), wide + 0.1, 0.08, 0.06, 0, y, 0.03);
      for (const end of [-1, 1]) {
        const cloth = new THREE.PlaneGeometry(0.55, 2.5, 22, 4);
        const at = cloth.getAttribute('position');
        for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 31) * 0.05);
        cloth.computeVertexNormals();
        kit.add(m.get('curtain'), cloth, end * (wide / 2 + 0.24), 1.3, 0.11);
      }
      kit.rod(m.get('brass'), 0.018, [-wide / 2 - 0.6, 2.58, 0.11], [wide / 2 + 0.6, 2.58, 0.11]);
    });
  const [west, hall, living] = [H.x0 + half, -24, -13];
  // Games room.
  window(hall + half, -4.4, 1, 0, 1.6);
  window(-15.4, H.z1 - half, 0, -1, 1.8);
  for (const [x, z, fx, fz] of [[hall + half, -10.9, 1, 0], [living - half, -5.4, -1, 0], [living - half, -12, -1, 0], [-19, -13 + half, 0, 1]] as const) wallLamp(kit, m, x, z, fx, fz);
  picture('artOne', hall + half, -10.9 + 1.0, 1, 0, 0.9);
  picture('artTwo', living - half, -7, -1, 0, 1.4);
  picture('artThree', -18.9, -13 + half, 0, 1, 1.3);
  // Library.
  window(hall + half, -15.6, 1, 0, 1.6);
  window(living - half, -15.2, -1, 0, 1.6);
  for (const [x, z, fx, fz] of [[hall + half, -21.6, 1, 0], [-18.75, -24 + half, 0, 1], [-14.4, -13 - half, 0, -1], [-22.6, -13 - half, 0, -1]] as const) wallLamp(kit, m, x, z, fx, fz);
  picture('artTwo', hall + half, -23, 1, 0, 0.9);
  picture('artOne', -20.4, -13 - half, 0, -1, 1.3);
  // Breakfast room.
  window(west, -4.2, 1, 0, 1.8);
  window(hall - half, -4.3, -1, 0, 1.6);
  window(-32.4, H.z1 - half, 0, -1, 1.6);
  for (const [x, z, fx, fz] of [[west, -6.2, 1, 0], [hall - half, -5.9, -1, 0], [-26.7, -13 + half, 0, 1], [-33, -13 + half, 0, 1]] as const) wallLamp(kit, m, x, z, fx, fz);
  picture('artTwo', -25.6, -13 + half, 0, 1, 1.2);
  picture('artOne', hall - half, -10.6, -1, 0, 1.4);
}

// The flat roof: the ceiling seen from inside, the roof's own tiles, and the parapet with its coping.
function roof(kit: Kit, m: VillaMaterials, rect: typeof H): void {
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
  // Beams over the sleeping wing only; the big room's ceiling is flat.
  for (let bx = -2; bx < rect.x1 - 1; bx += 2.4) kit.box(m.get('beam'), 0.14, 0.1, d - 0.4, bx, TOP - 0.099, z, 0.015);
}

// The ceiling of the living room and kitchen: dropped to 2.75 m, the tray over the sofa 25 cm higher with a hidden warm strip.
export const BIG_ROOM = { x0: -12.85, x1: -4.15, z0: -17.85, z1: -2.15, drop: 0.25 };
export const TRAY = { x0: -11.6, x1: -5.4, z0: -10.4, z1: -3.4 };
const LOW = TOP - BIG_ROOM.drop;
const grid = (xs: readonly number[], zs: readonly number[], y: number): [number, number, number][] => xs.flatMap((x) => zs.map((z): [number, number, number] => [x, y, z]));
// The small round spotlights set into the ceilings.
export const CEILING_LAMPS: readonly (readonly [number, number, number])[] = [
  ...grid([-10.6, -8.5, -6.4], [-2.75, -11.3], LOW), ...grid([-12.2, -4.8], [-4.4, -6.9, -9.4], LOW),
  ...grid([-11.2, -9.4, -7.6, -5.8], [-13.4, -16.8], LOW),
  ...grid([-21.5, -16], [-4.5, -10], TOP), ...grid([-21.5, -16], [-16, -21.5], TOP),
  ...grid([-31.5, -26.5], [-4.5, -10, -16, -21.5], TOP), ...grid([-10.5, -6.5], [-21], TOP),
];

function ceiling(kit: Kit, m: VillaMaterials): void {
  const { x0, x1, z0, z1 } = BIG_ROOM;
  const slab = (ax: number, bx: number, az: number, bz: number) => kit.box(m.get('ceiling'), bx - ax, BIG_ROOM.drop - 0.004, bz - az, (ax + bx) / 2, LOW, (az + bz) / 2);
  slab(x0, x1, z0, TRAY.z0);
  slab(x0, x1, TRAY.z1, z1);
  slab(x0, TRAY.x0, TRAY.z0, TRAY.z1);
  slab(TRAY.x1, x1, TRAY.z0, TRAY.z1);
  // The strip runs round the foot of the recess and washes its sides.
  for (const [z, side] of [[TRAY.z0, 1], [TRAY.z1, -1]] as const) {
    kit.box(m.get('lamp'), TRAY.x1 - TRAY.x0, 0.07, 0.012, (TRAY.x0 + TRAY.x1) / 2, LOW + 0.015, z + side * 0.008);
    kit.box(m.get('lamp'), TRAY.x1 - TRAY.x0, 0.012, 0.14, (TRAY.x0 + TRAY.x1) / 2, TOP - 0.014, z + side * 0.08);
  }
  for (const [x, side] of [[TRAY.x0, 1], [TRAY.x1, -1]] as const) {
    kit.box(m.get('lamp'), 0.012, 0.07, TRAY.z1 - TRAY.z0, x + side * 0.008, LOW + 0.015, (TRAY.z0 + TRAY.z1) / 2);
    kit.box(m.get('lamp'), 0.14, 0.012, TRAY.z1 - TRAY.z0 - 0.3, x + side * 0.08, TOP - 0.014, (TRAY.z0 + TRAY.z1) / 2);
  }
  for (const [x, y, z] of CEILING_LAMPS) {
    kit.cyl(m.get('coping'), 0.085, 0.085, 0.008, x, y - 0.008, z, 12);
    kit.cyl(m.get('lamp'), 0.055, 0.055, 0.012, x, y - 0.012, z, 10);
  }
  // Black-framed sliding windows in the living room's west wall, curtains to the floor, and the air conditioner between.
  const west = x0;
  const drape = (x: number, z: number, wide: number, facing: number) => {
    const cloth = new THREE.PlaneGeometry(wide, LOW - 0.06, Math.round(wide * 40), 8);
    const at = cloth.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 31) * 0.085);
    cloth.computeVertexNormals();
    kit.add(m.get('curtain'), cloth, x, (LOW - 0.06) / 2 + 0.05, z, tilt(0, facing));
  };
  for (const [z, wide] of [[-7.3, 2.0], [-3.9, 1.3]] as const) {
    kit.box(m.get('daylight'), 0.02, 1.4, wide, west + 0.01, 0.9, z);
    for (const dz of [-wide / 2, 0, wide / 2]) kit.box(m.get('black'), 0.07, 1.5, 0.08, west + 0.035, 0.85, z + dz);
    for (const y of [0.85, 2.3]) kit.box(m.get('black'), 0.07, 0.09, wide + 0.1, west + 0.035, y, z);
    for (const end of [-1, 1]) drape(west + 0.16, z + end * (wide / 2 + 0.22), 0.55, Math.PI / 2);
  }
  kit.box(m.get('white'), 0.22, 0.32, 1.05, west + 0.11, 2.34, -5.4, 0.06);
  kit.box(m.get('black'), 0.02, 0.025, 0.9, west + 0.225, 2.39, -5.4);
  // Curtains on the east wall, either side of the door to the wing and by the sliding door.
  for (const [z, wide] of [[-9.4, 0.7], [-5.6, 0.7], [-2.9, 1.3]] as const) drape(x1 - 0.14, z, wide, -Math.PI / 2);
  // Curtains either side of the sliding door.
  for (const end of [-1, 1]) drape(-7.5 + end * 2.45, z1 - 0.14, 1.1, Math.PI);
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

// The gym is a pavilion of dark boards on black posts, open toward the pool.
function gymSide(kit: Kit, m: VillaMaterials, along: 'x' | 'z', at: number, mid: number, length: number): void {
  const put = (material: MaterialName, from: number, long: number, y: number, height: number, deep: number) => {
    if (along === 'x') kit.box(m.get(material), long, height, deep, from, y, at);
    else kit.box(m.get(material), deep, height, long, at, y, from);
  };
  put('gymBoards', mid, length, 0, TOP, VILLA_WALL_HALF * 2 - 0.004);
  const bays = Math.max(1, Math.round(length / 3));
  for (let i = 0; i <= bays; i++) put('black', mid - length / 2 + (i * length) / bays, 0.12, 0, TOP, VILLA_WALL_HALF * 2 + 0.04);
}

// The white corrugated roof on its black frame, over dark boards, and the striped cloth hung at the pool-side end of the open front.
function gymShell(kit: Kit, m: VillaMaterials): void {
  const [cx, z0, z1] = [(G.x0 + G.x1) / 2, G.z0 - 0.6, G.z1 + 0.3];
  const [w, d, cz] = [G.x1 - G.x0 + 0.5, z1 - z0, (z0 + z1) / 2];
  kit.add(m.get('gymBoards'), new THREE.PlaneGeometry(w - 0.3, d - 0.3), cx, TOP - 0.002, cz, tilt(Math.PI / 2));
  kit.box(m.get('gymRoof'), w, 0.05, d, cx, TOP + 0.08, cz);
  for (let x = cx - w / 2 + 0.2; x < cx + w / 2; x += 0.45) kit.box(m.get('gymRoof'), 0.12, 0.05, d, x, TOP + 0.13, cz);
  for (const z of [z0 + 0.06, G.z0, G.z1]) kit.box(m.get('black'), w, 0.14, 0.12, cx, TOP - 0.07, z);
  for (const x of [G.x0, G.x1]) kit.box(m.get('black'), 0.12, 0.14, d, x, TOP - 0.07, cz);
  const long = VILLA_GYM_CLOTH;
  const cloth = new THREE.PlaneGeometry(long, TOP - 0.2, 40, 1);
  const position = cloth.getAttribute('position');
  const uv = cloth.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    position.setZ(i, Math.sin(position.getX(i) * 11) * 0.05);
    uv.setXY(i, (uv.getX(i) * long) / 0.9, uv.getY(i));
  }
  cloth.computeVertexNormals();
  kit.add(m.get('awning'), cloth, G.x0 + long / 2, (TOP - 0.2) / 2 + 0.08, G.z0 - VILLA_WALL_HALF - 0.09);
}

// Inside the pavilion: mirrors framed in warm light, the mats and the things on the walls.
function gymInside(kit: Kit, m: VillaMaterials): void {
  const y = VILLA_FLOOR.gym;
  const mirror = (along: 'x' | 'z', at: number, mid: number, width: number) => kit.with(along === 'x' ? mid : at, 0, along === 'x' ? at : mid, along === 'x' ? 0 : Math.PI / 2, () => {
    kit.box(m.get('gymMirror'), width, 2.05, 0.02, 0, 0.35, 0);
    for (const side of [-1, 1]) kit.box(m.get('lamp'), 0.17, 2.3, 0.05, (side * (width + 0.14)) / 2, 0.25, 0);
    for (const h of [0.25, 2.38]) kit.box(m.get('lamp'), width + 0.3, 0.17, 0.05, 0, h, 0);
  });
  // Warm lamps hung along the middle.
  for (const [x, z] of [[22, 14], [28, 14], [22, 18.5], [28, 18.5]] as const) {
    for (const side of [-0.8, 0.8]) kit.rod(m.get('iron'), 0.006, [x + side, TOP, z], [x + side, TOP - 0.3, z], 5);
    kit.box(m.get('black'), 2, 0.05, 0.2, x, TOP - 0.33, z);
    kit.box(m.get('lamp'), 1.9, 0.04, 0.14, x, TOP - 0.37, z);
  }
  for (let x = 20; x < 33; x += 3.1) mirror('x', G.z1 - VILLA_WALL_HALF - 0.03, x, 2.2);
  mirror('z', G.x1 - VILLA_WALL_HALF - 0.03, 17, 2.2);
  // The two mats of Tuesday's workout.
  for (const [x, z, name] of [[20.5, 18.25, 'towelBlue'], [30.2, 14.05, 'fabricMustard']] as const) kit.box(m.get(name), 0.85, 0.04, 1.95, x, y, z, 0.01);
  for (const [x, z] of [[29.5, 20.9], [30, 21.3]] as const) kit.cyl(m.get('black'), 0.13, 0.17, 0.3, x, y, z, 12);
  for (let k = 0; k < 3; k++) kit.box(m.get('white'), 0.5, 0.06, 0.32, 33.4, 0.95 + k * 0.065, 17, 0.02);
  kit.box(m.get('woodLight'), 0.4, 0.05, 1.2, 33.5, 0.88, 17.2, 0.01);
  for (let k = 0; k < 3; k++) bottle(kit, m, 33.45, 0.93, 17.55 + k * 0.12, 'glass');
  kit.box(m.get('screen'), 0.04, 0.8, 1.4, 33.81, 1.5, 14.5, 0.01);
  // Kettlebells and plates along the walls, pictures and a clock.
  for (let k = 0; k < 5; k++) {
    const [x, r] = [30.2 + k * 0.42, 0.1 + k * 0.012];
    kit.ball(m.get('black'), r, x, y + r, 21.55);
    kit.add(m.get('black'), new THREE.TorusGeometry(r * 0.6, 0.022, 6, 10), x, y + r * 2, 21.55);
  }
  for (let k = 0; k < 4; k++) kit.cyl(m.get('black'), 0.24 - k * 0.03, 0.24 - k * 0.03, 0.07, 33.45, y + k * 0.075, 20.6, 18);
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
  [3, -18, 12, 4.6, 2], [3, -12.6, 11.6, 3.4, 3], [3, -7.4, 5.4, 4, 1], [8.2, -15, 2.8, 4.6, 0], [6.8, -4.2, 3.4, 2.8, 0],
  [-20.5, -5.4, 6.4, 4.8, 0], [-18.3, -19, 7, 5.2, 2], [-30.3, -6.4, 5, 5.2, 1], [-26.7, -10.6, 3.8, 2.4, 3],
];

// Tiers of black rods and crystal drops, on a chain over the sofa's table.
function chandelier(kit: Kit, m: VillaMaterials, x: number, z: number): void {
  kit.rod(m.get('chrome'), 0.012, [x, 2.66, z], [x, TOP, z]);
  kit.cyl(m.get('chrome'), 0.07, 0.07, 0.03, x, TOP - 0.03, z, 12);
  for (const [r, y, count] of [[0.45, 2.48, 30], [0.34, 2.3, 22], [0.22, 2.16, 14], [0.1, 2.05, 7]] as const) {
    kit.add(m.get('black'), new THREE.TorusGeometry(r, 0.018, 6, 30), x, y + 0.14, z, tilt(Math.PI / 2));
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      if (r > 0.4) kit.box(m.get('black'), 0.03, 0.16, 0.03, px, y + 0.06, pz, 0, tilt(0, -a));
      else kit.ball(m.get('crystal'), 0.024, px, y + 0.09, pz, 1, 2.2, 1);
      kit.ball(m.get('crystal'), 0.022, px, y, pz, 1, 2.4, 1);
    }
  }
  kit.ball(m.get('lamp'), 0.11, x, 2.36, z);
}

// Things that hang on the rooms' walls and lie on their floors: pictures, curtains, rugs, the chandelier.
function roomTrim(kit: Kit, m: VillaMaterials): void {
  const y = VILLA_FLOOR.house;
  const frame = (material: MaterialName, x: number, z: number, faceX: number, faceZ: number, w: number, h: number) => {
    const turn = tilt(0, Math.atan2(faceX, faceZ), 0);
    kit.add(m.get('brass'), new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.03), x + faceX * 0.02, 1.75, z + faceZ * 0.02, turn);
    kit.add(m.get(material), new THREE.PlaneGeometry(w, h), x + faceX * 0.042, 1.75, z + faceZ * 0.042, turn);
  };
  frame('artOne', -3.85, -4.5, 1, 0, 1.3, 0.9);
  frame('artThree', 9.85, -16, -1, 0, 1.6, 1);
  frame('artThree', 3, H.z0 + 0.17, 0, 1, 2.6, 1);
  frame('artThree', -3.85, -12, 1, 0, 1.4, 1);
  // Each rug takes one of the four weaves on the sheet.
  for (const [i, [x, z, w, d, weave]] of RUGS.entries()) {
    const carpet = new THREE.PlaneGeometry(w, d);
    const uv = carpet.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) + (weave % 2)) / 2, (uv.getY(k) + 1 - Math.floor(weave / 2)) / 2);
    kit.add(m.get('rugs'), carpet, x, y + 0.008 + (i % 3) * 0.001, z, tilt(-Math.PI / 2));
  }
  // Heavy curtains either side of the other doors to the terrace, and a black mat inside each.
  for (const door of VILLA_DOORS.filter((d) => d.along === 'x' && d.at === H.z1)) {
    const z = H.z1 - VILLA_WALL_HALF - 0.11;
    if (door.width <= 3) for (const end of [-1, 1]) {
      const cloth = new THREE.PlaneGeometry(1.05, 2.88, 40, 8);
      const at = cloth.getAttribute('position');
      for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 31) * 0.085);
      cloth.computeVertexNormals();
      kit.add(m.get('curtain'), cloth, door.centre + end * (door.width / 2 + 0.3), 1.5, z);
    }
    kit.box(m.get('black'), 1.7, 0.018, 0.75, door.centre, VILLA_FLOOR.house, z - 0.45, 0.008);
  }
  chandelier(kit, m, -8.5, -6.9);
  frame('artTwo', -23.85, -4.5, 1, 0, 1.4, 1);
  frame('artThree', -20, -13.15, 0, -1, 1.8, 1);
  frame('artOne', -13.15, -16, -1, 0, 1.4, 1);
  frame('artOne', -33.85, -5, 1, 0, 1.4, 1);
  frame('artTwo', -24.15, -10.5, -1, 0, 1.4, 1);
  // Pendant lamps in the wing, low over the places people gather.
  for (const [x, z] of [[-30.5, -7.8], [-20.5, -5], [-16.8, -6.6], [-18.3, -18.8], [-29, -18.5], [-8.5, -21], [3, -7.4], [6.8, -4.3], [8.9, -15]] as const) {
    kit.rod(m.get('iron'), 0.006, [x, 2.45, z], [x, TOP, z], 5);
    kit.cyl(m.get('brass'), 0.06, 0.24, 0.18, x, 2.3, z, 16);
    kit.ball(m.get('lamp'), 0.085, x, 2.32, z, 1, 0.7, 1);
  }
  // Shoes and slippers by the wing's door to the terrace, towels over the chairs' end of the desk.
  for (const [x, z, a] of [[0.4, -3, 0.4], [0.62, -3.05, 0.2], [4.3, -2.7, -0.3], [4.52, -2.68, -0.1]] as const) kit.box(m.get('black'), 0.13, 0.07, 0.3, x, y, z, 0.035, tilt(0, a));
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
  roof(kit, m, H);
  ceiling(kit, m);
  solarPanels(kit, m);
  pergola(kit, m);
  gymShell(kit, m);
  gymInside(kit, m);
  roomTrim(kit, m);
  // Windows between the doors and round the back and sides.
  furnishWalls(kit, m);
  for (const [mid, width, inside] of [[-32, 2, true], [-21.5, 2.4, false], [-16.5, 3, true], [-12, 1.6, false], [6.6, 1.6, false], [-2.2, 1.4, false]] as const) window_(kit, m, 'x', H.z1, mid, width, inside);
  for (const mid of [-30, -23, -16, -10, -2, 5]) window_(kit, m, 'x', H.z0, mid, 1.8, false);
  for (const mid of [-18.5, -8]) window_(kit, m, 'z', H.x0, mid, 1.8, false);
  for (const mid of [-18, -13]) window_(kit, m, 'z', H.x1, mid, 1.8, true);
  // Outdoor wall lights beside the doors, on the corners and round the gym.
  for (const x of [-29.6, -25.4, -9.6, -5.4, 0.4, 4.6, 8.6, -33]) wallLamp(kit, m, x, H.z1 + VILLA_WALL_HALF, 0, 1);
  for (const z of [-9.7, -5.3]) wallLamp(kit, m, H.x1 + VILLA_WALL_HALF, z, 1, 0);
  for (const z of [13.2, 17.8]) wallLamp(kit, m, G.x0 - VILLA_WALL_HALF, z, -1, 0);
}
