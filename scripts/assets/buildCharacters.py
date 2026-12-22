# Builds packages/client/public/models/characters/human.glb and human-clips.glb.
#
#   pip install bpy numpy pillow
#   python scripts/assets/buildCharacters.py --data <package/assets of npm ara3d-data@1.4.0> \
#     --ual1 <AnimationLibrary_Godot_Standard.glb> --ual2 <UAL2_Standard.glb> [--out <dir>]
#
# Sources (all CC0): MakeHuman base mesh, targets, skin weights, clothes, hair and shoes, as packaged in ara3d-data
# (only its data files are read, none of its code is run); Quaternius, Universal Animation Library 1 and 2
# (https://opengameart.org/content/universal-animation-library and .../universal-animation-library-2).
import argparse
import os

import numpy as np

from buildCharactersAnim import FPS, MOVING, PARENT, Skeleton, build_clips, matrix_quat, stride_speed
from buildCharactersGlb import Writer
from buildCharactersMh import Data
from buildCharactersParts import BONES, Character

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../packages/client/public/models/characters')
HEIGHT = 1.8

SHAPE = {
    'macrodetails/caucasian-male-young': 1.0,
    'macrodetails/universal-male-young-averagemuscle-averageweight': 1.0,
    'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions': 0.3,
    'mouth/mouth-angles-up': 0.6,
    'eyebrows/eyebrows-trans-up': 0.6,
}


def both(name, w):
    group, rest = name.split('/')
    return {f'{group}/l-{rest}': w, f'{group}/r-{rest}': w}


# Invented faces, one per friend, in the order of CharacterId: face0 sounile ... face5 huu.
FACES = [
    {'head/head-oval': 0.6, 'nose/nose-scale-horiz-incr': 0.5, 'mouth/mouth-scale-horiz-incr': 0.4, 'eyebrows/eyebrows-trans-down': 0.5},
    {'head/head-square': 0.7, 'chin/chin-width-incr': 0.6, 'nose/nose-hump-incr': 0.6, 'eyebrows/eyebrows-trans-down': 0.4, 'forehead/forehead-scale-vert-incr': 0.4},
    {'nose/nose-scale-vert-incr': 0.5, **both('eyes/eye-scale-incr', 0.4), 'mouth/mouth-lowerlip-volume-incr': 0.5, 'head/head-oval': 0.4, 'eyebrows/eyebrows-angle-down': 0.3},
    {'head/head-round': 0.6, **both('cheek/cheek-volume-incr', 0.4), 'eyebrows/eyebrows-angle-up': 0.5, 'nose/nose-point-up': 0.4},
    {'nose/nose-width1-decr': 0.4, 'chin/chin-height-incr': 0.6, 'eyebrows/eyebrows-trans-up': 0.4, **both('cheek/cheek-bones-incr', 0.5)},
    {'head/head-triangular': 0.4, 'chin/chin-prominent-incr': 0.4, 'nose/nose-nostrils-width-incr': 0.4, 'mouth/mouth-angles-up': 0.5},
]

# Defaults only; the client recolours. Hex, sRGB.
MATERIALS = {
    'skin': '#f6d1a5', 'face': '#ffffff', 'top': '#1b1b1f', 'under': '#e8e6df', 'trim': '#b3262e', 'trousers': '#9db8d8', 'shoes': '#2b2624',
    'hair': '#2a211c', 'glasses': '#101014', 'hat': '#2f5d8a', 'bandana': '#8f2b26', 'robe': '#d8c8a8', 'turban': '#2f5f8f', 'hood': '#8a6a45',
}
ROUGHNESS = {'skin': 0.65, 'face': 0.35, 'hair': 0.6, 'shoes': 0.55, 'glasses': 0.4}


def linear(hex_colour):
    c = [int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [round(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4, 5) for x in c]


def skeleton_nodes(writer, skeleton):
    ids = {}
    for b in BONES:
        ids[b] = writer.node(name=b, translation=[round(float(v), 5) for v in skeleton.offset(b)])
    for b in BONES:
        children = [ids[c] for c in BONES if PARENT.get(c) == b]
        if children:
            writer.doc['nodes'][ids[b]]['children'] = children
    return ids


def write_model(path, parts, skeleton):
    writer = Writer()
    ids = skeleton_nodes(writer, skeleton)
    inverse = []
    for b in BONES:
        m = np.eye(4)
        m[:3, 3] = -skeleton.rest[b]
        inverse.append(m.T.reshape(16))
    writer.doc['skins'] = [{'joints': [ids[b] for b in BONES], 'inverseBindMatrices': writer.accessor(np.array(inverse), 'MAT4', 5126), 'skeleton': ids['root']}]
    writer.doc['materials'] = []
    materials = {}

    def material(name):
        if name not in materials:
            materials[name] = len(writer.doc['materials'])
            writer.doc['materials'].append({'name': name, 'doubleSided': name not in ('skin', 'face'),
                                            'pbrMetallicRoughness': {'baseColorFactor': linear(MATERIALS[name]) + [1], 'metallicFactor': 0, 'roughnessFactor': ROUGHNESS.get(name, 0.85)}})
        return materials[name]

    writer.doc['meshes'] = []
    roots = [ids['root']]
    for part, prims in parts.items():
        primitives = []
        for prim in prims:
            top = np.argsort(prim.weights, axis=1)[:, ::-1][:, :4]
            w = np.take_along_axis(prim.weights, top, 1)
            w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int)
            w[:, 0] += 255 - w.sum(1)
            top = np.where(w > 0, top, 0)
            colour = np.round(np.clip(prim.color, 0, 1) * 65535)
            colour = np.concatenate([colour, np.full((len(colour), 1), 65535)], 1)
            item = {'material': material(prim.material), 'indices': writer.accessor(prim.tris.reshape(-1), 'SCALAR', 5123, target=34963), 'attributes': {
                'POSITION': writer.accessor(prim.verts, 'VEC3', 5126, target=34962, bounds=True),
                'NORMAL': writer.accessor(prim.normals, 'VEC3', 5126, target=34962),
                'COLOR_0': writer.accessor(colour, 'VEC4', 5123, normalized=True, target=34962),
                'JOINTS_0': writer.accessor(top, 'VEC4', 5121, target=34962),
                'WEIGHTS_0': writer.accessor(w, 'VEC4', 5121, normalized=True, target=34962),
            }}
            if prim.morphs is not None:
                item['targets'] = [{'POSITION': writer.accessor(m, 'VEC3', 5126, target=34962, bounds=True)} for m in prim.morphs]
            primitives.append(item)
        mesh = {'name': part, 'primitives': primitives}
        if prims[0].morphs is not None:
            mesh['weights'] = [0] * len(prims[0].morphs)
            mesh['extras'] = {'targetNames': prims[0].names}
        writer.doc['meshes'].append(mesh)
        roots.append(writer.node(name=part, mesh=len(writer.doc['meshes']) - 1, skin=0))
    writer.doc['scenes'][0]['nodes'] = roots
    writer.save(path)


def write_clips(path, clips, skeleton):
    writer = Writer()
    ids = skeleton_nodes(writer, skeleton)
    writer.doc['scenes'][0]['nodes'] = [ids['root']]
    writer.doc['animations'] = []
    times = {}

    def time_accessor(duration, count):
        key = (round(duration, 4), count)
        if key not in times:
            times[key] = writer.accessor(np.linspace(0, duration, count), 'SCALAR', 5126, bounds=True)
        return times[key]

    for name, (duration, frames) in clips.items():
        samplers, channels = [], []

        def track(bone, kind, values, component, normalized=False):
            moving = np.abs(values - values[0]).max() > (40 if normalized else 1e-4)
            data = values if moving else values[[0, 0]]
            samplers.append({'input': time_accessor(duration, len(data)), 'interpolation': 'LINEAR',
                             'output': writer.accessor(data, 'VEC4' if kind == 'rotation' else 'VEC3', component, normalized=normalized)})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': ids[bone], 'path': kind}})

        for bone in BONES[1:]:
            quats = []
            for world, _ in frames:
                q = matrix_quat(world[PARENT[bone]].T @ world[bone])
                if quats and q @ quats[-1] < 0:
                    q = -q
                quats.append(q)
            track(bone, 'rotation', np.round(np.array(quats) * 32767).astype(int), 5122, True)
        track('pelvis', 'translation', np.array([p for _, p in frames]), 5126)
        writer.doc['animations'].append({'name': name, 'samplers': samplers, 'channels': channels})
    writer.save(path)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--data', required=True)
    parser.add_argument('--ual1', required=True)
    parser.add_argument('--ual2', required=True)
    parser.add_argument('--out', default=OUT)
    args = parser.parse_args()

    character = Character(Data(args.data), SHAPE, FACES)
    parts = character.build()

    # MakeHuman units to metres: soles on the ground, the crown of the bare head at 1.8 m.
    ground = character.ground
    crown = max(p.verts[:, 1].max() for p in parts['body'][:1])
    scale = HEIGHT / (crown - ground)
    origin = np.array([0.0, ground, character.joints['pelvis'][2]])
    for prims in parts.values():
        for p in prims:
            p.verts = (p.verts - origin) * scale
            if p.morphs is not None:
                p.morphs = [m * scale for m in p.morphs]
    positions = {b: (np.zeros(3) if b == 'root' else (character.joints[b] - origin) * scale) for b in BONES}
    tips = {k: (v - origin) * scale for k, v in character.tips.items()}
    skeleton = Skeleton(positions)
    clips = build_clips(skeleton, tips, args.ual1, args.ual2)

    os.makedirs(args.out, exist_ok=True)
    write_model(os.path.join(args.out, 'human.glb'), parts, skeleton)
    write_clips(os.path.join(args.out, 'human-clips.glb'), clips, skeleton)

    for part, prims in parts.items():
        print(f'{part:16} {sum(len(p.tris) for p in prims):5} tris  {[p.material for p in prims]}')
    for name, (duration, frames) in clips.items():
        note = f'  stride {stride_speed(skeleton, frames, duration):.2f} m/s' if name in MOVING else ''
        reach = None
        if name in ('melee', 'shoot'):
            hands = np.array([skeleton.pose(w, p)['hand_r'][2] for w, p in frames])
            reach = int(hands.argmax()) if name == 'melee' else int(np.abs(np.diff(hands)).argmax())
            note = f'  hand_r strike at {reach * duration / (len(frames) - 1):.2f} s'
        print(f'{name:12} {duration:.3f} s{note}')
    for f in ('human.glb', 'human-clips.glb'):
        print(f, os.path.getsize(os.path.join(args.out, f)), 'bytes')


if __name__ == '__main__':
    main()
