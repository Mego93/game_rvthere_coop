import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { TerminalBatch, type AddOptions, type GroupName, type Surface } from '../terminal/terminalBatch';
import { laneLight, sunLight } from './laneLight';

// The airport's batch cut into stretches of the lane, in the lane's own light: one mesh a stretch and a surface, and the stretches out of the picture are not drawn.

export const LANE_CHUNK = 25;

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
const middle = new THREE.Vector3();
const IDENTITY = new THREE.Matrix4();

export function laneMaterial(s: Surface): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ map: s.map, vertexColors: true, side: s.doubleSide || s.kind === 'glass' ? THREE.DoubleSide : THREE.FrontSide, toneMapped: false, fog: false });
  if (s.cutout) material.alphaTest = 0.45;
  if (s.layer) Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -s.layer, polygonOffsetUnits: -2 * s.layer });
  if (s.kind === 'glass' || s.kind === 'decal') Object.assign(material, { transparent: true, depthWrite: false, opacity: s.opacity ?? (s.kind === 'glass' ? 0.14 : 1) });
  material.name = s.key;
  return material;
}

export class LaneBatch extends TerminalBatch {
  private readonly stretches = new Map<number, Map<string, Bucket>>();
  private readonly length: number;

  // `whole` is for a thing of its own, which must not be cut in two.
  constructor(options: { whole?: boolean } = {}) {
    super();
    this.length = options.whole ? Infinity : LANE_CHUNK;
  }

  // The group and the zone are the airport's: a piece here belongs to the stretch it stands in.
  override add(_group: GroupName, _zone: ZoneName, surface: Surface, geometry: THREE.BufferGeometry, options: AddOptions = {}): void {
    const matrix = options.matrix ?? IDENTITY;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    geometry.boundingBox!.getCenter(middle).applyMatrix4(matrix);
    const stretch = Math.floor(middle.x / this.length);
    let surfaces = this.stretches.get(stretch);
    if (!surfaces) this.stretches.set(stretch, (surfaces = new Map()));
    let bucket = surfaces.get(surface.key);
    if (!bucket) surfaces.set(surface.key, (bucket = { surface, positions: [], uvs: [], colours: [], indices: [] }));
    normalMatrix.getNormalMatrix(matrix);
    const flip = matrix.determinant() < 0;
    const position = geometry.getAttribute('position');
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
      const light = surface.kind === 'baked' ? laneLight(point.x, point.y, point.z, normal.x, normal.y, normal.z) : surface.kind === 'lit' ? sunLight(normal.x, normal.y, normal.z) : [1, 1, 1];
      bucket.colours.push(tint.r * light[0]! * gain * (own ? own.getX(i) : 1), tint.g * light[1]! * gain * (own ? own.getY(i) : 1), tint.b * light[2]! * gain * (own ? own.getZ(i) : 1));
    }
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => first + (index ? index.getX(i + k) : i + k)) as [number, number, number];
      if (flip) bucket.indices.push(a, c, b);
      else bucket.indices.push(a, b, c);
    }
  }

  override build(_options: { shadows: boolean }): Map<GroupName, THREE.Group> {
    const materials = new Map<string, THREE.Material>();
    const group = new THREE.Group();
    group.name = 'lane-set';
    for (const [stretch, surfaces] of [...this.stretches].sort(([a], [b]) => a - b)) {
      for (const { surface, positions, uvs, colours, indices } of surfaces.values()) {
        let material = materials.get(surface.key);
        if (!material) materials.set(surface.key, (material = laneMaterial(surface)));
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
        geometry.setIndex(indices);
        geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = `lane-${stretch}:${surface.key}`;
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = surface.kind === 'glass' ? 3 : surface.kind === 'decal' ? 1 : 0;
        group.add(mesh);
      }
    }
    return new Map([['shell', group]]);
  }
}
