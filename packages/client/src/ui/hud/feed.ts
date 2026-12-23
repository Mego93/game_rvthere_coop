import type { EventMessage } from '@lodgy/shared';

export const FEED_LINES = 5;
export const FEED_SECONDS = 5;
export const ENEMY_NAME = 'Thug';

export interface FeedName {
  name: string;
  tone: 'friend' | 'enemy';
}

export interface FeedEntry {
  left: FeedName | null;
  mark: '▸' | '+' | 'down';
  right: FeedName | null;
}

export type FeedLine = FeedEntry & { id: number; at: number };

type Facts = Pick<EventMessage, 'kind' | 'playerId' | 'byId' | 'killed'>;

// The line an event adds, or null: a shot only when it was the last hit.
export function feedEntry(message: Facts, nameOf: (playerId: string) => string | undefined): FeedEntry | null {
  const friend = (id: string | undefined): FeedName | null => {
    const name = id === undefined ? undefined : nameOf(id);
    return name === undefined ? null : { name, tone: 'friend' };
  };
  const enemy: FeedName = { name: ENEMY_NAME, tone: 'enemy' };
  const player = friend(message.playerId);
  if (!player) return null;
  if (message.kind === 'shot') return message.killed ? { left: player, mark: '▸', right: enemy } : null;
  if (message.kind === 'stab') return { left: enemy, mark: '▸', right: player };
  if (message.kind === 'downed') return { left: player, mark: 'down', right: null };
  if (message.kind === 'revive') return { left: friend(message.byId), mark: '+', right: player };
  return null;
}

export function createFeed() {
  let lines: FeedLine[] = [];
  let id = 0;
  return {
    add(message: Facts, nameOf: (playerId: string) => string | undefined, now: number): void {
      const entry = feedEntry(message, nameOf);
      if (!entry) return;
      lines.push({ ...entry, id: ++id, at: now });
      if (lines.length > FEED_LINES) lines.shift();
    },
    lines(now: number): readonly FeedLine[] {
      if (lines.length > 0 && now - lines[0]!.at >= FEED_SECONDS) lines = lines.filter((line) => now - line.at < FEED_SECONDS);
      return lines;
    },
  };
}

export type Feed = ReturnType<typeof createFeed>;
