import { TAJINE_HEAL, type ItemKind } from '../constants';
import { deepFreeze } from '../math';

export const STORY_DAY_SECONDS = 600;
export const STORY_MORNING_HOUR = 8;
export const STORY_NIGHT_HOUR = 23;
export const STORY_BANK_START = 2000;

export const NEED_START = deepFreeze({ health: 100, food: 80, happiness: 70, tiredness: 10 });
export const FOOD_FALL_PER_SECOND = 0.1;
export const HUNGER_BELOW = 25;
export const HUNGER_HEALTH_PER_SECOND = 0.2;
export const TIRED_RISE_PER_SECOND = 0.06;
export const TIRED_SLOW_ABOVE = 80;
export const TIRED_SLOW_FACTOR = 0.85;
export const SLEEP_TIREDNESS = 10;
export const MISSED_GOAL_HAPPINESS = -10;
export const GOAL_DONE_HAPPINESS = 5;

export const VIBECODE_TICK = 10;
export const VIBECODE_HAPPINESS = 5;
export const VIBECODE_TIREDNESS = 4;

export const RAPH_FOOD_FACTOR = 1.5;
export const RAPH_ANGER_FOOD_BELOW = 30;
export const RAPH_ANGER_PER_SECOND = 1;
export const RAPH_ANGER_FALL_PER_SECOND = 2;
export const RAPH_ANGER_MAX = 100;
export const SACHA_SPEND_WINDOW = 120;
export const HUU_PHRASE_WINDOW = 90;
// Happiness lost per second outside a trait window (1 per 20 s).
export const TRAIT_WINDOW_HAPPINESS_FALL = 1 / 20;
export const LOUIS_COMPLAIN_COOLDOWN = 20;
// The client's list of complaints is this long; the server picks the line shown.
export const COMPLAINT_COUNT = 12;
export const LOUIS_COMPLAIN_HAPPINESS = 2;
export const COFFEE_FAST = deepFreeze({ factor: 1.25, seconds: 60, slowFactor: 0.85, slowSeconds: 30 });
export const SUNIL_CODE_FALL_PER_SECOND = 1 / 6;
export const SUNIL_CODE_REFILL = 25;
export const SUNIL_CODE_HEALTH_PER_SECOND = 0.2;

export const FAKE_REPUBLIC_BELOW = 200;
export const FAKE_REPUBLIC_OUTCOMES: readonly number[] = deepFreeze([0, 300, 600, 1000]);
export const FAKE_REPUBLIC_WEIGHTS: readonly number[] = deepFreeze([0.25, 0.35, 0.25, 0.15]);
export const STORY_DOWN_LOSE_SECONDS = 60;
// m, a together goal needs every present friend within this of the spot.
export const TOGETHER_RADIUS = 3;

export type StoryItemKind = ItemKind | 'nutellaCrepe' | 'water' | 'tea' | 'coffee' | 'pizza';
export const STORY_FOOD_ITEMS = Object.freeze(['nutellaCrepe', 'water', 'tea', 'coffee', 'pizza'] as const);

// Dirhams.
export const STORY_PRICES = deepFreeze({ fromageBlanc: 15, kokeZero: 10, treedent: 8, nutellaCrepe: 25, tajine: 80, water: 5, tea: 10, coffee: 15 });
export type StoryPriced = keyof typeof STORY_PRICES;
export const PHONE_SHOP_PRICES = deepFreeze({ tcgPack: 150, shirt: 600, suit: 1500 });
export type PhoneShopItem = keyof typeof PHONE_SHOP_PRICES;
export const PHONE_BUY_HAPPINESS = 10;
export const KITCHEN_WITHDRAW = 500;

// Starting values (not in the plan's table): what eating each item gives. Health is the tajine's TAJINE_HEAL.
export const STORY_FOODS: Readonly<Record<string, { food: number; health: number; happiness: number }>> = deepFreeze({
  tajine: { food: 50, health: TAJINE_HEAL, happiness: 10 },
  treedent: { food: 2, health: 0, happiness: 2 },
  fromageBlanc: { food: 15, health: 0, happiness: 3 },
  kokeZero: { food: 5, health: 0, happiness: 3 },
  nutellaCrepe: { food: 25, health: 0, happiness: 10 },
  water: { food: 3, health: 0, happiness: 0 },
  tea: { food: 5, health: 0, happiness: 2 },
  coffee: { food: 5, health: 0, happiness: 2 },
  pizza: { food: 45, health: 0, happiness: 8 },
});

// Step 41d: the tailor and the souk.
export const OUTFIT_HAPPINESS = 15;
export const OUTFIT_DECLINE_HAPPINESS = -5;
export const HAGGLE_FIRST_FACTOR = 2;
export const HAGGLE_FIRST_SPREAD = 0.1;
export const HAGGLE_ROUNDS = 3;
export const HAGGLE_INSULT_BELOW = 0.3;
// The chance an offer between fair and his price is taken: the base at fair, the base plus the span at his price.
export const HAGGLE_ACCEPT_BASE = 0.2;
export const HAGGLE_ACCEPT_SPAN = 0.7;
export const RUDE_REFUSAL_SECONDS = 6;
export const FAKE_CHANCE = 0.2;
export const FAKE_HAPPINESS = -5;
export const BUY_HAPPINESS = 5;
export const BUY_LIKED_HAPPINESS = 10;
export const BUY_SNEAKERS_HAPPINESS = 15;
// m, every present friend this close to the car ends the souk walk.
export const SOUK_CAR_RADIUS = 6;
export const SOUK_RETURN_SECONDS = 5;

// Sellers and the crowd (sellers.ts).
export const SELLERS_MAX_NEAR = 3;
export const SELLER_PAUSE_SECONDS = 20;
// Before a seller first bothers a friend: this and up to as much again.
export const SELLER_FIRST_SECONDS = 5;
export const SELLER_NOTICE_RANGE = 8;
export const SELLER_OFFER_DISTANCE = 1.6;
// m a seller walks after a friend, approaching and again after offering, before giving up.
export const SELLER_FOLLOW_MAX = 8;
export const SELLER_LOSE_RANGE = 5;
export const SELLER_OFFER_SECONDS = 20;
export const SELLER_WALK_SPEED = 1.6;
// m, from where a friend can answer an offer, and from where a second refusal still counts.
export const SELLER_REACH = 3.5;
export const SELLER_RUDE_REACH = 9;
export const CROWD_WALKERS = 20;
export const CROWD_SPEED = 1.1;
export const CROWD_SPEED_SPREAD = 0.4;
// m from a fighter within which the crowd steps aside and no seller approaches, and how far aside.
export const CROWD_ASIDE_RANGE = 10;
export const CROWD_ASIDE_DISTANCE = 1.2;
export const HOSTILE_CROWD = 2;
export const HOSTILE_SECONDS = 30;
export const HOSTILE_KO_SECONDS = 5;

// Step 41e-1: Tuesday.
export const GYM_BEAT_SECONDS = 1.3;
// s either side of the beat.
export const GYM_BEAT_WINDOW = 0.2;
export const GYM_REPS_EACH = 20;
export const GYM_REPS_MIN = 5;
export const GYM_HEALTH = 10;
export const GYM_TIREDNESS = 10;
export const POOL_STAY_SECONDS = 5;
export const FLOAT_TIREDNESS_PER_SECOND = -1;
export const FLOAT_HAPPINESS_PER_SECOND = 0.5;
export const FLOAT_TIREDNESS_DAY_LIMIT = -30;
export const FLOAT_HAPPINESS_DAY_LIMIT = 10;
export const CANNONBALL_HAPPINESS = 2;
export const CANNONBALLS_A_DAY = 5;
// 19:00 on the 600 s day from 8:00 to 23:00.
export const SUNSET_CLOCK = 440;
export const GATE_NOTICE_SECONDS = 5;
export const LOST_SECONDS = 120;
// m by road.
export const LOST_PROGRESS = 50;
// Degrees from the kerb line.
export const PARK_ANGLE = 10;
export const PARK_HOLD_SECONDS = 2;
export const PARK_CLOCK_SECONDS = 90;
export const PARK_NEAR = 15;
export const KNOCK_PRICE = 50;
export const KNOCK_MAX = 200;
export const KNOCK_GAP_SECONDS = 2;
export const ATTENDANT_PRICE = 20;
export const ATTENDANT_PARKS_PRICE = 50;
export const ATTENDANT_WRONG = 0.25;
export const CLEAN_PARK_HAPPINESS = 5;
export const DOOR_RADIUS = 15;

// The birthday dinner (41e-2). Lengths are in s.
export const DINNER_PARTS = Object.freeze(['arrival', 'meal', 'dances1', 'fire', 'photo', 'dances2', 'candles', 'waiter', 'finale', 'board'] as const);
export const DINNER_PART_SECONDS = Object.freeze({ arrival: 20, meal: 20, fire: 25, photo: 15, candles: 25, waiter: 15, finale: 40, board: 12 });
// One wave of a dances part: the invitation, the dance and the tip.
export const INVITE_SECONDS = 5;
export const DANCE_SECONDS = 12;
export const WAVE_TIP_SECONDS = 3;
export const WAVES_MAX = 3;
export const DANCE_BEATS = 12;
export const DANCE_PERIOD = 1;
// s from the start of the dance to its first beat.
export const DANCE_LEAD = 0.5;
export const DANCE_GOOD = 9;
export const DANCE_FAIR = 5;
export const DANCE_HAPPINESS = Object.freeze({ good: 8, fair: 4, poor: 1 });
export const CLAP_NEEDED = 8;
export const CLAP_BONUS_MAX = 3;
export const BEAT_WINDOW = 0.2;
// A beat's message is heard from this long before it to this long after.
export const BEAT_EARLY_SECONDS = 0.3;
export const BEAT_LATE_SECONDS = 1;
export const TIP_PRICE = 50;
export const TIP_DODGE_SECONDS = 1.5;
export const TIP_ARRIVAL_SECONDS = 2.5;
export const TIP_GESTURES = Object.freeze(['menu', 'phone', 'ceiling'] as const);
export const FINALE_BEATS = 20;
export const FINALE_PERIOD = 1;
// s of the finale before its first beat: the lights drop and the cake comes in.
export const FINALE_LEAD = 10;
export const FINALE_RUN = 4;
export const FINALE_LEVEL_MAX = 5;
export const FINALE_HAPPINESS = 5;
export const FINALE_LUIZ_HAPPINESS = 15;
export const SCORE_GOOD = 0.8;
export const SCORE_FAIR = 0.5;
export const SCORE_BONUS = Object.freeze({ good: 10, fair: 5 });

// The casino.
export const BET_KINDS = Object.freeze(['red', 'black', 'odd', 'even', 'dozen1', 'dozen2', 'dozen3', 'number'] as const);
export const BET_STEP = 10;
export const BET_MIN = 10;
export const BET_MAX = 100;
export const BET_NUMBER_MAX = 20;
export const CASINO_CHIPS = 200;
export const CASINO_SPINS = 8;
export const CASINO_BET_SECONDS = 15;
export const CASINO_WHEEL_SECONDS = 6;
export const CASINO_RESULT_SECONDS = 4;
export const CASINO_BOARD_SECONDS = 12;
export const CASINO_WIN_CAP = 1000;
export const CASINO_UP_HAPPINESS = 5;
export const CASINO_DOWN_HAPPINESS = -3;
export const CASINO_TABLE_HAPPINESS = 5;
// m from the table within which a friend on foot can bet.
export const CASINO_REACH = 3;
// s from the restaurant found to the dinner.
export const DINNER_ENTER_SECONDS = 3;

// Step 41f-1: Wednesday. 14:00 on the 600 s day.
export const MIDDAY_CLOCK = 240;
export const VIBE_TOGETHER_SECONDS = 10;
export const VIBE_TOGETHER_HAPPINESS = 8;
export const VIBE_TOGETHER_MAX = 6;
export const APPOINTMENT_SECONDS = 180;
export const APPOINTMENT_SMALL_SECONDS = 240;
export const APPOINTMENT_SMALL_GROUP = 2;
export const ON_TIME_HAPPINESS = 5;
export const BLOCKAGE_SECONDS = 45;
export const CALM_SECONDS = 3;
export const CALM_REACH = 2;
export const RIAD_STOP_SPEED = 0.3;
export const RIAD_STOP_SECONDS = 1;
export const RIAD_ENDING_SECONDS = 6;
// m from the Lodgy's front at which a blockage is reached, and from a man that Luiz's complaint is heard.
export const BLOCKAGE_REACH = 12;
export const COMPLAINT_REACH = 5;

// Step 41f-2: the massage. The song's beat is 96 a minute.
export const MASSAGE_PRICE = 300;
export const MASSAGE_ARRIVAL_SECONDS = 20;
export const MASSAGE_ARRIVAL_HEALTH = 50;
export const SONG_SECONDS = 240;
export const SONG_BEAT_SECONDS = 0.625;
export const TEA_SECONDS = 30;
export const MASSAGE_MISS_HEALTH = 1;
export const YELL_MISSES = 4;
export const YELL_GAP_SECONDS = 5;
export const CALM_RUN = 8;
export const CALM_HEALTH = 3;
export const CALMS_MAX = 5;
export const RESCUE_SECONDS = 15;
export const RESCUE_SHARE = 0.75;
export const RESCUE_HEALTH = 25;
export const COLD_HEALTH = 15;
export const COLD_HAPPINESS = -10;
export const WAKE_REST_SECONDS = 3;
export const ALONE_COLD_SECONDS = 5;
export const MASSAGE_TIREDNESS = -30;

// The windscreen on the way home, 0 clear to 100.
export const STEAM_PER_SECOND = 1.5;
export const STEAM_PER_PASSENGER = 1;
export const STEAM_ALONE_PER_SECOND = 0.5;
export const STEAM_ALONE_MAX = 40;
export const WIPE_PER_SECOND = 12;
export const ARM_SECONDS = 4;
export const ARM_REST_SECONDS = 8;
export const PUDDLE_STEAM = 50;
// m/s above which entering a puddle throws water over the glass.
export const PUDDLE_SPEED = 50 / 3.6;
// The car's grip in a puddle, over the rain's.
export const PUDDLE_GRIP = 0.6;
export const STORM_CLEAN_HAPPINESS = 5;
// s between strikes, and from a strike to its thunder.
export const LIGHTNING_SECONDS = Object.freeze({ min: 25, max: 35 });
export const THUNDER_SECONDS = Object.freeze({ min: 1, max: 3 });

// Friday, on the ground: the dressing, the search for the shuttle, the afternoon and demo night.
export const DRESS_SECONDS = 60;
export const DRESS_HORNS: readonly number[] = Object.freeze([30, 10]);
export const DRESS_LOAD_SECONDS = 20;
export const THROW_REACH = 6;
export const THROW_ANGLE = Math.PI / 4;
export const THING_REACH = 1.2;
export const THING_LIT = 3;
export const LOST_CLOTHES_MAX = 2;
export const SEARCH_SECONDS = 180;
export const SEARCH_SMALL_SECONDS = 240;
export const SEARCH_WARN_SECONDS = 30;
export const VEHICLE_REACH = 3.5;
export const SHUTTLE_RADIUS = 6;
export const SHUTTLE_HAPPINESS = 5;
export const SHUTTLE_LATE_STOP = 15;
export const BREAD_FOOD = 10;
export const RIDE_SECONDS = 10;
export const RIDE_ENDING_SECONDS = 6;
export const RETURN_CLOCK = 120;
export const EARLY_TIREDNESS = 30;
export const NAP_RATE = 2;
export const NAP_MAX = 30;
export const NAP_SECONDS = 10;
export const GAME_RATE = 1.25;
export const GAME_FAST = 1.5;
export const GAME_DONE = 50;
export const EVENING_CLOCK = 440;
export const DEMO_NOTICE = 10;
export const DEMO_SECONDS = 20;
export const BUG_FIRST = 3;
export const BUG_LAST = 17;
export const BUG_SECONDS = 2;
export const CRASH_SECONDS = 2;
export const CLAP_WANTED = 5;
export const VOTE_SECONDS = 15;
export const DEMO_BOARD_SECONDS = 8;
export const WINNER_HAPPINESS = 15;
export const VOTER_HAPPINESS = 5;

// Saturday: m to reach one's suitcase and the car's back with it, and the walk while carrying it.
export const CASE_TAKE_REACH = 1.6;
export const CASE_LOAD_REACH = 3;
export const CASE_WALK = 0.8;
// What a friend's hands hold while he carries his suitcase.
export const CASE_HANDS = 'case';
// s of running time at the villa before everyone is put in the car, and when that is said.
export const SATURDAY_LEAVE_SECONDS = 240;
export const SATURDAY_WARN_SECONDS = 210;
export const SATURDAY_FUEL = 0.5;
// m/s the car must be under, for this many s, to stand in the return bay.
export const BAY_SPEED = 0.5;
export const BAY_STILL_SECONDS = 1;
export const SOON_SECONDS = 6;
