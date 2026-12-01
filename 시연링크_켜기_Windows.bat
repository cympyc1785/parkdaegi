@echo off
chcp 65001 >nul
title 박대기 시연 서버
rem ─────────────────────────────────────────────────────────────
rem  박대기 임시 시연 링크 켜기 (Windows) — 이 파일을 더블클릭하세요
rem  1) Node.js 확인  2) cloudflared 확인(없으면 설치)  3) npm run share
rem  창을 닫거나 Ctrl+C 를 누르면 링크가 꺼집니다. 켤 때마다 주소가 바뀝니다.
rem  고정 주소는 https://parkdaegi.pages.dev (서버 실행 불필요)
rem ─────────────────────────────────────────────────────────────
cd /d "%~dp0"
cd "3_Prototype" || (echo [!] 3_Prototype 폴더를 찾지 못했습니다. 이 파일을 박대기 폴더 안에 두세요. & pause & exit /b 1)

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [!] Node.js 가 설치되어 있지 않습니다.
  echo     https://nodejs.org 에서 LTS 버전을 설치한 뒤 이 파일을 다시 실행하세요.
  start "" https://nodejs.org
  pause
  exit /b 1
)

where cloudflared >nul 2>nul
if errorlevel 1 (
  echo.
  echo [i] 공개 주소용 도구 cloudflared 가 없어 설치합니다 ^(최초 1회^).
  echo     설치 중 약관 동의를 물으면 Y 를 입력하세요.
  winget install --id Cloudflare.cloudflared -e
  set "PATH=%PATH%;%ProgramFiles%\cloudflared;%ProgramFiles(x86)%\cloudflared;%LOCALAPPDATA%\Microsoft\WinGet\Links"
)
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo.
  echo [!] cloudflared 를 찾지 못했습니다. 이 창을 닫고 이 파일을 다시 실행해 보세요.
  echo     그래도 안 되면: https://github.com/cloudflare/cloudflared/releases 에서 windows-amd64.msi 설치
  pause
  exit /b 1
)

echo.
echo [i] 시연 링크를 준비합니다. 처음 실행이면 설치·빌드에 1~2분 걸립니다...
echo.
call npm run share
echo.
echo 링크가 종료되었습니다.
pause
