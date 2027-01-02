import { PIANO_BATCH, createPlayback, type InputFields, type PianoNote, type WalkView } from '@lodgy/shared';

// Huu's piano between his street and the friends': his notes out, and theirs in.

export function createPost(send: (notes: PianoNote[]) => void): { add(notes: readonly PianoNote[]): void; flush(): void } {
  let waiting: PianoNote[] = [];
  return {
    add: (notes) => void waiting.push(...notes),
    flush() {
      for (; waiting.length > 0; waiting = waiting.slice(PIANO_BATCH)) send(waiting.slice(0, PIANO_BATCH));
    },
  };
}

// Strikes this much overdue were missed, as on a hidden page.
const MISSED = 0.5;
const AHEAD = 0.05;

export function createEars(strike: (note: number, strength: number, when: number) => void): { receive(notes: readonly PianoNote[], now: number): void; play(now: number, soundNow: number): void } {
  const playback = createPlayback();
  return {
    receive(notes, now) {
      for (const note of notes) playback.receive(note, now);
    },
    play(now, soundNow) {
      for (const { note, strength, when } of playback.due(now, AHEAD)) {
        if (strength === 0 || when > now - MISSED) strike(note, strength, soundNow + Math.max(0, when - now));
      }
    },
  };
}

// Any move gets him up, so beside the keys of a phone the stick is not read.
export function seatedFields(fields: InputFields, view: Pick<WalkView, 'seated'>, rise: boolean, touch: boolean): InputFields {
  if (!view.seated) return fields;
  return { ...fields, moveX: rise ? 1 : touch ? 0 : fields.moveX, use: false };
}
