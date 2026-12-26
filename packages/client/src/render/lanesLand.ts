import {
  LANES_BOUNDS, LANES_GATES, LANES_GROCERY, LANES_VILLA_GATE, LANES_WALLS, lanesOutside, terrainHeightAt, type BuiltCourse, type LanesPlace,
} from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STRETCHES, stretchAt } from './lanesStretches';
import { painted, seeded } from './villaKit';

// The ground, the earth walls, the gates, the grocery and the houses far off.

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Lumps of every size, the same wherever it is asked.
export const grain = (x: number, z: number): number =>
  0.55 * Math.sin(x * 0.61 + Math.sin(z * 0.37) * 2) * Math.cos(z * 0.53) + 0.3 * Math.sin(x * 1.7 - z * 1.3) + 0.15 * Math.sin(x * 4.1 + z * 3.7);

function colourAttribute(geometry: THREE.BufferGeometry, colour: (i: number, at: THREE.BufferAttribute, out: THREE.Color) => void): void {
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;
  const array = new Float32Array(at.count * 3);
  const out = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    colour(i, at, out);
    out.toArray(array, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(array, 3));
}

const speckle = () =>
  painted(128, 41, (c, size, random) => {
    c.fillStyle = '#d8d8d8';
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i++) {
      const v = 150 + Math.floor(random() * 105);
      c.fillStyle = `rgb(${v},${v},${v})`;
      const r = random() < 0.04 ? 2.5 : 1;
      c.fillRect(random() * size, random() * size, r, r);
    }
  });

// The beaten earth: two pale ruts' worth of dust in the middle of a lane, stones and dry grass toward the walls.
function ground(course: BuiltCourse, lite: boolean): THREE.Mesh {
  const { x0, x1, z0, z1 } = LANES_BOUNDS;
  const cell = lite ? 2 : 1.4;
  const geometry = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / cell), Math.round((z1 - z0) / cell));
  geometry.rotateX(-Math.PI / 2);
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    at.setY(i, terrainHeightAt(course, x, z) ?? 0);
    uv.setXY(i, x / 5, z / 5);
  }
  geometry.computeVertexNormals();
  const [track, verge, grass, field] = [new THREE.Color('#b08660'), new THREE.Color('#7c563c'), new THREE.Color('#6d6f3c'), new THREE.Color('#57432f')];
  colourAttribute(geometry, (i, p, out) => {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const d = lanesOutside(x, z);
    const noise = grain(x, z);
    out.copy(track).lerp(verge, smooth(-2.6, -0.7, d + noise * 0.8));
    out.lerp(grass, smooth(0.35, 0.75, grain(x * 0.45 + 9, z * 0.45)) * smooth(-2.2, -0.8, d));
    out.lerp(field, smooth(0.2, 1.4, d));
    out.multiplyScalar(1 + noise * 0.16);
  });
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, map: speckle(), roughness: 1, metalness: 0 }));
  mesh.name = 'lanes-ground';
  mesh.receiveShadow = true;
  return mesh;
}

// Across the wall: its offset from the middle and its height, rounded over the top.
const PROFILE: readonly (readonly [number, number])[] = [[-0.46, -0.4], [-0.36, 0.35], [-0.29, 1.5], [-0.27, 2.45], [-0.17, 2.74], [0, 2.84], [0.17, 2.74], [0.27, 2.45], [0.29, 1.5], [0.36, 0.35], [0.46, -0.4]];

const rammed = () =>
  painted(128, 53, (c, size, random) => {
    c.fillStyle = '#e2e2e2';
    c.fillRect(0, 0, size, size);
    // The courses of rammed earth, the holes of their frames, straw and pebbles.
    for (let y = 0; y < size; y += 32) {
      c.fillStyle = 'rgba(90,90,90,0.35)';
      c.fillRect(0, y, size, 2);
      for (let k = 0; k < 2; k++) {
        c.fillStyle = 'rgba(40,40,40,0.55)';
        c.fillRect(Math.floor(random() * size), y + 6, 5, 5);
      }
    }
    for (let i = 0; i < 1800; i++) {
      const v = 130 + Math.floor(random() * 125);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.fillRect(random() * size, random() * size, 1 + (random() < 0.1 ? 2 : 0), 1);
    }
  });

function walls(course: BuiltCourse): THREE.Mesh[] {
  const [base, body, cap] = [new THREE.Color('#7a3f26'), new THREE.Color('#b8704a'), new THREE.Color('#c98a5e')];
  const squares = new Map<string, THREE.BufferGeometry[]>();
  const washed = new THREE.Color();
  for (const wall of LANES_WALLS) {
    const [dx, dz] = [Math.sin(wall.yaw), Math.cos(wall.yaw)];
    const rings = Math.max(1, Math.ceil(wall.length / 1.1));
    const positions: number[] = [];
    const uvs: number[] = [];
    const colours: number[] = [];
    const index: number[] = [];
    const tint = new THREE.Color();
    for (let r = 0; r <= rings; r++) {
      const along = (r / rings - 0.5) * wall.length;
      const [cx, cz] = [wall.x + dx * along, wall.z + dz * along];
      const floor = terrainHeightAt(course, cx, cz) ?? 0;
      PROFILE.forEach(([off, y], k) => {
        const [x, z] = [cx + dz * off, cz - dx * off];
        // Worn and patched: the top rises and falls, the faces bulge.
        const bulge = grain(x * 1.3 + y, z * 1.3 - y) * 0.07 * Math.sign(off);
        const top = y > 2.4 ? grain(cx * 0.8, cz * 0.8) * 0.22 : 0;
        positions.push(x + dz * bulge, floor + y + top, z - dx * bulge);
        uvs.push((cx * dx + cz * dz) / 2.6, y / 2.6);
        tint.copy(base).lerp(body, smooth(0.1, 0.9, y + grain(x, z) * 0.35)).lerp(cap, smooth(2.35, 2.75, y));
        // Each stretch washes the foot of its walls its own colour, worn and ragged at the top.
        const wash = STRETCHES[stretchAt(cx, cz)]!.wash;
        if (wash !== null) tint.lerp(washed.set(wash), 0.8 * (1 - smooth(0.85, 1.55, y + grain(x * 2.2, z * 2.2) * 0.45)));
        tint.multiplyScalar(1 + grain(x * 0.35 - 5, z * 0.35 + y) * 0.14);
        colours.push(tint.r, tint.g, tint.b);
        if (r === 0 || k === 0) return;
        const here = r * PROFILE.length + k;
        const back = here - PROFILE.length;
        index.push(back - 1, here - 1, back, here - 1, here, back);
      });
    }
    // The two ends are closed.
    for (const [first, flip] of [[0, false], [rings * PROFILE.length, true]] as const)
      for (let k = 1; k + 1 < PROFILE.length; k++) index.push(first, first + (flip ? k : k + 1), first + (flip ? k + 1 : k));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex(index);
    const flat = geometry.toNonIndexed();
    geometry.dispose();
    flat.computeVertexNormals();
    const square = `${Math.floor(wall.x / 100)},${Math.floor(wall.z / 100)}`;
    (squares.get(square) ?? squares.set(square, []).get(square)!).push(flat);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: rammed(), roughness: 1, metalness: 0, side: THREE.DoubleSide });
  return [...squares.values()].map((pieces) => {
    const mesh = new THREE.Mesh(mergeGeometries(pieces)!, material);
    for (const piece of pieces) piece.dispose();
    mesh.name = 'lanes-wall';
    mesh.receiveShadow = true;
    return mesh;
  });
}

// Rounded, coloured pieces of woodwork and plaster, gathered into one mesh.
export class Pieces {
  private readonly list: THREE.BufferGeometry[] = [];
  // With `sways`, every piece carries how far the wind moves each of its points, none unless it says so.
  constructor(private readonly sways = false) {}

  private readonly matrix = new THREE.Matrix4();
  private at = new THREE.Matrix4();

  stand(course: BuiltCourse, place: LanesPlace): void {
    this.at = new THREE.Matrix4().makeRotationY(place.yaw).setPosition(place.x, terrainHeightAt(course, place.x, place.z) ?? 0, place.z);
  }

  // What follows is placed in this frame.
  within(frame: THREE.Matrix4): this {
    this.at = frame;
    return this;
  }

  get empty(): boolean {
    return this.list.length === 0;
  }

  add(geometry: THREE.BufferGeometry, hex: string, x: number, y: number, z: number, euler = new THREE.Euler()): void {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.applyMatrix4(this.matrix.makeRotationFromEuler(euler).setPosition(x, y, z)).applyMatrix4(this.at);
    flat.deleteAttribute('uv');
    const colour = new THREE.Color(hex);
    colourAttribute(flat, (_i, _at, out) => out.copy(colour));
    if (!this.sways) flat.deleteAttribute('sway');
    else if (!flat.getAttribute('sway')) flat.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(flat.getAttribute('position').count), 1));
    this.list.push(flat);
  }

  box(hex: string, w: number, h: number, d: number, x: number, y: number, z: number, round = 0.03, euler?: THREE.Euler): void {
    // An edge rounded by a few centimetres is not seen, and costs ten times the triangles.
    this.add(round <= 0.035 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(round, w / 3, h / 3, d / 3)), hex, x, y + h / 2, z, euler);
  }

  mesh(material: THREE.Material, name: string): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeGeometries(this.list)!, material);
    for (const piece of this.list) piece.dispose();
    this.list.length = 0;
    mesh.name = name;
    return mesh;
  }
}

// A place's yaw faces the lane: its front is local -z.
function fittings(course: BuiltCourse): THREE.Mesh[] {
  const wood = new Pieces();
  const lit = new Pieces();
  for (const gate of LANES_GATES) {
    wood.stand(course, gate);
    // A studded double door under a rounded plaster arch.
    for (const side of [-1, 1]) {
      wood.box('#2f5f6e', 0.86, 2.15, 0.12, side * 0.45, 0, -0.34);
      for (let k = -1; k <= 1; k++) wood.box('#27505d', 0.05, 2.0, 0.03, side * 0.45 + k * 0.24, 0.06, -0.415, 0.012);
      for (const y of [0.45, 1.1, 1.75]) for (let k = -1; k <= 1; k++) wood.add(new THREE.SphereGeometry(0.028, 8, 6), '#c9b48a', side * 0.45 + k * 0.25, y, -0.43);
      wood.box('#d8a878', 0.22, 2.3, 0.36, side * 1.05, 0, -0.26, 0.09);
    }
    wood.add(new THREE.TorusGeometry(1.02, 0.14, 8, 20, Math.PI), '#d8a878', 0, 2.2, -0.3);
    wood.add(new THREE.CircleGeometry(0.9, 20, 0, Math.PI), '#27505d', 0, 2.14, -0.37, new THREE.Euler(0, Math.PI, 0));
    wood.add(new THREE.TorusGeometry(0.09, 0.018, 8, 14), '#c9b48a', 0.12, 1.15, -0.44);
    wood.box('#8a6a52', 1.9, 0.1, 0.55, 0, -0.05, -0.55, 0.04);
  }
  wood.stand(course, LANES_GROCERY);
  // The grocery: plaster front, the shutter down, an awning, crates and empty gas bottles.
  wood.box('#e9dcc4', 4.4, 3.2, 0.3, 0, 0, -0.1, 0.1);
  wood.box('#8f959c', 2.5, 2.0, 0.08, -0.35, 0.02, -0.28, 0.02);
  for (let k = 0; k < 11; k++) wood.add(new THREE.CylinderGeometry(0.035, 0.035, 2.48, 8), '#a7adb4', -0.35, 0.12 + k * 0.18, -0.32, new THREE.Euler(0, 0, Math.PI / 2));
  for (let k = 0; k < 9; k++) {
    const stripe = k % 2 ? '#f1e8d6' : '#2f7a5a';
    wood.box(stripe, 0.36, 0.05, 0.95, -1.79 + k * 0.36, 2.32, -0.68, 0.015, new THREE.Euler(0.34, 0, 0));
    wood.add(new THREE.CircleGeometry(0.18, 10, Math.PI, Math.PI), stripe, -1.79 + k * 0.36, 2.19, -1.12, new THREE.Euler(0, Math.PI, 0));
  }
  for (const [x, y, hex] of [[1.5, 0, '#c2423a'], [1.5, 0.34, '#3a67b0'], [1.55, 0.68, '#c2423a']] as const) {
    wood.box(hex, 0.55, 0.3, 0.42, x, y, -0.52, 0.04);
    for (let k = -1; k <= 1; k++) wood.add(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 8), '#3f6b46', x + k * 0.16, y + 0.34, -0.52);
  }
  for (const x of [-1.95, -1.62]) {
    wood.add(new THREE.CapsuleGeometry(0.15, 0.32, 4, 12), '#2f62b8', x, 0.33, -0.5);
    wood.add(new THREE.TorusGeometry(0.07, 0.018, 6, 12), '#20477f', x, 0.66, -0.5, new THREE.Euler(Math.PI / 2, 0, 0));
  }
  // The night bulb left on over the shutter.
  lit.stand(course, LANES_GROCERY);
  lit.add(new THREE.SphereGeometry(0.07, 10, 8), '#ffd9a0', 1.05, 2.12, -0.4);
  // The villa's gate: two plastered pillars with lanterns and the iron leaves swung open.
  wood.stand(course, LANES_VILLA_GATE);
  lit.stand(course, LANES_VILLA_GATE);
  for (const side of [-1, 1]) {
    const x = side * (LANES_VILLA_GATE.width / 2 + 0.3);
    wood.box('#d79a6c', 0.66, 3.1, 0.66, x, -0.2, 0, 0.14);
    wood.add(new THREE.SphereGeometry(0.22, 14, 10), '#b8704a', x, 3.0, 0);
    lit.add(new THREE.SphereGeometry(0.1, 10, 8), '#ffc879', x - side * 0.05, 2.5, -0.42);
    // Swung back into the villa's side, behind the group.
    for (let k = 0; k < 8; k++) wood.add(new THREE.CylinderGeometry(0.022, 0.022, 2.3 - Math.abs(k - 3.5) * 0.05, 6), '#22252b', x - side * 0.3, 1.2, 0.45 + k * 0.23);
    for (const y of [0.3, 2.1]) wood.box('#22252b', 0.06, 0.07, 1.75, x - side * 0.3, y, 1.25, 0.02);
  }
  const plaster = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  return [wood.mesh(plaster, 'lanes-fittings'), lit.mesh(glow, 'lanes-lamps')];
}

// Houses beyond the walls, dark but for a window or two.
function houses(course: BuiltCourse): THREE.Mesh[] {
  const random = seeded(97);
  const mass = new Pieces();
  const windows = new Pieces();
  const placed: { x: number; z: number }[] = [];
  for (let tries = 0; tries < 900 && placed.length < 24; tries++) {
    const [x, z] = [random() * 190 - 95, random() * 170 - 85];
    if (lanesOutside(x, z) < 9 || placed.some((p) => Math.hypot(p.x - x, p.z - z) < 17)) continue;
    placed.push({ x, z });
    const place = { x, z, yaw: Math.floor(random() * 4) * (Math.PI / 2) + random() * 0.3 };
    mass.stand(course, place);
    windows.stand(course, place);
    const dish = random() < 0.55;
    const [w, h, d] = [5 + random() * 4, 3 + random() * 2.2, 4 + random() * 3];
    const hex = ['#b8765a', '#c98f6a', '#a86650', '#d0a17c'][placed.length % 4]!;
    mass.box(hex, w, h, d, 0, -0.3, 0, 0.18);
    mass.box(hex, w + 0.2, 0.45, d + 0.2, 0, h - 0.45, 0, 0.12);
    mass.box(hex, w * 0.4, 1.3, d * 0.45, w * 0.25, h - 0.2, 0, 0.16);
    // A satellite dish on the flat roof.
    if (dish) {
      mass.add(new THREE.SphereGeometry(0.62, 14, 4, 0, Math.PI * 2, 0, 0.9), '#d9d4cc', -w * 0.28, h + 1.0, d * 0.2, new THREE.Euler(-2.2, random() * 2, 0));
      mass.add(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), '#4a4640', -w * 0.28, h + 0.45, d * 0.2);
    }
    for (let k = 0; k < 4; k++) {
      if (random() > 0.55) continue;
      const side = k % 2 ? 1 : -1;
      const front = k < 2;
      const [wx, wz] = front ? [(random() - 0.5) * (w - 1.4), side * (d / 2 + 0.02)] : [side * (w / 2 + 0.02), (random() - 0.5) * (d - 1.4)];
      const shade = random() > 0.8 ? '#9fc4ff' : '#ffbd63';
      windows.box(shade, front ? 0.55 : 0.04, 0.75, front ? 0.04 : 0.55, wx, h * 0.45 + random() * 0.4, wz, 0.01);
    }
  }
  return [
    mass.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }), 'lanes-houses'),
    windows.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 'lanes-windows'),
  ];
}

export function buildLanesLand(course: BuiltCourse, lite: boolean): THREE.Group {
  const group = new THREE.Group();
  group.name = 'lanes-land';
  group.add(ground(course, lite), ...walls(course), ...fittings(course), ...houses(course));
  return group;
}
