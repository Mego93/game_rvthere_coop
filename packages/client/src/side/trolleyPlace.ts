import { callLine, type Appearance, type CharacterId, type InputFields, type RunEffect, type TrolleyView } from '@lodgy/shared';
import * as THREE from 'three';
import type { LoopName, SoundName } from '../audio/soundMap';
import { loadModels } from '../render/models';
import { LANE_GAME_MODELS, loadLaneAssets } from '../render/trolley/laneAssets';
import { createLaneOverlay } from '../render/trolley/laneOverlay';
import { createLaneScene } from '../render/trolley/laneScene';
import type { SidePlace } from './sideStage';
import { blendTrolley, trolleyControls, trolleyHint, withPredicted, type Predicted } from './trolleyModel';
import { applauded, createTrolleySounds } from './trolleySounds';

// The dash through the airport: the finished scene and overlay, fed with the server's views.

export const PLANE_DOOR_WORDS = 'The flight is coming soon';

// Moves the own friend ahead of the views.
export interface SidePredictor {
  record(seq: number, input: InputFields): void;
  correct(view: TrolleyView, me: CharacterId, ackSeq: number): void;
  view(dt: number, alpha: number): Predicted | null;
  // A pause, or the stage is left.
  reset(): void;
  dispose(): void;
}

export interface SideSounds {
  play(name: SoundName): void;
  loop(name: LoopName, on: boolean, params?: { rate?: number; volume?: number }): void;
}

export interface TrolleyPlaceOptions {
  // Where the clock, the stomach and the arrows are written.
  parent: HTMLElement;
  me: CharacterId;
  appearances: Partial<Record<CharacterId, Appearance>>;
  lite: boolean;
  touch: boolean;
  reducedMotion: boolean;
  sounds: SideSounds;
  predictor?: SidePredictor;
}

export function createTrolleyPlace({ parent, me, appearances, lite, touch, reducedMotion, sounds, predictor }: TrolleyPlaceOptions): SidePlace<TrolleyView> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3dcc0);
  const lane = createLaneScene({ lite, me, appearances, reducedMotion, touch });
  scene.add(lane.root);
  const overlay = createLaneOverlay(parent, appearances);
  const heard = createTrolleySounds();

  return {
    scene,
    camera: lane.camera.camera,
    async load() {
      const [assets] = await Promise.all([loadLaneAssets(), loadModels(LANE_GAME_MODELS).catch((error: unknown) => console.warn('lane models failed to load', error))]);
      lane.build(assets);
    },
    blend: blendTrolley,
    record: (seq, input) => predictor?.record(seq, input),
    correct: (view, ackSeq) => predictor?.correct(view, me, ackSeq),
    pause: () => predictor?.reset(),
    ahead(view, dt, alpha) {
      const own = predictor?.view(dt, alpha);
      return own ? withPredicted(view, me, own) : view;
    },
    draw(view, seconds, now, aspect) {
      const end = view.run.done ? PLANE_DOOR_WORDS : null;
      // A late run is met by the plane's passengers.
      lane.update({ view: view.run, present: view.present, figures: view.friends, ...(applauded(view) ? { applause: now } : {}) }, seconds, aspect);
      overlay.update(view.run, lane.arrows(), me);
      // Nothing is called any more once the door is reached.
      if (end) overlay.hush();
      const { once, loops } = heard.frame(view, now);
      for (const name of once) sounds.play(name);
      sounds.loop('trolleyRoll', loops.trolleyRoll.on, loops.trolleyRoll);
      sounds.loop('beltHum', loops.beltHum.on, loops.beltHum);
      return { controls: trolleyControls(view, me), hint: trolleyHint(me, touch), end };
    },
    happened(effects) {
      const run = effects as readonly RunEffect[];
      lane.react(run);
      for (const effect of run) if (effect.kind === 'call') overlay.say(callLine(effect.left));
      for (const name of heard.effects(run)) sounds.play(name);
    },
    say: (id, text) => lane.say(id, text),
    emote: (id, emote) => lane.emote(id, emote),
    dispose() {
      sounds.loop('trolleyRoll', false);
      sounds.loop('beltHum', false);
      predictor?.dispose();
      overlay.dispose();
      lane.dispose();
    },
  };
}
