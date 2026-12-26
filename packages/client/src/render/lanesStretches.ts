// The stretches of the lanes: where each runs and how it looks, so that one can say where one is.

export type Feature =
  | 'plain' | 'door' | 'window' | 'lantern' | 'bulb' | 'bougainvillea' | 'pear' | 'jars' | 'pots' | 'sacks' | 'bricks' | 'bicycle' | 'moped' | 'handcart' | 'trough' | 'washing' | 'dog' | 'cat' | 'plaster' | 'straw';

export interface Stretch {
  name: string;
  points: readonly (readonly [number, number])[];
  // The colour washed over the foot of the walls, and of the doors.
  wash: string | null;
  door: string;
  flower: string;
  // Set along the walls in turn.
  features: readonly Feature[];
}

export const STRETCHES: readonly Stretch[] = [
  { name: 'gate', points: [[-84, 0], [-66, 0], [-56, -2]], wash: '#b0584c', door: '#2f6b72', flower: '#d9207f', features: ['bougainvillea', 'jars', 'lantern', 'door', 'bougainvillea', 'window', 'cat', 'plaster'] },
  { name: 'henyard', points: [[-57, -1], [-55, -16], [-46, -27], [-29, -33]], wash: null, door: '#8a4a26', flower: '#e8a23a', features: ['straw', 'sacks', 'door', 'straw', 'plaster', 'bulb', 'handcart', 'straw', 'jars'] },
  { name: 'blue', points: [[-56, -2], [-46, 10], [-32, 8], [-12, -4], [6, 0]], wash: '#2f5f9e', door: '#e0d6c0', flower: '#f06030', features: ['door', 'window', 'bicycle', 'plain', 'washing', 'door', 'lantern', 'jars', 'cat', 'window'] },
  { name: 'builders', points: [[-12, -4], [-9, -24], [6, -38]], wash: '#c9b08a', door: '#6b6a66', flower: '#d93a28', features: ['bricks', 'pear', 'plaster', 'sacks', 'bulb', 'pear', 'bricks', 'door', 'handcart'] },
  { name: 'washhouse', points: [[6, -38], [22, -49], [45, -44]], wash: '#d9a53a', door: '#3d6b3a', flower: '#9a2fc0', features: ['washing', 'window', 'door', 'washing', 'trough', 'plain', 'bougainvillea', 'washing', 'jars'] },
  { name: 'potter', points: [[-46, 10], [-41, 29], [-20, 41]], wash: '#4a7a54', door: '#9e3b2e', flower: '#e8409a', features: ['pots', 'jars', 'door', 'pots', 'window', 'moped', 'pots', 'straw', 'jars', 'lantern'] },
  { name: 'white', points: [[6, 0], [14, 24], [33, 44]], wash: '#e8e2d2', door: '#2a6fb0', flower: '#d9207f', features: ['bougainvillea', 'door', 'trough', 'window', 'dog', 'bougainvillea', 'pear', 'lantern', 'moped'] },
  { name: 'rose', points: [[6, 0], [30, -7], [46, 7], [68, 10]], wash: '#c4667a', door: '#5a3a6a', flower: '#b01464', features: ['lantern', 'door', 'sacks', 'window', 'washing', 'bicycle', 'dog', 'door', 'cat', 'plaster'] },
  { name: 'grove-north', points: [[-29, -33], [-22, -52], [-14, -58]], wash: null, door: '#6e4426', flower: '#e8a23a', features: ['straw', 'pear', 'plain', 'pear', 'jars'] },
  { name: 'grove-south', points: [[-20, 41], [-13, 56]], wash: null, door: '#6e4426', flower: '#e8409a', features: ['pear', 'bougainvillea', 'pots', 'pear'] },
  { name: 'grove-east', points: [[68, 10], [72, 26]], wash: null, door: '#6e4426', flower: '#f06030', features: ['pear', 'straw', 'sacks', 'pear'] },
];

export function stretchAt(x: number, z: number): number {
  let best = 0;
  let nearest = Infinity;
  STRETCHES.forEach(({ points }, index) => {
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, az] = points[i]!;
      const [bx, bz] = points[i + 1]!;
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      const distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (distance < nearest) [best, nearest] = [index, distance];
    }
  });
  return best;
}
