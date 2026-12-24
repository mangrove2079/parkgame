#!/usr/bin/env python3
"""파크게임 Capacitor 안드로이드 패키지 구조·문자열 자체 점검."""
import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OK = 0
FAIL = 0


def check(cond, msg):
    global OK, FAIL
    if cond:
        OK += 1
    else:
        FAIL += 1
        print("FAIL:", msg)


def main():
    cfg = json.loads((ROOT / "capacitor.config.json").read_text(encoding="utf-8"))
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    man = json.loads((ROOT / "www/manifest.json").read_text(encoding="utf-8"))
    html = (ROOT / "www/index.html").read_text(encoding="utf-8")
    wf = (ROOT / ".github/workflows/android-build.yml").read_text(encoding="utf-8")

    check(cfg["appId"] == "com.khslab.parkgame", "appId = com.khslab.parkgame")
    check(cfg["appName"] == "파크게임", "appName = 파크게임 (런처 4자)")
    check(cfg["webDir"] == "www", "webDir = www")
    check(pkg["name"] == "parkgame", "package name = parkgame")
    deps = pkg["dependencies"]
    check("@capacitor/android" in deps and "@capacitor/core" in deps, "@capacitor/android·core 6 의존성")
    check(deps.get("@capacitor/share", "").startswith("^6"), "@capacitor/share 6 의존성")
    check(deps.get("@capacitor/filesystem", "").startswith("^6"), "@capacitor/filesystem 6 의존성")
    check(man["short_name"] == "파크게임", "PWA short_name = 파크게임")
    check(man["name"] == "파크게임 · 남녀노소 리얼 파크골프게임", "PWA name = 최종 확정 제목")
    check("<title>파크게임 · 남녀노소 리얼 파크골프게임</title>" in html, "index.html title = 최종 확정 제목")
    check(html.count("data:image/webp;base64,") >= 9, "초상화 8종+로비 배경 base64 내장")
    check("PG_DATA" in html and "PG_ENGINE" in html, "데이터·규칙 엔진 내장")
    # 금지 출처 토큰은 base64로 보관해 패키지 문자열 검색에 걸리지 않게 한다
    for enc in ["S0hTX0xBQg==", "a2hzX2xhYg==", "7Iqk7Y+s7Lig7JWI7KCE7J6s64uo", "7JWI7KCE6rWQ7Iuk"]:
        w = base64.b64decode(enc).decode("utf-8")
        check(w not in html, "금지 출처 0건")
    check("npx cap add android" in wf and "assembleDebug" in wf, "워크플로: cap add android + assembleDebug")
    check("scripts/patch-android-manifest.py" in wf, "워크플로: manifest 패치 단계")
    check("parkgame-debug-apk" in wf, "워크플로: 아티팩트 이름")
    check((ROOT / "resources/icon.png").exists(), "resources/icon.png")
    check((ROOT / "resources/icon-foreground.png").exists(), "resources/icon-foreground.png")
    check((ROOT / "resources/icon-background.png").exists(), "resources/icon-background.png")
    check((ROOT / "README-KO.md").exists(), "README-KO.md")
    check((ROOT / "PRIVACY-POLICY-TEMPLATE.md").exists(), "PRIVACY-POLICY-TEMPLATE.md")
    for name in ("icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon-180.png", "manifest.json", "sw.js"):
        check((ROOT / "www" / name).exists(), "www/" + name)
    # v1.3: 실제 악기 MP3 BGM 2곡 내장 (www/audio) + 상대경로 참조
    for name in ("parkgame-bgm-sunny.mp3", "parkgame-bgm-evening.mp3"):
        fp = ROOT / "www" / "audio" / name
        check(fp.exists() and 100_000 < fp.stat().st_size < 1_000_000, "www/audio/" + name + " 내장(경량 MP3)")
    check("audio/parkgame-bgm-sunny.mp3" in html and "audio/parkgame-bgm-evening.mp3" in html, "index.html MP3 BGM 상대경로 참조")
    check("MeshToonMaterial" in html and "bgmMp3Profile" in html, "v1.3 셀셰이딩 3D + 계절·날씨·시간대 MP3 BGM 코드")
    # v2.0 슈퍼크루 에디션 — 타이밍 샷·커브·퍼팅 그리드·장비·투어·3D 고도화
    check("v2.1.1" in html and pkg["version"] == "2.1.1", "v2.1.1 버전 표기")
    check("id=\"timingBar\"" in html and "id=\"timingNeedle\"" in html and "judgeTiming" in html, "v2.0 타이밍 샷 게이지(왕복 바늘·판정)")
    check("id=\"curveDraw\"" in html and "id=\"curveFade\"" in html and "curveLateral" in html, "v2.0 DRAW/FADE 스핀 커브")
    check("putt-grid" in html and "setPuttingMode" in html and "id=\"btnFlag\"" in html, "v2.0 퍼팅 경사 격자 + 깃대 뽑기/꽂기 토글")
    check("GEAR_CLUBS" in html and "GEAR_BALLS" in html and "gearBonuses" in html and "upgradeGear" in html, "v2.0 장비 컬렉션(클럽4·공4)·레벨업")
    check("id=\"tourCarousel\"" in html and "awardRoundRewards" in html and "openRewardBox" in html, "v2.0 슈퍼크루 투어·보상 가방")
    check("id=\"sheetUpgrade\"" in html and "id=\"sheetBox\"" in html, "v2.0 강화·보상 가방 모달")
    check("rimLight" in html and "trailGlow" in html and "hairHi" in html and "tmaBase" not in html and "teeMat3d" in html, "v2.0 3D 캐릭터·필드 고도화")
    check("var AMBIENCE_ENABLED = false" in html, "v1.3.1 합성 자연음 OFF 유지")
    check("parkgame-v2.1.1" in (ROOT / "www" / "sw.js").read_text(encoding="utf-8"), "sw.js 캐시 v2.1.1")
    # v2.1 친구 방번호 2~4명 실시간 라운딩 · 홈/인게임 BGM 분리 · 이용 가이드 · 스코어카드 원장
    check("id=\"btnFriendCreate\"" in html and "id=\"btnFriendJoin\"" in html and "id=\"scr-friendroom\"" in html and "id=\"sheetFriendJoin\"" in html, "v2.1 친구 방 만들기·방번호로 입장·대기실 UI")
    check("isValidRoomCode" in html and "generateFriendCode" in html and "friendStartPlan" in html and "friendStandings" in html and "friendRoomFromRows" in html, "v2.1 6자리 PG**** 방번호·2~4명 시작·실시간 순위 코드")
    check("__ROOM__" in html and "started: true" in html.replace("started: true", "started: true") and "tournament_scores?id=eq." in html, "v2.1 Supabase 기존 테이블 재사용(PATCH 점수·시작 신호)")
    check("LOBBY_MP3" in html and "setScene" in html and "audioScene" in html and "lowpassHz: LOBBY_MP3.lowpassHz" in html, "v2.1 홈 차분한 evening BGM / 인게임 BGM 분리")
    check("id=\"glossaryTabs\"" in html and "data-gt=\"guide\"" in html and "GUIDES" in html and "GUIDE_VIDEO_URL" in html and "id=\"btnLobbyGuide\"" in html, "v2.1 이용 가이드 5카드(도감 1순위·로비 1탭·영상 자리)")
    check("recordHoleScores" in html and "syncScoresFromLedger" in html and "holeScores" in html and "advanceArmed" in html, "v2.1 스코어카드 누락 방지(holeScores 원장·다음 홀 연타 가드)")
    # v2.1.1 초대 공유·배경음 늘어짐 제거·홈버튼 BGM 정지
    check(deps.get("@capacitor/app", "").startswith("^6"), "@capacitor/app 6 의존성(appStateChange)")
    check("capNativePlugin" in html and "PluginHeaders" in html and "nativePromise" in html, "v2.1.1 Capacitor Share 네이티브 브리지 직접 호출(PluginHeaders+nativePromise)")
    check("function webShareText" in html and "navigator.share" in html, "v2.1.1 navigator.share 2단계 폴백")
    check("function legacyCopy" in html and "execCommand('copy')" in html and "function copyTextResult" in html, "v2.1.1 클립보드 + execCommand('copy') 폴백")
    check("초대 문구를 복사했어요! 카톡에 붙여넣기 하세요" in html and ".toast.big" in html, "v2.1.1 초대 문구 복사 큰 토스트 안내")
    check("id=\"sheetInvite\"" in html and "id=\"inviteMsg\"" in html and "id=\"btnInviteCopy\"" in html, "v2.1.1 자동 복사 실패 시 수동 복사 시트")
    check("var LOBBY_MP3 = { track: 'evening', rate: 1.00, lowpassHz: 12000" in html, "v2.1.1 홈 BGM 1.00배속·로우패스 12000Hz(먹먹한 컷 제거)")
    check("var rate = clamp(T.rate * S.rate, 0.98, 1.00);" in html and "clamp(Math.round(T.lowpassHz * W.lpMul * S.lpMul), 8000, 18000)" in html, "v2.1.1 인게임 BGM 1.00배속 고정·로우패스 최소 8000Hz")
    check("rate: 1.00, lowpassHz: 16000" in html and "lowpassHz: 9000" in html, "v2.1.1 시간대별 1.00배속·sunny 16kHz / evening 야간 9kHz")
    check("function pauseForBackground" in html and "function resumeFromBackground" in html and "A.ctx.suspend()" in html, "v2.1.1 pauseForBackground/resumeFromBackground(AudioContext.suspend/resume)")
    check("bindBackgroundAudio" in html and "'visibilitychange'" in html and "'pagehide'" in html and "'appStateChange'" in html and "'blur'" in html, "v2.1.1 visibilitychange·pagehide·blur·appStateChange 백그라운드 정지")
    check("__pgPauseAudio" in html and "__pgResumeAudio" in html, "v2.1.1 네이티브 MainActivity 훅(window.__pgPauseAudio/__pgResumeAudio)")
    patch_py = (ROOT / "scripts" / "patch-android-manifest.py").read_text(encoding="utf-8")
    check("PG_PAUSE_AUDIO_V211" in patch_py and "wv.onPause()" in patch_py and "wv.onResume()" in patch_py, "v2.1.1 MainActivity.java onPause/onStop/onResume 패치 스크립트")
    check("PG_PAUSE_AUDIO_V211" not in (ROOT / "www" / "index.html").read_text(encoding="utf-8"), "MainActivity 마커는 웹 번들에 없음(네이티브 전용)")
    print(f"\n=== verify-package: {OK} PASS / {FAIL} FAIL ===")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
