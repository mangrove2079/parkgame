#!/usr/bin/env python3
"""npx cap add android 가 만든 안드로이드 프로젝트를 파크게임에 맞게 보정한다.

1) AndroidManifest.xml 에 인터넷 권한(INTERNET)을 중복 없이 추가
   (4인 1조 랜덤 매칭 · 전국 랭킹전 · 친구 방 Supabase REST 호출용 — 위치 권한은 쓰지 않습니다)
2) 런처 이름(app_name)이 '파크게임' 4자인지 확인하고 다르면 고친다.
   (config 의 appName 과 strings.xml 을 동일하게 유지)
3) (v2.1.1) MainActivity.java 에 홈버튼·백그라운드 BGM 정지 훅을 추가한다.
   - onPause/onStop: WebView 에서 window.__pgPauseAudio() 실행 → AudioContext.suspend()
   - onResume: WebView.onResume() + window.__pgResumeAudio()
   - android/ 는 CI 가 매 빌드마다 새로 만들기 때문에 커밋된 자바 파일이 아니라 이 스크립트로 패치한다.
4) (v2.1.1) capacitor.plugins.json 에 Share · App 플러그인이 등록됐는지 확인(없으면 추가).

사용법: python3 scripts/patch-android-manifest.py
"""
import json
import re
import sys
from pathlib import Path

APP_NAME = "파크게임"
PERMISSIONS = ["android.permission.INTERNET"]
DEFAULT_MANIFEST = "android/app/src/main/AndroidManifest.xml"
DEFAULT_STRINGS = "android/app/src/main/res/values/strings.xml"
MAIN_ACTIVITY_DIR = "android/app/src/main/java"
PLUGINS_JSON = "android/app/src/main/assets/capacitor.plugins.json"
REQUIRED_PLUGINS = [
    ("@capacitor/share", "com.capacitorjs.plugins.share.SharePlugin"),
    ("@capacitor/app", "com.capacitorjs.plugins.app.AppPlugin"),
]

PG_MARKER = "PG_PAUSE_AUDIO_V211"
MAIN_ACTIVITY_BODY = """package {package};

import android.webkit.ValueCallback;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    // {marker}: 홈버튼·백그라운드 전환 시 웹 배경음악(BGM) 즉시 정지
    private void pgPauseAudio() {{
        try {{
            if (this.bridge == null) return;
            final WebView wv = this.bridge.getWebView();
            if (wv == null) return;
            wv.evaluateJavascript("(function(){{try{{if(window.__pgPauseAudio)window.__pgPauseAudio();}}catch(e){{}}}})();", new ValueCallback<String>() {{
                @Override
                public void onReceiveValue(String value) {{
                    try {{ wv.onPause(); }} catch (Exception e) {{}}
                }}
            }});
        }} catch (Exception e) {{}}
    }}

    private void pgResumeAudio() {{
        try {{
            if (this.bridge == null) return;
            final WebView wv = this.bridge.getWebView();
            if (wv == null) return;
            wv.onResume();
            wv.evaluateJavascript("(function(){{try{{if(window.__pgResumeAudio)window.__pgResumeAudio();}}catch(e){{}}}})();", null);
        }} catch (Exception e) {{}}
    }}

    @Override
    public void onPause() {{
        pgPauseAudio();
        super.onPause();
    }}

    @Override
    public void onStop() {{
        pgPauseAudio();
        super.onStop();
    }}

    @Override
    public void onResume() {{
        super.onResume();
        pgResumeAudio();
    }}
}}
"""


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


def find_main_activity(root: Path) -> Path:
    direct = root / MAIN_ACTIVITY_DIR / "com/khslab/parkgame/MainActivity.java"
    if direct.exists():
        return direct
    hits = sorted((root / MAIN_ACTIVITY_DIR).glob("**/MainActivity.java"))
    if not hits:
        raise SystemExit(f"MainActivity.java 를 찾을 수 없습니다: {root / MAIN_ACTIVITY_DIR}")
    return hits[0]


def patch_main_activity(root: Path) -> None:
    fp = find_main_activity(root)
    text = fp.read_text(encoding="utf-8")
    if PG_MARKER in text:
        print(f"[MainActivity] {fp.name}: v2.1.1 BGM 정지 훅 이미 적용됨 (OK)")
        return
    m = re.search(r"^\s*package\s+([A-Za-z0-9_.]+)\s*;", text, re.M)
    if m:
        package = m.group(1)
    else:
        package = "com.khslab.parkgame"
    body = MAIN_ACTIVITY_BODY.format(package=package, marker=PG_MARKER)
    fp.write_text(body, encoding="utf-8")
    print(f"[MainActivity] {fp}: onPause/onStop/onResume BGM 정지 훅 추가 (package {package})")


def patch_plugins_json(root: Path) -> None:
    fp = root / PLUGINS_JSON
    if not fp.exists():
        print(f"[plugins] {PLUGINS_JSON} 없음 — cap sync 이후 확인 필요")
        return
    try:
        rows = json.loads(fp.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        print(f"[plugins] 경고: {PLUGINS_JSON} 파싱 실패 ({exc})")
        return
    pkgs = {r.get("pkg") for r in rows if isinstance(r, dict)}
    changed = False
    for pkg, classpath in REQUIRED_PLUGINS:
        if pkg not in pkgs:
            rows.append({"pkg": pkg, "classpath": classpath})
            changed = True
            print(f"[plugins] 누락 플러그인 추가: {pkg}")
    if changed:
        fp.write_text(json.dumps(rows, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
    else:
        print("[plugins] Share · App 플러그인 등록 OK (" + ", ".join(sorted(pkgs)) + ")")
    pkgs = {r.get("pkg") for r in rows if isinstance(r, dict)}
    for pkg, _ in REQUIRED_PLUGINS:
        if pkg not in pkgs:
            raise SystemExit(f"필수 플러그인이 capacitor.plugins.json 에 없습니다: {pkg}")


def main() -> None:
    manifest = Path(sys.argv[1] if len(sys.argv) > 1 else DEFAULT_MANIFEST)
    strings = Path(sys.argv[2] if len(sys.argv) > 2 else DEFAULT_STRINGS)
    if not manifest.exists():
        raise SystemExit(f"파일을 찾을 수 없습니다: {manifest} (먼저 npx cap add android 를 실행하세요)")
    root = Path.cwd()
    if not manifest.is_absolute():
        # manifest: android/app/src/main/AndroidManifest.xml → 프로젝트 루트
        root = manifest.resolve().parents[4]
    patch_manifest(manifest)
    patch_strings(strings)
    patch_main_activity(root)
    patch_plugins_json(root)


if __name__ == "__main__":
    main()
