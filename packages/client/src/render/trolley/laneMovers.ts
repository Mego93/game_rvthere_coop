import * as THREE from 'three';
import type { ModelKey } from '../modelManifest';
import { boundsOf, pourModel, type Pour } from '../terminal/terminalModels';
import { at, block, tube, type Brush } from '../terminal/terminalShapes';
import { PALETTE } from '../terminal/terminalShell';
import { LaneBatch } from './laneBatch';
import { rod, soft, turned } from './laneKit';
import { CONTROL_POSTS } from './laneSet';
import { BELT_SPEED, CASE_HEIGHT, LANE_BELTS, LANE_BOTTLES, LANE_OBSTACLES, LANE_PITS, LANE_RAMP, LANE_TOILETS, LANE_WALKWAYS, SHUTTER_GAP, SHUTTER_TOP, TOWER_HEIGHT, WALKWAY_SPEED, floorAt, type RunView } from './shared';

// What the run moves: the obstacles, the belts' slats, the water, the lights on the controls.

export interface Movers {
  group: THREE.Group;
  // `snap` shows everything where it ends, as when joining.
  update(view: RunView, seconds: number, now: number, snap: boolean): void;
  dispose(): void;
}

const toward = (from: number, to: number, seconds: number, time: number) => (from < to ? Math.min(to, from + seconds / time) : Math.max(to, from - seconds / time));
const smooth = (t: number) => t * t * (3 - 2 * t);
const GIFTS = [0xb5607c, 0x2a7d7a, 0xd9a23c, 0x6b2f5e, 0x7fa4c4, 0xc4553d];
const matrix = new THREE.Matrix4();
const place = new THREE.Vector3();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3(1, 1, 1);
const colour = new THREE.Color();
const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);

// Every part poured into one mesh a surface, at the lane's x so that the light fits, then handed back round its own origin.
export function piece(p: Pour, name: string, origin: THREE.Vector3, build: (pen: Brush, pour: Pour) => void): THREE.Group {
  const batch = new LaneBatch({ whole: true });
  const own: Pour = { ...p, batch };
  build({ batch, group: 'shell', zone: 'hall' }, own);
  const group = new THREE.Group();
  group.name = name;
  for (const set of batch.build({ shadows: false }).values()) {
    for (const child of [...set.children] as THREE.Mesh[]) {
      child.geometry.translate(-origin.x, -origin.y, -origin.z);
      child.geometry.computeBoundingSphere();
      child.name = `${name}-${child.name}`;
      group.add(child);
    }
  }
  group.position.copy(origin);
  return group;
}

function towerPiece(p: Pour, id: string, x0: number, n: number): THREE.Group {
  return piece(p, id, new THREE.Vector3(x0 + 2, 0, 0), (pen) => {
    const { s } = p;
    const rows = [[0, 1, 2], [1, 3, 4], [3, 4, 2]] as const;
    let i = n;
    // Gift boxes with ribbons, two high on the steps and four in the middle; the tops are level to stand on.
    for (const [from, to, high] of rows) {
      const h = (high === 4 ? TOWER_HEIGHT : TOWER_HEIGHT / 2) / high;
      for (let c = from; c < to; c++) {
        for (let r = 0; r < high; r++) {
          for (const z of [0.42, -0.42]) {
            const colours = GIFTS[(i * 5 + r * 2 + (z > 0 ? 0 : 1)) % GIFTS.length]!;
            const x = x0 + c + 0.5;
            const y = h * (r + 0.5);
            soft(pen, s.plain, x, y, z, 0.985, h - 0.015, 0.82, colours, { radius: 0.09 });
            if (z < 0) continue;
            soft(pen, s.plain, x + ((r + c) % 2 ? 0.18 : -0.18), y, z, 0.1, h - 0.004, 0.835, PALETTE.cream, { radius: 0.02 });
            soft(pen, s.plain, x, y - 0.02, z, 0.99, 0.055, 0.835, PALETTE.brass, { radius: 0.02 });
          }
          i++;
        }
      }
    }
    // A scent bottle on show in the front of the middle.
    turned(pen, s.plain, x0 + 2, 0.5, 0.92, [[0, 0], [0.24, 0], [0.3, 0.12], [0.28, 0.42], [0.1, 0.56], [0.08, 0.64]], 0xf0a9b8, 16);
    turned(pen, s.plain, x0 + 2, 1.13, 0.92, [[0, 0], [0.11, 0], [0.13, 0.08], [0.07, 0.17], [0, 0.18]], 0xd9a94c, 14);
  });
}

function shutterPiece(p: Pour, id: string, x: number): THREE.Group {
  return piece(p, id, new THREE.Vector3(x, 0, 0), (pen) => {
    const { s } = p;
    const slats = 20;
    const h = (SHUTTER_TOP - SHUTTER_GAP - 0.2) / slats;
    for (let i = 0; i < slats; i++) soft(pen, s.plain, x, SHUTTER_GAP + 0.2 + h * (i + 0.5), -2.5, 0.2, h * 0.94, 8, i % 5 === 4 ? 0x7f9198 : 0xa9b8bc, { radius: 0.07 });
    // The bottom bar in warning stripes.
    for (let i = 0; i < 16; i++) soft(pen, s.plain, x, SHUTTER_GAP + 0.1, 1.25 - i * 0.5, 0.29, 0.2, 0.51, i % 2 ? 0x23282b : 0xf0bd35, { radius: 0.05 });
  });
}

function instanced(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.frustumCulled = false;
  return mesh;
}

// One mesh of a poured piece, for what stands in the world many times.
function geometryOf(p: Pour, build: (pen: Brush, pour: Pour) => void): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  const made = piece(p, 'one', new THREE.Vector3(), build).children as THREE.Mesh[];
  for (const extra of made.slice(1)) extra.geometry.dispose();
  return { geometry: made[0]!.geometry, material: made[0]!.material as THREE.Material };
}

function caseGeometry(p: Pour, game: ((key: ModelKey) => THREE.Object3D | null) | null): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  const model = game?.('airport.suitcaseRolling');
  return geometryOf(p, (pen, own) => {
    const { s } = own;
    if (model) {
      const box = boundsOf(model);
      const [w, h, d] = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
      const turned = w > d;
      const fit = new THREE.Matrix4().makeScale(0.4 / (turned ? d : w), CASE_HEIGHT / h, 0.56 / (turned ? w : d));
      pourModel(own, model, fit.multiply(at(0, 0, 0, turned ? Math.PI / 2 : 0)).multiply(at(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)), 'shell', 'hall', { gain: 1.1 });
      return;
    }
    soft(pen, s.plain, 0, 0.36, 0, 0.38, 0.58, 0.54, 0xffffff, { radius: 0.09, smooth: 2 });
    rod(pen, s.plain, [-0.08, 0.6, -0.12], [-0.08, 0.73, -0.12], 0.015, 0x333333);
    rod(pen, s.plain, [-0.08, 0.6, 0.12], [-0.08, 0.73, 0.12], 0.015, 0x333333);
    rod(pen, s.plain, [-0.08, 0.73, -0.14], [-0.08, 0.73, 0.14], 0.02, 0x333333);
    for (const x of [-0.13, 0.13]) for (const z of [-0.2, 0.2]) tube(pen, s.plain, x, 0.04, z, 0.04, 0.05, 0x222222, 8);
  });
}

export function createMovers(p: Pour, game: ((key: ModelKey) => THREE.Object3D | null) | null): Movers {
  const { s } = p;
  const group = new THREE.Group();
  group.name = 'lane-movers';
  const glow = new THREE.MeshBasicMaterial({ vertexColors: false, toneMapped: false, fog: false });

  const towers = LANE_OBSTACLES.filter((o) => o.kind === 'tower').map((o, i) => ({ o, mesh: towerPiece(p, o.id, o.x0, i * 3), t: 0 }));
  const shutters = LANE_OBSTACLES.filter((o) => o.kind === 'shutter').map((o) => ({ o, mesh: shutterPiece(p, o.id, (o.x0 + o.x1) / 2), t: 0 }));
  for (const { mesh } of [...towers, ...shutters]) group.add(mesh);

  // The ramp: four plates, folded against the wall until the lever.
  const RUN = (LANE_RAMP.x1 - LANE_RAMP.x0) / 4;
  const angle = Math.atan2(floorAt(LANE_RAMP.x1) - floorAt(LANE_RAMP.x0), LANE_RAMP.x1 - LANE_RAMP.x0);
  const plate = Math.hypot(RUN, floorAt(LANE_RAMP.x0) / 4);
  const plates = geometryOf(p, (pen) => {
    soft(pen, s.plain, 0, -0.04, 0, plate, 0.08, 3.1, 0x9aa9ae, { radius: 0.035 });
    for (let i = 0; i < 6; i++) block(pen, s.plain, -plate / 2 + (plate * (i + 0.5)) / 6, 0.005, 0, 0.07, 0.012, 2.7, 0x56646a);
    for (const z of [-1.5, 1.5]) block(pen, s.plain, 0, 0.03, z, plate, 0.08, 0.1, 0xf0bd35);
  });
  const rampMesh = instanced('ramp', plates.geometry, plates.material, 4);
  group.add(rampMesh);
  let rampT = 0;

  // The lids that close the gaps between the belts.
  const lid = geometryOf(p, (pen) => soft(pen, s.plain, 0, -0.05, 0, LANE_PITS[0]!.x1 - LANE_PITS[0]!.x0 + 0.1, 0.1, 3.3, 0xe0b23c, { radius: 0.04 }));
  const lids = instanced('lids', lid.geometry, lid.material, LANE_PITS.length);
  group.add(lids);
  let beltT = 0;

  // Slats that show which way the belts and the walkways run.
  const lines = [...LANE_BELTS.map((b) => ({ ...b, belt: true, z: 0, deep: 2.8 })), ...LANE_WALKWAYS.map((b) => ({ ...b, belt: false, z: 0.3, deep: 1.8 }))];
  const EVERY = 0.8;
  const slats = lines.flatMap((l) => Array.from({ length: Math.floor((l.x1 - l.x0) / EVERY) }, (_, i) => ({ l, i })));
  const chevron = new THREE.BufferGeometry();
  // A flat arrowhead one metre deep, pointing along the lane.
  chevron.setAttribute('position', new THREE.Float32BufferAttribute([-0.06, 0, 0.5, 0.06, 0, 0.5, 0.2, 0, 0, 0.32, 0, 0, -0.06, 0, -0.5, 0.06, 0, -0.5], 3));
  chevron.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  const paint = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const slatMesh = instanced('slats', chevron, paint, slats.length);
  group.add(slatMesh);
  let beltAt = 0;
  let walkAt = 0;

  const suitcases = caseGeometry(p, game);
  const cases = LANE_OBSTACLES.filter((o) => o.kind === 'case');
  const caseMesh = instanced('cases', suitcases.geometry, suitcases.material, cases.length);
  group.add(caseMesh);
  const caseT = cases.map(() => 0);
  cases.forEach((_, i) => caseMesh.setColorAt(i, colour.setHex([0xffffff, 0xe8875a, 0x5fb3ae, 0xd9a23c][i]!)));

  const water = geometryOf(p, (pen) => {
    turned(pen, s.plain, 0, 0, 0, [[0, 0], [0.085, 0], [0.095, 0.03], [0.095, 0.12], [0.08, 0.15], [0.095, 0.18], [0.095, 0.27], [0.035, 0.35], [0.032, 0.38]], 0x8fd6f2, 12);
    tube(pen, s.plain, 0, 0.405, 0, 0.042, 0.05, 0x2467a8, 10);
    turned(pen, s.plain, 0, 0, 0, [[0.099, 0.08], [0.099, 0.15]], 0xffffff, 12);
  });
  const bottles = instanced('bottles', water.geometry, water.material, LANE_BOTTLES.length);
  group.add(bottles);

  // The lights: a button on each post, and a lamp over each toilet's door.
  const bulbs = instanced('lights', new THREE.SphereGeometry(1, 14, 10), glow, CONTROL_POSTS.length + LANE_TOILETS.length);
  group.add(bulbs);

  // The arrow over what has to be opened next, filling as it is held.
  const cone = new THREE.ConeGeometry(0.17, 0.3, 20);
  cone.rotateX(Math.PI);
  const hint = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: 0xffc93c, toneMapped: false, fog: false }));
  hint.name = 'hint';
  const ringGeometry = new THREE.RingGeometry(0.24, 0.33, 40, 1, Math.PI / 2, -Math.PI * 2);
  const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color: 0x7ff0a8, side: THREE.DoubleSide, toneMapped: false, fog: false, depthTest: false }));
  ring.name = 'held';
  ring.renderOrder = 5;
  group.add(hint, ring);

  const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, scale = 1, about: THREE.Vector3 = Y, by = 0) => {
    mesh.setMatrixAt(i, matrix.compose(place.set(x, y, z), turn.setFromAxisAngle(about, by), size.setScalar(scale)));
  };

  return {
    group,
    update(view, seconds, now, snap) {
      const open = new Set(view.open);
      const ease = (t: number, id: string, time: number) => (snap ? (open.has(id) ? 1 : 0) : toward(t, open.has(id) ? 1 : 0, seconds, time));
      for (const tower of towers) {
        tower.t = ease(tower.t, tower.o.id, 0.9);
        const t = smooth(tower.t);
        tower.mesh.position.set((tower.o.x0 + tower.o.x1) / 2, Math.sin(tower.t * Math.PI) * 0.12, -4.1 * t);
        tower.mesh.rotation.z = Math.sin(tower.t * Math.PI * 3) * 0.03 * (1 - tower.t);
      }
      for (const shutter of shutters) {
        shutter.t = ease(shutter.t, shutter.o.id, 1);
        shutter.mesh.position.y = smooth(shutter.t) * (SHUTTER_TOP - SHUTTER_GAP);
      }
      rampT = ease(rampT, 'ramp', 0.9);
      for (let i = 0; i < 4; i++) {
        const t = smooth(Math.min(1, Math.max(0, rampT * 1.6 - i * 0.2)));
        const x = LANE_RAMP.x0 + RUN * (i + 0.5);
        // Folded, the plates stand on end by the lever, at the foot of the stairs.
        const from = place.set(47.3 + i * 0.13, plate / 2 + 0.05, -2.4);
        const y = from.y + (floorAt(x) + 0.05 - from.y) * t + Math.sin(t * Math.PI) * 0.8;
        rampMesh.setMatrixAt(i, matrix.compose(place.set(from.x + (x - from.x) * t, y, from.z * (1 - t)), turn.setFromAxisAngle(Z, Math.PI / 2 + (angle - Math.PI / 2) * t), size.set(1, 1, 0.55 + 0.45 * t)));
      }
      rampMesh.instanceMatrix.needsUpdate = true;
      beltT = ease(beltT, 'belts', 0.7);
      LANE_PITS.forEach((pit, i) => put(lids, i, (pit.x0 + pit.x1) / 2, 0.01, -3.4 * (1 - smooth(beltT)), beltT > 0 ? 1 : 0.0001));
      lids.instanceMatrix.needsUpdate = true;

      const way = open.has('belts') ? 1 : -1;
      beltAt = (beltAt + way * BELT_SPEED * seconds) % EVERY;
      walkAt = (walkAt + WALKWAY_SPEED * seconds) % EVERY;
      slats.forEach(({ l, i }, n) => {
        const long = Math.floor((l.x1 - l.x0) / EVERY) * EVERY;
        const x = l.x0 + ((((i + 0.5) * EVERY + (l.belt ? beltAt : walkAt)) % long) + long) % long;
        const dir = l.belt ? way : 1;
        slatMesh.setMatrixAt(n, matrix.compose(place.set(x, 0.02, l.z), turn.identity(), size.set(dir, 1, l.deep)));
        slatMesh.setColorAt(n, colour.setHex(l.belt ? (way > 0 ? 0x86d6a0 : 0xe2705a) : 0x9fb4b8));
      });
      slatMesh.instanceMatrix.needsUpdate = true;
      slatMesh.instanceColor!.needsUpdate = true;

      cases.forEach((o, i) => {
        caseT[i] = ease(caseT[i]!, o.id, 0.5);
        const x = view.cases[o.id] ?? o.control;
        const t = smooth(caseT[i]!);
        // An opened one is set aside against the tunnel's wall.
        put(caseMesh, i, x, floorAt(x) + Math.sin(t * Math.PI) * 0.5, -2.6 * t, 1, Z, Math.abs(x - o.control) > 0.05 && t === 0 ? Math.sin(now * 13 + i) * 0.1 : 0);
      });
      caseMesh.instanceMatrix.needsUpdate = true;

      let n = 0;
      for (const b of LANE_BOTTLES) if (view.bottles.includes(b.id)) put(bottles, n++, b.x, b.y + 0.3 + Math.sin(now * 2.4 + b.x) * 0.06, b.y - floorAt(b.x) > 0.5 ? -0.8 : 0, 1.35, Y, now * 1.4);
      bottles.count = n;
      bottles.instanceMatrix.needsUpdate = true;

      CONTROL_POSTS.forEach((c, i) => {
        const done = open.has(c.id);
        put(bulbs, i, c.x, c.y + 0.02, c.z + 0.09, done ? 0.1 : 0.12 + Math.sin(now * 5) * 0.012);
        bulbs.setColorAt(i, colour.setHex(done ? 0x5fdc8a : 0xff5a44));
      });
      LANE_TOILETS.forEach((t, i) => {
        const wanted = view.toilet === t.id;
        put(bulbs, CONTROL_POSTS.length + i, t.x, floorAt(t.x) + 3.55, -6.6, wanted ? 0.26 + Math.sin(now * 7) * 0.05 : 0.09);
        bulbs.setColorAt(CONTROL_POSTS.length + i, colour.setHex(wanted ? 0x64ff9a : 0x3d7f8c));
      });
      bulbs.instanceMatrix.needsUpdate = true;
      bulbs.instanceColor!.needsUpdate = true;

      const wanted = view.toilet ? LANE_TOILETS.find((t) => t.id === view.toilet) : undefined;
      const next = LANE_OBSTACLES.find((o) => !open.has(o.id));
      hint.visible = !view.done && (wanted !== undefined || next !== undefined);
      if (wanted) hint.position.set(wanted.x, floorAt(wanted.x) + 2.5 + Math.sin(now * 5) * 0.1, -0.2);
      else if (next) {
        const x = next.kind === 'case' ? (view.cases[next.id] ?? next.control) : next.control;
        hint.position.set(x, floorAt(x) + (next.kind === 'case' ? 1.35 : 2.05) + Math.sin(now * 5) * 0.08, next.kind === 'case' ? 0 : -0.6);
      }
      hint.rotation.y = now * 2;
      const held = Object.entries(view.held)[0];
      ring.visible = held !== undefined;
      if (held) {
        const o = LANE_OBSTACLES.find((entry) => entry.id === held[0])!;
        const x = o.kind === 'case' ? (view.cases[o.id] ?? o.control) : o.control;
        ring.position.set(x, floorAt(x) + 1.95, 0.2);
        ringGeometry.setDrawRange(0, Math.max(1, Math.round(held[1] * 40)) * 6);
      }
    },
    dispose() {
      const materials = new Set<THREE.Material>();
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        materials.add(mesh.material as THREE.Material);
        if ((mesh as THREE.InstancedMesh).isInstancedMesh) (mesh as THREE.InstancedMesh).dispose();
      });
      for (const material of materials) material.dispose();
      group.clear();
    },
  };
}
