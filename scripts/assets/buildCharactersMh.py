# Reader for the MakeHuman CC0 data as packaged in the npm package ara3d-data (gzip "MHP1": JSON header, then typed arrays).
import gzip
import json
import struct

import numpy as np

TYPES = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint8Array': 'u1', 'Uint16Array': '<u2'}


class Data:
    def __init__(self, root):
        self.root = root
        meta, arrays = self.load('base.pack')
        self.meta = meta['meta']
        self.arrays = arrays
        self.positions = arrays['positions'].reshape(-1, 3).astype(np.float64)
        self.bones = [b['name'] for b in self.meta['bones']]
        off = arrays['wOff']
        self.weights = np.zeros((len(off) - 1, len(self.bones)))
        for i in range(len(off) - 1):
            for k in range(int(off[i]), int(off[i + 1])):
                self.weights[i, int(arrays['wBone'][k])] += arrays['wVal'][k]
        self._targets = None

    def load(self, name):
        with open(f'{self.root}/{name}', 'rb') as f:
            raw = gzip.decompress(f.read())
        assert raw[:4] == b'MHP1', name
        size = struct.unpack('<I', raw[4:8])[0]
        head = json.loads(raw[8:8 + size])
        start = (8 + size + 3) // 4 * 4
        arrays = {a['name']: np.frombuffer(raw, TYPES[a['type']], a['length'], start + a['offset']) for a in head['arrays']}
        return head, arrays

    # Targets are sparse vertex offsets; indices and quantised coordinates are both delta-encoded.
    def target(self, name):
        if self._targets is None:
            head, arrays = self.load('targets.pack')
            self._targets = head['meta']['targets'], arrays
        table, a = self._targets
        start, count, scale = table[name]
        index = np.cumsum(a['idx'][start:start + count].astype(np.int64))
        out = np.zeros_like(self.positions)
        for c, axis in enumerate('xyz'):
            lo = a[axis + 'lo'][start:start + count].astype(np.uint16)
            hi = a[axis + 'hi'][start:start + count].astype(np.uint16)
            out[index, c] = np.cumsum((lo | (hi << 8)).view(np.int16).astype(np.int64)) * scale
        return out

    def shape(self, weights):
        out = self.positions.copy()
        for name, w in weights.items():
            out += self.target(name) * w
        return out

    def joints(self, positions):
        return {k: positions[np.array(v)].mean(0) for k, v in self.meta['joints'].items()}


class Proxy:
    def __init__(self, data, name):
        head, a = data.load(f'proxies/{name}.pack')
        self.data = data
        self.meta = head['meta']
        self.refs = a['refs'].reshape(-1, 3).astype(int)
        self.w = a['weights'].reshape(-1, 3).astype(np.float64)
        self.off = a['offsets'].reshape(-1, 3).astype(np.float64)
        self.faces, self.face_uvs = [], []
        uvs = a['uvs'].reshape(-1, 2)
        at = 0
        for size in map(int, a['faceSizes']):
            self.faces.append([int(v) for v in a['faceVerts'][at:at + size]])
            self.face_uvs.append(uvs[a['faceUVs'][at:at + size].astype(int)])
            at += size

    def verts(self, positions):
        scale = np.array([abs(positions[a, i] - positions[b, i]) / d for i, (a, b, d) in enumerate(self.meta['scale'])])
        return (positions[self.refs] * self.w[:, :, None]).sum(1) + self.off * scale

    def skin(self):
        w = (self.data.weights[self.refs] * self.w[:, :, None].clip(0)).sum(1)
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)

    def components(self):
        parent = list(range(len(self.refs)))

        def find(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        for face in self.faces:
            for v in face[1:]:
                parent[find(v)] = find(face[0])
        groups = {}
        for i, face in enumerate(self.faces):
            groups.setdefault(find(face[0]), []).append(i)
        return sorted(groups.values(), key=len, reverse=True)
