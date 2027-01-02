import { TICK_DT, newWalkHome, stepWalkHome, walkView, type CharacterId, type InputFields, type StreetSideView, type WalkHomeState, type WalkView } from '@lodgy/shared';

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
  let home: WalkHomeState | null = null;
  // What the server last said, which also tells of Huu.
  let told: WalkView | null = null;
  let before = 0;
  // Sitting down is the server's to say.
  const step = (move: number) => {
    if (!home) return;
    before = home.friends[me]!.x;
    stepWalkHome(home, TICK_DT, { [me]: { move, use: false, played: false } });
  };
  return {
    record(seq, input) {
      pending.push({ seq, move: input.moveX });
      step(input.moveX);
    },
    correct({ walk, idle }, ackSeq) {
      pending = pending.filter((sent) => sent.seq > ackSeq);
      if (walk.stage !== 'street' || walk.seated) {
        home = null;
        return;
      }
      told = walk;
      const { x, speed, facing, doorX, left } = walk;
      home = { ...newWalkHome(), left, lit: doorX !== null, friends: { [me]: { x, speed, facing, doorX, idle, seated: false, away: false, use: false, held: false, sincePlay: 0, riseIn: null } } };
      before = x;
      for (const sent of pending) step(sent.move);
    },
    pause() {
      pending = [];
      home = null;
    },
    view(alpha) {
      const drawn = home && walkView(home, me);
      if (!drawn || drawn.stage !== 'street') return null;
      return { ...drawn, pianist: told!.pianist, x: before + (drawn.x - before) * alpha };
    },
  };
}
