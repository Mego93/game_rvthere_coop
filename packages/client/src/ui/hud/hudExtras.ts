import { cashText } from '../story/needsView';
import { compassLabel } from './compass';
import type { HudModel } from './hudModel';

export interface CentreSource {
  timer: string;
  goal: HudModel['goal'];
  story: { day: number; clock: string; night: boolean } | null;
  race: boolean;
  // Story mode away from the villa and the camp.
  outing?: boolean;
  // Friday's morning, when the story's clock stands still.
  still?: boolean;
}

export function centreText({ timer, goal, story, race, outing = false, still = false }: CentreSource): { clock: string; sub: string; warn: boolean } {
  if (race) return { clock: '', sub: '', warn: false };
  if (!story) return { clock: timer, sub: compassLabel(goal?.distance ?? null), warn: false };
  if (story.night) return { clock: timer, sub: 'Go to bed', warn: true };
  const day = still ? '' : `${story.day === 0 ? 'Test day' : `Day ${story.day}`} ${story.clock}`;
  return { clock: timer, sub: [day, outing ? compassLabel(goal?.distance ?? null) : ''].filter(Boolean).join(' · '), warn: false };
}

// `cash` is the friend's own in story mode, else null; `shared` says the crew's coins are spent here too.
export const walletText = (coins: number, cash: number | null, shared = false): string => (cash === null ? `$${coins}` : shared ? `${cashText(cash)} · $${coins}` : cashText(cash));
