import { TICK_DT, stepWalkHome, walkView, type CharacterId, type InputFields, type StreetSideView, type WalkHome, type WalkView } from '@lodgy/shared';

// The own walk home moved ahead of the views with the shared rules, so that a step is seen when it is pressed.

export interface WalkPredictor {
  record(seq: number, input: InputFields): void;
  correct(view: StreetSideView, ackSeq: number): void;
  pause(): void;
  // Null when the server's view is to be drawn as it is.
  view(alpha: number): WalkView | null;
}

export function createWalkPredictor(me: CharacterId): WalkPredictor {
  let pending: { seq: number; move: number }[] = [];
  let home: WalkHome | null = null;
  let before = 0;
  // The view's time in the street, which the replay starts from.
  let since = 0;
  const step = (move: number) => {
    if (!home) return;
    before = home.walkers[me]!.x;
    stepWalkHome(home, TICK_DT, { [me]: move });
  };
  return {
    record(seq, input) {
      pending.push({ seq, move: input.moveX });
      step(input.moveX);
    },
    correct({ walk, idle }, ackSeq) {
      pending = pending.filter((sent) => sent.seq > ackSeq);
      if (walk.phase !== 'street') {
        home = null;
        return;
      }
      const { x, speed, facing, door, left } = walk;
      // While somebody is still on the train the street has no end.
      home = { clock: 0, riding: left === null ? [me] : [], walkers: { [me]: { id: me, x, speed, facing, door, idle } }, endAt: left, seed: walk.seed };
      before = x;
      since = walk.phaseSeconds;
      for (const sent of pending) step(sent.move);
    },
    pause() {
      pending = [];
      home = null;
    },
    view(alpha) {
      const drawn = home && walkView(home, me);
      if (!drawn || drawn.phase !== 'street') return null;
      return { ...drawn, x: before + (drawn.x - before) * alpha, phaseSeconds: since + home!.clock };
    },
  };
}
