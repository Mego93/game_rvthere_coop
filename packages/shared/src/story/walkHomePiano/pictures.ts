// Which picture hangs in each place: all of them in order, then round after round shuffled afresh.

function shuffled(count: number, seed: number): number[] {
  let s = seed >>> 0;
  const random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

export function pictureAt(slot: number, count: number, seed: number): number {
  if (!(count >= 1)) return -1;
  const at = Math.max(0, Math.floor(slot));
  const round = Math.floor(at / count);
  // With two there is only one order that never repeats.
  if (round === 0 || count < 3) return at % count;
  const order = shuffled(count, seed + Math.imul(round, 0x9e3779b1));
  const before = round === 1 ? count - 1 : shuffled(count, seed + Math.imul(round - 1, 0x9e3779b1))[count - 1];
  if (order[0] === before) [order[0], order[1]] = [order[1]!, order[0]!];
  return order[at % count]!;
}
