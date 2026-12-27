import { onBelt, onWalkway, type RunEffect, type TrolleyView } from '@lodgy/shared';
import type { SoundName } from '../audio/soundMap';

// How near a belt or a walkway its motor is heard, metres.
const HUM_REACH = 12;
const RUMBLE_FROM = 75;
const RUMBLE_EVERY = 6;

const ONCE: Record<RunEffect['kind'], readonly SoundName[]> = {
  call: ['chime'], bump: ['impact'], hardStop: ['impact'], tip: ['crack', 'aie'], upright: ['use'], inside: ['door'], paper: ['door'], staffPush: ['whoosh'],
  bottle: ['pickup'], drink: ['use'], urgent: ['rumble', 'alarm'], opened: ['use'], return: ['whoosh'], done: ['fanfare'],
};

export interface LoopState {
  on: boolean;
  rate: number;
  volume: number;
}

export interface TrolleySounds {
  effects(effects: readonly RunEffect[]): SoundName[];
  // `now` in seconds.
  frame(view: TrolleyView, now: number): { once: SoundName[]; loops: { trolleyRoll: LoopState; beltHum: LoopState } };
}

export function createTrolleySounds(): TrolleySounds {
  let rumbled = -Infinity;
  return {
    effects: (effects) =>
      effects.flatMap((effect): readonly SoundName[] => {
        if (effect.kind === 'opened' && effect.obstacle.startsWith('shutter')) return ['roller'];
        if (effect.kind === 'done' && !effect.onTime) return ['clap'];
        return ONCE[effect.kind];
      }),
    frame({ run }, now) {
      const speed = Math.abs(run.speed);
      const near = [-HUM_REACH, 0, HUM_REACH].some((away) => onBelt(run.x + away) || onWalkway(run.x + away));
      const once: SoundName[] = [];
      if (run.nausea >= RUMBLE_FROM && !run.inside && !run.done && now - rumbled >= RUMBLE_EVERY) {
        rumbled = now;
        once.push('rumble');
      }
      return {
        once,
        loops: {
          trolleyRoll: { on: speed > 0.2 && !run.done, rate: 0.7 + speed * 0.18, volume: 0.25 },
          beltHum: { on: near && !run.done, rate: 1, volume: 0.18 },
        },
      };
    },
  };
}
