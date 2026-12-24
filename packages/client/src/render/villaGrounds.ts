import { VILLA_COURT_RECT, VILLA_FLOOR, VILLA_GARDEN_WALL, VILLA_GATE, VILLA_HALF_X, VILLA_NORTH, VILLA_PERIMETER, VILLA_POOL_RECT, VILLA_SOLIDS, VILLA_SOUTH, VILLA_WALL_HALF, terrainHeightAt, type Box, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { Kit, seeded } from './villaKit';
import type { MaterialName, VillaMaterials } from './villaMaterials';
import { THINGS, leaves } from './villaThings';

const tilt = (x: number, y = 0, z = 0) => new THREE.Euler(x, y, z);
const P = VILLA_POOL_RECT;
// How far the land drawn round the grounds reaches.
const FAR = 500;

export const groundAt = (course: BuiltCourse, x: number, z: number): number => terrainHeightAt(course, x, z) ?? 0;

// Which floor a ground box of the shared course is drawn as.
export function floorOf(box: Box): MaterialName {
  const top = box.center.y + box.halfExtents.y;
  if (top < -0.01) return 'poolTile';
  const { x, z } = box.center;
  if (Math.abs(top - VILLA_FLOOR.court) < 0.005) return 'court';
  if (Math.abs(top - VILLA_FLOOR.terrace) < 0.005) return 'paving';
  if (Math.abs(top - VILLA_FLOOR.house) < 0.005) return z > -2 ? 'gymFloor' : x < -4 ? 'floorLiving' : 'floorWing';
  return 'lawn';
}

function flat(kit: Kit, m: VillaMaterials, material: MaterialName, x0: number, x1: number, z0: number, z1: number, y: number): void {
  kit.add(m.get(material), new THREE.PlaneGeometry(x1 - x0, z1 - z0), (x0 + x1) / 2, y, (z0 + z1) / 2, tilt(-Math.PI / 2));
}

// The lawn, floors and pool floor from the shared boxes, so that what is walked on is what is drawn.
function floors(kit: Kit, m: VillaMaterials, course: BuiltCourse): void {
  for (const box of course.ground) {
    const material = floorOf(box);
    const top = box.center.y + box.halfExtents.y;
    const { x, z } = box.center;
    const { x: hx, z: hz } = box.halfExtents;
    if (material === 'poolTile') kit.box(m.get(material), hx * 2, 0.05, hz * 2, x, top - 0.05, z);
    else if (material === 'lawn') flat(kit, m, material, x - hx, x + hx, z - hz, z + hz, top);
    else kit.box(m.get(material), hx * 2, top + 0.02, hz * 2, x, -0.02, z);
  }
}

// Stone paths of single flags with grass in the joints, from one point to another.
function path(kit: Kit, m: VillaMaterials, from: readonly [number, number], to: readonly [number, number], width: number, random: () => number): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
  kit.with(from[0], 0, from[1], yaw, () => {
    for (let at = 0.1; at < length - 0.3; ) {
      const deep = 0.45 + random() * 0.4;
      let across = -width / 2;
      while (across < width / 2 - 0.2) {
        const wide = Math.min(width / 2 - across, 0.55 + random() * 0.7);
        if (wide > 0.2) kit.box(m.get('flag'), wide - 0.07, 0.03 + random() * 0.008, deep - 0.07, across + wide / 2, 0, at + deep / 2, 0.012);
        across += wide;
      }
      at += deep;
    }
  });
}

function pool(kit: Kit, m: VillaMaterials): void {
  const w = P.x1 - P.x0;
  const d = P.z1 - P.z0;
  const cx = (P.x0 + P.x1) / 2;
  const cz = (P.z0 + P.z1) / 2;
  // The tiled sides, the coping round the lip, the lights under water and the ladder.
  for (const [x, z, sw, sd] of [[cx, P.z0 + 0.012, w, 0.02], [cx, P.z1 - 0.012, w, 0.02], [P.x0 + 0.012, cz, 0.02, d], [P.x1 - 0.012, cz, 0.02, d]] as const) {
    kit.box(m.get('poolTile'), sw, P.depth - 0.14, sd, x, -P.depth, z);
    kit.box(m.get('poolTile'), sw, 0.14, sd, x, -0.14, z);
  }
  // A broad band of warm brown stone round the water.
  for (let x = P.x0 - 0.5; x < P.x1 + 0.4; x += 1) for (const z of [P.z0 - 0.23, P.z1 + 0.23]) kit.box(m.get('poolStone'), 0.99, 0.06, 0.52, x + 0.5, 0, z, 0.02);
  for (let z = P.z0; z < P.z1 - 0.1; z += 1) for (const x of [P.x0 - 0.23, P.x1 + 0.23]) kit.box(m.get('poolStone'), 0.52, 0.06, 0.99, x, 0, z + 0.5, 0.02);
  // A pale strip of stone between the brown edge and the slabs.
  for (const [x0, x1, z0, z1] of [[P.x0 - 0.86, P.x1 + 0.86, P.z0 - 0.86, P.z0 - 0.5], [P.x0 - 0.86, P.x1 + 0.86, P.z1 + 0.5, P.z1 + 0.86], [P.x0 - 0.86, P.x0 - 0.5, P.z0 - 0.5, P.z1 + 0.5], [P.x1 + 0.5, P.x1 + 0.86, P.z0 - 0.5, P.z1 + 0.5]] as const) flat(kit, m, 'coping', x0, x1, z0, z1, 0.02);
  for (let x = P.x0 + 2; x < P.x1; x += 2.6) for (const [z, face] of [[P.z0 + 0.03, 1], [P.z1 - 0.03, -1]] as const) {
    kit.add(m.get('poolLamp'), new THREE.CircleGeometry(0.09, 14), x, -0.55, z, tilt(0, face > 0 ? 0 : Math.PI));
    kit.add(m.get('chrome'), new THREE.TorusGeometry(0.1, 0.014, 5, 16), x, -0.55, z);
  }
  for (const z of [4.6, 5.2]) {
    kit.rod(m.get('chrome'), 0.025, [P.x1 - 0.08, -0.7, z], [P.x1 - 0.08, 0.55, z], 8);
    kit.rod(m.get('chrome'), 0.025, [P.x1 - 0.08, 0.55, z], [P.x1 + 0.35, 0.45, z], 8);
    kit.rod(m.get('chrome'), 0.025, [P.x1 + 0.35, 0.45, z], [P.x1 + 0.35, 0, z], 8);
  }
  for (const y of [-0.55, -0.3]) kit.box(m.get('chrome'), 0.12, 0.025, 0.6, P.x1 - 0.1, y, 4.9);
  // A ring and a ball left floating.
  kit.add(m.get('fabricRed'), new THREE.TorusGeometry(0.38, 0.12, 8, 20), 19.4, -0.11, 4.4, tilt(Math.PI / 2));
  kit.ball(m.get('lemon'), 0.2, 16.4, -0.06, 1.3);
  // Stone paving round the water.
  flat(kit, m, 'paving', P.x0 - 2, P.x0, -3.6, 8, 0.012);
  flat(kit, m, 'paving', P.x0, P.x1, -3.6, P.z0, 0.012);
  flat(kit, m, 'paving', P.x0, P.x1, P.z1, 8, 0.012);
  flat(kit, m, 'paving', P.x1, P.x1 + 2.6, -3.6, 8, 0.012);
  // Towels on the stones.
  for (const [x, z, a] of [[13, 7.2, 0.2], [20.4, 7.1, -0.4]] as const) kit.box(m.get('towelBlue'), 1.7, 0.025, 0.8, x, 0.012, z, 0.01, tilt(0, a));
}

// The court's surround, its posts' wires and the balls about.
function courtTrim(kit: Kit, m: VillaMaterials): void {
  // Pickleball: a blue court with white lines and kitchen lines, on the green surround.
  const C = VILLA_COURT_RECT;
  const [cx, cz] = [(C.x0 + C.x1) / 2, (C.z0 + C.z1) / 2];
  const top = VILLA_FLOOR.court;
  flat(kit, m, 'courtBlue', cx - 3.05, cx + 3.05, cz - 6.7, cz + 6.7, top + 0.006);
  flat(kit, m, 'court', cx - 3.05, cx + 3.05, cz - 2.13, cz + 2.13, top + 0.009);
  const line = (x0: number, x1: number, z0: number, z1: number) => flat(kit, m, 'white', x0, x1, z0, z1, top + 0.012);
  for (const x of [cx - 3.05, cx + 3.0]) line(x, x + 0.05, cz - 6.7, cz + 6.7);
  for (const z of [cz - 6.7, cz - 2.15, cz + 2.1, cz + 6.65]) line(cx - 3.05, cx + 3.05, z, z + 0.05);
  for (const [z0, z1] of [[cz - 6.7, cz - 2.15], [cz + 2.15, cz + 6.7]] as const) line(cx - 0.025, cx + 0.025, z0, z1);
  for (const z of [C.z0 + 0.1, C.z1 - 0.1]) kit.box(m.get('iron'), C.x1 - C.x0, 0.08, 0.08, cx, top, z);
  for (const z of [-23.8, -6.2]) for (const y of [0.5, 1.2, 1.95]) kit.rod(m.get('iron'), 0.008, [20.2, y, z], [31.8, y, z]);
  for (const [x, z] of [[22, -9], [29.5, -20], [24, -21.5], [30.5, -8]] as const) kit.ball(m.get('lemon'), 0.037, x, VILLA_FLOOR.court + 0.037, z);
  flat(kit, m, 'paving', 32, 34.2, -18.5, -11.5, 0.012);
}

// The perimeter wall in render with tiles along its top.
function wallRun(kit: Kit, m: VillaMaterials, box: Box, lite: boolean, random: () => number): void {
  const along = box.halfExtents.x > box.halfExtents.z;
  const length = 2 * (along ? box.halfExtents.x : box.halfExtents.z);
  const height = box.halfExtents.y * 2;
  kit.with(box.center.x, 0, box.center.z, along ? 0 : Math.PI / 2, () => {
    kit.box(m.get('ochre'), length, height - 0.02, VILLA_WALL_HALF * 2, 0, 0, 0);
    kit.box(m.get('plinth'), length, 0.4, VILLA_WALL_HALF * 2 + 0.06, 0, 0, 0);
    // The ivy that tops the garden wall, hanging a little down both faces.
    for (let x = -length / 2 + 0.2; x < length / 2; x += lite ? 0.95 : 0.55) {
      leaves(kit, m.get('leaf'), x, height + 0.04, 0, 0.45, lite ? 12 : 36, lite ? 0.27 : 0.17, random, 0.6);
      leaves(kit, m.get('leaf'), x + 0.2, height - 0.25 - random() * 0.3, random() < 0.5 ? -0.2 : 0.2, 0.26, lite ? 4 : 10, lite ? 0.14 : 0.11, random);
    }
    // Creepers climbing the plaster.
    for (let x = -length / 2 + 1.5; x < length / 2 - 1; x += lite ? 5 : 2.6) {
      const face = (random() < 0.5 ? -1 : 1) * (VILLA_WALL_HALF + 0.03);
      let [u, y] = [x + random(), 0];
      while (y < height - 0.5) {
        const [nu, ny] = [u + (random() - 0.5) * 0.7, y + 0.35 + random() * 0.25];
        kit.rod(m.get('woodDark'), 0.012, [u, y, face], [nu, ny, face], 3);
        leaves(kit, m.get('leaf'), nu, ny, face, 0.16, lite ? 5 : 8, 0.09, random);
        [u, y] = [nu, ny];
      }
    }
    for (let x = -length / 2 + 6; x < length / 2; x += 12) kit.box(m.get('ochre'), 0.5, height + 0.05, VILLA_WALL_HALF * 2 + 0.12, x, 0, 0, 0.02);
  });
}

function namePlate(kit: Kit, m: VillaMaterials): void {
  // The name plate beside the gate, facing the road.
  kit.add(m.get('brass'), new THREE.BoxGeometry(1.25, 0.75, 0.03), 5.6, 1.7, VILLA_GATE.z + 0.17);
  kit.add(m.get('plate'), new THREE.PlaneGeometry(1.15, 0.65), 5.6, 1.7, VILLA_GATE.z + 0.19);
}

function perimeter(kit: Kit, m: VillaMaterials, lite: boolean): void {
  const random = seeded(63);
  for (const box of VILLA_PERIMETER) wallRun(kit, m, box, lite, random);
  namePlate(kit, m);
}

// The wall along the road, its pillars, the iron leaves open and the name plate: the front of the villa, in the villa's own coordinates.
export function gateFront(kit: Kit, m: VillaMaterials, lite: boolean): void {
  const random = seeded(63);
  for (const box of VILLA_PERIMETER) if (box.center.z === VILLA_GATE.z) wallRun(kit, m, box, lite, random);
  namePlate(kit, m);
  for (const solid of VILLA_SOLIDS) {
    if (solid.key !== 'proc.gateLeaf' && solid.key !== 'proc.pillar') continue;
    kit.with(solid.x, 0, solid.z, 0, () => THINGS[solid.key]!(kit, m, solid));
  }
}

// The gravel court inside the gate and the small street front beyond it.
function gateAndStreet(kit: Kit, m: VillaMaterials): void {
  flat(kit, m, 'gravel', -9, 9, 18, VILLA_GATE.z - 0.2, 0.008);
  for (const x of [-9.1, 9.1]) kit.box(m.get('coping'), 0.2, 0.08, 11.8, x, 0, 24, 0.03);
  flat(kit, m, 'gravel', -4.2, 4.2, VILLA_GATE.z - 0.2, 32, 0.008);
  flat(kit, m, 'street', -VILLA_HALF_X + 0.2, VILLA_HALF_X - 0.2, 32, 33.2, 0.006);
  flat(kit, m, 'paving', -14, 14, 33.2, VILLA_SOUTH - 0.2, 0.012);
  for (let x = -14; x < 14; x += 0.8) kit.box(m.get('coping'), 0.76, 0.09, 0.22, x + 0.4, 0, 33.2, 0.02);
  // Shop fronts against the far wall: doors, windows with goods, striped awnings and their signs.
  const front = VILLA_SOUTH - VILLA_WALL_HALF;
  for (const [x, sign] of [[-8, 'signBank'], [8, 'signShop'], [-3, 'signShop'], [3, undefined], [-13, undefined], [13, undefined]] as const) {
    kit.box(m.get('beam'), 1.3, 2.3, 0.06, x, 0, front - 0.03, 0.01);
    kit.box(m.get('black'), 1.1, 2.15, 0.03, x, 0.03, front - 0.075);
    kit.ball(m.get('brass'), 0.04, x + 0.4, 1.05, front - 0.11);
    for (const side of [-1.35, 1.35]) {
      kit.box(m.get('window'), 0.9, 0.9, 0.04, x + side, 1.0, front - 0.03);
      for (const edge of [-0.47, 0.47]) kit.box(m.get('beam'), 0.06, 1.02, 0.07, x + side + edge, 0.94, front - 0.035);
      kit.box(m.get('coping'), 1.1, 0.07, 0.16, x + side, 0.9, front - 0.08, 0.015);
    }
    if (sign) {
      kit.add(m.get(sign), new THREE.PlaneGeometry(1.5, 0.75), x, 2.9, VILLA_SOUTH - 1.62, tilt(0, Math.PI));
      kit.add(m.get('canvas'), new THREE.BoxGeometry(3.4, 0.04, 1.7), x, 2.5, front - 0.75, tilt(-0.24));
    } else kit.add(m.get('fabricRed'), new THREE.BoxGeometry(2.2, 0.04, 0.9), x, 2.45, front - 0.4, tilt(-0.3));
  }
}

// The curved cloth roof over the gazebo's four posts.
function gazebo(kit: Kit, m: VillaMaterials): void {
  const posts = VILLA_SOLIDS.filter((s) => s.key === 'proc.gazeboPost');
  const x = posts.reduce((sum, p) => sum + p.x, 0) / posts.length;
  const z = posts.reduce((sum, p) => sum + p.z, 0) / posts.length;
  const top = posts[0]!.h;
  for (const dz of [-1.2, 1.2]) kit.box(m.get('terracotta'), 2.6, 0.08, 0.1, x, top, z + dz, 0.012);
  const arch = (dx: number) => {
    for (let k = 0; k < 10; k++) {
      const at = (i: number): [number, number, number] => [x + dx, top + 0.06 + Math.sin((i / 10) * Math.PI) * 0.55, z - 1.3 + (i / 10) * 2.6];
      kit.rod(m.get('terracotta'), 0.03, at(k), at(k + 1), 5);
    }
  };
  for (const dx of [-1.2, 1.2]) arch(dx);
  const cloth = new THREE.PlaneGeometry(2.7, 2.6, 1, 12);
  const position = cloth.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const v = position.getY(i);
    position.setXYZ(i, position.getX(i), Math.sin((v / 2.6 + 0.5) * Math.PI) * 0.55, -v);
  }
  cloth.computeVertexNormals();
  kit.add(m.get('cloth'), cloth, x, top + 0.11, z);
}

// The mosaic floor of the blue corner, the white pebbles round the two palms, and flags over the lawn to the gym.
function corner(kit: Kit, m: VillaMaterials): void {
  flat(kit, m, 'cobalt', 16.5, 19.8, 6.9, VILLA_GARDEN_WALL.z, 0.022);
  const random = seeded(29);
  for (const [x, z] of [[15.7, 8.4], [21.5, 8.6]] as const) for (let k = 0; k < 46; k++) {
    const [a, r] = [random() * Math.PI * 2, 0.3 + random() * 0.28];
    kit.ball(m.get('white'), 0.045 + random() * 0.025, x + Math.cos(a) * r, 0.02, z + Math.sin(a) * r, 1, 0.55, 1);
  }
  for (let z = 6.6; z < 9.8; z += 0.75) kit.box(m.get('coping'), 1.1, 0.03, 0.55, 26, 0, z, 0.012);
}

// Low garden lamps along the paths.
export const PATH_LAMPS: readonly (readonly [number, number])[] = [
  [-3, 1.5], [3, 10], [-3, 12.5], [3, 22], [-3, 23.5], [8, 16.6], [14, 16.6], [8, -6.2], [17, -9], [-12, 11.5], [-24, 11], [10.6, 9], [25, 8.6],
];

// Beds of earth with lavender, climbing bougainvillea on the walls, tufts at the feet of things.
function planting(kit: Kit, m: VillaMaterials, course: BuiltCourse, lite: boolean): void {
  const random = seeded(97);
  const lavender = (x0: number, x1: number, z0: number, z1: number, count: number) => {
    kit.box(m.get('soil'), x1 - x0, 0.04, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, 0.015);
    for (let i = 0; i < (lite ? count / 2 : count); i++) {
      const x = x0 + 0.15 + random() * (x1 - x0 - 0.3);
      const z = z0 + 0.15 + random() * (z1 - z0 - 0.3);
      leaves(kit, m.get('leafGrey'), x, 0.14, z, 0.17, 14, 0.07, random, 0.6);
      for (let k = 0; k < 5; k++) {
        const top: [number, number, number] = [x + (random() - 0.5) * 0.36, 0.38 + random() * 0.18, z + (random() - 0.5) * 0.36];
        kit.rod(m.get('leafGrey'), 0.004, [x, 0.1, z], top, 3);
        kit.cyl(m.get('flowerPurple'), 0, 0.025, 0.13, top[0], top[1] - 0.04, top[2], 4);
      }
    }
  };
  lavender(-4.3, -3.2, 2.6, 8, 16);
  lavender(3.2, 4.3, 10, 14, 10);
  lavender(-4.3, -3.2, 10, 15, 14);
  lavender(-33, -23, 8.6, 9.5, 24);
  // Bougainvillea spilling over the outer wall, thicker low down and trailing off.
  const inner = VILLA_HALF_X - VILLA_WALL_HALF - 0.1;
  for (const [x, z, spread] of [[-inner, -20, 3], [-inner, -2, 4], [-inner, 14, 3.5], [-26, 29.7, 4], [-14, 29.7, 3], [15, 29.7, 3.5], [30, 29.7, 4], [inner, 3, 4], [inner, 19, 3], [-10, VILLA_NORTH + 0.3, 3.5], [16, VILLA_NORTH + 0.3, 3]] as const) {
    const alongX = Math.abs(x) < inner - 0.01;
    for (let i = 0; i < (lite ? 16 : 30); i++) {
      const off = (random() - 0.5) * spread;
      const high = 0.5 + random() * 2.6 * (1 - Math.abs(off) / spread);
      const px = alongX ? x + off : x;
      const pz = alongX ? z : z + off;
      leaves(kit, m.get(random() < 0.55 ? 'flowerPink' : 'leaf'), px, high, pz, 0.34, lite ? 14 : 24, 0.09, random);
    }
    for (let i = 0; i < 4; i++) {
      const off = (random() - 0.5) * spread * 0.6;
      kit.rod(m.get('woodDark'), 0.02, [alongX ? x : x, 0, alongX ? z : z], [alongX ? x + off : x, 1.4 + random(), alongX ? z : z + off]);
    }
  }
  // Tufts where mower and feet do not reach: along the walls, round the tree feet and on the mounds.
  const tuft = (x: number, z: number) => {
    const y = groundAt(course, x, z);
    for (let k = 0; k < 7; k++) {
      const blade = new THREE.ConeGeometry(0.018, 0.16 + random() * 0.14, 3);
      blade.translate(0, 0.1, 0);
      kit.add(m.get(random() < 0.8 ? 'leaf' : 'leafGrey'), blade, x + (random() - 0.5) * 0.2, y, z + (random() - 0.5) * 0.2, tilt((random() - 0.5) * 0.9, 0, (random() - 0.5) * 0.9));
    }
  };
  for (const [x0, x1, z0, z1, count] of [
    [-39.7, -39, -29, 29, 90], [39, 39.7, -29, 29, 90], [-39, 39, -29.7, -29, 80], [-39, -9.5, 29, 29.7, 40], [9.5, 39, 29, 29.7, 40],
    [-34, 10, -25.3, -24.4, 50], [-35.4, -34.4, -24, -2, 24], [34.3, 35.3, 10, 22, 16], [18, 34, 22.3, 23.2, 24],
    [-32, -22, 15, 24, 70], [9, 17, 19, 27, 26], [-39, -36, -14, 6, 30], [34, 39, -18, 2, 30],
  ] as const) {
    for (let i = 0; i < (lite ? count / 3 : count); i++) {
      const x = x0 + random() * (x1 - x0);
      const z = z0 + random() * (z1 - z0);
      // In clumps of three, not evenly.
      for (let k = 0; k < 3; k++) tuft(x + (random() - 0.5) * 0.7, z + (random() - 0.5) * 0.7);
    }
  }
}

// The town the villa stands in: walled yards, flat roofs and lanes, all from the villa's own materials.
function neighbourhood(kit: Kit, m: VillaMaterials, lite: boolean): void {
  const random = seeded(77);
  const step = 24;
  const reach = lite ? 3 : 4;
  for (let i = -reach; i <= reach; i++) for (let k = -reach; k <= reach; k++) {
    const [cx, cz] = [i * step, k * step + 5];
    if (Math.abs(cx) < 66 && Math.abs(cz - 5) < 56) continue;
    const [w, d] = [13 + random() * 6, 13 + random() * 6];
    const [hx, hz] = [cx + (random() - 0.5) * 3, cz + (random() - 0.5) * 3];
    // East of the grounds the land is bare red earth, dry shrubs and then olive groves.
    if (cx > 40 && cz > -20) {
      for (let a = -8; a <= 8; a += lite ? 8 : 5.3) for (let b = -8; b <= 8; b += lite ? 8 : 5.3) {
        const [x, z] = [hx + a + random() * 2, hz + b + random() * 2];
        if (cx < 60) kit.ball(m.get('soil'), 0.35 + random() * 0.3, x, 0.2, z, 1, 0.7, 1);
        else {
          kit.cyl(m.get('woodDark'), 0.12, 0.2, 1.3, x, 0, z, 5);
          kit.ball(m.get('leafGrey'), 1.3 + random() * 0.6, x, 2.1, z, 1, 0.75, 1);
        }
      }
      continue;
    }
    flat(kit, m, random() < 0.45 ? 'lawn' : 'gravel', hx - w / 2, hx + w / 2, hz - d / 2, hz + d / 2, 0);
    for (const [x, z, a, b] of [[hx, hz - d / 2, w, 0.3], [hx, hz + d / 2, w, 0.3], [hx - w / 2, hz, 0.3, d], [hx + w / 2, hz, 0.3, d]] as const) kit.box(m.get('render'), a, 2.2, b, x, 0, z, 0);
    const [bw, bd, bh] = [w * (0.45 + random() * 0.25), d * (0.4 + random() * 0.2), random() < 0.35 ? 6.2 : 3.4];
    const [bx, bz] = [hx - (w - bw) / 2 + 0.6, hz - (d - bd) / 2 + 0.6];
    kit.box(m.get(random() < 0.5 ? 'render' : 'terracotta'), bw, bh, bd, bx, 0, bz, 0);
    kit.box(m.get('roofTop'), bw + 0.3, 0.2, bd + 0.3, bx, bh, bz, 0);
    kit.box(m.get('white'), 1.2, 0.9, 1.2, bx + bw / 4, bh + 0.2, bz - bd / 5, 0);
    for (let y = 1.2; y < bh - 1; y += 2.8) for (let x = -bw / 2 + 1.2; x < bw / 2 - 0.8; x += 2.4) for (const side of [-1, 1]) kit.box(m.get('window'), 0.9, 1.1, 0.06, bx + x, y, bz + side * (bd / 2 + 0.02), 0);
    for (let n = 0; n < 2; n++) kit.ball(m.get('leaf'), 1 + random(), hx + w / 4 - n * 2, 2.1, hz + d / 4 - random() * 3, 1, 0.8, 1);
  }
  // The bare land is broken up: patches of darker and stony ground, ploughed and green field strips, two tracks.
  const outside = (x: number, z: number, pad: number) => Math.abs(x) > 58 + pad || z < -48 - pad || z > 62 + pad;
  for (let i = 0; i < (lite ? 110 : 240); i++) {
    const [x, z, r] = [(random() - 0.5) * 260, (random() - 0.5) * 260, 2 + random() * 7];
    if (!outside(x, z, r)) continue;
    const patch = new THREE.CircleGeometry(r, 7);
    patch.scale(1, 0.4 + random() * 0.6, 1).rotateZ(random() * Math.PI);
    kit.add(m.get(random() < 0.55 ? 'soil' : 'gravel'), patch, x, -0.017 + random() * 0.004, z, tilt(-Math.PI / 2));
  }
  for (const [x, z] of [[-92, -84], [88, -90], [-96, 82], [94, 86], [0, -104], [8, 104]] as const) {
    for (let k = 0; k < 9; k++) flat(kit, m, k % 3 === 0 ? 'soil' : 'lawn', x - 15, x + 15, z - 14 + k * 3.2, z - 14 + k * 3.2 + 2.4, -0.009);
  }
  for (const [from, to] of [[-130, -62], [62, 130]] as const) for (let x = from; x < to; x += 4) flat(kit, m, 'gravel', x, x + 4.4, 16 + Math.sin(x * 0.07) * 9 - 1.6, 16 + Math.sin(x * 0.07) * 9 + 1.6, -0.006);
  for (const x of [-60, 60]) flat(kit, m, 'street', x - 2, x + 2, -110, 120, -0.01);
  for (const z of [-48, 60]) flat(kit, m, 'street', -110, 110, z - 2, z + 2, -0.008);
}

export function buildGrounds(kit: Kit, m: VillaMaterials, course: BuiltCourse, lite: boolean): void {
  floors(kit, m, course);
  // The land beyond the walls, round the grounds and never under the pool.
  for (const [x0, x1, z0, z1] of [[-FAR, FAR, -FAR, VILLA_NORTH], [-FAR, FAR, VILLA_SOUTH, FAR], [-FAR, -VILLA_HALF_X, VILLA_NORTH, VILLA_SOUTH], [VILLA_HALF_X, FAR, VILLA_NORTH, VILLA_SOUTH]] as const) flat(kit, m, 'earth', x0, x1, z0, z1, -0.02);
  const random = seeded(11);
  // From the gravel court to the front doors, the court, the gym and along the terrace.
  path(kit, m, [0, 18], [0, -1.9], 4.6, random);
  path(kit, m, [2.4, 15.5], [17.85, 15.5], 1.6, random);
  path(kit, m, [10.2, -7.5], [19.9, -7.5], 1.5, random);
  path(kit, m, [2.4, 1], [2.4, -1.9], 1.4, random);
  path(kit, m, [-7.5, 14], [-7.5, 8.1], 1.4, random);
  path(kit, m, [-7.5, 14], [-2.4, 14], 1.4, random);
  pool(kit, m);
  gazebo(kit, m);
  corner(kit, m);
  courtTrim(kit, m);
  neighbourhood(kit, m, lite);
  perimeter(kit, m, lite);
  gateAndStreet(kit, m);
  planting(kit, m, course, lite);
  // The lit heads of the path lamps, inside the models' glass.
  for (const [x, z] of PATH_LAMPS) kit.box(m.get('lamp'), 0.1, 0.1, 0.1, x, groundAt(course, x, z) + 0.41, z);
}

