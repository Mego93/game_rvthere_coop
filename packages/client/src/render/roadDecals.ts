import { ROAD_WIDTH, routeFrame, segmentRanges, type BuiltCourse, type CourseDef } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUND_PALETTES } from './groundBlend';
import { canvasTexture } from './signTexture';
import { surfaceYAt } from './terrain';

export type DecalKind = 'spill' | 'edge' | 'centre' | 'patch' | 'cracks' | 'tyres' | 'drift' | 'pavement' | 'kerb';

export interface DecalQuad {
  kind: DecalKind;
  // Four corners, counter-clockwise from above: start left, start right, end right, end left.
  corners: [number, number, number][];
  // The share of the cell's length that this quad shows, from and to.
  v: [number, number];
}

// The atlas is a row of cells, one per kind.
export const DECAL_CELLS: readonly DecalKind[] = ['spill', 'edge', 'centre', 'patch', 'cracks', 'tyres', 'drift', 'pavement', 'kerb'];

const STEP = 4;
const HALF = ROAD_WIDTH / 2;
const LIFT = 0.025;
const PAVEMENT: readonly [number, number] = [HALF + 0.5, HALF + 3.2];
// rad, a turn this sharp over the next 40 m gets tyre marks before it.
const BEND = 0.3;
const KERB_BEND = 0.15;

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The worn road as flat quads following the route; only on plain road and roadworks.
export function roadDecals(course: BuiltCourse, def: CourseDef): DecalQuad[] {
  const frame = routeFrame(course);
  const random = seeded(course.route.length * 2654435761);
  const ranges = segmentRanges(def);
  const paved = ranges.filter((r, i) => ['road', 'roadworks'].includes(def.segments[i]!.type));
  const quads: DecalQuad[] = [];
  const at = (along: number, lateral: number): [number, number, number] | null => {
    const p = frame.pointAt(along);
    const q = frame.pointAt(along + 0.5);
    const length = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const x = p.x - ((q.z - p.z) / length) * lateral;
    const z = p.z + ((q.x - p.x) / length) * lateral;
    // The verge reaches past the road box: take the road's own height there.
    const y = surfaceYAt(course, x, z) ?? surfaceYAt(course, p.x, p.z);
    return y === undefined || y === null ? null : [x, y + LIFT, z];
  };
  const quad = (kind: DecalKind, from: number, to: number, left: number, right: number, v: [number, number] = [0, 1], lift = 0) => {
    const corners = [at(from, left), at(from, right), at(to, right), at(to, left)];
    if (corners.some((c) => c === null)) return;
    quads.push({ kind, corners: corners.map((c) => [c![0], c![1] + lift, c![2]] as [number, number, number]), v });
  };
  const heading = (along: number) => {
    const p = frame.pointAt(along);
    const q = frame.pointAt(along + 1);
    return Math.atan2(q.z - p.z, q.x - p.x);
  };
  const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const city = def.theme === 'city';
  const sandy = def.theme === 'desert' || def.theme === 'airport';

  for (const range of paved) {
    for (let from = range.from; from + 0.5 < range.to; from += STEP) {
      const to = Math.min(range.to, from + STEP);
      const v: [number, number] = [0, (to - from) / STEP];
      const step = Math.round(from / STEP);
      for (const side of [-1, 1]) {
        // The spill lies across the road's edge; its ragged side is to the outside.
        quad('spill', from, to, side * (HALF - 0.5), side * (HALF + 0.55 + random() * 0.7), v, 0.004);
        quad('edge', from, to, side * (HALF - 0.55), side * (HALF - 0.4), v, 0.008);
        if (city) {
          quad('pavement', from, to, side * PAVEMENT[0], side * PAVEMENT[1], v, 0.02);
          // The painted kerb warns of a bend; on the straights the pavement's own edge does.
          if (Math.abs(turn(heading(Math.max(0, from - 12)), heading(from + 24))) >= KERB_BEND) quad('kerb', from, to, side * (PAVEMENT[0] - 0.25), side * PAVEMENT[0], v, 0.09);
        }
      }
      if (step % 2 === 0) quad('centre', from, to, -0.08, 0.08, v, 0.008);
      if (random() < 0.09) {
        const lateral = (random() - 0.5) * (ROAD_WIDTH - 3);
        const width = 0.9 + random() * 1.6;
        quad(random() < 0.5 ? 'patch' : 'cracks', from, to, lateral - width / 2, lateral + width / 2, v, 0.012);
      }
      if (sandy && random() < 0.07) {
        const side = random() < 0.5 ? -1 : 1;
        quad('drift', from, Math.min(range.to, from + STEP * 2), side * (HALF - 1.2 - random() * 2.2), side * (HALF + 1.6), [0, 1], 0.016);
      }
    }
    for (let along = range.from + 60; along + 40 < range.to; along += 20) {
      if (Math.abs(turn(heading(along), heading(along + 40))) < BEND) continue;
      const lane = random() < 0.5 ? 2 : -2.4;
      for (const wheel of [-0.75, 0.75]) for (let k = 0; k < 4; k++) quad('tyres', along - 24 + k * STEP, along - 20 + k * STEP, lane + wheel - 0.14, lane + wheel + 0.14, [k / 4, (k + 1) / 4], 0.014);
      along += 80;
    }
  }
  return quads;
}

const CELL = 128;

function paint(context: CanvasRenderingContext2D, sandColour: string, gravel: number): void {
  const random = seeded(77);
  const cell = (kind: DecalKind, draw: (x: number) => void) => draw(DECAL_CELLS.indexOf(kind) * CELL);
  const dots = (x: number, count: number, size: number, colours: string[], where: () => [number, number]) => {
    for (let i = 0; i < count; i++) {
      const [u, v] = where();
      context.fillStyle = colours[Math.floor(random() * colours.length)]!;
      context.beginPath();
      context.arc(x + u * CELL, v * CELL, size * (0.4 + random()), 0, Math.PI * 2);
      context.fill();
    }
  };
  const wear = (x: number, alpha: number) => {
    context.globalCompositeOperation = 'destination-out';
    dots(x, 90, 4, [`rgba(0,0,0,${alpha})`], () => [0.04 + random() * 0.92, random()]);
    context.globalCompositeOperation = 'source-over';
  };
  // Left edge of the cell lies on the road, right edge in the verge.
  // The ground's own colour in a few shades, thinning out unevenly.
  const shades = [0.82, 0.94, 1.05].map((k) => `#${[16, 8, 0].map((shift) => Math.min(255, Math.round(((gravel >> shift) & 0xff) * k)).toString(16).padStart(2, '0')).join('')}`);
  cell('spill', (x) => dots(x, 420, 2.6, shades, () => [Math.min(0.96, Math.max(0.04, 0.42 + (random() - 0.5) * (random() + 0.4))), random()]));
  cell('edge', (x) => {
    context.fillStyle = 'rgba(232,228,214,0.8)';
    context.fillRect(x + 8, 0, CELL - 16, CELL);
    wear(x, 0.9);
  });
  cell('centre', (x) => {
    context.fillStyle = 'rgba(236,231,214,0.85)';
    context.fillRect(x + 8, 10, CELL - 16, CELL - 20);
    wear(x, 0.8);
  });
  cell('patch', (x) => {
    context.fillStyle = 'rgba(38,36,34,0.55)';
    context.beginPath();
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const r = 42 + random() * 16;
      context.lineTo(x + CELL / 2 + Math.cos(angle) * r, CELL / 2 + Math.sin(angle) * r);
    }
    context.fill();
  });
  cell('cracks', (x) => {
    context.strokeStyle = 'rgba(20,18,16,0.75)';
    context.lineWidth = 1.6;
    for (let k = 0; k < 7; k++) {
      let u = 30 + random() * 68;
      let v = 30 + random() * 68;
      context.beginPath();
      context.moveTo(x + u, v);
      for (let i = 0; i < 5; i++) {
        u = Math.min(120, Math.max(8, u + (random() - 0.5) * 30));
        v = Math.min(120, Math.max(8, v + (random() - 0.5) * 30));
        context.lineTo(x + u, v);
      }
      context.stroke();
    }
  });
  cell('tyres', (x) => {
    for (let v = 0; v < CELL; v += 2) {
      context.fillStyle = `rgba(14,12,10,${0.25 + random() * 0.3})`;
      context.fillRect(x + 24, v, CELL - 48, 2);
    }
  });
  cell('drift', (x) => dots(x, 1500, 1.5, [sandColour], () => [Math.min(0.92, Math.max(0.08, 0.72 + (random() - 0.5) * random() * 1.4)), 0.5 + (random() - 0.5) * random() * 1.8]));
  cell('pavement', (x) => {
    context.fillStyle = '#b7a18c';
    context.fillRect(x, 0, CELL, CELL);
    context.strokeStyle = 'rgba(90,70,55,0.5)';
    context.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      context.strokeRect(x + i * 32, 0, 32, CELL);
      context.strokeRect(x, i * 32, CELL, 32);
    }
    dots(x, 200, 2, ['rgba(70,55,45,0.35)', 'rgba(235,220,200,0.3)'], () => [0.03 + random() * 0.94, random()]);
  });
  cell('kerb', (x) => {
    for (let i = 0; i < 2; i++) {
      context.fillStyle = i === 0 ? '#cfc6b4' : '#a47a6c';
      context.fillRect(x, i * 64, CELL, 64);
    }
    wear(x, 0.6);
  });
}

// One mesh for the whole road: a few thousand flat quads cost less than a draw call per stretch.
export function createRoadDecals(course: BuiltCourse, def: CourseDef): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  const texture = canvasTexture(CELL * DECAL_CELLS.length, CELL, (context) => paint(context, def.theme === 'airport' ? '#bfa57c' : '#c99f68', GROUND_PALETTES[def.theme ?? 'desert'].shoulder));
  if (!texture) return { group, dispose() {} };
  const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const list: THREE.BufferGeometry[] = [];
  for (const { kind, corners, v } of roadDecals(course, def)) {
    const u0 = DECAL_CELLS.indexOf(kind) / DECAL_CELLS.length;
    const du = 1 / DECAL_CELLS.length;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    // Half a texel in from the cell's sides, so a neighbour never bleeds in.
    const inset = 0.5 / (CELL * DECAL_CELLS.length);
    // A mirrored side runs its corners the other way round; the cell's left still lies towards the road.
    const mirrored = (corners[1]![0] - corners[0]![0]) * (corners[2]![2] - corners[0]![2]) - (corners[1]![2] - corners[0]![2]) * (corners[2]![0] - corners[0]![0]) > 0;
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([u0 + inset, v[0], u0 + du - inset, v[0], u0 + du - inset, v[1], u0 + inset, v[1]], 2));
    geometry.setIndex(mirrored ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
    list.push(geometry);
  }
  if (list.length > 0) {
    const mesh = new THREE.Mesh(mergeGeometries(list)!, material);
    mesh.receiveShadow = true;
    mesh.name = 'road-decals';
    group.add(mesh);
    for (const geometry of list) geometry.dispose();
  }
  return {
    group,
    dispose() {
      for (const mesh of group.children) (mesh as THREE.Mesh).geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
