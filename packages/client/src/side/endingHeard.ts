import { WALK_SPEED, type HomeFlightView, type MetroEffect, type MetroView, type WalkView } from '@lodgy/shared';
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

export function createStreetSounds(): (view: WalkView) => Heard {
  let buzzed = false;
  return (view) => {
    const { phase } = view;
    const speed = Math.abs(view.speed);
    const once: SoundName[] = phase === 'buzz' && !buzzed ? ['phoneBuzz'] : [];
    if (phase === 'buzz') buzzed = true;
    const quiet = phase === 'dark' || phase === 'words' || phase === 'done';
    return { once, loops: { suitcaseWheels: loop(phase === 'street' && speed > 0.1, 0.9, Math.max(0.6, speed / WALK_SPEED)), streetPiano: loop(!quiet, 0.5) } };
  };
}
