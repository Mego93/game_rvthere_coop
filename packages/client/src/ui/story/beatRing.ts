export interface BeatTiming {
  period: number;
  // Seconds either side of the beat that a press counts.
  window: number;
}

// How far the ring stands outside its target just after a beat.
const OPEN_SCALE = 0.7;

const nearest = (t: number, period: number) => Math.round(t / period);

export const beatOffset = (t: number, period: number): number => t - nearest(t, period) * period;

const inWindow = (t: number, { period, window }: BeatTiming) => nearest(t, period) >= 1 && Math.abs(beatOffset(t, period)) <= window + 1e-9;

export function createBeatJudge(timing: BeatTiming): { press(t: number): boolean } {
  let spent = 0;
  return {
    press(t) {
      const beat = nearest(t, timing.period);
      if (!inWindow(t, timing) || beat <= spent) return false;
      spent = beat;
      return true;
    },
  };
}

export function ringShape(t: number, timing: BeatTiming): { scale: number; open: boolean } {
  const phase = (((t / timing.period) % 1) + 1) % 1;
  // Exactly on a beat the ring is closed, not starting again.
  const left = phase < 1e-9 && t > 0 ? 0 : 1 - phase;
  return { scale: 1 + left * OPEN_SCALE, open: inWindow(t, timing) };
}

export function createBeatTicker(period: number): (t: number) => boolean {
  let heard = 0;
  return (t) => {
    const passed = Math.floor(t / period);
    if (passed <= heard) return false;
    heard = passed;
    return true;
  };
}

export interface BeatRing {
  // Showing it starts its clock afresh.
  setVisible(visible: boolean): void;
  visible(): boolean;
  // Sets the page time of the first beat, for beats that the game keeps.
  anchor(first: number): void;
  frame(): void;
  // A press from the keyboard or the thumb; true when it was on the beat.
  press(): boolean;
  dispose(): void;
}

export interface BeatRingOptions {
  timing: BeatTiming;
  // Seconds.
  now(): number;
  label: string;
  touch: boolean;
  onHit(): void;
  onBeat(): void;
}

const STYLE = `
#beat-ring { position: fixed; z-index: 11; left: 50%; bottom: calc(var(--v) * 38 + var(--safe-bottom)); transform: translateX(-50%); width: 92px; height: 92px; padding: 0; border-radius: 50%; border: 2px solid var(--glass-line-strong); background: var(--hud-box); color: var(--on-glass); font: 700 18px/1 var(--font-display); text-shadow: var(--glass-text-shadow); pointer-events: auto; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
#beat-ring[hidden] { display: none; }
#beat-ring i { position: absolute; inset: -2px; border: 4px solid var(--hud); border-radius: 50%; pointer-events: none; will-change: transform; }
#beat-ring.open { border-color: var(--glass-good); }
#beat-ring.open i { border-color: var(--glass-good); }
#beat-ring.hit { background: var(--glass-press); }
#beat-ring.miss { border-color: var(--glass-bad); }
#beat-ring.touch { left: auto; right: calc(158px + var(--safe-right)); top: calc(134px + var(--safe-top)); bottom: auto; transform: none; width: 84px; height: 84px; }
`;

export function createBeatRing(doc: Document, opts: BeatRingOptions): BeatRing {
  const style = doc.createElement('style');
  style.textContent = STYLE;
  doc.head.append(style);
  const button = doc.createElement('button');
  button.type = 'button';
  button.id = 'beat-ring';
  button.hidden = true;
  button.classList.toggle('touch', opts.touch);
  button.setAttribute('aria-label', 'Press on the beat');
  const ring = doc.createElement('i');
  const text = doc.createElement('span');
  text.textContent = opts.label;
  button.append(ring, text);
  doc.body.append(button);

  let start = 0;
  let judge = createBeatJudge(opts.timing);
  let tick = createBeatTicker(opts.timing.period);
  let flash = 0;
  const elapsed = () => opts.now() - start;
  const press = () => {
    if (button.hidden) return false;
    const hit = judge.press(elapsed());
    button.classList.toggle('hit', hit);
    button.classList.toggle('miss', !hit);
    flash = opts.now() + 0.18;
    if (hit) opts.onHit();
    return hit;
  };
  button.addEventListener('touchstart', (event) => {
    event.preventDefault();
    event.stopPropagation();
    press();
  }, { passive: false });
  button.addEventListener('touchend', (event) => event.preventDefault(), { passive: false });
  // A touch's own click is swallowed above; this is for the mouse.
  button.addEventListener('mousedown', (event) => {
    event.preventDefault();
    press();
  });

  return {
    setVisible(visible) {
      if (visible === !button.hidden) return;
      button.hidden = !visible;
      if (!visible) return;
      start = opts.now();
      judge = createBeatJudge(opts.timing);
      tick = createBeatTicker(opts.timing.period);
    },
    visible: () => !button.hidden,
    anchor(first) {
      // The ring's first beat is one period after its start.
      const next = first - opts.timing.period;
      if (next === start) return;
      start = next;
      judge = createBeatJudge(opts.timing);
      tick = createBeatTicker(opts.timing.period);
    },
    frame() {
      if (button.hidden) return;
      const t = elapsed();
      const shape = ringShape(t, opts.timing);
      ring.style.transform = `scale(${shape.scale.toFixed(3)})`;
      button.classList.toggle('open', shape.open);
      if (flash && opts.now() > flash) {
        flash = 0;
        button.classList.remove('hit', 'miss');
      }
      if (tick(t)) opts.onBeat();
    },
    press,
    dispose() {
      button.remove();
      style.remove();
    },
  };
}
