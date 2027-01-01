import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, PLAYER_RADIUS, defaultAppearance, type Appearance, type CharacterId, type PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator, type Animator } from '../humanAnimator';
import { createHuman, disposeHuman, lookFor, type Human, type HumanLook } from '../humanRig';
import type { ModelKey } from '../modelManifest';
import { costumeLook } from '../palaisFigures';
import { createPlayerMesh, disposePlayerMesh, placePlayerMesh, setNameVisible } from '../playerMesh';
import { suitcase } from '../terminal/terminalGoods';
import { boundsOf, pourModel, type Pour } from '../terminal/terminalModels';
import { at, tube } from '../terminal/terminalShapes';
import { PALETTE } from '../terminal/terminalShell';
import { rod, soft, turned } from './laneKit';
import { piece } from './laneMovers';
import type { LaneFigure, LaneFrame } from './laneScene';
import { nameRows } from './nameRows';
import { PLATFORM_Z } from './laneSet';
import { LANE_PLATFORMS, PUSHER_BACK, TROLLEY_HALF_LENGTH, floorAt, slopeAt } from './shared';

// The trolley with Luiz on it, the friends on foot, and the airport's man who pushes when nobody else can.

export interface People {
  group: THREE.Group;
  update(frame: LaneFrame, seconds: number, now: number, snap: boolean): void;
  // The figure of a friend, for what floats over his head.
  figure(id: CharacterId): THREE.Group | null;
  dispose(): void;
}

const DECK = 0.34;
// Turned this far out of the lane's line, toward the camera, so that faces show.
const OPEN = 0.5;
const TURN_SPEED = 14;
const LEAN = 0.34;
const OVER = 1.32;
// From this much nausea on, the next of Luiz's faces.
const FACES = [45, 75] as const;
const BAG_FROM = 60;
const NAME_WIDTH = 1.9;
// Metres between two lines of names, and what a letter of one takes.
const NAME_LINE = 0.36;
const LETTER = 0.13;
const GREEN = new THREE.Color(0x8fb24e);

const greener = (look: HumanLook, amount: number): HumanLook => ({ ...look, skin: `#${new THREE.Color(look.skin).lerp(GREEN, amount).getHexString()}` });

// The run knows a friend's place on the lane; the figure's drawer wants a whole player.
function snapshot(f: LaneFigure, z: number, yaw: number, pushing: boolean): PlayerSnapshot {
  return {
    playerId: f.id, pos: { x: f.x, y: f.y, z }, yaw, seat: null, hands: pushing ? 'trolley' : null, ground: null, walk: { x: 0, z: 0 }, carry: { x: 0, z: 0 }, vy: f.vy, grounded: f.grounded,
    inventory: [null, null, null], slot: 0, hold: null, health: 100, downed: null, ...(f.stance === 'stand' ? {} : { stance: f.stance }),
  };
}

function trolleyPiece(p: Pour, game: ((key: ModelKey) => THREE.Object3D | null) | null): THREE.Group {
  return piece(p, 'trolley-body', new THREE.Vector3(), (pen, own) => {
    const { s } = own;
    const model = game?.('airport.luggageTrolley');
    const long = TROLLEY_HALF_LENGTH * 2;
    if (model) {
      const box = boundsOf(model);
      const [w, h, d] = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
      const turnedRound = d > w;
      const fit = new THREE.Matrix4().makeScale(long / (turnedRound ? d : w), 1.95 / h, 0.86 / (turnedRound ? w : d));
      pourModel(own, model, fit.multiply(at(0, 0, 0, turnedRound ? Math.PI / 2 : 0)).multiply(at(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)), 'shell', 'hall', { gain: 1.15 });
    } else {
      soft(pen, s.plain, 0, DECK - 0.05, 0, long, 0.1, 0.86, 0x8a3327, { radius: 0.045, smooth: 2 });
      for (const x of [-0.6, 0.6]) for (const z of [-0.34, 0.34]) tube(pen, s.plain, x, 0.12, z, 0.1, 0.06, 0x22282b, 12);
      for (const x of [-0.68, 0.68]) rod(pen, s.plain, [x, DECK, -0.36], [x, 1.8, -0.36], 0.03, PALETTE.brass, 8);
      rod(pen, s.plain, [-0.68, 1.8, -0.36], [0.68, 1.8, -0.36], 0.03, PALETTE.brass, 8);
    }
    // The handle the friends push, at the back.
    rod(pen, s.plain, [-TROLLEY_HALF_LENGTH - 0.12, 1.02, -0.36], [-TROLLEY_HALF_LENGTH - 0.12, 1.02, 0.36], 0.035, PALETTE.brass, 8);
    for (const z of [-0.34, 0.34]) rod(pen, s.plain, [-TROLLEY_HALF_LENGTH + 0.06, 0.6, z], [-TROLLEY_HALF_LENGTH - 0.12, 1.02, z], 0.025, PALETTE.brass, 8);
    // Suitcases for him to sit on and lean against.
    suitcase(pen, s, 0.02, DECK, 0.06, 0.05, 3, true);
    suitcase(pen, s, -0.52, DECK, -0.12, Math.PI / 2 + 0.1, 0);
    suitcase(pen, s, 0.56, DECK, -0.2, Math.PI / 2 - 0.15, 6);
  });
}

// A dark slip behind a name, so that white letters read against the white walls.
function backName(label: THREE.Sprite, name: string): void {
  const canvas = label.material.map?.image as HTMLCanvasElement | undefined;
  const context = canvas?.getContext('2d');
  if (!canvas || !context?.roundRect) return;
  const wide = Math.min(canvas.width, context.measureText(name).width + 28);
  context.save();
  context.globalCompositeOperation = 'destination-over';
  context.shadowColor = 'transparent';
  context.fillStyle = 'rgba(38,50,62,0.72)';
  context.beginPath();
  context.roundRect((canvas.width - wide) / 2, 10, wide, canvas.height - 20, 14);
  context.fill();
  context.restore();
  label.material.map!.needsUpdate = true;
}

export function createPeople(p: Pour, game: ((key: ModelKey) => THREE.Object3D | null) | null, me: CharacterId, appearances: Partial<Record<CharacterId, Appearance>>): People {
  const group = new THREE.Group();
  group.name = 'lane-people';
  const looks = (id: CharacterId) => appearances[id] ?? defaultAppearance(id);
  const owned: { dispose(): void }[] = [];

  const trolley = new THREE.Group();
  trolley.name = 'trolley';
  trolley.rotation.order = 'ZYX';
  const body = trolleyPiece(p, game);
  trolley.add(body);
  group.add(trolley);

  const luiz = new THREE.Group();
  luiz.name = 'luiz';
  luiz.position.set(0.04, DECK - 0.02, 0.1);
  luiz.rotation.y = 0.55;
  const faces: { human: Human; animator: Animator }[] = [];
  const own = lookFor(looks('luiz'));
  for (const look of [own, greener(own, 0.38), greener(own, 0.72)]) {
    const human = createHuman(look);
    if (!human) break;
    luiz.add(human.root);
    faces.push({ human, animator: createAnimator(human) });
  }
  if (faces.length === 0) {
    const plain = new THREE.Mesh(new THREE.CapsuleGeometry(PLAYER_RADIUS * 0.8, 0.6, 4, 12), new THREE.MeshStandardMaterial({ color: PLAYER_COLOURS[CHARACTER_IDS.indexOf('luiz') % PLAYER_COLOURS.length] }));
    plain.position.y = 0.75;
    luiz.add(plain);
    owned.push(plain.geometry, plain.material);
  }
  const bag = piece(p, 'paper-bag', new THREE.Vector3(), (pen, pourOwn) => turned(pen, pourOwn.s.plain, 0, 0, 0, [[0, 0], [0.075, 0], [0.085, 0.1], [0.07, 0.17], [0.095, 0.2]], 0xc79a62, 8));
  bag.position.set(0.02, 0.62, 0.35);
  luiz.add(bag);
  trolley.add(luiz);

  // Rings that turn over his head when he is unwell.
  const dizzy = new THREE.InstancedMesh(new THREE.TorusGeometry(0.075, 0.02, 6, 14), new THREE.MeshBasicMaterial({ color: 0xa9d65a, toneMapped: false, fog: false }), 3);
  dizzy.name = 'dizzy';
  dizzy.frustumCulled = false;
  owned.push(dizzy.geometry, dizzy.material as THREE.Material, dizzy);
  trolley.add(dizzy);

  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: p.s.blob.map, color: p.s.blob.map ? 0xffffff : 0x000000, transparent: true, opacity: p.s.blob.map ? 0.6 : 0.25, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }), 9);
  shadows.name = 'shadows';
  shadows.frustumCulled = false;
  shadows.renderOrder = 2;
  owned.push(shadows.geometry, shadows.material as THREE.Material, shadows);
  group.add(shadows);

  const carried = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 10), new THREE.MeshBasicMaterial({ color: 0x7fcdf0, toneMapped: false, fog: false }), 6);
  carried.name = 'carried';
  carried.frustumCulled = false;
  owned.push(carried.geometry, carried.material as THREE.Material, carried);
  group.add(carried);

  let staff: { human: Human; animator: Animator } | null = null;
  const friends = new Map<CharacterId, { mesh: THREE.Group; yaw: number; z: number }>();
  let tilt = 0;
  let over = 0;
  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const slope = new THREE.Euler();

  const groundUnder = (f: LaneFigure) => (f.deep ? LANE_PLATFORMS.filter((l) => f.x > l.x0 && f.x < l.x1 && l.top <= f.y + 0.1).reduce((top, l) => Math.max(top, l.top), floorAt(f.x)) : floorAt(f.x));

  return {
    group,
    figure: (id) => (id === 'luiz' ? luiz : (friends.get(id)?.mesh ?? null)),
    update(frame, seconds, now, snap) {
      const { view } = frame;
      const k = snap ? 1 : 1 - Math.exp(-10 * seconds);
      let shade = 0;
      const shadow = (x: number, y: number, z: number, w: number, d: number) => {
        shadows.setMatrixAt(shade++, matrix.compose(place.set(x, y + 0.02, z), turn.setFromEuler(slope.set(0, 0, Math.atan(slopeAt(x)))), size.set(w, 1, d)));
      };

      tilt += (view.tilt - tilt) * k;
      over += ((view.tipped ? Math.sign(view.tilt || 1) : 0) - over) * (snap ? 1 : 1 - Math.exp(-7 * seconds));
      const lean = -tilt * LEAN * (1 - Math.abs(over)) - over * OVER;
      const rolling = Math.abs(view.speed) > 0.2 && !view.tipped ? Math.sin(now * 21) * 0.008 : 0;
      trolley.rotation.z = Math.atan(slopeAt(view.x)) + lean + rolling;
      // It turns about the wheels it leans on.
      trolley.position.set(view.x, floorAt(view.x) + Math.sin(Math.abs(lean)) * TROLLEY_HALF_LENGTH * 0.75, 0);
      shadow(view.x, floorAt(view.x), 0, 2.3, 1.7);

      const face = view.nausea >= FACES[1] ? 2 : view.nausea >= FACES[0] ? 1 : 0;
      luiz.visible = !view.inside;
      luiz.userData.face = face;
      faces.forEach((f, i) => {
        f.human.root.visible = i === face;
        if (i !== face || view.inside) return;
        f.animator.bend({ arms: view.nausea >= BAG_FROM ? -0.9 : 0, spine: 0.12 + view.nausea * 0.0035 + Math.sin(now * 1.7) * 0.03 });
        f.animator.update({ base: 'sit' }, seconds, now);
      });
      luiz.rotation.z = -lean * 0.45;
      bag.visible = view.nausea >= BAG_FROM;
      dizzy.visible = !view.inside && (view.nausea >= FACES[0] || view.tipped);
      if (dizzy.visible) {
        for (let i = 0; i < 3; i++) {
          const a = now * 3 + (i * Math.PI * 2) / 3;
          dizzy.setMatrixAt(i, matrix.compose(place.set(0.05 + Math.cos(a) * 0.32, 2.12 + Math.sin(a * 2) * 0.04, 0.1 + Math.sin(a) * 0.22), turn.identity(), size.setScalar(0.8 + 0.3 * Math.sin(a + 1))));
        }
        dizzy.instanceMatrix.needsUpdate = true;
      }

      const shown = new Set(frame.figures.map((f) => f.id));
      for (const [id, friend] of friends) {
        if (shown.has(id)) continue;
        disposePlayerMesh(friend.mesh);
        group.remove(friend.mesh);
        friends.delete(id);
      }
      let bottles = 0;
      for (const f of frame.figures) {
        const order = CHARACTER_IDS.indexOf(f.id);
        let friend = friends.get(f.id);
        const place_ = view.pushers.indexOf(f.id);
        // Each keeps to a track of his own, a hand's breadth apart, so that two who pass do not run into one.
        const z = f.deep ? PLATFORM_Z + 0.1 : place_ >= 0 ? (place_ % 2 ? -0.26 : 0.26) : -0.2 + (order % 5) * 0.11;
        const yaw = Math.sin(f.yaw) > 0 ? Math.PI / 2 + OPEN : -Math.PI / 2 - OPEN;
        if (!friend) {
          const mesh = createPlayerMesh(CHARACTER_NAMES[f.id], PLAYER_COLOURS[order % PLAYER_COLOURS.length]!, looks(f.id));
          mesh.name = `friend-${f.id}`;
          setNameVisible(mesh, f.id !== me);
          // The side camera stands further off than the game's: the names are drawn larger to be read from there.
          const label = mesh.getObjectByName('label');
          if (label) {
            label.onBeforeRender = () => {};
            label.scale.set(NAME_WIDTH, NAME_WIDTH / 4, 1);
            backName(label as THREE.Sprite, CHARACTER_NAMES[f.id]);
          }
          group.add(mesh);
          friends.set(f.id, (friend = { mesh, yaw, z }));
        }
        if (snap) Object.assign(friend, { yaw, z });
        friend.z += (z - friend.z) * k;
        // Round by the camera's side, never with his back to it.
        const [from, to] = [friend.yaw < 0 ? friend.yaw + Math.PI * 2 : friend.yaw, yaw < 0 ? yaw + Math.PI * 2 : yaw];
        friend.yaw = from + (to - from) * Math.min(1, TURN_SPEED * seconds);
        placePlayerMesh(friend.mesh, snapshot(f, friend.z, friend.yaw, place_ >= 0), seconds, now);
        const ground = groundUnder(f);
        const fade = Math.max(0.35, 1 - (f.y - ground) * 0.4);
        shadow(f.x, ground, friend.z, 0.85 * fade, 0.6 * fade);
        if (view.carrying[f.id]) {
          const way = Math.sin(f.yaw) > 0 ? -1 : 1;
          carried.setMatrixAt(bottles++, matrix.compose(place.set(f.x + way * 0.3, f.y + 0.86, friend.z + 0.2), turn.identity(), size.setScalar(1)));
        }
      }
      // Friends close together have their names on lines of their own.
      const tags = CHARACTER_IDS.flatMap((id) => {
        const f = id === me ? undefined : frame.figures.find((other) => other.id === id);
        return f ? [{ id, x: f.x, y: f.y, width: CHARACTER_NAMES[id].length * LETTER + 0.2 }] : [];
      });
      for (const [id, row] of Object.entries(nameRows(tags, NAME_LINE))) {
        const label = friends.get(id as CharacterId)?.mesh.getObjectByName('label') as THREE.Sprite | undefined;
        if (label?.center) label.center.y = 0.5 - (row * NAME_LINE) / (NAME_WIDTH / 4);
      }
      carried.count = bottles;
      carried.instanceMatrix.needsUpdate = true;

      if (view.staff !== 'none') {
        if (!staff) {
          const human = createHuman(costumeLook({ top: '#e8752a', trousers: '#2a3440', outfit: 'suit', hat: 'cap', facial: 'none' }), { whole: true });
          if (human) {
            human.root.name = 'staff';
            group.add(human.root);
            staff = { human, animator: createAnimator(human) };
          }
        }
        if (staff) {
          const x = view.x - PUSHER_BACK;
          staff.human.root.position.set(x, floorAt(Math.max(0, x)), 0.1);
          staff.human.root.rotation.y = Math.PI / 2 - OPEN;
          staff.animator.update({ base: Math.abs(view.speed) > 0.2 ? 'jog' : 'idle', upper: 'carryIdle', rate: Math.max(0.5, Math.abs(view.speed) / 5) }, seconds, now);
          shadow(x, floorAt(Math.max(0, x)), 0.1, 0.85, 0.6);
        }
      }
      if (staff) staff.human.root.visible = view.staff !== 'none';
      shadows.count = shade;
      shadows.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const { mesh } of friends.values()) disposePlayerMesh(mesh);
      for (const { human } of faces) disposeHuman(human);
      if (staff) disposeHuman(staff.human);
      for (const part of [body, bag]) {
        for (const mesh of part.children as THREE.Mesh[]) {
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
        }
      }
      for (const item of owned) item.dispose();
      friends.clear();
      group.clear();
    },
  };
}
