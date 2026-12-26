import { CHARACTER_IDS, VEHICLES, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import type { HumanLook } from '../humanRig';
import { seatedFigureAt } from '../vehicleMesh';
import { gesture, handAt, reach, turn } from './weekKit';
import * as prop from './weekProps';
import { plain, standing, windowsFor, UPRIGHT, type WeekSet } from './weekCommon';

const golf: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffe0a0, mid: 0xbfd9d0, top: 0x6fa6cf });
    s.ground(0x5c9443, 0x79ad4a, 1.2, -9);
    for (const [x, z, r] of [[-5, -9, 1.6], [3, -13, 2.2], [8, -19, 2.6]] as const) {
      s.cyl(r, r, 0.04, 0xa9d266, { x, y: 0.05, z }, 28);
      prop.flag(s, x, z, 1.6);
    }
    for (let i = 0; i < 11; i++) prop.tree(s, -26 + i * 5.2 + ((i * 7) % 4), -30 - (i % 3) * 4, 2.2 + (i % 3) * 0.6);
    s.hill(-20, -62, 46, 8, 0xc98a62);
    s.hill(18, -66, 56, 11, 0xb87a66);
    const windows = windowsFor(friends);
    // The best one is not at the end of the row, so the club has room.
    const best = friends.length > 2 ? 1 : 0;
    let watched = 0;
    friends.forEach((id, i) => {
      if (i === best) {
        const x = s.at(windows[i]!, 0.15);
        const f = s.friend(id, { x, y: 0.02, z: 0.15, ry: s.facing(x, 0.15) + 0.2, clip: 'golfSwing', phase: 0.42 });
        prop.club(s, f);
        s.ball(0.045, 0xfdf9ee, { x: x + 0.42, y: 1.45, z: 0.1 });
        for (let k = 1; k < 5; k++) s.halo(x + 0.42 - k * 0.05, 1.45 - k * 0.1, 0.1, 0.14 - k * 0.02, 0xfff0c0, 0.6 - k * 0.11);
        return;
      }
      const x = s.at(windows[i]!, -0.25);
      const f = s.friend(id, { x, z: -0.25, ry: s.facing(x, -0.25) - 0.25, phase: (i * 0.23) % 1 });
      turn(f, 'spine', 'x', -0.1);
      gesture(f, (['wave', 'point', 'cheer', 'hips', 'idle'] as const)[watched++ % 5]!);
    });
    prop.halo(s, -3.5, 1.5, -6, 4, 0xffc46a, 0.4);
  },
};

const buggy: WeekSet = {
  h: 1.7,
  cy: 1.31,
  lift: 0.35,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd08a, mid: 0xf59a78, top: 0x8a86c0 });
    s.ground(0xd98e4e, 0xe4a45e, 0.6, -5);
    for (const [x, z, w, h] of [[-9, -12, 16, 2.6], [8, -15, 20, 3.2], [-2, -26, 26, 4.2], [20, -30, 24, 5], [-22, -34, 26, 6]] as const) s.hill(x, z, w, h, z < -20 ? 0xc06a52 : 0xdd9052);
    s.hill(-12, -55, 40, 10, 0xa45a62);
    const windows = windowsFor(friends);
    // The six-seater, side on, a friend to each row and window; a second one follows for more than three.
    const centres = friends.length > 3 ? [4, 1] : [friends.length === 2 ? 2.5 : 2];
    const scale = 1.15;
    const yaw = -Math.PI / 2 - 0.1;
    const bottom = VEHICLES.buggy.wheelY - VEHICLES.buggy.suspensionRest - VEHICLES.buggy.wheelRadius;
    const seat = (seatedFigureAt(VEHICLES.buggy, 'seat1')!.y - bottom) * scale;
    for (const centre of centres) {
      const x = s.at(centre, -0.5) + 0.14;
      // Its livery carries lettering, so it is painted plain.
      const car = s.model(s.deps.lite ? 'vehicle.buggy.phone' : 'vehicle.buggy', { x, z: -0.5, ry: yaw, size: 4.2786 * scale, repaint: { livery: 0xe0622c } });
      if (!car) prop.plainCar(s, x, -0.5, yaw, 0xc8642e, scale);
      s.shadow(x, -0.3, 5, 2.4, 0.55);
      for (let i = 0; i < 9; i++) s.puff(x - 2.5 - i * 0.14, 0.45 + ((i * 3) % 5) * 0.09, -0.4, 0.5 + i * 0.09, 0xf4c590, 0.55 - i * 0.045);
    }
    friends.forEach((id, i) => {
      // Inside the cabin, so that the side panel hides the legs.
      const x = s.at(windows[i]!, -0.08);
      const f = s.friend(id, { x, y: seat + 0.13, z: -0.08, ry: s.facing(x, -0.08) + 0.45, clip: 'sit' });
      turn(f, 'head', 'y', -0.3);
      if (i === 0) reach(f, 'Right', [0.1, -0.28, 0.42]);
      else gesture(f, (['cheer', 'wave', 'lap', 'cheer', 'wave'] as const)[(i - 1) % 5]!);
    });
    for (const [i, z] of [[0, -3], [5, -3.5]] as const) prop.stones(s, s.at(i, z), z);
    prop.camel(s, s.at(friends.length > 3 ? 2.5 : 5, -4.5), -4.5, -0.3, 2.1);
    prop.sun(s, -9, 2.7, -45, 4);
  },
};

const souk: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd596, mid: 0xf0a37a, top: 0x9a7fb0 }, 0.9);
    s.ground(0xb26a48, 0xc47c54, 0, -30);
    // A lane of houses behind the stalls.
    for (let i = 0; i < 9; i++) {
      const x = -10 + i * 2.5;
      s.box(2.45, 2 + ((i * 3) % 4) * 0.2, 1, [0xd07a52, 0xc25f48, 0xdc9a62][i % 3]!, { x, y: 1, z: -4.2 }, 0.2);
      prop.arch(s, x, -3.65, 0.6, 1.2, 0x7a3a3a);
    }
    for (let i = 0; i < 4; i++) prop.stall(s, -3.75 + i * 2.5, -1.7, i);
    const figures = standing(s, friends, 0.1, ['idle', 'point', 'wave', 'idle', 'hold', 'hips']);
    figures.forEach((f, i) => {
      if (i % 3 === 2) return;
      const hand = handAt(f, i % 2 ? 'Left' : 'Right');
      prop.bag(s, hand.x, hand.y - 0.36, hand.z + 0.02, [0x2f7d78, 0xc0563a, 0xd9a13c, 0x6a4a8a][i % 4]!);
    });
    // Pots in the gaps between the friends.
    for (let i = 0; i < 7; i++) {
      const x = s.at(i - 0.5, -0.7);
      s.box(0.4, 0.45, 0.35, 0x8a5434, { x, y: 0.22, z: -0.7 }, 0.08);
      if (!s.model('souk.pottery', { x, y: 0.45, z: -0.7, size: 0.5 })) prop.jar(s, x, -0.7, 0.4, 0xb65a3a, 0.45);
    }
    prop.string(s, -4.4, 4.4, 1.62, -1.1, 0.1);
    for (const i of [0.5, 2.5, 4.5]) prop.lantern(s, s.at(i, -1.1), 1.34, -1.1, 0.6);
  },
};

const yell: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd08a, mid: 0xf6987a, top: 0x8f7ab8 });
    s.ground(0xc97a4e, 0xd8925a, 1, -5);
    for (const [x, z] of [[-8, -12], [3.5, -15], [13, -20]] as const) prop.palm(s, x, z, 3.4);
    s.hill(-14, -40, 34, 6, 0xb8685a);
    s.hill(16, -46, 40, 8, 0xa65a66);
    const windows = windowsFor(friends);
    const [loud, ...rest] = friends;
    // The one who yells has the middle window of the row.
    const at = windows[Math.floor((windows.length - 1) / 2)] ?? 2;
    const others = windows.filter((i) => i !== at);
    if (loud !== undefined) {
      // Nearer than the others, so bigger; sunk so that the head stays in the picture.
      const x = s.at(at, 0.5);
      const f = s.friend(loud, { x, y: -0.3, z: 0.5, ry: s.facing(x, 0.5) + 0.25 });
      f.holder.scale.setScalar(1.2);
      f.holder.updateMatrixWorld(true);
      turn(f, 'neck', 'x', -0.14);
      turn(f, 'head', 'x', -0.14);
      gesture(f, 'shout');
      const mouth = (f.human?.bones.head.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(x, 1.2, 0.5)).add(new THREE.Vector3(0.02, 0.04, 0.2));
      for (let ring = 0; ring < 3; ring++) {
        for (const angle of [-0.3, 0.12, 0.55, Math.PI - 0.55, Math.PI - 0.12, Math.PI + 0.3]) {
          const r = 0.27 + ring * 0.13;
          s.glow(new THREE.CapsuleGeometry(0.01 + ring * 0.003, 0.05 + ring * 0.025, 3, 8), [0xfff6d8, 0xffd27a, 0xffa860][ring]!, { x: mouth.x + Math.cos(angle) * r, y: mouth.y + Math.sin(angle) * r * 0.8, z: mouth.z, rz: angle - Math.PI / 2 });
        }
      }
    }
    rest.forEach((id, i) => {
      const window = others[i]!;
      const deep = -0.3 - (i % 2) * 0.3;
      const x = s.at(window, deep);
      const away = window > at ? -1 : 1;
      const f = s.friend(id, { x, z: deep, ry: s.facing(x, deep) - away * 0.3, phase: i * 0.2 });
      gesture(f, (['startle', 'cheer', 'startle'] as const)[i % 3]!);
      turn(f, 'spine', 'z', away * 0.14);
      turn(f, 'head', 'z', away * 0.18);
      s.shadow(x, deep, 0.85);
    });
    if (rest.length < 3) {
      prop.stall(s, s.at(5, -1.6), -1.6, 1);
      prop.camel(s, s.at(0, -3), -3, 0.4, 1.8);
    }
  },
};

const faint: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd898, mid: 0xf0a07c, top: 0x8c86bc });
    s.ground(0xbe7450, 0xca8458, 1, -5);
    prop.roofs(s, -9);
    for (const [x, z] of [[-2.5, -9], [1.8, -12], [8, -15]] as const) prop.palm(s, x, z, 2.6);
    s.hill(-10, -35, 30, 5, 0xb06060);
    s.hill(14, -40, 36, 7, 0x9c5a68);
    const [down, ...rest] = friends;
    // His face in the middle of the third window, on a low divan.
    const face = s.at(2, 0.4);
    const middle = face + 0.6;
    s.box(1.8, 0.36, 0.6, 0xa8323a, { x: middle, y: 0.18, z: 0.38 }, 0.14);
    s.box(1.82, 0.05, 0.62, 0xe8b860, { x: middle, y: 0.3, z: 0.38 }, 0.02);
    if (down !== undefined) {
      const f = s.friend(down, { x: face + 0.5, z: 0.4, ry: Math.PI / 2 });
      const root = f.human?.root;
      if (root) {
        root.rotation.x = -Math.PI / 2;
        root.position.set(0, 0.5, 0.66);
        f.holder.updateMatrixWorld(true);
      }
      turn(f, 'head', 'x', 0.75);
      turn(f, 'neck', 'x', 0.35);
      reach(f, 'Right', [-0.34, -0.36, -0.04], [-1, 0, 0]);
      reach(f, 'Left', [0.02, -0.42, 0.14], [1, 0, 0.3]);
      s.box(0.42, 0.14, 0.4, 0x2f7d78, { x: face - 0.1, y: 0.43, z: 0.4 }, 0.07);
      for (let i = 0; i < 3; i++) prop.star(s, face - 0.3 + i * 0.22, 0.86 + (i % 2) * 0.09, 0.5, 0.045);
    }
    const order = [3, 1, 4, 0, 5];
    rest.forEach((id, i) => {
      const x = s.at(order[i]!, -0.35);
      const f = s.friend(id, { x, z: -0.35, ry: s.facing(x, -0.35), phase: i * 0.19 });
      turn(f, 'spine', 'x', 0.1);
      turn(f, 'head', 'x', 0.12);
      turn(f, 'head', 'y', Math.sign(face - x) * 0.3);
      if (i % 3 === 0) {
        reach(f, 'Right', [0.08, -0.25, 0.4]);
        const hand = handAt(f);
        prop.teapot(s, hand.x, hand.y - 0.08, hand.z + 0.06, 0.85);
      } else if (i % 3 === 1) {
        reach(f, 'Right', [0.02, -0.14, 0.38]);
        const hand = handAt(f);
        prop.fan(s, hand.x, hand.y - 0.04, hand.z + 0.06);
      } else gesture(f, 'startle');
    });
    if (rest.length < 2) {
      prop.teapot(s, s.at(1, 0), 0.5, 0, 1.3);
      s.box(0.5, 0.5, 0.4, 0x8a5434, { x: s.at(1, 0), y: 0.25, z: 0 }, 0.1);
      s.box(0.5, 0.5, 0.4, 0x8a5434, { x: s.at(4, -0.3), y: 0.25, z: -0.3 }, 0.1);
      prop.fan(s, s.at(4, -0.3), 0.55, -0.3);
    }
    for (const i of [0, 5]) if (rest.length < 4) prop.plant(s, s.at(i, -0.9), -0.9, 1.1);
  },
};

const carReturn: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd596, mid: 0xc9c4c4, top: 0x7a9ac8 });
    s.ground(0x8d766c, 0x967f74, 0.8, -12);
    prop.lot(s);
    if (!s.model('vehicle.lodgy.real', { x: 0.4, z: -1.8, ry: -Math.PI / 2 + 0.22, size: 4.5 })) prop.plainCar(s, 0.4, -1.8, -Math.PI / 2 + 0.22, 0xe8e4dc);
    s.shadow(0.4, -1.8, 5, 2.4, 0.5);
    const windows = windowsFor(friends);
    // The man from the hire desk: a free window, or behind the friends.
    const free = [4, 0, 5].find((i) => !windows.includes(i));
    const z = free === undefined ? -0.8 : 0;
    const clerkX = s.at(free ?? 2.36, z);
    friends.forEach((id, i) => {
      const x = s.at(windows[i]!, 0.1);
      const f = s.friend(id, { x, z: 0.1, ry: s.facing(x, 0.1), phase: i * 0.21 });
      turn(f, 'spine', 'x', -0.1);
      gesture(f, (['hips', 'idle', 'startle', 'idle', 'wave', 'hips'] as const)[i % 6]!);
      s.shadow(x, 0.1, 0.85);
    });
    const clerk = s.person(plain('#dfe6ee', '#2f3648', '#d9a877', 2), { x: clerkX, z, ry: s.facing(clerkX, z) + (clerkX > 0 ? -0.3 : 0.3) });
    reach(clerk, 'Left', [-0.12, -0.14, 0.34]);
    reach(clerk, 'Right', [0.1, -0.12, 0.36]);
    const hand = handAt(clerk, 'Left');
    prop.clipboard(s, hand.x, hand.y + 0.06, hand.z + 0.06, clerkX > 0 ? -0.4 : 0.4);
    for (const x of [-6.5, -2.5, 3, 7]) prop.palm(s, x, -7, 2.8);
    s.box(20, 0.9, 0.3, 0xd9986a, { y: 0.45, z: -9 }, 0.12);
    s.hill(-18, -50, 44, 8, 0xb87a66);
    s.hill(20, -55, 50, 10, 0xa56a70);
  },
};

const boarding: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffc98a, mid: 0xe8909a, top: 0x6a6aa8 });
    s.ground(0x8a6f74, 0x957a7c, 0, -40);
    prop.plane(s, -0.4, -13);
    s.box(30, 0.02, 0.2, 0xf2c24e, { y: 0.012, z: -2.6 }, 0.008);
    s.hill(-26, -60, 46, 9, 0x8a5a78);
    s.hill(24, -64, 56, 11, 0x7a5078);
    for (const x of [-12, -8, 9, 13]) prop.palm(s, x, -16, 3.6);
    // Luiz rides the trolley, the others around him.
    const others = friends.filter((id) => id !== 'luiz');
    const all: CharacterId[] = [...others];
    all.splice(Math.ceil(others.length / 2), 0, 'luiz');
    const windows = windowsFor(all);
    const at = all.indexOf('luiz');
    const x = s.at(windows[at]!, 0.3);
    const trolley = prop.trolley(s, x, 0.3);
    const luiz = s.seated(s.look('luiz'), x, trolley, 0.3, s.facing(x, 0.3) + 0.15, friends.includes('luiz') ? 'friend-luiz' : undefined);
    gesture(luiz, 'cheer');
    all.forEach((id, i) => {
      if (id === 'luiz') return;
      const deep = -0.25;
      const px = s.at(windows[i]!, deep);
      const pushing = i === at - 1;
      const f = s.friend(id, { x: px, z: deep, ry: s.facing(px, deep) + (pushing ? 0.6 : 0), phase: i * 0.21 });
      if (pushing) {
        reach(f, 'Right', [0.02, -0.3, 0.4]);
        reach(f, 'Left', [-0.02, -0.3, 0.4]);
        turn(f, 'spine', 'x', 0.1);
      } else gesture(f, (['wave', 'idle', 'cheer', 'hips'] as const)[i % 4]!);
    });
    for (const i of [0, 5]) if (!windows.includes(i)) prop.luggage(s, s.at(i, -0.3), -0.3, i);
  },
};

const road: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd996, mid: 0xbcd4d8, top: 0x5f98cc });
    s.ground(0xc0643c, 0xd07a46, 1.4, -5);
    prop.roadStrip(s, -1.9);
    const x = 0.5;
    if (!s.model('vehicle.lodgy.real', { x, z: -2.1, y: 0.03, ry: Math.PI / 2 - 0.3, size: 4.5 })) prop.plainCar(s, x, -2.1, Math.PI / 2 - 0.3, 0xe8e4dc);
    s.shadow(x, -2.1, 5, 2.2, 0.5, 0.05);
    for (let i = 0; i < 12; i++) s.puff(x - 2.4 - i * 0.22, 0.3 + (i % 3) * 0.1, -2.2, 0.5 + i * 0.1, 0xf0b888, 0.5 - i * 0.035);
    standing(s, friends, 0);
    for (const [px, z, t] of [[-6.5, -6, 2.7], [-3.6, -9, 3.2], [5.2, -7, 2.8], [9.5, -12, 3.6]] as const) prop.palm(s, px, z, t);
    prop.atlas(s);
    for (const [px, z] of [[-4.4, -0.2], [4.5, -0.6], [3.4, -3.5], [-2.6, -3.8]] as const) prop.stones(s, px, z);
    prop.sun(s, 14, 4, -80, 8);
  },
};

const villa: WeekSet = {
  h: 1.3,
  cy: 0.95,
  lift: 0.5,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffdca4, mid: 0xf2b0a0, top: 0x6f94cc });
    s.ground(0xd9a076, 0xe0ac80, 0, -30);
    prop.villaHouse(s, -6);
    prop.pool(s, 0, -2.6, 8, 2.6);
    for (const i of [0.5, 4.5]) {
      const x = s.at(i, -1);
      if (!s.model('villa.lounger', { x, z: -1, ry: x < 0 ? 0.7 : -0.7, size: 1.6 })) prop.lounger(s, x, -1, x < 0 ? 0.7 : -0.7);
      prop.parasol(s, x + (x < 0 ? -0.35 : 0.35), -1.5);
    }
    standing(s, friends, 0, ['wave', 'cheer', 'hips', 'idle', 'wave', 'idle']);
    for (const x of [-7.5, -5, 5.4, 8]) prop.palm(s, x, -8, 3);
    for (const x of [-2.7, 0, 2.7]) prop.plant(s, x, -4.6, 0.9);
  },
};

const medina: WeekSet = {
  h: 1.3,
  cy: 0.95,
  lift: 0.45,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffcf8a, mid: 0xf2948a, top: 0x7a70b0 }, 0.9);
    s.ground(0xa8583e, 0xb5654a, 0, -40);
    prop.roofs(s);
    if (!s.model('backdrop.minaret', { x: 1.3, y: -1.7, z: -9, tall: 3.9 })) prop.minaret(s, 1.3, -9);
    // The terrace's parapet behind the friends, with pots.
    s.box(12, 0.5, 0.2, 0xc4684a, { y: 0.25, z: -1.1 }, 0.06);
    s.box(12, 0.09, 0.3, 0xf2d0a0, { y: 0.54, z: -1.1 }, 0.04);
    for (let i = 0; i < 16; i++) prop.arch(s, -4.5 + i * 0.6, -0.99, 0.2, 0.3, 0x8a3c3c);
    for (let i = 0; i < 6; i++) prop.jar(s, s.at(i + 0.5, -0.8), -0.8, 0.34, [0x2f6f8a, 0xd9a13c, 0x2f7d60][i % 3]!);
    standing(s, friends, 0.1);
    if (friends.length === 0) prop.rug(s, 0, 0, 3, 1.2);
    prop.birds(s, -2.6, 1.7, -7);
    prop.birds(s, 4.5, 1.9, -12);
    prop.sun(s, -9, 2.6, -45, 4.5);
  },
};

const palms: WeekSet = {
  ...UPRIGHT,
  build(s, friends) {
    prop.outdoors(s, { horizon: 0xffd48e, mid: 0xf4a480, top: 0x7c86bc });
    s.ground(0xcc8650, 0xbc9a54, 0.9, -6);
    // Trunks in the gaps, crowns over the top of the picture.
    for (const [x, z, t] of [[-4.4, -1.6, 3.4], [-1.4, -3.4, 3], [3.9, -2.2, 3.6], [-7, -7, 4.6], [1.6, -8, 4], [6.6, -9, 5], [-3, -13, 4.5], [10, -14, 5], [-11, -15, 5]] as const) prop.palm(s, x, z, t);
    prop.camel(s, s.at(3.5, -2.4), -2.4, 0, 2.1);
    prop.camel(s, s.at(1, -4.6), -4.6, Math.PI, 1.9);
    standing(s, friends, 0.2);
    for (let i = 0; i < 26; i++) prop.tuft(s, -5 + ((i * 37) % 100) / 10, -0.6 - ((i * 13) % 30) / 10);
    s.hill(-16, -45, 40, 7, 0xb86a58);
    s.hill(20, -50, 46, 9, 0x9c5e6c);
    prop.sun(s, 8, 2.5, -45, 4);
  },
};

const mountains: WeekSet = {
  ...UPRIGHT,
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
  ...UPRIGHT,
  build(s, friends) {
    s.sky({ horizon: 0xffe08a, mid: 0xff8a72, top: 0x8a5aa8 });
    s.fog(0xf4947a, 16, 130);
    s.lights(0xc8707a, 0xd08098, 0x6a3448, 0xffc070, 0.9);
    const who = friends.length > 0 ? friends : CHARACTER_IDS;
    const windows = windowsFor(who);
    who.forEach((id, i) => {
      const look = s.look(id);
      // Backs in the dusk: each friend's own colours, sunk towards purple, so that he is still known.
      const dusk = (hex: string) => `#${new THREE.Color(hex).lerp(new THREE.Color('#5a2448'), 0.36).getHexString()}`;
      const dim: HumanLook = { ...look, skin: dusk(look.skin), top: dusk(look.top), under: dusk(look.under ?? look.top), trim: dusk(look.trim ?? look.top), trousers: dusk(look.trousers), shoes: dusk(look.shoes), hair: { style: look.hair.style, colour: dusk(look.hair.colour) } };
      const z = (i % 2) * -0.12;
      const x = s.at(windows[i]!, z);
      const f = s.person(dim, { x, z, ry: Math.PI + x * 0.05, phase: i * 0.15 }, `friend-${id}`);
      turn(f, 'spine', 'x', -0.08);
      gesture(f, (['idle', 'cheer', 'hips', 'idle', 'wave', 'point'] as const)[i % 6]!);
    });
    s.ground(0x6a2c44, 0x78344a, 0.3, -4);
    for (let i = 0; i < 22; i++) prop.tuft(s, -4.2 + i * 0.4, -1.4 - (i % 3) * 0.3, 0x4a1a30);
    // Low hills, so that the sun stands clear of them.
    s.hill(-10, -20, 22, 1.4, 0x8a3450);
    s.hill(12, -28, 30, 1.6, 0x9c3e58);
    s.hill(-20, -48, 46, 3.4, 0xb85464);
    s.hill(24, -55, 52, 3.8, 0xc4606a);
    for (const x of [-7, 7.6]) prop.palm(s, x, -12, 3.4, 0x4a1a30);
    prop.sun(s, s.at(2.55, -40), 1.85, -40, 11);
    prop.birds(s, -7, 2.2, -14);
  },
};

export const OUTDOOR = { golf, buggy, souk, yell, faint, carReturn, boarding, road, villa, medina, palms, mountains, sunset } satisfies Record<string, WeekSet>;
