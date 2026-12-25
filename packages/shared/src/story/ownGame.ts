import type { CharacterId } from '../characters';

export interface OwnGamesView {
  // Whole percent per present friend.
  progress: Partial<Record<CharacterId, number>>;
  // Helper to the friend whose game he speeds up.
  helping: Partial<Record<CharacterId, CharacterId>>;
}
