import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODELS_BASE_URL } from '../modelManifest';
import { markShared } from '../models';

// The terminal's own files (round 4 set B), loaded only when the arrival is: not part of the game's preload.
export const TERMINAL_MODEL_NAMES = [
  'airliner', 'jetbridge', 'aircraft-stair', 'stairs', 'escalator', 'scanner-arch', 'lantern', 'toilet-door', 'coffee-machine',
  'info-desk', 'cafe-counter', 'cafe-table', 'flight-board', 'potted-palm', 'vending-machine', 'passport-booth', 'queue-post', 'xray-belt',
  'baggage-belt', 'shelf-goods', 'shelf-bottles', 'dutyfree-display', 'book-rack', 'sweets-stand', 'lounge-sofa', 'lounge-chesterfield',
  'lounge-armchair', 'plane-seats', 'galley', 'baggage-tug', 'fuel-truck', 'floodlight',
] as const;
export type TerminalModelName = (typeof TERMINAL_MODEL_NAMES)[number];
export const TERMINAL_TEXTURE_FILES = { zellige: 'terminal/zellige.jpg', plaster: 'terminal/plaster.jpg' } as const;

export interface TerminalAssets {
  // The loaded scene of a file, in its own metres and origin; null when it did not load.
  model(name: TerminalModelName): THREE.Object3D | null;
  textures: Partial<Record<keyof typeof TERMINAL_TEXTURE_FILES, THREE.Texture>>;
}

let loading: Promise<TerminalAssets> | null = null;

async function load(): Promise<TerminalAssets> {
  const models = new Map<TerminalModelName, THREE.Object3D>();
  const textures: TerminalAssets['textures'] = {};
  const gltf = new GLTFLoader();
  const image = new THREE.TextureLoader();
  const warn = (file: string) => (error: unknown) => console.warn(`terminal file ${file} failed to load`, error);
  await Promise.all([
    ...TERMINAL_MODEL_NAMES.map((name) =>
      gltf.loadAsync(`${MODELS_BASE_URL}terminal/${name}.glb`).then((file) => {
        file.scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) markShared(mesh.geometry, material);
        });
        models.set(name, file.scene);
      }, warn(name)),
    ),
    ...(Object.keys(TERMINAL_TEXTURE_FILES) as (keyof typeof TERMINAL_TEXTURE_FILES)[]).map((key) =>
      image.loadAsync(`/textures/${TERMINAL_TEXTURE_FILES[key]}`).then((texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = 8;
        texture.userData.shared = true;
        textures[key] = texture;
      }, warn(key)),
    ),
  ]);
  return { model: (name) => models.get(name) ?? null, textures };
}

// Never rejects; the files are fetched once.
export function loadTerminalAssets(): Promise<TerminalAssets> {
  loading ??= load();
  return loading;
}
