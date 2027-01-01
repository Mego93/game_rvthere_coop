import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { TerminalBatch, type AddOptions, type GroupName, type Surface } from '../terminal/terminalBatch';
import { loungeLight, sunLight } from './loungeLight';

// The airport's batch in the lounge's own light: one mesh a surface.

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
const IDENTITY = new THREE.Matrix4();

function material(s: Surface): THREE.MeshBasicMaterial {
  const made = new THREE.MeshBasicMaterial({ map: s.map, vertexColors: true, side: s.doubleSide || s.kind === 'glass' ? THREE.DoubleSide : THREE.FrontSide, toneMapped: false, fog: false });
  if (s.cutout) made.alphaTest = 0.45;
  if (s.layer) Object.assign(made, { polygonOffset: true, polygonOffsetFactor: -s.layer, polygonOffsetUnits: -2 * s.layer });
  if (s.kind === 'glass' || s.kind === 'decal') Object.assign(made, { transparent: true, depthWrite: false, opacity: s.opacity ?? (s.kind === 'glass' ? 0.14 : 1) });
  made.name = s.key;
  return made;
}

export class LoungeBatch extends TerminalBatch {
  private readonly surfaces = new Map<string, Bucket>();

  override add(_group: GroupName, _zone: ZoneName, surface: Surface, geometry: THREE.BufferGeometry, options: AddOptions = {}): void {
    const matrix = options.matrix ?? IDENTITY;
    let bucket = this.surfaces.get(surface.key);
    if (!bucket) this.surfaces.set(surface.key, (bucket = { surface, positions: [], uvs: [], colours: [], indices: [] }));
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
      const light = surface.kind === 'baked' ? loungeLight(point.x, point.y, point.z, normal.x, normal.y, normal.z) : surface.kind === 'lit' ? sunLight(normal.x, normal.y, normal.z) : [1, 1, 1];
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
    const group = new THREE.Group();
    for (const { surface, positions, uvs, colours, indices } of this.surfaces.values()) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material(surface));
      mesh.name = surface.key;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = surface.kind === 'glass' ? 3 : surface.kind === 'decal' ? 1 : 0;
      group.add(mesh);
    }
    return new Map([['shell', group]]);
  }
}
