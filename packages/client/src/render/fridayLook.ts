import { VILLA_FLOOR, type BuiltCourse, type CharacterId, type EventKind, type PlayerSnapshot, type StoryStateMessage, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { conditionsLook, type Look } from './conditions';
import { createDemoScreen, type DemoScreen } from './demoScreen';
import { FRIDAY_CLOTHES, morningKey, morningLook, thingColour, wornBy } from './fridayClothes';
import { shoeGeometry } from './fridayShapes';
import { createFridayThings, type FridayThings, type Holder } from './fridayThings';
import type { SceneOptions } from './groundTextures';
import { lookFor, type HumanLook } from './humanRig';
import { createLanesScene, type LanesScene } from './lanesScene';
import { lanesLook } from './lanesSky';
import { createTorches } from './torch';
import { ROOM } from './villaCull';
import { SOFA_SEATS } from './villaLayout';
import { SEAT_DROP } from './villaScene';

// All that is drawn of Friday, behind one object: the villa at five and at demo night, the lanes, and the ride.

export interface FridayFriend {
  player: PlayerSnapshot;
  id: CharacterId;
}

// The villa at five: the moon and not much else.
export const DARK_LOOK: Look = {
  ...conditionsLook('night', 'clear'),
  sky: 0x070c1f,
  sunColour: 0x8ea8e8,
  sunIntensity: 0.22,
  ambient: 0.62,
  fog: { colour: 0x0a1026, near: 30, far: 200 },
  exposure: 0.85,
  environmentIntensity: 0.05,
  backgroundIntensity: 0.03,
  headlights: false,
  playerLights: false,
};

// Demo night: the dusk at the doors and every lamp in the room lit.
export const DEMO_LOOK: Look = { ...conditionsLook('sunset', 'clear'), ambient: 1.5, exposure: 1.05, environmentIntensity: 1 };

export interface FigureWear {
  look: HumanLook;
  // Each shoe he has on, for the figure's feet.
  shoes: [THREE.Object3D | null, THREE.Object3D | null];
  key: string;
}

export interface LyingPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  base: 'idle' | 'sit';
  lie: boolean;
  arms: number;
  spine: number;
}

// Where a friend on a lounger or a bed is drawn: the head to the north. A lounger holds him above the ground, a bed from the floor beside it.
export function lyingPose(pos: Vec3): LyingPose {
  const lounger = pos.y > 0.3;
  return { x: pos.x, y: lounger ? pos.y : pos.y + 0.44, z: pos.z + (lounger ? 0.85 : -0.75), yaw: Math.PI, base: 'idle', lie: true, arms: -0.15, spine: 0 };
}

export function sofaPose(index: number): LyingPose {
  const seat = SOFA_SEATS[Math.max(0, Math.min(SOFA_SEATS.length - 1, index))]!;
  return { x: seat.x, y: VILLA_FLOOR.house + SEAT_DROP, z: seat.z, yaw: seat.yaw, base: 'sit', lie: false, arms: 0, spine: 0 };
}

export interface FridayLook {
  group: THREE.Group;
  frame(args: {
    state: StoryStateMessage | null;
    friends: readonly FridayFriend[];
    present: readonly CharacterId[];
    self: string | null;
    aim: { yaw: number; pitch: number };
    camera: THREE.PerspectiveCamera;
    now: number;
  }): void;
  // The look of the sky and the lights this moment, or null for the day's own.
  look(): Look | null;
  // Friday at five in the villa: the villa's lamps are off.
  dark(): boolean;
  // Everyone is on the sofa for demo night.
  seated(): boolean;
  // The car outside is not looked at in the dark or from the sofa, and costs some thirty draws.
  hidesCar(): boolean;
  wear(id: CharacterId, appearance: Parameters<typeof lookFor>[0]): FigureWear | null;
  event(kind: EventKind, playerId: string | undefined, friends: readonly FridayFriend[], now: number): void;
  dispose(): void;
}

export function createFridayLook(course: BuiltCourse, options: SceneOptions = {}): FridayLook {
  const group = new THREE.Group();
  group.name = 'friday';
  const inLanes = course.id === 'lanes';
  let lanes: LanesScene | null = null;
  let things: FridayThings | null = null;
  let screen: DemoScreen | null = null;
  if (inLanes) {
    lanes = createLanesScene(course, options);
    group.add(lanes.group);
  } else {
    things = createFridayThings(options.lite === true);
    screen = createDemoScreen();
    group.add(things.group, screen.group);
  }
  const torches = createTorches();
  group.add(torches.group);
  let state: StoryStateMessage | null = null;
  const shoes = new Map<string, THREE.BufferGeometry>();
  const shoeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  shoeMaterial.userData.shared = true;
  const shoe = (owner: CharacterId, side: 'left' | 'right'): THREE.Mesh => {
    const key = `${owner} ${side}`;
    let geometry = shoes.get(key);
    if (!geometry) shoes.set(key, (geometry = shoeGeometry(thingColour(owner, side === 'left' ? 'shoeLeft' : 'shoeRight'), side).scale(1.12, 1.12, 1.12)));
    return new THREE.Mesh(geometry, shoeMaterial);
  };
  const holders = new Map<CharacterId, Holder>();
  let indoors = false;
  // From the sofa; or through the notice, for who is already in the room.
  const seated = () => !inLanes && state?.demo !== undefined && (state.demo.phase !== 'notice' || indoors);

  return {
    group,
    frame(args) {
      state = args.state;
      const me = args.friends.find((friend) => friend.player.playerId === args.self) ?? null;
      holders.clear();
      for (const { player, id } of args.friends) holders.set(id, { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw });
      const feet = me ? me.player.pos : null;
      indoors = feet !== null && feet.x >= ROOM.x0 && feet.x <= ROOM.x1 && feet.z >= ROOM.z0 && feet.z <= ROOM.z1;
      const ride = state?.ride ?? null;
      const dressing = state?.dressing ?? null;
      const on = inLanes ? ride === null && state?.search !== undefined : dressing !== null;
      lanes?.update({ search: state?.search ?? null, ride, feet, camera: args.camera, now: args.now });
      things?.update({
        things: dressing?.things ?? [],
        holders,
        viewer: me ? { ...holders.get(me.id)!, yaw: args.aim.yaw } : null,
        self: me?.id ?? null,
        now: args.now,
      });
      screen?.update({ demo: state?.demo ?? null, cup: state?.cup ?? [], present: args.present, now: args.now });
      torches.update({
        self: feet ? { x: feet.x, y: feet.y, z: feet.z, yaw: args.aim.yaw, pitch: args.aim.pitch } : null,
        others: args.friends.filter((friend) => friend !== me).map((friend) => holders.get(friend.id)!),
        on,
      });
    },
    look() {
      if (inLanes) return state?.ride ? lanesLook(58) : lanesLook(state?.search?.dawn ?? 0);
      if (state?.dressing) return DARK_LOOK;
      return seated() ? DEMO_LOOK : null;
    },
    dark: () => !inLanes && state?.dressing !== undefined,
    seated,
    hidesCar: () => !inLanes && (state?.dressing !== undefined || seated()),
    wear(id, appearance) {
      const things = state?.dressing?.things;
      if (!things || inLanes) return null;
      const worn = wornBy(things, id);
      return {
        look: morningLook(lookFor(appearance), id, things),
        shoes: [worn.shoeLeft ? shoe(worn.shoeLeft, 'left') : null, worn.shoeRight ? shoe(worn.shoeRight, 'right') : null],
        key: `friday ${FRIDAY_CLOTHES[id].pyjamas} ${morningKey(things, id)}`,
      };
    },
    event(kind, playerId, friends, now) {
      if (!lanes) return;
      const by = friends.find((friend) => friend.player.playerId === playerId);
      if (!by) return;
      if (kind === 'bread' || kind === 'chickens' || kind === 'tourists' || kind === 'taxi') lanes.react(kind, by.player.pos, now);
      else if (kind === 'honk' && state?.search) lanes.react('call', by.player.pos, now);
    },
    dispose() {
      lanes?.dispose();
      things?.dispose();
      screen?.dispose();
      torches.dispose();
      for (const geometry of shoes.values()) geometry.dispose();
      shoeMaterial.dispose();
    },
  };
}
