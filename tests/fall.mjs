// 떨어지는 장면: 무작위로 120번 벗어나게 해 순간 이동 · 파고듦 · 튐이 없는지 확인
import { Fall, solids, robotShape } from '../src/fall.js'; import { LESSONS } from '../src/lessons.js'; import { Sim, Program, build, rng } from '../src/engine.js'; import * as T from 'three';
let R={fell:0,hang:0,bad:0},n=0,mt=0,deep=0; const rnd=rng(4);
for (const id of ['r1','r2']) for(let k=0;k<60;k++){ const s=new Sim(LESSONS.find(l=>l.id===id).world(),{seed:3}); s.drive((rnd()*2-.6)*180,(rnd()*2-.6)*180); let d=0; while(!s.fail&&d++<4000){ if(d%150===0) s.drive((rnd()*2-.6)*180,(rnd()*2-.6)*180); s.step(); } if(s.fail!=='fall')continue; n++;
 const S=solids(s.w,-12), f=new Fall(robotShape(),S,{x:s.x,z:s.y,h:s.h,v:(s.gs[0]+s.gs[1])/2,om:s.spinNow,drive:[...s.gs]}); let last=f.q.clone(),jump=0; while(!f.done){f.step(); jump=Math.max(jump,f.q.angleTo(last)); last.copy(f.q);} mt=Math.max(mt,f.t);
 // 마지막에 판·바닥 속으로 들어간 깊이
 for(const [l] of f.pts){const p=l.clone().applyQuaternion(f.q).add(f.p); deep=Math.max(deep,-12-p.y);} const ok=isFinite(f.p.x)&&Math.hypot(f.p.x-s.x,f.p.z-s.y)<70&&f.p.y>-13&&jump<.12; if(!ok){R.bad++;console.log('이상',id,k,f.p.toArray().map(v=>v.toFixed(1)),jump.toFixed(2))} else R[f.p.y<0?'fell':'hang']++; }
console.log(n,R,'가장 긴 시간',mt.toFixed(1),'바닥 파고듦',deep.toFixed(2)); process.exit(R.bad||deep>.3?1:0);
