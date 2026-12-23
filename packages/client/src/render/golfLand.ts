import * as THREE from 'three';
import { createKit, noise, type Kit } from './golfKit';

// The country round the range: a patchwork of plots, tracks and bushes, and a line of hills that closes the view.
const EARTH = 0x9a7a55;
const PATCHES = [0x8a6a45, 0xb09a64, 0x56723a, 0x7c9450, 0x8f877a, 0xa8834f] as const;
const FURROWS = [[0x7a5a3a, 0x96784e], [0x5f7d38, 0x8fa053], [0xc2a85e, 0xa48d4c]] as const;
export const HILL_RADIUS = 430;

// Clear of the range and its car park.
const outside = (x: number, z: number, pad: number) => Math.abs(x) > 47 + pad || z > 42 + pad || z < -248 - pad;

function flat(kit: Kit, x: number, z: number, w: number, d: number, y: number, colour: number, yaw = 0): void {
  const geometry = new THREE.PlaneGeometry(w, d);
  geometry.rotateX(-Math.PI / 2);
  geometry.rotateY(yaw);
  geometry.translate(x, y, z);
  kit.add(geometry, colour);
}

export function golfLand(lite: boolean): THREE.BufferGeometry {
  const kit = createKit(0.12);
  for (let i = 0; i < (lite ? 120 : 260); i++) {
    const x = (noise(i) - 0.5) * 520;
    const z = -115 + (noise(i + 1000) - 0.5) * 620;
    const r = 4 + noise(i + 2000) * 13;
    if (!outside(x, z, r)) continue;
    const patch = new THREE.CircleGeometry(r, 7);
    patch.scale(1, 0.4 + noise(i + 3) * 0.6, 1);
    patch.rotateZ(noise(i + 5) * Math.PI);
    patch.rotateX(-Math.PI / 2);
    patch.translate(x, -0.16 + (i % 5) * 0.006, z);
    kit.add(patch, PATCHES[Math.floor(noise(i + 7) * PATCHES.length)]!);
  }
  // Ploughed and planted plots in strips, each turned its own way.
  const plots: readonly (readonly [number, number, number])[] = [
    [-108, 20, 0.2], [112, -40, -0.15], [-118, -96, 1.5], [104, -150, 1.65], [-102, -212, 0.1], [128, 34, 1.4], [-70, 96, -0.2], [66, 104, 0.15],
    [-30, -316, 1.57], [70, -330, -0.1], [-150, -44, -0.3], [160, -98, 0.25], [6, 130, 1.57], [-140, -290, 0.3], [150, -250, -0.25],
  ];
  plots.forEach(([x, z, yaw], p) => {
    const pair = FURROWS[p % FURROWS.length]!;
    for (let k = -5; k <= 5; k++) flat(kit, x + Math.sin(yaw) * k * 3.4, z + Math.cos(yaw) * k * 3.4, 30 + noise(p) * 18, 2.7, -0.12, pair[(k + 6) % 2]!, yaw);
  });
  // Winding tracks across the country and straight lanes by the range.
  for (const [z0, from, to] of [[24, -300, -48], [24, 48, 300], [-118, -300, -48], [-182, 48, 300], [82, -240, 240], [-304, -240, 240]] as const) {
    for (let x = from; x < to; x += 6) {
      const here = z0 + Math.sin(x * 0.035 + z0) * 11;
      const next = z0 + Math.sin((x + 6) * 0.035 + z0) * 11;
      flat(kit, x + 3, (here + next) / 2, Math.hypot(6, next - here) + 0.6, 3.4, -0.08 + (x % 12 === 0 ? 0.004 : 0), EARTH, Math.atan2(here - next, 6));
    }
  }
  for (const x of [-82, 84]) flat(kit, x, -110, 3.6, 420, -0.07, EARTH);
  // Bushes in windbreaks and loose clumps.
  for (let i = 0; i < (lite ? 40 : 90); i++) {
    const x = (noise(i + 4000) - 0.5) * 380;
    const z = -115 + (noise(i + 5000) - 0.5) * 480;
    const row = noise(i + 6000) < 0.4;
    for (let n = 0; n < 5; n++) {
      const bx = x + (row ? n * 2.4 : (noise(i * 9 + n) - 0.5) * 9);
      const bz = z + (row ? n * 0.5 : (noise(i * 13 + n) - 0.5) * 9);
      if (!outside(bx, bz, 2)) continue;
      const r = 0.6 + noise(i + n * 31) * 1.1;
      kit.blob(r, r * (0.7 + noise(n + i) * 0.6), r, bx, r * 0.5, bz, n % 2 === 0 ? 0x3f6630 : 0x587c36);
    }
  }
  return kit.build()!;
}

// Two broken ridges all round, the nearer one lower and darker.
export function golfHills(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const colour = new THREE.Color();
  const SEGMENTS = 96;
  for (const [radius, height, hex, seed] of [[HILL_RADIUS, 20, 0x6f6a55, 11], [HILL_RADIUS + 90, 46, 0x7b7480, 29]] as const) {
    const crest = (i: number) => height * (0.45 + 0.4 * noise((i % SEGMENTS) + seed) + 0.25 * Math.sin((i % SEGMENTS) * 0.39 + seed));
    const at = (i: number, r: number, y: number) => {
      const a = (i / SEGMENTS) * Math.PI * 2;
      return [Math.sin(a) * r, y, -115 + Math.cos(a) * r];
    };
    for (let i = 0; i < SEGMENTS; i++) {
      const [a, b] = [at(i, radius - 40, -0.3), at(i + 1, radius - 40, -0.3)];
      const [c, d] = [at(i, radius, crest(i)), at(i + 1, radius, crest(i + 1))];
      for (const [p, tone] of [[a, 0.85], [b, 0.85], [d, 1.1], [a, 0.85], [d, 1.1], [c, 1.1]] as const) {
        positions.push(...p);
        colour.setHex(hex).multiplyScalar(tone * (0.9 + 0.2 * noise(i * 3 + seed)));
        colours.push(colour.r, colour.g, colour.b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// The ground to the horizon: a disc whose rim fades out, so it has no edge. Uv 1 is 14 m.
export function golfOuterGround(): THREE.BufferGeometry {
  const geometry = new THREE.RingGeometry(1, 620, 64, 10);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -0.2, -115);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const colours = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const out = Math.hypot(position.getX(i), position.getZ(i) + 115);
    colours.set([1, 1, 1, Math.min(1, Math.max(0, (620 - out) / 150))], i * 4);
    uv.setXY(i, position.getX(i) / 14, position.getZ(i) / 14);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  return geometry;
}
