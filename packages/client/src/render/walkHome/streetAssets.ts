import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODELS_BASE_URL } from '../modelManifest';
import { markShared } from '../models';

// The one file the street fetches by itself; the tree and the suitcase come with the game's models.
export interface StreetAssets {
  fountain: THREE.Object3D | null;
}

export const FOUNTAIN_FILE = 'paris/fountain.glb';
// The game's models the street instantiates; the tree is course scenery, so whoever starts the walk loads it first.
export const STREET_MODELS = ['decor.broadleaf', 'airport.suitcaseRolling'] as const;

let loading: Promise<StreetAssets> | null = null;

async function load(): Promise<StreetAssets> {
  try {
    const file = await new GLTFLoader().loadAsync(`${MODELS_BASE_URL}${FOUNTAIN_FILE}`);
    file.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) for (const material of [mesh.material].flat()) markShared(mesh.geometry, material);
    });
    return { fountain: file.scene };
  } catch (error) {
    console.warn(`street file ${FOUNTAIN_FILE} failed to load`, error);
    return { fountain: null };
  }
}

// Never rejects; the file is fetched once.
export function loadStreetAssets(): Promise<StreetAssets> {
  loading ??= load();
  return loading;
}
