// Dev only: draws a model in one call by packing its materials into one texture atlas, or cuts the first-person arms into a left and a right mesh. Usage:
//   node scripts/assets/mergeGlb.mjs <in.glb> <out.glb> [--tile 512] [--flat (drop the normal maps)]
//   node scripts/assets/mergeGlb.mjs --arms <posed.glb> <rigged.glb> <out.glb> [bare-forearms.glb]
import { statSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize, weld } from '@gltf-transform/functions';
import sharp from 'sharp';

const PAD = 4;
// A flat strip under the arms' texture that a bared forearm is drawn from; viewHands.ts points at its middle.
const STRIP = 16;
// The pistol grip's centre in the arms' and the gun's shared frame (muzzle +z).
const ARMS_GRIP = [0, 0.062, -0.15];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const apply = (m, [x, y, z], w) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r] * w);
const unit = (v) => {
  const length = Math.hypot(...v) || 1;
  return v.map((c) => c / length);
};

// Every primitive of the file in the file's own space.
function primitivesOf(doc) {
  const found = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const world = node.getWorldMatrix();
    for (const primitive of mesh.listPrimitives()) {
      const at = primitive.getAttribute('POSITION');
      const facing = primitive.getAttribute('NORMAL');
      const uv = primitive.getAttribute('TEXCOORD_0');
      const count = at.getCount();
      const position = Array.from({ length: count }, (_, i) => apply(world, at.getElement(i, []), 1));
      const normal = Array.from({ length: count }, (_, i) => unit(apply(world, facing.getElement(i, []), 0)));
      const uvs = Array.from({ length: count }, (_, i) => (uv ? uv.getElement(i, []) : [0.5, 0.5]));
      const index = primitive.getIndices() ? Array.from(primitive.getIndices().getArray()) : position.map((_, i) => i);
      found.push({ material: primitive.getMaterial(), position, normal, uv: uvs, index });
    }
  }
  return found;
}

function addPrimitive(doc, buffer, data, material) {
  const attribute = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const count = data.position.length;
  const primitive = doc
    .createPrimitive()
    .setAttribute('POSITION', attribute('VEC3', new Float32Array(data.position.flat())))
    .setAttribute('NORMAL', attribute('VEC3', new Float32Array(data.normal.flat())))
    .setAttribute('TEXCOORD_0', attribute('VEC2', new Float32Array(data.uv.flat())))
    .setIndices(attribute('SCALAR', count > 65535 ? new Uint32Array(data.index) : new Uint16Array(data.index)))
    .setMaterial(material);
  if (data.part) primitive.setAttribute('_PART', attribute('SCALAR', new Float32Array(data.part)));
  if (data.bare) primitive.setAttribute('_BARE', attribute('VEC3', new Float32Array(data.bare.flat())));
  return primitive;
}

function join(pieces) {
  const out = { position: [], normal: [], uv: [], index: [], part: pieces.some((p) => p.part) ? [] : null, bare: pieces.some((p) => p.bare) ? [] : null };
  for (const piece of pieces) {
    const base = out.position.length;
    out.position.push(...piece.position);
    out.normal.push(...piece.normal);
    out.uv.push(...piece.uv);
    out.index.push(...piece.index.map((i) => i + base));
    out.part?.push(...piece.part);
    out.bare?.push(...piece.bare);
  }
  return out;
}

const srgb = (linear) => linear ** (1 / 2.2);

// The texture repeated over the UV rectangle and resized into a tile with its edge pixels spread into the padding.
async function tileOf(texture, range, factor, tile, flat) {
  const inner = tile - 2 * PAD;
  let image;
  if (!texture) image = sharp({ create: { width: inner, height: inner, channels: 3, background: flat } });
  else {
    const source = Buffer.from(texture.getImage());
    const { width, height } = await sharp(source).metadata();
    const [u0, v0, u1, v1] = range;
    const [fromU, fromV] = [Math.floor(u0), Math.floor(v0)];
    const across = Math.ceil(u1) - fromU;
    const down = Math.ceil(v1) - fromV;
    const one = await sharp(source).removeAlpha().png().toBuffer();
    const repeated = await sharp({ create: { width: width * across, height: height * down, channels: 3, background: '#000000' } })
      .composite(Array.from({ length: across * down }, (_, i) => ({ input: one, left: (i % across) * width, top: Math.floor(i / across) * height })))
      .png()
      .toBuffer();
    const crop = {
      left: Math.round((u0 - fromU) * width),
      top: Math.round((v0 - fromV) * height),
      width: Math.max(1, Math.round((u1 - u0) * width)),
      height: Math.max(1, Math.round((v1 - v0) * height)),
    };
    image = sharp(repeated).extract(crop).resize(inner, inner, { fit: 'fill' });
    if (factor) image = sharp(await image.png().toBuffer()).linear(factor.slice(0, 3).map(srgb), [0, 0, 0]);
  }
  return image.extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer();
}

export async function mergeGlb(input, output, { tile = 512, flat: noNormals = false } = {}) {
  const source = await io.read(input);
  const primitives = primitivesOf(source);
  const materials = [...new Set(primitives.map((p) => p.material))];
  const columns = Math.ceil(Math.sqrt(materials.length));
  const rows = Math.ceil(materials.length / columns);
  const [width, height] = [columns * tile, rows * tile];
  const colour = [];
  const bumps = [];
  const hasNormals = !noNormals && materials.some((m) => m.getNormalTexture());
  let [metal, rough, weight] = [0, 0, 0];
  const pieces = [];
  for (const [i, material] of materials.entries()) {
    const mine = primitives.filter((p) => p.material === material);
    const texture = material.getBaseColorTexture();
    const all = mine.flatMap((p) => p.uv);
    const range = [0, 1].map((k) => Math.min(...all.map((uv) => uv[k]))).concat([0, 1].map((k) => Math.max(...all.map((uv) => uv[k]))));
    const flat = range[2] - range[0] < 1e-4 || range[3] - range[1] < 1e-4;
    if (flat) [range[0], range[1], range[2], range[3]] = [0, 0, 1, 1];
    const factor = material.getBaseColorFactor();
    const [left, top] = [(i % columns) * tile, Math.floor(i / columns) * tile];
    const solid = { r: Math.round(srgb(factor[0]) * 255), g: Math.round(srgb(factor[1]) * 255), b: Math.round(srgb(factor[2]) * 255) };
    colour.push({ input: await tileOf(texture, range, factor, tile, solid), left, top });
    if (hasNormals) bumps.push({ input: await tileOf(material.getNormalTexture(), range, null, tile, { r: 128, g: 128, b: 255 }), left, top });
    for (const p of mine) {
      const inner = tile - 2 * PAD;
      const uv = p.uv.map(([u, v]) => {
        const s = flat ? 0.5 : (u - range[0]) / (range[2] - range[0]);
        const t = flat ? 0.5 : (v - range[1]) / (range[3] - range[1]);
        return [(left + PAD + s * inner) / width, (top + PAD + t * inner) / height];
      });
      pieces.push({ ...p, uv });
      metal += material.getMetallicFactor() * p.position.length;
      rough += material.getRoughnessFactor() * p.position.length;
      weight += p.position.length;
    }
  }
  const atlas = async (tiles) =>
    new Uint8Array(await sharp({ create: { width, height, channels: 3, background: '#808080' } }).composite(tiles).jpeg({ quality: 85, mozjpeg: true }).toBuffer());

  const doc = new Document();
  const buffer = doc.createBuffer();
  const name = output.split('/').pop().replace(/\.glb$/, '');
  const material = doc
    .createMaterial(name)
    .setDoubleSided(materials.some((m) => m.getDoubleSided()))
    .setMetallicFactor(metal / weight)
    .setRoughnessFactor(rough / weight)
    .setBaseColorTexture(doc.createTexture(`${name}-colour`).setMimeType('image/jpeg').setImage(await atlas(colour)));
  if (hasNormals) material.setNormalTexture(doc.createTexture(`${name}-normal`).setMimeType('image/jpeg').setImage(await atlas(bumps)));
  const mesh = doc.createMesh(name).addPrimitive(addPrimitive(doc, buffer, join(pieces), material));
  doc.createScene(name).addChild(doc.createNode(name).setMesh(mesh));
  await doc.transform(weld(), quantize());
  await io.write(output, doc);
  return statSync(output).size;
}

// Part per vertex: 0 skin, 1 glove, 2 upper sleeve, 3 forearm sleeve (skin on a friend in a tee).
export async function cutArms(posedPath, riggedPath, output, barePath) {
  const posed = primitivesOf(await io.read(posedPath));
  // The bare-forearm variant is the same mesh with the forearms slimmed: its positions are kept beside the sleeved ones, matched by texture point and side.
  const names = (await io.read(posedPath)).getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives().map((primitive) => primitive.getMaterial().getName()));
  const at = (name, uv, position) => `${name === 'skin-arm' ? 'sleeve' : name}|${uv.map((value) => value.toFixed(4))}|${Math.sign(position[0])}`;
  const bare = new Map();
  if (barePath) {
    for (const mesh of (await io.read(barePath)).getRoot().listMeshes()) {
      for (const primitive of mesh.listPrimitives()) {
        const position = primitive.getAttribute('POSITION');
        const uv = primitive.getAttribute('TEXCOORD_0');
        for (let i = 0; i < position.getCount(); i++) {
          const point = position.getElement(i, []);
          const key = at(primitive.getMaterial().getName(), uv.getElement(i, []), point);
          bare.set(key, [...(bare.get(key) ?? []), point]);
        }
      }
    }
  }
  const bared = (name, uv, position) => {
    const found = bare.get(at(name, uv, position)) ?? [];
    const distance = (p) => Math.hypot(p[0] - position[0], p[1] - position[1], p[2] - position[2]);
    return found.reduce((best, p) => (best === null || distance(p) < distance(best) ? p : best), null) ?? position;
  };
  const rigged = await io.read(riggedPath);
  const joints = rigged.getRoot().listSkins()[0].listJoints().map((joint) => joint.getName());
  const skinned = rigged.getRoot().listMeshes()[0].listPrimitives();
  const sides = { left: [], right: [] };
  for (const [part, primitive] of posed.entries()) {
    const from = skinned[part];
    const index = from.getIndices().getArray();
    if (index.length !== primitive.index.length) throw new Error('the posed and the rigged arms do not match');
    const jointsAt = from.getAttribute('JOINTS_0');
    const weightsAt = from.getAttribute('WEIGHTS_0');
    const boneOf = (vertex) => {
      const j = jointsAt.getElement(vertex, []);
      const w = weightsAt.getElement(vertex, []);
      return joints[j[w.indexOf(Math.max(...w))]];
    };
    const bone = new Array(primitive.position.length);
    primitive.index.forEach((vertex, i) => (bone[vertex] ??= boneOf(index[i])));
    const forearm = (name) => !/_(arm)_/.test(name) && !name.startsWith('chest');
    for (const [side, letter] of [['left', 'L_'], ['right', 'R_']]) {
      const map = new Map();
      const piece = { position: [], normal: [], uv: [], index: [], part: [], bare: [] };
      for (let t = 0; t < primitive.index.length; t += 3) {
        const corners = primitive.index.slice(t, t + 3);
        if (!(bone[corners[0]] ?? '').startsWith(letter)) continue;
        for (const vertex of corners) {
          if (!map.has(vertex)) {
            map.set(vertex, piece.position.length);
            piece.position.push(primitive.position[vertex]);
            piece.normal.push(primitive.normal[vertex]);
            piece.uv.push(primitive.uv[vertex]);
            piece.bare.push(bared(names[part], primitive.uv[vertex], primitive.position[vertex]));
            piece.part.push(part === 2 && forearm(bone[vertex]) ? 3 : part);
          }
          piece.index.push(map.get(vertex));
        }
      }
      if (piece.position.length) sides[side].push(piece);
    }
  }
  const doc = new Document();
  const buffer = doc.createBuffer();
  const original = (await io.read(posedPath)).getRoot().listMaterials()[0];
  const texture = async (from, name, flat) => {
    const resized = await sharp(Buffer.from(from.getImage())).resize(512, 512, { fit: 'fill' }).removeAlpha().png().toBuffer();
    const tall = await sharp(resized).extend({ bottom: STRIP, background: flat }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    return doc.createTexture(name).setMimeType('image/jpeg').setImage(new Uint8Array(tall));
  };
  for (const pieces of Object.values(sides)) for (const piece of pieces) piece.uv = piece.uv.map(([u, v]) => [u, (v * 512) / (512 + STRIP)]);
  const material = doc.createMaterial('arms').setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(0.8).setBaseColorTexture(await texture(original.getBaseColorTexture(), 'arms-colour', { r: 204, g: 204, b: 204 }));
  if (original.getNormalTexture()) material.setNormalTexture(await texture(original.getNormalTexture(), 'arms-normal', { r: 128, g: 128, b: 255 }));
  const scene = doc.createScene('arms');
  for (const [side, pieces] of Object.entries(sides)) {
    const name = `arm-${side}`;
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(addPrimitive(doc, buffer, join(pieces), material))));
  }
  scene.addChild(doc.createNode('grip').setTranslation(ARMS_GRIP));
  await io.write(output, doc);
  return statSync(output).size;
}

const args = process.argv.slice(2);
if (args[0] === '--arms') console.log(await cutArms(args[1], args[2], args[3], args[4]), 'bytes');
else if (args.length >= 2) console.log(await mergeGlb(args[0], args[1], { tile: args.includes('--tile') ? Number(args[args.indexOf('--tile') + 1]) : 512, flat: args.includes('--flat') }), 'bytes');
