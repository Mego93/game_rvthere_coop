import { CAMP_SOLIDS, SHADE, type BuiltCourse, type Spot, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { SPOT_LABELS, markerShown } from '../ui/story/spots';
import { CAMP_BUILDERS, CAMP_MODELS, fireLogs, flames, pouf, postGlow, shadeCloth, teaSet } from './campFurniture';
import { box, cylinder, hash, lump, merged, moved, rope, type Part } from './campGeometry';
import { acacia, campHeight, fence, groundGeometry, stones } from './campGround';
import { ACACIAS, CAMP, CUSHION, HANGING, OUTSIDE, PILLOWS, RUGS, TABLE, cushions } from './campLayout';
import { drawLining } from './campPatterns';
import { roofY, tent } from './campTent';
import { groundTexture, type SceneOptions } from './groundTextures';
import { atlasPictures, mergeStatic } from './mergeStatic';
import { fitted, hasModel, instantiate, shadowed, type FitSize } from './models';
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

// The camp: a great tent of patterned cloth with its lantern light, two small tents and an open shade, a fire pit, a path of lanterns, stores and camels, and the stony desert with its dunes round them. Purely visual; the shared course owns every collision. The parked buggy is the world's vehicle.
export function createCampScene(course: BuiltCourse, options: SceneOptions = {}): CampScene {
  const group = new THREE.Group();
  const lite = options.lite === true || options.flat === true;
  const great = tent();
  const { walls, screens } = fence(course);
  const solid: Part[] = [...great.solid, ...screens, ...stones(course), ...ACACIAS.flatMap((a) => acacia(course, a.x, a.z, a.height))];
  const cloth: Part[] = [...great.cloth, ...shadeCloth(SHADE.x, SHADE.z, SHADE.halfX, SHADE.halfZ, SHADE.height)];
  const glow: Part[] = [];
  const models = new THREE.Group();
  // Leaves keep their own pictures: they are cut out by them.
  const plants = new THREE.Group();
  const add3 = (model: THREE.Object3D | null) => {
    if (model) models.add(model);
    return model;
  };
  const lantern = (x: number, y: number, z: number) => {
    add3(modelAt('decor.camp.lantern', x, y, z, { y: LANTERN }));
    glow.push(lump(0xffc766, 0.09, 0.11, 0.09, x, y + LANTERN * 0.42, z, 1));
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
    if (item.kind === 'floor-lantern') glow.push(lump(0xffc766, 0.09, 0.11, 0.09, item.x, y + LANTERN * 0.42, item.z, 1));
    if (item.kind === 'lantern-post') glow.push(...moved([postGlow(item)], item.x, y, item.z, item.yaw));
    if (item.kind === 'fire-pit') {
      solid.push(...moved(fireLogs(), item.x, y, item.z));
      glow.push(...moved(flames(), item.x, y, item.z));
    }
    if (item.kind === 'side-table') {
      solid.push(...moved(teaSet(), item.x - 0.25, y + item.h, item.z, item.x * 0.4));
      add3(modelAt('item.tajine', item.x + 0.38, y + item.h, item.z, { x: 0.4, y: 0.36, z: 0.4 }));
    }
  });

  // The rugs, each a hair over the one before.
  RUGS.forEach((rug, i) => add3(modelAt(`decor.camp.rug${rug.weave}`, rug.x, FLOOR + 0.004 + i * 0.004, rug.z, { x: rug.w, y: 0.012, z: rug.d }, rug.yaw)));
  const rugTop = FLOOR + 0.016 + RUGS.length * 0.004;
  add3(modelAt('decor.camp.rugA', SHADE.x, 0.015, SHADE.z, { x: 2.6, y: 0.012, z: 3.6 }, Math.PI / 2));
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
  for (const [dx, dz, i] of [[-0.9, -0.4, 0], [0.9, 0.3, 1], [0.2, -0.8, 0]] as const) add3(modelAt(i ? 'decor.camp.cushionTeal' : 'decor.camp.cushionRed', SHADE.x + dx, 0.03, SHADE.z + dz, { x: 0.7, y: 0.22, z: 0.7 }, dx * 2));
  solid.push(...moved(teaSet(), SHADE.x, 0.3, SHADE.z, 0.6));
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

  for (const piece of walls) add3(modelAt('decor.camp.stoneWall', piece.x, piece.y, piece.z, { x: piece.w, y: piece.h, z: piece.d }, piece.yaw));
  for (const item of OUTSIDE) {
    const made = modelAt(item.key, item.x, campHeight(course, item.x, item.z) - (item.key.includes('rock') ? 0.12 * item.size : 0.05), item.z, { y: item.size }, (item.x * 7 + item.z * 3) % 6);
    if (made) (/palm|cactus/.test(item.key) ? plants : models).add(made);
  }
  // Rock hills beyond the fence.
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2 + hash(i, 8) * 0.2;
    const reach = 55 + 35 * hash(i, 9);
    const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach * 0.85];
    for (let k = 0; k < 3; k++) solid.push(lump([0x9c6f4e, 0xb0825a, 0x86624a][(i + k) % 3]!, 5 + 6 * hash(i, k), 3 + 5 * hash(k, i), 5 + 5 * hash(i + k, 3), x + (hash(i, k + 4) - 0.5) * 9, -0.5, z + (hash(k, i + 4) - 0.5) * 9, 1));
  }
  // Neighbours' tents in the distance.
  for (const [x, z, yaw] of [[-33, -6, 1.2], [-37, 3, 0.7], [35, -14, -1.1], [14, -36, 0.2], [-18, 34, 2.8]] as const) add3(modelAt('decor.camp.tent', x, campHeight(course, x, z) - 0.1, z, { x: 5, y: 2.6, z: 5 }, yaw));
  // The Atlas in the haze, north.
  const atlas: Part[] = [];
  for (let i = 0; i < 30; i++) {
    const x = -330 + i * 22 + hash(i, 11) * 16;
    const h = 20 + 32 * hash(i, 12) * hash(i, 15) + 8 * hash(i, 16);
    const w = 48 + 30 * hash(i, 13);
    const z = -250 - 40 * hash(i, 14);
    atlas.push({ geometry: new THREE.ConeGeometry(w, h, 9).translate(x, h / 2 - 3, z), colour: [0xaab2c8, 0xb6bbcd, 0x9fa9c2][i % 3]! });
    if (h > 30) atlas.push({ geometry: new THREE.ConeGeometry(w * 0.28, h * 0.28, 9).translate(x, h * 0.86 - 2.8, z), colour: 0xeeedf2 });
  }

  const add = (mesh: THREE.Mesh, name: string, shadows = true) => {
    mesh.name = name;
    mesh.castShadow = shadows && !lite;
    mesh.receiveShadow = !lite;
    group.add(mesh);
    return mesh;
  };
  const groundMap = options.flat ? null : groundTexture('sand', 'diffuse');
  add(new THREE.Mesh(groundGeometry(course), new THREE.MeshStandardMaterial({ vertexColors: true, map: groundMap, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })), 'camp-ground', false);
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
  add(new THREE.Mesh(merged(atlas), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })), 'camp-atlas', false).receiveShadow = false;

  group.add(models, plants);
  atlasPictures([models], lite ? 256 : 512);
  mergeStatic(group, [models, plants]);

  // The lanterns' and the fire's light; a phone does without, the cloth's own glow standing for it.
  const lights: THREE.PointLight[] = [];
  if (!lite) {
    const fire = CAMP_SOLIDS.find((s) => s.kind === 'fire-pit')!;
    for (const [x, y, z, strength, reach] of [[-3, 2.6, -8, 10, 12], [3.5, 2.6, -8, 10, 12], [0, 2.4, -2.4, 9, 11], [0, 1.6, 2.5, 5, 8], [fire.x, 1.1, fire.z, 12, 13]] as const) {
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

  return {
    group,
    update({ feet, now }) {
      for (const { spot, sprite } of markers) {
        sprite.visible = markerShown(spot, feet);
        if (sprite.visible) sprite.position.y = spot.pos.y + 1.4 + Math.sin(now * 3 + spot.pos.x) * 0.05;
      }
      const fire = lights[lights.length - 1];
      if (fire) fire.intensity = 12 + Math.sin(now * 11) * 1.4 + Math.sin(now * 23) * 0.8;
    },
    dispose() {},
  };
}
