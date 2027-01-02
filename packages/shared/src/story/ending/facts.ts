import { CHARACTER_IDS, type CharacterId } from '../../characters';
import type { FriendFacts } from '../homeward/types';
import type { Week } from '../week';

// What the week knows about each friend, for the cards.
export function friendFacts(week: Week): Record<CharacterId, FriendFacts> {
  return Object.fromEntries(
    CHARACTER_IDS.map((id) => {
      const { health, food, happiness, tiredness, cash, bank } = week.friends[id];
      return [id, { health, food, happiness, tiredness, cash, bank }];
    }),
  ) as Record<CharacterId, FriendFacts>;
}
