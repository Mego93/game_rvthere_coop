import { type CharacterId } from '@lodgy/shared';
import { gesture, handAt, reach, turn } from './weekKit';
import * as prop from './weekProps';
import { plain, standing, windowsFor, UPRIGHT, type WeekSet } from './weekCommon';

const coffee: WeekSet = {
  h: 1.15,
  cy: 0.72,
  lift: 0.3,
  build(s, friends) {
    prop.room(s, { wall: 0xd98a5a, dado: 0x2f7d78, floor: 0x9a5a42, sky: 0xffcf90 });
    for (const i of [0.5, 2.5, 4.5]) prop.arch(s, s.at(i, -2.2), -2.2, 0.8, 1.35, 0xffd596);
    const windows = windowsFor(friends);
    friends.forEach((id, i) => {
      const x = s.at(windows[i]!, -0.2);
      const yaw = s.facing(x, -0.2);
      prop.chair(s, x, -0.3, 0.4, 0x2f7d78);
      const f = s.seated(s.look(id), x, 0.4, -0.3, yaw, `friend-${id}`);
      // The one who paid raises the cup.
      if (i === 0) {
        reach(f, 'Right', [0.02, -0.08, 0.38]);
        const hand = handAt(f);
        prop.cup(s, hand.x, hand.y - 0.02, hand.z + 0.05, 1.25);
        prop.steam(s, hand.x, hand.y + 0.17, hand.z + 0.05, 0.08);
        prop.halo(s, hand.x, hand.y + 0.05, hand.z, 0.5, 0xffd070, 0.45);
      } else gesture(f, (['wave', 'lap', 'clap', 'thumb', 'lap'] as const)[(i - 1) % 5]!);
    });
    for (const i of [0.5, 2.5, 4.5]) {
      const x = s.at(i, 0.2);
      prop.roundTable(s, x, 0.2, 0.26, 0.52, 0xf1e3c8);
      prop.teapot(s, x - 0.07, 0.53, 0.18, 0.75);
      prop.cup(s, x + 0.14, 0.53, 0.26, 0.9);
      prop.steam(s, x + 0.14, 0.66, 0.26, 0.09);
    }
    for (const i of [-0.1, 5.1]) prop.plant(s, s.at(i, -1.3), -1.3, 1.1);
    for (const i of [0.5, 2.5, 4.5]) prop.lantern(s, s.at(i, -1.2), 1.28, -1.2, 0.6);
  },
};

const tailor: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.room(s, { wall: 0x8c3f3f, dado: 0x5a2c33, floor: 0xa06a44, sky: 0xffd79a });
    for (const i of [0.5, 2.5, 4.5]) prop.shelves(s, s.at(i, -2.3), -2.3);
    const figures = standing(s, friends, 0, ['hips', 'dab', 'idle', 'hips', 'wave', 'hips']);
    figures.forEach((f, i) => turn(f, 'spine', 'y', i % 2 ? 0.2 : -0.2));
    // A red runner for the showing off, mirrors, dress forms and bolts of cloth between the friends.
    s.box(9, 0.02, 0.9, 0xa8323a, { y: 0.012, z: 0.1 }, 0.008);
    for (let i = 0; i < 7; i++) {
      const x = s.at(i - 0.5, -0.9);
      if (i % 2 === 0) prop.dressForm(s, x, -0.9, [0x2f4a7a, 0xb8862f, 0x2f7d60, 0x7a2f55][i / 2]!);
      else prop.rolls(s, x, -0.9, i);
    }
    for (const i of [1.5, 3.5]) prop.lantern(s, s.at(i, -1.4), 1.45, -1.4, 0.55);
    // The tailor, where no friend stands.
    if (friends.length < 6) {
      const x = s.at(friends.length < 4 ? 4 : friends.length === 4 ? 0 : 5, -0.4);
      const f = s.person(plain('#e9dcc0', '#4a3a34'), { x, z: -0.4, ry: s.facing(x, -0.4) });
      reach(f, 'Right', [0.05, -0.14, 0.36]);
      reach(f, 'Left', [-0.05, -0.14, 0.36]);
    }
  },
};

const dinner: WeekSet = {
  h: 1.2,
  cy: 0.88,
  lift: 0.42,
  build(s, friends) {
    prop.room(s, { wall: 0x5c2c48, dado: 0x3c1d38, floor: 0x5a2f2c, sky: 0x4a4488, night: true });
    s.lights(0xffc070, 0xffb070, 0x402038, 0x8a70ff, 0.75);
    for (const i of [0.5, 2.5, 4.5]) prop.arch(s, s.at(i, -2.3), -2.3, 0.9, 1.45, 0x3c4a8a);
    const others = friends.filter((id) => id !== 'luiz');
    // Luiz sits at the middle of his table, the cake before him.
    const all: CharacterId[] = [...others];
    all.splice(Math.floor(others.length / 2), 0, 'luiz');
    const windows = windowsFor(all);
    const luizAt = windows[all.indexOf('luiz')]!;
    all.forEach((id, i) => {
      const x = s.at(windows[i]!, -0.4);
      prop.chair(s, x, -0.5, 0.54, 0x2f5d66);
      const f = s.seated(s.look(id), x, 0.54, -0.5, s.facing(x, -0.4), `friend-${id}`);
      turn(f, 'head', 'y', id === 'luiz' ? 0 : Math.sign(luizAt - windows[i]!) * 0.2);
      gesture(f, id === 'luiz' ? 'cheer' : (['clap', 'wave', 'lap', 'clap', 'thumb'] as const)[i % 5]!);
    });
    prop.longTable(s, 0, 0.02, 9, 0.6, 0.56, 0xf3ead8, 0xa8323a);
    prop.cake(s, s.at(luizAt, 0.15), 0.57, 0.15);
    for (let i = 0; i < 6; i++) {
      if (!s.model('item.tajine', { x: s.at(i + 0.5, 0.1), y: 0.56, z: 0.1, size: 0.3 })) prop.jar(s, s.at(i + 0.5, 0.1), 0.1, 0.18, 0xb65a3a, 0.56);
      prop.candle(s, s.at(i + 0.32, 0.18), 0.56, 0.18);
      if (i !== luizAt) prop.cup(s, s.at(i - 0.22, 0.2), 0.57, 0.2, 0.9);
    }
    prop.string(s, -4.2, 4.2, 1.6, -1.4, 0.1);
    for (const i of [0.5, 2.5, 4.5]) prop.lantern(s, s.at(i, -1.2), 1.36, -1.2, 0.55);
  },
};

const casino: WeekSet = {
  h: 1.3,
  cy: 0.95,
  lift: 0.5,
  build(s, friends) {
    prop.room(s, { wall: 0x5a1f34, dado: 0x3a1224, floor: 0x3c1a22, sky: 0x8a2c3c });
    s.lights(0xffc878, 0xffb070, 0x281018, 0x70a0ff, 0.5);
    for (let i = 0; i < 7; i++) prop.curtain(s, s.at(i - 0.5, -2.2), -2.2);
    const figures = standing(s, friends, -0.42, ['cheer', 'clap', 'startle', 'thumb', 'wave', 'cheer']);
    figures.forEach((f, i) => turn(f, 'head', 'x', i % 2 ? 0.1 : -0.08));
    // The table: dark wood rail round green felt.
    s.box(8.4, 0.2, 0.78, 0x4c2418, { y: 0.55, z: 0.12 }, 0.09);
    for (let i = 0; i < 4; i++) s.cyl(0.07, 0.1, 0.5, 0x3c1c14, { x: -3.6 + i * 2.4, y: 0.25, z: 0.12 });
    s.box(8.2, 0.08, 0.72, 0x14784e, { y: 0.66, z: 0.12 }, 0.03);
    s.tube([[-4.2, 0.69, 0.5], [0, 0.69, 0.52], [4.2, 0.69, 0.5]], 0.06, 0x7a3c1c);
    for (let i = 0; i < 12; i++) prop.chips(s, -3.9 + i * 0.71, 0.7, 0.12 + ((i * 7) % 5) * 0.05, 2 + ((i * 5) % 6), i);
    for (let i = 0; i < 6; i++) prop.cards(s, s.at(i + 0.1, 0.34), 0.705, 0.34);
    for (const i of [0.5, 2.5, 4.5]) prop.pendant(s, s.at(i, -0.1), 1.5, -0.1, 0x1f6b4a);
  },
};

const massage: WeekSet = {
  h: 1.2,
  cy: 0.62,
  lift: 0.55,
  build(s, friends) {
    prop.room(s, { wall: 0xc98f70, dado: 0x8a5a58, floor: 0x9a6a50, sky: 0xffd9a8 });
    for (const i of [0.5, 2.5, 4.5]) prop.arch(s, s.at(i, -2.3), -2.3, 0.8, 1.2, 0xffd596);
    const windows = windowsFor(friends);
    friends.forEach((id, i) => {
      const x = s.at(windows[i]!, 0.15);
      const table = 0.55;
      s.box(0.8, 0.12, 1.5, 0xf4ead8, { x, y: table - 0.06, z: -0.45 }, 0.055);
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
      reach(f, 'Left', [-0.16, -0.14, 0.24], [1, 0, -0.5]);
      reach(f, 'Right', [0.16, -0.14, 0.24], [-1, 0, -0.5]);
      // The towel over the back and legs.
      s.box(0.66, 0.2, 0.62, [0x4fa6a0, 0xe89a70, 0xa088c8][i % 3]!, { x, y: table + 0.13, z: -0.78 }, 0.09);
      s.shadow(x, -0.3, 1.1, 1.8, 0.45);
    });
    for (let i = 0; i < 6; i++) {
      const x = s.at(i + 0.5, 0.3);
      prop.pendant(s, s.at(i, -0.6), 1.2, -0.6, 0xc98a4a);
      prop.candle(s, x, 0.3, 0.3);
      for (let k = 0; k < 3; k++) s.puff(x + Math.sin(k * 2) * 0.06, 0.6 + k * 0.12, 0.35, 0.16 + k * 0.04, 0xfff4e4, 0.28 - k * 0.07);
    }
    for (const i of [0.5, 4.5]) prop.plant(s, s.at(i, -1.7), -1.7, 1);
    // A table made ready.
    if (friends.length < 5) {
      const x = s.at(4, -0.3);
      s.box(0.8, 0.12, 1.2, 0xf4ead8, { x, y: 0.49, z: -0.1 }, 0.055);
      s.box(0.5, 0.1, 0.3, 0x4fa6a0, { x, y: 0.6, z: -0.1 }, 0.045);
    }
  },
};

const lounge: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.room(s, { wall: 0x3f6f73, dado: 0x2b4f5c, floor: 0xa8704c, sky: 0xf6a878 });
    for (const i of [0.5, 2.5, 4.5]) prop.arch(s, s.at(i, -2.3), -2.3, 1.2, 1.55, 0xffb884);
    // One poses, one films him, the rest watch from the sofas.
    const order = [2, 3, 1, 4, 0, 5];
    const [star, film, ...rest] = friends;
    for (const [i, wide, colour] of [[0.5, 2.1, 0xe0a84a], [4.5, 2.1, 0xd9704a]] as const) prop.sofa(s, s.at(i, -0.75), -0.75, wide, 0.5, colour);
    if (star !== undefined) {
      const x = s.at(order[0]!, 0.2);
      const f = s.friend(star, { x, z: 0.2, ry: s.facing(x, 0.2) + (friends.length === 1 ? 0.1 : 0.25) });
      gesture(f, 'dab');
      turn(f, 'spine', 'z', 0.08);
      for (let i = 0; i < 4; i++) prop.star(s, x - 0.5 + i * 0.33, 1.3 + (i % 2) * 0.18, -0.2, 0.04);
    }
    if (film !== undefined) {
      const x = s.at(order[1]!, 0.2);
      const yaw = -0.6;
      const f = s.friend(film, { x, z: 0.2, ry: yaw });
      gesture(f, 'phone');
      const a = handAt(f, 'Left');
      const b = handAt(f, 'Right');
      prop.phone(s, (a.x + b.x) / 2, (a.y + b.y) / 2 + 0.06, (a.z + b.z) / 2 + 0.03, yaw);
    } else prop.tripod(s, s.at(3, 0.2), 0.2);
    rest.forEach((id, i) => {
      const x = s.at(order[i + 2]!, -0.65);
      const f = s.seated(s.look(id), x, 0.5, -0.65, s.facing(x, -0.65), `friend-${id}`);
      gesture(f, (['wave', 'lap', 'clap', 'cheer'] as const)[i % 4]!);
    });
    prop.ring(s, s.at(1.5, -1.2), -1.2);
    for (const i of [-0.45, 5.45]) prop.plant(s, s.at(i, -1.5), -1.5, 1.2);
    for (const i of [1.5, 3.5]) prop.lantern(s, s.at(i, -1.1), 1.4, -1.1, 0.55);
  },
};

export const INDOOR = { coffee, tailor, dinner, casino, massage, lounge } satisfies Record<string, WeekSet>;
