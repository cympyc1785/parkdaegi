"""박대기 SSAD 전체 빌드 (Windows · macOS · Linux 공통).

    python build.py                 # 다이어그램(png·svg) 렌더링 + docx 생성
    python build.py --docx-only     # 다이어그램은 그대로 두고 docx만 생성
    python build.py --diagrams-only # 다이어그램만 렌더링

PlantUML 찾는 순서:
  1) 환경 변수 PLANTUML_JAR (plantuml.jar 경로, java 필요)
  2) PATH의 plantuml 명령 (brew / winget / choco 설치)
  3) 이 폴더의 plantuml.jar (java 필요)
"""
import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DIAGRAMS = HERE / "diagrams"


def plantuml_cmd():
    jar = os.environ.get("PLANTUML_JAR") or (str(HERE / "plantuml.jar") if (HERE / "plantuml.jar").exists() else None)
    exe = shutil.which("plantuml")
    if os.environ.get("PLANTUML_JAR") or (not exe and jar):
        java = shutil.which("java")
        if not java:
            sys.exit("[build] java를 찾을 수 없습니다. Java(JRE 11+)를 설치하거나 PlantUML을 패키지 관리자로 설치하세요.")
        return [java, "-Djava.awt.headless=true", "-jar", jar]
    if exe:
        return [exe]
    sys.exit(
        "[build] PlantUML을 찾을 수 없습니다.\n"
        "  macOS:   brew install plantuml\n"
        "  Windows: winget install PlantUML.PlantUML  (또는 choco install plantuml)\n"
        "  또는 plantuml.jar를 이 폴더에 두거나 PLANTUML_JAR 환경 변수로 지정"
    )


def default_font():
    if sys.platform == "win32":
        return "Malgun Gothic"
    if sys.platform == "darwin":
        return "Apple SD Gothic Neo"
    return "Noto Sans CJK KR"  # Linux: fonts-noto-cjk 패키지


def render_diagrams():
    # _style.iuml 같은 include 파일은 제외하고 번호로 시작하는 원본만
    sources = sorted(p.name for p in DIAGRAMS.glob("[0-9]*.puml"))
    if not sources:
        sys.exit("[build] diagrams/*.puml 없음")
    base = plantuml_cmd()
    env = dict(os.environ, JAVA_TOOL_OPTIONS=(os.environ.get("JAVA_TOOL_OPTIONS", "") + " -Dfile.encoding=UTF-8").strip())
    # 한글 글꼴 (diagrams/_style.iuml 이 PLANTUML_FONT 를 읽음). 직접 지정한 값이 있으면 그대로 사용
    if not env.get("PLANTUML_FONT"):
        env["PLANTUML_FONT"] = default_font()
    print(f"[build] 다이어그램 글꼴: {env['PLANTUML_FONT']}")
    for fmt in ("png", "svg"):
        print(f"[build] {fmt} 렌더링 ({len(sources)}개) ...")
        cmd = base + ["-charset", "UTF-8", f"-t{fmt}", "-o", fmt, *sources]
        r = subprocess.run(cmd, cwd=DIAGRAMS, env=env)
        if r.returncode != 0:
            sys.exit(f"[build] PlantUML 실패 (종료 코드 {r.returncode})")


def build_docx():
    print("[build] docx 생성 ...")
    r = subprocess.run([sys.executable, str(HERE / "build_ssad.py")], cwd=HERE)
    if r.returncode != 0:
        sys.exit("[build] build_ssad.py 실패 — `pip install -r requirements.txt` 를 했는지 확인하세요.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="박대기 SSAD 빌드")
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--docx-only", action="store_true")
    g.add_argument("--diagrams-only", action="store_true")
    a = ap.parse_args()
    if not a.docx_only:
        render_diagrams()
    if not a.diagrams_only:
        build_docx()
    print("[build] 완료")
