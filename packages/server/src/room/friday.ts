import {
  BREAD_FOOD,
  CHARACTER_IDS,
  DRESSING_PLACES,
  EARLY_TIREDNESS,
  EVENING_CLOCK,
  LANES_START,
  LANES_VEHICLES,
  RETURN_CLOCK,
  RIDE_SECONDS,
  SHUTTLE_HAPPINESS,
  STORY_DAY_SECONDS,
  TICK_DT,
  VEHICLE_REACH,
  VOTER_HAPPINESS,
  WINNER_HAPPINESS,
  demoLeft,
  demoView,
  dressingView,
  dropThing,
  excuse,
  goalDone,
  leaveDressing,
  lieDown,
  missingAfter,
  newDemo,
  newDressing,
  newNap,
  newOwnGames,
  newSearch,
  noise,
  ownGamesDone,
  ownGamesFull,
  ownGamesView,
  returnDressing,
  rouse,
  searchDone,
  searchView,
  startDemo,
  stepDemo,
  stepDressing,
  stepNap,
  stepOwnGames,
  stepSearch,
  useThing,
  useVehicle,
  vec3,
  vote,
  type CharacterId,
  type Demo,
  type Dressing,
  type FridayMorning,
  type GoalDef,
  type InputFields,
  type OwnGames,
  type Search,
  type Spot,
  type StoryStateMessage,
  type TipGesture,
  type World,
} from '@lodgy/shared';
import type { EveningContext } from './story';

export const LANES_ID = 'lanes';

// m above a lounger's spot the cushion is, and from the spot to the lounger's middle.
const LOUNGER_TOP = 0.43;
const LOUNGER_MIDDLE = 1.5;

interface Morning {
  part: 'dress' | 'search' | 'ride' | 'flight';
  dressing: Dressing;
  search: Search | null;
  ride: number;
  // Who has loaded the villa, and who has arrived in the lanes.
  loaded: Set<string>;
  arrived: Set<string>;
  shown: string;
}

const clamp = (v: number): number => Math.max(0, Math.min(100, v));
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const nearestPlace = () => LANES_VEHICLES.reduce((best, place, i) => (flat(place, LANES_START) < flat(LANES_VEHICLES[best]!, LANES_START) ? i : best), 0);

// Friday: the alarm, the search for the shuttle, the afternoon at the villa and demo night. The director owns the worlds and the day.
export function createFriday(ctx: EveningContext) {
  const { host } = ctx;
  let morning: Morning | null = null;
  let flight: FridayMorning | null = null;
  let games: OwnGames | null = null;
  let nap = newNap();
  let demo: Demo | null = null;
  let cup: CharacterId[] = [];
  // Where each friend lying down stood, and who has been put on the sofa.
  const lain = new Map<string, { x: number; y: number; z: number }>();
  const seated = new Set<string>();
  // The keys each friend held on the last step.
  const down = new Map<string, { use: boolean; drop: boolean }>();
  let shown = '';

  const present = (): CharacterId[] => host.connected().map((player) => player.characterId);
  const goal = (kind: GoalDef['kind']) => ctx.day().goals.find((entry) => entry.kind === kind);
  const status = (kind: GoalDef['kind']) => ctx.week().goals.find((entry) => entry.id === goal(kind)?.id)?.status;
  const done = (kind: GoalDef['kind']) => {
    const def = goal(kind);
    if (!def || status(kind) !== 'pending') return;
    ctx.setWeek(goalDone(ctx.week(), def.id, present()));
    ctx.changed();
  };
  const happier = (id: CharacterId, by: number) => {
    const friend = ctx.week().friends[id];
    friend.happiness = clamp(friend.happiness + by);
  };
  const toast = (text: string) => host.broadcast({ type: 'toast', text });
  // The keys that went down since the last step.
  const presses = (playerId: string, input: InputFields | undefined) => {
    const before = down.get(playerId) ?? { use: false, drop: false };
    down.set(playerId, { use: input?.use === true, drop: input?.drop === true });
    return { use: input?.use === true && !before.use, drop: input?.drop === true && !before.drop };
  };
  const tellIfChanged = (value: unknown) => {
    const text = JSON.stringify(value);
    if (text === shown) return;
    shown = text;
    ctx.changed();
  };
  const ownGames = (): OwnGames => (games ??= newOwnGames(present(), status('ownGame') === 'done' ? 50 : 0));

  const morningView = (m: Morning): Pick<StoryStateMessage, 'dressing' | 'search' | 'ride'> => {
    if (m.part === 'dress') return { dressing: dressingView(m.dressing) };
    if (m.part === 'search') return m.search ? { search: searchView(m.search) } : {};
    // The flight's view is each friend's own: the director adds it.
    if (m.part === 'flight') return {};
    return { ride: { left: Math.max(0, Math.ceil(RIDE_SECONDS - m.ride - 1e-6)), ending: false } };
  };

  const dress = (m: Morning, world: World, inputs: ReadonlyMap<string, InputFields>): 'lanes' | null => {
    // The car is not drawn in the dark, and nobody gets into what is not there.
    world.shutVehicle();
    const players = host.connected();
    const loaded = players.filter((player) => m.loaded.has(player.playerId)).length;
    const snaps = world.snapshot().players;
    for (const player of players) {
      const snap = snaps.find((entry) => entry.playerId === player.playerId);
      const input = inputs.get(player.playerId);
      const pressed = presses(player.playerId, input);
      if (!snap || !input) continue;
      const who = { pos: snap.pos, yaw: input.yaw };
      if (pressed.use) useThing(m.dressing, player.characterId, who, DRESSING_PLACES);
      if (pressed.drop) {
        const others = players.flatMap((other) => {
          const at = snaps.find((entry) => entry.playerId === other.playerId)?.pos;
          return other.playerId !== player.playerId && at ? [{ id: other.characterId, pos: at }] : [];
        });
        dropThing(m.dressing, player.characterId, who, others);
      }
    }
    const { horn, over } = stepDressing(m.dressing, TICK_DT, loaded === 0 ? 'none' : loaded === players.length ? 'all' : 'some', present());
    if (horn) host.event('honk');
    if (!over) return null;
    flight = { missing: missingAfter(m.dressing.things, present()), late: false };
    m.part = 'search';
    return 'lanes';
  };

  const search = (m: Morning, world: World, inputs: ReadonlyMap<string, InputFields>) => {
    const s = m.search!;
    const snaps = world.snapshot().players;
    const here: { id: CharacterId; pos: { x: number; y: number; z: number } }[] = [];
    for (const player of host.connected()) {
      const pressed = presses(player.playerId, inputs.get(player.playerId));
      const snap = snaps.find((entry) => entry.playerId === player.playerId);
      if (!snap) continue;
      // Who joins arrives beside the group, not back at the start.
      if (!m.arrived.has(player.playerId)) {
        const group = snaps.find((entry) => entry.playerId !== player.playerId && m.arrived.has(entry.playerId));
        m.arrived.add(player.playerId);
        if (group) {
          world.teleportPlayer(player.playerId, vec3(group.pos.x + 0.8, group.pos.y + 0.2, group.pos.z));
          continue;
        }
      }
      here.push({ id: player.characterId, pos: snap.pos });
      if (!pressed.use) continue;
      const place = LANES_VEHICLES.findIndex((entry) => flat(entry, snap.pos) <= VEHICLE_REACH);
      const result = place < 0 ? null : useVehicle(s, player.characterId, place);
      if (!result) continue;
      if (result === 'bread') ctx.week().friends[player.characterId].food = clamp(ctx.week().friends[player.characterId].food + BREAD_FOOD);
      host.event(result === 'call' ? 'honk' : result, player.playerId);
      ctx.changed();
    }
    const late = stepSearch(s, TICK_DT);
    const caught = !late && searchDone(s, LANES_VEHICLES[s.vehicles.indexOf('shuttle')]!, here);
    if (!late && !caught) return;
    if (late) {
      host.event('honk');
      toast('The driver gives up waiting and comes to collect everyone');
      if (flight) flight.late = true;
    }
    done('shuttle');
    if (caught) for (const id of present()) happier(id, SHUTTLE_HAPPINESS);
    m.part = 'ride';
  };

  const sofa = (world: World, playerId: string, id: CharacterId) => {
    const seats = (world.course.spots ?? []).filter((spot) => spot.kind === 'couch');
    const seat = seats[CHARACTER_IDS.indexOf(id) % seats.length];
    if (!seat) return;
    // Faces the screen, in front of the sofa.
    world.pin(playerId, { ...seat.pos, yaw: Math.PI });
    seated.add(playerId);
  };

  const getUp = (world: World, playerId: string, id: CharacterId) => {
    const from = lain.get(playerId);
    if (!from) return;
    lain.delete(playerId);
    rouse(nap, id);
    world.pin(playerId, null);
    world.teleportPlayer(playerId, vec3(from.x, from.y, from.z));
  };

  const endShow = (world: World) => {
    for (const playerId of seated) world.pin(playerId, null);
    seated.clear();
    demo = null;
  };

  const show = (world: World) => {
    const d = demo!;
    const effects = stepDemo(d, TICK_DT, present(), host.random);
    for (const effect of effects) {
      if (effect.kind === 'due') startDemo(d, present(), ownGames().progress, host.random);
      else if (effect.kind === 'applause') happier(effect.presenter, effect.friends);
      else if (effect.kind === 'result') {
        cup = effect.winners;
        for (const id of present()) happier(id, effect.winners.includes(id) ? WINNER_HAPPINESS : VOTER_HAPPINESS);
      } else if (effect.kind === 'over') {
        done('demo');
        ctx.week().clock = STORY_DAY_SECONDS;
        endShow(world);
        return;
      }
    }
    if (d.phase !== 'notice') {
      for (const player of host.connected()) {
        if (seated.has(player.playerId)) continue;
        getUp(world, player.playerId, player.characterId);
        sofa(world, player.playerId, player.characterId);
      }
    }
    tellIfChanged(demoView(d));
  };

  return {
    newDay() {
      morning = null;
      flight = null;
      games = null;
      nap = newNap();
      demo = null;
      cup = [];
      lain.clear();
      seated.clear();
      down.clear();
    },

    // A week that stands before the alarm has its morning to play.
    morningDue: (): boolean => goal('shuttle') !== undefined && ctx.week().clock === 0,
    morning: (): boolean => morning !== null,
    startMorning() {
      morning = { part: 'dress', dressing: newDressing(present(), DRESSING_PLACES.length, host.random), search: null, ride: 0, loaded: new Set(), arrived: new Set(), shown: '' };
      shown = '';
    },
    // The group is in the lanes.
    arriveLanes() {
      const m = morning!;
      m.search = newSearch(present().length, nearestPlace(), host.random);
      // Everybody is put at the start together, so nobody is moved again beside another.
      for (const player of host.connected()) m.arrived.add(player.playerId);
      down.clear();
    },
    // What the flight needs of the morning, once the villa has been left.
    flight: (): FridayMorning | null => flight,

    loaded(playerId: string) {
      morning?.loaded.add(playerId);
    },

    // The flight has landed.
    flown: () => done('flight'),

    // Every tick of the morning before the flight. 'lanes' to leave the villa, 'balloon' when the ride is over.
    morningStep(world: World, inputs: ReadonlyMap<string, InputFields>): 'lanes' | 'balloon' | null {
      const m = morning!;
      if (m.part === 'dress') {
        if (dress(m, world, inputs) === 'lanes') return 'lanes';
      } else if (m.part === 'search') search(m, world, inputs);
      else {
        m.ride += TICK_DT;
        if (m.ride >= RIDE_SECONDS - 1e-6) {
          m.part = 'flight';
          return 'balloon';
        }
      }
      tellIfChanged(morningView(m));
      return null;
    },

    // Back at the villa at 11:00, up since five.
    home() {
      morning = null;
      shown = '';
      ctx.week().clock = RETURN_CLOCK;
      for (const id of present()) ctx.week().friends[id].tiredness = clamp(ctx.week().friends[id].tiredness + EARLY_TIREDNESS);
    },

    // The clock and the needs stand during the show.
    showing: (): boolean => demo !== null && demo.phase !== 'notice',

    // At the villa, every tick. `laptops` are the friends coding, in the order they sat down.
    villaStep(world: World, inputs: ReadonlyMap<string, InputFields>, laptops: ReadonlyMap<string, { spotId: string }>, night: boolean) {
      if (!goal('nap')) return;
      if (demo?.phase === 'notice' && night) demo = null;
      if (demo) show(world);
      if (demo && demo.phase !== 'notice') return;
      for (const player of host.connected()) {
        const input = inputs.get(player.playerId);
        if (lain.has(player.playerId) && input && (input.moveX !== 0 || input.moveY !== 0 || input.jump)) {
          getUp(world, player.playerId, player.characterId);
          ctx.changed();
        }
      }
      const napped = nap.napped.length;
      for (const [id, off] of Object.entries(stepNap(nap, TICK_DT)) as [CharacterId, number][]) {
        const friend = ctx.week().friends[id];
        friend.tiredness = clamp(friend.tiredness - off);
      }
      if (nap.napped.length !== napped) ctx.changed();
      if (present().length > 0 && present().every((id) => nap.napped.includes(id))) done('nap');
      const sessions = [...laptops].flatMap(([playerId, session]) => {
        const id = host.characterOf(playerId);
        return id ? [{ id, laptop: session.spotId }] : [];
      });
      const g = ownGames();
      const before = JSON.stringify(ownGamesView(g, present()));
      stepOwnGames(g, TICK_DT, sessions);
      if (JSON.stringify(ownGamesView(g, present())) !== before) ctx.changed();
      if (ownGamesDone(g, present())) done('ownGame');
      const week = ctx.week();
      if (week.clock < EVENING_CLOCK && status('nap') === 'done' && ownGamesFull(g, present())) {
        week.clock = EVENING_CLOCK;
        ctx.changed();
      }
    },

    // A third friend at a laptop is turned away.
    laptopFull: (spotId: string, laptops: ReadonlyMap<string, { spotId: string }>): boolean =>
      goal('ownGame') !== undefined && [...laptops.values()].filter((session) => session.spotId === spotId).length >= 2,

    // Use of a bed or a lounger by day.
    lie(world: World, playerId: string, spot: Spot) {
      const id = host.characterOf(playerId);
      const from = world.snapshot().players.find((entry) => entry.playerId === playerId)?.pos;
      if (!goal('nap') || !id || !from || lain.has(playerId) || seated.has(playerId)) return;
      lain.set(playerId, { ...from });
      lieDown(nap, id);
      // On a lounger the head is to the north.
      world.pin(playerId, spot.kind === 'lounger' ? { x: spot.pos.x, y: spot.pos.y + LOUNGER_TOP, z: spot.pos.z - LOUNGER_MIDDLE, yaw: 0 } : { ...spot.pos, yaw: 0 });
      ctx.changed();
    },

    // Use of the notice board from 19:00: the notice for demo night, or its end.
    useBoard(night: boolean): boolean {
      if (!goal('demo') || status('demo') !== 'pending' || night || ctx.week().clock < EVENING_CLOCK || ctx.week().clock >= STORY_DAY_SECONDS) return false;
      if (demo && demo.phase !== 'notice') return true;
      toast(demo ? 'Demo night can wait' : 'Demo night starts in 10 s. Use the board again to stop it.');
      demo = demo ? null : newDemo();
      ctx.changed();
      return true;
    },

    excuse(playerId: string, choice: TipGesture, took: number) {
      const id = host.characterOf(playerId);
      if (demo && id && excuse(demo, id, choice, took)) ctx.changed();
    },
    noise(playerId: string, kind: 'clap' | 'boo') {
      const id = host.characterOf(playerId);
      if (!demo || !id || !noise(demo, id, kind, present())) return;
      host.event(kind, playerId);
      ctx.changed();
    },
    vote(playerId: string, target: CharacterId) {
      const id = host.characterOf(playerId);
      if (demo && id && vote(demo, id, target, present())) ctx.changed();
    },

    left(playerId: string) {
      const id = host.characterOf(playerId);
      morning?.loaded.delete(playerId);
      morning?.arrived.delete(playerId);
      down.delete(playerId);
      lain.delete(playerId);
      seated.delete(playerId);
      if (!id) return;
      if (morning?.part === 'dress') leaveDressing(morning.dressing, id);
      rouse(nap, id);
      if (demo) demoLeft(demo, id);
    },

    returned(playerId: string) {
      const id = host.characterOf(playerId);
      if (id && morning?.part === 'dress') returnDressing(morning.dressing, id);
    },

    // Friday's part of the story state; `home` is at the villa.
    view(home: boolean, night: boolean): Pick<StoryStateMessage, 'dressing' | 'search' | 'ride' | 'ownGames' | 'lying' | 'napped' | 'demo' | 'cup' | 'sunset'> {
      if (morning) return morningView(morning);
      if (!home || !goal('nap')) return {};
      return {
        ownGames: ownGamesView(ownGames(), present()),
        lying: [...nap.lying],
        napped: [...nap.napped],
        ...(demo ? { demo: demoView(demo) } : {}),
        ...(cup.length > 0 ? { cup: [...cup] } : {}),
        ...(!night && ctx.week().clock >= EVENING_CLOCK ? { sunset: true as const } : {}),
      };
    },
  };
}
