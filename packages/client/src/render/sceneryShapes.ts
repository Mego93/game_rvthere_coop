import * as THREE from 'three';

export type V3 = [number, number, number];

// Flat-shaded, vertex-coloured triangles collected into one geometry, so that a whole set of props is one draw call.
export class Shapes {
  private positions: number[] = [];
  private colours: number[] = [];
  private tint = new THREE.Color();
  // The frame the next shapes are placed in: origin and heading (rotation about Y).
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private cos = 1;
  private sin = 0;

  at(x: number, y: number, z: number, yaw = 0): this {
    [this.ox, this.oy, this.oz, this.cos, this.sin] = [x, y, z, Math.cos(yaw), Math.sin(yaw)];
    return this;
  }

  private world([x, y, z]: V3): V3 {
    return [this.ox + x * this.cos + z * this.sin, this.oy + y, this.oz - x * this.sin + z * this.cos];
  }

  triangle(a: V3, b: V3, c: V3, colour: number): void {
    this.tint.setHex(colour);
    for (const p of [a, b, c]) {
      this.positions.push(...this.world(p));
      this.colours.push(this.tint.r, this.tint.g, this.tint.b);
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, colour: number): void {
    this.triangle(a, b, c, colour);
    this.triangle(a, c, d, colour);
  }

  // A box by its centre and size.
  box([x, y, z]: V3, [w, h, d]: V3, colour: number): void {
    const [a, b, c] = [w / 2, h / 2, d / 2];
    const p = (i: number, j: number, k: number): V3 => [x + i * a, y + j * b, z + k * c];
    this.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), colour);
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), colour);
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), colour);
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), colour);
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), colour);
  }

  // An eight-sided wheel whose axle lies along X.
  wheel([x, y, z]: V3, radius: number, width: number): void {
    const rim = (side: number, i: number): V3 => [x + (side * width) / 2, y + radius * Math.sin((i * Math.PI) / 4), z + radius * Math.cos((i * Math.PI) / 4)];
    for (let i = 0; i < 8; i++) {
      this.quad(rim(-1, i), rim(1, i), rim(1, i + 1), rim(-1, i + 1), 0x1c1a19);
      this.triangle([x + width / 2, y, z], rim(1, i + 1), rim(1, i), 0x2a2827);
      this.triangle([x - width / 2, y, z], rim(-1, i), rim(-1, i + 1), 0x2a2827);
    }
  }

  // A thin square rod from a to b (cables, posts).
  rod(a: V3, b: V3, thick: number, colour: number): void {
    const along = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3(0, 1, 0).cross(along);
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
    u.normalize().multiplyScalar(thick / 2);
    const v = along.clone().cross(u).normalize().multiplyScalar(thick / 2);
    const corner = (p: V3, i: number): V3 => {
      const [su, sv] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i % 4]!;
      return [p[0] + u.x * su! + v.x * sv!, p[1] + u.y * su! + v.y * sv!, p[2] + u.z * su! + v.z * sv!];
    };
    for (let i = 0; i < 4; i++) this.quad(corner(a, i), corner(a, i + 1), corner(b, i + 1), corner(b, i), colour);
  }

  get triangles(): number {
    return this.positions.length / 9;
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}
