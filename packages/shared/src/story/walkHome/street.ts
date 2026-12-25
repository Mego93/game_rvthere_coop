import { mulberry32 } from '../../ambient';
import { BAY } from './constants';

export type BayContent = { kind: 'metro' } | { kind: 'credit'; n: number } | { kind: 'photo'; n: number };

export function bayAt(i: number): BayContent {
  if (i <= 0) return { kind: 'metro' };
  return i % 2 ? { kind: 'credit', n: (i - 1) / 2 } : { kind: 'photo', n: i / 2 - 1 };
}

export const bayX = (i: number): number => i * BAY;

export function photoAt(n: number, count: number, seed: number): number {
  if (count <= 0) return -1;
  // Two photos can only alternate.
  if (n < count || count < 3) return n % count;
  const round = Math.floor(n / count);
  // The last of each round is set by its number, so no round has to look back through the others.
  const lastOf = (r: number) => (count - 1 + r) % count;
  const last = lastOf(round);
  const order: number[] = [];
  for (let i = 0; i < count; i++) if (i !== last) order.push(i);
  const random = mulberry32(seed ^ Math.imul(round, 0x9e3779b1));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  if (order[0] === lastOf(round - 1)) [order[0], order[1]] = [order[1]!, order[0]!];
  order.push(last);
  return order[n % count]!;
}
