import { CHARACTER_IDS, createLanePredictor, type CharacterId, type Emote, type InputFields, type LobbyMessage, type Rapier, type SideKind, type SideSnapshotMessage } from '@lodgy/shared';
import type * as THREE from 'three';
import type { GameAudio } from '../audio/audio';
import type { GameInput } from '../input/source';
import { hasJoystick } from '../input/touch';
import { createSideReconciler } from '../prediction/sideReconciler';
import { teamView } from '../ui/hud/teamView';
import type { TeamView } from '../ui/hud/teamView';
import { complaintText } from '../ui/story/complaints';
import type { TouchUi } from '../ui/touchUi';
import { createSideStage } from './sideStage';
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
  audio: { play: GameAudio['play']; setLoop: GameAudio['setLoop'] };
  lite: boolean;
  rapier: Rapier;
  send(message: { type: 'input'; seq: number } & InputFields | { type: 'loading' } | { type: 'loaded' }): void;
  complain(): void;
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
  dispose(): void;
}

function sidePredictor(rapier: Rapier) {
  const lane = createLanePredictor(rapier);
  return { ...createSideReconciler(lane), dispose: () => lane.dispose() };
}

export function createSideRun(kind: SideKind, deps: SideRunDeps): SideRun {
  const { doc, renderer, input, touchUi } = deps;
  const characterOf = (playerId: string): CharacterId | undefined => deps.lobby().players.find((p) => p.playerId === playerId)?.appearance.characterId as CharacterId | undefined;
  const me = characterOf(deps.playerId) ?? 'huu';
  // Read when a figure is first drawn, so a friend who joins later has his own looks.
  const appearances = () => Object.fromEntries(deps.lobby().players.map((p) => [p.appearance.characterId, p.appearance]));
  const looks = appearances();
  const exposure = renderer.toneMappingExposure;
  const touch = touchUi !== null;
  const holder = doc.createElement('div');
  doc.body.append(holder);
  touchUi?.releaseAll?.();
  deps.send({ type: 'loading' });
  const place = (() => {
    switch (kind) {
      case 'trolley':
        return createTrolleyPlace({
          parent: holder,
          me,
          appearances: looks,
          lite: deps.lite,
          touch,
          reducedMotion: deps.win.matchMedia('(prefers-reduced-motion: reduce)').matches,
          sounds: { play: (name) => deps.audio.play(name), loop: (name, on, params) => deps.audio.setLoop(name, on, params) },
          // Luiz sits on the trolley: he has nothing of his own to move.
          predictor: me === 'luiz' ? undefined : sidePredictor(deps.rapier),
        });
    }
  })();
  const stage = createSideStage({ doc, keys: deps.win, parent: holder, place, touch, ready: () => deps.send({ type: 'loaded' }), complain: deps.complain });
  return {
    push(message) {
      Object.assign(looks, appearances());
      stage.push(message.side, message.ackSeq, message.effects ?? [], performance.now() / 1000);
    },
    tick(seq, read, frozen) {
      const fields = stage.fields(read, frozen);
      deps.send({ type: 'input', ...fields, seq });
      stage.record(seq, fields);
    },
    frame(seconds, now, alpha) {
      deps.faces(teamView(deps.lobby().players, [], deps.playerId, CHARACTER_IDS));
      touchUi?.setJoystick(hasJoystick(input) ? input.joystick() : null);
      const canvas = renderer.domElement;
      stage.frame(seconds, now, alpha, canvas.clientWidth / Math.max(1, canvas.clientHeight));
      renderer.toneMappingExposure = 1;
      renderer.render(stage.scene, stage.camera);
    },
    pause: () => stage.pause(),
    toast: (text, now) => stage.toast(text, now),
    say(playerId, line) {
      const id = characterOf(playerId);
      if (id) stage.say(id, complaintText(line));
    },
    emote(playerId, emote) {
      const id = characterOf(playerId);
      if (id) stage.emote(id, emote);
    },
    dispose() {
      stage.dispose();
      holder.remove();
      renderer.toneMappingExposure = exposure;
    },
  };
}
