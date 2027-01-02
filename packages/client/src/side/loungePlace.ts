import type { Appearance, CharacterId, LoungeChoice, LoungeEffect, LoungeSideView } from '@lodgy/shared';
import * as THREE from 'three';
import type { SoundName } from '../audio/soundMap';
import { loadLoungeAssets } from '../render/lounge/loungeAssets';
import { createLoungeOverlay } from '../render/lounge/loungeOverlay';
import { createLoungeScene } from '../render/lounge/loungeScene';
import { blendLounge, createLoungeMover, createLoungeSounds, loungeControls } from './loungeModel';
import type { SidePlace } from './sideStage';

export interface LoungePlaceOptions {
  parent: HTMLElement;
  me: CharacterId;
  appearances: Partial<Record<CharacterId, Appearance>>;
  lite: boolean;
  reducedMotion: boolean;
  play(name: SoundName): void;
  // The run is paused.
  halted(): boolean;
  // Nothing of mine is taken: paused, or a menu or the chat is open.
  blocked(): boolean;
  pose(choice: LoungeChoice, took: number): void;
}

export function createLoungePlace({ parent, me, appearances, lite, reducedMotion, play, halted, blocked, pose }: LoungePlaceOptions): SidePlace<LoungeSideView> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdde5ea);
  const piece = createLoungeScene({ lite, me, appearances, reducedMotion });
  scene.add(piece.root);
  // Seconds the game has run, for the poses and the likes.
  let clock = 0;
  const overlay = createLoungeOverlay(parent, { me, now: () => clock, canPose: () => !blocked(), onPose: pose });
  const mover = createLoungeMover(me);
  const heard = createLoungeSounds();
  let gone = false;

  return {
    scene,
    camera: piece.camera,
    async load() {
      const assets = await loadLoungeAssets(lite).catch((error: unknown) => (console.warn('lounge files failed to load', error), null));
      if (!gone) piece.build(assets);
    },
    blend: blendLounge,
    record: (seq, input) => mover.record(seq, input),
    correct: (view, ackSeq) => mover.correct(view.lounge, ackSeq),
    pause: () => mover.pause(),
    ahead(view, _dt, alpha) {
      return { kind: 'lounge', lounge: mover.ahead(view.lounge, alpha) };
    },
    draw(view, seconds, _now, aspect) {
      if (!halted()) clock += seconds;
      piece.update(view.lounge, seconds, aspect);
      overlay.update(view.lounge);
      return { controls: loungeControls(view.lounge, me), hint: '', end: null };
    },
    happened(effects) {
      for (const name of heard(effects as readonly LoungeEffect[], performance.now() / 1000)) play(name);
    },
    say: (id, text) => piece.say(id, text),
    emote: (id, emote) => piece.emote(id, emote),
    dispose() {
      gone = true;
      overlay.dispose();
      piece.dispose();
    },
  };
}
