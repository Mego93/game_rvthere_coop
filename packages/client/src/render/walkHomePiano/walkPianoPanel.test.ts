import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPianoPanel, keyLetters, keyUnder, pianoKey } from './walkPianoPanel';
import type { PianoNote } from '@lodgy/shared';

class Target {
  listeners = new Map<string, Set<(e: any) => void>>();
  addEventListener(type: string, f: (e: any) => void) {
    (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(f);
  }
  removeEventListener(type: string, f: (e: any) => void) {
    this.listeners.get(type)?.delete(f);
  }
  fire(type: string, over: object = {}) {
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn(), timeStamp: performance.now() + 1000, ...over };
    for (const f of [...(this.listeners.get(type) ?? [])]) f(event);
    return event;
  }
  count() {
    return [...this.listeners.values()].reduce((n, s) => n + s.size, 0);
  }
}
class Element extends Target {
  children: Element[] = [];
  parent: Element | null = null;
  className = '';
  textContent = '';
  hidden = false;
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  classes = new Set<string>();
  classList = { toggle: (name: string, on: boolean) => (on ? this.classes.add(name) : this.classes.delete(name)) };
  get firstChild(): Element | null {
    return this.children[0] ?? null;
  }
  append(child: Element) {
    child.parent = this;
    this.children.push(child);
  }
  remove() {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1);
  }
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 800, height: 200 };
  }
  all(): Element[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}

let win: Target;
let doc: Target;
let clock = 0;
beforeEach(() => {
  win = new Target();
  doc = Object.assign(new Target(), { createElement: () => new Element() });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', {});
  clock = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function make(touch = false) {
  const parent = new Element();
  const notes: PianoNote[] = [];
  const rise = vi.fn();
  const panel = createPianoPanel(parent as unknown as HTMLElement, { touch, onNotes: (n) => notes.push(...n), onRise: rise, now: () => clock });
  const find = (name: string) => parent.all().filter((e) => e.className.split(' ').includes(name));
  const button = (label: string) => parent.all().find((e) => e.attributes['aria-label'] === label)!;
  const played = () => notes.map((n) => [n.note, n.strength > 0]);
  return { parent, panel, notes, rise, find, button, played, keys: () => find('walk-keys')[0]! };
}

describe('keyLetters', () => {
  it('is AZERTY unless the browser tells the layout', () => {
    expect(keyLetters(null)).toMatchObject({ KeyA: 'Q', KeyW: 'Z', Semicolon: 'M', Quote: 'ù', KeyZ: 'W', KeyX: 'X' });
    expect(keyLetters(new Map([['KeyA', 'a'], ['Semicolon', ';']]))).toMatchObject({ KeyA: 'A', Semicolon: ';', KeyW: 'Z' });
  });
});

describe('keyUnder', () => {
  it('finds the white and black keys of one octave, do to do', () => {
    expect(keyUnder(50, 180, 800, 200)).toBe(0);
    expect(keyUnder(750, 180, 800, 200)).toBe(12);
    expect(keyUnder(100, 20, 800, 200)).toBe(1);
    expect(keyUnder(100, 180, 800, 200)).toBe(2);
    expect(keyUnder(300, 20, 800, 200)).toBe(5);
    expect(keyUnder(650, 20, 800, 200)).toBe(11);
    expect(keyUnder(-1, 20, 800, 200)).toBeNull();
    expect(keyUnder(20, 201, 800, 200)).toBeNull();
  });
});

describe('the keyboard', () => {
  it('plays by place on the keyboard, once, and lets the other handlers alone', () => {
    const p = make();
    p.panel.show(true);
    const down = win.fire('keydown', { code: 'KeyA' });
    win.fire('keydown', { code: 'KeyA', repeat: true });
    expect(down.preventDefault).toHaveBeenCalled();
    expect(down.stopPropagation).toHaveBeenCalled();
    win.fire('keyup', { code: 'KeyA' });
    expect(p.played()).toEqual([[60, true], [60, false]]);
    expect(win.fire('keydown', { code: 'KeyM', ctrlKey: true }).preventDefault).not.toHaveBeenCalled();
    expect(win.fire('keydown', { code: 'KeyA', metaKey: true }).preventDefault).not.toHaveBeenCalled();
    expect(win.fire('keydown', { code: 'Tab' }).preventDefault).not.toHaveBeenCalled();
  });

  it('does not sound the press that opened it, and gets up on the arrows', () => {
    const p = make();
    p.panel.show(true);
    win.fire('keydown', { code: 'KeyE', timeStamp: 0 });
    expect(p.notes).toHaveLength(0);
    win.fire('keydown', { code: 'ArrowLeft' });
    expect(p.rise).toHaveBeenCalledOnce();
  });

  it('holds notes with Space, changes octave and lets go on blur', () => {
    const p = make();
    p.panel.show(true);
    win.fire('keydown', { code: 'KeyX' });
    win.fire('keydown', { code: 'Space' });
    win.fire('keydown', { code: 'KeyA' });
    win.fire('keyup', { code: 'KeyA' });
    expect(p.played()).toEqual([[72, true]]);
    win.fire('blur');
    expect(p.played().at(-1)).toEqual([72, false]);
  });

  it('lights the tune’s next key until the tune is put away', () => {
    const p = make();
    p.panel.show(true);
    expect(p.find('walk-key').filter((k) => k.classes.has('walk-next'))).toHaveLength(1);
    p.button('Show the melody').fire('pointerdown');
    expect(p.find('walk-key').filter((k) => k.classes.has('walk-next'))).toHaveLength(0);
  });

  it('lets the last notes ring after close, takes no more input, and leaves nothing after dispose', () => {
    vi.useFakeTimers();
    const p = make();
    p.panel.show(true);
    win.fire('keydown', { code: 'KeyA' });
    p.panel.close();
    p.panel.show(true);
    win.fire('keydown', { code: 'KeyS' });
    vi.advanceTimersByTime(2600);
    expect(p.played()).toEqual([[60, true]]);
    vi.advanceTimersByTime(200);
    expect(p.played()).toEqual([[60, true], [60, false]]);
    p.panel.dispose();
    expect(win.count() + doc.count()).toBe(0);
    expect(p.parent.children).toHaveLength(0);
    for (const e of p.parent.all()) expect(e.count()).toBe(0);
  });
});

describe('fingers', () => {
  it('plays several at once and slides from key to key', () => {
    const p = make(true);
    p.panel.show(true);
    const keys = p.keys();
    keys.fire('pointerdown', { pointerId: 1, clientX: 50, clientY: 190 });
    keys.fire('pointerdown', { pointerId: 2, clientX: 250, clientY: 130 });
    expect(p.played()).toEqual([[60, true], [64, true]]);
    expect(p.notes[0]!.strength).toBeGreaterThan(p.notes[1]!.strength);
    keys.fire('pointermove', { pointerId: 1, clientX: 150, clientY: 190 });
    expect(p.played().slice(2)).toEqual([[60, false], [62, true]]);
    keys.fire('pointerup', { pointerId: 1 });
    keys.fire('pointercancel', { pointerId: 2 });
    expect(p.played().slice(4)).toEqual([[62, false], [64, false]]);
    for (const n of p.notes) if (n.strength) expect(n.strength).toBeGreaterThanOrEqual(70), expect(n.strength).toBeLessThanOrEqual(105);
  });

  it('keeps a held key’s note when the octave changes under the finger', () => {
    const p = make(true);
    p.panel.show(true);
    const keys = p.keys();
    keys.fire('pointerdown', { pointerId: 1, clientX: 50, clientY: 190 });
    win.fire('keydown', { code: 'KeyX' });
    keys.fire('pointermove', { pointerId: 1, clientX: 51, clientY: 190 });
    expect(p.played()).toEqual([[60, true]]);
    keys.fire('pointermove', { pointerId: 1, clientX: 150, clientY: 190 });
    expect(p.played().slice(1)).toEqual([[60, false], [74, true]]);
  });

  it('taps the pedal on and off, or holds it', () => {
    const p = make(true);
    p.panel.show(true);
    const pedal = p.button('Pedal');
    const press = () => {
      p.keys().fire('pointerdown', { pointerId: 1, clientX: 50, clientY: 190 });
      p.keys().fire('pointerup', { pointerId: 1 });
    };
    pedal.fire('pointerdown', { pointerId: 9 });
    pedal.fire('pointerup', { pointerId: 9 });
    press();
    expect(p.played()).toEqual([[60, true]]);
    pedal.fire('pointerdown', { pointerId: 9 });
    pedal.fire('pointerup', { pointerId: 9 });
    expect(p.played().at(-1)).toEqual([60, false]);
    pedal.fire('pointerdown', { pointerId: 9 });
    press();
    clock = 2;
    pedal.fire('pointerup', { pointerId: 9 });
    expect(p.played().at(-1)).toEqual([60, false]);
    expect(p.notes).toHaveLength(4);
  });

  it('gets up and reaches the other octaves with its buttons', () => {
    const p = make(true);
    p.panel.show(true);
    p.button('Get up from the piano').fire('pointerdown');
    expect(p.rise).toHaveBeenCalledOnce();
    p.button('Octave down').fire('pointerdown');
    p.keys().fire('pointerdown', { pointerId: 1, clientX: 50, clientY: 190 });
    expect(p.played()).toEqual([[48, true]]);
  });
});

describe('what the piano takes of the keys', () => {
  const key = (code: string, over: Partial<KeyboardEvent> = {}) => ({ code, ctrlKey: false, metaKey: false, altKey: false, target: null, ...over });

  it('takes its notes by their place, and the arrows to get up', () => {
    expect(pianoKey(key('KeyA'))).toBe('note');
    expect(pianoKey(key('Space'))).toBe('note');
    expect(pianoKey(key('ArrowLeft'))).toBe('rise');
    for (const code of ['Escape', 'Enter', 'KeyM', 'Tab']) expect(pianoKey(key(code))).toBeNull();
  });

  it('takes nothing typed into a field, and no shortcut', () => {
    expect(pianoKey(key('KeyA', { target: { tagName: 'INPUT' } as unknown as EventTarget }))).toBeNull();
    expect(pianoKey(key('ArrowLeft', { target: { tagName: 'TEXTAREA' } as unknown as EventTarget }))).toBeNull();
    expect(pianoKey(key('KeyW', { ctrlKey: true }))).toBeNull();
  });
});
