import type { Appearance, CharacterId, Emote } from '@lodgy/shared';
import * as THREE from 'three';
import type { Look } from '../conditions';
import type { ModelKey } from '../modelManifest';
import { instantiate } from '../models';
import { playEmote } from '../playerMesh';
import { showBubble, tickBubble } from '../speechBubble';
import type { TerminalAssets } from '../terminal/terminalAssets';
import type { Pour } from '../terminal/terminalModels';
import { signSurfaces } from '../terminal/terminalSigns';
import { createSurfaces } from '../terminal/terminalSurfaces';
import { canvasTexture } from '../signTexture';
import { edgeArrows, type EdgeArrow } from './laneArrows';
import { LaneBatch } from './laneBatch';
import { createLaneCamera, type LaneCamera } from './laneCamera';
import { pourCrowd } from './laneCrowd';
import { createLatePassengers, type LatePassengers } from './latePassengers';
import { createMovers, type Movers } from './laneMovers';
import { createPeople, type People } from './lanePeople';
import { buildLaneSet, type SetSurfaces } from './laneSet';
import { laneSignSurface } from './laneSigns';
import { floorAt, type LaneFriend, type RunEffect, type RunView } from './shared';

// The trolley run seen from the side: give it the run's view and the friends each frame, and draw `root` with `camera`.

export interface LaneFigure {
  id: CharacterId;
  x: number;
  y: number;
  yaw: number;
  vy: number;
  grounded: boolean;
  stance: 'stand' | 'crouch' | 'slide';
  // On one of the higher ways, or jumping from it.
  deep: boolean;
}

export interface LaneFrame {
  view: RunView;
  present: readonly CharacterId[];
  figures: readonly LaneFigure[];
  // The clapping's clock while the passengers of a late run clap; absent otherwise.
  applause?: number;
}

export const figureOf = (f: LaneFriend): LaneFigure => ({
  id: f.id, x: f.x, y: f.y, yaw: f.yaw, vy: f.vy, grounded: f.grounded, stance: f.slideTicks > 0 ? 'slide' : f.crouched ? 'crouch' : 'stand', deep: f.platform !== null,
});

export interface LaneSceneOptions {
  // Phones and software GL.
  lite: boolean;
  me: CharacterId;
  appearances?: Partial<Record<CharacterId, Appearance>>;
  reducedMotion?: boolean;
  // Touch screens: the floor is drawn higher, so that the buttons stand under it.
  touch?: boolean;
  // Where the models that come with the page are taken from.
  game?: (key: ModelKey) => THREE.Object3D | null;
}

export interface LaneScene {
  root: THREE.Group;
  camera: LaneCamera;
  // Draws everything again with the files that loaded; until then the building stands without its furniture.
  build(assets: TerminalAssets | null): void;
  update(frame: LaneFrame, seconds: number, aspect: number): void;
  // Shakes the picture for what just happened to the trolley.
  react(effects: readonly RunEffect[]): void;
  // The next update shows everything where it is, without easing.
  snap(): void;
  // The trolley and the friends out of the picture.
  arrows(): EdgeArrow[];
  // Words over a friend's head, and his emote.
  say(id: CharacterId, text: string): void;
  emote(id: CharacterId, emote: Emote): void;
  dispose(): void;
}

function drawHalo(context: CanvasRenderingContext2D, w: number): void {
  const round = context.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  round.addColorStop(0, 'rgba(255,255,255,0.75)');
  round.addColorStop(0.25, 'rgba(255,255,255,0.32)');
  round.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  round.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = round;
  context.fillRect(0, 0, w, w);
}

const BUBBLE = 2.2;
const TOUCH_MIDDLE = 1.8;
const SHAKES: Partial<Record<RunEffect['kind'], number>> = { bump: 0.4, hardStop: 0.7, tip: 1 };

// The game's lights and fog for this place: the lane carries its own light in its colours, and its own lamps for the figures.
export function laneLook(look: Look): Look {
  return { ...look, sky: 0xdde5ea, sunIntensity: 0, ambient: 0, environmentIntensity: 0, backgroundIntensity: 1, hdriBackground: false, exposure: 1, rain: false, headlights: false, playerLights: false, fog: { colour: 0xdde5ea, near: 400, far: 500 } };
}

export function createLaneScene(options: LaneSceneOptions): LaneScene {
  const root = new THREE.Group();
  root.name = 'lane';
  const camera = createLaneCamera({ reducedMotion: options.reducedMotion, middle: options.touch ? TOUCH_MIDDLE : undefined });
  const game = options.game ?? instantiate;
  const surfaces = createSurfaces(null);
  const signs: SetSurfaces = {
    signs: laneSignSurface(),
    posters: signSurfaces().posters,
    sun: { ...surfaces.sun, key: 'sunpatch', layer: 4, opacity: surfaces.sun.map ? 0.55 : 0.1, doubleSide: true },
    // Fainter than the terminal's, so that what stands before a window is not lost in its stars.
    glazing: { ...surfaces.glazing, key: 'lane-glazing', opacity: surfaces.glazing.map ? 0.55 : 0.16 },
    halo: { key: 'halo', kind: 'decal', map: canvasTexture(128, 128, drawHalo), layer: 1, opacity: 0.6 },
  };
  const own = new Set<THREE.Texture>();
  for (const s of [...Object.values(surfaces), ...Object.values(signs)]) if (s.map) own.add(s.map);

  const front = new THREE.DirectionalLight(0xfff8ee, 1.9);
  front.position.set(-4, 9, 12);
  const light = new THREE.Group();
  light.add(new THREE.HemisphereLight(0xfbfbfa, 0x9ea2a6, 1.9), front, front.target);

  let set: THREE.Object3D | null = null;
  let movers: Movers | null = null;
  let people: People | null = null;
  let passengers: LatePassengers | null = null;
  let last: LaneFrame | null = null;
  let now = 0;
  let fresh = true;
  let gone = false;

  const clear = () => {
    const materials = new Set<THREE.Material>();
    set?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      materials.add(mesh.material as THREE.Material);
    });
    for (const material of materials) material.dispose();
    movers?.dispose();
    people?.dispose();
    passengers?.dispose();
    root.clear();
  };

  const build = (assets: TerminalAssets | null) => {
    if (gone) return;
    clear();
    surfaces.zellige.map = assets?.textures.zellige ?? null;
    const pour: Pour = { batch: new LaneBatch(), s: surfaces, textured: new Map() };
    buildLaneSet(pour, signs, assets ? { assets, game } : null, { lite: options.lite });
    if (assets) pourCrowd(pour);
    set = pour.batch.build({ shadows: false }).get('shell')!;
    movers = createMovers(pour, assets ? game : null);
    people = createPeople(pour, assets ? game : null, options.me, options.appearances ?? {});
    passengers = createLatePassengers();
    root.add(light, set, movers.group, people.group, passengers.group);
    fresh = true;
  };

  build(null);
  return {
    root,
    camera,
    build,
    update(frame, seconds, aspect) {
      if (gone) return;
      last = frame;
      now += seconds;
      const mine = frame.figures.find((f) => f.id === options.me);
      const x = mine?.x ?? frame.view.x;
      const target = { x, floor: floorAt(x), facing: mine ? -Math.sign(Math.sin(mine.yaw)) : 1 };
      if (fresh) camera.snap(target, aspect);
      else camera.update(target, seconds, aspect);
      movers!.update(frame.view, seconds, now, fresh);
      people!.update(frame, seconds, now, fresh);
      passengers!.update(frame.applause);
      for (const figure of frame.present) {
        const mesh = people!.figure(figure);
        if (mesh) tickBubble(mesh, now);
      }
      fresh = false;
    },
    say(id, text) {
      const mesh = people?.figure(id);
      if (!mesh) return;
      showBubble(mesh, text, now);
      // As the names: the side camera stands further off than the game's.
      mesh.getObjectByName('bubble')?.scale.multiplyScalar(options.lite ? BUBBLE + 0.8 : BUBBLE);
    },
    emote(id, emote) {
      const mesh = people?.figure(id);
      // Luiz sits: only those on their feet have the gestures.
      if (mesh && id !== 'luiz') playEmote(mesh, emote, now);
    },
    react(effects) {
      for (const e of effects) camera.shake(SHAKES[e.kind] ?? 0);
    },
    snap() {
      fresh = true;
    },
    arrows() {
      if (!last) return [];
      return edgeArrows(camera.camera, [{ id: 'trolley', x: last.view.x, y: floorAt(last.view.x) }, ...last.figures.filter((f) => f.id !== options.me)]);
    },
    dispose() {
      gone = true;
      clear();
      for (const texture of own) texture.dispose();
    },
  };
}
