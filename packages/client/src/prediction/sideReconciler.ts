import { PUSHER_BACK, copyLanePredicted, lanePredictedFrom, type CharacterId, type InputFields, type LanePredicted, type LanePredictor, type TrolleyView, type Vec3 } from '@lodgy/shared';
import { createReconciler } from './reconciler';

export interface SideDrawn {
  pos: Vec3;
  yaw: number;
  vy: number;
  grounded: boolean;
  crouched: boolean;
  sliding: boolean;
  snapped: boolean;
  // Which of LANE_PLATFORMS he is on, or null.
  platform: number | null;
  // On the handle.
  holding: boolean;
  // Where the trolley is to be drawn while he pushes it alone; null otherwise, when it is the server's.
  trolleyX: number | null;
}

export interface SideReconciler {
  // The input just sent; predicts one tick with it.
  record(seq: number, input: InputFields): void;
  // A side snapshot arrived.
  correct(view: TrolleyView, me: CharacterId, ackSeq: number): void;
  // What to draw for the own friend, or null with nothing to predict (Luiz, or before a snapshot).
  view(dt: number, alpha: number): SideDrawn | null;
  state(): LanePredicted | null;
  // A pause, or the stage is left.
  reset(): void;
}

export function createSideReconciler(predictor: LanePredictor): SideReconciler {
  const inner = createReconciler<LanePredicted>(predictor, copyLanePredicted);
  return {
    record: (seq, input) => void inner.record(seq, input),
    correct(view, me, ackSeq) {
      const server = lanePredictedFrom(view, me);
      if (!server) return inner.suspend();
      predictor.see(view, me);
      inner.correct(server, ackSeq);
    },
    view(dt, alpha) {
      const drawn = inner.view(dt, alpha);
      const now = inner.state();
      if (!drawn || !now) return null;
      const { pos, snapped, crouched, sliding } = drawn;
      return { pos, snapped, crouched, sliding, yaw: now.yaw, vy: now.vy, grounded: now.grounded, platform: now.platform, holding: now.holding, trolleyX: now.holding && now.trolley ? pos.x + PUSHER_BACK : null };
    },
    state: () => inner.state(),
    reset: () => inner.reset(),
  };
}
