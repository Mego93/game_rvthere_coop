# Minimal GLB reader and writer for the character build.
import json
import struct

import numpy as np

DTYPES = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    with open(path, 'rb') as f:
        raw = f.read()
    size = struct.unpack('<I', raw[12:16])[0]
    doc = json.loads(raw[20:20 + size])
    binary = raw[28 + size:]

    def accessor(i):
        a = doc['accessors'][i]
        view = doc['bufferViews'][a['bufferView']]
        width = WIDTHS[a['type']]
        dtype = np.dtype(DTYPES[a['componentType']])
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = view.get('byteStride', width * dtype.itemsize)
        rows = [np.frombuffer(binary, dtype, width, start + k * stride) for k in range(a['count'])]
        out = np.array(rows)
        if a.get('normalized'):
            out = out / {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[a['componentType']]
        return out

    return doc, accessor


class Writer:
    def __init__(self):
        self.doc = {'asset': {'version': '2.0', 'generator': 'buildCharacters.py'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'accessors': [], 'bufferViews': []}
        self.binary = bytearray()

    def accessor(self, array, kind, component, *, normalized=False, target=None, bounds=False):
        data = np.ascontiguousarray(array, dtype=DTYPES[component])
        while len(self.binary) % 4:
            self.binary.append(0)
        view = {'buffer': 0, 'byteOffset': len(self.binary), 'byteLength': data.nbytes}
        if target:
            view['target'] = target
        self.binary += data.tobytes()
        self.doc['bufferViews'].append(view)
        a = {'bufferView': len(self.doc['bufferViews']) - 1, 'componentType': component, 'count': len(data), 'type': kind}
        if normalized:
            a['normalized'] = True
        if bounds:
            flat = data.reshape(len(data), -1)
            a['min'] = [float(v) for v in flat.min(0)]
            a['max'] = [float(v) for v in flat.max(0)]
        self.doc['accessors'].append(a)
        return len(self.doc['accessors']) - 1

    def node(self, **node):
        self.doc['nodes'].append(node)
        return len(self.doc['nodes']) - 1

    def save(self, path):
        while len(self.binary) % 4:
            self.binary.append(0)
        self.doc['buffers'] = [{'byteLength': len(self.binary)}]
        text = json.dumps(self.doc, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        total = 28 + len(text) + len(self.binary)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, total))
            f.write(struct.pack('<I4s', len(text), b'JSON') + text)
            f.write(struct.pack('<I4s', len(self.binary), b'BIN\0') + bytes(self.binary))
