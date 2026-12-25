import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import type { Look } from '../conditions';
import type { SceneOptions } from '../groundTextures';
import { balloonMaterial, BURNERS, groupBalloon, strangerBalloon, type BalloonMaterial } from './balloonShapes';
import { clothAtlas } from './cloth';
import { createDawnSky, dawnAt, dawnLook } from './dawnSky';
import { createFlame, type Flame } from './flame';
import { createFlightLand } from './flightLand';
import { createPilot, createTourist, type Tourist } from './flightPeople';
import {
  blanketGeometry, createNameTag, GARMENT_WORDS, gasBottleGeometry, parachuteGeometry, PROGRESS_STEPS, progressGeometry, ringGeometry, rucksackGeometry, TAG_SHAPE, type NameTag,
} from './flightProps';
import { garmentColour, garmentGeometry } from './garments';
import {
  BASKET, CHUTE_SECONDS, FLIGHT_STOPS, journeyAt, landingSpot, levelY, liftOffset, PILOT, RIDE_SECONDS, strangersOffset, tipAt, touristSpots,
  type FlightPlace, type FlightView, type MissingThing, type Vec3,
} from './shared';

// Everything of the flight but the friends, whom the game draws.

export interface FlightFriendPose {
  id: CharacterId;
  // The feet.
  pos: Vec3;
  yaw: number;
  velocity: Vec3;
  grounded: boolean;
}

export interface FlightUpdate {
  view: FlightView;
  seconds: number;
  dt: number;
  camera: THREE.Vector3;
  friends: FlightFriendPose[];
  self: CharacterId | null;
}

export interface FlightScene {
  group: THREE.Group;
  // The light and air of this moment, for the host's conditions and renderer.
  look(): Look;
  update(args: FlightUpdate): void;
  dispose(): void;
}

interface Balloon {
  place: FlightPlace;
  holder: THREE.Group;
  mesh: THREE.Mesh;
  material: BalloonMaterial;
  tourists: Tourist[];
}

interface Stop {
  group: THREE.Group;
  balloons: Balloon[];
}

// Height of the deck or top under the basket, from the ground: the climb of the take-off.
const CRUISE = journeyAt('stop1', 0).climb;
// s of the sunrise after which the strangers are too far to matter.
const GONE = 10;
// The basket tips about this edge of its floor.
const PIVOT = { x: -BASKET.halfX - 0.05, y: -0.28 };
const PEOPLE_FAR = 90;

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const hex = (colour: string) => new THREE.Color(colour).getHex();
const friendColour = (id: CharacterId) => hex(PLAYER_COLOURS[CHARACTER_IDS.indexOf(id)]!);
const designOf = (stop: number, index: number) => (stop * 3 + index) % 8;

export function createFlightScene(options: SceneOptions & { calm?: boolean }): FlightScene {
  const lite = options.lite === true;
  const calm = options.calm === true;
  const group = new THREE.Group();
  group.name = 'flight';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(item: T): T => {
    owned.push(item);
    return item;
  };

  const atlas = own(clothAtlas(lite));
  const sky = own(createDawnSky(lite));
  const land = own(createFlightLand(lite));
  group.add(sky.group, land.group);

  const cloth = () => {
    const material = own(balloonMaterial(atlas));
    material.uniforms.calm.value = calm ? 1 : 0;
    return material;
  };

  // The group's balloon, its basket and its pilot, which tip together at the end.
  const basket = new THREE.Group();
  basket.name = 'group';
  const body = new THREE.Group();
  body.position.set(-PIVOT.x, -PIVOT.y, 0);
  basket.add(body);
  group.add(basket);
  const groupShape = own(groupBalloon(lite));
  const restShape = Float32Array.from(groupShape.getAttribute('position').array);
  const groupCloth = cloth();
  const groupMesh = new THREE.Mesh(groupShape, groupCloth);
  groupMesh.name = 'group-balloon';
  groupMesh.frustumCulled = false;
  body.add(groupMesh);
  const groupFlame = own(createFlame());
  groupFlame.group.name = 'group-flame';
  groupFlame.group.position.y = BURNERS.group.y;
  body.add(groupFlame.group);
  // The burner lights the faces under it; phones have the glow in the cloth alone.
  const fire = lite ? null : new THREE.PointLight(0xffa452, 0, 9, 1.6);
  if (fire) {
    fire.position.y = BURNERS.group.y - 0.4;
    body.add(fire);
  }
  const pilot = own(createPilot());
  group.add(pilot.root);

  const neighbourFlames: Flame[] = [own(createFlame()), own(createFlame())];
  for (const flame of neighbourFlames) group.add(flame.group);

  const shapes = new Map<string, THREE.BufferGeometry>();
  const shape = (kind: 'low' | 'high', design: number) => {
    const key = `${kind}${design}`;
    let found = shapes.get(key);
    if (!found) shapes.set(key, (found = own(strangerBalloon(kind, design, lite))));
    return found;
  };

  const stops = new Map<number, Stop>();
  const stopAt = (number: number): Stop => {
    let stop = stops.get(number);
    if (stop) return stop;
    stop = { group: new THREE.Group(), balloons: [] };
    let people = (number - 1) * 2;
    FLIGHT_STOPS[number - 1]!.places.forEach((place, index) => {
      const holder = new THREE.Group();
      const material = cloth();
      const mesh = new THREE.Mesh(shape(place.kind, designOf(number, index)), material);
      mesh.name = `balloon-${number}-${place.id}`;
      mesh.position.set(place.x, levelY(place.level), place.z);
      mesh.rotation.y = place.yaw;
      holder.add(mesh);
      const tourists = touristSpots(place).map((spot) => {
        const tourist = own(createTourist(people++));
        tourist.root.position.set(spot.x, levelY(place.level), spot.z);
        tourist.root.rotation.y = spot.yaw;
        holder.add(tourist.root);
        return tourist;
      });
      stop!.group.add(holder);
      stop!.balloons.push({ place, holder, mesh, material, tourists });
    });
    group.add(stop.group);
    stops.set(number, stop);
    return stop;
  };

  // The things that have been seen, by id: a tourist keeps them on until they are carried off or home.
  const seen = new Map<string, MissingThing & { place: string }>();
  let gasSeen: string | null = null;
  let memoryOf = 0;

  const remember = (view: FlightView) => {
    if (view.stop !== memoryOf) {
      memoryOf = view.stop;
      seen.clear();
      gasSeen = null;
    }
    for (const thing of view.things) seen.set(thing.id, thing);
    if (view.gas[0]) gasSeen = view.gas[0].place;
    const bags = Object.values(view.friends).flatMap((f) => f.bag);
    if (bags.includes('gas')) gasSeen = null;
    const carried = new Set(bags.map((item) => (item === 'gas' ? '' : item.id)));
    for (const [id, thing] of seen) {
      const owner = view.friends[thing.owner];
      if (carried.has(id) || (owner && !owner.missing.includes(thing.garment))) seen.delete(id);
    }
  };

  const dress = (number: number) => {
    for (const balloon of stopAt(number).balloons) {
      if (balloon.tourists.length === 0) continue;
      const here = [...seen.values()].filter((t) => t.place === balloon.place.id);
      // Shared out between the two, the same kind of thing to different people where it can be.
      const shares: MissingThing[][] = balloon.tourists.map(() => []);
      for (const thing of here) {
        const free = shares.filter((s) => !s.some((t) => t.garment === thing.garment));
        (free.length > 0 ? free : shares).reduce((a, b) => (b.length < a.length ? b : a)).push({ id: thing.id, owner: thing.owner, garment: thing.garment });
      }
      balloon.tourists.forEach((tourist, i) => tourist.wear(shares[i]!));
    }
  };

  const lambert = (extra: THREE.MeshLambertMaterialParameters = {}) => own(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...extra }));
  // A little light of their own, so that they read against the dawn.
  const canopyCloth = lambert({ emissive: 0x332018 });
  const wool = lambert({ emissive: 0x1a0c08 });
  const leather = lambert({ emissive: 0x140c08 });
  const flat = own(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, transparent: true, depthWrite: false }));
  const gold = own(new THREE.MeshBasicMaterial({ color: 0xffd45a, toneMapped: false, fog: false, depthTest: false, transparent: true, side: THREE.DoubleSide }));

  const bottle = new THREE.Mesh(own(gasBottleGeometry()), leather);
  bottle.name = 'gas-bottle';
  bottle.visible = false;
  group.add(bottle);

  // One of each prop per friend, made when first needed.
  const props = new Map<string, THREE.Mesh>();
  const prop = (name: string, make: () => THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => {
    let mesh = props.get(name);
    if (!mesh) {
      mesh = new THREE.Mesh(make(), material);
      mesh.name = name;
      props.set(name, mesh);
      group.add(mesh);
    }
    mesh.visible = true;
    return mesh;
  };
  const bags = new Map<CharacterId, string>();

  const tags = new Map<string, NameTag>();
  const tag = (key: string, text: string, ink: string, model: () => THREE.BufferGeometry | null): NameTag => {
    let found = tags.get(key);
    if (!found) {
      found = own(createNameTag(text, ink, model()));
      found.sprite.name = `tag-${key}`;
      group.add(found.sprite);
      if (found.model) group.add(found.model);
      tags.set(key, found);
    }
    return found;
  };

  const right = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const upright = new THREE.Vector3(0, 1, 0);
  // A tag keeps its size on the screen, near or far; `rank` stacks those over the same spot.
  const hang = (entry: NameTag, x: number, y: number, z: number, camera: THREE.Vector3, rank: number, seconds: number) => {
    const distance = Math.hypot(camera.x - x, camera.y - y, camera.z - z);
    const height = Math.min(2.4, Math.max(0.2, distance * (lite ? 0.072 : 0.05)));
    const at = entry.sprite.position.set(x, y + height * (0.5 + rank * 1.08), z);
    entry.sprite.scale.set(height * TAG_SHAPE, height, 1);
    entry.sprite.visible = true;
    if (!entry.model) return;
    entry.model.visible = true;
    right.crossVectors(toward.subVectors(at, camera).normalize(), upright).normalize();
    entry.model.position.copy(at).addScaledVector(right, height * (0.62 - TAG_SHAPE / 2)).addScaledVector(toward, -0.01);
    entry.model.scale.setScalar(height * 1.15);
    entry.model.lookAt(camera);
    if (!calm) entry.model.rotateY(0.35 * Math.sin(seconds * 1.8));
  };

  let dawn = 0;
  let sagged = -1;
  const sag = (amount: number) => {
    if (amount === sagged) return;
    sagged = amount;
    const position = groupShape.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [restShape[i * 3]!, restShape[i * 3 + 1]!, restShape[i * 3 + 2]!];
      const free = smooth(2.8, 7, y) * amount;
      // It loses its shape and settles on the sand: flat where the ground is, wider beside it.
      position.setXYZ(i, x * (1 - 0.68 * free) - 2.1 * free * smooth(3, 13, y), y > 3 ? 3 + (y - 3) * (1 - 0.2 * amount) : y, z * (1 + 0.22 * free));
    }
    position.needsUpdate = true;
  };

  const flameStrength = (view: FlightView, t: number, seconds: number): number => {
    const flicker = Math.abs(Math.sin(seconds * 17));
    if (view.burn) return view.burn.warn ? 0.2 + 0.3 * flicker : view.burn.way > 0 ? 0.95 + 0.05 * flicker : 0.65 + 0.05 * flicker;
    if (view.part === 'takeoff') return t < 24 ? 0.8 + 0.15 * Math.sin(seconds * 3.1) * flicker : 0.35;
    // A ride that ends higher is flown with the burner.
    if (view.part.startsWith('ride') && FLIGHT_STOPS[view.stop]!.start > FLIGHT_STOPS[view.stop - 1]!.start && t < 6) return 0.8;
    return 0;
  };

  const place = (number: number, view: FlightView, t: number, offset: Vec3, coming: boolean, camera: THREE.Vector3, args: FlightUpdate) => {
    const stop = stopAt(number);
    stop.group.visible = true;
    const riding = view.part.startsWith('ride');
    for (const balloon of stop.balloons) {
      // The balloon that carries those left behind comes its own, slower way.
      const lifting = (coming || !riding) && view.absent.includes(balloon.place.id);
      const off = lifting ? liftOffset(riding ? t : RIDE_SECONDS + t) : offset;
      balloon.holder.position.set(off.x, off.y, off.z);
      balloon.material.uniforms.time.value = args.seconds;
      balloon.material.uniforms.glow.value = 0;
      for (const tourist of balloon.tourists) {
        const distance = Math.hypot(balloon.place.x + off.x - camera.x, balloon.place.z + off.z - camera.z);
        tourist.root.visible = !lite || distance < PEOPLE_FAR;
        if (tourist.root.visible) tourist.update(args.seconds, args.dt, distance, calm);
      }
    }
  };

  // Two neighbours at most fire at a time, each for a moment, in its own rhythm.
  const neighbours = (seconds: number) => {
    let used = 0;
    for (const stop of stops.values()) {
      if (!stop.group.visible) continue;
      stop.balloons.forEach((balloon, i) => {
        const cycle = (seconds + i * 3.7) % 19;
        if (used >= neighbourFlames.length || cycle >= 2.2) return;
        const strength = Math.min(1, Math.sin((Math.PI * cycle) / 2.2) * 1.5);
        const flame = neighbourFlames[used++]!;
        flame.set(strength * 0.85);
        flame.group.position.copy(balloon.holder.position).add(balloon.mesh.position);
        flame.group.position.y += BURNERS[balloon.place.kind].y;
        balloon.material.uniforms.glow.value = strength;
      });
    }
    for (; used < neighbourFlames.length; used++) neighbourFlames[used]!.set(0);
  };

  const strangers = (view: FlightView, t: number, args: FlightUpdate) => {
    for (const stop of stops.values()) stop.group.visible = false;
    const riding = view.part.startsWith('ride');
    if (view.part === 'board' || (view.part === 'sunrise' && t > GONE)) return;
    if (view.part === 'takeoff') {
      // They are up there already; we rise to them.
      place(1, view, t, { x: 0, y: CRUISE - journeyAt('takeoff', t).climb, z: 0 }, false, args.camera, args);
      return;
    }
    dress(view.stop);
    const leaving = view.part === 'sunrise' ? strangersOffset('ride1', t, false) : strangersOffset(view.part, t, false);
    place(view.stop, view, t, leaving, false, args.camera, args);
    if (riding) place(view.stop + 1, view, t, strangersOffset(view.part, t, true), true, args.camera, args);
  };

  const marks = (view: FlightView, args: FlightUpdate) => {
    for (const entry of tags.values()) {
      entry.sprite.visible = false;
      if (entry.model) entry.model.visible = false;
    }
    bottle.visible = false;
    if (!view.part.startsWith('stop')) return;
    const places = FLIGHT_STOPS[view.stop - 1]!.places;
    const at = (id: string) => places.find((p) => p.id === id)!;
    if (gasSeen) {
      const top = at(gasSeen);
      bottle.visible = true;
      bottle.position.set(top.x, levelY(top.level), top.z);
    }
    const ranks = new Map<string, number>();
    for (const thing of view.things) {
      if (!seen.has(thing.id)) continue;
      const deck = at(thing.place);
      const rank = ranks.get(thing.place) ?? 0;
      ranks.set(thing.place, rank + 1);
      const colour = PLAYER_COLOURS[CHARACTER_IDS.indexOf(thing.owner)]!;
      const entry = tag(thing.id, `${CHARACTER_NAMES[thing.owner]}'s ${GARMENT_WORDS[thing.garment]}`, colour, () => garmentGeometry(thing.garment, garmentColour(thing.owner, thing.garment)));
      hang(entry, deck.x, levelY(deck.level) + 1.75, deck.z, args.camera, rank, args.seconds);
    }
    for (const gas of view.gas) {
      const top = at(gas.place);
      hang(tag('gas', 'Spare gas +20 s', '#3f86a8', () => gasBottleGeometry().scale(0.8, 0.8, 0.8).translate(0, -0.26, 0)), top.x, levelY(top.level) + 0.9, top.z, args.camera, 0, args.seconds);
    }
  };

  const friends = (view: FlightView, args: FlightUpdate) => {
    for (const mesh of props.values()) mesh.visible = false;
    const stop = view.part.startsWith('stop') ? FLIGHT_STOPS[view.stop - 1]! : null;
    for (const pose of args.friends) {
      const state = view.friends[pose.id];
      if (!state) continue;
      const { id, pos, yaw } = pose;
      // His own pack and blanket would fill a first-person view.
      const inside = args.self === id && Math.hypot(args.camera.x - pos.x, args.camera.z - pos.z) < 0.7 && args.camera.y - pos.y < 1.8;
      if (state.state === 'chute') {
        const since = CHUTE_SECONDS - state.left;
        // Let go as he slides in over the basket.
        const gone = smooth(5.6, 6.9, since);
        if (gone < 1) {
          const canopy = prop(`parachute-${id}`, () => parachuteGeometry(friendColour(id)), canopyCloth);
          canopy.position.set(pos.x - gone * 1.5, pos.y + gone * 2.5, pos.z - gone * 1.5);
          canopy.scale.set(1 - 0.75 * gone, 1 - 0.5 * gone, 1 - 0.75 * gone);
          canopy.rotation.set(0, yaw, calm ? 0 : 0.09 * Math.sin(args.seconds * 2.2 + CHARACTER_IDS.indexOf(id)));
        }
      }
      if (state.state === 'down') {
        if (!inside) {
          const blanket = prop(`blanket-${id}`, blanketGeometry, wool);
          blanket.position.set(pos.x, pos.y, pos.z);
          blanket.rotation.y = yaw;
        }
        const entry = tag(`down-${id}`, `${CHARACTER_NAMES[id]} is down`, '#d2402e', () => null);
        if (!inside) hang(entry, pos.x, pos.y + 1.35, pos.z, args.camera, 0, args.seconds);
        if (state.help > 0) {
          const ring = prop(`help-${id}`, progressGeometry, gold);
          ring.geometry.setDrawRange(0, Math.ceil(state.help * PROGRESS_STEPS) * 6);
          ring.position.set(pos.x, pos.y + 1.17, pos.z);
          ring.lookAt(args.camera);
          ring.renderOrder = 19;
        }
      }
      if (state.bag.length > 0 && state.state !== 'down' && !inside) {
        const key = JSON.stringify(state.bag);
        const pack = prop(`rucksack-${id}`, () => rucksackGeometry(state.bag), leather);
        if (bags.has(id) && bags.get(id) !== key) {
          pack.geometry.dispose();
          pack.geometry = rucksackGeometry(state.bag);
        }
        bags.set(id, key);
        pack.position.set(pos.x + Math.sin(yaw) * 0.22, pos.y + 0.86, pos.z + Math.cos(yaw) * 0.22);
        pack.rotation.y = yaw;
      }
      if (state.state !== 'up' || pose.grounded) continue;
      const landing = landingSpot(stop, view.basketY, pos, pose.velocity);
      if (!landing || view.absent.includes(landing.place)) continue;
      const ring = prop(`ring-${id}`, () => ringGeometry(friendColour(id)), flat);
      ring.position.set(landing.pos.x, landing.pos.y + 0.035, landing.pos.z);
      ring.scale.setScalar(calm ? 1 : 1 + 0.07 * Math.sin(args.seconds * 9));
      ring.renderOrder = 5;
    }
  };

  return {
    group,
    look: () => dawnLook(dawn),
    update(args) {
      const { view, seconds, dt, camera } = args;
      const t = view.drift.t;
      dawn = dawnAt(view.part, t);
      sky.set(dawn, calm ? 0 : seconds);
      land.update(journeyAt(view.part, t), calm ? 0 : seconds);
      remember(view);
      strangers(view, t, args);
      neighbours(seconds);

      const tip = view.part === 'board' ? tipAt(Infinity) : view.part === 'sunrise' ? tipAt(t) : 0;
      basket.position.set(PIVOT.x, view.basketY + PIVOT.y, 0);
      basket.rotation.z = tip;
      sag(smooth(0.1, 1.3, tip));
      const strength = flameStrength(view, t, seconds);
      groupFlame.set(strength);
      groupFlame.group.userData.strength = strength;
      groupCloth.uniforms.glow.value = strength;
      groupCloth.uniforms.time.value = seconds;
      if (fire) fire.intensity = 9 * strength;
      // The pilot climbs out as the basket goes over.
      if (tip > 0.3) {
        pilot.root.position.set(1.2, view.basketY - 0.2, 3.3);
        pilot.root.rotation.y = 0.5;
      } else {
        pilot.root.position.set(PILOT.x, view.basketY, PILOT.z);
        pilot.root.rotation.y = PILOT.yaw;
      }
      pilot.update(seconds, dt, camera.distanceTo(pilot.root.position), calm);

      marks(view, args);
      friends(view, args);
    },
    dispose() {
      for (const mesh of props.values()) mesh.geometry.dispose();
      for (const item of owned) item.dispose();
      owned.length = 0;
      group.clear();
    },
  };
}
