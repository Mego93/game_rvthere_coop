import type { SoundName } from '../audio/soundMap';

const APART = 0.15;

// At most one of each kind in APART seconds.
export function createSoundGate(): (names: readonly SoundName[], now: number) => SoundName[] {
  const last = new Map<SoundName, number>();
  return (names, now) =>
    names.filter((name) => {
      if (now - (last.get(name) ?? -Infinity) < APART) return false;
      last.set(name, now);
      return true;
    });
}
