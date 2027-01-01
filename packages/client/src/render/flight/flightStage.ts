import { BASKET, BASKET_SPOTS, CHARACTER_IDS, CHUTE_SECONDS, PHOTO_AT, PHOTO_SECONDS, parachuteAt, skyHeight, vec3, type CharacterId, type PlayerSnapshot, type SkyState, type Thing, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import type { FlightState } from '../../ui/story/friday/flightModel';
import type { Look } from '../conditions';
import { morningLook, thingColour, wornBy } from '../fridayClothes';
import type { FigureWear, LyingPose } from '../fridayLook';
import { shoeGeometry } from '../fridayShapes';
import type { SceneOptions } from '../groundTextures';
import { lookFor } from '../humanRig';
import { createFlightScene, type FlightFriendPose } from './flightScene';

// The flight as the game draws it: the scene, and where and how the friends stand in it.

// The server's words come twice a second; between two the clock runs on, no longer than this.
const RUN_ON = 1;
// A sitter's hips above the feet: who is down sits on the floor.
const SIT_DROP = 0.42;
const PHOTO_FROM = { x: 0, y: 2.2, z: -5.4 };
const PHOTO_TO = { x: 0, y: 1, z: 0 };
const PHOTO_FOV = 45;
// m from the line of sight within which the pilot's back fills the picture.
const PILOT_GIRTH = 1.1;

// Whether something stands between the camera and the one it follows.
function inTheWay(at: THREE.Vector3, camera: THREE.Vector3, head: Vec3): boolean {
  const x = head.x - camera.x;
  const z = head.z - camera.z;
  const along = ((at.x - camera.x) * x + (at.z - camera.z) * z) / (x * x + z * z || 1);
  return along > 0 && along < 0.9 && Math.hypot(camera.x + x * along - at.x, camera.z + z * along - at.z) < PILOT_GIRTH;
}

const WORN = [['top', 'top'], ['trousers', 'trousers'], ['jacket', 'jacket'], ['leftShoe', 'shoeLeft'], ['rightShoe', 'shoeRight']] as const;

export interface Placing {
  sky: SkyState | undefined;
  // Where the basket's floor is drawn: the predictor's, a step ahead of the sky's.
  floor: number | undefined;
  self: string;
  who(playerId: string): CharacterId | undefined;
}

export function createFlightStage(options: SceneOptions & { calm?: boolean }) {
  const calm = options.calm === true;
  const scene = createFlightScene(options);
  let said: FlightState | null = null;
  let age = 0;
  let floor = 0;
  const last = new Map<CharacterId, Vec3>();
  const speeds = new Map<CharacterId, Vec3>();
  const shoes = new Map<string, THREE.BufferGeometry>();
  const shoeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  shoeMaterial.userData.shared = true;
  const shoe = (owner: CharacterId, side: 'left' | 'right'): THREE.Mesh => {
    const key = `${owner} ${side}`;
    let geometry = shoes.get(key);
    if (!geometry) shoes.set(key, (geometry = shoeGeometry(thingColour(owner, side === 'left' ? 'shoeLeft' : 'shoeRight'), side).scale(1.12, 1.12, 1.12)));
    return new THREE.Mesh(geometry, shoeMaterial);
  };

  // What was said, moved on by the time since.
  const view = (): FlightState | null => said && { ...said, basketY: floor, left: Math.max(0, said.left - age), drift: { ...said.drift, t: said.drift.t + age } };
  const posing = (): boolean => {
    const t = view()?.drift.t ?? 0;
    return said?.part === 'sunrise' && t >= PHOTO_AT && t < PHOTO_AT + PHOTO_SECONDS;
  };

  return {
    group: scene.group,
    view,
    posing,
    see(state: FlightState | null): void {
      if (state === said) return;
      said = state;
      age = 0;
    },
    tick(dt: number, paused: boolean): void {
      if (!paused) age = Math.min(RUN_ON, age + dt);
    },
    // The players as they are to be drawn.
    place(players: readonly PlayerSnapshot[], at: Placing): PlayerSnapshot[] {
      const height = at.sky ? skyHeight(at.sky) : (said?.basketY ?? 0);
      floor = at.floor ?? height;
      return players.map((player) => {
        const id = at.who(player.playerId);
        const friend = id && said?.friends[id];
        if (friend && friend.state === 'chute') return { ...player, pos: parachuteAt(CHUTE_SECONDS - Math.max(0, friend.left - age), floor, BASKET_SPOTS[CHARACTER_IDS.indexOf(id!)]!, calm) };
        const { x, y, z } = player.pos;
        // One's own feet are the predictor's already.
        if (player.playerId === at.self && at.floor !== undefined) return player;
        const aboard = Math.abs(x) <= BASKET.halfX + 0.3 && Math.abs(z) <= BASKET.halfZ + 0.3 && Math.abs(y - height) < 1.5;
        return aboard ? { ...player, pos: vec3(x, y - height + floor, z) } : player;
      });
    },
    pose(player: PlayerSnapshot, id: CharacterId): LyingPose | null {
      const state = said?.friends[id]?.state;
      const { x, y, z } = player.pos;
      const here = { x, y, z, yaw: player.yaw, lie: false, arms: 0, spine: 0 };
      if (state === 'down') return { ...here, y: y - SIT_DROP, base: 'sit' };
      if (state === 'chute') return { ...here, base: 'jumpLoop' as LyingPose['base'] };
      return posing() ? { ...here, yaw: Math.atan2(x - PHOTO_FROM.x, z - PHOTO_FROM.z), base: 'idle' } : null;
    },
    // The photo's own camera, while it is taken.
    camera(): { position: Vec3; target: Vec3; fov: number } | null {
      return posing() ? { position: vec3(PHOTO_FROM.x, floor + PHOTO_FROM.y, PHOTO_FROM.z), target: vec3(PHOTO_TO.x, floor + PHOTO_TO.y, PHOTO_TO.z), fov: PHOTO_FOV } : null;
    },
    wear(id: CharacterId, appearance: Parameters<typeof lookFor>[0]): FigureWear | null {
      const missing = said?.friends[id]?.missing;
      if (!missing) return null;
      const things: Thing[] = WORN.filter(([garment]) => !missing.includes(garment)).map(([, kind]) => ({ owner: id, kind, at: { worn: id } }));
      const worn = wornBy(things, id);
      return {
        look: morningLook(lookFor(appearance), id, things),
        shoes: [worn.shoeLeft ? shoe(worn.shoeLeft, 'left') : null, worn.shoeRight ? shoe(worn.shoeRight, 'right') : null],
        key: `flight ${missing.join()}`,
      };
    },
    look: (): Look | null => (said ? scene.look() : null),
    update(args: { players: readonly PlayerSnapshot[]; who: Placing['who']; self: CharacterId | null; camera: THREE.Vector3; seconds: number; dt: number }): void {
      const now = view();
      if (!now) return;
      const friends: FlightFriendPose[] = [];
      for (const player of args.players) {
        const id = args.who(player.playerId);
        if (!id) continue;
        const was = last.get(id);
        const speed = speeds.get(id) ?? vec3(0, 0, 0);
        if (was && args.dt > 0) {
          const k = Math.min(1, args.dt * 12);
          speed.x += ((player.pos.x - was.x) / args.dt - speed.x) * k;
          speed.y += ((player.pos.y - was.y) / args.dt - speed.y) * k;
          speed.z += ((player.pos.z - was.z) / args.dt - speed.z) * k;
        }
        speeds.set(id, speed);
        last.set(id, player.pos);
        friends.push({ id, pos: player.pos, yaw: player.yaw, velocity: speed, grounded: player.grounded });
      }
      scene.update({ view: now, seconds: args.seconds, dt: args.dt, camera: args.camera, friends, self: args.self });
      const pilot = scene.group.getObjectByName('pilot');
      const own = friends.find((entry) => entry.id === args.self);
      if (pilot) pilot.visible = !own || !inTheWay(pilot.position, args.camera, own.pos);
    },
    dispose(): void {
      scene.dispose();
      for (const geometry of shoes.values()) geometry.dispose();
      shoeMaterial.dispose();
    },
  };
}

export type FlightStage = ReturnType<typeof createFlightStage>;
