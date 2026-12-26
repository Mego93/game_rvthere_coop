import {
  CHARACTER_NAMES,
  TICK_DT,
  TICK_RATE,
  burn,
  flightBoard,
  flightMissing,
  flightPose,
  flightView,
  grab,
  help,
  leaveBurner,
  newFlight,
  restoreFriend,
  sayPhrase,
  skyOf,
  stashFriend,
  stepFlight,
  takeBurner,
  vec3,
  type CharacterId,
  type Flight,
  type FlightEffect,
  type FlightFriend,
  type FlightMoments,
  type FlightStash,
  type FridayMorning,
  type Garment,
  type StoryStateMessage,
  type World,
} from '@lodgy/shared';
import type { EveningContext } from './story';

export const BALLOON_ID = 'balloon';
export const LOST_LINE = 'Everyone is down in the basket. Friday starts again from the alarm.';
export const LANDED_LINE = 'Down in one piece, and home by 11:00.';
const HUU_PHRASE = 'le mal est fait';

const GARMENT_NAMES: Record<Garment, string> = {
  top: 'top', trousers: 'trousers', jacket: 'jacket', leftShoe: 'left shoe', rightShoe: 'right shoe', sock: 'sock', secondSock: 'other sock', scarf: 'scarf', glove: 'glove',
};

// m over a place at which a friend is set down.
const SET_DOWN = 0.02;
// Twice a second, whether or not anything happened.
const STATE_EVERY = TICK_RATE / 2;

const tenth = (value: number): number => Math.round(value * 10) / 10;
const clamp = (v: number): number => Math.max(0, Math.min(100, v));

export function createFlightRun(ctx: EveningContext, morning: FridayMorning) {
  const { host } = ctx;
  const flight: Flight = newFlight({ missing: flightMissing(morning.missing), late: morning.late, rand: host.random });
  const moments: FlightMoments = { late: morning.late, photo: false, falls: {}, back: [] };
  // Who is held in a place, who left and what the flight had of him, and who is back and to be set down.
  const held = new Set<string>();
  const stashes = new Map<string, FlightStash>();
  const returning: string[] = [];
  let ticks = 0;
  let shown = '';

  const playerOf = (id: CharacterId) => host.connected().find((player) => player.characterId === id)?.playerId;
  const set = (world: World, playerId: string, pos: { x: number; y: number; z: number }) => world.teleportPlayer(playerId, vec3(pos.x, pos.y + SET_DOWN, pos.z));

  const view = (viewer: CharacterId): NonNullable<StoryStateMessage['flight']> => {
    const seen = flightView(flight, viewer);
    for (const friend of Object.values(seen.friends)) {
      friend.left = tenth(friend.left);
      friend.help = Math.round(friend.help * 100) / 100;
    }
    return {
      ...seen,
      left: tenth(seen.left),
      basketY: Math.round(seen.basketY * 1000) / 1000,
      drift: { part: seen.drift.part, t: tenth(seen.drift.t) },
      ...(flight.part === 'board' ? { board: flightBoard(flight) } : {}),
    };
  };

  // What is sent at once when it changes: everything but the times and the heights they move.
  const news = (): string =>
    JSON.stringify(flight.present.map((id) => {
      const { left: _left, basketY: _y, drift: _drift, friends, ...rest } = flightView(flight, id);
      return [rest, Object.values(friends).map(({ left: _l, help: helped, ...friend }) => [friend, helped > 0])];
    }));

  const apply = (world: World, effect: FlightEffect) => {
    const week = ctx.week();
    switch (effect.kind) {
      case 'health': {
        week.friends[effect.id].health = effect.health;
        const playerId = playerOf(effect.id);
        if (playerId) world.setPlayerHealth(playerId, effect.health);
        return;
      }
      case 'happiness':
        week.friends[effect.id].happiness = clamp(week.friends[effect.id].happiness + effect.amount);
        return;
      case 'place': {
        const playerId = playerOf(effect.id);
        if (playerId) set(world, playerId, effect.pos);
        return;
      }
      case 'back':
        moments.back.push({ by: effect.by, owner: effect.owner, garment: effect.garment });
        host.broadcast({ type: 'toast', text: `${CHARACTER_NAMES[effect.owner]} has his ${GARMENT_NAMES[effect.garment]} back` });
        return host.event('cloth', playerOf(effect.by));
      case 'grabbed':
      case 'fall':
        if (effect.kind === 'fall') moments.falls[effect.id] = (moments.falls[effect.id] ?? 0) + 1;
        return host.event('cloth', playerOf(effect.id));
      case 'phrase': {
        const playerId = playerOf(effect.id);
        const said = sayPhrase(week, effect.id, week.clock);
        if (said.ok) ctx.setWeek(said.week);
        if (playerId) host.say(playerId, HUU_PHRASE);
        return;
      }
      case 'horn':
        return host.event('horn');
      case 'burner':
        return host.event('burner', effect.by === 'pilot' ? undefined : playerOf(effect.by));
      case 'photo':
        moments.photo = true;
        return host.event('flash');
    }
  };

  // Those for whom the flight has a place are kept in it.
  const hold = (world: World) => {
    for (const player of host.connected()) {
      const pose = flightPose(flight, player.characterId);
      if (pose) {
        world.pin(player.playerId, { ...pose.pos, yaw: 0 });
        held.add(player.playerId);
      } else if (held.delete(player.playerId)) {
        world.pin(player.playerId, null);
      }
    }
  };

  const act = (playerId: string, does: (id: CharacterId) => unknown) => {
    const id = host.characterOf(playerId);
    if (id) does(id);
  };

  return {
    moments,

    // Before the world steps: the basket and the balloons as the flight has them.
    before(world: World) {
      world.setSky(skyOf(flight));
      for (const playerId of returning.splice(0)) {
        const id = host.characterOf(playerId);
        const stash = stashes.get(playerId);
        stashes.delete(playerId);
        if (!id || !stash) continue;
        const pos = restoreFriend(flight, stash);
        if (pos) set(world, playerId, pos);
        hold(world);
      }
    },

    // After the world stepped.
    after(world: World): 'done' | 'lost' | null {
      const snaps = world.snapshot().players;
      const friends = host.connected().flatMap((player): FlightFriend[] => {
        const snap = snaps.find((entry) => entry.playerId === player.playerId);
        const id = player.characterId;
        return snap ? [{ id, pos: snap.pos, grounded: snap.grounded, health: ctx.week().friends[id].health }] : [];
      });
      const effects = stepFlight(flight, TICK_DT, friends);
      // Let go first, so that a place given now is not undone.
      for (const player of host.connected()) {
        if (!flightPose(flight, player.characterId) && held.delete(player.playerId)) world.pin(player.playerId, null);
      }
      for (const effect of effects) apply(world, effect);
      hold(world);
      ticks += 1;
      const now = news();
      if (now !== shown || ticks % STATE_EVERY === 0) {
        shown = now;
        ctx.changed();
      }
      if (effects.some((effect) => effect.kind === 'lost')) return 'lost';
      return effects.some((effect) => effect.kind === 'done') ? 'done' : null;
    },

    view,

    burner: (playerId: string, take: boolean) => act(playerId, (id) => (take ? takeBurner(flight, id) : leaveBurner(flight, id))),
    burn: (playerId: string, way: 1 | -1) => act(playerId, (id) => burn(flight, id, way)),
    grab: (playerId: string, what: string) => act(playerId, (id) => grab(flight, id, what)),
    help: (playerId: string, other: CharacterId | null) => act(playerId, (id) => help(flight, id, other)),

    left(playerId: string) {
      const id = host.characterOf(playerId);
      const stash = id ? stashFriend(flight, id) : null;
      held.delete(playerId);
      if (stash) stashes.set(playerId, stash);
    },
    returned(playerId: string) {
      if (stashes.has(playerId)) returning.push(playerId);
    },

    // Tests only.
    debug: () => flight,
  };
}

export type FlightRun = ReturnType<typeof createFlightRun>;
