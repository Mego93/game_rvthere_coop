import type { Appearance, CharacterId, Emote } from '@lodgy/shared';
import * as THREE from 'three';
import type { HumanLook } from '../humanRig';
import type { TerminalAssets } from '../terminal/terminalAssets';
import { createOutside, type OutsideLayer } from './cabinOutside';
import { buildCabinSet, CABIN, WINDOW_X } from './cabinSet';
import { coffeeCup, createFlyers, glassOfWater, glowTexture, lapBlanket, paperBag, sleepBlanket, trayTable, zedTexture } from './cabinThings';
import { createSideCamera, disposeTree } from './homewardKit';
import { createFriends, type Friends } from './homewardPeople';
import { FLIGHT_PART_SECONDS, type FlightEffect, type FlightView, type LuizThing } from './shared';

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
  setPictures(textureOf: (index: number) => THREE.Texture | null): void;
  update(view: FlightView, seconds: number, aspect: number): void;
  react(effects: readonly FlightEffect[]): void;
  // A friend's emote, for those the players make during the look back.
  emote(id: CharacterId, emote: Emote): void;
  dispose(): void;
}

export const CABIN_VIEW = Object.freeze({ width: 10.2, height: 5.4, middle: 1.25 });
// The middle of the row of seats and windows.
const CABIN_MIDDLE = 0.22;
// Left to right.
export const CABIN_SEATS: readonly CharacterId[] = ['huu', 'sounile', 'rafael', 'luiz', 'nandan', 'alexander'];
const LUIZ_SEAT = 3;
// Facing +x, turned toward the camera so that faces show; in the look back, round to the windows.
const SEATED_YAW = Math.PI / 2 - 0.75;
const luizYaw = SEATED_YAW + 0.1;
const WINDOW_YAW = Math.PI / 2 - 0.05;
const GREEN = new THREE.Color(0x7fbf4a);
// A little larger than in the game, so that faces read from the side.
const FIGURE_SCALE = 1.16;
const WARM = new THREE.Color(0xffb877);
const FADE_SECONDS = 1.4;

const green = (_id: CharacterId, look: HumanLook): HumanLook => ({ ...look, skin: `#${new THREE.Color(look.skin).lerp(GREEN, 0.65).getHexString()}` });
const clamp = (v: number) => Math.min(1, Math.max(0, v));

// The light a picture throws back into the cabin: its average, or a warm evening where it cannot be read.
function averageOf(texture: THREE.Texture): THREE.Color {
  const out = WARM.clone();
  if (typeof document === 'undefined' || !texture.image) return out;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d');
    if (!context) return out;
    context.drawImage(texture.image as CanvasImageSource, 0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    out.setRGB(r! / 255, g! / 255, b! / 255, THREE.SRGBColorSpace);
    const top = Math.max(out.r, out.g, out.b);
    // A dark picture still lights the faces.
    return top > 0.02 ? out.multiplyScalar(0.9 / top).lerp(WARM, 0.2) : WARM.clone();
  } catch {
    return out;
  }
}

export function createCabinScene(options: CabinOptions): CabinScene {
  const root = new THREE.Group();
  root.name = 'cabin-scene';
  const { present, me } = options;
  const eye = createSideCamera({ ...CABIN_VIEW, reducedMotion: options.reducedMotion });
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
  const build = (assets: TerminalAssets | null) => {
    if (set) {
      root.remove(set);
      disposeTree(set);
    }
    set = buildCabinSet(assets, CABIN_SEATS.map((id) => id !== 'luiz' && !present.includes(id)));
    root.add(set);
  };
  build(options.model ?? null);

  const seated = CABIN_SEATS.filter((id) => id === 'luiz' || present.includes(id));
  const friends = createFriends(seated, { appearances: options.appearances, lite: options.lite });
  const ill = createFriends(['luiz'], { appearances: options.appearances, lite: options.lite, look: green });
  root.add(friends.group, ill.group);
  for (const id of seated) friends.get(id)?.root.scale.setScalar(FIGURE_SCALE);
  ill.get('luiz')?.root.scale.setScalar(FIGURE_SCALE);
  friends.label(me, false);
  ill.label(me, false);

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
    new THREE.PlaneGeometry(2.0, 1.3),
    new THREE.MeshBasicMaterial({ map: soft, color: 0xffb877, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false, blending: THREE.AdditiveBlending }),
    WINDOW_X.length,
  );
  spill.name = 'spill';
  spill.visible = false;
  spill.renderOrder = 4;
  WINDOW_X.forEach((x, i) => spill.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, CABIN.windowY - CABIN.windowH / 2 - 0.5, CABIN.wall + 0.5)));
  owned.push(spill, spill.geometry, spill.material as THREE.Material);
  root.add(spill);

  let textureOf: (index: number) => THREE.Texture | null = () => null;
  const colours = new WeakMap<THREE.Texture, THREE.Color>();
  const colourOf = (texture: THREE.Texture | null) => {
    if (!texture) return WARM;
    let found = colours.get(texture);
    if (!found) colours.set(texture, (found = averageOf(texture)));
    return found;
  };

  let clock = 0;
  // 0 cabin lit .. 1 lights down.
  let low = 0;
  let look = 0;
  let shownHeld: Record<LuizThing, number> = { water: 0, blanket: 0, bag: 0 };
  let lastPicture: THREE.Texture | null = null;
  let roll = 0;
  let speed = 0;
  let neck: THREE.Quaternion | null = null;
  const tone = new THREE.Color();
  const hand = new THREE.Vector3();
  const head = new THREE.Vector3();

  const showOutside = (view: FlightView, seconds: number) => {
    const still = options.reducedMotion === true;
    const cloud: OutsideLayer = { map: outside.cloud, colour: 0x2b3566, shift: still ? 0 : clock * 0.035, zoom: 1 };
    const drift = still ? 0 : 1;
    const picture = (index: number, through: number): OutsideLayer => ({ map: textureOf(index), colour: [0x4a6fa0, 0xa0664a, 0x4d8a6a, 0x7a5a92][index % 4]!, shift: (through - 0.5) * 0.045 * drift });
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
      const paris: OutsideLayer = { map: outside.paris, colour: 0x6a5a8a, shift: -0.06 + down * 0.12 * drift, rise: 0.2 - down * 0.3, zoom: 0.9 };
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
      if (isLuiz && cured) group.place(id, { x: luizX + 0.2, y: 0, z: 0.82, yaw });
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
    set?.children.forEach((child) => {
      const material = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      if (material.name === 'sky') return;
      if (material.name === 'glow') material.color.setRGB(level * (1 - low * 0.3), level * (1 - low * 0.45), level * (1 - low * 0.55));
      else material.color.setRGB(level * (1 - low * 0.1), level * (1 - low * 0.06), level * (1 + low * 0.06));
    });
    for (const mesh of [tray, glass, blanket, bag, cover, ...flyers.group.children as THREE.Mesh[]]) (mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.45 + 0.55 * level);
    sky.intensity = 1.9 * (1 - 0.6 * low) * flicker;
    lamp.intensity = 1.3 * (1 - 0.8 * low) * flicker;

    const current = view.part === 'lookback' && view.picture !== null ? textureOf(view.picture) : null;
    tone.lerp(view.part === 'lookback' ? colourOf(current) : WARM, ease(2.5));
    screen.color.copy(tone);
    screen.intensity = 7 * look;
    rim.color.copy(tone);
    rim.intensity = 2.6 * look;
    spill.visible = look > 0.02 && soft !== null;
    const paint = spill.material as THREE.MeshBasicMaterial;
    paint.color.copy(tone);
    paint.opacity = 0.7 * look;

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
      head.set(luizX + 0.22, 1.45, CABIN.seatZ + 0.2);
      z.position.set(head.x + k * 0.45 + Math.sin(k * 7) * 0.06, head.y + k * 0.8, head.z);
      z.scale.setScalar(0.14 + k * 0.2);
      (z.material as THREE.SpriteMaterial).opacity = zed ? Math.sin(Math.min(1, k * 1.15) * Math.PI) : 0;
    });
    // No names over the week's pictures.
    for (const id of seated) if (id !== me) {
      friends.label(id, view.part !== 'lookback');
      if (id === 'luiz') ill.label(id, view.part !== 'lookback');
    }

    flyers.update(turbulent ? view.flying : 0, seconds, still ? clock * 0.35 : clock);

    if (turbulent) eye.shake(0.1 + (view.flying / 12) * 0.25);
    eye.update(CABIN_MIDDLE, 0, seconds, aspect);
  };

  eye.update(CABIN_MIDDLE, 0, 0, 16 / 9);

  return {
    root,
    camera: eye.camera,
    build,
    setPictures(next) {
      textureOf = next;
    },
    update,
    emote: (id, emote) => friends.emote(id, emote, clock),
    react(effects) {
      for (const effect of effects) {
        if (effect.kind === 'missed') eye.shake(0.25 + effect.share * 0.45);
        else if (effect.kind === 'slipped') eye.shake(0.55);
        else if (effect.kind === 'touchdown') eye.shake(1);
      }
    },
    dispose() {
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

