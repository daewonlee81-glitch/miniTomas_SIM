// PC 에서 보드 실행기를 돌려 모터 명령 기록을 출력. 센서는 시간에 따라 정해진 값 (tests/vm.mjs 와 같은 식)
#include <cstdio>
#include <vector>
#include "../firmware/miniTomasRunner/vm.h"
static uint32_t T; static float M[5]; static int rn;
int main(int c, char** v) { std::vector<uint8_t> b; int x; while ((x = getchar()) != EOF) b.push_back(x); static VM vm; Hal h;
  h.ms = [] { return T; }; h.motor = [](int n, float s) { if (M[n] != s) { M[n] = s; printf("%u m%d %.2f\n", T, n, s); } }; h.distance = [] { return (float)(150 - (T / 10) % 1500 / 10); }; h.black = [] { return T / 10 % 170 < 9; }; h.bumpL = [] { return T / 10 % 430 > 400; }; h.bumpR = [] { return T / 10 % 590 > 560; }; h.say = [](float a, int) { printf("%u say %.2f\n", T, a); }; h.rnd = [] { rn = (rn * 73 + 41) % 1009; return rn / 1009.0f; };
  vm.hal = h; if (!vm.load(b.data(), b.size())) { puts("LOAD FAIL"); return 1; } vm.start(); while (vm.running && T < 60000) { vm.tick(); T += 10; } printf("end %d\n", vm.running); }
