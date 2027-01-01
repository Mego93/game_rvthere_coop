import { ARRIVAL_WALL_BOXES, type Box, type BuiltCourse, type TimeOfDay, type Weather } from '@lodgy/shared';
import * as THREE from 'three';
import { DECK_TOP, BACKDROPS, BACKDROP_SINK, PARAPET_COLOUR, PODIUM_COLOUR, RENTAL_SIGN, buildingOf, coverPieces, officeContainers, terminalRoof, roofBlocks, HALL_WALL_COLOUR, type CoverKind } from './arrivalLayout';
import { createBackdrop } from './arrivalBackdrop';
import { createFaceMeshes } from './arrivalFacesMesh';
import { groupPlacements } from './arrivalGroups';
import { CAR_PAINTS, createDeck, createDepot, createGardens } from './arrivalYards';
import { OCHRE, createStreet, streetBoxes, streetPlacements } from './arrivalStreet';
import { createGroundDetail } from './arrivalGround';
import { signsLit, sunShines } from './arrivalLighting';
import { atlasPictures, flattenPictures, mergeStatic } from './mergeStatic';
import { PROP_BUDGET } from './dressMap';
import { mergeBoxes, toGeometry } from './groundMerge';
import type { SceneOptions } from './groundTextures';
import { MODEL_MANIFEST } from './modelManifest';
import { fitted, hasModel, instantiate, shadowed, type FitSize } from './models';
import { createPropLayer, type PropLayer } from './propLayer';
import { textSignTexture } from './signTexture';
import { loadTerminalAssets } from './terminal/terminalAssets';
import { createTerminal, type Terminal } from './terminal/terminalScene';
import { sees, zoneAt } from './terminal/terminalZones';

export interface ArrivalScene {
  group: THREE.Group;
  // Each frame: hides the dressing beyond the draw distance of the camera, what the camera's zone cannot see, and the hall's roof while the camera is over the hall inside it.
  update(camera: { x: number; y?: number; z: number }, player?: { x: number; y: number; z: number }, weather?: Weather): void;
  props: PropLayer | null;
  terminal: Terminal;
  dispose(): void;
}

export const ARRIVAL_SEED = 4301;
const PROP_SQUARE = 128;
// The side of a picture on the sheet the district's models share.
const SHEET_CELL = { desktop: 256, phone: 128 };

export interface ArrivalSceneOptions extends SceneOptions {
  // The room's time of day: the signs and the lamps are lit at dusk and at night on a desktop.
  timeOfDay?: TimeOfDay;
}

const solid = (colour: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color: colour, roughness, metalness: 0 });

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

function wallMesh(boxes: readonly Box[], colour: number): THREE.Mesh | null {
  const merged = mergeBoxes(boxes, undefined, true);
  if (!merged) return null;
  const mesh = new THREE.Mesh(toGeometry(merged), solid(colour));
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

// One car's body in its own colour; the other copies keep theirs.
function paintBody(car: THREE.Object3D, colour: number): void {
  car.traverse((object) => {
    const mesh = object as THREE.Mesh;
    const material = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (!mesh.isMesh || material?.name !== 'Chassis') return;
    const painted = Object.assign(material.clone(), { color: new THREE.Color().setHex(colour, THREE.SRGBColorSpace) });
    painted.userData = { ...painted.userData, shared: false };
    mesh.material = painted;
  });
}

const PHONE_CAR_DISTANCE = 60;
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
  const hall = wallMesh(plain.filter((box) => box.halfExtents.y > 1), HALL_WALL_COLOUR);
  if (hall) (hall.material as THREE.MeshStandardMaterial).emissive.set(0x2c2c2c);
  const parapets = wallMesh(plain.filter((box) => box.halfExtents.y <= 1 && onDeck(box)), PARAPET_COLOUR);
  const fences = wallMesh(plain.filter((box) => box.halfExtents.y <= 1 && !onDeck(box)), FENCE);
  for (const mesh of [hall, parapets, fences]) if (mesh) group.add(mesh);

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
  const park = buildingOf('carPark');
  group.add(createDeck(course, { flat: options.flat === true }));
  // The deck's sides as a podium of light concrete.
  const podium = new THREE.Mesh(new THREE.BoxGeometry(park.size.x + 0.04, DECK_TOP - 0.04, park.size.z + 0.04), solid(PODIUM_COLOUR));
  podium.position.set(park.center.x, (DECK_TOP - 0.04) / 2 - 0.02, park.center.z);
  podium.receiveShadow = true;
  podium.castShadow = true;
  group.add(podium);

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
  for (const { kind, box } of cover) {
    const { key, yaw } = COVER_FIT[kind];
    const base = box.center.y - box.halfExtents.y;
    const w = box.halfExtents.x * 2;
    const h = box.halfExtents.y * 2;
    const d = box.halfExtents.z * 2;
    const parts = kind === 'planter' ? 3 : kind === 'desk' ? 2 : 1;
    for (let i = 0; i < parts; i++) {
      const x = box.center.x - w / 2 + ((i + 0.5) * w) / parts;
      const model = modelAt(key, x, base, box.center.z, { x: w / parts, y: h, z: d }, yaw);
      if (model && (kind === 'sedan' || kind === 'hatch')) paintBody(model, CAR_PAINTS[(painted++ * 5 + 1) % CAR_PAINTS.length]!);
      if (model) group.add(model);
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

  const budget = phone ? PROP_BUDGET.phone : PROP_BUDGET.desktop;
  paintOchre();
  const placements = placementsOf(course);
  group.add(createStreet(course, { shadows, parapets: plain.filter((box) => box.halfExtents.y <= 1 && onDeck(box)) }));
  group.add(createGardens(course, { flat: options.flat === true }));
  // A phone leaves the far cars out.
  const near: Record<string, number> = phone ? { 'airport.carSedan': PHONE_CAR_DISTANCE, 'airport.carHatch': PHONE_CAR_DISTANCE } : {};
  const props = createPropLayer(group, placements, MODEL_MANIFEST, { drawDistance: budget.drawDistance, near, shadows });

  // The district's models put their pictures on one sheet, so that different models are drawn together.
  const standing = group.children.filter((child) => (child as THREE.Group).isGroup && !roofParts.includes(child) && child !== props.group);
  atlasPictures([...standing, props.group], phone ? SHEET_CELL.phone : SHEET_CELL.desktop);
  mergeStatic(group, standing);

  // The glass roof is hundreds of parts in one look: few meshes too, hidden with the roof.
  flattenPictures(roofParts);
  roofParts.push(...mergeStatic(group, [...roofParts]));

  // The clutter's flat-coloured parts put together by square of the map; each square is left out past the draw distance.
  const squares = mergeStatic(props.group, [props.group], PROP_SQUARE);
  for (const mesh of squares) {
    mesh.geometry.computeBoundingSphere();
    // Clutter's shadows would draw every square a second time for very little.
    mesh.castShadow = false;
  }

  // The distant mountains, skyline and minarets.
  group.add(createBackdrop(ARRIVAL_SEED, phone).group);

  // The paving, the painted ground, the kerbs and the contact shadows (phones), then the faces of the buildings.
  group.add(createGroundDetail(course, { phone, flat: options.flat === true, seed: ARRIVAL_SEED, placements }).group);
  const faces = createFaceMeshes(course, { phone, lit: signsLit(options.timeOfDay, phone) });
  group.add(faces.group);
  // Everything so far is out of doors and is left out where the camera cannot see out. Lights stay: hiding one rebuilds every shader.
  const outdoors: THREE.Object3D[] = [];
  const collect = (object: THREE.Object3D) => {
    let lit = false;
    object.traverse((child) => (lit ||= (child as THREE.Light).isLight === true));
    if (!lit) outdoors.push(object);
    else for (const child of object.children) collect(child);
  };
  for (const child of group.children) collect(child);

  const casters: THREE.Object3D[] = [];
  for (const part of outdoors) part.traverse((object) => object.castShadow && casters.push(object));

  const terminal = createTerminal({ lite: phone });
  group.add(terminal.group);
  if (typeof window !== 'undefined') void loadTerminalAssets().then((assets) => terminal.build(assets));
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

  return {
    group,
    props,
    terminal,
    update: (camera, player, weather = 'clear') => {
      setSun(sunShines(time, weather));
      props.update(camera);
      for (const mesh of squares) {
        const sphere = mesh.geometry.boundingSphere!;
        mesh.visible = Math.hypot(sphere.center.x - camera.x, sphere.center.z - camera.z) - sphere.radius <= budget.drawDistance;
      }
      terminal.update(camera, player);
      const seen = camera.y === undefined || camera.y > 8 || sees(zoneAt(camera.x, camera.y, camera.z), 'outside');
      for (const part of outdoors) part.visible = seen;
      // Under the roof nobody sees the sun's shadows outside, and drawing them costs as much as the models.
      const open = camera.y === undefined || camera.y > 8 || ['outside', 'apron'].includes(zoneAt(camera.x, camera.y, camera.z));
      for (const part of casters) part.castShadow = open;
      // The kerbside clutter is not made out through the glass, and costs hundreds of draws.
      if (camera.y !== undefined) props.group.visible = camera.y > 8 || zoneAt(camera.x, camera.y, camera.z) === 'outside';
      const shown = camera.y === undefined || !roofBlocks({ x: camera.x, y: camera.y, z: camera.z });
      for (const part of roofParts) part.visible = seen && shown;
    },
    dispose: () => {
      terminal.dispose();
      for (const mesh of squares) mesh.geometry.dispose();
      props.dispose();
    },
  };
}
