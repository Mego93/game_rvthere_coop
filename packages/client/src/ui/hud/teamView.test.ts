import { defaultAppearance, type CharacterId, type PlayerSnapshot } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { teamView, type TeamSource } from './teamView';

const IDS: CharacterId[] = ['sounile', 'rafael', 'nandan', 'alexander', 'luiz', 'huu'];
const lobby = (count: number): TeamSource[] => IDS.slice(0, count).map((characterId, i) => ({ playerId: `p${i + 1}`, name: `N${i + 1}`, colour: '#000000', connected: true, appearance: defaultAppearance(characterId) }));
const snap = (playerId: string, health = 100, downed: number | null = null) => ({ playerId, health, downed }) as PlayerSnapshot;

describe('step 46: the faces at the top', () => {
  it('puts the local friend first, then the others in lobby order, three each side', () => {
    for (let count = 1; count <= 6; count++) {
      const players = lobby(count);
      const view = teamView(players, players.map((p) => snap(p.playerId)), `p${count}`);
      expect(view.left.length).toBe(Math.min(3, count));
      expect(view.right.length).toBe(Math.max(0, count - 3));
      expect(view.left[0]).toMatchObject({ name: `N${count}`, self: true });
      expect([...view.left, ...view.right].slice(1).map((m) => m.name)).toEqual(players.slice(0, -1).map((p) => p.name));
    }
  });

  it('gives the health as a fraction and a downed friend a countdown in whole seconds', () => {
    const view = teamView(lobby(2), [snap('p1', 64), snap('p2', 0, 20.2)], 'p1');
    expect(view.left[0]).toMatchObject({ health: 0.64, downed: null, away: false });
    expect(view.left[1]).toMatchObject({ health: 0, downed: 21 });
  });

  it('draws the friends nobody plays in story mode faint, and a held slot too', () => {
    const players = lobby(2);
    players[1] = { ...players[1]!, connected: false };
    const view = teamView(players, [snap('p1')], 'p1', ['nandan', 'huu']);
    expect([...view.left, ...view.right].map((m) => [m.name, m.away])).toEqual([['N1', false], ['N2', true], ['Nandan', true], ['Huu', true]]);
  });

  it('never shows more than six', () => {
    const view = teamView(lobby(6), [], 'p1', ['huu']);
    expect(view.left.length + view.right.length).toBe(6);
  });
});
