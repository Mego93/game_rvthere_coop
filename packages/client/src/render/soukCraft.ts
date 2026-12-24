import * as THREE from 'three';
import { DYES, lantern, pick, type Souk } from './soukGoods';

const STRAW = [0xd9b36a, 0xc89c54, 0xe8cc8c, 0xb88a48] as const;
export const DOOR_WOOD = [0x8a3f26, 0x743220, 0x96502c] as const;
const IRON = 0x221a14;

// A flat woven dish: coils of straw with a dyed ring.
export function wovenPlate(souk: Souk, x: number, y: number, z: number, r: number, dye: number, high = 0.07): void {
  const { kit } = souk;
  kit.turned('fabric', STRAW[0], [[0.01, high * 0.2], [r * 0.32, high * 0.2]], x, y, z, 10);
  kit.turned('fabric', dye, [[r * 0.32, high * 0.2], [r * 0.5, high * 0.25]], x, y, z, 10);
  kit.turned('fabric', STRAW[2], [[r * 0.5, high * 0.25], [r * 0.78, high * 0.45]], x, y, z, 10);
  kit.turned('fabric', STRAW[1], [[r * 0.78, high * 0.45], [r, high], [r * 0.94, high * 0.4], [r * 0.5, 0]], x, y, z, 10);
}

// A tall lidded basket with a pointed cover.
export function conicalBasket(souk: Souk, x: number, y: number, z: number, r: number, tone: number, dye: number): void {
  const { kit } = souk;
  kit.turned('fabric', STRAW[tone % STRAW.length]!, [[0.01, 0], [r * 0.85, 0], [r, r * 1.1], [r * 0.96, r * 1.5]], x, y, z, 10);
  kit.turned('fabric', dye, [[r * 1.02, r * 1.5], [r * 1.05, r * 1.72]], x, y, z, 10);
  kit.turned('fabric', STRAW[(tone + 1) % STRAW.length]!, [[r * 1.08, r * 1.72], [r * 0.5, r * 2.3], [r * 0.16, r * 2.9], [r * 0.22, r * 3.05], [0.01, r * 3.2]], x, y, z, 10);
}

export function hat(souk: Souk, x: number, y: number, z: number, tone: number, band: number): void {
  const { kit } = souk;
  kit.turned('fabric', STRAW[tone % STRAW.length]!, [[0.21, 0], [0.11, 0.025]], x, y, z, 10);
  kit.turned('fabric', band, [[0.11, 0.025], [0.105, 0.065]], x, y, z, 10);
  kit.turned('fabric', STRAW[tone % STRAW.length]!, [[0.105, 0.065], [0.085, 0.14], [0.01, 0.15]], x, y, z, 10);
}

export function stool(souk: Souk, x: number, y: number, z: number): void {
  const { kit } = souk;
  kit.cylinder('wood', 0xc08a50, 0.17, 0.17, 0.05, x, y + 0.48, z, 12);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.6;
    kit.rod('metal', IRON, [x + Math.cos(a) * 0.16, y, z + Math.sin(a) * 0.16], [x + Math.cos(a) * 0.1, y + 0.49, z + Math.sin(a) * 0.1], 0.014);
  }
}

// A patterned shopping bag hung by its handles from y.
export function hangingBag(souk: Souk, x: number, y: number, z: number, w: number, tone: number, dye: number): void {
  const { kit } = souk;
  const h = w * 0.78;
  const top = y - w * 0.4;
  for (const side of [-0.22, 0.22]) {
    kit.rod('wood', 0x8a5a30, [x + side * w, top - 0.02, z], [x + side * w * 0.5, y, z], 0.009);
  }
  kit.add('fabric', new THREE.BoxGeometry(w, h, 0.07), tone, x, top - h / 2, z);
  for (const k of [0.3, 0.62]) kit.box('fabric', dye, w + 0.006, h * 0.13, 0.076, x, top - h * k - h * 0.065, z);
}

export function bagRow(souk: Souk, x0: number, x1: number, y: number, z: number, random: () => number): void {
  const n = Math.max(1, Math.floor((x1 - x0) / 0.34));
  souk.kit.rod('metal', IRON, [x0, y, z], [x1, y, z], 0.012);
  for (let i = 0; i < n; i++) hangingBag(souk, x0 + ((i + 0.5) * (x1 - x0)) / n, y, z, 0.28, pick([...STRAW, ...DYES], random), pick(DYES, random));
}

// What a basket seller adds to a stall, about its middle: plates and hats up the posts, straw shades under the canvas, lidded baskets beneath its ends.
export function basketHeap(souk: Souk, w: number, d: number, random: () => number): void {
  const { kit } = souk;
  kit.softly(() => {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        kit.with(side * (w / 2 - 0.04), 1.05 + i * 0.42, d / 2 - 0.11, Math.PI, () => {
          if (i === 1) kit.with(0, 0, 0, 0, () => hat(souk, 0, 0, 0.02, i + (side > 0 ? 1 : 0), pick(DYES, random)));
          kit.add('fabric', new THREE.CircleGeometry(0.17, 12), STRAW[(i + 2) % 4]!, 0, 0, 0.02);
          kit.add('fabric', new THREE.RingGeometry(0.06, 0.105, 12), pick(DYES, random), 0, 0, 0.026);
        });
      }
      const x = side * (w / 2 - 0.3);
      kit.turned('glow', 0xffcf80, [[0.19, 0], [0.16, 0.07], [0.05, 0.19], [0.01, 0.2]], x, 1.95, -d * 0.42, 9);
      kit.turned('fabric', STRAW[1], [[0.22, -0.01], [0.19, 0.02]], x, 1.95, -d * 0.42, 9);
      kit.rod('metal', IRON, [x, 2.15, -d * 0.42], [x, 2.5, -d * 0.42], 0.006);
    }
  });
  for (let i = 0; i < 2; i++) conicalBasket(souk, -w / 2 + 0.22 + i * 0.26, 0.74, d * 0.36, 0.09 + random() * 0.03, i, pick(DYES, random));
}

// The three-armed street lamp of the squares.
export function streetLamp(souk: Souk, x: number, y: number, z: number): void {
  const { kit } = souk;
  kit.with(x, y, z, 0, () => {
    kit.cylinder('metal', 0x8a7a44, 0.045, 0.075, 5.6, 0, 0, 0, 8);
    for (let i = 0; i < 3; i++) {
      kit.with(0, 0, 0, (i * Math.PI * 2) / 3, () => {
        kit.rod('metal', 0x8a7a44, [0, 5.25, 0], [0.75, 5.75, 0], 0.028);
        kit.add('metal', new THREE.TorusGeometry(0.14, 0.014, 4, 10, 4.4), 0x8a7a44, 0.25, 5.28, 0);
        kit.turned('metal', 0x8a7a44, [[0.01, 0.16], [0.14, 0.12], [0.17, 0.02]], 0.8, 5.7, 0, 9);
        kit.add('glow', new THREE.SphereGeometry(0.13, 9, 7), 0xffc25a, 0.8, 5.7, 0);
      });
    }
    lantern(souk, 0, 6.2, 0, 0.6, 1, 1);
  });
}

// One leaf of a panelled wooden door, hinged at its local origin and running towards +x.
export function doorLeaf(souk: Souk, w: number, h: number, wood: number): void {
  const { kit } = souk;
  kit.box('wood', wood, w, h, 0.045, w / 2, 0, 0);
  for (const [y0, y1] of [[0.1, 0.36], [0.4, 0.68], [0.72, 0.94]] as const) {
    for (const face of [-1, 1]) kit.box('wood', new THREE.Color(wood).multiplyScalar(1.35).getHex(), w - 0.13, (y1 - y0) * h, 0.014, w / 2, y0 * h, face * 0.028, 0.006);
  }
  kit.add('metal', new THREE.SphereGeometry(0.022, 6, 5), 0xd9ae58, w - 0.07, h * 0.5, 0.05);
}

// Above a shop door: the carved lintel with its scallops, and a wrought-iron transom over it.
export function carvedLintel(souk: Souk, x: number, y: number, w: number, wood: number): void {
  const { kit } = souk;
  const shape = new THREE.Shape();
  const half = w / 2 + 0.1;
  const scallops = 7;
  shape.moveTo(-half, -0.3);
  for (let i = 0; i < scallops; i++) {
    const x1 = -half + 0.14 + ((i + 1) * (2 * half - 0.28)) / scallops;
    const mid = x1 - (half - 0.14) / scallops;
    const lift = 0.2 * (1 - (mid / half) ** 2);
    shape.quadraticCurveTo(mid, -0.3 + lift + 0.11, x1, -0.3 + 0.2 * (1 - (x1 / half) ** 2));
  }
  shape.lineTo(half, -0.3);
  shape.lineTo(half, 0.08);
  shape.lineTo(-half, 0.08);
  const body = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false, curveSegments: 5 });
  kit.add('wood', body, wood, x, y, -0.03);
  kit.box('wood', new THREE.Color(wood).multiplyScalar(1.4).getHex(), w + 0.3, 0.06, 0.13, x, y + 0.08, 0.02, 0.012);
  // The transom: a dark pane behind iron curls.
  kit.panel('plain', 0x1a100a, w, 0.34, x, y + 0.14, 0.008);
  kit.panel('glow', 0x6a3a18, w - 0.1, 0.27, x, y + 0.175, 0.012);
  const curls = Math.max(3, Math.round(w / 0.24));
  for (let i = 0; i < curls; i++) {
    const cx = x - w / 2 + ((i + 0.5) * w) / curls;
    if (!kit.lite) for (const [cy, turn] of [[0.23, 0.5], [0.385, 3.6]] as const) kit.add('metal', new THREE.TorusGeometry(0.065, 0.009, 3, 7, 4.6), IRON, cx, y + cy, 0.028, new THREE.Euler(0, 0, turn + (i % 2) * Math.PI));
    kit.box('metal', IRON, 0.014, 0.34, 0.014, cx + w / curls / 2, y + 0.14, 0.026);
  }
  for (const k of [0.14, 0.47]) kit.box('wood', wood, w + 0.08, 0.04, 0.05, x, y + k, 0.02);
}

// A little tiled wooden roof over a doorway, well over head height.
export function tiledCanopy(souk: Souk, x: number, y: number, w: number): void {
  const { kit } = souk;
  const out = 0.5;
  kit.softly(() => {
    kit.add('wood', new THREE.BoxGeometry(w + 0.4, 0.05, out * 1.1), 0x5a2e1c, x, y + 0.14, out / 2, new THREE.Euler(0.45, 0, 0));
    for (let i = 0; i < Math.floor((w + 0.3) / 0.13); i++) {
      const px = x - (w + 0.3) / 2 + 0.065 + i * 0.13;
      kit.add('plain', new THREE.CylinderGeometry(0.06, 0.06, out * 1.12, 6, 1, true, -Math.PI / 2, Math.PI), i % 3 ? 0x2f6a55 : 0x3d8062, px, y + 0.175, out / 2, new THREE.Euler(Math.PI / 2 + 0.45, 0, 0));
      kit.box('wood', 0x6f3a22, 0.07, 0.11, 0.025, px, y - 0.2, out - 0.01);
    }
    kit.box('wood', 0x8a4a2a, w + 0.4, 0.09, 0.05, x, y - 0.11, out - 0.02);
    for (const side of [-1, 1]) kit.rod('wood', 0x5a2e1c, [x + side * (w / 2 + 0.12), y - 0.25, 0.01], [x + side * (w / 2 + 0.12), y - 0.02, out - 0.07], 0.035);
  });
}

export function acUnit(souk: Souk, x: number, y: number): void {
  const { kit } = souk;
  kit.box('plain', 0xcfccc2, 0.72, 0.46, 0.24, x, y, 0.13, 0.04);
  kit.add('metal', new THREE.CircleGeometry(0.17, 12), 0x55585c, x - 0.12, y + 0.23, 0.253);
  for (let i = 0; i < 4; i++) kit.box('plain', 0x6a6a66, 0.18, 0.018, 0.01, x + 0.22, y + 0.1 + i * 0.08, 0.252);
  kit.rod('metal', 0x2a2a2a, [x + 0.3, y, 0.06], [x + 0.42, y - 0.8, 0.03], 0.012);
}

// An iron grille bowed out from an upstairs window.
export function grille(souk: Souk, x: number, y: number, w: number, h: number): void {
  const { kit } = souk;
  for (let i = 0; i <= 5; i++) kit.box('metal', IRON, 0.018, h, 0.018, x - w / 2 + (i * w) / 5, y, 0.14);
  for (const k of [0, 0.5, 1]) {
    kit.box('metal', IRON, w + 0.02, 0.024, 0.024, x, y + k * (h - 0.024), 0.14);
    for (const side of [-1, 1]) kit.box('metal', IRON, 0.018, 0.018, 0.14, x + (side * w) / 2, y + k * (h - 0.024), 0.07);
  }
  for (const side of kit.lite ? [] : [-1, 1]) kit.add('metal', new THREE.TorusGeometry(0.09, 0.01, 4, 10, 4.6), IRON, x + side * w * 0.2, y + h * 0.5, 0.145, new THREE.Euler(0, 0, side * 1.2));
}

// A round sign hung out from the wall on a bracket, above head height.
export function hangingSign(souk: Souk, x: number, y: number, tile: string): void {
  const { kit } = souk;
  kit.softly(() => {
    kit.rod('metal', IRON, [x, y + 0.42, 0], [x, y + 0.42, 0.55], 0.016);
    for (const z of [0.14, 0.44]) kit.rod('metal', IRON, [x, y + 0.42, z], [x, y + 0.22, z], 0.006);
    kit.add('wood', new THREE.CylinderGeometry(0.27, 0.27, 0.04, 20), 0x6f3a22, x, y, 0.29, new THREE.Euler(0, 0, Math.PI / 2));
    for (const side of [-1, 1]) kit.add('art', new THREE.PlaneGeometry(0.46, 0.14), 0xffffff, x + side * 0.023, y, 0.29, new THREE.Euler(0, (side * Math.PI) / 2, 0), tile);
    for (const side of [-1, 1]) kit.add('metal', new THREE.RingGeometry(0.22, 0.245, 20), 0xd9ae58, x + side * 0.022, y, 0.29, new THREE.Euler(0, (side * Math.PI) / 2, 0));
  });
}

// A woven lamp glowing warm, hung with its top at y.
export function wovenLamp(souk: Souk, x: number, y: number, z: number, size: number): void {
  const { kit } = souk;
  kit.softly(() => {
    kit.turned('glow', 0xffb85a, [[0.1, 0], [0.42, 0.14], [0.5, 0.36], [0.4, 0.55], [0.16, 0.66]], x, y - size * 0.66, z, 12, size);
    for (const [r, h] of kit.lite ? [] : ([[0.29, 0.07], [0.475, 0.22], [0.52, 0.36], [0.47, 0.46], [0.31, 0.6]] as const)) kit.add('fabric', new THREE.TorusGeometry(r * size, size * 0.022, 3, 12), STRAW[1], x, y - size * 0.66 + h * size, z, new THREE.Euler(Math.PI / 2, 0, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      kit.rod('fabric', STRAW[3], [x + Math.cos(a) * size * 0.12, y - size * 0.66, z + Math.sin(a) * size * 0.12], [x + Math.cos(a) * size * 0.53, y - size * 0.3, z + Math.sin(a) * size * 0.53], size * 0.014);
      kit.rod('fabric', STRAW[3], [x + Math.cos(a) * size * 0.53, y - size * 0.3, z + Math.sin(a) * size * 0.53], [x + Math.cos(a) * size * 0.16, y, z + Math.sin(a) * size * 0.16], size * 0.014);
    }
  });
}

// An old olive tree: a leaning trunk and clumps of grey-green leaves.
export function olive(souk: Souk, x: number, y: number, z: number, size: number, random: () => number): void {
  const { kit } = souk;
  kit.with(x, y, z, random() * 6, () => kit.softly(() => {
    kit.rod('wood', 0x6a5a44, [0, 0, 0], [0.3 * size, 2 * size, 0], 0.22 * size);
    for (const [a, b, c] of [[0.9, 3, 0.4], [-0.5, 3.2, -0.3], [0.2, 3.7, 0.7]] as const) {
      kit.rod('wood', 0x6a5a44, [0.3 * size, 2 * size, 0], [a * size, b * size, c * size], 0.09 * size);
      for (let i = 0; i < 5; i++) {
        const clump = new THREE.IcosahedronGeometry((0.55 + random() * 0.35) * size, souk.kit.lite ? 0 : 1);
        const at = clump.getAttribute('position');
        for (let k = 0; k < at.count; k++) {
          const s = 1 + 0.28 * Math.sin(at.getX(k) * 23 + at.getY(k) * 31 + at.getZ(k) * 17);
          at.setXYZ(k, at.getX(k) * s, at.getY(k) * s * 0.72, at.getZ(k) * s);
        }
        clump.computeVertexNormals();
        kit.add('plain', clump, pick([0x6a7a48, 0x7d8a5a, 0x566638], random), a * size + (random() - 0.5) * 1.5 * size, b * size + (random() - 0.3) * 0.8 * size, c * size + (random() - 0.5) * 1.5 * size);
      }
    }
  }));
}

const SANDSTONE = 0xd9a070;

// The great minaret: the landmark one steers by. Its foot is at (x, y, z), its faces square to the map.
export function minaret(souk: Souk, x: number, y: number, z: number): void {
  const { kit } = souk;
  const W = 10.4;
  const H = 46;
  const arch = (w: number, h: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(-w / 2, h - w * 0.62);
    shape.absarc(0, h - w * 0.62, w / 2, Math.PI, 0, true);
    shape.lineTo(w / 2, 0);
    return new THREE.ShapeGeometry(shape, 6);
  };
  // Window rows: scalloped frames standing proud round dark openings.
  const windows = (half: number, level: number, count: number, w: number, h: number) => {
    for (let i = 0; i < count; i++) {
      const u = (i - (count - 1) / 2) * w * 1.7;
      kit.add('stone', arch(w * 1.45, h * 1.28), 0xf0c89a, u, level - h * 0.1, half + 0.03);
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI;
        kit.add('stone', new THREE.CircleGeometry(w * 0.17, 8), 0xf0c89a, u + Math.cos(a) * w * 0.72, level + h * 1.18 - w * 0.9 + Math.sin(a) * w * 0.72, half + 0.035);
      }
      kit.add('plain', arch(w, h), 0x4a2a1c, u, level, half + 0.05);
      if (i % 2 === 0) kit.add('glow', arch(w * 0.55, h * 0.7), 0xffb050, u, level, half + 0.07);
    }
  };
  const merlons = (half: number, level: number, size: number) => {
    for (let u = -half + size / 2; u < half; u += size * 1.3) {
      kit.box('stone', SANDSTONE, size, size * 0.55, 0.35, u, level, half - 0.2);
      kit.box('stone', SANDSTONE, size * 0.6, size * 0.35, 0.35, u, level + size * 0.55, half - 0.2);
      kit.box('stone', SANDSTONE, size * 0.25, size * 0.3, 0.35, u, level + size * 0.9, half - 0.2);
    }
  };
  const band = (half: number, level: number, h: number) => {
    const step = h * 0.8;
    for (let u = -half + step / 2; u < half; u += step) kit.add('art', new THREE.PlaneGeometry(step, h), 0xc8fff0, u, level + h / 2, half + 0.06, undefined, 'zellige1');
  };
  kit.with(x, y, z, 0, () => {
    // The foot, down to the ground outside the walls.
    kit.box('stone', SANDSTONE, W, y + 1.6, W, 0, -y - 1.6, 0);
    kit.box('stone', SANDSTONE, W, H, W, 0, 0, 0, 0.15);
    for (const side of [0, 1, 2, 3]) {
      kit.with(0, 0, 0, (side * Math.PI) / 2, () => {
        windows(W / 2, 14 + (side % 2) * 4, 2, 1, 2.4);
        windows(W / 2, 24 + (side % 2) * 3, 3, 0.95, 2.2);
        windows(W / 2, 34.5, 4, 1.15, 3);
        for (const level of [32.8, 40.2]) kit.box('stone', 0xf0c89a, W + 0.1, 0.25, 0.2, 0, level, W / 2);
        band(W / 2, 43, 2.4);
        merlons(W / 2 + 0.1, H, 1.2);
        windows(2.95, H + 2.5, 2, 0.75, 2.2);
        band(2.95, H + 8, 1.4);
        merlons(3.05, H + 9.6, 0.7);
      });
    }
    kit.box('stone', SANDSTONE, 5.9, 9.6, 5.9, 0, H, 0, 0.1);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      kit.add('stone', new THREE.SphereGeometry(1.95, 6, 6, 0, Math.PI / 9, 0, Math.PI / 2), i % 2 ? 0xe8b080 : 0xd09060, 0, H + 9.8, 0, new THREE.Euler(0, a, 0));
    }
    for (const [r, h] of [[0.75, 12.4], [0.55, 13.6], [0.38, 14.6]] as const) kit.add('metal', new THREE.SphereGeometry(r, 12, 9), 0xffd060, 0, H + h, 0);
    kit.cylinder('metal', 0xffd060, 0.09, 0.09, 4, 0, H + 11.6, 0, 6);
  });
}
