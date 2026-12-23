import type { CharacterId } from '../characters';
import { deepFreeze } from '../math';
import {
  BUY_HAPPINESS, BUY_LIKED_HAPPINESS, BUY_SNEAKERS_HAPPINESS, FAKE_CHANCE, FAKE_HAPPINESS, HAGGLE_ACCEPT_BASE, HAGGLE_ACCEPT_SPAN, HAGGLE_FIRST_FACTOR, HAGGLE_FIRST_SPREAD, HAGGLE_INSULT_BELOW, HAGGLE_ROUNDS,
} from './constants';
import type { Result, Week } from './week';

export const SOUK_KINDS = Object.freeze(['sneakers', 'bags', 'watches', 'clothes', 'perfume', 'lanterns', 'spices', 'slippers'] as const);
export type SoukKind = (typeof SOUK_KINDS)[number];

export interface SoukItem {
  id: string;
  kind: SoukKind;
  name: string;
  // The fair price in dirhams.
  price: number;
  // What is told when it turns out to be a fake.
  fake: string;
}

const item = (id: string, kind: SoukKind, name: string, price: number, fake: string): SoukItem => ({ id, kind, name, price, fake });

export const SOUK_ITEMS: readonly SoukItem[] = deepFreeze([
  item('balanz-9060', 'sneakers', 'New Balanz 9060', 900, 'The box says "New Balanse 9O6O".'),
  item('farce-1', 'sneakers', 'Air Farce 1', 700, 'The swoosh is a sticker.'),
  item('adidadas', 'sneakers', 'Adidadas Samboo', 600, 'It has four stripes on one shoe and two on the other.'),
  item('yeasy', 'sneakers', 'Yeasy Foam Slide', 500, 'It is two left shoes.'),
  item('vuitoff', 'bags', 'Louie Vuitoff tote', 800, 'The pattern reads "VL", upside down.'),
  item('gooci', 'bags', 'Gooci belt bag', 450, 'The zip is painted on.'),
  item('satchel', 'bags', 'Real Lether satchel', 350, 'The tag says "100 % real lether".'),
  item('rolax', 'watches', 'Rolax Submariner-ish', 1500, 'The dial says "Rolax".'),
  item('omeba', 'watches', 'Omeba Speedster', 1100, 'The hands are printed on the dial.'),
  item('casiyo', 'watches', 'Casiyo gold digital', 200, 'The gold comes off on your wrist.'),
  item('polo', 'clothes', 'Lacroste polo', 250, 'The crocodile is a small gherkin.'),
  item('hoodie', 'clothes', 'Supreem hoodie', 400, 'The box logo says "Supreem".'),
  item('djellaba', 'clothes', 'Festival djellaba', 300, 'One sleeve is a lot shorter.'),
  item('sausage', 'perfume', 'Dyor Sausage', 350, 'It smells of actual sausage.'),
  item('channel', 'perfume', 'Channel No. 6', 450, 'It is mostly water.'),
  item('oud', 'perfume', 'Oud of Doubt', 250, 'The bottle is half empty under the cap.'),
  item('brass-lantern', 'lanterns', 'Brass star lantern', 400, 'The brass is painted tin.'),
  item('glass-lantern', 'lanterns', 'Coloured glass lantern', 250, 'The glass is plastic.'),
  item('saffron', 'spices', 'Saffron (probably)', 200, 'It is dyed grass.'),
  item('ras', 'spices', 'Ras el hanout, secret blend', 100, 'The secret is sawdust.'),
  item('babouches', 'slippers', 'Yellow babouches', 150, 'The leather is cardboard.'),
  item('sequins', 'slippers', 'Sequin babouches', 200, 'The sequins are bottle tops.'),
]);

export const soukItem = (id: string): SoukItem | undefined => SOUK_ITEMS.find((entry) => entry.id === id);

export const SOUK_LIKES: Readonly<Record<CharacterId, readonly SoukKind[]>> = deepFreeze({
  sounile: ['watches', 'slippers'],
  rafael: ['spices', 'perfume'],
  nandan: ['clothes', 'perfume'],
  alexander: ['watches', 'bags'],
  luiz: ['lanterns', 'bags'],
  huu: ['sneakers'],
});

// What every seller can offer anyone but Huu, besides his stall's own goods.
const GENERAL: readonly SoukKind[] = ['bags', 'watches', 'clothes', 'perfume'];

export function offerFor(id: CharacterId, stall: SoukKind, rand: () => number): SoukItem {
  const pool = SOUK_ITEMS.filter((entry) => (id === 'huu' ? entry.kind === 'sneakers' : entry.kind !== 'sneakers' && (GENERAL.includes(entry.kind) || entry.kind === stall)));
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]!;
}

export interface Haggle {
  itemId: string;
  // The seller's present price.
  price: number;
  // Counter-offers made so far.
  round: number;
}

export type CounterOutcome = 'accepted' | 'counter' | 'insulted' | 'left';

export interface CounterResult {
  haggle: Haggle;
  outcome: CounterOutcome;
  // The price he sells at when accepted, else his price now.
  price: number;
}

const round5 = (value: number): number => Math.round(value / 5) * 5;

export function startHaggle(itemId: string, rand: () => number): Haggle {
  const fair = soukItem(itemId)!.price;
  return { itemId, price: round5(fair * HAGGLE_FIRST_FACTOR * (1 + HAGGLE_FIRST_SPREAD * (2 * rand() - 1))), round: 0 };
}

export function counterOffer(haggle: Haggle, amount: number, rand: () => number): CounterResult {
  const made = { ...haggle, round: haggle.round + 1 };
  const result = (outcome: CounterOutcome, next: Haggle, price = next.price): CounterResult => ({ haggle: next, outcome, price });
  if (amount >= haggle.price) return result('accepted', made);
  if (amount < HAGGLE_INSULT_BELOW * haggle.price) return result('insulted', made);
  const fair = soukItem(haggle.itemId)!.price;
  if (amount >= fair && rand() < HAGGLE_ACCEPT_BASE + HAGGLE_ACCEPT_SPAN * ((amount - fair) / (haggle.price - fair))) return result('accepted', made, amount);
  if (made.round >= HAGGLE_ROUNDS) return result('left', made);
  const down = Math.min(haggle.price, Math.max(fair, round5((haggle.price + Math.max(fair, amount)) / 2)));
  return result('counter', { ...made, price: down });
}

// The sale: cash only, the fake decided now and told after.
export function settle(week: Week, id: CharacterId, itemId: string, price: number, rand: () => number): Result<{ fake: boolean }> {
  const bought = soukItem(itemId);
  if (!bought) return { ok: false, reason: 'not_for_sale' };
  if (!Number.isInteger(price) || price <= 0) return { ok: false, reason: 'bad_amount' };
  if (week.friends[id].cash < price) return { ok: false, reason: 'not_enough_cash' };
  const fake = rand() < FAKE_CHANCE;
  const next = JSON.parse(JSON.stringify(week)) as Week;
  const friend = next.friends[id];
  friend.cash -= price;
  friend.souvenirs.push(bought.id);
  friend.lastSpend = next.clock;
  const joy = bought.kind === 'sneakers' && id === 'huu' ? BUY_SNEAKERS_HAPPINESS : SOUK_LIKES[id].includes(bought.kind) ? BUY_LIKED_HAPPINESS : BUY_HAPPINESS;
  friend.happiness = Math.max(0, Math.min(100, friend.happiness + joy + (fake ? FAKE_HAPPINESS : 0)));
  return { ok: true, week: next, fake };
}
