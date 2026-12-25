#!/bin/bash
# 변환된 C++ 코드를 PC 에서 돌려 시뮬레이터의 마지막 위치와 비교
cd "$(dirname "$0")/.."; D=$(mktemp -d); node tests/arduino.mjs $D >/dev/null; bad=0
for l in l3 m1 m2 m3 m4 m5 t4 r1 r2; do
  (echo '#include "Arduino.h"'; cat $D/$l/$l.ino; echo 'int main(){ setup(); loop(); delay(300); double d=h_*180/M_PI; printf("%.1f %.1f %.1f",x_,y_,d); }') > $D/$l.cpp; g++ -std=c++17 -Wall -Itests/stub $D/$l.cpp -o $D/$l.out || { bad=1; continue; }
  A=$($D/$l.out); B=$(node -e "import('./src/lessons.js').then(async m=>{const {Sim,Program,rng}=await import('./src/engine.js');const l=m.LESSONS.find(q=>q.id==='$l'),w=l.world(rng(1));delete w.track;const s=new Sim(w),p=new Program(l.answer,s);while(!s.done||s.stillT<.3){if(!s.done)p.tick();s.step();if(s.t>99)break}console.log((s.x-w.start.x).toFixed(1),(s.y-w.start.y).toFixed(1),(s.h*180/Math.PI).toFixed(1))})")
  python3 -c "
a=list(map(float,'$A'.split()));b=list(map(float,'$B'.split()));ok=all(abs(p-q)<1.5 for p,q in zip(a,b));print('OK  ' if ok else 'BAD ','$l','코드',a,'시뮬레이터',b);raise SystemExit(not ok)" || bad=1
done; exit $bad
