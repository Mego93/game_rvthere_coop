import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWalkSound, type WalkSoundState } from './walkSound';

class Param {
  value = 0;
  events: [string, number, number][] = [];
  setValueAtTime(v: number, t: number) {
    this.value = v;
    this.events.push(['set', v, t]);
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.value = v;
    this.events.push(['ramp', v, t]);
  }
  setTargetAtTime(v: number, t: number) {
    this.value = v;
    this.events.push(['target', v, t]);
  }
  cancelScheduledValues() {}
}
class Node {
  to: Node[] = [];
  cut = false;
  connect(n: Node) {
    this.to.push(n);
    return n;
  }
  disconnect() {
    this.cut = true;
  }
}
class Gain extends Node {
  gain = new Param();
}
class Source extends Node {
  buffer: { length: number } | null = null;
  playbackRate = new Param();
  loop = false;
  onended: (() => void) | null = null;
  started: number | null = null;
  stopped: number | null = null;
  start(t = 0) {
    this.started = t;
  }
  stop(t = 0) {
    this.stopped = t;
  }
}
function fake() {
  const sources: Source[] = [];
  const gains: Gain[] = [];
  const filters: Node[] = [];
  const context = {
    sampleRate: 4000,
    currentTime: 0,
    createGain: () => (gains.push(new Gain()), gains[gains.length - 1]!),
    createConvolver: () => new Node(),
    createBiquadFilter: () => (filters.push(Object.assign(new Node(), { type: '', frequency: new Param() })), filters[filters.length - 1]!),
    createBufferSource: () => (sources.push(new Source()), sources[sources.length - 1]!),
    createBuffer: (_: number, length: number) => {
      const data = new Float32Array(length);
      return { length, getChannelData: () => data };
    },
  };
  const out = new Node();
  const make = (me: 'huu' | 'friend' = 'huu') => createWalkSound(context as unknown as BaseAudioContext, out as unknown as AudioNode, { me });
  return { context, sources, gains, filters, make };
}

const state = (over: Partial<WalkSoundState> = {}): WalkSoundState => ({ speed: 0, pianist: 'game', stage: 'street', t: 0, ...over });
const live = (sources: Source[]) => sources.filter((s) => s.stopped === null);

afterEach(() => vi.useRealTimers());

describe('createWalkSound', () => {
  it('strikes and releases Huu’s notes, pitched from a sample every three semitones', () => {
    const { sources, make } = fake();
    const sound = make();
    sound.strike(61, 90, 1);
    expect(sources[0]!.started).toBe(1);
    expect(sources[0]!.playbackRate.value).toBeCloseTo(2 ** (1 / 12), 6);
    sound.strike(61, 0, 2);
    expect(sources[0]!.stopped).toBeGreaterThan(2);
    expect(sources[0]!.stopped).toBeLessThan(3);
  });

  it('keeps at most 24 voices, cutting the oldest softly', () => {
    const { context, sources, make } = fake();
    const sound = make();
    for (let i = 0; i < 30; i++) sound.strike(48 + i, 80, context.currentTime);
    expect(live(sources)).toHaveLength(24);
    expect(sources[0]!.stopped).toBeGreaterThan(0);
  });

  it('rolls the wheels only when the case moves, louder and faster with speed', () => {
    const { sources, gains, make } = fake();
    const sound = make();
    sound.update(state({ pianist: 'huu' }));
    expect(sources).toHaveLength(0);
    sound.update(state({ pianist: 'huu', speed: 1.4 }));
    const wheels = sources[0]!;
    const level = gains.at(-1)!.gain;
    expect(wheels.loop).toBe(true);
    const full = [level.value, wheels.playbackRate.value];
    sound.update(state({ pianist: 'huu', speed: 0.5 }));
    expect(level.value).toBeLessThan(full[0]!);
    expect(wheels.playbackRate.value).toBeLessThan(full[1]!);
    sound.update(state({ pianist: 'huu' }));
    expect(level.value).toBe(0);
  });

  it('plays the game’s piano ahead of time, stops it for Huu and begins again after', () => {
    const { context, sources, make } = fake();
    const sound = make('friend');
    for (let t = 0; t < 6; t += 0.1) {
      context.currentTime = t;
      sound.update(state({ t }));
    }
    const before = sources.length;
    expect(before).toBeGreaterThan(2);
    expect(Math.max(...sources.map((s) => s.started!))).toBeLessThanOrEqual(context.currentTime + 0.51);
    sound.update(state({ pianist: 'huu', t: 6 }));
    for (const s of sources) expect(s.stopped!).toBeLessThanOrEqual(context.currentTime + 1);
    sound.strike(60, 90, context.currentTime);
    const mine = sources.at(-1)!;
    context.currentTime = 20;
    sound.update(state({ t: 20 }));
    expect(mine.stopped).toBeGreaterThanOrEqual(20);
    expect(sources.length).toBeGreaterThan(before + 1);
    // From the top of its loop again.
    expect(sources.at(-1)!.started).toBeLessThanOrEqual(20.5);
  });

  it('darkens Huu’s piano for a friend only', () => {
    const huu = fake();
    huu.make('huu');
    expect(huu.filters).toHaveLength(0);
    const friend = fake();
    friend.make('friend');
    expect(friend.filters).toHaveLength(1);
  });

  it('falls silent in the dark, and says nothing more', () => {
    const { sources, make, gains } = fake();
    const sound = make();
    sound.strike(60, 90, 0);
    sound.update(state({ stage: 'dark' }));
    for (const s of sources) expect(s.stopped).not.toBeNull();
    const count = sources.length;
    sound.strike(62, 90, 0);
    sound.update(state({ stage: 'words', speed: 1 }));
    expect(sources).toHaveLength(count);
    expect(gains[1]!.gain.value).toBe(0);
  });

  it('makes its samples ahead, and dispose stops everything', () => {
    vi.useFakeTimers();
    const { sources, make, gains } = fake();
    const sound = make();
    sound.prepare();
    vi.runAllTimers();
    sound.buzz();
    sound.door();
    sound.strike(89, 90, 0);
    sound.setMuted(true);
    expect(gains[0]!.gain.value).toBe(0);
    sound.dispose();
    expect(gains[0]!.cut).toBe(true);
    expect(sources.at(-1)!.stopped).not.toBeNull();
    sound.strike(60, 90, 0);
    expect(sources).toHaveLength(3);
  });
});
