import { deepFreeze } from '../../math';

// Lengths are in s. All are starting values.
export const FLIGHT_PARTS = Object.freeze(['turbulence', 'lookback', 'landing'] as const);
export const FLIGHT_PART_SECONDS = deepFreeze({ turbulence: 45, lookback: 75, landing: 30 });
export const TURBULENCE_BEATS = 40;
export const TURBULENCE_PERIOD = 1;
export const TURBULENCE_LEAD = 3;
export const LUIZ_THINGS = Object.freeze(['water', 'blanket', 'bag'] as const);
export const FLYING_PER_MISS = 0.4;
export const FLYING_MAX = 12;
export const LUIZ_SLEEPS_AT = 2;
export const LANDING_WAKE_AT = 5;
export const LANDING_COFFEE_AT = 11;
export const LANDING_TOUCH_AT = 20;

export const MOMENTS_MIN = 6;
export const MOMENTS_MAX = 10;
export const MOMENTS_OF_A_KIND = 2;

export const METRO_FIRST_STOP_AT = 10;
export const METRO_STOP_EVERY = 24;
export const METRO_DOORS_SECONDS = 15;
export const METRO_WALK_SECONDS = 2;
export const METRO_CLOSE_SECONDS = 1;
export const METRO_INSTRUMENTS_MAX = 5;
// s the train waits when the last ones aboard disconnect, and at least before a stop after one comes back.
export const METRO_GRACE_SECONDS = 30;
export const METRO_RETURN_SECONDS = 10;
export const TAXI_LINE = 'Luiz took a taxi from the airport. The taxi was terrible.';
