import { createServer, type IncomingMessage } from 'node:http';
import { fileURLToPath } from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';
import { MAX_MESSAGE_BYTES, SOCKET_PATH, STORY_DAYS, newWeek, serialiseWeek, startGoals, CHARACTER_IDS, type World } from '@lodgy/shared';
import { WebSocketServer } from 'ws';
import { createReporter } from '../../packages/server/src/room/report';
import { createRoomServer } from '../../packages/server/src/room/server';
import { sendOrDrop } from '../../packages/server/src/node/listen';
import { serveStatic } from '../../packages/server/src/node/static';

// The real room layer and the built page, with two doors for the phone tests: the story week a room opens on, and moving a player.
const port = Number(process.env.PORT ?? 3101);
const clientDir = fileURLToPath(new URL('../../packages/client/dist', import.meta.url));
await RAPIER.init();
const clock = () => performance.now() / 1000;
const report = createReporter((error) => console.error(error), clock);

interface Seed { day: number; clock: number; done: string[] }
const seeds = new Map<string, Seed>();
function seededWeek({ day, clock, done }: Seed): string {
  const week = newWeek();
  week.day = day;
  for (let past = 1; past < day; past += 1) week.finishedDays.push(past);
  for (const friend of Object.values(week.friends)) friend.cash = 500;
  week.morning = JSON.parse(JSON.stringify({ ...week, morning: null })) as typeof week;
  week.clock = clock;
  week.goals = startGoals(STORY_DAYS[day]!, CHARACTER_IDS).map((goal) => (done.includes(goal.id) ? { id: goal.id, status: 'done' } : goal));
  return serialiseWeek(week);
}

const rooms = createRoomServer(
  {
    rapier: RAPIER,
    clock,
    random: Math.random,
    onError: (error, source) => report(source, error),
    timer: {
      every(seconds, fn) {
        const id = setInterval(fn, seconds * 1000);
        return () => clearInterval(id);
      },
    },
  },
  { createPerMinute: 1000, weekStore: { load: async (noun) => (seeds.has(noun) ? seededWeek(seeds.get(noun)!) : null), save: async () => {} } },
);

const body = async (request: IncomingMessage) => {
  let text = '';
  for await (const chunk of request) text += String(chunk);
  return JSON.parse(text || '{}') as Record<string, never>;
};

function act(world: World, order: { move?: { x: number; y: number; z: number }; car?: { x: number; y: number; z: number; yaw: number }; hurt?: number }) {
  const me = world.snapshot().players[0]!.playerId;
  if (order.move) world.teleportPlayer(me, order.move);
  if (order.car) world.parkVehicle({ pos: order.car, rot: { x: 0, y: Math.sin(order.car.yaw / 2), z: 0, w: Math.cos(order.car.yaw / 2) } });
  if (order.hurt) world.debugHurt(me, order.hurt);
}

const http = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith('/__phone/')) {
    serveStatic(clientDir, request, response, report).catch(() => response.destroy());
    return;
  }
  void (async () => {
    const reply = (status: number, value: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(value));
    };
    if (url.pathname === '/__phone/seed') {
      seeds.set(url.searchParams.get('room') ?? '', (await body(request)) as unknown as Seed);
      return reply(200, {});
    }
    const world = rooms.debugWorld(url.searchParams.get('room') ?? '');
    if (!world) return reply(404, { error: 'no world' });
    if (url.pathname === '/__phone/act') act(world, (await body(request)) as never);
    const { players, vehicle, sellers } = world.snapshot();
    reply(200, { course: world.course.id, me: players[0], vehicle, sellers, spots: world.course.spots ?? [], checkpoints: world.course.checkpoints.map((c) => c.spawn.pos), finish: world.course.finish.center, status: world.status() });
  })().catch((error: unknown) => {
    console.error(error);
    response.destroy();
  });
});
const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
http.on('upgrade', (request, socket, head) => {
  if (new URL(request.url ?? '/', 'http://localhost').pathname !== SOCKET_PATH) return void socket.destroy();
  sockets.handleUpgrade(request, socket, head, (ws) => {
    const handle = rooms.connect({ send: (data) => sendOrDrop(ws, data), close: () => ws.close() }, '127.0.0.1');
    ws.on('message', (data) => handle.message(String(data)));
    ws.on('close', () => handle.closed());
    ws.on('error', () => ws.terminate());
  });
});
http.listen(port, () => console.log(`Phone test server on ${port}`));
