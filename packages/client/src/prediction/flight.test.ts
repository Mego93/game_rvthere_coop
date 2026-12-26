import RAPIER from '@dimforge/rapier3d-compat';
import {
  NEUTRAL_INPUT, TICK_DT, basketY, burn, createPredictor, createWorld, getCourse, getVehicleConfig, levelY, newFlight,
  predictedFrom, skyOf, stepFlight, takeBurner, vec3, type InputFields, type PlayerSnapshot, type Vec3, type WorldSnapshot,
} from '@lodgy/shared';
import { beforeAll, describe, expect, test } from 'vitest';
import { createReconciler } from './reconciler';

beforeAll(async () => {
  await RAPIER.init();
});

const SNAPSHOT_EVERY = 3;
const apart = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

interface Tick {
  predicted: { pos: Vec3; grounded: boolean; floor: number };
  server: { pos: Vec3; grounded: boolean };
}

// A rider at the second stop, seen by a page whose inputs and snapshots each take `delay` ticks.
function ride(delay: number) {
  const world = createWorld(RAPIER, { courseId: 'balloon', vehicleId: 'lodgy', story: true, harmless: true });
  world.addPlayer('p');
  const predictor = createPredictor(RAPIER, getCourse('balloon'), getVehicleConfig('lodgy'));
  const reconciler = createReconciler(predictor);
  const flight = newFlight({ missing: [], rand: () => 0 });
  Object.assign(flight, { started: true, part: 'stop2', stop: 1, level: 1, length: 90 });
  const me = (): PlayerSnapshot => world.snapshot().players[0]!;
  const step = (input: InputFields) => {
    world.setSky(skyOf(flight));
    world.step(new Map([['p', input]]));
    const at = me();
    for (const effect of stepFlight(flight, TICK_DT, [{ id: 'huu', pos: at.pos, grounded: at.grounded, health: 100 }])) {
      if (effect.kind === 'place') world.teleportPlayer('p', vec3(effect.pos.x, effect.pos.y + 0.02, effect.pos.z));
    }
  };
  for (let i = 0; i < 30; i++) step(NEUTRAL_INPUT);
  world.teleportPlayer('p', vec3(0, basketY(flight) + 0.02, 0));
  for (let i = 0; i < 30; i++) step(NEUTRAL_INPUT);

  const sent: InputFields[] = [NEUTRAL_INPUT];
  const snapshots = new Map<number, WorldSnapshot>();
  const predictions: Tick['predicted'][] = [];
  const served: Tick['server'][] = [];
  let shown = me().pos;
  let grounded = true;
  // The basket to the balloon beside it, then on to the deck of the one beyond.
  let leg = 0;
  const script = (n: number): InputFields => {
    // Walks about while the basket goes down and up, then takes a run.
    if (n < 620) return { ...NEUTRAL_INPUT, moveX: Math.floor(n / 25) % 2 === 0 ? 0.4 : -0.4 };
    const jump = grounded && ((leg === 0 && shown.x > 1.15) || (leg === 1 && shown.x > 7.8));
    if (jump) leg += 1;
    const running = leg === 2 ? shown.x < 12.2 : true;
    return { ...NEUTRAL_INPUT, yaw: -Math.PI / 2, moveY: running ? 1 : 0, sprint: running, jump };
  };
  for (let n = 1; n <= 900; n++) {
    if (n === 40) expect(takeBurner(flight, 'huu') && burn(flight, 'huu', -1)).toBe(true);
    if (n === 340) expect(burn(flight, 'huu', 1)).toBe(true);
    const arriving = snapshots.get(n - delay);
    if (arriving) {
      predictor.setSky(arriving.sky);
      reconciler.correct(predictedFrom(arriving.players[0]!), n - 2 * delay);
    }
    sent[n] = script(n);
    const state = reconciler.record(n, sent[n]!);
    if (state) {
      shown = state.pos;
      grounded = state.grounded;
      predictions[n] = { pos: state.pos, grounded: state.grounded, floor: predictor.floor(state)! };
    }
    // The server takes this tick's step with the input sent `delay` ticks ago.
    step(sent[n - delay] ?? NEUTRAL_INPUT);
    if (n % SNAPSHOT_EVERY === 0) snapshots.set(n, world.snapshot());
    if (n - delay > 0) served[n - delay] = { pos: me().pos, grounded: me().grounded };
  }
  predictor.dispose();
  world.dispose();
  return predictions.flatMap((predicted, n): Tick[] => (predicted && served[n] ? [{ predicted, server: served[n]! }] : []));
}

describe.each([['50 ms each way', 3], ['100 ms each way', 6]])('a rider with %s', (_name, delay) => {
  let ticks: Tick[] = [];
  beforeAll(() => {
    ticks = ride(delay);
  });

  test('is where the server has him through a burn down, a burn up, a jump to a balloon and one on to the next', () => {
    expect(ticks.length).toBeGreaterThan(750);
    expect(Math.max(...ticks.map((tick) => apart(tick.predicted.pos, tick.server.pos)))).toBeLessThan(0.05);
    const end = ticks.at(-1)!.server;
    expect(end.grounded).toBe(true);
    // On the far balloon's deck, past a second gap.
    expect(end.pos.x).toBeGreaterThan(12.1);
    expect(ticks.filter((tick) => !tick.predicted.grounded).length).toBeGreaterThan(60);
    expect(end.pos.y).toBeCloseTo(levelY(1), 1);
  });

  test('sees no step in the moving basket: his feet stay on its floor', () => {
    const riding = ticks.slice(0, 560);
    expect(Math.min(...riding.map((tick) => tick.predicted.floor))).toBe(0);
    expect(riding.every((tick) => tick.predicted.grounded)).toBe(true);
    expect(Math.max(...riding.map((tick) => Math.abs(tick.predicted.pos.y - tick.predicted.floor)))).toBeLessThan(0.05);
    for (let i = 1; i < riding.length; i++) expect(Math.abs(riding[i]!.predicted.pos.y - riding[i - 1]!.predicted.pos.y)).toBeLessThan(0.035);
  });
});
