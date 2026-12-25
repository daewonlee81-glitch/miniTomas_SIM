// tests/qemu.py 가 보낼 줄 만들기 → /tmp/lines.json
import { LESSONS } from '../src/lessons.js'; import { REAL } from '../src/arduino.js'; import { line, config } from '../src/vm.js'; import { writeFileSync } from 'fs';
const A = id => LESSONS.find(l => l.id === id).answer; writeFileSync('/tmp/lines.json', JSON.stringify({ l3: line(A('l3'), { ...REAL, cm: 32, m2r: true }), r2: line(A('r2'), REAL), bad: line(A('l3'), { ...REAL, trig: 39 }), cfg: config({ ...REAL, cm: 50 }) }));
