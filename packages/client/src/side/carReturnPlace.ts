import { type Appearance, type CarReturnSideView, type CharacterId, type InspectionEffect } from '@lodgy/shared';
import * as THREE from 'three';
import type { SoundName } from '../audio/soundMap';
import { lightReturnBay } from '../render/carReturn/returnLight';
import { createReturnOverlay } from '../render/carReturn/returnOverlay';
import { RETURN_LOOK, createReturnScene } from '../render/carReturn/returnScene';
import { loadLoungeAssets } from '../render/lounge/loungeAssets';
import { blendReturn, createReturnSounds, returnControls, returnFigures } from './carReturnModel';
import type { SidePlace } from './sideStage';

export interface CarReturnPlaceOptions {
  parent: HTMLElement;
  renderer: THREE.WebGLRenderer;
  me: CharacterId;
  appearances: Partial<Record<CharacterId, Appearance>>;
  lite: boolean;
  reducedMotion: boolean;
  play(name: SoundName): void;
}

export function createReturnPlace({ parent, renderer, me, appearances, lite, reducedMotion, play }: CarReturnPlaceOptions): SidePlace<CarReturnSideView> {
  const scene = new THREE.Scene();
  const light = lightReturnBay(renderer, scene, lite);
  const piece = createReturnScene({ lite, me, appearances, reducedMotion });
  scene.add(piece.root);
  const overlay = createReturnOverlay(parent);
  const heard = createReturnSounds();
  let clock = 0;

  return {
    scene,
    camera: piece.camera,
    exposure: RETURN_LOOK.exposure,
    async load() {
      await piece.load().catch((error: unknown) => console.warn('car return models failed to load', error));
      // The next stage's files, once these are here.
      void loadLoungeAssets(lite).catch((error: unknown) => console.warn('lounge files failed to load', error));
    },
    blend: blendReturn,
    record: () => {},
    correct: () => {},
    pause: () => {},
    ahead: (view) => view,
    draw(view, seconds, _now, aspect) {
      clock += seconds;
      piece.update({ view: view.inspection, present: view.friends.map((f) => f.id), figures: returnFigures(view, clock) }, seconds, aspect);
      overlay.update(view.inspection);
      light.update(piece.camera.position, seconds, { x: 0, y: 0, z: 0 });
      return { controls: returnControls(me), hint: '', end: null };
    },
    happened(effects) {
      for (const name of heard(effects as readonly InspectionEffect[], performance.now() / 1000)) play(name);
    },
    say: (id, text) => piece.say(id, text),
    emote: (id, emote) => piece.emote(id, emote),
    dispose() {
      overlay.dispose();
      piece.dispose();
      light.dispose();
    },
  };
}
