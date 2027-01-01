import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TerminalBatch, type AddOptions, type GroupName, type Surface } from '../terminal/terminalBatch';
import type { Pour } from '../terminal/terminalModels';
import { at, type Brush } from '../terminal/terminalShapes';
import type { Surfaces, SurfaceName } from '../terminal/terminalSurfaces';

// The shapes and the batch the homeward scenes are built with: every piece goes into one mesh per surface, its light baked in the vertex colours.

export { at, type Brush, type Surface };

export type LightFn = (point: THREE.Vector3, normal: THREE.Vector3) => readonly [number, number, number];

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

export class HomewardBatch extends TerminalBatch {
  private readonly own = new Map<string, Bucket>();

  constructor(private readonly light: LightFn) {
    super();
  }

  // 'glow', 'glass' and 'decal' keep their own colour; everything else takes the scene's light.
  override add(_group: GroupName, _zone: ZoneName, surface: Surface, geometry: THREE.BufferGeometry, options: AddOptions = {}): void {
    let bucket = this.own.get(surface.key);
    if (!bucket) this.own.set(surface.key, (bucket = { surface, positions: [], uvs: [], colours: [], indices: [] }));
    const matrix = options.matrix ?? IDENTITY;
    normalMatrix.getNormalMatrix(matrix);
    const flip = matrix.determinant() < 0;
    const position = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const ownColour = geometry.getAttribute('color');
    const first = bucket.positions.length / 3;
    const hex = options.colour ?? (surface.map ? 0xffffff : (surface.fallback ?? 0xffffff));
    tint.setHex(hex, THREE.SRGBColorSpace);
    const gain = options.gain ?? 1;
    const lit = surface.kind === 'baked' || surface.kind === 'lit';
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize();
      bucket.positions.push(point.x, point.y, point.z);
      if (uv) bucket.uvs.push(uv.getX(i), uv.getY(i));
      else bucket.uvs.push(0, 0);
      let r = tint.r * gain;
      let g = tint.g * gain;
      let b = tint.b * gain;
      if (ownColour) {
        r *= ownColour.getX(i);
        g *= ownColour.getY(i);
        b *= ownColour.getZ(i);
      }
      if (lit) {
        const l = this.light(point, normal);
        r *= l[0];
        g *= l[1];
        b *= l[2];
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

  // One mesh per surface; the materials are unlit and the group's owner frees them with disposeTree.
  group(name = 'homeward'): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    for (const { surface, positions, uvs, colours, indices } of this.own.values()) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();
      const see = surface.kind === 'glass' || surface.kind === 'decal';
      const material = new THREE.MeshBasicMaterial({
        map: surface.map,
        vertexColors: true,
        toneMapped: false,
        fog: false,
        side: surface.doubleSide || surface.kind === 'glass' ? THREE.DoubleSide : THREE.FrontSide,
        ...(surface.cutout ? { alphaTest: 0.45 } : {}),
        ...(see ? { transparent: true, depthWrite: false, opacity: surface.opacity ?? (surface.kind === 'glass' ? 0.16 : 1) } : {}),
        ...(surface.layer ? { polygonOffset: true, polygonOffsetFactor: -surface.layer, polygonOffsetUnits: -2 * surface.layer } : {}),
      });
      material.name = surface.key;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `${name}:${surface.key}`;
      if (see) mesh.renderOrder = surface.kind === 'glass' ? 3 : 1;
      group.add(mesh);
    }
    return group;
  }
}

export const PLAIN: Surface = { key: 'plain', kind: 'baked', map: null };
export const GLOW: Surface = { key: 'glow', kind: 'glow', map: null, doubleSide: true };
export const GLASS: Surface = { key: 'glass', kind: 'glass', map: null };

// What pourModel and the airport's solids need, with no drawn textures: our own models carry none.
export function createPour(batch: HomewardBatch): Pour {
  const names: SurfaceName[] = ['plain', 'panel', 'zellige', 'stone', 'carpet', 'rubber', 'wood', 'medallion', 'rug', 'mat', 'glazing', 'sun', 'blob', 'paint', 'glass', 'glow', 'lit', 'shell', 'concrete'];
  const s = Object.fromEntries(names.map((name) => [name, name === 'glow' ? GLOW : name === 'glass' ? GLASS : PLAIN])) as Surfaces;
  return { batch, s, textured: new Map() };
}

export const createPen = (batch: HomewardBatch): Brush => ({ batch, group: 'shell', zone: 'hall' });

export function disposeTree(root: THREE.Object3D): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
  });
}

export function pour(pen: Brush, surface: Surface, geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, colour?: number, gain?: number): void {
  pen.batch.add(pen.group, pen.zone, surface, geometry, { matrix, colour, gain });
  geometry.dispose();
}

export interface SoftOptions {
  radius?: number;
  yaw?: number;
  gain?: number;
  smooth?: number;
}

// A box with round edges, by its middle.
export function soft(pen: Brush, surface: Surface, x: number, y: number, z: number, w: number, h: number, d: number, colour?: number, options: SoftOptions = {}): void {
  const radius = Math.min(options.radius ?? 0.06, w / 2.01, h / 2.01, d / 2.01);
  pour(pen, surface, new RoundedBoxGeometry(w, h, d, options.smooth ?? 2, radius), at(x, y, z, options.yaw), colour, options.gain);
}

// A solid turned about the upright axis, from its outline as [radius, height] pairs.
export function turned(pen: Brush, surface: Surface, x: number, y: number, z: number, outline: readonly (readonly [number, number])[], colour?: number, segments = 16, gain?: number): void {
  pour(pen, surface, new THREE.LatheGeometry(outline.map(([r, h]) => new THREE.Vector2(r, h)), segments), at(x, y, z), colour, gain);
}

// A bar between two points.
export function rod(pen: Brush, surface: Surface, from: readonly [number, number, number], to: readonly [number, number, number], radius: number, colour?: number, segments = 8, gain?: number): void {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const way = b.clone().sub(a);
  const matrix = new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), new THREE.Vector3(1, 1, 1));
  pour(pen, surface, new THREE.CylinderGeometry(radius, radius, way.length(), segments), matrix, colour, gain);
}

// A sheet over a grid: `point(u, v)` for u and v from 0 to 1; `shade` colours a corner. Faces +z when u goes along +x and v along +y.
export function sheet(pen: Brush, surface: Surface, across: number, up: number, point: (u: number, v: number) => readonly [number, number, number], shade?: (u: number, v: number) => number, gain?: number): void {
  const positions: number[] = [];
  const colours: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const colour = new THREE.Color();
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      positions.push(...point(i / across, j / up));
      uvs.push(i / across, j / up);
      colour.setHex(shade ? shade(i / across, j / up) : 0xffffff, THREE.SRGBColorSpace);
      colours.push(colour.r, colour.g, colour.b);
    }
  }
  const row = across + 1;
  for (let j = 0; j < up; j++) for (let i = 0; i < across; i++) index.push(j * row + i, j * row + i + 1, (j + 1) * row + i, j * row + i + 1, (j + 1) * row + i + 1, (j + 1) * row + i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  pour(pen, surface, geometry, new THREE.Matrix4(), 0xffffff, gain);
}

// A flat outline given a thickness, its edges rounded by `bevel` metres.
export function cutOut(pen: Brush, surface: Surface, outline: THREE.Shape, depth: number, matrix: THREE.Matrix4, colour: number, bevel = 0, gain?: number): void {
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 10 });
  geometry.translate(0, 0, -(depth - bevel * 2) / 2);
  pour(pen, surface, geometry, matrix, colour, gain);
}

export interface SideCamera {
  camera: THREE.PerspectiveCamera;
  // Centres the picture at (x, y + middle).
  update(x: number, y: number, seconds: number, aspect: number): void;
  // 0 to 1; does nothing for those who asked for less motion.
  shake(strength: number): void;
}

export const SIDE_FOV = 30;
const SHAKE_METRES = 0.12;
const SHAKE_FADE = 5;

// It looks straight down -z and never turns; at z = 0 the picture shows at least `width` by `height` metres.
export function createSideCamera(options: { width: number; height: number; middle: number; reducedMotion?: boolean }): SideCamera {
  const camera = new THREE.PerspectiveCamera(SIDE_FOV, 16 / 9, 0.5, 200);
  let shaking = 0;
  let clock = 0;
  return {
    camera,
    update(x, y, seconds, aspect) {
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      const tall = Math.max(options.height, options.width / aspect);
      const distance = tall / 2 / Math.tan((SIDE_FOV * Math.PI) / 360);
      clock += seconds;
      const jolt = shaking * SHAKE_METRES;
      camera.position.set(x + Math.sin(clock * 31) * jolt * 0.5, y + options.middle + Math.sin(clock * 47 + 1) * jolt, distance);
      camera.updateMatrixWorld(true);
      shaking *= Math.exp(-SHAKE_FADE * seconds);
    },
    shake(strength) {
      if (!options.reducedMotion) shaking = Math.min(1, Math.max(shaking, strength));
    },
  };
}
