import * as THREE from 'three';
import { WalkBatch, newLight } from './walkBatch';
import { GROUND_TOP, blob, bouquet, chimney, frenchWindow, mansard, noise, quoins, rustic, wall, type Hole } from './walkFacade';
import { shadow } from './walkFurniture';
import { BAND, CORNICE, brick, face, halo, label, mould, soft, sheet, turned, type Pen, type WalkSurfaces } from './walkShapes';

// The house of the one who has arrived: it stands before the others, with a lamp, a door that opens and a window that lights.

export const HOME_Z = -2.6;
export const HOME_HALF = 2.55;
const STONE = 0xe6d2ac;
const PAINT = 0x1f5a56;
const DOOR = { half: 0.8, spring: 2.35, hinge: -0.17 } as const;
const UPPER = { x0: -0.68, x1: 0.68, y0: 3.95, y1: 5.9 } as const;

export interface Home {
  root: THREE.Group;
  // Each from 0 to 1.
  update(lamp: number, door: number, window: number): void;
  // The materials the dawn tints.
  lit: THREE.MeshBasicMaterial[];
  dispose(): void;
}

export function createHome(s: WalkSurfaces, materials: Map<string, THREE.MeshBasicMaterial>): Home {
  const root = new THREE.Group();
  root.name = 'home';
  const light = newLight();
  light.pools.push({ x: 0, y: 3.3, z: -1.9, reach: 3, colour: [0.75, 0.48, 0.2] });
  for (const y of [GROUND_TOP, 7]) light.shades.push({ x0: -HOME_HALF, x1: HOME_HALF, y, z: HOME_Z + 0.02, drop: 0.55, strength: 0.34 });
  const geometries: THREE.BufferGeometry[] = [];
  const own: THREE.MeshBasicMaterial[] = [];

  const part = (name: string, build: (pen: Pen) => void, store = materials): THREE.Group => {
    const batch = new WalkBatch(light, store);
    build({ ...batch.brush(), s });
    const group = batch.build().get('shell')!;
    group.name = name;
    for (const mesh of group.children as THREE.Mesh[]) geometries.push(mesh.geometry);
    return group;
  };
  // A thing whose colour or strength changes, with a material of its own.
  const changing = (name: string, build: (pen: Pen) => void): { group: THREE.Group; materials: THREE.MeshBasicMaterial[] } => {
    const store = new Map<string, THREE.MeshBasicMaterial>();
    const group = part(name, build, store);
    own.push(...store.values());
    return { group, materials: [...store.values()] };
  };

  const fixed = part('home-front', (pen) => {
    const z = HOME_Z;
    const door: Hole = { x0: -DOOR.half, x1: DOOR.half, y0: 0, y1: DOOR.spring, arch: true };
    const sides: Hole[] = [-1.75, 1.75].flatMap((cx) => [{ x0: cx - 0.36, x1: cx + 0.36, y0: 1.0, y1: 2.6 }, { x0: cx - 0.36, x1: cx + 0.36, y0: 3.95, y1: 5.9 }]);
    wall(pen, -HOME_HALF, HOME_HALF, 0, 7, [door, UPPER, ...sides], STONE, z, 0.52);
    rustic(pen, -HOME_HALF, HOME_HALF, [door, ...sides], STONE, z);
    for (const side of [-1, 1]) {
      const x = side * HOME_HALF;
      brick(pen, x - 0.03, x + 0.03, 0, 7, -3, z, STONE, pen.s.stone);
      quoins(pen, x - side * 0.26, GROUND_TOP + 0.3, 6.8, STONE, z);
    }
    for (const h of sides) frenchWindow(pen, (h.x0 + h.x1) / 2, h.y0, 0.72, h.y1 - h.y0, STONE, { shutters: h.y0 > 2 ? 'open' : 'closed', shutter: 0x6f9a94, keystone: h.y0 < 2 }, z);
    mould(pen, -HOME_HALF, HOME_HALF, GROUND_TOP, z, CORNICE, STONE);
    mould(pen, -HOME_HALF, HOME_HALF, 6.45, z, BAND, STONE);
    mansard(pen, -HOME_HALF, HOME_HALF, 7.0, STONE, [-1.5, 1.5], z);
    chimney(pen, -1.9, 8.1, z - 0.55, 0.9);
    // The door's stone surround and its iron fan.
    for (const x of [-DOOR.half - 0.17, DOOR.half + 0.17]) {
      soft(pen, pen.s.stone, x, DOOR.spring / 2, z + 0.03, 0.24, DOOR.spring, 0.12, STONE, { radius: 0.035 });
      soft(pen, pen.s.stone, x, 0.2, z + 0.06, 0.32, 0.4, 0.17, 0xc4b090, { radius: 0.035 });
      soft(pen, pen.s.stone, x, DOOR.spring, z + 0.07, 0.36, 0.14, 0.18, STONE, { radius: 0.04 });
    }
    label(pen, 'fan', -DOOR.half, DOOR.half, DOOR.spring + 0.07, DOOR.spring + DOOR.half, z - 0.14);
    brick(pen, -DOOR.half, DOOR.half, DOOR.spring, DOOR.spring + 0.09, z - 0.22, z - 0.12, PAINT);
    soft(pen, pen.s.stone, 0, 0.035, z + 0.2, 2.1, 0.07, 0.42, 0xbcae98, { radius: 0.02 });
    // The window over the door: its frame and sill; the room in it is drawn apart.
    for (const x of [UPPER.x0 - 0.09, UPPER.x1 + 0.09]) soft(pen, pen.s.stone, x, (UPPER.y0 + UPPER.y1) / 2, z + 0.02, 0.18, UPPER.y1 - UPPER.y0, 0.1, STONE, { radius: 0.025 });
    mould(pen, UPPER.x0 - 0.2, UPPER.x1 + 0.2, UPPER.y1, z, [[0, 0], [0.07, 0.03], [0.14, 0.14], [0, 0.18]], STONE);
    // A box of geraniums on the sill.
    soft(pen, pen.s.solid, 0, UPPER.y0 - 0.02, z + 0.16, 1.5, 0.2, 0.24, 0x6d3f2c, { radius: 0.04 });
    for (let i = 0; i < 40; i++) blob(pen, -0.7 + (i / 39) * 1.4, UPPER.y0 + 0.12 + noise(i) * 0.1, z + 0.16 + (noise(i + 0.4) - 0.5) * 0.14, 0.075, 0.06, 0.07, i % 4 === 0 ? 0xd9445a : i % 2 ? 0x4f7a44 : 0x6c9250);
    bouquet(pen, -1.15, 0, z + 0.25, 0.17, 4);
    bouquet(pen, 1.15, 0, z + 0.25, 0.17, 9);
    shadow(pen, -1.15, z + 0.25, 0.4, 0.4);
    shadow(pen, 1.15, z + 0.25, 0.4, 0.4);
    // The hall: warm paper, a tiled floor going back, the first steps of the stairs.
    const back = -2.985;
    sheet(pen, pen.s.glow, 8, 12, (u, v) => [-DOOR.half + u * DOOR.half * 2, v * 3.2, back], (u, v) => new THREE.Color(0x8a5234).lerp(new THREE.Color(0xffd79a), Math.max(0, 1 - Math.hypot((u - 0.45) * 1.3, (v - 0.72) * 1.5))).getHex());
    for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) brick(pen, -DOOR.half + i * 0.267, -DOOR.half + i * 0.267 + 0.26, 0.004, 0.012, z - 0.58 + k * 0.19, z - 0.4 + k * 0.19, (i + k) % 2 ? 0xe8cfa4 : 0x8f5c42, pen.s.glow);
    for (let i = 0; i < 4; i++) brick(pen, 0.08 + i * 0.17, DOOR.half, i * 0.17, (i + 1) * 0.17, back, back + 0.06, i % 2 ? 0x9a6440 : 0xb98054, pen.s.glow);
    soft(pen, pen.s.glow, -0.42, 1.55, back + 0.03, 0.34, 0.46, 0.03, 0x7a4a2e, { radius: 0.01 });
    soft(pen, pen.s.glow, -0.42, 1.55, back + 0.05, 0.26, 0.38, 0.02, 0xbfd4c8, { radius: 0.01 });
    turned(pen, pen.s.glow, 0, 2.05, back + 0.16, [[0, 0], [0.11, 0.04], [0.13, 0.12], [0.03, 0.18]], 0xfff0c4, 10);
    brick(pen, -0.006, 0.006, 2.22, 2.4, back + 0.155, back + 0.165, 0x5a3a20, pen.s.glow);
    halo(pen, 0, 0.012, z + 0.75, 2.6, 1.8, 0x3d2a10, true);
    // The bracket the lamp hangs from.
    brick(pen, -0.02, 0.02, 3.62, 3.66, z, z + 0.3, 0x262e36);
  });
  root.add(fixed);

  // Two leaves hung on their outer edges.
  const leaves = [-1, 1].map((side) => {
    const hinge = new THREE.Group();
    hinge.position.set(side * DOOR.half, 0, HOME_Z + DOOR.hinge);
    hinge.add(
      part(`home-door-${side}`, (pen) => {
        const x = -side * (DOOR.half / 2);
        soft(pen, pen.s.solid, x, DOOR.spring / 2, 0, DOOR.half - 0.01, DOOR.spring, 0.08, PAINT, { radius: 0.015 });
        for (const [y, h] of [[0.42, 0.55], [1.22, 0.8], [2.02, 0.45]] as const) {
          soft(pen, pen.s.solid, x, y, 0.05, DOOR.half - 0.22, h, 0.05, 0x2d746e, { radius: 0.025 });
          soft(pen, pen.s.solid, x, y, 0.08, DOOR.half - 0.42, h - 0.2, 0.03, PAINT, { radius: 0.012 });
        }
        turned(pen, pen.s.solid, -side * (DOOR.half - 0.1), 1.08, 0.12, [[0, -0.05], [0.05, -0.02], [0.055, 0.02], [0, 0.05]], 0xf0c668, 8);
      }),
    );
    root.add(hinge);
    return { hinge, side };
  });

  const lampGlass = changing('home-lamp', (pen) => {
    turned(pen, pen.s.glow, 0, 3.26, HOME_Z + 0.3, [[0.08, 0], [0.14, 0.26], [0, 0.26]], 0xffe2a6, 6);
  });
  const lampFrame = part('home-lamp-frame', (pen) => {
    turned(pen, pen.s.solid, 0, 3.2, HOME_Z + 0.3, [[0.02, 0], [0.09, 0.05], [0, 0.06]], 0x262e36, 6);
    turned(pen, pen.s.solid, 0, 3.51, HOME_Z + 0.3, [[0.17, 0], [0.16, 0.03], [0.05, 0.11], [0, 0.13]], 0x262e36, 6);
  });
  const lampHalo = changing('home-lamp-halo', (pen) => {
    halo(pen, 0, 3.2, HOME_Z + 0.5, 1.9, 1.7, 0xc07a30);
    halo(pen, 0, 1.6, HOME_Z + 0.12, 3.0, 3.4, 0x8a5418);
  });
  const room = changing('home-window', (pen) => {
    const back = HOME_Z - 0.3;
    const amber = new THREE.Color(0xf0a540);
    const { x0, x1, y0, y1 } = UPPER;
    sheet(pen, pen.s.glow, 8, 10, (u, v) => [x0 + u * (x1 - x0), y0 + v * (y1 - y0), back], (u, v) => new THREE.Color(0x8c4418).lerp(amber, Math.max(0, 1 - Math.hypot(u - 0.5, (v - 0.6) * 1.2) * 1.4)).getHex());
    for (const side of [-1, 1]) {
      sheet(pen, pen.s.glow, 10, 8, (u, v) => {
        const gather = 1 - 0.55 * Math.sin(Math.max(0, 1 - Math.abs(v - 0.4) * 2.2) * 1.4);
        const wide = (x1 - x0) * 0.34 * gather;
        const x = side < 0 ? x0 + u * wide : x1 - (1 - u) * wide;
        return [x, y0 + v * (y1 - y0), back + 0.03 + Math.sin(u * 22) * 0.015];
      }, (u) => (Math.sin(u * 22) > 0 ? 0xc7672f : 0x8a3a1e));
    }
    for (const [a, b, c, d] of [[x0, x0 + 0.07, y0, y1], [x1 - 0.07, x1, y0, y1], [-0.045, 0.045, y0, y1], [x0, x1, y1 - 0.08, y1], [x0, x1, y1 - 0.5, y1 - 0.45], [x0, x1, y0, y0 + 0.14], [x0, x1, y0 + 0.62, y0 + 0.65]] as const) brick(pen, a, b, c, d, HOME_Z - 0.16, HOME_Z - 0.12, 0xa8845e, pen.s.glow);
    // The shade of the lamp inside.
    turned(pen, pen.s.glow, 0.3, y0 + 0.95, back + 0.04, [[0.22, 0], [0.12, 0.26], [0, 0.27]], 0xffd27a, 10);
    brick(pen, 0.285, 0.315, y0, y0 + 0.95, back + 0.03, back + 0.05, 0x5a2c12, pen.s.glow);
  });
  const roomHalo = changing('home-window-halo', (pen) => halo(pen, 0, (UPPER.y0 + UPPER.y1) / 2, HOME_Z + 0.35, 3.0, 3.0, 0x8a4808));
  root.add(lampGlass.group, lampFrame, lampHalo.group, room.group, roomHalo.group);

  const dim = new THREE.Color(0.34, 0.34, 0.42);
  const night = new THREE.Color(0.14, 0.2, 0.36);
  const lit = new THREE.Color(1, 1, 1);
  const home: Home = {
    root,
    lit: [],
    update(lamp, door, window) {
      for (const leaf of leaves) leaf.hinge.rotation.y = -leaf.side * door * 1.35;
      for (const m of lampGlass.materials) m.color.copy(dim).lerp(lit, lamp);
      for (const m of lampHalo.materials) m.color.setScalar(lamp * 0.75);
      lampHalo.group.visible = lamp > 0.01;
      for (const m of room.materials) m.color.copy(night).lerp(lit, window);
      for (const m of roomHalo.materials) m.color.setScalar(window * 0.3);
      roomHalo.group.visible = window > 0.01;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of own) m.dispose();
      root.clear();
    },
  };
  home.update(0, 0, 0);
  return home;
}
