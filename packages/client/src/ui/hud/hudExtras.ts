import { cashText } from '../story/needsView';
import { compassLabel } from './compass';
import type { HudModel } from './hudModel';

export interface CentreSource {
  timer: string;
  goal: HudModel['goal'];
  story: { day: number; clock: string; night: boolean } | null;
  race: boolean;
}

export function centreText({ timer, goal, story, race }: CentreSource): { clock: string; sub: string; warn: boolean } {
  if (race) return { clock: '', sub: '', warn: false };
  if (!story) return { clock: timer, sub: compassLabel(goal?.distance ?? null), warn: false };
  if (story.night) return { clock: timer, sub: 'Go to bed', warn: true };
  return { clock: timer, sub: `${story.day === 0 ? 'Test day' : `Day ${story.day}`} ${story.clock}`, warn: false };
}

// `cash` is the friend's own in story mode, else null.
export const walletText = (coins: number, cash: number | null): string => (cash === null ? `$${coins}` : cashText(cash));
