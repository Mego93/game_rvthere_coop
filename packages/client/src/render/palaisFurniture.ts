import type { RoomSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { PALAIS_MODELS } from './palaisModels';
import type { Finish, RoomKit } from './palaisKit';

// The furniture both rooms share. Each piece is built round the middle of its box, on the floor, its front to -z.

export const GOLD: Finish = { layer: 'plain', gloss: 0.85, metal: 0.9 };
export const WOOD: Finish = { layer: 'wood', metres: 0.9, gloss: 0.65 };
export const CEDAR: Finish = { layer: 'cedar', metres: 1, gloss: 0.4 };
export const VELVET: Finish = { layer: 'velvet', metres: 0.8, gloss: 0.05 };
export const LEATHER: Finish = { layer: 'leather', metres: 0.7, gloss: 0.5 };
export const MARBLE: Finish = { layer: 'marble', metres: 1.6, gloss: 0.8 };
export const TILE: Finish = { layer: 'zellige', metres: 0.9, gloss: 0.8 };
export const STUCCO: Finish = { layer: 'stucco', metres: 1.1, gloss: 0.15 };
export const PLASTER: Finish = { layer: 'plaster', metres: 2.4, gloss: 0.3 };
export const PLAIN: Finish = { layer: 'plain', metres: 0.5, gloss: 0.3 };
export const CHINA: Finish = { layer: 'plain', metres: 0.5, gloss: 0.9 };

export const TONE = { gold: 0xe0a83c, walnut: 0x6b3d24, ebony: 0x3c2116, red: 0x9c1020, wine: 0x5e0d1c, ivory: 0xf4ead6, linen: 0xf6f0e4, ochre: 0xd08a3c, jade: 0x1f8a68, candle: 0xffa84a, warm: 0xffb765 } as const;

// Runs `build` in the box's own frame; `w` is its width as seen from its front.
export function within(kit: RoomKit, s: RoomSolid, build: (w: number, d: number, h: number) => void): void {
  const aside = Math.abs(Math.sin(s.yaw)) > 0.7;
  kit.with(s.x, s.floor, s.z, s.yaw, () => build(aside ? s.d : s.w, aside ? s.w : s.d, s.h));
}

// The outline of a Moorish arch from its left foot to its right one: straight sides, then more than half a circle.
export function archLine(w: number, h: number, steps = 14): [number, number][] {
  // An arch lower than its width asks for is pressed flat.
  const r = w * 0.545;
  const flat = Math.min(1, h / (w * 1.12));
  const middle = h / flat - r;
  const from = Math.PI + Math.asin(Math.min(1, Math.sqrt(1 - (w / 2 / r) ** 2)));
  const out: [number, number][] = [[-w / 2, 0]];
  for (let i = 0; i <= steps; i++) {
    const a = from - ((from * 2 - Math.PI) * i) / steps;
    // A slight point at the top.
    const lift = Math.max(0, Math.sin(a)) ** 10 * r * 0.05;
    out.push([Math.cos(a) * r, (middle + Math.sin(a) * r + lift) * flat]);
  }
  out.push([w / 2, 0]);
  return out;
}

function planarUv(geometry: THREE.BufferGeometry, metres: number): THREE.BufferGeometry {
  const at = geometry.getAttribute('position');
  const facing = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const [nx, ny] = [Math.abs(facing.getX(i)), Math.abs(facing.getY(i))];
    if (nx > 0.7) uv.setXY(i, at.getZ(i) / metres, at.getY(i) / metres);
    else if (ny > 0.7) uv.setXY(i, at.getX(i) / metres, at.getZ(i) / metres);
    else uv.setXY(i, at.getX(i) / metres, at.getY(i) / metres);
  }
  return geometry;
}

// A slab `width` by `height` and `depth` thick (its front at z - depth), open through the arch.
export function archSlab(kit: RoomKit, width: number, height: number, w: number, h: number, depth: number, finish: Finish, colour: number, x: number, y: number, z: number): void {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  for (const [px, py] of archLine(w, h, kit.lite ? 10 : 18)) shape.lineTo(px, py);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.closePath();
  kit.add(planarUv(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth), finish.metres ?? 1), finish, colour, x, y, z);
}

// The face of an arch alone, for doors, windows and niches.
export function archFace(kit: RoomKit, w: number, h: number, finish: Finish, colour: number, x: number, y: number, z: number): void {
  const shape = new THREE.Shape(archLine(w, h, kit.lite ? 10 : 18).map(([px, py]) => new THREE.Vector2(px, py)));
  kit.add(planarUv(new THREE.ShapeGeometry(shape).rotateY(Math.PI), finish.metres ?? 1), finish, colour, x, y, z);
}

// A raised band that follows the arch.
export function archBand(kit: RoomKit, w: number, h: number, wide: number, thick: number, finish: Finish, colour: number, x: number, y: number, z: number): void {
  const shape = new THREE.Shape();
  const outer = archLine(w + wide * 2, h + wide, kit.lite ? 10 : 18);
  shape.moveTo(...outer[0]!);
  for (const p of outer) shape.lineTo(...p);
  for (const p of [...archLine(w, h, kit.lite ? 10 : 18)].reverse()) shape.lineTo(...p);
  shape.closePath();
  kit.add(planarUv(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick), finish.metres ?? 1), finish, colour, x, y, z);
}

export function candle(kit: RoomKit, x: number, y: number, z: number, h = 0.12, r = 0.016): void {
  kit.cylinder(r, r, h, { layer: 'plain', gloss: 0.4, glow: 0.35 }, 0xffe2b0, x, y, z, 7);
  kit.glow('flame', 0.13, TONE.candle, 1.5, x, y + h, z);
}

const cup = (h: number, r: number) => new THREE.LatheGeometry([[r * 0.7, 0], [r * 0.72, h * 0.3], [r * 0.6, h * 0.55], [r, h]].map(([a, b]) => new THREE.Vector2(a, b)), 8);

export function teaSet(kit: RoomKit, x: number, y: number, z: number, glasses: number): void {
  kit.lathe([[0, 0], [0.06, 0], [0.085, 0.05], [0.08, 0.1], [0.05, 0.13], [0.045, 0.145], [0.03, 0.18], [0.008, 0.2], [0.014, 0.215], [0, 0.23]], GOLD, 0xf0dcae, x, y, z, 14);
  kit.rod([x + 0.07, y + 0.07, z], [x + 0.14, y + 0.16, z], 0.011, GOLD, 0xf0dcae);
  for (const [a, b] of [[0.02, 0.05], [0.05, 0.13]] as const) kit.rod([x - 0.075, y + b, z], [x - 0.12, y + a + 0.06, z], 0.008, GOLD, 0xf0dcae);
  for (let i = 0; i < glasses; i++) {
    const a = 0.7 + (i * Math.PI * 1.5) / Math.max(1, glasses - 1);
    const [gx, gz] = [x + Math.cos(a) * 0.19, z + Math.sin(a) * 0.19];
    kit.glass(cup(0.075, 0.026), 0xd8ffe8, gx, y, gz);
    kit.cylinder(0.021, 0.017, 0.045, { layer: 'plain', gloss: 0.9, glow: 0.12 }, 0x4f8a3c, gx, y + 0.005, gz, 8);
  }
}

export function wineGlass(kit: RoomKit, x: number, y: number, z: number, drink = 0x7a0f22): void {
  kit.glass(new THREE.LatheGeometry([[0.026, 0], [0.004, 0.006], [0.004, 0.06], [0.026, 0.085], [0.031, 0.115], [0.024, 0.15]].map(([a, b]) => new THREE.Vector2(a, b)), kit.lite ? 7 : 10), 0xe8f2ff, x, y, z);
  kit.cylinder(0.026, 0.012, 0.035, { layer: 'plain', gloss: 0.9 }, drink, x, y + 0.068, z, 8);
}

export function plate(kit: RoomKit, x: number, y: number, z: number): void {
  kit.lathe([[0, 0.004], [0.075, 0.004], [0.115, 0.016], [0.118, 0.013], [0.08, 0]], CHINA, TONE.ivory, x, y, z, 18);
  kit.lathe([[0.108, 0.0145], [0.12, 0.018]], GOLD, TONE.gold, x, y, z, 18);
  // A folded napkin.
  kit.lathe([[0.034, 0.005], [0.012, 0.05], [0.03, 0.1], [0.022, 0.1]], VELVET, TONE.red, x, y, z, 7);
}

export function planter(kit: RoomKit, s: RoomSolid, plant: 'monstera' | 'strelitzia' | 'areca' | 'alocasia', size = 1): void {
  within(kit, s, (w, d, h) => {
    kit.box(w * 0.94, h - 0.1, d * 0.94, TILE, 0xffffff, 0, 0.04, 0);
    kit.box(w, 0.05, d, WOOD, TONE.ebony, 0, 0, 0);
    kit.box(w, 0.07, d, GOLD, TONE.gold, 0, h - 0.08, 0, undefined, 0.02);
    kit.box(w * 0.86, 0.02, d * 0.86, { layer: 'plaster', metres: 0.4, gloss: 0 }, 0x2a1a10, 0, h - 0.025, 0);
    kit.softly(() => kit.prop(plant, PALAIS_MODELS[plant], 0, h - 0.1, 0, s.x * 3 + s.z, { scale: size }));
    kit.shadow(w * 1.7, d * 1.7, 0, 0, 0);
  });
}

export function column(kit: RoomKit, s: RoomSolid, colour: number, from: number): void {
  within(kit, s, (w, _d, h) => {
    const r = w / 2;
    kit.box(w, 0.28, w, MARBLE, 0xb89a78, 0, from, 0, undefined, 0.02);
    kit.lathe([[r * 0.98, 0], [r * 0.98, 0.06], [r * 0.82, 0.12], [r * 0.9, 0.18], [r * 0.78, 0.24]], GOLD, TONE.gold, 0, from + 0.28, 0, 18);
    kit.cylinder(r * 0.78, r * 0.8, 1.05, TILE, 0xffffff, 0, from + 0.5, 0, 14);
    kit.lathe([[r * 0.8, 0], [r * 0.9, 0.03], [r * 0.8, 0.07]], GOLD, TONE.gold, 0, from + 1.54, 0, 18);
    kit.cylinder(r * 0.68, r * 0.74, 1.35, { layer: 'marble', metres: 9, gloss: 0.9 }, colour, 0, from + 1.6, 0, 18);
    kit.lathe([[r * 0.68, 0], [r * 0.8, 0.05], [r * 0.72, 0.1], [r * 0.85, 0.3], [r * 1.15, 0.5]], STUCCO, 0xf0dcb4, 0, from + 2.94, 0, 16);
    kit.box(w * 1.3, 0.14, w * 1.3, CEDAR, 0xffffff, 0, from + 3.42, 0);
    kit.box(w * 1.12, h - from - 3.56, w * 1.12, STUCCO, 0xe8c48a, 0, from + 3.56, 0);
    kit.shadow(w * 2, w * 2, 0, from, 0);
  });
}

export function bar(kit: RoomKit, s: RoomSolid, front: number): void {
  within(kit, s, (w, d, h) => {
    kit.box(w - 0.06, h - 0.1, d - 0.1, WOOD, TONE.ebony, 0, 0, 0.02);
    const panels = Math.max(3, Math.round(w / 0.8));
    const step = (w - 0.1) / panels;
    for (let i = 0; i < panels; i++) {
      const x = -w / 2 + 0.05 + step * (i + 0.5);
      kit.panel(step - 0.12, h - 0.32, { ...LEATHER, metres: 0.5 }, front, x, 0.16, -d / 2 + 0.028, { u0: 0, u1: 1.4, v0: 0, v1: 1.2 });
      for (const [bx, by, bw, bh] of [[x, 0.13, step - 0.08, 0.035], [x, h - 0.19, step - 0.08, 0.035], [x - step / 2 + 0.03, 0.13, 0.035, h - 0.29], [x + step / 2 - 0.03, 0.13, 0.035, h - 0.29]] as const) kit.box(bw, bh, 0.03, GOLD, TONE.gold, bx, by, -d / 2 + 0.022);
    }
    kit.box(w, 0.07, d, { ...MARBLE, metres: 3 }, 0x9c7a5c, 0, h - 0.07, 0, undefined, 0.02);
    kit.box(w, 0.025, d + 0.02, GOLD, TONE.gold, 0, h - 0.095, 0);
    kit.rod([-w / 2 + 0.05, 0.12, -d / 2 - 0.06], [w / 2 - 0.05, 0.12, -d / 2 - 0.06], 0.02, GOLD, TONE.gold);
    // A line of light under the top.
    kit.box(w - 0.1, 0.015, 0.02, { layer: 'plain', glow: 2 }, TONE.warm, 0, h - 0.115, -d / 2 + 0.01);
    kit.shadow(w + 0.6, d + 0.7, 0, 0, 0);
    for (let i = 0; i < Math.round(w); i++) {
      const x = -w / 2 + 0.5 + i * ((w - 0.8) / Math.max(1, Math.round(w) - 1));
      wineGlass(kit, x, h, 0.1 + (i % 2) * 0.08, i % 2 ? 0xe0a040 : 0x7a0f22);
      if (i % 2) wineGlass(kit, x + 0.11, h, 0.02, 0x2f8a4a);
    }
    for (let x = -w / 2 + 0.9; x < w / 2; x += 1.7) {
      kit.lamp(TONE.warm, 3.2, 0.5, x, 0.7, -d / 2 - 0.35);
      kit.lathe([[0.05, 0], [0.05, 0.015], [0.012, 0.03], [0.012, 0.16]], GOLD, TONE.gold, x, h, 0.16, 10);
      kit.lathe([[0.075, 0], [0.045, 0.1]], { layer: 'plain', glow: 1.7 }, 0xffc27a, x, h + 0.15, 0.16, 12);
      kit.glow('halo', 0.75, TONE.warm, 0.3, x, h + 0.2, 0.16);
      kit.lamp(TONE.warm, 3, 0.45, x, h + 0.3, 0.1);
    }
  });
}

// Shelves of bottles before a lit back, under a carved crown.
export function barShelf(kit: RoomKit, s: RoomSolid, back: number): void {
  within(kit, s, (w, d, h) => {
    kit.box(w, 0.85, d, CEDAR, 0xffffff, 0, 0, 0);
    kit.box(w + 0.02, 0.05, d + 0.04, { ...MARBLE, metres: 3 }, 0x9c7a5c, 0, 0.85, 0);
    kit.box(w, h - 0.85, 0.06, { layer: 'plain', gloss: 0.9, glow: 0.35 }, back, 0, 0.85, d / 2 - 0.04);
    const bays = Math.max(2, Math.round(w / 1.2));
    const step = w / bays;
    for (let i = 0; i <= bays; i++) kit.box(0.09, h - 0.9, d * 0.8, WOOD, TONE.walnut, Math.max(-w / 2 + 0.045, Math.min(w / 2 - 0.045, -w / 2 + i * step)), 0.9, d * 0.1);
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * step;
      archSlab(kit, step - 0.08, 0.62, step - 0.2, 0.52, 0.06, CEDAR, 0xffffff, x, h - 0.78, -d * 0.24);
      for (const y of [1.25, 1.62]) {
        kit.box(step - 0.08, 0.025, d * 0.66, WOOD, TONE.walnut, x, y, d * 0.12);
        kit.box(step - 0.08, 0.012, 0.012, { layer: 'plain', glow: 1.6 }, TONE.warm, x, y - 0.012, -d * 0.2);
      }
      [0.9, 1.275, 1.645].forEach((y, row) => {
        for (let k = 0; k < 3; k++) {
          if ((i + k + row) % 4 === 3) {
            for (let g = 0; g < 3; g++) kit.glass(cup(0.1, 0.034), 0xdaf4ff, x + (k - 1) * step * 0.29 + (g - 1) * 0.085, y, d * 0.1);
          } else kit.prop('bottles', PALAIS_MODELS.bottles, x + (k - 1) * step * 0.29, y, d * 0.1, i * 2.1 + k * 1.3 + row, { scale: 0.72 + ((i + k * 2 + row) % 3) * 0.06 });
        }
      });
      kit.lamp(back, 2.6, 0.5, x, 1.5, -d * 0.9);
    }
    kit.box(w, 0.14, d, STUCCO, 0xe8c48a, 0, h - 0.14, 0);
    kit.box(w, 0.03, d + 0.03, GOLD, TONE.gold, 0, h - 0.17, 0);
  });
}

// A low sofa along a wall: a seat, a rolled back and cushions.
export function divan(kit: RoomKit, s: RoomSolid, cloth: Finish, colour: number, cushion: number): void {
  within(kit, s, (w, d, h) => {
    const seat = 0.36;
    kit.box(w, 0.12, d, WOOD, TONE.ebony, 0, 0, 0);
    kit.box(w, 0.03, d + 0.01, GOLD, TONE.gold, 0, 0.1, 0);
    const n = Math.max(1, Math.round(w / 0.85));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      kit.box(w / n - 0.015, seat - 0.12, d - 0.16, { ...cloth, metres: 0.75 }, colour, x, 0.13, -0.06, undefined, 0.05);
      kit.box(w / n - 0.015, h - seat + 0.02, 0.18, { ...cloth, metres: 0.75 }, colour, x, seat - 0.03, d / 2 - 0.1, new THREE.Euler(-0.08, 0, 0), 0.06);
      kit.box(0.34, 0.3, 0.11, { ...VELVET, metres: 0.5 }, i % 2 ? cushion : TONE.gold, x + (i % 2 ? 0.12 : -0.12), seat - 0.01, d / 2 - 0.26, new THREE.Euler(-0.3, 0.15 * (i % 2 ? 1 : -1), 0), 0.05);
    }
    for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) kit.box(0.14, h - 0.24, d - 0.04, { ...cloth, metres: 0.75 }, colour, x, 0.13, 0, undefined, 0.06);
    kit.shadow(w + 0.6, d + 0.6, 0, 0, 0);
  });
}

export function trayTable(kit: RoomKit, s: RoomSolid): void {
  within(kit, s, (w, _d, h) => {
    const r = w / 2;
    kit.cylinder(r * 0.8, r * 0.88, h - 0.05, CEDAR, 0xffffff, 0, 0, 0, 8);
    kit.lathe([[0, 0], [r * 0.95, 0], [r, 0.03], [r * 0.97, 0.03], [r * 0.93, 0.012], [0, 0.012]], GOLD, TONE.gold, 0, h - 0.05, 0, 24);
    teaSet(kit, 0, h - 0.038, 0, 4);
    kit.shadow(w * 1.6, w * 1.6, 0, 0, 0);
  });
}

export function pouf(kit: RoomKit, s: RoomSolid, colour: number): void {
  within(kit, s, (w, _d, h) => {
    const r = w / 2;
    kit.lathe([[r * 0.84, 0], [r, h * 0.25], [r, h * 0.72], [r * 0.8, h * 0.96], [0, h]], { ...LEATHER, metres: 0.42 }, colour, 0, 0, 0, 16);
    kit.lathe([[r * 1.005, h * 0.44], [r * 1.02, h * 0.5], [r * 1.005, h * 0.56]], GOLD, TONE.gold, 0, 0, 0, 16);
    kit.shadow(w * 1.8, w * 1.8, 0, 0, 0);
  });
}

// A round table under a cloth, laid for two along x.
export function guestTable(kit: RoomKit, s: RoomSolid, cloth: number): void {
  within(kit, s, (w, _d, h) => {
    const r = w / 2;
    const folds = 14;
    const n = kit.lite ? 28 : 56;
    const skirt = new THREE.CylinderGeometry(r * 0.94, r * 1.02, h - 0.03, n, 3, true);
    const at = skirt.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) {
      const a = Math.atan2(at.getZ(i), at.getX(i));
      const down = 0.5 - at.getY(i) / (h - 0.03);
      const k = 1 + Math.sin(a * folds) * 0.07 * down;
      at.setXYZ(i, at.getX(i) * k, at.getY(i), at.getZ(i) * k);
    }
    skirt.computeVertexNormals();
    kit.add(skirt, { ...VELVET, metres: 1 }, cloth, 0, (h - 0.03) / 2 + 0.01, 0);
    kit.lathe([[0, h], [r * 0.9, h], [r * 0.945, h - 0.02]], { ...VELVET, metres: 1 }, cloth, 0, 0, 0, 24);
    kit.lathe([[r * 0.95, h - 0.035], [r * 0.965, h - 0.022], [r * 0.945, h - 0.012]], GOLD, TONE.gold, 0, 0, 0, 24);
    for (const x of [-0.2, 0.2]) {
      plate(kit, x, h, 0);
      wineGlass(kit, x * 0.7, h, 0.2);
    }
    kit.lathe([[0.045, 0], [0.04, 0.02], [0.012, 0.035], [0.012, 0.06], [0.03, 0.07]], GOLD, TONE.gold, 0, h, -0.08, 10);
    candle(kit, 0, h + 0.07, -0.08);
    kit.glow('halo', 0.6, TONE.candle, 0.22, 0, h + 0.24, -0.08);
    kit.lamp(TONE.candle, 2.4, 0.42, 0, h + 0.35, 0);
    kit.shadow(w * 1.9, w * 1.9, 0, 0, 0);
  });
}

// A picture of ours in a gilt frame on a wall behind it.
export function painting(kit: RoomKit, which: 0 | 1 | 2 | 3, x: number, y: number, z: number, w: number, h: number): void {
  const [u, v] = [(which % 2) * 0.5, which < 2 ? 0.5 : 0];
  kit.panel(w * 0.84, h * 0.88, { layer: 'art', gloss: 0.35 }, 0xffffff, x, y + h * 0.06, z - 0.05, { u0: u + 0.004, u1: u + 0.496, v0: v + 0.004, v1: v + 0.496 });
  kit.prop('frame', PALAIS_MODELS.frame, x, y, z - 0.03, 0, { size: [w, h, 0.06] });
  kit.lamp(0xffd9a0, 1.8, 0.35, x, y + h * 0.7, z - 0.6);
}

// A lamp on a wall behind it.
export function sconce(kit: RoomKit, x: number, y: number, z: number, colour: number = TONE.warm, strength = 0.8): void {
  kit.prop('wall-lamp', PALAIS_MODELS['wall-lamp'], x, y - 0.27, z - 0.17, 0, {});
  kit.glow('halo', 1.1, colour, 0.5, x, y + 0.03, z - 0.24);
  kit.lamp(colour, 4.5, strength, x, y + 0.05, z - 0.4);
}

// A pierced lamp on a chain from `top`.
export function starLamp(kit: RoomKit, x: number, y: number, z: number, top: number, scale = 1, strength = 1): void {
  kit.prop('star-lamp', PALAIS_MODELS['star-lamp'], x, y, z, x, { scale, glow: 0.3 });
  kit.rod([x, y + 0.7 * scale, z], [x, top, z], 0.012, GOLD, TONE.gold, 4);
  kit.glow('halo', 2 * scale, TONE.warm, 0.38, x, y + 0.3 * scale, z);
  kit.lamp(TONE.warm, 7, strength, x, y + 0.1, z);
}

export function fanous(kit: RoomKit, x: number, y: number, z: number, scale: number, colour: number, top?: number): void {
  kit.prop('fanous', PALAIS_MODELS.fanous, x, y, z, x + z, { scale, glow: 0.55 });
  if (top !== undefined) kit.rod([x, y + 0.58 * scale, z], [x, top, z], 0.008, GOLD, TONE.gold, 4);
  kit.glow('halo', 1.5 * scale, colour, 0.45, x, y + 0.3 * scale, z);
}

export function chandelier(kit: RoomKit, x: number, y: number, z: number, top: number, scale: number, strength: number): void {
  kit.prop('chandelier', PALAIS_MODELS.chandelier, x, y, z, 0, { scale, glow: 0.12 });
  kit.rod([x, y + 1.68 * scale, z], [x, top, z], 0.014, GOLD, TONE.gold, 5);
  for (const [n, r, h, turn] of [[4, 0.49, 0.57, 0], [4, 0.29, 0.92, Math.PI / 4]] as const) for (let i = 0; i < n; i++) {
    const a = (i * Math.PI) / 2 + (r < 0.4 ? 0 : turn);
    kit.glow('flame', 0.14, TONE.candle, 1.6, x + Math.sin(a) * r * scale, y + h * scale, z + Math.cos(a) * r * scale);
  }
  kit.glow('halo', 3 * scale, TONE.warm, 0.35, x, y + 0.8 * scale, z);
  kit.lamp(TONE.warm, 11, strength, x, y + 0.2, z);
}

// One half of a tied curtain: it hangs from (0, top) out to `w` along +x and is gathered `tie` metres up, at its far side.
export function curtain(kit: RoomKit, x: number, y: number, z: number, w: number, top: number, tie: number, side: 1 | -1, colour: number): void {
  const [across, down] = kit.lite ? [22, 10] : [64, 22];
  const folds = 7;
  const at: number[] = [];
  const uv: number[] = [];
  const tone: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= down; j++) {
    const t = j / down;
    const h = top * (1 - t);
    // How far it is pulled to the side at this height.
    const pull = h > tie ? ((top - h) / (top - tie)) ** 2.2 : 1 - 0.42 * (1 - h / tie) ** 0.8;
    const wide = w * (1 - 0.8 * pull);
    const start = w - wide - (h > tie ? Math.sin(((top - h) / (top - tie)) * Math.PI) * w * 0.05 : 0);
    for (let i = 0; i <= across; i++) {
      const s = i / across;
      const deep = 0.075 * (1 - 0.35 * pull);
      const fold = Math.sin(s * folds * Math.PI * 2 + 0.6 * Math.sin(s * 9)) * deep;
      at.push(side * (start + s * wide), h, fold);
      uv.push((s * w) / 0.8, h / 0.8);
      tone.push(0.62 + (0.38 * (fold / deep + 1)) / 2, 0, 0);
      if (i < across && j < down) {
        const a = j * (across + 1) + i;
        index.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
      }
    }
  }
  const part = (from: number, to: number, grow: number) => {
    const geometry = new THREE.BufferGeometry();
    const keep = index.filter((_, n) => {
      const cell = Math.floor(n / 6) % across;
      return cell >= from && cell < to;
    });
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at.map((v, n) => (n % 3 === 2 ? v + grow : v)), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
    geometry.setIndex(keep);
    geometry.computeVertexNormals();
    return geometry;
  };
  const trim = kit.lite ? 1 : 3;
  kit.softly(() => {
    kit.add(part(trim, across, 0), VELVET, colour, x, y, z);
    // The gold edge.
    kit.add(part(0, trim, 0), { ...GOLD, metal: 0.6 }, TONE.gold, x, y, z);
    const tied = side * w * 0.9;
    kit.lathe([[w * 0.105, -0.05], [w * 0.125, 0], [w * 0.105, 0.05]], GOLD, TONE.gold, x + tied, y + tie, z, 14);
    kit.lathe([[0.02, 0.05], [0.045, 0.02], [0.03, -0.02], [0.055, -0.22], [0, -0.22]], GOLD, TONE.gold, x + tied - side * w * 0.05, y + tie - 0.04, z + 0.13, 10);
  });
}

// Swags of cloth along the top of an opening, with a gold fringe.
export function swags(kit: RoomKit, x: number, y: number, z: number, w: number, drop: number, count: number, colour: number): void {
  const step = w / count;
  const n = kit.lite ? 8 : 16;
  const rows = kit.lite ? 4 : 8;
  kit.softly(() => {
    for (let k = 0; k < count; k++) {
      const middle = x - w / 2 + step * (k + 0.5);
      const cloth = new THREE.PlaneGeometry(1, 1, n, rows);
      const fringe = new THREE.PlaneGeometry(1, 1, n, 1);
      const shape = (g: THREE.BufferGeometry, line: (s: number, t: number) => [number, number]) => {
        const at = g.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < at.count; i++) {
          const [s, t] = [at.getX(i) + 0.5, 0.5 - at.getY(i)];
          const [h, out] = line(s, t);
          at.setXYZ(i, (s - 0.5) * step * 1.06, h, out);
        }
        g.computeVertexNormals();
      };
      const sag = (s: number) => Math.sin(s * Math.PI) * drop;
      shape(cloth, (s, t) => [-t * (drop * 0.32 + sag(s) * 0.68), 0.06 + 0.05 * Math.sin(t * 15) * Math.sin(s * Math.PI) + 0.05 * Math.sin(s * Math.PI)]);
      shape(fringe, (s, t) => [-(drop * 0.32 + sag(s) * 0.68) - t * 0.09, 0.07 + 0.05 * Math.sin(s * Math.PI)]);
      kit.add(cloth, VELVET, colour, middle, y, z);
      kit.add(fringe, { ...GOLD, metal: 0.6 }, TONE.gold, middle, y, z);
    }
    kit.box(w + 0.2, 0.12, 0.14, GOLD, TONE.gold, x, y - 0.03, z, undefined, 0.02);
  });
}

export function stoolHigh(kit: RoomKit, s: RoomSolid, colour: number): void {
  within(kit, s, (w, _d, h) => {
    const r = w / 2;
    kit.lathe([[r, 0], [r * 0.95, 0.025], [0.03, 0.05], [0.025, h - 0.12], [r * 0.7, h - 0.1]], GOLD, TONE.gold, 0, 0, 0, 16);
    kit.lathe([[r * 0.72, 0.19], [r * 0.8, 0.2], [r * 0.72, 0.21]], GOLD, TONE.gold, 0, 0, 0, 16);
    kit.lathe([[r * 0.96, h - 0.1], [r, h - 0.06], [r * 0.9, h - 0.01], [0, h]], { ...LEATHER, metres: 0.38 }, colour, 0, 0, 0, 16);
    kit.shadow(w * 1.7, w * 1.7, 0, 0, 0);
  });
}
