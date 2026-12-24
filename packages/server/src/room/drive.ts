import { TICK_DT, VEHICLES, type CharacterId, type PlayerSnapshot, type Week, type World } from '@lodgy/shared';
import type { StoryHost } from './story';

// s the whole group lies down before it gets up at the last checkpoint.
const ALL_DOWN_SECONDS = 5;

export interface CrewContext {
  host: StoryHost;
  week: () => Week;
  // The state for the clients changed.
  changed: () => void;
}

// The group on the road in the Lodgy: a first-aid kit each, the week's health, the seats and the checkpoint.
export function createCrew(ctx: CrewContext, world: World) {
  const { host } = ctx;
  // Players whose health is in this world, friends who have had their place, and players still to be seated.
  const synced = new Set<string>();
  const placed = new Set<CharacterId>();
  const kitted = new Set<CharacterId>();
  const toSeat = new Set<string>();
  // The seats of friends whose connection dropped in the car, kept for their return.
  const seats = new Map<CharacterId, string>();
  // Players who held a kit a tick ago, and the world's restarts then.
  let holders = new Set<string>();
  let restarts = world.snapshot().restarts;
  let allDownFor = 0;

  const characterOf = (playerId: string) => host.connected().find((player) => player.playerId === playerId)?.characterId;

  const giveKit = (at: World, playerId: string, id: CharacterId) => {
    if (!kitted.has(id) && at.giveItem(playerId, 'healthKit')) kitted.add(id);
  };

  for (const player of host.connected()) {
    synced.add(player.playerId);
    placed.add(player.characterId);
    giveKit(world, player.playerId, player.characterId);
  }
  world.recordStart();

  return {
    // A friend who joins or reloads: the week's health, his kit, and a free seat of the car.
    welcome(at: World) {
      for (const playerId of toSeat) {
        const taken = new Set(at.snapshot().players.map((entry) => entry.seat));
        const id = characterOf(playerId);
        if (!id) continue;
        // His own seat, else passenger seats first, the wheel last.
        const own = VEHICLES.lodgy.seats.find((seat) => seat.id === seats.get(id));
        const free = [...(own ? [own] : []), ...VEHICLES.lodgy.seats.slice(1), VEHICLES.lodgy.seats[0]!].find((seat) => !taken.has(seat.id));
        if (free) at.debugSeat(playerId, free.id);
        seats.delete(id);
      }
      toSeat.clear();
      for (const player of host.connected()) {
        if (synced.has(player.playerId)) continue;
        synced.add(player.playerId);
        const hurt = at.debugPlayerHealth(player.playerId) - Math.max(1, Math.round(ctx.week().friends[player.characterId].health));
        if (hurt > 0) at.debugHurt(player.playerId, hurt);
        giveKit(at, player.playerId, player.characterId);
        // Seated on the next step, so that the hurt lands first: nobody seated is hurt.
        if (!placed.has(player.characterId)) toSeat.add(player.playerId);
        placed.add(player.characterId);
        ctx.changed();
      }
    },

    // Every tick of the way: the kits a restart takes, and the group that is all down.
    step(at: World): PlayerSnapshot[] {
      const { players: snaps, restarts: now } = at.snapshot();
      // A restart puts back what the last checkpoint recorded, and a friend who joined since is not in it.
      const holding = snaps.filter((snap) => snap.inventory.includes('healthKit')).map((snap) => snap.playerId);
      if (now !== restarts) for (const snap of snaps) if (holders.has(snap.playerId) && !holding.includes(snap.playerId) && at.giveItem(snap.playerId, 'healthKit')) holding.push(snap.playerId);
      restarts = now;
      holders = new Set(holding);
      allDownFor = snaps.length > 0 && snaps.every((snap) => snap.downed !== null) ? allDownFor + TICK_DT : 0;
      // Counted on until the restart shows in the next step, so that nobody's 60 s run out in between.
      if (allDownFor >= ALL_DOWN_SECONDS - 1e-6) at.restartCheckpoint();
      return snaps;
    },

    left(at: World, playerId: string) {
      const id = characterOf(playerId);
      const seat = at.snapshot().players.find((entry) => entry.playerId === playerId)?.seat;
      if (id && seat) {
        seats.set(id, seat);
        placed.delete(id);
      }
      synced.delete(playerId);
      toSeat.delete(playerId);
    },

    // While true, nobody is standing to revive a friend.
    allDown: (): boolean => allDownFor > 0,
  };
}

export type Crew = ReturnType<typeof createCrew>;
