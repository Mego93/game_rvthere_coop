import * as THREE from 'three';
import type { WeekPicture } from '../../../../shared/src/story/homeward/types';
import { haveModels, instantiate, loadModels } from '../models';
import { Stage, WEEK_PICTURE_ASPECT, type WeekDeps } from './weekKit';
import { SETS, WEEK_SET_MODELS } from './weekSets';

export { WEEK_PICTURE_ASPECT, WEEK_SET_MODELS };
export type { WeekDeps };

export interface BuiltSet {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  dispose(): void;
}

export interface WeekPictures {
  prepare(pictures: readonly WeekPicture[]): void;
  // Draws at most one missing picture; true while more are left.
  step(renderer: THREE.WebGLRenderer): boolean;
  texture(index: number): THREE.Texture | null;
  dispose(): void;
}

export function buildSet(picture: WeekPicture, deps: WeekDeps): BuiltSet {
  const set = SETS[picture.picture];
  const stage = new Stage({ model: instantiate, ...deps }, set.h, set.cy, set.lift);
  set.build(stage, picture.friends);
  stage.finish();
  if (picture.friends.length === 1) stage.closeUp(picture.friends[0]!);
  return { scene: stage.scene, camera: stage.camera, dispose: () => stage.dispose() };
}

function draw(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, set: BuiltSet): void {
  const info = renderer.info;
  const before = {
    target: renderer.getRenderTarget(),
    colour: renderer.getClearColor(new THREE.Color()),
    alpha: renderer.getClearAlpha(),
    toneMapping: renderer.toneMapping,
    autoClear: renderer.autoClear,
    autoReset: info.autoReset,
    render: { ...info.render },
  };
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = true;
  renderer.setClearColor(0x000000, 1);
  renderer.setRenderTarget(target);
  renderer.render(set.scene, set.camera);
  renderer.setRenderTarget(before.target);
  renderer.setClearColor(before.colour, before.alpha);
  renderer.toneMapping = before.toneMapping;
  renderer.autoClear = before.autoClear;
  info.autoReset = before.autoReset;
  Object.assign(info.render, before.render);
}

export function createWeekPictures(deps: WeekDeps): WeekPictures {
  const width = deps.lite ? 1152 : 1920;
  let list: readonly WeekPicture[] = [];
  let targets: (THREE.WebGLRenderTarget | null)[] = [];
  let disposed = false;
  const free = () => {
    for (const target of targets) target?.dispose();
    targets = [];
  };
  return {
    prepare(pictures) {
      if (disposed) return;
      free();
      list = [...pictures];
      targets = list.map(() => null);
      // Models handed in are already there.
      if (!deps.model) void loadModels(WEEK_SET_MODELS);
    },
    step(renderer) {
      const index = targets.indexOf(null);
      if (index < 0) return false;
      if (!deps.model && !haveModels(WEEK_SET_MODELS)) return true;
      // An sRGB target keeps the dark tones smooth and reads back linear, for an unlit material.
      const target = new THREE.WebGLRenderTarget(width, width / WEEK_PICTURE_ASPECT, { samples: 4, colorSpace: THREE.SRGBColorSpace });
      const set = buildSet(list[index]!, deps);
      draw(renderer, target, set);
      set.dispose();
      targets[index] = target;
      return targets.includes(null);
    },
    texture: (index) => targets[index]?.texture ?? null,
    dispose() {
      disposed = true;
      free();
      list = [];
    },
  };
}
