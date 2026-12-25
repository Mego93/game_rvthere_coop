import {
  LIGHTNING_SECONDS,
  PUDDLE_SPEED,
  STORM_CLEAN_HAPPINESS,
  THUNDER_SECONDS,
  TICK_DT,
  TICK_RATE,
  VEHICLES,
  goalDone,
  insideBox,
  newWindscreen,
  stepWindscreen,
  windscreenView,
  type CharacterId,
  type InputFields,
  type WindscreenView,
  type World,
} from '@lodgy/shared';
import type { EveningContext } from './story';

export const STORM_ID = 'storm-home';
// Ticks between two tellings of the windscreen: five a second at most.
const SHOWN_EVERY_TICKS = TICK_RATE / 5;

const between = (range: { min: number; max: number }, random: () => number) => range.min + random() * (range.max - range.min);

// The way home: everyone stays in the car, the glass steams over and the passengers wipe it.
export function createStorm(ctx: EveningContext) {
  const { host } = ctx;
  let glass = newWindscreen();
  // Players whose health is in this world, players to be seated next step and the seat each friend has.
  const synced = new Set<string>();
  const toSeat = new Set<string>();
  const seats = new Map<CharacterId, string>();
  let restarts = 0;
  let inPuddle = false;
  let lightning = 0;
  let thunder: number | null = null;
  let shown = '';
  let sinceShown = 0;

  const present = (): CharacterId[] => host.connected().map((player) => player.characterId);
  const snapsOf = (world: World) => world.snapshot().players;

  // His own seat if free, else the first free one of `order`.
  const sit = (world: World, playerId: string, id: CharacterId, order: typeof VEHICLES.lodgy.seats) => {
    const taken = new Set(snapsOf(world).map((entry) => entry.seat));
    const own = order.find((seat) => seat.id === seats.get(id));
    const free = [...(own ? [own] : []), ...order].find((seat) => !taken.has(seat.id));
    if (free) world.debugSeat(playerId, free.id);
  };

  // A friend who joins or reloads: the week's health, then a seat, passenger seats first and the wheel last.
  const welcome = (world: World) => {
    const passengersFirst = [...VEHICLES.lodgy.seats.slice(1), VEHICLES.lodgy.seats[0]!];
    for (const player of host.connected()) if (toSeat.has(player.playerId)) sit(world, player.playerId, player.characterId, passengersFirst);
    toSeat.clear();
    for (const player of host.connected()) {
      if (synced.has(player.playerId)) continue;
      synced.add(player.playerId);
      const hurt = world.debugPlayerHealth(player.playerId) - Math.max(1, Math.round(ctx.week().friends[player.characterId].health));
      // Seated on the next step, so that the hurt lands first: nobody seated is hurt.
      if (hurt > 0) world.debugHurt(player.playerId, hurt);
      toSeat.add(player.playerId);
    }
  };

  // A checkpoint restart or skip stands everyone beside the car: back in their seats, the driver's first.
  const reseat = (world: World) => {
    const snaps = snapsOf(world);
    const lost: { playerId: string; characterId: CharacterId }[] = [];
    for (const player of host.connected()) {
      if (!synced.has(player.playerId) || toSeat.has(player.playerId)) continue;
      const seat = snaps.find((entry) => entry.playerId === player.playerId)?.seat;
      if (seat) seats.set(player.characterId, seat);
      else lost.push(player);
    }
    const rank = (id: CharacterId) => (seats.get(id) === 'driver' ? 0 : seats.has(id) ? 1 : 2);
    for (const player of lost.sort((a, b) => rank(a.characterId) - rank(b.characterId))) sit(world, player.playerId, player.characterId, VEHICLES.lodgy.seats);
  };

  // With the wheel left, the car stops and the first passenger in join order takes it.
  const takeWheel = (world: World) => {
    const snaps = snapsOf(world);
    if (snaps.some((entry) => entry.seat === 'driver')) return;
    const next = host.connected().find((player) => snaps.some((entry) => entry.playerId === player.playerId && entry.seat !== null));
    if (!next) return;
    world.debugSeat(next.playerId, 'driver');
    world.stopVehicle();
  };

  return {
    // `from` is the seat each friend came in.
    begin(world: World, from: ReadonlyMap<CharacterId, string>) {
      glass = newWindscreen();
      synced.clear();
      toSeat.clear();
      seats.clear();
      for (const [id, seat] of from) seats.set(id, seat);
      inPuddle = false;
      thunder = null;
      lightning = between(LIGHTNING_SECONDS, host.random);
      shown = '';
      sinceShown = 0;
      // Who has a seat of his own sits first, so that nobody else takes it.
      const order = [...host.connected()].sort((a, b) => Number(!seats.has(a.characterId)) - Number(!seats.has(b.characterId)));
      for (const player of order) {
        synced.add(player.playerId);
        sit(world, player.playerId, player.characterId, VEHICLES.lodgy.seats);
      }
      world.recordStart();
      restarts = world.snapshot().restarts;
    },

    left(world: World, playerId: string) {
      const id = host.characterOf(playerId);
      const seat = snapsOf(world).find((entry) => entry.playerId === playerId)?.seat;
      if (id && seat) seats.set(id, seat);
      synced.delete(playerId);
      toSeat.delete(playerId);
    },

    // Every tick on the road. True at the villa's gate.
    step(world: World, inputs: ReadonlyMap<string, InputFields>): boolean {
      welcome(world);
      reseat(world);
      takeWheel(world);
      const snaps = snapsOf(world);
      let driver: CharacterId | null = null;
      let passengers = 0;
      const wiping: CharacterId[] = [];
      for (const player of host.connected()) {
        const seat = snaps.find((entry) => entry.playerId === player.playerId)?.seat;
        if (!seat) continue;
        const using = inputs.get(player.playerId)?.use === true;
        if (seat === 'driver') driver = using ? player.characterId : null;
        else {
          passengers += 1;
          if (using) wiping.push(player.characterId);
        }
      }
      const vehicle = world.snapshot().vehicle;
      const wet = (world.course.puddles ?? []).some((puddle) => insideBox(vehicle.pos, puddle));
      const splash = wet && !inPuddle && Math.hypot(vehicle.linvel.x, vehicle.linvel.z) > PUDDLE_SPEED;
      inPuddle = wet;
      stepWindscreen(glass, { passengers, driverWiping: driver, wiping, puddle: splash }, TICK_DT);

      lightning -= TICK_DT;
      if (lightning <= 0) {
        host.event('lightning');
        lightning = between(LIGHTNING_SECONDS, host.random);
        thunder = between(THUNDER_SECONDS, host.random);
      }
      if (thunder !== null && (thunder -= TICK_DT) <= 0) {
        host.event('thunder');
        thunder = null;
      }

      sinceShown += 1;
      const view = JSON.stringify(windscreenView(glass));
      if (view !== shown && sinceShown >= SHOWN_EVERY_TICKS) {
        shown = view;
        sinceShown = 0;
        ctx.changed();
      }

      if (!insideBox(vehicle.pos, world.course.finish)) return false;
      const goal = ctx.day().goals.find((entry) => entry.kind === 'storm');
      if (goal) ctx.setWeek(goalDone(ctx.week(), goal.id, present()));
      if (world.snapshot().restarts === restarts) for (const id of present()) ctx.week().friends[id].happiness = Math.min(100, ctx.week().friends[id].happiness + STORM_CLEAN_HAPPINESS);
      return true;
    },

    view: (): WindscreenView => windscreenView(glass),
  };
}
