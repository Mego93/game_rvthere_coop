import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { canopyHidden, returnBayScene } from './saturdayBay';

describe('the canopy’s roof', () => {
  it('is not drawn for a camera above it or inside it', () => {
    expect(canopyHidden(8.9, 6, 0)).toBe(true);
    expect(canopyHidden(8.9, 3.5, -4)).toBe(true);
    // Just past its edge, looking across it.
    expect(canopyHidden(13, 4.5, 0)).toBe(true);
  });

  it('is drawn from the lane, from far off and from beneath', () => {
    expect(canopyHidden(0, 5, 0)).toBe(false);
    expect(canopyHidden(-8, 6, 0)).toBe(false);
    expect(canopyHidden(8.9, 6, 30)).toBe(false);
    expect(canopyHidden(8.9, 1.7, 0)).toBe(false);
  });

  it('draws nothing of itself then, and all of it again afterwards', () => {
    const bay = returnBayScene(true);
    bay.group.position.set(100, 0, 50);
    bay.group.updateMatrixWorld(true);
    const roof = bay.group.getObjectByName('canopy-roof') as THREE.Mesh;
    const camera = new THREE.PerspectiveCamera();
    const none = null as never;
    const before = () => roof.onBeforeRender(none, none, camera, roof.geometry, none, none);
    camera.position.set(108.9, 6, 50);
    camera.updateMatrixWorld(true);
    before();
    expect(roof.geometry.drawRange.count).toBe(0);
    roof.onAfterRender(none, none, camera, roof.geometry, none, none);
    expect(roof.geometry.drawRange.count).toBe(Infinity);
    camera.position.set(100, 6, 80);
    camera.updateMatrixWorld(true);
    before();
    expect(roof.geometry.drawRange.count).toBe(Infinity);
    bay.dispose();
  });
});
