import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DetailMesh, EVERY, FAR, FULL, MID, Gaze, PartList, Pieces, type Bounds, type DetailSteps } from './arrivalDetail';

const STEPS: DetailSteps = { full: 0.2, mid: 0.05, gone: 0.01 };

// Two pieces a metre across at x 0 and x 100: three triangles in full, two in the middle, one far; and one triangle of the first that every level has.
function made() {
  const pieces = new Pieces<string>();
  const list = new PartList();
  let at = 0;
  for (const x of [0, 100]) {
    const piece = pieces.add(x === 0 ? 'near' : 'far');
    pieces.grow(piece, x - 0.5, 0, -0.5);
    pieces.grow(piece, x + 0.5, 1, 0.5);
    for (const [levels, triangles] of [[FULL, 3], [MID, 2], [FAR, 1], ...(x === 0 ? [[EVERY, 1]] : [])] as const) {
      list.add(piece, levels!, at, triangles! * 3);
      at += triangles! * 3;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at * 3), 3));
  geometry.setIndex(Array.from({ length: at }, (_, i) => i));
  return { pieces, mesh: new DetailMesh(geometry, new THREE.MeshBasicMaterial(), list.parts, pieces) };
}
const drawn = (mesh: DetailMesh) => Array.from((mesh.geometry.index!.array as Uint32Array).subarray(0, mesh.geometry.drawRange.count));
const all = () => true;

describe('the arrival\'s pieces', () => {
  it('draws what is near in full and what is far in few triangles', () => {
    const { pieces, mesh } = made();
    pieces.choose({ x: 0, y: 0.5, z: 2 }, STEPS, all);
    mesh.refresh();
    expect(pieces.levels).toEqual([0, -1]);
    expect(drawn(mesh)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20]);
    pieces.choose({ x: 60, y: 0.5, z: 0 }, STEPS, all);
    mesh.refresh();
    expect(pieces.levels).toEqual([2, 2]);
    expect(drawn(mesh)).toEqual([15, 16, 17, 18, 19, 20, 36, 37, 38]);
  });

  it('leaves out what is not seen, and the mesh when nothing is', () => {
    const { pieces, mesh } = made();
    pieces.choose({ x: 50, y: 0, z: 0 }, STEPS, (group) => group === 'far');
    mesh.refresh();
    expect(pieces.levels).toEqual([-1, 2]);
    expect(drawn(mesh)).toEqual([36, 37, 38]);
    pieces.choose({ x: 50, y: 0, z: 0 }, STEPS, () => false);
    mesh.refresh();
    expect(mesh.visible).toBe(false);
  });

  it('is always drawn in full by a camera inside it', () => {
    const { pieces } = made();
    pieces.choose({ x: 0, y: 0.5, z: 0 }, STEPS, all);
    expect(pieces.levels[0]).toBe(0);
  });

  it('does not flicker between two levels as the camera sways about a step', () => {
    const { pieces } = made();
    // The radius is 0.866: the step to full lies 4.33 m from the piece's side.
    const from = (distance: number) => {
      pieces.choose({ x: 0, y: 0.5, z: 0.5 + distance }, STEPS, all);
      return pieces.levels[0];
    };
    expect([from(4.2), from(4.5), from(4.2), from(5), from(4.5), from(4.2)]).toEqual([0, 0, 0, 1, 1, 0]);
  });

  it('touches the index only when what is shown changes', () => {
    const { pieces, mesh } = made();
    pieces.choose({ x: 0, y: 0.5, z: 2 }, STEPS, all);
    mesh.refresh();
    const version = mesh.geometry.index!.version;
    pieces.choose({ x: 0.1, y: 0.5, z: 2 }, STEPS, all);
    mesh.refresh();
    expect(mesh.geometry.index!.version).toBe(version);
  });
});

describe('where the camera looks', () => {
  const box = (x: number, z: number): Bounds => ({ min: { x: x - 0.5, y: 0, z: z - 0.5 }, max: { x: x + 0.5, y: 1, z: z + 0.5 } });
  const eye = { x: 0, y: 1.6, z: 0 };
  const looking = (x: number, y: number, z: number) => {
    const camera = new THREE.PerspectiveCamera(60, 2.16);
    camera.position.set(eye.x, eye.y, eye.z);
    camera.lookAt(x, y, z);
    const gaze = new Gaze();
    gaze.camera = camera;
    gaze.follow();
    return { gaze, camera };
  };

  it('is everywhere until a frame was drawn', () => {
    const gaze = new Gaze();
    gaze.follow();
    expect(gaze.sees(eye, box(0, 20))).toBe(true);
  });

  it('keeps all of the picture and what is close by, and leaves out what is behind', () => {
    for (let turn = 0; turn < 12; turn++) {
      const [x, z] = [Math.sin(turn / 2), Math.cos(turn / 2)];
      const { gaze } = looking(x * 10, 1.6, z * 10);
      expect(gaze.sees(eye, box(x * 30, z * 30))).toBe(true);
      expect(gaze.sees(eye, box(-x * 30, -z * 30))).toBe(false);
      expect(gaze.sees(eye, box(-x * 3, -z * 3))).toBe(true);
      // The picture is 103 degrees wide.
      for (const side of [-0.9, 0.9]) expect(gaze.sees(eye, box(Math.sin(turn / 2 + side) * 30, Math.cos(turn / 2 + side) * 30))).toBe(true);
    }
  });

  it('never leaves a gap at the picture\'s edge as the camera turns bit by bit', () => {
    const { gaze, camera } = looking(0, 1.6, 10);
    for (let yaw = 0; yaw < 7; yaw += 0.03) {
      camera.lookAt(Math.sin(yaw) * 10, 1.6, Math.cos(yaw) * 10);
      gaze.follow();
      for (const side of [-0.9, 0, 0.9]) expect(gaze.sees(eye, box(Math.sin(yaw + side) * 40, Math.cos(yaw + side) * 40)), `${yaw} ${side}`).toBe(true);
    }
  });

  it('still leaves out what is behind on a wide phone held in first person, and keeps the corners of a tilted picture', () => {
    for (const aspect of [844 / 390, 2.4]) {
      for (const y of [1.6, -3, 6.4]) {
        const camera = new THREE.PerspectiveCamera(75, aspect);
        camera.position.set(0, 1.6, 0);
        camera.lookAt(0, y, 10);
        camera.updateMatrixWorld();
        const gaze = new Gaze();
        gaze.camera = camera;
        gaze.follow();
        expect(gaze.sees(eye, box(0, -30))).toBe(false);
        for (const u of [-1, 1]) {
          for (const v of [-1, 1]) {
            const ray = new THREE.Vector3(u, v, 0.5).unproject(camera).sub(camera.position).setY(0).normalize();
            expect(gaze.sees(eye, box(ray.x * 30, ray.z * 30)), `${aspect} ${y} ${u} ${v}`).toBe(true);
          }
        }
      }
    }
  });

  it('is everywhere when the camera looks steeply down', () => {
    expect(looking(0, -10, 5).gaze.sees(eye, box(0, -20))).toBe(true);
  });
});
