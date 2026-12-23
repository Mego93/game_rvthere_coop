import { GOLF_BUILDING, GOLF_SOLIDS, GOLF_WALKWAY, terrainHeightAt, type BuiltCourse, type GolfSolidKind } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GOLF_DRAW, GOLF_MODELS, PAINT } from './golfFurniture';
import { createKit, noise, type Kit } from './golfKit';
import { HILL_RADIUS, golfHills, golfLand, golfOuterGround } from './golfLand';
import { BAY_SCREEN, BOARD_DISTANCES, BOARD_X, FLAG_HEIGHT, FRONT_FLOODLIGHT, FRONT_TOP, FRONT_WINDOW, LABEL_HEIGHT, NET_HEIGHT, NET_SPACING, NET_X, ringsInField } from './golfLayout';
import { ATLAS, SIGN_CELLS, gravelTexture, netTexture, plankTexture, poolTexture, roughTexture, roughcastTexture, signAtlas, turfTexture } from './golfTextures';
import { SIGN, drawSign, signLetters } from './golfSign';
import { instantiate } from './models';

export interface GolfRangeOptions {
  lite?: boolean;
  flat?: boolean;
  night?: boolean;
}

export interface GolfRange {
  group: THREE.Group;
  // Places the models, once the course's own files are in; does nothing the second time.
  furnish(): void;
  dispose(): void;
}

export interface Placement {
  x: number;
  y?: number;
  z: number;
  yaw?: number;
  s?: number;
}

const { deck, slab, roof, bayHalf, halfX, back, door, lounge, stallFront } = GOLF_BUILDING;
const FIELD_FAR = -240;
const RAIL_Z = -3;
const PARK_END = 30;
const SIDES = [-1, 1] as const;
const STALLS = [-17.25, -11.75, 11.75, 17.25];
const DIVIDE = 14.5;
const WARM = 0xffc27a;

// The town: [x, z, yaw] for each kind, behind the car park, beyond both sides and past the far nets.
const spread = (count: number, seed: number, place: (t: number, r: number) => [number, number]): Placement[] =>
  Array.from({ length: count }, (_, i) => {
    const [x, z] = place((i + 0.5 + (noise(seed + i) - 0.5) * 0.7) / count, noise(seed * 3 + i));
    return { x, z, yaw: Math.floor(noise(seed * 7 + i) * 4) * (Math.PI / 2) + (noise(i + seed) - 0.5) * 0.3, s: 0.85 + noise(seed * 11 + i) * 0.3 };
  });

export function townPlacements(lite: boolean): Record<string, Placement[]> {
  const n = (count: number) => (lite ? Math.ceil(count * 0.6) : count);
  // Along the sides the town comes in hamlets with open ground between them, not in an even row.
  const HAMLETS = [8, -52, -128, -205];
  const flanks = (count: number, seed: number) =>
    SIDES.flatMap((s) => spread(n(count), seed + s, (t, r) => [s * (47 + r * 22), HAMLETS[Math.floor(t * HAMLETS.length) % HAMLETS.length]! + (s < 0 ? 0 : -24) + ((t * 37) % 1 - 0.5) * 34]));
  const behind = (count: number, seed: number) => spread(n(count), seed, (t, r) => [-55 + t * 110, 40 + r * 16]);
  const beyond = (count: number, seed: number) => spread(n(count), seed, (t, r) => [-70 + t * 140, -252 - r * 30]);
  return {
    'decor.house.ochreA': [...behind(4, 3), ...flanks(4, 5), ...beyond(3, 7)],
    'decor.house.ochreC': [...behind(4, 13), ...flanks(4, 15), ...beyond(3, 17)],
    'decor.house.mountainB': [...behind(3, 23), ...flanks(3, 25), ...beyond(3, 27)],
    'decor.tree.olive': [...flanks(12, 33), ...behind(5, 35)],
    'decor.tree.poplarA': [...flanks(9, 43), ...beyond(9, 45)],
    'airport.palmSlim': [...[-19, -11.5, 11.5, 19].map((x) => ({ x, z: 31.6, yaw: x })), ...spread(n(8), 53, (t, r) => [(t < 0.5 ? -1 : 1) * (24 + r * 12), 28 - (t % 0.5) * 50])],
    'backdrop.minaret': [{ x: 58, z: -268 }],
  };
}

// One instanced mesh per mesh of the model, so a kind costs the same however many stand.
function instances(key: string, places: readonly Placement[]): THREE.InstancedMesh[] {
  const template = instantiate(key);
  if (!template || places.length === 0) return [];
  template.updateMatrixWorld(true);
  const found: THREE.InstancedMesh[] = [];
  const at = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  template.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const out = new THREE.InstancedMesh(mesh.geometry, mesh.material, places.length);
    places.forEach((p, i) => {
      at.compose(new THREE.Vector3(p.x, p.y ?? 0, p.z), quat.setFromAxisAngle(up, p.yaw ?? 0), new THREE.Vector3().setScalar(p.s ?? 1));
      out.setMatrixAt(i, at.multiply(mesh.matrixWorld));
    });
    out.computeBoundingSphere();
    out.name = key;
    found.push(out);
  });
  return found;
}

// Signs are planes cut from one sheet, gathered into one mesh.
function createSigns() {
  const positions: number[] = [];
  const uvs: number[] = [];
  return {
    plane(cell: string, w: number, h: number, x: number, y: number, z: number, yaw = 0) {
      const [cx, cy, cw, ch] = SIGN_CELLS[cell]!;
      const u0 = cx / ATLAS.width;
      const u1 = (cx + cw) / ATLAS.width;
      const v1 = 1 - cy / ATLAS.height;
      const v0 = 1 - (cy + ch) / ATLAS.height;
      const rx = (Math.cos(yaw) * w) / 2;
      const rz = (-Math.sin(yaw) * w) / 2;
      const corners: [number, number, number, number, number][] = [
        [x - rx, y - h / 2, z - rz, u0, v0], [x + rx, y - h / 2, z + rz, u1, v0], [x + rx, y + h / 2, z + rz, u1, v1],
        [x - rx, y - h / 2, z - rz, u0, v0], [x + rx, y + h / 2, z + rz, u1, v1], [x - rx, y + h / 2, z - rz, u0, v1],
      ];
      for (const [px, py, pz, u, v] of corners) {
        positions.push(px, py, pz);
        uvs.push(u, v);
      }
    },
    geometry(): THREE.BufferGeometry {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      return geometry;
    },
  };
}

// A flat (or draped) sheet from x0..x1 and z0..z1; uv 1 is one repeat of `rx` by `rz` metres.
function sheet(x0: number, x1: number, z0: number, z1: number, step: number, rx: number, rz: number, height: (x: number, z: number) => number): THREE.BufferGeometry {
  const cols = Math.max(1, Math.round((x1 - x0) / step));
  const rows = Math.max(1, Math.round((z1 - z0) / step));
  const geometry = new THREE.PlaneGeometry(x1 - x0, z1 - z0, cols, rows);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, height(x, z));
    uv.setXY(i, x / rx, z / rz);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// The targets: painted to read as greens sunk in the fairway, though the ground under them stays flat.
function greens(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const colour = new THREE.Color();
  const black = new THREE.Color(0x05150a);
  const grass = new THREE.Color(0x2c6b34);
  const SEGMENTS = 40;
  const band = (x: number, z: number, y: number, inner: number, outer: number, shade: (angle: number) => THREE.Color) => {
    for (let i = 0; i < SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2;
      const b = ((i + 1) / SEGMENTS) * Math.PI * 2;
      const tone = shade((a + b) / 2);
      for (const [angle, r] of [[a, inner], [b, outer], [a, outer], [a, inner], [b, inner], [b, outer]] as const) {
        positions.push(x + Math.cos(angle) * r, y, z + Math.sin(angle) * r);
        colours.push(tone.r, tone.g, tone.b);
      }
    }
  };
  for (const { ring, colour: paint } of ringsInField()) {
    const r = ring.radius;
    const flat = (hex: number) => () => colour.setHex(hex);
    band(ring.x, ring.z, 0.033, r, r * 1.18, (a) => colour.setHex(0x7fc255).multiplyScalar(0.92 + 0.12 * Math.sin(a * 9)));
    band(ring.x, ring.z, 0.036, r * 0.9, r, flat(paint));
    // The wall of the bowl: in shadow on the near side, lit on the far one.
    band(ring.x, ring.z, 0.038, r * 0.66, r * 0.9, (a) => colour.setHex(paint).lerp(black, 0.42 + 0.34 * Math.sin(a)));
    band(ring.x, ring.z, 0.04, r * 0.4, r * 0.66, () => colour.setHex(paint).lerp(grass, 0.6));
    band(ring.x, ring.z, 0.042, r * 0.1, r * 0.4, (a) => colour.setHex(paint).multiplyScalar(0.92 + 0.08 * Math.cos(a * 4)));
    band(ring.x, ring.z, 0.044, 0, r * 0.1, flat(0xf3f1ea));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
}

// Everything in the field that stands: flags, rim lights, distance boards, net poles.
function fieldPieces(kit: Kit, glow: Kit, signs: ReturnType<typeof createSigns>, night: boolean): void {
  for (const { ring, colour } of ringsInField()) {
    (night ? glow : kit).cylinder(0.05, 0.07, FLAG_HEIGHT, ring.x, FLAG_HEIGHT / 2, ring.z, PAINT.white, 6);
    for (let i = 0; i < 4; i++) (night ? glow : kit).box(0.36, 0.72 - i * 0.16, 0.04, ring.x + 0.23 + i * 0.36, FLAG_HEIGHT - 0.42, ring.z + Math.sin(i * 1.7) * 0.05, colour);
    signs.plane(`p${ring.points}`, 2.4, 1.2, ring.x, LABEL_HEIGHT, ring.z);
    const count = Math.max(10, Math.round(ring.radius * 3));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const x = ring.x + Math.cos(a) * ring.radius * 1.09;
      const z = ring.z + Math.sin(a) * ring.radius * 1.09;
      (night ? glow : kit).box(0.22, 0.14, 0.22, x, 0.07, z, night ? colour : PAINT.white);
    }
  }
  for (const distance of BOARD_DISTANCES) {
    for (const s of SIDES) {
      const x = s * BOARD_X;
      const yaw = -s * 0.25;
      for (const u of [-1.3, 1.3]) kit.cylinder(0.08, 0.1, 1.5, x + u * Math.cos(yaw), 0.75, -distance - u * Math.sin(yaw), PAINT.woodDark, 6);
      kit.box(3.5, 2.3, 0.16, x, 2.4, -distance - 0.09, PAINT.greenDark, yaw);
      signs.plane(`m${distance}`, 3.2, 2, x + Math.sin(yaw) * 0.02, 2.4, -distance + Math.cos(yaw) * 0.02, yaw);
      glow.box(2.6, 0.08, 0.1, x, 3.62, -distance + 0.05, night ? WARM : 0xb9b2a2, yaw);
    }
  }
}

function nets(kit: Kit, glow: Kit, night: boolean, heads: [number, number, number][]): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const curtain = (ax: number, az: number, bx: number, bz: number, from: number, to: number) => {
    const length = Math.hypot(bx - ax, bz - az);
    const corners = [[ax, from, az, 0], [bx, from, bz, length], [bx, to, bz, length], [ax, from, az, 0], [bx, to, bz, length], [ax, to, az, 0]] as const;
    for (const [x, y, z, u] of corners) {
      positions.push(x, y, z);
      uvs.push(u / 0.8, y / 0.8);
    }
  };
  const run = (ax: number, az: number, bx: number, bz: number) => {
    const bays = Math.ceil(Math.hypot(bx - ax, bz - az) / NET_SPACING);
    for (let i = 0; i <= bays; i++) {
      const x = ax + ((bx - ax) * i) / bays;
      const z = az + ((bz - az) * i) / bays;
      kit.cylinder(0.14, 0.24, NET_HEIGHT, x, NET_HEIGHT / 2, z, PAINT.metal, 6);
      kit.box(0.5, 0.24, 0.5, x, NET_HEIGHT + 0.1, z, PAINT.green);
      // A floodlight turned in toward the field.
      const inX = Math.abs(x) >= NET_X - 0.01 && z > FIELD_FAR ? -Math.sign(x) * 0.34 : 0;
      const head: [number, number, number] = [x + inX, NET_HEIGHT - 0.35, z + (inX === 0 ? 0.34 : 0)];
      kit.box(1.15, 0.75, 0.3, head[0], head[1], head[2] - 0.08, PAINT.dark);
      glow.box(0.95, 0.55, 0.3, head[0], head[1], head[2] + 0.04, night ? 0xfff6dc : 0xc9d0d4);
      heads.push(head);
      if (i === bays) continue;
      const nx = ax + ((bx - ax) * (i + 1)) / bays;
      const nz = az + ((bz - az) * (i + 1)) / bays;
      // The top cable sags between two poles.
      kit.rod([x, NET_HEIGHT, z], [(x + nx) / 2, NET_HEIGHT - 0.6, (z + nz) / 2], 0.04, PAINT.dark, 4);
      kit.rod([(x + nx) / 2, NET_HEIGHT - 0.6, (z + nz) / 2], [nx, NET_HEIGHT, nz], 0.04, PAINT.dark, 4);
      curtain(x, z, nx, nz, 1.4, NET_HEIGHT - 0.4);
    }
  };
  for (const s of SIDES) run(s * NET_X, -3, s * NET_X, FIELD_FAR - 0.7);
  run(-NET_X, FIELD_FAR - 0.7, NET_X, FIELD_FAR - 0.7);
  // The netting over the dividers of the bay.
  for (const s of SIDES) curtain(s * bayHalf, RAIL_Z, s * bayHalf, lounge, 2.4, deck);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

const HEDGE_X = halfX + 0.6;

// The hedges and fences round the whole ground, following the banks where they rise.
function boundary(kit: Kit, course: BuiltCourse, lite: boolean): void {
  // `near`: beside the car park, slim and dense, so no bush leans over the ground players walk on.
  const hedge = (ax: number, az: number, bx: number, bz: number, height: number, near = false) => {
    const length = Math.hypot(bx - ax, bz - az);
    const count = Math.ceil(length / (near ? 0.7 : lite ? 1.6 : 0.9));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const ground = terrainHeightAt(course, Math.max(-39.99, Math.min(39.99, x)), z) ?? 0;
      const r = (length / count) * (0.62 + noise(i + ax) * 0.25);
      const h = height * (0.7 + noise(i * 3 + az) * 0.5);
      const tone = noise(i * 7 + ax + az) < 0.55 ? PAINT.leaf : PAINT.leafDark;
      kit.blob(r, h * 0.45, r, x, ground + h * 0.32, z, tone);
      // A smaller tuft on top, off centre, so the line of the hedge is ragged.
      kit.blob(r * 0.6, h * 0.3, r * 0.6, x + (noise(i + az) - 0.5) * r, ground + h * 0.7, z + (noise(i + ax + 2) - 0.5) * r, noise(i * 5 + ax) < 0.5 ? PAINT.leaf : PAINT.leafLight);
    }
  };
  for (const s of SIDES) {
    hedge(s * 40.1, FIELD_FAR, s * 40.1, PARK_END, 1.7);
    hedge(s * HEDGE_X, back + 0.4, s * HEDGE_X, PARK_END + 0.6, 1.6, true);
    hedge(s * HEDGE_X, PARK_END + 0.2, s * 40, PARK_END + 0.2, 1.6);
  }
  hedge(-40, FIELD_FAR, 40, FIELD_FAR, 2);
  hedge(-HEDGE_X, PARK_END + 0.6, HEDGE_X, PARK_END + 0.6, 1.6, true);
}

function railing(kit: Kit, glass: Kit, ax: number, az: number, bx: number, bz: number, y: number): void {
  const length = Math.hypot(bx - ax, bz - az);
  const bays = Math.max(1, Math.round(length / 1.8));
  for (let i = 0; i <= bays; i++) kit.box(0.08, 1.1, 0.08, ax + ((bx - ax) * i) / bays, y + 0.55, az + ((bz - az) * i) / bays, PAINT.metal);
  kit.rod([ax, y + 1.1, az], [bx, y + 1.1, bz], 0.05, PAINT.woodDark);
  const yaw = Math.atan2(-(bz - az), bx - ax);
  glass.box(length, 0.8, 0.03, (ax + bx) / 2, y + 0.55, (az + bz) / 2, 0xbfe3f0, yaw);
}

const STEEL_BAY = 2.5;

// The front from the car park: the name and floodlight on the high wall, the steel and glass of the upper floor, the walkway and the frameless doors.
function front(kit: Kit, glow: Kit, glass: Kit, night: boolean): void {
  const face = back + 0.15;
  const lamp = night ? WARM : 0xe9dcc0;
  const { x0, x1, y1 } = FRONT_WINDOW;
  // The wall above the ground floor, its coping, and the dim room behind the glass.
  kit.box(halfX * 2 + 0.3, FRONT_TOP - deck, 0.2, 0, (FRONT_TOP + deck) / 2, back + 0.05, PAINT.terracotta);
  kit.box(halfX * 2 + 0.4, 0.12, 0.5, 0, FRONT_TOP + 0.06, back + 0.1, PAINT.steel);
  (night ? glow : kit).box(halfX * 2, roof - FRONT_TOP, 0.12, 0, (roof + FRONT_TOP) / 2, back - 0.12, night ? 0x4a2c16 : 0x3a291e);
  glass.box(halfX * 2, roof - FRONT_TOP - 0.1, 0.03, 0, (roof + FRONT_TOP) / 2, back + 0.14, 0x9fc4d8);
  for (let x = -halfX + STEEL_BAY / 2; x < halfX; x += STEEL_BAY) {
    kit.box(0.05, roof - FRONT_TOP, 0.05, x, (roof + FRONT_TOP) / 2, back + 0.17, PAINT.steel);
    glow.box(0.3, 0.34, 0.05, x + 0.7, roof - 0.42, back - 0.04, night ? 0xffb35c : 0xd8c39a);
    kit.rod([x + 0.7, roof - 0.32, back - 0.04], [x + 0.7, roof, back - 0.04], 0.012, PAINT.steel, 4);
  }
  // The open truss stands in front of the glass and on above the roof.
  const z = back + 0.86;
  const chords = [FRONT_TOP + 0.15, roof + 0.12, roof + 1.35] as const;
  for (const y of chords) kit.box(halfX * 2 + 0.6, 0.13, 0.13, 0, y, z, PAINT.steel);
  const bays = Math.round((halfX * 2) / STEEL_BAY);
  for (let i = 0; i <= bays; i++) {
    const x = -halfX + i * STEEL_BAY;
    kit.box(0.13, chords[2] - FRONT_TOP, 0.13, x, (chords[2] + FRONT_TOP) / 2, z, PAINT.steel);
    kit.box(0.1, 0.1, z - back, x, chords[0], (z + back) / 2, PAINT.steel);
    if (i === bays) continue;
    for (const [from, to] of [[chords[0], chords[1]], [chords[1], chords[2]]] as const) kit.rod([x, i % 2 === 0 ? from : to, z], [x + STEEL_BAY, i % 2 === 0 ? to : from, z], 0.045, PAINT.steel, 5);
  }
  drawSign(kit, glow, face);
  // The floodlight: a square head on a short arm.
  const { x: fx, y: fy } = FRONT_FLOODLIGHT;
  kit.box(0.12, 0.12, 0.2, fx, fy, face + 0.1, PAINT.steel);
  kit.box(0.72, 0.62, 0.16, fx, fy, face + 0.26, PAINT.steel);
  glow.box(0.6, 0.5, 0.04, fx, fy, face + 0.35, night ? 0xfff6e0 : 0xd7dde0);
  // The walkway and its step, in slabs.
  const { top, z0, z1, step } = GOLF_WALKWAY;
  kit.box(halfX * 2, top, z1 - z0, 0, top / 2, (z0 + z1) / 2, PAINT.concrete);
  kit.box(halfX * 2, top / 2, step, 0, top / 4, z1 + step / 2, PAINT.concrete);
  for (let x = -halfX + 2; x < halfX; x += 2) kit.box(0.025, 0.004, z1 - z0, x, top, (z0 + z1) / 2, PAINT.slab);
  kit.box(door, top, 0.3, 0, top / 2, back, PAINT.concrete);
  kit.box(2.4, 0.012, 0.9, 0, top + 0.006, z0 + 0.55, PAINT.dark);
  // Frameless doors, standing open inward, with long steel handles.
  for (const s of SIDES) {
    const x = s * (door / 2 - 0.03);
    glass.box(0.04, 2.45, 1.3, x, 1.25, back - 0.82, 0xbfe3f0);
    kit.rod([x - s * 0.06, 0.8, back - 1.3], [x - s * 0.06, 1.7, back - 1.3], 0.022, PAINT.metal);
    kit.box(0.06, 0.1, 0.16, x, 2.45, back - 0.24, PAINT.metal);
    kit.box(0.06, 0.1, 0.16, x, 0.1, back - 0.24, PAINT.metal);
  }
  // The glazed wall beside them: three panes, the middle pair a shut door.
  glass.box(x1 - x0, y1, 0.04, (x0 + x1) / 2, y1 / 2, back + 0.1, 0xbfe3f0);
  for (let i = 0; i <= 3; i++) kit.box(0.025, y1, 0.05, x0 + (i * (x1 - x0)) / 3, y1 / 2, back + 0.11, PAINT.metal);
  for (const u of [-0.12, 0.12]) kit.rod([(x0 + x1) / 2 + u, 0.8, back + 0.18], [(x0 + x1) / 2 + u, 1.7, back + 0.18], 0.022, PAINT.metal);
  for (const y of [0.04, y1]) kit.box(x1 - x0, 0.08, 0.1, (x0 + x1) / 2, y, back + 0.1, PAINT.metal);
  kit.box(door, deck - 2.6, 0.3, 0, (deck + 2.6) / 2, back, PAINT.terracotta);
  // A light under the lintel.
  glow.box(door - 0.2, 0.06, 0.1, 0, 2.56, back + 0.12, lamp);
}

// The rough render over the front, with the door and the glazing left open.
function render(): THREE.BufferGeometry {
  const z = back + 0.156;
  const { x0, x1, y1 } = FRONT_WINDOW;
  const edge = halfX + 0.15;
  const pieces: [number, number, number, number][] = [
    [-edge, x0, 0, FRONT_TOP], [x0, x1, y1, FRONT_TOP], [x1, -door / 2, 0, FRONT_TOP], [-door / 2, door / 2, 2.6, FRONT_TOP], [door / 2, edge, 0, FRONT_TOP],
  ];
  const parts = pieces.map(([from, to, bottom, top]) => {
    const geometry = new THREE.PlaneGeometry(to - from, top - bottom);
    geometry.translate((from + to) / 2, (bottom + top) / 2, z);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 2, position.getY(i) / 2);
    return geometry;
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

// Tracks through the town, and the low walls of its plots.
function townGround(kit: Kit): void {
  for (const s of SIDES) {
    kit.box(3.2, 0.02, 300, s * 45, -0.04, -115, 0x9a7a55);
    for (const z of [-20, -92, -166]) {
      kit.box(30, 0.02, 2.4, s * 60, -0.035, z, 0x9a7a55);
      for (let i = 0; i < 9; i++) kit.box(2.6, 0.8 + noise(i + z) * 0.3, 0.35, s * (49 + i * 2.8), 0.35, z + 3.2, i % 3 === 0 ? PAINT.plasterDark : PAINT.plaster);
    }
  }
  kit.box(160, 0.02, 3.2, 0, -0.045, 37.5, 0x9a7a55);
}

function building(kit: Kit, glow: Kit, glass: Kit, signs: ReturnType<typeof createSigns>, night: boolean): void {
  const lamp = night ? WARM : 0xe9dcc0;
  // Both ends, both floors.
  for (const s of SIDES) {
    kit.box(0.3, roof, back - stallFront, s * halfX, roof / 2, (back + stallFront) / 2, PAINT.plaster);
    kit.box(0.4, 0.5, back - stallFront, s * halfX, 0.25, (back + stallFront) / 2, PAINT.slab);
    kit.box(0.42, 0.18, back - stallFront, s * halfX, deck + 0.2, (back + stallFront) / 2, PAINT.green);
  }
  // The roofs, their fascias and the strip of light under each.
  const roofAt = (x0: number, x1: number, z0: number) => {
    kit.box(x1 - x0, 0.22, back + 0.8 - z0, (x0 + x1) / 2, roof + 0.11, (back + 0.8 + z0) / 2, PAINT.slab);
    kit.box(x1 - x0, 0.45, 0.14, (x0 + x1) / 2, roof + 0.1, z0, PAINT.green);
    kit.box(x1 - x0, 0.07, 0.16, (x0 + x1) / 2, roof + 0.36, z0, PAINT.gold);
    glow.box(x1 - x0 - 0.6, 0.06, 0.1, (x0 + x1) / 2, roof - 0.06, z0 + 0.25, lamp);
    for (let x = x0 + 1; x < x1; x += 2.2) kit.box(0.16, 0.14, back + 0.6 - z0, x, roof - 0.06, (back + 0.6 + z0) / 2, PAINT.woodDark);
  };
  const roofTop = (x0: number, x1: number, z0: number) => {
    const top = roof + 0.22;
    const z1 = back + 0.8;
    const mid = (x0 + x1) / 2;
    // Standing seams, gutters round the edges, a row of skylights and the plant at the back.
    for (let x = x0 + 0.75; x < x1; x += 1.5) kit.box(0.08, 0.07, z1 - z0 - 0.3, x, top + 0.035, (z0 + z1) / 2, PAINT.metal);
    for (const z of [z0 + 0.12, z1 - 0.12]) kit.box(x1 - x0, 0.14, 0.18, mid, top + 0.07, z, PAINT.cream);
    for (const x of [x0 + 0.1, x1 - 0.1]) kit.box(0.18, 0.14, z1 - z0, x, top + 0.07, (z0 + z1) / 2, PAINT.cream);
    const lights = Math.max(2, Math.floor((x1 - x0) / 5));
    for (let i = 0; i < lights; i++) {
      const x = x0 + ((i + 0.5) * (x1 - x0)) / lights;
      const z = z0 + (z1 - z0) * 0.34;
      kit.box(1.9, 0.18, 2.6, x, top + 0.09, z, PAINT.white);
      (night ? glow : kit).box(1.6, 0.05, 2.3, x, top + 0.2, z, night ? 0x8a6a3c : 0x6f93ad);
      kit.box(0.08, 0.04, 2.3, x, top + 0.24, z, PAINT.white);
      if (i % 2 === 0) {
        kit.box(1.4, 0.7, 1, x + 0.6, top + 0.35, z1 - 1.7, PAINT.metal);
        kit.cylinder(0.34, 0.34, 0.1, x + 0.6, top + 0.75, z1 - 1.7, PAINT.dark, 10);
        kit.box(0.14, 0.14, 2.4, x + 0.6, top + 0.1, z1 - 3.2, PAINT.metal);
      } else {
        kit.cylinder(0.2, 0.2, 0.6, x - 0.5, top + 0.3, z1 - 1.5, PAINT.cream, 8);
        kit.cylinder(0.3, 0.3, 0.1, x - 0.5, top + 0.65, z1 - 1.5, PAINT.dark, 8);
      }
    }
  };
  roofTop(bayHalf, halfX + 0.6, stallFront - 0.8);
  roofTop(-halfX - 0.6, -bayHalf, stallFront - 0.8);
  roofTop(-bayHalf, bayHalf, lounge - 0.6);
  roofAt(bayHalf, halfX + 0.6, stallFront - 0.8);
  roofAt(-halfX - 0.6, -bayHalf, stallFront - 0.8);
  roofAt(-bayHalf, bayHalf, lounge - 0.6);
  // Fascias, railings and bay numbers of the upper floor.
  for (const s of SIDES) {
    kit.box(halfX - bayHalf, 0.42, 0.12, s * ((halfX + bayHalf) / 2), deck + 0.12, stallFront - 0.04, PAINT.green);
    railing(kit, glass, s * bayHalf, stallFront, s * halfX, stallFront, deck + slab);
    railing(kit, glass, s * bayHalf, stallFront, s * bayHalf, lounge, deck + slab);
    for (const x of [bayHalf, DIVIDE, halfX - 0.15]) kit.box(0.22, roof, 0.22, s * x, roof / 2, stallFront + 0.1, PAINT.green);
    for (const x of [3.4, bayHalf]) kit.box(0.2, roof - deck - slab, 0.2, s * x, (roof + deck + slab) / 2, lounge + 0.2, PAINT.green);
  }
  kit.box(bayHalf * 2, 0.42, 0.12, 0, deck + 0.12, lounge - 0.04, PAINT.green);
  railing(kit, glass, -bayHalf, lounge, bayHalf, lounge, deck + slab);
  signs.plane('bar', 3, 0.66, 5.8, 3, 16.3, Math.PI);
  signs.plane('ours', 3.2, 0.8, 0, deck + 0.16, lounge - 0.12, Math.PI);
  signs.plane('logo', 6, 1.31, 0, 5.75, lounge + 0.05, Math.PI);
  kit.box(6.2, 1.45, 0.06, 0, 5.75, lounge + 0.1, PAINT.gold);
  STALLS.forEach((x, i) => signs.plane(`bay${[1, 2, 4, 5][i]!}`, 1.5, 0.75, x, deck + 0.14, stallFront - 0.12, Math.PI));
}

// The four neighbouring bays on each floor: used, but behind their dividers.
function neighbours(kit: Kit, glow: Kit, signs: ReturnType<typeof createSigns>, night: boolean): void {
  STALLS.forEach((x, index) => {
    for (const floor of [0, deck + slab]) {
      const y = floor + 0.03;
      kit.box(2.6, 0.05, 2.6, x, y, 0.4, PAINT.dark);
      kit.box(1.7, 0.02, 1.7, x, y + 0.035, 0.4, 0x24733f);
      kit.box(0.06, 0.01, 1.5, x - 0.55, y + 0.05, 0.4, PAINT.white);
      const side = index % 2 === 0 ? 1 : -1;
      kit.cylinder(0.2, 0.16, 0.34, x + side * 1.7, floor + 0.17, 0.2, PAINT.green, 8);
      for (let i = 0; i < 7; i++) kit.blob(0.05, 0.05, 0.05, x + side * 1.7 + (noise(i) - 0.5) * 0.24, floor + 0.36 + (i % 2) * 0.04, 0.2 + (noise(i + 4) - 0.5) * 0.24, PAINT.white);
      const pick = Math.floor(noise(index * 5 + floor) * 3);
      if (pick === 0) GOLF_DRAW.bag!(kit, { kind: 'bag', x: x - side * 1.6, y: floor, z: 2.6, w: 0.4, h: 1.25, d: 0.4, yaw: 0 });
      else if (pick === 1) GOLF_DRAW.rack!(kit, { kind: 'rack', x, y: floor, z: 4.4, w: 1.3, h: 1.1, d: 0.5, yaw: 0 });
      // A bench along the back.
      kit.box(2.4, 0.12, 0.6, x, floor + 0.46, back - 0.55, PAINT.wood);
      kit.box(2.4, 0.5, 0.12, x, floor + 0.8, back - 0.3, PAINT.wood);
      for (const u of [-1, 1]) kit.box(0.1, 0.42, 0.5, x + u * 1.05, floor + 0.21, back - 0.55, PAINT.dark);
      signs.plane(`m${[50, 100, 150, 200][index]!}`, 1.3, 0.8, x, floor + 1.8, back - 0.15, Math.PI);
      // Panelling behind the bench, and a picture either side of the board.
      for (let u = -2.55; u <= 2.6; u += 0.34) kit.box(0.22, 1.25, 0.05, x + u, floor + 0.63, back - 0.19, noise(u + x) < 0.5 ? PAINT.wood : PAINT.woodDark);
      kit.box(5.4, 0.09, 0.1, x, floor + 1.3, back - 0.2, PAINT.gold);
      for (const u of [-1.6, 1.6]) {
        kit.box(0.7, 0.9, 0.05, x + u, floor + 2.2, back - 0.16, PAINT.cream);
        kit.box(0.56, 0.76, 0.05, x + u, floor + 2.2, back - 0.19, [PAINT.green, PAINT.navy, PAINT.red, PAINT.greenDark][(index + (u > 0 ? 1 : 0)) % 4]!);
      }
    }
    glow.box(1.6, 0.08, 0.3, x, deck - 0.14, 3.4, night ? WARM : 0xe9dcc0);
    glow.box(1.6, 0.08, 0.3, x, roof - 0.2, 3.4, night ? WARM : 0xe9dcc0);
  });
  for (const s of SIDES) {
    for (const floor of [0, deck + slab]) {
      kit.box(0.12, 1.05, 6, s * DIVIDE, floor + 0.55, stallFront + 3, PAINT.woodDark);
      kit.box(0.18, 0.08, 6.1, s * DIVIDE, floor + 1.11, stallFront + 3, PAINT.green);
      kit.box(0.14, 2.4, 0.14, s * DIVIDE, floor + 1.2, stallFront + 6, PAINT.green);
    }
  }
}

// Our bay: the hitting mat, the lounge, the bar's top, the lamps overhead and the back wall.
function ourBay(kit: Kit, glow: Kit, night: boolean): void {
  const lamp = night ? WARM : 0xf0e2c4;
  // The mat: a rubber surround, the turf, stance lines, a ball tray and the peg.
  kit.box(4, 0.05, 4, 0, 0.025, 0, PAINT.dark);
  kit.box(3.3, 0.012, 3.3, 0, 0.052, 0, 0x24733f);
  for (const x of [-0.9, 0.9]) kit.box(0.05, 0.006, 2.4, x, 0.06, 0, PAINT.white);
  kit.box(1.85, 0.006, 0.05, 0, 0.06, 0.75, PAINT.white);
  kit.rod([-1.35, 0.08, 1.2], [-1.35, 0.08, -1.2], 0.02, PAINT.gold);
  kit.cylinder(0.02, 0.008, 0.07, 0, 0.09, 0, PAINT.white, 6);
  kit.box(0.5, 0.07, 0.34, 1.55, 0.085, 0.7, PAINT.greenDark);
  for (let i = 0; i < 12; i++) kit.blob(0.045, 0.045, 0.045, 1.38 + (i % 4) * 0.11, 0.15, 0.6 + Math.floor(i / 4) * 0.1, PAINT.white);
  // A strip of green mats leading from the door to the tee.
  for (let z = 2.6; z < back - 1; z += 0.9) kit.box(1.5, 0.014, 0.82, 0, 0.043, z, PAINT.green);
  // The lounge rug, with a border.
  kit.box(5.6, 0.014, 4.6, -5.9, 0.042, 14.2, PAINT.red);
  kit.box(4.9, 0.014, 3.9, -5.9, 0.048, 14.2, PAINT.cream);
  kit.box(4.4, 0.014, 3.4, -5.9, 0.054, 14.2, PAINT.navy);
  // On the bar: the coffee machine, taps, cups and a bowl of fruit.
  kit.box(0.6, 0.42, 0.4, 7.2, 1.23, 14.35, PAINT.metal);
  kit.box(0.5, 0.06, 0.34, 7.2, 1.47, 14.35, PAINT.dark);
  for (let i = 0; i < 3; i++) kit.rod([5.5 + i * 0.22, 1.02, 14.3], [5.5 + i * 0.22, 1.36, 14.2], 0.025, PAINT.gold);
  for (const [x, z] of [[4.3, 13.8], [4.55, 13.9], [6.4, 13.75]] as const) kit.cylinder(0.05, 0.035, 0.14, x, 1.09, z, PAINT.white, 8);
  for (let i = 0; i < 5; i++) kit.blob(0.07, 0.07, 0.07, 4.9 + (i % 3) * 0.1, 1.08 + (i > 2 ? 0.08 : 0), 14.1 + (i % 2) * 0.08, i % 2 === 0 ? 0xf28c28 : 0xf4d03f);
  // The bar's name over its shelves, and a line of light under the counter's edge.
  glow.box(3.9, 0.05, 0.05, 5.8, 0.93, 13.56, lamp);
  // Pendant lamps over the bar and the lounge.
  for (const [x, z] of [[4.3, 13.4], [7.3, 13.4], [-7, 14.4], [-4.4, 14.4]] as const) {
    kit.rod([x, deck, z], [x, 2.75, z], 0.01, PAINT.dark, 4);
    kit.cylinder(0.08, 0.28, 0.24, x, 2.66, z, PAINT.greenDark, 10);
    glow.cylinder(0.2, 0.2, 0.04, x, 2.53, z, lamp, 10);
  }
  // Strip lights between the joists of the ceiling.
  for (const x of [-6.4, -2.4, 2.4, 6.4]) {
    for (const z of [12.8, 15.4]) {
      kit.box(0.34, 0.06, 1.7, x, deck - 0.12, z, PAINT.dark);
      glow.box(0.22, 0.04, 1.55, x, deck - 0.16, z, lamp);
    }
  }
  // The range's mark set into the floor between the door and the mat.
  for (const [radius, colour, y] of [[1.7, PAINT.gold, 0.046], [1.55, PAINT.greenDark, 0.049], [0.75, PAINT.cream, 0.052], [0.45, PAINT.gold, 0.055]] as const) kit.cylinder(radius, radius, 0.006, 0, y, 7.4, colour, 36);
  // The back wall: slats, a frame for the screen, pictures, a clock and a shelf of cups.
  for (let x = -bayHalf + 0.15; x < bayHalf; x += 0.3) {
    if (Math.abs(x) < door / 2 + 0.1 || (x > FRONT_WINDOW.x0 - 0.1 && x < FRONT_WINDOW.x1 + 0.1)) continue;
    kit.box(0.19, deck - 0.5, 0.05, x, 0.5 + (deck - 0.5) / 2, back - 0.17, noise(Math.round(x * 10)) < 0.5 ? PAINT.wood : PAINT.woodDark);
  }
  kit.box(BAY_SCREEN.width + 0.3, BAY_SCREEN.height + 0.3, 0.1, BAY_SCREEN.x, BAY_SCREEN.lift + BAY_SCREEN.height / 2, BAY_SCREEN.wallZ - 0.04, PAINT.dark);
  for (const [x, colour] of [[2.3, PAINT.navy], [8.6, PAINT.red]] as const) {
    kit.box(0.8, 1.05, 0.04, x, 1.9, back - 0.21, PAINT.gold);
    kit.box(0.68, 0.93, 0.04, x, 1.9, back - 0.23, colour);
    kit.blob(0.16, 0.16, 0.02, x, 2.05, back - 0.25, PAINT.cream);
  }
  // Lamp shades of the standing lamps glow.
  for (const s of GOLF_SOLIDS) if (s.kind === 'lamp') glow.box(0.22, 0.05, 0.22, s.x, 1.62, s.z, lamp);
}

function carPark(kit: Kit, glow: Kit, night: boolean): void {
  // The Lodgy's own place, edged with flat stones in the gravel.
  for (const s of SIDES) for (let z = 21.5; z < 27.2; z += 0.62) kit.box(0.24, 0.02, 0.55, s * 1.9, 0.042, z, 0x9a8b74);
  for (let x = -1.55; x <= 1.6; x += 0.62) kit.box(0.55, 0.02, 0.24, x, 0.042, 27.3, 0x9a8b74);
  for (const s of GOLF_SOLIDS) if (s.kind === 'lampPost') glow.box(0.28, 0.06, 0.28, s.x, s.h - 0.23, s.z, night ? WARM : 0xdfe6ea);
}

function joined(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const merged = mergeGeometries([a, b]);
  a.dispose();
  b.dispose();
  return merged;
}

// How much floodlight falls at each point, as a vertex colour.
function bakeFloodlight(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    let pool = 0;
    for (let pole = RAIL_Z; pole >= FIELD_FAR; pole -= (RAIL_Z - FIELD_FAR - 0.7) / Math.ceil((RAIL_Z - FIELD_FAR - 0.7) / NET_SPACING)) {
      const across = Math.abs(x) - (NET_X - 7);
      pool = Math.max(pool, Math.exp(-(across * across + (z - pole) * (z - pole)) / 70));
    }
    const light = 0.62 + 0.55 * pool;
    colours.set([light * 1.02, light, light * 0.9], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

// Halos round the floodlight heads, facing the tee.
function haloes(heads: readonly [number, number, number][]): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const [x, y, z] of heads) {
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      positions.push(x + dx * 2.4, y + dy * 2.4, z + 0.25);
      uvs.push((dx + 1) / 2, (dy + 1) / 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

// Spots on the walls of a house where a window can show: found by looking at the model from each side.
function windowSpots(template: THREE.Object3D): { at: THREE.Vector3; out: THREE.Vector3 }[] {
  template.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(template);
  const ray = new THREE.Raycaster();
  const spots: { at: THREE.Vector3; out: THREE.Vector3 }[] = [];
  for (const out of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]) {
    for (const t of [0.3, 0.7]) {
      for (const up of [0.28, 0.55]) {
        const from = new THREE.Vector3(box.min.x + (box.max.x - box.min.x) * t, box.min.y + (box.max.y - box.min.y) * up, box.min.z + (box.max.z - box.min.z) * t);
        from.addScaledVector(out, 40);
        ray.set(from, out.clone().negate());
        const hit = ray.intersectObject(template, true)[0];
        if (hit) spots.push({ at: hit.point.clone().addScaledVector(out, 0.06), out });
      }
    }
  }
  return spots;
}

// The town's lit windows and the far villages' lamps, one mesh.
function townLights(lite: boolean): THREE.BufferGeometry | null {
  const kit = createKit(0.2);
  let seed = 0;
  for (const [key, places] of Object.entries(townPlacements(lite))) {
    const template = key.startsWith('decor.house.') ? instantiate(key) : null;
    if (!template) continue;
    const spots = windowSpots(template);
    for (const p of places) {
      const turn = new THREE.Matrix4().makeRotationY(p.yaw ?? 0);
      for (const spot of spots) {
        if (noise(seed++) > 0.3) continue;
        const s = p.s ?? 1;
        const at = spot.at.clone().multiplyScalar(s).applyMatrix4(turn);
        const facing = Math.atan2(spot.out.x, spot.out.z) + (p.yaw ?? 0);
        kit.box(0.7 * s, 0.8 * s, 0.06, p.x + at.x, at.y, p.z + at.z, 0xffc878, facing);
      }
    }
  }
  for (let i = 0; i < (lite ? 90 : 180); i++) {
    const a = noise(i + 70) * Math.PI * 2;
    const r = HILL_RADIUS - 45 - noise(i + 90) * 150;
    const x = Math.sin(a) * r;
    const z = -115 + Math.cos(a) * r;
    for (let n = 0; n < 3; n++) kit.box(1, 0.8, 1, x + (noise(i * 5 + n) - 0.5) * 16, 1 + noise(i + n * 7) * 3, z + (noise(i * 11 + n) - 0.5) * 16, noise(i + n) < 0.8 ? 0xffb868 : 0xdfeaff);
  }
  return kit.build();
}

export function createGolfRange(course: BuiltCourse, options: GolfRangeOptions = {}): GolfRange {
  const root = new THREE.Group();
  const night = options.night === true;
  const lite = options.lite === true;
  const owned: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  const own = <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(value: T): T => {
    owned.push(value);
    return value;
  };
  const textured = (texture: THREE.CanvasTexture | null, fallback: number): THREE.MeshStandardMaterial =>
    own(new THREE.MeshStandardMaterial({ color: texture ? 0xffffff : fallback, map: texture ? own(texture) : null, roughness: 1, metalness: 0 }));
  const add = (name: string, geometry: THREE.BufferGeometry | null, material: THREE.Material, shadows = false): void => {
    own(material);
    if (!geometry) return;
    const mesh = new THREE.Mesh(own(geometry), material);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = shadows;
    root.add(mesh);
  };

  // The ground: mown field and banks, rough round about, planks in the bays, asphalt at the back.
  // After dark the field is floodlit and the bays are warm: both give their own light.
  const lit = (material: THREE.MeshStandardMaterial, glowing: number): THREE.MeshStandardMaterial => {
    if (night) {
      material.emissive.setHex(glowing);
      material.emissiveMap = material.map;
    }
    return material;
  };
  // After dark the field is unlit paint with the floodlights baked into it: bright everywhere, brighter under each pole.
  const turfMap = turfTexture(lite);
  if (turfMap) own(turfMap);
  const turf = night
    ? own(new THREE.MeshBasicMaterial({ color: turfMap ? 0xffffff : 0x4f9a45, map: turfMap, vertexColors: true, toneMapped: false, fog: false }))
    : own(new THREE.MeshStandardMaterial({ color: turfMap ? 0xffffff : 0x4f9a45, map: turfMap, roughness: 1, metalness: 0 }));
  const bank = (x: number, z: number) => (terrainHeightAt(course, Math.max(-39.999, Math.min(39.999, x)), z) ?? 0) + 0.02;
  const fieldSheet = (x0: number, x1: number, step: number, height: (x: number, z: number) => number) => {
    const geometry = sheet(x0, x1, FIELD_FAR, RAIL_Z, step, 32, 10, height);
    if (night) bakeFloodlight(geometry);
    return geometry;
  };
  add('field', fieldSheet(-32, 32, night ? (lite ? 5.4 : 3.2) : 80, () => 0.02), turf);
  for (const s of SIDES) add('bank', fieldSheet(s < 0 ? -40 : 32, s < 0 ? -32 : 40, lite ? 4 : 2, bank), turf);
  const rough = textured(roughTexture(), 0x6d7f45);
  // The far ground fades out at its rim, so it has a material of its own.
  const outer = own(rough.clone());
  outer.vertexColors = true;
  outer.transparent = true;
  outer.depthWrite = false;
  add('outer', golfOuterGround(), outer);
  // Before the nets and the glass, which it lies behind.
  const far = root.getObjectByName('outer');
  if (far) far.renderOrder = -1;
  add('land', joined(golfLand(lite), golfHills()), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const verge = (s: -1 | 1) => sheet(s < 0 ? -40 : halfX, s < 0 ? -halfX : 40, RAIL_Z, PARK_END, 40, 14, 14, () => 0.012);
  add('verge', joined(verge(-1), verge(1)), rough);
  add('planks', sheet(-halfX, halfX, RAIL_Z, back, 40, 4, 4, () => 0.035), lit(textured(plankTexture(), 0xa8763f), 0x55361c));
  add('gravel', sheet(-halfX, halfX, back, PARK_END, 40, 3, 3, () => 0.035), lit(textured(gravelTexture(), 0x8a6c50), 0x2a211a));
  const roughcast = textured(roughcastTexture(), 0x76432f);
  roughcast.color.setHex(PAINT.terracotta).multiplyScalar(1.15);
  // A little of its own light: the front faces away from the sun.
  roughcast.emissive.setHex(night ? 0x5a3020 : 0x221009);
  roughcast.emissiveMap = roughcast.map;
  add('render', render(), roughcast);

  const kit = createKit();
  const glow = createKit(0);
  const glass = createKit(0);
  const signs = createSigns();
  // After dark the reception is drawn unlit, so it reads as the lit room seen from the forecourt.
  const reception = night ? glow : kit;
  for (const solid of GOLF_SOLIDS) GOLF_DRAW[solid.kind]?.(solid.kind === 'desk' || solid.kind === 'chair' || solid.kind === 'plant' ? reception : kit, solid);
  building(kit, glow, glass, signs, night);
  neighbours(kit, glow, signs, night);
  ourBay(kit, glow, night);
  front(kit, glow, glass, night);
  carPark(kit, glow, night);
  fieldPieces(kit, glow, signs, night);
  boundary(kit, course, lite);
  townGround(kit);
  railing(kit, glass, -halfX, RAIL_Z, halfX, RAIL_Z, 0);
  const heads: [number, number, number][] = [];
  const netGeometry = nets(kit, glow, night, heads);
  const netMap = netTexture();
  if (netMap) own(netMap);
  add('nets', netGeometry, new THREE.MeshBasicMaterial({ color: night ? 0x56605c : 0xffffff, map: netMap, transparent: true, opacity: netMap ? (night ? 0.5 : 0.65) : 0.1, depthWrite: false, side: THREE.DoubleSide }));
  // A little light of their own, so the shaded floor of the bays is not murk.
  add('solids', kit.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, emissive: night ? 0x1c130b : 0x231a11 }), true);
  add('glow', glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: !night }));
  add('glass', glass.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false }));
  const atlas = signAtlas(ringsInField().map((r) => r.colour));
  if (atlas) own(atlas);
  add('signs', signs.geometry(), new THREE.MeshBasicMaterial({ toneMapped: !night, fog: !night, color: atlas ? (night ? 0xe4e4e4 : 0xffffff) : 0x0d3526, map: atlas, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 }));
  // Unlit, so the targets stay bright after dark.
  add('greens', greens(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: !night, fog: !night, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));

  if (night) {
    // Pools of warm light on the floor under the lamps, the floodlights' haloes and the glow of the name on its wall.
    const spots: [number, number, number][] = [
      [-5.9, 14.3, 5], [5.8, 13, 5], [0, 14.6, 3.5], [0, 1, 4.5], [-8, 11.4, 3], [8, 11.4, 3], [8, 7.2, 3],
      ...STALLS.map((x): [number, number, number] => [x, 2.4, 3.6]),
      ...GOLF_SOLIDS.filter((s) => s.kind === 'lampPost').map((s): [number, number, number] => [s.x, s.z, 5]),
    ];
    const map = poolTexture();
    if (map) own(map);
    const { x: fx, y: fy } = FRONT_FLOODLIGHT;
    const wall = back + 0.17;
    const glows = [
      tinted(createSheets([...spots, [-3.2, 14.9, 4.5]]), WARM),
      tinted(createSheets([[0, back + 1, 3.6], [-3.2, back + 1.2, 3.4]], GOLF_WALKWAY.top + 0.02), WARM),
      tinted(createSheets([[fx, back + 4, 7]]), 0xfff0d0),
      tinted(haloes(heads), 0xffd7a0),
      tinted(upright([[fx, fy, 4.4, 4.4]], wall + 0.24), 0xfff2d8),
      ...signLetters().map((l) => tinted(upright([[l.x + l.width / 2, SIGN.y + SIGN.height / 2, l.width + 1.1, SIGN.height + 1.1]], wall), l.halo)),
    ];
    const all = mergeGeometries(glows);
    for (const part of glows) part.dispose();
    add('pools', all, new THREE.MeshBasicMaterial({ map, color: 0xffffff, vertexColors: true, transparent: true, opacity: map ? 1 : 0.12, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }));
    if (!lite && !options.flat) {
      for (const [x, z, power] of [[0, 7, 60], [5.8, 12.4, 26], [-5.9, 13.6, 26]] as const) {
        const light = new THREE.PointLight(WARM, power, 18, 2);
        light.position.set(x, 3, z);
        root.add(light);
      }
    }
  }

  const placed: THREE.InstancedMesh[] = [];
  let furnished = false;
  return {
    group: root,
    furnish() {
      if (furnished) return;
      furnished = true;
      if (night) add('windows', townLights(lite), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }));
      const kinds = Object.entries(GOLF_MODELS) as [GolfSolidKind, string][];
      const groups = [
        ...kinds.map(([kind, key]): [string, Placement[]] => [key, GOLF_SOLIDS.filter((s) => s.kind === kind).map((s) => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw }))]),
        ...Object.entries(townPlacements(lite)),
      ];
      for (const [key, places] of groups) {
        for (const mesh of instances(key, places)) {
          // The town is out of the sun's shadow box; only the furniture casts.
          mesh.castShadow = key.startsWith('decor.golf.');
          mesh.receiveShadow = true;
          root.add(mesh);
          placed.push(mesh);
        }
      }
    },
    dispose() {
      // The models' geometry and materials are shared with the next visit: only the instance buffers are ours.
      for (const mesh of placed.splice(0)) mesh.dispose();
      for (const value of owned.splice(0)) value.dispose();
      root.clear();
    },
  };
}

// A geometry painted one colour, for a material that colours by vertex.
function tinted(geometry: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const { r, g, b } = new THREE.Color(hex);
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colours.set([r, g, b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

// Soft glows flat against a wall that faces +z: [x, y, width, height].
function upright(glows: readonly [number, number, number, number][], z: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const [x, y, w, h] of glows) {
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      positions.push(x + (dx * w) / 2, y + (dy * h) / 2, z);
      uvs.push((dx + 1) / 2, (dy + 1) / 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

function createSheets(spots: readonly [number, number, number][], y = 0.075): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const [x, z, size] of spots) {
    const h = size / 2;
    for (const [dx, dz] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]] as const) {
      positions.push(x + dx * h, y, z + dz * h);
      uvs.push((dx + 1) / 2, (dz + 1) / 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}
