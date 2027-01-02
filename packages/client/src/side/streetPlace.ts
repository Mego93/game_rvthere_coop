import { type Appearance, type CharacterId, type PianoNote, type StreetSideView, type WalkStage } from '@lodgy/shared';
import * as THREE from 'three';
import type { SoundGraph } from '../audio/audio';
import type { Album } from '../net/album';
import { createWalkPredictor } from '../prediction/walkPredictor';
import { loadModels, preloadAssets } from '../render/models';
import { loadWalkAssets, type WalkAssets } from '../render/walkHomePiano/walkAssets';
import { creditsFor } from '../render/walkHomePiano/walkCredits';
import { createWalkOverlay } from '../render/walkHomePiano/walkOverlay';
import { createWalkPhotos, type WalkPhotos } from '../render/walkHomePiano/walkPhotos';
import { createPianoPanel } from '../render/walkHomePiano/walkPianoPanel';
import { WALK_MODELS, createWalkScene, type WalkScene } from '../render/walkHomePiano/walkScene';
import { createWalkSound, type WalkSound } from '../render/walkHomePiano/walkSound';
import { blendStreet, createQuietMenu } from './endingModel';
import type { SidePlace } from './sideStage';
import { createEars, createPost, seatedFields } from './streetPiano';

// The walk home: the street, Huu's piano and what is laid over them, with the own walk moved ahead of the server's views.

export interface StreetPlaceOptions {
  parent: HTMLElement;
  me: CharacterId;
  appearance: Appearance | undefined;
  lite: boolean;
  touch: boolean;
  // The game's own sound, null while it cannot be heard.
  graph(): SoundGraph | null;
  // The world stands still.
  halted(): boolean;
  // Huu's notes, for the friends.
  play(notes: PianoNote[]): void;
  album: Album;
  // Settles when the album has what it can get.
  albumLoaded: Promise<unknown>;
  // The served CREDITS.md, or null.
  credits(): Promise<string | null>;
}

// The street opens without the album rather than later than this; a picture not there yet is a drawn one.
const ALBUM_SECONDS = 5;
const HINT_SECONDS = 8;
const seconds = () => performance.now() / 1000;

export function createStreetPlace({ parent, me, appearance, lite, touch, graph, halted, play, album, albumLoaded, credits }: StreetPlaceOptions): SidePlace<StreetSideView> {
  const scene = new THREE.Scene();
  let camera: THREE.Camera = new THREE.PerspectiveCamera();
  let walk: WalkScene | null = null;
  let loaded: { assets: WalkAssets | null; credits: string | null } | null = null;
  let pictures: WalkPhotos | null = null;
  let freeGroup = () => {};
  let gone = false;
  const page = parent.ownerDocument;
  // Under the stage's own buttons and cover.
  const layer = page.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;z-index:8;pointer-events:none';
  parent.append(layer);
  const overlay = createWalkOverlay(layer);
  const predictor = createWalkPredictor(me);
  const menu = createQuietMenu();
  const touched = () => menu.touch();
  const TOUCHES = ['pointerdown', 'keydown'] as const;
  for (const name of TOUCHES) page.defaultView?.addEventListener(name, touched, true);

  let sound: WalkSound | null = null;
  let still = false;
  const mute = () => sound?.setMuted(still || page.visibilityState === 'hidden');
  page.addEventListener('visibilitychange', mute);
  const post = createPost(play);
  const ears = createEars((note, strength, when) => sound?.strike(note, strength, when));
  let rise = false;
  const panel =
    me === 'huu'
      ? createPianoPanel(layer, {
          touch,
          now: seconds,
          onRise: () => (rise = true),
          onNotes(notes) {
            post.add(notes);
            // No tick comes on a hidden page to send what was let go.
            if (page.visibilityState === 'hidden') post.flush();
            const heard = graph();
            if (heard) for (const note of notes) sound?.strike(note.note, note.strength, heard.context.currentTime);
          },
        })
      : null;

  let last: StreetSideView | null = null;
  let frozen = false;
  let stage: WalkStage | null = null;
  let walked = 0;

  // The order of the pictures comes with the first view, so the street is made then.
  const open = (seed: number) => {
    if (!loaded) return;
    pictures = createWalkPhotos({ album, seed });
    walk = createWalkScene({ lite, me, appearance, assets: loaded.assets, pictures, creditAt: creditsFor(me, loaded.credits) });
    camera = walk.camera.camera;
    scene.add(walk.root);
    void albumLoaded
      .then(() => (gone ? null : pictures!.group()))
      .then((group) => {
        if (!group) return;
        if (gone) return group.free();
        freeGroup = group.free;
        overlay.setGroup(group.url || null);
      });
  };

  const listen = (view: StreetSideView['walk'], now: number) => {
    const heard = graph();
    if (!heard) return;
    if (!sound) {
      sound = createWalkSound(heard.context, heard.out, { me: me === 'huu' ? 'huu' : 'friend' });
      sound.prepare();
      mute();
    }
    if (view.stage !== stage) {
      if (view.stage === 'buzz') sound.buzz();
      if (view.stage === 'inside') sound.door();
      stage = view.stage;
    }
    sound.update({ speed: view.speed, pianist: view.pianist, stage: view.stage, t: walked });
    ears.play(now, heard.context.currentTime);
  };

  return {
    scene,
    get camera() {
      return camera;
    },
    async load() {
      const [assets, text] = await Promise.all([
        loadWalkAssets().catch(() => null),
        credits(),
        preloadAssets(lite).then(() => loadModels(WALK_MODELS)).catch((error: unknown) => console.warn('models failed to load', error)),
        Promise.race([albumLoaded, new Promise((done) => setTimeout(done, ALBUM_SECONDS * 1000))]),
      ]);
      loaded = { assets, credits: text };
    },
    blend: blendStreet,
    record(seq, input) {
      predictor.record(seq, input);
      post.flush();
    },
    correct(view, ackSeq) {
      last = view;
      predictor.correct(view, ackSeq);
    },
    pause() {
      predictor.pause();
      still = true;
      mute();
      panel?.show(false);
      post.flush();
    },
    frozen: (on) => void (frozen = on),
    amend(fields) {
      const sent = last ? seatedFields(fields, last.walk, rise, touch) : fields;
      rise = false;
      return sent;
    },
    ahead(view, _dt, alpha) {
      const own = predictor.view(alpha);
      // The server's stage is the one everybody is shown.
      return own && view.walk.stage === 'street' ? { ...view, walk: own } : view;
    },
    draw({ walk: view, seed }, dt, now, aspect) {
      // Asked each frame: a page that joins in a pause is told of none.
      if (halted() !== still) {
        still = !still;
        mute();
      }
      walked += dt;
      if (!walk && !gone) open(seed);
      walk?.update(view, dt, aspect);
      overlay.update(view, touch ? '♪' : 'E');
      // The lamp: his last notes ring on, unlike when he gets up.
      if (view.doorX !== null) panel?.close();
      else panel?.show(view.canPlay && !frozen && !still);
      page.body.classList.toggle('side-quiet', menu.hidden(view.stage, now));
      if (!still) listen(view, seconds());
      const hint = !touch && view.stage === 'street' && !view.seated && walked < HINT_SECONDS ? '← → or A D: walk' : '';
      return { controls: { jump: false, crouch: false, use: view.canSit ? '♪' : null }, hint, end: null };
    },
    piano: (notes) => ears.receive(notes, seconds()),
    happened: () => {},
    say: () => {},
    emote: () => {},
    alone: () => true,
    dispose() {
      gone = true;
      for (const name of TOUCHES) page.defaultView?.removeEventListener(name, touched, true);
      page.removeEventListener('visibilitychange', mute);
      page.body.classList.remove('side-quiet');
      panel?.dispose();
      post.flush();
      sound?.dispose();
      overlay.dispose();
      freeGroup();
      walk?.dispose();
      pictures?.dispose();
      layer.remove();
    },
  };
}
