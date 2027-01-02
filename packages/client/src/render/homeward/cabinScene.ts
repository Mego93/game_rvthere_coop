import type { Appearance, CharacterId, Emote } from '@lodgy/shared';
import * as THREE from 'three';
import type { HumanLook } from '../humanRig';
import type { TerminalAssets } from '../terminal/terminalAssets';
import { createOutside, OUTSIDE_SIZE, type OutsideLayer } from './cabinOutside';
import { buildCabinSet, CABIN, createFolded, WINDOW_X } from './cabinSet';
import { coffeeCup, createFlyers, glassOfWater, glowTexture, lapBlanket, paperBag, sleepBlanket, trayTable, zedTexture } from './cabinThings';
import { createSideCamera, disposeTree } from './homewardKit';
import { createFriends, type Friends } from './homewardPeople';
import { FLIGHT_PART_SECONDS, type HomeFlightEffect as FlightEffect, type HomeFlightView as FlightView, type LuizThing, type PictureId } from '@lodgy/shared';

// The flight seen from the side: give it the flight's view each frame, and draw `root` with `camera`.

export interface CabinOptions {
  // Phones and software GL.
  lite: boolean;
  me: CharacterId;
  present: readonly CharacterId[];
  appearances?: Partial<Record<CharacterId, Appearance>>;
  reducedMotion?: boolean;
  // The files of the airport's models, when they are already loaded.
  model?: TerminalAssets | null;
}

export interface CabinScene {
  root: THREE.Group;
  camera: THREE.PerspectiveCamera;
  // Draws the cabin again with the files that loaded; until then the seats and galley are plain ones.
  build(assets: TerminalAssets | null): void;
  // The week's picture of each index of the look back; null until it is drawn. The scene does not free them.
  // Who is on board now; `options.present` is who was at the start.
  setPresent(ids: readonly CharacterId[]): void;
  setPictures(textureOf: (index: number) => THREE.Texture | null): void;
  update(view: FlightView, seconds: number, aspect: number): void;
  react(effects: readonly FlightEffect[]): void;
  // A friend's emote, for those the players make during the look back.
  emote(id: CharacterId, emote: Emote): void;
  dispose(): void;
}

export const CABIN_VIEW = Object.freeze({ width: 9.8, height: 4.4 });
// Left to right.
export const CABIN_SEATS: readonly CharacterId[] = ['huu', 'sounile', 'rafael', 'luiz', 'nandan', 'alexander'];
const LUIZ_SEAT = 3;
// Facing +x, turned toward the camera so that faces show; in the look back, round to the windows.
const SEATED_YAW = Math.PI / 2 - 0.75;
const luizYaw = SEATED_YAW + 0.1;
const WINDOW_YAW = Math.PI / 2 + 0.3;
const GREEN = new THREE.Color(0x7fbf4a);
// A little larger than in the game, so that faces read from the side.
const FIGURE_SCALE = 1.16;
const WARM = new THREE.Color(0xffb877);
const FADE_SECONDS = 1.4;

const green = (_id: CharacterId, look: HumanLook): HumanLook => ({ ...look, skin: `#${new THREE.Color(look.skin).lerp(GREEN, 0.65).getHexString()}` });
const clamp = (v: number) => Math.min(1, Math.max(0, v));

// The light each set throws back into the cabin, near the average of its picture.
export const PICTURE_TINTS: Readonly<Record<PictureId, number>> = {
  golf: 0xa9e08a, coffee: 0xe8a86a, buggy: 0xf29a52, tailor: 0xd9a878, souk: 0xf0a04a, dinner: 0xffa860, casino: 0xe89a6a, massage: 0xe6a0b8,
  yell: 0xf28a5a, faint: 0xb99ae6, carReturn: 0x9ac4ee, lounge: 0xe0b48a, boarding: 0x8fc0f0, road: 0xf0c478, villa: 0x8fd6d0, medina: 0xf09a6a,
  palms: 0xb6d878, mountains: 0x9fb4f0, sunset: 0xff8a5c,
};

// The camera's two framings, in metres shown on the wall of the row: `x` the middle, `y` the height of the picture's centre.
const ROW = { x: 0.3, y: 1.25, width: CABIN_VIEW.width, height: CABIN_VIEW.height };
// A little left of the windows' middle and wide enough to keep the friend in the first seat whole.
const WINDOWS = { x: 0.2, y: 1.02, width: 9, height: 3.6 };
// Seconds to go from one to the other.
const ZOOM_SECONDS = 2.8;
const ZOOM_SECONDS_CALM = 6;

export function createCabinScene(options: CabinOptions): CabinScene {
  const root = new THREE.Group();
  root.name = 'cabin-scene';
  const { me } = options;
  // The camera reads these each frame, so changing them moves it.
  const framing: Parameters<typeof createSideCamera>[0] = { width: ROW.width, height: ROW.height, middle: 0, reducedMotion: options.reducedMotion };
  const eye = createSideCamera(framing);
  // 0 the row .. 1 the windows.
  let zoom = 0;
  const aim = (seconds: number, aspect: number, part: FlightView['part']) => {
    const step = seconds / (options.reducedMotion ? ZOOM_SECONDS_CALM : ZOOM_SECONDS);
    zoom = clamp(zoom + (part === 'lookback' ? step : -step));
    const k = zoom * zoom * (3 - 2 * zoom);
    const mix = (key: 'x' | 'y' | 'width' | 'height') => ROW[key] + (WINDOWS[key] - ROW[key]) * k;
    framing.width = mix('width');
    framing.height = mix('height');
    eye.update(mix('x'), mix('y'), seconds, aspect);
  };
  const owned: { dispose(): void }[] = [];

  const sky = new THREE.HemisphereLight(0xfff1de, 0x6a5560, 1.9);
  const lamp = new THREE.DirectionalLight(0xffe4c0, 1.3);
  lamp.position.set(1.5, 3, 4);
  const screen = new THREE.PointLight(0xffb877, 0, 9, 1.2);
  screen.position.set(0.3, 1.7, 0.8);
  // The windows' own light, rimming those who look into them.
  const rim = new THREE.DirectionalLight(0xffb877, 0);
  rim.position.set(2, 1.2, -2);
  root.add(sky, lamp, screen, rim);

  const outside = createOutside();
  root.add(outside.mesh);

  let set: THREE.Group | null = null;
  let disposed = false;
  const build = (assets: TerminalAssets | null) => {
    if (disposed) return;
    if (set) {
      root.remove(set);
      disposeTree(set);
    }
    set = buildCabinSet(assets);
    root.add(set);
  };
  build(options.model ?? null);

  const friends = createFriends(['luiz'], { appearances: options.appearances, lite: options.lite });
  const ill = createFriends(['luiz'], { appearances: options.appearances, lite: options.lite, look: green });
  root.add(friends.group, ill.group);
  friends.get('luiz')!.root.scale.setScalar(FIGURE_SCALE);
  ill.get('luiz')!.root.scale.setScalar(FIGURE_SCALE);

  const folded = createFolded();
  root.add(folded);
  // Who sits in the row now; a figure is made the first time its friend is there, and Luiz's seat is never empty.
  let seated: CharacterId[] = [];
  const setPresent = (ids: readonly CharacterId[]) => {
    if (disposed) return;
    seated = CABIN_SEATS.filter((id) => id === 'luiz' || ids.includes(id));
    let blankets = 0;
    CABIN_SEATS.forEach((id, i) => {
      const here = seated.includes(id);
      if (!here) folded.setMatrixAt(blankets++, new THREE.Matrix4().makeTranslation(CABIN.seats[i]!, 0, 0));
      if (here && !friends.get(id)) {
        friends.add(id);
        friends.get(id)!.root.scale.setScalar(FIGURE_SCALE);
      }
      if (id !== 'luiz') friends.visible(id, here);
    });
    folded.count = blankets;
    folded.visible = blankets > 0;
    folded.instanceMatrix.needsUpdate = true;
    friends.label(me, false);
    ill.label(me, false);
  };
  setPresent(options.present);

  const luizX = CABIN.seats[LUIZ_SEAT]!;
  const tray = trayTable();
  tray.position.set(luizX + 0.55, 0.76, CABIN.seatZ + 0.06);
  const glass = glassOfWater();
  const blanket = lapBlanket();
  const bag = paperBag();
  const cover = sleepBlanket();
  const coffee = coffeeCup();
  const things = [tray, glass, blanket, bag, cover, coffee];
  root.add(...things);

  const flyers = createFlyers();
  root.add(flyers.group);

  const soft = glowTexture();
  const zed = zedTexture();
  if (soft) owned.push(soft);
  if (zed) owned.push(zed);
  const sprite = (name: string, map: THREE.Texture | null, extra: THREE.SpriteMaterialParameters = {}) => {
    const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false, opacity: map ? 1 : 0, ...extra });
    owned.push(material);
    const made = new THREE.Sprite(material);
    made.name = name;
    made.visible = false;
    made.renderOrder = 6;
    root.add(made);
    return made;
  };
  const halo = sprite('halo', soft, { color: 0xffd86b, blending: THREE.AdditiveBlending, depthTest: false });
  const zeds = [0, 1, 2].map((i) => sprite(`zed-${i}`, zed, { depthTest: false }));

  // The picture's colour thrown on the wall, the bins and the seats under each window.
  const spill = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.7, 0.95),
    new THREE.MeshBasicMaterial({ map: soft, color: 0xffb877, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false, blending: THREE.AdditiveBlending }),
    WINDOW_X.length,
  );
  spill.name = 'spill';
  spill.visible = false;
  spill.renderOrder = 4;
  WINDOW_X.forEach((x, i) => spill.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, CABIN.windowY - CABIN.windowH / 2 - 0.34, CABIN.wall + 0.5)));
  owned.push(spill, spill.geometry, spill.material as THREE.Material);
  root.add(spill);

  let textureOf: (index: number) => THREE.Texture | null = () => null;
    let clock = 0;
  // 0 cabin lit .. 1 lights down.
  let low = 0;
  let look = 0;
  let shownHeld: Record<LuizThing, number> = { water: 0, blanket: 0, bag: 0 };
  let lastPicture: THREE.Texture | null = null;
  let roll = 0;
  let speed = 0;
  let neck: THREE.Quaternion | null = null;
  const tone = new THREE.Color(WARM);
  // The same light on the friends, never greener than red: only Luiz's illness is green.
  const onFaces = new THREE.Color(WARM);
  const tint = new THREE.Color();
  const hand = new THREE.Vector3();
  const head = new THREE.Vector3();

  const showOutside = (view: FlightView, seconds: number) => {
    const still = options.reducedMotion === true;
    const cloud: OutsideLayer = { map: outside.cloud, colour: 0x2b3566, shift: still ? 0 : clock * 0.035, zoom: 1 };
    const drift = still ? 0 : 1;
    // At most 4 cm sideways and 2 % nearer, from the middle, so that nothing in it is cut.
    const picture = (index: number, through: number): OutsideLayer => ({
      map: textureOf(index), colour: PICTURE_TINTS[view.pictures[index]?.picture ?? 'sunset'] ?? 0x7a5a92,
      shift: ((through - 0.5) * 0.04 * drift) / OUTSIDE_SIZE.width, zoom: 1 / (1 + 0.02 * through * drift),
    });
    if (view.part === 'turbulence') {
      // Two quick flashes now and then, far off in the cloud.
      const beat = (clock % 6.3) / 6.3;
      const flash = still ? 0 : (Math.exp(-((beat - 0.1) ** 2) * 6000) + 0.6 * Math.exp(-((beat - 0.15) ** 2) * 9000)) * 0.55;
      outside.show(cloud, cloud, 0, { flash });
    } else if (view.part === 'lookback') {
      const index = view.picture ?? 0;
      const each = view.pictures.length > 0 ? FLIGHT_PART_SECONDS.lookback / view.pictures.length : 10;
      const into = view.through * each;
      const before = index > 0 ? picture(index - 1, 1) : cloud;
      const now = picture(index, view.through);
      outside.show(before, now, clamp(into / FADE_SECONDS));
      lastPicture = now.map;
    } else {
      // The city slides and rises as the plane comes down, then the runway rushes by and slows.
      const down = clamp(view.t / 20);
      const paris: OutsideLayer = { map: outside.paris, colour: 0x6a5a8a, shift: -0.04 + down * 0.08 * drift, rise: 0.17 - down * 0.25, zoom: 0.92 };
      const before: OutsideLayer = { map: lastPicture, colour: 0x4a5a82, shift: 0 };
      const wanted = view.landed ? 0.25 : view.t > 16 ? 3.2 : 0;
      speed += (wanted - speed) * (1 - Math.exp(-(view.landed ? 0.45 : 1.5) * seconds));
      roll += speed * seconds * drift;
      outside.show(before, paris, clamp(view.t / 2.5), { runway: clamp((view.t - 15) / 3), roll, stretch: speed * 2.2 });
    }
  };

  const seat = (view: FlightView, seconds: number) => {
    const turbulent = view.part === 'turbulence' && !view.done;
    const still = options.reducedMotion === true;
    const cured = view.luiz === 'cured';
    CABIN_SEATS.forEach((id, i) => {
      if (!seated.includes(id)) return;
      const isLuiz = id === 'luiz';
      const x = CABIN.seats[i]! + 0.12;
      // Each turns a little differently, so the row does not look copied.
      const own = isLuiz ? 0.1 : ((i * 37) % 5) * 0.05 - 0.1;
      let yaw = SEATED_YAW + own + (WINDOW_YAW - SEATED_YAW) * look * (isLuiz ? 0 : 1);
      if (isLuiz && cured) yaw = 0.25;
      const group: Friends = isLuiz && view.luiz === 'ill' ? ill : friends;
      if (isLuiz) {
        friends.visible('luiz', view.luiz !== 'ill');
        ill.visible('luiz', view.luiz === 'ill');
      }
      if (isLuiz && cured) group.place(id, { x: luizX + 0.14, y: 0, z: 0.82, yaw });
      else group.place(id, { x, y: 0, z: CABIN.seatZ, yaw });
      group.motion(id, isLuiz && cured ? 'idle' : 'sit');
      const friend = group.get(id)!;
      const sway = turbulent && !still ? Math.sin(clock * 7 + i * 1.7) * 0.025 + Math.sin(clock * 3.1 + i) * 0.02 : 0;
      friend.root.rotation.z = isLuiz && view.luiz === 'asleep' ? 0.1 : sway;
      if (isLuiz) {
        group.bend(id, cured ? null : view.luiz === 'ill' ? { arms: -0.55, spine: 0.14 } : { arms: -0.15, spine: -0.06 });
      } else group.bend(id, turbulent ? { arms: -0.75 - Math.sin(clock * 5 + i * 2) * 0.12, spine: -0.04 } : null);
    });
  };

  const update = (view: FlightView, seconds: number, aspect: number) => {
    if (disposed) return;
    clock += seconds;
    const still = options.reducedMotion === true;
    const ease = (rate: number) => 1 - Math.exp(-rate * seconds);
    const turbulent = view.part === 'turbulence' && !view.done;
    look += ((view.part === 'lookback' ? 1 : 0) - look) * ease(2);
    low += ((view.part === 'lookback' ? 1 : view.part === 'landing' ? 0.45 : 0) - low) * ease(1.5);

    // Neck first: what was tipped last frame is put back before the clip moves it again.
    const sleeper = friends.get('luiz')?.human ?? null;
    if (neck && sleeper) sleeper.bones.neck.quaternion.copy(neck);
    neck = null;
    seat(view, seconds);
    friends.update(seconds, clock);
    ill.update(seconds, clock);
    if (view.luiz === 'asleep' && sleeper) {
      neck = sleeper.bones.neck.quaternion.clone();
      sleeper.bones.neck.rotateX(0.35);
      sleeper.bones.neck.rotateZ(0.2);
      sleeper.root.parent!.updateMatrixWorld(true);
    }

    // Lights: flickering in the cloud, down for the look back, half up over Paris.
    const flicker = turbulent && !still && Math.sin(clock * 2.3) > 0.93 && Math.sin(clock * 37) > 0 ? 0.72 : 1;
    const level = (1 - 0.66 * low) * flicker;
    for (const child of [...(set?.children ?? []), folded]) {
      const material = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      if (material.name === 'sky') continue;
      if (material.name === 'glow') material.color.setRGB(level * (1 - low * 0.3), level * (1 - low * 0.45), level * (1 - low * 0.55));
      // The whole cabin takes a little of the picture's colour.
      else material.color.setRGB(level, level, level).lerp(tint.copy(tone).multiplyScalar(level * 1.25), 0.36 * look);
    }
    for (const mesh of [tray, glass, blanket, bag, cover, ...flyers.group.children as THREE.Mesh[]]) (mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.45 + 0.55 * level);
    sky.intensity = 1.9 * (1 - 0.6 * low) * flicker;
    lamp.intensity = 1.3 * (1 - 0.8 * low) * flicker;

    const shownNow = view.part === 'lookback' && view.picture !== null ? view.pictures[view.picture]?.picture : undefined;
    tone.lerp(shownNow ? tint.setHex(PICTURE_TINTS[shownNow]) : WARM, ease(2.5));
    onFaces.copy(tone).g = Math.min(tone.g, tone.r);
    sky.color.setHex(0xfff1de).lerp(onFaces, 0.6 * look);
    screen.color.copy(onFaces);
    screen.intensity = 9 * look;
    rim.color.copy(onFaces);
    rim.intensity = 3.2 * look;
    spill.visible = look > 0.02 && soft !== null;
    const paint = spill.material as THREE.MeshBasicMaterial;
    paint.color.copy(tone);
    paint.opacity = 0.4 * look;

    showOutside(view, seconds);

    // Luiz's things.
    const awake = view.luiz !== 'cured';
    tray.visible = view.part !== 'landing';
    const holder = ill.get('luiz')?.human;
    if (holder) holder.bones.handRight.getWorldPosition(hand);
    else hand.set(luizX + 0.35, 0.75, CABIN.seatZ + 0.25);
    const places: Record<LuizThing, { mesh: THREE.Mesh; x: number; y: number; z: number }> = {
      water: { mesh: glass, x: luizX + 0.57, y: 0.78, z: CABIN.seatZ + 0.08 },
      // Its profile is in the figure's frame, so it sits at his feet.
      blanket: { mesh: blanket, x: luizX + 0.12, y: 0, z: CABIN.seatZ },
      bag: { mesh: bag, x: hand.x + 0.05, y: hand.y + 0.06, z: hand.z + 0.1 },
    };
    const lift = [['water', 0.52, 0.55, 1.05], ['blanket', -0.25, 0.75, 0.72], ['bag', -0.6, 0.85, 1.2]] as const;
    for (const [name, dx, dz, dy] of lift) {
      const spot = places[name];
      shownHeld[name] += ((turbulent && !view.held[name] ? 1 : 0) - shownHeld[name]) * ease(5);
      const off = shownHeld[name];
      const wobble = still ? 0 : Math.sin(clock * 4 + dy * 7);
      spot.mesh.position.set(spot.x + off * (dx + wobble * 0.08), spot.y + off * (dy + wobble * 0.07), spot.z + off * dz * 0.5);
      spot.mesh.rotation.set(off * wobble * 0.25, (name === 'blanket' ? luizYaw : 0) + off * clock * (still ? 0 : 0.8), off * (0.4 + wobble * 0.35));
      spot.mesh.scale.setScalar(name === 'blanket' ? FIGURE_SCALE : 1.15);
      spot.mesh.visible = turbulent;
    }
    cover.visible = view.luiz === 'asleep';
    cover.position.set(luizX + 0.12, 0, CABIN.seatZ);
    cover.rotation.y = luizYaw;
    cover.scale.setScalar(FIGURE_SCALE);

    const thingNow = turbulent && view.beat ? places[view.beat.thing] : null;
    halo.visible = thingNow !== null && awake;
    if (thingNow) {
      const near = clamp(1 - view.beat!.in);
      halo.position.copy(thingNow.mesh.position);
      // The blanket's own origin is at his feet.
      halo.position.y += view.beat!.thing === 'water' ? 0.09 : view.beat!.thing === 'blanket' ? 0.62 : 0;
      halo.position.x += view.beat!.thing === 'blanket' ? 0.2 : 0;
      halo.scale.setScalar(0.85 - near * 0.4 + (still ? 0 : Math.sin(clock * 9) * 0.03));
      (halo.material as THREE.SpriteMaterial).opacity = soft ? 0.15 + near * 0.45 : 0;
    }

    const cup = view.part === 'landing' && view.luiz === 'cured';
    coffee.visible = cup;
    const standing = friends.get('luiz');
    if (cup && standing) {
      if (standing.human) {
        standing.human.bones.handLeft.getWorldPosition(hand);
        coffee.position.set(hand.x + 0.04, hand.y + 0.02, hand.z + 0.1);
      } else coffee.position.set(luizX + 0.55, 0.85, 1.05);
      // One arm up, waving at the city, every three seconds again.
      friends.emote('luiz', 'wave', clock - (view.t % 3));
    }

    zeds.forEach((z, i) => {
      z.visible = view.luiz === 'asleep';
      const k = ((still ? 0.4 : clock * 0.33) + i / 3) % 1;
      // Up and to the left, over the wall between two windows, clear of his face.
      head.set(luizX + 0.08, 1.5, CABIN.seatZ + 0.2);
      z.position.set(head.x - k * 0.42 + Math.sin(k * 7) * 0.04, head.y + k * 0.75, head.z);
      z.scale.setScalar(0.11 + k * 0.14);
      (z.material as THREE.SpriteMaterial).opacity = zed ? Math.sin(Math.min(1, k * 1.15) * Math.PI) : 0;
    });
    // No names over the week's pictures.
    for (const id of seated) if (id !== me) {
      friends.label(id, view.part !== 'lookback');
      if (id === 'luiz') ill.label(id, view.part !== 'lookback');
    }

    flyers.update(turbulent ? view.flying : 0, seconds, still ? clock * 0.35 : clock);

    if (turbulent) eye.shake(0.1 + (view.flying / 12) * 0.25);
    aim(seconds, aspect, view.part);
    outside.follow(eye.camera.position);
  };

  aim(0, 16 / 9, 'turbulence');
  outside.follow(eye.camera.position);

  return {
    root,
    camera: eye.camera,
    build,
    setPresent,
    setPictures(next) {
      textureOf = next;
    },
    update,
    emote: (id, emote) => friends.emote(id, emote, clock),
    react(effects) {
      if (disposed) return;
      for (const effect of effects) {
        if (effect.kind === 'missed') eye.shake(0.25 + effect.share * 0.45);
        else if (effect.kind === 'slipped') eye.shake(0.55);
        else if (effect.kind === 'touchdown') eye.shake(1);
      }
    },
    dispose() {
      disposed = true;
      disposeTree(folded);
      folded.dispose();
      if (set) disposeTree(set);
      for (const mesh of things) disposeTree(mesh);
      flyers.dispose();
      outside.dispose();
      friends.dispose();
      ill.dispose();
      for (const item of owned) item.dispose();
      screen.dispose();
      lamp.dispose();
      rim.dispose();
      root.clear();
    },
  };
}

