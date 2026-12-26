import { CHARACTER_IDS, VILLA_FLOOR, type CharacterId, type DemoView } from '@lodgy/shared';
import * as THREE from 'three';
import { paintDemo } from './demoShows';

// Before the grey sofa, between it and the sliding door.
export const SCREEN_AT = { x: -8.5, z: -3.3, bottom: 0.72, width: 2.9, height: 1.63 };
const ROLL_UP = 2.62;
const DROP_SECONDS = 1.6;
// Pictures a second.
const RATE = 12;

export interface DemoScreen {
  group: THREE.Group;
  update(args: { demo: DemoView | null; cup: readonly CharacterId[]; present: readonly CharacterId[]; now: number }): void;
  dispose(): void;
}

// A small gilt cup on two handles.
function cupModel(): THREE.Group {
  const gold = new THREE.MeshStandardMaterial({ color: 0xe8b640, metalness: 0.7, roughness: 0.28, emissive: 0x3a2a08 });
  const cup = new THREE.Group();
  const profile = [[0, 0], [0.055, 0], [0.06, 0.012], [0.018, 0.028], [0.012, 0.07], [0.05, 0.095], [0.068, 0.16], [0.072, 0.19], [0.064, 0.19], [0.058, 0.16], [0, 0.11]].map(([x, y]) => new THREE.Vector2(x!, y!));
  cup.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 20), gold));
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 8, 14, Math.PI * 1.2), gold);
    handle.position.set(side * 0.07, 0.14, 0);
    handle.rotation.z = side > 0 ? -Math.PI * 0.6 : Math.PI * 0.4;
    cup.add(handle);
  }
  return cup;
}

export function createDemoScreen(makeCanvas: () => HTMLCanvasElement | null = () => (typeof document === 'undefined' ? null : document.createElement('canvas'))): DemoScreen {
  const group = new THREE.Group();
  group.name = 'demo-screen';
  const canvas = makeCanvas();
  if (canvas) [canvas.width, canvas.height] = [640, 360];
  const context = canvas?.getContext('2d') ?? null;
  const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
  }
  // The projector's own light: the picture is as bright in any room.
  const picture = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23232a, roughness: 0.6 });
  const screen = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_AT.width, SCREEN_AT.height), picture);
  face.name = 'picture';
  face.rotation.y = Math.PI;
  face.position.set(0, -SCREEN_AT.height / 2, -0.012);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_AT.width + 0.12, SCREEN_AT.height + 0.12), dark);
  back.rotation.y = Math.PI;
  back.position.set(0, -SCREEN_AT.height / 2, -0.004);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, SCREEN_AT.width + 0.2, 10), dark);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = -SCREEN_AT.height - 0.07;
  const sheet = new THREE.Group();
  sheet.add(face, back, bar);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, SCREEN_AT.width + 0.3, 12), dark);
  roll.rotation.z = Math.PI / 2;
  screen.add(sheet, roll);
  screen.position.set(SCREEN_AT.x, VILLA_FLOOR.house + ROLL_UP, SCREEN_AT.z);
  screen.visible = false;
  group.add(screen);
  const cups = new Map<CharacterId, THREE.Group>();
  let down = 0;
  let last: number | null = null;
  let painted = -Infinity;
  let key = '';
  let stood = 0;
  let began = 0;

  return {
    group,
    update({ demo, cup, present, now }) {
      const seconds = last === null ? 0 : Math.max(0, now - last);
      last = now;
      down = Math.max(0, Math.min(1, down + (demo ? seconds : -seconds) / DROP_SECONDS));
      screen.visible = down > 0;
      sheet.scale.y = Math.max(0.02, down);
      const drawn = demo ? `${demo.phase} ${demo.presenter} ${demo.bug?.id} ${demo.frozen} ${demo.phase === 'show' ? '' : demo.t} ${Object.keys(demo.votes).length}` : '';
      // The show's own clock stands while the screen is frozen.
      const show = demo ? `${demo.phase} ${demo.presenter}` : '';
      if (show !== key.split('|')[0]) {
        began = now;
        stood = 0;
      }
      if (demo?.frozen) stood += seconds;
      if (demo && context && (`${show}|${drawn}` !== key || (demo.phase === 'show' && !demo.frozen && now - painted >= 1 / RATE))) {
        paintDemo(context, canvas!.width, canvas!.height, demo, present, Math.max(demo.t, now - began - stood));
        texture!.needsUpdate = true;
        painted = now;
      }
      key = `${show}|${drawn}`;
      CHARACTER_IDS.forEach((id, i) => {
        const won = cup.includes(id);
        let model = cups.get(id);
        if (won && !model) {
          cups.set(id, (model = cupModel()));
          // On the desk, beside his laptop.
          model.position.set(-2.5 + 1.8 * i + 0.42, VILLA_FLOOR.house + 0.75, -23.0);
          group.add(model);
        }
        if (model) model.visible = won;
      });
    },
    dispose() {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      });
      texture?.dispose();
    },
  };
}
