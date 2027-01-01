// A longer gap than this is a pause or a fresh start: nothing is slid across it.
const GAP_SECONDS = 0.5;

export interface ViewBuffer<V> {
  push(view: V, now: number): void;
  // The place as it was `delay` before `now`, or null before anything arrived.
  sample(now: number): V | null;
}

export function createViewBuffer<V>(blend: (a: V, b: V, t: number) => V, delay: number): ViewBuffer<V> {
  let held: { at: number; view: V }[] = [];
  return {
    push(view, now) {
      if (held.length > 0 && now - held.at(-1)!.at > GAP_SECONDS) held = [];
      held.push({ at: now, view });
      if (held.length > 12) held.shift();
    },
    sample(now) {
      const at = now - delay;
      const after = held.findIndex((entry) => entry.at >= at);
      if (after < 0) return held.at(-1)?.view ?? null;
      if (after === 0) return held[0]!.view;
      const [a, b] = [held[after - 1]!, held[after]!];
      return blend(a.view, b.view, (at - a.at) / (b.at - a.at));
    },
  };
}
