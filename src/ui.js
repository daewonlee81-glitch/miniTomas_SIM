// ui.js — 화면 흐름: 커리큘럼 → 수업(글 · 블록 · 시뮬레이터)
import { Blockly, define, theme, toolbox } from './blocks.js';
import { Sim, Program, build, rng, DT } from './engine.js';
import { LESSONS, FREE, FREE_FIELDS } from './lessons.js';
import { LANGS, HTML_LANG, UI, UNIT, LES, PARTS, POWER } from './i18n.js';
import { makeView } from './view.js';
import { bot } from './device.js';
import { toArduino, sensorCheck, MEASURE, REAL, PINS, cleanReal } from './arduino.js';
const KEY = 'minitomas.v1', $ = q => document.querySelector(q), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let S = { lang: null, done: {}, prog: {}, last: null, real: {} }; try { // 저장된 값은 깨졌거나 바뀌었을 수 있으니 알맞은 것만 씀
  const o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}, obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}, lv = x => [0, 1, 2].includes(x) ? x : undefined;
  S = { lang: typeof o.lang === 'string' ? o.lang : null, done: obj(o.done), prog: obj(o.prog), last: typeof o.last === 'string' ? o.last : null, real: cleanReal(o.real), q: lv(o.q), auto: lv(o.auto) };
} catch { /* 저장 못 하는 곳 */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 무시 */ } };
const q = new URLSearchParams(location.search).get('lang'); if (Object.hasOwn(UI, q)) S.lang = q;
if (!Object.hasOwn(UI, S.lang)) { const n = (navigator.language || 'en').toLowerCase(); S.lang = n.startsWith('ko') ? 'ko' : n.startsWith('zh') ? 'zh' : 'en'; }
let T, ws, view, L = null, sim, prog = null, ok = [], running = false, passed = false, power = true, speed = 1, wob = false, batt = 'full', floor = 'mat', level = 1, field = 'm5', seed = 1, found = new Set(), plug = 0, picked = null, loading = false;

/* ── 대화 상자 ── */
function ask(text, { input, value = '', yes = T.ok, no } = {}) {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.innerHTML = `<form method="dialog"><p>${esc(text)}</p>${input ? '<input type="text" autocomplete="off">' : ''}<div class="row">${no ? `<button value="n" type="button">${esc(no)}</button>` : ''}<button class="pri" value="y">${esc(yes)}</button></div></form>`;
    document.body.append(d); const i = d.querySelector('input'); if (i) i.value = value; const end = v => { d.close(); d.remove(); res(v); };
    d.querySelector('form').onsubmit = e => { e.preventDefault(); end(input ? i.value : true); }; d.querySelector('[value=n]')?.addEventListener('click', () => end(input ? null : false)); d.oncancel = e => { e.preventDefault(); end(input ? null : false); }; d.showModal(); i?.select();
  });
}
Blockly.dialog.setPrompt((m, v, cb) => ask(m, { input: 1, value: v, no: T.cancel }).then(cb)); Blockly.dialog.setAlert((m, cb) => ask(m).then(() => cb?.())); Blockly.dialog.setConfirm((m, cb) => ask(m, { yes: T.yes, no: T.no }).then(cb));

/* 앱 설치: 바로 설치할 수 있으면 설치 창을, 아니면 기기에 맞는 방법을 보여 줌 */
let prompt_ = null; const hosted = location.protocol === 'https:' && location.hostname.endsWith('github.io') || new URLSearchParams(location.search).has('pwa'), isApp = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; }); addEventListener('appinstalled', () => { prompt_ = null; toast(T.i_done); const b = $('[data-a=inst]'); if (b) b.hidden = true; });
const how = () => { const u = navigator.userAgent; return /KAKAOTALK|NAVER\(|Line\/|FBAN|FBAV|Instagram|; wv\)/i.test(u) ? 'i_in' : /iPhone|iPad|iPod/.test(u) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 ? 'i_ios' : /Android/.test(u) ? 'i_and' : /Firefox/.test(u) ? 'i_ff' : /Safari/.test(u) && !/Chrome|Chromium|Edg/.test(u) ? 'i_mac' : 'i_pc'; };
async function install() { if (prompt_) { const p = prompt_; prompt_ = null; await p.prompt(); return; } const d = document.createElement('dialog'), k = how(); d.innerHTML = `<h2>${T.i_t}</h2><p>${T.i_d}</p><ol class="how">${T[k].map(x => `<li>${x}</li>`).join('')}</ol><div class="row end"><button class="pri" data-x>${T.close}</button></div>`; d.addEventListener('click', e => { if (e.target.dataset.x !== undefined) d.close(); }); d.onclose = () => d.remove(); document.body.append(d); d.showModal(); }
if ('serviceWorker' in navigator && hosted) navigator.serviceWorker.register('sw.js').catch(() => {});
/* ── 커리큘럼 화면 ── */
const count = () => LESSONS.filter(l => S.done[l.id]).length;
const langSel = () => `<label class="lang"><span class="vh">${T.lang}</span><select data-a="lang">${LANGS.map(([k, n]) => `<option value="${k}"${k === S.lang ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
function home() {
  stop(); L = null; document.body.dataset.page = 'home'; document.title = T.app; const n = count(), nx = LESSONS.find(l => !S.done[l.id]) || LESSONS[0], i = LESSONS.indexOf(nx);
  $('#home').innerHTML = `<header class="top"><span class="logo" role="img" aria-label="RoboTomas"></span>${langSel()}</header>
  <section class="hero"><div><h1><span class="word" role="img" aria-label="miniTomas"></span>${T.app.replace(/^\S+\s*/, "")} <em>${T.beta}</em></h1><p>${T.tag}</p><div class="row"><button class="pri big" data-go="${nx.id}">${n ? T.cont : T.start}<small>${i + 1}. ${esc(LES[S.lang][nx.id][0])}</small></button><button class="big" data-go="free">${T.free}</button>${hosted && !isApp() ? `<button class="big" data-a="inst">⇩ ${T.inst}</button>` : ''}</div></div><div class="side"><span class="masc" role="img" aria-label="RoboTomas"></span><div class="meter" role="img" aria-label="${n} / ${LESSONS.length} ${T.prog}"><b>${n}</b><span>/ ${LESSONS.length} ${T.prog}</span></div></div></section>
  <p class="warn"><b>${T.phys.s}</b> ${T.phys.h} <button data-a="phys">${T.phys.b}</button></p>
  <main class="units">${UNIT[S.lang].map(([t, d], u) => `<section class="unit" data-u="${u}"><div class="uh"><h2>${u + 1}. ${t}</h2><p>${d}</p></div><ol>${LESSONS.map((l, k) => l.u !== u ? '' : `<li><button data-go="${l.id}" class="${S.done[l.id] ? 'ok' : ''}${l === nx ? ' now' : ''}"><i>${S.done[l.id] ? '✓' : k + 1}</i><span><b>${esc(LES[S.lang][l.id][0])}</b><small>${esc(LES[S.lang][l.id][1])}</small></span></button></li>`).join('')}</ol></section>`).join('')}</main>
  <footer><label class="q">${T.q} <select data-a="q">${['auto', 0, 1, 2].map((k, i) => `<option value="${k}"${String(S.q ?? 'auto') === String(k) ? ' selected' : ''}>${T.qs[i]}</option>`).join('')}</select></label><p>${T.src}</p><p>${T.by}</p></footer>`; scrollTo(0, 0);
}
/* ── 수업 화면 ── */
function open(id) {
  if (L) keep(); stop(); L = id === 'free' ? FREE : LESSONS.find(l => l.id === id); if (!L) return home(); document.body.dataset.page = 'lesson'; document.body.dataset.kind = L.kind || 'code'; document.body.dataset.tab = L.kind ? 'S' : 'L';
  S.last = id; save(); passed = false; found.clear(); tk.clear(); sr = { n: 0, cm: [], why: [] }; plug = 0; picked = null; power = L.kind !== 'power'; level = 1; if (!view) { view = makeView($('#stage'), { level: S.q ?? 'auto', last: S.auto }); view.onmode = panel2; view.onlevel = k => { S.auto = k; save(); }; addEventListener('resize', () => Blockly.svgResize(ws)); requestAnimationFrame(loop); }
  const lab = L.kind === 's2r'; view.close = !!L.kind && !lab; view.cables(L.kind === 'power'); view.onpick = L.kind === 'parts' ? pick : null; view.mark(null); view.mode = L.kind ? 'O' : L.rave || L.free ? 'T' : 'F'; if (L.kind) { view.mode = 'F'; }
  if (!ws) ws = inject(); texts(); for (const q of ['#cards', '#code', '#text', '#sim', '#lesson']) $(q).scrollTop = 0; scrollTo(0, 0); if (!L.kind) { ws.updateToolbox(toolbox(S.lang, L)); restore(id); setTimeout(() => { Blockly.svgResize(ws); ws.scroll(20, 20); }, 0); } place(true); document.title = (L.free ? T.free : LES[S.lang][id][0]) + ' · ' + T.app; if (L.kind && !lab) setTimeout(() => { view.mode = 'O'; panel2(); }, 60);
}
function inject() { const w = Blockly.inject('blocks', { renderer: 'zelos', theme, toolbox: { kind: 'categoryToolbox', contents: [] }, sounds: false, trashcan: false, media: 'data:,', zoom: { controls: false, wheel: true, startScale: .82, minScale: .4, maxScale: 1.6, pinch: true }, move: { scrollbars: true, drag: true, wheel: false }, grid: { spacing: 28, length: 2, colour: '#dbe1e4', snap: false } }); w.addChangeListener(e => { if (!e.isUiEvent && !loading) { clearTimeout(w._k); w._k = setTimeout(keep, 500); } }); return w; }
const json = () => Blockly.serialization.workspaces.save(ws);
function keep() { if (L && !L.kind && ws) { S.prog[L.id] = json(); save(); } }
function put(j) { loading = true; Blockly.Events.disable(); try { Blockly.serialization.workspaces.load(j, ws); } finally { Blockly.Events.enable(); loading = false; } const s = ws.getTopBlocks().find(b => b.type === 'mt_start'); s?.setDeletable(false); ws.refreshToolboxSelection?.(); }
const good = () => ws.getTopBlocks().some(b => b.type === 'mt_start');
function restore(id) { const p = S.prog[id]; if (p) try { put(p); if (good()) return; } catch { /* 아래에서 새로 시작 */ } put(build([])); if (p) { delete S.prog[id]; save(); toast(T.broken); } }
function texts() { const w = $('#phys'); w.textContent = 'ⓘ ' + T.phys.chip; w.title = T.phys.s;
  const t = L.free ? null : LES[S.lang][L.id], i = LESSONS.indexOf(L);
  $('#bar').innerHTML = `<button data-a="home" class="ico" aria-label="${T.home}">☰<span>${T.home}</span></button><span class="logo" role="img" aria-label="RoboTomas"></span><b class="tt">${L.free ? T.free : `<i>${L.u + 1}</i> ${esc(t[0])}`}</b><nav>${L.free ? '' : `<button data-a="prev" ${i ? '' : 'disabled'}>‹ ${T.prev}</button><button data-a="next" ${i < LESSONS.length - 1 ? '' : 'disabled'}>${T.next} ›</button>`}</nav>${langSel()}`;
  $('#tabs').innerHTML = [['L', T.tabL], ...(L.kind ? [] : [['B', T.tabB]]), ['S', L.kind ? T.steps : T.tabS]].map(([k, n]) => `<button data-tab="${k}">${n}</button>`).join('');
  $('#text').innerHTML = L.free ? `<h2>${T.free}</h2><p>${T.freeD}</p><h3>${T.field}</h3><select data-a="field">${FREE_FIELDS.map(k => `<option value="${k}"${k === field ? ' selected' : ''}>${esc(LES[S.lang][k][0])}</option>`).join('')}</select><div class="row files"><button data-a="save">${T.save}</button><button data-a="open">${T.open}</button></div>`
    : `<p class="goal"><b>${T.goal}</b>${esc(t[1])}</p><h3>${T.checks}</h3><ul id="checks"></ul><h3>${T.steps}</h3><ol>${t[3].map(x => `<li>${esc(x)}</li>`).join('')}</ol><div class="learn"><h3>${T.learn}</h3><p>${esc(t[2])}</p></div>${L.rand ? `<p class="note">${T.randn}</p>` : ''}<details><summary>${T.hint}</summary><p>${esc(t[4])}</p>${L.answer ? `<button data-a="answer">${T.answer}</button>` : ''}</details>${L.kind ? '' : `<div class="row files"><button data-a="save">${T.save}</button><button data-a="open">${T.open}</button></div>`}`;
  $('#blkbar').innerHTML = `<span>${T.tabB}</span><button data-a="undo" aria-label="undo">↶</button><button data-a="redo" aria-label="redo">↷</button><button data-a="zout" aria-label="zoom out">−</button><button data-a="zin" aria-label="zoom in">+</button><button data-a="reset">${T.reset}</button>`; panel(); panel2(); marks();
}
function marks() { const u = $('#checks'); if (!u || L.free) return; const c = LES[S.lang][L.id][5]; u.innerHTML = c.map((x, i) => `<li class="${ok[i] ? 'ok' : ''}"><i>${ok[i] ? '✓' : ''}</i>${esc(x)}</li>`).join(''); }
/* 부품 찾기 · 전원 켜기 카드 */
function panel() {
  const e = $('#cards'); if (L.kind === 'parts') { const P = PARTS[S.lang]; e.innerHTML = `<p>${T.parts}</p><p class="cnt">${T.found} <b>${found.size} / 6</b></p><div class="grid">${Object.keys(P).map(k => `<button data-part="${k}" class="${found.has(k) ? 'ok' : ''}${picked === k ? ' now' : ''}"><b>${P[k][0]}</b>${found.has(k) ? `<small>${P[k][1]}</small>` : ''}</button>`).join('')}</div>`; }
  else if (L.kind === 'power') { const P = POWER[S.lang]; e.innerHTML = `<div class="grid one">${P.steps.map((x, i) => `<button data-plug="${i}" class="${plug > i ? 'ok' : ''}${plug === i ? ' now' : ''}"><b><i>${plug > i ? '✓' : i + 1}</i>${x}</b>${plug >= i ? `<small>${P.notes[i]}</small>` : ''}</button>`).join('')}</div><p class="note">${P.safe}</p>`; } else if (L.kind === 'real') { const W = T[L.id]; e.innerHTML = W.map(([t, d], i) => `<section class="rc${tk.has(i) ? ' ok' : ''}"><b><i>${tk.has(i) ? '✓' : i + 1}</i>${t}</b>${d ? `<p>${d}</p>` : ''}${realPart(L.id, i)}<button data-tick="${i}" aria-pressed="${tk.has(i)}">${tk.has(i) ? '✓ ' : ''}${T.tick}</button></section>`).join('') + `<p class="note">${T.safeR}</p>`; } else e.innerHTML = '';
  if (L.kind === 'real') { e.insertAdjacentHTML('afterbegin', cycle({ w1: [1], w2: [2, 3], w3: [2, 3] }[L.id]) + `<p class="warn">${T.phys.s} <button data-a="phys">${T.phys.b}</button></p>`); drawLink('cards'); } else if (L.kind === 's2r') e.innerHTML = s2rCards();
}
/* ── Sim2Real: 시뮬레이터 → 실제 → 재기 → 맞추기 ── */
let sr = { n: 0, cm: [], why: [] }; // n: 끝낸 카드 수, cm: 실험마다 간 거리
const cycle = on => `<p class="cyh">${T.sr.loop}</p><ol class="cyc">${T.sr.cyc.map((x, i) => `<li class="${on.includes(i) ? 'on' : ''}"${on.includes(i) ? ' aria-current="step"' : ''}><b>${i + 1}</b>${x}</li>`).join('')}</ol>`;
function s2rCards() {
  const X = T.sr, go = (k, t) => `<button data-sr="${k}" class="${running || sr.n !== (+k > 9 ? 3 : +k) ? '' : 'pri'}" ${running ? 'disabled' : ''}>▶ ${t}</button>`, cm = k => sr.cm[k] === undefined ? '' : `<p class="big2 ${Math.abs(sr.cm[k] - 60) > 6 ? 'bad' : ''}">${X.went.replace('%n', sr.cm[k])}</p>`;
  const body = [`${cm(0)}${go('0', X.go[0])}`, `${cm(1)}${sr.cm[1] === undefined ? '' : `<p>${X.gap.replace('%a', sr.cm[0]).replace('%b', sr.cm[1])}</p>`}${go('1', X.go[1])}`,
    `<div class="why">${X.why.map(([a, b, y], i) => `<button data-why="${i}" class="${sr.why.includes(i) ? y ? 'ok' : 'x' : ''}">${sr.why.includes(i) ? y ? '✓ ' : '✗ ' : ''}${a}${sr.why.includes(i) ? `<small>${b}</small>` : ''}</button>`).join('')}</div>`,
    `${cm(2)}${sr.cm[2] === undefined ? '' : `<p>${sr.n > 3 ? X.fixed : sr.cm[2] < 60 ? X.less : X.more}</p>`}<div class="row">${[110, 150, 180].map(v => go(v, X.speed.replace('%n', v))).join('')}</div>`,
    `${cycle([0, 1, 2, 3])}<p>${X.use}</p><button data-sr="end" class="${sr.n > 4 ? '' : 'pri'}">${X.end}</button>`];
  return X.cards.map(([t, d], i) => i > sr.n ? `<section class="rc no"><b><i>${i + 1}</i>${t}</b></section>` : `<section class="rc${sr.n > i ? ' ok' : ''}"><b><i>${sr.n > i ? '✓' : i + 1}</i>${t}</b><p>${d}</p>${body[i]}</section>`).join('') + `<p class="note">${X.note}</p>`;
}
function s2r(k) {
  if (k === 'end') { sr.n = 5; sim.srDone = true; panel(); return check(); } if (running) return;
  const v = +k > 9 ? +k : 100, i = +k > 9 ? 2 : +k; place(false); if (i) sim.gain = [.662, .671, 1, 1]; // 진짜처럼: 2/3만 가고 조금 휨
  sim.onend = () => { sr.cm[i] = Math.round(sim.dist); sr.n = Math.max(sr.n, i < 2 ? i + 1 : sim.zone('goal') ? 4 : 3); panel(); [...document.querySelectorAll('#cards .rc:not(.no)')].at(-1)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; prog = new Program(build([['fwd', v, 3]]), sim); running = true; panel();
}
/* ── 실제 로봇 ── */
const tk = new Set(), cfg = () => ({ ...REAL, ...S.real });
const A = id => LESSONS.find(l => l.id === id).answer, NONE = { blocks: { blocks: [] } };
const progOf = k => { const c = cfg(); return { first: [A('l3'), c, 'First program'], move: [MEASURE.move, { ...c, cm: 40 }, 'Measure: straight'], turn: [MEASURE.turn, { ...c, deg: 180 }, 'Measure: turn'], square: [A('m5'), c, 'Square'], sensor: [NONE, c, 'Sensor check'] }[k] || [json(), c, L.free ? 'Free practice' : LES.en[L.id][0]]; };
const codeOf = k => k === 'sensor' ? sensorCheck(cfg()) : toArduino(...progOf(k));
/* 로봇 연결 칸: data-k = 보낼 프로그램, setup = 연결·설치만, sensor = 센서 값 */
let msg = ''; const link = k => `<div class="link" data-k="${k}" aria-live="polite"></div>`, B = (a, t, c = '', x = '') => `<button data-b="${a}" class="${c}" ${x}>${t}</button>`;
function drawLink(w) { for (const e of document.querySelectorAll('.link')) { const k = e.dataset.k, s = bot.state, v = bot.live;
  if (w === 'live') { const h = e.querySelector('.lv'); if (h) h.innerHTML = liveHtml(); const p = e.querySelector('progress'); if (p) { p.value = bot.pct; e.querySelector('.pc').textContent = bot.pct + '%'; } if (h || p) continue; }
  const st = !bot.supported() ? T.b_no : T['b_' + s]; e.innerHTML = `<p class="st ${s}">${st}</p>` + (!bot.supported() ? '' : s === 'off' ? `<div class="row">${B('connect', '⚯ ' + T.b_con, 'pri')}</div>` : s === 'new' || s === 'old' ? `<div class="row">${B('install', '⇩ ' + T.b_ins, 'pri')}</div>` : s === 'install' ? `<p class="pr"><progress max="100" value="${bot.pct}"></progress><b class="pc">${bot.pct}%</b></p>` : s === 'ready' ? `<div class="row">${k === 'setup' ? '' : k === 'sensor' ? B('sens', v ? T.b_sensx : T.b_sens, 'pri') : B('send', '⇪ ' + T.b_send, 'pri') + B('run', '▶ ' + T.run) + B('stop', '■ ' + T.stop) + (k === 'mine' ? B('sens', v ? T.b_sensx : T.b_sens) : '')}${k === 'setup' || k === 'mine' ? B('install', T.b_re) : ''}</div><div class="lv">${liveHtml()}</div>` : '') + (msg ? `<p class="mg">${msg}</p>` : '') + (bot.supported() && s === 'off' && k !== 'sensor' ? `<p class="note">${T.b_help}</p>` : ''); }
  if (w !== 'live') panel2(); }
const liveHtml = () => { const v = bot.live; return (v ? `<span>${T.dist}<b>${v.cm >= 300 ? '300+' : v.cm} cm</b></span><span>${T.line}<b>${v.black ? T.black : T.white}</b></span><span>${T.bump}<i class="${v.l ? 'x' : ''}">L</i><i class="${v.r ? 'x' : ''}">R</i></span>` : '') + (bot.said !== '' ? `<span>${T.b_say}<b>${esc(bot.said)}</b></span>` : ''); };
bot.onchange = drawLink;
async function robot(a, k) { msg = ''; try {
  if (a === 'connect') { try { await bot.connect(); } catch (e) { if (e.name !== 'NotFoundError') msg = T.b_fail; } } else if (a === 'install') { try { await bot.install(); } catch { msg = T.b_insfail; } }
  else if (a === 'send') { try { const [j, c] = progOf(k); if (new Program(j, sim).empty) { toast(T.noblock); msg = T.noblock; } else { if (bot.live) await bot.stream(0); await bot.send(j, c); msg = T.b_sent; } } catch { msg = T.b_sendfail; } }
  else if (a === 'run') await bot.run(); else if (a === 'stop') await bot.stop(); else if (a === 'sens') { if (bot.live) await bot.stream(0); else { await bot.config(cfg()); await bot.stream(1); } } } catch (e) { msg = e.message === 'ERR EMPTY' ? T.b_empty : T.b_fail; } drawLink(); }
const codeBtns = k => `<div class="row"><button class="pri" data-copy="${k}">${T.copy}</button><button data-down="${k}">${T.down}</button></div>`;
const num = (k, a, b) => `<label class="f"><span>${T['c_' + k] || T['p_' + k]}</span><input type="number" inputmode="numeric" min="${a}" max="${b}" data-real="${k}" value="${esc(cfg()[k])}"></label>`, chk = k => `<label class="ck"><input type="checkbox" data-real="${k}" ${cfg()[k] !== REAL[k] ? 'checked' : ''}>${T['c_' + k]}</label>`;
const pinTable = m => `<p class="note">${T.pinD}</p>${m ? `<p class="pm"><span>${T.p_m1}</span><b>12 · 13</b></p><p class="pm"><span>${T.p_m2}</span><b>14 · 15</b></p>` : ''}${['trig', 'echo', 'line', 'bl', 'br'].map(k => num(k, 0, 39)).join('')}`;
function realPart(id, i) { return { w10: '', w11: link('setup'), w12: link('first'), w20: link('move') + num('cm', 5, 200) + chk('m1r') + chk('m2r'), w21: link('turn') + num('deg', 20, 900), w22: link('square'), w30: pinTable(), w31: link('sensor'), w32: chk('blackHigh') + chk('pressLow') }[id + i] || ''; }
function realDialog() { keep(); const d = document.createElement('dialog'); d.className = 'real'; d.innerHTML = `<h2>${T.realT}</h2>${cycle([1])}<p>${T.realD}</p><p class="warn">${T.phys.s} <button data-a="phys">${T.phys.b}</button></p>${link('mine')}<details><summary>${T.pins}</summary>${pinTable(1)}</details><details><summary>${T.set}</summary>${num('cm', 5, 200)}${num('deg', 20, 900)}${['m1r', 'm2r', 'blackHigh', 'pressLow'].map(chk).join('')}</details><details><summary>${T.ide}</summary><ol>${T.realS.map(x => `<li>${x}</li>`).join('')}</ol>${codeBtns('mine')}<pre tabindex="0"></pre><p class="note">${T.adult}</p></details><p class="note">${T.safeR}</p><div class="row end"><button data-a="close">${T.close}</button></div>`; const c = () => { d.querySelector('pre').textContent = codeOf('mine'); }; c(); d.addEventListener('change', () => setTimeout(c)); d.onclose = () => d.remove(); document.body.append(d); msg = ''; drawLink(); d.showModal(); }
function copyCode(k, b) { const t = codeOf(k), ok = () => { b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 1800); }, old = () => { const a = document.createElement('textarea'); a.value = t; (b.closest('dialog') || document.body).append(a); a.select(); const r = document.execCommand('copy'); a.remove(); r ? ok() : toast(T.down); }; navigator.clipboard?.writeText ? navigator.clipboard.writeText(t).then(ok, old) : old(); }
function saveFile(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function pick(k) { picked = k; found.add(k); view.mark(k); if (found.size === 6) sim.partsDone = true; panel(); check(); }
function doPlug(i) { // 끝낸 카드를 다시 누르면 움직임을 한 번 더 보여 줌
  if (i > plug) return toast(POWER[S.lang].early); const first = i === plug, s = sim; view.plugIn(i); if (!first) return; plug++;
  if (plug === 4) { power = true; const slow = !view.flat && !matchMedia('(prefers-reduced-motion:reduce)').matches; setTimeout(() => { if (sim === s) toast(POWER[S.lang].lit); }, slow ? 500 : 0); setTimeout(() => { if (sim === s) { s.powerDone = true; check(); } }, slow ? 4200 : 0); } panel();
}
/* 시뮬레이터 조작줄 */
function panel2() {
  if (!L) return; const m = view?.mode; $('#ctl').innerHTML = L.kind ? '' : `<button class="pri run" data-a="run">${running ? '■ ' + T.stop : '▶ ' + T.run}</button><button data-a="place">⟲ ${T.place}</button><button data-a="real" class="rl">⇪ ${T.real}</button>${bot.state === 'ready' ? `<button data-a="send" class="rl">⇪ ${T.b_send}</button>` : ''}<span class="seg" role="group" aria-label="${T.speed}">${[1, 2, 4].map(v => `<button data-sp="${v}" aria-pressed="${speed === v}">×${v}</button>`).join('')}</span><span class="seg" role="group" aria-label="${T.view}">${[['F', T.vF], ['T', T.vT], ['O', T.vO]].map(([k, n]) => `<button data-v="${k}" aria-pressed="${m === k}">${n}</button>`).join('')}</span><button data-a="power" aria-pressed="${power}" class="pw">⏻ ${T.power} ${power ? T.on : T.off}</button><label class="ck" title="${T.wobD}"><input type="checkbox" data-a="wob" ${wob ? 'checked' : ''}>${T.wob}</label>${[['batt', batt], ['floor', floor]].map(([k, v]) => `<label class="ck env${v === 'full' || v === 'mat' ? '' : ' on'}">${T.env[k]}<select data-a="${k}">${Object.entries(T.env[k + 's']).map(([x, n]) => `<option value="${x}"${x === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}${sim?.opp ? `<span class="seg" role="group" aria-label="${T.level}">${[1, 2, 3].map(v => `<button data-lv="${v}" aria-pressed="${level === v}">${T['lv' + v]}</button>`).join('')}</span>` : ''}`;
}
let hudOld = '', lit = null; const light = id => { if (id !== lit) ws?.highlightBlock(lit = id); }; // 바뀔 때만 화면을 고침
function hud() { if (!sim || L.kind) { if (hudOld) $('#hud').innerHTML = hudOld = ''; return; } const d = sim.distance(), c = (n, v, on) => `<span class="${on ? 'on' : ''}">${n}<b>${v}</b></span>`; const x = (sim.w.boards ? '' : c(T.dist, (d >= 300 ? '300+' : d.toFixed(0)) + ' cm') + c(T.bump, `<i class="${sim.bl ? 'x' : ''}">L</i><i class="${sim.br ? 'x' : ''}">R</i>`, sim.bl || sim.br) + c(T.line, sim.black() ? T.black : T.white, sim.black())) + c(T.time, sim.t.toFixed(1)) + (sim.w.track ? c(T.score, sim.score) : ''); if (x !== hudOld) $('#hud').innerHTML = hudOld = x; }
let tm; function toast(x) { const t = $('#toast'); t.textContent = x; t.hidden = false; clearTimeout(tm); tm = setTimeout(() => { t.hidden = true; }, 4200); }
/* ── 실행 ── */
function place(fresh) { running = false; prog = null; passed = false; if (fresh) seed = 1 + Math.floor(Math.random() * 1e6); const src = L.free ? LESSONS.find(l => l.id === field) : L; sim = new Sim(src.world(rng(seed)), { seed: seed + 1, level, ...(L.kind ? {} : { wobble: wob, batt, floor }) }); ok = L.checks.map(() => false); $('#pass').hidden = true; view.pw = power; view.load(sim); light(null); marks(); panel2(); hud(); $('#say').hidden = true; }
function run() {
  if (!power) return toast(T.needpower); keep(); const p = json(); if (matchMedia('(max-width:900px)').matches) tab('S'); if (sim.t > 0 || sim.fail) place(false); prog = new Program(p, sim); if (prog.empty) { prog = null; return toast(T.noblock); } running = true; sim.opt.wobble = wob; panel2();
}
function stop() { running = false; prog = null; if (sim) { sim.halt(); sim.sp = [0, 0, 0, 0]; } light(null); if (L) panel2(); }
function check() { let ch = false; L.checks.forEach((c, i) => { if (!ok[i] && c(sim)) { ok[i] = true; ch = true; } }); if (ch) marks(); if (!passed && ok.length && ok.every(Boolean)) win(); }
function win() { passed = true; S.done[L.id] = 1; save(); stop(); const all = LESSONS.every(l => S.done[l.id]), last = LESSONS.at(-1) === L; $('#pass').innerHTML = `<b>${T.done}</b>${sim.w.track && sim.score ? `<span>${T.score} ${sim.score}</span>` : ''}${all && last ? `<span>${T.doneAll}</span>` : ''}<div class="row"><button data-a="again">${T.again}</button>${L.kind ? '' : `<button data-a="real">${T.real}</button>`}${last ? `<button class="pri" data-a="home">${T.home}</button>` : `<button class="pri" data-a="next">${T.next} ›</button>`}</div>`; $('#pass').hidden = false; }
let lt = 0, ac = 0, fr = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.25, (now - lt) / 1000 || 0); lt = now; if (!L || !sim || bot.state === 'install') return; // 설치 중에는 3D 를 멈춰 통신이 밀리지 않게
  if (running) { ac += dt * speed; while (ac >= DT && running) { ac -= DT; tick(); } if (running && speed === 1 && prog && fr % 4 === 0) light(prog.current()[0] || null); }
  view.pw = power; view.draw(dt, now); if (++fr % 6 === 0 && (running || fr % 30 === 0)) { hud(); const s = $('#say'); if (sim.said !== '') { const p = view.headPos(); s.hidden = false; if (s.textContent !== String(sim.said)) s.textContent = sim.said; s.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`; } }
}
function tick() { if (!sim.done) prog.tick(); sim.step(); check(); if (!running) return; if (sim.fail) { stop(); toast(T['f_' + sim.fail]); } else if (sim.done && sim.stillT > .5) { stop(); if (sim.onend) return sim.onend(); if (!L.free) toast(T.end); } }
/* ── 파일 ── */
const download = () => saveFile(`minitomas-${L.id}.json`, JSON.stringify({ app: 'minitomas-sim', v: 1, lesson: L.id, program: json() }), 'application/json');
function upload() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { const old = json(); try { const d = JSON.parse(await i.files[0].text()); if (d.app !== 'minitomas-sim' || !d.program) throw 0; put(d.program); if (!good()) throw 0; keep(); } catch { put(old); toast(T.badfile); } }; i.click(); }
function tab(k) { document.body.dataset.tab = k; requestAnimationFrame(() => { Blockly.svgResize(ws); view?.size(); }); }
function lang(k) { keep(); const p = L && !L.kind ? json() : null; S.lang = k; save(); T = UI[k]; document.documentElement.lang = HTML_LANG[k]; if (ws) Blockly.hideChaff(); define(k); if (!L) return home(); texts(); if (p) { ws.updateToolbox(toolbox(k, L)); put(p); } hud(); if (passed) { const w = passed; passed = false; win(); passed = w; } document.title = (L.free ? T.free : LES[k][L.id][0]) + ' · ' + T.app; }
const step = d => { const i = LESSONS.indexOf(L) + d; if (LESSONS[i]) open(LESSONS[i].id); };
/* 실제 로봇과 다른 점 안내 */
function phys() { const P = T.phys, d = document.createElement('dialog'), ul = a => `<ul class="dot">${a.map(x => `<li>${x}</li>`).join('')}</ul>`; d.innerHTML = `<h2>${P.t}</h2><p>${P.d}</p><h3>${P.yesT}</h3>${ul(P.yes)}<h3>${P.noT}</h3>${ul(P.no)}<p>${P.so}</p><p class="note">${P.env}</p><div class="row end"><button class="pri" data-x>${T.close}</button></div>`; d.addEventListener('click', e => { if (e.target.dataset.x !== undefined) d.close(); }); d.onclose = () => d.remove(); document.body.append(d); d.showModal(); }
const act = {
  phys,
  real: realDialog, send: async () => { await robot('send', 'mine'); toast(msg); }, inst: install, close: () => document.querySelector('dialog.real')?.close(),
  home: () => { keep(); home(); }, prev: () => step(-1), next: () => step(1), run: () => running ? stop() : run(), place: () => { place(true); }, again: () => { if (L.kind) return open(L.id); place(true); }, save: download, open: upload, undo: () => ws.undo(false), redo: () => ws.undo(true), zin: () => ws.zoomCenter(1), zout: () => ws.zoomCenter(-1),
  power: () => { power = !power; if (!power) stop(); panel2(); }, reset: async () => { if (await ask(T.resetQ, { yes: T.yes, no: T.no })) { put(build([])); keep(); } }, answer: async () => { if (await ask(T.answerQ, { yes: T.yes, no: T.no })) { stop(); put(structuredClone(L.answer)); keep(); tab('B'); } },
};
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.go) open(d.go); else if (d.a) act[d.a]?.(); else if (d.tab) tab(d.tab); else if (d.sp) { speed = +d.sp; if (speed > 1) light(null); panel2(); } else if (d.v) { view.setMode(d.v); panel2(); } else if (d.lv) { level = +d.lv; place(true); } else if (d.part) pick(d.part); else if (d.plug) doPlug(+d.plug); else if (d.sr) s2r(d.sr); else if (d.why) { const i = +d.why; if (!sr.why.includes(i)) sr.why.push(i); if (T.sr.why.every((w, j) => !w[2] || sr.why.includes(j))) sr.n = Math.max(sr.n, 3); panel(); } else if (d.b) robot(d.b, b.closest('.link').dataset.k); else if (d.copy) copyCode(d.copy, b); else if (d.down) saveFile(`minitomas_${d.down === 'mine' ? L.id : d.down}.ino`, codeOf(d.down), 'text/plain'); else if (d.tick) { const i = +d.tick; tk.has(i) ? tk.delete(i) : tk.add(i); if (tk.size === T[L.id].length) sim.realDone = true; panel(); check(); } });
function setPin(k, t) { // 쓸 수 없는 번호는 막고, 다른 센서가 쓰는 번호면 서로 바꿈
  const v = +t.value, c = cfg(), o = Object.keys(PINS).find(x => x !== k && c[x] === v), l = t.closest('label'); let m = '';
  if (!PINS[k].includes(v) || o && !PINS[o].includes(c[k])) m = T.pinBad.replace('%s', PINS[k].join(', ')); else { S.real[k] = v; if (o) { S.real[o] = c[k]; m = T.pinSwap.replace('%s', T['p_' + o]).replace('%n', c[k]); } }
  for (const i of document.querySelectorAll('input[data-real]')) if (PINS[i.dataset.real]) i.value = cfg()[i.dataset.real]; if (l.nextElementSibling?.className === 'pe') l.nextElementSibling.remove(); if (m) { const p = document.createElement('p'); p.className = 'pe'; p.role = 'alert'; p.textContent = m; l.after(p); }
}
document.addEventListener('change', e => { const k = e.target.dataset?.real; if (k) { const t = e.target; if (t.type === 'checkbox') S.real[k] = t.checked ? !REAL[k] : REAL[k]; else if (PINS[k]) setPin(k, t); else { const v = Math.round(+t.value); S.real[k] = v >= +t.min && v <= +t.max ? v : cfg()[k]; t.value = S.real[k]; } save(); return bot.state === 'ready' && bot.live ? bot.config(cfg()).catch(() => { msg = T.b_sendfail; drawLink(); }) : undefined; }
  const a = e.target.dataset?.a; if (a === 'lang') lang(e.target.value); else if (a === 'wob') { wob = e.target.checked; place(false); } else if (a === 'batt' || a === 'floor') { a === 'batt' ? batt = e.target.value : floor = e.target.value; place(false); document.querySelector(`#ctl [data-a=${a}]`)?.focus(); } else if (a === 'q') { const v = e.target.value; S.q = v === 'auto' ? undefined : +v; S.auto = undefined; save(); view?.quality(S.q ?? 'auto'); } else if (a === 'field') { field = e.target.value; place(true); } });
addEventListener('beforeunload', keep);
T = UI[S.lang]; document.documentElement.lang = HTML_LANG[S.lang]; define(S.lang); home(); const go = new URLSearchParams(location.search).get('lesson'); if (go) open(go);
window.__mt = { get sim() { return sim; }, get ws() { return ws; }, get L() { return L; }, get passed() { return passed; }, get view() { return view; }, get ok() { return ok; }, codeOf, bot, LESSONS, open, home, put, run, stop, place, lang, set speed(v) { speed = v; }, fast(max = 200) { let n = 0; while (running && n++ < max / DT) tick(); return passed; } };
