// view.js — 3D 화면 (three.js). 지도 x→X, y→Z, 단위 cm
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Fall, solids, robotShape, boxShape } from './fall.js';
import { makeRobot } from './robot.js';
let cheap = false; // 가벼운 화면: 단순한 재질 · 그림자 없음
const mat = (color, { map, emissive, emissiveIntensity, ...o } = {}) => { const c = { color, ...(map && { map }), ...(emissive && { emissive, emissiveIntensity }) }; return cheap ? new THREE.MeshLambertMaterial(c) : new THREE.MeshStandardMaterial({ ...c, roughness: .62, metalness: .05, ...o }); };
/* 화면 단계 0 가볍게 · 1 보통 · 2 선명하게 */
const STEPS = [['m1', 'm2'], ['us', 'line', 'bumpL', 'bumpR'], ['batt']]; // 카드마다 꽂는 선
const LEVEL = [{ dpr: 1, shadow: 0, gap: 27 }, { dpr: 1.5, shadow: 1024, gap: 13 }, { dpr: 2, shadow: 2048, gap: 13 }];
const soft = gl => { const e = gl?.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software|basic render/i.test(gl ? String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : ''); }; // 그래픽 장치 없이 CPU 로 그리는 기기
export function guess(gl) { // 처음 값: 그래픽 장치가 없거나 메모리 · 코어가 적으면 낮게
  const mem = navigator.deviceMemory || 8, cpu = navigator.hardwareConcurrency || 4;
  if (soft(gl) || mem <= 2 || cpu <= 2) return 0; return mem <= 4 || cpu <= 4 || matchMedia('(pointer:coarse)').matches ? 1 : 2;
}
const mesh = (g, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; return q; };
const box = (w, h, d, m, x, y, z, r = .25) => mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z);
const cyl = (r, l, m, x, y, z, ax = 'x', n = 28) => { const q = mesh(new THREE.CylinderGeometry(r, r, l, n), m, x, y, z); if (ax === 'x') q.rotation.z = Math.PI / 2; if (ax === 'z') q.rotation.x = Math.PI / 2; return q; };

function oppBot() { const g = new THREE.Group(), c = mat('#b23a48'), d = mat('#23272b'); g.add(box(12, 4.5, 16, c, 0, 4.6, 0, .8), box(9, 3, 9, mat('#7d2632'), 0, 8, 1, .8)); const w = box(14, 3.6, 1, mat('#d9dde0'), 0, 2.6, -8.3, .2); w.rotation.x = -.3; g.add(w); for (const s of [-1, 1]) for (const z of [-4.5, 4.5]) g.add(cyl(3, 2.2, d, s * 6.9, 3, z)); for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(.9, 12, 10), mat('#ffffff', { emissive: '#ffd34d', emissiveIntensity: .5 }), s * 2.2, 8.4, -3.8)); return g; }

export function mapCanvas(w, px = 2000) {
  const k = Math.min(10, px / Math.max(w.w, w.h)), c = document.createElement('canvas'); c.width = w.w * k; c.height = w.h * k; const g = c.getContext('2d');
  g.scale(k, k); g.fillStyle = '#f7f9f9'; g.fillRect(0, 0, w.w, w.h); g.strokeStyle = '#c3ced3'; g.lineWidth = .25; g.beginPath(); for (let x = 10; x < w.w; x += 10) { g.moveTo(x, 0); g.lineTo(x, w.h); } for (let y = 10; y < w.h; y += 10) { g.moveTo(0, y); g.lineTo(w.w, y); } g.stroke(); g.translate(w.w / 2, w.h / 2);
  for (const z of w.zones || []) { g.fillStyle = z.color; g.fillRect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h); if (z.label && z.label !== 'home') { g.fillStyle = 'rgba(20,40,45,.55)'; g.font = `700 ${z.w * .5}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(z.label, z.x, z.y + 1); } }
  g.strokeStyle = '#15181a'; g.lineJoin = 'round'; for (const l of w.lines || []) { g.lineWidth = l.w; g.beginPath(); l.pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }
  return c;
}
const mapTexture = w => { const t = new THREE.CanvasTexture(mapCanvas(w, cheap ? 1000 : 2000)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = cheap ? 2 : 8; return t; };
export class View {
  constructor(el, { level = 'auto', last } = {}) { // level: auto · 0 · 1 · 2, last: 지난번에 알맞았던 단계
    this.el = el; const probe = document.createElement('canvas').getContext('webgl2'), first = level === 'auto' ? last ?? guess(probe) : +level, r = this.r = new THREE.WebGLRenderer({ antialias: first > 0 || !soft(probe), powerPreference: 'high-performance' }); r.shadowMap.type = THREE.PCFShadowMap; el.appendChild(r.domElement); this.auto = level === 'auto'; this.lv = first; this.scale = 1; this.bots = {}; this.old = []; this.slow = 0; this.cnt = 0;
    probe?.getExtension('WEBGL_lose_context')?.loseContext(); r.domElement.addEventListener('webglcontextrestored', () => { this.dirty = true; });
    this.s = new THREE.Scene(); this.s.background = new THREE.Color('#d3dbe0'); this.cam = new THREE.PerspectiveCamera(38, 1, 1, 2000);
    this.s.add(this.hemi = new THREE.HemisphereLight('#ffffff', '#a9b6bb', .95)); const d = this.sun = new THREE.DirectionalLight('#fff8ee', 1.7); d.position.set(70, 150, 60); d.shadow.bias = -.0006; d.shadow.normalBias = .3; this.s.add(d);
    this.ctl = new OrbitControls(this.cam, r.domElement); this.ctl.maxPolarAngle = 1.5; this.ctl.enableDamping = true; this.ctl.addEventListener('start', () => { this.foc = null; if (this.mode !== 'O') { this.mode = 'O'; this.onmode?.('O'); } });
    r.toneMapping = THREE.NeutralToneMapping; this.mode = 'F'; this.pw = true;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 6, 32, 32, 32); q.addColorStop(0, 'rgba(25,35,40,.5)'); q.addColorStop(1, 'rgba(25,35,40,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); this.blob = new THREE.Mesh(new THREE.PlaneGeometry(25, 21), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.blob.rotation.set(-Math.PI / 2, 0, 0); this.s.add(this.blob); this.apply();
    this.trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e8601f' })); this.trail.frustumCulled = false; this.s.add(this.trail);
    new ResizeObserver(() => this.size()).observe(el); this.size();
    r.domElement.addEventListener('pointerdown', e => { this.pd = [e.clientX, e.clientY]; });
    r.domElement.addEventListener('pointerup', e => { if (!this.onpick || !this.pd || Math.hypot(e.clientX - this.pd[0], e.clientY - this.pd[1]) > 6) return; const b = r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam); for (const h of ray.intersectObject(this.bot.g, true)) { let o = h.object; while (o && !o.userData.part) o = o.parent; if (o) { this.onpick(o.userData.part); break; } } });
  }
  apply() { // 지금 단계에 맞게 그림자 · 재질 · 해상도 바꾸기
    const L = LEVEL[this.lv], d = this.sun; cheap = this.lv === 0; this.r.shadowMap.enabled = d.castShadow = L.shadow > 0; if (L.shadow) { d.shadow.map?.dispose(); d.shadow.map = null; d.shadow.mapSize.set(L.shadow, L.shadow); } this.blob.visible = cheap; this.r.setPixelRatio(Math.min(L.dpr, devicePixelRatio || 1) * this.scale);
    if (!cheap && !this.env) { const pm = new THREE.PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); } this.s.environment = cheap ? null : this.env; this.s.environmentIntensity = .45; this.hemi.intensity = cheap ? 2.75 : .95; if (this.sim) { const m = this.mode; this.load(this.sim, true); this.mode = m; } this.dirty = true;
  }
  pick() { const light = this.lv < 2 && !this.close, k = `${+light}${+cheap}${+!!this.cable}`, b = this.bots[k] ||= makeRobot(light, cheap, !!this.cable); if (this.bot !== b) { if (this.bot) this.s.remove(this.bot.g); this.bot = b; this.s.add(b.g); this.dirty = true; } } // 멀리서 달릴 때는 가벼운 모형
  quality(level, last) { this.auto = level === 'auto'; this.lv = this.auto ? last ?? guess(this.r.getContext()) : +level; this.scale = 1; this.slow = this.cnt = 0; this.apply(); this.size(); }
  pace(ms) { // 이어서 그리는 동안 걸린 시간을 재서 느리면 한 단계씩 낮춤
    if (!this.auto || ms > 700) return; if (++this.cnt <= 5) return; this.slow += ms; if (this.cnt < 35) return; const a = this.slow / 30; this.cnt = this.slow = 0; if (a < (this.lv ? 36 : 60)) return;
    if (this.lv) this.lv--; else if (this.scale > .55) this.scale -= .25; else return; this.apply(); this.size(); this.onlevel?.(this.lv);
  }
  size() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.dirty = true; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.sim && this.mode !== 'O') this.camera(true); }
  load(sim, keep) {
    this.sim = sim; this.pick(); const w = sim.w; if (this.field) { this.s.remove(this.field); this.field.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); }); }
    const f = this.field = new THREE.Group(); this.s.add(f); this.dyn = []; if (this.fsim !== sim) { this.fsim = sim; this.falls = new Map(); this.side = null; } this.sol = null; this.floor = w.boards ? -12 : w.ring ? -6 : -1;
    const fl = mesh(new THREE.PlaneGeometry(1200, 1200), mat('#aab4b8', { roughness: 1, envMapIntensity: .4 }), 0, this.floor, 0); fl.rotation.x = -Math.PI / 2; fl.castShadow = false; f.add(fl);
    if (w.boards) { const wood = mat('#d8b27a'), wood2 = mat('#cfa668'); w.boards.forEach(([a, b], i) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) + w.bw, q = mesh(new THREE.BoxGeometry(w.bw, 2, l), i % 2 ? wood : wood2, (a[0] + b[0]) / 2, -1 - i * .012, (a[1] + b[1]) / 2); q.rotation.y = -Math.atan2(b[0] - a[0], -(b[1] - a[1])); f.add(q); for (const p of [a, b]) f.add(box(6, 10, 6, mat('#a98a5c'), p[0], -7, p[1], .4)); });
      const disc = (p, c) => { const q = mesh(new THREE.CircleGeometry(8.5, 40), mat(c), p[0], .04, p[1]); q.rotation.x = -Math.PI / 2; q.castShadow = false; f.add(q); }; disc(w.nodes[0], '#f3a26b'); disc(w.nodes.at(-1), '#8fd3c0'); }
    else if (w.ring) { f.add(cyl(w.ring, 6, mat('#fafafa'), 0, -3, 0, 'y', 72)); const q = mesh(new THREE.CircleGeometry(w.ring - 5, 72), mat('#1d2123', { roughness: .8 }), 0, .03, 0); q.rotation.x = -Math.PI / 2; q.castShadow = false; f.add(q); }
    else { const q = mesh(new THREE.PlaneGeometry(w.w, w.h), mat({ slip: '#a9c6d6', carpet: '#c4a98c' }[sim.opt.floor] || '#c9cdcf', { map: mapTexture(w), roughness: .95, envMapIntensity: .5 }), 0, 0, 0); q.rotation.x = -Math.PI / 2; q.castShadow = false; f.add(q); }
    for (const b of sim.boxes) { const g = new THREE.Group(); if (b.kind === 'tower') { const m = mat(b.color); g.add(box(b.w, 1, 12, m, 0, 19.5, b.d / 2 - 6), box(b.w, 20, 1, m, 0, 10, -b.d / 2 + .5), box(1, 20, b.d, m, -b.w / 2 + .5, 10, 0), box(1, 20, b.d, m, b.w / 2 - .5, 10, 0), box(b.w, 1, 12, mat('#f0f3f5'), 0, 19.5, 0)); } else g.add(box(b.w, b.H, b.d, mat(b.color), 0, b.H / 2, 0, .4)); g.position.set(b.x, 0, b.y); g.rotation.y = -(b.h || 0); f.add(g); this.dyn.push([b, g]); }
    if (sim.opp) { this.opp = oppBot(); f.add(this.opp); } else this.opp = null;
    this.ball = w.track && w.zones?.some(z => z.id === 'home') && w.boxes?.[0]?.kind === 'tower' ? mesh(new THREE.SphereGeometry(2, 20, 16), mat('#ff8a1f'), 0, 0, 0) : null; if (this.ball) f.add(this.ball);
    const S = Math.max(w.w, w.h) * .75, c = this.sun.shadow.camera; c.left = c.bottom = -S; c.right = c.top = S; c.near = 10; c.far = 420; c.updateProjectionMatrix(); this.span = [w.w, w.h]; this.dirty = true; if (!keep) this.camera(true);
  }
  setMode(m) { this.mode = m; this.camera(true); }
  camera(jump, dt = .016) {
    const s = this.sim; if (!s) return; if (this.mode === 'O' && !this.foc) return this.ctl.update();
    let p, t; const k = Math.tan(this.cam.fov * Math.PI / 360), a = this.cam.aspect;
    const F = s.fail === 'fall' && !this.close && this.falls?.get(s); // 떨어지면 옆에서 가까이 보여 줌(판이 가리지 않는 바깥쪽에서)
    if (F) { const g = s.gs[0] + s.gs[1] < 0 ? -1 : 1, q = this.side ||= [Math.sin(s.h) * g, -Math.cos(s.h) * g], z = 46 * Math.max(1, 1.1 / a); p = [F.p.x + (q[0] * .55 - q[1] * .7) * z, 26 * Math.max(1, 1.1 / a), F.p.z + (q[1] * .55 + q[0] * .7) * z]; t = [F.p.x, -3, F.p.z]; }
    else if (this.foc) { const c = Math.cos(s.h), n = Math.sin(s.h), t2 = q => [q[0] * c - q[2] * n + s.x, q[1], q[0] * n + q[2] * c + s.y], q = Math.max(1, 1.1 / a), [f, o] = this.foc; p = t2(f.map((v, i) => o[i] + (v - o[i]) * q)); t = t2(o); }
    else if (this.close) { p = [-13.5, 15, -19]; t = [0, 4.6, 0]; const q = Math.max(1, 1.15 / a); p = p.map(v => v * q); }
    else if (this.mode === 'T') { const h = Math.max(this.span[1] / 2 / k, this.span[0] / 2 / k / a) * 1.04; p = [0, h, .01]; t = [0, 0, 0]; }
    else { const W = this.span[0], H = this.span[1], far = Math.max(H / 2 / k, W / 2 / k / a); const cx = s.x * .5, cy = s.y * .5; p = [cx, Math.min(far * .62, 125) * Math.max(1, .9 / a), cy + Math.min(far * .62, 125) * Math.max(1, .9 / a)]; t = [cx, 0, cy]; }
    const e = jump ? 1 : 1 - Math.exp(-dt * 5); this.cam.position.lerp(new THREE.Vector3(...p), e); this.ctl.target.lerp(new THREE.Vector3(...t), e); this.cam.lookAt(this.ctl.target); if (jump) this.ctl.update();
  }
  draw(dt, now = 0) { // 그렸으면 true. 바뀐 것이 없으면 그리지 않음
    if (now) { if (now - this.at < LEVEL[this.lv].gap) { this.rest = (this.rest || 0) + dt; return false; } dt += this.rest || 0; this.rest = 0; }
    const s = this.sim, b = this.bot; if (!s) return; const off = s.fail === 'fall' || s.fail === 'ring', B = off && this.drop(s, dt);
    if (B) B.pose(b.g); else { b.g.position.set(s.x, 0, s.y); b.g.rotation.set(0, -s.h, 0, 'YXZ'); } b.wheels.forEach((w, i) => { w.rotation.x = -s.spin[i] - (B ? B.roll[i] : 0); });
    b.press(s.bl, s.br); b.led.color.set(this.pw ? '#3be06a' : '#3a4440'); b.led.emissive.set(this.pw ? '#22d455' : '#000000'); b.led.emissiveIntensity = 1.6; b.knob(this.pw); if (this.cable) this.wire(b, dt);
    for (const [o, g] of this.dyn) if (s.outBoxes?.includes(o)) this.drop(s, dt, o, [o.w, o.H, o.d]).pose(g); else g.position.set(o.x, 0, o.y);
    if (this.opp) { const o = s.opp; if (o.out) this.drop(s, dt, o, [16, 10, 18]).pose(this.opp); else { this.opp.position.set(o.x, 0, o.y); this.opp.rotation.set(0, -o.h, 0, 'YXZ'); } }
    if (this.ball) { if (s.mem.ball) { const t = s.w.boxes[0]; this.ball.position.set(t.x, 2, t.y - 2); } else { const p = s.at(0, 1); this.ball.position.set(p[0], 12.4, p[1]); } }
    if (this.n !== s.trail.length || this.ts !== s) { this.n = s.trail.length; this.ts = s; const a = new Float32Array(Math.max(2, s.trail.length) * 3); s.trail.forEach((q, i) => { a[i * 3] = q[0]; a[i * 3 + 1] = .15; a[i * 3 + 2] = q[1]; }); this.trail.geometry.dispose(); this.trail.geometry = new THREE.BufferGeometry(); this.trail.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); this.trail.visible = s.trail.length > 1; }
    this.camera(false, dt); this.blob.position.set(s.x, .06 + b.g.position.y, s.y); this.blob.rotation.z = -s.h; this.blob.visible = this.lv === 0 && !off;
    const k = [s.x, s.y, s.h, s.spin[0], s.spin[1], +off, +s.bl, +s.br, +this.pw, s.trail.length, s.opp?.x || 0, s.opp?.y || 0, s.opp?.h || 0, +!!s.opp?.out, +!!s.mem.ball, ...this.cam.position.toArray(), ...this.cam.quaternion.toArray().map(v => v * 50)]; for (const [o] of this.dyn) k.push(o.x, o.y, s.outBoxes?.includes(o) ? 1 : 0);
    const K = this.key; if (!this.dirty && K && K.length === k.length && k.every((v, i) => Math.abs(v - K[i]) < .004)) { this.at = 0; return false; }
    this.key = k; this.dirty = false; if (now) { if (this.at) this.pace(now - this.at); this.at = now; } this.r.render(this.s, this.cam); return true;
  }
  drop(s, dt, o, size) { // 떨어지는 장면: 벗어난 순간의 속도를 이어받아 한 번 계산해 두고 이어감 (o 없음 = 로봇, 있으면 밀려난 상자 · 상대)
    const S = this.sol ||= solids(s.w, this.floor); let f = this.falls.get(o || s); if (!f) {
      const at = o || s, l = Math.hypot(at.x, at.y) || 1, k = s.w.ring ? (o ? 16 : 8) / l : 0, out = { x: at.x, z: at.y, h: at.h || 0, vx: at.x * k, vz: at.y * k }; // 스모: 밀리던 방향(바깥)으로
      f = o ? new Fall(boxShape(...size), S, { ...out, v: o.v || 0 }) : new Fall(robotShape(), S, { ...out, v: (s.gs[0] + s.gs[1]) / 2, om: s.spinNow || 0, drive: s.gs.map(v => v / s.floor.roll) }); this.falls.set(o || s, f); }
    if (!f.done) { f.run(dt); this.dirty = true; } return f;
  }
  /* 전원 수업: 선 꽂기 움직임. cable = { 선 이름: 0 빠짐 ~ 1 꽂힘 } */
  cables(on, n = 0) { this.cable = on ? Object.fromEntries(STEPS.flatMap((s, i) => s.map(id => [id, i < n ? 1 : 0]))) : null; this.play = []; this.flow = 0; this.kn = null; this.dirty = true; }
  plugIn(i) { if (!this.cable) return; for (const q of this.play) this.cable[q] = 1; const still = matchMedia('(prefers-reduced-motion:reduce)').matches; this.play = []; this.kn = null; this.mark('c' + i);
    if (i < 3) { for (const id of STEPS[i]) this.cable[id] = still ? 1 : 0; if (!still) this.play = [...STEPS[i]]; this.wait = .55; } else if (!still) { this.kn = -.6; this.flow = 0; } this.dirty = true; }
  wire(b, dt) {
    dt = Math.min(dt, .1); if (this.wait > 0) this.wait -= dt; else if (this.play.length) { const id = this.play[0]; this.cable[id] = Math.min(1, this.cable[id] + dt / .95); if (this.cable[id] === 1) { this.play.shift(); this.wait = .12; } } if (this.play.length) this.dirty = true;
    for (const id in this.cable) b.plug(id, this.cable[id]);
    if (!this.glow) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 1, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(.25, 'rgba(255,255,255,.65)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const tx = new THREE.CanvasTexture(c), sp = c => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: c, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); this.s.add(s); return s; }; this.glow = sp('#3dff7a'); this.sparks = Array.from({ length: 14 }, () => sp('#ffb000')); }
    let lit = this.pw; if (this.kn !== null) { this.kn += dt; const k = THREE.MathUtils.smoothstep(this.kn, 0, .35); b.knob(false); b.knobAt(k); lit = this.kn > .4; this.dirty = true; if (this.kn > .4) this.flow = Math.min(3.6, this.flow + dt); if (this.flow >= 3.6) { this.kn = null; this.mark('all'); } }
    if (!lit) { b.led.color.set('#3a4440'); b.led.emissive.set('#000'); } const T = this.flow, W = (p) => b.g.localToWorld(p), G = this.glow; G.visible = lit; if (lit) { W(G.position.set(...b.ledAt)); G.scale.setScalar(1.5 + (this.kn !== null ? 1.6 * Math.exp(-T * 2.2) + .25 * Math.sin(T * 9) * Math.exp(-T) : 0)); }
    this.sparks.forEach((s, i) => { const id = ['batt', 'm1', 'm2', 'us', 'line', 'bumpL', 'bumpR'][i >> 1], t = (id === 'batt' ? T : T - 1) * .75 - (i & 1) * .45; s.visible = this.kn !== null && t > 0 && t < 1; if (s.visible) { W(b.wires[id].curve.getPoint(id === 'batt' ? t : 1 - t, s.position)); s.scale.setScalar(1.25); } }); // 전기: 배터리 → 보드 → 모터 · 센서
  }
  mark(k) { this.foc = k ? this.bot.focus[k] : null; }
  headPos() { const v = new THREE.Vector3(this.sim.x, 14, this.sim.y).project(this.cam); return [(v.x + 1) / 2 * this.el.clientWidth, (1 - v.y) / 2 * this.el.clientHeight]; }
}

/* WebGL2 가 없는 기기: 위에서 본 평면 그림으로 대신함 (수업은 똑같이 됨) */
export class View2D {
  constructor(el) { this.el = el; this.flat = true; this.c = el.appendChild(document.createElement('canvas')); this.c.style.cssText = 'display:block;width:100%;height:100%'; this.mode = 'T'; this.pw = true; new ResizeObserver(() => this.size()).observe(el); this.size(); }
  size() { const d = Math.min(1.5, devicePixelRatio || 1); this.c.width = this.el.clientWidth * d; this.c.height = this.el.clientHeight * d; this.dirty = true; } quality() {} cables() {} plugIn(i) { this.mark(['motor', 'us', 'batt', 'board'][i]); } setMode(m) { this.mode = m; this.dirty = true; } mark(k) { this.foc = k; this.dirty = true; }
  load(sim) { this.sim = sim; const w = sim.w; this.map = w.boards || w.ring ? null : mapCanvas(w, 1000); this.dirty = true; }
  fit() { const w = this.sim.w, W = this.c.width, H = this.c.height, z = this.close ? 34 : 0; return z ? Math.min(W, H) / z : Math.min(W / w.w, H / w.h) * .96; }
  draw(dt, now) {
    const s = this.sim; if (!s || !this.c.width) return false; const k = [s.x, s.y, s.h, +s.bl, +s.br, +this.pw, s.trail.length, s.opp?.x, s.opp?.y, s.opp?.h, ...s.boxes.flatMap(b => [b.x, b.y, b.h])].join(); if (!this.dirty && k === this.key) return false; this.key = k; this.dirty = false;
    const g = this.c.getContext('2d'), z = this.fit(), w = s.w; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#d3dbe0'; g.fillRect(0, 0, this.c.width, this.c.height); g.setTransform(z, 0, 0, z, this.c.width / 2, this.c.height / 2); if (this.close) g.translate(-s.x, -s.y);
    if (this.map) g.drawImage(this.map, -w.w / 2, -w.h / 2, w.w, w.h); if (w.ring) { g.fillStyle = '#fafafa'; g.beginPath(); g.arc(0, 0, w.ring, 0, 7); g.fill(); g.fillStyle = '#1d2123'; g.beginPath(); g.arc(0, 0, w.ring - 5, 0, 7); g.fill(); }
    if (w.boards) { g.strokeStyle = '#d8b27a'; g.lineWidth = w.bw; g.lineCap = 'square'; for (const [a, b] of w.boards) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } [[w.nodes[0], '#f3a26b'], [w.nodes.at(-1), '#8fd3c0']].forEach(([p, c]) => { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], 8.5, 0, 7); g.fill(); }); }
    if (s.trail.length > 1) { g.strokeStyle = '#e8601f'; g.lineWidth = .6; g.beginPath(); s.trail.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }
    const at = (x, y, h, f) => { g.save(); g.translate(x, y); g.rotate(h || 0); f(); g.restore(); }, R = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); };
    for (const b of s.boxes) at(b.x, b.y, b.h, () => R(b.color || '#8aa', -b.w / 2, -b.d / 2, b.w, b.d)); if (s.opp) at(s.opp.x, s.opp.y, s.opp.h, () => { R('#23272b', -8, -8, 16, 16); R('#b23a48', -6, -8, 12, 16); R('#fff', -3, -7, 6, 2); });
    const F = { motor: 'motor', batt: 'batt', board: 'board', us: 'us', line: 'line', bump: 'bump' }, on = (n, c) => this.foc === F[n] ? '#ff7a2a' : c;
    at(s.x, s.y, s.h, () => { R('#26292b', -9, -2.8, 2.8, 5.6); R('#26292b', 6.2, -2.8, 2.8, 5.6); R(on('motor', '#c9ced2'), -6, -2, 12, 4); R('#969696', -5.4, -5.5, 10.8, 13); R(on('batt', '#1f49c4'), -3.4, 2, 6.8, 5); R(on('board', '#eef1f8'), -2.7, -3.4, 5.4, 5); R(this.pw ? '#3be06a' : '#3a4440', 1, -2.6, .8, .8); R(on('us', '#b9bec2'), -2.4, -6.6, 1.9, 1.4); R(on('us', '#b9bec2'), .5, -6.6, 1.9, 1.4); R(on('line', '#d6403a'), -1, -5, 2, 1.2); R(s.bl ? '#ff4b1f' : on('bump', '#26343c'), -7.5, -6.2, 4.5, 1); R(s.br ? '#ff4b1f' : on('bump', '#26343c'), 3, -6.2, 4.5, 1); }); return true;
  }
  headPos() { const z = this.fit() * this.el.clientWidth / this.c.width; return [this.el.clientWidth / 2 + this.sim.x * z, this.el.clientHeight / 2 + (this.sim.y - 9) * z]; }
}
export const makeView = (el, o) => { try { if (!document.createElement('canvas').getContext('webgl2')) throw 0; return new View(el, o); } catch { el.querySelector('canvas')?.remove(); return new View2D(el); } };
