import type { Appearance, CharacterId, Emote, LoungeView } from '@lodgy/shared';
import * as THREE from 'three';
import type { Look } from '../conditions';
import type { ModelKey } from '../modelManifest';
import { instantiate } from '../models';
import type { TerminalAssets } from '../terminal/terminalAssets';
import type { Pour } from '../terminal/terminalModels';
import { createSurfaces } from '../terminal/terminalSurfaces';
import { LoungeBatch } from './loungeBatch';
import { freeMeshes } from './loungeKit';
import { createPeople, REVIEW } from './loungePeople';
import { buffet, dressForm, lightPatch, mirror, picture, ringLight, trolley, tripod } from './loungeProps';
import { buildLoungeSet, loungeSignSurfaces, LUIZ_CHAIR, luizSeat } from './loungeSet';

// The lounge seen from the side: give it the lounge's view each frame and draw `root` with `camera`.

// The numbers of the trolley run's camera, a little wider so that who stands at either end of the hall is whole; `width` and `height` are what the picture shows at the lane itself.
export const LOUNGE_CAMERA = Object.freeze({ width: 17.6, height: 9, fov: 30, tilt: (7 * Math.PI) / 180, middle: 2.75 });
export const viewHeight = (aspect: number): number => Math.max(LOUNGE_CAMERA.height, LOUNGE_CAMERA.width / aspect);

// Where the things of the videos stand.
export const PLACES = Object.freeze({ tripodZ: 1.4, aside: 1.3, lightZ: -0.75, buffet: { x: -1.3, z: -2.35 }, mirror: { x: -2.2, z: -2.3 }, form: { x: -0.55, z: -1.95 } });

export interface LoungeSceneOptions {
  // Phones and software GL.
  lite: boolean;
  me: CharacterId;
  appearances?: Partial<Record<CharacterId, Appearance>>;
  reducedMotion?: boolean;
  // Where the models that come with the page are taken from.
  game?: (key: ModelKey) => THREE.Object3D | null;
}

export interface LoungeScene {
  root: THREE.Group;
  camera: THREE.PerspectiveCamera;
  // Draws everything again with the files that loaded; until then the building stands without its furniture.
  build(assets: TerminalAssets | null): void;
  update(view: LoungeView, seconds: number, aspect: number): void;
  // Words over a friend's head, and his emote.
  say(id: CharacterId, text: string): void;
  emote(id: CharacterId, emote: Emote): void;
  // The next update shows everything where it is, without easing.
  snap(): void;
  dispose(): void;
}

// The game's lights and fog for this place: the lounge carries its own light in its colours, and its own lamps for the figures.
export function loungeLook(look: Look): Look {
  return { ...look, sky: 0xdde5ea, sunIntensity: 0, ambient: 0, environmentIntensity: 0, backgroundIntensity: 1, hdriBackground: false, exposure: 1, rain: false, headlights: false, playerLights: false, fog: { colour: 0xdde5ea, near: 400, far: 500 } };
}

export function createLoungeScene(options: LoungeSceneOptions): LoungeScene {
  const root = new THREE.Group();
  root.name = 'lounge';
  const camera = new THREE.PerspectiveCamera(LOUNGE_CAMERA.fov, 16 / 9, 1, 260);
  camera.rotation.x = -LOUNGE_CAMERA.tilt;
  const place = (aspect: number) => {
    const distance = viewHeight(aspect) / 2 / Math.tan((LOUNGE_CAMERA.fov * Math.PI) / 360);
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    camera.position.set(0, LOUNGE_CAMERA.middle + distance * Math.sin(LOUNGE_CAMERA.tilt), distance * Math.cos(LOUNGE_CAMERA.tilt));
    camera.updateMatrixWorld(true);
  };
  place(16 / 9);
  const game = options.game ?? instantiate;
  const surfaces = createSurfaces(null);
  const signs = loungeSignSurfaces(surfaces);
  const own = new Set<THREE.Texture>();
  // The posters' picture is the terminal's, shared.
  for (const s of [...Object.values(surfaces), ...Object.values(signs)]) if (s.map && s !== signs.posters) own.add(s.map);

  const front = new THREE.DirectionalLight(0xfff8ee, 1.9);
  front.position.set(-4, 9, 12);
  const light = new THREE.Group();
  light.add(new THREE.HemisphereLight(0xfbfbfa, 0x9ea2a6, 1.9), front, front.target);

  const make = (assets: TerminalAssets | null) => {
    surfaces.zellige.map = assets?.textures.zellige ?? null;
    const models = assets ? game : null;
    const pour: Pour = { batch: new LoungeBatch(), s: surfaces, textured: new Map() };
    buildLoungeSet(pour, signs, assets ? { assets, game } : null);
    const set = pour.batch.build({ shadows: false }).get('shell')!;
    set.name = 'lounge-set';
    const people = createPeople(pour, models, { me: options.me, appearances: options.appearances ?? {}, reducedMotion: options.reducedMotion === true });
    const ring = ringLight(pour, signs.halo);
    const patch = lightPatch();
    const stand = tripod(pour);
    const glass = mirror(pour);
    const form = dressForm(pour);
    glass.position.set(PLACES.mirror.x, 0, PLACES.mirror.z);
    glass.rotation.y = 0.25;
    form.position.set(PLACES.form.x, 0, PLACES.form.z);
    const table = buffet(pour, models);
    table.group.position.set(PLACES.buffet.x, 0, PLACES.buffet.z);
    const cart = trolley(pour, models);
    const frame = picture();
    const seat = luizSeat(pour, assets ? { assets, game } : null);
    const props = new THREE.Group();
    props.name = 'lounge-props';
    props.add(ring.group, patch, stand.group, glass, form, table.group, cart, frame.group, seat);
    return { set, people, ring, patch, stand, glass, form, table, cart, frame, seat, props };
  };

  let parts: ReturnType<typeof make> | null = null;
  let now = 0;
  let fresh = true;
  let gone = false;
  // How far the star's things have risen into place, 0 to 1.
  let risen = 0;
  // How far Luiz's chair has come forward for his own video, 0 to 1.
  let ahead = 0;
  let onStage: string | null = null;

  const clear = () => {
    if (!parts) return;
    parts.people.dispose();
    freeMeshes(parts.set);
    (parts.patch.material as THREE.MeshBasicMaterial).map?.dispose();
    parts.props.remove(parts.frame.group);
    freeMeshes(parts.props);
    parts.frame.dispose();
    root.clear();
    parts = null;
  };

  const build = (assets: TerminalAssets | null) => {
    if (gone) return;
    clear();
    parts = make(assets);
    root.add(light, parts.set, parts.props, parts.people.group);
    fresh = true;
  };

  const update = (view: LoungeView, seconds: number, aspect: number) => {
    if (gone || !parts) return;
    place(aspect);
    now += seconds;
    const { ring, patch, stand, glass, form, table, cart, frame, people, seat } = parts;
    const filming = view.phase === 'video';
    const ending = view.phase === 'slide' || view.phase === 'done';
    const kind = view.video && !ending ? view.video.kind : null;
    const k = fresh ? 1 : 1 - Math.exp(-9 * seconds);
    const glide = (object: THREE.Object3D, x: number, y: number, z: number) => object.position.lerp(to.set(x, y, z), k);

    const reviews = (filming || view.phase === 'likes') && view.video?.star === 'luiz';
    ahead += ((reviews ? 1 : 0) - ahead) * k;
    const chairZ = LUIZ_CHAIR.z + (REVIEW.z - LUIZ_CHAIR.z) * ahead;
    seat.position.z = chairZ;
    seat.scale.setScalar(1 + (REVIEW.scale - 1) * ahead);

    frame.group.visible = filming;
    if (filming) frame.set(frame.group.position.x + (view.picture.x - frame.group.position.x) * k, view.video!.seconds);

    const held = view.picture.by !== 'tripod' && view.picture.by !== 'stand';
    // On its own the phone films from beside the star, not from in front of them.
    const solo = view.picture.by === 'tripod';
    const aside = reviews ? REVIEW.aside : PLACES.aside;
    glide(stand.group, solo ? view.picture.x - aside : view.picture.standX, 0, PLACES.tripodZ);
    // Its back to us is what films: turned to look across at the one it stands beside.
    stand.group.rotation.y += ((solo ? -Math.atan2(aside, PLACES.tripodZ) : 0) - stand.group.rotation.y) * k;
    stand.phone.visible = !held;
    stand.group.visible = !ending;

    const carrier = view.light.by ? view.friends.find((f) => f.id === view.light.by) : undefined;
    if (carrier) glide(ring.group, carrier.x + carrier.facing * 0.42, 0, 0.3);
    else glide(ring.group, view.light.x, 0, PLACES.lightZ);
    // Shortened in the arms, so that it hides no face and no name.
    ring.group.scale.setScalar(ring.group.scale.x + ((carrier ? 0.74 : 1) - ring.group.scale.x) * k);
    ring.group.visible = !ending;
    ring.set(view.light.lit);
    // Luiz stars from his chair, and is lit there whether or not anyone holds the lamp.
    patch.visible = reviews || (view.light.lit && filming && view.star !== null);
    if (patch.visible) {
      const seated = view.video!.star === 'luiz';
      patch.position.set(seated ? view.luiz.x : view.star!.x, seated ? LUIZ_CHAIR.height * seat.scale.y : 0, seated ? chairZ + 0.25 : 0);
    }

    if (kind !== onStage) {
      onStage = kind;
      risen = fresh ? 1 : 0;
    }
    risen = fresh ? 1 : Math.min(1, risen + seconds * 2);
    const up = risen * risen * (3 - 2 * risen);
    glass.visible = form.visible = kind === 'sartorial';
    table.group.visible = kind === 'buffet';
    for (const thing of [glass, form, table.group]) thing.scale.setScalar(0.3 + 0.7 * up);
    if (table.group.visible) table.set(view.props.eaten, view.props.dropped);

    cart.visible = view.trolley !== null;
    if (view.trolley) cart.position.set(view.trolley.x, 0, 0);

    people.update(view, seconds, now, fresh, ahead);
    fresh = false;
  };
  const to = new THREE.Vector3();

  build(null);
  return {
    root,
    camera,
    build,
    update,
    say: (id, text) => parts?.people.say(id, text, now),
    emote: (id, emote) => parts?.people.emote(id, emote, now),
    snap() {
      fresh = true;
    },
    dispose() {
      if (gone) return;
      clear();
      gone = true;
      for (const texture of own) texture.dispose();
    },
  };
}
