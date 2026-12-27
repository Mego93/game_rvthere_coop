import { ANCHOR_HEIGHT, ROCK_HALF, SHOP_COUNTER_HALF, STOP_POST_HEIGHT, type Box, type BuiltCourse, type ServiceStop, type Surface, surfaceYAt, getCourseDef } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fitted, hasModel, instantiate, shadowed, type FitSize } from './models';
import { createGroundPatchMeshes } from './groundPatchMesh';
import { groupBySurface, mergeBoxes, toGeometry } from './groundMerge';
import { groundTexture, SURFACE_TEXTURE, tinted, type SceneOptions } from './groundTextures';
import { createSouleymanMeshes, souleymanPlacements } from './souleyman';
import { bridgeParts, createBridgeMeshes } from './bridgeMesh';
import { STOP_BUILDING, stopBuildingOffset } from './stopBuilding';
import { createTerrainMesh } from './terrain';
import { createWaterMeshes } from './water';

const SURFACE_COLOURS: Record<Surface, number> = {
  road: 0x8a7f72,
  gravel: 0xa39a8c,
  riverbed: 0x7d8a8f,
  sand: 0xd9b77a,
  mud: 0x4a3a2a,
  dirt: 0xa5683a,
};

// The riverbed texture darkened to the flat colour.
const MUD_TINT = 0x4a3a2a;

function boxMesh(box: Box, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(box.halfExtents.x * 2, box.halfExtents.y * 2, box.halfExtents.z * 2),
    material,
  );
  mesh.position.set(box.center.x, box.center.y, box.center.z);
  mesh.quaternion.set(box.rot.x, box.rot.y, box.rot.z, box.rot.w);
  mesh.receiveShadow = true;
  return mesh;
}

const solid = (colour: number) => new THREE.MeshStandardMaterial({ color: colour, flatShading: true, roughness: 1, metalness: 0 });
// A surface with its texture, or its flat colour when the texture did not load.
export function groundMaterial(surface: Surface, { lite = false, flat = false, tint, ground }: SceneOptions): THREE.MeshStandardMaterial {
  if (ground && (surface === 'sand' || surface === 'gravel' || surface === 'dirt')) return ground.apply(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }));
  const set = SURFACE_TEXTURE[surface];
  const map = flat ? null : groundTexture(set, 'diffuse');
  // On the race stages the sky's light would wash the asphalt blue.
  const warm = ground && (surface === 'road' || surface === 'riverbed') && map;
  if (warm) return new THREE.MeshStandardMaterial({ color: 0xf6e9d8, map, normalMap: lite ? null : groundTexture(set, 'normal'), roughness: 1, metalness: 0, envMapIntensity: 0.3 });
  // Mud lies 1 cm above the road: the offset keeps it from z-fighting with the road far away.
  // The road and the mud keep their colour; the land beside the road takes the theme's tint.
  const land = surface === 'gravel' || surface === 'sand' || surface === 'dirt' ? tint : undefined;
  const offset = surface === 'mud' ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } : {};
  if (!map) return new THREE.MeshStandardMaterial({ color: tinted(SURFACE_COLOURS[surface], land), roughness: 1, metalness: 0, ...offset });
  map.anisotropy = lite ? 1 : 4;
  return new THREE.MeshStandardMaterial({ color: surface === 'mud' ? MUD_TINT : tinted(0xffffff, land), map, normalMap: lite ? null : groundTexture(set, 'normal'), roughness: 1, metalness: 0, ...offset });
}

// Rammed earth, or the flat colour when its texture did not load.
export function wallMaterial({ lite = false, flat = false }: SceneOptions): THREE.MeshStandardMaterial {
  const map = flat ? null : groundTexture('red-earth', 'diffuse');
  if (!map) return solid(0xc98a5a);
  // The texture is dark: a tint above 1 brings it back to the ochre of a plastered wall.
  return new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(2.4, 2.7, 3.2), map, normalMap: lite ? null : groundTexture('red-earth', 'normal'), normalScale: new THREE.Vector2(0.3, 0.3), roughness: 1, metalness: 0 });
}

function mergedMesh(boxes: readonly Box[], material: THREE.Material, bottom: boolean, part: 'all' | 'top' | 'sides' = 'all', ramps = false): THREE.Mesh | null {
  const merged = mergeBoxes(boxes, undefined, bottom, part, ramps);
  if (!merged) return null;
  const mesh = new THREE.Mesh(toGeometry(merged), material);
  mesh.receiveShadow = true;
  return mesh;
}

// A shared model fitted to a box and set on the ground at x, y, z; null when the model did not load.
function modelAt(key: string, x: number, y: number, z: number, size: FitSize, yaw = 0): THREE.Group | null {
  if (!hasModel(key)) return null;
  const model = instantiate(key);
  if (!model) return null;
  const root = fitted(model, size, yaw);
  root.position.set(x, y, z);
  return shadowed(root);
}

// The building of a stop, in the zone's frame: x across the road (outwards), z along it. Purely visual.
function stopScenery(stop: ServiceStop): THREE.Group | null {
  const key = stop.kind === 'fuel' ? 'stop.fuel' : 'stop.garage';
  const zone = stop.zone;
  const rot = new THREE.Quaternion(zone.rot.x, zone.rot.y, zone.rot.z, zone.rot.w);
  const { side, x: offset } = stopBuildingOffset(stop);
  const ground = stop.operatePoint.y;
  const facing = -side * Math.PI / 2;
  const group = new THREE.Group();
  const building = modelAt(key, offset, 0, 0, { x: STOP_BUILDING.depth, y: STOP_BUILDING.height, z: STOP_BUILDING.width }, facing);
  if (!building) return null;
  group.add(building);
  group.position.set(zone.center.x, ground, zone.center.z);
  group.quaternion.copy(rot);
  return group;
}

// m, the height of the glow that rises from a pad's rim, so that it shows from far down the road.
const GLOW_HEIGHT = 1.6;

// A zone marked on the ground instead of boxed in: a faint disc, a ring and a low glow, each draped over the ground.
function groundPad(course: BuiltCourse, zone: Box, colour: number, floor: number): THREE.Group {
  const turn = new THREE.Quaternion(zone.rot.x, zone.rot.y, zone.rot.z, zone.rot.w);
  const at = new THREE.Vector3();
  // A geometry on the unit circle, stretched to the zone and set on the ground; `rise` m above it.
  const drape = (geometry: THREE.BufferGeometry, rise: (i: number) => number) => {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      at.set(position.getX(i) * zone.halfExtents.x, 0, position.getZ(i) * zone.halfExtents.z).applyQuaternion(turn);
      const x = zone.center.x + at.x;
      const z = zone.center.z + at.z;
      position.setXYZ(i, x, (surfaceYAt(course, x, z) ?? floor) + rise(i), z);
    }
    return geometry;
  };
  // One mesh and so one draw call: the opacity of each part is in its vertices.
  const faded = (geometry: THREE.BufferGeometry, alpha: (i: number) => number) => {
    const colours = new Float32Array(geometry.getAttribute('position').count * 4).fill(1);
    for (let i = 0; i < colours.length / 4; i++) colours[i * 4 + 3] = alpha(i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
    return geometry;
  };
  const flat = (inner: number, outer: number, rings: number, opacity: number) => faded(drape(new THREE.RingGeometry(inner, outer, 64, rings).rotateX(-Math.PI / 2), () => 0.06), () => opacity);

  const wall = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, 0.5, 0);
  const up = wall.getAttribute('position');
  const high = Array.from({ length: up.count }, (_, i) => up.getY(i));
  const glow = faded(drape(wall, (i) => 0.05 + high[i]! * GLOW_HEIGHT), (i) => (high[i]! > 0.5 ? 0 : 0.5));

  const parts = [flat(0, 0.82, 4, 0.14), flat(0.82, 1, 1, 0.8), glow];
  const material = new THREE.MeshBasicMaterial({ color: colour, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, material);
  mesh.name = 'pad';
  for (const part of parts) part.dispose();
  const group = new THREE.Group();
  group.add(mesh);
  return group;
}

// The walls to draw: the walls beside obstacles on a corridor course (they start at `corridor.wallsFrom`) are invisible, the berms show them; a rock is drawn as its boulder.
export function visibleWalls(course: BuiltCourse): readonly Box[] {
  return (course.corridor ? course.walls.slice(0, course.corridor.wallsFrom) : course.walls).filter((box) => !box.rock && !box.unseen);
}

export function createScene(course: BuiltCourse, options: SceneOptions = {}): THREE.Scene {
  const scene = new THREE.Scene();
  const drawn = visibleWalls(course);
  const bridges = bridgeParts(course, drawn);
  const deck = new Set<unknown>(bridges.deck);
  const rails = new Set<unknown>(bridges.rails);
  // The mountain road climbs through its bends in small pitched pieces.
  const ramps = getCourseDef(course.id)?.theme === 'mountain';
  const drawnGround = deck.size > 0 ? course.ground.filter((box) => !deck.has(box)) : course.ground;
  const groups = groupBySurface(options.looseRoad ? drawnGround.map((box) => (box.surface === 'road' ? { ...box, surface: 'gravel' as const } : box)) : drawnGround);
  for (const surface of Object.keys(groups) as Surface[]) {
    const mesh = mergedMesh(groups[surface]!, groundMaterial(surface, options), false, options.kerb === undefined ? 'all' : 'top', ramps);
    if (mesh) scene.add(mesh);
  }
  if (options.kerb !== undefined) {
    const kerb = mergedMesh(Object.values(groups).flat(), solid(options.kerb), false, 'sides');
    if (kerb) scene.add(kerb);
  }
  for (const mesh of createGroundPatchMeshes(course, (surface) => groundMaterial(surface, options))) scene.add(mesh);
  const walls = mergedMesh(rails.size > 0 ? drawn.filter((box) => !rails.has(box)) : drawn, wallMaterial(options), true);
  if (walls) scene.add(walls);
  if (deck.size > 0 || rails.size > 0) scene.add(createBridgeMeshes(bridges));
  scene.add(createWaterMeshes(course, options));
  // A course whose terrain was taken away has only the flat surround left: one draw, not a draw a square.
  if (options.surround !== false) scene.add(createTerrainMesh(course, course.terrain?.length === 0 ? { ...options, wholeTerrain: true } : options));
  // Three logs an error for an add() with nothing in it, which a course without a Souleyman would cause.
  const figures = createSouleymanMeshes(souleymanPlacements(course.checkpoints));
  if (figures.length > 0) scene.add(...figures);
  const finish = groundPad(course, course.finish, 0x22c55e, course.finish.center.y - course.finish.halfExtents.y);
  finish.name = 'finish-ring';
  // Sunday's road ends at the villa's own gate, which needs no marker.
  if (course.id !== 'storm-home' && !options.noFinish) scene.add(finish);

  for (const water of course.decor) {
    if (water.kind !== 'water' || !water.size) continue;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(water.size.x * 2, water.size.y * 2, water.size.z * 2),
      new THREE.MeshBasicMaterial({ color: 0x3b82c4, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    mesh.position.set(water.pose.pos.x, water.pose.pos.y, water.pose.pos.z);
    mesh.quaternion.set(water.pose.rot.x, water.pose.rot.y, water.pose.rot.z, water.pose.rot.w);
    scene.add(mesh);
  }

  for (const stop of course.stops) {
    const pad = groundPad(course, stop.zone, stop.kind === 'fuel' ? 0xf97316 : 0x3b82f6, stop.operatePoint.y);
    pad.name = 'stop-ring';
    scene.add(pad);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, STOP_POST_HEIGHT, 0.3), solid(stop.kind === 'fuel' ? 0xf97316 : 0x3b82f6));
    post.position.set(stop.operatePoint.x, stop.operatePoint.y + STOP_POST_HEIGHT / 2, stop.operatePoint.z);
    scene.add(post);
    const scenery = stopScenery(stop);
    if (scenery) scene.add(scenery);
    if (stop.shopCounter) {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(SHOP_COUNTER_HALF.x * 2, SHOP_COUNTER_HALF.y * 2, SHOP_COUNTER_HALF.z * 2), solid(0xf97316));
      counter.position.set(stop.shopCounter.x, stop.shopCounter.y + SHOP_COUNTER_HALF.y, stop.shopCounter.z);
      scene.add(counter);
    }
  }

  const rocks = course.walls.filter((box) => box.rock);
  for (const anchor of course.anchors) {
    // The anchor of a rock sits on its top (for the hook); the boulder is drawn on the ground.
    const onRock = anchor.kind === 'boulder' && rocks.some((box) => Math.hypot(box.center.x - anchor.pose.pos.x, box.center.z - anchor.pose.pos.z) < 0.01);
    const { x, z } = anchor.pose.pos;
    const y = onRock ? anchor.pose.pos.y - 2 * ROCK_HALF.y : anchor.pose.pos.y;
    const quarter = new THREE.Quaternion(anchor.pose.rot.x, anchor.pose.rot.y, anchor.pose.rot.z, anchor.pose.rot.w);
    const yaw = new THREE.Euler().setFromQuaternion(quarter, 'YXZ').y;
    const modelled =
      anchor.kind === 'palm' ? modelAt('anchor.palm', x, y, z, { y: 5 }, yaw)
      : anchor.kind === 'boulder' ? modelAt('anchor.boulder', x, y, z, { x: 1.6, y: 1.2, z: 1.4 }, yaw)
      : anchor.kind === 'milestone' ? modelAt('anchor.milestone', x, y, z, { y: 1.2 }, yaw)
      : null;
    if (modelled) {
      scene.add(modelled);
      continue;
    }
    if (anchor.kind === 'palm') {
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.4, 0.3), solid(0x7a5230));
      trunk.position.set(x, y + 1.2, z);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 1.6), solid(0x3f8f3f));
      crown.position.set(x, y + 2.6, z);
      scene.add(trunk, crown);
      continue;
    }
    if (anchor.kind === 'boulder') {
      const rock = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.4), solid(0x808080));
      rock.position.set(x, y + 0.6, z);
      rock.quaternion.set(anchor.pose.rot.x, anchor.pose.rot.y, anchor.pose.rot.z, anchor.pose.rot.w);
      scene.add(rock);
      continue;
    }
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.2, 0.4), solid(0xf59e0b));
    post.position.set(anchor.pose.pos.x, anchor.pose.pos.y + 0.6, anchor.pose.pos.z);
    scene.add(post);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.1, 0.44), solid(0xf2f2f2));
    band.position.set(anchor.pose.pos.x, anchor.pose.pos.y + ANCHOR_HEIGHT, anchor.pose.pos.z);
    scene.add(band);
  }
  return scene;
}
