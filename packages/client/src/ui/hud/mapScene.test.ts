import { describe, expect, it } from 'vitest';
import type { HudModel } from './hudModel';
import { createMapPlan, mapScene } from './mapScene';

type Entity = HudModel['mapEntities'][number];

const longRoute: [number, number][] = Array.from({ length: 1101 }, (_, i) => [0, -i * 20]);
const shortRoute: [number, number][] = Array.from({ length: 131 }, (_, i) => [0, -i * 20]);
const finish = { x: 0, z: -22000 };
const SIZE = 140;

const vehicle = (z: number): Entity => ({ id: 'vehicle', kind: 'vehicle', x: 0, z });
const stop = (id: string, z: number): Entity => ({ id, kind: 'stop', x: 0, z, stopKind: 'fuel' });
const checkpoint = (id: string, z: number): Entity => ({ id, kind: 'checkpoint', x: 0, z });
const player = (id: string, z: number): Entity => ({ id, kind: 'player', x: 0, z });

describe('mapScene (R11, A8)', () => {
  it('T12 a route over 3 km is windowed on the vehicle and the view moves with it', () => {
    const plan = createMapPlan(longRoute, finish, SIZE);
    expect(plan.windowed).toBe(true);
    const a = mapScene(plan, [vehicle(-5000)]);
    const b = mapScene(plan, [vehicle(-5110)]);
    expect(a.view.originZ).toBe(-5000);
    expect(b.view.originZ).toBe(-5110);
    expect(a.path).not.toBe(b.path);
    expect(a.items.find((i) => i.entity.id === 'vehicle')).toMatchObject({ x: 70, y: 70 });
  });

  it('T12 on foot, the window centres on the player, not the vehicle', () => {
    const plan = createMapPlan(longRoute, finish, SIZE);
    const self: Entity = { id: 'p1', kind: 'self', x: 0, z: -7000, yaw: 0 };
    const scene = mapScene(plan, [vehicle(-7100), self]);
    expect(scene.view.originZ).toBe(-7000);
  });

  it('T12 stops, checkpoints and other players outside the window are hidden, not pinned', () => {
    const plan = createMapPlan(longRoute, finish, SIZE);
    const scene = mapScene(plan, [vehicle(-5000), stop('near', -5300), stop('far', -6000), player('p2', -5900), player('p3', -5200), checkpoint('cp-far', -9000)]);
    const ids = scene.items.map((i) => i.entity.id);
    expect(ids).toContain('near');
    expect(ids).toContain('p3');
    expect(ids).not.toContain('far');
    expect(ids).not.toContain('p2');
    expect(ids).not.toContain('cp-far');
  });

  it('A6 checkpoint markers are hidden on a windowed map even inside the window', () => {
    const plan = createMapPlan(longRoute, finish, SIZE);
    const ids = mapScene(plan, [vehicle(-5000), checkpoint('cp-near', -5100)]).items.map((i) => i.entity.id);
    expect(ids).not.toContain('cp-near');
  });

  it('T12 the finish is pinned to the circle edge when outside, and drawn in place when inside', () => {
    const plan = createMapPlan(longRoute, finish, SIZE);
    const far = mapScene(plan, [vehicle(-5000)]).items.find((i) => i.entity.kind === 'finish')!;
    expect(Math.hypot(far.x - 70, far.y - 70)).toBeCloseTo(67);
    expect(far.y).toBeGreaterThan(70 - 67 - 1e-9);
    expect(far.y).toBeLessThan(70);
    const near = mapScene(plan, [vehicle(-21800)]).items.find((i) => i.entity.kind === 'finish')!;
    expect(Math.hypot(near.x - 70, near.y - 70)).toBeLessThan(67);
  });

  it('step 46: a route of 3 km or less is centred on the player too, pins friends, stops and checkpoints to the ring and has no finish marker', () => {
    const plan = createMapPlan(shortRoute, { x: 0, z: -2600 }, SIZE);
    expect(plan.windowed).toBe(false);
    const self: Entity = { id: 'p1', kind: 'self', x: 0, z: -100, yaw: 0 };
    const scene = mapScene(plan, [vehicle(-90), self, stop('s', -2500), checkpoint('c', -150), player('p2', -2400)]);
    expect(scene.items.map((i) => i.entity.id)).toEqual(['vehicle', 'p1', 's', 'c', 'p2']);
    expect(scene.items.find((i) => i.entity.id === 'p1')).toMatchObject({ x: 70, y: 70 });
    expect(scene.items.find((i) => i.entity.id === 's')!.y).toBeCloseTo(3);
    expect(scene.path.startsWith('M')).toBe(true);
    expect(mapScene(plan, [vehicle(-900)]).path).not.toBe(scene.path);
  });

  it('T12 with no entities the window stays on the route start and the finish is still drawn', () => {
    const plan = createMapPlan(longRoute, finish, SIZE);
    const scene = mapScene(plan, []);
    expect(scene.view.originZ).toBeCloseTo(0);
    expect(scene.items.map((i) => i.entity.kind)).toEqual(['finish']);
  });

  it('28c I1 items inside the window are drawn in place, items outside it are hidden, never pinned', () => {
    const plan = createMapPlan(longRoute, finish, SIZE);
    const item = (id: string, z: number): Entity => ({ id, kind: 'item', x: 0, z, itemKind: 'jerrycan' });
    const ids = mapScene(plan, [vehicle(-5000), item('near', -5300), item('far', -5700)]).items.map((i) => i.entity.id);
    expect(ids).toContain('near');
    expect(ids).not.toContain('far');
  });

  it('28c I1 on a route of 3 km or less an item or enemy beyond the circle is hidden, not pinned', () => {
    const plan = createMapPlan(shortRoute, { x: 0, z: -2600 }, SIZE);
    const item = (id: string, x: number, z: number): Entity => ({ id, kind: 'item', x, z, itemKind: 'toolbox' });
    const enemy: Entity = { id: 'enemy-1', kind: 'enemy', x: 0, z: -900 };
    const ids = mapScene(plan, [vehicle(-100), item('a', 0, -150), item('b', 0, -250), item('off', 3000, -100), enemy]).items.map((i) => i.entity.id);
    expect(ids).toEqual(['vehicle', 'a', 'b']);
  });
});

it('hides traffic beyond the ring and pins the restaurant to it', () => {
  const plan = createMapPlan([], { x: 0, z: 0 }, 200);
  const scene = mapScene(plan, [
    { id: 'vehicle', kind: 'vehicle', x: 0, z: 0 },
    { id: 'traffic-a', kind: 'traffic', x: 900, z: 0 },
    { id: 'restaurant', kind: 'restaurant', x: 900, z: 0 },
  ]);
  expect(scene.items.map((item) => item.entity.id)).toEqual(['vehicle', 'restaurant']);
  expect(scene.items[1]!.x).toBeLessThanOrEqual(197);
});
