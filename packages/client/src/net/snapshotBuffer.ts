import {
  CLOCK_OFFSET_SMOOTHING,
  INTERPOLATION_DELAY,
  SNAPSHOT_BUFFER_SIZE,
  TICK_DT,
  lerp,
  nlerp,
  type AnimalSnapshot,
  type CableSnapshot,
  type EnemySnapshot,
  type PlayerSnapshot,
  type PropSnapshot,
  type SellerSnapshot,
  type SnapshotMessage,
  type VehicleState,
  type CharacterId,
  type TrafficSnapshot,
  type GolfSnapshot,
  type Vec3,
  type WorldSnapshot,
} from '@lodgy/shared';

export interface SnapshotBuffer {
  // Stores a snapshot received at local time `receivedAt` (seconds). Snapshots older than the newest are ignored.
  push(snapshot: SnapshotMessage, receivedAt: number): void;
  // A pause: the server's clock stands still, so the newest snapshot is shown and the clock offset is measured afresh after it.
  hold(on: boolean): void;
  // The world as it was INTERPOLATION_DELAY before local time `now`, or null before any snapshot.
  sample(now: number): { vehicle: VehicleState; players: PlayerSnapshot[]; props: PropSnapshot[]; animals: AnimalSnapshot[]; enemies: EnemySnapshot[]; sellers: SellerSnapshot[]; cable: CableSnapshot; traffic: TrafficSnapshot[] } | null;
  // The tick of the newest snapshot, or 0 before any.
  latestTick(): number;
  // Every prop as of the newest snapshot, partial snapshots merged in.
  latestProps(): PropSnapshot[];
  // The cable as of the newest snapshot, or null before any.
  latestCable(): CableSnapshot | null;
  // The run's clock and counters as of the newest snapshot, or null before any.
  latestStatus(): RunStatus | null;
  // The ids of the coins still on the course as of the newest snapshot; empty before any.
  latestCoinsLeft(): string[];
  // The friends nobody plays as of the newest snapshot (story mode); empty before any and outside the villa.
  latestAbsent(): CharacterId[];
  // PrimeGolf as of the newest snapshot (a copy); null outside a golf game.
  latestGolf(): GolfSnapshot | null;
  // The golf ball as it was INTERPOLATION_DELAY before local time `now`, or null when there is none.
  golfBall(now: number): Vec3 | null;
}

export interface RunStatus {
  elapsed: number;
  checkpoint: number;
  checkpointCount: number;
  restarts: number;
  respawns: number;
  won: boolean;
  wallet: number;
  coinsCollected: number;
  coinsTotal: number;
  assisted: boolean;
}

function blend(a: VehicleState, b: VehicleState, t: number): VehicleState {
  return {
    pos: lerp(a.pos, b.pos, t),
    rot: nlerp(a.rot, b.rot, t),
    linvel: lerp(a.linvel, b.linvel, t),
    throttle: b.throttle,
    steer: b.steer,
    fuel: b.fuel,
    health: b.health,
    ...(b.resetReady ? { resetReady: true } : {}),
  };
}

const copyVec = (v: { x: number; y: number; z: number }) => ({ x: v.x, y: v.y, z: v.z });

function copyPlayer(p: PlayerSnapshot): PlayerSnapshot {
  return {
    playerId: p.playerId,
    pos: copyVec(p.pos),
    yaw: p.yaw,
    seat: p.seat,
    hands: p.hands,
    ground: p.ground && { bodyId: p.ground.bodyId, localPos: copyVec(p.ground.localPos) },
    walk: { x: p.walk.x, z: p.walk.z },
    carry: { x: p.carry.x, z: p.carry.z },
    vy: p.vy,
    grounded: p.grounded,
    inventory: [p.inventory[0], p.inventory[1], p.inventory[2]],
    slot: p.slot,
    hold: p.hold && { action: p.hold.action, targetId: p.hold.targetId, progress: p.hold.progress },
    health: p.health,
    downed: p.downed,
    ...(p.treedent === undefined ? {} : { treedent: p.treedent }),
    ...(p.koke === undefined ? {} : { koke: p.koke }),
    ...(p.shield === undefined ? {} : { shield: p.shield }),
    ...(p.gun ? { gun: true as const } : {}),
    ...(p.ammo === undefined ? {} : { ammo: p.ammo }),
    ...(p.flying ? { flying: true as const } : {}),
    ...(p.pinned ? { pinned: true as const } : {}),
    ...(p.stance === undefined ? {} : { stance: p.stance }),
    ...(p.slide === undefined ? {} : { slide: { ...p.slide } }),
  };
}

function copyVehicle(v: VehicleState): VehicleState {
  return { pos: copyVec(v.pos), rot: { ...v.rot }, linvel: copyVec(v.linvel), throttle: v.throttle, steer: v.steer, fuel: v.fuel, health: v.health, ...(v.resetReady ? { resetReady: true } : {}) };
}

const copyProp = (p: PropSnapshot): PropSnapshot => ({ id: p.id, kind: p.kind, pos: copyVec(p.pos), rot: { ...p.rot } });

const copyAnimal = (a: AnimalSnapshot): AnimalSnapshot => ({ id: a.id, kind: a.kind, x: a.x, y: a.y, z: a.z, yaw: a.yaw, ...(a.hit ? { hit: true as const } : {}) });

const copyEnemy = (e: EnemySnapshot): EnemySnapshot => ({ id: e.id, x: e.x, y: e.y, z: e.z, yaw: e.yaw, state: e.state });

const copySeller = (s: SellerSnapshot): SellerSnapshot => ({ ...s });

// The shorter way round, so a turn across +-pi does not spin the long way.
function blendYaw(from: number, to: number, t: number): number {
  const yaw = from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
  return yaw > Math.PI ? yaw - 2 * Math.PI : yaw <= -Math.PI ? yaw + 2 * Math.PI : yaw;
}

function blendAnimals(from: readonly AnimalSnapshot[] | undefined, to: readonly AnimalSnapshot[] | undefined, t: number): AnimalSnapshot[] {
  const before = new Map((from ?? []).map((a) => [a.id, a]));
  return (to ?? []).map((a) => {
    const prev = before.get(a.id);
    if (!prev) return copyAnimal(a);
    return { ...copyAnimal(a), x: prev.x + (a.x - prev.x) * t, y: prev.y + (a.y - prev.y) * t, z: prev.z + (a.z - prev.z) * t, yaw: blendYaw(prev.yaw, a.yaw, t) };
  });
}

function blendEnemies(from: readonly EnemySnapshot[] | undefined, to: readonly EnemySnapshot[] | undefined, t: number): EnemySnapshot[] {
  const before = new Map((from ?? []).map((e) => [e.id, e]));
  return (to ?? []).map((e) => {
    const prev = before.get(e.id);
    if (!prev) return copyEnemy(e);
    return { ...copyEnemy(e), x: prev.x + (e.x - prev.x) * t, y: prev.y + (e.y - prev.y) * t, z: prev.z + (e.z - prev.z) * t, yaw: blendYaw(prev.yaw, e.yaw, t) };
  });
}

function blendSellers(from: readonly SellerSnapshot[] | undefined, to: readonly SellerSnapshot[] | undefined, t: number): SellerSnapshot[] {
  const before = new Map((from ?? []).map((s) => [s.id, s]));
  return (to ?? []).map((s) => {
    const prev = before.get(s.id);
    if (!prev) return copySeller(s);
    return { ...s, x: prev.x + (s.x - prev.x) * t, y: prev.y + (s.y - prev.y) * t, z: prev.z + (s.z - prev.z) * t, yaw: blendYaw(prev.yaw, s.yaw, t) };
  });
}

const copyCable = (c: CableSnapshot): CableSnapshot => ({
  state: c.state,
  holderId: c.holderId,
  anchorId: c.anchorId,
  hookPos: copyVec(c.hookPos),
  length: c.length,
  reel: c.reel,
});

// Across a state change the hook jumps (a stow, a drop), so the newer one is taken whole.
function blendCable(a: CableSnapshot, b: CableSnapshot, t: number): CableSnapshot {
  if (a.state !== b.state) return copyCable(b);
  return { ...copyCable(b), hookPos: lerp(a.hookPos, b.hookPos, t), length: a.length + (b.length - a.length) * t };
}

// Far vehicles are told of twice a second: each keeps its own last words.
const TRAFFIC_SAMPLES = 6;
// s that a vehicle is carried on past its last word, and a silence longer than which means it stood still.
const TRAFFIC_COAST = 0.5;
const TRAFFIC_STILL = 0.6;
// m: further than any vehicle drives between two words, so it was taken away and put elsewhere.
const TRAFFIC_JUMP = 20;

type TrafficTrack = { time: number; at: TrafficSnapshot }[];

function trafficAt(track: TrafficTrack, time: number): TrafficSnapshot {
  const last = track[track.length - 1]!;
  if (time >= last.time) {
    const ahead = Math.min(time - last.time, TRAFFIC_COAST) * last.at.speed;
    return { ...last.at, x: last.at.x - Math.sin(last.at.yaw) * ahead, z: last.at.z - Math.cos(last.at.yaw) * ahead };
  }
  let index = track.length - 2;
  while (index >= 0 && track[index]!.time > time) index -= 1;
  if (index < 0) return { ...track[0]!.at };
  const from = track[index]!;
  const to = track[index + 1]!;
  if (Math.hypot(to.at.x - from.at.x, to.at.z - from.at.z) > TRAFFIC_JUMP) return { ...to.at };
  const t = (time - from.time) / (to.time - from.time);
  return { ...to.at, x: from.at.x + (to.at.x - from.at.x) * t, y: from.at.y + (to.at.y - from.at.y) * t, z: from.at.z + (to.at.z - from.at.z) * t, yaw: blendYaw(from.at.yaw, to.at.yaw, t) };
}

const copyWorld = (w: WorldSnapshot) => ({
  vehicle: copyVehicle(w.vehicle),
  players: w.players.map(copyPlayer),
  props: w.props.map(copyProp),
  animals: (w.animals ?? []).map(copyAnimal),
  enemies: (w.enemies ?? []).map(copyEnemy),
  sellers: (w.sellers ?? []).map(copySeller),
  cable: copyCable(w.cable),
});

function blendProps(from: readonly PropSnapshot[], to: readonly PropSnapshot[], t: number): PropSnapshot[] {
  const before = new Map(from.map((p) => [p.id, p]));
  return to.map((p) => {
    const a = before.get(p.id);
    return a ? { ...copyProp(p), pos: lerp(a.pos, p.pos, t), rot: nlerp(a.rot, p.rot, t) } : copyProp(p);
  });
}

function blendPlayer(a: PlayerSnapshot | undefined, b: PlayerSnapshot, t: number): PlayerSnapshot {
  if (!a) return copyPlayer(b);
  return { ...copyPlayer(b), pos: lerp(a.pos, b.pos, t), yaw: blendYaw(a.yaw, b.yaw, t) };
}

export function createSnapshotBuffer(): SnapshotBuffer {
  // Oldest first. `time` is the server's clock at the snapshot's tick.
  const entries: { time: number; snapshot: WorldSnapshot & { absent?: CharacterId[] } }[] = [];
  // Server clock minus local clock, as estimated from arrival times.
  let offset: number | null = null;
  // Every prop as last told: a full snapshot replaces it, a partial one updates the props it lists.
  let propMap = new Map<string, PropSnapshot>();
  // Sellers likewise: a partial snapshot lists only those with news.
  let sellerMap = new Map<string, SellerSnapshot>();
  const tracks = new Map<string, TrafficTrack>();
  const trafficNow = (time: number): TrafficSnapshot[] => [...tracks.values()].map((track) => trafficAt(track, time));

  let held = false;
  let stale = false;

  return {
    hold(on) {
      if (held && !on) stale = true;
      held = on;
    },
    push(snapshot, receivedAt) {
      const time = snapshot.tick * TICK_DT;
      const newest = entries[entries.length - 1];
      if (newest && time <= newest.time) return;
      if (snapshot.full) propMap = new Map();
      for (const prop of snapshot.props) propMap.set(prop.id, copyProp(prop));
      if (snapshot.full) sellerMap = new Map();
      for (const seller of snapshot.sellers ?? []) sellerMap.set(seller.id, copySeller(seller));
      // The server tells a vehicle only when it has news, so silence means it is where it was; a full snapshot lists all there are.
      if (snapshot.full) {
        const listed = new Set((snapshot.traffic ?? []).map((vehicle) => vehicle.id));
        for (const id of tracks.keys()) if (!listed.has(id)) tracks.delete(id);
      }
      for (const vehicle of snapshot.traffic ?? []) {
        const track = tracks.get(vehicle.id) ?? [];
        const last = track[track.length - 1];
        if (last && time - last.time > TRAFFIC_STILL && newest) track.push({ time: newest.time, at: last.at });
        track.push({ time, at: { ...vehicle } });
        while (track.length > TRAFFIC_SAMPLES) track.shift();
        tracks.set(vehicle.id, track);
      }
      if (stale && !held) {
        offset = null;
        stale = false;
      }
      if (stale && !held) {
        offset = null;
        stale = false;
      }
      const measured = time - receivedAt;
      // A snapshot that arrives early shows the true offset at once; late ones only nudge it,
      // so one delayed packet does not move the clock but a lasting change is followed.
      offset = offset === null || measured > offset ? measured : offset + (measured - offset) * CLOCK_OFFSET_SMOOTHING;
      entries.push({ time, snapshot: { ...snapshot, props: [...propMap.values()].map(copyProp), sellers: [...sellerMap.values()] } });
      if (entries.length > SNAPSHOT_BUFFER_SIZE) entries.shift();
    },
    sample(now) {
      const first = entries[0];
      const last = entries[entries.length - 1];
      if (!first || !last || offset === null) return null;
      // Paused, and until the first snapshot after it, the world stands as last told.
      if (held || stale) return { ...copyWorld(last.snapshot), traffic: trafficNow(last.time) };
      const time = now + offset - INTERPOLATION_DELAY;
      const traffic = trafficNow(time);
      if (time <= first.time) return { ...copyWorld(first.snapshot), traffic };
      // Past the newest snapshot there is nothing to blend toward; it is shown as it is, with no guessing ahead.
      if (time >= last.time) return { ...copyWorld(last.snapshot), traffic };
      let index = entries.length - 2;
      while (entries[index]!.time > time) index -= 1;
      const from = entries[index]!;
      const to = entries[index + 1]!;
      const t = (time - from.time) / (to.time - from.time);
      const before = new Map(from.snapshot.players.map((p) => [p.playerId, p]));
      return {
        vehicle: blend(from.snapshot.vehicle, to.snapshot.vehicle, t),
        players: to.snapshot.players.map((p) => blendPlayer(before.get(p.playerId), p, t)),
        props: blendProps(from.snapshot.props, to.snapshot.props, t),
        animals: blendAnimals(from.snapshot.animals, to.snapshot.animals, t),
        enemies: blendEnemies(from.snapshot.enemies, to.snapshot.enemies, t),
        sellers: blendSellers(from.snapshot.sellers, to.snapshot.sellers, t),
        cable: blendCable(from.snapshot.cable, to.snapshot.cable, t),
        traffic,
      };
    },
    latestTick: () => entries[entries.length - 1]?.snapshot.tick ?? 0,
    latestCable() {
      const newest = entries[entries.length - 1];
      return newest ? copyCable(newest.snapshot.cable) : null;
    },
    latestStatus() {
      const newest = entries[entries.length - 1]?.snapshot;
      if (!newest) return null;
      const { elapsed, checkpoint, checkpointCount, restarts, respawns, won, wallet, coinsCollected, coinsTotal, assisted } = newest;
      return { elapsed, checkpoint, checkpointCount, restarts, respawns, won, wallet, coinsCollected, coinsTotal, assisted };
    },
    latestCoinsLeft: () => [...(entries[entries.length - 1]?.snapshot.coinsLeft ?? [])],
    latestAbsent: () => [...(entries[entries.length - 1]?.snapshot.absent ?? [])],
    latestGolf() {
      const golf = entries[entries.length - 1]?.snapshot.golf;
      return golf ? { turn: golf.turn, ball: golf.ball && copyVec(golf.ball), scores: JSON.parse(JSON.stringify(golf.scores)) as GolfSnapshot['scores'] } : null;
    },
    golfBall(now) {
      const first = entries[0];
      const last = entries[entries.length - 1];
      if (!first || !last || offset === null) return null;
      const time = now + offset - INTERPOLATION_DELAY;
      const ballOf = (entry: (typeof entries)[number]) => entry.snapshot.golf?.ball ?? null;
      if (time <= first.time) return ballOf(first) && copyVec(ballOf(first)!);
      if (time >= last.time) return ballOf(last) && copyVec(ballOf(last)!);
      let index = entries.length - 2;
      while (entries[index]!.time > time) index -= 1;
      const from = ballOf(entries[index]!);
      const to = ballOf(entries[index + 1]!);
      if (!from || !to) return null;
      return lerp(from, to, (time - entries[index]!.time) / (entries[index + 1]!.time - entries[index]!.time));
    },
    latestProps: () => (entries[entries.length - 1]?.snapshot.props ?? []).map(copyProp),
  };
}
