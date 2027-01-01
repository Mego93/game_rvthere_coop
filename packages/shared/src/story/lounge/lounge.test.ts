import { describe, expect, test } from 'vitest';
import type { CharacterId } from '../../characters';
import { TICK_DT } from '../../constants';
import { LOUNGE_CALL, LOUNGE_COMPLAINTS } from './lines';
import { loungeView, newLounge, stepLounge, type Lounge, type LoungeEffect, type LoungeInput } from './lounge';
import { likesOf } from './score';

type Inputs = Partial<Record<CharacterId, LoungeInput>>;
const idle: LoungeInput = { move: 0, use: false };

interface Play { l: Lounge; present: CharacterId[]; effects: LoungeEffect[] }
const play = (present: CharacterId[], seed = 1, suits: CharacterId[] = []): Play => ({ l: newLounge({ seed, present, suits }), present: [...present], effects: [] });
const step = (p: Play, dt = TICK_DT, inputs: Inputs = {}) => {
  const out = stepLounge(p.l, dt, inputs, p.present);
  p.effects.push(...out);
  return out;
};
const run = (p: Play, seconds: number, inputs: Inputs = {}) => {
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) step(p, TICK_DT, inputs);
};
const view = (p: Play) => loungeView(p.l);
const toVideo = (p: Play) => run(p, 3);
const at = (p: Play, seconds: number) => run(p, seconds - p.l.t);
const friend = (p: Play, id: CharacterId) => view(p).friends.find((f) => f.id === id)!;
const place = (p: Play, id: CharacterId, x: number) => { p.l.friends[id]!.x = x; };
const press = (p: Play, id: CharacterId) => { step(p, TICK_DT, { [id]: { move: 0, use: true } }); step(p); };
const of = <K extends LoungeEffect['kind']>(p: Play, kind: K) => p.effects.filter((e): e is Extract<LoungeEffect, { kind: K }> => e.kind === kind);
const answer = (p: Play, right: boolean, took = 0.5) => {
  const asked = view(p).asked!;
  const choice = (right ? asked.choice : (asked.choice + 1) % 3) as 0 | 1 | 2;
  step(p, TICK_DT, { [view(p).video!.star]: { ...idle, pose: { choice, took } } });
};
const noPassers = (p: Play) => { p.l.video!.passers = []; };
const TRIO: CharacterId[] = ['alexander', 'sounile', 'huu'];

describe('rules 10 and 11: the timeline', () => {
  test('intro, video, likes, slide, done', () => {
    const p = play(['alexander']);
    expect(view(p)).toMatchObject({ phase: 'intro', left: 3, video: null, star: null });
    run(p, 3);
    expect(view(p).phase).toBe('video');
    expect(of(p, 'video')).toEqual([{ kind: 'video', video: 'sartorial', star: 'alexander' }]);
    run(p, 25);
    expect(view(p).phase).toBe('likes');
    run(p, 3.5);
    expect(view(p).phase).toBe('slide');
    run(p, 8);
    expect(view(p).phase).toBe('done');
    expect(of(p, 'slide')).toHaveLength(1);
    expect(of(p, 'done')).toHaveLength(1);
    run(p, 2);
    expect(of(p, 'done')).toHaveLength(1);
  });
  test('big and small steps agree', () => {
    const a = play(TRIO);
    const b = play(TRIO);
    for (let i = 0; i < 20 * 60; i++) step(a, TICK_DT, { huu: { move: 1, use: false } });
    for (let i = 0; i < 20; i++) step(b, 1, { huu: { move: 1, use: false } });
    expect(b.l.phase).toBe(a.l.phase);
    expect(b.l.t).toBeCloseTo(a.l.t, 1);
    expect(b.l.framed).toBeCloseTo(a.l.framed, 1);
    expect(b.l.friends.huu!.x).toBeCloseTo(a.l.friends.huu!.x, 1);
    expect(b.effects.map((e) => e.kind)).toEqual(a.effects.map((e) => e.kind));
  });
  test('friends walk at 2.6 m/s and stay in the lane; a bad move is nothing', () => {
    const p = play(TRIO);
    place(p, 'huu', 0);
    run(p, 1, { huu: { move: 5, use: false } });
    expect(friend(p, 'huu').x).toBeCloseTo(2.6, 5);
    expect(friend(p, 'huu').facing).toBe(1);
    run(p, 1, { huu: { move: NaN, use: false } });
    expect(friend(p, 'huu').x).toBeCloseTo(2.6, 5);
    run(p, 6, { huu: { move: -1, use: false } });
    expect(friend(p, 'huu').x).toBe(-8);
  });
});

describe('rule 12: who stars', () => {
  test('nobody present: nothing advances', () => {
    const p = play(['alexander']);
    p.present = [];
    run(p, 10);
    expect(view(p)).toMatchObject({ phase: 'intro', left: 3 });
  });
  test('asked before each video: who joins stars, who is gone is skipped', () => {
    const p = play(['alexander', 'rafael']);
    toVideo(p);
    p.present = ['alexander', 'nandan'];
    run(p, 28.5);
    expect(view(p).video).toMatchObject({ kind: 'card', star: 'nandan', index: 1 });
  });
  test('everyone leaving and coming back goes on where it was', () => {
    const p = play(['alexander', 'sounile']);
    run(p, 10);
    const before = view(p);
    p.present = [];
    run(p, 20);
    expect(view(p)).toMatchObject({ phase: before.phase, left: before.left, video: before.video, star: before.star, asked: before.asked, good: before.good });
    p.present = ['alexander', 'sounile'];
    run(p, 1);
    expect(view(p).video!.seconds).toBeCloseTo(before.video!.seconds + 1, 5);
  });
});

describe('rules 14 and 15: the star and his poses', () => {
  test('eight asks, at 1 s and every 3 s', () => {
    const p = play(TRIO);
    toVideo(p);
    const times: number[] = [];
    for (let i = 0; i < 25 * 60; i++) if (step(p).some((e) => e.kind === 'ask')) times.push(Math.round(p.l.t));
    expect(times).toEqual([1, 4, 7, 10, 13, 16, 19, 22]);
    expect(of(p, 'pose').filter((e) => !e.good)).toHaveLength(8);
  });
  test('right and quick is good, and shown for about 1.2 s', () => {
    const p = play(TRIO);
    toVideo(p);
    at(p, 1.5);
    expect(view(p).asked).toMatchObject({ n: 0 });
    expect(view(p).asked!.left).toBeCloseTo(1, 1);
    answer(p, true);
    expect(view(p).asked).toBeNull();
    expect(view(p).posed).toMatchObject({ good: true });
    expect(view(p).good).toBe(1);
    run(p, 1.3);
    expect(view(p).posed).toBeNull();
  });
  test('wrong, or slower than 1.5 s, is not good; late within 2.5 s is heard', () => {
    const p = play(TRIO);
    toVideo(p);
    at(p, 1.5);
    answer(p, false);
    expect(view(p).posed).toMatchObject({ good: false });
    at(p, 6);
    answer(p, true, 1.6);
    expect(view(p).good).toBe(0);
    at(p, 9.3);
    answer(p, true, 1.4);
    expect(view(p).good).toBe(1);
  });
  test('one answer each, only the star, and took is checked', () => {
    const p = play(TRIO);
    toVideo(p);
    at(p, 2);
    const choice = view(p).asked!.choice;
    step(p, TICK_DT, { sounile: { ...idle, pose: { choice, took: 0.9 } } });
    for (const took of [NaN, -1, Infinity, 5, undefined as unknown as number]) step(p, TICK_DT, { alexander: { ...idle, pose: { choice, took } } });
    step(p, TICK_DT, { alexander: { ...idle, pose: { choice: 7 as 0, took: 1 } } });
    expect(of(p, 'pose')).toHaveLength(0);
    answer(p, true, 1);
    step(p, TICK_DT, { alexander: { ...idle, pose: { choice, took: 1 } } });
    expect(of(p, 'pose')).toHaveLength(1);
    at(p, 5.6);
    step(p, TICK_DT, { alexander: { ...idle, pose: { choice: view(p).asked!.choice, took: 0.1 } } });
    expect(view(p).asked).not.toBeNull();
    at(p, 6.6);
    expect(view(p).asked).toBeNull();
    step(p, TICK_DT, { alexander: { ...idle, pose: { choice: 0, took: 1.4 } } });
    expect(of(p, 'pose')).toHaveLength(2);
  });
});

describe('rules 16 and 17: the phone', () => {
  test('taken by a press near the stand; move slides the picture, not the friend', () => {
    const p = play(TRIO);
    toVideo(p);
    place(p, 'sounile', 2);
    press(p, 'sounile');
    expect(view(p).picture).toEqual({ x: 0, by: 'stand', standX: 0 });
    place(p, 'sounile', 1);
    press(p, 'sounile');
    expect(view(p).picture.by).toBe('sounile');
    expect(of(p, 'phone')).toEqual([{ kind: 'phone', id: 'sounile' }]);
    run(p, 1, { sounile: { move: -1, use: false } });
    expect(view(p).picture.x).toBeCloseTo(-3, 5);
    expect(friend(p, 'sounile')).toMatchObject({ x: 1, role: 'film' });
    place(p, 'huu', 0);
    press(p, 'huu');
    expect(view(p).picture.by).toBe('sounile');
  });
  test('held use counts once; the star and Luiz never film', () => {
    const p = play(['alexander', 'luiz', 'huu']);
    toVideo(p);
    place(p, 'huu', 5);
    step(p, TICK_DT, { huu: { move: 0, use: true } });
    place(p, 'huu', 0);
    step(p, TICK_DT, { huu: { move: 0, use: true }, luiz: { move: 0, use: true }, alexander: { move: 0, use: true } });
    expect(view(p).picture.by).toBe('stand');
  });
  test('the tripod follows when nobody is free', () => {
    const p = play(['alexander', 'luiz']);
    toVideo(p);
    for (let i = 0; i < 10; i++) {
      run(p, 1);
      expect(view(p).picture).toEqual({ x: view(p).star!.x, by: 'tripod', standX: 0 });
    }
    expect(p.l.framed).toBeCloseTo(10, 5);
    p.present = ['alexander', 'luiz', 'huu'];
    run(p, 0.1);
    expect(view(p).picture).toEqual({ x: 0, by: 'stand', standX: 0 });
  });
  test('the one filming leaves: the picture stays and can be taken again; a new video puts it back', () => {
    const p = play(['alexander', 'rafael', 'sounile', 'huu']);
    toVideo(p);
    place(p, 'sounile', 0);
    press(p, 'sounile');
    run(p, 0.5, { sounile: { move: 1, use: false } });
    const x = view(p).picture.x;
    p.present = ['alexander', 'rafael', 'huu'];
    run(p, 0.5);
    expect(view(p).picture).toEqual({ x, by: 'stand', standX: 0 });
    place(p, 'huu', 0);
    press(p, 'huu');
    expect(view(p).picture.by).toBe('huu');
    run(p, 0.5, { huu: { move: 1, use: false } });
    at(p, 25);
    run(p, 3.6);
    expect(view(p).picture).toEqual({ x: 0, by: 'stand', standX: 0 });
  });
});

describe('rule 18: the light', () => {
  test('taken, carried, put down; lights within 2.5 m and counts', () => {
    const p = play(TRIO);
    toVideo(p);
    expect(view(p).light).toMatchObject({ x: -3, by: null });
    place(p, 'huu', -2);
    press(p, 'huu');
    expect(view(p).light.by).toBe('huu');
    expect(friend(p, 'huu').role).toBe('light');
    run(p, 1, { huu: { move: 1, use: false } });
    expect(view(p).light.x).toBeCloseTo(friend(p, 'huu').x, 5);
    place(p, 'huu', 0);
    press(p, 'huu');
    expect(view(p).light).toMatchObject({ x: 0, by: null });
    expect(view(p).picture.by).toBe('stand');
    expect(of(p, 'light')).toEqual([{ kind: 'light', id: 'huu', held: true }, { kind: 'light', id: 'huu', held: false }]);
  });
  test('lit time', () => {
    const p = play(TRIO);
    toVideo(p);
    place(p, 'huu', -3);
    press(p, 'huu');
    const before = p.l.lit;
    for (let i = 0; i < 300; i++) { place(p, 'huu', p.l.star.x); step(p); }
    expect(p.l.lit - before).toBeCloseTo(5, 1);
    for (let i = 0; i < 2; i++) step(p);
    place(p, 'huu', p.l.star.x > 0 ? p.l.star.x - 3 : p.l.star.x + 3);
    step(p);
    expect(view(p).light.lit).toBe(false);
  });
  test('standing by itself it does not count', () => {
    const p = play(TRIO);
    toVideo(p);
    for (let i = 0; i < 600; i++) { p.l.light.x = p.l.star.x; step(p); }
    expect(p.l.lit).toBe(0);
    expect(view(p).light.lit).toBe(false);
  });
  test('its carrier leaves: it stays there', () => {
    const p = play(TRIO);
    toVideo(p);
    place(p, 'huu', -3);
    press(p, 'huu');
    run(p, 0.5, { huu: { move: 1, use: false } });
    const x = view(p).light.x;
    p.present = ['alexander', 'sounile'];
    step(p);
    expect(view(p).light).toMatchObject({ x, by: null });
  });
});

describe('rule 19: passers-by', () => {
  test('five a video, each costs once when he comes in the picture', () => {
    const p = play(['alexander', 'luiz']);
    toVideo(p);
    run(p, 25);
    const results = view(p).results;
    expect(results).toHaveLength(1);
    expect(p.l.spawned).toBe(5);
    const ids = of(p, 'inPicture').map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(p.l.counted);
    expect(ids.length).toBeGreaterThan(0);
  });
  test('a free friend in front turns him back; he costs nothing', () => {
    const p = play(TRIO);
    toVideo(p);
    p.l.video!.passers = [{ at: 2, dir: 1 }];
    at(p, 6);
    const passer = view(p).passers[0]!;
    expect(passer).toMatchObject({ dir: 1, turnedBack: false, counted: false });
    place(p, 'huu', passer.x + 0.3);
    step(p);
    expect(view(p).passers[0]).toMatchObject({ dir: -1, turnedBack: true });
    expect(of(p, 'turnedBack')).toEqual([{ kind: 'turnedBack', id: passer.id, by: 'huu' }]);
    at(p, 13);
    expect(view(p).passers).toEqual([]);
    expect(p.l.counted).toBe(0);
  });
  test('when the video ends they hurry out by the nearer side, and none is left for the next', () => {
    let left = 0;
    for (let seed = 0; seed < 60; seed++) {
      const p = play(['alexander', 'rafael', 'nandan'], seed);
      toVideo(p);
      place(p, 'rafael', -8);
      place(p, 'nandan', -8);
      while (p.l.phase === 'video') step(p);
      left += view(p).passers.length;
      for (const passer of view(p).passers) expect(passer.dir).toBe(passer.x < 0 ? -1 : 1);
      while (p.l.phase === 'likes') step(p);
      expect(p.l.phase).toBe('video');
      expect(view(p).passers).toEqual([]);
    }
    expect(left).toBeGreaterThan(20);
  });
  test('not from behind, and not by the one filming', () => {
    const p = play(TRIO);
    toVideo(p);
    p.l.video!.passers = [{ at: 2, dir: -1 }];
    place(p, 'sounile', 0);
    press(p, 'sounile');
    at(p, 6);
    const x = view(p).passers[0]!.x;
    place(p, 'huu', x + 0.3);
    place(p, 'sounile', x - 0.3);
    step(p);
    expect(of(p, 'turnedBack')).toHaveLength(0);
  });
});

describe('rule 20: Luiz', () => {
  test('his player leans once, for 3 s, with a complaint', () => {
    const p = play(['alexander', 'luiz']);
    toVideo(p);
    run(p, 13);
    expect(view(p).luiz).toMatchObject({ x: 2.2, leaning: false, says: null });
    press(p, 'luiz');
    expect(view(p).luiz.leaning).toBe(true);
    expect(LOUNGE_COMPLAINTS).toContain(view(p).luiz.says);
    expect(of(p, 'complain')).toEqual([{ kind: 'complain', text: view(p).luiz.says }]);
    run(p, 3.1);
    expect(view(p).luiz.leaning).toBe(false);
    press(p, 'luiz');
    expect(of(p, 'complain')).toHaveLength(1);
    expect(view(p).score.leaned).toBe(true);
    run(p, 1, { luiz: { move: 1, use: false } });
    expect(friend(p, 'luiz')).toMatchObject({ x: 2.2, role: 'luiz' });
  });
  test('his figure does it at 12 s', () => {
    const p = play(['alexander']);
    toVideo(p);
    at(p, 11.9);
    expect(view(p).luiz.leaning).toBe(false);
    at(p, 12.1);
    expect(view(p).luiz.leaning).toBe(true);
  });
  test('in the review he stays in his chair and leans by himself', () => {
    const p = play(['luiz']);
    toVideo(p);
    expect(view(p).video).toMatchObject({ kind: 'review', star: 'luiz' });
    press(p, 'luiz');
    expect(view(p).luiz.leaning).toBe(false);
    at(p, 12.1);
    expect(view(p).luiz).toMatchObject({ leaning: true, x: 2.2 });
    expect(view(p).star).toEqual({ x: 2.2, vx: 0 });
    expect(view(p).picture).toMatchObject({ x: 2.2, by: 'tripod' });
    expect(friend(p, 'luiz')).toMatchObject({ x: 2.2, vx: 0, role: 'star' });
  });
});

describe('rules 21 to 24: results', () => {
  test('the result carries the score, likes and a comment', () => {
    const p = play(TRIO);
    toVideo(p);
    noPassers(p);
    run(p, 25);
    const [result] = view(p).results;
    expect(result).toMatchObject({ kind: 'sartorial', star: 'alexander', score: view(p).score.score });
    expect(result!.likes).toBe(likesOf(result!.score));
    expect(of(p, 'likes')).toEqual([{ kind: 'likes', score: result!.score, likes: result!.likes, comment: result!.comment }]);
  });
  test('a star who leaves ends the video with what it has', () => {
    const p = play(['alexander', 'rafael', 'huu']);
    toVideo(p);
    at(p, 2);
    answer(p, true, 1);
    p.present = ['rafael', 'huu'];
    step(p);
    expect(view(p).phase).toBe('likes');
    expect(view(p).results[0]!.score).toBeGreaterThanOrEqual(6);
    run(p, 3.5);
    expect(view(p).video!.star).toBe('rafael');
  });
  test('Luiz greens a step a video, and is 1 in the slide', () => {
    const p = play(['alexander', 'rafael', 'nandan']);
    const greens: number[] = [];
    for (let i = 0; i < 3; i++) {
      run(p, i === 0 ? 3 : 28.5);
      greens.push(view(p).luiz.green);
    }
    run(p, 28.5);
    greens.push(view(p).luiz.green);
    expect(greens).toEqual([0, 1 / 3, 2 / 3, 1]);
  });
});

describe('rules 25 and 26: the slide', () => {
  const slide = (present: CharacterId[]) => {
    const p = play(present);
    while (p.l.phase !== 'slide') step(p);
    return p;
  };
  test('Luiz slides; the friend furthest right fetches the trolley and pushes it to him', () => {
    const p = play(['luiz', 'alexander', 'sounile', 'huu']);
    while (p.l.phase !== 'likes') step(p);
    place(p, 'huu', 6);
    place(p, 'sounile', -8);
    while ((p.l.phase as string) !== 'slide') step(p);
    run(p, 0.5, { huu: { move: -1, use: false }, sounile: { move: 1, use: false } });
    expect(friend(p, 'sounile').x).toBe(-8);
    expect(friend(p, 'huu').x).toBeGreaterThan(6);
    expect(friend(p, 'huu')).toMatchObject({ facing: 1 });
    expect(view(p).trolley).toBeNull();
    run(p, 0.25);
    expect(view(p).luiz.slid).toBeCloseTo(0.5, 1);
    run(p, 0.25);
    expect(view(p).trolley).toMatchObject({ by: 'huu' });
    expect(friend(p, 'huu').facing).toBe(-1);
    expect(friend(p, 'huu').x).toBeCloseTo(view(p).trolley!.x + 1.3, 5);
    expect(view(p).loudspeaker).toBeNull();
    run(p, 4.05);
    expect(view(p).luiz.slid).toBe(1);
    expect(view(p).trolley!.x).toBeCloseTo(2.2, 5);
    expect(friend(p, 'huu')).toMatchObject({ vx: 0, facing: -1 });
    expect(friend(p, 'huu').x).toBeCloseTo(3.5, 5);
    expect(view(p).loudspeaker).toBe(LOUNGE_CALL);
    expect(of(p, 'call')).toEqual([{ kind: 'call', text: LOUNGE_CALL }]);
  });
  test('the bringer leaves midway: the next one finishes, else the staff', () => {
    const p = slide(['luiz', 'alexander', 'huu']);
    place(p, 'huu', 6);
    place(p, 'alexander', 0);
    p.l.trolley!.by = 'huu';
    run(p, 2);
    const x = view(p).trolley!.x;
    p.present = ['luiz', 'alexander'];
    run(p, 0.1);
    expect(view(p).trolley).toEqual({ x, by: 'alexander' });
    run(p, 3.5);
    p.present = ['luiz'];
    run(p, 2);
    expect(view(p).trolley!.by).toBe('staff');
    expect(view(p).trolley!.x).toBeCloseTo(2.2, 5);
  });
  test('the staff come from the right with it when Luiz is alone', () => {
    const p = slide(['luiz']);
    expect(view(p).trolley).toMatchObject({ by: 'staff' });
    expect(view(p).trolley!.x).toBeGreaterThan(10);
    run(p, 5);
    expect(view(p).trolley!.x).toBeCloseTo(2.2, 5);
  });
  test('done once, with the mean and happiness', () => {
    for (const [score, happiness] of [[60, 5], [59, 0]] as const) {
      const p = slide(['alexander']);
      p.l.results[0]!.score = score;
      run(p, 9);
      expect(of(p, 'done')).toEqual([{ kind: 'done', results: p.l.results, score, happiness }]);
    }
  });
});

describe('rule 27: Rafael eats', () => {
  test('a good pose eats one, a bad or missed one drops one', () => {
    const p = play(['rafael']);
    toVideo(p);
    at(p, 1.5);
    answer(p, true);
    at(p, 4.5);
    answer(p, false);
    at(p, 9.8);
    expect(view(p).props).toEqual({ eaten: 1, dropped: 2 });
  });
  test('only in the buffet', () => {
    const p = play(['alexander']);
    toVideo(p);
    at(p, 1.5);
    answer(p, true);
    expect(view(p).props).toEqual({ eaten: 0, dropped: 0 });
  });
});

describe('the view and the state', () => {
  test('captions and suit', () => {
    const p = play(['alexander'], 1, ['alexander']);
    toVideo(p);
    expect(view(p).video).toMatchObject({ suit: true, caption: 'A sleeve ends where respect begins.' });
    at(p, 24);
    expect(view(p).video!.caption).toBe('The tailor cried. I let him.');
  });
  test('joining in the middle', () => {
    const p = play(['alexander']);
    run(p, 10);
    p.present = ['alexander', 'huu'];
    step(p);
    expect(friend(p, 'huu')).toMatchObject({ role: 'free' });
  });
  test('survives JSON in the middle of a video and goes on the same', () => {
    const a = play(TRIO);
    run(a, 10);
    place(a, 'sounile', 0);
    press(a, 'sounile');
    const b: Play = { l: JSON.parse(JSON.stringify(a.l)) as Lounge, present: a.present, effects: [] };
    expect(b.l).toEqual(a.l);
    a.effects = [];
    for (const p of [a, b]) run(p, 40, { sounile: { move: 0.3, use: false }, huu: { move: -1, use: false } });
    expect(view(b)).toEqual(view(a));
    expect(b.effects).toEqual(a.effects);
    expect(JSON.parse(JSON.stringify(view(a)))).toEqual(view(a));
  });
});
