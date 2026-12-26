# 보안 확인: 이상한 주소 · 깨지거나 조작된 저장값 · 악성 블록 파일 · 로봇 응답 · 핀 번호 · 바깥 통신
import http.server, threading, functools, os, sys, json
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad = []
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
sv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=R)); threading.Thread(target=sv.serve_forever, daemon=True).start(); U = f'http://127.0.0.1:{sv.server_port}/'
def ok(c, n): print('OK ' if c else 'BAD', n); c or bad.append(n)
X = '<img src=x onerror="window.PWN=1">'; CI = 'a\n#include <evil.h>\nvoid hacked(){}//*/'
def prog(n): return {'app': 'minitomas-sim', 'program': {'blocks': {'languageVersion': 0, 'blocks': [{'type': 'mt_start', 'next': {'block': {'type': 'mt_say', 'inputs': {'T': {'block': {'type': 'text', 'fields': {'TEXT': n}}}}, 'next': {'block': {'type': 'procedures_callnoreturn', 'extraState': {'name': n}}}}}}, {'type': 'procedures_defnoreturn', 'y': 300, 'fields': {'NAME': n}}]}, 'variables': [{'name': n, 'id': 'v1'}]}}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    def page(ls=None, q='?lang=ko'):
        c = b.new_context(); g = c.new_page(); g.er = []; g.ext = []; g.csp = []; g.on('pageerror', lambda e: g.er.append(str(e)[:120])); g.on('request', lambda r: r.url.startswith((U, 'data:', 'blob:')) or g.ext.append(r.url)); g.on('console', lambda m: 'Content Security' in m.text and g.csp.append(m.text[:200]))
        if ls is not None: g.goto(U); g.evaluate("v=>localStorage.setItem('minitomas.v1',v)", ls)
        g.goto(U + q); g.wait_for_timeout(400); return g
    for q in ('lang=constructor', 'lang=__proto__', 'lesson=__proto__', 'lesson=%3Cimg%20src=x%20onerror=PWN=1%3E'): g = page(q='?' + q); ok(len(g.inner_text('body')) > 500 and not g.er, '주소 ' + q); g.context.close()
    for n, v in {'깨진 글자': '{', 'null': 'null', '배열': '[]', '빈 칸': json.dumps({'lang': 'constructor', 'done': None, 'prog': None, 'real': None}), '없는 블록': json.dumps({'prog': {'m1': {'blocks': {'blocks': [{'type': 'nope'}]}}}}), '시작 없음': json.dumps({'prog': {'m1': {}}}), '스크립트': json.dumps({'real': {'cm': '">' + X, 'trig': X}}), '겹친 핀': json.dumps({'real': {'trig': 25, 'line': 6}})}.items():
        g = page(v, '?lang=ko&lesson=m1'); g.wait_for_timeout(500); g.click('[data-a=real]'); g.wait_for_timeout(300); r = g.evaluate("[window.PWN===undefined,__mt.codeOf('mine').includes('TRIG_PIN = 26, ECHO_PIN = 25, LINE_PIN = 33'),document.querySelectorAll('.blocklyDraggable').length>0]"); ok(all(r) and not g.er, f'저장값 {n} {r if not all(r) else ""}{g.er}'); g.context.close()
    g = page(json.dumps({'done': {'l1': 1}, 'real': {'cm': 37, 'm1r': True, 'trig': 22}, 'q': 0}), '?lang=ko&lesson=m1'); k = g.evaluate("(__mt.home(),JSON.parse(localStorage.getItem('minitomas.v1')))"); ok(k['real'] == {'cm': 37, 'm1r': True, 'trig': 22} and k['done'] == {'l1': 1} and k['q'] == 0, '바른 저장값은 그대로'); g.context.close()
    for n, t in (('스크립트', X), ('코드 끼워 넣기', CI)):
        g = page(); g.evaluate("__mt.open('free')"); f = '/tmp/mt-evil.json'; open(f, 'w').write(json.dumps(prog(t)))
        with g.expect_file_chooser() as fc: g.click('[data-a=open]')
        fc.value.set_files(f); g.wait_for_timeout(800); g.evaluate('__mt.run()'); g.wait_for_timeout(400); g.click('[data-a=real]'); g.wait_for_timeout(300); code = g.evaluate("__mt.codeOf('mine')"); ok(g.locator('.blocklyDraggable').count() > 3 and g.evaluate('window.PWN===undefined') and not any(l.startswith(('#include <evil', 'void hacked')) for l in code.split('\n')), '블록 파일 ' + n); g.context.close()
    g = page(q='?lang=ko&lesson=w1'); g.evaluate("x=>{__mt.bot.supported=()=>true;__mt.bot.set('ready');__mt.bot.got('SAY '+x)}", X); g.wait_for_timeout(300); ok(g.evaluate('window.PWN===undefined'), '로봇 응답')
    g.evaluate("()=>{const d=document.createElement('div');d.innerHTML='<img src=x onerror=\"window.PWN=1\">';document.body.append(d);const s=document.createElement('script');s.textContent='window.PWN=2';document.body.append(s);fetch('https://example.com/').then(()=>{window.PWN=3},()=>{})}"); g.wait_for_timeout(800); ok(g.evaluate('window.PWN===undefined') and g.csp, '보안 정책이 끼워 넣은 스크립트와 바깥 통신을 막음'); g.context.close()
    g = page(q='?lang=ko&lesson=m1'); g.click('[data-a=real]'); g.locator('dialog summary').first.click(); val = lambda k: g.locator(f'dialog [data-real={k}]').input_value()
    def put(k, v): i = g.locator(f'dialog [data-real={k}]'); i.fill(str(v)); i.dispatch_event('change'); return g.locator('dialog .pe').all_inner_texts()
    for v in (12, 6, 39, 0, 99): m = put('trig', v); ok(val('trig') == '26' and '쓸 수 있는 번호' in ''.join(m), f'Trig {v}번 막기')
    m = put('trig', 25); ok((val('trig'), val('echo')) == ('25', '26') and '바꿨어요' in ''.join(m), f'겹치면 서로 바꾸기 {m}'); m = put('echo', 39); ok(val('echo') == '39' and not m, 'Echo 39번 허용'); m = put('trig', 39); ok(val('trig') == '25' and m, '입력 전용 번호로 바꾸기 막기'); os.makedirs('/tmp/shots', exist_ok=True); g.screenshot(path='/tmp/shots/pin.png'); ok(not g.er and not g.ext and not g.csp, f'오류 · 바깥 통신 없음 {g.er}{g.ext}{g.csp}'); b.close()
print('BAD', bad); sys.exit(bool(bad))
