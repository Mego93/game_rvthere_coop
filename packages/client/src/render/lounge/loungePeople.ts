import { type Emote, CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, PLAYER_RADIUS, defaultAppearance, type Appearance, type CharacterId, type PlayerSnapshot, LOUNGE_PASSER_HURRY, LOUNGE_PASSER_SPEED, LOUNGE_TROLLEY_HANDLE, type LoungeView } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator, type Animator } from '../humanAnimator';
import { HUMAN_SCALE, STRIDE_SPEEDS, type ClipName } from '../humanMotion';
import { createHuman, disposeHuman, lookFor, type Human, type HumanLook } from '../humanRig';
import type { ModelKey } from '../modelManifest';
import { costumeLook, walkRate } from '../palaisFigures';
import { createPlayerMesh, disposePlayerMesh, placePlayerMesh, playEmote, setNameVisible } from '../playerMesh';
import { canvasTexture } from '../signTexture';
import { BUBBLE_SECONDS, showBubble, tickBubble } from '../speechBubble';
import { boundsOf, pourModel, type Pour } from '../terminal/terminalModels';
import { at } from '../terminal/terminalShapes';
import { freeMeshes, piece, rod, soft } from './loungeKit';
import { LOUNGE_POSE_SHAPES, POSE_CARRY_CARD, POSE_FILM, POSE_HOLD_LIGHT, POSE_PUSH, POSE_SLIDING, POSE_SLUMPED, POSE_WAG, createPoser, type Pose, type Poser } from './loungePoses';
import { goldStar, metalCard, morsel, pastryPlate, phone, PICTURE, sparkle, thumb } from './loungeProps';
import { LUIZ_CHAIR } from './loungeSet';

// The friends, Luiz in his armchair, the people passing behind and the airport's man with the trolley.

export interface People {
  group: THREE.Group;
  // `front`: how far Luiz's chair has come forward for his own video, 0 to 1.
  update(view: LoungeView, seconds: number, now: number, snap: boolean, front: number): void;
  say(id: CharacterId, text: string, now: number): void;
  emote(id: CharacterId, emote: Emote, now: number): void;
  dispose(): void;
}

export interface PeopleOptions {
  me: CharacterId;
  appearances: Partial<Record<CharacterId, Appearance>>;
  reducedMotion: boolean;
}

export const STAR_Z = 0.05;
// Where and how large Luiz and his chair are in his own video, and how far to the side a phone on its own stands then.
export const REVIEW = Object.freeze({ z: 0.15, scale: 1.3, aside: 2 });
// Behind the star, so that the one filming never hides what is filmed.
export const FILM_Z = -0.75;
export const PASSER_Z = -1.35;
const NAME_WIDTH = 1.35;
const BUBBLE_WIDTH = 3.4;
const TURN = 0.45;
const SIDE = Math.PI / 2 + 0.5;
// In front of everyone, so that he is plainly in the picture.
const LEAN_Z = 0.8;
const SEAT_Y = 0.06;
// How far to the left of his chair he ends up on the floor.
const SLID_LEFT = 1.25;
const GREEN = new THREE.Color(0x86b343);
const GREEN_STEPS = [0, 0.3, 0.55, 0.78];

const greener = (look: HumanLook, amount: number): HumanLook => ({ ...look, skin: `#${new THREE.Color(look.skin).lerp(GREEN, amount).getHexString()}` });
export const greenStep = (green: number): number => Math.min(3, Math.max(0, Math.ceil(green * 3 - 0.01)));

const BAGS = [0x3d7fb0, 0xd1603f, 0x3f9472, 0x9a5fa0, 0xd9a23c];

const PASSERS = [
  { top: '#33566b', trousers: '#2a2a30', skin: '#a8714a', hair: '#141010', outfit: 'suit', hat: 'none' },
  { top: '#b4543c', trousers: '#4a5568', skin: '#d8a47c', hair: '#6b4a2e', outfit: 'jacket', hat: 'cap' },
  { top: '#d9a23c', trousers: '#2f3b33', skin: '#8a5a38', hair: '#111111', outfit: 'cardigan', hat: 'none' },
  { top: '#6b3a6e', trousers: '#c9b79a', skin: '#c58c64', hair: '#3a2616', outfit: 'hoodie', hat: 'beanie' },
  { top: '#2e6b55', trousers: '#25252c', skin: '#e0b290', hair: '#9a9a98', outfit: 'suit', hat: 'fez' },
] as const;

interface Friend {
  mesh: THREE.Group;
  poser: Poser | null;
  yaw: number;
  x: number;
  z: number;
}

interface Extra {
  root: THREE.Group;
  human: Human;
  animator: Animator;
  poser: Poser;
}

function extra(look: HumanLook, name: string): Extra | null {
  const human = createHuman(look, { whole: true });
  if (!human) return null;
  const root = new THREE.Group();
  root.name = name;
  root.add(human.root);
  return { root, human, animator: createAnimator(human), poser: createPoser(human.root, human.root.scale.y) };
}

// The side camera stands further off than the game's: names are drawn larger, and over whatever stands in the way.
function largeName(name: THREE.Sprite): void {
  name.onBeforeRender = () => {};
  name.scale.set(NAME_WIDTH, NAME_WIDTH / 4, 1);
  name.material.depthTest = false;
  name.renderOrder = 7;
}

// Where two names would lie over each other, the one behind goes up a line. The friends' names are in their figure's frame.
const tagA = new THREE.Vector3();
const tagB = new THREE.Vector3();
function stagger(names: THREE.Sprite[], face: THREE.Vector3 | null): void {
  const shown = names.filter((n) => n.visible).sort((a, b) => b.getWorldPosition(tagA).z - a.getWorldPosition(tagB).z);
  // No name lies over the face given.
  const taken: THREE.Vector3[] = face ? [face] : [];
  for (const name of shown) {
    const at = name.getWorldPosition(new THREE.Vector3());
    let lift = 0;
    for (let tries = 0; tries < 4 && taken.some((o) => Math.abs(o.x - at.x) < NAME_WIDTH * 0.62 && Math.abs(o.y - at.y - lift) < 0.3); tries++) lift += 0.31;
    name.position.y += lift;
    taken.push(at.setY(at.y + lift));
  }
}

// A line of speech on a card with a tail, drawn large enough to be read from the side camera.
function bubble(): { sprite: THREE.Sprite; say(text: string | null): void } {
  const material = new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false, fog: false });
  const sprite = new THREE.Sprite(material);
  sprite.name = 'speech';
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 12;
  sprite.visible = false;
  let shown: string | null = null;
  return {
    sprite,
    say(text) {
      sprite.visible = text !== null;
      if (text === null || text === shown) return;
      shown = text;
      material.map?.dispose();
      const lines: string[] = [''];
      for (const word of text.split(' ')) {
        const line = `${lines.at(-1)} ${word}`.trim();
        if (line.length > 26 && lines.at(-1)) lines.push(word);
        else lines[lines.length - 1] = line;
      }
      const [w, h] = [640, lines.length * 54 + 54];
      material.map = canvasTexture(w, h, (c) => {
        c.fillStyle = '#fff6e4';
        c.beginPath();
        c.roundRect(4, 4, w - 8, h - 32, 26);
        c.fill();
        c.beginPath();
        c.moveTo(w / 2 - 22, h - 30);
        c.lineTo(w / 2 + 22, h - 30);
        c.lineTo(w / 2, h - 2);
        c.fill();
        c.fillStyle = '#2a1d14';
        c.font = '600 44px "Inter Variable", system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        lines.forEach((line, i) => c.fillText(line, w / 2, 44 + i * 54, w - 40));
      });
      material.needsUpdate = true;
      sprite.userData.text = text;
      sprite.scale.set(BUBBLE_WIDTH, (BUBBLE_WIDTH * h) / w, 1);
    },
  };
}

function suitcasePiece(p: Pour, game: ((key: ModelKey) => THREE.Object3D | null) | null): THREE.Group {
  return piece(p, 'bag', new THREE.Vector3(), (pen, own) => {
    const model = game?.('airport.suitcaseRolling');
    if (model) {
      const box = boundsOf(model);
      pourModel(own, model, at(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2), pen.group, pen.zone, { gain: 1.2 });
    } else {
      soft(pen, own.s.plain, 0, 0.32, 0, 0.36, 0.52, 0.22, 0x2f5d8a, { radius: 0.09, smooth: 2 });
      for (const x of [-0.1, 0.1]) rod(pen, own.s.plain, [x, 0.55, 0], [x, 0.78, 0], 0.014, 0x3a3f46);
      rod(pen, own.s.plain, [-0.1, 0.78, 0], [0.1, 0.78, 0], 0.018, 0x3a3f46);
    }
  });
}

export function createPeople(p: Pour, game: ((key: ModelKey) => THREE.Object3D | null) | null, options: PeopleOptions): People {
  const group = new THREE.Group();
  group.name = 'lounge-people';
  const looks = (id: CharacterId) => options.appearances[id] ?? defaultAppearance(id);
  const colour = (id: CharacterId) => PLAYER_COLOURS[CHARACTER_IDS.indexOf(id) % PLAYER_COLOURS.length]!;

  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: p.s.blob.map, color: p.s.blob.map ? 0xffffff : 0x000000, transparent: true, opacity: p.s.blob.map ? 0.6 : 0.25, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }), 16);
  shadows.name = 'shadows';
  shadows.frustumCulled = false;
  shadows.renderOrder = 2;
  group.add(shadows);

  // What a hand holds.
  const card = metalCard(p);
  const things = { card: card.group, plate: pastryPlate(p), morsel: morsel(p), star: goldStar(p), thumbL: new THREE.Group() as THREE.Object3D, thumbR: new THREE.Group() as THREE.Object3D, phone: phone(p) };
  for (const thing of Object.values(things)) {
    thing.visible = false;
    group.add(thing);
  }
  let skin = '';
  const thumbs = (tone: string) => {
    if (tone === skin) return;
    skin = tone;
    for (const key of ['thumbL', 'thumbR'] as const) {
      freeMeshes(things[key]);
      group.remove(things[key]);
      things[key] = thumb(p, new THREE.Color(tone).getHex());
      things[key].visible = false;
      group.add(things[key]);
    }
  };
  const glint = sparkle();
  glint.visible = false;
  group.add(glint);

  const speech = bubble();
  group.add(speech.sprite);

  // Luiz: one figure a shade of green, made as each is first needed.
  const luiz = new THREE.Group();
  luiz.name = 'luiz';
  group.add(luiz);
  const greens: (Extra | null | undefined)[] = [];
  let fallback: THREE.Group | null = null;
  const plain = () => {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(PLAYER_RADIUS * 0.8, 0.6, 4, 12), new THREE.MeshStandardMaterial({ color: colour('luiz') }));
    mesh.position.y = 0.75;
    return new THREE.Group().add(mesh);
  };
  const tagged = createPlayerMesh(CHARACTER_NAMES.luiz, colour('luiz'), looks('luiz'));
  const label = tagged.getObjectByName('label') as THREE.Sprite;
  label.removeFromParent();
  disposePlayerMesh(tagged);
  largeName(label);
  group.add(label);
  let lean = 0;
  // What Luiz says by himself, beside what the rules have him say.
  let aside: { text: string; until: number } | null = null;
  let green: Extra | null = null;

  const friends = new Map<CharacterId, Friend>();
  const passers = new Map<number, { figure: Extra; bag: THREE.Group; yaw: number }>();
  const spare: { figure: Extra; bag: THREE.Group }[] = [];
  let made = 0;
  const tints: THREE.Material[] = [];
  let bagSource: THREE.Group | null = null;
  let staff: Extra | null = null;

  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const left = new THREE.Vector3();
  const right = new THREE.Vector3();
  const head = new THREE.Vector3();

  const turnTo = (from: number, to: number, amount: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

  const snapshot = (id: CharacterId, x: number, z: number, yaw: number): PlayerSnapshot => ({
    playerId: id, pos: { x, y: 0, z }, yaw, seat: null, hands: null, ground: null, walk: { x: 0, z: 0 }, carry: { x: 0, z: 0 }, vy: 0, grounded: true,
    inventory: [null, null, null], slot: 0, hold: null, health: 100, downed: null,
  });

  const hold = (thing: THREE.Object3D, position: THREE.Vector3, yaw = 0) => {
    thing.visible = true;
    thing.position.copy(position);
    thing.rotation.set(0, yaw, 0);
  };

  // The star's own props, at his hands; `yaw` is where he faces, 0 to the camera.
  const dress = (view: LoungeView, poser: Poser, choice: number | null, yaw: number, now: number) => {
    const kind = view.video!.kind;
    poser.world('hand_l', left);
    poser.world('hand_r', right);
    poser.world('Head', head);
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const still = options.reducedMotion;
    const twinkle = (x: number, y: number, z: number, big: number, rate: number) => {
      glint.visible = true;
      glint.position.set(x, y, z);
      glint.scale.setScalar(still ? big : big * (0.75 + 0.35 * Math.abs(Math.sin(now * rate))));
      glint.rotation.z = still ? 0 : now;
    };
    if (kind === 'card') {
      const middle = place.copy(left).add(right).multiplyScalar(0.5);
      middle.x += fx * 0.14;
      middle.z += fz * 0.14 + 0.06;
      // Over his head it must not hide his face.
      if (choice === 1) middle.y += 0.14;
      // Turned to the camera whichever way he stands, so that it can be read.
      hold(things.card, middle, yaw * 0.3);
      if (choice === 1) {
        things.card.rotation.z = 0.12;
        twinkle(middle.x + 0.17, middle.y + 0.11, middle.z + 0.05, 1.1, 5);
      }
    } else if (kind === 'buffet' && choice === 0) hold(things.morsel, place.set(right.x + fx * 0.07, right.y + 0.05, right.z + fz * 0.07));
    else if (kind === 'buffet' && choice === 1) hold(things.plate, place.set(right.x, right.y + 0.06, right.z + 0.02));
    else if (kind === 'buffet' && choice === 2) twinkle(head.x - 0.2, head.y + 0.14, head.z + 0.22, 0.8, 6);
    else if (kind === 'guide' && choice === 2) {
      hold(things.thumbL, place.set(left.x, left.y + 0.07, left.z + 0.05));
      hold(things.thumbR, place.set(right.x, right.y + 0.07, right.z + 0.05));
    } else if (kind === 'review' && choice === 1) hold(things.star, place.set(right.x, right.y + 0.22, right.z));
  };

  const starPose = (view: LoungeView, now: number): { pose: Pose | null; choice: number | null } => {
    if (!view.video || (view.phase !== 'video' && view.phase !== 'likes')) return { pose: null, choice: null };
    const kind = view.video.kind;
    const choice = view.posed?.choice ?? view.asked?.choice ?? null;
    let pose: Pose | null = choice === null ? (kind === 'card' ? POSE_CARRY_CARD : null) : LOUNGE_POSE_SHAPES[kind][choice];
    if (kind === 'card' && choice === 2 && pose) pose = { ...pose, nod: options.reducedMotion ? 0.45 : 0.32 + 0.3 * Math.sin(now * 7) };
    return { pose, choice };
  };

  return {
    group,
    say(id, text, now) {
      if (id === 'luiz') aside = { text, until: now + BUBBLE_SECONDS };
      const friend = friends.get(id);
      if (friend) showBubble(friend.mesh, text, now);
    },
    emote(id, emote, now) {
      if (id === 'luiz') green?.animator.emote(emote, now);
      const friend = friends.get(id);
      if (friend) playEmote(friend.mesh, emote, now);
    },
    update(view, seconds, now, snap, front) {
      const k = snap ? 1 : 1 - Math.exp(-10 * seconds);
      // Poses settle at once when snapped.
      const posing = snap ? 10 : seconds;
      let shade = 0;
      const shadow = (x: number, z: number, w: number, d: number) => {
        shadows.setMatrixAt(shade++, matrix.compose(place.set(x, 0.022, z), turn.identity(), size.set(w, 1, d)));
      };
      for (const thing of Object.values(things)) thing.visible = false;
      glint.visible = false;
      const star = view.video?.star ?? null;
      const starring = view.phase === 'video' || view.phase === 'likes';

      const shown = new Set<CharacterId>(view.friends.map((f) => f.id).filter((id) => id !== 'luiz'));
      for (const [id, friend] of friends) {
        if (shown.has(id)) continue;
        disposePlayerMesh(friend.mesh);
        group.remove(friend.mesh);
        friends.delete(id);
      }
      for (const f of view.friends) {
        if (f.id === 'luiz') continue;
        const order = CHARACTER_IDS.indexOf(f.id);
        const isStar = starring && f.id === star;
        const pushing = view.trolley?.by === f.id;
        const films = f.role === 'film' && view.phase === 'video';
        const lights = f.role === 'light' && view.phase === 'video';
        const z = pushing ? 0 : isStar ? STAR_Z : films ? FILM_Z : -0.42 + (order % 5) * 0.17;
        let friend = friends.get(f.id);
        const born = !friend;
        if (!friend) {
          const mesh = createPlayerMesh(CHARACTER_NAMES[f.id], colour(f.id), looks(f.id));
          mesh.name = `friend-${f.id}`;
          setNameVisible(mesh, f.id !== options.me);
          const name = mesh.getObjectByName('label');
          if (name) largeName(name as THREE.Sprite);
          group.add(mesh);
          const human = mesh.getObjectByName('pelvis') ? mesh.children[0]! : null;
          friends.set(f.id, (friend = { mesh, poser: human ? createPoser(human, HUMAN_SCALE) : null, yaw: 0, x: f.x, z }));
        }
        const moving = Math.abs(f.vx) > 0.05;
        const floor = LUIZ_CHAIR.x - SLID_LEFT;
        const inWay = view.luiz.slid > 0 && !moving && f.x > floor - 0.85 && f.x < floor + 1 && !pushing;
        const fx = inWay ? floor - 0.85 - order * 0.12 : f.x;
        let pose: Pose | null = null;
        let choice: number | null = null;
        let yaw = moving ? -Math.sign(f.vx) * SIDE : Math.PI + f.facing * TURN;
        if (pushing) {
          // Behind the trolley, in profile.
          pose = POSE_PUSH;
          yaw = Math.PI / 2;
        } else if (isStar) {
          ({ pose, choice } = starPose(view, now));
          if (pose) yaw = Math.PI + (friend.poser?.yaw ?? 0);
        } else if (films) {
          pose = POSE_FILM;
          // Facing the one who is filmed, and turned a little to the camera.
          yaw = Math.PI + ((view.star?.x ?? view.picture.x) >= f.x ? 1 : -1) * 1.1;
        } else if (lights) pose = POSE_HOLD_LIGHT;
        if (snap || born) Object.assign(friend, { yaw, x: fx, z });
        // He keeps up with the trolley exactly.
        if (pushing) Object.assign(friend, { yaw, x: f.x, z });
        friend.z += (z - friend.z) * k;
        friend.x += (fx - friend.x) * (snap ? 1 : 1 - Math.exp((inWay ? -4 : -18) * seconds));
        friend.yaw = turnTo(friend.yaw, yaw, snap || born ? 1 : Math.min(1, 9 * seconds));
        friend.poser?.restore();
        placePlayerMesh(friend.mesh, snapshot(f.id, friend.x, friend.z, friend.yaw), seconds, now);
        const drop = friend.poser?.apply(pose, posing) ?? 0;
        tickBubble(friend.mesh, now);
        friend.mesh.position.y = -drop;
        const name = friend.mesh.getObjectByName('label');
        if (name && drop > 0) name.position.y += drop;
        friend.mesh.updateMatrixWorld(true);
        shadow(friend.x, friend.z, 0.85, 0.6);
        if (isStar && friend.poser) {
          thumbs(lookFor(looks(f.id)).skin);
          dress(view, friend.poser, choice, friend.yaw - Math.PI, now);
        }
        if (films && friend.poser) {
          friend.poser.world('hand_l', left);
          friend.poser.world('hand_r', right);
          hold(things.phone, place.copy(left).add(right).multiplyScalar(0.5).setY((left.y + right.y) / 2 + 0.08), friend.yaw);
          things.phone.scale.setScalar(1.2);
        }
      }

      // Luiz: in his armchair, leaning into the picture, or on the floor.
      const step = greenStep(view.luiz.green);
      if (greens[step] === undefined) {
        const figure = extra(greener(lookFor(looks('luiz')), GREEN_STEPS[step]!), 'luiz-figure');
        greens[step] = figure;
        if (figure) luiz.add(figure.root);
        else if (!fallback) luiz.add((fallback = plain()));
      }
      greens.forEach((g, i) => g && (g.root.visible = i === step));
      luiz.userData.green = step;
      const own = greens[step];
      green = own ?? null;
      const reviews = starring && star === 'luiz';
      const slid = view.luiz.slid;
      const s = slid * slid * (3 - 2 * slid);
      lean += ((view.luiz.leaning && !reviews ? 1 : 0) - lean) * (snap ? 1 : 1 - Math.exp(-6 * seconds));
      let pose: Pose | null = null;
      let choice: number | null = null;
      let clip: ClipName = 'sit';
      const big = 1 + (REVIEW.scale - 1) * front;
      const chairZ = LUIZ_CHAIR.z + (REVIEW.z - LUIZ_CHAIR.z) * front;
      let [x, y, z, yaw] = [LUIZ_CHAIR.x, (SEAT_Y + LUIZ_CHAIR.height) * big, chairZ + 0.12 * big, 0.12];
      if (reviews) {
        ({ pose, choice } = starPose(view, now));
        // Seated: the arms and the head only, and more of a slump when he leans in.
        if (pose) pose = { ...pose, crouch: 0, yaw: 0, lean: (pose.lean ?? 0) * 0.6 };
        if (view.luiz.leaning) pose = { ...POSE_WAG };
        yaw += (own?.poser.yaw ?? 0) * 0.4;
      } else if (slid > 0) {
        pose = slid < 0.95 ? POSE_SLIDING : POSE_SLUMPED;
        // Forward and to the left, clear of where the trolley comes to stand.
        z += s * 1.35;
        x -= s * SLID_LEFT;
      } else if (lean > 0.03) {
        const to = Math.max(-6, Math.min(view.picture.x + 1.1, 7));
        x += (to - x) * lean;
        z += (LEAN_Z - z) * lean;
        y *= 1 - lean;
        if (lean > 0.35) {
          clip = 'idle';
          pose = POSE_WAG;
        }
      }
      if (own) {
        own.poser.restore();
        own.animator.update({ base: clip }, snap ? 1 : seconds, now);
        own.root.position.set(x, y, z);
        own.root.scale.setScalar(big);
        own.root.rotation.y = yaw;
        own.root.updateMatrixWorld(true);
        const drop = own.poser.apply(pose, posing);
        own.root.position.y = y - drop;
        if (slid > 0) {
          // Down until the seat of his trousers is on the floor.
          own.root.updateMatrixWorld(true);
          own.poser.world('pelvis', head);
          own.root.position.y -= s * (head.y - 0.17);
        }
        own.root.updateMatrixWorld(true);
        own.poser.world('Head', head);
      } else {
        fallback?.position.set(x, 0, z);
        head.set(x, 1.5, z);
      }
      if (reviews && own) {
        thumbs(lookFor(looks('luiz')).skin);
        dress(view, own.poser, choice, yaw, now);
        own.poser.world('Head', head);
      }
      label.visible = options.me !== 'luiz';
      label.position.set(head.x, head.y + 0.46 * big, head.z);
      const names = [label, ...[...friends.values()].flatMap((f) => (f.mesh.getObjectByName('label') as THREE.Sprite | undefined) ?? [])];
      stagger(names, reviews ? head.clone() : null);
      const says = view.luiz.says ?? (aside && now < aside.until ? aside.text : null);
      speech.say(says);
      if (says !== null) {
        // Kept clear of the edges, and raised over the REC tag, the names and the star's face.
        const bx = Math.max(-5, Math.min(5, head.x));
        let by = head.y + 0.55;
        const clear = (x: number, half: number, top: number) => {
          if (Math.abs(x - bx) < BUBBLE_WIDTH / 2 + half) by = Math.max(by, top);
        };
        if (view.phase === 'video') clear(view.picture.x - PICTURE.width / 2 + 0.5, 0.75, PICTURE.bottom + PICTURE.height + 0.42);
        for (const name of names) {
          if (!name.visible) continue;
          name.getWorldPosition(tagA);
          // One further back shows higher on the screen than it stands.
          clear(tagA.x, 0.7, tagA.y + 0.27 + Math.max(0, -tagA.z) * 0.18);
        }
        const actor = view.video && view.video.star !== 'luiz' ? friends.get(view.video.star) : undefined;
        if (actor?.poser) {
          actor.poser.world('Head', tagA);
          clear(tagA.x, 0.3, tagA.y + 0.4);
        }
        speech.sprite.position.set(bx, by, 0);
      }
      shadow(x, z + (slid > 0 ? 0.3 : 0), 0.9, slid > 0 ? 1.3 : 0.7);

      // The people passing behind.
      const coming = new Set(view.passers.map((q) => q.id));
      for (const [id, passer] of passers) {
        if (coming.has(id)) continue;
        passer.figure.root.visible = passer.bag.visible = false;
        spare.push(passer);
        passers.delete(id);
      }
      for (const q of view.passers) {
        let passer = passers.get(q.id);
        const yawTo = q.dir * (Math.PI / 2 - 0.25);
        if (!passer) {
          let ready = spare.pop();
          if (!ready) {
            const w = PASSERS[made % PASSERS.length]!;
            const figure = extra(costumeLook({ top: w.top, trousers: w.trousers, skin: w.skin, outfit: w.outfit, hat: w.hat, hair: { style: 'short', colour: w.hair }, face: made % 6 }), 'passer');
            if (!figure) continue;
            made++;
            bagSource ??= suitcasePiece(p, game);
            const bag = bagSource.clone();
            for (const mesh of bag.children as THREE.Mesh[]) {
              const own = (mesh.material as THREE.MeshBasicMaterial).clone();
              own.color.setHex(BAGS[(made - 1) % BAGS.length]!);
              tints.push((mesh.material = own));
            }
            group.add(figure.root, bag);
            ready = { figure, bag };
          }
          ready.figure.root.visible = ready.bag.visible = true;
          passers.set(q.id, (passer = { ...ready, yaw: yawTo }));
        }
        passer.yaw = turnTo(passer.yaw, yawTo, snap ? 1 : Math.min(1, 7 * seconds));
        // Once the video has ended they hurry out.
        passer.figure.animator.update(view.phase === 'video' ? { base: 'walk', rate: walkRate(LOUNGE_PASSER_SPEED) } : { base: 'jog', rate: LOUNGE_PASSER_HURRY / (STRIDE_SPEEDS.jog * HUMAN_SCALE) }, seconds, now);
        passer.figure.root.position.set(q.x, 0, PASSER_Z);
        passer.figure.root.rotation.y = passer.yaw;
        // The case trails behind the way he goes.
        passer.bag.position.set(q.x - Math.sin(passer.yaw) * 0.55, 0.03, PASSER_Z - Math.cos(passer.yaw) * 0.55 + 0.1);
        passer.bag.rotation.set(0, passer.yaw, 0);
        shadow(q.x, PASSER_Z, 0.85, 0.6);
      }

      const pushes = view.trolley?.by === 'staff';
      if (pushes && !staff) {
        staff = extra(costumeLook({ top: '#e8752a', trousers: '#2a3440', outfit: 'suit', hat: 'cap' }), 'staff');
        if (staff) group.add(staff.root);
      }
      if (staff) {
        staff.poser.restore();
        staff.root.visible = pushes;
        if (pushes) {
          const x = view.trolley!.x + LOUNGE_TROLLEY_HANDLE;
          staff.animator.update({ base: view.loudspeaker === null ? 'walk' : 'idle' }, seconds, now);
          staff.root.position.set(x, 0, 0);
          staff.root.rotation.y = -Math.PI / 2;
          staff.root.updateMatrixWorld(true);
          staff.poser.apply(POSE_PUSH, posing);
          shadow(x, 0, 0.85, 0.6);
        }
      }
      shadows.count = shade;
      shadows.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const { mesh } of friends.values()) disposePlayerMesh(mesh);
      for (const g of greens) if (g) disposeHuman(g.human);
      for (const { figure } of [...passers.values(), ...spare]) disposeHuman(figure.human);
      if (staff) disposeHuman(staff.human);
      if (bagSource) freeMeshes(bagSource);
      for (const tint of tints) tint.dispose();
      for (const thing of Object.values(things)) freeMeshes(thing);
      card.texture?.dispose();
      for (const mesh of [shadows, glint]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      shadows.dispose();
      if (fallback) freeMeshes(fallback);
      for (const sprite of [label, speech.sprite]) {
        sprite.material.map?.dispose();
        sprite.material.dispose();
      }
      friends.clear();
      passers.clear();
      group.clear();
    },
  };
}
