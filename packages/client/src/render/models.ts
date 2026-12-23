import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { isCourseModel } from './courseModels';
import { HUMAN_FILES, MODEL_KEYS, MODEL_MANIFEST, MODELS_BASE_URL, modelFile, type ModelEntry, type ModelKey, type ModelTarget } from './modelManifest';
import { dressTent } from './tentLook';

interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface Fit {
  scale: Vec3Like;
  offset: Vec3Like;
}

// scale applies to the model; offset is the position of the scaled model that puts the bottom centre of its box at the origin.
export function fitToTarget(box: { min: Vec3Like; max: Vec3Like }, target: ModelTarget): Fit {
  const size = { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z };
  const wanted = typeof target === 'number' ? { x: target, y: target, z: target } : target;
  if (!(size.x > 0 || size.y > 0 || size.z > 0)) throw new Error('model has an empty bounding box');
  if (!(wanted.x > 0 && wanted.y > 0 && wanted.z > 0)) throw new Error('target size must be positive');
  let scale: Vec3Like;
  if (typeof target === 'number') {
    const s = target / Math.max(size.x, size.y, size.z);
    scale = { x: s, y: s, z: s };
  } else {
    const per = (want: number, have: number) => (have > 0 ? want / have : 1);
    scale = { x: per(wanted.x, size.x), y: per(wanted.y, size.y), z: per(wanted.z, size.z) };
  }
  return {
    scale,
    offset: {
      x: (-(box.min.x + box.max.x) / 2) * scale.x,
      y: -box.min.y * scale.y,
      z: (-(box.min.z + box.max.z) / 2) * scale.z,
    },
  };
}

// Shared resources outlive a scene; disposeScene skips anything flagged here.
export function markShared(geometry: THREE.BufferGeometry | undefined, material: THREE.Material | undefined): void {
  if (geometry) geometry.userData.shared = true;
  if (!material) return;
  material.userData.shared = true;
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) value.userData.shared = true;
  }
}

// KHR_materials_unlit loads as MeshBasicMaterial; lit materials let the sky and sun shade the model.
function lit(material: THREE.Material): THREE.Material {
  const basic = material as THREE.MeshBasicMaterial;
  if (!basic.isMeshBasicMaterial) return material;
  const standard = new THREE.MeshStandardMaterial({
    name: basic.name,
    color: basic.color,
    map: basic.map,
    vertexColors: basic.vertexColors,
    transparent: basic.transparent,
    opacity: basic.opacity,
    alphaTest: basic.alphaTest,
    side: basic.side,
    roughness: 1,
    metalness: 0,
  });
  basic.dispose();
  return standard;
}

// Models in this pack keep the materials they came with.
const UNTOUCHED_PACKS = new Set(['real']);

// Sketchfab models keep their colours but several came fully metallic, which reads black without a matching sky.
const SKETCHFAB_MAX_MAPPED_METAL = 0.4;

function matte(material: THREE.Material, pack: string | undefined): THREE.Material {
  const standard = material as THREE.MeshStandardMaterial;
  if (UNTOUCHED_PACKS.has(pack ?? '') || !standard.isMeshStandardMaterial) return material;
  if (!standard.metalnessMap) standard.metalness = 0;
  else if (pack === 'sketchfab') standard.metalness = Math.min(standard.metalness, SKETCHFAB_MAX_MAPPED_METAL);
  return material;
}

// Wraps a loaded scene in a root whose origin is the bottom centre and whose size matches the target.
export function prepareModel(scene: THREE.Object3D, target: ModelTarget, pack?: string): THREE.Group {
  scene.updateMatrixWorld(true);
  const { scale, offset } = fitToTarget(new THREE.Box3().setFromObject(scene), target);
  const converted = new Map<THREE.Material, THREE.Material>();
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const swap = (material: THREE.Material) => {
      let next = converted.get(material);
      if (!next) {
        next = matte(lit(material), pack);
        converted.set(material, next);
      }
      markShared(mesh.geometry, next);
      return next;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  scene.scale.set(scale.x, scale.y, scale.z);
  scene.position.set(offset.x, offset.y, offset.z);
  const root = new THREE.Group();
  root.add(scene);
  return root;
}

export interface FitSize {
  x?: number;
  y?: number;
  z?: number;
}

// A model turned by `yaw` and stretched to the given box in metres (axes left out follow the mean of the others); the wrapper's origin is the bottom centre.
export function fitted(model: THREE.Object3D, size: FitSize, yaw = 0): THREE.Group {
  const inner = new THREE.Group();
  inner.add(model);
  inner.rotation.y = yaw;
  const wrapper = new THREE.Group();
  wrapper.add(inner);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrapper);
  const have = { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z };
  const ratios = (['x', 'y', 'z'] as const).map((axis) => (size[axis] !== undefined && have[axis] > 0 ? size[axis]! / have[axis] : null));
  const known = ratios.filter((r): r is number => r !== null);
  if (known.length === 0) return wrapper;
  const mean = known.reduce((a, b) => a + b, 0) / known.length;
  wrapper.scale.set(ratios[0] ?? mean, ratios[1] ?? mean, ratios[2] ?? mean);
  inner.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  return wrapper;
}

// Casting and receiving shadows on every mesh of a model instance.
export function shadowed<T extends THREE.Object3D>(root: T): T {
  root.traverse((object) => {
    object.castShadow = true;
    object.receiveShadow = true;
  });
  return root;
}

const templates = new Map<ModelKey, THREE.Group>();
const clips = new Map<ModelKey, THREE.AnimationClip[]>();
let preloading: Promise<void> | null = null;

export interface HumanSources {
  body: THREE.Object3D;
  clips: readonly THREE.AnimationClip[];
}
let human: HumanSources | null = null;

// Null until both files have loaded.
export function humanSources(): HumanSources | null {
  return human;
}

export function hasModel(key: string): boolean {
  return templates.has(key as ModelKey);
}

// The animation clips of a model's file; they target node names, so they play on any instantiate() clone.
export function animationsOf(key: string): readonly THREE.AnimationClip[] {
  return clips.get(key as ModelKey) ?? [];
}

export function instantiate(key: string): THREE.Group | null {
  return templates.get(key as ModelKey)?.clone() ?? null;
}

// The keys the page loads for every course; the buggy comes in a full and a light one, and only one is drawn.
function pageKeys(light: boolean): ModelKey[] {
  const unused: ModelKey = light ? 'vehicle.buggy' : 'vehicle.buggy.phone';
  return MODEL_KEYS.filter((key) => key !== unused && !isCourseModel(key));
}

export function modelFiles(light: boolean): string[] {
  return [...new Set(pageKeys(light).flatMap((key) => filesOf(key, light)))];
}

function filesOf(key: ModelKey, light: boolean): string[] {
  const entry: ModelEntry = MODEL_MANIFEST[key];
  return [modelFile(entry, light), ...(entry.far ? [entry.far] : [])];
}

interface Loaded {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

const fetched = new Map<string, Promise<Loaded | null>>();
const settled = new Set<ModelKey>();
const farTemplates = new Map<ModelKey, THREE.Group>();
let loader: GLTFLoader | null = null;
// Set by the preload: phones and software GL fetch the light files.
let lightDevice = false;

// The race kit's houses and the cliffs carry the same texture in file after file: one material per name and size, so it is uploaded once and batched.
const atlasMaterials = new Map<string, THREE.Material>();

function shareAtlas(scene: THREE.Object3D, file: string): void {
  if (!file.startsWith('race/')) return;
  const size = file.startsWith('race/near/') ? 'near' : 'small';
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material as THREE.Material;
    if (material.name !== 'kit' && !material.name.startsWith('cliff')) return;
    const key = `${material.name}:${size}`;
    const shared = atlasMaterials.get(key);
    if (shared) node.material = shared;
    else atlasMaterials.set(key, material);
  });
}

export const isLightDevice = (): boolean => lightDevice;

// Each file is fetched once; a failed one logs once and is null.
function fetchFile(file: string): Promise<Loaded | null> {
  let found = fetched.get(file);
  if (!found) {
    loader ??= new GLTFLoader();
    found = loader.loadAsync(MODELS_BASE_URL + file).then((loaded) => {
      shareAtlas(loaded.scene, file);
      return loaded;
    }).catch((error: unknown) => {
      console.warn(`model ${file} failed to load`, error);
      return null;
    });
    fetched.set(file, found);
  }
  return found;
}

async function loadKey(key: ModelKey, light: boolean): Promise<void> {
  const entry: ModelEntry = MODEL_MANIFEST[key];
  const [near, far] = await Promise.all([fetchFile(modelFile(entry, light)), entry.far ? fetchFile(entry.far) : null]);
  if (settled.has(key)) return;
  settled.add(key);
  try {
    // Keys that share a file each normalise their own copy of the node tree; geometry and materials stay shared.
    if (near) {
      const prepared = prepareModel(near.scene.clone(), entry.targetSize, entry.pack);
      // The tent file is plain white; its canopy and stripes are dressed in code.
      if (key === 'decor.tent') dressTent(prepared);
      templates.set(key, prepared);
      clips.set(key, near.animations);
    }
    if (near && far) farTemplates.set(key, prepareModel(far.scene.clone(), entry.targetSize, entry.pack));
  } catch (error) {
    console.warn(`model ${key} could not be prepared`, error);
  }
}

// Whether there is nothing left to wait for, loaded or failed.
export const haveModels = (keys: readonly ModelKey[]): boolean => keys.every((key) => settled.has(key));

// Fetches what a course draws; never rejects.
export async function loadModels(keys: readonly ModelKey[]): Promise<void> {
  await Promise.all([...new Set(keys)].filter((key) => !settled.has(key)).map((key) => loadKey(key, lightDevice)));
}

// Runs `build` now when the models are in, else once they are, unless the caller has stopped by then.
export function withModels(keys: readonly ModelKey[], stopped: () => boolean, build: () => void): void {
  if (haveModels(keys)) build();
  else void loadModels(keys).then(() => { if (!stopped()) build(); });
}

export function instantiateFar(key: string): THREE.Group | null {
  return farTemplates.get(key as ModelKey)?.clone() ?? null;
}

async function load(light: boolean, onProgress?: (done: number, total: number) => void): Promise<void> {
  lightDevice = light;
  const keys = pageKeys(light);
  const files = modelFiles(light);
  let done = 0;
  const total = files.length + Object.keys(HUMAN_FILES).length;
  const step = () => onProgress?.(++done, total);
  const humanFiles = Promise.all([HUMAN_FILES.body, HUMAN_FILES.clips].map((file) => fetchFile(file).finally(step)));
  await Promise.all(files.map((file) => fetchFile(file).finally(step)));
  const [body, motion] = await humanFiles;
  if (body && motion) human = { body: body.scene, clips: motion.animations };
  await Promise.all(keys.map((key) => loadKey(key, light)));
}

// Never rejects: a failed file logs once and its keys stay without a model.
export function preloadAssets(light: boolean, onProgress?: (done: number, total: number) => void): Promise<void> {
  preloading ??= load(light, onProgress).catch((error) => console.warn('model preload failed', error));
  return preloading;
}
