import { mulberry32 } from '../ambient';

export type Lane = 0 | 1 | 2 | 3;

export interface SongMove {
  beat: number;
  lane: Lane;
}

interface Section {
  from: number;
  to: number;
  moves: number;
  // Beats of the section that carry two moves.
  pairs: number;
}

const SEED = 96;
// m of a lane in a row at most.
const SAME_LANE = 3;

// Warm-up (in halves, the first one fuller when late), kneading, drums, breath, the last knots, cool-down.
const sections = (late: boolean): Section[] => [
  { from: 2, to: 32, moves: late ? 25 : 10, pairs: 0 },
  { from: 32, to: 64, moves: 10, pairs: 0 },
  { from: 64, to: 160, moves: 45, pairs: 0 },
  { from: 160, to: 280, moves: 85, pairs: 17 },
  { from: 304, to: 360, moves: 45, pairs: 9 },
  { from: 360, to: 383, moves: 5, pairs: 0 },
];

export function massageSong(late: boolean): SongMove[] {
  const rand = mulberry32(SEED);
  const song: SongMove[] = [];
  const inRow = [0, 0, 0, 0];
  for (const { from, to, moves, pairs } of sections(late)) {
    const used = moves - pairs;
    for (let i = 0; i < used; i += 1) {
      const beat = from + Math.floor((i * (to - from)) / used);
      const two = Math.floor(((i + 1) * pairs) / used) > Math.floor((i * pairs) / used);
      const lanes: Lane[] = [];
      while (lanes.length < (two ? 2 : 1)) {
        const free = ([0, 1, 2, 3] as const).filter((lane) => inRow[lane]! < SAME_LANE && !lanes.includes(lane));
        lanes.push(free[Math.floor(rand() * free.length)]!);
      }
      for (const lane of [0, 1, 2, 3] as const) inRow[lane] = lanes.includes(lane) ? inRow[lane]! + 1 : 0;
      for (const lane of lanes.sort((a, b) => a - b)) song.push({ beat, lane });
    }
  }
  return song;
}
