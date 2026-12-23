import { ARRIVAL_WALL_BOXES, type Box, type BuiltCourse, type TimeOfDay } from '@lodgy/shared';
import * as THREE from 'three';
import { DECK_TOP, BACKDROPS, BACKDROP_SINK, FLAGS, FOUNTAIN, GARAGE_BAND, GARAGE_PARTS, PARAPET_COLOUR, PODIUM_COLOUR, RENTAL_SIGN, buildingOf, coverPieces, garageFit, landmarkAvoids, officeContainers, palmAvenue, terminalRoof, roofBlocks, HALL_WALL_COLOUR, type CoverKind } from './arrivalLayout';
import { createBackdrop } from './arrivalBackdrop';
import { createFaceMeshes } from './arrivalFacesMesh';
import { groupAvoids, groupItemsFor, groupPlacements, nearTerminal } from './arrivalGroups';
import { createGroundDetail } from './arrivalGround';
import { signsLit } from './arrivalLighting';
import { atlasPictures, flattenPictures, mergeStatic } from './mergeStatic';
import { PROP_BUDGET, dressMap, groundYAt } from './dressMap';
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
  update(camera: { x: number; y?: number; z: number }, player?: { x: number; y: number; z: number }): void;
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

// The clutter, roadside props, wall signs and crowd of the district, dressed by the rules. The terminal and its apron are furnished by hand: the rules leave them alone.
export function placementsOf(course: BuiltCourse, phone: boolean) {
  const groups = groupPlacements(course, phone);
  const dressed = dressMap(course, 'airport', ARRIVAL_SEED, { phone, avoid: [...landmarkAvoids(course), ...groupAvoids()], dense: nearTerminal, reserve: groupItemsFor(phone).length });
  return [...dressed, ...groups].filter(outOfTheTerminal);
}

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
  const plain = course.walls.filter((box) => !covered.has(box) && !isOffice(box) && !inTerminal.has(box));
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
    // Seen from the forecourt only its underside and rim show, and they are black in the shade: a soft glow keeps the metal readable.
    roof.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) (material as THREE.MeshStandardMaterial).emissive?.set(0x3a4654);
    });
    roofParts.push(roof);
  }
  // The car park: the garage model, its second-floor slab the deck, cut to the band from just under the deck to the parapet.
  const park = buildingOf('carPark');
  if (hasModel('airport.garage')) {
    const probe = instantiate('airport.garage')!;
    const { scaleY, offsetY } = garageFit();
    const height = new THREE.Box3().setFromObject(probe).getSize(new THREE.Vector3()).y;
    const garage = modelAt('airport.garage', park.center.x, offsetY, park.center.z, { x: park.size.x, y: height * scaleY, z: park.size.z });
    if (garage) {
      garage.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh && !GARAGE_PARTS.includes(mesh.name)) mesh.visible = false;
      });
      group.add(clippedTo(garage, [new THREE.Plane(new THREE.Vector3(0, 1, 0), -GARAGE_BAND.from), new THREE.Plane(new THREE.Vector3(0, -1, 0), GARAGE_BAND.to)]));
    }
  }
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
      if (model) group.add(model);
    }
  }

  // The landmarks by hand: the fountain on the forecourt, flags at the exit and the stop, the palm avenue.
  const fountain = modelAt('airport.fountain', FOUNTAIN.x, groundYAt(course, FOUNTAIN.x, FOUNTAIN.z) ?? 0, FOUNTAIN.z, {});
  if (fountain) group.add(fountain);
  for (const f of FLAGS) {
    const flag = modelAt('airport.flagPole', f.x, groundYAt(course, f.x, f.z) ?? 0, f.z, {});
    if (flag) group.add(flag);
  }
  const palms = ['airport.palmTall', 'airport.palmSlim', 'airport.palmPair'] as const;
  palmAvenue(course).forEach((p, i) => {
    if (!outOfTheTerminal(p)) return;
    const palm = modelAt(palms[i % palms.length]!, p.x, groundYAt(course, p.x, p.z) ?? 0, p.z, {}, i * 2.1);
    if (palm) group.add(palm);
  });

  // Two big buildings beyond the boundary walls.
  for (const b of BACKDROPS) {
    const backdrop = modelAt(b.key, b.x, -BACKDROP_SINK, b.z, b.size);
    if (!backdrop) continue;
    // Far off, and a hundred little pictures otherwise.
    flattenPictures([backdrop]);
    group.add(backdrop);
  }

  const budget = phone ? PROP_BUDGET.phone : PROP_BUDGET.desktop;
  const placements = placementsOf(course, phone);
  const props = createPropLayer(group, placements, MODEL_MANIFEST, { drawDistance: budget.drawDistance, shadows });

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
  group.add(createFaceMeshes(course, { phone, lit: signsLit(options.timeOfDay, phone) }).group);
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
  return {
    group,
    props,
    terminal,
    update: (camera, player) => {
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
