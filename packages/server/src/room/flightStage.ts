import { CHARACTER_IDS, flightBeat, homeFlightView, newHomeFlight, stepHomeFlight, type CharacterId, type HomeFlightEffect, type WeekMoment } from '@lodgy/shared';
import type { SideFriend, SideStage } from './sideStage';

// The flight home: the plane runs itself, the friends in their seats keep Luiz's things from flying.
export function createFlightStage(seed: number, friends: readonly SideFriend[], moments: readonly WeekMoment[]): SideStage {
  const seated = new Map(friends.map((friend) => [friend.playerId, friend.characterId]));
  const present = (): CharacterId[] => CHARACTER_IDS.filter((id) => [...seated.values()].includes(id));
  const flight = newHomeFlight({ seed, moments, present: present() });
  let effects: HomeFlightEffect[] = [];

  return {
    kind: 'flight',
    step(dt) {
      effects = stepHomeFlight(flight, dt, present());
    },
    join(playerId, characterId) {
      seated.set(playerId, characterId);
    },
    leave(playerId) {
      seated.delete(playerId);
    },
    viewFor: (playerId) => (seated.has(playerId) ? { kind: 'flight', present: present(), flight: homeFlightView(flight) } : null),
    effects: () => effects,
    canEmote: (playerId) => seated.has(playerId),
    beat(playerId, press) {
      const id = seated.get(playerId);
      if (id) flightBeat(flight, id, press);
    },
    dispose() {},
  };
}
