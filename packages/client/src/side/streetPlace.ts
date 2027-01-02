import { type Appearance, type CharacterId, type StreetSideView } from '@lodgy/shared';
import * as THREE from 'three';
import type { Album } from '../net/album';
import { createWalkPredictor } from '../prediction/walkPredictor';
import { loadModels, preloadAssets } from '../render/models';
import { STREET_MODELS, loadStreetAssets, type StreetAssets } from '../render/walkHome/streetAssets';
import { createStreetPictures } from '../render/walkHome/streetPictures';
import { createWalkOverlay } from '../render/walkHome/walkOverlay';
import { createWalkScene, type WalkScene } from '../render/walkHome/walkScene';
import { blendStreet, createQuietMenu } from './endingModel';
import { createStreetSounds } from './endingHeard';
import { playHeard, type EndingSounds } from './endingPlay';
import type { SidePlace } from './sideStage';

// The walk home: the finished street and overlay, with the own walk moved ahead of the server's views.

export interface StreetPlaceOptions {
  parent: HTMLElement;
  me: CharacterId;
  appearance: Appearance | undefined;
  lite: boolean;
  touch: boolean;
  reducedMotion: boolean;
  sounds: EndingSounds;
  album: Album;
  // Asks for what is missing of the album, and settles when it has what it can get.
  albumLoaded(): Promise<unknown>;
  // The served CREDITS.md, or null.
  credits(): Promise<string | null>;
}

export function createStreetPlace({ parent, me, appearance, lite, touch, reducedMotion, sounds, album, albumLoaded, credits }: StreetPlaceOptions): SidePlace<StreetSideView> {
  const scene = new THREE.Scene();
  let camera: THREE.Camera = new THREE.PerspectiveCamera();
  let walk: WalkScene | null = null;
  let loaded: { assets: StreetAssets | null; credits: string | null } | null = null;
  let pictures: ReturnType<typeof createStreetPictures> | null = null;
  let gone = false;
  const overlay = createWalkOverlay(parent, { reducedMotion });
  const predictor = createWalkPredictor(me);
  const heard = createStreetSounds();
  const menu = createQuietMenu();
  const page = parent.ownerDocument;
  const touched = () => menu.touch();
  const TOUCHES = ['pointerdown', 'keydown'] as const;
  for (const name of TOUCHES) page.defaultView?.addEventListener(name, touched, true);

  const takeGroup = () => void albumLoaded().then(() => (gone ? null : pictures!.group())).then((group) => group && !gone && overlay.setGroup(group));
  // A word typed during the walk is tried for the group photo when the phone buzzes.
  let buzzed = false;

  // The order of the pictures comes with the first view, so the street is made then.
  const open = (seed: number) => {
    if (!loaded) return;
    walk = createWalkScene({ lite, me, appearance, seed, reducedMotion, album, credits: loaded.credits });
    walk.build(loaded.assets);
    camera = walk.camera;
    scene.add(walk.root);
    pictures = createStreetPictures({ album, seed });
    takeGroup();
  };

  return {
    scene,
    get camera() {
      return camera;
    },
    async load() {
      const [assets, text] = await Promise.all([
        loadStreetAssets().catch(() => null),
        credits(),
        preloadAssets(lite).then(() => loadModels(STREET_MODELS)).catch((error: unknown) => console.warn('models failed to load', error)),
      ]);
      loaded = { assets, credits: text };
    },
    blend: blendStreet,
    record: (seq, input) => predictor.record(seq, input),
    correct: (view, ackSeq) => predictor.correct(view, ackSeq),
    pause: () => predictor.pause(),
    ahead(view, _dt, alpha) {
      const own = predictor.view(alpha);
      // The server's phase is the one everybody is shown.
      return own && view.walk.phase === 'street' ? { ...view, walk: own } : view;
    },
    draw(view, seconds, now, aspect) {
      if (!walk && !gone) open(view.walk.seed);
      walk?.update(view.walk, seconds, aspect);
      if (view.walk.phase === 'buzz' && pictures && !buzzed) {
        buzzed = true;
        takeGroup();
      }
      overlay.update(view.walk.phase, view.walk.phaseSeconds);
      page.body.classList.toggle('side-quiet', menu.hidden(view.walk.phase, now));
      playHeard(sounds, heard(view.walk));
      const hint = !touch && view.walk.phase === 'street' && view.walk.phaseSeconds < 8 ? '← → or A D: walk' : '';
      return { controls: { jump: false, crouch: false, use: null }, hint, end: null };
    },
    happened: () => {},
    say: () => {},
    emote: () => {},
    alone: () => true,
    dispose() {
      gone = true;
      for (const name of TOUCHES) page.defaultView?.removeEventListener(name, touched, true);
      page.body.classList.remove('side-quiet');
      sounds.loop('suitcaseWheels', false);
      sounds.loop('streetPiano', false);
      overlay.dispose();
      pictures?.dispose();
      walk?.dispose();
    },
  };
}
