// vm.h — 블록 프로그램 실행기. 시뮬레이터(src/engine.js Program)와 같은 순서로 실행 (되풀이마다 한 번 쉼)
// 보드 없이 PC 에서도 시험할 수 있게 하드웨어는 HAL 함수로만 부름
#pragma once
#include <stdint.h>
#include <string.h>
#include <math.h>
struct Hal { uint32_t (*ms)(); void (*motor)(int n, float speed); float (*distance)(); bool (*black)(); bool (*bumpL)(); bool (*bumpR)(); void (*say)(float v, int kind); float (*rnd)(); };
enum Op : uint8_t { END_, PUSH, LOAD, STORE, ADDV, ARG, STARG, ADDARG, ADD, SUB, MUL, DIV, LT, EQ, GT, AND, OR, NOT, RND, DIST, BLACK, BL, BR, BE, BB, TIMER, TRESET, MOTOR, DRIVE, STOP, WAIT, YIELD, JMP, JZ, REP, CALL, RET, HALT, SAY, SAYB, ROUND, DUP, NEG };
class VM {
 public:
  static const int MAXT = 6, STK = 64, FRM = 24, MAXV = 48, MAXC = 8192;
  bool running = false;
  // 형식: 'MT' 1, 시작점 수, 시작점 u16 ×n, 변수 수, 코드 길이 u16, 코드
  bool load(const uint8_t* p, size_t n) {
    stop(); ok = false; if (n < 7 || p[0] != 'M' || p[1] != 'T' || p[2] != 1) return false;
    size_t i = 3; nt = p[i++]; if (nt > MAXT || i + nt * 2 + 3 > n) return false;
    for (int t = 0; t < nt; t++, i += 2) entry[t] = p[i] | p[i + 1] << 8;
    nv = p[i++]; len = p[i] | p[i + 1] << 8; i += 2; if (nv > MAXV || len > MAXC || i + len != n) return false;
    for (int t = 0; t < nt; t++) if (entry[t] >= len) return false;
    memcpy(code, p + i, len); return ok = true;
  }
  void start() { if (!ok) return; for (int v = 0; v < MAXV; v++) var[v] = 0; for (int t = 0; t < nt; t++) { T& q = th[t]; q.pc = entry[t]; q.sp = q.fp = q.base = 0; q.end = false; q.waiting = false; } t0 = hal.ms(); running = nt > 0; }
  void stop() { running = false; if (hal.motor) for (int n = 1; n <= 4; n++) hal.motor(n, 0); }
  void tick() {
    if (!running) return;
    bool any = false;
    for (int t = 0; t < nt && running; t++) { if (!th[t].end) step(th[t]); any |= !th[t].end; }
    if (running && !any) { running = false; } // 끝나도 모터는 시뮬레이터처럼 마지막 상태 → 보드에서는 아래 finished() 가 멈춤
  }
  Hal hal{};
 private:
  struct T { uint16_t pc; int sp, fp, base; float st[STK]; uint16_t ret[FRM]; int bs[FRM]; uint8_t na[FRM]; bool end, waiting; uint32_t until; } th[MAXT];
  uint8_t code[MAXC]; int len = 0, nt = 0, nv = 0; uint16_t entry[MAXT]; float var[MAXV]; uint32_t t0 = 0; bool ok = false;
  void step(T& q) {
    if (q.waiting) { if ((int32_t)(hal.ms() - q.until) < 0) return; q.waiting = false; }
    #define POP (q.sp > 0 ? q.st[--q.sp] : 0.0f)
    #define PUT(x) do { float r_ = (x); if (q.sp >= STK) { fail(); return; } q.st[q.sp++] = isfinite(r_) ? r_ : 0; } while (0)
    for (int n = 0; n < 5000; n++) {
      if (q.pc >= len) { q.end = true; return; }
      uint8_t o = code[q.pc++]; float a, b;
      switch (o) {
        case END_: q.end = true; return;
        case PUSH: { float f = 0; if (q.pc + 4 <= len) memcpy(&f, code + q.pc, 4); q.pc += 4; PUT(f); break; }
        case LOAD: PUT(var[u8(q) % MAXV]); break; case STORE: var[u8(q) % MAXV] = POP; break; case ADDV: { int i = u8(q) % MAXV; var[i] += POP; break; }
        case ARG: { int i = q.base + u8(q); PUT(i < q.sp ? q.st[i] : 0); break; } case STARG: { int i = q.base + u8(q); a = POP; if (i < q.sp) q.st[i] = a; break; } case ADDARG: { int i = q.base + u8(q); a = POP; if (i < q.sp) q.st[i] += a; break; }
        case ADD: b = POP; a = POP; PUT(a + b); break; case SUB: b = POP; a = POP; PUT(a - b); break; case MUL: b = POP; a = POP; PUT(a * b); break; case DIV: b = POP; a = POP; PUT(b == 0 ? 0 : a / b); break;
        case LT: b = POP; a = POP; PUT(a < b); break; case GT: b = POP; a = POP; PUT(a > b); break; case EQ: b = POP; a = POP; PUT(fabsf(a - b) < 1e-4f); break;
        case AND: b = POP; a = POP; PUT(a != 0 && b != 0); break; case OR: b = POP; a = POP; PUT(a != 0 || b != 0); break; case NOT: a = POP; PUT(a == 0); break;
        case RND: { b = POP; a = POP; if (a > b) { float t = a; a = b; b = t; } float r = hal.rnd(); PUT(a == floorf(a) && b == floorf(b) ? a + floorf(r * (b - a + 1)) : a + r * (b - a)); break; }
        case DIST: PUT(hal.distance()); break; case BLACK: PUT(hal.black()); break; case BL: PUT(hal.bumpL()); break; case BR: PUT(hal.bumpR()); break; case BE: PUT(hal.bumpL() || hal.bumpR()); break; case BB: PUT(hal.bumpL() && hal.bumpR()); break;
        case TIMER: PUT((hal.ms() - t0) / 1000.0f); break; case TRESET: t0 = hal.ms(); break; case ROUND: a = POP; PUT(floorf(a + 0.5f)); break;
        case MOTOR: a = POP; hal.motor(u8(q), a); break; case DRIVE: b = POP; a = POP; hal.motor(1, a); hal.motor(2, b); break; case STOP: for (int i = 1; i <= 4; i++) hal.motor(i, 0); break;
        case WAIT: a = POP; if (a < 0) a = 0; if (a > 86400) a = 86400; q.until = hal.ms() + (uint32_t)lroundf(a * 1000); q.waiting = true; return;
        case YIELD: return;
        case JMP: q.pc = u16(q); break; case JZ: { uint16_t d = u16(q); if (POP == 0) q.pc = d; break; }
        case REP: { uint16_t d = u16(q); if (q.sp < 1) { fail(); return; } if (q.st[q.sp - 1] <= 0) { q.sp--; q.pc = d; } else q.st[q.sp - 1] -= 1; break; }
        case CALL: { uint16_t d = u16(q); uint8_t k = u8(q); if (q.fp >= FRM || q.sp < k) { fail(); return; } q.ret[q.fp] = q.pc; q.bs[q.fp] = q.base; q.na[q.fp++] = k; q.base = q.sp - k; q.pc = d; break; }
        case RET: if (!q.fp) { q.end = true; return; } q.fp--; q.sp = q.base; q.base = q.bs[q.fp]; q.pc = q.ret[q.fp]; break;
        case DUP: a = POP; PUT(a); PUT(a); break; case NEG: a = POP; PUT(-a); break;
        case HALT: stop(); return;
        case SAY: hal.say(POP, 0); break; case SAYB: hal.say(POP, 1); break;
        default: fail(); return;
      }
    }
  }
  void fail() { stop(); }
  uint8_t u8(T& q) { return q.pc < len ? code[q.pc++] : 0; }
  uint16_t u16(T& q) { uint16_t l = u8(q); return l | u8(q) << 8; }
};
