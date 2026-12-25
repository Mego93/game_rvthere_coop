export type FlightPart = 'takeoff' | 'stop1' | 'ride1' | 'stop2' | 'ride2' | 'stop3' | 'ride3' | 'stop4' | 'sunrise' | 'board';

// m between the three levels of the basket and the balloons.
export const LEVEL_HEIGHT = 2.5;
export const BASKET = Object.freeze({ halfX: 1.5, halfZ: 2, wall: 0.9, opening: 2 });
export const TOP_RADIUS = 2;
export const DECK_HALF = 1.25;
export const GAP_MAX = 4.5;
export const CLEARANCE = 0.5;

export const STOP_SECONDS = 70;
// With one or two friends.
export const STOP_SECONDS_FEW = 90;
export const TAKEOFF_SECONDS = 30;
export const RIDE_SECONDS = 15;
export const SUNRISE_SECONDS = 45;
export const BOARD_SECONDS = 12;
// s into the sunrise.
export const PHOTO_AT = 20;
export const PHOTO_SECONDS = 5;
export const TOUCHDOWN_AT = 38;
export const TIP_AT = 41;

export const LATE_PENALTY = 15;
export const GAS_SECONDS = 20;
export const HORN_AT = 10;
export const BURN_WARN = 1;
export const BURN_MOVE = 3;
export const PILOT_WAIT = 3;
export const BAG_SIZE = 2;
export const GRAB_RANGE = 1.8;
export const BURNER_RANGE = 1.4;
export const SEE_RANGE = 10;
export const HOME_HAPPINESS = 2;
export const TEA_HEALTH = 60;
export const FALL_HEALTH = 15;
export const RIDE_HEALTH = 10;
export const CHUTE_SECONDS = 8;
// Feet below this y have fallen.
export const FALL_LINE = -17;
export const HELP_SECONDS = 4;
export const HELP_RANGE = 1.6;
export const UP_HEALTH = 30;
export const SOLO_UP_SECONDS = 5;
export const LIFT_DELAY = 5;
export const REWARD_ALL = 10;
export const REWARD_HALF = 5;
export const GARMENTS = Object.freeze(['top', 'trousers', 'jacket', 'leftShoe', 'rightShoe', 'sock', 'secondSock', 'scarf', 'glove'] as const);
export type Garment = (typeof GARMENTS)[number];
