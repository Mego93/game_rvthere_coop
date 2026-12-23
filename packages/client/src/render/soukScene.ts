import type { BuiltCourse, Spot, Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { SPOT_LABELS, markerShown } from '../ui/story/spots';
import type { SceneOptions } from './groundTextures';
import { atlasPictures, mergeStatic, type PaintSheet } from './mergeStatic';
import { hasModel, instantiate } from './models';
import { createSouk, type Prop, type PropName } from './soukGoods';
import { SoukKit } from './soukKit';
import { bakeLight } from './soukLightmap';
import { lamps } from './soukDressing';
import { createSoukMaterials } from './soukMaterials';
import { painted } from './soukPaint';
import { buildStreet } from './soukStreet';
import { buildThings } from './soukThings';
import { buildWalls } from './soukWalls';

export interface SoukScene {
  group: THREE.Group;
  // Turns the lamps up after dark and shows the spot markers in range.
  update(args: { feet: Vec3 | null; night: boolean; now: number }): void;
  dispose(): void;
}

const KEYS: Partial<Record<PropName, string>> = { atm: 'villa.atm', laptop: 'villa.laptop', moped: 'decor.moped', palm: 'airport.palmTall' };
// The plain scene lays red earth round every course; the souk has its own ground out to the horizon.
export function stripPlainGround(scene: THREE.Scene): void {
  scene.getObjectByName('terrain')?.removeFromParent();
}

export const propKey = (model: PropName): string => KEYS[model] ?? `souk.${model}`;

function markerSprite(spot: Spot): THREE.Sprite {
  const label = SPOT_LABELS[spot.kind];
  let map: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 80;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = 'rgba(20, 16, 12, 0.78)';
      context.strokeStyle = '#f2a541';
      context.lineWidth = 5;
      context.beginPath();
      context.roundRect(6, 6, 180, 54, 27);
      context.fill();
      context.stroke();
      context.fillStyle = '#ffffff';
      context.font = '700 30px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(label, 96, 34, 160);
    }
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  sprite.scale.set(1.2, 0.5, 1);
  sprite.center.set(0.5, 0);
  sprite.position.set(spot.pos.x, spot.pos.y + 2.1, spot.pos.z);
  sprite.visible = false;
  sprite.name = `marker-${spot.id}`;
  return sprite;
}

// Goods whose own pictures are too dark to read in a niche are lifted.
const LIFT: Partial<Record<PropName, number>> = { babouche: 2.6, sneaker: 1.8, satchel: 1.6, 'shoulder-bag': 1.6 };

// The models, each on its own copy of the materials, so that the souk may light and repaint them.
function standProps(props: readonly Prop[]): { atlassed: THREE.Group; leafy: THREE.Group } {
  const atlassed = new THREE.Group();
  const leafy = new THREE.Group();
  const copies = new Map<string, THREE.Material>();
  const templates = new Map<string, THREE.Group | null>();
  for (const prop of props) {
    const key = propKey(prop.model);
    if (!templates.has(key)) templates.set(key, hasModel(key) ? instantiate(key) : null);
    const template = templates.get(key);
    if (!template) continue;
    const model = template.clone();
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const copy = (material: THREE.Material) => {
        const lift = LIFT[prop.model] ?? 1;
        const id = `${material.uuid} ${prop.tint ?? ''} ${lift}`;
        let made = copies.get(id);
        if (!made) {
          made = material.clone();
          made.userData = {};
          if (prop.tint !== undefined) (made as THREE.MeshStandardMaterial).color?.multiply(new THREE.Color(prop.tint));
          (made as THREE.MeshStandardMaterial).color?.multiplyScalar(lift);
          copies.set(id, made);
        }
        return made;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
    });
    const wrapper = new THREE.Group();
    prop.matrix.decompose(wrapper.position, wrapper.quaternion, wrapper.scale);
    wrapper.name = prop.model;
    wrapper.add(model);
    // The palm's leaves are cut out of their picture, which a shared sheet would fill in.
    (prop.model === 'palm' ? leafy : atlassed).add(wrapper);
  }
  return { atlassed, leafy };
}

export function createSoukScene(course: BuiltCourse, options: SceneOptions & { paint?: PaintSheet } = {}): SoukScene {
  const lite = options.lite === true;
  const group = new THREE.Group();
  group.name = 'souk';
  const materials = createSoukMaterials(lite, bakeLight(lamps()));
  const kit = new SoukKit(materials, lite);
  const souk = createSouk(kit);
  buildWalls(souk);
  buildStreet(souk);
  buildThings(souk);
  kit.flush(group);

  const { atlassed, leafy } = standProps(souk.props);
  group.add(atlassed, leafy);
  atlasPictures([atlassed], lite ? 128 : 256, options.paint);
  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) for (const material of [mesh.material].flat()) materials.patch(material);
  });
  // The few palms stand beyond the walls all round: one mesh for them all.
  for (const mesh of [...mergeStatic(group, [atlassed], kit.cell), ...mergeStatic(group, [leafy])]) materials.patch(mesh.material as THREE.Material);

  // A soft halo round every lantern after dark, all of them one draw.
  const dot = painted(64, 7, (c, size) => {
    const soft = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    soft.addColorStop(0, 'rgba(255, 196, 110, 0.55)');
    soft.addColorStop(0.35, 'rgba(255, 160, 70, 0.18)');
    soft.addColorStop(1, 'rgba(255, 140, 50, 0)');
    c.fillStyle = soft;
    c.fillRect(0, 0, size, size);
  }, false);
  const halos = new THREE.Points(new THREE.BufferGeometry().setFromPoints(souk.halos), new THREE.PointsMaterial({ map: dot, size: 1.3, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  halos.name = 'souk-halos';
  halos.visible = false;
  group.add(halos);

  const markers = (course.spots ?? []).filter((spot) => spot.kind !== 'couch').map((spot) => ({ spot, sprite: markerSprite(spot) }));
  for (const { sprite } of markers) group.add(sprite);

  return {
    group,
    update({ feet, night, now = 0 }) {
      materials.setNight(night);
      halos.visible = night;
      for (const { spot, sprite } of markers) {
        sprite.visible = markerShown(spot, feet);
        if (sprite.visible) sprite.position.y = spot.pos.y + 2.1 + Math.sin(now * 3 + spot.pos.x) * 0.05;
      }
    },
    dispose() {
      materials.lightTexture.dispose();
      for (const { sprite } of markers) sprite.material.map?.dispose();
    },
  };
}
