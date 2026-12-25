# 가상 ESP32(QEMU)에서 펌웨어 확인: 부팅 · 인사 · 저장 · 실행 · 정지 · 재부팅 뒤 유지 · 잘못된 자료 거부
import subprocess, socket, time, json, shutil, sys, os
Q = os.environ.get('QEMU', '/tmp/qemu/qemu/bin/qemu-system-xtensa'); shutil.copy('/tmp/fw/miniTomasRunner.ino.merged.bin', '/tmp/flash.bin'); L = json.load(open('/tmp/lines.json')); bad = []
def boot():
    p = subprocess.Popen([Q, '-nographic', '-machine', 'esp32', '-drive', 'file=/tmp/flash.bin,if=mtd,format=raw', '-serial', 'tcp:127.0.0.1:5599,server,nowait', '-monitor', 'none', '-global', 'driver=timer.esp32.timg,property=wdt_disable,value=true'], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    for _ in range(50):
        try: s = socket.create_connection(('127.0.0.1', 5599)); break
        except OSError: time.sleep(.1)
    s.settimeout(.3); return p, s
def read(s, t, until=None):
    b = b''; e = time.time() + t
    while time.time() < e:
        try: b += s.recv(4096)
        except socket.timeout: pass
        if until and until.encode() in b: break
    return b.decode('utf8', 'replace')
def cmd(s, c, until, t=8): [(s.sendall(((c + '\n').encode())[i:i + 64]), time.sleep(.006)) for i in range(0, len(c) + 1, 64)]; r = read(s, t, until); ok = until in r; print('OK ' if ok else 'BAD', c[:24], '→', r.strip().replace('\r', '').replace('\n', ' | ')[-150:]); ok or bad.append(c[:12]); return r
p, s = boot(); r = read(s, 15, 'miniTomas 1'); print(r[-200:]); 'miniTomas 1' in r or bad.append('boot')
cmd(s, 'H', 'miniTomas 1 0'); cmd(s, 'R', 'ERR EMPTY'); cmd(s, L['l3'], 'OK P'); cmd(s, 'D', '1 -1  1.250 1.000')
t = time.time(); r = cmd(s, 'R', 'END', 12); print('  실행 시간', round(time.time() - t, 2), '(예상 1.3)')
cmd(s, L['l3'][:-6], 'ERR'); cmd(s, L['bad'], 'ERR PROGRAM'); cmd(s, 'H', 'miniTomas 1'); cmd(s, 'P zz', 'ERR FORMAT'); cmd(s, 'x' * 13500, 'ERR LONG'); cmd(s, 'S1', 'V '); cmd(s, 'S0', 'OK S')
cmd(s, L['cfg'], 'OK C'); cmd(s, 'H', 'miniTomas 1 68'); cmd(s, L['r2'], 'OK P'); cmd(s, 'R', 'RUN'); time.sleep(1); cmd(s, 'X', 'OK X'); n = cmd(s, 'H', 'miniTomas 1').split('miniTomas 1 ')[1].split()[0]
p.kill(); p.wait(); p, s = boot(); r = read(s, 15, 'miniTomas 1 ' + n); print('재부팅', r[-60:].strip()); ('miniTomas 1 ' + n) in r or bad.append('keep'); cmd(s, 'R', 'RUN'); p.kill(); print('BAD', bad); sys.exit(bool(bad))
