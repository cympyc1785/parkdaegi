"""박대기 SSAD docx 생성 스크립트.

사용법 (python-docx 필요, Windows · macOS 공통):
    python build.py               # 다이어그램 렌더링 + 이 스크립트 실행
    python build_ssad.py          # docx만 생성 → 박대기_SSAD_v0.1.docx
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
OUT = HERE / "박대기_SSAD_v0.1.docx"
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
p("Version 0.1  |  2026. 11. 02", size=12, align=WD_ALIGN_PARAGRAPH.CENTER)
p("작성: [팀명 / 작성자명]", size=11, align=WD_ALIGN_PARAGRAPH.CENTER)
page_break()

h("Version Control (문서 이력)", 1)
table(["일자", "작성자", "변경 내용", "버전"], [
    ["2026-11-02", "[작성자명]", "SSRD v0.3 · Working Prototype v0.1 기반 초안 작성 (Prototype 역공학 + 목표 시스템 설계)", "0.1"],
    ["", "", "(설계 검토/인스펙션 후 갱신)", ""],
], [2.6, 2.6, 9.4, 1.6], 9)

h("Table of Contents (목차)", 1)
toc()
page_break()

# ───────────────────────── 1. Introduction ─────────────────────────
h("1. Introduction (개요)", 1)
h("1.1 Purpose of SSAD (문서 목적)", 2)
p("본 문서는 박대기 시스템의 아키텍처를 분석하고 설계를 기술한다. SSRD v0.3의 기능 요구사항(FR-01~FR-12), 인터페이스 요구사항(IR), 서비스 수준 요구사항(LR)이 어떤 컴포넌트·행위·데이터 구조로 구현되는지를 정의하며, Working Prototype(React + Vite + TypeScript)을 역공학하여 확정된 구조를 기반으로 작성되었다.")
p("설계 대상은 '목표 시스템'(Web Frontend ↔ Backend API ↔ Database ↔ 외부 연동)이다. Prototype은 목표 시스템의 Backend API·DB·외부 연동을 Mock으로 대체한 구현이며, 각 설계 요소의 Prototype 대응 관계를 함께 표기한다(Appendix B).")
h("1.2 Standards and Conventions (표기 규칙)", 2)
table(["항목", "규칙"], [
    ["다이어그램", "UML 2.x 표기, PlantUML로 작성 (원본: 4_SSAD/diagrams/*.puml, 그림: 4_SSAD/diagrams/png/*.png)"],
    ["요구사항 ID", "SSRD의 FR-xx(기능), IR-xx(인터페이스), LR-xx(서비스 수준), PR-xx(프로젝트), ER-xx(발전)를 그대로 사용"],
    ["화면 ID", "UI/UX 시안 v3의 UI-01~UI-12"],
    ["설계 ID", "C-xx: 내부 컴포넌트, E-xx: 외부 연동, UC-xx: 유스케이스, API-xx: 오퍼레이션"],
    ["상태명", "요청: REQUESTED, MATCHED, WAITING, READY, COMPLETED, CANCELLED, FAILED, DISPUTED / 결제: AUTHORIZED, CONFIRMED, REFUNDED, ON_HOLD (PR-08)"],
    ["확정 수준", "미확정 사항은 '제안', '가정', 'Mock'으로 표기 (SSRD A.I)"],
], [3, 13.6], 9)
h("1.3 References (참고 문서)", 2)
bullets([
    "박대기 SSRD v0.3 (2026-11-02)",
    "박대기 프로젝트 공통 컨텍스트 및 산출물 작성 기준서 (2026-11-02)",
    "박대기 UI/UX 디자인 시안 (Web) v3 — UI-01~UI-12 (2_UI_UX)",
    "박대기 Working Prototype v0.1 — 3_Prototype/README.md, 3_Prototype/FEEDBACK.md",
    "MBASE 산출물 샘플 — LCA_SSAD_v2.0 (목차 구조 준용)",
])

# ───────────────────────── 2. Architectural Analysis ─────────────────────────
h("2. Architectural Analysis (아키텍처 분석)", 1)
h("2.1 Component Model (컴포넌트 모델)", 2)
p("시스템은 역할별 Web Frontend, 기능 단위로 분리된 Backend API 서비스, 공통 도메인 코어, 단일 Database, 외부 연동으로 구성된다. 상태 전이 규칙과 가격 계산은 도메인 코어(C-18) 한 곳에 두어 모든 서비스가 같은 규칙을 사용한다(LR-03).")
figure("01_component", "컴포넌트 다이어그램")
table(["ID", "컴포넌트", "책임", "관련 요구사항", "Prototype 구현"], [
    ["C-01", "고객 웹", "매장 검색, 요청 작성, 매칭·대기 현황, 완료·리뷰·신고", "FR-02, 03, 05~07, 09, 10 / UI-01~07, 12", "src/screens/customer/*"],
    ["C-02", "대행자 웹", "요청 목록·수락, 도착·대기 갱신·합류·완료, 정산 조회", "FR-04~08 / UI-08~10", "src/screens/agent/*"],
    ["C-03", "관리자 웹", "거래 모니터링, StatusLog 조회, 분쟁 처리, 이용 정지", "FR-12 / UI-11", "src/screens/admin/*"],
    ["C-04", "공통 UI·세션", "역할별 접근 제어, 상태·결제 배지, 알림 수신", "FR-01, IR-02, IR-03", "App.tsx(RequireRole), components/*, data/session.ts"],
    ["C-10", "인증·사용자 서비스", "로그인, 역할 확인, 정지 계정 차단", "FR-01, FR-12", "data/session.ts (간이 로그인)"],
    ["C-11", "매장 서비스", "매장 목록·검색, 대기 정책(queue_policy)", "FR-02, PR-07", "seed.ts stores + CustomerHome 필터"],
    ["C-12", "요청·매칭 서비스", "요청 생성(검증·고정가·결제 승인), 수락(단일 매칭), 취소", "FR-03~05, FR-09", "actions.createRequest / acceptRequest / cancelRequest"],
    ["C-13", "대기 상태 서비스", "도착 인증, 순번·예상시각 갱신, 합류 준비, 양측 완료, 시간 초과", "FR-06, FR-07", "actions.arrive / updateQueue / markReady / confirmComplete / failRequest"],
    ["C-14", "결제·정산 서비스", "결제 상태 전이(승인→확정/환불/보류), 정산 지급", "FR-08", "actions.setPayment(내부) / runSettlement"],
    ["C-15", "알림 서비스", "상태 변경 알림 생성·전달", "FR-09, IR-08", "actions.notify + components/Toaster.tsx"],
    ["C-16", "리뷰·신고 서비스", "리뷰 등록(1회), 신고 → DISPUTED", "FR-09", "actions.submitReview / reportRequest"],
    ["C-17", "관리자 서비스", "분쟁 처리(확정/환불), 이용 정지·해제, 통계", "FR-12, LR-05", "actions.resolveDispute / setUserStatus, AdminDashboard 집계"],
    ["C-18", "도메인 코어", "상태 전이 규칙, 결제 연동 규칙, 고정가 계산, 엔터티 타입", "FR-03, 05, 07, 08 / LR-03", "domain/stateMachine.ts, pricing.ts, types.ts"],
    ["C-20", "Database", "엔터티 영속화, 트랜잭션, 단일 매칭 보장(행 잠금)", "LR-01, LR-03", "data/store.ts (localStorage)"],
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
p("공통 컨텍스트 9장의 검증 시나리오(요청 → 수락 → 대기 → 합류 → 완료)를 세 개의 시퀀스로 나누어 기술한다.")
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
p("시스템은 5개 계층으로 구성된다. Prototype에서는 ②~⑤ 계층이 브라우저 안에서 실행되며, 도메인 계층(③)은 목표 시스템과 Prototype이 같은 코드를 공유할 수 있도록 프레임워크 독립적으로 작성되었다.")
figure("09_layered", "계층 구조 뷰 (목표 시스템 ↔ Prototype)")
h("3.1.1 주요 아키텍처 결정", 3)
table(["결정", "근거", "대안 / 비고"], [
    ["역할별 화면을 하나의 SPA로 구성하고 라우트·권한으로 분기", "공통 UI·상태 배지 재사용, 배포 단순화 (IR-01, IR-02)", "역할별 별도 앱 — 확장 시 검토"],
    ["상태 전이 규칙을 도메인 코어 한 곳에 정의", "상태 일관성·무결성 (LR-01, LR-03), 산출물 간 상태명 통일 (PR-08)", "서비스별 개별 구현 — 규칙 불일치 위험"],
    ["결제는 요청 시 승인, 완료 시 확정", "SSRD v0.2 결정. 취소·실패 시 승인 취소로 환불 단순화", "선결제 후 환불 — 기각"],
    ["단일 매칭은 DB 행 잠금으로 보장", "동시 수락 경쟁 방지 (LR-03)", "Prototype은 단일 스레드 + 상태 검사로 대체"],
    ["실시간 반영은 서버 푸시(WebSocket) 제안", "수 초 이내 반영 (LR-02). 갱신 주기 미확정", "폴링 — 구현 단순. Prototype은 storage 이벤트"],
    ["외부 연동은 어댑터 뒤에 두고 Mock 교체 가능하게", "PG·지도·푸시 제공사 미확정 (IR-06~08, ER-05)", "—"],
], [5.2, 6.4, 5], 8.5)

h("3.2 Object Model (객체 모델)", 2)
figure("10_erd", "엔터티 관계 다이어그램 (ERD)")
table(["엔터티", "설명", "주요 제약"], [
    ["User", "고객·대행자·관리자 계정. 대행자는 프로필(평점·수행 횟수·성공률·활동 지역) 보유", "status=SUSPENDED 이면 로그인·수락 차단"],
    ["Store", "대기가 발생하는 매장", "queue_policy=NOT_ALLOWED 매장은 요청 불가 (PR-07)"],
    ["QueueRequest", "대행 요청. 고정가 금액·대기 정보·양측 확인 여부 포함", "고객당 진행 중 요청 1건. status는 전이 규칙을 따름"],
    ["Match", "요청과 대행자의 연결", "request_id UNIQUE — 요청당 1명 (LR-03)"],
    ["StatusLog", "모든 상태 전이·갱신 이력", "추가만 가능 (수정·삭제 없음)"],
    ["Payment / PaymentHistory", "결제 상태와 변경 이력, 정산 지급 여부", "request_id UNIQUE, 결제 전이 규칙을 따름"],
    ["Review / Report", "리뷰(요청당 1건), 신고", "리뷰는 COMPLETED에서만, 신고는 COMPLETED → DISPUTED"],
    ["Notice", "사용자별 알림 (푸시 대체)", "Prototype: 최근 200건 보관"],
], [3.2, 7.4, 6], 8.5)

h("3.3 Operations Model (오퍼레이션 모델)", 2)
p("Backend API 오퍼레이션 목록이다(REST, 제안). 각 오퍼레이션은 Prototype의 도메인 함수와 1:1로 대응하므로, Prototype의 data 계층을 API 호출로 교체하면 목표 시스템으로 이행할 수 있다.")
table(["ID", "Method · Path", "설명 / 상태 전이", "컴포넌트", "FR", "Prototype 함수"], [
    ["API-01", "POST /auth/login", "로그인, 역할 확인, 정지 계정 거부", "C-10", "FR-01", "session.login"],
    ["API-02", "GET /stores?q&category&district", "매장 목록·검색", "C-11", "FR-02", "CustomerHome (필터)"],
    ["API-03", "POST /requests", "요청 생성 + 결제 승인 → REQUESTED · AUTHORIZED", "C-12, C-14", "FR-03", "createRequest"],
    ["API-04", "GET /requests?status=REQUESTED", "대행자 요청 목록·필터", "C-12", "FR-04", "AgentHome (목록)"],
    ["API-05", "POST /requests/{id}/accept", "수락 → MATCHED (중복 수락 409)", "C-12", "FR-04, 05", "acceptRequest"],
    ["API-06", "POST /requests/{id}/arrive", "도착 인증 → WAITING", "C-13", "FR-07", "arrive"],
    ["API-07", "PATCH /requests/{id}/queue", "순번·예상 입장시각 갱신 (상태 유지)", "C-13", "FR-06", "updateQueue"],
    ["API-08", "POST /requests/{id}/ready", "합류 준비 → READY", "C-13", "FR-07", "markReady"],
    ["API-09", "POST /requests/{id}/confirm", "완료 확인(역할별), 양측 확인 시 → COMPLETED · CONFIRMED", "C-13, C-14", "FR-07, 08", "confirmComplete"],
    ["API-10", "POST /requests/{id}/cancel", "취소 → CANCELLED · REFUNDED", "C-12", "FR-09", "cancelRequest"],
    ["API-11", "(스케줄러) 시간 초과 처리", "WAITING/READY → FAILED · REFUNDED", "C-13", "FR-07", "failRequest"],
    ["API-12", "GET /requests/{id} (+/logs)", "요청 상세, StatusLog, 결제 이력", "C-12, C-17", "FR-05, 12", "selectors.requestOf / logsOf"],
    ["API-13", "POST /requests/{id}/reviews", "리뷰 등록 (1회)", "C-16", "FR-09", "submitReview"],
    ["API-14", "POST /requests/{id}/reports", "신고 → DISPUTED · ON_HOLD", "C-16", "FR-09", "reportRequest"],
    ["API-15", "GET /agents/me/settlements", "정산 내역·통계 (CONFIRMED 기준)", "C-14", "FR-08", "selectors.agentStats"],
    ["API-16", "(배치) 주간 정산", "CONFIRMED 건 settled 처리", "C-14", "FR-08", "runSettlement"],
    ["API-17", "POST /admin/disputes/{id}/resolve", "분쟁 처리: ON_HOLD → CONFIRMED / REFUNDED", "C-17", "FR-12", "resolveDispute"],
    ["API-18", "PATCH /admin/users/{id}/status", "이용 정지·해제", "C-17", "FR-12", "setUserStatus"],
    ["API-19", "WSS /events", "상태 변경·알림 실시간 전달", "C-15", "FR-09, LR-01", "storage 이벤트 + Toaster"],
], [1.5, 4, 4.6, 1.8, 1.6, 3.1], 7.5)
p("오류 규칙(제안): 허용되지 않는 상태 전이 → 409 Conflict, 권한 없음(담당 대행자 아님 등) → 403, 입력 검증 실패 → 400. Prototype은 같은 경우 TransitionError / DomainError를 발생시키고 화면에 오류 토스트를 표시한다.", size=9)

h("3.4 Class Model (클래스 모델)", 2)
p("도메인 모델(엔터티·상태 열거형), 도메인 코어(상태 전이 규칙·가격), 서비스(유스케이스)로 구성된다. 서비스는 도메인 코어에만 의존하고 UI에 의존하지 않는다.")
figure("11_class", "클래스 다이어그램")

h("3.5 Configuration Model (배포 구성)", 2)
h("3.5.1 목표 시스템 배포 (제안)", 3)
figure("12_deploy_target", "목표 배포 다이어그램", Cm(15))
h("3.5.2 Prototype 배포 (현재)", 3)
figure("13_deploy_prototype", "Prototype 배포 다이어그램", Cm(15))
h("3.5.3 소프트웨어 구성", 3)
table(["구분", "구성 요소", "버전 / 값", "상태"], [
    ["Frontend", "React · React DOM", "18.3.1", "확정 (Prototype)"],
    ["Frontend", "React Router (HashRouter)", "6.28.0", "확정 (Prototype)"],
    ["Frontend", "TypeScript", "5.6.3", "확정 (Prototype)"],
    ["Build", "Vite · @vitejs/plugin-react", "5.4.11 · 4.3.4", "확정 (Prototype)"],
    ["Test", "Vitest", "2.1.8", "확정 (Prototype)"],
    ["Runtime", "Node.js · npm", "26.13.0 · 11.20.0", "개발 환경"],
    ["Backend", "Node.js + TypeScript API 서버", "—", "제안 (도메인 코드 재사용)"],
    ["DB", "PostgreSQL", "—", "제안"],
    ["실시간", "WebSocket (또는 폴링)", "갱신 주기 미확정", "제안 (SSRD A.I)"],
    ["외부", "결제 PG · 지도 · 푸시", "제공사 미확정", "Mock"],
    ["클라이언트", "데스크톱 브라우저 (Chrome·Edge·Safari 최신)", "기준 1440×900, 최소 폭 1280px", "확정 (IR-01)"],
], [2.4, 5.6, 4.4, 4.2], 8.5)
table(["설정", "Prototype 값", "설명"], [
    ["localStorage 키", "parkdaegi:db", "Mock DB (모든 탭 공유)"],
    ["sessionStorage 키", "parkdaegi:session", "탭별 로그인 세션"],
    ["Vite base", "./", "빌드 결과를 임의 경로의 정적 호스팅에 배포 가능"],
    ["가격 상수", "HOURLY_RATE=15000, FEE_RATE=0.1", "SSRD 가정값 (pricing.ts)"],
    ["실행 명령", "npm run dev / npm test / npm run build", "3_Prototype/README.md 참조"],
], [3.6, 5.6, 7.4], 8.5)

# ───────────────────────── 4. Common Definition Language ─────────────────────────
h("4. Common Definition Language (용어 정의)", 1)
p("SSRD v0.3 7장의 용어를 그대로 사용하며, 본 문서에서 추가로 사용하는 용어는 다음과 같다.")
table(["용어", "정의"], [
    ["목표 시스템", "Backend API·DB·외부 연동을 포함한 실제 서비스 구성 (본 문서의 설계 대상)"],
    ["Prototype", "목표 시스템의 Frontend와 도메인 규칙을 구현하고 Backend·DB·외부 연동을 Mock으로 대체한 시연용 구현"],
    ["도메인 코어", "상태 전이 규칙·결제 연동 규칙·고정가 계산을 담은 공통 모듈 (C-18)"],
    ["양측 완료 확인", "READY 상태에서 대행자 '입장 완료 처리'와 고객 '합류·완료 확인'이 모두 이루어진 상태. 이때 COMPLETED로 전이"],
    ["dispute_resolution", "분쟁 처리 결과(CONFIRMED 또는 REFUNDED). 요청 상태는 DISPUTED로 유지"],
    ["행 잠금", "동시에 같은 요청을 수락하지 못하도록 DB에서 해당 요청 행을 잠그는 것 (LR-03)"],
    ["storage 이벤트", "같은 브라우저의 다른 탭에서 localStorage가 바뀌면 발생하는 이벤트. Prototype의 실시간 동기화 수단"],
], [3.6, 13], 9)

# ───────────────────────── 5. Appendix ─────────────────────────
h("5. Appendix (부록)", 1)
h("A. 요구사항 추적표 (Traceability)", 2)
p("SSRD의 각 요구사항이 어떤 유스케이스·컴포넌트·오퍼레이션·화면·코드에서 구현되고 어떻게 검증되는지의 대응 관계이다.")
table(["FR", "기능", "UC", "컴포넌트", "API", "화면", "Prototype 코드", "검증"], [
    ["FR-01", "로그인·역할 구분", "UC-01", "C-04, C-10", "API-01", "UI-01", "Login.tsx, session.ts, App.tsx", "시연 1"],
    ["FR-02", "매장 검색·선택", "UC-02", "C-01, C-11", "API-02", "UI-02, 03", "CustomerHome.tsx, StoreDetail.tsx", "시연 1"],
    ["FR-03", "대행 요청 작성", "UC-03", "C-12, C-14, C-18", "API-03", "UI-04", "RequestForm.tsx, createRequest, pricing.ts", "단위 테스트, 시연 2"],
    ["FR-04", "목록·필터·수락", "UC-09", "C-02, C-12", "API-04, 05", "UI-08", "AgentHome.tsx, acceptRequest", "단위 테스트(중복 수락), 시연 3"],
    ["FR-05", "매칭·상태 관리", "UC-04, 09", "C-12, C-18", "API-05, 12", "UI-05, 08", "MatchingStatus.tsx, stateMachine.ts", "단위 테스트, 시연 3"],
    ["FR-06", "대기 현황·예상시각", "UC-04, 11", "C-13", "API-07", "UI-06, 09", "LiveQueue.tsx, AgentTask.tsx, updateQueue", "단위 테스트, 시연 5"],
    ["FR-07", "도착·합류·완료 인증", "UC-05, 10, 12, 17", "C-13, C-18", "API-06, 08, 09, 11", "UI-06, 07, 09", "arrive, markReady, confirmComplete, failRequest", "단위 테스트, 시연 4·6·7"],
    ["FR-08", "결제·정산 상태", "UC-13", "C-14", "API-09, 15, 16", "UI-07, 10", "Completion.tsx, Settlement.tsx, runSettlement", "단위 테스트, 시연 7·8"],
    ["FR-09", "알림·취소·리뷰·신고", "UC-06~08", "C-15, C-16", "API-10, 13, 14, 19", "UI-05~07", "Toaster.tsx, cancelRequest, submitReview, reportRequest", "단위 테스트, 시연 8·10"],
    ["FR-10", "공동 대리구매 (확장)", "UC-18", "C-01", "—", "UI-12", "GroupBuy.tsx (정적)", "화면 확인"],
    ["FR-11", "AI 대기 예측 (확장)", "—", "E-04", "—", "UI-04, 06 (Mock 값)", "미구현 (수동 갱신으로 대체)", "—"],
    ["FR-12", "관리자 대시보드", "UC-14~16", "C-03, C-17", "API-12, 17, 18", "UI-11", "AdminDashboard.tsx, resolveDispute, setUserStatus", "단위 테스트, 시연 9·10"],
], [1.3, 2.4, 1.6, 2, 1.9, 1.7, 3.6, 2.1], 7)
table(["비기능 요구사항", "설계 대응", "Prototype 검증"], [
    ["LR-01 상태 일관성", "상태 변경 시 서버 푸시(API-19), 모든 화면이 같은 요청 데이터 참조", "고객·대행자 탭 동시 시연 — 새로고침 없이 반영 확인"],
    ["LR-02 응답성", "WebSocket 푸시 (주기 미확정)", "탭 간 즉시 반영 (storage 이벤트)"],
    ["LR-03 데이터 무결성", "도메인 코어 전이 규칙 + Match.request_id UNIQUE + 행 잠금", "단위 테스트: 역방향 거부, 중복 수락 거부"],
    ["LR-04 개인정보 보호", "연락처는 매칭 기간·관리자에게만 표시", "대행자 화면에 연락처 미노출 (Mock 안내)"],
    ["LR-05 신뢰·안전", "관리자 분쟁 처리·이용 정지 (C-17)", "시연 10, 이용 정지 후 로그인 차단 확인"],
    ["PR-06 Mock 표기", "외부 연동 어댑터 분리", "화면별 Mock 배지"],
    ["PR-07 매장 정책", "Store.queue_policy 검사 (C-11, C-12)", "대행 불가 매장 요청 버튼 비활성"],
    ["PR-08 ID 일관성", "FR·UI·상태명 공통 사용", "화면 우측 하단 UI·FR 표기"],
], [3.6, 6.8, 6.2], 8)

h("B. Prototype ↔ 목표 시스템 대응표", 2)
table(["목표 시스템 요소", "Prototype 대체 구현", "이행 방법 (ER-05)"], [
    ["Backend API (C-10~C-17)", "src/domain/actions.ts 함수 (브라우저 내 실행)", "함수를 API 서버로 이동, data 계층을 HTTP 클라이언트로 교체"],
    ["Database (C-20)", "localStorage 'parkdaegi:db' (JSON)", "엔터티 타입(types.ts) 기준으로 테이블 생성"],
    ["인증", "이메일 + 아무 비밀번호, sessionStorage", "인증 방식 확정 후 토큰 기반 인증"],
    ["실시간 채널", "storage 이벤트 (같은 브라우저 탭 간)", "WebSocket / 폴링"],
    ["결제 PG", "payment_status 상태만 관리", "PG 승인·매입·취소 API 연동"],
    ["푸시 알림", "Notice + 화면 토스트", "푸시/문자 제공사 연동"],
    ["위치 인증", "도착 인증 버튼", "GPS 기반 자동 인증 (ER-05)"],
    ["시간 초과 스케줄러", "시연 패널 버튼", "서버 스케줄러"],
], [4.4, 6, 6.2], 8.5)

h("C. 미확정 항목 및 후속 작업", 2)
bullets([
    "SSRD A.I 미확정 항목(기술 스택 중 Backend·DB, 인증 방식, 수수료율·단가, 취소·분쟁 정책, 개인정보 처리, 대행자 인증, 결제 제공사, 실시간 갱신 주기)은 확정 시 3.1.1·3.5.3 갱신",
    "3_Prototype/FEEDBACK.md F-05~F-12 (공동 대리구매 분담 규칙, 매칭 후 환불 범위, 통계 기간 등) 검토 후 SSRD·SSAD 반영",
    "UI/UX 시안 v4: 시안 v3의 수치 불일치 3건 수정 (Prototype 시드 기준값과 일치시키기)",
])

doc.save(OUT)
print("saved", OUT)
