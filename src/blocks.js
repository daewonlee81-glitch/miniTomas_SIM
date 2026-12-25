// blocks.js — 스크래치 모양 블록 정의 (Blockly zelos 모양)
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as koM from 'blockly/msg/ko'; import * as enM from 'blockly/msg/en'; import * as zhM from 'blockly/msg/zh-hant';
import { BLK } from './i18n.js';
export { Blockly };
const C = { ev: '#d99a00', mo: '#3f86e8', se: '#2e9cbf', co: '#e08a00', op: '#43a047', va: '#e2701a', my: '#e0506b', lo: '#8a5fe0' };
delete Blockly.Blocks.procedures_defreturn; delete Blockly.Blocks.procedures_callreturn; delete Blockly.Blocks.procedures_ifreturn;
export const theme = Blockly.Theme.defineTheme('mt', { name: 'mt', base: Blockly.Themes.Zelos, blockStyles: { variable_blocks: { colourPrimary: C.va }, procedure_blocks: { colourPrimary: C.my }, math_blocks: { colourPrimary: C.va } }, componentStyles: { workspaceBackgroundColour: '#f8f9fa', toolboxBackgroundColour: '#ffffff', flyoutBackgroundColour: '#eceff1', flyoutOpacity: .96, scrollbarColour: '#b8c0c6' }, fontStyle: { family: 'inherit', weight: '600', size: 11.5 }, startHats: true });
const V = n => ({ type: 'input_value', name: n }), B = n => ({ type: 'input_value', name: n, check: 'Boolean' }), D = (n, o) => ({ type: 'field_dropdown', name: n, options: o }), ST = n => ({ type: 'input_statement', name: n });
export function define(lang) {
  const t = BLK[lang]; const m = { ko: koM, en: enM, zh: zhM }[lang]; Blockly.setLocale(m.default || m);
  const FB = D('DIR', [[t.F, 'F'], [t.B, 'B']]), RL = D('DIR', [[t.R, 'R'], [t.L, 'L']]);
  const st = (type, colour, message0, args0 = [], x = {}) => ({ type, colour, message0, args0, previousStatement: null, nextStatement: null, inputsInline: true, ...x });
  const rp = (type, colour, message0, args0 = [], out = 'Number') => ({ type, colour, message0, args0, output: out, inputsInline: true });
  const defs = [
    { type: 'mt_start', colour: C.ev, message0: t.start, nextStatement: null, hat: 'cap' },
    st('mt_move', C.mo, t.move, [FB, V('P'), V('S')], { tooltip: t.tip }), st('mt_turn', C.mo, t.turn, [RL, V('P'), V('S')], { tooltip: t.tip }),
    st('mt_run', C.mo, t.run, [FB, V('P')], { tooltip: t.tip }), st('mt_spin', C.mo, t.spin, [RL, V('P')], { tooltip: t.tip }), st('mt_wheels', C.mo, t.wheels, [V('L'), V('R')], { tooltip: t.tip }),
    st('mt_motor', C.mo, t.motor, [D('M', [[t.m1, '1'], [t.m2, '2'], ['M3', '3'], ['M4', '4']]), FB, V('P')], { tooltip: t.tip }), st('mt_stop', C.mo, t.stop),
    st('mt_say', C.lo, t.say, [V('T')]),
    rp('mt_distance', C.se, t.dist), rp('mt_bumper', C.se, t.bumper, [D('SIDE', [[t.sE, 'E'], [t.sL, 'L'], [t.sR, 'R'], [t.sB, 'B']])], 'Boolean'), rp('mt_black', C.se, t.black, [D('C', [[t.K, 'B'], [t.W, 'W']])], 'Boolean'), rp('mt_timer', C.se, t.timer), st('mt_timer_reset', C.se, t.treset),
    st('mt_wait', C.co, t.wait, [V('S')]), st('mt_wait_until', C.co, t.waitU, [B('C')]),
    st('mt_repeat', C.co, t.rep, [V('N')], { message1: '%1', args1: [ST('DO')] }), st('mt_forever', C.co, t.forever, [], { message1: '%1', args1: [ST('DO')], nextStatement: undefined }), st('mt_until', C.co, t.until, [B('C')], { message1: '%1', args1: [ST('DO')] }),
    st('mt_if', C.co, t.if, [B('C')], { message1: '%1', args1: [ST('DO')] }), st('mt_ifelse', C.co, t.if, [B('C')], { message1: '%1', args1: [ST('DO')], message2: t.else, message3: '%1', args3: [ST('ELSE')] }),
    st('mt_stopall', C.co, t.stopall, [], { nextStatement: undefined }),
    rp('mt_arith', C.op, '%1 %2 %3', [V('A'), D('OP', [['+', '+'], ['−', '-'], ['×', '*'], ['÷', '/']]), V('B')]), rp('mt_random', C.op, t.rand, [V('A'), V('B')]),
    rp('mt_compare', C.op, '%1 %2 %3', [V('A'), D('OP', [['<', '<'], ['=', '='], ['>', '>']]), V('B')], 'Boolean'), rp('mt_logic', C.op, '%1 %2 %3', [B('A'), D('OP', [[t.and, 'AND'], [t.or, 'OR']]), B('B')], 'Boolean'), rp('mt_not', C.op, t.not, [B('A')], 'Boolean'),
  ];
  for (const d of defs) { if (d.nextStatement === undefined) delete d.nextStatement; delete Blockly.Blocks[d.type]; }
  Blockly.defineBlocksWithJsonArray(defs);
  Blockly.Blocks.math_number.init = function () { this.appendDummyInput().appendField(new Blockly.FieldNumber(0), 'NUM'); this.setOutput(true, 'Number'); this.setColour('#7a8a94'); };
}
const N = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
const DEF = {
  mt_move: { P: 100, S: 1 }, mt_turn: { P: 100, S: 1 }, mt_run: { P: 100 }, mt_spin: { P: 100 }, mt_wheels: { L: 100, R: 100 }, mt_motor: { P: 100 }, mt_wait: { S: 1 }, mt_repeat: { N: 4 },
  mt_arith: { A: 1, B: 1 }, mt_random: { A: 1, B: 10 }, mt_compare: { A: 0, B: 15 }, mt_say: { T: 0 },
};
export function toolbox(lang, lesson) {
  const t = BLK[lang], has = b => lesson.blocks.includes(b), item = type => ({ kind: 'block', type, inputs: Object.fromEntries(Object.entries(DEF[type] || {}).map(([k, v]) => [k, N(v)])) });
  const cat = (name, colour, list) => { const c = list.filter(has).map(item); return c.length ? { kind: 'category', name, colour, contents: c } : null; };
  const c = [
    cat(t.cMo, C.mo, ['mt_move', 'mt_turn', 'mt_run', 'mt_spin', 'mt_wheels', 'mt_motor', 'mt_stop']), cat(t.cSe, C.se, ['mt_distance', 'mt_bumper', 'mt_black', 'mt_timer', 'mt_timer_reset']),
    cat(t.cCo, C.co, ['mt_wait', 'mt_repeat', 'mt_forever', 'mt_if', 'mt_ifelse', 'mt_wait_until', 'mt_until', 'mt_stopall']), cat(t.cOp, C.op, ['mt_compare', 'mt_logic', 'mt_not', 'mt_arith', 'mt_random']), cat(t.cLo, C.lo, ['mt_say']),
    lesson.vars && { kind: 'category', name: t.cVa, colour: C.va, custom: 'VARIABLE' }, lesson.procs && { kind: 'category', name: t.cMy, colour: C.my, custom: 'PROCEDURE' },
  ].filter(Boolean);
  return { kind: 'categoryToolbox', contents: c };
}
