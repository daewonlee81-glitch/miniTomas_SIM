// arduino.js — 블록(JSON) → 미니토마스 보드(ESP32)용 Arduino C++ 코드
/* 센서를 꽂을 수 있는 번호. 뺀 것: 0·2·4(보드 버튼), 1·3(USB), 6~11(보드 내부 메모리), 12~19(모터). Trig 는 신호를 내보내야 해서 34 이상(입력 전용)은 안 됨 */
const OUT = [5, 21, 22, 23, 25, 26, 27, 32, 33], IN = [...OUT, 34, 35, 36, 39]; export const PINS = { trig: OUT, echo: IN, line: IN, bl: IN, br: IN };
export function cleanReal(r) { // 저장된 설정에서 알맞은 값만 남김
  const o = {}; if (!r || typeof r !== 'object') return o;
  for (const k in REAL) { const v = r[k]; if (typeof REAL[k] === 'boolean' ? typeof v === 'boolean' : Number.isInteger(v) && (PINS[k] ? PINS[k].includes(v) : k === 'cm' ? v >= 5 && v <= 200 : v >= 20 && v <= 900)) o[k] = v; }
  const p = Object.keys(PINS); if (new Set(p.map(k => o[k] ?? REAL[k])).size < p.length) p.forEach(k => delete o[k]); return o;
}
export const REAL = { m1r: false, m2r: false, cm: 40, deg: 180, trig: 26, echo: 25, line: 33, bl: 32, br: 27, blackHigh: true, pressLow: true };
const MP = [[12, 13], [14, 15], [16, 17], [18, 19]]; // 보드에 인쇄된 모터 핀
const k3 = v => (Math.round(v * 1000) / 1000).toFixed(3) + 'f';
export function toArduino(json, cfg = {}, title = 'miniTomas') {
  const c = { ...REAL, ...cfg }, top = json?.blocks?.blocks || [], vars = json?.variables || [], names = {}, used = new Set(['line', 'speed']);
  const id = (s, p) => { let n = p + String(s).normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); if (n === p) n = p + 'x'; let u = n, i = 2; while (used.has(u)) u = n + '_' + i++; used.add(u); return u; };
  for (const v of vars) names[v.id] = id(v.name, 'v_'); const procs = {}; for (const b of top) if (b.type === 'procedures_defnoreturn') procs[b.fields.NAME] = id(b.fields.NAME, 'my_');
  const inp = (b, n) => { const i = b.inputs?.[n]; return i && (i.block || i.shadow); }, num = (b, n, e) => val(inp(b, n), e) || '0', bool = (b, n, e) => val(inp(b, n), e) || 'false';
  const F = v => { const s = String(+v || 0); return /[.e]/.test(s) ? s + 'f' : s + '.0f'; };
  function val(b, e) {
    if (!b) return ''; const f = b.fields || {};
    switch (b.type) {
      case 'math_number': return F(f.NUM); case 'text': return JSON.stringify(String(f.TEXT));
      case 'variables_get': return e?.[f.VAR.id] || names[f.VAR.id] || '0.0f';
      case 'mt_distance': return 'distanceCm()'; case 'mt_bumper': return { L: 'bumpL()', R: 'bumpR()', B: '(bumpL() && bumpR())', E: '(bumpL() || bumpR())' }[f.SIDE]; case 'mt_black': return f.C === 'W' ? '!seesBlack()' : 'seesBlack()'; case 'mt_timer': return 'timerSec()';
      case 'mt_arith': return f.OP === '/' ? `safeDiv(${num(b, 'A', e)}, ${num(b, 'B', e)})` : `(${num(b, 'A', e)} ${f.OP} ${num(b, 'B', e)})`; case 'mt_random': return `randomBetween(${num(b, 'A', e)}, ${num(b, 'B', e)})`;
      case 'mt_compare': return f.OP === '=' ? `(fabsf(${num(b, 'A', e)} - ${num(b, 'B', e)}) < 0.001f)` : `(${num(b, 'A', e)} ${f.OP} ${num(b, 'B', e)})`; case 'mt_logic': return `(${bool(b, 'A', e)} ${f.OP === 'AND' ? '&&' : '||'} ${bool(b, 'B', e)})`; case 'mt_not': return `!(${bool(b, 'A', e)})`;
    } return '0';
  }
  let li = 0;
  function seq(b, d, e) { let o = ''; const p = '  '.repeat(d); for (; b; b = b.next?.block) { if (b.disabledReasons?.length) continue; o += st(b, d, e).split('\n').map(l => l ? p + l : l).join('\n') + '\n'; if (['mt_forever', 'mt_stopall'].includes(b.type)) break; } return o; }
  function st(b, d, e) {
    const f = b.fields || {}, N = n => num(b, n, e), B = n => { const s = seq(inp(b, n), 1, e); return '{\n' + s + '}'; }, neg = f.DIR === 'B' || f.DIR === 'L' ? '-' : '';
    switch (b.type) {
      case 'mt_move': return `moveFor(${neg}(${N('P')}), ${N('S')});`; case 'mt_turn': return `turnFor(${neg}(${N('P')}), ${N('S')});`; case 'mt_run': return `drive(${neg}(${N('P')}), ${neg}(${N('P')}));`; case 'mt_spin': return `spin(${neg}(${N('P')}));`;
      case 'mt_wheels': return `drive(${N('L')}, ${N('R')});`; case 'mt_motor': return `motor(${f.M}, ${neg}(${N('P')}) * MOVE_K);`; case 'mt_stop': return 'stopAll();'; case 'mt_say': return `Serial.println(${val(inp(b, 'T'), e) || '0'});`;
      case 'mt_wait': return `waitSec(${N('S')});`; case 'mt_wait_until': return `while (!(${bool(b, 'C', e)})) delay(5);`;
      case 'mt_repeat': { const i = 'i' + ++li; return `for (int ${i} = 0; ${i} < (int)roundf(${N('N')}); ${i}++) ${B('DO')}`; } case 'mt_forever': return `while (true) ${B('DO').replace(/}$/, '  delay(5);\n}')}`; case 'mt_until': return `while (!(${bool(b, 'C', e)})) ${B('DO').replace(/}$/, '  delay(5);\n}')}`;
      case 'mt_if': return `if (${bool(b, 'C', e)}) ${B('DO')}`; case 'mt_ifelse': return `if (${bool(b, 'C', e)}) ${B('DO')} else ${B('ELSE')}`; case 'mt_stopall': return 'finish();'; case 'mt_timer_reset': return 't0 = millis();';
      case 'variables_set': return `${e?.[f.VAR.id] || names[f.VAR.id]} = ${val(inp(b, 'VALUE'), e) || '0'};`; case 'math_change': return `${e?.[f.VAR.id] || names[f.VAR.id]} += ${N('DELTA')};`;
      case 'procedures_callnoreturn': { const n = procs[b.extraState?.name]; return n ? `${n}(${(b.extraState?.params || []).map((_, i) => N('ARG' + i)).join(', ')});` : ''; }
    } return `// ${b.type}`;
  }
  const sig = b => `void ${procs[b.fields.NAME]}(${(b.extraState?.params || []).map(p => 'float ' + 'p_' + (names[p.id] || p.name.replace(/\W/g, '_'))).join(', ')})`, defs = top.filter(b => b.type === 'procedures_defnoreturn'), hats = top.filter(b => b.type === 'mt_start');
  const fn = defs.map(b => sig(b) + ' {\n' + seq(inp(b, 'STACK'), 1, Object.fromEntries((b.extraState?.params || []).map(p => [p.id, 'p_' + (names[p.id] || p.name.replace(/\W/g, '_'))]))) + '}\n').join('\n');
  return `// ${title} — miniTomas Simulator → ESP32 (Arduino)
// 1) Arduino IDE > Board: "ESP32 Dev Module"   2) Upload   3) Put the robot on the floor, press button 0

// ---- Pins (same numbers as printed on the board) ----
const int MOTOR[4][2] = { ${MP.map(p => `{${p}}`).join(', ')} };  // M1 left, M2 right, M3, M4
const int DIRECTION[4] = { ${c.m1r ? -1 : 1}, ${c.m2r ? -1 : 1}, 1, 1 };
const int TRIG_PIN = ${c.trig}, ECHO_PIN = ${c.echo}, LINE_PIN = ${c.line}, BUMP_L = ${c.bl}, BUMP_R = ${c.br}, START_BUTTON = 0;
const int BLACK = ${c.blackHigh ? 'HIGH' : 'LOW'}, PRESSED = ${c.pressLow ? 'LOW' : 'HIGH'};

// ---- Calibration: makes the real robot match the simulator ----
const float MOVE_K = ${k3(40 / (c.cm || 40))};  // speed 100 for 2 s went ${c.cm} cm (simulator: 40)
const float TURN_K = ${k3(180 / (c.deg || 180))};  // speed 100 for 2 s turned ${c.deg} degrees (simulator: 180)

unsigned long t0 = 0;
${vars.map(v => `float ${names[v.id]} = 0;`).join('\n')}

void motor(int n, float speed) {
  int s = constrain((int)roundf(speed * DIRECTION[n - 1]), -255, 255);
  analogWrite(MOTOR[n - 1][0], s > 0 ? s : 0);
  analogWrite(MOTOR[n - 1][1], s < 0 ? -s : 0);
}
void drive(float left, float right) { motor(1, left * MOVE_K); motor(2, right * MOVE_K); }
void spin(float speed) { motor(1, speed * TURN_K); motor(2, -speed * TURN_K); }
void stopAll() { for (int n = 1; n <= 4; n++) motor(n, 0); }
void waitSec(float s) { if (s > 0) delay((unsigned long)(s * 1000)); }
void moveFor(float speed, float s) { drive(speed, speed); waitSec(s); drive(0, 0); delay(300); }
void turnFor(float speed, float s) { spin(speed); waitSec(s); drive(0, 0); delay(300); }
void finish() { stopAll(); while (true) delay(100); }
bool seesBlack() { return digitalRead(LINE_PIN) == BLACK; }
bool bumpL() { return digitalRead(BUMP_L) == PRESSED; }
bool bumpR() { return digitalRead(BUMP_R) == PRESSED; }
float timerSec() { return (millis() - t0) / 1000.0f; }
float safeDiv(float a, float b) { return b == 0 ? 0 : a / b; }
float randomBetween(float a, float b) { if (a > b) { float t = a; a = b; b = t; } if (a == floorf(a) && b == floorf(b)) return random((long)a, (long)b + 1); return a + (b - a) * random(0, 10001) / 10000.0f; }
float distanceCm() {  // reads at most every 40 ms; 300 = nothing in front
  static unsigned long last = 0; static float cm = 300;
  if (last && millis() - last < 40) return cm;
  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(3); digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10); digitalWrite(TRIG_PIN, LOW);
  unsigned long us = pulseIn(ECHO_PIN, HIGH, 18000); last = millis(); cm = us ? us / 58.0f : 300; return cm;
}
${defs.map(b => sig(b) + ';').join('\n')}
${fn ? '\n' + fn : ''}
void program() {
${hats[0]?.next ? seq(hats[0].next.block, 1) : ''}}
${hats.length > 1 ? '// Only the first start block is used on the real robot.\n' : ''}
void setup() {
  Serial.begin(115200);
  for (int m = 0; m < 4; m++) for (int p = 0; p < 2; p++) pinMode(MOTOR[m][p], OUTPUT);
  pinMode(TRIG_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT); pinMode(LINE_PIN, INPUT);
  pinMode(BUMP_L, INPUT_PULLUP); pinMode(BUMP_R, INPUT_PULLUP); pinMode(START_BUTTON, INPUT_PULLUP);
  randomSeed(esp_random()); stopAll();
}
void loop() {  // button 0 = the "when clicked" block
  if (digitalRead(START_BUTTON) == LOW) { while (digitalRead(START_BUTTON) == LOW) delay(10); delay(500); t0 = millis(); program(); stopAll(); }
}
`;
}
const mv = (t, dir) => ({ blocks: { blocks: [{ type: 'mt_start', id: 's', next: { block: { type: t, fields: { DIR: dir }, inputs: { P: { shadow: { type: 'math_number', fields: { NUM: 100 } } }, S: { shadow: { type: 'math_number', fields: { NUM: 2 } } } } } } }] } });
export const MEASURE = { move: mv('mt_move', 'F'), turn: mv('mt_turn', 'R') };
export function sensorCheck(cfg) { // 센서 값을 계속 보여 주는 프로그램
  return toArduino({ blocks: { blocks: [] } }, cfg, 'Sensor check').replace(/void loop\(\)[\s\S]*$/, `void loop() {  // open Serial Monitor (115200)
  Serial.print("distance "); Serial.print(distanceCm(), 0); Serial.print(" cm   line "); Serial.print(seesBlack() ? "BLACK" : "white");
  Serial.print("   left "); Serial.print(bumpL() ? "PRESSED" : "-"); Serial.print("   right "); Serial.println(bumpR() ? "PRESSED" : "-"); delay(200);
}
`);
}
