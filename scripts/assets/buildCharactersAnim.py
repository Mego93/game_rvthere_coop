# Retargets the Universal Animation Library clips (Quaternius, CC0) onto the human skeleton and keys golfSwing.
import math

import numpy as np

from buildCharactersGlb import read_glb
from buildCharactersParts import B, BONES

FPS = 30
CLIPS = {
    'idle': (1, 'Idle_Loop'), 'walk': (1, 'Walk_Loop'), 'jog': (1, 'Jog_Fwd_Loop'), 'sprint': (1, 'Sprint_Loop'),
    'jumpStart': (1, 'Jump_Start'), 'jumpLoop': (1, 'Jump_Loop'), 'jumpLand': (1, 'Jump_Land'),
    'crouchIdle': (1, 'Crouch_Idle_Loop'), 'crouchWalk': (1, 'Crouch_Fwd_Loop'), 'slide': (2, 'Slide_Loop'),
    'sit': (1, 'Sitting_Idle_Loop'), 'drive': (1, 'Driving_Loop'), 'carry': (2, 'Walk_Carry_Loop'),
    'aim': (1, 'Pistol_Aim_Neutral'), 'shoot': (1, 'Pistol_Shoot'), 'melee': (1, 'Punch_Cross'),
    'knockback': (2, 'Hit_Knockback'), 'getUp': (2, 'LayToIdle'), 'death': (1, 'Death01'),
    'kneelFix': (1, 'Fixing_Kneeling'), 'consume': (2, 'Consume'), 'dance': (1, 'Dance_Loop'),
}
# Clips in which only the feet touch the ground: the hips are corrected so the feet stay on it.
FEET = {'idle', 'walk', 'jog', 'sprint', 'crouchIdle', 'crouchWalk', 'carry', 'aim', 'shoot', 'melee', 'dance'}
MOVING = ('walk', 'jog', 'sprint', 'crouchWalk', 'carry')

DEF = {'root': 'root', 'DEF-hips': 'pelvis', 'DEF-spine.001': 'spine_01', 'DEF-spine.002': 'spine_02', 'DEF-spine.003': 'spine_03', 'DEF-neck': 'neck_01', 'DEF-head': 'Head'}
for s in 'lr':
    S = s.upper()
    DEF.update({f'DEF-shoulder.{S}': f'clavicle_{s}', f'DEF-upper_arm.{S}': f'upperarm_{s}', f'DEF-forearm.{S}': f'lowerarm_{s}', f'DEF-hand.{S}': f'hand_{s}',
                f'DEF-thigh.{S}': f'thigh_{s}', f'DEF-shin.{S}': f'calf_{s}', f'DEF-foot.{S}': f'foot_{s}', f'DEF-toe.{S}': f'ball_{s}', f'DEF-thumb.01.{S}': f'thumb_01_{s}',
                f'DEF-thumb.02.{S}': f'thumb_02_{s}', f'DEF-thumb.03.{S}': f'thumb_03_{s}'})
    for f in ('index', 'middle', 'pinky', 'ring'):
        for k in (1, 2, 3):
            DEF[f'DEF-f_{f}.0{k}.{S}'] = f'{f}_0{k}_{s}'

PARENT = {'pelvis': 'root', 'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'Head': 'neck_01'}
for s in 'lr':
    PARENT.update({f'clavicle_{s}': 'spine_03', f'upperarm_{s}': f'clavicle_{s}', f'lowerarm_{s}': f'upperarm_{s}', f'hand_{s}': f'lowerarm_{s}',
                   f'thigh_{s}': 'pelvis', f'calf_{s}': f'thigh_{s}', f'foot_{s}': f'calf_{s}', f'ball_{s}': f'foot_{s}'})
    for f in ('index', 'middle', 'pinky', 'ring', 'thumb'):
        PARENT.update({f'{f}_01_{s}': f'hand_{s}', f'{f}_02_{s}': f'{f}_01_{s}', f'{f}_03_{s}': f'{f}_02_{s}'})


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-9)


def quat_matrix(q):
    x, y, z, w = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def matrix_quat(m):
    t = np.trace(m)
    if t > 0:
        s = math.sqrt(t + 1) * 2
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = math.sqrt(max(1 + m[i, i] - m[j, j] - m[k, k], 1e-12)) * 2
        q = [0, 0, 0, (m[k, j] - m[j, k]) / s]
        q[i], q[j], q[k] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
    return np.array(q) / np.linalg.norm(q)


def axis_angle(axis, angle):
    a = unit(axis)
    return quat_matrix(np.array([*(a * math.sin(angle / 2)), math.cos(angle / 2)]))


def between(a, b):
    a, b = unit(a), unit(b)
    cross = np.cross(a, b)
    if np.linalg.norm(cross) < 1e-8:
        return np.eye(3)
    return axis_angle(cross, math.acos(float(np.clip(a @ b, -1, 1))))


def frame(direction, side):
    x = unit(direction)
    y = unit(side - x * (x @ side))
    return np.column_stack([x, y, np.cross(x, y)])


class Source:
    def __init__(self, path):
        self.doc, self.accessor = read_glb(path)
        nodes = self.doc['nodes']
        self.parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
        self.name = {i: DEF.get(n.get('name'), n.get('name')) for i, n in enumerate(nodes)}
        self.index = {}
        for i in self.doc['skins'][0]['joints']:
            self.index[self.name[i]] = i
        self.rest_rot, self.rest_pos = self.world({})

    def world(self, pose):
        nodes = self.doc['nodes']
        cache = {}

        def solve(i):
            if i not in cache:
                n = nodes[i]
                t = pose.get((i, 'translation'), np.array(n.get('translation', (0, 0, 0)), float))
                q = pose.get((i, 'rotation'), np.array(n.get('rotation', (0, 0, 0, 1)), float))
                s = pose.get((i, 'scale'), np.array(n.get('scale', (1, 1, 1)), float))
                r = quat_matrix(q)
                if i in self.parent:
                    pr, ps, pt = solve(self.parent[i])
                    cache[i] = (pr @ r, ps * s, pt + pr @ (ps * t))
                else:
                    cache[i] = (r, s, t)
            return cache[i]

        rot, pos = {}, {}
        for name, i in self.index.items():
            rot[name], _, pos[name] = solve(i)
        return rot, pos

    def clip(self, name):
        anim = next(a for a in self.doc['animations'] if a['name'] == name)
        channels = []
        duration = 0
        for c in anim['channels']:
            sampler = anim['samplers'][c['sampler']]
            times = self.accessor(sampler['input'])[:, 0]
            values = self.accessor(sampler['output'])
            if sampler.get('interpolation') == 'CUBICSPLINE':
                values = values[1::3]
            channels.append((c['target']['node'], c['target']['path'], times, values, sampler.get('interpolation', 'LINEAR')))
            duration = max(duration, float(times[-1]))
        count = max(2, int(round(duration * FPS)) + 1)
        frames = []
        for t in np.linspace(0, duration, count):
            pose = {}
            for node, path, times, values, how in channels:
                k = int(np.searchsorted(times, t, 'right') - 1)
                k = max(0, min(k, len(times) - 1))
                if k == len(times) - 1 or how == 'STEP':
                    v = values[k]
                else:
                    f = float(np.clip((t - times[k]) / (times[k + 1] - times[k]), 0, 1))
                    a, b = values[k], values[k + 1]
                    if path == 'rotation' and a @ b < 0:
                        b = -b
                    v = a * (1 - f) + b * f
                pose[(node, path)] = v
            frames.append(self.world(pose))
        return duration, frames


class Skeleton:
    # Every bone rests with identity rotation, so local offsets are differences of joint positions.
    def __init__(self, positions):
        self.rest = {b: np.asarray(positions[b], float) for b in BONES}

    def offset(self, bone):
        return self.rest[bone] - (self.rest[PARENT[bone]] if bone in PARENT else 0)

    def pose(self, world, pelvis):
        pos = {'root': self.rest['root'].copy()}
        for b in BONES[1:]:
            p = PARENT[b]
            pos[b] = pelvis if b == 'pelvis' else pos[p] + world[p] @ self.offset(b)
        return pos


def alignments(source, skeleton, tips):
    out = {b: np.eye(3) for b in BONES}
    s, t = source.rest_pos, skeleton.rest
    for side in 'lr':
        chains = [(f'upperarm_{side}', f'lowerarm_{side}'), (f'lowerarm_{side}', f'hand_{side}'),
                  (f'thigh_{side}', f'calf_{side}'), (f'calf_{side}', f'foot_{side}')]
        for bone, child in chains:
            out[bone] = between(t[child] - t[bone], s[child] - s[bone])
        hand = f'hand_{side}'
        out[hand] = frame(s[f'middle_01_{side}'] - s[hand], s[f'index_01_{side}'] - s[f'pinky_01_{side}']) @ \
            frame(t[f'middle_01_{side}'] - t[hand], t[f'index_01_{side}'] - t[f'pinky_01_{side}']).T
        for f in ('index', 'middle', 'pinky', 'ring', 'thumb'):
            for k in (1, 2, 3):
                bone = f'{f}_0{k}_{side}'
                mine = (t[f'{f}_0{k + 1}_{side}'] if k < 3 else tips[f'{f}_{side}']) - t[bone]
                a = k if k < 3 else 2
                theirs = s[f'{f}_0{a + 1}_{side}'] - s[f'{f}_0{a}_{side}']
                out[bone] = between(mine, theirs)
    return out


def slerp(a, b, f):
    d = a.T @ b
    angle = math.acos(float(np.clip((np.trace(d) - 1) / 2, -1, 1)))
    if angle < 1e-6:
        return a
    return a @ axis_angle([d[2, 1] - d[1, 2], d[0, 2] - d[2, 0], d[1, 0] - d[0, 1]], angle * f)


# The library's ready stance (feet wide, one forward) looks tense on people standing around: each leg turns back under its hip.
def narrow(skeleton, world, pelvis, share=0.75):
    before = skeleton.pose(world, pelvis)
    for side in 'lr':
        leg = before[f'foot_{side}'] - before[f'thigh_{side}']
        turn = slerp(np.eye(3), between(leg, [0, -1, 0]), share)
        for bone in (f'thigh_{side}', f'calf_{side}'):
            world[bone] = turn @ world[bone]
    after = skeleton.pose(world, pelvis)
    feet = ('foot_l', 'foot_r')
    return pelvis - [0, min(after[f][1] for f in feet) - min(before[f][1] for f in feet), 0]


def retarget(source, skeleton, tips, name, clip_name):
    duration, frames = source.clip(clip_name)
    align = alignments(source, skeleton, tips)
    scale = skeleton.rest['pelvis'][1] / source.rest_pos['pelvis'][1]
    feet = ('foot_l', 'foot_r', 'ball_l', 'ball_r')
    out = []
    for rot, pos in frames:
        world = {b: (rot[b] @ source.rest_rot[b].T @ align[b]) if b != 'root' else np.eye(3) for b in BONES}
        pelvis = skeleton.rest['pelvis'] + (pos['pelvis'] - source.rest_pos['pelvis']) * scale
        if name in FEET:
            mine = skeleton.pose(world, pelvis)
            theirs = min(pos[f] [1] - source.rest_pos[f][1] for f in feet) * scale
            lowest = min(mine[f][1] - skeleton.rest[f][1] for f in feet)
            pelvis = pelvis + [0, theirs - lowest, 0]
        if name in ('idle', 'dance', 'consume'):
            pelvis = narrow(skeleton, world, pelvis)
        if name == 'carry':
            # The source throws the head back; the friends look where they walk.
            world['neck_01'] = slerp(world['spine_03'], np.eye(3), 0.5)
            world['Head'] = np.eye(3)
        out.append((world, pelvis))
    return duration, out


def aim_bone(rest_dir, rest_pole, direction, pole):
    return frame(direction, pole) @ frame(rest_dir, rest_pole).T


def arm(skeleton, world, pos, side, target, pole):
    upper, lower, hand = f'upperarm_{side}', f'lowerarm_{side}', f'hand_{side}'
    a = np.linalg.norm(skeleton.offset(lower))
    b = np.linalg.norm(skeleton.offset(hand))
    shoulder = pos[upper]
    d = np.asarray(target, float) - shoulder
    reach = min(np.linalg.norm(d), (a + b) * 0.999)
    d = unit(d)
    along = (a * a - b * b + reach * reach) / (2 * reach)
    out = math.sqrt(max(a * a - along * along, 0))
    bend = unit(np.asarray(pole, float) - d * (d @ pole))
    elbow = shoulder + d * along + bend * out
    wrist = shoulder + d * reach
    world[upper] = aim_bone(skeleton.offset(lower), [0, 0, -1], elbow - shoulder, bend)
    world[lower] = aim_bone(skeleton.offset(hand), [0, 0, -1], wrist - elbow, bend)


def golf_swing(skeleton, idle):
    base_world, base_pelvis = idle
    height = skeleton.rest['Head'][1]
    # time, spine yaw, forward bend, hands (in units of head height, facing +Z), head yaw
    keys = [(0.0, 0, 30, (0.0, 0.52, 0.30), 0), (0.45, -75, 24, (-0.26, 0.90, 0.02), -12), (0.70, 8, 30, (0.02, 0.52, 0.30), 0),
            (0.95, 75, 16, (0.25, 0.88, 0.10), 30), (1.2, 90, 8, (0.20, 0.97, -0.02), 65)]
    frames = []
    count = int(round(keys[-1][0] * FPS)) + 1
    for i in range(count):
        t = i / FPS
        k = max(j for j, key in enumerate(keys) if key[0] <= t + 1e-9)
        k = min(k, len(keys) - 2)
        t0, t1 = keys[k][0], keys[k + 1][0]
        f = min(max((t - t0) / (t1 - t0), 0), 1)
        # The downswing accelerates into the strike; the other phases ease in and out.
        f = f * f if k == 1 else (1 - (1 - f) ** 2 if k == 2 else f * f * (3 - 2 * f))
        mix = lambda n: np.array(keys[k][n], float) * (1 - f) + np.array(keys[k + 1][n], float) * f
        yaw, bend, hands, look = math.radians(float(mix(1))), math.radians(float(mix(2))), mix(3) * height, math.radians(float(mix(4)))
        world = dict(base_world)
        for bone, share, b in (('pelvis', 0.25, 0.3), ('spine_01', 0.5, 0.6), ('spine_02', 0.75, 0.85), ('spine_03', 1.0, 1.0)):
            world[bone] = axis_angle([0, 1, 0], yaw * share) @ axis_angle([1, 0, 0], bend * b)
        world['neck_01'] = axis_angle([0, 1, 0], (look + yaw * 0.3) * 0.6) @ axis_angle([1, 0, 0], bend * 0.8)
        world['Head'] = axis_angle([0, 1, 0], look) @ axis_angle([1, 0, 0], bend * 0.75)
        for b in ('clavicle_l', 'clavicle_r'):
            world[b] = world['spine_03']
        for side in 'lr':
            world[f'thigh_{side}'] = between(skeleton.offset(f'calf_{side}'), [0.10 if side == 'l' else -0.10, -1, 0.13])
            world[f'calf_{side}'] = between(skeleton.offset(f'foot_{side}'), [0.03 if side == 'l' else -0.03, -1, -0.10])
            world[f'foot_{side}'] = world[f'ball_{side}'] = np.eye(3)
        pelvis = skeleton.rest['pelvis'].copy()
        legs = skeleton.pose(world, pelvis)
        pelvis[1] -= min(legs[f'foot_{s}'][1] - skeleton.rest[f'foot_{s}'][1] for s in 'lr')
        pos = skeleton.pose(world, pelvis)
        chest = axis_angle([0, 1, 0], yaw)
        for side, sign in (('l', 1), ('r', -1)):
            target = hands + chest @ np.array([sign * 0.028, 0, 0])
            arm(skeleton, world, pos, side, target, chest @ np.array([sign * 0.8, -0.6, -0.2]))
            pos = skeleton.pose(world, pelvis)
            hand = f'hand_{side}'
            forearm = pos[hand] - pos[f'lowerarm_{side}']
            world[hand] = world[f'lowerarm_{side}'].copy()
            world[hand] = between(world[hand] @ (skeleton.rest[f'middle_01_{side}'] - skeleton.rest[hand]), unit(forearm) + [-sign * 0.25, -0.2, 0]) @ world[hand]
            curl_axis = world[hand] @ unit(skeleton.rest[f'index_01_{side}'] - skeleton.rest[f'pinky_01_{side}'])
            for finger in ('index', 'middle', 'ring', 'pinky', 'thumb'):
                turn = np.eye(3)
                for j in (1, 2, 3):
                    turn = axis_angle(curl_axis, -sign * math.radians(20 if finger == 'thumb' else 55)) @ turn
                    world[f'{finger}_0{j}_{side}'] = turn @ world[hand]
        frames.append((world, pelvis))
    return keys[-1][0], frames


def build_clips(skeleton, tips, ual1, ual2):
    sources = {1: Source(ual1), 2: Source(ual2)}
    clips = {name: retarget(sources[lib], skeleton, tips, name, clip) for name, (lib, clip) in CLIPS.items()}
    idle = clips['idle'][1][0]
    # carryIdle: the carry arms and torso over standing legs.
    held = clips['carry'][1][0]
    legs = {f'{n}_{s}' for n in ('thigh', 'calf', 'foot', 'ball') for s in 'lr'}
    world = {b: (idle[0][b] if b in legs or b == 'pelvis' else held[0][b]) for b in BONES}
    clips['carryIdle'] = (1 / FPS, [(world, idle[1])] * 2)
    clips['lie'] = (1 / FPS, [clips['death'][1][-1]] * 2)
    clips['golfSwing'] = golf_swing(skeleton, idle)
    return clips


def stride_speed(skeleton, frames, duration):
    # A planted foot slides backwards under an in-place clip at the walking speed.
    pos = [skeleton.pose(w, p) for w, p in frames]
    dt = duration / (len(frames) - 1)
    speeds = []
    for foot in ('ball_l', 'ball_r'):
        y = np.array([p[foot][1] for p in pos])
        z = np.array([p[foot][2] for p in pos])
        low = y.min() + 0.25 * min(y.max() - y.min(), 0.12)
        v = -(z[1:] - z[:-1]) / dt
        planted = (y[1:] <= low) & (y[:-1] <= low) & (v > 0)
        speeds += list(v[planted])
    return float(np.median(speeds))
