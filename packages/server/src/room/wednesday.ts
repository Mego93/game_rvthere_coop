import {
  CHARACTER_IDS,
  GATE_NOTICE_SECONDS,
  MIDDAY_CLOCK,
  ON_TIME_HAPPINESS,
  RIAD_ENDING_SECONDS,
  TICK_DT,
  VIBECODE_HAPPINESS,
  VIBE_TOGETHER_HAPPINESS,
  VIBE_TOGETHER_MAX,
  VIBE_TOGETHER_SECONDS,
  goalDone,
  jamView,
  newJam,
  stepJam,
  type CharacterId,
  type DayDef,
  type GoalDef,
  type InputFields,
  type StoryStateMessage,
  type Week,
  type World,
} from '@lodgy/shared';
import { createCrew, type Crew, type CrewContext } from './drive';

export const JAM_ID = 'jam';

export interface WednesdayContext extends CrewContext {
  setWeek: (week: Week) => void;
  day: () => DayDef;
}

interface Trip {
  jam: ReturnType<typeof newJam>;
  crew: Crew;
  complained: boolean;
  // s before the group goes home, null before it has arrived.
  ending: number | null;
  shown: string;
}

const clamp = (v: number): number => Math.max(0, Math.min(100, v));

// Wednesday: the morning at the villa, the gate and the way to the riad. The director owns the worlds and the day.
export function createWednesday(ctx: WednesdayContext) {
  const { host } = ctx;
  let leaveIn: number | null = null;
  // s every present friend has been at a laptop without a break.
  let together = 0;
  // Who is at a laptop, in the order of the friends.
  let vibing: CharacterId[] = [];
  // Ticks of vibecoding together each friend has had the bonus of today.
  const bonuses = new Map<CharacterId, number>();
  let trip: Trip | null = null;
  // The seat each friend last had on the way, and whether they were late: what the rest of the day takes from it.
  const seats = new Map<CharacterId, string>();
  let late = false;

  const present = () => host.connected().map((player) => player.characterId);
  const goal = (kind: GoalDef['kind']) => ctx.day().goals.find((entry) => entry.kind === kind);
  const pending = (kind: GoalDef['kind']): GoalDef | undefined => {
    const def = goal(kind);
    return def && ctx.week().goals.some((entry) => entry.id === def.id && entry.status === 'pending') ? def : undefined;
  };
  const toast = (text: string) => host.broadcast({ type: 'toast', text });
  const allAt = (laptops: ReadonlyMap<string, unknown>) => host.connected().length > 0 && host.connected().every((player) => laptops.has(player.playerId));

  // Once nothing of the morning is left, the appointment is near.
  const skipToMidday = () => {
    const def = pending('jam');
    const week = ctx.week();
    const morning = ctx.day().goals.filter((entry) => entry.kind === 'spot' || entry.kind === 'vibeTogether');
    if (!def || week.clock >= MIDDAY_CLOCK || week.goals.some((entry) => entry.status === 'pending' && morning.some((goal) => goal.id === entry.id))) return;
    week.clock = MIDDAY_CLOCK;
    ctx.changed();
  };

  return {
    newDay() {
      bonuses.clear();
      seats.clear();
      late = false;
    },

    // Whatever belonged to the world left behind.
    newWorld() {
      leaveIn = null;
      together = 0;
      vibing = [];
      trip = null;
    },

    left(playerId: string) {
      trip?.crew.left(host.world(), playerId);
    },

    // After a tick of vibecoding of this player.
    vibeTick(playerId: string, laptops: ReadonlyMap<string, unknown>) {
      const id = host.characterOf(playerId);
      if (!id || !goal('vibeTogether') || !allAt(laptops) || (bonuses.get(id) ?? 0) >= VIBE_TOGETHER_MAX) return;
      bonuses.set(id, (bonuses.get(id) ?? 0) + 1);
      const friend = ctx.week().friends[id];
      friend.happiness = clamp(friend.happiness + VIBE_TOGETHER_HAPPINESS - VIBECODE_HAPPINESS);
    },

    // A use of the villa's gate; false on a day whose gate does something else.
    useGate(playerId: string, night: boolean): boolean {
      if (!pending('jam')) return false;
      if (night) return true;
      if (ctx.week().clock < MIDDAY_CLOCK) host.send(playerId, { type: 'toast', text: 'The appointment is at 14:00' });
      else if (leaveIn === null) {
        leaveIn = GATE_NOTICE_SECONDS;
        toast(`Leaving for the riad in ${GATE_NOTICE_SECONDS} s. Use the gate again to stay.`);
      } else {
        leaveIn = null;
        toast('Staying at the villa for now');
      }
      ctx.changed();
      return true;
    },

    // At the villa, every tick, after the laptop sessions. True when the group leaves for the riad.
    villaStep(laptops: ReadonlyMap<string, unknown>, night: boolean): boolean {
      const def = pending('vibeTogether');
      together = def && allAt(laptops) ? together + TICK_DT : 0;
      if (def && together >= VIBE_TOGETHER_SECONDS - 1e-6) {
        ctx.setWeek(goalDone(ctx.week(), def.id, present()));
        ctx.changed();
      }
      const atLaptop = def ? CHARACTER_IDS.filter((id) => host.connected().some((player) => player.characterId === id && laptops.has(player.playerId))) : [];
      if (atLaptop.join() !== vibing.join()) {
        vibing = atLaptop;
        ctx.changed();
      }
      skipToMidday();
      if (night) leaveIn = null;
      if (leaveIn === null) return false;
      leaveIn -= TICK_DT;
      return leaveIn <= 1e-9;
    },

    // The street is built and every friend is in the car.
    arrive(world: World) {
      trip = { jam: newJam(present().length), crew: createCrew(ctx, world), complained: false, ending: null, shown: '' };
    },

    // Luiz's complaint, heard by the next step.
    complained() {
      if (trip) trip.complained = true;
    },

    // s the way has lasted: the only clock that runs there.
    elapsed: (): number => trip?.jam.elapsed ?? 0,

    // On the way, every tick. True when the group goes home.
    jamStep(world: World, inputs: ReadonlyMap<string, InputFields>): boolean {
      const t = trip!;
      t.crew.welcome(world);
      if (t.ending !== null) {
        t.ending -= TICK_DT;
        return t.ending <= 1e-9;
      }
      const snaps = t.crew.step(world);
      for (const player of host.connected()) {
        const seat = snaps.find((entry) => entry.playerId === player.playerId)?.seat;
        if (!seat) continue;
        for (const [id, taken] of seats) if (taken === seat) seats.delete(id);
        seats.set(player.characterId, seat);
      }
      const friends = host.connected().flatMap((player) => {
        const snap = snaps.find((entry) => entry.playerId === player.playerId);
        return snap ? [{ id: player.characterId, pos: snap.pos, seat: snap.seat, downed: snap.downed, using: inputs.get(player.playerId)?.use === true }] : [];
      });
      const vehicle = world.snapshot().vehicle;
      const effects = stepJam(t.jam, {
        place: world.course.jam!,
        car: { pos: vehicle.pos, rot: vehicle.rot, speed: Math.hypot(vehicle.linvel.x, vehicle.linvel.y, vehicle.linvel.z) },
        friends,
        clear: world.jamClear(),
        moving: true,
        complained: t.complained,
      }, TICK_DT);
      t.complained = false;
      for (const effect of effects) {
        if (effect.kind === 'open') world.openBlockage(effect.index, effect.by);
        if (effect.kind !== 'arrived') continue;
        const def = pending('jam');
        if (def) ctx.setWeek(goalDone(ctx.week(), def.id, present()));
        if (!effect.late) for (const id of present()) ctx.week().friends[id].happiness = clamp(ctx.week().friends[id].happiness + ON_TIME_HAPPINESS);
        world.holdVehicle();
        late = effect.late;
        t.ending = RIAD_ENDING_SECONDS;
      }
      const shown = JSON.stringify(jamView(t.jam));
      if (shown !== t.shown) {
        t.shown = shown;
        ctx.changed();
      }
      return false;
    },

    seats: (): ReadonlyMap<CharacterId, string> => seats,
    late: (): boolean => late,

    // While true, a friend down too long does not lose the day.
    holdsLoss: (): boolean => trip !== null && (trip.ending !== null || trip.crew.allDown()),

    // Wednesday's part of the story state; `home` is at the villa.
    view(home: boolean, night: boolean): Pick<StoryStateMessage, 'gateOpen' | 'leavingIn' | 'jam' | 'vibing'> {
      if (trip) return { jam: jamView(trip.jam) };
      if (!home) return {};
      const laptops = pending('vibeTogether') ? { vibing: [...vibing] } : {};
      if (!pending('jam')) return laptops;
      return {
        ...laptops,
        ...(!night && ctx.week().clock >= MIDDAY_CLOCK ? { gateOpen: true as const } : {}),
        ...(leaveIn !== null ? { leavingIn: Math.ceil(leaveIn - 1e-6) } : {}),
      };
    },
  };
}
