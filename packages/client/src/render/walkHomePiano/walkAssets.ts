import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODELS_BASE_URL } from '../modelManifest';
import { markShared } from '../models';

// The street's own files: the piano, and the pavement's texture the game already has.

export const WALK_PIANO_FILE = 'walkHomePiano/upright-piano.glb';
// The game's models the street instantiates.
export const WALK_MODELS = ['airport.suitcaseRolling', 'airport.planterUrn', 'airport.bench', 'airport.bin', 'prop.scooter'] as const;
export const WALK_TEXTURE_FILES = { paving: 'paving-large/diffuse.jpg' } as const;

export interface WalkAssets {
  // The loaded scene in its own metres: ground at y 0, the keyboard facing -x; null when it did not load.
  piano: THREE.Object3D | null;
  textures: Partial<Record<keyof typeof WALK_TEXTURE_FILES, THREE.Texture>>;
}

let loading: Promise<WalkAssets> | null = null;

async function load(): Promise<WalkAssets> {
  const assets: WalkAssets = { piano: null, textures: {} };
  const warn = (file: string) => (error: unknown) => console.warn(`street file ${file} failed to load`, error);
  const image = new THREE.TextureLoader();
  await Promise.all([
    new GLTFLoader()
      .loadAsync(MODELS_BASE_URL + WALK_PIANO_FILE)
      .then((file) => {
        file.scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (mesh.isMesh) for (const material of [mesh.material].flat()) markShared(mesh.geometry, material);
        });
        assets.piano = file.scene;
      })
      .catch(warn(WALK_PIANO_FILE)),
    ...(Object.keys(WALK_TEXTURE_FILES) as (keyof typeof WALK_TEXTURE_FILES)[]).map((key) =>
      image
        .loadAsync(`/textures/${WALK_TEXTURE_FILES[key]}`)
        .then((texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
          texture.anisotropy = 8;
          texture.userData.shared = true;
          assets.textures[key] = texture;
        })
        .catch(warn(WALK_TEXTURE_FILES[key])),
    ),
  ]);
  return assets;
}

// Never rejects; the files are fetched once.
export function loadWalkAssets(): Promise<WalkAssets> {
  loading ??= load();
  return loading;
}
