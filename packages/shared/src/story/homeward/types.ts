import type { CharacterId } from '../../characters';
import type { Emote } from '../../constants';
import type { FLIGHT_PARTS, LUIZ_THINGS } from './constants';

export const WEEK_DAYS = Object.freeze(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const);
export type WeekDay = (typeof WEEK_DAYS)[number];

// What the week must remember: one thing that happened. `friends` in the order the caption names them.
export interface WeekMoment {
  day: WeekDay;
  kind: MomentKind;
  friends: CharacterId[];
  numbers: Record<string, number>;
}

export type MomentKind =
  | 'golfBest' | 'coffeePaid'
  | 'buggyMedal' | 'outfits' | 'souvenirs'
  | 'tipsPaid' | 'casinoWon' | 'casinoLost'
  | 'longestRun' | 'yells' | 'faints'
  | 'carCost' | 'video' | 'planeOnTime' | 'planeLate';

// The set a picture is drawn with; the general ones fill the gaps.
export type PictureId =
  | 'golf' | 'coffee' | 'buggy' | 'tailor' | 'souk' | 'dinner' | 'casino' | 'massage' | 'yell' | 'faint' | 'carReturn' | 'lounge' | 'boarding'
  | 'road' | 'villa' | 'medina' | 'palms' | 'mountains' | 'sunset';

export interface WeekPicture {
  // Different for each picture of one look back.
  id: string;
  picture: PictureId;
  day: WeekDay | null;
  friends: CharacterId[];
  caption: string;
  // One of the general pictures, not something this group did.
  general: boolean;
}

export type FlightPart = (typeof FLIGHT_PARTS)[number];
export type LuizThing = (typeof LUIZ_THINGS)[number];

export interface FlightView {
  part: FlightPart;
  // s into the part, and left of it.
  t: number;
  left: number;
  done: boolean;
  // Turbulence: things in the air, and which of Luiz's three are held.
  flying: number;
  held: Record<LuizThing, boolean>;
  // The next beat (null once all have passed), what it holds, and the s until it.
  beat: { index: number; thing: LuizThing; in: number } | null;
  // Look back: the pictures (empty before it), which one is shown, and 0..1 through it.
  pictures: WeekPicture[];
  picture: number | null;
  through: number;
  luiz: 'ill' | 'asleep' | 'cured';
  landed: boolean;
}

export type FlightEffect =
  | { kind: 'part'; part: FlightPart }
  | { kind: 'missed'; beat: number; thing: LuizThing; share: number }
  | { kind: 'slipped'; thing: LuizThing }
  | { kind: 'caught'; thing: LuizThing }
  | { kind: 'picture'; index: number }
  | { kind: 'asleep' }
  | { kind: 'woke' }
  | { kind: 'coffee'; line: string }
  | { kind: 'touchdown' }
  | { kind: 'done' };

// What the cards read of a friend besides the moments: the fields of the same names of the week's `FriendState`.
export interface FriendFacts {
  health: number;
  food: number;
  happiness: number;
  tiredness: number;
  cash: number;
  bank: number;
}

export interface WeekCard {
  friend: CharacterId;
  // The row of the titles' table it comes from.
  id: string;
  title: string;
  number: number;
  // Written after the number, one and many: ['time', 'times']; '%' stands against it.
  unit: readonly [string, string];
}

export type LastWord = { kind: 'emote'; emote: Emote } | { kind: 'phrase' | 'chat'; text: string };

// 'walking': one goes out; 'closing': the doors close behind him.
export type MetroPhase = 'ride' | 'open' | 'walking' | 'closing' | 'done';

export interface MetroView {
  phase: MetroPhase;
  // s into the phase; `left` is what is left of the 15 s with the doors open, else 0.
  t: number;
  left: number;
  // The friend whose colour is lit, from the doors' opening to their closing.
  current: CharacterId | null;
  // Aboard, him included until he walks out; in the order of CHARACTER_IDS.
  aboard: CharacterId[];
  // 0 closed .. 1 open, and 0 still .. 1 at full speed.
  doors: number;
  speed: number;
  stopsDone: number;
  stopsTotal: number;
  lastWord: LastWord | null;
  instruments: number;
  taxi: boolean;
}

export type MetroEffect =
  | { kind: 'arrive'; id: CharacterId }
  | { kind: 'out'; id: CharacterId; walked: boolean }
  | { kind: 'cut'; id: CharacterId; aboard: CharacterId[] }
  | { kind: 'instruments'; left: number }
  | { kind: 'done' };
