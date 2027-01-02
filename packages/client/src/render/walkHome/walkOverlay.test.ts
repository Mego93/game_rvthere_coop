import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUZZ_SECONDS, DARK_SECONDS, GROUP_SECONDS, LAST_WORDS, WORDS_SECONDS } from '@lodgy/shared';
import { createWalkOverlay, overlayLook } from './walkOverlay';

const look = (phase: Parameters<typeof overlayLook>[0], seconds: number, reduced = false) => overlayLook(phase, seconds, reduced);

describe('what each phase puts over the street', () => {
  it('shows nothing on the street, at the door and while the light goes on', () => {
    for (const phase of ['street', 'enter', 'light'] as const) expect(look(phase, 1)).toMatchObject({ lift: 0, black: 0, words: 0 });
  });

  it('raises a small dark phone that shakes twice as it buzzes', () => {
    // The man is seen taking his own out first.
    for (const s of [0, 0.7, 1.3]) expect(look('buzz', s)).toMatchObject({ lift: 0, shake: 0 });
    expect(look('buzz', 2)).toMatchObject({ lift: 1, grow: 0, photo: 0, black: 0 });
    expect(look('buzz', 2).glow).toBeGreaterThan(0);
    const shaking = Array.from({ length: 251 }, (_, i) => look('buzz', (i / 250) * BUZZ_SECONDS).shake !== 0);
    expect(shaking.filter((now, i) => now && !shaking[i - 1]).length).toBeGreaterThan(1);
    const bursts = shaking.map((_, i) => i / 100).filter((s) => look('buzz', s).buzzing);
    expect(bursts.filter((s, i) => i === 0 || s - bursts[i - 1]! > 0.05)).toHaveLength(2);
  });

  it('does not shake with reduced motion', () => {
    for (let s = 0; s <= BUZZ_SECONDS; s += 0.01) expect(look('buzz', s, true).shake).toBe(0);
  });

  it('wakes the screen in 0.4 s, holds the phone full, and lowers it at the end', () => {
    expect(look('group', 0)).toMatchObject({ lift: 1, grow: 0, photo: 0 });
    expect(look('group', 0.2).photo).toBeCloseTo(0.5);
    expect(look('group', 1)).toMatchObject({ lift: 1, grow: 1, photo: 1, shake: 0 });
    expect(look('group', GROUP_SECONDS - 0.6).lift).toBe(1);
    expect(look('group', GROUP_SECONDS - 0.3).lift).toBeCloseTo(0.5);
    expect(look('group', GROUP_SECONDS).lift).toBe(0);
  });

  it('goes to black, says the words slowly, and stays black', () => {
    expect(look('dark', 0).black).toBe(0);
    expect(look('dark', DARK_SECONDS / 2).black).toBeCloseTo(0.5);
    expect(look('dark', DARK_SECONDS).black).toBe(1);
    expect(look('words', 0)).toMatchObject({ black: 1, words: 0 });
    expect(look('words', 2.5).words).toBe(1);
    expect(look('words', 0.6).words).toBeGreaterThan(0);
    expect(look('words', 0.6).words).toBeLessThan(1);
    expect(look('words', WORDS_SECONDS).words).toBe(0);
    expect(look('done', 100)).toMatchObject({ black: 1, words: 0, lift: 0 });
  });

  it('takes a time that is not a number as the start', () => {
    expect(look('dark', NaN).black).toBe(0);
  });
});

class Fake {
  children: Fake[] = [];
  parent: Fake | null = null;
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  className = '';
  textContent = '';
  width = 0;
  height = 0;
  clientWidth = 600;
  clientHeight = 300;
  constructor(readonly tag: string) {}
  append(...nodes: Fake[]) {
    for (const node of nodes) node.parent = this;
    this.children.push(...nodes);
  }
  remove() {
    this.parent!.children = this.parent!.children.filter((node) => node !== this);
  }
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  drawn: unknown[][] = [];
  getContext() {
    return { drawImage: (...args: unknown[]) => void this.drawn.push(args), clearRect: () => {}, fillRect: () => {} };
  }
  find(test: (node: Fake) => boolean): Fake | undefined {
    return test(this) ? this : this.children.map((child) => child.find(test)).find(Boolean);
  }
}

describe('the overlay on the page', () => {
  afterEach(() => vi.unstubAllGlobals());

  const mount = () => {
    vi.stubGlobal('document', { createElement: (tag: string) => new Fake(tag) });
    const parent = new Fake('div');
    const overlay = createWalkOverlay(parent as unknown as HTMLElement);
    return { parent, overlay, status: parent.find((node) => node.attributes.role === 'status')!, canvas: parent.find((node) => node.tag === 'canvas')! };
  };

  it('reads out the last words only while they are shown', () => {
    const { overlay, status } = mount();
    expect(status.textContent).toBe('');
    overlay.update('words', 2);
    expect(status.textContent).toBe(LAST_WORDS);
    expect(status.style.opacity).toBe('1');
    overlay.update('done', 0);
    expect(status.textContent).toBe('');
  });

  it('draws the group photo whole, over a copy that covers, and leaves nothing behind', () => {
    const { parent, overlay, canvas } = mount();
    const image = {} as CanvasImageSource;
    overlay.setGroup({ image, width: 400, height: 400 });
    overlay.update('group', 2);
    const whole = canvas.drawn.at(-1)!;
    expect(whole).toEqual([image, (canvas.width - canvas.height) / 2, 0, canvas.height, canvas.height]);
    const times = canvas.drawn.length;
    overlay.update('group', 3);
    expect(canvas.drawn).toHaveLength(times);
    overlay.dispose();
    expect(parent.children).toHaveLength(0);
  });
});
