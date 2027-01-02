import { ARRIVAL_WALL_BOXES, type Box, type BuiltCourse, type TimeOfDay, type Weather } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DECK_TOP, BACKDROPS, BACKDROP_SINK, PARAPET_COLOUR, PODIUM_COLOUR, RENTAL_SIGN, buildingOf, coverPieces, officeContainers, terminalRoof, roofBlocks, HALL_WALL_COLOUR, type CoverKind } from './arrivalLayout';
import { createBackdrop } from './arrivalBackdrop';
import { createFaceMeshes } from './arrivalFacesMesh';
import { groupPlacements } from './arrivalGroups';
import { CAR_PAINTS, createDeck, createDepot, createGardens } from './arrivalYards';
import { OCHRE, createStreet, streetBoxes, streetPlacements } from './arrivalStreet';
import { createGroundDetail } from './arrivalGround';
import { signsLit, sunShines } from './arrivalLighting';
import { flattenPictures, mergeStatic } from './mergeStatic';
import { Gaze, type DetailSteps } from './arrivalDetail';
import { loadLightPack, type LightPack } from './arrivalLight';
import { pourOutdoors, type Outdoors, type Standing } from './arrivalOutdoors';
import type { PropPlacement } from './dressMap';
import { mergeBoxes, toGeometry } from './groundMerge';
import type { SceneOptions } from './groundTextures';
import { MODEL_MANIFEST } from './modelManifest';
import { fitted, hasModel, instantiate, shadowed, type FitSize } from './models';
import { textSignTexture } from './signTexture';
import { loadTerminalAssets } from './terminal/terminalAssets';
import { createTerminal, type Terminal } from './terminal/terminalScene';
import { inSight, sightFrom, type Bounds } from './terminal/terminalSight';
import { zoneAt } from './terminal/terminalZones';

export interface ArrivalScene {
  group: THREE.Group;
  // Each frame: draws what is far off more simply, leaves out what the camera cannot see through the terminal's openings, and hides the hall's roof while the camera is over the hall inside it.
  update(camera: { x: number; y?: number; z: number }, player?: { x: number; y: number; z: number }, weather?: Weather): void;
  // The cars, the palms, the luggage and the other things outside; null until their simpler versions are in.
  outdoors: Outdoors | null;
  terminal: Terminal;
  dispose(): void;
}

export const ARRIVAL_SEED = 4301;
// How big a thing outside looks (its radius over its distance) when it is drawn in full, in between, and at all.
export const OUTDOOR_STEPS: Record<'phone' | 'desktop', DetailSteps> = { phone: { full: 0.2, mid: 0.045, gone: 0.006 }, desktop: { full: 0.12, mid: 0.028, gone: 0.003 } };

export interface ArrivalSceneOptions extends SceneOptions {
  // The room's time of day: the signs and the lamps are lit at dusk and at night on a desktop.
  timeOfDay?: TimeOfDay;
}

const FENCE = 0x4f5a63;
const SIGN_RED = '#b8322a';

// A model of the manifest fitted to a box and set on the ground at x, y, z; null when it did not load.
function modelAt(key: keyof typeof MODEL_MANIFEST, x: number, y: number, z: number, size: FitSize, yaw = 0): THREE.Group | null {
  if (!hasModel(key)) return null;
  const model = instantiate(key);
  if (!model) return null;
  const root = fitted(model, size, yaw);
  root.position.set(x, y, z);
  return shadowed(root);
}

// The materials of a model copied with clipping planes: the copies are this scene's own, the originals stay as they are.
function clippedTo<T extends THREE.Object3D>(root: T, planes: THREE.Plane[]): T {
  const copies = new Map<THREE.Material, THREE.Material>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const clip = (material: THREE.Material) => {
      const found = copies.get(material);
      if (found) return found;
      const copy = material.clone();
      copies.set(material, copy);
      copy.clippingPlanes = planes;
      copy.clipShadows = true;
      copy.userData = { ...copy.userData, shared: false };
      return copy;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clip) : clip(mesh.material);
  });
  return root;
}

// The plain walls of one finish as one mesh, each lot in its colour.
function wallMesh(lots: readonly { boxes: readonly Box[]; colour: number }[]): THREE.Mesh | null {
  const parts = lots.flatMap(({ boxes, colour }) => {
    const merged = mergeBoxes(boxes, undefined, true);
    if (!merged) return [];
    const geometry = toGeometry(merged);
    const { r, g, b } = new THREE.Color(colour);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
    return [geometry];
  });
  if (parts.length === 0) return null;
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
  for (const part of parts) part.dispose();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const COVER_FIT: Record<CoverKind, { key: keyof typeof MODEL_MANIFEST; yaw: number }> = {
  planter: { key: 'airport.planterUrn', yaw: 0 },
  desk: { key: 'airport.guardBooth', yaw: 0 },
  taxi: { key: 'airport.taxi', yaw: Math.PI / 2 },
  sedan: { key: 'airport.carSedan', yaw: Math.PI / 2 },
  hatch: { key: 'airport.carHatch', yaw: -Math.PI / 2 },
  minibus: { key: 'airport.minibus', yaw: -Math.PI / 2 },
};

const outOfTheTerminal = (p: { x: number; y?: number; z: number }) => zoneAt(p.x, (p.y ?? 0) + 1, p.z) === 'outside';

// What stands outside, all placed by hand: the street's solid things and the small goods between them.
export function placementsOf(course: BuiltCourse) {
  return [...streetPlacements(course), ...groupPlacements(course)].filter(outOfTheTerminal);
}

const UP = new THREE.Vector3(0, 1, 0);

// Clutter casts no shadow: it would all be drawn a second time for very little.
export function standingOf(placements: readonly PropPlacement[]): Standing[] {
  return placements.map((p) => {
    const [sx, sy, sz] = p.stretch ?? [1, 1, 1];
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(UP, p.yaw), new THREE.Vector3(p.scale * sx, p.scale * sy, p.scale * sz));
    return { key: p.key, matrix, paint: p.paint };
  });
}

// The taxis of Marrakech are ochre: the model's paint is turned once, for every copy.
function paintOchre(): void {
  const probe = hasModel('airport.taxiYellow') ? instantiate('airport.taxiYellow') : null;
  probe?.traverse((object) => {
    const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!material?.color || material.userData.ochre) return;
    material.userData.ochre = true;
    material.color.lerp(new THREE.Color(OCHRE), 0.45);
  });
}

// The white canopy's own soft light, with the sun and without.
const ROOF_GLOW = { sun: 0x56585a, dim: 0x1c1d1f };

// The airport district the friends arrive at, drawn over the shared course's boxes: the plain walls inside, the painted ground and the building faces, the terminal, the car park and the rental office as models, a real model on every cover box, the fountain, flags and palms by hand, and the rest dressed by the rules of dressMap. Purely visual; the shared course owns every collision.
export function createArrivalScene(course: BuiltCourse, options: ArrivalSceneOptions = {}): ArrivalScene {
  const group = new THREE.Group();
  const phone = options.lite === true || options.flat === true;
  const shadows = !phone;

  // Plain walls: every wall box outside the terminal that no model stands on. The tall ones are the boundary, the low ones the lane's pen and the deck's parapet.
  // The terminal's own furniture is the terminal scene's, even where a box has a cover's size.
  const inTerminal = new Set<Box>(Object.values(ARRIVAL_WALL_BOXES).flat());
  const cover = coverPieces(course).filter((p) => !inTerminal.has(p.box));
  const covered = new Set<Box>(cover.map((p) => p.box));
  const office = buildingOf('rentalOffice');
  const isOffice = (box: Box) => box.center.x === office.center.x && box.center.z === office.center.z;
  const street = streetBoxes(course);
  const plain = course.walls.filter((box) => !covered.has(box) && !isOffice(box) && !inTerminal.has(box) && !street.has(box));
  const onDeck = (box: Box) => box.center.y - box.halfExtents.y > 1;
  const hall = wallMesh([{ boxes: plain.filter((box) => box.halfExtents.y > 1), colour: HALL_WALL_COLOUR }]);
  if (hall) (hall.material as THREE.MeshStandardMaterial).emissive.set(0x2c2c2c);
  const park = buildingOf('carPark');
  const low = wallMesh([
    { boxes: plain.filter((box) => box.halfExtents.y <= 1 && onDeck(box)), colour: PARAPET_COLOUR },
    { boxes: plain.filter((box) => box.halfExtents.y <= 1 && !onDeck(box)), colour: FENCE },
    // The deck's sides as a podium of light concrete.
    { boxes: [{ center: { x: park.center.x, y: (DECK_TOP - 0.04) / 2 - 0.02, z: park.center.z }, halfExtents: { x: park.size.x / 2 + 0.02, y: (DECK_TOP - 0.04) / 2, z: park.size.z / 2 + 0.02 }, rot: { x: 0, y: 0, z: 0, w: 1 } }], colour: PODIUM_COLOUR },
  ]);
  for (const mesh of [hall, low]) if (mesh) group.add(mesh);

  // The main terminal: the concourse model's glass roof over the terminal's walls, its legs cut away.
  const fit = terminalRoof();
  const roofParts: THREE.Object3D[] = [];
  const roof = hasModel('airport.concourse') ? modelAt('airport.concourse', fit.center.x, fit.lift, fit.center.z, fit.size) : null;
  if (roof) {
    group.add(clippedTo(roof, [new THREE.Plane(new THREE.Vector3(0, 1, 0), -fit.clipY)]));
    // A white canopy: seen from the forecourt only its underside and rim show, and a soft glow keeps them white in the shade.
    roof.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const material of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
        material.map = null;
        material.color?.setHex(0xeeece6);
        material.emissive?.set(ROOF_GLOW.sun);
      }
    });
    roofParts.push(roof);
  }
  // The car park's deck: its own old asphalt, painted by the ground's marks.
  group.add(createDeck(course, { flat: options.flat === true }));
  // The rental office: shipping containers over its box, and the sign facing the stop.
  for (const c of officeContainers()) {
    const container = modelAt('airport.rentalOffice', c.x, c.y, c.z, c.size);
    if (container) group.add(container);
  }
  const sign = textSignTexture(RENTAL_SIGN.text, { width: 1024, height: 190, background: SIGN_RED, foreground: '#ffffff', border: '#ffffff' });
  if (sign) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(RENTAL_SIGN.width, RENTAL_SIGN.height), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false }));
    plane.position.set(office.center.x, RENTAL_SIGN.y, office.center.z + office.size.z / 2 + 0.08);
    group.add(plane);
  }

  // A real model on every cover box, matched by size: three urns along a planter, two booths along a desk, one vehicle on each car box.
  let painted = 0;
  const things: Standing[] = [];
  for (const { kind, box } of cover) {
    const { key, yaw } = COVER_FIT[kind];
    const base = box.center.y - box.halfExtents.y;
    const w = box.halfExtents.x * 2;
    const h = box.halfExtents.y * 2;
    const d = box.halfExtents.z * 2;
    const parts = kind === 'planter' ? 3 : kind === 'desk' ? 2 : 1;
    for (let i = 0; i < parts; i++) {
      const model = hasModel(key) ? instantiate(key) : null;
      if (!model) continue;
      const root = fitted(model, { x: w / parts, y: h, z: d }, yaw);
      root.position.set(box.center.x - w / 2 + ((i + 0.5) * w) / parts, base, box.center.z);
      root.updateMatrixWorld(true);
      things.push({ key, matrix: model.matrixWorld, shadow: shadows, ...(kind === 'sedan' || kind === 'hatch' ? { paint: CAR_PAINTS[(painted++ * 5 + 1) % CAR_PAINTS.length]! } : {}) });
    }
  }

  // Two big buildings beyond the boundary walls.
  group.add(createDepot());
  for (const b of BACKDROPS.filter((q) => q.key !== 'airport.shop')) {
    const backdrop = modelAt(b.key, b.x, -BACKDROP_SINK, b.z, b.size);
    if (!backdrop) continue;
    // Far off, and a hundred little pictures otherwise.
    flattenPictures([backdrop]);
    group.add(backdrop);
  }

  paintOchre();
  const placements = placementsOf(course);
  group.add(createStreet(course, { shadows, parapets: plain.filter((box) => box.halfExtents.y <= 1 && onDeck(box)) }));
  group.add(createGardens(course, { flat: options.flat === true }));
  things.push(...standingOf(placements));

  const standing = group.children.filter((child) => (child as THREE.Group).isGroup && !roofParts.includes(child));
  mergeStatic(group, standing);

  // The glass roof is hundreds of parts in one look: few meshes too, hidden with the roof.
  flattenPictures(roofParts);
  roofParts.push(...mergeStatic(group, [...roofParts]));

  // The distant mountains, skyline and minarets.
  group.add(createBackdrop(ARRIVAL_SEED, phone).group);

  // The paving, the painted ground, the kerbs and the contact shadows (phones), then the faces of the buildings.
  group.add(createGroundDetail(course, { phone, flat: options.flat === true, seed: ARRIVAL_SEED, placements }).group);
  const faces = createFaceMeshes(course, { phone, lit: signsLit(options.timeOfDay, phone) });
  group.add(faces.group);
  // Everything so far is out of doors and is left out where the camera cannot see out. Lights stay: hiding one rebuilds every shader.
  const land: THREE.Object3D[] = [];
  const collect = (object: THREE.Object3D) => {
    let lit = false;
    object.traverse((child) => (lit ||= (child as THREE.Light).isLight === true));
    if (!lit) land.push(object);
    else for (const child of object.children) collect(child);
  };
  for (const child of group.children) collect(child);

  const casters: THREE.Object3D[] = [];
  for (const part of land) part.traverse((object) => object.castShadow && casters.push(object));
  const extents: Bounds[] = land.map((part) => new THREE.Box3().setFromObject(part));

  // Without shadows, what is behind the camera need not be drawn.
  const gaze = shadows ? undefined : new Gaze();
  const terminal = createTerminal({ lite: phone, gaze });
  group.add(terminal.group);
  const canopy: THREE.MeshStandardMaterial[] = [];
  for (const part of roofParts) {
    part.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) canopy.push(...([mesh.material].flat() as THREE.MeshStandardMaterial[]));
    });
  }
  let sun = true;
  const setSun = (shines: boolean) => {
    if (shines === sun) return;
    sun = shines;
    terminal.setSun(shines);
    faces.setSun(shines);
    for (const material of canopy) material.emissive?.set(shines ? ROOF_GLOW.sun : ROOF_GLOW.dim);
  };
  const time = options.timeOfDay ?? 'midday';
  setSun(sunShines(time, 'clear'));

  let outdoors: Outdoors | null = null;
  let disposed = false;
  let last: Parameters<ArrivalScene['update']> | null = null;
  const pour = (light: LightPack | null) => {
    outdoors = pourOutdoors(things, { phone, light });
    for (const mesh of outdoors.meshes) {
      mesh.gaze = gaze ?? null;
      group.add(mesh);
    }
    casters.push(...outdoors.meshes.filter((mesh) => mesh.castShadow));
    if (last) update(...last);
  };
  // The things outside wait for their simpler versions, so that they are poured once only.
  if (typeof window === 'undefined') pour(null);
  else {
    const furniture = loadTerminalAssets();
    void loadLightPack().then((light) => {
      if (disposed) return;
      pour(light);
      // A frame is drawn between the two.
      setTimeout(() => void furniture.then((assets) => terminal.build(assets, light)));
    });
  }

  const update: ArrivalScene['update'] = (camera, player, weather = 'clear') => {
    last = [camera, player, weather];
    setSun(sunShines(time, weather));
    gaze?.follow();
    terminal.update(camera, player);
    const eye = { x: camera.x, y: camera.y ?? 2, z: camera.z };
    const zone = zoneAt(eye.x, eye.y, eye.z);
    const sight = sightFrom(eye);
    const high = eye.y > 8;
    const seen = (bounds: Bounds) => inSight(sight, 'outside', bounds) || inSight(sight, 'apron', bounds);
    land.forEach((part, i) => (part.visible = high || seen(extents[i]!)));
    // Under the roof nobody sees the sun's shadows outside, and drawing them costs as much as the models.
    const open = high || zone === 'outside' || zone === 'apron';
    for (const part of casters) part.castShadow = open;
    if (outdoors) {
      outdoors.pieces.choose(eye, OUTDOOR_STEPS[phone ? 'phone' : 'desktop'], (_, bounds) => gaze?.sees(eye, bounds) !== false && (high || seen(bounds)));
      for (const mesh of outdoors.meshes) mesh.refresh();
    }
    const shown = camera.y === undefined || !roofBlocks({ x: camera.x, y: camera.y, z: camera.z });
    for (const part of roofParts) part.visible &&= shown;
  };
  return {
    group,
    get outdoors() {
      return outdoors;
    },
    terminal,
    update,
    dispose: () => {
      disposed = true;
      terminal.dispose();
      for (const mesh of outdoors?.meshes ?? []) mesh.geometry.dispose();
    },
  };
}
