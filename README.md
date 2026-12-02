# 박대기 (ParkDaegi)

**검증된 대행자가 대신 줄을 서는 온디맨드 줄서기 대행 플랫폼**입니다. 「기업가정신과 기술창업」 수업의 팀 프로젝트 산출물로, 아이디어를 요구사항·설계·Prototype으로 구체화하고, 사용자 검증과 TIPS 과제 발표·IR·특허 제안까지 창업 단계에 맞춰 정리했습니다.

**팀 박대기:** 박보건(팀장) · 문정민 · 노태준 · 권주현

## 시연

**https://parkdaegi.pages.dev** — PC·휴대폰 브라우저에서 바로 체험할 수 있습니다. 관리자 화면은 `#/admin/login` 입니다.

## 산출물

| 폴더 / 파일 | 내용 |
|---|---|
| `1_SSRD/` | 요구사항 명세서 (최신 v0.5) |
| `2_UI_UX/` | UI/UX 디자인 시안 (v1 ~ v3) |
| `3_Prototype/` | Working Prototype — React + Vite + TypeScript + Node.js·SQLite 서버 → [README](3_Prototype/README.md) |
| `4_SSAD/` | 아키텍처 설계서 (v0.2) + PlantUML 다이어그램 → [README](4_SSAD/README.md) |
| `5_Demo_Video/` | 시연 영상, TIPS 과제 발표 영상 제작 도구 → [README](5_Demo_Video/README.md) |
| `6_IR/` | IR 발표 자료 PDF |
| `7_Patent/` | 특허 제안서 (발명내용설명서) PDF |
| [`UPDATE.md`](UPDATE.md) | 최종 Prototype 변경 사항 |
| [`설문_분석.md`](설문_분석.md) | 중간 Prototype 사용자 설문 분석 |
| [`수치_근거.md`](수치_근거.md) | 발표 자료 수치의 출처와 계산 |

## 빠른 실행

Node.js 22.13 이상이 필요합니다.

```bash
cd 3_Prototype
npm run dev     # → http://localhost:5173
```

다른 PC로 옮겨 실행하는 방법, 자주 생기는 문제, 문서·다이어그램 재생성, 검증 환경 버전은 **[details.md](details.md)** 를 보세요.
