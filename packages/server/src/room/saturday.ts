import {
  BAY_SPEED,
  BAY_STILL_SECONDS,
  CASE_HANDS,
  CASE_LOAD_REACH,
  CASE_SPOTS,
  CASE_TAKE_REACH,
  CHARACTER_IDS,
  CHARACTER_NAMES,
  GATE_NOTICE_SECONDS,
  SATURDAY_LEAVE_SECONDS,
  SATURDAY_WARN_SECONDS,
  SOON_SECONDS,
  TICK_DT,
  VEHICLES,
  dropCase,
  goalDone,
  inBay,
  joinCase,
  leaveCase,
  loadCase,
  newPacking,
  packingDone,
  packingView,
  returnBay,
  rotate,
  takeCase,
  vec3,
  type CharacterId,
  type DayDef,
  type GoalDef,
  type GoalState,
  type InputFields,
  type Packing,
  type PlayerSnapshot,
  type StoryStateMessage,
  type Vec3,
  type Week,
  type World,
} from '@lodgy/shared';
import { createCrew, type Crew, type CrewContext } from './drive';

export interface CarResult {
  // Of the Lodgy as it stands in the return bay, 0 to 1.
  fuel: number;
  condition: number;
}

export interface SaturdayContext extends CrewContext {
  setWeek: (week: Week) => void;
  day: () => DayDef;
  // The car stands in the return bay: the car return takes over from here.
  arrived: (result: CarResult) => void;
}

interface Trip {
  crew: Crew;
  // s the car has stood in the bay, and s before the group goes back (null before it has arrived).
  still: number;
  soon: number | null;
}

const PLANE_LINE = 'The flight is coming soon';
// m above or below a friend's feet his suitcase can still be reached.
const REACH_HEIGHT = 1.5;

// Saturday: the suitcases, the gate and the drive to the airport. The director owns the worlds and the day.
export function createSaturday(ctx: SaturdayContext) {
  const { host } = ctx;
  let packing: Packing | null = null;
  // The friends whose suitcases are looked after as present.
  const here = new Set<CharacterId>();
  const used = new Set<string>();
  // s of running time at the villa, and s before the gate's warning is over.
  let ran = 0;
  let warned = false;
  let leaveIn: number | null = null;
  let gone = false;
  let boarding = false;
  let trip: Trip | null = null;
  let car: CarResult | null = null;

  const present = () => host.connected().map((player) => player.characterId);
  const characterOf = (playerId: string) => host.connected().find((player) => player.playerId === playerId)?.characterId;
  const goal = (kind: GoalDef['kind']) => ctx.day().goals.find((entry) => entry.kind === kind);
  const pending = (kind: GoalDef['kind']): GoalDef | undefined => {
    const def = goal(kind);
    return def && ctx.week().goals.some((entry) => entry.id === def.id && entry.status === 'pending') ? def : undefined;
  };
  const toast = (text: string) => host.broadcast({ type: 'toast', text });
  const tell = (playerId: string, text: string) => host.send(playerId, { type: 'toast', text });

  const suitcases = (): Packing => {
    if (packing) return packing;
    packing = newPacking(present());
    for (const id of present()) here.add(id);
    // Packed earlier in the day: they are all in the car.
    if (!pending('pack')) for (const id of CHARACTER_IDS) leaveCase(packing, id);
    return packing;
  };

  const standing = (snap: PlayerSnapshot) => snap.downed === null && snap.seat === null;
  const near = (snap: PlayerSnapshot, at: Vec3, reach: number) => Math.abs(at.y - snap.pos.y) <= REACH_HEIGHT && Math.hypot(at.x - snap.pos.x, at.z - snap.pos.z) <= reach + 1e-6;
  const ownCaseNear = (snap: PlayerSnapshot, id: CharacterId) => suitcases().cases[id] === 'bed' && near(snap, CASE_SPOTS[id], CASE_TAKE_REACH);
  const atBack = (world: World, snap: PlayerSnapshot) => {
    const { pos, rot } = world.snapshot().vehicle;
    const back = rotate(rot, vec3(0, 0, VEHICLES.lodgy.halfExtents.z));
    return Math.hypot(pos.x + back.x - snap.pos.x, pos.z + back.z - snap.pos.z) <= CASE_LOAD_REACH + 1e-6;
  };

  // A press of use by a friend on foot: his own suitcase is taken, or loaded at the car's back.
  const use = (world: World, snap: PlayerSnapshot, id: CharacterId) => {
    const p = suitcases();
    if (p.cases[id] === 'hand') {
      if (atBack(world, snap) && world.holdCase(snap.playerId, false)) {
        loadCase(p, id);
        ctx.changed();
      }
    } else if (ownCaseNear(snap, id)) {
      if (world.holdCase(snap.playerId, true)) {
        takeCase(p, id);
        ctx.changed();
      }
    } else {
      const other = CHARACTER_IDS.find((owner) => owner !== id && p.cases[owner] === 'bed' && near(snap, CASE_SPOTS[owner], CASE_TAKE_REACH));
      if (other) tell(snap.playerId, `That is ${CHARACTER_NAMES[other]}'s`);
    }
  };

  const stepPacking = (world: World, inputs: ReadonlyMap<string, InputFields>) => {
    const p = suitcases();
    const friends = present();
    for (const id of friends) {
      if (here.has(id)) continue;
      here.add(id);
      if (pending('pack')) joinCase(p, id);
      ctx.changed();
    }
    const snaps = world.snapshot().players;
    for (const player of host.connected()) {
      const snap = snaps.find((entry) => entry.playerId === player.playerId);
      if (!snap) continue;
      const id = player.characterId;
      // Dropped, or knocked out of his hands: it is back beside his bed.
      if (snap.hands !== CASE_HANDS && dropCase(p, id)) ctx.changed();
      else if (snap.hands === CASE_HANDS && p.cases[id] !== 'hand') world.holdCase(player.playerId, false);
      const down = inputs.get(player.playerId)?.use === true;
      const pressed = down && !used.has(player.playerId);
      if (down) used.add(player.playerId);
      else used.delete(player.playerId);
      if (pressed && standing(snap)) use(world, snap, id);
    }
    const def = pending('pack');
    if (!def || !packingDone(p, friends)) return;
    ctx.setWeek(goalDone(ctx.week(), def.id, friends));
    ctx.changed();
  };

  // The group goes, packed or not: the suitcases are in the car all the same.
  const leave = () => {
    const def = pending('pack');
    if (def) {
      const week = ctx.week();
      ctx.setWeek({ ...week, goals: week.goals.map((entry) => (entry.id === def.id ? { ...entry, status: 'missed' as const } : entry)) });
    }
    for (const id of CHARACTER_IDS) leaveCase(suitcases(), id);
  };

  return {
    today: (): boolean => goal('carReturn') !== undefined,

    // The group has left the villa today: the clock and the needs have stopped for good.
    gone: (): boolean => gone,

    car: (): CarResult | null => car,

    newDay() {
      packing = null;
      here.clear();
      ran = 0;
      warned = false;
      gone = false;
      boarding = false;
      car = null;
    },

    // A day reopened: once the car is given back there is no more packing, so what was missed stays missed.
    resumed(saved: readonly GoalState[]) {
      const pack = goal('pack');
      const back = goal('carReturn');
      if (!pack || !back || pending('carReturn') || !saved.some((entry) => entry.id === pack.id && entry.status === 'missed')) return;
      const week = ctx.week();
      ctx.setWeek({ ...week, goals: week.goals.map((entry) => (entry.id === pack.id ? { ...entry, status: 'missed' as const } : entry)) });
    },

    newWorld() {
      used.clear();
      leaveIn = null;
      trip = null;
    },

    left(playerId: string) {
      const id = characterOf(playerId);
      used.delete(playerId);
      trip?.crew.left(host.world(), playerId);
      if (!id || !packing) return;
      here.delete(id);
      leaveCase(packing, id);
    },

    // A use of the villa's gate; false on a day whose gate does something else.
    useGate(world: World, playerId: string): boolean {
      if (!pending('carReturn') && !pending('trolley')) {
        if (!goal('trolley')) return false;
        toast(PLANE_LINE);
        return true;
      }
      const id = characterOf(playerId);
      const snap = world.snapshot().players.find((entry) => entry.playerId === playerId);
      // The car stands by the gate: a press that loads a suitcase does only that.
      if (id && snap && suitcases().cases[id] === 'hand' && atBack(world, snap)) return true;
      if (leaveIn === null) {
        leaveIn = GATE_NOTICE_SECONDS;
        toast(`Leaving for the airport in ${GATE_NOTICE_SECONDS} s. Use the gate again to stay.`);
      } else {
        leaveIn = null;
        toast('Staying at the villa for now');
      }
      ctx.changed();
      return true;
    },

    // A use of a bed; false on any other day.
    useBed(world: World, playerId: string): boolean {
      if (!goal('carReturn')) return false;
      const id = characterOf(playerId);
      const snap = world.snapshot().players.find((entry) => entry.playerId === playerId);
      // The suitcases are at the foot of the beds: taking one is not a try at sleep.
      if (id && snap && suitcases().cases[id] !== 'hand' && !ownCaseNear(snap, id)) tell(playerId, 'Your flight leaves today');
      return true;
    },

    // At the villa, every tick. Where the group leaves for now, or null while it stays: with the car to give back, or already without it.
    villaStep(world: World, inputs: ReadonlyMap<string, InputFields>): 'road' | 'plane' | null {
      const road = pending('carReturn') !== undefined;
      if (!road && !pending('trolley')) return null;
      if (road) {
        stepPacking(world, inputs);
        ran += TICK_DT;
        if (!warned && ran >= SATURDAY_WARN_SECONDS - 1e-6) {
          warned = true;
          toast(`Leaving for the airport in ${SATURDAY_LEAVE_SECONDS - SATURDAY_WARN_SECONDS} s`);
        }
      }
      if (leaveIn !== null) leaveIn -= TICK_DT;
      const called = leaveIn !== null && leaveIn <= 1e-9;
      if (!called && !(road && ran >= SATURDAY_LEAVE_SECONDS - 1e-6)) return null;
      if (road) leave();
      return road ? 'road' : 'plane';
    },

    // The road is built and every friend is in the car.
    arrive(world: World) {
      gone = true;
      trip = { crew: createCrew(ctx, world), still: 0, soon: null };
    },

    // On the way, every tick. True when the group goes on into the airport.
    driveStep(world: World): boolean {
      const t = trip!;
      t.crew.welcome(world);
      if (t.soon !== null) {
        t.soon -= TICK_DT;
        return t.soon <= 1e-9;
      }
      t.crew.step(world);
      const { pos, linvel, fuel, health } = world.snapshot().vehicle;
      const standingThere = inBay(pos, returnBay(world.course)) && Math.hypot(linvel.x, linvel.y, linvel.z) < BAY_SPEED;
      t.still = standingThere ? t.still + TICK_DT : 0;
      if (t.still < BAY_STILL_SECONDS - 1e-6) return false;
      world.holdVehicle();
      car = { fuel, condition: health };
      ctx.arrived(car);
      return false;
    },

    // Until there is a car return: the day waits at the bay, then goes on without it.
    wait() {
      if (trip) trip.soon = SOON_SECONDS;
      toast('The car return is coming soon');
      ctx.changed();
    },

    // Into the airport: the car counts as given back, with nothing paid for it.
    toPlane() {
      gone = true;
      const def = pending('carReturn');
      if (!def) return;
      const week = ctx.week();
      ctx.setWeek({ ...week, goals: week.goals.map((entry) => (entry.id === def.id ? { ...entry, status: 'done' as const } : entry)) });
    },

    // Luiz is at the plane: the line at its door.
    boarded() {
      boarding = true;
      toast(PLANE_LINE);
      ctx.changed();
    },

    // While true, a friend down too long does not lose the day: nobody is standing to revive him, or the drive is over.
    holdsLoss: (): boolean => trip !== null && (trip.soon !== null || trip.crew.allDown()),

    // Saturday's part of the story state; `home` is at the villa.
    view(home: boolean): Pick<StoryStateMessage, 'saturday' | 'gateOpen' | 'leavingIn'> {
      if (!goal('carReturn')) return {};
      return {
        saturday: { cases: packingView(suitcases()), ...(boarding || (trip && trip.soon !== null) ? { soon: true as const } : {}) },
        ...(home && (pending('carReturn') || pending('trolley')) ? { gateOpen: true as const } : {}),
        ...(leaveIn !== null ? { leavingIn: Math.ceil(leaveIn - 1e-6) } : {}),
      };
    },
  };
}
