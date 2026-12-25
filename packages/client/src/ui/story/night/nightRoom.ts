import {
  CASINO_RED,
  CHARACTER_IDS,
  CHARACTER_NAMES,
  DANCE_LEAD,
  GYM_BEAT_WINDOW,
  INVITE_SECONDS,
  PALAIS_DANCES,
  type BuiltCourse,
  type CharacterId,
  type ClientMessage,
  type EventMessage,
  type LobbyMessage,
  type PlayerSnapshot,
  type StoryStateMessage,
  type TipGesture,
} from '@lodgy/shared';
import * as THREE from 'three';
import type { GameAudio } from '../../../audio/audio';
import { CHIP_COLOURS, casinoLook, createCasinoScene, type CasinoScene } from '../../../render/casinoScene';
import { loadCasinoModels } from '../../../render/casinoModels';
import type { Look } from '../../../render/conditions';
import { createDinnerFriends } from '../../../render/palaisFriends';
import { loadPalaisModels } from '../../../render/palaisModels';
import { createPalaisScene, palaisLook, type RoomScene } from '../../../render/palaisScene';
import { createBeatRing } from '../beatRing';
import { complaintText } from '../complaints';
import { atTable, spinLine, tapCell, type ClothSpot } from './casinoModel';
import { beatPress, createBeatAnchor, createGestureClock, createViewAge, dinnerModel, tipResult, type BeatPlan } from './dinnerModel';
import { musicPlan, roomTagScale, wheelPlan } from './music';
import { nightShot, turned, type ShotKind } from './nightCamera';
import { createNightUi, GESTURES } from './nightUi';

// The birthday dinner and the casino as the game draws and plays them.
export interface NightRoomFrame {
  now: number;
  seconds: number;
  state: StoryStateMessage | null;
  lobby: LobbyMessage;
  players: readonly PlayerSnapshot[];
  local: PlayerSnapshot | undefined;
  // The local look's yaw.
  yaw: number;
  camera: THREE.PerspectiveCamera;
  // A run is on and no menu is over it.
  playing: boolean;
  // The admin paused the game.
  halted: boolean;
  figures: ReadonlyMap<string, { mesh: THREE.Group }>;
}

export interface NightRoom {
  // Settles once the place is drawn.
  ready: Promise<void>;
  // Places and poses a friend's figure where the evening has its own say; false leaves it to the game.
  figure(mesh: THREE.Group, player: PlayerSnapshot, id: CharacterId, seconds: number, clock: number): boolean;
  // Call after the game's camera and figures, before drawing.
  frame(frame: NightRoomFrame): void;
  // The camera is the evening's at the moment.
  cameraTaken(): boolean;
  key(event: KeyboardEvent): boolean;
  event(message: EventMessage, now: number): void;
  // True when the refused bet was told here.
  showError(): boolean;
  dispose(): void;
}

export interface NightRoomDeps {
  doc: Document;
  course: BuiltCourse;
  scene: THREE.Scene;
  lite: boolean;
  touch: boolean;
  playerId: string;
  send(message: ClientMessage): void;
  audio: GameAudio;
  friend(): { cash: number; bank: number } | null;
  releasePointer(): void;
}

export const isNightRoom = (courseId: string): boolean => courseId === 'palais' || courseId === 'casino';
export const nightLook = (courseId: string, look: Look): Look => (courseId === 'palais' ? palaisLook(look) : courseId === 'casino' ? casinoLook(look) : look);

const MUSIC = ['dinnerMusic', 'finaleMusic', 'casinoMusic'] as const;
const NOTE_SECONDS = 3;
// s of the camera's way from one shot to the next.
const CAMERA_EASE = 0.35;

const css = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

export function createNightRoom(deps: NightRoomDeps): NightRoom {
  const { doc, course, scene, lite, audio, send } = deps;
  const dining = course.id === 'palais';
  let palais: RoomScene | null = null;
  let casino: CasinoScene | null = null;
  let disposed = false;
  const ready = (dining ? loadPalaisModels(lite) : loadCasinoModels(lite)).then(() => {
    if (disposed) return;
    if (dining) {
      palais = createPalaisScene(course, { lite });
      scene.add(palais.group);
    } else {
      casino = createCasinoScene(course, { lite });
      scene.add(casino.group);
    }
  });
  // The casino follows the dinner without a pause.
  if (dining) void loadCasinoModels(lite);
  doc.body.classList.add('night-room');
  doc.body.classList.toggle('night-touch', deps.touch);
  const acting = createDinnerFriends();
  const lit = new WeakSet<THREE.Group>();
  const tagged = new WeakSet<THREE.Object3D>();
  const now = () => performance.now() / 1000;

  let state: StoryStateMessage | null = null;
  let receivedAt = 0;
  const viewAge = createViewAge();
  let halted = false;
  let lastTime = 0;
  let me: CharacterId | null = null;
  const anchor = createBeatAnchor();
  const gestures = createGestureClock();
  let answered = '';
  let declined = false;
  let waveKey = '';
  let plan: (BeatPlan & { key: string }) | null = null;
  let hits = { key: '', beats: new Set<number>() };
  let inviteKey = '';
  let inviteOf = INVITE_SECONDS;
  let betting = false;
  let hidden = false;
  let spinSeen = 0;
  let note: { text: string; bad: boolean; until: number } | null = null;
  let shot: ShotKind | null = null;
  let shotName = '';
  let lookAtStart = 0;
  const eased = { position: new THREE.Vector3(), target: new THREE.Vector3() };
  let easing = false;
  let musicFirst: number | null = null;

  const beatRing = createBeatRing(doc, {
    timing: { period: 1, window: GYM_BEAT_WINDOW },
    now,
    label: deps.touch ? 'TAP' : 'F',
    touch: deps.touch,
    onHit: () => {
      const press = plan && beatPress(plan, now());
      if (!plan || !press) return;
      if (hits.key !== plan.key) hits = { key: plan.key, beats: new Set() };
      if (hits.beats.has(press.beat)) return;
      hits.beats.add(press.beat);
      send({ type: 'dinnerBeat', ...press });
    },
    onBeat: () => audio.play('beat', { volume: 0.5 }),
  });
  doc.getElementById('beat-ring')?.classList.add('night');

  const answer = (accept: boolean) => {
    if (halted || !inviteKey || answered === inviteKey) return;
    answered = inviteKey;
    declined = !accept;
    send({ type: 'dinnerAnswer', accept });
  };
  const gesture = (choice: TipGesture) => {
    const made = halted ? null : gestures.choose(choice, now());
    if (made) send({ type: 'gesture', ...made });
  };
  const view = () => state?.casino ?? null;
  const funds = () => (me ? (view()?.chips[me] ?? 0) : 0) + (deps.friend()?.cash ?? 0) + (deps.friend()?.bank ?? 0);
  const place = (cell: ClothSpot, amount: number) => {
    const bet = tapCell(me ? view()?.bets[me] : undefined, cell, amount, funds());
    note = null;
    if (bet === undefined) note = { text: 'You do not have the money for that.', bad: true, until: now() + NOTE_SECONDS };
    else send({ type: 'bet', bet });
  };
  const ui = createNightUi(doc, { touch: deps.touch }, {
    answer,
    gesture,
    cell: place,
    amount(amount) {
      const mine = me ? view()?.bets[me] : undefined;
      if (!mine) return;
      const cell: ClothSpot = { kind: mine.kind, ...(mine.number === undefined ? {} : { number: mine.number }), label: '', colour: 'felt' };
      const next = tapCell(undefined, cell, amount, funds());
      if (next && next.amount !== mine.amount) send({ type: 'bet', bet: next });
    },
    clear: () => send({ type: 'bet', bet: null }),
    ready: () => {
      if (me) send({ type: 'betReady', on: !view()?.ready.includes(me) });
    },
    show: (open) => (hidden = !open),
  });

  const music = (where: Parameters<typeof musicPlan>[0], first: number | null, on: boolean) => {
    const wanted = on ? musicPlan(where, first ?? musicFirst, now()) : null;
    // Beats that no longer fall on the music's start it again in step.
    if (wanted && first !== null) {
      const off = musicFirst === null ? 1 : Math.abs((((first - musicFirst) % 1) + 1.5) % 1 - 0.5);
      if (off > 0.07) for (const name of MUSIC) audio.setLoop(name, false);
      if (off > 0.07) musicFirst = first;
    }
    for (const name of MUSIC) if (wanted?.name !== name) audio.setLoop(name, false);
    if (wanted) audio.setLoop(wanted.name, true, { volume: wanted.volume, offset: wanted.offset });
  };

  const moveCamera = (next: ShotKind | null, frame: NightRoomFrame) => {
    const name = next ? JSON.stringify(next) : '';
    if (name !== shotName) {
      // A new shot starts straight on, and the look turns it from there.
      lookAtStart = frame.yaw;
      if (!shotName) easing = false;
      shotName = name;
    }
    shot = next;
    if (!next) return;
    const { position, target } = nightShot(next, turned(lookAtStart, frame.yaw));
    const share = easing ? 1 - Math.exp(-frame.seconds / CAMERA_EASE) : 1;
    easing = true;
    eased.position.lerp(new THREE.Vector3(position.x, position.y, position.z), share);
    eased.target.lerp(new THREE.Vector3(target.x, target.y, target.z), share);
    frame.camera.position.copy(eased.position);
    frame.camera.lookAt(eased.target);
  };

  const tagSmall = (figures: NightRoomFrame['figures']) => {
    for (const { mesh } of figures.values()) {
      const label = mesh.getObjectByName('label');
      if (!label || tagged.has(label)) continue;
      tagged.add(label);
      const at = new THREE.Vector3();
      const eye = new THREE.Vector3();
      label.onBeforeRender = (_renderer, _scene, camera) => {
        const size = roomTagScale(at.setFromMatrixPosition(label.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)));
        label.scale.set(size, 0.25 * size, 1);
      };
    }
  };

  const characterOf = (frame: NightRoomFrame, playerId: string) => frame.lobby.players.find((entry) => entry.playerId === playerId)?.appearance.characterId;
  let last: NightRoomFrame | null = null;

  const dinnerFrame = (frame: NightRoomFrame) => {
    const dinner = state?.dinner ?? null;
    const time = now();
    const since = time - receivedAt;
    palais?.update({
      seconds: frame.seconds,
      viewer: frame.camera.position,
      dinner,
      friends: frame.players.flatMap((player) => {
        const id = characterOf(frame, player.playerId);
        return id ? [{ id, x: player.pos.x, z: player.pos.z }] : [];
      }),
    });
    const seated = frame.local?.pinned === true && me !== null && dinner !== null;
    let next: ShotKind | null = null;
    if (seated) {
      const dance = dinner.wave?.accepted.includes(me!) ? PALAIS_DANCES.findIndex((d) => Math.hypot(d.friend.x - frame.local!.pos.x, d.friend.z - frame.local!.pos.z) < 0.7) : -1;
      next = dance >= 0 ? { kind: 'dance', place: dance } : dinner.part === 'finale' ? { kind: 'finale' } : { kind: 'table' };
    }
    moveCamera(next, frame);

    plan = null;
    if (!dinner || !me) {
      beatRing.setVisible(false);
      ui.dinner(null, null, { line: null, complaint: null, inviteOf });
      music(dinner?.part ?? null, null, frame.playing);
      return;
    }
    const wave = dinner.wave;
    waveKey = wave ? `${dinner.part}:${wave.invited.join()}` : '';
    const timed = wave ?? dinner.finale;
    const key = wave ? waveKey : 'finale';
    const first = timed ? anchor(key, timed.beatStartIn, receivedAt) : 0;
    const tip = dinner.tip?.asked.includes(me) ? dinner.tip : null;
    gestures.show(tip ? `${dinner.part}:${tip.gesture}:${tip.asked.join()}` : null, tip ? tip.left - since : 0, time);
    const model = dinnerModel({ view: dinner, me, since, start: first, now: time, answered: answered === waveKey, chosen: gestures.chosen() });
    if (model.invite && inviteKey !== waveKey) {
      inviteKey = waveKey;
      inviteOf = model.invite.left;
    }
    if (model.beat) plan = { ...model.beat, key };
    beatRing.setVisible(frame.playing && plan !== null);
    if (plan) beatRing.anchor(plan.start);
    beatRing.frame();
    const count = plan && hits.key === plan.key ? hits.beats.size : 0;
    let line: string | null = null;
    if (model.beat?.role === 'dance') line = `Dance! ${count} / ${model.beat.beats} good beats`;
    else if (model.beat?.role === 'clap') line = `Clap along: ${count} / ${model.beat.beats} (8 helps the dancers)`;
    else if (model.countdown !== null) line = `Clap for Luiz in ${model.countdown}…`;
    else if (model.beat?.role === 'finale') line = `${me === 'luiz' ? 'Dance' : 'Clap'} on the beat: ${count} / ${model.beat.beats}`;
    else if (wave && wave.accepted.includes(me) && wave.beatStartIn - since > 0) line = 'Get ready to dance…';
    else if (wave && declined && answered === waveKey && wave.beatStartIn - since > DANCE_LEAD) line = 'No dance this time';
    const complaint = dinner.finale && dinner.finale.level > 0 ? complaintText(dinner.finale.level - 1) : null;
    ui.dinner(model, dinner, { line, complaint, inviteOf });
    music(dinner.part, plan?.start ?? null, frame.playing);
  };

  const casinoFrame = (frame: NightRoomFrame) => {
    const game = view();
    const time = now();
    const luizGuest = !frame.lobby.players.some((entry) => entry.appearance.characterId === 'luiz');
    casino?.update({ seconds: frame.seconds, viewer: frame.camera.position, casino: game && { ...game, left: Math.max(0, game.left - (time - receivedAt)) }, luizGuest });
    const feet = frame.local?.pos ?? null;
    const near = atTable(feet, frame.local?.seat ?? null);
    const spinning = game !== null && (game.phase === 'wheel' || game.phase === 'result');
    const left = game ? Math.max(0, game.left - (time - receivedAt)) : 0;
    moveCamera(spinning && near ? { kind: game.phase === 'wheel' ? 'wheel' : 'cloth' } : null, frame);
    if (shot) {
      const own = frame.figures.get(deps.playerId);
      if (own) own.mesh.visible = false;
    }
    music(game ? 'casino' : null, null, frame.playing);
    const open = game !== null && me !== null && game.phase === 'bets' && near && frame.playing;
    if (game && game.phase === 'bets' && game.spin !== spinSeen) {
      spinSeen = game.spin;
      hidden = false;
      note = null;
    }
    const wheel = wheelPlan(game?.phase ?? null, left, frame.playing);
    audio.setLoop('wheel', wheel !== null, wheel ? { volume: 1, offset: wheel.offset } : undefined);
    const showing = open && !hidden;
    if (showing && !betting) deps.releasePointer();
    betting = showing;
    if (note && time > note.until) note = null;
    const friends = CHARACTER_IDS.flatMap((id) => (frame.lobby.players.some((entry) => entry.appearance.characterId === id) ? [{ id, colour: css(CHIP_COLOURS[id]) }] : []));
    ui.table(open ? { casino: game, me: me!, friends, chips: game.chips[me!] ?? 0, own: (deps.friend()?.cash ?? 0) + (deps.friend()?.bank ?? 0), left: Math.ceil(left), note } : null, !hidden);
    const drawn = game?.phase === 'result' && game.drawn !== undefined ? game.drawn : null;
    ui.spin(
      spinning && me
        ? { casino: game, friends, left: Math.ceil(left), line: drawn === null ? null : spinLine(game.bets[me], drawn), drawn: drawn === null ? null : { number: drawn, colour: drawn === 0 ? 'green' : CASINO_RED.includes(drawn) ? 'red' : 'black' } }
        : null,
    );
    ui.casinoBoard(game?.phase === 'board' ? game : null);
    ui.hint(game && game.phase === 'bets' && !near ? 'Walk up to the table to bet' : null);
    doc.body.classList.toggle('night-busy', showing || shot !== null || game?.phase === 'board');
  };

  return {
    ready,
    figure(mesh, player, id, seconds, clock) {
      const lights = palais ?? casino;
      if (lights && !lit.has(mesh)) {
        lit.add(mesh);
        lights.light(mesh);
      }
      if (!palais || !acting.act(mesh, player, id, state?.dinner ?? null, halted ? 0 : seconds, clock)) return false;
      // At the table one's own figure is in the picture, whatever the view.
      mesh.visible = true;
      return true;
    },
    frame(frame) {
      last = frame;
      state = frame.state;
      const time = now();
      receivedAt = viewAge(state, time, frame.halted);
      if (halted) gestures.hold(time - lastTime);
      // With the view's own age, so that the beats do not run ahead after a short pause.
      if (frame.halted) anchor.hold(time - lastTime);
      halted = frame.halted;
      lastTime = time;
      if (halted) frame = { ...frame, seconds: 0, playing: false };
      me = characterOf(frame, deps.playerId) ?? null;
      tagSmall(frame.figures);
      if (dining) {
        dinnerFrame(frame);
        doc.body.classList.toggle('night-busy', frame.local?.pinned === true);
      } else casinoFrame(frame);
      ui.setVisible(frame.playing);
    },
    cameraTaken: () => shot !== null,
    key(event) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
      if (event.code === 'KeyF' && beatRing.visible()) {
        beatRing.press();
        return true;
      }
      const digit = ['Digit1', 'Digit2', 'Digit3'].indexOf(event.code);
      if (digit < 0 || !state?.dinner || !me) return false;
      if (state.dinner.tip?.asked.includes(me)) gesture(GESTURES[digit]!.choice);
      else if (digit < 2 && state.dinner.wave?.invited.includes(me)) answer(digit === 0);
      else return false;
      return true;
    },
    event(message, clock) {
      const who = message.playerId !== undefined && last ? characterOf(last, message.playerId) : undefined;
      const own = message.playerId === deps.playerId;
      if (message.kind === 'flash') {
        palais?.flash?.();
        ui.flash();
      } else if ((message.kind === 'tipPaid' || message.kind === 'tipDodged') && own) ui.result(tipResult(message.kind));
      else if (message.kind === 'laugh' && who) {
        acting.laugh(who, clock);
        ui.result({ text: own ? 'The table laughs at you' : `The table laughs at ${CHARACTER_NAMES[who]}`, good: false });
      }
    },
    showError() {
      if (dining || view()?.phase !== 'bets') return false;
      note = { text: 'The table refused that bet.', bad: true, until: now() + NOTE_SECONDS };
      return true;
    },
    dispose() {
      disposed = true;
      for (const name of [...MUSIC, 'wheel'] as const) audio.setLoop(name, false);
      doc.body.classList.remove('night-room', 'night-busy', 'night-touch');
      beatRing.dispose();
      ui.dispose();
      palais?.dispose();
      casino?.dispose();
    },
  };
}
