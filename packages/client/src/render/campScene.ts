import { CAMP_SOLIDS, SHELTER, type BuiltCourse, type Spot, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { SPOT_LABELS, markerShown } from '../ui/story/spots';
import { CAMP_BUILDERS, CAMP_MODELS, fireLogs, flames, pouf, postGlow, teaSet } from './campFurniture';
import { box, cylinder, hash, lump, merged, moved, rope, type Part } from './campGeometry';
import { adobeWall, farCamps, groundGeometry, ridges, stones, wallLanterns } from './campGround';
import { FIRE_COLOUR, LAMP_COLOUR, bakeLamps, fireAt, lampLit, lampUniforms, type Lamp, type Side } from './campLamps';
import { CAMP, CUSHION, FLOOR_PIECES, HANGING, PILLOWS, RUGS, TABLE, cushions } from './campLayout';
import { drawLining } from './campPatterns';
import { createCampSky } from './campSky';
import { RUG_SHEET, drawRugSheet, rugGeometry } from './campRugs';
import { parasol, shelterRoof, stringLights } from './campYard';
import { roofY, tent } from './campTent';
import { conditionsLook } from './conditions';
import { groundTexture, type SceneOptions } from './groundTextures';
import { atlasPictures, mergeStatic } from './mergeStatic';
import { fitted, hasModel, instantiate, shadowed, type FitSize } from './models';
import { createFireTongue, type FireTongue } from './palaisFire';
import { createHalos } from './quarterHalos';
import { canvasTexture } from './signTexture';
import { markerTexture } from './villaScene';

export interface CampScene {
  group: THREE.Group;
  // Shows the table's marker within range and bobs it, and lets the fire flicker.
  update(args: { feet: Vec3 | null; now: number }): void;
  dispose(): void;
}

const CUSHION_COLOUR = 0xb4502a;
const FLOOR = CAMP.floor;
const LANTERN = 0.5;
const POUF_LEATHER = [0x8a4b26, 0xb06a32, 0x7d2f22];

function modelAt(key: string, x: number, y: number, z: number, size: FitSize, yaw = 0): THREE.Group | null {
  if (!hasModel(key)) return null;
  const model = instantiate(key);
  if (!model) return null;
  // The sizes are along the model's own axes: it is turned after it is fitted.
  const root = fitted(model, size);
  root.rotation.y = yaw;
  root.position.set(x, y, z);
  return shadowed(root);
}

// Gives a model its own tinted copy of its materials.
function tinted(model: THREE.Object3D, colour: number): void {
  model.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = (mesh.material as THREE.MeshStandardMaterial).clone();
    material.color.multiply(new THREE.Color(colour));
    material.userData = { ...material.userData, shared: false };
    mesh.material = material;
  });
}

// The floor under a thing of the camp's.
function floorAt(course: BuiltCourse, i: number): number {
  const wall = course.walls[course.walls.length - CAMP_SOLIDS.length + i]!;
  return wall.center.y - wall.halfExtents.y;
}

const DIM = new THREE.Color();
// The great tent's cloth is lit from its own side only.
const SIDES: Record<string, Side> = { 'camp-lining': 'in', 'camp-cloth': 'out' };

// Puts the lamps' light on everything still that takes light.
function lampsIn(group: THREE.Group, lamps: readonly Lamp[], uniforms: ReturnType<typeof lampUniforms>): void {
  const copies = new Map<THREE.Material, THREE.Material>();
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    const material = mesh.material as THREE.MeshStandardMaterial;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || Array.isArray(material) || !material.isMeshStandardMaterial) return;
    if (mesh.geometry.userData.shared) {
      mesh.geometry = mesh.geometry.clone();
      mesh.geometry.userData = {};
    }
    bakeLamps(mesh.geometry, mesh.matrixWorld, lamps, SIDES[mesh.name] ?? 'where it stands', material.side === THREE.DoubleSide);
    if (!copies.has(material)) copies.set(material, lampLit(material, uniforms));
    mesh.material = copies.get(material)!;
  });
}

// The camp: a great tent of patterned cloth with its lantern light on a rug-covered terrace, strings of lights, painted tables, an adobe shelter, small tents, stores and camels, a low adobe wall, and bare hills beyond. Purely visual; the shared course owns every collision. The parked buggy is the world's vehicle.
export function createCampScene(course: BuiltCourse, options: SceneOptions & { night?: boolean } = {}): CampScene {
  const group = new THREE.Group();
  const lite = options.lite === true || options.flat === true;
  const night = options.night === true;
  const lamps: Lamp[] = [];
  const hearth = new THREE.Vector3();
  const great = tent();
  const strings = stringLights();
  const solid: Part[] = [...great.solid, ...strings.solid, ...shelterRoof(), ...adobeWall(course), ...stones(course), ...farCamps(course)];
  const cloth: Part[] = [...great.cloth];
  const glow: Part[] = [...strings.glow];
  const models = new THREE.Group();
  const add3 = (model: THREE.Object3D | null) => {
    if (model) models.add(model);
    return model;
  };
  const lantern = (x: number, y: number, z: number) => {
    add3(modelAt('decor.camp.lantern', x, y, z, { y: LANTERN }));
    glow.push(lump(0xffc766, 0.09, 0.11, 0.09, x, y + LANTERN * 0.42, z, 1));
    lamps.push({ x, y: y + LANTERN * 0.42, z, strength: 1.5, reach: 6.5, halo: 1.3 });
  };

  CAMP_SOLIDS.forEach((item, i) => {
    const y = floorAt(course, i);
    const build = item.kind === 'pouf' ? () => pouf(POUF_LEATHER[i % POUF_LEATHER.length]!) : CAMP_BUILDERS[item.kind];
    if (build) solid.push(...moved(build(item), item.x, y, item.z, item.yaw));
    const drawn = CAMP_MODELS[item.kind];
    if (drawn) {
      const copies = drawn.copies ?? 1;
      const [w, tall, d] = drawn.size ?? [item.w, item.h, item.d];
      const [ox, oz] = drawn.off ?? [0, 0];
      for (let k = 0; k < copies; k++) {
        const lx = ox + ((k + 0.5) / copies - 0.5) * w;
        const h = tall * (copies > 1 ? 1 - 0.18 * hash(k, i) : 1);
        const x = item.x + lx * Math.cos(item.yaw) + oz * Math.sin(item.yaw);
        const z = item.z - lx * Math.sin(item.yaw) + oz * Math.cos(item.yaw);
        add3(modelAt(drawn.key, x, y, z, { x: w / copies, y: h, z: d }, item.yaw + (copies > 1 ? (hash(i, k) - 0.5) * 0.5 : 0)));
      }
    }
    if (item.kind === 'floor-lantern') {
      glow.push(lump(0xffc766, 0.09, 0.11, 0.09, item.x, y + LANTERN * 0.42, item.z, 1));
      lamps.push({ x: item.x, y: y + LANTERN * 0.6, z: item.z, strength: 0.7, reach: 5, halo: 0.8 });
    }
    if (item.kind === 'lantern-post') {
      glow.push(...moved([postGlow(item)], item.x, y, item.z, item.yaw));
      lamps.push({ x: item.x, y: y + item.h * 0.75, z: item.z, strength: 1.7, reach: 7, halo: 0.9 });
    }
    if (item.kind === 'fire-pit') {
      solid.push(...moved(fireLogs(), item.x, y, item.z));
      hearth.set(item.x, y + 0.1, item.z);
      if (!night) glow.push(...moved(flames(), item.x, y, item.z));
      lamps.push({ x: item.x, y: y + 0.75, z: item.z, strength: 4.2, reach: 11, fire: true, halo: 3.4 });
    }
    if (item.kind === 'parasol-pole') cloth.push(...parasol(item.x, item.z));
    if (item.kind === 'white-lantern') glow.push(box(0xffc766, item.w * 0.55, item.h * 0.4, item.w * 0.55, item.x, y + 0.12, item.z));
    if (item.kind === 'white-lantern') lamps.push({ x: item.x, y: y + 0.4, z: item.z, strength: 0.8, reach: 5, halo: 1.2 });
    if (item.kind === 'tea-table' && i % 2 === 0) solid.push(...moved(teaSet(), item.x, y + item.h, item.z, i));
    if (item.kind === 'spool') solid.push(...moved(teaSet(), item.x, y + item.h, item.z, 1));
    if (item.kind === 'side-table') {
      solid.push(...moved(teaSet(), item.x - 0.25, y + item.h, item.z, item.x * 0.4));
      add3(modelAt('item.tajine', item.x + 0.38, y + item.h, item.z, { x: 0.4, y: 0.36, z: 0.4 }));
    }
  });

  if (night) {
    for (const { x, y, z } of strings.shades) lamps.push({ x, y, z, strength: 2.6, reach: 8, halo: 1 });
    for (const [x, y, z] of wallLanterns(course).filter((_, i) => !lite || i % 2 === 0)) lantern(x, y, z);
  }

  // The rugs, each a hair over the one before.
  RUGS.forEach((rug, i) => add3(modelAt(`decor.camp.rug${rug.weave}`, rug.x, FLOOR + 0.004 + i * 0.004, rug.z, { x: rug.w, y: 0.012, z: rug.d }, rug.yaw)));
  const rugTop = FLOOR + 0.016 + RUGS.length * 0.004;
  PILLOWS.forEach(({ x, z, yaw }, i) => {
    const key = i % 2 ? 'decor.camp.cushionTeal' : 'decor.camp.cushionRed';
    const made = modelAt(key, 0, 0, 0, { x: 0.75, y: 0.22, z: 0.6 });
    if (!made) return;
    // Stood on its edge and leant back on the wall.
    const stand = new THREE.Group();
    stand.add(made);
    made.rotation.x = 1.15;
    stand.rotation.y = yaw;
    stand.position.set(x, rugTop + 0.3, z);
    models.add(stand);
  });
  // Cushions on the shelter's benches.
  for (let i = 0; i < 4; i++) add3(modelAt(i % 2 ? 'decor.camp.cushionTeal' : 'decor.camp.cushionRed', SHELTER.x + SHELTER.halfX - 0.45, 0.45, SHELTER.z - 1.7 + i * 1.13, { x: 0.42, y: 0.14, z: 0.5 }, i * 0.2));
  for (const [x, z] of HANGING) {
    const y = 2.4;
    solid.push(rope(0x33302d, new THREE.Vector3(x, y + LANTERN - 0.02, z), new THREE.Vector3(x, roofY(x, z), z), 0.008));
    lantern(x, y, z);
  }

  const table = add3(modelAt('camp.table', TABLE.x, rugTop, TABLE.z, { x: TABLE.diameter, y: TABLE.height, z: TABLE.diameter }));
  if (!table) solid.push(cylinder(0x5f7a4d, TABLE.diameter / 2, TABLE.diameter / 2, 0.08, TABLE.x, rugTop + TABLE.height - 0.08, TABLE.z, 20));
  solid.push(...moved(teaSet(), TABLE.x - 0.28, rugTop + TABLE.height, TABLE.z + 0.18, -0.5));
  add3(modelAt('item.tajine', TABLE.x + 0.36, rugTop + TABLE.height, TABLE.z - 0.22, { x: 0.44, y: 0.4, z: 0.44 }));
  for (const cushion of cushions()) {
    const made = add3(modelAt('camp.cushion', cushion.x, rugTop, cushion.z, { x: CUSHION.size, y: CUSHION.thick, z: CUSHION.size }, cushion.yaw));
    // The file's pad is white; a warm tint makes it a floor cushion.
    if (made) tinted(made, CUSHION_COLOUR);
    else solid.push(...moved([box(CUSHION_COLOUR, CUSHION.size, CUSHION.thick, CUSHION.size)], cushion.x, rugTop, cushion.z, cushion.yaw));
  }

  const add = (mesh: THREE.Mesh, name: string, shadows = true) => {
    mesh.name = name;
    mesh.castShadow = shadows && !lite;
    mesh.receiveShadow = !lite;
    group.add(mesh);
    return mesh;
  };
  const groundMap = options.flat ? null : groundTexture('pebbles', 'diffuse');
  add(new THREE.Mesh(groundGeometry(course), new THREE.MeshStandardMaterial({ vertexColors: true, map: groundMap, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })), 'camp-ground', false);
  const rugMap = canvasTexture(lite ? RUG_SHEET.width / 2 : RUG_SHEET.width, lite ? RUG_SHEET.height / 2 : RUG_SHEET.height, drawRugSheet);
  add(new THREE.Mesh(rugGeometry(FLOOR_PIECES, night ? 0.6 : undefined), new THREE.MeshStandardMaterial({ map: rugMap, color: rugMap ? 0xd9d2cc : 0xb07a4c, alphaTest: 0.5, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })), 'camp-terrace', false);
  const painted = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 });
  add(new THREE.Mesh(merged(solid), painted()), 'camp-solid');
  // Cloth is seen from both sides.
  const fabric = painted();
  fabric.side = THREE.DoubleSide;
  add(new THREE.Mesh(merged(cloth), fabric), 'camp-cloth');
  const linen = canvasTexture(256, 256, drawLining);
  if (linen) linen.wrapS = linen.wrapT = THREE.RepeatWrapping;
  // The lining glows a little where the lanterns light it.
  add(new THREE.Mesh(merged(great.lining, true), new THREE.MeshStandardMaterial({ map: linen, color: linen ? 0xffffff : 0xb4553a, roughness: 1, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, emissive: 0x3a1c08, emissiveMap: linen, emissiveIntensity: 2 })), 'camp-lining', false);
  add(new THREE.Mesh(merged(glow), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })), 'camp-glow', false);
  add(new THREE.Mesh(merged(ridges()), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })), 'camp-ridges', false).receiveShadow = false;

  group.add(models);
  atlasPictures([models], lite ? 256 : 512);
  mergeStatic(group, [models]);

  const uniforms = lampUniforms();
  const fireColour = uniforms.fireColour.value.clone();
  const tongues: FireTongue[] = [];
  if (night) {
    lampsIn(group, lamps, uniforms);
    const halos = createHalos(lamps.length);
    lamps.forEach((lamp, i) => halos.set(i, { x: lamp.x, y: lamp.y, z: lamp.z, size: lamp.halo, colour: DIM.setHex(lamp.fire ? FIRE_COLOUR : LAMP_COLOUR).multiplyScalar(lamp.fire ? 0.4 : 0.24).getHex() }));
    halos.count(lamps.length);
    halos.points.name = 'camp-halos';
    const sky = createCampSky(conditionsLook('night', 'clear').sunDirection, { stars: lite ? 350 : 800 });
    group.add(sky.dome, sky.stars, halos.points);
    for (let i = 0; i < (lite ? 2 : 3); i++) {
      const tongue = createFireTongue();
      tongues.push(tongue);
      group.add(tongue.mesh);
    }
  }

  // The lanterns' and the fire's own light, which reaches people and the buggy too; a phone does without, the lamplight in the vertices and the cloth's own glow standing for it.
  const lights: THREE.PointLight[] = [];
  if (!lite) {
    for (const [x, y, z, strength, reach] of [[-3, 2.6, -8, 10, 12], [3.5, 2.6, -8, 10, 12], [0, 2.4, -2.4, 9, 11], [0, 1.6, 2.5, 5, 8], [0, 3.2, 9, 14, 16], [SHELTER.x - 0.4, 1.9, SHELTER.z, 6, 7], [hearth.x, 1.1, hearth.z, 12, 13]] as const) {
      const light = new THREE.PointLight(0xffa552, strength, reach, 1.6);
      light.position.set(x, y, z);
      group.add(light);
      lights.push(light);
    }
  }

  // The table's marker: a pill with the job above it, shown within range.
  const spots = (course.spots ?? []).filter((spot) => spot.kind === 'kitchen');
  const markers: { spot: Spot; sprite: THREE.Sprite }[] = [];
  for (const spot of spots) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTexture(SPOT_LABELS[spot.kind]), transparent: true, depthWrite: false }));
    sprite.scale.set(1.2, 0.5, 1);
    sprite.center.set(0.5, 0);
    sprite.position.set(spot.pos.x, spot.pos.y + 1.4, spot.pos.z);
    sprite.visible = false;
    sprite.name = `marker-${spot.id}`;
    group.add(sprite);
    markers.push({ spot, sprite });
  }

  let last = 0;
  return {
    group,
    update({ feet, now }) {
      for (const { spot, sprite } of markers) {
        sprite.visible = markerShown(spot, feet);
        if (sprite.visible) sprite.position.y = spot.pos.y + 1.4 + Math.sin(now * 3 + spot.pos.x) * 0.05;
      }
      const fire = lights[lights.length - 1];
      if (fire) fire.intensity = night ? 12 * fireAt(now) : 12 + Math.sin(now * 11) * 1.4 + Math.sin(now * 23) * 0.8;
      uniforms.fireColour.value.copy(fireColour).multiplyScalar(fireAt(now));
      tongues.forEach((tongue, i) => {
        // Each leans and stretches by itself.
        const sway = Math.sin(now * (1.9 + i) + i * 2.4);
        tongue.set({ x: hearth.x + (i - (tongues.length - 1) / 2) * 0.2, y: hearth.y, z: hearth.z + (i % 2) * 0.1 }, { x: 0.07 * sway, y: 1.05 + 0.12 * Math.sin(now * 5.3 + i) - 0.18 * (i % 2), z: 0.05 * sway }, 0.85, now - last);
      });
      last = now;
    },
    dispose() {},
  };
}
