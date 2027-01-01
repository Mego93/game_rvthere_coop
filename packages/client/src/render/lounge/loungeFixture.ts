import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ModelKey } from '../modelManifest';
import { loadManifestModel } from '../modelTestHelper';
import { loadRoomModels } from '../palaisModels';
import type { TerminalAssets } from '../terminal/terminalAssets';
import { LOUNGE_GAME_MODELS, LOUNGE_MODEL_NAMES, LOUNGE_ROOM_MODELS } from './loungeAssets';

// Test only: the lounge's models read from their real files.

const PUBLIC = join(import.meta.dirname, '../../../public');

export async function readLoungeAssets(): Promise<{ assets: TerminalAssets; game: (key: ModelKey) => THREE.Object3D | null }> {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const read = async (file: string) => {
    const bytes = readFileSync(join(PUBLIC, 'models', file));
    return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  };
  const models = new Map<string, THREE.Object3D>();
  for (const name of LOUNGE_MODEL_NAMES) models.set(name, await read(`terminal/${name}.glb`));
  const own = new Map<ModelKey, THREE.Object3D>();
  for (const key of LOUNGE_GAME_MODELS) own.set(key, await loadManifestModel(key, true));
  await loadRoomModels(LOUNGE_ROOM_MODELS, true, read);
  return { assets: { model: (name) => models.get(name) ?? null, textures: {} }, game: (key) => own.get(key)?.clone() ?? null };
}
