import * as THREE from 'three';
import { GLOW, HomewardBatch, PLAIN, at, createPen, disposeTree, pour, rod, sheet, soft, type Brush, type LightFn, type Surface } from './homewardKit';
import { ROUND, flat, lightSheet, roundedPath, roundedShape, softTexture } from './metroParts';

// The carriage of Line 14 seen from the side with its near wall cut away, and the tunnel behind it.

export const CARRIAGE = { half: 6.45, far: -1.6, near: 1.0, ceiling: 2.92, door: 0.95, doorTop: 2.15 } as const;
export const WINDOW_AT = [2.05, 3.55, 5.05] as const;
const WINDOW = { wide: 1.2, low: 0.95, high: 2.02, round: 0.32 } as const;
const RAIL = { y: 2.42, z: -0.62 } as const;
const PALETTE = { wall: 0xe6dfd2, low: 0x8d9ea4, trim: 0xbcc4c9, metal: 0xd4d8dc, seat: 0xb85a41, seatDark: 0x8f4433, mustard: 0xd39a45, body: 0xc9d2d6, under: 0x2b303a, leaf: 0x93a8ad, seal: 0x333a44 } as const;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const light: LightFn = (p, n) => {
  let l = 0.66 + 0.3 * clamp(p.y / 2.7) + 0.2 * Math.exp(-((p.y - 2.75) ** 2) / 0.18);
  if (n.y > 0.6) l += 0.1;
  if (n.y < -0.6) l += 0.05;
  l *= 0.84 + 0.16 * clamp(p.y / 0.35);
  if (p.y < -0.05) l = 0.55 + 0.25 * clamp((p.y + 1.4) / 1.4);
  return [l * 1.03, l, l * 0.95];
};

export interface Carriage {
  group: THREE.Group;
  doors: THREE.Group[];
  // Bright white over every window, for the train that leaves.
  blinds: THREE.Group;
  swing(angle: number): void;
  // 0 the first light, 1 the last: cooler and dimmer.
  dim(k: number): void;
  dispose(): void;
}

function windowHoles(shape: THREE.Shape, xs: readonly number[]): THREE.Shape {
  for (const x of xs) shape.holes.push(roundedPath(new THREE.Path(), x - WINDOW.wide / 2, WINDOW.low, x + WINDOW.wide / 2, WINDOW.high, WINDOW.round));
  return shape;
}

function ringShape(x0: number, y0: number, x1: number, y1: number, r: number, thick: number): THREE.Shape {
  const outer = roundedShape(x0 - thick, y0 - thick, x1 + thick, y1 + thick, r + thick);
  outer.holes.push(roundedPath(new THREE.Path(), x0, y0, x1, y1, r));
  return outer;
}

const extrude = (shape: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 8 });

// One stretch of far wall from x0 to x1 with its windows, their frames and the lower panel.
function farWall(pen: Brush, x0: number, x1: number, windows: readonly number[]): void {
  const { far } = CARRIAGE;
  pour(pen, PLAIN, flat(windowHoles(roundedShape(x0, 0, x1, 2.62, 0.01), windows)), at(0, 0, far), PALETTE.wall);
  pour(pen, PLAIN, flat(roundedShape(x0, 0, x1, 0.82, 0.01)), at(0, 0, far + 0.012), PALETTE.low);
  soft(pen, PLAIN, (x0 + x1) / 2, 0.84, far + 0.02, x1 - x0, 0.05, 0.05, PALETTE.trim, { radius: 0.022 });
  for (const x of windows) pour(pen, PLAIN, extrude(ringShape(x - WINDOW.wide / 2, WINDOW.low, x + WINDOW.wide / 2, WINDOW.high, WINDOW.round, 0.06), 0.03), at(0, 0, far), PALETTE.metal);
}

function bench(pen: Brush, x0: number, x1: number): void {
  const middle = (x0 + x1) / 2;
  const wide = x1 - x0;
  soft(pen, PLAIN, middle, 0.16, -1.42, wide - 0.2, 0.26, 0.28, PALETTE.under, { radius: 0.08 });
  const seats = Math.max(1, Math.round(wide / 0.72));
  const each = wide / seats;
  for (let i = 0; i < seats; i++) {
    const x = x0 + each * (i + 0.5);
    const colour = i % 3 === 1 ? PALETTE.mustard : PALETTE.seat;
    soft(pen, PLAIN, x, 0.36, -1.32, each - 0.035, 0.17, 0.48, colour, { radius: 0.08, smooth: 3 });
    soft(pen, PLAIN, x, 0.68, -1.53, each - 0.035, 0.46, 0.13, colour, { radius: 0.064, smooth: 3 });
  }
  for (const x of [x0, x1]) soft(pen, PLAIN, x, 0.52, -1.34, 0.08, 0.46, 0.46, PALETTE.metal, { radius: 0.04 });
}

export function createCarriage(): Carriage {
  const group = new THREE.Group();
  group.name = 'carriage';
  const textures: THREE.Texture[] = [];
  const batch = new HomewardBatch(light);
  const pen = createPen(batch);
  const { half, far, near, ceiling, door, doorTop } = CARRIAGE;
  const length = half * 2;

  // Floor with a soft pattern of rounded dots.
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const spot = Math.min(Math.hypot(i - 8, j - 8), Math.hypot(i - 24, j - 24));
      const v = Math.round(214 + 41 * clamp((7 - spot) / 2));
      pixels.set([v, v, v, 255], (j * size + i) * 4);
    }
  }
  const pattern = new THREE.DataTexture(pixels, size, size);
  pattern.colorSpace = THREE.SRGBColorSpace;
  pattern.wrapS = pattern.wrapT = THREE.RepeatWrapping;
  pattern.magFilter = THREE.LinearFilter;
  pattern.minFilter = THREE.LinearMipmapLinearFilter;
  pattern.generateMipmaps = true;
  pattern.repeat.set(length / 0.5, (near - far) / 0.5);
  pattern.needsUpdate = true;
  textures.push(pattern);
  const floor: Surface = { key: 'floor', kind: 'baked', map: pattern };
  sheet(pen, floor, 60, 8, (u, v) => [-half + u * length, 0, near - v * (near - far)], (_u, v) => (v > 0.8 ? 0x6d6668 : 0x857d7c));
  soft(pen, PLAIN, 0, 0.004, -0.55, length, 0.006, 0.07, 0xc9a86a, { radius: 0.003 });

  // Far wall, in two halves about the door, the lintel, and the next carriages beyond.
  farWall(pen, -half, -door, WINDOW_AT.map((x) => -x));
  farWall(pen, door, half, [...WINDOW_AT]);
  pour(pen, PLAIN, flat(roundedShape(-door, doorTop, door, 2.62, 0.01)), at(0, 0, far), PALETTE.wall);
  pour(pen, PLAIN, extrude(ringShape(-door, -0.3, door, doorTop, 0.22, 0.09), 0.05), at(0, 0, far), PALETTE.metal);
  soft(pen, PLAIN, 0, -0.02, far + 0.02, door * 2 + 0.2, 0.05, 0.16, PALETTE.trim, { radius: 0.02 });

  // Benches, poles and the rails the handles hang from.
  for (const s of [-1, 1]) {
    for (const [a, b] of [[1.25, 4.2], [4.62, 6.15]] as const) bench(pen, Math.min(a * s, b * s), Math.max(a * s, b * s));
    for (const x of [1.15, 4.41]) {
      rod(pen, PLAIN, [x * s, 0, -0.95], [x * s, ceiling, -0.95], 0.028, PALETTE.metal, 10);
      for (const y of [0.02, 2.86]) soft(pen, PLAIN, x * s, y, -0.95, 0.11, 0.05, 0.11, PALETTE.trim, { radius: 0.025 });
      rod(pen, PLAIN, [x * s, RAIL.y, -0.95], [x * s, RAIL.y, RAIL.z], 0.016, PALETTE.metal);
    }
    rod(pen, PLAIN, [1.15 * s, RAIL.y, RAIL.z], [6.2 * s, RAIL.y, RAIL.z], 0.022, PALETTE.metal);
    rod(pen, PLAIN, [6.2 * s, RAIL.y, RAIL.z], [6.2 * s, ceiling, RAIL.z], 0.016, PALETTE.metal);
  }

  // The ceiling: one curve from the wall into the flat, then the roof's cut edge and its shell.
  const arc = (v: number): [number, number] => {
    if (v < 0.6) {
      const a = (v / 0.6) * (Math.PI / 2);
      return [2.5 + (ceiling - 2.5) * Math.sin(a), far + 0.95 * (1 - Math.cos(a))];
    }
    return [ceiling, far + 0.95 + ((v - 0.6) / 0.4) * (near - far - 0.95)];
  };
  sheet(pen, PLAIN, 56, 20, (u, v) => [-half + u * length, ...arc(v)], (_u, v) => (v < 0.3 ? 0xddd8ce : 0xf3efe6));
  soft(pen, PLAIN, 0, ceiling + 0.16, -0.32, length + 0.3, 0.3, near - far + 0.12, PALETTE.body, { radius: 0.14, smooth: 3 });
  soft(pen, PLAIN, 0, ceiling + 0.09, near - 0.25, length + 0.32, 0.05, 0.04, PALETTE.seat, { radius: 0.018 });
  for (const x of [-4.2, 0, 4.2]) soft(pen, PLAIN, x, ceiling + 0.36, -0.5, 2.6, 0.16, 1.1, 0x8e99a4, { radius: 0.075 });
  // The continuous light.
  soft(pen, GLOW, 0, 2.74, -1.33, length - 0.3, 0.06, 0.09, 0xfff1d4, { radius: 0.03 });

  // Ends: the wall in cut, the gangway's bellows and a sliver of the next carriage.
  for (const s of [-1, 1]) {
    soft(pen, PLAIN, s * half, 1.45, -1.3, 0.18, 2.94, 0.62, PALETTE.body, { radius: 0.085 });
    soft(pen, PLAIN, s * half, 1.45, near - 0.06, 0.12, 2.96, 0.1, PALETTE.body, { radius: 0.048 });
    for (let i = 0; i < 4; i++) soft(pen, PLAIN, s * (half + 0.15 + i * 0.09), 1.36, -1.25, 0.075, 2.7 - (i % 2) * 0.12, 0.75, i % 2 ? 0x2e333d : 0x434a56, { radius: 0.035 });
    const a = s * (half + 0.12);
    const b = s * (half + 3.4);
    farWall(pen, Math.min(a, b), Math.max(a, b), [s * (half + 1.35), s * (half + 2.8)]);
    bench(pen, Math.min(a, b), Math.max(a, b));
    sheet(pen, floor, 8, 4, (u, v) => [Math.min(a, b) + u * Math.abs(b - a), 0, near - v * (near - far)], () => 0x756e70);
    soft(pen, PLAIN, (a + b) / 2, ceiling + 0.16, -0.32, Math.abs(b - a), 0.3, near - far + 0.12, PALETTE.body, { radius: 0.14 });
    soft(pen, GLOW, (a + b) / 2, 2.74, -1.33, Math.abs(b - a) - 0.1, 0.06, 0.09, 0xfff1d4, { radius: 0.03 });
    sheet(pen, PLAIN, 6, 10, (u, v) => [Math.min(a, b) + u * Math.abs(b - a), ...arc(v)], () => 0xe6e1d7);
  }

  // The floor's cut edge, the skirt, and what is under the train.
  const all = length + 7;
  soft(pen, PLAIN, 0, -0.06, near, all, 0.13, 0.12, PALETTE.metal, { radius: 0.055 });
  soft(pen, PLAIN, 0, -0.33, near - 0.07, all, 0.42, 0.14, PALETTE.body, { radius: 0.065 });
  soft(pen, PLAIN, 0, -0.25, near + 0.005, all, 0.06, 0.02, PALETTE.seat, { radius: 0.008 });
  for (const s of [-1, 1]) {
    soft(pen, PLAIN, s * 4.4, -0.72, 0.45, 2.5, 0.24, 0.5, PALETTE.under, { radius: 0.11 });
    for (const dx of [-0.75, 0.75]) {
      const wheel = at(s * 4.4 + dx, -0.88, 0.72).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      pour(pen, PLAIN, new THREE.CylinderGeometry(0.31, 0.31, 0.12, 24), wheel, 0x565e6b);
      pour(pen, PLAIN, new THREE.SphereGeometry(0.12, 12, 8), at(s * 4.4 + dx, -0.88, 0.78), 0x8b939e);
    }
  }
  for (const [x, w] of [[-1.5, 1.7], [0.6, 1.5], [2.0, 0.7]] as const) soft(pen, PLAIN, x, -0.74, 0.5, w, 0.38, 0.5, PALETTE.under, { radius: 0.16 });
  group.add(batch.group('carriage-set'));

  // Doors: two rounded leaves with a tall window each, behind the wall so that they slide into it.
  const doors = [-1, 1].map((s) => {
    const leafBatch = new HomewardBatch(light);
    const leaf = createPen(leafBatch);
    const panel = roundedShape(-door / 2, 0, door / 2, doorTop + 0.02, 0.02);
    panel.holes.push(roundedPath(new THREE.Path(), -0.27, 0.8, 0.27, 1.82, 0.24));
    pour(leaf, PLAIN, flat(panel), at(0, 0, 0), PALETTE.leaf);
    pour(leaf, PLAIN, extrude(ringShape(-0.27, 0.8, 0.27, 1.82, 0.24, 0.045), 0.02), at(0, 0, 0), PALETTE.seal);
    soft(leaf, PLAIN, (-s * door) / 2 + s * 0.022, doorTop / 2, 0.012, 0.044, doorTop, 0.035, PALETTE.seal, { radius: 0.016 });
    rod(leaf, PLAIN, [-s * 0.34, 0.85, 0.06], [-s * 0.34, 1.35, 0.06], 0.017, PALETTE.metal);
    const made = leafBatch.group(s < 0 ? 'door-left' : 'door-right');
    made.position.set((s * door) / 2, 0, far - 0.05);
    group.add(made);
    return made;
  });

  const blindBatch = new HomewardBatch(light);
  const blind = createPen(blindBatch);
  for (const s of [-1, 1]) {
    // The next carriages' too: nobody is seen in the train that leaves.
    for (const x of [...WINDOW_AT, CARRIAGE.half + 1.35, CARRIAGE.half + 2.8]) pour(blind, GLOW, flat(roundedShape(x * s - WINDOW.wide / 2, WINDOW.low, x * s + WINDOW.wide / 2, WINDOW.high, WINDOW.round), 1), at(0, 0, far - 0.02), 0xfdfcf7);
    pour(blind, GLOW, flat(roundedShape(s * (door / 2) - 0.27, 0.8, s * (door / 2) + 0.27, 1.82, 0.24), 1), at(0, 0, far - 0.04), 0xfdfcf7);
  }
  const blinds = blindBatch.group('blinds');
  blinds.visible = false;
  group.add(blinds);

  // Soft light on the ceiling, faint reflections in the glass.
  const halo = softTexture((_u, v) => (1 - Math.abs(v * 2 - 1)) ** 2);
  const streak = softTexture((u, v) => {
    const d = u - v * 0.45;
    return Math.exp(-((d - 0.18) ** 2) / 0.004) + 0.6 * Math.exp(-((d - 0.36) ** 2) / 0.0008) + 0.35 * clamp(1 - v * 3);
  });
  textures.push(halo, streak);
  // The ceiling's light lying on the floor.
  const pool = softTexture(ROUND);
  textures.push(pool);
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.25, 1.3).rotateX(-Math.PI / 2), lightSheet(pool, 0xffe2b8, 0.22), 9);
  pools.name = 'floor-light';
  pools.frustumCulled = false;
  for (let i = 0; i < 9; i++) pools.setMatrixAt(i, at((i - 4) * 1.5, 0.009, -0.25));
  group.add(pools);
  const shine = new THREE.Mesh(new THREE.PlaneGeometry(length, 0.8), lightSheet(halo, 0xffdfae, 0.28));
  shine.position.set(0, 2.72, -1.27);
  shine.name = 'shine';
  const reflections = new THREE.InstancedMesh(new THREE.PlaneGeometry(WINDOW.wide - 0.1, WINDOW.high - WINDOW.low - 0.1), lightSheet(streak, 0xbcd4ff, 0.16), WINDOW_AT.length * 2);
  reflections.name = 'reflections';
  reflections.frustumCulled = false;
  [-1, 1].flatMap((s) => WINDOW_AT.map((x) => x * s)).forEach((x, i) => reflections.setMatrixAt(i, at(x, (WINDOW.low + WINDOW.high) / 2, far - 0.01)));
  group.add(shine, reflections);

  // Hanging round handles.
  const strap = new THREE.BoxGeometry(0.035, 0.32, 0.012).translate(0, -0.17, 0).toNonIndexed();
  const ring = new THREE.TorusGeometry(0.085, 0.022, 8, 20).translate(0, -0.41, 0).toNonIndexed();
  const merged = new THREE.BufferGeometry();
  const positions = [...(strap.getAttribute('position').array as Float32Array), ...(ring.getAttribute('position').array as Float32Array)];
  const colours: number[] = [];
  const dark = new THREE.Color(0x8d5a44);
  const pale = new THREE.Color(0xefe6d2);
  for (let i = 0; i < positions.length / 3; i++) colours.push(...(i < strap.getAttribute('position').count ? dark : pale).toArray());
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  strap.dispose();
  ring.dispose();
  const spots = [-1, 1].flatMap((s) => [1.6, 2.25, 2.9, 3.55, 5.0, 5.65].map((x) => x * s));
  const handles = new THREE.InstancedMesh(merged, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), spots.length);
  handles.name = 'handles';
  handles.frustumCulled = false;
  group.add(handles);
  const turn = new THREE.Matrix4();
  const swing = (angle: number) => {
    spots.forEach((x, i) => handles.setMatrixAt(i, turn.makeRotationZ(angle * (0.85 + (i % 3) * 0.15)).setPosition(x, RAIL.y, RAIL.z)));
    handles.instanceMatrix.needsUpdate = true;
  };
  swing(0);

  const tinted: THREE.MeshBasicMaterial[] = [];
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh !== shine && mesh !== reflections && mesh !== pools && !mesh.parent?.name.startsWith('blinds')) tinted.push(mesh.material as THREE.MeshBasicMaterial);
  });
  const cool = new THREE.Color(0.6, 0.66, 0.86);
  const white = new THREE.Color(1, 1, 1);

  return {
    group,
    doors,
    blinds,
    swing,
    dim(k) {
      for (const material of tinted) if (material.name !== GLOW.key) material.color.copy(white).lerp(cool, k);
      (shine.material as THREE.MeshBasicMaterial).opacity = 0.28 - 0.14 * k;
      (pools.material as THREE.MeshBasicMaterial).opacity = 0.22 - 0.12 * k;
    },
    dispose() {
      handles.dispose();
      reflections.dispose();
      pools.dispose();
      disposeTree(group);
      for (const t of textures) t.dispose();
      group.clear();
    },
  };
}

export interface Tunnel {
  group: THREE.Group;
  // `travel` m gone by; `speed` 0 still .. 1 full.
  move(travel: number, speed: number): void;
  dispose(): void;
}

const TUNNEL_Z = -6.2;
const SPAN = 33;
const wrap = (x: number) => ((((x + SPAN / 2) % SPAN) + SPAN) % SPAN) - SPAN / 2;

export function createTunnel(): Tunnel {
  const group = new THREE.Group();
  group.name = 'tunnel';
  const batch = new HomewardBatch(() => [1, 1, 1]);
  const pen = createPen(batch);
  sheet(pen, PLAIN, 24, 18, (u, v) => [-17 + u * 34, -5 + v * 14, TUNNEL_Z - 0.2], (u, v) => {
    const y = -5 + v * 14;
    const glow = Math.exp(-((y - 1.6) ** 2) / 3) * 0.7 + (Math.sin(u * 53 + v * 31) * 0.5 + 0.5) * 0.25;
    return ((20 + glow * 14) << 16) | ((22 + glow * 16) << 8) | (32 + glow * 22);
  });
  for (const [y, r, colour] of [[0.55, 0.045, 0x3d4252], [0.75, 0.025, 0x55415a], [2.05, 0.03, 0x3d4252], [3.95, 0.07, 0x3a4050], [4.2, 0.03, 0x4c4658], [-0.5, 0.09, 0x333846]] as const) rod(pen, PLAIN, [-17, y, TUNNEL_Z + 0.08], [17, y, TUNNEL_Z + 0.08], r, colour);
  // The track bed, with the near face of the trench so that no void shows under it.
  sheet(pen, PLAIN, 8, 8, (u, v) => [-17 + u * 34, -1.3, 2.4 - v * 8.6], (_u, v) => (v < 0.15 ? 0x2a2930 : 0x23232b));
  sheet(pen, PLAIN, 2, 4, (u, v) => [-17 + u * 34, -5 + v * 3.7, 2.4], (_u, v) => (v > 0.9 ? 0x25252d : 0x101116));
  for (const z of [0.72, -0.72]) {
    rod(pen, PLAIN, [-17, -1.19, z], [17, -1.19, z], 0.05, 0x8d909c, 8);
    soft(pen, PLAIN, 0, -1.26, z, 34, 0.08, 0.07, 0x474a55, { radius: 0.03 });
  }
  group.add(batch.group('tunnel-set'));

  const streak = softTexture(ROUND);
  const lamps = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.34), lightSheet(streak, 0xffd28a, 0.95), 12);
  lamps.name = 'tunnel-lamps';
  const ribs = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.09, 9, 2, 8), new THREE.MeshBasicMaterial({ color: 0x2b3040, toneMapped: false }), 10);
  ribs.name = 'tunnel-ribs';
  const sleepers = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.09, 1.9, 2, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a3438, toneMapped: false }), 44);
  sleepers.name = 'sleepers';
  for (const mesh of [lamps, ribs, sleepers]) mesh.frustumCulled = false;
  group.add(lamps, ribs, sleepers);

  const matrix = new THREE.Matrix4();
  const none = new THREE.Quaternion();
  const where = new THREE.Vector3();
  const size = new THREE.Vector3();
  const move = (travel: number, speed: number) => {
    for (let i = 0; i < 12; i++) {
      const high = i % 2;
      const x = wrap(Math.floor(i / 2) * (SPAN / 6) + high * 2.6 - travel);
      lamps.setMatrixAt(i, matrix.compose(where.set(x, high ? 4.55 : 1.55, TUNNEL_Z + 0.2), none, size.set(0.55 + speed * speed * 4.5, 1 - speed * 0.4, 1)));
    }
    for (let i = 0; i < 10; i++) ribs.setMatrixAt(i, matrix.makeTranslation(wrap(i * (SPAN / 10) - travel), 2.5, TUNNEL_Z));
    for (let i = 0; i < 44; i++) sleepers.setMatrixAt(i, matrix.makeTranslation(wrap(i * (SPAN / 44) - travel), -1.29, 0));
    for (const mesh of [lamps, ribs, sleepers]) mesh.instanceMatrix.needsUpdate = true;
  };
  move(0, 0);

  return {
    group,
    move,
    dispose() {
      for (const mesh of [lamps, ribs, sleepers]) mesh.dispose();
      disposeTree(group);
      streak.dispose();
      group.clear();
    },
  };
}
