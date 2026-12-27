import type { CharacterId } from '../../characters';
import { TICK_DT } from '../../constants';
import { PLAYER_RADIUS } from '../../constants';
import { vec3 } from '../../math';
import type { PredictedState } from '../../predictor';
import type { InputFields } from '../../protocol';
import type { Rapier } from '../../rapier';
import { LANE_OBSTACLES, LANE_PLATFORMS, floorAt } from './lane';
import { createLaneWorld, type LaneFriend } from './laneWorld';
import { pressElsewhere, pushTrolley, pusherX, takesHandle } from './run';
import { laneInputOf, type TrolleyView } from './view';

// A friend's own walk on the lane, ahead of the server, with the lane's own step and solids.

export interface LanePredicted extends PredictedState {
  yaw: number;
  platform: number | null;
  // Whether use was held at the last tick.
  use: boolean;
  // On the handle.
  holding: boolean;
  // The trolley while it is his to move on: pushed by him alone, or rolling on with no hands on it.
  trolley: { x: number; speed: number } | null;
}

export const copyLanePredicted = (s: LanePredicted): LanePredicted => ({
  ...s,
  pos: { ...s.pos }, walk: { ...s.walk }, carry: { ...s.carry }, slideDir: { ...s.slideDir }, trolley: s.trolley && { ...s.trolley },
});

// The viewer's own state in a snapshot; null for Luiz.
export function lanePredictedFrom(view: TrolleyView, me: CharacterId): LanePredicted | null {
  if (!view.me) return null;
  const holding = view.run.pushers.includes(me);
  return copyLanePredicted({
    ...view.me,
    treedent: 0, carrying: false, holdsProp: false,
    holding,
    trolley: (holding && view.run.pushers.length === 1) || (view.run.pushers.length === 0 && view.run.speed !== 0) ? { x: view.run.x, speed: view.run.speed } : null,
  });
}

export interface LanePredictor {
  // Stands the solids where the latest snapshot has them.
  see(view: TrolleyView, me: CharacterId): void;
  stepPlayer(state: LanePredicted, input: InputFields, previous: { jump: boolean; crouch: boolean }): LanePredicted;
  floor(): null;
  dispose(): void;
}

export function createLanePredictor(rapier: Rapier): LanePredictor {
  const world = createLaneWorld(rapier, { seed: 0, present: [] });
  const { run } = world;
  let latest: TrolleyView | null = null;
  let id: CharacterId = 'huu';

  return {
    see(view, me) {
      latest = view;
      id = me;
      run.trolley = { x: view.run.x, speed: view.run.speed };
      run.tipped = view.run.tipped ? 1 : 0;
      run.inside = view.run.inside ? 1 : 0;
      run.staff = view.run.staff;
      run.urgent = view.run.toilet !== null && !view.run.inside;
      run.carrying = { ...view.run.carrying };
      for (const o of LANE_OBSTACLES) run.obstacles[o.id]!.open = view.run.open.includes(o.id);
      for (const [name, x] of Object.entries(view.run.cases)) {
        run.cases[name]!.x = x;
        run.cases[name]!.rolling = false;
      }
      world.refresh();
    },
    stepPlayer(state, fields, previous) {
      const input = laneInputOf(fields);
      const next = copyLanePredicted(state);
      next.use = input.use;
      const friend: LaneFriend = { ...copyLanePredicted(state), id, x: state.pos.x, y: state.pos.y, z: 0, platform: state.platform === null ? null : LANE_PLATFORMS[state.platform] ?? null };
      if (state.holding) {
        // A jump or a second press lets go; he walks from the next tick.
        if ((input.jump && !previous.jump) || (input.use && !state.use)) {
          next.holding = false;
          return next;
        }
        // Before the server says so he is the only one.
        const pushers = latest!.run.pushers.includes(id) ? latest!.run.pushers : [id];
        const place = Math.max(0, pushers.indexOf(id));
        if (next.trolley) {
          run.trolley = next.trolley;
          run.pushers = [id];
          const { furthest } = pushTrolley(run, TICK_DT, { present: [id], luiz: null, friends: [{ id, x: state.pos.x, y: state.pos.y, move: input.move, use: input.use, usePressed: false, letGo: false }] });
          if (run.trolley.speed > 0 && run.trolley.x >= furthest) run.trolley.speed = 0;
          next.trolley = { ...run.trolley };
        } else {
          run.trolley = { x: latest!.run.x, speed: latest!.run.speed };
        }
        const x = Math.max(PLAYER_RADIUS, pusherX(run, next.trolley ? 0 : place));
        Object.assign(next, { pos: vec3(x, floorAt(x), 0), walk: { x: run.trolley.speed, z: 0 }, carry: { x: 0, z: 0 }, vy: 0, grounded: true, crouched: false, slideTicks: 0, platform: null, yaw: -Math.PI / 2 });
        return next;
      }
      if (next.trolley) {
        // It rolls on until it stands.
        run.trolley = { ...next.trolley };
        run.pushers = [];
        pushTrolley(run, TICK_DT, { present: [id], luiz: null, friends: [] });
        next.trolley = run.trolley.speed === 0 ? null : { ...run.trolley };
        world.refresh();
      }
      world.walkAlone(friend, input, previous);
      const { id: _id, x: _x, y: _y, z: _z, platform, ...walked } = friend;
      const walking = { ...next, ...walked, use: input.use, platform: platform ? LANE_PLATFORMS.indexOf(platform) : null };
      // Taking the handle when nobody holds it: from the next tick the trolley is his.
      run.trolley = next.trolley ? { ...next.trolley } : { x: latest!.run.x, speed: latest!.run.speed };
      const at = { id, x: walking.pos.x, y: walking.pos.y };
      if (input.use && !state.use && latest!.run.pushers.length === 0 && !pressElsewhere(run, at) && takesHandle(run, at)) {
        const x = Math.max(PLAYER_RADIUS, pusherX(run, 0));
        return { ...walking, pos: vec3(x, floorAt(x), 0), walk: { x: run.trolley.speed, z: 0 }, holding: true, trolley: { ...run.trolley } };
      }
      return walking;
    },
    floor: () => null,
    dispose: () => world.dispose(),
  };
}
