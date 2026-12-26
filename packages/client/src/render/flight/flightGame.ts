import { journeyAt, type CharacterId, type ClientMessage, type LobbyMessage, type PlayerSnapshot, type SkyState, type StoryStateMessage, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import type { GameAudio } from '../../audio/audio';
import { createStopTurn, edgeMarks } from '../../ui/story/friday/flightAid';
import { createFlightControl } from '../../ui/story/friday/flightControl';
import { createFlightUi } from '../../ui/story/friday/flightUi';
import type { lookFor } from '../humanRig';
import { createFlightStage } from './flightStage';

// The flight in the running game: the scene, the screen and the keys behind one object.

export interface FlightGameDeps {
  doc: Document;
  touch: boolean;
  lite: boolean;
  calm: boolean;
  send(message: ClientMessage): void;
  audio: Pick<GameAudio, 'setLoop'>;
  aim(): { yaw: number; pitch: number };
  turn(yaw: number, pitch: number): void;
}

export function createFlightGame(deps: FlightGameDeps) {
  const stage = createFlightStage({ lite: deps.lite, calm: deps.calm });
  const ui = createFlightUi(deps.doc, { touch: deps.touch }, { act: (down) => control.act(down), burn: (way) => control.burn(way) });
  const turn = createStopTurn({ calm: deps.calm });
  const forward = new THREE.Vector3();
  const control = createFlightControl({
    ui,
    send: deps.send,
  });
  let lobby: LobbyMessage | null = null;
  // The game's own field of view, put by while the photo has its own.
  let fov: number | null = null;
  const who = (playerId: string): CharacterId | undefined => lobby?.players.find((entry) => entry.playerId === playerId)?.appearance.characterId;

  return {
    group: stage.group,
    look: stage.look,
    pose: stage.pose,
    posing: stage.posing,
    wear: (id: CharacterId, appearance: Parameters<typeof lookFor>[0]) => stage.wear(id, appearance),
    // The players as they are to be drawn this frame.
    players(players: readonly PlayerSnapshot[], at: { state: StoryStateMessage | null; lobby: LobbyMessage; sky: SkyState | undefined; floor: number | undefined; self: string; dt: number; halted: boolean }): PlayerSnapshot[] {
      lobby = at.lobby;
      stage.see(at.state?.flight ?? null);
      stage.tick(at.dt, at.halted);
      return stage.place(players, { sky: at.sky, floor: at.floor, self: at.self, who });
    },
    // After the game has set its camera: the photo takes it, and the scene and the screen follow.
    frame(args: { players: readonly PlayerSnapshot[]; self: string; camera: THREE.PerspectiveCamera; seconds: number; dt: number; playing: boolean }): void {
      const me = who(args.self);
      const shot = stage.camera();
      if (shot) {
        args.camera.position.set(shot.position.x, shot.position.y, shot.position.z);
        args.camera.lookAt(shot.target.x, shot.target.y, shot.target.z);
      }
      const wanted = shot ? shot.fov : fov;
      if (wanted !== null && wanted !== args.camera.fov) {
        if (shot) fov ??= args.camera.fov;
        args.camera.fov = wanted;
        args.camera.updateProjectionMatrix();
      }
      if (!shot) fov = null;
      stage.update({ players: args.players, who, self: me ?? null, camera: args.camera.position, seconds: args.seconds, dt: args.dt });
      const view = stage.view();
      const others: Partial<Record<CharacterId, Vec3>> = {};
      let pos: Vec3 | null = null;
      for (const player of args.players) {
        const id = who(player.playerId);
        if (player.playerId === args.self) pos = player.pos;
        else if (id) others[id] = player.pos;
      }
      control.frame(me ? view : null, { me: me!, pos, others }, args.playing);
      const by = args.playing ? turn.step(view, me ?? null, pos, deps.aim(), args.dt) : null;
      if (by) deps.turn(by.yaw, by.pitch);
      args.camera.getWorldDirection(forward);
      const half = Math.atan(Math.tan((args.camera.fov * Math.PI) / 360) * args.camera.aspect);
      ui.marks(view && me && args.playing && !shot ? edgeMarks(view, me, args.camera.position, Math.atan2(-forward.x, -forward.z), half) : []);
      // The higher, the more wind.
      const climb = view ? journeyAt(view.part, view.drift.t).climb / 85 : 0;
      deps.audio.setLoop('wind', view !== null && args.playing, { volume: 0.08 + 0.3 * climb, rate: 0.8 + 0.3 * climb });
    },
    key: (code: string, down: boolean): boolean => control.key(code, down),
    heard: (kind: string): void => control.heard(kind),
    dispose(): void {
      deps.audio.setLoop('wind', false);
      control.dispose();
      stage.dispose();
    },
  };
}

export type FlightGame = ReturnType<typeof createFlightGame>;
