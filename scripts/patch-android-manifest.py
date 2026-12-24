#!/usr/bin/env python3
"""npx cap add android 가 만든 안드로이드 프로젝트를 파크게임에 맞게 보정한다.

1) AndroidManifest.xml 에 인터넷 권한(INTERNET)을 중복 없이 추가
   (4인 1조 랜덤 매칭 · 전국 랭킹전의 Supabase REST 호출용 — 위치 권한은 쓰지 않습니다)
2) 런처 이름(app_name)이 '파크게임' 4자인지 확인하고 다르면 고친다.
   (config 의 appName 과 strings.xml 을 동일하게 유지)

사용법: python3 scripts/patch-android-manifest.py
"""
import re
import sys
from pathlib import Path

APP_NAME = "파크게임"
PERMISSIONS = ["android.permission.INTERNET"]
DEFAULT_MANIFEST = "android/app/src/main/AndroidManifest.xml"
DEFAULT_STRINGS = "android/app/src/main/res/values/strings.xml"


def patch_manifest(manifest_path: Path) -> None:
    text = manifest_path.read_text(encoding="utf-8")
    missing = [p for p in PERMISSIONS if f'android:name="{p}"' not in text]
    if missing:
        block = "".join(f'    <uses-permission android:name="{p}" />\n' for p in missing) + "\n"
        m = re.search(r"^[ \t]*<application\b", text, re.M)
        if not m:
            raise SystemExit("AndroidManifest.xml 에 <application> 태그가 없습니다.")
        text = text[: m.start()] + block + text[m.start() :]
        manifest_path.write_text(text, encoding="utf-8")
        print("[manifest] 추가됨: " + ", ".join(missing))
    else:
        print("[manifest] INTERNET 권한 이미 있음")
    for token in PERMISSIONS:
        count = text.count(f'android:name="{token}"')
        if count != 1:
            raise SystemExit(f"권한 선언이 정확히 1회가 아닙니다: {token} ({count}회)")
    # 런처 라벨 확인
    if 'android:label="@string/app_name"' not in text and f'android:label="{APP_NAME}"' not in text:
        print("[manifest] 경고: android:label 이 @string/app_name 이 아닙니다 — 확인 필요")
    else:
        print(f"[manifest] 런처 라벨 OK (@string/app_name = {APP_NAME})")


def patch_strings(strings_path: Path) -> None:
    if not strings_path.exists():
        print("[strings] strings.xml 없음 — 건너뜀")
        return
    text = strings_path.read_text(encoding="utf-8")
    m = re.search(r'<string name="app_name">([^<]*)</string>', text)
    if m and m.group(1) == APP_NAME:
        print(f"[strings] app_name = {APP_NAME} (OK)")
        return
    if m:
        text = text[: m.start(1)] + APP_NAME + text[m.end(1) :]
    else:
        text = text.replace("</resources>", f'    <string name="app_name">{APP_NAME}</string>\n</resources>')
    strings_path.write_text(text, encoding="utf-8")
    print(f"[strings] app_name → {APP_NAME} 로 수정")


def main() -> None:
    manifest = Path(sys.argv[1] if len(sys.argv) > 1 else DEFAULT_MANIFEST)
    strings = Path(sys.argv[2] if len(sys.argv) > 2 else DEFAULT_STRINGS)
    if not manifest.exists():
        raise SystemExit(f"파일을 찾을 수 없습니다: {manifest} (먼저 npx cap add android 를 실행하세요)")
    patch_manifest(manifest)
    patch_strings(strings)


if __name__ == "__main__":
    main()
