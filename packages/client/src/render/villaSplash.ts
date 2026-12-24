import type { Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { VILLA_WATER_Y } from './villaLayout';

// A cannonball's water: a crown of drops thrown up and two rings spreading on the surface.
export interface VillaSplash {
  group: THREE.Group;
  splash(pos: Vec3, now: number): void;
  update(now: number): void;
  dispose(): void;
}

const DROPS = 220;
const SECONDS = 1.6;
const GRAVITY = 9.8;

export function createVillaSplash(lite: boolean): VillaSplash {
  const group = new THREE.Group();
  const count = lite ? DROPS / 2 : DROPS;
  const velocity = new Float32Array(count * 3);
  const positions = new Float32Array(count * 3);
  const drops = new THREE.BufferGeometry();
  drops.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const water = new THREE.PointsMaterial({ color: 0xd9f4ff, size: 0.09, transparent: true, depthWrite: false });
  const points = new THREE.Points(drops, water);
  points.frustumCulled = false;
  const ringShape = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  const rings = [0, 1].map(() => new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })));
  group.add(points, ...rings);
  group.visible = false;
  let start = -Infinity;
  let last = 0;

  return {
    group,
    splash(pos, now) {
      start = last = now;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const out = 0.4 + Math.random() * 1.6;
        positions.set([pos.x + Math.cos(a) * 0.3, VILLA_WATER_Y, pos.z + Math.sin(a) * 0.3], i * 3);
        velocity.set([Math.cos(a) * out, 1.5 + Math.random() * 3.8, Math.sin(a) * out], i * 3);
      }
      for (const ring of rings) ring.position.set(pos.x, VILLA_WATER_Y + 0.02, pos.z);
      group.visible = true;
    },
    update(now) {
      if (!group.visible) return;
      const age = now - start;
      const dt = Math.min(0.05, now - last);
      last = now;
      if (age > SECONDS) {
        group.visible = false;
        return;
      }
      for (let i = 0; i < count; i++) {
        velocity[i * 3 + 1]! -= GRAVITY * dt;
        for (let k = 0; k < 3; k++) positions[i * 3 + k]! += velocity[i * 3 + k]! * dt;
        if (positions[i * 3 + 1]! < VILLA_WATER_Y) {
          positions[i * 3 + 1] = VILLA_WATER_Y;
          velocity.fill(0, i * 3, i * 3 + 3);
        }
      }
      drops.attributes.position!.needsUpdate = true;
      water.opacity = 1 - age / SECONDS;
      rings.forEach((ring, i) => {
        const t = Math.max(0, age - i * 0.25);
        ring.scale.setScalar(0.2 + t * 1.8);
        (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.7 - t * 0.55);
      });
    },
    dispose() {
      drops.dispose();
      water.dispose();
      ringShape.dispose();
      for (const ring of rings) (ring.material as THREE.Material).dispose();
    },
  };
}
