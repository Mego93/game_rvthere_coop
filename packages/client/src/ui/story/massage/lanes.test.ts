import { BEAT_LATE_SECONDS, SONG_BEAT_SECONDS, type SongMove } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { LEAD_SECONDS, createLanePlay, laneOfKey } from './lanes';

const at = (beat: number) => beat * SONG_BEAT_SECONDS;
const song: SongMove[] = [{ beat: 4, lane: 0 }, { beat: 8, lane: 1 }, { beat: 8, lane: 2 }, { beat: 20, lane: 3 }];

describe('keys', () => {
  it('are the arrows and D F J K, in lane order', () => {
    expect(['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'].map(laneOfKey)).toEqual([0, 1, 2, 3]);
    expect(['KeyD', 'KeyF', 'KeyJ', 'KeyK'].map(laneOfKey)).toEqual([0, 1, 2, 3]);
    expect(laneOfKey('KeyT')).toBeNull();
  });
});

describe('the moves on the lanes', () => {
  it('show from 2 s ahead and move down to the line', () => {
    const play = createLanePlay(song);
    expect(play.moves(at(4) - LEAD_SECONDS - 0.01, 0)).toEqual([]);
    expect(play.moves(at(4) - 1, 0)).toEqual([{ beat: 4, lane: 0, progress: 0.5 }]);
    expect(play.moves(at(4), 0)).toEqual([{ beat: 4, lane: 0, progress: 1 }]);
  });

  it('asked of nobody before he plays', () => {
    expect(createLanePlay(song).moves(at(8) - 0.5, at(8) + 0.1)).toEqual([]);
  });
});

describe('a press', () => {
  it('on time is good, with how far off it was, and the move goes', () => {
    const play = createLanePlay(song);
    expect(play.press(0, at(4) + 0.1, 0)).toEqual({ good: true, beat: 4, off: expect.closeTo(0.1) });
    expect(play.moves(at(4) + 0.1, 0)).toEqual([]);
  });

  it('two lanes of one beat are two presses', () => {
    const play = createLanePlay(song);
    expect([play.press(1, at(8), 0)?.good, play.press(2, at(8), 0)?.good]).toEqual([true, true]);
  });

  it('badly timed on a move that is due says nothing: the move is left to be missed', () => {
    const play = createLanePlay(song);
    expect(play.press(0, at(4) - 0.28, 0)).toBeNull();
    expect(play.press(0, at(4), 0)?.good).toBe(true);
  });

  it('a second press on a move that was hit says nothing', () => {
    const play = createLanePlay(song);
    play.press(0, at(4), 0);
    expect(play.press(0, at(4) + 0.05, 0)).toBeNull();
  });

  it('where no move is due is a stray one, sent for the nearest beat', () => {
    const play = createLanePlay(song);
    expect(play.press(3, at(4), 0)).toEqual({ good: false, beat: 4, off: expect.closeTo(0) });
    // Off the grid it is still in the server's window.
    expect(Math.abs(play.press(3, at(5) + 0.3, 0)!.off)).toBeLessThanOrEqual(0.2);
  });
});

describe('a missed move', () => {
  it('is told once, when its time to be hit is over', () => {
    const play = createLanePlay(song);
    expect(play.missed(at(4) + 0.2, 0)).toEqual([]);
    expect(play.missed(at(4) + 0.21, 0)).toEqual([0]);
    expect(play.missed(at(4) + 0.3, 0)).toEqual([]);
    expect(play.moves(at(4) + BEAT_LATE_SECONDS, 0).filter((move) => move.beat === 4)).toEqual([]);
  });

  it('is none for a hit move, one before he plays, or one long gone when he comes', () => {
    const play = createLanePlay(song);
    play.press(0, at(4), 0);
    expect(play.missed(at(4) + 0.3, 0)).toEqual([]);
    expect(createLanePlay(song).missed(at(8) + 0.3, at(9))).toEqual([]);
    expect(createLanePlay(song).missed(at(20) - 1, 0)).toEqual([]);
  });
});
