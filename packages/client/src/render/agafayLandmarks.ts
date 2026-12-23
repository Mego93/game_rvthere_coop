// Ruined rammed-earth arches, a line of concrete poles with their cables and a lone tall palm, all off the drivable strip: one mesh, drawn only.
import { corridorHeightAt, corridorOf, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { landmarkPoses, type Spot } from './agafayLayout';

const EARTH = 0xa86e48;
const EARTH_DARK = 0x925d40;
const EARTH_PALE = 0xbd855a;
const HOLE = 0x2a1a12;
const CONCRETE = 0xb3ada0;
const CABLE = 0x26241f;
const TRUNK = 0x6f5438;
const FROND = 0x4f6a2e;

// Vertex colours in one tone, mottled by where the vertex stands.
function painted(geometry: THREE.BufferGeometry, colour: number, mottle = 0): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.deleteAttribute('uv');
  if (!flat.getAttribute('normal')) flat.computeVertexNormals();
  const position = flat.getAttribute('position');
  const base = new THREE.Color(colour);
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const wave = Math.sin(position.getX(i) * 2.9 + position.getY(i) * 4.3 + position.getZ(i) * 3.7);
    const light = 1 + wave * mottle;
    colours.set([base.r * light, base.g * light, base.b * light], i * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return flat;
}

const block = (w: number, h: number, d: number, x: number, y: number, z: number, colour: number) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour);

// Smooth value noise in space, -1 to 1.
function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const at = (a: number, b: number, c: number) => (((Math.imul(Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177), 1103515245) >>> 8) & 1023) / 511.5) - 1;
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (c: number) => mix(mix(at(i, j, c), at(i + 1, j, c), u), mix(at(i, j + 1, c), at(i + 1, j + 1, c), u), v);
  return mix(plane(k), plane(k + 1), w);
}

// Weathered rammed earth: the surface pushed about, rounded off, and coloured in courses, rain streaks and a damp foot.
function weathered(geometry: THREE.BufferGeometry, rough: number, colour: number, edge = 0.45): THREE.BufferGeometry {
  let soft = geometry.index ? geometry.toNonIndexed() : geometry;
  if (soft !== geometry) geometry.dispose();
  soft.deleteAttribute('uv');
  soft.deleteAttribute('normal');
  soft = new TessellateModifier(edge, 10).modify(soft);
  const position = soft.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const push = (o: number) => rough * (noise(x * 1.1 + o, y * 1.1, z * 1.1) + 0.45 * noise(x * 3.7, y * 3.7 + o, z * 3.7));
    position.setXYZ(i, x + push(7.3), y + push(19.1) * 0.7, z + push(31.7));
  }
  const smooth = mergeVertices(soft, 1e-3);
  soft.dispose();
  smooth.computeVertexNormals();
  const out = smooth.toNonIndexed();
  smooth.dispose();
  const at = out.getAttribute('position');
  const base = new THREE.Color(colour);
  const colours = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const course = Math.sin(y * 7 + noise(x * 0.7, y, z * 0.7) * 2.5) * 0.07;
    const streak = Math.max(0, noise(x * 3.2, y * 0.35, z * 3.2)) * 0.28;
    const foot = Math.max(0, 1 - Math.abs(y) / 0.9) * 0.22;
    // Straw and pebbles leave the face pitted.
    const pit = Math.max(0, noise(x * 8.3, y * 8.3, z * 8.3) - 0.25) * 0.55;
    const light = 1 + course * 1.6 - streak - foot - pit + noise(x * 4, y * 4, z * 4) * 0.22 + noise(x * 0.9, y * 0.9, z * 0.9) * 0.18;
    colours.set([base.r * light, base.g * light, base.b * light], i * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return out;
}

// A wall from x0 to x1 whose crumbled top wanders about `height`, with arched openings at the given centres.
function wall(edge: number, x0: number, x1: number, height: number, depth: number, seed: number, arches: readonly number[] = []): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(x0, -0.8);
  shape.lineTo(x1, -0.8);
  const steps = Math.ceil((x1 - x0) / 0.4);
  for (let i = 0; i <= steps; i++) {
    const x = x1 - ((x1 - x0) * i) / steps;
    const crumble = Math.sin(i * 1.7 + seed) * 0.13 + Math.sin(i * 0.53 + seed * 3) * 0.36 + noise(i * 0.8, seed, 0) * 0.22;
    shape.lineTo(x, height + crumble);
  }
  for (const centre of arches) {
    const hole = new THREE.Path();
    hole.moveTo(centre - 1.25, -0.7);
    hole.lineTo(centre - 1.25, 2.1);
    hole.quadraticCurveTo(centre - 1.2, 3.3, centre, 3.65);
    hole.quadraticCurveTo(centre + 1.2, 3.3, centre + 1.25, 2.1);
    hole.lineTo(centre + 1.25, -0.7);
    shape.holes.push(hole);
  }
  return weathered(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 1, curveSegments: 9 }).translate(0, 0, -depth / 2), 0.13, EARTH, edge);
}

// Its arched front looks along +z.
// `edge` is how finely the walls are cut, m.
function ruin(seed: number, edge: number): THREE.BufferGeometry[] {
  const parts = [
    wall(edge, -6.5, 6.5, 5.1, 0.9, seed, [-3.7, 0, 3.7]),
    wall(edge, -6.5, 1.5, 3.4, 0.7, seed + 2).translate(0, 0, -4.2),
    // The side walls, and a low broken wall running on.
    wall(edge, -2.1, 2.1, 4.3, 0.8, seed + 4).rotateY(Math.PI / 2).translate(-6.2, 0, -2.2),
    wall(edge, -2.1, 2.1, 2.2, 0.8, seed + 5).rotateY(Math.PI / 2).translate(6.2, 0, -2.2),
    wall(edge, 7.6, 12, 1.7, 0.6, seed + 7),
    wall(edge, 13.2, 15.5, 0.9, 0.6, seed + 9),
  ];
  // The putlog holes.
  for (let x = -5.6; x <= 5.7; x += 1.4) parts.push(painted(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 9).rotateX(Math.PI / 2).translate(x, 4.3, 0.56), HOLE));
  // The earth washed off the walls, slumped along their feet.
  for (const [x, z, w] of [[-5.8, 0.4, 1.6], [-1.85, 0.4, 1.1], [1.85, 0.4, 1.1], [5.8, 0.4, 1.6], [9.8, 0.3, 2.6], [14.3, 0.3, 1.5], [-6.3, -2.4, 1.2], [-2.5, -3.8, 3.5]] as const) {
    parts.push(weathered(new THREE.SphereGeometry(1, 12, 8).scale(w * 1.35, 0.24, 0.75).translate(x, -0.06, z), 0.17, EARTH, edge * 1.2));
  }
  for (let i = 0; i < 46; i++) {
    const size = 0.16 + ((i * 37) % 11) * 0.05;
    const x = ((i * 53) % 190) / 10 - 8;
    const z = 0.8 + ((i * 29) % 40) / 10 - (i % 3 === 0 ? 4.8 : 0);
    parts.push(weathered(new THREE.IcosahedronGeometry(size, 1).scale(1.5, 0.65, 1.15).rotateY(i).translate(x, size * 0.15, z), size * 0.45, i % 3 === 0 ? EARTH_PALE : EARTH, 2));
  }
  return parts;
}

function rod(from: THREE.Vector3, to: THREE.Vector3, low: number, high: number, colour: number, sides: number): THREE.BufferGeometry {
  const along = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(high, low, along.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return painted(geometry, colour);
}

function poleLine(poles: readonly Spot[]): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const heads = poles.map((pole) => {
    const foot = new THREE.Vector3(pole.x, pole.y - 0.6, pole.z);
    const head = new THREE.Vector3(pole.x, pole.y + 9, pole.z);
    const road = new THREE.Vector3(Math.sin(pole.yaw), 0, Math.cos(pole.yaw));
    parts.push(rod(foot, head, 0.2, 0.12, CONCRETE, 7));
    const lamp = head.clone().addScaledVector(road, 0.9).add(new THREE.Vector3(0, 0.35, 0));
    parts.push(rod(head, lamp, 0.05, 0.05, CONCRETE, 5), block(0.42, 0.14, 0.24, lamp.x, lamp.y, lamp.z, CABLE));
    const arm = [-0.55, 0.55].map((offset) => head.clone().addScaledVector(road, offset).add(new THREE.Vector3(0, -0.45, 0)));
    parts.push(rod(arm[0]!, arm[1]!, 0.05, 0.05, CONCRETE, 4));
    return arm;
  });
  for (let i = 0; i + 1 < heads.length; i++) {
    for (let side = 0; side < 2; side++) {
      let last = heads[i]![side]!;
      for (let k = 1; k <= 6; k++) {
        const t = k / 6;
        const next = heads[i]![side]!.clone().lerp(heads[i + 1]![side]!, t);
        next.y -= Math.sin(Math.PI * t) * 0.7;
        parts.push(rod(last, next, 0.025, 0.025, CABLE, 3));
        last = next;
      }
    }
  }
  return parts;
}

function palm(spot: Spot): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const at = (t: number) => new THREE.Vector3(spot.x + t * t * 1.1, spot.y - 0.5 + t * 15, spot.z);
  for (let i = 0; i < 9; i++) parts.push(rod(at(i / 9), at((i + 1) / 9), 0.3 - i * 0.014, 0.26 - i * 0.014, i % 2 === 0 ? TRUNK : 0x5f472f, 8));
  const crown = at(1);
  for (let i = 0; i < 13; i++) {
    const angle = (i / 13) * Math.PI * 2;
    const rise = i % 2 === 0 ? 1.3 : 0.5;
    const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new THREE.Vector3(-out.z, 0, out.x);
    const spine = (t: number) => crown.clone().addScaledVector(out, t * 3.4).add(new THREE.Vector3(0, rise * Math.sin(t * Math.PI * 0.8) - t * t * 1.1, 0));
    const points: number[] = [];
    for (let k = 0; k < 6; k++) {
      const [t0, t1] = [k / 6, (k + 1) / 6];
      const width = (t: number) => Math.sin(Math.PI * Math.min(0.95, t + 0.08)) * 0.55;
      const [a, b] = [spine(t0), spine(t1)];
      // Each side of the frond droops from its spine.
      for (const s of [-1, 1]) {
        const c = a.clone().addScaledVector(side, s * width(t0)).add(new THREE.Vector3(0, -width(t0) * 0.4, 0));
        const d = b.clone().addScaledVector(side, s * width(t1)).add(new THREE.Vector3(0, -width(t1) * 0.4, 0));
        for (const p of s < 0 ? [a, c, d, a, d, b] : [a, d, c, a, b, d]) points.push(p.x, p.y, p.z);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    parts.push(painted(geometry, i % 2 === 0 ? FROND : 0x61803a, 0.08));
  }
  return parts;
}

// m of wall one repeat of the grain covers.
const GRAIN = 2.8;

// The grit of rammed earth: speckled, pitted, with pale pebbles and the joints between its courses. White keeps a surface's own colour.
function grain(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const wrap = (x: number, y: number, cell: number) => noise((x % size) / cell, (y % size) / cell, cell);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const speck = wrap(x, y, 2) * 0.2 + wrap(x, y, 8) * 0.14 + wrap(x, y, 32) * 0.1;
      const pit = wrap(x, y, 4) > 0.42 ? -0.28 : 0;
      const pebble = wrap(x + 91, y + 37, 4) > 0.5 ? 0.16 : 0;
      const joint = (y + Math.round(wrap(x, y, 16) * 5)) % 64 < 3 ? -0.24 : 0;
      const light = Math.round(255 * Math.min(1, Math.max(0.3, 0.86 + speck + pit + pebble + joint)));
      data.set([light, light, light, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Laid on each face by the way it looks: walls across and up, tops and ground-facing lumps flat.
function uvByFace(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1).sub(a);
    c.fromBufferAttribute(position, i + 2).sub(a);
    const n = b.cross(c);
    const up = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z));
    for (let k = i; k < i + 3; k++) {
      const [x, y, z] = [position.getX(k), position.getY(k), position.getZ(k)];
      uv[k * 2] = (up ? x : Math.abs(n.x) > Math.abs(n.z) ? z : x) / GRAIN;
      uv[k * 2 + 1] = (up ? z : y) / GRAIN;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function createAgafayLandmarks(course: BuiltCourse, { lite = false } = {}): THREE.Mesh {
  const { ruins, poles, palm: lone } = landmarkPoses(course);
  const corridor = corridorOf(course)!;
  const parts = [...poleLine(poles), ...palm(lone)];
  ruins.forEach((spot, i) => {
    // Set on the lowest ground under its length, so no wall floats.
    const along = [-7, 0, 7, 14].map((x) => corridorHeightAt(corridor, spot.x + Math.cos(spot.yaw) * x, spot.z - Math.sin(spot.yaw) * x) ?? spot.y);
    for (const part of ruin(1 + i * 3, lite ? 1.2 : 0.72)) parts.push(part.rotateY(spot.yaw).translate(spot.x, Math.min(spot.y, ...along), spot.z));
  });
  const merged = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  uvByFace(merged);
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ map: grain(), vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
  mesh.name = 'landmarks';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
