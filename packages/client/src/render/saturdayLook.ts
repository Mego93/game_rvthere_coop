import { CASE_SPOTS, CHARACTER_IDS, CHARACTER_NAMES, VILLA_FLOOR, VILLA_SOLIDS, type BuiltCourse, type CharacterId, type PackingView, type Quat, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FRIDAY_CLOTHES } from './fridayClothes';
import { nameTexture } from './fridayThings';
import { atlasPictures, mergeStatic } from './mergeStatic';
import type { ModelKey } from './modelManifest';
import { fitted, hasModel, instantiate, shadowed } from './models';
import { canvasTexture } from './signTexture';

// All that is drawn of Saturday: the six suitcases, and the rental company's return bay at the end of the airport road.

export const CASE_COLOURS: Readonly<Record<CharacterId, number>> = { sounile: 0xe4642e, rafael: 0x1f9fb0, nandan: 0xf2bb16, alexander: 0x2f8a45, luiz: 0x7a58b8, huu: 0xd3306a };
// The rental company, a name of our own.
export const RENTAL_NAME = 'AVIDE';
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

// Paints a library car's body. The phone's copy is one mesh whose bodywork is white, to be coloured; the other names it.
export function paintCar(car: THREE.Object3D, colour: number, owned: { dispose(): void }[]): void {
  const paint = new THREE.Color(colour);
  car.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.material.name !== 'Chassis') return;
    const from = mesh.geometry.getAttribute('color');
    if (from) {
      const geometry = mesh.geometry.clone();
      const colours = new Float32Array(from.count * 3);
      for (let i = 0; i < from.count; i++) {
        const own = [from.getX(i), from.getY(i), from.getZ(i)] as const;
        const body = own.every((part) => part > 0.99);
        colours.set(body ? [paint.r, paint.g, paint.b] : own, i * 3);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      geometry.userData = {};
      owned.push(geometry);
      mesh.geometry = geometry;
    } else {
      const material = (mesh.material as THREE.MeshStandardMaterial).clone();
      material.userData = {};
      material.color.copy(paint);
      owned.push(material);
      mesh.material = material;
    }
  });
}

// Where a loaded suitcase lies in the car, in the car's own frame: two side by side, three high, at the back.
export const bootPlace = (i: number): { x: number; y: number; z: number } => ({ x: i % 2 === 0 ? -0.36 : 0.36, y: -0.15 + Math.floor(i / 2) * 0.25, z: 1.6 });

// The stickers every suitcase carries, drawn once: our own pictures and words.
function stickerSheet(): THREE.Texture | null {
  return canvasTexture(256, 128, (c) => {
    const disc = (x: number, y: number, r: number, colour: string) => {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    // A sun over the Atlas.
    disc(62, 62, 58, '#fdf3dc');
    disc(62, 46, 20, '#f2a22c');
    c.fillStyle = '#9a4a32';
    c.beginPath();
    c.moveTo(12, 86);
    c.lineTo(44, 52);
    c.lineTo(62, 74);
    c.lineTo(82, 46);
    c.lineTo(114, 86);
    c.fill();
    c.font = '800 17px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#3a2a20';
    c.fillText('MARRAKECH', 62, 106);
    // A mint tea.
    disc(192, 62, 52, '#1f7a5c');
    c.fillStyle = '#fdf3dc';
    c.beginPath();
    c.moveTo(172, 42);
    c.lineTo(212, 42);
    c.lineTo(204, 94);
    c.lineTo(180, 94);
    c.fill();
    c.fillStyle = '#c8862c';
    c.fillRect(178, 58, 28, 32);
    disc(192, 40, 10, '#5fbf6a');
  });
}

interface CaseArt {
  root: THREE.Group;
  label: THREE.Sprite;
  // The case itself in one piece, in its own frame.
  body: THREE.BufferGeometry;
}

// Positions and normals in plain floats with one colour, so that pieces of any make go into one mesh.
function piece(from: THREE.BufferGeometry, colour: THREE.Color, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const flat = from.index ? from.toNonIndexed() : from;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const read = flat.getAttribute(name);
    const values = new Float32Array(read.count * 3);
    for (let i = 0; i < read.count; i++) values.set([read.getX(i), read.getY(i), read.getZ(i)], i * 3);
    out.setAttribute(name, new THREE.BufferAttribute(values, 3));
  }
  const count = out.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colours.set([colour.r, colour.g, colour.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  if (matrix) out.applyMatrix4(matrix);
  if (flat !== from) flat.dispose();
  return out;
}

function createCases() {
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => (owned.push(thing), thing);
  const shell = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }));
  const sheet = stickerSheet();
  if (sheet) keep(sheet);
  const sticker = keep(new THREE.MeshStandardMaterial({ map: sheet, alphaTest: 0.5, roughness: 0.6 }));
  const rubber = new THREE.Color(0x23211f);
  const cases = new Map<CharacterId, CaseArt>();
  for (const id of CHARACTER_IDS) {
    const root = new THREE.Group();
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
    const parts: THREE.BufferGeometry[] = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(new THREE.CylinderGeometry(0.032, 0.032, 0.035, 10).rotateZ(Math.PI / 2).translate(x * (w / 2 - 0.055), 0.033, z * (d / 2 - 0.06)));
    parts.push(new RoundedBoxGeometry(w + 0.012, 0.045, d - 0.02, 1, 0.012).translate(0, 0.3, 0));
    for (const part of parts) {
      pieces.push(piece(part, rubber));
      part.dispose();
    }
    const body = keep(mergeGeometries(pieces)!);
    for (const one of pieces) one.dispose();
    const solid = new THREE.Mesh(body, shell);
    solid.castShadow = solid.receiveShadow = true;
    root.add(solid);
    const faces: THREE.BufferGeometry[] = [];
    for (const [x, y, side, tilt] of [[-w * 0.18, 0.43, 0, -0.18], [w * 0.2, 0.19, 1, 0.22]] as const) {
      const face = new THREE.PlaneGeometry(0.13, 0.13);
      const uv = face.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + side) / 2);
      faces.push(face.rotateZ(tilt).translate(x, y, d / 2 + 0.008));
    }
    if (sheet) root.add(new THREE.Mesh(keep(mergeGeometries(faces)!), sticker));
    for (const face of faces) face.dispose();
    const map = nameTexture(CHARACTER_NAMES[id], FRIDAY_CLOTHES[id].pyjamas);
    if (map) keep(map);
    const label = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map, depthWrite: false })));
    label.scale.set(0.7, 0.175, 1);
    label.visible = false;
    cases.set(id, { root, label, body });
  }

  // The loaded ones, drawn as one mesh.
  const boot = new THREE.Mesh(new THREE.BufferGeometry(), shell);
  boot.visible = false;
  let loaded = '';
  const load = (ids: readonly CharacterId[]) => {
    boot.visible = ids.length > 0;
    if (ids.join() === loaded) return;
    loaded = ids.join();
    if (ids.length === 0) return;
    const lying = ids.map((id, i) => {
      // On its back, its handle toward the seats.
      const place = bootPlace(i);
      return cases.get(id)!.body.clone().rotateX(-Math.PI / 2).translate(place.x, place.y, place.z + 0.36);
    });
    boot.geometry.dispose();
    boot.geometry = mergeGeometries(lying)!;
    for (const one of lying) one.dispose();
  };
  return {
    cases,
    boot,
    load,
    dispose() {
      boot.geometry.dispose();
      owned.forEach((thing) => thing.dispose());
    },
  };
}

// A round leather pouffe, which stands where the villa's open suitcases stood.
function pouffes(): { group: THREE.Object3D; dispose(): void } {
  const profile = [[0, 0], [0.3, 0], [0.39, 0.09], [0.41, 0.2], [0.38, 0.32], [0.29, 0.39], [0.1, 0.43], [0, 0.43]].map(([x, y]) => new THREE.Vector2(x, y));
  const geometry = new THREE.LatheGeometry(profile, 28);
  const colours = [0xa9522c, 0xc98d3e, 0x7d3b34];
  const leather = canvasTexture(256, 64, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 256, 64);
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
  const spots = VILLA_SOLIDS.filter((s) => s.key === 'villa.suitcase');
  const group = new THREE.InstancedMesh(geometry, material, spots.length);
  const place = new THREE.Object3D();
  spots.forEach((s, i) => {
    place.position.set(s.x, s.floor, s.z);
    place.rotation.y = i;
    place.updateMatrix();
    group.setMatrixAt(i, place.matrix);
    group.setColorAt(i, new THREE.Color(colours[i % colours.length]!));
  });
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

// The return bay, in the frame of the finish: -z is the way the car drives in, the ground at 0.
function returnBayScene(lite: boolean): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  group.name = 'return-bay';
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => (owned.push(thing), thing);
  const still = new THREE.Group();
  group.add(still);
  const materials = new Map<number, THREE.MeshStandardMaterial>();
  const paint = (colour: number) => {
    let material = materials.get(colour);
    if (!material) materials.set(colour, (material = keep(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.75 }))));
    return material;
  };
  const add = (geometry: THREE.BufferGeometry, colour: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(keep(geometry), paint(colour));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    still.add(mesh);
    return mesh;
  };
  const picture = (map: THREE.Texture | null, width: number, height: number, x: number, y: number, z: number, more: THREE.MeshStandardMaterialParameters = {}) => {
    if (!map) return null;
    keep(map);
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(width, height)), keep(new THREE.MeshStandardMaterial({ map, roughness: 0.8, ...more })));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // The paint: the bay's frame, the stripes that end it and the word one drives onto.
  const floor = canvasTexture(512, 1024, (c, width, height) => {
    c.fillStyle = 'rgba(52, 50, 54, 1)';
    c.fillRect(0, 0, width, height);
    c.strokeStyle = '#f2c230';
    c.lineWidth = 18;
    c.strokeRect(24, 24, width - 48, height - 48);
    c.save();
    c.beginPath();
    c.rect(33, 33, width - 66, 150);
    c.clip();
    c.lineWidth = 34;
    for (let x = -200; x < width + 200; x += 84) {
      c.beginPath();
      c.moveTo(x, 200);
      c.lineTo(x + 170, 20);
      c.stroke();
    }
    c.restore();
    c.fillStyle = '#f4f1e8';
    c.textAlign = 'center';
    c.font = '800 96px system-ui, sans-serif';
    c.fillText('RETOUR', width / 2, 470, width * 0.8);
    c.font = '700 58px system-ui, sans-serif';
    c.fillText('CAR RETURN', width / 2, 548, width * 0.8);
    // The arrow in.
    c.beginPath();
    c.moveTo(width / 2, 660);
    c.lineTo(width / 2 + 90, 770);
    c.lineTo(width / 2 + 34, 770);
    c.lineTo(width / 2 + 34, 900);
    c.lineTo(width / 2 - 34, 900);
    c.lineTo(width / 2 - 34, 770);
    c.lineTo(width / 2 - 90, 770);
    c.fill();
  });
  const bay = picture(floor, 8.6, 18.6, 0, 0.035, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (bay) {
    bay.rotation.x = -Math.PI / 2;
    bay.receiveShadow = true;
  }

  // Kerbs in red and white down both sides, outside the lane.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) add(new RoundedBoxGeometry(0.34, 0.2, 1.22, lite ? 1 : 2, 0.07), i % 2 ? 0xe9e6dc : 0xb8322a, side * 5.3, 0.1, -9.4 + i * 1.25);
  }

  // The canopy over the cars that are back already: a curved roof of ribbed sheets on thin posts.
  for (const z of [-8.5, -2.8, 2.9, 8.6]) {
    for (const x of [6.1, 11.7]) add(new THREE.CylinderGeometry(0.07, 0.09, 3.1, 10), 0x50545c, x, 1.55, z);
    add(new THREE.CylinderGeometry(0.05, 0.05, 5.7, 8).rotateZ(Math.PI / 2), 0x50545c, 8.9, 3.08, z);
  }
  const ribs = canvasTexture(64, 64, (c) => {
    c.fillStyle = '#4b2e73';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#5f3d8d';
    c.fillRect(0, 0, 30, 64);
    c.fillStyle = '#f2c230';
    c.fillRect(0, 58, 64, 6);
  });
  if (ribs) {
    keep(ribs);
    ribs.wrapS = THREE.RepeatWrapping;
    ribs.repeat.set(24, 1);
  }
  const radius = 4.6;
  const arc = 1.34;
  const roof = new THREE.Mesh(keep(new THREE.CylinderGeometry(radius, radius, 18.4, 14, 1, true, -arc / 2, arc)), keep(new THREE.MeshStandardMaterial({ map: ribs, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide })));
  // Its axis along the road, its crown up; the ribs run over the curve.
  roof.rotation.set(-Math.PI / 2, 0, 0);
  roof.position.set(8.9, 3.1 - radius * Math.cos(arc / 2), 0);
  const uv = roof.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  roof.castShadow = true;
  group.add(roof);

  // The sign one drives up to.
  for (const x of [-5.9, 5.9]) add(new THREE.CylinderGeometry(0.12, 0.15, 5.4, 12), 0x50545c, x, 2.7, -11);
  add(new RoundedBoxGeometry(12.2, 1.9, 0.18, 2, 0.08), 0x4b2e73, 0, 4.9, -11.06);
  const banner = canvasTexture(1024, 160, (c, width, height) => {
    c.fillStyle = '#4b2e73';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#f2c230';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.font = 'italic 900 112px system-ui, sans-serif';
    c.fillText(RENTAL_NAME, 36, 84, 360);
    c.fillStyle = '#ffffff';
    c.font = '800 54px system-ui, sans-serif';
    c.fillText('Retour des véhicules', 430, 56, 560);
    c.font = '600 34px system-ui, sans-serif';
    c.fillStyle = '#e4d8f2';
    c.fillText('We always find a scratch.', 430, 116, 560);
  });
  picture(banner, 11.8, 1.85, 0, 4.9, -10.95, { emissive: 0x222222 });

  // The counter's own sign, over the booth.
  const board = canvasTexture(384, 96, (c, width, height) => {
    c.fillStyle = '#f2c230';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#4b2e73';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'italic 900 58px system-ui, sans-serif';
    c.fillText(`${RENTAL_NAME} · LOCATION`, width / 2, 52, width - 24);
  });
  const small = picture(board, 2.8, 0.7, -6.75, 2.75, -3);
  if (small) small.rotation.y = Math.PI / 2;

  // The prop library's own: the booth and office, the cars back before this one, lamps, urns, barriers.
  const stand = (key: ModelKey, x: number, z: number, yaw: number, into: THREE.Group = still) => {
    const model = hasModel(key) ? instantiate(key) : null;
    if (!model) return;
    const placed = fitted(model, {}, yaw);
    placed.position.set(x, 0, z);
    shadowed(placed);
    into.add(placed);
  };
  stand('airport.boothGuard', -8.2, -3, Math.PI / 2);
  stand('airport.rentalOffice', -10.2, -10, Math.PI / 2);
  // Nose out from under the canopy.
  const parked = (key: ModelKey, x: number, z: number, yaw: number, colour: number) => {
    const car = new THREE.Group();
    stand(key, x, z, yaw, car);
    paintCar(car, colour, owned);
    still.add(car);
  };
  parked('airport.carSedan', 8.9, -6.2, Math.PI / 2, 0xb8322a);
  parked('airport.carHatch', 8.9, -0.4, Math.PI / 2, 0x2f6fb0);
  parked('airport.carSedan', 8.9, 5.6, Math.PI / 2, 0xe0a52c);
  parked('airport.carHatch', -9, 4.2, -Math.PI / 2, 0x2f7d5a);
  parked('airport.carSedan', -9, 7.6, -Math.PI / 2, 0x6d747c);
  for (const z of [-9.5, 9.5]) stand('airport.lampPost', -6.1, z, 0);
  stand('airport.lampPost', 6.1, 11, 0);
  for (const [x, z] of [[-6.3, -6.4], [-6.3, 0.4]] as const) stand('airport.planterUrn', x, z, 0);
  stand('airport.crowdBarrier', -6.2, 3, Math.PI / 2);
  for (const [x, z] of [[-4.9, -10.2], [4.9, -10.2], [-4.9, 10.4], [4.9, 10.4]] as const) stand('airport.trafficCone', x, z, 0);
  stand('airport.palmSlim', -11.6, 11.5, 0);
  stand('airport.palmSlim', 11.6, -12, 1.7);
  atlasPictures([still], lite ? 128 : 256);
  mergeStatic(group, [still]);
  return { group, dispose: () => owned.forEach((thing) => thing.dispose()) };
}

export function createSaturdayLook(course: BuiltCourse, options: { lite?: boolean } = {}): SaturdayLook {
  const group = new THREE.Group();
  group.name = 'saturday';
  const atVilla = course.id === 'villa';
  const luggage = createCases();
  // In the car: its own group, moved with it.
  const boot = new THREE.Group();
  group.add(boot);
  boot.add(luggage.boot);
  for (const art of luggage.cases.values()) group.add(art.root, art.label);
  const seats = atVilla ? pouffes() : null;
  if (seats) group.add(seats.group);
  let bay: ReturnType<typeof returnBayScene> | null = null;
  if (course.id === 'airport-road') {
    bay = returnBayScene(options.lite === true);
    const { center, halfExtents, rot } = course.finish;
    bay.group.position.set(center.x, center.y - halfExtents.y, center.z);
    bay.group.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    group.add(bay.group);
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

  return {
    group,
    frame({ cases, friends, self, car, vehicle }) {
      if (cases && vehicle && !glassDone) clearGlass(vehicle);
      boot.visible = car !== null;
      if (car) {
        boot.position.set(car.pos.x, car.pos.y, car.pos.z);
        boot.quaternion.set(car.rot.x, car.rot.y, car.rot.z, car.rot.w);
      }
      if (seats) seats.group.visible = cases !== null;
      const me = friends.find((friend) => friend.id === self);
      luggage.load(CHARACTER_IDS.filter((id) => cases?.[id] === 'car'));
      // The bay is 3 km down the road: not drawn until it is near.
      if (bay) bay.group.visible = !car || Math.hypot(car.pos.x - bay.group.position.x, car.pos.z - bay.group.position.z) < BAY_SEEN;
      for (const id of CHARACTER_IDS) {
        const { root, label } = luggage.cases.get(id)!;
        const at = cases?.[id];
        const holder = at === 'hand' ? friends.find((friend) => friend.id === id) : undefined;
        label.visible = false;
        root.visible = (at === 'bed' && atVilla) || holder !== undefined;
        if (holder) {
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
    },
    dispose() {
      luggage.dispose();
      seats?.dispose();
      bay?.dispose();
      for (const material of owned) material.dispose();
    },
  };
}
