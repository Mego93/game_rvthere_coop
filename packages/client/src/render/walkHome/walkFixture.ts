import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ModelKey } from '../modelManifest';
import { loadManifestModel } from '../modelTestHelper';
import { FOUNTAIN_FILE, type StreetAssets } from './streetAssets';
import type { WalkView } from '@lodgy/shared';

// Test only: the street's models read from their real files, and a view of the walk to draw.

const PUBLIC = join(import.meta.dirname, '../../../public');

export async function readWalkAssets(): Promise<{ assets: StreetAssets; game: (key: ModelKey) => THREE.Object3D | null }> {
  const loader = new GLTFLoader();
  const bytes = readFileSync(join(PUBLIC, 'models', FOUNTAIN_FILE));
  const fountain = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  const own = new Map<ModelKey, THREE.Object3D>();
  for (const key of ['decor.broadleaf', 'airport.suitcaseRolling'] as const) own.set(key, await loadManifestModel(key, true));
  return { assets: { fountain }, game: (key) => own.get(key)?.clone() ?? null };
}

// A canvas that takes every drawing call and draws nothing, so that cards and signs are there to be counted.
export function stubDocument(): Record<string, unknown> {
  const context: unknown = new Proxy({}, { get: (_t, key) => (key === 'measureText' ? (text: string) => ({ width: text.length * 20 }) : () => ({ addColorStop: () => {} })), set: () => true });
  return { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => context, addEventListener: () => {} }) };
}

export const walkView = (x: number, extra: Partial<WalkView> = {}): WalkView => ({ x, speed: 1.3, facing: 1, alone: false, door: null, phase: 'street', phaseSeconds: x / 1.3, left: null, seed: 1, ...extra });
