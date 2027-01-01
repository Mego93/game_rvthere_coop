import { DEFAULT_STRENGTH } from './constants';
import type { PianoNote } from './notes';

// Keys by their place on the keyboard (event.code), so AZERTY and QWERTY play alike.
export const WHITE_CODES = Object.freeze(['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'] as const);
export const BLACK_CODES = Object.freeze(['KeyW', 'KeyE', 'KeyT', 'KeyY', 'KeyU', 'KeyO', 'KeyP'] as const);
export const OCTAVE_BASES = Object.freeze([48, 60, 72] as const);

const SEMITONES: ReadonlyMap<string, number> = new Map([
  ...[0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17].map((s, i) => [WHITE_CODES[i]!, s] as [string, number]),
  ...[1, 3, 6, 8, 10, 13, 15].map((s, i) => [BLACK_CODES[i]!, s] as [string, number]),
]);

export function createHands() {
  let octaveAt = 1;
  let pedalled = false;
  // Which note each key or finger holds down.
  const down = new Map<string, number>();
  const kept = new Set<number>();

  const held = (): number[] => [...new Set(down.values())];
  const sounding = (): number[] => [...new Set([...down.values(), ...kept])];
  const released = (note: number, at: number): PianoNote => ({ note, strength: 0, at });

  function start(source: string, note: number, at: number, strength: number): PianoNote[] {
    const out: PianoNote[] = kept.delete(note) ? [released(note, at)] : [];
    down.set(source, note);
    out.push({ note, strength: Math.min(127, Math.max(1, Math.round(strength) || DEFAULT_STRENGTH)), at });
    return out;
  }

  function stop(source: string, at: number): PianoNote[] {
    const note = down.get(source);
    if (note === undefined) return [];
    down.delete(source);
    if (held().includes(note)) return [];
    if (!pedalled) return [released(note, at)];
    kept.add(note);
    return [];
  }

  function pedal(on: boolean, at: number): PianoNote[] {
    pedalled = on;
    if (on) return [];
    const out = [...kept].map((note) => released(note, at));
    kept.clear();
    return out;
  }

  function octave(step: number, _at: number): PianoNote[] {
    octaveAt = Math.min(OCTAVE_BASES.length - 1, Math.max(0, octaveAt + Math.sign(step)));
    return [];
  }

  return {
    get base(): number {
      return OCTAVE_BASES[octaveAt]!;
    },
    get pedalDown(): boolean {
      return pedalled;
    },
    held,
    sounding,
    pedal,
    octave,
    press(code: string, at: number, strength: number = DEFAULT_STRENGTH): PianoNote[] {
      if (code === 'Space') return pedal(true, at);
      if (code === 'KeyZ' || code === 'KeyX') return octave(code === 'KeyZ' ? -1 : 1, at);
      const semitone = SEMITONES.get(code);
      if (semitone === undefined || down.has(code)) return [];
      return start(code, OCTAVE_BASES[octaveAt]! + semitone, at, strength);
    },
    release(code: string, at: number): PianoNote[] {
      return code === 'Space' ? pedal(false, at) : stop(code, at);
    },
    touch(note: number, isDown: boolean, id: number, at: number, strength: number = DEFAULT_STRENGTH): PianoNote[] {
      const source = `touch:${id}`;
      if (!isDown) return stop(source, at);
      if (down.get(source) === note) return [];
      return [...stop(source, at), ...start(source, note, at, strength)];
    },
    all(at: number): PianoNote[] {
      const out = sounding().map((note) => released(note, at));
      down.clear();
      kept.clear();
      pedalled = false;
      return out;
    },
  };
}
