// Ruined rammed-earth arches, a line of concrete poles with their cables and a lone tall palm, all off the drivable strip: one mesh, drawn only.
import { corridorHeightAt, corridorOf, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { landmarkPoses, type Spot } from './agafayLayout';

const EARTH = 0xa96b45;
const EARTH_DARK = 0x8a5236;
const EARTH_PALE = 0xbd8258;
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
  const position = flat.getAttribute('position');
  const base = new THREE.Color(colour);
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const wave = Math.sin(position.getX(i) * 2.9 + position.getY(i) * 4.3 + position.getZ(i) * 3.7);
    const light = 1 + wave * mottle;
    colours.set([base.r * light, base.g * light, base.b * light], i * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  flat.computeVertexNormals();
  return flat;
}

const block = (w: number, h: number, d: number, x: number, y: number, z: number, colour: number, mottle = 0) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour, mottle);

// A wall from x0 to x1 whose crumbled top wanders about `height`, with arched openings at the given centres.
function wall(x0: number, x1: number, height: number, depth: number, seed: number, arches: readonly number[] = []): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(x0, -0.8);
  shape.lineTo(x1, -0.8);
  const steps = Math.ceil((x1 - x0) / 0.55);
  for (let i = 0; i <= steps; i++) {
    const x = x1 - ((x1 - x0) * i) / steps;
    const crumble = Math.sin(i * 2.3 + seed) * 0.16 + Math.sin(i * 0.71 + seed * 3) * 0.34 + (i % 5 === (seed | 0) % 5 ? -0.3 : 0);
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
  return painted(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -depth / 2), EARTH, 0.09);
}

// Its arched front looks along +z.
function ruin(seed: number): THREE.BufferGeometry[] {
  const parts = [
    wall(-6.5, 6.5, 5.1, 0.9, seed, [-3.7, 0, 3.7]),
    wall(-6.5, 1.5, 3.4, 0.7, seed + 2).translate(0, 0, -4.2),
    // The side walls, and a low broken wall running on.
    wall(-2.1, 2.1, 4.3, 0.8, seed + 4).rotateY(Math.PI / 2).translate(-6.2, 0, -2.2),
    wall(-2.1, 2.1, 2.2, 0.8, seed + 5).rotateY(Math.PI / 2).translate(6.2, 0, -2.2),
    wall(7.6, 12, 1.7, 0.6, seed + 7),
    wall(13.2, 15.5, 0.9, 0.6, seed + 9),
  ];
  // The beam holes and the courses of the rammed earth.
  for (let x = -5.6; x <= 5.7; x += 1.4) parts.push(block(0.22, 0.22, 0.06, x, 4.3, 0.46, HOLE));
  for (const y of [1.2, 2.4]) for (const [x, w] of [[-5.75, 1.3], [-1.85, 1.1], [1.85, 1.1], [5.75, 1.3]] as const) parts.push(block(w, 0.07, 0.04, x, y, 0.46, EARTH_DARK));
  for (let i = 0; i < 46; i++) {
    const size = 0.18 + ((i * 37) % 11) * 0.055;
    const x = ((i * 53) % 190) / 10 - 8;
    const z = 0.8 + ((i * 29) % 40) / 10 - (i % 3 === 0 ? 4.8 : 0);
    parts.push(painted(new THREE.DodecahedronGeometry(size, 0).scale(1.6, 0.6, 1.2).rotateY(i).translate(x, size * 0.15, z), i % 3 === 0 ? EARTH_PALE : EARTH_DARK, 0.1));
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

export function createAgafayLandmarks(course: BuiltCourse): THREE.Mesh {
  const { ruins, poles, palm: lone } = landmarkPoses(course);
  const corridor = corridorOf(course)!;
  const parts = [...poleLine(poles), ...palm(lone)];
  ruins.forEach((spot, i) => {
    // Set on the lowest ground under its length, so no wall floats.
    const along = [-7, 0, 7, 14].map((x) => corridorHeightAt(corridor, spot.x + Math.cos(spot.yaw) * x, spot.z - Math.sin(spot.yaw) * x) ?? spot.y);
    for (const part of ruin(1 + i * 3)) parts.push(part.rotateY(spot.yaw).translate(spot.x, Math.min(spot.y, ...along), spot.z));
  });
  const merged = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide }));
  mesh.name = 'landmarks';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
