import { validMoments } from '../homeward/moments';
import type { WeekMoment } from '../homeward/types';
import type { Week } from '../week';

const sameAbout = (moment: WeekMoment) => (old: WeekMoment): boolean => old.kind === moment.kind && old.friends.length === moment.friends.length && old.friends.every((id) => moment.friends.includes(id));

// The week with what just happened; `replaces` says which earlier moments it makes untrue.
export function withMoment(week: Week, moment: WeekMoment, replaces = sameAbout(moment)): Week {
  return { ...week, moments: [...week.moments.filter((old) => !replaces(old)), ...validMoments([moment])] };
}
