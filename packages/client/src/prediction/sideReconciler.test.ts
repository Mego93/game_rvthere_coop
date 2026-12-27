import RAPIER from '@dimforge/rapier3d-compat';
import { NEUTRAL_INPUT, SNAPSHOT_EVERY_TICKS, TICK_DT, createLanePredictor, createLaneWorld, laneInputOf, trolleyView, type CharacterId, type InputFields, type TrolleyView } from '@lodgy/shared';
import { beforeAll, describe, expect, test } from 'vitest';
import { createSideReconciler } from './sideReconciler';

beforeAll(async () => {
  await RAPIER.init();
});

type Script = (tick: number) => Partial<InputFields>;
const seconds = (s: number) => Math.round(s / TICK_DT);

// The server steps each input `delay` ticks after the client predicted it, and its snapshots take as long to come back.
function play(delay: number, ticks: number, script: Script, present: CharacterId[] = ['luiz', 'huu']) {
  const server = createLaneWorld(RAPIER, { seed: 1, present });
  const predictor = createLanePredictor(RAPIER);
  const client = createSideReconciler(predictor);
  const inputs: InputFields[] = [];
  const predicted: ({ x: number; y: number; trolleyX: number | null } | null)[] = [];
  const mail: { at: number; view: TrolleyView; ack: number }[] = [];
  const out = { worst: 0, worstTrolley: 0, holding: 0, server, predictor };
  client.correct(trolleyView(server, 'huu'), 'huu', 0);
  for (let n = 1; n <= ticks; n++) {
    while (mail.length > 0 && mail[0]!.at <= n) {
      const next = mail.shift()!;
      client.correct(next.view, 'huu', next.ack);
    }
    inputs[n] = { ...NEUTRAL_INPUT, ...script(n) };
    client.record(n, inputs[n]!);
    const drawn = client.view(0, 1);
    // The smoothing offset is for the eye; what is measured is the prediction itself.
    predicted[n] = drawn && { x: client.state()!.pos.x, y: client.state()!.pos.y, trolleyX: drawn.trolleyX };
    const done = n - delay;
    if (done < 1) continue;
    server.step({ huu: laneInputOf(inputs[done]!) });
    const me = server.friend('huu')!;
    const guess = predicted[done]!;
    out.worst = Math.max(out.worst, Math.hypot(guess.x - me.x, guess.y - me.y));
    if (guess.trolleyX !== null && server.run.pushers.includes('huu')) {
      out.holding += 1;
      out.worstTrolley = Math.max(out.worstTrolley, Math.abs(guess.trolleyX - server.run.trolley.x));
    }
    if (done % SNAPSHOT_EVERY_TICKS === 0) mail.push({ at: n + delay, view: JSON.parse(JSON.stringify(trolleyView(server, 'huu'))) as TrolleyView, ack: done });
  }
  return out;
}

const close = (out: ReturnType<typeof play>) => {
  out.server.dispose();
  out.predictor.dispose();
};

describe.each([
  ['50 ms', 3],
  ['100 ms', 6],
])('own movement with %s of delay each way', (_name, delay) => {
  test('walking, running, crouching and jumping stay within 5 cm of the server', () => {
    const out = play(delay, seconds(8), (n) => {
      const s = n * TICK_DT;
      if (s < 1.5) return { moveX: -1 };
      if (s < 2.5) return { moveX: -1, sprint: true };
      if (s < 3) return { moveX: -1, jump: true };
      if (s < 4) return { moveX: -1, crouch: true };
      if (s < 4.5) return {};
      if (s < 4.6) return { jump: true };
      // Back to the trolley and against it.
      return { moveX: 1, sprint: s > 5.5 };
    });
    expect(out.worst).toBeLessThan(0.05);
    close(out);
  });

  test('pushing alone moves him and the trolley at once, within 5 cm, and a jump lets go', () => {
    const out = play(delay, seconds(7), (n) => {
      const s = n * TICK_DT;
      if (s < 0.5) return {};
      if (s < 0.6) return { use: true };
      if (s < 1.5) return {};
      if (s < 4) return { moveX: 1 };
      if (s < 4.5) return { moveX: -1 };
      if (s < 4.6) return { jump: true };
      return { moveX: -1 };
    });
    expect(out.holding).toBeGreaterThan(seconds(2));
    expect(out.worst).toBeLessThan(0.05);
    expect(out.worstTrolley).toBeLessThan(0.05);
    expect(out.server.run.pushers).toEqual([]);
    close(out);
  });
});

test('Luiz has nothing to predict, and a pause forgets what was sent', () => {
  const world = createLaneWorld(RAPIER, { seed: 1, present: ['luiz', 'huu'] });
  const predictor = createLanePredictor(RAPIER);
  const client = createSideReconciler(predictor);
  client.correct(trolleyView(world, 'luiz'), 'luiz', 0);
  client.record(1, NEUTRAL_INPUT);
  expect(client.view(0, 1)).toBeNull();
  client.correct(trolleyView(world, 'huu'), 'huu', 1);
  expect(client.view(0, 1)!.pos.x).toBeCloseTo(world.friend('huu')!.x, 1);
  client.reset();
  expect(client.view(0, 1)).toBeNull();
  world.dispose();
  predictor.dispose();
});
