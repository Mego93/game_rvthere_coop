import { getVehicleConfig, quatFromAxisAngle, vec3, AXIS_Y, IDENTITY, type DriveView } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import type { HudModel } from '../hud/hudModel';
import { PARKING_VIEW_RANGE, attendantMoved, parkingCard, parkingTop, quarterHud, wheelsInBay } from './driveView';

const drive: DriveView = { help: false, parked: false, clock: null, knocks: 0, offer: false, signal: null, atDoor: [], ending: false };
const lodgy = getVehicleConfig('lodgy');
const bay = { center: vec3(10, 0, -30), halfExtents: vec3(3.25, 1, 1.2), rot: IDENTITY };
// Along the kerb, heading east.
const parked = { pos: vec3(10, 0.9, -30), rot: quatFromAxisAngle(AXIS_Y, -Math.PI / 2) };

describe('quarterHud', () => {
  const base = {
    goal: { bearing: 1, distance: 50 },
    mapEntities: [
      { id: 'vehicle', kind: 'vehicle', x: 0, z: 0 },
      { id: 'p2', kind: 'player', x: 3, z: 0 },
      { id: 'cp-1', kind: 'checkpoint', x: 40, z: 0 },
    ],
  } as unknown as HudModel;
  const traffic = [{ id: 't1', kind: 'car' as const, x: 5, y: 0, z: 6, yaw: 0, speed: 8 }];

  it('shows friends and traffic, and neither checkpoints nor the restaurant', () => {
    const model = quarterHud(base, { help: false, bay: { x: 100, z: 0 }, from: { x: 0, z: 0 }, traffic });
    expect(model.goal).toBeNull();
    expect(model.mapEntities.map((e) => e.kind).sort()).toEqual(['player', 'traffic', 'vehicle']);
  });

  it('adds the marker to the restaurant with help', () => {
    const model = quarterHud(base, { help: true, bay: { x: 100, z: 0 }, from: { x: 0, z: 0 }, traffic: [] });
    expect(model.goal!.distance).toBeCloseTo(100, 6);
    expect(model.goal!.bearing).toBeCloseTo(-Math.PI / 2, 6);
    expect(model.mapEntities.find((e) => e.kind === 'restaurant')).toMatchObject({ x: 100, z: 0 });
  });
});

describe('wheelsInBay', () => {
  it('has all four in for a car along the kerb, in either direction', () => {
    expect(wheelsInBay(parked, lodgy, bay)).toEqual([true, true, true, true]);
    expect(wheelsInBay({ ...parked, rot: quatFromAxisAngle(AXIS_Y, Math.PI / 2) }, lodgy, bay)).toEqual([true, true, true, true]);
  });

  it('says which wheels are out', () => {
    // 2.4 m further east: the front pair (ahead by 1.4 m) passes the end at 3.25 m.
    expect(wheelsInBay({ ...parked, pos: vec3(12.4, 0.9, -30) }, lodgy, bay)).toEqual([false, false, true, true]);
    expect(wheelsInBay({ ...parked, rot: IDENTITY }, lodgy, bay)).toEqual([false, false, false, false]);
  });
});

describe('parkingTop', () => {
  const off = { top: false, near: false };
  const at = (distance: number, over: Partial<Parameters<typeof parkingTop>[1]> = {}) => ({ distance, toggle: false, driver: true, parked: false, ...over });

  it('starts by itself within 12 m of the space, for the driver', () => {
    expect(PARKING_VIEW_RANGE).toBe(12);
    expect(parkingTop(off, at(12.5)).top).toBe(false);
    expect(parkingTop(off, at(11.9)).top).toBe(true);
    expect(parkingTop(off, at(5, { driver: false })).top).toBe(false);
  });

  it('is switched by the button and stays switched while near', () => {
    let state = parkingTop(off, at(8));
    state = parkingTop(state, at(8, { toggle: true }));
    expect(state.top).toBe(false);
    state = parkingTop(state, at(3));
    expect(state.top).toBe(false);
    state = parkingTop(state, at(3, { toggle: true }));
    expect(state.top).toBe(true);
  });

  it('ends on driving away and starts again on coming back', () => {
    let state = parkingTop(off, at(8));
    state = parkingTop(state, at(13));
    expect(state.top).toBe(true);
    state = parkingTop(state, at(15));
    expect(state).toEqual(off);
    expect(parkingTop(state, at(10)).top).toBe(true);
  });

  it('ends when the car is parked', () => {
    expect(parkingTop({ top: true, near: true }, at(1, { parked: true })).top).toBe(false);
  });
});

describe('parkingCard', () => {
  it('is hidden until the car has been near the space', () => {
    expect(parkingCard(drive, false, 40)).toBeNull();
    expect(parkingCard(drive, false, 10)).not.toBeNull();
    expect(parkingCard({ ...drive, clock: 30 }, false, 40)).not.toBeNull();
  });

  it('shows the 90 s and the knocks with what they cost, at most 200 dh', () => {
    expect(parkingCard(drive, false, 8)!.clock).toBe('90 s for a clean park');
    expect(parkingCard({ ...drive, clock: 64.2 }, false, 8)!.clock).toBe('Clean park: 65 s left');
    expect(parkingCard({ ...drive, clock: 0 }, false, 8)!.clock).toBe('Time is up');
    expect(parkingCard({ ...drive, clock: 9 }, false, 8)!.knocks).toBeNull();
    expect(parkingCard({ ...drive, clock: 9, knocks: 1 }, false, 8)!.knocks).toBe('1 knock: 50 dh');
    expect(parkingCard({ ...drive, clock: 9, knocks: 7 }, false, 8)!.knocks).toBe('7 knocks: 200 dh');
    expect(parkingCard({ ...drive, clock: 9, knocks: 1 }, false, 8)!.clock).toBe('Not a clean park: 9 s left');
  });

  it('gives the offer to the driver only', () => {
    expect(parkingCard({ ...drive, clock: 0, offer: true }, true, 8)!.offer).toBe(true);
    expect(parkingCard({ ...drive, clock: 0, offer: true }, false, 8)!.offer).toBe(false);
    expect(parkingCard({ ...drive, clock: 0, offer: true }, false, 8)!.note).toBe('The attendant offers to park it: the driver decides');
  });

  it('says it is parked and to walk to the door', () => {
    expect(parkingCard({ ...drive, parked: true, clock: 20 }, false, 3)).toMatchObject({ clock: 'Parked', note: 'Everyone to the door', offer: false });
  });
});

describe('attendantMoved', () => {
  it('tells a car the attendant moved from one that was driven in', () => {
    const still = [{ x: 10, z: -30, time: 0 }, { x: 10.01, z: -30, time: 1 }];
    expect(attendantMoved(still, { x: 10.01, z: -30, time: 1.02 })).toBe(false);
    expect(attendantMoved(still, { x: 14, z: -30, time: 1.02 })).toBe(true);
    expect(attendantMoved([], { x: 14, z: -30, time: 1 })).toBe(false);
  });
});
