import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODELS_BASE_URL } from './modelManifest';

// The simpler versions of the models the arrival draws, in one file without pictures: the i-th mesh of a version takes the material of the i-th mesh of the model itself.

export const LIGHT_FILE = 'arrival/light.glb';

export interface LightPart {
  geometry: THREE.BufferGeometry;
  // Its place under the root of the model's own file.
  matrix: THREE.Matrix4;
}
export interface LightModel {
  mid: readonly LightPart[];
  far: readonly LightPart[];
}
// By the model's file name without its folder and ending; null for a model that has no simpler version.
export type LightPack = (name: string) => LightModel | null;

export function lightPack(scene: THREE.Object3D): LightPack {
  scene.updateMatrixWorld(true);
  const versions = new Map<string, LightPart[]>();
  for (const root of scene.children) {
    const parts: LightPart[] = [];
    const back = root.matrixWorld.clone().invert();
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) parts.push({ geometry: mesh.geometry, matrix: back.clone().multiply(mesh.matrixWorld) });
    });
    versions.set(root.name, parts);
  }
  return (name) => {
    const mid = versions.get(`${name}__mid`);
    const far = versions.get(`${name}__far`);
    return mid && far ? { mid, far } : null;
  };
}

export const lightName = (file: string): string => file.replace(/^.*\//, '').replace(/\.glb$/, '');

let loading: Promise<LightPack | null> | null = null;

// Never rejects: without the file everything is drawn in full.
export function loadLightPack(): Promise<LightPack | null> {
  loading ??= new GLTFLoader().loadAsync(MODELS_BASE_URL + LIGHT_FILE).then(
    (file) => lightPack(file.scene),
    (error: unknown) => {
      console.warn(`model ${LIGHT_FILE} failed to load`, error);
      return null;
    },
  );
  return loading;
}
