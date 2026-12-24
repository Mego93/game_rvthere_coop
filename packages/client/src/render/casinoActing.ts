import { CASINO_CLOTH, CASINO_TABLE, CASINO_WHEEL_ORDER, CASINO_WHEEL_SECONDS, CHARACTER_IDS, type Bet, type CasinoCell, type CharacterId } from '@lodgy/shared';

const SLICE = (Math.PI * 2) / CASINO_WHEEL_ORDER.length;
// Radians a second while a spin runs, and how long before the end the ball lies still.
const WHEEL_TURN = 1.4;
const SETTLE = 0.8;
const TURNS = 7;
const RIM = 0.93;
const POCKET = 0.66;

// Where wheel and ball are `t` seconds into a spin that ends on `drawn`; `share` is the ball's distance from the middle in wheel radii.
export function spinAt(t: number, drawn: number): { wheel: number; ball: number; share: number } {
  const u = Math.min(1, Math.max(0, t / (CASINO_WHEEL_SECONDS - SETTLE)));
  const wheel = t * WHEEL_TURN;
  const place = Math.max(0, CASINO_WHEEL_ORDER.indexOf(drawn));
  const ball = wheel - place * SLICE + TURNS * Math.PI * 2 * (1 - u) ** 2;
  // It falls over the last third, hopping between the pockets.
  const fall = Math.min(1, Math.max(0, (u - 0.65) / 0.35));
  const share = RIM + (POCKET - RIM) * fall * fall * (3 - 2 * fall) + Math.abs(Math.sin(fall * Math.PI * 4)) * 0.07 * (1 - fall);
  return { wheel, ball, share };
}

export const cellOf = (bet: Bet): CasinoCell => (bet.kind === 'number' ? bet.number! : bet.kind.startsWith('dozen') ? (`dozen-${bet.kind.slice(-1)}` as CasinoCell) : (bet.kind as CasinoCell));

export interface Chip {
  id: CharacterId;
  x: number;
  y: number;
  z: number;
}

export const CHIP = { radius: 0.022, high: 0.008 } as const;
const MOST_HIGH = 8;

// The stacks on the cloth, one for each bet.
export function chipsFor(bets: Partial<Record<CharacterId, Bet>>): Chip[] {
  return CHARACTER_IDS.flatMap((id, i) => {
    const bet = bets[id];
    const cell = bet && CASINO_CLOTH.find((entry) => entry.cell === cellOf(bet));
    if (!bet || !cell) return [];
    // Each friend has a corner of every cell.
    const x = cell.x + ((i % 3) - 1) * Math.min(cell.w * 0.3, 0.055);
    const z = cell.z + (Math.floor(i / 3) - 0.5) * cell.d * 0.45;
    const high = Math.min(MOST_HIGH, 1 + Math.floor(Math.log2(Math.max(1, bet.amount / 5))));
    return Array.from({ length: high }, (_, k) => ({ id, x, y: CASINO_TABLE.h + 0.006 + k * CHIP.high, z }));
  });
}
