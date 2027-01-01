import type { ClothingKind } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// Soft cloth and shoes, built lying on y = 0 with their length along z, the colours in the vertices.

type Outline = readonly (readonly [number, number])[];

// How finely cloth folds and shoes are rounded: a phone draws thirty of them.
const FINE = { edge: 0.09, cord: 5, round: 1 };
const PHONE = { edge: 0.19, cord: 3, round: 0.5 };
let detail = FINE;

function tinted(geometry: THREE.BufferGeometry, hex: string, shade = 1): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const colour = new THREE.Color(hex).multiplyScalar(shade);
  const count = flat.getAttribute('position').count;
  const array = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colour.toArray(array, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(array, 3));
  flat.deleteAttribute('uv');
  if (flat !== geometry) geometry.dispose();
  return flat;
}

const merged = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const out = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return out;
};

// A garment thrown down: its outline (x across, z along) with soft edges, then rumpled into folds.
function cloth(outline: Outline, hex: string, thick: number, seed: number, shade = 1): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const bevel = thick * 0.45;
  let geometry: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: thick - bevel, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 1 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel, 0);
  geometry = subdivide(geometry, detail.edge);
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const fold = Math.sin(x * 23 + seed + z * 9) * Math.sin(z * 19 - seed * 1.7) + 0.5 * Math.sin((x - z) * 37 + seed * 2.3);
    at.setY(i, y + Math.max(0, fold) * 0.028 * (0.35 + y / thick));
  }
  // Smooth over the folds, creased only where the cloth turns right back.
  const smooth = toCreasedNormals(geometry, 1.25);
  if (smooth !== geometry) geometry.dispose();
  return tinted(smooth, hex, shade);
}

// Splits every edge longer than `edge` once or more, so that a flat face can fold.
function subdivide(geometry: THREE.BufferGeometry, edge: number): THREE.BufferGeometry {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const at = source.getAttribute('position');
  const out: number[] = [];
  const split = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, depth: number) => {
    const [ab, bc, ca] = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)];
    const longest = Math.max(ab, bc, ca);
    if (longest <= edge || depth > 8) {
      out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      return;
    }
    const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b];
    const middle = p.clone().add(q).multiplyScalar(0.5);
    split(p, middle, r, depth + 1);
    split(middle, q, r, depth + 1);
  };
  for (let i = 0; i < at.count; i += 3) split(new THREE.Vector3().fromBufferAttribute(at, i), new THREE.Vector3().fromBufferAttribute(at, i + 1), new THREE.Vector3().fromBufferAttribute(at, i + 2), 0);
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  if (source !== geometry) source.dispose();
  geometry.dispose();
  return made;
}

// A line of stitching, a zip or a collar's edge: a thin rounded cord through the points.
function cord(points: readonly (readonly [number, number, number])[], radius: number, hex: string, shade = 1): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return tinted(new THREE.TubeGeometry(curve, Math.max(4, Math.round(points.length * 4 * detail.round)), radius, detail.cord, false), hex, shade);
}

const TOP: Outline = [
  [-0.1, -0.31], [-0.19, -0.29], [-0.36, -0.14], [-0.29, -0.05], [-0.19, -0.12], [-0.2, 0.29], [0, 0.31], [0.2, 0.29],
  [0.19, -0.12], [0.29, -0.05], [0.36, -0.14], [0.19, -0.29], [0.1, -0.31], [0.05, -0.26], [0, -0.25], [-0.05, -0.26],
];
const JACKET: Outline = [
  [-0.11, -0.33], [-0.23, -0.3], [-0.38, -0.02], [-0.42, 0.2], [-0.32, 0.23], [-0.23, -0.04], [-0.23, 0.31], [-0.02, 0.33], [0, 0.3], [0.02, 0.33],
  [0.23, 0.31], [0.23, -0.04], [0.32, 0.23], [0.42, 0.2], [0.38, -0.02], [0.23, -0.3], [0.11, -0.33], [0, -0.28],
];
const TROUSERS: Outline = [
  [-0.19, -0.4], [0.19, -0.4], [0.22, -0.05], [0.27, 0.4], [0.11, 0.42], [0.02, -0.08], [0, -0.1], [-0.02, -0.08], [-0.11, 0.42], [-0.27, 0.4], [-0.22, -0.05],
];

function top(hex: string): THREE.BufferGeometry {
  return merged([
    cloth(TOP, hex, 0.055, 1.3),
    cord([[-0.09, 0.08, -0.29], [-0.04, 0.085, -0.245], [0, 0.085, -0.235], [0.04, 0.085, -0.245], [0.09, 0.08, -0.29]], 0.014, hex, 0.7),
    cord([[-0.17, 0.07, 0.25], [0, 0.075, 0.27], [0.17, 0.07, 0.25]], 0.006, hex, 0.62),
  ]);
}

function jacket(hex: string): THREE.BufferGeometry {
  return merged([
    cloth(JACKET, hex, 0.085, 4.1),
    cord([[0, 0.105, -0.27], [0.004, 0.11, 0], [0, 0.1, 0.3]], 0.007, '#d9dbe0'),
    cord([[-0.11, 0.1, -0.32], [-0.09, 0.13, -0.24], [-0.015, 0.115, -0.2]], 0.026, hex, 0.66),
    cord([[0.11, 0.1, -0.32], [0.09, 0.13, -0.24], [0.015, 0.115, -0.2]], 0.026, hex, 0.66),
    cord([[-0.19, 0.11, 0.08], [-0.09, 0.115, 0.14]], 0.008, hex, 0.55),
    cord([[0.19, 0.11, 0.08], [0.09, 0.115, 0.14]], 0.008, hex, 0.55),
  ]);
}

function trousers(hex: string): THREE.BufferGeometry {
  return merged([
    cloth(TROUSERS, hex, 0.065, 2.6),
    cord([[-0.19, 0.085, -0.36], [0, 0.095, -0.37], [0.19, 0.085, -0.36]], 0.016, hex, 0.68),
    cord([[0, 0.09, -0.34], [0.012, 0.09, -0.2], [0, 0.085, -0.11]], 0.006, hex, 0.55),
    tinted(new THREE.SphereGeometry(0.016, 8, 6).translate(0.025, 0.098, -0.368), '#c9a24a'),
  ]);
}

// One shoe, its toe toward +z (a figure's front), standing on its sole.
export function shoeGeometry(hex: string, side: 'left' | 'right'): THREE.BufferGeometry {
  detail = FINE;
  return shoe(hex, side);
}

function shoe(hex: string, side: 'left' | 'right'): THREE.BufferGeometry {
  const sole = new THREE.Shape();
  sole.moveTo(0, -0.14);
  sole.bezierCurveTo(0.06, -0.14, 0.062, -0.06, 0.055, 0);
  sole.bezierCurveTo(0.05, 0.05, 0.072, 0.08, 0.06, 0.12);
  sole.bezierCurveTo(0.045, 0.165, -0.035, 0.165, -0.052, 0.11);
  sole.bezierCurveTo(-0.065, 0.06, -0.045, 0.02, -0.052, -0.04);
  sole.bezierCurveTo(-0.062, -0.1, -0.05, -0.14, 0, -0.14);
  const base = new THREE.ExtrudeGeometry(sole, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: detail === FINE ? 2 : 1, curveSegments: 8 * detail.round });
  base.rotateX(Math.PI / 2);
  base.translate(0, 0.028, 0);
  // The upper: a dome squashed low at the toe and drawn up at the heel.
  const upper = new THREE.SphereGeometry(1, 20 * detail.round + 2, 10 * detail.round, 0, Math.PI * 2, 0, Math.PI / 2);
  const at = upper.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const heel = Math.max(0, -z);
    at.setXYZ(i, x * (z > 0.35 ? 0.06 : 0.055), y * (0.062 + heel * 0.04 - Math.max(0, z) * 0.018), 0.008 + z * 0.146);
  }
  upper.computeVertexNormals();
  upper.translate(0, 0.034, 0);
  const collar = new THREE.TorusGeometry(0.038, 0.012, 6 * detail.round, 16 * detail.round);
  collar.rotateX(Math.PI / 2 - 0.18);
  collar.scale(1, 1, 1.25);
  collar.translate(0, 0.106, -0.068);
  const laces = [0.0, 0.03, 0.06].map((z) => cord([[-0.028, 0.088 - z * 0.22, z - 0.012], [0, 0.103 - z * 0.3, z], [0.028, 0.088 - z * 0.22, z + 0.012]], 0.0055, '#f4f1ea'));
  const made = merged([
    tinted(base, hex === '#222226' ? '#e8e6df' : '#ded8cc'),
    tinted(upper, hex),
    tinted(collar, hex, 0.6),
    ...laces,
  ]);
  if (side === 'right') mirror(made);
  return made;
}

// Flips x and keeps the faces turned outward.
function mirror(geometry: THREE.BufferGeometry): void {
  for (const name of ['position', 'normal', 'color']) {
    const attribute = geometry.getAttribute(name) as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;
    if (name !== 'color') for (let i = 0; i < attribute.count; i++) array[i * 3] = -array[i * 3]!;
    for (let i = 0; i < attribute.count; i += 3)
      for (let k = 0; k < 3; k++) [array[(i + 1) * 3 + k], array[(i + 2) * 3 + k]] = [array[(i + 2) * 3 + k]!, array[(i + 1) * 3 + k]!];
  }
}

export function thingGeometry(kind: ClothingKind, hex: string, size = 1, lite = false): THREE.BufferGeometry {
  detail = lite ? PHONE : FINE;
  const made = kind === 'top' ? top(hex) : kind === 'jacket' ? jacket(hex) : kind === 'trousers' ? trousers(hex) : shoe(hex, kind === 'shoeLeft' ? 'left' : 'right');
  // A shoe on the floor is drawn a little over its worn size, to be seen.
  const scale = size * (kind.startsWith('shoe') ? 1.15 : 1);
  return made.scale(scale, scale, scale);
}
