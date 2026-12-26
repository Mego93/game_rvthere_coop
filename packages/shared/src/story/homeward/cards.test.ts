import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../ambient';
import { CHARACTER_IDS, CHARACTER_NAMES, type CharacterId } from '../../characters';
import { CARD_TITLES, cardLine, cardsFor } from './cards';
import { isMoment, MOMENT_KINDS } from './moments';
import type { FriendFacts, MomentKind, WeekCard, WeekMoment } from './types';

const all = [...CHARACTER_IDS];
const flat: FriendFacts = { health: 50, food: 50, happiness: 50, tiredness: 50, cash: 100, bank: 0 };
const facts = (over: Partial<Record<CharacterId, Partial<FriendFacts>>> = {}) => Object.fromEntries(all.map((id) => [id, { ...flat, ...over[id] }])) as Record<CharacterId, FriendFacts>;
const m = (kind: MomentKind, friends: CharacterId[], numbers: Record<string, number> = {}): WeekMoment => ({ day: MOMENT_KINDS[kind].day, kind, friends, numbers });
const titleOf = (cards: WeekCard[], id: CharacterId) => cards.find((c) => c.friend === id)!.id;
const ALWAYS = ['counted', 'mood', 'energy', 'stomach', 'onePiece', 'name'];

// The test's own reading of the week: throws when a card says something that did not happen.
function check(card: WeekCard, moments: WeekMoment[], f: Record<CharacterId, FriendFacts>) {
  const id = card.friend;
  const own = (kind: MomentKind, who: CharacterId = id) => moments.filter((x) => x.kind === kind && x.friends.includes(who));
  const sum = (kind: MomentKind, key: string, who: CharacterId = id) => own(kind, who).reduce((t, x) => t + x.numbers[key]!, 0);
  const most = (value: (who: CharacterId) => number) => {
    expect(value(id)).toBeGreaterThan(0);
    for (const other of all) if (other !== id) expect(value(id)).toBeGreaterThan(value(other));
    expect(card.number).toBe(value(id));
  };
  const some = (kind: MomentKind, key: string) => expect(own(kind).map((x) => x.numbers[key])).toContain(card.number);
  const me = f[id];
  const top = (kind: MomentKind, key: string) => (who: CharacterId) => Math.max(0, ...own(kind, who).map((x) => x.numbers[key]!));
  const rows: Record<string, () => void> = {
    paidEveryTip: () => {
      expect(card.number).toBe(sum('tipsPaid', 'dh'));
      expect(card.number).toBe(moments.filter((x) => x.kind === 'tipsPaid').reduce((t, x) => t + x.numbers.dh!, 0));
    },
    tippedMost: () => most((who) => sum('tipsPaid', 'dh', who)),
    yelledLoudest: () => most((who) => sum('yells', 'times', who)),
    faintedBest: () => most((who) => sum('faints', 'times', who)),
    casinoFriend: () => most((who) => sum('casinoLost', 'dh', who)),
    casinoWinner: () => expect(card.number).toBe(sum('casinoWon', 'dh')),
    golfChampion: () => most(top('golfBest', 'points')),
    coffeeSponsor: () => expect(card.number).toBe(sum('coffeePaid', 'dh')),
    buggyMedal: () => some('buggyMedal', 'seconds'),
    souvenirKeeper: () => expect(card.number).toBe(own('souvenirs').filter((x) => x.friends.length === 1).reduce((t, x) => t + x.numbers.count!, 0)),
    dressedUp: () => expect(card.number).toBe(own('outfits').length),
    steadyBack: () => some('longestRun', 'moves'),
    loungeStar: () => most(top('video', 'likes')),
    carPassed: () => some('carCost', 'dh'),
    madePlane: () => some('planeOnTime', 'seconds'),
    fashionablyLate: () => some('planeLate', 'seconds'),
    stillSmiling: () => {
      expect(me.happiness).toBeGreaterThanOrEqual(80);
      expect(card.number).toBe(me.happiness);
    },
    richest: () => most((who) => f[who].cash + f[who].bank),
    counted: () => expect(card.number).toBe(me.cash + me.bank),
    mood: () => expect(card.number).toBe(me.happiness),
    energy: () => expect(card.number).toBe(100 - me.tiredness),
    stomach: () => expect(card.number).toBe(me.food),
    onePiece: () => expect(card.number).toBe(me.health),
    name: () => expect(card.number).toBe(CHARACTER_NAMES[id].length),
  };
  expect(Object.keys(rows)).toContain(card.id);
  rows[card.id]!();
  if (card.id === 'carPassed') expect(card.number).toBe(0);
  if (card.id === 'buggyMedal') expect(own('buggyMedal').length).toBeGreaterThan(0);
}

describe('the cards', () => {
  it('has a table of different ids and titles, six of them always true', () => {
    const ids = CARD_TITLES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(CARD_TITLES.map((r) => r.title)).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(18);
    expect(ids.length).toBeLessThanOrEqual(24);
    for (const id of ALWAYS) expect(ids).toContain(id);
    for (const row of CARD_TITLES) expect(row.title).not.toMatch(/\b(he|she|his|her|him)\b/i);
  });

  it('gives six different cards, in the order asked, with an empty week at 0 and at 100', () => {
    for (const level of [0, 100]) {
      const f = facts(Object.fromEntries(all.map((id) => [id, { health: level, food: level, happiness: level, tiredness: level, cash: 0, bank: 0 }])));
      const order: CharacterId[] = ['huu', 'sounile', 'luiz', 'rafael', 'alexander', 'nandan'];
      const cards = cardsFor(order, [], f, 2);
      expect(cards.map((c) => c.friend)).toEqual(order);
      expect(new Set(cards.map((c) => c.id)).size).toBe(6);
      for (const card of cards) check(card, [], f);
    }
    expect(cardsFor([], [], facts(), 1)).toEqual([]);
    expect(cardsFor(['luiz'], [], facts(), 1)).toHaveLength(1);
  });

  it('gives "the most" only to a clear leader and "every" only to the sole payer', () => {
    const tie = cardsFor(all, [m('yells', ['huu'], { times: 3 }), m('yells', ['luiz'], { times: 3 })], facts(), 1);
    expect(tie.map((c) => c.id)).not.toContain('yelledLoudest');
    expect(titleOf(cardsFor(all, [m('yells', ['huu'], { times: 3 }), m('yells', ['luiz'], { times: 2 })], facts(), 1), 'huu')).toBe('yelledLoudest');
    expect(titleOf(cardsFor(all, [m('tipsPaid', ['nandan'], { dh: 60 })], facts(), 1), 'nandan')).toBe('paidEveryTip');
    const shared = cardsFor(all, [m('tipsPaid', ['nandan'], { dh: 60 }), m('tipsPaid', ['huu'], { dh: 20 })], facts(), 1);
    expect(shared.map((c) => c.id)).not.toContain('paidEveryTip');
    expect(titleOf(shared, 'nandan')).toBe('tippedMost');
  });

  it('never gives a group\'s number to one friend', () => {
    const cards = cardsFor(all, [m('souvenirs', ['huu', 'luiz'], { count: 9 }), m('carCost', all, { dh: 300 })], facts(), 1);
    expect(cards.map((c) => c.id)).not.toContain('souvenirKeeper');
    expect(cards.map((c) => c.id)).not.toContain('carPassed');
  });

  it('praises a level only when it is there', () => {
    expect(cardsFor(all, [], facts(), 1).map((c) => c.id)).not.toContain('stillSmiling');
    expect(titleOf(cardsFor(all, [], facts({ huu: { happiness: 95 } }), 1), 'huu')).toBe('stillSmiling');
  });

  it('writes the number with its unit', () => {
    const card: WeekCard = { friend: 'huu', id: 'x', title: 'X', number: 300, unit: ['dh', 'dh'] };
    expect(cardLine(card)).toBe('300 dh');
    expect(cardLine({ ...card, number: 1, unit: ['time', 'times'] })).toBe('1 time');
    expect(cardLine({ ...card, number: 2, unit: ['time', 'times'] })).toBe('2 times');
    expect(cardLine({ ...card, number: 80, unit: ['%', '%'] })).toBe('80%');
    expect(cardLine({ ...card, number: 80, unit: ['% full', '% full'] })).toBe('80% full');
  });

  it('ignores what is not a moment and counts a thing that happened twice, twice', () => {
    const yell = m('yells', ['huu'], { times: 3 });
    const cards = cardsFor(['huu'], [null, yell, { ...yell }], facts(), 1);
    expect(cards[0]).toMatchObject({ id: 'yelledLoudest', number: 6 });
  });

  it('gives champion and star only to a clear leader', () => {
    for (const [kind, key, id] of [['golfBest', 'points', 'golfChampion'], ['video', 'likes', 'loungeStar']] as const) {
      const tie = cardsFor(all, [m(kind, ['huu'], { [key]: 9 }), m(kind, ['luiz'], { [key]: 9 })], facts(), 1);
      expect(tie.map((c) => c.id)).not.toContain(id);
      const lead = cardsFor(all, [m(kind, ['huu'], { [key]: 9 }), m(kind, ['luiz'], { [key]: 8 })], facts(), 1);
      expect(titleOf(lead, 'huu')).toBe(id);
      expect(titleOf(lead, 'luiz')).not.toBe(id);
    }
  });

  it('gives six different, true titles over 500 random weeks', () => {
    for (let seed = 0; seed < 500; seed++) {
      const rand = mulberry32(seed);
      const int = (n: number) => Math.floor(rand() * n);
      const kinds = Object.keys(MOMENT_KINDS) as MomentKind[];
      const moments = Array.from({ length: int(30) }, () => {
        const kind = kinds[int(kinds.length)]!;
        const row = MOMENT_KINDS[kind];
        const pool = [...all];
        const friends = Array.from({ length: row.friends[0] + int(row.friends[1] - row.friends[0] + 1) }, () => pool.splice(int(pool.length), 1)[0]!);
        return m(kind, friends, Object.fromEntries(Object.entries(row.numbers).map(([key, [min]]) => [key, min + int(3)])));
      }).filter(isMoment);
      moments.push(...moments.filter(() => rand() < 0.2));
      const f = facts(Object.fromEntries(all.map((id) => [id, { health: int(101), food: int(101), happiness: int(101), tiredness: int(101), cash: int(4) * 100, bank: int(3) * 100 }])));
      const cards = cardsFor(all, moments, f, seed);
      expect(cards.map((c) => c.friend)).toEqual(all);
      expect(new Set(cards.map((c) => c.id)).size).toBe(6);
      expect(new Set(cards.map((c) => c.title)).size).toBe(6);
      for (const card of cards) check(card, moments, f);
      expect(cardsFor(all, moments, f, seed)).toEqual(cards);
    }
  });
});
