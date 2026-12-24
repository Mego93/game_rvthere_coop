import { JAM_BARRIERS, JAM_DIVIDER, JAM_PAVEMENTS, JAM_SITES, JAM_STREET_SOLIDS, PROP_KINDS, QUARTER_KERB, QUARTER_SOLIDS, jamFloor, quarterInside, type AttendantSignal, type BuiltCourse, type TrafficSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { createBollards } from './jamBollards';
import { createJamCrowd } from './jamCrowd';
import { createJamPeople } from './jamPeople';
import { mergeStatic } from './mergeStatic';
import { fitted, hasModel, instantiate, shadowed, type FitSize } from './models';
import { fitToHalf } from './propMesh';
import type { PlayerCar } from './quarterPeople';
import { quarterRainTime } from './quarterMaterials';
import { createQuarterScene } from './quarterScene';
import { createRainFall } from './rainFall';
import { createRiadFront } from './riadFront';
import { Kit, painted, seeded } from './villaKit';

// Wednesday's way to the riad: the quarter by day in the rain with its closed sides, its three blockages and the riad's front. Functions only; the interface decides what has happened.

export const ORANGES = { full: 60, lite: 36 } as const;
const ORANGE = 0.075;
const REFLECTIONS = { full: 48, lite: 20 } as const;
const LAMP_REACH = 70;
const BRAKE = 1;
// At the foot of the new street's east wall, near where one comes into it.
export const JAM_LAMP = { x: 46.9, z: 30 };
const SHOWN = 1.3;
const MERGE_CELL = 30;
const STRIP_REACH = { full: 110, lite: 70 };

// The fixed vehicles beside each blockage's way, as the traffic view draws them; add them to the snapshot's list.
export function withFlankers(traffic: readonly TrafficSnapshot[]): TrafficSnapshot[] {
  return [
    // First, so that a phone's few drivers reach the carriage.
    ...JAM_SITES.flatMap((site, i) => site.flankers.map((f, k) => ({ id: `flank-${i}-${k}`, kind: f.kind, x: f.x, y: jamFloor(f.x, f.z), z: f.z, yaw: f.yaw, speed: 0 }))),
    ...traffic,
  ];
}

// The jam's own look for two of its props: the delivery scooter and the tipped fruit cart. Null for every other prop, which is drawn as usual.
export function jamPropMesh(id: string): THREE.Object3D | null {
  const [key, kind] = id === 'jam-scooter' ? (['wed.delivery-scooter', 'scooter'] as const) : id === 'jam-cart' ? (['wed.fruit-cart', 'cart'] as const) : [null, null];
  const model = key && hasModel(key) ? instantiate(key) : null;
  if (!model || !kind) return null;
  // Drawn a little larger than what it stops, to be read from a car.
  const box = PROP_KINDS[kind].halfExtents;
  const half = { x: box.x * SHOWN, y: box.y * SHOWN, z: box.z * SHOWN };
  const root = fitToHalf(model, half, kind === 'scooter' ? Math.PI : 0);
  root.children[0]!.position.y = -box.y;
  if (kind === 'cart') {
    // Down on one side, about the foot of that wheel.
    const tip = new THREE.Group();
    const inner = root.children[0]!;
    inner.position.x -= half.x;
    tip.add(inner);
    tip.position.set(half.x, 0, 0);
    tip.rotation.z = 0.42;
    tip.position.y = -half.y * (1 - Math.cos(0.42));
    inner.position.y += half.y * (1 - Math.cos(0.42));
    root.add(tip);
  }
  const merged = new THREE.Group();
  merged.add(root);
  mergeStatic(merged, [root]);
  return merged;
}

export interface JamScene {
  group: THREE.Group;
  // `open` is which of the three blockages have been cleared; `traffic` is the snapshot, for the brake lights in the wet.
  update(args: { camera: THREE.Camera; now: number; parked: boolean; signal: AttendantSignal | null; open: readonly boolean[]; traffic?: readonly TrafficSnapshot[] }, car?: PlayerCar | null): void;
  dispose(): void;
}

// A streak of light lying on the wet ground, bright at its near end.
const streak = () =>
  painted(128, 61, (c, s, r) => {
    c.fillStyle = '#000000';
    c.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const along = Math.sin((y / s) * Math.PI);
      const w = s * (0.12 + 0.3 * along) * (0.7 + r() * 0.5);
      const soft = c.createLinearGradient(s / 2 - w, 0, s / 2 + w, 0);
      soft.addColorStop(0, 'rgba(255,255,255,0)');
      soft.addColorStop(0.5, `rgba(255,255,255,${along * (0.35 + r() * 0.5)})`);
      soft.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = soft;
      c.fillRect(s / 2 - w + (r() - 0.5) * 8, y, w * 2, 2);
    }
  }, false);

const peel = () =>
  painted(64, 62, (c, s, r) => {
    c.fillStyle = '#f08a1c';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(180,80,0,0.35)' : 'rgba(255,200,110,0.4)';
      c.fillRect(r() * s, r() * s, 1.5, 1.5);
    }
  });

export function createJamScene(course: BuiltCourse, opts: { lite: boolean; flat: boolean }): JamScene {
  const { lite } = opts;
  const group = new THREE.Group();
  group.name = 'jam';
  const quarter = createQuarterScene(course, { ...opts, jam: true });
  const riad = createRiadFront(opts);
  const people = createJamPeople(course);
  const crowd = createJamCrowd({ lite });
  // Rings stand on the pavement's kerb or on the road below it.
  const landing = (x: number, z: number) => jamFloor(x, z) + (JAM_PAVEMENTS.some((r) => quarterInside(r, x, z)) ? QUARTER_KERB : 0);
  const rain = createRainFall({ lite, sky: true, ground: landing });
  group.add(quarter.group, riad.group, people.group, crowd.group, rain.group);
  const owned: (THREE.Material | THREE.Texture | THREE.BufferGeometry)[] = [];
  const material = (name: string, colour: number, more: THREE.MeshStandardMaterialParameters = {}) => {
    const made = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.5, ...more });
    made.name = name;
    owned.push(made);
    return made;
  };
  const m = {
    red: material('jam-red', 0xb8322a),
    white: material('jam-white', 0xe8e4da),
    concrete: material('jam-concrete', 0x8c8880, { roughness: 0.8 }),
    steel: material('jam-steel', 0x9aa4ac, { roughness: 0.3, metalness: 0.7 }),
    blue: material('jam-blue', 0x1f4a8a),
    ribbon: material('jam-ribbon', 0xd0202c, { roughness: 0.35, side: THREE.DoubleSide }),
    crate: material('jam-crate', 0x8a5c30, { roughness: 0.8 }),
    lamp: material('jam-lamp', 0xffdfa8, { emissive: 0xffb45a, emissiveIntensity: 1.1 }),
  };
  const goods = [material('jam-citrus', 0xf08a1c), material('jam-green', 0x5c8a2c), material('jam-tomato', 0xc22c1c), material('jam-lemon', 0xe8cc30)];
  // One kit for each closed side, so that those out of view are not drawn.
  let kit = new Kit(lite);
  let built = new THREE.Group();
  const flush = () => {
    kit.flush(built);
    kit = new Kit(lite);
  };
  let standing = new THREE.Group();
  group.add(standing);
  const stand = (key: string, x: number, z: number, fit: FitSize, yaw: number, tint?: number) => {
    const model = hasModel(key) ? instantiate(key) : null;
    if (!model) return false;
    if (tint !== undefined) {
      model.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        const own = (mesh.material as THREE.MeshStandardMaterial).clone();
        own.userData = {};
        own.color.multiply(new THREE.Color(tint));
        owned.push(own);
        mesh.material = own;
      });
    }
    const root = fitted(model, fit, yaw);
    root.position.set(x, jamFloor(x, z), z);
    // Under the overcast their shadows are not worth the draws.
    root.traverse((object) => (object.castShadow = false));
    standing.add(root);
    return true;
  };

  // The divider down the boulevard: a sloped kerb of concrete in red and white lengths.
  const profile = new THREE.Shape();
  profile.moveTo(-0.15, 0);
  profile.lineTo(0.15, 0);
  profile.lineTo(0.14, 0.18);
  profile.lineTo(0.075, 0.36);
  profile.lineTo(0.06, JAM_DIVIDER.h);
  profile.lineTo(-0.06, JAM_DIVIDER.h);
  profile.lineTo(-0.075, 0.36);
  profile.lineTo(-0.14, 0.18);
  const cx = (JAM_DIVIDER.x0 + JAM_DIVIDER.x1) / 2;
  for (let z = JAM_DIVIDER.z0, i = 0; z < JAM_DIVIDER.z1 - 0.01; z += 2, i++) {
    const long = Math.min(2, JAM_DIVIDER.z1 - z) - 0.06;
    kit.add(i % 4 === 0 ? m.red : i % 4 === 2 ? m.white : m.concrete, new THREE.ExtrudeGeometry(profile, { depth: long, bevelEnabled: false }), cx, jamFloor(cx, z + 1), z);
  }

  flush();

  // A market stall, its front turned by `facing`, with what it sells under a cloth to the ground along `yaw`.
  const stall = (x: number, z: number, facing: number, yaw: number, i: number) => {
    stand('decor.stall', x, z, {}, facing);
    kit.with(x, jamFloor(x, z), z, yaw, () => {
      kit.box(i % 2 ? m.blue : m.red, 0.8, 0.8, 2.7, 0, 0, 0, 0.05);
      for (let k = 0; k < 4; k++) {
        const at = -0.98 + k * 0.65;
        kit.box(m.crate, 0.62, 0.3, 0.56, 0, 0.8, at, 0.02);
        for (let j = 0; j < 9; j++) kit.ball(goods[(i + k) % goods.length]!, 0.1, -0.18 + (j % 3) * 0.18, 1.14, at - 0.17 + Math.floor(j / 3) * 0.17);
        for (let j = 0; j < 4; j++) kit.ball(goods[(i + k) % goods.length]!, 0.1, -0.09 + (j % 2) * 0.18, 1.27, at - 0.08 + Math.floor(j / 2) * 0.17);
      }
    });
  };

  // What narrows the two streets: stalls looking into the way, and cars left askew.
  const strip = JAM_STREET_SOLIDS.filter((s) => s.key !== 'jam.bollard');
  group.userData.strip = strip.map(({ key, x, z }) => ({ key, x, z }));
  // Merged apart from the rest, so that it can be left out from far off: all its fruit is heavy.
  const narrowed = new THREE.Group();
  narrowed.name = 'jam-strip';
  group.add(narrowed);
  const [sides, fixtures] = [standing, built];
  [standing, built] = [new THREE.Group(), new THREE.Group()];
  narrowed.add(standing);
  strip.forEach((s, i) => {
    if (s.key === 'jam.parked') {
      stand(i % 4 === 1 ? 'quarter.car-sedan' : 'quarter.car-hatch', s.x, s.z, { z: s.d }, s.yaw ?? 0, i % 3 === 0 ? 0x8fa6bc : 0xd9d2c4);
      return;
    }
    // Deeper than long stands along the north-south street, looking east; else along the other, looking north.
    const northSouth = s.w > s.d;
    stall(s.x, s.z, northSouth ? -Math.PI / 2 : Math.PI, northSouth ? 0 : Math.PI / 2, i);
    flush();
  });
  narrowed.add(built);
  owned.push(...mergeStatic(narrowed, [standing, built], MERGE_CELL).map((mesh) => mesh.geometry));
  [standing, built] = [sides, fixtures];
  narrowed.updateMatrixWorld(true);
  const parts: { mesh: THREE.Object3D; at: THREE.Sphere }[] = [];
  narrowed.traverse((mesh) => {
    if ((mesh as THREE.Mesh).isMesh) parts.push({ mesh, at: new THREE.Box3().setFromObject(mesh).getBoundingSphere(new THREE.Sphere()) });
  });
  const bollards = createBollards(JAM_STREET_SOLIDS.filter((s) => s.key === 'jam.bollard'), lite);
  group.add(bollards.group);

  // The closed sides, each by its kind.
  for (const barrier of JAM_BARRIERS) {
    const alongX = barrier.x1 - barrier.x0 > barrier.z1 - barrier.z0;
    const length = alongX ? barrier.x1 - barrier.x0 : barrier.z1 - barrier.z0;
    const at = (s: number): [number, number] => (alongX ? [barrier.x0 + s, (barrier.z0 + barrier.z1) / 2] : [(barrier.x0 + barrier.x1) / 2, barrier.z0 + s]);
    // Turned so that a thing's long side (its z) lies along the barrier.
    const yaw = alongX ? Math.PI / 2 : 0;
    if (barrier.kind === 'police') {
      const n = Math.round(length / 2.1);
      for (let i = 0; i < n; i++) {
        const [x, z] = at(((i + 0.5) * length) / n);
        const half = length / n / 2 - 0.05;
        kit.with(x, jamFloor(x, z), z, yaw, () => {
          for (const y of [0.2, 1.05]) kit.rod(m.steel, 0.03, [0, y, -half], [0, y, half], 7);
          for (const end of [-half, half]) kit.rod(m.steel, 0.03, [0, 0.02, end], [0, 1.08, end], 7);
          for (let k = 1; k < 9; k++) kit.rod(m.steel, 0.012, [0, 0.2, -half + (k * half) / 4.5], [0, 1.05, -half + (k * half) / 4.5], 5);
          for (const end of [-half + 0.15, half - 0.15]) kit.rod(m.steel, 0.03, [-0.32, 0.03, end], [0.32, 0.03, end], 6);
          if (i % 2 === 0) {
            kit.box(m.blue, 0.05, 0.34, half * 1.5, 0, 0.5, 0, 0.02);
            for (let k = -2; k <= 2; k++) kit.box(k % 2 ? m.white : m.red, 0.06, 0.1, half * 0.28, 0, 0.86, k * half * 0.29, 0.02);
          }
        });
      }
    } else if (barrier.kind === 'van') {
      const n = Math.ceil(length / 5.2);
      for (let i = 0; i < n; i++) stand('quarter.car-minivan', ...at(((i + 0.5) * length) / n), {}, yaw + (i % 2) * Math.PI, 0xf4f4f0);
    } else {
      const n = Math.floor(length / 3.3);
      for (let i = 0; i < n; i++) {
        const [x, z] = at(((i + 0.5) * length) / n);
        stall(x, z, alongX ? Math.PI : Math.PI / 2, yaw, i);
      }
    }
    flush();
  }

  // The new street's own lamp, the ribbon from its opening still tied to it.
  kit.with(JAM_LAMP.x, jamFloor(JAM_LAMP.x, JAM_LAMP.z), JAM_LAMP.z, 0, () => {
    kit.cyl(m.steel, 0.09, 0.14, 0.9, 0, 0, 0, 10);
    kit.cyl(m.steel, 0.055, 0.07, 3.9, 0, 0.9, 0, 10);
    kit.cyl(m.lamp, 0.24, 0.15, 0.45, 0, 4.8, 0, 6);
    kit.cyl(m.steel, 0.02, 0.3, 0.24, 0, 5.25, 0, 6);
    kit.add(m.ribbon, new THREE.TorusGeometry(0.1, 0.045, 6, 20).rotateX(Math.PI / 2), 0, 1.6, 0);
    for (const side of [-1, 1]) {
      kit.add(m.ribbon, new THREE.TorusGeometry(0.19, 0.055, 5, 18).scale(1, 0.62, 0.35), -0.1, 1.62, side * 0.2, new THREE.Euler(side * 0.45, Math.PI / 2, 0));
      const tail = new THREE.PlaneGeometry(0.13, 0.95, 1, 10);
      const p = tail.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + side * (0.475 - p.getY(i)) * 0.24, p.getY(i), Math.sin(p.getY(i) * 10 + side) * 0.06);
      tail.computeVertexNormals();
      kit.add(m.ribbon, tail, -0.12, 1.12, side * 0.05, new THREE.Euler(0, -Math.PI / 2, 0));
    }
  });
  flush();
  group.add(built);
  owned.push(...mergeStatic(group, [standing, built], MERGE_CELL).map((mesh) => mesh.geometry));

  // The oranges out of the cart, rolled over the way.
  const site = JAM_SITES[1]!;
  const count = ORANGES[lite ? 'lite' : 'full'];
  const skin = peel();
  const orangeShape = new THREE.IcosahedronGeometry(ORANGE, lite ? 1 : 2);
  const orangeSkin = material('jam-orange', skin ? 0xffc890 : 0xf08a1c, { roughness: 0.45, ...(skin ? { map: skin, emissive: 0x1c0a00 } : {}) });
  if (skin) owned.push(skin);
  owned.push(orangeShape);
  const oranges = new THREE.InstancedMesh(orangeShape, orangeSkin, count);
  oranges.name = 'oranges';
  oranges.frustumCulled = false;
  group.add(oranges);
  const random = seeded(77);
  const fruit = Array.from({ length: count }, () => {
    const a = random() * Math.PI * 2;
    const d = 0.5 + random() ** 0.8 * 2.6;
    return { x: site.pos.x + Math.cos(a) * d * 1.15, z: site.pos.z + Math.sin(a) * d, vx: 0, vz: 0, turn: random() * 6, aside: random() < 0.5 ? -1 : 1, rest: random() };
  });
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const spot = new THREE.Vector3();
  const axis = new THREE.Vector3(1, 0, 0.4).normalize();
  const roll = (seconds: number, open: boolean, car: PlayerCar | null) => {
    fruit.forEach((f, i) => {
      if (car) {
        const d = Math.hypot(f.x - car.x, f.z - car.z);
        if (d < 2.2 && d > 0.01 && Math.abs(car.speed) > 0.3) {
          f.vx += ((f.x - car.x) / d) * Math.abs(car.speed) * 0.5;
          f.vz += ((f.z - car.z) / d) * Math.abs(car.speed) * 0.5;
        }
      }
      // Cleared away, they are swept to the sides of the way.
      if (open && Math.abs(f.x - site.pos.x) < 2 + f.rest) f.vx += f.aside * seconds * 7;
      const speed = Math.hypot(f.vx, f.vz);
      f.x += f.vx * seconds;
      f.z += f.vz * seconds;
      const drag = Math.exp(-seconds * 2.2);
      f.vx *= drag;
      f.vz *= drag;
      f.turn += (speed * seconds) / ORANGE;
      quaternion.setFromAxisAngle(axis, f.turn);
      matrix.compose(spot.set(f.x, jamFloor(f.x, f.z) + ORANGE, f.z), quaternion, scale);
      oranges.setMatrixAt(i, matrix);
    });
    oranges.instanceMatrix.needsUpdate = true;
  };

  // Lamps and brake lights given back by the wet street.
  const glint = streak();
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shine = new THREE.MeshBasicMaterial({ map: glint, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, opacity: glint ? 0.55 : 0 });
  const most = REFLECTIONS[lite ? 'lite' : 'full'];
  const reflections = new THREE.InstancedMesh(flat, shine, most);
  reflections.name = 'reflections';
  reflections.frustumCulled = false;
  owned.push(flat, shine);
  if (glint) owned.push(glint);
  group.add(reflections);
  const lamps = [...QUARTER_SOLIDS.filter((s) => s.key === 'quarter.lamp'), JAM_LAMP];
  const warm = new THREE.Color(0.85, 0.55, 0.22);
  const red = new THREE.Color(0.9, 0.08, 0.04);
  const up = new THREE.Vector3(0, 1, 0);
  const mirror = (eye: THREE.Vector3, traffic: readonly TrafficSnapshot[]) => {
    let n = 0;
    // A reflection lies from under the light toward whoever looks at it.
    const lay = (x: number, z: number, long: number, wide: number, colour: THREE.Color) => {
      const [dx, dz] = [eye.x - x, eye.z - z];
      const d = Math.hypot(dx, dz);
      if (n >= most || d < 1) return;
      const length = Math.min(long, d * 0.8);
      const [mx, mz] = [x + (dx / d) * (length / 2 + 0.2), z + (dz / d) * (length / 2 + 0.2)];
      matrix.compose(spot.set(mx, jamFloor(mx, mz) + 0.025, mz), quaternion.setFromAxisAngle(up, Math.atan2(dx, dz)), new THREE.Vector3(wide, 1, length));
      reflections.setMatrixAt(n, matrix);
      reflections.setColorAt(n++, colour);
    };
    for (const v of traffic) {
      if (v.speed > BRAKE || v.kind === 'carriage' || Math.hypot(v.x - eye.x, v.z - eye.z) > LAMP_REACH) continue;
      const half = v.kind === 'car' ? 2.2 : 0.9;
      const [bx, bz] = [v.x + Math.sin(v.yaw) * half, v.z + Math.cos(v.yaw) * half];
      for (const side of v.kind === 'car' ? [-0.6, 0.6] : [0]) lay(bx + Math.cos(v.yaw) * side, bz - Math.sin(v.yaw) * side, 2.6, 0.4, red);
    }
    for (const s of lamps) if (Math.hypot(s.x - eye.x, s.z - eye.z) < LAMP_REACH) lay(s.x, s.z, 6, 0.9, warm);
    reflections.count = n;
    reflections.instanceMatrix.needsUpdate = true;
    if (reflections.instanceColor) reflections.instanceColor.needsUpdate = true;
  };

  let last: number | null = null;
  return {
    group,
    update({ camera, now, parked, signal, open, traffic = [] }, car = null) {
      const seconds = last === null ? 0 : Math.min(0.1, Math.max(0, now - last));
      last = now;
      quarter.update({ camera, now, parked, signal }, car);
      riad.group.visible = Math.hypot(camera.position.x - riad.group.position.x, camera.position.z - riad.group.position.z) < 100;
      if (riad.group.visible) riad.update(now);
      people.update({ camera, now, parked, settled: open[2] === true, car });
      oranges.visible = Math.hypot(camera.position.x - site.pos.x, camera.position.z - site.pos.z) < 70;
      if (oranges.visible) roll(seconds, open[1] === true, car);
      mirror(camera.position, traffic);
      bollards.update(camera.position);
      for (const { mesh, at } of parts) mesh.visible = Math.hypot(at.center.x - camera.position.x, at.center.z - camera.position.z) - at.radius < STRIP_REACH[lite ? 'lite' : 'full'];
      crowd.update(camera, now);
      rain.update(camera, now);
      quarterRainTime.value = now;
    },
    dispose() {
      people.dispose();
      bollards.dispose();
      crowd.dispose();
      rain.dispose();
      riad.dispose();
      quarter.dispose();
      group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry.userData.shared !== true && mesh.name.startsWith('villa-')) mesh.geometry.dispose();
      });
      oranges.dispose();
      reflections.dispose();
      for (const thing of owned) thing.dispose();
      group.removeFromParent();
    },
  };
}
