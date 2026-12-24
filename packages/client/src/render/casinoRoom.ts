import { CASINO_CLOTH, CASINO_FLOORS, CASINO_GALLERY, CASINO_HEIGHT, CASINO_ROOM, CASINO_SOLIDS, CASINO_WHEEL, EAST, NORTH, SOUTH, WEST, type RoomSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { CASINO_MODELS as M } from './casinoModels';
import {
  CEDAR, GOLD, LEATHER, MARBLE, PLASTER, STUCCO, TILE, TONE, WOOD, archBand, archFace, archSlab, bar, barShelf, chandelier, column, curtain, divan, painting, planter, pouf, sconce, starLamp, swags, trayTable,
  teaSet, wineGlass, within,
} from './palaisFurniture';
import type { RoomKit } from './palaisKit';
import { SIGNS } from './palaisSheet';

// The Casino Thé à la Menthe: one small rich room, green and red and gold, round its one table.

const JADE = 0x1c6a54;
const DARK = 0x12362e;
const NEON = 0x46ff9a;
const H = CASINO_HEIGHT;

function wallFace(kit: RoomKit, w: number, h: number, x: number): void {
  kit.panel(w, h, { ...PLASTER, metres: 2.2 }, JADE, x, 0, -0.004, { u0: 0, u1: w / 2.2, v0: 0, v1: h / 2.2 });
  kit.panel(w, 1.05, { ...WOOD, metres: 1 }, 0x5a2a1c, x, 0, -0.016, { u0: 0, u1: w, v0: 0, v1: 1.05 });
  const n = Math.max(1, Math.round(w / 1.1));
  for (let i = 0; i < n; i++) {
    const at = x - w / 2 + ((i + 0.5) * w) / n;
    const wide = w / n - 0.16;
    for (const [bw, bh, bx, by] of [[wide, 0.02, at, 0.2], [wide, 0.02, at, 0.9], [0.02, 0.72, at - wide / 2, 0.2], [0.02, 0.72, at + wide / 2, 0.2]] as const) kit.box(bw, bh, 0.03, GOLD, TONE.gold, bx, by, -0.022);
  }
  kit.box(w, 0.14, 0.05, WOOD, TONE.ebony, x, 0, -0.02);
  kit.box(w, 0.06, 0.07, GOLD, TONE.gold, x, 1.05, -0.025);
  kit.panel(w, 0.5, STUCCO, 0xf0d9ac, x, h - 0.7, -0.02, { u0: 0, u1: w / 1.1, v0: 0, v1: 0.46 });
  kit.box(w, 0.05, 0.08, GOLD, TONE.gold, x, h - 0.75, -0.03);
  kit.box(w, 0.2, 0.18, CEDAR, 0xffffff, x, h - 0.2, -0.08);
}

function room(kit: RoomKit): void {
  const r = CASINO_ROOM;
  const [w, d] = [r.x1 - r.x0, r.z1 - r.z0];
  kit.lay(14.2, d, { layer: 'carpet', metres: 3, gloss: 0.05 }, 0xffffff, 1.9, 0, 0);
  // The gallery of the machines, two steps up behind a brass edge.
  for (const f of CASINO_FLOORS) {
    if (f.id === 'room') continue;
    kit.box(f.x1 - f.x0, f.y - 0.004, d, WOOD, TONE.walnut, (f.x0 + f.x1) / 2, 0, 0);
    kit.lay(f.x1 - f.x0, d, { layer: 'carpet', metres: 3, gloss: 0.05 }, 0xffffff, (f.x0 + f.x1) / 2, f.y, 0);
    kit.box(0.05, 0.03, d, GOLD, TONE.gold, f.x1 - 0.02, f.y - 0.026, 0);
    kit.box(0.012, 0.02, d, { layer: 'plain', glow: 2 }, 0xffb458, f.x1 + 0.006, f.y - 0.06, 0);
  }
  kit.with(r.x0, CASINO_GALLERY, 0, EAST, () => {
    wallFace(kit, d, H - CASINO_GALLERY, 0);
    // The house's teapot in neon over its brass one.
    kit.panel(2.3, 1.9, { layer: 'signs', glow: 2.4 }, 0xffffff, 0, 2.22, -0.05, SIGNS.teapot);
    for (const [bw, bh, bx, by] of [[2.5, 0.1, 0, 2.12], [2.5, 0.1, 0, 4.1], [0.1, 2, -1.2, 2.12], [0.1, 2, 1.2, 2.12]] as const) kit.box(bw, bh, 0.12, GOLD, TONE.gold, bx, by, -0.06);
    kit.glow('halo', 3.4, NEON, 0.28, 0, 3.15, -0.3);
    kit.lamp(NEON, 5.5, 1, 0, 3.2, -0.6);
    for (const x of [-3.5, 3.5]) {
      kit.panel(3.4, 0.62, { layer: 'signs', glow: 2.2 }, 0xffffff, x, 2.5, -0.05, SIGNS.jackpot);
      for (const y of [2.46, 3.12]) kit.box(3.5, 0.05, 0.1, GOLD, TONE.gold, x, y, -0.05);
      for (let i = 0; i < 12; i++) kit.glow('point', 0.16, i % 2 ? 0xffd070 : 0xff5a6a, 1.4, x - 1.7 + i * 0.309, i % 2 ? 2.4 : 3.22, -0.12);
      kit.lamp(0xff6a6a, 4.2, 0.8, x, 2.6, -0.8);
    }
  });
  kit.with(r.x1, 0, 0, WEST, () => {
    wallFace(kit, d, H, 0);
    painting(kit, 3, 0.4, 1.7, 0, 2.2, 1.6);
    painting(kit, 0, -3.9, 1.6, 0, 1.5, 1.5);
    painting(kit, 2, 4.4, 1.6, 0, 1.3, 1.6);
    for (const x of [-2.2, 2.5]) sconce(kit, x, 2.4, 0, TONE.warm, 1);
  });
  kit.with(0, 0, r.z0, SOUTH, () => {
    wallFace(kit, w, H, 0);
    painting(kit, 1, 7.8, 1.7, 0, 1.2, 1.6);
    for (const x of [5.2, -0.9]) sconce(kit, x, 2.6, 0, TONE.warm, 0.9);
  });
  kit.with(0, 0, r.z1, NORTH, () => {
    wallFace(kit, w, H, 0);
    // The door to the street between green curtains, under the name.
    archBand(kit, 2, 2.75, 0.24, 0.07, STUCCO, 0xf6dfb4, 0, 0, -0.01);
    archFace(kit, 2, 2.75, { ...CEDAR, metres: 0.7 }, 0xffffff, 0, 0, -0.03);
    kit.box(0.03, 2.6, 0.03, GOLD, TONE.gold, 0, 0, -0.045);
    for (const x of [-0.14, 0.14]) kit.box(0.03, 0.5, 0.04, GOLD, TONE.gold, x, 0.95, -0.05, undefined, 0.012);
    kit.panel(4.4, 0.76, { layer: 'signs', glow: 2.4 }, 0xffffff, 0, 3.12, -0.05, { ...SIGNS.casino, v0: 0.51, v1: 0.74 });
    for (const y of [3.08, 3.88]) kit.box(4.5, 0.05, 0.1, GOLD, TONE.gold, 0, y, -0.05);
    kit.lamp(0x7dffb4, 4.5, 0.9, 0, 3.4, -0.7);
    painting(kit, 1, 4.6, 1.6, 0, 1.4, 1.5);
    painting(kit, 0, -5.4, 1.75, 0, 1.6, 1.4);
    for (const x of [-2.6, 2.6, -7.4]) sconce(kit, x, 2.5, 0, TONE.warm, 0.9);
  });
  for (const side of [-1, 1] as const) curtain(kit, side * 0.7, 0, 6.84, 1.15, 2.95, 1.3, side, 0x0f5a44);
  swags(kit, 0, 3.04, 6.8, 3.9, 0.42, 3, 0x0f5a44);

  // The ceiling: dark coffers round one lit well of coloured glass.
  kit.box(w + 1, 0.12, d + 1, { ...CEDAR, metres: 1.5 }, 0xc09070, 0, H, 0);
  for (let i = -5; i <= 5; i++) kit.box(0.16, 0.2, d, WOOD, TONE.ebony, i * 1.5 + 0.9, H - 0.2, 0);
  for (let i = -4; i <= 4; i++) kit.box(w, 0.16, 0.14, WOOD, TONE.ebony, 0, H - 0.16, i * 1.5 - 0.5);
  const well = new THREE.CircleGeometry(1.42, 24);
  const uv = well.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.4, uv.getY(i) * 2.4);
  kit.add(well.rotateX(Math.PI / 2).translate(0.9, H - 0.3, -0.5), { layer: 'zellige', glow: 0.95 }, 0xffe0a0);
  kit.lathe([[1.4, -0.02], [1.6, -0.06], [1.72, 0], [1.72, 0.3]], GOLD, TONE.gold, 0.9, H - 0.3, -0.5, 24);
  chandelier(kit, 0.9, 2.55, -0.5, H - 0.3, 1.05, 4);
  // Low green lamps over the cloth.
  for (const x of [-0.35, 2.15]) {
    kit.rod([x, 2.05, -0.5], [x, H - 0.25, -0.5], 0.01, GOLD, TONE.gold, 4);
    kit.lathe([[0.3, 0], [0.22, 0.1], [0.06, 0.17], [0.03, 0.22]], { layer: 'plain', gloss: 0.9, glow: 0.5 }, 0x1f9a68, x, 1.87, -0.5, 18);
    kit.lathe([[0.27, 0.012], [0, 0.03]], { layer: 'plain', glow: 2.6 }, 0xffe6b0, x, 1.87, -0.5, 18);
    kit.glow('halo', 1.3, 0xffd9a0, 0.4, x, 1.85, -0.5);
    kit.lamp(0xffdca0, 3.4, 1.5, x, 1.7, -0.5);
  }
  for (const [x, z] of [[-3, -5.2], [-3, 5], [6, 5.2], [7.4, -2.4]] as const) starLamp(kit, x, 3.1, z, H, 0.75, 1.9);
  for (const x of [-7.2]) for (const z of [-4.6, 4.6]) starLamp(kit, x, 3.4, z, H, 0.6, 1.5);
}

// The table: the cloth, a padded rail, turned legs, chips; the bowl of the wheel sunk into its west end.
function table(kit: RoomKit, s: RoomSolid): void {
  within(kit, s, (w, d, h) => {
    const bowl = CASINO_WHEEL.x - s.x;
    kit.box(w - 0.16, 0.2, d - 0.16, WOOD, TONE.walnut, 0, h - 0.24, 0, undefined, 0.02);
    kit.box(w - 0.12, 0.03, d - 0.12, GOLD, TONE.gold, 0, h - 0.25, 0);
    kit.lay(w - 0.1, d - 0.1, { layer: 'cloth', gloss: 0.03 }, 0xffffff, 0, h - 0.018, 0, { u0: 0.05 / w, u1: 1 - 0.05 / w, v0: 0.05 / d, v1: 1 - 0.05 / d });
    for (const [bw, bd, x, z] of [[w, 0.13, 0, -d / 2 + 0.065], [w, 0.13, 0, d / 2 - 0.065], [0.13, d, -w / 2 + 0.065, 0], [0.13, d, w / 2 - 0.065, 0]] as const) kit.box(bw, 0.075, bd, { ...LEATHER, metres: 0.4 }, 0x5e1a18, x, h - 0.06, z, undefined, 0.035);
    for (const x of [-w / 2 + 0.35, w / 2 - 0.35]) for (const z of [-d / 2 + 0.3, d / 2 - 0.3]) kit.lathe([[0.1, 0], [0.11, 0.03], [0.05, 0.08], [0.09, 0.22], [0.05, 0.34], [0.09, h - 0.24]], WOOD, TONE.walnut, x, 0, z, 14);
    kit.box(w - 0.9, 0.05, 0.1, WOOD, TONE.walnut, 0, 0.1, 0, undefined, 0.02);
    // The bowl: a turned rim with a sloping track inside it.
    const R = CASINO_WHEEL.radius;
    kit.lathe([[R + 0.09, -0.12], [R + 0.13, 0.01], [R + 0.09, 0.07], [R + 0.03, 0.075], [R * 0.985, 0.014]], { ...WOOD, metres: 0.6, gloss: 0.9 }, 0x8a4a28, bowl, h, 0, 36);
    kit.lathe([[R + 0.1, 0.066], [R + 0.075, 0.08], [R + 0.05, 0.074]], GOLD, TONE.gold, bowl, h, 0, 36);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.2;
      kit.box(0.045, 0.014, 0.014, GOLD, TONE.gold, bowl + Math.sin(a) * (R - 0.005), h + 0.045, Math.cos(a) * (R - 0.005), new THREE.Euler(0, a + (i % 2) * 1.57, 0));
    }
    kit.shadow(w + 1, d + 1, 0, 0, 0);
  });
  const top = s.floor + s.h - 0.016;
  const chip = (x: number, z: number, n: number, tone: number) => {
    for (let i = 0; i < n; i++) kit.cylinder(0.021, 0.021, 0.0075, { layer: 'plain', gloss: 0.6 }, i % 2 ? tone : new THREE.Color(tone).lerp(new THREE.Color(0xffffff), 0.35).getHex(), x + Math.sin(i * 5) * 0.0015, top + i * 0.0082, z, 12);
  };
  const tones = [0xc8283a, 0x2a5fc8, 0x1f9a5a, 0xe0a83c, 0x7a3fa8, 0xe8e0d0];
  // A few stakes already lie on the cloth, and the last number is marked; a game clears them away.
  const at = (n: number) => CASINO_CLOTH.find((entry) => entry.cell === n)!;
  kit.zone('stakes', null, () => {
    [17, 8, 23, 32, 0, 5].forEach((n, i) => chip(at(n).x + (i % 2 ? 0.03 : -0.02), at(n).z + (i % 3 ? 0.03 : -0.04), 2 + (i % 4), tones[i]!));
    kit.lathe([[0.02, 0], [0.012, 0.03], [0.02, 0.055], [0.008, 0.08], [0, 0.085]], GOLD, 0xf0dcae, at(17).x + 0.03, top, at(17).z - 0.05, 10);
  });
  // The bank's stacks stand by the wheel.
  for (let i = 0; i < 12; i++) chip(s.x - 0.52 + (i % 3) * 0.055, s.z - 0.6 + Math.floor(i / 3) * 0.055, 9 + ((i * 5) % 7), tones[i % 6]!);
  kit.rod([s.x + 0.1, top + 0.02, s.z - 0.6], [s.x + 0.9, top + 0.02, s.z - 0.5], 0.008, WOOD, TONE.walnut);
  kit.box(0.02, 0.03, 0.16, WOOD, TONE.walnut, s.x + 0.9, top, s.z - 0.5);
}

export function buildCasino(kit: RoomKit): void {
  let slots = 0;
  let plants = 0;
  const build: Record<string, (s: RoomSolid) => void> = {
    'casino.wall': (s) => {
      kit.box(s.w, s.floor + s.h, s.d, PLASTER, DARK, s.x, 0, s.z);
      kit.block(s.x - s.w / 2, s.x + s.w / 2, s.floor, s.floor + s.h, s.z - s.d / 2, s.z + s.d / 2);
    },
    'casino.roulette': (s) => table(kit, s),
    'casino.slot': (s) => within(kit, s, (w, d, h) => {
      const old = slots++ % 3 === 1;
      if (old) {
        // The old machines stand on a cabinet.
        kit.box(w, 0.62, d, CEDAR, 0xffffff, 0, 0, 0);
        kit.box(w, 0.04, d, GOLD, TONE.gold, 0, 0.62, 0);
        kit.prop('slot-old', M['slot-old'], 0, 0.66, 0, 0, { size: [w, h - 0.66, d * 0.92], glow: 0.18 });
      } else kit.prop('slot-red', M['slot-red'], 0, 0, 0, 0, { size: [w, h, d], glow: 0.12 });
      kit.glow('halo', 0.9, old ? 0xffd070 : 0xff5a6a, 0.22, 0, h * 0.68, -d / 2 - 0.05);
      kit.lamp(old ? 0xffc060 : 0xff6a5a, 2.6, 0.55, 0, h * 0.7, -d / 2 - 0.4);
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) kit.glow('point', 0.1, 0xffd070, 1.2, x, h - 0.06, -d / 2 + 0.04);
      kit.shadow(w + 0.4, d + 0.5, 0, 0, 0);
    }),
    'casino.stool': (s) => pouf(kit, s, 0x0f5a44),
    'casino.teapot': (s) => within(kit, s, (w, _d, h) => {
      // A brass teapot as tall as a man on its drum, pouring light into a glass.
      kit.cylinder(w / 2, w / 2, 0.6, { ...TILE, metres: 0.55 }, 0xffffff, 0, 0, 0, 24);
      kit.lathe([[w / 2, 0.6], [w / 2, 0.66], [0, 0.66]], GOLD, TONE.gold, 0, 0, 0, 24);
      const y = 0.66;
      const k = h - y;
      kit.lathe([[0.2, 0], [0.24, 0.03], [0.36, 0.18], [0.39, 0.32], [0.34, 0.48], [0.22, 0.58], [0.2, 0.64], [0.24, 0.66], [0.2, 0.76], [0.08, 0.92], [0.03, 0.97], [0.06, 1.02], [0.05, 1.07], [0, 1.1]].map(([r, v]) => [r!, (v! / 1.1) * k] as const), GOLD, 0xc9822c, 0.04, y, 0, 26);
      const spout: [number, number, number][] = [[-0.3, 0.2, 0], [-0.42, 0.34, 0], [-0.44, 0.52, 0], [-0.5, 0.66, 0]];
      for (let i = 0; i < 3; i++) kit.rod([spout[i]![0], y + spout[i]![1], 0], [spout[i + 1]![0], y + spout[i + 1]![1], 0], 0.06 - i * 0.012, GOLD, 0xc9822c, 10);
      const grip: [number, number][] = [[0.3, 0.56], [0.46, 0.6], [0.52, 0.44], [0.46, 0.26], [0.38, 0.18]];
      for (let i = 0; i < 4; i++) kit.rod([grip[i]![0], y + grip[i]![1], 0], [grip[i + 1]![0], y + grip[i + 1]![1], 0], 0.026, GOLD, 0xc9822c, 8);
      kit.glow('halo', 2, NEON, 0.2, 0, y + 0.5, -0.4);
      kit.lamp(TONE.warm, 3.4, 2.2, -0.5, y + 1.1, -0.9);
      kit.shadow(w * 1.6, w * 1.6, 0, 0, 0);
    }),
    'casino.column': (s) => column(kit, { ...s, h: H, floor: s.floor }, 0x2f8a6c, 0),
    'casino.bar': (s) => bar(kit, s, 0x0f5a44),
    'casino.barShelf': (s) => barShelf(kit, s, 0x58e0a0),
    'casino.barStool': (s) => {
      kit.prop('bar-stool', M['bar-stool'], s.x, s.floor, s.z, 0, { size: [s.w, s.h, s.d] });
      kit.shadow(0.62, 0.62, s.x, s.floor, s.z);
    },
    'casino.cage': (s) => within(kit, s, (w, d, h) => {
      // The cashier's window: a panelled counter, brass bars under an arch, the sign over it.
      kit.box(w, 0.85, 0.42, WOOD, TONE.walnut, 0, 0, -d / 2 + 0.21);
      for (const x of [-0.9, 0, 0.9]) kit.panel(0.76, 0.6, { ...LEATHER, metres: 0.5 }, 0x0f5a44, x, 0.14, -d / 2 - 0.006, { u0: 0, u1: 1.3, v0: 0, v1: 1 });
      kit.box(w, 0.06, 0.46, { ...MARBLE, metres: 3 }, 0x9c7a5c, 0, 0.85, -d / 2 + 0.23);
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) kit.box(0.12, h, d, CEDAR, 0xffffff, x, 0, 0);
      kit.box(w, 0.5, d, CEDAR, 0xffffff, 0, h - 0.5, 0);
      kit.box(w + 0.04, 0.06, d + 0.04, GOLD, TONE.gold, 0, h - 0.06, 0);
      archSlab(kit, w - 0.24, h - 1.41, w - 0.5, h - 1.55, 0.08, CEDAR, 0xffffff, 0, 0.91, -d / 2 + 0.12);
      for (let i = -7; i <= 7; i++) if (Math.abs(i) > 1) kit.rod([i * 0.155, 0.91, -d / 2 + 0.2], [i * 0.155, 2.15, -d / 2 + 0.2], 0.011, GOLD, TONE.gold, 5);
      kit.rod([-1.15, 1.75, -d / 2 + 0.2], [1.15, 1.75, -d / 2 + 0.2], 0.013, GOLD, TONE.gold, 5);
      kit.panel(1.5, 0.375, { layer: 'signs', glow: 2.2 }, 0xffffff, 0, h - 0.44, -d / 2 - 0.02, SIGNS.cashier);
      for (let i = 0; i < 9; i++) kit.cylinder(0.024, 0.024, 0.05 + (i % 4) * 0.02, { layer: 'plain', gloss: 0.6 }, [0xc8283a, 0x2a5fc8, 0xe0a83c][i % 3]!, 0.6 + (i % 5) * 0.06, 0.91, -d / 2 + 0.3 + Math.floor(i / 5) * 0.06, 10);
      kit.lamp(TONE.warm, 3, 1.1, 0, 2, 0);
      kit.lamp(TONE.warm, 3, 0.8, 0, 2, -d / 2 - 0.6);
      kit.box(w, 0.02, d, { layer: 'wood' }, TONE.ebony, 0, 0, 0);
      kit.shadow(w + 0.5, d + 0.6, 0, 0, 0);
    }),
    'casino.sofa': (s) => divan(kit, s, LEATHER, 0x7a1424, 0x1c6a54),
    'casino.lowTable': (s) => within(kit, s, (w, d, h) => {
      kit.box(w, 0.05, d, { ...MARBLE, metres: 3 }, 0x9c7a5c, 0, h - 0.05, 0, undefined, 0.015);
      kit.box(w * 0.9, 0.05, d * 0.9, GOLD, TONE.gold, 0, h - 0.1, 0);
      kit.box(w * 0.7, h - 0.1, d * 0.6, CEDAR, 0xffffff, 0, 0, 0);
      teaSet(kit, -w * 0.2, h, 0, 3);
      wineGlass(kit, w * 0.28, h, 0.1, 0x2f8a4a);
      kit.prop('roses', M.roses, w * 0.3, h, -0.12, 0, { scale: 0.45 });
      kit.lamp(TONE.warm, 2.4, 0.4, 0, h + 0.8, 0);
      kit.shadow(w * 1.6, d * 1.7, 0, 0, 0);
    }),
    'casino.trayTable': (s) => trayTable(kit, s),
    'casino.planter': (s) => planter(kit, s, (['strelitzia', 'monstera', 'areca'] as const)[plants++ % 3]!, 0.95),
    'casino.rope': (s) => {
      kit.prop('rope', M.rope, s.x, s.floor, s.z, 0, { size: [0.24, s.h, s.d] });
      for (const z of [-0.68, 0.68]) {
        kit.lathe([[0.15, 0], [0.15, 0.015], [0.03, 0.03]], GOLD, TONE.gold, s.x, s.floor, s.z + z, 16);
        kit.shadow(0.4, 0.4, s.x, s.floor, s.z + z);
      }
    },
  };
  kit.zone('casino', null, () => {
    room(kit);
    for (const s of CASINO_SOLIDS) {
      const make = build[s.key];
      if (!make) throw new Error(`nothing is drawn for ${s.key}`);
      make(s);
    }
    // Lanterns along the bar and an ice bucket on it.
    kit.prop('ice-bucket', M['ice-bucket'], 6.2, 0.92, -4.95, 1);
    for (const x of [3.4, 5.8]) {
      kit.prop('fanous', M.fanous, x, 2.05, -4.9, x, { scale: 0.62, glow: 0.55 });
      kit.rod([x, 2.4, -4.9], [x, H, -4.9], 0.008, GOLD, TONE.gold, 4);
      kit.glow('halo', 1, TONE.warm, 0.4, x, 2.25, -4.9);
      kit.lamp(TONE.warm, 3.4, 0.8, x, 2.1, -4.9);
    }
  });
}

export const casinoAmbient = (): readonly [number, number, number] => [0.21, 0.17, 0.12];
