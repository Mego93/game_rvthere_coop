import { type BeatPress, type CharacterId, type InputFields, type LastWord, type LoungeChoice, type Rapier, type SideEffect, type SideKind, type SideView, type WeekCard, type WeekMoment } from '@lodgy/shared';
import { createCarReturnStage } from './carReturnStage';
import { createFlightStage } from './flightStage';
import { createHomeStage } from './homeStage';
import { createLoungeStage } from './loungeStage';
import { createTrolleyStage } from './trolleyStage';

export interface SideFriend {
  playerId: string;
  characterId: CharacterId;
}

// What each kind is built from.
export type SideBuild =
  | { kind: 'trolley' }
  | { kind: 'carReturn'; fuel: number; condition: number }
  | { kind: 'lounge'; suits: readonly CharacterId[] }
  | { kind: 'flight'; moments: readonly WeekMoment[] }
  | { kind: 'metro'; cards: readonly WeekCard[] };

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
  // The lounge's answer to a comment, used at the next step.
  pose?(playerId: string, choice: LoungeChoice, took: number): void;
  // It is not stepped before the games have drawn it.
  readonly waits?: true;
  // What of the happenings this player is told; all of them where absent.
  effectsFor?(playerId: string, happened: readonly SideEffect[]): SideEffect[];
  // Whether what one player says or does reaches another; everything does where absent.
  hears?(from: string, to: string): boolean;
  // A player's emote or line, where a stage takes it for more than talk.
  speak?(playerId: string, word: LastWord): void;
  beat?(playerId: string, press: BeatPress): void;
  // Nobody is left to take part in what the stage is waiting on.
  settled?(): boolean;
  dispose(): void;
}

// The street has no stage of its own: it runs beside the metro, in the same one. Its view sends its seed, so it is not the one the train's order comes from.
export function createSideStage(rapier: Rapier, build: SideBuild, seed: number, friends: readonly SideFriend[], streetSeed = 0): SideStage {
  switch (build.kind) {
    case 'trolley':
      return createTrolleyStage(rapier, seed, friends);
    case 'carReturn':
      return createCarReturnStage({ seed, fuel: build.fuel, condition: build.condition, friends });
    case 'lounge':
      return createLoungeStage({ seed, friends, suits: build.suits });
    case 'flight':
      return createFlightStage(seed, friends, build.moments);
    case 'metro':
      return createHomeStage(seed, friends, build.cards, streetSeed);
  }
}
