import * as THREE from 'three';
import type { ModelKey } from '../modelManifest';
import { canvasTexture } from '../signTexture';
import type { WalkAssets } from './walkAssets';
import { WalkBatch, newLight, type Gap } from './walkBatch';
import { WALL } from './walkFacade';
import { HOME_HALF, HOME_Z, createHome, type Home } from './walkHouse';
import { ARCADE_AT, PIANO_AT, STRETCH, kindAt, type Kind, type Rect, type Things } from './walkKinds';
import { leaves } from './walkFurniture';
import { paintAtlas, paintCobbles, paintGlow, paintSky, paintStone } from './walkPaint';
import { brick, floor, walkSurfaces, type Pen } from './walkShapes';

// The quiet street: stretches of 11.2 m built once each and set out again as they come, the ground, the sky and the house one comes home to.

export { STRETCH };

export interface WalkSetView {
  // Street x in the middle of the picture.
  x: number;
  // Street x drawn at local 0, a multiple of STRETCH.
  origin: number;
  doorX: number | null;
  lamp: number;
  door: number;
  window: number;
  // 0 the blue hour to 1 the first sun.
  dawn: number;
}

export interface WalkSetPictures {
  want(slots: readonly number[]): void;
  at(slot: number): { texture: THREE.Texture | null; aspect: number } | null;
}

export interface CreditPanel {
  title: string;
  lines: readonly { text: string; colour?: string }[];
}

export interface WalkSetOptions {
  lite: boolean;
  // Huu's street has the arcade with the piano.
  piano: boolean;
  assets: WalkAssets | null;
  game: ((key: ModelKey) => THREE.Object3D | null) | null;
  pictures: WalkSetPictures;
  creditAt(slot: number): CreditPanel;
}

export interface WalkSet {
  root: THREE.Group;
  update(view: WalkSetView, seconds: number): void;
  homeDoor: { z: number };
  // Where a seated figure's root goes; x is street metres.
  pianoSeat: { x: number; y: number; z: number; yaw: number };
  dispose(): void;
}

// Street metres drawn either side of the middle of the picture: enough for a 2.4 wide screen at the fronts.
const REACH = 14.5;
const GAP = HOME_HALF + 0.08;
// No furniture within this of the door's middle.
export const DOOR_ZONE = 1.45;
const DOOR_GAP = 0.85;
const COOL = new THREE.Color(0.74, 0.82, 1.04);
const WARM = new THREE.Color(1.12, 1.0, 0.9);

interface Stretch {
  key: string;
  i: number;
  kind: Kind;
  group: THREE.Group;
  // Geometry of its own, for one cut to make room for the home.
  own: THREE.BufferGeometry[];
  picture: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null;
  credits: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null;
}

const SERIF = "Georgia, 'Times New Roman', serif";

// A name's own colour, deep enough to read on the pale stone.
export function ink(colour: string): string {
  const hsl = { h: 0, s: 0, l: 0 };
  const made = new THREE.Color(colour);
  made.getHSL(hsl, THREE.SRGBColorSpace);
  return `#${made.setHSL(hsl.h, hsl.s, Math.min(hsl.l, 0.34), THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace)}`;
}

// One line, or the two most even halves of one too long for `room`.
export function wrap(c: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, room: number): string[] {
  if (c.measureText(text).width <= room) return [text];
  const words = text.split(' ');
  let best: string[] = [text];
  let widest = Infinity;
  for (let i = 1; i < words.length; i++) {
    const halves = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const wide = Math.max(...halves.map((half) => c.measureText(half).width));
    if (wide < widest) [best, widest] = [halves, wide];
  }
  return best;
}

// Old sign painting on the stone: a faded ground, a double rule and the names, worn away in specks.
function paintPanel(panel: CreditPanel, rect: Rect, density: number): THREE.CanvasTexture | null {
  const [wide, high] = [rect.x1 - rect.x0, rect.y1 - rect.y0];
  return canvasTexture(Math.round(wide * density), Math.round(high * density), (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(248,232,200,0.5)';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(96,44,40,0.65)';
    c.lineWidth = density * 0.035;
    c.strokeRect(density * 0.07, density * 0.07, w - density * 0.14, h - density * 0.14);
    c.lineWidth = density * 0.012;
    c.strokeRect(density * 0.14, density * 0.14, w - density * 0.28, h - density * 0.28);
    const columns = panel.lines.length > 8 ? 2 : 1;
    const room = w / columns - density * 0.34;
    // A long name takes two lines and is not squeezed.
    let line = Math.min(0.44, (high - 0.4) / (Math.ceil(panel.lines.length / columns) + 1.7)) * density;
    let entries: { text: string; colour: string }[][] = [];
    for (let pass = 0; pass < 2; pass++) {
      c.font = `700 ${line * 0.84}px ${SERIF}`;
      entries = panel.lines.map((entry) => wrap(c, entry.text, room).map((text) => ({ text, colour: entry.colour ? ink(entry.colour) : '#3f2a2a' })));
      const total = entries.reduce((n, parts) => n + parts.length, 0);
      line = Math.min(line, ((high - 0.4) / (Math.ceil(total / columns) + 1.7)) * density);
    }
    const flat = entries.flat();
    const rows = Math.ceil(flat.length / columns);
    const title = Math.min(0.5 * density, line * 1.3);
    const top = (h - (title * 1.5 + rows * line)) / 2;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${title}px ${SERIF}`;
    c.fillStyle = '#6a1f2a';
    c.fillText(panel.title, w / 2, top + title * 0.55, w - density * 0.4);
    c.fillRect(w * 0.3, top + title * 1.15, w * 0.4, density * 0.022);
    c.font = `700 ${line * 0.84}px ${SERIF}`;
    flat.forEach((entry, i) => {
      const column = Math.floor(i / rows);
      c.fillStyle = entry.colour;
      c.fillText(entry.text, (w / columns) * (column + 0.5), top + title * 1.5 + (i - column * rows + 0.5) * line, room);
    });
    // Worn by the weather.
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2200; i++) {
      const n = (k: number) => Math.abs(Math.sin(i * k) * 43758.5453) % 1;
      c.fillStyle = `rgba(0,0,0,${0.15 + n(3.3) * 0.45})`;
      c.fillRect(n(12.9) * w, n(78.2) * h, 1 + n(5.1) * 3, 1 + n(9.7) * 2);
    }
    c.globalCompositeOperation = 'source-over';
  });
}

export function createWalkSet(options: WalkSetOptions): WalkSet {
  const root = new THREE.Group();
  root.name = 'walk-set';
  const assets = options.assets;
  const painted = { stone: paintStone(), atlas: paintAtlas(), cobbles: paintCobbles(), glow: paintGlow(), sky: paintSky() };
  const surfaces = walkSurfaces({ stone: painted.stone, paving: assets?.textures.paving ?? null, cobbles: painted.cobbles, atlas: painted.atlas, glow: painted.glow });
  const materials = new Map<string, THREE.MeshBasicMaterial>();
  const things: Things = { lite: options.lite, piano: assets?.piano ?? null, game: (key) => options.game?.(key) ?? null };
  const built = new Map<Kind, THREE.Group>();
  const live = new Map<string, Stretch>();
  const flat = new THREE.PlaneGeometry(1, 1);
  const density = options.lite ? 120 : 150;
  let wanted = '';
  let home: Home | null = null;
  let gone = false;

  const poured = (kind: Kind, gap: Gap | null): THREE.Group => {
    const light = newLight();
    light.pools.push(...kind.pools);
    const batch = new WalkBatch(light, materials, gap);
    const pen: Pen = { ...batch.brush(), s: surfaces };
    kind.build(pen, things);
    return batch.build().get('shell')!;
  };

  // The ground is one strip, moved along by whole stretches.
  const ground = (() => {
    const batch = new WalkBatch(newLight(), materials);
    const pen: Pen = { ...batch.brush(), s: surfaces };
    const [a, b] = [-2 * STRETCH, 3 * STRETCH];
    floor(pen, surfaces.paving, a, b, WALL - 0.3, 1.4, 0, surfaces.paving.map ? 0xc2bbb4 : 0x7b7780, undefined, 0.8);
    for (let x = a; x < b - 0.01; x += 1.4) brick(pen, x + 0.008, x + 1.392, -0.18, 0.006, 1.4, 1.62, 0xb9b4ac, surfaces.stone);
    floor(pen, surfaces.solid, a, b, 1.62, 1.86, -0.157, 0x3c4150, undefined, 1.4);
    floor(pen, surfaces.cobbles, a, b, 1.86, 12, -0.16, 0xc4c6d2, undefined, 1);
    for (let k = 0; k < 5; k++) leaves(pen, a + k * STRETCH, a + (k + 1) * STRETCH, 1.62, 2.1, -0.15, 14, 5);
    return batch.build().get('shell')!;
  })();
  ground.name = 'ground';
  root.add(ground);

  const skyMaterial = new THREE.MeshBasicMaterial({ map: painted.sky, color: painted.sky ? 0xffffff : 0xc9a9bd, toneMapped: false, fog: false, depthWrite: false });
  const skyGeometry = new THREE.PlaneGeometry(90, 11);
  const skyUv = skyGeometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < skyUv.count; i++) skyUv.setX(i, skyUv.getX(i) * 3);
  const sky = new THREE.Mesh(skyGeometry, skyMaterial);
  sky.name = 'sky';
  sky.renderOrder = -1;
  root.add(sky);

  const free = (stretch: Stretch) => {
    root.remove(stretch.group);
    for (const g of stretch.own) g.dispose();
    stretch.picture?.material.dispose();
    if (stretch.credits) {
      stretch.credits.material.map?.dispose();
      stretch.credits.material.dispose();
      stretch.credits.geometry.dispose();
    }
  };

  const make = (key: string, i: number, gap: Gap | null): Stretch => {
    const kind = kindAt(i, options.piano);
    let group: THREE.Group;
    const own: THREE.BufferGeometry[] = [];
    if (gap) {
      group = poured(kind, gap);
      for (const mesh of group.children as THREE.Mesh[]) own.push(mesh.geometry);
    } else {
      let made = built.get(kind);
      if (!made) built.set(kind, (made = poured(kind, null)));
      group = made.clone();
    }
    group.name = `stretch-${i}:${kind.name}`;
    const hidden = (x0: number, x1: number) => gap !== null && x1 > gap.x0 && x0 < gap.x1;
    // A poster or a shelter goes with its photo; a shop window goes under the house.
    const lost = (box: { x: number; w: number }) => (kind.holder === 'window' ? hidden(box.x - box.w / 2, box.x + box.w / 2) : (group.userData.gone as string[]).includes('holder'));
    let picture: Stretch['picture'] = null;
    const box = kind.picture;
    if (box && i >= 0 && !lost(box)) {
      picture = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }));
      picture.name = 'picture';
      picture.position.set(box.x, box.y, box.z + 0.012);
      picture.visible = false;
      group.add(picture);
    }
    let credits: Stretch['credits'] = null;
    const rect = kind.credits;
    if (rect && i >= 0 && !hidden(rect.x0, rect.x1)) {
      const panel = options.creditAt(i);
      const texture = panel.title || panel.lines.length > 0 ? paintPanel(panel, rect, density) : null;
      if (texture) {
        credits = new THREE.Mesh(new THREE.PlaneGeometry(rect.x1 - rect.x0, rect.y1 - rect.y0), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
        credits.name = 'credits';
        credits.renderOrder = 1;
        credits.position.set((rect.x0 + rect.x1) / 2, (rect.y0 + rect.y1) / 2, WALL + 0.012);
        group.add(credits);
      }
    }
    root.add(group);
    return { key, i, kind, group, own, picture, credits };
  };

  // The photo whole, as large as its mount takes it.
  const hang = (stretch: Stretch) => {
    const mesh = stretch.picture;
    if (!mesh) return;
    const found = options.pictures.at(stretch.i);
    const texture = found?.texture ?? null;
    if (mesh.material.map !== texture) {
      mesh.material.map = texture;
      mesh.material.needsUpdate = true;
    }
    mesh.visible = texture !== null;
    if (!found || !texture) return;
    const box = stretch.kind.picture!;
    const [w, h] = [box.w - 0.16, box.h - 0.16];
    const width = Math.min(w, h * found.aspect);
    mesh.scale.set(width, width / found.aspect, 1);
  };

  const tint = new THREE.Color();

  return {
    root,
    homeDoor: { z: HOME_Z },
    pianoSeat: { x: STRETCH + ARCADE_AT + 0.23, y: 0.17, z: PIANO_AT.z, yaw: -Math.PI / 2 },
    update(view) {
      if (gone) return;
      const first = Math.floor((view.x - REACH) / STRETCH);
      const last = Math.floor((view.x + REACH) / STRETCH);
      const keep = new Set<string>();
      for (let i = first; i <= last; i++) {
        let gap: Gap | null = null;
        if (view.doorX !== null) {
          const at = view.doorX - i * STRETCH;
          const around = (half: number) => ({ x0: at - half, x1: at + half });
          if (at + GAP > 0 && at - GAP < STRETCH) gap = { ...around(GAP), z: WALL + 0.25, door: around(DOOR_GAP), zone: around(DOOR_ZONE) };
        }
        const key = gap ? `${i}:${view.doorX!.toFixed(3)}` : `${i}`;
        keep.add(key);
        let stretch = live.get(key);
        if (!stretch) live.set(key, (stretch = make(key, i, gap)));
        stretch.group.position.x = i * STRETCH - view.origin;
        hang(stretch);
      }
      for (const [key, stretch] of live) {
        if (keep.has(key)) continue;
        free(stretch);
        live.delete(key);
      }
      const slots: number[] = [];
      for (let i = Math.max(0, first); i <= last + 2; i++) slots.push(i);
      if (slots.join() !== wanted) {
        wanted = slots.join();
        options.pictures.want(slots);
      }
      const middle = Math.floor(view.x / STRETCH) * STRETCH - view.origin;
      ground.position.x = middle;
      sky.position.set(view.x - view.origin, 8.5, -30);
      if (painted.sky) painted.sky.offset.x = (view.x * 0.0016) % 1;

      if (view.doorX !== null) {
        if (!home) {
          home = createHome(surfaces, materials);
          root.add(home.root);
        }
        home.root.position.x = view.doorX - view.origin;
        home.update(view.lamp, view.door, view.window);
      } else if (home) {
        root.remove(home.root);
        home.dispose();
        home = null;
      }

      tint.copy(COOL).lerp(WARM, view.dawn);
      for (const material of materials.values()) material.color.copy(tint);
      for (const stretch of live.values()) {
        stretch.credits?.material.color.copy(tint);
        stretch.picture?.material.color.setRGB(0.97 + 0.03 * view.dawn, 0.96 + 0.03 * view.dawn, 0.95);
      }
      skyMaterial.color.setRGB(0.88 + 0.16 * view.dawn, 0.9 + 0.12 * view.dawn, 1);
      if (!painted.sky) skyMaterial.color.multiply(tint);
    },
    dispose() {
      gone = true;
      for (const stretch of live.values()) free(stretch);
      live.clear();
      home?.dispose();
      for (const group of [...built.values(), ground]) for (const mesh of group.children as THREE.Mesh[]) mesh.geometry.dispose();
      built.clear();
      for (const material of materials.values()) material.dispose();
      materials.clear();
      flat.dispose();
      skyGeometry.dispose();
      skyMaterial.dispose();
      for (const texture of Object.values(painted)) texture?.dispose();
      root.clear();
    },
  };
}
