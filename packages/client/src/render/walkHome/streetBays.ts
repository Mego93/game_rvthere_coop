import * as THREE from 'three';
import { LAMP_Y, LAMP_Z, WALL_Z, lampX } from './streetLight';
import { Mesher, at, createKit, opening, type Kit, type PourOptions } from './streetKit';
import { BAY, bayAt, bayX } from '@lodgy/shared';

// One bay of the street, the same every time for an index and a seed: building or gap, pavement, road and what stands on them.

export type BayKind = 'metro' | 'credit' | 'shop' | 'poster' | 'shelter' | 'door';

export function bayKind(i: number, door: boolean): BayKind {
  if (door) return 'door';
  const content = bayAt(i);
  if (content.kind !== 'photo') return content.kind;
  return (['shop', 'poster', 'shelter'] as const)[content.n % 3]!;
}

const HALF = BAY / 2;
const W = WALL_Z;
export const CARD = { w: 3.8, h: 3.325, y: 2.4 };
export const DOOR = { w: 1.5, h: 2.5, top: 3.0 };
export const WINDOW = { w: 1.5, h: 1.75, sill: 3.4 };

export function hash(...values: number[]): number {
  let h = 2166136261;
  for (const v of values) h = Math.imul(h ^ (v | 0), 16777619) ^ (h >>> 13);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

interface Style {
  stone: number;
  trim: number;
  floors: number;
  roof: 'mansard' | 'parapet';
  shutters: number | null;
  arched: boolean;
  balcony: boolean;
  windows: 2 | 3;
}

const STYLES: readonly Style[] = [
  { stone: 0xeadfc8, trim: 0xf6efe0, floors: 1, roof: 'mansard', shutters: 0x7f9a86, arched: false, balcony: false, windows: 3 },
  { stone: 0xe4d0ae, trim: 0xf1e4c8, floors: 2, roof: 'mansard', shutters: null, arched: false, balcony: true, windows: 3 },
  { stone: 0xf0ebe0, trim: 0xd9d2c4, floors: 0, roof: 'parapet', shutters: 0x6f89a6, arched: false, balcony: false, windows: 2 },
  { stone: 0xe9cdbb, trim: 0xf6e6da, floors: 2, roof: 'mansard', shutters: null, arched: true, balcony: false, windows: 3 },
  { stone: 0xd9d6cd, trim: 0xf0eee8, floors: 1, roof: 'mansard', shutters: null, arched: true, balcony: true, windows: 3 },
  { stone: 0xe2c896, trim: 0xf3e5c6, floors: 0, roof: 'mansard', shutters: 0x8d5a4a, arched: false, balcony: false, windows: 3 },
  { stone: 0xece4d4, trim: 0xfaf6ec, floors: 3, roof: 'mansard', shutters: 0xb9b3a4, arched: false, balcony: true, windows: 2 },
];

export function styleOf(i: number, seed: number): { style: Style; number: number } {
  const order = [0, 1, 2, 3, 4, 6, 5];
  const number = order[(((i + Math.floor(hash(seed, 5) * 7)) % 7) + 7) % 7]!;
  return { style: STYLES[number]!, number };
}

const SHOP_PAINT = [0x2f5a4c, 0x7a2f35, 0x2c4166, 0xb98a3e];
const DOOR_PAINT = [0x2e5045, 0x6d2b2f, 0x28405f, 0x4a3526];
const IRON = 0x232a2e;
const ZINC = 0x7d8c99;
const STOREY = 2.45;

const pick = <T>(list: readonly T[], share: number): T => list[Math.min(list.length - 1, Math.floor(share * list.length))]!;

export interface StreetMaterials {
  solid: THREE.MeshBasicMaterial;
  halo: THREE.MeshBasicMaterial;
  glass: THREE.MeshBasicMaterial;
  textured(source: THREE.Material): THREE.MeshBasicMaterial;
  all(): THREE.MeshBasicMaterial[];
}

export function createStreetMaterials(): StreetMaterials {
  const basic = (extra: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, ...extra });
  const solid = basic({});
  const halo = basic({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const glass = basic({ transparent: true, depthWrite: false });
  const own = new Map<string, THREE.MeshBasicMaterial>();
  return {
    solid,
    halo,
    glass,
    textured(source) {
      const from = source as THREE.MeshStandardMaterial;
      const key = from.map?.uuid ?? from.uuid;
      let made = own.get(key);
      if (!made) own.set(key, (made = basic({ map: from.map, color: from.color, side: from.side, alphaTest: from.alphaTest || (from.transparent ? 0.5 : 0) })));
      return made;
    },
    all: () => [solid, halo, glass, ...own.values()],
  };
}

export interface Bay {
  index: number;
  kind: BayKind;
  group: THREE.Group;
  // The photo's or the card's number.
  n: number;
  // Hangs the picture in its frame, which takes its proportions.
  hang(texture: THREE.Texture, aspect: number): void;
  // Puts the painted card on the wall.
  card(texture: THREE.Texture): void;
  // 0 shut to 1 wide open, and the window above from dark to lit.
  door(open: number, light: number): void;
  dispose(): void;
}

export interface BayOptions {
  index: number;
  seed: number;
  door?: boolean;
  fountain?: THREE.Object3D | null;
  tree?: THREE.Object3D | null;
}

export interface Builder {
  materials: StreetMaterials;
  build(options: BayOptions): Bay;
  dispose(): void;
}

export function createBuilder(): Builder {
  const kit: Kit = createKit();
  const materials = createStreetMaterials();

  // A soft round light, bright in the middle and nothing at the rim.
  const disc = kit.cached('disc', () => {
    const rings = [0, 0.28, 0.6, 1];
    const alphas = [1, 0.5, 0.14, 0];
    const around = 16;
    const positions: number[] = [];
    const colours: number[] = [];
    const normals: number[] = [];
    const index: number[] = [];
    rings.forEach((r, j) => {
      for (let i = 0; i < around; i++) {
        const a = (i / around) * Math.PI * 2;
        positions.push(Math.cos(a) * r, Math.sin(a) * r, 0);
        normals.push(0, 0, 1);
        colours.push(1, 1, 1, alphas[j]!);
      }
    });
    for (let j = 0; j + 1 < rings.length; j++) {
      for (let i = 0; i < around; i++) {
        const [a, b] = [j * around + i, j * around + ((i + 1) % around)];
        index.push(a, a + around, b + around, a, b + around, b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
    geometry.setIndex(index);
    return geometry;
  });
  const halo = (m: Mesher, x: number, y: number, z: number, rx: number, ry: number, colour: number, strength: number, flat = false) =>
    m.add(disc, at(x, y, z, { sx: rx, sy: ry, pitch: flat ? -Math.PI / 2 : 0 }), colour, { glow: strength });

  const pane = (m: Mesher, cx: number, sill: number, w: number, h: number, z: number, round: boolean, lit: boolean, seed: number) => {
    const key = `pane ${w.toFixed(2)} ${h.toFixed(2)} ${round}`;
    const geometry = kit.cached(key, () => (round ? new THREE.ShapeGeometry(opening(w, h, true), 8) : new THREE.PlaneGeometry(w, h, 4, 6).translate(0, h / 2, 0)));
    const shade = (x: number, y: number) => {
      const up = (y - sill) / h;
      const across = (x - cx) / w;
      if (lit) return 1.02 - 0.3 * Math.abs(across) - 0.12 * up;
      // The sky's reflection, a slant across the glass.
      return 0.72 + 0.5 * up + (across + up * 0.7 > 0.55 + seed * 0.3 ? 0.22 : 0);
    };
    m.add(geometry, at(cx, sill, z), lit ? 0xffcb80 : 0x5d718f, { glow: 1, shade });
  };

  interface WindowOptions {
    round: boolean;
    shutters: number | null;
    closed?: boolean;
    rail?: boolean;
    lit?: boolean;
    trim: number;
    seed: number;
  }

  const railing = (m: Mesher, x0: number, x1: number, y: number, z: number, h: number) => {
    for (const [dy, t] of [[h, 0.035], [h - 0.1, 0.015], [0.08, 0.02]] as const) kit.box(m, (x0 + x1) / 2, y + dy, z, x1 - x0, t, t, IRON);
    const count = Math.max(2, Math.round((x1 - x0) / 0.14));
    for (let i = 0; i <= count; i++) kit.rod(m, [x0 + ((x1 - x0) * i) / count, y, z], [x0 + ((x1 - x0) * i) / count, y + h - 0.1, z], 0.009, IRON, { segments: 3 });
    const curl = kit.cached('curl', () => new THREE.TorusGeometry(0.075, 0.009, 3, 10));
    const curls = Math.max(1, Math.round((x1 - x0) / 0.42));
    for (let i = 0; i < curls; i++) m.add(curl, at(x0 + ((x1 - x0) * (i + 0.5)) / curls, y + h * 0.42, z), IRON);
  };

  const shutter = (m: Mesher, x: number, sill: number, w: number, h: number, z: number, colour: number) => {
    kit.box(m, x, sill + h / 2, z, w, h, 0.045, colour, { round: 0.012 });
    const slats = Math.floor((h - 0.2) / 0.13);
    for (let i = 0; i < slats; i++) kit.box(m, x, sill + 0.16 + i * 0.13, z + 0.028, w - 0.11, 0.075, 0.018, colour, { pitch: -0.45, shade: () => 1.14 });
  };

  const window_ = (m: Mesher, cx: number, sill: number, w: number, h: number, o: WindowOptions) => {
    const r = o.round;
    pane(m, cx, sill, w, h, W + 0.025, r, o.lit === true, o.seed);
    const key = `${w.toFixed(2)} ${h.toFixed(2)} ${r}`;
    const ring = (outer: number, inner: number) => () => {
      const shape = opening(w + outer * 2, h + outer, r);
      shape.holes.push(new THREE.Path(opening(w, h, r, inner).getPoints(8)));
      return shape;
    };
    kit.slab(m, `surround ${key}`, ring(0.11, 0.004), 0.09, at(cx, sill, W), o.trim);
    kit.slab(m, `frame ${key}`, ring(0, 0.065), 0.03, at(cx, sill, W + 0.03), 0xf4f1e8);
    kit.box(m, cx, sill + h / 2 - (r ? 0.04 : 0), W + 0.05, 0.06, h - (r ? 0.1 : 0.06), 0.025, 0xf4f1e8);
    for (const f of [0.34, 0.66]) kit.box(m, cx, sill + h * f, W + 0.045, w - 0.08, 0.035, 0.022, 0xf4f1e8);
    if (o.lit) for (const side of [-1, 1]) kit.box(m, cx + side * w * 0.33, sill + h * 0.46, W + 0.034, w * 0.22, h * 0.8, 0.004, 0xf7e3c4, { glow: 1.02 });
    kit.moulding(m, cx - w / 2 - 0.14, cx + w / 2 + 0.14, sill - 0.1, W, [[0, 0], [0.11, 0.03], [0.15, 0.1], [0, 0.11]], o.trim);
    if (r) kit.box(m, cx, sill + h + 0.08, W + 0.09, 0.14, 0.22, 0.08, o.trim, { round: 0.03 });
    else kit.moulding(m, cx - w / 2 - 0.16, cx + w / 2 + 0.16, sill + h + 0.14, W, [[0, 0], [0.09, 0.05], [0.13, 0.13], [0, 0.14]], o.trim);
    if (o.shutters !== null) {
      const tall = h - (r ? w / 2 : 0);
      for (const side of [-1, 1]) {
        if (o.closed) shutter(m, cx + (side * w) / 4, sill, w / 2 - 0.02, tall, W + 0.085, o.shutters);
        else shutter(m, cx + side * ((w * 3) / 4 + 0.08), sill, w / 2 - 0.02, tall, W + 0.06, o.shutters);
      }
    }
    if (o.rail) railing(m, cx - w / 2 - 0.04, cx + w / 2 + 0.04, sill, W + 0.17, 0.62);
    if (o.rail && !o.closed && o.seed < 0.22) flowers(m, cx, sill, w);
  };

  const flowers = (m: Mesher, cx: number, sill: number, w: number) => {
    kit.box(m, cx, sill + 0.09, W + 0.18, w - 0.08, 0.15, 0.16, 0xa9603f, { round: 0.03 });
    for (let k = 0; k < 7; k++) {
      const x = cx - w / 2 + 0.11 + (k * (w - 0.22)) / 6;
      m.add(bush(), at(x, sill + 0.21 + (k % 2) * 0.03, W + 0.2, { sx: 0.09, sy: 0.075, sz: 0.08 }), 0x5a8243);
      if (k % 2 === 0 || k === 3) m.add(bush(), at(x + 0.02, sill + 0.28, W + 0.24, { sx: 0.042, sy: 0.038, sz: 0.04 }), 0xd8485a);
    }
  };

  const chimney = (m: Mesher, x: number, y: number, stone: number, pots: number) => {
    const w = pots * 0.2 + 0.14;
    kit.box(m, x, y + 0.45, W - 0.75, w, 0.9, 0.36, stone, { round: 0.02 });
    kit.box(m, x, y + 0.93, W - 0.75, w + 0.1, 0.09, 0.45, 0xbdb3a2, { round: 0.02 });
    for (let i = 0; i < pots; i++) kit.turned(m, x - w / 2 + 0.17 + i * 0.2, y + 0.96, W - 0.75, [[0, 0], [0.075, 0], [0.06, 0.2], [0.072, 0.24], [0.058, 0.3], [0, 0.3]], 0xc4714c, 8);
  };

  const roofOf = (m: Mesher, x0: number, x1: number, eave: number, style: Style, i: number, seed: number) => {
    const width = x1 - x0;
    const cx = (x0 + x1) / 2;
    kit.moulding(m, x0, x1, eave - 0.32, W, [[0, 0], [0.06, 0.02], [0.1, 0.12], [0.2, 0.17], [0.3, 0.27], [0.3, 0.33], [0, 0.36]], style.trim);
    for (let x = x0 + 0.14; x < x1 - 0.1; x += 0.24) kit.box(m, x, eave - 0.36, W + 0.06, 0.1, 0.1, 0.1, style.trim);
    if (style.roof === 'mansard') {
      const rise = 1.25;
      const back = 0.75;
      const long = Math.hypot(rise, back);
      const tilt = -Math.atan2(back, rise);
      const slope = kit.cached(`slope ${width.toFixed(2)}`, () => new THREE.PlaneGeometry(width, long, 12, 4).translate(0, long / 2, 0));
      m.add(slope, at(cx, eave, W + 0.04, { pitch: tilt }), ZINC, { shade: (_x, y) => 0.92 + 0.2 * ((y - eave) / rise) });
      for (let x = x0 + 0.2; x < x1; x += 0.52) kit.rod(m, [x, eave, W + 0.06], [x, eave + rise, W + 0.06 - back], 0.018, 0x9aa8b3, { segments: 3 });
      kit.moulding(m, x0, x1, eave + rise - 0.04, W - back, [[0, 0], [0.1, 0.02], [0.11, 0.09], [0.04, 0.13], [0, 0.13]], 0xa3b0ba);
      for (const dx of style.windows === 3 ? [-1.45, 0, 1.45] : [-1.05, 1.05]) {
        const lit = hash(seed, i, Math.round(dx * 10), 9) < 0.08;
        kit.box(m, cx + dx, eave + 0.5, W - 0.22, 0.66, 0.74, 0.44, style.trim, { round: 0.03 });
        pane(m, cx + dx, eave + 0.2, 0.44, 0.62, W + 0.012, true, lit, 0.4);
        kit.box(m, cx + dx, eave + 0.49, W + 0.02, 0.035, 0.6, 0.015, 0xf4f1e8);
        kit.box(m, cx + dx, eave + 0.46, W + 0.02, 0.42, 0.03, 0.015, 0xf4f1e8);
        if (hash(i, 3) < 0.5) {
          for (const side of [-1, 1]) kit.box(m, cx + dx + side * 0.2, eave + 0.98, W - 0.16, 0.48, 0.09, 0.56, ZINC, { roll: -side * 0.48, round: 0.02 });
        } else kit.slab(m, 'dormer-cap', () => opening(0.82, 0.41, true), 0.5, at(cx + dx, eave + 0.84, W - 0.42), ZINC);
      }
    } else {
      kit.wall(m, x0, x1, eave, eave + 0.45, W + 0.02, style.stone);
      kit.moulding(m, x0, x1, eave + 0.45, W, [[0, 0], [0.14, 0.02], [0.14, 0.1], [0, 0.12]], style.trim);
      const slope = kit.cached(`flat ${width.toFixed(2)}`, () => new THREE.PlaneGeometry(width, 1.3, 10, 3).translate(0, 0.65, 0));
      m.add(slope, at(cx, eave + 0.45, W - 0.15, { pitch: -0.95 }), ZINC);
    }
    const side = hash(seed, i, 21) < 0.5 ? -1 : 1;
    chimney(m, cx + side * (HALF - 0.55), style.roof === 'mansard' ? eave + 1.0 : eave + 0.55, style.stone, 3 + Math.floor(hash(i, 8) * 2));
  };

  const eaveOf = (from: number, style: Style, door: boolean) => (door ? 8.4 : from + Math.max(0.4, style.floors * STOREY) + (style.floors === 1 && from < 4 ? 0.35 : 0));

  // The stone above the ground floor, its windows, and the roof.
  const upper = (m: Mesher, i: number, seed: number, from: number, style: Style, tint: number, door: boolean): void => {
    const cx = bayX(i);
    const [x0, x1] = [cx - HALF, cx + HALF];
    const eave = eaveOf(from, style, door);
    kit.wall(m, x0, x1, from, eave - 0.3, W, style.stone, { shade: () => tint });
    kit.moulding(m, x0, x1, from - 0.06, W, [[0, 0], [0.09, 0.03], [0.12, 0.12], [0.16, 0.16], [0, 0.2]], style.trim);
    const floors = door ? 2 : style.floors;
    for (let f = 0; f < floors; f++) {
      const sill = door ? WINDOW.sill + f * STOREY : from + 0.42 + f * STOREY;
      const h = Math.min(1.75, eave - 0.55 - sill);
      if (h < 0.9) continue;
      const count = style.windows;
      const w = count === 3 ? 0.84 : 1.05;
      for (let k = 0; k < count; k++) {
        const x = cx + (k - (count - 1) / 2) * (count === 3 ? 1.68 : 2.3);
        // The window over the door is its own.
        if (door && f === 0 && Math.abs(x - cx) < 1.3) continue;
        const key = hash(seed, i, f, k);
        const shut = style.shutters !== null && key > (count === 3 ? 0.7 : 0.82);
        window_(m, x, sill, w, h, {
          round: style.arched && f === 0, shutters: count === 3 && !shut ? null : style.shutters, closed: shut,
          rail: !(style.balcony && f === 0), lit: key < 0.07, trim: style.trim, seed: hash(i, k, f),
        });
        // Three to a bay leave no room for wide open leaves: they are folded narrow.
        if (count === 3 && !shut && style.shutters !== null) for (const side of [-1, 1]) shutter(m, x + side * (w / 2 + 0.21), sill, 0.19, h, W + 0.05, style.shutters);
      }
      if (style.balcony && f === 0) {
        kit.moulding(m, x0 + 0.12, x1 - 0.12, sill - 0.2, W, [[0, 0], [0.12, 0.02], [0.36, 0.09], [0.38, 0.17], [0, 0.18]], style.trim);
        for (let x = x0 + 0.4; x < x1 - 0.2; x += 1.1) kit.box(m, x, sill - 0.27, W + 0.11, 0.12, 0.2, 0.2, style.trim, { round: 0.05 });
        railing(m, x0 + 0.14, x1 - 0.14, sill - 0.02, W + 0.34, 0.66);
      }
    }
    roofOf(m, x0, x1, eave, style, i, seed);
    // The house's flanks, seen where the next one is lower or gone.
    for (const [side, x] of [[-1, x0 + 0.005], [1, x1 - 0.005]] as const) {
      const flank = kit.cached(`flank ${side} ${eave.toFixed(2)}`, () => new THREE.PlaneGeometry(1.6, eave, 4, 16).translate(0, eave / 2, 0).rotateY((side * Math.PI) / 2));
      m.add(flank, at(x, 0, W - 0.8), style.stone, { shade: () => 0.86 });
    }
    // A downpipe on the joint.
    kit.rod(m, [x0 + 0.1, 0.2, W + 0.09], [x0 + 0.1, eave - 0.3, W + 0.09], 0.045, 0x6c7780, { segments: 6 });
    for (let y = 0.7; y < eave - 0.6; y += 1.9) kit.box(m, x0 + 0.1, y, W + 0.09, 0.13, 0.05, 0.12, 0x55606a);
  };

  // A stone ground floor cut into courses, between x0 and x1.
  const rustic = (m: Mesher, x0: number, x1: number, y1: number, stone: number) => {
    kit.wall(m, x0, x1, 0, y1, W, stone, { shade: () => 0.97 });
    for (let y = 0.55; y < y1 - 0.2; y += 0.42) kit.box(m, (x0 + x1) / 2, y, W + 0.004, x1 - x0, 0.022, 0.008, stone, { shade: () => 0.72 });
    kit.box(m, (x0 + x1) / 2, 0.18, W + 0.04, x1 - x0, 0.36, 0.08, 0xa9a096, { round: 0.02 });
  };

  const bush = () => kit.cached('bush', () => new THREE.IcosahedronGeometry(1, 2));
  const planter = (m: Mesher, x: number, z: number) => {
    kit.box(m, x, 0.2, z, 0.34, 0.4, 0.34, 0x5d6f62, { round: 0.05 });
    m.add(bush(), at(x, 0.58, z, { sx: 0.23, sy: 0.26, sz: 0.22 }), 0x54743f);
    m.add(bush(), at(x + 0.06, 0.74, z + 0.02, { sx: 0.14, sy: 0.15, sz: 0.14 }), 0x668a4a);
  };

  const panelDoor = (m: Mesher, x: number, w: number, h: number, paint: number, trim: number) => {
    kit.box(m, x, h / 2 + 0.02, W + 0.015, w + 0.02, h, 0.03, paint, { shade: () => 0.8 });
    for (const side of [-1, 1]) {
      for (const [y, tall] of [[0.42, 0.55], [1.18, 0.78], [2.0, 0.55]] as const) kit.box(m, x + (side * w) / 4, y * (h / 2.4), W + 0.04, w / 2 - 0.16, tall * (h / 2.4), 0.04, paint, { round: 0.015 });
      kit.turned(m, x + side * 0.08, 1.08, W + 0.08, [[0, 0], [0.028, 0.015], [0.028, 0.045], [0, 0.06]], 0xd9b25a, 8);
    }
    for (const side of [-1, 1]) kit.box(m, x + side * (w / 2 + 0.1), h / 2 + 0.05, W + 0.05, 0.16, h + 0.1, 0.1, trim, { round: 0.02 });
    kit.moulding(m, x - w / 2 - 0.24, x + w / 2 + 0.24, h + 0.08, W, [[0, 0], [0.12, 0.02], [0.14, 0.14], [0.2, 0.22], [0, 0.25]], trim);
  };

  const groundPlain = (m: Mesher, i: number, seed: number, style: Style) => {
    const cx = bayX(i);
    rustic(m, cx - HALF, cx + HALF, 3.1, style.stone);
    const side = hash(seed, i, 31) < 0.5 ? -1 : 1;
    panelDoor(m, cx + side * 1.5, 1.15, 2.35, pick(DOOR_PAINT, hash(seed, i, 32)), style.trim);
    for (const x of [cx - side * 1.45, cx - side * 0.05]) {
      window_(m, x, 0.95, 0.95, 1.65, { round: true, shutters: null, trim: style.trim, seed: hash(i, x * 7), lit: hash(seed, i, x * 3) < 0.1 });
      for (let k = -3; k <= 3; k++) kit.rod(m, [x + k * 0.13, 0.95, W + 0.14], [x + k * 0.13, 2.3, W + 0.14], 0.012, IRON, { segments: 3 });
      for (const y of [1.0, 2.25]) kit.box(m, x, y, W + 0.14, 0.95, 0.03, 0.03, IRON);
    }
  };

  const pictureLamp = (m: Mesher, glow: Mesher, x: number, y: number, z: number) => {
    kit.rod(m, [x, y + 0.02, z - 0.02], [x, y + 0.12, z + 0.22], 0.018, 0xb8933f);
    kit.box(m, x, y + 0.12, z + 0.25, 0.62, 0.07, 0.1, 0xb8933f, { round: 0.03 });
    kit.box(m, x, y + 0.075, z + 0.25, 0.54, 0.015, 0.06, 0xfff0c8, { glow: 1.05 });
    halo(glow, x, y - 0.1, z + 0.02, 1.1, 0.55, 0xffc97a, 0.3);
  };

  const shop = (m: Mesher, glow: Mesher, glass: Mesher, i: number, seed: number, style: Style) => {
    const cx = bayX(i);
    const paint = pick(SHOP_PAINT, hash(seed, i, 41));
    rustic(m, cx - HALF, cx + HALF, 4.0, style.stone);
    // The warm room behind the glass.
    kit.wall(m, cx - 1.75, cx + 1.75, 0.45, 3.35, W + 0.03, 0xf2cf98, { glow: 1, shade: (x, y) => 1.04 - 0.1 * Math.abs(x - cx) - 0.1 * Math.max(0, 1.6 - y) });
    for (const x of [-1.5, -1.0, -0.5, 0.5, 1.0, 1.5]) kit.box(m, cx + x, 1.9, W + 0.035, 0.025, 2.9, 0.01, 0xd9b27c, { glow: 1 });
    kit.floor(m, cx - 1.75, cx + 1.75, W, W + 0.34, 0.46, 0x9c7650, { glow: 0.95 });
    for (const side of [-1, 1]) {
      kit.box(m, cx + side * 1.98, 1.75, W + 0.2, 0.46, 3.5, 0.4, paint, { round: 0.04 });
      kit.box(m, cx + side * 1.98, 1.85, W + 0.405, 0.26, 2.5, 0.02, paint, { round: 0.008, shade: () => 1.18 });
    }
    kit.box(m, cx, 0.24, W + 0.2, 3.5, 0.46, 0.38, paint, { round: 0.03 });
    for (const x of [-1.15, 0, 1.15]) kit.box(m, cx + x, 0.25, W + 0.4, 0.9, 0.25, 0.02, paint, { shade: () => 1.2 });
    kit.box(m, cx, 3.55, W + 0.22, 4.4, 0.42, 0.42, paint, { round: 0.04 });
    kit.box(m, cx, 3.55, W + 0.435, 2.5, 0.06, 0.012, 0xd9b25a, { round: 0.004 });
    kit.moulding(m, cx - 2.25, cx + 2.25, 3.76, W, [[0, 0], [0.45, 0.02], [0.52, 0.12], [0, 0.16]], paint);
    for (const x of [-1.75, 1.75]) kit.box(m, cx + x, 1.9, W + 0.36, 0.07, 2.95, 0.07, paint);
    kit.box(m, cx, 3.34, W + 0.36, 3.5, 0.08, 0.08, paint);
    // Glass shows as a few slanting reflections.
    for (const [x, w] of [[-1.25, 0.34], [-0.75, 0.1], [1.15, 0.2]] as const) {
      const shine = kit.cached(`shine ${w}`, () => new THREE.PlaneGeometry(w, 2.7));
      glass.add(shine, at(cx + x, 1.92, W + 0.37, { roll: -0.22 }), 0xdfe9ff, { glow: 1 });
    }
    halo(glow, cx, 1.9, W + 0.45, 2.6, 2.1, 0xffb866, 0.1);
    halo(glow, cx, 0.012, W + 1.0, 2.3, 1.1, 0xffb866, 0.24, true);
    for (const side of [-1, 1]) planter(m, cx + side * 2.42, W + 0.3);
  };

  const poster = (m: Mesher, glow: Mesher, i: number, style: Style) => {
    const cx = bayX(i);
    for (const side of [-1, 1]) rustic(m, cx + side * 2.225 - 0.375, cx + side * 2.225 + 0.375, 4.0, style.stone);
    m.glows.push({ x: cx, y: 3.45, z: W + 0.7, reach: 2.6, strength: 0.45 });
    kit.wall(m, cx - 1.85, cx + 1.85, 0, 4.0, W, 0xefe6d5, { step: 0.3 });
    m.glows.pop();
    for (const x of [-1.85, 1.85]) kit.box(m, cx + x, 2.0, W + 0.04, 0.16, 4.0, 0.08, style.trim, { round: 0.02 });
    kit.box(m, cx, 0.18, W + 0.05, 3.55, 0.36, 0.1, 0xa9a096, { round: 0.02 });
    pictureLamp(m, glow, cx, 3.6, W + 0.02);
  };

  const credit = (m: Mesher, i: number, style: Style) => {
    const cx = bayX(i);
    for (const side of [-1, 1]) rustic(m, cx + side * 2.3 - 0.3, cx + side * 2.3 + 0.3, 4.2, style.stone);
    // Old limewash, wide and pale, for the painted letters.
    kit.wall(m, cx - 2.0, cx + 2.0, 0, 4.2, W, 0xf3ecdc, { step: 0.3, shade: (x, y) => 0.975 + 0.04 * hash(Math.round(x * 2.3), Math.round(y * 2.3)) });
    kit.box(m, cx, 0.19, W + 0.04, 4.0, 0.38, 0.08, 0xa9a096, { round: 0.02 });
    for (const x of [-2.05, 2.05]) kit.box(m, cx + x, 2.1, W + 0.03, 0.12, 4.2, 0.06, style.trim, { round: 0.015 });
  };

  const bench = (m: Mesher, x: number, z: number) => {
    const green = 0x3c6b52;
    for (const side of [-0.62, 0.62]) {
      kit.rod(m, [x + side, 0, z + 0.18], [x + side, 0.42, z + 0.16], 0.028, IRON);
      kit.rod(m, [x + side, 0, z - 0.22], [x + side, 0.86, z - 0.3], 0.028, IRON);
      kit.rod(m, [x + side, 0.42, z + 0.2], [x + side, 0.42, z - 0.25], 0.025, IRON);
    }
    for (let k = 0; k < 4; k++) kit.box(m, x, 0.45, z - 0.19 + k * 0.125, 1.45, 0.035, 0.095, green, { round: 0.012 });
    for (let k = 0; k < 3; k++) kit.box(m, x, 0.58 + k * 0.125, z - 0.265 - k * 0.018, 1.45, 0.095, 0.032, green, { round: 0.012 });
  };

  const lamp = (m: Mesher, glow: Mesher, x: number) => {
    const z = LAMP_Z;
    const green = 0x26332f;
    kit.turned(m, x, 0, z, [[0, 0], [0.19, 0], [0.19, 0.08], [0.13, 0.14], [0.12, 0.45], [0.075, 0.55], [0.06, 0.7], [0.075, 0.76], [0.048, 0.84], [0.036, 2.95], [0.06, 3.0], [0.034, 3.08], [0.03, 3.25], [0, 3.25]], green, 10);
    for (const side of [-1, 1]) kit.rod(m, [x, 2.98, z], [x + side * 0.26, 3.1, z], 0.014, green);
    // Four panes of warm glass, wider at the top, with a zinc cap and a finial.
    kit.turned(m, x, 3.27, z, [[0.1, 0], [0.19, 0.42]], 0xffdfa0, 4, { glow: 1.15 });
    kit.turned(m, x, 3.25, z, [[0, 0], [0.11, 0], [0.11, 0.035], [0, 0.035]], green, 4);
    kit.turned(m, x, 3.69, z, [[0, 0], [0.24, 0], [0.2, 0.05], [0.1, 0.16], [0.04, 0.19], [0.045, 0.24], [0.012, 0.28], [0, 0.34]], green, 4);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      kit.rod(m, [x + Math.sin(a) * 0.1, 3.27, z + Math.cos(a) * 0.1], [x + Math.sin(a) * 0.19, 3.69, z + Math.cos(a) * 0.19], 0.011, green, { segments: 3 });
    }
    halo(glow, x, LAMP_Y - 0.06, z + 0.22, 0.95, 0.95, 0xffc879, 0.55);
    halo(glow, x, 0.015, z + 0.2, 1.7, 1.1, 0xffc070, 0.2, true);
  };

  const shelter = (m: Mesher, glow: Mesher, glass: Mesher, i: number) => {
    const cx = bayX(i);
    const frame = 0x3b4a52;
    for (const x of [-1.72, 1.72]) kit.rod(m, [cx + x, 0, -2.05], [cx + x, 3.42, -2.05], 0.045, frame, { segments: 8 });
    kit.box(m, cx, 3.48, -1.7, 3.85, 0.1, 1.05, frame, { round: 0.045 });
    kit.box(m, cx, 3.4, -1.7, 3.6, 0.04, 0.9, 0xf4ead4, { glow: 0.92 });
    kit.box(m, cx, 3.56, -1.7, 3.5, 0.07, 0.85, 0x6d7d86, { round: 0.03 });
    const sheet = kit.cached('shelter-glass', () => new THREE.PlaneGeometry(3.44, 2.55));
    glass.add(sheet, at(cx, 1.72, -2.07), 0xa9c4dc, { glow: 1 });
    for (const y of [0.42, 3.02]) kit.box(m, cx, y, -2.05, 3.44, 0.05, 0.05, frame);
    // The narrow panel at the end.
    kit.box(m, cx + 1.72, 1.55, -1.55, 0.09, 1.7, 0.62, frame, { round: 0.03 });
    halo(glow, cx, 2.0, -1.9, 2.2, 1.9, 0xfff0d0, 0.14);
    halo(glow, cx, 0.014, -1.3, 2.2, 1.0, 0xffe2b0, 0.22, true);
  };

  const gardenGap = (m: Mesher, i: number, seed: number) => {
    const cx = bayX(i);
    const [x0, x1] = [cx - HALF, cx + HALF];
    kit.wall(m, x0, x1, 0, 0.82, W, 0xd8cbb0);
    for (let y = 0.27; y < 0.8; y += 0.27) kit.box(m, cx, y, W + 0.004, BAY, 0.018, 0.008, 0x9d917d);
    kit.moulding(m, x0, x1, 0.82, W - 0.14, [[0, 0], [0.24, 0.01], [0.24, 0.07], [0.14, 0.12], [0, 0.12]], 0xe9dfca);
    for (let k = 0; k <= 30; k++) {
      const x = x0 + 0.08 + (k * (BAY - 0.16)) / 30;
      kit.rod(m, [x, 0.9, W - 0.05], [x, 1.95, W - 0.05], 0.014, IRON, { segments: 3 });
      kit.turned(m, x, 1.95, W - 0.05, [[0, 0], [0.032, 0.02], [0, 0.11]], IRON, 4);
    }
    for (const y of [1.05, 1.82]) kit.box(m, cx, y, W - 0.05, BAY - 0.1, 0.035, 0.035, IRON);
    for (const x of [x0 + 0.17, x1 - 0.17]) {
      kit.box(m, x, 1.0, W - 0.03, 0.34, 2.0, 0.34, 0xe0d4ba, { round: 0.03 });
      kit.turned(m, x, 2.0, W - 0.03, [[0, 0], [0.22, 0], [0.22, 0.07], [0.09, 0.12], [0.12, 0.22], [0.08, 0.3], [0, 0.32]], 0xe9dfca, 10);
    }
    kit.floor(m, x0, x1, -14, W, 0, 0x6f8062, { step: 1.2 });
    for (let k = 0; k < 11; k++) {
      const x = x0 + 0.3 + (k * (BAY - 0.6)) / 10;
      const r = 0.42 + hash(seed, i, k) * 0.35;
      m.add(bush(), at(x, r * 0.7, -4.6 - hash(i, k, 2) * 0.8, { sx: r * 1.15, sy: r * 1.3, sz: r }), pick([0x4d6b45, 0x5c7d4a, 0x44603f], hash(i, k, 3)));
    }
    // A house further back.
    const hx = cx + (hash(seed, i, 6) - 0.5);
    kit.wall(m, hx - 2.6, hx + 2.6, 0, 3.4, -9, 0xd9c7ae, { step: 0.9 });
    for (const x of [-1.6, 0, 1.6]) {
      kit.box(m, hx + x, 2.1, -8.98, 0.84, 1.36, 0.04, 0xeadfc8);
      kit.box(m, hx + x, 2.1, -8.95, 0.68, 1.2, 0.02, 0x5d718f, { glow: 1 });
      for (const side of [-1, 1]) kit.box(m, hx + x + side * 0.55, 2.1, -8.95, 0.22, 1.3, 0.04, 0x7f9a86);
    }
    const roof = kit.cached('back-roof', () => new THREE.PlaneGeometry(5.4, 1.5, 6, 2).translate(0, 0.75, 0));
    m.add(roof, at(hx, 3.4, -9, { pitch: -0.7 }), 0x8593a0);
  };

  const sideStreet = (m: Mesher, glow: Mesher, i: number, seed: number) => {
    const cx = bayX(i);
    const [x0, x1] = [cx - HALF, cx + HALF];
    kit.floor(m, x0, x1, -24, W, 0, 0x8c8891, { step: 1.1 });
    for (const side of [-1, 1]) {
      const x = side < 0 ? x0 + 0.35 : x1 - 0.35;
      for (let k = 0; k < 3; k++) {
        const z0 = W - k * 4.2;
        const tall = 4.4 + Math.floor(hash(seed, i, side, k) * 4) * 0.4 - k * 0.3;
        const stone = pick([0xdccdb4, 0xd3c3b8, 0xc9c6bd], hash(i, side + 2, k));
        const flank = kit.cached(`lane-flank ${side} ${tall.toFixed(2)}`, () => new THREE.PlaneGeometry(4.2, tall, 8, 12).translate(0, tall / 2, 0).rotateY((-side * Math.PI) / 2));
        m.add(flank, at(x, 0, z0 - 2.1), stone, { shade: () => 1 - k * 0.04 });
        for (let f = 0; f < 2; f++) {
          for (let w = 0; w < 2; w++) {
            const z = z0 - 1.1 - w * 2;
            const lit = hash(seed, i, k, f * 3 + w + side) < 0.12;
            if (1.9 + f * 2.1 + 0.8 > tall) continue;
            kit.box(m, x - side * 0.004, 1.9 + f * 2.1, z, 0.012, 1.32, 0.76, 0xe6ddcb);
            kit.box(m, x - side * 0.012, 1.9 + f * 2.1, z, 0.012, 1.18, 0.6, lit ? 0xffca80 : 0x536684, { glow: 1 });
            kit.box(m, x - side * 0.04, 1.2 + f * 2.1, z, 0.08, 0.07, 0.86, 0xd8cdb8);
          }
        }
        // The corner house's front, narrow, closing the slot beside the next building.
        if (k === 0) {
          kit.box(m, cx + side * (HALF - 0.19), tall / 2, W - 0.12, 0.38, tall, 0.24, stone, { round: 0.02 });
          kit.box(m, cx + side * (HALF - 0.19), tall + 0.06, W - 0.1, 0.46, 0.14, 0.3, 0xe8dfcc, { round: 0.03 });
        }
        kit.box(m, x - side * 0.05, tall, z0 - 2.1, 0.14, 0.16, 4.2, 0xd8cdb8);
      }
    }
    // A lamp down the side street.
    kit.rod(m, [cx - 0.9, 0, -8], [cx - 0.9, 2.9, -8], 0.045, IRON);
    kit.box(m, cx - 0.9, 3.05, -8, 0.22, 0.3, 0.22, 0xffdfa0, { glow: 1.15, round: 0.05 });
    halo(glow, cx - 0.9, 3.05, -7.8, 0.8, 0.8, 0xffc879, 0.5);
  };

  const metro = (m: Mesher, glow: Mesher, i: number) => {
    const cx = bayX(i);
    const green = 0x2f5a49;
    const [x0, x1, z0, z1] = [cx - 2.2, cx + 1.1, -2.4, -0.75];
    const steps = 8;
    const run = (x1 - x0) / steps;
    for (let k = 0; k < steps; k++) {
      // Coming up toward the way he walks.
      const top = -(steps - 1 - k) * 0.2;
      const light = 0.45 + 0.55 * (k / (steps - 1));
      kit.box(m, x0 + run * (k + 0.5), top - 0.1, (z0 + z1) / 2, run, 0.2, z1 - z0, 0xb9b1a4, { shade: () => light });
      kit.box(m, x0 + run * (k + 1) - 0.025, top + 0.006, (z0 + z1) / 2, 0.05, 0.012, z1 - z0, 0xe4ddcd, { shade: () => light });
    }
    kit.wall(m, x0, x1, -1.7, 0, z0, 0xd9d3c2, { shade: (x) => 0.4 + 0.6 * ((x - x0) / (x1 - x0)) });
    // The handrail going down into the warm of the station.
    kit.rod(m, [x1, 0.82, z0 + 0.12], [x0 + 0.5, -0.5, z0 + 0.12], 0.022, 0x4c7a66);
    halo(glow, x0 + 0.6, -0.25, z0 + 0.14, 1.2, 0.5, 0xffc474, 0.55);
    for (const z of [z0 - 0.08, z1 + 0.08]) {
      // The near side is kept low and open, to be looked over.
      const [top, bars] = z > z0 ? [0.8, 12] : [0.98, 20];
      kit.box(m, (x0 + x1) / 2, 0.05, z, x1 - x0 + 0.16, 0.1, 0.16, 0xc8c0b0, { round: 0.03 });
      for (const y of [top, 0.22]) kit.box(m, (x0 + x1) / 2, y, z, x1 - x0, 0.05, 0.05, green, { round: 0.02 });
      for (let k = 0; k <= bars; k++) kit.rod(m, [x0 + (k * (x1 - x0)) / bars, 0.1, z], [x0 + (k * (x1 - x0)) / bars, top, z], 0.014, green, { segments: 3 });
      for (const x of [x0, x1]) kit.turned(m, x, 0, z, [[0, 0], [0.07, 0], [0.05, 0.98], [0.08, 1.02], [0, 1.12]], green, 8);
    }
    for (const y of [0.92, 0.22]) kit.box(m, x0, y, (z0 + z1) / 2, 0.05, 0.05, z1 - z0 + 0.16, green);
    for (let k = 1; k < 8; k++) kit.rod(m, [x0, 0.1, z0 + (k * (z1 - z0)) / 8], [x0, 0.92, z0 + (k * (z1 - z0)) / 8], 0.015, green, { segments: 3 });
    // The sign's post, which curls over at the top.
    const px = x1 + 0.42;
    kit.turned(m, px, 0, -1.9, [[0, 0], [0.11, 0], [0.09, 0.3], [0.045, 0.45], [0.035, 2.75], [0.07, 2.8], [0, 2.8]], green, 8);
    const scroll = kit.cached('scroll', () => new THREE.TorusGeometry(0.16, 0.022, 4, 14));
    for (const side of [-1, 1]) m.add(scroll, at(px + side * 0.2, 2.56, -1.9), green);
    kit.box(m, px, 3.08, -1.9, 1.34, 0.52, 0.14, green, { round: 0.06 });
    halo(glow, px, 3.1, -1.75, 1.2, 0.75, 0xfff0c8, 0.3);
    halo(glow, (x0 + x1) / 2, 0.02, -1.6, 1.8, 1.1, 0xffdfa8, 0.14, true);
  };

  const doorway = (m: Mesher, i: number, seed: number, style: Style) => {
    const cx = bayX(i);
    const half = DOOR.w / 2;
    for (const side of [-1, 1]) rustic(m, cx + side * ((HALF + half) / 2) - (HALF - half) / 2, cx + side * ((HALF + half) / 2) + (HALF - half) / 2, 3.15, style.stone);
    kit.wall(m, cx - half, cx + half, DOOR.top, 3.15, W, style.stone);
    // The hall behind the door.
    const warm: PourOptions = { glow: 1, shade: (_x, y, z) => (0.75 - 0.1 * Math.min(2, Math.max(0, W - z))) * (0.85 + y * 0.1) };
    kit.wall(m, cx - half, cx + half, 0, DOOR.top, -4.5, 0xc99c6a, warm);
    kit.floor(m, cx - half, cx + half, -4.5, W, 0.004, 0x9a7454, warm);
    for (const side of [-1, 1]) {
      const flank = kit.cached(`hall ${side}`, () => new THREE.PlaneGeometry(1.9, DOOR.top, 3, 4).translate(0, DOOR.top / 2, 0).rotateY((-side * Math.PI) / 2));
      m.add(flank, at(cx + side * half, 0, W - 0.95), 0xd6ab77, warm);
      kit.box(m, cx + side * (half + 0.11), 1.55, W + 0.07, 0.22, 3.1, 0.14, style.trim, { round: 0.035 });
      kit.box(m, cx + side * (half + 0.11), 0.2, W + 0.09, 0.28, 0.4, 0.18, 0xb8ae9e, { round: 0.03 });
    }
    // The fanlight, with its bars in a half wheel.
    kit.wall(m, cx - half, cx + half, DOOR.h, DOOR.top, W + 0.01, 0x8d7258, { glow: 1 });
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI;
      kit.rod(m, [cx, DOOR.h, W + 0.04], [cx + Math.cos(a) * 0.72, DOOR.h + Math.sin(a) * 0.48, W + 0.04], 0.012, 0xe9e0cc, { segments: 4 });
    }
    m.add(kit.cached('fan-arc', () => new THREE.TorusGeometry(0.72, 0.022, 4, 24, Math.PI).scale(1, 0.66, 1)), at(cx, DOOR.h, W + 0.04), 0xe9e0cc);
    kit.box(m, cx, DOOR.h + 0.01, W + 0.06, DOOR.w, 0.08, 0.08, style.trim, { round: 0.02 });
    kit.moulding(m, cx - half - 0.34, cx + half + 0.34, DOOR.top + 0.03, W, [[0, 0], [0.14, 0.02], [0.18, 0.14], [0.3, 0.2], [0.3, 0.26], [0, 0.29]], style.trim);
    // A blue number plate, with no number.
    kit.box(m, cx + half + 0.45, 2.2, W + 0.02, 0.3, 0.24, 0.02, 0x2c4f8a, { round: 0.008 });
    kit.box(m, cx + half + 0.45, 2.2, W + 0.035, 0.1, 0.035, 0.008, 0xf4f1e8);
    for (const side of [-1, 1]) {
      window_(m, cx + side * 1.9, 0.95, 0.8, 1.6, { round: false, shutters: null, rail: true, trim: style.trim, seed: hash(seed, i, side) });
      planter(m, cx + side * 1.18, W + 0.32);
    }
    const { w, h, sill } = WINDOW;
    window_(m, cx, sill, w, h, { round: false, shutters: style.shutters ?? 0x7f9a86, rail: true, trim: style.trim, seed: 0.2 });
    // Curtains drawn back, pale in the dawn.
    for (const side of [-1, 1]) kit.box(m, cx + side * w * 0.33, sill + h / 2, W + 0.031, w * 0.3, h - 0.1, 0.002, 0x8d93a6, { glow: 0.85 });
  };

  const ground = (m: Mesher, i: number, hole: boolean) => {
    const cx = bayX(i);
    const [x0, x1] = [cx - HALF, cx + HALF];
    const cut = hole ? { x0: cx - 2.2, x1: cx + 1.1, z0: -2.4, z1: -0.75 } : null;
    const dark = 0x77737a;
    if (cut) {
      for (const [a, b, c, d] of [[x0, x1, W, cut.z0], [x0, x1, cut.z1, 1.38], [x0, cut.x0, cut.z0, cut.z1], [cut.x1, x1, cut.z0, cut.z1]] as const) kit.floor(m, a, b, c, d, -0.012, dark);
    } else kit.floor(m, x0, x1, W, 1.38, -0.012, dark, { step: 1 });
    // Pale slabs with their joints.
    const rows = 5;
    const deep = (1.38 - W) / rows;
    for (let row = 0; row < rows; row++) {
      const z0 = W + row * deep;
      for (let k = -1; k < 6; k++) {
        const a = Math.max(x0, x0 + k * (BAY / 5) + (row % 2) * 0.52);
        const b = Math.min(x1, x0 + (k + 1) * (BAY / 5) + (row % 2) * 0.52);
        if (b - a < 0.05) continue;
        const paint = { step: 0.55, shade: () => 0.93 + 0.13 * hash(i, row, k) };
        if (cut && z0 + deep > cut.z0 && z0 < cut.z1 && b > cut.x0 && a < cut.x1) {
          if (a < cut.x0) kit.floor(m, a + 0.008, cut.x0, z0 + 0.008, z0 + deep - 0.008, 0, 0xc9c3bb, paint);
          if (b > cut.x1) kit.floor(m, cut.x1, b - 0.008, z0 + 0.008, z0 + deep - 0.008, 0, 0xc9c3bb, paint);
          continue;
        }
        kit.floor(m, a + 0.008, b - 0.008, z0 + 0.008, z0 + deep - 0.008, 0, 0xc9c3bb, paint);
      }
    }
    kit.moulding(m, x0, x1, -0.14, 1.38, [[0, 0], [0.2, 0], [0.2, 0.11], [0.15, 0.14], [0, 0.14]], 0xd6d0c4);
    // Cobbles laid in fans.
    kit.floor(m, x0, x1, 1.55, 11, -0.15, 0x57545e, { step: 1.3 });
    // On to where the camera stands for an upright window.
    kit.floor(m, x0, x1, 11, 67, -0.15, 0x57545e, { step: 14 });
    const stone = kit.cached('cobble', () => {
      const geometry = new THREE.PlaneGeometry(0.2, 0.15, 2, 2).rotateX(-Math.PI / 2);
      const p = geometry.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const [x, z] = [p.getX(k), p.getZ(k)];
        if (Math.abs(x) > 0.09 && Math.abs(z) > 0.07) {
          p.setX(k, x * 0.8);
          p.setZ(k, z * 0.78);
        }
        if (x === 0 && z === 0) p.setY(k, 0.022);
      }
      geometry.computeVertexNormals();
      return geometry;
    });
    const fan = BAY / 4;
    for (let row = 0; row < 17; row++) {
      for (let k = 0; k < 24; k++) {
        const x = x0 + (k + 0.5) * (BAY / 24);
        const u = ((x - x0) % fan) / fan;
        const z = 1.68 + row * 0.19 - Math.sin(u * Math.PI) * 0.17;
        if (z < 1.62 || z > 4.9) continue;
        const colour = 0.86 + hash(i, row, k) * 0.28;
        m.add(stone, at(x, -0.135, z, { yaw: Math.cos(u * Math.PI) * 0.4 }), 0x9d96a0, { shade: () => colour });
      }
    }
  };

  const bakeModel = (m: Mesher, model: THREE.Object3D, matrix: THREE.Matrix4, colour: number) => {
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) m.add(mesh.geometry, matrix.clone().multiply(mesh.matrixWorld), colour);
    });
  };

  const meshOf = (mesher: Mesher, material: THREE.Material, name: string, order = 0, uv = false): THREE.Mesh => {
    const mesh = new THREE.Mesh(mesher.build({ uv }), material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = order;
    return mesh;
  };

  const build = (options: BayOptions): Bay => {
    const { index: i, seed } = options;
    const kind = bayKind(i, options.door === true);
    const cx = bayX(i);
    const content = bayAt(i);
    const n = content.kind === 'metro' || kind === 'door' ? -1 : content.n;
    const { style } = styleOf(i, seed);
    const tint = 0.97 + hash(seed, i, 2) * 0.06;
    const m = new Mesher();
    const glow = new Mesher({ alpha: true });
    const glass = new Mesher({ alpha: true });
    const group = new THREE.Group();
    group.name = `bay-${i}`;
    const owned: { dispose(): void }[] = [];

    for (const side of [-1, 1]) if (hash(seed, i, side + 7) < 0.6) m.glows.push({ x: cx + side * 1.6, y: 1.7, z: W + 0.5, reach: 1.8, strength: 0.12 });

    ground(m, i, i === 0);
    if (kind === 'shelter') {
      if (Math.floor(n / 3) % 2 === 0) gardenGap(m, i, seed);
      else sideStreet(m, glow, i, seed);
      shelter(m, glow, glass, i);
    } else {
      if (kind === 'metro') groundPlain(m, i, seed, style);
      else if (kind === 'credit') credit(m, i, style);
      else if (kind === 'shop') shop(m, glow, glass, i, seed, style);
      else if (kind === 'poster') poster(m, glow, i, style);
      else doorway(m, i, seed, style);
      upper(m, i, seed, kind === 'metro' || kind === 'door' ? 3.15 : kind === 'credit' ? 4.2 : 4.0, style, tint, kind === 'door');
    }
    if (i === 0) metro(m, glow, i);
    // What stands on the joints: lamps on every second one, the rest on some of the others.
    const joint = cx + HALF;
    if (Math.abs(lampX(joint) - joint) < 0.01) {
      if (i !== 0 && i !== -1) lamp(m, glow, joint);
    } else if (((i % 12) + 12) % 12 === 3 && options.fountain && kind !== 'door') bakeModel(m, options.fountain, at(joint, 0, -1.75, { sx: 0.88, sy: 0.88, sz: 0.88 }), 0x35574a);
    else if (kind === 'poster' && hash(seed, i, 51) < 0.7) bench(m, joint - 0.15, -2.05);

    // Trees: in the gardens, and at the far end of the side streets.
    if (options.tree && kind === 'shelter') {
      const garden = Math.floor(n / 3) % 2 === 0;
      const [x, z, scale] = garden ? [cx + (hash(i, 61) - 0.5) * 1.6, -4.0, 0.64 + hash(i, 62) * 0.12] : [cx + 0.7, -13, 0.6];
      const byMaterial = new Map<THREE.Material, Mesher>();
      options.tree.updateMatrixWorld(true);
      options.tree.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const material = materials.textured(mesh.material as THREE.Material);
        let own = byMaterial.get(material);
        if (!own) byMaterial.set(material, (own = new Mesher()));
        // Leaves are lit as if from all round, so that none goes black.
        own.add(mesh.geometry, at(x, 0, z, { sx: scale, sy: scale, sz: scale, yaw: hash(i, 63) * 6 }).multiply(mesh.matrixWorld), 0xffffff, { glow: 1, shade: (_x, y) => 0.58 + 0.06 * Math.min(6, y) });
      });
      for (const [material, mesher] of byMaterial) group.add(meshOf(mesher, material, `bay-${i}:tree`, 0, true));
    }

    group.add(meshOf(m, materials.solid, `bay-${i}:solid`));
    if (!glass.empty) {
      const mesh = meshOf(glass, materials.glass, `bay-${i}:glass`, 2);
      const colour = mesh.geometry.getAttribute('color');
      for (let k = 0; k < colour.count; k++) colour.setW(k, kind === 'shop' ? 0.11 : 0.16);
      group.add(mesh);
    }
    if (!glow.empty) group.add(meshOf(glow, materials.halo, `bay-${i}:halo`, 3));
    for (const child of group.children) owned.push((child as THREE.Mesh).geometry);

    const textured = (texture: THREE.Texture, w: number, h: number, x: number, y: number, z: number, name: string, transparent: boolean): THREE.Mesh => {
      const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false, transparent, depthWrite: !transparent });
      const geometry = new THREE.PlaneGeometry(w, h);
      owned.push(material, geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.position.set(x, y, z);
      mesh.renderOrder = transparent ? 1 : 0;
      group.add(mesh);
      return mesh;
    };

    // The picture's place for this bay: its long side, its middle and its depth.
    const place = kind === 'shop' ? { long: 2.45, y: 1.9, z: W + 0.2 } : kind === 'poster' ? { long: 2.7, y: 2.0, z: W + 0.09 } : kind === 'shelter' ? { long: 2.55, y: 1.95, z: -1.62 } : null;
    let framed: THREE.Mesh[] = [];
    const hang = (texture: THREE.Texture, aspect: number) => {
      if (!place) return;
      for (const old of framed) {
        group.remove(old);
        old.geometry.dispose();
      }
      const shape = Number.isFinite(aspect) && aspect > 0 ? Math.min(2.4, Math.max(0.42, aspect)) : 4 / 3;
      const w = shape >= 1 ? Math.min(place.long, 2.0 * shape) : place.long * shape;
      const h = w / shape;
      const f = new Mesher();
      const { y, z } = place;
      const [paint, thick] = kind === 'poster' ? [0x3a2c22, 0.13] : kind === 'shop' ? [0xc9a04e, 0.09] : [0x35434c, 0.11];
      kit.box(f, cx, y, z - 0.035, w + 0.06, h + 0.06, 0.04, 0xfbf6ea, { glow: 0.98 });
      for (const side of [-1, 1]) {
        kit.box(f, cx + side * (w / 2 + thick / 2), y, z, thick, h + thick * 2, 0.09, paint, { round: 0.025 });
        kit.box(f, cx, y + side * (h / 2 + thick / 2), z, w + 0.02, thick, 0.09, paint, { round: 0.025 });
      }
      if (kind === 'shop') {
        for (const side of [-1, 1]) kit.rod(f, [cx + side * w * 0.3, y + h * 0.2, z - 0.06], [cx + side * w * 0.45, 0.47, z + 0.09], 0.028, 0x8a6238);
        kit.box(f, cx, y - h / 2 - thick - 0.02, z + 0.03, w * 0.82, 0.05, 0.14, 0x8a6238);
      }
      const frame = meshOf(f, materials.solid, `bay-${i}:frame`);
      group.add(frame);
      framed = [frame, textured(texture, w, h, cx, y, z + 0.01, `bay-${i}:print`, false)];
      owned.push(frame.geometry);
    };

    const card = (texture: THREE.Texture) => {
      if (kind === 'credit') textured(texture, CARD.w, CARD.h, cx, CARD.y, W + 0.012, `bay-${i}:card`, true);
    };

    // The door's leaves and the light of the window above, which move.
    let door: Bay['door'] = () => {};
    if (kind === 'door') {
      const paint = pick(DOOR_PAINT, hash(seed, 71));
      const leaves = [-1, 1].map((side) => {
        const lw = DOOR.w / 2;
        const px = cx + side * lw;
        const mid = px - (side * lw) / 2;
        const leaf = new Mesher();
        kit.box(leaf, mid, DOOR.h / 2, W - 0.03, lw - 0.006, DOOR.h, 0.055, paint, { round: 0.012 });
        for (const [y, tall] of [[0.4, 0.52], [1.2, 0.86], [2.08, 0.6]] as const) {
          kit.box(leaf, mid, y, W + 0.005, lw - 0.2, tall, 0.03, paint, { round: 0.012, shade: () => 1.22 });
          kit.box(leaf, mid, y, W + 0.022, lw - 0.34, tall - 0.14, 0.03, paint, { round: 0.012 });
        }
        kit.turned(leaf, px - side * (lw - 0.09), 1.1, W + 0.045, [[0, 0], [0.035, 0.02], [0.035, 0.06], [0, 0.08]], 0xe0bb62, 10);
        // Lit where it hangs, turned about its hinge.
        const geometry = leaf.build().translate(-px, 0, -(W - 0.03));
        const mesh = new THREE.Mesh(geometry, materials.solid);
        mesh.name = `bay-${i}:leaf`;
        mesh.position.set(px, 0, W - 0.03);
        owned.push(geometry);
        group.add(mesh);
        return { mesh, side };
      });
      const lit = new Mesher();
      const { w, h, sill } = WINDOW;
      pane(lit, cx, sill + 0.04, w - 0.1, h - 0.08, W + 0.036, false, true, 0);
      for (const side of [-1, 1]) kit.box(lit, cx + side * w * 0.34, sill + h / 2, W + 0.04, w * 0.24, h - 0.12, 0.002, 0xfde6c0, { glow: 1 });
      kit.box(lit, cx, sill + h - 0.2, W + 0.041, w - 0.14, 0.2, 0.002, 0xf2b978, { glow: 1 });
      kit.box(lit, cx, sill + h / 2, W + 0.06, 0.06, h - 0.06, 0.02, 0x8a6a4c, { glow: 1 });
      for (const f of [0.34, 0.66]) kit.box(lit, cx, sill + h * f, W + 0.058, w - 0.1, 0.035, 0.02, 0x8a6a4c, { glow: 1 });
      const around = new Mesher({ alpha: true });
      halo(around, cx, sill + h / 2, W + 0.5, 2.0, 1.9, 0xffa445, 0.16);
      halo(around, cx, sill + h / 2, W + 0.52, 1.0, 1.1, 0xffc070, 0.04);
      halo(around, cx, 0.02, W + 1.5, 2.2, 1.7, 0xffb866, 0.5, true);
      halo(around, cx, DOOR.h + 0.25, W + 0.2, 0.8, 0.45, 0xffc27a, 0.16);
      const paneMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, transparent: true, opacity: 0 });
      const aroundMaterial = materials.halo.clone();
      aroundMaterial.opacity = 0;
      const paneMesh = meshOf(lit, paneMaterial, `bay-${i}:window`, 2);
      const aroundMesh = meshOf(around, aroundMaterial, `bay-${i}:window-light`, 4);
      owned.push(paneMaterial, aroundMaterial, paneMesh.geometry, aroundMesh.geometry);
      group.add(paneMesh, aroundMesh);
      door = (open, light) => {
        for (const { mesh, side } of leaves) mesh.rotation.y = -side * open * 1.55;
        paneMaterial.opacity = light;
        aroundMaterial.opacity = light;
        paneMesh.visible = aroundMesh.visible = light > 0.001;
      };
      door(0, 0);
    }

    // The metro's sign, in our own letters.
    if (i === 0) {
      const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
      const context = canvas?.getContext('2d');
      if (canvas && context) {
        canvas.width = 512;
        canvas.height = 192;
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        const paint = () => {
          context.fillStyle = '#f7efd6';
          context.fillRect(0, 0, 512, 192);
          context.fillStyle = '#1f4a39';
          context.font = '800 100px "Rubik Variable",system-ui,sans-serif';
          context.textBaseline = 'middle';
          context.textAlign = 'center';
          context.fillText('MÉTRO', 188, 102);
          context.fillStyle = '#5b2d86';
          context.beginPath();
          context.arc(432, 96, 62, 0, Math.PI * 2);
          context.fill();
          context.fillStyle = '#fff';
          context.font = '800 70px "Rubik Variable",system-ui,sans-serif';
          context.fillText('14', 432, 101);
          texture.needsUpdate = true;
        };
        paint();
        void document.fonts?.load('800 100px "Rubik Variable"').then(paint, () => {});
        owned.push(texture);
        textured(texture, 1.2, 0.45, cx + 1.52, 3.08, -1.82, `bay-${i}:sign`, false);
      }
    }

    return {
      index: i,
      kind,
      group,
      n,
      hang,
      card,
      door,
      dispose() {
        for (const item of owned) item.dispose();
        group.clear();
        group.removeFromParent();
      },
    };
  };

  return {
    materials,
    build,
    dispose() {
      kit.dispose();
      for (const material of materials.all()) material.dispose();
    },
  };
}
