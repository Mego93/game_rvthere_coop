import { BLACK_CODES, createGuide, createHands, WHITE_CODES, type PianoNote } from '@lodgy/shared';

// The piano under the player's hands: a small keyboard with its letters on a desktop, large keys for several fingers on a phone.

export interface PianoPanel {
  show(visible: boolean): void;
  // The lamp: takes no more input; what sounds rings on for a while.
  close(): void;
  dispose(): void;
}

export interface PianoPanelOptions {
  touch: boolean;
  onNotes(notes: PianoNote[]): void;
  onRise(): void;
  now(): number; // seconds, the sender's clock
}

// Seconds the last notes are left to ring: until just before he rises.
const RING = 2.7;

const AZERTY: Readonly<Record<string, string>> = {
  KeyA: 'Q', KeyS: 'S', KeyD: 'D', KeyF: 'F', KeyG: 'G', KeyH: 'H', KeyJ: 'J', KeyK: 'K', KeyL: 'L', Semicolon: 'M', Quote: 'ù',
  KeyW: 'Z', KeyE: 'E', KeyT: 'T', KeyY: 'Y', KeyU: 'U', KeyO: 'O', KeyP: 'P',
  KeyZ: 'W', KeyX: 'X',
};

export function keyLetters(map: { get(code: string): string | undefined } | null): Record<string, string> {
  return Object.fromEntries(
    Object.entries(AZERTY).map(([code, fallback]) => {
      const own = map?.get(code);
      return [code, own ? (/^[a-z]$/.test(own) ? own.toUpperCase() : own) : fallback];
    }),
  );
}

const OWN = new Set<string>([...WHITE_CODES, ...BLACK_CODES, 'KeyZ', 'KeyX', 'Space']);

// What the piano takes of a key: nothing while typing, and no shortcut of the browser's.
export function pianoKey(event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>): 'rise' | 'note' | null {
  const tag = (event.target as { tagName?: string } | null)?.tagName?.toUpperCase() ?? '';
  if (event.ctrlKey || event.metaKey || event.altKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return null;
  if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') return 'rise';
  return OWN.has(event.code) ? 'note' : null;
}

const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];
// A black key sits on the line after these white keys.
const BLACK_AFTER = [0, 1, 3, 4, 5, 7, 8];
const BLACK_SEMITONES = [1, 3, 6, 8, 10, 13, 15];
const BLACK_WIDTH = 0.62;
const BLACK_HEIGHT = 0.6;
const TAP_SECONDS = 0.3;

export function keyUnder(x: number, y: number, width: number, height: number, whites = 8): number | null {
  if (!(x >= 0 && x < width && y >= 0 && y < height)) return null;
  const white = width / whites;
  if (y < height * BLACK_HEIGHT) {
    const black = BLACK_AFTER.findIndex((after) => after < whites - 1 && Math.abs(x - (after + 1) * white) <= (white * BLACK_WIDTH) / 2);
    if (black >= 0) return BLACK_SEMITONES[black]!;
  }
  return WHITE_SEMITONES[Math.floor(x / white)] ?? null;
}

const CSS = `
.walk-piano{position:fixed;inset:0;z-index:10;pointer-events:none;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;font-family:"Inter Variable",system-ui,sans-serif;color:#f4ead6;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.walk-piano[hidden]{display:none}
.walk-case{pointer-events:auto;touch-action:none;background:linear-gradient(#3b2417,#24150d);border-radius:16px 16px 0 0;box-shadow:0 -6px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,226,180,.18);padding:8px 10px max(10px,env(safe-area-inset-bottom));box-sizing:border-box}
.walk-keys{position:relative;touch-action:none;width:min(720px,84vw);height:min(190px,28vh);border-top:4px solid #7a1f1f}
.walk-key{position:absolute;top:0;box-sizing:border-box;display:flex;align-items:flex-end;justify-content:center;padding-bottom:8px;font:600 14px/1 "Rubik Variable",system-ui,sans-serif;border-radius:0 0 7px 7px}
.walk-key.white{height:100%;background:linear-gradient(#fbf5e6,#efe4cb);color:#6b5440;border:1px solid #b9a78a;border-top:0;box-shadow:inset 0 -5px 0 #d9caa9}
.walk-key.black{height:60%;z-index:1;background:linear-gradient(#33251d,#15100c);color:#cbb99b;border:1px solid #000;border-top:0;box-shadow:inset 0 -5px 0 #3f2f24}
.walk-key.walk-next.white{background:linear-gradient(#fbf5e6,#ffd88a);box-shadow:inset 0 -5px 0 #e0a847,0 0 14px 2px rgba(255,196,92,.8)}
.walk-key.walk-next.black{background:linear-gradient(#33251d,#8a6222);box-shadow:0 0 14px 2px rgba(255,196,92,.8)}
.walk-key.walk-down.white{background:#e5b56a;box-shadow:inset 0 -2px 0 #a9782f}
.walk-key.walk-down.black{background:#a9782f;box-shadow:none}
.walk-row{display:flex;gap:8px;justify-content:center;align-items:center;margin-bottom:8px;flex-wrap:wrap}
.walk-chip{font:500 12px/1 "Inter Variable",system-ui,sans-serif;color:#dcc9a8;padding:6px 10px;border-radius:999px;background:rgba(255,235,200,.08);border:1px solid rgba(255,235,200,.14);white-space:nowrap}
.walk-button{font:600 13px/1.1 "Rubik Variable",system-ui,sans-serif;color:#f4ead6;padding:6px 12px;border-radius:999px;background:rgba(255,235,200,.14);border:1px solid rgba(255,235,200,.3);cursor:pointer;touch-action:none}
.walk-button.walk-on,.walk-chip.walk-on{background:#e5b56a;color:#2a1a0f}
.walk-piano.touch .walk-case{display:flex;gap:4px;align-items:stretch;width:100%;padding-left:max(4px,env(safe-area-inset-left));padding-right:max(4px,env(safe-area-inset-right))}
.walk-piano.touch .walk-keys{flex:1;width:auto;height:42vh;min-height:150px}
.walk-piano.touch .walk-side{display:flex;flex-direction:column;gap:4px;width:56px}
.walk-piano.touch .walk-side .walk-button{flex:1;border-radius:12px;padding:2px}
`;

export function createPianoPanel(parent: HTMLElement, options: PianoPanelOptions): PianoPanel {
  const hands = createHands();
  const guide = createGuide();
  const { touch } = options;
  const whites = touch ? 8 : 11;
  const element = (tag: string, className: string, into: HTMLElement, text = '') => {
    const made = document.createElement(tag);
    made.className = className;
    if (text) made.textContent = text;
    into.append(made);
    return made;
  };
  const root = element('div', `walk-piano${touch ? ' touch' : ''}`, parent);
  root.hidden = true;
  element('style', '', root, CSS);

  const off: (() => void)[] = [];
  const on = (target: EventTarget, type: string, handler: (event: any) => void, capture = false) => {
    target.addEventListener(type, handler, capture);
    off.push(() => target.removeEventListener(type, handler, capture));
  };

  const case_ = element('div', 'walk-case', root);
  const row = touch ? null : element('div', 'walk-row', case_);
  const left = touch ? element('div', 'walk-side', case_) : row!;
  const keys = element('div', 'walk-keys', case_);
  const right = touch ? element('div', 'walk-side', case_) : row!;

  const button = (into: HTMLElement, text: string, label: string, press: () => void, release?: () => void) => {
    const made = element('button', 'walk-button', into, text);
    made.setAttribute('type', 'button');
    made.setAttribute('aria-label', label);
    // Never focused, so that Space stays the pedal.
    made.setAttribute('tabindex', '-1');
    on(made, 'pointerdown', (event) => {
      event.preventDefault();
      if (release) made.setPointerCapture?.(event.pointerId);
      press();
      paint();
    });
    if (release) {
      const end = () => {
        release();
        paint();
      };
      on(made, 'pointerup', end);
      on(made, 'pointercancel', end);
    }
    return made;
  };

  const send = (notes: PianoNote[]) => {
    if (!notes.length) return;
    for (const n of notes) if (n.strength > 0) guide.hear(n.note);
    options.onNotes(notes);
  };

  let pedalChip: HTMLElement;
  let latched = false;
  let pedalSince: number | null = null;
  const pedalDown = () => {
    if (latched) {
      latched = false;
      send(hands.pedal(false, options.now()));
      return;
    }
    pedalSince = options.now();
    send(hands.pedal(true, pedalSince));
  };
  const pedalUp = () => {
    if (pedalSince === null) return;
    // A tap holds the pedal down until the next one.
    if (options.now() - pedalSince < TAP_SECONDS) latched = true;
    else send(hands.pedal(false, options.now()));
    pedalSince = null;
  };
  const octaveDown = () => send(hands.octave(-1, options.now()));
  const octaveUp = () => send(hands.octave(1, options.now()));
  let melody: HTMLElement;
  let listening = true;
  const toggleMelody = () => {
    guide.toggle();
    listening = !listening;
  };
  if (touch) {
    button(left, '8va +', 'Octave up', octaveUp);
    button(left, '8va −', 'Octave down', octaveDown);
    pedalChip = button(left, 'Pedal', 'Pedal', pedalDown, pedalUp);
    button(right, 'Get up', 'Get up from the piano', () => options.onRise());
    melody = button(right, 'Tune', 'Show the melody', toggleMelody);
  } else {
    element('span', 'walk-chip', row!, 'octave');
    pedalChip = element('span', 'walk-chip', row!, 'Space · pedal');
    element('span', 'walk-chip', row!, '← → · get up');
    melody = button(row!, 'Melody', 'Show the melody', toggleMelody);
  }
  const octaveChip = touch ? null : (row!.firstChild as HTMLElement);

  let letters = keyLetters(null);
  const keyElements: { semitone: number; code: string; element: HTMLElement }[] = [];
  const addKey = (semitone: number, code: string, kind: 'white' | 'black', at: number) => {
    const made = element('div', `walk-key ${kind}`, keys);
    const width = kind === 'white' ? 100 / whites : (100 / whites) * BLACK_WIDTH;
    made.style.left = `${kind === 'white' ? at * width : ((at + 1) * 100) / whites - width / 2}%`;
    made.style.width = `${width}%`;
    made.setAttribute('role', 'button');
    made.setAttribute('aria-label', `Piano key ${semitone + 1}`);
    keyElements.push({ semitone, code, element: made });
  };
  for (let i = 0; i < whites; i++) addKey(WHITE_SEMITONES[i]!, WHITE_CODES[i]!, 'white', i);
  for (let i = 0; i < BLACK_AFTER.length && BLACK_AFTER[i]! < whites - 1; i++) addKey(BLACK_SEMITONES[i]!, BLACK_CODES[i]!, 'black', BLACK_AFTER[i]!);

  function paint(): void {
    const held = hands.held();
    const base = hands.base;
    const next = listening ? guide.next : null;
    // The tune's next key, or the same note of the scale where it is out of reach.
    let glow: number | null = null;
    if (next !== null) glow = keyElements.some((k) => base + k.semitone === next) ? next - base : (((next - base) % 12) + 12) % 12;
    for (const key of keyElements) {
      key.element.classList.toggle('walk-down', held.includes(base + key.semitone));
      key.element.classList.toggle('walk-next', key.semitone === glow);
    }
    pedalChip.classList.toggle('walk-on', hands.pedalDown);
    melody.classList.toggle('walk-on', listening);
  }
  function letter(): void {
    if (touch) return;
    for (const key of keyElements) key.element.textContent = letters[key.code]!;
    octaveChip!.textContent = `${letters.KeyZ} / ${letters.KeyX} · octave`;
  }
  letter();
  const layout = (globalThis.navigator as { keyboard?: { getLayoutMap?(): Promise<{ get(code: string): string | undefined }> } } | undefined)?.keyboard;
  layout?.getLayoutMap?.().then(
    (map) => {
      letters = keyLetters(map);
      letter();
    },
    () => {},
  );

  // Fingers, and the mouse, on the keys.
  // The key each finger is on: an octave button changes what the next key gives, not the one held.
  const fingers = new Map<number, number | null>();
  const finger = (event: PointerEvent) => {
    const box = keys.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const semitone = keyUnder(x, y, box.width, box.height, whites);
    if (semitone === fingers.get(event.pointerId)) return;
    fingers.set(event.pointerId, semitone);
    if (semitone === null) send(hands.touch(0, false, event.pointerId, options.now()));
    else {
      // Nearer the front of a key is louder.
      const depth = y / (box.height * (BLACK_SEMITONES.includes(semitone) ? BLACK_HEIGHT : 1));
      send(hands.touch(hands.base + semitone, true, event.pointerId, options.now(), Math.round(70 + 35 * Math.min(1, depth))));
    }
    paint();
  };
  on(keys, 'pointerdown', (event: PointerEvent) => {
    event.preventDefault();
    keys.setPointerCapture?.(event.pointerId);
    fingers.set(event.pointerId, null);
    finger(event);
  });
  on(keys, 'pointermove', (event: PointerEvent) => {
    if (fingers.has(event.pointerId)) finger(event);
  });
  const lift = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    send(hands.touch(0, false, event.pointerId, options.now()));
    paint();
  };
  on(keys, 'pointerup', lift);
  on(keys, 'pointercancel', lift);
  on(keys, 'lostpointercapture', lift);
  on(root, 'contextmenu', (event: Event) => event.preventDefault());

  const letGo = () => {
    fingers.clear();
    latched = false;
    pedalSince = null;
    taken.clear();
    send(hands.all(options.now()));
    paint();
  };

  // The keys whose press the piano took: their release is the piano's too.
  const taken = new Set<string>();
  let opened = 0;
  const keydown = (event: KeyboardEvent) => {
    const kind = pianoKey(event);
    if (!kind) return;
    const rise = kind === 'rise';
    // The press that opened the piano is not a note.
    if (!rise && event.timeStamp <= opened) return;
    event.preventDefault();
    if (!rise) event.stopPropagation();
    if (event.repeat) return;
    if (rise) return options.onRise();
    taken.add(event.code);
    send(hands.press(event.code, options.now()));
    paint();
  };
  const keyup = (event: KeyboardEvent) => {
    if (!taken.delete(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    send(hands.release(event.code, options.now()));
    paint();
  };

  let listeners: (() => void) | null = null;
  const listen = () => {
    opened = performance.now();
    window.addEventListener('keydown', keydown, true);
    window.addEventListener('keyup', keyup, true);
    window.addEventListener('blur', letGo);
    document.addEventListener('visibilitychange', letGo);
    listeners = () => {
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup, true);
      window.removeEventListener('blur', letGo);
      document.removeEventListener('visibilitychange', letGo);
    };
  };
  const hide = () => {
    if (!listeners) return;
    listeners();
    listeners = null;
    root.hidden = true;
  };

  let closed = false;
  let ringing: ReturnType<typeof setTimeout> | undefined;
  paint();
  return {
    show(visible) {
      if (!visible) {
        if (listeners) letGo();
        return hide();
      }
      if (closed || listeners) return;
      root.hidden = false;
      listen();
      paint();
    },
    close() {
      if (closed) return;
      closed = true;
      if (listeners) ringing = setTimeout(letGo, RING * 1000);
      hide();
    },
    dispose() {
      closed = true;
      clearTimeout(ringing);
      if (hands.sounding().length > 0) letGo();
      hide();
      off.forEach((remove) => remove());
      off.length = 0;
      root.remove();
    },
  };
}
