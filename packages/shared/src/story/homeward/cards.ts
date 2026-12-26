import { mulberry32 } from '../../ambient';
import { CHARACTER_IDS, CHARACTER_NAMES, type CharacterId } from '../../characters';
import { deepFreeze } from '../../math';
import { isMoment } from './moments';
import type { FriendFacts, MomentKind, WeekCard, WeekMoment } from './types';

interface Week {
  moments: WeekMoment[];
  facts: Record<CharacterId, FriendFacts>;
}

interface Fit {
  number: number;
  strength: number;
}

interface CardRow {
  id: string;
  title: string;
  unit: readonly [string, string];
  // How strongly it suits the friend, with the true number; null when it does not apply.
  fit: (week: Week, id: CharacterId) => Fit | null;
}

// The strengths: all of something beats the most of it, then a result of one's own, then a level; the always-true stay under 1.
const EVERY = 4;
const MOST = 3;
const OWN = 2;
const LEVEL = 1.5;

const of = (week: Week, kind: MomentKind, id?: CharacterId) => week.moments.filter((m) => m.kind === kind && (id === undefined || m.friends.includes(id)));
const total = (moments: WeekMoment[], key: string): number => moments.reduce((sum, m) => sum + m.numbers[key]!, 0);
const best = (moments: WeekMoment[], key: string): number => Math.max(...moments.map((m) => m.numbers[key]!));
const whole = (value: number): number => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);
const percent = (value: number): number => Math.min(100, whole(value));
const money = (week: Week, id: CharacterId): number => whole(week.facts[id].cash) + whole(week.facts[id].bank);

function most(value: (id: CharacterId) => number, id: CharacterId, strength = MOST): Fit | null {
  const mine = value(id);
  return mine > 0 && CHARACTER_IDS.every((other) => other === id || value(other) < mine) ? { number: mine, strength } : null;
}

const mostOf = (kind: MomentKind, key: string) => (week: Week, id: CharacterId) => most((who) => total(of(week, kind, who), key), id);

// For moments that name one friend: the number is theirs alone.
const sumOf = (kind: MomentKind, key: string, strength = OWN) => (week: Week, id: CharacterId): Fit | null => {
  const mine = of(week, kind, id);
  return mine.length > 0 ? { number: total(mine, key), strength } : null;
};

const bestOf = (kind: MomentKind, key: string, strength = OWN) => (week: Week, id: CharacterId): Fit | null => {
  const mine = of(week, kind, id);
  return mine.length > 0 ? { number: best(mine, key), strength } : null;
};

const bestAlone = (kind: MomentKind, key: string, strength: number) => (week: Week, id: CharacterId) =>
  most((who) => Math.max(0, ...of(week, kind, who).map((m) => m.numbers[key]!)), id, strength);

const always = (value: (week: Week, id: CharacterId) => number, strength: (number: number) => number) => (week: Week, id: CharacterId): Fit => {
  const number = value(week, id);
  return { number, strength: strength(number) };
};

const share = (number: number): number => 0.1 + Math.min(100, number) / 200;

export const CARD_TITLES: readonly CardRow[] = deepFreeze<CardRow[]>([
  {
    id: 'paidEveryTip', title: 'Paid every tip in Marrakech', unit: ['dh', 'dh'],
    fit: (week, id) => {
      const mine = total(of(week, 'tipsPaid', id), 'dh');
      return mine > 0 && mine === total(of(week, 'tipsPaid'), 'dh') ? { number: mine, strength: EVERY } : null;
    },
  },
  { id: 'tippedMost', title: 'Tipped like royalty', unit: ['dh', 'dh'], fit: mostOf('tipsPaid', 'dh') },
  { id: 'yelledLoudest', title: 'Yelled the loudest', unit: ['time', 'times'], fit: mostOf('yells', 'times') },
  { id: 'faintedBest', title: 'Fainted with the most style', unit: ['time', 'times'], fit: mostOf('faints', 'times') },
  { id: 'casinoFriend', title: 'Biggest friend of the casino', unit: ['dh donated', 'dh donated'], fit: mostOf('casinoLost', 'dh') },
  { id: 'casinoWinner', title: 'The casino is still upset', unit: ['dh won', 'dh won'], fit: sumOf('casinoWon', 'dh') },
  { id: 'golfChampion', title: 'Champion of PrimeGolf', unit: ['point', 'points'], fit: bestAlone('golfBest', 'points', OWN + 0.5) },
  { id: 'coffeeSponsor', title: 'A generous coffee sponsor', unit: ['dh', 'dh'], fit: sumOf('coffeePaid', 'dh') },
  {
    id: 'buggyMedal', title: 'Proud owner of a buggy medal', unit: ['second on the track', 'seconds on the track'],
    fit: (week, id) => {
      const mine = of(week, 'buggyMedal', id).sort((a, b) => a.numbers.medal! - b.numbers.medal!)[0];
      return mine ? { number: mine.numbers.seconds!, strength: OWN + (3 - mine.numbers.medal!) / 10 } : null;
    },
  },
  {
    id: 'souvenirKeeper', title: 'Collector of fine souvenirs', unit: ['souvenir', 'souvenirs'],
    // A group's count does not say who got what.
    fit: (week, id) => {
      const mine = of(week, 'souvenirs', id).filter((m) => m.friends.length === 1);
      return mine.length > 0 ? { number: total(mine, 'count'), strength: OWN } : null;
    },
  },
  {
    id: 'dressedUp', title: 'Dressed for the occasion', unit: ['new look', 'new looks'],
    fit: (week, id) => {
      const mine = of(week, 'outfits', id).length;
      return mine > 0 ? { number: mine, strength: LEVEL } : null;
    },
  },
  { id: 'steadyBack', title: 'Unshakeable on the massage table', unit: ['move in a row', 'moves in a row'], fit: bestOf('longestRun', 'moves') },
  { id: 'loungeStar', title: 'Star of the lounge', unit: ['like', 'likes'], fit: bestAlone('video', 'likes', OWN) },
  {
    id: 'carPassed', title: 'Got the car past the inspector', unit: ['dh to pay', 'dh to pay'],
    fit: (week, id) => (of(week, 'carCost', id).some((m) => m.numbers.dh === 0) ? { number: 0, strength: LEVEL } : null),
  },
  { id: 'madePlane', title: 'Caught the plane like a professional', unit: ['second to spare', 'seconds to spare'], fit: bestOf('planeOnTime', 'seconds', LEVEL) },
  { id: 'fashionablyLate', title: 'Arrived fashionably late', unit: ['second of suspense', 'seconds of suspense'], fit: bestOf('planeLate', 'seconds', LEVEL) },
  {
    id: 'stillSmiling', title: 'Still smiling after all that', unit: ['% happy', '% happy'],
    fit: (week, id) => (percent(week.facts[id].happiness) >= 80 ? { number: percent(week.facts[id].happiness), strength: LEVEL } : null),
  },
  { id: 'richest', title: 'Richest on the way home', unit: ['dh', 'dh'], fit: (week, id) => most((who) => money(week, who), id, OWN) },
  { id: 'counted', title: 'Counted every dirham', unit: ['dh to take home', 'dh to take home'], fit: always(money, (n) => 0.1 + Math.min(n, 5000) / 10_000) },
  { id: 'mood', title: 'Happiness, officially measured', unit: ['%', '%'], fit: always((week, id) => percent(week.facts[id].happiness), share) },
  { id: 'energy', title: 'Energy report, sofa edition', unit: ['% left', '% left'], fit: always((week, id) => 100 - percent(week.facts[id].tiredness), share) },
  { id: 'stomach', title: 'Official stomach report', unit: ['% full', '% full'], fit: always((week, id) => percent(week.facts[id].food), share) },
  { id: 'onePiece', title: 'Made it home in one piece', unit: ['% health', '% health'], fit: always((week, id) => percent(week.facts[id].health), share) },
  { id: 'name', title: 'A name to remember', unit: ['letter', 'letters'], fit: always((_, id) => CHARACTER_NAMES[id].length, () => 0.05) },
]);

export function cardsFor(ids: readonly CharacterId[], moments: readonly unknown[], facts: Record<CharacterId, FriendFacts>, seed: number): WeekCard[] {
  const week: Week = { moments: moments.filter(isMoment), facts };
  const rand = mulberry32(seed);
  const pairs = ids.flatMap((friend) =>
    CARD_TITLES.flatMap((row) => {
      const fit = row.fit(week, friend);
      return fit ? [{ friend, row, ...fit, tie: rand() }] : [];
    }),
  );
  pairs.sort((a, b) => b.strength - a.strength || a.tie - b.tie);
  const cards = new Map<CharacterId, WeekCard>();
  const taken = new Set<string>();
  for (const { friend, row, number } of pairs) {
    if (cards.has(friend) || taken.has(row.id)) continue;
    taken.add(row.id);
    cards.set(friend, { friend, id: row.id, title: row.title, number, unit: row.unit });
  }
  return ids.map((id) => cards.get(id)!);
}

export function cardLine(card: WeekCard): string {
  const unit = card.unit[card.number === 1 ? 0 : 1];
  return `${card.number}${unit.startsWith('%') ? '' : ' '}${unit}`;
}
