import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ModelKey } from '../modelManifest';
import { loadManifestModel } from '../modelTestHelper';
import type { TerminalAssets } from '../terminal/terminalAssets';
import { LANE_GAME_MODELS, LANE_MODEL_NAMES } from './laneAssets';
import type { LaneFigure, LaneFrame } from './laneScene';
import { floorAt, newRun, runView, type RunView } from './shared';

// Test only: the lane's models read from their real files, and a frame of the run to draw.

const PUBLIC = join(import.meta.dirname, '../../../public');

export async function readLaneAssets(): Promise<{ assets: TerminalAssets; game: (key: ModelKey) => THREE.Object3D | null }> {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_NO_TEXTURES', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  const models = new Map<string, THREE.Object3D>();
  for (const name of LANE_MODEL_NAMES) {
    const bytes = readFileSync(join(PUBLIC, 'models/terminal', `${name}.glb`));
    models.set(name, (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene);
  }
  const own = new Map<ModelKey, THREE.Object3D>();
  for (const key of LANE_GAME_MODELS) own.set(key, await loadManifestModel(key, true));
  return { assets: { model: (name) => models.get(name) ?? null, textures: {} }, game: (key) => own.get(key)?.clone() ?? null };
}

export const figure = (id: CharacterId, x: number, extra: Partial<LaneFigure> = {}): LaneFigure => ({ id, x, y: floorAt(x), yaw: -Math.PI / 2, vy: 0, grounded: true, stance: 'stand', deep: false, ...extra });

export function frame(x: number, ids: readonly CharacterId[], view: Partial<RunView> = {}): LaneFrame {
  return { view: { ...runView(newRun({ seed: 1, present: ids.length })), x, ...view }, present: ids, figures: ids.filter((id) => id !== 'luiz').map((id, i) => figure(id, Math.max(0.6, x - 3 + i * 1.6))) };
}
