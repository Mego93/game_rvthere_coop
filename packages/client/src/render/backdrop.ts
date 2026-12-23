import type { CourseDef } from '@lodgy/shared';
import * as THREE from 'three';
import { canvasTexture } from './signTexture';

type Theme = NonNullable<CourseDef['theme']>;
type Layer = 'atlas' | 'grove' | 'town';

export const BACKDROP_LAYERS: Record<Theme, readonly Layer[]> = {
  desert: ['atlas', 'grove'],
  valley: ['atlas', 'grove'],
  mountain: ['atlas'],
  city: ['atlas', 'town'],
  airport: ['atlas', 'town', 'grove'],
};

const WIDTH = 2048;
const HEIGHT = 256;
// rad the picture reaches above the horizon.
const RISE = 0.2;

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The horizon all round: the y of the canvas's bottom is the horizon itself.
function paint(context: CanvasRenderingContext2D, layers: readonly Layer[], tall: number): void {
  const random = seeded(4067);
  if (layers.includes('atlas')) {
    // Whole numbers of waves, so that the two ends of the strip meet.
    const ridge = (x: number) => {
      const a = (x / WIDTH) * Math.PI * 2;
      return HEIGHT - tall * (0.55 + 0.2 * Math.sin(a * 3 + 1) + 0.13 * Math.sin(a * 7 + 4) + 0.07 * Math.sin(a * 19) + 0.03 * Math.sin(a * 47 + 2));
    };
    const trace = () => {
      context.beginPath();
      context.moveTo(0, HEIGHT);
      for (let x = 0; x <= WIDTH; x += 4) context.lineTo(x, ridge(x));
      context.lineTo(WIDTH, HEIGHT);
      context.closePath();
    };
    // A farther, paler range stands behind the near one.
    context.beginPath();
    context.moveTo(0, HEIGHT);
    for (let x = 0; x <= WIDTH; x += 4) {
      const a = (x / WIDTH) * Math.PI * 2;
      context.lineTo(x, HEIGHT - tall * (0.68 + 0.16 * Math.sin(a * 5 + 2) + 0.1 * Math.sin(a * 11 + 5) + 0.04 * Math.sin(a * 29)));
    }
    context.lineTo(WIDTH, HEIGHT);
    context.fillStyle = 'rgba(168,186,214,0.5)';
    context.fill();
    trace();
    context.fillStyle = 'rgba(132,150,182,0.72)';
    context.fill();
    context.save();
    trace();
    context.clip();
    // Snow above a ragged line, with tongues down the gullies.
    // Three thin coats, each reaching a little lower, so the snow has no hard edge.
    const edge: number[] = [];
    for (let x = 0; x <= WIDTH; x += 6) edge.push(Math.max(ridge(x), HEIGHT - tall * 0.72) + 2 + random() * 9 * (x % 24 === 0 ? 2 : 1));
    for (const drop of [0, 5, 11]) {
      context.fillStyle = 'rgba(238,242,250,0.34)';
      context.beginPath();
      context.moveTo(0, 0);
      edge.forEach((y, i) => context.lineTo(i * 6, y + drop + (drop ? random() * 5 : 0)));
      context.lineTo(WIDTH, 0);
      context.fill();
    }
    context.restore();
    // Haze lies thickest at the foot.
    const haze = context.createLinearGradient(0, HEIGHT - tall * 0.8, 0, HEIGHT);
    haze.addColorStop(0, 'rgba(206,216,232,0)');
    haze.addColorStop(1, 'rgba(214,220,230,0.75)');
    context.save();
    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = haze;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.restore();
  }
  if (layers.includes('town')) {
    for (let x = 0; x < WIDTH; ) {
      const w = 8 + random() * 18;
      const h = 6 + random() * 14;
      context.fillStyle = ['#b98a7c', '#a87c72', '#c49b88'][Math.floor(random() * 3)]!;
      context.fillRect(x, HEIGHT - h, w + 1, h);
      x += w;
    }
    for (const at of [0.12, 0.61]) {
      const x = at * WIDTH;
      context.fillStyle = '#a5705f';
      context.fillRect(x, HEIGHT - 74, 15, 74);
      context.fillRect(x + 4, HEIGHT - 90, 7, 16);
      context.fillRect(x + 6.5, HEIGHT - 100, 2, 10);
    }
  }
  if (layers.includes('grove')) {
    context.strokeStyle = 'rgba(86,104,80,0.95)';
    context.lineWidth = 2;
    for (let i = 0; i < 520; i++) {
      // Palms stand in groves with open ground between.
      const x = (Math.floor(i / 40) * 157 + random() * 90) % WIDTH;
      const h = 9 + random() * 13;
      context.beginPath();
      context.moveTo(x, HEIGHT);
      context.lineTo(x, HEIGHT - h);
      for (const a of [-2.7, -2.2, -1.57, -0.9, -0.4]) {
        context.moveTo(x, HEIGHT - h);
        context.quadraticCurveTo(x + Math.cos(a) * 4, HEIGHT - h + Math.sin(a) * 6, x + Math.cos(a) * 8, HEIGHT - h + Math.sin(a) * 2 + 2);
      }
      context.stroke();
    }
  }
}

// One ring round the camera, drawn at the far end of the depth range so that everything of the course stands before it.
export function createStageBackdrop(theme: Theme): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  const layers = BACKDROP_LAYERS[theme];
  const texture = canvasTexture(WIDTH, HEIGHT, (context) => paint(context, layers, theme === 'mountain' ? 210 : 130));
  if (!texture) return { group, dispose() {} };
  const geometry = new THREE.CylinderGeometry(100, 100, 100 * Math.tan(RISE), 64, 1, true).translate(0, (100 * Math.tan(RISE)) / 2, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: texture } },
    vertexShader: 'varying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  vec4 at = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );\n  gl_Position = at.xyww;\n}',
    fragmentShader: 'uniform sampler2D uMap;\nvarying vec2 vUv;\nvoid main() {\n  vec4 colour = texture2D( uMap, vec2( vUv.x * 2.0, vUv.y ) );\n  if ( colour.a < 0.02 ) discard;\n  gl_FragColor = colour;\n  #include <colorspace_fragment>\n}',
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });
  texture.wrapS = THREE.RepeatWrapping;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.name = 'stage-backdrop';
  group.add(mesh);
  return {
    group,
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
