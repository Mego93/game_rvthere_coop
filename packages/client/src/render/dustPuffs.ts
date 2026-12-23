// Pale dust thrown up behind the rear wheels on the dry track: one point cloud.
import * as THREE from 'three';

export const DUST_FROM_SPEED = 4;
const COUNT = 90;
const LIFE = 1.3;
// Puffs a second at full speed.
const RATE = 60;

export interface Dust {
  readonly points: THREE.Points;
  // `wheels` are the rear wheels' feet in the world, `speed` in m/s.
  update(dt: number, wheels: readonly { x: number; y: number; z: number }[], speed: number): void;
  dispose(): void;
}

function puff(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - d) ** 1.4)], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

export function createDust(): Dust {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3);
  const colours = new THREE.BufferAttribute(new Float32Array(COUNT * 4), 4);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colours);
  const texture = puff();
  const material = new THREE.PointsMaterial({ map: texture, size: 2.2, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.name = 'dust';
  points.frustumCulled = false;
  points.visible = false;
  const tone = new THREE.Color(0xc9ad86);
  const age = new Float32Array(COUNT).fill(LIFE + 1);
  const drift = new Float32Array(COUNT * 3);
  let next = 0;
  let owed = 0;
  let turn = 0;

  return {
    points,
    update(dt, wheels, speed) {
      if (speed >= DUST_FROM_SPEED && wheels.length > 0) owed += dt * RATE * Math.min(1, speed / 18);
      else owed = 0;
      for (; owed >= 1; owed--) {
        const wheel = wheels[turn++ % wheels.length]!;
        const i = next++ % COUNT;
        const jitter = (k: number) => ((Math.sin((i + 1) * k + turn * 1.7) * 43758.5453) % 1) * 0.5;
        positions.setXYZ(i, wheel.x + jitter(12.9), wheel.y + 0.15, wheel.z + jitter(78.2));
        drift.set([jitter(3.1), 0.5 + Math.abs(jitter(7.7)), jitter(5.3)], i * 3);
        age[i] = 0;
      }
      let alive = false;
      for (let i = 0; i < COUNT; i++) {
        age[i] = Math.min(LIFE + 1, age[i]! + dt);
        const t = age[i]! / LIFE;
        const alpha = t < 1 ? 0.55 * (1 - t) * Math.min(1, t * 8) : 0;
        alive ||= t < 1;
        positions.setXYZ(i, positions.getX(i) + drift[i * 3]! * dt, positions.getY(i) + drift[i * 3 + 1]! * dt, positions.getZ(i) + drift[i * 3 + 2]! * dt);
        colours.setXYZW(i, tone.r, tone.g, tone.b, alpha);
      }
      points.visible = alive;
      positions.needsUpdate = true;
      colours.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
