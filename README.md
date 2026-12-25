# 미니토마스 시뮬레이터 (miniTomas Simulator) — 시험판

처음 시작하는 학생이 시뮬레이터 속 미니토마스로 배우고, 같은 프로그램으로 **실제 로봇**까지 움직이는 교육용 프로젝트입니다.
전원 켜기 → 모터 → 센서 → 판단 → 로보레이브 도전, 5단원 25수업 (실제 로봇 수업 3개 포함).

**시험판:** https://daewonlee81-glitch.github.io/miniTomas_SIM/

## 실제 로봇으로
모든 수업의 「실제 로봇」 버튼이 블록을 ESP32(Arduino) 코드로 바꿉니다. Arduino IDE에서 보드 `ESP32 Dev Module`로 올리고, 보드의 0번 버튼을 누르면 출발합니다.
「실제 로봇 맞추기」 수업에서 잰 거리와 각도가 모든 코드에 자동으로 들어갑니다.
설치 없이 `index.html` 한 파일로 실행됩니다 (인터넷 없이 더블클릭 가능).

바로 가기: `?lang=ko|en|zh` (언어), `?lesson=r2` (수업)

## 구성
| 파일 | 내용 |
|---|---|
| `src/engine.js` | 로봇 움직임·센서·충돌·블록 실행기. **로봇 사양은 맨 위 `ROBOT`** |
| `src/lessons.js` | 수업별 경기장 · 통과 조건 · 쓰는 블록 · 예시 답안 |
| `src/i18n.js` | 한국어 · English · 繁體中文 글 |
| `src/blocks.js` `src/view.js` `src/ui.js` | 블록 모양 · 3D · 화면 |
| `src/robot.js` `src/robot-mesh.js` | 로봇 3D 모형: 보드·센서·배터리·배선 / 레고 규격 차체(자동 생성) |
| `src/arduino.js` | 블록 → ESP32 코드 |
| `robot/` | 차체 조립 도면 `miniTomas_Robot.mpd`(LDraw) · 만드는 도구와 연결 검사 `build_robot.py` |
| `tests/` | `engine.mjs`(답안 통과) · `ui.py`(실제 화면) · `parity.sh`(변환 코드와 시뮬레이터 비교) |

고친 뒤: `npm i` → `npm run build` → `npm test`

## 임시값 (실제 로봇으로 재서 고칠 것)
속도 100 · 1초 = 직진 20cm / 회전 90°, 최고 약 51cm/s, 공 배달 문 = M3 모터.
차체는 레고 규격 부품(바퀴 지름 56mm)으로 조립한 제안 모델이며 폭 18cm · 길이 13.9cm. 배터리·보드 크기는 사진을 보고 정한 값입니다.
센서 핀(초음파 26·25, 라인 33, 충돌 32·27)은 제안값이며 화면에서 바꿀 수 있습니다.
로보레이브 경기장 배치와 배점은 연습용이며 대회 공식 도면이 아닙니다.

제작 RoboMakers · robot-league@naver.com
