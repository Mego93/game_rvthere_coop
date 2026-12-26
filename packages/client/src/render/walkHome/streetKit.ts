import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { streetLight, type Glow } from './streetLight';

// The street's shapes. Each is made once and stamped into a bay's one mesh, with the dawn worked into its colours.

export interface PourOptions {
  // Unlit: a factor of the colour, for what gives its own light.
  glow?: number;
  // A further factor at each point, in the street's coordinates.
  shade?: (x: number, y: number, z: number) => number;
}

const IDENTITY = new THREE.Matrix4();
const point = new THREE.Vector3();
const normal = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();
const tint = new THREE.Color();

export class Mesher {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];
  private readonly alpha: boolean;
  glows: Glow[] = [];

  constructor(options: { alpha?: boolean } = {}) {
    this.alpha = options.alpha ?? false;
  }

  get empty(): boolean {
    return this.indices.length === 0;
  }

  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4 = IDENTITY, colour = 0xffffff, options: PourOptions = {}): void {
    normalMatrix.getNormalMatrix(matrix);
    const flip = matrix.determinant() < 0;
    const position = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const own = geometry.getAttribute('color');
    const uv = geometry.getAttribute('uv');
    const first = this.positions.length / 3;
    tint.setHex(colour, THREE.SRGBColorSpace);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize();
      this.positions.push(point.x, point.y, point.z);
      this.uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      const light = options.glow === undefined ? streetLight(point.x, point.y, point.z, normal.x, normal.y, normal.z, this.glows) : [options.glow, options.glow, options.glow];
      const k = options.shade ? options.shade(point.x, point.y, point.z) : 1;
      this.colours.push(tint.r * light[0]! * k * (own ? own.getX(i) : 1), tint.g * light[1]! * k * (own ? own.getY(i) : 1), tint.b * light[2]! * k * (own ? own.getZ(i) : 1));
      if (this.alpha) this.colours.push(own && own.itemSize === 4 ? own.getW(i) : 1);
    }
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const a = first + (index ? index.getX(i) : i);
      const b = first + (index ? index.getX(i + 1) : i + 1);
      const c = first + (index ? index.getX(i + 2) : i + 2);
      if (flip) this.indices.push(a, c, b);
      else this.indices.push(a, b, c);
    }
  }

  build(options: { uv?: boolean } = {}): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, this.alpha ? 4 : 3));
    if (options.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
  }
}

export const at = (x: number, y: number, z: number, options: { yaw?: number; pitch?: number; roll?: number; sx?: number; sy?: number; sz?: number } = {}): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(options.pitch ?? 0, options.yaw ?? 0, options.roll ?? 0)),
    new THREE.Vector3(options.sx ?? 1, options.sy ?? 1, options.sz ?? 1),
  );

// A rectangle, its foot at y 0, with a half round on top when `round`.
export function opening(w: number, h: number, round: boolean, inset = 0): THREE.Shape {
  const half = w / 2 - inset;
  const shape = new THREE.Shape();
  shape.moveTo(-half, inset);
  shape.lineTo(half, inset);
  if (round) {
    shape.lineTo(half, h - w / 2);
    shape.absarc(0, h - w / 2, half, 0, Math.PI, false);
  } else {
    shape.lineTo(half, h - inset);
    shape.lineTo(-half, h - inset);
  }
  shape.closePath();
  return shape;
}

export interface Kit {
  // Geometry kept by name.
  cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry;
  box(m: Mesher, x: number, y: number, z: number, w: number, h: number, d: number, colour: number, options?: PourOptions & { round?: number; yaw?: number; roll?: number; pitch?: number }): void;
  // A grid facing +z, fine enough for pools of light to show.
  wall(m: Mesher, x0: number, x1: number, y0: number, y1: number, z: number, colour: number, options?: PourOptions & { step?: number }): void;
  // A grid facing up.
  floor(m: Mesher, x0: number, x1: number, z0: number, z1: number, y: number, colour: number, options?: PourOptions & { step?: number }): void;
  // A moulding along x: its outline is [depth, height] pairs, from the wall outward.
  moulding(m: Mesher, x0: number, x1: number, y: number, z: number, outline: readonly (readonly [number, number])[], colour: number, options?: PourOptions): void;
  turned(m: Mesher, x: number, y: number, z: number, outline: readonly (readonly [number, number])[], colour: number, segments?: number, options?: PourOptions): void;
  rod(m: Mesher, from: readonly [number, number, number], to: readonly [number, number, number], radius: number, colour: number, options?: PourOptions & { segments?: number }): void;
  // A flat shape given a thickness, its foot at y; its back face at z.
  slab(m: Mesher, key: string, shape: () => THREE.Shape, depth: number, matrix: THREE.Matrix4, colour: number, options?: PourOptions): void;
  dispose(): void;
}

export function createKit(): Kit {
  const cache = new Map<string, THREE.BufferGeometry>();
  const cached: Kit['cached'] = (key, make) => {
    let found = cache.get(key);
    if (!found) cache.set(key, (found = make()));
    return found;
  };
  const n = (v: number) => v.toFixed(3);
  const grid = (w: number, h: number, step: number) =>
    cached(`grid ${n(w)} ${n(h)} ${step}`, () => new THREE.PlaneGeometry(w, h, Math.max(1, Math.ceil(w / step)), Math.max(1, Math.ceil(h / step))));
  const scratch = new THREE.Matrix4();

  return {
    cached,
    box(m, x, y, z, w, h, d, colour, options = {}) {
      const round = Math.min(options.round ?? 0, w / 2.1, h / 2.1, d / 2.1);
      const geometry = cached(`box ${n(w)} ${n(h)} ${n(d)} ${n(round)}`, () => (round > 0 ? new RoundedBoxGeometry(w, h, d, 1, round) : new THREE.BoxGeometry(w, h, d)));
      m.add(geometry, at(x, y, z, options), colour, options);
    },
    wall(m, x0, x1, y0, y1, z, colour, options = {}) {
      if (x1 - x0 <= 0.001 || y1 - y0 <= 0.001) return;
      m.add(grid(x1 - x0, y1 - y0, options.step ?? 0.45), scratch.makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, z), colour, options);
    },
    floor(m, x0, x1, z0, z1, y, colour, options = {}) {
      if (x1 - x0 <= 0.001 || z1 - z0 <= 0.001) return;
      m.add(grid(x1 - x0, z1 - z0, options.step ?? 0.5), at((x0 + x1) / 2, y, (z0 + z1) / 2, { pitch: -Math.PI / 2 }), colour, options);
    },
    moulding(m, x0, x1, y, z, outline, colour, options = {}) {
      const length = x1 - x0;
      const geometry = cached(`mould ${n(length)} ${outline.join()}`, () => {
        const shape = new THREE.Shape(outline.map(([d, h]) => new THREE.Vector2(d, h)));
        const made = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, steps: Math.max(1, Math.ceil(length / 1.3)) });
        // Drawn in (depth, height), run along z; turned so that depth is +z and the run is +x.
        made.rotateY(-Math.PI / 2);
        made.scale(-1, 1, 1);
        const index = made.getIndex();
        if (!index) {
          const p = made.getAttribute('position') as THREE.BufferAttribute;
          const swap: number[] = [];
          for (let i = 0; i < p.count; i += 3) swap.push(i, i + 2, i + 1);
          made.setIndex(swap);
        }
        made.computeVertexNormals();
        made.translate(-length / 2, 0, 0);
        return made;
      });
      m.add(geometry, scratch.makeTranslation((x0 + x1) / 2, y, z), colour, options);
    },
    turned(m, x, y, z, outline, colour, segments = 10, options = {}) {
      const geometry = cached(`turned ${segments} ${outline.join()}`, () => new THREE.LatheGeometry(outline.map(([r, h]) => new THREE.Vector2(r, h)), segments));
      m.add(geometry, scratch.makeTranslation(x, y, z), colour, options);
    },
    rod(m, from, to, radius, colour, options = {}) {
      const segments = options.segments ?? 5;
      const geometry = cached(`rod ${segments}`, () => new THREE.CylinderGeometry(1, 1, 1, segments, 1, true));
      const a = new THREE.Vector3(...from);
      const way = new THREE.Vector3(...to).sub(a);
      const length = way.length();
      a.addScaledVector(way, 0.5);
      scratch.compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()), new THREE.Vector3(radius, length, radius));
      m.add(geometry, scratch, colour, options);
    },
    slab(m, key, shape, depth, matrix, colour, options = {}) {
      const geometry = cached(`slab ${key} ${depth}`, () => new THREE.ExtrudeGeometry(shape(), { depth, bevelEnabled: false, curveSegments: 8 }));
      m.add(geometry, matrix, colour, options);
    },
    dispose() {
      for (const geometry of cache.values()) geometry.dispose();
      cache.clear();
    },
  };
}
