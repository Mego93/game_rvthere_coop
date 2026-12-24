import type { HudModel } from './hudModel';
import { clampToCircle, clipRouteToWindow, isWindowed, routePathRuns, toMap, WINDOW_RADIUS, windowViewFor } from './minimap';
import type { MapView } from './minimap';

type HudEntity = HudModel['mapEntities'][number];
export type MapEntity = Omit<HudEntity, 'kind'> & { kind: HudEntity['kind'] | 'finish' };

// Metres from the middle to the ring on a route of 3 km or less.
export const NEAR_RADIUS = 200;

export interface MapPlan {
  windowed: boolean;
  route: readonly [number, number][];
  finish: { x: number; z: number };
  size: number;
}

export interface MapScene {
  view: MapView;
  path: string;
  items: { entity: MapEntity; x: number; y: number }[];
}

export function createMapPlan(route: readonly [number, number][], finish: { x: number; z: number }, size: number): MapPlan {
  return { windowed: isWindowed(route), route, finish, size };
}

// The player (seated: the vehicle) is in the middle, north up. A route over 3 km shows a wider window without checkpoints and pins
// only the finish to the edge; a shorter one pins friends, stops and checkpoints there. Items beyond the circle are hidden.
export function mapScene(plan: MapPlan, entities: readonly HudEntity[]): MapScene {
  const centre = entities.find((e) => e.kind === 'self') ?? entities.find((e) => e.kind === 'vehicle');
  const origin = centre ? { x: centre.x, z: centre.z } : { x: plan.route[0]?.[0] ?? 0, z: plan.route[0]?.[1] ?? 0 };
  const radius = plan.windowed ? WINDOW_RADIUS : NEAR_RADIUS;
  const view = windowViewFor(origin, plan.size, radius);
  const items: MapScene['items'] = [];
  for (const entity of entities) {
    if (plan.windowed && entity.kind === 'checkpoint') continue;
    const outside = Math.hypot(entity.x - origin.x, entity.z - origin.z) > radius;
    if (outside && (plan.windowed || entity.kind === 'item' || entity.kind === 'enemy' || entity.kind === 'traffic')) continue;
    const p = clampToCircle(view, toMap(view, entity.x, entity.z));
    items.push({ entity, x: p.x, y: p.y });
  }
  if (plan.windowed) {
    const pin = clampToCircle(view, toMap(view, plan.finish.x, plan.finish.z));
    items.push({ entity: { id: 'finish', kind: 'finish', x: plan.finish.x, z: plan.finish.z }, x: pin.x, y: pin.y });
  }
  return { view, path: routePathRuns(view, clipRouteToWindow(plan.route, origin, radius)), items };
}
