import { SONG_BEAT_SECONDS, type Lane } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { LANE_COLOURS, elbowAt, handAt, strokeAt } from './riadActing';

const beat = (n: number) => n * SONG_BEAT_SECONDS;
const LANES: Lane[] = [0, 1, 2, 3];
const at = (lane: Lane, u: number, side: -1 | 1 = 1) => handAt(lane, u, side);

describe('the four moves', () => {
  test('every hand is on the back at its beat, and off the beat it is somewhere else', () => {
    for (const lane of LANES) {
      for (const side of [-1, 1] as const) {
        expect(at(lane, 0, side).y).toBeLessThanOrEqual(0.03);
        const away = at(lane, -0.2, side);
        expect(away.distanceTo(at(lane, 0, side))).toBeGreaterThan(0.1);
      }
    }
  });

  test('the four are unlike each other', () => {
    // The chop comes from high up, the press from straight above with the hands together, the stretch pulls apart.
    expect(at(1, -0.18).y).toBeGreaterThan(0.4);
    expect(Math.abs(at(2, -0.3).z)).toBeLessThan(0.1);
    expect(at(2, 0.1).y).toBeLessThanOrEqual(0);
    expect(at(3, 0.22).z - at(3, 0.22, -1).z).toBeGreaterThan(0.7);
    expect(Math.abs(at(3, -0.2).z - at(3, -0.2, -1).z)).toBeLessThan(0.2);
    expect(Math.max(...[-0.3, -0.2, -0.1, 0, 0.1].map((u) => at(0, u).y))).toBeLessThan(0.25);
    expect(new Set(LANE_COLOURS).size).toBe(4);
  });

  test('a hand never jumps from one moment to the next', () => {
    for (const lane of LANES) for (let u = -0.35; u < 0.3; u += 0.02) expect(at(lane, u + 0.02).distanceTo(at(lane, u))).toBeLessThan(0.2);
  });
});

describe('the stroke of a moment', () => {
  const song = [{ beat: 8, lane: 1 as const }, { beat: 10, lane: 3 as const }, { beat: 10, lane: 0 as const }];

  test('both hands make a single move; a pair takes one hand each', () => {
    expect(strokeAt(song, beat(8))).toEqual({ lanes: [1, 1], u: 0 });
    expect(strokeAt(song, beat(10) - 0.1)).toEqual({ lanes: [0, 3], u: expect.closeTo(-0.1) });
  });

  test('nothing far from any move, in the breath or out of the song', () => {
    expect(strokeAt(song, beat(4))).toBeNull();
    expect(strokeAt(song, beat(14))).toBeNull();
    expect(strokeAt(song, null)).toBeNull();
  });

  test('between two moves the hands get ready for the next before its beat', () => {
    const near = [{ beat: 8, lane: 1 as const }, { beat: 9, lane: 2 as const }];
    expect(strokeAt(near, beat(8) + 0.15)!.lanes).toEqual([1, 1]);
    expect(strokeAt(near, beat(9) - 0.3)!.lanes).toEqual([2, 2]);
  });
});

describe('the elbow', () => {
  test('lies the right length from shoulder and hand, on the side asked for', () => {
    const [shoulder, hand, pole] = [new THREE.Vector3(0, 1.4, 0), new THREE.Vector3(0.4, 1.05, 0), new THREE.Vector3(0, 0, 1)];
    const elbow = elbowAt(shoulder, hand, 0.3, 0.3, pole);
    expect(elbow.distanceTo(shoulder)).toBeCloseTo(0.3);
    expect(elbow.distanceTo(hand)).toBeCloseTo(0.3);
    expect(elbow.z).toBeGreaterThan(0);
  });

  test('a hand out of reach leaves the arm straight toward it', () => {
    const elbow = elbowAt(new THREE.Vector3(), new THREE.Vector3(2, 0, 0), 0.3, 0.3, new THREE.Vector3(0, 1, 0));
    expect(elbow.x).toBeCloseTo(0.3);
    expect(elbow.y).toBeCloseTo(0);
  });
});
