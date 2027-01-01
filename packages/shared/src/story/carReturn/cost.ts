import type { CharacterId } from '../../characters';
import { payCashThenBank, type Week } from '../week';
import { RETURN_CONDITION_COST_MAX, RETURN_CONDITION_FREE, RETURN_FREE_HAPPINESS, RETURN_FUEL_COST_MAX, RETURN_FUEL_FREE } from './constants';

export interface ReturnBill {
  fuel: number;
  condition: number;
  total: number;
  free: boolean;
}

export type ReturnShares = Partial<Record<CharacterId, number>>;

const below = (value: number, free: number, most: number): number => {
  const v = Math.min(1, Math.max(0, value));
  return v >= free ? 0 : Math.round((most * (free - v)) / free);
};

export const fuelCost = (fuel: number): number => below(fuel, RETURN_FUEL_FREE, RETURN_FUEL_COST_MAX);
export const conditionCost = (health: number): number => below(health, RETURN_CONDITION_FREE, RETURN_CONDITION_COST_MAX);

export function returnBill({ fuel, health }: { fuel: number; health: number }): ReturnBill {
  const bill = { fuel: fuelCost(fuel), condition: conditionCost(health) };
  const total = bill.fuel + bill.condition;
  return { ...bill, total, free: total === 0 };
}

export function splitBill(total: number, present: readonly CharacterId[]): ReturnShares {
  const each = Math.floor(total / present.length);
  const odd = total - each * present.length;
  return Object.fromEntries(present.map((id, i) => [id, each + (i < odd ? 1 : 0)]));
}

export function settleReturn(week: Week, present: readonly CharacterId[], bill: ReturnBill): Week {
  let next = JSON.parse(JSON.stringify(week)) as Week;
  const shares = splitBill(bill.total, present);
  for (const id of present) next = payCashThenBank(next, id, shares[id]!);
  if (bill.total > 0) next.friends.alexander.lastSpend = next.clock;
  if (bill.free) for (const id of present) next.friends[id].happiness = Math.min(100, next.friends[id].happiness + RETURN_FREE_HAPPINESS);
  return next;
}
