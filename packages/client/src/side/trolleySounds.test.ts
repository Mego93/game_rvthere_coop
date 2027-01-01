import type { TrolleyView } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { createTrolleySounds } from './trolleySounds';

const view = (over: object = {}): TrolleyView => ({
  kind: 'trolley',
  present: ['huu'],
  friends: [],
  run: { left: 200, x: 10, speed: 0, tilt: 0, tipped: false, nausea: 30, pushers: [], open: [], held: {}, cases: {}, bottles: [], carrying: {}, toilet: null, inside: false, staff: 'none', done: false, ...over },
});

describe('the sounds of the run', () => {
  it('plays each thing that happens', () => {
    const sounds = createTrolleySounds();
    expect(sounds.effects([{ kind: 'bump' }])).toContain('impact');
    expect(sounds.effects([{ kind: 'call', left: 60 }])).toEqual(['chime']);
    expect(sounds.effects([{ kind: 'opened', obstacle: 'shutter-1', by: 'huu' }])).toEqual(['roller']);
    expect(sounds.effects([{ kind: 'urgent', toilet: 't' }])).toContain('rumble');
    expect(sounds.effects([{ kind: 'done', onTime: true, happiness: 5 }])).toEqual(['fanfare']);
    // A late run's clapping follows the passengers' hands instead.
    expect(sounds.effects([{ kind: 'done', onTime: false, happiness: 0 }])).toEqual([]);
  });

  it('rolls the wheels only while the trolley moves, faster when it is faster', () => {
    const sounds = createTrolleySounds();
    expect(sounds.frame(view(), 0).loops.trolleyRoll.on).toBe(false);
    const slow = sounds.frame(view({ speed: 1 }), 0).loops.trolleyRoll;
    const fast = sounds.frame(view({ speed: 4 }), 0).loops.trolleyRoll;
    expect(slow.on && fast.on).toBe(true);
    expect(fast.rate).toBeGreaterThan(slow.rate);
  });

  it('hums by the belts and walkways and not in the lounge', () => {
    const sounds = createTrolleySounds();
    expect(sounds.frame(view({ x: 10 }), 0).loops.beltHum.on).toBe(false);
    expect(sounds.frame(view({ x: 200 }), 0).loops.beltHum.on).toBe(true);
  });

  it('rumbles now and then while his stomach is very unsettled', () => {
    const sounds = createTrolleySounds();
    const count = [0, 1, 2, 7, 8].flatMap((now) => sounds.frame(view({ nausea: 80 }), now).once).length;
    expect(count).toBe(2);
    expect(sounds.frame(view({ nausea: 40 }), 20).once).toEqual([]);
  });

  it('claps slowly, once a stroke, at the door of a late run only', () => {
    const late = createTrolleySounds();
    const heard = Array.from({ length: 100 }, (_, i) => late.frame(view({ done: true, left: -20 }), 10 + i * 0.05).once).flat();
    expect(heard.every((name) => name === 'clap')).toBe(true);
    expect(heard.length).toBeGreaterThanOrEqual(4);
    expect(heard.length).toBeLessThanOrEqual(6);
    expect(createTrolleySounds().frame(view({ done: true, left: 20 }), 10).once).toEqual([]);
  });
});
