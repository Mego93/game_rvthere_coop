import { ARRIVALS_PER_SECOND, CLOCK_RESTART, NOTE_MAX, NOTE_MIN, PLAY_DELAY, PLAY_REST, STRIKES_PER_SECOND } from './constants';

// Huu's notes on their way to the friends. `at` is in seconds on the sender's clock; strength 0 is the release.
export type PianoNote = { note: number; strength: number; at: number };

const whole = (v: unknown, lo: number, hi: number): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

export function isPianoNote(value: unknown): value is PianoNote {
  if (typeof value !== 'object' || value === null) return false;
  const { note, strength, at } = value as Record<string, unknown>;
  return whole(note, NOTE_MIN, NOTE_MAX) && whole(strength, 0, 127) && Number.isFinite(at);
}

export function createNoteGate() {
  const open = new Set<number>();
  let sent: number[] = [];
  let arrived: number[] = [];
  let last = -Infinity;
  return {
    accept(value: unknown, receivedAt: number): boolean {
      if (!isPianoNote(value)) return false;
      const { note, strength, at } = value;
      // The release of a strike that passed is never held back, or the note would hang.
      if (strength === 0) return open.delete(note);
      if (at < last - CLOCK_RESTART) {
        sent = [];
        open.clear();
      } else if (at < last) return false;
      sent = sent.filter((t) => t > at - 1 + 1e-9);
      arrived = arrived.filter((t) => t > receivedAt - 1 + 1e-9);
      if (sent.length >= STRIKES_PER_SECOND || arrived.length >= ARRIVALS_PER_SECOND) return false;
      sent.push(at);
      arrived.push(receivedAt);
      last = at;
      open.add(note);
      return true;
    },
  };
}

type Due = { note: number; strength: number; when: number };

export function createPlayback(delay: number = PLAY_DELAY) {
  let queue: Due[] = [];
  let offset = 0;
  let heard = -Infinity;
  return {
    receive({ note, strength, at }: PianoNote, now: number): void {
      // A time far ahead of the stream is a restarted or broken clock.
      if (now - heard > PLAY_REST || at + offset > now + delay + PLAY_REST) offset = now + delay - at;
      heard = now;
      if (at + offset < now) offset = now - at;
      queue.push({ note, strength, when: at + offset });
    },
    due(now: number, ahead = 0): Due[] {
      const out = queue.filter((d) => d.when <= now + ahead).sort((a, b) => a.when - b.when);
      queue = queue.filter((d) => d.when > now + ahead);
      return out;
    },
  };
}
