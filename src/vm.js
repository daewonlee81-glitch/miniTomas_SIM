// vm.js — 블록(JSON) → 보드 실행 프로그램(firmware/miniTomasRunner/vm.h)이 읽는 바이트
import { REAL } from './arduino.js';
const OP = Object.fromEntries('END PUSH LOAD STORE ADDV ARG STARG ADDARG ADD SUB MUL DIV LT EQ GT AND OR NOT RND DIST BLACK BL BR BE BB TIMER TRESET MOTOR DRIVE STOP WAIT YIELD JMP JZ REP CALL RET HALT SAY SAYB ROUND DUP NEG'.split(' ').map((n, i) => [n, i]));
const BOOL = ['mt_bumper', 'mt_black', 'mt_compare', 'mt_logic', 'mt_not'];
export function compileVM(json) {
  const top = json?.blocks?.blocks || [], code = [], vars = {}, defs = {}, addr = {}, fix = [];
  for (const b of top) if (b.type === 'procedures_defnoreturn') defs[b.fields.NAME] = b;
  const o = (n, ...x) => code.push(OP[n], ...x), f32 = v => o('PUSH', ...new Uint8Array(new Float32Array([Number.isFinite(+v) ? +v : 0]).buffer)), jump = n => { o(n, 0, 0); return code.length - 2; }, set = (p, v = code.length) => { code[p] = v & 255; code[p + 1] = v >> 8; };
  const V = id => vars[id] ??= Object.keys(vars).length, inp = (b, n) => { const i = b.inputs?.[n]; return i && (i.block || i.shadow); };
  function val(b, e) {
    if (!b) return f32(0); const f = b.fields || {}, two = (a, c = 'B') => { val(inp(b, a === 'AB' ? 'A' : a), e); val(inp(b, c), e); };
    switch (b.type) {
      case 'math_number': return f32(f.NUM); case 'text': return f32(f.TEXT); case 'variables_get': return e && f.VAR.id in e ? o('ARG', e[f.VAR.id]) : o('LOAD', V(f.VAR.id));
      case 'mt_distance': return o('DIST'); case 'mt_black': o('BLACK'); if (f.C === 'W') o('NOT'); return; case 'mt_bumper': return o({ L: 'BL', R: 'BR', B: 'BB', E: 'BE' }[f.SIDE]); case 'mt_timer': return o('TIMER');
      case 'mt_arith': two('AB'); return o({ '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV' }[f.OP]); case 'mt_random': two('AB'); return o('RND'); case 'mt_compare': two('AB'); return o({ '<': 'LT', '>': 'GT', '=': 'EQ' }[f.OP]);
      case 'mt_logic': two('AB'); return o(f.OP === 'AND' ? 'AND' : 'OR'); case 'mt_not': val(inp(b, 'A'), e); return o('NOT');
    } f32(0);
  }
  const sgn = (b, n, e, neg) => { val(inp(b, n), e); if (neg) o('NEG'); }, both = (b, e, neg, spin) => { sgn(b, 'P', e, neg); o('DUP'); if (spin) o('NEG'); o('DRIVE'); };
  function seq(b, e) { for (; b; b = b.next?.block) if (!b.disabledReasons?.length) stm(b, e); }
  function stm(b, e) {
    const f = b.fields || {}, neg = f.DIR === 'B' || f.DIR === 'L', body = n => seq(inp(b, n), e);
    switch (b.type) {
      case 'mt_move': both(b, e, neg); val(inp(b, 'S'), e); o('WAIT'); f32(0); f32(0); o('DRIVE'); f32(.3); return o('WAIT');
      case 'mt_turn': both(b, e, neg, 1); val(inp(b, 'S'), e); o('WAIT'); f32(0); f32(0); o('DRIVE'); f32(.3); return o('WAIT');
      case 'mt_run': return both(b, e, neg); case 'mt_spin': return both(b, e, neg, 1); case 'mt_wheels': val(inp(b, 'L'), e); val(inp(b, 'R'), e); return o('DRIVE');
      case 'mt_motor': sgn(b, 'P', e, neg); return o('MOTOR', +f.M); case 'mt_stop': return o('STOP'); case 'mt_say': { const t = inp(b, 'T'); val(t, e); return o(BOOL.includes(t?.type) ? 'SAYB' : 'SAY'); }
      case 'mt_wait': val(inp(b, 'S'), e); return o('WAIT'); case 'mt_wait_until': { const s = code.length; val(inp(b, 'C'), e); o('NOT'); const x = jump('JZ'); o('YIELD'); set(jump('JMP'), s); return set(x); }
      case 'mt_repeat': { val(inp(b, 'N'), e); o('ROUND'); const s = code.length, x = jump('REP'); body('DO'); o('YIELD'); set(jump('JMP'), s); return set(x); }
      case 'mt_forever': { const s = code.length; body('DO'); o('YIELD'); return set(jump('JMP'), s); } case 'mt_until': { const s = code.length; val(inp(b, 'C'), e); o('NOT'); const x = jump('JZ'); body('DO'); o('YIELD'); set(jump('JMP'), s); return set(x); }
      case 'mt_if': { val(inp(b, 'C'), e); const x = jump('JZ'); body('DO'); return set(x); } case 'mt_ifelse': { val(inp(b, 'C'), e); const x = jump('JZ'); body('DO'); const y = jump('JMP'); set(x); body('ELSE'); return set(y); }
      case 'mt_stopall': return o('HALT'); case 'mt_timer_reset': return o('TRESET');
      case 'variables_set': val(inp(b, 'VALUE'), e); return e && f.VAR.id in e ? o('STARG', e[f.VAR.id]) : o('STORE', V(f.VAR.id)); case 'math_change': val(inp(b, 'DELTA'), e); return e && f.VAR.id in e ? o('ADDARG', e[f.VAR.id]) : o('ADDV', V(f.VAR.id));
      case 'procedures_callnoreturn': { const n = b.extraState?.name, d = defs[n]; if (!d) return; const k = d.extraState?.params?.length || 0; for (let i = 0; i < k; i++) val(inp(b, 'ARG' + i), e); fix.push([jump('CALL'), n]); return code.push(k); }
    }
  }
  const starts = []; for (const b of top.filter(b => b.type === 'mt_start').slice(0, 6)) { starts.push(code.length); seq(b.next?.block); o('END'); }
  for (const n in defs) { addr[n] = code.length; const d = defs[n]; seq(inp(d, 'STACK'), Object.fromEntries((d.extraState?.params || []).map((p, i) => [p.id, i]))); o('RET'); }
  for (const [p, n] of fix) set(p, addr[n]); const nv = Object.keys(vars).length; if (code.length > 8192 || nv > 48) throw new Error('too long');
  return new Uint8Array([77, 84, 1, starts.length, ...starts.flatMap(s => [s & 255, s >> 8]), nv, code.length & 255, code.length >> 8, ...code]);
}
const b64 = p => btoa(Array.from(p, b => String.fromCharCode(b)).join(''));
function head(cfg) { const c = { ...REAL, ...cfg }; return new Uint8Array([1, 12, 13, 14, 15, 16, 17, 18, 19, c.m1r ? 255 : 1, c.m2r ? 255 : 1, 1, 1, c.trig, c.echo, c.line, c.bl, c.br, +!!c.blackHigh, +!!c.pressLow, ...new Uint8Array(new Float32Array([40 / (c.cm || 40), 180 / (c.deg || 180)]).buffer)]); }
export const config = cfg => 'C ' + b64(head(cfg));
export function packet(json, cfg = {}) { // 설정 + 프로그램
  const p = compileVM(json), h = head(cfg), r = new Uint8Array(h.length + p.length); r.set(h); r.set(p, h.length); return r;
}
export function crc32(u) { let c = ~0; for (const x of u) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; }
export const line = (json, cfg) => { const p = packet(json, cfg); return `P ${crc32(p).toString(16)} ${b64(p)}`; };
