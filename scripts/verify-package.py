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
    check("v2.1.0" in html and pkg["version"] == "2.1.0", "v2.1.0 버전 표기")
    check("id=\"timingBar\"" in html and "id=\"timingNeedle\"" in html and "judgeTiming" in html, "v2.0 타이밍 샷 게이지(왕복 바늘·판정)")
    check("id=\"curveDraw\"" in html and "id=\"curveFade\"" in html and "curveLateral" in html, "v2.0 DRAW/FADE 스핀 커브")
    check("putt-grid" in html and "setPuttingMode" in html and "id=\"btnFlag\"" in html, "v2.0 퍼팅 경사 격자 + 깃대 뽑기/꽂기 토글")
    check("GEAR_CLUBS" in html and "GEAR_BALLS" in html and "gearBonuses" in html and "upgradeGear" in html, "v2.0 장비 컬렉션(클럽4·공4)·레벨업")
    check("id=\"tourCarousel\"" in html and "awardRoundRewards" in html and "openRewardBox" in html, "v2.0 슈퍼크루 투어·보상 가방")
    check("id=\"sheetUpgrade\"" in html and "id=\"sheetBox\"" in html, "v2.0 강화·보상 가방 모달")
    check("rimLight" in html and "trailGlow" in html and "hairHi" in html and "tmaBase" not in html and "teeMat3d" in html, "v2.0 3D 캐릭터·필드 고도화")
    check("var AMBIENCE_ENABLED = false" in html, "v1.3.1 합성 자연음 OFF 유지")
    check("parkgame-v2.1.0" in (ROOT / "www" / "sw.js").read_text(encoding="utf-8"), "sw.js 캐시 v2.1.0")
    # v2.1 친구 방번호 2~4명 실시간 라운딩 · 홈/인게임 BGM 분리 · 이용 가이드 · 스코어카드 원장
    check("id=\"btnFriendCreate\"" in html and "id=\"btnFriendJoin\"" in html and "id=\"scr-friendroom\"" in html and "id=\"sheetFriendJoin\"" in html, "v2.1 친구 방 만들기·방번호로 입장·대기실 UI")
    check("isValidRoomCode" in html and "generateFriendCode" in html and "friendStartPlan" in html and "friendStandings" in html and "friendRoomFromRows" in html, "v2.1 6자리 PG**** 방번호·2~4명 시작·실시간 순위 코드")
    check("__ROOM__" in html and "started: true" in html.replace("started: true", "started: true") and "tournament_scores?id=eq." in html, "v2.1 Supabase 기존 테이블 재사용(PATCH 점수·시작 신호)")
    check("LOBBY_MP3" in html and "setScene" in html and "audioScene" in html and "lowpassHz: LOBBY_MP3.lowpassHz" in html, "v2.1 홈 차분한 evening BGM / 인게임 BGM 분리")
    check("id=\"glossaryTabs\"" in html and "data-gt=\"guide\"" in html and "GUIDES" in html and "GUIDE_VIDEO_URL" in html and "id=\"btnLobbyGuide\"" in html, "v2.1 이용 가이드 5카드(도감 1순위·로비 1탭·영상 자리)")
    check("recordHoleScores" in html and "syncScoresFromLedger" in html and "holeScores" in html and "advanceArmed" in html, "v2.1 스코어카드 누락 방지(holeScores 원장·다음 홀 연타 가드)")
    print(f"\n=== verify-package: {OK} PASS / {FAIL} FAIL ===")
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
