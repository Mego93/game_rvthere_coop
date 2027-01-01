import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, PLAYER_HEIGHT, PLAYER_RADIUS, defaultAppearance, type Appearance, type CharacterId, type Emote } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator, type Animator } from '../humanAnimator';
import type { ClipName } from '../humanMotion';
import { createHuman, disposeHuman, lookFor, type Human, type HumanLook } from '../humanRig';
import { canvasTexture } from '../signTexture';

// The friends as the homeward scenes stand and seat them: one draw call a figure, one a name, one for all the shadows.

export interface FriendPose {
  x: number;
  y: number;
  z: number;
  // 0 faces +z (the camera), PI/2 faces +x.
  yaw: number;
  // The floor his shadow lies on; `y` when not given.
  ground?: number;
}

export interface Friend {
  id: CharacterId;
  root: THREE.Group;
  human: Human | null;
}

export interface Friends {
  group: THREE.Group;
  // Makes the figure of a friend who was not there before; does nothing for one who is.
  add(id: CharacterId): void;
  get(id: CharacterId): Friend | undefined;
  place(id: CharacterId, pose: FriendPose): void;
  motion(id: CharacterId, base: ClipName, upper?: ClipName | null): void;
  bend(id: CharacterId, turns: { arms: number; spine: number } | null): void;
  emote(id: CharacterId, emote: Emote | null, now: number): void;
  visible(id: CharacterId, shown: boolean): void;
  label(id: CharacterId, shown: boolean): void;
  update(seconds: number, now: number): void;
  dispose(): void;
}

export interface FriendsOptions {
  appearances?: Partial<Record<CharacterId, Appearance>>;
  // Phones.
  lite: boolean;
  // Changes a friend's look before the figure is made (Luiz's green face).
  look?: (id: CharacterId, look: HumanLook) => HumanLook;
}

const LABEL_WIDTH = 1.0;
const SHADOW = { wide: 0.8, deep: 0.55 };

function drawName(name: string, colour: string): THREE.CanvasTexture | null {
  return canvasTexture(256, 64, (context, w, h) => {
    context.font = '700 30px system-ui, sans-serif';
    const wide = Math.min(w - 8, context.measureText(name).width + 56);
    context.fillStyle = 'rgba(24,20,28,0.62)';
    context.beginPath();
    context.roundRect((w - wide) / 2, 10, wide, h - 20, (h - 20) / 2);
    context.fill();
    context.fillStyle = colour;
    context.beginPath();
    context.arc((w - wide) / 2 + 24, h / 2, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff8ee';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name, w / 2 + 10, h / 2 + 1, w - 60);
  });
}

function drawBlob(): THREE.CanvasTexture | null {
  return canvasTexture(64, 64, (context, w) => {
    const round = context.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    round.addColorStop(0, 'rgba(0,0,0,0.8)');
    round.addColorStop(0.55, 'rgba(0,0,0,0.42)');
    round.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = round;
    context.fillRect(0, 0, w, w);
  });
}

interface Member extends Friend {
  animator: Animator | null;
  base: ClipName;
  upper: ClipName | null;
  ground: number;
  name: THREE.Sprite;
  named: boolean;
}

export function createFriends(ids: readonly CharacterId[], options: FriendsOptions): Friends {
  const group = new THREE.Group();
  group.name = 'friends';
  const owned: { dispose(): void }[] = [];
  const members = new Map<CharacterId, Member>();

  const add = (id: CharacterId) => {
    if (members.has(id)) return;
    const colour = PLAYER_COLOURS[CHARACTER_IDS.indexOf(id) % PLAYER_COLOURS.length]!;
    const root = new THREE.Group();
    root.name = `friend-${id}`;
    const base = lookFor(options.appearances?.[id] ?? defaultAppearance(id));
    const human = createHuman(options.look ? options.look(id, base) : base, { whole: true });
    if (human) root.add(human.root);
    else {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(PLAYER_RADIUS * 0.75, PLAYER_HEIGHT - PLAYER_RADIUS * 1.5, 4, 12), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85 }));
      body.name = 'capsule';
      body.position.y = PLAYER_HEIGHT / 2;
      owned.push(body.geometry, body.material);
      root.add(body);
    }
    const map = drawName(CHARACTER_NAMES[id], colour);
    const paint = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false, opacity: map ? 1 : 0 });
    const name = new THREE.Sprite(paint);
    name.name = `name-${id}`;
    name.renderOrder = 8;
    name.scale.set(LABEL_WIDTH, LABEL_WIDTH / 4, 1);
    owned.push(paint);
    if (map) owned.push(map);
    group.add(root, name);
    members.set(id, { id, root, human, animator: human ? createAnimator(human) : null, base: 'idle', upper: null, ground: 0, name, named: true });
  };
  for (const id of ids) add(id);

  const blob = drawBlob();
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blob, color: blob ? 0xffffff : 0x000000, transparent: true, opacity: blob ? 0.6 : 0.2, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    CHARACTER_IDS.length,
  );
  shadows.name = 'friend-shadows';
  shadows.frustumCulled = false;
  shadows.renderOrder = 2;
  shadows.count = 0;
  owned.push(shadows, shadows.geometry, shadows.material as THREE.Material);
  if (blob) owned.push(blob);
  group.add(shadows);

  const matrix = new THREE.Matrix4();
  const where = new THREE.Vector3();
  const size = new THREE.Vector3();
  const none = new THREE.Quaternion();
  const head = new THREE.Vector3();

  return {
    group,
    add,
    get: (id) => members.get(id),
    place(id, pose) {
      const m = members.get(id);
      if (!m) return;
      m.root.position.set(pose.x, pose.y, pose.z);
      m.root.rotation.y = pose.yaw;
      m.ground = pose.ground ?? pose.y;
    },
    motion(id, base, upper = null) {
      const m = members.get(id);
      if (m) Object.assign(m, { base, upper });
    },
    bend: (id, turns) => members.get(id)?.animator?.bend(turns),
    emote: (id, emote, now) => members.get(id)?.animator?.emote(emote, now),
    visible(id, shown) {
      const m = members.get(id);
      if (!m) return;
      m.root.visible = shown;
      m.name.visible = shown && m.named;
    },
    label(id, shown) {
      const m = members.get(id);
      if (!m) return;
      m.named = shown;
      m.name.visible = shown && m.root.visible;
    },
    update(seconds, now) {
      let count = 0;
      for (const m of members.values()) {
        if (!m.root.visible) continue;
        m.animator?.update({ base: m.base, upper: m.upper }, seconds, now);
        m.root.updateMatrixWorld(true);
        if (m.human) m.human.bones.head.getWorldPosition(head);
        else head.copy(m.root.position).setY(m.root.position.y + PLAYER_HEIGHT - PLAYER_RADIUS);
        m.name.position.set(head.x, head.y + 0.46, head.z);
        shadows.setMatrixAt(count++, matrix.compose(where.set(m.root.position.x, m.ground + 0.012, m.root.position.z), none, size.set(SHADOW.wide, 1, SHADOW.deep)));
      }
      shadows.count = count;
      shadows.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const m of members.values()) if (m.human) disposeHuman(m.human);
      for (const item of owned) item.dispose();
      members.clear();
      group.clear();
    },
  };
}
