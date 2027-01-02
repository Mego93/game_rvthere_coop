import {
  LOUNGE_HALF_LANE, LOUNGE_INTRO_SECONDS, LOUNGE_PICTURE_SPEED, LOUNGE_REACH, LOUNGE_WALK_SPEED, TICK_DT, clamp,
  type CharacterId, type InputFields, type LoungeEffect, type LoungeSideView, type LoungeView,
} from '@lodgy/shared';
import type { SoundName } from '../audio/soundMap';
import type { SideControls } from './sideStage';
import { createSoundGate } from './soundGate';

// Further than this between two views is somebody carried, not one who walked.
const JUMPED = 4;
// Inputs kept while no answer comes.
const MOST = 120;

const mix = (a: number, b: number, t: number) => (Math.abs(b - a) > JUMPED ? b : a + (b - a) * t);

export function blendLounge(a: LoungeSideView, b: LoungeSideView, t: number): LoungeSideView {
  const [from, to] = [a.lounge, b.lounge];
  const friends = new Map(from.friends.map((friend) => [friend.id, friend]));
  const passers = new Map(from.passers.map((passer) => [passer.id, passer]));
  return {
    kind: 'lounge',
    lounge: {
      ...to,
      friends: to.friends.map((friend) => ({ ...friend, x: mix(friends.get(friend.id)?.x ?? friend.x, friend.x, t) })),
      passers: to.passers.map((passer) => ({ ...passer, x: mix(passers.get(passer.id)?.x ?? passer.x, passer.x, t) })),
      star: to.star && { ...to.star, x: mix(from.star?.x ?? to.star.x, to.star.x, t) },
      picture: { ...to.picture, x: mix(from.picture.x, to.picture.x, t) },
      light: { ...to.light, x: mix(from.light.x, to.light.x, t) },
      luiz: { ...to.luiz, slid: mix(from.luiz.slid, to.luiz.slid, t) },
      trolley: to.trolley && { ...to.trolley, x: mix(from.trolley?.x ?? to.trolley.x, to.trolley.x, t) },
    },
  };
}

export interface LoungeOwn {
  x: number;
  // Of the picture, for the one filming; else null.
  picture: number | null;
}

// Where the own friend is once the server has taken these inputs, or null where he does not walk by himself.
export function loungeAhead(view: LoungeView, me: CharacterId, moves: readonly number[]): LoungeOwn | null {
  const friend = view.friends.find((f) => f.id === me);
  if (!friend || me === 'luiz' || view.phase === 'slide' || view.phase === 'done') return null;
  if (view.phase === 'intro' && view.left >= LOUNGE_INTRO_SECONDS) return null;
  if (view.video?.star === me) return null;
  const filming = view.picture.by === me;
  const speed = filming ? LOUNGE_PICTURE_SPEED : LOUNGE_WALK_SPEED;
  let x = filming ? view.picture.x : friend.x;
  for (const move of moves) x = clamp(x + (Number.isFinite(move) ? clamp(move, -1, 1) : 0) * speed * TICK_DT, -LOUNGE_HALF_LANE, LOUNGE_HALF_LANE);
  return filming ? { x: friend.x, picture: x } : { x, picture: null };
}

export interface LoungeMover {
  record(seq: number, input: InputFields): void;
  correct(view: LoungeView, ackSeq: number): void;
  pause(): void;
  // The view as drawn, with the own friend moved ahead.
  ahead(view: LoungeView, alpha: number): LoungeView;
}

export function createLoungeMover(me: CharacterId): LoungeMover {
  let newest: LoungeView | null = null;
  let pending: { seq: number; move: number }[] = [];
  let last = 0;
  return {
    record(seq, input) {
      last = Number.isFinite(input.moveX) ? clamp(input.moveX, -1, 1) : 0;
      pending.push({ seq, move: last });
      if (pending.length > MOST) pending.shift();
    },
    correct(view, ackSeq) {
      newest = view;
      pending = pending.filter((input) => input.seq > ackSeq);
    },
    pause() {
      pending = [];
      last = 0;
    },
    ahead(view, alpha) {
      const moves = pending.map((input) => input.move);
      const now = newest && loungeAhead(newest, me, moves);
      if (!now) return view;
      const before = loungeAhead(newest!, me, moves.slice(0, -1))!;
      const between = (a: number, b: number) => a + (b - a) * alpha;
      const filming = now.picture !== null;
      const vx = filming ? 0 : last * LOUNGE_WALK_SPEED;
      return {
        ...view,
        picture: filming && view.picture.by === me ? { ...view.picture, x: between(before.picture!, now.picture!) } : view.picture,
        friends: view.friends.map((f) => (f.id === me ? { ...f, x: between(before.x, now.x), vx, facing: vx > 0 ? 1 : vx < 0 ? -1 : f.facing } : f)),
      };
    },
  };
}

export function loungeControls(view: LoungeView, me: CharacterId): SideControls {
  const controls: SideControls = { jump: false, crouch: false, use: null };
  const friend = view.friends.find((f) => f.id === me);
  if (!friend || view.phase !== 'video') return controls;
  if (me === 'luiz') controls.use = view.video?.star !== 'luiz' && !view.score.leaned ? 'Complain' : null;
  else if (friend.role === 'light') controls.use = 'Put down';
  else if (friend.role === 'free') {
    if (view.picture.by === 'stand' && Math.abs(friend.x - view.picture.standX) <= LOUNGE_REACH) controls.use = 'Film';
    else if (view.light.by === null && Math.abs(friend.x - view.light.x) <= LOUNGE_REACH) controls.use = 'Light';
  }
  return controls;
}

export function createLoungeSounds(): (effects: readonly LoungeEffect[], now: number) => SoundName[] {
  const gate = createSoundGate();
  return (effects, now) =>
    gate(effects.flatMap((effect): SoundName[] => {
      switch (effect.kind) {
        case 'video': return ['shutter'];
        case 'pose': return [effect.good ? 'pickup' : 'boo'];
        case 'phone': return ['click'];
        case 'light': return effect.held ? ['click'] : [];
        case 'likes': return ['clap'];
        case 'slide': return ['aie'];
        case 'call': return ['chime'];
        default: return [];
      }
    }), now);
}
