import { CHARACTER_IDS, NEUTRAL_INPUT, createLanePredictor, type CharacterId, type ClientMessage, type Emote, type InputFields, type LobbyMessage, type PianoNote, type Rapier, type SideKind, type SideSnapshotMessage } from '@lodgy/shared';
import type * as THREE from 'three';
import type { GameAudio } from '../audio/audio';
import type { GameInput } from '../input/source';
import { hasJoystick } from '../input/touch';
import { createAlbum, type Album } from '../net/album';
import { createSideReconciler } from '../prediction/sideReconciler';
import { teamView } from '../ui/hud/teamView';
import type { TeamView } from '../ui/hud/teamView';
import { complaintText } from '../ui/story/complaints';
import type { TouchUi } from '../ui/touchUi';
import type { EndingSounds } from './endingPlay';
import { createFlightPlace } from './flightPlace';
import { createMetroPlace } from './metroPlace';
import { createSideStage, type SidePlace, type SideStage } from './sideStage';
import { createStageSwap } from './stageSwap';
import { createStreetPlace } from './streetPlace';
import { createTrolleyPlace } from './trolleyPlace';

// What a running game hands over to a side stage, so that the game itself only asks whether one is on.

export interface SideRunDeps {
  doc: Document;
  win: Window;
  renderer: THREE.WebGLRenderer;
  playerId: string;
  lobby(): LobbyMessage;
  input: GameInput;
  touchUi: (TouchUi & { releaseAll?(): void }) | null;
  faces(view: TeamView): void;
  audio: { play: GameAudio['play']; setLoop: GameAudio['setLoop']; graph: GameAudio['graph'] };
  // The world stands still.
  halted(): boolean;
  lite: boolean;
  rapier: Rapier;
  send(message: ClientMessage): void;
  complain(): void;
  // Closes the chat and the emote wheel.
  alone(): void;
}

export interface SideRun {
  push(message: SideSnapshotMessage): void;
  // One tick: reads the controls, sends them and moves the own friend ahead.
  tick(seq: number, read: InputFields, frozen: boolean): void;
  frame(seconds: number, now: number, alpha: number): void;
  pause(): void;
  say(playerId: string, line: number): void;
  toast(text: string, now: number): void;
  emote(playerId: string, emote: Emote): void;
  piano(notes: readonly PianoNote[]): void;
  // Another stage takes over, once this one may go.
  change(kind: SideKind): void;
  // Whether there is anybody to emote or write to.
  talks(): boolean;
  dispose(): void;
}

function sidePredictor(rapier: Rapier) {
  const lane = createLanePredictor(rapier);
  return { ...createSideReconciler(lane), dispose: () => lane.dispose() };
}

export function createSideRun(first: SideKind, deps: SideRunDeps): SideRun {
  const { doc, renderer, input, touchUi } = deps;
  const characterOf = (playerId: string): CharacterId | undefined => deps.lobby().players.find((p) => p.playerId === playerId)?.appearance.characterId as CharacterId | undefined;
  const me = characterOf(deps.playerId) ?? 'huu';
  // Read when a figure is first drawn, so a friend who joins later has his own looks.
  const appearances = () => Object.fromEntries(deps.lobby().players.map((p) => [p.appearance.characterId, p.appearance]));
  const looks = appearances();
  const exposure = renderer.toneMappingExposure;
  const touch = touchUi !== null;
  const reducedMotion = deps.win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sounds: EndingSounds = { play: (name) => deps.audio.play(name), loop: (name, on, params) => deps.audio.setLoop(name, on, params) };

  // Kept for the whole ending, so that the pictures are fetched once.
  let album: { album: Album; loaded: Promise<unknown> } | null = null;
  const openAlbum = () => {
    if (album) return album;
    let store: Storage | null = null;
    try {
      store = deps.win.localStorage;
    } catch {
      store = null;
    }
    const made = createAlbum({ fetch: (url, init) => deps.win.fetch(url, init), store });
    return (album = { album: made, loaded: made.load().catch(() => {}) });
  };
  const credits = () => deps.win.fetch('/CREDITS.md').then((r) => (r.ok ? r.text() : null)).catch(() => null);

  type Held = SideStage<never> & { holder: HTMLElement };
  const open = (kind: SideKind): Held => {
    const holder = doc.createElement('div');
    doc.body.append(holder);
    touchUi?.releaseAll?.();
    deps.send({ type: 'loading' });
    const make = <V>(place: SidePlace<V>, cover?: string): Held => {
      const stage = createSideStage({ doc, keys: deps.win, parent: holder, place, touch, ready: () => deps.send({ type: 'loaded' }), complain: deps.complain, cover });
      const dispose = () => {
        stage.dispose();
        holder.remove();
      };
      // Object.create keeps the stage's getters.
      return Object.assign(Object.create(stage) as SideStage<never>, { holder, dispose });
    };
    const shared = { parent: holder, me, lite: deps.lite, touch, reducedMotion, sounds };
    switch (kind) {
      case 'trolley':
        return make(
          createTrolleyPlace({
            ...shared,
            appearances: looks,
            // Luiz sits on the trolley: he has nothing of his own to move.
            predictor: me === 'luiz' ? undefined : sidePredictor(deps.rapier),
          }),
        );
      case 'flight':
        openAlbum();
        return make(
          createFlightPlace({ ...shared, renderer, appearances: looks, present: Object.keys(looks) as CharacterId[], beat: (press) => deps.send({ type: 'dinnerBeat', ...press }) }),
          '#14111c',
        );
      case 'metro':
        return make(
          createMetroPlace({
            ...shared,
            appearances: looks,
            lastWord: (word) => deps.send(word.kind === 'emote' ? { type: 'emote', emote: word.emote } : { type: 'chat', text: word.text }),
          }),
          '#0d0b12',
        );
      case 'street': {
        const { album: pictures, loaded } = openAlbum();
        return make(createStreetPlace({ parent: holder, me, lite: deps.lite, touch, graph: () => deps.audio.graph(), halted: () => deps.halted(), play: (notes) => deps.send({ type: 'piano', notes }), appearance: looks[me], album: pictures, albumLoaded: loaded, credits }), '#fff');
      }
    }
  };

  const swap = createStageSwap(first, open);
  return {
    push(message) {
      // One already on its way for the next stage, or the last of the one before.
      if (swap.waiting() || message.side.kind !== swap.kind()) return;
      Object.assign(looks, appearances());
      swap.stage().push(message.side as never, message.ackSeq, message.effects ?? [], performance.now() / 1000);
    },
    tick(seq, read, frozen) {
      // The stage that is leaving is only watched.
      const fields = swap.waiting() ? NEUTRAL_INPUT : swap.stage().fields(read, frozen);
      deps.send({ type: 'input', ...fields, seq });
      swap.stage().record(seq, fields);
    },
    frame(seconds, now, alpha) {
      swap.step();
      const stage = swap.stage();
      touchUi?.setJoystick(hasJoystick(input) ? input.joystick() : null);
      const canvas = renderer.domElement;
      stage.frame(seconds, now, alpha, canvas.clientWidth / Math.max(1, canvas.clientHeight));
      const alone = stage.alone();
      doc.body.classList.toggle('side-alone', alone);
      if (alone) deps.alone();
      const off = stage.off();
      const players = deps.lobby().players.map((p) => (off.includes(p.appearance.characterId as CharacterId) ? { ...p, connected: false } : p));
      deps.faces(teamView(players, [], deps.playerId, CHARACTER_IDS));
      renderer.toneMappingExposure = 1;
      renderer.render(stage.scene, stage.camera);
    },
    pause: () => swap.stage().pause(),
    toast: (text, now) => swap.stage().toast(text, now),
    say(playerId, line) {
      const id = characterOf(playerId);
      if (id) swap.stage().say(id, complaintText(line));
    },
    emote(playerId, emote) {
      const id = characterOf(playerId);
      if (id) swap.stage().emote(id, emote);
    },
    piano: (notes) => swap.stage().piano(notes),
    change: (kind) => swap.change(kind),
    talks: () => !swap.stage().alone(),
    dispose() {
      swap.dispose();
      doc.body.classList.remove('side-alone');
      renderer.toneMappingExposure = exposure;
    },
  };
}
