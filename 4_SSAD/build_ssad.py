"""박대기 SSAD docx 생성 스크립트.

사용법 (python-docx 필요, Windows · macOS 공통):
    python build.py               # 다이어그램 렌더링 + 이 스크립트 실행
    python build_ssad.py          # docx만 생성 → 박대기_SSAD_v0.2.docx
"""
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT  # noqa: F401
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

HERE = Path(__file__).parent
PNG = HERE / "diagrams" / "png"
OUT = HERE / "박대기_SSAD_v0.2.docx"
FONT = "Malgun Gothic"
NAVY = RGBColor(0x1F, 0x38, 0x64)

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.2)
sec.top_margin = sec.bottom_margin = Cm(2.2)
TEXT_WIDTH = Cm(16.6)


def set_font(style, size=None, bold=None, color=None):
    style.font.name = FONT
    style.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    if size:
        style.font.size = Pt(size)
    if bold is not None:
        style.font.bold = bold
    if color:
        style.font.color.rgb = color


set_font(doc.styles["Normal"], 10)
doc.styles["Normal"].paragraph_format.space_after = Pt(4)
doc.styles["Normal"].paragraph_format.line_spacing = 1.25
for name, size in [("Title", 26), ("Heading 1", 16), ("Heading 2", 13), ("Heading 3", 11)]:
    set_font(doc.styles[name], size, True, NAVY)
doc.styles["Heading 1"].paragraph_format.space_before = Pt(18)
doc.styles["Heading 2"].paragraph_format.space_before = Pt(12)


def p(text="", bold=False, size=None, align=None, italic=False, color=None):
    para = doc.add_paragraph()
    run = para.add_run(text)
    run.bold, run.italic = bold, italic
    if size:
        run.font.size = Pt(size)
    if color:
        run.font.color.rgb = color
    if align:
        para.alignment = align
    return para


def bullets(items):
    for it in items:
        para = doc.add_paragraph(style="List Bullet")
        para.add_run(it)


def h(text, level):
    doc.add_heading(text, level)


def shade(cell, hex_fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    tcPr.append(shd)


def table(header, rows, widths=None, size=8.5):
    t = doc.add_table(rows=1, cols=len(header))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, text in enumerate(header):
        c = t.rows[0].cells[i]
        c.text = ""
        r = c.paragraphs[0].add_run(text)
        r.bold, r.font.size = True, Pt(size)
        shade(c, "DCE6F2")
    for row in rows:
        cells = t.add_row().cells
        for i, text in enumerate(row):
            cells[i].text = ""
            r = cells[i].paragraphs[0].add_run(str(text))
            r.font.size = Pt(size)
    if not widths:
        widths = [16.6 / len(header)] * len(header)
    t.autofit = False
    tblPr = t._tbl.tblPr
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is None:
        tblW = OxmlElement("w:tblW")
        tblPr.append(tblW)
    tblW.set(qn("w:type"), "dxa")
    tblW.set(qn("w:w"), str(int(sum(widths) * 567)))
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tblPr.append(layout)
    for i, w in enumerate(widths):
        t.columns[i].width = Cm(w)
    for row in t.rows:
        for i, w in enumerate(widths):
            row.cells[i].width = Cm(w)
    doc.add_paragraph()
    return t


def figure(name, caption, width=TEXT_WIDTH):
    path = PNG / f"{name}.png"
    para = doc.add_paragraph()
    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if path.exists():
        para.add_run().add_picture(str(path), width=width)
    else:
        para.add_run(f"[그림 누락: {path.name}]").italic = True
    cap = p(f"그림. {caption}  (원본: diagrams/{name}.puml)", size=8.5, align=WD_ALIGN_PARAGRAPH.CENTER, color=RGBColor(0x59, 0x59, 0x59))
    cap.paragraph_format.space_after = Pt(10)


def page_break():
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


def toc():
    para = doc.add_paragraph()
    run = para.add_run()
    for tag, text in [("begin", None), (None, 'TOC \\o "1-3" \\h \\z \\u'), ("separate", None), (None, None), ("end", None)]:
        if tag:
            fld = OxmlElement("w:fldChar")
            fld.set(qn("w:fldCharType"), tag)
            run._r.append(fld)
        elif text:
            instr = OxmlElement("w:instrText")
            instr.set(qn("xml:space"), "preserve")
            instr.text = text
            run._r.append(instr)
        else:
            t = OxmlElement("w:t")
            t.text = "목차를 표시하려면 이 영역을 우클릭 → '필드 업데이트'(F9)를 선택하세요."
            run._r.append(t)


# ───────────────────────── 표지 ─────────────────────────
for _ in range(6):
    doc.add_paragraph()
p("박대기 (ParkDaegi)", True, 28, WD_ALIGN_PARAGRAPH.CENTER, color=NAVY)
p("온디맨드 줄서기 대행 및 공동 대리구매 플랫폼", size=13, align=WD_ALIGN_PARAGRAPH.CENTER)
doc.add_paragraph()
p("System and Software Architecture Description", True, 16, WD_ALIGN_PARAGRAPH.CENTER)
p("(SSAD)", True, 16, WD_ALIGN_PARAGRAPH.CENTER)
doc.add_paragraph()
p("Version 0.2  |  2026. 11. 07", size=12, align=WD_ALIGN_PARAGRAPH.CENTER)
p("작성: [팀명 / 작성자명]", size=11, align=WD_ALIGN_PARAGRAPH.CENTER)
page_break()

h("Version Control (문서 이력)", 1)
table(["일자", "작성자", "변경 내용", "버전"], [
    ["2026-11-02", "[작성자명]", "SSRD v0.3 · Working Prototype v0.1 기반 초안 작성 (Prototype 역공학 + 목표 시스템 설계)", "0.1"],
    ["2026-11-07", "[작성자명]", "Prototype v0.2 구현 반영: Backend API(Node.js)·SQLite·SSE 실시간·인증/권한 구현, Cloudflare Pages 배포, 가격 단가 ₩10,000·매장 데이터·관리자 전용 주소 반영 (1.1, 2.1, 2.2.2, 3.1~3.5, 4, 부록 A~C). 기준 요구사항을 SSRD v0.4 로 갱신", "0.2"],
    ["", "", "(설계 검토/인스펙션 후 갱신)", ""],
], [2.6, 2.6, 9.4, 1.6], 9)

h("Table of Contents (목차)", 1)
toc()
page_break()

# ───────────────────────── 1. Introduction ─────────────────────────
h("1. Introduction (개요)", 1)
h("1.1 Purpose of SSAD (문서 목적)", 2)
p("본 문서는 박대기 시스템의 아키텍처를 분석하고 설계를 기술한다. SSRD v0.4의 기능 요구사항(FR-01~FR-12), 인터페이스 요구사항(IR), 서비스 수준 요구사항(LR)이 어떤 컴포넌트·행위·데이터 구조로 구현되는지를 정의하며, Working Prototype(React + Vite + TypeScript)을 역공학하여 확정된 구조를 기반으로 작성되었다.")
p("설계 대상은 '목표 시스템'(Web Frontend ↔ Backend API ↔ Database ↔ 외부 연동)이다. v0.2 기준 Prototype은 Web Frontend, Backend API(Node.js), Database(SQLite), 실시간 전달(SSE), 인증·권한까지 실제로 구현되어 있으며, 외부 연동(결제 PG·지도·푸시·AI 예측)과 시간 초과 스케줄러만 Mock 또는 미구현 상태이다. 각 설계 요소의 구현 현황은 Appendix B에 정리한다.")
p("Prototype은 두 가지 모드로 동작한다. server 모드는 Backend API가 데이터 원본을 보관하고 여러 기기에 실시간으로 반영하는 사용자 테스트용 구성이며, local 모드는 서버 없이 정적 호스팅(https://parkdaegi.pages.dev)에서 방문자 브라우저마다 독립적으로 동작하는 공개 시연용 구성이다. 두 모드는 같은 화면·같은 도메인 규칙 코드를 사용한다.")
h("1.2 Standards and Conventions (표기 규칙)", 2)
table(["항목", "규칙"], [
    ["다이어그램", "UML 2.x 표기, PlantUML로 작성 (원본: 4_SSAD/diagrams/*.puml, 그림: 4_SSAD/diagrams/png/*.png)"],
    ["요구사항 ID", "SSRD의 FR-xx(기능), IR-xx(인터페이스), LR-xx(서비스 수준), PR-xx(프로젝트), ER-xx(발전)를 그대로 사용"],
    ["화면 ID", "UI/UX 시안 v3의 UI-01~UI-12"],
    ["설계 ID", "C-xx: 내부 컴포넌트, E-xx: 외부 연동, UC-xx: 유스케이스, API-xx: 오퍼레이션(3.3)"],
    ["코드 경로", "3_Prototype/ 기준 상대 경로 (예: src/domain/actions.ts, server/app.ts)"],
    ["상태명", "요청: REQUESTED, MATCHED, WAITING, READY, COMPLETED, CANCELLED, FAILED, DISPUTED / 결제: AUTHORIZED, CONFIRMED, REFUNDED, ON_HOLD (PR-08)"],
    ["확정 수준", "미확정 사항은 '제안', '가정', 'Mock'으로 표기 (SSRD A.I)"],
], [3, 13.6], 9)
h("1.3 References (참고 문서)", 2)
bullets([
    "박대기 SSRD v0.4 (2026-11-07)",
    "박대기 프로젝트 공통 컨텍스트 및 산출물 작성 기준서 (2026-11-02)",
    "박대기 UI/UX 디자인 시안 (Web) v3 — UI-01~UI-12 (2_UI_UX)",
    "박대기 Working Prototype v0.2 — 3_Prototype/README.md, 3_Prototype/FEEDBACK.md (F-01~F-20), 공개 시연 https://parkdaegi.pages.dev",
    "MBASE 산출물 샘플 — LCA_SSAD_v2.0 (목차 구조 준용)",
])

# ───────────────────────── 2. Architectural Analysis ─────────────────────────
h("2. Architectural Analysis (아키텍처 분석)", 1)
h("2.1 Component Model (컴포넌트 모델)", 2)
p("시스템은 역할별 Web Frontend, API 게이트웨이(C-19)와 기능 단위 서비스로 구성된 Backend API, 공통 도메인 코어, 단일 Database, 외부 연동으로 구성된다. 상태 전이 규칙과 가격 계산은 도메인 코어(C-18) 한 곳에 두어 모든 서비스가 같은 규칙을 사용하며(LR-03), 이 코드는 화면(클라이언트)과 서버가 함께 실행한다.")
figure("01_component", "컴포넌트 다이어그램")
table(["ID", "컴포넌트", "책임", "관련 요구사항", "Prototype 구현"], [
    ["C-01", "고객 웹", "매장 검색, 요청 작성, 매칭·대기 현황, 완료·리뷰·신고", "FR-02, 03, 05~07, 09, 10 / UI-01~07, 12", "src/screens/customer/*"],
    ["C-02", "대행자 웹", "요청 목록·수락, 도착·대기 갱신·합류·완료, 정산 조회", "FR-04~08 / UI-08~10", "src/screens/agent/*"],
    ["C-03", "관리자 웹", "거래 모니터링, StatusLog 조회, 분쟁 처리, 이용 정지", "FR-12 / UI-11", "src/screens/admin/*"],
    ["C-04", "공통 UI·세션·데이터", "역할별 접근 제어, 상태·결제 배지, 알림 수신, 서버 연결(낙관적 반영 후 서버 확정)", "FR-01, IR-02, IR-03", "App.tsx(RequireRole), components/*, data/session.ts, data/store.ts"],
    ["C-19", "API 게이트웨이", "세션 토큰 확인, 동작별 권한 규칙(역할·본인), 동작 실행·저장·실시간 전송, 오류 코드(403/409)", "IR-02, LR-03, LR-05", "server/app.ts, server/permissions.ts, src/domain/registry.ts"],
    ["C-10", "인증·사용자 서비스", "로그인(scrypt), 회원가입(초대 코드), 세션 토큰(14일), 로그인 실패 제한, 정지 계정 차단", "FR-01, FR-12", "server/auth.ts, data/session.ts (local 모드: 간이 로그인)"],
    ["C-11", "매장 서비스", "매장 목록·검색, 대기 정책(queue_policy), 예상 대기 기준 추천 시간", "FR-02, PR-07", "seed.ts stores, pricing.recommendedHours, CustomerHome 필터"],
    ["C-12", "요청·매칭 서비스", "요청 생성(검증·고정가·결제 승인), 수락(단일 매칭), 취소", "FR-03~05, FR-09", "actions.createRequest / acceptRequest / cancelRequest"],
    ["C-13", "대기 상태 서비스", "도착 인증, 순번·예상시각 갱신, 합류 준비, 양측 완료, 시간 초과", "FR-06, FR-07", "actions.arrive / updateQueue / markReady / confirmComplete / failRequest"],
    ["C-14", "결제·정산 서비스", "결제 상태 전이(승인→확정/환불/보류), 정산 지급", "FR-08", "actions.setPayment(내부) / runSettlement"],
    ["C-15", "알림·실시간 전달", "상태 변경 알림 생성, 변경 스냅샷 실시간 전달", "FR-09, IR-05, IR-08, LR-01", "actions.notify, SSE /api/events, components/Toaster.tsx"],
    ["C-16", "리뷰·신고 서비스", "리뷰 등록(1회), 신고 → DISPUTED", "FR-09", "actions.submitReview / reportRequest"],
    ["C-17", "관리자 서비스", "분쟁 처리(확정/환불), 이용 정지·해제, 통계", "FR-12, LR-05", "actions.resolveDispute / setUserStatus, AdminDashboard 집계"],
    ["C-18", "도메인 코어", "상태 전이 규칙, 결제 연동 규칙, 고정가 계산, 엔터티 타입", "FR-03, 05, 07, 08 / LR-03", "domain/stateMachine.ts, pricing.ts, types.ts"],
    ["C-20", "Database", "엔터티 영속화, 동작 1건 = 트랜잭션 1건, 제약 조건(UNIQUE·CHECK·FK)", "LR-01, LR-03", "server/storage.ts (SQLite) / data/store.ts (local 모드: localStorage)"],
    ["E-01~04", "외부 연동", "지도, 결제 PG, 푸시/문자, AI 대기 예측(확장)", "IR-06~08, FR-11", "Mock (정적 지도, 상태만 관리, 토스트)"],
], [1.3, 2.4, 5.2, 3.6, 4.1], 8)

h("2.2 Behavior Model (행위 모델)", 2)
h("2.2.1 Use Case", 3)
figure("02_usecase", "유스케이스 다이어그램", Cm(15))
table(["UC", "유스케이스", "액터", "FR", "화면"], [
    ["UC-01", "로그인·역할 분기", "고객/대행자/관리자", "FR-01", "UI-01"],
    ["UC-02", "매장 검색·선택", "고객", "FR-02", "UI-02, 03"],
    ["UC-03", "대행 요청 작성 + 결제 승인", "고객", "FR-03", "UI-04"],
    ["UC-04", "매칭·대기 현황 조회", "고객", "FR-05, 06", "UI-05, 06"],
    ["UC-05", "합류·완료 확인", "고객", "FR-07", "UI-06"],
    ["UC-06", "요청 취소", "고객/대행자", "FR-09", "UI-05, 06, 09"],
    ["UC-07 / 08", "리뷰 작성 / 신고", "고객", "FR-09", "UI-07"],
    ["UC-09", "요청 탐색·수락", "대행자", "FR-04, 05", "UI-08"],
    ["UC-10~12", "도착 인증 / 순번·예상시각 갱신 / 합류 준비·입장 완료", "대행자", "FR-06, 07", "UI-09"],
    ["UC-13", "정산 조회", "대행자", "FR-08", "UI-10"],
    ["UC-14~16", "거래 모니터링 / 분쟁 처리 / 이용 정지", "관리자", "FR-12", "UI-11"],
    ["UC-17", "시간 초과 처리 (FAILED)", "시스템 스케줄러", "FR-07", "—"],
    ["UC-18", "공동 대리구매 (확장)", "고객", "FR-10", "UI-12"],
], [2, 6, 3, 2.2, 3.4], 8.5)

h("2.2.2 Sequence — 핵심 시나리오", 3)
p("공통 컨텍스트 9장의 검증 시나리오(요청 → 수락 → 대기 → 합류 → 완료)를 세 개의 시퀀스로 나누어 기술한다. 화면은 모든 변경을 POST /api/actions/:name 으로 요청하고, 서버는 권한 확인 → 도메인 규칙 실행 → 저장 → SSE 로 모든 접속자에게 새 스냅샷을 전송한다. 화면은 응답을 기다리지 않고 같은 규칙을 먼저 적용해 즉시 반응하며(낙관적 반영), 서버가 거부하면(예: 다른 대행자가 먼저 수락) 서버 상태로 되돌린다.")
figure("03_seq_request_match", "시퀀스 ① 대행 요청 → 결제 승인 → 매칭")
figure("04_seq_wait_complete", "시퀀스 ② 도착 → 대기 갱신 → 합류 → 완료·결제 확정")
figure("05_seq_dispute", "시퀀스 ③ 신고 → 분쟁 처리")

h("2.2.3 State — 요청 상태와 결제 상태", 3)
figure("06_state_request", "요청 상태 다이어그램", Cm(15))
figure("07_state_payment", "결제 상태 다이어그램", Cm(11))
table(["현재 상태", "허용 전이", "트리거", "결제 연동"], [
    ["REQUESTED", "MATCHED / CANCELLED", "대행자 수락 / 고객 취소", "— / REFUNDED"],
    ["MATCHED", "WAITING / CANCELLED", "도착 인증 / 고객·대행자 취소", "— / REFUNDED"],
    ["WAITING", "READY / CANCELLED / FAILED", "합류 준비 / 취소 / 최대 대행 시간 초과", "— / REFUNDED / REFUNDED"],
    ["READY", "COMPLETED / CANCELLED / FAILED", "양측 완료 확인 / 취소 / 시간 초과", "CONFIRMED / REFUNDED / REFUNDED"],
    ["COMPLETED", "DISPUTED", "고객 신고", "ON_HOLD"],
    ["CANCELLED, FAILED", "(종료)", "—", "—"],
    ["DISPUTED", "(종료 · 결과 별도 기록)", "관리자 분쟁 처리", "ON_HOLD → CONFIRMED / REFUNDED"],
], [3, 4.2, 5.4, 4], 8.5)
p("구현 근거: 3_Prototype/src/domain/stateMachine.ts (REQUEST_TRANSITIONS, PAYMENT_TRANSITIONS, paymentEffect). 단위 테스트(npm test)로 정상 흐름·역방향 거부·중복 수락 거부를 검증한다.", size=9, italic=True)

h("2.3 Enterprise Model (업무 모델)", 2)
p("서비스 이해관계자와 업무 흐름은 다음과 같다. 매장은 MVP에서 계정이 없는 이해관계자로, 대기 정책(queue_policy) 확인 대상이다(PR-07).")
table(["이해관계자", "목표", "시스템과의 관계"], [
    ["고객", "현장 대기 시간·체력 부담 감소", "요청·결제·현황 확인·완료·리뷰·신고"],
    ["대행자", "대행 수행에 따른 보상", "요청 수락·현장 대기·상태 갱신·정산"],
    ["관리자(운영자)", "안전한 거래 운영, 수수료 수익", "모니터링·분쟁 처리·이용 정지"],
    ["매장", "현장 질서 유지", "계정 없음. 대기 교대 허용 여부만 시스템에 반영"],
], [3, 5.6, 8], 9)
figure("08_activity_service", "서비스 업무 흐름 (액티비티 다이어그램)", Cm(14))

# ───────────────────────── 3. System Design ─────────────────────────
h("3. System Design (시스템 설계)", 1)
h("3.1 Architectural Views (아키텍처 뷰)", 2)
p("시스템은 5개 계층으로 구성된다. 도메인 계층(③)은 프레임워크에 의존하지 않도록 작성되어 화면(브라우저)과 서버(Node.js)가 같은 코드를 실행한다. server 모드에서는 ②·④ 계층이 서버에서, local 모드에서는 브라우저 안에서 동작한다.")
figure("09_layered", "계층 구조 뷰 (Prototype v0.2)")
h("3.1.1 주요 아키텍처 결정", 3)
table(["결정", "근거", "대안 / 비고"], [
    ["역할별 화면을 하나의 SPA로 구성하고 라우트·권한으로 분기. 관리자는 별도 주소(#/admin/login)", "공통 UI 재사용, 배포 단순화 (IR-01, IR-02). 공개 화면에 관리자 진입점 노출 방지 (FEEDBACK F-20)", "역할별 별도 앱 — 확장 시 검토"],
    ["상태 전이 규칙·가격을 도메인 코어 한 곳에 정의하고 클라이언트·서버가 공유 (registry.ts)", "상태 일관성·무결성 (LR-01, LR-03), 산출물 간 상태명 통일 (PR-08), 규칙 중복 구현 방지", "서비스별 개별 구현 — 규칙 불일치 위험"],
    ["API 는 리소스별 REST 대신 동작 단위 RPC (POST /api/actions/:name)", "유스케이스 13개와 1:1 대응, 권한 규칙을 동작별로 정의 (permissions.ts)", "REST 경로 — 외부 공개 API 가 필요해지면 매핑"],
    ["낙관적 반영 + 서버 확정", "입력 즉시 화면 반응 (LR-02), 거부 시 409 + 서버 스냅샷으로 되돌림", "서버 응답 대기 — 반응 지연"],
    ["실시간 전달은 SSE (서버 → 클라이언트 단방향)", "변경은 HTTP 로 보내고 수신만 실시간이면 충분. 프록시·호스팅 호환성, 25초 heartbeat (LR-01, LR-02)", "WebSocket — 양방향 필요 시 (채팅 등)"],
    ["DB 는 SQLite (Node 내장 node:sqlite), 동작 1건 = 트랜잭션, 단일 프로세스 순차 처리", "추가 설치 없음, 사용자 테스트 규모에 충분. 동시 수락은 순차 처리 + matches.request_id UNIQUE 로 1명만 허용 (LR-03)", "PostgreSQL — 다중 서버·대규모 시 이전 (ER-06)"],
    ["결제는 요청 시 승인, 완료 시 확정", "SSRD v0.2 결정. 취소·실패 시 승인 취소로 환불 단순화", "선결제 후 환불 — 기각"],
    ["server / local 두 모드 자동 선택 (/api/config 응답 여부)", "같은 빌드로 사용자 테스트 서버와 무료 정적 시연(Cloudflare Pages)을 모두 운영", "모드별 별도 빌드 — 관리 부담"],
    ["외부 연동은 Mock 으로 두고 교체 가능하게", "PG·지도·푸시 제공사 미확정 (IR-06~08, ER-05)", "—"],
], [5.2, 6.4, 5], 8.5)

h("3.2 Object Model (객체 모델)", 2)
figure("10_erd", "엔터티 관계 다이어그램 (SQLite 스키마)")
p("스키마 정의: server/storage.ts. 상태값은 CHECK 제약, 요청당 매칭·결제·리뷰 1건은 UNIQUE 제약, 참조 관계는 외래 키로 DB 차원에서도 보장한다. WAL 모드로 서버 실행 중에도 조회 도구(npm run db)로 읽을 수 있다.", size=9)
table(["엔터티", "설명", "주요 제약"], [
    ["User", "고객·대행자·관리자 계정. 대행자는 프로필(평점·수행 횟수·성공률·활동 지역) 보유", "status=SUSPENDED 이면 로그인·수락 차단"],
    ["Store", "대기가 발생하는 매장", "queue_policy=NOT_ALLOWED 매장은 요청 불가 (PR-07)"],
    ["QueueRequest", "대행 요청. 고정가 금액·대기 정보·양측 확인 여부 포함", "고객당 진행 중 요청 1건. status는 전이 규칙을 따름"],
    ["Match", "요청과 대행자의 연결", "request_id UNIQUE — 요청당 1명 (LR-03)"],
    ["StatusLog", "모든 상태 전이·갱신 이력", "추가만 가능 (수정·삭제 없음)"],
    ["Payment / PaymentHistory", "결제 상태와 변경 이력, 정산 지급 여부", "request_id UNIQUE, 결제 전이 규칙을 따름"],
    ["Review / Report", "리뷰(요청당 1건), 신고", "리뷰는 COMPLETED에서만, 신고는 COMPLETED → DISPUTED"],
    ["Notice", "사용자별 알림 (푸시 대체)", "최근 200건 보관"],
    ["Credential / Session", "비밀번호 해시(scrypt, salt), 로그인 세션 토큰 (server 모드 전용)", "세션 14일 만료, 사용자 삭제 시 함께 삭제 (ON DELETE CASCADE)"],
], [3.2, 7.4, 6], 8.5)

h("3.3 Operations Model (오퍼레이션 모델)", 2)
p("Backend API 오퍼레이션 목록이다 (server/app.ts 구현). 데이터 변경은 모두 POST /api/actions/:name 하나의 형태로 요청하며, :name 은 src/domain/registry.ts 의 유스케이스 이름이다. 요청 본문은 { args: [...] } 이고, 인자 중 사용자 ID 는 서버가 로그인 세션 사용자와 대조한다(본인 확인).")
table(["ID", "엔드포인트", "설명 / 상태 전이", "권한 (permissions.ts)", "컴포넌트", "FR"], [
    ["API-01", "POST /api/auth/login", "로그인 — scrypt 검증, IP당 10분 10회 실패 시 차단, 토큰 발급(14일)", "누구나", "C-10", "FR-01"],
    ["API-02", "POST /api/auth/signup", "회원가입 (고객·대행자, INVITE_CODE 설정 시 필수)", "누구나", "C-10", "FR-01"],
    ["API-03", "GET /api/auth/me · POST /api/auth/logout", "세션 확인 / 종료", "로그인", "C-10", "FR-01"],
    ["API-04", "GET /api/config · GET /api/health", "실행 모드(시연/사용자 테스트)·가입 정책 / 상태 확인", "누구나", "C-19", "—"],
    ["API-05", "GET /api/db", "내 권한으로 보이는 전체 스냅샷 (매장·요청·이력·정산). 관리자 외에는 다른 사용자 연락처 제거", "로그인", "C-19", "FR-02, 04, 05, 08, 12"],
    ["API-06", "GET /api/events (SSE)", "변경 시 새 스냅샷 전송, 25초 heartbeat, 정지 계정은 연결 종료", "로그인", "C-15", "FR-09, LR-01"],
    ["API-07", "POST /api/actions/createRequest", "요청 생성 + 결제 승인 → REQUESTED · AUTHORIZED", "고객 · 본인", "C-12, C-14", "FR-03"],
    ["API-08", "POST /api/actions/acceptRequest", "수락 → MATCHED (이미 매칭 시 409)", "대행자 · 본인", "C-12", "FR-04, 05"],
    ["API-09", "POST /api/actions/arrive", "도착 인증 → WAITING", "대행자 · 본인", "C-13", "FR-07"],
    ["API-10", "POST /api/actions/updateQueue", "순번·예상 입장시각 갱신 (상태 유지)", "대행자 · 본인", "C-13", "FR-06"],
    ["API-11", "POST /api/actions/markReady", "합류 준비 → READY", "대행자 · 본인", "C-13", "FR-07"],
    ["API-12", "POST /api/actions/confirmComplete", "역할별 완료 확인, 양측 확인 시 → COMPLETED · CONFIRMED", "고객/대행자 · 역할 일치 · 본인", "C-13, C-14", "FR-07, 08"],
    ["API-13", "POST /api/actions/cancelRequest", "취소 → CANCELLED · REFUNDED", "고객/대행자 · 역할 일치 · 본인", "C-12", "FR-09"],
    ["API-14", "POST /api/actions/submitReview", "리뷰 등록 (요청당 1회)", "고객 · 본인", "C-16", "FR-09"],
    ["API-15", "POST /api/actions/reportRequest", "신고 → DISPUTED · ON_HOLD", "고객 · 본인", "C-16", "FR-09"],
    ["API-16", "POST /api/actions/resolveDispute", "분쟁 처리: ON_HOLD → CONFIRMED / REFUNDED", "관리자", "C-17", "FR-12"],
    ["API-17", "POST /api/actions/setUserStatus", "이용 정지·해제 (정지 시 실시간 연결 종료·로그인 차단)", "관리자", "C-17", "FR-12, LR-05"],
    ["API-18", "POST /api/actions/runSettlement", "CONFIRMED 건 정산 지급 처리 (목표: 주간 배치)", "대행자 · 본인", "C-14", "FR-08"],
    ["API-19", "POST /api/actions/failRequest", "WAITING/READY → FAILED · REFUNDED (목표: 서버 스케줄러)", "시연 모드 또는 관리자", "C-13", "FR-07"],
    ["API-20", "POST /api/reset", "초기 데이터로 되돌리기", "시연 모드 또는 관리자", "C-19", "—"],
], [1.4, 4.1, 5, 2.8, 1.6, 1.7], 7.3)
p("응답·오류 규칙: 성공 200 + { result, 새 스냅샷 }. 인자 형식 오류 400, 로그인 필요 401, 권한 위반 403(PermissionError), 도메인 규칙·상태 전이 위반 409(DomainError / TransitionError). 403·409 응답에도 현재 서버 스냅샷을 담아 화면이 낙관적 반영을 즉시 되돌린다.", size=9)

h("3.4 Class Model (클래스 모델)", 2)
p("도메인 모델(엔터티·상태 열거형), 도메인 코어(상태 전이 규칙·가격·유스케이스 목록), 서비스(유스케이스), 서버(API·권한·인증·저장소), 클라이언트 데이터 계층으로 구성된다. 서비스는 도메인 코어에만 의존하고 UI·서버 프레임워크에 의존하지 않으며, 서버(ApiServer)와 클라이언트(ClientStore)가 Registry 를 통해 같은 서비스를 호출한다.")
figure("11_class", "클래스 다이어그램")

h("3.5 Configuration Model (배포 구성)", 2)
h("3.5.1 목표 시스템 배포 (사용자 테스트·운영)", 3)
figure("12_deploy_target", "목표 배포 다이어그램", Cm(15))
h("3.5.2 Prototype v0.2 실행 구성", 3)
figure("13_deploy_prototype", "Prototype 실행 구성 다이어그램")
table(["구성", "용도", "실행", "데이터"], [
    ["① 공개 시연 (현재 운영)", "누구나 링크로 체험 — 발표·안내 영상·설문 배포", "Cloudflare Pages https://parkdaegi.pages.dev (npm run deploy). 서버 실행 불필요, 24시간 접속", "방문자 브라우저별 localStorage (local 모드)"],
    ["② 사용자 테스트 서버", "참가자들이 각자 기기로 같은 데이터를 공유하며 거래", "npm run build && npm start (Node.js 22.13+, PORT 8787). DEMO_MODE=false · INVITE_CODE · ADMIN_PASSWORD 설정", "SQLite server-data/parkdaegi.db (server 모드)"],
    ["③ 개발 · 임시 공유", "개발, 배포 전 변경 사항 확인", "npm run dev (localhost:5173, API 포함) / npm run share 또는 시연링크_켜기_*.bat·.command (임시 공개 주소, 실행마다 변경)", "개발: SQLite / 임시 공유: local 모드"],
], [3, 4.2, 5.6, 3.8], 8)
h("3.5.3 소프트웨어 구성", 3)
table(["구분", "구성 요소", "버전 / 값", "상태"], [
    ["Frontend", "React · React DOM · React Router (HashRouter)", "18.3.1 · 6.28.0", "구현"],
    ["Language", "TypeScript (화면·서버 공용)", "5.6.3", "구현"],
    ["Build", "Vite · @vitejs/plugin-react (화면 + 서버 SSR 빌드)", "5.4.11 · 4.3.4", "구현"],
    ["Backend", "Node.js 내장 http (추가 프레임워크 없음)", "Node.js 22.13 이상 (검증 26.13.0)", "구현"],
    ["DB", "SQLite — Node 내장 node:sqlite, WAL 모드", "스키마 버전 1, 데이터 버전 3", "구현 (확장 시 PostgreSQL 제안)"],
    ["실시간", "Server-Sent Events (/api/events)", "heartbeat 25초, 재연결 2초", "구현"],
    ["인증", "scrypt 비밀번호 해시 · 무작위 세션 토큰", "세션 14일, 로그인 실패 10분 10회 제한", "구현 (본인인증 방식은 미확정)"],
    ["Test", "Vitest — 도메인 11 · 서버 API·인증 13 · SQLite 4", "2.1.8 (28개 통과)", "구현"],
    ["배포", "Cloudflare Pages (wrangler)", "4.158.0, 프로젝트 parkdaegi", "운영 중"],
    ["외부", "결제 PG · 지도 · 푸시 · AI 예측", "제공사 미확정", "Mock"],
    ["클라이언트", "데스크톱 웹 (기준 1440×900) + 모바일 웹 (폭 900px 미만 1단 레이아웃)", "Chrome·Edge·Safari 최신", "구현 (IR-01)"],
], [2.2, 6.2, 4.4, 3.8], 8.3)
table(["설정", "값", "설명"], [
    ["PORT · HOST", "8787 · 0.0.0.0", "배포용 서버 주소 (server/index.ts)"],
    ["DB_FILE", "server-data/parkdaegi.db", "SQLite 파일 경로 — 영구 디스크 경로로 지정"],
    ["DEMO_MODE", "true (기본) / false", "true: 데모 계정·시연 패널·초기화 허용 / false: 사용자 테스트 모드 (비밀번호 필수, 시연 도구 차단)"],
    ["INVITE_CODE · ADMIN_PASSWORD", "(운영자 지정)", "회원가입 초대 코드 / 관리자 비밀번호 — 사용자 테스트 모드에서 필수"],
    ["localStorage · sessionStorage", "parkdaegi:db · parkdaegi:session", "local 모드 데이터 / 탭별 로그인 (시연 모드)"],
    ["가격 상수 (pricing.ts)", "HOURLY_RATE=10000, FEE_RATE=0.1", "SSRD v0.4 가정값 (A.I) — v0.3 의 ₩15,000 에서 조정 (FEEDBACK F-19)"],
    ["관리자 주소", "#/admin/login", "공개 로그인 화면에는 관리자 진입점 없음 (F-20)"],
    ["실행 명령", "npm run dev / test / build / start / deploy / share / db", "3_Prototype/README.md 참조"],
], [3.8, 5, 7.8], 8.3)

# ───────────────────────── 4. Common Definition Language ─────────────────────────
h("4. Common Definition Language (용어 정의)", 1)
p("SSRD v0.4 7장의 용어를 그대로 사용하며, 본 문서에서 추가로 사용하는 용어는 다음과 같다.")
table(["용어", "정의"], [
    ["목표 시스템", "Backend API·DB·외부 연동을 포함한 실제 서비스 구성 (본 문서의 설계 대상)"],
    ["Prototype", "목표 시스템 중 Frontend·Backend API·DB·실시간 전달·인증을 구현하고 외부 연동만 Mock 으로 둔 시연·사용자 테스트용 구현 (v0.2)"],
    ["server 모드 / local 모드", "server: Backend API 가 데이터 원본을 보관 (여러 기기 공유). local: 서버 없이 브라우저 localStorage 에서 동작 (방문자별 독립). /api/config 응답 여부로 자동 선택"],
    ["시연 모드 / 사용자 테스트 모드", "server 모드의 운영 설정 (DEMO_MODE). 시연: 데모 계정·시연 패널 허용. 사용자 테스트: 비밀번호·초대 코드 필수, 시연 도구 차단"],
    ["낙관적 반영", "화면이 서버 응답을 기다리지 않고 같은 규칙으로 먼저 결과를 표시한 뒤, 서버가 거부하면 서버 상태로 되돌리는 방식"],
    ["SSE (Server-Sent Events)", "서버가 HTTP 연결로 클라이언트에 이벤트를 계속 보내는 표준 방식. 상태 변경 스냅샷 전달에 사용 (/api/events)"],
    ["도메인 코어", "상태 전이 규칙·결제 연동 규칙·고정가 계산을 담은 공통 모듈 (C-18)"],
    ["양측 완료 확인", "READY 상태에서 대행자 '입장 완료 처리'와 고객 '합류·완료 확인'이 모두 이루어진 상태. 이때 COMPLETED로 전이"],
    ["dispute_resolution", "분쟁 처리 결과(CONFIRMED 또는 REFUNDED). 요청 상태는 DISPUTED로 유지"],
    ["동작 순차 처리", "서버가 변경 요청을 한 번에 하나씩 처리해 동시 수락 등 경쟁 상황에서 한 건만 성공하게 하는 방식 (LR-03). DB 의 matches.request_id UNIQUE 가 이중 보장"],
    ["storage 이벤트", "같은 브라우저의 다른 탭에서 localStorage가 바뀌면 발생하는 이벤트. local 모드의 탭 간 실시간 동기화 수단"],
], [3.6, 13], 9)

# ───────────────────────── 5. Appendix ─────────────────────────
h("5. Appendix (부록)", 1)
h("A. 요구사항 추적표 (Traceability)", 2)
p("SSRD의 각 요구사항이 어떤 유스케이스·컴포넌트·오퍼레이션·화면·코드에서 구현되고 어떻게 검증되는지의 대응 관계이다.")
table(["FR", "기능", "UC", "컴포넌트", "API", "화면", "Prototype 코드", "검증"], [
    ["FR-01", "로그인·회원가입·역할 구분", "UC-01", "C-04, C-10, C-19", "API-01~03", "UI-01", "Login.tsx, session.ts, App.tsx, server/auth.ts", "통합 테스트, 시연 1"],
    ["FR-02", "매장 검색·선택", "UC-02", "C-01, C-11", "API-05", "UI-02, 03", "CustomerHome.tsx, StoreDetail.tsx, pricing.recommendedHours", "시연 1"],
    ["FR-03", "대행 요청 작성", "UC-03", "C-12, C-14, C-18", "API-07", "UI-04", "RequestForm.tsx, createRequest, pricing.ts", "단위 테스트, 시연 2"],
    ["FR-04", "목록·필터·수락", "UC-09", "C-02, C-12", "API-05, 08", "UI-08", "AgentHome.tsx, acceptRequest", "통합 테스트(동시 수락), 시연 3"],
    ["FR-05", "매칭·상태 관리", "UC-04, 09", "C-12, C-18", "API-06, 08", "UI-05, 08", "MatchingStatus.tsx, stateMachine.ts", "단위 테스트, 시연 3"],
    ["FR-06", "대기 현황·예상시각", "UC-04, 11", "C-13, C-15", "API-06, 10", "UI-06, 09", "LiveQueue.tsx, AgentTask.tsx, updateQueue", "단위 테스트, 시연 5"],
    ["FR-07", "도착·합류·완료 인증", "UC-05, 10, 12, 17", "C-13, C-18", "API-09, 11, 12, 19", "UI-06, 07, 09", "arrive, markReady, confirmComplete, failRequest", "단위 테스트, 시연 4·6·7"],
    ["FR-08", "결제·정산 상태", "UC-13", "C-14", "API-05, 12, 18", "UI-07, 10", "Completion.tsx, Settlement.tsx, paymentEffect, runSettlement", "단위 테스트, 시연 7·8"],
    ["FR-09", "알림·취소·리뷰·신고", "UC-06~08", "C-15, C-16", "API-06, 13~15", "UI-05~07", "Toaster.tsx, /api/events, cancelRequest, submitReview, reportRequest", "단위 테스트, 시연 8·10"],
    ["FR-10", "공동 대리구매 (확장)", "UC-18", "C-01", "—", "UI-12", "GroupBuy.tsx (정적 콘셉트)", "화면 확인"],
    ["FR-11", "AI 대기 예측 (확장)", "—", "E-04", "—", "UI-04, 06 (Mock 값)", "미구현 (대행자 수동 갱신)", "—"],
    ["FR-12", "관리자 대시보드", "UC-14~16", "C-03, C-17", "API-05, 16, 17", "UI-11", "AdminDashboard.tsx (#/admin/login), resolveDispute, setUserStatus", "통합 테스트(권한), 시연 9·10"],
], [1.3, 2.4, 1.6, 2, 1.9, 1.7, 3.6, 2.1], 7)
table(["비기능 요구사항", "설계 대응 (v0.2 구현)", "Prototype 검증"], [
    ["LR-01 상태 일관성", "변경 시 서버가 저장 후 SSE 로 모든 접속자에게 같은 스냅샷 전송 (API-06). local 모드는 storage 이벤트", "서로 다른 기기·탭 동시 시연 — 새로고침 없이 반영 확인"],
    ["LR-02 응답성", "낙관적 반영으로 입력 즉시 표시, 서버 확정 후 SSE 전송", "탭·기기 간 즉시 반영 확인"],
    ["LR-03 데이터 무결성", "도메인 코어 전이 규칙 + 서버 순차 처리 + matches.request_id UNIQUE · CHECK 제약 + 동작 1건 = 트랜잭션", "단위 테스트(역방향 거부) · 통합 테스트(동시 수락 1명만 성공) · SQLite 제약 테스트"],
    ["LR-04 개인정보 보호", "관리자 외에는 다른 사용자 연락처(로그인 ID)를 스냅샷에서 제거 (viewFor). 실명·전화번호 수집 안 함", "통합 테스트, 대행자 화면에 연락처 미노출"],
    ["LR-05 신뢰·안전", "동작별 권한 규칙(역할 + 본인 확인), 비밀번호 scrypt 해시, 로그인 실패 제한, 이용 정지 즉시 반영, 관리자 분쟁 처리", "통합 테스트(다른 사람 행세 403, 정지 후 차단), 시연 10"],
    ["PR-06 Mock 표기", "외부 연동 미연동 — 화면별 Mock 배지", "화면 확인"],
    ["PR-07 매장 정책", "Store.queue_policy 검사 (C-11, C-12)", "대행 불가 매장(한남 명품 브랜드 팝업) 요청 거부"],
    ["PR-08 ID 일관성", "FR·UI·상태명 공통 사용", "화면 우측 하단 UI·FR 표기"],
], [3.6, 6.8, 6.2], 8)

h("B. 구현 현황 — Prototype v0.2 ↔ 목표 시스템", 2)
table(["목표 시스템 요소", "v0.2 구현", "남은 이행 작업 (ER-05)"], [
    ["Backend API (C-10~C-19)", "구현 — Node.js http, /api/auth/* · /api/actions/:name · /api/events", "HTTPS 호스팅(사용자 테스트 서버), 필요 시 REST 경로 매핑"],
    ["Database (C-20)", "구현 — SQLite (node:sqlite), 스키마·제약·트랜잭션", "다중 서버·대규모 시 PostgreSQL 이전 (ER-06)"],
    ["실시간 채널", "구현 — SSE. local 모드는 storage 이벤트", "—"],
    ["인증·권한", "구현 — 아이디·비밀번호(scrypt), 세션 토큰, 초대 코드 가입, 동작별 권한", "본인인증·비밀번호 재설정 (SSRD A.I 인증 방식 확정 후)"],
    ["결제 PG", "Mock — payment_status 상태만 관리", "PG 승인·매입·취소 API 연동"],
    ["푸시 알림", "Mock — Notice + 화면 토스트 (앱이 열려 있을 때)", "웹 푸시 / 문자 제공사 연동"],
    ["위치 인증", "Mock — 도착 인증 버튼", "GPS 기반 자동 인증"],
    ["시간 초과 스케줄러", "미구현 — 시연 모드·관리자만 failRequest 실행", "서버 스케줄러 (FAILED 자동 처리, 주간 정산 배치)"],
    ["매장 관리", "시드 데이터 (가상 매장 + 성심당 본점, 대기 정보는 가정값)", "관리자 매장 등록·정책 관리 화면"],
    ["공개 시연", "운영 중 — Cloudflare Pages (local 모드)", "—"],
], [4.2, 6.4, 6], 8.5)

h("C. 미확정 항목 및 후속 작업", 2)
bullets([
    "SSRD A.I 미확정 항목(기술 스택 중 Backend·DB, 인증 방식, 수수료율·단가, 취소·분쟁 정책, 개인정보 처리, 대행자 인증, 결제 제공사, 실시간 갱신 주기)은 확정 시 3.1.1·3.5.3 갱신",
    "SSRD v0.4 (2026-11-07) 에 Prototype v0.2 결정 사항 반영 완료 — 단가 ₩10,000 (F-19), 대상 매장 기준·추천 시간 (F-18), 관리자 전용 주소 (F-20), 인증·권한·개인정보·모바일 웹 (F-13~F-17)",
    "3_Prototype/FEEDBACK.md F-05·F-06·F-08·F-09 (공동 대리구매 분담 규칙, 매칭 후 환불 범위, 통계 기간, 시안 수치) 정책 결정 후 SSRD·SSAD 반영",
    "UI/UX 시안 v4: Prototype v0.2 기준으로 화면 갱신 (매장·가격, 관리자 로그인 분리, 모바일 레이아웃)",
    "서버 스케줄러(시간 초과·정산), 매장 관리 화면, 외부 연동 — 목표 시스템 이행 작업 (Appendix B)",
])

doc.save(OUT)
print("saved", OUT)
