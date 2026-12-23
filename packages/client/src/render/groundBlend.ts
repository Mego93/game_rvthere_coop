import type { CourseDef } from '@lodgy/shared';
import * as THREE from 'three';
import { groundTexture } from './groundTextures';

type Theme = NonNullable<CourseDef['theme']>;

export interface GroundPalette {
  // Far ground, the packed earth between it and the road, the gravel shoulder and the patches, as sRGB colours.
  far: number;
  earth: number;
  shoulder: number;
  patch: number;
  // Strength of the wind ripples in sand, 0 to 1.
  ripples: number;
  // Strength of the slabs and trodden earth between a town's road and its house fronts, 0 to 1.
  paving?: number;
  // 1 for a ground of pale loose gravel with a wide worn track.
  stony?: number;
}

export const GROUND_PALETTES: Record<Theme, GroundPalette> = {
  desert: { far: 0xd9ad72, earth: 0xb98552, shoulder: 0xb08c66, patch: 0xc99763, ripples: 1 },
  valley: { far: 0x8d8a4a, earth: 0x8c6a42, shoulder: 0x8d7c59, patch: 0xb7a05c, ripples: 0 },
  mountain: { far: 0x8f6555, earth: 0x815446, shoulder: 0x8c7064, patch: 0x6b6b57, ripples: 0 },
  city: { far: 0xc59a72, earth: 0xa98668, shoulder: 0xab9379, patch: 0x9d7d60, ripples: 0, paving: 1 },
  airport: { far: 0xcfae7e, earth: 0xa78b69, shoulder: 0xaf9672, patch: 0x9a9155, ripples: 0.4 },
};

// The stony desert of the owner's photo: pale beige limestone gravel, darker beige-brown further out.
export const STONY_PALETTE: GroundPalette = { far: 0xba9a76, earth: 0xb08f6c, shoulder: 0xbc9f7c, patch: 0xa9855f, ripples: 0, stony: 1 };

export interface RoadField {
  data: Uint8Array;
  x0: number;
  z0: number;
  cell: number;
  width: number;
  height: number;
}

const CELL = 4;
// m, distances beyond this read as this; a byte holds a quarter metre.
const REACH = 63.75;

// The distance to the route on a grid over its surroundings, so the shader knows how far from the road a pixel is.
export function roadField(route: readonly (readonly [number, number])[]): RoadField {
  const xs = route.map((p) => p[0]);
  const zs = route.map((p) => p[1]);
  const x0 = Math.min(...xs) - REACH - CELL;
  const z0 = Math.min(...zs) - REACH - CELL;
  const width = Math.ceil((Math.max(...xs) + REACH + CELL - x0) / CELL) + 1;
  const height = Math.ceil((Math.max(...zs) + REACH + CELL - z0) / CELL) + 1;
  const data = new Uint8Array(width * height).fill(255);
  for (let s = 0; s + 1 < route.length; s++) {
    const [ax, az] = route[s]!;
    const [bx, bz] = route[s + 1]!;
    const dx = bx - ax;
    const dz = bz - az;
    const length = dx * dx + dz * dz;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - REACH - x0) / CELL));
    const i1 = Math.min(width - 1, Math.ceil((Math.max(ax, bx) + REACH - x0) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - REACH - z0) / CELL));
    const j1 = Math.min(height - 1, Math.ceil((Math.max(az, bz) + REACH - z0) / CELL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = x0 + i * CELL;
        const z = z0 + j * CELL;
        const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / length));
        const value = Math.min(255, Math.round(Math.hypot(x - ax - t * dx, z - az - t * dz) * 4));
        if (value < data[j * width + i]!) data[j * width + i] = value;
      }
    }
  }
  return { data, x0, z0, cell: CELL, width, height };
}

// The field as the shader reads it: bilinear between the grid points.
export function roadDistanceAt(field: RoadField, x: number, z: number): number {
  const u = Math.min(field.width - 1, Math.max(0, (x - field.x0) / field.cell));
  const v = Math.min(field.height - 1, Math.max(0, (z - field.z0) / field.cell));
  const i = Math.min(field.width - 2, Math.floor(u));
  const j = Math.min(field.height - 2, Math.floor(v));
  const at = (a: number, b: number) => field.data[b * field.width + a]! / 4;
  const low = at(i, j) + (at(i + 1, j) - at(i, j)) * (u - i);
  const high = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (u - i);
  return low + (high - low) * (v - j);
}

export interface GroundLook {
  // Turns a land material into the blended ground; the material keeps its vertex colours and lighting.
  apply(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial;
  dispose(): void;
}

function noiseTexture(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 0x2f6e2b1;
  for (let i = 0; i < size * size * 4; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX = `
{
  vec4 groundWorld = modelMatrix * vec4( transformed, 1.0 );
  vGroundAt = groundWorld.xz;
  vec3 faces = normalize( mat3( modelMatrix ) * objectNormal );
  vGroundSlope = vec4( 1.0 - faces.y, groundWorld.y, abs( faces.x ), abs( faces.z ) );
}`;

// Every feature is a function of the world position, so nothing repeats with the texture's tile.
const FRAGMENT = `
{
  vec2 p = vGroundAt;
  float road = texture2D( uRoadField, ( p - uFieldOrigin ) / uFieldSize + 0.5 / uFieldCells ).r * 63.75;
  float broad = groundNoise( p / 61.0 );
  float mid = groundNoise( p / 23.0 + 31.7 );
  float fine = groundNoise( p / 5.0 + 11.3 );
  float grit = groundNoise( p / 0.7 );
  vec3 colour = uFar;
  // Patch edges are broken up by the finer noise so they do not read as soft blobs.
  colour = mix( colour, uPatch, smoothstep( 0.6, 0.64, mid * 0.5 + broad * 0.3 + fine * 0.14 + groundNoise( p / 1.6 ) * 0.06 ) * 0.7 );
  colour = mix( colour, uEarth, ( 1.0 - smoothstep( 13.0, 24.0, road + ( mid - 0.5 ) * 22.0 ) ) * 0.85 );
  float shoulder = 1.0 - smoothstep( 5.0, 6.6, road + ( fine - 0.5 ) * 4.0 + ( grit - 0.5 ) * 2.5 );
  colour = mix( colour, uShoulder, shoulder );
  #ifdef GROUND_TEXTURES
    // Two turned samples at unrelated scales, mixed by noise, hide the tile.
    float a = texture2D( uDetail, p / 3.3 ).g;
    float b = texture2D( uDetail, mat2( 0.8, -0.6, 0.6, 0.8 ) * p / 11.7 ).g;
    float detail = mix( a, b, smoothstep( 0.35, 0.65, fine ) );
    float stones = texture2D( uStones, mat2( 0.6, 0.8, -0.8, 0.6 ) * p / 4.1 ).g;
    float gravelly = max( shoulder, smoothstep( 0.62, 0.75, groundNoise( p / 13.0 + 71.0 ) ) );
    detail = mix( detail / uDetailMean, stones / uStonesMean, gravelly );
    colour *= mix( 1.0, detail, 0.75 );
  #endif
  // Stone patches and loose pebbles.
  colour *= 1.0 + ( grit - 0.5 ) * ( 0.16 + 0.3 * smoothstep( 0.6, 0.8, groundNoise( p / 9.0 + 5.0 ) ) );
  // Dry stream beds: thin winding bands, paler with darker edges.
  float bed = abs( groundNoise( p / 83.0 + 17.0 ) - 0.5 ) + ( fine - 0.5 ) * 0.012;
  float away = smoothstep( 9.0, 16.0, road );
  away *= smoothstep( 0.45, 0.65, groundNoise( p / 140.0 + 29.0 ) );
  colour = mix( colour, mix( uShoulder, uEarth, 0.5 ) * 1.15, ( 1.0 - smoothstep( 0.006, 0.014, bed ) ) * away * 0.85 );
  colour *= 1.0 - 0.2 * ( 1.0 - smoothstep( 0.0, 0.006, abs( bed - 0.016 ) ) ) * away;
  // Tyre tracks that leave the road and wander beside it.
  float wander = road - 14.0 - ( groundNoise( p / 47.0 + 41.0 ) - 0.5 ) * 16.0;
  float ruts = 1.0 - smoothstep( 0.18, 0.5, abs( abs( wander ) - 0.85 ) );
  colour *= 1.0 - 0.2 * ruts * smoothstep( 0.42, 0.55, groundNoise( p / 90.0 + 3.0 ) );
  float ripple = sin( dot( p, vec2( 1.7, 0.9 ) ) + ( mid + fine ) * 9.0 );
  colour *= 1.0 + ripple * 0.055 * uRipples * smoothstep( 14.0, 28.0, road );
  // Slabs up to the house fronts, broken into patches of trodden earth.
  float street = ( 1.0 - smoothstep( 32.0, 37.0, road + ( fine - 0.5 ) * 4.0 ) ) * smoothstep( 6.5, 8.0, road ) * uPaving;
  if ( street > 0.0 ) {
    vec2 slab = abs( fract( p / 1.6 + vec2( step( 0.5, fract( p.y / 3.2 ) ) * 0.5, 0.0 ) ) - 0.5 );
    float joint = smoothstep( 0.45, 0.49, max( slab.x, slab.y ) ) * ( 1.0 - smoothstep( 60.0, 120.0, length( vViewPosition ) ) );
    float laid = smoothstep( 0.4, 0.46, groundNoise( p / 8.0 + 83.0 ) * 0.8 + grit * 0.2 );
    vec3 stone = mix( uEarth, uShoulder * ( 0.82 - 0.2 * joint ), laid );
    colour = mix( colour, stone, street * 0.9 );
  }
  if ( uStony > 0.5 ) {
    // A wide pale track, and small limestone stones lying everywhere, each with its own shadow; they fade out before they shimmer.
    float track = 1.0 - smoothstep( 7.0, 10.5, road + ( mid - 0.5 ) * 5.0 );
    colour = mix( colour, uShoulder * 1.04, track * 0.5 );
    float close = 1.0 - smoothstep( 18.0, 55.0, length( vViewPosition ) );
    for ( int layer = 0; layer < 2; layer ++ ) {
      float size = layer == 0 ? 0.13 : 0.34;
      vec2 cellAt = floor( p / size );
      vec4 stone = texture2D( uNoise, ( cellAt + 0.5 ) / 256.0 );
      vec4 other = texture2D( uNoise, ( cellAt.yx + vec2( 91.5, 37.5 ) ) / 256.0 );
      vec2 off = p / size - cellAt - 0.5 - ( vec2( other.r, stone.g ) - 0.5 ) * 0.4;
      float radius = 0.16 + other.r * 0.2;
      float present = step( layer == 0 ? 0.5 : 0.86, stone.r ) * close;
      // Corners cut at different angles, so no two look like the same round dot.
      float turn = other.b * 3.14;
      vec2 spun = mat2( cos( turn ), sin( turn ), - sin( turn ), cos( turn ) ) * off * vec2( 1.0, 1.0 + stone.b * 0.6 );
      float reach = mix( length( spun ), ( abs( spun.x ) + abs( spun.y ) ) * 0.78, 0.8 );
      float body = 1.0 - smoothstep( radius - 0.05, radius, reach );
      float shadow = 1.0 - smoothstep( radius - 0.04, radius + 0.08, length( off - vec2( 0.14, 0.12 ) ) );
      colour *= 1.0 - 0.34 * shadow * ( 1.0 - body ) * present;
      colour = mix( colour, vec3( 0.46, 0.37, 0.27 ) * ( 0.62 + stone.g * 0.6 ), body * present * 0.72 );
    }
  }
  if ( uStony > 0.5 ) {
    // Patches of redder, rain-washed earth; the clods lying on them are real stones.
    float bare = smoothstep( 0.52, 0.72, groundNoise( p / 13.0 + 5.0 ) ) * smoothstep( 11.0, 16.0, road );
    colour *= mix( vec3( 1.0 ), vec3( 0.94, 0.84, 0.75 ), bare );
    // Slopes are fluted by rills running down them, each face streaked across its own width, with faint level bands of rock.
    float steep = smoothstep( 0.04, 0.24, vGroundSlope.x );
    float height = vGroundSlope.y;
    float wander = groundNoise( p / 9.0 ) * 2.5;
    float acrossX = groundNoise( vec2( p.y / 2.3 + wander, height / 17.0 + 7.0 ) );
    float acrossZ = groundNoise( vec2( p.x / 2.3 + wander, height / 17.0 + 29.0 ) );
    float share = vGroundSlope.z / max( vGroundSlope.z + vGroundSlope.w, 0.001 );
    float flute = mix( acrossZ, acrossX, smoothstep( 0.25, 0.75, share ) );
    colour *= 1.0 + steep * ( ( flute - 0.5 ) * 0.55 + 0.05 * sin( height * 2.3 + wander * 2.0 ) );
  }
  // Soft colour variation over 20 to 80 m.
  colour *= 0.82 + broad * 0.22 + mid * 0.14;
  colour.r *= 0.96 + groundNoise( p / 37.0 + 57.0 ) * 0.08;
  diffuseColor.rgb *= colour;
}`;

const DECLARE = `
uniform sampler2D uRoadField;
uniform sampler2D uNoise;
uniform sampler2D uDetail;
uniform sampler2D uStones;
uniform float uDetailMean;
uniform float uStonesMean;
uniform vec2 uFieldOrigin;
uniform vec2 uFieldSize;
uniform vec2 uFieldCells;
uniform vec3 uFar;
uniform vec3 uEarth;
uniform vec3 uShoulder;
uniform vec3 uPatch;
uniform float uRipples;
uniform float uPaving;
uniform float uStony;
varying vec2 vGroundAt;
varying vec4 vGroundSlope;
float groundNoise( vec2 p ) { return texture2D( uNoise, p / 256.0 ).r; }
`;

// The average of a texture's green in linear light, so that using it as detail keeps the palette's brightness.
function meanOf(texture: THREE.Texture | null): number {
  if (!texture || typeof document === 'undefined') return 0.4;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const context = canvas.getContext('2d');
  if (!context) return 0.4;
  context.drawImage(texture.image as CanvasImageSource, 0, 0, 16, 16);
  const pixels = context.getImageData(0, 0, 16, 16).data;
  let sum = 0;
  for (let i = 1; i < pixels.length; i += 4) sum += (pixels[i]! / 255) ** 2.2;
  return Math.max(0.02, sum / (pixels.length / 4));
}

export function createGroundLook(route: readonly (readonly [number, number])[], theme: Theme, { flat = false, lite = false, palette: own }: { flat?: boolean; lite?: boolean; palette?: GroundPalette } = {}): GroundLook {
  const field = roadField(route);
  const fieldTexture = new THREE.DataTexture(field.data, field.width, field.height, THREE.RedFormat);
  fieldTexture.unpackAlignment = 1;
  fieldTexture.magFilter = THREE.LinearFilter;
  fieldTexture.minFilter = THREE.LinearFilter;
  fieldTexture.needsUpdate = true;
  const noise = noiseTexture();
  const detail = flat ? null : groundTexture('sand', 'diffuse');
  const stones = flat ? null : groundTexture('gravel', 'diffuse');
  if (detail) detail.anisotropy = lite ? 1 : 4;
  if (stones) stones.anisotropy = lite ? 1 : 4;
  const palette = own ?? GROUND_PALETTES[theme];
  const uniforms = {
    uRoadField: { value: fieldTexture },
    uNoise: { value: noise },
    uDetail: { value: detail },
    uStones: { value: stones },
    uDetailMean: { value: meanOf(detail) },
    uStonesMean: { value: meanOf(stones) },
    uFieldOrigin: { value: new THREE.Vector2(field.x0, field.z0) },
    uFieldSize: { value: new THREE.Vector2(field.width * field.cell, field.height * field.cell) },
    uFieldCells: { value: new THREE.Vector2(field.width, field.height) },
    uFar: { value: new THREE.Color(palette.far) },
    uEarth: { value: new THREE.Color(palette.earth) },
    uShoulder: { value: new THREE.Color(palette.shoulder) },
    uPatch: { value: new THREE.Color(palette.patch) },
    uRipples: { value: palette.ripples },
    uPaving: { value: palette.paving ?? 0 },
    uStony: { value: palette.stony ?? 0 },
  };
  const textured = detail !== null && stones !== null;
  return {
    apply(material) {
      material.color.set(0xffffff);
      material.map = null;
      material.normalMap = null;
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = `varying vec2 vGroundAt;\nvarying vec4 vGroundSlope;\n${shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX}`)}`;
        shader.fragmentShader = `${textured ? '#define GROUND_TEXTURES\n' : ''}${DECLARE}${shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${FRAGMENT}`)}`;
      };
      material.customProgramCacheKey = () => `ground:${textured}`;
      return material;
    },
    dispose() {
      fieldTexture.dispose();
      noise.dispose();
    },
  };
}
