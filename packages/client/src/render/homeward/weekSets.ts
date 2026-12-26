import { CHARACTER_IDS, VEHICLES, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import type { PictureId } from '../../../../shared/src/story/homeward/types';
import type { HumanLook } from '../humanRig';
import type { ModelKey } from '../modelManifest';
import { seatedFigureAt } from '../vehicleMesh';
import { gesture, handAt, reach, turn, type Fig, type Gesture, type Stage } from './weekKit';
import * as prop from './weekProps';

export const WEEK_SET_MODELS: readonly ModelKey[] = [
  'vehicle.lodgy.real', 'vehicle.buggy', 'vehicle.buggy.phone', 'airport.palmTall', 'airport.palmSlim', 'airport.palmPair', 'airport.cafeSet', 'airport.suitcaseRolling', 'airport.suitcaseStack', 'airport.luggageTrolley',
  'airport.planterUrn', 'backdrop.peaks', 'backdrop.massif', 'backdrop.minaret', 'golf.driver', 'golf.ball', 'item.tajine',
  // not in the page's preload: fetched with loadModels
  'decor.camel', 'decor.tree.olive', 'decor.camp.lantern', 'villa.lounger', 'villa.monstera', 'villa.cornerSofa', 'souk.pottery', 'souk.dress-form', 'souk.basket-tall', 'souk.satchel',
];

export interface WeekSet {
  // m of the picture's height where the friends stand, and the height the camera looks at.
  h: number;
  cy: number;
  lift?: number;
  build(stage: Stage, friends: readonly CharacterId[]): void;
}

const POSES: readonly Gesture[] = ['wave', 'idle', 'hips', 'cheer', 'idle', 'wave'];

const plain = (top: string, trousers: string, skin = '#a56b43', face = 1): HumanLook => ({ skin, top, trousers, shoes: '#2b2624', hair: { style: 'short', colour: '#1e1712' }, facial: 'moustache', outfit: 'sweatshirt', glasses: 'none', hat: 'none', face });

// Friends standing side by side, turned a little to the middle, each in a different pose.
function standing(stage: Stage, friends: readonly CharacterId[], z = 0, poses: readonly Gesture[] = POSES, y = 0): Fig[] {
  const xs = stage.slots(friends.length);
  return friends.map((id, i) => {
    const x = xs[i]!;
    const figure = stage.friend(id, { x, y, z: z + (i % 2) * 0.18, ry: -x * 0.07, phase: (i * 0.17) % 1 });
    // The idle clip hunches: stood up straight first.
    turn(figure, 'spine', 'x', -0.1);
    turn(figure, 'head', 'x', -0.1);
    gesture(figure, poses[i % poses.length]!);
    turn(figure, 'head', 'z', (i % 2 ? -1 : 1) * 0.08);
    stage.shadow(x, z + (i % 2) * 0.18, 0.85, 0.6, 0.5, y + 0.012);
    return figure;
  });
}

const golf: WeekSet = {
  h: 2.05,
  cy: 0.83,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffe0a0, mid: 0xbfd9d0, top: 0x6fa6cf });
    s.ground(0x5c9443, 0x79ad4a, 1.6, -9);
    for (const [x, z, r] of [[-5, -9, 1.6], [3, -13, 2.2], [8, -19, 2.6]] as const) {
      s.cyl(r, r, 0.04, 0xa9d266, { x, y: 0.05, z }, 28);
      prop.flag(s, x, z, 2.4);
    }
    for (let i = 0; i < 9; i++) prop.tree(s, -26 + i * 6.5 + ((i * 7) % 4), -30 - (i % 3) * 4, 3.4 + (i % 3));
    s.hill(-20, -62, 46, 8, 0xc98a62);
    s.hill(18, -66, 56, 11, 0xb87a66);
    const [best, ...rest] = friends;
    const xs = s.slots(friends.length);
    if (best !== undefined) {
      const x = xs[0]!;
      const f = s.friend(best, { x, y: 0.05, z: 0.15, ry: 0.25, clip: 'golfSwing', phase: 0.42 });
      s.box(1.05, 0.05, 0.8, 0x2f6b3a, { x, y: 0.025, z: 0.2 }, 0.02);
      s.shadow(x, 0.15, 0.9, 0.6, 0.5, 0.06);
      prop.club(s, f);
      s.ball(0.055, 0xfdf9ee, { x: x + 0.68, y: 1.62, z: 0.1 });
      for (let i = 1; i < 6; i++) s.halo(x + 0.68 - i * 0.075, 1.62 - i * 0.13, 0.1, 0.18 - i * 0.02, 0xfff0c0, 0.6 - i * 0.09);
    }
    rest.forEach((id, i) => {
      const x = xs[i + 1]!;
      const f = s.friend(id, { x, z: -0.25 - (i % 2) * 0.2, ry: -0.45, phase: (i * 0.23) % 1 });
      gesture(f, (['clap', 'point', 'cheer', 'hips', 'startle'] as const)[i % 5]!);
      s.shadow(x, -0.25 - (i % 2) * 0.2, 0.85);
    });
    // The range's mat, balls in a basket and the other clubs.
    for (const x of [s.slot(0), s.slot(3), s.slot(5)]) {
      const bx = x + 0.55;
      s.cyl(0.13, 0.1, 0.18, 0xc0563a, { x: bx, y: 0.09, z: 0.45 });
      for (let i = 0; i < 5; i++) s.ball(0.04, 0xfdf9ee, { x: bx + Math.cos(i * 1.3) * 0.07, y: 0.2, z: 0.45 + Math.sin(i * 1.3) * 0.07 }, 8);
    }
    prop.halo(s, -3.5, 2.0, -6, 4, 0xffc46a, 0.4);
  },
};

const coffee: WeekSet = {
  h: 1.95,
  cy: 0.78,
  build(s, friends) {
    prop.room(s, { wall: 0xd98a5a, dado: 0x2f7d78, floor: 0x9a5a42, sky: 0xffcf90 });
    for (const x of [s.slot(0), s.slot(2), s.slot(4)]) prop.arch(s, x + 0.68, -2.2, 0.9, 1.75, 0xffd596);
    const xs = s.slots(friends.length);
    friends.forEach((id, i) => {
      const x = xs[i]!;
      // The one who paid raises the cup.
      if (i === 0) {
        const f = s.friend(id, { x, z: -0.1, ry: -x * 0.08 });
        reach(f, 'Right', [-0.1, -0.04, 0.42]);
        const hand = handAt(f);
        prop.cup(s, hand.x, hand.y - 0.02, hand.z + 0.05, 1.2);
        prop.steam(s, hand.x, hand.y + 0.18, hand.z + 0.05, 0.1);
        prop.halo(s, hand.x, hand.y + 0.05, hand.z, 0.6, 0xffd070, 0.45);
        s.shadow(x, -0.1, 0.8);
        return;
      }
      prop.chair(s, x, -0.3, 0.4, 0x2f7d78);
      const f = s.seated(s.look(id), x, 0.4, -0.3, -x * 0.09, `friend-${id}`);
      gesture(f, (['wave', 'lap', 'clap', 'thumb', 'lap'] as const)[(i - 1) % 5]!);
    });
    for (const x of [s.slot(0), s.slot(1), s.slot(2), s.slot(3), s.slot(4), s.slot(5)].filter((_, i) => i % 2 === 0)) {
      const mid = x + 0.68;
      prop.roundTable(s, mid, 0.35, 0.3, 0.55, 0xf1e3c8);
      prop.teapot(s, mid - 0.08, 0.56, 0.32, 0.8);
      prop.cup(s, mid + 0.17, 0.56, 0.4, 1);
      prop.steam(s, mid + 0.17, 0.72, 0.4, 0.12);
    }
    for (const x of [-3.9, 3.95]) prop.plant(s, x, -1.3, 1.3);
    for (const x of [-2.7, 0, 2.7]) prop.lantern(s, x, 1.72, -1.2, 0.8);
  },
};

const buggy: WeekSet = {
  h: 2.6,
  cy: 1.1,
  lift: 0.9,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd08a, mid: 0xf59a78, top: 0x8a86c0 });
    s.ground(0xd98e4e, 0xe4a45e, 0.6, -5);
    for (const [x, z, w, h] of [[-9, -12, 16, 2.6], [8, -15, 20, 3.2], [-2, -26, 26, 4.2], [20, -30, 24, 5], [-22, -34, 26, 6]] as const) s.hill(x, z, w, h, z < -20 ? 0xc06a52 : 0xdd9052);
    s.hill(-12, -55, 40, 10, 0xa45a62);
    const yaw = -Math.PI / 2 - 0.42;
    const at = new THREE.Vector3(0.1, 0, -0.2);
    const scale = 1.2;
    // Its livery carries lettering, so it is painted plain.
    const car = s.model(s.deps.lite ? 'vehicle.buggy.phone' : 'vehicle.buggy', { x: at.x, z: at.z, ry: yaw, size: 4.2786 * scale, repaint: { livery: 0xe0622c } });
    if (!car) prop.plainCar(s, at.x, at.z, yaw, 0xc8642e, scale);
    const bottom = VEHICLES.buggy.wheelY - VEHICLES.buggy.suspensionRest - VEHICLES.buggy.wheelRadius;
    // Near side first, so the ones named are not hidden behind each other.
    const seats = ['seat1', 'seat3', 'seat5', 'driver', 'seat2', 'seat4'];
    const order = friends.length <= 3 ? seats.slice(0, friends.length) : seats;
    friends.forEach((id, i) => {
      const seat = seatedFigureAt(VEHICLES.buggy, order[i]!)!;
      // The figure faces the buggy's front, which is -z in its frame.
      const far = i > 2;
      const local = new THREE.Vector3(seat.x * (far ? 1.2 : 1.2), seat.y - bottom + (far ? 0.3 : 0.1), seat.z + (far ? 0.4 : 0)).multiplyScalar(scale);
      local.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(at);
      const f = s.friend(id, { x: local.x, y: local.y, z: local.z, ry: yaw + Math.PI, clip: 'sit' });
      f.holder.scale.setScalar(1.12);
      f.holder.updateMatrixWorld(true);
      turn(f, 'head', 'y', i === 0 ? -0.15 : -0.35);
      turn(f, 'spine', 'y', -0.1);
      if (i === 0) reach(f, 'Right', [0.1, -0.3, 0.45]);
      else gesture(f, (['cheer', 'wave', 'lap', 'cheer', 'wave'] as const)[(i - 1) % 5]!);
    });
    s.shadow(at.x, at.z + 0.2, 5.4, 3, 0.55);
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      s.puff(-2.4 - t * 3 - ((i * 7) % 5) * 0.1, 0.25 + ((i * 3) % 7) * 0.09 * (0.4 + t), -1 + ((i * 5) % 9) * 0.2, 0.7 + t * 1.5, 0xf4c590, 0.6 - t * 0.35);
    }
    for (const [x, z] of [[-4.3, -2.5], [4.6, -3], [3.6, 0.9]] as const) prop.stones(s, x, z);
    prop.camel(s, 4.6, -4.5, -0.3, 2.3);
    prop.sun(s, -12, 3.4, -45, 5);
  },
};

const tailor: WeekSet = {
  h: 2.0,
  cy: 0.82,
  build(s, friends) {
    prop.room(s, { wall: 0x8c3f3f, dado: 0x5a2c33, floor: 0xa06a44, sky: 0xffd79a });
    for (const x of [-3.42, -0.68, 2.05]) prop.shelves(s, x + 0.68, -2.3);
    const figures = standing(s, friends, 0, ['hips', 'dab', 'idle', 'hips', 'wave', 'hips']);
    figures.forEach((f, i) => turn(f, 'spine', 'y', i % 2 ? 0.2 : -0.2));
    // A red runner for the showing off, mirrors, dress forms and bolts of cloth between the friends.
    s.box(9, 0.02, 0.9, 0xa8323a, { y: 0.012, z: 0.1 }, 0.008);
    const gaps = [s.slot(0) - 0.66, s.slot(1) - 0.68, s.slot(2) - 0.68, s.slot(3) - 0.68, s.slot(4) - 0.68, s.slot(5) - 0.68, s.slot(5) + 0.66];
    gaps.forEach((x, i) => {
      if (i % 2 === 0) prop.dressForm(s, x, -0.9, [0x2f4a7a, 0xb8862f, 0x2f7d60, 0x7a2f55][i / 2]!);
      else prop.rolls(s, x, -0.8, i);
    });
    for (const x of [-2.05, 0.68, 3.42]) prop.lantern(s, x, 1.75, -1.4, 0.7);
    if (friends.length < 4) {
      const f = s.person(plain('#e9dcc0', '#4a3a34'), { x: s.slot(5), z: -0.7, ry: -0.8 });
      reach(f, 'Right', [-0.1, -0.1, 0.4]);
      reach(f, 'Left', [0.1, -0.1, 0.4]);
    }
  },
};

const souk: WeekSet = {
  h: 2.05,
  cy: 0.85,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd596, mid: 0xf0a37a, top: 0x9a7fb0 }, 0.9);
    s.ground(0xb26a48, 0xc47c54, 0, -30);
    // A lane of houses behind the stalls.
    for (let i = 0; i < 9; i++) {
      const x = -10 + i * 2.5;
      s.box(2.45, 2.3 + ((i * 3) % 4) * 0.35, 1, [0xd07a52, 0xc25f48, 0xdc9a62][i % 3]!, { x, y: 1, z: -4.2 }, 0.2);
      prop.arch(s, x, -3.65, 0.7, 1.35, 0x7a3a3a);
    }
    for (let i = 0; i < 4; i++) prop.stall(s, -3.75 + i * 2.5, -1.7, i);
    const figures = standing(s, friends, 0.1, ['idle', 'point', 'wave', 'idle', 'hold', 'hips']);
    figures.forEach((f, i) => {
      if (i % 3 === 2) return;
      const hand = handAt(f, i % 2 ? 'Left' : 'Right');
      prop.bag(s, hand.x, hand.y - 0.36, hand.z + 0.02, [0x2f7d78, 0xc0563a, 0xd9a13c, 0x6a4a8a][i % 4]!);
    });
    for (let i = 0; i < 6; i++) {
      const x = s.slot(i) + 0.68;
      if (!s.model('souk.pottery', { x, z: 0.1, size: 0.6 })) prop.jar(s, x, 0.1, 0.5, 0xb65a3a);
      prop.jar(s, x - 0.22, 0.35, 0.28, [0x2f6f8a, 0xd9a13c, 0x2f7d60][i % 3]!);
      s.shadow(x, 0.15, 0.8, 0.5);
    }
    prop.string(s, -4.4, 4.4, 1.92, -1.1, 0.16);
    for (const x of [-3.4, -1.1, 1.3, 3.5]) prop.lantern(s, x, 1.62, -1.1, 0.85);
  },
};

const dinner: WeekSet = {
  h: 1.8,
  cy: 0.88,
  lift: 0.75,
  build(s, friends) {
    prop.room(s, { wall: 0x5c2c48, dado: 0x3c1d38, floor: 0x5a2f2c, sky: 0x4a4488 });
    s.lights(0xffb060, 0xffa060, 0x301830, 0x8a70ff, 0.45);
    for (const x of [-2.75, 0, 2.75]) prop.arch(s, x, -2.3, 1.1, 1.75, 0x3c4a8a);
    const others = friends.filter((id) => id !== 'luiz');
    // Luiz sits at the middle of his table, the cake before him.
    const all: CharacterId[] = [...others];
    all.splice(Math.floor(others.length / 2), 0, 'luiz');
    const xs = s.slots(all.length);
    const luizX = xs[all.indexOf('luiz')]!;
    all.forEach((id, i) => {
      const x = xs[i]!;
      prop.chair(s, x, -0.5, 0.54, 0x2f5d66);
      const f = s.seated(s.look(id), x, 0.54, -0.5, -x * 0.1, `friend-${id}`);
      turn(f, 'head', 'y', id === 'luiz' ? 0 : Math.sign(luizX - x) * 0.3);
      gesture(f, id === 'luiz' ? 'cheer' : (['clap', 'wave', 'lap', 'clap', 'hold'] as const)[i % 5]!);
      if (id !== 'luiz' && i % 5 === 4) prop.cup(s, handAt(f).x, handAt(f).y, handAt(f).z, 1);
    });
    prop.longTable(s, 0, 0.02, 8.4, 0.62, 0.58, 0xf3ead8, 0xa8323a);
    prop.cake(s, luizX, 0.59, 0.12);
    for (let i = 0; i < 7; i++) {
      const x = s.slot(0) - 0.6 + i * 1.34;
      if (Math.abs(x - luizX) > 0.35) prop.candle(s, x, 0.58, 0.14);
    }
    for (let i = 0; i < 6; i++) {
      const x = s.slot(i) + 0.32;
      if (Math.abs(x - luizX) < 0.45) continue;
      if (!s.model('item.tajine', { x, y: 0.58, z: 0.1, size: 0.36 })) prop.jar(s, x, 0.1, 0.2, 0xb65a3a, 0.58);
      prop.cup(s, x - 0.52, 0.59, 0.22, 1);
    }
    prop.string(s, -4.2, 4.2, 1.82, -1.4, 0.14);
    for (const x of [-3.4, -1.37, 1.37, 3.4]) prop.lantern(s, x, 1.55, -1.2, 0.75);
  },
};

const casino: WeekSet = {
  h: 1.85,
  cy: 0.9,
  lift: 0.95,
  build(s, friends) {
    prop.room(s, { wall: 0x5a1f34, dado: 0x3a1224, floor: 0x3c1a22, sky: 0x8a2c3c });
    s.lights(0xffc878, 0xffb070, 0x281018, 0x70a0ff, 0.5);
    for (let i = 0; i < 6; i++) prop.curtain(s, s.slot(i) + 0.68, -2.2);
    const figures = standing(s, friends, -0.42, ['cheer', 'clap', 'startle', 'thumb', 'hips', 'cheer']);
    figures.forEach((f, i) => turn(f, 'head', 'x', i % 2 ? 0.1 : -0.08));
    // The table: dark wood rail round green felt.
    s.box(8.4, 0.2, 0.78, 0x4c2418, { y: 0.55, z: 0.12 }, 0.09);
    for (let i = 0; i < 4; i++) s.cyl(0.07, 0.1, 0.5, 0x3c1c14, { x: -3.6 + i * 2.4, y: 0.25, z: 0.12 });
    s.box(8.2, 0.08, 0.72, 0x14784e, { y: 0.66, z: 0.12 }, 0.03);
    s.tube([[-4.2, 0.69, 0.5], [0, 0.69, 0.52], [4.2, 0.69, 0.5]], 0.06, 0x7a3c1c);
    for (let i = 0; i < 12; i++) prop.chips(s, -3.9 + i * 0.71, 0.7, 0.12 + ((i * 7) % 5) * 0.05, 2 + ((i * 5) % 6), i);
    for (let i = 0; i < 6; i++) prop.cards(s, s.slot(i) + 0.08, 0.705, 0.34);
    for (const x of [-2.7, 0, 2.7]) prop.pendant(s, x, 1.76, -0.1, 0x1f6b4a);
  },
};

const massage: WeekSet = {
  h: 1.55,
  cy: 0.72,
  lift: 0.75,
  build(s, friends) {
    prop.room(s, { wall: 0xc98f70, dado: 0x8a5a58, floor: 0x9a6a50, sky: 0xffd9a8 });
    for (const x of [-2.07, 0, 2.07]) prop.arch(s, x, -2.3, 0.9, 1.45, 0xffd596);
    const xs = s.slots(friends.length);
    friends.forEach((id, i) => {
      const x = xs[i]!;
      const table = 0.55;
      s.box(0.82, 0.12, 1.5, 0xf4ead8, { x, y: table - 0.06, z: -0.45 }, 0.055);
      for (const dx of [-0.3, 0.3]) s.cyl(0.04, 0.04, table - 0.1, 0x6b4230, { x: x + dx, y: (table - 0.1) / 2, z: 0.2 });
      // Face down, head to the camera, chin on the hands; bare to the towel, as at the riad.
      const own = s.look(id);
      const f = s.person({ ...own, robe: own.skin, shoes: own.skin, hat: 'none', glasses: 'none' }, { x, z: 0 }, `friend-${id}`);
      const root = f.human?.root;
      if (root) {
        root.rotation.x = Math.PI / 2;
        root.position.set(0, table + 0.12, -0.93);
        f.holder.updateMatrixWorld(true);
      }
      turn(f, 'spine', 'x', -0.35);
      turn(f, 'neck', 'x', -0.55);
      turn(f, 'head', 'x', -0.75);
      turn(f, 'head', 'z', (i % 2 ? -1 : 1) * 0.12);
      reach(f, 'Left', [-0.16, -0.14, 0.24], [1, 0, -0.1]);
      reach(f, 'Right', [0.16, -0.14, 0.24], [-1, 0, -0.1]);
      // The towel over the back and legs.
      s.box(0.66, 0.2, 0.62, [0x4fa6a0, 0xe89a70, 0xa088c8][i % 3]!, { x, y: table + 0.13, z: -0.78 }, 0.09);
      s.shadow(x, -0.3, 1.1, 1.8, 0.45);
    });
    for (let i = 0; i < 6; i++) {
      const x = s.slot(i) + (friends.length === 0 ? 0 : 0.52);
      prop.pendant(s, x - 0.52, 1.42, -0.6, 0xc98a4a);
      prop.candle(s, x, 0, 0.5);
      for (let k = 0; k < 3; k++) s.puff(x + Math.sin(k * 2) * 0.08, 0.35 + k * 0.14, 0.45, 0.2 + k * 0.05, 0xfff4e4, 0.28 - k * 0.07);
    }
    for (const x of [-2.8, 2.8]) prop.plant(s, x, -1.7, 1.2);
    if (friends.length < 5) {
      const f = s.person(plain('#f4efe4', '#f4efe4'), { x: s.slot(friends.length === 1 ? 4 : 5), z: -0.5, ry: -0.4 });
      gesture(f, 'clap');
    }
  },
};

const yell: WeekSet = {
  h: 2.0,
  cy: 0.85,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd08a, mid: 0xf6987a, top: 0x8f7ab8 });
    s.ground(0xc97a4e, 0xd8925a, 1, -5);
    for (const [x, z] of [[-8, -12], [3.5, -15], [13, -20]] as const) prop.palm(s, x, z, 3.4);
    s.hill(-14, -40, 34, 6, 0xb8685a);
    s.hill(16, -46, 40, 8, 0xa65a66);
    const [loud, ...rest] = friends;
    const at = friends.length <= 1 ? 2 : 1;
    const x = s.slot(at);
    if (loud !== undefined) {
      // Nearer than the others, so bigger.
      const f = s.friend(loud, { x: x * 0.8, y: -0.5, z: 1.1, ry: 0.4 });
      f.holder.scale.setScalar(1.3);
      f.holder.updateMatrixWorld(true);
      turn(f, 'neck', 'x', -0.14);
      turn(f, 'head', 'x', -0.14);
      gesture(f, 'shout');
      s.shadow(x * 0.8, 1.1, 1);
      const mouth = (f.human?.bones.head.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(x, 1.2, 1.1)).add(new THREE.Vector3(0.06, 0.03, 0.2));
      for (let ring = 0; ring < 3; ring++) {
        for (const k of [-4, -3, -1, 0, 1]) {
          const angle = k * 0.34 + 0.25;
          const r = 0.38 + ring * 0.24;
          s.glow(new THREE.CapsuleGeometry(0.014 + ring * 0.004, 0.08 + ring * 0.05, 3, 8), [0xfff6d8, 0xffd27a, 0xffa860][ring]!, { x: mouth.x + Math.cos(angle) * r, y: mouth.y + Math.sin(angle) * r * 0.8, z: mouth.z, rz: angle - Math.PI / 2 });
        }
      }
    }
    const chosen = rest.length === 5 ? [0, 2, 3, 4, 5] : [3, 5, 4, 2].slice(0, rest.length);
    rest.forEach((id, i) => {
      const px = s.slot(chosen[i]!);
      const f = s.friend(id, { x: px, z: -0.3 - (i % 2) * 0.3, ry: (x - px) * 0.18, phase: i * 0.2 });
      gesture(f, (['startle', 'cheer', 'startle'] as const)[i % 3]!);
      turn(f, 'spine', 'z', (px > x ? -1 : 1) * 0.14);
      turn(f, 'head', 'z', (px > x ? -1 : 1) * 0.18);
      s.shadow(px, -0.3 - (i % 2) * 0.3, 0.85);
    });
    if (rest.length < 3) {
      prop.stall(s, s.slot(5) - 0.3, -1.6, 1);
      prop.camel(s, s.slot(4), -3, 0.4, 2);
    }
  },
};

const faint: WeekSet = {
  h: 1.6,
  cy: 0.66,
  lift: 0.8,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd898, mid: 0xf0a07c, top: 0x8c86bc });
    s.ground(0xbe7450, 0xca8458, 1, -5);
    prop.roofs(s, -9);
    for (const [x, z] of [[-2.5, -9], [1.8, -12], [8, -15]] as const) prop.palm(s, x, z, 2.6);
    s.hill(-10, -35, 30, 5, 0xb06060);
    s.hill(14, -40, 36, 7, 0x9c5a68);
    const [down, ...rest] = friends;
    prop.rug(s, 0, 0.25, 3.2, 1.4);
    if (down !== undefined) {
      // Flat on his back across the front, head to the left.
      const f = s.friend(down, { x: 0, z: 0.4, ry: Math.PI / 2 });
      const root = f.human?.root;
      if (root) {
        root.rotation.x = -Math.PI / 2;
        root.position.set(0, 0.16, 0.66);
        f.holder.updateMatrixWorld(true);
      }
      turn(f, 'head', 'x', 0.5);
      turn(f, 'neck', 'x', 0.25);
      reach(f, 'Right', [-0.38, -0.3, -0.04], [-1, 0, 0]);
      reach(f, 'Left', [0.05, -0.42, 0.14], [1, 0, 0.3]);
      s.box(0.42, 0.14, 0.36, 0x2f7d78, { x: -0.66, y: 0.08, z: 0.4 }, 0.07);
      s.shadow(0, 0.4, 1.8, 0.8, 0.5, 0.05);
      for (let i = 0; i < 3; i++) prop.star(s, -0.75 + i * 0.22, 0.72 + (i % 2) * 0.12, 0.5, 0.06);
    }
    const xs = [-2.3, -1.1, 0.1, 1.25, 2.35];
    const order = [[], [3], [1, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4]][rest.length]!;
    rest.forEach((id, i) => {
      const x = xs[order[i]!]!;
      const f = s.friend(id, { x, z: -0.3, ry: -x * 0.25, phase: i * 0.19 });
      turn(f, 'spine', 'x', 0.3);
      turn(f, 'head', 'x', 0.1);
      s.shadow(x, -0.3, 0.85);
      if (i % 3 === 0) {
        reach(f, 'Right', [0.02, -0.25, 0.42]);
        const hand = handAt(f);
        prop.teapot(s, hand.x, hand.y - 0.08, hand.z + 0.06, 0.85);
      } else if (i % 3 === 1) {
        reach(f, 'Right', [0.0, -0.05, 0.4]);
        const hand = handAt(f);
        prop.fan(s, hand.x, hand.y - 0.04, hand.z + 0.06);
      } else gesture(f, 'startle');
    });
    if (rest.length === 0) {
      prop.teapot(s, 1.35, 0.06, 0.4, 1.4);
      prop.fan(s, 1.9, 0.35, 0.2);
    }
    if (rest.length < 2) prop.teapot(s, -2.3, 0.05, 0.2, 1.2);
    for (const x of [-3, 3]) prop.plant(s, x, -0.9, 1.1);
  },
};

const carReturn: WeekSet = {
  h: 2.15,
  cy: 0.9,
  lift: 0.5,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd596, mid: 0xc9c4c4, top: 0x7a9ac8 });
    s.ground(0x8d766c, 0x967f74, 0.8, -12);
    prop.lot(s);
    if (!s.model('vehicle.lodgy.real', { x: 0.4, z: -1.5, ry: -Math.PI / 2 + 0.22, size: 4.5 })) prop.plainCar(s, 0.4, -1.5, -Math.PI / 2 + 0.22, 0xe8e4dc);
    s.shadow(0.4, -1.5, 5, 2.4, 0.5);
    const clerkAt = friends.length === 6 ? -3.9 : s.slot(friends.length === 1 ? 4 : 5);
    const xs = friends.length === 1 ? [s.slot(2)] : friends.length === 6 ? s.slots(6) : [0, 1, 2, 3, 4].slice(0, friends.length).map((i) => s.slot(friends.length === 2 ? i * 2 : i));
    friends.forEach((id, i) => {
      const x = xs[i]!;
      const f = s.friend(id, { x: friends.length === 6 && i === 0 ? x + 0.3 : x, z: 0.1, ry: (clerkAt - x) * 0.07, phase: i * 0.21 });
      gesture(f, (['hips', 'idle', 'startle', 'idle', 'wave', 'hips'] as const)[i % 6]!);
      s.shadow(x, 0.1, 0.85);
    });
    const clerk = s.person(plain('#dfe6ee', '#2f3648', '#d9a877', 2), { x: clerkAt, z: 0.45, ry: clerkAt > 0 ? -0.7 : 0.7 });
    reach(clerk, 'Left', [-0.12, -0.14, 0.34]);
    reach(clerk, 'Right', [0.1, -0.12, 0.36]);
    const hand = handAt(clerk, 'Left');
    prop.clipboard(s, hand.x, hand.y + 0.06, hand.z + 0.06, clerkAt > 0 ? -0.5 : 0.5);
    s.shadow(clerkAt, 0.45, 0.8);
    for (const x of [-6.5, -2.5, 3, 7]) prop.palm(s, x, -7, 2.6);
    s.box(20, 0.9, 0.3, 0xd9986a, { y: 0.45, z: -9 }, 0.12);
    s.hill(-18, -50, 44, 8, 0xb87a66);
    s.hill(20, -55, 50, 10, 0xa56a70);
    for (const x of [-4.1, 4.05]) prop.cone(s, x, -0.2);
  },
};

const lounge: WeekSet = {
  h: 1.9,
  cy: 0.8,
  build(s, friends) {
    prop.room(s, { wall: 0x3f6f73, dado: 0x2b4f5c, floor: 0xa8704c, sky: 0xf6a878 });
    for (const x of [-2.75, 0, 2.75]) prop.arch(s, x, -2.3, 1.5, 1.7, 0xffb884);
    const [star, film, ...rest] = friends;
    const posing = friends.length === 1 ? s.slot(2) : s.slot(1);
    const filming = s.slot(3);
    if (star !== undefined) {
      const f = s.friend(star, { x: posing, z: 0.35, ry: friends.length === 1 ? 0.15 : 0.35 });
      gesture(f, 'dab');
      turn(f, 'spine', 'z', 0.1);
      s.shadow(posing, 0.35, 0.85);
      for (let i = 0; i < 4; i++) prop.star(s, posing - 0.62 + i * 0.4, 1.3 + (i % 2) * 0.3, 0.2, 0.05);
      prop.ring(s, posing + 0.72, 0.1);
    }
    if (film !== undefined) {
      const f = s.friend(film, { x: filming, z: 0.4, ry: -0.75 });
      gesture(f, 'phone');
      const a = handAt(f, 'Left');
      const b = handAt(f, 'Right');
      prop.phone(s, (a.x + b.x) / 2, (a.y + b.y) / 2 + 0.06, (a.z + b.z) / 2 + 0.03, -0.75);
      s.shadow(filming, 0.4, 0.85);
    } else prop.tripod(s, filming, 0.3);
    const seats = [0, 2, 4, 5];
    for (const x of [s.slot(0), (s.slot(4) + s.slot(5)) / 2, s.slot(2)]) {
      const wide = x > 1 ? 2.5 : 1.2;
      prop.sofa(s, x, -0.75, wide, 0.42, x > 1 ? 0xd9704a : 0xe0a84a);
    }
    rest.forEach((id, i) => {
      const x = s.slot(seats[i]!);
      const f = s.seated(s.look(id), x, 0.42, -0.65, -x * 0.1, `friend-${id}`);
      gesture(f, (['wave', 'lap', 'clap', 'cheer'] as const)[i % 4]!);
    });
    prop.roundTable(s, s.slot(4), 0.45, 0.32, 0.34, 0xc89858);
    prop.teapot(s, s.slot(4), 0.35, 0.45, 0.8);
    prop.rug(s, 0, 0.3, 8, 1.3);
    for (const x of [-4.0, 4.05]) prop.plant(s, x, -0.5, 1.4);
    for (const x of [-1.37, 1.37]) prop.lantern(s, x, 1.65, -1.1, 0.7);
  },
};

const boarding: WeekSet = {
  h: 2.05,
  cy: 0.85,
  lift: 0.5,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffc98a, mid: 0xe8909a, top: 0x6a6aa8 });
    s.ground(0x8a6f74, 0x957a7c, 0, -40);
    prop.plane(s, -0.4, -10);
    s.box(30, 0.02, 0.2, 0xf2c24e, { y: 0.012, z: -1.6 }, 0.008);
    s.hill(-26, -60, 46, 9, 0x8a5a78);
    s.hill(24, -64, 56, 11, 0x7a5078);
    for (const x of [-12, -8, 9, 13]) prop.palm(s, x, -16, 3.6);
    // Luiz rides the trolley, the others around him.
    const others = friends.filter((id) => id !== 'luiz');
    const at = s.slot(others.length === 0 ? 2 : 3);
    const free = [2, 1, 4, 0, 5].slice(0, others.length);
    const trolley = prop.trolley(s, at, 0.35);
    const luiz = s.seated(s.look('luiz'), at - 0.05, trolley, 0.35, 0.25, friends.includes('luiz') ? 'friend-luiz' : undefined);
    gesture(luiz, 'cheer');
    others.forEach((id, i) => {
      const x = s.slot(free[i]!);
      const f = s.friend(id, { x, z: -0.1 - (i % 2) * 0.2, ry: (at - x) * 0.1 + (i === 0 ? 0.3 : 0), phase: i * 0.21 });
      s.shadow(x, -0.1 - (i % 2) * 0.2, 0.85);
      if (i === 0) {
        // Pushing.
        reach(f, 'Right', [0.02, -0.34, 0.4]);
        reach(f, 'Left', [-0.02, -0.34, 0.4]);
        turn(f, 'spine', 'x', 0.15);
      } else gesture(f, (['wave', 'idle', 'cheer', 'hips'] as const)[(i - 1) % 4]!);
    });
    const spare = [0, 4, 5].filter((i) => !free.includes(i) && i !== 3);
    for (const i of spare) prop.luggage(s, s.slot(i), -0.3, i);
  },
};

const road: WeekSet = {
  h: 2.3,
  cy: 0.95,
  lift: 0.6,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd996, mid: 0xbcd4d8, top: 0x5f98cc });
    s.ground(0xc0643c, 0xd07a46, 1.4, -5);
    prop.roadStrip(s, -0.9);
    const x = friends.length === 0 ? 0.3 : friends.length <= 2 ? 0.2 : 0.6;
    if (!s.model('vehicle.lodgy.real', { x, z: -1.1, y: 0.03, ry: Math.PI / 2 - 0.3, size: 4.5 })) prop.plainCar(s, x, -1.1, Math.PI / 2 - 0.3, 0xe8e4dc);
    s.shadow(x, -1.1, 5, 2.2, 0.5, 0.05);
    for (let i = 0; i < 12; i++) s.puff(x - 2.4 - i * 0.22, 0.2 + (i % 3) * 0.1, -1.2, 0.5 + i * 0.1, 0xf0b888, 0.5 - i * 0.035);
    standing(s, friends, 0.3);
    for (const [px, z, t] of [[-6.5, -6, 2.7], [-3.6, -9, 3.2], [5.2, -7, 2.8], [9.5, -12, 3.6]] as const) prop.palm(s, px, z, t);
    prop.atlas(s);
    for (const [px, z] of [[-4.4, -0.2], [4.5, -0.6], [3.4, -3.5], [-2.6, -3.8]] as const) prop.stones(s, px, z);
    prop.sun(s, 14, 6, -80, 8);
  },
};

const villa: WeekSet = {
  h: 2.0,
  cy: 0.8,
  lift: 0.85,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffdca4, mid: 0xf2b0a0, top: 0x6f94cc });
    s.ground(0xd9a076, 0xe0ac80, 0, -30);
    prop.villaHouse(s, -4.6);
    prop.pool(s, 0, -2, 7, 2.2);
    for (const x of [s.slot(0) + 0.3, s.slot(5) - 0.3]) {
      if (!s.model('villa.lounger', { x, z: -0.5, ry: x < 0 ? 0.7 : -0.7, size: 1.6 })) prop.lounger(s, x, -0.5, x < 0 ? 0.7 : -0.7);
      prop.parasol(s, x + (x < 0 ? -0.35 : 0.35), -0.9);
    }
    standing(s, friends, 0.3, ['wave', 'cheer', 'hips', 'idle', 'wave', 'idle']);
    for (const x of [-7.5, -5, 5.4, 8]) prop.palm(s, x, -6, 3);
    for (const x of [-2.7, 0, 2.7]) prop.plant(s, x, -3.4, 0.9);
  },
};

const medina: WeekSet = {
  h: 2.2,
  cy: 0.95,
  lift: 0.75,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffcf8a, mid: 0xf2948a, top: 0x7a70b0 }, 0.9);
    s.ground(0xa8583e, 0xb5654a, 0, -40);
    prop.roofs(s);
    if (!s.model('backdrop.minaret', { x: 1.37, y: -1.3, z: -9, tall: 4.4 })) prop.minaret(s, 1.37, -9);
    // The terrace's parapet behind the friends, with pots.
    s.box(12, 0.5, 0.2, 0xc4684a, { y: 0.25, z: -1.1 }, 0.06);
    s.box(12, 0.09, 0.3, 0xf2d0a0, { y: 0.54, z: -1.1 }, 0.04);
    for (let i = 0; i < 16; i++) prop.arch(s, -4.5 + i * 0.6, -0.99, 0.2, 0.3, 0x8a3c3c);
    for (let i = 0; i < 6; i++) prop.jar(s, s.slot(i) + 0.68, -0.8, 0.34, [0x2f6f8a, 0xd9a13c, 0x2f7d60][i % 3]!);
    standing(s, friends, 0.1);
    if (friends.length === 0) prop.rug(s, 0, 0, 3, 1.2);
    prop.birds(s, -2.6, 2.1, -7);
    prop.birds(s, 4.5, 2.7, -12);
    prop.sun(s, -9, 3, -45, 4.5);
  },
};

const palms: WeekSet = {
  h: 2.3,
  cy: 0.95,
  lift: 0.55,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd48e, mid: 0xf4a480, top: 0x7c86bc });
    s.ground(0xcc8650, 0xbc9a54, 0.9, -6);
    // Trunks in the gaps, crowns over the top of the picture.
    for (const [x, z, t] of [[-4.4, -1.6, 3.4], [-1.4, -3.4, 3], [3.9, -2.2, 3.6], [-7, -7, 4.6], [1.6, -8, 4], [6.6, -9, 5], [-3, -13, 4.5], [10, -14, 5], [-11, -15, 5]] as const) prop.palm(s, x, z, t);
    prop.camel(s, friends.length === 0 ? 0 : 1.9, -2.4, 0, 2.5);
    prop.camel(s, -2.6, -4.6, Math.PI, 2.1);
    standing(s, friends, 0.2);
    for (let i = 0; i < 26; i++) prop.tuft(s, -5 + ((i * 37) % 100) / 10, -0.6 - ((i * 13) % 30) / 10);
    s.hill(-16, -45, 40, 7, 0xb86a58);
    s.hill(20, -50, 46, 9, 0x9c5e6c);
    prop.sun(s, 8, 3.4, -45, 4);
  },
};

const mountains: WeekSet = {
  h: 2.3,
  cy: 1.0,
  lift: 0.45,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xf8dcc0, mid: 0x9ec0e0, top: 0x5a88c4 });
    s.ground(0xb85a3a, 0xc8704a, 1.5, -4);
    prop.atlas(s);
    for (const [x, z, w, h] of [[-9, -16, 14, 2.4], [6, -19, 18, 2.8], [17, -15, 14, 3], [-19, -22, 18, 3.6], [-1, -28, 16, 2.2]] as const) s.hill(x, z, w, h, z < -18 ? 0xa84e3c : 0xbc5e3a);
    for (let i = 0; i < 14; i++) prop.tree(s, -13 + i * 2 + ((i * 3) % 2), -9 - ((i * 7) % 5), 0.9 + (i % 3) * 0.3);
    for (const x of [-3.4, 3.2]) prop.village(s, x * 1.8, -14);
    standing(s, friends, 0.1);
    for (const [x, z] of [[-4.2, -0.3], [4.3, -0.1], [-1.6, -2.5], [2.2, -3]] as const) prop.stones(s, x, z);
  },
};

const sunset: WeekSet = {
  h: 2.0,
  cy: 0.92,
  lift: 0.2,
  build(s, friends) {
    s.sky({ horizon: 0xffd070, mid: 0xf4706a, top: 0x5a3c80 });
    s.fog(0xe87a68, 14, 120);
    s.lights(0x6a3050, 0x6a3458, 0x2a1428, 0xffa050, 0.75);
    s.ground(0x3a1428, 0x46182e, 0.5, -4);
    const who = friends.length > 0 ? friends : CHARACTER_IDS;
    const xs = s.slots(who.length);
    who.forEach((id, i) => {
      const look = s.look(id);
      // Silhouettes: every colour turned to dusk, the rim light drawing the edge.
      const dark: HumanLook = { ...look, skin: '#3a1a2a', top: '#2a1226', under: '#2a1226', trim: '#2a1226', trousers: '#200e20', shoes: '#140a14', hair: { style: look.hair.style, colour: '#180a16' } };
      const x = xs[i]!;
      const f = s.person(dark, { x, y: 0.02, z: (i % 2) * -0.12, ry: Math.PI + x * 0.05, phase: i * 0.15 }, `friend-${id}`);
      gesture(f, (['idle', 'cheer', 'hips', 'idle', 'wave', 'point'] as const)[i % 6]!);
    });
    // The ridge they stand on, and hills fading to the sun.
    s.hill(0, -0.2, 16, 0.02, 0x2a1020);
    s.box(14, 0.6, 1.6, 0x2a1020, { y: -0.3, z: -0.1 }, 0.28);
    for (let i = 0; i < 22; i++) prop.tuft(s, -4.4 + i * 0.42, 0.2 + (i % 3) * 0.1, 0x2a1020);
    s.hill(-8, -14, 16, 1.6, 0x5a2038);
    s.hill(9, -20, 24, 2.4, 0x6e2a44);
    s.hill(-14, -35, 36, 5, 0x8a3850);
    s.hill(16, -48, 46, 7.5, 0xa84c5c);
    for (const x of [-7, 7.6]) prop.palm(s, x, -12, 3.4, 0x2a1020);
    prop.sun(s, 1.37, 3.1, -40, 9);
    prop.birds(s, -5, 2.6, -14);
  },
};

export const SETS: Readonly<Record<PictureId, WeekSet>> = { golf, coffee, buggy, tailor, souk, dinner, casino, massage, yell, faint, carReturn, lounge, boarding, road, villa, medina, palms, mountains, sunset };
