import { CORRIDOR_BLEND_START, corridorHeightAt, corridorOf, getCourseDef, routeFrame, type BuiltCourse, type Corridor, type CorridorTile, type RouteHit } from '@lodgy/shared';
import * as THREE from 'three';
import { TEXTURE_METRES_PER_REPEAT } from './groundMerge';
import { createSculptor, type Shaped } from './cliffMesh';
import { mountainLand } from './mountainLand';
import { mountainRelief } from './mountainRelief';
import { ribbed } from './rockRibs';
import { groundTexture, tinted, type SceneOptions } from './groundTextures';
import { STONY_COURSE, stonyRise, stonyShade } from './stonyHills';
import { terrainShade } from './terrain';

// Metres a tile's edge skirt hangs below its surface, so a crack to a missing neighbour or the far land shows no gap.
export const SKIRT = 2;
const SAND = 0xd9b77a;
const ROCK: readonly [number, number, number] = [0.55, 0.46, 0.4];
const RED_ROCK: readonly [number, number, number] = [0.86, 0.74, 0.68];
// The stony desert's slopes stay a light beige-brown.
const STONE_FACE: readonly [number, number, number] = [0.93, 0.86, 0.77];
const BLOCK = 8;
const UPDATE_SECONDS = 0.25;
// m from the start within which the mountain's tiles, the dear ones to shape, are built as it opens; the frames after build the rest.
export const OPENING_RADIUS = 64;
// A loaded tile is kept until it is this much farther than the radius.
const KEEP_MARGIN = 64;
export const MAX_BUILDS = 3;
// The mountain's land beyond its shaped tiles, where the road climbing ahead would hang in the air: every COARSE-th point of the physics grid. That within COARSE_FIRST m is there from the first frame; the rest follows, COARSE_BUILDS tiles at a time, and stays.
const COARSE = 2;
const COARSE_FIRST = 350;
const COARSE_BUILDS = 6;
const COARSE_SKIRT = 6;

export interface TileGeometry {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colours: Float32Array;
  indices: Uint16Array | Uint32Array;
  vertices: number;
}

const smoothstep = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

// How a theme draws the land other than the physics has it.
export interface LandLook {
  // `hit` is the nearest place on the road, where the caller knows it.
  height?(x: number, z: number, y: number, hit?: RouteHit): number;
  // Multiplies the colour of the land `d` m from the road.
  tint?(x: number, z: number, d: number, hit?: RouteHit): readonly [number, number, number] | null;
  // Reshapes a tile's surface, adding points where it needs them.
  shape?(positions: ArrayLike<number>, colours: ArrayLike<number>, indices: ArrayLike<number>): Shaped;
  rock: readonly [number, number, number];
  // m its edge hangs below; SKIRT when left out.
  skirt?: number;
}

// The tile's surface vertices in Rapier's layout (index zi + xi * (rows + 1)), then a skirt ring below its edge. Each cell splits along (x1, z0)-(x0, z1), as Rapier and corridorHeightAt do.
export function buildTileGeometry(course: BuiltCourse, corridor: Corridor, tile: CorridorTile, look: LandLook = { rock: ROCK }): TileGeometry {
  const frame = routeFrame(course);
  const stride = tile.rows + 1;
  const surface = stride * (tile.cols + 1);
  const ring = 2 * (tile.cols + tile.rows);
  const vertices = surface + ring;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const uvs = new Float32Array(vertices * 2);
  const colours = new Float32Array(vertices * 3);
  // Segments that can be the nearest to a point of this tile (fade distance only needs the land within 60 m of the road).
  const size = tile.cols * tile.cell;
  const reach = 60 + size;
  const { minX, maxX, minZ, maxZ, count } = frame.segment;
  const near: number[] = [];
  for (let i = 0; i < count; i++) {
    if (maxX[i]! < tile.x0 - reach || minX[i]! > tile.x0 + size + reach || maxZ[i]! < tile.z0 - reach || minZ[i]! > tile.z0 + size + reach) continue;
    near.push(i);
  }
  // The pieces of road that can be the nearest to a point of each block of the tile: far fewer than for the whole of it.
  const span = (BLOCK - 1) * tile.cell;
  const blocks = Math.ceil(stride / BLOCK);
  const blockNear: number[][] = [];
  for (let k = 0; near.length > 0 && k < Math.ceil((tile.cols + 1) / BLOCK) * blocks; k++) {
    const left = tile.x0 + Math.floor(k / blocks) * BLOCK * tile.cell;
    const top = tile.z0 + (k % blocks) * BLOCK * tile.cell;
    const within = frame.nearestIn(left + span / 2, top + span / 2, near).d + (span * Math.SQRT2) / 2 + 1e-6;
    blockNear.push(near.filter((i) => {
      const gx = Math.max(minX[i]! - left - span, left - maxX[i]!, 0);
      const gz = Math.max(minZ[i]! - top - span, top - maxZ[i]!, 0);
      return gx * gx + gz * gz <= within * within;
    }));
  }
  // The road nearest to each point, null where none comes near the tile. Only up to `sure` m is it the nearest of the whole route.
  const sure = reach - 1;
  const hits: (RouteHit | null)[] = [];
  for (let xi = 0; xi <= tile.cols; xi++) {
    for (let zi = 0; zi <= tile.rows; zi++) hits.push(near.length > 0 ? frame.nearestIn(tile.x0 + xi * tile.cell, tile.z0 + zi * tile.cell, blockNear[Math.floor(xi / BLOCK) * blocks + Math.floor(zi / BLOCK)]!) : null);
  }
  const sureHit = (v: number): RouteHit | undefined => {
    const hit = hits[v];
    return hit && hit.d <= sure ? hit : undefined;
  };
  const stony = course.id === STONY_COURSE;
  // The hills fade out before the last tile's edge, where the far land takes over.
  const inside = (x: number, z: number): number => {
    for (let ring = 1; ring <= 2; ring++) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (corridorHeightAt(corridor, x + dx! * ring * 8, z + dz! * ring * 8) === null) return (ring - 1) / 2;
    }
    return 1;
  };
  const rises = new Map<number, number>();
  const riseAt = (x: number, z: number): number => {
    if (!stony) return 0;
    const key = x * 100003 + z;
    let rise = rises.get(key);
    if (rise === undefined) {
      const d = frame.nearest(x, z).d;
      const full = stonyRise(x, z, d);
      rise = full === 0 ? 0 : full * inside(x, z);
      rises.set(key, rise);
    }
    return rise;
  };
  const shape = (x: number, z: number, y: number, hit?: RouteHit): number => look.height?.(x, z, y, hit) ?? y;
  const heightOf = (x: number, z: number, own: number): number => {
    const h = corridorHeightAt(corridor, x, z);
    return h === null ? own : shape(x, z, h + riseAt(x, z));
  };
  const drawn = new Float64Array(surface);
  for (let xi = 0; xi <= tile.cols; xi++) {
    for (let zi = 0; zi <= tile.rows; zi++) {
      const x = tile.x0 + xi * tile.cell;
      const z = tile.z0 + zi * tile.cell;
      drawn[zi + xi * stride] = shape(x, z, tile.heights[zi + xi * stride]! + riseAt(x, z), sureHit(zi + xi * stride));
    }
  }
  // The drawn height of a neighbour: this tile's own where it has it, else asked of the land.
  const beside = (xi: number, zi: number, own: number): number =>
    xi >= 0 && zi >= 0 && xi <= tile.cols && zi <= tile.rows ? drawn[zi + xi * stride]! : heightOf(tile.x0 + xi * tile.cell, tile.z0 + zi * tile.cell, own);
  for (let xi = 0; xi <= tile.cols; xi++) {
    for (let zi = 0; zi <= tile.rows; zi++) {
      const v = zi + xi * stride;
      const x = tile.x0 + xi * tile.cell;
      const z = tile.z0 + zi * tile.cell;
      const y = drawn[v]!;
      const slopeX = (beside(xi + 1, zi, y) - beside(xi - 1, zi, y)) / (2 * tile.cell);
      const slopeZ = (beside(xi, zi + 1, y) - beside(xi, zi - 1, y)) / (2 * tile.cell);
      const length = Math.sqrt(slopeX * slopeX + 1 + slopeZ * slopeZ);
      positions[v * 3] = x;
      positions[v * 3 + 1] = y;
      positions[v * 3 + 2] = z;
      normals[v * 3] = -slopeX / length;
      normals[v * 3 + 1] = 1 / length;
      normals[v * 3 + 2] = -slopeZ / length;
      uvs[v * 2] = x / TEXTURE_METRES_PER_REPEAT;
      uvs[v * 2 + 1] = z / TEXTURE_METRES_PER_REPEAT;
      // Plain sand like the shoulders at the road, the slow brightness swing further out; steep ground (berms, the ridge) turns to rock.
      const d = hits[v]?.d ?? Infinity;
      const shade = 1 + (terrainShade(x, z) - 1) * smoothstep((d - CORRIDOR_BLEND_START) / 30);
      const rock = smoothstep((0.9 - length ** -1) / 0.35);
      const face = stony ? STONE_FACE : look.rock;
      const tone = stony ? stonyShade(x, y, z, frame.nearest(x, z).d) : look.tint?.(x, z, d, sureHit(v));
      for (let c = 0; c < 3; c++) colours[v * 3 + c] = shade * (1 + (face[c]! - 1) * rock) * (tone ? tone[c]! : 1);
    }
  }
  // Skirt ring: up x-ward along z0, then z-ward along the far x edge, back along z1, then down the near x edge; outward is up x travel.
  const edge: number[] = [];
  for (let xi = 0; xi < tile.cols; xi++) edge.push(0 + xi * stride);
  for (let zi = 0; zi < tile.rows; zi++) edge.push(zi + tile.cols * stride);
  for (let xi = tile.cols; xi > 0; xi--) edge.push(tile.rows + xi * stride);
  for (let zi = tile.rows; zi > 0; zi--) edge.push(zi + 0 * stride);
  for (let k = 0; k < ring; k++) {
    const top = edge[k]!;
    const low = surface + k;
    positions.set([positions[top * 3]!, positions[top * 3 + 1]! - (look.skirt ?? SKIRT), positions[top * 3 + 2]!], low * 3);
    normals.set([normals[top * 3]!, normals[top * 3 + 1]!, normals[top * 3 + 2]!], low * 3);
    uvs.set([uvs[top * 2]!, uvs[top * 2 + 1]!], low * 2);
    colours.set([colours[top * 3]!, colours[top * 3 + 1]!, colours[top * 3 + 2]!], low * 3);
  }
  const indices = new Uint16Array(tile.cols * tile.rows * 6 + ring * 6);
  let n = 0;
  for (let xi = 0; xi < tile.cols; xi++) {
    for (let zi = 0; zi < tile.rows; zi++) {
      const a = zi + xi * stride;
      const b = a + stride;
      const c = a + 1;
      const e = b + 1;
      // Counter-clockwise from above.
      indices.set([a, c, b, b, c, e], n);
      n += 6;
    }
  }
  for (let k = 0; k < ring; k++) {
    const next = (k + 1) % ring;
    const p = edge[k]!;
    const q = edge[next]!;
    const lp = surface + k;
    const lq = surface + next;
    indices.set([p, q, lp, q, lq, lp], n);
    n += 6;
  }
  const data: TileGeometry = { positions, normals, uvs, colours, indices, vertices };
  return look.shape ? reshaped(data, surface, tile.cols * tile.rows * 6, look.shape) : data;
}

// The surface as `shape` leaves it, with its normals taken from the new faces and a skirt below its new edge.
function reshaped(data: TileGeometry, surface: number, faces: number, shape: NonNullable<LandLook['shape']>): TileGeometry {
  const shaped = shape(data.positions.subarray(0, surface * 3), data.colours.subarray(0, surface * 3), data.indices.subarray(0, faces));
  const positions = shaped.positions;
  const colours = shaped.colours;
  const { indices, sides } = shaped;
  const count = positions.length / 3;
  const sums = new Float64Array(count * 3);
  for (let f = 0; f < indices.length; f += 3) {
    const a = indices[f]!;
    const b = indices[f + 1]!;
    const c = indices[f + 2]!;
    const ax = positions[a * 3]!;
    const ay = positions[a * 3 + 1]!;
    const az = positions[a * 3 + 2]!;
    const ux = positions[b * 3]! - ax;
    const uy = positions[b * 3 + 1]! - ay;
    const uz = positions[b * 3 + 2]! - az;
    const vx = positions[c * 3]! - ax;
    const vy = positions[c * 3 + 1]! - ay;
    const vz = positions[c * 3 + 2]! - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) {
      const p = indices[f + k]! * 3;
      sums[p] = sums[p]! + nx;
      sums[p + 1] = sums[p + 1]! + ny;
      sums[p + 2] = sums[p + 2]! + nz;
    }
  }
  const normals = Array.from(sums);
  for (let v = 0; v < count; v++) {
    const [x, y, z] = [sums[v * 3]!, sums[v * 3 + 1]!, sums[v * 3 + 2]!];
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    for (let k = 0; k < 3; k++) normals[v * 3 + k] = sums[v * 3 + k]! / length;
  }
  const surfaceEnd = indices.length;
  for (let k = 0; k < surfaceEnd; k++) {
    const p = indices[k]!;
    const q = indices[k % 3 === 2 ? k - 2 : k + 1]!;
    if ((sides[p]! & sides[q]!) === 0) continue;
    const low = positions.length / 3;
    for (const top of [p, q]) {
      positions.push(positions[top * 3]!, positions[top * 3 + 1]! - SKIRT, positions[top * 3 + 2]!);
      normals.push(normals[top * 3]!, normals[top * 3 + 1]!, normals[top * 3 + 2]!);
      colours.push(colours[top * 3]!, colours[top * 3 + 1]!, colours[top * 3 + 2]!);
    }
    indices.push(q, p, low, q, low, low + 1);
  }
  const vertices = positions.length / 3;
  const uvs = new Float32Array(vertices * 2);
  for (let v = 0; v < vertices; v++) {
    uvs[v * 2] = positions[v * 3]! / TEXTURE_METRES_PER_REPEAT;
    uvs[v * 2 + 1] = positions[v * 3 + 2]! / TEXTURE_METRES_PER_REPEAT;
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs, colours: new Float32Array(colours), indices: new Uint32Array(indices), vertices };
}

// The tile with every `step`-th point of its grid.
function thinned(tile: CorridorTile, step: number): CorridorTile {
  const cols = tile.cols / step;
  const rows = tile.rows / step;
  const heights = new Float32Array((cols + 1) * (rows + 1));
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) heights[j + i * (rows + 1)] = tile.heights[(j + i * (tile.rows + 1)) * step]!;
  return { ...tile, cols, rows, cell: tile.cell * step, heights };
}

export interface CorridorTerrain {
  readonly group: THREE.Group;
  readonly loaded: number;
  loadedTiles(): CorridorTile[];
  // Drops the tiles far from the camera and builds up to MAX_BUILDS of those within the radius, nearest first (all of them within `within` when `force`); acts at most every UPDATE_SECONDS unless `force`.
  update(camera: { x: number; z: number }, nowSeconds: number, force?: boolean, within?: number): void;
  dispose(): void;
}

function sandMaterial({ lite = false, flat = false, tint, ground }: SceneOptions): THREE.MeshStandardMaterial {
  if (ground) return ground.apply(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }));
  const map = flat ? null : groundTexture('sand', 'diffuse');
  if (map) map.anisotropy = lite ? 1 : 4;
  return new THREE.MeshStandardMaterial({ color: tinted(map ? 0xffffff : SAND, tint), map, normalMap: map && !lite ? groundTexture('sand', 'normal') : null, roughness: 1, metalness: 0, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 });
}

// The land beside the road, one mesh per tile, built when the camera comes within `radius` and disposed when it leaves; null for a course without a corridor.
export function createCorridorTerrain(course: BuiltCourse, radius: number, options: SceneOptions = {}): CorridorTerrain | null {
  const corridor = corridorOf(course);
  if (!corridor) return null;
  // The mountain's banks are red eroded earth, and its valley side opens.
  const mountain = getCourseDef(course.id)?.theme === 'mountain';
  const material = mountain ? ribbed(sandMaterial(options)) : sandMaterial(options);
  const land = mountain ? mountainLand(course) : null;
  // Grass and undergrowth lie on the land of the valley side.
  const green = (x: number, z: number, d: number, hit?: RouteHit): [number, number, number] | null => {
    if (!land || d < 14) return null;
    // Thick on the valley side; in patches on the other.
    const patch = 0.9 + 0.6 * Math.sin(x * 0.051 + Math.sin(z * 0.037) * 2);
    const k = Math.min(1, (d - 14) / 30) * Math.max(0, Math.min(1, Math.max(Math.min(1, land.side(x, z, hit?.along) * 4) * patch, patch - 0.85)));
    return [1 - 0.56 * k, 1 - 0.08 * k, 1 - 0.38 * k];
  };
  const look: LandLook = land ? { height: land.drawn, rock: RED_ROCK, tint: green, shape: createSculptor(course, options.lite ? 5 : undefined) } : { rock: ROCK };
  const plain: LandLook = { ...look, shape: undefined, skirt: COARSE_SKIRT };
  const group = new THREE.Group();
  const loaded = new Map<CorridorTile, THREE.Mesh>();
  const coarse = new Map<CorridorTile, THREE.Mesh>();
  const build = (tile: CorridorTile, how: LandLook): THREE.Mesh => {
    const data = buildTileGeometry(course, corridor, tile, how);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(data.colours, 3));
    geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = false;
    group.add(mesh);
    return mesh;
  };
  let last = -Infinity;
  const distance = (tile: CorridorTile, x: number, z: number) => {
    const size = tile.cols * tile.cell;
    return Math.hypot(Math.max(tile.x0 - x, 0, x - tile.x0 - size), Math.max(tile.z0 - z, 0, z - tile.z0 - size));
  };
  const drop = (tile: CorridorTile) => {
    const mesh = loaded.get(tile)!;
    group.remove(mesh);
    mesh.geometry.dispose();
    loaded.delete(tile);
  };
  return {
    group,
    get loaded() {
      return loaded.size;
    },
    loadedTiles: () => [...loaded.keys()],
    update(camera, nowSeconds, force = false, within = radius) {
      if (!force && nowSeconds - last < UPDATE_SECONDS) return;
      last = nowSeconds;
      for (const tile of [...loaded.keys()]) if (distance(tile, camera.x, camera.z) > radius + KEEP_MARGIN - 1e-6) drop(tile);
      const wanted = corridor.tiles
        .filter((tile) => !loaded.has(tile))
        .map((tile) => ({ tile, d: distance(tile, camera.x, camera.z) }))
        .filter((entry) => entry.d <= (force ? Math.min(radius, within) : radius))
        .sort((p, q) => p.d - q.d);
      for (const { tile } of wanted.slice(0, force ? wanted.length : MAX_BUILDS)) {
        loaded.set(tile, build(tile, look));
      }
      if (!land) return;
      if (coarse.size < corridor.tiles.length) {
        const missing = corridor.tiles
          .filter((tile) => !coarse.has(tile))
          .map((tile) => ({ tile, d: distance(tile, camera.x, camera.z) }))
          .sort((p, q) => p.d - q.d);
        const now = force ? missing.filter((entry) => entry.d <= COARSE_FIRST && !loaded.has(entry.tile)) : missing.slice(0, COARSE_BUILDS);
        for (const { tile } of now) coarse.set(tile, build(thinned(tile, COARSE), plain));
      }
      for (const [tile, mesh] of coarse) mesh.visible = !loaded.has(tile);
    },
    dispose() {
      for (const tile of [...loaded.keys()]) drop(tile);
      for (const mesh of coarse.values()) {
        group.remove(mesh);
        mesh.geometry.dispose();
      }
      coarse.clear();
      material.dispose();
    },
  };
}
