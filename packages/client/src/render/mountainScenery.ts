import { routeFrame, type BuiltCourse, TOWN_LENGTH, TOWN_SHELL_AT, TOWN_SHELLS } from '@lodgy/shared';
import * as THREE from 'three';
import { standingMaterial, withColours } from './decorRenderer';
import { instantiateFar } from './models';
import type { ModelKey } from './modelManifest';
import { mountainLand, VALLEY_DROP } from './mountainLand';
import { noise2 } from './mountainRelief';
import { createUnfinished, type Shell } from './unfinished';
import { Shapes, type V3 } from './sceneryShapes';
import { landHeight, routeDistance, surfaceYAt } from './terrain';

// What is seen from the mountain road and what stands at its foot. Drawing only: nothing here is solid.

// m from the road, where the far land starts and ends.
const FAR_FROM = 112;
const FAR_TO = 540;
const CLOUD_FROM = 230;
// Points of the far land to a side of the blocks it is worked out in.
const BLOCK = 8;

type Profile = readonly (readonly [distance: number, height: number])[];
// Heights of the far land over the road, by distance from it: across the valley to the village slope, and up the hills behind.
// Past the drop it climbs steadily, so that its groves and villages face the road over the edge of the near land, which hides anything low.
const VALLEY: Profile = [[112, -VALLEY_DROP - 6], [140, -18], [200, -10], [260, -3], [320, 6], [380, 24], [460, 56], [540, 44]];
// The inner edge of the far land is under the near land, so that its cells' outline is never seen.
const HILLS: Profile = [[112, -20], [150, 6], [230, 30], [310, 54], [420, 42], [540, 62]];

const read = (profile: Profile, d: number): number => {
  const i = profile.findIndex((p) => p[0] >= d);
  if (i === 0) return profile[0]![1];
  if (i < 0) return profile.at(-1)![1];
  const [a, ya] = profile[i - 1]!;
  const [b, yb] = profile[i]!;
  return ya + ((yb - ya) * (d - a)) / (b - a);
};
const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const noise = (x: number, z: number): number => Math.sin(x * 0.031 + Math.sin(z * 0.017) * 2) * 0.5 + Math.sin(z * 0.043 - x * 0.011) * 0.3 + Math.sin((x + z) * 0.097) * 0.2;

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(a: number, b: number, t: number): number {
  const at = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return at(16) | at(8) | at(0);
}

// m from the middle of the river's bed to its banks.
const RIVER_HALF = 36;

interface Ground {
  river?: number;
  y: number;
  colour: number;
  kind: 'floor' | 'river' | 'slope' | 'road' | 'wood';
  // How much of the valley side it is, 0 to 1.
  valley: number;
}

export interface MountainScenery {
  readonly group: THREE.Group;
  // Each frame: the cloud thickens in rain.
  update(rain: boolean, dt: number): void;
  dispose(): void;
}

// The pale braided river on the far land: a gravel bed, channels that wander, part and meet, green islands between.
function braided(material: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 river;\nvarying vec2 vRiver;\nvarying vec2 vGroundAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRiver = river;\nvGroundAt = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRiver;\nvarying vec2 vGroundAt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  if ( vRiver.y > 0.99 ) {
    float r = vRiver.x + 4.0 * sin( vGroundAt.x / 13.0 + sin( vGroundAt.y / 17.0 ) * 2.0 );
    float bed = 1.0 - smoothstep( 24.0, ${RIVER_HALF}.0, abs( r ) );
    float grain = fract( sin( dot( floor( vGroundAt / 2.5 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    vec3 gravel = vec3( 0.36, 0.29, 0.19 ) * ( 0.8 + 0.4 * grain );
    gravel = mix( gravel, vec3( 0.07, 0.11, 0.045 ), smoothstep( 0.45, 0.8, sin( vGroundAt.x / 23.0 ) * sin( vGroundAt.y / 19.0 + r / 9.0 ) ) );
    float water = 0.0;
    for ( int i = 0; i < 3; i++ ) {
      float k = float( i );
      float at = 17.0 * sin( vGroundAt.x / ( 37.0 + 9.0 * k ) + vGroundAt.y / ( 61.0 - 11.0 * k ) + 2.1 * k );
      water = max( water, 1.0 - smoothstep( 1.6, 4.2, abs( r - at ) ) );
    }
    gravel = mix( gravel, vec3( 0.52, 0.53, 0.44 ), water );
    diffuseColor.rgb = mix( diffuseColor.rgb, gravel, bed );
  }`);
  };
  material.customProgramCacheKey = () => 'braided';
  return material;
}

export function createMountainScenery(course: BuiltCourse, { lite = false, model: farModel = instantiateFar }: { lite?: boolean; model?: (key: ModelKey) => THREE.Object3D | null } = {}): MountainScenery {
  const group = new THREE.Group();
  const land = mountainLand(course);
  const frame = routeFrame(course);
  const route = course.route;
  const random = seeded(0x0a71a5);
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1]! + Math.hypot(route[i]![0] - route[i - 1]![0], route[i]![1] - route[i - 1]![1]));
  const total = cum.at(-1)!;
  const at = (along: number) => {
    const a = Math.min(total, Math.max(0, along));
    let i = 1;
    for (let hi = cum.length - 1; i < hi; ) {
      const middle = (i + hi) >> 1;
      if (cum[middle]! < a) i = middle + 1;
      else hi = middle;
    }
    const [x0, z0] = route[i - 1]!;
    const [x1, z1] = route[i]!;
    const span = cum[i]! - cum[i - 1]! || 1;
    const t = (a - cum[i - 1]!) / span;
    return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, tx: (x1 - x0) / span, tz: (z1 - z0) / span };
  };
  // Road heights every 30 m, for a far land that does not jump where the nearest stretch of road changes.
  const heights: number[] = [];
  for (let a = 0; a <= total; a += 30) {
    const p = at(a);
    heights.push(p.x, p.z, routeDistance(course, p.x, p.z).y);
  }
  const roadAround = (x: number, z: number): number => {
    let sum = 0;
    let weight = 0;
    for (let i = 0; i < heights.length; i += 3) {
      const dx = heights[i]! - x;
      const dz = heights[i + 1]! - z;
      const w = 1 / (dx * dx + dz * dz + 400) ** 2;
      sum += w * heights[i + 2]!;
      weight += w;
    }
    return sum / weight;
  };

  // Round wooded hills standing in the valley, a red road cut at their foot.
  const peaks: { x: number; z: number; r: number; h: number }[] = [];
  for (const share of [0.32, 0.6, 0.86]) {
    const p = at(total * share);
    for (const s of [-1, 1]) {
      const x = p.x - p.tz * 340 * s;
      const z = p.z + p.tx * 340 * s;
      if (land.side(x, z) > 0.7 && frame.nearest(x, z).d > 270 && peaks.every((q) => Math.hypot(q.x - x, q.z - z) > 320)) peaks.push({ x, z, r: 150, h: 75 + 30 * noise2(x, z) });
    }
  }

  const ground = (x: number, z: number, d: number, along: number): Ground => {
    const v = land.side(x, z, along);
    const base = roadAround(x, z);
    const n = noise(x, z);
    const rough = smooth((d - 150) / 60) * (v > 0.5 && d < 310 ? 1.5 : 9);
    let y = base + read(HILLS, d) * (1 - v) + read(VALLEY, d) * v + n * rough;
    // Gullied red earth, with scrub and woods on the crests and in the folds.
    const rib = Math.min(1, Math.abs(noise2(x / 21 + noise2(x / 60, z / 60) * 3, z / 21) - 0.5) * 3);
    let colour = mix(0x6b3a2c, 0xa2583e, rib);
    colour = mix(colour, 0x56614a, smooth((noise2(x / 48, z / 48) - 0.34) * 3.5) * 0.85);
    let kind: Ground['kind'] = 'slope';
    let river: number | undefined;
    if (v > 0.2 && d < 345) {
      colour = mix(0x46523a, 0x66654a, smooth(noise(x * 3, z * 3 + 9) * 2 - 0.4));
      kind = 'floor';
      // The river's bed; its channels are drawn by the material, finer than the grid.
      const bed = 232 + 26 * Math.sin(x / 83) + 18 * Math.sin(z / 57);
      river = d - bed;
      if (Math.abs(river) < RIVER_HALF) kind = 'river';
    }
    for (const peak of peaks) {
      const k = 1 - Math.hypot(x - peak.x, z - peak.z) / peak.r;
      if (k <= 0 || kind === 'river') continue;
      y += peak.h * smooth(k) ** 0.85;
      colour = mix(0x44503a, 0x5b6648, noise2(x / 17, z / 17));
      kind = 'wood';
      // A road cut a third of the way up: its grey bed below, its red face above.
      if (k > 0.2 && k < 0.42) [colour, kind] = k < 0.27 ? [0x8a817a, 'road'] : [mix(0x9a4630, 0xb8603f, rib), 'road'];
    }
    // Terraces in the hills behind the town.
    if (v < 0.5 && kind === 'slope' && along < TOWN_LENGTH + 150) colour = mix(colour, Math.floor(y / 4) % 2 ? 0x8a7a55 : 0x5d5638, 0.6);
    // The cloud takes the summits.
    colour = mix(colour, 0xc3c9ce, smooth((y - base - 48) / 40) * 0.9);
    return { y, colour, kind, river, valley: v };
  };

  // The far land: one grid round the whole climb, without the cells a player could reach.
  const cell = lite ? 18 : 12;
  const xs = route.map((p) => p[0]);
  const zs = route.map((p) => p[1]);
  const x0 = Math.min(...xs) - FAR_TO;
  const z0 = Math.min(...zs) - FAR_TO;
  const cols = Math.ceil((Math.max(...xs) + FAR_TO - x0) / cell);
  const rows = Math.ceil((Math.max(...zs) + FAR_TO - z0) / cell);
  const vertices: ({ x: number; z: number; d: number; ground: Ground } | null)[] = new Array((cols + 1) * (rows + 1)).fill(null);
  // In blocks, each with the few pieces of road that can be nearest to any of its points; most blocks lie wholly out of reach.
  const { minX, maxX, minZ, maxZ, count: pieces } = frame.segment;
  const half = ((BLOCK - 1) * cell * Math.SQRT2) / 2;
  for (let bj = 0; bj <= rows; bj += BLOCK) {
    for (let bi = 0; bi <= cols; bi += BLOCK) {
      const [left, top] = [x0 + bi * cell, z0 + bj * cell];
      const [right, bottom] = [left + (BLOCK - 1) * cell, top + (BLOCK - 1) * cell];
      const middle = frame.nearest((left + right) / 2, (top + bottom) / 2).d;
      if (middle - half > FAR_TO || middle + half < FAR_FROM) continue;
      const near: number[] = [];
      const reach = (middle + half + 1e-6) ** 2;
      for (let s = 0; s < pieces; s++) {
        const dx = Math.max(minX[s]! - right, left - maxX[s]!, 0);
        const dz = Math.max(minZ[s]! - bottom, top - maxZ[s]!, 0);
        if (dx * dx + dz * dz <= reach) near.push(s);
      }
      for (let j = bj; j < bj + BLOCK && j <= rows; j++) {
        for (let i = bi; i < bi + BLOCK && i <= cols; i++) {
          const x = x0 + i * cell;
          const z = z0 + j * cell;
          const { d, along } = frame.nearestIn(x, z, near);
          if (d >= FAR_FROM && d < FAR_TO) vertices[j * (cols + 1) + i] = { x, z, d, ground: ground(x, z, d, along) };
        }
      }
    }
  }
  // Shared vertices, so that colours and light run smoothly across the far land.
  const tint = new THREE.Color();
  const farPositions: number[] = [];
  const farColours: number[] = [];
  const farIndices: number[] = [];
  const farRiver: number[] = [];
  const slot = vertices.map((v) => {
    if (!v) return -1;
    tint.setHex(v.ground.colour);
    farPositions.push(v.x, v.ground.y, v.z);
    farColours.push(tint.r, tint.g, tint.b);
    farRiver.push(Math.max(-80, Math.min(80, v.ground.river ?? 80)), v.ground.river === undefined ? 0 : 1);
    return farPositions.length / 3 - 1;
  });
  // x, y and z of each tree in turn: there are tens of thousands.
  const olives: number[] = [];
  const pines: number[] = [];
  const poplars: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const first = j * (cols + 1) + i;
      const below = first + cols + 1;
      const spot = vertices[first];
      const down = vertices[below];
      const across = vertices[below + 1];
      const right = vertices[first + 1];
      if (!spot || !down || !across || !right) continue;
      farIndices.push(slot[first]!, slot[below]!, slot[below + 1]!, slot[first]!, slot[below + 1]!, slot[first + 1]!);
      const kind = spot.ground.kind;
      for (let k = 0; k < (kind === 'floor' ? 6 : kind === 'wood' ? 4 : 2); k++) {
        const u = random();
        const w = random();
        const x = spot.x + u * cell;
        const z = spot.z + w * cell;
        const y = spot.ground.y * (1 - u) * (1 - w) + right.ground.y * u * (1 - w) + down.ground.y * (1 - u) * w + across.ground.y * u * w;
        if (kind === 'floor') (noise2(x / 60 + 5, z / 60) > 0.72 ? poplars : olives).push(x, y - 0.3, z);
        else if (kind === 'wood') pines.push(x, y - 0.5, z);
        else if (kind === 'river' && random() < 0.05) poplars.push(x, y - 0.3, z);
        else if (kind === 'slope' && noise2(x / 48, z / 48) > 0.3 && random() < 0.75) pines.push(x, y - 0.4, z);
      }
    }
  }

  // Hamlets of flat-roofed houses on the valley floor, and villages with a minaret on the far slope.
  const inValley = vertices.filter((v): v is NonNullable<typeof v> => v !== null && v.ground.kind !== 'river' && v.ground.kind !== 'road' && v.ground.valley > 0.8);
  const spread = (from: number, to: number, count: number, apart: number) => {
    const pool = inValley.filter((v) => v.d > from && v.d < to);
    const chosen: typeof pool = [];
    for (let tries = 0; chosen.length < count && tries < 400 && pool.length > 0; tries++) {
      const next = pool[Math.floor(random() * pool.length)]!;
      if (chosen.every((c) => Math.hypot(c.x - next.x, c.z - next.z) > apart)) chosen.push(next);
    }
    return chosen;
  };
  const WALLS = [0xffd9cc, 0xffffff, 0xf2c9a8, 0xffe7d0];
  const houses: { at: V3; yaw: number; scale: V3; colour: number }[] = [];
  const towers: { at: V3; yaw: number; size: V3; colour: number }[] = [];
  const village = (centre: { x: number; z: number }, count: number, radius: number, tower: boolean) => {
    for (let k = 0; k < count + (tower ? 1 : 0); k++) {
      const x = centre.x + (random() - 0.5) * radius * 2;
      const z = centre.z + (random() - 0.5) * radius * 2;
      const { d, along } = frame.nearest(x, z);
      if (d < FAR_FROM + 14) continue;
      const y = ground(x, z, d, along).y;
      const yaw = random() * 0.6;
      if (tower && k === count) {
        towers.push({ at: [x, y - 1, z], yaw, size: [3.5, 22, 3.5], colour: 0xc9906c });
        towers.push({ at: [x, y + 21, z], yaw, size: [1.6, 4, 1.6], colour: 0xd8b08c });
      } else houses.push({ at: [x, y - 0.6, z], yaw, scale: [0.8 + random() * 0.4, 0.8 + random() * 0.7, 0.8 + random() * 0.4], colour: WALLS[Math.floor(random() * WALLS.length)]! });
    }
  };
  for (const c of spread(150, 345, lite ? 9 : 16, 130)) village(c, 5 + Math.floor(random() * 6), 24, false);
  for (const c of spread(385, 460, 3, 400)) village(c, lite ? 20 : 34, 45, true);

  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const add = (name: string, shapes: Shapes) => {
    const mesh = new THREE.Mesh(shapes.geometry(), material);
    mesh.name = name;
    group.add(mesh);
  };
  const farGeometry = new THREE.BufferGeometry();
  farGeometry.setAttribute('position', new THREE.Float32BufferAttribute(farPositions, 3));
  farGeometry.setAttribute('color', new THREE.Float32BufferAttribute(farColours, 3));
  farGeometry.setIndex(farIndices);
  farGeometry.computeVertexNormals();
  farGeometry.setAttribute('river', new THREE.Float32BufferAttribute(farRiver, 2));
  const farMaterial = braided(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const farLand = new THREE.Mesh(farGeometry, farMaterial);
  farLand.name = 'far-land';
  group.add(farLand);

  const disposables: { dispose(): void }[] = [material, farMaterial];
  // One kit model's far version (cards for a tree, a plain block for a house), stood at each of `matrices`; nothing without the model.
  const planted = (name: string, key: ModelKey, matrices: Float32Array, colours?: readonly number[]) => {
    const model = farModel(key);
    if (!model) return;
    model.updateMatrixWorld(true);
    model.traverse((node) => {
      const source = node as THREE.Mesh;
      if (!source.isMesh) return;
      const geometry = withColours(source.geometry.clone().applyMatrix4(source.matrixWorld));
      geometry.userData = {};
      const material = standingMaterial(source.material as THREE.Material, lite);
      const mesh = new THREE.InstancedMesh(geometry, material, 0);
      mesh.count = matrices.length / 16;
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(matrices, 16);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3).fill(1), 3);
      const tint = new THREE.Color();
      colours?.forEach((colour, i) => mesh.setColorAt(i, tint.setHex(colour)));
      mesh.name = name;
      mesh.computeBoundingSphere();
      group.add(mesh);
      disposables.push(mesh, material);
    });
  };
  // What Matrix4.compose gives for a turn about the vertical.
  const stand = (matrices: Float32Array, i: number, x: number, y: number, z: number, yaw: number, wide: number, high: number, deep: number) => {
    const sin = Math.sin(yaw / 2);
    const turned = Math.cos(yaw / 2) * (sin + sin);
    const straight = 1 - sin * (sin + sin);
    const m = i * 16;
    matrices[m] = straight * wide;
    matrices[m + 2] = -turned * wide;
    matrices[m + 5] = high;
    matrices[m + 8] = turned * deep;
    matrices[m + 10] = straight * deep;
    matrices[m + 12] = x;
    matrices[m + 13] = y;
    matrices[m + 14] = z;
    matrices[m + 15] = 1;
  };
  // At most `cap` of the places in the list, evenly thinned.
  const trees = (list: readonly number[], cap: number, low: number, high: number): Float32Array => {
    const all = list.length / 3;
    const matrices = new Float32Array(Math.min(all, cap) * 16);
    let n = 0;
    for (let i = 0; i < all; i++) {
      if (all > cap && Math.floor((i * cap) / all) === Math.floor(((i - 1) * cap) / all)) continue;
      const size = low + random() * (high - low);
      const yaw = random() * 6;
      stand(matrices, n++, list[i * 3]!, list[i * 3 + 1]!, list[i * 3 + 2]!, yaw, size, size * (0.85 + random() * 0.3), size);
    }
    return matrices;
  };
  planted('olives', 'decor.tree.olive', trees(olives, lite ? 8000 : 22000, 1.8, 2.8));
  planted('poplars', 'decor.tree.poplarA', trees(poplars, lite ? 500 : 1400, 0.8, 1.3));
  planted('pines', 'decor.pine', trees(pines, lite ? 3000 : 9000, 0.45, 0.95));
  for (const [k, key] of (['decor.house.mountainA', 'decor.house.mountainC', 'decor.house.mountainB'] as const).entries()) {
    const own = houses.filter((_, i) => i % 3 === k);
    const matrices = new Float32Array(own.length * 16);
    own.forEach(({ at: [x, y, z], yaw, scale }, i) => stand(matrices, i, x, y, z, yaw, ...scale));
    planted('houses', key, matrices, own.map((house) => house.colour));
  }

  const minarets = new Shapes();
  for (const t of towers) {
    minarets.at(t.at[0], t.at[1], t.at[2], t.yaw);
    minarets.box([0, t.size[1] / 2, 0], t.size, t.colour);
    minarets.box([0, t.size[1] + 0.3, 0], [t.size[0] * 1.2, 0.6, t.size[2] * 1.2], 0xe4cdb4);
  }
  if (towers.length > 0) add('minarets', minarets);

  // The town at the foot.
  const town = new Shapes();
  const heightAt = (x: number, z: number) => surfaceYAt(course, x, z) ?? landHeight(course, x, z);
  // The road frame at `along`: +x to the right of the road, +z along it.
  const roadside = (along: number, lateral: number) => {
    const p = at(along);
    const x = p.x - p.tz * lateral;
    const z = p.z + p.tx * lateral;
    return { x, z, y: heightAt(x, z), yaw: Math.atan2(p.tx, p.tz) };
  };
  const place = (along: number, lateral: number, clear: number): boolean => {
    const p = roadside(along, lateral);
    town.at(p.x, p.y, p.z, p.yaw);
    // The road winds: nothing may land on another part of it.
    return frame.nearest(p.x, p.z).d >= clear;
  };
  // A flat strip that follows the ground, between two laterals.
  const strip = (from: number, to: number, a: number, b: number, lift: number, colour: number) => {
    town.at(0, 0, 0);
    const corner = (along: number, lateral: number): V3 => {
      const p = roadside(along, lateral);
      return [p.x, p.y + lift, p.z];
    };
    town.quad(corner(from, a), corner(from, b), corner(to, b), corner(to, a), colour);
  };
  for (const s of [-1, 1]) {
    for (let a = 4; a < TOWN_LENGTH; a += 2) {
      // Mud at the road's edge, then a brick pavement.
      const wide = 5.9 + random() * 0.9;
      strip(a, a + 2, s * 5.05, s * wide, 0.035, random() < 0.5 ? 0x6e4c38 : 0x7d5a43);
      for (let k = 0; k < 3; k++) strip(a, a + 1.9, s * (7 + k * 0.6), s * (7.55 + k * 0.6), 0.05, (Math.floor(a / 2) + k) % 2 ? 0xa86352 : 0x95564a);
    }
  }
  // Tarpaulin stalls.
  for (const [a, s, tarp] of [[48, -1, 0x2f6a52], [58, -1, 0x3d628c], [69, -1, 0x6d6f6a], [150, 1, 0x3d628c], [161, 1, 0x2f6a52], [236, -1, 0x8a4038]] as const) {
    if (!place(a, s * 11, 9)) continue;
    for (const x of [-1.2, 1.2]) for (const z of [-1.6, 1.6]) town.rod([x, 0, z], [x, x * s < 0 ? 2.5 : 2.1, z], 0.1, 0x5b4636);
    town.quad([-1.6, 1.99 + 0.29 * (1 + s), -2], [1.6, 1.99 + 0.29 * (1 - s), -2], [1.6, 1.99 + 0.29 * (1 - s), 2], [-1.6, 1.99 + 0.29 * (1 + s), 2], tarp);
    town.box([0, 0.45, 0], [1.6, 0.9, 2.6], 0x8a6a48);
    for (let k = 0; k < 6; k++) town.box([(k % 2) - 0.5, 1.05, k * 0.4 - 1], [0.6, 0.3, 0.35], [0xc9772c, 0x8fa03c, 0xb03a2e][k % 3]!);
  }
  // Concrete poles with sagging cables, and a few wires across the road.
  let before: V3[] | null = null;
  for (let a = 18, n = 0; a < TOWN_LENGTH; a += 34, n++) {
    if (!place(a, 9.6, 8)) {
      before = null;
      continue;
    }
    town.box([0, 4.2, 0], [0.34, 8.4, 0.26], 0xb4afa4);
    town.box([0, 8.1, 0], [1.3, 0.14, 0.14], 0x8d887e);
    const p = roadside(a, 9.6);
    const heads = [-0.55, 0.55].map((x): V3 => [p.x + x * Math.cos(p.yaw), p.y + 8.2, p.z - x * Math.sin(p.yaw)]);
    const cable = (from: V3, to: V3, sag: number) => {
      town.at(0, 0, 0);
      const point = (t: number): V3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t];
      for (let k = 0; k < 6; k++) town.rod(point(k / 6), point((k + 1) / 6), 0.04, 0x1d1c1b);
    };
    if (before) heads.forEach((head, i) => cable(before![i]!, head, 0.7));
    if (n % 3 === 1) {
      const across = roadside(a + 6, -10);
      town.at(across.x, across.y, across.z, across.yaw);
      town.box([0, 3.6, 0], [0.3, 7.2, 0.24], 0xb4afa4);
      cable(heads[0]!, [across.x, across.y + 7, across.z], 0.5);
    }
    before = heads;
  }
  add('town', town);
  const shells = createUnfinished(TOWN_SHELLS.map(([along, s, width, storeys, brick]): Shell => {
    const p = at(along);
    const { x, z, y } = roadside(along, s * TOWN_SHELL_AT);
    return { x, y, z, yaw: Math.atan2(p.tz * s, -p.tx * s), width, storeys, brick };
  }));
  if (shells.group.children.length > 0) group.add(...shells.group.children);
  disposables.push(shells);

  // Low cloud lying against the far hills: upright soft sheets, each turned to the road, none within CLOUD_FROM m of it.
  const puff = new Uint8Array(64 * 64 * 4);
  for (let j = 0; j < 64; j++) {
    for (let i = 0; i < 64; i++) {
      const r = Math.hypot((i - 31.5) / 31.5, (j - 31.5) / 31.5);
      puff.set([255, 255, 255, Math.round(255 * smooth((1 - r) * 1.7) * (0.82 + 0.18 * noise(i * 6, j * 6)))], (j * 64 + i) * 4);
    }
  }
  const cloudMap = new THREE.DataTexture(puff, 64, 64, THREE.RGBAFormat);
  cloudMap.magFilter = THREE.LinearFilter;
  cloudMap.minFilter = THREE.LinearFilter;
  cloudMap.needsUpdate = true;
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xbcc5cd, map: cloudMap, transparent: true, depthWrite: false, opacity: 0.8, side: THREE.DoubleSide, forceSinglePass: true });
  const sheets: { at: V3; yaw: number; scale: V3 }[] = [];
  const clearOfRoad = vertices.filter((v): v is NonNullable<typeof v> => v !== null && v.d > CLOUD_FROM + 40);
  for (let tries = 0; sheets.length < (lite ? 80 : 170) && tries < 6000 && clearOfRoad.length > 0; tries++) {
    const v = clearOfRoad[Math.floor(random() * clearOfRoad.length)]!;
    if (sheets.some((c) => Math.hypot(c.at[0] - v.x, c.at[2] - v.z) < 70)) continue;
    const near = at(frame.nearest(v.x, v.z).along);
    const y = roadAround(v.x, v.z) + 34 + random() * 22;
    sheets.push({ at: [v.x, y, v.z], yaw: Math.atan2(near.x - v.x, near.z - v.z), scale: [190 + random() * 120, 52 + random() * 34, 1] });
  }
  const sheet = new THREE.PlaneGeometry(1, 1);
  const cloud = new THREE.InstancedMesh(sheet, cloudMaterial, sheets.length);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  sheets.forEach((c, i) => cloud.setMatrixAt(i, matrix.compose(new THREE.Vector3(...c.at), turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw), new THREE.Vector3(...c.scale))));
  cloud.name = 'cloud';
  cloud.computeBoundingSphere();
  cloud.renderOrder = 1;
  group.add(cloud);
  disposables.push(cloud, cloudMaterial, cloudMap);

  return {
    group,
    update(rain, dt) {
      const ease = Math.min(1, dt * 1.5);
      cloudMaterial.opacity += ((rain ? 0.97 : 0.82) - cloudMaterial.opacity) * ease;
      // In rain the cloud comes down the hills and thickens.
      cloud.position.y += ((rain ? -16 : 0) - cloud.position.y) * ease;
    },
    dispose() {
      group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      for (const d of disposables) d.dispose();
    },
  };
}
