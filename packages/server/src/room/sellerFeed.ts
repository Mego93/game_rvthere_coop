import type { SellerSnapshot } from '@lodgy/shared';

// m from every friend past which a person is told only now and then; the client draws nobody past 38 m of its camera.
export const SELLER_SEND_RADIUS = 45;
// Snapshots between two tellings of somebody far (2 Hz).
export const SELLER_FAR_EVERY = 10;

export interface SellerFeed {
  // Who to put in this snapshot; `full` tells everyone.
  next(all: readonly SellerSnapshot[], friends: readonly { x: number; z: number }[], full: boolean): SellerSnapshot[];
}

export function createSellerFeed(): SellerFeed {
  const told = new Map<string, SellerSnapshot>();
  let calls = 0;
  return {
    next(all, friends, full) {
      calls += 1;
      if (full) told.clear();
      const out = all.filter((now) => {
        const last = told.get(now.id);
        if (!last || last.state !== now.state || last.to !== now.to || last.hostile !== now.hostile) return true;
        if (last.x === now.x && last.y === now.y && last.z === now.z && last.yaw === now.yaw) return false;
        return calls % SELLER_FAR_EVERY === 0 || friends.some((friend) => Math.hypot(friend.x - now.x, friend.z - now.z) <= SELLER_SEND_RADIUS);
      });
      for (const entry of out) told.set(entry.id, entry);
      return out;
    },
  };
}
