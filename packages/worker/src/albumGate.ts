export const ALBUM_TRIES = 5;
export const ALBUM_WAIT = 600; // s

// The part of a Durable Object's storage the gate uses.
export interface GateStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: Tries): Promise<void>;
  deleteAll(): Promise<void>;
  setAlarm(time: number): Promise<void>;
}

interface Tries {
  wrong: number;
  last: number; // ms
}

const KEY = 'tries';

const isTries = (value: unknown): value is Tries =>
  typeof value === 'object' && value !== null && typeof (value as Tries).wrong === 'number' && typeof (value as Tries).last === 'number';

export function createAlbumGate(storage: GateStorage, now: () => number) {
  let tries: Tries | null = null;
  let loading: Promise<void> | null = null;

  // Read once: every caller then changes the same count with no await in between.
  const load = () =>
    (loading ??= storage.get(KEY).then(
      (value) => {
        tries = isTries(value) ? value : null;
      },
      (error: unknown) => {
        loading = null;
        throw error;
      },
    ));

  const ends = (stored: Tries) => stored.last + ALBUM_WAIT * 1000;

  return {
    async attempt(right: boolean): Promise<number> {
      await load();
      const time = now();
      if (tries && time >= ends(tries)) tries = null;
      if (tries && tries.wrong >= ALBUM_TRIES) return Math.max(1, Math.ceil((ends(tries) - time) / 1000));
      if (right) {
        if (tries) {
          tries = null;
          await storage.deleteAll();
        }
        return 0;
      }
      tries = { wrong: (tries?.wrong ?? 0) + 1, last: time };
      await Promise.all([storage.put(KEY, tries), storage.setAlarm(ends(tries))]);
      return 0;
    },

    async alarm(): Promise<void> {
      await load();
      if (tries && now() < ends(tries)) return storage.setAlarm(ends(tries));
      tries = null;
      await storage.deleteAll();
    },
  };
}
