# 박대기 Working Prototype

온디맨드 줄서기 대행 플랫폼 **박대기**의 클릭 가능한 프로토타입 (3단계 산출물).
기준 문서: `1_SSRD/박대기_SSRD_v0.3.docx`, `4_SSAD/박대기_SSAD_v0.1.docx`, `2_UI_UX/박대기 UI UX 디자인 (Web) v3`.

- 스택: **React 18 + Vite 5 + TypeScript** (제안 스택, SSRD PR-03)
- 백엔드 없음: **localStorage = Mock 백엔드**, 같은 브라우저의 다른 탭과 실시간 동기화 (LR-01)
- 결제·위치 인증·알림·예상 대기시간은 **Mock** 처리, 화면에 `Mock` 표기 (PR-06)
- 데스크톱 웹 (기준 1440×900, 최소 폭 1280px)

## 실행

> 다른 PC로 옮기거나 처음 설치할 때는 상위 폴더의 `README.md` → "다른 PC에서 실행하기"를 먼저 보세요.

```bash
cd 3_Prototype
npm run dev        # http://localhost:5173
```

Windows · macOS 명령은 같습니다. `npm run dev`/`test`/`build`/`preview` 직전에 `scripts/check-env.mjs`가 Node 버전과 `node_modules`가 이 PC(OS·CPU)용인지 검사하고, 없거나 다른 OS용이면 `npm ci`로 자동 설치합니다. 직접 확인하려면 `npm run check-env`.

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 (저장 시 즉시 반영) |
| `npm test` | 도메인 규칙 단위 테스트 (상태 전이·가격·검증 시나리오) |
| `npm run build` | 타입 체크 + 정적 빌드 → `dist/` (GitHub Pages 등에 그대로 업로드 가능) |
| `npm run preview` | 빌드 결과 로컬 확인 |

## 데모 계정 (비밀번호는 아무 값)

| 역할 | 계정 | 비고 |
|---|---|---|
| 고객 | `customer@parkdaegi.kr` | 박대기 |
| 대행자 | `agent@parkdaegi.kr` | 이준혁 ★4.9 (127회) |
| 관리자 | `admin@parkdaegi.kr` | |

로그인 화면에서 역할 탭을 고르면 데모 계정이 자동으로 채워집니다. 좌측 하단 **🎬 시연 패널**에서 빠른 로그인, 다른 역할 새 탭 열기, 시간 초과(FAILED) 시뮬레이션, 데이터 초기화를 할 수 있습니다.

## 시연 시나리오 (공통 컨텍스트 9장 검증 시나리오)

탭 2개를 나란히 띄웁니다: **탭 A = 고객**, **탭 B = 대행자** (시연 패널 → "↗ 대행자 이준혁").

| # | 탭 | 동작 | 확인 포인트 |
|---|---|---|---|
| 1 | A | 로그인 → 스타벅스 강남점 → 최대 1시간 → 대행 요청하기 | UI-01→02→03, ₩16,500 계산 |
| 2 | A | 날짜·시간·인원 입력 → **결제 승인하고 요청하기** | UI-04 → UI-05, `REQUESTED` · `AUTHORIZED` |
| 3 | B | 요청 목록에서 **수락하기** | UI-08 → UI-09, A 화면이 자동으로 `MATCHED` + 대행자 프로필 |
| 4 | B | 순번 입력 → **현장 도착 인증** | `WAITING`, A가 UI-06으로 자동 전환 |
| 5 | B | 순번 −, **순번 업데이트 전송** / 예상 입장 시각 **전송** | A의 순번·예상시각·진행률·StatusLog 갱신 + 알림 |
| 6 | B | **합류 준비 완료 → READY** | A에 "입장 임박" 배너 |
| 7 | B → A | B **입장 완료 처리**, A **합류·완료 확인** | 양측 확인 → `COMPLETED` · `CONFIRMED`, A가 UI-07로 |
| 8 | A | 별점·태그 → **후기 등록** | B 정산(UI-10)에 건 추가, 후기 반영 |
| 9 | 관리자 | 새 탭에서 관리자 로그인 → 거래 클릭 | UI-11 상태 분포·StatusLog·결제 이력 |
| 10 | A → 관리자 | A **신고하기** → 관리자 **분쟁 관리**에서 확정/환불 | `DISPUTED` · `ON_HOLD` → `CONFIRMED`/`REFUNDED` |

예외 흐름: 매칭 전 취소(→ `CANCELLED`·`REFUNDED`), 시연 패널의 시간 초과(→ `FAILED`·`REFUNDED`), 대행 불가 매장(헬리오 팝업 스토어, PR-07), 관리자 이용정지(로그인·수락 차단).

## 구조

```
src/
├── domain/        비즈니스 규칙 (프레임워크 무관, 테스트 대상)
│   ├── types.ts         엔터티·상태 타입 (User, Store, QueueRequest, Match, StatusLog, Payment, Review, Report)
│   ├── stateMachine.ts  요청·결제 상태 전이 규칙, 라벨
│   ├── pricing.ts       고정가 계산 (₩15,000 × 시간 + 수수료 10%)
│   ├── actions.ts       유스케이스 (요청 생성, 수락, 도착, 갱신, 합류, 완료, 취소, 신고, 분쟁 처리 …)
│   └── domain.test.ts
├── data/          Mock 백엔드
│   ├── store.ts         localStorage 저장 + 탭 간 동기화 + useDB 훅
│   ├── session.ts       탭별 로그인 세션 (sessionStorage)
│   ├── selectors.ts     조회·통계 (UI-08/10 통계가 같은 함수 사용)
│   └── seed.ts          초기 Mock 데이터
├── components/    공통 UI (상태/결제 배지, 스텝퍼, 타임라인, 시연 패널, 토스트 알림)
├── screens/       화면 (customer / agent / admin / common)
└── styles/global.css   디자인 토큰 (시안 v3 색상·폰트)
scripts/check-env.mjs   실행 전 환경 검사 (Node 버전, OS별 node_modules 자동 재설치)
```

`domain/actions.ts`가 SSAD의 Backend API(요청·매칭, 대기 상태, 결제·정산, 알림, 관리자) 역할을 하며, 실제 백엔드로 옮길 때 이 계층을 API 호출로 교체하면 됩니다.

## 추적성 (SSRD FR → 화면 → 코드)

| FR | 기능 | 화면 | 구현 |
|---|---|---|---|
| FR-01 | 로그인·역할 구분 | UI-01 | `screens/common/Login.tsx`, `data/session.ts`, `App.tsx` `RequireRole` |
| FR-02 | 매장 검색·선택 | UI-02, UI-03 | `CustomerHome.tsx`, `StoreDetail.tsx` |
| FR-03 | 대행 요청 작성 (고정가·결제 승인) | UI-04 | `RequestForm.tsx`, `actions.createRequest`, `pricing.ts` |
| FR-04 | 요청 목록·필터·수락 | UI-08 | `AgentHome.tsx`, `actions.acceptRequest` |
| FR-05 | 매칭·상태 관리 | UI-05, UI-08 | `MatchingStatus.tsx`, `stateMachine.ts` |
| FR-06 | 대기 현황·예상 입장시각 | UI-06, UI-09 | `LiveQueue.tsx`, `AgentTask.tsx`, `actions.updateQueue` |
| FR-07 | 도착·대기·합류·완료 인증 | UI-06, UI-07, UI-09 | `actions.arrive / markReady / confirmComplete` |
| FR-08 | 결제·정산 상태 | UI-07, UI-10 | `Completion.tsx`, `Settlement.tsx`, `paymentEffect`, `runSettlement` |
| FR-09 | 알림·취소·리뷰·신고 | UI-05~07 | `Toaster.tsx`, `actions.cancelRequest / submitReview / reportRequest` |
| FR-10 | 공동 대리구매 (확장) | UI-12 | `GroupBuy.tsx` (정적 콘셉트) |
| FR-11 | AI 대기 예측 (확장) | — | 미구현 · 대행자 수동 입력으로 대체 (Mock 예상값만 표시) |
| FR-12 | 관리자 대시보드 | UI-11 | `AdminDashboard.tsx`, `actions.resolveDispute / setUserStatus` |

| LR | 검증 방법 |
|---|---|
| LR-01 상태 일관성 | 고객·대행자 탭 동시 시연 (storage 이벤트 동기화) |
| LR-03 무결성 | `stateMachine.ts` 전이 규칙 + 중복 수락 거부 — `npm test` |

## Mock 범위

| 항목 | Prototype 처리 |
|---|---|
| 인증 | 이메일 + 아무 비밀번호 (간이 로그인), 카카오 로그인·회원가입은 안내 토스트 |
| 결제 (PG) | 요청 시 `AUTHORIZED`, 완료 시 `CONFIRMED` — 상태만 관리 |
| 위치 인증 | 도착 인증 버튼 (GPS 미사용) |
| 알림 | 우측 상단 토스트 (푸시 대체) |
| 예상 대기시간 | 매장별 고정 Mock 값 / 대행자 수동 입력 |
| 지도·채팅·전화·QR | 자리표시 UI |
