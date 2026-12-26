import * as THREE from 'three';
import { GLOW, HomewardBatch, PLAIN, createPen, disposeTree, pour, rod, sheet, soft, at } from './homewardKit';
import { lettering, lightSheet, roundedShape, softTexture } from './metroParts';

// The white platform of our own: a white floor, one curved wall lit like tiles, a bench, a hanging sign, and light that eats the far end.

export const PLATFORM = { front: -1.78, wall: -4.7, half: 12, top: 3.3 } as const;
// Low and beside the head of the one outside, so that the door's top never cuts it.
const BENCH = -2.25;
const SIGN = { x: 0.4, y: 1.7, z: -3.2 } as const;

export interface PlatformSet {
  group: THREE.Group;
  // The ceiling vault, only for the one left alone: with the train there it would show over its roof.
  vault: THREE.Group;
  name(text: string | null): void;
  breathe(seconds: number): void;
  dispose(): void;
}

const grey = (r: number, g: number, b: number) => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
const tone = (t: number) => grey(194 + 56 * t, 202 + 50 * t, 216 + 39 * t);
// Soft rounded tiles told by light alone.
const tile = (x: number, y: number) => {
  const gx = Math.abs((((x / 0.8) % 1) + 1) % 1 - 0.5) * 2;
  const gy = Math.abs((((y / 0.55) % 1) + 1) % 1 - 0.5) * 2;
  return 1 - 0.34 * Math.max(gx ** 8, gy ** 8);
};

export function createPlatformSet(): PlatformSet {
  const group = new THREE.Group();
  group.name = 'platform';
  const batch = new HomewardBatch(() => [1, 1, 1]);
  const pen = createPen(batch);
  const { front, wall, half, top } = PLATFORM;
  const wide = half * 2;

  // Floor, darker under the wall so that a figure stands out of it.
  sheet(pen, PLAIN, 120, 14, (u, v) => [-half + u * wide, 0, front - v * (front - wall - 0.5)], (u, v) => tone((0.42 - v * 0.34) * tile(u * wide, v * 2.6)));
  // The cove and the wall.
  sheet(pen, PLAIN, 150, 6, (u, v) => [-half + u * wide, 0.55 * (1 - Math.cos((v * Math.PI) / 2)), wall + 0.55 * (1 - Math.sin((v * Math.PI) / 2))], (_u, v) => tone(0.04 + 0.26 * v));
  sheet(pen, PLAIN, 180, 26, (u, v) => [-half + u * wide, 0.55 + v * (top - 0.55), wall], (u, v) => {
    const y = 0.55 + v * (top - 0.55);
    const x = -half + u * wide;
    const lamp = Math.max(0, Math.cos((x / 4.8) * Math.PI * 2)) ** 4;
    const grooves = 1 - (1 - tile(x, y)) * (1 - v) ** 0.6;
    return tone(Math.min(1, (0.28 + 0.62 * v ** 0.8 + 0.18 * lamp * (1 - v)) * grooves));
  });
  // The edge, a warm line along it and the face under it.
  soft(pen, PLAIN, 0, -0.05, front, wide, 0.11, 0.14, 0xf4f6f9, { radius: 0.05 });
  soft(pen, GLOW, 0, 0.005, front - 0.16, wide, 0.012, 0.09, 0xf3d9a4, { radius: 0.005 });
  sheet(pen, PLAIN, 4, 6, (u, v) => [-half + u * wide, -1.4 + v * 1.31, front + 0.02], (_u, v) => tone(v > 0.82 ? -0.6 : -0.95 + v * 0.8));
  // The bench.
  for (const x of [-2.9, -1.6]) rod(pen, PLAIN, [x, 0, -3.95], [x, 0.36, -3.95], 0.06, 0xaab2bd);
  soft(pen, PLAIN, BENCH, 0.42, -3.9, 2.1, 0.13, 0.5, 0xf6f1e8, { radius: 0.065 });
  soft(pen, PLAIN, BENCH, 0.78, -4.16, 2.1, 0.3, 0.1, 0xf6f1e8, { radius: 0.05 });
  soft(pen, PLAIN, BENCH, 0.355, -3.9, 2.0, 0.03, 0.42, 0xc2c9d3, { radius: 0.015 });
  // The sign's hanger and body.
  for (const x of [SIGN.x - 0.28, SIGN.x + 0.28]) rod(pen, PLAIN, [x, SIGN.y + 0.15, SIGN.z], [x, 5.6, SIGN.z], 0.012, 0x9aa2ae);
  pour(pen, PLAIN, new THREE.ExtrudeGeometry(roundedShape(-0.46, -0.17, 0.46, 0.17, 0.16), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 }), at(SIGN.x, SIGN.y, SIGN.z - 0.04), 0x3d4759);
  group.add(batch.group('platform-set'));

  const vaultBatch = new HomewardBatch(() => [1, 1, 1]);
  const under = createPen(vaultBatch);
  // Where the train stood: pale, with its two rails, so that nothing dark is left below him.
  sheet(under, PLAIN, 2, 8, (u, v) => [-half + u * wide, -4.5 + v * 3.1, front + 0.03], (_u, v) => tone(-0.3 - v * 0.6));
  for (const y of [-0.72, -0.98]) rod(under, PLAIN, [-half, y, front + 0.1], [half, y, front + 0.1], 0.028, 0xeef2f7);
  sheet(under, PLAIN, 60, 16, (u, v) => [-half + u * wide, top + 3.4 * Math.sin((v * Math.PI) / 2), wall + 4.2 * (1 - Math.cos((v * Math.PI) / 2))], (_u, v) => tone(Math.min(1, 0.9 + v * 0.3)));
  const vault = vaultBatch.group('platform-vault');
  vault.name = 'vault';
  vault.visible = false;
  group.add(vault);

  const textures: THREE.Texture[] = [];
  const word = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.32), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, visible: false }));
  word.name = 'sign';
  word.position.set(SIGN.x, SIGN.y, SIGN.z + 0.05);
  group.add(word);

  const round = softTexture((u, v) => Math.max(0, 1 - Math.hypot(u * 2 - 1, v * 2 - 1)) ** 1.3);
  // Fades on every side, so that the light never shows an edge.
  const ramp = softTexture((u, v) => u ** 1.6 * Math.min(1, (1 - Math.abs(v * 2 - 1)) * 1.8) ** 1.5);
  const shade = softTexture((_u, v) => v ** 2);
  textures.push(round, ramp, shade);
  // The wall's shadow on the floor and the bench's, which make it a place.
  const foot = new THREE.Mesh(new THREE.PlaneGeometry(wide, 0.9).rotateX(-Math.PI / 2), lightSheet(shade, 0x56627a, 0.5, false));
  foot.name = 'wall-shadow';
  foot.position.set(0, 0.006, wall + 0.55 + 0.42);
  const bench = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1).rotateX(-Math.PI / 2), lightSheet(round, 0x3f4a63, 0.85, false));
  bench.name = 'bench-shadow';
  bench.position.set(BENCH, 0.01, -3.85);
  group.add(foot, bench);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(9, 7.5), lightSheet(ramp, 0xfff8ee, 0.95));
  far.name = 'far-light';
  far.position.set(6, 1.7, -3.0);
  const bloomGeometry = new THREE.PlaneGeometry(6, 4.5);
  const bloom = new THREE.Mesh(bloomGeometry, lightSheet(round, 0xfff2dc, 0.3));
  bloom.name = 'platform-bloom';
  bloom.position.set(3.6, 1.5, -3.1);
  group.add(far, bloom);

  let shown: string | null = null;
  let clock = 0;
  return {
    group,
    vault,
    name(text) {
      if (text === shown) return;
      shown = text;
      const paint = word.material;
      paint.map?.dispose();
      paint.map = text ? lettering(text, '#fdfaf2', 368, 128) : null;
      paint.visible = paint.map !== null;
      paint.needsUpdate = true;
      word.userData.name = text;
    },
    breathe(seconds) {
      clock += seconds;
      bloom.material.opacity = 0.28 + 0.07 * Math.sin(clock * 1.1);
      far.material.opacity = 0.9 + 0.08 * Math.sin(clock * 0.7 + 1);
    },
    dispose() {
      word.material.map?.dispose();
      disposeTree(group);
      for (const t of textures) t.dispose();
      group.clear();
    },
  };
}

