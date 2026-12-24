import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { MOUNTAIN_ANCHOR_SLOPE, TICK_RATE } from '../constants';
import { exitPoints } from '../seats';
import { routeFrame } from '../corridor';
import { rotate, vec3, type Pose } from '../math';
import { NEUTRAL_INPUT } from '../protocol';
import type { SegmentDef } from '../segments';
import { createWorld, type World } from '../world';
import { buildCourse } from './build';
import { alongOfPoint, driveWorld } from './driveRig';
import { getCourseDef, segmentRanges } from './index';
import { boardVehicle } from './soloRig';

declare const console: { info(...args: unknown[]): void };
beforeAll(async () => {
  await RAPIER.init();
});

type RoadDef = Extract<SegmentDef, { type: 'road' }>;
const def = getCourseDef('mountain')!;
// Gates, crate walls and roadblocks need a driver on foot to open them; the road under them is what is tried here.
const open = (s: SegmentDef): SegmentDef => ({ ...(s as RoadDef), hazards: (s as RoadDef).hazards?.filter((h) => h.kind === 'mud' || h.kind === 'rocks') });
const course = buildCourse({ ...def, segments: def.segments.map(open) });
const frame = routeFrame(course);
const ranges = segmentRanges(def);
const roads = def.segments as RoadDef[];
const steep = roads.flatMap((s, i) => (!s.curve && (s.slope ?? 0) >= MOUNTAIN_ANCHOR_SLOPE ? [i] : []));
const end = ranges[ranges.length - 1]!.to;
const PLAYER = 'p1';

function seated(pose: Pose): World {
  const world = createWorld(RAPIER, { courseId: 'mountain', vehicleId: 'rv' }, course);
  world.addPlayer(PLAYER);
  world.debugVehicle().resetTo(pose, 1, 1);
  const config = world.vehicleConfig;
  const lift = rotate(pose.rot, vec3(0, config.rideHeight, 0));
  const [door] = exitPoints(config, config.seats[0]!, vec3(pose.pos.x + lift.x, pose.pos.y + lift.y, pose.pos.z + lift.z), pose.rot);
  world.teleportPlayer(PLAYER, vec3(door.x, door.y + 0.2, door.z));
  for (let i = 0; i < 30; i++) world.step(new Map());
  expect(boardVehicle(world, PLAYER), 'the driver boards').toBe(true);
  return world;
}

// Drives from a checkpoint to the finish. The winch is used only where the design gives it: on a steep straight with boulders, when the RV has stalled there.
function drive(from: number): { reached: boolean; along: number; winched: number[]; seconds: number } {
  const world = seated(course.checkpoints[from]!.spawn);
  const winched: number[] = [];
  const where = () => {
    const p = world.snapshot().vehicle.pos;
    return alongOfPoint(course, p.x, p.z);
  };
  let ticks = 0;
  for (let tries = 0; tries < 12; tries++) {
    let best = where();
    let since = 0;
    // Stalled: no 3 m of ground gained in 8 s.
    const result = driveWorld(world, PLAYER, end - 1, {
      timeoutTicks: 600 * TICK_RATE,
      cruise: 14,
      restart: true,
      stop: () => {
        if (++since < 8 * TICK_RATE) return false;
        // The tank is kept full, as the three stops and the jerrycans keep it for a crew that uses them.
        world.debugVehicle().addFuel(1);
        const now = where();
        const stalled = now - best < 3;
        best = now;
        since = 0;
        return stalled;
      },
    });
    ticks += result.ticks;
    if (result.reached) break;
    const at = where();
    const i = steep.find((s) => at > ranges[s]!.from - 45 && at < ranges[s]!.to + 5);
    if (i === undefined) break;
    // The furthest boulder of that straight that the cable reaches.
    const winch = world.debugWinch();
    winch.take(PLAYER);
    const anchor = course.anchors.filter((a) => a.id.startsWith(`s${i}-`) || a.id.startsWith(`s${i + 1}-`)).reverse().find((a) => winch.attach(a.id));
    if (!anchor) break;
    winched.push(i);
    const top = frame.nearest(anchor.pose.pos.x, anchor.pose.pos.z).along;
    for (let tick = 0; tick < 60 * TICK_RATE && where() < top + 1; tick++, ticks++) world.step(new Map([[PLAYER, { ...NEUTRAL_INPUT, seq: tick, reel: 1, moveY: 1 }]]));
    winch.detach(PLAYER);
  }
  const along = where();
  world.dispose();
  return { reached: along >= end - 2, along, winched, seconds: ticks / TICK_RATE };
}

describe('the RV climbs the whole mountain, with the winch only on the steep straights', () => {
  test.each([0, 54, 57])('from the checkpoint of segment %i to the finish', (from) => {
    const result = drive(from);
    console.info(`rv from ${from}: along ${result.along.toFixed(0)} of ${end.toFixed(0)}, winched on ${result.winched.join(',') || 'nothing'}, ${result.seconds.toFixed(0)} s`);
    expect(result.reached).toBe(true);
  }, 300_000);
});
