# The meshes of human.glb, built in MakeHuman units (decimetres, front +Z, left +X).
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from PIL import Image, ImageFilter

from buildCharactersMh import Proxy

BONES = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']
for side in 'lr':
    BONES += [f'{n}_{side}' for n in ('clavicle', 'upperarm', 'lowerarm', 'hand')]
    BONES += [f'{f}_0{k}_{side}' for f in ('index', 'middle', 'pinky', 'ring', 'thumb') for k in (1, 2, 3)]
for side in 'lr':
    BONES += [f'{n}_{side}' for n in ('thigh', 'calf', 'foot', 'ball')]
B = {n: i for i, n in enumerate(BONES)}
# The point the hats and hair are fitted around.
HAT_CENTRE = np.array([0.0, 8.35, 0.5])
FINGERS = {'1': 'thumb', '2': 'index', '3': 'middle', '4': 'ring', '5': 'pinky'}


def bone_of(mh):
    name, _, side = mh.partition('.')
    side = side.lower()
    if name in ('root', 'pelvis'):
        return 'pelvis'
    if name in ('spine05', 'spine04'):
        return 'spine_01'
    if name == 'spine03':
        return 'spine_02'
    if name in ('spine02', 'spine01', 'breast'):
        return 'spine_03'
    if name.startswith('neck'):
        return 'neck_01'
    if name in ('clavicle', 'shoulder01'):
        return f'clavicle_{side}'
    if name.startswith('upperarm'):
        return f'upperarm_{side}'
    if name.startswith('lowerarm'):
        return f'lowerarm_{side}'
    if name == 'wrist' or name.startswith('metacarpal'):
        return f'hand_{side}'
    if name.startswith('finger'):
        finger, joint = name[6:].split('-')
        return f'{FINGERS[finger]}_0{joint}_{side}'
    if name.startswith('upperleg'):
        return f'thigh_{side}'
    if name.startswith('lowerleg'):
        return f'calf_{side}'
    if name == 'foot':
        return f'foot_{side}'
    if name.startswith('toe'):
        return f'ball_{side}'
    return 'Head'


def joint_positions(joints):
    out = {'root': None, 'pelvis': joints['root____head'], 'spine_01': joints['spine05____head'], 'spine_02': joints['spine03____head'],
           'spine_03': joints['spine02____head'], 'neck_01': joints['neck01____head'], 'Head': joints['head____head']}
    tips = {}
    for side in 'lr':
        s = side.upper()
        out[f'clavicle_{side}'] = joints[f'clavicle.{s}____head']
        out[f'upperarm_{side}'] = joints[f'upperarm01.{s}____head']
        out[f'lowerarm_{side}'] = joints[f'lowerarm01.{s}____head']
        out[f'hand_{side}'] = joints[f'wrist.{s}____head']
        for number, finger in FINGERS.items():
            for k in (1, 2, 3):
                out[f'{finger}_0{k}_{side}'] = joints[f'finger{number}-{k}.{s}____head']
            tips[f'{finger}_{side}'] = joints[f'finger{number}-3.{s}____tail']
        out[f'thigh_{side}'] = joints[f'upperleg01.{s}____head']
        out[f'calf_{side}'] = joints[f'lowerleg01.{s}____head']
        out[f'foot_{side}'] = joints[f'foot.{s}____head']
        out[f'ball_{side}'] = joints[f'toe1-1.{s}____head']
    return out, tips


def tris_of(faces):
    out = []
    for f in faces:
        for k in range(1, len(f) - 1):
            out.append((f[0], f[k], f[k + 1]))
    return np.array(out, int)


def compact(verts, tris):
    used = np.unique(tris)
    remap = -np.ones(len(verts), int)
    remap[used] = np.arange(len(used))
    return used, remap[tris]


def normals(verts, tris):
    out = np.zeros_like(verts)
    a, b, c = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
    n = np.cross(b - a, c - a)
    for k in range(3):
        np.add.at(out, tris[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def decimate(verts, tris, count):
    if len(tris) <= count:
        return verts, tris
    me = bpy.data.meshes.new('d')
    me.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in t) for t in tris])
    obj = bpy.data.objects.new('d', me)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new('d', 'DECIMATE')
    mod.ratio = count / len(tris)
    result = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    result.calc_loop_triangles()
    v = np.array([p.co[:] for p in result.vertices])
    t = np.array([lt.vertices[:] for lt in result.loop_triangles], int)
    bpy.data.objects.remove(obj)
    return v, t


def nearest(source, points):
    tree = KDTree(len(source))
    for i, p in enumerate(source):
        tree.insert(p, i)
    tree.balance()
    return np.array([tree.find(p)[1] for p in points], int)


# Cloth hangs: it is smoothed over the muscles and lets out at the waist. Open edges stay where they are.
def drape(v, t, rounds=5):
    edge = {i for loop in boundary_loops(t) for i in loop}
    links = [set() for _ in v]
    for a, b, c in t:
        links[a] |= {int(b), int(c)}
        links[b] |= {int(a), int(c)}
        links[c] |= {int(a), int(b)}
    front = [i for i in range(len(v)) if i not in edge and links[i] and abs(v[i, 0]) < 1.9 and 0.5 < v[i, 1] < 6.0]
    for _ in range(rounds):
        out = v.copy()
        for i in front:
            out[i] = v[i] * 0.4 + v[list(links[i])].mean(0) * 0.6
        v = out
    v = v + normals(v, t) * np.where((np.abs(v[:, 0]) < 1.9) & (v[:, 1] < 6.0), 0.06, 0.0)[:, None]
    waist = np.exp(-((v[:, 1] - 2.4) / 1.3) ** 2) * (np.abs(v[:, 0]) < 2.2)
    centre = np.array([0.0, 0.0, 0.1])
    return v + (v - centre) * np.array([0.09, 0.0, 0.03]) * waist[:, None]


class Prim:
    def __init__(self, material, verts, tris, weights, color=None, morphs=None, names=None):
        self.material = material
        self.verts = np.asarray(verts, float)
        self.tris = np.asarray(tris, int)
        self.weights = weights
        self.color = np.ones((len(self.verts), 3)) if color is None else color
        self.morphs = morphs
        self.names = names or [f'face{i}' for i in range(len(morphs or []))]
        self.normals = normals(self.verts, self.tris)


def rigid(verts, bone):
    w = np.zeros((len(verts), len(BONES)))
    w[:, B[bone]] = 1
    return w


def transfer(source_verts, source_weights, verts):
    return source_weights[nearest(source_verts, verts)]


def tube(path, radius, sides=5, closed=False):
    path = np.asarray(path, float)
    n = len(path)
    verts, tris = [], []
    for i, p in enumerate(path):
        a = path[(i - 1) % n if closed else max(i - 1, 0)]
        b = path[(i + 1) % n if closed else min(i + 1, n - 1)]
        d = (b - a) / max(np.linalg.norm(b - a), 1e-9)
        side = np.cross(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0])
        side /= np.linalg.norm(side)
        up = np.cross(side, d)
        for k in range(sides):
            t = 2 * math.pi * k / sides
            verts.append(p + radius * (math.cos(t) * side + math.sin(t) * up))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            c, d2 = j * sides + k, j * sides + (k + 1) % sides
            tris += [(a, b, c), (b, d2, c)]
    if not closed:
        for end, order in ((0, 1), (n - 1, -1)):
            centre = len(verts)
            verts.append(path[end])
            for k in range(sides):
                tris.append((centre, end * sides + (k + 1) % sides, end * sides + k)[::order])
    return np.array(verts), np.array(tris, int)


def grid(rows, closed=False, flip=False):
    n, m = len(rows), len(rows[0])
    verts = np.array([p for r in rows for p in r])
    tris = []
    for i in range(n - 1):
        for j in range(m if closed else m - 1):
            a, b = i * m + j, i * m + (j + 1) % m
            c, d = a + m, b + m
            tris += [(a, b, c), (b, d, c)]
    tris = np.array(tris, int)
    return verts, tris[:, ::-1] if flip else tris


def join(*meshes):
    verts, tris, at = [], [], 0
    for v, t in meshes:
        verts.append(v)
        tris.append(t + at)
        at += len(v)
    return np.concatenate(verts), np.concatenate(tris)


def outward(verts, tris, centre):
    a, b, c = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
    n = np.cross(b - a, c - a)
    if (n * ((a + b + c) / 3 - np.asarray(centre))).sum() < 0:
        tris = tris[:, ::-1]
    return verts, tris


# Cuts away everything below a height that varies round the head, splitting the triangles it crosses.
def clip_below(verts, tris, height):
    keep = verts[:, 1] - np.array([height(p) for p in verts])
    points, out, seen = list(verts), [], {}

    def cross(i, j):
        key = (min(i, j), max(i, j))
        if key not in seen:
            a, b = key
            seen[key] = len(points)
            points.append(verts[a] + (verts[b] - verts[a]) * keep[a] / (keep[a] - keep[b]))
        return seen[key]

    for t in tris:
        polygon = []
        for k in range(3):
            i, j = int(t[k]), int(t[(k + 1) % 3])
            if keep[i] >= 0:
                polygon.append(i)
            if (keep[i] >= 0) != (keep[j] >= 0):
                polygon.append(cross(i, j))
        out += [(polygon[0], polygon[k], polygon[k + 1]) for k in range(1, len(polygon) - 1)]
    points = np.array(points)
    used, out = compact(points, np.array(out))
    return points[used], out


class Surface:
    def __init__(self, verts, tris):
        self.tree = BVHTree.FromPolygons([Vector(v) for v in verts], [tuple(int(i) for i in t) for t in tris])

    # First hit coming in from outside along -direction towards `centre`.
    def toward(self, centre, direction, far=6.0):
        d = np.asarray(direction, float)
        d = d / np.linalg.norm(d)
        hit = self.tree.ray_cast(Vector(np.asarray(centre) + d * far), Vector(-d), far * 2)
        return (None, None) if hit[0] is None else (np.array(hit[0]), d)

    def front(self, x, y, lift, back=False):
        z = -20.0 if back else 20.0
        hit = self.tree.ray_cast(Vector((x, y, z)), Vector((0, 0, 1.0 if back else -1.0)), 40)
        if hit[0] is None:
            hit = self.tree.find_nearest(Vector((x, y, -0.5 if back else 2.0)))
        p = np.array(hit[0])
        p[2] += -lift if back else lift
        return p

    def ribbon(self, points, width, lift, step=0.22):
        path = []
        for a, b in zip(points[:-1], points[1:]):
            a, b = np.array(a, float), np.array(b, float)
            k = max(1, int(np.linalg.norm(b - a) / step))
            path += [a + (b - a) * i / k for i in range(k)]
        path.append(np.array(points[-1], float))
        rows = []
        for i, p in enumerate(path):
            d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
            side = np.array([-d[1], d[0]]) / max(np.linalg.norm(d), 1e-9) * width / 2
            rows.append([self.front(*(p + side * s), lift) for s in (-1, 0, 1)])
        verts, tris = grid(rows)
        return outward(verts, tris, verts.mean(0) - [0, 0, 3])

    # A patch between a left and a right edge given as functions of height.
    def patch(self, left, right, top, bottom, lift, nx=6, ny=8, shape=None):
        rows = []
        for i in range(ny + 1):
            y = top + (bottom - top) * i / ny
            rows.append([self.front(left(y) + (right(y) - left(y)) * j / nx, y, lift) for j in range(nx + 1)])
        verts, tris = grid(rows)
        return outward(verts, tris, verts.mean(0) - [0, 0, 3])


def boundary_loops(tris):
    count = {}
    for t in tris:
        for k in range(3):
            e = (int(t[k]), int(t[(k + 1) % 3]))
            count[tuple(sorted(e))] = count.get(tuple(sorted(e)), 0) + 1
    links = {}
    for (a, b), c in count.items():
        if c == 1:
            links.setdefault(a, []).append(b)
            links.setdefault(b, []).append(a)
    loops, seen = [], set()
    for start in links:
        if start in seen:
            continue
        loop, at, prev = [start], start, None
        seen.add(start)
        while True:
            step = [n for n in links[at] if n != prev and n not in seen]
            if not step:
                break
            prev, at = at, step[0]
            seen.add(at)
            loop.append(at)
        loops.append(loop)
    return loops


class Character:
    def __init__(self, data, shape, face_shapes):
        self.data = data
        self.P = data.shape(shape)
        self.face_P = [data.shape({**shape, **f}) for f in face_shapes]
        self.map = np.zeros((len(data.bones), len(BONES)))
        for i, name in enumerate(data.bones):
            self.map[i, B[bone_of(name)]] = 1
        self.joints, self.tips = joint_positions(data.joints(self.P))
        self.parts = {}

    def proxy(self, name):
        pr = Proxy(self.data, name)
        return pr, pr.verts(self.P), pr.skin() @ self.map

    def piece(self, name, faces, count):
        pr, V, W = self.proxy(name)
        t = tris_of([pr.faces[f] for f in faces])
        used, t = compact(V, t)
        v0, w0 = V[used], W[used]
        v, t2 = decimate(v0, t, count)
        return v, t2, transfer(v0, w0, v)

    # ---- skin -----------------------------------------------------------------
    def skin_colour(self, pr):
        image = Image.open(f'{self.data.root}/textures/skin_young_caucasian_male_bare.jpg').convert('RGB').filter(ImageFilter.GaussianBlur(2))
        pixels = (np.asarray(image, float) / 255) ** 2.2
        h, w, _ = pixels.shape
        total = np.zeros((len(pr.refs), 3))
        count = np.zeros(len(pr.refs))
        for face, uvs in zip(pr.faces, pr.face_uvs):
            for v, uv in zip(face, uvs):
                total[v] += pixels[min(int((1 - uv[1]) * h), h - 1), min(int(uv[0] * w), w - 1)]
                count[v] += 1
        return total / np.maximum(count, 1)[:, None]

    def body(self):
        pr, V, W = self.proxy('body_male_generic')
        colour = self.skin_colour(pr)
        neck = self.joints['neck_01']
        dominant = W.argmax(1)
        name = np.array(BONES)[dominant]
        arm = np.array([n.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'pinky', 'ring', 'thumb') for n in name])
        for side in 'lr':
            upper = name == f'upperarm_{side}'
            arm[upper & (np.linalg.norm(V - self.joints[f'upperarm_{side}'], axis=1) < 0.55)] = False
        head = np.isin(name, ['Head', 'neck_01']) | ((~arm) & (V[:, 1] > neck[1] - 0.9) & (np.abs(V[:, 0]) < 1.25))
        # Cheek skin away from lips, brows and stubble is the neutral the tone colour multiplies.
        cheek = head & (np.abs(np.abs(V[:, 0]) - 0.5) < 0.15) & (np.abs(V[:, 1] - 7.85) < 0.15) & (V[:, 2] > 1.0)
        shade = np.clip(colour / colour[cheek].mean(0), 0.5, 1.12)
        shade = 1 + (shade - 1) * 0.8
        tris = tris_of(pr.faces)
        out = []
        deltas = [pr.verts(P) - V for P in self.face_P]
        for region, budget in ((head & ~arm, 1700), (arm & (V[:, 0] > 0), 520), (arm & (V[:, 0] < 0), 520)):
            used, t = compact(V, tris[region[tris].all(1)])
            v0 = V[used]
            v, t2 = decimate(v0, t, budget)
            at = used[nearest(v0, v)]
            out.append((v, t2, W[at], shade[at], [d[at] for d in deltas]))
        verts, weights, color, tri, at = [], [], [], [], 0
        morphs = [[] for _ in self.face_P]
        for v, t, w, c, d in out:
            verts.append(v)
            tri.append(t + at)
            weights.append(w)
            color.append(c)
            for k, m in enumerate(morphs):
                m.append(d[k])
            at += len(v)
        verts, tri = np.concatenate(verts), np.concatenate(tri)
        self.head_seen = (out[0][0], out[0][1])
        prim = Prim('skin', verts, tri, np.concatenate(weights), np.concatenate(color), [np.concatenate(m) for m in morphs])
        # Skin under sleeves sits a few millimetres inward so it does not come through cloth.
        under = np.array([n.split('_')[0] in ('upperarm', 'lowerarm') for n in np.array(BONES)[prim.weights.argmax(1)]])
        shoulder = np.min([np.linalg.norm(prim.verts - self.joints[f'upperarm_{side}'], axis=1) for side in 'lr'], axis=0)
        prim.verts[under] -= prim.normals[under] * np.where(shoulder[under] < 1.2, 0.12, 0.06)[:, None]
        self.head_full = (V, tris[head[tris].all(1)])
        self.skin_full = (V, tris)
        self.head_weights = W
        return prim

    # ---- eyes and brows ---------------------------------------------------------
    def eyeballs(self, P):
        pr = Proxy(self.data, 'eyes_low-poly')
        V = pr.verts(P)
        out = []
        for group in pr.components():
            v = V[sorted({i for f in group for i in pr.faces[f]})]
            centre = (v.max(0) + v.min(0)) / 2
            out.append((centre, (v.max(0) - v.min(0))[0] / 2))
        return sorted(out, key=lambda e: e[0][0])

    def face(self):
        sclera, iris, pupil = (np.array(c) for c in ((0.62, 0.6, 0.57), (0.05, 0.025, 0.012), (0.004, 0.003, 0.003)))
        segments = 10
        bands = [(0, 11, pupil), (11, 26, iris), (26, 40, sclera), (40, 65, sclera), (65, 92, sclera)]

        def ball(centre, radius):
            meshes, colours = [], []
            for lo, hi, colour in bands:
                rows = []
                for angle in (lo, hi):
                    a = math.radians(angle)
                    rows.append([centre + radius * np.array([math.sin(a) * math.cos(2 * math.pi * k / segments), math.sin(a) * math.sin(2 * math.pi * k / segments), math.cos(a)]) for k in range(segments)])
                v, t = grid(rows, closed=True)
                v, t = outward(v, t, centre)
                if lo == 0:
                    t = t[[i for i, tri in enumerate(t) if len({tuple(np.round(v[j], 6)) for j in tri}) == 3]]
                meshes.append((v, t))
                colours.append(np.tile(colour, (len(v), 1)))
            v, t = join(*meshes)
            return v, t, np.concatenate(colours)

        base = [ball(c, r * 0.99) for c, r in self.eyeballs(self.P)]
        shaped = [[ball(c, r * 0.99)[0] for c, r in self.eyeballs(P)] for P in self.face_P]
        verts, tris = join(*[(v, t) for v, t, _ in base])
        colours = np.concatenate([c for _, _, c in base])
        morphs = [np.concatenate(s) - verts for s in shaped]

        pr, V, W = self.proxy('eyebrows_eyebrow001')
        t = tris_of(pr.faces)
        used, t = compact(V, t)
        brow = V[used] + [0, 0, 0.035]
        brow_deltas = [pr.verts(P)[used] - V[used] for P in self.face_P]
        return [Prim('face', verts, tris, rigid(verts, 'Head'), colours, morphs),
                Prim('hair', brow, t, rigid(brow, 'Head'), np.tile((0.42, 0.32, 0.22), (len(brow), 1)), brow_deltas)]

    # ---- hair, shoes, trousers ---------------------------------------------------
    def hair(self, name, count, lift=0.0, sideburn=None, scalp=False, length=None):
        pr, V, W = self.proxy(name)
        t = tris_of(pr.faces)
        if sideburn is not None:
            c = V[t].mean(1)
            t = t[~((c[:, 1] < sideburn) & (np.abs(c[:, 0]) > 0.5) & (c[:, 2] > 0.2))]
        used, t = compact(V, t)
        v0, w0 = V[used], W[used]
        v, t2 = decimate(v0, t, count)
        v = v + normals(v, t2) * lift
        if length is not None:
            def ragged(p):
                theta = math.atan2(p[0], p[2] - 0.5)
                return length + 0.17 * math.sin(11 * theta) + 0.11 * math.sin(29 * theta + 1.3)

            v, t2 = clip_below(v, t2, ragged)
            weights = rigid(v, 'Head')
        else:
            weights = transfer(v0, w0, v)
        head = Surface(*self.head_seen)
        under = np.zeros_like(v)
        for i, p in enumerate(v):
            d = p - HAT_CENTRE
            r = np.linalg.norm(d)
            edge = 8.35 + 0.35 * d[2] / max(math.hypot(d[0], d[2]), 1e-6)
            if p[1] < edge - 0.1:
                continue
            hit, _ = head.toward(HAT_CENTRE, d)
            if hit is not None and r > np.linalg.norm(hit - HAT_CENTRE) + 0.07:
                under[i] = d / r * (np.linalg.norm(hit - HAT_CENTRE) + 0.07 - r)
        if scalp:
            cap, cap_t = self.scalp()
            cap_w = transfer(v, weights, cap)
            v, t2 = join((v, t2), (cap, cap_t))
            weights = np.concatenate([weights, cap_w])
            under = np.concatenate([under, np.zeros_like(cap)])
        return Prim('hair', v, t2, weights, morphs=[under], names=['hat'])

    # A plain cap of hair colour close over the skull, so gaps between locks never show skin.
    def scalp(self, rows=5, segments=16):
        head = Surface(*self.head_seen)
        grid_rows = []
        for i in range(rows + 1):
            row = []
            for k in range(segments):
                theta = 2 * math.pi * k / segments
                y_edge = np.interp(abs(math.degrees(math.atan2(math.sin(theta), math.cos(theta)))), [0, 45, 90, 130, 180], [8.98, 8.85, 8.55, 7.95, 7.8])
                e0 = math.atan2(y_edge - HAT_CENTRE[1], 0.85)
                e = e0 + (math.pi / 2 - e0) * i / rows
                d = np.array([math.cos(e) * math.sin(theta), math.sin(e), math.cos(e) * math.cos(theta)])
                hit, _ = head.toward(HAT_CENTRE, d)
                row.append((hit if hit is not None else HAT_CENTRE + d * 0.85) + d * 0.05)
            grid_rows.append(row)
        return outward(*grid(grid_rows, closed=True), HAT_CENTRE)

    def shoes(self):
        pr, V, _ = self.proxy('shoes_shoes02')
        limit = self.joints['foot_l'][1] + 0.75
        faces = [i for i, f in enumerate(pr.faces) if V[f, 1].min() < limit]
        v, t, w = self.piece('shoes_shoes02', faces, 360)
        self.ground = v[:, 1].min()
        for side in (v[:, 0] > 0, v[:, 0] < 0):
            centre = (v[side].max(0) + v[side].min(0)) / 2
            v[side] = [centre[0], self.ground, centre[2]] + (v[side] - [centre[0], self.ground, centre[2]]) * [0.92, 0.95, 0.94]
        return Prim('shoes', v, t, w)

    def garment(self, name, lower=False):
        pr, V, _ = self.proxy(name)
        groups = pr.components()
        is_lower = [V[sorted({i for f in g for i in pr.faces[f]}), 1].max() < 3 for g in groups]
        return pr, [g for g, low in zip(groups, is_lower) if low == lower]

    def trousers(self):
        _, groups = self.garment('outfit_male_casualsuit04', lower=True)
        v, t, w = self.piece('outfit_male_casualsuit04', [f for g in groups for f in g], 600)
        knee = self.joints['calf_l'][1]
        v = v + normals(v, t) * (0.02 + 0.1 * np.exp(-((v[:, 1] - knee + 1.5) / 2.5) ** 2))[:, None] * (v[:, 1] < 0.3)[:, None]
        self.trousers_mesh = (v, t, w)
        return Prim('trousers', v, t, w)

    # ---- outfits --------------------------------------------------------------------
    def top(self, name, count, groups=None, inflate=0.0, hang=True):
        if groups is None:
            _, groups = self.garment(name)
        v, t, w = self.piece(name, [f for g in groups for f in g], count)
        if hang:
            v = drape(v, t)
        if inflate:
            v = v + normals(v, t) * inflate
        return v, t, w

    def neckline(self, v, t):
        loops = [l for l in boundary_loops(t) if len(l) > 5]
        loop = max(loops, key=lambda l: v[l, 1].mean() - 3 * abs(v[l, 0].mean()))
        return v[loop]

    def extras(self, material, meshes, source):
        v, t = join(*meshes)
        return Prim(material, v, t, transfer(source[0], source[2], v))

    def collar(self, loop, height, lean, flare=0.0, gap=True):
        centre = loop.mean(0)
        rows = []
        for h, k in ((0.0, 0.0), (height * 0.6, lean * 0.6), (height, lean + flare)):
            rows.append([p + np.array([0, h, h * 0.45]) + (centre - p) * [1, 0, 1] * k for p in loop])
        v, t = grid([self.clear(row, centre) for row in rows], closed=True)
        return outward(v, t, centre)

    # Pushes points out so the neck never shows through a collar.
    def clear(self, points, centre, gap=0.06):
        neck = Surface(*self.head_seen)
        out = []
        for p in points:
            axis = np.array([centre[0], p[1], centre[2]])
            d = p - axis
            r = np.linalg.norm(d)
            hit, _ = neck.toward(axis, d / r)
            need = np.linalg.norm(hit - axis) + gap if hit is not None else 0
            out.append(axis + d / r * need if need > r else p)
        return np.array(out)

    def front_neck(self, loop):
        front = loop[loop[:, 2] > loop[:, 2].mean()]
        return front[np.abs(front[:, 0]).argsort()[:3], 1].min()

    # Closes the gap between a short sleeve and the arm, so the inside of the opening is cloth.
    def sleeve_linings(self, v, t):
        arm = Surface(*self.skin_full)
        linings = []
        for loop in boundary_loops(t):
            ring = v[loop]
            if abs(ring[:, 0].mean()) < 1.5:
                continue
            side = 'l' if ring[:, 0].mean() > 0 else 'r'
            a, b = self.joints[f'upperarm_{side}'], self.joints[f'lowerarm_{side}']
            axis = (b - a) / np.linalg.norm(b - a)
            inner = []
            for p in ring:
                foot = a + axis * (p - a).dot(axis)
                d = p - foot
                r = np.linalg.norm(d)
                hit, _ = arm.toward(foot, d, far=r)
                need = np.linalg.norm(hit - foot) - 0.05 if hit is not None else r * 0.5
                inner.append(foot + d / r * min(need, r) - axis * 0.08)
            linings.append(outward(*grid([ring, inner], closed=True), a))
        return linings

    def outfits(self):
        out = {}
        # Sweater family: the long-sleeve shirt of casualsuit02.
        sweat = self.top('outfit_male_casualsuit02', 1150)
        surf = Surface(sweat[0], sweat[1])
        loop = self.neckline(sweat[0], sweat[1])
        neck = self.front_neck(loop)
        cx = 0.0
        hem = sweat[0][np.abs(sweat[0][:, 0]) < 1.0, 1].min()

        def base(material='top', source=sweat):
            return Prim(material, source[0], source[1], source[2])

        def ring(radius, lift=0.02):
            return tube(loop + [0, lift, 0], radius, 4, closed=True)

        # half-zip: stand collar, open slightly at the top, and a zip.
        out['halfzip'] = [
            Prim('top', *join(sweat[:2], self.collar(loop, 0.34, 0.02)), transfer(sweat[0], sweat[2], join(sweat[:2], self.collar(loop, 0.34, 0.02))[0])),
            self.extras('trim', [surf.ribbon([(cx, neck - 0.02), (cx, neck - 1.55)], 0.09, 0.045), surf.ribbon([(cx, neck - 1.5), (cx, neck - 1.85)], 0.17, 0.075),
                                 tube(self.clear(loop + (loop.mean(0) - loop) * [0.02, 0, 0.02] + [0, 0.34, 0.153], loop.mean(0), 0.075), 0.045, 4, closed=True)], sweat),
        ]
        # sweater: a white shirt collar folded over a ribbed neck.
        points = []
        for side in (-1, 1):
            a = (side * 0.07, neck + 0.02)
            points.append(surf.patch(lambda y, s=side, top=neck: s * (0.05 + (top - y) * 0.3), lambda y, s=side, top=neck: s * max(0.05 + (top - y) * 0.3, 0.48 - (top - y) * 0.6), neck + 0.08, neck - 0.3, 0.09, 4, 4))
        out['sweater'] = [
            base(),
            self.extras('under', points + [self.collar(loop, 0.22, 0.06)], sweat),
            self.extras('trim', [ring(0.07)], sweat),
        ]
        big = (sweat[0] + normals(sweat[0], sweat[1]) * 0.07, sweat[1], sweat[2])
        big_surf = Surface(big[0], big[1])
        big_loop = self.neckline(big[0], big[1])
        cuffs = []
        for l in boundary_loops(sweat[1]):
            p = big[0][l]
            if abs(p[:, 0].mean()) > 2.5:
                centre = p.mean(0)
                cuffs.append(tube(p + (p - centre) * 0.02, 0.08, 3, closed=True))
        hems = [l for l in boundary_loops(sweat[1]) if big[0][l, 1].mean() < 3 and abs(big[0][l, 0].mean()) < 1]
        out['sweatshirt'] = [
            base('top', big),
            self.extras('trim', [tube(big_loop + [0, 0.02, 0], 0.09, 4, closed=True)] + cuffs + [tube(big[0][l], 0.08, 3, closed=True) for l in hems], big),
        ]
        # hoodie: the hood lying on the back, drawstrings and a front pocket.
        centre = big_loop.mean(0)
        back = sorted([p for p in big_loop if p[2] < centre[2] + 0.25], key=lambda p: p[0])
        rows = []
        for i in range(7):
            v = i / 6
            row = []
            for k, p in enumerate(back):
                u = 2 * k / (len(back) - 1) - 1
                q = p + np.array([u * 0.3 * math.sin(math.pi * v * 0.8), 0.2 * (1 - v) - 1.9 * v * (1 - 0.55 * u * u), 0])
                hit = big_surf.front(q[0], q[1], 0, back=True)
                z = min(p[2], hit[2]) if v > 0 else p[2]
                q[2] = z - 0.6 * math.sin(math.pi * min(v * 0.85 + 0.12, 1)) * (1 - 0.6 * u * u) - 0.04
                row.append(q)
            rows.append(row)
        hood = outward(*grid(rows), centre + [0, -1, 2])
        fneck = self.front_neck(big_loop)
        strings = [tube([big_surf.front(s * x, fneck - d, 0.1) for x, d in ((0.3, 0.02), (0.34, 0.45), (0.33, 0.9), (0.34, 1.35))], 0.035, 4) for s in (-1, 1)]
        pocket = big_surf.patch(lambda y: -1.25 + max(0, y - hem - 0.9) * 0.55, lambda y: 1.25 - max(0, y - hem - 0.9) * 0.55, hem + 1.9, hem + 0.3, 0.07, 6, 4)
        v, t = join(big[:2], hood, tube(big_loop + [0, 0.05, 0], 0.13, 5, closed=True), pocket)
        colour = np.ones((len(v), 3))
        colour[-len(pocket[0]):] = 0.72
        out['hoodie'] = [Prim('top', v, t, transfer(big[0], big[2], v), colour), self.extras('trim', strings, big)]
        # cardigan: a V opening onto a shirt, edged in the accent colour, with buttons.
        depth = neck - hem - 2.3
        half = lambda y: 0.04 + max(0.0, y - (neck - depth)) / depth * 0.55
        shirt = big_surf.patch(lambda y: -half(y), half, neck + 0.14, neck - depth, 0.05, 6, 10)
        edges = [big_surf.ribbon([(s * 0.6, neck + 0.08), (s * 0.34, neck - depth * 0.45), (s * 0.08, neck - depth), (s * 0.08, hem + 0.1)], 0.2, 0.085, step=0.24) for s in (-1, 1)]
        buttons = [tube([big_surf.front(0.0, y, 0.1) - [0.06, 0, 0], big_surf.front(0.0, y, 0.1) + [0.06, 0, 0]], 0.06, 4) for y in np.linspace(neck - depth - 0.35, hem + 0.6, 4)]
        out['cardigan'] = [
            base('top', big),
            self.extras('under', [shirt, self.collar(loop, 0.18, 0.05)], sweat),
            self.extras('trim', edges + buttons + [tube(big[0][l], 0.08, 3, closed=True) for l in hems] + cuffs, big),
        ]
        # tee
        tee = self.top('outfit_male_casualsuit04', 1100)
        tee_loop = self.neckline(tee[0], tee[1])
        lined = join(tee[:2], *self.sleeve_linings(tee[0], tee[1]))
        out['tee'] = [Prim('top', *lined, transfer(tee[0], tee[2], lined[0])), self.extras('trim', [tube(tee_loop + [0, 0.01, 0], 0.065, 5, closed=True)], tee)]
        # jacket: casualsuit05's open field jacket over its shirt front.
        pr, groups = self.garment('outfit_male_casualsuit05')
        V = pr.verts(self.P)
        area = [len(g) for g in groups]
        shirt_group = min(range(1, len(groups)), key=lambda i: np.abs(V[sorted({j for f in groups[i] for j in pr.faces[f]}), 0]).max())
        jacket = self.top('outfit_male_casualsuit05', 1350, [g for i, g in enumerate(groups) if i != shirt_group], hang=False)
        inner = self.top('outfit_male_casualsuit05', 180, [groups[shirt_group]], hang=False)
        out['jacket'] = [Prim('top', *jacket[:2], jacket[2]), Prim('under', *inner[:2], inner[2])]
        out['suit'] = self.suit()
        self.top_mesh = sweat
        return out

    def suit(self):
        pr, groups = self.garment('outfit_male_elegantsuit01')
        V = pr.verts(self.P)
        faces = [f for g in groups for f in g]
        image = np.asarray(Image.open(f'{self.data.root}/textures/{pr.meta["material"]["diffuse"]}').convert('L').filter(ImageFilter.GaussianBlur(1.5)), float)
        h, w = image.shape
        centres, classes = [], []
        for f in faces:
            uv = pr.face_uvs[f].mean(0)
            light = image[min(int((1 - uv[1]) * h), h - 1), min(int(uv[0] * w), w - 1)]
            c = V[pr.faces[f]].mean(0)
            centres.append(c)
            front_v = abs(c[0]) < 0.75 and c[2] > 0.6 and c[1] > 3
            classes.append('under' if light > 130 else ('trim' if light > 55 and front_v else 'top'))
        used, t = compact(V, tris_of([pr.faces[f] for f in faces]))
        W = pr.skin() @ self.map
        v, t2 = decimate(V[used], t, 1600)
        weights = transfer(V[used], W[used], v)
        near = nearest(np.array(centres), v[t2].mean(1))
        out = []
        for material in ('top', 'under', 'trim'):
            pick = t2[[classes[i] == material for i in near]]
            if len(pick):
                u, tt = compact(v, pick)
                prim = Prim(material, v[u], tt, weights[u])
                prim.normals = normals(v, t2)[u]
                out.append(prim)
        return out

    # ---- facial hair ---------------------------------------------------------------
    def facial(self):
        head = Surface(*self.head_seen)
        V, tris = self.head_full
        out = {}

        def shell(columns, low, high, thick, rows=6):
            grid_rows = []
            for i in range(rows + 1):
                f = i / rows
                row = []
                for theta in columns:
                    y = low(theta) + (high(theta) - low(theta)) * f
                    d = (math.sin(theta), 0, math.cos(theta))
                    hit, _ = head.toward((0, y, 0.55), d)
                    if hit is None:
                        hit = np.array(head.tree.find_nearest(Vector((math.sin(theta), y, 0.55 + math.cos(theta))))[0])
                    edge = min(f, 1 - f, (theta - columns[0]) / 0.45, (columns[-1] - theta) / 0.45)
                    lift = 0.028 + thick(theta, y) * min(1.0, max(0.0, edge) * 4) ** 0.5
                    row.append(hit + np.array(d) * lift)
                grid_rows.append(row)
            return grid_rows

        def weights(v):
            return transfer(V, self.head_weights, v)

        # beard: chin and jaw up to the sideburns, leaving the lips bare.
        def top(theta):
            a = abs(math.degrees(theta))
            return np.interp(a, [0, 16, 30, 55, 80, 95], [7.39, 7.42, 7.66, 7.72, 7.95, 8.25])

        def bottom(theta):
            a = abs(math.degrees(theta))
            return np.interp(a, [0, 25, 55, 80, 95], [7.14, 7.17, 7.32, 7.6, 7.95])

        columns = [math.radians(a) for a in (-95, -86, -74, -62, -50, -40, -30, -22, -14, -7, 0, 7, 14, 22, 30, 40, 50, 62, 74, 86, 95)]
        rows = shell(columns, bottom, top, lambda th, y: 0.055 + 0.09 * max(0, math.cos(th)) ** 4 * (1 if y < 7.35 else 0.3), 6)
        under = [p * [0.8, 1, 0.55] + [0, -0.04, 0.3] for p in rows[0]]
        beard = outward(*grid([under] + rows), (0, 7.8, 0.3))

        def moustache(lift):
            grid_rows = []
            for i in range(5):
                f = i / 4
                row = []
                for k in range(13):
                    u = k / 6 - 1
                    x = u * 0.34
                    lo, hi = 7.585 - 0.13 * u * u, 7.73 - 0.09 * u * u
                    y = lo + (hi - lo) * f
                    p = head.front(x, y, 0)
                    p[2] += 0.03 + lift * math.sin(math.pi * min(max(f, 0.12), 0.88)) * (1 - u * u) ** 0.5
                    row.append(p)
                grid_rows.append(row)
            return outward(*grid(grid_rows), (0, 7.6, 0))

        mo = moustache(0.085)
        out['moustache'] = [Prim('hair', mo[0], mo[1], weights(mo[0]))]
        full = join(beard, moustache(0.07))
        out['beard'] = [Prim('hair', full[0], full[1], weights(full[0]))]
        return out

    # ---- worn things -------------------------------------------------------------
    def accessories(self):
        out = {}
        head_v, head_t = self.head_full
        head = Surface(head_v, head_t)
        pr, hv, _ = self.proxy('hair_culturalibre_hair_02')
        cover = Surface(*join((head_v, head_t), (hv, tris_of(pr.faces))))

        def on_head(mesh):
            return [Prim('hat', mesh[0], mesh[1], rigid(mesh[0], 'Head'))]

        eyes = self.eyeballs(self.P)
        rims = []
        for centre, _ in eyes:
            z = head.front(centre[0], 8.43, 0)[2] + 0.07
            ring = [np.array([centre[0] + 0.2 * math.cos(a), centre[1] + 0.165 * math.sin(a), z - 0.06 * (math.cos(a) * np.sign(centre[0])) ** 2]) for a in np.linspace(0, 2 * math.pi, 15)[:-1]]
            rims.append(tube(ring, 0.024, 3, closed=True))
        front = head.front(eyes[0][0][0], 8.43, 0)[2] + 0.07
        ex, ey = abs(eyes[0][0][0]), eyes[0][0][1]
        bridge = tube([(-ex + 0.19, ey + 0.04, front), (0, ey + 0.1, front + 0.05), (ex - 0.19, ey + 0.04, front)], 0.022, 4)
        def beside(s, y, z):
            hit, _ = head.toward(np.array([0.0, y, z]), np.array([float(s), 0, 0]))
            return (s * (abs(hit[0]) + 0.05), y, z)

        temples = [tube([(s * (ex + 0.19), ey + 0.04, front - 0.07), beside(s, ey + 0.05, front - 0.3), beside(s, ey + 0.02, 0.62), beside(s, ey - 0.2, 0.3)], 0.022, 4) for s in (-1, 1)]
        g = join(*rims, bridge, *temples)
        out['glasses-round'] = [Prim('glasses', g[0], g[1], rigid(g[0], 'Head'))]

        centre = HAT_CENTRE

        def dome(edge, lift, surface=cover, rows=7, segments=24, fold=0.0, bulge=0.0):
            grid_rows = []
            for i in range(rows + 1):
                f = i / rows
                row = []
                for k in range(segments):
                    theta = 2 * math.pi * k / segments
                    y_edge = edge(theta)
                    e0 = math.atan2(y_edge - centre[1], 0.85)
                    e = e0 + (math.pi / 2 - e0) * f
                    d = np.array([math.cos(e) * math.sin(theta), math.sin(e), math.cos(e) * math.cos(theta)])
                    hit, _ = surface.toward(centre, d)
                    if hit is None:
                        hit = centre + d * 0.85
                    r = max(np.linalg.norm(hit - centre), 0.8)
                    row.append(centre + d * (r + lift + (fold if i <= 1 else 0) + bulge * f))
                grid_rows.append(row)
            # Smooth the radii so hair locks below do not dent the cloth.
            g = np.array(grid_rows)
            radius = np.linalg.norm(g - centre, axis=2)
            for _ in range(3):
                smooth = (radius + np.roll(radius, 1, 1) + np.roll(radius, -1, 1) + np.vstack([radius[:1], radius[:-1]]) + np.vstack([radius[1:], radius[-1:]])) / 5
                radius = np.maximum(smooth, radius - 0.04)
            g = centre + (g - centre) / np.linalg.norm(g - centre, axis=2, keepdims=True) * radius[:, :, None]
            return outward(*grid(list(g), closed=True), centre), g

        front_back = lambda front, back: lambda theta: back + (front - back) * (0.5 + 0.5 * math.cos(theta))
        crown, g = dome(front_back(8.74, 8.2), 0.15, head, rows=6, segments=22)
        edge = [g[0][k % 22] for k in range(-4, 5)]
        brim = []
        for f in (0.0, 0.55, 1.0):
            brim.append([p + np.array([0, -0.06 * f, 0.72 * f * math.sqrt(max(0, 1 - (abs(k - 4) / 4.6) ** 2))]) for k, p in enumerate(edge)])
        brim = grid(brim)
        under = (brim[0] - [0, 0.05, 0], brim[1][:, ::-1])
        button = tube([g[-1][0], g[-1][0] + [0, 0.07, 0]], 0.09, 6)
        out['hat-cap'] = on_head(join(crown, brim, under, button))

        beanie, g = dome(front_back(8.68, 7.95), 0.18, head, rows=5, segments=18, fold=0.1, bulge=0.14)
        out['hat-beanie'] = on_head(join(beanie, tube(g[0], 0.075, 4, closed=True)))

        def lathe(profile, at, tilt, segments=20):
            rows = [[np.array(at) + [r * math.cos(a), y, 1.22 * r * math.sin(a) - y * tilt] for a in np.linspace(0, 2 * math.pi, segments + 1)[:-1]] for r, y in profile]
            v, t = grid(rows, closed=True)
            return outward(v, t, np.array(at) + [0, 0.3, 0])

        at = np.array([0.0, 8.72, 0.48])
        fez = lathe([(0.8, 0.07), (0.94, 0.0), (0.88, 0.45), (0.77, 0.92), (0.71, 1.06), (0.57, 1.14), (0.001, 1.17)], at, 0.2)
        tassel = tube([at + [0, 1.06, -0.21], at + [0.35, 1.08, -0.3], at + [0.68, 0.88, -0.28], at + [0.82, 0.45, -0.15]], 0.028, 4)
        end = tube([at + [0.82, 0.45, -0.15], at + [0.85, 0.18, -0.1]], 0.08, 5)
        out['hat-fez'] = on_head(join(fez, tassel, end))

        turban, g = dome(front_back(8.74, 8.1), 0.14, head, rows=5, segments=22, bulge=0.28)
        bands = []
        for k, (lean, height, grow) in enumerate(((0.32, 1, 1.0), (-0.32, 1, 1.02), (0.12, 2, 1.0), (-0.1, 3, 0.96))):
            ring = []
            for j in range(22):
                theta = 2 * math.pi * j / 22
                row = height + lean * 2.2 * math.sin(theta)
                lo = int(max(0, min(row, 4)))
                f = max(0.0, min(row - lo, 1.0))
                p = g[lo][j] * (1 - f) + g[lo + 1][j] * f
                ring.append(centre + (p - centre) * grow)
            bands.append(tube(ring, 0.15, 5, closed=True))
        out['turban'] = [Prim('turban', *join(turban, *bands), rigid(join(turban, *bands)[0], 'Head'))]

        # Hood: an egg around the head open at the face, falling onto the shoulders.
        def hood_mesh(colour_material):
            rows = []
            knots = [0, 0.06, 0.14, 0.25, 0.5, 0.68, 0.82, 1]
            for i in range(14):
                f = i / 13
                y = 9.72 - 3.2 * f
                width = np.interp(f, knots, [0.05, 0.62, 0.92, 1.08, 1.12, 0.98, 1.4, 1.85])
                depth = np.interp(f, knots, [0.05, 0.72, 1.1, 1.3, 1.34, 1.1, 1.05, 1.2])
                gap = np.interp(f, knots, [0, 8, 30, 50, 56, 42, 14, 4])
                rows.append([np.array([width * math.sin(a), y - 0.25 * max(0, f - 0.8) * 5 * math.cos(a) ** 2, 0.4 + depth * math.cos(a)]) for a in np.linspace(math.radians(gap), math.radians(360 - gap), 25)])
            v, t = grid(rows)
            v, t = outward(v, t, (0, 8, 0.3))
            w = rigid(v, 'Head')
            low = np.clip((v[:, 1] - 6.8) / 1.0, 0, 1)[:, None]
            w = w * low + rigid(v, 'spine_03') * (1 - low)
            return Prim(colour_material, v, t, w)

        out['hood'] = [hood_mesh('hood')]

        # bandana over nose and mouth, knotted behind.
        columns = [math.radians(a) for a in np.linspace(-105, 105, 23)]
        chin = head.front(0, 7.3, 0)[2]
        rows = []
        for i in range(8):
            f = i / 7
            row = []
            for theta in columns:
                side = abs(theta) / math.radians(105)
                low = 6.55 + 1.2 * side ** 0.8
                y = low + (7.98 + 0.05 * side - low) * f
                d = np.array([math.sin(theta), 0, math.cos(theta)])
                hit, _ = head.toward((0, max(y, 7.2), 0.55), d)
                p = (hit if hit is not None else np.array([0, y, 0.55]) + d) + d * (0.07 + 0.1 * max(0, math.cos(theta)) ** 8 * (y > 7.6))
                p[1] = y
                if y < 7.3:
                    p[2] = max(p[2], 0.55 + (chin - 0.55) * math.cos(theta) ** 2 - (7.3 - y) * 0.45)
                row.append(p)
            rows.append(row)
        mask = outward(*grid(rows), (0, 7.6, 0.4))
        back = [head.toward((0, 7.98, 0.55), (math.sin(a), 0, math.cos(a)))[0] for a in np.linspace(math.radians(105), math.radians(255), 9)]
        band = tube([p + (p - [0, 7.98, 0.55]) * 0.06 for p in back if p is not None], 0.07, 5)
        m = join(mask, band)
        out['bandana'] = [Prim('bandana', m[0], m[1], rigid(m[0], 'Head'))]
        return out

    def robe(self):
        sweat = self.top_mesh
        v, t, w = sweat
        wide = v + normals(v, t) * 0.16
        names = np.array(BONES)[w.argmax(1)]
        torso = np.array([n.split('_')[0] not in ('upperarm', 'lowerarm', 'hand') for n in names])
        waist = 3.0
        upper, kept = clip_below(wide, t, lambda p: waist if torso[nearest(wide, [p])[0]] else -100.0)
        uw = transfer(wide, w, upper)
        ut = torso[nearest(wide, upper)]
        # The skirt hangs from the cut edge itself, so there is no overlap and no seam.
        loop = max((l for l in boundary_loops(kept) if abs(upper[l, 1].mean() - waist) < 0.05), key=len)
        ring = upper[loop]
        mid = (ring[:, 2].max() + ring[:, 2].min()) / 2
        trousers = self.trousers_mesh[0]
        ankle = self.joints['foot_l'][1] + 0.35
        rows = [ring]
        for y in [2.5, 2.0] + list(np.linspace(1.4, ankle, 10)):
            f = (waist - y) / (waist - ankle)
            slab = trousers[np.abs(trousers[:, 1] - min(y, 1.6)) < 0.7]
            cover_x = np.abs(slab[:, 0]).max() + 0.2
            cover_z = np.abs(slab[:, 2] - mid).max() + 0.15
            row = []
            for p in ring:
                a = math.atan2(p[0], p[2] - mid)
                top = math.hypot(p[0], p[2] - mid)
                hem = math.hypot(2.25 * math.sin(a), 1.6 * math.cos(a) * (1 + 0.04 * math.sin(9 * a)))
                r = top + (hem - top) * f ** 0.55
                if y > -1.5:
                    r = max(r, (top + (1 / math.hypot(math.sin(a) / cover_x, math.cos(a) / cover_z) - top) * min(1.0, f * 3)))
                row.append(np.array([r * math.sin(a), y, mid * (1 - f) + 0.05 * f + r * math.cos(a)]))
            rows.append(np.array(row))
        sv, st = outward(*grid(rows, closed=True), (0, -3, 0))
        sw = np.zeros((len(sv), len(BONES)))
        knee = self.joints['calf_l'][1]
        trunk_v, trunk_w = upper[ut], uw[ut]
        for i, p in enumerate(sv):
            if p[1] > 1.6:
                sw[i] = trunk_w[nearest(trunk_v, [p])[0]]
                continue
            hips = float(np.clip((p[1] + 2.2) / 3.0, 0.12, 1))
            bend = float(np.clip((knee + 0.8 - p[1]) / 1.6, 0, 0.75))
            left = float(np.clip(0.5 + p[0] / 1.6, 0, 1))
            for side, k in (('l', left), ('r', 1 - left)):
                sw[i, B[f'thigh_{side}']] += (1 - hips) * (1 - bend) * k
                sw[i, B[f'calf_{side}']] += (1 - hips) * bend * k
            sw[i, B['pelvis']] += hips
        verts, tris = join((upper, kept), (sv, st))
        return [Prim('robe', verts, tris, np.concatenate([uw, sw]))]

    def build(self):
        parts = {'body': [self.body(), *self.face()]}
        parts['shoes'] = [self.shoes()]
        parts['trousers'] = [self.trousers()]
        for key, prims in self.outfits().items():
            parts[f'outfit-{key}'] = prims
        parts['hair-short'] = [self.hair('hair_culturalibre_hair_02', 1000, 0.04, sideburn=8.45, scalp=True)]
        parts['hair-wavy'] = [self.hair('hair_culturalibre_hair_05', 1200, 0.01, scalp=True)]
        parts['hair-swept'] = [self.hair('hair_short04', 900, 0.035, sideburn=8.3)]
        parts['hair-long'] = [self.hair('hair_culturalibre_hair_01', 1300, 0.02, scalp=True, length=7.4)]
        parts.update(self.facial())
        parts.update(self.accessories())
        parts['robe'] = self.robe()
        return parts


