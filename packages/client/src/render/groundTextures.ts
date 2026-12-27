import type { Surface } from '@lodgy/shared';
import * as THREE from 'three';

const BASE_URL = '/textures/';

export interface SceneOptions {
  // No normal maps and no anisotropic filtering (touch).
  lite?: boolean;
  // Flat colours instead of textures: software GL fills pixels on the CPU and cannot afford them.
  flat?: boolean;
  // The race stages' blended ground, for every land material; it replaces their texture and tint.
  ground?: import('./groundBlend').GroundLook;
  // Multiplies the colour of the land beside the road; left out, the land looks as it always did.
  tint?: number;
  // The colour of the sides of the ground boxes, drawn apart from the tops; left out, the sides take their surface like the tops. The road's asphalt is nearly black where no sun falls on it.
  kerb?: number;
  // Draws the asphalt stretches as loose gravel; the surface the car drives on is the course's.
  looseRoad?: boolean;
  // The land around the course as one mesh, for a course played close enough to its middle that the parts of it are all in view.
  wholeTerrain?: boolean;
  // Where the road's end is marked by what stands there.
  noFinish?: boolean;
  // Left out for a course that brings its own land, which the flat surround would lie over.
  surround?: boolean;
}

// The land's tint for a course theme; the desert, the city, the airport and a course with no theme have none.
export const THEME_GROUND_TINT: Readonly<Record<string, number>> = { valley: 0x8fbf5f, mountain: 0x9b8f80 };

export function tintFor(theme: string | undefined): number | undefined {
  return theme === undefined ? undefined : THEME_GROUND_TINT[theme];
}

// A material colour times the tint; the colour itself when there is no tint.
export function tinted(colour: number, tint: number | undefined): number {
  return tint === undefined ? colour : new THREE.Color(colour).multiply(new THREE.Color(tint)).getHex();
}

export type TextureSet = 'asphalt' | 'gravel' | 'sand' | 'pebbles' | 'red-earth' | 'paving-pavers' | 'paving-large' | 'concrete' | 'kerb' | 'grass';
export type TextureKind = 'diffuse' | 'normal';

export const SURFACE_TEXTURE: Record<Surface, TextureSet> = { road: 'asphalt', gravel: 'gravel', sand: 'sand', riverbed: 'pebbles', mud: 'pebbles', dirt: 'red-earth' };
// The last five are the arrival's paving, concrete, kerbs and planted beds (step 43a2); no surface of the shared courses uses them.
export const TEXTURE_SETS: readonly TextureSet[] = ['asphalt', 'gravel', 'sand', 'pebbles', 'red-earth', 'paving-pavers', 'paving-large', 'concrete', 'kerb', 'grass'];

const textures = new Map<string, THREE.Texture>();
let preload: Promise<void> | null = null;

export function groundTexture(set: TextureSet, kind: TextureKind): THREE.Texture | null {
  return textures.get(`${set}/${kind}`) ?? null;
}

export function groundTextureCount(normals: boolean): number {
  return TEXTURE_SETS.length * (normals ? 2 : 1);
}

// Never rejects: a failed file logs once and its surface keeps its flat colour. Touch devices skip the normal maps.
export function preloadGroundTextures(normals: boolean, onProgress?: (done: number, total: number) => void): Promise<void> {
  preload ??= (async () => {
    const loader = new THREE.TextureLoader();
    const kinds: TextureKind[] = normals ? ['diffuse', 'normal'] : ['diffuse'];
    const files = TEXTURE_SETS.flatMap((set) => kinds.map((kind) => ({ set, kind })));
    let done = 0;
    await Promise.all(
      files.map(async ({ set, kind }) => {
        try {
          const texture = await loader.loadAsync(`${BASE_URL}${set}/${kind}.jpg`);
          texture.wrapS = THREE.RepeatWrapping;
          texture.wrapT = THREE.RepeatWrapping;
          texture.colorSpace = kind === 'diffuse' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          texture.userData.shared = true;
          textures.set(`${set}/${kind}`, texture);
        } catch (error) {
          console.warn(`texture ${set}/${kind} failed to load`, error);
        }
        onProgress?.(++done, files.length);
      }),
    );
  })();
  return preload;
}
