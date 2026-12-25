// view.js — 3D 화면 (three.js). 지도 x→X, y→Z, 단위 cm
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeRobot } from './robot.js';
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .62, metalness: .05, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; return q; };
const box = (w, h, d, m, x, y, z, r = .25) => mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z);
const cyl = (r, l, m, x, y, z, ax = 'x', n = 28) => { const q = mesh(new THREE.CylinderGeometry(r, r, l, n), m, x, y, z); if (ax === 'x') q.rotation.z = Math.PI / 2; if (ax === 'z') q.rotation.x = Math.PI / 2; return q; };

function oppBot() { const g = new THREE.Group(), c = mat('#b23a48'), d = mat('#23272b'); g.add(box(12, 4.5, 16, c, 0, 4.6, 0, .8), box(9, 3, 9, mat('#7d2632'), 0, 8, 1, .8)); const w = box(14, 3.6, 1, mat('#d9dde0'), 0, 2.6, -8.3, .2); w.rotation.x = -.3; g.add(w); for (const s of [-1, 1]) for (const z of [-4.5, 4.5]) g.add(cyl(3, 2.2, d, s * 6.9, 3, z)); for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(.9, 12, 10), mat('#ffffff', { emissive: '#ffd34d', emissiveIntensity: .5 }), s * 2.2, 8.4, -3.8)); return g; }

function mapTexture(w) {
  const k = Math.min(10, 2000 / Math.max(w.w, w.h)), c = document.createElement('canvas'); c.width = w.w * k; c.height = w.h * k; const g = c.getContext('2d');
  g.scale(k, k); g.fillStyle = '#f7f9f9'; g.fillRect(0, 0, w.w, w.h); g.strokeStyle = '#c3ced3'; g.lineWidth = .25; g.beginPath(); for (let x = 10; x < w.w; x += 10) { g.moveTo(x, 0); g.lineTo(x, w.h); } for (let y = 10; y < w.h; y += 10) { g.moveTo(0, y); g.lineTo(w.w, y); } g.stroke(); g.translate(w.w / 2, w.h / 2);
  for (const z of w.zones || []) { g.fillStyle = z.color; g.fillRect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h); if (z.label && z.label !== 'home') { g.fillStyle = 'rgba(20,40,45,.55)'; g.font = `700 ${z.w * .5}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(z.label, z.x, z.y + 1); } }
  g.strokeStyle = '#15181a'; g.lineJoin = 'round'; for (const l of w.lines || []) { g.lineWidth = l.w; g.beginPath(); l.pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export class View {
  constructor(el) {
    this.el = el; const r = this.r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); el.appendChild(r.domElement);
    this.s = new THREE.Scene(); this.s.background = new THREE.Color('#d3dbe0'); this.cam = new THREE.PerspectiveCamera(38, 1, 1, 2000);
    this.s.add(new THREE.HemisphereLight('#ffffff', '#a9b6bb', .95)); const d = this.sun = new THREE.DirectionalLight('#fff8ee', 1.7); d.position.set(70, 150, 60); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -.0006; d.shadow.normalBias = .3; this.s.add(d);
    this.ctl = new OrbitControls(this.cam, r.domElement); this.ctl.maxPolarAngle = 1.5; this.ctl.enableDamping = true; this.ctl.addEventListener('start', () => { this.foc = null; if (this.mode !== 'O') { this.mode = 'O'; this.onmode?.('O'); } });
    const pm = new THREE.PMREMGenerator(r); this.s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; this.s.environmentIntensity = .45; r.toneMapping = THREE.NeutralToneMapping; this.bot = makeRobot(); this.ready = this.bot.ready; this.s.add(this.bot.g); this.mode = 'F'; this.pw = true;
    this.trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e8601f' })); this.trail.frustumCulled = false; this.s.add(this.trail);
    new ResizeObserver(() => this.size()).observe(el); this.size();
    r.domElement.addEventListener('pointerdown', e => { this.pd = [e.clientX, e.clientY]; });
    r.domElement.addEventListener('pointerup', e => { if (!this.onpick || !this.pd || Math.hypot(e.clientX - this.pd[0], e.clientY - this.pd[1]) > 6) return; const b = r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam); for (const h of ray.intersectObject(this.bot.g, true)) { let o = h.object; while (o && !o.userData.part) o = o.parent; if (o) { this.onpick(o.userData.part); break; } } });
  }
  size() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.sim && this.mode !== 'O') this.camera(true); }
  load(sim) {
    this.sim = sim; const w = sim.w; if (this.field) { this.s.remove(this.field); this.field.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); }); }
    const f = this.field = new THREE.Group(); this.s.add(f); this.dyn = []; this.fall = 0; this.floor = w.boards ? -12 : w.ring ? -6 : -1;
    const fl = mesh(new THREE.PlaneGeometry(1200, 1200), mat('#aab4b8', { roughness: 1, envMapIntensity: .4 }), 0, this.floor, 0); fl.rotation.x = -Math.PI / 2; fl.castShadow = false; f.add(fl);
    if (w.boards) { const wood = mat('#d8b27a'), wood2 = mat('#cfa668'); w.boards.forEach(([a, b], i) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) + w.bw, q = mesh(new THREE.BoxGeometry(w.bw, 2, l), i % 2 ? wood : wood2, (a[0] + b[0]) / 2, -1 - i * .012, (a[1] + b[1]) / 2); q.rotation.y = -Math.atan2(b[0] - a[0], -(b[1] - a[1])); f.add(q); for (const p of [a, b]) f.add(box(6, 10, 6, mat('#a98a5c'), p[0], -7, p[1], .4)); });
      const disc = (p, c) => { const q = mesh(new THREE.CircleGeometry(8.5, 40), mat(c), p[0], .04, p[1]); q.rotation.x = -Math.PI / 2; q.castShadow = false; f.add(q); }; disc(w.nodes[0], '#f3a26b'); disc(w.nodes.at(-1), '#8fd3c0'); }
    else if (w.ring) { f.add(cyl(w.ring, 4, mat('#fafafa'), 0, -2, 0, 'y', 72)); const q = mesh(new THREE.CircleGeometry(w.ring - 5, 72), mat('#1d2123', { roughness: .8 }), 0, .03, 0); q.rotation.x = -Math.PI / 2; q.castShadow = false; f.add(q); }
    else { const q = mesh(new THREE.PlaneGeometry(w.w, w.h), new THREE.MeshStandardMaterial({ map: mapTexture(w), roughness: .95, color: '#c9cdcf', envMapIntensity: .5 }), 0, 0, 0); q.rotation.x = -Math.PI / 2; q.castShadow = false; f.add(q); }
    for (const b of sim.boxes) { const g = new THREE.Group(); if (b.kind === 'tower') { const m = mat(b.color); g.add(box(b.w, 1, 12, m, 0, 19.5, b.d / 2 - 6), box(b.w, 20, 1, m, 0, 10, -b.d / 2 + .5), box(1, 20, b.d, m, -b.w / 2 + .5, 10, 0), box(1, 20, b.d, m, b.w / 2 - .5, 10, 0), box(b.w, 1, 12, mat('#f0f3f5'), 0, 19.5, 0)); } else g.add(box(b.w, b.H, b.d, mat(b.color), 0, b.H / 2, 0, .4)); g.position.set(b.x, 0, b.y); g.rotation.y = -(b.h || 0); f.add(g); this.dyn.push([b, g]); }
    if (sim.opp) { this.opp = oppBot(); f.add(this.opp); } else this.opp = null;
    this.ball = w.track && w.zones?.some(z => z.id === 'home') && w.boxes?.[0]?.kind === 'tower' ? mesh(new THREE.SphereGeometry(2, 20, 16), mat('#ff8a1f'), 0, 0, 0) : null; if (this.ball) f.add(this.ball);
    const S = Math.max(w.w, w.h) * .75, c = this.sun.shadow.camera; c.left = c.bottom = -S; c.right = c.top = S; c.near = 10; c.far = 420; c.updateProjectionMatrix(); this.span = [w.w, w.h]; this.draw(0); this.camera(true);
  }
  setMode(m) { this.mode = m; this.camera(true); }
  camera(jump) {
    const s = this.sim; if (!s) return; if (this.mode === 'O' && !this.foc) return this.ctl.update();
    let p, t; const k = Math.tan(this.cam.fov * Math.PI / 360), a = this.cam.aspect;
    if (this.foc) { const c = Math.cos(s.h), n = Math.sin(s.h), t2 = q => [q[0] * c - q[2] * n + s.x, q[1], q[0] * n + q[2] * c + s.y], q = Math.max(1, 1.1 / a), [f, o] = this.foc; p = t2(f.map((v, i) => o[i] + (v - o[i]) * q)); t = t2(o); }
    else if (this.close) { p = [-13.5, 15, -19]; t = [0, 4.6, 0]; const q = Math.max(1, 1.15 / a); p = p.map(v => v * q); }
    else if (this.mode === 'T') { const h = Math.max(this.span[1] / 2 / k, this.span[0] / 2 / k / a) * 1.04; p = [0, h, .01]; t = [0, 0, 0]; }
    else { const W = this.span[0], H = this.span[1], far = Math.max(H / 2 / k, W / 2 / k / a); const cx = s.x * .5, cy = s.y * .5; p = [cx, Math.min(far * .62, 125) * Math.max(1, .9 / a), cy + Math.min(far * .62, 125) * Math.max(1, .9 / a)]; t = [cx, 0, cy]; }
    const e = jump ? 1 : .08; this.cam.position.lerp(new THREE.Vector3(...p), e); this.ctl.target.lerp(new THREE.Vector3(...t), e); this.cam.lookAt(this.ctl.target); if (jump) this.ctl.update();
  }
  draw(dt) {
    const s = this.sim, b = this.bot; if (!s) return; if (s.fail === 'fall' || s.fail === 'ring') this.fall = Math.min(1, this.fall + dt * 2.4);
    b.g.position.set(s.x, this.fall * this.fall * (this.floor + 2), s.y); b.g.rotation.set(this.fall * .5, -s.h, this.fall * .35, 'YXZ'); b.wheels.forEach((w, i) => { w.rotation.x = -s.spin[i]; });
    b.press(s.bl, s.br); b.led.color.set(this.pw ? '#3be06a' : '#3a4440'); b.led.emissive.set(this.pw ? '#22d455' : '#000000'); b.led.emissiveIntensity = 1.6; b.knob(this.pw);
    for (const [o, g] of this.dyn) { const out = s.outBoxes?.includes(o); g.position.set(o.x, out ? this.floor : 0, o.y); }
    if (this.opp) { const o = s.opp; this.opp.position.set(o.x, o.out ? this.floor + 1 : 0, o.y); this.opp.rotation.set(o.out ? .5 : 0, -o.h, o.out ? .4 : 0, 'YXZ'); }
    if (this.ball) { if (s.mem.ball) { const t = s.w.boxes[0]; this.ball.position.set(t.x, 2, t.y - 2); } else { const p = s.at(0, 1); this.ball.position.set(p[0], 12.4, p[1]); } }
    if (this.n !== s.trail.length || this.ts !== s) { this.n = s.trail.length; this.ts = s; const a = new Float32Array(Math.max(2, s.trail.length) * 3); s.trail.forEach((q, i) => { a[i * 3] = q[0]; a[i * 3 + 1] = .15; a[i * 3 + 2] = q[1]; }); this.trail.geometry.dispose(); this.trail.geometry = new THREE.BufferGeometry(); this.trail.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); this.trail.visible = s.trail.length > 1; }
    this.camera(); this.r.render(this.s, this.cam);
  }
  mark(k) { this.foc = k ? this.bot.focus[k] : null; }
  headPos() { const v = new THREE.Vector3(this.sim.x, 14, this.sim.y).project(this.cam); return [(v.x + 1) / 2 * this.el.clientWidth, (1 - v.y) / 2 * this.el.clientHeight]; }
}
