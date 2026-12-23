import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TILE, type SoukMaterialName, type SoukMaterials } from './soukMaterials';
import { BOTH, FAR, NEAR, SOUK_CHUNK, batched, farOf, type LodPart } from './soukLod';
import { tileUv } from './soukSheet';

// Metres of the squares whose paving, and whose palms, are drawn together.
export const SOUK_CELL = { full: 44, lite: 70 };
// The shell of the streets has no simpler version.
const SHELL: ReadonlySet<SoukMaterialName> = new Set(['plaster', 'paving', 'decal', 'puddle']);

const matrix = new THREE.Matrix4();
const local = new THREE.Matrix4();
const colour = new THREE.Color();

// Builds the souk from small shapes and draws each square's shapes of one material as one mesh.
export class SoukKit {
  private parts = new Map<string, { name: SoukMaterialName; soft: boolean; list: LodPart[] }>();
  private frame = new THREE.Matrix4();
  // Soft things (cloth, cats) may be walked through.
  private soft = false;
  // `tagSoft` keeps soft things in meshes of their own, for the tests that walk the paths.
  constructor(readonly materials: SoukMaterials, readonly lite: boolean, private tagSoft = false) {}

  get cell(): number {
    return this.lite ? SOUK_CELL.lite : SOUK_CELL.full;
  }

  // Runs `build` with coordinates local to (x, y, z), turned by `yaw`.
  with(x: number, y: number, z: number, yaw: number, build: () => void): void {
    const outer = this.frame.clone();
    this.frame.multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    build();
    this.frame.copy(outer);
  }

  softly(build: () => void): void {
    const before = this.soft;
    this.soft = true;
    build();
    this.soft = before;
  }

  // The current frame's place for a local one.
  matrixAt(x: number, y: number, z: number, turn?: THREE.Euler): THREE.Matrix4 {
    local.identity();
    if (turn) local.makeRotationFromEuler(turn);
    return matrix.copy(local.setPosition(x, y, z)).premultiply(this.frame).clone();
  }

  // Takes the geometry over. `tile` puts its picture on that cell of the sheet.
  add(name: SoukMaterialName, geometry: THREE.BufferGeometry, tint: number, x = 0, y = 0, z = 0, turn?: THREE.Euler, tile?: string): void {
    // Stone is the paving's picture at another size, which its coordinates already say.
    const material = name === 'stone' ? 'paving' : name;
    const shell = SHELL.has(material);
    const far = shell ? null : farOf(geometry);
    const near = this.placed(name, geometry, tint, x, y, z, turn, tile);
    const centre = near.boundingBox!.getCenter(new THREE.Vector3());
    const chunk = [Math.floor(centre.x / SOUK_CHUNK), Math.floor(centre.z / SOUK_CHUNK)] as const;
    this.keep(material, { level: shell ? BOTH : NEAR, chunk, geometry: near });
    if (far) this.keep(material, { level: FAR, chunk, geometry: this.placed(name, far, tint, x, y, z, turn, tile) });
  }

  // A shape seen only from afar, standing for a model at `matrix`.
  standIn(geometry: THREE.BufferGeometry, tint: number, matrix: THREE.Matrix4): void {
    const at = new THREE.Vector3().setFromMatrixPosition(matrix);
    const frame = this.frame.clone();
    this.frame.identity();
    geometry.applyMatrix4(matrix);
    const placed = this.placed('plain', geometry, tint, 0, 0, 0);
    this.frame.copy(frame);
    this.keep('plain', { level: FAR, chunk: [Math.floor(at.x / SOUK_CHUNK), Math.floor(at.z / SOUK_CHUNK)], geometry: placed });
  }

  private keep(name: SoukMaterialName, part: LodPart): void {
    const soft = this.tagSoft && this.soft;
    const key = `${name} ${soft ? 1 : 0}`;
    const found = this.parts.get(key);
    if (found) found.list.push(part);
    else this.parts.set(key, { name, soft, list: [part] });
  }

  private placed(name: SoukMaterialName, geometry: THREE.BufferGeometry, tint: number, x: number, y: number, z: number, turn?: THREE.Euler, tile?: string): THREE.BufferGeometry {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    for (const key of Object.keys(part.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'uv') part.deleteAttribute(key);
    part.applyMatrix4(this.matrixAt(x, y, z, turn));
    const count = part.getAttribute('position').count;
    if (!part.getAttribute('uv')) part.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    if (tile) {
      const [u0, v0, u1, v1] = tileUv(tile);
      const uv = part.getAttribute('uv');
      for (let i = 0; i < count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    } else if (TILE[name]) worldUv(part, TILE[name]!);
    const colours = new Float32Array(count * 3);
    colour.setHex(tint);
    const own = [colour.r, colour.g, colour.b];
    for (let i = 0; i < colours.length; i++) colours[i] = own[i % 3]!;
    part.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    part.computeBoundingBox();
    return part;
  }

  // A box standing on `y`; `round` softens its edges, on phones too coarsely to matter, so not there.
  box(name: SoukMaterialName, tint: number, w: number, h: number, d: number, x: number, y: number, z: number, round = 0, turn?: THREE.Euler): void {
    // Small chamfers are not seen and cost nine times the triangles.
    const radius = Math.min(round, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const geometry = radius >= 0.035 && !this.lite ? new RoundedBoxGeometry(w, h, d, 1, radius) : new THREE.BoxGeometry(w, h, d);
    this.add(name, geometry, tint, x, y + h / 2, z, turn);
  }

  // Upright it stands on `y`; turned, `y` is its middle.
  cylinder(name: SoukMaterialName, tint: number, top: number, bottom: number, h: number, x: number, y: number, z: number, segments = 10, turn?: THREE.Euler, open = false): void {
    this.add(name, new THREE.CylinderGeometry(top, bottom, h, this.lite ? Math.max(5, segments - 3) : segments, 1, open), tint, x, turn ? y : y + h / 2, z, turn);
  }

  // A turned shape about the upright axis, from [radius, height] pairs.
  turned(name: SoukMaterialName, tint: number, profile: readonly (readonly [number, number])[], x: number, y: number, z: number, segments = 10, scale = 1): void {
    this.add(name, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r * scale, h * scale)), this.lite ? Math.max(5, Math.round(segments * 0.55)) : segments), tint, x, y, z);
  }

  // An upright plane facing local +z, standing on `y`.
  panel(name: SoukMaterialName, tint: number, w: number, h: number, x: number, y: number, z: number, tile?: string, turn?: THREE.Euler): void {
    this.add(name, new THREE.PlaneGeometry(w, h), tint, x, y + h / 2, z, turn, tile);
  }

  // A plane lying face up.
  lay(name: SoukMaterialName, tint: number, w: number, d: number, x: number, y: number, z: number, tile?: string, turn = 0): void {
    this.add(name, new THREE.PlaneGeometry(w, d), tint, x, y, z, new THREE.Euler(-Math.PI / 2, 0, turn, 'XYZ'), tile);
  }

  // A rod from one point to another.
  rod(name: SoukMaterialName, tint: number, from: readonly [number, number, number], to: readonly [number, number, number], radius: number): void {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const way = b.clone().sub(a);
    const geometry = new THREE.CylinderGeometry(radius, radius, way.length(), 4, 1, true);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
    this.add(name, geometry, tint, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }

  flush(group: THREE.Group): void {
    for (const { name, soft, list } of this.parts.values()) {
      const mesh = batched(list, this.materials.get(name));
      mesh.name = `souk-${name}`;
      mesh.userData.soft = soft;
      // The baked plan shades the souk; only what moves throws a shadow.
      mesh.receiveShadow = name !== 'glass' && name !== 'glow';
      mesh.renderOrder = name === 'glass' ? 3 : name === 'puddle' ? 2 : name === 'decal' ? 1 : 0;
      group.add(mesh);
    }
    this.parts.clear();
  }
}

// Picture coordinates in metres of world, taken from the two axes a face lies along.
function worldUv(geometry: THREE.BufferGeometry, metres: number): void {
  const at = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const flat = ny > nx && ny > nz;
    uv[i * 2] = (flat || nz >= nx ? at.getX(i) : at.getZ(i)) / metres;
    uv[i * 2 + 1] = (flat ? at.getZ(i) : at.getY(i)) / metres;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
