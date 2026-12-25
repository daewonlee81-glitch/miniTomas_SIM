# parts.json → miniTomas_Robot.mpd (LDraw) + ../src/robot-mesh.js (시뮬레이터용)
import json, zlib, base64, numpy as np, collections, re, ldraw_lib as ld
P = json.load(open('parts.json')); COL = {}
for l in ld.B['ldconfig.ldr'].splitlines():
    m = re.search(r'!COLOUR (\S+)\s+CODE\s+(\d+)\s+VALUE\s+#(\w+)', l)
    if m: COL[int(m[2])] = int(m[3], 16)
def tris(n, M=np.eye(4), col=16, inv=False, out=None, depth=0):
    out = [] if out is None else out; ccw = True; nxt = False; flip = inv ^ (np.linalg.det(M[:3, :3]) < 0)
    for l in ld.src(n).splitlines():
        q = l.split()
        if not q: continue
        if q[0] == '0':
            if len(q) > 1 and q[1] == 'BFC':
                if 'CW' in q: ccw = False
                if 'CCW' in q: ccw = True
                if 'INVERTNEXT' in q: nxt = True
            continue
        c = int(q[1], 0) if q[1].isdigit() else 16
        if c == 16: c = col
        if q[0] == '1':
            v = list(map(float, q[2:14])); m = np.array([[v[3], v[4], v[5], v[0]], [v[6], v[7], v[8], v[1]], [v[9], v[10], v[11], v[2]], [0, 0, 0, 1]])
            tris(' '.join(q[14:]), M @ m, c, inv ^ nxt, out, depth + 1); nxt = False
        elif q[0] in '34':
            k = int(q[0]); V = [(M @ np.array([*map(float, q[2 + 3 * i:5 + 3 * i]), 1]))[:3] for i in range(k)]
            if ccw == flip: V = V[::-1]
            for t in ([0, 1, 2],) if k == 3 else ([0, 1, 2], [0, 2, 3]): out.append((c, V[t[0]], V[t[1]], V[t[2]]))
    return out
parts, buf, total = {}, bytearray(), 0
for id in sorted({a['id'] for a in P}):
    G = collections.defaultdict(list)
    for c, *t in tris(id + '.dat'): G[c].append(t)
    parts[id] = []
    for c, T in G.items():
        A = np.round(np.array(T).reshape(-1, 3) * 100).astype('<i2'); u, ix = np.unique(A, axis=0, return_inverse=True); ix = ix.reshape(-1, 3); ix = ix[(ix[:, 0] != ix[:, 1]) & (ix[:, 1] != ix[:, 2]) & (ix[:, 0] != ix[:, 2])]
        while len(buf) % 4: buf += b'\0'
        a = len(buf); buf += u.tobytes(); 
        while len(buf) % 4: buf += b'\0'
        b = len(buf); buf += ix.astype('<u2').tobytes(); parts[id].append([c, a, len(u), b, ix.size]); total += len(ix) * sum(p['id'] == id for p in P)
inst = [[a['id'], a['c'], a['g'], a['s'], *a['p'], *np.array(a['R']).reshape(-1).round(4).tolist()] for a in P]
cs = {a['c'] for a in P} | {g[0] for v in parts.values() for g in v}
z = base64.b64encode(zlib.compress(bytes(buf), 9)).decode()
open('../src/robot-mesh.js', 'w').write('// 자동 생성: robot/export.py — LDraw.org Parts Library (CC BY 4.0) 부품으로 조립한 미니토마스 기본 주행 로봇\nexport const MESH = ' + json.dumps(dict(col={c: '#%06x' % COL.get(c, 0x888888) for c in cs if c != 16}, parts=parts, inst=inst), separators=(',', ':')) + ';\nexport const BIN = "' + z + '";\n')
print('삼각형', total, 'KB', len(z) // 1024, '색', {c: '#%06x' % COL.get(c, 0) for c in cs})
f = lambda v: ('%.4f' % v).rstrip('0').rstrip('.') if abs(v) > 1e-9 else '0'
o = ['0 FILE miniTomas_Robot.ldr', '0 miniTomas Robot (RoboMakers)', '0 Name: miniTomas_Robot.ldr', '0 Author: RoboMakers', '0 // 보드·배터리·센서는 레고 규격 부품이 아니어서 이 도면에는 없음']
s = 1
for a in P:
    if a['s'] != s: o.append('0 STEP'); s = a['s']
    o.append(' '.join(['1', str(a['c']), *map(f, a['p']), *map(f, np.array(a['R']).reshape(-1)), a['id'] + '.dat']))
o.append('0 STEP')
for k, v in json.load(open('motor_parts.json')).items(): o += ['0 FILE ' + re.sub(r'^(parts|p)/', '', k).replace('/', '\\'), v.strip(), '0 NOFILE']
open('miniTomas_Robot.mpd', 'w').write('\n'.join(o) + '\n')
c = collections.Counter(a['id'] for a in P); print(len(P), '개', len(c), '종')
