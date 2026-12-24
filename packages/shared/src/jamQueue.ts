import { mulberry32 } from './ambient';
import { PLAYER_RADIUS, TICK_DT } from './constants';
import type { JamQueue } from './course';
import { jamFloor } from './courses/jamLayout';
import { GROUP_ANIMAL, GROUP_TRAFFIC, GROUP_WORLD, groups } from './groups';
import { AXIS_Y, quatFromAxisAngle, rotate, vec3, type Vec3 } from './math';
import type { Rapier, RapierWorld, RigidBody } from './rapier';
import { HIT_STOP, HONK_AFTER, HONK_EVERY, TRAFFIC_HALF, type Traffic, type TrafficCar, type TrafficKind } from './traffic';

// m from the middle of the way to a vehicle's middle.
export const JAM_SIDE_OFFSET = 0.975;
export const JAM_CREEP_SPEED = 1.2;
export const JAM_CREEP_STEP = 3;
// m a queue creeps in all while its blockage is shut.
export const JAM_CREEP_ROOM = 6;
export const JAM_STAND_MIN = 4;
export const JAM_STAND_MAX = 8;
export const JAM_MOVE_UP = 12;
export const JAM_STOP_NEAR = 1.5;

const CREEP_LEAST = 1;
const HONK_SHOWN = 0.5;
const HIT_SPEED = 1.5;

export interface JamTraffic extends Pick<Traffic, 'step' | 'struck' | 'snapshot'> {
  // The blockage is open: its queue moves up.
  open(blockage: number): void;
  // Tests only.
  debug(): { id: string; queue: number; advance: number; speed: number }[];
}

function pointAt(points: JamQueue['points'], s: number): [number, number] {
  let from = 0;
  for (let i = 1; ; i++) {
    const [ax, az] = points[i - 1]!;
    const [bx, bz] = points[i]!;
    const length = Math.hypot(bx - ax, bz - az);
    // Past either end the last stretch goes straight on.
    if (s <= from + length || i === points.length - 1) return [ax + ((bx - ax) * (s - from)) / length, az + ((bz - az) * (s - from)) / length];
    from += length;
  }
}

// Where the queue's vehicle stands once the queue has moved `advance` m.
export function jamPose(queue: JamQueue, index: number, advance: number): { x: number; z: number; yaw: number } {
  const { along, side } = queue.vehicles[index]!;
  const s = along + advance;
  const [x, z] = pointAt(queue.points, s);
  const [ax, az] = pointAt(queue.points, s - 1.5);
  const [bx, bz] = pointAt(queue.points, s + 1.5);
  const length = Math.hypot(bx - ax, bz - az);
  const [tx, tz] = [(bx - ax) / length, (bz - az) / length];
  // Right of a heading (tx, tz) is (-tz, tx).
  return { x: x - tz * side * JAM_SIDE_OFFSET, z: z + tx * side * JAM_SIDE_OFFSET, yaw: Math.atan2(-tx, -tz) || 0 };
}

interface Vehicle {
  id: string;
  kind: TrafficKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  body: RigidBody;
  honk: number;
  hit: number;
  touching: boolean;
}

interface Line {
  queue: JamQueue;
  vehicles: Vehicle[];
  random: () => number;
  advance: number;
  target: number;
  speed: number;
  stand: number;
  open: boolean;
  // s it has stopped for a hit.
  hit: number;
  blocked: number;
  sinceHonk: number;
}

// The queues of the server's world: the same snapshot as the quarter's traffic.
export function createJamQueue(rapier: Rapier, physics: RapierWorld, queues: readonly JamQueue[], seed: number): JamTraffic {
  let count = 0;
  const lines: Line[] = queues.map((queue, q) => {
    const random = mulberry32(seed + q);
    const vehicles = queue.vehicles.map(({ kind }, i): Vehicle => {
      const half = TRAFFIC_HALF[kind];
      const { x, z, yaw } = jamPose(queue, i, 0);
      const y = jamFloor(x, z) + half.y;
      const body = physics.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z).setRotation(quatFromAxisAngle(AXIS_Y, yaw)));
      physics.createCollider(rapier.ColliderDesc.cuboid(half.x, half.y, half.z).setCollisionGroups(groups(GROUP_ANIMAL | GROUP_TRAFFIC, GROUP_WORLD)), body);
      return { id: `t${count++}`, kind, x, y, z, yaw, body, honk: 0, hit: 0, touching: false };
    });
    const line: Line = { queue, vehicles, random, advance: 0, target: 0, speed: 0, stand: 0, open: false, hit: 0, blocked: 0, sinceHonk: HONK_EVERY };
    line.stand = standFor(line);
    return line;
  });

  function standFor(line: Line): number {
    return JAM_STAND_MIN + line.random() * (JAM_STAND_MAX - JAM_STAND_MIN);
  }

  // The first vehicle with the point of radius `r` within reach of its front or its flanks.
  const near = (line: Line, x: number, z: number, r: number): Vehicle | undefined =>
    line.vehicles.find((v) => {
      const half = TRAFFIC_HALF[v.kind];
      const [fx, fz] = [-Math.sin(v.yaw), -Math.cos(v.yaw)];
      const [dx, dz] = [x - v.x, z - v.z];
      const ahead = dx * fx + dz * fz;
      if (ahead < -half.z) return false;
      const across = Math.abs(dx * -fz + dz * fx);
      return Math.hypot(Math.max(0, ahead - half.z), Math.max(0, across - half.x)) - r < JAM_STOP_NEAR;
    });

  // The car as three circles along its length.
  const carPoints = (car: TrafficCar): [number, number][] => {
    const forward = rotate(car.rot, vec3(0, 0, -1));
    const reach = car.half.z - car.half.x;
    return [-reach, 0, reach].map((d) => [car.pos.x + forward.x * d, car.pos.z + forward.z * d]);
  };

  let carShape: InstanceType<Rapier['Cuboid']> | null = null;

  return {
    step({ vehicle, friends }) {
      const honks: Vec3[] = [];
      const points: [number, number, number][] = friends.filter((f) => f.onFoot).map((f) => [f.pos.x, f.pos.z, PLAYER_RADIUS]);
      if (vehicle) for (const [x, z] of carPoints(vehicle)) points.push([x, z, vehicle.half.x]);
      for (const line of lines) {
        line.hit = Math.max(0, line.hit - TICK_DT);
        line.sinceHonk += TICK_DT;
        for (const v of line.vehicles) {
          v.honk = Math.max(0, v.honk - TICK_DT);
          v.hit = Math.max(0, v.hit - TICK_DT);
        }
        let held: Vehicle | undefined;
        for (const [x, z, r] of points) held ??= near(line, x, z, r);
        line.speed = 0;
        if (line.hit > 0) continue;
        if (line.advance >= line.target) {
          line.blocked = 0;
          if (line.open || line.advance >= JAM_CREEP_ROOM) continue;
          line.stand -= TICK_DT;
          if (line.stand > 0) continue;
          line.target = Math.min(JAM_CREEP_ROOM, line.advance + CREEP_LEAST + line.random() * (JAM_CREEP_STEP - CREEP_LEAST));
          line.stand = standFor(line);
        }
        // It only honks at what keeps it from moving.
        line.blocked = held ? line.blocked + TICK_DT : 0;
        if (held) {
          if (line.blocked >= HONK_AFTER && line.sinceHonk >= HONK_EVERY - 1e-9) {
            line.sinceHonk = 0;
            held.honk = HONK_SHOWN;
            honks.push(vec3(held.x, held.y, held.z));
          }
          continue;
        }
        const move = Math.min(JAM_CREEP_SPEED * TICK_DT, line.target - line.advance);
        line.advance += move;
        line.speed = move / TICK_DT;
        line.vehicles.forEach((v, i) => {
          Object.assign(v, jamPose(line.queue, i, line.advance));
          v.y = jamFloor(v.x, v.z) + TRAFFIC_HALF[v.kind].y;
          v.body.setNextKinematicTranslation(vec3(v.x, v.y, v.z));
          v.body.setNextKinematicRotation(quatFromAxisAngle(AXIS_Y, v.yaw));
        });
      }
      return { honks, hits: [] };
    },

    struck(car) {
      if (!carShape) carShape = new rapier.Cuboid(car.half.x + 0.15, car.half.y + 0.15, car.half.z + 0.15);
      const out: Vec3[] = [];
      for (const line of lines) {
        for (const v of line.vehicles) {
          if (Math.abs(v.x - car.pos.x) > 8 || Math.abs(v.z - car.pos.z) > 8) {
            v.touching = false;
            continue;
          }
          const half = TRAFFIC_HALF[v.kind];
          const touching = carShape.intersectsShape(car.pos, car.rot, new rapier.Cuboid(half.x, half.y, half.z), vec3(v.x, v.y, v.z), quatFromAxisAngle(AXIS_Y, v.yaw));
          const relative = Math.hypot(car.linvel.x + Math.sin(v.yaw) * line.speed, car.linvel.z + Math.cos(v.yaw) * line.speed);
          if (touching && !v.touching && v.hit === 0 && relative > HIT_SPEED) {
            v.hit = HIT_STOP;
            v.honk = HONK_SHOWN;
            line.hit = HIT_STOP;
            line.speed = 0;
            line.sinceHonk = 0;
            out.push(vec3(v.x, v.y, v.z));
          }
          v.touching = touching;
        }
      }
      return out;
    },

    open(blockage) {
      for (const line of lines) {
        if (line.queue.blockage !== blockage || line.open) continue;
        line.open = true;
        line.target = line.advance + JAM_MOVE_UP;
      }
    },

    snapshot() {
      const round = (value: number) => Math.round(value * 100) / 100 || 0;
      return lines.flatMap((line) =>
        line.vehicles.map((v) => ({
          id: v.id,
          kind: v.kind,
          x: round(v.x),
          y: round(v.y),
          z: round(v.z),
          yaw: round(v.yaw),
          speed: round(line.speed),
          ...(v.honk > 0 ? { honk: true as const } : {}),
          ...(v.hit > 0 ? { hit: true as const } : {}),
        })),
      );
    },

    debug: () => lines.flatMap((line, q) => line.vehicles.map((v) => ({ id: v.id, queue: q, advance: line.advance, speed: line.speed }))),
  };
}
