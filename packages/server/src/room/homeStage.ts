import {
  CHARACTER_IDS,
  LAST_SECONDS,
  canMeet,
  dropRider,
  joinMetro,
  joinStreet,
  lastWord,
  leaveMetro,
  leaveTrain,
  metroView,
  newMetro,
  newWalkHome,
  phaseAt,
  quitMetro,
  stepMetro,
  stepWalkHome,
  walkView,
  type CharacterId,
  type MetroEffect,
  type SideEffect,
  type WeekCard,
} from '@lodgy/shared';
import type { SideFriend, SideStage } from './sideStage';

// The carriage as a friend walks it: m, m/s and the places they start in.
const CARRIAGE_END = 5.5;
const CARRIAGE_SPEED = 2.2;
const PLACES = [-1.75, 1.75, -3.1, 3.1, -4.45, 4.45];
// s from the cut to the street on the screen of the one cut off, at its longest (reduced motion).
const WHITE_SECONDS = 12;

interface Place {
  x: number;
  yaw: number;
  moving: boolean;
}

// Line 14 and the walk home, side by side: each friend is in the carriage or in a street of his own.
export function createHomeStage(seed: number, friends: readonly SideFriend[], cards: readonly WeekCard[], streetSeed: number): SideStage {
  const players = new Map(friends.map((friend) => [friend.playerId, friend.characterId]));
  const there = CHARACTER_IDS.filter((id) => friends.some((friend) => friend.characterId === id));
  const metro = newMetro({ seed, present: there });
  const home = newWalkHome({ riding: there, seed: streetSeed });
  const places = new Map<CharacterId, Place>();
  const placeOf = (id: CharacterId): Place => {
    let place = places.get(id);
    if (!place) places.set(id, (place = { x: PLACES[CHARACTER_IDS.indexOf(id)]!, yaw: 0, moving: false }));
    return place;
  };
  const pressing = new Set<string>();
  let effects: SideEffect[] = [];
  let over = false;
  // The walk's clock at the last cut.
  let cutAt: number | null = null;
  // The walk's clock when each friend cut off sees his street.
  const seenAt = new Map<CharacterId, number>();
  // The last seconds count for the last one off from when he sees his street.
  const awaitLast = () => {
    if (cutAt !== null && home.endAt !== null) home.endAt = Math.max(home.endAt, cutAt + WHITE_SECONDS + LAST_SECONDS);
  };

  const meets = (id: CharacterId) => canMeet(metro, id, id);

  return {
    kind: 'metro',
    step(dt, inputs) {
      const moves: Partial<Record<CharacterId, number>> = {};
      for (const [playerId, id] of players) {
        const input = inputs.get(playerId);
        const move = Math.max(-1, Math.min(1, input?.moveX ?? 0));
        const down = input?.use === true || input?.interact === true;
        const pressed = down && !pressing.has(playerId);
        if (down) pressing.add(playerId);
        else pressing.delete(playerId);
        if (!meets(id)) {
          moves[id] = move;
          continue;
        }
        // On the way out, the doors have him.
        if (metro.current === id && metro.phase !== 'open') continue;
        const place = placeOf(id);
        place.x = Math.max(-CARRIAGE_END, Math.min(CARRIAGE_END, place.x + move * CARRIAGE_SPEED * dt));
        place.moving = move !== 0;
        place.yaw = (Math.sign(move) * Math.PI) / 2;
        if (pressed) leaveTrain(metro, id);
      }
      const rides: MetroEffect[] = stepMetro(metro, dt);
      stepWalkHome(home, dt, moves);
      // Nobody is taken for idle on a white screen.
      for (const [id, at] of seenAt) if (home.clock <= at) home.walkers[id]!.idle = 0;
      effects = rides;
      for (const effect of rides) {
        if (effect.kind === 'cut') {
          leaveMetro(home, effect.id);
          cutAt = home.clock;
          seenAt.set(effect.id, cutAt + WHITE_SECONDS);
        }
        // The train is empty: nobody else will get off.
        if (effect.kind === 'done') for (const id of [...home.riding]) dropRider(home, id);
      }
      awaitLast();
      if (!over && metro.phase === 'done' && home.endAt !== null && phaseAt(home.clock - home.endAt).phase === 'done') {
        over = true;
        effects.push({ kind: 'over' });
      }
    },
    join(playerId, id) {
      players.set(playerId, id);
      if (home.walkers[id]) return;
      if (joinMetro(metro, id) === 'train') {
        if (!home.riding.includes(id)) home.riding.push(id);
      } else if (home.riding.includes(id)) leaveMetro(home, id);
      else joinStreet(home, id);
      awaitLast();
    },
    leave(playerId) {
      const id = players.get(playerId);
      players.delete(playerId);
      pressing.delete(playerId);
      if (id) quitMetro(metro, id);
    },
    viewFor(playerId) {
      const id = players.get(playerId);
      if (!id) return null;
      if (meets(id)) {
        const card = cards.find((entry) => entry.friend === metro.current);
        return { kind: 'metro', metro: metroView(metro), figures: CHARACTER_IDS.filter(meets).map((other) => ({ id: other, ...placeOf(other) })), ...(card ? { card } : {}) };
      }
      const walk = walkView(home, id);
      return walk ? { kind: 'street', walk, idle: home.walkers[id]!.idle } : null;
    },
    effects: () => effects,
    // The carriage's happenings are for those in it; the one just cut off is told of that and nothing else.
    effectsFor(playerId, happened) {
      const id = players.get(playerId);
      if (!id) return [];
      return happened.filter((effect) => effect.kind !== 'over' && (meets(id) || (effect.kind === 'cut' && effect.id === id)));
    },
    canEmote(playerId) {
      const id = players.get(playerId);
      return id !== undefined && meets(id);
    },
    hears(from, to) {
      const a = players.get(from);
      const b = players.get(to);
      return a !== undefined && b !== undefined && canMeet(metro, a, b);
    },
    speak(playerId, word) {
      const id = players.get(playerId);
      if (id) lastWord(metro, id, word);
    },
    settled: () => metro.phase === 'done',
    dispose() {},
  };
}
