import * as THREE from 'three';
import { handAt, type Fig, type SkyColours, type Stage } from './weekKit';

const TAU = Math.PI * 2;

export function outdoors(s: Stage, sky: SkyColours, strength = 1): void {
  s.sky(sky);
  s.fog(sky.horizon, 14, 120);
  s.lights(0xffd29a, 0xffe6c8, 0x94604a, 0xff9a70, strength);
}

export function halo(s: Stage, x: number, y: number, z: number, w: number, colour: number, alpha: number): void {
  s.halo(x, y, z, w, colour, alpha);
}

export function sun(s: Stage, x: number, y: number, z: number, size: number): void {
  s.glow(new THREE.CircleGeometry(size * 0.17, 40), 0xfff0b8, { x, y, z });
  s.halo(x, y, z + 0.5, size, 0xffb050, 0.75);
  s.halo(x, y, z + 0.6, size * 2.6, 0xff7a50, 0.3, size * 1.2);
}

export interface Room {
  wall: number;
  dado: number;
  floor: number;
  // What the windows glow with.
  sky: number;
  night?: boolean;
}

export function room(s: Stage, { wall, dado, floor, sky, night }: Room): void {
  if (!night) s.lights(0xffcf90, 0xffe0c0, 0x6a3a38, 0xff9a60, 0.85);
  s.box(16, 4, 0.2, wall, { y: 2, z: -2.45 });
  s.box(16, 0.55, 0.08, dado, { y: 0.27, z: -2.31 }, 0.03);
  s.box(16, 0.06, 0.12, 0xe8c078, { y: 0.57, z: -2.3 }, 0.03);
  s.box(16, 0.1, 9, floor, { y: -0.05, z: 1.6 }, 0.04);
  for (let i = -9; i <= 9; i++) s.box(0.02, 0.004, 4.4, dado, { x: i * 0.62, y: 0.002, z: -0.1 }, 0.001);
  s.halo(0, 1.5, -2.2, 9, sky, 0.22, 3);
}

// An arched window or doorway on a wall at z.
export function arch(s: Stage, x: number, z: number, w: number, h: number, colour: number): void {
  const r = w / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, h - r);
  shape.absarc(0, h - r, r, 0, Math.PI, false);
  shape.lineTo(-r, 0);
  s.glow(new THREE.ShapeGeometry(shape, 24), colour, { x, z });
  const rim: [number, number, number][] = [[x - r, 0, z + 0.02], [x - r, h - r, z + 0.02]];
  for (let i = 1; i < 12; i++) rim.push([x - r * Math.cos((i / 12) * Math.PI), h - r + r * Math.sin((i / 12) * Math.PI), z + 0.02]);
  rim.push([x + r, h - r, z + 0.02], [x + r, 0, z + 0.02]);
  s.tube(rim, 0.05, 0xf2dcb0, 48);
  s.box(0.035, h - r, 0.03, 0xa8784a, { x, y: (h - r) / 2, z: z + 0.02 }, 0.01);
}

export function awning(s: Stage, x: number, z: number, y: number): void {
  for (let i = 0; i < 6; i++) s.pill(0.09, 0.34, i % 2 ? 0xf4e6c8 : 0xc0503c, { x: x - 0.45 + i * 0.18, y: y - 0.12, z: z + 0.15, rx: 1.15 });
}

export function cup(s: Stage, x: number, y: number, z: number, scale: number): void {
  const k = scale;
  s.lathe([[0.001, 0], [0.035 * k, 0.004], [0.05 * k, 0.09 * k], [0.043 * k, 0.09 * k], [0.03 * k, 0.015], [0.001, 0.015]], 0xfaf3e4, { x, y, z }, 16);
  s.part(new THREE.TorusGeometry(0.025 * k, 0.007 * k, 6, 12), 0xfaf3e4, { x: x + 0.05 * k, y: y + 0.048 * k, z });
  s.part(new THREE.CircleGeometry(0.043 * k, 16), 0x5a2e18, { x, y: y + 0.082 * k, z, rx: -Math.PI / 2 });
}

export function steam(s: Stage, x: number, y: number, z: number, size: number): void {
  for (let i = 0; i < 4; i++) s.puff(x + Math.sin(i * 2.1) * size * 0.3, y + i * size * 0.55, z, size * (0.6 + i * 0.2), 0xfff8ee, 0.4 - i * 0.08);
}

export function teapot(s: Stage, x: number, y: number, z: number, k: number): void {
  const silver = 0xd8d2c4;
  s.lathe([[0.001, 0], [0.06 * k, 0.01 * k], [0.04 * k, 0.04 * k], [0.11 * k, 0.1 * k], [0.09 * k, 0.17 * k], [0.035 * k, 0.21 * k], [0.05 * k, 0.23 * k], [0.02 * k, 0.28 * k], [0.001, 0.29 * k]], silver, { x, y, z });
  s.ball(0.02 * k, 0xe8b860, { x, y: y + 0.3 * k, z }, 8);
  s.tube([[x + 0.08 * k, y + 0.09 * k, z], [x + 0.15 * k, y + 0.13 * k, z], [x + 0.18 * k, y + 0.21 * k, z]], 0.014 * k, silver, 10);
  s.tube([[x - 0.08 * k, y + 0.17 * k, z], [x - 0.17 * k, y + 0.14 * k, z], [x - 0.08 * k, y + 0.07 * k, z]], 0.012 * k, silver, 10);
}

export function jar(s: Stage, x: number, z: number, h: number, colour: number, y = 0): void {
  s.lathe([[0.001, 0], [0.18 * h, 0], [0.34 * h, 0.35 * h], [0.3 * h, 0.62 * h], [0.13 * h, 0.82 * h], [0.19 * h, h], [0.14 * h, h], [0.001, 0.9 * h]], colour, { x, y, z });
  s.part(new THREE.TorusGeometry(0.33 * h, 0.022 * h, 6, 24), 0xf2dcb0, { x, y: y + 0.42 * h, z, rx: Math.PI / 2 });
}

export function lantern(s: Stage, x: number, y: number, z: number, k: number): void {
  const brass = 0x8a5a26;
  s.cyl(0.008, 0.008, 1, brass, { x, y: y + 0.72 * k, z }, 6);
  s.lathe([[0.001, 0.25 * k], [0.04 * k, 0.21 * k], [0.13 * k, 0.12 * k], [0.001, 0.12 * k]], brass, { x, y, z }, 10);
  s.glow(new THREE.SphereGeometry(0.105 * k, 12, 10), 0xffd27a, { x, y, z, sy: 1.25 });
  for (let i = 0; i < 6; i++) s.pill(0.008 * k, 0.24 * k, brass, { x: x + Math.cos((i / 6) * TAU) * 0.108 * k, y, z: z + Math.sin((i / 6) * TAU) * 0.108 * k });
  s.lathe([[0.001, -0.19 * k], [0.05 * k, -0.17 * k], [0.1 * k, -0.11 * k], [0.001, -0.11 * k]], brass, { x, y, z }, 10);
  s.halo(x, y, z + 0.15, 0.9 * k, 0xffa840, 0.6);
}

export function string(s: Stage, from: number, to: number, y: number, z: number, sag: number): void {
  const points: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) points.push([from + ((to - from) * i) / 8, y - (i % 2 ? sag : 0), z]);
  s.tube(points, 0.008, 0x3a2620, 48);
  for (let i = 1; i < 32; i++) {
    const t = (i / 32) * 8;
    const x = from + ((to - from) * i) / 32;
    const down = sag * (Math.floor(t) % 2 ? 1 - (t % 1) : t % 1);
    s.glow(new THREE.SphereGeometry(0.028, 8, 6), 0xffe4a0, { x, y: y - down - 0.04, z });
    s.halo(x, y - down - 0.04, z + 0.05, 0.22, 0xffb050, 0.55);
  }
}

export function candle(s: Stage, x: number, y: number, z: number): void {
  s.cyl(0.025, 0.028, 0.16, 0xfff0d8, { x, y: y + 0.08, z }, 10);
  s.glow(new THREE.SphereGeometry(0.022, 8, 8), 0xffd060, { x, y: y + 0.2, z, sy: 1.8 });
  s.halo(x, y + 0.2, z + 0.05, 0.45, 0xffa040, 0.55);
}

export function plant(s: Stage, x: number, z: number, tall: number): void {
  if (s.model('villa.monstera', { x, z, tall })) return;
  s.lathe([[0.001, 0], [0.14, 0], [0.2, 0.3], [0.001, 0.3]], 0xb65a3a, { x, z });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    s.ball(0.2, i % 2 ? 0x3f7f45 : 0x55964c, { x: x + Math.cos(a) * 0.17, y: 0.4 + (i / 9) * (tall - 0.4), z: z + Math.sin(a) * 0.14, sy: 0.4, rz: Math.cos(a) * 0.6 }, 10);
  }
}

export function chair(s: Stage, x: number, z: number, seat: number, colour: number): void {
  s.box(0.5, 0.08, 0.46, colour, { x, y: seat - 0.04, z }, 0.035);
  s.box(0.5, 0.52, 0.08, colour, { x, y: seat + 0.3, z: z - 0.25 }, 0.04);
  for (const dx of [-0.2, 0.2]) for (const dz of [-0.18, 0.18]) s.cyl(0.025, 0.02, seat - 0.06, 0x5a3420, { x: x + dx, y: (seat - 0.06) / 2, z: z + dz }, 8);
}

export function roundTable(s: Stage, x: number, z: number, r: number, h: number, colour: number): void {
  s.cyl(r, r, 0.04, colour, { x, y: h - 0.02, z }, 32);
  s.cyl(0.035, 0.05, h - 0.04, 0x4a2c20, { x, y: (h - 0.04) / 2, z });
  s.cyl(r * 0.55, r * 0.6, 0.04, 0x4a2c20, { x, y: 0.02, z });
  s.shadow(x, z, r * 3, r * 2);
}

export function longTable(s: Stage, x: number, z: number, w: number, d: number, h: number, cloth: number, runner: number): void {
  s.box(w, 0.2, d, cloth, { x, y: h - 0.1, z }, 0.06);
  s.box(w + 0.02, 0.012, d * 0.38, runner, { x, y: h + 0.002, z }, 0.005);
  s.box(w + 0.02, 0.045, 0.012, runner, { x, y: h - 0.16, z: z + d / 2 }, 0.005);
  for (let i = 0; i < 5; i++) s.cyl(0.05, 0.04, h - 0.2, 0x3a2018, { x: x - w / 2 + 0.3 + (i * (w - 0.6)) / 4, y: (h - 0.2) / 2, z }, 10);
}

export function cake(s: Stage, x: number, y: number, z: number): void {
  s.cyl(0.25, 0.25, 0.02, 0xd8d2c4, { x, y: y + 0.01, z }, 32);
  s.cyl(0.2, 0.21, 0.13, 0xf6dfc0, { x, y: y + 0.085, z }, 28);
  s.cyl(0.13, 0.14, 0.1, 0xfff2e4, { x, y: y + 0.2, z }, 24);
  for (let i = 0; i < 14; i++) s.ball(0.022, i % 2 ? 0xd8485a : 0xffffff, { x: x + Math.cos((i / 14) * TAU) * 0.19, y: y + 0.155, z: z + Math.sin((i / 14) * TAU) * 0.19 }, 8);
  for (let i = 0; i < 5; i++) {
    const [cx, cz] = [x + Math.cos((i / 5) * TAU) * 0.08, z + Math.sin((i / 5) * TAU) * 0.08];
    s.cyl(0.008, 0.008, 0.1, 0x6fb6d0, { x: cx, y: y + 0.3, z: cz }, 6);
    s.glow(new THREE.SphereGeometry(0.016, 8, 6), 0xffd860, { x: cx, y: y + 0.375, z: cz, sy: 1.8 });
  }
  s.halo(x, y + 0.34, z + 0.1, 0.9, 0xffb050, 0.4);
}

export function curtain(s: Stage, x: number, z: number): void {
  for (let i = 0; i < 4; i++) s.pill(0.09, 2.6, i % 2 ? 0x8a2236 : 0x6a1a2e, { x: x - 0.22 + i * 0.15, y: 1.2, z });
  s.pill(0.035, 0.45, 0xe8b860, { x, y: 0.85, z: z + 0.1, rz: Math.PI / 2 });
}

export function chips(s: Stage, x: number, y: number, z: number, count: number, seed: number): void {
  const colour = [0xe8b830, 0xc8323c, 0x2a58a8, 0xf4ecd8, 0x1c1c24][seed % 5]!;
  for (let i = 0; i < count; i++) s.cyl(0.085, 0.085, 0.028, i % 3 === 2 ? 0xf4ecd8 : colour, { x, y: y + 0.016 + i * 0.031, z }, 16);
}

export function cards(s: Stage, x: number, y: number, z: number): void {
  for (let i = 0; i < 2; i++) s.box(0.11, 0.006, 0.16, 0xfdf9ee, { x: x + i * 0.08, y: y + i * 0.006, z, ry: -0.3 + i * 0.5 }, 0.002);
}

export function pendant(s: Stage, x: number, y: number, z: number, colour: number): void {
  s.cyl(0.006, 0.006, 1, 0x2a1c18, { x, y: y + 0.6, z }, 6);
  s.lathe([[0.001, 0.14], [0.06, 0.13], [0.22, 0], [0.2, 0], [0.001, 0.08]], colour, { x, y, z });
  s.glow(new THREE.SphereGeometry(0.06, 10, 8), 0xfff0c0, { x, y: y + 0.01, z });
  s.halo(x, y - 0.05, z + 0.2, 1.1, 0xffb860, 0.55);
  s.halo(x, y - 0.6, z + 0.25, 1.5, 0xffa850, 0.2, 1.2);
}

export function shelves(s: Stage, x: number, z: number): void {
  s.box(1.3, 1.7, 0.1, 0x4a2a22, { x, y: 0.85, z }, 0.04);
  const colours = [0x2f4a7a, 0xb8862f, 0x2f7d60, 0x7a2f55, 0xe8dcc0, 0xa8323a];
  for (let row = 0; row < 4; row++) {
    s.box(1.3, 0.04, 0.24, 0x8a5a36, { x, y: 0.4 + row * 0.38, z: z + 0.1 }, 0.015);
    for (let i = 0; i < 5; i++) s.pill(0.09, 0.08, colours[(i + row * 2) % 6]!, { x: x - 0.5 + i * 0.25, y: 0.52 + row * 0.38, z: z + 0.1, rx: Math.PI / 2 });
  }
}

export function dressForm(s: Stage, x: number, z: number, colour: number): void {
  s.cyl(0.18, 0.2, 0.04, 0x3a2018, { x, y: 0.02, z });
  s.cyl(0.02, 0.02, 0.7, 0x3a2018, { x, y: 0.37, z }, 8);
  s.lathe([[0.001, 0.68], [0.17, 0.72], [0.13, 0.92], [0.2, 1.17], [0.17, 1.3], [0.06, 1.35], [0.05, 1.42], [0.001, 1.43]], colour, { x, z });
  s.ball(0.04, 0xe8b860, { x, y: 1.45, z }, 8);
  s.shadow(x, z, 0.6);
}

export function rolls(s: Stage, x: number, z: number, seed: number): void {
  const colours = [0x2f4a7a, 0xd9a13c, 0x2f7d60, 0xa8325a, 0x6a4a8a];
  for (let i = 0; i < 4; i++) {
    const tilt = (i - 1.5) * 0.09;
    s.pill(0.08, 0.8 + ((i * 3) % 4) * 0.12, colours[(i + seed) % 5]!, { x: x - 0.2 + i * 0.13, y: 0.5 + ((i * 3) % 4) * 0.06, z: z + (i % 2) * 0.1, rz: tilt });
  }
  s.lathe([[0.001, 0], [0.24, 0], [0.3, 0.3], [0.001, 0.3]], 0xa8763e, { x, z: z + 0.05 });
  s.shadow(x, z, 0.8);
}

export function stall(s: Stage, x: number, z: number, i: number): void {
  const cloth = [0xc0503c, 0x2f7d78, 0xd9962c, 0x7a4a8a][i % 4]!;
  s.box(1.7, 0.6, 0.5, 0x7a4a2c, { x, y: 0.3, z }, 0.06);
  for (const dx of [-0.8, 0.8]) s.cyl(0.03, 0.03, 1.55, 0x5a3420, { x: x + dx, y: 0.775, z: z + 0.15 }, 8);
  for (let k = 0; k < 10; k++) s.pill(0.095, 0.55, k % 2 ? 0xf4e6c8 : cloth, { x: x - 0.81 + k * 0.18, y: 1.55, z: z + 0.1, rx: 1.3 });
  for (let k = 0; k < 6; k++) {
    const px = x - 0.65 + k * 0.26;
    if (i % 2 === 0) jar(s, px, z + 0.05, 0.22 + (k % 3) * 0.07, [0xb65a3a, 0x2f6f8a, 0xd9a13c, 0x2f7d60][k % 4]!, 0.6);
    else s.part(new THREE.ConeGeometry(0.12, 0.28, 16), [0xd84a2c, 0xe8a828, 0x8a9a3a, 0xc8642e][k % 4]!, { x: px, y: 0.74, z: z + 0.05 });
  }
}

export function bag(s: Stage, x: number, y: number, z: number, colour: number): void {
  s.box(0.26, 0.21, 0.11, colour, { x, y: y + 0.105, z }, 0.05);
  s.box(0.27, 0.08, 0.12, 0x6a3c22, { x, y: y + 0.19, z }, 0.035);
  s.part(new THREE.TorusGeometry(0.09, 0.012, 6, 20, Math.PI), 0x6a3c22, { x, y: y + 0.22, z });
}

export function flag(s: Stage, x: number, z: number, h: number): void {
  s.cyl(0.035, 0.035, h, 0xf4ecd8, { x, y: h / 2, z }, 8);
  s.box(0.6, 0.38, 0.03, 0xd8432c, { x: x + 0.3, y: h - 0.22, z }, 0.012);
}

export function tree(s: Stage, x: number, z: number, tall: number): void {
  if (s.model('decor.tree.olive', { x, z, tall, ry: x })) return;
  s.cyl(0.06 * tall, 0.1 * tall, tall * 0.5, 0x6a4a32, { x, y: tall * 0.25, z }, 8);
  for (let i = 0; i < 4; i++) s.ball(tall * 0.24, i % 2 ? 0x5a8a42 : 0x6a9a4a, { x: x + (i - 1.5) * tall * 0.17, y: tall * (0.62 + (i % 2) * 0.14), z }, 10);
}

export function palm(s: Stage, x: number, z: number, height: number, colour?: number): void {
  const tall = height * 0.68;
  const key = (['airport.palmTall', 'airport.palmSlim', 'airport.palmPair'] as const)[Math.abs(Math.round(x + z)) % 3]!;
  if (colour === undefined && s.model(key, { x, z, tall, ry: x })) return;
  const lean = Math.sin(x * 3) * 0.08 * tall;
  s.tube([[x, 0, z], [x + lean * 0.3, tall * 0.5, z], [x + lean, tall * 0.85, z]], 0.035 * tall, colour ?? 0x8a5c38, 14);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const [dx, dz] = [Math.cos(a) * tall * 0.3, Math.sin(a) * tall * 0.18];
    const top = tall * 0.85;
    const frond = s.tube([[x + lean, top, z], [x + lean + dx * 0.55, top + tall * 0.1, z + dz * 0.55], [x + lean + dx, top - tall * 0.08, z + dz]], 0.028 * tall, colour ?? (i % 2 ? 0x4a7a3a : 0x5c8c42), 12);
    frond.updateMatrix();
  }
}

export function camel(s: Stage, x: number, z: number, ry: number, size: number): void {
  s.shadow(x, z, size * 1.1, size * 0.5);
  if (s.model('decor.camel', { x, z, ry, size })) return;
  const tan = 0xb87c46;
  const k = size / 2.9;
  s.pill(0.42 * k, 0.9 * k, tan, { x, y: 1.3 * k, z, rz: Math.PI / 2 });
  s.ball(0.33 * k, tan, { x, y: 1.66 * k, z });
  for (const dx of [-0.65, -0.35, 0.35, 0.65]) s.pill(0.08 * k, 0.9 * k, tan, { x: x + dx * k, y: 0.55 * k, z: z + (Math.abs(dx) > 0.5 ? 0.2 : -0.2) * k });
  s.tube([[x + 0.75 * k, 1.35 * k, z], [x + 1.2 * k, 1.5 * k, z], [x + 1.3 * k, 2.1 * k, z]], 0.13 * k, tan, 12);
  s.pill(0.14 * k, 0.24 * k, tan, { x: x + 1.42 * k, y: 2.16 * k, z, rz: Math.PI / 2 });
}

export function stones(s: Stage, x: number, z: number): void {
  for (let i = 0; i < 4; i++) s.ball(0.2 - i * 0.04, i % 2 ? 0xa85a40 : 0xbc6c46, { x: x + i * 0.22 - 0.25, y: 0.05, z: z + Math.sin(i * 3) * 0.15, sy: 0.65, ry: i }, 10);
}

export function tuft(s: Stage, x: number, z: number, colour?: number): void {
  for (let i = 0; i < 5; i++) s.part(new THREE.ConeGeometry(0.02, 0.24 - Math.abs(i - 2) * 0.04, 6), colour ?? (i % 2 ? 0x9a9a48 : 0xb0a454), { x: x + (i - 2) * 0.045, y: 0.09, z, rz: (2 - i) * 0.3 });
}

// Snowy peaks far behind.
export function atlas(s: Stage): void {
  for (const [x, z, w, h, snow] of [[-28, -74, 40, 9, true], [-6, -82, 36, 11, true], [10, -78, 30, 8.5, true], [30, -72, 38, 9.5, true], [-13, -62, 30, 4.5, false], [18, -60, 28, 4, false]] as const) {
    s.hill(x, z, w, h, snow ? 0x8a6a90 : 0xa8686a, snow ? 0xfff0e8 : undefined);
  }
}

export function village(s: Stage, x: number, z: number): void {
  for (let i = 0; i < 6; i++) {
    const [dx, h] = [(i - 2.5) * 0.55, 0.45 + ((i * 5) % 4) * 0.22];
    s.box(0.6, h, 0.6, i % 2 ? 0xd8905c : 0xc87848, { x: x + dx, y: h / 2 + 0.2, z: z + (i % 3) * 0.3 }, 0.1);
    s.box(0.12, 0.18, 0.02, 0x5a3028, { x: x + dx, y: h * 0.7 + 0.1, z: z + (i % 3) * 0.3 + 0.31 }, 0.008);
  }
}

export function birds(s: Stage, x: number, y: number, z: number): void {
  for (let i = 0; i < 5; i++) {
    const [bx, by] = [x + i * 0.62 + (i % 2) * 0.2, y + Math.sin(i * 2.2) * 0.3];
    s.tube([[bx - 0.22, by, z], [bx - 0.1, by + 0.09, z], [bx, by, z], [bx + 0.1, by + 0.09, z], [bx + 0.22, by, z]], 0.018, 0x4a2c44, 12);
  }
}

export function roofs(s: Stage, near = -5): void {
  const walls = [0xd4744e, 0xc0604a, 0xdc9060, 0xb85848];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 16; i++) {
      const x = -18 + i * 2.4 + (row % 2) * 1.1;
      const z = near - row * 5;
      const top = -0.5 + row * 0.22 + ((i * 7 + row) % 5) * 0.16;
      s.box(2.2, 3, 2, walls[(i + row * 3) % 4]!, { x, y: top - 1.5, z }, 0.14);
      s.box(2.3, 0.12, 2.1, 0xeab488, { x, y: top, z }, 0.05);
      for (let k = -1; k <= 1; k++) if ((i + row + k) % 2 === 0) s.glow(new THREE.CapsuleGeometry(0.11, 0.18, 3, 8), row % 2 ? 0x7a3440 : 0xffd080, { x: x + k * 0.6, y: top - 0.38, z: z + 0.98, sz: 0.3 });
      if ((i + row) % 4 === 1) s.part(new THREE.SphereGeometry(0.5, 20, 10, 0, TAU, 0, Math.PI / 2), 0xf4dcc0, { x, y: top, z });
    }
  }
  s.hill(-20, -48, 46, 7, 0x9a5a78);
  s.hill(18, -52, 52, 9, 0x8a5080);
}

export function minaret(s: Stage, x: number, z: number): void {
  s.box(1.3, 7, 1.3, 0xc8784c, { x, y: 1, z }, 0.12);
  s.box(1.6, 0.3, 1.6, 0xeab488, { x, y: 4.6, z }, 0.1);
  s.box(0.8, 1, 0.8, 0xc8784c, { x, y: 5.2, z }, 0.1);
  s.ball(0.42, 0x2f7d60, { x, y: 5.8, z });
  s.ball(0.12, 0xf2c860, { x, y: 6.35, z });
}

export function club(s: Stage, f: Fig): void {
  const hand = handAt(f);
  const to: [number, number, number] = [hand.x - 0.45, hand.y + 0.5, hand.z - 0.15];
  s.tube([[hand.x, hand.y - 0.02, hand.z], [(hand.x + to[0]) / 2, (hand.y + to[1]) / 2, (hand.z + to[2]) / 2], to], 0.014, 0xdadfe4, 8);
  s.pill(0.035, 0.08, 0x2a2e36, { x: to[0], y: to[1], z: to[2], rz: 1 });
}

export function plainCar(s: Stage, x: number, z: number, yaw: number, colour: number, k = 1): void {
  const at = (dx: number, dz: number): [number, number] => [x + (dx * Math.cos(yaw) + dz * Math.sin(yaw)) * k, z + (-dx * Math.sin(yaw) + dz * Math.cos(yaw)) * k];
  s.box(1.9 * k, 0.7 * k, 4.3 * k, colour, { x, y: 0.75 * k, z, ry: yaw }, 0.3);
  s.box(1.8 * k, 0.65 * k, 2.5 * k, 0x5a7a92, { x: at(0, 0.3)[0], y: 1.35 * k, z: at(0, 0.3)[1], ry: yaw }, 0.3);
  for (const dx of [-0.95, 0.95]) for (const dz of [-1.4, 1.4]) s.part(new THREE.TorusGeometry(0.27 * k, 0.13 * k, 10, 20), 0x1c1a20, { x: at(dx, dz)[0], y: 0.4 * k, z: at(dx, dz)[1], ry: yaw + Math.PI / 2 });
}

export function rug(s: Stage, x: number, z: number, w: number, d: number): void {
  s.box(w, 0.02, d, 0xa8323a, { x, y: 0.012, z }, 0.008);
  s.box(w - 0.2, 0.012, d - 0.2, 0xe8b860, { x, y: 0.024, z }, 0.005);
  s.box(w - 0.3, 0.012, d - 0.3, 0x8a2a3c, { x, y: 0.028, z }, 0.005);
  for (let i = 0; i < Math.floor(w / 0.42); i++) s.box(0.14, 0.008, 0.14, i % 2 ? 0xf2dcb0 : 0x2f7d78, { x: x - w / 2 + 0.34 + i * 0.4, y: 0.035, z, ry: Math.PI / 4 }, 0.003);
}

export function star(s: Stage, x: number, y: number, z: number, r: number): void {
  for (let i = 0; i < 4; i++) s.glow(new THREE.CapsuleGeometry(r * 0.14, r * 1.3, 3, 6), 0xfff0a8, { x, y, z, rz: (i * Math.PI) / 4, sy: i % 2 ? 0.6 : 1 });
  s.halo(x, y, z + 0.02, r * 5, 0xffd860, 0.5);
}

// A hand fan of palm leaf.
export function fan(s: Stage, x: number, y: number, z: number): void {
  s.cyl(0.012, 0.012, 0.22, 0x8a5a30, { x, y: y - 0.04, z }, 8);
  s.part(new THREE.CircleGeometry(0.14, 24), 0xe8c070, { x, y: y + 0.14, z });
  for (let i = 0; i < 7; i++) s.pill(0.006, 0.12, 0xa8763e, { x: x + Math.sin((i - 3) * 0.4) * 0.065, y: y + 0.08 + Math.cos((i - 3) * 0.4) * 0.065, z: z + 0.005, rz: -(i - 3) * 0.4 });
}

export function lot(s: Stage): void {
  for (let i = -4; i <= 4; i++) s.box(0.09, 0.012, 2.6, 0xf2e6c8, { x: i * 2.4 - 1.1, y: 0.008, z: -1.2 }, 0.005);
  s.box(24, 0.14, 0.3, 0xe8d0a8, { y: 0.07, z: -3.4 }, 0.06);
}

export function clipboard(s: Stage, x: number, y: number, z: number, ry: number): void {
  s.box(0.27, 0.35, 0.025, 0x9a6a3a, { x, y, z, ry, rx: -0.3 }, 0.012);
  s.box(0.22, 0.29, 0.008, 0xfdf9ee, { x: x + Math.sin(ry) * 0.018, y: y - 0.01, z: z + Math.cos(ry) * 0.018, ry, rx: -0.3 }, 0.003);
  s.box(0.09, 0.035, 0.035, 0xc8ccd4, { x, y: y + 0.165, z: z - 0.04, ry }, 0.012);
}

export function cone(s: Stage, x: number, z: number): void {
  s.lathe([[0.001, 0.55], [0.03, 0.54], [0.14, 0.04], [0.2, 0.03], [0.2, 0], [0.001, 0]], 0xf06a28, { x, z });
  s.cyl(0.07, 0.088, 0.09, 0xfdf9ee, { x, y: 0.29, z });
}

export function phone(s: Stage, x: number, y: number, z: number, ry: number): void {
  s.box(0.23, 0.13, 0.025, 0x1c1a24, { x, y, z, ry }, 0.012);
  s.ball(0.018, 0xff5040, { x: x - 0.06, y: y + 0.03, z: z + 0.02 }, 8);
  s.halo(x, y, z + 0.06, 0.4, 0xbfe0ff, 0.5);
}

export function tripod(s: Stage, x: number, z: number): void {
  for (let i = 0; i < 3; i++) s.tube([[x, 1, z], [x + Math.cos(i * 2.1) * 0.25, 0.01, z + Math.sin(i * 2.1) * 0.25]], 0.014, 0x2a2830, 4);
  phone(s, x, 1.07, z, -0.5);
}

export function ring(s: Stage, x: number, z: number): void {
  s.cyl(0.015, 0.02, 1.2, 0x2a2830, { x, y: 0.6, z }, 8);
  s.glow(new THREE.TorusGeometry(0.19, 0.035, 10, 32), 0xfff2d0, { x, y: 1.38, z });
  s.halo(x, 1.38, z + 0.05, 0.9, 0xffe0a0, 0.45);
}

export function sofa(s: Stage, x: number, z: number, w: number, seat: number, colour: number): void {
  s.box(w, seat - 0.08, 0.66, colour, { x, y: (seat - 0.08) / 2 + 0.08, z }, 0.12);
  s.box(w - 0.3, 0.12, 0.6, colour, { x, y: seat - 0.05, z: z + 0.05 }, 0.055);
  s.box(w, 0.62, 0.22, colour, { x, y: seat + 0.2, z: z - 0.34 }, 0.1);
  for (const side of [-1, 1]) {
    s.box(0.22, 0.34, 0.7, colour, { x: x + side * (w / 2 - 0.05), y: seat + 0.02, z }, 0.1);
    s.box(0.3, 0.3, 0.12, 0x2f7d78, { x: x + side * (w / 2 - 0.32), y: seat + 0.2, z: z - 0.2, rz: side * 0.2 }, 0.06);
  }
  s.shadow(x, z, w * 1.3, 1.1);
}

export function plane(s: Stage, x: number, z: number): void {
  const white = 0xf6ece0;
  s.pill(0.8, 7.5, white, { x, y: 1.75, z, rz: Math.PI / 2 });
  s.pill(0.805, 6.8, 0xc8503c, { x, y: 1.62, z, rz: Math.PI / 2, sz: 0.995, sx: 0.98 });
  s.pill(0.8, 7.3, white, { x, y: 1.82, z: z + 0.01, rz: Math.PI / 2 });
  for (let i = 0; i < 12; i++) s.glow(new THREE.CircleGeometry(0.15, 16), 0xffd98a, { x: x - 2.8 + i * 0.5, y: 1.97, z: z + 0.83 });
  s.ball(0.36, 0x33405a, { x: x + 4.1, y: 2.05, z: z + 0.28, sy: 0.55 });
  const fin = new THREE.Shape();
  fin.moveTo(0, 0);
  fin.quadraticCurveTo(-0.7, 2.1, -1.1, 2.15);
  fin.lineTo(-1.7, 2.15);
  fin.quadraticCurveTo(-1.6, 0.6, -1.5, 0);
  s.part(new THREE.ExtrudeGeometry(fin, { depth: 0.08, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 }), 0xc8503c, { x: x - 2.9, y: 2.3, z });
  const wing = new THREE.Shape();
  wing.moveTo(1.1, 0);
  wing.lineTo(-0.7, 0);
  wing.lineTo(-2.1, -1.05);
  wing.quadraticCurveTo(-1.9, -1.2, -1.5, -1.05);
  wing.lineTo(1.1, 0);
  s.part(new THREE.ExtrudeGeometry(wing, { depth: 0.1, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 }), 0xcfc4c0, { x, y: 1.6, z: z + 0.95 });
  s.pill(0.3, 0.55, 0xa8a0a8, { x: x + 0.25, y: 0.92, z: z + 1.2, rz: Math.PI / 2 });
  s.part(new THREE.TorusGeometry(0.27, 0.06, 8, 24), 0xf0e6dc, { x: x + 0.82, y: 0.92, z: z + 1.2, ry: Math.PI / 2 });
  for (const dx of [-0.8, 2.8]) {
    s.cyl(0.07, 0.07, 1, 0x6a6470, { x: x + dx, y: 0.55, z: z + 0.5 }, 10);
    s.part(new THREE.TorusGeometry(0.2, 0.12, 10, 20), 0x1c1a20, { x: x + dx, y: 0.3, z: z + 0.6 });
  }
}

// A baggage trolley with cases on it; the height of the seat on top.
export function trolley(s: Stage, x: number, z: number): number {
  const steel = 0xc8ccd4;
  s.box(1.5, 0.08, 0.7, steel, { x, y: 0.24, z }, 0.035);
  for (const dx of [-0.6, 0.6]) for (const dz of [-0.3, 0.32]) s.part(new THREE.TorusGeometry(0.08, 0.045, 8, 16), 0x1c1a20, { x: x + dx, y: 0.125, z: z + dz });
  s.tube([[x - 0.72, 0.26, z + 0.28], [x - 0.9, 0.95, z + 0.28], [x - 0.9, 0.95, z - 0.28], [x - 0.72, 0.26, z - 0.28]], 0.028, steel, 30);
  s.box(0.72, 0.24, 0.55, 0x9a5a36, { x: x + 0.02, y: 0.4, z }, 0.09);
  s.box(0.06, 0.25, 0.56, 0xe8b860, { x: x - 0.18, y: 0.4, z }, 0.025);
  s.box(0.06, 0.25, 0.56, 0xe8b860, { x: x + 0.22, y: 0.4, z }, 0.025);
  s.box(0.3, 0.42, 0.4, 0x2f7d78, { x: x + 0.56, y: 0.49, z }, 0.1);
  s.shadow(x, z, 2, 1);
  return 0.52;
}

export function luggage(s: Stage, x: number, z: number, i: number): void {
  s.shadow(x, z, 0.9, 0.6);
  if (s.model(i % 2 ? 'airport.suitcaseStack' : 'airport.suitcaseRolling', { x, z, tall: 0.75, ry: i })) return;
  s.box(0.5, 0.65, 0.3, i % 2 ? 0x2f7d78 : 0xc0503c, { x, y: 0.38, z }, 0.1);
}

export function roadStrip(s: Stage, z: number): void {
  s.box(120, 0.03, 3, 0x5c5260, { y: 0.012, z }, 0.012);
  for (let i = -20; i <= 20; i++) s.box(0.8, 0.008, 0.12, 0xf6e8c0, { x: i * 1.8, y: 0.031, z: z + 0.25 }, 0.003);
  for (const dz of [-1.35, 1.35]) s.box(120, 0.008, 0.08, 0xf6e8c0, { y: 0.031, z: z + dz }, 0.003);
}

export function villaHouse(s: Stage, z: number): void {
  s.box(9, 2.6, 1, 0xe8a882, { y: 1.3, z: z - 0.6 }, 0.3);
  s.box(3, 3.4, 1.1, 0xdc9070, { x: -5.4, y: 1.7, z: z - 0.5 }, 0.35);
  s.box(3, 3.1, 1.1, 0xdc9070, { x: 5.6, y: 1.55, z: z - 0.5 }, 0.35);
  for (let i = -2; i <= 2; i++) arch(s, i * 1.7, z - 0.08, 0.95, 1.7, i % 2 ? 0x4a7a92 : 0xffd596);
  for (const x of [-5.4, 5.6]) arch(s, x, z + 0.07, 0.7, 1.3, 0xffd596);
  for (const side of [-3.6, 3.6]) for (let i = 0; i < 120; i++) s.ball(0.06 - (i % 3) * 0.01, i % 3 ? (i % 2 ? 0xd8407a : 0xe86090) : 0x4a8a48, { x: side + Math.sin(i * 2.7) * 0.2 + Math.sin(i * 0.31) * 0.12, y: 0.2 + (i / 120) * 2.1, z: z + 0.08 + (i % 4) * 0.03 }, 7);
}

export function pool(s: Stage, x: number, z: number, w: number, d: number): void {
  s.box(w + 0.4, 0.06, d + 0.4, 0xf4e2c4, { x, y: 0.015, z }, 0.028);
  s.glow(new THREE.BoxGeometry(w, 0.02, d), 0x3fc0c8, { x, y: 0.048, z });
  for (let i = 0; i < 26; i++) s.glow(new THREE.CapsuleGeometry(0.012, 0.2 + (i % 4) * 0.12, 2, 6), 0xc4f6ee, { x: x - w / 2 + 0.3 + ((i * 37) % 100) * (w - 0.6) * 0.01, y: 0.062, z: z - d / 2 + 0.15 + ((i * 53) % 100) * (d - 0.3) * 0.01, rz: Math.PI / 2 });
}

export function lounger(s: Stage, x: number, z: number, ry: number): void {
  s.box(0.6, 0.12, 1.5, 0xf6ece0, { x, y: 0.32, z, ry }, 0.05);
  s.box(0.6, 0.6, 0.12, 0xf6ece0, { x: x - Math.sin(ry) * 0.75, y: 0.58, z: z - Math.cos(ry) * 0.75, ry, rx: -0.4 }, 0.05);
  for (const side of [-0.5, 0.5]) s.cyl(0.04, 0.04, 0.28, 0x8a5a36, { x: x + Math.sin(ry) * side, y: 0.14, z: z + Math.cos(ry) * side }, 8);
}

export function parasol(s: Stage, x: number, z: number): void {
  s.cyl(0.025, 0.025, 1.75, 0xf4ecd8, { x, y: 0.87, z }, 8);
  s.part(new THREE.ConeGeometry(0.85, 0.3, 24), 0xd8603c, { x, y: 1.75, z });
  s.part(new THREE.TorusGeometry(0.84, 0.025, 6, 24), 0xf6ece0, { x, y: 1.6, z, rx: Math.PI / 2 });
  s.ball(0.05, 0xf6ece0, { x, y: 1.93, z }, 8);
  s.shadow(x, z, 1.7, 1, 0.3, 0.05);
}
