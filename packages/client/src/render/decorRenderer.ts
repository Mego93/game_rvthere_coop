import * as THREE from 'three';
import { buildCells, DESKTOP_DECOR, SOFTWARE_DECOR, TOUCH_DECOR, visibleCells, type DecorCell, type DecorLimits } from './decorChunks';
import type { DecorPlacement } from './decorScatter';
import { CROP_TINT, decorKind, decorTint, FADE_HALF_WIDTH, fadeDistance, swayReach } from './decorLook';
import { decorMaterial, type DecorShading } from './decorMaterial';
import { hasModel, instantiate, instantiateFar } from './models';

export const DECOR_UPDATE_SECONDS = 0.5;
const SHADOW_MIN_HEIGHT = 3;
// m past the radius that decor is still drawn, and over which each thing dissolves in there: a whole group shown at once would pop up.
const EDGE_PAST = 50;
const EDGE_BAND = 40;
// The same for small things, which are only drawn close by.
const SLIGHT_PAST = 6;
const SLIGHT_BAND = 10;
// The skyline, few and large and well back from the road: the hills to the far end of the haze, the cliffs, mosques and kasbahs a good way past the rest. Not the landmark kasbah, which is some 80 draw calls.
const SKYLINE = /^decor\.(mountains|cliffs|cliff\.[abc]|mosque|kasbah)$/;
const HILLS: Edge = { reach: 1000, band: 150 };
const TALL: Edge = { reach: 600, band: 80 };
const TALL_TOUCH: Edge = { reach: 350, band: 60 };
// Houses close a street's end, so a desktop shows them somewhat further than the rest.
const HOUSE = /^decor\.(house|building)\b/;
const HOUSE_PAST = 130;
// m to a side of the squares decor is grouped in.
const SQUARE = 80;
// m the camera may move before the near and far versions are dealt out again; both lists reach this much past the fading band.
const SPLIT_STEP = 4;
// m further that cells are looked for: more than the fastest vehicle goes in DECOR_UPDATE_SECONDS.
const LOOK_AHEAD = 25;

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
  // Cheap to call every frame: it looks for the cells in reach once per DECOR_UPDATE_SECONDS, and deals out their things again when those changed or the camera has moved SPLIT_STEP.
  update(camera: { x: number; z: number }, nowSeconds: number): void;
  dispose(): void;
}

interface Edge {
  // m from the camera beyond which nothing is seen, and over the last how many of them it dissolves.
  reach: number;
  band: number;
}

// One drawn primitive of a model, shared by every model key that uses the same geometry and material.
interface Primitive {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  castShadow: boolean;
  mesh: THREE.InstancedMesh | null;
  capacity: number;
  // Which side of the switch distance it draws; null is drawn up to its reach.
  side: 'near' | 'far' | null;
  // Each shown instance's foot, for the shader.
  place: THREE.InstancedBufferAttribute | null;
  // m from the camera where it switches to the far version.
  switchAt: number;
  // m from the camera beyond which nothing of it is drawn.
  reach: number;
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
  return withColours(geometry);
}

// Groups placements by the square of the map they stand in: with an edge that hides each on its own, a cell need not follow the road, and finding every plant's place along it takes longer than all the rest here.
function squareCells(placements: readonly DecorPlacement[]): DecorCell[] {
  // The skyline and the houses are one cell with no end, looked through wherever the camera is.
  const skyline: DecorCell = { id: 0, minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity, placements: [] };
  const cells = new Map<number, DecorCell>([[0, skyline]]);
  for (const p of placements) {
    if (SKYLINE.test(p.model) || HOUSE.test(p.model)) {
      skyline.placements.push(p);
      continue;
    }
    const id = (Math.floor(p.x / SQUARE) + 8192) * 16384 + Math.floor(p.z / SQUARE) + 8192;
    let cell = cells.get(id);
    if (!cell) cells.set(id, (cell = { id, minX: p.x, maxX: p.x, minZ: p.z, maxZ: p.z, placements: [] }));
    cell.minX = Math.min(cell.minX, p.x);
    cell.maxX = Math.max(cell.maxX, p.x);
    cell.minZ = Math.min(cell.minZ, p.z);
    cell.maxZ = Math.max(cell.maxZ, p.z);
    cell.placements.push(p);
  }
  return [...cells.values()];
}

// Further than anything is drawn: never fades.
const NEVER = 1e6;

// A model's own texture and vertex colours, or plain white: with and without are two shader programs each.
const whiteMap = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
whiteMap.colorSpace = THREE.SRGBColorSpace;
whiteMap.userData.shared = true;
whiteMap.needsUpdate = true;
// Gives a geometry of the caller's own the white it lacks: one colour for every instance there can be, and so for every vertex.
export function withColours<T extends THREE.BufferGeometry>(geometry: T): T {
  if (!geometry.getAttribute('color')) geometry.setAttribute('color', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3, false, 0x7fffffff));
  return geometry;
}

// The decor's material with what sets one kind of scenery apart, its sway, its side of the switch and how far it is seen, as uniforms: every kind then shares one shader program, and the first frame compiles a third of them. `full` is for the devices with sway and shadows.
function sharedMaterial(source: THREE.Material, { tint, sway, fade, time }: DecorShading, { reach, band }: Edge, full: boolean): THREE.Material {
  const material = decorMaterial(source, { tint, sway: full ? 1 : 0, fade: { side: 'near', distance: fade?.distance ?? NEVER }, time });
  const standard = material as THREE.MeshStandardMaterial;
  standard.vertexColors = true;
  standard.map ??= whiteMap;
  // Leaves are cut out by a uniform where there are no shadows; three.js cuts the shadows by the material's own number.
  const cut = material.alphaTest;
  if (!full) material.alphaTest = 0;
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.decorNear = { value: fade?.side === 'far' ? 0 : 1 };
    shader.uniforms.decorReach = { value: reach };
    shader.uniforms.decorBand = { value: band };
    shader.fragmentShader = `uniform float decorNear;\nvarying float vDecorEdge;\n${shader.fragmentShader.replace('if ( vDecorFade > decorDither ) discard;', 'if ( ( vDecorFade > decorDither ) == ( decorNear > 0.5 ) || vDecorEdge > decorDither ) discard;')}`;
    shader.vertexShader = `uniform float decorReach;\nuniform float decorBand;\nvarying float vDecorEdge;\n${shader.vertexShader.replace('vDecorFade = ', 'vDecorEdge = clamp( ( distance( cameraPosition.xz, instancePlace.xz ) - decorReach ) / decorBand + 1.0, 0.0, 1.0 );\nvDecorFade = ')}`;
    if (!full) {
      shader.uniforms.decorCut = { value: cut };
      shader.fragmentShader = `uniform float decorCut;\n${shader.fragmentShader.replace('#include <alphatest_fragment>', 'if ( diffuseColor.a < decorCut ) discard;')}`;
      return;
    }
    shader.uniforms.decorSway = { value: sway };
    shader.vertexShader = `uniform float decorSway;\n${shader.vertexShader.replace('* 1.000 *', '* decorSway *')}`;
  };
  material.customProgramCacheKey = () => `decor:shared:${full}`;
  return material;
}

// The same for scenery that stands still and is seen at any distance; its geometry needs no `instancePlace`, but `withColours`, and its mesh a colour per instance, or it is a program of its own.
export const standingMaterial = (source: THREE.Material, lite: boolean): THREE.Material => sharedMaterial(source, { tint: null, sway: 0, fade: null, time: { value: 0 } }, { reach: NEVER, band: 1 }, !lite);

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
  const edges: Edge[] = [];
  // Software GL shows few things and keeps showing them whole.
  const edge: Edge = softwareGl ? { reach: NEVER, band: 1 } : { reach: limits.radius + EDGE_PAST, band: EDGE_BAND };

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
    const switchAt = early ? distance * HEAVY_REACH : distance;
    const own = slight ? { reach: distance * (heavy ? HEAVY_REACH : TOWN_VEHICLE.test(key) ? TOWN_VEHICLE_REACH : SLIGHT_REACH) + SLIGHT_PAST, band: SLIGHT_BAND } : softwareGl ? edge : key === 'decor.mountains' ? HILLS : SKYLINE.test(key) ? (touch ? TALL_TOUCH : TALL) : HOUSE.test(key) && !touch ? { reach: limits.radius + HOUSE_PAST, band: 60 } : edge;
    const tinted = decorKind(key) === null ? null : key.startsWith('decor.crop') ? crop : tint;
    const sway = shadows ? swayReach(key) : 0;
    const parts: ModelParts['parts'] = [];
    let height = 0;
    for (const [object, side] of [[root, farRoot ? 'near' : null], [farRoot, 'far']] as const) {
      if (!object) continue;
      object.updateMatrixWorld(true);
      const top = new THREE.Box3().setFromObject(object).max.y;
      if (side !== 'far') height = top;
      object.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        const id = `${mesh.geometry.uuid}|${materialId(mesh.material)}|${side}|${typeof tinted === 'object' && tinted ? 'crop' : tinted}|${sway}|${switchAt}|${own.reach}`;
        let index = byId.get(id);
        if (index === undefined) {
          index = primitives.length;
          byId.set(id, index);
          primitives.push({ geometry: mesh.geometry, material: mesh.material, castShadow: false, mesh: null, capacity: 0, side, place: null, switchAt, reach: own.reach, kept: null });
          edges.push(own);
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
  const cells = softwareGl ? buildCells(usable, route) : squareCells(usable);
  // One placement with a colour of its own gives every mesh a colour buffer: with and without are two shader programs, and the first frame waits for each.
  const coloured = usable.some((p) => p.tint !== undefined);

  // Each cell's instances per primitive. Only how many there are, and so where each block starts, is worked out here; the instances themselves when the cell first comes near.
  const blocks = new Map<number, { count: Int32Array; first: Int32Array }>();
  for (const cell of cells) {
    const count = new Int32Array(primitives.length);
    for (const p of cell.placements) for (const part of models.get(p.model)!.parts) count[part.primitive]!++;
    blocks.set(cell.id, { count, first: Int32Array.from(primitives, (primitive) => primitive.capacity) });
    primitives.forEach((primitive, i) => (primitive.capacity += count[i]!));
  }
  const composed = new Map<number, Instances[]>();
  const compose = new THREE.Matrix4();
  const place = new THREE.Matrix4();
  const euler = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const rgb = new THREE.Color();
  const instancesOf = (cell: DecorCell): Instances[] => {
    const known = composed.get(cell.id);
    if (known) return known;
    const { count, first } = blocks.get(cell.id)!;
    const made = Array.from(count, (n, i): Instances => ({ matrices: new Float32Array(n * 16), places: new Float32Array(n * 3), colours: new Float32Array(n * 3), first: first[i]! }));
    composed.set(cell.id, made);
    const next = new Int32Array(primitives.length);
    for (const p of cell.placements) {
      rgb.set(p.tint ?? 0xffffff);
      euler.setFromAxisAngle(up, p.yaw);
      place.compose(at.set(p.x, p.y, p.z), euler, size.set(p.scale, p.scale, p.scale));
      for (const part of models.get(p.model)!.parts) {
        compose.multiplyMatrices(place, part.local);
        const block = made[part.primitive]!;
        const n = next[part.primitive]!++;
        compose.toArray(block.matrices, n * 16);
        block.places[n * 3] = p.x;
        block.places[n * 3 + 1] = p.y;
        block.places[n * 3 + 2] = p.z;
        rgb.toArray(block.colours, n * 3);
      }
    }
    return made;
  };

  // Geometries made here, to be freed here.
  const made: THREE.BufferGeometry[] = [];
  primitives.forEach((primitive, i) => {
    if (primitive.capacity === 0) return;
    primitive.kept = new Int32Array(primitive.capacity);
    const shading = shadings[i]!;
    const copy = (source: THREE.Material) => {
      const made = sharedMaterial(source, shading, edges[i]!, shadows);
      copies.push(made);
      return made;
    };
    const material = Array.isArray(primitive.material) ? primitive.material.map(copy) : copy(primitive.material);
    primitive.place = new THREE.InstancedBufferAttribute(new Float32Array(primitive.capacity * 3), 3);
    primitive.place.setUsage(THREE.DynamicDrawUsage);
    const geometry = withPlaces(primitive.geometry, primitive.place);
    made.push(geometry);
    const mesh = new THREE.InstancedMesh(geometry, material, primitive.capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    // The matrices change with the visible set, so a bounding sphere taken once would be wrong.
    mesh.frustumCulled = false;
    mesh.castShadow = primitive.castShadow;
    if (coloured) {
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

  // Only the instances in use go to the GPU, not the whole buffer sized for the course.
  const upload = (attribute: THREE.InstancedBufferAttribute, count: number) => {
    attribute.clearUpdateRanges();
    if (count === 0) return;
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  };

  const rebuild = () => {
    const near = shown.map(instancesOf);
    primitives.forEach((primitive, i) => {
      const mesh = primitive.mesh;
      if (!mesh) return;
      const target = mesh.instanceMatrix.array as Float32Array;
      const feet = primitive.place!.array as Float32Array;
      // A near version is kept up to the far end of the band, a far one from its near end.
      const from = primitive.side === 'far' ? primitive.switchAt - FADE_HALF_WIDTH - SPLIT_STEP : 0;
      const to = Math.min(primitive.reach, primitive.side === 'near' ? primitive.switchAt + FADE_HALF_WIDTH : Infinity) + SPLIT_STEP;
      const hues = coloured ? (mesh.instanceColor!.array as Float32Array) : undefined;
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
          feet[count * 3 + n] = block.places[k * 3 + n]!;
          if (hues) hues[count * 3 + n] = block.colours[k * 3 + n]!;
        }
        count++;
      };
      for (const cell of near) {
        const block = cell[i]!;
        const n = block.places.length / 3;
        for (let k = 0; k < n; k++) {
          const away = Math.hypot(block.places[k * 3]! - split.x, block.places[k * 3 + 2]! - split.z);
          if (away >= from && away <= to) keep(block, k);
        }
      }
      if (same && count === mesh.count) return;
      mesh.count = count;
      mesh.visible = count > 0;
      upload(mesh.instanceMatrix, count);
      upload(primitive.place!, count);
      if (coloured) upload(mesh.instanceColor!, count);
    });
  };

  return {
    group,
    update(camera, nowSeconds) {
      time.value = nowSeconds;
      const moved = Math.hypot(camera.x - split.x, camera.z - split.z) >= SPLIT_STEP;
      let changed = false;
      if (nowSeconds - lastUpdate >= DECOR_UPDATE_SECONDS) {
        lastUpdate = nowSeconds;
        const visible = softwareGl ? visibleCells(cells, camera, limits.radius, limits.cap) : visibleCells(cells, camera, edge.reach + SPLIT_STEP + LOOK_AHEAD);
        changed = !shownAny || visible.length !== shown.length || !visible.every((cell, i) => cell === shown[i]);
        shown = visible;
        shownAny = true;
      }
      if (changed || moved) {
        split.x = camera.x;
        split.z = camera.z;
      }
      if (changed || moved) rebuild();
    },
    dispose() {
      // Geometry and textures belong to the loaded models; the instance buffers and the tinted copies are ours.
      for (const primitive of primitives) primitive.mesh?.dispose();
      for (const copy of copies) copy.dispose();
      for (const geometry of made) {
        // The other buffers are the loaded model's: taken off first, so that they stay on the GPU.
        geometry.setIndex(null);
        for (const [name, attribute] of Object.entries(geometry.attributes)) if (!(attribute instanceof THREE.InstancedBufferAttribute)) geometry.deleteAttribute(name);
        geometry.dispose();
      }
      made.length = 0;
      group.clear();
    },
  };
}
