import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { DetailMesh, EVERY, PartList, Pieces } from '../arrivalDetail';
import { bakedLight } from './terminalLight';

// Every piece of the terminal is poured into one mesh per material, the whole building through; what is out of sight or far off is left out of the mesh piece by piece.

// 'baked': unlit, its light in the vertex colours. 'lit': outdoors, lit by the sun. 'glass': see-through. 'glow': a lamp or a screen. 'decal': soft shadows and paint laid on a floor.
export type SurfaceKind = 'baked' | 'lit' | 'glass' | 'glow' | 'decal';

export interface Surface {
  key: string;
  kind: SurfaceKind;
  map: THREE.Texture | null;
  // Metres to one repeat of the map where the mesh's uvs are taken from the world.
  repeat?: number;
  // Shown where the map did not load.
  fallback?: number;
  cutout?: boolean;
  doubleSide?: boolean;
  // Draws over what it lies on.
  layer?: number;
  opacity?: number;
}

export interface AddOptions {
  matrix?: THREE.Matrix4;
  colour?: number;
  // Multiplies the light: under 1 for recesses, over 1 for brass and lit things.
  gain?: number;
  // The levels of detail it is part of; all of them when left out.
  levels?: number;
  // Where on the surface's map the geometry's own picture lies: the corner and the size, in uvs.
  cell?: readonly [number, number, number, number];
}

// The group the hall's and the lounge's ceiling is in, hidden from a camera above it.
export type GroupName = ZoneName | 'shell' | 'roof';

interface Bucket {
  surface: Surface;
  positions: number[];
  normals: number[];
  uvs: number[];
  colours: number[];
  indices: number[];
  parts: PartList;
}

// The side of the squares that what belongs to no single thing (walls, floors) is hidden by, in metres.
const SQUARE = 8;

export interface Built {
  meshes: DetailMesh[];
  pieces: Pieces<GroupName>;
}

// Baked and glowing things differ only in the colours of their vertices: one material draws both.
const lookOf = (s: Surface): string => [s.map?.uuid ?? '', s.kind === 'glow' ? 'baked' : s.kind, s.cutout === true, s.doubleSide === true, s.layer ?? 0, s.opacity ?? ''].join('|');

const point = new THREE.Vector3();
const normal = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();
const tint = new THREE.Color();
const IDENTITY = new THREE.Matrix4();

export class TerminalBatch {
  private readonly buckets = new Map<string, Bucket>();
  private readonly pieces = new Pieces<GroupName>();
  private readonly known = new Map<string, number>();
  private things = 0;
  private thing: number | null = null;
  // Whether it tells near from far. The trolley run and the flight home have batches of their own that do not: they take every shape once.
  readonly detailed: boolean;

  constructor(options: { detailed?: boolean } = {}) {
    this.detailed = options.detailed === true;
  }

  // Everything poured by `pour` is one thing: near or far, seen or not, as a whole.
  one(pour: () => void): void {
    if (this.thing !== null) return pour();
    this.thing = ++this.things;
    pour();
    this.thing = null;
  }

  private pieceOf(group: GroupName, geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): number {
    let key = `${this.thing}|${group}`;
    if (this.thing === null) {
      point.fromBufferAttribute(geometry.getAttribute('position'), 0).applyMatrix4(matrix);
      key = `${Math.floor(point.x / SQUARE)},${Math.floor(point.z / SQUARE)}|${group}`;
    }
    let piece = this.known.get(key);
    if (piece === undefined) this.known.set(key, (piece = this.pieces.add(group)));
    return piece;
  }

  // `lightZone` is the zone whose lamps light the piece; the group is what hides it.
  add(group: GroupName, lightZone: ZoneName, surface: Surface, geometry: THREE.BufferGeometry, options: AddOptions = {}): void {
    const look = lookOf(surface);
    let bucket = this.buckets.get(look);
    if (!bucket) this.buckets.set(look, (bucket = { surface, positions: [], normals: [], uvs: [], colours: [], indices: [], parts: new PartList() }));
    const matrix = options.matrix ?? IDENTITY;
    const piece = this.pieceOf(group, geometry, matrix);
    normalMatrix.getNormalMatrix(matrix);
    const flip = matrix.determinant() < 0;
    const position = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const own = geometry.getAttribute('color');
    const first = bucket.positions.length / 3;
    tint.setHex(options.colour ?? (surface.map ? 0xffffff : (surface.fallback ?? 0xffffff)), THREE.SRGBColorSpace);
    if (!surface.map && options.colour === undefined && surface.fallback !== undefined) tint.setHex(surface.fallback, THREE.SRGBColorSpace);
    const gain = options.gain ?? 1;
    const { cell } = options;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize();
      bucket.positions.push(point.x, point.y, point.z);
      this.pieces.grow(piece, point.x, point.y, point.z);
      bucket.normals.push(normal.x, normal.y, normal.z);
      if (surface.repeat) {
        const flat = Math.abs(normal.y) >= 0.7;
        const along = flat || Math.abs(normal.z) >= Math.abs(normal.x) ? point.x : point.z;
        bucket.uvs.push(along / surface.repeat, (flat ? -point.z : point.y) / surface.repeat);
      } else if (uv && cell) bucket.uvs.push(cell[0] + THREE.MathUtils.clamp(uv.getX(i), 0, 1) * cell[2], cell[1] + THREE.MathUtils.clamp(uv.getY(i), 0, 1) * cell[3]);
      else if (uv) bucket.uvs.push(uv.getX(i), uv.getY(i));
      else bucket.uvs.push(0, 0);
      let r = tint.r;
      let g = tint.g;
      let b = tint.b;
      if (own) {
        r *= own.getX(i);
        g *= own.getY(i);
        b *= own.getZ(i);
      }
      if (surface.kind === 'baked' || surface.kind === 'decal') {
        const light = surface.kind === 'decal' ? [1, 1, 1] : bakedLight(point.x, point.y, point.z, normal.x, normal.y, normal.z, lightZone);
        r *= light[0]! * gain;
        g *= light[1]! * gain;
        b *= light[2]! * gain;
      } else {
        r *= gain;
        g *= gain;
        b *= gain;
      }
      bucket.colours.push(r, g, b);
    }
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    bucket.parts.add(piece, options.levels ?? EVERY, bucket.indices.length, count);
    for (let i = 0; i < count; i += 3) {
      const a = first + (index ? index.getX(i) : i);
      const b = first + (index ? index.getX(i + 1) : i + 1);
      const c = first + (index ? index.getX(i + 2) : i + 2);
      if (flip) bucket.indices.push(a, c, b);
      else bucket.indices.push(a, b, c);
    }
  }

  // All of it as one group.
  build(options: { shadows: boolean }): Map<GroupName, THREE.Group> {
    const group = new THREE.Group();
    group.add(...this.meshes(options).meshes);
    return new Map([['shell', group]]);
  }

  meshes(options: { shadows: boolean }): Built {
    const material = (s: Surface): THREE.Material => {
      const side = s.doubleSide ? THREE.DoubleSide : THREE.FrontSide;
      const shared = { map: s.map, vertexColors: true, side, ...(s.cutout ? { alphaTest: 0.45 } : {}) };
      const offset = s.layer ? { polygonOffset: true, polygonOffsetFactor: -s.layer, polygonOffsetUnits: -2 * s.layer } : {};
      if (s.kind === 'lit') return new THREE.MeshStandardMaterial({ ...shared, ...offset, roughness: 0.75, metalness: 0.05 });
      if (s.kind === 'glass') return new THREE.MeshBasicMaterial({ ...shared, side: THREE.DoubleSide, transparent: true, opacity: s.opacity ?? 0.16, depthWrite: false, toneMapped: false });
      if (s.kind === 'decal') return new THREE.MeshBasicMaterial({ ...shared, ...offset, transparent: true, depthWrite: false, toneMapped: false, opacity: s.opacity ?? 1 });
      return new THREE.MeshBasicMaterial({ ...shared, ...offset, toneMapped: false });
    };
    const meshes = [...this.buckets.values()].map(({ surface, positions, normals, uvs, colours, indices, parts }) => {
      const lit = surface.kind === 'lit';
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      if (lit) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      geometry.setIndex(indices);
      const made = material(surface);
      made.name = surface.key;
      const mesh = new DetailMesh(geometry, made, parts.parts, this.pieces);
      mesh.name = `terminal:${surface.key}`;
      mesh.castShadow = mesh.receiveShadow = lit && options.shadows;
      if (surface.kind === 'glass') mesh.renderOrder = 3;
      if (surface.kind === 'decal') mesh.renderOrder = 1;
      return mesh;
    });
    return { meshes, pieces: this.pieces };
  }
}
