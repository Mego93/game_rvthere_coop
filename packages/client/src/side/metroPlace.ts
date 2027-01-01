import { CHARACTER_IDS, type Appearance, type CarriageFigure, type CharacterId, type LastWord, type MetroEffect, type MetroSideView } from '@lodgy/shared';
import * as THREE from 'three';
import { loadModels, preloadAssets } from '../render/models';
import { createHomewardOverlay, type HomewardOverlay } from '../render/homeward/homewardOverlay';
import { createMetroScene, type MetroScene } from '../render/homeward/metroScene';
import { blendMetro, carriageFigures, cutOff, myStop, offTrain } from './endingModel';
import { createMetroSounds } from './endingHeard';
import { playHeard, type EndingSounds } from './endingPlay';
import type { SidePlace } from './sideStage';

// Line 14: the finished carriage, platform and overlay, fed with the server's views.

export interface MetroPlaceOptions {
  parent: HTMLElement;
  me: CharacterId;
  appearances: Partial<Record<CharacterId, Appearance>>;
  lite: boolean;
  touch: boolean;
  reducedMotion: boolean;
  sounds: EndingSounds;
  lastWord(word: LastWord): void;
}

export function createMetroPlace({ parent, me, appearances, lite, touch, reducedMotion, sounds, lastWord }: MetroPlaceOptions): SidePlace<MetroSideView> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0b12);
  let camera: THREE.Camera = new THREE.PerspectiveCamera();
  let metro: MetroScene | null = null;
  let overlay: HomewardOverlay | null = null;
  let own: CarriageFigure | null = null;
  // Told by the next stage, or by the server's effects.
  let told = false;
  let alone = false;
  // The carriage has been on screen.
  let drawn = false;
  let off: CharacterId[] = [];
  const cuts = new Set<CharacterId>();
  let getOff = false;
  let gone = false;
  let effects: MetroEffect[] = [];
  const heard = createMetroSounds();

  return {
    scene,
    get camera() {
      return camera;
    },
    async load() {
      await Promise.all([
        preloadAssets(lite).catch((error: unknown) => console.warn('models failed to load', error)),
        loadModels(['airport.suitcaseRolling']).catch((error: unknown) => console.warn('suitcase failed to load', error)),
      ]);
      if (gone) return;
      metro = createMetroScene({ lite, me, present: CHARACTER_IDS, appearances, reducedMotion });
      camera = metro.camera;
      scene.add(metro.root);
      overlay = createHomewardOverlay(parent, { me, onBeat: () => {}, onLeave: () => (getOff = true), onLastWord: lastWord });
    },
    blend: blendMetro,
    record: () => {},
    correct: () => {},
    pause: () => (getOff = false),
    ahead: (view) => view,
    draw(view, seconds, _now, aspect) {
      own = view.figures.find((figure) => figure.id === me) ?? own;
      const cut = cutOff(view.metro, me, told);
      off = offTrain(view.metro, cuts);
      if (metro && overlay) {
        drawn = true;
        metro.react(effects);
        metro.update({ view: view.metro, figures: carriageFigures(view.figures, me, cut, own), gone: cut }, seconds, aspect);
        if (!cut) overlay.metro(view.metro, view.card ?? null);
        else if (!alone) overlay.hide();
        overlay.white(metro.white);
      }
      alone = cut;
      playHeard(sounds, heard(view.metro, cut, effects));
      effects = [];
      const hint = touch || cut ? '' : myStop(view.metro, me) ? 'E: get off · your last word below' : '← → or A D: walk';
      return { controls: { jump: false, crouch: false, use: null }, hint, end: null };
    },
    happened(seen) {
      for (const effect of seen as readonly MetroEffect[]) {
        if (effect.kind === 'cut') cuts.add(effect.id);
        if (effect.kind === 'cut' && effect.id === me) told = true;
        effects.push(effect);
      }
    },
    say: () => {},
    emote: (id, emote) => metro?.emote(id, emote),
    amend: (fields) => {
      const press = getOff;
      getOff = false;
      return press ? { ...fields, use: true } : fields;
    },
    leave() {
      told = true;
      return !drawn || metro!.white >= 1;
    },
    alone: () => alone,
    off: () => off,
    dispose() {
      gone = true;
      for (const name of ['trainRoll', 'metro1', 'metro2', 'metro3', 'metro4', 'metro5'] as const) sounds.loop(name, false);
      overlay?.dispose();
      metro?.dispose();
    },
  };
}
