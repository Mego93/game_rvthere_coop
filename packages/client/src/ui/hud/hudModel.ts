import { FINAL_RESTART_PENALTY, ITEM_KINDS, PLAYER_MAX_HEALTH, clamp, dot, inShopRange, rotate, vec3, yawOf, type Box, type Checkpoint, type EnemySnapshot, type Vec3 } from '@lodgy/shared';
import { clock, interactHint, useHint, type OverlayData } from '../overlay';
import { bearingTo, compassTarget } from './compass';
import { LOW_FRACTION, MARKER_HEIGHT } from './constants';
import { gearbox, speedKmh } from './dashboard';
import { combatView, type CombatView } from './combatView';
import { ITEM_LABELS } from './itemLabels';
import { seatLabel } from './seatLabels';
import { touchWording } from './touchWording';

export interface HudModel {
  heading: number;
  // The next checkpoint or the finish: its world bearing (yaw convention) and distance in metres.
  goal: { bearing: number; distance: number } | null;
  vehicle: { fuel: number; health: number; fuelLow: boolean; healthLow: boolean } | null;
  // Fuel and condition are worth a place on screen now.
  vehicleShown: boolean;
  timer: string;
  // The race HUD shows the big timer, so the vehicle panel's small one is hidden.
  timerHidden?: boolean;
  wallet: number;
  ownHealth: number;
  ownSeat: { id: string; label: string } | null;
  // Shown while the local player sits in the vehicle.
  dashboard: { kmh: number; gear: number; rpm: number } | null;
  slots: { kind: string | null; label: string | null; selected: boolean }[];
  // The handgun on the belt, and whether it is out (on foot).
  gun: { owned: boolean; drawn: boolean };
  // A shop the friend on foot can open from here.
  shopInReach: boolean;
  // The ammo count and the power-up timers of the local player.
  combat: CombatView;
  prompt: string | null;
  canReset: boolean;
  hold: number | null;
  downedSelf: number | null;
  downedOthers: { id: string; name: string; pos: Vec3; seconds: number }[];
  mapEntities: {
    id: string;
    kind: 'vehicle' | 'self' | 'player' | 'enemy' | 'stop' | 'checkpoint' | 'item' | 'traffic' | 'restaurant';
    x: number;
    z: number;
    reached?: boolean;
    stopKind?: 'fuel' | 'garage';
    itemKind?: string;
    yaw?: number;
  }[];
}

export const ownHealthFraction = (health: number): number => (Number.isFinite(health) ? clamp(health / PLAYER_MAX_HEALTH, 0, 1) : 0);

// Hit points as a whole number for the number beside the bar: the maximum only at full health, 0 only at none.
export const ownHealthPoints = (health: number): number => {
  if (!Number.isFinite(health) || health <= 0) return 0;
  if (health >= PLAYER_MAX_HEALTH) return PLAYER_MAX_HEALTH;
  return clamp(Math.round(health), 1, PLAYER_MAX_HEALTH - 1);
};

// Whole percent, rounded down so a gauge never reads full while it is not.
export const gaugePercent = (fraction: number): string => `${Number.isFinite(fraction) ? Math.floor(clamp(fraction, 0, 1) * 100 + 1e-9) : 0}%`;

const RESET_HINT = `Hold X to reset (${FINAL_RESTART_PENALTY} s penalty)`;

// Metres on foot, and the fraction of fuel or condition, at which the two gauges show.
const VEHICLE_NEAR = 15;
const VEHICLE_WORN = 0.25;
const REPAIR_ITEMS: readonly (string | null | undefined)[] = ['jerrycan', 'toolbox'];

const seconds = (left: number) => Math.ceil(left - 1e-9);

const shutOut = (hint: string | null, data: OverlayData): string | null => (data.vehicleShut && hint === 'E to board' ? null : hint);

export function buildHudModel(data: OverlayData, course: { checkpoints: readonly Checkpoint[]; finish: Box }, enemies: readonly EnemySnapshot[] = []): HudModel {
  const { lobby, config, vehicle, players, localId, predicted, aim, propPoses, cable, anchors, status, stops } = data;
  const local = players.find((player) => player.playerId === localId);
  const seated = !!local && local.seat !== null;
  const ownPos = local ? (predicted ?? local.pos) : null;
  const pos = vehicle && (seated || !ownPos) ? vehicle.pos : ownPos;
  const heading = vehicle && seated ? yawOf(vehicle.rot) : aim.yaw;

  const target = status ? compassTarget(course.checkpoints, course.finish, status.checkpoint, status.won) : null;
  const goal = target && pos && vehicle ? { bearing: bearingTo(pos, target), distance: Math.hypot(target.x - pos.x, target.z - pos.z) } : null;

  const slots: HudModel['slots'] = [0, 1, 2].map((index) => {
    const kind = local?.inventory[index] ?? null;
    return { kind, label: kind ? ITEM_LABELS[kind] : null, selected: !!local && local.slot === index };
  });

  let prompt: string | null = null;
  const canReset = !!vehicle && seated && local.downed === null && vehicle.resetReady === true;
  if (vehicle && local && local.downed === null) {
    const hints = [
      shutOut(interactHint(config, vehicle, local, players, aim.yaw, aim.pitch, propPoses, cable, anchors, stops), data),
      useHint(data),
      canReset ? RESET_HINT : null,
    ];
    prompt = hints.filter((hint) => hint !== null).map((hint) => (data.touch ? touchWording(hint) : hint)).join('   ') || null;
  }

  const mapEntities: HudModel['mapEntities'] = [];
  if (vehicle) {
    mapEntities.push({ id: 'vehicle', kind: 'vehicle', x: vehicle.pos.x, z: vehicle.pos.z });
    if (local && ownPos && !seated) mapEntities.push({ id: local.playerId, kind: 'self', x: ownPos.x, z: ownPos.z, yaw: aim.yaw });
    for (const player of players) {
      if (player.playerId !== localId) mapEntities.push({ id: player.playerId, kind: 'player', x: player.pos.x, z: player.pos.z });
    }
    for (const enemy of enemies) {
      if (enemy.state !== 'dead' && enemy.state !== 'down') mapEntities.push({ id: `enemy-${enemy.id}`, kind: 'enemy', x: enemy.x, z: enemy.z });
    }
    for (const stop of stops) mapEntities.push({ id: stop.id, kind: 'stop', x: stop.operatePoint.x, z: stop.operatePoint.z, stopKind: stop.kind });
    // Items are props whose kind is an item kind; one in a player's hands is not on the ground.
    const handled = new Set(players.map((player) => player.hands));
    for (const prop of propPoses) {
      if (Object.hasOwn(ITEM_KINDS, prop.kind) && !handled.has(prop.id)) mapEntities.push({ id: prop.id, kind: 'item', x: prop.pos.x, z: prop.pos.z, itemKind: prop.kind });
    }
    course.checkpoints.forEach((checkpoint, index) => {
      const { center } = checkpoint.trigger;
      mapEntities.push({ id: checkpoint.id, kind: 'checkpoint', x: center.x, z: center.z, reached: !!status && index <= status.checkpoint });
    });
  }

  const carried = local ? [local.inventory[local.slot], propPoses.find((prop) => prop.id === local.hands)?.kind] : [];
  const vehicleShown = !!vehicle && !!local && !!ownPos && (
    seated
    || Math.hypot(vehicle.pos.x - ownPos.x, vehicle.pos.z - ownPos.z) <= VEHICLE_NEAR
    || carried.some((kind) => REPAIR_ITEMS.includes(kind))
    || vehicle.fuel < VEHICLE_WORN || vehicle.health < VEHICLE_WORN
  );

  const downedOthers: HudModel['downedOthers'] = [];
  for (const player of players) {
    if (player.playerId === localId || player.downed === null) continue;
    const name = lobby.players.find((info) => info.playerId === player.playerId)?.name ?? player.playerId;
    downedOthers.push({ id: player.playerId, name, pos: { x: player.pos.x, y: player.pos.y + MARKER_HEIGHT, z: player.pos.z }, seconds: seconds(player.downed) });
  }

  let dashboard: HudModel['dashboard'] = null;
  if (vehicle && local && local.seat !== null) {
    const speed = dot(vehicle.linvel, rotate(vehicle.rot, vec3(0, 0, -1)));
    dashboard = { kmh: speedKmh(speed), ...gearbox(speed, vehicle.throttle) };
  }

  return {
    heading,
    goal,
    vehicle: vehicle
      ? { fuel: vehicle.fuel, health: vehicle.health, fuelLow: vehicle.fuel < LOW_FRACTION, healthLow: vehicle.health < LOW_FRACTION }
      : null,
    vehicleShown,
    timer: clock(status?.elapsed ?? 0),
    wallet: status?.wallet ?? 0,
    ownHealth: local?.health ?? 0,
    ownSeat: local && local.seat !== null ? { id: local.seat, label: seatLabel(local.seat) ?? local.seat } : null,
    dashboard,
    slots,
    gun: { owned: local?.gun === true, drawn: local?.gun === true && !seated && local.downed === null },
    shopInReach: !!local && !seated && local.downed === null && stops.some((stop) => inShopRange(local.pos, stop)),
    combat: combatView(local),
    prompt,
    canReset,
    hold: local?.hold?.progress ?? null,
    downedSelf: local && local.downed !== null ? seconds(local.downed) : null,
    downedOthers,
    mapEntities,
  };
}
