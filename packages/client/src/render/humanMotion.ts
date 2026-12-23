import { ENEMY_KNIFE_COOLDOWN, ENEMY_RUN_SPEED, ENEMY_SLIP_SECONDS, PLAYER_HEIGHT, type EnemyState } from '@lodgy/shared';

export type ClipName =
  | 'idle' | 'walk' | 'jog' | 'sprint' | 'jumpStart' | 'jumpLoop' | 'jumpLand' | 'crouchIdle' | 'crouchWalk' | 'slide'
  | 'sit' | 'drive' | 'carry' | 'carryIdle' | 'aim' | 'shoot' | 'melee' | 'knockback' | 'lie' | 'getUp' | 'death'
  | 'kneelFix' | 'consume' | 'dance' | 'golfSwing';

type MovingClip = 'walk' | 'jog' | 'sprint' | 'crouchWalk' | 'carry';

// m/s at the file's 1.8 m, measured from the clips' feet.
export const STRIDE_SPEEDS: Record<MovingClip, number> = { walk: 1.09, jog: 6.02, sprint: 9.18, crouchWalk: 0.74, carry: 0.69 };
// The fraction of the melee clip at which the knife lands (0.3 s of 1.0 s).
export const MELEE_STRIKE = 0.3;
// The file is 1.8 m tall and drawn at PLAYER_HEIGHT.
export const HUMAN_SCALE = PLAYER_HEIGHT / 1.8;

const MIN_RATE = 0.4;
const MAX_RATE = 2.4;
const STILL_SPEED = 0.3;
const JOG_SPEED = 2;
const SPRINT_SPEED = 5.5;
// Above this the carry walk skates, so the legs walk or run and only the arms carry.
const CARRY_WALK_SPEED = 1.3;
const KNOCKBACK_SECONDS = 0.35;
const GET_UP_SECONDS = 0.45;

export interface MotionInput {
  speed: number;
  grounded: boolean;
  vy: number;
  stance: 'stand' | 'crouch' | 'slide';
  seated: 'none' | 'sit' | 'drive';
  carrying: boolean;
  aiming: boolean;
  downed: boolean;
  holding: 'none' | 'fix' | 'consume';
  golf: boolean;
}

export interface Motion {
  base: ClipName;
  upper: ClipName | null;
  rate: number;
}

export interface EnemyMotion {
  base: ClipName;
  once: boolean;
  rate: number;
  // Seconds the whole clip is fitted into.
  duration?: number;
  // Where in the clip to stand, 0..1, instead of playing it by time.
  phase?: number;
}

const gait = (speed: number): ClipName => (speed < JOG_SPEED ? 'walk' : speed < SPRINT_SPEED ? 'jog' : 'sprint');

const rateFor = (clip: MovingClip, speed: number) => Math.min(MAX_RATE, Math.max(MIN_RATE, speed / (STRIDE_SPEEDS[clip] * HUMAN_SCALE)));

function baseClip(input: MotionInput): ClipName {
  const moving = input.speed >= STILL_SPEED;
  if (input.downed) return 'lie';
  if (input.seated !== 'none') return input.seated;
  if (input.golf) return 'golfSwing';
  if (input.stance === 'slide') return 'slide';
  if (!input.grounded) return 'jumpLoop';
  if (input.stance === 'crouch') return moving ? 'crouchWalk' : 'crouchIdle';
  if (input.carrying) return !moving ? 'carryIdle' : input.speed > CARRY_WALK_SPEED ? gait(input.speed) : 'carry';
  if (input.holding === 'fix') return 'kneelFix';
  return moving ? gait(input.speed) : 'idle';
}

// `jumpLoop` is asked for as soon as the feet leave the ground; the animator waits out short hops.
export function motionFor(input: MotionInput): Motion {
  const base = baseClip(input);
  const free = !input.downed && input.seated === 'none' && !input.golf;
  const crouched = base === 'crouchIdle' || base === 'crouchWalk';
  const carryArms = input.carrying && (crouched || (input.speed > CARRY_WALK_SPEED && base === gait(input.speed)));
  const upper = !free ? null : input.aiming ? 'aim' : input.holding === 'consume' ? 'consume' : carryArms ? 'carryIdle' : null;
  // The golf swing is held at its first frame until the stroke.
  const rate = base === 'golfSwing' ? 0 : base in STRIDE_SPEEDS ? rateFor(base as MovingClip, input.speed) : 1;
  return { base, upper, rate };
}

const loop = (base: ClipName, rate = 1): EnemyMotion => ({ base, once: false, rate });
const once = (base: ClipName, duration?: number): EnemyMotion => ({ base, once: true, rate: 1, ...(duration === undefined ? {} : { duration }) });

// `t` is the seconds since the state began.
export function enemyMotion(state: EnemyState, t: number): EnemyMotion {
  switch (state) {
    case 'idle':
      return loop('idle');
    case 'run':
      return loop('jog', rateFor('jog', ENEMY_RUN_SPEED));
    case 'attack':
      // The server stabs as the state begins and once per cooldown after.
      return { ...loop('melee'), phase: (t / ENEMY_KNIFE_COOLDOWN + MELEE_STRIKE) % 1 };
    case 'slip':
      if (t < KNOCKBACK_SECONDS) return once('knockback', KNOCKBACK_SECONDS);
      if (t < ENEMY_SLIP_SECONDS - GET_UP_SECONDS) return loop('lie');
      return once('getUp', GET_UP_SECONDS);
    case 'down':
      return t < KNOCKBACK_SECONDS ? once('knockback', KNOCKBACK_SECONDS) : loop('lie');
    case 'dead':
      return once('death');
  }
}
