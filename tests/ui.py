# 실제 화면 테스트: python3 tests/ui.py [저장할 폴더]
import sys, os, json
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'; os.makedirs(out, exist_ok=True)
bad = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1440, 'height': 860}); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') and 'GPU stall' not in m.text and 'swiftshader' not in m.text.lower() else None); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('requestfailed', lambda r: errs.append('REQ ' + r.url))
    pg.goto('file://' + root + '/index.html?lang=ko'); pg.screenshot(path=out + '/home.png')
    # 모든 수업: 실제 블록 창에 예시 답안을 넣고 저장 형식 그대로 실행
    for l in pg.evaluate('__mt.LESSONS.map(l=>[l.id,l.kind||"",!!l.answer])'):
        if not l[2]: continue
        for lg in (('ko', 'en', 'zh') if l[0] in ('m5', 't3', 't4', 'r4') else ('ko',)):
            r = pg.evaluate('''([id,lg])=>{__mt.lang(lg);__mt.open(id);__mt.put(structuredClone(__mt.L.answer));__mt.run();return __mt.fast()}''', [l[0], lg])
            print(l[0], lg, r); (r or bad.append(l[0] + lg))
        if l[0] in ('l3', 'm5', 's1', 't2', 't4', 'r2', 'r4', 'r5', 'r6'): pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/{l[0]}.png')
    pg.evaluate("__mt.lang('ko')")
    pg.evaluate("__mt.open('l1')"); pg.wait_for_timeout(600)
    for k in ['board', 'motor', 'batt', 'us', 'bump', 'line']: pg.click(f'[data-part={k}]')
    pg.wait_for_timeout(300); pg.screenshot(path=out + '/l1.png'); pg.evaluate('__mt.passed') or bad.append('l1')
    # 선은 빠진 채로 시작 → 카드마다 꽂힘 → 스위치를 켜야 불이 들어오고 통과
    cab = lambda: pg.evaluate("(__mt.view.cable&&Object.values(__mt.view.cable).join(''))"); led = lambda: pg.evaluate("__mt.view.bot.led.color.getHexString()"); knob = lambda: pg.evaluate("(()=>{const k=__mt.view.bot.knobMesh;let p=k;while(p.parent)p=p.parent;return p===__mt.view.s?Math.round((k.position.z+2.8)*10):'화면에 없음'})()"); until = lambda f, n: any((pg.wait_for_timeout(100), f())[1] for _ in range(150)) or bad.append('l2 ' + n)
    pg.evaluate("__mt.open('l2')"); pg.wait_for_timeout(300); (cab() == '0000000' and led() == '3a4440') or bad.append(f'l2 처음 {cab()} {led()}'); pg.click('[data-plug="3"]'); pg.wait_for_timeout(300); (cab() == '0000000' and led() == '3a4440') or bad.append('l2 스위치 먼저')
    for i, w in enumerate(('1100000', '1111110', '1111111')): pg.click(f'[data-plug="{i}"]'); until(lambda: cab() == w, f'{i} 꽂힘')
    led() == '3a4440' or bad.append('l2 스위치 전 불'); knob() == -2 or bad.append(f'l2 켜기 전 손잡이 {knob()}'); pg.click('[data-plug="0"]'); until(lambda: cab() != '1111111', '다시 보기'); until(lambda: cab() == '1111111', '다시 보기 끝'); pg.click('[data-plug="3"]'); until(lambda: led() == '3be06a', '불 켜짐'); until(lambda: knob() == 2, '손잡이 ON'); until(lambda: pg.evaluate('__mt.passed'), '통과')
    pg.screenshot(path=out + '/l2.png'); pg.evaluate('__mt.passed') or bad.append('l2')
    # 실제 로봇 수업: 카드 · 보정 값이 코드에 들어가는지 · 보내기 창
    # 배터리 · 바닥 조건과 「실제 로봇과 다름」 안내
    pg.evaluate("__mt.home()"); pg.locator('#home .warn').is_visible() or bad.append('첫 화면 안내'); pg.click('#home .warn button'); '물리엔진은 들어 있지 않아요' in pg.inner_text('dialog') or bad.append('안내 창'); pg.screenshot(path=f'{out}/phys.png'); pg.click('dialog [data-x]'); pg.evaluate("__mt.open('m1')"); pg.locator('#phys').is_visible() or bad.append('수업 안내')
    far = lambda: pg.evaluate("(__mt.put(structuredClone(__mt.L.answer)),__mt.run(),__mt.fast(),Math.round(__mt.sim.dist))"); a = far(); pg.select_option('[data-a=batt]', 'low'); b1 = far(); pg.select_option('[data-a=floor]', 'carpet'); b2 = far(); pg.screenshot(path=f'{out}/env.png'); (a == 60 and b1 == 45 and b2 == 38) or bad.append(f'조건 {a} {b1} {b2}')
    pg.evaluate("__mt.open('sr')"); pg.evaluate("[__mt.sim.opt.batt,__mt.sim.opt.floor]") == [None, None] or bad.append('sr 조건'); pg.evaluate("__mt.open('m1')"); pg.select_option('[data-a=batt]', 'full'); pg.select_option('[data-a=floor]', 'mat')
    # 떨어지는 장면: 뒤로 나가면 바닥(-12)까지 떨어지고, 처음 자리로 돌아오면 똑바로 섬
    pg.evaluate("()=>{__mt.open('r1');const p=structuredClone(__mt.L.answer),m=p.blocks.blocks[0].next.block;delete m.next;m.fields.DIR='B';__mt.put(p);__mt.run();__mt.fast()}"); any((pg.wait_for_timeout(100), pg.evaluate("[...__mt.view.falls.values()].some(f=>f.done)"))[1] for _ in range(120)); y = pg.evaluate("[__mt.sim.fail,[...__mt.view.falls.values()][0].p.y]"); (y[0] == 'fall' and -12 < y[1] < 0) or bad.append(f'떨어짐 {y}'); pg.click('[data-a=place]'); pg.wait_for_timeout(300); pg.evaluate("__mt.view.bot.g.position.y") == 0 or bad.append('처음 자리')
    # Sim2Real: 시뮬레이터 60cm → 진짜처럼 40cm → 까닭 3개 → 속도 맞추기 → 다음은 실제 로봇
    pg.evaluate("__mt.open('sr')"); sr = lambda k: (pg.click(f'[data-sr="{k}"]'), any((pg.wait_for_timeout(100), pg.locator('[data-sr][disabled]').count() == 0)[1] for _ in range(400)) or bad.append('sr 멈춤 ' + k))
    sr('0'); sr('1'); [pg.click(f'[data-why="{i}"]') for i in (2, 0, 1)]; pg.locator('[data-sr="150"]').count() == 0 or bad.append('sr 까닭 전에 열림'); pg.click('[data-why="3"]'); sr('110'); pg.locator('[data-sr=end]').count() == 0 or bad.append('sr 맞추기 전에 열림'); sr('150')
    [''.join(c for c in x if c.isdigit()) for x in pg.locator('.big2').all_inner_texts()] == ['60', '40', '60'] or bad.append('sr 거리 ' + str(pg.locator('.big2').all_inner_texts())); pg.click('[data-sr=end]'); pg.locator('#pass').is_visible() or bad.append('sr 통과'); pg.screenshot(path=f'{out}/sr.png'); pg.click('#pass [data-a=next]'); pg.evaluate("[__mt.L.id,document.querySelector('#cards').scrollTop]") == ['w1', 0] or bad.append('sr 다음')
    for l in ('w1', 'w2', 'w3'):
        pg.evaluate(f"__mt.open('{l}')"); pg.wait_for_timeout(400)
        if l == 'w2': pg.fill('[data-real=cm]', '32'); pg.fill('[data-real=deg]', '200'); pg.check('[data-real=m2r]')
        pg.locator('[data-tick="0"]').focus(); n = pg.locator('[data-tick]').count(); pg.screenshot(path=f'{out}/{l}.png')
        for i in range(n): pg.click(f'[data-tick="{i}"]')
        pg.wait_for_timeout(150); pg.evaluate('__mt.passed') or bad.append(l)
    c = pg.evaluate("__mt.codeOf('square')"); ('1.250f' in c and '0.900f' in c and '{ 1, -1, 1, 1 }' in c) or bad.append('calib')
    pg.evaluate("__mt.open('m5');__mt.put(structuredClone(__mt.L.answer))"); pg.click('[data-a=real]'); pg.wait_for_timeout(300); 'for (int i1' in pg.locator('dialog pre').text_content() or bad.append('dialog-code'); pg.screenshot(path=out + '/real.png'); pg.click('dialog [data-a=close]')
    # 사람처럼: 블록 서랍에서 끌어다 붙이고 실행
    pg.evaluate("__mt.open('l3');__mt.put({blocks:{languageVersion:0,blocks:[{type:'mt_start',x:30,y:30}]}})"); pg.wait_for_timeout(500)
    pg.click('.blocklyToolboxCategory'); pg.wait_for_timeout(500); f = pg.locator('.blocklyFlyout .blocklyDraggable').first.bounding_box(); h = pg.evaluate("(()=>{const r=__mt.ws.getTopBlocks()[0].getSvgRoot().getBoundingClientRect();return {x:r.x,y:r.y,height:r.height}})()")
    pg.screenshot(path=out + '/flyout.png'); pg.mouse.move(f['x'] + 14, f['y'] + 14); pg.mouse.down(); pg.mouse.move(f['x'] + 60, f['y'] + 80, steps=6); pg.mouse.move(h['x'] + 14, h['y'] + h['height'] + 10, steps=8); pg.mouse.up(); pg.wait_for_timeout(500)
    pg.click('[data-a=run]'); pg.wait_for_timeout(700); pg.screenshot(path=out + '/running.png'); pg.wait_for_timeout(9000); (pg.evaluate('__mt.passed') or bad.append('drag-run')); pg.screenshot(path=out + '/drag.png')
    # 언어 바꿔도 블록 유지 · 새로 고침 뒤 유지
    n = pg.evaluate('__mt.ws.getAllBlocks().length'); pg.select_option('#bar select', 'zh'); pg.evaluate('__mt.ws.getAllBlocks().length') == n or bad.append('lang-keep'); pg.wait_for_timeout(300); pg.screenshot(path=out + '/zh.png')
    pg.goto('file://' + root + '/index.html?lang=en&lesson=l3'); pg.wait_for_timeout(600); pg.evaluate('__mt.ws.getAllBlocks().length') == n or bad.append('reload-keep')
    # 꺼진 전원 · 빈 프로그램 안내
    pg.click('[data-a=power]'); pg.click('[data-a=run]'); pg.inner_text('#toast').startswith('The power') or bad.append('power-msg')
    # 변수 만들기 · 자유 연습
    pg.evaluate("__mt.open('free')"); pg.wait_for_timeout(400); pg.locator('.blocklyToolboxCategory').nth(5).click(); pg.wait_for_timeout(400); pg.locator('.blocklyFlyoutButton').first.click(); pg.fill('dialog input', 'count'); pg.click('dialog .pri'); pg.wait_for_timeout(400); pg.screenshot(path=out + '/free.png'); len(pg.evaluate('__mt.ws.getVariableMap().getAllVariables().map(v=>v.getName())')) or bad.append('var')
    for w, h in ((390, 844), (820, 1180), (1100, 760)):
        pg.set_viewport_size({'width': w, 'height': h}); pg.evaluate("__mt.home()"); pg.wait_for_timeout(200); pg.screenshot(path=f'{out}/home{w}.png'); o = pg.evaluate('document.documentElement.scrollWidth-innerWidth'); o > 0 and bad.append(f'overflow home {w} {o}')
        pg.evaluate("__mt.open('s1')"); pg.wait_for_timeout(300)
        for t in 'LBS':
            if w <= 900: pg.click(f'#tabs [data-tab={t}]')
            pg.wait_for_timeout(400); pg.screenshot(path=f'{out}/s1_{w}_{t}.png')
        o = pg.evaluate('document.documentElement.scrollWidth-innerWidth'); o > 0 and bad.append(f'overflow {w} {o} ' + str(pg.evaluate("[...document.querySelectorAll('#lesson *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&getComputedStyle(e).visibility!='hidden').slice(0,6).map(e=>e.tagName+'#'+e.id+'.'+(e.className.baseVal??e.className))")))
        pg.evaluate("__mt.open('l1')"); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/l1_{w}.png'); pg.evaluate("__mt.open('w2')"); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/w2_{w}.png')
    print('console:', errs[:8]); print('BAD', bad); b.close()
sys.exit(1 if bad or errs else 0)
