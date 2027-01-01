import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, VILLA_DOORS, VILLA_FLOOR, VILLA_HOUSE_RECT, VILLA_SOLIDS, defaultAppearance, type BuiltCourse, type CharacterId, type Spot, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPOT_LABELS, markerShown } from '../ui/story/spots';
import { createBackdrop } from './arrivalBackdrop';
import { createLaptopScreens } from './laptopScreens';
import { breakfastSeen, createBreakfast } from './villaBreakfast';
import { createVillaRain } from './villaRain';
import { BAKED, bakeRooms } from './villaBake';
import { createGroundPatchMeshes } from './groundPatchMesh';
import type { SceneOptions } from './groundTextures';
import { atlasPictures, mergeStatic } from './mergeStatic';
import { createCuller, type Cull } from './villaCull';
import { fitted, hasModel, instantiate, instantiateFar, shadowed, type FitSize } from './models';
import { createPlayerMesh, disposePlayerMesh, seatPlayerMesh } from './playerMesh';
import { PATH_LAMPS, buildGrounds, groundAt } from './villaGrounds';
import { buildHouse } from './villaHouse';
import { Kit, painted } from './villaKit';
import { NEIGHBOURS, OLIVES, OUTSIDE_PALMS, PALMS, PHONE_SKIPS, PLACEMENTS, SHADE_TREES, SHRUBS, TABLE_LAPTOPS, VILLA_POOL, VILLA_WATER_Y, seatFor } from './villaLayout';
import { NIGHT_LIT, createVillaMaterials, type SkyTime } from './villaMaterials';
import { THINGS } from './villaThings';
import { createPoolWater } from './water';

export interface VillaScene {
  group: THREE.Group;
  // Moves the markers' visibility, bobs them, and seats the absent friends on the couch.
  // `wednesday` lays the breakfast and opens the six screens.
  // `leaving` is Saturday, the suitcases put away; `dark` is Friday at five: the lamps off, the moon at the doors and only the gate's lantern. `seated` is demo night: only what the sofa sees.
  update(args: { feet: Vec3 | null; absent: readonly CharacterId[]; now: number; night: boolean; rain?: boolean; sunset?: boolean; wednesday?: boolean; dark?: boolean; seated?: boolean; leaving?: boolean }): void;
  dispose(): void;
}

// m above the floor that a seated figure's feet are placed, so that its thighs lie on the couch's seat (0.45 high).
export const SEAT_DROP = 0.08;
// The absent friends are drawn only this close to the sofa, metres.
const SOFA_MIDDLE = { x: -8.5, z: -7.5 };
const SEEN_WITHIN = 24;
// The laptop on a seated figure's thighs, in the figure's frame (front -Z), at its hands.
const LAP = { y: 0.47, z: -0.09 };
// The glow of the lamps by day and by night, in the order of the materials' `lamps`.
const DAY_GLOW = [0.45, 0.45, 0];
const NIGHT_GLOW = [1.8, 2.2, 1.0];
const RAIN_GLOW = [1.3, 0.45, 0.2];
const DARK_GLOW = [0, 0, 0];

function modelAt(key: string, x: number, y: number, z: number, size: FitSize, yaw: number): THREE.Group | null {
  if (!hasModel(key)) return null;
  const model = instantiate(key);
  if (!model) return null;
  const root = fitted(model, size, yaw);
  root.position.set(x, y, z);
  return shadowed(root);
}

const markerTextures = new Map<string, THREE.CanvasTexture>();
export function markerTexture(label: string): THREE.CanvasTexture {
  let texture = markerTextures.get(label);
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 80;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = 'rgba(20, 16, 12, 0.78)';
    context.strokeStyle = '#f2a541';
    context.lineWidth = 5;
    context.beginPath();
    context.roundRect(6, 6, 180, 54, 27);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(84, 60);
    context.lineTo(96, 74);
    context.lineTo(108, 60);
    context.fillStyle = '#f2a541';
    context.fill();
    context.fillStyle = '#ffffff';
    context.font = '700 30px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(label, 96, 34, 160);
  }
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.shared = true;
  markerTextures.set(label, texture);
  return texture;
}

// Pools of light under the lamps and a halo round each, one mesh and one set of points, shown at night.
function nightGlows(course: BuiltCourse): { group: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'night-glows';
  group.visible = false;
  const lamps: [number, number, number][] = [...PATH_LAMPS.map(([x, z]) => [x, groundAt(course, x, z) + 0.45, z] as [number, number, number]), [-4.3, 3.45, 30], [4.3, 3.45, 30], [-18.5, 2.2, 3], [-13.5, 2.2, 3]];
  for (const x of [-29.6, -25.4, -9.6, -5.4, 0.4, 4.6, 8.6, -33]) lamps.push([x, 2.1, -1.7]);
  for (const z of [13.2, 17.8]) lamps.push([17.7, 2.1, z]);
  const pools: THREE.BufferGeometry[] = lamps.map(([x, y, z]) => {
    const pool = new THREE.CircleGeometry(y < 1 ? 1.5 : 2, 20);
    const shade = new Float32Array(pool.getAttribute('position').count * 3);
    shade.set([1, 0.72, 0.38], 0);
    pool.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    pool.rotateX(-Math.PI / 2);
    pool.translate(x, groundAt(course, x, z) + 0.13, z + (y > 1.8 && y < 2.15 ? 0.6 : 0));
    return pool;
  });
  // Light falling out of the doors and windows.
  for (const [x, z, w, d] of [
    ...[-32, -27.5, -23.2, -16.5, -12, -7.5, -2.2, 2.5, 6.6].map((x) => [x, -0.7, 2.6, 2.4] as const),
    [11.2, -7.5, 2.4, 3], [11.2, -18, 2.2, 2], [11.2, -13, 2.2, 2], [26, 8.8, 4.6, 2.4], [31, 8.8, 4, 2.4],
    // The pavilion's own light on its floor.
    [25, 17, 11, 12], [30.5, 17, 8, 12], [20.5, 18, 6, 9],
  ] as const) {
    const spill = new THREE.PlaneGeometry(w, d, 4, 4);
    const at = spill.getAttribute('position');
    const shade = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const fade = Math.max(0, 1 - Math.hypot((at.getX(i) / w) * 2, (at.getY(i) / d) * 2));
      shade.set([fade, 0.66 * fade, 0.3 * fade], i * 3);
    }
    spill.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    spill.rotateX(-Math.PI / 2);
    spill.translate(x, groundAt(course, x, z) + 0.14, z);
    pools.push(spill);
  }
  const floor = mergeGeometries(pools)!;
  for (const pool of pools) pool.dispose();
  group.add(new THREE.Mesh(floor, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.5, depthWrite: false })));
  // The pool glows from within.
  const water = new THREE.Mesh(new THREE.PlaneGeometry(VILLA_POOL.x1 - VILLA_POOL.x0, VILLA_POOL.z1 - VILLA_POOL.z0), new THREE.MeshBasicMaterial({ color: 0x20c4f4, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.6, depthWrite: false }));
  water.rotation.x = -Math.PI / 2;
  // After the water, which would otherwise dull it.
  water.renderOrder = 2;
  water.position.set((VILLA_POOL.x0 + VILLA_POOL.x1) / 2, VILLA_WATER_Y + 0.03, (VILLA_POOL.z0 + VILLA_POOL.z1) / 2);
  group.add(water);
  const dot = painted(64, 3, (c, size) => {
    for (let r = size / 2; r > 0; r -= 2) {
      c.fillStyle = 'rgba(255, 205, 130, 0.07)';
      c.beginPath();
      c.arc(size / 2, size / 2, r, 0, Math.PI * 2);
      c.fill();
    }
  }, false);
  if (dot) {
    const halos = new THREE.BufferGeometry().setFromPoints(lamps.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    group.add(new THREE.Points(halos, new THREE.PointsMaterial({ map: dot, size: 1.1, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })));
  }
  return { group };
}

// Friday at five: the moon's pale light falling through the doors that lead out, and the lantern left on at the gate.
function moonlit(course: BuiltCourse): THREE.Group {
  const group = new THREE.Group();
  group.name = 'moonlight';
  group.visible = false;
  const spills = VILLA_DOORS.filter((door) => (door.along === 'x' && door.at === VILLA_HOUSE_RECT.z1) || (door.along === 'z' && door.at === VILLA_HOUSE_RECT.x1)).map((door) => {
    const spill = new THREE.PlaneGeometry(door.width, 2.6, 6, 6);
    const at = spill.getAttribute('position');
    const shade = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const fade = Math.max(0, 1 - Math.abs(at.getX(i) / door.width) * 2) ** 0.5 * (0.5 - at.getY(i) / 2.6);
      shade.set([0.45 * fade, 0.62 * fade, fade], i * 3);
    }
    spill.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    // Its bright edge on the door's line, fading into the room.
    spill.rotateX(-Math.PI / 2);
    if (door.along === 'x') {
      spill.rotateY(Math.PI);
      spill.translate(door.centre, VILLA_FLOOR.house + 0.04, door.at - 1.3);
    } else {
      spill.rotateY(-Math.PI / 2);
      spill.translate(door.at - 1.3, VILLA_FLOOR.house + 0.04, door.centre);
    }
    return spill;
  });
  const light = mergeGeometries(spills)!;
  for (const spill of spills) spill.dispose();
  group.add(new THREE.Mesh(light, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.32, depthWrite: false })));
  const lantern = new THREE.BufferGeometry().setFromPoints([-4.3, 4.3].map((x) => new THREE.Vector3(x, groundAt(course, x, 30) + 3.45, 30)));
  group.add(new THREE.Points(lantern, new THREE.PointsMaterial({ color: 0xffc47a, size: 0.7, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })));
  return group;
}

// Light dancing on the pool floor.
const caustics = () =>
  painted(128, 5, (c, size, random) => {
    c.fillStyle = '#000000';
    c.fillRect(0, 0, size, size);
    c.strokeStyle = 'rgba(190, 245, 255, 0.5)';
    c.lineWidth = 1;
    for (let i = 0; i < 38; i++) {
      const x = 8 + random() * (size - 16);
      const y = 8 + random() * (size - 16);
      c.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const r = 7 + random() * 8;
        c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      c.stroke();
    }
  });

export function createVillaScene(course: BuiltCourse, options: SceneOptions & { weekday?: boolean } = {}): VillaScene {
  const group = new THREE.Group();
  const lite = options.lite === true;
  const materials = createVillaMaterials(lite);

  // Everything the villa makes itself: the house, the grounds and the furniture, one mesh per material.
  const kit = new Kit(lite);
  buildHouse(kit, materials);
  buildGrounds(kit, materials, course, lite);
  for (const patch of createGroundPatchMeshes(course, () => materials.get('lawn'))) kit.add(materials.get('lawn'), patch.geometry);
  for (const solid of VILLA_SOLIDS) {
    const draw = THINGS[solid.key];
    if (draw) kit.with(solid.x, solid.floor, solid.z, 0, () => draw(kit, materials, solid));
  }
  const built = new THREE.Group();
  kit.flush(built);
  group.add(built);
  const panes = built.children.filter((mesh): mesh is THREE.Mesh => ['villa-window', 'villa-daylight', 'villa-glass'].includes(mesh.name));
  const drops = createVillaRain(panes, lite);
  group.add(drops.group);
  const breakfast = createBreakfast(lite);
  const screens = createLaptopScreens();
  breakfast.group.visible = screens.group.visible = false;
  group.add(breakfast.group, screens.group);
  // The baked colours dim both the daylight on a surface and the light it gives back at night.
  for (const name of BAKED) {
    const material = materials.get(name);
    material.vertexColors = true;
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;');
    };
    material.customProgramCacheKey = () => 'villa-baked';
  }
  const relight = bakeRooms(built.children, lite);
  // The plain-coloured things are drawn together, but for those whose glow the night turns up.
  const stillBuilt = new THREE.Group();
  // What changes at night keeps its own material, which the merge of plain colours would swap for another.
  const ownMaterial = new Set(['lamp', 'poolLamp', 'window', 'daylight', 'strip', 'gymBoards', 'gymFloor', 'gymMirror', 'gymRoof', ...BAKED, ...NIGHT_LIT.map(([name]) => name)].map((name) => `villa-${name}`));
  for (const mesh of [...built.children]) if (!ownMaterial.has(mesh.name)) stillBuilt.add(mesh);
  group.add(stillBuilt);
  mergeStatic(group, [stillBuilt]);
  const ripples = caustics();
  if (ripples) {
    const tile = materials.get('poolTile');
    tile.emissive.setHex(0x6fb4c8);
    tile.emissiveMap = ripples;
    tile.emissiveIntensity = 0.16;
  }

  // The pool's water, a little under the lip.
  const poolWater = createPoolWater({ x0: VILLA_POOL.x0, x1: VILLA_POOL.x1, z0: VILLA_POOL.z0, z1: VILLA_POOL.z1, y: VILLA_WATER_Y }, options);
  // Clear and calm over the light mosaic, unlike the rivers.
  const surface = poolWater.material as THREE.MeshStandardMaterial;
  surface.color.setHex(0x2fc9c4);
  surface.opacity = 0.42;
  surface.roughness = lite ? 0.6 : 0.08;
  surface.normalScale.setScalar(0.18);
  group.add(poolWater);

  // The models, then drawn together where they share a material.
  const still = new THREE.Group();
  // Furniture has no cut-out leaves, so its pictures can share one sheet; the plants keep their own.
  const furniture = new THREE.Group();
  // The open suitcases lying about, which are put away on Saturday.
  const luggage = new THREE.Group();
  const lamps = PATH_LAMPS.map(([x, z]) => ({ key: 'villa.gardenLight' as const, x, y: groundAt(course, x, z), z, yaw: 0, size: { y: 0.6 } }));
  for (const placement of [...PLACEMENTS, ...TABLE_LAPTOPS, ...lamps]) {
    if (lite && PHONE_SKIPS.has(placement.key)) continue;
    const model = modelAt(placement.key, placement.x, placement.y, placement.z, placement.size, placement.yaw);
    if (!model) continue;
    (placement.key === 'airport.hedge' ? still : placement.key === 'villa.suitcase' ? luggage : furniture).add(model);
  }
  const stand = (key: string, x: number, z: number, size: FitSize, yaw: number, shadow = true) => {
    // Phones take a tree's or a house's far version where it has one.
    const far = lite ? instantiateFar(key) : null;
    const tree = far ? fitted(far, size, yaw) : modelAt(key, x, groundAt(course, x, z), z, size, yaw);
    if (far) tree!.position.set(x, groundAt(course, x, z), z);
    if (!tree) return;
    if (!shadow) tree.traverse((object) => (object.castShadow = false));
    still.add(tree);
  };
  for (const olive of OLIVES) stand('decor.tree.olive', olive.x, olive.z, { y: olive.size }, (olive.x * 7 + olive.z * 3) % 6);
  for (const tree of SHADE_TREES) stand('decor.broadleaf', tree.x, tree.z, { y: tree.size }, tree.x % 6);
  for (const palm of PALMS) stand(palm.key, palm.x, palm.z, {}, palm.x + palm.z);
  for (const shrub of SHRUBS) stand(shrub.key, shrub.x, shrub.z, { y: shrub.height }, shrub.x * 3 + shrub.z, false);
  for (const house of NEIGHBOURS) stand(house.key, house.x, house.z, {}, house.yaw, false);
  for (const palm of OUTSIDE_PALMS) stand(palm.key, palm.x, palm.z, {}, palm.x, false);
  group.add(still, furniture, luggage);
  atlasPictures([furniture, luggage], lite ? 128 : 256);
  // The furniture gives a little of its own colour back after dark, on its own copies of the materials.
  const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  for (const root of [furniture, luggage]) root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return;
    let copy = copies.get(object.material);
    if (!copy) {
      copy = object.material.clone();
      copy.userData = {};
      copy.emissive.setHex(0xffb878);
      copy.emissiveMap = copy.map;
      copy.emissiveIntensity = 0;
      copies.set(object.material, copy);
    }
    object.material = copy;
  });
  const furnishings = [...copies.values()];
  mergeStatic(group, [still, furniture]);
  const suitcases = mergeStatic(group, [luggage]);
  // The town and the Atlas beyond the wall.
  group.add(createBackdrop(17, lite).group);

  const glows = nightGlows(course);
  group.add(glows.group);
  const moon = moonlit(course);
  group.add(moon);

  const architecture: THREE.Mesh[] = [];
  group.traverse((object) => {
    const mesh = object as THREE.Mesh & { isInstancedMesh?: boolean };
    if (mesh.isMesh && !mesh.isInstancedMesh && (mesh.name.startsWith('villa-') || mesh.name === 'outdoor-merged')) architecture.push(mesh);
  });
  let culler: ReturnType<typeof createCuller> | null = null;
  let cull: Cull = 'none';

  // Spot markers: a pill with the spot's job above it, shown within range.
  const markers: { spot: Spot; sprite: THREE.Sprite }[] = [];
  for (const spot of course.spots ?? []) {
    if (spot.kind === 'couch') continue;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: markerTexture(SPOT_LABELS[spot.kind]), transparent: true, depthWrite: false }));
    sprite.scale.set(1.2, 0.5, 1);
    sprite.center.set(0.5, 0);
    sprite.position.set(spot.pos.x, spot.pos.y + (spot.kind === 'laptop' ? 1.3 : 2.1), spot.pos.z);
    sprite.visible = false;
    sprite.name = `marker-${spot.id}`;
    group.add(sprite);
    markers.push({ spot, sprite });
  }

  // The rooms' lamps are baked into the rooms, not the air, so the seated figures are given their share of that light.
  const fill = { value: 0 };
  const filled = new Map<THREE.Material, THREE.Material>();
  const fillLit = (source: THREE.Material) => {
    let material = filled.get(source);
    if (!material) {
      material = source.clone();
      material.userData = { shared: true };
      material.onBeforeCompile = (shader) => {
        shader.uniforms.fill = fill;
        shader.fragmentShader = `uniform float fill;\n${shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * fill;')}`;
      };
      material.customProgramCacheKey = () => 'villa-figure';
      filled.set(source, material);
    }
    return material;
  };
  // Friends nobody plays sit on the couch with a laptop on their knees.
  const absentFigures = new Map<CharacterId, THREE.Group>();
  const seat = (id: CharacterId, index: number) => {
    const colour = PLAYER_COLOURS[index % PLAYER_COLOURS.length]!;
    const figure = createPlayerMesh(CHARACTER_NAMES[id], colour, defaultAppearance(id));
    seatPlayerMesh(figure, 'sit');
    const place = seatFor(id, CHARACTER_IDS);
    figure.position.set(place.x, place.y + SEAT_DROP, place.z);
    figure.rotation.set(0, place.yaw, 0);
    // Under a roof their shadows are not worth the draws.
    figure.traverse((object) => {
      object.castShadow = false;
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) object.material = fillLit(object.material);
    });
    const laptop = modelAt('villa.laptop', 0, LAP.y, LAP.z, { x: 0.34, y: 0.23, z: 0.32 }, Math.PI);
    if (laptop) {
      laptop.traverse((object) => (object.castShadow = false));
      figure.add(laptop);
    }
    return figure;
  };

  // The stone outdoors, which rain darkens and makes shine.
  const stone = (['paving', 'poolStone', 'coping', 'flag'] as const).map((name) => {
    const material = materials.get(name);
    return { material, colour: material.color.clone(), roughness: material.roughness, metalness: material.metalness };
  });
  let wet = false;
  let last: number | null = null;
  let lit: boolean | null = null;
  let sky: SkyTime | null = null;
  let lamplit: boolean | null = null;
  let unlit: boolean | null = null;
  return {
    group,
    update({ feet, absent, now, night, rain = false, sunset = false, wednesday = false, dark = false, seated = false, leaving = false }) {
      for (const mesh of suitcases) mesh.visible = !leaving;
      const time: SkyTime = night || dark ? 'night' : rain ? 'rain' : sunset ? 'sunset' : 'day';
      breakfast.group.visible = wednesday && breakfastSeen(feet, lite);
      screens.group.visible = false;
      if (wednesday) screens.update(now, feet);
      drops.update(now, rain, night, feet);
      if (time !== sky) materials.setSky((sky = time));
      if (rain !== wet) {
        wet = rain;
        for (const { material, colour, roughness, metalness } of stone) {
          material.color.copy(colour).multiplyScalar(rain ? 0.16 : 1);
          // A film of water: smooth enough to mirror the sky.
          material.roughness = rain ? 0.05 : roughness;
          material.metalness = rain ? 0.2 : metalness;
        }
      }
      const grey = rain && !night;
      if (night !== lit || grey !== lamplit || dark !== unlit) {
        lit = night;
        lamplit = grey;
        unlit = dark;
        moon.visible = dark;
        glows.group.visible = night;
        // The underwater lamps light the basin from inside.
        materials.get('poolTile').emissiveIntensity = night ? 1.5 : 0.16;
        if (grey) materials.setWarm();
        else materials.setNight(night);
        relight(night, grey);
        fill.value = night ? (lite ? 0.55 : 0.3) : grey ? (lite ? 0.42 : 0.24) : lite ? 0.25 : 0.12;
        for (const material of furnishings) material.emissiveIntensity = night ? 0.3 : grey ? 0.14 : 0;
        materials.lamps.forEach((lamp, i) => (lamp.emissiveIntensity = (dark ? DARK_GLOW : night ? NIGHT_GLOW : grey ? RAIN_GLOW : DAY_GLOW)[i]!));
        if (dark) {
          // The torches want the surfaces as they are by day, and nothing shining of itself.
          materials.setNight(false);
          relight(false, false);
          materials.get('poolTile').emissiveIntensity = 0.12;
          fill.value = 0.03;
          for (const material of furnishings) material.emissiveIntensity = 0;
        }
      }
      const wanted: Cull = seated ? 'seated' : dark ? 'dark' : 'none';
      if (wanted !== cull) (culler ??= createCuller(architecture)).set((cull = wanted));
      ripples?.offset.set((now * 0.031) % 1, (now * 0.019) % 1);
      const seconds = last === null ? 0 : Math.max(0, now - last);
      last = now;
      for (const { spot, sprite } of markers) {
        // In the dark of Friday morning nothing is used but what lies about.
        const shown = !dark && !seated && markerShown(spot, feet);
        sprite.visible = shown;
        if (shown) sprite.position.y = spot.pos.y + (spot.kind === 'laptop' ? 1.3 : 2.1) + Math.sin(now * 3 + spot.pos.x) * 0.05;
      }
      for (const [id, figure] of absentFigures) {
        if (absent.includes(id)) continue;
        group.remove(figure);
        disposePlayerMesh(figure);
        absentFigures.delete(id);
      }
      for (const id of absent) {
        if (absentFigures.has(id)) continue;
        const figure = seat(id, CHARACTER_IDS.indexOf(id));
        absentFigures.set(id, figure);
        group.add(figure);
      }
      // Six figures are too many draws to spend on what walls and distance hide.
      const near = feet === null || Math.hypot(feet.x - SOFA_MIDDLE.x, feet.z - SOFA_MIDDLE.z) < SEEN_WITHIN;
      for (const figure of absentFigures.values()) {
        figure.visible = near;
        if (near) seatPlayerMesh(figure, 'sit', seconds, now);
      }
    },
    dispose() {
      for (const figure of absentFigures.values()) disposePlayerMesh(figure);
      absentFigures.clear();
      for (const material of filled.values()) material.dispose();
      drops.dispose();
      breakfast.dispose();
      screens.dispose();
    },
  };
}
