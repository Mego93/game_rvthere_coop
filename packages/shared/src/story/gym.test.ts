import { describe, expect, it } from 'vitest';
import { countBeat, gymDone, gymGoal, gymTotal, newGym } from './gym';
import type { CharacterId } from '../characters';

const nobody = () => false;
const reps = (gym: ReturnType<typeof newGym>, id: CharacterId, count: number, place: string, from = 0) => {
  for (let i = 0; i < count; i++) expect(countBeat(gym, id, place, from + i * 1.3, nobody)).toBe(true);
};

describe('the gym', () => {
  it('counts a beat only after the beat less the window on both sides', () => {
    const gym = newGym();
    expect(countBeat(gym, 'luiz', 'gym-0', 10, nobody)).toBe(true);
    expect(countBeat(gym, 'luiz', 'gym-0', 10.89, nobody)).toBe(false);
    expect(countBeat(gym, 'luiz', 'gym-0', 10.9, nobody)).toBe(true);
    expect(gym.mine.luiz).toBe(2);
  });

  it('lets no second friend take a held place, and frees it when the holder leaves it or moves on', () => {
    const gym = newGym();
    countBeat(gym, 'luiz', 'gym-0', 0, nobody);
    expect(countBeat(gym, 'huu', 'gym-0', 1, (id) => id === 'luiz')).toBe(false);
    expect(countBeat(gym, 'huu', 'gym-0', 1, nobody)).toBe(true);
    countBeat(gym, 'huu', 'gym-1', 3, nobody);
    expect(countBeat(gym, 'luiz', 'gym-0', 4, () => true)).toBe(true);
  });

  it('wants 20 reps per present friend and 5 from each, keeping reps of friends who left', () => {
    const gym = newGym();
    expect(gymGoal(['luiz', 'huu'])).toBe(40);
    reps(gym, 'luiz', 40, 'gym-0');
    expect(gymTotal(gym)).toBe(40);
    expect(gymDone(gym, ['luiz', 'huu'])).toBe(false);
    reps(gym, 'huu', 4, 'gym-1');
    expect(gymDone(gym, ['luiz', 'huu'])).toBe(false);
    reps(gym, 'huu', 1, 'gym-1', 100);
    expect(gymDone(gym, ['luiz', 'huu'])).toBe(true);
    // Huu leaves: the total wanted falls, his reps stay.
    expect(gymDone(gym, ['luiz'])).toBe(true);
    expect(gymTotal(gym)).toBe(45);
    expect(gymDone(gym, [])).toBe(false);
  });
});
