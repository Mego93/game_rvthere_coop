import { VILLA_HOUSE_RECT, VILLA_WALL_HEIGHT, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { painted, seeded } from './villaKit';
import { VILLA_POOL, VILLA_WATER_Y } from './villaLayout';

// Wednesday's rain at the villa: drops on the big windows and rings on the pool. The interface owns the sound.
export const RAIN_INDOOR = 0.35;

// The share of the rain's volume heard where the walker stands.
export function rainGain(feet: Vec3 | null): number {
  const H = VILLA_HOUSE_RECT;
  const inside = feet !== null && feet.x > H.x0 && feet.x < H.x1 && feet.z > H.z0 && feet.z < H.z1 && feet.y < VILLA_WALL_HEIGHT;
  return inside ? RAIN_INDOOR : 1;
}

// Metres of glass one picture of drops covers.
const TILE = 1.1;
// Falls of the running drops, pictures a second.
const RUN = 0.16;

export interface VillaRain {
  group: THREE.Group;
  update(now: number, raining: boolean): void;
  dispose(): void;
}

// The upright faces of the panes, lifted a little off the glass, their pictures laid by world position.
function onGlass(panes: readonly THREE.Mesh[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const [a, b, c, n, e] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const pane of panes) {
    pane.updateMatrixWorld(true);
    const at = pane.geometry.getAttribute('position');
    const index = pane.geometry.index;
    const count = index?.count ?? at.count;
    for (let i = 0; i + 2 < count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(pane.matrixWorld));
      n.subVectors(b, a).cross(e.subVectors(c, a));
      const area = n.length() / 2;
      n.normalize();
      if (Math.abs(n.y) > 0.3 || area < 0.05) continue;
      for (const v of [a, b, c]) {
        positions.push(v.x + n.x * 0.006, v.y, v.z + n.z * 0.006);
        uvs.push((v.x + v.z) / TILE, v.y / TILE);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

// Round beads standing on the glass.
const beads = () =>
  painted(256, 71, (c, s, r) => {
    c.clearRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      const x = 6 + r() * (s - 12);
      const y = 6 + r() * (s - 12);
      const size = 0.8 + r() * r() * 3.6;
      c.fillStyle = 'rgba(30, 44, 58, 0.34)';
      c.beginPath();
      c.ellipse(x, y, size, size * 1.2, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(235, 244, 255, 0.85)';
      c.beginPath();
      c.arc(x - size * 0.25, y + size * 0.45, size * 0.42, 0, Math.PI * 2);
      c.fill();
    }
  });

// The trails of the drops that run, each with its head at the bottom.
const trails = () =>
  painted(256, 72, (c, s, r) => {
    c.clearRect(0, 0, s, s);
    for (let i = 0; i < 16; i++) {
      let x = 8 + ((i + r() * 0.6) * (s - 16)) / 16;
      const top = r() * s * 0.45;
      const length = s * (0.2 + r() * 0.35);
      for (let y = 0; y < length; y += 3) {
        x += (r() - 0.5) * 1.6;
        c.fillStyle = `rgba(228, 240, 252, ${0.05 + 0.4 * (y / length) ** 2})`;
        c.fillRect(x, top + y, 1 + (y / length) * 1.6, 3.4);
      }
      c.fillStyle = 'rgba(240, 248, 255, 0.9)';
      c.beginPath();
      c.ellipse(x + 1, top + length, 2.6, 3.8, 0, 0, Math.PI * 2);
      c.fill();
    }
  });

export function createVillaRain(panes: readonly THREE.Mesh[], lite: boolean): VillaRain {
  const group = new THREE.Group();
  group.name = 'villa-rain';
  group.visible = false;
  const glass = onGlass(panes);
  const sheet = (name: string, map: THREE.Texture | null) => {
    const material = new THREE.MeshBasicMaterial({ map, color: 0xffffff, transparent: true, opacity: map ? 0.85 : 0, depthWrite: false });
    const mesh = new THREE.Mesh(glass, material);
    mesh.name = name;
    mesh.renderOrder = 3;
    group.add(mesh);
    return material;
  };
  sheet('drops-standing', beads());
  const running = sheet('drops-running', trails());

  const rings = lite ? 24 : 56;
  const ring = new THREE.RingGeometry(0.85, 1, lite ? 14 : 24).rotateX(-Math.PI / 2);
  const pool = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: 0xbfe6f0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), rings);
  pool.name = 'pool-rings';
  pool.renderOrder = 3;
  pool.frustumCulled = false;
  group.add(pool);
  const random = seeded(91);
  const phases = Array.from({ length: rings }, () => ({ at: random(), rate: 0.7 + random() * 0.6 }));
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  // A ring lands in a new place at each of its turns, worked out from the turn's number.
  const place = (i: number, turn: number) => seeded(i * 977 + turn * 131 + 5);
  return {
    group,
    update(now, raining) {
      group.visible = raining;
      if (!raining) return;
      // The picture's foot is at v = 0, so a rising offset runs the drops down.
      running.map?.offset.set(0, (now * RUN) % 1);
      phases.forEach(({ at, rate }, i) => {
        const t = now * rate + at;
        const turn = Math.floor(t);
        const life = t - turn;
        const where = place(i, turn);
        const size = 0.04 + life * 0.3;
        matrix.makeScale(size, 1, size).setPosition(
          VILLA_POOL.x0 + 0.35 + where() * (VILLA_POOL.x1 - VILLA_POOL.x0 - 0.7),
          VILLA_WATER_Y + 0.045,
          VILLA_POOL.z0 + 0.35 + where() * (VILLA_POOL.z1 - VILLA_POOL.z0 - 0.7),
        );
        pool.setMatrixAt(i, matrix);
        pool.setColorAt(i, colour.setScalar(0.75 * (1 - life)));
      });
      pool.instanceMatrix.needsUpdate = true;
      if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
    },
    dispose() {
      glass.dispose();
      ring.dispose();
      pool.dispose();
      for (const child of group.children) {
        const material = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        material.map?.dispose();
        material.dispose();
      }
    },
  };
}
