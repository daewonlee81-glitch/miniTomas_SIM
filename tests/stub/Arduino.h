// 코드가 시뮬레이터와 같은 길로 가는지 PC 에서 비교하기 위한 가짜 보드 (센서 없음)
#pragma once
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <algorithm>
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT 0
#define INPUT_PULLUP 2
#define constrain(x,a,b) ((x)<(a)?(a):((x)>(b)?(b):(x)))
static int pwm_[40]; static double T_=0,x_=0,y_=0,h_=0,sl_=0,sr_=0;
inline void delay(unsigned long ms){ if(ms>60000) return; for(unsigned long i=0;i<ms*1;i++){ double l=(pwm_[12]-pwm_[13])/255.0*51,r=(pwm_[14]-pwm_[15])/255.0*51,dt=.001; sl_+=(l-sl_)*dt/.06; sr_+=(r-sr_)*dt/.06; double v=(sl_+sr_)/2,o=(sl_-sr_)/(80/M_PI); h_+=o*dt/2; x_+=sin(h_)*v*dt; y_-=cos(h_)*v*dt; h_+=o*dt/2; T_+=dt; } if(T_>300){ exit(3);} }
inline void delayMicroseconds(unsigned){} inline unsigned long millis(){ return (unsigned long)(T_*1000);} inline void analogWrite(int p,int v){ pwm_[p]=v; } inline void digitalWrite(int,int){} inline void pinMode(int,int){}
inline int digitalRead(int p){ if(p==0){ static int n=0; return n++==0?LOW:HIGH; } return HIGH; } inline unsigned long pulseIn(int,int,unsigned long){ return 0; }
inline long random(long a,long b){ return a+rand()%std::max(1L,b-a);} inline void randomSeed(unsigned long){} inline unsigned long esp_random(){ return 1; }
struct S_{ void begin(int){} template<class A> void print(A){} void print(float,int){} template<class A> void println(A){} }; static S_ Serial;
