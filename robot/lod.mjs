// node robot/lod.mjs — robot-mesh.js(원본) → src/robot-geo.js: 꼭짓점 정리 · 법선 미리 계산 · 두 단계(0 선명 / 1 가벼움)
import { MeshoptSimplifier as S } from 'meshoptimizer'; import * as THREE from 'three'; import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'; import { deflateSync } from 'zlib'; import { writeFileSync } from 'fs'; import { MESH, BIN } from './robot-mesh.js'; import { inflateSync } from 'zlib';
await S.ready; const raw = inflateSync(Buffer.from(BIN, 'base64')), src = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), out = [], parts = {}, sum = [0, 0, 0]; let len = 0;
const put = (a, al) => { while (len % al) { out.push(Buffer.alloc(1)); len++; } const o = len; out.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); len += a.byteLength; return o; }, cnt = id => MESH.inst.filter(i => i[0] === id).length;
const delta = (a, n) => { const o = a.slice(); for (let i = 0; i < n; i++) for (let j = 0, k = i * (a.length / n); j < a.length / n; j++, k++) o[k] = j ? a[j * n + i] - a[(j - 1) * n + i] : a[i]; return o; }; // 성분별로 모아 차이만 저장 → 압축이 잘 됨
const LEVEL = [[.4, .02, ['ErrorAbsolute']], [1.8, 0, ['ErrorAbsolute', 'Prune']]]; // [허용 오차 LDU(0.4mm), 목표, 방식]
for (const id in MESH.parts) parts[id] = MESH.parts[id].map(([c, a, n, i, m]) => {
  const p = Float32Array.from(new Int16Array(src, a, n * 3), v => v / 100), ix = Uint32Array.from(new Uint16Array(src, i, m)); sum[2] += m / 3 * cnt(id);
  return [c, ...LEVEL.map(([err, t, f], L) => {
    const [r] = S.simplify(ix, p, 3, Math.floor(m * t / 3) * 3, err, f), g = new THREE.BufferGeometry(); if (!r.length) return 0; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(r, 1)); const q = toCreasedNormals(g, L ? .8 : .6), P = q.attributes.position.array, N = q.attributes.normal.array, map = new Map(), pos = [], nor = [], idx = [];
    for (let k = 0; k < P.length; k += 3) { const v = [0, 1, 2].map(j => Math.round(P[k + j] * 100)), w = [0, 1, 2].map(j => Math.round((N[k + j] || 0) * 42) * 3), key = v + '|' + w; let e = map.get(key); if (e === undefined) { map.set(key, e = pos.length / 3); pos.push(...v); nor.push(...w); } idx.push(e); }
    sum[L] += idx.length / 3 * cnt(id); return [put(delta(Int16Array.from(pos), 3), 2), put(delta(Int8Array.from(nor), 3), 1), pos.length / 3, put(delta(Uint16Array.from(idx), 1), 2), idx.length];
  })];
});
const z = deflateSync(Buffer.concat(out), { level: 9 }).toString('base64'); writeFileSync('src/robot-geo.js', '// 자동 생성: robot/lod.mjs — LDraw.org Parts Library (CC BY 4.0) 부품으로 조립한 미니토마스 기본 주행 로봇\nexport const MESH = ' + JSON.stringify({ col: MESH.col, parts, inst: MESH.inst }) + ';\nexport const BIN = "' + z + '";\n');
console.log('삼각형 원본', sum[2], '→ 선명', sum[0], '· 가벼움', sum[1], '/', z.length >> 10, 'KB');
