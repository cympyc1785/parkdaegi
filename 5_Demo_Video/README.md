# 5_Demo_Video — 안내용 시연 영상

| 파일 | 내용 |
|---|---|
| `narration.json` · `narration_v2.json` | **문구 원본** (v1 · v2) — 장면별 자막(= 내레이션 문장)·타이틀·엔딩·엔딩 QR 주소 (여기만 고치면 됨) |
| `record.mjs` | 자동 녹화 — 실제 프로토타입(기본 https://parkdaegi.pages.dev)을 Chrome 으로 조작하며 녹화, 누르는 위치 표시 |
| `tts.mjs` | 자막 1줄당 내레이션 음성 생성 (macOS `say`, 기본 유나 · 속도 160) |
| `units.mjs` | 자막 → 음성 문장 목록 (tts·record 공용) |
| `qr.mjs` | QR 이미지 생성 (`node qr.mjs <주소> <파일이름> "<제목>"`) |
| `대본.md` | 문장별 시작·끝 시각이 들어간 대본 (녹화 시 자동 생성) |
| `out/` | 결과물 (git 제외) — `박대기_시연영상.mp4`(무음) · `박대기_시연영상_TTS.mp4`(내레이션) · `qr/` · `tts/` |

## 다시 만들기

필요한 것: Google Chrome, Node.js 22.13+, ffmpeg (`brew install ffmpeg` / Windows `winget install Gyan.FFmpeg`)

```bash
cd 5_Demo_Video
npm install            # 최초 1회 (playwright-core — 설치된 Chrome 사용, 브라우저 추가 다운로드 없음)
node tts.mjs           # 내레이션 음성 (macOS 전용, 선택) — 음성 바꾸기: node tts.mjs "Yuna (Premium)" 160
npm run record         # → out/ 에 무음·TTS 영상 + 대본.md  (로컬 서버로 녹화: APP_URL=http://127.0.0.1:8787 npm run record)

node qr.mjs https://parkdaegi.pages.dev 시연링크 "박대기 시연 체험하기"
node qr.mjs "<구글폼 주소>" 피드백_설문 "박대기 시연 의견 설문"
```

### v2 — 최종 prototype 기능 포함 (별도 영상)

```bash
VERSION=v2 node tts.mjs      # narration_v2.json → out/tts_v2/
VERSION=v2 npm run record    # → out/박대기_시연영상_v2.mp4 · out/박대기_시연영상_v2_TTS.mp4 · 대본_v2.md
```

- 장면: 시범 권역·정책 배지 → 조건부 허용·오픈 예정 매장 → 현장 교대 규칙 동의·안심 보상 → 대행자 신뢰 단계·수락 → 현장 사진·도착 인증 → 현장 분쟁 신고 → 완료 → 같은 대행자 재요청·커뮤니티 → 관리자 현장 분쟁 확인 처리 → QR 엔딩 (약 2분 11초)
- `VERSION` 을 빼면 기존 v1 영상(`narration.json`, `out/tts/`, `박대기_시연영상.mp4`)이 그대로 만들어집니다.

- 자막 1줄 = 음성 1문장이며, 다음 자막은 앞 문장이 끝난 뒤(+0.7초)에 나옵니다 → 음성·자막 싱크가 항상 맞습니다.
- 속도 조절: `PACE=2 npm run record` (장면 안 멈춤 배율, 기본 1.5), `GAP=1 npm run record` (문장 사이 쉬는 시간, 기본 0.7초).
- 더 자연스러운 음성: 시스템 설정 → 손쉬운 사용 → 음성 콘텐츠 → 시스템 음성 → 음성 관리에서 한국어 **유나(프리미엄)** 다운로드.
- 녹화는 창 없이(headless) 약 1분 30초 걸리며, 매번 깨끗한 브라우저에서 시작하므로 결과가 같습니다 (요청 #4821, 성수 베이글 하우스 1시간 ₩11,000).

## IR 발표 영상 (슬라이드 + 압축 시연, 4분 이내)

| 파일 | 내용 |
|---|---|
| `ir_slides.json` | **슬라이드 문구·수치·내레이션 원본** — `[가정]`은 예시 수치(주황 배지로 표시), `say` 1문장 = 자막 1줄 = TTS 1개 |
| `narration_v3.json` | IR에 들어가는 압축 시연(약 56초, 타이틀·엔딩 없음) 자막 |
| `ir_build.mjs` | 슬라이드 렌더링 → 문장별 TTS → 시연 영상과 이어 붙이기 |
| `IR_대본.md` | 전체 대본과 시각 (자동 생성) |

```bash
VERSION=v3 node tts.mjs && VERSION=v3 npm run record   # 압축 시연 (시연 부분을 바꿨을 때만)
node ir_build.mjs                                      # → out/박대기_IR_발표영상.mp4 · out/ir/박대기_IR_슬라이드.pdf · out/ir/slides/*.png
```

- 슬라이드 순서: 표지 → 문제 → 시장 → 해결 → 피드백 반영 → 시연 → 경쟁 → 수익 모델 → 로드맵 → 팀·마무리(QR). 순서·내용은 `ir_slides.json` 의 `slides` 배열에서 바꿉니다 (`type: video` 항목 위치가 시연이 들어가는 자리).
- 4분을 넘으면 빌드 끝에 경고가 나옵니다.

## TIPS 과제 제안서 발표 영상 (시연 포함, 4분 이내)

목차는 `Reference/(필수) 팁스(TIPS) 기술창업기업 연구개발계획서 (샘플).pdf` 를 따릅니다: 수정 사항 요약 → Ⅰ 시장현황 및 문제점 → Ⅱ-1 기술개발 요약 → Ⅱ-2 세부과제·성능지표 → Ⅱ-3 기술개발 현황 → **시연** → Ⅱ-5 추진일정 → Ⅲ-1 목표시장·경쟁사 → Ⅲ-2 사업화 계획 → Ⅲ-6 매출 산정 근거 → Ⅲ-5 고용창출·기대효과 → Ⅴ 안전·보안 → Ⅳ 창업기업 소개.

```bash
node ir_build.mjs tips_slides.json   # → out/박대기_TIPS_발표영상.mp4 · out/tips/박대기_TIPS_발표슬라이드.pdf · TIPS_대본.md
```

문구·수치는 `tips_slides.json` 에서 고칩니다 (`[가정]` = 예시 수치). 인자 없이 `node ir_build.mjs` 는 IR 버전(`ir_slides.json`)을 만듭니다.

## IR 발표 자료 PDF (영상 없음)

`Reference/꼬북_Cycle2.pdf` 구성에 중간 발표 피드백 반영 장과 **투자요청액·사용처** 장을 더한 16장짜리 PDF입니다. 결과는 `6_IR/박대기_IR_발표자료.pdf` 로 복사됩니다.

```bash
node ir_shots.mjs            # 프로토타입 실제 화면 캡처 → out/ir_shots/ (화면이 바뀌었을 때만)
node ir_build.mjs ir_deck.json
```

문구·수치는 `ir_deck.json` 에서 고칩니다 (`meta.video: false` 이면 TTS·영상 없이 PDF만 생성).
