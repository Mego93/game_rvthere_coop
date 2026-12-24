import type { CourseDef } from '@lodgy/shared';
import * as THREE from 'three';
import type { Look } from './conditions';
import { canvasTexture } from './signTexture';

type Theme = NonNullable<CourseDef['theme']>;
type Layer = 'atlas' | 'grove' | 'town' | 'clouded';

export const BACKDROP_LAYERS: Record<Theme, readonly Layer[]> = {
  desert: ['atlas', 'grove'],
  valley: ['atlas', 'grove'],
  mountain: ['clouded'],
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
  if (layers.includes('clouded')) {
    // Wooded hills whose summits are lost in low cloud.
    for (const [base, swing, colour, phase] of [[0.56, 0.16, 'rgba(142,146,152,0.9)', 2], [0.36, 0.14, 'rgba(104,108,100,0.95)', 5]] as const) {
      const ridge = (x: number) => {
        const a = (x / WIDTH) * Math.PI * 2;
        return HEIGHT - tall * (base + swing * Math.sin(a * 4 + phase) + swing * 0.5 * Math.sin(a * 9 + phase * 3) + 0.02 * Math.sin(a * 41));
      };
      context.fillStyle = colour;
      context.beginPath();
      context.moveTo(0, HEIGHT);
      for (let x = 0; x <= WIDTH; x += 4) context.lineTo(x, ridge(x));
      context.lineTo(WIDTH, HEIGHT);
      context.fill();
      context.fillStyle = 'rgba(70,84,68,0.45)';
      for (let k = 0; k < 2600; k++) {
        const x = random() * WIDTH;
        const y = ridge(x) + random() ** 1.5 * (HEIGHT - ridge(x));
        context.fillRect(x, y, 2 + random() * 2, 2 + random() * 3);
      }
    }
    // Soft puffs, many and faint, lying over the tops; drawn on both ends so the strip meets itself.
    for (let k = 0; k < 420; k++) {
      const x = random() * WIDTH;
      const y = HEIGHT - tall * (0.5 + random() * 0.34);
      const r = 26 + random() * 46;
      for (const at of [x - WIDTH, x, x + WIDTH]) {
        const puff = context.createRadialGradient(at, y, 0, at, y, r);
        puff.addColorStop(0, `rgba(208,213,219,${0.2 + random() * 0.14})`);
        puff.addColorStop(1, 'rgba(208,213,219,0)');
        context.fillStyle = puff;
        context.fillRect(at - r, y - r, r * 2, r * 2);
      }
    }
    // The foot of the hills melts away: seen from high up, a straight lower edge would show.
    context.save();
    context.globalCompositeOperation = 'destination-out';
    const foot = context.createLinearGradient(0, HEIGHT - tall * 0.3, 0, HEIGHT);
    foot.addColorStop(0, 'rgba(0,0,0,0)');
    foot.addColorStop(1, 'rgba(0,0,0,1)');
    context.fillStyle = foot;
    context.fillRect(0, HEIGHT - tall * 0.3, WIDTH, tall * 0.3);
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

export interface Shade {
  // Multiplies the painted colours, then they go towards the fog by `haze` and fade by `opacity`.
  tint: THREE.Color;
  fog: THREE.Color;
  haze: number;
  opacity: number;
}

export const newShade = (): Shade => ({ tint: new THREE.Color(), fog: new THREE.Color(), haze: 0, opacity: 1 });

const WHITE = new THREE.Color(1, 1, 1);
const NIGHT = new THREE.Color().setRGB(0.05, 0.065, 0.12);
// The hemisphere light of a clear night and of a clear midday: how dark or bright the day is.
const AMBIENT_NIGHT = 0.25;
const AMBIENT_DAY = 1.2;
// m, the fog's far end in a sandstorm and from where the horizon starts to sink into it.
const SAND_FAR = 45;
const CLEAR_FAR = 500;
const RAIN_HAZE = 0.75;

export function backdropShade(look: Look, out: Shade): Shade {
  const light = Math.min(1, Math.max(0, (look.ambient - AMBIENT_NIGHT) / (AMBIENT_DAY - AMBIENT_NIGHT)));
  // The hour's colour is the fog's, at full strength; it washes out towards midday.
  out.fog.setHex(look.fog.colour);
  const brightest = Math.max(out.fog.r, out.fog.g, out.fog.b, 1e-3);
  out.tint.copy(out.fog).multiplyScalar(1 / brightest).lerp(WHITE, light).lerp(NIGHT, 1 - Math.sqrt(light));
  const sand = Math.min(1, Math.max(0, (CLEAR_FAR - look.fog.far) / (CLEAR_FAR - SAND_FAR)));
  out.haze = Math.max(sand, look.rain ? RAIN_HAZE : 0);
  out.opacity = 1 - 0.85 * sand;
  return out;
}

// One ring round the camera, drawn at the far end of the depth range so that everything of the course stands before it.
export function createStageBackdrop(theme: Theme) {
  const group = new THREE.Group();
  const layers = BACKDROP_LAYERS[theme];
  const texture = canvasTexture(WIDTH, HEIGHT, (context) => paint(context, layers, theme === 'mountain' ? 210 : 130));
  const uniforms = { uTint: { value: new THREE.Color(1, 1, 1) }, uFog: { value: new THREE.Color() }, uHaze: { value: 0 }, uOpacity: { value: 1 } };
  const geometry = new THREE.CylinderGeometry(100, 100, 100 * Math.tan(RISE), 64, 1, true).translate(0, (100 * Math.tan(RISE)) / 2, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: texture }, ...uniforms },
    vertexShader: 'varying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  vec4 at = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );\n  gl_Position = at.xyww;\n}',
    fragmentShader: 'uniform sampler2D uMap;\nuniform vec3 uTint;\nuniform vec3 uFog;\nuniform float uHaze;\nuniform float uOpacity;\nvarying vec2 vUv;\nvoid main() {\n  vec4 colour = texture2D( uMap, vec2( vUv.x * 2.0, vUv.y ) );\n  if ( colour.a < 0.02 ) discard;\n  vec3 haze = uFog;\n  #ifdef TONE_MAPPING\n  haze = toneMapping( haze );\n  #endif\n  gl_FragColor = vec4( mix( colour.rgb * uTint, haze, uHaze ), colour.a * uOpacity );\n  #include <colorspace_fragment>\n}',
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });
  if (texture) texture.wrapS = THREE.RepeatWrapping;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.name = 'stage-backdrop';
  // Without a canvas there is nothing to paint the ring with.
  if (texture) group.add(mesh);
  const target = newShade();
  let first = true;
  return {
    group,
    uniforms,
    // Each frame: eased, so that the weather's switch is not a jump.
    update(look: Look, dt: number) {
      backdropShade(look, target);
      const k = first ? 1 : Math.min(1, dt * 1.5);
      first = false;
      uniforms.uTint.value.lerp(target.tint, k);
      uniforms.uFog.value.lerp(target.fog, k);
      uniforms.uHaze.value += (target.haze - uniforms.uHaze.value) * k;
      uniforms.uOpacity.value += (target.opacity - uniforms.uOpacity.value) * k;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture?.dispose();
    },
  };
}
