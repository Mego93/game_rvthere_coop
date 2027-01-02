import {
  CHARACTER_IDS,
  CHARACTER_NAMES,
  COMPLAINT_COUNT,
  GOLF_SCOREBOARD_SECONDS,
  GUN_DAMAGE,
  HAGGLE_ROUNDS,
  KITCHEN_WITHDRAW,
  LUNCH_RETURN_SECONDS,
  OUTFIT_BUYERS,
  SOUK_AREAS,
  OUTFIT_DECLINE_HAPPINESS,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  RAPH_ANGER_MAX,
  RUDE_REFUSAL_SECONDS,
  SELLER_REACH,
  SELLER_RUDE_REACH,
  SOUK_CAR_RADIUS,
  SOUK_RETURN_SECONDS,
  SKIPPED_DAYS,
  STORY_DAYS,
  STORY_DAY_SECONDS,
  STORY_DOWN_LOSE_SECONDS,
  SATURDAY_FUEL,
  SOON_SECONDS,
  missedGoals,
  settleReturn,
  STORY_PRICES,
  TICK_DT,
  type BeatPress,
  type Bet,
  type EventKind,
  type GoalDef,
  type FlightMoments,
  type TipGesture,
  TICK_RATE,
  VIBECODE_TICK,
  buy,
  buyOutfit,
  complain,
  counterOffer,
  eat,
  endDay,
  fakeRepublic,
  freeMeal,
  goalDone,
  golfResults,
  insideBox,
  loseDay,
  minigameAtGate,
  newWeek,
  offerFor,
  outingAtGate,
  parseWeek,
  raceResult,
  resumeAtGate,
  resumeGoals,
  savedBeforeDay,
  storyCheckpoint,
  phoneBuy,
  sayPhrase,
  serialiseWeek,
  settle,
  soukItem,
  spotGoalsDone,
  startGoals,
  startHaggle,
  stepNeeds,
  vibecodeTick,
  withdraw,
  type Activity,
  type CharacterId,
  type DayDef,
  type Haggle,
  type HaggleAction,
  type HaggleResultMessage,
  type OutfitPick,
  type InputFields,
  type Lane,
  type PhoneAction,
  type PlayerSnapshot,
  type Result,
  type ServerMessage,
  type SideEffect,
  type SpotKind,
  type StoryFriendView,
  type StoryItemKind,
  type StoryPriced,
  type TimeOfDay,
  type Week,
  type WeatherSetting,
  type World,
  type WorldEvent,
  type RunEffect,
  type InspectionEffect,
  type LoungeEffect,
  cardsFor,
  friendFacts,
  type GolfState,
  withMoment,
  hashSeed,
} from '@lodgy/shared';
import { CASINO_ID, createCasino } from './casino';
import { PALAIS_ID, createDinner } from './dinner';
import { QUARTER_ID, createTuesday } from './tuesday';
import { RIAD_ID, createMassage } from './massage';
import { STORM_ID, createStorm } from './storm';
import { BALLOON_ID, LANDED_LINE, LOST_LINE, createFlightRun, type FlightRun } from './flight';
import { LANES_ID, createFriday } from './friday';
import { JAM_ID, createWednesday } from './wednesday';
import { createSaturday, type Leaving } from './saturday';
import type { SideBuild, SideStage } from './sideStage';
import type { WeekStore } from './types';

export const VILLA_ID = 'villa';
export const CAMP_ID = 'camp';
export const AGAFAY_ID = 'agafay';
export const BUGGY_ID = 'buggy';
export const SOUK_ID = 'souk';
const LODGY_ID = 'lodgy';
const AIRPORT_ROAD_ID = 'airport-road';
// m past the tailor's spot from which he still serves.
const TAILOR_SLACK = 0.5;
// The evening is at night in clear weather, whatever the lobby says.
const EVENING: Look = { timeOfDay: 'night', weather: 'clear' };
// The day of the way to the riad is rain from morning to night.
// Saturday is clear daylight, whatever the lobby says.
const DAYLIGHT: Look = { timeOfDay: 'midday', weather: 'clear' };
const flying = (day: DayDef) => day.goals.some((goal) => goal.kind === 'carReturn');
const rainy = (day: DayDef) => day.goals.some((goal) => goal.kind === 'jam');
const lookOf = (day: DayDef, night: boolean): Look | undefined => (flying(day) ? DAYLIGHT : rainy(day) ? { timeOfDay: night ? 'night' : 'midday', weather: 'rain' } : night ? EVENING : undefined);
// The buggy's and the Lodgy's seats in join order, driver first.
// A week that stands on a day nobody plays, moved to the next.
const skipDay = (week: Week): Week => {
  if (!SKIPPED_DAYS[week.day]) return week;
  const next: Week = { ...week, day: week.day + 1, clock: 0, goals: [], morning: null };
  return { ...next, morning: JSON.parse(JSON.stringify(next)) as Week };
};
const BUGGY_SEATS = ['driver', 'seat1', 'seat2', 'seat3', 'seat4', 'seat5'];
// Needs are stepped this often (6 ticks = 0.1 s); the clock still moves every tick.
const NEEDS_EVERY_TICKS = 6;
const VIEW_EVERY_TICKS = 30;
// Seconds after night falls at the villa before the day ends without everyone in bed.
const NIGHT_GRACE = 60;
const RAPH_ANGRY_SHOWN = 80;
const SHOT_STEP = 0.2;

export interface StoryPlayer {
  playerId: string;
  characterId: CharacterId;
}

// A world's own time of day and weather, in place of the lobby's.
export interface Look {
  timeOfDay: TimeOfDay;
  weather: WeatherSetting;
}

// What the director needs from the room; the room layer owns worlds, players and sockets.
export interface StoryHost {
  noun: string;
  store: WeekStore;
  random: () => number;
  log: (message: string, error?: unknown) => void;
  // The players with a live connection, who are the present friends.
  connected: () => StoryPlayer[];
  // The days of the week; the room's config can replace them (tests).
  days: Record<number, DayDef>;
  // The character of a player in the room, connected or held.
  characterOf: (playerId: string) => CharacterId | undefined;
  world: () => World;
  // A new world with every connected player in it; `story` is the villa's world option. `race` builds the buggy race: that vehicle, no enemies and no fuel burn.
  buildWorld: (courseId: string, story: boolean, vehicleId?: string, race?: boolean, look?: Look) => World;
  // Replaces the room's world: stage message, full snapshot, old world freed.
  swapWorld: (next: World, courseId: string, look?: Look) => void;
  broadcast: (message: ServerMessage) => void;
  send: (playerId: string, message: ServerMessage) => void;
  // A side stage with every connected player in it, and the room's world replaced by it.
  buildSide: (build: SideBuild) => SideStage;
  swapSide: (next: SideStage) => void;
  // The same world under another light.
  relight: (look: Look) => void;
  // The day ended: the room goes back to its lobby.
  toLobby: () => void;
  // The day was lost and starts again from its morning.
  dayRestarted: () => void;
  // The lobby message changed (the week finished loading or was reset).
  changed: () => void;
  // An event of the evening, for everyone, and a chat line a player did not type.
  event: (kind: EventKind, playerId?: string) => void;
  say: (playerId: string, text: string) => void;
}

// What the dinner and the casino need of the day.
export interface EveningContext {
  host: StoryHost;
  week: () => Week;
  setWeek: (week: Week) => void;
  day: () => DayDef;
  changed: () => void;
  complain: (playerId: string) => void;
}

const MEDAL_PLACES = { gold: 1, silver: 2, bronze: 3 } as const;

const cheapestFood = (): StoryPriced => (Object.entries(STORY_PRICES).sort((a, b) => a[1] - b[1])[0]![0]) as StoryPriced;

export function createStoryDirector(host: StoryHost) {
  const dayOf = (week: Week): DayDef => host.days[week.day] ?? STORY_DAYS[0]!;
  let week: Week | null = null;
  // The week as it stood when the last goal of the day was done, which is what is saved; null while the morning is.
  let kept: Week | null = null;
  let loading: Promise<void> | null = null;
  // True once a day was played or the week was reset, so that an untouched room never overwrites the store.
  let touched = false;
  let running = false;
  // Where the group is when it is not at the villa: an outing's stage, an opening world or PrimeGolf.
  let away: { kind: 'outing' | 'opening' | 'golf' | 'race' | 'camp' | 'souk' | 'drive' | 'jam' | 'massage' | 'storm' | 'dinner' | 'casino' | 'morning' | 'airport' | 'carReturn' | 'lounge' | 'trolley' | 'flight' | 'home'; goalId: string; index: number } | null = null;
  // Seconds of scoreboard left once the golf game is over, null while it is played.
  let golfLeaveIn: number | null = null;
  // Seconds until the group leaves the camp once lunch is done, null before.
  let campLeaveIn: number | null = null;
  // The souk: seconds until the group leaves once it is back at the car, the areas seen, the offers open and the last refusal of each seller.
  let soukLeaveIn: number | null = null;
  const visited = new Set<string>();
  const offers = new Map<string, { playerId: string; haggle: Haggle }>();
  const refusals = new Map<string, { playerId: string; at: number }>();
  // The buyers who said "not today".
  const declined = new Set<CharacterId>();
  let nightSince: number | null = null;
  const slept = new Set<string>();
  // When each friend was downed (`downClock`), until revived or respawned.
  const downedAt = new Map<string, number>();
  // Players whose world health is already mirrored in the week.
  const mirrored = new Set<string>();
  // The world each friend who dropped out was in, and when (`downClock`).
  const leftWorlds = new Map<string, { world: World; at: number }>();
  const pendingHurt = new Map<string, number>();
  const laptops = new Map<string, { spotId: string; held: number }>();
  let ticks = 0;
  let view: PlayerSnapshot[] = [];
  let dirty = false;

  const present = (): CharacterId[] => host.connected().map((player) => player.characterId);
  const character = (playerId: string) => host.connected().find((player) => player.playerId === playerId)?.characterId;

  const tuesday = createTuesday({
    host,
    week: () => week!,
    setWeek: (next) => {
      week = next;
    },
    day: () => dayOf(week!),
    changed: () => {
      dirty = true;
    },
  });
  const evening: EveningContext = {
    host,
    week: () => week!,
    setWeek: (next) => {
      week = next;
    },
    day: () => dayOf(week!),
    changed: () => {
      dirty = true;
    },
    complain: (playerId) => host.broadcast({ type: 'complain', playerId, line: Math.min(COMPLAINT_COUNT - 1, Math.floor(host.random() * COMPLAINT_COUNT)) }),
  };
  const wednesday = createWednesday(evening);
  const dinner = createDinner(evening);
  const casino = createCasino(evening);
  const massage = createMassage(evening);
  const storm = createStorm(evening);
  const friday = createFriday(evening);
  const saturday = createSaturday(evening);
  // A stage seen from the side holds the group, and there is no world.
  const onSide = () => away?.kind === 'carReturn' || away?.kind === 'lounge' || away?.kind === 'trolley' || away?.kind === 'flight' || away?.kind === 'home';
  // Seconds left at the plane's door once Luiz is there, null before.
  let boardIn: number | null = null;
  // Friday's flight while it is in the air, and what it left for the night's summary.
  let flight: FlightRun | null = null;
  let moments: FlightMoments | null = null;
  // The side stage the group is on.
  let ride: SideStage | null = null;
  // The finished week's ending is being watched again: nothing of it is kept.
  let replay = false;
  // The day clock and the needs stop in these.
  const clockStopped = () => friday.showing() || saturday.gone() || (away !== null && ['golf', 'race', 'drive', 'jam', 'massage', 'storm', 'dinner', 'casino', 'morning'].includes(away.kind));
  // The group on the road in the Lodgy, to the restaurant or to the riad.
  const onTheRoad = () => away?.kind === 'drive' || away?.kind === 'jam' || away?.kind === 'airport';
  // The day clock is paused on the road, where a downed friend's seconds are real ones.
  const downClock = () => (onTheRoad() || saturday.gone() ? ticks * TICK_DT : week!.clock);

  const save = () => {
    if (!week || !touched || replay) return;
    // Never the moment of leaving: the last goal's, or the morning.
    const json = serialiseWeek(kept ?? loseDay(week));
    host.store.save(host.noun, json).catch((error: unknown) => host.log(`could not save the week of ${host.noun}`, error));
  };

  const ensureLoaded = () => {
    if (loading) return;
    loading = (async () => {
      let json: string | null = null;
      try {
        json = await host.store.load(host.noun);
      } catch (error) {
        host.log(`could not load the week of ${host.noun}; starting a new one`, error);
      }
      const read = json === null ? null : parseWeek(json);
      // A week saved on a day nobody plays opens on the next.
      const parsed = read && skipDay(read);
      if (json !== null && parsed === null) host.log(`the saved week of ${host.noun} is corrupt; starting a new one`);
      // A reset while loading wins.
      if (!week) {
        week = parsed ?? newWeek();
        kept = week.finished || week.clock > 0 ? storyCheckpoint(week) : null;
      }
      host.changed();
    })();
  };

  const refreshView = (world: World) => {
    view = world.snapshot().players;
  };

  const positions = () => {
    const result: Partial<Record<CharacterId, { x: number; y: number; z: number }>> = {};
    for (const player of host.connected()) {
      const snap = view.find((entry) => entry.playerId === player.playerId);
      if (snap) result[player.characterId] = snap.pos;
    }
    return result;
  };

  // The venue of the world the group is in: spot goals are done only there.
  const venue = () => (away?.kind === 'camp' ? CAMP_ID : away?.kind === 'souk' ? SOUK_ID : VILLA_ID);

  const completeGoals = (kind: SpotKind, spotPos: { x: number; y: number; z: number }) => {
    const ids = spotGoalsDone(dayOf(week!), week!.goals, kind, spotPos, positions(), present(), venue());
    for (const id of ids) {
      week = goalDone(week!, id, present());
      const def = dayOf(week).goals.find((goal) => goal.id === id);
      if (def?.together && def.meal) week = freeMeal(week, present(), def.meal);
    }
    if (ids.length > 0) dirty = true;
  };

  const buildStoryWorld = (courseId: string, story: boolean, vehicleId?: string, seated = false, race = false, look?: Look): World => {
    const next = host.buildWorld(courseId, story, vehicleId, race, look);
    // Each present friend takes his health in; the rest of the needs live in the week.
    const base = next.carryOut();
    next.applyCarry({
      ...base,
      players: base.players.map((entry, index) => {
        const id = host.characterOf(entry.id);
        const seat = seated ? (BUGGY_SEATS[index] ?? null) : entry.seat;
        return id ? { ...entry, seat, health: Math.max(1, Math.round(week!.friends[id].health)) } : { ...entry, seat };
      }),
    });
    return next;
  };

  // Resets what belongs to one world.
  const newWorldState = () => {
    away = null;
    flight = null;
    golfLeaveIn = null;
    boardIn = null;
    campLeaveIn = null;
    soukLeaveIn = null;
    visited.clear();
    offers.clear();
    refusals.clear();
    nightSince = null;
    slept.clear();
    downedAt.clear();
    laptops.clear();
    pendingHurt.clear();
    mirrored.clear();
    for (const player of host.connected()) mirrored.add(player.playerId);
    view = [];
    tuesday.newWorld();
    saturday.newWorld();
    wednesday.newWorld();
    dinner.newEvening();
    casino.newEvening();
  };

  const doneGoals = (of: Week | null) => of?.goals.filter((goal) => goal.status === 'done').length ?? 0;
  // Whether a goal of the day, saved as done, is behind the group.
  const goalIsDone = (goalId: string) => week!.clock > 0 && week!.goals.some((goal) => goal.id === goalId && goal.status === 'done');
  // The evening's goals in order, from the drive on.
  const eveningGoals = () => dayOf(week!).goals.filter((goal) => goal.kind === 'drive' || goal.kind === 'jam' || goal.kind === 'massage' || goal.kind === 'storm' || goal.kind === 'dinner' || goal.kind === 'casino');
  const groupLeft = () => eveningGoals().some((goal) => goalIsDone(goal.id));
  const eveningDone = () => eveningGoals().length > 0 && eveningGoals().every((goal) => goalIsDone(goal.id));
  const nextOpening = () => dayOf(week!).opening?.findIndex((entry) => !goalIsDone(entry.goalId)) ?? -1;

  // A complaint timed on a stage's own clock would shut Luiz up in the next room.
  const hushNoLonger = (of: Week) => {
    for (const friend of Object.values(of.friends)) if (friend.lastComplain !== null) friend.lastComplain = Math.min(friend.lastComplain, of.clock);
  };

  // After whatever may have done a goal: keep and save the week of that moment.
  const keep = () => {
    // Friday's morning is not saved in pieces.
    if (!running || replay || friday.morning() || doneGoals(week) <= doneGoals(kept)) return;
    // The quarter's health is only in its world until the group leaves it.
    if (onTheRoad()) bringHealthHome(host.world());
    kept = storyCheckpoint(week!);
    hushNoLonger(kept);
    // The evening ends at 23:00 wherever the clock stood when the group left.
    if (away && eveningDone()) kept.clock = STORY_DAY_SECONDS;
    save();
  };

  const setGoals = () => {
    week = { ...week!, goals: startGoals(dayOf(week!), present()) };
  };

  const stateMessage = (viewer?: CharacterId): ServerMessage => {
    const day = dayOf(week!);
    const friends: Partial<Record<CharacterId, StoryFriendView>> = {};
    for (const id of present()) {
      const f = week!.friends[id];
      friends[id] = {
        health: Math.round(f.health),
        food: Math.round(f.food),
        happiness: Math.round(f.happiness),
        tiredness: Math.round(f.tiredness),
        cash: f.cash,
        bank: f.bank,
        items: [...f.items],
        caffeine: { fast: f.caffeine.fast, slow: f.caffeine.slow },
        ...(f.anger >= RAPH_ANGRY_SHOWN ? { angry: true as const } : {}),
        ...(f.fakeRepublicDay === week!.day ? { played: true as const } : {}),
        ...(f.souvenirs.length > 0 ? { souvenirs: [...f.souvenirs] } : {}),
      };
    }
    return {
      type: 'storyState',
      day: week!.day,
      clock: week!.clock,
      dayLength: STORY_DAY_SECONDS,
      night: nightSince !== null,
      goals: week!.goals.map((goal) => {
        const def = day.goals.find((entry) => entry.id === goal.id);
        const note = def?.kind === 'souk' && goal.status === 'pending' && heldForTailor() ? ' (first: see the tailor)' : '';
        return { id: goal.id, label: `${def?.label ?? goal.id}${note}`, status: goal.status };
      }),
      friends,
      ...(away?.kind === 'souk' ? { areas: [...visited] } : {}),
      ...tuesday.view(away === null, nightSince !== null),
      ...wednesday.view(away === null, nightSince !== null),
      ...friday.view(away === null, nightSince !== null),
      ...saturday.view(away === null),
      ...(flight && viewer ? { flight: flight.view(viewer) } : {}),
      // A day reopened between the parts of the evening: the gate still leads on.
      ...(away === null && groupLeft() && eveningGoals().some((goal) => pending(goal.id)) ? { gateOpen: true as const, ...(nightSince === null && !rainy(day) ? { sunset: true as const } : {}) } : {}),
      ...(away?.kind === 'dinner' ? { dinner: dinner.view() } : {}),
      ...(away?.kind === 'casino' ? { casino: casino.view() } : {}),
      ...(away?.kind === 'massage' ? { massage: massage.view() } : {}),
      ...(away?.kind === 'storm' ? { storm: storm.view() } : {}),
    };
  };

  const sendState = () => {
    dirty = false;
    if (!flight) return host.broadcast(stateMessage());
    for (const player of host.connected()) host.send(player.playerId, stateMessage(player.characterId));
  };

  const startOuting = (goalId: string, courseId: string) => {
    const absent = CHARACTER_IDS.filter((id) => !present().includes(id));
    const next = buildStoryWorld(courseId, false);
    host.swapWorld(next, courseId);
    newWorldState();
    away = { kind: 'outing', goalId, index: 0 };
    for (const id of absent) host.broadcast({ type: 'toast', text: `${CHARACTER_NAMES[id]} is at the WC` });
    sendState();
  };

  // The stage's health comes home with the group.
  const bringHealthHome = (current: World) => {
    for (const entry of current.carryOut().players) {
      const id = host.characterOf(entry.id);
      if (id && present().includes(id)) week!.friends[id].health = entry.health;
    }
  };

  const swapToVilla = (night: boolean) => {
    const look = lookOf(dayOf(week!), night);
    host.swapWorld(buildStoryWorld(VILLA_ID, true, undefined, false, false, look), VILLA_ID, look);
  };

  const goToVilla = (current: World) => {
    bringHealthHome(current);
    swapToVilla(false);
    newWorldState();
    sendState();
  };

  const pending = (goalId: string) => week!.goals.some((goal) => goal.id === goalId && goal.status === 'pending');
  const pendingOfKind = (kind: 'tailor' | 'souk') => dayOf(week!).goals.find((goal) => goal.kind === kind && pending(goal.id));

  // To the camp by the villa's gate, on a day resumed with its lunch still to eat.
  const goToCamp = (current: World, goalId: string) => {
    bringHealthHome(current);
    host.swapWorld(buildStoryWorld(CAMP_ID, true, BUGGY_ID), CAMP_ID);
    newWorldState();
    away = { kind: 'camp', goalId, index: 0 };
    sendState();
  };

  const goToSouk = (current: World) => {
    bringHealthHome(current);
    host.swapWorld(buildStoryWorld(SOUK_ID, true, LODGY_ID), SOUK_ID);
    newWorldState();
    away = { kind: 'souk', goalId: '', index: 0 };
    sendState();
  };

  // After the camp: the souk when the day still has something there, else home.
  const leaveCamp = (current: World) => {
    const waiting = dayOf(week!).goals.some((goal) => goal.venue === SOUK_ID && pending(goal.id));
    return waiting ? goToSouk(current) : goToVilla(current);
  };

  const leaveSouk = (current: World) => {
    // With no buyer left there was nobody to see the tailor.
    const tailor = pendingOfKind('tailor');
    if (tailor && !present().some((id) => OUTFIT_BUYERS.includes(id))) week = { ...week!, goals: week!.goals.map((goal) => (goal.id === tailor.id ? { ...goal, status: 'skipped' } : goal)) };
    goToVilla(current);
  };

  const checkTailor = () => {
    const tailor = pendingOfKind('tailor');
    if (!tailor) return;
    const buyers = present().filter((id) => OUTFIT_BUYERS.includes(id));
    if (buyers.length === 0 || !buyers.every((id) => week!.friends[id].outfit !== null || declined.has(id))) return;
    week = goalDone(week!, tailor.id, present());
    dirty = true;
  };

  // The group is not taken home while a buyer who is here has neither bought nor said no.
  const tailorWaits = () => pendingOfKind('tailor') !== undefined && present().some((id) => OUTFIT_BUYERS.includes(id) && week!.friends[id].outfit === null && !declined.has(id));
  const explored = (world: World) => (world.course.areas ?? []).every((area) => visited.has(area.id));
  // Only the tailor is left to see to.
  const heldForTailor = () => away?.kind === 'souk' && visited.size === SOUK_AREAS.length && tailorWaits();

  const checkSouk = (world: World) => {
    refreshView(world);
    const snaps = host.connected().map((player) => view.find((snap) => snap.playerId === player.playerId));
    for (const snap of snaps) {
      for (const area of world.course.areas ?? []) {
        if (snap && !visited.has(area.id) && insideBox(snap.pos, area.box)) {
          visited.add(area.id);
          dirty = true;
        }
      }
    }
    checkTailor();
    const goal = pendingOfKind('souk');
    // With the souk done in an earlier session, only the tailor brought them back.
    if (snaps.length === 0 || (goal && !explored(world)) || tailorWaits()) return;
    const car = world.snapshot().vehicle.pos;
    if (!snaps.every((snap) => snap && snap.downed === null && Math.hypot(snap.pos.x - car.x, snap.pos.z - car.z) <= SOUK_CAR_RADIUS)) return;
    if (goal) week = goalDone(week!, goal.id, present());
    soukLeaveIn = SOUK_RETURN_SECONDS;
    dirty = true;
  };

  // m on the ground between a player and a seller; Infinity when either is gone or the player is down.
  const reach = (world: World, playerId: string, sellerId: string): number => {
    const snapshot = world.snapshot();
    const snap = snapshot.players.find((entry) => entry.playerId === playerId);
    const seller = snapshot.sellers?.find((entry) => entry.id === sellerId);
    return snap && seller && snap.downed === null ? Math.hypot(snap.pos.x - seller.x, snap.pos.z - seller.z) : Infinity;
  };

  const tell = (playerId: string, sellerId: string, result: Omit<HaggleResultMessage, 'type' | 'sellerId'>) => host.send(playerId, { type: 'haggleResult', sellerId, ...result });

  // A seller stopped at a friend: what he offers and his first price.
  const openOffer = (world: World, playerId: string, sellerId: string) => {
    const id = character(playerId);
    const post = world.course.market?.posts.find((entry) => entry.id === sellerId);
    if (!id || !post) return world.dismissSeller(sellerId);
    const goods = offerFor(id, post.goods, host.random);
    const haggle = startHaggle(goods.id, host.random);
    offers.set(sellerId, { playerId, haggle });
    host.send(playerId, { type: 'offer', sellerId, itemId: goods.id, name: goods.name, kind: goods.kind, price: haggle.price, rounds: HAGGLE_ROUNDS });
  };

  const closeOffer = (world: World, sellerId: string) => {
    offers.delete(sellerId);
    world.dismissSeller(sellerId);
  };

  const sell = (world: World, playerId: string, id: CharacterId, sellerId: string, itemId: string, price: number): boolean => {
    const sold = settle(week!, id, itemId, price, host.random);
    if (!sold.ok) {
      if (sold.reason !== 'not_enough_cash') return false;
      tell(playerId, sellerId, { outcome: 'noCash' });
      return true;
    }
    week = withMoment(sold.week, { day: 'monday', kind: 'souvenirs', friends: [id], numbers: { count: sold.week.friends[id].souvenirs.length } });
    closeOffer(world, sellerId);
    tell(playerId, sellerId, { outcome: 'bought', price, itemId, fake: sold.fake, ...(sold.fake ? { fakeText: soukItem(itemId)!.fake } : {}) });
    dirty = true;
    return true;
  };

  const returnToVilla = (finished: boolean, current: World) => {
    const was = away;
    if (finished && was) week = goalDone(week!, was.goalId, present());
    goToVilla(current);
  };

  const enterOpening = (index: number) => {
    away = { kind: 'opening', goalId: dayOf(week!).opening![index]!.goalId, index };
  };

  // An opening world is not a story world, so that the arrival's on-foot win and its enemies work.
  const startOpening = (index: number) => {
    host.swapWorld(buildStoryWorld(dayOf(week!).opening![index]!.courseId, false), dayOf(week!).opening![index]!.courseId);
    newWorldState();
    enterOpening(index);
  };

  const startGolf = (goalId: string) => {
    const next = buildStoryWorld('primegolf', true);
    host.swapWorld(next, 'primegolf');
    newWorldState();
    away = { kind: 'golf', goalId, index: 0 };
    next.golfStart(new Map(host.connected().map((player) => [player.playerId, player.characterId])));
    sendState();
  };

  // The race: the buggy on Agafay with everyone seated, the driver first in join order; the clock and needs pause.
  const startRace = (goalId: string) => {
    const next = buildStoryWorld(AGAFAY_ID, false, BUGGY_ID, true, true);
    host.swapWorld(next, AGAFAY_ID);
    newWorldState();
    away = { kind: 'race', goalId, index: 0 };
    for (const id of CHARACTER_IDS.filter((entry) => !present().includes(entry))) host.broadcast({ type: 'toast', text: `${CHARACTER_NAMES[id]} is at the WC` });
    sendState();
  };

  // The race was won: the medal's happiness goes to the present friends and the group goes on to the camp.
  const raceWon = (current: World) => {
    const finished = away!;
    const time = current.status().elapsed;
    const target = current.course.targetTime;
    const result = raceResult(time, target);
    for (const id of present()) week!.friends[id].happiness = Math.max(0, Math.min(100, week!.friends[id].happiness + result.happiness));
    week = goalDone(week!, finished.goalId, present());
    week = withMoment(week, { day: 'monday', kind: 'buggyMedal', friends: present(), numbers: { medal: MEDAL_PLACES[result.medal], seconds: Math.max(1, Math.round(time)) } });
    bringHealthHome(current);
    host.broadcast({ type: 'raceResult', time, target, medal: result.medal });
    host.swapWorld(buildStoryWorld(CAMP_ID, true, BUGGY_ID), CAMP_ID);
    newWorldState();
    away = { kind: 'camp', goalId: finished.goalId, index: 0 };
    sendState();
  };

  // To the restaurant: everyone in the Lodgy, at night, with a first-aid kit each.
  const startDrive = (current: World) => {
    const goal = dayOf(week!).goals.find((entry) => entry.kind === 'drive')!;
    bringHealthHome(current);
    const absent = CHARACTER_IDS.filter((id) => !present().includes(id));
    const next = buildStoryWorld(QUARTER_ID, true, LODGY_ID, true, false, EVENING);
    newWorldState();
    away = { kind: 'drive', goalId: goal.id, index: 0 };
    tuesday.arrive(next);
    host.swapWorld(next, QUARTER_ID, EVENING);
    for (const id of absent) host.broadcast({ type: 'toast', text: `${CHARACTER_NAMES[id]} is at the WC` });
    sendState();
  };

  // To the riad: everyone in the Lodgy, in the rain, with a first-aid kit each.
  const startJam = (current: World) => {
    const goal = dayOf(week!).goals.find((entry) => entry.kind === 'jam')!;
    bringHealthHome(current);
    const absent = CHARACTER_IDS.filter((id) => !present().includes(id));
    const look = lookOf(dayOf(week!), false);
    const next = buildStoryWorld(JAM_ID, true, LODGY_ID, true, false, look);
    newWorldState();
    away = { kind: 'jam', goalId: goal.id, index: 0 };
    wednesday.arrive(next);
    host.swapWorld(next, JAM_ID, look);
    for (const id of absent) host.broadcast({ type: 'toast', text: `${CHARACTER_NAMES[id]} is at the WC` });
    sendState();
  };

  // The massage: in the riad, the car out of reach.
  const goToRiad = (current: World, goalId: string) => {
    bringHealthHome(current);
    const look = lookOf(dayOf(week!), false);
    const next = buildStoryWorld(RIAD_ID, true, LODGY_ID, false, false, look);
    newWorldState();
    away = { kind: 'massage', goalId, index: 0 };
    host.swapWorld(next, RIAD_ID, look);
    massage.begin(next, wednesday.late());
    sendState();
  };

  // Home by night through the storm, everyone in the car.
  const startStorm = (current: World, goalId: string) => {
    bringHealthHome(current);
    const look = lookOf(dayOf(week!), true);
    const next = buildStoryWorld(STORM_ID, true, LODGY_ID, false, false, look);
    newWorldState();
    away = { kind: 'storm', goalId, index: 0 };
    storm.begin(next, wednesday.seats());
    host.swapWorld(next, STORM_ID, look);
    sendState();
  };

  // Home at 23:00, at night, whatever the clock said when the group left.
  const endEvening = (current: World) => {
    bringHealthHome(current);
    swapToVilla(true);
    newWorldState();
    week!.clock = STORY_DAY_SECONDS;
    startNight();
  };

  // The restaurant and the casino: at night, on foot, the car out of reach and nobody to be hurt.
  const goToPlace = (current: World, kind: 'dinner' | 'casino', goalId: string) => {
    const courseId = kind === 'dinner' ? PALAIS_ID : CASINO_ID;
    bringHealthHome(current);
    const next = buildStoryWorld(courseId, true, LODGY_ID, false, false, EVENING);
    newWorldState();
    away = { kind, goalId, index: 0 };
    host.swapWorld(next, courseId, EVENING);
    sendState();
  };

  // On to the next part of the evening, or home.
  const eveningNext = (current: World) => {
    const goal = eveningGoals().find((entry) => pending(entry.id));
    if (goal?.kind === 'dinner' || goal?.kind === 'casino') return goToPlace(current, goal.kind, goal.id);
    if (goal?.kind === 'massage') return goToRiad(current, goal.id);
    if (goal?.kind === 'storm') return startStorm(current, goal.id);
    return endEvening(current);
  };

  // Finishing an opening world marks its goal done and moves on; the last one leads to the villa.
  const openingDone = (current: World) => {
    const finished = away!;
    week = goalDone(week!, finished.goalId, present());
    const opening = dayOf(week).opening!;
    if (finished.index + 1 >= opening.length) return goToVilla(current);
    bringHealthHome(current);
    startOpening(finished.index + 1);
    sendState();
  };

  // The best score, and the coffee the worst player paid.
  const recordGolf = (state: GolfState, before: Week) => {
    const score = (id: CharacterId) => (state.scores[id] ?? []).reduce((sum, points) => sum + points, 0);
    const best = state.order.reduce<CharacterId | null>((top, id) => (top === null || score(id) > score(top) ? id : top), null);
    if (best) week = withMoment(week!, { day: 'sunday', kind: 'golfBest', friends: [best], numbers: { points: score(best) } });
    for (const id of state.order) {
      const dh = before.friends[id].cash - week!.friends[id].cash;
      if (dh > 0) week = withMoment(week!, { day: 'sunday', kind: 'coffeePaid', friends: [id], numbers: { dh } });
    }
  };

  // The game is over: the week takes the results and the goal is done; the group leaves after the scoreboard.
  const golfOver = (world: World) => {
    const state = world.golfState();
    if (state) {
      const before = week!;
      week = golfResults(state, week!);
      recordGolf(state, before);
    }
    week = goalDone(week!, away!.goalId, present());
    golfLeaveIn = GOLF_SCOREBOARD_SECONDS;
    dirty = true;
  };

  const endOfDay = () => {
    const w = week!;
    const done = w.goals.filter((goal) => goal.status === 'done').map((goal) => goal.id);
    const missed = missedGoals(w.goals);
    const skipped = w.goals.filter((goal) => goal.status === 'skipped').map((goal) => goal.id);
    const summary: ServerMessage = { type: 'daySummary', day: w.day, done, missed, skipped, ...(moments ? { flight: moments } : {}) };
    week = endDay(w, missed, present());
    const skipped5 = SKIPPED_DAYS[week.day];
    week = skipDay(week);
    kept = null;
    save();
    running = false;
    host.broadcast(summary);
    if (skipped5 && week.day !== w.day + 1) host.broadcast({ type: 'toast', text: skipped5 });
    host.toLobby();
  };

  // Friday begins with the alarm, in the villa at night.
  const startMorningIfDue = () => {
    if (!friday.morningDue()) return;
    friday.startMorning();
    away = { kind: 'morning', goalId: '', index: 0 };
    host.relight(EVENING);
  };

  const goToLanes = (current: World) => {
    bringHealthHome(current);
    const next = buildStoryWorld(LANES_ID, true, LODGY_ID, false, false, EVENING);
    newWorldState();
    away = { kind: 'morning', goalId: '', index: 0 };
    friday.arriveLanes();
    host.swapWorld(next, LANES_ID, EVENING);
    sendState();
  };

  const goToBalloon = (current: World) => {
    bringHealthHome(current);
    const next = buildStoryWorld(BALLOON_ID, true, LODGY_ID, false, false, EVENING);
    newWorldState();
    away = { kind: 'morning', goalId: '', index: 0 };
    flight = createFlightRun(evening, friday.flight()!);
    flight.before(next);
    host.swapWorld(next, BALLOON_ID, EVENING);
    sendState();
  };

  // The flight owned health, so the week has it already.
  const landed = () => {
    moments = flight!.moments;
    friday.flown();
    friday.home();
    swapToVilla(false);
    newWorldState();
    host.broadcast({ type: 'toast', text: LANDED_LINE });
    sendState();
  };

  // Everyone in the Lodgy, half a tank, a first-aid kit each. Not a story world: its road burns fuel and has its enemies.
  const startAirportDrive = (current: World) => {
    const goal = dayOf(week!).goals.find((entry) => entry.kind === 'carReturn')!;
    bringHealthHome(current);
    const absent = CHARACTER_IDS.filter((id) => !present().includes(id));
    const next = buildStoryWorld(AIRPORT_ROAD_ID, false, LODGY_ID, true, false, DAYLIGHT);
    next.applyCarry({ ...next.carryOut(), fuel: SATURDAY_FUEL, health: 1 });
    newWorldState();
    away = { kind: 'airport', goalId: goal.id, index: 0 };
    saturday.arrive(next);
    host.swapWorld(next, AIRPORT_ROAD_ID, DAYLIGHT);
    for (const id of absent) host.broadcast({ type: 'toast', text: `${CHARACTER_NAMES[id]} is at the WC` });
    sendState();
  };

  // A stage of the airport, with no health, needs or clock.
  const startStage = (build: Extract<SideBuild, { kind: 'carReturn' | 'lounge' | 'trolley' }>) => enterSide(build.kind, dayOf(week!).goals.find((entry) => entry.kind === build.kind)!.id, host.buildSide(build));

  const filming = () => ({ kind: 'lounge' as const, suits: CHARACTER_IDS.filter((id) => week!.friends[id].outfit !== null) });

  const enterSide = (kind: 'carReturn' | 'lounge' | 'trolley' | 'flight' | 'home', goalId: string, next: SideStage) => {
    newWorldState();
    mirrored.clear();
    away = { kind, goalId, index: 0 };
    ride = next;
    saturday.toPlane();
    host.swapSide(next);
    sendState();
  };

  // The goal of the ending that a kind of stage does.
  const goalOf = (kind: 'flightHome' | 'walkHome') => dayOf(week!).goals.find((entry) => entry.kind === kind)!.id;

  const startFlight = () => enterSide('flight', goalOf('flightHome'), host.buildSide({ kind: 'flight', moments: week!.moments }));

  // Made once: a week already has them when its ending is watched again.
  const cards = () => week!.cards ?? cardsFor(CHARACTER_IDS, week!.moments, friendFacts(week!), hashSeed(host.noun));

  const startRide = () => {
    const made = cards();
    if (!replay) week = { ...week!, cards: made };
    enterSide('home', replay ? '' : goalOf('walkHome'), host.buildSide({ kind: 'metro', cards: made }));
  };

  // From the villa, on foot: the friends who are not here are named once.
  const leaveVilla = (to: Exclude<Leaving, 'road'>, current: World) => {
    const absent = CHARACTER_IDS.filter((id) => !present().includes(id));
    bringHealthHome(current);
    if (to === 'flight') return startFlight();
    if (to === 'home') return startRide();
    startStage(to === 'lounge' ? filming() : { kind: 'trolley' });
    for (const id of absent) host.broadcast({ type: 'toast', text: `${CHARACTER_NAMES[id]} is at the WC` });
  };

  // The last words are over, or nobody is left to hear them.
  const endRide = () => {
    if (!replay) {
      week = { ...goalDone(week!, away!.goalId, present()), finished: true };
      kept = storyCheckpoint(week);
      save();
    }
    running = false;
    replay = false;
    host.toLobby();
  };

  // How close it was, from the run as the friends saw it end.
  const recordPlane = () => {
    const view = host.connected().map((player) => ride!.viewFor(player.playerId)).find((entry) => entry?.kind === 'trolley');
    if (view?.kind !== 'trolley') return;
    const { left } = view.run;
    const kind = left >= 0 ? 'planeOnTime' : 'planeLate';
    week = withMoment(week!, { day: 'saturday', kind, friends: present(), numbers: { seconds: left >= 0 ? Math.round(left) : Math.max(1, Math.round(-left)) } });
  };

  // After one of the airport's stages stepped.
  const stageStep = (effects: readonly SideEffect[]) => {
    ticks += 1;
    if (boardIn !== null) {
      boardIn -= TICK_DT;
      // Through the plane's door.
      if (boardIn <= 1e-9) {
        boardIn = null;
        return startFlight();
      }
    } else {
      const done = effects.find((effect): effect is Extract<RunEffect | InspectionEffect | LoungeEffect, { kind: 'done' }> => effect.kind === 'done');
      if (done && 'shares' in done) {
        // Those the sheet names pay, in its order; a free return's happiness is part of the settling.
        const paid = Object.keys(done.shares) as CharacterId[];
        week = goalDone(settleReturn(week!, paid, done.bill), away!.goalId, paid);
        week = withMoment(week, { day: 'saturday', kind: 'carCost', friends: paid, numbers: { dh: done.bill.total } });
        keep();
        return startStage(filming());
      }
      if (done) {
        for (const id of present()) week!.friends[id].happiness = Math.min(100, week!.friends[id].happiness + done.happiness);
        week = goalDone(week!, away!.goalId, present());
        if ('results' in done) {
          // A friend is remembered by one video: his best, so that one last.
          for (const { star, likes } of [...done.results].sort((a, b) => a.likes - b.likes)) week = withMoment(week, { day: 'saturday', kind: 'video', friends: [star], numbers: { likes: Math.max(1, likes) } });
          keep();
          return startStage({ kind: 'trolley' });
        }
        boardIn = SOON_SECONDS;
        recordPlane();
      }
    }
    if (dirty || ticks % TICK_RATE === 0) sendState();
  };

  const stepEnding = (effects: readonly SideEffect[]) => {
    ticks += 1;
    if (away!.kind === 'flight' && effects.some((effect) => effect.kind === 'done')) {
      week = goalDone(week!, away!.goalId, present());
      keep();
      return startRide();
    }
    if (away!.kind === 'home' && effects.some((effect) => effect.kind === 'over')) return endRide();
    if (dirty || ticks % TICK_RATE === 0) sendState();
  };

  const dayLost = (current: World) => {
    moments = null;
    week = loseDay(week!);
    kept = null;
    tuesday.newDay();
    wednesday.newDay();
    friday.newDay();
    saturday.newDay();
    host.dayRestarted();
    declined.clear();
    setGoals();
    save();
    if (dayOf(week).opening) startOpening(0);
    else {
      swapToVilla(false);
      newWorldState();
      startMorningIfDue();
      // Who was in the villa keeps it, and will not say `loaded` again.
      if (current.course.id === VILLA_ID) for (const player of host.connected()) friday.loaded(player.playerId);
    }
    host.broadcast({ type: 'toast', text: 'Day lost' });
    // The morning's clothes are back on.
    host.changed();
    sendState();
  };

  const startNight = () => {
    nightSince = week!.clock;
    // The villa of a rainy day darkens where it stands.
    if (away === null && rainy(dayOf(week!))) host.relight(lookOf(dayOf(week!), true)!);
    host.broadcast({ type: 'toast', text: 'Go to bed' });
    sendState();
  };

  // Rafael's shots can hit an ally while his anger is full: the first one along the ray takes the gun's damage.
  const friendlyFire = (world: World, event: WorldEvent, shooter: string) => {
    if (!event.pos || !event.to) return;
    refreshView(world);
    const from = event.pos;
    const to = event.to;
    const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const steps = Math.max(1, Math.ceil(length / SHOT_STEP));
    const allies = view.filter((snap) => snap.playerId !== shooter && snap.downed === null && snap.seat === null && host.characterOf(snap.playerId) !== undefined && present().includes(host.characterOf(snap.playerId)!));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const z = from.z + (to.z - from.z) * t;
      const hit = allies.find((snap) => Math.hypot(x - snap.pos.x, z - snap.pos.z) <= PLAYER_RADIUS + 0.1 && y >= snap.pos.y - 0.05 && y <= snap.pos.y + PLAYER_HEIGHT);
      if (hit) {
        world.debugHurt(hit.playerId, GUN_DAMAGE);
        return;
      }
    }
  };

  // At the camp only the table works: it completes the camp's pending goals, and the group leaves once none is left.
  const onCampSpot = (world: World, event: WorldEvent) => {
    if (!event.playerId || !event.spotId || event.spotKind !== 'kitchen' || !character(event.playerId)) return;
    const spot = world.course.spots?.find((entry) => entry.id === event.spotId);
    if (!spot) return;
    refreshView(world);
    completeGoals('kitchen', spot.pos);
    const day = dayOf(week!);
    const waiting = day.goals.some((goal) => goal.venue === CAMP_ID && week!.goals.some((entry) => entry.id === goal.id && entry.status === 'pending'));
    if (!waiting && campLeaveIn === null) campLeaveIn = LUNCH_RETURN_SECONDS;
  };

  const onSpot = (world: World, event: WorldEvent) => {
    if (away?.kind === 'camp') return onCampSpot(world, event);
    if ((away && away.kind !== 'souk') || !event.playerId || !event.spotId || !event.spotKind) return;
    const id = character(event.playerId);
    if (!id) return;
    const spot = world.course.spots?.find((entry) => entry.id === event.spotId);
    if (!spot) return;
    refreshView(world);
    switch (event.spotKind) {
      case 'kitchen': {
        // Nandan eats only pizza, so the kitchen has nothing for him.
        if (id === 'nandan') return;
        // A pending free-meal goal needs no purchase: the group's meal is the goal's.
        const freeGoal = dayOf(week!).goals.some((goal) => goal.spot === 'kitchen' && goal.meal && week!.goals.some((entry) => entry.id === goal.id && entry.status === 'pending'));
        if (freeGoal) return completeGoals('kitchen', spot.pos);
        const item = cheapestFood();
        const bought = buy(week!, id, item);
        if (!bought.ok) return;
        const ate = eat(bought.week, id, item);
        if (!ate.ok) return;
        week = ate.week;
        dirty = true;
        completeGoals('kitchen', spot.pos);
        return;
      }
      case 'chef': {
        if (id !== 'nandan') return;
        const ate = eat(week!, id, 'pizza');
        if (!ate.ok) return;
        week = ate.week;
        dirty = true;
        // The chef is the kitchen's: his pizza counts as the meal.
        completeGoals('kitchen', spot.pos);
        return;
      }
      case 'laptop':
        if (friday.laptopFull(event.spotId, laptops)) return;
        if (!laptops.has(event.playerId)) laptops.set(event.playerId, { spotId: event.spotId, held: 0 });
        completeGoals('laptop', spot.pos);
        return;
      case 'atm': {
        const bank = week!.friends[id].bank;
        if (bank <= 0) return;
        const result = withdraw(week!, id, Math.min(KITCHEN_WITHDRAW, bank));
        if (!result.ok) return;
        week = result.week;
        dirty = true;
        completeGoals('atm', spot.pos);
        return;
      }
      case 'gate': {
        if (!away && saturday.useGate(world, event.playerId)) return;
        if (!away && (tuesday.useGate(event.playerId, nightSince !== null) || wednesday.useGate(event.playerId, nightSince !== null))) return;
        const outingGoal = outingAtGate(dayOf(week!), week!.goals);
        if (outingGoal?.courseId) return startOuting(outingGoal.id, outingGoal.courseId);
        const minigame = minigameAtGate(dayOf(week!), week!.goals);
        if (minigame?.minigame === 'primegolf') startGolf(minigame.id);
        else if (minigame?.minigame === 'buggyRace') startRace(minigame.id);
        if (minigame || away) return;
        const place = resumeAtGate(dayOf(week!), week!.goals);
        // The birthday is reached at night too.
        if (place && (place.kind === 'dinner' || place.kind === 'casino')) return goToPlace(world, place.kind, place.id);
        if (place?.kind === 'massage') return goToRiad(world, place.id);
        if (place?.kind === 'storm') return startStorm(world, place.id);
        if (nightSince !== null) return;
        if (place?.venue === CAMP_ID) goToCamp(world, place.id);
        else if (place?.venue === SOUK_ID) goToSouk(world);
        return;
      }
      case 'tailor':
        // The client opens the picker; the choice comes back as its own message.
        return;
      case 'lounger':
        if (nightSince === null) friday.lie(world, event.playerId, spot);
        return;
      case 'bed':
        if (saturday.useBed(world, event.playerId)) return;
        if (nightSince === null) return friday.lie(world, event.playerId, spot);
        slept.add(event.playerId);
        return;
      case 'board':
        if (friday.useBoard(nightSince !== null)) return;
        completeGoals('board', spot.pos);
        return;
      default:
        // Couch, board and shop: the client reacts to the event; a goal on them is done by the use.
        completeGoals(event.spotKind, spot.pos);
    }
  };

  const stepNeedsNow = (world: World, inputs: ReadonlyMap<string, InputFields>) => {
    const players = host.connected();
    const activity: Partial<Record<CharacterId, Activity>> = {};
    for (const player of players) {
      const input = inputs.get(player.playerId);
      const seat = view.find((snap) => snap.playerId === player.playerId)?.seat;
      if (laptops.has(player.playerId)) activity[player.characterId] = 'vibecoding';
      else if (seat === 'driver' || (input?.sprint === true && (input.moveX !== 0 || input.moveY !== 0))) activity[player.characterId] = 'exerting';
    }
    // The world owns health; the week mirrors it and hands back what hunger cost.
    for (const player of players) {
      const exact = world.debugPlayerHealth(player.playerId);
      const friend = week!.friends[player.characterId];
      if (!mirrored.has(player.playerId)) {
        mirrored.add(player.playerId);
        if (exact > friend.health) pendingHurt.set(player.playerId, (pendingHurt.get(player.playerId) ?? 0) + exact - friend.health);
        else friend.health = exact;
      } else friend.health = exact;
    }
    for (const id of [...mirrored]) if (!players.some((player) => player.playerId === id)) mirrored.delete(id);
    const before = new Map(players.map((player) => [player.playerId, week!.friends[player.characterId].health]));
    week = stepNeeds(week!, NEEDS_EVERY_TICKS * TICK_DT, present(), activity);
    for (const player of players) {
      const lost = before.get(player.playerId)! - week.friends[player.characterId].health;
      const owed = Math.min(100, (pendingHurt.get(player.playerId) ?? 0) + Math.max(0, lost));
      const whole = Math.floor(owed);
      if (whole >= 1) world.debugHurt(player.playerId, whole);
      pendingHurt.set(player.playerId, owed - whole);
    }
  };

  function step(world: World, events: readonly WorldEvent[], inputs: ReadonlyMap<string, InputFields>) {
    const w = week!;
    // The clock is paused in PrimeGolf, in the race and through the evening out.
    if (!clockStopped()) w.clock += TICK_DT;
    ticks += 1;
    if (ticks % VIEW_EVERY_TICKS === 0) refreshView(world);
    for (const event of events) {
      if (event.kind === 'downed' && event.playerId) downedAt.set(event.playerId, downClock());
      else if ((event.kind === 'revive' || event.kind === 'respawn') && event.playerId) downedAt.delete(event.playerId);
      else if (event.kind === 'golfEnd' && away?.kind === 'golf' && golfLeaveIn === null) golfOver(world);
      else if (event.kind === 'spot') {
        onSpot(world, event);
        // A goal done or a change of world: the rest of this tick's events belong to the old world.
        if (host.world() !== world) return;
      } else if (event.kind === 'sellerOffer' && event.playerId && event.sellerId) openOffer(world, event.playerId, event.sellerId);
      else if (event.kind === 'sellerGone' && event.sellerId) {
        const offer = offers.get(event.sellerId);
        if (offer && offers.delete(event.sellerId)) tell(offer.playerId, event.sellerId, { outcome: 'left' });
      } else if (event.kind === 'shot' && event.playerId && character(event.playerId) === 'rafael' && week!.friends.rafael.anger >= RAPH_ANGER_MAX) friendlyFire(world, event, event.playerId);
    }
    for (const [playerId, session] of laptops) {
      if (inputs.get(playerId)?.use !== true) {
        laptops.delete(playerId);
        continue;
      }
      session.held += TICK_DT;
      if (session.held >= VIBECODE_TICK - 1e-6) {
        session.held -= VIBECODE_TICK;
        const id = character(playerId);
        if (id) week = vibecodeTick(week!, id);
        wednesday.vibeTick(playerId, laptops);
        dirty = true;
      }
    }
    if (ticks % NEEDS_EVERY_TICKS === 0 && !clockStopped()) {
      stepNeedsNow(world, inputs);
      // A laptop session ends when the friend walks away.
      for (const [playerId, session] of laptops) {
        const spot = world.course.spots?.find((entry) => entry.id === session.spotId);
        const snap = view.find((entry) => entry.playerId === playerId);
        if (spot && snap && Math.hypot(snap.pos.x - spot.pos.x, snap.pos.z - spot.pos.z) > spot.radius + 1.5) laptops.delete(playerId);
      }
    }
    // A friend who is down with no fall on record is timed from now.
    if (onTheRoad()) {
      // Who got up with the whole group at the checkpoint has no event of it.
      for (const snap of world.snapshot().players) {
        if (snap.downed === null) downedAt.delete(snap.playerId);
        else if (!downedAt.has(snap.playerId)) downedAt.set(snap.playerId, downClock());
      }
      if (away!.kind === 'drive' && tuesday.driveStep(world, events)) return eveningNext(world);
      if (away!.kind === 'jam' && wednesday.jamStep(world, inputs)) return eveningNext(world);
      if (away!.kind === 'airport' && saturday.driveStep(world)) {
        bringHealthHome(world);
        return startStage({ kind: 'carReturn', ...saturday.car()! });
      }
    }
    for (const [playerId, since] of downedAt) {
      if (tuesday.holdsLoss() || wednesday.holdsLoss() || saturday.holdsLoss()) break;
      if (downClock() - since >= STORY_DOWN_LOSE_SECONDS - 1e-6 && character(playerId)) return dayLost(world);
    }
    if (away?.kind === 'souk' && ticks % NEEDS_EVERY_TICKS === 0 && soukLeaveIn === null) checkSouk(world);
    if (away?.kind === 'golf') {
      if (golfLeaveIn !== null) {
        golfLeaveIn -= TICK_DT;
        if (golfLeaveIn <= 1e-9) return goToVilla(world);
      }
    } else if (away?.kind === 'race') {
      if (world.status().state === 'won') return raceWon(world);
    } else if (away?.kind === 'camp') {
      // Night: the group goes to the villa and an undone lunch counts as missed.
      if (week!.clock >= STORY_DAY_SECONDS) return goToVilla(world);
      if (campLeaveIn !== null) {
        campLeaveIn -= TICK_DT;
        if (campLeaveIn <= 1e-9) return leaveCamp(world);
      }
    } else if (away?.kind === 'souk') {
      if (week!.clock >= STORY_DAY_SECONDS) return leaveSouk(world);
      if (soukLeaveIn !== null) {
        soukLeaveIn -= TICK_DT;
        if (soukLeaveIn <= 1e-9) return leaveSouk(world);
      }
    } else if (away?.kind === 'opening') {
      // One move per tick: a win and night at once is a single step.
      if (world.status().state === 'won') return openingDone(world);
      // Night: the group goes to the villa and the rest of the opening counts as missed.
      if (week!.clock >= STORY_DAY_SECONDS) return returnToVilla(false, world);
    } else if (onTheRoad()) {
      // Stepped above.
    } else if (flight) {
      const result = flight.after(world);
      if (result === 'done') return landed();
      if (result === 'lost') {
        host.broadcast({ type: 'toast', text: LOST_LINE });
        return dayLost(world);
      }
    } else if (away?.kind === 'morning') {
      const next = friday.morningStep(world, inputs);
      if (next === 'lanes') return goToLanes(world);
      if (next === 'balloon') return goToBalloon(world);
    } else if (away?.kind === 'dinner') {
      if (dinner.step(world)) return eveningNext(world);
    } else if (away?.kind === 'casino') {
      if (casino.step(world)) return eveningNext(world);
    } else if (away?.kind === 'massage') {
      const result = massage.step(world);
      if (result === 'lost') return dayLost(world);
      if (result === 'done') return eveningNext(world);
    } else if (away?.kind === 'storm') {
      if (storm.step(world, inputs)) return endEvening(world);
    } else if (away) {
      if (world.status().state === 'won') return returnToVilla(true, world);
      if (week!.clock >= STORY_DAY_SECONDS) return returnToVilla(false, world);
    } else {
      // Saturday has no night at the villa.
      if (nightSince === null && week!.clock >= STORY_DAY_SECONDS && !saturday.today()) startNight();
      friday.villaStep(world, inputs, laptops, nightSince !== null);
      if (tuesday.villaStep(world, inputs, nightSince !== null)) return startDrive(world);
      if (wednesday.villaStep(laptops, nightSince !== null)) return startJam(world);
      const leaving = saturday.villaStep(world, inputs);
      if (leaving === 'road') return startAirportDrive(world);
      if (leaving) return leaveVilla(leaving, world);
      if (nightSince !== null) {
        const everyoneInBed = host.connected().length > 0 && host.connected().every((player) => slept.has(player.playerId));
        if (everyoneInBed || week!.clock - nightSince >= NIGHT_GRACE) return endOfDay();
      }
    }
    if (dirty || ticks % TICK_RATE === 0) sendState();
  }

  return {
    ensureLoaded,
    loaded: () => week !== null,
    active: () => running,
    lobbyInfo: () => (week ? { day: week.day, finishedDays: [...week.finishedDays], ...(week.clock > 0 ? { clock: week.clock } : {}), ...(week.finished ? { finished: true as const, cards: week.cards } : {}) } : undefined),

    reset() {
      week = newWeek();
      kept = null;
      touched = true;
      declined.clear();
      loading ??= Promise.resolve();
      save();
      host.changed();
    },

    // The story state as it stands, for a friend who joins while the world is stopped.
    state: (playerId?: string): ServerMessage => stateMessage(playerId === undefined ? undefined : character(playerId)),

    // Before the world steps: the basket moves first.
    beforeStep(world: World) {
      flight?.before(world);
    },

    flightBurner(playerId: string, take: boolean) {
      if (running) flight?.burner(playerId, take);
    },
    flightBurn(playerId: string, way: 1 | -1) {
      if (running) flight?.burn(playerId, way);
    },
    flightGrab(playerId: string, what: string) {
      if (running) flight?.grab(playerId, what);
    },
    flightHelp(playerId: string, other: CharacterId | null) {
      if (running) flight?.help(playerId, other);
    },

    // Tests only.
    debugFlight: () => flight?.debug() ?? null,
    debugCarReturn: () => saturday.car(),

    // The room built the villa world and is in play.
    begin() {
      running = true;
      touched = true;
      declined.clear();
      tuesday.newDay();
      wednesday.newDay();
      friday.newDay();
      saturday.newDay();
      moments = null;
      boardIn = null;
      replay = false;
      hushNoLonger(week!);
      // Saved in the middle of this day when it was another: it starts from its morning.
      if (week!.clock > 0 && savedBeforeDay(dayOf(week!), week!.goals)) {
        week = { ...week!, clock: 0, goals: [] };
        kept = null;
      }
      const opening = nextOpening();
      if (week!.clock > 0) {
        const saved = week!.goals;
        week = { ...week!, goals: resumeGoals(dayOf(week!), saved, present()) };
        saturday.resumed(saved);
      } else setGoals();
      newWorldState();
      if (opening >= 0) enterOpening(opening);
      if (groupLeft()) tuesday.eveningOver();
      startMorningIfDue();
      sendState();
    },

    // The ending of a finished week, once more; the room is already in play.
    watch() {
      running = true;
      replay = true;
      startRide();
    },

    finished: (): boolean => week?.finished === true,

    // The world the day starts in: the first of its opening, or the villa.
    firstStage: (): { courseId: string; story: boolean; look?: Look } => {
      const first = dayOf(week!).opening?.[nextOpening()];
      if (first) return { courseId: first.courseId, story: false };
      const look = friday.morningDue() ? EVENING : lookOf(dayOf(week!), eveningDone());
      return { courseId: VILLA_ID, story: true, ...(look ? { look } : {}) };
    },

    buildWorld: (courseId: string, story: boolean, look?: Look) => buildStoryWorld(courseId, story, undefined, false, false, look),

    // The friends nobody plays sit on the couch while the group is at the villa.
    absent: (): CharacterId[] => (away ? [] : CHARACTER_IDS.filter((id) => !present().includes(id))),

    // The room is leaving the run (admin back to lobby, or the room is freed): the morning is kept.
    abandon() {
      running = false;
      save();
      replay = false;
      // The room starts again from what was saved, as a room that opens it would.
      if (week) week = kept ? storyCheckpoint(kept) : loseDay(week);
    },

    save,

    // A friend's player is about to leave the world: his health at that moment is the one that freezes.
    leaving(playerId: string) {
      if (!running || !week) return;
      const id = host.characterOf(playerId);
      if (!id) return;
      try {
        if (mirrored.has(playerId)) week.friends[id].health = host.world().debugPlayerHealth(playerId);
      } catch {
        // The player was not in the world; the week keeps what it has.
      }
      if (away?.kind === 'golf') host.world().golfSkip(playerId);
      mirrored.delete(playerId);
      tuesday.left(playerId);
      wednesday.left(playerId);
      dinner.left(playerId);
      casino.left(playerId);
      massage.left(playerId);
      friday.left(playerId);
      saturday.left(playerId);
      flight?.left(playerId);
      if (away?.kind === 'storm') storm.left(host.world(), playerId);
      // `downedAt` stays: who reloads while down keeps the time he had left, and only who is connected loses the day.
      if (!onSide()) leftWorlds.set(playerId, { world: host.world(), at: downClock() });
      laptops.delete(playerId);
      pendingHurt.delete(playerId);
      for (const [sellerId, offer] of offers) if (offer.playerId === playerId) closeOffer(host.world(), sellerId);
      dirty = true;
      // The last one gone after the last stop: the week is over all the same.
      if (away?.kind === 'home' && ride!.settled!() && host.connected().every((player) => player.playerId === playerId)) endRide();
    },

    // A friend is back in the world he left: it kept his health, or stood him up at a restart.
    returned(playerId: string) {
      const id = host.characterOf(playerId);
      if (!running || !week || !id || onSide() || leftWorlds.get(playerId)?.world !== host.world()) return;
      const { world, at } = leftWorlds.get(playerId)!;
      friday.returned(playerId);
      flight?.returned(playerId);
      week.friends[id].health = world.debugPlayerHealth(playerId);
      mirrored.add(playerId);
      if (world.snapshot().players.find((entry) => entry.playerId === playerId)?.downed === null) downedAt.delete(playerId);
      // Nobody could revive him while he was away.
      const since = downedAt.get(playerId);
      if (since !== undefined) downedAt.set(playerId, since + downClock() - at);
    },

    // The clothes a friend bought, for everyone's screen.
    outfitOf: (id: CharacterId): OutfitPick | null => week?.friends[id].outfit ?? null,

    // At the tailor's: an outfit, or null for "not today"; false when refused.
    outfit(playerId: string, pick: OutfitPick | null): boolean {
      const id = character(playerId);
      if (!running || !id || away?.kind !== 'souk' || !OUTFIT_BUYERS.includes(id)) return false;
      const world = host.world();
      refreshView(world);
      const snap = view.find((entry) => entry.playerId === playerId);
      const tailor = world.course.spots?.find((entry) => entry.kind === 'tailor');
      if (!snap || snap.downed !== null || !tailor || Math.hypot(snap.pos.x - tailor.pos.x, snap.pos.z - tailor.pos.z) > tailor.radius + TAILOR_SLACK) return false;
      if (pick === null) {
        if (declined.has(id) || week!.friends[id].outfit !== null) return false;
        declined.add(id);
        week!.friends[id].happiness = Math.max(0, Math.min(100, week!.friends[id].happiness + OUTFIT_DECLINE_HAPPINESS));
      } else {
        const bought = buyOutfit(week!, id, pick);
        if (!bought.ok) return false;
        // One picture of all who dressed up.
        const dressed = bought.week.moments.find((m) => m.kind === 'outfits')?.friends ?? [];
        week = withMoment(bought.week, { day: 'monday', kind: 'outfits', friends: [...dressed.filter((other) => other !== id), id], numbers: {} }, (m) => m.kind === 'outfits');
        host.changed();
      }
      checkTailor();
      keep();
      dirty = true;
      return true;
    },

    // An answer to a seller; false when refused.
    haggle(playerId: string, sellerId: string, action: HaggleAction, amount?: number): boolean {
      const id = character(playerId);
      if (!running || !id || away?.kind !== 'souk') return false;
      const world = host.world();
      const offer = offers.get(sellerId);
      if (offer?.playerId !== playerId) {
        // He was already turned down and is walking off: saying it again is the insult.
        const last = refusals.get(sellerId);
        if (action !== 'refuse' || last?.playerId !== playerId || week!.clock - last.at > RUDE_REFUSAL_SECONDS || reach(world, playerId, sellerId) > SELLER_RUDE_REACH) return false;
        refusals.delete(sellerId);
        if (!world.provokeSeller(sellerId, playerId)) return false;
        tell(playerId, sellerId, { outcome: 'rude' });
        return true;
      }
      if (action === 'refuse') {
        refusals.set(sellerId, { playerId, at: week!.clock });
        closeOffer(world, sellerId);
        tell(playerId, sellerId, { outcome: 'refused' });
        return true;
      }
      if (reach(world, playerId, sellerId) > SELLER_REACH) return false;
      if (action === 'accept') return sell(world, playerId, id, sellerId, offer.haggle.itemId, offer.haggle.price);
      if (amount === undefined) return false;
      // Money he does not have buys nothing, and no round goes by.
      if (amount > week!.friends[id].cash) {
        tell(playerId, sellerId, { outcome: 'noCash' });
        return true;
      }
      const judged = counterOffer(offer.haggle, amount, host.random);
      if (judged.outcome === 'accepted') return sell(world, playerId, id, sellerId, offer.haggle.itemId, judged.price);
      if (judged.outcome === 'counter') {
        offer.haggle = judged.haggle;
        tell(playerId, sellerId, { outcome: 'counter', price: judged.price, rounds: HAGGLE_ROUNDS - judged.haggle.round });
        return true;
      }
      closeOffer(world, sellerId);
      tell(playerId, sellerId, { outcome: judged.outcome });
      return true;
    },

    say(playerId: string) {
      const id = character(playerId);
      if (!running || !id) return;
      const result = sayPhrase(week!, id, week!.clock);
      if (result.ok) week = result.week;
    },

    // The complain button; the line shown is picked here so that everyone sees the same one.
    complain(playerId: string): boolean {
      const id = character(playerId);
      // In the carriage and the street, only what the train lets through is said.
      if (!running || !id || away?.kind === 'home') return false;
      // The cooldown runs on the way to the riad too, where the day's clock stands.
      // In the airport the clock stands too.
      const result = complain(week!, id, week!.clock + (away?.kind === 'jam' ? wednesday.elapsed() : onSide() ? ticks * TICK_DT : 0));
      if (!result.ok) return false;
      week = result.week;
      if (away?.kind === 'jam') wednesday.complained();
      host.broadcast({ type: 'complain', playerId, line: Math.min(COMPLAINT_COUNT - 1, Math.floor(host.random() * COMPLAINT_COUNT)) });
      dirty = true;
      return true;
    },

    phone(playerId: string, action: PhoneAction): boolean {
      const id = character(playerId);
      if (!running || !id) return false;
      let result: Result;
      switch (action.kind) {
        case 'withdraw':
          result = withdraw(week!, id, action.amount);
          break;
        case 'phoneBuy':
          result = phoneBuy(week!, id, action.item);
          break;
        case 'buy':
          result = buy(week!, id, action.item);
          break;
        case 'eat':
          result = eat(week!, id, action.item as StoryItemKind);
          break;
        case 'fakeRepublic': {
          const played = fakeRepublic(week!, id, action.pick, host.random);
          if (!played.ok) return false;
          week = played.week;
          host.send(playerId, { type: 'fakeRepublic', pick: action.pick, outcome: played.outcome });
          dirty = true;
          return true;
        }
      }
      if (!result.ok) return false;
      week = result.week;
      dirty = true;
      return true;
    },

    // Tuesday's gym, pool and attendant; false when refused.
    beat(playerId: string, place: string): boolean {
      const counted = running && away === null && tuesday.beat(host.world(), playerId, place);
      if (counted) keep();
      return counted;
    },

    float(playerId: string, on: boolean) {
      if (running && away === null) tuesday.float(playerId, on);
    },

    attendantParks(playerId: string): boolean {
      return running && away?.kind === 'drive' && tuesday.attendantParks(host.world(), playerId);
    },

    // The dinner and the casino; what arrives elsewhere is ignored.
    dinnerAnswer(playerId: string, accept: boolean) {
      if (running && away?.kind === 'dinner') dinner.answer(playerId, accept);
    },

    dinnerBeat(playerId: string, press: BeatPress) {
      if (running && away?.kind === 'dinner') dinner.beat(playerId, press);
      // The turbulence is played with the birthday's beat.
      if (running && away?.kind === 'flight') ride!.beat!(playerId, press);
    },

    gesture(playerId: string, choice: TipGesture, took: number) {
      if (running && away?.kind === 'dinner') dinner.gesture(playerId, choice, took);
    },

    bet(playerId: string, bet: Bet | null): boolean {
      return running && away?.kind === 'casino' && casino.bet(host.world(), playerId, bet);
    },

    betReady(playerId: string, on: boolean) {
      if (running && away?.kind === 'casino') casino.ready(playerId, on);
    },

    // A friend's game has drawn the world.
    arrived(playerId: string) {
      if (running) friday.loaded(playerId);
    },

    // Demo night; what arrives elsewhere is ignored.
    excuse(playerId: string, choice: TipGesture, took: number) {
      if (running && away === null) friday.excuse(playerId, choice, took);
    },
    noise(playerId: string, kind: 'clap' | 'boo') {
      if (running && away === null) friday.noise(playerId, kind);
    },
    demoVote(playerId: string, target: CharacterId) {
      if (running && away === null) friday.vote(playerId, target);
    },

    // PrimeGolf: a shot from the player on turn; false when refused.
    massagePress(playerId: string, lane: Lane, press: BeatPress) {
      if (running && away?.kind === 'massage') massage.press(playerId, lane, press);
    },

    golfShot(playerId: string, shot: { yaw: number; power: number; curve: number }): boolean {
      if (!running || away?.kind !== 'golf' || golfLeaveIn !== null) return false;
      return host.world().golfShot(playerId, shot);
    },

    // After the world stepped; `events` are its events and `inputs` the ones it ran on.
    afterStep(world: World, events: readonly WorldEvent[], inputs: ReadonlyMap<string, InputFields>) {
      step(world, events, inputs);
      keep();
    },

    // After a side stage stepped; `effects` are what happened in it.
    afterSide(effects: readonly SideEffect[]) {
      if (away?.kind === 'flight' || away?.kind === 'home') stepEnding(effects);
      else stageStep(effects);
      keep();
    },

    // Tests only.
    debugWeek: () => week,
  };
}

export type StoryDirector = ReturnType<typeof createStoryDirector>;
