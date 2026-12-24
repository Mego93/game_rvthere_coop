import { JAM_DOOR, JAM_PAVEMENTS, jamFloor } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from './villaKit';

// The townsfolk further off: hooded djellabas under umbrellas, going along the pavements. Near to, the quarter's strollers stand in.

export const CROWD = { full: 44, lite: 20 } as const;
const SEEN = { full: 110, lite: 70 } as const;
const NEAREST = 16;
// The riad's door is left clear: it is what the end looks at.
const DOOR_CLEAR = 14;
const ROBES = [0x6b5a48, 0x3f4a63, 0x7a3b36, 0x4f5e4a, 0x8a8078, 0x35353d, 0x9a7b52];
const SHELTERS = [0xc23b30, 0x26314d, 0x2f6b4a, 0xe0b93c, 0x222226, 0x7a3f86, 0x3f7fae, 0xd9d4c8];

export interface JamCrowd {
  group: THREE.Group;
  update(camera: THREE.Camera, now: number): void;
  dispose(): void;
}

// A part painted one shade, which its figure's colour then tints.
function shade(geometry: THREE.BufferGeometry, level: number): THREE.BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.deleteAttribute('uv');
  plain.setAttribute('color', new THREE.BufferAttribute(new Float32Array(plain.getAttribute('position').count * 3).fill(level), 3));
  return plain;
}

function walker(sides: number): THREE.BufferGeometry {
  const robe = [[0.001, 0.12], [0.25, 0.13], [0.21, 0.5], [0.17, 0.95], [0.2, 1.2], [0.23, 1.38], [0.1, 1.48], [0.001, 1.49]].map(([r, y]) => new THREE.Vector2(r, y));
  const parts = [shade(new THREE.LatheGeometry(robe, sides), 1)];
  // The hood round the head and its point down the back, the face in its opening.
  parts.push(shade(new THREE.SphereGeometry(0.125, sides, 6).translate(0, 1.61, 0.015), 0.9));
  parts.push(shade(new THREE.ConeGeometry(0.095, 0.32, sides).rotateX(2.5).translate(0, 1.55, 0.14), 0.82));
  parts.push(shade(new THREE.SphereGeometry(0.085, 7, 5).translate(0, 1.6, -0.075), 1.5));
  for (const x of [-0.08, 0.08]) {
    parts.push(shade(new THREE.CylinderGeometry(0.05, 0.045, 0.16, 6).translate(x, 0.08, 0), 0.3));
    parts.push(shade(new THREE.BoxGeometry(0.1, 0.06, 0.2).translate(x, 0.03, -0.04), 0.2));
  }
  // The stitched opening down the front, and the arm that hangs free with its hand.
  parts.push(shade(new THREE.BoxGeometry(0.035, 0.6, 0.02).translate(0, 1.08, -0.205), 1.45));
  parts.push(shade(new THREE.CylinderGeometry(0.05, 0.07, 0.6, 6).rotateZ(-0.14).translate(-0.24, 1.08, 0), 0.92));
  parts.push(shade(new THREE.SphereGeometry(0.042, 6, 4).translate(-0.285, 0.76, 0), 1.5));
  // The arm that holds the umbrella.
  parts.push(shade(new THREE.CylinderGeometry(0.04, 0.055, 0.42, 6).rotateX(-1.0).translate(0.18, 1.22, -0.13), 1));
  parts.push(shade(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 5).translate(0.14, 1.66, -0.24), 0.2));
  return mergeGeometries(parts);
}

// A shallow dome of eight gores, its hem scalloped.
function canopy(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(0.62, 16, 3, 0, Math.PI * 2, 0, Math.PI * 0.34).translate(0, -0.3, 0);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const a = Math.atan2(at.getZ(i), at.getX(i));
    const out = Math.hypot(at.getX(i), at.getZ(i)) / 0.55;
    at.setY(i, at.getY(i) - out * out * 0.05 * (0.5 - 0.5 * Math.cos(a * 8)));
  }
  geometry.computeVertexNormals();
  return geometry.translate(0.14, 2.0, -0.24);
}

export function createJamCrowd(opts: { lite: boolean }): JamCrowd {
  const profile = opts.lite ? 'lite' : 'full';
  const group = new THREE.Group();
  group.name = 'jam-crowd';
  const count = CROWD[profile];
  const body = walker(opts.lite ? 8 : 12);
  const top = canopy();
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true });
  const gloss = new THREE.MeshStandardMaterial({ roughness: 0.35, side: THREE.DoubleSide });
  const bodies = new THREE.InstancedMesh(body, cloth, count);
  const canopies = new THREE.InstancedMesh(top, gloss, count);
  bodies.name = 'crowd-bodies';
  canopies.name = 'crowd-umbrellas';
  bodies.frustumCulled = canopies.frustumCulled = false;
  group.add(bodies, canopies);

  // Each stretch of pavement long enough to walk, with its long axis.
  const ways = JAM_PAVEMENTS.map((r) => {
    const alongX = r.x1 - r.x0 > r.z1 - r.z0;
    return { alongX, from: alongX ? r.x0 : r.z0, long: alongX ? r.x1 - r.x0 : r.z1 - r.z0, across: alongX ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2, width: alongX ? r.z1 - r.z0 : r.x1 - r.x0 };
  }).filter((w) => w.long > 8);
  const random = seeded(515);
  // One every so many metres along every way; the nearest to the camera are drawn.
  const walkers = ways.flatMap((way) =>
    Array.from({ length: Math.ceil(way.long / 7) }, () => ({
      way,
      start: random() * way.long,
      speed: (0.6 + random() * 0.6) * (random() < 0.5 ? -1 : 1),
      aside: (random() - 0.5) * Math.max(0, way.width - 1.4),
      robe: ROBES[Math.floor(random() * ROBES.length)]!,
      shelter: SHELTERS[Math.floor(random() * SHELTERS.length)]!,
      height: 0.93 + random() * 0.14,
    })),
  );

  const place = (w: (typeof walkers)[number], now: number) => {
    const s = w.way.from + ((((w.start + w.speed * now) % w.way.long) + w.way.long) % w.way.long);
    return w.way.alongX ? { x: s, z: w.way.across + w.aside } : { x: w.way.across + w.aside, z: s };
  };
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();

  return {
    group,
    update(camera, now) {
      const eye = camera.position;
      const near = walkers
        .map((w) => ({ w, ...place(w, now) }))
        .map((p) => ({ ...p, away: Math.hypot(p.x - eye.x, p.z - eye.z) }))
        .filter((p) => p.away > NEAREST && p.away < SEEN[profile] && Math.hypot(p.x - JAM_DOOR.x, p.z - JAM_DOOR.z) > DOOR_CLEAR)
        .sort((a, b) => a.away - b.away)
        .slice(0, count);
      near.forEach(({ w, x, z }, i) => {
        // Facing -Z, turned to the way it goes; the bob of its step.
        const yaw = w.way.alongX ? (w.speed > 0 ? -Math.PI / 2 : Math.PI / 2) : w.speed > 0 ? Math.PI : 0;
        at.set(x, jamFloor(x, z) + Math.abs(Math.sin(now * 5 + w.start)) * 0.035, z);
        matrix.compose(at, quaternion.setFromAxisAngle(up, yaw), scale.setScalar(w.height));
        bodies.setMatrixAt(i, matrix);
        bodies.setColorAt(i, tint.set(w.robe));
        canopies.setMatrixAt(i, matrix);
        canopies.setColorAt(i, tint.set(w.shelter));
      });
      bodies.count = canopies.count = near.length;
      for (const mesh of [bodies, canopies]) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const thing of [body, top, cloth, gloss]) thing.dispose();
      bodies.dispose();
      canopies.dispose();
      group.removeFromParent();
    },
  };
}
