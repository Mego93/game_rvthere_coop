import {
  CHARACTER_IDS,
  canMeet,
  closeMetro,
  createNoteGate,
  enterStreet,
  hearsHuu,
  joinMetro,
  lastWord,
  leaveStreet,
  leaveTrain,
  metroView,
  newMetro,
  newWalkHome,
  quitMetro,
  stepMetro,
  stepWalkHome,
  walkView,
  type CharacterId,
  type StreetInput,
  type MetroEffect,
  type PianoNote,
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
  const home = newWalkHome();
  // Still on the train, or gone from it without having got off.
  const riding = new Set<CharacterId>(there);
  const gate = createNoteGate();
  // A strike has passed since the last step.
  let played = false;
  const places = new Map<CharacterId, Place>();
  const placeOf = (id: CharacterId): Place => {
    let place = places.get(id);
    if (!place) places.set(id, (place = { x: PLACES[CHARACTER_IDS.indexOf(id)]!, yaw: 0, moving: false }));
    return place;
  };
  const pressing = new Set<string>();
  let effects: SideEffect[] = [];
  let over = false;
  // s since the stage began, and when each friend cut off sees his street.
  let clock = 0;
  let cutAt = 0;
  const seenAt = new Map<CharacterId, number>();
  // The last seconds count for the last one off from when he sees his street.
  const closeIfEmpty = () => {
    if (riding.size > 0 || home.left !== null) return;
    closeMetro(home);
    home.left! += Math.max(0, cutAt - clock);
  };
  const cutOff = (id: CharacterId) => {
    riding.delete(id);
    enterStreet(home, id);
  };

  const meets = (id: CharacterId) => canMeet(metro, id, id);

  return {
    kind: 'metro',
    step(dt, inputs) {
      const moves: Partial<Record<CharacterId, StreetInput>> = {};
      for (const [playerId, id] of players) {
        const input = inputs.get(playerId);
        const move = Math.max(-1, Math.min(1, input?.moveX ?? 0));
        const down = input?.use === true || input?.interact === true;
        const pressed = down && !pressing.has(playerId);
        if (down) pressing.add(playerId);
        else pressing.delete(playerId);
        if (!meets(id)) {
          moves[id] = { move, use: down, played: id === 'huu' && played };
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
      clock += dt;
      // Nobody is taken for idle on a white screen.
      for (const [id, at] of seenAt) {
        const friend = home.friends[id];
        if (friend && clock <= at) friend.idle = 0;
      }
      stepWalkHome(home, dt, moves);
      played = false;
      effects = rides;
      for (const effect of rides) {
        if (effect.kind === 'cut') {
          cutAt = clock + WHITE_SECONDS;
          seenAt.set(effect.id, cutAt);
          cutOff(effect.id);
        }
        // The train is empty: nobody else will get off.
        if (effect.kind === 'done') riding.clear();
      }
      closeIfEmpty();
      if (!over && metro.phase === 'done' && home.done) {
        over = true;
        effects.push({ kind: 'over' });
      }
    },
    join(playerId, id) {
      players.set(playerId, id);
      if (home.friends[id]) return enterStreet(home, id);
      if (joinMetro(metro, id) === 'train') riding.add(id);
      else cutOff(id);
      closeIfEmpty();
    },
    leave(playerId) {
      const id = players.get(playerId);
      players.delete(playerId);
      pressing.delete(playerId);
      if (!id) return;
      quitMetro(metro, id);
      leaveStreet(home, id);
    },
    viewFor(playerId) {
      const id = players.get(playerId);
      if (!id) return null;
      if (meets(id)) {
        const card = cards.find((entry) => entry.friend === metro.current);
        return { kind: 'metro', metro: metroView(metro), figures: CHARACTER_IDS.filter(meets).map((other) => ({ id: other, ...placeOf(other) })), ...(card ? { card } : {}) };
      }
      const walk = walkView(home, id);
      return walk ? { kind: 'street', walk, idle: home.friends[id]!.idle, seed: streetSeed } : null;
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
    note(playerId, note, now) {
      if (players.get(playerId) !== 'huu') return [];
      const strike = note.strength > 0;
      // The release of what passed always goes, or the note would hang.
      if (strike && !walkView(home, 'huu')?.canPlay) return [];
      if (!gate.accept(note, now)) return [];
      played ||= strike;
      return [...players].filter(([, id]) => hearsHuu(home, id)).map(([other]) => other);
    },
    settled: () => metro.phase === 'done',
    dispose() {},
  };
}
