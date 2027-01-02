import type { FlightBoard, FlightView } from './story/flight';
import type { SaturdayView } from './story/packing';
import { GARMENTS, type Garment } from './story/flightConstants';
import { DINNER_PARTS, TIP_GESTURES } from './story/constants';
import type { DinnerView, TipGesture } from './story/dinner';
import { DEMO_PHASES, type DemoView } from './story/demo';
import { CLOTHES, type DressingView } from './story/dressing';
import type { JamView } from './story/jam';
import type { OwnGamesView } from './story/ownGame';
import { LANE_VEHICLES, type RideView, type SearchView } from './story/shuttle';
import type { MassageView } from './story/massage';
import type { Lane } from './story/massageSong';
import type { WindscreenView } from './story/windscreen';
import { isBet, type Bet, type CasinoView } from './story/roulette';
import { CHAT_MAX_LENGTH, EMOTES, NAME_MAX_LENGTH, PLAYER_COLOUR_PATTERN, SHOP_ITEMS, AMMO_MAX, TREEDENT_SECONDS, KOKE_SECONDS, SHIELD_HP, TIMES_OF_DAY, WEATHERS, WEATHER_SETTINGS, type Emote, type ItemKind, type ShopItem, type TimeOfDay, type Weather, type WeatherSetting } from './constants';
import { isAppearance, isCharacterId, type Appearance, type CharacterId } from './characters';
import { courseIds } from './courses/index';
import { SPOT_KINDS, type SpotKind } from './story/days';
import { SELLER_STATES } from './sellers';
import { cleanPick, isOutfitPick, type OutfitPick } from './story/outfit';
import type { RunEffect } from './story/trolley/run';
import type { TrolleyView } from './story/trolley/view';
import { INSPECTION_STOPS, type InspectionEffect, type InspectionView } from './story/carReturn/inspection';
import type { LoungeEffect, LoungeView } from './story/lounge/lounge';
import type { FlightSideView, MetroSideView, StreetSideView } from './story/ending/views';
import type { FlightEffect as HomeFlightEffect, MetroEffect, WeekCard } from './story/homeward/types';
import { SOUK_KINDS, type SoukKind } from './story/souk';
import { clamp, deepFreeze, type Quat, type Vec3 } from './math';
import type { PropSnapshot } from './props';
import { PHONE_SHOP_PRICES, SONG_BEAT_SECONDS, SONG_SECONDS, STORY_FOODS, STORY_PRICES, type PhoneShopItem, type StoryItemKind, type StoryPriced } from './story/constants';
import type { GoalStatus } from './story/days';
import type { GolfSnapshot } from './story/primegolf';
import type { VehicleState } from './vehicle';
import { VEHICLE_IDS } from './vehicles';
import type { CableSnapshot } from './winch';
import type { WorldSnapshot } from './world';

export interface PlayerInput {
  // Starts at 1 and rises by 1 with every input the client sends.
  seq: number;
  moveX: number;
  moveY: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  interact: boolean;
  use: boolean;
  reel: -1 | 0 | 1;
  slot: 0 | 1 | 2;
  drop: boolean;
  // Absent means false, so a client without the button keeps working.
  reset?: boolean;
  sprint?: boolean;
  crouch?: boolean;
  // Left click or the Fire button; shoots on foot.
  fire?: boolean;
}

export type InputFields = Omit<PlayerInput, 'seq'>;

export const NEUTRAL_INPUT: InputFields = deepFreeze({
  moveX: 0,
  moveY: 0,
  yaw: 0,
  pitch: 0,
  jump: false,
  interact: false,
  use: false,
  reel: 0,
  slot: 0,
  drop: false,
});

// The input substituted for a silent player: nothing pressed, aim and slot as they were.
export function neutralInput(last: InputFields): InputFields {
  return { ...NEUTRAL_INPUT, yaw: last.yaw, pitch: last.pitch, slot: last.slot };
}

// The path of the WebSocket endpoint on the server. No room can be named "ws".
export const SOCKET_PATH = '/ws';

export type ClientMessage =
  | { type: 'create'; name: string; token: string }
  | { type: 'join'; room: string; name: string; token: string }
  | ({ type: 'input' } & PlayerInput)
  | { type: 'buy'; item: ShopItem }
  | { type: 'pong' }
  | { type: 'loading' }
  | { type: 'loaded' }
  | { type: 'ready'; ready: boolean }
  | ({ type: 'appearance' } & Appearance)
  | ({ type: 'configure' } & RoomSettings)
  | { type: 'kick'; playerId: string }
  | { type: 'start' }
  | { type: 'restartCheckpoint' }
  | { type: 'restartCourse' }
  | { type: 'adminTool'; tool: AdminTool }
  | { type: 'toLobby' }
  | { type: 'next' }
  | { type: 'chat'; text: string }
  | { type: 'emote'; emote: Emote }
  | { type: 'phone'; action: PhoneAction }
  // Story mode, in the souk: an answer to a seller, and at the tailor's a choice of clothes.
  | { type: 'haggle'; sellerId: string; action: HaggleAction; amount?: number }
  | { type: 'outfit'; pick: OutfitPick }
  | { type: 'outfit'; decline: true }
  | { type: 'complain' }
  // Tuesday: a press on the gym's beat at a place, floating in the pool, and the driver taking the attendant's offer.
  | { type: 'beat'; place: string }
  | { type: 'float'; on: boolean }
  | { type: 'attendantParks' }
  // The birthday night: the answer to a dancer, a press on a beat (which one, and by how much off), a gesture at a tip, a bet and its confirmation.
  | { type: 'dinnerAnswer'; accept: boolean }
  | { type: 'dinnerBeat'; beat: number; off: number }
  // A move of the massage: the lane, the beat of the song and by how much off.
  | { type: 'massagePress'; lane: Lane; beat: number; off: number }
  | { type: 'gesture'; choice: TipGesture; took: number }
  // The lounge: the star's answer to a comment, and how long he took.
  | { type: 'pose'; choice: 0 | 1 | 2; took: number }
  | { type: 'bet'; bet: Bet | null }
  | { type: 'betReady'; on: boolean }
  // Demo night: the presenter's answer to a bug, the audience's noise, and the vote.
  | { type: 'excuse'; choice: TipGesture; took: number }
  | { type: 'clap' }
  | { type: 'boo' }
  | { type: 'demoVote'; for: CharacterId }
  // The balloon flight: take or leave the burner, one level up or down, a thing or 'gas' from the deck, and who is being helped up (null lets go).
  | { type: 'flightBurner'; take: boolean }
  | { type: 'flightBurn'; way: 1 | -1 }
  | { type: 'flightGrab'; what: string }
  | { type: 'flightHelp'; id: CharacterId | null }
  // PrimeGolf: yaw in radians, power in [0, 1] and curve in [-1, 1]; accepted from the player on turn only.
  | { type: 'golfShot'; yaw: number; power: number; curve: number }
  | { type: 'resetWeek' }
  // Admin, in the lobby of a finished week.
  | { type: 'watchEnding' }
  // The admin stops the world, or starts the countdown that moves it again.
  | { type: 'pause'; on: boolean };

// Story mode: what the phone and the shop menu can ask for; amounts are whole dirhams.
export type PhoneAction =
  | { kind: 'withdraw'; amount: number }
  | { kind: 'phoneBuy'; item: PhoneShopItem }
  | { kind: 'fakeRepublic'; pick: 0 | 1 | 2 }
  | { kind: 'buy'; item: StoryPriced }
  | { kind: 'eat'; item: StoryItemKind };

export const WITHDRAW_MAX = 100_000;
const MAX_SELLER_ID = 8;
const MAX_PLACE_ID = 16;

export const ADMIN_TOOLS = ['skipCheckpoint', 'refill', 'fly', 'infinite'] as const;
export type AdminTool = (typeof ADMIN_TOOLS)[number];

export interface RoomSettings {
  courseId: string;
  vehicleId: string;
  timeOfDay: TimeOfDay;
  weather: WeatherSetting;
  // Play the campaign's stages as one run; only honoured for a course in the campaign.
  chain: boolean;
  // 'story' runs the week at the villa instead of a race.
  mode: RoomMode;
}

export const ROOM_MODES = ['race', 'story'] as const;
export type RoomMode = (typeof ROOM_MODES)[number];

export type Phase = 'lobby' | 'playing' | 'results';

// The type comes from the list, so a reason cannot be added to one and forgotten in the other.
export const ERROR_REASONS = ['unknown_room', 'room_full', 'name_taken', 'bad_message', 'server_full', 'cannot_buy', 'kicked', 'not_admin', 'not_ready', 'bad_phase', 'replaced', 'character_taken'] as const;
export type ErrorReason = (typeof ERROR_REASONS)[number];

export interface LobbyPlayer {
  playerId: string;
  name: string;
  colour: string;
  ready: boolean;
  connected: boolean;
  appearance: Appearance;
}

export interface LobbyMessage {
  type: 'lobby';
  room: string;
  phase: Phase;
  players: LobbyPlayer[];
  adminId: string | null;
  courseId: string;
  vehicleId: string;
  timeOfDay: TimeOfDay;
  weather: WeatherSetting;
  chain: boolean;
  mode: RoomMode;
  // Present when mode is 'story'. While a world sets its own time or weather, `timeOfDay` and `weather` above are that world's.
  // `clock` is the seconds into a day that has started.
  story?: { day: number; finishedDays: number[]; clock?: number; finished?: true; cards?: WeekCard[] };
  // The admin paused the run; `resumeIn` is the seconds of countdown left once they resume.
  paused?: true;
  resumeIn?: number;
}

export interface ResultsMessage {
  type: 'results';
  courseId: string;
  vehicleId: string;
  timeOfDay: TimeOfDay;
  weather: WeatherSetting;
  elapsed: number;
  restarts: number;
  respawns: number;
  wallet: number;
  coinsCollected: number;
  coinsTotal: number;
  finalTime: number;
  stars: [boolean, boolean, boolean];
  assisted: boolean;
  // Present once every campaign course has a final time.
  campaignTotal?: number;
}

// Crouched capsule and low eye: 'crouch' and 'slide'; absent, or a stance this version does not know, is standing.
export const isCrouchedStance = (stance: PlayerSnapshot['stance'] | string | undefined): boolean => stance === 'crouch' || stance === 'slide';

export interface PlayerSnapshot {
  playerId: string;
  // The feet.
  pos: Vec3;
  yaw: number;
  seat: string | null;
  // The id of the prop in the hands.
  hands: string | null;
  ground: { bodyId: string; localPos: Vec3 } | null;
  // The state the local client's predictor resets to.
  walk: { x: number; z: number };
  carry: { x: number; z: number };
  vy: number;
  grounded: boolean;
  inventory: [ItemKind | null, ItemKind | null, ItemKind | null];
  slot: 0 | 1 | 2;
  // The item use in progress; progress is 0..1.
  hold: { action: string; targetId: string; progress: number } | null;
  // The server's health rounded down, 0..100.
  health: number;
  // Seconds left before respawn while downed.
  downed: number | null;
  // Rounds left; present with `gun`.
  ammo?: number;
  // The player has a handgun.
  gun?: true;
  // Seconds of the treedent left, rounded up to 0.1; absent at 0.
  treedent?: number;
  // Damage the fromage blanc shield still absorbs, rounded up; absent at 0.
  shield?: number;
  // Seconds of Koke Zero left, rounded up to 0.1; absent at 0.
  koke?: number;
  // The admin's fly toggle is on; absent otherwise.
  flying?: true;
  // Held in a place (the dinner's chairs and dances): no walking; absent otherwise.
  pinned?: true;
  // Absent means standing; a stance this version does not know is read as standing.
  stance?: 'crouch' | 'slide';
  // Present only while a slide or its cooldown runs; timers are whole ticks.
  slide?: { ticks: number; cooldown: number; air: number; dirX: number; dirZ: number; launch?: number };
}

export const EVENT_KINDS = ['impact', 'checkpoint', 'vehicleLost', 'pickup', 'use', 'hookAttach', 'hookDetach', 'coin', 'buy', 'hurt', 'downed', 'revive', 'respawn', 'goatHit', 'scooterHit', 'outOfBounds', 'eat', 'shot', 'stab', 'spot', 'golfLand', 'golfEnd', 'sellerOffer', 'sellerGone', 'sellerHostile', 'knock', 'honk', 'invited', 'tipPaid', 'tipDodged', 'laugh', 'flash', 'cake', 'ballDrop', 'lightning', 'thunder', 'bread', 'chickens', 'tourists', 'taxi', 'clap', 'boo', 'burner', 'horn', 'cloth', 'win'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export interface EventMessage {
  type: 'event';
  kind: EventKind;
  tick: number;
  playerId?: string;
  pos?: Vec3;
  // 'eat': the item eaten or drunk.
  item?: string;
  // 'shot': where the ray ended (`pos` is the eye it left from) and whether it hit an enemy.
  to?: Vec3;
  hit?: boolean;
  // 'shot': this hit was the last one.
  killed?: true;
  // 'revive': the friend who revived.
  byId?: string;
  // The seller of a seller event; `playerId` is the friend.
  sellerId?: string;
  // 'spot': the spot used.
  spotId?: string;
  spotKind?: SpotKind;
  // 'golfLand': the ring hit (null for none) and the points; 'golfEnd': every friend's scores.
  ring?: string | null;
  points?: number;
  scores?: GolfSnapshot['scores'];
}

export interface SnapshotMessage extends WorldSnapshot {
  type: 'snapshot';
  // The props that moved since the last one sent to this room's clients, or every prop when `full`.
  props: PropSnapshot[];
  // The last input sequence number the server consumed for the receiving client; 0 before any.
  ackSeq: number;
  full: boolean;
  // Story mode only: the friends nobody plays, who sit on the couch at the villa (empty elsewhere).
  absent?: CharacterId[];
}

// The places seen from the side, which have a stage of their own instead of a course and its world.
export const SIDE_KINDS = ['carReturn', 'lounge', 'trolley', 'flight', 'metro', 'street'] as const;
export type SideKind = (typeof SIDE_KINDS)[number];

export interface CarReturnFriend {
  id: CharacterId;
  // Which of the six places beside the car he stands on.
  place: number;
}

export interface CarReturnSideView {
  kind: 'carReturn';
  inspection: InspectionView;
  friends: CarReturnFriend[];
}

export interface LoungeSideView {
  kind: 'lounge';
  lounge: LoungeView;
}

export type SideView = TrolleyView | CarReturnSideView | LoungeSideView | FlightSideView | MetroSideView | StreetSideView;
// Which of these a kind is depends on the view's.
export type SideEffect = RunEffect | InspectionEffect | LoungeEffect | HomeFlightEffect | MetroEffect | { kind: 'over' };

export interface SideSnapshotMessage {
  type: 'sideSnapshot';
  tick: number;
  // As in SnapshotMessage.
  ackSeq: number;
  // The receiving client's own view.
  side: SideView;
  // What happened since the last one.
  effects?: SideEffect[];
}

export type ServerMessage =
  | { type: 'welcome'; playerId: string; room: string }
  | LobbyMessage
  | SnapshotMessage
  | SideSnapshotMessage
  | EventMessage
  | ResultsMessage
  | StageMessage
  | { type: 'error'; reason: ErrorReason }
  | ChatMessage
  | { type: 'emote'; playerId: string; emote: Emote }
  | DaySummaryMessage
  | StoryStateMessage
  | OfferMessage
  | HaggleResultMessage
  | ToastMessage
  | { type: 'complain'; playerId: string; line: number }
  | SplashMessage
  | { type: 'fakeRepublic'; pick: 0 | 1 | 2; outcome: number }
  | RaceResultMessage
  | TallyMessage
  | { type: 'ping' };

// Tuesday: a friend jumped into the pool; `pos` is where he went in.
export interface SplashMessage {
  type: 'splash';
  playerId: string;
  pos: Vec3;
}

export const ATTENDANT_SIGNALS = ['left', 'right', 'back', 'forward', 'stop'] as const;
export type AttendantSignal = (typeof ATTENDANT_SIGNALS)[number];

// Tuesday's drive and parking.
export interface DriveView {
  // The marker to the restaurant is shown to everyone.
  help: boolean;
  parked: boolean;
  // Seconds left of the time for a clean park; null until the car first comes near the space.
  clock: number | null;
  knocks: number;
  // The attendant offers to park the car; the driver answers with `attendantParks`.
  offer: boolean;
  signal: AttendantSignal | null;
  atDoor: CharacterId[];
  // The car is parked and everyone is at the door: the courtyard view.
  ending: boolean;
}

// What one friend did in this run or story day.
export interface Tally {
  knockouts: number;
  revives: number;
  downs: number;
}

// Every player's tally and ping in ms (0 before the first), by player id.
export interface TallyMessage {
  type: 'tally';
  players: Record<string, Tally & { ping: number }>;
}

// The buggy race was won: its time, the target and the medal.
export interface RaceResultMessage {
  type: 'raceResult';
  time: number;
  target: number;
  medal: 'gold' | 'silver' | 'bronze';
}

// The day ended in bed: the goal ids by how they ended (`day` is the day just finished).
export interface DaySummaryMessage {
  type: 'daySummary';
  day: number;
  done: string[];
  missed: string[];
  skipped: string[];
  // Friday: what is worth remembering of the flight.
  flight?: FlightMoments;
}

export interface FlightMoments {
  late: boolean;
  photo: boolean;
  falls: Partial<Record<CharacterId, number>>;
  back: { by: CharacterId; owner: CharacterId; garment: Garment }[];
}

export const HAGGLE_ACTIONS = ['refuse', 'accept', 'counter'] as const;
export type HaggleAction = (typeof HAGGLE_ACTIONS)[number];
export const HAGGLE_OUTCOMES = ['bought', 'counter', 'insulted', 'left', 'refused', 'rude', 'noCash'] as const;
export type HaggleOutcome = (typeof HAGGLE_OUTCOMES)[number];

// A seller's offer, sent to the friend he stopped at; `rounds` is the counter-offers left.
export interface OfferMessage {
  type: 'offer';
  sellerId: string;
  itemId: string;
  name: string;
  kind: SoukKind;
  price: number;
  rounds: number;
}

// What came of it, to the same friend. Every outcome but 'counter' and 'noCash' ends the offer.
export interface HaggleResultMessage {
  type: 'haggleResult';
  sellerId: string;
  outcome: HaggleOutcome;
  // 'bought': what was paid; 'counter': his price now.
  price?: number;
  // 'counter': the counter-offers left.
  rounds?: number;
  // 'bought': the item, and what it turned out to be when a fake.
  itemId?: string;
  fake?: boolean;
  fakeText?: string;
}

export interface StoryFriendView {
  // Bought in the souk, item ids.
  souvenirs?: string[];
  health: number;
  food: number;
  happiness: number;
  tiredness: number;
  cash: number;
  bank: number;
  items: string[];
  // Luiz's caffeine meter: seconds of the fast and the slow phase left.
  caffeine: { fast: number; slow: number };
  // Rafael's anger is 80 or more (the bar itself stays on the server).
  angry?: true;
  // Fake Republic was played today.
  played?: true;
}

// The week as the clients show it, for the friends who are playing; sent about once a second and after every change.
export interface StoryStateMessage {
  type: 'storyState';
  day: number;
  // Seconds into the day.
  clock: number;
  dayLength: number;
  night: boolean;
  goals: { id: string; label: string; status: GoalStatus }[];
  friends: Partial<Record<CharacterId, StoryFriendView>>;
  // In the souk: the areas a friend has stood in.
  areas?: string[];
  // Tuesday. `gym`: the shared reps, the total wanted and each present friend's own.
  gym?: { done: number; goal: number; mine: Partial<Record<CharacterId, number>> };
  // The friends who have been in the water long enough, and those floating on their backs.
  pool?: { stayed: CharacterId[]; floating?: CharacterId[] };
  sunset?: true;
  gateOpen?: true;
  // Seconds until the group leaves by the gate, present only during the notice.
  leavingIn?: number;
  drive?: DriveView;
  // Wednesday's way to the riad.
  jam?: JamView;
  // At the riad, and the windscreen on the way home.
  massage?: MassageView;
  storm?: WindscreenView;
  // Wednesday's villa: who is at a laptop, while everyone at once is still asked.
  vibing?: CharacterId[];
  dinner?: DinnerView;
  casino?: CasinoView;
  // Friday's morning: the dressing in the villa, the search in the lanes and the ride.
  dressing?: DressingView;
  search?: SearchView;
  ride?: RideView;
  // The balloon flight as this friend sees it; `board` from the moment it is put up.
  flight?: FlightView & { board?: FlightBoard };
  // Saturday's suitcases and the wait at the return bay.
  saturday?: SaturdayView;
  // Friday's afternoon and evening. `cup`: who has the winner's cup on the table.
  ownGames?: OwnGamesView;
  lying?: CharacterId[];
  napped?: CharacterId[];
  demo?: DemoView;
  cup?: CharacterId[];
}

export interface ToastMessage {
  type: 'toast';
  text: string;
}

// A chained run moved to another stage (index counts from 0, of is the stage count); also sent to a player who joins mid-chain.
export interface CourseStageMessage {
  type: 'stage';
  side?: never;
  courseId: string;
  index: number;
  of: number;
  // When present they replace the lobby's for this world.
  timeOfDay?: TimeOfDay;
  weather?: WeatherSetting;
}

export interface SideStageMessage {
  type: 'stage';
  side: SideKind;
  // A side stage has no course; named so that a reader of either kind may ask.
  courseId?: never;
  index?: never;
  of?: never;
  timeOfDay?: never;
  weather?: never;
}

export type StageMessage = CourseStageMessage | SideStageMessage;

// `id` counts a room's chat lines from 1; `at` is the server clock in whole seconds, opaque to clients.
export interface ChatMessage {
  type: 'chat';
  id: number;
  playerId: string;
  name: string;
  text: string;
  at: number;
  // Set only on the history sent to a joiner, so a client does not treat old lines as new.
  replay?: true;
}

const ROOM_PATTERN = /^[a-z0-9]{1,24}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

// Control, format, private-use, unassigned and line or paragraph separator characters; look-alike letters still pass (known limit).
const FORBIDDEN_NAME_CHARACTERS = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u;

export const hasForbiddenNameCharacter = (value: string): boolean => FORBIDDEN_NAME_CHARACTERS.test(value);

// A trimmed display name, or null if it is not 1 to 16 characters or has a forbidden character.
export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  if (name.length < 1 || name.length > NAME_MAX_LENGTH) return null;
  return hasForbiddenNameCharacter(name) ? null : name;
}

// A trimmed chat line of 1 to CHAT_MAX_LENGTH code points with no forbidden character, or null.
export function cleanChat(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0 || text.length > CHAT_MAX_LENGTH * 2) return null;
  if ([...text].length > CHAT_MAX_LENGTH) return null;
  return hasForbiddenNameCharacter(text) ? null : text;
}

// A room noun in lower case, or null if it is not a valid one.
export function cleanRoom(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const room = value.trim().toLowerCase();
  return ROOM_PATTERN.test(room) ? room : null;
}

// A session token the server accepts, or null.
export const cleanToken = (value: unknown): string | null =>
  typeof value === 'string' && TOKEN_PATTERN.test(value) ? value : null;

const isTimeOfDay = (value: unknown): value is TimeOfDay => (TIMES_OF_DAY as readonly unknown[]).includes(value);
export const isWeather = (value: unknown): value is Weather => (WEATHERS as readonly unknown[]).includes(value);
export const isWeatherSetting = (value: unknown): value is WeatherSetting => (WEATHER_SETTINGS as readonly unknown[]).includes(value);
export const isEmote = (value: unknown): value is Emote => (EMOTES as readonly unknown[]).includes(value);
const isRoomMode = (value: unknown): value is RoomMode => (ROOM_MODES as readonly unknown[]).includes(value);
const isCourseId = (value: unknown): value is string => typeof value === 'string' && courseIds().includes(value);
const isVehicleId = (value: unknown): value is string => (VEHICLE_IDS as readonly unknown[]).includes(value);

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

// Brings an angle into (-PI, PI].
function wrapAngle(angle: number): number {
  const wrapped = angle % (2 * Math.PI);
  if (wrapped > Math.PI) return wrapped - 2 * Math.PI;
  if (wrapped <= -Math.PI) return wrapped + 2 * Math.PI;
  return wrapped;
}

// Clamps the axes and pitch and wraps the yaw; the server and the predictor use the same.
export function sanitiseInput(fields: InputFields): InputFields {
  return {
    ...fields,
    moveX: clamp(fields.moveX, -1, 1),
    moveY: clamp(fields.moveY, -1, 1),
    yaw: wrapAngle(fields.yaw),
    pitch: clamp(fields.pitch, -Math.PI / 2, Math.PI / 2),
  };
}

function parseInput(data: Record<string, unknown>): PlayerInput | null {
  const { seq, moveX, moveY, yaw, pitch, jump, interact, use, reel, slot, drop } = data;
  if (!Number.isSafeInteger(seq) || (seq as number) < 1) return null;
  if (!finite(moveX) || !finite(moveY) || !finite(yaw) || !finite(pitch)) return null;
  if (typeof jump !== 'boolean' || typeof interact !== 'boolean') return null;
  if (typeof use !== 'boolean' || typeof drop !== 'boolean') return null;
  const { reset, sprint, crouch, fire } = data;
  if (fire !== undefined && typeof fire !== 'boolean') return null;
  if (reset !== undefined && typeof reset !== 'boolean') return null;
  if (sprint !== undefined && typeof sprint !== 'boolean') return null;
  if (crouch !== undefined && typeof crouch !== 'boolean') return null;
  if (reel !== -1 && reel !== 0 && reel !== 1) return null;
  if (slot !== 0 && slot !== 1 && slot !== 2) return null;
  const fields = sanitiseInput({ moveX, moveY, yaw, pitch, jump, interact, use, reel, slot, drop });
  return {
    seq: seq as number,
    ...fields,
    ...(reset === undefined ? {} : { reset }),
    ...(sprint === undefined ? {} : { sprint }),
    ...(crouch === undefined ? {} : { crouch }),
    ...(fire === undefined ? {} : { fire }),
  };
}

function parsePhoneAction(value: unknown): PhoneAction | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const action = value as Record<string, unknown>;
  const { item } = action;
  switch (action.kind) {
    case 'withdraw':
      return Number.isSafeInteger(action.amount) && (action.amount as number) >= 1 && (action.amount as number) <= WITHDRAW_MAX ? { kind: 'withdraw', amount: action.amount as number } : null;
    case 'phoneBuy':
      return typeof item === 'string' && Object.hasOwn(PHONE_SHOP_PRICES, item) ? { kind: 'phoneBuy', item: item as PhoneShopItem } : null;
    case 'fakeRepublic':
      return action.pick === 0 || action.pick === 1 || action.pick === 2 ? { kind: 'fakeRepublic', pick: action.pick } : null;
    case 'buy':
      return typeof item === 'string' && Object.hasOwn(STORY_PRICES, item) ? { kind: 'buy', item: item as StoryPriced } : null;
    case 'eat':
      return typeof item === 'string' && Object.hasOwn(STORY_FOODS, item) ? { kind: 'eat', item: item as StoryItemKind } : null;
    default:
      return null;
  }
}

// Validates one message from a client. Returns null for anything malformed.
// Far above the beats of any dance.
const MAX_BEATS = 64;
const SONG_BEATS = SONG_SECONDS / SONG_BEAT_SECONDS;

export function parseClientMessage(raw: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const fields = data as Record<string, unknown>;
  switch (fields.type) {
    case 'create': {
      const name = cleanName(fields.name);
      const token = cleanToken(fields.token);
      return name && token ? { type: 'create', name, token } : null;
    }
    case 'join': {
      const room = cleanRoom(fields.room);
      const name = cleanName(fields.name);
      const token = cleanToken(fields.token);
      return room && name && token ? { type: 'join', room, name, token } : null;
    }
    case 'input': {
      const input = parseInput(fields);
      return input ? { type: 'input', ...input } : null;
    }
    case 'buy':
      return typeof fields.item === 'string' && (SHOP_ITEMS as readonly string[]).includes(fields.item) ? { type: 'buy', item: fields.item as ShopItem } : null;
    case 'pong':
      return { type: 'pong' };
    case 'loading':
      return { type: 'loading' };
    case 'loaded':
      return { type: 'loaded' };
    case 'ready':
      return typeof fields.ready === 'boolean' ? { type: 'ready', ready: fields.ready } : null;
    case 'appearance':
      return isAppearance(fields) ? { type: 'appearance', characterId: fields.characterId, glasses: fields.glasses, top: fields.top, hat: fields.hat, skin: fields.skin, eyes: fields.eyes, smile: fields.smile } : null;
    case 'configure': {
      const { courseId, vehicleId, timeOfDay, weather, chain = false, mode = 'race' } = fields;
      return isCourseId(courseId) && isVehicleId(vehicleId) && isTimeOfDay(timeOfDay) && isWeatherSetting(weather) && typeof chain === 'boolean' && isRoomMode(mode)
        ? { type: 'configure', courseId, vehicleId, timeOfDay, weather, chain, mode }
        : null;
    }
    case 'kick':
      return typeof fields.playerId === 'string' && fields.playerId !== '' ? { type: 'kick', playerId: fields.playerId } : null;
    case 'start':
    case 'complain':
    case 'watchEnding':
    case 'resetWeek':
    case 'restartCheckpoint':
    case 'restartCourse':
    case 'toLobby':
    case 'next':
      return { type: fields.type };
    case 'chat': {
      const text = cleanChat(fields.text);
      return text ? { type: 'chat', text } : null;
    }
    case 'emote':
      return isEmote(fields.emote) ? { type: 'emote', emote: fields.emote } : null;
    case 'haggle': {
      const { sellerId, action, amount } = fields;
      if (typeof sellerId !== 'string' || sellerId.length === 0 || sellerId.length > MAX_SELLER_ID || !(HAGGLE_ACTIONS as readonly unknown[]).includes(action)) return null;
      if (action !== 'counter') return { type: 'haggle', sellerId, action: action as HaggleAction };
      return Number.isSafeInteger(amount) && (amount as number) >= 1 && (amount as number) <= WITHDRAW_MAX ? { type: 'haggle', sellerId, action, amount: amount as number } : null;
    }
    case 'outfit':
      if (fields.decline === true) return { type: 'outfit', decline: true };
      return isOutfitPick(fields.pick) ? { type: 'outfit', pick: cleanPick(fields.pick) } : null;
    case 'phone': {
      const action = parsePhoneAction(fields.action);
      return action ? { type: 'phone', action } : null;
    }
    case 'beat':
      return typeof fields.place === 'string' && fields.place.length > 0 && fields.place.length <= MAX_PLACE_ID ? { type: 'beat', place: fields.place } : null;
    case 'float':
      return typeof fields.on === 'boolean' ? { type: 'float', on: fields.on } : null;
    case 'attendantParks':
      return { type: 'attendantParks' };
    case 'dinnerAnswer':
      return typeof fields.accept === 'boolean' ? { type: 'dinnerAnswer', accept: fields.accept } : null;
    case 'dinnerBeat': {
      const { beat, off } = fields;
      return Number.isInteger(beat) && (beat as number) >= 0 && (beat as number) < MAX_BEATS && finite(off) && Math.abs(off) <= 1 ? { type: 'dinnerBeat', beat: beat as number, off } : null;
    }
    case 'massagePress': {
      const { lane, beat, off } = fields;
      return Number.isInteger(lane) && (lane as number) >= 0 && (lane as number) <= 3 && Number.isInteger(beat) && (beat as number) >= 0 && (beat as number) < SONG_BEATS && finite(off) && Math.abs(off) <= 1
        ? { type: 'massagePress', lane: lane as Lane, beat: beat as number, off }
        : null;
    }
    case 'gesture': {
      const { choice, took } = fields;
      return (TIP_GESTURES as readonly unknown[]).includes(choice) && finite(took) && took >= 0 ? { type: 'gesture', choice: choice as TipGesture, took } : null;
    }
    case 'pose': {
      const { choice, took } = fields;
      return (choice === 0 || choice === 1 || choice === 2) && finite(took) && took >= 0 ? { type: 'pose', choice, took } : null;
    }
    case 'excuse': {
      const { choice, took } = fields;
      return (TIP_GESTURES as readonly unknown[]).includes(choice) && finite(took) && took >= 0 ? { type: 'excuse', choice: choice as TipGesture, took } : null;
    }
    case 'clap':
    case 'boo':
      return { type: fields.type };
    case 'demoVote':
      return isCharacterId(fields.for) ? { type: 'demoVote', for: fields.for } : null;
    case 'flightBurner':
      return typeof fields.take === 'boolean' ? { type: 'flightBurner', take: fields.take } : null;
    case 'flightBurn':
      return fields.way === 1 || fields.way === -1 ? { type: 'flightBurn', way: fields.way } : null;
    case 'flightGrab':
      return typeof fields.what === 'string' && fields.what !== '' && fields.what.length <= 40 ? { type: 'flightGrab', what: fields.what } : null;
    case 'flightHelp':
      return fields.id === null || isCharacterId(fields.id) ? { type: 'flightHelp', id: fields.id } : null;
    case 'bet': {
      const bet = fields.bet;
      if (bet === null) return { type: 'bet', bet: null };
      return isBet(bet) ? { type: 'bet', bet: { kind: bet.kind, ...(bet.number !== undefined ? { number: bet.number } : {}), amount: bet.amount } } : null;
    }
    case 'betReady':
      return typeof fields.on === 'boolean' ? { type: 'betReady', on: fields.on } : null;
    case 'pause':
      return typeof fields.on === 'boolean' ? { type: 'pause', on: fields.on } : null;
    case 'golfShot': {
      const { yaw, power, curve } = fields;
      return finite(yaw) && finite(power) && finite(curve) ? { type: 'golfShot', yaw: wrapAngle(yaw), power: clamp(power, 0, 1), curve: clamp(curve, -1, 1) } : null;
    }
    case 'adminTool':
      return typeof fields.tool === 'string' && (ADMIN_TOOLS as readonly string[]).includes(fields.tool)
        ? { type: 'adminTool', tool: fields.tool as AdminTool }
        : null;
    default:
      return null;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isVec3 = (value: unknown): value is Vec3 =>
  isRecord(value) && finite(value.x) && finite(value.y) && finite(value.z);
const isQuat = (value: unknown): value is Quat => isRecord(value) && finite(value.w) && isVec3(value);
const isVec2 = (value: unknown): value is { x: number; z: number } =>
  isRecord(value) && finite(value.x) && finite(value.z);
const isTextList = (value: unknown): boolean => Array.isArray(value) && value.every(isText);
const isRunView = (value: unknown): boolean =>
  isRecord(value) && [value.left, value.x, value.speed, value.tilt, value.nausea].every(finite) && [value.tipped, value.inside, value.done].every((flag) => typeof flag === 'boolean') &&
  isCharacterList(value.pushers) && isTextList(value.open) && isTextList(value.bottles) && isRecord(value.held) && Object.values(value.held).every(finite) &&
  isRecord(value.cases) && Object.values(value.cases).every(finite) && isByCharacter(value.carrying, isText) && (value.toilet === null || isText(value.toilet)) && (value.staff === 'none' || value.staff === 'alone' || value.staff === 'late');
const isLaneFigure = (value: unknown): boolean =>
  isRecord(value) && isCharacterId(value.id) && [value.x, value.y, value.yaw, value.vy].every(finite) && typeof value.grounded === 'boolean' && typeof value.deep === 'boolean' &&
  (value.stance === 'stand' || value.stance === 'crouch' || value.stance === 'slide');
const isLaneOwn = (value: unknown): boolean =>
  isRecord(value) && isVec3(value.pos) && isVec2(value.walk) && isVec2(value.carry) && isVec2(value.slideDir) && [value.vy, value.slideTicks, value.slideCooldown, value.slideAir, value.launch, value.yaw].every(finite) &&
  [value.grounded, value.crouched, value.use].every((flag) => typeof flag === 'boolean') && (value.platform === null || isCount(value.platform));
const isTrolleyView = (value: unknown): boolean =>
  isRecord(value) && value.kind === 'trolley' && isCharacterList(value.present) && isRunView(value.run) && Array.isArray(value.friends) && value.friends.every(isLaneFigure) && (value.me === undefined || isLaneOwn(value.me));
const isFlag = (value: unknown): boolean => typeof value === 'boolean';
const isOneOf = (value: unknown, of: readonly unknown[]): boolean => of.includes(value);
const isListOf = (value: unknown, test: (entry: unknown) => boolean): boolean => Array.isArray(value) && value.every(test);
const INSPECTOR_ACTS = ['walk', 'talk', 'tap', 'write', 'sigh', 'crouch', 'point'] as const;
const isInspectionView = (value: unknown): boolean => {
  if (!isRecord(value) || !isRecord(value.inspector) || !isRecord(value.bill)) return false;
  const { inspector, bill } = value;
  return [value.t, value.fade, inspector.x, inspector.z, inspector.yaw].every(finite) && isFlag(value.done) && isOneOf(inspector.act, INSPECTOR_ACTS) && isOneOf(inspector.stop, INSPECTION_STOPS) &&
    (value.line === null || isText(value.line)) && isListOf(value.notes, (note) => isOneOf(note, INSPECTION_STOPS)) &&
    [bill.fuel, bill.condition, bill.total].every((row) => row === undefined || finite(row)) && (bill.scratch === undefined || bill.scratch === true) && (bill.shares === undefined || isByCharacter(bill.shares, finite));
};
const isCarReturnView = (value: unknown): boolean =>
  isRecord(value) && value.kind === 'carReturn' && isInspectionView(value.inspection) && isListOf(value.friends, (friend) => isRecord(friend) && isCharacterId(friend.id) && isCount(friend.place) && friend.place <= 5);
const LOUNGE_PHASE_NAMES = ['intro', 'video', 'likes', 'slide', 'done'] as const;
const LOUNGE_ROLE_NAMES = ['star', 'film', 'light', 'free', 'luiz'] as const;
const LOUNGE_KIND_NAMES = ['sartorial', 'buffet', 'card', 'guide', 'review'] as const;
const LOUNGE_CHOICES = [0, 1, 2] as const;
const isPose = (value: unknown): value is Record<string, unknown> => isRecord(value) && isOneOf(value.choice, LOUNGE_CHOICES);
const isLoungeVideo = (value: unknown): boolean =>
  isRecord(value) && isOneOf(value.kind, LOUNGE_KIND_NAMES) && isCharacterId(value.star) && isCount(value.index) && finite(value.seconds) && isFlag(value.suit) && isText(value.caption);
const isLoungePasser = (value: unknown): boolean => isRecord(value) && isCount(value.id) && finite(value.x) && isOneOf(value.dir, [1, -1]) && isFlag(value.turnedBack) && isFlag(value.counted);
const isLoungeResult = (value: unknown): boolean => isRecord(value) && isOneOf(value.kind, LOUNGE_KIND_NAMES) && isCharacterId(value.star) && finite(value.score) && finite(value.likes) && isText(value.comment);
const isLoungeFriend = (value: unknown): boolean => isRecord(value) && isCharacterId(value.id) && finite(value.x) && finite(value.vx) && isOneOf(value.facing, [1, -1]) && isOneOf(value.role, LOUNGE_ROLE_NAMES);
const isLounge = (value: unknown): boolean => {
  if (!isRecord(value)) return false;
  const { video, star, asked, posed, picture, light, luiz, props, score, trolley } = value;
  return isOneOf(value.phase, LOUNGE_PHASE_NAMES) && finite(value.left) && isCount(value.good) && (video === null || isLoungeVideo(video)) && (star === null || (isRecord(star) && finite(star.x) && finite(star.vx))) &&
    (asked === null || (isPose(asked) && finite(asked.left) && isCount(asked.n))) && (posed === null || (isPose(posed) && isFlag(posed.good))) &&
    isRecord(picture) && finite(picture.x) && finite(picture.standX) && (picture.by === 'tripod' || picture.by === 'stand' || isCharacterId(picture.by)) &&
    isRecord(light) && finite(light.x) && (light.by === null || isCharacterId(light.by)) && isFlag(light.lit) &&
    isListOf(value.passers, isLoungePasser) && isRecord(luiz) && finite(luiz.x) && finite(luiz.green) && finite(luiz.slid) && isFlag(luiz.leaning) && (luiz.says === null || isText(luiz.says)) &&
    isRecord(props) && finite(props.eaten) && finite(props.dropped) && isRecord(score) && [score.score, score.framed, score.good, score.passers, score.lit].every(finite) && isFlag(score.leaned) &&
    isListOf(value.results, isLoungeResult) && isListOf(value.friends, isLoungeFriend) &&
    (trolley === null || (isRecord(trolley) && finite(trolley.x) && (trolley.by === 'staff' || isCharacterId(trolley.by)))) && (value.loudspeaker === null || isText(value.loudspeaker));
};
const isWeekCard = (value: unknown): boolean =>
  isRecord(value) && isCharacterId(value.friend) && isText(value.id) && isText(value.title) && finite(value.number) && isTextList(value.unit) && (value.unit as unknown[]).length === 2;
const isFlightSideView = (value: Record<string, unknown>): boolean => {
  const flight = value.flight;
  return isCharacterList(value.present) && isRecord(flight) && isText(flight.part) && [flight.t, flight.left, flight.flying, flight.through].every(finite) && isRecord(flight.held) && Array.isArray(flight.pictures) &&
    typeof flight.done === 'boolean' && typeof flight.landed === 'boolean' && isText(flight.luiz);
};
const isMetroSideView = (value: Record<string, unknown>): boolean => {
  const metro = value.metro;
  return isRecord(metro) && isText(metro.phase) && [metro.t, metro.left, metro.doors, metro.speed, metro.stopsDone, metro.stopsTotal, metro.instruments].every(finite) && isCharacterList(metro.aboard) &&
    (metro.current === null || isCharacterId(metro.current)) && Array.isArray(value.figures) && value.figures.every((f) => isRecord(f) && isCharacterId(f.id) && finite(f.x) && finite(f.yaw) && typeof f.moving === 'boolean') &&
    (value.card === undefined || isWeekCard(value.card));
};
const isStreetSideView = (value: Record<string, unknown>): boolean => {
  const walk = value.walk;
  return finite(value.idle) && isRecord(walk) && [walk.x, walk.speed, walk.phaseSeconds, walk.seed].every(finite) && (walk.facing === 1 || walk.facing === -1) && typeof walk.alone === 'boolean' &&
    (walk.door === null || isCount(walk.door)) && isText(walk.phase) && (walk.left === null || finite(walk.left));
};
const isSideView = (value: unknown): boolean => {
  if (!isRecord(value)) return false;
  switch (value.kind) {
    case 'trolley':
      return isTrolleyView(value);
    case 'carReturn':
      return isCarReturnView(value);
    case 'lounge':
      return isLounge(value.lounge);
    case 'flight':
      return isFlightSideView(value);
    case 'metro':
      return isMetroSideView(value);
    case 'street':
      return isStreetSideView(value);
    default:
      return false;
  }
};
const isVehicleState = (value: unknown): value is VehicleState =>
  isRecord(value) &&
  isVec3(value.pos) &&
  isQuat(value.rot) &&
  isVec3(value.linvel) &&
  (value.resetReady === undefined || typeof value.resetReady === 'boolean') &&
  finite(value.throttle) &&
  finite(value.steer) &&
  finite(value.fuel) &&
  finite(value.health);
const isPlayerSnapshot = (value: unknown): value is PlayerSnapshot =>
  isRecord(value) &&
  isText(value.playerId) &&
  isVec3(value.pos) &&
  finite(value.yaw) &&
  (value.seat === null || isText(value.seat)) &&
  (value.hands === null || isText(value.hands)) &&
  (value.ground === null || (isRecord(value.ground) && isText(value.ground.bodyId) && isVec3(value.ground.localPos))) &&
  isVec2(value.walk) &&
  isVec2(value.carry) &&
  finite(value.vy) &&
  typeof value.grounded === 'boolean' &&
  Array.isArray(value.inventory) &&
  value.inventory.length === 3 &&
  value.inventory.every((slot) => slot === null || isText(slot)) &&
  (value.slot === 0 || value.slot === 1 || value.slot === 2) &&
  finite(value.health) &&
  value.health >= 0 &&
  value.health <= 100 &&
  (value.downed === null || (finite(value.downed) && value.downed >= 0)) &&
  (value.hold === null || (isRecord(value.hold) && isText(value.hold.action) && isText(value.hold.targetId) && finite(value.hold.progress))) &&
  (value.treedent === undefined || (finite(value.treedent) && value.treedent > 0 && value.treedent <= TREEDENT_SECONDS)) &&
  (value.koke === undefined || (finite(value.koke) && value.koke > 0 && value.koke <= KOKE_SECONDS)) &&
  (value.shield === undefined || (finite(value.shield) && value.shield > 0 && value.shield <= SHIELD_HP)) &&
  (value.gun === undefined || value.gun === true) &&
  (value.ammo === undefined || (isCount(value.ammo) && value.ammo <= AMMO_MAX)) &&
  (value.flying === undefined || value.flying === true) &&
  (value.pinned === undefined || value.pinned === true) &&
  (value.stance === undefined || isText(value.stance)) &&
  (value.slide === undefined ||
    (isRecord(value.slide) &&
      isCount(value.slide.ticks) &&
      isCount(value.slide.cooldown) &&
      isCount(value.slide.air) &&
      finite(value.slide.dirX) &&
      finite(value.slide.dirZ) &&
      (value.slide.launch === undefined || (finite(value.slide.launch) && value.slide.launch >= 0))));
const isPropSnapshot = (value: unknown): value is PropSnapshot =>
  isRecord(value) && isText(value.id) && isText(value.kind) && isVec3(value.pos) && isQuat(value.rot);
// Far above the most the director keeps alive (9).
const MAX_ANIMALS = 32;
const isAnimalSnapshot = (value: unknown): boolean =>
  isRecord(value) &&
  isCount(value.id) &&
  (value.kind === 'goat' || value.kind === 'scooter') &&
  finite(value.x) &&
  finite(value.y) &&
  finite(value.z) &&
  finite(value.yaw) &&
  (value.hit === undefined || value.hit === true);
const ENEMY_STATES = ['idle', 'run', 'attack', 'slip', 'down', 'dead'];
// Far above the most the director keeps alive (ENEMY_MAX_ALIVE).
const MAX_ENEMIES = 32;
const isEnemySnapshot = (value: unknown): boolean =>
  isRecord(value) && isCount(value.id) && finite(value.x) && finite(value.y) && finite(value.z) && finite(value.yaw) && typeof value.state === 'string' && ENEMY_STATES.includes(value.state);
// Far above the sellers and walkers a market has.
const MAX_SELLERS = 64;
const isSellerSnapshot = (value: unknown): boolean =>
  isRecord(value) && isText(value.id) && finite(value.x) && finite(value.y) && finite(value.z) && finite(value.yaw) && (SELLER_STATES as readonly unknown[]).includes(value.state) &&
  (value.to === undefined || isText(value.to)) && (value.hostile === undefined || value.hostile === true);
const isScores = (value: unknown): boolean =>
  isRecord(value) && Object.entries(value).every(([id, list]) => isCharacterId(id) && Array.isArray(list) && list.every(isCount));
const isGolfSnapshot = (value: unknown): boolean =>
  isRecord(value) && (value.turn === null || isCharacterId(value.turn)) && (value.ball === null || isVec3(value.ball)) && isScores(value.scores);
const isCableSnapshot = (value: unknown): value is CableSnapshot =>
  isRecord(value) &&
  (value.state === 'stowed' || value.state === 'held' || value.state === 'ground' || value.state === 'attached') &&
  (value.holderId === null || isText(value.holderId)) &&
  (value.anchorId === null || isText(value.anchorId)) &&
  isVec3(value.hookPos) &&
  finite(value.length) &&
  (value.reel === -1 || value.reel === 0 || value.reel === 1);
const isLobbyPlayer = (value: unknown): value is LobbyPlayer =>
  isRecord(value) &&
  isText(value.playerId) &&
  isText(value.name) &&
  isText(value.colour) &&
  PLAYER_COLOUR_PATTERN.test(value.colour) &&
  typeof value.ready === 'boolean' &&
  typeof value.connected === 'boolean' &&
  isAppearance(value.appearance);

const GOAL_STATUSES = ['pending', 'done', 'missed', 'skipped'];
const isFriendView = (value: unknown): boolean =>
  isRecord(value) &&
  ['health', 'food', 'happiness', 'tiredness', 'cash', 'bank'].every((key) => finite(value[key])) &&
  Array.isArray(value.items) &&
  value.items.every(isText) &&
  isRecord(value.caffeine) &&
  finite(value.caffeine.fast) &&
  finite(value.caffeine.slow) &&
  (value.angry === undefined || value.angry === true) &&
  (value.played === undefined || value.played === true) &&
  (value.souvenirs === undefined || (Array.isArray(value.souvenirs) && value.souvenirs.every(isText)));
// Far above the 24 vehicles of the quarter.
const MAX_TRAFFIC = 64;
const isTrafficSnapshot = (value: unknown): boolean =>
  isRecord(value) && isText(value.id) && (value.kind === 'car' || value.kind === 'scooter' || value.kind === 'carriage') &&
  finite(value.x) && finite(value.y) && finite(value.z) && finite(value.yaw) && finite(value.speed) &&
  (value.honk === undefined || value.honk === true) && (value.hit === undefined || value.hit === true);
const isCharacterList = (value: unknown): boolean => Array.isArray(value) && value.every(isCharacterId);
const isGymView = (value: unknown): boolean =>
  isRecord(value) && finite(value.done) && finite(value.goal) && isRecord(value.mine) && Object.entries(value.mine).every(([id, reps]) => isCharacterId(id) && finite(reps));
const isDriveView = (value: unknown): boolean =>
  isRecord(value) && ['help', 'parked', 'offer', 'ending'].every((key) => typeof value[key] === 'boolean') &&
  (value.clock === null || finite(value.clock)) && finite(value.knocks) &&
  (value.signal === null || (ATTENDANT_SIGNALS as readonly unknown[]).includes(value.signal)) && isCharacterList(value.atDoor);
const isJamView = (value: unknown): boolean =>
  isRecord(value) && finite(value.left) && ['late', 'stopped', 'ending'].every((key) => typeof value[key] === 'boolean') &&
  Array.isArray(value.open) && value.open.every((entry) => typeof entry === 'boolean') &&
  Array.isArray(value.reached) && value.reached.every((entry) => entry === null || finite(entry)) &&
  Array.isArray(value.calm) && value.calm.length === 2 && value.calm.every(finite) && isCharacterList(value.atDoor);
const isTally = (value: unknown, keys: readonly string[]): boolean => isRecord(value) && keys.every((key) => finite(value[key]));
const isMassageFriend = (value: unknown): boolean => isTally(value, ['table', 'health', 'from', 'yells']) && typeof (value as Record<string, unknown>).out === 'boolean';
const isMassageView = (value: unknown): boolean =>
  isRecord(value) && ['arrival', 'song', 'tea'].includes(value.part as string) && isTally(value, ['left', 'time', 'calms']) && typeof value.late === 'boolean' &&
  isByCharacter(value.friends, isMassageFriend) &&
  (value.rescue === undefined || (isTally(value.rescue, ['good', 'asked', 'left']) && isCharacterList((value.rescue as Record<string, unknown>).out))) &&
  (value.result === undefined || (isRecord(value.result) && finite(value.result.score) && isByCharacter(value.result.friends, (entry) => isTally(entry, ['longest', 'yells', 'faints'])) &&
    [value.result.relaxed, value.result.loudest].every((id) => id === null || isCharacterId(id))));
const isWindscreenView = (value: unknown): boolean => isRecord(value) && finite(value.steam) && isCharacterList(value.wiping) && isCharacterList(value.tired);
const isWave = (value: unknown): boolean => isRecord(value) && isCharacterList(value.invited) && isCharacterList(value.accepted) && finite(value.beatStartIn) && finite(value.period) && finite(value.beats);
const isByCharacter = (value: unknown, test: (entry: unknown) => boolean): boolean => isRecord(value) && Object.entries(value).every(([id, entry]) => isCharacterId(id) && test(entry));
const isDinnerFriend = (value: unknown): boolean =>
  isRecord(value) && finite(value.dances) && finite(value.good) && finite(value.paid) && finite(value.dodged) && (value.gesture === undefined || (TIP_GESTURES as readonly unknown[]).includes(value.gesture));
const isDinnerView = (value: unknown): boolean =>
  isRecord(value) && (DINNER_PARTS as readonly unknown[]).includes(value.part) && finite(value.left) && typeof value.luizGuest === 'boolean' &&
  isByCharacter(value.friends, isDinnerFriend) &&
  (value.wave === undefined || isWave(value.wave)) &&
  (value.tip === undefined || (isRecord(value.tip) && isCharacterList(value.tip.asked) && (TIP_GESTURES as readonly unknown[]).includes(value.tip.gesture) && finite(value.tip.left))) &&
  (value.finale === undefined || (isRecord(value.finale) && finite(value.finale.beatStartIn) && finite(value.finale.period) && finite(value.finale.beats) && finite(value.finale.level))) &&
  (value.score === undefined || (isRecord(value.score) && finite(value.score.party) && finite(value.score.purse) && finite(value.score.bonus)));
const isCasinoView = (value: unknown): boolean =>
  isRecord(value) && finite(value.spin) && ['bets', 'wheel', 'result', 'board'].includes(value.phase as string) && finite(value.left) && finite(value.table) &&
  (value.drawn === undefined || (Number.isInteger(value.drawn) && (value.drawn as number) >= 0 && (value.drawn as number) <= 36)) &&
  isByCharacter(value.bets, isBet) && isCharacterList(value.ready) && isByCharacter(value.chips, finite) &&
  isByCharacter(value.results, (entry) => isRecord(entry) && finite(entry.net) && (entry.capped === undefined || entry.capped === true));

const isThingAt = (value: unknown): boolean =>
  isRecord(value) && (isCount(value.place) || isVec3(value.floor) || isCharacterId(value.held) || isCharacterId(value.worn));
const isDressingView = (value: unknown): boolean =>
  isRecord(value) && finite(value.left) && typeof value.waiting === 'boolean' && Array.isArray(value.things) &&
  value.things.every((thing) => isRecord(thing) && isCharacterId(thing.owner) && (CLOTHES as readonly unknown[]).includes(thing.kind) && isThingAt(thing.at));
const isSearchView = (value: unknown): boolean =>
  isRecord(value) && finite(value.dawn) && Array.isArray(value.vehicles) && value.vehicles.every((entry) => (LANE_VEHICLES as readonly unknown[]).includes(entry)) &&
  typeof value.called === 'boolean' && isCharacterList(value.bread) && (value.left === undefined || finite(value.left)) && (value.late === undefined || value.late === true);
const isDemoView = (value: unknown): boolean =>
  isRecord(value) && (DEMO_PHASES as readonly unknown[]).includes(value.phase) && (value.presenter === null || isCharacterId(value.presenter)) && finite(value.t) && isCharacterList(value.order) &&
  (value.bug === null || (isRecord(value.bug) && finite(value.bug.id) && (TIP_GESTURES as readonly unknown[]).includes(value.bug.excuse))) && typeof value.frozen === 'boolean' &&
  [value.scores, value.claps, value.boos].every((tally) => isByCharacter(tally, finite)) && isByCharacter(value.votes, isCharacterId) && isCharacterList(value.winners);

const isGarments = (value: unknown): boolean => Array.isArray(value) && value.every((entry) => (GARMENTS as readonly unknown[]).includes(entry));
const isMissingThing = (value: unknown): boolean => isRecord(value) && isText(value.id) && isCharacterId(value.owner) && (GARMENTS as readonly unknown[]).includes(value.garment);
const isPlaceAt = (value: unknown): boolean => isRecord(value) && isText(value.place) && finite(value.level);
const isFlightFriend = (value: unknown): boolean =>
  isRecord(value) && ['up', 'chute', 'down', 'lift'].includes(value.state as string) && [value.left, value.help, value.health, value.falls].every(finite) &&
  isGarments(value.missing) && Array.isArray(value.bag) && value.bag.every((entry) => entry === 'gas' || isMissingThing(entry));
const isBoardRow = (value: unknown): boolean => isRecord(value) && finite(value.fetched) && finite(value.falls) && isGarments(value.missing);
const isFlightView = (value: unknown): boolean =>
  isRecord(value) && isText(value.part) && /^(takeoff|stop[1-4]|ride[1-3]|sunrise|board)$/.test(value.part) && [value.left, value.stop, value.level, value.basketY].every(finite) &&
  (value.burn === null || (isRecord(value.burn) && (value.burn.way === 1 || value.burn.way === -1) && (value.burn.by === 'pilot' || isCharacterId(value.burn.by)) && typeof value.burn.warn === 'boolean')) &&
  (value.burner === null || isCharacterId(value.burner)) && isByCharacter(value.friends, isFlightFriend) &&
  Array.isArray(value.things) && value.things.every((thing) => isMissingThing(thing) && isPlaceAt(thing)) && Array.isArray(value.gas) && value.gas.every(isPlaceAt) &&
  Array.isArray(value.absent) && value.absent.every(isText) && isRecord(value.drift) && isText(value.drift.part) && finite(value.drift.t) &&
  (value.board === undefined || (isRecord(value.board) && isByCharacter(value.board.friends, isBoardRow) && isCharacterList(value.board.bestDressed) && isCharacterList(value.board.mostAir)));
const isFlightMoments = (value: unknown): boolean =>
  isRecord(value) && typeof value.late === 'boolean' && typeof value.photo === 'boolean' && isByCharacter(value.falls, finite) && Array.isArray(value.back) &&
  value.back.every((entry) => isRecord(entry) && isCharacterId(entry.by) && isCharacterId(entry.owner) && (GARMENTS as readonly unknown[]).includes(entry.garment));
const isSky = (value: unknown): boolean =>
  isRecord(value) && [value.from, value.to, value.t, value.wait, value.move].every(finite) && (value.move as number) > 0 &&
  (value.stop === undefined || [0, 1, 2, 3].includes(value.stop as number)) && [value.lift, value.shut, value.landed].every((flag) => flag === undefined || flag === true);

const isCaseAt = (value: unknown): boolean => value === 'bed' || value === 'hand' || value === 'car';

const isStoryState = (data: Record<string, unknown>): boolean =>
  (data.areas === undefined || (Array.isArray(data.areas) && data.areas.every(isText))) &&
  Number.isSafeInteger(data.day) &&
  finite(data.clock) &&
  finite(data.dayLength) &&
  typeof data.night === 'boolean' &&
  Array.isArray(data.goals) &&
  data.goals.every((goal) => isRecord(goal) && isText(goal.id) && isText(goal.label) && GOAL_STATUSES.includes(goal.status as string)) &&
  isRecord(data.friends) &&
  Object.entries(data.friends).every(([id, view]) => isCharacterId(id) && isFriendView(view)) &&
  (data.gym === undefined || isGymView(data.gym)) &&
  (data.pool === undefined || (isRecord(data.pool) && isCharacterList(data.pool.stayed) && (data.pool.floating === undefined || isCharacterList(data.pool.floating)))) &&
  (data.sunset === undefined || data.sunset === true) &&
  (data.gateOpen === undefined || data.gateOpen === true) &&
  (data.leavingIn === undefined || finite(data.leavingIn)) &&
  (data.drive === undefined || isDriveView(data.drive)) &&
  (data.jam === undefined || isJamView(data.jam)) &&
  (data.massage === undefined || isMassageView(data.massage)) &&
  (data.storm === undefined || isWindscreenView(data.storm)) &&
  (data.vibing === undefined || isCharacterList(data.vibing)) &&
  (data.dinner === undefined || isDinnerView(data.dinner)) &&
  (data.casino === undefined || isCasinoView(data.casino)) &&
  (data.dressing === undefined || isDressingView(data.dressing)) &&
  (data.search === undefined || isSearchView(data.search)) &&
  (data.ride === undefined || (isRecord(data.ride) && finite(data.ride.left) && typeof data.ride.ending === 'boolean')) &&
  (data.flight === undefined || isFlightView(data.flight)) &&
  (data.saturday === undefined || (isRecord(data.saturday) && isByCharacter(data.saturday.cases, isCaseAt))) &&
  (data.ownGames === undefined || (isRecord(data.ownGames) && isByCharacter(data.ownGames.progress, finite) && isByCharacter(data.ownGames.helping, isCharacterId))) &&
  [data.lying, data.napped, data.cup].every((list) => list === undefined || isCharacterList(list)) &&
  (data.demo === undefined || isDemoView(data.demo));

// Checks one message from the server. Returns null for anything the page cannot use.
// The server is trusted, but the page may be older than it, and one snapshot without finite numbers would spoil the interpolation for good.
// Fields this version does not know are kept, so a newer server can add to a message.
export function parseServerMessage(raw: string): ServerMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data)) return null;
  const message = data as unknown as ServerMessage;
  switch (data.type) {
    case 'ping':
      return message;
    case 'welcome':
      return isText(data.playerId) && isText(data.room) ? message : null;
    case 'error':
      if (!isText(data.reason)) return null;
      // A reason this version does not know is shown as a general refusal.
      return (ERROR_REASONS as readonly string[]).includes(data.reason) ? message : { type: 'error', reason: 'bad_message' };
    case 'chat':
      return isCount(data.id) && isText(data.playerId) && isText(data.name) && isText(data.text) && isCount(data.at) && (data.replay === undefined || data.replay === true) ? message : null;
    case 'emote':
      return isText(data.playerId) && isEmote(data.emote) ? { type: 'emote', playerId: data.playerId, emote: data.emote } : null;
    case 'lobby':
      return isText(data.room) &&
        (data.phase === 'lobby' || data.phase === 'playing' || data.phase === 'results') &&
        Array.isArray(data.players) &&
        data.players.every(isLobbyPlayer) &&
        (data.adminId === null || isText(data.adminId)) &&
        isText(data.courseId) &&
        isText(data.vehicleId) &&
        isTimeOfDay(data.timeOfDay) &&
        isWeatherSetting(data.weather) &&
        typeof data.chain === 'boolean' &&
        isRoomMode(data.mode) &&
        (data.story === undefined || (isRecord(data.story) && Number.isSafeInteger(data.story.day) && Array.isArray(data.story.finishedDays) && data.story.finishedDays.every((day) => Number.isSafeInteger(day)) && (data.story.clock === undefined || finite(data.story.clock)) && (data.story.finished === undefined || data.story.finished === true) && (data.story.cards === undefined || (Array.isArray(data.story.cards) && data.story.cards.every(isWeekCard))))) &&
        (data.paused === undefined || data.paused === true) &&
        (data.resumeIn === undefined || (finite(data.resumeIn) && data.resumeIn >= 0))
        ? message
        : null;
    case 'daySummary':
      return Number.isSafeInteger(data.day) && [data.done, data.missed, data.skipped].every((list) => Array.isArray(list) && list.every(isText)) && (data.flight === undefined || isFlightMoments(data.flight)) ? message : null;
    case 'tally':
      return isRecord(data.players) && Object.values(data.players).every((row) => isRecord(row) && ['knockouts', 'revives', 'downs', 'ping'].every((key) => isCount(row[key]))) ? message : null;
    case 'toast':
      return isText(data.text) ? message : null;
    case 'complain':
      return isText(data.playerId) && isCount(data.line) ? message : null;
    case 'fakeRepublic':
      return (data.pick === 0 || data.pick === 1 || data.pick === 2) && isCount(data.outcome) ? message : null;
    case 'raceResult':
      return finite(data.time) && data.time >= 0 && finite(data.target) && data.target > 0 && (data.medal === 'gold' || data.medal === 'silver' || data.medal === 'bronze') ? message : null;
    case 'offer':
      return isText(data.sellerId) && isText(data.itemId) && isText(data.name) && (SOUK_KINDS as readonly unknown[]).includes(data.kind) && finite(data.price) && isCount(data.rounds) ? message : null;
    case 'haggleResult':
      return isText(data.sellerId) && (HAGGLE_OUTCOMES as readonly unknown[]).includes(data.outcome) &&
        (data.price === undefined || finite(data.price)) && (data.rounds === undefined || isCount(data.rounds)) && (data.itemId === undefined || isText(data.itemId)) &&
        (data.fake === undefined || typeof data.fake === 'boolean') && (data.fakeText === undefined || isText(data.fakeText))
        ? message
        : null;
    case 'storyState':
      return isStoryState(data) ? message : null;
    case 'stage':
      if (data.side !== undefined) return (SIDE_KINDS as readonly unknown[]).includes(data.side) ? message : null;
      return isText(data.courseId) && isCount(data.index) && isCount(data.of) && data.of >= 1 && data.index < data.of &&
        (data.timeOfDay === undefined || isTimeOfDay(data.timeOfDay)) && (data.weather === undefined || isWeatherSetting(data.weather))
        ? message
        : null;
    case 'splash':
      return isText(data.playerId) && isVec3(data.pos) ? message : null;
    case 'sideSnapshot':
      return isCount(data.tick) && isCount(data.ackSeq) && isSideView(data.side) && (data.effects === undefined || (Array.isArray(data.effects) && data.effects.every((effect) => isRecord(effect) && isText(effect.kind)))) ? message : null;
    case 'snapshot':
      return isCount(data.tick) &&
        isCount(data.ackSeq) &&
        finite(data.elapsed) &&
        data.elapsed >= 0 &&
        isCount(data.checkpoint) &&
        isCount(data.checkpointCount) &&
        isCount(data.restarts) &&
        isCount(data.respawns) &&
        Array.isArray(data.coinsLeft) &&
        data.coinsLeft.every(isText) &&
        isCount(data.wallet) &&
        isCount(data.coinsCollected) &&
        isCount(data.coinsTotal) &&
        data.coinsLeft.length <= data.coinsTotal &&
        data.coinsCollected <= data.coinsTotal &&
        typeof data.won === 'boolean' &&
        typeof data.assisted === 'boolean' &&
        typeof data.full === 'boolean' &&
        (data.absent === undefined || (Array.isArray(data.absent) && data.absent.every(isCharacterId))) &&
        (data.sky === undefined || isSky(data.sky)) &&
        isVehicleState(data.vehicle) &&
        Array.isArray(data.players) &&
        data.players.every(isPlayerSnapshot) &&
        Array.isArray(data.props) &&
        data.props.every(isPropSnapshot) &&
        (data.weather === undefined || isWeather(data.weather)) &&
        (data.traffic === undefined || (Array.isArray(data.traffic) && data.traffic.length <= MAX_TRAFFIC && data.traffic.every(isTrafficSnapshot))) &&
        (data.animals === undefined || (Array.isArray(data.animals) && data.animals.length <= MAX_ANIMALS && data.animals.every(isAnimalSnapshot))) &&
        (data.golf === undefined || isGolfSnapshot(data.golf)) &&
        (data.enemies === undefined || (Array.isArray(data.enemies) && data.enemies.length <= MAX_ENEMIES && data.enemies.every(isEnemySnapshot))) &&
        (data.sellers === undefined || (Array.isArray(data.sellers) && data.sellers.length <= MAX_SELLERS && data.sellers.every(isSellerSnapshot))) &&
        isCableSnapshot(data.cable)
        ? message
        : null;
    case 'event':
      return (EVENT_KINDS as readonly unknown[]).includes(data.kind) &&
        isCount(data.tick) &&
        (data.playerId === undefined || isText(data.playerId)) &&
        (data.pos === undefined || isVec3(data.pos)) &&
        (data.item === undefined || isText(data.item)) &&
        (data.to === undefined || isVec3(data.to)) &&
        (data.hit === undefined || typeof data.hit === 'boolean') &&
        (data.killed === undefined || data.killed === true) &&
        (data.byId === undefined || isText(data.byId)) &&
        (data.spotId === undefined || isText(data.spotId)) &&
        (data.sellerId === undefined || isText(data.sellerId)) &&
        (data.spotKind === undefined || (SPOT_KINDS as readonly unknown[]).includes(data.spotKind)) &&
        (data.ring === undefined || data.ring === null || isText(data.ring)) &&
        (data.points === undefined || isCount(data.points)) &&
        (data.scores === undefined || isScores(data.scores))
        ? message
        : null;
    case 'results':
      return isText(data.courseId) &&
        isText(data.vehicleId) &&
        isTimeOfDay(data.timeOfDay) &&
        isWeatherSetting(data.weather) &&
        finite(data.elapsed) &&
        data.elapsed >= 0 &&
        isCount(data.restarts) &&
        isCount(data.respawns) &&
        isCount(data.wallet) &&
        isCount(data.coinsCollected) &&
        isCount(data.coinsTotal) &&
        data.coinsCollected <= data.coinsTotal &&
        finite(data.finalTime) &&
        data.finalTime >= 0 &&
        Array.isArray(data.stars) &&
        data.stars.length === 3 &&
        data.stars.every((star) => typeof star === 'boolean') &&
        typeof data.assisted === 'boolean' &&
        (data.campaignTotal === undefined || (finite(data.campaignTotal) && data.campaignTotal >= 0))
        ? message
        : null;
    default:
      return null;
  }
}
