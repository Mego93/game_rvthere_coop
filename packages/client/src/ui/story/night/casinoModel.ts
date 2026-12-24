import { BET_MAX, BET_MIN, BET_NUMBER_MAX, BET_STEP, CASINO_REACH, CASINO_RED, CASINO_TABLE, CHARACTER_IDS, CHARACTER_NAMES, payout, type Bet, type BetKind, type CasinoView } from '@lodgy/shared';

export interface ClothSpot {
  kind: BetKind;
  number?: number;
  label: string;
  colour: 'red' | 'black' | 'green' | 'felt';
}

const outside = (kind: BetKind, label: string, colour: ClothSpot['colour'] = 'felt'): ClothSpot => ({ kind, label, colour });
export const CLOTH_CELLS: readonly ClothSpot[] = [
  ...Array.from({ length: 37 }, (_, number): ClothSpot => ({ kind: 'number', number, label: String(number), colour: number === 0 ? 'green' : CASINO_RED.includes(number) ? 'red' : 'black' })),
  outside('dozen1', '1 to 12'),
  outside('dozen2', '13 to 24'),
  outside('dozen3', '25 to 36'),
  outside('even', 'Even'),
  outside('red', 'Red', 'red'),
  outside('black', 'Black', 'black'),
  outside('odd', 'Odd'),
];

export const cellKey = (cell: { kind: BetKind; number?: number; amount?: number }): string => (cell.kind === 'number' ? `n${cell.number}` : cell.kind);
export const betName = (bet: { kind: BetKind; number?: number; amount?: number }): string => CLOTH_CELLS.find((cell) => cellKey(cell) === cellKey(bet))!.label;

// The most the cell takes from one with this much in chips, cash and bank; 0 when not even the least.
export function maxBet(kind: BetKind, funds: number): number {
  const most = Math.min(kind === 'number' ? BET_NUMBER_MAX : BET_MAX, Math.floor(funds / BET_STEP) * BET_STEP);
  return most >= BET_MIN ? most : 0;
}

export const stepAmount = (amount: number, delta: number): number => Math.min(BET_MAX, Math.max(BET_MIN, amount + delta));

// The bet a tap on a cell asks for: null takes it back, undefined when there is not the money.
export function tapCell(mine: Bet | undefined, cell: ClothSpot, amount: number, funds: number): Bet | null | undefined {
  if (mine && cellKey(mine) === cellKey(cell)) return null;
  const stake = Math.min(amount, maxBet(cell.kind, funds));
  if (stake === 0) return undefined;
  return cell.kind === 'number' ? { kind: 'number', number: cell.number!, amount: stake } : { kind: cell.kind, amount: stake };
}

export function spinLine(bet: Bet | undefined, drawn: number): { text: string; good: boolean } | null {
  if (!bet) return null;
  const back = payout(bet, drawn);
  return back > 0 ? { text: `You win ${money(back - bet.amount)} dh`, good: true } : { text: `You lose ${money(bet.amount)} dh`, good: false };
}

// As the server measures it: from the table's edge, on foot.
export function atTable(feet: { x: number; z: number } | null, seat: string | null): boolean {
  if (!feet || seat !== null) return false;
  const dx = Math.max(0, Math.abs(feet.x - CASINO_TABLE.x) - CASINO_TABLE.w / 2);
  const dz = Math.max(0, Math.abs(feet.z - CASINO_TABLE.z) - CASINO_TABLE.d / 2);
  return Math.hypot(dx, dz) <= CASINO_REACH;
}

export const money = (amount: number): string => String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const signed = (amount: number): string => `${amount > 0 ? '+' : amount < 0 ? '−' : ''}${money(Math.abs(amount))} dh`;

export function casinoBoard(view: Pick<CasinoView, 'results' | 'table'>) {
  return {
    rows: CHARACTER_IDS.flatMap((id) => {
      const result = view.results[id];
      return result ? [{ id, name: CHARACTER_NAMES[id], net: signed(result.net), good: result.net > 0, bad: result.net < 0, note: result.capped ? 'The house keeps the rest' : null }] : [];
    }),
    table: `Table ${signed(view.table)}`,
    bonus: `Up +5, down −3 happiness${view.table > 0 ? '. The table is up: everyone +5' : ''}`,
  };
}
