// Loose limestone stones lying on and beside the stony desert's track: drawn only, one instanced mesh of those near the camera.
import { corridorHeightAt, corridorOf, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { landHeight, routeDistance, surfaceYAt } from './terrain';

// m from the road's centre line.
export const STONE_REACH = 22;
const CHUNK = 16;
// m the camera moves before the shown stones are chosen again.
const STEP = 6;
const COLOURS = [0xd3bf9f, 0xbfa584, 0xab8e70, 0xdccbae, 0x977a5e];

export interface Stone {
  x: number;
  y: number;
  z: number;
  size: number;
  flat: number;
  yaw: number;
  colour: number;
}

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The stones of one CHUNK x CHUNK m square, `density` per square metre at the road, thinning away from it.
export function stonesOfChunk(course: BuiltCourse, ix: number, iz: number, density: number): Stone[] {
  const reach = STONE_REACH + CHUNK;
  if (routeDistance(course, (ix + 0.5) * CHUNK, (iz + 0.5) * CHUNK).distance > reach) return [];
  const next = random(Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iz, 0x165667b1) ^ 0x5f0e);
  const corridor = corridorOf(course);
  const stones: Stone[] = [];
  for (let i = Math.round(CHUNK * CHUNK * density); i > 0; i--) {
    const x = (ix + next()) * CHUNK;
    const z = (iz + next()) * CHUNK;
    const size = 0.035 + next() ** 3 * 0.13;
    const flat = 0.45 + next() * 0.4;
    const yaw = next() * Math.PI * 2;
    const colour = Math.floor(next() * COLOURS.length);
    const thin = next();
    const { distance } = routeDistance(course, x, z);
    if (distance >= STONE_REACH || thin < (distance - 7) / (STONE_REACH - 7)) continue;
    const y = surfaceYAt(course, x, z) ?? (corridor ? (corridorHeightAt(corridor, x, z) ?? landHeight(course, x, z)) : landHeight(course, x, z));
    stones.push({ x, y, z, size, flat, yaw, colour });
  }
  return stones;
}

export interface StoneScatter {
  readonly mesh: THREE.InstancedMesh;
  update(camera: { x: number; z: number }): void;
  dispose(): void;
}

export function createStoneScatter(course: BuiltCourse, { radius, density }: { radius: number; density: number }): StoneScatter {
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, flatShading: true });
  const capacity = Math.ceil((2 * radius + 2 * CHUNK) * Math.min(2 * radius + 2 * CHUNK, 2 * STONE_REACH + 2 * CHUNK) * density);
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = 'loose-stones';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  const palette = COLOURS.map((colour) => new THREE.Color(colour));
  const chunks = new Map<string, Stone[]>();
  const place = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const size = new THREE.Vector3();
  let last: { x: number; z: number } | null = null;

  return {
    mesh,
    update(camera) {
      if (last && Math.hypot(camera.x - last.x, camera.z - last.z) < STEP) return;
      // The first choice builds everything in reach; later ones at most a few new squares, so no frame stalls.
      let budget = last ? 4 : Infinity;
      let waiting = false;
      let count = 0;
      for (let ix = Math.floor((camera.x - radius) / CHUNK); ix <= Math.floor((camera.x + radius) / CHUNK); ix++) {
        for (let iz = Math.floor((camera.z - radius) / CHUNK); iz <= Math.floor((camera.z + radius) / CHUNK); iz++) {
          const key = `${ix},${iz}`;
          let stones = chunks.get(key);
          if (!stones) {
            if (budget <= 0) {
              waiting = true;
              continue;
            }
            budget--;
            stones = stonesOfChunk(course, ix, iz, density);
            chunks.set(key, stones);
          }
          for (const stone of stones) {
            const away = Math.hypot(stone.x - camera.x, stone.z - camera.z);
            if (away > radius || count >= capacity) continue;
            // The farthest shrink away, so none pops in.
            const scale = stone.size * Math.min(1, (radius - away) / (radius * 0.25) + 0.15);
            turn.setFromAxisAngle(up, stone.yaw);
            place.compose(at.set(stone.x, stone.y + scale * stone.flat * 0.45, stone.z), turn, size.set(scale, scale * stone.flat, scale * 0.8));
            mesh.setMatrixAt(count, place);
            mesh.setColorAt(count, palette[stone.colour]!);
            count++;
          }
        }
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      if (!waiting) last = { x: camera.x, z: camera.z };
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
