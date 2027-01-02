import type { CharacterId } from '../../characters';
import type { InputFields } from '../../protocol';
import type { WalkState } from '../../walk';
import { LANE_PLATFORMS } from './lane';
import type { LaneFriend, LaneWorld } from './laneWorld';
import { runView, type RunView } from './run';
import type { LaneInput } from './sideWalk';
import { clamp } from '../../math';

// What of the run goes over the network.

export interface LaneFigure {
  id: CharacterId;
  x: number;
  y: number;
  yaw: number;
  vy: number;
  grounded: boolean;
  stance: 'stand' | 'crouch' | 'slide';
  // On one of the higher ways, or jumping from it.
  deep: boolean;
}

// All a friend's game needs to walk him on from here.
export interface LaneOwn extends WalkState {
  yaw: number;
  // Which of LANE_PLATFORMS he stands on, or null for the floor.
  platform: number | null;
  // Whether use was held at the server's last tick, so that a replay sees the same presses.
  use: boolean;
}

export interface TrolleyView {
  kind: 'trolley';
  // Everyone in the game, Luiz's player included.
  present: CharacterId[];
  run: RunView;
  // Those on foot.
  friends: LaneFigure[];
  // The viewer's own walk; absent for Luiz.
  me?: LaneOwn;
}

export const laneInputOf = (input: InputFields): LaneInput => ({
  move: Number.isFinite(input.moveX) ? clamp(input.moveX, -1, 1) : 0,
  jump: input.jump,
  crouch: input.crouch === true,
  sprint: input.sprint === true,
  use: input.use || input.interact,
});

export const laneFigure = (f: LaneFriend): LaneFigure => ({
  id: f.id, x: f.x, y: f.y, yaw: f.yaw, vy: f.vy, grounded: f.grounded, stance: f.slideTicks > 0 ? 'slide' : f.crouched ? 'crouch' : 'stand', deep: f.platform !== null,
});

export const laneOwn = (f: LaneFriend, use: boolean): LaneOwn => ({
  pos: f.pos, walk: f.walk, carry: f.carry, vy: f.vy, grounded: f.grounded, crouched: f.crouched, slideTicks: f.slideTicks, slideCooldown: f.slideCooldown, slideAir: f.slideAir, slideDir: f.slideDir, launch: f.launch,
  yaw: f.yaw, platform: f.platform === null ? null : LANE_PLATFORMS.indexOf(f.platform), use,
});

// A copy with every number to 0.01.
export const rounded = <T>(value: T): T => JSON.parse(JSON.stringify(value, (_key, entry) => (typeof entry === 'number' ? Math.round(entry * 100) / 100 : entry))) as T;

export function trolleyView(world: LaneWorld, viewer: CharacterId): TrolleyView {
  const me = world.friend(viewer);
  return {
    ...rounded<TrolleyView>({
    kind: 'trolley',
    present: [...world.present()],
    run: runView(world.run),
    friends: world.friends().map(laneFigure),
    }),
    // His own walk goes as it is: a replay has to start from the very numbers the server has.
    ...(me ? { me: laneOwn(me, world.held(viewer).use) } : {}),
  };
}
