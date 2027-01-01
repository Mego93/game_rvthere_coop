import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LANE_VIEW, createLaneCamera, viewHeight } from './laneCamera';

const at = (x: number, floor: number, facing = 1) => ({ x, floor, facing });
const spot = (camera: THREE.Camera, x: number, y: number, z = 0) => {
  camera.updateMatrixWorld(true);
  return new THREE.Vector3(x, y, z).project(camera);
};
// Metres of the lane from one edge of the picture to the other.
const width = (camera: THREE.Camera, x: number, y: number) => 2 / Math.abs(spot(camera, x + 0.5, y).x - spot(camera, x - 0.5, y).x);

describe('the side camera', () => {
  it('shows 16 m of the lane on a computer and as much height on a wide phone', () => {
    const lane = createLaneCamera();
    lane.snap(at(80, 0), 16 / 9);
    expect(width(lane.camera, lane.x, 0)).toBeGreaterThan(15.5);
    expect(width(lane.camera, lane.x, 0)).toBeLessThan(17);
    expect(viewHeight(16 / 9)).toBeCloseTo(9);
    expect(viewHeight(19.5 / 9)).toBeCloseTo(9);
    lane.snap(at(80, 0), 19.5 / 9);
    expect(width(lane.camera, lane.x, 0)).toBeGreaterThan(19);
  });

  it('keeps the 16 m on a window that is nearly square', () => {
    const lane = createLaneCamera();
    lane.snap(at(80, 0), 1.2);
    expect(width(lane.camera, lane.x, 0)).toBeGreaterThan(15.5);
  });

  it('stands to the side of the lane and never turns', () => {
    const lane = createLaneCamera();
    lane.snap(at(80, 0), 16 / 9);
    const before = lane.camera.quaternion.clone();
    lane.update(at(90, 0), 1, 16 / 9);
    expect(lane.camera.quaternion.angleTo(before)).toBeCloseTo(0);
    expect(lane.camera.position.z).toBeGreaterThan(10);
    expect(lane.camera.position.x).toBeCloseTo(lane.x);
  });

  it('follows the friend with a small lead the way he goes, and settles', () => {
    const lane = createLaneCamera();
    lane.snap(at(80, 0), 16 / 9);
    for (let i = 0; i < 240; i++) lane.update(at(100, 0, 1), 1 / 60, 16 / 9);
    expect(lane.x).toBeGreaterThan(100);
    expect(lane.x).toBeLessThanOrEqual(100 + LANE_VIEW.lead + 0.01);
    for (let i = 0; i < 240; i++) lane.update(at(100, 0, -1), 1 / 60, 16 / 9);
    expect(lane.x).toBeLessThan(100);
  });

  it('moves the same way at any frame rate', () => {
    const [a, b] = [createLaneCamera(), createLaneCamera()];
    for (const lane of [a, b]) lane.snap(at(80, 2), 16 / 9);
    for (let i = 0; i < 60; i++) a.update(at(84, 0), 1 / 60, 16 / 9);
    for (let i = 0; i < 30; i++) b.update(at(84, 0), 1 / 30, 16 / 9);
    expect(a.x).toBeCloseTo(b.x, 3);
    expect(a.camera.position.y).toBeCloseTo(b.camera.position.y, 3);
  });

  it('never shows past the ends of the lane, by the lane itself', () => {
    const lane = createLaneCamera();
    lane.snap(at(1, 2, -1), 16 / 9);
    expect(spot(lane.camera, -0.5, 2).x).toBeLessThanOrEqual(-0.98);
    lane.snap(at(299, 2.4), 16 / 9);
    expect(spot(lane.camera, 300.5, 2.4).x).toBeGreaterThanOrEqual(0.98);
  });

  it('has a friend on the floor, one on the highest way and his jump in the picture', () => {
    const lane = createLaneCamera();
    for (const aspect of [16 / 9, 19.5 / 9]) {
      lane.snap(at(80, 0), aspect);
      expect(spot(lane.camera, 80, 0).y).toBeGreaterThan(-0.75);
      expect(spot(lane.camera, 80, 0).y).toBeLessThan(-0.3);
      expect(spot(lane.camera, 80, 3 + 1.27 + 1.54, -1.1).y).toBeLessThan(0.97);
    }
  });

  it('shakes only when asked, a little, and comes to rest', () => {
    const still = createLaneCamera({ reducedMotion: true });
    const lane = createLaneCamera();
    for (const c of [still, lane]) c.snap(at(80, 0), 16 / 9);
    const rest = lane.camera.position.clone();
    for (const c of [still, lane]) {
      c.shake(1);
      c.update(at(80, 0), 1 / 60, 16 / 9);
    }
    expect(still.camera.position.y).toBeCloseTo(rest.y);
    expect(Math.abs(lane.camera.position.y - rest.y)).toBeGreaterThan(0.001);
    expect(Math.abs(lane.camera.position.y - rest.y)).toBeLessThan(0.3);
    for (let i = 0; i < 120; i++) lane.update(at(80, 0), 1 / 60, 16 / 9);
    expect(lane.camera.position.y).toBeCloseTo(rest.y, 2);
  });
});

it('draws the floor higher when the middle of the picture is lower', () => {
  const at = (middle?: number) => {
    const lane = createLaneCamera(middle === undefined ? {} : { middle });
    lane.snap({ x: 20, floor: 0, facing: 1 }, 16 / 9);
    return new THREE.Vector3(20, 0, 0).project(lane.camera).y;
  };
  expect(at(1.8)).toBeGreaterThan(at() + 0.15);
});
