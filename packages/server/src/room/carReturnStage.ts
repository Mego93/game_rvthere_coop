import {
  CHARACTER_IDS,
  inspectionView,
  newInspection,
  rounded,
  stepInspection,
  type CarReturnSideView,
  type CharacterId,
  type InspectionEffect,
} from '@lodgy/shared';
import type { SideFriend, SideStage } from './sideStage';

export interface CarReturnOptions {
  seed: number;
  // Of the Lodgy as it stood in the return bay, 0 to 1.
  fuel: number;
  condition: number;
  friends: readonly SideFriend[];
}

export interface CarReturnStage extends SideStage {
  viewFor(playerId: string): CarReturnSideView | null;
}

// The man from Avide walks round the Lodgy while the friends stand by.
export function createCarReturnStage({ seed, fuel, condition, friends }: CarReturnOptions): CarReturnStage {
  const who = new Map<string, { characterId: CharacterId; place: number }>();
  const join = (playerId: string, characterId: CharacterId) => {
    let place = who.get(playerId)?.place;
    if (place === undefined) {
      const taken = new Set([...who.values()].map((friend) => friend.place));
      for (place = 0; taken.has(place); place++);
    }
    who.set(playerId, { characterId, place });
  };
  for (const friend of friends) join(friend.playerId, friend.characterId);
  const inspection = newInspection({ fuel, health: condition, seed });
  let happened: InspectionEffect[] = [];

  return {
    kind: 'carReturn',
    waits: true,
    step(dt) {
      // The order of the characters, so that the odd dirhams fall the same way whoever reloaded.
      const here = new Set([...who.values()].map((friend) => friend.characterId));
      happened = stepInspection(inspection, dt, CHARACTER_IDS.filter((id) => here.has(id)));
    },
    join,
    leave(playerId) {
      who.delete(playerId);
    },
    viewFor(playerId) {
      if (!who.has(playerId)) return null;
      return rounded<CarReturnSideView>({ kind: 'carReturn', inspection: inspectionView(inspection), friends: [...who.values()].map((friend) => ({ id: friend.characterId, place: friend.place })) });
    },
    effects: () => happened,
    canEmote: (playerId) => who.has(playerId),
    dispose() {},
  };
}
