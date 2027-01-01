import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { TerminalBatch, type AddOptions, type GroupName, type Surface } from '../terminal/terminalBatch';
import type { Brush } from '../terminal/terminalShapes';
import { WALL } from './walkFacade';

// The airport's batch in the light of dawn, merged by surface. Surfaces with the same key share a mesh, whatever their kind of light.

export interface Pool {
  x: number;
  y: number;
  z: number;
  reach: number;
  colour: readonly [number, number, number];
}

// Darkening under a cornice or a balcony: from `y` down by `drop`, for what stands at or behind `z`.
export interface Shade {
  x0: number;
  x1: number;
  y: number;
  z: number;
  drop: number;
  strength: number;
}

export interface Light {
  pools: Pool[];
  shades: Shade[];
}

export const newLight = (): Light => ({ pools: [], shades: [] });

// Factors of a colour (linear): cool from above, a low warm sun from the right, pools of lamps and shop windows.
export function dawnLight(light: Light, x: number, y: number, z: number, nx: number, ny: number, nz: number): [number, number, number] {
  const sky = 0.82 + 0.3 * Math.max(0, ny);
  const sun = Math.max(0, nx * 0.62 + ny * 0.42 + nz * 0.66);
  let r = 0.52 * sky + 0.64 * sun;
  let g = 0.6 * sky + 0.49 * sun;
  let b = 0.82 * sky + 0.34 * sun;
  let dim = ny < -0.5 ? 0.6 : 1;
  if (Math.abs(ny) < 0.5 && y < 0.8) dim *= 0.68 + 0.4 * Math.max(0, y);
  for (const s of light.shades) if (x >= s.x0 && x <= s.x1 && z <= s.z && y <= s.y && y > s.y - s.drop) dim *= 1 - s.strength * (1 - (s.y - y) / s.drop);
  r *= dim;
  g *= dim;
  b *= dim;
  for (const p of light.pools) {
    const dx = p.x - x;
    const dy = p.y - y;
    const dz = p.z - z;
    const d = Math.hypot(dx, dy, dz);
    if (d >= p.reach) continue;
    const k = (1 - d / p.reach) ** 2 * (0.3 + 0.7 * Math.max(0, (nx * dx + ny * dy + nz * dz) / (d || 1)));
    r += p.colour[0] * k;
    g += p.colour[1] * k;
    b += p.colour[2] * k;
  }
  return [r, g, b];
}

export function walkMaterial(s: Surface): THREE.MeshBasicMaterial {
  const see = s.kind === 'glass' || s.kind === 'decal';
  const material = new THREE.MeshBasicMaterial({ map: s.map, vertexColors: true, side: s.doubleSide || see ? THREE.DoubleSide : THREE.FrontSide, toneMapped: false, fog: false });
  if (s.cutout) material.alphaTest = 0.3;
  if (s.layer) Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -s.layer, polygonOffsetUnits: -2 * s.layer });
  if (see) Object.assign(material, { forceSinglePass: true, transparent: true, depthWrite: false, opacity: s.opacity ?? 1 });
  // One mesh for light and shadow: a colour is added to what is behind, black with its alpha darkens it.
  if (s.kind === 'decal') Object.assign(material, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  material.name = s.key;
  return material;
}

interface Bucket {
  surface: Surface;
  positions: number[];
  uvs: number[];
  colours: number[];
  indices: number[];
}

const point = new THREE.Vector3();
const normal = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();
const tint = new THREE.Color();
const box = new THREE.Box3();
const IDENTITY = new THREE.Matrix4();

// Where the home stands, in the stretch's metres. What belongs to the fronts is left out under it, piece by piece;
// a piece of furniture stays whole in front of it, or goes whole when it stands before the door.
export interface Gap {
  // The house's width, and how far out from the wall a front's piece may stand behind it.
  x0: number;
  x1: number;
  z: number;
  // The door's own width, and the door zone that no furniture may touch.
  door: { x0: number; x1: number };
  zone: { x0: number; x1: number };
}

// A piece of furniture as it was built: its span along the street and how far back it reaches.
export interface Unit {
  name: string;
  x0: number;
  x1: number;
  z0: number;
  triangles: number;
}

export class WalkBatch extends TerminalBatch {
  private readonly merged = new Map<string, Bucket>();

  private held: [Surface, THREE.BufferGeometry, AddOptions][] | null = null;
  private readonly units: Unit[] = [];
  private readonly gone: string[] = [];

  constructor(
    readonly light: Light = newLight(),
    private readonly materials = new Map<string, THREE.MeshBasicMaterial>(),
    private readonly gap: Gap | null = null,
  ) {
    super();
  }

  override add(_group: GroupName, _zone: ZoneName, surface: Surface, geometry: THREE.BufferGeometry, options: AddOptions = {}): void {
    if (this.held) {
      this.held.push([surface, geometry.clone(), { ...options, matrix: options.matrix?.clone() }]);
      return;
    }
    const gap = this.gap;
    if (gap) {
      geometry.computeBoundingBox();
      box.copy(geometry.boundingBox!).applyMatrix4(options.matrix ?? IDENTITY);
      const front = box.min.z < -2;
      if (front && box.max.z > gap.z && box.max.x > gap.x0 && box.min.x < gap.x1) return;
      // Nothing of the fronts shows in the hall behind the open door.
      if (front && box.max.z > WALL + 0.02 && box.max.x > gap.door.x0 && box.min.x < gap.door.x1) return;
    }
    this.pour(surface, geometry, options);
  }

  // What is built inside is one thing: whole, or not at all. `clear` is what it must keep out of, the door zone if not said.
  unit(name: string, build: () => void, clear: { x0: number; x1: number } | null = this.gap?.zone ?? null): void {
    this.held = [];
    build();
    const pieces = this.held;
    this.held = null;
    const span = new THREE.Box3();
    let triangles = 0;
    for (const [surface, geometry, options] of pieces) {
      triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      // Light and shadow are no part of its shape.
      if (surface.kind === 'decal') continue;
      geometry.computeBoundingBox();
      span.union(box.copy(geometry.boundingBox!).applyMatrix4(options.matrix ?? IDENTITY));
    }
    const out = clear !== null && span.max.x > clear.x0 && span.min.x < clear.x1;
    if (out) this.gone.push(name);
    else this.units.push({ name, x0: span.min.x, x1: span.max.x, z0: span.min.z, triangles });
    for (const [surface, geometry, options] of pieces) {
      if (!out) this.pour(surface, geometry, options);
      geometry.dispose();
    }
  }

  get homeGap(): Gap | null {
    return this.gap;
  }

  private pour(surface: Surface, geometry: THREE.BufferGeometry, options: AddOptions): void {
    const matrix = options.matrix ?? IDENTITY;
    let bucket = this.merged.get(surface.key);
    if (!bucket) this.merged.set(surface.key, (bucket = { surface, positions: [], uvs: [], colours: [], indices: [] }));
    normalMatrix.getNormalMatrix(matrix);
    const flip = matrix.determinant() < 0;
    const position = geometry.getAttribute('position');
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const normals = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const own = geometry.getAttribute('color');
    const first = bucket.positions.length / 3;
    tint.setHex(options.colour ?? (surface.map ? 0xffffff : (surface.fallback ?? 0xffffff)), THREE.SRGBColorSpace);
    const gain = options.gain ?? 1;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize();
      bucket.positions.push(point.x, point.y, point.z);
      if (surface.repeat) {
        const flat = Math.abs(normal.y) >= 0.7;
        const along = flat || Math.abs(normal.z) >= Math.abs(normal.x) ? point.x : point.z;
        bucket.uvs.push(along / surface.repeat, (flat ? -point.z : point.y) / surface.repeat);
      } else if (uv) bucket.uvs.push(uv.getX(i), uv.getY(i));
      else bucket.uvs.push(0, 0);
      const l = surface.kind === 'baked' ? dawnLight(this.light, point.x, point.y, point.z, normal.x, normal.y, normal.z) : [1, 1, 1];
      bucket.colours.push(tint.r * l[0]! * gain * (own ? own.getX(i) : 1), tint.g * l[1]! * gain * (own ? own.getY(i) : 1), tint.b * l[2]! * gain * (own ? own.getZ(i) : 1));
      if (surface.kind === 'decal') bucket.colours.push(tint.r + tint.g + tint.b === 0 ? 0.75 : 0);
    }
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const a = first + (index ? index.getX(i) : i);
      const b = first + (index ? index.getX(i + 1) : i + 1);
      const c = first + (index ? index.getX(i + 2) : i + 2);
      if (flip) bucket.indices.push(a, c, b);
      else bucket.indices.push(a, b, c);
    }
  }

  override build(_options: { shadows: boolean } = { shadows: false }): Map<GroupName, THREE.Group> {
    const group = new THREE.Group();
    group.name = 'walk';
    group.userData.units = this.units;
    group.userData.gone = this.gone;
    for (const { surface, positions, uvs, colours, indices } of this.merged.values()) {
      let material = this.materials.get(surface.key);
      if (!material) this.materials.set(surface.key, (material = walkMaterial(surface)));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, surface.kind === 'decal' ? 4 : 3));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = surface.key;
      mesh.renderOrder = surface.kind === 'glass' ? 3 : surface.kind === 'decal' ? 2 : 0;
      group.add(mesh);
    }
    return new Map([['shell', group]]);
  }

  brush(): Brush {
    return { batch: this, group: 'shell', zone: 'shell' as ZoneName };
  }
}
