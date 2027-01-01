import { CASE_SPOTS, CHARACTER_IDS, CHARACTER_NAMES, VILLA_FLOOR, VILLA_SOLIDS, type BuiltCourse, type CharacterId, type PackingView, type Quat, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FRIDAY_CLOTHES } from './fridayClothes';
import { nameTexture } from './fridayThings';
import { fitted, instantiate, withModels } from './models';
import { BAY_CARS, piece, returnBayScene } from './saturdayBay';
import { canvasTexture } from './signTexture';

// Saturday's six suitcases, and where its return bay is put.

export const CASE_COLOURS: Readonly<Record<CharacterId, number>> = { sounile: 0xe4642e, rafael: 0x1f9fb0, nandan: 0xf2bb16, alexander: 0x2f8a45, luiz: 0x7a58b8, huu: 0xd3306a };
// m from which the return bay is drawn.
const BAY_SEEN = 450;

export interface SaturdayFriend {
  id: CharacterId;
  pos: Vec3;
  yaw: number;
}

export interface SaturdayLook {
  group: THREE.Group;
  // `cases` is null off Saturday; `vehicle` is the drawn car.
  frame(args: { cases: PackingView | null; friends: readonly SaturdayFriend[]; self: CharacterId | null; car: { pos: Vec3; rot: Quat } | null; vehicle?: THREE.Object3D }): void;
  dispose(): void;
}

// The stickers every suitcase carries, as flat shapes of our own: a sun over the Atlas and a mint tea.
function sticker(tea: boolean): [THREE.BufferGeometry, number][] {
  const flat = (points: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));
  const disc = (r: number, x = 0, y = 0) => new THREE.CircleGeometry(r, 20).translate(x, y, 0);
  if (tea) return [[disc(0.058), 0x1f7a5c], [flat([[-0.022, 0.022], [-0.014, -0.036], [0.014, -0.036], [0.022, 0.022]]), 0xfdf3dc], [flat([[-0.018, 0.004], [-0.014, -0.032], [0.014, -0.032], [0.018, 0.004]]), 0xc8862c], [disc(0.012, 0, 0.026), 0x5fbf6a]];
  return [[disc(0.065), 0xfdf3dc], [disc(0.022, 0, 0.018), 0xf2a22c], [flat([[-0.056, -0.028], [-0.02, 0.01], [0, -0.014], [0.022, 0.017], [0.058, -0.028]]), 0x9a4a32], [flat([[-0.04, -0.05], [-0.056, -0.034], [0.056, -0.034], [0.04, -0.05]]), 0x3a2a20]];
}

interface CaseArt {
  // A bone of the one mesh: where it is put, that suitcase is.
  root: THREE.Bone;
  label: THREE.Sprite;
}

// All six in one mesh, each bound to its own bone: one draw wherever they stand, roll or lie.
function createCases() {
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => (owned.push(thing), thing);
  const shell = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }));
  const rubber = new THREE.Color(0x23211f);
  const cases = new Map<CharacterId, CaseArt>();
  const all: THREE.BufferGeometry[] = [];
  CHARACTER_IDS.forEach((id, index) => {
    const root = new THREE.Bone();
    root.name = `case-${id}`;
    const pieces: THREE.BufferGeometry[] = [];
    const model = instantiate('airport.suitcaseRolling');
    let w = 0.4;
    let d = 0.28;
    if (model) {
      const body = fitted(model, { y: 0.74 });
      body.position.y = 0.05;
      body.updateMatrixWorld(true);
      body.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        const own = (mesh.material as THREE.MeshStandardMaterial).color.clone().multiply(new THREE.Color(CASE_COLOURS[id]));
        pieces.push(piece(mesh.geometry, own, mesh.matrixWorld));
      });
      const size = new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3());
      [w, d] = [size.x, size.z];
    }
    // Four small wheels and a strap round the middle.
    const parts: [THREE.BufferGeometry, THREE.Color][] = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push([new THREE.CylinderGeometry(0.032, 0.032, 0.035, 10).rotateZ(Math.PI / 2).translate(x * (w / 2 - 0.055), 0.033, z * (d / 2 - 0.06)), rubber]);
    parts.push([new RoundedBoxGeometry(w + 0.012, 0.045, d - 0.02, 1, 0.012).translate(0, 0.3, 0), rubber]);
    for (const [x, y, tea, tilt] of [[-w * 0.18, 0.43, false, -0.18], [w * 0.2, 0.19, true, 0.22]] as const) {
      sticker(tea).forEach(([shape, colour], layer) => parts.push([shape.rotateZ(tilt).translate(x, y, d / 2 + 0.006 + layer * 0.0015), new THREE.Color(colour)]));
    }
    for (const [part, colour] of parts) {
      pieces.push(piece(part, colour));
      part.dispose();
    }
    const body = mergeGeometries(pieces)!;
    for (const one of pieces) one.dispose();
    const count = body.getAttribute('position').count;
    body.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? index : 0)), 4));
    body.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)), 4));
    all.push(body);
    const map = nameTexture(CHARACTER_NAMES[id], FRIDAY_CLOTHES[id].pyjamas);
    if (map) keep(map);
    const label = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map, depthWrite: false })));
    label.scale.set(0.7, 0.175, 1);
    label.visible = false;
    cases.set(id, { root, label });
  });

  const mesh = new THREE.SkinnedMesh(keep(mergeGeometries(all)!), shell);
  for (const one of all) one.dispose();
  mesh.name = 'cases';
  mesh.castShadow = mesh.receiveShadow = true;
  // Its bounds would be those of the six at the origin.
  mesh.frustumCulled = false;
  const skeleton = keep(new THREE.Skeleton([...cases.values()].map((art) => art.root), CHARACTER_IDS.map(() => new THREE.Matrix4())));
  mesh.bind(skeleton, new THREE.Matrix4());
  return { cases, mesh, dispose: () => owned.forEach((thing) => thing.dispose()) };
}

// Where a loaded suitcase lies in the car, in the car's own frame: two side by side, three high, at the back.
export const bootPlace = (i: number): { x: number; y: number; z: number } => ({ x: i % 2 === 0 ? -0.36 : 0.36, y: -0.15 + Math.floor(i / 2) * 0.25, z: 1.6 });

// A square leather pouffe in each place where an open suitcase stood, as large as what one stands on there.
function pouffes(): { group: THREE.Object3D; dispose(): void } {
  const spots = VILLA_SOLIDS.filter((s) => s.key === 'villa.suitcase');
  const { w, d, h } = spots[0]!;
  const geometry = new RoundedBoxGeometry(w, h, d, 3, 0.13).translate(0, h / 2, 0);
  const colours = [0xa9522c, 0xc98d3e, 0x7d3b34];
  const leather = canvasTexture(256, 64, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 256, 64);
    // The dark band round the edge of the top.
    c.fillStyle = '#b89a86';
    c.fillRect(0, 0, 256, 6);
    // Stitched gores, as they are sewn.
    c.strokeStyle = '#7a6255';
    c.lineWidth = 2;
    c.setLineDash([4, 3]);
    for (let x = 0; x <= 256; x += 32) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, 64);
      c.stroke();
    }
    for (const y of [14, 50]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(256, y);
      c.stroke();
    }
  });
  const material = new THREE.MeshStandardMaterial({ map: leather, roughness: 0.65 });
  const group = new THREE.InstancedMesh(geometry, material, spots.length);
  const place = new THREE.Object3D();
  spots.forEach((s, i) => {
    place.position.set(s.x, s.floor, s.z);
    place.updateMatrix();
    group.setMatrixAt(i, place.matrix);
    group.setColorAt(i, new THREE.Color(colours[i % colours.length]!));
  });
  group.name = 'pouffes';
  group.receiveShadow = true;
  return {
    group,
    dispose() {
      geometry.dispose();
      leather?.dispose();
      material.dispose();
      group.dispose();
    },
  };
}

export function createSaturdayLook(course: BuiltCourse, options: { lite?: boolean } = {}): SaturdayLook {
  const group = new THREE.Group();
  group.name = 'saturday';
  const atVilla = course.id === 'villa';
  const luggage = createCases();
  group.add(luggage.mesh);
  for (const art of luggage.cases.values()) group.add(art.root, art.label);
  const seats = atVilla ? pouffes() : null;
  if (seats) group.add(seats.group);
  let bay: ReturnType<typeof returnBayScene> | null = null;
  let disposed = false;
  if (course.id === 'airport-road') {
    // The cars stood in it are the traffic's, which this course does not otherwise load.
    withModels(BAY_CARS, () => disposed, () => {
      bay = returnBayScene(options.lite === true);
      const { center, halfExtents, rot } = course.finish;
      bay.group.position.set(center.x, center.y - halfExtents.y, center.z);
      bay.group.quaternion.set(rot.x, rot.y, rot.z, rot.w);
      group.add(bay.group);
    });
  }

  // The car's windows, made to be looked through so that what is in the boot is seen.
  let glassDone = false;
  const clearGlass = (vehicle: THREE.Object3D) => {
    vehicle.traverse((object) => {
      const mesh = object as THREE.Mesh;
      const from = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (!mesh.isMesh || Array.isArray(mesh.material) || from?.name !== 'glass') return;
      const glass = from.clone();
      glass.userData = {};
      glass.transparent = true;
      glass.opacity = 0.38;
      glass.depthWrite = false;
      mesh.material = glass;
      owned.push(glass);
      glassDone = true;
    });
  };
  const owned: THREE.Material[] = [];
  const carTurn = new THREE.Quaternion();
  const onItsBack = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

  return {
    group,
    frame({ cases, friends, self, car, vehicle }) {
      if (cases && vehicle && !glassDone) clearGlass(vehicle);
      if (seats) seats.group.visible = cases !== null;
      const me = friends.find((friend) => friend.id === self);
      const loaded = CHARACTER_IDS.filter((id) => cases?.[id] === 'car');
      // The bay is 3 km down the road: not drawn until it is near.
      if (bay) bay.group.visible = !car || Math.hypot(car.pos.x - bay.group.position.x, car.pos.z - bay.group.position.z) < BAY_SEEN;
      for (const id of CHARACTER_IDS) {
        const { root, label } = luggage.cases.get(id)!;
        const at = cases?.[id];
        const holder = at === 'hand' ? friends.find((friend) => friend.id === id) : undefined;
        label.visible = false;
        const inBoot = at === 'car' && car !== null;
        root.visible = (at === 'bed' && atVilla) || holder !== undefined || inBoot;
        // A bone is not hidden by being invisible: it is shrunk to nothing.
        root.scale.setScalar(root.visible ? 1 : 0);
        if (inBoot) {
          // On its back, its handle toward the seats.
          const place = bootPlace(loaded.indexOf(id));
          carTurn.set(car.rot.x, car.rot.y, car.rot.z, car.rot.w);
          root.position.set(place.x, place.y, place.z + 0.36).applyQuaternion(carTurn).add(car.pos as THREE.Vector3);
          root.quaternion.copy(carTurn).multiply(onItsBack);
        } else if (holder) {
          // Rolled along at the right side, tipped back on two wheels.
          const [cos, sin] = [Math.cos(holder.yaw), Math.sin(holder.yaw)];
          const [side, back] = [0.44, -0.08];
          root.position.set(holder.pos.x + side * cos + back * sin, holder.pos.y, holder.pos.z - side * sin + back * cos);
          root.rotation.set(0.22, holder.yaw + Math.PI, 0, 'YXZ');
        } else if (at === 'bed') {
          const spot = CASE_SPOTS[id];
          root.position.set(spot.x, VILLA_FLOOR.house, spot.z);
          root.rotation.set(0, 0, 0);
          if (root.visible && me && (id === self || Math.hypot(spot.x - me.pos.x, spot.z - me.pos.z) < 4)) {
            label.position.set(spot.x, VILLA_FLOOR.house + 1.05, spot.z);
            label.visible = true;
          }
        }
      }
      luggage.mesh.visible = [...luggage.cases.values()].some((art) => art.root.visible);
    },
    dispose() {
      disposed = true;
      luggage.dispose();
      seats?.dispose();
      bay?.dispose();
      for (const material of owned) material.dispose();
    },
  };
}
