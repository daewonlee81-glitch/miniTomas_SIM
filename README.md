# 미니토마스 시뮬레이터 (miniTomas Simulator) — 시험판

RoboTomas miniTomas 키트를 기초부터 배우는 독립 시뮬레이터입니다. 전원 켜기 → 모터 → 센서 → 판단 → 로보레이브 도전, 5단원 22수업.
설치 없이 `index.html` 한 파일로 실행됩니다 (인터넷 없이 더블클릭 가능).

## 웹에 올리기 (GitHub Pages)
새 저장소에 이 폴더를 올리고 Settings → Pages → `main` / `(root)` → Save.
바로 가기: `?lang=ko|en|zh` (언어), `?lesson=r2` (수업)

## 구성
| 파일 | 내용 |
|---|---|
| `src/engine.js` | 로봇 움직임·센서·충돌·블록 실행기. **로봇 사양은 맨 위 `ROBOT`** |
| `src/lessons.js` | 수업별 경기장 · 통과 조건 · 쓰는 블록 · 예시 답안 |
| `src/i18n.js` | 한국어 · English · 繁體中文 글 |
| `src/blocks.js` `src/view.js` `src/ui.js` | 블록 모양 · 3D · 화면 |
| `tests/` | `engine.mjs`(답안이 모두 통과하는지) · `ui.py`(실제 화면) |

고친 뒤: `npm i` → `npm run build` → `npm test`

## 임시값 (실제 로봇으로 재서 고칠 것)
속도 100 · 1초 = 직진 20cm / 회전 90°, 최고 약 51cm/s, 몸 18 × 16cm, 바퀴 지름 8cm, 공 배달 문 = M3 모터.
로보레이브 경기장 배치와 배점은 연습용이며 대회 공식 도면이 아닙니다.

제작 RoboMakers · robot-league@naver.com
