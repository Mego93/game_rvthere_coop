import {
  FIRST_TOP, GROUND_TOP, WALL, balcony, bouquet, carriageDoor, chimney, farRoofs, frenchWindow, mansard, pilaster, quoins, rustic, shopHoles, shopfront, wall, type Hole, type Trade, type WindowStyle, type Awning,
} from './walkFacade';
import { arcade, bicycle, bollard, column, lampPost, leaves, metroExit, piano, planter, posterStand, pourThing, shadow, shelter, terrace, tree, type Box } from './walkFurniture';
import { BAND, CORNICE, brick, halo, label, mould, quad, rod, soft, thing, type Pen } from './walkShapes';
import { at } from '../terminal/terminalShapes';
import type { Pool, WalkBatch } from './walkBatch';
import { Box3, Vector3, type Object3D } from 'three';
import type { ModelKey } from '../modelManifest';

// The kinds of stretch: 11.2 m of street each, in local x from 0 to 11.2, with room for one picture and one lettered wall.

export const STRETCH = 11.2;

export type Holder = 'window' | 'poster' | 'shelter';

export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface Kind {
  name: string;
  holder: Holder | null;
  picture: Box | null;
  credits: Rect | null;
  pools: Pool[];
  build(pen: Pen, things: Things): void;
}

export interface Things {
  lite: boolean;
  piano: Object3D | null;
  // A fresh copy of one of the game's models, or null.
  game: (key: ModelKey) => Object3D | null;
}

const CREAM = 0xe2d0ac;
const HONEY = 0xdcbf94;
const PEARL = 0xd8d3c8;
const ROSE = 0xdcc3b2;
const SAND = 0xd9c8a4;

const lampPool = (x: number, z = -0.8): Pool => ({ x, y: 3.45, z: z - 0.1, reach: 3.6, colour: [0.95, 0.6, 0.25] });
const shopPool = (x: number): Pool => ({ x, y: 1.4, z: -2.1, reach: 2.7, colour: [0.7, 0.42, 0.18] });

const windowBox = (x: number): Box => ({ x, y: 1.62, z: WALL - 0.07, w: 2.6, h: 1.42 });
const posterBox = (x: number, z = -2.1): Box => ({ x, y: 1.75, z, w: 1.5, h: 1.98 });
const shelterBox = (x: number): Box => ({ x, y: 1.5, z: -1.75, w: 1.5, h: 1.9 });
const panel = (x0: number, x1: number): Rect => ({ x0: x0 + 0.22, x1: x1 - 0.22, y0: 1.12, y1: 4.75 });

// Under every cornice and balcony the stone is a shade darker.
function shades(pen: Pen, x0: number, x1: number, ys: readonly number[]): void {
  for (const y of ys) (pen.batch as WalkBatch).light.shades.push({ x0, x1, y, z: WALL + 0.02, drop: 0.55, strength: 0.34 });
}

interface House {
  stone: number;
  ground: 'windows' | 'door' | 'shop' | 'none';
  trade?: Trade;
  paint?: number;
  shopDoor?: 'left' | 'right' | 'none';
  cloth?: Awning;
  top: 'mansard' | 'storey';
  lit?: readonly number[];
  shutters?: number;
  bays?: number;
  balconies?: 'long' | 'each' | 'none';
}

// A whole front between x0 and x1.
function house(pen: Pen, x0: number, x1: number, look: House): void {
  const width = x1 - x0;
  const bays = look.bays ?? Math.max(1, Math.round(width / 1.75));
  const centres = Array.from({ length: bays }, (_, i) => x0 + (width * (i + 0.5)) / bays);
  const w = Math.min(0.98, (width / bays) * 0.56);
  const top = look.top === 'mansard' ? FIRST_TOP + 0.3 : 9.6;
  shades(pen, x0, x1, [GROUND_TOP, FIRST_TOP]);
  const balconies = look.balconies ?? 'each';
  if (balconies !== 'none') shades(pen, x0, x1, [3.56]);

  const ground: Hole[] = [];
  let doorAt = 0;
  if (look.ground === 'shop') {
    const holes = shopHoles(x0, x1, look.shopDoor ?? 'none');
    ground.push(holes.window);
    if (holes.door) ground.push(holes.door);
  } else if (look.ground === 'door') {
    doorAt = width > 3 ? centres[0]! + 0.1 : (x0 + x1) / 2;
    ground.push({ x0: doorAt - 0.8, x1: doorAt + 0.8, y0: 0, y1: 2.35, arch: true });
    for (const cx of centres.slice(1)) ground.push({ x0: cx - w / 2, x1: cx + w / 2, y0: 0.95, y1: 2.65 });
  } else if (look.ground === 'windows') for (const cx of centres) ground.push({ x0: cx - w / 2, x1: cx + w / 2, y0: 0.95, y1: 2.65 });

  const uppers: Hole[] = [];
  for (const cx of centres) {
    uppers.push({ x0: cx - w / 2, x1: cx + w / 2, y0: 3.62, y1: 5.8 });
    if (look.top === 'storey') uppers.push({ x0: cx - w / 2, x1: cx + w / 2, y0: 6.8, y1: 8.6 });
  }
  wall(pen, x0, x1, 0, top, [...ground, ...uppers], look.stone, WALL, 0.24);

  if (look.ground !== 'shop') rustic(pen, x0, x1, ground, look.stone);
  if (look.ground === 'shop') shopfront(pen, x0, x1, look.paint!, look.trade!, { door: look.shopDoor ?? 'none', cloth: look.cloth });
  if (look.ground === 'door') carriageDoor(pen, doorAt, look.paint ?? 0x24503f, look.stone);
  const windows = ground.filter((h) => h.y0 === 0.95);
  windows.forEach((h, i) => frenchWindow(pen, (h.x0 + h.x1) / 2, h.y0, w, h.y1 - h.y0, look.stone, { shutters: i % 2 ? 'closed' : 'ajar', shutter: look.shutters, keystone: true }));

  mould(pen, x0, x1, GROUND_TOP, WALL, look.ground === 'shop' ? BAND : CORNICE, look.stone);
  centres.forEach((cx, i) => {
    const style: WindowStyle = { lit: look.lit?.includes(i), shutters: look.shutters !== undefined && !look.lit?.includes(i) ? (['open', 'closed', 'open'] as const)[(i + Math.round(x0)) % 3] : undefined, shutter: look.shutters };
    frenchWindow(pen, cx, 3.62, w, 2.18, look.stone, style);
    if (look.top === 'storey') frenchWindow(pen, cx, 6.8, w, 1.8, look.stone, { shutters: i % 2 ? 'closed' : undefined, shutter: look.shutters });
  });
  if (balconies === 'long') balcony(pen, x0 + 0.2, x1 - 0.2, 3.6, look.stone);
  if (balconies === 'each') for (const cx of centres) balcony(pen, cx - w / 2 - 0.14, cx + w / 2 + 0.14, 3.6, look.stone, 0.24);
  for (let i = 1; i < bays; i++) if (look.ground !== 'shop' && balconies !== 'long') pilaster(pen, x0 + (width * i) / bays, GROUND_TOP + 0.28, FIRST_TOP - 0.3, look.stone, 0.24);
  quoins(pen, x0 + 0.26, GROUND_TOP + 0.3, FIRST_TOP - 0.3, look.stone);
  quoins(pen, x1 - 0.26, GROUND_TOP + 0.3, FIRST_TOP - 0.3, look.stone);
  if (look.top === 'mansard') {
    mansard(pen, x0, x1, FIRST_TOP + 0.3, look.stone, centres.filter((_, i) => i % 2 === 0));
    chimney(pen, x0 + 0.6, FIRST_TOP + 1.2, WALL - 0.55, 0.7);
    if (width > 4) chimney(pen, x1 - 0.9, FIRST_TOP + 1.3, WALL - 0.6, 1.0);
  } else {
    mould(pen, x0, x1, FIRST_TOP, WALL, BAND, look.stone);
    balcony(pen, x0 + 0.3, x1 - 0.3, 6.76, look.stone, 0.22);
  }
  // A drainpipe at the house's end.
  rod(pen, pen.s.solid, [x1 - 0.05, 0.1, WALL + 0.07], [x1 - 0.05, Math.min(top, 8.8), WALL + 0.07], 0.035, 0x66747f, 6);
}

// A windowless gable, painted long ago: the place for the lettering.
function gable(pen: Pen, x0: number, x1: number, stone: number, top: number): void {
  shades(pen, x0, x1, [top]);
  wall(pen, x0, x1, 0, top, [], stone);
  soft(pen, pen.s.stone, (x0 + x1) / 2, 0.3, WALL + 0.02, x1 - x0, 0.6, 0.1, 0xb8a98e, { radius: 0.02 });
  mould(pen, x0, x1, 0.62, WALL, [[0, 0], [0.07, 0.02], [0.05, 0.1], [0, 0.11]], stone);
  mould(pen, x0 + 0.12, x1 - 0.12, 4.92, WALL, BAND, stone);
  for (const x of [x0 + 0.12, x1 - 0.12]) brick(pen, x - 0.04, x + 0.04, 0.73, 4.92, WALL, WALL + 0.035, stone, pen.s.stone);
  mould(pen, x0, x1, top, WALL, CORNICE, stone);
  chimney(pen, x0 + (x1 - x0) * 0.3, top + 0.25, WALL - 0.2, 1.3);
  chimney(pen, x0 + (x1 - x0) * 0.75, top + 0.25, WALL - 0.3, 0.6);
}

// The ivy that has climbed a corner of a wall: a few stems, thick with leaves low down and thinning as they rise.
function ivy(pen: Pen, x: number, y0: number, y1: number, seed: number): void {
  const n = (k: number) => Math.abs(Math.sin(k * 91.7 + seed) * 4375.85) % 1;
  for (let stem = 0; stem < 4; stem++) {
    const top = y1 - stem * 0.9;
    const lean = (stem - 1.5) * 0.08;
    for (let i = 0; i < 90; i++) {
      const k = stem * 100 + i;
      const t = i / 90;
      const y = y0 + t * (top - y0);
      const spread = 0.24 * (1 - t) + 0.06;
      const cx = x + lean * t + Math.sin(t * 7 + stem * 2) * 0.1 + (n(k) - 0.5) * spread * 2;
      const cy = y + (n(k + 0.3) - 0.5) * 0.3;
      const a = n(k + 0.6) * Math.PI;
      const s = 0.045 + n(k + 0.8) * 0.04;
      const [dx, dy] = [Math.cos(a) * s, Math.sin(a) * s];
      const z = WALL + 0.03 + n(k + 0.9) * 0.05;
      quad(pen, pen.s.solid, [cx - dx, cy - dy, z], [cx + dy * 0.7, cy - dx * 0.7, z + 0.02], [cx + dx, cy + dy, z], [cx - dy * 0.7, cy + dx * 0.7, z], [0x46663a, 0x5e8046, 0x3c5a36, 0x6f8c48, 0xa85a38][k % 5]!);
    }
  }
}

const plate = (pen: Pen, x: number, y: number): void => {
  soft(pen, pen.s.solid, x, y, WALL + 0.03, 1.2, 0.56, 0.05, 0x1c2f55, { radius: 0.02 });
  label(pen, 'plate', x - 0.58, x + 0.58, y - 0.26, y + 0.26, WALL + 0.06, { gain: 1.2 });
};

const kerbside = (pen: Pen, xs: readonly number[]): void => {
  for (const x of xs) thing(pen, 'bollard', () => bollard(pen, x, 1.22));
};

const reflections = (pen: Pen, xs: readonly (readonly [number, number])[]): void => {
  for (const [x, colour] of xs) halo(pen, x, -0.152, 2.7, 1.3, 2.3, colour, true);
};

// One of the game's models with its shadow.
const model = (pen: Pen, things: Things, key: ModelKey, x: number, z: number, w: number, d: number): void =>
  thing(pen, key, () => {
    const found = things.game(key);
    if (found) pourThing(pen, found, at(x, 0, z), 1.3);
    shadow(pen, x, z, w, d);
  });

const bakery: Kind = {
  name: 'bakery', holder: 'window', picture: windowBox(2.0), credits: panel(4.9, 9.3),
  pools: [shopPool(2.0)],
  build(pen, things) {
    house(pen, 0, 4.9, { stone: CREAM, ground: 'shop', trade: 'bakery', paint: 0x7a2733, shopDoor: 'right', cloth: { colour: 0x8c2f3a, stripe: 0xf0e2c4 }, top: 'storey', lit: [0], balconies: 'long', bays: 2 });
    gable(pen, 4.9, 9.3, SAND, 6.6);
    house(pen, 9.3, 11.2, { stone: PEARL, ground: 'door', paint: 0x1f4c41, top: 'mansard', bays: 1 });
    plate(pen, 7.1, 5.55);
    model(pen, things, 'airport.planterUrn', 4.75, -2.0, 0.7, 0.6);
    kerbside(pen, [0.6, 4.4, 8.2]);
    leaves(pen, 0, 11.2, -2.6, -0.5, 0.012, 22, 3);
    reflections(pen, [[2.0, 0x6a4a1c]]);
  },
};

const lane: Kind = {
  name: 'lane', holder: 'poster', picture: posterBox(2.55), credits: panel(3.7, 8.1),
  pools: [lampPool(0.45), { x: 2.55, y: 3.1, z: -1.6, reach: 2.4, colour: [0.6, 0.38, 0.16] }],
  build(pen, things) {
    farRoofs(pen, 0, 3.7);
    // The side street's two corners, running back.
    for (const x of [0.02, 3.68]) {
      brick(pen, x - 0.02, x + 0.02, 0, 6.3, WALL - 1.6, WALL, CREAM, pen.s.stone, 1.25);
      quoins(pen, x, 0.6, 6.4, CREAM);
    }
    gable(pen, 3.7, 8.1, ROSE, 6.3);
    house(pen, 8.1, 11.2, { stone: CREAM, ground: 'windows', top: 'mansard', shutters: 0x5f7d84, lit: [1], bays: 2 });
    ivy(pen, 8.0, 0.1, 5.4, 4);
    thing(pen, 'holder', () => posterStand(pen, this.picture!));
    thing(pen, 'lamp', () => lampPost(pen, 0.45, -0.8));
    thing(pen, 'bicycle', () => bicycle(pen, 9.6, -2.25, 0x2f6d6a));
    model(pen, things, 'airport.bin', 7.7, -2.05, 0.6, 0.5);
    kerbside(pen, [1.0, 1.9, 6.3, 10.6]);
    leaves(pen, 0, 11.2, -2.6, -0.4, 0.012, 30, 9);
    reflections(pen, [[0.45, 0x6a4a1c], [3.0, 0x50301a]]);
  },
};

const stop: Kind = {
  name: 'stop', holder: 'shelter', picture: shelterBox(3.25), credits: panel(5.0, 9.4),
  pools: [{ x: 3.25, y: 2.55, z: -1.3, reach: 2.5, colour: [0.85, 0.65, 0.35] }, lampPool(10.45)],
  build(pen, things) {
    house(pen, 0, 5.0, { stone: PEARL, ground: 'windows', top: 'mansard', shutters: 0xa4b0a4, lit: [2], bays: 3 });
    gable(pen, 5.0, 9.4, CREAM, 6.8);
    house(pen, 9.4, 11.2, { stone: HONEY, ground: 'door', paint: 0x23395c, top: 'storey', bays: 1, balconies: 'long' });
    thing(pen, 'holder', () => shelter(pen, 0.5, this.picture!));
    thing(pen, 'lamp', () => lampPost(pen, 10.45, -0.75));
    model(pen, things, 'airport.bin', 4.55, -1.3, 0.6, 0.5);
    kerbside(pen, [0.3, 5.6, 8.8]);
    leaves(pen, 0, 11.2, -2.6, -0.4, 0.012, 24, 17);
    reflections(pen, [[3.3, 0x5a4626], [10.45, 0x6a4a1c]]);
  },
};

const flowers: Kind = {
  name: 'flowers', holder: 'window', picture: windowBox(7.55), credits: panel(0, 4.55),
  pools: [shopPool(7.55)],
  build(pen, things) {
    gable(pen, 0, 4.55, HONEY, 5.9);
    house(pen, 4.55, 9.6, { stone: PEARL, ground: 'shop', trade: 'flowers', paint: 0x1f4a3d, shopDoor: 'right', cloth: { colour: 0x2c6152, stripe: 0xe8dfc4 }, top: 'mansard', lit: [2], shutters: 0x8a9d92, bays: 3 });
    house(pen, 9.6, 11.2, { stone: ROSE, ground: 'windows', top: 'storey', bays: 1 });
    ivy(pen, 4.5, 0.1, 5.2, 2);
    for (const [x, z, size] of [[4.75, -2.15, 0.2], [5.15, -1.95, 0.14], [9.35, -2.15, 0.18]] as const) {
      thing(pen, 'pot', () => bouquetPot(pen, x, z, size));
    }
    thing(pen, 'planter', () => planter(pen, 10.4, -2.15, 1.2, 11));
    thing(pen, 'bicycle', () => bicycle(pen, 2.3, -2.25, 0x8a3240));
    model(pen, things, 'airport.planterUrn', 10.9, -1.0, 0.7, 0.6);
    kerbside(pen, [1.8, 6.0, 9.4]);
    leaves(pen, 0, 11.2, -2.4, -0.4, 0.012, 16, 23);
    reflections(pen, [[7.55, 0x6a4a1c]]);
  },
};

function bouquetPot(pen: Pen, x: number, z: number, size: number): void {
  bouquet(pen, x, 0, z, size, Math.round(x * 13));
  shadow(pen, x, z, size * 2, size * 2);
}

const cafe: Kind = {
  name: 'cafe', holder: 'poster', picture: posterBox(5.75, -2.25), credits: panel(6.85, 11.2),
  pools: [shopPool(2.4), { x: 5.75, y: 3.15, z: -2.2, reach: 2.4, colour: [0.75, 0.48, 0.2] }],
  build(pen) {
    house(pen, 0, 4.75, { stone: HONEY, ground: 'shop', trade: 'cafe', paint: 0x23365a, shopDoor: 'left', cloth: { colour: 0x2b4470, stripe: 0xf0e6cc }, top: 'mansard', lit: [1], bays: 3, balconies: 'long' });
    house(pen, 4.75, 6.85, { stone: CREAM, ground: 'none', top: 'storey', bays: 1 });
    gable(pen, 6.85, 11.2, PEARL, 6.5);
    thing(pen, 'holder', () => posterStand(pen, this.picture!));
    thing(pen, 'terrace', () => terrace(pen, 1.15, -1.85));
    thing(pen, 'column', () => column(pen, 0.45, -1.8));
    thing(pen, 'lamp', () => lampPost(pen, 6.75, -0.75));
    kerbside(pen, [0.5, 4.6, 9.4]);
    leaves(pen, 0, 11.2, -1.8, -0.4, 0.012, 20, 31);
    reflections(pen, [[2.6, 0x6a4a1c], [7.0, 0x6a4a1c]]);
  },
};

const trees: Kind = {
  name: 'trees', holder: 'shelter', picture: shelterBox(8.45), credits: panel(0, 4.5),
  pools: [{ x: 8.45, y: 2.55, z: -1.3, reach: 2.5, colour: [0.85, 0.65, 0.35] }, lampPool(5.0, -0.75)],
  build(pen, things) {
    gable(pen, 0, 4.5, CREAM, 6.4);
    house(pen, 4.5, 11.2, { stone: ROSE, ground: 'door', paint: 0x6d2430, top: 'mansard', shutters: 0x7f95a0, lit: [2], bays: 4 });
    thing(pen, 'holder', () => shelter(pen, 5.7, this.picture!));
    thing(pen, 'lamp', () => lampPost(pen, 4.95, -0.75));
    thing(pen, 'tree', () => tree(pen, 10.45, -1.15, 5));
    model(pen, things, 'airport.bench', 2.3, -1.95, 1.9, 0.6);
    thing(pen, 'planter', () => planter(pen, 0.6, -2.15, 0.8, 41));
    kerbside(pen, [1.4, 4.0, 10.0]);
    leaves(pen, 0, 11.2, -2.5, -0.4, 0.012, 45, 43);
    reflections(pen, [[8.45, 0x5a4626], [5.0, 0x6a4a1c]]);
  },
};

const books: Kind = {
  name: 'books', holder: 'window', picture: windowBox(2.1), credits: panel(6.8, 11.2),
  pools: [shopPool(2.1), lampPool(6.3)],
  build(pen, things) {
    house(pen, 0, 5.1, { stone: ROSE, ground: 'shop', trade: 'books', paint: 0x2b3a5e, shopDoor: 'right', top: 'storey', lit: [1], shutters: 0xb6b0a2, bays: 3 });
    house(pen, 5.1, 6.8, { stone: SAND, ground: 'door', paint: 0x35523a, top: 'mansard', bays: 1 });
    gable(pen, 6.8, 11.2, HONEY, 6.2);
    thing(pen, 'lamp', () => lampPost(pen, 6.25, -0.75));
    thing(pen, 'planter', () => planter(pen, 8.0, -2.15, 1.6, 57));
    // The game's scooter is a thing to push about: here it is its real length.
    thing(pen, 'scooter', () => {
      const scooter = things.game('prop.scooter');
      if (!scooter) return bicycle(pen, 9.0, -1.6, 0x2f6d6a);
      const size = new Box3().setFromObject(scooter).getSize(new Vector3());
      scooter.scale.multiplyScalar(1.6 / Math.max(0.1, size.x, size.z));
      pourThing(pen, scooter, at(9.0, 0, -1.6, Math.PI / 2), 1.2);
      shadow(pen, 9.0, -1.6, 1.4, 0.4);
    });
    kerbside(pen, [0.9, 4.9, 8.0, 10.9]);
    leaves(pen, 0, 11.2, -2.5, -0.4, 0.012, 18, 51);
    reflections(pen, [[2.1, 0x6a4a1c], [6.25, 0x6a4a1c]]);
  },
};

// Huu's street only: the arcade with the piano, its keyboard toward the one who comes.
export const ARCADE_AT = 2.8;
export const PIANO_AT = { x: ARCADE_AT + 1.13, z: -1.9 } as const;
const pianoArcade: Kind = {
  name: 'arcade', holder: 'poster', picture: posterBox(6.5), credits: panel(7.55, 11.2),
  pools: [{ x: ARCADE_AT + 0.1, y: 2.9, z: -1.2, reach: 3.4, colour: [1.05, 0.66, 0.28] }],
  build(pen, things) {
    (pen.batch as WalkBatch).light.shades.push({ x0: 0.05, x1: 5.55, y: 4.1, z: -2.4, drop: 5.5, strength: 0.36 });
    wall(pen, 0, 5.55, 0, 9.6, [1.2, 2.8, 4.4].flatMap((cx) => [{ x0: cx - 0.46, x1: cx + 0.46, y0: 4.85, y1: 6.45 }, { x0: cx - 0.46, x1: cx + 0.46, y0: 7.3, y1: 8.8 }]), CREAM);
    for (const [i, cx] of [1.2, 2.8, 4.4].entries()) {
      frenchWindow(pen, cx, 4.85, 0.92, 1.6, CREAM, { lit: i === 2, shutters: i === 0 ? 'closed' : undefined });
      frenchWindow(pen, cx, 7.3, 0.92, 1.5, CREAM);
    }
    mould(pen, 0, 5.55, 6.9, WALL, BAND, CREAM);
    rustic(pen, 0, 5.55, [], CREAM);
    house(pen, 5.55, 7.45, { stone: PEARL, ground: 'none', top: 'mansard', bays: 1 });
    gable(pen, 7.45, 11.2, SAND, 6.5);
    thing(pen, 'arcade', () => {
      arcade(pen, 0.05, 5.55, HONEY);
      piano(pen, things.piano, PIANO_AT.x, PIANO_AT.z);
    }, (pen.batch as WalkBatch).homeGap);
    thing(pen, 'holder', () => posterStand(pen, this.picture!));
    kerbside(pen, [0.5, 5.3, 9.0]);
    leaves(pen, 0, 11.2, -0.8, -0.4, 0.012, 12, 61);
    reflections(pen, [[2.9, 0x6a4a1c]]);
  },
};

// Before the first stretch: the way up from the metro, and nothing hung yet.
const metro: Kind = {
  name: 'metro', holder: null, picture: null, credits: null,
  pools: [{ x: 8.4, y: 0.3, z: -1.2, reach: 3.4, colour: [1.0, 0.62, 0.26] }, lampPool(2.0)],
  build(pen) {
    house(pen, 0, 4.4, { stone: CREAM, ground: 'windows', top: 'mansard', shutters: 0x8f9c9c, lit: [1], bays: 2 });
    house(pen, 4.4, 11.2, { stone: SAND, ground: 'windows', top: 'storey', shutters: 0x76867a, balconies: 'long', lit: [3], bays: 4 });
    metroExit(pen, 6.2, 10.7);
    thing(pen, 'lamp', () => lampPost(pen, 2.0, -0.75));
  },
};

const plain: Kind = {
  name: 'plain', holder: null, picture: null, credits: null,
  pools: [lampPool(5.6)],
  build(pen) {
    house(pen, 0, 5.6, { stone: PEARL, ground: 'door', paint: 0x23395c, top: 'storey', shutters: 0xa4b0a4, bays: 3 });
    house(pen, 5.6, 11.2, { stone: CREAM, ground: 'windows', top: 'mansard', shutters: 0x5f7d84, lit: [0], bays: 3 });
    plate(pen, 5.6, 2.75);
    thing(pen, 'lamp', () => lampPost(pen, 5.6, -0.75));
    kerbside(pen, [1.5, 9.5]);
    leaves(pen, 0, 11.2, -2.5, -0.4, 0.012, 20, 71);
  },
};

// The order is the holders' turn: a shop window, a poster, a shelter, and again.
export const ORDER: readonly Kind[] = [bakery, lane, stop, flowers, cafe, trees, books, lane, stop];

// The stretch from i * STRETCH: the metro's way out is the one before the first.
export function kindAt(i: number, withPiano: boolean): Kind {
  if (i === -1) return metro;
  if (i < -1) return plain;
  if (i === 1 && withPiano) return pianoArcade;
  return ORDER[i % ORDER.length]!;
}

