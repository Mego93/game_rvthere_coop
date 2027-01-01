import { FLIGHT_STOPS, placeOf, type CharacterId, type Vec3 } from '@lodgy/shared';
import { GARMENT_NAMES, type FlightState } from './flightModel';

// Which way the jumps and one's own things are: the view is turned there as a stop begins, and what is out of it is marked at the edge.

// s the turn takes, and the slight look down at the decks it ends on.
const TURN_SECONDS = 1;
const TURN_PITCH = -0.12;
// rad of aim that is not the turn's own, past which one is looking about oneself.
const TAKEN_OVER = 0.02;

// (-pi, pi].
const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const yawTo = (from: Vec3, to: { x: number; z: number }): number => Math.atan2(from.x - to.x, from.z - to.z);

export function stopYaw(view: FlightState, me: CharacterId, pos: Vec3): number {
  const stop = FLIGHT_STOPS[view.stop - 1]!;
  const first = stop.jumps.filter(([from]) => from === '@').map(([, to]) => to);
  const mine = new Set(view.things.filter((thing) => thing.owner === me).map((thing) => thing.place));
  const leads = (start: string): boolean => {
    const seen = [start];
    for (const place of seen) for (const [from, to] of stop.jumps) if (from === place && to !== '@' && !seen.includes(to)) seen.push(to);
    return seen.some((place) => mine.has(place));
  };
  return yawTo(pos, placeOf(stop, first.find(leads) ?? first[0]!));
}

export function createStopTurn(options: { calm: boolean }) {
  let part = '';
  let turn: { yaw: number; pitch: number; done: number; expect: { yaw: number; pitch: number } } | null = null;
  const eased = (t: number) => t * t * (3 - 2 * t);
  return {
    // What to add to the aim this frame.
    step(view: FlightState | null, me: CharacterId | null, pos: Vec3 | null, aim: { yaw: number; pitch: number }, dt: number): { yaw: number; pitch: number } | null {
      const now = view?.part ?? '';
      if (now !== part) {
        part = now;
        turn = null;
        if (view && me && pos && now.startsWith('stop') && view.friends[me]?.state === 'up' && Math.abs(pos.y - view.basketY) < 1.5)
          turn = { yaw: wrap(stopYaw(view, me, pos) - aim.yaw), pitch: TURN_PITCH - aim.pitch, done: 0, expect: { ...aim } };
      }
      if (!turn) return null;
      if (Math.abs(wrap(aim.yaw - turn.expect.yaw)) > TAKEN_OVER || Math.abs(aim.pitch - turn.expect.pitch) > TAKEN_OVER) {
        turn = null;
        return null;
      }
      const next = options.calm ? 1 : Math.min(1, turn.done + dt / TURN_SECONDS);
      const share = eased(next) - eased(turn.done);
      const by = { yaw: turn.yaw * share, pitch: turn.pitch * share };
      turn.done = next;
      turn.expect = { yaw: aim.yaw + by.yaw, pitch: aim.pitch + by.pitch };
      if (next >= 1) turn = null;
      return by;
    },
  };
}

export interface EdgeMark {
  side: 'left' | 'right';
  label: string;
}

// `yaw` is the camera's, `half` the angle to the picture's side.
export function edgeMarks(view: FlightState, me: CharacterId, eye: Vec3, yaw: number, half: number): EdgeMark[] {
  if (!view.part.startsWith('stop')) return [];
  const stop = FLIGHT_STOPS[view.stop - 1]!;
  return view.things.flatMap((thing): EdgeMark[] => {
    if (thing.owner !== me) return [];
    const off = wrap(yawTo(eye, placeOf(stop, thing.place)) - yaw);
    if (Math.abs(off) <= half) return [];
    return [{ side: off > 0 ? 'left' : 'right', label: `Your ${GARMENT_NAMES[thing.garment]}` }];
  });
}
