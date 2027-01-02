import { INPUT_DEADZONE, TICK_DT, newWalkHome, stepWalkHome, walkView, type CharacterId, type InputFields, type StreetSideView, type WalkHomeState, type StreetInput, type WalkView } from '@lodgy/shared';

// The own walk home moved ahead of the views with the shared rules, so that a step is seen when it is pressed.

export interface WalkPredictor {
  record(seq: number, input: InputFields): void;
  correct(view: StreetSideView, ackSeq: number): void;
  pause(): void;
  // Null when the server's view is to be drawn as it is.
  view(alpha: number): WalkView | null;
}

const NONE: StreetInput = { move: 0, use: false, played: false };

export function createWalkPredictor(me: CharacterId): WalkPredictor {
  let pending: { seq: number; input: StreetInput }[] = [];
  let acked = NONE;
  let home: WalkHomeState | null = null;
  let before = 0;
  let pianist: WalkView['pianist'] = 'game';
  const step = (input: StreetInput) => {
    if (!home) return;
    before = home.friends[me]!.x;
    stepWalkHome(home, TICK_DT, { [me]: input });
  };
  return {
    record(seq, fields) {
      const input = { move: fields.moveX, use: fields.use === true || fields.interact === true, played: false };
      pending.push({ seq, input });
      step(input);
    },
    correct({ walk, idle }, ackSeq) {
      for (const sent of pending) if (sent.seq <= ackSeq) acked = sent.input;
      pending = pending.filter((sent) => sent.seq > ackSeq);
      if (walk.stage !== 'street') {
        home = null;
        return;
      }
      const { x, speed, facing, seated, doorX, left } = walk;
      pianist = walk.pianist;
      home = newWalkHome();
      home.left = left;
      home.lit = doorX !== null;
      home.friends[me] = { x, speed, facing, seated, doorX, idle, away: false, use: acked.use, held: seated && Math.abs(acked.move) > INPUT_DEADZONE, sincePlay: 0, riseIn: null };
      before = x;
      for (const sent of pending) step(sent.input);
    },
    pause() {
      pending = [];
      acked = NONE;
      home = null;
    },
    view(alpha) {
      const drawn = home && walkView(home, me);
      if (!drawn || drawn.stage !== 'street') return null;
      // Huu is not in a friend's own street, so only the server knows that he plays.
      return { ...drawn, pianist, x: before + (drawn.x - before) * alpha };
    },
  };
}
