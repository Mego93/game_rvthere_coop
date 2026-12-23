import { RUDE_REFUSAL_SECONDS, SELLER_RUDE_REACH, type ClientMessage, type HaggleResultMessage, type OfferMessage, type SoukKind } from '@lodgy/shared';
import type { SoundName } from '../../audio/soundMap';

export const AMOUNT_STEP = 5;
// The counter first shown, as a part of his price.
const OPENING = 0.6;

export interface OfferCard {
  sellerId: string;
  itemId: string;
  name: string;
  kind: SoukKind;
  price: number;
  rounds: number;
  amount: number;
  note: string;
}

export interface OfferNews {
  toast: string | null;
  sound: SoundName | null;
}

export interface OfferBook {
  offer(message: OfferMessage): void;
  result(message: HaggleResultMessage, now: number): OfferNews;
  setAmount(amount: number): void;
  step(by: number): void;
  card(): OfferCard | null;
  // The seller who can still be refused a second time, or null.
  chip(now: number, distanceTo: (sellerId: string) => number): string | null;
  accept(): ClientMessage | null;
  counter(): ClientMessage | null;
  refuse(): ClientMessage | null;
  refuseAgain(now: number, distanceTo: (sellerId: string) => number): ClientMessage | null;
  // His offer is over without an answer.
  gone(sellerId: string): void;
  // The server refused an action; false when there is no card to say it on.
  error(): boolean;
  reset(): void;
}

const fit = (amount: number, price: number) => Math.min(price, Math.max(AMOUNT_STEP, Math.round(amount / AMOUNT_STEP) * AMOUNT_STEP));

export function createOfferBook(): OfferBook {
  let card: OfferCard | null = null;
  let refused: { sellerId: string; until: number } | null = null;

  const chip = (now: number, distanceTo: (sellerId: string) => number) =>
    refused && !card && now <= refused.until && distanceTo(refused.sellerId) <= SELLER_RUDE_REACH ? refused.sellerId : null;
  const answer = (action: 'accept' | 'refuse'): ClientMessage | null => (card ? { type: 'haggle', sellerId: card.sellerId, action } : null);

  return {
    offer({ sellerId, itemId, name, kind, price, rounds }) {
      card = { sellerId, itemId, name, kind, price, rounds, amount: fit(price * OPENING, price), note: '' };
      refused = null;
    },
    result(message, now) {
      const mine = card?.sellerId === message.sellerId ? card : null;
      const say = (toast: string | null, sound: SoundName | null = null): OfferNews => ({ toast, sound });
      if (message.outcome === 'counter') {
        if (!mine || message.price === undefined) return say(null);
        card = { ...mine, price: message.price, rounds: message.rounds ?? mine.rounds, amount: fit(mine.amount, message.price), note: `“For you, ${message.price} dh.”` };
        return say(null, 'click');
      }
      if (message.outcome === 'noCash') {
        if (mine) card = { ...mine, note: 'You do not carry that much cash.' };
        return say(null);
      }
      if (mine) card = null;
      switch (message.outcome) {
        case 'bought': {
          const what = mine?.name ?? 'it';
          return say(`Bought ${what} for ${message.price} dh.${message.fake && message.fakeText ? ` A fake! ${message.fakeText}` : ''}`, 'purchase');
        }
        case 'insulted':
          return say('“You insult me!” He walks off.', 'hurt');
        case 'left':
          return say('“No deal, my friend.” He walks off.');
        case 'rude':
          return say('That was rude. He does not take it well.', 'hurt');
        case 'refused':
          refused = { sellerId: message.sellerId, until: now + RUDE_REFUSAL_SECONDS };
          return say(null);
      }
    },
    setAmount(amount) {
      if (card && Number.isFinite(amount)) card = { ...card, amount: fit(amount, card.price) };
    },
    step(by) {
      if (card) card = { ...card, amount: fit(card.amount + by, card.price) };
    },
    card: () => card,
    chip,
    accept: () => answer('accept'),
    counter: () => (card ? { type: 'haggle', sellerId: card.sellerId, action: 'counter', amount: card.amount } : null),
    refuse: () => answer('refuse'),
    refuseAgain(now, distanceTo) {
      const sellerId = chip(now, distanceTo);
      if (sellerId === null) return null;
      refused = null;
      return { type: 'haggle', sellerId, action: 'refuse' };
    },
    gone(sellerId) {
      if (card?.sellerId === sellerId) card = null;
      if (refused?.sellerId === sellerId) refused = null;
    },
    error() {
      if (!card) return false;
      card = { ...card, note: 'Step closer to him.' };
      return true;
    },
    reset() {
      card = null;
      refused = null;
    },
  };
}
