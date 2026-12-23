import { CHARACTER_NAMES, PLAYER_MAX_HEALTH, clamp, defaultAppearance, type Appearance, type CharacterId, type LobbyPlayer, type PlayerSnapshot } from '@lodgy/shared';

export const TEAM_SIDE = 3;

export type TeamSource = Pick<LobbyPlayer, 'playerId' | 'name' | 'colour' | 'connected' | 'appearance'>;

export interface TeamMember {
  id: string;
  name: string;
  colour: string;
  appearance: Appearance;
  // 0..1
  health: number;
  // Whole seconds left while downed.
  downed: number | null;
  self: boolean;
  // Nobody plays them, or their connection is held.
  away: boolean;
}

export interface TeamView {
  left: TeamMember[];
  right: TeamMember[];
}

export function teamView(lobby: readonly TeamSource[], players: readonly PlayerSnapshot[], localId: string, absent: readonly CharacterId[] = []): TeamView {
  const ordered = [...lobby].sort((a, b) => Number(b.playerId === localId) - Number(a.playerId === localId));
  const members: TeamMember[] = ordered.map((info) => {
    const snap = players.find((player) => player.playerId === info.playerId);
    return {
      id: info.playerId,
      name: info.name,
      colour: info.colour,
      appearance: info.appearance,
      health: snap ? clamp(snap.health / PLAYER_MAX_HEALTH, 0, 1) : 1,
      downed: snap && snap.downed !== null ? Math.ceil(snap.downed - 1e-9) : null,
      self: info.playerId === localId,
      away: !info.connected,
    };
  });
  for (const characterId of absent) {
    if (lobby.some((info) => info.appearance.characterId === characterId)) continue;
    members.push({ id: characterId, name: CHARACTER_NAMES[characterId], colour: '', appearance: defaultAppearance(characterId), health: 1, downed: null, self: false, away: true });
  }
  const shown = members.slice(0, 2 * TEAM_SIDE);
  return { left: shown.slice(0, TEAM_SIDE), right: shown.slice(TEAM_SIDE) };
}
