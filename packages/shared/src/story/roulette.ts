import type { CharacterId } from '../characters';
import { CASINO_RED } from '../courses/casinoLayout';
import {
  BET_KINDS, BET_MAX, BET_MIN, BET_NUMBER_MAX, BET_STEP, CASINO_BET_SECONDS, CASINO_BOARD_SECONDS, CASINO_CHIPS, CASINO_DOWN_HAPPINESS, CASINO_RESULT_SECONDS,
  CASINO_SPINS, CASINO_TABLE_HAPPINESS, CASINO_UP_HAPPINESS, CASINO_WHEEL_SECONDS, CASINO_WIN_CAP,
} from './constants';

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

export const betValid = (bet: Bet, purse: number): boolean => isBet(bet) && bet.amount <= purse;

// Everything that comes back, the stake included; 0 when lost.
export function payout(bet: Bet, drawn: number): number {
  if (bet.kind === 'number') return bet.number === drawn ? bet.amount * 36 : 0;
  if (drawn === 0) return 0;
  if (bet.kind === 'red' || bet.kind === 'black') return CASINO_RED.includes(drawn) === (bet.kind === 'red') ? bet.amount * 2 : 0;
  if (bet.kind === 'odd' || bet.kind === 'even') return (drawn % 2 === 1) === (bet.kind === 'odd') ? bet.amount * 2 : 0;
  return Math.ceil(drawn / 12) === Number(bet.kind.slice(-1)) ? bet.amount * 3 : 0;
}

export type CasinoEffect =
  // `own` is what the stake takes from his cash and bank, 0 when chips cover it.
  | { kind: 'stake'; id: CharacterId; own: number }
  | { kind: 'pay'; id: CharacterId; cash: number }
  | { kind: 'win'; id: CharacterId }
  | { kind: 'happiness'; id: CharacterId; amount: number }
  | { kind: 'ballDrop' | 'board' | 'done' };

export interface Casino {
  spin: number;
  phase: CasinoPhase;
  t: number;
  drawn: number | null;
  bets: Partial<Record<CharacterId, Bet>>;
  ready: Set<CharacterId>;
  chips: Partial<Record<CharacterId, number>>;
  // Over the evening: his own money staked and what came back.
  money: Partial<Record<CharacterId, { own: number; back: number; capped: boolean }>>;
  done: boolean;
}

export const newCasino = (): Casino => ({ spin: 1, phase: 'bets', t: 0, drawn: null, bets: {}, ready: new Set(), chips: {}, money: {}, done: false });

// `money` is his cash and bank. A changed bet has to be confirmed again; false when refused.
export function placeBet(casino: Casino, id: CharacterId, bet: Bet | null, money: number): boolean {
  if (casino.phase !== 'bets') return false;
  if (bet === null) delete casino.bets[id];
  else if (betValid(bet, (casino.chips[id] ?? 0) + money)) casino.bets[id] = { ...bet };
  else return false;
  casino.ready.delete(id);
  return true;
}

export function ready(casino: Casino, id: CharacterId, on: boolean): boolean {
  if (casino.phase !== 'bets') return false;
  if (on) casino.ready.add(id);
  else casino.ready.delete(id);
  return true;
}

const moneyOf = (casino: Casino, id: CharacterId) => (casino.money[id] ??= { own: 0, back: 0, capped: false });

export function casinoResult(casino: Casino): { results: Partial<Record<CharacterId, { net: number; capped?: true }>>; table: number } {
  const results: Partial<Record<CharacterId, { net: number; capped?: true }>> = {};
  let table = 0;
  for (const [id, m] of Object.entries(casino.money) as [CharacterId, { own: number; back: number; capped: boolean }][]) {
    results[id] = { net: m.back - m.own, ...(m.capped ? { capped: true as const } : {}) };
    table += m.back - m.own;
  }
  return { results, table };
}

function close(casino: Casino, rand: () => number, money: (id: CharacterId) => number, out: CasinoEffect[]) {
  for (const [id, bet] of Object.entries(casino.bets) as [CharacterId, Bet][]) {
    const chips = casino.chips[id] ?? 0;
    // Money spent since the bet was placed makes it smaller, still in whole steps, never a debt.
    const stake = Math.floor(Math.min(bet.amount, chips + money(id)) / BET_STEP) * BET_STEP;
    if (stake < BET_MIN) {
      delete casino.bets[id];
      continue;
    }
    const own = Math.max(0, stake - chips);
    casino.chips[id] = chips - (stake - own);
    moneyOf(casino, id).own += own;
    bet.amount = stake;
    out.push({ kind: 'stake', id, own });
  }
  casino.drawn = Math.min(36, Math.floor(rand() * 37));
  casino.phase = 'wheel';
}

function settle(casino: Casino, out: CasinoEffect[]) {
  out.push({ kind: 'ballDrop' });
  for (const [id, bet] of Object.entries(casino.bets) as [CharacterId, Bet][]) {
    const m = moneyOf(casino, id);
    let back = payout(bet, casino.drawn!);
    const room = CASINO_WIN_CAP + m.own - m.back;
    if (back > room) {
      back = Math.max(0, room);
      m.capped = true;
    }
    m.back += back;
    if (back > 0) out.push({ kind: 'pay', id, cash: back }, { kind: 'win', id });
  }
}

// One tick: `present` are the friends who are played and here, `money` their cash and bank.
export function stepCasino(casino: Casino, dt: number, present: readonly CharacterId[], rand: () => number, money: (id: CharacterId) => number): CasinoEffect[] {
  const out: CasinoEffect[] = [];
  if (casino.done) return out;
  for (const id of present) {
    casino.chips[id] ??= CASINO_CHIPS;
    moneyOf(casino, id);
  }
  casino.t += dt;
  const after = (seconds: number) => casino.t >= seconds - 1e-6;
  const to = (phase: CasinoPhase) => {
    casino.phase = phase;
    casino.t = 0;
  };
  if (casino.phase === 'bets') {
    if (after(CASINO_BET_SECONDS) || (present.length > 0 && present.every((id) => casino.ready.has(id)))) {
      close(casino, rand, money, out);
      casino.t = 0;
    }
  } else if (casino.phase === 'wheel') {
    if (after(CASINO_WHEEL_SECONDS)) {
      to('result');
      settle(casino, out);
    }
  } else if (casino.phase === 'result') {
    if (!after(CASINO_RESULT_SECONDS)) return out;
    if (casino.spin < CASINO_SPINS) {
      casino.spin += 1;
      casino.bets = {};
      casino.ready.clear();
      casino.drawn = null;
      to('bets');
      return out;
    }
    to('board');
    const { results, table } = casinoResult(casino);
    for (const id of present) {
      const net = results[id]?.net ?? 0;
      if (net !== 0) out.push({ kind: 'happiness', id, amount: net > 0 ? CASINO_UP_HAPPINESS : CASINO_DOWN_HAPPINESS });
      if (table > 0) out.push({ kind: 'happiness', id, amount: CASINO_TABLE_HAPPINESS });
    }
    out.push({ kind: 'board' });
  } else if (after(CASINO_BOARD_SECONDS)) {
    casino.done = true;
    out.push({ kind: 'done' });
  }
  return out;
}

export function casinoView(casino: Casino): CasinoView {
  const length = { bets: CASINO_BET_SECONDS, wheel: CASINO_WHEEL_SECONDS, result: CASINO_RESULT_SECONDS, board: CASINO_BOARD_SECONDS }[casino.phase];
  return {
    spin: casino.spin,
    phase: casino.phase,
    left: Math.max(0, length - casino.t),
    ...(casino.drawn !== null ? { drawn: casino.drawn } : {}),
    bets: Object.fromEntries(Object.entries(casino.bets).map(([id, bet]) => [id, { ...bet! }])),
    ready: [...casino.ready],
    chips: { ...casino.chips },
    ...casinoResult(casino),
  };
}
