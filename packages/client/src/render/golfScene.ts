import { type BuiltCourse, type GolfSnapshot, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { scoreboard } from '../ui/golf/golfView';
import { BALL_MODEL_DIAMETER, BALL_VISUAL_DIAMETER, BAY_SCREEN, ringsInField } from './golfLayout';
import { BALL_TRAIL_LENGTH } from './golfCamera';
import { createGolfRange, type GolfRangeOptions } from './golfRange';
import { fitted, hasModel, instantiate } from './models';
import { canvasTexture } from './signTexture';

export interface GolfScene {
  group: THREE.Group;
  // Each frame: the aim to show at the tee (null hides the arrow), the ball (null hides it and its trail), and the game for the bay screen.
  update(args: { aim: number | null; ball: Vec3 | null; golf: GolfSnapshot | null }): void;
  // Places the range's models, once they are in.
  furnish(): void;
  dispose(): void;
}

const ARROW = 0xffc400;
const MAT_TOP = 0.06;

// The scoreboard drawn on the bay screen.
function drawScreen(context: CanvasRenderingContext2D, width: number, height: number, golf: GolfSnapshot | null): void {
  context.fillStyle = '#0d2a1b';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#ffc400';
  context.font = '800 54px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('PrimeGolf', width / 2, 48);
  if (!golf) {
    context.fillStyle = '#eadfc6';
    context.font = '700 36px system-ui, sans-serif';
    context.fillText('SIX BALLS EACH', width / 2, 130);
    ringsInField().forEach(({ ring, colour }, index) => {
      const x = 90 + (index % 4) * 155;
      const y = 200 + Math.floor(index / 4) * 90;
      context.fillStyle = `#${colour.toString(16).padStart(6, '0')}`;
      context.beginPath();
      context.arc(x, y, 32, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#0d2a1b';
      context.font = '800 30px system-ui, sans-serif';
      context.fillText(String(ring.points), x, y + 2);
    });
    return;
  }
  const rows = scoreboard(golf.scores, golf.turn);
  const top = 100;
  const step = Math.min(46, (height - top - 10) / Math.max(1, rows.length));
  context.textBaseline = 'middle';
  rows.forEach((row, index) => {
    const y = top + step * (index + 0.5);
    context.fillStyle = row.onTurn ? '#ffc400' : '#ffffff';
    context.font = `700 ${Math.round(step * 0.62)}px system-ui, sans-serif`;
    context.textAlign = 'left';
    context.fillText(`${row.rank}. ${row.name}`, 40, y);
    context.textAlign = 'right';
    context.fillText(String(row.total), width - 40, y);
    context.font = `600 ${Math.round(step * 0.42)}px system-ui, sans-serif`;
    context.fillStyle = 'rgba(255,255,255,0.7)';
    context.fillText(`${row.left} left`, width - 150, y);
  });
}

// PrimeGolf's range (golfRange.ts), its bay screen, the ball with its trail and the aim arrow. Purely visual; the shared course owns every collision.
export function createGolfScene(course: BuiltCourse, options: GolfRangeOptions = {}): GolfScene {
  const root = new THREE.Group();
  const tee = course.golf?.tee ?? { x: 0, y: 0, z: 0 };
  const range = createGolfRange(course, options);
  root.add(range.group);

  // The scoreboard on the bay's back wall, facing the tee.
  let screenContext: CanvasRenderingContext2D | null = null;
  const screenTexture = canvasTexture(640, 360, (context, w, h) => {
    screenContext = context;
    drawScreen(context, w, h, null);
  });
  const screenMaterial = new THREE.MeshBasicMaterial({ color: screenTexture ? 0xffffff : 0x0d2a1b, map: screenTexture, toneMapped: false });
  const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(BAY_SCREEN.width, BAY_SCREEN.height), screenMaterial);
  // PlaneGeometry looks along +z; turned half round it looks toward the tee.
  screenPlane.rotation.y = Math.PI;
  screenPlane.position.set(BAY_SCREEN.x, BAY_SCREEN.lift + BAY_SCREEN.height / 2, BAY_SCREEN.wallZ - 0.1);
  root.add(screenPlane);
  // What the screen last showed, compared without building anything each frame.
  let shownTurn: string | null | undefined;
  let shownShots = -1;
  let shownTotal = -1;

  // The aim arrow: a flat shaft with a head, lying from the tee along the aim, turned by the aim yaw (positive turns left, like the shot).
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.25, 0);
  arrowShape.lineTo(-0.25, -9);
  arrowShape.lineTo(-0.8, -9);
  arrowShape.lineTo(0, -11);
  arrowShape.lineTo(0.8, -9);
  arrowShape.lineTo(0.25, -9);
  arrowShape.lineTo(0.25, 0);
  arrowShape.closePath();
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), new THREE.MeshBasicMaterial({ color: ARROW, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  // The shape lies in x-y with the head toward -y; laid flat this way round it points toward -z.
  arrow.rotation.x = Math.PI / 2;
  const arrowPivot = new THREE.Group();
  arrowPivot.name = 'aim';
  arrowPivot.add(arrow);
  arrowPivot.position.set(tee.x, MAT_TOP + 0.02, tee.z - 1.2);
  arrowPivot.visible = false;
  root.add(arrowPivot);

  // The ball, drawn larger than life, with a short trail of fading spheres.
  const ball = new THREE.Group();
  // After dark a lit model reads grey against the sky: a plain white ball instead.
  const model = hasModel('golf.ball') && !options.night ? instantiate('golf.ball') : null;
  if (model) {
    const scale = BALL_VISUAL_DIAMETER / BALL_MODEL_DIAMETER;
    const inner = fitted(model, {});
    inner.scale.multiplyScalar(scale);
    // fitted() leaves the origin at the bottom; lift it to the centre.
    inner.position.y = -BALL_VISUAL_DIAMETER / 2;
    ball.add(inner);
  } else ball.add(new THREE.Mesh(new THREE.SphereGeometry(BALL_VISUAL_DIAMETER / 2, 16, 12), options.night ? new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })));
  ball.visible = false;
  root.add(ball);
  const trailGeometry = new THREE.SphereGeometry(1, 8, 6);
  const trailMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
  // Where the ball has been, newest first, in a ring of reused points.
  const trail = new THREE.InstancedMesh(trailGeometry, trailMaterial, BALL_TRAIL_LENGTH - 1);
  trail.count = 0;
  trail.frustumCulled = false;
  root.add(trail);
  const points = Array.from({ length: BALL_TRAIL_LENGTH }, () => new THREE.Vector3());
  const dot = new THREE.Matrix4();
  let head = 0;
  let held = 0;

  return {
    group: root,
    update({ aim, ball: at, golf }) {
      arrowPivot.visible = aim !== null;
      if (aim !== null) arrowPivot.rotation.y = aim;
      ball.visible = at !== null;
      if (at) ball.position.set(at.x, at.y, at.z);
      if (at) {
        head = (head + 1) % BALL_TRAIL_LENGTH;
        points[head]!.set(at.x, at.y, at.z);
        held = Math.min(held + 1, BALL_TRAIL_LENGTH);
      } else held = 0;
      // The newest point is under the ball itself.
      const drawn = Math.max(0, held - 1);
      for (let i = 0; i < drawn; i++) {
        const point = points[(head - 1 - i + BALL_TRAIL_LENGTH) % BALL_TRAIL_LENGTH]!;
        const size = 0.05 + (0.2 * (held - 1 - i)) / BALL_TRAIL_LENGTH;
        trail.setMatrixAt(i, dot.makeScale(size, size, size).setPosition(point));
      }
      trail.count = drawn;
      trail.instanceMatrix.needsUpdate = true;
      let shots = 0;
      let total = 0;
      for (const id in golf?.scores) {
        const list = golf.scores[id as keyof typeof golf.scores]!;
        shots += list.length;
        for (let i = 0; i < list.length; i++) total += list[i]!;
      }
      const turn = golf ? golf.turn : undefined;
      if (screenTexture && screenContext && (turn !== shownTurn || shots !== shownShots || total !== shownTotal)) {
        shownTurn = turn;
        shownShots = shots;
        shownTotal = total;
        drawScreen(screenContext, 640, 360, golf);
        screenTexture.needsUpdate = true;
      }
    },
    furnish: range.furnish,
    dispose() {
      range.dispose();
      trail.dispose();
      trailGeometry.dispose();
      trailMaterial.dispose();
      screenPlane.geometry.dispose();
      screenMaterial.dispose();
      screenTexture?.dispose();
      arrow.geometry.dispose();
      arrow.material.dispose();
    },
  };
}
