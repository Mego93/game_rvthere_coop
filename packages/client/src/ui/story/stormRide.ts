import { type BuiltCourse, type CharacterId, type EventMessage, type LobbyMessage, type PlayerSnapshot, type StoryStateMessage, type VehicleState } from '@lodgy/shared';
import * as THREE from 'three';
import type { GameAudio } from '../../audio/audio';
import { createStormScene } from '../../render/stormScene';
import { createWindscreen } from '../../render/windscreen';
import { createStormUi, splashed, stormModel } from './stormUi';

// The drive home through the storm as the game draws it.
export interface StormFrame {
  now: number;
  state: StoryStateMessage | null;
  lobby: LobbyMessage;
  players: readonly PlayerSnapshot[];
  vehicle: VehicleState | null;
  camera: THREE.Camera;
  playing: boolean;
  halted: boolean;
}

export interface StormRide {
  frame(frame: StormFrame): void;
  event(message: EventMessage, now: number): void;
  dispose(): void;
}

export function createStormRide(deps: { doc: Document; course: BuiltCourse; scene: THREE.Scene; lite: boolean; touch: boolean; playerId: string; audio: GameAudio }): StormRide {
  const scene = createStormScene(deps.course, { lite: deps.lite });
  deps.scene.add(scene.group);
  const glass = createWindscreen(deps.doc, { lite: deps.lite });
  // Over the picture, under every panel.
  deps.doc.body.append(glass.element);
  const ui = createStormUi(deps.doc, { touch: deps.touch });
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let steam: number | null = null;
  // The glass's own clock stands while the game does.
  let age = 0;
  let last: number | null = null;

  return {
    frame(frame) {
      if (last !== null && !frame.halted) age += frame.now - last;
      last = frame.now;
      scene.update({ camera: frame.camera, now: age, reducedMotion: still.matches });
      const view = frame.state?.storm ?? null;
      const me: CharacterId | null = frame.lobby.players.find((entry) => entry.playerId === deps.playerId)?.appearance.characterId ?? null;
      const seat = frame.players.find((player) => player.playerId === deps.playerId)?.seat ?? null;
      const open = frame.playing && !frame.halted && view !== null && seat !== null;
      // A menu or the chat over it leaves the glass as it is: opening one must not clear the view.
      glass.element.style.visibility = frame.lobby.phase === 'playing' && !frame.halted && view !== null && seat !== null ? '' : 'hidden';
      ui.setVisible(open);
      if (!view || !me) return;
      if (splashed(steam, view.steam)) {
        glass.splash(age);
        if (frame.vehicle) scene.splash(frame.vehicle.pos, age);
        deps.audio.play('splash');
      }
      steam = view.steam;
      if (seat !== null) glass.update({ steam: view.steam, wiping: view.wiping.length > 0, role: seat === 'driver' ? 'driver' : 'passenger', now: age });
      ui.update(stormModel({ view, me, seat, passengers: frame.players.filter((player) => player.seat !== null && player.seat !== 'driver').length, touch: deps.touch }));
    },
    event(message) {
      if (message.kind === 'lightning') scene.lightning(age);
    },
    dispose() {
      glass.dispose();
      ui.dispose();
      scene.dispose();
    },
  };
}
