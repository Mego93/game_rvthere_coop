import { describe, expect, test } from 'vitest';
import type { CharacterId } from '../characters';
import { TICK_DT } from '../constants';
import { CLAP_WANTED, DEMO_BOARD_SECONDS, DEMO_NOTICE, DEMO_SECONDS, VOTE_SECONDS } from './constants';
import { demoLeft, demoView, excuse, newDemo, noise, startDemo, stepDemo, vote, type Demo, type DemoEffect } from './demo';

const three: CharacterId[] = ['luiz', 'huu', 'rafael'];
const half = () => 0.5;
const run = (d: Demo, seconds: number, present: readonly CharacterId[] = three, act?: () => void): DemoEffect[] => {
  const out: DemoEffect[] = [];
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) {
    out.push(...stepDemo(d, TICK_DT, present, half));
    act?.();
  }
  return out;
};
const started = (present: readonly CharacterId[] = three, progress: Partial<Record<CharacterId, number>> = { luiz: 100, huu: 100, rafael: 100 }) => {
  const d = newDemo();
  startDemo(d, present, progress, half);
  return d;
};
const answer = (d: Demo, took = 1) => {
  const view = demoView(d);
  if (view.bug) excuse(d, view.presenter!, view.bug.excuse, took);
};

describe('the notice', () => {
  test('10 s, then the show is to be started', () => {
    const d = newDemo();
    expect(demoView(d)).toMatchObject({ phase: 'notice', presenter: null, t: DEMO_NOTICE });
    expect(run(d, DEMO_NOTICE - 1)).toEqual([]);
    expect(run(d, 1.1).map((e) => e.kind)).toContain('due');
  });
});

describe('the order', () => {
  test('everyone once, Huu last', () => {
    for (let seed = 0; seed < 30; seed++) {
      const d = newDemo();
      let x = seed + 1;
      startDemo(d, ['huu', 'luiz', 'rafael', 'sounile'], {}, () => ((x = (x * 16807) % 2147483647) / 2147483647));
      const order = demoView(d).order;
      expect([...order].sort()).toEqual(['huu', 'luiz', 'rafael', 'sounile']);
      expect(order[3]).toBe('huu');
    }
  });
});

describe('bugs', () => {
  const times = (progress: number) => {
    const d = started(['luiz'], { luiz: progress });
    const at: number[] = [];
    let last = 0;
    let t = 0;
    run(d, DEMO_SECONDS - 0.1, ['luiz'], () => {
      t += TICK_DT;
      const bug = demoView(d).bug;
      if (bug && bug.id !== last) {
        last = bug.id;
        at.push(Math.round(t * 10) / 10);
      }
    });
    return at;
  };
  test.each([[100, [3]], [99, [3, 17]], [75, [3, 17]], [74, [3, 10, 17]], [50, [3, 10, 17]], [49, [3, 7.7, 12.3, 17]]])('at %i %%', (progress, at) => {
    expect(times(progress)).toEqual(at);
  });
  test('answered in time the score is full', () => {
    const d = started(['luiz'], { luiz: 100 });
    run(d, DEMO_SECONDS + 0.1, ['luiz'], () => answer(d));
    expect(demoView(d).scores).toEqual({ luiz: 100 });
  });
  test.each([['too slow', 2.1, true], ['the wrong button', 1, false]])('%s: the screen stands still and it does not count', (_, took, right) => {
    const d = started(['luiz'], { luiz: 100 });
    run(d, 3.1, ['luiz']);
    const bug = demoView(d).bug!;
    expect(excuse(d, 'luiz', right ? bug.excuse : bug.excuse === 'menu' ? 'phone' : 'menu', took)).toBe(true);
    expect(demoView(d)).toMatchObject({ frozen: true, bug: null });
    run(d, 2.1, ['luiz']);
    expect(demoView(d).frozen).toBe(false);
    run(d, 15, ['luiz']);
    expect(demoView(d).scores).toEqual({ luiz: 50 });
  });
  test('unanswered it freezes too', () => {
    const d = started(['luiz'], { luiz: 100 });
    const effects = run(d, 6, ['luiz']);
    expect(effects.map((e) => e.kind)).toContain('crash');
  });
  test('only the presenter answers, once, and only while a bug is up', () => {
    const d = started();
    expect(excuse(d, demoView(d).presenter!, 'menu', 1)).toBe(false);
    run(d, 3.1);
    const view = demoView(d);
    const other = three.find((id) => id !== view.presenter)!;
    expect(excuse(d, other, view.bug!.excuse, 1)).toBe(false);
    expect(excuse(d, view.presenter!, view.bug!.excuse, 1)).toBe(true);
    expect(excuse(d, view.presenter!, view.bug!.excuse, 1)).toBe(false);
  });
});

describe('the audience', () => {
  test('claps and boos once a second each, never the presenter', () => {
    const d = started();
    const presenter = demoView(d).presenter!;
    const [a] = three.filter((id) => id !== presenter) as [CharacterId];
    expect(noise(d, presenter, 'clap', three)).toBe(false);
    expect(noise(d, a, 'clap', three)).toBe(true);
    expect(noise(d, a, 'clap', three)).toBe(false);
    expect(noise(d, a, 'boo', three)).toBe(true);
    run(d, 1.05);
    expect(noise(d, a, 'clap', three)).toBe(true);
    expect(demoView(d)).toMatchObject({ claps: { [presenter]: 2 }, boos: { [presenter]: 1 } });
  });
  test('each friend who claps 5 times is +1 for the presenter', () => {
    const d = started();
    const presenter = demoView(d).presenter!;
    const [a, b] = three.filter((id) => id !== presenter) as [CharacterId, CharacterId];
    let claps = 0;
    const effects = run(d, DEMO_SECONDS + 0.1, three, () => {
      if (demoView(d).presenter !== presenter) return;
      if (noise(d, a, 'clap', three)) claps += 1;
      if (claps < CLAP_WANTED) noise(d, b, 'clap', three);
    });
    expect(effects.filter((e) => e.kind === 'applause')).toEqual([{ kind: 'applause', presenter, friends: 1 }]);
  });
});

describe('the vote', () => {
  const toVote = (present: readonly CharacterId[] = three, progress?: Partial<Record<CharacterId, number>>) => {
    const d = started(present, progress);
    run(d, DEMO_SECONDS * present.length + 0.2, present);
    return d;
  };
  test('not for oneself; the last choice counts; it ends when all have voted', () => {
    const d = toVote();
    expect(demoView(d)).toMatchObject({ phase: 'vote', presenter: null, t: VOTE_SECONDS });
    expect(vote(d, 'luiz', 'luiz', three)).toBe(false);
    expect(vote(d, 'luiz', 'huu', three)).toBe(true);
    expect(vote(d, 'luiz', 'rafael', three)).toBe(true);
    vote(d, 'huu', 'rafael', three);
    run(d, 0.1);
    expect(demoView(d).phase).toBe('vote');
    vote(d, 'rafael', 'luiz', three);
    const effects = run(d, 0.1);
    expect(effects).toContainEqual({ kind: 'result', winners: ['rafael'] });
    expect(demoView(d)).toMatchObject({ phase: 'board', winners: ['rafael'] });
    expect(run(d, DEMO_BOARD_SECONDS).map((e) => e.kind)).toContain('over');
  });
  test('a tie goes to the better demo, and an equal one is shared', () => {
    const better = toVote(three, { luiz: 100, huu: 40, rafael: 100 });
    vote(better, 'rafael', 'luiz', three);
    vote(better, 'luiz', 'huu', three);
    run(better, VOTE_SECONDS + 0.1);
    expect(demoView(better).winners).toEqual(['luiz']);
    const equal = toVote(three, { luiz: 100, huu: 100, rafael: 100 });
    vote(equal, 'rafael', 'luiz', three);
    vote(equal, 'luiz', 'huu', three);
    run(equal, VOTE_SECONDS + 0.1);
    expect([...demoView(equal).winners].sort()).toEqual(['huu', 'luiz']);
  });
  test('with two, each votes for the other and the better demo wins', () => {
    const two: CharacterId[] = ['luiz', 'huu'];
    const d = toVote(two, { luiz: 40, huu: 100 });
    vote(d, 'luiz', 'huu', two);
    vote(d, 'huu', 'luiz', two);
    run(d, 0.1, two);
    expect(demoView(d).winners).toEqual(['huu']);
  });
  test('a friend alone wins without a vote', () => {
    const d = started(['luiz']);
    const effects = run(d, DEMO_SECONDS + 0.2, ['luiz']);
    expect(effects).toContainEqual({ kind: 'result', winners: ['luiz'] });
    expect(demoView(d).phase).toBe('board');
  });
});

describe('leaving and joining', () => {
  test('the presenter who leaves is skipped', () => {
    const d = started();
    const first = demoView(d).presenter!;
    demoLeft(d, first);
    expect(demoView(d).presenter).not.toBe(first);
    expect(demoView(d).order).not.toContain(first);
  });
  test('votes for who left are given back, and a newcomer may vote', () => {
    const d = started();
    run(d, DEMO_SECONDS * 3 + 0.2);
    vote(d, 'luiz', 'rafael', three);
    demoLeft(d, 'rafael');
    expect(demoView(d).votes).toEqual({});
    expect(vote(d, 'sounile', 'huu', ['luiz', 'huu', 'sounile'])).toBe(true);
    expect(vote(d, 'sounile', 'rafael', ['luiz', 'huu', 'sounile'])).toBe(false);
  });
  test('the last one left in the middle of the shows wins', () => {
    const d = started();
    for (const id of three.slice(1)) demoLeft(d, id);
    const effects = run(d, DEMO_SECONDS + 0.2, ['luiz']);
    expect(effects).toContainEqual({ kind: 'result', winners: ['luiz'] });
  });
});
