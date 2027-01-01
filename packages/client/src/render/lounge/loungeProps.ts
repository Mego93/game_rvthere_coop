import * as THREE from 'three';
import type { ModelKey } from '../modelManifest';
import { roomModel } from '../palaisModels';
import { canvasTexture } from '../signTexture';
import type { Surface } from '../terminal/terminalBatch';
import { suitcase } from '../terminal/terminalGoods';
import { boundsOf, pourModel, type Pour } from '../terminal/terminalModels';
import { at, ball, panel, type Brush } from '../terminal/terminalShapes';
import { PALETTE } from '../terminal/terminalShell';
import { LOUNGE_ROOM_MODELS } from './loungeAssets';
import { piece, pour, rod, soft, turned } from './loungeKit';

// The things of the videos: the ring light, the phone and its tripod, the mirror, the buffet, the card, the trolley and the picture's corners.

type Game = ((key: ModelKey) => THREE.Object3D | null) | null;

const WHITE = 0xf4efe4;
const DARK = 0x23262b;
const O = () => new THREE.Vector3();

function torus(pen: Brush, surface: Surface, x: number, y: number, z: number, radius: number, thick: number, colour: number, scaleX = 1, scaleY = 1): void {
  pour(pen, surface, new THREE.TorusGeometry(radius, thick, 8, 32), at(x, y, z).multiply(new THREE.Matrix4().makeScale(scaleX, scaleY, 1)), colour);
}

function disc(pen: Brush, surface: Surface, x: number, y: number, z: number, radius: number, colour: number): void {
  pour(pen, surface, new THREE.CircleGeometry(radius, 32), at(x, y, z), colour);
}

export interface RingLight {
  group: THREE.Group;
  set(lit: boolean): void;
}

export const RING_HEIGHT = 1.62;

export function ringLight(p: Pour, halo: Surface): RingLight {
  const group = new THREE.Group();
  group.name = 'ring-light';
  const stand = piece(p, 'ring-stand', O(), (pen, { s }) => {
    for (const a of [0.5, 2.6, 4.7]) rod(pen, s.plain, [0, 0.28, 0], [Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3], 0.022, DARK, 8);
    rod(pen, s.plain, [0, 0.2, 0], [0, RING_HEIGHT - 0.33, 0], 0.024, DARK, 8);
    ball(pen, s.plain, 0, 0.3, 0, 0.05, DARK);
    torus(pen, s.plain, 0, RING_HEIGHT, -0.02, 0.31, 0.06, DARK);
  });
  const dim = piece(p, 'ring-dim', O(), (pen, { s }) => torus(pen, s.plain, 0, RING_HEIGHT, 0.04, 0.31, 0.04, 0xb9b4aa));
  const on = piece(p, 'ring-on', O(), (pen, { s }) => {
    torus(pen, s.glow, 0, RING_HEIGHT, 0.04, 0.31, 0.055, 0xfff6dc);
    if (halo.map) panel(pen, halo, 0, RING_HEIGHT, 0.09, 1.5, 1.5, 0, { colour: 0xffe9b0 });
  });
  group.add(stand, dim, on);
  on.visible = false;
  return {
    group,
    set(lit) {
      on.visible = lit;
      dim.visible = !lit;
    },
  };
}

// The soft patch of light round the one who is lit, on the floor and behind him.
export function lightPatch(): THREE.Mesh {
  const map = canvasTexture(128, 128, (c) => {
    const round = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [stop, alpha] of [[0, 0.9], [0.55, 0.45], [1, 0]] as const) round.addColorStop(stop, `rgba(255,236,180,${alpha})`);
    c.fillStyle = round;
    c.fillRect(0, 0, 128, 128);
  });
  const geometry = new THREE.PlaneGeometry(1, 1);
  const flat = geometry.clone().rotateX(-Math.PI / 2).scale(2, 1, 1.5).translate(0, 0.03, 0);
  const up = geometry.clone().scale(1.7, 2.5, 1).translate(0, 1.05, -0.45);
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'uv'] as const) {
    const [a, b] = [flat.getAttribute(name), up.getAttribute(name)];
    merged.setAttribute(name, new THREE.Float32BufferAttribute([...a.array, ...b.array], a.itemSize));
  }
  merged.setIndex([...flat.getIndex()!.array, ...[...up.getIndex()!.array].map((i) => i + 4)]);
  for (const g of [geometry, flat, up]) g.dispose();
  const mesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ map, color: map ? 0xffffff : 0xffecb4, transparent: true, opacity: map ? 0.55 : 0.15, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  mesh.name = 'light-patch';
  mesh.renderOrder = 4;
  mesh.visible = false;
  return mesh;
}

// The phone alone, upright, its screen towards +z.
export function phone(p: Pour): THREE.Group {
  return piece(p, 'phone', O(), (pen, { s }) => {
    soft(pen, s.plain, 0, 0, 0, 0.17, 0.3, 0.03, DARK, { radius: 0.014, smooth: 2 });
    panel(pen, s.glow, 0, 0, 0.017, 0.145, 0.26, 0, { colour: 0x8fd0e8 });
    disc(pen, s.glow, 0, 0.01, 0.019, 0.032, 0xf6d9a8);
    disc(pen, s.glow, 0, -0.095, 0.02, 0.022, 0xe2483d);
  });
}

export const TRIPOD_PHONE_HEIGHT = 1.02;

export function tripod(p: Pour): { group: THREE.Group; phone: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'tripod';
  group.add(piece(p, 'tripod-legs', O(), (pen, { s }) => {
    for (const a of [0.6, 2.54, 4.7]) rod(pen, s.plain, [0, 0.62, 0], [Math.cos(a) * 0.27, 0.01, Math.sin(a) * 0.2], 0.02, 0x3a3f46, 8);
    rod(pen, s.plain, [0, 0.55, 0], [0, TRIPOD_PHONE_HEIGHT - 0.15, 0], 0.018, 0x8b979a, 8);
    ball(pen, s.plain, 0, 0.62, 0, 0.038, DARK);
    soft(pen, s.plain, 0, TRIPOD_PHONE_HEIGHT - 0.16, 0, 0.12, 0.035, 0.06, DARK, { radius: 0.014 });
  }));
  const held = phone(p);
  held.position.y = TRIPOD_PHONE_HEIGHT;
  group.add(held);
  return { group, phone: held };
}

export function mirror(p: Pour): THREE.Group {
  return piece(p, 'mirror', O(), (pen, { s }) => {
    torus(pen, s.plain, 0, 1.28, 0, 0.5, 0.055, PALETTE.brass, 1, 1.3);
    torus(pen, s.plain, 0, 1.28, 0.01, 0.43, 0.018, 0xf2d58c, 1, 1.3);
    pour(pen, s.glow, new THREE.CircleGeometry(0.47, 32), at(0, 1.28, -0.02).multiply(new THREE.Matrix4().makeScale(1, 1.3, 1)), 0xbfdde6);
    for (const [x, w, c] of [[-0.14, 0.09, 0xe8f6fa], [0.02, 0.035, 0xe8f6fa]] as const) pour(pen, s.glow, new THREE.PlaneGeometry(w, 0.62), at(x, 1.33, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.45)), c);
    for (const side of [-1, 1]) {
      rod(pen, s.plain, [side * 0.6, 0.06, 0], [side * 0.56, 1.3, 0], 0.035, PALETTE.brass, 10);
      ball(pen, s.plain, side * 0.55, 1.3, 0, 0.06, PALETTE.brass);
      rod(pen, s.plain, [side * 0.6, 0.06, -0.22], [side * 0.6, 0.06, 0.22], 0.035, PALETTE.brass, 10);
    }
  });
}

export function dressForm(p: Pour): THREE.Group {
  return piece(p, 'dress-form', O(), (pen, { s }) => {
    turned(pen, s.plain, 0, 0, 0, [[0, 0], [0.26, 0], [0.24, 0.04], [0.07, 0.09], [0.035, 0.2], [0.03, 0.82], [0.05, 0.86], [0, 0.87]], 0x7a4a2e, 18);
    // Hips, waist, chest and neck, flattened front to back.
    const body = new THREE.LatheGeometry([[0, 0], [0.19, 0], [0.22, 0.08], [0.17, 0.24], [0.155, 0.32], [0.22, 0.52], [0.235, 0.62], [0.2, 0.7], [0.075, 0.76], [0.065, 0.82], [0, 0.83]].map(([r, h]) => new THREE.Vector2(r, h)), 24);
    pour(pen, s.plain, body, at(0, 0.82, 0).multiply(new THREE.Matrix4().makeScale(1, 1, 0.68)), 0xf0e2c6);
    turned(pen, s.plain, 0, 1.64, 0, [[0.05, 0], [0.075, 0.015], [0.045, 0.05], [0.06, 0.09], [0, 0.11]], PALETTE.brass, 14);
    // A tape measure round the shoulders.
    for (const side of [-1, 1]) rod(pen, s.plain, [side * 0.09, 1.54, 0.09], [side * 0.055, 1.08, 0.16], 0.014, 0xf2c14e, 6);
  });
}

// The card: brushed metal, the lounge's own drawing and nobody's else.
export const CARD_WIDTH = 0.45;

function brushed(c: CanvasRenderingContext2D, w: number, h: number): void {
  const metal = c.createLinearGradient(0, 0, w, h);
  for (const [stop, colour] of [[0, '#5d6670'], [0.3, '#c9d2da'], [0.45, '#77818c'], [0.68, '#e8eef2'], [1, '#6a737d']] as const) metal.addColorStop(stop, colour);
  c.fillStyle = metal;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) {
    const y = (i * 37) % h;
    c.fillStyle = i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(20,28,36,0.13)';
    c.fillRect((i * 91) % w, y, 40 + ((i * 53) % 120), 1);
  }
  c.strokeStyle = '#2a3038';
  c.lineWidth = 8;
  c.strokeRect(12, 12, w - 24, h - 24);
  // An eight-pointed star of zellige for a mark.
  c.fillStyle = '#1f6f6c';
  for (const turn of [0, Math.PI / 4]) {
    c.save();
    c.translate(w - 90, 92);
    c.rotate(turn);
    c.fillRect(-34, -34, 68, 68);
    c.restore();
  }
  c.fillStyle = '#e8c06a';
  c.beginPath();
  c.arc(w - 90, 92, 18, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#141a20';
  c.textAlign = 'left';
  c.font = '800 58px "Rubik Variable", system-ui, sans-serif';
  c.fillText('AMÉRICAIN', 36, 196);
  c.fillText('EXCÈS', 36, 258);
  c.font = '600 28px "Rubik Variable", system-ui, sans-serif';
  c.fillText('MEMBRE TRÈS LOURD', 36, h - 34);
}

export function metalCard(p: Pour): { group: THREE.Group; texture: THREE.Texture | null } {
  const map = canvasTexture(512, 326, (c) => brushed(c, 512, 326));
  const face: Surface = { key: 'card-face', kind: 'glow', map, fallback: 0xaeb8c2 };
  const h = CARD_WIDTH * (326 / 512);
  const group = piece(p, 'card', O(), (pen, { s }) => {
    soft(pen, s.plain, 0, 0, 0, CARD_WIDTH, h, 0.022, 0x9aa5b0, { radius: 0.011, smooth: 2 });
    panel(pen, face, 0, 0, 0.013, CARD_WIDTH - 0.015, h - 0.015, 0);
  });
  return { group, texture: map };
}

export function sparkle(): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 0.035 : 0.17;
    const a = (i * Math.PI) / 4;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xfff7c2, side: THREE.DoubleSide, toneMapped: false, fog: false, depthTest: false, transparent: true }));
  mesh.name = 'sparkle';
  mesh.renderOrder = 8;
  return mesh;
}

function pastries(pen: Brush, s: Pour['s'], y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    pour(pen, s.plain, new THREE.TorusGeometry(0.045, 0.028, 8, 10, Math.PI * 1.25).rotateX(-Math.PI / 2), at(Math.cos(a) * 0.085, y + 0.03, Math.sin(a) * 0.085, a), [0xd9953f, 0xc27a2c, 0xe5ad55][i % 3]);
  }
  ball(pen, s.plain, 0, y + 0.05, 0, 0.042, 0x8a4a22);
}

export const pastryPlate = (p: Pour): THREE.Group => piece(p, 'plate', O(), (pen, { s }) => {
  turned(pen, s.plain, 0, 0, 0, [[0, 0], [0.11, 0], [0.19, 0.035], [0.18, 0.045], [0.1, 0.018], [0, 0.018]], WHITE, 24);
  torus(pen, s.plain, 0, 0.042, 0, 0, 0, WHITE);
  pastries(pen, s, 0.01, 5);
});

export const morsel = (p: Pour): THREE.Group => piece(p, 'morsel', O(), (pen, { s }) => {
  pour(pen, s.plain, new THREE.TorusGeometry(0.055, 0.035, 8, 12, Math.PI * 1.3), at(0, 0, 0), 0xe0a041);
  ball(pen, s.plain, 0.02, 0.05, 0, 0.032, 0xc27a2c);
});

export const goldStar = (p: Pour): THREE.Group => piece(p, 'gold-star', O(), (pen, { s }) => {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.075 : 0.17;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  pour(pen, s.glow, new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), at(0, 0, -0.015), 0xffc93c);
});

export const thumb = (p: Pour, skin: number): THREE.Group => piece(p, 'thumb', O(), (pen, { s }) => {
  ball(pen, s.plain, 0, 0, 0, 0.055, skin, 1.25);
  pour(pen, s.plain, new THREE.CapsuleGeometry(0.028, 0.085, 4, 10), at(0, 0.08, 0), skin, 1.25);
});

// ---------- The buffet ----------

export const FOOD_COUNT = 8;
const TOP = 0.86;

export interface Buffet {
  group: THREE.Group;
  // How many are gone, and how many of those lie on the floor.
  set(eaten: number, dropped: number): void;
}

export function buffet(p: Pour, game: Game): Buffet {
  const group = new THREE.Group();
  group.name = 'buffet';
  group.add(piece(p, 'buffet-table', O(), (pen, { s }) => {
    soft(pen, s.plain, 0, TOP - 0.03, 0, 2.7, 0.06, 0.66, WHITE, { radius: 0.028, smooth: 2 });
    soft(pen, s.plain, 0, TOP - 0.2, 0.28, 2.64, 0.3, 0.06, 0x2a7d7a, { radius: 0.028, smooth: 2 });
    soft(pen, s.plain, 0, TOP - 0.34, 0.29, 2.64, 0.035, 0.07, PALETTE.brass, { radius: 0.015 });
    for (const x of [-1.2, 1.2]) for (const z of [-0.22, 0.22]) turned(pen, s.plain, x, 0, z, [[0, 0], [0.05, 0], [0.03, 0.12], [0.055, 0.45], [0.035, 0.72], [0.05, TOP - 0.05]], 0x7a4a2e, 10);
  }));

  const model = (key: ModelKey, size: number) => (pen: Brush, own: Pour, fallback: () => void) => {
    const found = game?.(key);
    if (!found) return fallback();
    const box = boundsOf(found);
    const k = size / Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    pourModel(own, found, new THREE.Matrix4().makeScale(k, k, k).multiply(at(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)), pen.group, pen.zone, { gain: 1.15 });
  };
  const room = (key: keyof typeof LOUNGE_ROOM_MODELS, size: number) => (pen: Brush, own: Pour, fallback: () => void) => {
    const found = roomModel(LOUNGE_ROOM_MODELS[key]);
    if (!found) return fallback();
    const surface: Surface = { key: `room:${key}`, kind: 'baked', map: found.map, fallback: 0xd9b27c };
    const k = size / LOUNGE_ROOM_MODELS[key].size;
    own.batch.add(pen.group, pen.zone, surface, found.geometry, { matrix: new THREE.Matrix4().makeScale(k, k, k), gain: 1.2 });
  };
  const plain = (colour: number, outline: [number, number][]) => (pen: Brush, own: Pour) => turned(pen, own.s.plain, 0, 0, 0, outline, colour, 16);
  const dome: [number, number][] = [[0, 0], [0.14, 0], [0.15, 0.08], [0.1, 0.15], [0, 0.17]];

  const makes: ((pen: Brush, own: Pour) => void)[] = [
    (pen, own) => room('cake', 0.44)(pen, own, () => plain(0xf0b6b0, dome)(pen, own)),
    (pen, own) => model('villa.fruitBowl', 0.36)(pen, own, () => plain(0xd96b3a, dome)(pen, own)),
    (pen, own) => {
      turned(pen, own.s.plain, 0, 0, 0, [[0, 0], [0.1, 0], [0.17, 0.035], [0.1, 0.015], [0, 0.015]], WHITE, 20);
      pastries(pen, own.s, 0.01, 5);
    },
    // A silver teapot.
    (pen, own) => {
      turned(pen, own.s.plain, 0, 0, 0, [[0, 0], [0.09, 0], [0.06, 0.04], [0.14, 0.14], [0.13, 0.22], [0.06, 0.28], [0.07, 0.31], [0.02, 0.35], [0.028, 0.39], [0, 0.4]], 0xd7dee4, 18);
      rod(pen, own.s.plain, [0.11, 0.13, 0], [0.24, 0.27, 0], 0.022, 0xd7dee4, 8);
      pour(pen, own.s.plain, new THREE.TorusGeometry(0.075, 0.018, 8, 16), at(-0.15, 0.17, 0), 0xd7dee4);
    },
    (pen, own) => model('villa.bread', 0.3)(pen, own, () => plain(0xc98a44, dome)(pen, own)),
    (pen, own) => room('bottles', 0.4)(pen, own, () => plain(0x3f7d52, [[0, 0], [0.06, 0], [0.06, 0.2], [0.022, 0.28], [0.022, 0.36], [0, 0.36]])(pen, own)),
    // A tagine with its pointed lid.
    (pen, own) => turned(pen, own.s.plain, 0, 0, 0, [[0, 0], [0.13, 0], [0.19, 0.07], [0.17, 0.09], [0.13, 0.14], [0.04, 0.27], [0.055, 0.31], [0, 0.33]], 0xb5532f, 20),
    // A tiered stand of little cakes.
    (pen, own) => {
      rod(pen, own.s.plain, [0, 0, 0], [0, 0.34, 0], 0.012, PALETTE.brass, 8);
      for (const [y, r, n] of [[0.04, 0.16, 6], [0.2, 0.11, 4]] as const) {
        turned(pen, own.s.plain, 0, y, 0, [[0, 0], [r, 0], [r + 0.01, 0.018], [0, 0.012]], WHITE, 18);
        for (let i = 0; i < n; i++) ball(pen, own.s.plain, Math.cos((i * 6.28) / n) * r * 0.65, y + 0.045, Math.sin((i * 6.28) / n) * r * 0.65, 0.033, [0xe27d8d, 0xf2d36b, 0x9fc37a][i % 3]);
      }
      ball(pen, own.s.plain, 0, 0.36, 0, 0.025, PALETTE.brass);
    },
  ];
  // From the middle outwards, so that what goes leaves a visible gap.
  const slots = [-0.15, 0.2, -0.82, 0.52, -0.5, 1.15, -1.16, 0.85];
  const items = makes.map((make, i) => {
    const item = piece(p, `food-${i}`, O(), make);
    item.position.set(slots[i]!, TOP, i % 2 ? 0.08 : -0.06);
    group.add(item);
    return item;
  });
  const home = items.map((item) => item.position.clone());
  let was = '';
  return {
    group,
    set(eaten, dropped) {
      if (was === `${eaten} ${dropped}`) return;
      was = `${eaten} ${dropped}`;
      const gone = Math.max(0, Math.min(FOOD_COUNT, eaten + dropped));
      items.forEach((item, i) => {
        const down = i < dropped;
        item.visible = i >= gone || down;
        item.position.copy(home[i]!);
        item.rotation.set(0, 0, 0);
        if (down) {
          item.position.set(home[i]!.x * 0.9 + 0.1, 0.09, 0.62 + (i % 3) * 0.14);
          item.rotation.set(0.2, i, 1.9);
        }
      });
    },
  };
}

// ---------- The trolley ----------

export const TROLLEY_LONG = 1.7;
const DECK = 0.34;

export function trolley(p: Pour, game: Game): THREE.Group {
  return piece(p, 'trolley', O(), (pen, own) => {
    const { s } = own;
    const model = game?.('airport.luggageTrolley');
    if (model) {
      const box = boundsOf(model);
      const [w, h, d] = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
      const round = d > w;
      const fit = new THREE.Matrix4().makeScale(TROLLEY_LONG / (round ? d : w), 1.95 / h, 0.86 / (round ? w : d));
      pourModel(own, model, fit.multiply(at(0, 0, 0, round ? Math.PI / 2 : 0)).multiply(at(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)), 'shell', 'hall', { gain: 1.15 });
    } else {
      soft(pen, s.plain, 0, DECK - 0.05, 0, TROLLEY_LONG, 0.1, 0.86, 0x8a3327, { radius: 0.045, smooth: 2 });
      for (const x of [-0.68, 0.68]) rod(pen, s.plain, [x, DECK, -0.36], [x, 1.8, -0.36], 0.03, PALETTE.brass, 8);
      rod(pen, s.plain, [-0.68, 1.8, -0.36], [0.68, 1.8, -0.36], 0.03, PALETTE.brass, 8);
    }
    suitcase(pen, s, 0.02, DECK, 0.06, 0.05, 3, true);
    suitcase(pen, s, 0.56, DECK, -0.2, Math.PI / 2 - 0.15, 6);
  });
}

// ---------- The phone's picture ----------

export const PICTURE = Object.freeze({ width: 3.2, height: 2.6, bottom: -0.1 });
const LINE = 0.055;
const ARM = 0.42;

export interface Picture {
  group: THREE.Group;
  set(x: number, seconds: number): void;
  dispose(): void;
}

export function picture(): Picture {
  const group = new THREE.Group();
  group.name = 'picture';
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false, depthTest: false, transparent: true });
  const shadow = new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0.35, toneMapped: false, fog: false, depthTest: false, transparent: true });
  // One L-shaped outline with rounded ends, for each corner.
  const ell = () => {
    const [a, w, r] = [ARM, LINE, LINE / 2];
    const s = new THREE.Shape();
    s.moveTo(0, -a + r);
    s.quadraticCurveTo(0, -a, r, -a);
    s.quadraticCurveTo(w, -a, w, -a + r);
    s.lineTo(w, -w);
    s.lineTo(a - r, -w);
    s.quadraticCurveTo(a, -w, a, -r);
    s.quadraticCurveTo(a, 0, a - r, 0);
    s.lineTo(0.09, 0);
    s.quadraticCurveTo(0, 0, 0, -0.09);
    s.closePath();
    return new THREE.ShapeGeometry(s, 6);
  };
  const [hw, top, bottom] = [PICTURE.width / 2, PICTURE.bottom + PICTURE.height, PICTURE.bottom];
  const corners: [number, number, number][] = [[-hw, top, 0], [-hw, bottom, Math.PI / 2], [hw, bottom, Math.PI], [hw, top, -Math.PI / 2]];
  const geometries = corners.map(([x, y, turn]) => ell().rotateZ(turn).translate(x, y, 0));
  const flat: number[] = [];
  const index: number[] = [];
  for (const g of geometries) {
    const base = flat.length / 3;
    flat.push(...g.getAttribute('position').array);
    index.push(...[...g.getIndex()!.array].map((i) => i + base));
    g.dispose();
  }
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
  lines.setIndex(index);
  const under = new THREE.Mesh(lines, shadow);
  under.position.set(0.02, -0.025, 0);
  const over = new THREE.Mesh(lines, white);
  over.name = 'picture-corners';
  under.renderOrder = 9;
  over.renderOrder = 10;

  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  if (canvas) Object.assign(canvas, { width: 320, height: 72 });
  const context = canvas?.getContext('2d') ?? null;
  const map = context ? new THREE.CanvasTexture(canvas!) : null;
  if (map) map.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.225), new THREE.MeshBasicMaterial({ map, color: map ? 0xffffff : 0xd9503f, toneMapped: false, fog: false, depthTest: false, transparent: true }));
  tag.name = 'picture-rec';
  tag.position.set(-hw + 0.5, top + 0.17, 0);
  tag.renderOrder = 10;
  group.add(under, over, tag);

  let shown = -1;
  return {
    group,
    set(x, seconds) {
      group.position.x = x;
      const s = Math.max(0, Math.floor(seconds));
      if (!context || !map || s === shown) return;
      shown = s;
      context.clearRect(0, 0, 320, 72);
      context.fillStyle = 'rgba(22,18,16,0.7)';
      context.beginPath();
      context.roundRect(0, 4, 320, 64, 32);
      context.fill();
      context.fillStyle = '#ff4438';
      context.beginPath();
      context.arc(36, 36, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff';
      context.textBaseline = 'middle';
      context.font = '700 40px "Rubik Variable", system-ui, sans-serif';
      context.fillText(`REC  0:${String(s).padStart(2, '0')}`, 68, 39);
      map.needsUpdate = true;
    },
    dispose() {
      for (const mesh of [under, over, tag]) mesh.geometry.dispose();
      for (const material of [white, shadow, tag.material as THREE.Material]) material.dispose();
      map?.dispose();
    },
  };
}
