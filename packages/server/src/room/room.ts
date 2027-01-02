import {
  STORY_DAYS,
  type DayDef,
  CAMPAIGN,
  CHAT_BURST,
  CHAT_PHRASES,
  LAST_PHRASES,
  type SideKind,
  CHAT_HISTORY,
  CHAT_REFILL_SECONDS,
  EMOTE_COOLDOWN,
  HELD_SLOT_TIMEOUT,
  WORLD_REBUILD_COOLDOWN,
  DEFAULT_TIME_OF_DAY,
  DEFAULT_WEATHER,
  CHARACTER_IDS,
  PLAYER_COLOURS,
  SERVER_MAX_CATCHUP_STEPS,
  PROP_MOVED_EPSILON,
  type Bet,
  type LoungeChoice,
  type TipGesture,
  RESUME_SECONDS,
  SNAPSHOT_EVERY_TICKS,
  TICK_DT,
  TICK_RATE,
  corridorOf,
  createTrafficFeed,
  createWorld,
  type Flight,
  defaultAppearance,
  firstFreeCharacter,
  getCourse,
  hashSeed,
  mixSeed,
  resultsOf,
  type AdminTool,
  type Appearance,
  type BuiltCourse,
  type ChatMessage,
  type Emote,
  type ErrorReason,
  type PhoneAction,
  type InputFields,
  type Lane,
  type ShopItem,
  type EventMessage,
  type LobbyMessage,
  type Phase,
  type PlayerInput,
  type PropSnapshot,
  type Rapier,
  type ResultsMessage,
  type RoomSettings,
  type ServerMessage,
  type SideEffect,
  type SideSnapshotMessage,
  type SnapshotMessage,
  type StageMessage,
  type Tally,
  type Week,
  type World,
  type WorldCarry,
  type HaggleAction,
  type OutfitPick,
  type CharacterId,
  withBayFront,
} from '@lodgy/shared';
import { createInputQueue, type InputQueue } from './inputQueue';
import { createSellerFeed } from './sellerFeed';
import { CASINO_ID } from './casino';
import { PALAIS_ID } from './dinner';
import { RIAD_ID } from './massage';
import { STORM_ID } from './storm';
import { BALLOON_ID } from './flight';
import { LANES_ID } from './friday';
import { createStoryDirector, VILLA_ID, type Look } from './story';
import type { CarResult } from './saturday';
import { createSideStage, type SideStage } from './sideStage';
import type { Connection, WeekStore } from './types';
import { createMemoryWeekStore } from './weekStore';

// s a side stage that waits is held for the games that have not drawn it.
const SIDE_LOAD_WAIT = 10;

export interface RoomPlayer {
  readonly playerId: string;
  readonly name: string;
  readonly colour: string;
  appearance: Appearance;
  readonly token: string;
  connection: Connection;
  queue: InputQueue;
  // Whether this connection has been sent a full snapshot yet.
  sentFull: boolean;
  // Room-clock time until which this client is building a stage and is sent no snapshots: it could not read them, and would start behind by as many.
  loadingUntil: number;
  ready: boolean;
  // False while the slot is held for a dropped connection.
  connected: boolean;
  // When the current connection joined or rejoined; the admin role passes to the smallest.
  connectedSince: number;
  // When the connection dropped, or null while connected.
  heldSince: number | null;
  // The chat token bucket: tokens left (fractional) at room-clock time chatAt; kept across reconnects.
  chatTokens: number;
  chatAt: number;
  // Room-clock time of the last emote sent on; kept across reconnects.
  emoteAt: number;
  // Kept across stages and reconnects; a new run or story day starts it again.
  tally: Tally;
  // The last ping round trip in ms, 0 before the first.
  ping: number;
}

export interface Room {
  readonly noun: string;
  phase(): Phase;
  playerCount(): number;
  findByToken(token: string): RoomPlayer | undefined;
  findById(playerId: string): RoomPlayer | undefined;
  // Names are compared ignoring case.
  nameTaken(name: string): boolean;
  // add and replaceConnection do not announce; the caller sends welcome first, then calls announce.
  add(name: string, token: string, connection: Connection, now?: number): RoomPlayer;
  // Hands a held or connected slot to a new connection and returns the old connection, or null for a held slot.
  rejoin(player: RoomPlayer, connection: Connection, now: number): Connection | null;
  // A closed or dropped connection keeps its slot, marked disconnected, for HELD_SLOT_TIMEOUT.
  hold(player: RoomPlayer, now: number): void;
  // Frees the slots held for HELD_SLOT_TIMEOUT or more.
  expireHeld(now: number): void;
  // Frees the target's slot at once; on success the server tells a connected target and closes it. A target that is unknown or the admin itself is bad_message.
  kick(by: RoomPlayer, playerId: string): ErrorReason | null;
  // Sends the lobby message to every player.
  announce(): void;
  // After the lobby message to a joiner: sends the last results to a player who joins while they are shown, then the chat history, oldest first.
  catchUp(player: RoomPlayer): void;
  // The lobby and run commands answer the reason they were refused, or null. The checks run in the order not_admin, bad_phase, not_ready.
  setReady(player: RoomPlayer, ready: boolean): ErrorReason | null;
  // Lobby only; refused with bad_phase, then character_taken when another player, held ones included, has that character.
  setAppearance(player: RoomPlayer, appearance: Appearance): ErrorReason | null;
  configure(by: RoomPlayer, settings: RoomSettings): ErrorReason | null;
  start(by: RoomPlayer): ErrorReason | null;
  restartCheckpoint(by: RoomPlayer): ErrorReason | null;
  restartCourse(by: RoomPlayer): ErrorReason | null;
  // While playing: stops the world, or starts the countdown that moves it again.
  pause(by: RoomPlayer, on: boolean): ErrorReason | null;
  adminTool(by: RoomPlayer, tool: AdminTool): ErrorReason | null;
  // Story mode, while playing: the phone and shop menu; a refused action answers cannot_buy.
  phone(player: RoomPlayer, action: PhoneAction): ErrorReason | null;
  // Story mode, in the souk: an answer to a seller, and a choice at the tailor's (null is "not today").
  haggle(player: RoomPlayer, sellerId: string, action: HaggleAction, amount?: number): ErrorReason | null;
  outfit(player: RoomPlayer, pick: OutfitPick | null): ErrorReason | null;
  // Story mode, Tuesday: a press on the gym's beat, floating in the pool, the attendant's offer taken; ignored silently when refused.
  beat(player: RoomPlayer, place: string): void;
  float(player: RoomPlayer, on: boolean): void;
  attendantParks(player: RoomPlayer): void;
  // The birthday night; only a refused bet is answered.
  dinnerAnswer(player: RoomPlayer, accept: boolean): void;
  dinnerBeat(player: RoomPlayer, beat: number, off: number): void;
  massagePress(player: RoomPlayer, lane: Lane, beat: number, off: number): void;
  gesture(player: RoomPlayer, choice: TipGesture, took: number): void;
  // The lounge's answer to a comment; ignored silently elsewhere.
  pose(player: RoomPlayer, choice: LoungeChoice, took: number): void;
  // The player's game has drawn the world it was sent.
  loaded(player: RoomPlayer): void;
  // Demo night.
  flightBurner(player: RoomPlayer, take: boolean): void;
  flightBurn(player: RoomPlayer, way: 1 | -1): void;
  flightGrab(player: RoomPlayer, what: string): void;
  flightHelp(player: RoomPlayer, id: CharacterId | null): void;
  excuse(player: RoomPlayer, choice: TipGesture, took: number): void;
  clap(player: RoomPlayer): void;
  boo(player: RoomPlayer): void;
  demoVote(player: RoomPlayer, target: CharacterId): void;
  bet(player: RoomPlayer, bet: Bet | null): ErrorReason | null;
  betReady(player: RoomPlayer, on: boolean): void;
  // Story mode, while playing: Luiz's complaint; ignored silently when refused.
  complain(player: RoomPlayer): void;
  // Story mode, in PrimeGolf: a shot from the player on turn; ignored silently when refused.
  golfShot(player: RoomPlayer, shot: { yaw: number; power: number; curve: number }): void;
  // Lobby only, admin only: starts the story week over.
  resetWeek(by: RoomPlayer): ErrorReason | null;
  toLobby(by: RoomPlayer): ErrorReason | null;
  // Admin, in the lobby of a finished week: line 14 and the walk once more.
  watchEnding(by: RoomPlayer): ErrorReason | null;
  // Selects the next campaign course and enters the lobby; refused on the last course or one outside the campaign.
  next(by: RoomPlayer): ErrorReason | null;
  // Relays a valid chat line to every connected player and keeps it in the history; a player with no token left is ignored silently.
  chat(player: RoomPlayer, text: string, now: number): void;
  pushInput(player: RoomPlayer, input: PlayerInput): void;
  // Holds the player's snapshots back until `until`; a time already past lets them go on, with a full one first.
  setLoading(player: RoomPlayer, until: number): void;
  // Relays an emote to every connected player when the player is on foot in a run and the cooldown has passed; otherwise ignored silently.
  emote(player: RoomPlayer, emote: Emote, now: number): void;
  // Spends the crew's coins on an item at a fuel station's counter; applies at once.
  buy(player: RoomPlayer, item: ShopItem): 'ok' | 'cannot_buy';
  // Runs the simulation ticks that are due at `now` and broadcasts snapshots.
  update(now: number): void;
  // When the last player left, or null while anyone is connected.
  emptySince(): number | null;
  // Whether anyone with a token other than the creator's has ever joined.
  everJoinedByOthers(): boolean;
  // Tests only.
  debugWorld(): World | null;
  // Tests only: the story week, or null before it has loaded.
  debugWeek(): Week | null;
  // Tests only.
  debugFlight(): Flight | null;
  // Tests only: what the car return was handed.
  debugCarReturn(): CarResult | null;
  // Tests only: the side stage in place of a world.
  debugSide(): SideStage | null;
  dispose(): void;
}

export interface RoomConfig {
  noun: string;
  // Tests only: a course to use instead of the id's, for each id listed.
  courses?: Readonly<Record<string, BuiltCourse>>;
  // The courses in play order; defaults to CAMPAIGN.
  campaign?: readonly string[];
  // Where story mode keeps the week; defaults to this room's own memory.
  weekStore?: WeekStore;
  // The story's days; defaults to STORY_DAYS (tests only).
  days?: Readonly<Record<number, DayDef>>;
  // A number in [0, 1) for Fake Republic and the complaint line; defaults to Math.random.
  random?: () => number;
  // Failures that do not stop the room (a store that cannot load or save).
  log?: (message: string, error?: unknown) => void;
}

const movedSince = (a: PropSnapshot, b: PropSnapshot) =>
  Math.abs(a.pos.x - b.pos.x) > PROP_MOVED_EPSILON ||
  Math.abs(a.pos.y - b.pos.y) > PROP_MOVED_EPSILON ||
  Math.abs(a.pos.z - b.pos.z) > PROP_MOVED_EPSILON ||
  Math.abs(a.rot.x - b.rot.x) > PROP_MOVED_EPSILON ||
  Math.abs(a.rot.y - b.rot.y) > PROP_MOVED_EPSILON ||
  Math.abs(a.rot.z - b.rot.z) > PROP_MOVED_EPSILON ||
  Math.abs(a.rot.w - b.rot.w) > PROP_MOVED_EPSILON;

export function createRoom(rapier: Rapier, config: RoomConfig, createdAt: number): Room {
  const campaign = config.campaign ?? CAMPAIGN;
  let phase: Phase = 'lobby';
  // Only exists while playing, and frozen while the results are shown.
  let world: World | null = null;
  // A story stage with no world; never both.
  let side: SideStage | null = null;
  // What happened on it since the last snapshot.
  let sideEffects: SideEffect[] = [];
  // Who has drawn the stage, and s of running time it has waited for them (null once it has begun).
  const loaded = new Set<string>();
  let waited: number | null = null;
  let settings: RoomSettings = { courseId: campaign[0]!, vehicleId: 'lodgy', timeOfDay: DEFAULT_TIME_OF_DAY, weather: DEFAULT_WEATHER, chain: false, mode: 'race' };
  let lastResults: ResultsMessage | null = null;
  // The latest final time of each course finished since the room was created.
  const finished = new Map<string, number>();
  // The stage a chained run is on, or null outside one; it stays set while the chain's results are shown.
  let chainIndex: number | null = null;
  // What the current stage of a chained run began with, or null on the first stage until it restarts.
  let stageCarry: WorldCarry | null = null;
  // Kept in the order players joined.
  const players: RoomPlayer[] = [];
  let nextPlayerNumber = 1;
  let adminId: string | null = null;
  // Ticks since the run started, and how many of them the current world has run.
  let tick = 0;
  let worldTicks = 0;
  // Added to a world's tick so that tick numbers keep rising across the worlds of one run.
  let tickOffset = 0;
  // The time at which tick 0 would have run, given the ticks simulated so far.
  let startTime = createdAt;
  // The time of the latest update; a run starts counting from it.
  let lastNow = createdAt;
  let lastBuild = Number.NEGATIVE_INFINITY;
  // Runs started in this room; a course restart keeps its number, so the item drop layout stays.
  let runNumber = 0;
  let emptySince: number | null = createdAt;
  // The land beside the road of a course that has one is built when the room or its lobby picks the course, not at the first start.
  const warm = (courseId: string) => {
    const course = config.courses?.[courseId] ?? getCourse(courseId);
    corridorOf(course);
  };
  warm(settings.courseId);
  // The first token to join is the creator's.
  let creatorToken: string | null = null;
  let joinedByOthers = false;
  // The last CHAT_HISTORY chat lines; chatId counts lines from 1 and is never reset.
  // With each line, who it reached; all, where a stage did not limit it.
  const chatHistory: { line: ChatMessage; heard: Set<string> | null }[] = [];
  // The side stage each friend's page was last told it is on.
  const toldSide = new Map<string, SideKind>();
  let chatId = 0;

  const broadcast = (message: ServerMessage) => {
    const data = JSON.stringify(message);
    for (const player of players) if (player.connected) player.connection.send(data);
  };

  let tallyAt = Number.NEGATIVE_INFINITY;
  let tallyChanged = false;
  const newTally = (): Tally => ({ knockouts: 0, revives: 0, downs: 0 });
  const tallyMessage = (): ServerMessage => ({ type: 'tally', players: Object.fromEntries(players.map((player) => [player.playerId, { ...player.tally, ping: player.ping }])) });
  const resetTallies = () => {
    for (const player of players) player.tally = newTally();
    tallyChanged = true;
  };
  const count = (playerId: string | undefined, key: keyof Tally) => {
    const player = players.find((entry) => entry.playerId === playerId);
    if (!player) return;
    player.tally[key] += 1;
    tallyChanged = true;
  };
  // At most once per second for a change, else every 3 s for the ping.
  const sendTally = (now: number) => {
    if (phase !== 'playing' || now - tallyAt < (tallyChanged ? 1 : 3) - 1e-6) return;
    tallyAt = now;
    tallyChanged = false;
    broadcast(tallyMessage());
  };

  let paused = false;
  // Room-clock time at which a paused world moves again, null while nobody has resumed.
  let resumeAt: number | null = null;
  // A story command is heard while the world runs.
  const inStory = (player: RoomPlayer) => phase === 'playing' && !paused && storyCourse !== null && player.connected;
  const clearPause = () => {
    paused = false;
    resumeAt = null;
  };

  // The course the story's world is on (the villa or an outing's stage), empty on a side stage, or null outside a story run.
  let storyCourse: string | null = null;
  // The story world's own time of day and weather, or null where the lobby's hold.
  let storyLook: Look | null = null;

  const broadcastLobby = () => {
    broadcast({
      type: 'lobby',
      room: config.noun,
      phase,
      players: players.map(({ playerId, name, colour, ready, connected, appearance }) => {
        const outfit = settings.mode === 'story' ? director.outfitOf(appearance.characterId) : null;
        return { playerId, name, colour, ready, connected, appearance: { ...appearance, ...(outfit ? { outfit } : {}) } };
      }),
      adminId,
      ...settings,
      ...storyLook,
      ...(paused ? { paused: true as const } : {}),
      ...(resumeAt !== null ? { resumeIn: Math.max(0, resumeAt - lastNow) } : {}),
      courseId: chainIndex === null ? settings.courseId : campaign[chainIndex]!,
      ...(settings.mode === 'story' && director.lobbyInfo() ? { story: director.lobbyInfo()! } : {}),
    } satisfies LobbyMessage);
  };

  // The pose last sent for each prop, whoever was sent it; the room's one record of what clients have been told.
  const lastSent = new Map<string, PropSnapshot>();
  // Rule K8: a lost vehicle makes the next broadcast full for everyone.
  let restarted = false;
  // Sellers are told the same way: who moved, mostly near a friend.
  const sellerFeed = createSellerFeed();
  // And the quarter's traffic.
  const trafficFeed = createTrafficFeed();

  const broadcastSnapshot = (current: World) => {
    const taken = current.snapshot();
    const snapshot = { ...taken, tick: taken.tick + tickOffset };
    // Rule I7: a prop or item that appeared or vanished cannot be told as a partial list, so everyone gets the whole.
    const idsChanged = snapshot.props.length !== lastSent.size || snapshot.props.some((prop) => !lastSent.has(prop.id));
    const full = idsChanged || restarted;
    if (full) lastSent.clear();
    restarted = false;
    const moved = snapshot.props.filter((prop) => {
      const sent = lastSent.get(prop.id);
      return !sent || movedSince(sent, prop);
    });
    for (const prop of moved) lastSent.set(prop.id, prop);
    const { sellers, traffic, ...rest } = snapshot;
    const news = sellers ? sellerFeed.next(sellers, snapshot.players.map((entry) => entry.pos), full) : [];
    const trafficNews = traffic ? trafficFeed.next(traffic, snapshot.players.map((entry) => entry.pos), full) : [];
    for (const player of players) {
      if (!player.connected) continue;
      if (lastNow < player.loadingUntil) {
        player.sentFull = false;
        continue;
      }
      const message: SnapshotMessage = {
        type: 'snapshot',
        ...rest,
        // A newcomer is told everyone, a friend already here only the news.
        ...(sellers && (!player.sentFull || full) ? { sellers } : news.length > 0 ? { sellers: news } : {}),
        ...(traffic && (!player.sentFull || full) ? { traffic } : trafficNews.length > 0 ? { traffic: trafficNews } : {}),
        props: player.sentFull && !full ? moved : snapshot.props,
        ackSeq: player.queue.ackSeq(),
        full: !player.sentFull || full,
        ...(storyCourse !== null ? { absent: director.absent() } : {}),
      };
      player.sentFull = true;
      player.connection.send(JSON.stringify(message));
    }
  };

  // While paused no snapshot goes out, so a page that has none (it joined, or built its stage again) is sent the world as it stands.
  const sendPausedSnapshots = (current: World) => {
    const waiting = players.filter((player) => player.connected && !player.sentFull && lastNow >= player.loadingUntil);
    if (waiting.length === 0) return;
    const taken = current.snapshot();
    for (const player of waiting) {
      player.sentFull = true;
      player.connection.send(JSON.stringify({ type: 'snapshot', ...taken, tick: taken.tick + tickOffset, ackSeq: player.queue.ackSeq(), full: true, ...(storyCourse !== null ? { absent: director.absent() } : {}) } satisfies SnapshotMessage));
    }
  };

  // A world for the room's configuration, with every player in it and cp-0 recorded.
  const createRunWorld = (run: number, courseId: string = settings.courseId, story = false, holdDowned = false, vehicleId: string = settings.vehicleId, race = false, weather: RoomSettings['weather'] = settings.weather): World => {
    const built = config.courses?.[courseId] ?? getCourse(courseId);
    // Saturday's drive ends at the terminal's front, which the race's road does not have.
    const course = holdDowned && courseId === 'airport-road' ? withBayFront(built) : built;
    const next = createWorld(rapier, { courseId, vehicleId, weather, ambient: course.ambient !== undefined, itemDrops: course.ambient !== undefined, enemies: !story && !race, itemSeed: mixSeed(hashSeed(course.id), run), ...(story ? { story: true } : {}), ...(holdDowned ? { holdDowned: true } : {}), ...(courseId === PALAIS_ID || courseId === CASINO_ID || courseId === RIAD_ID || courseId === LANES_ID || courseId === BALLOON_ID ? { harmless: true } : {}), ...(courseId === STORM_ID ? { lockedSeats: true } : {}), ...(holdDowned && courseId === 'airport-road' ? { openEnded: true } : {}), ...(race ? { freeFuel: true, startOnMove: true } : {}) }, course);
    try {
      // Held slots join the world when they rejoin.
      for (const player of players) if (player.connected) next.addPlayer(player.playerId);
      next.recordStart();
    } catch (error) {
      next.dispose();
      throw error;
    }
    lastBuild = lastNow;
    return next;
  };

  const friendsIn = () => players.filter((player) => player.connected).map((player) => ({ playerId: player.playerId, characterId: player.appearance.characterId }));

  const sideMessage = (stage: SideStage, player: RoomPlayer, effects: SideEffect[]) => {
    const view = stage.viewFor(player.playerId);
    if (!view) return;
    // One friend leaves a stage without the others.
    if (toldSide.get(player.playerId) !== view.kind) tellStage(player);
    player.sentFull = true;
    effects = stage.effectsFor?.(player.playerId, effects) ?? effects;
    player.connection.send(JSON.stringify({ type: 'sideSnapshot', tick: worldTicks + tickOffset, ackSeq: player.queue.ackSeq(), side: view, ...(effects.length > 0 ? { effects } : {}) } satisfies SideSnapshotMessage));
  };

  const broadcastSide = (stage: SideStage) => {
    for (const player of players) if (player.connected && lastNow >= player.loadingUntil) sideMessage(stage, player, sideEffects);
    sideEffects = [];
  };

  const stageMessage = (player?: RoomPlayer): StageMessage =>
    side ? { type: 'stage', side: (player && side.viewFor(player.playerId)?.kind) ?? side.kind } : storyCourse !== null ? { type: 'stage', courseId: storyCourse, index: 0, of: 1, ...storyLook } : { type: 'stage', courseId: campaign[chainIndex!]!, index: chainIndex!, of: campaign.length };

  const tellStage = (player: RoomPlayer) => {
    const message = stageMessage(player);
    if ('side' in message) toldSide.set(player.playerId, message.side!);
    player.connection.send(JSON.stringify(message));
  };

  // Those a friend's words and gestures reach; everyone, unless the stage has cut some off.
  const hearing = (from: RoomPlayer): RoomPlayer[] | null => (side?.hears ? players.filter((to) => side!.hears!(from.playerId, to.playerId)) : null);
  const relay = (heard: RoomPlayer[] | null, message: ServerMessage) => {
    if (!heard) return broadcast(message);
    for (const player of heard) if (player.connected) player.connection.send(JSON.stringify(message));
  };

  const say = (player: RoomPlayer, text: string, now: number) => {
    const heard = hearing(player);
    if (heard && heard.length === 0) return;
    const line: ChatMessage = { type: 'chat', id: chatId, playerId: player.playerId, name: player.name, text, at: Math.floor(now) };
    chatHistory.push({ line, heard: heard && new Set(heard.map((to) => to.playerId)) });
    if (chatHistory.length > CHAT_HISTORY) chatHistory.shift();
    relay(heard, line);
  };

  const random = config.random ?? Math.random;
  const weekStore = config.weekStore ?? createMemoryWeekStore();
  const director = createStoryDirector({
    noun: config.noun,
    store: weekStore,
    random,
    days: { ...STORY_DAYS, ...config.days },
    log: (message, error) => config.log?.(message, error),
    connected: friendsIn,
    characterOf: (playerId) => players.find((player) => player.playerId === playerId)?.appearance.characterId,
    world: () => world!,
    buildWorld: (courseId, story, vehicleId, race, look) => createRunWorld(story ? runNumber + 1 : runNumber, courseId, story, true, vehicleId, race, look?.weather),
    // Line 14's order and the street are each drawn afresh: neither can be worked out from the other or from the run.
    buildSide(build) {
      const draw = () => Math.floor(random() * 2 ** 32);
      if (build.kind === 'metro') return createSideStage(rapier, build, draw(), friendsIn(), draw());
      return createSideStage(rapier, build, mixSeed(hashSeed(build.kind), runNumber), friendsIn());
    },
    swapSide(next) {
      const current = world;
      world = null;
      side?.dispose();
      side = next;
      loaded.clear();
      waited = next.waits ? 0 : null;
      sideEffects = [];
      tickOffset += worldTicks;
      worldTicks = 0;
      storyCourse = '';
      storyLook = null;
      for (const player of players) player.sentFull = false;
      current?.dispose();
      for (const player of players) if (player.connected) tellStage(player);
      broadcastSide(next);
    },
    swapWorld(next, courseId, look) {
      const current = world!;
      world = next;
      tickOffset += worldTicks;
      worldTicks = 0;
      lastSent.clear();
      restarted = true;
      storyCourse = courseId;
      const relit = storyLook?.timeOfDay !== look?.timeOfDay || storyLook?.weather !== look?.weather;
      storyLook = look ?? null;
      current.dispose();
      // The lobby first: a stage with no look of its own is built with the room's, as last heard.
      if (relit) broadcastLobby();
      broadcast(stageMessage());
      broadcastSnapshot(next);
    },
    relight(look) {
      if (storyLook?.timeOfDay === look.timeOfDay && storyLook.weather === look.weather) return;
      storyLook = look;
      broadcastLobby();
    },
    broadcast,
    send(playerId, message) {
      const player = players.find((entry) => entry.playerId === playerId);
      if (player?.connected) player.connection.send(JSON.stringify(message));
    },
    toLobby: () => enterLobby(),
    dayRestarted: () => resetTallies(),
    changed: broadcastLobby,
    event: (kind, playerId) => broadcast({ type: 'event', kind, tick: world!.snapshot().tick + tickOffset, ...(playerId ? { playerId } : {}) } satisfies EventMessage),
    say: (playerId, text) => {
      const player = players.find((entry) => entry.playerId === playerId);
      if (player) say(player, text, lastNow);
    },
  });

  const enterResults = (current: World) => {
    phase = 'results';
    if (chainIndex !== null) {
      // One result for the whole run: the stages' target times add up.
      const targetTime = campaign.reduce((sum, id) => sum + (config.courses?.[id] ?? getCourse(id)).targetTime, 0);
      const results = resultsOf(current.status(), { id: 'run', targetTime }, settings);
      finished.set('run', results.finalTime);
      lastResults = { type: 'results', ...results, campaignTotal: results.finalTime };
    } else {
      const results = resultsOf(current.status(), { id: settings.courseId, targetTime: current.course.targetTime }, settings);
      finished.set(settings.courseId, results.finalTime);
      lastResults = { type: 'results', ...results };
      if (campaign.every((id) => finished.has(id))) lastResults.campaignTotal = campaign.reduce((sum, id) => sum + finished.get(id)!, 0);
    }
    // The snapshot goes out at once, outside the cadence, so that clients see the win.
    broadcastSnapshot(current);
    broadcastLobby();
    broadcast(lastResults);
  };

  // Rule R2: the next stage's world takes the finished one's carry; the phase stays playing.
  const advanceStage = (current: World) => {
    const index = chainIndex! + 1;
    // Built first: nothing changes if it throws.
    const next = createRunWorld(runNumber, campaign[index]!);
    const carry = current.carryOut();
    try {
      next.applyCarry(carry);
    } catch (error) {
      next.dispose();
      throw error;
    }
    chainIndex = index;
    stageCarry = carry;
    world = next;
    tickOffset += worldTicks;
    worldTicks = 0;
    lastSent.clear();
    restarted = true;
    current.dispose();
    broadcast(stageMessage());
    broadcastLobby();
    broadcastSnapshot(next);
  };

  // Returns true when this tick won the run.
  const stepOnce = (current: World): boolean => {
    const inputs = new Map<string, InputFields>();
    const lost = new Set<string>();
    for (const player of players) {
      if (!player.connected) continue;
      const next = player.queue.next();
      inputs.set(player.playerId, next.input);
      if (next.lost) lost.add(player.playerId);
    }
    if (storyCourse !== null) director.beforeStep(current);
    const events = current.step(inputs, lost);
    if (events.some((event) => event.kind === 'vehicleLost')) restarted = true;
    for (const event of events) {
      broadcast({ type: 'event', ...event, tick: event.tick + tickOffset } satisfies EventMessage);
      if (event.kind === 'shot' && event.killed) count(event.playerId, 'knockouts');
      else if (event.kind === 'revive') count(event.byId, 'revives');
      else if (event.kind === 'downed') count(event.playerId, 'downs');
    }
    tick += 1;
    worldTicks += 1;
    if (storyCourse !== null) {
      // The director may swap the world or end the day; a day's end leaves the room in the lobby.
      director.afterStep(current, events, inputs);
      if (phase !== 'playing') return true;
      if (world === current && tick % SNAPSHOT_EVERY_TICKS === 0) broadcastSnapshot(current);
      return false;
    }
    if (current.status().state === 'won') {
      if (chainIndex !== null && chainIndex < campaign.length - 1) {
        advanceStage(current);
        return false;
      }
      enterResults(current);
      return true;
    }
    if (tick % SNAPSHOT_EVERY_TICKS === 0) broadcastSnapshot(current);
    return false;
  };

  const refusal = (by: RoomPlayer, ...allowed: Phase[]): ErrorReason | null => {
    if (by.playerId !== adminId) return 'not_admin';
    return allowed.includes(phase) ? null : 'bad_phase';
  };

  // A side stage's tick, in the place of a world's.
  const stepSide = (stage: SideStage): boolean => {
    const inputs = new Map<string, InputFields>();
    for (const player of players) if (player.connected) inputs.set(player.playerId, player.queue.next().input);
    if (waited !== null) {
      waited += TICK_DT;
      if (waited >= SIDE_LOAD_WAIT - 1e-6 || players.every((player) => !player.connected || loaded.has(player.playerId))) waited = null;
    }
    const effects = waited === null ? (stage.step(TICK_DT, inputs), stage.effects()) : [];
    sideEffects.push(...effects);
    tick += 1;
    worldTicks += 1;
    director.afterSide(effects);
    if (phase !== 'playing') return true;
    // The next stage is on, and has sent its own first snapshot.
    if (side !== stage) return false;
    if (tick % SNAPSHOT_EVERY_TICKS === 0) broadcastSide(stage);
    return false;
  };

  // The dinner and the casino, whose only checkpoint is the car outside the walls; the balloon, whose only one is under the basket; a side stage has none.
  const seatedPlace = () => side !== null || (storyCourse !== null && (world?.course.id === PALAIS_ID || world?.course.id === CASINO_ID || world?.course.id === RIAD_ID || world?.course.id === BALLOON_ID));

  const enterLobby = () => {
    clearPause();
    if (director.active()) director.abandon();
    storyCourse = null;
    storyLook = null;
    world?.dispose();
    world = null;
    side?.dispose();
    side = null;
    lastResults = null;
    chainIndex = null;
    stageCarry = null;
    phase = 'lobby';
    for (const player of players) player.ready = false;
    broadcastLobby();
  };

  // The counters and queues of a run that begins.
  const newRun = () => {
    for (const player of players) {
      player.queue = createInputQueue();
      player.sentFull = false;
    }
    lastSent.clear();
    restarted = false;
    tick = 0;
    worldTicks = 0;
    tickOffset = 0;
    startTime = lastNow;
  };

  const connectedCount = () => players.filter((player) => player.connected).length;

  // Takes the slot out of the list; the role passes to the longest-connected player, or to the next to join if nobody is connected.
  const freeSlot = (player: RoomPlayer) => {
    const index = players.indexOf(player);
    if (index === -1) return;
    players.splice(index, 1);
    if (adminId === player.playerId) {
      let longest: RoomPlayer | null = null;
      for (const candidate of players) if (candidate.connected && (!longest || candidate.connectedSince < longest.connectedSince)) longest = candidate;
      adminId = longest?.playerId ?? null;
      world?.clearAdminModes(adminId);
    }
  };

  return {
    noun: config.noun,
    phase: () => phase,
    playerCount: () => players.length,
    findByToken: (token) => players.find((player) => player.token === token),
    findById: (playerId) => players.find((player) => player.playerId === playerId),
    nameTaken(name) {
      const wanted = name.toLowerCase();
      return players.some((player) => player.name.toLowerCase() === wanted);
    },
    add(name, token, connection, now = lastNow) {
      const colour = PLAYER_COLOURS.find((candidate) => !players.some((player) => player.colour === candidate));
      const player: RoomPlayer = {
        playerId: `p${nextPlayerNumber}`,
        name,
        colour: colour ?? PLAYER_COLOURS[0],
        // room_full guarantees a free character: CHARACTER_IDS.length === MAX_PLAYERS (tested).
        appearance: defaultAppearance(firstFreeCharacter(players.map((other) => other.appearance.characterId)) ?? CHARACTER_IDS[0]),
        token,
        connection,
        queue: createInputQueue(),
        sentFull: false,
        loadingUntil: Number.NEGATIVE_INFINITY,
        ready: false,
        connected: true,
        connectedSince: now,
        heldSince: null,
        chatTokens: CHAT_BURST,
        chatAt: now,
        emoteAt: Number.NEGATIVE_INFINITY,
        tally: newTally(),
        ping: 0,
      };
      nextPlayerNumber += 1;
      creatorToken ??= token;
      if (token !== creatorToken) joinedByOthers = true;
      players.push(player);
      // In the lobby there is no world, and in the results the world is frozen, so a joiner there only joins the list.
      if (phase === 'playing') {
        world?.addPlayer(player.playerId);
        side?.join(player.playerId, player.appearance.characterId);
      }
      adminId ??= player.playerId;
      emptySince = null;
      return player;
    },
    rejoin(player, connection, now) {
      const wasHeld = !player.connected;
      const old = wasHeld ? null : player.connection;
      player.connection = connection;
      player.connected = true;
      player.connectedSince = now;
      player.heldSince = null;
      // The new connection numbers its inputs from 1 again and has seen no snapshot.
      player.queue = createInputQueue();
      player.sentFull = false;
      player.loadingUntil = Number.NEGATIVE_INFINITY;
      loaded.delete(player.playerId);
      if (wasHeld && phase === 'playing') {
        world?.addPlayer(player.playerId);
        side?.join(player.playerId, player.appearance.characterId);
        if (storyCourse !== null) director.returned(player.playerId);
      }
      adminId ??= player.playerId;
      emptySince = null;
      return old;
    },
    hold(player, now) {
      if (!player.connected || !players.includes(player)) return;
      if (storyCourse !== null) director.leaving(player.playerId);
      player.connected = false;
      player.heldSince = now;
      loaded.delete(player.playerId);
      world?.removePlayer(player.playerId, 'hold');
      side?.leave(player.playerId);
      if (connectedCount() === 0) {
        clearPause();
        emptySince = now;
        director.save();
      }
      broadcastLobby();
    },
    expireHeld(now) {
      // The small allowance stops a slot outliving its timeout when floating-point error leaves the difference just short.
      const expired = players.filter((player) => player.heldSince !== null && now - player.heldSince >= HELD_SLOT_TIMEOUT - 1e-6);
      if (expired.length === 0) return;
      for (const player of expired) {
        freeSlot(player);
        world?.forgetHeld(player.playerId);
      }
      broadcastLobby();
    },
    kick(by, playerId) {
      const refused = refusal(by, 'lobby', 'playing', 'results');
      if (refused) return refused;
      const target = players.find((player) => player.playerId === playerId);
      if (!target || target === by) return 'bad_message';
      if (storyCourse !== null) director.leaving(target.playerId);
      freeSlot(target);
      loaded.delete(target.playerId);
      world?.removePlayer(target.playerId, 'leave');
      side?.leave(target.playerId);
      broadcastLobby();
      return null;
    },
    announce: broadcastLobby,
    catchUp(player) {
      if (phase === 'playing' && side) tellStage(player);
      else if (phase === 'playing' && (chainIndex !== null || storyCourse !== null)) player.connection.send(JSON.stringify(stageMessage()));
      if (phase === 'results' && lastResults) player.connection.send(JSON.stringify(lastResults));
      if (phase === 'playing') player.connection.send(JSON.stringify(tallyMessage()));
      // A paused story sends no state of its own.
      if (phase === 'playing' && paused && storyCourse !== null) player.connection.send(JSON.stringify(director.state(player.playerId)));
      for (const { line, heard } of chatHistory) if (!heard || heard.has(player.playerId)) player.connection.send(JSON.stringify({ ...line, replay: true }));
    },
    setReady(player, ready) {
      if (phase !== 'lobby') return 'bad_phase';
      if (player.ready === ready) return null;
      player.ready = ready;
      broadcastLobby();
      return null;
    },
    setAppearance(player, next) {
      if (phase !== 'lobby') return 'bad_phase';
      const current = player.appearance;
      if (current.characterId === next.characterId && current.glasses === next.glasses && current.top === next.top && current.hat === next.hat && current.skin === next.skin && current.eyes === next.eyes && current.smile === next.smile) return null;
      if (players.some((other) => other !== player && other.appearance.characterId === next.characterId)) return 'character_taken';
      player.appearance = { characterId: next.characterId, glasses: next.glasses, top: next.top, hat: next.hat, skin: next.skin, eyes: next.eyes, smile: next.smile };
      broadcastLobby();
      return null;
    },
    configure(by, next) {
      const refused = refusal(by, 'lobby');
      if (refused) return refused;
      // Rule R1: a chain only makes sense for a course of the campaign.
      const chain = next.chain && campaign.includes(next.courseId);
      const changed = settings.courseId !== next.courseId || settings.vehicleId !== next.vehicleId || settings.timeOfDay !== next.timeOfDay || settings.weather !== next.weather || settings.chain !== chain || settings.mode !== next.mode;
      if (!changed) return null;
      settings = { courseId: next.courseId, vehicleId: next.vehicleId, timeOfDay: next.timeOfDay, weather: next.weather, chain, mode: next.mode };
      warm(settings.courseId);
      if (settings.mode === 'story') director.ensureLoaded();
      broadcastLobby();
      return null;
    },
    start(by) {
      const refused = refusal(by, 'lobby');
      if (refused) return refused;
      if (players.some((player) => player.playerId !== adminId && player.connected && !player.ready)) return 'not_ready';
      if (lastNow - lastBuild < WORLD_REBUILD_COOLDOWN) return 'bad_phase';
      const story = settings.mode === 'story';
      if (story) {
        director.ensureLoaded();
        // The week is still being read from the store.
        if (!director.loaded()) return 'bad_phase';
        // Watched again or reset, but never played on.
        if (director.finished()) return 'bad_phase';
      }
      // Built first: if it throws, the room is still in the lobby, untouched.
      const first = settings.chain ? campaign[0]! : settings.courseId;
      const stage = story ? director.firstStage() : null;
      const fresh = stage ? director.buildWorld(stage.courseId, stage.story, stage.look) : createRunWorld(runNumber + 1, first);
      runNumber += 1;
      chainIndex = settings.chain && !story ? 0 : null;
      storyCourse = stage ? stage.courseId : null;
      storyLook = stage?.look ?? null;
      stageCarry = null;
      newRun();
      lastResults = null;
      world = fresh;
      phase = 'playing';
      clearPause();
      resetTallies();
      tallyAt = Number.NEGATIVE_INFINITY;
      if (story) director.begin();
      broadcastLobby();
      if (chainIndex !== null || story) broadcast(stageMessage());
      return null;
    },
    watchEnding(by) {
      const refused = refusal(by, 'lobby');
      if (refused) return refused;
      if (settings.mode !== 'story' || !director.finished()) return 'bad_phase';
      runNumber += 1;
      chainIndex = null;
      stageCarry = null;
      storyCourse = '';
      storyLook = null;
      newRun();
      lastResults = null;
      phase = 'playing';
      clearPause();
      resetTallies();
      tallyAt = Number.NEGATIVE_INFINITY;
      broadcastLobby();
      director.watch();
      return null;
    },
    restartCourse(by) {
      const refused = refusal(by, 'playing');
      if (refused) return refused;
      // A story day restarts only by losing it.
      if (storyCourse !== null) return 'bad_phase';
      if (lastNow - lastBuild < WORLD_REBUILD_COOLDOWN) return 'bad_phase';
      // The queues stay: the client's game keeps running and its seq keeps rising.
      const fresh = createRunWorld(runNumber, chainIndex === null ? settings.courseId : campaign[chainIndex]);
      if (chainIndex !== null) {
        // Rule R4: the stage's own values come back, the restart count only goes up.
        const carry: WorldCarry = { ...(stageCarry ?? fresh.carryOut()), restarts: world!.status().restarts + 1 };
        try {
          fresh.applyCarry(carry);
        } catch (error) {
          fresh.dispose();
          throw error;
        }
        stageCarry = carry;
      }
      const old = world;
      const wasPaused = paused;
      clearPause();
      world = fresh;
      tickOffset += worldTicks;
      worldTicks = 0;
      lastSent.clear();
      restarted = true;
      old?.dispose();
      // A stage of a chain is restarted within the same run.
      if (chainIndex === null) resetTallies();
      if (wasPaused) broadcastLobby();
      return null;
    },
    restartCheckpoint(by) {
      const refused = refusal(by, 'playing');
      if (refused) return refused;
      if (seatedPlace()) return 'bad_phase';
      world?.restartCheckpoint();
      if (paused) {
        clearPause();
        broadcastLobby();
      }
      return null;
    },
    pause(by, on) {
      const refused = refusal(by, 'playing');
      if (refused) return refused;
      if (on) {
        if (paused && resumeAt === null) return null;
        paused = true;
        resumeAt = null;
      } else {
        if (!paused || resumeAt !== null) return null;
        resumeAt = lastNow + RESUME_SECONDS;
      }
      broadcastLobby();
      return null;
    },
    adminTool(by, tool) {
      const refused = refusal(by, 'playing');
      if (refused) return refused;
      if (tool === 'skipCheckpoint' && seatedPlace()) return 'bad_phase';
      // A skip moves the whole crew, so the next snapshot is full for everyone.
      if (world?.adminTool(tool, by.playerId) && tool === 'skipCheckpoint') restarted = true;
      return null;
    },
    toLobby(by) {
      const refused = refusal(by, 'playing', 'results');
      if (refused) return refused;
      enterLobby();
      return null;
    },
    next(by) {
      const refused = refusal(by, 'results');
      if (refused) return refused;
      if (chainIndex !== null) return 'bad_phase';
      const index = campaign.indexOf(settings.courseId);
      if (index === -1 || index === campaign.length - 1) return 'bad_phase';
      settings = { ...settings, courseId: campaign[index + 1]! };
      enterLobby();
      return null;
    },
    chat(player, text, now) {
      if (!player.connected || !players.includes(player)) return;
      // The 1e-6 allowance stops floating-point error leaving the bucket just short of a whole token.
      player.chatTokens = Math.min(CHAT_BURST, player.chatTokens + Math.max(0, now - player.chatAt) / CHAT_REFILL_SECONDS);
      player.chatAt = Math.max(player.chatAt, now);
      if (player.chatTokens < 1 - 1e-6) return;
      player.chatTokens = Math.max(0, player.chatTokens - 1);
      chatId += 1;
      side?.speak?.(player.playerId, { kind: text === LAST_PHRASES[player.appearance.characterId] ? 'phrase' : 'chat', text });
      say(player, text, now);
      // The quick phrase "Le mal est fait" is Huu's.
      if (storyCourse !== null && phase === 'playing' && !paused && text === CHAT_PHRASES[CHAT_PHRASES.length - 1]) director.say(player.playerId);
    },
    phone(player, action) {
      if (phase !== 'playing' || storyCourse === null) return 'bad_phase';
      if (paused) return null;
      return director.phone(player.playerId, action) ? null : 'cannot_buy';
    },
    haggle(player, sellerId, action, amount) {
      if (phase !== 'playing' || storyCourse === null) return 'bad_phase';
      if (paused) return null;
      return player.connected && director.haggle(player.playerId, sellerId, action, amount) ? null : 'cannot_buy';
    },
    outfit(player, pick) {
      if (phase !== 'playing' || storyCourse === null) return 'bad_phase';
      if (paused) return null;
      return player.connected && director.outfit(player.playerId, pick) ? null : 'cannot_buy';
    },
    beat(player, place) {
      if (phase === 'playing' && !paused && storyCourse !== null && player.connected) director.beat(player.playerId, place);
    },
    float(player, on) {
      if (phase === 'playing' && storyCourse !== null && player.connected) director.float(player.playerId, on);
    },
    attendantParks(player) {
      if (phase === 'playing' && !paused && storyCourse !== null && player.connected) director.attendantParks(player.playerId);
    },
    dinnerAnswer(player, accept) {
      if (inStory(player)) director.dinnerAnswer(player.playerId, accept);
    },
    dinnerBeat(player, beat, off) {
      if (inStory(player)) director.dinnerBeat(player.playerId, { beat, off });
    },
    massagePress(player, lane, beat, off) {
      if (inStory(player)) director.massagePress(player.playerId, lane, { beat, off });
    },
    gesture(player, choice, took) {
      if (inStory(player)) director.gesture(player.playerId, choice, took);
    },
    pose(player, choice, took) {
      if (inStory(player) && waited === null) side?.pose?.(player.playerId, choice, took);
    },
    loaded(player) {
      if (storyCourse === null || !player.connected) return;
      loaded.add(player.playerId);
      director.arrived(player.playerId);
    },
    flightBurner(player, take) {
      if (inStory(player)) director.flightBurner(player.playerId, take);
    },
    flightBurn(player, way) {
      if (inStory(player)) director.flightBurn(player.playerId, way);
    },
    flightGrab(player, what) {
      if (inStory(player)) director.flightGrab(player.playerId, what);
    },
    flightHelp(player, id) {
      if (inStory(player)) director.flightHelp(player.playerId, id);
    },
    excuse(player, choice, took) {
      if (inStory(player)) director.excuse(player.playerId, choice, took);
    },
    clap(player) {
      if (inStory(player)) director.noise(player.playerId, 'clap');
    },
    boo(player) {
      if (inStory(player)) director.noise(player.playerId, 'boo');
    },
    demoVote(player, target) {
      if (inStory(player)) director.demoVote(player.playerId, target);
    },
    betReady(player, on) {
      if (inStory(player)) director.betReady(player.playerId, on);
    },
    bet(player, bet) {
      if (phase !== 'playing' || storyCourse === null) return 'bad_phase';
      if (paused) return null;
      return director.bet(player.playerId, bet) ? null : 'cannot_buy';
    },
    golfShot(player, shot) {
      if (phase === 'playing' && !paused && storyCourse !== null && player.connected) director.golfShot(player.playerId, shot);
    },
    complain(player) {
      if (phase === 'playing' && !paused && storyCourse !== null && player.connected) director.complain(player.playerId);
    },
    resetWeek(by) {
      const refused = refusal(by, 'lobby');
      if (refused) return refused;
      director.reset();
      return null;
    },
    emote(player, emote, now) {
      if (phase !== 'playing' || paused || !player.connected || !players.includes(player)) return;
      if (!(world ?? side)?.canEmote(player.playerId)) return;
      // The same 1e-6 allowance as the chat bucket.
      if (now - player.emoteAt < EMOTE_COOLDOWN - 1e-6) return;
      player.emoteAt = now;
      side?.speak?.(player.playerId, { kind: 'emote', emote });
      relay(hearing(player), { type: 'emote', playerId: player.playerId, emote });
    },
    setLoading(player, until) {
      player.loadingUntil = until;
    },
    pushInput(player, input) {
      if (phase === 'playing' && !paused) player.queue.push(input);
    },
    buy: (player, item) => (phase === 'playing' && world ? (paused ? 'ok' : world.buy(player.playerId, item)) : 'cannot_buy'),
    update(now) {
      lastNow = now;
      if (phase !== 'playing' || (!world && !side)) return;
      if (connectedCount() === 0) {
        // An empty room is paused: the world keeps its state and no time is owed when someone returns.
        startTime = now - tick * TICK_DT;
        return;
      }
      if (paused) {
        if (resumeAt !== null && now >= resumeAt - 1e-6) {
          clearPause();
          for (const player of players) player.queue.clear();
          broadcastLobby();
          // The countdowns in the story state start again from here.
          // Each friend's own: the flight shows him what he can see.
          if (storyCourse !== null) for (const player of players) if (player.connected) player.connection.send(JSON.stringify(director.state(player.playerId)));
        }
        // As for an empty room, no time is owed for the pause.
        startTime = now - tick * TICK_DT;
        if (paused && side) {
          for (const player of players) if (player.connected && !player.sentFull && now >= player.loadingUntil) sideMessage(side, player, []);
        } else if (paused) sendPausedSnapshots(world!);
        sendTally(now);
        return;
      }
      // The small allowance stops a tick being missed when floating-point error leaves the product just short.
      let due = Math.floor((now - startTime) * TICK_RATE + 1e-6) - tick;
      if (due > SERVER_MAX_CATCHUP_STEPS) {
        // Whatever is owed beyond the catch-up limit is discarded, so a stall cannot snowball.
        startTime += (due - SERVER_MAX_CATCHUP_STEPS) * TICK_DT;
        due = SERVER_MAX_CATCHUP_STEPS;
      }
      // After the win the world is frozen, even if more ticks are due.
      for (let i = 0; i < due; i++) if (side ? stepSide(side) : stepOnce(world!)) break;
      sendTally(now);
    },
    emptySince: () => emptySince,
    everJoinedByOthers: () => joinedByOthers,
    debugWorld: () => world,
    debugSide: () => side,
    debugFlight: () => director.debugFlight(),
    debugCarReturn: () => director.debugCarReturn(),
    debugWeek: () => director.debugWeek(),
    dispose() {
      if (director.active()) director.abandon();
      world?.dispose();
      side?.dispose();
    },
  };
}
