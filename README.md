# 박대기 (ParkDaegi) 프로젝트

온디맨드 줄서기 대행 플랫폼 — 소프트웨어공학 4단계 산출물 모음.

## 폴더 구조

```
박대기/
├── 1_SSRD/        요구사항 명세서 (SSRD v0.1 ~ v0.4)
├── 2_UI_UX/       UI/UX 디자인 시안 (HTML · PDF, v1 ~ v3)
├── 3_Prototype/   Working Prototype (React + Vite + TypeScript + Backend API)  → 3_Prototype/README.md
├── 4_SSAD/        아키텍처 설계서 (v0.1 ~ v0.2) + PlantUML 다이어그램  → 4_SSAD/README.md
├── 5_Demo_Video/  안내용 시연 영상 자동 녹화 · TTS · QR 도구  → 5_Demo_Video/README.md
├── 시연링크_켜기_Windows.bat / 시연링크_켜기_Mac.command   이 PC에서 임시 시연 링크 켜기 (더블클릭)
├── Reference/     과제 샘플 (MBASE, KDATA 등)
├── _archive/      이전 버전 보관 (3_Prototype_v0.1_localStorage: 서버 추가 전 Prototype)
└── 박대기_프로젝트_공통_컨텍스트.docx   4개 산출물 공통 기준서
```

문서(SSRD, UI/UX, SSAD docx)는 Word나 브라우저로 바로 열면 됩니다. **실행 환경이 필요한 것은 `3_Prototype`(시연), `4_SSAD`(다이어그램·문서 재생성), `5_Demo_Video`(영상 재생성)뿐입니다.**

---

## 시연 주소 (고정)

**https://parkdaegi.pages.dev** — PC·휴대폰 브라우저로 언제든 접속 (서버 실행 불필요). 관리자: `https://parkdaegi.pages.dev/#/admin/login`
프로토타입을 고친 뒤 반영: `cd 3_Prototype && npm run deploy`

## (임시) 이 PC에서 시연 링크 켜기 (더블클릭)

| PC | 실행 파일 |
|---|---|
| Windows | **`시연링크_켜기_Windows.bat`** 더블클릭 |
| macOS | **`시연링크_켜기_Mac.command`** 더블클릭 (처음 한 번은 우클릭 → 열기) |

Node.js 확인 → Cloudflare 터널 도구(`cloudflared`)가 없으면 설치 → 빌드 → **공개 주소 + QR 코드**가 창에 표시됩니다. 창을 닫으면 링크가 꺼지고, **다시 켜면 주소가 바뀝니다** (무료 임시 터널 방식). 평소에는 위의 고정 주소를 쓰고, 이 방법은 배포 전 변경 사항을 잠깐 보여줄 때만 쓰면 됩니다.

## 다른 PC에서 실행하기 (Windows · macOS 공통)

### 1. 폴더 복사할 때 빼야 하는 것

아래 폴더는 운영체제(macOS/Windows)와 CPU(Apple Silicon/Intel)별로 내용이 달라서, 다른 PC로 옮기면 그대로는 동작하지 않습니다. 가능하면 **빼고 복사**하세요.

| 폴더 | 내용 | 새 PC에서 다시 만드는 방법 |
|---|---|---|
| `3_Prototype/node_modules/` | npm 패키지 (약 100MB) | **자동** — `npm run dev`/`test`/`build` 실행 시 다른 OS용이면 `npm ci`로 자동 재설치 |
| `3_Prototype/dist/`, `dist-server/` | 빌드 결과 (OS 무관, 지워도 됨) | `npm run build` |
| `3_Prototype/server-data/` | 서버 DB (SQLite `parkdaegi.db`: 요청·기록·계정). 서버를 끄고 옮기면 데이터도 함께 옮겨짐, 지우면 초기 데이터로 시작 | 자동 생성 |
| `4_SSAD/.venv/` | Python 가상환경 (만든 경우) | 아래 4단계 참고 |

`package-lock.json`은 **반드시 함께 복사**하세요. 같은 버전의 패키지를 설치하는 기준 파일입니다.

> zip으로 보낼 때
> - macOS: `zip -r 박대기.zip 박대기 -x "*/node_modules/*" "*/dist/*" "*/.venv/*" "*.DS_Store"`
> - Windows (PowerShell): 탐색기에서 `node_modules`, `.venv`를 지운 뒤 `Compress-Archive 박대기 박대기.zip`
>
> `node_modules`를 실수로 같이 옮겨도 괜찮습니다. `3_Prototype/scripts/check-env.mjs`가 실행 직전에 이 PC용인지 검사하고, 아니면 다시 설치합니다 (인터넷 필요).

### 2. Prototype 실행 — 필요한 것: Node.js

| 항목 | 요구 사항 |
|---|---|
| Node.js | **22.13 이상** (서버 DB 로 내장 SQLite 사용 · 개발·검증 버전: 26.13.0) — https://nodejs.org 에서 LTS 설치 |
| npm | Node.js에 포함 |
| 브라우저 | Chrome · Edge · Safari 최신, **화면 폭 1280px 이상** (데스크톱 기준) |
| 인터넷 | `npm ci` 할 때 필요. 실행 중에는 글꼴(Noto Sans KR)만 인터넷에서 받고, 오프라인이면 시스템 글꼴로 표시됨 |

설치 확인:

```bash
node -v    # v22.13 이상이면 OK
npm -v
```

macOS는 `brew install node`, Windows는 nodejs.org 설치 파일(또는 `winget install OpenJS.NodeJS.LTS`)로 설치합니다.

실행:

```bash
cd 3_Prototype
npm run dev     # → http://localhost:5173  (최초 실행·다른 OS에서 옮겨온 경우 자동으로 npm ci 먼저 실행)
npm test        # (선택) 도메인 규칙 11개 + Backend API·인증 13개 + SQLite 4개 테스트
npm run deploy  # (선택) 고정 주소 parkdaegi.pages.dev 에 배포 — 처음 한 번 npx wrangler login
```

명령은 macOS 터미널, Windows PowerShell·명령 프롬프트 모두 동일합니다.

### 3. 자주 생기는 문제

| 증상 | 원인 · 해결 |
|---|---|
| `npm ci` 오류: lockfile 관련 | `package-lock.json`이 빠졌거나 `package.json`과 안 맞음 → lockfile을 다시 복사하거나 `npm install` |
| `vite: command not found` / `rollup-…` 모듈 없음 | 다른 PC의 `node_modules`를 그대로 가져옴 → 보통 자동 재설치됨. 그래도 안 되면 `node_modules` 삭제 후 `npm ci` |
| Windows: `npm ci` 중 `EPERM` / 파일 사용 중 | 실행 중인 `npm run dev` 터미널·VS Code를 닫고 다시 실행 |
| Windows PowerShell: `npm.ps1 … 스크립트를 실행할 수 없으므로` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` 한 번 실행, 또는 `npm.cmd run dev` |
| `Port 5173 is in use` | 다른 프로그램이 포트 사용 중 → `npm run dev -- --port 5180` |
| 다른 기기(노트북·태블릿)에서 접속하고 싶음 | `npm run dev -- --host` → 터미널에 표시되는 `Network: http://192.168.x.x:5173` 주소로 접속 (같은 Wi-Fi) |
| 이전에 만든 요청·데이터가 안 보임 | `npm run dev`/`npm start`는 SQLite `3_Prototype/server-data/parkdaegi.db`에 저장 (서버를 끄고 이 폴더를 같이 옮기면 유지). 서버 없이 정적 파일로 열면 브라우저 localStorage에 따로 저장됨 |
| 데이터를 직접 보고 싶음 | `cd 3_Prototype` → `npm run db` (보고서·SQL 조회) — 3_Prototype/README.md "데이터베이스" 참고 |
| 데이터를 처음 상태로 되돌리고 싶음 | 화면 좌측 하단 **🎬 시연 패널 → 데이터 초기화** |
| `dist/index.html`을 더블클릭하면 빈 화면 | 빌드 결과는 웹 서버로 열어야 함 → `npm run preview` 또는 정적 호스팅에 업로드 |
| 시크릿 창에서 탭끼리 동기화 안 됨 | 시크릿 창과 일반 창은 저장소가 분리됨 → **같은 종류의 창**에서 탭을 여세요 |

### 4. (선택) SSAD 다이어그램·문서 다시 만들기

다이어그램(`4_SSAD/diagrams/png`, `svg`)과 `박대기_SSAD_v0.2.docx`는 이미 만들어져 있으므로, **내용을 고칠 때만** 필요합니다.

| 항목 | 요구 사항 |
|---|---|
| PlantUML | macOS `brew install plantuml` / Windows `winget install PlantUML.PlantUML` 또는 `choco install plantuml` (Java 포함, 약 300MB) |
| Python | 3.9 이상 + `python-docx` (`4_SSAD/requirements.txt`) |

> PlantUML 대신 `plantuml.jar`를 쓰려면 Java(11+)를 설치하고 jar를 `4_SSAD/`에 두거나 환경 변수 `PLANTUML_JAR`로 경로를 지정하세요.

macOS:

```bash
cd 4_SSAD
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python build.py                      # 다이어그램(png·svg) + 박대기_SSAD_v0.2.docx
```

Windows (PowerShell):

```powershell
cd 4_SSAD
py -m venv .venv
.venv\Scripts\Activate.ps1           # 명령 프롬프트(cmd)는 .venv\Scripts\activate.bat
pip install -r requirements.txt
python build.py
```

`python build.py --docx-only`(다이어그램은 그대로, docx만) / `--diagrams-only`(다이어그램만)도 쓸 수 있습니다.

> **한글 글꼴은 OS에 맞게 자동 선택됩니다.** `build.py`가 Windows에서는 `Malgun Gothic`, macOS에서는 `Apple SD Gothic Neo`를 환경 변수 `PLANTUML_FONT`로 넘기고, `diagrams/_style.iuml`이 그 값을 씁니다. `plantuml` 명령을 직접 실행할 때는 `PLANTUML_FONT`가 없으면 macOS 글꼴이 쓰이므로, Windows에서는 `PLANTUML_FONT=Malgun Gothic`을 사용자 환경 변수로 등록해 두세요. (PlantUML은 보안상 `PLANTUML_*` 환경 변수만 읽을 수 있어 OS를 직접 감지하지 못합니다.)

Word에서 SSAD를 연 뒤 목차 영역을 우클릭 → **필드 업데이트(F9)** 하면 목차가 채워집니다.

---

## 버전 정보 (검증 환경)

| 구성 | 버전 |
|---|---|
| macOS (Apple Silicon) | Darwin 24.6 |
| Windows 11 (x64) | Node.js 26.13.0 · npm 11.20.0, Python 3.14, Temurin JRE 21.0.13, PlantUML 1.2026.9 (jar) — 테스트·빌드·개발 서버·SSAD 빌드 확인 |
| Node.js / npm | 26.13.0 / 11.20.0 |
| React · Vite · TypeScript · Vitest | 18.3.1 · 5.4.11 · 5.6.3 · 2.1.8 |
| PlantUML | 1.2026.9 |
| python-docx | 1.1.2 |
