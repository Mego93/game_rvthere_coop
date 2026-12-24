import type { CharacterId } from '../characters';
import { deepFreeze } from '../math';
import { OUTFIT_HAPPINESS } from './constants';
import type { Result, Week } from './week';

export interface OutfitPick {
  jacket: string;
  shirt: string;
  trousers: string;
  colour: string;
}

export interface OutfitChoice {
  id: string;
  label: string;
  // Dirhams on top of the cheapest outfit.
  extra: number;
}

export interface OutfitColour extends OutfitChoice {
  hex: string;
}

export const OUTFIT_BASE_PRICE = 1500;
export const OUTFIT_BUYERS: readonly CharacterId[] = deepFreeze(['nandan', 'alexander']);

const choice = (id: string, label: string, extra: number): OutfitChoice => ({ id, label, extra });
const colour = (id: string, label: string, hex: string, extra: number): OutfitColour => ({ id, label, hex, extra });

export const OUTFIT_JACKETS: readonly OutfitChoice[] = deepFreeze([choice('blazer', 'Blazer', 0), choice('bomber', 'Leather bomber', 400), choice('velvet', 'Velvet dinner jacket', 900)]);
export const OUTFIT_SHIRTS: readonly OutfitChoice[] = deepFreeze([choice('oxford', 'Oxford shirt', 0), choice('linen', 'Linen shirt', 150), choice('silk', 'Silk shirt', 350)]);
export const OUTFIT_TROUSERS: readonly OutfitChoice[] = deepFreeze([choice('chinos', 'Chinos', 0), choice('tailored', 'Tailored trousers', 150)]);
export const OUTFIT_COLOURS: readonly OutfitColour[] = deepFreeze([
  colour('navy', 'Navy', '#22315c', 0),
  colour('black', 'Black', '#17171a', 0),
  colour('sand', 'Sand', '#c9a876', 0),
  colour('ivory', 'Ivory', '#efe8d8', 0),
  colour('emerald', 'Emerald', '#136b4f', 100),
  colour('burgundy', 'Burgundy', '#6d1f2f', 100),
]);

const PARTS = [['jacket', OUTFIT_JACKETS], ['shirt', OUTFIT_SHIRTS], ['trousers', OUTFIT_TROUSERS], ['colour', OUTFIT_COLOURS]] as const;

export function isOutfitPick(value: unknown): value is OutfitPick {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const fields = value as Record<string, unknown>;
  return PARTS.every(([key, choices]) => choices.some((entry) => entry.id === fields[key]));
}

export const outfitPrice = (pick: OutfitPick): number => PARTS.reduce((sum, [key, choices]) => sum + (choices.find((entry) => entry.id === pick[key])?.extra ?? 0), OUTFIT_BASE_PRICE);

export const cleanPick = (pick: OutfitPick): OutfitPick => ({ jacket: pick.jacket, shirt: pick.shirt, trousers: pick.trousers, colour: pick.colour });

// Paid from the bank, once a week.
export function buyOutfit(week: Week, id: CharacterId, pick: OutfitPick): Result {
  if (!OUTFIT_BUYERS.includes(id)) return { ok: false, reason: 'not_a_buyer' };
  if (!isOutfitPick(pick)) return { ok: false, reason: 'bad_pick' };
  if (week.friends[id].outfit !== null) return { ok: false, reason: 'already_bought' };
  const price = outfitPrice(pick);
  if (week.friends[id].bank < price) return { ok: false, reason: 'not_enough_bank' };
  const next = JSON.parse(JSON.stringify(week)) as Week;
  const friend = next.friends[id];
  friend.bank -= price;
  friend.outfit = cleanPick(pick);
  friend.lastSpend = next.clock;
  friend.happiness = Math.min(100, friend.happiness + OUTFIT_HAPPINESS);
  return { ok: true, week: next };
}
