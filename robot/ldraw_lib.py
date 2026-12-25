# LDraw 부품 읽기 — 로보메이커스 캐드의 data.js 부품 + LDraw.org 의 99499(라지 모터, motor_parts.json)
import os
CAD = os.environ.get('CAD', '/home/claude/daewonlee81-glitch/mindstorms-cad')
import json,numpy as np
s=open(CAD + '/data.js',encoding='utf8').read(); D=json.loads(s[s.index('{'):s.rindex('}')+1]); B={k.lower():v for k,v in D['bundle'].items()}; B.update(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'motor_parts.json'))))
def src(n):
    n=n.lower().replace('\\','/')
    for p in ('parts/','p/',''):
        if p+n in B: return B[p+n]
    raise KeyError(n)
def walk(n,M=np.eye(4),path=''):
    for l in src(n).splitlines():
        q=l.split()
        if not q: continue
        if q[0]=='1':
            v=list(map(float,q[2:14])); m=np.array([[v[3],v[4],v[5],v[0]],[v[6],v[7],v[8],v[1]],[v[9],v[10],v[11],v[2]],[0,0,0,1]]); c=' '.join(q[14:]); yield ('ref',c,M@m); yield from walk(c,M@m)
        elif q[0] in '34': yield ('f',q[1],[(M@np.array([*map(float,q[2+3*i:5+3*i]),1]))[:3] for i in range(int(q[0]))])
def bbox(n):
    P=np.array([p for t in walk(n) if t[0]=='f' for p in t[2]]); return P.min(0).round(1),P.max(0).round(1)
