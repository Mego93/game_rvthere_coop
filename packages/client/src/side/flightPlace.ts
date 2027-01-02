import { CHARACTER_NAMES, TURBULENCE_LEAD, type Appearance, type BeatPress, type CharacterId, type FlightSideView, type HomeFlightEffect } from '@lodgy/shared';
import * as THREE from 'three';
import { loadModels, preloadAssets } from '../render/models';
import { createCabinScene, type CabinScene } from '../render/homeward/cabinScene';
import { createHomewardOverlay, type HomewardOverlay } from '../render/homeward/homewardOverlay';
import { createWeekPictures, WEEK_SET_MODELS, type WeekPictures } from '../render/homeward/weekPictures';
import { loadTerminalAssets } from '../render/terminal/terminalAssets';
import { blendFlight } from './endingModel';
import { createFlightSounds } from './endingHeard';
import { playHeard, type EndingSounds } from './endingPlay';
import type { SidePlace } from './sideStage';

// The flight home: the finished cabin and overlay, fed with the server's views.

export interface FlightPlaceOptions {
  parent: HTMLElement;
  renderer: THREE.WebGLRenderer;
  me: CharacterId;
  present: readonly CharacterId[];
  appearances: Partial<Record<CharacterId, Appearance>>;
  lite: boolean;
  touch: boolean;
  reducedMotion: boolean;
  sounds: EndingSounds;
  beat(press: BeatPress): void;
}

export function createFlightPlace({ parent, renderer, me, present, appearances, lite, touch, reducedMotion, sounds, beat }: FlightPlaceOptions): SidePlace<FlightSideView> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14111c);
  let camera: THREE.Camera = new THREE.PerspectiveCamera();
  let cabin: CabinScene | null = null;
  let overlay: HomewardOverlay | null = null;
  let pictures: WeekPictures | null = null;
  let prepared = '';
  let seated = '';
  let gone = false;
  const heard = createFlightSounds();

  // Just over Luiz's head, on the screen.
  const aboveLuiz = () => {
    const luiz = cabin?.root.getObjectByName('friend-luiz');
    if (!cabin || !luiz) return undefined;
    const point = luiz.getWorldPosition(new THREE.Vector3());
    point.y += 2.3;
    point.project(cabin.camera);
    return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
  };

  return {
    scene,
    get camera() {
      return camera;
    },
    async load() {
      const [assets] = await Promise.all([
        loadTerminalAssets().catch(() => null),
        preloadAssets(lite).catch((error: unknown) => console.warn('models failed to load', error)),
        loadModels(WEEK_SET_MODELS).catch((error: unknown) => console.warn('week models failed to load', error)),
      ]);
      if (gone) return;
      cabin = createCabinScene({ lite, me, present, appearances, reducedMotion, model: assets });
      cabin.build(assets);
      camera = cabin.camera;
      scene.add(cabin.root);
      pictures = createWeekPictures({ lite });
      cabin.setPictures((index) => pictures?.texture(index) ?? null);
      overlay = createHomewardOverlay(parent, { me, onBeat: (press) => (beat(press), overlay?.hit('good')), onLeave: () => {}, onLastWord: () => {} });
    },
    blend: blendFlight,
    record: () => {},
    correct: () => {},
    pause: () => {},
    ahead: (view) => view,
    draw(view, seconds, _now, aspect) {
      const { flight } = view;
      if (cabin && overlay && pictures) {
        const who = view.present.join();
        if (who !== seated) {
          seated = who;
          cabin.setPresent(view.present);
        }
        const list = flight.pictures.map((picture) => picture.id).join();
        if (list && list !== prepared) {
          prepared = list;
          pictures.prepare(flight.pictures);
        }
        pictures.step(renderer);
        cabin.update(flight, seconds, aspect);
        overlay.flight(flight, seconds);
      }
      playHeard(sounds, heard(flight));
      // Before the first beat, so that the key is known in time.
      const hint = !touch && flight.part === 'turbulence' && flight.t < TURBULENCE_LEAD + 4 ? 'Space: hold it on the beat' : '';
      return { controls: { jump: false, crouch: false, use: null }, hint, end: null };
    },
    happened(effects) {
      const flight = effects as readonly HomeFlightEffect[];
      cabin?.react(flight);
      for (const effect of flight) {
        if (effect.kind === 'coffee') overlay?.say(`Luiz: “${effect.line}”`, aboveLuiz());
        else if (effect.kind === 'touchdown') sounds.play('impact');
      }
    },
    say: (id, text) => overlay?.say(`${CHARACTER_NAMES[id]}: “${text}”`),
    emote: (id, emote) => cabin?.emote(id, emote),
    dispose() {
      gone = true;
      sounds.loop('jetHum', false);
      overlay?.dispose();
      pictures?.dispose();
      cabin?.dispose();
    },
  };
}
