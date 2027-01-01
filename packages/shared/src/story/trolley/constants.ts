// The trolley run (Saturday, part 1). Metres, seconds, m/s; every amount is a starting value.
export const LANE_END = 300;
export const TROLLEY_START = 8;
export const TROLLEY_END = 294;
export const TROLLEY_HALF_LENGTH = 0.75;
// The deck with its suitcases: low enough to jump over, whoever sits on it.
export const TROLLEY_HEIGHT = 0.8;
// The room kept between the trolley and what is closed: a friend fits in it.
export const STAND_GAP = 0.75;

// By how many push the same way; a third adds nothing.
export const PUSH_SPEEDS: readonly number[] = Object.freeze([0, 2.5, 3.2]);
export const LONE_SLOPE_FACTOR = 0.5;
export const TROLLEY_ACCEL = 3;
export const TROLLEY_BRAKE = 6;
export const HANDLE_REACH = 1.2;
// The first pusher's feet behind the trolley's middle, and each further one behind him.
export const PUSHER_BACK = TROLLEY_HALF_LENGTH + 0.42;
export const PUSHER_STEP = 0.5;
export const LET_GO_HARD = 2;
export const HIT_HARD = 1.5;

export const BELT_SPEED = 2;
export const WALKWAY_SPEED = 1;
export const CASE_ROLL_SPEED = 2;
export const CASE_ROLL_GAP = 1.6;
export const CASE_ROLL_FROM = 292;
// m left between two that stop one behind the other: room for a friend.
export const CASE_REST_GAP = 1.4;

export const CONTROL_REACH = 1.2;
export const TOWER_HOLD_SECONDS = 1.5;
export const CASE_HOLD_SECONDS = 0.6;
export const REACHED_WITHIN = 1.2;
export const STAFF_OPEN_SECONDS = 45;
// Luiz alone: the staff see to what has no lever or button.
export const STAFF_OPEN_ALONE_SECONDS = 5;

export const BACK_DISTANCE = 60;
export const BACK_FALL = 2.5;
export const BACK_SECONDS = 2;

export const TIPPED_SECONDS = 3;
export const NAUSEA_START = 30;
export const NAUSEA_BUMP = 10;
export const NAUSEA_TIP = 30;
export const NAUSEA_WATER = -25;
export const NAUSEA_SMOOTH = -5;
export const SMOOTH_SECONDS = 5;
export const SMOOTH_MIN_SPEED = 0.5;
export const TOILET_REACH = 1.5;
export const TOILET_SECONDS = 8;
export const BOTTLE_TAKE = 0.7;
export const BOTTLE_HAND_REACH = 1.5;
export const LUIZ_REACH = 1.2;

export const FLIGHT_SECONDS = 240;
export const FLIGHT_SECONDS_FEW = 300;
export const FEW_FRIENDS = 2;
export const FLIGHT_CALLS: readonly number[] = Object.freeze([120, 60, 30]);
export const LATE_CALL_EVERY = 30;
export const STAFF_PUSH_AFTER = 180;
export const STAFF_SPEED = 3.2;
export const RUN_ON_TIME_HAPPINESS = 5;
// A friend this close to the plane's door is there.
export const PLANE_DOOR = 297;
export const PLANE_DOOR_RADIUS = 8;
