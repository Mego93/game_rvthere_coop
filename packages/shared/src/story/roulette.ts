import type { CharacterId } from '../characters';
import { BET_KINDS, BET_MAX, BET_MIN, BET_NUMBER_MAX, BET_STEP } from './constants';

export type BetKind = (typeof BET_KINDS)[number];

export interface Bet {
  kind: BetKind;
  // Only for 'number': 0 to 36.
  number?: number;
  amount: number;
}

export type CasinoPhase = 'bets' | 'wheel' | 'result' | 'board';

export interface CasinoView {
  // 1 to CASINO_SPINS.
  spin: number;
  phase: CasinoPhase;
  left: number;
  // From the wheel on.
  drawn?: number;
  bets: Partial<Record<CharacterId, Bet>>;
  ready: CharacterId[];
  chips: Partial<Record<CharacterId, number>>;
  // What came back less the own money staked; `capped` once the house has kept the rest.
  results: Partial<Record<CharacterId, { net: number; capped?: true }>>;
  table: number;
}

// Whether this is a bet the table takes, money aside.
export function isBet(value: unknown): value is Bet {
  if (typeof value !== 'object' || value === null) return false;
  const { kind, number, amount } = value as Record<string, unknown>;
  if (!(BET_KINDS as readonly unknown[]).includes(kind)) return false;
  if (!Number.isInteger(amount) || (amount as number) % BET_STEP !== 0 || (amount as number) < BET_MIN) return false;
  if (kind !== 'number') return number === undefined && (amount as number) <= BET_MAX;
  return Number.isInteger(number) && (number as number) >= 0 && (number as number) <= 36 && (amount as number) <= BET_NUMBER_MAX;
}
