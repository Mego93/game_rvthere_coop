import { describe, expect, it } from 'vitest';
import type { Box } from '../course';
import { AXIS_Y, IDENTITY, quatFromAxisAngle, vec3 } from '../math';
import { VEHICLES } from '../vehicles';
import { attendantSignal, cleanPark, headingOff, inSpace, newParking, signalFor, stepParking, knockParking, wheelsInBay, type ParkingInput } from './parking';

// An east-west kerb: the space is 6.5 m along x and 2.4 m across.
const bay: Box = { center: vec3(60, 0, -30), halfExtents: vec3(3.25, 1, 1.2), rot: IDENTITY };
const east = -Math.PI / 2;
const neighbours: Box[] = [
  { center: vec3(54.4, 0.8, -30), halfExtents: vec3(2.2, 0.8, 1), rot: IDENTITY },
  { center: vec3(65.6, 0.8, -30), halfExtents: vec3(2.2, 0.8, 1), rot: IDENTITY },
];
const car = (x: number, z: number, yaw = east) => ({ pos: vec3(x, 0.9, z), rot: quatFromAxisAngle(AXIS_Y, yaw) });
const still = (x: number, z: number, yaw = east): ParkingInput => ({ car: car(x, z, yaw), speed: 0, bay, bayYaw: east, wheels: VEHICLES.lodgy });
const run = (state: ReturnType<typeof newParking>, input: ParkingInput, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 10); i++) stepParking(state, input, 0.1);
  return state;
};

describe('parking', () => {
  it('wants every wheel in the space, within 10 degrees of the kerb either way', () => {
    expect(wheelsInBay(car(60, -30), bay, VEHICLES.lodgy)).toBe(true);
    expect(wheelsInBay(car(62, -30), bay, VEHICLES.lodgy)).toBe(false);
    expect(wheelsInBay(car(60, -29), bay, VEHICLES.lodgy)).toBe(false);
    expect(headingOff(car(60, -30, -east), east)).toBeCloseTo(0);
    expect(inSpace(still(60, -30, -east))).toBe(true);
    expect(inSpace(still(60, -30, east + (9 * Math.PI) / 180))).toBe(true);
    expect(inSpace(still(60, -30, east + (11 * Math.PI) / 180))).toBe(false);
  });

  it('is parked after 2 s stopped, not while moving', () => {
    const state = newParking();
    run(state, { ...still(60, -30), speed: 1 }, 5);
    expect(state.parked).toBe(false);
    run(state, still(60, -30), 1.9);
    expect(state.parked).toBe(false);
    run(state, still(60, -30), 0.2);
    expect(state.parked).toBe(true);
    run(state, { ...still(60, -30), speed: 1 }, 0.1);
    expect(state.parked).toBe(false);
  });

  it('starts the 90 s the first time the car is within 15 m, then offers', () => {
    const state = newParking();
    run(state, still(30, -30), 5);
    expect(state.clock).toBeNull();
    run(state, still(50, -26), 10);
    expect(state.clock).toBeCloseTo(80);
    run(state, still(20, -26), 79);
    expect(state.offer).toBe(false);
    run(state, still(50, -26), 2);
    expect(state.clock).toBe(0);
    expect(state.offer).toBe(true);
  });

  it('charges 50 a knock up to 200', () => {
    const state = newParking();
    expect([1, 2, 3, 4, 5, 6].map(() => knockParking(state))).toEqual([50, 50, 50, 50, 0, 0]);
    expect(state.knocks).toBe(6);
  });

  it('is clean with no knock within the 90 s', () => {
    const state = run(newParking(), still(60, -30), 3);
    expect(cleanPark(state)).toBe(true);
    knockParking(state);
    expect(cleanPark(state)).toBe(false);
    const late = run(newParking(), still(50, -26), 91);
    run(late, still(60, -30), 3);
    expect(late.parked).toBe(true);
    expect(cleanPark(late)).toBe(false);
  });

  it('says stop in the space, and waves the car off a neighbour it is about to touch', () => {
    expect(signalFor(still(60, -30), neighbours)).toBe('stop');
    expect(signalFor(still(60.9, -28), neighbours)).not.toBe('stop');
    // Nose 0.2 m from the car ahead, tail 0.2 m from the one behind.
    expect(signalFor(still(61, -29.5), neighbours)).toBe('back');
    expect(signalFor(still(59, -29.5), neighbours)).toBe('forward');
  });

  it('is wrong about one time in four, the same for the same seed, and never wrongly says stop when about to touch', () => {
    const touching = still(61, -29.5);
    const signals = Array.from({ length: 4000 }, (_, n) => attendantSignal(touching, neighbours, 7, n));
    const wrong = signals.filter((signal) => signal !== 'back');
    expect(wrong.length).toBeGreaterThan(800);
    expect(wrong.length).toBeLessThan(1200);
    expect(wrong).not.toContain('stop');
    expect(signals).toEqual(Array.from({ length: 4000 }, (_, n) => attendantSignal(touching, neighbours, 7, n)));
    const far = still(48, -26);
    expect(Array.from({ length: 200 }, (_, n) => attendantSignal(far, neighbours, 7, n))).toContain('stop');
  });
});
