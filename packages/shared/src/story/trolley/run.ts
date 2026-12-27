import { mulberry32 } from '../../ambient';
import type { CharacterId } from '../../characters';
import { callsBetween, flightSeconds } from './clock';
import {
  BACK_DISTANCE, BACK_FALL, BACK_SECONDS, BELT_SPEED, BOTTLE_HAND_REACH, BOTTLE_TAKE, CASE_REST_GAP, CASE_ROLL_FROM, CASE_ROLL_GAP, CASE_ROLL_SPEED, CONTROL_REACH, HANDLE_REACH, HIT_HARD, LET_GO_HARD, LONE_SLOPE_FACTOR,
  LUIZ_REACH, NAUSEA_BUMP, NAUSEA_SMOOTH, NAUSEA_START, NAUSEA_TIP, NAUSEA_WATER, RUN_ON_TIME_HAPPINESS, PLANE_DOOR, PLANE_DOOR_RADIUS, PUSHER_BACK, PUSHER_STEP, PUSH_SPEEDS, REACHED_WITHIN, SMOOTH_MIN_SPEED,
  SMOOTH_SECONDS, STAFF_OPEN_ALONE_SECONDS, STAFF_OPEN_SECONDS, STAFF_PUSH_AFTER, STAFF_SPEED, STAND_GAP, TIPPED_SECONDS, TOILET_REACH, TOILET_SECONDS, TROLLEY_ACCEL, TROLLEY_BRAKE, TROLLEY_END, TROLLEY_HALF_LENGTH, TROLLEY_START,
  WALKWAY_SPEED,
} from './constants';
import { LANE_BOTTLES, LANE_BUMPS, LANE_OBSTACLES, LANE_TOILETS, areaAt, floorAt, onBelt, onWalkway, slopeAt, type LaneObstacle } from './lane';
import { addNausea, botLean, newBalance, stepBalance, type Balance } from './luiz';

// The trolley run without its physics: the caller says where the friends are, this says what happens.

export interface RunFriend {
  id: CharacterId;
  // His feet.
  x: number;
  y: number;
  // -1 to 1, toward the plane when positive.
  move: number;
  use: boolean;
  usePressed: boolean;
  // A jump: his hands leave the handle.
  letGo: boolean;
}

export interface RunStep {
  // Everyone in the game, Luiz's player included.
  present: readonly CharacterId[];
  // Those on foot, never Luiz.
  friends: readonly RunFriend[];
  // Null when nobody plays him.
  luiz: { lean: number; usePressed: boolean } | null;
}

export type RunEffect =
  | { kind: 'call'; left: number }
  | { kind: 'bump' | 'hardStop' | 'tip' | 'upright' | 'inside' | 'paper' | 'staffPush' }
  | { kind: 'bottle' | 'drink'; by: CharacterId }
  | { kind: 'urgent'; toilet: string }
  | { kind: 'opened'; obstacle: string; by: CharacterId | 'staff' }
  | { kind: 'return'; id: CharacterId; x: number; y: number }
  // `happiness` is for each present friend.
  | { kind: 'done'; onTime: boolean; happiness: number };

export interface ObstacleState {
  open: boolean;
  // s it has been held, and s since the trolley first reached it.
  held: number;
  reached: boolean;
  waited: number;
}

export interface Run {
  time: number;
  limit: number;
  trolley: { x: number; speed: number };
  // In the order they took the handle.
  pushers: CharacterId[];
  obstacles: Record<string, ObstacleState>;
  // Where each suitcase is on its way down, and the s until it sets off; null before anybody has entered the bridge.
  cases: Record<string, { x: number; rolling: boolean; delay: number }>;
  bridgeEntered: boolean;
  // Ids of those still in their place.
  bottles: string[];
  carrying: Partial<Record<CharacterId, string>>;
  balance: Balance;
  // s left lying on its side, that side (-1 or 1), and s left in the toilet.
  tipped: number;
  side: number;
  inside: number;
  nausea: number;
  smooth: number;
  urgent: boolean;
  toilet: string | null;
  lost: Partial<Record<CharacterId, number>>;
  // The staff push: from the start for Luiz alone, or three minutes after departure.
  staff: 'none' | 'alone' | 'late';
  done: boolean;
  rand: () => number;
}

export interface RunOptions {
  seed: number;
  // How many friends are present, Luiz's player included.
  present: number;
}

const CASES = LANE_OBSTACLES.filter((o) => o.kind === 'case');

export function newRun({ seed, present }: RunOptions): Run {
  return {
    time: 0,
    limit: flightSeconds(present),
    trolley: { x: TROLLEY_START, speed: 0 },
    pushers: [],
    obstacles: Object.fromEntries(LANE_OBSTACLES.map((o) => [o.id, { open: false, held: 0, reached: false, waited: 0 }])),
    cases: Object.fromEntries(CASES.map((o, i) => [o.id, { x: CASE_ROLL_FROM, rolling: true, delay: i * CASE_ROLL_GAP }])),
    bridgeEntered: false,
    bottles: LANE_BOTTLES.map((b) => b.id),
    carrying: {},
    balance: newBalance(),
    tipped: 0,
    side: 1,
    inside: 0,
    nausea: NAUSEA_START,
    smooth: 0,
    urgent: false,
    toilet: null,
    lost: {},
    staff: 'none',
    done: false,
    rand: mulberry32(seed),
  };
}

const halfOf = (o: LaneObstacle) => (o.x1 - o.x0) / 2;
// Where an obstacle's near side is now; a suitcase moves.
const nearSide = (run: Run, o: LaneObstacle) => (o.kind === 'case' ? run.cases[o.id]!.x - halfOf(o) : o.x0);
const controlOf = (run: Run, o: LaneObstacle) => (o.kind === 'case' ? run.cases[o.id]!.x : o.control);

// The first closed obstacle ahead of the trolley.
export function nextObstacle(run: Run): LaneObstacle | null {
  let found: LaneObstacle | null = null;
  for (const o of LANE_OBSTACLES) {
    if (run.obstacles[o.id]!.open || nearSide(run, o) < run.trolley.x) continue;
    if (!found || nearSide(run, o) < nearSide(run, found)) found = o;
  }
  return found;
}

// The furthest the trolley's front may be.
export function frontStop(run: Run): number {
  const next = nextObstacle(run);
  const end = TROLLEY_END + TROLLEY_HALF_LENGTH;
  return next ? Math.min(end, nearSide(run, next) - STAND_GAP) : end;
}

// The feet of the friend who holds the handle in this place, 0 for the first.
export const pusherX = (run: Run, place: number): number => run.trolley.x - PUSHER_BACK - place * PUSHER_STEP;

function open(run: Run, o: LaneObstacle, by: CharacterId | 'staff', out: RunEffect[]): void {
  const state = run.obstacles[o.id]!;
  if (state.open) return;
  state.open = true;
  out.push({ kind: 'opened', obstacle: o.id, by });
}

const drink = (run: Run, by: CharacterId, out: RunEffect[]) => {
  run.nausea = addNausea(run.nausea, NAUSEA_WATER);
  out.push({ kind: 'drink', by });
};

function dropOut(run: Run, id: CharacterId): void {
  const bottle = run.carrying[id];
  if (bottle) run.bottles.push(bottle);
  delete run.carrying[id];
  delete run.lost[id];
}

// What a friend's one press of `use` does: the first of these that applies.
function press(run: Run, f: RunFriend, out: RunEffect[]): void {
  if (run.pushers.includes(f.id)) return letGo(run, f.id, out);
  const beside = LANE_OBSTACLES.find((o) => !run.obstacles[o.id]!.open && atControl(run, o, f));
  if (beside) {
    if (beside.hold === 0) open(run, beside, f.id, out);
    return;
  }
  const byTrolley = nearDeck(run, f);
  if (run.carrying[f.id] && !run.urgent && run.inside === 0 && byTrolley && Math.abs(f.x - run.trolley.x) <= TROLLEY_HALF_LENGTH + BOTTLE_HAND_REACH) {
    delete run.carrying[f.id];
    drink(run, f.id, out);
    return;
  }
  if (takesHandle(run, f)) run.pushers.push(f.id);
}

const nearDeck = (run: Run, f: { y: number }) => Math.abs(f.y - floorAt(run.trolley.x)) < 1.3;

// Whether a friend's press by the handle, with nothing else for it to do there, takes hold.
export const takesHandle = (run: Run, f: { x: number; y: number }): boolean => run.staff === 'none' && nearDeck(run, f) && Math.abs(f.x - pusherX(run, 0)) <= HANDLE_REACH;

// Whether a press does something else first: a door's control, or handing Luiz a bottle.
export const pressElsewhere = (run: Run, f: { id: CharacterId; x: number; y: number }): boolean =>
  LANE_OBSTACLES.some((o) => !run.obstacles[o.id]!.open && atControl(run, o, f)) ||
  (run.carrying[f.id] !== undefined && !run.urgent && run.inside === 0 && nearDeck(run, f) && Math.abs(f.x - run.trolley.x) <= TROLLEY_HALF_LENGTH + BOTTLE_HAND_REACH);

const atControl = (run: Run, o: LaneObstacle, f: { x: number; y: number }): boolean => {
  const x = controlOf(run, o);
  return Math.abs(f.x - x) <= CONTROL_REACH && Math.abs(f.y - floorAt(x)) <= 1.2;
};

function hard(run: Run, out: RunEffect[]): void {
  run.nausea = addNausea(run.nausea, NAUSEA_BUMP);
  run.smooth = 0;
  out.push({ kind: 'hardStop' });
}

function letGo(run: Run, id: CharacterId, out: RunEffect[]): void {
  run.pushers = run.pushers.filter((p) => p !== id);
  if (run.pushers.length === 0 && Math.abs(run.trolley.speed) > LET_GO_HARD) hard(run, out);
}

// The speed the hands on the trolley ask for.
function wanted(run: Run, step: RunStep): number {
  if (run.tipped > 0 || run.inside > 0) return 0;
  const { x } = run.trolley;
  if (run.staff === 'late') return STAFF_SPEED;
  if (run.staff === 'alone') {
    const door = run.urgent && run.toilet ? LANE_TOILETS.find((t) => t.id === run.toilet)!.x : null;
    return PUSH_SPEEDS[1]! * (door !== null && door < x ? -1 : 1);
  }
  const moves = step.friends.filter((f) => run.pushers.includes(f.id)).map((f) => (Math.abs(f.move) < 0.1 ? 0 : f.move));
  const way = Math.sign(moves.reduce((sum, m) => sum + Math.sign(m), 0));
  if (way === 0) return 0;
  const same = moves.filter((m) => Math.sign(m) === way);
  const hands = Math.abs(moves.reduce((sum, m) => sum + Math.sign(m), 0));
  // A joystick held halfway pushes at half speed.
  const effort = Math.max(...same.map(Math.abs));
  let speed = PUSH_SPEEDS[Math.min(hands, PUSH_SPEEDS.length - 1)]! * effort;
  if (hands === 1 && slopeAt(x) !== 0) speed *= LONE_SLOPE_FACTOR;
  if (way > 0) speed += onBelt(x) ? BELT_SPEED : onWalkway(x) ? WALKWAY_SPEED : 0;
  return way * speed;
}

const toward = (from: number, to: number, by: number) => (Math.abs(to - from) <= by ? to : from + Math.sign(to - from) * by);

// The trolley and a rolling suitcase meet: it stops there, and Luiz feels it.
function hitCase(run: Run, id: string, out: RunEffect[]): number {
  const speed = Math.abs(run.trolley.speed) + CASE_ROLL_SPEED;
  run.cases[id]!.rolling = false;
  run.nausea = addNausea(run.nausea, NAUSEA_BUMP);
  run.trolley.speed = 0;
  out.push({ kind: 'bump' });
  return speed;
}

// The speed of the hit when one runs into the trolley, else 0.
function rollCases(run: Run, dt: number, friends: readonly RunFriend[], out: RunEffect[]): number {
  const bridge = areaAt(CASE_ROLL_FROM).x0;
  if (friends.some((f) => f.x >= bridge) || run.trolley.x + TROLLEY_HALF_LENGTH >= bridge) run.bridgeEntered = true;
  let hit = 0;
  if (!run.bridgeEntered) return hit;
  // Where the closed one ahead leaves room behind it.
  let behind = -Infinity;
  for (const o of CASES) {
    if (run.obstacles[o.id]!.open) continue;
    const c = run.cases[o.id]!;
    if (c.rolling && c.delay > 0) c.delay -= dt;
    else if (c.rolling) roll(o, c);
    behind = c.x + 2 * halfOf(o) + CASE_REST_GAP;
  }
  return hit;

  function roll(o: LaneObstacle, c: Run['cases'][string]): void {
    const front = run.trolley.x + TROLLEY_HALF_LENGTH + STAND_GAP + halfOf(o);
    const next = c.x - CASE_ROLL_SPEED * dt;
    const rest = Math.max((o.x0 + o.x1) / 2, behind);
    if (c.x > run.trolley.x && next <= front && front > rest) {
      c.x = front;
      hit = hitCase(run, o.id, out);
    } else {
      c.x = Math.min(c.x, Math.max(rest, next));
      c.rolling = c.x > rest;
    }
  }
}

// The door nearest to the trolley that nothing closed cuts off.
function nearestToilet(run: Run): string {
  const limit = frontStop(run) - TROLLEY_HALF_LENGTH + TOILET_REACH;
  const open = LANE_TOILETS.filter((t) => t.x <= limit);
  return (open.length > 0 ? open : LANE_TOILETS.slice(0, 1)).reduce((best, t) => (Math.abs(t.x - run.trolley.x) < Math.abs(best.x - run.trolley.x) ? t : best)).id;
}

// The hands' part of a tick: the speed, and where the trolley gets to, no further than what is closed ahead.
export function pushTrolley(run: Run, dt: number, step: RunStep): { from: number; furthest: number } {
  const t = run.trolley;
  const target = wanted(run, step);
  if (run.tipped > 0 || run.inside > 0) t.speed = 0;
  else t.speed = toward(t.speed, target, (run.pushers.length === 0 && run.staff === 'none' ? TROLLEY_BRAKE : TROLLEY_ACCEL) * dt);
  const from = t.x;
  const furthest = frontStop(run) - TROLLEY_HALF_LENGTH;
  t.x = Math.max(TROLLEY_HALF_LENGTH + 0.5, Math.min(Math.max(from, furthest), from + t.speed * dt));
  return { from, furthest };
}

export function stepRun(run: Run, dt: number, step: RunStep): RunEffect[] {
  const out: RunEffect[] = [];
  if (run.done) return out;
  const before = run.time;
  run.time += dt;
  run.limit = Math.max(run.limit, flightSeconds(step.present.length));
  for (const left of callsBetween(before, run.time, run.limit)) out.push({ kind: 'call', left });

  // Who is there.
  const here = new Set(step.friends.map((f) => f.id));
  for (const id of run.pushers.filter((p) => !here.has(p))) letGo(run, id, out);
  for (const id of new Set([...Object.keys(run.carrying), ...Object.keys(run.lost)] as CharacterId[])) if (!here.has(id)) dropOut(run, id);
  if (run.staff !== 'late') {
    run.staff = step.friends.length === 0 && step.luiz ? 'alone' : 'none';
    if (run.time >= run.limit + STAFF_PUSH_AFTER) {
      run.staff = 'late';
      run.pushers = [];
      run.tipped = 0;
      run.inside = 0;
      run.urgent = false;
      run.toilet = null;
      out.push({ kind: 'staffPush' });
      for (const o of LANE_OBSTACLES) open(run, o, 'staff', out);
    }
  }

  // Hands: letting go, presses, holds, bottles.
  for (const f of step.friends) {
    if (f.letGo && run.pushers.includes(f.id)) letGo(run, f.id, out);
    if (f.usePressed) press(run, f, out);
    if (!run.carrying[f.id] && !run.pushers.includes(f.id)) {
      const bottle = LANE_BOTTLES.find((b) => run.bottles.includes(b.id) && Math.abs(b.x - f.x) <= BOTTLE_TAKE && Math.abs(b.y - f.y) <= BOTTLE_TAKE);
      if (bottle) {
        run.bottles = run.bottles.filter((b) => b !== bottle.id);
        run.carrying[f.id] = bottle.id;
        out.push({ kind: 'bottle', by: f.id });
      }
    }
  }
  for (const o of LANE_OBSTACLES) {
    const state = run.obstacles[o.id]!;
    if (state.open || o.hold === 0) continue;
    const by = step.friends.find((f) => f.use && !run.pushers.includes(f.id) && atControl(run, o, f));
    state.held = by ? state.held + dt : 0;
    if (by && state.held >= o.hold - 1e-9) open(run, o, by.id, out);
  }

  // The speed at which the trolley ran into something this tick.
  let jolt = rollCases(run, dt, step.friends, out);

  // The obstacle the trolley waits at.
  const next = nextObstacle(run);
  if (next && run.trolley.x + TROLLEY_HALF_LENGTH >= frontStop(run) - REACHED_WITHIN) {
    run.obstacles[next.id]!.reached = true;
    if (run.staff === 'alone' && next.hold === 0 && step.luiz?.usePressed) open(run, next, 'luiz', out);
  }
  for (const o of LANE_OBSTACLES) {
    const state = run.obstacles[o.id]!;
    if (state.open || !state.reached) continue;
    state.waited += dt;
    if (state.waited >= (run.staff === 'alone' && o.hold > 0 ? STAFF_OPEN_ALONE_SECONDS : STAFF_OPEN_SECONDS) - 1e-9) open(run, o, 'staff', out);
  }

  // The trolley.
  const t = run.trolley;
  const { from, furthest } = pushTrolley(run, dt, step);
  if (t.speed > 0 && t.x >= furthest) {
    t.x = Math.min(t.x, Math.max(from, furthest));
    const ahead = nextObstacle(run);
    if (ahead?.kind === 'case' && run.cases[ahead.id]!.rolling) jolt = hitCase(run, ahead.id, out);
    else if (t.speed > HIT_HARD && furthest < TROLLEY_END && run.staff === 'none') {
      hard(run, out);
      jolt = t.speed;
    }
    t.speed = 0;
  }

  // What the way does to Luiz.
  const bumped = LANE_BUMPS.some((x) => (x > from && x <= t.x) || (x < from && x >= t.x));
  if (bumped) {
    run.nausea = addNausea(run.nausea, NAUSEA_BUMP);
    out.push({ kind: 'bump' });
  }
  if (run.inside > 0) {
    run.inside = Math.max(0, run.inside - dt);
    if (run.inside === 0) {
      run.nausea = NAUSEA_START;
      out.push({ kind: 'paper' });
    }
  } else if (run.tipped > 0) {
    run.tipped = Math.max(0, run.tipped - dt);
    if (run.tipped === 0) out.push({ kind: 'upright' });
  } else {
    if (step.luiz?.usePressed && !run.urgent) {
      const bottle = LANE_BOTTLES.find((b) => run.bottles.includes(b.id) && Math.abs(b.x - t.x) <= LUIZ_REACH && b.y - floorAt(t.x) <= 1.3);
      if (bottle) {
        run.bottles = run.bottles.filter((b) => b !== bottle.id);
        drink(run, 'luiz', out);
      }
    }
    const lean = run.staff === 'late' || !step.luiz ? botLean(run.balance) : step.luiz.lean;
    const side = Math.sign(run.balance.tilt) || 1;
    if (stepBalance(run.balance, dt, { lean, speed: jolt || t.speed, slope: slopeAt(t.x), belt: onBelt(t.x), bump: bumped || jolt > 0, rand: run.rand })) {
      run.side = side;
      run.tipped = TIPPED_SECONDS;
      run.nausea = addNausea(run.nausea, NAUSEA_TIP);
      run.smooth = 0;
      t.speed = 0;
      out.push({ kind: 'tip' });
    }
    if (bumped || jolt > 0) run.smooth = 0;
    else if (Math.abs(t.speed) >= SMOOTH_MIN_SPEED) run.smooth += dt;
    if (run.smooth >= SMOOTH_SECONDS) {
      run.smooth -= SMOOTH_SECONDS;
      if (!run.urgent) run.nausea = addNausea(run.nausea, NAUSEA_SMOOTH);
    }
  }

  // The toilet.
  if (run.nausea >= 100 && run.staff !== 'late' && run.inside === 0) run.urgent = true;
  if (run.urgent) {
    const door = nearestToilet(run);
    if (door !== run.toilet) {
      run.toilet = door;
      out.push({ kind: 'urgent', toilet: door });
    }
    if (run.tipped === 0 && Math.abs(LANE_TOILETS.find((d) => d.id === door)!.x - t.x) <= TOILET_REACH) {
      run.urgent = false;
      run.inside = TOILET_SECONDS;
      run.smooth = 0;
      run.balance = newBalance();
      t.speed = 0;
      out.push({ kind: 'inside' });
    }
  } else if (run.inside === 0) run.toilet = null;

  // Friends who fell, or are far away.
  for (const f of step.friends) {
    const away = !run.pushers.includes(f.id) && (f.y < floorAt(f.x) - BACK_FALL || Math.abs(f.x - t.x) > BACK_DISTANCE);
    const lost = away ? (run.lost[f.id] ?? 0) + dt : 0;
    if (lost >= BACK_SECONDS) {
      const x = Math.max(1, pusherX(run, 1));
      out.push({ kind: 'return', id: f.id, x, y: floorAt(x) });
    }
    run.lost[f.id] = lost >= BACK_SECONDS ? 0 : lost;
  }

  const there = (f: RunFriend) => run.pushers.includes(f.id) || Math.abs(f.x - PLANE_DOOR) <= PLANE_DOOR_RADIUS;
  if (t.x >= TROLLEY_END - 1e-6 && run.tipped === 0 && run.inside === 0 && (run.staff === 'late' || step.friends.every(there))) {
    run.done = true;
    const onTime = run.time <= run.limit;
    out.push({ kind: 'done', onTime, happiness: onTime ? RUN_ON_TIME_HAPPINESS : 0 });
  }
  return out;
}

// What the players see, small enough to send.
export interface RunView {
  // s left before the plane should go; below 0 when late.
  left: number;
  x: number;
  speed: number;
  // The side it lies on when tipped.
  tilt: number;
  tipped: boolean;
  nausea: number;
  pushers: CharacterId[];
  open: string[];
  // 0 to 1, of those being held.
  held: Record<string, number>;
  cases: Record<string, number>;
  bottles: string[];
  carrying: Partial<Record<CharacterId, string>>;
  toilet: string | null;
  inside: boolean;
  staff: Run['staff'];
  done: boolean;
}

export function runView(run: Run): RunView {
  return {
    left: run.limit - run.time,
    x: run.trolley.x,
    speed: run.trolley.speed,
    tilt: run.tipped > 0 ? run.side : run.balance.tilt,
    tipped: run.tipped > 0,
    nausea: run.nausea,
    pushers: [...run.pushers],
    open: LANE_OBSTACLES.filter((o) => run.obstacles[o.id]!.open).map((o) => o.id),
    held: Object.fromEntries(LANE_OBSTACLES.filter((o) => run.obstacles[o.id]!.held > 0 && !run.obstacles[o.id]!.open).map((o) => [o.id, run.obstacles[o.id]!.held / o.hold])),
    cases: Object.fromEntries(CASES.map((o) => [o.id, run.cases[o.id]!.x])),
    bottles: [...run.bottles],
    carrying: { ...run.carrying },
    toilet: run.toilet,
    inside: run.inside > 0,
    staff: run.staff,
    done: run.done,
  };
}
