import { type HomeFlightView, type MetroEffect, type MetroView } from '@lodgy/shared';
import type { LoopName, SoundName } from '../audio/soundMap';

// What is heard of the ending, from what is seen: each call is one frame.

export interface Heard {
  once: SoundName[];
  loops: Partial<Record<LoopName, { on: boolean; volume: number; rate: number }>>;
}

const loop = (on: boolean, volume = 1, rate = 1) => ({ on, volume, rate });

export function createFlightSounds(): (view: HomeFlightView) => Heard {
  let beat: number | null = null;
  return (view) => {
    const next = view.part === 'turbulence' ? (view.beat?.index ?? null) : null;
    const once: SoundName[] = beat !== null && next !== beat ? ['beat'] : [];
    beat = next;
    return { once, loops: { jetHum: loop(!view.done, view.part === 'lookback' ? 0.45 : 0.9) } };
  };
}

const PARTS = ['metro1', 'metro2', 'metro3', 'metro4', 'metro5'] as const;

export function createMetroSounds(): (view: MetroView, gone: boolean, effects: readonly MetroEffect[]) => Heard {
  return (view, gone, effects) => {
    const loops: Heard['loops'] = { trainRoll: loop(!gone && view.speed > 0.02, 0.2 + 0.6 * view.speed, 0.6 + 0.4 * view.speed) };
    PARTS.forEach((name, i) => (loops[name] = loop(!gone && view.phase !== 'done' && i < view.instruments, 0.7)));
    return { once: effects.some((e) => e.kind === 'arrive' || e.kind === 'cut') ? ['trainDoors'] : [], loops };
  };
}

const OVERDUE = 0.5;

// After a hidden tab the queued strikes are long past and would all sound at once; a release always passes.
export const inTime = <T extends { strength: number; when: number }>(due: readonly T[], now: number): T[] => due.filter((note) => note.strength === 0 || note.when > now - OVERDUE);
