# 박대기 SSAD

- `박대기_SSAD_v0.2.docx` — 아키텍처 설계서 (Prototype v0.2 구현 기준: Backend API·SQLite·SSE·인증, Cloudflare Pages 배포)
- `박대기_SSAD_v0.1.docx` — 이전 버전 (11/02, Backend·DB 가 '제안' 단계일 때)
- `diagrams/*.puml` — PlantUML 원본 13종, `diagrams/png`, `diagrams/svg` — 렌더링 결과
- `build.py` — 전체 빌드 (다이어그램 렌더링 + docx 생성, Windows·macOS 공통)
- `build_ssad.py` — docx 생성 스크립트

## 다시 생성하기
설치 방법(PlantUML, Python 가상환경)은 상위 폴더 `README.md`의 "4. SSAD 다이어그램·문서 다시 만들기"를 참고하세요. 한글 글꼴은 `build.py`가 OS별로 골라 `PLANTUML_FONT`로 넘깁니다 (Windows: Malgun Gothic, macOS: Apple SD Gothic Neo).
```bash
cd 4_SSAD
# 최초 1회 — macOS: python3 -m venv .venv && source .venv/bin/activate
#           Windows: py -m venv .venv ; .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python build.py                 # 다이어그램 png·svg + docx
python build.py --docx-only     # docx만
```
Word에서 연 뒤 목차 영역을 우클릭 → **필드 업데이트(F9)** 하면 목차가 채워집니다.

| 파일 | SSAD 절 |
|---|---|
| 01_component | 2.1 컴포넌트 다이어그램 |
| 02_usecase | 2.2 유스케이스 |
| 03~05_seq_* | 2.2 시퀀스 (요청→매칭 / 대기→완료 / 신고→분쟁) |
| 06~07_state_* | 2.2 상태 (요청 / 결제) |
| 08_activity_service | 2.3 업무 흐름 |
| 09_layered | 3.1 계층 구조 |
| 10_erd | 3.2 ERD |
| 11_class | 3.4 클래스 다이어그램 |
| 12~13_deploy_* | 3.5 배포 구성 (목표 / Prototype) |
