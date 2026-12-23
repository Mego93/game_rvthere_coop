import type { PlayerSnapshot, TallyMessage } from '@lodgy/shared';
import type { GoalRow } from '../story/needsView';
import { ownHealthPoints } from './hudModel';

export interface ScoreRow {
  id: string;
  name: string;
  self: boolean;
  health: string;
  knockouts: number;
  revives: number;
  downs: number;
  cash: string | null;
  ping: string;
}

export interface ScoreboardView {
  rows: ScoreRow[];
  showCash: boolean;
  goals: GoalRow[];
}

export interface ScoreboardSource {
  players: readonly { playerId: string; name: string }[];
  snapshot: readonly PlayerSnapshot[];
  tally: TallyMessage['players'];
  localId: string;
  // Story mode: each friend has their own cash.
  cashOf?: (playerId: string) => string | null;
  goals?: GoalRow[];
}

export function scoreboardView({ players, snapshot, tally, localId, cashOf, goals = [] }: ScoreboardSource): ScoreboardView {
  const rows: ScoreRow[] = players.map(({ playerId, name }) => {
    const snap = snapshot.find((player) => player.playerId === playerId);
    const row = tally[playerId];
    return {
      id: playerId,
      name,
      self: playerId === localId,
      health: !snap ? '–' : snap.downed !== null ? 'down' : String(ownHealthPoints(snap.health)),
      knockouts: row?.knockouts ?? 0,
      revives: row?.revives ?? 0,
      downs: row?.downs ?? 0,
      cash: cashOf?.(playerId) ?? null,
      ping: row && row.ping > 0 ? String(row.ping) : '–',
    };
  });
  rows.sort((a, b) => b.knockouts - a.knockouts || a.name.localeCompare(b.name));
  return { rows, showCash: rows.some((row) => row.cash !== null), goals };
}

const BOARD_REFRESH_SECONDS = 0.25;

// Held or tapped opens it; a menu or the end of the run shuts it and forgets both.
export function boardOpen(input: { held: boolean; tapped: boolean }, inPlay: boolean): { held: boolean; tapped: boolean; open: boolean } {
  const held = inPlay && input.held;
  const tapped = inPlay && input.tapped;
  return { held, tapped, open: held || tapped };
}

// The board's data is gathered a few times a second, not every frame.
export function createBoardCache<T>(build: () => T): (open: boolean, seconds: number) => T | null {
  let cached: { data: T; at: number } | null = null;
  return (open, seconds) => {
    if (!open) cached = null;
    else if (!cached || seconds - cached.at >= BOARD_REFRESH_SECONDS - 1e-9) cached = { data: build(), at: seconds };
    return cached?.data ?? null;
  };
}
