// miniTomas Runner — 한 번만 설치하면 시뮬레이터(크롬)에서 블록 프로그램을 받아 저장하고 실행하는 보드용 프로그램
// 0번 버튼 = ▶ (달리는 중에 누르면 정지). 받은 프로그램은 전원을 꺼도 남습니다.
// USB 시리얼 115200, 한 줄 명령: H(인사) P <crc32> <base64>(저장) C <base64>(설정만) R(실행) X(정지) S1/S0(센서 값 보내기) D(설정 보기)
#include <Preferences.h>
#include "mbedtls/base64.h"
#include "vm.h"
#define VERSION 1
struct Cfg { uint8_t v; uint8_t pin[8]; int8_t dir[4]; uint8_t trig, echo, line, bl, br, blackHigh, pressLow; float kMove, kTurn; } __attribute__((packed));
Cfg cfg = { VERSION, { 12, 13, 14, 15, 16, 17, 18, 19 }, { 1, 1, 1, 1 }, 26, 25, 33, 32, 27, 1, 1, 1.0f, 1.0f };
VM vm; Preferences pref; bool stream = false, wasRunning = false; uint32_t lastS = 0; float target[4] = { 0, 0, 0, 0 };
static uint8_t buf[sizeof(Cfg) + VM::MAXC + 64]; size_t have = 0;

void pwm(int n, float v) { int s = constrain((int)lroundf(v * cfg.dir[n]), -255, 255); analogWrite(cfg.pin[n * 2], s > 0 ? s : 0); analogWrite(cfg.pin[n * 2 + 1], s < 0 ? -s : 0); }
// 두 바퀴가 서로 반대로 돌면 회전 보정, 아니면 직진 보정
void apply() { float k = target[0] * target[1] < 0 ? cfg.kTurn : cfg.kMove; pwm(0, target[0] * k); pwm(1, target[1] * k); }
void hMotor(int n, float v) { if (n < 1 || n > 4) return; target[n - 1] = constrain(v, -255.0f, 255.0f); if (n <= 2) apply(); else pwm(n - 1, target[n - 1]); }
float hDist() {
  static uint32_t last = 0; static float cm = 300; if (last && millis() - last < 40) return cm;
  digitalWrite(cfg.trig, LOW); delayMicroseconds(3); digitalWrite(cfg.trig, HIGH); delayMicroseconds(10); digitalWrite(cfg.trig, LOW);
  unsigned long us = pulseIn(cfg.echo, HIGH, 18000); last = millis(); cm = us ? min(us / 58.0f, 300.0f) : 300; return cm;
}
bool hBlack() { return digitalRead(cfg.line) == (cfg.blackHigh ? HIGH : LOW); }
bool hL() { return digitalRead(cfg.bl) == (cfg.pressLow ? LOW : HIGH); }
bool hR() { return digitalRead(cfg.br) == (cfg.pressLow ? LOW : HIGH); }
void hSay(float v, int kind) { static uint32_t last = 0; static float pv = NAN; if (v == pv && millis() - last < 200) return; if (millis() - last < 20) return; last = millis(); pv = v; Serial.printf("SAY %g\n", v); }
uint32_t hMs() { return millis(); } float hRnd() { return (esp_random() >> 8) / 16777216.0f; }
bool outPin(int p) { return p >= 0 && p < 34 && !(p >= 6 && p <= 11) && p != 1 && p != 3; }
bool inPin(int p) { return p >= 0 && p <= 39 && !(p >= 6 && p <= 11) && p != 1 && p != 3; }
bool goodCfg(const Cfg& c) { if (c.v != VERSION || !outPin(c.trig) || !inPin(c.echo) || !inPin(c.line) || !inPin(c.bl) || !inPin(c.br)) return false; for (int i = 0; i < 8; i++) if (!outPin(c.pin[i])) return false; return c.kMove > 0 && c.kMove < 20 && c.kTurn > 0 && c.kTurn < 20; }
void pins() { for (int i = 0; i < 8; i++) { pinMode(cfg.pin[i], OUTPUT); digitalWrite(cfg.pin[i], LOW); } pinMode(cfg.trig, OUTPUT); pinMode(cfg.echo, INPUT); pinMode(cfg.line, INPUT); pinMode(cfg.bl, cfg.bl < 34 ? INPUT_PULLUP : INPUT); pinMode(cfg.br, cfg.br < 34 ? INPUT_PULLUP : INPUT); pinMode(0, INPUT_PULLUP); }
bool install(size_t n) { // buf = 설정 + 프로그램
  if (n < sizeof(Cfg)) return false; Cfg c; memcpy(&c, buf, sizeof c); if (!goodCfg(c)) return false;
  vm.stop(); if (!vm.load(buf + sizeof(Cfg), n - sizeof(Cfg))) return false; cfg = c; pins(); for (float& t : target) t = 0; have = n; return true;
}
uint32_t crc(const uint8_t* p, size_t n) { uint32_t c = ~0u; while (n--) { c ^= *p++; for (int k = 0; k < 8; k++) c = c >> 1 ^ (0xEDB88320 & -(c & 1)); } return ~c; }
void go() { if (!have) { Serial.println("ERR EMPTY"); return; } vm.start(); wasRunning = true; Serial.println("RUN"); }
void hello() { Serial.printf("miniTomas %d %u\n", VERSION, (unsigned)have); }

void command(char* s) {
  if (!strcmp(s, "H")) hello();
  else if (!strcmp(s, "R")) go();
  else if (!strcmp(s, "X")) { vm.stop(); Serial.println("OK X"); }
  else if (!strcmp(s, "S1") || !strcmp(s, "S0")) { stream = s[1] == '1'; Serial.println("OK S"); }
  else if (!strcmp(s, "D")) Serial.printf("CFG %d %d %d %d %d  %d %d  %.3f %.3f\n", cfg.trig, cfg.echo, cfg.line, cfg.bl, cfg.br, cfg.dir[0], cfg.dir[1], cfg.kMove, cfg.kTurn);
  else if (s[0] == 'C' && s[1] == ' ') { // 핀·보정 설정만 바꾸고 저장된 프로그램은 그대로
    Cfg c; size_t n = 0; vm.stop(); if (mbedtls_base64_decode((unsigned char*)&c, sizeof c, &n, (const unsigned char*)s + 2, strlen(s + 2)) || n != sizeof c || !goodCfg(c)) { Serial.println("ERR CONFIG"); return; }
    cfg = c; pins(); size_t m = pref.getBytesLength("prog"); if (m && m <= sizeof buf && pref.getBytes("prog", buf, m) == m) { memcpy(buf, &c, sizeof c); pref.putBytes("prog", buf, m); } Serial.println("OK C");
  }
  else if (s[0] == 'P' && s[1] == ' ') {
    char* b = strchr(s + 2, ' '); size_t n = 0; if (!b) { Serial.println("ERR FORMAT"); return; } uint32_t want = strtoul(s + 2, NULL, 16); b++; vm.stop();
    if (mbedtls_base64_decode(buf, sizeof buf, &n, (const unsigned char*)b, strlen(b)) || crc(buf, n) != want) { have = 0; Serial.println("ERR CRC"); reload(); return; }
    if (!install(n)) { Serial.println("ERR PROGRAM"); reload(); return; }
    bool saved = pref.putBytes("prog", buf, n) == n; Serial.println(saved ? "OK P" : "ERR SAVE");
  } else if (*s) Serial.println("ERR ?");
}
void reload() { have = 0; size_t n = pref.getBytesLength("prog"); if (n && n <= sizeof buf && pref.getBytes("prog", buf, n) == n) install(n); }

void setup() {
  Serial.setRxBufferSize(2048); Serial.begin(115200); pins(); Hal h; h.ms = hMs; h.motor = hMotor; h.distance = hDist; h.black = hBlack; h.bumpL = hL; h.bumpR = hR; h.say = hSay; h.rnd = hRnd; vm.hal = h;
  pref.begin("minitomas", false); reload(); Serial.println(); hello();
}
void loop() {
  static char* line = (char*)malloc(13000); static size_t n = 0; static bool over = false;
  while (Serial.available()) { char c = Serial.read(); if (c == '\r') continue; if (c == '\n') { line[n] = 0; if (over) Serial.println("ERR LONG"); else command(line); n = 0; over = false; } else if (n < 12990) line[n++] = c; else over = true; }
  // 0번 버튼: 뗄 때 출발/정지
  static bool down = false; static uint32_t since = 0; bool b = digitalRead(0) == LOW; if (b != down && millis() - since > 40) { since = millis(); down = b; if (!b) { if (vm.running) { vm.stop(); Serial.println("OK X"); } else { delay(500); go(); } } }
  static uint32_t next = 0; if ((int32_t)(millis() - next) >= 0) { next = millis() + 10; vm.tick(); }
  if (wasRunning && !vm.running) { wasRunning = false; vm.stop(); Serial.println("END"); }
  if (stream && millis() - lastS > 150) { lastS = millis(); Serial.printf("V %.0f %d %d %d\n", hDist(), hBlack(), hL(), hR()); }
  delay(1);
}
