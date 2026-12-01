# 박대기 Working Prototype

온디맨드 줄서기 대행 플랫폼 **박대기**의 클릭 가능한 프로토타입 (3단계 산출물).
기준 문서: `1_SSRD/박대기_SSRD_v0.4.docx`, `4_SSAD/박대기_SSAD_v0.2.docx`, `2_UI_UX/박대기 UI UX 디자인 (Web) v3`.

- 스택: **React 18 + Vite 5 + TypeScript** (제안 스택, SSRD PR-03)
- **Backend API + SQLite DB 포함** (`server/`): 데이터 1벌을 서버가 SQLite(`server-data/parkdaegi.db`, Node 내장 — 별도 설치 없음)에 보관, 모든 기기·사용자에게 SSE로 실시간 반영 (LR-01), 동시 수락은 서버가 1명만 허용 (LR-03) → **여러 사람이 각자 기기로 사용자 테스트 가능**
- 서버 없이 정적 호스팅에 올리면 자동으로 **localStorage 모드**(이 브라우저의 탭끼리만 동기화, v0.1 방식)로 동작
- v0.1(localStorage 전용) 스냅샷: `../_archive/3_Prototype_v0.1_localStorage/`
- 결제·위치 인증·알림·예상 대기시간은 **Mock** 처리, 화면에 `Mock` 표기 (PR-06)
- 데스크톱 웹 (기준 1440×900, 최소 폭 1280px) + **모바일 웹** (폭 900px 미만: 1단 레이아웃, 하단 탭 바). 고객·대행자 화면은 폰(390px)·태블릿(768px)에서 가로 넘침 없이 동작, 관리자 대시보드는 PC 사용 전제(폰에서는 가로 스크롤)

## 실행

> 다른 PC로 옮기거나 처음 설치할 때는 상위 폴더의 `README.md` → "다른 PC에서 실행하기"를 먼저 보세요.

```bash
cd 3_Prototype
npm run dev        # http://localhost:5173
```

Windows · macOS 명령은 같습니다. `npm run dev`/`test`/`build`/`preview` 직전에 `scripts/check-env.mjs`가 Node 버전과 `node_modules`가 이 PC(OS·CPU)용인지 검사하고, 없거나 다른 OS용이면 `npm ci`로 자동 설치합니다. 직접 확인하려면 `npm run check-env`.

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 + Backend API (http://localhost:5173, 저장 시 즉시 반영). 같은 Wi-Fi 기기에서 접속하려면 `npm run dev -- --host` |
| `npm test` | 도메인 규칙 단위 테스트 + Backend API 통합 테스트 (동시 수락·재시작 후 유지 등) |
| `npm run build` | 타입 체크 + 화면 빌드(`dist/`) + 서버 빌드(`dist-server/`) |
| `npm start` | **배포용 서버** — 화면 + API 를 한 포트로 제공 (http://localhost:8787) |
| `npm run start:sandbox` | 화면만 제공 (API·DB 없음, 접속자별 독립 실행) — 시연 링크용 |
| `npm run share` | 빌드 + 샌드박스 서버 + Cloudflare 임시 공개 주소 발급 (켤 때마다 주소 바뀜) |
| `npm run deploy` | **고정 주소 https://parkdaegi.pages.dev 에 배포** |
| `npm run preview` | 빌드 결과 로컬 확인 (API 포함) |

## 고정 시연 주소 — https://parkdaegi.pages.dev

Cloudflare Pages 에 화면(정적 파일)을 올려 두었습니다. **서버·PC를 켜 둘 필요 없이 24시간 접속**되고 주소가 바뀌지 않습니다. 접속자마다 자기 브라우저에서 따로 동작(local 모드)합니다.

- 관리자: https://parkdaegi.pages.dev/#/admin/login
- 수정 사항 반영: `npm run deploy` (빌드 → 같은 주소로 업로드, 약 30초). 처음 한 번 `npx wrangler login` 필요 (Cloudflare 계정: 프로젝트 이름 `parkdaegi`)
- 배포마다 미리보기 주소(`https://<해시>.parkdaegi.pages.dev`)도 생기지만, 공유는 항상 `parkdaegi.pages.dev` 로 하면 됩니다.

## (임시) 이 PC에서 시연 링크 열기 — `npm run share`

```bash
# 최초 1회: Cloudflare 터널 도구 설치
brew install cloudflared                      # macOS
winget install --id Cloudflare.cloudflared    # Windows (설치 후 터미널 새로 열기)

cd 3_Prototype
npm run share        # 빌드 → 샌드박스 서버 → https://xxxx.trycloudflare.com 주소 + QR 출력 (종료: Ctrl+C)
```

- **샌드박스 모드**로 실행됩니다 (`--sandbox`): API·DB 없이 화면만 제공하고, 접속자마다 자기 브라우저 안에서 따로 동작합니다.
- 주소는 실행할 때마다 바뀌고, 이 PC와 창이 켜져 있는 동안만 접속됩니다. 평소에는 위의 고정 주소를 쓰세요.
- 휴대폰은 터미널의 **QR 코드**를 찍으면 바로 접속됩니다. 폭 900px 미만에서는 모바일 화면으로 자동 전환되고, 탭을 다시 열면 최신 상태로 맞춰집니다.
- 피드백은 Google Form 으로 받습니다.

## 데이터베이스 (SQLite)

데이터는 **SQLite** 파일 `server-data/parkdaegi.db` 에 저장됩니다 (Node.js 22.13+ 내장 `node:sqlite` — 설치할 것 없음, Windows·macOS 동일). 서버를 껐다 켜도 유지됩니다.

- 테이블: `users` · `stores` · `queue_requests` · `matches` · `status_logs` · `payments` · `reviews` · `reports` · `notices` · `posts`(커뮤니티) (SSAD 3.2 ERD) + `credentials`(비밀번호 해시) · `sessions` — 정의는 `server/storage.ts`
- DB 차원 규칙: 요청당 매칭 1건(`matches.request_id UNIQUE`, LR-03), 상태값 CHECK, 외래 키. 저장은 동작 1건 = 트랜잭션 1건 (실패 시 전체 취소)
- 조회 (읽기 전용, 서버 실행 중에도 안전):

```bash
npm run db                    # 테이블별 행 수 + 보고서 목록
npm run db -- requests        # 최근 요청 (매장·고객·대행자·결제)
npm run db -- timing          # 단계별 소요 시간: 요청→수락, 도착→READY, READY→완료 (사용자 테스트 분석용)
npm run db -- users           # 가입자·역할·요청/수행 건수
npm run db -- "SELECT status, COUNT(*) FROM queue_requests GROUP BY status"   # SQL 직접
```

- GUI 로 보려면 무료 [DB Browser for SQLite](https://sqlitebrowser.org/) 로 `parkdaegi.db` 를 열면 됩니다 (서버를 끄고 여는 것을 권장).
- 처음 상태로 되돌리기: 시연 패널 → 데이터 초기화, 또는 서버를 끄고 `server-data/` 의 `parkdaegi.db*` 파일 3개 삭제.
- 백업: 서버를 끈 상태에서 `parkdaegi.db` 파일 복사 (실행 중이면 `-wal` 파일까지 함께).
- 예전 버전의 `server-data/db.json`·`auth.json` 이 있으면 처음 실행 시 자동으로 SQLite 로 가져옵니다 (원본은 그대로 둠, 데이터 형식 버전이 다르면 가져오지 않고 초기 데이터로 시작).
- 최종 prototype 에서 테이블 구조가 바뀌었습니다(스키마 v2: 매장 정책·권역, 대행자 인증, 현장 증빙, 신고 종류, `posts`). 이전 버전 DB 로 실행하면 경고 후 **초기 데이터로 다시 만듭니다** — 남길 데이터가 있으면 먼저 백업하세요.

## 서버에 올려 사용자 테스트하기

Node.js 22.13+ 가 되는 곳이면 어디든 됩니다 (Render · Railway · Fly.io · 클라우드 VM 등).

| 항목 | 값 |
|---|---|
| 빌드 명령 | `npm ci && npm run build` |
| 시작 명령 | `npm start` |
| 환경 변수 `PORT` | 호스팅이 정해주는 포트 (기본 8787) |
| 환경 변수 `DB_FILE` | SQLite 파일 경로 (기본 `server-data/parkdaegi.db`). **재배포해도 지워지지 않는 디스크(볼륨) 경로로 지정** |
| 환경 변수 `DEMO_MODE` | **`false` = 사용자 테스트 모드** (아래 표). 기본값 `true` = 시연 모드 |
| 환경 변수 `INVITE_CODE` | 참가자 가입용 초대 코드. 사용자 테스트 모드에서는 **이 값이 있어야 가입 가능** |
| 환경 변수 `ADMIN_PASSWORD` | 관리자(`admin@parkdaegi.kr`) 비밀번호. 사용자 테스트 모드에서는 **필수** |

예 (사용자 테스트용 설정):

```
DEMO_MODE=false
INVITE_CODE=PARK2026          ← 참가자에게만 알려줄 값으로 바꾸세요
ADMIN_PASSWORD=길고-추측하기-어려운-값
DB_FILE=/data/parkdaegi.db    ← 영구 디스크 경로
```

| | 시연 모드 (기본) | 사용자 테스트 모드 (`DEMO_MODE=false`) |
|---|---|---|
| 데모 계정 (`customer@…` 등) | 아무 비밀번호로 로그인 | 로그인 불가 (관리자만 `ADMIN_PASSWORD` 로) |
| 회원가입 | 누구나 (`INVITE_CODE` 설정 시 코드 필요) | 초대 코드 필수 |
| 로그인 유지 | 탭별 (한 브라우저에서 고객·대행자 탭 동시 시연) | 브라우저에 유지 (앱을 닫았다 열어도 로그인 상태) |
| 🎬 시연 패널 · 데이터 초기화 · 시간 초과 시뮬레이션 | 사용 가능 | 숨김 · 서버에서 차단 |

**참가자 안내 흐름**: 주소 + 초대 코드 공유 → 참가자가 로그인 화면에서 "회원가입"(고객) 또는 "대행자 신청"(대행자) → 이름·아이디·비밀번호·초대 코드 입력 → 바로 시작. 문제가 있는 참가자는 관리자 화면 → 사용자 관리에서 이용 정지하면 즉시 로그아웃됩니다.

- 호스팅이 HTTPS 주소를 주면 그 주소를 참가자에게 공유하면 됩니다. (HTTP 로 공개하면 비밀번호가 암호화되지 않은 채 전송되므로 **반드시 HTTPS**)
- 무료 요금제 중 디스크가 매번 초기화되는 곳은 재시작 시 데이터·계정이 사라지므로, 볼륨(영구 디스크)을 붙이세요.
- 보안 처리 내용: 비밀번호는 scrypt 해시로만 저장, 서버가 로그인 토큰으로 요청자를 확인(다른 사람 행세 불가), 로그인해야 데이터 열람, 관리자 외에는 다른 사용자의 아이디를 받지 않음, 로그인 10회 실패 시 10분 차단.
- 아직 없는 것: 비밀번호 찾기·변경 (잊으면 운영자가 새 계정 안내), 결제·위치는 계속 Mock, 실제 개인정보(실명·전화번호)는 받지 마세요.

## 데모 계정 (시연 모드에서 비밀번호는 아무 값)

| 역할 | 계정 | 비고 |
|---|---|---|
| 고객 | `customer@parkdaegi.kr` | 박대기 |
| 대행자 | `agent@parkdaegi.kr` | 이준혁 ★4.9 (127회) |
| 관리자 | `admin@parkdaegi.kr` | **별도 주소 `…/#/admin/login` 에서만 로그인** (공개 로그인 화면·시연 패널에는 없음). 비밀번호는 직접 입력 — 시연 모드는 아무 값, 서버 운영 시 `ADMIN_PASSWORD` |

로그인 화면에서 역할 탭(고객·대행자)을 고르면 데모 계정이 자동으로 채워집니다. 관리자 화면은 주소창에 `#/admin/login` 을 붙여 접속합니다 (예: `https://parkdaegi.pages.dev/#/admin/login`). 좌측 하단 **🎬 시연 패널**에서 고객·대행자 빠른 로그인, 새 탭 열기, 시간 초과(FAILED) 시뮬레이션, 데이터 초기화를 할 수 있습니다.

## 시연 시나리오 (공통 컨텍스트 9장 검증 시나리오)

탭 2개를 나란히 띄웁니다: **탭 A = 고객**, **탭 B = 대행자** (시연 패널 → "↗ 대행자 이준혁"). 서버 모드에서는 탭 대신 **서로 다른 기기**(PC·노트북 등)로 해도 같은 결과가 나옵니다.

| # | 탭 | 동작 | 확인 포인트 |
|---|---|---|---|
| 1 | A | 로그인 → 성수 베이글 하우스(대기 약 50분) → 추천 1시간 → 대행 요청하기 | UI-01→02→03, ₩11,000 계산 |
| 2 | A | 날짜·시간·인원 입력 → **현장 교대 규칙 동의** 체크 → **결제 승인하고 요청하기** | UI-04 → UI-05, `REQUESTED` · `AUTHORIZED` (미동의 시 등록 불가) |
| 3 | B | 요청 목록에서 **수락하기** | UI-08 → UI-09, A 화면이 자동으로 `MATCHED` + 대행자 프로필·신뢰 배지 |
| 4 | B | **📷 현장 사진 찍기**(Mock) → 순번 입력 → **현장 도착 인증** | `WAITING`, A가 UI-06으로 자동 전환 + '현장 도착 인증' 배지 |
| 5 | B | 순번 −, **순번 업데이트 전송** / 예상 입장 시각 **전송** | A의 순번·예상시각·진행률·StatusLog 갱신 + 알림 |
| 6 | B | **합류 준비 완료 → READY** | A에 "입장 임박" 배너 |
| 7 | B → A | B **입장 완료 처리**, A **합류·완료 확인** | 양측 확인 → `COMPLETED` · `CONFIRMED`, A가 UI-07로 |
| 8 | A | 별점·태그 → **후기 등록** | B 정산(UI-10)에 건 추가, 후기 반영 |
| 9 | 관리자 | 새 탭에서 `#/admin/login` 접속 → 비밀번호 입력 후 로그인 → 거래 클릭 | UI-11 상태 분포·StatusLog·결제 이력 |
| 10 | A → 관리자 | A **신고하기** → 관리자 **분쟁 관리**에서 확정/환불 | `DISPUTED` · `ON_HOLD` → `CONFIRMED`/`REFUNDED` |
| 11 | B → 관리자 | 대기 중 B **⚠ 현장 분쟁 신고** → 관리자 **분쟁 관리 › 현장 분쟁 신고**에서 확인 처리 | 요청 상태·결제는 그대로, A·관리자에게 알림 |
| 12 | A | 완료 화면 **🔁 ○○ 대행자에게 다시 요청** / **💬 커뮤니티에 방문 인증·후기 남기기** | 지정 요청(해당 대행자만 수락 가능) · 커뮤니티(UI-13) 글 작성·좋아요 |

예외 흐름: 매칭 전 취소(→ `CANCELLED`·`REFUNDED`), 시연 패널의 시간 초과(→ `FAILED`·`REFUNDED`), 대행 불가 매장(성수 명품 브랜드 팝업, PR-07), 정책 미확인 매장(망원 등 — 요청 불가, 정책 제보), 오픈 예정 지역(대전 성심당·잠실 등 — 오픈 알림 신청), 관리자 이용정지(로그인·수락 차단).

피드백 대응 기능 (SSRD v0.5, FEEDBACK F-21~F-25): 서비스 권역(성수·홍대·강남) · 매장 대행 허용 정책 4단계·출처·제휴 매장 · 대행자 신뢰 단계(신규/인증/우수, 본인인증 전 수락 불가 — 시드의 정유진 대행자) · 현장 교대 규칙 · 현장 분쟁 신고 · 커뮤니티·이벤트·친구 초대.

## 구조

```
server/            Backend API (Node 내장 http, 추가 패키지 없음)
├── app.ts               /api/auth/* · /api/db · /api/events(SSE) · /api/actions/:name · /api/reset
├── storage.ts           SQLite 저장소 — 테이블 정의, 변경분만 트랜잭션 저장, 예전 JSON 가져오기
├── auth.ts              비밀번호 해시(scrypt)·세션 토큰·로그인 실패 제한 (credentials·sessions 테이블)
├── permissions.ts       동작별 권한 — 역할 확인 + '본인' 확인 (다른 사람 행세 차단)
├── index.ts             배포용 서버 (dist/ 정적 파일 + API, npm start)
├── server.test.ts       API·인증 통합 테스트
└── storage.test.ts      SQLite 왕복·제약·가져오기 테스트
scripts/db.mjs          DB 조회 도구 (npm run db)
src/
├── domain/        비즈니스 규칙 (프레임워크 무관, 클라이언트·서버 공용, 테스트 대상)
│   ├── types.ts         엔터티·상태 타입 (User, Store, QueueRequest, Match, StatusLog, Payment, Review, Report)
│   ├── stateMachine.ts  요청·결제 상태 전이 규칙, 라벨
│   ├── pricing.ts       고정가 계산 (₩10,000 × 시간 + 수수료 10%), 예상 대기 기준 추천 시간
│   ├── actions.ts       유스케이스 (요청 생성, 수락, 도착, 갱신, 합류, 완료, 취소, 신고, 분쟁 처리 …)
│   ├── registry.ts      유스케이스 목록 (= API 오퍼레이션 이름) — 화면은 commit('acceptRequest', …) 로 호출
│   └── domain.test.ts
├── data/          데이터 계층
│   ├── store.ts         server 모드(API + SSE) / local 모드(localStorage) 자동 선택, useDB · commit
│   ├── session.ts       탭별 로그인 세션 (sessionStorage)
│   ├── selectors.ts     조회·통계 (UI-08/10 통계가 같은 함수 사용)
│   └── seed.ts          초기 Mock 데이터
├── components/    공통 UI (상태/결제 배지, 스텝퍼, 타임라인, 시연 패널, 토스트 알림)
├── screens/       화면 (customer / agent / admin / common)
└── styles/global.css   디자인 토큰 (시안 v3 색상·폰트) + 모바일 레이아웃 (@media max-width 899px, m-* 유틸리티)
scripts/check-env.mjs   실행 전 환경 검사 (Node 버전, OS별 node_modules 자동 재설치)
```

`domain/actions.ts`가 SSAD의 Backend API(요청·매칭, 대기 상태, 결제·정산, 알림, 관리자) 역할을 하며, 서버(`server/app.ts`)와 화면이 **같은 함수**를 실행합니다. 화면은 먼저 자기 쪽에서 실행해 즉시 반응하고(규칙 위반은 바로 오류 표시), 서버가 같은 동작을 다시 실행해 확정합니다. 서버가 거부하면(예: 다른 대행자가 먼저 수락) 화면을 서버 상태로 되돌리고 사유를 알려줍니다.

## 추적성 (SSRD FR → 화면 → 코드)

| FR | 기능 | 화면 | 구현 |
|---|---|---|---|
| FR-01 | 로그인·회원가입·역할 구분 | UI-01 | `screens/common/Login.tsx`, `data/session.ts`, `App.tsx` `RequireRole`, `server/auth.ts`, `server/permissions.ts` |
| FR-02 | 매장 검색·선택 (서비스 권역·대행 허용 정책) | UI-02, UI-03 | `CustomerHome.tsx`, `StoreDetail.tsx`, `domain/policy.ts` `requestability`, `components/trust.tsx` |
| FR-03 | 대행 요청 작성 (고정가·결제 승인·규칙 동의·지정 대행자) | UI-04 | `RequestForm.tsx`, `actions.createRequest`, `pricing.ts` |
| FR-04 | 요청 목록·필터·수락 (본인인증·신뢰 단계) | UI-08 | `AgentHome.tsx`, `actions.acceptRequest / verifyAgent`, `policy.agentTier` |
| FR-05 | 매칭·상태 관리 | UI-05, UI-08 | `MatchingStatus.tsx`, `stateMachine.ts` |
| FR-06 | 대기 현황·예상 입장시각 | UI-06, UI-09 | `LiveQueue.tsx`, `AgentTask.tsx`, `actions.updateQueue` |
| FR-07 | 도착·대기·합류·완료 인증 | UI-06, UI-07, UI-09 | `actions.arrive / attachArrivalProof / markReady / confirmComplete` |
| FR-08 | 결제·정산 상태 | UI-07, UI-10 | `Completion.tsx`, `Settlement.tsx`, `paymentEffect`, `runSettlement` |
| FR-09 | 알림·취소·리뷰·신고·현장 분쟁 신고 | UI-05~07, UI-09 | `Toaster.tsx`, `actions.cancelRequest / submitReview / reportRequest / reportSiteIssue` |
| FR-10 | 공동 대리구매 (확장) | UI-12 | `GroupBuy.tsx` (정적 콘셉트) |
| FR-11 | AI 대기 예측 (확장) | — | 미구현 · 대행자 수동 입력으로 대체 (Mock 예상값만 표시) |
| FR-12 | 관리자 대시보드 | UI-11 | `AdminDashboard.tsx`, `actions.resolveDispute / resolveSiteIssue / setUserStatus` |
| FR-13 | 커뮤니티·이벤트·친구 초대 | UI-13 | `screens/common/Community.tsx`, `actions.createPost / toggleLike` |

| LR | 검증 방법 |
|---|---|
| LR-01 상태 일관성 | 고객·대행자 기기(또는 탭) 동시 시연 — 서버 SSE / storage 이벤트 동기화 |
| LR-03 무결성 | `stateMachine.ts` 전이 규칙 + 서버 순차 처리로 동시 수락 1명만 허용 — `npm test` |

## Mock 범위

| 항목 | Prototype 처리 |
|---|---|
| 인증 | 서버 모드: 아이디·비밀번호 로그인 + 초대 코드 회원가입 (실제 동작, 시연 모드의 데모 계정만 아무 비밀번호). 서버 없음: 이메일 + 아무 비밀번호. 카카오 로그인은 안내 토스트 |
| 결제 (PG) | 요청 시 `AUTHORIZED`, 완료 시 `CONFIRMED` — 상태만 관리 |
| 위치 인증 | 도착 인증 버튼 (GPS 미사용) · 현장 사진·위치 증빙은 버튼으로 '첨부됨'만 기록 |
| 본인인증·교육 | 대행자 홈의 '진행' 버튼으로 완료 처리 (실제 인증 없음) |
| 이벤트·쿠폰·오픈 알림·정책 제보·사진 첨부 | 안내 토스트 |
| 알림 | 우측 상단 토스트 (푸시 대체) |
| 예상 대기시간 | 매장별 고정 Mock 값 / 대행자 수동 입력 |
| 지도·채팅·전화·QR | 자리표시 UI |
