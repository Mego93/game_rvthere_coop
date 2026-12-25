import { describe, expect, test } from 'vitest';
import type { CharacterId } from '../characters';
import { TICK_DT } from '../constants';
import { SONG_BEAT_SECONDS } from './constants';
import { joinMassage, massageResult, massageView, newMassage, pressMove, songTime, stepMassage, type Massage, type MassageEffect } from './massage';

const ids = (count: number) => (['sounile', 'rafael', 'nandan', 'alexander', 'luiz', 'huu'] as const).slice(0, count);

interface Play {
  m: Massage;
  present: CharacterId[];
  // Who hits every move asked; the others press nothing.
  good: Set<CharacterId>;
  effects: MassageEffect[];
}

const play = (count: number, health = 100, late = false): Play => {
  const m = newMassage(late);
  const present = [...ids(count)];
  for (const id of present) joinMassage(m, id, health);
  return { m, present, good: new Set(), effects: [] };
};
const hitDue = (p: Play) => {
  const now = songTime(p.m);
  if (now === null) return;
  for (const move of p.m.song) {
    const off = now - move.beat * SONG_BEAT_SECONDS;
    if (off < -1e-9 || off > TICK_DT) continue;
    for (const id of p.good) pressMove(p.m, id, move.lane, { beat: move.beat, off: 0 });
  }
};
const run = (p: Play, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / TICK_DT); i += 1) {
    hitDue(p);
    p.effects.push(...stepMassage(p.m, p.present, TICK_DT, () => 0));
  }
};
// To `at` s of the song.
const toSong = (p: Play, at: number) => {
  while (p.m.part === 'arrival') run(p, TICK_DT);
  run(p, at - songTime(p.m)!);
};
const of = <K extends MassageEffect['kind']>(p: Play, kind: K) => p.effects.filter((effect): effect is Extract<MassageEffect, { kind: K }> => effect.kind === kind);
const mine = (p: Play, id: CharacterId) => p.m.friends[id]!;
const firstMove = (p: Play, from = 0) => p.m.song.find((move) => move.beat * SONG_BEAT_SECONDS >= from)!;
const at = (move: { beat: number }) => move.beat * SONG_BEAT_SECONDS;

describe('rule 1: the parts', () => {
  test.each([1, 6])('arrival 20 s, song 240 s, tea 30 s with %i, each paying once', (count) => {
    const p = play(count);
    p.good = new Set(p.present);
    run(p, 19.9);
    expect(p.m.part).toBe('arrival');
    expect(of(p, 'pay').map((effect) => effect.id)).toEqual(p.present);
    run(p, 0.2);
    expect(p.m.part).toBe('song');
    run(p, 240);
    expect(p.m.part).toBe('tea');
    expect(of(p, 'songEnd')).toHaveLength(1);
    run(p, 29.8);
    expect(of(p, 'done')).toHaveLength(0);
    run(p, 0.3);
    expect(of(p, 'done')).toHaveLength(1);
    expect(of(p, 'pay')).toHaveLength(count);
  });

  test('the arrival brings a friend under 50 health to 50', () => {
    const p = play(2, 20);
    joinMassage(p.m, 'huu', 80);
    expect([mine(p, 'sounile').health, mine(p, 'huu').health]).toEqual([50, 80]);
  });
});

describe('rules 2 and 3: presses and misses', () => {
  test('a good press counts once; a second one for the same move is refused and costs nothing', () => {
    const p = play(1);
    const move = firstMove(p);
    toSong(p, at(move));
    expect(pressMove(p.m, 'sounile', move.lane, { beat: move.beat, off: 0.1 })).toBe(true);
    expect(pressMove(p.m, 'sounile', move.lane, { beat: move.beat, off: 0.1 })).toBe(false);
    run(p, 1.2);
    expect(mine(p, 'sounile')).toMatchObject({ health: 100, good: 1, asked: 1 });
  });

  test('a move with no good press within 1 s is missed: 1 health', () => {
    const p = play(1);
    const move = firstMove(p);
    toSong(p, at(move) + 0.95);
    expect(mine(p, 'sounile').health).toBe(100);
    run(p, 0.1);
    expect(mine(p, 'sounile')).toMatchObject({ health: 99, good: 0, asked: 1 });
  });

  test('a press off the window leaves the move to be missed, at no other cost', () => {
    const p = play(1);
    const move = firstMove(p);
    toSong(p, at(move));
    expect(pressMove(p.m, 'sounile', move.lane, { beat: move.beat, off: 0.25 })).toBe(false);
    run(p, 1.2);
    expect(mine(p, 'sounile').health).toBe(99);
  });

  test('a press where nothing is due costs 1 health, once a beat', () => {
    const p = play(1);
    const move = firstMove(p);
    toSong(p, at(move));
    const others = ([0, 1, 2, 3] as const).filter((lane) => lane !== move.lane);
    for (const lane of others) pressMove(p.m, 'sounile', lane, { beat: move.beat, off: 0 });
    expect(mine(p, 'sounile').health).toBe(99);
    pressMove(p.m, 'sounile', move.lane, { beat: move.beat, off: 0 });
    run(p, SONG_BEAT_SECONDS);
    expect(pressMove(p.m, 'sounile', others[0]!, { beat: move.beat + 1, off: 0 })).toBe(true);
    expect(mine(p, 'sounile').health).toBe(98);
  });

  test('a beat of the past or far ahead, a friend with no table and the other parts are refused', () => {
    const p = play(1);
    expect(pressMove(p.m, 'sounile', 0, { beat: 0, off: 0 })).toBe(false);
    toSong(p, 30);
    for (const beat of [10, 60, -1, 500]) expect(pressMove(p.m, 'sounile', 0, { beat, off: 0 })).toBe(false);
    expect(pressMove(p.m, 'huu', 0, { beat: 48, off: 0 })).toBe(false);
    expect(mine(p, 'sounile').health).toBeGreaterThan(80);
  });
});

describe('rule 4: the yell', () => {
  test('after four misses in a row, at most once in 5 s, shaking the neighbours', () => {
    const p = play(3);
    p.good = new Set(['sounile', 'nandan']);
    toSong(p, 100);
    const yells = of(p, 'yell');
    expect(yells[0]).toMatchObject({ id: 'rafael', neighbours: ['sounile', 'nandan'] });
    expect(mine(p, 'rafael').yells).toBe(yells.length);
    const times = yells.map((effect) => effect.at);
    for (let i = 1; i < times.length; i += 1) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(5 - 1e-6);
  });

  test('the ends have one neighbour, and an absent friend is passed over', () => {
    const p = play(3);
    p.present = ['sounile', 'nandan'];
    toSong(p, 30);
    expect(of(p, 'yell').map((effect) => [effect.id, effect.neighbours])).toEqual(expect.arrayContaining([['sounile', ['nandan']], ['nandan', ['sounile']]]));
  });
});

describe('rule 5: the calm', () => {
  test.each([1, 6])('8 good in a row from all %i awake give 3 health each, five times at most', (count) => {
    const p = play(count, 60);
    p.good = new Set(p.present);
    toSong(p, 30);
    expect(p.m.calms).toBeGreaterThanOrEqual(1);
    expect(mine(p, p.present[0]!).health).toBe(60 + 3 * p.m.calms);
    toSong(p, 239);
    expect(p.m.calms).toBe(5);
    expect(of(p, 'calm')).toHaveLength(5);
    expect(mine(p, p.present[0]!).health).toBe(75);
  });

  test('one friend missing holds it back; one who is out does not', () => {
    const p = play(2, 100);
    p.good = new Set(['sounile']);
    toSong(p, 40);
    expect(p.m.calms).toBe(0);
    mine(p, 'rafael').health = 1;
    run(p, 12);
    expect(mine(p, 'rafael').out).toBe(true);
    expect(p.m.calms).toBeGreaterThan(0);
  });
});

describe('rules 6 and 7: fainting and waking', () => {
  // rafael (health 1) misses the first move after 40 s and faints.
  const faint = (helpers: boolean, count = 2) => {
    const p = play(count);
    p.good = new Set(p.present);
    toSong(p, 40);
    p.good.delete('rafael');
    mine(p, 'rafael').health = 1;
    if (!helpers) p.good.clear();
    for (const id of p.present) if (id !== 'rafael') mine(p, id).health = 100;
    while (!mine(p, 'rafael').out) run(p, TICK_DT);
    return p;
  };

  test.each([2, 6])('a good run of the others wakes him with 25 health after 15 s, with %i', (count) => {
    const p = faint(true, count);
    expect(massageView(p.m).rescue).toMatchObject({ out: ['rafael'] });
    run(p, 14.5);
    expect(mine(p, 'rafael').out).toBe(true);
    run(p, 2);
    expect(mine(p, 'rafael')).toMatchObject({ out: false, health: 25 });
    expect(of(p, 'wake')).toEqual([{ kind: 'wake', id: 'rafael', cold: false, penalty: false }]);
  });

  test('a bad run ends in cold water: 15 health and the penalty', () => {
    const p = faint(false);
    run(p, 17);
    expect(mine(p, 'rafael')).toMatchObject({ out: false, health: 15 });
    expect(of(p, 'wake')).toEqual([{ kind: 'wake', id: 'rafael', cold: true, penalty: true }]);
  });

  test('his moves are not asked while out, nor for 3 s after', () => {
    const p = faint(true);
    const asked = mine(p, 'rafael').asked;
    while (mine(p, 'rafael').out) run(p, TICK_DT);
    const woke = songTime(p.m)!;
    expect(mine(p, 'rafael').from).toBeCloseTo(woke + 3, 1);
    expect(mine(p, 'rafael').asked).toBe(asked);
    const early = p.m.song.find((move) => at(move) > woke + 0.1)!;
    expect(pressMove(p.m, 'rafael', early.lane, { beat: early.beat, off: 0 })).toBe(false);
  });

  test('the breath does not count in the 15 s', () => {
    const p = play(2);
    p.good = new Set(['sounile', 'rafael']);
    toSong(p, 168);
    p.good.delete('rafael');
    mine(p, 'rafael').health = 1;
    while (!mine(p, 'rafael').out) run(p, TICK_DT);
    const from = songTime(p.m)!;
    while (mine(p, 'rafael').out) run(p, TICK_DT);
    expect(songTime(p.m)! - from).toBeCloseTo(15 + 15 + 1, 0);
  });

  test('the end of the song wakes him with cold water', () => {
    const p = play(2);
    p.good = new Set(['sounile', 'rafael']);
    toSong(p, 232);
    p.good.delete('rafael');
    mine(p, 'rafael').health = 1;
    toSong(p, 240.1);
    expect(mine(p, 'rafael')).toMatchObject({ out: false, health: 15 });
    expect(of(p, 'wake')).toEqual([{ kind: 'wake', id: 'rafael', cold: true, penalty: true }]);
  });

  test('two out are woken by one run, timed from the last faint', () => {
    const p = play(3);
    p.good = new Set(p.present);
    toSong(p, 40);
    p.good = new Set(['sounile']);
    mine(p, 'rafael').health = 1;
    while (!mine(p, 'rafael').out) run(p, TICK_DT);
    p.good = new Set(['sounile', 'nandan']);
    run(p, 8);
    p.good.delete('nandan');
    mine(p, 'nandan').health = 1;
    while (!mine(p, 'nandan').out) run(p, TICK_DT);
    run(p, 14.5);
    expect([mine(p, 'rafael').out, mine(p, 'nandan').out]).toEqual([true, true]);
    run(p, 2);
    expect(of(p, 'wake').map((effect) => [effect.id, effect.cold])).toEqual([['rafael', false], ['nandan', false]]);
  });
});

describe('rule 8: everyone out', () => {
  test.each([2, 6])('loses the day with %i', (count) => {
    const p = play(count);
    toSong(p, 1);
    for (const id of p.present) mine(p, id).health = 1;
    run(p, 6);
    expect(of(p, 'lost')).toHaveLength(1);
  });

  test('alone, the first time is cold water after 5 s without the penalty, the second loses the day', () => {
    const p = play(1);
    toSong(p, 1);
    mine(p, 'sounile').health = 1;
    while (!mine(p, 'sounile').out) run(p, TICK_DT);
    run(p, 4.8);
    expect(mine(p, 'sounile').out).toBe(true);
    run(p, 0.4);
    expect(of(p, 'wake')).toEqual([{ kind: 'wake', id: 'sounile', cold: true, penalty: false }]);
    expect(of(p, 'lost')).toHaveLength(0);
    mine(p, 'sounile').health = 1;
    run(p, 12);
    expect(of(p, 'lost')).toHaveLength(1);
  });

  test('all out because a friend left: the cold water wakes them', () => {
    const p = play(2);
    toSong(p, 1);
    mine(p, 'rafael').health = 1;
    p.good = new Set(['sounile']);
    while (!mine(p, 'rafael').out) run(p, TICK_DT);
    p.present = ['rafael'];
    run(p, TICK_DT * 2);
    expect(of(p, 'wake')).toEqual([{ kind: 'wake', id: 'rafael', cold: true, penalty: true }]);
    expect(of(p, 'lost')).toHaveLength(0);
  });
});

describe('rules 10 to 12: the score and the tea', () => {
  test('good moves out of moves asked of those present, strays not counted', () => {
    const p = play(2);
    p.good = new Set(['sounile']);
    const move = firstMove(p);
    toSong(p, at(move));
    pressMove(p.m, 'sounile', ((move.lane + 1) % 4) as 0, { beat: move.beat, off: 0 });
    toSong(p, 30);
    const { sounile, rafael } = p.m.friends;
    expect(massageResult(p.m, p.present).score).toBeCloseTo(sounile!.good / (sounile!.asked + rafael!.asked), 5);
    expect(massageResult(p.m, ['sounile']).score).toBeCloseTo(1, 5);
  });

  test('the longest run, yells and faints, and the two titles', () => {
    const p = play(3);
    p.good = new Set(['rafael', 'nandan']);
    toSong(p, 60);
    const result = massageResult(p.m, p.present);
    expect(result.friends.rafael).toMatchObject({ longest: p.m.friends.rafael!.asked, yells: 0, faints: 0 });
    expect(result.friends.sounile!.yells).toBeGreaterThan(0);
    expect(result.friends.sounile!.faints).toBe(0);
    expect(result.relaxed).toBe('rafael');
    expect(result.loudest).toBe('sounile');
  });

  test('nobody yelled: no loudest', () => {
    const p = play(2);
    p.good = new Set(p.present);
    toSong(p, 100);
    expect(massageResult(p.m, p.present)).toMatchObject({ score: 1, loudest: null, relaxed: 'sounile' });
  });
});

describe('rule 13: coming and going', () => {
  test('a friend who joins gets the next free table and plays from the next section', () => {
    const p = play(2);
    toSong(p, 50);
    joinMassage(p.m, 'huu', 90);
    p.present.push('huu');
    expect(mine(p, 'huu')).toMatchObject({ table: 2, from: 100 });
    toSong(p, 99);
    expect(mine(p, 'huu').asked).toBe(0);
    toSong(p, 110);
    expect(mine(p, 'huu').asked).toBeGreaterThan(0);
  });

  test('one who comes back has his table, health and counts', () => {
    const p = play(2);
    toSong(p, 30);
    const before = { ...mine(p, 'rafael') };
    p.present = ['sounile'];
    run(p, 10);
    p.present = ['sounile', 'rafael'];
    joinMassage(p.m, 'rafael', 100);
    expect(mine(p, 'rafael')).toMatchObject({ table: before.table, health: before.health, asked: before.asked });
    // Nothing is missed for the time he was away.
    run(p, TICK_DT);
    expect(mine(p, 'rafael').health).toBe(before.health);
  });
});
