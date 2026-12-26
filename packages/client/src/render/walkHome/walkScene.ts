import type { Appearance, CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import type { Album } from '../../net/album';
import type { ModelKey } from '../modelManifest';
import { instantiate } from '../models';
import { LANE_VIEW, viewHeight } from '../trolley/laneCamera';
import { creditCards } from './creditCards';
import { createStreet } from './street';
import type { StreetAssets } from './streetAssets';
import { createStreetPictures } from './streetPictures';
import { createSky } from './streetSky';
import { createWalkCamera } from './walkCamera';
import { createWalker, doorState } from './walker';
import { BAY, ENTER_SECONDS, LIGHT_SECONDS, bayX, type WalkView } from './shared';

// The walk home seen from the side: give it his view each frame, and draw `root` with `camera`.

export interface WalkSceneOptions {
  // Phones and software GL.
  lite: boolean;
  me: CharacterId;
  appearance?: Appearance;
  reducedMotion?: boolean;
  album?: Pick<Album, 'photos' | 'group'> | null;
  // The served CREDITS.md.
  credits?: string | null;
  seed: number;
  // Where the models that come with the page are taken from.
  game?: (key: ModelKey) => THREE.Object3D | null;
}

export interface WalkScene {
  root: THREE.Group;
  camera: THREE.PerspectiveCamera;
  build(assets: StreetAssets | null): void;
  update(view: WalkView, seconds: number, aspect: number): void;
  // The next update shows everything where it is, without easing.
  snap(): void;
  dispose(): void;
}

// Seconds of the walk until the sky is all peach.
const DAWN_SECONDS = 165;
// The wall stands further off than the lane, so the picture is that much wider there.
const DEPTH = 1.18;

const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

export function createWalkScene(options: WalkSceneOptions): WalkScene {
  const root = new THREE.Group();
  root.name = 'walk';
  const game = options.game ?? instantiate;
  const view = createWalkCamera({ reducedMotion: options.reducedMotion });
  const sky = createSky();
  const pictures = createStreetPictures({ album: options.album ?? null, seed: options.seed });
  const street = createStreet({ seed: options.seed, cards: creditCards(options.credits ?? null), pictures });

  // For the figure and his case; the street carries its light in its colours.
  const ambient = new THREE.HemisphereLight(0xcfdcff, 0x9a8478, 2.1);
  const sun = new THREE.DirectionalLight(0xffc9a0, 1.5);
  sun.position.set(8, 4, 6);
  const lamps = new THREE.DirectionalLight(0xfff0dc, 0.8);
  lamps.position.set(-3, 6, 10);

  let walker: ReturnType<typeof createWalker> | null = null;
  let now = 0;
  let fresh = true;
  let gone = false;

  const cool = new THREE.Color(0.92, 0.94, 1.02);
  const warm = new THREE.Color(1.07, 0.99, 0.91);
  const tone = (dawn: number) => {
    const { materials } = street.builder;
    for (const material of materials.all()) if (material !== materials.halo) material.color.copy(cool).lerp(warm, dawn);
    materials.halo.opacity = 1 - 0.35 * dawn;
  };

  const build = (assets: StreetAssets | null) => {
    if (gone) return;
    walker?.dispose();
    root.clear();
    walker = createWalker(options.me, options.appearance, game);
    street.furnish({ fountain: assets?.fountain ?? null, tree: game('decor.broadleaf') });
    root.add(ambient, sun, lamps, sky.group, street.group, walker.group, view.rig);
    fresh = true;
  };

  build(null);
  return {
    root,
    camera: view.camera,
    build,
    update(walk, seconds, aspect) {
      if (gone) return;
      now += seconds;
      const { phase, phaseSeconds: t } = walk;
      const door = walk.door;
      const near = phase === 'enter' ? 0.8 * smooth(t / ENTER_SECONDS) : phase === 'light' ? 0.8 + 0.2 * smooth(t / LIGHT_SECONDS) : phase === 'dark' || phase === 'words' || phase === 'done' ? 1 : 0;
      const target = { x: walk.x, facing: walk.facing, door: door === null ? null : bayX(door), near };
      if (fresh) view.snap(target, aspect);
      else view.update(target, seconds, aspect);
      const half = (viewHeight(aspect) * aspect * DEPTH) / 2;
      street.update(view.x, Math.max(LANE_VIEW.width * 0.75, half + BAY / 2 + 1), door, fresh);
      const { open, light } = doorState(walk);
      if (door !== null) street.bay(door)?.door(open, light);
      walker!.update(walk, seconds, now, fresh);
      const dawn = phase === 'street' ? Math.min(1, Math.max(0, t / DAWN_SECONDS)) : 1;
      tone(dawn);
      sky.update(view.x, dawn);
      fresh = false;
    },
    snap() {
      fresh = true;
    },
    dispose() {
      gone = true;
      walker?.dispose();
      street.dispose();
      pictures.dispose();
      sky.dispose();
      root.clear();
    },
  };
}
