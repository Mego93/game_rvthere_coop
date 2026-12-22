export const GOAL_SECONDS = 5;

// A seated friend always has this hint, so it gives way to news.
const STANDING_HINT = /^\S+ to leave the seat$/;

export function pickMessage(prompt: string | null, toast: string | null, goal: string | null): { prompt: string | null; toast: string | null } {
  const news = toast ?? goal;
  if (prompt !== null && !(news !== null && STANDING_HINT.test(prompt))) return { prompt, toast: null };
  return { prompt: null, toast: news };
}

export function createGoalNotice() {
  let label: string | null = null;
  let since = 0;
  return {
    update(next: string | null, now: number): string | null {
      if (next !== label) {
        label = next;
        since = now;
      }
      return label !== null && now - since < GOAL_SECONDS ? label : null;
    },
  };
}
