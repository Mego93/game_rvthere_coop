// Hot-air balloons: a close-up one (ribbed gores, burner, ropes, wicker basket), a light far one, and the flight far off over the desert course.
import { routeFrame, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type BalloonVariant = 'striped' | 'coral';
export type BalloonDetail = 'near' | 'far';

// m, from the floor of the basket to the crown.
export const BALLOON_HEIGHT = 22;
const MOUTH = 4.2;
const RADIUS = 7.6;
const GORES = 24;

const LIME = 0xc8d832;
const GREEN = 0x4f8a2c;
const RED = 0xc8321f;
const CORAL = 0xf0685a;
const CORAL_DARK = 0xd9554a;
const WICKER = 0x9a6a34;
const WICKER_DARK = 0x6d4621;
const ROPE = 0x3a332c;
const STEEL = 0xb9bec4;

// The envelope's half profile from the mouth (t 0) to the crown (t 1): [radius, height].
const PROFILE: readonly (readonly [number, number])[] = [
  [0.16, 0], [0.34, 0.1], [0.58, 0.22], [0.8, 0.35], [0.95, 0.48], [1, 0.6], [0.96, 0.72], [0.83, 0.83], [0.62, 0.92], [0.34, 0.98], [0, 1],
];

function profileAt(t: number): [number, number] {
  const f = Math.min(1, Math.max(0, t)) * (PROFILE.length - 1);
  const i = Math.min(PROFILE.length - 2, Math.floor(f));
  const u = f - i;
  const [r0, y0] = PROFILE[i]!;
  const [r1, y1] = PROFILE[i + 1]!;
  return [(r0 + (r1 - r0) * u) * RADIUS, MOUTH + (y0 + (y1 - y0) * u) * (BALLOON_HEIGHT - MOUTH)];
}

// The panel at `height` (0 mouth to 1 crown) of gore `gore`.
function panelColour(variant: BalloonVariant, height: number, gore: number): number {
  if (variant === 'coral') return gore % 2 === 0 ? CORAL : CORAL_DARK;
  // Flames lick up from the mouth.
  if (height < 0.28) return height < 0.08 || (gore % 2 === 0 && height < 0.28) || height < 0.15 ? RED : GREEN;
  if (height > 0.66 && height < 0.73) return RED;
  if (height < 0.5) return gore % 2 === 0 ? LIME : 0xbdce2c;
  return Math.floor(height * 18) % 2 === 0 ? LIME : GREEN;
}

function painted(geometry: THREE.BufferGeometry, colour: number): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.deleteAttribute('uv');
  const rgb = new THREE.Color(colour).toArray();
  flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.getAttribute('position').count }, () => rgb).flat(), 3));
  return flat;
}

function envelope(variant: BalloonVariant, detail: BalloonDetail): THREE.BufferGeometry {
  const rings = detail === 'near' ? 40 : 14;
  // Points across one gore; the near one bulges between its load tapes.
  const across = detail === 'near' ? 5 : 1;
  const gores = detail === 'near' ? GORES : 24;
  const positions: number[] = [];
  const colours: number[] = [];
  const normals: number[] = [];
  const colour = new THREE.Color();
  // The near one is smooth within each gore and creased at the tapes; the far one is smooth all round.
  const patches = detail === 'near' ? gores : 1;
  const span = detail === 'near' ? across : gores;
  for (let patch = 0; patch < patches; patch++) {
    const grid: number[] = [];
    const index: number[] = [];
    for (let ring = 0; ring <= rings; ring++) {
      const [radius, y] = profileAt(ring / rings);
      for (let step = 0; step <= span; step++) {
        const at = patch * span + step;
        const angle = (at / (gores * across)) * Math.PI * 2;
        const bulge = across > 1 ? 1 + 0.05 * Math.sin((Math.PI * (at % across)) / across) : 1;
        grid.push(Math.cos(angle) * radius * bulge, y, -Math.sin(angle) * radius * bulge);
      }
    }
    for (let ring = 0; ring < rings; ring++) {
      for (let step = 0; step < span; step++) {
        const a = ring * (span + 1) + step;
        const c = a + span + 1;
        index.push(a, a + 1, c + 1, a, c + 1, c);
      }
    }
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    sheet.setIndex(index);
    sheet.computeVertexNormals();
    const normal = sheet.getAttribute('normal');
    // Join the two edges of a whole turn.
    if (patches === 1) {
      for (let ring = 0; ring <= rings; ring++) {
        const first = ring * (span + 1);
        const n = new THREE.Vector3().fromBufferAttribute(normal, first).add(new THREE.Vector3().fromBufferAttribute(normal, first + span)).normalize();
        normal.setXYZ(first, n.x, n.y, n.z);
        normal.setXYZ(first + span, n.x, n.y, n.z);
      }
    }
    index.forEach((v, k) => {
      const face = Math.floor(k / 6);
      const step = face % span;
      const gore = detail === 'near' ? patch : step;
      colour.set(panelColour(variant, (Math.floor(face / span) + 0.5) / rings, gore));
      if (detail === 'near' && step === 0) colour.multiplyScalar(0.88);
      positions.push(grid[v * 3]!, grid[v * 3 + 1]!, grid[v * 3 + 2]!);
      normals.push(normal.getX(v), normal.getY(v), normal.getZ(v));
      colours.push(colour.r, colour.g, colour.b);
    });
    sheet.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

const block = (w: number, h: number, d: number, x: number, y: number, z: number, colour: number) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour);

function rod(from: THREE.Vector3, to: THREE.Vector3, radius: number, colour: number, sides = 5): THREE.BufferGeometry {
  const along = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return painted(geometry, colour);
}

// The basket, the burner and the ropes up to the mouth.
function gondola(detail: BalloonDetail): THREE.BufferGeometry[] {
  if (detail === 'far') return [block(2.4, 1.3, 1.8, 0, 0.65, 0, WICKER)];
  const parts = [block(2.4, 0.12, 1.8, 0, 0.06, 0, WICKER_DARK)];
  // Woven walls: courses of wicker, set in and out in turn, with a padded leather rim.
  for (let course = 0; course < 9; course++) {
    const y = 0.18 + course * 0.12;
    const out = course % 2 === 0 ? 0.02 : -0.01;
    const colour = course % 2 === 0 ? WICKER : WICKER_DARK;
    for (const s of [-1, 1]) parts.push(block(2.4 + out, 0.12, 0.08, 0, y, s * (0.86 + out), colour), block(0.08, 0.12, 1.66, s * (1.16 + out), y, 0, colour));
  }
  for (const s of [-1, 1]) parts.push(block(2.5, 0.1, 0.14, 0, 1.28, s * 0.87, WICKER_DARK), block(0.14, 0.1, 1.62, s * 1.18, 1.28, 0, WICKER_DARK));
  for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) parts.push(block(0.05, 1.12, 0.05, k * 0.36, 0.68, s * 0.91, WICKER_DARK));
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      // Uprights to the burner frame and ropes on to the mouth.
      parts.push(rod(v(x * 1.1, 1.3, z * 0.8), v(x * 0.55, 2.6, z * 0.45), 0.04, ROPE));
      for (const spread of [0, 0.5]) {
        const angle = Math.atan2(z, x) + spread * x * z * 0.7;
        parts.push(rod(v(x * 0.55, 2.6, z * 0.45), v(Math.cos(angle) * RADIUS * 0.165, MOUTH + 0.05, Math.sin(angle) * RADIUS * 0.165), 0.022, ROPE));
      }
    }
  }
  for (const s of [-1, 1]) {
    parts.push(rod(v(-0.55, 2.6, s * 0.45), v(0.55, 2.6, s * 0.45), 0.04, STEEL), rod(v(s * 0.55, 2.6, -0.45), v(s * 0.55, 2.6, 0.45), 0.04, STEEL));
    parts.push(rod(v(s * 0.24, 2.6, 0), v(s * 0.24, 3.0, 0), 0.16, STEEL, 10));
    parts.push(painted(new THREE.ConeGeometry(0.14, 0.9, 8).translate(s * 0.24, 3.45, 0), 0xffa22a));
    // Gas cylinders standing in two corners.
    parts.push(painted(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 10).translate(s * 0.85, 0.57, s * 0.5), STEEL));
  }
  parts.push(rod(v(-0.55, 2.6, 0), v(0.55, 2.6, 0), 0.03, STEEL));
  return parts;
}

// One balloon as one geometry with vertex colours; its origin is under the basket's floor.
export function balloonGeometry(variant: BalloonVariant, detail: BalloonDetail): THREE.BufferGeometry {
  const parts = [envelope(variant, detail), ...gondola(detail)];
  const merged = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return merged;
}

const material = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });

export function createBalloon(variant: BalloonVariant, detail: BalloonDetail): THREE.Mesh {
  const mesh = new THREE.Mesh(balloonGeometry(variant, detail), material());
  mesh.name = `balloon-${variant}`;
  return mesh;
}

interface Flight {
  variant: BalloonVariant;
  // Where it hangs from the point it follows: bearing from the course's first heading (rad), distance and height (m).
  bearing: number;
  distance: number;
  height: number;
}

const FLIGHT: readonly Flight[] = [
  { variant: 'striped', bearing: -0.32, distance: 210, height: 52 },
  { variant: 'striped', bearing: 0.14, distance: 330, height: 88 },
  { variant: 'striped', bearing: 0.55, distance: 250, height: 40 },
  { variant: 'striped', bearing: -0.95, distance: 340, height: 66 },
  { variant: 'striped', bearing: 2.6, distance: 260, height: 70 },
  { variant: 'coral', bearing: -0.08, distance: 390, height: 46 },
  { variant: 'coral', bearing: 1.5, distance: 280, height: 58 },
];
// The share of the camera's travel they follow, so that they stay far off and still pass slowly.
const FOLLOW = 0.9;

export interface SkyBalloons {
  readonly group: THREE.Group;
  update(seconds: number, camera: { x: number; z: number }): void;
  dispose(): void;
}

export function createSkyBalloons(course: BuiltCourse): SkyBalloons {
  const ahead = routeFrame(course).pointAt(0);
  const heading = Math.atan2(ahead.tx, -ahead.tz);
  const group = new THREE.Group();
  const kinds = (['striped', 'coral'] as const).map((variant) => {
    const flights = FLIGHT.filter((flight) => flight.variant === variant);
    const mesh = new THREE.InstancedMesh(balloonGeometry(variant, 'far'), material(), flights.length);
    mesh.name = `balloons-${variant}`;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, flights };
  });
  const place = new THREE.Matrix4();
  return {
    group,
    update(seconds, camera) {
      for (const { mesh, flights } of kinds) {
        flights.forEach((flight, i) => {
          const phase = flight.bearing * 7 + flight.distance;
          const bearing = heading + flight.bearing;
          const x = camera.x * FOLLOW + Math.sin(bearing) * flight.distance + Math.sin(seconds * 0.03 + phase) * 12;
          const z = camera.z * FOLLOW - Math.cos(bearing) * flight.distance + Math.cos(seconds * 0.023 + phase) * 12;
          const y = flight.height + Math.sin(seconds * 0.22 + phase) * 1.6;
          mesh.setMatrixAt(i, place.makeRotationY(phase).setPosition(x, y, z));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const { mesh } of kinds) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
    },
  };
}
