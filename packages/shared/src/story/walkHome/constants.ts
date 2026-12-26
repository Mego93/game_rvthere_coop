// The walk home (Saturday, part 2). Metres, seconds, m/s; MIDI note numbers.
export const PACE = 1.4;
export const INPUT_DEADZONE = 0.05;
export const IDLE_SECONDS = 20;
export const LAST_SECONDS = 45;
export const LAST_SECONDS_ALONE = 90;
export const LAMP_SECONDS = 12;
export const DOOR_AHEAD = 14;
// The pace a friend who comes after the lamp has to keep to reach his door.
export const LATE_PACE = 1.17;

export const ENDING_STAGES = Object.freeze([['buzz', 2], ['photo', 8], ['inside', 3], ['light', 3], ['dark', 2], ['words', 5]] as const);

export const PIANO_X = 14;
export const PIANO_REACH = 1.5;
export const RISE_SECONDS = 3;
export const GAME_PIANO_AFTER = 10;

export const NOTE_MIN = 48;
export const NOTE_MAX = 89;
export const DEFAULT_STRENGTH = 84;
export const STRIKES_PER_SECOND = 20;
export const ARRIVALS_PER_SECOND = 40;
export const PLAY_DELAY = 0.3;
export const PLAY_REST = 2;

export const STRETCH_LENGTH = 11.2;
