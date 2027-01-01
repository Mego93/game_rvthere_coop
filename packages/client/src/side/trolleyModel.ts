import { PUSHER_BACK, PUSHER_STEP, floorAt, type CharacterId, type TrolleyView, type Vec3 } from '@lodgy/shared';
import type { SideControls } from './sideStage';

// Further than this between two views is a friend carried back, not one who walked.
const JUMPED = 8;

export function trolleyControls(view: TrolleyView, me: CharacterId): SideControls {
  if (view.run.done) return { jump: false, crouch: false, use: null };
  if (me === 'luiz') return { jump: false, crouch: false, use: view.run.inside ? null : 'Take', moan: true };
  return { jump: true, crouch: true, use: view.run.pushers.includes(me) ? 'Let go' : 'Use' };
}

export function trolleyHint(me: CharacterId, touch: boolean): string {
  if (touch) return '';
  return me === 'luiz' ? 'A D or ← → to lean · E to take a bottle' : 'A D or ← → to walk · Space jump · C crouch · E push and use';
}

const mix = (a: number, b: number, t: number) => (Math.abs(b - a) > JUMPED ? b : a + (b - a) * t);

export function blendTrolley(a: TrolleyView, b: TrolleyView, t: number): TrolleyView {
  const before = new Map(a.friends.map((friend) => [friend.id, friend]));
  return {
    ...b,
    run: {
      ...b.run,
      x: mix(a.run.x, b.run.x, t),
      tilt: mix(a.run.tilt, b.run.tilt, t),
      cases: Object.fromEntries(Object.entries(b.run.cases).map(([id, x]) => [id, mix(a.run.cases[id] ?? x, x, t)])),
    },
    friends: b.friends.map((friend) => {
      const old = before.get(friend.id);
      return old ? { ...friend, x: mix(old.x, friend.x, t), y: mix(old.y, friend.y, t) } : friend;
    }),
  };
}

export interface Predicted {
  pos: Vec3;
  yaw: number;
  vy: number;
  grounded: boolean;
  crouched: boolean;
  sliding: boolean;
  platform: number | null;
  // On the handle.
  holding: boolean;
  // Where the trolley is when the own friend pushes it alone, else null.
  trolleyX: number | null;
}

export function withPredicted(view: TrolleyView, me: CharacterId, own: Predicted): TrolleyView {
  const figure = { x: own.pos.x, y: own.pos.y, yaw: own.yaw, vy: own.vy, grounded: own.grounded, stance: own.sliding ? ('slide' as const) : own.crouched ? ('crouch' as const) : ('stand' as const), deep: own.platform !== null };
  // With a second pusher the trolley is the server's: he stands at its handle as it is drawn, not as it was last sent.
  if (own.holding && own.trolleyX === null) {
    figure.x = view.run.x - PUSHER_BACK - Math.max(0, view.run.pushers.indexOf(me)) * PUSHER_STEP;
    figure.y = floorAt(figure.x);
  }
  return {
    ...view,
    run: own.trolleyX === null ? view.run : { ...view.run, x: own.trolleyX },
    friends: view.friends.map((friend) => (friend.id === me ? { ...friend, ...figure } : friend)),
  };
}
