import { describe, expect, it } from 'vitest';
import { CASE_SPOTS, IDENTITY, quatFromAxisAngle, AXIS_Y, vec3, type StoryStateMessage } from '@lodgy/shared';
import { caseHud, carBack, saturdayModel, type SaturdayInput } from './saturdayModel';

const state = (more: Record<string, unknown> = {}, cases: Record<string, string> = { luiz: 'bed', huu: 'bed' }) =>
  ({ day: 7, saturday: { cases: { sounile: 'car', rafael: 'car', nandan: 'car', alexander: 'car', ...cases } }, ...more }) as unknown as StoryStateMessage;
const input = (more: Partial<SaturdayInput> = {}): SaturdayInput => ({ me: 'luiz', present: ['luiz', 'huu'], onRoad: false, feet: vec3(0, 1, 0), car: { pos: vec3(10, 2, 0), rot: IDENTITY }, ...more });

describe('Saturday on the screen', () => {
  it('is nothing on another day', () => {
    expect(saturdayModel({ day: 6 } as unknown as StoryStateMessage, input())).toBeNull();
  });

  it('counts the packed and points to one’s own suitcase', () => {
    const model = saturdayModel(state(), input())!;
    expect(model.line).toBe('Your suitcase is at the foot of your bed · 0/2 packed');
    expect(model.mark).toEqual({ x: CASE_SPOTS.luiz.x, z: CASE_SPOTS.luiz.z });
    expect(model.prompt).toBeNull();
  });

  it('offers to take one’s own, and names the owner of another', () => {
    expect(saturdayModel(state(), input({ feet: CASE_SPOTS.luiz }))!.prompt).toBe('F to take your suitcase');
    // Huu's stands 9 m from Luiz's.
    expect(saturdayModel(state(), input({ feet: CASE_SPOTS.huu }))!.prompt).toBe('That is Huu’s suitcase');
    expect(saturdayModel(state(), input({ feet: null }))!.prompt).toBeNull();
    expect(saturdayModel(state(), input({ feet: vec3(CASE_SPOTS.luiz.x, CASE_SPOTS.luiz.y + 4, CASE_SPOTS.luiz.z) }))!.prompt).toBeNull();
  });

  it('leads the carrier to the back of the car, wherever it is turned', () => {
    const car = { pos: vec3(10, 2, 0), rot: quatFromAxisAngle(AXIS_Y, Math.PI / 2) };
    const back = carBack(car);
    expect(back.x).toBeCloseTo(12.25);
    expect(back.z).toBeCloseTo(0);
    const held = state({}, { luiz: 'hand', huu: 'bed' });
    const far = saturdayModel(held, input({ car }))!;
    expect(far.line).toBe('Load it at the back of the car · 0/2 packed');
    expect(far.mark).toEqual({ x: back.x, z: back.z });
    expect(far.prompt).toBeNull();
    expect(saturdayModel(held, input({ car, feet: vec3(14, 1, 0) }))!.prompt).toBe('F to load your suitcase');
  });

  it('names who is still to pack, then sends to the gate', () => {
    expect(saturdayModel(state({}, { luiz: 'car', huu: 'bed' }), input())!.line).toBe('Waiting for Huu · 1/2 packed');
    const done = saturdayModel(state({}, { luiz: 'car', huu: 'car' }), input())!;
    expect(done.line).toBe('All packed: use the gate to leave');
    expect(done.mark).toBeNull();
  });

  it('warns before leaving', () => {
    const model = saturdayModel(state({ leavingIn: 3 }), input())!;
    expect(model).toMatchObject({ title: 'Leaving in 3 s', line: 'Use the gate again to stay', urgent: true });
  });

  it('asks for the bay on the road, and waits once there', () => {
    const road = state({}, { luiz: 'car', huu: 'car' });
    expect(saturdayModel(road, input({ onRoad: true }))).toMatchObject({ title: 'Return the rental car', line: 'Stop in the bay at the end of the road', prompt: null, mark: null });
    const waiting = { ...road, saturday: { ...road.saturday!, soon: true as const } };
    expect(saturdayModel(waiting, input({ onRoad: true }))).toMatchObject({ title: 'Car returned', line: 'The inspection is coming soon' });
  });

  it('points the compass and the radar at the mark', () => {
    const hud = caseHud<Parameters<typeof caseHud>[0]>({ goal: null, mapEntities: [] }, { mark: { x: 0, z: -10 }, from: vec3(0, 1, 0) });
    expect(hud.goal?.distance).toBeCloseTo(10);
    expect(hud.mapEntities).toEqual([{ id: 'case', kind: 'restaurant', x: 0, z: -10 }]);
    expect(caseHud({ goal: null, mapEntities: [] }, { mark: null, from: vec3(0, 1, 0) })).toEqual({ goal: null, mapEntities: [] });
  });

  it('says while one carries a suitcase, when nothing else can be used', () => {
    expect(saturdayModel(state({}, { luiz: 'hand', huu: 'bed' }), input())!.carrying).toBe(true);
    expect(saturdayModel(state(), input())!.carrying).toBe(false);
  });
});
