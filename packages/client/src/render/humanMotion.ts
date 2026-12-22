import { ENEMY_KNIFE_COOLDOWN, ENEMY_RUN_SPEED, ENEMY_SLIP_SECONDS, PLAYER_HEIGHT, type EnemyState } from '@lodgy/shared';

export type ClipName =
  | 'idle' | 'walk' | 'jog' | 'sprint' | 'jumpStart' | 'jumpLoop' | 'jumpLand' | 'crouchIdle' | 'crouchWalk' | 'slide'
  | 'sit' | 'drive' | 'carry' | 'carryIdle' | 'aim' | 'shoot' | 'melee' | 'knockback' | 'lie' | 'getUp' | 'death'
  | 'kneelFix' | 'consume' | 'dance' | 'golfSwing';

type MovingClip = 'walk' | 'jog' | 'sprint' | 'crouchWalk' | 'carry';

// Placeholders in m/s at the file's 1.8 m, until task 1 measures the clips.
export const STRIDE_SPEEDS: Record<MovingClip, number> = { walk: 1.4, jog: 3.5, sprint: 6, crouchWalk: 1.2, carry: 1.4 };
// Placeholder: the fraction of the melee clip at which the knife lands, until task 1 measures it.
export const MELEE_STRIKE = 0.45;
// The file is 1.8 m tall and drawn at PLAYER_HEIGHT.
export const HUMAN_SCALE = PLAYER_HEIGHT / 1.8;

const MIN_RATE = 0.6;
const MAX_RATE = 1.8;
const STILL_SPEED = 0.3;
const JOG_SPEED = 2.6;
const SPRINT_SPEED = 5.5;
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

const rateFor = (clip: MovingClip, speed: number) => Math.min(MAX_RATE, Math.max(MIN_RATE, speed / (STRIDE_SPEEDS[clip] * HUMAN_SCALE)));

function baseClip(input: MotionInput): ClipName {
  const moving = input.speed >= STILL_SPEED;
  if (input.downed) return 'lie';
  if (input.seated !== 'none') return input.seated;
  if (input.golf) return 'golfSwing';
  if (input.stance === 'slide') return 'slide';
  if (!input.grounded) return 'jumpLoop';
  if (input.stance === 'crouch') return moving ? 'crouchWalk' : 'crouchIdle';
  if (input.carrying) return moving ? 'carry' : 'carryIdle';
  if (input.holding === 'fix') return 'kneelFix';
  if (!moving) return 'idle';
  return input.speed < JOG_SPEED ? 'walk' : input.speed < SPRINT_SPEED ? 'jog' : 'sprint';
}

// `jumpLoop` is asked for as soon as the feet leave the ground; the animator waits out short hops.
export function motionFor(input: MotionInput): Motion {
  const base = baseClip(input);
  const free = !input.downed && input.seated === 'none' && !input.golf;
  const upper = !free ? null : input.aiming ? 'aim' : input.holding === 'consume' ? 'consume' : null;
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
      return loop('sprint', rateFor('sprint', ENEMY_RUN_SPEED));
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
