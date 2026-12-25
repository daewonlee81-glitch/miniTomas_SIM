# 앱 설치 확인: 설치 조건 · 기기별 안내 · 인터넷 없이 열기 · 화면 품질 · WebGL 없는 기기
import http.server, threading, functools, os, sys, json
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out = os.environ.get('SHOTS', '/tmp/shots'); os.makedirs(out, exist_ok=True); bad = []; er = []
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
sv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=R)); threading.Thread(target=sv.serve_forever, daemon=True).start(); U = f'http://127.0.0.1:{sv.server_port}/?pwa'
def ok(c, n): print('OK ' if c else 'BAD', n); c or bad.append(n)
A = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']; UA = {'ios': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', 'kakao': 'Mozilla/5.0 (Linux; Android 13; SM-A135N; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 KAKAOTALK 10.4', 'android': 'Mozilla/5.0 (Linux; Android 13; SM-A135N) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', 'mac': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15', 'firefox': 'Mozilla/5.0 (Windows NT 10.0; rv:120.0) Gecko/20100101 Firefox/120.0'}
WANT = {'ios': '공유 버튼', 'kakao': '다른 브라우저로 열기', 'android': '크롬 오른쪽 위', 'mac': 'Dock에 추가', 'firefox': '지원하지 않아요'}
with sync_playwright() as p:
    c = p.chromium.launch_persistent_context('/tmp/pwa-prof', args=A, viewport={'width': 1280, 'height': 720}, locale='ko-KR'); pg = c.pages[0]; pg.on('pageerror', lambda e: er.append(str(e))); pg.goto(U); pg.wait_for_function('navigator.serviceWorker.ready.then(()=>true)'); pg.reload(); pg.wait_for_timeout(1500)
    cdp = c.new_cdp_session(pg); e = cdp.send('Page.getInstallabilityErrors')['installabilityErrors']; ok([x for x in e if x['errorId'] != 'in-incognito'] == [], f'설치 조건 {e}'); m = cdp.send('Page.getAppManifest'); ok(not m.get('errors'), f"manifest {m.get('errors')}")
    ok(pg.locator('[data-a=inst]').count() == 1, '설치 버튼'); pg.screenshot(path=out + '/p-home.png')
    c.set_offline(True); sv.shutdown(); pg.goto(U.replace('?pwa', '?pwa&lesson=m5')); pg.wait_for_timeout(2500); ok(pg.evaluate("!!window.__mt && __mt.L.id==='m5'"), '인터넷 없이 열기'); ok(pg.evaluate("(__mt.put(structuredClone(__mt.L.answer)),__mt.run(),__mt.fast())"), '인터넷 없이 수업 통과'); c.close()
    sv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=R)); threading.Thread(target=sv.serve_forever, daemon=True).start(); U = f'http://127.0.0.1:{sv.server_port}/?pwa&lang=ko'; b = p.chromium.launch(args=A)
    for k in UA:
        q = b.new_page(user_agent=UA[k], viewport={'width': 390, 'height': 780}); q.on('pageerror', lambda e: er.append(str(e))); q.goto(U)
        q.click('[data-a=inst]'); t = q.inner_text('dialog'); ok(WANT[k] in t, '안내 ' + k); q.evaluate('document.documentElement.scrollWidth<=innerWidth') or bad.append('넘침'); q.screenshot(path=f'{out}/p-{k}.png'); q.click('dialog [data-x]'); q.close()
    q = b.new_page(); q.on('pageerror', lambda e: er.append(str(e))); q.goto(U)
    for lv in ('0', '1', '2', 'auto'):
        q.evaluate('__mt.home()'); q.select_option('[data-a=q]', lv); q.evaluate("__mt.open('l1')"); q.wait_for_timeout(800); v = q.evaluate('[__mt.view.lv,__mt.view.r.info.render.calls]'); ok((lv == 'auto' or v[0] == int(lv)) and v[1] < 90, f'화면 품질 {lv} {v}')
    q.close(); q = b.new_page(); q.on('pageerror', lambda e: er.append(str(e))); q.add_init_script('const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}'); q.goto(U); ids = q.evaluate("__mt.LESSONS.map(l=>[l.id,!!l.answer])")
    r = [i for i, a in ids if not q.evaluate("([i,a])=>{__mt.open(i);if(!a)return true;__mt.put(structuredClone(__mt.L.answer));__mt.run();return __mt.fast(240)}", [i, a])]; ok(not r and q.evaluate('__mt.view.flat'), f'WebGL 없는 기기에서 모든 수업 {r}')
    b.close()
print('오류', er); print('BAD', bad); sys.exit(bool(bad or er))
