import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HUMAN_FILES, MODEL_MANIFEST, modelFile, type ModelEntry, type ModelKey } from './modelManifest';
import { prepareModel, type HumanSources } from './models';

// Test only: a manifest model parsed from its file in Node (textures are not decoded, geometry and materials are real) and prepared the way the game's loader prepares it.
export async function loadManifestModel(key: ModelKey, phone = false): Promise<THREE.Group> {
  const entry: ModelEntry = MODEL_MANIFEST[key];
  const bytes = readFileSync(join(import.meta.dirname, '../../public/models', modelFile(entry, phone)));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  return prepareModel(gltf.scene, entry.targetSize, entry.pack);
}

async function parse(file: string) {
  const bytes = readFileSync(join(import.meta.dirname, '../../public/models', file));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

// The real human files as the loader keeps them.
export async function loadHumanSources(): Promise<HumanSources> {
  const [body, motion] = await Promise.all([parse(HUMAN_FILES.body), parse(HUMAN_FILES.clips)]);
  return { body: body.scene, clips: motion.animations };
}
