// The walk home (Saturday, part 2). Metres, seconds, m/s; MIDI note numbers.
export const PACE = 1.4;
export const INPUT_DEADZONE = 0.05;
export const IDLE_SECONDS = 20;
export const LAST_SECONDS = 45;
export const LAST_SECONDS_ALONE = 90;
export const LAMP_SECONDS = 12;
// Out of the widest picture when the lamp lights, and a usual pace away.
export const DOOR_AHEAD = 16.5;
// The pace a friend who comes after the lamp has to keep to reach his door.
export const LATE_PACE = DOOR_AHEAD / LAMP_SECONDS;

export const ENDING_STAGES = Object.freeze([['buzz', 2], ['photo', 8], ['inside', 3], ['light', 3], ['dark', 2], ['words', 5]] as const);

export const PIANO_X = 14;
export const PIANO_REACH = 1.5;
export const RISE_SECONDS = 3;
export const GAME_PIANO_AFTER = 10;

export const NOTE_MIN = 48;
export const NOTE_MAX = 89;
// Notes in one message: every key let go at once.
export const PIANO_BATCH = 42;
export const DEFAULT_STRENGTH = 84;
export const STRIKES_PER_SECOND = 20;
export const ARRIVALS_PER_SECOND = 40;
// A sender's clock further back than this is a new clock: his page was loaded again.
export const CLOCK_RESTART = 2;
export const PLAY_DELAY = 0.3;
export const PLAY_REST = 2;

export const STRETCH_LENGTH = 11.2;
