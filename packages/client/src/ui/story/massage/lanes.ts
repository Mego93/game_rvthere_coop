import { BEAT_WINDOW, SONG_BEAT_SECONDS, type Lane, type SongMove } from '@lodgy/shared';

// s a move is seen on its lane before it is due.
export const LEAD_SECONDS = 2;
// s after its time that a move nobody hit is told as missed.
const GONE = BEAT_WINDOW;
// A move that came due this long ago was never on this screen.
const STALE = 0.6;

const KEYS: Readonly<Record<string, Lane>> = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
export const laneOfKey = (code: string): Lane | null => KEYS[code] ?? null;

export interface LaneMove {
  beat: number;
  lane: Lane;
  // 0 where it appears, 1 on the line.
  progress: number;
}

export interface LanePress {
  good: boolean;
  beat: number;
  off: number;
}

// One friend's lanes through one song: `from` is the s of the song from which moves are asked of him.
export function createLanePlay(song: readonly SongMove[]) {
  const hit = new Set<SongMove>();
  const told = new Set<SongMove>();
  const timeOf = (move: SongMove) => move.beat * SONG_BEAT_SECONDS;
  const asked = (move: SongMove, from: number) => timeOf(move) >= from - 1e-6;
  return {
    moves(time: number, from: number): LaneMove[] {
      return song
        .filter((move) => asked(move, from) && !hit.has(move) && timeOf(move) - time <= LEAD_SECONDS + 1e-6 && time - timeOf(move) <= GONE + 1e-6)
        .map((move) => ({ beat: move.beat, lane: move.lane, progress: 1 - (timeOf(move) - time) / LEAD_SECONDS }));
    },
    // Judged here, on the player's own clock. Null: nothing to show and nothing to send.
    press(lane: Lane, time: number, from: number): LanePress | null {
      let due: SongMove | null = null;
      for (const move of song) {
        const off = Math.abs(time - timeOf(move));
        if (move.lane === lane && asked(move, from) && off <= SONG_BEAT_SECONDS / 2 && (!due || off < Math.abs(time - timeOf(due)))) due = move;
      }
      if (due) {
        const off = time - timeOf(due);
        if (hit.has(due) || Math.abs(off) > BEAT_WINDOW + 1e-6) return null;
        hit.add(due);
        return { good: true, beat: due.beat, off };
      }
      const beat = Math.max(0, Math.round(time / SONG_BEAT_SECONDS));
      // The server only asks of a stray press that it could have been one on this beat.
      return { good: false, beat, off: Math.max(-BEAT_WINDOW, Math.min(BEAT_WINDOW, time - beat * SONG_BEAT_SECONDS)) };
    },
    // The lanes of the moves that have just gone by unhit.
    missed(time: number, from: number): Lane[] {
      const out: Lane[] = [];
      for (const move of song) {
        const late = time - timeOf(move);
        if (late <= GONE + 1e-6 || told.has(move)) continue;
        told.add(move);
        if (late < STALE && asked(move, from) && !hit.has(move)) out.push(move.lane);
      }
      return out;
    },
  };
}
