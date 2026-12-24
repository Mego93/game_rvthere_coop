import type { SellerSnapshot } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { SELLER_FAR_EVERY, SELLER_SEND_RADIUS, createSellerFeed } from './sellerFeed';

const at = (id: string, x: number, extra: Partial<SellerSnapshot> = {}): SellerSnapshot => ({ id, x, y: 0.72, z: 0, yaw: 0, state: 'walk', ...extra });
const friends = [{ x: 0, z: 0 }];
const ids = (list: SellerSnapshot[]) => list.map((s) => s.id);

describe('the sellers told to the clients', () => {
  test('a full snapshot tells everyone', () => {
    const feed = createSellerFeed();
    expect(ids(feed.next([at('s0', 1), at('w0', 90)], friends, true))).toEqual(['s0', 'w0']);
  });

  test('somebody idle who did not move is not told again', () => {
    const feed = createSellerFeed();
    const still = at('s0', 1, { state: 'stand' });
    feed.next([still], friends, true);
    for (let i = 0; i < 3 * SELLER_FAR_EVERY; i++) expect(feed.next([{ ...still }], friends, false)).toEqual([]);
  });

  test('somebody moving near a friend is told every time', () => {
    const feed = createSellerFeed();
    feed.next([at('w0', 10)], friends, true);
    for (let i = 1; i <= 5; i++) expect(ids(feed.next([at('w0', 10 + i * 0.1)], friends, false))).toEqual(['w0']);
  });

  test('somebody far from every friend is told only now and then, and at once when a friend comes near', () => {
    const feed = createSellerFeed();
    const far = SELLER_SEND_RADIUS + 10;
    feed.next([at('w0', far)], friends, true);
    let told = 0;
    for (let i = 1; i <= 2 * SELLER_FAR_EVERY; i++) told += feed.next([at('w0', far + i * 0.1)], friends, false).length;
    expect(told).toBe(2);
    expect(ids(feed.next([at('w0', far + 5)], [...friends, { x: far, z: 0 }], false))).toEqual(['w0']);
  });

  test('a change of state, of friend or of temper is told at once, however far', () => {
    const feed = createSellerFeed();
    const s = at('s0', 200, { state: 'stand' });
    feed.next([s], friends, true);
    expect(feed.next([{ ...s, state: 'walk', to: 'p1' }], friends, false)).toHaveLength(1);
    expect(feed.next([{ ...s, state: 'walk' }], friends, false)).toHaveLength(1);
    expect(feed.next([{ ...s, state: 'walk', hostile: true }], friends, false)).toHaveLength(1);
  });

  test('a turn on the spot counts as moving', () => {
    const feed = createSellerFeed();
    const s = at('s0', 1, { state: 'offer' });
    feed.next([s], friends, true);
    expect(feed.next([{ ...s, yaw: 1 }], friends, false)).toHaveLength(1);
  });
});
