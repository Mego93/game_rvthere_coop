import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODELS_BASE_URL, type ModelKey } from '../modelManifest';
import { loadModels, markShared } from '../models';
import { loadRoomModels, PALAIS_MODELS } from '../palaisModels';
import { TERMINAL_TEXTURE_FILES, type TerminalAssets, type TerminalModelName } from '../terminal/terminalAssets';

// The files the lounge shows, all of them already in the game.
export const LOUNGE_MODEL_NAMES = [
  'airliner', 'lantern', 'cafe-counter', 'cafe-table', 'potted-palm', 'lounge-sofa', 'lounge-chesterfield', 'lounge-armchair', 'vending-machine', 'baggage-tug', 'fuel-truck',
] as const satisfies readonly TerminalModelName[];

export const LOUNGE_GAME_MODELS: readonly ModelKey[] = ['airport.luggageTrolley', 'airport.suitcaseRolling', 'villa.fruitBowl', 'villa.bread'];
export const LOUNGE_ROOM_MODELS = { cake: PALAIS_MODELS.cake, bottles: PALAIS_MODELS.bottles };

let loading: Promise<TerminalAssets> | null = null;

async function load(lite: boolean): Promise<TerminalAssets> {
  const models = new Map<string, THREE.Object3D>();
  const textures: TerminalAssets['textures'] = {};
  const gltf = new GLTFLoader();
  const image = new THREE.TextureLoader();
  const warn = (file: string) => (error: unknown) => console.warn(`lounge file ${file} failed to load`, error);
  await Promise.all([
    loadModels(LOUNGE_GAME_MODELS),
    loadRoomModels(LOUNGE_ROOM_MODELS, lite),
    ...LOUNGE_MODEL_NAMES.map((name) =>
      gltf.loadAsync(`${MODELS_BASE_URL}terminal/${name}.glb`).then((file) => {
        file.scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (mesh.isMesh) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) markShared(mesh.geometry, material);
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
export function loadLoungeAssets(lite: boolean): Promise<TerminalAssets> {
  loading ??= load(lite);
  return loading;
}
