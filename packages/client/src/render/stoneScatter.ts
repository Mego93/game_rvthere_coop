// Loose limestone stones lying on and beside the stony desert's track: drawn only, one instanced mesh of those near the camera.
import { corridorHeightAt, corridorOf, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { landHeight, routeDistance, surfaceYAt } from './terrain';

// m from the road's centre line.
export const STONE_REACH = 22;
const CHUNK = 16;
// m the camera moves before the shown stones are chosen again.
const STEP = 6;
const COLOURS = [0xbba689, 0xa58d6e, 0x917a64, 0xc7b396, 0x856b55];
// Lumps of redder earth where rain has broken the ground up, after the stones in the list.
const CLODS = [0x8a5a3c, 0x9b6a46, 0x77503a];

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
    const size = 0.03 + next() ** 3 * 0.11;
    const flat = 0.45 + next() * 0.35;
    const yaw = next() * Math.PI * 2;
    const colour = Math.floor(next() * COLOURS.length);
    const thin = next();
    const { distance } = routeDistance(course, x, z);
    if (distance >= STONE_REACH || thin < (distance - 7) / (STONE_REACH - 7)) continue;
    const y = surfaceYAt(course, x, z) ?? (corridor ? (corridorHeightAt(corridor, x, z) ?? landHeight(course, x, z)) : landHeight(course, x, z));
    stones.push({ x, y, z, size, flat, yaw, colour });
  }
  // Clods gather in heaps, off the worn middle of the track.
  for (let heap = Math.floor(next() * 3); heap > 0; heap--) {
    const cx = (ix + next()) * CHUNK;
    const cz = (iz + next()) * CHUNK;
    for (let i = Math.round(density * 28); i > 0; i--) {
      const x = cx + (next() - next()) * 2.6;
      const z = cz + (next() - next()) * 2.6;
      const size = 0.09 + next() ** 2 * 0.2;
      const clod = { size, flat: 0.35 + next() * 0.25, yaw: next() * Math.PI * 2, colour: COLOURS.length + Math.floor(next() * CLODS.length) };
      const { distance } = routeDistance(course, x, z);
      if (distance < 10 || distance >= STONE_REACH) continue;
      const y = surfaceYAt(course, x, z) ?? (corridor ? (corridorHeightAt(corridor, x, z) ?? landHeight(course, x, z)) : landHeight(course, x, z));
      stones.push({ x, y, z, ...clod });
    }
  }
  return stones;
}

export interface StoneScatter {
  readonly mesh: THREE.InstancedMesh;
  update(camera: { x: number; z: number }): void;
  dispose(): void;
}

export function createStoneScatter(course: BuiltCourse, { radius, density }: { radius: number; density: number }): StoneScatter {
  // The corners are pulled unevenly so it reads as a broken stone.
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const corners = geometry.getAttribute('position');
  for (let i = 0; i < corners.count; i++) {
    const x = corners.getX(i);
    const y = corners.getY(i);
    const z = corners.getZ(i);
    const pull = 1 + 0.22 * Math.sin(x * 3.1 + y * 5.3 + z * 7.7);
    corners.setXYZ(i, x * pull + y * 0.15, y * pull, z * pull + x * 0.2);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, flatShading: true });
  const capacity = Math.ceil((2 * radius + 2 * CHUNK) * Math.min(2 * radius + 2 * CHUNK, 2 * STONE_REACH + 2 * CHUNK) * density * 1.3);
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = 'loose-stones';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  const palette = [...COLOURS, ...CLODS].map((colour) => new THREE.Color(colour));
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
