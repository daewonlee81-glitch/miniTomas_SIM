import { LESSONS } from '../src/lessons.js'; import { runHeadless, build } from '../src/engine.js';
let bad = 0;
for (const l of LESSONS) { if (!l.sol) continue; const r = []; let last;
  for (let s = 1; s <= 12; s++) { const o = { seed: s * 31, level: l.level }; last = runHeadless(l, l.answer, o); r.push(last.pass ? '.' : (last.sim.fail || 'x')); }
  const empty = runHeadless(l, build([]), { seed: 3 }, 40).pass; const ok = (l.id === 'r6' ? r.filter(q => q === '.').length >= 9 : r.every(q => q === '.')) && !empty; if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', l.id, r.join(' '), 't=' + last.sim.t.toFixed(1), 'score=' + last.sim.score, 'ok=' + last.ok, empty ? 'EMPTY PASSES!' : ''); }
for (const lv of [1, 2, 3]) { const l = LESSONS.find(q => q.id === 'r6'); let w = 0; for (let s = 1; s <= 40; s++) if (runHeadless(l, l.answer, { seed: s * 17, level: lv }).pass) w++; console.log('sumo level', lv, 'wins', w + '/40'); }
for (const l of LESSONS.filter(q => q.sol)) { let w = 0; for (let s = 1; s <= 20; s++) if (runHeadless(l, l.answer, { seed: s * 13, level: 1, wobble: true }).pass) w++; process.stdout.write(l.id + ' wobble ' + w + '/20 · '); }
console.log(); process.exit(bad ? 1 : 0);
