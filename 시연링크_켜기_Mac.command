#!/bin/bash
# 박대기 임시 시연 링크 켜기 (macOS) — 더블클릭하세요. 창을 닫거나 Ctrl+C 를 누르면 링크가 꺼집니다.
# 고정 주소는 https://parkdaegi.pages.dev (서버 실행 불필요)
cd "$(dirname "$0")/3_Prototype" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then echo "[!] Node.js 가 없습니다: https://nodejs.org (또는 brew install node)"; read -n1; exit 1; fi
if ! command -v cloudflared >/dev/null; then echo "[i] cloudflared 설치 (최초 1회)"; brew install cloudflared || { echo "[!] 설치 실패"; read -n1; exit 1; }; fi
npm run share
echo "링크가 종료되었습니다. 아무 키나 누르세요."; read -n1
