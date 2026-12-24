import * as THREE from 'three';
import { buildCells, DESKTOP_DECOR, SOFTWARE_DECOR, TOUCH_DECOR, visibleCells, type DecorCell, type DecorLimits } from './decorChunks';
import type { DecorPlacement } from './decorScatter';
import { CROP_TINT, decorKind, decorTint, FADE_HALF_WIDTH, fadeDistance, swayReach } from './decorLook';
import { decorMaterial, needsPlace, type DecorShading } from './decorMaterial';
import { hasModel, instantiate, instantiateFar } from './models';

export const DECOR_UPDATE_SECONDS = 0.5;
const SHADOW_MIN_HEIGHT = 3;
// m the camera may move before the near and far versions are dealt out again; both lists reach this much past the fading band.
const SPLIT_STEP = 4;

export interface DecorOptions {
  touch: boolean;
  softwareGl: boolean;
  // The course's theme, for the tint of its plants and rocks.
  theme?: string;
  // m, a nearer limit than the device's for this course's scenery.
  reach?: number;
}

export interface DecorRenderer {
  readonly group: THREE.Group;
  // Cheap to call every frame: it acts at most once per DECOR_UPDATE_SECONDS, and only when the visible cells changed.
  update(camera: { x: number; z: number }, nowSeconds: number): void;
  dispose(): void;
}

// One drawn primitive of a model, shared by every model key that uses the same geometry and material.
interface Primitive {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  castShadow: boolean;
  mesh: THREE.InstancedMesh | null;
  capacity: number;
  // Which side of the switch distance it draws; null is drawn at every distance.
  side: 'near' | 'far' | null;
  // Each shown instance's foot, for the shader; null when nothing there needs it.
  place: THREE.InstancedBufferAttribute | null;
  // Whether some instance has a colour of its own.
  coloured: boolean;
  // m from the camera where it switches: to the far version, or for a small plant or prop without one, to nothing.
  switchAt: number;
  // Which instances the buffers hold now, by their number among all of this primitive's.
  kept: Int32Array | null;
}

const SLIGHT = /^decor\.(bush|grass|crop|agave|stone|works|sign|street|fence|moped|tyres)\b/;
// How much farther than the far-version switch those are still drawn.
const SLIGHT_REACH = 1.6;
const HEAVY_REACH = 0.75;
// The mountain town's people and parked vehicles have no far version and too many triangles to draw at any distance.
const TOWN_PEOPLE = /^decor\.town\.(man|woman)$/;
const TOWN_VEHICLE = /^decor\.town\.(van|pickup|trike|minibus)$/;
const TOWN_VEHICLE_REACH = 2.4;
// Their shadows cost a second draw of many triangles and are thin or fall well away from the road.
const NO_SHADOW = /^decor\.(pine|moped|pole|building\.modern)/;

interface ModelParts {
  height: number;
  parts: { primitive: number; local: THREE.Matrix4 }[];
}

interface Instances {
  matrices: Float32Array;
  places: Float32Array;
  colours: Float32Array;
  // The number of the block's first instance.
  first: number;
}

// Shares the loaded buffers, with its own list of where each instance stands.
function withPlaces(source: THREE.BufferGeometry, place: THREE.InstancedBufferAttribute): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(source.index);
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  for (const group of source.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.boundingSphere = source.boundingSphere;
  geometry.setAttribute('instancePlace', place);
  geometry.userData.shared = true;
  return geometry;
}

const materialId = (material: THREE.Material | THREE.Material[]) => (Array.isArray(material) ? material.map((m) => m.uuid).join(',') : material.uuid);

export function createDecorRenderer(placements: readonly DecorPlacement[], route: readonly (readonly [number, number])[], { touch, softwareGl, theme, reach = Infinity }: DecorOptions): DecorRenderer {
  const device: DecorLimits = softwareGl ? SOFTWARE_DECOR : touch ? TOUCH_DECOR : DESKTOP_DECOR;
  const limits: DecorLimits = { ...device, radius: Math.min(device.radius, reach) };
  const shadows = !touch && !softwareGl;
  const distance = fadeDistance({ touch, softwareGl });
  const tint = decorTint(theme);
  const crop = new THREE.Color().setRGB(...CROP_TINT);
  const time = { value: 0 };
  const group = new THREE.Group();
  const primitives: Primitive[] = [];
  const byId = new Map<string, number>();
  const models = new Map<string, ModelParts>();
  const copies: THREE.Material[] = [];
  const shadings: DecorShading[] = [];

  const partsOf = (key: string): ModelParts | null => {
    const known = models.get(key);
    if (known) return known;
    const root = instantiate(key);
    if (!root) return null;
    // Pebble scatters are a few pixels at the switch: nothing is drawn of them beyond it. A pole and its wires are thinner
    // than a pixel there and break into dots as a card, so the model itself stays.
    const farRoot = key.startsWith('decor.stone') || key === 'decor.pole' ? null : instantiateFar(key);
    // Small things with no far version are not drawn far off: they are too small to be seen there and too many to pay for.
    const slight = !farRoot && (SLIGHT.test(key) || TOWN_PEOPLE.test(key) || TOWN_VEHICLE.test(key));
    // Pines and mopeds are by far the heaviest of the small things: they give way sooner.
    const heavy = key === 'decor.pine' || key === 'decor.moped';
    // The mountain's groves are dense: its olives turn to cards sooner, shadows kept.
    const early = heavy || (theme === 'mountain' && key === 'decor.tree.olive');
    const switchAt = early ? distance * HEAVY_REACH : slight ? distance * (TOWN_VEHICLE.test(key) ? TOWN_VEHICLE_REACH : SLIGHT_REACH) : distance;
    const tinted = decorKind(key) === null ? null : key.startsWith('decor.crop') ? crop : tint;
    const sway = shadows ? swayReach(key) : 0;
    const parts: ModelParts['parts'] = [];
    let height = 0;
    for (const [object, side] of [[root, farRoot || slight ? 'near' : null], [farRoot, 'far']] as const) {
      if (!object) continue;
      object.updateMatrixWorld(true);
      const top = new THREE.Box3().setFromObject(object).max.y;
      if (side !== 'far') height = top;
      object.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        const id = `${mesh.geometry.uuid}|${materialId(mesh.material)}|${side}|${typeof tinted === 'object' && tinted ? 'crop' : tinted}|${sway}|${switchAt}`;
        let index = byId.get(id);
        if (index === undefined) {
          index = primitives.length;
          byId.set(id, index);
          primitives.push({ geometry: mesh.geometry, material: mesh.material, castShadow: false, mesh: null, capacity: 0, side, place: null, coloured: false, switchAt, kept: null });
          shadings.push({ tint: tinted, sway, fade: side ? { side, distance: switchAt } : null, time });
        }
        parts.push({ primitive: index, local: mesh.matrixWorld.clone() });
        // The far version is only ever seen from beyond the sun's shadows.
        if (side !== 'far' && !heavy && !NO_SHADOW.test(key) && top > SHADOW_MIN_HEIGHT && shadows) primitives[index]!.castShadow = true;
      });
    }
    const entry = { height, parts };
    models.set(key, entry);
    return entry;
  };

  // Placements whose model failed to load are left out.
  const usable = placements.filter((p) => hasModel(p.model) && partsOf(p.model));
  const cells = buildCells(usable, route);

  // Each cell's instance matrices per primitive, composed once here.
  const instances = new Map<number, Instances[]>();
  const compose = new THREE.Matrix4();
  const place = new THREE.Matrix4();
  const euler = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const numbered = primitives.map(() => 0);
  for (const cell of cells) {
    const matrices: number[][] = primitives.map(() => []);
    const places: number[][] = primitives.map(() => []);
    const colours: number[][] = primitives.map(() => []);
    for (const p of cell.placements) {
      const rgb = new THREE.Color(p.tint ?? 0xffffff).toArray();
      euler.setFromAxisAngle(up, p.yaw);
      place.compose(at.set(p.x, p.y, p.z), euler, size.set(p.scale, p.scale, p.scale));
      for (const part of models.get(p.model)!.parts) {
        compose.multiplyMatrices(place, part.local);
        const list = matrices[part.primitive]!;
        for (const value of compose.elements) list.push(value);
        places[part.primitive]!.push(p.x, p.y, p.z);
        colours[part.primitive]!.push(...rgb);
        if (p.tint !== undefined) primitives[part.primitive]!.coloured = true;
        primitives[part.primitive]!.capacity++;
      }
    }
    instances.set(cell.id, matrices.map((list, i) => {
      const first = numbered[i]!;
      numbered[i]! += list.length / 16;
      return { matrices: Float32Array.from(list), places: Float32Array.from(places[i]!), colours: Float32Array.from(colours[i]!), first };
    }));
  }

  // Geometries made here, to be freed here.
  const made: THREE.BufferGeometry[] = [];
  primitives.forEach((primitive, i) => {
    if (primitive.capacity === 0) return;
    primitive.kept = new Int32Array(primitive.capacity);
    const shading = shadings[i]!;
    let { geometry, material } = primitive;
    if (shading.tint !== null || shading.fade) {
      const copy = (source: THREE.Material) => {
        const made = decorMaterial(source, shading);
        copies.push(made);
        return made;
      };
      material = Array.isArray(material) ? material.map(copy) : copy(material);
    }
    if (needsPlace(shading)) {
      primitive.place = new THREE.InstancedBufferAttribute(new Float32Array(primitive.capacity * 3), 3);
      primitive.place.setUsage(THREE.DynamicDrawUsage);
      geometry = withPlaces(geometry, primitive.place);
      made.push(geometry);
    }
    const mesh = new THREE.InstancedMesh(geometry, material, primitive.capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    // The matrices change with the visible set, so a bounding sphere taken once would be wrong.
    mesh.frustumCulled = false;
    mesh.castShadow = primitive.castShadow;
    if (primitive.coloured) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(primitive.capacity * 3).fill(1), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    primitive.mesh = mesh;
    group.add(mesh);
  });

  let lastUpdate = -Infinity;
  let shown: DecorCell[] = [];
  let shownAny = false;
  const split = { x: 0, z: 0 };
  const faded = primitives.some((primitive) => primitive.side !== null);

  // Only the instances in use go to the GPU, not the whole buffer sized for the course.
  const upload = (attribute: THREE.InstancedBufferAttribute, count: number) => {
    attribute.clearUpdateRanges();
    if (count === 0) return;
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  };

  const rebuild = (only: (primitive: Primitive) => boolean) => {
    primitives.forEach((primitive, i) => {
      const mesh = primitive.mesh;
      if (!mesh || !only(primitive)) return;
      const target = mesh.instanceMatrix.array as Float32Array;
      const feet = primitive.place?.array as Float32Array | undefined;
      // A near version is kept up to the far end of the band, a far one from its near end.
      const limit = primitive.switchAt + (primitive.side === 'far' ? -1 : 1) * (FADE_HALF_WIDTH + SPLIT_STEP);
      const hues = primitive.coloured ? (mesh.instanceColor!.array as Float32Array) : undefined;
      const kept = primitive.kept!;
      let count = 0;
      let same = true;
      // Copies one instance into the next free place, unless it is there already.
      const keep = (block: Instances, k: number) => {
        const id = block.first + k;
        if (same && count < mesh.count && kept[count] === id) {
          count++;
          return;
        }
        same = false;
        kept[count] = id;
        for (let n = 0; n < 16; n++) target[count * 16 + n] = block.matrices[k * 16 + n]!;
        for (let n = 0; n < 3; n++) {
          if (feet) feet[count * 3 + n] = block.places[k * 3 + n]!;
          if (hues) hues[count * 3 + n] = block.colours[k * 3 + n]!;
        }
        count++;
      };
      for (const cell of shown) {
        const block = instances.get(cell.id)![i]!;
        const n = block.places.length / 3;
        // A whole block already in its place needs no look at its instances.
        if (primitive.side === null && same && n > 0 && count + n <= mesh.count && kept[count] === block.first && kept[count + n - 1] === block.first + n - 1) {
          count += n;
          continue;
        }
        for (let k = 0; k < n; k++) {
          if (primitive.side !== null) {
            const away = Math.hypot(block.places[k * 3]! - split.x, block.places[k * 3 + 2]! - split.z);
            if (primitive.side === 'near' ? away > limit : away < limit) continue;
          }
          keep(block, k);
        }
      }
      if (same && count === mesh.count) return;
      mesh.count = count;
      mesh.visible = count > 0;
      upload(mesh.instanceMatrix, count);
      if (primitive.place) upload(primitive.place, count);
      if (primitive.coloured) upload(mesh.instanceColor!, count);
    });
  };

  return {
    group,
    update(camera, nowSeconds) {
      time.value = nowSeconds;
      const moved = faded && Math.hypot(camera.x - split.x, camera.z - split.z) >= SPLIT_STEP;
      let changed = false;
      if (nowSeconds - lastUpdate >= DECOR_UPDATE_SECONDS) {
        lastUpdate = nowSeconds;
        const visible = visibleCells(cells, camera, limits.radius, limits.cap);
        changed = !shownAny || visible.length !== shown.length || !visible.every((cell, i) => cell === shown[i]);
        shown = visible;
        shownAny = true;
      }
      if (changed || moved) {
        split.x = camera.x;
        split.z = camera.z;
      }
      if (changed) rebuild(() => true);
      else if (moved) rebuild((primitive) => primitive.side !== null);
    },
    dispose() {
      // Geometry and textures belong to the loaded models; the instance buffers and the tinted copies are ours.
      for (const primitive of primitives) primitive.mesh?.dispose();
      for (const copy of copies) copy.dispose();
      for (const geometry of made) {
        // The other buffers are the loaded model's: taken off first, so that they stay on the GPU.
        geometry.setIndex(null);
        for (const name of Object.keys(geometry.attributes)) if (name !== 'instancePlace') geometry.deleteAttribute(name);
        geometry.dispose();
      }
      made.length = 0;
      group.clear();
    },
  };
}
