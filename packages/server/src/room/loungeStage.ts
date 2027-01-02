import {
  loungeView,
  newLounge,
  rounded,
  stepLounge,
  type CharacterId,
  type Lounge,
  type LoungeChoice,
  type LoungeEffect,
  type LoungeInput,
  type LoungeSideView,
} from '@lodgy/shared';
import type { SideFriend, SideStage } from './sideStage';

export interface LoungeStage extends SideStage {
  // Tests only.
  debugLounge(): Lounge;
  viewFor(playerId: string): LoungeSideView | null;
}

export interface LoungeOptions {
  seed: number;
  friends: readonly SideFriend[];
  // Those the tailor dressed.
  suits: readonly CharacterId[];
}

// The friends film Luiz's videos in the airport lounge.
export function createLoungeStage({ seed, friends, suits }: LoungeOptions): LoungeStage {
  const who = new Map(friends.map((friend) => [friend.playerId, friend.characterId]));
  const lounge = newLounge({ seed, present: [...who.values()], suits });
  const poses = new Map<string, NonNullable<LoungeInput['pose']>>();
  let happened: LoungeEffect[] = [];

  return {
    kind: 'lounge',
    waits: true,
    step(dt, inputs) {
      const own: Partial<Record<CharacterId, LoungeInput>> = {};
      for (const [playerId, id] of who) {
        const input = inputs.get(playerId);
        const pose = poses.get(playerId);
        if (input || pose) own[id] = { move: input?.moveX ?? 0, use: input?.use === true, ...(pose ? { pose } : {}) };
      }
      poses.clear();
      happened = stepLounge(lounge, dt, own, [...who.values()]);
    },
    pose(playerId, choice: LoungeChoice, took) {
      if (who.has(playerId)) poses.set(playerId, { choice, took });
    },
    join(playerId, characterId) {
      who.set(playerId, characterId);
    },
    leave(playerId) {
      who.delete(playerId);
      poses.delete(playerId);
    },
    viewFor(playerId) {
      return who.has(playerId) ? rounded<LoungeSideView>({ kind: 'lounge', lounge: loungeView(lounge) }) : null;
    },
    effects: () => happened,
    canEmote(playerId) {
      const id = who.get(playerId);
      if (!id || lounge.phase === 'slide' || lounge.phase === 'done') return false;
      const view = loungeView(lounge);
      // One who joined while it stood still is not in it yet.
      const role = view.friends.find((friend) => friend.id === id)?.role;
      return role === 'free' || (id === 'luiz' && role !== undefined && !view.luiz.leaning);
    },
    dispose() {},
    debugLounge: () => lounge,
  };
}
