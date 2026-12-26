// engine.js — 화면과 무관한 순수 계산부: 로봇 움직임 · 센서 · 충돌 · 블록 실행기 (단위 cm, 초)
// 좌표: x 오른쪽, y 아래(지도), h = 방향(라디안, 0 = 위쪽, 시계 방향 +)
export const DT = 0.01;

/* ── 로봇 사양: 실측값이 오면 여기만 고치면 됩니다 (지금은 모두 임시값) ── */
export const ROBOT = {
  front: 6.2, back: 7.7, wid: 18, // 바퀴 축에서 앞 · 뒤 끝까지, 폭 (robot/ 의 레고 조립 모형 치수)
  wheelX: 7.6, wheelR: 2.8,       // 구동 바퀴 2개 (M1 왼쪽 · M2 오른쪽): 가운데에서 거리 · 반지름
  skidY: 6.4,                  // 뒤쪽 볼 캐스터 자리
  vmax: 51,                    // 속도 255 일 때 cm/s → 속도 100 · 1초 = 20cm
  trackEff: 80 / Math.PI,      // 제자리 회전 계산 폭 → 속도 100 · 1초 = 90°
  tau: 0.06,                   // 모터가 속도를 따라가는 시간
  lineY: 5.1,                   // 라인 센서: 가운데에서 앞으로
  usY: 6.4, usMax: 300,          // 초음파 센서 자리 · 최대 거리
};
/* 실제 조건 흉내: 물리엔진이 아니라 속도에 곱하는 간단한 계산. 숫자는 차이를 보여 주려고 정한 값(실측 아님)
   roll 바퀴가 돈 만큼 나아가는 비율 · turn 회전 비율 · grip 바닥이 잡아 주는 힘(cm/s², 0 = 미끄러지지 않음) */
export const BATT = { full: 1, mid: 0.9, low: 0.75 };
export const FLOOR = { mat: { roll: 1, turn: 1, grip: 0 }, slip: { roll: 0.95, turn: 1, grip: 70 }, carpet: { roll: 0.85, turn: 0.85, grip: 0 } };
const R = ROBOT, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const deg = Math.PI / 180;
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function segDist(px, py, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, u = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / l, 0, 1); return Math.hypot(px - a[0] - u * dx, py - a[1] - u * dy); }
// 꺾은선을 부드러운 곡선 점으로
export function smooth(p, n = 14) { const o = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const a = i === 1 ? p[0] : mid(p[i - 1], p[i]), c = i === p.length - 2 ? p[i + 1] : mid(p[i], p[i + 1]), b = p[i]; for (let k = 1; k <= n; k++) { const t = k / n, s = 1 - t; o.push([s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1]]); } } return o; }
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

const corners = b => { const c = Math.cos(b.h || 0), s = Math.sin(b.h || 0), w = b.w / 2, d = b.d / 2; return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => [b.x + x * c - y * s, b.y + x * s + y * c]); };
const inBox = (b, x, y) => { const c = Math.cos(b.h || 0), s = Math.sin(b.h || 0), dx = x - b.x, dy = y - b.y; return Math.abs(dx * c + dy * s) <= b.w / 2 && Math.abs(-dx * s + dy * c) <= b.d / 2; };
// 두 네모가 겹친 만큼 a 를 밀어낼 벡터 (안 겹치면 null)
function overlap(a, b) {
  const A = corners(a), B = corners(b); let best = 1e9, n = null;
  for (const h of [a.h || 0, (a.h || 0) + Math.PI / 2, b.h || 0, (b.h || 0) + Math.PI / 2]) {
    const nx = Math.cos(h), ny = Math.sin(h), p = A.map(q => q[0] * nx + q[1] * ny), r = B.map(q => q[0] * nx + q[1] * ny);
    const a0 = Math.min(...p), a1 = Math.max(...p), b0 = Math.min(...r), b1 = Math.max(...r);
    if (a1 <= b0 || b1 <= a0) return null;
    const l = b1 - a0, m = a1 - b0, d = Math.min(l, m);
    if (d < best) { best = d; const s = l < m ? 1 : -1; n = [nx * s * d, ny * s * d]; }
  }
  return n;
}
function ray(px, py, dx, dy, boxes) {
  let best = R.usMax;
  for (const b of boxes) { const C = corners(b); for (let i = 0; i < 4; i++) { const p = C[i], q = C[(i + 1) % 4], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue; const t = ((p[0] - px) * ey - (p[1] - py) * ex) / den, u = ((p[0] - px) * dy - (p[1] - py) * dx) / den; if (t >= 0 && u >= 0 && u <= 1 && t < best) best = t; } }
  return best;
}

export class Sim {
  constructor(world, opt = {}) {
    this.w = world; this.opt = opt; this.rnd = rng(opt.seed || 7);
    const s = world.start; this.x = s.x; this.y = s.y; this.h = s.h || 0;
    this.pw = [0, 0, 0, 0]; this.sp = [0, 0, 0, 0]; this.spin = [0, 0, 0, 0];
    this.gain = [0, 0, 0, 0].map(() => (opt.wobble ? 0.985 + this.rnd() * 0.03 : 1) * (BATT[opt.batt] || 1)); this.floor = FLOOR[opt.floor] || FLOOR.mat; this.gs = [0, 0]; // gs: 바퀴가 아니라 실제로 땅을 지나는 속도
    this.boxes = (world.boxes || []).map(b => ({ ...b }));
    this.t = 0; this.t0 = 0; this.dist = 0; this.turned = 0; this.bumps = 0; this.touch = false; this.used = new Set();
    this.visit = {}; this.said = ''; this.sensed = {}; this.done = false; this.fail = null; this.stillT = 0; this.firstMove = null; this.mem = {};
    this.trail = [[this.x, this.y]]; this.stage = 0; this.score = 0;
    if (world.opp) { const o = world.opp; this.opp = { x: o.x, y: o.y, h: o.h, w: 16, d: 18, lv: opt.level || 1, mode: 'wait', until: 3, go: 3 + this.rnd() * 0.5, dir: 1, v: 0, om: 0, out: false }; }
    this.contact();
  }
  body() { const [x, y] = this.at(0, (R.front - R.back) / 2); return { x, y, h: this.h, w: R.wid, d: R.front + R.back }; }
  at(lx, fy) { const c = Math.cos(this.h), s = Math.sin(this.h); return [this.x + lx * c + fy * s, this.y + lx * s - fy * c]; }
  solids() { return this.opp && !this.opp.out ? [...this.boxes, this.opp] : this.boxes; }
  set(m, p) { const v = clamp(+p || 0, -255, 255); this.pw[m] = v; if (v) this.used.add(m); }
  drive(l, r) { this.set(0, l); this.set(1, r); }
  halt() { for (let i = 0; i < 4; i++) this.set(i, 0); }
  isBlack(x, y) {
    const w = this.w; if (w.ring) return Math.hypot(x, y) < w.ring - 5;
    if (w.boards) return false;
    for (const l of w.lines || []) for (let i = 0; i < l.pts.length - 1; i++) if (segDist(x, y, l.pts[i], l.pts[i + 1]) <= l.w / 2) return true;
    return false;
  }
  black() { return this.isBlack(...this.at(0, R.lineY)); }
  distance() { const [px, py] = this.at(0, R.usY); let d = R.usMax; for (const a of [-20, -10, 0, 10, 20]) { const h = this.h + a * deg; d = Math.min(d, ray(px, py, Math.sin(h), -Math.cos(h), this.solids())); } return Math.round(d * 10) / 10; }
  bumper(side) { const l = this.bl, r = this.br; return side === 'L' ? l : side === 'R' ? r : side === 'B' ? l && r : l || r; }
  contact() { const hit = xs => xs.some(lx => { const p = this.at(lx, R.front + 0.6); return this.solids().some(b => inBox(b, p[0], p[1])); }); this.bl = hit([-7.5, -4.5, -1.5]); this.br = hit([1.5, 4.5, 7.5]); }
  still() { return Math.abs(this.sp[0]) < 0.4 && Math.abs(this.sp[1]) < 0.4 && Math.abs(this.gs[0]) < 0.4 && Math.abs(this.gs[1]) < 0.4; }
  zone(id, whole) { const z = this.w.zones.find(q => q.id === id); return Math.abs(this.x - z.x) <= z.w / 2 - (whole || 0) && Math.abs(this.y - z.y) <= z.h / 2 - (whole || 0); }
  onBoard(x, y) { return this.w.boards.some(b => { const l = Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]), ux = (b[1][0] - b[0][0]) / l, uy = (b[1][1] - b[0][1]) / l, dx = x - b[0][0], dy = y - b[0][1], u = dx * ux + dy * uy, v = Math.abs(-dx * uy + dy * ux), H = this.w.bw / 2 + 0.5; return v <= H && u >= -H && u <= l + H; }); }
  wheels() { return [[-R.wheelX, 0], [R.wheelX, 0], [0, -R.skidY]].map(([a, b]) => this.at(a, b)); }
  step() {
    if (this.fail) return;
    const k = DT / R.tau, w = this.w;
    for (let i = 0; i < 4; i++) { const v = this.pw[i] / 255 * R.vmax * this.gain[i]; this.sp[i] += (v - this.sp[i]) * Math.min(1, k); this.spin[i] += this.sp[i] / R.wheelR * DT; }
    const F = this.floor; for (let i = 0; i < 2; i++) { const g = this.sp[i] * F.roll; this.gs[i] = F.grip ? this.gs[i] + clamp(g - this.gs[i], -F.grip * DT, F.grip * DT) : g; }
    const l = this.gs[0], r = this.gs[1], v = (l + r) / 2, om = (l - r) / R.trackEff * F.turn;
    const ox = this.x, oy = this.y;
    this.h += om * DT / 2; this.x += Math.sin(this.h) * v * DT; this.y -= Math.cos(this.h) * v * DT; this.h += om * DT / 2;
    this.t += DT; this.turned += Math.abs(om) * DT; this.spinNow = om;
    if (this.opp) this.oppStep();
    let touch = false;
    for (let it = 0; it < 3; it++) for (const b of this.boxes) { const o = overlap(this.body(), b); if (!o) continue; touch = true; if (b.push) { b.x -= o[0] * b.push; b.y -= o[1] * b.push; this.x += o[0] * (1 - b.push); this.y += o[1] * (1 - b.push); } else { this.x += o[0]; this.y += o[1]; } }
    if (this.opp && !this.opp.out) { const o = overlap(this.body(), this.opp); if (o) { this.x += o[0] / 2; this.y += o[1] / 2; this.opp.x -= o[0] / 2; this.opp.y -= o[1] / 2; this.twist(o); } }
    this.contact(); touch = touch || this.bl || this.br;
    if (touch && !this.touch) this.bumps++; this.touch = touch;
    this.dist += Math.hypot(this.x - ox, this.y - oy);
    if (this.firstMove === null && !this.still()) this.firstMove = this.t;
    this.stillT = this.still() ? this.stillT + DT : 0;
    const q = this.trail[this.trail.length - 1]; if (Math.hypot(q[0] - this.x, q[1] - this.y) > 1 && this.trail.length < 6000) this.trail.push([this.x, this.y]);
    for (const z of w.zones || []) if (!this.visit[z.id] && this.zone(z.id)) this.visit[z.id] = this.t;
    // 떨어짐 · 벗어남
    if (w.boards) { if (this.wheels().some(p => !this.onBoard(p[0], p[1]))) this.fail = 'fall'; }
    else if (w.ring) { if (this.wheels().filter(p => Math.hypot(p[0], p[1]) > w.ring).length >= 2 || Math.hypot(this.x, this.y) > w.ring) this.fail = 'ring'; for (const b of this.boxes) if (!b.out && Math.hypot(b.x, b.y) > w.ring) b.out = true; if (this.opp && !this.opp.out && Math.hypot(this.opp.x, this.opp.y) > w.ring) this.opp.out = true; this.boxes = this.boxes.filter(b => !b.out || (this.outBoxes = [...(this.outBoxes || []), b], false)); }
    else if (Math.abs(this.x) > w.w / 2 || Math.abs(this.y) > w.h / 2) this.fail = 'mat';
    if (w.limit && this.t > w.limit) this.fail = 'time';
    if (w.track) w.track(this);
  }
  twist(o) { // 비껴 밀면 두 로봇이 서로 맞대지는 쪽으로 돌아감
    const q = this.opp, C = [...corners(this.body()).filter(p => inBox({ ...q, w: q.w + 1, d: q.d + 1 }, p[0], p[1])), ...corners(q).filter(p => inBox({ ...this.body(), w: R.wid + 1, d: R.front + R.back + 1 }, p[0], p[1]))];
    if (!C.length) return; const cx = C.reduce((a, p) => a + p[0], 0) / C.length, cy = C.reduce((a, p) => a + p[1], 0) / C.length, k = 1 / 110;
    q.h += clamp(((cx - q.x) * -o[1] - (cy - q.y) * -o[0]) * k, -0.03, 0.03); this.h += clamp(((cx - this.x) * o[1] - (cy - this.y) * o[0]) * k, -0.03, 0.03);
  }
  oppStep() {
    const o = this.opp; if (o.out) return; const V = [0, 12, 26, 40][o.lv], T = [0, 1.1, 2.3, 3.4][o.lv];
    let v = 0, om = 0; const f = [o.x + Math.sin(o.h) * 9, o.y - Math.cos(o.h) * 9];
    let a = Math.atan2(this.x - o.x, -(this.y - o.y)) - o.h; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (this.t < o.go) { /* 3초 대기 */ }
    else if (o.mode === 'back') { v = -V; if (this.t > o.until) { o.mode = 'turn'; o.until = this.t + 0.7; o.dir = this.rnd() < .5 ? -1 : 1; } }
    else if (o.mode === 'turn') { om = T * o.dir; if (this.t > o.until) o.mode = 'go'; }
    else if (Math.hypot(f[0], f[1]) > this.w.ring - 4) { o.mode = 'back'; o.until = this.t + 0.7; }
    else if (Math.abs(a) < 0.5) { v = V; om = clamp(a * 2, -T, T); }
    else om = T * 0.7 * Math.sign(a);
    const m = Math.min(1, DT / 0.08); o.v += (v - o.v) * m; o.om += (om - o.om) * m;
    o.h += o.om * DT; o.x += Math.sin(o.h) * o.v * DT; o.y -= Math.cos(o.h) * o.v * DT;
  }
}

/* ── 블록 실행기: Blockly 저장 형식(JSON)을 그대로 읽어 실행 (스크래치처럼 되풀이마다 한 번 쉼) ── */
export class Program {
  constructor(json, sim) {
    this.sim = sim; this.vars = {}; this.procs = {}; this.threads = []; this.active = new Set(); this.steps = 0;
    const top = json?.blocks?.blocks || [];
    for (const b of top) if (b.type === 'procedures_defnoreturn') this.procs[b.fields?.NAME] = b;
    for (const b of top) if (b.type === 'mt_start') this.threads.push({ g: this.seq(b.next?.block, {}), id: b.id });
    this.empty = !top.some(b => b.type === 'mt_start' && b.next);
  }
  tick() {
    this.steps = 0;
    for (const t of this.threads) { if (t.end) continue; this.th = t; if (t.g.next().done) t.end = true; if (this.halt) break; }
    if (this.halt || this.threads.every(t => t.end)) { if (this.halt) this.sim.halt(); this.sim.done = true; this.th = null; }
    return !this.sim.done;
  }
  current() { return this.threads.filter(t => !t.end).map(t => t.cur); }
  *seq(b, env) { while (b) { if (!b.disabledReasons?.length) { this.th.cur = b.id; yield* this.exec(b, env); if (this.halt) return; } b = b.next?.block; } }
  *wait(s) { const e = this.sim.t + Math.max(0, s) - 1e-6; do yield; while (this.sim.t < e); }
  inp(b, n) { const i = b.inputs?.[n]; return i && (i.block || i.shadow); }
  num(b, n, env) { const v = Number(this.val(this.inp(b, n), env)); return Number.isFinite(v) ? v : 0; }
  bool(b, n, env) { const i = this.inp(b, n); return i ? !!this.val(i, env) && this.val(i, env) !== 'false' : false; }
  val(b, env) {
    if (!b) return 0; const f = b.fields || {}, s = this.sim, N = n => this.num(b, n, env);
    switch (b.type) {
      case 'math_number': case 'mt_pow': return f.NUM; case 'text': return f.TEXT;
      case 'variables_get': { const id = f.VAR?.id; return this.arg(id, env) ?? this.vars[id] ?? 0; }
      case 'mt_distance': s.sensed.us = 1; return s.distance();
      case 'mt_bumper': s.sensed.bp = 1; return s.bumper(f.SIDE);
      case 'mt_black': s.sensed.ln = 1; return s.black() === (f.C !== 'W');
      case 'mt_timer': return Math.round((s.t - s.t0) * 100) / 100;
      case 'mt_arith': { const a = N('A'), c = N('B'); return f.OP === '+' ? a + c : f.OP === '-' ? a - c : f.OP === '*' ? a * c : c ? a / c : 0; }
      case 'mt_random': { let a = N('A'), c = N('B'); if (a > c) [a, c] = [c, a]; const r = s.rnd(); return Number.isInteger(a) && Number.isInteger(c) ? a + Math.floor(r * (c - a + 1)) : a + r * (c - a); }
      case 'mt_compare': { const a = N('A'), c = N('B'); return f.OP === '<' ? a < c : f.OP === '>' ? a > c : Math.abs(a - c) < 1e-9; }
      case 'mt_logic': return f.OP === 'AND' ? this.bool(b, 'A', env) && this.bool(b, 'B', env) : this.bool(b, 'A', env) || this.bool(b, 'B', env);
      case 'mt_not': return !this.bool(b, 'A', env);
    } return 0;
  }
  arg(id, env) { return env && id in env ? env[id] : undefined; }
  *exec(b, env) {
    const s = this.sim, f = b.fields || {}, N = n => this.num(b, n, env), body = n => this.seq(this.inp(b, n), env);
    if (++this.steps > 5000) { this.steps = 0; yield; }
    switch (b.type) {
      case 'mt_move': { const p = N('P') * (f.DIR === 'B' ? -1 : 1), t = N('S'); s.drive(p, p); yield* this.wait(t); s.drive(0, 0); yield* this.wait(0.3); break; }
      case 'mt_turn': { const p = N('P') * (f.DIR === 'L' ? -1 : 1), t = N('S'); s.drive(p, -p); yield* this.wait(t); s.drive(0, 0); yield* this.wait(0.3); break; }
      case 'mt_run': { const p = N('P') * (f.DIR === 'B' ? -1 : 1); s.drive(p, p); break; }
      case 'mt_spin': { const p = N('P') * (f.DIR === 'L' ? -1 : 1); s.drive(p, -p); break; }
      case 'mt_wheels': s.drive(N('L'), N('R')); break;
      case 'mt_motor': s.set(+f.M - 1, N('P') * (f.DIR === 'B' ? -1 : 1)); break;
      case 'mt_stop': s.halt(); break;
      case 'mt_say': { const v = this.val(this.inp(b, 'T'), env); s.said = typeof v === 'number' ? String(Math.round(v * 100) / 100) : v === true ? '✔' : v === false ? '✘' : String(v); break; }
      case 'mt_wait': yield* this.wait(N('S')); break;
      case 'mt_wait_until': while (!this.bool(b, 'C', env)) yield; break;
      case 'mt_repeat': { const n = Math.round(N('N')); for (let i = 0; i < n && !this.halt; i++) { yield* body('DO'); yield; } break; }
      case 'mt_forever': while (!this.halt) { yield* body('DO'); this.th.cur = b.id; yield; } break;
      case 'mt_until': while (!this.bool(b, 'C', env) && !this.halt) { yield* body('DO'); this.th.cur = b.id; yield; } break;
      case 'mt_if': if (this.bool(b, 'C', env)) yield* body('DO'); break;
      case 'mt_ifelse': yield* body(this.bool(b, 'C', env) ? 'DO' : 'ELSE'); break;
      case 'mt_stopall': this.halt = true; break;
      case 'mt_timer_reset': s.t0 = s.t; break;
      case 'variables_set': this.vars[f.VAR.id] = this.val(this.inp(b, 'VALUE'), env); break;
      case 'math_change': this.vars[f.VAR.id] = (+this.vars[f.VAR.id] || 0) + N('DELTA'); break;
      case 'procedures_callnoreturn': {
        const d = this.procs[b.extraState?.name]; if (!d) break; const e = {}; (d.extraState?.params || []).forEach((p, i) => { e[p.id] = this.val(this.inp(b, 'ARG' + i), env); });
        this.depth = (this.depth || 0) + 1; if (this.depth < 60) yield* this.seq(this.inp(d, 'STACK'), e); this.depth--; break; }
    }
  }
}

/* 짧은 배열 → Blockly 저장 형식. 예시 답안과 테스트에서 씀 */
let nid = 0;
const num = (v, t) => ({ shadow: { type: 'math_number', id: 'n' + ++nid, fields: { NUM: v } } });
const VAR = { id: 'vN' };
const toVal = v => typeof v === 'number' ? num(v) : { block: node(v) };
const T = {
  fwd: a => ['mt_move', { DIR: 'F' }, { P: a[0], S: a[1] }], back: a => ['mt_move', { DIR: 'B' }, { P: a[0], S: a[1] }],
  right: a => ['mt_turn', { DIR: 'R' }, { P: a[0], S: a[1] }], left: a => ['mt_turn', { DIR: 'L' }, { P: a[0], S: a[1] }],
  run: a => ['mt_run', { DIR: 'F' }, { P: a[0] }], spinR: a => ['mt_spin', { DIR: 'R' }, { P: a[0] }], wheels: a => ['mt_wheels', {}, { L: a[0], R: a[1] }],
  motor: a => ['mt_motor', { M: String(a[0]), DIR: a[1] }, { P: a[2] }], stop: () => ['mt_stop'], say: a => ['mt_say', {}, { T: a[0] }],
  wait: a => ['mt_wait', {}, { S: a[0] }], waitUntil: a => ['mt_wait_until', {}, { C: a[0] }],
  repeat: a => ['mt_repeat', {}, { N: a[0] }, { DO: a[1] }], forever: a => ['mt_forever', {}, {}, { DO: a[0] }], until: a => ['mt_until', {}, { C: a[0] }, { DO: a[1] }],
  if: a => ['mt_if', {}, { C: a[0] }, { DO: a[1] }], ifelse: a => ['mt_ifelse', {}, { C: a[0] }, { DO: a[1], ELSE: a[2] }],
  dist: () => ['mt_distance'], bump: a => ['mt_bumper', { SIDE: a[0] || 'E' }], black: () => ['mt_black', { C: 'B' }], white: () => ['mt_black', { C: 'W' }], timer: () => ['mt_timer'],
  lt: a => ['mt_compare', { OP: '<' }, { A: a[0], B: a[1] }], eq: a => ['mt_compare', { OP: '=' }, { A: a[0], B: a[1] }], rand: a => ['mt_random', {}, { A: a[0], B: a[1] }],
  set: a => ['variables_set', { VAR }, { VALUE: a[0] }], add: a => ['math_change', { VAR }, { DELTA: a[0] }], n: () => ['variables_get', { VAR }],
  call: a => ['procedures_callnoreturn', null, null, null, { name: a[0] }],
};
function node(a) { const [type, fields, vals, st, extraState] = T[a[0]](a.slice(1)); const b = { type, id: 'b' + ++nid }; if (fields) b.fields = { ...fields }; if (extraState) b.extraState = extraState; const inputs = {}; for (const k in vals || {}) inputs[k] = toVal(vals[k]); for (const k in st || {}) if (st[k].length) inputs[k] = { block: chain(st[k]) }; if (Object.keys(inputs).length) b.inputs = inputs; return b; }
function chain(l) { let first = null, prev = null; for (const a of l) { const b = node(a); if (prev) prev.next = { block: b }; else first = b; prev = b; } return first; }
export function build(list, procs = {}) {
  nid = 0; const start = { type: 'mt_start', id: 'start', x: 30, y: 30 }; if (list?.length) start.next = { block: chain(list) };
  const blocks = [start]; let i = 0; for (const k in procs) blocks.push({ type: 'procedures_defnoreturn', id: 'p' + i, x: 340, y: 30 + 210 * i++, fields: { NAME: k }, inputs: { STACK: { block: chain(procs[k]) } } });
  const j = { blocks: { languageVersion: 0, blocks } }; if (JSON.stringify(blocks).includes('"vN"')) j.variables = [{ name: 'n', id: 'vN' }]; return j;
}
/* 화면 없이 끝까지 돌려 보기 (테스트용) */
export function runHeadless(lesson, prog, opt = {}, max = 200) {
  const sim = new Sim(lesson.world(rng(opt.seed || 7)), opt), p = new Program(prog, sim), ok = lesson.checks.map(() => false);
  while (sim.t < max && !sim.fail) { if (!sim.done) p.tick(); sim.step(); lesson.checks.forEach((c, i) => { if (!ok[i] && c(sim)) ok[i] = true; }); if (ok.every(Boolean)) return { pass: true, sim, ok }; if (sim.done && sim.stillT > 0.5) break; }
  return { pass: ok.every(Boolean), sim, ok };
}
