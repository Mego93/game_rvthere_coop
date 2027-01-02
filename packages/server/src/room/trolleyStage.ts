import {
  BACK_DISTANCE,
  LANE_END,
  PLAYER_RADIUS,
  createLaneWorld,
  laneInputOf,
  trolleyView,
  type CharacterId,
  type LaneInput,
  type LaneWorld,
  type Rapier,
  type RunEffect,
  type TrolleyView,
} from '@lodgy/shared';
import type { SideFriend, SideStage } from './sideStage';

export interface TrolleyStage extends SideStage {
  // Tests only.
  debugLane(): LaneWorld;
  viewFor(playerId: string): TrolleyView | null;
}

// The dash through the airport with Luiz on a luggage trolley.
export function createTrolleyStage(rapier: Rapier, seed: number, friends: readonly SideFriend[]): TrolleyStage {
  const who = new Map(friends.map((friend) => [friend.playerId, friend.characterId]));
  // The flight's time is set by how many are there at the start.
  const world = createLaneWorld(rapier, { seed, present: [...who.values()] });
  // Where each friend stood when his player left.
  const stood = new Map<CharacterId, number>();
  let happened: RunEffect[] = [];

  return {
    kind: 'trolley',
    step(_dt, inputs) {
      const lane: Partial<Record<CharacterId, LaneInput>> = {};
      for (const [playerId, id] of who) {
        const input = inputs.get(playerId);
        if (input) lane[id] = laneInputOf(input);
      }
      happened = world.step(lane);
    },
    join(playerId, characterId) {
      who.set(playerId, characterId);
      world.setPresent([...who.values()]);
      const x = stood.get(characterId);
      if (x === undefined) return;
      stood.delete(characterId);
      const near = Math.max(world.run.trolley.x - BACK_DISTANCE, Math.min(world.run.trolley.x + BACK_DISTANCE, x));
      world.place(characterId, Math.max(PLAYER_RADIUS, Math.min(LANE_END - PLAYER_RADIUS, near)));
    },
    leave(playerId) {
      const id = who.get(playerId);
      if (!id) return;
      const friend = world.friend(id);
      if (friend) stood.set(id, friend.x);
      who.delete(playerId);
      world.setPresent([...who.values()]);
    },
    viewFor(playerId) {
      const id = who.get(playerId);
      return id ? trolleyView(world, id) : null;
    },
    effects: () => happened,
    canEmote(playerId) {
      const id = who.get(playerId);
      return id !== undefined && world.friend(id) !== undefined && !world.run.pushers.includes(id);
    },
    dispose: () => world.dispose(),
    debugLane: () => world,
  };
}
