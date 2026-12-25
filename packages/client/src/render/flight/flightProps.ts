import * as THREE from 'three';
import { bent, merged, turned, type Part } from '../campGeometry';
import { garmentColour, garmentGeometry } from './garments';
import type { Garment, MissingThing } from './shared';

// Parachute, blanket, rucksack, gas bottle, landing ring and name tags.

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const tube = (colour: number, points: readonly (readonly [number, number, number])[], radius: number, sides = 5): Part => bent(colour, points, radius, sides);

// A grid with smooth normals and a colour for each column.
function cloth(cols: number, rows: number, at: (u: number, w: number) => THREE.Vector3, colour: (u: number, w: number) => number): THREE.BufferGeometry {
  const position: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const tint = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      position.push(...at(i / cols, j / rows).toArray());
      colours.push(...tint.setHex(colour(i / cols, j / rows)).toArray());
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const c = a + cols + 1;
      index.push(a, c + 1, a + 1, a, c, c + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const GORES = 12;
const CANOPY = 2;

// The canopy 2 m in radius, 4 to 6 m over the feet, with its lines down to the shoulders.
export function parachuteGeometry(colour: number): THREE.BufferGeometry {
  const pale = 0xf6ead2;
  const parts: THREE.BufferGeometry[] = [];
  for (let g = 0; g < GORES; g++) {
    parts.push(
      cloth(
        4,
        8,
        (u, w) => {
          const angle = -((g + u) / GORES) * Math.PI * 2;
          const belly = Math.sin(u * Math.PI);
          const r = CANOPY * Math.cos((w * Math.PI) / 2) * (0.94 + 0.08 * belly);
          return v(Math.cos(angle) * r, 4.4 + 1.6 * Math.sin((w * Math.PI) / 2) - 0.34 * (1 - belly) * (1 - w) ** 3, Math.sin(angle) * r);
        },
        (u, w) => (u === 0 || u === 1 ? 0x7a4a36 : w > 0.82 || g % 2 === 0 ? colour : pale),
      ),
    );
  }
  const lines: Part[] = [];
  for (let g = 0; g < GORES; g++) {
    const angle = -(g / GORES) * Math.PI * 2;
    const rim = v(Math.cos(angle) * CANOPY * 0.94, 4.08, Math.sin(angle) * CANOPY * 0.94);
    const side = rim.x < 0 ? -0.14 : 0.14;
    const points: [number, number, number][] = [rim.toArray() as [number, number, number], [side, 1.22, 0]];
    lines.push(tube(0x5a4636, points, 0.009, 3));
  }
  const harness = [-1, 1].map((s) => tube(0x6b3b22, [[s * 0.14, 1.22, 0], [s * 0.15, 1.08, -0.12], [s * 0.08, 0.82, -0.15]], 0.022));
  return mergeInto([...parts, merged([...lines, ...harness])]);
}

function mergeInto(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const colour: number[] = [];
  for (const geometry of list) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    position.push(...(flat.getAttribute('position').array as Float32Array));
    normal.push(...(flat.getAttribute('normal').array as Float32Array));
    colour.push(...(flat.getAttribute('color').array as Float32Array));
    flat.dispose();
    geometry.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  return out;
}

// Round a crouching friend, open in front (-z), with a heap of it on the floor.
export function blanketGeometry(): THREE.BufferGeometry {
  const profile: [number, number][] = [[0.58, 0.015], [0.5, 0.1], [0.44, 0.28], [0.41, 0.44], [0.35, 0.57], [0.25, 0.64], [0.17, 0.66]];
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  const line = curve.getSpacedPoints(14);
  return cloth(
    40,
    14,
    (u, w) => {
      const p = line[Math.round(w * 14)]!;
      // Wrapped over the knees and open toward the face.
      const gap = 0.02 + 0.85 * w ** 5;
      const angle = -Math.PI / 2 + gap + u * (Math.PI * 2 - 2 * gap);
      const fold = 1 + 0.09 * Math.sin(u * Math.PI * 14) * (1 - w) + 0.04 * Math.sin(u * 23 + w * 9);
      return v(Math.cos(angle) * p.x * fold, p.y, Math.sin(angle) * p.x * fold * 1.1 - 0.07 * (1 - w));
    },
    (u, w) => {
      const band = Math.round(w * 14);
      if (band === 3 || band === 10) return 0xf2e2c0;
      if (band === 4 || band === 9) return 0x2f6a78;
      return Math.round(u * 40) % 10 === 0 ? 0xa3362a : 0xc4533a;
    },
  );
}

function gasParts(): Part[] {
  return [
    turned(0x3f86a8, [[0.001, 0], [0.13, 0.005], [0.17, 0.05], [0.17, 0.44], [0.13, 0.53], [0.05, 0.56], [0.001, 0.56]], 16),
    turned(0xf2e2c0, [[0.172, 0.24], [0.176, 0.26], [0.176, 0.32], [0.172, 0.34]], 16),
    turned(0xc99a4a, [[0.03, 0.55], [0.035, 0.63], [0.001, 0.64]], 8),
    { geometry: new THREE.TorusGeometry(0.1, 0.018, 6, 18).rotateX(Math.PI / 2).translate(0, 0.62, 0), colour: 0x8a6a50 },
    ...[0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2;
      return tube(0x8a6a50, [[Math.cos(a) * 0.1, 0.52, Math.sin(a) * 0.1], [Math.cos(a) * 0.1, 0.62, Math.sin(a) * 0.1]], 0.014);
    }),
  ];
}

export const gasBottleGeometry = (): THREE.BufferGeometry => merged(gasParts());

// A pack on a friend's back, +z away from it, with what is in the bag poking out of the top.
export function rucksackGeometry(bag: readonly (MissingThing | 'gas')[]): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(1, 20, 14);
  const at = body.getAttribute('position');
  const soft = (n: number) => Math.sign(n) * Math.abs(n) ** 0.65;
  for (let i = 0; i < at.count; i++) at.setXYZ(i, soft(at.getX(i)) * 0.18, soft(at.getY(i)) * 0.21, soft(at.getZ(i)) * 0.11);
  body.computeVertexNormals();
  const parts: Part[] = [
    { geometry: body, colour: 0x8a5a34 },
    { geometry: new THREE.TorusGeometry(0.15, 0.022, 6, 24).scale(1, 0.8, 1).translate(0, 0.02, 0.07), colour: 0x5a3820 },
    { geometry: new THREE.SphereGeometry(0.09, 12, 8).scale(1.3, 0.9, 0.55).translate(0, -0.07, 0.1), colour: 0xa8713f },
    ...[-1, 1].map((s) => tube(0x3f2a1a, [[s * 0.11, 0.15, -0.05], [s * 0.13, 0.22, -0.2], [s * 0.12, 0.05, -0.32], [s * 0.12, -0.17, -0.08]], 0.018)),
  ];
  const extra: THREE.BufferGeometry[] = [];
  bag.forEach((item, i) => {
    const x = bag.length === 1 ? 0 : i === 0 ? -0.09 : 0.09;
    if (item === 'gas') {
      for (const part of gasParts()) parts.push({ ...part, geometry: part.geometry.scale(0.48, 0.48, 0.48).rotateZ(-x * 2).translate(x, 0.08, 0.02) });
    } else {
      extra.push(garmentGeometry(item.garment, garmentColour(item.owner, item.garment)).scale(0.46, 0.46, 0.7).rotateZ(-x * 2.5).translate(x, 0.26, 0.01));
    }
  });
  return mergeInto([merged(parts), ...extra]);
}

// A dark rim, a bright ring in the friend's colour and a dot, lying flat.
export function ringGeometry(colour: number): THREE.BufferGeometry {
  const flat = (inner: number, outer: number, y: number, c: number): Part => ({ geometry: new THREE.RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2).translate(0, y, 0), colour: c });
  return merged([flat(0.3, 0.52, 0, 0x14101c), flat(0.34, 0.47, 0.004, colour), flat(0.47, 0.5, 0.008, 0xffffff), flat(0.001, 0.09, 0.008, 0xffffff), flat(0.09, 0.14, 0.004, 0x14101c)]);
}

export const PROGRESS_STEPS = 48;

// How far a friend has been helped up: a ring drawn clockwise from the top, a step at a time.
export function progressGeometry(): THREE.BufferGeometry {
  return new THREE.RingGeometry(0.11, 0.18, PROGRESS_STEPS, 1, Math.PI / 2).scale(-1, 1, 1);
}

export interface NameTag {
  sprite: THREE.Sprite;
  // The garment (or bottle) in the tag's left end; absent on a tag with words alone.
  model: THREE.Mesh | null;
  dispose(): void;
}

const TAG = { width: 440, height: 112 };

// Null where there is no canvas to write on, as in Node.
function words(text: string, room: boolean, ink: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = TAG.width;
  canvas.height = TAG.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = '#fbf1dc';
  context.strokeStyle = ink;
  context.lineWidth = 8;
  context.beginPath();
  context.roundRect(5, 5, TAG.width - 10, TAG.height - 10, (TAG.height - 10) / 2);
  context.fill();
  context.stroke();
  const left = room ? 128 : 24;
  context.fillStyle = '#1d1826';
  context.font = '700 46px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, left + (TAG.width - 24 - left) / 2, TAG.height / 2 + 3, TAG.width - 24 - left);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export const GARMENT_WORDS: Record<Garment, string> = { top: 'top', trousers: 'trousers', jacket: 'jacket', leftShoe: 'left shoe', rightShoe: 'right shoe', sock: 'sock', secondSock: 'other sock', scarf: 'scarf', glove: 'glove' };

export const TAG_SHAPE = TAG.width / TAG.height;

// Read through cloth and wicker: drawn over everything.
export function createNameTag(text: string, ink: string, model: THREE.BufferGeometry | null): NameTag {
  const texture = words(text, model !== null, ink);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 20;
  let mesh: THREE.Mesh | null = null;
  if (model) {
    mesh = new THREE.Mesh(model, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    mesh.renderOrder = 21;
    mesh.frustumCulled = false;
    shadeFront(model);
  }
  return {
    sprite,
    model: mesh,
    dispose() {
      texture?.dispose();
      material.dispose();
      model?.dispose();
      (mesh?.material as THREE.Material | undefined)?.dispose();
    },
  };
}

// The icon is drawn without lights, so its roundness is painted in; and its front parts come last, as nothing tests depth.
function shadeFront(geometry: THREE.BufferGeometry): void {
  const normal = geometry.getAttribute('normal');
  const colour = geometry.getAttribute('color');
  for (let i = 0; i < colour.count; i++) {
    const light = 0.55 + 0.4 * Math.max(0, normal.getZ(i)) + 0.18 * Math.max(0, normal.getY(i));
    colour.setXYZ(i, Math.min(1, colour.getX(i) * light), Math.min(1, colour.getY(i) * light), Math.min(1, colour.getZ(i) * light));
  }
  const index = geometry.index;
  if (!index) return;
  const z = geometry.getAttribute('position');
  const faces = Array.from({ length: index.count / 3 }, (_, f) => [index.getX(f * 3), index.getX(f * 3 + 1), index.getX(f * 3 + 2)]);
  faces.sort((a, b) => a.reduce((s, i) => s + z.getZ(i), 0) - b.reduce((s, i) => s + z.getZ(i), 0));
  geometry.setIndex(faces.flat());
}

