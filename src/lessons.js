// lessons.js — 수업 26개: 경기장 · 통과 조건 · 쓰는 블록 · 예시 답안 (글은 i18n.js)
import { smooth, build, ROBOT as R } from './engine.js';
const M1 = ['mt_move'], M2 = ['mt_move', 'mt_turn'], MA = ['mt_move', 'mt_turn', 'mt_run', 'mt_spin', 'mt_wheels', 'mt_motor', 'mt_stop'];
const S = ['mt_distance', 'mt_bumper', 'mt_black', 'mt_timer', 'mt_timer_reset'], CT = ['mt_wait', 'mt_repeat', 'mt_forever', 'mt_if', 'mt_ifelse', 'mt_wait_until', 'mt_until', 'mt_stopall'];
const OP = ['mt_compare', 'mt_logic', 'mt_not', 'mt_arith', 'mt_random'];
const ended = s => s.done && s.stillT > 0.2;
const flat = (w, h, start, o = {}) => ({ w, h, start, zones: [], lines: [], boxes: [], ...o });
const z = (id, x, y, w = 28, h = 28, color = '#8fd3c0', label = '') => ({ id, x, y, w, h, color, label });
const wall = (x, y, w, d, H = 10, color = '#c9b18a') => ({ x, y, w, d, H, color });
const room = (w, h) => [wall(0, -h / 2 + 1.5, w, 3), wall(0, h / 2 - 1.5, w, 3), wall(-w / 2 + 1.5, 0, 3, h), wall(w / 2 - 1.5, 0, 3, h)];

/* a-MAZE-ing: [길이, 다음 회전각] */
function maze(segs) {
  let x = 0, y = 0, h = 0; const nodes = [[0, 0]], head = [];
  for (const [l, turn] of segs) { head.push(h); x += Math.sin(h) * l; y -= Math.cos(h) * l; nodes.push([x, y]); h += (turn || 0) * Math.PI / 180; }
  const xs = nodes.map(n => n[0]), ys = nodes.map(n => n[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const P = nodes.map(n => [n[0] - cx, n[1] - cy]);
  return {
    w: Math.max(...xs) - Math.min(...xs) + 70, h: Math.max(...ys) - Math.min(...ys) + 70, start: { x: P[0][0], y: P[0][1], h: 0 }, zones: [], lines: [], boxes: [],
    boards: P.slice(1).map((p, i) => [P[i], p]), bw: 25, nodes: P, limit: 120,
    track(s) { // 직선 50점 · 회전 100점 · 남은 시간 보너스
      const k = s.mem.k || 0, n = P.length - 1; if (s.mem.fin) return;
      if (k < n && Math.hypot(s.x - P[k + 1][0], s.y - P[k + 1][1]) < 9) { s.mem.k = k + 1; s.score += 50; if (k + 1 === n) { s.mem.fin = true; s.score += Math.floor(120 - s.t); } }
      const c = s.mem.c || 0; if (c < (s.mem.k || 0) && c < n - 1) { const a = P[c + 1], b = P[c + 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = ((s.x - a[0]) * (b[0] - a[0]) + (s.y - a[1]) * (b[1] - a[1])) / l; if (u > 12 && Math.cos(s.h - head[c + 1]) > 0.9) { s.mem.c = c + 1; s.score += 100; } }
    },
  };
}
/* 라인 팔로잉: 초등(ES) 코스 모양 (180 × 120 cm) */
const ES = smooth([[185, 1000], [185, 700], [300, 470], [520, 420], [680, 560], [760, 760], [980, 840], [1160, 700], [1180, 460], [1300, 260], [1520, 230], [1620, 380], [1620, 560]].map(p => [p[0] / 10 - 90, p[1] / 10 - 60]));
const lineField = () => {
  const e = ES[ES.length - 1];
  return flat(180, 120, { x: -71.5, y: 43 }, {
    lines: [{ pts: ES, w: 1.25 }], zones: [z('home', -71.5, 43, 25, 25, '#f3a26b', 'home')], boxes: [{ x: e[0], y: e[1] + 4 + 17.5, w: 10, d: 35, H: 20, color: '#8a97a6', kind: 'tower' }], limit: 180,
    track(s) { // 첫 왕복: 출발 50 · 정지 100 · (공 배달 100) · 돌아가기 50 · 홈 100
      const m = s.mem, dT = Math.hypot(s.x - e[0], s.y - e[1]), add = (k, p) => { if (!m[k]) { m[k] = s.t; s.score += p; } };
      if (!s.zone('home') && dT > 30) add('leave', 50); if (m.leave && dT < 22 && s.stillT > 0.25) add('stop', 100); if (m.stop && dT < 22 && Math.abs(s.pw[2]) > 20 && s.still()) { m.gate = (m.gate || 0) + 0.01; if (m.gate > 0.4) add('ball', 100); } if (m.ball && dT > 35) add('back', 50); if (m.back && s.zone('home')) add('home', 100);
    },
  });
};
const FOLLOW = [['ifelse', ['black'], [['wheels', 80, 0]], [['wheels', 0, 80]]]];
const sumo = o => ({ ...flat(110, 110, { x: 0, y: -9.5, h: 0 }, o), ring: 40, limit: 180 });

export const UNITS = ['u1', 'u2', 'u3', 'u4', 'u5'];
export const LESSONS = [
  { id: 'l1', u: 0, kind: 'parts', world: () => flat(120, 90, { x: 0, y: 0, h: 0.5 }), checks: [s => s.partsDone], blocks: [] },
  { id: 'l2', u: 0, kind: 'power', world: () => flat(120, 90, { x: 0, y: 0, h: 0.5 }), checks: [s => s.powerDone], blocks: [] },
  { id: 'l3', u: 0, world: () => flat(140, 100, { x: 0, y: 25 }), checks: [s => s.dist > 10, ended], blocks: M1, sol: [['fwd', 100, 1]] },

  // Sim2Real: 같은 프로그램을 시뮬레이터 → 진짜처럼(2/3만 감) → 맞춘 뒤 다시. 초록 줄은 60cm 앞
  { id: 'sr', u: 0, kind: 's2r', world: () => flat(140, 130, { x: 0, y: 40 }, { zones: [z('goal', 0, -20, 44, 12)] }), checks: [s => s.srDone], blocks: [] },
  { id: 'w1', u: 0, kind: 'real', world: () => flat(120, 90, { x: 0, y: 0, h: 0.5 }), checks: [s => s.realDone], blocks: [] },

  { id: 'm1', u: 1, world: () => flat(140, 120, { x: 0, y: 40 }, { zones: [z('goal', 0, -20)] }), checks: [s => ended(s) && s.zone('goal')], blocks: M1, sol: [['fwd', 100, 3]] },
  { id: 'm2', u: 1, world: () => flat(140, 120, { x: 0, y: 35 }, { zones: [z('home', 0, 35, 28, 28, '#f6cf8b', 'A'), z('goal', 0, -15, 28, 28, '#8fd3c0', 'B')] }), checks: [s => !!s.visit.goal, s => ended(s) && !!s.visit.goal && s.zone('home')], blocks: M1, sol: [['fwd', 100, 2.5], ['back', 100, 2.5]] },
  { id: 'm3', u: 1, world: () => flat(120, 90, { x: 0, y: 0 }), checks: [s => s.used.has(0) && s.used.has(1), s => s.turned > 6.1, ended], blocks: ['mt_motor', 'mt_wheels', 'mt_stop', 'mt_wait'], sol: [['motor', 1, 'F', 100], ['motor', 2, 'B', 100], ['wait', 4], ['stop']] },
  { id: 'm4', u: 1, world: () => flat(140, 120, { x: -25, y: 30 }, { zones: [z('a', -25, -20, 28, 28, '#f6cf8b', '1'), z('goal', 25, -20, 28, 28, '#8fd3c0', '2')] }), checks: [s => !!s.visit.a, s => ended(s) && !!s.visit.a && s.zone('goal')], blocks: M2, sol: [['fwd', 100, 2.5], ['right', 100, 1], ['fwd', 100, 2.5]] },
  { id: 'm5', u: 1, world: () => flat(140, 120, { x: -25, y: 25 }, { zones: [z('c1', -25, -25, 24, 24, '#f6cf8b', '1'), z('c2', 25, -25, 24, 24, '#f6cf8b', '2'), z('c3', 25, 25, 24, 24, '#f6cf8b', '3'), z('home', -25, 25, 24, 24, '#8fd3c0', '4')] }), checks: [s => s.visit.c1 && s.visit.c2 > s.visit.c1 && s.visit.c3 > s.visit.c2, s => ended(s) && !!s.visit.c3 && s.zone('home')], blocks: [...M2, 'mt_repeat', 'mt_wait'], sol: [['repeat', 4, [['fwd', 100, 2.5], ['right', 100, 1]]]] },

  { id: 'w2', u: 1, kind: 'real', world: () => flat(120, 90, { x: 0, y: 0, h: 0.5 }), checks: [s => s.realDone], blocks: [] },

  { id: 's1', u: 2, rand: 1, world: r => { const d = 60 + Math.round(r() * 55); return flat(120, 170, { x: 0, y: 65 }, { boxes: [wall(0, 65 - 9 - d - 2, 80, 4, 16)] }); }, checks: [s => !!s.sensed.us, s => ended(s) && !s.bumps && s.distance() >= 5 && s.distance() <= 20], blocks: ['mt_run', 'mt_stop', 'mt_wait_until', 'mt_say', 'mt_distance', 'mt_compare', ...M2], sol: [['run', 100], ['waitUntil', ['lt', ['dist'], 15]], ['stop']] },
  { id: 's2', u: 2, rand: 1, world: r => { const d = 50 + Math.round(r() * 55); return flat(120, 170, { x: 0, y: 65 }, { boxes: [wall(0, 65 - 9 - d - 2, 80, 4, 16)], hit: 65 - d }); }, checks: [s => { if (s.sensed.bp && s.bumper('E')) s.mem.y = s.y; return s.mem.y !== undefined; }, s => ended(s) && s.mem.y !== undefined && s.y - s.mem.y > 14], blocks: ['mt_run', 'mt_stop', 'mt_wait_until', 'mt_bumper', ...M2], sol: [['run', 80], ['waitUntil', ['bump', 'E']], ['back', 100, 1]] },
  { id: 's3', u: 2, rand: 1, world: r => { const y = 65 - 50 - Math.round(r() * 60); return flat(120, 170, { x: 0, y: 65 }, { lines: [{ pts: [[-50, y], [50, y]], w: 3 }], ly: y }); }, checks: [s => !!s.sensed.ln, s => ended(s) && Math.abs(s.y - R.lineY - s.w.ly) < 5], blocks: ['mt_run', 'mt_stop', 'mt_wait_until', 'mt_black', ...M2], sol: [['run', 80], ['waitUntil', ['black']], ['stop']] },
  { id: 's4', u: 2, world: () => { const c = []; for (let i = 0; i <= 72; i++) c.push([Math.sin(i * Math.PI / 36) * 48, -Math.cos(i * Math.PI / 36) * 48]); return flat(150, 150, { x: 0, y: 0 }, { lines: [{ pts: c, w: 3 }], keep: 50 }); }, checks: [s => { if (Math.hypot(s.x, s.y) > 48) s.fail = 'line'; return s.dist > 150; }, s => s.t >= 20 && s.dist > 100], blocks: ['mt_run', 'mt_stop', 'mt_forever', 'mt_wait_until', 'mt_black', ...M2], sol: [['forever', [['run', 80], ['waitUntil', ['black']], ['back', 100, 0.6], ['right', 100, 1.4]]]] },

  { id: 'w3', u: 2, kind: 'real', world: () => flat(120, 90, { x: 0, y: 0, h: 0.5 }), checks: [s => s.realDone], blocks: [] },

  { id: 't1', u: 3, world: () => flat(180, 150, { x: -55, y: 40 }, { boxes: [...room(180, 150), wall(0, 0, 24, 24, 14, '#e08e5a'), wall(50, -38, 18, 18, 14, '#5aa9c9'), wall(-48, -34, 18, 18, 14, '#5aa9c9')] }), checks: [s => s.dist > 300, s => s.t >= 30 && s.bumps <= 1], blocks: [...MA, ...CT, ...S, ...OP], sol: [['forever', [['ifelse', ['lt', ['dist'], 25], [['right', 100, 0.6]], [['run', 100]]]]]] },
  { id: 't2', u: 3, world: () => { const p = smooth([[-60, 35], [-60, -5], [-35, -35], [0, -10], [25, 25], [60, 5], [60, -35]]); return flat(170, 110, { x: -60, y: 35 }, { lines: [{ pts: p, w: 2 }], zones: [z('goal', 60, -38, 28, 20)] }); }, checks: [s => !!s.sensed.ln, s => { const L = s.w.lines[0].pts; let d = 1e9; for (const q of L) d = Math.min(d, Math.hypot(q[0] - s.x, q[1] - s.y)); if (d > 15) s.fail = 'line'; return !!s.visit.goal; }], blocks: [...MA, ...CT, ...S, ...OP], sol: [['forever', FOLLOW]] },
  { id: 't3', u: 3, rand: 1, world: r => { const g = 16 + Math.round(r() * 5), L = [0, 1, 2, 3, 4].map(i => 45 - i * g); return flat(120, 180, { x: 0, y: 72 }, { lines: L.map(y => ({ pts: [[-45, y], [45, y]], w: 3 })), ly: L[2] }); }, checks: [s => !!s.sensed.ln, s => ended(s) && Math.abs(s.y - R.lineY - s.w.ly) < 6], blocks: [...MA, 'mt_say', ...CT, ...S, ...OP], vars: 1, sol: [['set', 0], ['run', 60], ['until', ['eq', ['n'], 3], [['waitUntil', ['black']], ['add', 1], ['say', ['n']], ['waitUntil', ['white']]]], ['stop']] },
  { id: 't4', u: 3, world: () => maze([[75, 90], [75]]), checks: [s => (s.mem.c || 0) >= 1, s => !!s.mem.fin], blocks: [...M2, 'mt_wait', 'mt_repeat'], procs: 1, sol: [['call', 'go'], ['right', 100, 1], ['call', 'go']], def: { go: [['fwd', 100, 3.75]] } },

  { id: 'r1', u: 4, rave: 'maze', world: () => maze([[75, 90], [50, -45], [75]]), checks: [s => (s.mem.c || 0) >= 1, s => !!s.mem.fin], blocks: [...M2, 'mt_wait', 'mt_repeat'], vars: 1, procs: 1, sol: [['fwd', 100, 3.75], ['right', 100, 1], ['fwd', 100, 2.5], ['left', 100, 0.5], ['fwd', 100, 3.75]] },
  { id: 'r2', u: 4, rave: 'maze', world: () => maze([[100, 90], [75, -90], [50, -45], [75, 135], [100, -90], [50]]), checks: [s => (s.mem.c || 0) >= 3, s => !!s.mem.fin], blocks: [...M2, 'mt_wait', 'mt_repeat'], vars: 1, procs: 1, sol: [['fwd', 100, 5], ['right', 100, 1], ['fwd', 100, 3.75], ['left', 100, 1], ['fwd', 100, 2.5], ['left', 100, 0.5], ['fwd', 100, 3.75], ['right', 100, 1.5], ['fwd', 100, 5], ['left', 100, 1], ['fwd', 100, 2.5]] },
  { id: 'r3', u: 4, rave: 'line', world: lineField, checks: [s => !!s.mem.leave, s => !!s.mem.stop], blocks: 'all', sol: [['until', ['lt', ['dist'], 8], FOLLOW], ['stop']] },
  { id: 'r4', u: 4, rave: 'line', world: lineField, checks: [s => !!s.mem.stop, s => !!s.mem.ball, s => !!s.mem.home], blocks: 'all', sol: [['until', ['lt', ['dist'], 8], FOLLOW], ['stop'], ['wait', 0.5], ['motor', 3, 'F', 100], ['wait', 1], ['motor', 3, 'F', 0], ['right', 100, 1.6], ['spinR', 60], ['waitUntil', ['black']], ['forever', FOLLOW]] },
  { id: 'r5', u: 4, rave: 'sumo', world: () => sumo({ start: { x: 0, y: 15, h: 2.2 }, boxes: [{ x: 5, y: -14, w: 12, d: 12, H: 12, color: '#e08e5a', push: 0.6 }] }), checks: [s => s.firstMove === null ? false : s.firstMove >= 2.95, s => !!s.outBoxes], blocks: 'all', sol: null },
  { id: 'r6', u: 4, rave: 'sumo', level: 1, world: () => sumo({ opp: { x: 0, y: 9.5, h: Math.PI } }), checks: [s => s.firstMove === null ? false : s.firstMove >= 2.95, s => !!s.opp.out], blocks: 'all', sol: null },
];
const SUMO = [['wait', 3], ['forever', [['ifelse', ['lt', ['dist'], 12], [['run', 255]], [['ifelse', ['white'], [['back', 140, 0.4], ['right', 100, 0.8]], [['ifelse', ['lt', ['dist'], 70], [['run', 180]], [['spinR', 90]]]]]]]]]];
for (const l of LESSONS) { if (l.id === 'r5' || l.id === 'r6') l.sol = SUMO; if (l.blocks === 'all') { l.blocks = [...MA, 'mt_say', ...CT, ...S, ...OP]; l.vars = l.procs = 1; } l.answer = l.sol && build(l.sol, l.def); }
export const FREE = { id: 'free', free: true, world: null, checks: [], blocks: [...MA, 'mt_say', ...CT, ...S, ...OP], vars: 1, procs: 1 };
export const FREE_FIELDS = ['m5', 's4', 't1', 't2', 'r2', 'r4', 'r6'];
