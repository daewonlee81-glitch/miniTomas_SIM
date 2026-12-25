// device.js — 크롬(Web Serial)에서 미니토마스 보드 연결 · 펌웨어 설치 · 프로그램 보내기
import { ESPLoader, Transport } from 'esptool-js';
import { VERSION, FILES, DATA } from './firmware.js';
import { line, config } from './vm.js';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// stub 없이 ESP32 ROM 에 직접 쓸 때: esptool-js 0.8 은 새 칩용 형식(인자 5개 · 4바이트)으로 보내 ESP32 가 거부하므로 맞는 형식으로 바꿈
function direct_(ld) {
  ld.FLASH_WRITE_SIZE = 0x400; const words = (...a) => new Uint8Array(new Uint32Array(a).buffer);
  ld.runStub = async () => { await ld.checkCommand('spi attach', 0x0D, words(0, 0)); await ld.checkCommand('spi params', 0x0B, words(0, 4 << 20, 65536, 4096, 256, 65535)); };
  ld.flashBegin = async (size, offset) => { const n = Math.ceil(size / ld.FLASH_WRITE_SIZE); await ld.checkCommand('flash begin', 0x02, words(ld.chip.getEraseSize(offset, size), n, ld.FLASH_WRITE_SIZE, offset), undefined, undefined, 15000); return n; };
}
export const bot = {
  state: 'off', pct: 0, live: null, said: '', running: false, port: null, onchange: () => {}, // state: off · busy · new(펌웨어 없음) · old(이전 판) · install · ready
  supported: () => !!navigator.serial,
  set(s, o = {}) { Object.assign(this, o); this.state = s; this.onchange(); },
  async connect() {
    if (this.port) await this.close(); let p; const known = await navigator.serial.getPorts(); p = known.length === 1 && known[0].connected !== false && !this.pickNext ? known[0] : await navigator.serial.requestPort(); this.pickNext = false; this.port = p; this.set('busy');
    try { await this.open(); await this.greet(); } catch (e) { await this.close(); this.pickNext = true; throw e; }
  },
  async open() {
    await this.port.open({ baudRate: 115200, bufferSize: 8192 }); try { await this.port.setSignals({ dataTerminalReady: false, requestToSend: false }); } catch { /* 신호선이 없는 장치 */ }
    this.lines = []; this.wait = null; this.reader = this.port.readable.getReader(); this.writer = this.port.writable.getWriter(); this.loop = this.read(this.reader);
  },
  async read(rd) {
    const d = new TextDecoder(); let b = ''; try { for (;;) { const { value, done } = await rd.read(); if (done) break; b += d.decode(value, { stream: true }); let i; while ((i = b.indexOf('\n')) >= 0) { this.got(b.slice(0, i).trim()); b = b.slice(i + 1); } if (b.length > 4000) b = ''; } } catch { if (this.state !== 'install') this.lost(); }
  },
  got(s) {
    this.heard = Date.now(); if (/^miniTomas \d/.test(s)) this.hi = 1;
    let m; if ((m = s.match(/^V (\d+) ([01]) ([01]) ([01])$/))) { this.live = { cm: +m[1], black: m[2] === '1', l: m[3] === '1', r: m[4] === '1' }; return this.onchange('live'); }
    if (s.startsWith('SAY ')) { this.said = s.slice(4); return this.onchange('live'); } if (s === 'RUN') { this.running = true; this.onchange('live'); } if (s === 'END' || s === 'OK X') { this.running = false; this.onchange('live'); }
    if (this.wait?.re.test(s)) { const w = this.wait; this.wait = null; clearTimeout(w.t); w.ok(s); }
  },
  cmd(...a) { const p = (this.queue || Promise.resolve()).then(() => this.cmd1(...a)); this.queue = p.catch(() => {}); return p; }, // 단추를 빨리 눌러도 명령이 섞이지 않게 차례로
  async cmd1(s, re, ms = 3000) { // 한 줄 보내고 답을 기다림. 긴 줄은 나눠 보냄
    if (!this.port) throw new Error('closed');
    const p = re && new Promise((ok, no) => { this.wait = { re, ok, t: setTimeout(() => { this.wait = null; no(new Error('timeout')); }, ms + s.length / 8) }; }); p?.catch(() => {});
    const u = new TextEncoder().encode(s + '\n'); for (let i = 0; i < u.length; i += 64) { await this.writer.write(u.slice(i, i + 64)); if (u.length > 64) await sleep(6); } return p;
  },
  // 켜지는 중인 보드에 말을 걸지 않게: 보드가 인사하거나 ms 동안 조용할 때까지 기다림
  async calm(ms, max) { const t0 = Date.now(); this.heard = this.hi = 0; while (!this.hi && Date.now() - Math.max(t0, this.heard) < ms && Date.now() - t0 < max) await sleep(50); },
  async greet(n = 6, calm = 400, max = 4000) { await this.calm(calm, max); for (let i = 0; i < n; i++) try { const m = (await this.cmd('H', /^miniTomas \d+ \d+/, 500)).match(/^miniTomas (\d+)/); return this.set(+m[1] < VERSION ? 'old' : 'ready'); } catch (e) { if (e.message !== 'timeout') throw e; } this.set('new'); },
  async send(json, cfg) { const r = await this.cmd(line(json, cfg), /^(OK P|ERR .*)$/, 4000); if (r !== 'OK P') throw new Error(r); },
  async config(cfg) { const r = await this.cmd(config(cfg), /^(OK C|ERR .*)$/, 2000); if (r !== 'OK C') throw new Error(r); },
  async run() { this.said = ''; const r = await this.cmd('R', /^RUN|^ERR/); if (r !== 'RUN') throw new Error(r); }, stop() { return this.cmd('X', /^OK X/); }, stream(on) { if (!on) this.live = null; return this.cmd(on ? 'S1' : 'S0', /^OK S/); },
  async release() { try { await this.reader?.cancel(); } catch { /* */ } await this.loop; try { this.reader?.releaseLock(); } catch { /* */ } try { await this.writer?.ready; this.writer?.releaseLock(); } catch { /* */ } try { await this.port?.close(); } catch { /* */ } },
  async close() { if (!this.port) return; const s = this.state; this.state = 'install'; await this.release(); this.port = null; this.live = null; this.running = false; this.state = s; this.set('off'); },
  lost() { this.port = null; this.set('off', { live: null, running: false }); },
  async install() {
    this.set('install', { pct: 0, live: null, running: false }); await this.release(); let tr;
    try {
      const raw = Uint8Array.from(atob(DATA), c => c.charCodeAt(0)), all = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); let o = 0;
      const files = () => { o = 0; return FILES.map(([address, n]) => ({ address, data: all.slice(o, o += n) })); }, done = FILES.map((_, i) => FILES.slice(0, i).reduce((a, f) => a + f[1], 0)), log = []; this.log = log;
      // 빠르게 → 천천히 → 보조 프로그램(stub) 없이 칩에 직접. 칩을 아예 못 찾으면 바로 멈춤
      const ways = this.ways || [[460800], [115200], [115200, true]];
      for (let w = 0; ; w++) {
        const [baudrate, direct] = ways[w]; let found = false; this.pct = 0; this.onchange('live'); tr = new Transport(this.port, false);
        const ld = new ESPLoader({ transport: tr, baudrate, romBaudrate: 115200, terminal: { clean() {}, write: s => log.push(s), writeLine: s => log.push(s) } }); if (direct) direct_(ld);
        try {
          const check = ld.runStub.bind(ld); ld.runStub = async () => { found = true; if (ld.chip.CHIP_NAME !== 'ESP32') throw Object.assign(new Error('chip ' + ld.chip.CHIP_NAME), { final: true }); return check(); };
          await ld.main(); await ld.writeFlash({ fileArray: files(), flashMode: 'keep', flashFreq: 'keep', flashSize: 'keep', eraseAll: false, compress: !direct, reportProgress: (i, x, n) => { this.pct = Math.round((done[i] + FILES[i][1] * x / n) / all.length * 100); this.onchange('live'); } });
          await ld.after('hard_reset'); await tr.disconnect(); tr = null; break;
        } catch (e) { log.push(`[${baudrate}${direct ? ' direct' : ''}] ${e.message}`); try { await tr?.disconnect(); } catch { /* */ } tr = null; if (!found || e.final || w === ways.length - 1) throw e; await sleep(300); }
      }
      await sleep(300); this.set('busy'); await this.open(); await this.greet(12, 6000, 12000); if (this.state !== 'ready') throw new Error('no answer');
    } catch (e) { console.info('install:', e.message, this.log?.slice(-8).join(' / ')); this.state = 'install'; await this.release(); this.port = null; this.pickNext = true; this.set('off'); throw e; }
  },
};
navigator.serial?.addEventListener?.('disconnect', e => { if ((e.port || e.target) === bot.port && bot.state !== 'install') bot.lost(); });
