import { type BeatPress, type CharacterId, type InputFields, type LastWord, type PianoNote, type Rapier, type SideEffect, type SideKind, type SideView, type WeekCard, type WeekMoment } from '@lodgy/shared';
import { createFlightStage } from './flightStage';
import { createHomeStage } from './homeStage';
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
  // What of the happenings this player is told; all of them where absent.
  effectsFor?(playerId: string, happened: readonly SideEffect[]): SideEffect[];
  // Whether what one player says or does reaches another; everything does where absent.
  hears?(from: string, to: string): boolean;
  // A player's emote or line, where a stage takes it for more than talk.
  speak?(playerId: string, word: LastWord): void;
  beat?(playerId: string, press: BeatPress): void;
  // Notes a player sends at `at`: those that pass and the players who hear them; null when none does.
  play?(playerId: string, notes: readonly PianoNote[], at: number, paused?: boolean): { notes: PianoNote[]; to: string[] } | null;
  // Nobody is left to take part in what the stage is waiting on.
  settled?(): boolean;
  dispose(): void;
}

// What the week brings to a stage of its ending.
export interface SideWeek {
  moments: readonly WeekMoment[];
  cards: readonly WeekCard[];
  // The street's view sends its seed, so it is not the one the train's order comes from.
  streetSeed: number;
}

// The street has no stage of its own: it runs beside the metro, in the same one.
export function createSideStage(rapier: Rapier, kind: Exclude<SideKind, 'street'>, seed: number, friends: readonly SideFriend[], week: SideWeek = { moments: [], cards: [], streetSeed: 0 }): SideStage {
  switch (kind) {
    case 'trolley':
      return createTrolleyStage(rapier, seed, friends);
    case 'flight':
      return createFlightStage(seed, friends, week.moments);
    case 'metro':
      return createHomeStage(seed, friends, week.cards, week.streetSeed);
  }
}
