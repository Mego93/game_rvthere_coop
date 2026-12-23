import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { bakedLight } from './terminalLight';

// Every piece of the terminal is poured into one mesh per group and surface, so a whole furnished room costs a handful of draw calls.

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
}

const point = new THREE.Vector3();
const normal = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();
const tint = new THREE.Color();
const IDENTITY = new THREE.Matrix4();

export class TerminalBatch {
  private readonly buckets = new Map<string, Map<string, Bucket>>();

  // `lightZone` is the zone whose lamps light the piece; the group is what hides it.
  add(group: GroupName, lightZone: ZoneName, surface: Surface, geometry: THREE.BufferGeometry, options: AddOptions = {}): void {
    let surfaces = this.buckets.get(group);
    if (!surfaces) this.buckets.set(group, (surfaces = new Map()));
    let bucket = surfaces.get(surface.key);
    if (!bucket) surfaces.set(surface.key, (bucket = { surface, positions: [], normals: [], uvs: [], colours: [], indices: [] }));
    const matrix = options.matrix ?? IDENTITY;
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
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize();
      bucket.positions.push(point.x, point.y, point.z);
      bucket.normals.push(normal.x, normal.y, normal.z);
      if (surface.repeat) {
        const flat = Math.abs(normal.y) >= 0.7;
        const along = flat || Math.abs(normal.z) >= Math.abs(normal.x) ? point.x : point.z;
        bucket.uvs.push(along / surface.repeat, (flat ? -point.z : point.y) / surface.repeat);
      } else if (uv) bucket.uvs.push(uv.getX(i), uv.getY(i));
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
    for (let i = 0; i < count; i += 3) {
      const a = first + (index ? index.getX(i) : i);
      const b = first + (index ? index.getX(i + 1) : i + 1);
      const c = first + (index ? index.getX(i + 2) : i + 2);
      if (flip) bucket.indices.push(a, c, b);
      else bucket.indices.push(a, b, c);
    }
  }

  // One THREE.Group per group name, a mesh per surface in it.
  build(options: { shadows: boolean }): Map<GroupName, THREE.Group> {
    const materials = new Map<string, THREE.Material>();
    const material = (s: Surface): THREE.Material => {
      let made = materials.get(s.key);
      if (made) return made;
      const side = s.doubleSide ? THREE.DoubleSide : THREE.FrontSide;
      const shared = { map: s.map, vertexColors: true, side, ...(s.cutout ? { alphaTest: 0.45 } : {}) };
      const offset = s.layer ? { polygonOffset: true, polygonOffsetFactor: -s.layer, polygonOffsetUnits: -2 * s.layer } : {};
      if (s.kind === 'lit') made = new THREE.MeshStandardMaterial({ ...shared, ...offset, roughness: 0.75, metalness: 0.05 });
      else if (s.kind === 'glass') made = new THREE.MeshBasicMaterial({ ...shared, side: THREE.DoubleSide, transparent: true, opacity: s.opacity ?? 0.16, depthWrite: false, toneMapped: false });
      else if (s.kind === 'decal') made = new THREE.MeshBasicMaterial({ ...shared, ...offset, transparent: true, depthWrite: false, toneMapped: false, opacity: s.opacity ?? 1 });
      else made = new THREE.MeshBasicMaterial({ ...shared, ...offset, toneMapped: false });
      made.name = s.key;
      materials.set(s.key, made);
      return made;
    };
    const out = new Map<GroupName, THREE.Group>();
    for (const [name, surfaces] of this.buckets) {
      const group = new THREE.Group();
      group.name = `terminal-${name}`;
      for (const bucket of surfaces.values()) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
        if (bucket.surface.kind === 'lit') geometry.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(bucket.colours, 3));
        geometry.setIndex(bucket.indices);
        geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, material(bucket.surface));
        mesh.name = `${name}:${bucket.surface.key}`;
        const lit = bucket.surface.kind === 'lit';
        mesh.castShadow = lit && options.shadows;
        mesh.receiveShadow = lit && options.shadows;
        if (bucket.surface.kind === 'glass') mesh.renderOrder = 3;
        if (bucket.surface.kind === 'decal') mesh.renderOrder = 1;
        group.add(mesh);
      }
      out.set(name as GroupName, group);
    }
    return out;
  }
}
