import { massageSong, riadFloorAt, type BuiltCourse, type CharacterId, type ClientMessage, type Lane, type LobbyMessage, type MassageView, type PlayerSnapshot, type SongMove, type StoryStateMessage } from '@lodgy/shared';
import * as THREE from 'three';
import type { GameAudio } from '../../../audio/audio';
import { MASSAGE_LOOP_SECONDS } from '../../../audio/music';
import { createRiadScene, massageCamera, type RiadFriend, type RiadScene } from '../../../render/riadScene';
import { createViewAge } from '../night/dinnerModel';
import { createLanePlay, laneOfKey } from './lanes';
import { createSongClock, massageChanges, massageModel, massageMusicPlan } from './massageModel';
import { createMassageUi } from './massageUi';

// The riad as the game draws and plays it.
export interface MassageFrame {
  now: number;
  seconds: number;
  state: StoryStateMessage | null;
  lobby: LobbyMessage;
  players: readonly PlayerSnapshot[];
  camera: THREE.PerspectiveCamera;
  // A run is on and no menu is over it.
  playing: boolean;
  halted: boolean;
}

export interface MassageRoom {
  frame(frame: MassageFrame): void;
  // True when the key was a move.
  key(event: KeyboardEvent): boolean;
  dispose(): void;
}

export interface MassageRoomDeps {
  doc: Document;
  course: BuiltCourse;
  scene: THREE.Scene;
  lite: boolean;
  touch: boolean;
  playerId: string;
  send(message: ClientMessage): void;
  audio: GameAudio;
}

const MUSIC = ['massageSoft', 'massageDrums'] as const;
// s the loop may be off the song before it is started again.
const DRIFT = 0.07;
const FLOOR = riadFloorAt(0, -4) ?? 0;

export function createMassageRoom(deps: MassageRoomDeps): MassageRoom {
  const { doc, audio, send } = deps;
  const scene: RiadScene = createRiadScene({ lite: deps.lite });
  deps.scene.add(scene.group);
  doc.body.classList.add('massage-room');
  doc.body.classList.toggle('massage-touch', deps.touch);
  const now = () => performance.now() / 1000;
  const viewAge = createViewAge();
  const clock = createSongClock();
  let song: { late: boolean; moves: SongMove[]; play: ReturnType<typeof createLanePlay> } | null = null;
  let view: MassageView | null = null;
  let me: CharacterId | null = null;
  let receivedAt = 0;
  let open = false;
  // Page time at which the running music loop's start would have been.
  let music: { name: string; start: number } | null = null;
  let ownFov: number | null = null;

  const time = (halted?: boolean): number | null => (view ? clock(view, receivedAt, now(), halted) : null);
  const from = () => (me ? (view?.friends[me]?.from ?? 0) : 0);

  const press = (lane: Lane) => {
    const at = time();
    if (!open || !song || at === null) return;
    const made = song.play.press(lane, at, from());
    if (!made) return;
    ui.flash(lane, made.good);
    audio.play(made.good ? 'beat' : 'crack', { volume: made.good ? 0.4 : 0.8 });
    send({ type: 'massagePress', lane, beat: made.beat, off: made.off });
  };
  const ui = createMassageUi(doc, { touch: deps.touch }, { press });

  const playMusic = (at: number | null, on: boolean) => {
    const wanted = on ? massageMusicPlan(at) : null;
    for (const name of MUSIC) if (wanted?.name !== name) audio.setLoop(name, false);
    if (!wanted) {
      music = null;
      return;
    }
    const start = now() - wanted.offset;
    const off = music?.name === wanted.name ? Math.abs((((start - music.start) % MASSAGE_LOOP_SECONDS) + 1.5 * MASSAGE_LOOP_SECONDS) % MASSAGE_LOOP_SECONDS - MASSAGE_LOOP_SECONDS / 2) : Infinity;
    if (off > DRIFT) {
      audio.setLoop(wanted.name, false);
      music = { name: wanted.name, start };
    }
    audio.setLoop(wanted.name, true, { volume: wanted.volume, offset: wanted.offset });
  };

  return {
    frame(frame) {
      const next = frame.state?.massage ?? null;
      receivedAt = viewAge(next, now(), frame.halted);
      const characterOf = (playerId: string) => frame.lobby.players.find((entry) => entry.playerId === playerId)?.appearance.characterId ?? null;
      me = characterOf(deps.playerId);
      const present = frame.lobby.players.map((entry) => entry.appearance.characterId);
      const changes = next && next !== view ? massageChanges(view, next, me, present) : null;
      view = next;
      if (view && (!song || song.late !== view.late)) {
        const moves = massageSong(view.late);
        song = { late: view.late, moves, play: createLanePlay(moves) };
      }
      open = frame.playing && !frame.halted && view !== null;
      const at = time(frame.halted);
      const model = view ? massageModel({ view, me, present }) : null;
      ui.update(model);
      ui.setVisible(open);
      const on = open && model?.lanes === 'on' && at !== null;
      if (song && at !== null) {
        for (const lane of on ? song.play.missed(at, from()) : []) {
          ui.missed(lane);
          audio.play('crack', { volume: 0.5 });
          audio.play('aie', { volume: 0.35 });
        }
        ui.moves(on ? song.play.moves(at, from()) : []);
      } else ui.moves([]);

      const seconds = now();
      if (changes) {
        for (const id of changes.yelled) {
          scene.yell(id, seconds);
          if (open) audio.play('aie', { volume: id === me ? 1 : 0.7 });
        }
        if (changes.shake && open) ui.shake();
        for (const { id, cold } of changes.woken) {
          if (!cold) continue;
          scene.coldWater(id, seconds);
          if (open) audio.play('splash');
        }
        if (changes.calm) {
          scene.calm(seconds);
          if (open) audio.play('chime');
        }
      }
      playMusic(at, open);
      audio.setLoop('roofRain', open, { volume: at !== null && massageMusicPlan(at) === null ? 0.6 : 0.2 });
      audio.setMuffled(open && me !== null && view?.friends[me]?.out === true);

      const friends: RiadFriend[] = frame.lobby.players.map((entry) => {
        const id = entry.appearance.characterId;
        const mine = view?.friends[id];
        if (mine) return { id, appearance: entry.appearance, table: mine.table, place: view!.part === 'song' ? 'table' : 'tea', out: mine.out };
        const snap = frame.players.find((player) => player.playerId === entry.playerId);
        return { id, appearance: entry.appearance, table: 0, place: 'free', ...(snap ? { x: snap.pos.x, y: snap.pos.y, z: snap.pos.z, yaw: snap.yaw } : {}) };
      });
      const table = me ? view?.friends[me]?.table : undefined;
      const lying = view?.part === 'song' && table !== undefined;
      if (lying) {
        const shot = massageCamera(table);
        ownFov ??= frame.camera.fov;
        frame.camera.position.copy(shot.position);
        frame.camera.lookAt(shot.target);
        if (frame.camera.fov !== shot.fov) {
          frame.camera.fov = shot.fov;
          frame.camera.updateProjectionMatrix();
        }
      } else {
        if (ownFov !== null) {
          frame.camera.fov = ownFov;
          frame.camera.updateProjectionMatrix();
          ownFov = null;
        }
        // Arriving and at tea, the whole group is looked at from the pool's side.
        frame.camera.position.set(0, FLOOR + 2.6, 1.2);
        frame.camera.lookAt(0, FLOOR + 0.8, -4);
      }
      scene.update({ camera: frame.camera, seconds: frame.halted ? 0 : frame.seconds, now: seconds, massage: view, song: song?.moves ?? [], songTime: at, friends });
    },
    key(event) {
      const lane = laneOfKey(event.code);
      if (lane === null || view?.part !== 'song' || event.ctrlKey || event.metaKey || event.altKey) return false;
      if (!event.repeat) press(lane);
      return true;
    },
    dispose() {
      for (const name of [...MUSIC, 'roofRain'] as const) audio.setLoop(name, false);
      audio.setMuffled(false);
      doc.body.classList.remove('massage-room', 'massage-touch');
      ui.dispose();
      scene.dispose();
    },
  };
}
