import { describe, expect, it } from 'vitest';
import { beatKey, captionOpacity, cardShown, emoteLine, holdLabel, pressAt, ringAt, taxiShown, wordLine } from './homewardOverlay';

describe('the ring', () => {
  it('is closed and open exactly on a beat', () => {
    expect(ringAt(3)).toMatchObject({ beat: 0, open: true });
    expect(ringAt(3).scale).toBeCloseTo(1);
    expect(ringAt(10).beat).toBe(7);
    expect(ringAt(10).scale).toBeCloseTo(1);
  });

  it('closes in on the beat and stays on it for the window after', () => {
    expect(ringAt(3.5).beat).toBe(1);
    expect(ringAt(3.5).scale).toBeGreaterThan(ringAt(3.75).scale);
    expect(ringAt(3.5).open).toBe(false);
    expect(ringAt(3.1)).toMatchObject({ beat: 0, open: true });
    expect(ringAt(3.1).scale).toBeCloseTo(1);
    expect(ringAt(3.85)).toMatchObject({ beat: 1, open: true });
  });

  it('waits wide before the first beat and ends after the last', () => {
    expect(ringAt(0).beat).toBe(0);
    expect(ringAt(0).scale).toBeCloseTo(ringAt(2).scale);
    expect(ringAt(44).beat).toBeNull();
  });
});

describe('a press', () => {
  it('says which beat and how far off', () => {
    expect(pressAt(3)).toEqual({ beat: 0, off: 0 });
    const late = pressAt(5.15)!;
    expect(late.beat).toBe(2);
    expect(late.off).toBeCloseTo(0.15);
    expect(pressAt(4.85)!.off).toBeCloseTo(-0.15);
  });

  it('hits nothing outside the window, before the first beat or after the last', () => {
    expect(pressAt(3.5)).toBeNull();
    expect(pressAt(2)).toBeNull();
    expect(pressAt(43)).toBeNull();
    expect(pressAt(42)!.beat).toBe(39);
  });
});

describe('the words', () => {
  it('names the thing held', () => {
    expect([holdLabel('water'), holdLabel('blanket'), holdLabel('bag')]).toEqual(['Water!', 'Blanket!', 'Bag!']);
  });

  it('fades each caption in and out', () => {
    expect(captionOpacity(0, 10)).toBe(0);
    expect(captionOpacity(0.5, 10)).toBe(1);
    expect(captionOpacity(1, 10)).toBe(0);
    expect(captionOpacity(0.05, 10)).toBeGreaterThan(0);
    expect(captionOpacity(0.05, 10)).toBeLessThan(1);
  });

  it('writes a last word with the name', () => {
    expect(emoteLine('Huu', 'wave')).toBe('Huu waves goodbye.');
    expect(wordLine('Huu', { kind: 'phrase', text: 'Le mal est fait.' })).toBe('Huu: “Le mal est fait.”');
    expect(wordLine('Luiz', { kind: 'emote', emote: 'dance' })).toBe('Luiz dances.');
    expect(wordLine('Huu', { kind: 'chat', text: '<b>bye</b>' })).toBe('Huu: “<b>bye</b>”');
  });

  it('tells of the taxi for the first 6 s only', () => {
    const start = { taxi: true, phase: 'ride' as const, stopsDone: 0, t: 1 };
    expect(taxiShown(start)).toBe(true);
    expect(taxiShown({ ...start, t: 6.5 })).toBe(false);
    expect(taxiShown({ ...start, stopsDone: 1 })).toBe(false);
    expect(taxiShown({ ...start, taxi: false })).toBe(false);
  });
});

describe('the card', () => {
  const open = { phase: 'open' as const, current: 'nandan' as const, left: 9.2 };
  const card = { friend: 'nandan' as const, id: 'x', title: 'Golden putter', number: 2, unit: ['time', 'times'] as const };

  it('has the name, the title and the seconds', () => {
    expect(cardShown(open, card, 'huu')).toEqual({ friend: 'nandan', name: 'Nandan', title: 'Golden putter', number: '2 times', seconds: 10 });
    expect(cardShown(open, card, 'nandan')!.name).toBe('Nandan (you)');
  });

  it('still has the name and the seconds without a card of his own', () => {
    for (const held of [null, { ...card, friend: 'huu' as const }]) expect(cardShown(open, held, 'huu')).toEqual({ friend: 'nandan', name: 'Nandan', title: null, number: null, seconds: 10 });
  });

  it('counts no seconds once he walks, and is not there between the stops', () => {
    expect(cardShown({ ...open, phase: 'walking' }, card, 'huu')!.seconds).toBeNull();
    expect(cardShown({ ...open, phase: 'ride', current: null }, card, 'huu')).toBeNull();
    expect(cardShown({ ...open, current: null }, card, 'huu')).toBeNull();
  });
});

describe('the keys during the turbulence', () => {
  const key = (code: string, tagName?: string) => ({ code, target: tagName ? ({ tagName } as unknown as EventTarget) : null });

  it('takes Space for the ring, and nothing else', () => {
    expect(beatKey(key('Space'), true)).toBe(true);
    expect(beatKey(key('Space', 'CANVAS'), true)).toBe(true);
    expect(beatKey(key('KeyA'), true)).toBe(false);
    expect(beatKey(key('Space'), false)).toBe(false);
  });

  it('leaves Space to any field being typed in', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) expect(beatKey(key('Space', tag), true)).toBe(false);
  });
});
