/* ============================================================
   파크게임 · 리얼 파크골프 — 규칙 엔진 (engine.js)
   순수 함수 모음: 벌타/구제/오너/원구 우선/백카운트/커스터마이즈/
   매칭 AI 폴백/샷 평가. DOM·Three 없이 jsdom에서 그대로 검증합니다.
   ============================================================ */
(function (global) {
  'use strict';

  var D = global.PG_DATA || (typeof require === 'function' ? require('./data.js') : null);

  var PENALTY_STROKES = 2;          // 경기규칙 제8조: 모든 벌타는 2타
  var RELIEF_CLUBS = 2;
  var CLUB_MAX_LEN_CM = 86;         // 검정규정 제7조②: 성인 클럽 길이 86cm 이하
  var CLUB_LEN_M = 0.86;
  var RELIEF_RADIUS_M = RELIEF_CLUBS * CLUB_LEN_M; // 1.72m (2클럽 후방 반원)
  var GREEN_RADIUS_M = 4.2;         // 그린 지름 5m 정도 → 게임 표시 8.4m 원
  var SWEET_BAND = 0.035;           // 거리 마커(금색 존) ±3.5% = 완벽 스트레이트
  var MAX_ACC_DEG = 12;             // 정확도 실패 시 좌우 최대 편차 ±12°
  var AIM_MAX_RAD = 34 * Math.PI / 180;
  var HOLE_PLAY_RANGE = { 3: [40, 60], 4: [60, 100], 5: [100, 150] };
  // ── v1.1: 그린 뒤 OB 완충 · 숏게임 자동 모드 · 홀 타수 상한 ──
  var SHORT_GAME_DIST_M = 18;       // 남은 거리 ≤ 18m → 자동 퍼터/어프로치 모드
  var SHORT_GAME_MIN_MAX_M = 12;    // 숏게임 최대 사거리 하한
  var SHORT_GAME_SCALE = 1.45;      // 숏게임 최대 사거리 = max(12, distToPin × 1.45)
  var GREEN_BEHIND_BUFFER_M = 14;   // 그린 반경 뒤 러프 완충(OB 경계 = 그린 뒤 +14m)
  var GREEN_SIDE_EXTRA_M = 5;       // 그린 옆 OB 경계 확장
  var GREEN_WIDE_START_M = 16;      // 그린 16m 앞부터 옆 경계가 넓어짐
  var MAX_STROKES_PER_HOLE = 10;    // 홀 최대 타수(자동 마감)
  var OB_BOUNCE_M = 3.5;            // 완충 러프를 살짝 넘는 샷은 산줄기에 튕겨 안쪽에 멈춤
  // ── v1.2: 실제 파크골프 저탄도·런(구르기) 물리 ──
  // 로프트 0° 평면 나무 클럽 + 무거운 합성수지 공(80~95g) → 높이 거의 안 뜨고 낮게 깔려 길게 굴러간다.
  var CARRY_FRAC = { full: 0.22, approach: 0.22, putter: 0.985 };   // 캐리 약 22% : 런 약 78%
  var APEX_MAX = { full: 1.4, approach: 0.25, putter: 0.06 };        // 비행 최고 높이 상한(m)
  var APEX_MIN = { full: 0.7, approach: 0.05, putter: 0.02 };
  // ── v2.0 슈퍼크루 에디션: 타이밍 샷 · DRAW/FADE 커브 · 장비 컬렉션·레벨업 · 투어 보상 ──
  var TIMING_PERIOD_MS = 1600;      // 타이밍 바늘이 좌우 왕복 1회(0.5→1→0→0.5)에 걸리는 시간
  var TIMING_ZONES = { perfect: 0.055, nice: 0.13, good: 0.23 };
  var TIMING_ERR_DEG = { perfect: 0.25, nice: 1.25, good: 3.2, miss: 7.2 };
  var CURVE_MAX_FRAC = { full: 0.075, short: 0.022 };
  var GEAR_MAX_LV = 5;
  var GEAR_UP_COIN_BASE = 60;
  var LS_GEAR = 'pgame_gear_v1';

  var PENALTY_EVENTS = {
    OB: {
      id: 'OB', label: 'OB', strokes: PENALTY_STROKES, term: 'OB',
      call: 'OB입니다! +2벌타, 2클럽 후방 반원에서 다음 샷',
      rule: 'OB +2벌타 · 마지막 OB 말뚝 지점에서 2클럽 후방 반원(또는 OB 티) 구제',
      ref: '경기규칙 제23조'
    },
    LOST: {
      id: 'LOST', label: '분실구', strokes: PENALTY_STROKES, term: '분실구',
      call: '분실구입니다! +2벌타, 추정 지점에서 2클럽 후방 반원',
      rule: '분실구 +2벌타 · 3분 내 미발견 · 예비 공 없으면 실격',
      ref: '경기규칙 제23조①·②'
    },
    UNPLAYABLE: {
      id: 'UNPLAYABLE', label: '언플레이어블', strokes: PENALTY_STROKES, term: '언플레이어블',
      call: '언플레이어블! +2벌타, 정지 지점에서 2클럽 후방 반원',
      rule: '언플레이어블 +2벌타 · 정지 지점에서 2클럽(양팔 후방 반원) 구제',
      ref: '경기규칙 제24조'
    },
    WRONG_BALL: {
      id: 'WRONG_BALL', label: '오구', strokes: PENALTY_STROKES, term: '오구',
      call: '오구입니다! +2벌타, 타수 미가산 · 동반자 공 원위치',
      rule: '오구 +2벌타 · 타수 미가산 · 동반자 공 원위치',
      ref: '경기규칙 제18조'
    }
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function hypot2(x, z) { return Math.sqrt(x * x + z * z); }

  /* ---------- 시드 RNG (테스트 재현용) ---------- */
  function makeRng(seed) {
    var a = (Number(seed) || 1) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    rng = rng || Math.random;
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- 커스터마이즈 저장/복원 ---------- */
  var LS_PROFILE = 'pgame_profile_v1';
  var LS_SETTINGS = 'pgame_settings_v1';
  var LS_STATS = 'pgame_stats_v1';
  var LS_RANK_LOCAL = 'pgame_ranking_local_v1';

  function defaultCustom() {
    return {
      nick: '파크주연', gender: 'f', age: 'youth',
      // v1.3: 기본값 = 초상화 '여 청년' 스타일 (크림 선바이저 · 딥에메랄드 조끼 · 크림 하의 · 선글라스 없음)
      hat: 'visor', hatColor: 1, vestColor: 0, pantsColor: 0, sunglasses: false,
      club: 'classic', ball: 'white'
    };
  }
  // v1.3: 초상화 8종에 어울리는 모자(초상화 그림과 같은 종류·색) — 초상화를 누르면 3D도 이 모자로 맞춰진다
  function portraitLook(gender, age) {
    if (gender === 'f') return { hat: 'visor', hatColor: 1 };        // 크림 선바이저
    if (age === 'senior') return { hat: 'bucket', hatColor: 1 };     // 크림 벅거지
    return { hat: 'cap', hatColor: 0 };                              // 딜그린 볼캡
  }
  function sanitizeCustom(raw) {
    var d = defaultCustom();
    if (!raw || typeof raw !== 'object') return d;
    var out = {};
    var nick = typeof raw.nick === 'string' ? raw.nick.trim().slice(0, 12) : '';
    out.nick = nick || d.nick;
    out.gender = (raw.gender === 'm' || raw.gender === 'f') ? raw.gender : d.gender;
    out.age = (['child', 'youth', 'middle', 'senior'].indexOf(raw.age) >= 0) ? raw.age : d.age;
    var hatIds = (D ? D.HAT_TYPES : []).map(function (x) { return x.id; });
    out.hat = hatIds.indexOf(raw.hat) >= 0 ? raw.hat : d.hat;
    function idx(v, len, def) { v = Number(v); return (isFinite(v) && v >= 0 && v < len) ? Math.floor(v) : def; }
    out.hatColor = idx(raw.hatColor, D ? D.HAT_COLORS.length : 6, d.hatColor);
    out.vestColor = idx(raw.vestColor, D ? D.VEST_COLORS.length : 6, d.vestColor);
    out.pantsColor = idx(raw.pantsColor, D ? D.PANTS_COLORS.length : 4, d.pantsColor);
    out.sunglasses = !!raw.sunglasses;
    var clubIds = (D ? D.CLUBS : []).map(function (x) { return x.id; });
    out.club = clubIds.indexOf(raw.club) >= 0 ? raw.club : d.club;
    var ballIds = (D ? D.BALL_COLORS : []).map(function (x) { return x.id; });
    out.ball = ballIds.indexOf(raw.ball) >= 0 ? raw.ball : d.ball;
    return out;
  }
  function loadCustom(storage) {
    try {
      var raw = storage && storage.getItem(LS_PROFILE);
      return sanitizeCustom(raw ? JSON.parse(raw) : null);
    } catch (e) { return defaultCustom(); }
  }
  function saveCustom(storage, custom) {
    var c = sanitizeCustom(custom);
    try { if (storage) storage.setItem(LS_PROFILE, JSON.stringify(c)); } catch (e) {}
    return c;
  }
  function portraitKeyOf(custom) {
    var c = sanitizeCustom(custom);
    return c.gender + '_' + c.age;
  }
  function customizeColors(custom) {
    var c = sanitizeCustom(custom);
    function pick(list, i) { return list[i] ? list[i].hex : list[0].hex; }
    function pickId(list, id) { for (var k = 0; k < list.length; k++) if (list[k].id === id) return list[k].hex; return list[0].hex; }
    var club = null, clubs = D ? D.CLUBS : [];
    for (var i = 0; i < clubs.length; i++) if (clubs[i].id === c.club) club = clubs[i];
    return {
      hat: pick(D.HAT_COLORS, c.hatColor),
      vest: pick(D.VEST_COLORS, c.vestColor),
      pants: pick(D.PANTS_COLORS, c.pantsColor),
      // v2.0 수정: 공은 색상 인덱스가 아니라 id('mint'·'gold' 등)로 찾아야 실제 공 색이 반영된다
      ball: pickId(D.BALL_COLORS, c.ball),
      club: club || clubs[0]
    };
  }

  function hexNorm(h) { return String(h || '').trim().toLowerCase(); }
  function mixHex(hex, target, f) {
    function p(v) { v = parseInt(v, 16); return isFinite(v) ? v : 0; }
    var a = hexNorm(hex).replace('#', ''), b = hexNorm(target).replace('#', '');
    while (a.length < 6) a = '0' + a; while (b.length < 6) b = '0' + b;
    var out = '#';
    for (var i = 0; i < 6; i += 2) {
      var va = p(a.slice(i, i + 2)), vb = p(b.slice(i, i + 2));
      var m = Math.round(va + (vb - va) * f);
      out += ('0' + clamp(m, 0, 255).toString(16)).slice(-2);
    }
    return out.toLowerCase();
  }
  // v1.2: 내 골퍼 3D 모델 스펙(순수 함수) — `내 골퍼` 3D 미리보기와 실제 플레이 3D 캐릭터가
  // 이 하나의 스펙(buildGolfer)을 같이 쓰므로 저장된 세팅이 100% 그대로 반영된다.
  function golferModelSpec(custom) {
    var c = sanitizeCustom(custom);
    var colors = customizeColors(c);
    var age = c.age, gender = c.gender;
    var scale = age === 'child' ? 0.74 : age === 'senior' ? 0.94 : age === 'middle' ? 0.99 : 1.0;
    var headScale = age === 'child' ? 1.24 : 1.0;
    var shoulderW = (gender === 'f' ? 0.163 : 0.188) * (age === 'middle' && gender === 'm' ? 1.07 : 1) * scale;
    var hairColor = age === 'senior' ? '#ddddd6' : (age === 'child' ? '#3a2a1f' : '#2e2521');
    var hairStyle = gender === 'f'
      ? (age === 'senior' ? 'puffed' : age === 'child' ? 'twin' : age === 'middle' ? 'bob' : 'ponytail')
      : (age === 'senior' ? 'short_silver' : 'short');
    var bodyStyle = gender === 'f' ? 'skirt' : 'pants';
    var skirtLen = gender === 'f' ? (age === 'child' ? 0.2 : age === 'senior' ? 0.34 : 0.28) : 0;
    return {
      nick: c.nick, gender: gender, age: age, portraitKey: c.gender + '_' + c.age,
      scale: scale, headScale: headScale, shoulderW: shoulderW,
      bodyStyle: bodyStyle, skirtLen: skirtLen,
      skinColor: '#f7d3ae',
      hairColor: hexNorm(hairColor), hairStyle: hairStyle,
      shirtColor: '#f7f2e0', gloveColor: '#ffffff',
      shoeColor: '#ffffff', soleColor: '#3a3a3a',
      hat: c.hat, hatColor: hexNorm(colors.hat), hatColorDark: mixHex(colors.hat, '#000000', 0.25),
      sunglasses: !!c.sunglasses,
      vestColor: hexNorm(colors.vest), pantsColor: hexNorm(colors.pants),
      clubId: c.club, clubHead: hexNorm(colors.club.head), clubShaft: hexNorm(colors.club.shaft),
      clubAccent: hexNorm(colors.club.accent), clubGrip: hexNorm(colors.club.grip),
      ballId: c.ball, ballColor: hexNorm(colors.ball)
    };
  }

  function defaultSettings() {
    return { mute: false, sfxOn: true, bgmOn: true, course: 'A', holes: 9, season: 'auto', time: 'auto', practiceHole: 1 };
  }
  function sanitizeSettings(raw) {
    var d = defaultSettings();
    if (!raw || typeof raw !== 'object') return d;
    var out = {};
    // v1.2: 효과음(sfxOn) · 배경음악(bgmOn) 개별 저장. 둘 다 끄면 전체 음소거(mute=true).
    var legacyMute = !!raw.mute;
    out.sfxOn = raw.sfxOn === undefined ? !legacyMute : !!raw.sfxOn;
    out.bgmOn = raw.bgmOn === undefined ? !legacyMute : !!raw.bgmOn;
    out.mute = !(out.sfxOn || out.bgmOn);
    var validCourses = D && D.COURSES ? Object.keys(D.COURSES) : ['A', 'B', 'C'];
    out.course = validCourses.indexOf(raw.course) >= 0 ? raw.course : d.course;
    out.holes = (Number(raw.holes) === 18) ? 18 : 9;
    var sIds = ['auto'].concat((D ? D.SEASONS : []).map(function (x) { return x.id; }));
    var tIds = ['auto'].concat((D ? D.TIMES : []).map(function (x) { return x.id; }));
    out.season = sIds.indexOf(raw.season) >= 0 ? raw.season : 'auto';
    out.time = tIds.indexOf(raw.time) >= 0 ? raw.time : 'auto';
    out.practiceHole = clamp(Math.floor(Number(raw.practiceHole) || 1), 1, 9);
    return out;
  }
  function loadSettings(storage) {
    try { var raw = storage && storage.getItem(LS_SETTINGS); return sanitizeSettings(raw ? JSON.parse(raw) : null); }
    catch (e) { return defaultSettings(); }
  }
  function saveSettings(storage, s) {
    var v = sanitizeSettings(s);
    try { if (storage) storage.setItem(LS_SETTINGS, JSON.stringify(v)); } catch (e) {}
    return v;
  }

  function defaultStats() { return { rounds: 0, best9: null, best18: null, holesInOne: 0, birdies: 0, totalStrokes: 0 }; }
  function loadStats(storage) {
    try {
      var raw = storage && storage.getItem(LS_STATS);
      var o = raw ? JSON.parse(raw) : null;
      var d = defaultStats();
      if (o && typeof o === 'object') {
        d.rounds = Number(o.rounds) || 0;
        d.best9 = (o.best9 == null) ? null : Number(o.best9);
        d.best18 = (o.best18 == null) ? null : Number(o.best18);
        d.holesInOne = Number(o.holesInOne) || 0;
        d.birdies = Number(o.birdies) || 0;
        d.totalStrokes = Number(o.totalStrokes) || 0;
      }
      return d;
    } catch (e) { return defaultStats(); }
  }
  function saveStats(storage, stats) {
    try { if (storage) storage.setItem(LS_STATS, JSON.stringify(stats)); } catch (e) {}
    return stats;
  }
  function recordRound(storage, summary) {
    // summary: { holes, strokes, holesInOne, birdies }
    var st = loadStats(storage);
    st.rounds += 1;
    var holes = Number(summary.holes) || 9;
    var strokes = Number(summary.strokes) || 0;
    if (holes >= 18) { if (st.best18 == null || strokes < st.best18) st.best18 = strokes; }
    else { if (st.best9 == null || strokes < st.best9) st.best9 = strokes; }
    st.holesInOne += Number(summary.holesInOne) || 0;
    st.birdies += Number(summary.birdies) || 0;
    st.totalStrokes += strokes;
    return saveStats(storage, st);
  }

  /* ---------- 벌타 & 구제 ---------- */
  function applyPenalty(strokes, kind) {
    var ev = PENALTY_EVENTS[kind] || PENALTY_EVENTS.OB;
    return { strokes: (Number(strokes) || 0) + ev.strokes, penalty: ev.strokes, event: ev, kind: ev.id };
  }

  // 2클럽 후방 반원 구제 위치.
  // c: 기준 지점 {x,z}, back: 목표 반대 방향 단위벡터 {x,z}, option: 'center'|'left'|'right'
  // 반환: 반경(2클럽=1.72m) 경계 위, 후방 반원(back과 내적 ≥ 0) 안의 점.
  function reliefPosition(opts) {
    var c = opts.cross || opts.point || { x: 0, z: 0 };
    var back = opts.back || { x: 0, z: 1 };
    var len = hypot2(back.x, back.z) || 1;
    var bx = back.x / len, bz = back.z / len;
    var radius = Number(opts.radius) > 0 ? Number(opts.radius) : RELIEF_RADIUS_M;
    var opt = opts.option || 'center';
    var ang = 0;
    // back 벡터(+Z) 기준: 왼쪽 = -X, 오른쪽 = +X 가 되도록 회전
    if (opt === 'left') ang = 40 * Math.PI / 180;
    else if (opt === 'right') ang = -40 * Math.PI / 180;
    // back 벡터를 좌/우로 회전 (화면 기준: x 오른쪽, z 앞뒤)
    var cos = Math.cos(ang), sin = Math.sin(ang);
    var dx = bx * cos - bz * sin;
    var dz = bx * sin + bz * cos;
    return { x: c.x + dx * radius, z: c.z + dz * radius, radius: radius, option: opt, dist: radius };
  }

  // 코스 안전 영역(페어웨이·그린·러프 완충) 안쪽으로 클램프한다.
  // margin: OB 경계에서 최소 이격(m).
  function clampToSafeArea(geom, x, z, margin) {
    var m = (margin == null) ? 1.1 : Number(margin);
    var obBehind = obBehindOf(geom);
    var sIn = -z;
    var sMin = 1.2, sMax = geom.len + obBehind - m;
    var s = clamp(sIn, sMin, sMax);
    var cx = centerXOf(geom.len, geom.bend, Math.min(s, geom.len));
    var lim = Math.max(1.2, obLimitAt(geom, s) - m);
    var lx = clamp(x - cx, -lim, lim);
    return {
      x: cx + lx, z: -s,
      clamped: Math.abs(s - sIn) > 1e-6 || Math.abs(lx - (x - cx)) > 1e-6
    };
  }
  // v1.1 OB·언플레이어블 구제: 2클럽 후방 반원 후보를 반드시 코스 안전 영역 안쪽으로 클램프.
  function safeReliefPosition(geom, opts) {
    opts = opts || {};
    var raw = reliefPosition(opts);
    var m = opts.margin == null ? 1.1 : Number(opts.margin);
    var safe = clampToSafeArea(geom, raw.x, raw.z, m);
    if (classifyLie(geom, safe.x, safe.z) === 'OB') safe = clampToSafeArea(geom, safe.x, safe.z, 2.4);
    return {
      x: safe.x, z: safe.z, radius: raw.radius, option: raw.option,
      clamped: safe.clamped, rawX: raw.x, rawZ: raw.z
    };
  }
  // 홀컵 방향(월드 각도: 0 = -Z, 시계방향 +). 어디서든 핀을 정면으로 조준하기 위한 기준각.
  function aimBaseToCup(geom, x, z) {
    var dx = geom.cup.x - x, dz = geom.cup.z - z;
    if (Math.abs(dx) < 1e-9 && Math.abs(dz) < 1e-9) return 0;
    return Math.atan2(dx, -dz);
  }

  /* ---------- v1.1 숏게임 자동 모드(퍼터/어프로치) & 샷 설정 ---------- */
  function shotModeOf(lie, distToPin) {
    var dist = Math.max(0, Number(distToPin) || 0);
    var onGreen = lie === 'green';
    if (!onGreen && dist > SHORT_GAME_DIST_M) return null;
    var maxDist = Math.max(SHORT_GAME_MIN_MAX_M, dist * SHORT_GAME_SCALE);
    return {
      mode: onGreen ? 'putter' : 'approach', shortGame: true, lie: lie,
      maxDist: maxDist, exp: 1.25,
      label: onGreen ? '퍼터 모드' : '어프로치 모드'
    };
  }
  function shotConfigFor(lie, distToPin) {
    var shortCfg = shotModeOf(lie, distToPin);
    if (shortCfg) return shortCfg;
    switch (lie) {
      case 'rough': return { mode: 'full', shortGame: false, lie: lie, maxDist: 86, exp: 1.6, label: '일반 샷' };
      case 'bunker': return { mode: 'full', shortGame: false, lie: lie, maxDist: 68, exp: 1.6, label: '일반 샷' };
      case 'tee': case 'fairway': return { mode: 'full', shortGame: false, lie: lie, maxDist: 105, exp: 1.6, label: '일반 샷' };
      default: return { mode: 'full', shortGame: false, lie: lie, maxDist: 100, exp: 1.6, label: '일반 샷' };
    }
  }
  // from → to 선분에서 마지막으로 코스 안(비-OB)인 지점 (이분 탐색)
  function findInBoundsPoint(geom, fromX, fromZ, toX, toZ) {
    if (classifyLie(geom, fromX, fromZ) === 'OB') return null;
    var lo = 0, hi = 1;
    for (var i = 0; i < 24; i++) {
      var mid = (lo + hi) / 2;
      var x = fromX + (toX - fromX) * mid, z = fromZ + (toZ - fromZ) * mid;
      if (classifyLie(geom, x, z) === 'OB') hi = mid; else lo = mid;
    }
    return { x: fromX + (toX - fromX) * lo, z: fromZ + (toZ - fromZ) * lo, t: lo };
  }
  // v1.1 샷 착지 지점 순수 계산 (app.js computeShotResult · 3D 미리보기와 동일 규칙)
  // opts: { fromX, fromZ, aim, dist, errorDeg, lie, wind?, shortGame? }
  function shotEndpoint(geom, opts) {
    var o = opts || {};
    var fromX = Number(o.fromX) || 0, fromZ = Number(o.fromZ) || 0;
    var aim = Number(o.aim) || 0;
    var errRad = (Number(o.errorDeg) || 0) * Math.PI / 180;
    var dirA = aim + errRad;
    var dx = Math.sin(dirA), dz = -Math.cos(dirA);
    var rx = Math.cos(aim), rz = Math.sin(aim);
    var lie = o.lie || 'fairway';
    var dist = Math.max(0, Number(o.dist) || 0);
    var wind = o.wind || geom.wind;
    var we = windEffect(wind, aim, dist);
    var shortGame = o.shortGame != null ? !!o.shortGame : (lie === 'green' || dist <= SHORT_GAME_DIST_M);
    var eff, driftMul;
    if (shortGame) {
      // 퍼터·어프로치: 경사 배율 없음 · 바람 영향 최소 → 금색 존에서 누르면 컵에 정확히 안착
      eff = Math.max(0.35, dist + we.distAdd * 0.06);
      driftMul = 0.18;
    } else {
      var slope = slopeLabel(geom, fromX, fromZ);
      var mul = slope === '오르막' ? 0.92 : slope === '내리막' ? 1.08 : 1;
      if (lie === 'rough') mul *= 0.9;         // 러프 감속
      else if (lie === 'bunker') mul *= 0.86;  // 벙커 감속
      eff = Math.max(0.8, (dist + we.distAdd) * mul);
      driftMul = 1;
    }
    var toX = fromX + dx * eff + rx * we.driftX * driftMul;
    var toZ = fromZ + dz * eff + rz * we.driftX * driftMul;
    // v2.0 DRAW/FADE 스핀 커브 — 진행 방향 오른쪽(+rx,+rz)으로 횡가속 오프셋(음수=DRAW 왼쪽, 양수=FADE 오른쪽)
    var curve = clamp(Number(o.curve) || 0, -1, 1);
    if (curve) {
      var latCurve = curveLateral(curve, dist, shortGame);
      toX += rx * latCurve; toZ += rz * latCurve;
    }
    var bounced = false;
    // OB 완충: 그린 뒤·옆 완충 러프를 살짝 넘는 샷은 산줄기에 막혀 안쪽 러프에 멈춘다.
    if (!shortGame && classifyLie(geom, toX, toZ) === 'OB') {
      var inPt = findInBoundsPoint(geom, fromX, fromZ, toX, toZ);
      if (inPt) {
        var total = hypot2(toX - fromX, toZ - fromZ) || 1;
        var inside = hypot2(inPt.x - fromX, inPt.z - fromZ);
        if (total - inside <= OB_BOUNCE_M) {
          var ratio = Math.max(0, (inside - 0.6) / total);
          toX = fromX + (toX - fromX) * ratio;
          toZ = fromZ + (toZ - fromZ) * ratio;
          eff = hypot2(toX - fromX, toZ - fromZ);
          bounced = true;
        }
      }
    }
    return { toX: toX, toZ: toZ, effDist: eff, shortGame: shortGame, bounced: bounced, wind: we, curve: curve };
  }
  // v1.2: 파크골프 저탄도·런 물리 프로파일 (apex·캐리/런 비율·비행/굴림 시간)
  //  - 일반 샷: 최고 높이 0.8~1.6m, 캐리 26% : 런 74%
  //  - 어프로치: 최고 높이 0.05~0.25m (거의 지면 굴림), 캐리 22% : 런 78%
  //  - 퍼터(그린): 최고 높이 0.02~0.06m, 캐리 98.5% (사실상 완전 굴림)
  function shotFlightProfile(lie, shortGame, effDist, rollBonus) {
    var eff = Math.max(0, Number(effDist) || 0);
    var rb = clamp(Number(rollBonus) || 0, 0, 0.06);   // v2.0 장비 '굴림' 강화 보너스(0~6%)
    var isPutter = lie === 'green';
    var isApproach = !isPutter && !!shortGame;
    var kind = isPutter ? 'putter' : isApproach ? 'approach' : 'full';
    var carryFrac, apex, flightMs, rollMs, rollBounce;
    if (isPutter) {
      carryFrac = CARRY_FRAC.putter;
      apex = clamp(APEX_MIN.putter + eff * 0.004, APEX_MIN.putter, APEX_MAX.putter);
      flightMs = clamp(180 + eff * 24, 200, 460);
      rollMs = clamp(300 + eff * 95, 340, 920);
      rollBounce = 0;
    } else if (isApproach) {
      carryFrac = clamp(CARRY_FRAC.approach * (1 - rb * 0.5), 0.19, CARRY_FRAC.approach);
      apex = clamp(APEX_MIN.approach + eff * 0.012, APEX_MIN.approach, APEX_MAX.approach);
      flightMs = clamp(240 + eff * 14, 280, 470);
      rollMs = clamp(430 + eff * 22, 470, 840);
      rollBounce = 0.035;
    } else {
      carryFrac = clamp(CARRY_FRAC.full * (1 - rb), 0.2, CARRY_FRAC.full);
      apex = clamp(0.58 + eff * 0.008, APEX_MIN.full, 1.35);
      flightMs = clamp(280 + eff * 4.2, 320, 700);
      rollMs = clamp(680 + eff * 10.5, 760, 1900);
      rollBounce = 0.06;
    }
    return {
      kind: kind, apex: apex, apexMax: APEX_MAX[kind], carryFrac: carryFrac,
      rollFrac: 1 - carryFrac, carryDist: eff * carryFrac, rollDist: eff * (1 - carryFrac),
      flightMs: flightMs, rollMs: rollMs, rollBounce: rollBounce
    };
  }
  // v1.2: 최종 안착점(shotEndpoint) + 저탄도 궤적 프로파일 + 캐리 지점을 한 번에 계산
  //  앱(computeShotResult) · 3D 미리보기 · 3D playShot 이 모두 이 함수 하나를 쓴다.
  function shotTrajectory(geom, opts) {
    var ep = shotEndpoint(geom, opts);
    var lie = (opts && opts.lie) || 'fairway';
    var rb = (opts && opts.gear) ? Number(opts.gear.rollBonus) || 0 : 0;
    var prof = shotFlightProfile(lie, ep.shortGame, ep.effDist, rb);
    var fromX = Number(opts && opts.fromX) || 0, fromZ = Number(opts && opts.fromZ) || 0;
    var carryX = fromX + (ep.toX - fromX) * prof.carryFrac;
    var carryZ = fromZ + (ep.toZ - fromZ) * prof.carryFrac;
    return {
      toX: ep.toX, toZ: ep.toZ, fromX: fromX, fromZ: fromZ,
      effDist: ep.effDist, shortGame: ep.shortGame, bounced: ep.bounced, wind: ep.wind, curve: ep.curve || 0,
      carryX: carryX, carryZ: carryZ, profile: prof, rollBonus: rb,
      apex: prof.apex, carryFrac: prof.carryFrac, flightMs: prof.flightMs, rollMs: prof.rollMs, rollBounce: prof.rollBounce
    };
  }
  // v1.1 홀 타수 상한: 파×2(최대 10타) 도달 시 더블파 마감/계속 치기 안내
  function holeStrokeLimit(par) {
    var p = Math.max(3, Number(par) || 3);
    return Math.min(p * 2, MAX_STROKES_PER_HOLE);
  }
  function holeLimitInfo(strokes, par) {
    var n = Number(strokes) || 0;
    var limit = holeStrokeLimit(par);
    return {
      limit: limit, doublePar: Math.max(3, Number(par) || 3) * 2,
      reached: n >= limit, hardCap: n >= MAX_STROKES_PER_HOLE,
      over: Math.max(0, n - limit), label: '더블파(' + limit + '타)'
    };
  }

  /* ---------- v1.2 코스 도우미 (초급·중급·고급) ---------- */
  function courseOf(key) {
    if (!D || !D.COURSES) return null;
    return D.COURSES[key] || D.COURSES.A || null;
  }
  function courseLabel(key) { var c = courseOf(key); return c ? (c.short || c.label || c.name) : String(key || ''); }
  function courseName(key) { var c = courseOf(key); return c ? c.name : String(key || ''); }
  // 18홀 대회 = 선택한 난이도 + 다음 난이도 (초급→초급+중급, 중급→중급+고급, 고급→고급+초급)
  function coursePairFor(key) {
    var order = (D && D.COURSE_ORDER) ? D.COURSE_ORDER : ['A', 'B', 'C'];
    var k = order.indexOf(key) >= 0 ? key : order[0];
    var i = order.indexOf(k);
    return [k, order[(i + 1) % order.length]];
  }
  function holeDefOf(courseKey, holeNo, traitOverride) {
    var c = courseOf(courseKey);
    var i = clamp(Math.floor(Number(holeNo) || 1), 1, c.holes.length) - 1;
    var h = c.holes[i], tr = c.traits || {};
    return {
      no: i + 1, par: h[1], len: h[0], bend: c.bends[i], elev: c.elevs[i],
      courseKey: c.id, fwScale: traitOverride && traitOverride.fwScale != null ? traitOverride.fwScale : tr.fwScale,
      obExtra: traitOverride && traitOverride.obExtra != null ? traitOverride.obExtra : tr.obExtra,
      bunkerScale: traitOverride && traitOverride.bunkerScale != null ? traitOverride.bunkerScale : tr.bunkerScale,
      undulation: traitOverride && traitOverride.undulation != null ? traitOverride.undulation : tr.undulation
    };
  }

  /* ---------- 홀 형상 & 라이 ---------- */
  // holeDef: {no, par, len, bend, elev, fwScale?, obExtra?, bunkerScale?, undulation?}
  function buildHole(holeDef) {
    var L = Number(holeDef.len) || 50;
    var bend = Number(holeDef.bend) || 0;
    var par = Number(holeDef.par) || 3;
    var fwScale = holeDef.fwScale > 0 ? Number(holeDef.fwScale) : 1;
    var obExtra = holeDef.obExtra > 0 ? Number(holeDef.obExtra) : 4.5;
    var bunkerScale = holeDef.bunkerScale >= 0 ? Number(holeDef.bunkerScale) : 1;
    var undulation = holeDef.undulation >= 0 ? Number(holeDef.undulation) : 0.4;
    var baseFw = par === 3 ? 5.5 : par === 4 ? 6.5 : 7.5;
    var fwHalf = Math.round(baseFw * fwScale * 100) / 100;
    var obHalf = Math.round((fwHalf + obExtra) * 100) / 100;
    var no = Number(holeDef.no) || 1;
    var rng = makeRng(no * 7919 + par * 131 + Math.round(L));
    var cup = { x: bend, z: -L };
    var bunkers = [];
    var rMul = 0.78 + 0.22 * clamp(bunkerScale, 0.3, 1.6);
    if (bunkerScale < 0.5) {
      // 초급: 벙커 최소 — 파3는 3의 배수 홀에만 작은 그린 옆 벙커 1개, 파4/5는 그린 옆 1개
      if (par === 3) {
        if (no % 3 === 0) bunkers.push({ x: bend + (no % 2 ? 3.4 : -3.4), z: -(L * 0.88), r: 1.7 * rMul });
      } else {
        bunkers.push({ x: bend + (no % 2 ? -1 : 1) * 3.2, z: -(L * 0.9), r: 1.8 * rMul });
      }
    } else if (bunkerScale < 1.2) {
      // 중급: 기존 수준의 그린 앞뒤 벙커
      if (par === 3) {
        bunkers.push({ x: bend + (no % 2 ? 3.2 : -3.2), z: -(L * 0.86), r: 2.2 });
        if (no % 3 === 0) bunkers.push({ x: bend - 3.0, z: -(L * 0.72), r: 1.9 });
      } else {
        bunkers.push({ x: centerXOf(L, bend, L * 0.62) + (no % 2 ? 1 : -1) * (fwHalf - 1.6), z: -(L * 0.62), r: 2.5 });
        bunkers.push({ x: bend + (no % 2 ? -1 : 1) * 3.0, z: -(L * 0.9), r: 2.0 });
      }
    } else {
      // 고급: 페어웨이 중간 벙커 + 그린 양쪽 벙커
      bunkers.push({ x: centerXOf(L, bend, L * 0.58) + (no % 2 ? 1 : -1) * (fwHalf - 1.2), z: -(L * 0.58), r: 2.5 * rMul });
      bunkers.push({ x: bend + (no % 2 ? -1 : 1) * 3.3, z: -(L * 0.88), r: 2.2 * rMul });
      if (par >= 4) bunkers.push({ x: centerXOf(L, bend, L * 0.38) + (no % 2 ? -1 : 1) * (fwHalf - 1.4), z: -(L * 0.38), r: 2.1 * rMul });
    }
    var windDir = Math.round(rng() * 360);
    var windSpeed = Math.round((0.4 + rng() * 2.8) * 10) / 10;
    // 기준 타수 기본값
    var parName = par === 3 ? '파3' : par === 4 ? '파4' : '파5';
    return {
      no: no, par: par, parName: parName, len: L, bend: bend, elev: Number(holeDef.elev) || 0,
      fwHalf: fwHalf, obHalf: obHalf, greenR: GREEN_RADIUS_M, cup: cup,
      obBehind: GREEN_RADIUS_M + GREEN_BEHIND_BUFFER_M,
      greenSideExtra: GREEN_SIDE_EXTRA_M, greenWideStart: L - GREEN_WIDE_START_M,
      undulation: undulation, fwScale: fwScale, bunkerScale: bunkerScale,
      bunkers: bunkers, wind: { dirDeg: windDir, speed: windSpeed }
    };
  }
  // 코스 중앙선 x(s). s = 0(티) ~ L(컵). 35%~85% 구간에서 부드럽게 도그레그.
  function centerXOf(L, bend, s) {
    if (!bend) return 0;
    var t = clamp01((s - L * 0.35) / (L * 0.5));
    var smooth = t * t * (3 - 2 * t);
    return bend * smooth;
  }
  function centerX(geom, z) {
    var s = -z;
    if (s < 0) return 0;
    return centerXOf(geom.len, geom.bend, Math.min(s, geom.len));
  }
  function objectiveOf(x, z) { // 목적지까지 남은 거리·좌우 오프셋
    return { x: x, z: z };
  }
  // 진행 방향(s)별 OB 좌우 경계 반폭 — 그린 근처(앞 16m~그린 뒤)는 옆 완충이 넓어진다.
  function obLimitAt(geom, s) {
    var base = Number(geom.obHalf) || 10;
    var extra = geom.greenSideExtra == null ? GREEN_SIDE_EXTRA_M : Number(geom.greenSideExtra);
    if (!extra) return base;
    var start = geom.greenWideStart == null ? (Number(geom.len) || 50) - GREEN_WIDE_START_M : geom.greenWideStart;
    var t = clamp01((Number(s) - start) / 12);
    t = t * t * (3 - 2 * t);
    return base + extra * t;
  }
  function obBehindOf(geom) {
    return geom.obBehind == null ? geom.greenR + GREEN_BEHIND_BUFFER_M : geom.obBehind;
  }
  function classifyLie(geom, x, z) {
    var s = -z;
    var dCup = hypot2(x - geom.cup.x, z - geom.cup.z);
    if (dCup <= geom.greenR) return 'green';
    if (s < -2.0 || s > geom.len + obBehindOf(geom)) return 'OB';
    var lx = x - centerX(geom, z);
    if (Math.abs(lx) > obLimitAt(geom, s)) return 'OB';
    for (var i = 0; i < geom.bunkers.length; i++) {
      var b = geom.bunkers[i];
      if (hypot2(x - b.x, z - b.z) <= b.r + 0.3) return 'bunker';
    }
    if (s <= 3.5 && Math.abs(lx) <= 3.0) return 'tee';
    if (s > geom.len - 2.5) return 'rough';   // 그린 앞 프린지 너머 · 그린 뒤 완충 구역은 러프
    if (Math.abs(lx) <= geom.fwHalf) return 'fairway';
    return 'rough';
  }
  function distToCup(geom, x, z) {
    return hypot2(x - geom.cup.x, z - geom.cup.z);
  }
  // 공에서 컵까지의 고도차로 오르막/내리막/평지 판정 (양수 = 컵이 높음 = 오르막)
  function slopeDelta(geom, x, z) {
    // 티(0)에서 컵(-len)까지 고도차를 진행률에 비례해 남은 고도차로 계산 (양수 = 컵이 높음 = 오르막)
    var prog = geom.len > 0 ? clamp01((-z) / geom.len) : 1;
    var u = geom.undulation == null ? 0.4 : Number(geom.undulation);
    var undulMul = 0.8 + 0.4 * clamp(u, 0, 1.2);   // 초급 완만 · 고급 강한 경사
    return geom.elev * (1 - prog) * undulMul;
  }
  function slopeLabel(geom, x, z) {
    var dy = slopeDelta(geom, x, z);
    if (dy > 0.18) return '오르막';
    if (dy < -0.18) return '내리막';
    return '평지';
  }
  function windLabel(wind) {
    if (!wind) return '→ 0.0m/s';
    var dirs = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
    var deg = ((Number(wind.dirDeg) || 0) % 360 + 360) % 360;
    var idx = Math.round(deg / 45) % 8;
    return dirs[idx] + ' ' + (Number(wind.speed) || 0).toFixed(1) + 'm/s';
  }
  // 바람: dirDeg 0 = 목표 방향(순풍), 90 = 오른쪽으로 부는 바람.
  // aimRad: 조준 방향(0 = -Z), dist: 비거리(m)
  function windEffect(wind, aimRad, dist) {
    if (!wind) return { driftX: 0, distAdd: 0 };
    var a = Number(wind.dirDeg) * Math.PI / 180;
    var sp = Number(wind.speed) || 0;
    var flightT = Math.max(0.4, Math.min(5, dist / 32));
    // 바람은 월드 +Z 기준(0=목표 정면) → 조준각만큼 회전
    var wx = Math.sin(a) * sp, wz = -Math.cos(a) * sp;
    var sinA = Math.sin(aimRad), cosA = Math.cos(aimRad);
    var lat = wx * cosA - wz * sinA;     // 조준축 오른쪽(+)
    var head = wx * sinA + wz * cosA;    // 조준축 뒤(+는 역풍)
    return { driftX: lat * flightT * 0.55, distAdd: -head * flightT * 0.55 };
  }

  /* ---------- 타순: 오너 / 원구 우선 ---------- */
  // scores: { playerId: [홀0타수, 홀1타수, ...] } (완료된 홀까지)
  // holeIndex: 지금 시작하는 홀(0부터). 0이면 순서 뽑기(셔플).
  function computeTeeOrder(players, holeIndex, scores, rng) {
    var ids = players.map(function (p) { return p.id; });
    if (holeIndex <= 0) return shuffle(ids, rng || Math.random);
    var base = ids.slice();
    base.sort(function (a, b) {
      var sa = scores[a] || [], sb = scores[b] || [];
      var la = sa.length ? sa[sa.length - 1] : 99;
      var lb = sb.length ? sb[sb.length - 1] : 99;
      if (la !== lb) return la - lb;                     // 전 홀 최저 타수
      var bc = backCountCompare(sa, sb);                 // 동타 → 이전 홀 백카운트
      if (bc !== 0) return bc;
      return ids.indexOf(a) - ids.indexOf(b);            // 끝까지 같으면 기존 순서
    });
    return base;
  }
  // 티샷 이후: 홀컵에서 가장 먼 공부터 (동률 시 티샷 순서 우선)
  function farthestFirst(players, cup, teeOrder) {
    var order = teeOrder || players.map(function (p) { return p.id; });
    var best = null, bestD = -1, bestOrd = 1e9;
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (p.holedOut) continue;
      var d = hypot2(p.x - cup.x, p.z - cup.z);
      var ord = order.indexOf(p.id);
      if (ord < 0) ord = 999;
      if (d > bestD + 1e-9 || (Math.abs(d - bestD) <= 1e-9 && ord < bestOrd)) {
        best = p; bestD = d; bestOrd = ord;
      }
    }
    return best ? best.id : null;
  }

  /* ---------- 동타 / 백카운트 ---------- */
  // a,b: 홀 타수 배열(완료 순서). 백카운트: 마지막 9·6·3·1홀 합 비교. 작을수록 상위(-1).
  function backCountCompare(a, b) {
    var n = Math.min(a.length, b.length);
    if (n <= 0) return 0;
    var ks = [9, 6, 3, 1];
    for (var i = 0; i < ks.length; i++) {
      var k = Math.min(ks[i], n);
      var sa = 0, sb = 0;
      for (var j = 0; j < k; j++) { sa += Number(a[n - 1 - j]) || 0; sb += Number(b[n - 1 - j]) || 0; }
      if (sa !== sb) return sa < sb ? -1 : 1;
    }
    return 0;
  }
  // players: [{id, name, scores:[...]}] (완료된 홀까지)
  // 총타수 오름차순 → 동타 시 백카운트 → 그래도 같으면 공동 순위.
  function rankPlayers(players, holeCount) {
    var n = holeCount || (players[0] && players[0].scores ? players[0].scores.length : 0);
    var rows = players.map(function (p) {
      var sc = (p.scores || []).slice(0, n);
      var total = 0;
      for (var i = 0; i < sc.length; i++) total += Number(sc[i]) || 0;
      return { id: p.id, name: p.name, total: total, scores: sc, isAI: !!p.isAI, portraitKey: p.portraitKey || null, color: p.color || null };
    });
    rows.sort(function (a, b) {
      if (a.total !== b.total) return a.total - b.total;
      var bc = backCountCompare(a.scores, b.scores);
      if (bc !== 0) return bc;
      return 0;
    });
    var ranked = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var tiedTotal = false, backCountUsed = false;
      for (var j = 0; j < rows.length; j++) {
        if (i === j) continue;
        if (rows[j].total === r.total) {
          if (backCountCompare(rows[j].scores, r.scores) === 0) tiedTotal = true; // 완전 동타(공동)
          else backCountUsed = true;
        }
      }
      var rank;
      if (tiedTotal) {
        // 같은 그룹 중 첫 순위
        var first = i;
        for (var k = 0; k < i; k++) {
          if (rows[k].total === r.total && backCountCompare(rows[k].scores, r.scores) === 0) { first = k; break; }
        }
        rank = first + 1;
      } else {
        rank = i + 1;
      }
      ranked.push({
        id: r.id, name: r.name, total: r.total, rank: rank, tied: tiedTotal,
        backCount: backCountUsed, isAI: r.isAI, portraitKey: r.portraitKey, color: r.color
      });
    }
    return ranked;
  }

  /* ---------- 점수 명칭 ---------- */
  function holeScoreName(strokes, par) {
    var d = strokes - par;
    if (strokes === 1) return { key: 'holeinone', ko: '홀인원', en: 'HOLE-IN-ONE!', diff: 1 - par };
    if (d <= -2) return { key: 'eagle', ko: '이글', en: 'EAGLE!', diff: d };
    if (d === -1) return { key: 'birdie', ko: '버디', en: 'BIRDIE!', diff: d };
    if (d === 0) return { key: 'par', ko: '파', en: 'PAR!', diff: 0 };
    if (d === 1) return { key: 'bogey', ko: '보기', en: 'BOGEY', diff: d };
    if (d === 2) return { key: 'double', ko: '더블보기', en: 'DOUBLE BOGEY', diff: d };
    if (d === 3) return { key: 'triple', ko: '트리플보기', en: 'TRIPLE BOGEY', diff: d };
    if (d > 3) return { key: 'over', ko: '+' + d + '오버파', en: '+' + d, diff: d };
    return { key: 'under', ko: d + '타', en: d, diff: d };
  }

  /* ---------- 샷 평가 (파워 게이지 → 거리·정확도) ---------- */
  // p: 0~1, maxDist: 최대 비거리, exp: 거리 곡선 지수, needPower: 컵까지 필요 파워
  function distanceForPower(power, maxDist, exp) {
    return maxDist * Math.pow(clamp(power, 0, 1), exp == null ? 1.6 : exp);
  }
  function powerForDistance(dist, maxDist, exp) {
    if (maxDist <= 0) return 1;
    var ratio = clamp(dist / maxDist, 0, 1);
    return Math.pow(ratio, 1 / (exp == null ? 1.6 : exp));
  }
  function evaluateShot(opts) {
    var p = clamp(Number(opts.power) || 0, 0.02, 1);
    var exp = opts.exp == null ? 1.6 : opts.exp;
    var maxDist = Number(opts.maxDist) || 100;
    var need = opts.needPower == null ? null : clamp01(opts.needPower);
    var rng = opts.rng || Math.random;
    var dist = distanceForPower(p, maxDist, exp);
    var diff = need == null ? null : p - need;
    // v2.0: 장비 '정확도'가 금색 존(PERFECT 폭)을 넓힌다
    var sweet = opts.sweetBand == null ? SWEET_BAND : Number(opts.sweetBand);
    var perfect = need != null && Math.abs(diff) <= sweet;
    var errDeg;
    if (perfect) {
      errDeg = (rng() - 0.5) * 0.5;                      // 완벽 스트레이트(±0.25°)
    } else if (need == null) {
      errDeg = (rng() - 0.5) * 2 * MAX_ACC_DEG * 0.6;
    } else {
      var bad = clamp01(Math.abs(diff) / 0.24 + 0.10);   // 금색 존에서 멀수록 정확도 ↓
      errDeg = (rng() - 0.5) * 2 * MAX_ACC_DEG * bad;
    }
    // v2.0: 타이밍 판정(PERFECT/NICE/GOOD/MISS) + 장비 '직진성' 보정
    var grade = opts.grade || null;
    var timingErrorDeg = 0;
    if (grade) {
      var gmax = TIMING_ERR_DEG[grade] == null ? TIMING_ERR_DEG.good : TIMING_ERR_DEG[grade];
      var em = opts.errorMul == null ? 1 : Math.max(0.5, Number(opts.errorMul));
      var sg = opts.shortGame ? 0.25 : 1;                // 숏게임은 타이밍 오차를 완만하게
      timingErrorDeg = (rng() - 0.5) * 2 * gmax * em * sg;
      if (grade === 'perfect' && perfect) errDeg *= 0.5; // 파워+타이밍 모두 완벽 → 더 곧게
    }
    errDeg += timingErrorDeg;
    return { power: p, dist: dist, diff: diff, perfect: perfect, errorDeg: errDeg, timingGrade: grade, timingErrorDeg: timingErrorDeg, sweetBand: sweet };
  }

  /* ---------- 랜덤 매칭 (Supabase PGAME* 방 + 10초 AI 폴백) ---------- */
  function generateRoomCode(rng) {
    rng = rng || Math.random;
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 혼동 글자(I,O,0,1) 제외
    return (D ? D.SUPABASE.roomPrefix : 'PGAME') + chars[Math.floor(rng() * chars.length)];
  }
  function isReservedRoomCode(code) {
    return /^PGAME[A-Z0-9]$/.test(String(code || '').toUpperCase());
  }
  function isFriendCode(code) {
    return /^[A-Z0-9]{4,6}$/.test(String(code || '').toUpperCase());
  }
  function aiPlayerFrom(tpl, idx, suffix) {
    var key = tpl.gender + '_' + tpl.age;
    return {
      id: 'ai_' + idx + '_' + (suffix || (tpl.name)),
      name: tpl.name, gender: tpl.gender, age: tpl.age, portraitKey: key,
      isAI: true, skill: tpl.skill, color: tpl.color
    };
  }
  // joined: [{id, name, gender, age, isAI}] (내가 만든 참가자 목록)
  // 10초 타이머가 끝나면 부족한 인원을 개성 있는 AI 골퍼로 채운다.
  function matchingFill(opts) {
    var joined = (opts.joined || []).slice();
    var rng = opts.rng || Math.random;
    var pool = (D ? D.AI_GOLFERS : []).slice();
    if (joined.length >= 4) {
      return { players: joined.slice(0, 4), aiCount: 0, aiAdded: [], needsMore: false, complete: true, remaining: 0 };
    }
    if (!opts.timerExpired) {
      return { players: joined, aiCount: 0, aiAdded: [], needsMore: true, complete: false, remaining: 4 - joined.length };
    }
    var need = 4 - joined.length;
    var usedKeys = {};
    var usedNames = {};
    joined.forEach(function (p) { usedKeys[p.gender + '_' + p.age] = (usedKeys[p.gender + '_' + p.age] || 0) + 1; usedNames[p.name] = 1; });
    var shuffled = shuffle(pool, rng);
    var picked = [];
    // 1순위: 아직 안 나온 성별×연령대 조합
    for (var i = 0; i < shuffled.length && picked.length < need; i++) {
      var k = shuffled[i].gender + '_' + shuffled[i].age;
      if (usedKeys[k]) continue;
      picked.push(shuffled[i]); usedKeys[k] = 1; usedNames[shuffled[i].name] = 1;
    }
    // 2순위: 남은 풀에서
    var rest = shuffled.filter(function (t) { return picked.indexOf(t) < 0 && !usedNames[t.name]; });
    for (var j = 0; j < rest.length && picked.length < need; j++) picked.push(rest[j]);
    var ai = picked.map(function (t, idx) { return aiPlayerFrom(t, joined.length + idx, opts.seedSuffix || 'm'); });
    return {
      players: joined.concat(ai), aiCount: ai.length, aiAdded: ai,
      needsMore: false, complete: true, remaining: 0
    };
  }
  function makeAIGroup(myProfile, rng, count) {
    // 연습/4인 AI 라운딩: 내 캐릭터와 겹치지 않는 AI count명
    var joined = [{ id: 'me', name: myProfile.name, gender: myProfile.gender, age: myProfile.age, portraitKey: myProfile.gender + '_' + myProfile.age, isAI: false }];
    var res = matchingFill({ joined: joined, timerExpired: true, rng: rng || Math.random, seedSuffix: 'g' });
    return res.players.slice(0, 1 + (count == null ? 3 : count));
  }

  /* ---------- 전국 랭킹 정렬 ---------- */
  function sortRankingRows(rows) {
    return (Array.isArray(rows) ? rows.slice() : []).filter(function (r) {
      return r && r.player_name && Number(r.total_strokes) > 0;
    }).sort(function (a, b) {
      var sa = Number(a.total_strokes) || 999, sb = Number(b.total_strokes) || 999;
      if (sa !== sb) return sa - sb;
      var ha = Number(a.holes_done) || 0, hb = Number(b.holes_done) || 0;
      if (ha !== hb) return hb - ha;
      return String(a.updated_at || '').localeCompare(String(b.updated_at || ''));
    });
  }
  function mergeRanking(serverRows, localRows) {
    var seen = {};
    var out = [];
    (serverRows || []).concat(localRows || []).forEach(function (r) {
      if (!r || !r.player_name) return;
      var key = r.player_name + '|' + r.group_name + '|' + r.total_strokes + '|' + r.holes_done + '|' + (r.course_name || '');
      if (seen[key]) return; seen[key] = 1;
      out.push({
        player_name: String(r.player_name).slice(0, 12),
        group_name: String(r.group_name || ''),
        total_strokes: Number(r.total_strokes) || 0,
        holes_done: Number(r.holes_done) || 9,
        course_name: r.course_name || '',
        updated_at: r.updated_at || r.at || ''
      });
    });
    return sortRankingRows(out).slice(0, 30);
  }

  /* ---------- 날씨·계절 도우미 ---------- */
  function seasonTimeOf(settings, date) {
    var d = date || new Date();
    var season = settings && settings.season;
    if (!season || season === 'auto') {
      var m = d.getMonth() + 1;
      season = (m >= 3 && m <= 5) ? 'spring' : (m >= 6 && m <= 8) ? 'summer' : (m >= 9 && m <= 11) ? 'autumn' : 'winter';
    }
    var time = settings && settings.time;
    if (!time || time === 'auto') {
      var h = d.getHours();
      if (h >= 5 && h < 10) time = 'morning';
      else if (h >= 10 && h < 16) time = 'day';
      else if (h >= 16 && h < 19) time = 'sunset';
      else time = 'night';
    }
    return { season: season, time: time, autoSeason: !settings || !settings.season || settings.season === 'auto', autoTime: !settings || !settings.time || settings.time === 'auto' };
  }

  /* ---------- v2.0 타이밍 샷 게이지 · DRAW/FADE 커브 ---------- */
  // 0.5(중앙 PERFECT)에서 출발해 오른쪽(1.0) → 왼쪽(0.0) → 중앙으로 왕복하는 삼각파 바늘
  function timingNeedle(tMs) {
    var per = TIMING_PERIOD_MS;
    var ph = (((Number(tMs) || 0) % per) + per) % per / per;
    var tri = ph < 0.25 ? ph * 4 : (ph < 0.75 ? 2 - ph * 4 : (ph - 1) * 4);
    return clamp(0.5 + 0.5 * tri, 0, 1);
  }
  // sweetMul: 장비 정확도 보너스(1=기본) — PERFECT/NICE/GOOD 존이 함께 넓어진다
  function judgeTiming(needle, sweetMul) {
    var n = clamp(Number(needle), 0, 1);
    var sm = Math.max(0.5, Number(sweetMul) || 1);
    var off = Math.abs(n - 0.5);
    var grade, label, ko;
    if (off <= TIMING_ZONES.perfect * sm) { grade = 'perfect'; label = 'PERFECT!'; ko = '완벽 스트레이트'; }
    else if (off <= TIMING_ZONES.nice * sm) { grade = 'nice'; label = 'NICE!'; ko = '미세 오차'; }
    else if (off <= TIMING_ZONES.good * sm) { grade = 'good'; label = 'GOOD!'; ko = '약간의 오차'; }
    else { grade = 'miss'; label = 'MISS'; ko = '휘어짐 주의'; }
    return { grade: grade, label: label, ko: ko, needle: n, offset: off, errMax: TIMING_ERR_DEG[grade] };
  }
  // curve: -1(DRAW 왼쪽 최대) ~ 0(직진) ~ +1(FADE 오른쪽 최대)
  function curveLateral(curve, dist, shortGame) {
    var c = clamp(Number(curve) || 0, -1, 1);
    var d = Math.max(0, Number(dist) || 0);
    return c * d * (shortGame ? CURVE_MAX_FRAC.short : CURVE_MAX_FRAC.full);
  }
  function curveLabel(curve) {
    var c = clamp(Number(curve) || 0, -1, 1);
    if (Math.abs(c) < 0.04) return '직진';
    return (c < 0 ? 'DRAW' : 'FADE') + ' ' + Math.round(Math.abs(c) * 100) + '%';
  }

  /* ---------- v2.0 장비 컬렉션 · 레벨업(1~5) · 투어 보상 가방 ---------- */
  function gearItems() {
    var out = [];
    if (D && D.GEAR_CLUBS) out = out.concat(D.GEAR_CLUBS);
    if (D && D.GEAR_BALLS) out = out.concat(D.GEAR_BALLS);
    return out;
  }
  function gearItemOf(key) {
    var list = gearItems();
    var k = String(key || '');
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === k || list[i].id === k) return list[i];
    }
    return null;
  }
  function gearKeyOf(type, id) { return (type === 'ball' ? 'ball:' : 'club:') + String(id || ''); }
  function defaultGear() {
    var levels = {}, cards = {};
    gearItems().forEach(function (it) { levels[it.key] = 1; cards[it.key] = 0; });
    return {
      coins: 300, cards: cards, levels: levels, equipClub: 'classic', equipBall: 'white',
      bag: 0, boxes: 0, trophies: { A: 0, B: 0, C: 0 }, rounds: 0, openedBoxes: 0
    };
  }
  function sanitizeGear(raw) {
    var d = defaultGear();
    if (!raw || typeof raw !== 'object') return d;
    var out = {
      coins: raw.coins === undefined ? d.coins : clamp(Math.floor(Number(raw.coins) || 0), 0, 999999),
      cards: {}, levels: {}, equipClub: d.equipClub, equipBall: d.equipBall,
      bag: clamp(Math.floor(Number(raw.bag) || 0), 0, 99),
      boxes: clamp(Math.floor(Number(raw.boxes) || 0), 0, 99),
      trophies: {}, rounds: Math.max(0, Math.floor(Number(raw.rounds) || 0)),
      openedBoxes: Math.max(0, Math.floor(Number(raw.openedBoxes) || 0))
    };
    gearItems().forEach(function (it) {
      var lv = Math.floor(Number(raw.levels && raw.levels[it.key]) || 1);
      out.levels[it.key] = clamp(lv, 1, GEAR_MAX_LV);
      out.cards[it.key] = clamp(Math.floor(Number(raw.cards && raw.cards[it.key]) || 0), 0, 999);
    });
    var cIds = (D ? D.CLUBS : []).map(function (x) { return x.id; });
    var bIds = (D ? D.BALL_COLORS : []).map(function (x) { return x.id; });
    out.equipClub = cIds.indexOf(raw.equipClub) >= 0 ? raw.equipClub : d.equipClub;
    out.equipBall = bIds.indexOf(raw.equipBall) >= 0 ? raw.equipBall : d.equipBall;
    ['A', 'B', 'C'].forEach(function (k) { out.trophies[k] = clamp(Math.floor(Number(raw.trophies && raw.trophies[k]) || 0), 0, 999); });
    return out;
  }
  function loadGear(storage) {
    try { var raw = storage && storage.getItem(LS_GEAR); return sanitizeGear(raw ? JSON.parse(raw) : null); }
    catch (e) { return defaultGear(); }
  }
  function saveGear(storage, gear) {
    var g = sanitizeGear(gear);
    try { if (storage) storage.setItem(LS_GEAR, JSON.stringify(g)); } catch (e) {}
    return g;
  }
  function gearStatAt(item, lv) {
    var l = clamp(Math.floor(Number(lv) || 1), 1, GEAR_MAX_LV);
    var out = {};
    ['power', 'accuracy', 'straight', 'roll'].forEach(function (k) {
      var base = Number(item.stats && item.stats[k]) || 50;
      var step = Math.max(2, Math.round((100 - base) / 10));
      out[k] = Math.min(100, base + (l - 1) * step);
    });
    return out;
  }
  function gearItemAt(key, lv) {
    var it = gearItemOf(key); if (!it) return null;
    var l = clamp(Math.floor(Number(lv) || 1), 1, GEAR_MAX_LV);
    return { key: it.key, id: it.id, type: it.type, name: it.name, tier: it.tier, desc: it.desc, emblem: it.emblem, hex: it.hex || null, lv: l, stats: gearStatAt(it, l) };
  }
  // 장착한 클럽 + 공의 레벨을 실제 샷 물리 파라미터로 환산
  function gearBonuses(gear) {
    var g = sanitizeGear(gear);
    var club = gearItemOf('club:' + g.equipClub) || gearItemOf('club:classic');
    var ball = gearItemOf('ball:' + g.equipBall) || gearItemOf('ball:white');
    var cLv = g.levels[club.key] || 1, bLv = g.levels[ball.key] || 1;
    var cf = (cLv - 1) / (GEAR_MAX_LV - 1), bf = (bLv - 1) / (GEAR_MAX_LV - 1);
    var cs = club.stats, bs = ball.stats;
    var powerBonus = cf * (cs.power / 100) * 0.10 + bf * (bs.power / 100) * 0.05;
    var sweetBandMul = 1 + cf * (cs.accuracy / 100) * 0.6 + bf * (bs.accuracy / 100) * 0.4;
    var errorMul = Math.max(0.6, 1 - (cf * (cs.straight / 100) * 0.14 + bf * (bs.straight / 100) * 0.10));
    var rollBonus = Math.min(0.06, cf * (cs.roll / 100) * 0.03 + bf * (bs.roll / 100) * 0.035);
    return {
      maxDistMul: 1 + powerBonus, sweetBandMul: sweetBandMul, sweetBand: SWEET_BAND * sweetBandMul,
      errorMul: errorMul, rollBonus: rollBonus,
      power: Math.round(powerBonus * 1000) / 10, accuracy: Math.round((sweetBandMul - 1) * 1000) / 10,
      straight: Math.round((1 - errorMul) * 1000) / 10, roll: Math.round(rollBonus * 1000) / 10,
      clubKey: club.key, ballKey: ball.key, clubLv: cLv, ballLv: bLv
    };
  }
  function gearUpgradeCost(key, fromLv) {
    var lv = clamp(Math.floor(Number(fromLv) || 1), 1, GEAR_MAX_LV);
    if (lv >= GEAR_MAX_LV) return null;
    return { coins: GEAR_UP_COIN_BASE * lv, cards: lv };
  }
  function upgradeGear(gear, key) {
    var g = sanitizeGear(gear);
    var it = gearItemOf(key);
    if (!it) return { ok: false, reason: 'unknown', gear: g };
    var k = it.key, lv = g.levels[k] || 1;
    if (lv >= GEAR_MAX_LV) return { ok: false, reason: 'max', gear: g, key: k, level: lv, name: it.name };
    var cost = gearUpgradeCost(k, lv);
    if ((g.cards[k] || 0) < cost.cards) return { ok: false, reason: 'cards', gear: g, key: k, level: lv, cost: cost, name: it.name };
    if (g.coins < cost.coins) return { ok: false, reason: 'coins', gear: g, key: k, level: lv, cost: cost, name: it.name, haveCoins: g.coins };
    var before = gearItemAt(k, lv).stats, after = gearItemAt(k, lv + 1).stats;
    var deltas = {};
    ['power', 'accuracy', 'straight', 'roll'].forEach(function (st) { deltas[st] = after[st] - before[st]; });
    g.cards[k] -= cost.cards; g.coins -= cost.coins; g.levels[k] = lv + 1;
    return { ok: true, gear: g, key: k, id: it.id, name: it.name, type: it.type, emblem: it.emblem, fromLv: lv, toLv: lv + 1, cost: cost, before: before, after: after, deltas: deltas };
  }
  // 라운딩 완료/입상 보상: 코인 + 랜덤 클럽·공 카드 + 트로피 + 보상 가방 게이지
  function awardRoundRewards(gear, opts) {
    opts = opts || {};
    var g = sanitizeGear(gear);
    var mode = opts.mode || 'group';
    var rank = Math.max(1, Math.floor(Number(opts.rank) || 4));
    var rng = opts.rng || Math.random;
    var courseKey = (opts.courseKey === 'B' || opts.courseKey === 'C') ? opts.courseKey : 'A';
    var baseCoins = 70 + Math.max(0, 4 - rank) * 35 + (mode === 'tournament' ? 50 : 0);
    var cardCount = 1 + (rank <= 3 ? 1 : 0) + (mode === 'tournament' ? 1 : 0);
    var pool = gearItems(); var gainedCards = [];
    for (var i = 0; i < cardCount; i++) {
      var it = pool[Math.floor(rng() * pool.length) % pool.length];
      g.cards[it.key] = (g.cards[it.key] || 0) + 1;
      var found = null;
      for (var j = 0; j < gainedCards.length; j++) if (gainedCards[j].key === it.key) found = gainedCards[j];
      if (found) found.count++; else gainedCards.push({ key: it.key, id: it.id, name: it.name, type: it.type, emblem: it.emblem, count: 1 });
    }
    var trophies = rank === 1 ? 3 : rank === 2 ? 2 : rank === 3 ? 1 : 0;
    g.trophies[courseKey] = clamp((g.trophies[courseKey] || 0) + trophies, 0, 999);
    g.rounds += 1;
    var bagGain = 35 + (rank === 1 ? 45 : rank === 2 ? 25 : rank === 3 ? 15 : 5) + (mode === 'tournament' ? 10 : 0);
    g.bag += bagGain; var boxesReady = 0;
    while (g.bag >= 100) { g.bag -= 100; g.boxes += 1; boxesReady += 1; }
    g.coins += baseCoins;
    return {
      ok: true, gear: g,
      gain: { coins: baseCoins, cards: gainedCards, trophies: trophies, bagGain: bagGain, boxesReady: boxesReady, courseKey: courseKey, rank: rank }
    };
  }
  // 보상 상자(가방) 개봉: 코인 150~250 + 랜덤 카드 3~4장
  function openRewardBox(gear, rng) {
    var g = sanitizeGear(gear); rng = rng || Math.random;
    if (g.boxes <= 0) return { ok: false, reason: 'empty', gear: g };
    g.boxes -= 1; g.openedBoxes += 1;
    var coins = 150 + Math.floor(rng() * 5) * 25;
    g.coins += coins;
    var n = 3 + (rng() < 0.45 ? 1 : 0);
    var pool = gearItems(); var cards = [];
    for (var i = 0; i < n; i++) {
      var it = pool[Math.floor(rng() * pool.length) % pool.length];
      g.cards[it.key] = (g.cards[it.key] || 0) + 1;
      var found = null;
      for (var j = 0; j < cards.length; j++) if (cards[j].key === it.key) found = cards[j];
      if (found) found.count++; else cards.push({ key: it.key, id: it.id, name: it.name, type: it.type, emblem: it.emblem, count: 1, tier: it.tier });
    }
    return { ok: true, gear: g, reward: { coins: coins, cards: cards, openedBoxes: g.openedBoxes } };
  }
  function tourStatus(gear) {
    var g = sanitizeGear(gear);
    var tours = (D && D.TOURS) ? D.TOURS : [];
    return tours.map(function (t) {
      var tr = clamp(g.trophies[t.key] || 0, 0, t.goal);
      return {
        id: t.id, key: t.key, name: t.name, course: t.course, icon: t.icon, accent: t.accent, desc: t.desc,
        goal: t.goal, trophies: tr, pct: Math.round(tr / t.goal * 100), complete: tr >= t.goal,
        bag: g.bag, boxes: g.boxes
      };
    });
  }

  /* ---------- v2.1 친구 방번호 2~4명 실시간 라운딩 (순수 함수) ---------- */
  // 방번호: PG + 4자리 숫자/대문자 (혼동 글자 I·O·0·1 제외 32문자 → 32^4 ≈ 105만 가지)
  var FRIEND_MAX_PLAYERS = 4;
  var FRIEND_META_NAME = '__ROOM__';
  var FRIEND_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function normalizeRoomCode(input) {
    var v = String(input == null ? '' : input).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (v.length === 4 && !/^PG/.test(v)) v = 'PG' + v;   // 숫자/영문 4자리만 넣으면 PG 자동 접두
    if (v.length > 6) v = v.slice(0, 6);
    return v;
  }
  // 6자리 PG**** 전체 허용 — 친구 방(PG4829)과 기존 랜덤 매칭 예약 방(PGAMEK) 모두 포함
  function isValidRoomCode(code) {
    return /^PG[A-Z0-9]{4}$/.test(String(code == null ? '' : code).toUpperCase());
  }
  function generateFriendCode(rng) {
    rng = rng || Math.random;
    var reserved = D && D.SUPABASE ? String(D.SUPABASE.rankingRoom || 'PGMRK1') : 'PGMRK1';
    for (var tries = 0; tries < 24; tries++) {
      var code = 'PG';
      for (var i = 0; i < 4; i++) code += FRIEND_ALPHABET[Math.floor(rng() * FRIEND_ALPHABET.length) % FRIEND_ALPHABET.length];
      if (/^PGAME/.test(code)) continue;         // 랜덤 매칭 예약 방(PGAME*)과 충돌 회피
      if (code === reserved) continue;           // 전국 랭킹전 예약 방(PGMRK1)과 충돌 회피
      return code;
    }
    return 'PG' + FRIEND_ALPHABET[Math.floor(rng() * FRIEND_ALPHABET.length) % FRIEND_ALPHABET.length] + 'Z' + Math.floor(rng() * 89 + 10);
  }
  function parseFriendRow(r) {
    var m = (r && r.holes_json && typeof r.holes_json === 'object') ? r.holes_json : {};
    var scores = Array.isArray(m.scores) ? m.scores.map(function (v) { return Number(v) || 0; }) : [];
    var total = Number(r && r.total_strokes);
    if (!isFinite(total) || total < 0) total = 0;
    if (!total && scores.length) total = scores.reduce(function (s, v) { return s + v; }, 0);
    var holesDone = Number(r && r.holes_done);
    if (!isFinite(holesDone) || holesDone < 0) holesDone = scores.length;
    return {
      rowId: (r && r.id) || null, isMeta: !!(m.friend && m.meta), pid: String(m.pid || ''),
      name: String((r && r.player_name) || ''), group: String((r && r.group_name) || ''),
      gender: m.gender === 'f' ? 'f' : (m.gender === 'm' ? 'm' : null), age: m.age || null,
      color: m.color || '#7FD4F5', session: String(m.session || ''), scores: scores,
      total: total, holesDone: holesDone, parDone: Number(m.parDone) || 0,
      finished: !!m.finished, joinedAt: Number(m.joinedAt) || 0, updatedAt: (r && r.updated_at) || '', meta: m
    };
  }
  // Supabase tournament_scores 행 목록 → { meta, metaRowId, session, players[] }
  // 규칙: meta 행(__ROOM__ · holes_json.meta=1)의 session과 같은 행만 현재 방 멤버로 인정 (지난 라운드 행 무시)
  function friendRoomFromRows(rows) {
    var list = (Array.isArray(rows) ? rows : []).map(parseFriendRow);
    var metaRow = null;
    for (var i = 0; i < list.length; i++) if (list[i].isMeta) metaRow = list[i]; // 마지막(= 최신) meta 행 우선
    var meta = null;
    if (metaRow) {
      var mm = metaRow.meta;
      meta = {
        session: metaRow.session, hostPid: String(mm.hostPid || ''), hostName: String(mm.hostName || ''),
        started: !!mm.started, startedAt: Number(mm.startedAt) || 0,
        courseKey: ['A', 'B', 'C'].indexOf(mm.courseKey) >= 0 ? mm.courseKey : 'A', holes: Number(mm.holes) === 18 ? 18 : 9,
        aiFill: !!mm.aiFill, roster: Array.isArray(mm.players) ? mm.players : null
      };
    }
    var session = meta ? meta.session : '';
    var byPid = {}, order = [];
    list.forEach(function (p) {
      if (p.isMeta || !p.pid) return;
      if (session && p.session && p.session !== session) return;
      if (!byPid[p.pid]) { byPid[p.pid] = p; order.push(p.pid); return; }
      // 같은 pid 중복 행(재입장 등)은 최신 updated_at 우선
      if (String(p.updatedAt) >= String(byPid[p.pid].updatedAt)) byPid[p.pid] = p;
    });
    var players = order.map(function (pid) { return byPid[pid]; });
    players.sort(function (a, b) { if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt; return String(a.updatedAt).localeCompare(String(b.updatedAt)); });
    return { meta: meta, metaRowId: metaRow ? metaRow.rowId : null, session: session, players: players };
  }
  // 입장 가능 판정: 정원 초과(5번째) · 이미 시작 · 정상
  function friendCheckJoin(room, opts) {
    opts = opts || {};
    var pid = String(opts.pid || '');
    var players = (room && room.players) || [];
    var already = players.some(function (p) { return p.pid === pid; });
    if (room && room.meta && room.meta.started && !already) return { ok: false, reason: 'started', message: '이미 라운딩이 시작된 방이에요. 방장에게 새 방을 부탁해 주세요.' };
    if (!already && players.length >= FRIEND_MAX_PLAYERS) return { ok: false, reason: 'full', message: '정원이 4명 모두 찼어요' };
    return { ok: true, reason: null, count: already ? players.length : players.length + 1 };
  }
  // 방장 시작 계획: 실제 친구 2~4명 그대로, aiFill이면 모자란 자리만 AI로 채워 4명
  function friendStartPlan(opts) {
    opts = opts || {};
    var hostPid = String(opts.hostPid || '');
    var seen = {}, uniq = [];
    ((opts.players) || []).forEach(function (p) {
      if (!p || !p.pid || p.isAI || seen[p.pid]) return;
      seen[p.pid] = 1; uniq.push(p);
    });
    uniq = uniq.slice(0, FRIEND_MAX_PLAYERS);
    if (!uniq.length) return { ok: false, reason: 'empty', message: '방에 플레이어가 없어요' };
    var aiFill = !!opts.aiFill;
    if (uniq.length < 2 && !aiFill) return { ok: false, reason: 'need-two', count: uniq.length, message: '친구가 한 명 더 들어오면 시작할 수 있어요 (2명부터)' };
    var ageOk = ['child', 'youth', 'middle', 'senior'];
    var out = uniq.map(function (p) {
      var g = p.gender === 'f' ? 'f' : 'm';
      var a = ageOk.indexOf(p.age) >= 0 ? p.age : 'youth';
      return { pid: String(p.pid), name: String(p.name || '골퍼').slice(0, 12), gender: g, age: a, portraitKey: g + '_' + a, color: p.color || '#7FD4F5', isAI: false, host: String(p.pid) === hostPid };
    });
    var aiCount = 0;
    if (aiFill && out.length < FRIEND_MAX_PLAYERS) {
      var fill = matchingFill({
        joined: out.map(function (p) { return { id: p.pid, name: p.name, gender: p.gender, age: p.age }; }),
        timerExpired: true, rng: opts.rng || Math.random, seedSuffix: 'f' + (opts.session || '')
      });
      fill.aiAdded.forEach(function (a, i) {
        out.push({ pid: 'ai_' + i + '_' + (opts.session || 'f'), name: a.name, gender: a.gender, age: a.age, portraitKey: a.portraitKey, color: a.color || '#7FD4F5', isAI: true, host: false });
        aiCount++;
      });
    }
    return { ok: true, players: out, realCount: uniq.length, aiCount: aiCount, total: out.length };
  }
  // 시작된 로스터 → 이 폰에서 실제로 칠 로컬 선수(나 + AI 채움). 다른 실사용자 친구는 각자 폰에서 치고 네트워크로 동기화
  function friendLocalPlayers(roster, myPid) {
    var out = [];
    (roster || []).forEach(function (p, i) {
      if (!p) return;
      if (p.isAI) { out.push({ id: 'ai_fr_' + i, name: p.name, gender: p.gender, age: p.age, isAI: true, color: p.color || '#7FD4F5' }); return; }
      if (String(p.pid) === String(myPid)) {
        out.unshift({ id: 'me', name: p.name, gender: p.gender, age: p.age, isAI: false, color: p.color || '#FFFFFF', pid: p.pid });
      }
    });
    return out;
  }
  // 실시간 순위: 로컬 선수(나·AI) + 같은 방 친구들의 서버 진행도(total·holesDone·parDone)를 합쳐 타수-파(toPar) 순 정렬
  function friendStandings(localPlayers, remotes, parList) {
    var pars = Array.isArray(parList) ? parList : [];
    var out = [];
    function parSum(n) { var s = 0; for (var i = 0; i < n && i < pars.length; i++) s += Number(pars[i]) || 0; return s; }
    (localPlayers || []).forEach(function (p) {
      var sc = Array.isArray(p.scores) ? p.scores : [];
      var total = 0, done = 0;
      sc.forEach(function (v) { if (v != null && !isNaN(v)) { total += Number(v); done++; } });
      var inProgress = !p.holedOut && Number(p.strokes) > 0;
      if (inProgress) total += Number(p.strokes);
      var pd = parSum(done);
      out.push({
        pid: String(p.pid || p.id), id: p.id || null, name: p.name, color: p.color, isMe: p.id === 'me', isAI: !!p.isAI, isRemote: false,
        total: total, holesDone: done, parDone: pd, toPar: done ? total - pd : null, finished: !!p.finished, inProgress: inProgress
      });
    });
    (remotes || []).forEach(function (r) {
      if (!r || r.isMeta || !r.pid) return;
      var done = Number(r.holesDone) || 0;
      var pd = Number(r.parDone) || parSum(done);
      var total = Number(r.total) || 0;
      out.push({
        pid: String(r.pid), id: null, name: r.name, color: r.color || '#7FD4F5', isMe: false, isAI: false, isRemote: true,
        total: total, holesDone: done, parDone: pd, toPar: done ? total - pd : null, finished: !!r.finished, inProgress: false
      });
    });
    out.sort(function (a, b) {
      var an = a.toPar == null, bn = b.toPar == null;
      if (an !== bn) return an ? 1 : -1;
      if (!an && a.toPar !== b.toPar) return a.toPar - b.toPar;
      if (a.holesDone !== b.holesDone) return b.holesDone - a.holesDone;
      if (a.total !== b.total) return a.total - b.total;
      if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
      return String(a.name).localeCompare(String(b.name));
    });
    out.forEach(function (r, i) { r.rank = i + 1; });
    return out;
  }

  /* ---------- 내보내기 ---------- */
  var Engine = {
    PENALTY_STROKES: PENALTY_STROKES, RELIEF_CLUBS: RELIEF_CLUBS, CLUB_MAX_LEN_CM: CLUB_MAX_LEN_CM,
    RELIEF_RADIUS_M: RELIEF_RADIUS_M, GREEN_RADIUS_M: GREEN_RADIUS_M, SWEET_BAND: SWEET_BAND,
    MAX_ACC_DEG: MAX_ACC_DEG, AIM_MAX_RAD: AIM_MAX_RAD, HOLE_PLAY_RANGE: HOLE_PLAY_RANGE,
    SHORT_GAME_DIST_M: SHORT_GAME_DIST_M, SHORT_GAME_MIN_MAX_M: SHORT_GAME_MIN_MAX_M, SHORT_GAME_SCALE: SHORT_GAME_SCALE,
    GREEN_BEHIND_BUFFER_M: GREEN_BEHIND_BUFFER_M, GREEN_SIDE_EXTRA_M: GREEN_SIDE_EXTRA_M,
    MAX_STROKES_PER_HOLE: MAX_STROKES_PER_HOLE, OB_BOUNCE_M: OB_BOUNCE_M,
    CARRY_FRAC: CARRY_FRAC, APEX_MAX: APEX_MAX, APEX_MIN: APEX_MIN,
    PENALTY_EVENTS: PENALTY_EVENTS,
    LS_PROFILE: LS_PROFILE, LS_SETTINGS: LS_SETTINGS, LS_STATS: LS_STATS, LS_RANK_LOCAL: LS_RANK_LOCAL, LS_GEAR: LS_GEAR,
    TIMING_PERIOD_MS: TIMING_PERIOD_MS, TIMING_ZONES: TIMING_ZONES, TIMING_ERR_DEG: TIMING_ERR_DEG, CURVE_MAX_FRAC: CURVE_MAX_FRAC,
    GEAR_MAX_LV: GEAR_MAX_LV, timingNeedle: timingNeedle, judgeTiming: judgeTiming, curveLateral: curveLateral, curveLabel: curveLabel,
    gearItems: gearItems, gearItemOf: gearItemOf, gearKeyOf: gearKeyOf, defaultGear: defaultGear, sanitizeGear: sanitizeGear,
    loadGear: loadGear, saveGear: saveGear, gearStatAt: gearStatAt, gearItemAt: gearItemAt, gearBonuses: gearBonuses,
    gearUpgradeCost: gearUpgradeCost, upgradeGear: upgradeGear, awardRoundRewards: awardRoundRewards, openRewardBox: openRewardBox, tourStatus: tourStatus,
    makeRng: makeRng, shuffle: shuffle, clamp: clamp, clamp01: clamp01, hypot2: hypot2,
    defaultCustom: defaultCustom, portraitLook: portraitLook, sanitizeCustom: sanitizeCustom, loadCustom: loadCustom, saveCustom: saveCustom,
    portraitKeyOf: portraitKeyOf, customizeColors: customizeColors, golferModelSpec: golferModelSpec, mixHex: mixHex,
    courseOf: courseOf, courseLabel: courseLabel, courseName: courseName, coursePairFor: coursePairFor, holeDefOf: holeDefOf,
    defaultSettings: defaultSettings, sanitizeSettings: sanitizeSettings, loadSettings: loadSettings, saveSettings: saveSettings,
    defaultStats: defaultStats, loadStats: loadStats, saveStats: saveStats, recordRound: recordRound,
    applyPenalty: applyPenalty, reliefPosition: reliefPosition,
    clampToSafeArea: clampToSafeArea, safeReliefPosition: safeReliefPosition, aimBaseToCup: aimBaseToCup,
    obLimitAt: obLimitAt, obBehindOf: obBehindOf,
    shotModeOf: shotModeOf, shotConfigFor: shotConfigFor, shotEndpoint: shotEndpoint, findInBoundsPoint: findInBoundsPoint,
    shotFlightProfile: shotFlightProfile, shotTrajectory: shotTrajectory,
    holeStrokeLimit: holeStrokeLimit, holeLimitInfo: holeLimitInfo,
    buildHole: buildHole, centerX: centerX, centerXOf: centerXOf, classifyLie: classifyLie,
    distToCup: distToCup, slopeDelta: slopeDelta, slopeLabel: slopeLabel, windLabel: windLabel, windEffect: windEffect,
    computeTeeOrder: computeTeeOrder, farthestFirst: farthestFirst,
    backCountCompare: backCountCompare, rankPlayers: rankPlayers, holeScoreName: holeScoreName,
    distanceForPower: distanceForPower, powerForDistance: powerForDistance, evaluateShot: evaluateShot,
    generateRoomCode: generateRoomCode, isReservedRoomCode: isReservedRoomCode, isFriendCode: isFriendCode,
    matchingFill: matchingFill, makeAIGroup: makeAIGroup,
    FRIEND_MAX_PLAYERS: FRIEND_MAX_PLAYERS, FRIEND_META_NAME: FRIEND_META_NAME, FRIEND_ALPHABET: FRIEND_ALPHABET,
    normalizeRoomCode: normalizeRoomCode, isValidRoomCode: isValidRoomCode, generateFriendCode: generateFriendCode,
    parseFriendRow: parseFriendRow, friendRoomFromRows: friendRoomFromRows, friendCheckJoin: friendCheckJoin,
    friendStartPlan: friendStartPlan, friendLocalPlayers: friendLocalPlayers, friendStandings: friendStandings,
    sortRankingRows: sortRankingRows, mergeRanking: mergeRanking, seasonTimeOf: seasonTimeOf
  };

  global.PG_ENGINE = Engine;
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
