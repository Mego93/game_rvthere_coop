import { type CharacterId, type InputFields, type Rapier, type SideEffect, type SideKind, type SideView } from '@lodgy/shared';
import { createTrolleyStage } from './trolleyStage';

export interface SideFriend {
  playerId: string;
  characterId: CharacterId;
}

// A place seen from the side. The room holds one instead of a world and does not know which.
export interface SideStage {
  readonly kind: SideKind;
  step(dt: number, inputs: ReadonlyMap<string, InputFields>): void;
  join(playerId: string, characterId: CharacterId): void;
  leave(playerId: string): void;
  // What this player is shown; null for one who is not in it.
  viewFor(playerId: string): SideView | null;
  // What happened in the last step.
  effects(): readonly SideEffect[];
  canEmote(playerId: string): boolean;
  dispose(): void;
}

export function createSideStage(rapier: Rapier, kind: SideKind, seed: number, friends: readonly SideFriend[]): SideStage {
  switch (kind) {
    case 'trolley':
      return createTrolleyStage(rapier, seed, friends);
    default:
      throw new Error(`no stage of kind ${kind}`);
  }
}
