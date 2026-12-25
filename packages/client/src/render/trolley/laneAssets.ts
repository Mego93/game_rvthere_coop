import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODELS_BASE_URL, type ModelKey } from '../modelManifest';
import { markShared } from '../models';
import { TERMINAL_TEXTURE_FILES, type TerminalAssets, type TerminalModelName } from '../terminal/terminalAssets';

// Sunday's airport models that the lane shows again, and no others: a phone does not fetch what it never sees.
export const LANE_MODEL_NAMES = [
  'airliner', 'lantern', 'toilet-door', 'cafe-counter', 'cafe-table', 'potted-palm', 'vending-machine', 'baggage-belt', 'shelf-goods', 'shelf-bottles', 'dutyfree-display',
  'book-rack', 'sweets-stand', 'lounge-sofa', 'lounge-chesterfield', 'lounge-armchair', 'plane-seats', 'galley', 'baggage-tug', 'fuel-truck', 'aircraft-stair', 'info-desk',
] as const satisfies readonly TerminalModelName[];

// Those that come with the page.
export const LANE_GAME_MODELS: readonly ModelKey[] = ['airport.luggageTrolley', 'airport.suitcaseRolling', 'airport.seatsRow', 'airport.baggageCart'];

let loading: Promise<TerminalAssets> | null = null;

async function load(): Promise<TerminalAssets> {
  const models = new Map<string, THREE.Object3D>();
  const textures: TerminalAssets['textures'] = {};
  const gltf = new GLTFLoader();
  const image = new THREE.TextureLoader();
  const warn = (file: string) => (error: unknown) => console.warn(`lane file ${file} failed to load`, error);
  await Promise.all([
    ...LANE_MODEL_NAMES.map((name) =>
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
export function loadLaneAssets(): Promise<TerminalAssets> {
  loading ??= load();
  return loading;
}
