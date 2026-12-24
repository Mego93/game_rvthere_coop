import type { CharacterId } from '../characters';
import { DINNER_PARTS, TIP_GESTURES } from './constants';

export type DinnerPart = (typeof DINNER_PARTS)[number];
export type TipGesture = (typeof TIP_GESTURES)[number];

export interface DinnerFriendView {
  // Dances accepted, good beats over them, dh paid in tips and tips dodged.
  dances: number;
  good: number;
  paid: number;
  dodged: number;
  // What the friend does to get out of the tip being asked, for all to see.
  gesture?: TipGesture;
}

// The dinner as the clients show it. `left` is in s of the part; `beatStartIn` is s until the first beat, negative once they run.
export interface DinnerView {
  part: DinnerPart;
  left: number;
  wave?: { invited: CharacterId[]; accepted: CharacterId[]; beatStartIn: number; period: number; beats: number };
  // `left` is the time to answer in.
  tip?: { asked: CharacterId[]; gesture: TipGesture; left: number };
  finale?: { beatStartIn: number; period: number; beats: number; level: number };
  friends: Partial<Record<CharacterId, DinnerFriendView>>;
  // Nobody plays Luiz: he is a figure at the table.
  luizGuest: boolean;
  score?: { party: number; purse: number; bonus: number };
}
