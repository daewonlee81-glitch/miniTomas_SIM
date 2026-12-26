// fall.js — 판에서 떨어지는 장면에만 쓰는 작은 강체 계산(물체 하나, cm · 초). 주행 · 채점에는 쓰지 않음
import { Vector3 as V, Quaternion as Q } from 'three';
const H = 1 / 480, G = 981, t1 = new V(), t2 = new V(), t3 = new V();
/* 받치는 것: 판 · 기둥은 네모 {x,z,h,w,d,y0,y1}, 스모 경기장은 원통 {r,y0,y1}, 맨 아래는 바닥 */
export function solids(w, floor) {
  if (w.ring) return { floor, list: [{ r: w.ring, y0: floor, y1: 0 }] }; const list = [];
  for (const [a, b] of w.boards || []) { list.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, h: Math.atan2(b[0] - a[0], -(b[1] - a[1])), w: w.bw, d: Math.hypot(b[0] - a[0], b[1] - a[1]) + w.bw, y0: -2, y1: 0 }); for (const p of [a, b]) list.push({ x: p[0], z: p[1], h: 0, w: 6, d: 6, y0: floor, y1: -2 }); }
  return { floor, list };
}
const inside = (b, p) => { if (p.y >= b.y1 || p.y <= b.y0) return false; if (b.r) return Math.hypot(p.x, p.z) < b.r; const c = Math.cos(b.h), s = Math.sin(b.h), x = p.x - b.x, z = p.z - b.z; return Math.abs(x * c + z * s) < b.w / 2 && Math.abs(-x * s + z * c) < b.d / 2; };
// 점이 물체 안에 들어갔으면 가장 가까운 바깥쪽 [방향, 깊이]. 겹쳐 놓인 판의 속으로는 밀어내지 않음
function push(S, p) {
  if (p.y < S.floor) return [new V(0, 1, 0), S.floor - p.y]; let best = null;
  for (const b of S.list) { if (!inside(b, p)) continue; const o = [[new V(0, 1, 0), b.y1 - p.y], [new V(0, -1, 0), p.y - b.y0]];
    if (b.r) { const l = Math.hypot(p.x, p.z) || 1; o.push([new V(p.x / l, 0, p.z / l), b.r - l]); } else { const c = Math.cos(b.h), s = Math.sin(b.h), x = p.x - b.x, z = p.z - b.z, u = x * c + z * s, v = -x * s + z * c, su = Math.sign(u) || 1, sv = Math.sign(v) || 1; o.push([new V(c * su, 0, s * su), b.w / 2 - Math.abs(u)], [new V(-s * sv, 0, c * sv), b.d / 2 - Math.abs(v)]); }
    for (const [n, d] of o) if ((!best || d < best[1]) && !S.list.some(q => q !== b && inside(q, t1.copy(p).addScaledVector(n, d + .02)))) best = [n, d]; }
  return best;
}
/* 모양: [x, y, z, 종류] 점들. 종류 0 몸통 · 1 왼쪽 바퀴 · 2 오른쪽 바퀴 · 3 뒤쪽 볼. 앞은 -z */
export function boxShape(w, h, d, n = 5) { const p = [], g = [...Array(n)].map((_, i) => i / (n - 1) - .5); for (const a of g) for (const b of g) p.push([a * w, 0, b * d, 0], [a * w, h, b * d, 0]); for (const a of [-.5, .5]) for (const b of g) p.push([a * w, h / 2, b * d, 0], [b * w, h / 2, a * d, 0]); return { p, c: [0, h / 2, 0], s: [w, h, d] }; }
export function robotShape() {
  const p = [[0, 0, 6.4, 3]]; for (let x = -5.6; x <= 5.7; x += 1.4) for (let z = -6; z <= 7.6; z += 1.7) p.push([x, 1.1, z, 0]); // 밑면
  for (const [k, xs] of [[1, [-9, -6.2]], [2, [6.2, 9]]]) for (const x of xs) for (let i = 0; i < 16; i++) { const a = i / 8 * Math.PI; p.push([x, 2.8 - Math.cos(a) * 2.8, Math.sin(a) * 2.8, k]); }
  for (const x of [-5.6, 0, 5.6]) for (const z of [-4, 1, 6.5]) p.push([x, 11, z, 0]); for (const x of [-7.5, -3.5, 3.5, 7.5]) p.push([x, 1.8, -8, 0]); for (const x of [-2.4, 2.4]) p.push([x, 6, -7.4, 0]); /* 윗면 · 충돌 센서 팔 · 초음파 */ return { p, c: [0, 4, .9], s: [15, 9, 13] };
}
export class Fall {
  constructor(shape, S, { x, z, h, v = 0, om = 0, vx = 0, vz = 0, drive = null }) {
    this.S = S; this.c = new V(...shape.c); this.pts = shape.p.map(q => [new V(q[0], q[1], q[2]).sub(this.c), q[3]]); const [a, b, d] = shape.s; this.ii = new V(12 / (b * b + d * d), 12 / (a * a + d * d), 12 / (a * a + b * b));
    this.q = new Q().setFromAxisAngle(new V(0, 1, 0), -h); this.p = this.c.clone().applyQuaternion(this.q).add(t1.set(x, 0, z)); this.w = new V(0, -om, 0); this.v = new V(Math.sin(h) * v + vx, 0, -Math.cos(h) * v + vz).add(t1.crossVectors(this.w, t2.copy(this.c).applyQuaternion(this.q)));
    this.drive = drive; this.t = 0; this.rest = 0; this.acc = 0; this.done = false; this.roll = [0, 0];
  }
  iinv(v) { const r = this.q.clone().invert(); return v.applyQuaternion(r).multiply(this.ii).applyQuaternion(this.q); }
  step() {
    this.t += H; if (this.drive && (this.t > 3 || this.p.y < 0)) this.drive = null; this.v.y -= G * H; const C = [], f = new V(0, 0, -1).applyQuaternion(this.q);
    for (const [l, k] of this.pts) { const r = l.clone().applyQuaternion(this.q), o = push(this.S, t3.copy(this.p).add(r)); if (!o) continue; const [n, d] = o, rn = r.clone().cross(n); C.push({ r, n, k, j: 0, f: new V(), m: 1 / (1 + rn.dot(this.iinv(rn.clone()))), b: Math.min(12, Math.max(0, d - .03) * 40), mu: k === 3 ? .05 : k ? .9 : .18 }); }
    for (const c of C) { const vn = this.at(c.r).dot(c.n); c.e = vn < -40 ? -vn * .18 : 0; }
    for (let it = 0; it < 8; it++) for (const c of C) {
      const vn = this.at(c.r).dot(c.n), j = Math.max(0, c.j + c.m * (Math.max(c.b, c.e) - vn)); this.hit(c.r, t2.copy(c.n).multiplyScalar(j - c.j)); c.j = j;
      const u = this.at(c.r).clone(); if (this.drive && (c.k === 1 || c.k === 2)) u.addScaledVector(f, -this.drive[c.k - 1]); u.addScaledVector(c.n, -u.dot(c.n)); const old = c.f.clone(); c.f.addScaledVector(u, -c.m); const L = c.f.length(), M = c.mu * c.j; if (L > M) c.f.multiplyScalar(M / L); this.hit(c.r, t2.copy(c.f).sub(old));
    }
    this.w.multiplyScalar(.9992); this.p.addScaledVector(this.v, H); const w = this.w, q = new Q(w.x * H / 2, w.y * H / 2, w.z * H / 2, 0).multiply(this.q); this.q.set(this.q.x + q.x, this.q.y + q.y, this.q.z + q.z, this.q.w + q.w).normalize();
    if (this.drive) this.drive.forEach((s, i) => { this.roll[i] += s / 2.8 * H; });
    this.rest = !this.drive && this.v.length() < 2.5 && this.w.length() < .25 ? this.rest + H : 0; if (this.rest > .15 || this.t > 6) this.done = true;
  }
  at(r) { return t1.crossVectors(this.w, r).add(this.v); }
  hit(r, j) { this.v.add(j); this.w.add(this.iinv(r.clone().cross(j))); }
  run(dt) { this.acc += Math.min(dt, .1); while (this.acc > H && !this.done) { this.acc -= H; this.step(); } }
  pose(g) { g.quaternion.copy(this.q); g.position.copy(this.c).applyQuaternion(this.q).negate().add(this.p); }
}
