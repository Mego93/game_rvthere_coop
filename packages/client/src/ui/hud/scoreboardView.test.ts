import type { PlayerSnapshot, TallyMessage } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { boardOpen, createBoardCache, scoreboardView } from './scoreboardView';

const players = [{ playerId: 'p1', name: 'Zed' }, { playerId: 'p2', name: 'Amal' }, { playerId: 'p3', name: 'Badr' }];
const snap = (playerId: string, health: number, downed: number | null = null) => ({ playerId, health, downed }) as PlayerSnapshot;
const tally: TallyMessage['players'] = {
  p1: { knockouts: 3, revives: 1, downs: 0, ping: 0 },
  p2: { knockouts: 1, revives: 0, downs: 2, ping: 41 },
  p3: { knockouts: 3, revives: 0, downs: 0, ping: 7 },
};

describe('step 46: the scoreboard', () => {
  it('has a row per player, sorted by knockouts then name, with the own one marked', () => {
    const view = scoreboardView({ players, snapshot: [snap('p1', 99.4), snap('p2', 0, 12)], tally, localId: 'p2' });
    expect(view.rows.map((row) => row.name)).toEqual(['Badr', 'Zed', 'Amal']);
    expect(view.rows[1]).toEqual({ id: 'p1', name: 'Zed', self: false, health: '99', knockouts: 3, revives: 1, downs: 0, cash: null, ping: '–' });
    expect(view.rows[2]).toMatchObject({ self: true, health: 'down', downs: 2, ping: '41' });
    expect(view.rows[0]!.health).toBe('–');
  });

  it('shows zeros before the first tally, and cash only when there is one per friend', () => {
    const view = scoreboardView({ players, snapshot: [], tally: {}, localId: 'p1', cashOf: (id) => (id === 'p1' ? '120 dh' : null) });
    expect(view.rows.map((row) => [row.name, row.knockouts, row.ping])).toEqual([['Amal', 0, '–'], ['Badr', 0, '–'], ['Zed', 0, '–']]);
    expect(view.showCash).toBe(true);
    expect(view.rows.map((row) => row.cash)).toEqual([null, null, '120 dh']);
    expect(scoreboardView({ players, snapshot: [], tally: {}, localId: 'p1' }).showCash).toBe(false);
  });

  it('lists the goals below, with their marks', () => {
    const goals = [{ id: 'a', label: 'Eat', status: 'done' as const, mark: '✓' }];
    expect(scoreboardView({ players, snapshot: [], tally: {}, localId: 'p1', goals }).goals).toEqual(goals);
    expect(scoreboardView({ players, snapshot: [], tally: {}, localId: 'p1' }).goals).toEqual([]);
  });
});

describe('step 46: when the scoreboard is open and rebuilt', () => {
  it('is open while held or tapped, and shut by a menu or the end of the run, which forget both', () => {
    expect(boardOpen({ held: true, tapped: false }, true)).toEqual({ held: true, tapped: false, open: true });
    expect(boardOpen({ held: false, tapped: true }, true)).toEqual({ held: false, tapped: true, open: true });
    expect(boardOpen({ held: false, tapped: false }, true).open).toBe(false);
    expect(boardOpen({ held: true, tapped: true }, false)).toEqual({ held: false, tapped: false, open: false });
  });
  it('is rebuilt at most four times a second, and at once when opened again', () => {
    let built = 0;
    const cache = createBoardCache(() => ({ n: ++built }));
    const first = cache(true, 10);
    expect(cache(true, 10.2)).toBe(first);
    expect(cache(true, 10.25)).toEqual({ n: 2 });
    expect(cache(false, 10.3)).toBeNull();
    expect(cache(true, 10.3)).toEqual({ n: 3 });
  });
});
