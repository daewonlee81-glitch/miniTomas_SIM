# 미니토마스 기본 주행 로봇: 레고 규격 부품 조립 → miniTomas_Robot.mpd + 시뮬레이터용 모형(robot.bin.json)
# 좌표 LDU(1스터드 구멍 간격 20 = 8mm), x 오른쪽, y 아래(바닥 0), z 뒤쪽(+). 검사: 핀마다 구멍 2개 이상에 끼워졌는지, 전체가 이어졌는지, 부품 수
import sys, json, base64, zlib, collections, numpy as np
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); import ldraw_lib as ld
X, Y, Z = np.eye(3); C = lambda a, b, c: np.array([a, b, c]).T   # 부품의 x·y·z 축이 향할 곳
I = C(X, Y, Z); P = []; step = [0]
def add(id, pos, R=I, col=None, g='body'): 
    assert abs(np.linalg.det(R) - 1) < 1e-6, (id, 'det'); P.append(dict(id=id, p=np.array(pos, float), R=R, c=col if col is not None else D[id], g=g, s=step[0]))
D = collections.defaultdict(lambda: 71); D.update({k: v.get('dcs', {}).get('45544-1', v.get('dc', 71)) for k, v in ld.D['index']['parts'].items()})
def nx(): step[0] += 1
AX = C(X, Y, Z)                      # 핀·축: 부품 길이가 x 방향
AY = C(Y, -X, Z); AZ = C(Z, Y, -X)   # 핀·축을 세로(y) · 앞뒤(z)로
BX_Y = C(-Z, Y, X)                   # 빔: 길이 x, 구멍 세로(y)
BX_Z = C(Y, Z, X)                    # 빔: 길이 x, 구멍 앞뒤(z)
BY_X = C(-Z, X, -Y) if np.linalg.det(C(-Z, X, -Y)) > 0 else C(Z, X, -Y)  # 빔: 길이 y, 구멍 x
BZ_X = C(-Y, X, Z) if np.linalg.det(C(-Y, X, Z)) > 0 else C(Y, X, Z)     # 빔: 길이 z, 구멍 x
pin2 = lambda p, R: add('2780', p, R); pin3 = lambda p, R: add('6558', p, R)
LR = (-1, 1)
# 1 모터 두 개 + 가로 빔
nx()
for s in LR: add('99499', (150 * s, -70, 0), C(Y, -s * Z if np.linalg.det(C(Y, -s * Z, -s * X)) > 0 else s * Z, -s * X), 71, 'motor')
for z in (-20, 20):
    add('32278', (0, -110, z), BX_Y)
    for x in (-140, -20, 20, 140): pin2((x, -100, z), AY)
# 2 가운데 틀
nx(); add('64178', (0, -130, 0))
for x in (-40, 40):
    for z in (-20, 20): pin2((x, -120, z), AY)
# L 빔: corner 에서 long 방향으로 5칸, short 방향으로 3칸, 구멍 축 x
def L(corner, long, short):
    n = X if np.linalg.det(C(short, X, -long)) > 0 else -X
    # 부품: 긴 쪽 z 0..80, 짧은 쪽은 z=80 에서 x 0..40 → 꺾인 곳이 z=80
    R = C(short, n, -long); add('32526', np.array(corner) + 80 * long, R)
# 3 뒤쪽 다리 + 볼 캐스터
nx()
add('64179', (0, -70, 120))
for s in LR:
    L((60 * s, -70, 80), -Y, Z); add('32523', (60 * s, -130, 40), BZ_X)
    L((80 * s, -130, 80), -Z, Y)
    for z in (80, 120): pin2((50 * s, -70, z), AX)
    pin3((60 * s, -130, 40), AX); pin3((60 * s, -130, 80), AX)
nx()
add('92911', (0, -30, 160), C(X, Z, -Y)); add('99948', (0, -30, 160), I, 383)
for x in (-20, 20): pin2((x, -70, 170), AZ)
# 4 앞쪽 다리 + 범퍼
nx()
for s in LR:
    L((60 * s, -130, -100), Y, Z)
    for z in (-80, -100): pin2((50 * s, -130, z), AX)
for y in (-90, -50): add('44294', (0, y, -100), AX)
RB = C(X, Y, Z)
CB = I
for x in (-20, 20): add("32184", (x, -70, -100), CB)
add('41239', (0, -70, -120), BX_Z)
for x in (-20, 20): pin2((x, -70, -110), AZ)
# 라인 센서 자리
add('6536', (0, -50, -100), C(X, Z, -Y))
# 5 범퍼 팔
nx()
for s in LR:
    add('6536', (60 * s, -70, -140), C(s * Y, -s * X, Z), 71); pin2((40 * s, -70, -130), AZ)
    add('43093', (60 * s, -60, -140), AY); add('6629', (60 * s, -50, -140), C(Z, Y if s < 0 else -Y, s * X) if np.linalg.det(C(Z, Y if s < 0 else -Y, s * X)) > 0 else C(Z, -Y if s < 0 else Y, s * X), 0, 'armR' if s > 0 else 'armL')
# 6 기둥 · 윗판
nx()
for s in LR:
    add('32523', (80 * s, -110, -100), BY_X)
    for z in (-100, 80): add('32524', (100 * s, -170, z), BY_X)
    for y in (-130, -110): pin3((80 * s, y, -100), AX) if y == -110 else pin2((90 * s, y, -100), AX)
    for y in (-130, -110): pin2((90 * s, y, 80), AX) if y == -110 else None
    pin2((70 * s, -90, 80), AX) 
    add('32525', (80 * s, -210, 0), BZ_X)
    for z in (-100, 80): pin2((90 * s, -210, z), AX)
nx(); add('64179', (0, -210, 0), C(Z, Y, -X))
for s in LR:
    for z in (-20, 20): pin2((70 * s, -210, z), AX)
# 7 초음파 센서 자리
nx()
for y in (-150, -190): add('3708', (0, y, -100), AX)
for x in (-20, 20): add('32184', (x, -170, -100), CB); pin2((x, -170, -110), AZ)
add('32316', (0, -170, -120), BX_Z)
# 8 바퀴
nx()
for s in LR:
    g = 'wheelR' if s > 0 else 'wheelL'; W = C(Z, Y, -X) if s > 0 else C(-Z, Y, X)
    add('56908', (190 * s, -70, 0), W, None, g); add('41897', (190 * s, -70, 0), W, None, g); add('32073', (170 * s, -70, 0), AX, None, g); add('32123b', (155 * s, -70, 0), W, None, g)

# ── 검사 ──
conn = ld.D['conn']; conn['99499'] = [dict(t='pinhole', p=[a * 20, b, c], d=[1, 0, 0]) for a in (-1, 1) for b in (-20, 20) for c in (10, 130)] + [dict(t='axlehole', p=[0, 0, z], d=[0, 0, 1]) for z in (10, 30)]
def fix(id, q):  # 연결점은 구멍 가운데 기준
    return q
holes = []
for i, a in enumerate(P):
    for h in conn.get(a['id'], []):
        if 'hole' in h['t']: holes.append((i, h['t'], a['R'] @ h['p'] + a['p'], a['R'] @ h['d']))
LEN = {'2780': 2, '6558': 3, '43093': 2, '44294': 7, '3708': 12, '32073': 5}; bad = 0; G = collections.defaultdict(set)
for i, a in enumerate(P):
    n = LEN.get(a['id']); 
    if not n: continue
    ax = a['R'][:, 0]; hit = {}
    for j, t, p, d in holes:
        q = p - a['p']; u = q @ ax
        if abs(abs(d @ ax) - 1) < 1e-3 and np.linalg.norm(q - u * ax) < 1.5 and abs(u) <= n * 10: hit[j] = P[j]['id']
    if len(hit) < 2: bad += 1; print('연결 부족', a['id'], a['p'], hit)
    for j in hit: G[i].add(j); G[j].add(i)
b = [i for i, a in enumerate(P) if a['id'] == '99948'][0]; G[b].add(b - 1); G[b - 1].add(b)
for i, a in enumerate(P):
    if a['id'] in ('41897',): G[i].add(i - 1); G[i - 1].add(i)
seen, st = {0}, [0]
while st:
    for j in G[st.pop()] - seen: seen.add(j); st.append(j)
for i in set(range(len(P))) - seen: bad += 1; print('떨어진 부품', P[i]['id'], P[i]['p'])
cnt = collections.Counter(a['id'] for a in P); kit = ld.D['index']['parts']
for k, n in sorted(cnt.items()):
    have = 4 if k == '99499' else kit[k]['sets'].get('45544-1', 0)
    if n > have: bad += 1; print('부품 부족', k, n, '/', have)
# 겹침: 삼각형 대신 부품 안쪽 점(빔 구멍 사이 중심) 상자로 확인
def occ(a):
    lo, hi = ld.bbox(a['id'] + '.dat'); return lo, hi
Q = [(i, a) for i, a in enumerate(P) if a['id'] not in LEN and a['id'] not in ('99948', '41897', '32123b')]
def solid(a):
    r = []
    if a['id'] == '99499': r = [(x, y, z) for x in (-20, 0, 20) for y in (-20, 0, 20) for z in range(10, 140, 20)]
    else: r = [tuple(h['p']) for h in conn.get(a['id'], []) if 'hole' in h['t']]
    return [a['R'] @ np.array(p, float) + a['p'] for p in r]
S = [(i, a, np.array(solid(a))) for i, a in Q if len(solid(a))]
for x in range(len(S)):
    for y in range(x):
        A, Bm = S[x][2], S[y][2]; d = np.abs(A[:, None] - Bm[None]).max(2).min()
        if d < 17 and not {S[x][1]['g'][:5], S[y][1]['g'][:5]} == {'wheel'}: bad += 1; print('겹침', S[x][1]['id'], S[x][1]['p'], S[y][1]['id'], S[y][1]['p'], d)
print('부품', len(P), '문제', bad)
json.dump([dict(id=a['id'], p=a['p'].tolist(), R=a['R'].tolist(), c=int(a['c']), g=a['g'], s=a['s']) for a in P], open('parts.json', 'w'))
