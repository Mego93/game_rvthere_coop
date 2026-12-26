import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../ambient';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { chooseMoments, GENERAL_PICTURES, isMoment, MOMENT_KINDS, momentCaption } from './moments';
import { WEEK_DAYS, type MomentKind, type WeekMoment } from './types';

const all = [...CHARACTER_IDS];
const m = (day: WeekMoment['day'], kind: MomentKind, friends: CharacterId[], numbers: Record<string, number> = {}): WeekMoment => ({ day, kind, friends, numbers });
const golf = m('sunday', 'golfBest', ['huu'], { points: 12 });
const coffee = m('sunday', 'coffeePaid', ['luiz'], { dh: 40 });
const faint = m('wednesday', 'faints', ['rafael'], { times: 1 });
const sample: Record<MomentKind, WeekMoment> = {
  golfBest: golf, coffeePaid: coffee,
  buggyMedal: m('monday', 'buggyMedal', ['huu', 'luiz'], { medal: 1, seconds: 90 }),
  outfits: m('monday', 'outfits', ['nandan']),
  souvenirs: m('monday', 'souvenirs', ['nandan', 'huu'], { count: 5 }),
  tipsPaid: m('tuesday', 'tipsPaid', ['alexander'], { dh: 100 }),
  casinoWon: m('tuesday', 'casinoWon', ['sounile'], { dh: 200 }),
  casinoLost: m('tuesday', 'casinoLost', ['rafael'], { dh: 50 }),
  longestRun: m('wednesday', 'longestRun', ['huu'], { moves: 14 }),
  yells: m('wednesday', 'yells', ['luiz'], { times: 3 }),
  faints: faint,
  carCost: m('saturday', 'carCost', all, { dh: 0 }),
  video: m('saturday', 'video', ['alexander'], { likes: 700 }),
  planeOnTime: m('saturday', 'planeOnTime', all, { seconds: 0 }),
  planeLate: m('saturday', 'planeLate', all, { seconds: 20 }),
};

const randomMoment = (rand: () => number): WeekMoment => {
  const kinds = Object.keys(MOMENT_KINDS) as MomentKind[];
  const kind = kinds[Math.floor(rand() * kinds.length)]!;
  const row = MOMENT_KINDS[kind];
  const count = row.friends[0] + Math.floor(rand() * (row.friends[1] - row.friends[0] + 1));
  const pool = [...all];
  const friends = Array.from({ length: count }, () => pool.splice(Math.floor(rand() * pool.length), 1)[0]!);
  const numbers = Object.fromEntries(Object.entries(row.numbers).map(([key, [min]]) => [key, min + Math.floor(rand() * 3)]));
  return { day: row.day, kind, friends, numbers };
};

describe('moments', () => {
  it('has a row for every kind, with a day of the week', () => {
    expect(Object.keys(MOMENT_KINDS).sort()).toEqual(Object.keys(sample).sort());
    for (const row of Object.values(MOMENT_KINDS)) expect(WEEK_DAYS).toContain(row.day);
    for (const moment of Object.values(sample)) expect(isMoment(moment)).toBe(true);
  });

  it('refuses anything that is not a whole, known moment', () => {
    for (const bad of [
      null, 3, 'golf', [], {}, { ...golf, kind: 'moonwalk' }, { ...golf, kind: 'toString' }, { ...golf, day: 'monday' },
      { ...golf, friends: [] }, { ...golf, friends: ['huu', 'luiz'] }, { ...golf, friends: ['bob'] }, { ...sample.souvenirs, friends: ['huu', 'huu'] },
      { ...golf, numbers: {} }, { ...golf, numbers: { points: 0 } }, { ...golf, numbers: { points: 1.5 } }, { ...golf, numbers: { points: NaN } },
      { ...golf, numbers: { points: Infinity } }, { ...golf, numbers: { points: 1e12 } }, { ...golf, numbers: null }, { ...golf, friends: 'huu' },
      { ...sample.buggyMedal, numbers: { medal: 4, seconds: 9 } }, { ...sample.planeLate, numbers: { seconds: 0 } },
    ]) expect(isMoment(bad), JSON.stringify(bad)).toBe(false);
    expect(chooseMoments([null, { kind: 'x' }, golf], { seed: 1, present: all }).filter((p) => !p.general)).toHaveLength(1);
  });

  it('names friends and counts in plain words', () => {
    expect(momentCaption(faint)).toContain('1 time,');
    expect(momentCaption({ ...faint, numbers: { times: 2 } })).toContain('2 times');
    expect(momentCaption(sample.buggyMedal)).toContain('Huu and Luiz');
    expect(momentCaption(sample.carCost)).toContain('Everyone');
    expect(momentCaption(sample.carCost)).toContain('not one dirham');
    expect(momentCaption({ ...sample.outfits, friends: ['huu', 'luiz', 'nandan'] })).toContain('Huu, Luiz and Nandan');
  });

  it('claims no rank in a caption', () => {
    expect(momentCaption(golf)).toBe('Huu at PrimeGolf: 12 points. Bow.');
  });

  it('keeps one-friend captions short with the longest name and the largest numbers', () => {
    for (const [kind, moment] of Object.entries(sample) as [MomentKind, WeekMoment][]) {
      const numbers = Object.fromEntries(Object.entries(MOMENT_KINDS[kind].numbers).map(([key, [, max]]) => [key, max]));
      expect(momentCaption({ ...moment, friends: ['alexander'], numbers }).length, kind).toBeLessThan(70);
    }
    for (const g of GENERAL_PICTURES) expect(g.caption.length).toBeLessThan(70);
  });

  it('keeps the order of the week, then of the table, then of the list', () => {
    const list = [faint, coffee, sample.video, { ...golf, friends: ['nandan' as const] }, golf, sample.outfits];
    expect(chooseMoments(list, { seed: 4, present: all }).map((p) => [p.picture, p.friends[0]])).toEqual([['golf', 'nandan'], ['golf', 'huu'], ['coffee', 'luiz'], ['tailor', 'nandan'], ['faint', 'rafael'], ['lounge', 'alexander']]);
  });

  it('fills up to six with general pictures, openers first and the sunset last', () => {
    const none = chooseMoments([], { seed: 1, present: ['luiz', 'huu'] });
    expect(none.map((p) => p.picture)).toEqual(['road', 'villa', 'medina', 'palms', 'mountains', 'sunset']);
    expect(none.every((p) => p.general && p.day === null && p.friends.join() === 'luiz,huu')).toBe(true);
    const two = chooseMoments([golf, faint], { seed: 1, present: all });
    expect(two.map((p) => p.picture)).toEqual(['road', 'villa', 'medina', 'golf', 'faint', 'sunset']);
    expect(chooseMoments([golf, coffee, faint, sample.video, sample.yells], { seed: 1, present: all }).map((p) => p.general)).toEqual([false, false, false, false, false, true]);
    expect(chooseMoments([], { seed: 1, present: [] })).toHaveLength(6);
  });

  it('uses no general picture from six moments on', () => {
    const six = [golf, coffee, faint, sample.video, sample.yells, sample.outfits];
    expect(chooseMoments(six, { seed: 1, present: all }).some((p) => p.general)).toBe(false);
  });

  it('shows the same moment once and leaves the input alone', () => {
    const list = [golf, { ...golf }, sample.souvenirs, { ...sample.souvenirs, friends: ['huu' as const, 'nandan' as const] }];
    const before = JSON.stringify(list);
    expect(chooseMoments(list, { seed: 1, present: all }).filter((p) => !p.general)).toHaveLength(2);
    expect(JSON.stringify(list)).toBe(before);
  });

  it('beyond ten takes each day, then each friend, then the heaviest, two of a kind at most', () => {
    const many = [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => m('wednesday', 'yells', ['huu'], { times: n })),
      ...[1, 2, 3, 4, 5, 6].map((n) => m('wednesday', 'faints', ['huu'], { times: n })),
      golf, sample.outfits, m('saturday', 'video', ['huu'], { likes: 1 }), m('tuesday', 'tipsPaid', ['huu'], { dh: 1 }),
      m('monday', 'souvenirs', ['rafael'], { count: 1 }), m('monday', 'souvenirs', ['sounile'], { count: 1 }), m('monday', 'souvenirs', ['alexander'], { count: 1 }),
      m('sunday', 'coffeePaid', ['luiz'], { dh: 1 }),
    ];
    const chosen = chooseMoments(many, { seed: 3, present: all });
    expect(chosen).toHaveLength(10);
    expect(new Set(chosen.map((p) => p.day))).toEqual(new Set(['sunday', 'monday', 'tuesday', 'wednesday', 'saturday']));
    for (const id of all) expect(chosen.some((p) => p.friends.includes(id)), id).toBe(true);
    for (const picture of ['yell', 'faint']) expect(chosen.filter((p) => p.picture === picture).length).toBeLessThanOrEqual(2);
  });

  it('goes past two of a kind only when no other kind remains', () => {
    const many = Array.from({ length: 14 }, (_, n) => m('wednesday', 'yells', ['huu'], { times: n + 1 }));
    expect(chooseMoments(many, { seed: 3, present: all })).toHaveLength(10);
  });

  it('settles equal weights by the seed, the same way each time', () => {
    const many = Array.from({ length: 14 }, (_, n) => m('wednesday', 'yells', ['huu'], { times: n + 1 }));
    const captions = (seed: number) => chooseMoments(many, { seed, present: all }).map((p) => p.caption).join();
    expect(captions(5)).toBe(captions(5));
    expect(new Set([1, 2, 3, 4, 5].map(captions)).size).toBeGreaterThan(1);
  });

  it('gives 6 to 10 pictures over 500 random weeks', () => {
    for (let seed = 0; seed < 500; seed++) {
      const rand = mulberry32(seed);
      const moments = Array.from({ length: Math.floor(rand() * 30) }, () => randomMoment(rand));
      const present = all.filter(() => rand() < 0.7);
      const chosen = chooseMoments(moments, { seed, present });
      expect(chosen.length).toBeGreaterThanOrEqual(6);
      expect(chosen.length).toBeLessThanOrEqual(10);
      expect(new Set(chosen.map((p) => p.id)).size).toBe(chosen.length);
      const captions = chosen.map((p) => p.caption);
      const valid = moments.map(momentCaption);
      for (const p of chosen) if (!p.general) expect(valid).toContain(p.caption);
      const days = chosen.flatMap((p) => (p.day ? [WEEK_DAYS.indexOf(p.day)] : []));
      expect(days).toEqual([...days].sort((a, b) => a - b));
      expect(captions.length).toBe(chosen.length);
    }
  });
});
