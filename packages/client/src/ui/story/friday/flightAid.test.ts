import { FLIGHT_STOPS, levelY, vec3, type CharacterId, type FlightFriendView, type Garment } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { createStopTurn, edgeMarks, stopYaw } from './flightAid';
import type { FlightState } from './flightModel';

const friend = (extra: Partial<FlightFriendView> = {}): FlightFriendView => ({ state: 'up', left: 0, help: 0, health: 80, falls: 0, missing: [], bag: [], ...extra });
const view = (extra: Partial<FlightState> = {}): FlightState => ({
  part: 'stop1', left: 60, stop: 1, level: 0, basketY: levelY(0), burn: null, burner: null, friends: { luiz: friend() }, things: [], gas: [], absent: [], drift: { part: 'stop1', t: 1 }, ...extra,
});
const thing = (place: string) => ({ id: place, place, level: 0, owner: 'luiz' as CharacterId, garment: 'scarf' as Garment });
const pos = vec3(0, 0, 0);

describe('where a stop turns one’s view', () => {
  it('faces the first jump, or the side that has one’s own thing', () => {
    expect(stopYaw(view(), 'luiz', pos)).toBeCloseTo(-Math.PI / 2);
    expect(stopYaw(view({ things: [thing('d')] }), 'luiz', pos)).toBeCloseTo(Math.PI / 2);
    expect(stopYaw(view({ things: [{ ...thing('d'), owner: 'huu' }] }), 'luiz', pos)).toBeCloseTo(-Math.PI / 2);
  });

  it('turns once, softly, the short way, and leaves a view one is moving', () => {
    const turn = createStopTurn({ calm: false });
    const aim = { yaw: 0, pitch: 0 };
    const run = () => {
      const by = turn.step(view(), 'luiz', pos, aim, 0.25);
      if (by) {
        aim.yaw += by.yaw;
        aim.pitch += by.pitch;
      }
      return by;
    };
    const first = run()!;
    expect(Math.abs(first.yaw)).toBeLessThan(Math.PI / 4);
    for (let i = 0; i < 6; i++) run();
    expect(aim.yaw).toBeCloseTo(-Math.PI / 2);
    expect(aim.pitch).toBeLessThan(0);
    expect(run()).toBeNull();

    const moved = createStopTurn({ calm: false });
    moved.step(view(), 'luiz', pos, { yaw: 0, pitch: 0 }, 0.25);
    expect(moved.step(view(), 'luiz', pos, { yaw: 1.3, pitch: 0 }, 0.25)).toBeNull();
    expect(moved.step(view(), 'luiz', pos, { yaw: 1.3, pitch: 0 }, 0.25)).toBeNull();
  });

  it('is placed at once for reduced motion, and not for one who is off the basket', () => {
    const calm = createStopTurn({ calm: true });
    expect(calm.step(view(), 'luiz', pos, { yaw: 0, pitch: 0 }, 0.016)!.yaw).toBeCloseTo(-Math.PI / 2);
    expect(createStopTurn({ calm: true }).step(view({ friends: { luiz: friend({ state: 'chute' }) } }), 'luiz', pos, { yaw: 0, pitch: 0 }, 0.016)).toBeNull();
  });
});

describe('marks for one’s missing things out of view', () => {
  const stop = FLIGHT_STOPS[0]!;
  const d = stop.places.find((p) => p.id === 'd')!;
  const state = view({ things: [thing('a'), { ...thing('d'), garment: 'glove' }, { ...thing('c'), owner: 'huu' }] });

  it('stand on the side to turn to, and are left out for what is seen', () => {
    // Looking along -z: a (+x) is to the right, d (-x) to the left.
    expect(edgeMarks(state, 'luiz', pos, 0, 0.6)).toEqual([{ side: 'right', label: 'Your scarf' }, { side: 'left', label: 'Your glove' }]);
    expect(edgeMarks(state, 'luiz', pos, Math.atan2(-d.x, -d.z), 0.6)).toEqual([{ side: expect.any(String), label: 'Your scarf' }]);
  });

  it('are only for one’s own, and only at a stop', () => {
    expect(edgeMarks(state, 'huu', pos, 0, 0.6)).toEqual([{ side: 'left', label: 'Your scarf' }]);
    expect(edgeMarks(view({ part: 'ride1', things: [thing('a')] }), 'luiz', pos, 0, 0.6)).toEqual([]);
  });
});
