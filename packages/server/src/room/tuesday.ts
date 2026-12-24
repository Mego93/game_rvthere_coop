import {
  ATTENDANT_PARKS_PRICE,
  ATTENDANT_PRICE,
  CLEAN_PARK_HAPPINESS,
  DINNER_ENTER_SECONDS,
  GATE_NOTICE_SECONDS,
  GYM_HEALTH,
  GYM_TIREDNESS,
  PARK_NEAR,
  SUNSET_CLOCK,
  TICK_DT,
  VEHICLES,
  atDoor,
  attendantSignal,
  cleanPark,
  countBeat,
  floatedOut,
  goalDone,
  gymDone,
  gymGoal,
  gymTotal,
  hashSeed,
  knockParking,
  newGym,
  newLost,
  newParking,
  newPool,
  payCashThenBank,
  poolDone,
  quarterHeight,
  roadDistance,
  stayedIn,
  stepLost,
  stepParking,
  stepSwimmer,
  yawOf,
  quatFromAxisAngle,
  vec3,
  AXIS_Y,
  type AttendantSignal,
  type CharacterId,
  type DayDef,
  type DriveView,
  type GoalDef,
  type InputFields,
  type ParkingInput,
  type StoryStateMessage,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import type { StoryHost } from './story';

export const QUARTER_ID = 'quarter';
// s the whole group lies down before it gets up at the last checkpoint.
const ALL_DOWN_SECONDS = 5;
// s between the attendant's waves.
const WAVE_SECONDS = 1.5;

export interface TuesdayContext {
  host: StoryHost;
  week: () => Week;
  setWeek: (week: Week) => void;
  day: () => DayDef;
  // The state for the clients changed.
  changed: () => void;
}

interface Drive {
  parking: ReturnType<typeof newParking>;
  lost: ReturnType<typeof newLost>;
  lastDriver: CharacterId | null;
  signal: AttendantSignal | null;
  waveIn: number;
  waves: number;
  paid: boolean;
  allDownFor: number;
  atDoor: CharacterId[];
  // s before the group goes on, null before the goal is done.
  ending: number | null;
  // Players whose health is in this world, friends who have had their place, and players still to be seated.
  synced: Set<string>;
  placed: Set<CharacterId>;
  kitted: Set<CharacterId>;
  toSeat: Set<string>;
  // The seats of friends whose connection dropped in the car, kept for their return.
  seats: Map<CharacterId, string>;
  // Players who held a kit a tick ago, and the world's restarts then.
  holders: Set<string>;
  restarts: number;
  shown: string;
}

const clamp = (v: number): number => Math.max(0, Math.min(100, v));

// Tuesday: the gym, the pool, the gate and the drive to the restaurant. The director owns the worlds and the day.
export function createTuesday(ctx: TuesdayContext) {
  const { host } = ctx;
  let gym = newGym();
  let pool = newPool();
  // Villa ticks of this director's life: the beat's clock.
  let ticks = 0;
  // Players asking to float, and the friends who are.
  const asking = new Set<string>();
  let floating: CharacterId[] = [];
  const toldFloated = new Set<CharacterId>();
  let leaveIn: number | null = null;
  let drive: Drive | null = null;
  // The group has left the villa today: the gym and the pool are over.
  let gone = false;

  const present = () => host.connected().map((player) => player.characterId);
  const characterOf = (playerId: string) => host.connected().find((player) => player.playerId === playerId)?.characterId;
  const goal = (kind: GoalDef['kind']) => ctx.day().goals.find((entry) => entry.kind === kind);
  const pending = (kind: GoalDef['kind']): GoalDef | undefined => {
    const def = goal(kind);
    return def && ctx.week().goals.some((entry) => entry.id === def.id && entry.status === 'pending') ? def : undefined;
  };
  const toast = (text: string) => host.broadcast({ type: 'toast', text });

  const checkGym = (world: World) => {
    const def = pending('gym');
    if (!def || !gymDone(gym, present())) return;
    const week = goalDone(ctx.week(), def.id, present());
    // The goal can be done once, so the reward is given once; health is the world's.
    const carry = world.carryOut();
    world.applyCarry({
      ...carry,
      players: carry.players.map((entry) => {
        const id = characterOf(entry.id);
        if (!id || entry.health <= 0) return entry;
        const health = clamp(entry.health + GYM_HEALTH);
        week.friends[id].health = health;
        week.friends[id].tiredness = clamp(week.friends[id].tiredness + GYM_TIREDNESS);
        return { ...entry, health };
      }),
    });
    ctx.setWeek(week);
    ctx.changed();
  };

  const stepPool = (world: World, inputs: ReadonlyMap<string, InputFields>) => {
    if (!goal('pool')) return;
    const week = ctx.week();
    const now: CharacterId[] = [];
    const snaps = world.snapshot().players;
    for (const player of host.connected()) {
      const snap = snaps.find((entry) => entry.playerId === player.playerId);
      if (!snap) continue;
      const id = player.characterId;
      const input = inputs.get(player.playerId);
      const moving = input !== undefined && (input.moveX !== 0 || input.moveY !== 0 || input.jump);
      const stayed = stayedIn(pool, id);
      const result = stepSwimmer(pool, id, TICK_DT, { pos: snap.pos, vy: snap.vy, moving, floating: asking.has(player.playerId) && snap.downed === null && snap.seat === null });
      const friend = week.friends[id];
      friend.tiredness = clamp(friend.tiredness + result.tiredness);
      friend.happiness = clamp(friend.happiness + result.happiness);
      if (result.splash) host.broadcast({ type: 'splash', playerId: player.playerId, pos: { ...snap.pos } });
      if (result.floating) now.push(id);
      if (result.splash || stayed !== stayedIn(pool, id)) ctx.changed();
      if (result.floating && !toldFloated.has(id) && floatedOut(pool, id)) {
        toldFloated.add(id);
        host.send(player.playerId, { type: 'toast', text: 'You have had all the good of floating for today' });
      }
    }
    if (now.join() !== floating.join()) ctx.changed();
    floating = now;
    const def = pending('pool');
    if (!def || !poolDone(pool, present())) return;
    const done = goalDone(week, def.id, present());
    done.clock = Math.max(done.clock, SUNSET_CLOCK);
    ctx.setWeek(done);
    ctx.changed();
  };

  const car = (world: World) => world.snapshot().vehicle;

  const parkingInput = (world: World): ParkingInput => {
    const vehicle = car(world);
    const quarter = world.course.quarter!;
    return { car: { pos: vehicle.pos, rot: vehicle.rot }, speed: Math.hypot(vehicle.linvel.x, vehicle.linvel.y, vehicle.linvel.z), bay: quarter.bay, bayYaw: quarter.bayYaw, wheels: VEHICLES.lodgy };
  };

  const giveKit = (world: World, playerId: string, id: CharacterId) => {
    if (!drive!.kitted.has(id) && world.giveItem(playerId, 'healthKit')) drive!.kitted.add(id);
  };

  // A friend who joins or reloads: the week's health, his kit, and a free seat of the car.
  const welcome = (world: World) => {
    const d = drive!;
    for (const playerId of d.toSeat) {
      const taken = new Set(world.snapshot().players.map((entry) => entry.seat));
      const id = characterOf(playerId);
      if (!id) continue;
      // His own seat, else passenger seats first, the wheel last.
      const own = VEHICLES.lodgy.seats.find((seat) => seat.id === d.seats.get(id));
      const free = [...(own ? [own] : []), ...VEHICLES.lodgy.seats.slice(1), VEHICLES.lodgy.seats[0]!].find((seat) => !taken.has(seat.id));
      if (free) world.debugSeat(playerId, free.id);
      d.seats.delete(id);
    }
    d.toSeat.clear();
    for (const player of host.connected()) {
      if (d.synced.has(player.playerId)) continue;
      d.synced.add(player.playerId);
      const hurt = world.debugPlayerHealth(player.playerId) - Math.max(1, Math.round(ctx.week().friends[player.characterId].health));
      if (hurt > 0) world.debugHurt(player.playerId, hurt);
      giveKit(world, player.playerId, player.characterId);
      // Seated on the next step, so that the hurt lands first: nobody seated is hurt.
      if (!d.placed.has(player.characterId)) d.toSeat.add(player.playerId);
      d.placed.add(player.characterId);
      ctx.changed();
    }
  };

  const driverOf = (world: World): CharacterId | null => {
    const snap = world.snapshot().players.find((entry) => entry.seat === 'driver');
    return (snap && characterOf(snap.playerId)) ?? null;
  };

  const driveView = (): DriveView => ({
    help: drive!.lost.help,
    parked: drive!.parking.parked,
    clock: drive!.parking.clock,
    knocks: drive!.parking.knocks,
    offer: drive!.parking.offer && !drive!.parking.byAttendant,
    signal: drive!.signal,
    atDoor: [...drive!.atDoor],
    ending: drive!.ending !== null,
  });

  const charge = (amount: number) => {
    const payer = drive!.lastDriver;
    if (payer && amount > 0) ctx.setWeek(payCashThenBank(ctx.week(), payer, amount));
  };

  const park = (world: World) => {
    const d = drive!;
    const input = parkingInput(world);
    stepParking(d.parking, input, TICK_DT);
    if (d.parking.done && !d.paid) {
      d.paid = true;
      charge(d.parking.byAttendant ? ATTENDANT_PARKS_PRICE : ATTENDANT_PRICE);
      if (cleanPark(d.parking)) {
        const week = ctx.week();
        for (const id of present()) week.friends[id].happiness = clamp(week.friends[id].happiness + CLEAN_PARK_HAPPINESS);
      }
    }
    const near = Math.hypot(input.car.pos.x - input.bay.center.x, input.car.pos.z - input.bay.center.z) <= PARK_NEAR;
    if (d.parking.done || !near) {
      d.signal = null;
      d.waveIn = 0;
      return;
    }
    d.waveIn -= TICK_DT;
    if (d.waveIn > 1e-9) return;
    d.waveIn = WAVE_SECONDS;
    const neighbours = world.course.quarter!.neighbours.map((index) => world.course.walls[index]!);
    d.signal = attendantSignal(input, neighbours, hashSeed(`${host.noun}:${ctx.week().day}`), d.waves);
    d.waves += 1;
  };

  return {
    newDay() {
      gym = newGym();
      pool = newPool();
      toldFloated.clear();
      gone = false;
    },

    // Whatever belonged to the world left behind.
    newWorld() {
      asking.clear();
      floating = [];
      leaveIn = null;
      drive = null;
    },

    // A day reopened after the evening: the gym and the pool are over.
    eveningOver() {
      gone = true;
    },

    left(playerId: string) {
      asking.delete(playerId);
      const id = characterOf(playerId);
      const seat = drive && host.world().snapshot().players.find((entry) => entry.playerId === playerId)?.seat;
      if (id && seat) {
        drive!.seats.set(id, seat);
        drive!.placed.delete(id);
      }
      drive?.synced.delete(playerId);
      drive?.toSeat.delete(playerId);
    },

    // A use of the villa's gate; false on a day whose gate does something else.
    useGate(playerId: string, night: boolean): boolean {
      if (!pending('drive')) return false;
      if (night) return true;
      if (ctx.week().clock < SUNSET_CLOCK) host.send(playerId, { type: 'toast', text: 'The evening starts at sunset' });
      else if (leaveIn === null) {
        leaveIn = GATE_NOTICE_SECONDS;
        toast(`Leaving for dinner in ${GATE_NOTICE_SECONDS} s. Use the gate again to stay.`);
      } else {
        leaveIn = null;
        toast('Staying at the villa for now');
      }
      ctx.changed();
      return true;
    },

    // At the villa, every tick. True when the group leaves for the evening.
    villaStep(world: World, inputs: ReadonlyMap<string, InputFields>, night: boolean): boolean {
      ticks += 1;
      if (!gone) {
        stepPool(world, inputs);
        checkGym(world);
      }
      if (night) leaveIn = null;
      if (leaveIn === null) return false;
      leaveIn -= TICK_DT;
      return leaveIn <= 1e-9;
    },

    beat(world: World, playerId: string, placeId: string): boolean {
      const id = characterOf(playerId);
      if (!id || gone || !goal('gym')) return false;
      const snaps = world.snapshot().players;
      const at = (who: CharacterId, place: string): boolean => {
        const spot = world.course.spots?.find((entry) => entry.id === place && entry.kind === 'gym');
        const holder = host.connected().find((player) => player.characterId === who);
        const snap = snaps.find((entry) => entry.playerId === holder?.playerId);
        return !!spot && !!snap && snap.downed === null && snap.seat === null && Math.hypot(snap.pos.x - spot.pos.x, snap.pos.z - spot.pos.z) <= spot.radius + 1e-6;
      };
      if (!at(id, placeId) || !countBeat(gym, id, placeId, ticks * TICK_DT, (holder) => at(holder, gym.places[holder]!))) return false;
      ctx.changed();
      checkGym(world);
      return true;
    },

    float(playerId: string, on: boolean) {
      if (on) asking.add(playerId);
      else asking.delete(playerId);
    },

    // The quarter is built and every friend is in it: kits, and the record that a restart goes back to.
    arrive(world: World) {
      gone = true;
      drive = {
        parking: newParking(), lost: newLost(), lastDriver: null, signal: null, waveIn: 0, waves: 0, paid: false, allDownFor: 0, atDoor: [], ending: null,
        synced: new Set(), placed: new Set(), kitted: new Set(), toSeat: new Set(), seats: new Map(), holders: new Set(), restarts: world.snapshot().restarts, shown: '',
      };
      for (const player of host.connected()) {
        drive.synced.add(player.playerId);
        drive.placed.add(player.characterId);
        giveKit(world, player.playerId, player.characterId);
      }
      world.recordStart();
    },

    // In the quarter, every tick. True when the evening is over.
    driveStep(world: World, events: readonly WorldEvent[]): boolean {
      const d = drive!;
      welcome(world);
      if (d.ending !== null) {
        d.ending -= TICK_DT;
        return d.ending <= 1e-9;
      }
      const { players: snaps, restarts } = world.snapshot();
      // A restart puts back what the last checkpoint recorded, and a friend who joined since is not in it.
      const holding = snaps.filter((snap) => snap.inventory.includes('healthKit')).map((snap) => snap.playerId);
      if (restarts !== d.restarts) for (const snap of snaps) if (d.holders.has(snap.playerId) && !holding.includes(snap.playerId) && world.giveItem(snap.playerId, 'healthKit')) holding.push(snap.playerId);
      d.restarts = restarts;
      d.holders = new Set(holding);
      d.lastDriver = driverOf(world) ?? d.lastDriver;
      for (const event of events) if (event.kind === 'knock') charge(knockParking(d.parking));
      d.allDownFor = snaps.length > 0 && snaps.every((snap) => snap.downed !== null) ? d.allDownFor + TICK_DT : 0;
      if (d.allDownFor >= ALL_DOWN_SECONDS - 1e-6) {
        // Counted on until the restart shows in the next step, so that nobody's 60 s run out in between.
        world.restartCheckpoint();
      }
      park(world);
      const vehicle = car(world);
      stepLost(d.lost, roadDistance(vehicle.pos.x, vehicle.pos.z), TICK_DT, present().length);
      d.atDoor = atDoor(world.course.quarter!.door, snaps.flatMap((snap) => {
        const id = characterOf(snap.playerId);
        return id ? [{ id, pos: snap.pos, seat: snap.seat, downed: snap.downed }] : [];
      }));
      const def = pending('drive');
      if (def && d.parking.parked && present().length > 0 && present().every((id) => d.atDoor.includes(id))) {
        ctx.setWeek(goalDone(ctx.week(), def.id, present()));
        d.ending = DINNER_ENTER_SECONDS;
        d.signal = null;
      }
      const shown = JSON.stringify({ ...driveView(), clock: null });
      if (shown !== d.shown) {
        d.shown = shown;
        ctx.changed();
      }
      return false;
    },

    // While true, a friend down too long does not lose the day: nobody is standing to revive him, or the evening is over.
    holdsLoss: (): boolean => drive !== null && (drive.ending !== null || drive.allDownFor > 0),

    // Tuesday's part of the story state; `home` is at the villa.
    view(home: boolean, night: boolean): Pick<StoryStateMessage, 'gym' | 'pool' | 'sunset' | 'gateOpen' | 'leavingIn' | 'drive'> {
      if (drive) return { drive: driveView() };
      if (!home || gone) return {};
      const friends = present();
      const sunset = !night && goal('drive') !== undefined && ctx.week().clock >= SUNSET_CLOCK;
      return {
        ...(goal('gym') ? { gym: { done: gymTotal(gym), goal: gymGoal(friends), mine: Object.fromEntries(friends.map((id) => [id, gym.mine[id] ?? 0])) } } : {}),
        ...(goal('pool') ? { pool: { stayed: friends.filter((id) => stayedIn(pool, id)), floating: [...floating] } } : {}),
        ...(sunset ? { sunset: true as const } : {}),
        ...(sunset && pending('drive') ? { gateOpen: true as const } : {}),
        ...(leaveIn !== null ? { leavingIn: Math.ceil(leaveIn - 1e-6) } : {}),
      };
    },

    // The driver takes the offer: the attendant puts the car in the space.
    attendantParks(world: World, playerId: string): boolean {
      if (!drive || drive.ending !== null || !drive.parking.offer || drive.parking.byAttendant) return false;
      if (world.snapshot().players.find((entry) => entry.playerId === playerId)?.seat !== 'driver') return false;
      const { bay, bayYaw } = world.course.quarter!;
      // He leaves it pointing the way it came, whichever way along the kerb is nearer.
      const turned = Math.cos(yawOf(car(world).rot) - bayYaw) < 0;
      world.parkVehicle({ pos: vec3(bay.center.x, quarterHeight(bay.center.z), bay.center.z), rot: quatFromAxisAngle(AXIS_Y, turned ? bayYaw + Math.PI : bayYaw) });
      drive.parking.byAttendant = true;
      drive.lastDriver = characterOf(playerId) ?? drive.lastDriver;
      ctx.changed();
      return true;
    },
  };
}
