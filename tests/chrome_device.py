# 끝에서 끝까지: 실제 화면(크롬) → 가짜 USB → 가상 ESP32(QEMU). 빈 플래시에 펌웨어 설치 → 블록 보내기 → 실행 → 센서 값 → 다시 연결
import subprocess, socket, time, os, sys, base64, threading
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); Q = os.environ.get('QEMU', '/tmp/qemu/qemu/bin/qemu-system-xtensa'); open('/tmp/f2.bin', 'wb').write(b'\xff' * 4194304); out = '/tmp/shots'; bad = []
class Dev:
    p = s = None; buf = out = b''; crash = 0; sig = (False, False); lock = threading.Lock(); boots = []
    def boot(self, dl):
        if self.p: self.p.kill(); self.p.wait()
        if self.s: self.s.close()
        self.out = b''; self.boots.append('D' if dl else 'N'); self.p = subprocess.Popen([Q, '-nographic', '-machine', 'esp32', '-drive', 'file=/tmp/f2.bin,if=mtd,format=raw', '-serial', 'tcp:127.0.0.1:5601,server,nowait', '-monitor', 'none', '-global', 'driver=timer.esp32.timg,property=wdt_disable,value=true'] + (['-global', 'driver=esp32.gpio,property=strap_mode,value=0x0f'] if dl else []), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(80):
            try: self.s = socket.create_connection(('127.0.0.1', 5601)); break
            except OSError: time.sleep(.05)
        self.s.settimeout(0.02)
    def signals(self, d, r): # DTR=IO0, RTS=EN (자동 리셋 회로)
        od, orr = self.sig; self.sig = (d, r)
        if orr and not r: self.boot(d)
    def write(self, b): self.s.sendall(base64.b64decode(b))
    def read(self):
        try:
            d = self.s.recv(65536); self.out = (self.out + d)[-6000:]
            # CPU 가 바쁘면 QEMU 가 제조사 시작 코드에서 멈출 때가 있음(빈 프로그램도 60번 중 3번) → 그때만 다시 켬
            if b'Rebooting' in self.out and self.out.count(b'Guru') and b'miniTomas' not in self.out: self.out = b''; self.crash += 1; self.boot(False)
            return base64.b64encode(d).decode()
        except (socket.timeout, OSError): return ''
D = Dev(); D.boot(False)
MOCK = '''(()=>{const b=u=>{let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)};
class P{constructor(){this.connected=true}getInfo(){return{usbVendorId:0x1a86,usbProductId:0x7523}}
async open(o){if(this.on)throw new DOMException('open','InvalidStateError');this.on=true;const me=this;let stop=false;this._stop=()=>{stop=true};
this.readable=new ReadableStream({async pull(c){while(!stop){const d=await __rd();if(stop)break;if(d){c.enqueue(Uint8Array.from(atob(d),x=>x.charCodeAt(0)));return}await new Promise(r=>setTimeout(r,3))}try{c.close()}catch{}},cancel(){stop=true}});
this.writable=new WritableStream({async write(u){await __wr(b(u))}})}
async close(){if(this.readable?.locked||this.writable?.locked)throw new TypeError('locked');this._stop?.();this.on=false;this.readable=this.writable=null}
async setSignals(s){this.d=s.dataTerminalReady??this.d??false;this.r=s.requestToSend??this.r??false;await __sg(!!this.d,!!this.r)}async getSignals(){return{}}addEventListener(){}removeEventListener(){}}
const p=new P();Object.defineProperty(navigator,'serial',{value:{getPorts:async()=>[],requestPort:async()=>p,addEventListener(){},removeEventListener(){}},configurable:true})})()'''
with sync_playwright() as w:
    b = w.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1440, 'height': 860}); log = []; T0 = time.time(); pg.on('console', lambda m: log.append(f'{time.time()-T0:.0f}s ' + m.text)); pg.on('pageerror', lambda e: log.append('ERR ' + str(e)))
    pg.expose_function('__rd', D.read); pg.expose_function('__wr', D.write); pg.expose_function('__sg', D.signals); pg.add_init_script(MOCK)
    pg.goto('file://' + root + '/index.html?lang=ko&lesson=w1'); pg.wait_for_timeout(500); pg.screenshot(path=out + '/d1.png')
    st = lambda: pg.evaluate('__mt.bot.state')
    def until(f, t, n):
        e = time.time() + t
        while time.time() < e:
            if n.startswith('설치') and st() == 'off': break
            if f(): return print('OK ', n)
            pg.wait_for_timeout(200)
        bad.append(n); print('BAD', n, st(), log[-4:]); pg.screenshot(path=out + '/fail.png')
    pg.evaluate('__mt.view.draw=()=>{}') # 이 서버에는 GPU 가 없어 3D 가 통신과 가상 보드를 밀어냄
    pg.evaluate('__mt.bot.ways=[[115200,true]]') # QEMU 는 공식 esptool 로도 stub 이 돌지 않아 직접 쓰기 방식으로 시험
    link = pg.locator('.link[data-k=setup]'); link.locator('[data-b=connect]').click(); until(lambda: st() == 'new', 12, '빈 보드 알아차림'); pg.screenshot(path=out + '/d2.png')
    t = time.time(); link.locator('[data-b=install]').click(); until(lambda: pg.evaluate('__mt.bot.pct') > 30, 90, '설치 진행'); pg.screenshot(path=out + '/d3.png'); until(lambda: st() == 'ready', 240, '설치 뒤 연결'); print('   설치 시간', round(time.time() - t), 's 부팅', ''.join(D.boots), '에뮬레이터 멈춤', D.crash); 
    if not bad:
        first = pg.locator('.link[data-k=first]'); first.locator('[data-b=run]').click(); until(lambda: '아직 블록이 없어요' in first.inner_text(), 6, '빈 로봇에서 실행 안내'); first.locator('[data-b=send]').click(); until(lambda: '보냈어요' in first.inner_text(), 6, '블록 보내기'); first.locator('[data-b=run]').click(); until(lambda: pg.evaluate('__mt.bot.running'), 4, '실행 시작'); until(lambda: not pg.evaluate('__mt.bot.running'), 6, '실행 끝'); pg.screenshot(path=out + '/d4.png')
        pg.evaluate("__mt.open('w3')"); pg.wait_for_timeout(300); pg.locator('[data-b=sens]').click(); until(lambda: 'cm' in pg.locator('.lv').inner_text(), 6, '센서 값'); pg.check('[data-real=pressLow]'); until(lambda: pg.locator('.lv i.x').count() == 2, 5, '설정 바꾸면 바로 반영'); pg.screenshot(path=out + '/d5.png'); pg.uncheck('[data-real=pressLow]'); pg.locator('[data-b=sens]').click()
        pg.evaluate("__mt.open('t3');__mt.put({blocks:{blocks:[{type:'mt_start',next:{block:{type:'mt_say',inputs:{T:{shadow:{type:'math_number',fields:{NUM:7}}}},next:{block:{type:'mt_wait',inputs:{S:{shadow:{type:'math_number',fields:{NUM:30}}}}}}}}}]}})"); pg.wait_for_timeout(300); pg.click('#ctl [data-a=send]'); until(lambda: '보냈어요' in (pg.locator('#toast').inner_text() or ''), 6, '수업 화면에서 보내기'); pg.click('[data-a=real]'); pg.wait_for_timeout(300); pg.locator('dialog [data-b=run]').click(); until(lambda: '7' in (pg.locator('dialog .lv').inner_text() or ''), 5, '로봇이 말한 값 보기'); '연결하지 못했어요' in pg.locator('dialog').inner_text() and bad.append('엉뚱한 안내'); pg.evaluate('__mt.bot.running') or bad.append('running'); pg.screenshot(path=out + '/d6.png'); pg.locator('dialog [data-b=stop]').click(); until(lambda: not pg.evaluate('__mt.bot.running'), 4, '정지')
        pg.reload(); pg.wait_for_timeout(500); pg.evaluate('__mt.view.draw=()=>{}');  pg.locator('.link [data-b=connect]').first.click(); until(lambda: st() == 'ready', 12, '새로 고침 뒤 다시 연결')
    print('log', [l for l in log if 'GPU' not in l][-5:]); b.close()
D.p.kill(); bad and print('보드가 보낸 것', D.out.decode('utf8', 'replace')[-3000:]); print('BAD', bad); sys.exit(bool(bad))
