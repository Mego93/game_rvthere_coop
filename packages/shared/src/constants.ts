import { deepFreeze, vec3, type Vec3 } from './math';

export const TICK_RATE = 60;
export const TICK_DT = 1 / TICK_RATE;
export const GRAVITY = 9.81;
// Most simulation steps run in one frame (client) or one loop iteration (server); the rest of the backlog is dropped.
export const CLIENT_MAX_CATCHUP_STEPS = 5;
export const SERVER_MAX_CATCHUP_STEPS = 3;
// The server broadcasts a snapshot every this many ticks: 20 per second.
export const SNAPSHOT_EVERY_TICKS = 3;
// The client draws the world this many seconds in the past, between two snapshots.
export const INTERPOLATION_DELAY = 0.1;
// How many snapshots the client keeps: two seconds' worth.
export const SNAPSHOT_BUFFER_SIZE = 40;
// Fraction by which each late snapshot pulls the client's estimate of the server clock back.
export const CLOCK_OFFSET_SMOOTHING = 0.05;

// Everything at character size is its base size times this; vehicles, road, speeds, masses and forces are not scaled.
export const CHARACTER_SCALE = 0.8;

export const MAX_PLAYERS = 6;
export const NAME_MAX_LENGTH = 16;

// Chat: text length counted in code points after trim; a token bucket per player on the room clock; lines kept per room.
export const CHAT_MAX_LENGTH = 120;
export const CHAT_BURST = 4;
export const CHAT_REFILL_SECONDS = 1.5;
export const CHAT_HISTORY = 30;
export const CHAT_PHRASES = Object.freeze(['Ready!', 'Wait for me', 'Go go go', 'Slow down', 'Need fuel', 'Need a repair', 'Use the winch', 'Thanks!', 'Le mal est fait'] as const);
export const EMOTES = Object.freeze(['sixSeven', 'dab', 'wave', 'dance'] as const);
export type Emote = (typeof EMOTES)[number];
// s an emote plays on the client, and the least time between one player's emotes on the server.
export const EMOTE_SECONDS = 2.5;
export const EMOTE_COOLDOWN = 3;
export const PLAYER_COLOURS = deepFreeze(['#e4572e', '#17bebb', '#ffc914', '#76b041', '#a05cdc', '#f28cb1'] as const);

// Per-player input queue on the server.
export const INPUT_QUEUE_MAX = 8;
// Above this many queued inputs the server consumes two per tick to catch up.
export const INPUT_QUEUE_FAST_ABOVE = 3;
// After this many ticks with no new input the server substitutes a neutral input.
export const NEUTRAL_AFTER_TICKS = 15;

// Seconds between pings, and seconds of silence after which a connection counts as gone.
export const PING_INTERVAL = 2;
export const SILENCE_TIMEOUT = 6;
// Seconds a client may be silent after saying it is loading a stage, which can block its page.
export const LOAD_SILENCE_GRACE = 30;
// Messages per second allowed from one connection, and seconds over the limit before it is closed.
export const RATE_LIMIT_PER_SECOND = 120;
export const RATE_LIMIT_CLOSE_AFTER = 3;
// Seconds a room survives with nobody connected.
export const EMPTY_ROOM_TIMEOUT = 60;
// Rooms the server holds at once; each one is a physics world.
export const MAX_ROOMS = 50;

// Server hardening
// WebSocket connections in total; leaves room for players still on the home page and for takeovers.
export const MAX_CONNECTIONS = 360;
// Per client address (two families at most behind one address).
export const MAX_CONNECTIONS_PER_ADDRESS = 12;
// Connections one room object accepts (6 players plus spectators and takeovers).
export const MAX_CONNECTIONS_PER_ROOM = 12;
// No valid message is anywhere near this size; larger ones close the connection.
export const MAX_MESSAGE_BYTES = 4096;
// Bytes queued to one socket before it is dropped as a reader that cannot keep up.
export const MAX_SEND_BUFFER = 1048576;
// `create` messages one address may send in any 60 s.
export const CREATE_PER_MINUTE = 5;
// Seconds an empty room survives when nobody but its creator ever joined (the owner's call).
export const SOLO_ROOM_TIMEOUT = 30;
// A connection with this many over-limit seconds within the window is closed.
export const RATE_LIMIT_STRIKES = 4;
export const RATE_LIMIT_STRIKE_WINDOW = 8;
// Seconds between timer runs before the excess counts as a stall.
export const STALL_GRACE = 1;
// Seconds between failure reports from one source.
export const REPORT_INTERVAL = 10;
// Seconds the server waits for a peer to answer a close frame before dropping the socket.
export const SOCKET_CLOSE_TIMEOUT = 1;

export type Surface = 'road' | 'sand' | 'riverbed' | 'gravel' | 'mud' | 'dirt';

// grip multiplies the vehicle's tyre grip; rolling is resistance as a fraction of the vehicle's weight.
export const SURFACES: Record<Surface, { grip: number; rolling: number }> = deepFreeze({
  road: { grip: 1, rolling: 0.015 },
  gravel: { grip: 0.8, rolling: 0.05 },
  riverbed: { grip: 0.7, rolling: 0.15 },
  sand: { grip: 0.6, rolling: 0.15 },
  mud: { grip: 0.55, rolling: 0.22 },
  dirt: { grip: 0.7, rolling: 0.06 },
});

export const REFERENCE_SLOPES_DEG = deepFreeze({ gentle: 8, medium: 15, steep: 25 } as const);
export type ReferenceSlope = keyof typeof REFERENCE_SLOPES_DEG;

// Friction coefficient of every ground and wall collider.
export const COURSE_FRICTION = 1;
// Friction coefficient of the vehicle's chassis box, which touches things only when the vehicle tips or scrapes.
export const CHASSIS_FRICTION = 0.5;
// Below this speed (m/s) the vehicle counts as stopped when deciding whether resistance holds it.
export const VEHICLE_STOPPED_SPEED = 0.1;
// Each wheel's suspension can push with at most this many times the vehicle's weight.
export const MAX_SUSPENSION_FORCE_PER_WEIGHT = 4;

// Winch cable starting values, from experiments/cable/RESULTS.md. Used from build step 6.
// Stiffness in N/m per kilogram of vehicle; the tension cap is a fraction of the vehicle's weight.
export const WINCH_STIFFNESS_PER_KG = 150;
export const WINCH_DAMPING_RATIO = 1;
export const WINCH_FORCE_PER_WEIGHT = 0.65;
export const WINCH_REEL_SPEED = 1;
export const WINCH_MIN_LENGTH = 1.5;
export const WINCH_MAX_LENGTH = 30;
// m, from which the winch rope is drawn red as a warning that the hook is about to leave the hands.
export const WINCH_WARN_LENGTH = 26;
// m, from the chest to the winch box, an anchor point or a ground hook.
export const HOOK_RANGE = 2 * CHARACTER_SCALE;
// m above a static anchor's pose, where the hook attaches.
export const ANCHOR_HEIGHT = 0.5;
// m, the downward search for ground under a dropped hook.
export const HOOK_DROP_RAY = 50;

// Players on foot.
export const PLAYER_RADIUS = 0.35 * CHARACTER_SCALE;
export const PLAYER_HEIGHT = 1.8 * CHARACTER_SCALE;
export const PLAYER_EYE_HEIGHT = 1.6 * CHARACTER_SCALE;
export const PLAYER_WALK_SPEED = 4.5;
export const PLAYER_SPRINT_SPEED = 7.0;
export const PLAYER_CROUCH_SPEED = 2.2;
export const PLAYER_CROUCH_HEIGHT = 1.1 * CHARACTER_SCALE;
export const PLAYER_CROUCH_EYE_HEIGHT = 0.95 * CHARACTER_SCALE;
// The knee slide: starts from a sprint, keeps its speed for a while, then falls to the crouch speed.
export const PLAYER_KNEESLIDE_SPEED = 9.0;
// s at PLAYER_KNEESLIDE_SPEED, out of PLAYER_KNEESLIDE_TIME.
export const PLAYER_KNEESLIDE_HOLD = 0.35;
export const PLAYER_KNEESLIDE_TIME = 0.8;
// m/s of horizontal speed needed to start one.
export const PLAYER_KNEESLIDE_MIN_SPEED = 5.5;
export const PLAYER_KNEESLIDE_COOLDOWN = 1.0;
// rad/s the slide's direction may turn toward the wish direction.
export const PLAYER_KNEESLIDE_STEER = 0.6;
// A slide ends when it moves slower than this (a wall), or after this many ticks in the air.
export const PLAYER_KNEESLIDE_STOP_SPEED = 1;
export const PLAYER_KNEESLIDE_AIR_TICKS = 12;
export const PLAYER_GROUND_ACCEL = 40;
export const PLAYER_AIR_ACCEL = 10;
export const PLAYER_JUMP_SPEED = 5;
// Not scaled: the roof guard uses it, and 0.24 would tie with the ford rock's 0.24 m height.
export const PLAYER_STEP_HEIGHT = 0.3;
export const PLAYER_SNAP_DISTANCE = 0.3 * CHARACTER_SCALE;
export const PLAYER_MAX_SLOPE_DEG = 45;
export const PLAYER_SLIDE_SLOPE_DEG = 50;
export const PLAYER_CONTROLLER_OFFSET = 0.02;
// A capsule is lifted this much when tested for overlap, so standing on the ground is not an overlap.
export const PLAYER_OVERLAP_LIFT = 0.05;
// Height above a standing spot's feet of the ray that checks for a wall between the vehicle and the spot.
export const SPAWN_WALL_RAY_HEIGHT = 0.9 * CHARACTER_SCALE;
export const PLAYER_KILL_RESPAWN_DELAY = 3;
export const BOARD_RANGE = 2 * CHARACTER_SCALE;
export const DRIVER_DOOR_RANGE = 1.5;
export const SEAT_EXIT_DISTANCE = 0.9;
export const SHOVE_STEP = 0.1;
export const SHOVE_MAX_DISTANCE = 4;
// Client only.
export const LOOK_SENSITIVITY = 0.0025;
export const CAMERA_DISTANCE = 3.2 * CHARACTER_SCALE;
export const CAMERA_SHOULDER = 0.6 * CHARACTER_SCALE;
export const CAMERA_MIN_DISTANCE = 0.4 * CHARACTER_SCALE;
export const CAMERA_WALL_MARGIN = 0.2 * CHARACTER_SCALE;

// Prediction (client).
// A correction larger than this (m) moves the player at once.
export const PREDICTION_TELEPORT_DISTANCE = 1;
// Per second; a smaller correction fades out as 1 - exp(-rate * dt) per frame.
export const PREDICTION_SMOOTH_RATE = 12;
// A correction smaller than this (m) is ignored.
export const PREDICTION_IGNORE_DISTANCE = 0.002;
// Inputs kept for replay: two seconds' worth.
export const PREDICTION_MAX_PENDING = 120;

export const PLAYER_COLOUR_PATTERN = /^#[0-9a-f]{6}$/;

// Props and push.
export type PropClass = 'light' | 'heavy';
export interface PropKindConfig {
  class: PropClass;
  halfExtents: Vec3;
  mass: number;
  friction: number;
  // Where the winch hook attaches, in the prop's own frame from its centre; null for light props.
  anchor: Vec3 | null;
}

export const PROP_KINDS = deepFreeze({
  crate: { class: 'light', halfExtents: vec3(0.3 * CHARACTER_SCALE, 0.3 * CHARACTER_SCALE, 0.3 * CHARACTER_SCALE), mass: 15, friction: 0.6, anchor: null },
  barrier: { class: 'heavy', halfExtents: vec3(1.0 * CHARACTER_SCALE, 0.5 * CHARACTER_SCALE, 0.4 * CHARACTER_SCALE), mass: 150, friction: 0.5, anchor: vec3(0, 0.5 * CHARACTER_SCALE, 0) },
  cart: { class: 'light', halfExtents: vec3(0.5 * CHARACTER_SCALE, 0.4 * CHARACTER_SCALE, 0.8 * CHARACTER_SCALE), mass: 40, friction: 0.6, anchor: null },
  scooter: { class: 'light', halfExtents: vec3(0.3 * CHARACTER_SCALE, 0.45 * CHARACTER_SCALE, 0.6 * CHARACTER_SCALE), mass: 30, friction: 0.6, anchor: null },
} satisfies Record<string, PropKindConfig>);
export type PropKind = keyof typeof PROP_KINDS;

// N per player.
export const PUSH_FORCE = 1500;
// N per player on a vehicle tipped more than 45 degrees.
export const PUSH_FORCE_TIPPED = 4000;
// Degrees from world up beyond which a vehicle counts as tipped.
export const PUSH_TIPPED_DEG = 45;
// m/s^2; caps the force on light things at mass times this.
export const PUSH_MAX_ACCEL = 10;
// m above the feet, where a player pushes.
export const PUSH_HEIGHT = 1.0 * CHARACTER_SCALE;
// Pushers counted on the vehicle, in join order.
export const PUSH_MAX_PUSHERS_VEHICLE = 4;
// m, from the feet to the nearest point of a prop's box.
export const HANDS_RANGE = 2 * CHARACTER_SCALE;
// m, a held prop's centre in the holder's yaw frame, from the feet.
export const HOLD_OFFSET: Vec3 = deepFreeze(vec3(0, 1.1 * CHARACTER_SCALE, -0.75 * CHARACTER_SCALE));
// m/s along the aim, added to the holder's horizontal velocity.
export const THROW_SPEED = 7;
// m, the gap above the head when a throw is blocked and the prop is released overhead.
export const THROW_HEAD_CLEARANCE = 0.05 * CHARACTER_SCALE;
// m or quaternion component; a smaller change is not sent.
export const PROP_MOVED_EPSILON = 1e-4;

// Fuel, health and items.
// m/s per tick; a smaller jolt is not part of an impact.
export const VEHICLE_JOLT_FLOOR = 0.5;
// m/s; impacts up to this cost nothing.
export const VEHICLE_IMPACT_SPEED = 4;
// Health per m/s above the threshold.
export const VEHICLE_IMPACT_DAMAGE = 0.04;
// Health per second while upside down.
export const VEHICLE_UPSIDE_DOWN_DRAIN = 0.02;
// s
export const HOLD_DURATION = 3;
// m, feet to the nearest point of the vehicle's box.
export const USE_RANGE = 2 * CHARACTER_SCALE;
// Fuel added by a jerrycan.
export const ITEM_REFUEL = 0.5;
// Health added by a toolbox.
export const ITEM_REPAIR = 0.5;
// m above the feet where a dropped item appears.
export const DROP_HEIGHT = 0.3;

// Player health.
// Health of a new player and a late joiner.
export const PLAYER_MAX_HEALTH = 100;
// Health after a revive or a respawn.
export const PLAYER_REVIVE_HEALTH = 50;
// A restart restores at least this.
export const PLAYER_RESTART_FLOOR = 50;
// s before a downed player respawns.
export const DOWNED_TIMEOUT = 30;
// m/s landing speed that costs nothing; a jump lands at about 4.8, a fall from the RV's roof (2.9 m) at about 7.5, from the Lodgy's (1.5 m) at about 5.4.
export const FALL_DAMAGE_SPEED = 9;
// Health per m/s above it.
export const FALL_DAMAGE = 10;
// m/s relative speed that costs nothing.
export const VEHICLE_HIT_SPEED = 5;
// Health per m/s above it.
export const VEHICLE_HIT_DAMAGE = 8;
// m/s relative speed that costs nothing; a thrown crate leaves the hands at 7.
export const PROP_HIT_SPEED = 6;
// Health per m/s above it.
export const PROP_HIT_DAMAGE = 5;
// s; one body hurts one player at most once in this time.
export const HIT_COOLDOWN = 0.5;
// Health added to a hurt player.
export const HEALTH_KIT_HEAL = 50;
// m, feet to feet (3D), for a health kit on a teammate.
export const HEAL_RANGE = 2 * CHARACTER_SCALE;
// rad; a teammate is near the crosshair within this angle of the aim.
export const HEAL_AIM_ANGLE = 0.35;
export interface ItemKindConfig {
  halfExtents: Vec3;
  mass: number;
  friction: number;
}

export const ITEM_KINDS = deepFreeze({
  jerrycan: { halfExtents: vec3(0.12 * CHARACTER_SCALE, 0.25 * CHARACTER_SCALE, 0.2 * CHARACTER_SCALE), mass: 20, friction: 0.8 },
  toolbox: { halfExtents: vec3(0.25 * CHARACTER_SCALE, 0.12 * CHARACTER_SCALE, 0.12 * CHARACTER_SCALE), mass: 10, friction: 0.8 },
  healthKit: { halfExtents: vec3(0.18 * CHARACTER_SCALE, 0.08 * CHARACTER_SCALE, 0.14 * CHARACTER_SCALE), mass: 2, friction: 0.8 },
  tajine: { halfExtents: vec3(0.2 * CHARACTER_SCALE, 0.12 * CHARACTER_SCALE, 0.2 * CHARACTER_SCALE), mass: 3, friction: 0.8 },
  treedent: { halfExtents: vec3(0.09 * CHARACTER_SCALE, 0.03 * CHARACTER_SCALE, 0.14 * CHARACTER_SCALE), mass: 0.3, friction: 0.8 },
  fromageBlanc: { halfExtents: vec3(0.12 * CHARACTER_SCALE, 0.09 * CHARACTER_SCALE, 0.12 * CHARACTER_SCALE), mass: 1, friction: 0.8 },
  kokeZero: { halfExtents: vec3(0.07 * CHARACTER_SCALE, 0.14 * CHARACTER_SCALE, 0.07 * CHARACTER_SCALE), mass: 0.5, friction: 0.8 },
  ammo: { halfExtents: vec3(0.14 * CHARACTER_SCALE, 0.08 * CHARACTER_SCALE, 0.1 * CHARACTER_SCALE), mass: 2, friction: 0.8 },
  gun: { halfExtents: vec3(0.2 * CHARACTER_SCALE, 0.08 * CHARACTER_SCALE, 0.06 * CHARACTER_SCALE), mass: 1.5, friction: 0.8 },
} satisfies Record<string, ItemKindConfig>);
export type ItemKind = keyof typeof ITEM_KINDS;

// Segments.
export const ROAD_WIDTH = 10;
// m, longest ground piece.
export const ROAD_PIECE_LENGTH = 10;
// rad, the largest yaw change of one piece of a curve.
export const ROAD_MAX_PIECE_YAW = Math.PI / 18;
export const ROAD_THICKNESS = 1;
// m of solid ground beside each road edge, at the road's height.
export const SHOULDER_WIDTH = 25;
// m a shoulder box reaches under the road edge, so the two never leave a seam.
export const SHOULDER_OVERLAP = 0.05;
// m added at both ends of each piece where the yaw changes.
export const ROAD_JOINT_OVERLAP = 0.6;
// m, the largest step between two pieces of a fine curve (a curve with a slope given), anywhere on the road's width.
export const ROAD_JOINT_LIP = 0.04;
// m of route between two points that makes them different stretches of the road, which must keep off each other.
export const STRETCH_APART = 60;
// m a shoulder keeps beyond the midline rule: its edge stays this much nearer its own road than the other, clear of the bank between them.
export const BANK_GAP = 9;
// Degrees, the steepest bend: below MOUNTAIN_ANCHOR_SLOPE, so none needs the winch.
export const CURVE_MAX_SLOPE = 9;
// m between the walls.
export const ALLEY_WIDTH = 6;
export const ALLEY_WALL_HEIGHT = 3;
// m, alley walls and fences.
export const WALL_THICKNESS = 0.5;
// m of alley per clutter item at density 1.
export const ALLEY_CLUTTER_SPACING = 6;
// m of road before the sand.
export const SAND_APRON = 50;
// m outside the road edge.
export const PALM_OFFSET = 0.5;
// m of flat road before the bank's ramp.
export const BANK_APPROACH = 15;
// m of flat road at the top of the bank.
export const BANK_TOP = 10;
// Half extents of a ford rock.
export const FORD_ROCK: Vec3 = deepFreeze(vec3(0.3, 0.12, 0.3));
// m between rows of obstacles.
export const ROADWORKS_ROW_SPACING = 12;
// Barriers per row, centred at x = -3, 0, 3.
export const ROADWORKS_ROW = 3;
export const FENCE_HEIGHT = 1.2;
// m from the entry to the checkpoint spawn, along the route.
export const SEGMENT_SPAWN_INSET = 8;
// m, the shortest route a segment may have.
export const SEGMENT_MIN_LENGTH = 15;
// Half extents along y and z of a checkpoint trigger; x is half the segment width.
export const CHECKPOINT_TRIGGER: Vec3 = deepFreeze(vec3(0, 2, 2));
// m of flat road after the last segment.
export const FINISH_PAD = 20;
// m under the lowest ground top.
export const KILL_PLANE_BELOW = 20;
// Half extents of the ground pad beside the road.
export const STOP_PAD: Vec3 = deepFreeze(vec3(4, 0.5, 8));
// m a stop pad's top sits above the shoulder it overlaps, so the pad's surface wins the wheel ray.
export const STOP_PAD_LIFT = 0.01;
// Half extents of a stop's parking zone.
export const STOP_ZONE: Vec3 = deepFreeze(vec3(2.5, 2, 5));
// m above the ground.
export const COIN_HEIGHT = 1 * CHARACTER_SCALE;
// m between the barriers of a row.
export const ROADWORKS_BARRIER_SPACING = 3;
// m along the road to the first row of barriers.
export const ROADWORKS_FIRST_ROW = 16;
// m of road after the last row of barriers.
export const ROADWORKS_LAST_ROW_CLEARANCE = 8;
// m to either side of the centre line, where ford rocks lie (the wheel tracks).
export const FORD_ROCK_LATERAL = 1.0;
// m between a clutter item and the alley wall.
export const ALLEY_WALL_CLEARANCE = 0.1;
// m into the top of a bank where the first boulders stand.
export const BOULDER_FIRST_ALONG = 3;
// m between each further pair of boulders.
export const BOULDER_PAIR_SPACING = 2;
// m in from the road edge where boulders stand.
export const BOULDER_EDGE_INSET = 1;
// m of flat road before a pit's descent.
export const PIT_APPROACH = 15;
// m of flat road after a pit's climb.
export const PIT_EXIT = 10;
// m into the pit's exit flat where the first boulders stand (as a bank's).
export const PIT_ANCHOR_FIRST_ALONG = BOULDER_FIRST_ALONG;
// m between each further pair of a pit's boulders.
export const PIT_ANCHOR_PAIR_SPACING = BOULDER_PAIR_SPACING;
// degrees, the slope of a hill both vehicles climb (about 10 is the true limit).
export const HILL_SLOPE = 8;
// degrees, the slope of the big hill: the Lodgy climbs it in 20 to 23 s, the RV needs the winch.
export const BIG_HILL_SLOPE = 14;
// degrees, the climb out of the deep pit: the RV cannot climb it, the Lodgy can (no exit up to 33 traps both).
export const PIT_DEEP_EXIT = 28;
// m, half the thickness of the water decor.
export const WATER_HALF_THICKNESS = 0.05;
// m of gap between the road edge and a stop's parking zone.
export const STOP_ZONE_GAP = 0.5;
// m between the zone's outer side and the operate point.
export const STOP_OPERATE_GAP = 1;
// m along the road from the operate point to a fuel stop's shop counter.
export const STOP_COUNTER_OFFSET = 2;
// Half extents of the finish trigger; its centre is half its height above the road.
export const FINISH_TRIGGER: Vec3 = deepFreeze(vec3(ROAD_WIDTH / 2, 2, 2));

// Checkpoints.
// Fuel and vehicle health are restored at least to this on a restart.
export const RESTART_FLOOR = 0.5;

// Player reset of a stuck vehicle.
// s the reset button is held before it fires.
export const RESET_HOLD = 1.5;
// m/s; the vehicle must be slower than this.
export const RESET_MAX_SPEED = 1;
// The vehicle's up vector y below this counts as upside down or on its side.
export const RESET_TIPPED_UP_Y = 0.3;
// s of throttle over which the vehicle must have moved STUCK_DISTANCE to count as free.
export const STUCK_WINDOW = 8;
// m.
export const STUCK_DISTANCE = 1;

// Coins, stops and shops.
// m, the coin's touch sphere.
export const COIN_RADIUS = 0.5 * CHARACTER_SCALE;
// s added to the final time per checkpoint restart.
export const FINAL_RESTART_PENALTY = 60;
// s added per player respawn.
export const FINAL_RESPAWN_PENALTY = 30;
// s taken off per coin left in the wallet.
export const FINAL_COIN_BONUS = 5;
// m, feet to the operate point (3D).
export const STOP_OPERATE_RANGE = 2 * CHARACTER_SCALE;
// m, the height of the drawn pump or workbench post; the operate angle is measured to its middle.
export const STOP_POST_HEIGHT = 1.4;
// m, feet to the counter's box (3D).
export const SHOP_RANGE = 2 * CHARACTER_SCALE;
// Coins per item.
// The items a counter sells; the power-ups and ammo are found, not sold.
export const SHOP_ITEMS = Object.freeze(['jerrycan', 'toolbox', 'healthKit'] as const satisfies readonly ItemKind[]);
export type ShopItem = (typeof SHOP_ITEMS)[number];
export const SHOP_PRICES: Record<ShopItem, number> = deepFreeze({ jerrycan: 3, toolbox: 3, healthKit: 2 });
// Half extents of the counter box; it is centred 0.5 m above the counter point and unrotated.
export const SHOP_COUNTER_HALF: Vec3 = deepFreeze(vec3(0.6, 0.5, 0.3));
// m between consecutive snapshots of the local player beyond which the shop menu closes.
export const SHOP_MENU_TELEPORT = 2;
// s the shop menu shows a refusal.
export const SHOP_ERROR_SECONDS = 2;

// Lobby.
export const TIMES_OF_DAY = ['dawn', 'midday', 'sunset', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
export const WEATHERS = ['clear', 'rain', 'sandstorm'] as const;
export type Weather = (typeof WEATHERS)[number];
export const WEATHER_SETTINGS = Object.freeze([...WEATHERS, 'random'] as const);
export type WeatherSetting = (typeof WEATHER_SETTINGS)[number];
// s between random weather changes, and the s a client takes to blend to the new look.
export const WEATHER_CHANGE_MIN = 150;
export const WEATHER_CHANGE_MAX = 300;
export const WEATHER_BLEND = 10;
// Chance of each weather when one is drawn.
export const WEATHER_WEIGHTS: Readonly<Record<Weather, number>> = deepFreeze({ clear: 0.5, rain: 0.3, sandstorm: 0.2 });
export const WEATHER_SEED_SALT = 0x57ea;
// Treedent gum: walk and sprint speed factor and its duration in s.
export const TREEDENT_SPEED = 1.35;
export const TREEDENT_SECONDS = 15;
// Fromage blanc: damage it absorbs and how long it lasts in s.
export const SHIELD_HP = 30;
export const SHIELD_SECONDS = 30;
// Koke Zero: the factor on gun damage and its duration in s.
export const KOKE_MULTIPLIER = 2;
export const KOKE_SECONDS = 20;
// Health a tajine heals.
export const TAJINE_HEAL = 40;
// Handgun: damage per shot, s between shots, m of range, rounds at the start of a run, rounds in an ammo box and the most a player carries.
export const GUN_DAMAGE = 34;
export const GUN_COOLDOWN = 0.3;
export const GUN_RANGE = 60;
export const GUN_AMMO_START = 12;
export const AMMO_BOX_ROUNDS = 12;
export const AMMO_MAX = 48;
// Enemies on foot with knives. Health, run speed in m/s, knife damage, reach in m (between centres on the ground) and s between stabs.
export const ENEMY_HEALTH = 100;
export const ENEMY_RUN_SPEED = 5.5;
export const ENEMY_KNIFE_DAMAGE = 10;
export const ENEMY_KNIFE_RANGE = 1.3;
export const ENEMY_KNIFE_COOLDOWN = 1.0;
// s a slipped enemy lies, the chance per second of slipping while running (certain the first time on mud or dirt).
export const ENEMY_SLIP_SECONDS = 1.2;
export const ENEMY_SLIP_CHANCE = 0.15;
export const ENEMY_MAX_ALIVE = 8;
// m of route per event (half as many in the last ENEMY_CITY_SHARE of marrakech), jitter either side, and the m ahead of and behind the vehicle where an enemy appears and is removed.
export const ENEMY_SPACING = 250;
export const ENEMY_JITTER = 40;
export const ENEMY_CITY_SHARE = 0.3;
export const ENEMY_SPAWN_AHEAD = 110;
export const ENEMY_DESPAWN_BEHIND = 80;
// m beyond the road edge where an enemy appears.
export const ENEMY_EDGE_OFFSET = 1.5;
// m, an on-foot player this near is chased.
export const ENEMY_SIGHT = 40;
// m, the stab needs the player within this height of the enemy.
export const ENEMY_KNIFE_REACH_Y = 1.5;
// m/s of the vehicle above which it knocks an enemy down, the fraction of full health that costs, and the s a downed or dead enemy stays.
export const ENEMY_KNOCK_SPEED = 3;
export const ENEMY_VEHICLE_DAMAGE = 0.02;
export const ENEMY_REMOVE_AFTER = 2;
// m, half extents of an enemy's hit box (its centre is reported as its position).
export const ENEMY_HALF = vec3(PLAYER_RADIUS, PLAYER_HEIGHT / 2, PLAYER_RADIUS);
export const ENEMY_SEED_SALT = 0xe4e1;
// Enemy walk grid (enemyNav.ts): cell size, the sideways room an enemy needs from anything solid, the headroom from just over a step to its head, and the field refresh.
export const ENEMY_NAV_CELL = 0.5;
export const ENEMY_NAV_CLEARANCE = 0.35;
export const ENEMY_NAV_HEADROOM = 1.6;
export const ENEMY_NAV_FIELD_SECONDS = 0.5;
export const ENEMY_NAV_FIELD_MOVE = 1;
// rad/s
export const ENEMY_NAV_TURN_RATE = 12;
// A friend's field is also kept while they moved less than this share of the distance to the nearest enemy that needs it.
export const ENEMY_NAV_FIELD_MOVE_SHARE = 0.1;
// On a walk grid an event fires for a friend within RANGE m, not under MIN m, nor under SIGHT m in plain view; an enemy REMOVE m from every friend is taken away.
export const ENEMY_PACE_RANGE = 35;
export const ENEMY_PACE_MIN = 14;
export const ENEMY_PACE_SIGHT = 20;
export const ENEMY_PACE_REMOVE = 60;
// s of a run with at most CALM_ALIVE enemies, and between two new ones.
export const ENEMY_PACE_CALM_SECONDS = 20;
export const ENEMY_PACE_CALM_ALIVE = 3;
export const ENEMY_PACE_GAP_SECONDS = 1;
// Up to GROUP friends on foot get a gentler start: nobody before FIRST s, one at a time until CALM s.
export const ENEMY_PACE_SMALL_GROUP = 2;
export const ENEMY_PACE_SMALL_FIRST_SECONDS = 12;
export const ENEMY_PACE_SMALL_CALM_SECONDS = 30;
// s an enemy stands with no way to anyone before it is taken away, once nobody sees it; a friend moves this far before pacing asks for a new field.
export const ENEMY_PACE_IDLE_SECONDS = 6;
export const ENEMY_PACE_FIELD_MOVE = 3;
// Items eaten, drunk or loaded by the player himself on foot, with the self hold.
export const SELF_ITEMS = Object.freeze(['tajine', 'treedent', 'fromageBlanc', 'kokeZero', 'ammo'] as const satisfies readonly ItemKind[]);
export const DEFAULT_TIME_OF_DAY: TimeOfDay = 'midday';
export const DEFAULT_WEATHER: Weather = 'clear';
// Multiplies tyre grip on every surface in rain; a starting value.
export const RAIN_GRIP = 0.75;
// s a disconnected player's slot is kept.
export const HELD_SLOT_TIMEOUT = 30;
// s a room refuses to build another world after building one, so an admin cannot rebuild at message rate.
export const WORLD_REBUILD_COOLDOWN = 1;
// The five stages in play order.
export const STAGE_IDS: readonly string[] = deepFreeze(['desert', 'valley', 'mountain', 'city', 'airport-road']);
// Course ids in campaign order.
export const CAMPAIGN: readonly string[] = STAGE_IDS;
// m of route, the length every stage must stay within.
export const STAGE_MIN_LENGTH = 2000;
export const STAGE_MAX_LENGTH = 4200;
// m along the marrakech route where the desert stage is cut.
export const DESERT_TO = 3400;
// The Ourika road's climb is stretched by this factor.
export const MOUNTAIN_CLIMB_SCALE = 3;
// Degrees, the steepest mountain straight (BIG_HILL_SLOPE).
export const MOUNTAIN_MAX_SLOPE = 14;
// Degrees: a mountain straight at or above this gets two boulders.
export const MOUNTAIN_ANCHOR_SLOPE = 10;
// Degrees: mud, rocks and dirt lie only on mountain road sloping less than this, as the RV on dirt stops climbing at 8.
export const MOUNTAIN_SOFT_SLOPE = 6;
// Degrees, the largest change of slope between two neighbouring mountain segments.
export const MOUNTAIN_SLOPE_CHANGE = 14;
// Degrees: a mountain straight that would slope less than this stays flat, so the road keeps flat runs for stops.
export const MOUNTAIN_FLAT_BELOW = 1;

// m, how far the land under a bridge is sunk below the route.
export const BRIDGE_RAVINE_DEPTH = 8;
export const BRIDGE_RAIL_HEIGHT = 1.1;
export const BRIDGE_RAIL_THICKNESS = 0.3;
// m of bridge at each end over the bank, where the land is not sunk.
export const BRIDGE_ABUTMENT = 6;
// m, along the road, over which the land falls from the abutment to the ravine floor (8 m over 12 m is 33.7 degrees).
export const BRIDGE_BANK_RUN = 12;
// m under the deck where the client draws the water.
export const WATER_DEPTH_BELOW_ROAD = 6.5;

// m from the centre line to each barrier of a gates hazard; the corridor between inner edges is 2 * (this - barrier half width).
export const GATES_OFFSET = 2.7;
// m between the barriers of a gates hazard along the road.
export const GATES_SPACING = 14;
export const GATES_MIN_COUNT = 2;
export const GATES_MAX_COUNT = 6;
// m, each side of a roadblock, that its two edge fences reach along the road.
export const ROADBLOCK_FENCE_HALF = 10;
// m of road before the end of a segment that no hazard may reach into.
export const HAZARD_END_CLEARANCE = 8;
// m between the end of one hazard and the start of the next.
export const HAZARD_MIN_GAP = 20;
// m between a hazard and the nearest debris crate.
export const HAZARD_DEBRIS_GAP = 10;
// m of lateral centre of the three crates across the right half of the lane, each a crate width plus 0.02 apart.
export const CRATE_WALL_LATERALS: readonly number[] = Object.freeze([0, 1, 2].map((i) => 2.0 + i * (2 * PROP_KINDS.crate.halfExtents.x + 0.02)));
// m, the shortest and longest mud patch (a ground box over the road and both shoulders, `STOP_PAD_LIFT` above the road top).
export const MUD_MIN_LENGTH = 12;
export const MUD_MAX_LENGTH = 20;
// Half extents of one rock of a rocks hazard (the drawn boulder); each is a wall box.
export const ROCK_HALF: Vec3 = deepFreeze(vec3(0.8, 0.6, 0.7));
// m from the centre line to the inner and outer rock, on the hazard's side.
export const ROCK_LATERALS: readonly number[] = Object.freeze([2.5, 4.2]);
// m along the road between the two rocks.
export const ROCK_SPACING = 3;
// m, the least a mud patch or rocks group sits from a stop pad.
export const STOP_HAZARD_CLEAR = 30;
// m, the least a rocks group sits from a mud patch.
export const ROCK_CLEAR = 40;
// m, lateral offset of the outer barriers of a roadblock row (barriers at -3, 0, 3).
export const ROADBLOCK_LATERAL = 3;

// m of eligible route per ambient event, on average.
export const AMBIENT_SPACING = 80;
// m, jitter either side of an event's slot centre; keeps events at least AMBIENT_MIN_GAP apart.
export const AMBIENT_JITTER = 10;
// m, least distance between two events along the route; planAmbient keeps AMBIENT_SPACING - 2 * AMBIENT_JITTER >= this.
export const AMBIENT_MIN_GAP = 60;
// m of route at the start and the end with no events.
export const AMBIENT_ENDS = 150;
// m of margin either side of a stop, hazard or terrain group with no events.
export const AMBIENT_MARGIN = 60;
// Share of events that are goats; the rest are scooters.
// degrees, on a course with sloped bends: no animals or item drops on road this steep.
export const AMBIENT_STEEP_SLOPE = 7;
export const AMBIENT_GOAT_SHARE = 0.7;
// m, how far ahead of the vehicle an animal appears.
export const AMBIENT_SPAWN_AHEAD = 120;
// m ahead of the vehicle left animal-free by a rearm (restart, respawn, skip); events beyond it fire again.
export const AMBIENT_REARM_CLEAR = 60;
// m, how far ahead of the vehicle an animal starts to cross.
export const AMBIENT_TRIGGER = 45;
// m, how far a spent animal may fall behind the vehicle before it is removed.
export const AMBIENT_DESPAWN_BEHIND = 80;
// m beyond the road edge where an animal waits.
export const AMBIENT_EDGE_OFFSET = 1.5;
// Most animals of each kind alive at once.
export const AMBIENT_MAX_GOATS = 18;
export const AMBIENT_MAX_SCOOTERS = 3;
// m/s crossing speeds.
export const AMBIENT_GOAT_SPEED = 2.5;
export const AMBIENT_SCOOTER_SPEED = 4.5;
// m beyond the far road edge where a goat stops.
export const AMBIENT_GOAT_STOP_BEYOND = 2;
// m beyond the road edge where a scooter is removed.
export const AMBIENT_SCOOTER_LEAVE = 15;
// Goats in a herd (inclusive), and the m between neighbours along the road.
export const AMBIENT_HERD_MIN = 3;
export const AMBIENT_HERD_MAX = 6;
export const AMBIENT_HERD_SPACING = 1.2;
// m/s of the admin's flight, horizontally and up or down.
export const ADMIN_FLY_SPEED = 12;
export const ADMIN_FLY_VERTICAL = 6;
// m of eligible route per item drop, on average.
export const ITEM_DROP_SPACING = 600;
// m, jitter either side of a drop's slot centre.
export const ITEM_DROP_JITTER = 80;
// m either side of a course pickup with no drops.
export const ITEM_DROP_PICKUP_CLEAR = 40;
// m, how far ahead of the vehicle a drop appears.
export const ITEM_DROP_AHEAD = 150;
// m, how far behind the vehicle an unclaimed drop is removed.
export const ITEM_DROP_BEHIND = 100;
// m beyond the road edge where a drop lies.
export const ITEM_DROP_EDGE_OFFSET = 1.5;
// m above the ground where a drop is released.
export const ITEM_DROP_LIFT = 0.05;
// m above the higher of the vehicle and the last checkpoint where the ground ray for a drop starts, and its length.
export const ITEM_DROP_PROBE_UP = 120;
export const ITEM_DROP_PROBE_LENGTH = 400;
// Probability of each kind; sums to 1.
export const ITEM_DROP_MIX = deepFreeze({ jerrycan: 0.18, toolbox: 0.22, healthKit: 0.15, tajine: 0.12, treedent: 0.08, fromageBlanc: 0.08, kokeZero: 0.07, ammo: 0.1, gun: 0 } satisfies Record<ItemKind, number>);
// Fraction of full health lost to one animal hit; health never falls below ANIMAL_HEALTH_FLOOR.
export const ANIMAL_HIT_DAMAGE = 0.03;
export const ANIMAL_HEALTH_FLOOR = 0.02;
// m/s relative speed above which contact counts as a hit.
export const ANIMAL_HIT_SPEED = 2.0;
// s a hit animal stays before it is removed.
export const ANIMAL_HIT_LINGER = 1.5;
// m, half extents of an animal's hit box (goat: x across, z along its body); a scooter is a scooter prop.
export const ANIMAL_HALF_GOAT = vec3(0.25 * CHARACTER_SCALE, 0.4 * CHARACTER_SCALE, 0.6 * CHARACTER_SCALE);
export const ANIMAL_HALF_SCOOTER = PROP_KINDS.scooter.halfExtents;
// m the chassis box is inflated by in the hit check.
export const ANIMAL_HIT_MARGIN = 0.1;
// m above the ground the director's animals are probed from, and the probe length.
export const ANIMAL_PROBE_UP = 20;
export const ANIMAL_PROBE_LENGTH = 60;
// m, peak height of the hop a hit animal makes while it lingers.
export const ANIMAL_KNOCK_HOP = 0.4;

// Corridor: the solid, uneven land beside the road. `d` is the horizontal distance to the route.
// m, the solid terrain starts 1 m under the shoulder edge.
export const CORRIDOR_INNER = 29;
// m, the relief ramps in from the shoulder edge zone to here.
export const CORRIDOR_BLEND_START = 34;
export const CORRIDOR_BLEND_END = 40;
// m, the largest relief height, reached at CORRIDOR_RELIEF_FULL.
export const CORRIDOR_RELIEF = 5;
export const CORRIDOR_RELIEF_FULL = 60;
export const CORRIDOR_RIDGE_START = 100;
export const CORRIDOR_RIDGE_END = 116;
export const CORRIDOR_RIDGE_HEIGHT = 16;
// m, the solid terrain ends here for gameplay; the tiles go on to CORRIDOR_LAND_END at the ridge-top height.
export const CORRIDOR_OUTER = 124;
// m, beyond this a player or the vehicle is out of bounds.
export const OUT_OF_BOUNDS = 126;
export const CORRIDOR_LAND_END = OUT_OF_BOUNDS + 4;
export const CORRIDOR_CELL = 4;
export const CORRIDOR_TILE_CELLS = 32;
// m, half the window of the smoothed route height used as the terrain base.
export const CORRIDOR_SMOOTH = 60;
// m under the route height beside the road, so the shoulder always wins the wheel ray.
export const CORRIDOR_UNDER = 0.05;
// Relief lattice spacings (m) and weights; the weights sum to 1.
export const CORRIDOR_NOISE = deepFreeze([
  { spacing: 70, weight: 0.7 },
  { spacing: 22, weight: 0.3 },
] as const);
// Scales the noise; with the 70 m and 22 m lattices the full relief keeps the steepest sampled slope under 20 degrees.
export const CORRIDOR_NOISE_SCALE = 1;
// m, vertices out to here take the under-the-road height, so a point on the shoulder edge never interpolates up to a raised vertex (a cell corner is at most a cell diagonal away).
export const CORRIDOR_UNDER_UNTIL = 30 + CORRIDOR_CELL * Math.SQRT2 + 0.1;
// Berm around an obstacle (a visual embankment; the wall below is what stops walkers): it rises between these distances, stands CORRIDOR_BERM_HEIGHT above the road top, and falls back by CORRIDOR_BLEND_END.
export const CORRIDOR_BERM_START = CORRIDOR_UNDER_UNTIL;
export const CORRIDOR_BERM_CREST_START = CORRIDOR_BERM_START + 1.5;
export const CORRIDOR_BERM_CREST_END = 38.5;
export const CORRIDOR_BERM_HEIGHT = 3;
// m along the route each side of an obstacle's span at full height, then the same again fading out.
export const CORRIDOR_BERM_MARGIN = 20;
export const CORRIDOR_BERM_FADE = 20;
// m to the side of the route a player lands at when brought back from out of bounds, from the road edge.
export const CORRIDOR_OOB_LANDING_OFFSET = ROAD_WIDTH / 2 + 8;
// m, a landing this close to a stop's zone goes to the vehicle instead.
export const CORRIDOR_OOB_STOP_CLEAR = 10;
// m above the route height the landing probe starts.
export const CORRIDOR_OOB_PROBE_UP = 3;
// Wall beside the road along each obstacle span (plus the berm margin), both sides: lateral centre, thickness and height above the road, and the piece length along the route.
export const OBSTACLE_WALL_LATERAL = 31.5;
export const OBSTACLE_WALL_THICKNESS = 1;
export const OBSTACLE_WALL_HEIGHT = 8;
export const OBSTACLE_WALL_PIECE = 4;

// m, a bump's height above the road and its length along it; bumps span the road's width.
export const BUMP_HEIGHT = 0.12;
export const BUMP_LENGTH = 1.6;
// m of route between Souleyman's save points (the first checkpoint after each multiple of this).
export const SOULEYMAN_SPACING = 2000;
// The share of marrakech's road length that is dirt, and the shortest and longest dirt run in m.
export const DIRT_SHARE = 0.35;
export const DIRT_RUN_MIN = 150;
export const DIRT_RUN_MAX = 600;

// m, the widest cell of a ground patch heightfield.
export const GROUND_PATCH_MAX_CELL = 2;
// Degrees: the steepest slope a ground patch may have; steeper ground is built from boxes.
export const GROUND_PATCH_MAX_SLOPE_DEG = 25;

// s of countdown everyone sees before a paused world moves again.
export const RESUME_SECONDS = 3;
