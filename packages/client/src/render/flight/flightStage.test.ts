import { BASKET_SPOTS, CHUTE_SECONDS, FLIGHT_STOPS, levelY, parachuteAt, vec3, type FlightFriendView, type PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { FlightState } from '../../ui/story/friday/flightModel';
import { createFlightStage } from './flightStage';

const friend = (extra: Partial<FlightFriendView> = {}): FlightFriendView => ({ state: 'up', left: 0, help: 0, health: 80, falls: 0, missing: [], bag: [], ...extra });
const view = (extra: Partial<FlightState> = {}): FlightState => ({
  part: 'stop2', left: 45, stop: 2, level: 1, basketY: levelY(1), burn: null, burner: null, friends: { luiz: friend(), huu: friend() }, things: [], gas: [], absent: [], drift: { part: 'stop2', t: 3 }, ...extra,
});
const player = (playerId: string, x: number, y: number, z: number) => ({ playerId, pos: vec3(x, y, z), yaw: 1, grounded: true }) as PlayerSnapshot;
const who = (id: string) => (id === 'a' ? ('luiz' as const) : ('huu' as const));
const sky = { from: 2.5, to: 2.5, t: 0, wait: 0, move: 1 };

describe('where the friends are drawn', () => {
  it('stands those in the basket on the floor the predictor has, and leaves those outside', () => {
    const stage = createFlightStage({ lite: true });
    stage.see(view());
    const [mine, aboard, away] = stage.place([player('a', 0, 2.9, 0), player('b', 1, 2.5, 0), player('b', 12, 2.5, 0)], { sky, floor: 2.9, self: 'a', who });
    expect(mine!.pos.y).toBeCloseTo(2.9);
    expect(aboard!.pos.y).toBeCloseTo(2.9);
    expect(away!.pos.y).toBeCloseTo(2.5);
    stage.dispose();
  });

  it('brings a parachute down by the clock, to the friend’s own spot, without sway for reduced motion', () => {
    const stage = createFlightStage({ lite: true, calm: true });
    stage.see(view({ friends: { huu: friend({ state: 'chute', left: 5 }) } }));
    const [drawn] = stage.place([player('b', 40, 0, 0)], { sky, floor: 2.5, self: 'a', who });
    expect(drawn!.pos).toEqual(parachuteAt(CHUTE_SECONDS - 5, 2.5, BASKET_SPOTS[5]!, true));
    stage.dispose();
  });

  it('seats one who is down, and hangs one under his parachute', () => {
    const stage = createFlightStage({ lite: true });
    stage.see(view({ friends: { huu: friend({ state: 'down' }), luiz: friend({ state: 'chute', left: 4 }) } }));
    expect(stage.pose(player('b', 0, 2.5, 0), 'huu')).toMatchObject({ base: 'sit', lie: false });
    expect(stage.pose(player('a', 0, 9, 0), 'luiz')).toMatchObject({ base: 'jumpLoop', y: 9 });
    expect(stage.pose(player('a', 0, 2.5, 0), 'sounile')).toBeNull();
    stage.dispose();
  });
});

describe('the clock between two words from the server', () => {
  it('runs on, stops in a pause, and starts again at each word', () => {
    const stage = createFlightStage({ lite: true });
    stage.see(view());
    stage.tick(0.5, false);
    expect(stage.view()!.drift.t).toBeCloseTo(3.5);
    expect(stage.view()!.left).toBeCloseTo(44.5);
    stage.tick(5, true);
    expect(stage.view()!.drift.t).toBeCloseTo(3.5);
    stage.tick(30, false);
    expect(stage.view()!.drift.t).toBeCloseTo(4);
    stage.see(view({ left: 40, drift: { part: 'stop2', t: 8 } }));
    expect(stage.view()!.drift.t).toBe(8);
    stage.dispose();
  });
});

describe('what a friend wears', () => {
  it('is pyjamas and a bare foot where something was not fetched', () => {
    const stage = createFlightStage({ lite: true });
    expect(stage.wear('luiz', {} as never)).toBeNull();
    stage.see(view({ friends: { luiz: friend({ missing: ['top', 'jacket', 'leftShoe'] }) } }));
    const worn = stage.wear('luiz', { characterId: 'luiz', glasses: 'none', top: 'tee', hat: 'none', skin: '#f6d1a5', eyes: '#000000', smile: 'none' } as never)!;
    expect(worn.look.pyjama).toEqual({ top: true, trousers: false });
    expect(worn.shoes.map((shoe) => shoe !== null)).toEqual([false, true]);
    stage.dispose();
  });
});

describe('the photo', () => {
  it('has the camera before the basket and everyone turned to it, for its five seconds only', () => {
    const stage = createFlightStage({ lite: true });
    stage.see(view({ part: 'sunrise', stop: 4, drift: { part: 'sunrise', t: 21 } }));
    stage.place([], { sky: { ...sky, from: 0, to: 0 }, floor: 0, self: 'a', who });
    const shot = stage.camera()!;
    expect(shot.position.z).toBeLessThan(-FLIGHT_STOPS.length);
    expect(Math.cos(stage.pose(player('b', 0, 0, 0), 'huu')!.yaw)).toBeGreaterThan(0.99);
    stage.see(view({ part: 'sunrise', stop: 4, drift: { part: 'sunrise', t: 26 } }));
    expect(stage.camera()).toBeNull();
    stage.dispose();
  });
});

describe('the pilot and one’s own view', () => {
  it('is left out only while he stands between the camera and oneself', () => {
    const stage = createFlightStage({ lite: true });
    stage.see(view());
    const at = levelY(1);
    const update = (z: number) => stage.update({ players: [player('a', 0, at, 0)], who, self: 'luiz', camera: new THREE.Vector3(0.6, at + 2.2, z), seconds: 1, dt: 0.1 });
    stage.place([], { sky, floor: at, self: 'a', who });
    const pilot = stage.group.getObjectByName('pilot')!;
    update(3.5);
    expect(pilot.visible).toBe(false);
    update(-3.5);
    expect(pilot.visible).toBe(true);
    stage.dispose();
  });
});
