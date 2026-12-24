import { VILLA_FLOOR, VILLA_HOUSE_RECT, VILLA_WALL_HEIGHT, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeStatic } from './mergeStatic';
import { fitted, hasModel, instantiate } from './models';
import { createRainFall } from './rainFall';
import { Kit, painted, seeded } from './villaKit';
import { VILLA_POOL, VILLA_WATER_Y } from './villaLayout';

// Wednesday's rain at the villa: it falls outside, runs down the big windows and rings the pool, and is trodden in at the door. The interface owns the sound.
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
  update(now: number, raining: boolean, night?: boolean, feet?: Vec3 | null): void;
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

// The living room's open door to the garden.
const DOOR = { x: -7.5, z: -2 };

// One wet sole, toe up.
const sole = () =>
  painted(64, 73, (c, s) => {
    c.clearRect(0, 0, s, s);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(s / 2, s * 0.32, s * 0.2, s * 0.28, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(s / 2, s * 0.78, s * 0.15, s * 0.17, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = 'destination-out';
    for (let y = 0.12; y < 0.95; y += 0.09) c.fillRect(0, s * y, s, s * 0.025);
  }, false);

// Where the friends came in from the garden: two trails from the open door into the room, fading as the soles dry.
function footprints(): THREE.Mesh | null {
  const map = sole();
  const trails: readonly (readonly [number, number, number, number, number])[] = [
    [-7.1, -2.25, -7.9, -5.6, 11], [-8.1, -2.3, -9.7, -4.4, 8],
  ];
  const parts: THREE.BufferGeometry[] = [];
  const colours: number[] = [];
  for (const [x0, z0, x1, z1, steps] of trails) {
    const yaw = Math.atan2(-(x1 - x0), -(z1 - z0));
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const side = i % 2 ? 0.11 : -0.11;
      const geometry = new THREE.PlaneGeometry(0.17, 0.34).rotateX(-Math.PI / 2).rotateY(yaw);
      geometry.translate(x0 + (x1 - x0) * t + Math.cos(yaw) * side, VILLA_FLOOR.house + 0.012, z0 + (z1 - z0) * t - Math.sin(yaw) * side);
      parts.push(geometry);
      for (let k = 0; k < 4; k++) colours.push(1, 1, 1, 1 - t * 0.7);
    }
  }
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  const material = new THREE.MeshStandardMaterial({ color: 0x221d16, map, transparent: true, opacity: map ? 0.8 : 0, roughness: 0.04, metalness: 0.3, vertexColors: true, depthWrite: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'footprints';
  return mesh;
}

// The umbrellas left by the door: two furled in a brass pot and one open on the floor to dry.
function umbrellas(lite: boolean): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  group.name = 'door-umbrellas';
  const brass = new THREE.MeshStandardMaterial({ color: 0xc99a48, roughness: 0.3, metalness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: 0xa8332c, roughness: 0.35 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x24324e, roughness: 0.35 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3c2414, roughness: 0.5 });
  for (const [name, material] of Object.entries({ brass, red, navy, wood })) material.name = `wet-${name}`;
  const kit = new Kit(lite);
  const sides = lite ? 8 : 14;
  kit.with(-5.55, VILLA_FLOOR.house, -2.45, 0, () => {
    kit.cyl(brass, 0.17, 0.13, 0.5, 0, 0, 0, sides);
    for (const [cloth, x, z] of [[red, -0.06, 0.02], [navy, 0.07, -0.03]] as const) {
      kit.rod(wood, 0.012, [x * 0.4, 0.04, z], [x * 2.6, 1.02, z * 2], 5);
      kit.add(cloth, new THREE.CylinderGeometry(0.055, 0.018, 0.6, lite ? 6 : 8).rotateZ(-x * 1.5), x * 1.6, 0.55, z * 1.3);
      kit.add(wood, new THREE.TorusGeometry(0.045, 0.013, 5, 10, Math.PI), x * 2.6 + 0.045, 1.02, z * 2);
    }
  });
  const furled = new THREE.Group();
  kit.flush(furled);
  group.add(furled);
  const tints: THREE.Material[] = [];
  const open = hasModel('wed.umbrella') ? instantiate('wed.umbrella') : null;
  if (open) {
    const root = fitted(open, {}, 0);
    root.traverse((object) => {
      object.castShadow = false;
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const own = (mesh.material as THREE.MeshStandardMaterial).clone();
      own.userData = {};
      own.color.set(0x2f8f86);
      tints.push(own);
      mesh.material = own;
    });
    // On its side, resting on its rim and the tip of its handle.
    const tipped = new THREE.Group();
    tipped.add(root);
    tipped.rotation.z = 1.95;
    tipped.position.set(-9.45, VILLA_FLOOR.house, -3.15);
    tipped.updateMatrixWorld(true);
    tipped.position.y += VILLA_FLOOR.house - new THREE.Box3().setFromObject(tipped).min.y;
    group.add(tipped);
  }
  // Plain colours go into the vertices, so that the pot and the umbrellas are drawn together.
  const merged = mergeStatic(group, [...group.children]);
  return {
    group,
    dispose() {
      for (const mesh of merged) mesh.geometry.dispose();
      for (const material of [brass, red, navy, wood, ...tints]) material.dispose();
    },
  };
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
  const fall = createRainFall({ lite, sky: true, ground: () => 0, dry: { ...VILLA_HOUSE_RECT, top: VILLA_WALL_HEIGHT + 0.4 } });
  group.add(fall.group);
  const prints = footprints();
  if (prints) group.add(prints);
  const stand = umbrellas(lite);
  group.add(stand.group);
  // The splashes gather where whoever is looking looks, which only the drawing knows.
  let clock = 0;
  (fall.group.getObjectByName('rain-drops') as THREE.Mesh).onBeforeRender = (_renderer, _scene, camera) => fall.update(camera, clock);
  return {
    group,
    update(now, raining, night = false, feet = null) {
      group.visible = raining;
      if (!raining) return;
      // What was trodden in and left by the door is in sight only from near it.
      const near = feet !== null && Math.hypot(feet.x - DOOR.x, feet.z - DOOR.z) < (lite ? 9 : 14);
      stand.group.visible = near && (!lite || rainGain(feet) < 1);
      if (prints) prints.visible = near && rainGain(feet) < 1;
      // Indoors the rings on the ground are a few pixels beyond the glass: not worth a draw.
      const splashes = fall.group.getObjectByName('rain-splashes');
      if (splashes) splashes.visible = rainGain(feet) === 1;
      clock = now;
      // From outdoors a phone leaves out the still beads: too fine to see there, and a draw.
      const beadsSheet = group.getObjectByName('drops-standing');
      if (beadsSheet) beadsSheet.visible = !lite || rainGain(feet) < 1;
      // The night has its own sky.
      const sky = fall.group.getObjectByName('rain-sky');
      if (sky) sky.visible = !night;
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
      fall.dispose();
      stand.dispose();
      for (const mesh of group.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh)) {
        const material = mesh.material as THREE.MeshBasicMaterial;
        material.map?.dispose();
        material.dispose();
        mesh.geometry.dispose();
      }
    },
  };
}
