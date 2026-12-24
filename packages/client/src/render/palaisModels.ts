import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODELS_BASE_URL } from './modelManifest';

// The restaurant's own models. Each file is one mesh with one picture; near/ and phone/ hold it under one name.
export interface RoomModelEntry {
  file: string;
  phone: string;
  // Metres: the longest side.
  size: number;
  // Turns the file's front to -z.
  turn: number;
  gloss: number;
  metal: number;
  // Darkens or gilds what the file has too bright.
  tint: number;
}

const entry = (pack: string, name: string, size: number, turn = 0, gloss = 0.3, metal = 0, tint = 0xffffff): RoomModelEntry => ({ file: `${pack}/near/${name}.glb`, phone: `${pack}/phone/${name}.glb`, size, turn, gloss, metal, tint });

export const PALAIS_MODELS = {
  chair: entry('palais', 'chair', 1.2, Math.PI / 2, 0.45),
  'guest-chair': entry('palais', 'guest-chair', 0.95, Math.PI, 0.4),
  'wing-chair': entry('palais', 'wing-chair', 0.95, Math.PI / 2, 0.35),
  candelabra: entry('palais', 'candelabra', 0.42, Math.PI / 2, 0.8, 0.5),
  'candle-stand': entry('palais', 'candle-stand', 1.55, 0, 0.7, 0.6, 0xffc777),
  chandelier: entry('palais', 'chandelier', 1.7, 0, 0.9, 0.7, 0xffc46a),
  violin: entry('palais', 'violin', 0.56, 0, 0.7),
  lute: entry('palais', 'lute', 0.86, Math.PI, 0.5, 0, 0xc98a4e),
  darbuka: entry('palais', 'darbuka', 0.4, 0, 0.6),
  tambourine: entry('palais', 'tambourine', 0.27, 0, 0.4),
  monstera: entry('palais', 'monstera', 1.5, 0, 0.5),
  strelitzia: entry('palais', 'strelitzia', 2.2, 0, 0.5),
  areca: entry('palais', 'areca', 1.3, 0, 0.4),
  alocasia: entry('palais', 'alocasia', 1.2, 0, 0.5),
  camera: entry('palais', 'camera', 0.2, Math.PI, 0.6),
  cake: entry('palais', 'cake', 0.36, 0, 0.5),
  'ice-bucket': entry('palais', 'ice-bucket', 0.34, 0, 0.9, 0.5),
  fanous: entry('palais', 'fanous', 0.6, 0, 0.7),
  'star-lamp': entry('palais', 'star-lamp', 0.75, 0, 0.8, 0.5, 0xffc46a),
  urn: entry('palais', 'urn', 1.05, 0, 0.3),
  brazier: entry('palais', 'brazier', 0.5, 0, 0.5, 0.4),
  roses: entry('palais', 'roses', 0.4, 0, 0.3),
  'wall-lamp': entry('palais', 'wall-lamp', 0.55, -Math.PI / 2, 0.7, 0.4, 0xffcf8a),
  frame: entry('palais', 'frame', 1.6, Math.PI, 0.8, 0.6),
  bottles: entry('palais', 'bottles', 0.36, 0, 0.9),
} satisfies Record<string, RoomModelEntry>;

export type PalaisModel = keyof typeof PALAIS_MODELS;
export const roomEntry = entry;

export interface RoomModel {
  // The bottom centre at the origin, the front to -z, `size` metres on its longest side.
  geometry: THREE.BufferGeometry;
  map: THREE.Texture | null;
  cutout: boolean;
}

const loaded = new Map<string, RoomModel>();
const fetching = new Map<string, Promise<void>>();
let loader: GLTFLoader | null = null;

export type ReadModel = (file: string) => Promise<THREE.Object3D>;
const fromPage: ReadModel = async (file) => (await (loader ??= new GLTFLoader()).loadAsync(MODELS_BASE_URL + file)).scene;

function prepare(scene: THREE.Object3D, want: RoomModelEntry): RoomModel {
  scene.updateMatrixWorld(true);
  let mesh: THREE.Mesh | null = null;
  scene.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) mesh ??= node as THREE.Mesh;
  });
  if (!mesh) throw new Error('model without a mesh');
  const found = mesh as THREE.Mesh;
  const geometry = found.geometry.clone().applyMatrix4(found.matrixWorld).rotateY(want.turn);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = box.getSize(new THREE.Vector3());
  const scale = want.size / Math.max(size.x, size.y, size.z);
  geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2).scale(scale, scale, scale);
  geometry.computeBoundingBox();
  geometry.userData.shared = true;
  const material = found.material as THREE.MeshStandardMaterial;
  if (material.map) material.map.userData.shared = true;
  return { geometry, map: material.map ?? null, cutout: material.alphaTest > 0 };
}

// Fetches each model once; one that fails is left out and its place is filled by a plain shape. Never rejects.
export async function loadRoomModels(models: Readonly<Record<string, RoomModelEntry>>, lite: boolean, read: ReadModel = fromPage): Promise<void> {
  await Promise.all(Object.values(models).map((want) => {
    let task = fetching.get(want.file);
    if (!task) {
      task = read(lite ? want.phone : want.file).then((scene) => void loaded.set(want.file, prepare(scene, want))).catch((error: unknown) => {
        console.warn(`model ${want.file} failed to load`, error);
        fetching.delete(want.file);
      });
      fetching.set(want.file, task);
    }
    return task;
  }));
}

export const roomModel = (want: RoomModelEntry): RoomModel | null => loaded.get(want.file) ?? null;
export const loadPalaisModels = (lite: boolean): Promise<void> => loadRoomModels(PALAIS_MODELS, lite);
