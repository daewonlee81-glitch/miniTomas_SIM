#!/bin/bash
# 펌웨어 빌드 → src/firmware.js (크롬에서 설치할 자료). arduino-cli + esp32:esp32 필요
set -e; cd "$(dirname "$0")/.."; CLI=${ARDUINO_CLI:-/tmp/ard/arduino-cli}; O=${OUT:-/tmp/fw}
$CLI compile -b esp32:esp32:esp32:FlashMode=dio,FlashFreq=40 --warnings more --output-dir $O firmware/miniTomasRunner | tail -2
B=$(ls -d ~/.arduino15/packages/esp32/hardware/esp32/*/tools/partitions/boot_app0.bin | tail -1)
python3 - "$O/miniTomasRunner.ino" "$B" <<'P'
import sys, zlib, base64, json
o, b = sys.argv[1:]; F = [(0x1000, o + '.bootloader.bin'), (0x8000, o + '.partitions.bin'), (0xe000, b), (0x10000, o + '.bin')]; d = [(a, open(f, 'rb').read()) for a, f in F]
z = zlib.compress(b''.join(x for _, x in d), 9); open('src/firmware.js', 'w').write('// 자동 생성: tools/firmware.sh — firmware/miniTomasRunner (Arduino-ESP32 core: LGPL-2.1, ESP-IDF: Apache-2.0)\nexport const VERSION = 1;\nexport const FILES = ' + json.dumps([[a, len(x)] for a, x in d]) + ';\nexport const DATA = "' + base64.b64encode(z).decode() + '";\n'); print('firmware.js', len(z) // 1024, 'KB')
P
