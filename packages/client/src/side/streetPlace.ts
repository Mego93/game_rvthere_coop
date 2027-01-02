import { createNoteGate, createPlayback, type Appearance, type CharacterId, type PianoNote, type StreetSideView, type WalkView } from '@lodgy/shared';
import * as THREE from 'three';
import type { GameAudio } from '../audio/audio';
import type { Album } from '../net/album';
import { createWalkPredictor } from '../prediction/walkPredictor';
import { loadModels, preloadAssets } from '../render/models';
import { WALK_MODELS, loadWalkAssets, type WalkAssets } from '../render/walkHomePiano/walkAssets';
import { creditsFor } from '../render/walkHomePiano/walkCredits';
import { createWalkOverlay } from '../render/walkHomePiano/walkOverlay';
import { createWalkPhotos, type WalkPhotos } from '../render/walkHomePiano/walkPhotos';
import { createPianoPanel, type PianoPanel } from '../render/walkHomePiano/walkPianoPanel';
import { createWalkScene, type WalkScene } from '../render/walkHomePiano/walkScene';
import { createWalkSound, type WalkSound } from '../render/walkHomePiano/walkSound';
import { inTime } from './endingHeard';
import { blendStreet, createQuietMenu } from './endingModel';
import type { SidePlace } from './sideStage';

// The walk home: the street with Huu's piano, with the own walk moved ahead of the server's views.

export interface StreetPlaceOptions {
  parent: HTMLElement;
  me: CharacterId;
  appearance: Appearance | undefined;
  lite: boolean;
  touch: boolean;
  // Null until the page may sound, and while the game is paused.
  audio(): ReturnType<GameAudio['bus']>;
  album: Album;
  // Asks for what is missing of the album, and settles when it has what it can get.
  albumLoaded(): Promise<unknown>;
  // The served CREDITS.md, or null.
  credits(): Promise<string | null>;
  // A menu is open over the street.
  blocked(): boolean;
  sendNote(note: PianoNote): void;
}

const NEAR_SECONDS = 0.05;
const seconds = () => performance.now() / 1000;

export function createStreetPlace({ parent, me, appearance, lite, touch, audio, album, albumLoaded, credits, blocked, sendNote }: StreetPlaceOptions): SidePlace<StreetSideView> {
  const scene = new THREE.Scene();
  let camera: THREE.Camera = new THREE.PerspectiveCamera();
  let walk: WalkScene | null = null;
  let loaded: { assets: WalkAssets | null; credits: string | null } | null = null;
  let photos: WalkPhotos | null = null;
  let group: { url: string; free(): void } | null = null;
  let sound: WalkSound | null = null;
  let gone = false;
  // The last view from the server: what he may do at the piano is its word.
  let latest: WalkView | null = null;
  let stage: WalkView['stage'] = 'street';
  let since = 0;
  let rise = false;
  const overlay = createWalkOverlay(parent);
  const predictor = createWalkPredictor(me);
  const playback = createPlayback();
  const gate = createNoteGate();
  const menu = createQuietMenu();
  const page = parent.ownerDocument;

  const panel: PianoPanel | null =
    me === 'huu'
      ? createPianoPanel(parent, {
          touch,
          now: seconds,
          onRise: () => (rise = true),
          onNotes(notes) {
            const bus = audio();
            for (const note of notes) {
              if (bus) sound?.strike(note.note, note.strength, bus.context.currentTime);
              if (gate.accept(note, seconds())) sendNote(note);
            }
          },
        })
      : null;

  const touched = () => menu.touch();
  const TOUCHES = ['pointerdown', 'keydown'] as const;
  for (const name of TOUCHES) page.defaultView?.addEventListener(name, touched, true);
  // Nothing is drawn in a hidden page, so nothing else would stop the wheels.
  const hidden = () => {
    if (page.visibilityState === 'hidden') sound?.setMuted(true);
  };
  page.addEventListener('visibilitychange', hidden);

  const takeGroup = () =>
    void albumLoaded()
      .then(() => (gone ? null : photos!.group()))
      .then((next) => {
        if (!next) return;
        if (gone) return next.free();
        group?.free();
        group = next;
        overlay.setGroup(next.url);
      });

  // The order of the pictures comes with the first view, so the street is made then.
  const open = (seed: number) => {
    if (!loaded) return;
    photos = createWalkPhotos({ album, seed, most: lite ? 512 : 1024 });
    walk = createWalkScene({ lite, me, appearance, assets: loaded.assets, pictures: photos, creditAt: creditsFor(me, loaded.credits) });
    camera = walk.camera.camera;
    scene.add(walk.root);
    takeGroup();
  };

  const sounds = (view: WalkView, elapsed: number) => {
    const bus = audio();
    if (bus && !sound) {
      sound = createWalkSound(bus.context, bus.out, { me: me === 'huu' ? 'huu' : 'friend' });
      sound.prepare();
    }
    sound?.setMuted(!bus);
    since += elapsed;
    // His phone buzzes once and the door shuts once.
    const entered = view.stage !== stage ? view.stage : null;
    stage = view.stage;
    sound?.update({ speed: Math.abs(view.speed), pianist: view.pianist, stage, t: since });
    if (entered === 'buzz') {
      sound?.buzz();
      // A word typed during the walk is tried for the group photo.
      takeGroup();
    }
    if (entered === 'inside') sound?.door();
    for (const due of inTime(playback.due(seconds(), NEAR_SECONDS), seconds())) if (bus) sound?.strike(due.note, due.strength, bus.context.currentTime + Math.max(0, due.when - seconds()));
  };

  return {
    scene,
    get camera() {
      return camera;
    },
    async load() {
      const [assets, text] = await Promise.all([
        loadWalkAssets(),
        credits(),
        preloadAssets(lite).then(() => loadModels(WALK_MODELS)).catch((error: unknown) => console.warn('models failed to load', error)),
      ]);
      loaded = { assets, credits: text };
    },
    blend: blendStreet,
    record: (seq, input) => predictor.record(seq, input),
    correct(view, ackSeq) {
      latest = view.walk;
      predictor.correct(view, ackSeq);
    },
    // At the piano a stick or a walking key does not lift him by chance; an arrow or "Get up" does.
    amend(fields) {
      if (!latest?.seated) {
        rise = false;
        return fields;
      }
      return { ...fields, moveX: rise ? 1 : 0, use: false };
    },
    pause() {
      rise = false;
      panel?.show(false);
      predictor.pause();
    },
    ahead(view, _dt, alpha) {
      const own = predictor.view(alpha);
      // The server's stage is the one everybody is shown.
      if (!own || view.walk.stage !== 'street') return view;
      const { x, speed, facing, seated, canSit } = own;
      return { ...view, walk: { ...view.walk, x, speed, facing, seated, canSit } };
    },
    draw(view, elapsed, now, aspect) {
      if (!walk && !gone) open(view.seed);
      walk?.update(view.walk, elapsed, aspect);
      const server = latest ?? view.walk;
      // At the lamp the last notes are left to ring.
      if (server.doorX !== null) panel?.close();
      else panel?.show(server.canPlay && !blocked());
      page.body.classList.toggle('side-playing', server.seated);
      overlay.update(view.walk, touch ? '♪' : 'E');
      page.body.classList.toggle('side-quiet', menu.hidden(view.walk.stage, now));
      sounds(view.walk, elapsed);
      const hint = !touch && view.walk.stage === 'street' && !server.seated && since < 8 ? '← → or A D: walk' : '';
      const sit = touch && view.walk.canSit && !view.walk.seated;
      return { controls: { jump: false, crouch: false, use: sit ? 'Play' : null }, hint, end: null };
    },
    note(note) {
      playback.receive(note, seconds());
    },
    happened: () => {},
    say: () => {},
    emote: () => {},
    alone: () => true,
    dispose() {
      gone = true;
      for (const name of TOUCHES) page.defaultView?.removeEventListener(name, touched, true);
      page.removeEventListener('visibilitychange', hidden);
      page.body.classList.remove('side-quiet', 'side-playing');
      panel?.dispose();
      sound?.dispose();
      overlay.dispose();
      group?.free();
      photos?.dispose();
      walk?.dispose();
    },
  };
}
