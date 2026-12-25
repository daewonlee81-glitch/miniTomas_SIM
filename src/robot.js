// robot.js — 미니토마스 모형: 레고 규격 차체(robot-geo.js) + 보드 · 센서 · 배터리 · 배선(실물 사진을 보고 만든 정밀 모형). 단위 cm
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { MESH, BIN } from './robot-geo.js';
let lite = false; const seg = n => lite ? Math.max(6, Math.round(n * .4)) : n; // 가벼운 모형은 둥근 면을 거칠게
const cache = {}, M = (color, o = {}) => cache[color + JSON.stringify(o)] || (cache[color + JSON.stringify(o)] = new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: 0, ...o }));
const metal = (c = '#cfd4d8') => M(c, { metalness: .9, roughness: .28 }), PLA = c => M(c, { roughness: .42 });
const mesh = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; return q; };
const at = (o, x, y, z) => (o.position.set(x, y, z), o);
const box = (w, h, d, m, x, y, z, r = 0) => at(mesh(r && !lite ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), m), x, y, z);
const cyl = (r, h, m, x, y, z, ax = 'y', n = 24, r2 = r) => { const q = at(mesh(new THREE.CylinderGeometry(r2, r, h, n > 8 ? seg(n) : n), m), x, y, z); if (ax === 'x') q.rotation.z = -Math.PI / 2; if (ax === 'z') q.rotation.x = -Math.PI / 2; return q; };
const grp = (...a) => { const g = new THREE.Group(); g.add(...a); return g; };
const tube = (pts, r, c) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', .35), pts.length * (lite ? 4 : 10), r, lite ? 4 : 7), M(c, { roughness: .6 }));

/* 기판: 바깥선 + 구멍 + 인쇄 (mm). u 오른쪽, v 아래쪽 = 화면 기준. 결과는 눕힌 판(윗면 +y, v → +z) */
function pcb(outline, holes, w, h, draw, t = .16) {
  const s = new THREE.Shape(outline.map(p => new THREE.Vector2(p[0] / 10, -p[1] / 10))); for (const [x, y, r] of holes) { const q = new THREE.Path(); q.absarc(x / 10, -y / 10, r / 10, 0, Math.PI * 2); s.holes.push(q); }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: lite ? 5 : 14 }), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 10 / w + .5, p.getY(i) * 10 / h + .5);
  const k = Math.min(24, 1600 / Math.max(w, h)), c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.scale(k, k); x.translate(w / 2, h / 2); x.fillStyle = '#eef1f8'; x.fillRect(-w, -h, w * 2, h * 2);
  for (const [a, b, r, pad] of holes) if (pad) { x.fillStyle = '#c9c4b0'; x.beginPath(); x.arc(a, b, pad, 0, 7); x.fill(); x.fillStyle = '#8f8b7c'; for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(a + Math.cos(i * .785) * (r + pad) / 2, b + Math.sin(i * .785) * (r + pad) / 2, .22, 0, 7); x.fill(); } }
  x.fillStyle = x.strokeStyle = '#1c2024'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = .3;
  const T = (s, a, b, z = 2, rot = 0, col = '#1c2024') => { x.save(); x.translate(a, b); x.rotate(rot * Math.PI / 180); x.fillStyle = col; x.font = `600 ${z}px "Arial Narrow",Arial,sans-serif`; x.fillText(s, 0, 0); x.restore(); };
  const gear = (a, b, r) => { x.save(); x.translate(a, b); x.fillStyle = '#1c2024'; x.beginPath(); for (let i = 0; i < 32; i++) { const q = i / 32 * Math.PI * 2, e = i % 4 < 2 ? r : r * .74; x.lineTo(Math.cos(q) * e, Math.sin(q) * e); } x.fill(); x.fillStyle = '#eef1f8'; x.beginPath(); x.arc(0, 0, r * .34, 0, 7); x.fill(); x.fillRect(-r * .16, 0, r * .32, r * 1.1); x.restore(); };
  const tag = (s, a, b, r = 1.8) => { x.fillStyle = '#1c2024'; x.fillRect(a - r, b - r, r * 2, r * 2); T(s, a, b + .15, r * 1.7, 0, '#fff'); };
  draw({ x, T, gear, tag }); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const q = mesh(g, [new THREE.MeshStandardMaterial({ map: tx, roughness: .42 }), M('#d6d3b4', { roughness: .7 })]); q.rotation.x = -Math.PI / 2; q.position.y = 0; const o = grp(q); o.userData.top = t; return o;
}
const rr = (w, h, c) => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2 - c * .3, -h / 2 + c * .3], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c * .3, h / 2 - c * .3], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2 + c * .3, h / 2 - c * .3], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c], [-w / 2 + c * .3, -h / 2 + c * .3]];
// XH2.54 커넥터 (입구 +x 쪽, 가운데 아래가 원점)
function xh(n, c = '#e9dfbe') { const m = PLA(c), L = .25 * n + .24, g = new THREE.Group(); g.add(box(.57, .1, L, m, 0, .05, 0), box(.08, .6, L, m, -.245, .35, 0), box(.57, .6, .08, m, 0, .35, L / 2 - .04), box(.57, .6, .08, m, 0, .35, -L / 2 + .04), box(.57, .08, L, m, 0, .62, 0)); g.add(box(.08, .6, .16, m, .245, .35, L / 2 - .12), box(.08, .6, .16, m, .245, .35, -L / 2 + .12), box(.08, .18, L, m, .245, .16, 0)); for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * .25; g.add(box(.42, .064, .064, metal('#d9c98a'), 0, .34, z), box(.2, .05, .064, metal(), -.38, .025, z)); } return g; }
// 3색 핀헤더 4 × 3
function header(cols) { const g = new THREE.Group(); cols.forEach((c, j) => { for (let i = 0; i < 4; i++) { const x = (j - 1) * .254, z = (i - 1.5) * .254; g.add(box(.24, .25, .24, PLA(c), x, .125, z, .03), box(.064, .86, .064, metal('#d8cfa6'), x, .5, z)); } }); return g; }
function button() { return grp(box(.6, .1, .6, PLA('#24272a'), 0, .05, 0), box(.6, .24, .6, PLA('#2b2e31'), 0, .2, 0), box(.58, .04, .58, metal('#c3c7ca'), 0, .34, 0), ...[-1, 1].flatMap(a => [-1, 1].map(b => cyl(.05, .04, PLA('#1b1d1f'), a * .21, .37, b * .21))), ...[-1, 1].flatMap(a => [-1, 1].map(b => box(.14, .05, .08, metal(), a * .36, .03, b * .22))), cyl(.17, .3, PLA('#17191b'), 0, .5, 0, 'y', 20, .16)); }
function cap() { return grp(box(.66, .1, .66, PLA('#1b1d1f'), 0, .05, 0, .02), cyl(.31, .5, metal('#c4c9cd'), 0, .35, 0, 'y', 32), cyl(.3, .02, M('#e6e9eb', { metalness: .6, roughness: .35 }), 0, .605, 0, 'y', 32), box(.2, .006, .5, PLA('#26292c'), -.17, .618, 0)); }

export function mainBoard() {
  const o = [[-27, -26], [-22, -34], [22, -34], [27, -27], [27, 29], [22, 34], [14, 34], [11, 31.5], [-13, 31.5], [-17, 34], [-22, 32], [-22, 27], [-27, 24]];
  const g = pcb(o, [[-9, -30.5, 1.6, 2.6], [22.5, -25.5, 1.6, 2.6], [-18, 28, 1.6, 2.6], [15, 30, 1.6, 2.6], [-13.5, -20, 1.5, 0], [17.5, -11, 1.5, 0], [-13.5, 9.5, 1.5, 0], [14, 19.5, 1.5, 0]], 54, 68, ({ x, T, gear, tag }) => {
    T('ON • OFF', -14.6, -28, 1.7, -90); T('+7-15V', 2, -19.4, 2.1); gear(-3.6, -16.5, 2.5); T('ESP32 IOT', 4.6, -15, 2.2); T('& ROBOT', 4, -12.2, 2.2); T('S', 13, -17.6, 1.8); T('PWR', 14, -14.6, 1.8); T('RST', 22.4, -20.6, 1.7);
    x.setLineDash([.9, .6]); x.strokeRect(-6.6, 8.2, 14, 7); x.setLineDash([]); T('I2C SDA-21', .4, 10.3, 2.1); T('SCL-22', .4, 13.2, 2.1); T('miniTomas', -2, 18.2, 3); tag('A', -11.4, 18, 1.6);
    ['26', '25', '33', '32'].forEach((s, i) => T(s, -14.6, 1 + i * 2.54 - 3.8, 1.7)); ['35', '34', '39', '36'].forEach((s, i) => T(s, -14.6, 14.6 + i * 2.54 - 3.8, 1.7)); ['12', '13', '14', '15'].forEach((s, i) => T(s, -17.2, -19 + i * 3.9, 1.7)); ['19', '18', '17', '16'].forEach((s, i) => T(s, 17.6, -6.4 + i * 3.9, 1.7));
    T('3V3 · V · S', -21, 21, 1.5); T('S · V · G', 21, 10.2, 1.5); T('27', 13.6, 26.4, 1.7); T('0', -11, 29, 2.6); T('2', -2, 29, 2.6); T('4', 7, 29, 2.6); x.fillStyle = '#a9b2c4'; for (let i = 0; i < 46; i++) { x.beginPath(); x.arc(((i * 37) % 44) - 22, ((i * 53) % 60) - 30, .2, 0, 7); x.fill(); }
  });
  const y = .16, put = (m, u, v, r = 0) => { m.position.set(u / 10, y, v / 10); m.rotation.y = r; g.add(m); return m; }, P = g.userData.port = {};
  // 전원 스위치 · DC 잭 · USB-C
  put(grp(box(.6, .5, 1.25, PLA('#26292c'), 0, .25, 0), box(.63, .26, 1.28, metal('#c2c6c9'), 0, .4, 0), box(.36, .02, .8, PLA('#17191b'), 0, .54, 0)), -20.5, -28); const knob = box(.32, .42, .4, PLA('#1b1d1f'), 0, .72, 0, .04); g.add(knob); g.userData.knob = on => knob.position.set(-2.05, y + .72, -2.8 + (on ? -.2 : .2)); g.userData.knob(true);
  put(grp(box(.9, .65, .36, PLA('#1a1c1e'), 0, .33, -.55, .04), box(.9, .56, 1, PLA('#1a1c1e'), 0, .28, .1), cyl(.44, 1.05, PLA('#1a1c1e'), 0, .62, .1, 'z', 32), cyl(.3, .02, PLA('#050607'), 0, .62, -.74, 'z', 28), cyl(.09, .5, metal(), 0, .62, -.52, 'z', 14), box(1.12, .06, .26, metal(), 0, .03, .35)), 2.5, -28.5); P.dc = [.25, y + .62, -3.62];
  put(grp(box(.9, .33, .74, metal('#c9ccce'), 0, .19, 0, .13), box(.66, .14, .02, PLA('#101214'), 0, .19, -.372, .01), ...Array.from({ length: 9 }, (_, i) => box(.03, .03, .16, metal('#d9c98a'), (i - 4) * .075, .03, .42))), 13.5, -30.5);
  // 모터 커넥터 (왼쪽 M1·M2, 오른쪽 M3·M4)
  [[-23.4, -17.1, 'm1'], [-23.4, -9.3, 'm2']].forEach(([u, v, n]) => { put(xh(2, '#f4f5f4'), u, v, Math.PI); P[n] = [u / 10 - .5, y + .35, v / 10]; }); [[23.4, -4.4], [23.4, 3.4]].forEach(([u, v]) => put(xh(2, '#f4f5f4'), u, v));
  // 센서 핀헤더
  [[-21.6, 1], [-21.6, 14.6]].forEach(([u, v]) => put(header(['#1d2023', '#c8231f', '#f1f1ec']), u, v)); [[21.4, 16], [21.4, 26.4]].forEach(([u, v]) => put(header(['#f1f1ec', '#c8231f', '#1d2023']), u, v)); P.h1 = [-2.16, y + .5, .1]; P.h2 = [-2.16, y + .5, 1.46]; P.h3 = [2.14, y + .5, 1.6];
  // I2C 소켓 · 콘덴서 · 버튼 · 부품
  put(grp(box(1.35, .72, .5, PLA('#efead9'), 0, .36, 0, .03), ...[-1, 1].map(s => box(.18, .5, .7, PLA('#efead9'), s * .6, .25, 0, .03)), ...Array.from({ length: 8 }, (_, i) => box(.1, .02, .1, PLA('#3a3832'), (i % 4 - 1.5) * .26, .721, i < 4 ? -.12 : .12))), .5, .4);
  [[-9.6, -9.2], [-9.6, -.6], [11, -6.4], [11, 2.4]].forEach(([u, v]) => put(cap(), u, v)); [[22, -16.4], [-11, 24.2], [-2, 24.2], [7, 24.2]].forEach(([u, v]) => put(button(), u, v));
  const led = (u, v, c) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: .3 }); g.add(box(.16, .08, .09, PLA('#dfe3e6'), u / 10, y + .03, v / 10), box(.09, .06, .08, m, u / 10, y + .08, v / 10)); return m; }; g.userData.led = led(10.6, -14.6, '#3be06a'); led(10.6, -17.6, '#e8f3ff');
  [[4, -7, .4, .4], [-4, -4.6, .3, .5], [6.4, 6, .3, .22]].forEach(([u, v, a, b]) => { put(box(a, .12, b, PLA('#17191b'), 0, .07, 0, .02), u, v); }); for (let i = 0; i < 14; i++) put(grp(box(.1, .06, .06, PLA(i % 3 ? '#2a2420' : '#b59a72'), 0, .03, 0), box(.03, .065, .065, metal(), -.045, .03, 0), box(.03, .065, .065, metal(), .045, .03, 0)), -6 + (i * 7) % 22 - 3, -9 + (i * 11) % 24, i % 2 ? 0 : Math.PI / 2);
  // 아랫면 ESP32 모듈
  g.add(box(1.8, .31, 2.55, metal('#b9bec2'), 0, -.16, .6, .03)); return g;
}
export function ultrasonic() { // 앞 = +y (판을 세워서 씀)
  const g = pcb([[-22.5, -10], [-21, -11.5], [21, -11.5], [22.5, -10], [22.5, 6], [21, 7.5], [13, 7.5], [11, 13.5], [8, 15.5], [-8, 15.5], [-11, 13.5], [-13, 7.5], [-21, 7.5], [-22.5, 6]], [[-8, 11.5, 1.6, 2.6], [8, 11.5, 1.6, 2.6]], 45, 31, ({ x, T }) => { T('HC-SR04+', 0, -9.3, 2.4); x.lineWidth = .5; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 13, -1.5, 8.9, 0, 7); x.stroke(); } T('T', -20.6, 5.6, 2); T('R', 20.6, 5.6, 2); x.beginPath(); x.arc(0, -4.6, 2.1, 0, 7); x.fill(); T('R', 0, -4.5, 2.6, 0, '#eef1f8'); x.fillRect(-2.2, 9.4, 4.4, 3.4); x.fillStyle = '#eef1f8'; x.fillRect(-1.3, 10.2, .8, .9); x.fillRect(.5, 10.2, .8, .9); });
  for (const s of [-1, 1]) { const x = s * 1.3, z = -.15; g.add(cyl(.81, 1.05, metal('#c6cbcf'), x, .7, z, 'y', 48), cyl(.83, .1, metal('#a9aeb2'), x, 1.24, z, 'y', 48)); const rim = at(mesh(new THREE.TorusGeometry(.7, .075, seg(10), seg(40)), M('#26292c', { roughness: .7 })), x, 1.29, z); rim.rotation.x = Math.PI / 2; g.add(rim, cyl(.66, .02, M('#1d2023', { roughness: .95 }), x, 1.24, z, 'y', 40)); const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'); q.fillStyle = '#4b5055'; q.fillRect(0, 0, 128, 128); q.strokeStyle = '#15181a'; q.lineWidth = 2; for (let i = 0; i < 128; i += 5) { q.beginPath(); q.moveTo(i, 0); q.lineTo(i, 128); q.moveTo(0, i); q.lineTo(128, i); q.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const d = at(mesh(new THREE.CircleGeometry(.64, 40), new THREE.MeshStandardMaterial({ map: t, roughness: .8 })), x, 1.262, z); d.rotation.x = -Math.PI / 2; g.add(d); }
  for (let i = 0; i < 4; i++) g.add(cyl(.07, .05, metal(), (i - 1.5) * .25, .18, .55)); const c = xh(4); c.rotation.set(Math.PI, Math.PI / 2, 0); c.position.set(0, 0, .75); g.add(c); g.userData.port = [0, -.35, 1.1]; return g;
}
export function lineSensor() { // 인쇄면 +y, 감지부는 v- 쪽
  const g = pcb(rr(20, 44, 2.6), [[0, 2, 2.4, 3.6]], 20, 44, ({ x, T, gear, tag }) => { T('LINEFINDER SENSOR', -7.8, 1, 2, -90); T('miniTomas', 7.8, 2, 2.2, -90); gear(0, -6.4, 2.9); tag('A', 0, 10, 2.3); x.lineWidth = .5; x.beginPath(); x.moveTo(5, -8); x.lineTo(5, -13.6); x.moveTo(3, -11.6); x.lineTo(5, -13.6); x.lineTo(7, -11.6); x.stroke(); });
  g.add(box(.72, .75, .58, PLA('#17191b'), 0, .53, -1.72, .03), box(.24, .02, .3, M('#c5261c', { roughness: .15, emissive: '#7a0f08', emissiveIntensity: .7 }), -.16, .91, -1.72), box(.24, .02, .3, M('#101a30', { roughness: .15 }), .16, .91, -1.72)); const c = xh(3); c.position.set(0, 0, 1.85); c.rotation.set(Math.PI, -Math.PI / 2, 0); g.add(c); g.userData.port = [0, -.35, 2.3]; return g;
}
export function collision(side) { // 인쇄면 +y, 스위치는 v- 끝, 롤러는 바깥
  const g = pcb(rr(24, 34, 2.4), [[8, 9, 1.6, 2.6], [-8, 9, 1.6, 2.6]], 24, 34, ({ T, gear, tag }) => { gear(0, -1, 2.7); T('COLLISION', 0, 4.6, 2.1); T(side, -9, -2, 3); tag('D', 8.6, 14, 1.9); T('G·V·S', 0, 8.4, 1.7); }), s = side === 'L' ? -1 : 1;
  g.add(box(2, .62, .42, PLA('#efefec'), 0, .47, -1.42, .03), box(1.98, .5, .3, PLA('#1b1d1f'), 0, .47, -1.72, .03)); for (const x of [-.7, 0, .7]) g.add(box(.06, .06, .55, metal(), x, .24, -1.02)); for (const x of [-.48, .48]) g.add(cyl(.1, .64, PLA('#c9c9c4'), x, .47, -1.42));
  const a = new THREE.Group(); a.position.set(-s * .8, .47, -1.9); a.add(box(1.75, .3, .035, metal('#d4d8db'), s * .85, 0, 0), cyl(.2, .26, metal('#e2e5e7'), s * 1.72, 0, -.2, 'y', 24), box(.1, .04, .34, metal(), s * 1.68, .15, -.12), box(.1, .04, .34, metal(), s * 1.68, -.15, -.12)); a.rotation.y = s * .16; g.add(a); g.userData.swing = a; g.userData.arm = v => { a.rotation.y = s * (v ? .02 : .16); };
  const c = xh(3); c.position.set(0, .16, 1.3); c.rotation.y = -Math.PI / 2; g.add(c); g.userData.port = [0, .5, 1.8]; return g;
}
export function battery() { const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#1f49c4'; x.fillRect(0, 0, 512, 512); for (const u of [85, 256, 427]) { const q = x.createLinearGradient(u - 85, 0, u + 85, 0); q.addColorStop(0, 'rgba(0,10,60,.5)'); q.addColorStop(.5, 'rgba(120,160,255,.35)'); q.addColorStop(1, 'rgba(0,10,60,.5)'); x.fillStyle = q; x.fillRect(u - 85, 0, 170, 512); } x.fillStyle = '#fff'; x.font = '700 38px Arial'; x.textAlign = 'center'; x.fillText('12V  3000mAh', 256, 90); x.font = '600 24px Arial'; x.fillText('Li-ion Battery Pack', 256, 130); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, roughness: .28 }), b = M('#1f49c4', { roughness: .28 }), g = new THREE.Group(); for (const s of [-1, 0, 1]) g.add(cyl(.92, 6.3, b, s * 1.82, 0, 0, 'z', 36)); g.add(box(3.7, 1.84, 6.3, b, 0, 0, 0), box(5.3, .02, 6.28, m, 0, .915, 0), box(5.56, 1.88, .7, M('#17191b', { roughness: .75 }), 0, 0, .5, .3)); return g; }

const geo = [], bin = () => bin.b ||= unzlibSync(Uint8Array.from(atob(BIN), c => c.charCodeAt(0))).buffer; // 압축 풀기는 오래된 브라우저에서도 되는 방식
const undelta = (T, at, len, n) => { const a = new T(bin(), at, len), o = new T(len), m = len / n; for (let i = 0; i < n; i++) for (let j = 0, k = i * m, v = 0; j < m; j++, k++) { v += a[k]; o[j * n + i] = v; v = o[j * n + i]; } return o; };
function decode(L) { if (geo[L]) return geo[L]; const G = geo[L] = {}; for (const id in MESH.parts) G[id] = MESH.parts[id].filter(p => p[L + 1]).map(p => { const [a, b, n, i, m] = p[L + 1], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(undelta(Int16Array, a, n * 3, 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(undelta(Int8Array, b, n * 3, 3), 3)); g.setIndex(new THREE.BufferAttribute(undelta(Uint16Array, i, m, 1), 1)); return [p[0], g]; }); return G; }

/* 굽기: 따로 움직이는 덩어리(userData.node)마다 같은 재질을 한 덩어리로 합쳐 그리기 명령을 줄임. 색은 꼭짓점에 저장 */
function bake(root, cheap) {
  root.updateMatrixWorld(true); const bins = new Map(), drop = [], C = new THREE.Color();
  const walk = (o, node) => { if (o.userData.node) node = o; if (o.isMesh && !o.userData.keep) { drop.push(o); const ms = [].concat(o.material), gs = Array.isArray(o.material) && o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
      for (const g of gs) { const m = ms[g.materialIndex], own = m.map || m.emissiveIntensity > 0 && m.emissive.getHex() ? m : null, kind = own ? m.uuid : cheap ? 'p' : m.metalness > .5 ? 'm' : m.roughness > .6 ? 'r' : 'p', key = node.uuid + kind; let q = bins.get(key); if (!q) bins.set(key, q = { node, kind, own, list: [], v: 0, i: 0 }); const ix = o.geometry.index, n = Math.min(g.count, (ix ? ix.count : o.geometry.attributes.position.count) - g.start); q.list.push([o, g.start, n, m]); q.i += n; q.v += o.geometry.attributes.position.count; } }
    for (const c of o.children) walk(c, node); };
  walk(root, root); const N = new THREE.Matrix4(), M4 = new THREE.Matrix4();
  for (const q of bins.values()) {
    const pos = new Float32Array(q.v * 3), nor = new Int8Array(q.v * 4), col = q.own ? null : new Uint16Array(q.v * 3), uv = q.own?.map ? new Float32Array(q.v * 2) : null, idx = q.v > 65535 ? new Uint32Array(q.i) : new Uint16Array(q.i); let v = 0, k = 0; N.copy(q.node.matrixWorld).invert();
    for (const [o, st, n, m] of q.list) { const e = M4.multiplyMatrices(N, o.matrixWorld).elements, P = o.geometry.attributes.position, Q = o.geometry.attributes.normal.array, A = P.array, U = o.geometry.attributes.uv?.array, ix = o.geometry.index?.array, flip = M4.determinant() < 0; C.copy(m.color); if (cheap && m.metalness > .5) C.multiplyScalar(.8);
      for (let i = 0; i < P.count; i++, v++) { const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2], a = Q[i * 3], b = Q[i * 3 + 1], c = Q[i * 3 + 2]; pos[v * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; const nx = e[0] * a + e[4] * b + e[8] * c, ny = e[1] * a + e[5] * b + e[9] * c, nz = e[2] * a + e[6] * b + e[10] * c, l = 127 / (Math.hypot(nx, ny, nz) || 1); nor[v * 4] = nx * l; nor[v * 4 + 1] = ny * l; nor[v * 4 + 2] = nz * l; if (col) { col[v * 3] = C.r * 65535; col[v * 3 + 1] = C.g * 65535; col[v * 3 + 2] = C.b * 65535; } if (uv) { uv[v * 2] = U[i * 2]; uv[v * 2 + 1] = U[i * 2 + 1]; } }
      const base = v - P.count; for (let i = 0; i < n; i++) { const j = flip ? st + i - i % 3 + 2 - i % 3 : st + i; idx[k++] = base + (ix ? ix[j] : j); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const o = { ...(q.own ? { color: q.own.color, map: q.own.map, emissive: q.own.emissive, emissiveIntensity: q.own.emissiveIntensity } : { vertexColors: true }) }, m = cheap ? new THREE.MeshLambertMaterial(o) : new THREE.MeshStandardMaterial({ ...o, ...(q.own ? { roughness: q.own.roughness } : { m: { metalness: .9, roughness: .29 }, r: { roughness: .85 }, p: { roughness: .43 } }[q.kind]) }); q.mesh = mesh(g, m);
  }
  for (const o of drop) { o.removeFromParent(); } for (const q of bins.values()) q.node.add(q.mesh);
  for (const o of drop) if (!o.userData.shared) o.geometry.dispose();
}
const S100 = new THREE.Matrix4().makeScale(.01, .01, .01); // 자료는 1/100 LDU
export function makeRobot(light = false, cheap = false) { lite = light;
  const g = new THREE.Group(), P = {}, part = k => P[k] || (g.add(P[k] = Object.assign(new THREE.Group(), { userData: { part: k, node: true } })), P[k]);
  const wheels = [0, 1].map(i => at(new THREE.Group(), (i ? 1 : -1) * .001, 2.8, 0)), arms = [new THREE.Group(), new THREE.Group()], body = new THREE.Group(); g.add(body, ...wheels); part('bump').add(...arms); for (const o of [...wheels, ...arms]) o.userData.node = true;
  { const G = decode(light ? 1 : 0);
    const by = {}; for (const i of MESH.inst) (by[i[0] + '|' + i[1] + '|' + i[2]] ||= []).push(i);
    for (const k in by) { const [id, col, gr] = k.split('|'), to = gr === 'motor' ? part('motor') : gr === 'wheelR' ? wheels[0] : gr === 'wheelL' ? wheels[1] : gr === 'armR' ? arms[0] : gr === 'armL' ? arms[1] : body;
      for (const [c, q] of G[id]) { const cc = c === 16 ? +col : c, hex = id === '99499' && c === 79 ? '#c9ced2' : MESH.col[cc] || '#888', tire = id === '41897', m = tire ? M('#26292b', { roughness: .92 }) : cc === 383 ? metal('#dfe3e6') : id === '99499' && cc === 25 ? PLA('#d8421e') : PLA(id === '99499' && cc === 71 ? '#cdd1d3' : hex);
        for (const e of by[k]) { const [, , , , x, y, z, a, b, c1, d, f, h, i1, j, l] = e, I = mesh(q, m); I.matrixAutoUpdate = false; I.userData.shared = true; I.matrix.set(-a * .04, -b * .04, -c1 * .04, -x * .04, -d * .04, -f * .04, -h * .04, -y * .04, i1 * .04, j * .04, l * .04, z * .04, 0, 0, 0, 1).multiply(S100); if (to === wheels[0] || to === wheels[1]) I.matrix.premultiply(new THREE.Matrix4().makeTranslation(-to.position.x, -2.8, 0)); to.add(I); } } }
  }
  // 보드(윗판 위 받침 4개) · 배터리
  const B = mainBoard(); B.position.set(0, 9.35, 0); part('board').add(B); for (const [u, v] of [[-.9, -3.05], [2.25, -2.55], [-1.8, 2.8], [1.5, 3]]) part('board').add(cyl(.24, .55, metal('#c9a64a'), u, 9.07, v, 'y', 6), cyl(.24, .16, metal('#c9a64a'), u, 9.59, v, 'y', 18), cyl(.12, .02, PLA('#5b4a1c'), u, 9.675, v, 'y', 6));
  const bat = battery(); bat.position.set(0, 6.54, -.42); part('batt').add(bat);
  const us = ultrasonic(); us.rotation.set(-Math.PI / 2, Math.PI, 0); us.position.set(0, 6.85, -5.22); us.scale.z = 1; part('us').add(us); for (const s of [-1, 1]) part('us').add(cyl(.2, .1, metal(), s * .8, 5.7, -5.42, 'z', 18));
  const ln = lineSensor(); ln.rotation.z = Math.PI; ln.position.set(0, 1.56, -3.4); part('line').add(ln, cyl(.32, .14, metal(), 0, 1.33, -3.2, 'y', 20));
  const bp = [-1, 1].map(s => { const c = collision(s < 0 ? 'L' : 'R'); c.rotation.set(0, 0, 0); c.position.set(s * 4.1, 3.24, -3.75); part('bump').add(c, box(.8, .24, 2.2, PLA('#eeeeee'), s * 4.1, 3.12, -3.9, .06)); return c; });
  // 배선
  const w = (k, a, b, mid, cs) => cs.forEach((c, i) => { const o = (i - (cs.length - 1) / 2) * .13; part(k).add(tube([a, ...mid, b].map((p, n, l) => n === 0 || n === l.length - 1 ? [p[0] + o, p[1], p[2]] : [p[0] + o * 1.2, p[1] + o * .4, p[2]]), .062, c)); });
  const bw = p => [p[0], p[1] + 9.35, p[2]], q = B.userData.port, BK = '#1b1d1f', RD = '#c8231f', WH = '#f1f1ec', YE = '#e6b422';
  w('motor', [-1.6, 3.6, 1.45], bw(q.m1), [[-2.6, 4.2, 2.6], [-4.75, 6.4, 1.6], [-4.8, 9.3, -.8], [-3.6, 9.9, -1.6]], [BK, BK]); w('motor', [1.6, 3.6, 1.45], bw(q.m2), [[1.2, 4.4, 3.3], [-2.4, 4.9, 4.1], [-5.1, 7, 2.4], [-5, 9.6, .3], [-3.6, 9.95, -.8]], [BK, BK]);
  w('batt', [0, 6.6, 2.7], [q.dc[0], q.dc[1] + 9.35, q.dc[2] - .9], [[.8, 6.7, 4], [3.6, 8.3, 4.2], [4.7, 9.8, 1], [4.2, 10.2, -3.4], [2, 10.1, -5.2]], [BK]); part('batt').add(cyl(.42, 1.1, PLA('#1a1c1e'), q.dc[0], q.dc[1] + 9.35, q.dc[2] - .5, 'z', 24));
  w('us', [0, 6.1, -4.75], bw(q.h1), [[-.6, 5.9, -4.5], [-2.2, 7.6, -4.7], [-3.8, 10.4, -3], [-3, 11.2, -.6]], [BK, RD, WH, YE]);
  w('line', [0, 1.9, -1.35], bw(q.h2), [[.2, 1.4, -.6], [-.2, 1.1, 1.4], [-2.4, 1.6, 2.9], [-4.6, 6, 3.2], [-4.4, 10.4, 2.4], [-3, 11, 1.7]], [BK, RD, WH]);
  bp.forEach((c, i) => { const s = i ? 1 : -1; w('bump', [s * 4.1, 3.75, -1.9], bw(i ? q.h3 : [q.h1[0], q.h1[1], q.h1[2] + .35]), [[s * 4.7, 4.6, -1.5], [s * 4.75, 8.4, -.2 + i], [s * 3.9, 10.8, .5 + i]], [BK, RD, WH]); });
  const focus = { board: [[-4.5, 18.5, 9], [0, 9.6, 0]], motor: [[-13, 7, 9], [-2.5, 3.2, 0]], batt: [[-14, 9, 7], [0, 6.6, 0]], us: [[-5, 9, -17], [0, 6.6, -5]], bump: [[-7, 9, -17], [0, 3.2, -5]], line: [[-6, -3.4, -11], [0, 1.5, -3.6]] };
  for (const b of bp) b.userData.swing.userData.node = true; const live = []; g.traverse(o => { if (o === B.userData.knob || o.material === B.userData.led) live.push(o); }); let led; for (const o of live) { o.userData.keep = true; if (cheap) o.material = new THREE.MeshLambertMaterial({ color: o.material.color }); if (o !== B.userData.knob) led = o.material; }
  bake(g, cheap); const empty = []; g.traverse(o => { if (o !== g && !o.isMesh && !o.userData.node) { let has = false; o.traverse(q => { has ||= q.isMesh || q.userData.node; }); if (!has) empty.push(o); } }); empty.forEach(o => o.removeFromParent());
  return { g, P, wheels, arms, focus, led, knob: B.userData.knob, press: (l, r) => { bp[0].userData.arm(l); bp[1].userData.arm(r); arms[1].position.z = l ? .22 : 0; arms[0].position.z = r ? .22 : 0; } };
}
