import { JAM_DOOR, JAM_STOP_RECT, PLAYER_HEIGHT, jamFloor, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator } from './humanAnimator';
import { aim, drop, figure, holdUmbrella, person, type Figure } from './quarterPeople';
import { wrapText } from './speechText';

// The two drivers who will not give way to each other, and the riad's attendant under an umbrella.

const TAXI_DRIVER = person({ outfit: 'jacket', top: '#8a6a3a', trousers: '#2b2f3a', hat: 'cap', facial: 'moustache' });
const CARRIAGE_DRIVER = person({ outfit: 'sweater', top: '#5a3424', trousers: '#2b2f3a', hat: 'fez', facial: 'beard', robe: '#4a5a78' });
const ATTENDANT = person({ outfit: 'halfzip', top: '#ffe11a', under: '#ffe11a', trim: '#f2f4f6', trousers: '#2b2f3a', hat: 'cap', facial: 'moustache' });

// What they shout, turn and turn about.
export const ARGUMENT = ['C’était à moi !', 'Reculez, vous !', 'Priorité à droite !', 'Mon cheval attend !', 'Jamais de la vie !', 'Le compteur tourne !'] as const;
const SAY_EVERY = 3;
const SEEN_WITHIN = 70;
const HEARD_WITHIN = 35;
// How far each steps back once the matter is settled.
const STAND_ASIDE = 5.6;
// Where the attendant waits: by the door end of the marked place, on the pavement.
export const JAM_ATTENDANT = { x: (JAM_STOP_RECT.x1 + JAM_DOOR.x) / 2, z: JAM_STOP_RECT.z1 - 3 };

// The bubble grows with the distance, so that its words are read from a car: its height, metres.
export const bubbleHeight = (away: number): number => Math.min(2.6, Math.max(0.6, away * 0.13));

const ROW = 76;
const EDGE = 26;
const TAIL = 24;

// Big words in a cream bubble, its tail's tip at the sprite's bottom centre.
function bubble(text: string): THREE.Sprite | null {
  const rows = wrapText(text, 11);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(...rows.map((row) => row.length)) * 36 + EDGE * 2;
  canvas.height = rows.length * ROW + EDGE * 2 + TAIL;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const body = canvas.height - TAIL;
  c.fillStyle = '#fff8ea';
  c.strokeStyle = '#1d1a17';
  c.lineWidth = 6;
  c.beginPath();
  c.roundRect(4, 4, canvas.width - 8, body - 8, 28);
  c.moveTo(canvas.width / 2 - 24, body - 5);
  c.lineTo(canvas.width / 2, canvas.height - 4);
  c.lineTo(canvas.width / 2 + 24, body - 5);
  c.fill();
  c.stroke();
  c.fillStyle = '#1d1a17';
  c.font = '800 64px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  rows.forEach((row, i) => c.fillText(row, canvas.width / 2, EDGE + ROW / 2 + i * ROW, canvas.width - EDGE));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
  sprite.name = 'jam-bubble';
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 10;
  sprite.userData.aspect = canvas.width / canvas.height;
  return sprite;
}

export interface JamPeople {
  group: THREE.Group;
  update(args: { camera: THREE.Camera; now: number; settled: boolean; parked: boolean; car?: { x: number; z: number } | null }): void;
  dispose(): void;
}

const way = new THREE.Vector3();

// An arm lifted and shaken toward `forward`, or let fall when `beat` is null.
function shake(f: Figure, side: 'Left' | 'Right', forward: THREE.Vector3, beat: number): void {
  if (!f.human) return;
  const { bones } = f.human;
  const [upper, lower, hand] = side === 'Left' ? [bones.upperArmLeft, bones.lowerArmLeft, bones.handLeft] : [bones.upperArmRight, bones.lowerArmRight, bones.handRight];
  aim(upper, lower, way.copy(forward).setY(-0.15 + 0.5 * beat).normalize());
  aim(lower, hand, way.copy(forward).multiplyScalar(0.5).setY(0.6 + 0.5 * beat).normalize());
}

export function createJamPeople(course: BuiltCourse): JamPeople {
  const group = new THREE.Group();
  group.name = 'jam-people';
  const men = course.jam?.blockages.find((b) => b.men)?.men ?? [];
  const drivers: Figure[] = [];
  let attendant: Figure | null = null;
  let last: number | null = null;
  let turn = -1;
  const forward = new THREE.Vector3();
  let bubbleNow: THREE.Sprite | null = null;
  // One speaks at a time.
  const hush = () => {
    bubbleNow?.removeFromParent();
    bubbleNow?.material.map?.dispose();
    bubbleNow?.material.dispose();
    bubbleNow = null;
  };

  return {
    group,
    update({ camera, now, settled, parked, car = null }) {
      const seconds = last === null ? 0 : Math.min(0.1, Math.max(0, now - last));
      last = now;
      const eye = camera.position;
      const near = (x: number, z: number) => Math.hypot(x - eye.x, z - eye.z);

      const there = men.length === 2 ? near(men[0]!.x, men[0]!.z) : Infinity;
      if (!drivers.length && there < SEEN_WITHIN) {
        for (const [i, look] of [TAXI_DRIVER, CARRIAGE_DRIVER].entries()) {
          const f = figure({ ...look, face: i + 2 });
          f.root.name = `driver-${i}`;
          drivers.push(f);
          group.add(f.root);
        }
      }
      drivers.forEach((f, i) => {
        const at = men[i]!;
        const other = men[1 - i]!;
        const aside = settled ? Math.sign(at.z - other.z) * STAND_ASIDE : 0;
        f.root.visible = there < SEEN_WITHIN;
        f.root.position.set(at.x, jamFloor(at.x, at.z + aside), at.z + aside);
        forward.set(other.x - at.x, 0, other.z - at.z).normalize();
        // A figure faces -Z.
        f.root.rotation.y = Math.atan2(-forward.x, -forward.z);
        f.animator?.update({ base: 'idle', once: false, rate: settled ? 1 : 1.8 }, seconds);
        if (settled) return;
        shake(f, 'Right', forward, Math.sin(now * 7 + i * 2));
        if (Math.floor(now / 2 + i) % 2) shake(f, 'Left', forward, Math.sin(now * 5 + i));
      });
      if (settled || there >= HEARD_WITHIN) {
        hush();
        turn = -1;
      } else if (typeof document !== 'undefined') {
        const said = Math.floor(now / SAY_EVERY);
        const speaker = drivers[said % 2];
        if (speaker && said !== turn) {
          turn = said;
          hush();
          bubbleNow = bubble(ARGUMENT[said % ARGUMENT.length]!);
          if (bubbleNow) speaker.root.add(bubbleNow);
        }
        if (bubbleNow) {
          const high = bubbleHeight(bubbleNow.parent!.position.distanceTo(eye));
          bubbleNow.scale.set(high * (bubbleNow.userData.aspect as number), high, 1);
          bubbleNow.position.y = PLAYER_HEIGHT + 0.2;
        }
      }

      const { x, z } = JAM_ATTENDANT;
      const far = near(x, z);
      if (!attendant && far < SEEN_WITHIN) {
        attendant = figure(ATTENDANT);
        attendant.root.name = 'attendant';
        holdUmbrella(attendant.root, 4);
        group.add(attendant.root);
      }
      if (!attendant) return;
      attendant.root.visible = far < SEEN_WITHIN;
      attendant.root.position.set(x, jamFloor(x, z), z);
      // Toward the car when it is near, else along the lane it comes by.
      const to = car && Math.hypot(car.x - x, car.z - z) < 30 ? car : { x: x - 3, z: z - 6 };
      attendant.root.rotation.y = Math.atan2(-(to.x - x), -(to.z - z));
      attendant.animator?.update({ base: 'idle', once: false, rate: 1 }, seconds);
      if (parked || (car && to === car)) {
        forward.set(to.x - x, 0, to.z - z).normalize();
        shake(attendant, 'Left', forward, Math.sin(now * (parked ? 10 : 6)));
      }
    },
    dispose() {
      hush();
      for (const f of drivers) drop(f);
      drivers.length = 0;
      if (attendant) drop(attendant);
      attendant = null;
      group.removeFromParent();
    },
  };
}
