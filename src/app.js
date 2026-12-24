/* ============================================================
   파크게임 · 리얼 파크골프 — 앱 컨트롤러 (app.js)
   ============================================================ */
(function (global) {
  'use strict';

  var D = global.PG_DATA, E = global.PG_ENGINE, SC = global.PGScene, AS = global.PG_ASSETS || {};
  var AU = global.PG_AUDIO || null;
  var doc = global.document;
  var $ = function (id) { return doc.getElementById(id); };
  var storage = (function () { try { return global.localStorage; } catch (e) { return null; } })();

  var CHARGE_MS = 950;          // 꾹 누르면 0→100% 충전 시간
  var MIN_POWER = 0.08;         // 너무 짧게 떼면 취소
  var SINK_R = 0.72;            // 홀컵 컵인 반경(m)
  var AIM_LIMIT = 58 * Math.PI / 180;
  var TAP_MS = 220;             // 샷 버튼 짧은 탭(≤220ms) = 게이지 예약 세기로 바로 발사
  var PRESET_MIN_POWER = 0.05;  // 게이지 직접 조절 최소 5%
  var REF_MS = 3400, TERM_MS = 3000, EMOJI_MS = 2600, CELE_MS = 1500;

  var A = {
    screen: 'lobby',
    custom: E.loadCustom(storage),
    settings: E.loadSettings(storage),
    stats: E.loadStats(storage),
    scene: null, preview: null,
    round: null, result: null, matching: null,
    rank: { rows: [], source: 'local', filter: 'all', loaded: false, busy: false },
    glossaryTab: 'guide', glossaryQ: '',
    charge: { holding: false, t0: 0, power: 0, raf: 0 },
    gauge: { dragging: false, pointerId: null },
    gear: E.loadGear(storage), gearTab: 'club',
    curve: 0,
    timing: { pos: 0.5, override: null, raf: 0, last: null },
    tourIndex: 0,
    weather: 'clear',
    audioScene: 'lobby',
    friend: null,
    friendLive: { timer: 0, busy: false, remotes: [], meta: null, online: null, note: '' },
    uiLoop: 0,
    timers: {},
    dev: {}
  };

  /* ---------- 유틸 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function now() { return (global.performance && global.performance.now) ? global.performance.now() : Date.now(); }
  function setTimer(key, fn, ms) { clearTimeout(A.timers[key]); A.timers[key] = setTimeout(fn, ms); }
  function clearTimer(key) { clearTimeout(A.timers[key]); A.timers[key] = 0; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(d) {
    d = d || new Date();
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function ageLabel(age) { for (var i = 0; i < D.AGES.length; i++) if (D.AGES[i].id === age) return D.AGES[i].label; return age; }
  function genderLabel(g) { return g === 'f' ? '여' : '남'; }
  function tagOf(gender, age) { return genderLabel(gender) + ' · ' + ageLabel(age); }
  function portraitFor(key) {
    return (AS.portraits && (AS.portraits[key] || AS.portraits.f_youth)) || '';
  }
  function hexOfBall(ballId) {
    for (var i = 0; i < D.BALL_COLORS.length; i++) if (D.BALL_COLORS[i].id === ballId) return D.BALL_COLORS[i].hex;
    return '#FFFFFF';
  }
  function findBy(arr, key, val) { for (var i = 0; i < arr.length; i++) if (arr[i][key] === val) return arr[i]; return null; }
  function toast(msg, ms, big) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg;
    if (big) t.classList.add('big'); else t.classList.remove('big');
    t.classList.add('show');
    setTimer('toast', function () { t.classList.remove('show'); t.classList.remove('big'); }, ms || 2200);
  }
  function openSheet(id) { var n = $(id); if (n) n.classList.add('open'); }
  function closeSheet(id) { var n = $(id); if (n) n.classList.remove('open'); }
  function closeAllSheets() { doc.querySelectorAll('.sheet.open').forEach(function (n) { n.classList.remove('open'); }); }

  /* ---------- 사운드 (v1.3: audio.js — 나무 클럽 타격음 + 실제 악기 MP3 BGM 계절·날씨·시간대 차별화) ---------- */
  function sfxOn() { return !!(A.settings && A.settings.sfxOn); }
  function bgmOn() { return !!(A.settings && A.settings.bgmOn); }
  var Sound = {
    ensure: function () { return (AU && AU.ensure) ? AU.ensure() : null; },
    // v2.1: 홈(로비·내 골퍼·랭킹·도감·친구 대기실) = 차분한 evening · 인게임 라운딩 = 낮 sunny / 노을·밤 evening
    setScene: function (scene) {
      A.audioScene = scene === 'play' ? 'play' : 'lobby';
      if (AU && AU.setScene) { try { AU.setScene(A.audioScene); } catch (e) {} }
    },
    unlock: function () {
      if (!AU) return;
      var st = lobbyTheme();
      AU.unlock(st.season, st.time, A.audioScene);
      if (AU.setEnabled) AU.setEnabled(sfxOn(), bgmOn());
      if (AU.setWeather) AU.setWeather(A.weather || 'clear');
      if (bgmOn() && AU.setBgm) AU.setBgm(st.season, st.time, true, A.weather || 'clear', A.audioScene);
      else if (AU.stopBgm) AU.stopBgm();
      if (AU.preload) { try { AU.preload(); } catch (e) {} }
    },
    applySettings: function () {
      if (!AU || !AU.setEnabled) return;
      AU.setEnabled(sfxOn(), bgmOn());
      var st = lobbyTheme();
      if (AU.setWeather) AU.setWeather(A.weather || 'clear');
      if (bgmOn()) AU.setBgm(st.season, st.time, true, A.weather || 'clear', A.audioScene);
      else AU.stopBgm();
    },
    syncTheme: function (season, time, weather) {
      if (!AU) return;
      if (weather !== undefined && weather !== null) A.weather = weather;
      if (!bgmOn()) { AU.stopBgm(); return; }
      if (AU.state && !AU.state().hasCtx) return;   // 첫 터치 전에는 unlock 때 시작
      if (AU.setWeather) AU.setWeather(A.weather || 'clear');
      AU.setBgm(season, time, true, A.weather || 'clear', A.audioScene);
    },
    // v1.3: 라운드 바람 세기로 날씨 분위기('windy'/'clear')를 유추해 BGM 톤을 바꿔준다
    syncWind: function (wind) {
      if (!AU) return;
      var w = AU.weatherFromWind ? AU.weatherFromWind(wind) : 'clear';
      if (w === A.weather) return;
      A.weather = w;
      if (AU.state && !AU.state().hasCtx) return;
      if (bgmOn() && AU.setWeather) AU.setWeather(w);
    },
    tone: function (freq, dur, type, gain, delay, slideTo) {
      if (!AU || !sfxOn()) return;
      var ctx = AU.ensure(); if (!ctx) return;
      AU.playRecipe('click');
      try {
        var t0 = ctx.currentTime + (delay || 0);
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo && o.frequency.exponentialRampToValueAtTime) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        if (g.gain.exponentialRampToValueAtTime) { g.gain.exponentialRampToValueAtTime(gain || 0.12, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); }
        o.connect(g); g.connect(ctx.destination);
        o.start(t0); o.stop(t0 + dur + 0.02);
      } catch (e) {}
    },
    noise: function () { /* v1.2: 날카로운 화투 찰싹 노이즈 제거 — audio.js 레시피 사용 */ },
    click: function () { if (AU && sfxOn()) AU.click(); },
    hit: function (power) { if (AU && sfxOn()) AU.hit(power); },
    putt: function () { if (AU && sfxOn()) AU.putt(); },
    roll: function (power, scale) { if (AU && sfxOn()) AU.roll(power, scale); },
    cupIn: function () { if (AU && sfxOn()) AU.cupIn(); },
    penalty: function () { if (AU && sfxOn()) AU.penalty(); },
    holeOut: function (key) { if (AU && sfxOn()) AU.holeOut(key); },
    match: function () { if (AU && sfxOn()) AU.match(); },
    cheer: function () { if (AU && sfxOn()) AU.cheer(); }
  };

  /* ---------- v2.1.1: 홈버튼·백그라운드 전환 시 BGM 즉시 완전 정지 ----------
     · visibilitychange(hidden) · pagehide · blur · Capacitor App appStateChange(!isActive) → 즉시 정지
     · 네이티브 MainActivity.onPause/onStop 이 window.__pgPauseAudio() 를 직접 호출하고,
       Android WebView 가 백그라운드일 때 WebView.onPause() 로 렌더링·타이머를 멈춘다.
     · 다시 foreground(visible / focus / isActive) 일 때만, 사용자가 BGM ON 이었으면 재개 */
  var AudioBg = { paused: false };
  function pauseAudioForBackground() {
    if (AudioBg.paused) return;
    AudioBg.paused = true;
    try { if (AU && AU.pauseForBackground) AU.pauseForBackground(); } catch (e) {}
  }
  function resumeAudioFromBackground(force) {
    if (!AudioBg.paused) return;
    // 아직 화면에 보이지 않으면(백그라운드) 재개하지 않는다 — force(네이티브 isActive=true)만 예외
    if (!force && (doc.hidden || doc.visibilityState === 'hidden')) return;
    AudioBg.paused = false;
    try { if (AU && AU.resumeFromBackground) AU.resumeFromBackground(); } catch (e) {}
  }
  function bindBackgroundAudio() {
    global.__pgPauseAudio = pauseAudioForBackground;
    global.__pgResumeAudio = function () { resumeAudioFromBackground(true); };
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden || doc.visibilityState === 'hidden') pauseAudioForBackground();
      else resumeAudioFromBackground(true);
    });
    global.addEventListener('pagehide', pauseAudioForBackground);
    global.addEventListener('blur', pauseAudioForBackground);
    global.addEventListener('pageshow', function () { if (!doc.hidden) resumeAudioFromBackground(); });
    global.addEventListener('focus', function () { if (!doc.hidden) resumeAudioFromBackground(); });
    // Capacitor App 플러그인 appStateChange (네이티브 onStop/onResume → JS 이벤트)
    try {
      var Cap = global.Capacitor;
      if (Cap && appStateAvailable()) {
        var onState = function (st) {
          if (!st) return;
          if (st.isActive === false) pauseAudioForBackground();
          else if (st.isActive) resumeAudioFromBackground(true);
        };
        if (typeof Cap.addListener === 'function') Cap.addListener('App', 'appStateChange', onState);
        else {
          var App = capNativePlugin('App');
          if (App && App.addListener) App.addListener('appStateChange', onState);
        }
      }
    } catch (e) {}
  }

  /* ---------- Supabase REST (새 SQL 없이 기존 테이블 사용) ---------- */
  function sbHeaders(extra) {
    var h = { apikey: D.SUPABASE.key, Accept: 'application/json' };
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }
  function sbReq(path, opts) {
    opts = opts || {};
    if (typeof fetch !== 'function') return Promise.reject(new Error('no-fetch'));
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opts.timeout || 4500) : 0;
    var headers = sbHeaders(opts.headers);
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.prefer) headers.Prefer = opts.prefer;
    return fetch(D.SUPABASE.url + '/rest/v1/' + path, {
      method: opts.method || 'GET', headers: headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      return res.text().then(function (txt) {
        var data = null; if (txt) { try { data = JSON.parse(txt); } catch (e) { data = null; } }
        if (!res.ok) { var err = new Error((data && (data.message || data.error)) || ('HTTP ' + res.status)); err.status = res.status; err.code = data && data.code; throw err; }
        return data;
      });
    }, function (e) { clearTimeout(timer); throw e; });
  }

  /* ============================================================
     화면 전환 & 탭바
     ============================================================ */
  function showScreen(name) {
    doc.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'scr-' + name); });
    A.screen = name;
    var showTab = ['lobby', 'customize', 'ranking', 'glossary'].indexOf(name) >= 0;
    $('tabbar').classList.toggle('hidden', !showTab);
    doc.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.dataset.tab === name); });
    // v2.1: 홈·메뉴·대기실은 차분한 evening BGM, 인게임 라운딩은 시간대별 BGM으로 부드럽게 전환
    if (name === 'play') Sound.setScene('play'); else Sound.setScene('lobby');
    if (name !== 'play') stopFriendLive();
    if (name === 'lobby') { renderLobby(); if (A.scene) A.scene.pause(); }
    if (name === 'customize') { initPreview(); renderCustomize(); renderGear(); if (A.scene) A.scene.pause(); }
    if (name === 'ranking') { renderRanking(); loadRanking(); if (A.scene) A.scene.pause(); }
    if (name === 'glossary') { renderGlossary(); if (A.scene) A.scene.pause(); }
    if (name === 'play') { ensureScene(); if (A.scene) A.scene.resume(); startUiLoop(); startTimingLoop(); }
    if (name === 'result' || name === 'matching') { if (A.scene) A.scene.pause(); }
    if (name !== 'play') { stopUiLoop(); stopTimingLoop(); }
  }

  /* ============================================================
     로비
     ============================================================ */
  function lobbyTheme() {
    var st = E.seasonTimeOf(A.settings, new Date());
    return st;
  }
  function renderLobby() {
    var c = A.custom, st = lobbyTheme();
    var seasonMeta = findBy(D.SEASONS, 'id', st.season) || D.SEASONS[0];
    var timeMeta = findBy(D.TIMES, 'id', st.time) || D.TIMES[1];
    var hero = $('lobbyHero');
    hero.dataset.season = st.season; hero.dataset.time = st.time;
    $('lobbyWeatherPill').textContent = seasonMeta.icon + ' ' + seasonMeta.label + ' · ' + timeMeta.icon + ' ' + timeMeta.label + (st.autoSeason || st.autoTime ? ' (자동)' : '');
    $('lobbyPortrait').src = portraitFor(E.portraitKeyOf(c));
    $('lobbyNick').textContent = c.nick;
    $('lobbyTag').textContent = genderLabel(c.gender) + ' · ' + ageLabel(c.age);
    $('statRounds').textContent = A.stats.rounds || 0;
    $('statBest9').textContent = A.stats.best9 == null ? '-' : A.stats.best9;
    $('statHio').textContent = A.stats.holesInOne || 0;
    $('btnMuteLobby').textContent = (A.settings.sfxOn || A.settings.bgmOn) ? '🔊' : '🔇';
    var curCourse = D.COURSES[A.settings.course] || D.COURSES.A;
    var pill = $('lobbyCoursePill'); if (pill) pill.textContent = '초급 · 중급 · 고급 코스';
    var pair = E.coursePairFor(A.settings.course);
    var h18 = $('chipHoles18'); if (h18) h18.textContent = '18홀 (' + E.courseLabel(pair[0]) + '+' + E.courseLabel(pair[1]) + ')';
    // 설정 칩
    doc.querySelectorAll('#setCourseChips .chip').forEach(function (b) { b.classList.toggle('active', b.dataset.course === A.settings.course); });
    doc.querySelectorAll('#setHolesChips .chip').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.holes) === A.settings.holes); });
    // v1.2: 효과음·배경음악 개별 ON/OFF 토글
    var cs = $('chipSfx'), cb = $('chipBgm');
    if (cs) { cs.textContent = '🔊 효과음 ' + (A.settings.sfxOn ? 'ON' : 'OFF'); cs.classList.toggle('active', !!A.settings.sfxOn); }
    if (cb) { cb.textContent = '🎵 배경음악 ' + (A.settings.bgmOn ? 'ON' : 'OFF'); cb.classList.toggle('active', !!A.settings.bgmOn); }
    Sound.syncTheme(st.season, st.time);
    renderTours();
    // 계절/시간 칩 (동적)
    var sbox = $('setSeasonChips');
    if (!sbox.dataset.built) {
      sbox.innerHTML = '<button class="chip" data-season="auto">자동</button>' + D.SEASONS.map(function (s) {
        return '<button class="chip" data-season="' + s.id + '">' + s.icon + ' ' + s.label + '</button>';
      }).join('');
      sbox.dataset.built = '1';
      sbox.addEventListener('click', function (e) {
        var b = e.target.closest('[data-season]'); if (!b) return;
        A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { season: b.dataset.season }));
        Sound.click(); renderLobby();
      });
    }
    var tbox = $('setTimeChips');
    if (!tbox.dataset.built) {
      tbox.innerHTML = '<button class="chip" data-time="auto">자동</button>' + D.TIMES.map(function (t) {
        return '<button class="chip" data-time="' + t.id + '">' + t.icon + ' ' + t.label + '</button>';
      }).join('');
      tbox.dataset.built = '1';
      tbox.addEventListener('click', function (e) {
        var b = e.target.closest('[data-time]'); if (!b) return;
        A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { time: b.dataset.time }));
        Sound.click(); renderLobby();
      });
    }
    doc.querySelectorAll('#setSeasonChips .chip').forEach(function (b) { b.classList.toggle('active', b.dataset.season === A.settings.season); });
    doc.querySelectorAll('#setTimeChips .chip').forEach(function (b) { b.classList.toggle('active', b.dataset.time === A.settings.time); });
  }

  /* ============================================================
     v2.0 로비: 슈퍼크루 투어 캐러셀 · 보상 가방 · 4인 크루 파티 원탭
     ============================================================ */
  function gearCardTotal(g) {
    var n = 0; E.gearItems().forEach(function (it) { n += (g.cards && g.cards[it.key]) || 0; }); return n;
  }
  function updateTourDots() {
    var box = $('tourCarousel'), dots = $('tourDots'); if (!box || !dots) return;
    var w = box.clientWidth || 360;
    var cards = box.querySelectorAll('.tour-card').length || 3;
    var idx = clamp(Math.round(box.scrollLeft / (w * 0.89 + 9)), 0, cards - 1);
    A.tourIndex = idx;
    Array.prototype.forEach.call(dots.children, function (d, i) { d.classList.toggle('on', i === idx); });
  }
  function renderTours() {
    var box = $('tourCarousel'); if (!box) return;
    var g = A.gear || E.defaultGear();
    var lc = $('lobbyCoins'), lk = $('lobbyCards');
    if (lc) lc.textContent = '🪙 ' + g.coins;
    if (lk) lk.textContent = '🎴 ' + gearCardTotal(g);
    var list = E.tourStatus(g);
    box.innerHTML = list.map(function (t) {
      var bagPct = Math.max(0, Math.min(100, t.bag));
      return '<div class="tour-card" data-tour="' + t.key + '" style="--tac:' + t.accent + '">' +
        (t.complete ? '<span class="tc-badge">완주 🏆</span>' : '') +
        '<div class="tc-top"><div class="tc-icon">' + t.icon + '</div><div class="tc-titles">' +
        '<div class="tc-name">' + esc(t.name) + ' <span class="tc-course">· ' + esc(t.course) + '</span></div>' +
        '<div class="tc-desc">' + esc(t.desc) + '</div></div></div>' +
        '<div class="tc-bars">' +
        '<div class="tc-bar-row"><span class="lbl">🏆 트로피</span><div class="tc-track"><div class="tc-fill" style="width:' + t.pct + '%"></div></div><span class="tc-val">' + t.trophies + '/' + t.goal + '</span></div>' +
        '<div class="tc-bar-row"><span class="lbl">🎁 보상 가방</span><div class="tc-track"><div class="tc-fill bag" style="width:' + bagPct + '%"></div></div><span class="tc-val">' + bagPct + '/100</span></div>' +
        '</div>' +
        (t.boxes > 0 ? '<div class="tc-actions"><button class="tc-btn box" data-box-open="1">🎁 보상 가방 열기 (' + t.boxes + '개)</button></div>' : '') +
        '<div class="tc-actions">' +
        '<button class="tc-btn gold" data-tour-play="' + t.key + '">🏆 ' + esc(t.name) + ' 도전</button>' +
        '<button class="tc-btn crew" data-crew-party="' + t.key + '">👥 4인 크루 파티</button>' +
        '</div></div>';
    }).join('');
    var dots = $('tourDots');
    if (dots && !dots.dataset.built) { dots.innerHTML = '<i class="on"></i><i></i><i></i>'; dots.dataset.built = '1'; }
    updateTourDots();
  }
  function bindTours() {
    var car = $('tourCarousel'); if (!car) return;
    car.addEventListener('scroll', function () { updateTourDots(); });
    car.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tour-play],[data-crew-party],[data-box-open]'); if (!b) return;
      Sound.click();
      if (b.hasAttribute('data-box-open')) { openRewardBoxModal(); return; }
      if (b.hasAttribute('data-crew-party')) {
        var kc = b.dataset.crewParty;
        A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { course: kc, holes: 9 }));
        startRound({ mode: 'group', courseKey: kc, holes: 9, crewParty: true });
        return;
      }
      var k = b.dataset.tourPlay;
      A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { course: k, holes: 9 }));
      startRound({ mode: 'tournament', courseKey: k, holes: 9 });
    });
  }

  function bindLobby() {
    $('lobbyHeroImg').src = AS.hero || '';
    $('btnMuteLobby').onclick = function () {
      var anyOn = A.settings.sfxOn || A.settings.bgmOn;
      A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { sfxOn: !anyOn, bgmOn: !anyOn }));
      Sound.applySettings(); renderLobby();
      toast(anyOn ? '전체 소리를 껐어요 🔇' : '효과음·배경음악을 켰어요 🔊');
    };
    var sndBox = $('setSoundChips');
    if (sndBox) sndBox.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sfx-toggle],[data-bgm-toggle]'); if (!b) return;
      Sound.ensure();
      if (b.hasAttribute('data-sfx-toggle')) {
        A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { sfxOn: !A.settings.sfxOn }));
        toast('효과음 ' + (A.settings.sfxOn ? 'ON 🔊' : 'OFF 🔇'), 900);
      } else {
        A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { bgmOn: !A.settings.bgmOn }));
        toast('배경음악 ' + (A.settings.bgmOn ? 'ON 🎵' : 'OFF 🔇'), 900);
      }
      Sound.applySettings(); renderLobby();
    });
    $('btnGoCustomize').onclick = function () { Sound.click(); showScreen('customize'); };
    $('lobbyProfileCard').addEventListener('click', function (e) { if (e.target.closest('button')) return; showScreen('customize'); });
    $('setCourseChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-course]'); if (!b) return;
      A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { course: b.dataset.course }));
      Sound.click(); renderLobby();
    });
    $('setHolesChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-holes]'); if (!b) return;
      A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { holes: Number(b.dataset.holes) }));
      Sound.click(); renderLobby();
    });
    $('btnModePractice').onclick = function () { Sound.click(); openPracticeSheet(); };
    $('btnModeMatch').onclick = function () { Sound.click(); startMatching('random'); };
    $('btnModeTournament').onclick = function () { Sound.click(); openTournamentSheet(); };
    $('btnOpenRanking').onclick = function () { Sound.click(); showScreen('ranking'); };
    if ($('btnLobbyGuide')) $('btnLobbyGuide').onclick = function () { Sound.click(); A.glossaryTab = 'guide'; showScreen('glossary'); };
    if ($('btnFriendCreate')) $('btnFriendCreate').onclick = function () { createFriendRoom(); };
    if ($('btnFriendJoin')) $('btnFriendJoin').onclick = function () { Sound.click(); openFriendJoinSheet(); };
    doc.querySelectorAll('.tab').forEach(function (t) { t.onclick = function () { Sound.click(); showScreen(t.dataset.tab); }; });
  }

  /* ---------- 모드 선택 시트(연습 / 대회) ---------- */
  function openPracticeSheet() {
    // 간단한 시트 재사용: sheetPause 대신 동적 시트 사용
    showModeSheet('연습하기', 'practice');
  }
  function openTournamentSheet() {
    showModeSheet('대회 참가', 'tournament');
  }
  var modeSheetEl = null;
  function ensureModeSheet() {
    if (modeSheetEl) return modeSheetEl;
    modeSheetEl = doc.createElement('div');
    modeSheetEl.className = 'sheet'; modeSheetEl.id = 'sheetMode';
    modeSheetEl.innerHTML = '<div class="sheet-card"><div class="sheet-head"><b id="modeSheetTitle"></b><button class="icon-btn" id="modeSheetClose">✕</button></div><div class="sheet-body" id="modeSheetBody"></div></div>';
    $('app').appendChild(modeSheetEl);
    $('modeSheetClose').onclick = function () { modeSheetEl.classList.remove('open'); };
    modeSheetEl.addEventListener('click', function (e) { if (e.target === modeSheetEl) modeSheetEl.classList.remove('open'); });
    return modeSheetEl;
  }
  function showModeSheet(title, kind) {
    var el = ensureModeSheet();
    $('modeSheetTitle').textContent = (kind === 'practice' ? '🎯 ' : '🏆 ') + title;
    var s = A.settings;
    var body = $('modeSheetBody');
    var head = '';
    if (kind === 'practice') {
      head = '<p class="sheet-sub">자유 1홀 반복 · 바람/계절/시간대를 즉시 바꿔 시험해요. (경기 기록·랭킹에는 반영되지 않아요)</p>' +
        '<div class="field-label" style="margin-top:6px">연습할 홀</div><div class="chips" id="prHoleChips" style="margin-top:6px">' +
        D.COURSES[s.course].holes.map(function (h, i) {
          var st = findBy(D.SEASONS, 'id', lobbyTheme().season) || D.SEASONS[0];
          return '<button class="chip' + (s.practiceHole === i + 1 ? ' active' : '') + '" data-phole="' + (i + 1) + '">' + (i + 1) + '홀 · 파' + h[1] + ' · ' + h[0] + 'm</button>';
        }).join('') + '</div>' +
        '<div class="opt-list" style="margin-top:12px">' +
        '<button class="opt-btn" id="prSoloBtn"><span>🎯 자유 1홀 연습 시작<small>' + D.COURSES[s.course].name + ' · 선택한 홀 반복</small></span><span class="opt-em">시작 ›</span></button>' +
        '<button class="opt-btn" id="prSolo9Btn"><span>🧍 혼자 연습 (9홀)<small>' + D.COURSES[s.course].name + ' · 9홀 한 바퀴</small></span><span class="opt-em">시작 ›</span></button>' +
        '<button class="opt-btn" id="prGroupBtn"><span>👥 4인 1조 AI 라운딩 (9홀)<small>나 + AI 골퍼 3명 · 공식 타순/원구 우선 그대로</small></span><span class="opt-em">시작 ›</span></button>' +
        '</div>';
    } else {
      head = '<p class="sheet-sub">9/18홀 공식 규정 엄격 적용 · 동타 시 백카운트 · 최종 금/은/동 트로피 시상 &amp; 인증샷 PNG · 전국 랭킹전 자동 등록!</p>' +
        '<div class="ob-pen" style="background:#FBF2D9;border-color:#E7D7AA;color:#7A5E17">🏆 ' + esc(E.courseName(s.course)) + ' · ' + (s.holes === 18 ? (function () { var pr = E.coursePairFor(s.course); return E.courseLabel(pr[0]) + '+' + E.courseLabel(pr[1]) + ' 18홀 (PAR 66)'; })() : '9홀 (PAR 33)') + '</div>' +
        '<div class="opt-list">' +
        '<button class="opt-btn" id="tourStartBtn"><span>🏆 대회 참가 시작<small>나 + AI 골퍼 3명 · 4인 1조 대회</small></span><span class="opt-em">입장 ›</span></button>' +
        '<button class="opt-btn" id="tourRankBtn"><span>🏅 전국 랭킹전 TOP 30<small>대회 참가 기록 순위표 보기</small></span><span class="opt-em">열기 ›</span></button>' +
        '</div>' +
        '<p class="pause-note">※ 대회 규정 제9조②: 동타는 백카운트(마지막 홀부터 6·3·1홀)로 순위를 정합니다.</p>';
    }
    body.innerHTML = head;
    if (kind === 'practice') {
      body.querySelectorAll('[data-phole]').forEach(function (b) {
        b.onclick = function () {
          A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { practiceHole: Number(b.dataset.phole) }));
          Sound.click(); showModeSheet('연습하기', 'practice');
        };
      });
      $('prSoloBtn').onclick = function () { modeSheetEl.classList.remove('open'); startRound({ mode: 'practice' }); };
      $('prSolo9Btn').onclick = function () { modeSheetEl.classList.remove('open'); startRound({ mode: 'solo', holes: 9 }); };
      $('prGroupBtn').onclick = function () { modeSheetEl.classList.remove('open'); startRound({ mode: 'group', holes: 9 }); };
    } else {
      $('tourStartBtn').onclick = function () { modeSheetEl.classList.remove('open'); startRound({ mode: 'tournament' }); };
      $('tourRankBtn').onclick = function () { modeSheetEl.classList.remove('open'); showScreen('ranking'); };
    }
    el.classList.add('open');
  }

  /* ============================================================
     내 골퍼 (커스터마이즈)
     ============================================================ */
  function initPreview() {
    if (A.preview) { A.preview.applyCustom(A.custom); return; }
    if (!SC || !SC.createPreview) return;
    A.preview = SC.createPreview($('customPreview'), { custom: A.custom });
    if (!A.preview) $('customPreview').innerHTML = '<div style="display:grid;place-items:center;height:100%;font-size:44px">🧍</div>';
  }
  function buildCustomizeStatic() {
    // 성별/연령 seg
    $('segGender').innerHTML = D.GENDERS.map(function (g) { return '<button class="seg-btn" data-gender="' + g.id + '">' + g.icon + ' ' + g.label + '</button>'; }).join('');
    $('segAge').innerHTML = D.AGES.map(function (a) { return '<button class="seg-btn" data-age="' + a.id + '">' + a.icon + ' ' + a.label + '</button>'; }).join('');
    $('portraitGrid').innerHTML = D.PORTRAITS.map(function (p) {
      return '<button class="portrait-cell" data-pkey="' + p.key + '"><img src="' + portraitFor(p.key) + '" alt="' + p.label + '" draggable="false"><span>' + p.label + '</span></button>';
    }).join('');
    $('hatTypeChips').innerHTML = D.HAT_TYPES.map(function (h) { return '<button class="chip" data-hat="' + h.id + '">' + h.icon + ' ' + h.label + '</button>'; }).join('');
    $('hatColorSwatches').innerHTML = D.HAT_COLORS.map(function (c, i) {
      return '<div class="swatch-wrap"><button class="swatch" data-hatc="' + i + '" style="background:' + c.hex + '" aria-label="' + c.label + '"></button><span class="swatch-label">' + c.label + '</span></div>';
    }).join('');
    $('vestSwatches').innerHTML = D.VEST_COLORS.map(function (c, i) {
      return '<div class="swatch-wrap"><button class="swatch" data-vestc="' + i + '" style="background:' + c.hex + '" aria-label="' + c.label + '"></button><span class="swatch-label">' + c.label + '</span></div>';
    }).join('');
    $('pantsSwatches').innerHTML = D.PANTS_COLORS.map(function (c, i) {
      return '<div class="swatch-wrap"><button class="swatch" data-pantsc="' + i + '" style="background:' + c.hex + '" aria-label="' + c.label + '"></button><span class="swatch-label">' + c.label + '</span></div>';
    }).join('');
    $('ballSwatches').innerHTML = D.BALL_COLORS.map(function (c, i) {
      var border = c.id === 'white' ? 'border:2px solid #ddd;' : '';
      return '<div class="swatch-wrap"><button class="swatch" data-ball="' + c.id + '" data-ballidx="' + i + '" style="background:' + c.hex + ';' + border + '" aria-label="' + c.label + '"></button><span class="swatch-label">' + c.label + '</span></div>';
    }).join('');
    $('clubGrid').innerHTML = D.CLUBS.map(function (cl) {
      return '<button class="club-card" data-club="' + cl.id + '"><div class="cc-swatch"><i style="background:' + cl.head + '"></i><i style="background:' + cl.shaft + '"></i><i style="background:' + cl.accent + '"></i><i style="background:' + cl.grip + '"></i></div><b>' + cl.label + '</b><span>' + cl.desc + '</span></button>';
    }).join('');
    $('clubSpec').innerHTML = D.EQUIP_SPEC.club.map(function (s) { return '<span class="spec-chip">' + s + '</span>'; }).join('');
    $('ballSpec').innerHTML = D.EQUIP_SPEC.ball.map(function (s) { return '<span class="spec-chip">' + s + '</span>'; }).join('');
    $('clubTip').textContent = D.EQUIP_TIPS.club;
    $('ballTip').textContent = D.EQUIP_TIPS.ball;
    $('tipTee').textContent = '📍 ' + D.EQUIP_TIPS.tee;
    $('tipGlove').textContent = '🧤 ' + D.EQUIP_TIPS.glove;
    $('tipHat').textContent = '🧢 ' + D.EQUIP_TIPS.hat;
  }
  function renderCustomize() {
    var c = A.custom;
    $('inpNick').value = c.nick;
    $('customPortrait').src = portraitFor(E.portraitKeyOf(c));
    doc.querySelectorAll('#segGender .seg-btn').forEach(function (b) { b.classList.toggle('active', b.dataset.gender === c.gender); });
    doc.querySelectorAll('#segAge .seg-btn').forEach(function (b) { b.classList.toggle('active', b.dataset.age === c.age); });
    doc.querySelectorAll('#portraitGrid .portrait-cell').forEach(function (b) { b.classList.toggle('active', b.dataset.pkey === E.portraitKeyOf(c)); });
    doc.querySelectorAll('#hatTypeChips .chip').forEach(function (b) { b.classList.toggle('active', b.dataset.hat === c.hat); });
    doc.querySelectorAll('[data-hatc]').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.hatc) === c.hatColor); });
    doc.querySelectorAll('[data-vestc]').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.vestc) === c.vestColor); });
    doc.querySelectorAll('[data-pantsc]').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.pantsc) === c.pantsColor); });
    doc.querySelectorAll('#ballSwatches .swatch').forEach(function (b) { b.classList.toggle('active', b.dataset.ball === c.ball); });
    doc.querySelectorAll('#clubGrid .club-card').forEach(function (b) { b.classList.toggle('active', b.dataset.club === c.club); });
    doc.querySelectorAll('#segSunglasses .seg-btn').forEach(function (b) { b.classList.toggle('active', (b.dataset.sung === '1') === !!c.sunglasses); });
    $('hatTip').textContent = D.EQUIP_TIPS.hat;
    if (A.preview) A.preview.applyCustom(c);
    $('customPreview').setAttribute('data-key', E.portraitKeyOf(c));
    renderGear();
  }
  function updateCustom(patch, silent) {
    A.custom = E.saveCustom(storage, Object.assign({}, A.custom, patch));
    renderCustomize();
    if (!silent) toast('저장됨 ✓', 900);
    Sound.click();
  }
  function bindCustomize() {
    $('segGender').addEventListener('click', function (e) {
      var b = e.target.closest('[data-gender]'); if (!b) return;
      updateCustom({ gender: b.dataset.gender }, true);
    });
    $('segAge').addEventListener('click', function (e) {
      var b = e.target.closest('[data-age]'); if (!b) return;
      updateCustom({ age: b.dataset.age }, true);
    });
    $('portraitGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pkey]'); if (!b) return;
      var parts = b.dataset.pkey.split('_');
      // v1.3: 초상화를 고르면 그 초상화와 같은 모자(크림 바이저 / 딥그린 캡 / 크림 벙거지)로 3D도 맞춰준다
      var look = E.portraitLook ? E.portraitLook(parts[0], parts[1]) : null;
      updateCustom(look ? { gender: parts[0], age: parts[1], hat: look.hat, hatColor: look.hatColor } : { gender: parts[0], age: parts[1] }, true);
    });
    $('hatTypeChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-hat]'); if (!b) return; updateCustom({ hat: b.dataset.hat }, true);
    });
    $('hatColorSwatches').addEventListener('click', function (e) {
      var b = e.target.closest('[data-hatc]'); if (!b) return; updateCustom({ hatColor: Number(b.dataset.hatc) }, true);
    });
    $('vestSwatches').addEventListener('click', function (e) {
      var b = e.target.closest('[data-vestc]'); if (!b) return; updateCustom({ vestColor: Number(b.dataset.vestc) }, true);
    });
    $('pantsSwatches').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pantsc]'); if (!b) return; updateCustom({ pantsColor: Number(b.dataset.pantsc) }, true);
    });
    $('ballSwatches').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ball]'); if (!b) return; updateCustom({ ball: b.dataset.ball }, true); syncGearEquip('ball', b.dataset.ball);
    });
    $('clubGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-club]'); if (!b) return; updateCustom({ club: b.dataset.club }, true); syncGearEquip('club', b.dataset.club);
    });
    bindGear();
    $('segSunglasses').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sung]'); if (!b) return; updateCustom({ sunglasses: b.dataset.sung === '1' }, true);
    });
    $('inpNick').addEventListener('input', function () {
      var v = $('inpNick').value.trim().slice(0, 12) || '파크골퍼';
      A.custom = E.saveCustom(storage, Object.assign({}, A.custom, { nick: v }));
      $('customPortrait').src = portraitFor(E.portraitKeyOf(A.custom));
      if (A.preview) A.preview.applyCustom(A.custom);
    });
    $('inpNick').addEventListener('blur', function () { if (!$('inpNick').value.trim()) { $('inpNick').value = A.custom.nick = '파크골퍼'; updateCustom({ nick: '파크골퍼' }, true); } });
    $('btnCustomSave').onclick = function () { A.custom = E.saveCustom(storage, A.custom); toast('내 골퍼 저장 완료! ✓'); };
  }

  /* ============================================================
     v2.0 장비 래커룸 — 클럽 4종 · 공 4종 수집 / Lv.1→Lv.5 강화
     ============================================================ */
  function gearPotentialText() {
    var gb = E.gearBonuses(A.gear);
    return '파워 +' + gb.power + '% · 정확도 +' + gb.accuracy + '% · 직진성 +' + gb.straight + '% · 굴림 +' + gb.roll + '%';
  }
  function gearCardHTML(item, g) {
    var key = item.key, lv = (g.levels && g.levels[key]) || 1;
    var st = E.gearItemAt(key, lv);
    var equipped = item.type === 'club' ? g.equipClub === item.id : g.equipBall === item.id;
    var cost = E.gearUpgradeCost(key, lv);
    var cards = (g.cards && g.cards[key]) || 0;
    var canUp = !!cost && cards >= cost.cards && g.coins >= cost.coins;
    var bars = (D.GEAR_STATS || []).map(function (s) {
      var v = st.stats[s.id];
      return '<div class="gs-row"><span class="gs-lbl">' + s.icon + ' ' + s.label + '</span><span class="gs-bar"><i class="gs-fill" style="width:' + v + '%"></i></span><span class="gs-val">' + v + '</span></div>';
    }).join('');
    return '<div class="gear-card' + (equipped ? ' equipped' : '') + '" data-gear="' + key + '">' +
      '<div class="gc-head"><span class="gc-emblem">' + (item.emblem || '⛳') + '</span><span class="gc-name">' + esc(item.name) + '</span><span class="gc-lv">Lv.' + lv + '</span></div>' +
      '<div class="gc-desc">' + esc(item.desc) + '</div>' + bars +
      '<div class="gc-actions">' +
      '<button class="gc-btn equip' + (equipped ? ' on' : '') + '" data-gear-equip="' + key + '">' + (equipped ? '장착 중 ✓' : '장착') + '</button>' +
      (cost ? '<button class="gc-btn up" data-gear-up="' + key + '"' + (canUp ? '' : ' disabled') + '>강화 🪙' + cost.coins + ' 🎴' + cost.cards + '</button>'
        : '<button class="gc-btn up" disabled>MAX Lv.5</button>') +
      '</div>' +
      '<div class="gc-desc" style="min-height:0">🎴 카드 ' + cards + '장 보유</div></div>';
  }
  function renderGear() {
    var g = A.gear; if (!g) return;
    var w = $('gearWallet'); if (w) w.textContent = '🪙 ' + g.coins + ' · 🎴 ' + gearCardTotal(g) + '장';
    var lc = $('lobbyCoins'); if (lc) lc.textContent = '🪙 ' + g.coins;
    var lk = $('lobbyCards'); if (lk) lk.textContent = '🎴 ' + gearCardTotal(g);
    doc.querySelectorAll('#gearTabs .gear-tab').forEach(function (b) { b.classList.toggle('active', b.dataset.geartab === A.gearTab); });
    var list = A.gearTab === 'ball' ? (D.GEAR_BALLS || []) : (D.GEAR_CLUBS || []);
    var grid = $('gearGrid'); if (grid) grid.innerHTML = list.map(function (it) { return gearCardHTML(it, g); }).join('');
  }
  function syncGearEquip(type, id) {
    var it = E.gearItemOf(E.gearKeyOf(type, id)); if (!it) return;
    var patch = type === 'club' ? { equipClub: it.id } : { equipBall: it.id };
    A.gear = E.saveGear(storage, Object.assign({}, A.gear, patch));
    renderGear();
  }
  function equipGear(key) {
    var it = E.gearItemOf(key); if (!it) return;
    if (it.type === 'club') {
      A.gear = E.saveGear(storage, Object.assign({}, A.gear, { equipClub: it.id }));
      updateCustom({ club: it.id }, true);
    } else {
      A.gear = E.saveGear(storage, Object.assign({}, A.gear, { equipBall: it.id }));
      updateCustom({ ball: it.id }, true);
    }
    renderGear();
    toast(it.emblem + ' ' + it.name + ' 장착! 3D 미리보기·인게임 반영 ✓', 1300);
  }
  function doUpgradeGear(key) {
    var res = E.upgradeGear(A.gear, key);
    if (!res.ok) {
      Sound.click();
      if (res.reason === 'cards') toast('카드가 부족해요 · 🎴 ' + ((res.cost && res.cost.cards) || 1) + '장 필요');
      else if (res.reason === 'coins') toast('코인이 부족해요 · 🪙 ' + (res.cost ? res.cost.coins : 0) + ' 필요');
      else if (res.reason === 'max') toast('이미 최대 레벨(Lv.5)이에요!');
      else toast('강화할 수 없어요');
      return res;
    }
    A.gear = E.saveGear(storage, res.gear);
    renderGear(); renderTours();
    Sound.cheer();
    openUpgradeModal(res);
    return res;
  }
  function openUpgradeModal(res) {
    $('upTitle').textContent = '⬆ 장비 강화 완료!';
    var rows = (D.GEAR_STATS || []).map(function (s) {
      var b = res.before[s.id], a = res.after[s.id], d = res.deltas[s.id];
      return '<div class="gs-row"><span class="gs-lbl">' + s.icon + ' ' + s.label + '</span>' +
        '<span class="gs-bar"><i class="gs-fill" data-from="' + b + '" data-to="' + a + '" style="width:' + b + '%"></i></span>' +
        '<span class="gs-val" data-from="' + b + '" data-to="' + a + '">' + b + '</span><span class="gs-delta">+' + d + ' ▲</span></div>';
    }).join('');
    $('upBody').innerHTML =
      '<div class="up-hero"><div class="up-emblem">' + (res.emblem || '⬆') + '</div><div class="up-name">' + esc(res.name) + '</div>' +
      '<div class="up-lvrow"><span class="lv-old">Lv.' + res.fromLv + '</span><span class="arrow">»»</span><span class="lv-new">Lv.' + res.toLv + '</span></div>' +
      '<div class="up-cost">🪙 ' + res.cost.coins + ' · 🎴 ' + res.cost.cards + '장 사용 · 남은 코인 🪙 ' + res.gear.coins + '</div></div>' +
      '<div class="up-bars">' + rows + '</div>' +
      '<div class="opt-list"><button class="opt-btn" id="upOkBtn"><span>✅ 확인<small>강화된 스탯이 다음 샷부터 바로 적용됩니다</small></span><span class="opt-em">닫기 ›</span></button></div>';
    openSheet('sheetUpgrade');
    clearTimer('upAnim');
    A.timers.upAnim = setTimeout(function () {
      var fills = doc.querySelectorAll('#upBody .gs-fill');
      Array.prototype.forEach.call(fills, function (el) { el.style.width = el.dataset.to + '%'; });
      var vals = doc.querySelectorAll('#upBody .gs-val');
      Array.prototype.forEach.call(vals, function (el) { el.textContent = el.dataset.to; });
    }, 90);
    $('upOkBtn').onclick = function () { closeSheet('sheetUpgrade'); Sound.click(); };
  }
  function openRewardBoxModal() {
    var res = E.openRewardBox(A.gear, Math.random);
    if (!res.ok) { toast('열 수 있는 보상 가방이 없어요'); return null; }
    A.gear = E.saveGear(storage, res.gear);
    renderGear(); renderTours();
    var body = $('boxBody'); if (!body) return res;
    body.innerHTML = '<div class="box-stage shake" id="boxStage"><div class="box-bag">🎁</div><div class="box-tag">보상 가방을 여는 중…</div></div><div id="boxResult"></div>';
    openSheet('sheetBox');
    Sound.cheer();
    clearTimer('boxReveal');
    A.timers.boxReveal = setTimeout(function () {
      var stage = $('boxStage'); if (!stage) return;
      stage.classList.remove('shake'); stage.classList.add('reveal');
      stage.innerHTML = '<div class="box-bag">🎉</div><div class="box-tag">보상 획득!</div><div class="box-coinline">🪙 +' + res.reward.coins + ' 코인</div>' +
        '<div class="box-cards">' + res.reward.cards.map(function (c) {
          return '<div class="box-card"><span class="bc-em">' + (c.emblem || '🎴') + '</span><b>' + esc(c.name) + '</b><span>' + (c.type === 'club' ? '클럽 카드' : '공 카드') + '</span><span class="bc-n">×' + c.count + '</span></div>';
        }).join('') + '</div>';
      var br = $('boxResult');
      if (br) br.innerHTML = '<p class="pause-note" style="text-align:center">획득한 카드·코인은 <b>내 골퍼 → 장비 래커룸</b>에서 강화에 바로 쓸 수 있어요!</p>' +
        '<div class="opt-list"><button class="opt-btn" id="boxOkBtn"><span>✅ 확인<small>남은 보상 가방 ' + A.gear.boxes + '개 · 🪙 ' + A.gear.coins + '</small></span><span class="opt-em">닫기 ›</span></button></div>';
      var ok = $('boxOkBtn'); if (ok) ok.onclick = function () { closeSheet('sheetBox'); Sound.click(); };
      if (A.screen === 'result') renderResultReward();
      if (A.screen === 'lobby') renderLobby();
    }, 800);
    return res;
  }
  var gearBound = false;
  function bindGear() {
    if (gearBound) return; gearBound = true;
    var tabs = $('gearTabs');
    if (tabs) tabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-geartab]'); if (!b) return;
      A.gearTab = b.dataset.geartab === 'ball' ? 'ball' : 'club';
      Sound.click(); renderGear();
    });
    var grid = $('gearGrid');
    if (grid) grid.addEventListener('click', function (e) {
      var eq = e.target.closest('[data-gear-equip]');
      if (eq) { Sound.click(); equipGear(eq.dataset.gearEquip); return; }
      var up = e.target.closest('[data-gear-up]');
      if (up && !up.disabled) { doUpgradeGear(up.dataset.gearUp); return; }
    });
  }

  /* ============================================================
     용어 · 규칙 · 용품 도감
     ============================================================ */
  function renderGlossary() {
    $('cntTerms').textContent = D.TERMS.length;
    $('cntRules').textContent = D.RULES.length;
    $('cntEquip').textContent = D.EQUIPMENT.length;
    doc.querySelectorAll('#glossaryTabs .subtab').forEach(function (b) { b.classList.toggle('active', b.dataset.gt === A.glossaryTab); });
    var q = (A.glossaryQ || '').trim().toLowerCase();
    function hit() { return Array.prototype.slice.call(arguments).join(' ').toLowerCase().indexOf(q) >= 0; }
    var html = '';
    if (A.glossaryTab === 'guide') {
      // v2.1 이용 가이드: 카드형 핵심 가이드 5장 (큰 글씨·쉬운 말) + 영상 가이드 자리
      var guides = (D.GUIDES || []).filter(function (g) { return !q || hit(g.title, g.lead, (g.steps || []).join(' ')); });
      var videoUrl = String(D.GUIDE_VIDEO_URL || '').trim();
      html = guides.map(function (g) {
        var isVideo = g.id === 'video';
        var steps = (g.steps || []).map(function (s, i) { return '<li><i>' + (i + 1) + '</i><span>' + esc(s) + '</span></li>'; }).join('');
        var videoBtn = '';
        if (isVideo) {
          videoBtn = videoUrl
            ? '<a class="guide-video-btn" href="' + esc(videoUrl) + '" target="_blank" rel="noopener">▶ 영상 가이드 보기</a>'
            : '<div class="guide-video-soon">🎬 곧 영상 가이드가 올라올 예정이에요!</div>';
        }
        return '<div class="guide-card' + (isVideo ? ' video' : '') + '" data-guide="' + esc(g.id) + '">' +
          '<div class="guide-head"><span class="guide-ico">' + g.icon + '</span><div><b>' + esc(g.title) + '</b><small>' + esc(g.lead) + '</small></div></div>' +
          '<ul class="guide-steps">' + steps + '</ul>' + videoBtn + '</div>';
      }).join('');
      if (!guides.length) html = '<div class="gloss-empty">검색 결과가 없어요.</div>';
    } else if (A.glossaryTab === 'terms') {
      var list = D.TERMS.filter(function (t) { return !q || hit(t.term, t.en, t.cat, t.def, t.rule); });
      html = list.map(function (t) {
        return '<div class="gloss-card"><div class="gloss-head"><b>' + esc(t.term) + '</b><span class="en">' + esc(t.en) + '</span><span class="cat">' + esc(t.cat) + '</span></div>' +
          '<div class="gloss-def">' + esc(t.def) + '</div><div class="gloss-rule">' + esc(t.rule) + '</div></div>';
      }).join('');
      if (!list.length) html = '<div class="gloss-empty">검색 결과가 없어요.</div>';
    } else if (A.glossaryTab === 'rules') {
      var rl = D.RULES.filter(function (r) { return !q || hit(r.title, r.term, r.text, r.ref); });
      html = rl.map(function (r) {
        return '<div class="gloss-card"><div class="gloss-head"><b>' + esc(r.title) + '</b><span class="cat">' + esc(r.term) + '</span></div>' +
          '<div class="gloss-def">' + esc(r.text) + '</div><div class="gloss-rule">' + esc(r.ref) + '</div></div>';
      }).join('');
      if (!rl.length) html = '<div class="gloss-empty">검색 결과가 없어요.</div>';
    } else if (A.glossaryTab === 'equip') {
      var el2 = D.EQUIPMENT.filter(function (e) { return !q || hit(e.name, e.chips.join(' '), e.facts.join(' '), e.ref); });
      html = el2.map(function (e) {
        return '<div class="gloss-card equip-card"><div class="gloss-head"><b>' + e.icon + ' ' + esc(e.name) + '</b><span class="cat">' + esc(e.ref) + '</span></div>' +
          '<div class="gloss-specs">' + e.chips.map(function (c) { return '<span class="spec-chip">' + esc(c) + '</span>'; }).join('') + '</div>' +
          '<ul class="gloss-facts">' + e.facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul></div>';
      }).join('');
      if (!el2.length) html = '<div class="gloss-empty">검색 결과가 없어요.</div>';
    }
    $('glossaryBody').innerHTML = html;
  }
  function bindGlossary() {
    $('glossarySearch').addEventListener('input', function () { A.glossaryQ = $('glossarySearch').value; renderGlossary(); });
    $('glossaryTabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-gt]'); if (!b) return;
      A.glossaryTab = b.dataset.gt; Sound.click(); renderGlossary();
    });
  }
  function renderQuickGlossary() {
    var html = '<div class="gloss-card"><div class="gloss-head"><b>📏 용품 공인 규격</b><span class="cat">검정규정 2026.07.14</span></div><div class="gloss-specs">' +
      D.EQUIP_SPEC.club.concat(D.EQUIP_SPEC.ball).map(function (s) { return '<span class="spec-chip">' + esc(s) + '</span>'; }).join('') + '</div>' +
      '<ul class="gloss-facts">' + D.EQUIPMENT[0].facts.concat(D.EQUIPMENT[1].facts).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul></div>';
    html += D.RULES.map(function (r) {
      return '<div class="gloss-card"><div class="gloss-head"><b>' + esc(r.title) + '</b><span class="cat">' + esc(r.ref) + '</span></div><div class="gloss-def">' + esc(r.text) + '</div></div>';
    }).join('');
    $('quickGlossaryBody').innerHTML = html;
  }

  /* ============================================================
     전국 랭킹전 (Supabase tournament_scores · room_code PGMRK1)
     ============================================================ */
  function localRankRows() {
    try { var v = JSON.parse(storage.getItem('pgame_ranking_local_v1') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function saveLocalRankRow(row) {
    var list = localRankRows().slice();
    list.unshift(row);
    list = E.sortRankingRows(list).slice(0, 40);
    try { storage.setItem('pgame_ranking_local_v1', JSON.stringify(list)); } catch (e) {}
  }
  function normalizeServerRankRow(r) {
    var meta = (r && r.holes_json && typeof r.holes_json === 'object') ? r.holes_json : {};
    return {
      player_name: r.player_name || '', group_name: r.group_name || '', total_strokes: Number(r.total_strokes) || 0,
      holes_done: Number(r.holes_done) || 9, course_name: meta.courseName || r.course_name || '', updated_at: r.updated_at || '',
      holes_json: meta
    };
  }
  function ensureRankingRoom() {
    // tournament_scores.room_code → tournament_rooms.code FK 때문에 예약 방이 먼저 있어야 함 (새 SQL 없이 ignore-duplicates)
    return sbReq('tournament_rooms', {
      method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal',
      body: { code: D.SUPABASE.rankingRoom, title: '파크게임 전국 랭킹전', course_name: '전국 랭킹', holes: 18 }
    }).catch(function () { return null; });
  }
  function loadRanking() {
    if (A.rank.busy) return;
    A.rank.busy = true;
    ensureRankingRoom();
    var local = localRankRows();
    A.rank.rows = E.mergeRanking(A.rank.rows.filter(function (r) { return r.__local; }), local);
    A.rank.source = A.rank.source || 'local';
    renderRanking();
    sbReq('tournament_scores?room_code=eq.' + D.SUPABASE.rankingRoom + '&select=player_name,group_name,total_strokes,total_par,holes_done,holes_json,updated_at&order=total_strokes.asc&limit=200')
      .then(function (rows) {
        var server = (Array.isArray(rows) ? rows : []).map(normalizeServerRankRow).map(function (r) { r.__server = 1; return r; });
        var merged = E.mergeRanking(server, local);
        A.rank.rows = merged; A.rank.source = 'server'; A.rank.loaded = true; A.rank.busy = false;
        renderRanking();
      }).catch(function () {
        A.rank.rows = E.mergeRanking([], local); A.rank.source = 'local'; A.rank.loaded = true; A.rank.busy = false;
        renderRanking();
      });
  }
  function renderRanking() {
    var rows = (A.rank.rows || []).slice();
    if (A.rank.filter !== 'all') rows = rows.filter(function (r) { return Number(r.holes_done) === Number(A.rank.filter); });
    doc.querySelectorAll('#rankFilterChips .chip').forEach(function (b) { b.classList.toggle('active', b.dataset.rf === A.rank.filter); });
    $('rankMeta').textContent = (A.rank.source === 'server' ? '실시간 서버 기록' : '오프라인 저장본') + ' · 파크게임 대회 참가 완료 시 자동 등록 · ' + (A.rank.loaded ? rows.length + '명' : '불러오는 중…');
    var box = $('rankList');
    if (!rows.length) {
      box.innerHTML = '<div class="rank-empty">아직 등록된 대회 기록이 없어요.<br>🏆 대회 참가를 완료하면 이곳에 자동으로 올라갑니다!</div>';
      return;
    }
    box.innerHTML = rows.map(function (r, i) {
      var rank = i + 1;
      var medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;
      var isMe = r.player_name === A.custom.nick;
      return '<div class="rank-row' + (rank <= 3 ? ' top' + rank : '') + (isMe ? ' me' : '') + '">' +
        '<div class="rank-no">' + medal + '</div>' +
        '<div class="rank-info"><div class="rank-name">' + esc(r.player_name) + (r.group_name ? '<span class="tag">' + esc(r.group_name) + '</span>' : '') + '</div>' +
        '<div class="rank-sub">' + esc(r.course_name || '파크게임 대회') + ' · ' + (Number(r.holes_done) || 9) + '홀' + (r.updated_at ? ' · ' + esc(String(r.updated_at).slice(5, 10).replace('-', '.')) : '') + '</div></div>' +
        '<div class="rank-score"><b>' + r.total_strokes + '</b><small>타</small></div></div>';
    }).join('');
  }
  function bindRanking() {
    $('rankFilterChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rf]'); if (!b) return;
      A.rank.filter = b.dataset.rf; Sound.click(); renderRanking();
    });
    $('btnRankRefresh').onclick = function () { Sound.click(); A.rank.busy = false; loadRanking(); toast('랭킹을 다시 불러와요'); };
  }
  function submitTournamentRecord(result) {
    var me = result.players.filter(function (p) { return p.id === 'me'; })[0];
    if (!me) return Promise.resolve({ ok: false });
    var rowLocal = {
      player_name: me.name, group_name: tagOf(me.gender, me.age), total_strokes: me.total, holes_done: result.holes,
      course_name: result.courseName, updated_at: new Date().toISOString(), __local: 1
    };
    saveLocalRankRow(rowLocal);
    var body = {
      room_code: D.SUPABASE.rankingRoom, player_name: me.name, group_name: tagOf(me.gender, me.age),
      total_strokes: me.total, total_par: result.totalPar, holes_done: result.holes,
      holes_json: { pgame: 1, course: result.courseKey, courseName: result.courseName, scores: me.scores, season: result.season, time: result.time, at: new Date().toISOString() }
    };
    return ensureRankingRoom()
      .then(function () { return sbReq('tournament_scores', { method: 'POST', body: body, prefer: 'return=representation' }); })
      .then(function () { return { ok: true }; })
      .catch(function () { return { ok: false }; });
  }

  /* ============================================================
     매칭 (랜덤/친구) — Supabase PGAME* 방 + 10초 AI 폴백
     ============================================================ */
  function meMatchSlot() {
    var c = A.custom;
    return { id: 'me', name: c.nick, gender: c.gender, age: c.age, portraitKey: E.portraitKeyOf(c), isAI: false, color: hexOfBall(c.ball) };
  }
  function stopMatchingTimers() {
    if (A.matching) {
      clearInterval(A.matching.tickTimer); clearInterval(A.matching.pollTimer);
      A.matching.tickTimer = 0; A.matching.pollTimer = 0;
    }
  }
  function startMatching(mode, friendCode) {
    stopMatchingTimers();
    var me = meMatchSlot();
    var code = mode === 'friend' ? String(friendCode || '').toUpperCase() : E.generateRoomCode();
    A.matching = {
      mode: mode, roomCode: code, joined: [me], startAt: Date.now(),
      timerExpired: false, completed: false, online: null, aiAdded: 0, preview: false,
      players: null, pollBusy: false, note: ''
    };
    showScreen('matching');
    renderMatching();
    if (mode === 'random') $('inpFriendCode').value = '';
    A.matching.tickTimer = setInterval(matchingTick, 200);
    matchingInitNetwork();
  }
  function matchingInitNetwork() {
    var M = A.matching; if (!M || M.preview) return;
    var me = M.joined[0];
    var course = D.COURSES[A.settings.course];
    var holes = A.settings.holes;
    var roomTitle = M.mode === 'friend' ? '파크게임 친구방' : '파크게임 랜덤 매칭';
    sbReq('tournament_rooms', {
      method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal',
      body: { code: M.roomCode, title: roomTitle, course_name: course.name, holes: holes }
    }).then(function () {
      return sbReq('tournament_scores', {
        method: 'POST', prefer: 'return=minimal',
        body: {
          room_code: M.roomCode, player_name: me.name, group_name: tagOf(me.gender, me.age),
          total_strokes: 0, total_par: 0, holes_done: 0,
          holes_json: { pgame: 1, match: 1, gender: me.gender, age: me.age, color: me.color, at: new Date().toISOString() }
        }
      });
    }).then(function () {
      if (A.matching !== M) return;
      M.online = true; renderMatching();
      M.pollTimer = setInterval(matchingPoll, 1500);
      matchingPoll();
    }).catch(function () {
      if (A.matching !== M) return;
      M.online = false; M.note = '오프라인 · 서버에 연결하지 못해 AI 골퍼로 진행됩니다'; renderMatching();
    });
  }
  function matchingPoll() {
    var M = A.matching; if (!M || M.preview || M.completed || M.pollBusy) return;
    M.pollBusy = true;
    sbReq('tournament_scores?room_code=eq.' + encodeURIComponent(M.roomCode) + '&total_strokes=eq.0&holes_done=eq.0&select=player_name,group_name,holes_json,updated_at&limit=12')
      .then(function (rows) {
        M.pollBusy = false;
        if (A.matching !== M || M.completed) return;
        var me = M.joined[0];
        var others = [];
        (Array.isArray(rows) ? rows : []).forEach(function (r) {
          if (!r || !r.player_name) return;
          if (r.player_name === me.name && r.group_name === tagOf(me.gender, me.age)) return;
          if (others.length >= 3) return;
          var meta = (r.holes_json && typeof r.holes_json === 'object') ? r.holes_json : {};
          var gender = meta.gender || (String(r.group_name || '').indexOf('여') === 0 ? 'f' : 'm');
          var age = meta.age || (['아이', '청년', '중년', '어르신'].indexOf(String(r.group_name || '').split('·')[1]) >= 0
            ? ({ '아이': 'child', '청년': 'youth', '중년': 'middle', '어르신': 'senior' })[String(r.group_name).split('·')[1]] : 'youth');
          others.push({
            id: 'u_' + r.player_name + '_' + (meta.at || ''),
            name: r.player_name, gender: gender, age: age, portraitKey: gender + '_' + age,
            isAI: false, color: meta.color || '#7FD4F5'
          });
        });
        if (others.length) { M.joined = [me].concat(others); renderMatching(); }
        if (M.joined.length >= 4 && !M.timerExpired) completeMatching(false);
      }).catch(function () { M.pollBusy = false; });
  }
  function matchingTick() {
    var M = A.matching; if (!M || M.completed) return;
    var elapsed = (Date.now() - M.startAt) / 1000;
    var remaining = Math.max(0, 10 - elapsed);
    var ring = $('matchTimerRing'), num = $('matchTimerNum');
    if (ring) ring.style.setProperty('--deg', Math.round(remaining / 10 * 360) + 'deg');
    if (num) num.textContent = Math.ceil(remaining);
    if (remaining <= 0 && !M.timerExpired) completeMatching(true);
  }
  function completeMatching(timerExpired) {
    var M = A.matching; if (!M || M.completed) return;
    M.timerExpired = !!timerExpired;
    var fill = E.matchingFill({ joined: M.joined, timerExpired: M.timerExpired, rng: Math.random, seedSuffix: 'm' + Date.now() });
    if (fill.needsMore) { renderMatching(); return; }
    M.players = fill.players; M.aiAdded = fill.aiCount; M.completed = true;
    stopMatchingTimers();
    renderMatching();
    Sound.match();
    var realCount = M.joined.filter(function (p) { return !p.isAI; }).length;
    $('matchStatusText').textContent = M.aiAdded > 0 ? '매칭 완료! AI 골퍼 ' + M.aiAdded + '명 자동 투입' : '4명이 모두 모였어요!';
    $('matchSubText').textContent = '실제 접속자 ' + realCount + '명 · AI 골퍼 ' + M.aiAdded + '명 [AI]';
    setTimer('matchStart', function () {
      if (A.matching !== M) return;
      startRound({
        mode: M.mode === 'friend' ? 'friend' : 'random',
        players: M.players, courseKey: A.settings.course, holes: A.settings.holes, roomCode: M.roomCode
      });
    }, 1500);
  }
  function renderMatching() {
    var M = A.matching; if (!M) return;
    $('matchRoomCode').textContent = M.roomCode;
    $('matchRoomSub').textContent = M.mode === 'friend' ? '친구 방 코드 · 친구가 같은 코드를 입력하면 합류!' : '같은 코드를 입력하면 친구도 바로 합류!';
    var slots = [];
    var joined = M.joined || [];
    for (var i = 0; i < 4; i++) {
      var p = joined[i];
      if (p) {
        slots.push('<div class="m-slot' + (p.id === 'me' ? ' me' : '') + '"><div class="m-ava"><img src="' + portraitFor(p.portraitKey) + '" alt=""></div>' +
          '<div class="m-info"><div class="m-name">' + esc(p.name) + (p.id === 'me' ? ' (나)' : '') + '</div>' +
          '<div class="m-tag">' + tagOf(p.gender, p.age) + (p.id === 'me' ? ' · 내 캐릭터' : ' · 실제 접속자') + '</div></div></div>');
      } else if (M.completed && M.players && M.players[i] && M.players[i].isAI) {
        var ai = M.players[i];
        slots.push('<div class="m-slot"><div class="m-ava"><img src="' + portraitFor(ai.portraitKey) + '" alt=""></div>' +
          '<div class="m-info"><div class="m-name">' + esc(ai.name) + ' <span class="tag">[AI]</span></div><div class="m-tag ai">' + tagOf(ai.gender, ai.age) + ' · AI 골퍼</div></div></div>');
      } else {
        slots.push('<div class="m-slot empty"><div class="m-ava">?</div><div class="m-info"><div class="m-name">' + (M.completed ? '—' : '친구 찾는 중…') + '</div><div class="m-tag">' + (M.completed && i >= 4 ? '' : '입장 대기') + '</div></div></div>');
      }
    }
    $('matchSlots').innerHTML = slots.join('');
    if (M.completed) {
      $('matchTimerNum').textContent = '✓';
      $('matchTimerRing').style.setProperty('--deg', '360deg');
      $('matchStatusText').textContent = M.aiAdded > 0 ? '매칭 완료! AI 골퍼 ' + M.aiAdded + '명 자동 투입' : '4명이 모두 모였어요!';
      $('matchSubText').textContent = '실제 접속자 ' + joined.filter(function (p) { return !p.isAI; }).length + '명 · AI 골퍼 ' + M.aiAdded + '명 [AI]';
      $('btnMatchStartAI').textContent = '곧 라운딩을 시작합니다…';
      $('btnMatchStartAI').disabled = true;
    } else {
      var remaining = Math.max(0, 10 - (Date.now() - M.startAt) / 1000);
      $('matchStatusText').textContent = M.online === false ? '오프라인 매칭 중…' : (joined.length > 1 ? joined.length + '명 입장! 친구를 더 기다리는 중…' : '매칭 중… 상대를 찾고 있어요');
      $('matchSubText').textContent = (M.note || '10초 안에 4명이 차지 않으면 AI 골퍼가 자동 투입돼요') + ' · ' + Math.ceil(remaining) + '초';
      $('btnMatchStartAI').textContent = '지금 바로 시작 (AI 자동 투입)';
      $('btnMatchStartAI').disabled = false;
    }
    $('matchNote').innerHTML = (M.online === false ? '📴 서버에 연결하지 못했어요 · AI 골퍼로 진행됩니다<br>' : '') +
      'AI 골퍼는 <b>[AI]</b> 배지로 표시됩니다 · 실제 접속자와 AI를 정직하게 구분해요';
  }
  function cancelMatching(goLobby) {
    var M = A.matching; if (!M) return;
    stopMatchingTimers();
    clearTimer('matchStart');
    // 참고: anon 키에는 DELETE 권한이 없어 방/참가 대기 행은 남습니다 (대기 행은 holes_done=0이라 랭킹/매칭 조회에서 안전하게 무시됨)
    A.matching = null;
    if (goLobby !== false) showScreen('lobby');
  }
  function bindMatching() {
    $('btnMatchClose').onclick = function () { cancelMatching(true); };
    $('btnMatchCancel').onclick = function () { cancelMatching(true); };
    $('btnMatchCopy').onclick = function () {
      var code = A.matching ? A.matching.roomCode : '';
      var done = function () { toast('방 코드 ' + code + ' 복사 완료!'); };
      try {
        if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, done);
        else { var ta = doc.createElement('textarea'); ta.value = code; doc.body.appendChild(ta); ta.select(); doc.execCommand('copy'); doc.body.removeChild(ta); done(); }
      } catch (e) { done(); }
    };
    $('btnMatchStartAI').onclick = function () { if (A.matching && !A.matching.completed) { Sound.click(); completeMatching(true); } };
    $('btnJoinFriend').onclick = function () {
      var code = ($('inpFriendCode').value || '').trim().toUpperCase();
      if (!E.isFriendCode(code)) { toast('4~6자리 영문·숫자 방 코드를 입력해 주세요'); return; }
      Sound.click(); startMatching('friend', code);
    };
    $('inpFriendCode').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnJoinFriend').click(); });
  }

  /* ============================================================
     v2.1 친구 방번호 2~4명 실시간 라운딩 (Supabase 기존 테이블 재사용)
     - tournament_rooms.code : 방 코드(PG + 4자)
     - tournament_scores     : __ROOM__ meta 행 + 실제 플레이어 행(pid·session·scores·parDone)
     - 각자 자기 폰에서 치고 홀을 마칠 때마다 PATCH → 3.5초 폴링으로 타수·홀 진행도·순위 공유
     ============================================================ */
  var PID_KEY = 'pgame_pid_v1';
  function myPid() {
    var pid = '';
    try { pid = storage.getItem(PID_KEY) || ''; } catch (e) {}
    if (!pid) {
      pid = 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
      try { storage.setItem(PID_KEY, pid); } catch (e) {}
    }
    return pid;
  }
  function errCode(err) {
    if (!err) return '';
    if (err.code && err.status) return err.code + ' · HTTP ' + err.status;
    if (err.status) return 'HTTP ' + err.status;
    if (err.code) return String(err.code);
    return String(err.message || err).slice(0, 60);
  }
  /* ---------- v2.1.1: 방번호 복사·친구 초대 공유 — 실기기 100% 작동 다단계 폴백 ----------
     기존 원인: 단일 HTML 빌드에는 @capacitor/core 웹 런타임(registerPlugin)이 로드되지 않아
       window.Capacitor.Plugins.Share 가 undefined → 네이티브 공유가 아예 호출되지 않음.
     해결: Capacitor가 네이티브로 주입한 PluginHeaders + nativePromise 로 Share 플러그인을 직접 호출.
     순서: ① Capacitor Share.share → ② navigator.share → ③ clipboard.writeText / execCommand('copy')
           → ④ 그래도 실패하면 초대 문구 시트를 열어 수동 복사 안내 (조용히 삼키지 않는다) */
  function capPluginHeader(name) {
    var Cap = global.Capacitor; if (!Cap) return null;
    var hs = Cap.PluginHeaders;
    if (hs && hs.length) {
      for (var i = 0; i < hs.length; i++) { if (hs[i] && hs[i].name === name) return hs[i]; }
      return null;
    }
    if (Cap.Plugins && Cap.Plugins[name]) return { name: name, methods: [] };
    if (typeof Cap.isPluginAvailable === 'function') { try { if (Cap.isPluginAvailable(name)) return { name: name, methods: [] }; } catch (e) {} }
    return null;
  }
  function capNativePlugin(name) {
    var Cap = global.Capacitor; if (!Cap) return null;
    if (Cap.Plugins && Cap.Plugins[name]) return Cap.Plugins[name];
    var h = capPluginHeader(name); if (!h) return null;
    var api = {};
    var methods = h.methods || [];
    for (var i = 0; i < methods.length; i++) {
      (function (m) {
        if (!m || !m.name) return;
        if (m.name === 'addListener') {
          api.addListener = function (eventName, cb) {
            if (typeof Cap.nativeCallback === 'function') return Cap.nativeCallback(name, 'addListener', { eventName: eventName }, cb);
            if (typeof Cap.addListener === 'function') return Cap.addListener(name, eventName, cb);
            return null;
          };
        } else if (m.rtype === 'callback') {
          api[m.name] = function (opts, cb) { return Cap.nativeCallback ? Cap.nativeCallback(name, m.name, opts || {}, cb) : null; };
        } else if (typeof Cap.nativePromise === 'function') {
          api[m.name] = function (opts) { return Cap.nativePromise(name, m.name, opts || {}); };
        }
      })(methods[i]);
    }
    if (name === 'Share' && !api.share && typeof Cap.nativePromise === 'function') api.share = function (opts) { return Cap.nativePromise(name, 'share', opts || {}); };
    return api;
  }
  function appStateAvailable() {
    var Cap = global.Capacitor; if (!Cap) return false;
    if (Cap.Plugins && Cap.Plugins.App) return true;
    return !!capPluginHeader('App');
  }
  function legacyCopy(text) {
    try {
      var ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '-9999px'; ta.style.opacity = '0';
      doc.body.appendChild(ta);
      try { ta.focus(); } catch (e0) {}
      try { ta.select(); } catch (e1) {}
      try { if (ta.setSelectionRange) ta.setSelectionRange(0, String(text).length); } catch (e2) {}
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (e3) { ok = false; }
      try { doc.body.removeChild(ta); } catch (e4) {}
      return !!ok;
    } catch (e) { return false; }
  }
  // → Promise<{ ok, method: 'clipboard'|'execcommand'|'fail', text }>
  function copyTextResult(text) {
    text = String(text == null ? '' : text);
    return new Promise(function (resolve) {
      var finished = false;
      function done(method) { if (finished) return; finished = true; clearTimer('copyFallback'); resolve({ ok: !!method, method: method || 'fail', text: text }); }
      function legacyFirst() { done(legacyCopy(text) ? 'execcommand' : null); }
      try {
        if (global.navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          var p;
          try { p = navigator.clipboard.writeText(text); } catch (e1) { p = null; }
          if (p && typeof p.then === 'function') {
            p.then(function () { done('clipboard'); }, function () { legacyFirst(); });
            // WebView에서 Promise가 끝나지 않는 경우를 대비한 안전장치
            setTimer('copyFallback', function () { if (!finished) legacyFirst(); }, 1500);
            return;
          }
        }
      } catch (e) {}
      legacyFirst();
    });
  }
  function friendInviteMessage(code) {
    return '⛳ 파크게임 같이 쳐요! 방번호 ' + code + ' — 파크게임 앱 로비 > 🔑 방번호로 입장 에서 입력하면 2~4명 같이 라운딩해요!';
  }
  function openInviteSheet(text) {
    var el = $('inviteMsg');
    if (el) { try { el.value = text || ''; } catch (e) { el.textContent = text || ''; } }
    openSheet('sheetInvite');
  }
  function copyFriendCode() {
    var F = A.friend; if (!F) return Promise.resolve({ ok: false, method: 'none' });
    return copyTextResult(F.code).then(function (r) {
      if (r.ok) toast('방번호 ' + F.code + ' 복사 완료! 📋');
      else { openInviteSheet(friendInviteMessage(F.code)); toast('자동 복사가 안 됐어요 · 방번호 ' + F.code + ' 를 직접 입력해 주세요', 3200, true); }
      return r;
    });
  }
  function nativeShareText(title, text, dialogTitle) {
    return new Promise(function (resolve) {
      var SH = capNativePlugin('Share');
      if (!SH || typeof SH.share !== 'function') { resolve({ ok: false, method: 'capacitor', reason: 'unavailable' }); return; }
      var settled = false;
      function done(r) { if (!settled) { settled = true; resolve(r); } }
      try {
        var p = SH.share({ title: title, text: text, dialogTitle: dialogTitle || '친구 초대' });
        if (!p || typeof p.then !== 'function') { done({ ok: false, method: 'capacitor', reason: 'no-promise' }); return; }
        p.then(function (res) { done({ ok: true, method: 'capacitor', activityType: (res && res.activityType) || '' }); }, function (err) {
          var m = String((err && (err.message || err.errorMessage)) || err || '');
          if (/cancel/i.test(m)) done({ ok: false, cancelled: true, method: 'capacitor', reason: m });
          else done({ ok: false, method: 'capacitor', reason: m || 'rejected' });
        });
      } catch (e) { done({ ok: false, method: 'capacitor', reason: String((e && e.message) || e) }); }
    });
  }
  function webShareText(title, text) {
    return new Promise(function (resolve) {
      try {
        if (global.navigator && typeof navigator.share === 'function') {
          var p = navigator.share({ title: title, text: text });
          if (p && typeof p.then === 'function') {
            p.then(function () { resolve({ ok: true, method: 'web' }); }, function (err) {
              var m = String((err && (err.name || err.message)) || err || '');
              if (/abort|cancel/i.test(m)) resolve({ ok: false, cancelled: true, method: 'web', reason: m });
              else resolve({ ok: false, method: 'web', reason: m || 'rejected' });
            });
          } else resolve({ ok: true, method: 'web' });
          return;
        }
      } catch (e) {}
      resolve({ ok: false, method: 'web', reason: 'unavailable' });
    });
  }
  function shareFriendInvite() {
    var F = A.friend; if (!F) return Promise.resolve({ ok: false, method: 'none' });
    Sound.click();
    var text = friendInviteMessage(F.code), title = '파크게임 친구 초대', dialogTitle = '친구 초대 — 파크게임';
    return nativeShareText(title, text, dialogTitle).then(function (r) {
      if (r && r.ok) { toast('친구 초대를 공유했어요 📤'); return r; }
      if (r && r.cancelled) { toast('공유를 취소했어요', 1400); return r; }
      return webShareText(title, text).then(function (w) {
        if (w && w.ok) { toast('친구 초대를 공유했어요 📤'); return w; }
        if (w && w.cancelled) { toast('공유를 취소했어요', 1400); return w; }
        return copyTextResult(text).then(function (c) {
          if (c.ok) { toast('초대 문구를 복사했어요! 카톡에 붙여넣기 하세요', 3800, true); return c; }
          openInviteSheet(text);
          toast('자동 복사가 안 됐어요 · 문구를 길게 눌러 복사해 주세요', 3600, true);
          return { ok: false, method: 'manual', text: text };
        });
      });
    });
  }
  function openFriendJoinSheet() {
    var inp = $('inpRoomCode'), err = $('roomJoinError');
    if (inp) inp.value = '';
    setJoinError('');
    openSheet('sheetFriendJoin');
    try { if (inp) inp.focus(); } catch (e) {}
  }
  function setJoinError(msg) {
    var el = $('roomJoinError'); if (!el) return;
    el.textContent = msg || '';
    el.style.display = msg ? 'block' : 'none';
  }
  function postFriendMeta(F) {
    return sbReq('tournament_scores', {
      method: 'POST', prefer: 'return=representation',
      body: {
        room_code: F.code, player_name: E.FRIEND_META_NAME, group_name: 'META', total_strokes: 0, total_par: 0, holes_done: 0,
        holes_json: { pgame: 1, friend: 1, meta: 1, hostPid: F.pid, hostName: A.custom.nick, session: F.session, started: false, startedAt: 0, courseKey: F.courseKey, holes: F.holes, aiFill: false, players: null, at: new Date().toISOString() }
      }
    }).then(function (rows) { return Array.isArray(rows) && rows[0] && rows[0].id ? rows[0].id : null; });
  }
  function postFriendPlayer(F, session) {
    var me = meMatchSlot();
    return sbReq('tournament_scores', {
      method: 'POST', prefer: 'return=representation',
      body: {
        room_code: F.code, player_name: me.name, group_name: tagOf(me.gender, me.age), total_strokes: 0, total_par: 0, holes_done: 0,
        holes_json: { pgame: 1, friend: 1, pid: F.pid, session: session, gender: me.gender, age: me.age, color: me.color, joinedAt: Date.now(), scores: [], parDone: 0, finished: false, at: new Date().toISOString() }
      }
    }).then(function (rows) { return Array.isArray(rows) && rows[0] && rows[0].id ? rows[0].id : null; });
  }
  function ensureMetaRowId(F) {
    if (F.metaRowId) return Promise.resolve(F.metaRowId);
    return sbReq('tournament_scores?room_code=eq.' + encodeURIComponent(F.code) + '&group_name=eq.META&select=id,holes_json&limit=5').then(function (rows) {
      var id = null;
      (Array.isArray(rows) ? rows : []).forEach(function (r) { if (r && r.holes_json && r.holes_json.meta) id = r.id; });
      F.metaRowId = id;
      return id;
    });
  }
  function createFriendRoom() {
    Sound.ensure(); Sound.click();
    var pid = myPid();
    var code = E.generateFriendCode();
    var F = {
      role: 'host', code: code, pid: pid, session: 's' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36),
      courseKey: A.settings.course, holes: A.settings.holes, metaRowId: null, myRowId: null, players: [], meta: null,
      aiFill: false, online: null, note: '', pollTimer: 0, pollBusy: false, loading: true, error: '', starting: false, leaving: false
    };
    A.friend = F;
    showScreen('friendroom');
    renderFriendRoom();
    var course = D.COURSES[F.courseKey] || D.COURSES.A;
    sbReq('tournament_rooms', {
      method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal',
      body: { code: F.code, title: '파크게임 친구방', course_name: course.name, holes: F.holes }
    }).then(function () { return postFriendMeta(F); })
      .then(function (id) { if (A.friend !== F) return null; F.metaRowId = id; return postFriendPlayer(F, F.session); })
      .then(function (id) {
        if (A.friend !== F) return;
        F.myRowId = id; F.loading = false; F.online = true;
        renderFriendRoom();
        startFriendPoll();
      })
      .catch(function (err) {
        if (A.friend !== F) return;
        F.loading = false; F.online = false; F.error = '방을 만들지 못했어요 · 서버 오류(' + errCode(err) + ')';
        renderFriendRoom();
      });
  }
  function joinFriendRoom(raw) {
    var code = E.normalizeRoomCode(raw);
    if (!E.isValidRoomCode(code)) { setJoinError('방번호는 PG + 숫자/영문 4자리(총 6자)예요. 예) PG4829'); return; }
    var pid = myPid();
    Sound.ensure(); Sound.click();
    var goBtn = $('btnRoomJoinGo');
    if (goBtn) { goBtn.disabled = true; goBtn.textContent = '확인 중…'; }
    var finish = function () { if (goBtn) { goBtn.disabled = false; goBtn.textContent = '입장하기'; } };
    setJoinError('');
    sbReq('tournament_rooms?code=eq.' + encodeURIComponent(code) + '&select=code,title,course_name,holes,created_at&limit=1')
      .then(function (rooms) {
        if (!Array.isArray(rooms) || !rooms.length) { var e = new Error('not-found'); e.friendly = '방번호를 찾을 수 없어요. 다시 확인해 주세요.'; throw e; }
        return sbReq('tournament_scores?room_code=eq.' + encodeURIComponent(code) + '&select=id,player_name,group_name,total_strokes,total_par,holes_done,holes_json,updated_at&order=updated_at.asc&limit=24');
      })
      .then(function (rows) {
        var room = E.friendRoomFromRows(rows);
        var chk = E.friendCheckJoin(room, { pid: pid });
        if (!chk.ok) {
          var e = new Error(chk.reason);
          e.friendly = chk.reason === 'full' ? '정원이 4명 모두 찼어요 (최대 4명)' : chk.message;
          throw e;
        }
        var meta = room.meta;
        if (!meta || !meta.session) { var e2 = new Error('no-meta'); e2.friendly = '방번호를 찾을 수 없어요. 다시 확인해 주세요.'; throw e2; }
        var F = {
          role: 'guest', code: code, pid: pid, session: meta.session, courseKey: meta.courseKey || 'A', holes: meta.holes || 9,
          metaRowId: room.metaRowId, myRowId: null, players: [], meta: meta, aiFill: false, online: true, note: '',
          pollTimer: 0, pollBusy: false, loading: true, error: '', starting: false, leaving: false
        };
        F.players = (room.players || []).map(function (p) { return { pid: p.pid, name: p.name, gender: p.gender || 'm', age: p.age || 'youth', color: p.color, portraitKey: (p.gender || 'm') + '_' + (p.age || 'youth') }; });
        return postFriendPlayer(F, meta.session).then(function (id) { F.myRowId = id; return F; });
      })
      .then(function (F) {
        finish();
        closeSheet('sheetFriendJoin');
        A.friend = F; F.loading = false;
        showScreen('friendroom');
        renderFriendRoom();
        startFriendPoll();
      })
      .catch(function (err) {
        finish();
        setJoinError(err && err.friendly ? err.friendly : ('입장하지 못했어요 · 서버 오류(' + errCode(err) + ')'));
      });
  }
  function startFriendPoll() {
    var F = A.friend; if (!F) return;
    if (F.pollTimer) { clearInterval(F.pollTimer); F.pollTimer = 0; }
    F.pollTimer = setInterval(friendPoll, 2000);
    friendPoll();
  }
  function stopFriendPoll() {
    if (A.friend && A.friend.pollTimer) { clearInterval(A.friend.pollTimer); A.friend.pollTimer = 0; }
  }
  function friendPoll() {
    var F = A.friend; if (!F || F.pollBusy || F.leaving) return;
    F.pollBusy = true;
    sbReq('tournament_scores?room_code=eq.' + encodeURIComponent(F.code) + '&select=id,player_name,group_name,total_strokes,total_par,holes_done,holes_json,updated_at&order=updated_at.asc&limit=24')
      .then(function (rows) {
        if (A.friend !== F) return;
        F.pollBusy = false; F.online = true; F.loading = false; F.error = '';
        var room = E.friendRoomFromRows(rows);
        if (room.meta) { F.meta = room.meta; if (room.session) F.session = room.session; }
        if (room.metaRowId) F.metaRowId = room.metaRowId;
        (room.players || []).forEach(function (p) { if (p.pid === F.pid && p.rowId) F.myRowId = p.rowId; });
        F.players = (room.players || []).map(function (p) { return { pid: p.pid, name: p.name, gender: p.gender || 'm', age: p.age || 'youth', color: p.color, portraitKey: (p.gender || 'm') + '_' + (p.age || 'youth') }; });
        if (room.meta && room.meta.started) {
          if (F.startedHandled || F.starting) return;
          F.startedHandled = true;
          stopFriendPoll();
          beginFriendRound(F, room.meta);
          return;
        }
        if (A.screen === 'friendroom') renderFriendRoom();
      }).catch(function (err) {
        if (A.friend !== F) return;
        F.pollBusy = false; F.online = false; F.loading = false;
        F.note = '서버 연결 오류(' + errCode(err) + ')';
        if (A.screen === 'friendroom') renderFriendRoom();
      });
  }
  function friendRoomList(F) {
    var list = (F.players || []).slice();
    if (!list.some(function (p) { return p.pid === F.pid; })) {
      list.unshift({ pid: F.pid, name: A.custom.nick, gender: A.custom.gender, age: A.custom.age, color: hexOfBall(A.custom.ball), portraitKey: E.portraitKeyOf(A.custom) });
    }
    return list.slice(0, 4);
  }
  function renderFriendRoom() {
    var F = A.friend; if (!F) return;
    var codeEl = $('frCode'); if (codeEl) codeEl.textContent = F.code;
    var meta = F.meta || {};
    var hostPid = meta.hostPid || (F.role === 'host' ? F.pid : '');
    var list = friendRoomList(F);
    var slots = [];
    for (var i = 0; i < 4; i++) {
      var p = list[i];
      if (p) {
        var isMe = p.pid === F.pid, isHost = p.pid === hostPid;
        var badge = isHost ? '<span class="fr-badge host">👑 방장</span>' : '<span class="fr-badge ready">✔ 준비</span>';
        slots.push('<div class="m-slot fr-slot' + (isMe ? ' me' : '') + '"><div class="m-ava"><img src="' + portraitFor(p.portraitKey || (p.gender + '_' + p.age)) + '" alt=""></div>' +
          '<div class="m-info"><div class="m-name">' + esc(p.name) + (isMe ? ' <small>(나)</small>' : '') + '</div>' +
          '<div class="m-tag">' + tagOf(p.gender, p.age) + '</div>' + badge + '</div></div>');
      } else {
        slots.push('<div class="m-slot empty fr-slot"><div class="m-ava">＋</div><div class="m-info"><div class="m-name">친구 초대 대기</div><div class="m-tag">방번호를 공유하세요</div></div></div>');
      }
    }
    $('frSlots').innerHTML = slots.join('');
    var n = list.length;
    var statusEl = $('frStatus');
    if (F.loading) statusEl.textContent = F.role === 'host' ? '방을 만드는 중…' : '방에 들어가는 중…';
    else if (F.error) statusEl.textContent = F.error;
    else statusEl.textContent = n + '명 입장 · ' + (n >= 4 ? '정원이 모두 찼어요!' : '친구를 기다리는 중… (' + n + '/4)');
    var liveEl = $('frLive');
    liveEl.textContent = F.online === false ? '○ 오프라인' : (F.loading ? '… 연결 중' : '● 실시간 2초 갱신');
    liveEl.className = 'fr-live' + (F.online === false ? ' off' : (F.loading ? ' wait' : ''));
    var isHostRole = F.role === 'host';
    var aiWrap = $('frAiToggleWrap'), aiBox = $('frAiFill');
    aiWrap.style.display = isHostRole ? '' : 'none';
    aiBox.checked = !!F.aiFill;
    aiBox.disabled = !!F.starting || !!F.loading;
    var startBtn = $('btnFrStart'), hint = $('frHint');
    var plan = E.friendStartPlan({ players: list, hostPid: F.pid, aiFill: F.aiFill, session: F.session });
    if (isHostRole) {
      startBtn.style.display = '';
      var total = plan.ok ? plan.total : n;
      startBtn.textContent = F.starting ? '🚀 시작하는 중…' : ('🚀 게임 시작 (' + total + '명)');
      startBtn.disabled = !plan.ok || !!F.starting || !!F.loading || !!F.error;
      hint.textContent = plan.ok
        ? (plan.aiCount > 0 ? '친구 ' + plan.realCount + '명 + AI ' + plan.aiCount + '명으로 시작해요' : '같은 코스 · 같은 홀로 동시 출발!')
        : (plan.message || '');
    } else {
      startBtn.style.display = 'none';
      hint.textContent = '방장이 시작하기를 기다리는 중… 시작되면 자동으로 라운딩이 열려요';
    }
    $('frNote').innerHTML = (F.online === false ? '📴 ' + esc(F.note || '서버 연결 오류') + '<br>' : '') +
      '친구 화면에도 같은 대기실이 2초마다 실시간 갱신돼요 · 방장이 시작하면 같은 코스·홀수로 동시 출발! · 정원 4명(2~4명 시작 가능)';
  }
  function hostStartFriendRoom() {
    var F = A.friend; if (!F || F.role !== 'host' || F.starting) return;
    var list = friendRoomList(F);
    var plan = E.friendStartPlan({ players: list, hostPid: F.pid, aiFill: F.aiFill, session: F.session, rng: Math.random });
    if (!plan.ok) { toast(plan.message || '아직 시작할 수 없어요'); return; }
    Sound.click();
    F.starting = true; renderFriendRoom();
    var meta = Object.assign({}, F.meta || {}, {
      pgame: 1, friend: 1, meta: 1, hostPid: F.pid, hostName: A.custom.nick, session: F.session,
      started: true, startedAt: Date.now(), courseKey: F.courseKey, holes: F.holes, aiFill: !!F.aiFill, players: plan.players, at: new Date().toISOString()
    });
    ensureMetaRowId(F).then(function (id) {
      if (!id) throw new Error('meta-row-missing');
      return sbReq('tournament_scores?id=eq.' + encodeURIComponent(id), { method: 'PATCH', prefer: 'return=minimal', body: { holes_json: meta } });
    }).then(function () {
      if (A.friend !== F) return;
      F.starting = false;
      F.meta = { session: F.session, hostPid: F.pid, hostName: A.custom.nick, started: true, startedAt: meta.startedAt, courseKey: F.courseKey, holes: F.holes, aiFill: !!F.aiFill, roster: plan.players };
      stopFriendPoll();
      beginFriendRound(F, F.meta);
    }).catch(function (err) {
      if (A.friend !== F) return;
      F.starting = false;
      var noteEl = $('frNote');
      if (noteEl) noteEl.innerHTML = '⚠️ 시작 신호를 보내지 못했어요 · 서버 오류(' + esc(errCode(err)) + ') 다시 시도해 주세요.';
      renderFriendRoom();
    });
  }
  function beginFriendRound(F, meta) {
    var roster = (meta && meta.roster) || [];
    if (!roster.length) { toast('시작 정보를 받지 못했어요 · 다시 시도해 주세요'); return; }
    var local = E.friendLocalPlayers(roster, F.pid);
    if (!local.some(function (p) { return p.id === 'me'; })) {
      local.unshift({ id: 'me', name: A.custom.nick, gender: A.custom.gender, age: A.custom.age, isAI: false, color: hexOfBall(A.custom.ball) });
    }
    var courseKey = meta.courseKey || F.courseKey || A.settings.course;
    var holes = meta.holes || F.holes || A.settings.holes;
    var friendOpts = { code: F.code, pid: F.pid, session: meta.session || F.session, myRowId: F.myRowId, roster: roster, courseKey: courseKey, holes: holes };
    if (F.pollTimer) { clearInterval(F.pollTimer); F.pollTimer = 0; }
    A.friend = null;
    startRound({ mode: 'friend', players: local, courseKey: courseKey, holes: holes, roomCode: F.code, friend: friendOpts });
  }
  function leaveFriendRoom() {
    var F = A.friend; if (!F) { showScreen('lobby'); return; }
    F.leaving = true;
    if (F.pollTimer) { clearInterval(F.pollTimer); F.pollTimer = 0; }
    A.friend = null;
    Sound.click();
    showScreen('lobby');
    toast('친구 방에서 나왔어요');
  }
  function bindFriendRoom() {
    if ($('btnFrCopy')) $('btnFrCopy').onclick = function () { Sound.click(); copyFriendCode(); };
    if ($('btnFrShare')) $('btnFrShare').onclick = function () { shareFriendInvite(); };
    if ($('btnInviteCopy')) $('btnInviteCopy').onclick = function () {
      Sound.click();
      var el = $('inviteMsg');
      var txt = (el && el.value) ? el.value : (A.friend ? friendInviteMessage(A.friend.code) : '');
      copyTextResult(txt).then(function (r) {
        if (r.ok) toast('초대 문구를 복사했어요! 카톡에 붙여넣기 하세요', 3600, true);
        else toast('복사가 안 됐어요 · 문구를 길게 눌러 선택해 주세요', 3200, true);
      });
    };
    if ($('btnFriendLeave')) $('btnFriendLeave').onclick = function () { leaveFriendRoom(); };
    if ($('btnFrStart')) $('btnFrStart').onclick = function () { hostStartFriendRoom(); };
    if ($('frAiFill')) $('frAiFill').addEventListener('change', function () {
      var F = A.friend; if (!F || F.role !== 'host') return;
      F.aiFill = !!$('frAiFill').checked; Sound.click(); renderFriendRoom();
    });
    if ($('btnRoomJoinGo')) $('btnRoomJoinGo').onclick = function () { joinFriendRoom($('inpRoomCode') ? $('inpRoomCode').value : ''); };
    var inp = $('inpRoomCode');
    if (inp) {
      inp.addEventListener('input', function () {
        // 자동 대문자화 + PG 자동 접두 + 6자 제한
        var v = String(inp.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (v && v.charAt(0) !== 'P') v = ('PG' + v).slice(0, 6);
        if (inp.value !== v) inp.value = v;
        setJoinError('');
      });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnRoomJoinGo').click(); });
    }
  }
  /* ---------- 플레이 중 실시간 친구 점수·순위 동기화 ---------- */
  function stopFriendLive() {
    if (A.friendLive.timer) { clearInterval(A.friendLive.timer); A.friendLive.timer = 0; }
    A.friendLive.busy = false;
  }
  function startFriendLive() {
    stopFriendLive();
    var round = A.round; if (!round || !round.friend) return;
    A.friendLive.remotes = []; A.friendLive.note = ''; A.friendLive.online = null;
    A.friendLive.timer = setInterval(friendLivePoll, 3500);
    friendLivePoll();
  }
  function friendLivePoll() {
    var round = A.round; if (!round || !round.friend || round.finished) return;
    var L = A.friendLive; if (L.busy) return;
    L.busy = true;
    sbReq('tournament_scores?room_code=eq.' + encodeURIComponent(round.friend.code) + '&select=id,player_name,group_name,total_strokes,total_par,holes_done,holes_json,updated_at&order=updated_at.asc&limit=24')
      .then(function (rows) {
        L.busy = false;
        if (A.round !== round || round.finished) return;
        var room = E.friendRoomFromRows(rows);
        L.remotes = (room.players || []).filter(function (p) { return p.pid && p.pid !== round.friend.pid; });
        L.online = true; L.note = '';
        updateRankChip();
      }).catch(function (err) {
        L.busy = false; L.online = false; L.note = '친구 순위 동기화 오류(' + errCode(err) + ')';
      });
  }
  function pushFriendProgress(final) {
    var round = A.round; if (!round || !round.friend) return Promise.resolve(null);
    var me = myPlayer(); if (!me) return Promise.resolve(null);
    var fr = round.friend;
    if (!fr.myRowId) return Promise.resolve(null);
    var scores = (me.scores || []).map(function (v) { return Number(v) || 0; });
    var total = scores.reduce(function (s, v) { return s + v; }, 0);
    var parDone = 0;
    for (var i = 0; i < scores.length && i < round.holeList.length; i++) parDone += Number(round.holeList[i].par) || 0;
    var body = {
      total_strokes: total, total_par: parDone, holes_done: scores.length,
      holes_json: { pgame: 1, friend: 1, pid: fr.pid, session: fr.session, gender: A.custom.gender, age: A.custom.age, color: hexOfBall(A.custom.ball), scores: scores, parDone: parDone, finished: !!final, at: new Date().toISOString() }
    };
    return sbReq('tournament_scores?id=eq.' + encodeURIComponent(fr.myRowId), { method: 'PATCH', prefer: 'return=minimal', body: body })
      .then(function () { return true; })
      .catch(function (err) { A.friendLive.note = '점수 전송 오류(' + errCode(err) + ')'; return false; });
  }
  function friendStandingsFor(round) {
    var remotes = (A.friendLive && A.friendLive.remotes) || [];
    var fr = round.friend || {};
    var local = round.players.map(function (p) {
      return {
        id: p.id, pid: p.id === 'me' ? fr.pid : p.id, name: p.name,
        color: p.id === 'me' ? hexOfBall(A.custom.ball) : p.color, isAI: p.isAI,
        scores: p.scores, strokes: p.strokes, holedOut: p.holedOut,
        finished: p.holedOut && p.scores.length >= round.holeCount
      };
    });
    return E.friendStandings(local, remotes, round.holeList.map(function (h) { return h.par; }));
  }
  function loadFriendResults() {
    var R = A.result; if (!R || R.mode !== 'friend' || !R.friendCode || !R.friendInfo) return;
    var fr = R.friendInfo;
    sbReq('tournament_scores?room_code=eq.' + encodeURIComponent(R.friendCode) + '&select=id,player_name,group_name,total_strokes,total_par,holes_done,holes_json,updated_at&order=updated_at.asc&limit=24')
      .then(function (rows) {
        if (A.result !== R) return;
        var room = E.friendRoomFromRows(rows);
        var local = R.players.map(function (p) {
          return { id: p.id, pid: p.id === 'me' ? fr.pid : p.id, name: p.name, color: p.id === 'me' ? hexOfBall(A.custom.ball) : p.color, isAI: p.isAI, scores: p.scores, strokes: 0, holedOut: true, finished: true };
        });
        local.forEach(function (p) { p.finished = true; });
        var remotes = (room.players || []).filter(function (p) { return p.pid !== fr.pid; });
        R.friends = E.friendStandings(local, remotes, R.holeParList);
        R.friends = R.friends.map(function (r) { r.finished = r.isRemote ? r.finished : true; return r; });
        renderResultFriends();
      }).catch(function (err) {
        if (A.result !== R) return;
        R.friends = null;
        renderResultFriends('친구 결과를 불러오지 못했어요 (' + errCode(err) + ')');
      });
  }
  function renderResultFriends(msg) {
    var box = $('resultFriends'); if (!box) return;
    var R = A.result; if (!R || !R.friends) { box.innerHTML = msg ? '<div class="rf-empty">' + esc(msg) + '</div>' : ''; return; }
    var rows = R.friends.map(function (r) {
      var medal = r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : r.rank;
      var status = r.finished ? '<span class="rf-done">완주</span>' : '<span class="rf-playing">진행 중 ' + r.holesDone + '홀</span>';
      return '<div class="rf-row' + (r.isMe ? ' me' : '') + '"><span class="rf-rank">' + medal + '</span><span class="rf-dot" style="background:' + (r.color || '#fff') + '"></span>' +
        '<span class="rf-name">' + esc(r.name) + (r.isMe ? ' (나)' : '') + (r.isAI ? ' <small>[AI]</small>' : '') + '</span>' + status +
        '<span class="rf-total"><b>' + r.total + '</b>타</span></div>';
    }).join('');
    box.innerHTML = '<div class="rf-head">👥 친구 방 결과 <small>방번호 ' + esc(R.friendCode) + ' · 실시간 동기화</small></div>' + rows;
  }

  /* ============================================================
     라운드 시작 / 홀 진행
     ============================================================ */
  function buildHoleList(courseKey, holes, practiceHole) {
    // v1.2: 초급·중급·고급 3코스 (18홀 = 선택 난이도 + 다음 난이도, 예: 초급+중급)
    if (practiceHole) {
      var hd = E.holeDefOf(courseKey, practiceHole);
      var c = D.COURSES[courseKey];
      return [{ courseKey: courseKey, courseName: c.name, no: hd.no, par: hd.par, len: hd.len, bend: hd.bend, elev: hd.elev,
        fwScale: hd.fwScale, obExtra: hd.obExtra, bunkerScale: hd.bunkerScale, undulation: hd.undulation }];
    }
    var list = [];
    var keys = holes === 18 ? E.coursePairFor(courseKey) : [courseKey];
    keys.forEach(function (k) {
      var cc = D.COURSES[k];
      cc.holes.forEach(function (h, i) {
        var hd = E.holeDefOf(k, i + 1);
        list.push({ courseKey: k, courseName: cc.name, no: i + 1, par: h[1], len: h[0], bend: cc.bends[i], elev: cc.elevs[i],
          fwScale: hd.fwScale, obExtra: hd.obExtra, bunkerScale: hd.bunkerScale, undulation: hd.undulation });
      });
    });
    return list;
  }
  function makePlayerFromProfile(p, idx, isMe) {
    var custom = isMe ? A.custom : E.sanitizeCustom({
      nick: p.name, gender: p.gender, age: p.age,
      hat: idx % 4 === 0 ? 'cap' : idx % 4 === 1 ? 'visor' : idx % 4 === 2 ? 'bucket' : 'cap',
      hatColor: idx % D.HAT_COLORS.length, vestColor: idx % D.VEST_COLORS.length,
      pantsColor: idx % D.PANTS_COLORS.length, sunglasses: idx % 2 === 0,
      club: D.CLUBS[idx % D.CLUBS.length].id, ball: 'white'
    });
    return {
      id: isMe ? 'me' : (p.id || ('ai_' + idx)),
      name: p.name || custom.nick, isAI: !isMe, gender: p.gender || custom.gender, age: p.age || custom.age,
      portraitKey: (p.gender || custom.gender) + '_' + (p.age || custom.age),
      color: p.color || (isMe ? hexOfBall(A.custom.ball) : '#7FD4F5'),
      skill: p.skill || 0.75, custom: custom,
      scores: [], strokes: 0, holedOut: false, x: 0, z: 0, lie: 'tee', penalties: 0, teedOff: false
    };
  }
  function startRound(opts) {
    opts = opts || {};
    var mode = opts.mode || 'group';
    var courseKey = opts.courseKey || A.settings.course;
    var holes = opts.holes || A.settings.holes;
    var holeList;
    if (mode === 'practice') holeList = buildHoleList(courseKey, 1, A.settings.practiceHole || 1);
    else holeList = buildHoleList(courseKey, holes);
    var players;
    if (opts.players && opts.players.length) {
      players = opts.players.map(function (p, i) { return makePlayerFromProfile(p, i, p.id === 'me'); });
    } else if (mode === 'solo' || mode === 'practice') {
      players = [makePlayerFromProfile({ id: 'me', name: A.custom.nick, gender: A.custom.gender, age: A.custom.age }, 0, true)];
    } else {
      var group = E.makeAIGroup({ name: A.custom.nick, gender: A.custom.gender, age: A.custom.age }, Math.random, 3);
      players = group.map(function (p, i) { return makePlayerFromProfile(p, i, i === 0); });
    }
    // 혹시 내가 없으면 맨 앞에 추가
    if (!players.some(function (p) { return p.id === 'me'; })) {
      players.unshift(makePlayerFromProfile({ id: 'me', name: A.custom.nick, gender: A.custom.gender, age: A.custom.age }, 0, true));
      players = players.slice(0, 4);
    }
    var theme = E.seasonTimeOf(A.settings, new Date());
    var totalPar = holeList.reduce(function (s, h) { return s + h.par; }, 0);
    A.round = {
      mode: mode, courseKey: courseKey, holeCount: holeList.length, holeList: holeList,
      players: players, holeIndex: 0, geom: null, cup: null, teeOrder: [], ownerId: null, turnId: null,
      busy: false, canShoot: false, charging: false, finished: false,
      flagOut: true, aim: 0, aimBase: 0, aimOff: 0, needPower: null, lie: 'tee', maxDist: 105, exp: 1.6,
      shortGame: false, shotMode: 'full', presetPower: 0,
      theme: theme, roomCode: opts.roomCode || null, totalPar: totalPar, crewParty: !!opts.crewParty,
      curve: 0, gear: E.gearBonuses(A.gear),
      friend: opts.friend || null, holeScores: [], holeSheetOpen: false, advanceArmed: false,
      startedAt: Date.now(), attempts: 0
    };
    A.timing.override = null; A.timing.last = null;
    closeAllSheets();
    showScreen('play');
    ensureScene();
    if (!A.scene) { toast('이 기기에서는 3D 화면을 열 수 없어요'); return; }
    applyThemeToScene();
    startHole(0);
    if (opts.friend) startFriendLive();
  }
  function myPlayer() { return A.round ? A.round.players.filter(function (p) { return p.id === 'me'; })[0] : null; }
  function playerById(id) { if (!A.round) return null; return A.round.players.filter(function (p) { return p.id === id; })[0] || null; }
  function applyThemeToScene() {
    if (!A.scene || !A.round) return;
    var th = A.round.theme;
    A.scene.setTheme(th.season, th.time);
    Sound.syncTheme(th.season, th.time);
    if (A.round.geom && A.round.geom.wind) Sound.syncWind(A.round.geom.wind);
  }
  var TEE_SPOTS = [{ x: 0.15, z: -0.2 }, { x: -0.75, z: -0.55 }, { x: 0.75, z: -0.55 }, { x: -0.1, z: -1.05 }];
  function startHole(index) {
    var round = A.round; if (!round) return;
    round.holeIndex = index;
    round.holeSheetOpen = false;
    // v2.1 스코어 원장(holeScores) 기준으로 완료 홀 점수를 재구성 — 홀 전환·재시작 후에도 점수 누락 0건
    syncScoresFromLedger(round, index);
    var hole = round.holeList[index];
    var geom = E.buildHole({ no: hole.no, par: hole.par, len: hole.len, bend: hole.bend, elev: hole.elev,
      fwScale: hole.fwScale, obExtra: hole.obExtra, bunkerScale: hole.bunkerScale, undulation: hole.undulation });
    round.geom = geom; round.cup = geom.cup;
    round.players.forEach(function (p, i) {
      p.strokes = 0; p.holedOut = false; p.teedOff = false; p.limitPrompted = false;
      p.lie = 'tee'; p.x = TEE_SPOTS[i % 4].x; p.z = TEE_SPOTS[i % 4].z;
    });
    var scores = {};
    round.players.forEach(function (p) { scores[p.id] = p.scores.slice(); });
    round.teeOrder = E.computeTeeOrder(round.players, index, scores, Math.random);
    round.ownerId = round.teeOrder[0];
    round.flagOut = true; round.needPower = null; round.aim = 0; round.aimBase = 0; round.aimOff = 0;
    round.shortGame = false; round.shotMode = 'full'; round.presetPower = 0;
    round.busy = false; round.canShoot = false; round.charging = false;
    resetGaugePresetUi();
    updateShotModeBadge(null);

    A.scene.loadHole(geom, hole.courseKey);
    applyThemeToScene();
    A.scene.setFlagOut(true);
    round.curve = 0; A.curve = 0; A.timing.override = null;
    updateCurveUI(); updatePuttingUI(false);
    var tp = $('timingPop'); if (tp) tp.classList.remove('show');
    updateHoleChip(); updateMinimap(); updateRankChip(); updateFlagButtons();
    $('flagTag').classList.remove('show');
    // 티샷 순서 안내
    var owner = playerById(round.ownerId);
    var ownerName = owner.name + (owner.isAI ? ' [AI]' : '');
    if (index === 0) {
      termBannerText('오너', '1번 홀 티샷 순서는 순서 뽑기! ' + ownerName + ' 오너');
    } else {
      termBannerText('오너', '전 홀 최저 타수 ' + ownerName + ' 오너' + (hasBackCountTee() ? ' (동타 → 백카운트)' : ''));
    }
    setTimer('holeIntro', function () {
      if (!A.round || A.round.holeIndex !== index) return;
      setupTurn(round.ownerId);
    }, 650);
  }
  function hasBackCountTee() {
    var round = A.round; if (!round || round.holeIndex === 0) return false;
    var prev = round.players.map(function (p) { return p.scores[p.scores.length - 1]; });
    var min = Math.min.apply(null, prev);
    return prev.filter(function (v) { return v === min; }).length > 1;
  }

  /* ---------- 턴 준비 ---------- */
  function turnReason() {
    var round = A.round;
    var notHoled = round.players.filter(function (p) { return !p.holedOut; });
    var needTee = notHoled.filter(function (p) { return p.strokes === 0; });
    return needTee.length ? 'tee' : 'original';
  }
  function setupTurn(id) {
    var round = A.round; if (!round || round.finished) return;
    var p = playerById(id); if (!p) return;
    round.turnId = id;
    round.busy = false; round.canShoot = false; round.charging = false;
    cancelChargeLoop();
    // 공들 갱신
    A.scene.setBalls(round.players.map(function (pl) {
      return { id: pl.id, x: pl.x, z: pl.z, color: pl.id === 'me' ? hexOfBall(A.custom.ball) : pl.color };
    }));
    A.scene.setActiveBall(id);
    // 조준 초기값 = 홀컵 방향(상대 조준: 그린 뒤·옆 어디서든 핀이 정면 + 좌우 드래그는 핀 기준 ±58°)
    var aim = E.aimBaseToCup(round.geom, p.x, p.z);
    round.aimBase = aim; round.aimOff = 0; round.aim = aim;
    updateTurnChip(); updateRankChip(); updateWindBadge(); updateMinimap(); updateFlagButtons();
    resetGaugePresetUi();
    updateShotModeBadge(null);

    if (p.id === 'me') {
      A.scene.setGolferCustom(A.custom);
      A.scene.setPhase('address');
      A.scene.placeGolfer(p.x, p.z, aim);
      beginPlayerTurn(p);
    } else {
      A.scene.setGolferCustom(p.custom);
      A.scene.setPhase('address');
      A.scene.placeGolfer(p.x, p.z, aim);
      updatePuttingUI(E.classifyLie(round.geom, p.x, p.z) === 'green' || E.distToCup(round.geom, p.x, p.z) <= E.SHORT_GAME_DIST_M);
      var reason = turnReason();
      if (reason === 'original') {
        refSay('originalFirst');
        termBanner('originalFirst');
      }
      setPhaseBadge('🤖 ' + p.name + ' 차례', 'ph-wait');
      $('shotBtn').classList.add('disabled', 'ai-turn');
      $('shotBtnMain').textContent = '🤖';
      $('shotBtnSub').textContent = p.name + (p.isAI ? ' [AI]' : '');
      setTimer('aiTurn', function () {
        if (!A.round || A.round.turnId !== p.id || A.round.finished) return;
        aiShoot(p);
      }, 780);
    }
  }
  // v1.1: 그린 위 또는 남은 거리 ≤ 18m → 자동 퍼터/어프로치 모드(엔진 shotConfigFor)
  function shotConfigFor(lie, distToPin) {
    return E.shotConfigFor(lie, distToPin);
  }
  function computeNeedPower(geom, p, cfg) {
    var dist = E.distToCup(geom, p.x, p.z);
    if (dist > cfg.maxDist * 0.9999) return null;
    return clamp(E.powerForDistance(dist, cfg.maxDist, cfg.exp), 0.1, 1);
  }
  function updateShotModeBadge(cfg, distToPin) {
    var el = $('shotModeBadge'); if (!el) return;
    if (cfg && cfg.shortGame) {
      el.style.display = '';
      el.className = 'shot-mode-badge ' + (cfg.mode === 'putter' ? 'putter' : 'approach');
      // v1.2: 중앙 상단 어드레스 칩 바로 아래 컴팩트 2줄 — 좌우 HUD 아이콘과 겹침 0건
      el.innerHTML = '<span>' + (cfg.mode === 'putter' ? '⛳ 퍼터 모드' : '🎯 어프로치 모드') + '</span><small>' + Number(distToPin).toFixed(1) + 'm · 최대 ' + cfg.maxDist.toFixed(1) + 'm</small>';
    } else {
      el.style.display = 'none';
      el.className = 'shot-mode-badge';
      el.textContent = '';
    }
  }
  function resetGaugePresetUi() {
    var round = A.round; if (round) round.presetPower = 0;
    var g = $('powerGauge'); if (g) g.classList.remove('preset', 'dragging');
    var sub = $('shotBtnSub'); if (sub) sub.textContent = '꾹 눌러 충전';
    A.gauge.dragging = false; A.gauge.pointerId = null;
  }
  function beginPlayerTurn(p) {
    var round = A.round, geom = round.geom;
    var lie = E.classifyLie(geom, p.x, p.z);
    if (lie === 'OB') {
      // 방어: OB 위치로 턴이 넘어오면 안전 영역 안쪽으로 클램프하고 핀 방향 조준 재정렬
      var safe = E.clampToSafeArea(geom, p.x, p.z, 1.1);
      p.x = safe.x; p.z = safe.z; A.scene.setBallPos(p.id, p.x, p.z);
      lie = E.classifyLie(geom, p.x, p.z);
      if (lie === 'OB') lie = 'rough';
      round.aimBase = E.aimBaseToCup(geom, p.x, p.z); round.aimOff = 0; round.aim = round.aimBase;
      A.scene.setAim(round.aim); A.scene.placeGolfer(p.x, p.z, round.aim);
    }
    p.lie = lie; round.lie = lie;
    var distToPin = E.distToCup(geom, p.x, p.z);
    var cfg = shotConfigFor(lie, distToPin);
    // v2.0: 장착한 클럽·공 레벨 보너스 — 파워→최대 비거리, 정확도→PERFECT 존, 직진성→타이밍 오차, 굴림→런 비율
    var gb = E.gearBonuses(A.gear);
    round.gear = gb;
    if (!cfg.shortGame) cfg = Object.assign({}, cfg, { maxDist: cfg.maxDist * gb.maxDistMul });
    round.maxDist = cfg.maxDist; round.exp = cfg.exp;
    round.shortGame = !!cfg.shortGame; round.shotMode = cfg.mode;
    round.needPower = computeNeedPower(geom, p, cfg);
    round.needPowerRaw = round.needPower;
    updatePuttingUI(lie === 'green' || !!cfg.shortGame);
    updateCurveUI();
    round.presetPower = 0;
    var slope = E.slopeLabel(geom, p.x, p.z);
    var slopeSign = slope === '오르막' ? 0.6 : slope === '내리막' ? 1.5 : 1;
    A.scene.setShotConfig({ ballPos: { x: p.x, z: p.z }, lie: lie, maxDist: cfg.maxDist, exp: cfg.exp, needPower: round.needPower, slopeSign: slopeSign, shortGame: !!cfg.shortGame, mode: cfg.mode });
    A.scene.setPhase('address');
    A.scene.setAim(round.aim);
    A.scene.setCharge(0);
    A.scene.setPower(0, round.needPower);
    round.busy = false; round.canShoot = true; round.charging = false;
    $('shotBtn').classList.remove('disabled', 'ai-turn', 'charging');
    $('shotBtnMain').textContent = '샷';
    $('shotBtnSub').textContent = '꾹 눌러 충전';
    resetGaugePresetUi();
    updateShotModeBadge(cfg, distToPin);
    setPhaseBadge('어드레스', '');
    updateGauge(0);
    updateWindBadge();
    updateTurnChip();
    updateFlagButtons();
    updateMinimap();
    if (lie === 'green') {
      termBanner('green'); refSay('green');
      // 그린 위 동반자 방해 → 마크 안내
      var blocking = round.players.some(function (o) {
        if (o.id === p.id || o.holedOut) return false;
        var dCup = E.distToCup(geom, o.x, o.z);
        if (dCup > geom.greenR || dCup < 0.8) return false;
        // 내 공-컵 선분 근처인지
        var ax = p.x, az = p.z, bx = geom.cup.x, bz = geom.cup.z;
        var t = ((o.x - ax) * (bx - ax) + (o.z - az) * (bz - az)) / ((bx - ax) * (bx - ax) + (bz - az) * (bz - az) || 1);
        if (t <= 0.02 || t >= 1) return false;
        var px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        return Math.hypot(o.x - px, o.z - pz) < 1.6;
      });
      if (blocking) { setTimer('markHint', function () { if (A.round && A.round.turnId === p.id) { refSay('mark'); termBanner('marker'); } }, 1600); }
    } else if (lie === 'bunker') { termBanner('bunker'); }
    else if (lie === 'rough') { termBanner('rough'); }
    else if (round.holeIndex === 0 && p.strokes === 0) { termBanner('tee'); }
    if (p.strokes === 0 && round.holeIndex === 0) termBanner('address');
  }

  /* ---------- v2.0 타이밍 샷 · DRAW/FADE 커브 · 퍼팅 모드 UI ---------- */
  function timingSweetMul() { return (E.gearBonuses(A.gear) || {}).sweetBandMul || 1; }
  function currentTimingJudge() {
    var n = (A.timing && A.timing.override != null) ? A.timing.override : E.timingNeedle(now());
    var j = E.judgeTiming(n, timingSweetMul());
    A.timing.last = j; A.timing.pos = n;
    return j;
  }
  function startTimingLoop() {
    stopTimingLoop();
    if (!global.requestAnimationFrame) return;
    A.timing.raf = global.requestAnimationFrame(timingTick);
  }
  function stopTimingLoop() {
    if (A.timing.raf) { try { global.cancelAnimationFrame(A.timing.raf); } catch (e) {} A.timing.raf = 0; }
  }
  function timingTick() {
    if (A.screen !== 'play') { A.timing.raf = 0; return; }
    A.timing.raf = global.requestAnimationFrame(timingTick);
    var round = A.round;
    var n = E.timingNeedle(now());
    A.timing.pos = n;
    var needle = $('timingNeedle'); if (needle) needle.style.setProperty('--n', n.toFixed(4));
    var reading = !!(round && round.turnId === 'me' && round.canShoot && !round.finished);
    var bar = $('timingBar'); if (bar) bar.style.opacity = reading ? '1' : '0.6';
    var ro = $('timingReadout');
    if (ro) {
      if (reading) {
        var j = E.judgeTiming(n, timingSweetMul());
        ro.textContent = j.label + ' · ' + j.ko + (round.curve ? ' · ' + E.curveLabel(round.curve) : '');
      } else ro.textContent = '상대 차례… 타이밍 준비!';
    }
  }
  function showTimingPop(judge, ev) {
    var el = $('timingPop'); if (!el || !judge) return;
    $('timingPopLabel').textContent = judge.label;
    $('timingPopSub').textContent = judge.ko + (ev && ev.perfect && judge.grade === 'perfect' ? ' · 금색 존 적중!' : '');
    el.className = 'timing-pop ' + judge.grade;
    void el.offsetWidth; el.classList.add('show');
    clearTimer('timingPop');
    A.timers.timingPop = setTimeout(function () { el.classList.remove('show'); }, 1500);
  }
  function updateCurveUI() {
    var round = A.round; var c = round ? (round.curve || 0) : 0;
    var draw = $('curveDraw'), fade = $('curveFade'), label = $('curveLabel'), dot = $('curveMeterDot');
    var pct = Math.round(Math.abs(c) * 100);
    if (draw) { draw.classList.toggle('on', c < -0.04); draw.textContent = c < -0.04 ? '◀ DRAW ' + pct + '%' : '◀ DRAW'; }
    if (fade) { fade.classList.toggle('on', c > 0.04); fade.textContent = c > 0.04 ? 'FADE ' + pct + '% ▶' : 'FADE ▶'; }
    if (label) label.textContent = E.curveLabel(c);
    if (dot) dot.style.left = (50 + c * 42).toFixed(1) + '%';
  }
  function setCurveValue(v, silent) {
    var round = A.round;
    var c = clamp(Number(v) || 0, -1, 1);
    if (Math.abs(c) < 0.05) c = 0;
    if (round) round.curve = c;
    A.curve = c;
    updateCurveUI();
    if (!silent) Sound.click();
  }
  function updatePuttingUI(on) {
    var hud = $('playHud'); if (hud) hud.classList.toggle('putting', !!on);
    if (A.scene && A.scene.setPuttingMode) A.scene.setPuttingMode(!!on);
  }
  function bindCurveChips() {
    var ctrl = $('curveCtrl'); if (!ctrl) return;
    var drag = null;
    ctrl.addEventListener('pointerdown', function (e) {
      var chip = e.target.closest('.curve-chip'); if (!chip) return;
      var round = A.round; if (!round || round.turnId !== 'me' || round.finished) return;
      e.preventDefault(); e.stopPropagation();
      var dir = chip.dataset.curveDir === 'fade' ? 1 : -1;
      var cur = round.curve || 0;
      var sameDir = Math.abs(cur) > 0.05 && Math.sign(cur) === dir;
      drag = { pointerId: e.pointerId, x0: e.clientX, dir: dir, moved: false };
      try { chip.setPointerCapture(e.pointerId); } catch (err) {}
      // 탭: 45% → (같은 칩 한 번 더) 82% → (한 번 더) 직진 0%
      var base = sameDir ? (Math.abs(cur) < 0.6 ? 0.82 : 0) : 0.45;
      drag.base = base;
      setCurveValue(dir * base, true);
    });
    ctrl.addEventListener('pointermove', function (e) {
      if (!drag) return;
      e.preventDefault();
      var dx = (e.clientX - drag.x0) * drag.dir;   // 칩 바깥쪽으로 드래그할수록 커브가 세진다
      if (Math.abs(dx) > 5) drag.moved = true;
      if (drag.moved) setCurveValue(drag.dir * clamp(0.45 + dx / 70, 0.12, 1), true);
    });
    function end(e) {
      if (!drag) return;
      if (e && e.pointerId != null && drag.pointerId != null && e.pointerId !== drag.pointerId) return;
      drag = null; updateCurveUI();
    }
    ctrl.addEventListener('pointerup', end);
    ctrl.addEventListener('pointercancel', end);
  }

  /* ---------- 충전 & 샷 ---------- */
  function cancelChargeLoop() {
    if (A.charge.raf) { global.cancelAnimationFrame(A.charge.raf); A.charge.raf = 0; }
    A.charge.holding = false;
  }
  function chargeLoop() {
    if (!A.charge.holding) return;
    var round = A.round; if (!round) return;
    var el = now() - A.charge.t0;
    var power = clamp01(el / CHARGE_MS);
    A.charge.power = power;
    A.scene.setCharge(power);
    A.scene.setPower(power, round.needPower);
    updateGauge(power);
    A.charge.raf = global.requestAnimationFrame(chargeLoop);
  }
  function shotPointerDown(e) {
    e.preventDefault();
    var round = A.round; if (!round || round.finished || !round.canShoot || round.busy || round.charging) return;
    if (round.turnId !== 'me') return;
    Sound.ensure();
    round.charging = true; round.canShoot = false;
    A.charge.holding = true; A.charge.t0 = now(); A.charge.power = 0;
    $('shotBtn').classList.add('charging');
    $('powerGauge').classList.remove('preset');
    A.scene.setPhase('backswing');
    setPhaseBadge('백스윙', 'ph-backswing');
    termBanner('backswing');
    A.charge.raf = global.requestAnimationFrame(chargeLoop);
  }
  function shotPointerUp(e) {
    if (e && e.preventDefault) e.preventDefault();
    var round = A.round;
    if (!round || !round.charging) return;
    round.charging = false;
    var elapsed = now() - A.charge.t0;
    cancelChargeLoop();
    $('shotBtn').classList.remove('charging');
    // v1.1: 게이지로 세기를 미리 맞춘 상태에서 샷 버튼을 짧게 탭하면 그 세기로 바로 발사
    if (elapsed <= TAP_MS && round.presetPower > 0) {
      var preset = clamp(round.presetPower, PRESET_MIN_POWER, 1);
      round.presetPower = 0;
      resetGaugePresetUi();
      executeMyShot(preset, currentTimingJudge());
      return;
    }
    // rAF 프레임이 늦어도 떼는 순간의 실제 경과 시간으로 파워 확정
    var power = clamp01(elapsed / CHARGE_MS);
    if (power < MIN_POWER) {
      // 취소 — 스트로크 아님
      round.canShoot = true;
      A.scene.setPhase('address'); A.scene.setCharge(0);
      if (round.presetPower > 0) {
        A.scene.setPower(round.presetPower, round.needPower);
        updateGauge(round.presetPower);
        $('powerGauge').classList.add('preset');
      } else {
        A.scene.setPower(0, round.needPower);
        updateGauge(0);
      }
      setPhaseBadge('어드레스', '');
      termBanner('address');
      toast(round.presetPower > 0 ? '샷 버튼을 짧게 탭하면 예약한 세기로 발사돼요' : '조금 더 꾹 눌러 충전해 주세요');
      return;
    }
    round.presetPower = 0;
    resetGaugePresetUi();
    executeMyShot(power, currentTimingJudge());
  }

  /* ---------- v1.1: 오른쪽 세로 파워 게이지 직접 탭·드래그 조절 ---------- */
  function gaugePowerFromEvent(e) {
    var track = $('pgTrack');
    var r = track && track.getBoundingClientRect ? track.getBoundingClientRect() : null;
    var h = (r && r.height > 0) ? r.height : 205;
    var top = r ? r.top : 0;
    var p = clamp((top + h - e.clientY) / h, PRESET_MIN_POWER, 1);
    var round = A.round;
    // 금색 존(거리 마커) 근처가으면 자동 스냅 → 누르면 핀에 정확히 안착
    if (round && round.needPower != null && Math.abs(p - round.needPower) <= 0.032) p = round.needPower;
    return p;
  }
  function setPresetPower(power) {
    var round = A.round; if (!round || round.finished) return false;
    if (round.turnId !== 'me' || !round.canShoot || round.busy || round.charging) return false;
    var p = clamp(Number(power) || 0, PRESET_MIN_POWER, 1);
    round.presetPower = p;
    A.scene.setPower(p, round.needPower);       // 바닥 착지 원·점선 궤적 실시간 갱신
    updateGauge(p);                             // 0% 숫자·채움 바·핸들 실시간 갱신
    var g = $('powerGauge'); if (g) g.classList.add('preset');
    var sub = $('shotBtnSub'); if (sub) sub.textContent = '탭하면 ' + Math.round(p * 100) + '% 발사';
    return true;
  }
  function bindPowerGauge() {
    var g = $('powerGauge'); if (!g) return;
    g.style.touchAction = 'none';
    g.addEventListener('pointerdown', function (e) {
      var round = A.round; if (!round || round.turnId !== 'me' || !round.canShoot || round.busy || round.charging) return;
      e.preventDefault(); e.stopPropagation();
      A.gauge.dragging = true; A.gauge.pointerId = e.pointerId == null ? 1 : e.pointerId;
      try { if (g.setPointerCapture) g.setPointerCapture(A.gauge.pointerId); } catch (err) {}
      g.classList.add('dragging');
      setPresetPower(gaugePowerFromEvent(e));
    });
    g.addEventListener('pointermove', function (e) {
      if (!A.gauge.dragging) return;
      if (e.pointerId != null && A.gauge.pointerId != null && e.pointerId !== A.gauge.pointerId) return;
      e.preventDefault();
      setPresetPower(gaugePowerFromEvent(e));
    });
    function endGauge(e) {
      if (!A.gauge.dragging) return;
      if (e && e.pointerId != null && A.gauge.pointerId != null && e.pointerId !== A.gauge.pointerId) return;
      A.gauge.dragging = false; A.gauge.pointerId = null;
      g.classList.remove('dragging');
    }
    g.addEventListener('pointerup', endGauge);
    g.addEventListener('pointercancel', endGauge);
    g.addEventListener('lostpointercapture', endGauge);
  }
  function swingSequence(p, shot, isPutt, then) {
    // 임팩트 → 피니시 → 비행 → then
    setPhaseBadge('임팩트', 'ph-impact');
    termBanner('impact');
    A.scene.setPhase('impact');
    flashEffect();
    if (isPutt) Sound.putt(); else Sound.hit(shot.power);
    setTimer('swingImpact', function () {
      if (!A.scene) return;
      setPhaseBadge('피니시', 'ph-finish');
      termBanner('finish');
      A.scene.setPhase('finish');
      A.scene.playShot({
        id: p.id, fromX: shot.fromX, fromZ: shot.fromZ, toX: shot.toX, toZ: shot.toZ,
        apex: shot.apex, flightMs: shot.flightMs, rollMs: shot.rollMs, carryFrac: shot.carryFrac,
        rollBounce: shot.rollBounce, lie: p.lie, shortGame: !!shot.shortGame, curve: shot.curve || 0,
        timingGrade: shot.timingGrade || null, errorDeg: shot.errorDeg
      }).then(function () {
        setTimer('afterSwing', function () {
          if (A.round && A.round.turnId === p.id && !A.round.finished) setPhaseBadge(p.id === 'me' ? '어드레스' : '대기', p.id === 'me' ? '' : 'ph-wait');
          then();
        }, 260);
      });
    }, 120);
  }
  function computeShotResult(p, aim, ev, lie, geom, curve, gb) {
    var round = A.round;
    var shortGame = !!(round && round.shortGame);
    var g2 = gb || (round && round.gear) || null;
    var traj = E.shotTrajectory(geom, {
      fromX: p.x, fromZ: p.z, aim: aim, dist: ev.dist, errorDeg: ev.errorDeg, lie: lie, shortGame: shortGame,
      curve: curve || 0, gear: { rollBonus: g2 ? g2.rollBonus : 0 }
    });
    var eff = traj.effDist;
    // v1.2: 실제 파크골프 저탄도·런 물리 — 캐리 22% : 굴림 78%, 최고 높이 ≤1.4m(어프로치 ≤0.25m, 퍼터 ≤0.06m)
    return {
      fromX: p.x, fromZ: p.z, toX: traj.toX, toZ: traj.toZ,
      effDist: eff, carryFrac: traj.carryFrac,
      flightMs: traj.flightMs, rollMs: traj.rollMs, apex: traj.apex, rollBounce: traj.rollBounce,
      carryX: traj.carryX, carryZ: traj.carryZ,
      perfect: !!ev.perfect, errorDeg: ev.errorDeg, power: ev.power, dist: ev.dist,
      fromLie: lie, shortGame: shortGame, bounced: traj.bounced,
      curve: traj.curve || 0, timingGrade: ev.timingGrade || null
    };
  }
  function executeMyShot(power, judge) {
    var round = A.round, p = myPlayer(), geom = round.geom;
    round.canShoot = false; round.busy = true;
    p.strokes += 1; p.teedOff = true;
    var cfg = { maxDist: round.maxDist, exp: round.exp };
    var gb = round.gear || E.gearBonuses(A.gear);
    if (!judge) judge = currentTimingJudge();
    var ev = E.evaluateShot({
      power: power, needPower: round.needPower, maxDist: cfg.maxDist, exp: cfg.exp, rng: Math.random,
      grade: judge.grade, errorMul: gb.errorMul, shortGame: round.shortGame, sweetBand: gb.sweetBand
    });
    var shot = computeShotResult(p, round.aim, ev, round.lie, geom, round.curve || 0, gb);
    showTimingPop(judge, ev);
    if (ev.perfect) toast(round.shortGame ? '퍼펙트! 금색 존 정확 안착 🎯' : '퍼펙트 스트라이크! 금색 존 정확 적중 🎯', 1400);
    else if (judge.grade === 'perfect') toast('PERFECT! 완벽 스트레이트 ✨', 1100);
    updateRankChip();
    swingSequence(p, shot, round.lie === 'green', function () { afterShotLanded(p, shot, false); });
  }

  /* ---------- AI 샷 ---------- */
  function aiShoot(p) {
    var round = A.round, geom = round.geom; if (!round || round.finished) return;
    var lie = E.classifyLie(geom, p.x, p.z); if (lie === 'OB') lie = 'rough';
    p.lie = lie; round.lie = lie;
    var dist = E.distToCup(geom, p.x, p.z);
    var cfg = shotConfigFor(lie, dist);
    round.maxDist = cfg.maxDist; round.exp = cfg.exp; round.shortGame = !!cfg.shortGame; round.shotMode = cfg.mode;
    var need = clamp(E.powerForDistance(dist, cfg.maxDist, cfg.exp), 0.1, 1);
    var skill = p.skill || 0.72;
    var noise = (Math.random() - 0.5) * 2;
    // 실력이 높을수록 필요 파워에 가깝게
    var power = clamp(need + noise * (1 - skill) * 0.34 + (Math.random() < 0.25 ? noise * 0.08 : 0), 0.1, 1);
    // AI도 핀 정면 기준 조준(그린 뒤에서도 정확히 핀을 향함)
    var aimTarget = E.aimBaseToCup(geom, p.x, p.z);
    round.aimBase = aimTarget; round.aimOff = 0; round.aim = aimTarget;
    A.scene.setAim(aimTarget);
    A.scene.placeGolfer(p.x, p.z, aimTarget);
    A.scene.setShotConfig({ ballPos: { x: p.x, z: p.z }, lie: lie, maxDist: cfg.maxDist, exp: cfg.exp, needPower: need, slopeSign: 1, shortGame: !!cfg.shortGame, mode: cfg.mode });
    var ev = E.evaluateShot({ power: power, needPower: need, maxDist: cfg.maxDist, exp: cfg.exp, rng: Math.random });
    // AI는 금색 존 아니어도 실력에 따라 오차를 줄임
    if (!ev.perfect) ev.errorDeg = ev.errorDeg * (0.45 + (1 - skill) * 0.9) + noise * (1 - skill) * 9;
    var shot = computeShotResult(p, aimTarget, ev, lie, geom);
    // AI가 초록/페어웨이 밖으로 크게 벗어나지 않도록 약한 보정 (가끔 OB 가능)
    p.strokes += 1; p.teedOff = true;
    round.busy = true;
    updateRankChip();
    setPhaseBadge('백스윙', 'ph-backswing');
    termBanner('backswing');
    A.scene.setPhase('backswing');
    A.scene.setCharge(Math.min(1, power));
    A.scene.setPower(power, need);
    updateGauge(power);
    setTimer('aiSwing', function () {
      if (!A.round || A.round.turnId !== p.id || A.round.finished) return;
      swingSequence(p, shot, lie === 'green', function () { afterShotLanded(p, shot, true); });
    }, 620);
  }

  /* ---------- 샷 착지 처리 ---------- */
  function afterShotLanded(p, shot, isAI) {
    var round = A.round; if (!round || round.finished) return;
    var geom = round.geom;
    p.x = shot.toX; p.z = shot.toZ;
    A.scene.setBallPos(p.id, p.x, p.z);
    updateMinimap();
    if (shot.bounced && !isAI) toast('완충 러프에 멈춤 · OB를 면했어요 🍀', 1300);
    var dCup = E.distToCup(geom, p.x, p.z);

    // 1) 깃대 미제거 + 그린 퍼팅이 홀컵 근처 → 깃대 맞음 2벌타
    if (dCup <= SINK_R && shot.fromLie === 'green' && !round.flagOut) {
      p.strokes += E.PENALTY_STROKES; p.penalties += E.PENALTY_STROKES;
      var ang = Math.atan2(p.x - geom.cup.x, -(p.z - geom.cup.z)) || 0;
      p.x = geom.cup.x + Math.sin(ang) * 1.0; p.z = geom.cup.z - Math.cos(ang) * 1.0;
      A.scene.setBallPos(p.id, p.x, p.z);
      refSay('flagIn'); termBanner('flag');
      Sound.penalty();
      celebrate('깃대 맞음!', '+2벌타 · 깃대를 뽑고 퍼팅하세요');
      if (p.id === 'me') toast('깃대를 뽑지 않고 퍼팅해 맞았어요 · +2벌타');
      else toast(p.name + ' 깃대 맞음 +2벌타');
      updateRankChip(); updateMinimap();
      finishShotCommon(p);
      return;
    }
    // 2) 컵인
    if (dCup <= SINK_R) { holeOut(p, isAI); return; }
    // 3) OB 판정
    var lie = E.classifyLie(geom, p.x, p.z);
    if (lie === 'OB') { handleOB(p, shot, isAI); return; }
    p.lie = lie;
    if (lie === 'green') {
      if (!isAI) { refSay('green'); termBanner('green'); }
      else if (Math.random() < 0.55) { termBanner('green'); }
      emojiReact(p, 'nice');
    } else if (lie === 'bunker') {
      if (!isAI) termBanner('bunker');
      else if (Math.random() < 0.4) termBanner('bunker');
    } else if (lie === 'rough') {
      if (!isAI) termBanner('rough');
    }
    if (!isAI && dCup < 4.5 && dCup > SINK_R) emojiReact(p, 'nice');
    finishShotCommon(p);
  }
  function finishShotCommon(p) {
    updateRankChip(); updateMinimap(); updateWindBadge();
    // v1.1: 홀 타수 상한(파×2, 최대 10타) 안내/자동 마감
    if (p && !p.holedOut && checkStrokeLimit(p)) return;
    setTimer('nextTurn', function () {
      if (!A.round || A.round.finished) return;
      advanceTurn();
    }, p && p.id === 'me' ? 380 : 320);
  }

  /* ---------- v1.1: 홀 타수 상한(더블파/10타) 안내 & 자동 마감 ---------- */
  var limitSheetEl = null;
  function ensureLimitSheet() {
    if (limitSheetEl) return limitSheetEl;
    limitSheetEl = doc.createElement('div');
    limitSheetEl.className = 'sheet'; limitSheetEl.id = 'sheetLimit';
    limitSheetEl.innerHTML = '<div class="sheet-card"><div class="sheet-head"><b id="limitSheetTitle">홀 타수 안내</b></div><div class="sheet-body" id="limitBody"></div></div>';
    $('app').appendChild(limitSheetEl);
    return limitSheetEl;
  }
  function finishHoleByLimit(p, mode) {
    var round = A.round, geom = round.geom; if (!round || round.finished) return;
    closeSheet('sheetLimit');
    var info = E.holeLimitInfo(p.strokes, geom.par);
    if (mode === 'double') p.strokes = info.limit;   // 더블파 마감 = 기준 타수로 기록
    else p.strokes = Math.min(p.strokes, Math.max(info.limit, E.MAX_STROKES_PER_HOLE)); // 자동 10타 마감은 최대 10타로 상한
    p.x = geom.cup.x; p.z = geom.cup.z;
    A.scene.setBallPos(p.id, p.x, p.z);
    updateMinimap();
    toast(mode === 'double' ? '더블파(' + info.limit + '타)로 홀을 마감했어요' : '최대 10타 도달 · 자동으로 홀을 마감했어요', 1800);
    holeOut(p, false, true);
  }
  function showLimitSheet(p, info) {
    var round = A.round, geom = round.geom;
    var el = ensureLimitSheet();
    $('limitSheetTitle').textContent = '⏱ ' + info.limit + '타 도달 · 홀 마감 안내';
    $('limitBody').innerHTML =
      '<div class="ob-pen">🚩 이 홀에서 지금 ' + p.strokes + '타째예요 · PAR ' + geom.par + ' · 기준 더블파 ' + info.limit + '타</div>' +
      '<p>같은 홀에서 타수가 너무 길어지지 않도록 <b>더블파 마감</b>이나 <b>계속 치기</b> 중에서 골라 주세요.</p>' +
      '<div class="opt-list">' +
      '<button class="opt-btn" id="limitCloseBtn"><span>✅ 더블파(' + info.limit + '타)로 마감<small>스코어를 ' + info.limit + '타로 기록하고 다음으로 넘어가요</small></span><span class="opt-em">마감 ›</span></button>' +
      '<button class="opt-btn warn" id="limitContBtn"><span>🏌️ 계속 치기<small>최대 10타에 도달하면 자동으로 마감돼요</small></span><span class="opt-em">계속 ›</span></button>' +
      '</div>';
    $('limitCloseBtn').onclick = function () { Sound.click(); finishHoleByLimit(p, 'double'); };
    $('limitContBtn').onclick = function () {
      Sound.click(); closeSheet('sheetLimit');
      round.busy = false;
      updateRankChip();
      setTimer('nextTurn', function () { if (A.round && !A.round.finished) advanceTurn(); }, 60);
    };
    openSheet('sheetLimit');
    Sound.click();
    return el;
  }
  // 반환 true = 이번 턴을 여기서 마감/정지(마감 시트 또는 holeOut 예약)
  function checkStrokeLimit(p) {
    var round = A.round, geom = round.geom; if (!round || round.finished || p.holedOut) return false;
    var info = E.holeLimitInfo(p.strokes, geom.par);
    if (!info.reached) return false;
    if (p.id !== 'me') {
      // AI는 한도 도달 시 자동 마감(더블파 상한)
      p.strokes = Math.min(p.strokes, info.limit);
      p.x = geom.cup.x; p.z = geom.cup.z;
      A.scene.setBallPos(p.id, p.x, p.z);
      holeOut(p, true, true);
      return true;
    }
    if (info.hardCap) {
      // 10타 도달 → 자동 마감
      finishHoleByLimit(p, 'max');
      return true;
    }
    if (!p.limitPrompted) {
      p.limitPrompted = true;
      showLimitSheet(p, info);
      return true;
    }
    return false;
  }
  function holeOut(p, isAI, byLimit) {
    var round = A.round, geom = round.geom;
    p.holedOut = true; p.lie = 'hole';
    var sc = p.strokes;
    var name = E.holeScoreName(sc, geom.par);
    updateRankChip(); updateMinimap();
    var prefix = isAI ? (p.name + ' [AI] · ') : '';
    celebrate(name.en, prefix + name.ko + ' · ' + sc + '타');
    refSay('holeOut'); termBanner('holeOut');
    Sound.cupIn();
    setTimer('holeFanfare', function () { Sound.holeOut(name.key); }, 140);
    if (sc <= geom.par - 1 || name.key === 'holeinone') emojiReact(p, 'holeout');
    else if (isAI) emojiReact(p, 'par');
    updateRankChip();
    var allDone = round.players.every(function (pl) { return pl.holedOut; });
    if (allDone) {
      setTimer('completeHole', function () {
        if (A.round && !A.round.finished) completeHole();
      }, 1750);
    } else {
      setTimer('nextTurn', function () {
        if (A.round && !A.round.finished) advanceTurn();
      }, byLimit ? 900 : 1500);
    }
  }
  function findCrossPoint(geom, fromX, fromZ, toX, toZ) {
    // from → to 중 마지막으로 코스 안(비-OB)인 지점
    var lastIn = { x: fromX, z: fromZ };
    var STEPS = 64;
    for (var i = 1; i <= STEPS; i++) {
      var t = i / STEPS;
      var x = fromX + (toX - fromX) * t, z = fromZ + (toZ - fromZ) * t;
      if (E.classifyLie(geom, x, z) === 'OB') break;
      lastIn = { x: x, z: z };
    }
    return lastIn;
  }
  function handleOB(p, shot, isAI) {
    var round = A.round, geom = round.geom;
    p.strokes += E.PENALTY_STROKES; p.penalties += E.PENALTY_STROKES;
    var cross = findCrossPoint(geom, shot.fromX, shot.fromZ, shot.toX, shot.toZ);
    var bx = shot.fromX - cross.x, bz = shot.fromZ - cross.z;
    var bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
    var teePos = { x: TEE_SPOTS[0].x, z: TEE_SPOTS[0].z };
    updateRankChip(); Sound.penalty();
    celebrate('OB!', '+2벌타 · 2클럽 후방 반원 구제');
    refSay('ob'); termBanner('ob');
    updateMinimap();
    if (isAI) {
      // v1.1: AI 구제도 안전 영역 안쪽으로 클램프
      var rel = E.safeReliefPosition(geom, { cross: cross, back: { x: bx, z: bz }, option: 'center' });
      p.x = rel.x; p.z = rel.z;
      A.scene.setBallPos(p.id, p.x, p.z); updateMinimap(); updateRankChip();
      finishShotCommon(p);
      return;
    }
    // 내 차례 → 구제 선택 시트 (v1.1: 후보를 반드시 코스 안전 영역 안쪽으로 클램프)
    var body = $('obBody');
    $('obTitle').textContent = 'OB! +2벌타';
    var options = ['center', 'left', 'right'].map(function (opt) {
      var rp = E.safeReliefPosition(geom, { cross: cross, back: { x: bx, z: bz }, option: opt });
      var d = E.distToCup(geom, rp.x, rp.z);
      return { option: opt, x: rp.x, z: rp.z, d: d, clamped: rp.clamped, label: opt === 'center' ? '중앙 후방' : opt === 'left' ? '왼쪽 후방' : '오른쪽 후방' };
    });
    // 클램프로 같은 지점이 된 후보는 하나로 합침(최소 1개 유지)
    var opts = [];
    options.forEach(function (o) {
      if (!opts.some(function (u) { return Math.hypot(u.x - o.x, u.z - o.z) < 0.35; })) opts.push(o);
    });
    body.innerHTML = '<div class="ob-pen">🚩 OB +2벌타 적용 · 남은 거리와 함께 구제 위치를 고르세요</div>' +
      '<p>마지막 OB 말뚝·라인을 벗어난 <b>추정 지점</b>에서 <b>2클럽 후방 반원</b>(약 1.72m) 안에 공을 놓습니다. <b>코스 안전 영역 안쪽</b>으로 자동 보정되고, 다음 샷은 <b>홀컵을 정면으로</b> 조준합니다.</p>' +
      '<div class="opt-list">' + opts.map(function (o) {
        return '<button class="opt-btn" data-ob="' + o.option + '" data-x="' + o.x.toFixed(2) + '" data-z="' + o.z.toFixed(2) + '"><span>2클럽 후방 반원 · ' + o.label + '<small>홀컵까지 ' + o.d.toFixed(1) + 'm' + (o.clamped ? ' · 안전 구역 보정' : '') + '</small></span><span class="opt-em">선택 ›</span></button>';
      }).join('') +
      '<button class="opt-btn warn" data-ob="tee"><span>OB 티에서 치기<small>티잉 그라운드 · 홀컵까지 ' + E.distToCup(geom, teePos.x, teePos.z).toFixed(1) + 'm</small></span><span class="opt-em">선택 ›</span></button></div>' +
      '<p class="pause-note">경기규칙 제23조: OB는 2벌타. 2클럽 후방 반원 또는 OB 티에서 다음 샷을 칩니다.</p>';
    body.querySelectorAll('[data-ob]').forEach(function (b) {
      b.onclick = function () {
        var opt = b.dataset.ob;
        var nx, nz;
        if (opt === 'tee') { nx = teePos.x; nz = teePos.z; }
        else { nx = Number(b.dataset.x); nz = Number(b.dataset.z); }
        closeSheet('sheetOb');
        p.x = nx; p.z = nz;
        A.scene.setBallPos(p.id, p.x, p.z);
        // 홀컵 방향으로 조준 자동 재정렬
        round.aimBase = E.aimBaseToCup(geom, nx, nz); round.aimOff = 0; round.aim = round.aimBase;
        A.scene.setAim(round.aim); A.scene.placeGolfer(nx, nz, round.aim);
        updateMinimap(); updateRankChip();
        if (opt === 'tee') { refSay('obTee'); toast('OB 티에서 다음 샷!'); }
        finishShotCommon(p);
      };
    });
    openSheet('sheetOb');
  }
  /* ---------- v2.1 홀 점수 이중 원장(스코어카드 누락 방지) ---------- */
  // round.holeScores[holeIndex] = { par, scores: {playerId: strokes} } — 완료된 홀의 권위 기록.
  // completeHole은 홀당 1번만 기록(멱등), startHole은 원장에서 각 선수의 scores[]를 재구성한다.
  function recordHoleScores(round) {
    if (!round) return null;
    round.holeScores = round.holeScores || [];
    var hi = round.holeIndex;
    if (round.holeScores[hi]) return round.holeScores[hi];   // 이미 기록됨 → 중복 가산 금지
    var hole = round.holeList[hi] || {};
    var rec = { par: Number(hole.par) || 0, scores: {}, at: Date.now() };
    round.players.forEach(function (p) {
      var v = Number(p.strokes); if (!isFinite(v) || v < 0) v = 0;
      if (p.scores.length > hi) p.scores.length = hi;          // 앞선 누적 정렬
      while (p.scores.length < hi) p.scores.push(null);         // 빈 홀은 솔직하게 null
      p.scores[hi] = v;
      rec.scores[p.id] = v;
    });
    round.holeScores[hi] = rec;
    return rec;
  }
  function syncScoresFromLedger(round, upTo) {
    if (!round) return;
    round.holeScores = round.holeScores || [];
    round.players.forEach(function (p) {
      var prev = Array.isArray(p.scores) ? p.scores : [];
      var arr = [];
      for (var i = 0; i < upTo; i++) {
        var rec = round.holeScores[i];
        if (rec && rec.scores && rec.scores[p.id] != null) arr.push(rec.scores[p.id]);
        else if (prev[i] != null) arr.push(prev[i]);
        else arr.push(null);
      }
      p.scores = arr;
    });
  }

  function completeHole() {
    var round = A.round; if (!round) return;
    if (round.holeSheetOpen) return;                 // 중복 타이머/중복 호출 방지
    recordHoleScores(round);
    round.holeSheetOpen = true; round.advanceArmed = true;
    var hole = round.holeList[round.holeIndex], geom = round.geom;
    var last = round.holeIndex + 1 >= round.holeCount;
    if (round.mode === 'friend' && round.friend) { try { pushFriendProgress(false); } catch (e) {} }
    $('holeSheetTitle').textContent = (round.holeCount > 9 || round.mode === 'practice' ? E.courseLabel(hole.courseKey) + ' ' : '') + hole.no + '홀 완료! · PAR ' + hole.par;
    var rows = round.players.map(function (p) {
      var sc = p.scores[round.holeIndex], nm = E.holeScoreName(sc, hole.par);
      if (sc == null) sc = p.strokes;
      return '<div class="hole-row"><div class="hr-ava"><img src="' + portraitFor(p.portraitKey) + '" alt=""></div>' +
        '<div class="hr-name">' + esc(p.name) + (p.isAI ? ' <span class="tag">[AI]</span>' : '') + ' <span class="tag">' + nm.ko + '</span></div>' +
        '<div class="hr-score">' + sc + '타</div></div>';
    }).join('');
    var friendBlock = '';
    if (round.mode === 'friend' && round.friend) {
      var std = friendStandingsFor(round);
      friendBlock = '<div class="hole-friends"><div class="hf-title">👥 친구 방 현황 <small>방번호 ' + esc(round.friend.code) + '</small></div>' +
        std.map(function (r, i) {
          return '<div class="hf-row' + (r.isMe ? ' me' : '') + '"><span class="hf-rank">' + (i + 1) + '위</span><span class="hf-name">' + esc(r.name) + (r.isMe ? ' (나)' : '') + (r.isRemote ? ' <small>친구</small>' : '') + '</span>' +
            '<span class="hf-st">' + (r.holesDone ? r.holesDone + '홀 · ' + r.total + '타' : '아직 0홀') + (r.finished ? ' · 완주' : '') + '</span></div>';
        }).join('') + '</div>';
    }
    var totalRow = '';
    if (round.mode === 'practice') {
      totalRow = '<div class="opt-list"><button class="opt-btn" id="holeAgainBtn"><span>🔁 한 번 더 연습<small>같은 홀 다시 치기</small></span><span class="opt-em">시작 ›</span></button>' +
        '<button class="opt-btn" id="holeLobbyBtn"><span>🏠 로비로<small>연습 종료</small></span><span class="opt-em">›</span></button></div>';
    } else if (last) {
      totalRow = '<div class="opt-list"><button class="opt-btn" id="holeNextBtn"><span>🏆 최종 결과 보기<small>스코어카드 · 순위 · 인증샷</small></span><span class="opt-em">결과 ›</span></button></div>';
    } else {
      var nh = round.holeList[round.holeIndex + 1];
      totalRow = '<div class="opt-list"><button class="opt-btn" id="holeNextBtn"><span>다음 홀 ›<small>' + E.courseLabel(nh.courseKey) + ' ' + nh.no + '홀 · PAR ' + nh.par + ' · ' + nh.len + 'm</small></span><span class="opt-em">다음 홀 ›</span></button></div>';
    }
    $('holeSheetBody').innerHTML = rows + totalRow + friendBlock;
    openSheet('sheetHole');
    Sound.cheer();
    var nextBtn = $('holeNextBtn');
    if (nextBtn) nextBtn.onclick = function () {
      // v2.1: '다음 홀' 연타로 홀을 건너뛰지 않도록 이 홀 시트에서는 1회만 진행
      if (!round.advanceArmed) return;
      round.advanceArmed = false;
      closeSheet('sheetHole');
      if (A.round !== round) return;
      if (last) finishRound(); else startHole(round.holeIndex + 1);
    };
    var againBtn = $('holeAgainBtn');
    if (againBtn) againBtn.onclick = function () {
      closeSheet('sheetHole');
      round.holeScores = [];
      round.players.forEach(function (p) { p.scores = []; });
      startHole(0);
    };
    var lobbyBtn = $('holeLobbyBtn');
    if (lobbyBtn) lobbyBtn.onclick = function () { closeSheet('sheetHole'); A.round = null; showScreen('lobby'); };
  }

  /* ---------- 턴 진행 ---------- */
  function nextTurnId() {
    var round = A.round;
    var notHoled = round.players.filter(function (p) { return !p.holedOut; });
    if (!notHoled.length) return null;
    var needTee = notHoled.filter(function (p) { return p.strokes === 0; });
    if (needTee.length) {
      for (var i = 0; i < round.teeOrder.length; i++) {
        var id = round.teeOrder[i];
        if (needTee.some(function (p) { return p.id === id; })) return id;
      }
    }
    return E.farthestFirst(notHoled, round.geom.cup, round.teeOrder);
  }
  function advanceTurn() {
    var round = A.round; if (!round || round.finished) return;
    if (round.players.every(function (p) { return p.holedOut; })) { completeHole(); return; }
    var id = nextTurnId();
    if (!id) { completeHole(); return; }
    setupTurn(id);
  }

  /* ============================================================
     라운드 종료 / 결과 카드
     ============================================================ */
  function finishRound() {
    var round = A.round; if (!round || round.finished) return;
    round.finished = true;
    stopFriendLive();
    var players = round.players.map(function (p) {
      var total = p.scores.reduce(function (s, v) { return s + v; }, 0);
      return { id: p.id, name: p.name, isAI: p.isAI, gender: p.gender, age: p.age, portraitKey: p.portraitKey, color: p.color, scores: p.scores.slice(), total: total };
    });
    var rankings = E.rankPlayers(round.players, round.holeCount);
    var holeParList = round.holeList.map(function (h) { return h.par; });
    var cKeys = round.holeList.map(function (h) { return h.courseKey; });
    var pairKeys = [];
    cKeys.forEach(function (k) { if (pairKeys.indexOf(k) < 0) pairKeys.push(k); });
    var courseName = round.holeCount === 18 && round.mode !== 'practice'
      ? (pairKeys.map(E.courseLabel).join('+') + ' 18홀') : (D.COURSES[round.courseKey].name + (round.mode === 'practice' ? ' ' + round.holeList[0].no + '홀' : ''));
    if (round.mode === 'practice') courseName = E.courseName(round.courseKey) + ' ' + round.holeList[0].no + '홀';
    var meRes = rankings.filter(function (r) { return r.id === 'me'; })[0];
    var mePlayer = players.filter(function (p) { return p.id === 'me'; })[0];
    // 스탯 기록 (연습 제외)
    if (round.mode !== 'practice' && mePlayer) {
      var hio = mePlayer.scores.filter(function (s) { return s === 1; }).length;
      var birdies = mePlayer.scores.filter(function (s, i) { return s < holeParList[i]; }).length;
      A.stats = E.recordRound(storage, { holes: round.holeCount, strokes: mePlayer.total, holesInOne: hio, birdies: birdies });
    }
    // v2.0: 라운딩 완료/입상 보상 — 코인 + 랜덤 클럽·공 카드 + 트로피 + 보상 가방 게이지
    var reward = null;
    if (round.mode !== 'practice' && meRes) {
      var rw = E.awardRoundRewards(A.gear, { mode: round.mode, rank: meRes.rank, courseKey: round.courseKey, rng: Math.random });
      A.gear = E.saveGear(storage, rw.gear);
      reward = rw.gain;
    }
    A.result = {
      mode: round.mode, courseKey: round.courseKey, courseName: courseName, holes: round.holeCount,
      holeCourseKeys: cKeys, pairKeys: pairKeys,
      players: players, rankings: rankings, holeParList: holeParList,
      totalPar: round.totalPar, myTotal: mePlayer ? mePlayer.total : 0, myRank: meRes ? meRes.rank : null,
      date: new Date(), season: round.theme.season, time: round.theme.time, roomCode: round.roomCode,
      certData: null, certCanvas: null, submitted: null, reward: reward
    };
    // 대회 참가 → 전국 랭킹전 자동 등록
    if (round.mode === 'tournament') {
      if (A.dev && A.dev.noSubmit) { A.result.submitted = 'offline'; }
      else {
        A.result.submitted = 'pending';
        submitTournamentRecord(A.result).then(function (res) {
          if (A.result) { A.result.submitted = res.ok ? 'ok' : 'offline'; renderResultTrophy(); }
        });
      }
    }
    // v2.1 친구 방 → 내 최종 점수 PATCH 후 같은 방 친구 결과표 불러오기
    if (round.mode === 'friend' && round.friend) {
      A.result.friendCode = round.friend.code;
      A.result.friendInfo = round.friend;
      A.result.friends = null;
      pushFriendProgress(true).then(function () { loadFriendResults(); });
      if (!round.friend.myRowId) loadFriendResults();
    }
    showScreen('result');
    renderResult();
  }
  function renderResult() {
    var R = A.result; if (!R) return;
    var modeTitle = R.mode === 'tournament' ? '🏆 대회 참가 완료!' : R.mode === 'friend' ? '👥 친구 방 라운딩 완료!' : R.mode === 'random' ? '👥 4인 1조 라운딩 완료!' : R.mode === 'solo' ? '🧍 연습 라운딩 완료!' : '라운딩 완료!';
    $('resultTitle').textContent = modeTitle;
    $('resultKicker').textContent = R.mode === 'tournament' ? 'TOURNAMENT COMPLETE' : R.mode === 'friend' ? 'FRIENDS ROUND COMPLETE' : 'ROUND COMPLETE';
    $('resultSub').textContent = R.courseName + ' · ' + R.holes + '홀 · PAR ' + R.totalPar + ' · ' + fmtDate(R.date);
    renderPodium();
    renderResultTrophy();
    renderResultReward();
    renderResultScorecard();
    // 인증서 그리기
    buildCertificate(R).then(function (out) {
      if (A.result !== R) return;
      R.certData = out.dataUrl; R.certCanvas = out.canvas;
      $('certImg').src = out.dataUrl;
    });
  }
  function renderResultReward() {
    var box = $('resultReward'); if (!box) return;
    var R = A.result; if (!R || !R.reward) { box.innerHTML = ''; return; }
    var g = R.reward, g2 = A.gear;
    var cardsHtml = (g.cards || []).map(function (c) {
      return '<span class="rr-card">' + (c.emblem || '🎴') + ' ' + esc(c.name) + (c.count > 1 ? ' ×' + c.count : '') + '</span>';
    }).join('');
    box.innerHTML = '<div class="rr-head"><span>🎁 라운딩 보상</span><span class="rr-coins">🪙 +' + g.coins + '</span></div>' +
      '<div class="rr-line">🎴 카드 ' + cardsHtml + '</div>' +
      '<div class="rr-line">🏆 ' + (g.trophies > 0 ? '트로피 +' + g.trophies + ' (투어 ' + E.courseLabel(g.courseKey) + ')' : '트로피는 3위 이상부터') +
      ' · 🎁 보상 가방 +' + g.bagGain + '%' + (g.boxesReady > 0 ? ' · 가방 ' + g.boxesReady + '개 완성!' : '') + '</div>' +
      '<div class="rr-bar-row"><span>보상 가방</span><div class="rr-track"><div class="rr-fill" style="width:' + g2.bag + '%"></div></div><span>' + g2.bag + '/100</span></div>' +
      (g2.boxes > 0 ? '<button class="rr-boxbtn" id="rrOpenBoxBtn">🎁 보상 가방 열기 (' + g2.boxes + '개)</button>' : '');
    var btn = $('rrOpenBoxBtn');
    if (btn) btn.onclick = function () { Sound.click(); openRewardBoxModal(); };
  }
  function renderResultTrophy() {
    var R = A.result; if (!R) return;
    var notes = [];
    var anyBack = R.rankings.some(function (r) { return r.backCount; });
    var anyTied = R.rankings.some(function (r) { return r.tied; });
    if (R.mode === 'tournament') {
      var medal = R.myRank === 1 ? '🥇 금 트로피' : R.myRank === 2 ? '🥈 은 트로피' : R.myRank === 3 ? '🥉 동 트로피' : R.myRank + '위';
      notes.push('🏆 금·은·동 트로피 시상 — 내 순위 ' + medal);
      if (R.submitted === 'ok') notes.push('🏅 전국 랭킹전 등록 완료!');
      else if (R.submitted === 'offline') notes.push('📴 오프라인 저장본에 랭킹 기록됨 (서버 연결 시 반영 전까지 로컬 TOP 30)');
      else if (R.submitted === 'pending') notes.push('🏅 전국 랭킹전 등록 중…');
    }
    if (anyBack) notes.push('동타 → 백카운트(마지막 홀부터 6·3·1홀)로 순위 결정');
    if (anyTied) notes.push('완전 동타는 공동 순위');
    $('resultTrophyNote').innerHTML = notes.map(esc).join('<br>');
  }
  function renderPodium() {
    var R = A.result;
    var rankMap = {};
    R.rankings.forEach(function (r) { rankMap[r.id] = r; });
    var sorted = R.players.slice().sort(function (a, b) {
      var ra = rankMap[a.id] ? rankMap[a.id].rank : 99, rb = rankMap[b.id] ? rankMap[b.id].rank : 99;
      if (ra !== rb) return ra - rb;
      return a.total - b.total;
    });
    function podHtml(p, cls, medal) {
      var rk = rankMap[p.id] || { rank: 99, tied: false };
      var diff = p.total - R.totalPar;
      var sub = 'PAR ' + R.totalPar + ' 대비 ' + (diff > 0 ? '+' + diff : diff === 0 ? '±0' : diff);
      return '<div class="pod ' + cls + '"><div class="pod-medal">' + medal + '</div>' +
        '<div class="pod-ava"><img src="' + portraitFor(p.portraitKey) + '" alt=""></div>' +
        '<div class="pod-name">' + esc(p.name) + (p.isAI ? ' <span class="tag">[AI]</span>' : '') + '</div>' +
        '<div class="pod-score">' + p.total + '타</div><div class="pod-sub">' + (rk.tied ? '공동 ' : '') + rk.rank + '위 · ' + sub + '</div></div>';
    }
    var medals = ['🥇', '🥈', '🥉'];
    // 1~3위 (2-1-3 배치)
    var top = sorted.slice(0, 3);
    var order = top.length >= 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : top;
    var cls = top.length >= 3 ? ['p2', 'p1', 'p3'] : top.length === 2 ? ['p2', 'p1'] : ['p1'];
    var html = order.map(function (p, i) {
      var actualIdx = sorted.indexOf(p);
      return podHtml(p, cls[i] || 'p1', medals[Math.min(2, actualIdx)] || actualIdx + 1);
    }).join('');
    $('resultPodium').innerHTML = html;
    var rest = sorted.slice(3);
    var restBox = $('podiumRest');
    if (!restBox) { restBox = doc.createElement('div'); restBox.id = 'podiumRest'; restBox.className = 'podium-rest'; $('resultPodium').parentNode.insertBefore(restBox, $('resultPodium').nextSibling); }
    restBox.innerHTML = rest.map(function (p) { return podHtml(p, 'rest', '🎖️'); }).join('');
    restBox.style.display = rest.length ? 'flex' : 'none';
  }
  function scorecardTableHTML(players, holes, opts) {
    // players: [{id,name,isAI,scores,color,scoresLive?, strokesLive?}]; holes: [{label, par}] ; holesPlayed count
    opts = opts || {};
    var n = holes.length;
    var cols = players.length;
    var h = '<table class="sc-table"><thead><tr><th>홀</th><th>PAR</th>' + players.map(function (p) {
      return '<th>' + esc(p.name.length > 5 ? p.name.slice(0, 5) : p.name) + (p.isAI ? '<br>[AI]' : '') + '</th>';
    }).join('') + '</tr></thead><tbody>';
    h += '<tr class="row-par"><td>PAR</td><td>' + holes.reduce(function (s, x) { return s + x.par; }, 0) + '</td>' + players.map(function () { return '<td>—</td>'; }).join('') + '</tr>';
    for (var i = 0; i < n; i++) {
      h += '<tr><td>' + holes[i].label + '</td><td>' + holes[i].par + '</td>' + players.map(function (p) {
        var v = p.scores[i];
        var txt = (v == null || isNaN(v)) ? '-' : v;
        var cls = '';
        if (typeof v === 'number') {
          if (v === 1 || v <= holes[i].par - 2) cls = ' style="color:#C9643F;font-weight:900"';
          else if (v < holes[i].par) cls = ' style="color:#1F7A4C;font-weight:900"';
          else if (v > holes[i].par) cls = ' style="color:#B42318"';
        }
        return '<td' + cls + '>' + txt + '</td>';
      }).join('') + '</tr>';
    }
    h += '<tr class="row-total"><td>합계</td><td>' + holes.reduce(function (s, x) { return s + x.par; }, 0) + '</td>' + players.map(function (p) {
      var tot = 0, any = false;
      for (var k = 0; k < n; k++) { var v = p.scores[k]; if (typeof v === 'number') { tot += v; any = true; } }
      return '<td>' + (any ? tot : '-') + '</td>';
    }).join('') + '</tr></tbody></table>';
    h += '<div class="sc-legend">' + players.map(function (p) { return '<span><i style="background:' + (p.color || '#fff') + '"></i>' + esc(p.name) + (p.isAI ? ' [AI]' : '') + '</span>'; }).join('') + '</div>';
    h += '<div class="sc-sign">' + players.map(function (p) {
      var rec = 0; for (var q = 0; q < (p.scores || []).length; q++) { if (typeof p.scores[q] === 'number') rec++; }
      var done = rec > 0;
      return '<div class="sc-sign-cell' + (done ? ' stamped' : '') + '"><b>' + (done ? esc(String(p.name).slice(0, 5)) : '✍️') + '</b>' + esc(p.name) + (p.isAI ? ' [AI]' : '') + '<br>' + (done ? '✔ 서명 확인' : '서명란') + '</div>';
    }).join('') + (players.length < 4 ? '<div class="sc-sign-cell"><b>✍️</b>동반자<br>서명란</div>' : '') + '</div>';
    h += '<div class="sc-note">검정규정 제7조⑤: 경기자 4인의 서명란, 개인별 합계 타수란, 동반자 서명란, 공 색상을 기록합니다.</div>';
    return h;
  }
  function renderResultScorecard() {
    var R = A.result;
    var holes = [];
    var idx = 0;
    var keys = (R.holeCourseKeys && R.holeCourseKeys.length) ? null : (R.holes === 18 ? E.coursePairFor(R.courseKey) : [R.courseKey]);
    for (var hi2 = 0; hi2 < R.holes; hi2++) {
      var kk = (R.holeCourseKeys && R.holeCourseKeys[hi2]) || keys[Math.floor(hi2 / 9)] || R.courseKey;
      holes.push({ label: (R.holes === 18 ? E.courseLabel(kk) + ' ' : '') + ((hi2 % 9) + 1), par: R.holeParList[idx] });
      idx++;
    }
    var players = R.players.map(function (p) { return { id: p.id, name: p.name, isAI: p.isAI, scores: p.scores, color: p.color }; });
    $('resultScorecard').innerHTML = scorecardTableHTML(players, holes, {});
  }
  function openLiveScorecard() {
    var round = A.round; if (!round) return;
    var holes = round.holeList.map(function (h) { return { label: (round.holeCount === 18 ? h.courseKey : '') + h.no, par: h.par }; });
    var players = round.players.map(function (p) {
      var sc = [];
      for (var i = 0; i < holes.length; i++) {
        if (i < round.holeIndex) {
          // v2.1: 완료 홀은 원장(holeScores) → scores[] 순으로 읽어 누락 0건
          var rec = round.holeScores && round.holeScores[i];
          var v = (rec && rec.scores && rec.scores[p.id] != null) ? rec.scores[p.id] : (p.scores ? p.scores[i] : undefined);
          sc[i] = (v == null || isNaN(v)) ? undefined : Number(v);
        } else if (i === round.holeIndex) {
          // 현재 홀: 치는 중인 타수(또는 완료 타수)까지 표시
          if (p.holedOut) sc[i] = p.strokes;
          else if (p.strokes > 0) sc[i] = p.strokes;
        }
      }
      return { id: p.id, name: p.name, isAI: p.isAI, scores: sc, color: p.id === 'me' ? hexOfBall(A.custom.ball) : p.color };
    });
    var html = scorecardTableHTML(players, holes, {});
    if (round.mode === 'friend' && round.friend) {
      var std = friendStandingsFor(round);
      html += '<div class="hole-friends sc-friends"><div class="hf-title">👥 친구 방 실시간 현황 <small>방번호 ' + esc(round.friend.code) + ' · 3.5초 갱신</small></div>' +
        std.map(function (r, i) {
          return '<div class="hf-row' + (r.isMe ? ' me' : '') + '"><span class="hf-rank">' + (i + 1) + '위</span><span class="hf-name">' + esc(r.name) + (r.isMe ? ' (나)' : '') + (r.isRemote ? ' <small>친구</small>' : '') + '</span>' +
            '<span class="hf-st">' + (r.holesDone ? r.holesDone + '홀 · ' + r.total + '타' : '아직 0홀') + (r.finished ? ' · 완주' : '') + '</span></div>';
        }).join('') + '</div>';
    }
    $('scorecardBody').innerHTML = html;
    openSheet('sheetScorecard');
  }

  /* ---------- 인증서 (1080×1350) ---------- */
  function loadImage(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function buildCertificate(R) {
    return new Promise(function (resolve) {
      var W = 1080, H = 1350;
      var cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');
      var FONT = '"Pretendard","Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      // 배경
      var g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#0B3D2E'); g.addColorStop(0.52, '#14543D'); g.addColorStop(1, '#083324');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // 장식 원/선
      ctx.save(); ctx.globalAlpha = 0.08; ctx.strokeStyle = '#F8F4E8'; ctx.lineWidth = 2;
      for (var r = 120; r < 900; r += 90) { ctx.beginPath(); ctx.arc(980, 90, r, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
      ctx.save(); ctx.globalAlpha = 0.05; ctx.fillStyle = '#D4AF37';
      for (var i = 0; i < 14; i++) { ctx.beginPath(); ctx.moveTo(-50 + i * 110, 0); ctx.lineTo(-180 + i * 110, H); ctx.lineTo(-140 + i * 110, H); ctx.lineTo(-10 + i * 110, 0); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      // 금 테두리
      ctx.strokeStyle = '#D4AF37'; ctx.lineWidth = 7; roundRect(ctx, 38, 38, W - 76, H - 76, 44); ctx.stroke();
      ctx.strokeStyle = 'rgba(248,244,232,.35)'; ctx.lineWidth = 2; roundRect(ctx, 58, 58, W - 116, H - 116, 34); ctx.stroke();

      // 헤더
      ctx.textAlign = 'center'; ctx.fillStyle = '#F3E4B4'; ctx.font = '800 24px ' + FONT;
      ctx.fillText('PARKGAME · REAL PARK GOLF', W / 2, 122);
      ctx.fillStyle = '#FFFDF6'; ctx.font = '900 72px ' + FONT;
      var title = R.mode === 'tournament' ? '대회 참가 인증서' : '라운딩 인증서';
      ctx.fillText(title, W / 2, 210);
      ctx.fillStyle = '#D4AF37'; ctx.fillRect(W / 2 - 70, 232, 140, 4);
      ctx.fillStyle = '#F8F4E8'; ctx.font = '700 30px ' + FONT;
      ctx.fillText(R.courseName + ' · ' + R.holes + '홀 · PAR ' + R.totalPar, W / 2, 286);
      ctx.fillStyle = 'rgba(248,244,232,.72)'; ctx.font = '600 24px ' + FONT;
      ctx.fillText(fmtDate(R.date) + ' · ' + (findBy(D.SEASONS, 'id', R.season) || { label: '' }).label + ' ' + (findBy(D.TIMES, 'id', R.time) || { label: '' }).label, W / 2, 326);

      // 내 초상화 + 이름
      var me = R.players.filter(function (p) { return p.id === 'me'; })[0] || R.players[0];
      var rankInfo = R.rankings.filter(function (x) { return x.id === me.id; })[0] || { rank: R.myRank || 1 };
      var px = 250, py = 470, pr = 128;
      loadImage(portraitFor(me.portraitKey)).then(function (img) {
        // 초상화 원
        ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
        ctx.fillStyle = '#EFE8D2'; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
        if (img) ctx.drawImage(img, px - pr, py - pr, pr * 2, pr * 2);
        ctx.restore();
        ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.strokeStyle = '#D4AF37'; ctx.lineWidth = 9; ctx.stroke();
        ctx.beginPath(); ctx.arc(px, py, pr - 10, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(248,244,232,.6)'; ctx.lineWidth = 2; ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFDF6'; ctx.font = '900 52px ' + FONT;
        ctx.fillText(me.name, px, py + pr + 70);
        // 태그 pill
        var tag = tagOf(me.gender, me.age);
        ctx.font = '800 26px ' + FONT;
        var tw = ctx.measureText(tag).width + 44;
        ctx.fillStyle = 'rgba(212,175,55,.92)'; roundRect(ctx, px - tw / 2, py + pr + 92, tw, 42, 21); ctx.fill();
        ctx.fillStyle = '#3B2A00'; ctx.fillText(tag, px, py + pr + 121);

        // 점수 블록
        var sx = 470, sy = 392;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F3E4B4'; ctx.font = '800 28px ' + FONT;
        ctx.fillText('총 타수', sx, sy);
        ctx.fillStyle = '#FFFDF6'; ctx.font = '900 168px ' + FONT;
        ctx.fillText(String(me.total), sx - 6, sy + 152);
        var numW = ctx.measureText(String(me.total)).width;
        ctx.fillStyle = '#D4AF37'; ctx.font = '900 52px ' + FONT;
        ctx.fillText('타', sx + numW + 8, sy + 150);
        var diff = me.total - R.totalPar;
        ctx.fillStyle = '#F8F4E8'; ctx.font = '800 34px ' + FONT;
        ctx.fillText('PAR ' + R.totalPar + ' 대비 ' + (diff > 0 ? '+' + diff : diff === 0 ? '±0' : diff), sx, sy + 212);
        // 순위 배지
        var medal = rankInfo.rank === 1 ? '🥇' : rankInfo.rank === 2 ? '🥈' : rankInfo.rank === 3 ? '🥉' : '🏅';
        ctx.font = '900 44px ' + FONT; ctx.fillStyle = '#FFF3C8';
        ctx.fillText(medal + ' ' + rankInfo.rank + '위 / ' + R.players.length + '명', sx, sy + 280);

        // 순위표
        var ly = 812;
        ctx.fillStyle = 'rgba(255,253,246,.10)'; roundRect(ctx, 86, ly - 50, W - 172, 56 + R.rankings.length * 54 + 16, 24); ctx.fill();
        ctx.fillStyle = '#D4AF37'; ctx.font = '800 26px ' + FONT;
        ctx.fillText('최종 순위', 116, ly - 10);
        ctx.textAlign = 'right'; ctx.fillText('총 타수', W - 116, ly - 10);
        ctx.textAlign = 'left';
        R.rankings.forEach(function (rk, i) {
          var yy = ly + 48 + i * 54;
          if (rk.id === me.id) { ctx.fillStyle = 'rgba(212,175,55,.22)'; roundRect(ctx, 100, yy - 36, W - 200, 48, 12); ctx.fill(); }
          var m = rk.rank === 1 ? '🥇' : rk.rank === 2 ? '🥈' : rk.rank === 3 ? '🥉' : (rk.rank + '.');
          ctx.fillStyle = '#FFFDF6'; ctx.font = '800 30px ' + FONT;
          ctx.fillText(m + '  ' + rk.name + (rk.tied ? ' (공동)' : '') + (rk.backCount ? ' · 백카운트' : ''), 126, yy);
          ctx.textAlign = 'right'; ctx.fillStyle = '#FFE9A8'; ctx.font = '900 30px ' + FONT;
          ctx.fillText(rk.total + '타', W - 126, yy);
          ctx.textAlign = 'left';
        });

        // 홀별 점수
        var hy = 1082;
        ctx.fillStyle = '#D4AF37'; ctx.font = '800 24px ' + FONT;
        ctx.fillText('홀별 타수', 96, hy - 14);
        var n = R.holes;
        var bw = Math.floor((W - 192 - (n > 9 ? 8 : 0) * 2) / Math.min(n, 9));
        var rows = n > 9 ? 2 : 1;
        var perRow = n > 9 ? 9 : n;
        for (var j = 0; j < n; j++) {
          var rr = Math.floor(j / perRow), cc = j % perRow;
          var bx = 96 + cc * (bw + (rows > 1 ? 2 : 0));
          var by = hy + rr * 70;
          ctx.fillStyle = 'rgba(255,253,246,.12)'; roundRect(ctx, bx, by, bw - (rows > 1 ? 2 : 0) - 4, 58, 10); ctx.fill();
          ctx.fillStyle = 'rgba(248,244,232,.7)'; ctx.font = '700 16px ' + FONT; ctx.textAlign = 'center';
          ctx.fillText((n > 9 ? ((R.holeCourseKeys && R.holeCourseKeys[j] ? E.courseLabel(R.holeCourseKeys[j]).charAt(0) : '')) : '') + ((j % 9) + 1), bx + bw / 2 - 2, by + 20);
          var v = me.scores[j];
          var par = R.holeParList[j];
          ctx.fillStyle = (v <= par - 1) ? '#FFE9A8' : (v > par ? '#FFB39E' : '#FFFDF6');
          ctx.font = '900 26px ' + FONT;
          ctx.fillText(v == null ? '-' : String(v), bx + bw / 2 - 2, by + 47);
        }
        ctx.textAlign = 'center';
        // 푸터
        ctx.fillStyle = 'rgba(248,244,232,.62)'; ctx.font = '700 22px ' + FONT;
        ctx.fillText('파크게임 · 남녀노소 리얼 파크골프게임  ·  공식 경기규칙 기반', W / 2, H - 86);
        ctx.fillStyle = 'rgba(248,244,232,.45)'; ctx.font = '600 20px ' + FONT;
        ctx.fillText('v2.1.1 · ' + (R.roomCode ? '방 코드 ' + R.roomCode + ' · ' : '') + (R.mode === 'tournament' ? '전국 랭킹전 대회' : R.mode === 'friend' ? '친구 방 라운딩' : R.mode === 'random' ? '4인 1조 랜덤 매칭' : '파크게임'), W / 2, H - 52);

        var dataUrl = cv.toDataURL('image/png');
        resolve({ dataUrl: dataUrl, canvas: cv });
      });
    });
  }
  function downloadBlob(blob, filename) {
    try {
      var url = URL.createObjectURL(blob);
      var a = doc.createElement('a'); a.href = url; a.download = filename; a.style.display = 'none';
      doc.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
      return true;
    } catch (e) { return false; }
  }
  function certBlob() {
    var cv = A.result && A.result.certCanvas;
    return new Promise(function (resolve) {
      if (!cv) return resolve(null);
      if (cv.toBlob) cv.toBlob(function (b) { resolve(b); }, 'image/png');
      else resolve(null);
    });
  }
  function shareCertificate() {
    var R = A.result; if (!R) return Promise.resolve('none');
    var title = '파크게임 · 남녀노소 리얼 파크골프게임';
    var text = R.courseName + ' ' + R.holes + '홀 · ' + R.myTotal + '타' + (R.mode === 'tournament' ? ' · 대회 참가' : '');
    var cv = R.certCanvas;
    return certBlob().then(function (blob) {
      // 1) Capacitor 네이티브: @capacitor/filesystem + @capacitor/share
      //    v2.1.1: 단일 HTML에는 Capacitor.Plugins가 없으므로 PluginHeaders+nativePromise 브리지로 직접 호출
      var Cap = global.Capacitor;
      var FS = Cap && (Cap.Plugins && Cap.Plugins.Filesystem ? Cap.Plugins.Filesystem : capNativePlugin('Filesystem'));
      var SH = Cap && (Cap.Plugins && Cap.Plugins.Share ? Cap.Plugins.Share : capNativePlugin('Share'));
      if (cv && FS && SH && FS.writeFile) {
        var b64 = cv.toDataURL('image/png').split(',')[1];
        return FS.writeFile({ path: 'parkgame-certificate-' + Date.now() + '.png', data: b64, directory: 'CACHE' })
          .then(function (saved) { return SH.share({ title: title, text: text, url: saved.uri, dialogTitle: '파크게임 인증샷 공유' }); })
          .then(function () { return 'native'; })
          .catch(function () { return webShareOrDownload(blob, title, text); });
      }
      return webShareOrDownload(blob, title, text);
    });
  }
  function webShareOrDownload(blob, title, text) {
    // 2) Web Share API (파일 공유)
    try {
      if (blob && global.navigator && navigator.canShare) {
        var file = new File([blob], 'parkgame-certificate.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] }) && navigator.share) {
          return navigator.share({ files: [file], title: title, text: text }).then(function () { return 'web-share'; }).catch(function () {
            downloadBlob(blob, 'parkgame-certificate.png'); return 'download';
          });
        }
      }
    } catch (e) {}
    // 3) 저장(다운로드)
    if (blob) { downloadBlob(blob, 'parkgame-certificate.png'); return Promise.resolve('download'); }
    return Promise.resolve('none');
  }
  function bindResult() {
    $('btnResultShare').onclick = function () {
      Sound.click();
      shareCertificate().then(function (how) {
        if (how === 'native') toast('네이티브 공유로 인증샷을 보냈어요! 📤');
        else if (how === 'web-share') toast('공유 완료! 📤');
        else if (how === 'download') toast('인증샷 PNG를 저장했어요 💾');
      });
    };
    $('btnCertSaveImg').onclick = function () {
      certBlob().then(function (blob) { if (blob && downloadBlob(blob, 'parkgame-certificate.png')) toast('인증샷 PNG를 저장했어요 💾'); });
    };
    $('btnResultAgain').onclick = function () {
      var R = A.result; if (!R) return;
      var opts = { mode: R.mode === 'tournament' ? 'tournament' : R.mode === 'random' || R.mode === 'friend' ? 'group' : R.mode === 'practice' ? 'practice' : 'solo', courseKey: R.courseKey, holes: R.holes };
      A.result = null; startRound(opts);
    };
    $('btnResultLobby').onclick = function () { A.result = null; A.round = null; showScreen('lobby'); };
  }

  /* ============================================================
     3D 무대 · HUD · 미니맵 · 입력
     ============================================================ */
  function ensureScene() {
    if (A.scene) return A.scene;
    if (!SC || !SC.available) { toast('이 브라우저에서는 3D WebGL을 사용할 수 없어요'); return null; }
    A.scene = SC.create($('game3d'), {});
    if (!A.scene) { toast('3D 화면을 초기화하지 못했어요'); return null; }
    bindCanvasDrag(A.scene.renderer.domElement);
    global.addEventListener('resize', function () {
      if (A.scene) A.scene.resize();
      if (A.preview) A.preview.resize();
    });
    return A.scene;
  }
  function bindCanvasDrag(canvas) {
    var drag = null;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', function (e) {
      var round = A.round; if (!round || round.turnId !== 'me' || !round.canShoot || round.busy) return;
      drag = { id: e.pointerId, x: e.clientX, off: round.aimOff || 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var round = A.round; if (!round || round.turnId !== 'me' || !round.canShoot) return;
      var w = canvas.clientWidth || 390;
      // v1.1: 핀 방향(aimBase) 기준 -58°~+58° 상대 조준 → 그린 뒤·옆 어디서든 핀이 정면
      var delta = (e.clientX - drag.x) / (w * 0.5) * AIM_LIMIT * 1.4;
      round.aimOff = clamp(drag.off + delta, -AIM_LIMIT, AIM_LIMIT);
      round.aim = round.aimBase + round.aimOff;
      A.scene.setAim(round.aim);
      A.scene.placeGolfer(myPlayer().x, myPlayer().z, round.aim);
      updateMinimap();
      e.preventDefault();
    });
    function end(e) { if (drag && (!e || e.pointerId === drag.id)) { drag = null; } }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
  function updateHoleChip() {
    var round = A.round; if (!round) return;
    var h = round.holeList[round.holeIndex];
    $('holeChip').textContent = (round.holeCount > 9 || round.mode === 'practice' ? E.courseLabel(h.courseKey) + ' ' : '') + h.no + '홀 · PAR ' + h.par + ' · ' + h.len + 'm';
  }
  function setPhaseBadge(text, cls) {
    var b = $('phaseBadge'); b.textContent = text; b.className = 'phase-badge ' + (cls || '');
  }
  var updatePhaseBadge = setPhaseBadge;
  function updateGauge(power) {
    var p = clamp01(power);
    var pct = Math.round(p * 100);
    $('pgFill').style.height = (p * 100).toFixed(1) + '%';
    $('pgKnob').style.bottom = (p * 100).toFixed(1) + '%';
    $('pgLabel').textContent = pct + '%';
    var round = A.round;
    var gz = $('pgGold');
    if (round && round.needPower != null) {
      gz.style.display = 'block';
      gz.style.bottom = 'calc(' + (round.needPower * 100).toFixed(1) + '% - 4.5px)';
      var near = Math.abs(p - round.needPower) <= E.SWEET_BAND;
      gz.style.background = near ? '#FFFBD0' : '#FFE45C';
      $('shotBtn').style.borderColor = near && round.charging ? '#FFE45C' : '';
    } else { gz.style.display = 'none'; $('shotBtn').style.borderColor = ''; }
  }
  function updateWindBadge() {
    var round = A.round; if (!round || !round.geom) return;
    var w = round.geom.wind;
    Sound.syncWind(w);   // v1.3: 바람 세기에 따라 BGM 바람/환경음 톤 변경
    var label = E.windLabel(w);
    $('windArrow').textContent = label.charAt(0);
    $('windText').textContent = label.slice(1).trim();
    var who = playerById(round.turnId) || myPlayer();
    var slope = who ? E.slopeLabel(round.geom, who.x, who.z) : '평지';
    $('slopeText').textContent = slope;
    var badge = $('windBadge');
    badge.classList.toggle('tappable', round.mode === 'practice');
  }
  function updateTurnChip() {
    var round = A.round; if (!round) return;
    var chip = $('turnChip');
    if (!chip) {
      chip = doc.createElement('div'); chip.id = 'turnChip'; chip.className = 'turn-chip';
      $('holeChip').parentNode.insertBefore(chip, $('rankChip'));
    }
    var p = playerById(round.turnId);
    if (!p) { chip.textContent = ''; chip.style.display = 'none'; return; }
    chip.style.display = '';
    if (p.id === 'me') { chip.className = 'turn-chip'; chip.textContent = '🎯 내 차례 · ' + (p.strokes + 1) + '타째'; }
    else { chip.className = 'turn-chip ai'; chip.textContent = '🤖 ' + p.name + ' [AI] · ' + (p.strokes + 1) + '타째'; }
  }
  function updateRankChip() {
    var round = A.round; if (!round) return;
    var chip = $('rankChip');
    // v2.1 친구 방: 로컬(나·AI) + 같은 방 친구들의 실시간 타수·홀 진행도를 합쳐 순위 갱신
    if (round.mode === 'friend' && round.friend) {
      var std = friendStandingsFor(round);
      var hasRemote = std.some(function (r) { return r.isRemote; });
      if (std.length > 1 && hasRemote) {
        chip.style.display = '';
        $('rankChipList').innerHTML = std.map(function (r, i) {
          return '<li class="' + (r.isMe ? 'me' : '') + (r.isRemote ? ' remote' : '') + '"><span class="rc-no' + (i < 3 ? ' r' + (i + 1) : '') + '">' + (i + 1) + '</span>' +
            '<span class="rc-dot" style="background:' + (r.color || '#7FD4F5') + '"></span>' +
            '<span class="rc-name">' + esc(r.name) + (r.isAI ? ' <span class="rc-tag">AI</span>' : (r.isRemote ? ' <span class="rc-tag">친구</span>' : '')) + '</span>' +
            '<span class="rc-st">' + (r.toPar == null && !r.total ? '-' : r.total) + '<small class="rc-prog">' + (r.finished ? '완' : r.holesDone + '홀') + '</small></span></li>';
        }).join('');
        return;
      }
    }
    var rows = round.players.map(function (p) {
      var done = p.holedOut ? p.strokes : p.strokes;
      var prev = p.scores.reduce(function (s, v) { return s + v; }, 0);
      // 완료 홀 합 + 현재 홀 타수(아직 scores에 안 들어감)
      var total = prev + (p.holedOut ? 0 : p.strokes);
      return { p: p, total: total };
    });
    rows.sort(function (a, b) { return a.total - b.total; });
    chip.style.display = round.players.length > 1 ? '' : 'none';
    $('rankChipList').innerHTML = rows.map(function (r, i) {
      var p = r.p;
      return '<li class="' + (p.id === 'me' ? 'me' : '') + '"><span class="rc-no' + (i < 3 ? ' r' + (i + 1) : '') + '">' + (i + 1) + '</span>' +
        '<span class="rc-dot" style="background:' + (p.id === 'me' ? hexOfBall(A.custom.ball) : p.color) + '"></span>' +
        '<span class="rc-name">' + esc(p.name) + (p.isAI ? ' <span class="rc-tag">AI</span>' : '') + '</span>' +
        '<span class="rc-st">' + r.total + '</span></li>';
    }).join('');
  }
  function updateFlagButtons() {
    var round = A.round; if (!round) return;
    var p = myPlayer();
    var onGreen = p && round.turnId === 'me' && p.lie === 'green' && round.canShoot;
    var fb = $('btnFlag');
    if (fb) { fb.classList.toggle('dim', !onGreen); fb.classList.toggle('on', !round.flagOut); }
    var mk = $('btnMark'); if (mk) mk.classList.toggle('dim', !onGreen);
    $('btnFlagLabel').textContent = round.flagOut ? '깃대 뽑기' : '깃대 꽂기';
    var ico = $('flagToggleIco'); if (ico) ico.textContent = round.flagOut ? '⛳' : '🚩';
    var tip = $('flagTip'); if (tip) tip.textContent = round.flagOut ? '그린에선 깃대를 뽑고 퍼팅! 안 뽑고 맞으면 +2벌타' : '깃대 뽑음 ✓ · 컵인 후 다음 홀에선 자동으로 다시 꽂혀요';
  }
  function updateMinimap() {
    var round = A.round; if (!round || !round.geom) return;
    var cv = $('hudMinimap'); if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    var geom = round.geom, L = geom.len, bend = geom.bend;
    ctx.clearRect(0, 0, W, H);
    // 배경
    ctx.fillStyle = 'rgba(7,49,32,.55)'; roundRect(ctx, 0, 0, W, H, 20); ctx.fill();
    // 좌표 변환: 그린 뒤 OB 완충(obBehind)까지 표시
    var obBehind = E.obBehindOf(geom);
    var sideMax = geom.obHalf + (geom.greenSideExtra || 0);
    var minX = Math.min(-sideMax - 3, bend - sideMax - 3);
    var maxX = Math.max(sideMax + 3, bend + sideMax + 3);
    var pad = 12;
    var sx = (W - pad * 2) / (maxX - minX);
    var sTop = L + obBehind + 2, sBot = -4;
    var sy = (H - pad * 2) / (sTop - sBot);
    var sc = Math.min(sx, sy);
    var ox = W / 2 - ((minX + maxX) / 2) * sc;
    var oz = pad - sBot * sc - ((H - pad * 2) - (sTop - sBot) * sc) / 2;
    function MX(x) { return ox + x * sc; }
    function MZ(s) { return oz + (sTop - s) * sc; }
    // 페어웨이 밴드
    ctx.beginPath();
    for (var s = 0; s <= L; s += L / 16) { var x = E.centerXOf(L, bend, s); if (s === 0) ctx.moveTo(MX(x - geom.fwHalf), MZ(s)); else ctx.lineTo(MX(x - geom.fwHalf), MZ(s)); }
    for (var s2 = L; s2 >= 0; s2 -= L / 16) { var x2 = E.centerXOf(L, bend, s2); ctx.lineTo(MX(x2 + geom.fwHalf), MZ(s2)); }
    ctx.closePath(); ctx.fillStyle = 'rgba(111,183,112,.85)'; ctx.fill();
    // 그린 뒤·옆 완충 구역(연한 러프)
    ctx.beginPath();
    var steps = 24, sEnd = L + obBehind;
    for (var sa = 0; sa <= sEnd; sa += sEnd / steps) {
      var cxa = E.centerXOf(L, bend, Math.min(sa, L)); var xa = cxa - E.obLimitAt(geom, sa);
      if (sa === 0) ctx.moveTo(MX(xa), MZ(sa)); else ctx.lineTo(MX(xa), MZ(sa));
    }
    for (var sb = sEnd; sb >= 0; sb -= sEnd / steps) {
      var cxb = E.centerXOf(L, bend, Math.min(sb, L)); var xb = cxb + E.obLimitAt(geom, sb);
      ctx.lineTo(MX(xb), MZ(sb));
    }
    ctx.closePath(); ctx.fillStyle = 'rgba(58,124,80,.55)'; ctx.fill();
    // OB 경계선 (그린 옆 확장 + 그린 뒤 완충선 포함)
    ctx.strokeStyle = 'rgba(248,244,232,.9)'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]);
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      for (var s3 = 0; s3 <= sEnd; s3 += sEnd / steps) {
        var x3 = E.centerXOf(L, bend, Math.min(s3, L)) + side * E.obLimitAt(geom, s3);
        if (s3 === 0) ctx.moveTo(MX(x3), MZ(s3)); else ctx.lineTo(MX(x3), MZ(s3));
      }
      ctx.stroke();
    });
    // 그린 뒤 OB 완충 경계선
    ctx.beginPath();
    for (var xr = -E.obLimitAt(geom, sEnd); xr <= E.obLimitAt(geom, sEnd); xr += 2) {
      var xrr = E.centerXOf(L, bend, L) + xr;
      if (xr === -E.obLimitAt(geom, sEnd)) ctx.moveTo(MX(xrr), MZ(sEnd)); else ctx.lineTo(MX(xrr), MZ(sEnd));
    }
    ctx.stroke();
    ctx.setLineDash([]);
    // 벙커
    geom.bunkers.forEach(function (b) {
      ctx.beginPath(); ctx.ellipse(MX(b.x), MZ(-b.z), b.r * 1.25 * sc, b.r * 0.85 * sc, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#EAD9A8'; ctx.fill();
    });
    // 그린
    ctx.beginPath(); ctx.arc(MX(geom.cup.x), MZ(L), geom.greenR * sc, 0, Math.PI * 2);
    ctx.fillStyle = '#A8E29C'; ctx.fill();
    ctx.strokeStyle = '#F8F4E8'; ctx.lineWidth = 2; ctx.stroke();
    // 그린 뒤 완충 러프 표식(연두색 고리)
    ctx.beginPath(); ctx.arc(MX(geom.cup.x), MZ(L), (geom.greenR + 14) * sc, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(168,226,156,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
    // 깃대
    var fx = MX(geom.cup.x), fy = MZ(L);
    ctx.strokeStyle = '#FFF3C8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 15); ctx.stroke();
    ctx.fillStyle = '#D4AF37'; ctx.beginPath(); ctx.moveTo(fx, fy - 15); ctx.lineTo(fx + 11, fy - 10); ctx.lineTo(fx, fy - 5); ctx.closePath(); ctx.fill();
    // 티
    ctx.fillStyle = 'rgba(248,244,232,.55)'; ctx.fillRect(MX(-1.6), MZ(0.8), 3.2 * sc, 3.6 * sc);
    // 조준선 (내 차례)
    var me = myPlayer();
    if (me && round.turnId === 'me' && round.canShoot) {
      var ad = round.aim;
      var alen = 22 + (A.charge.power || 0) * 40;
      ctx.strokeStyle = 'rgba(255,243,200,.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(MX(me.x), MZ(-me.z));
      var tx = me.x + Math.sin(ad) * alen, tz = me.z - Math.cos(ad) * alen;
      ctx.lineTo(MX(tx), MZ(-tz)); ctx.stroke();
    }
    // 공들
    round.players.forEach(function (p) {
      var cx = MX(p.x), cy = MZ(-p.z);
      ctx.beginPath(); ctx.arc(cx, cy, p.id === 'me' ? 7 : 6, 0, Math.PI * 2);
      ctx.fillStyle = p.id === 'me' ? hexOfBall(A.custom.ball) : (p.color || '#7FD4F5'); ctx.fill();
      ctx.lineWidth = p.id === 'me' ? 3 : 2.2; ctx.strokeStyle = p.id === round.turnId ? '#FFE45C' : 'rgba(7,49,32,.85)'; ctx.stroke();
    });
  }
  function termBanner(key) {
    var b = D.TERM_BANNERS[key]; if (!b) return;
    termBannerText(b.term, b.text);
  }
  function termBannerText(term, text) {
    $('termBannerTerm').textContent = term;
    $('termBannerText').textContent = text;
    var n = $('termBanner'); n.classList.add('show');
    setTimer('term', function () { n.classList.remove('show'); }, TERM_MS);
  }
  function refSay(keyOrText) {
    var text = D.REF_CALLS[keyOrText] || keyOrText;
    if (!text) return;
    $('refText').textContent = text;
    var n = $('refBubble'); n.classList.add('show');
    setTimer('ref', function () { n.classList.remove('show'); }, REF_MS);
  }
  function celebrate(en, sub) {
    var n = $('celebrate');
    n.innerHTML = '<div>' + esc(en) + '</div>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    n.classList.remove('show'); void n.offsetWidth; n.classList.add('show');
    setTimer('cele', function () { n.classList.remove('show'); }, CELE_MS + 100);
  }
  function flashEffect() {
    var n = $('flash'); n.classList.remove('go'); void n.offsetWidth; n.classList.add('go');
  }
  var REACTIONS = {
    nice: ['나이스 샷! 👏', '오~ 좋아요! ✨', '완벽해요! 🎯', '시원한 한 방! ⛳'],
    good: ['좋아요~ 👍', '느낌 좋은데요? 😎', '한 번 더 가요! 💪'],
    holeout: ['와 대박!! 🎉', '버디 굿!! 👏', '멋져요~ ✨', '최고예요! 🏆'],
    par: ['차분하게 파! 👌', '괜찮아요~ 😊', '굿굿! 👍'],
    ob: ['아이고~ 아깝다 😮', '괜찮아요, 다음 샷! 💪']
  };
  function emojiReact(actor, kind) {
    var round = A.round; if (!round) return;
    var lines = REACTIONS[kind] || REACTIONS.nice;
    var text = lines[Math.floor(Math.random() * lines.length)];
    var others = round.players.filter(function (p) { return p.id !== (actor ? actor.id : 'me'); });
    var who, line;
    if (others.length) {
      var o = others[Math.floor(Math.random() * others.length)];
      who = o.name + (o.isAI ? ' [AI]' : '');
      line = text;
      if (kind === 'holeout' && Math.random() < 0.5) line = '우와, 멋진 샷! 🎉';
    } else {
      who = '😊 혼자 연습';
      line = kind === 'holeout' ? '좋았어요! 다음 홀도 화이팅 ⛳' : '좋은 감각이에요! ✨';
    }
    var n = $('emojiLine');
    n.textContent = '💬 ' + who + ': ' + line;
    n.classList.add('show');
    setTimer('emoji', function () { n.classList.remove('show'); }, EMOJI_MS);
  }

  /* ---------- UI 루프: 깃대 플로팅 태그 ---------- */
  function startUiLoop() {
    if (A.uiLoop) return;
    var last = 0;
    function tick(ts) {
      if (A.screen !== 'play') { A.uiLoop = 0; return; }
      A.uiLoop = global.requestAnimationFrame(tick);
      if (ts - last < 60) return;
      last = ts;
      updateFlagTag();
    }
    A.uiLoop = global.requestAnimationFrame(tick);
  }
  function stopUiLoop() {
    if (A.uiLoop) { global.cancelAnimationFrame(A.uiLoop); A.uiLoop = 0; }
  }
  function updateFlagTag() {
    var round = A.round; if (!round || !round.geom || !A.scene) return;
    var tag = $('flagTag');
    var geom = round.geom;
    var who = playerById(round.turnId) || myPlayer();
    if (!who) { tag.classList.remove('show'); return; }
    var p = A.scene.project(geom.cup.x, 2.85, geom.cup.z);
    var w = $('game3d').clientWidth || 390, h = $('game3d').clientHeight || 844;
    if (!p.visible || p.x < -40 || p.x > w + 40 || p.y < 40 || p.y > h - 120) { tag.classList.remove('show'); return; }
    tag.classList.add('show');
    tag.style.left = p.x.toFixed(1) + 'px';
    tag.style.top = p.y.toFixed(1) + 'px';
    var d = E.distToCup(geom, who.x, who.z);
    var dy = E.slopeDelta(geom, who.x, who.z);
    var dyTxt = Math.abs(dy) < 0.05 ? '평지' : (dy > 0 ? '↑' : '↓') + Math.abs(dy).toFixed(1) + 'm';
    tag.textContent = d.toFixed(1) + 'm ' + dyTxt;
  }

  /* ---------- 일시정지 / 퀵 도감 / 시트 버튼 ---------- */
  function openPause() {
    var round = A.round; if (!round) return;
    var st = E.seasonTimeOf(A.settings, new Date());
    var body = $('pauseBody');
    var seasonChips = '<button class="chip' + (A.settings.season === 'auto' ? ' active' : '') + '" data-pseason="auto">자동</button>' +
      D.SEASONS.map(function (s) { return '<button class="chip' + (A.settings.season === s.id ? ' active' : '') + '" data-pseason="' + s.id + '">' + s.icon + ' ' + s.label + '</button>'; }).join('');
    var timeChips = '<button class="chip' + (A.settings.time === 'auto' ? ' active' : '') + '" data-ptime="auto">자동</button>' +
      D.TIMES.map(function (t) { return '<button class="chip' + (A.settings.time === t.id ? ' active' : '') + '" data-ptime="' + t.id + '">' + t.icon + ' ' + t.label + '</button>'; }).join('');
    body.innerHTML =
      '<div class="sheet-title">' + (round.mode === 'tournament' ? '🏆 대회 참가' : round.mode === 'practice' ? '🎯 연습하기' : round.mode === 'solo' ? '🧍 혼자 연습' : '👥 4인 1조') + '</div>' +
      '<div class="sheet-sub">' + D.COURSES[round.courseKey].name + ' · ' + round.holeCount + '홀 · ' + round.holeIndex + '/' + round.holeCount + ' 진행 중</div>' +
      '<div class="field-label">소리</div><div class="chips" id="pauseSoundChips">' +
      '<button class="chip' + (A.settings.sfxOn ? ' active' : '') + '" data-psfx="1">🔊 효과음 ' + (A.settings.sfxOn ? 'ON' : 'OFF') + '</button>' +
      '<button class="chip' + (A.settings.bgmOn ? ' active' : '') + '" data-pbgm="1">🎵 배경음악 ' + (A.settings.bgmOn ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
      '<div class="field-label" style="margin-top:9px">계절</div><div class="chips" id="pauseSeasonChips">' + seasonChips + '</div>' +
      '<div class="field-label" style="margin-top:9px">시간대</div><div class="chips" id="pauseTimeChips">' + timeChips + '</div>' +
      (round.mode === 'practice' ? '<div class="field-label" style="margin-top:9px">바람</div><button class="pill-btn gold" id="btnRerollWind" style="margin-top:5px">🌬️ 바람 바꾸기 (' + E.windLabel(round.geom.wind) + ')</button>' : '') +
      '<div class="pause-grid" style="margin-top:12px">' +
      '<button class="opt-btn" id="pauseScorecard">📋 스코어카드</button>' +
      '<button class="opt-btn" id="pauseGlossary">📖 용어·규칙 도감</button>' +
      '<button class="opt-btn" id="pauseRestart">🔄 이번 홀 다시</button>' +
      '<button class="opt-btn warn" id="pauseQuit">🏠 그만하기 (로비)</button>' +
      '</div>' +
      '<p class="pause-note">밤·계절·바람을 바꿔도 진행 중인 타수는 그대로 유지됩니다.</p>';
    body.querySelectorAll('[data-pseason]').forEach(function (b) {
      b.onclick = function () { A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { season: b.dataset.pseason })); applyRoundThemeFromSettings(); openPause(); };
    });
    body.querySelectorAll('[data-ptime]').forEach(function (b) {
      b.onclick = function () { A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { time: b.dataset.ptime })); applyRoundThemeFromSettings(); openPause(); };
    });
    body.querySelectorAll('[data-psfx]').forEach(function (b) {
      b.onclick = function () { Sound.ensure(); A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { sfxOn: !A.settings.sfxOn })); Sound.applySettings(); openPause(); };
    });
    body.querySelectorAll('[data-pbgm]').forEach(function (b) {
      b.onclick = function () { Sound.ensure(); A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { bgmOn: !A.settings.bgmOn })); Sound.applySettings(); openPause(); };
    });
    var rw = $('btnRerollWind');
    if (rw) rw.onclick = function () {
      round.geom.wind = { dirDeg: Math.round(Math.random() * 360), speed: Math.round((0.4 + Math.random() * 2.8) * 10) / 10 };
      updateWindBadge(); openPause(); toast('바람을 바꿨어요 ' + E.windLabel(round.geom.wind));
    };
    $('pauseScorecard').onclick = function () { closeSheet('sheetPause'); openLiveScorecard(); };
    $('pauseGlossary').onclick = function () { closeSheet('sheetPause'); renderQuickGlossary(); openSheet('sheetQuickGlossary'); };
    $('pauseRestart').onclick = function () {
      closeSheet('sheetPause');
      if (round.players.every(function (p) { return p.scores.length === round.holeIndex; })) { /* not pushed yet */ }
      startHole(round.holeIndex);
      toast('이번 홀을 다시 시작합니다');
    };
    $('pauseQuit').onclick = function () { closeSheet('sheetPause'); A.round = null; showScreen('lobby'); };
    openSheet('sheetPause');
  }
  function applyRoundThemeFromSettings() {
    if (!A.round) return;
    A.round.theme = E.seasonTimeOf(A.settings, new Date());
    applyThemeToScene();
    Sound.syncTheme(A.round.theme.season, A.round.theme.time);
    Sound.click();
  }
  function showReliefSheet() {
    var round = A.round; if (!round || round.turnId !== 'me' || !round.canShoot) { toast('내 차례에만 구제를 선언할 수 있어요'); return; }
    var p = myPlayer(), geom = round.geom;
    var bx = p.x - geom.cup.x, bz = p.z - geom.cup.z; var bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl; // 홀 반대 방향
    var body = $('reliefBody');
    var evL = E.PENALTY_EVENTS.LOST, evU = E.PENALTY_EVENTS.UNPLAYABLE;
    var opts = ['center', 'left', 'right'].map(function (opt) {
      var rp = E.safeReliefPosition(geom, { cross: { x: p.x, z: p.z }, back: { x: bx, z: bz }, option: opt });
      return { option: opt, x: rp.x, z: rp.z, d: E.distToCup(geom, rp.x, rp.z), label: opt === 'center' ? '중앙 후방' : opt === 'left' ? '왼쪽 후방' : '오른쪽 후방' };
    });
    body.innerHTML =
      '<p class="sheet-sub">공을 찾을 수 없거나 샷이 불가능할 때 선언합니다. 두 경우 모두 <b>+2벌타</b>.</p>' +
      '<div class="ob-pen">⚠️ 현재 ' + (round.lie === 'bunker' ? '벙커' : round.lie === 'green' ? '그린' : round.lie === 'rough' ? '러프' : '페어웨이') + ' · 홀컵까지 ' + E.distToCup(geom, p.x, p.z).toFixed(1) + 'm</div>' +
      '<div class="field-label">구제 위치 (2클럽 후방 반원 · 약 1.72m)</div>' +
      '<div class="opt-list">' + opts.map(function (o) {
        return '<button class="opt-btn" data-relief="' + o.option + '" data-x="' + o.x.toFixed(2) + '" data-z="' + o.z.toFixed(2) + '"><span>2클럽 후방 반원 · ' + o.label + '<small>홀컵까지 ' + o.d.toFixed(1) + 'm</small></span><span class="opt-em">+2벌타 ›</span></button>';
      }).join('') +
      '<button class="opt-btn" data-relief="prev"><span>이전 샷 방향으로 이동<small>샷 불가 지점일 때 · 추가 벌타 없이 이전 샷 방향(게임에서는 후방 2클럽)</small></span><span class="opt-em">이동 ›</span></button></div>' +
      '<p class="pause-note">분실구: 3분 이내 미발견 +2벌타 · 예비 공 없으면 실격 | 언플레이어블: 정지 지점 2클럽 후방 반원 +2벌타 (경기규칙 제23조·제24조)</p>';
    body.querySelectorAll('[data-relief]').forEach(function (b) {
      b.onclick = function () {
        closeSheet('sheetRelief');
        var opt = b.dataset.relief;
        var nx, nz;
        if (opt === 'prev') { var sp = E.clampToSafeArea(geom, p.x + bx * 3, p.z + bz * 3, 1.1); nx = sp.x; nz = sp.z; }
        else { nx = Number(b.dataset.x); nz = Number(b.dataset.z); }
        p.strokes += E.PENALTY_STROKES; p.penalties += E.PENALTY_STROKES;
        p.x = nx; p.z = nz;
        round.aimBase = E.aimBaseToCup(geom, nx, nz); round.aimOff = 0; round.aim = round.aimBase;
        A.scene.setBallPos(p.id, p.x, p.z);
        A.scene.setAim(round.aim); A.scene.placeGolfer(nx, nz, round.aim);
        Sound.penalty();
        celebrate('구제 +2벌타', opt === 'prev' ? '이전 샷 방향으로 이동' : '2클럽 후방 반원에서 다음 샷');
        refSay(opt === 'prev' ? 'unplayable' : (round.lie === 'rough' ? 'lost' : 'unplayable'));
        termBanner('unplayable');
        round.busy = false; round.canShoot = false;
        updateRankChip(); updateMinimap();
        setTimer('reliefRefresh', function () { if (A.round && A.round.turnId === 'me' && !A.round.finished) setupTurn('me'); }, 900);
      };
    });
    openSheet('sheetRelief');
  }
  function bindPlay() {
    var btn = $('shotBtn');
    bindPowerGauge();
    bindCurveChips();
    btn.addEventListener('pointerdown', shotPointerDown);
    btn.addEventListener('pointerup', shotPointerUp);
    btn.addEventListener('pointercancel', shotPointerUp);
    btn.addEventListener('lostpointercapture', function () { /* handled by pointerup */ });
    // 컨텍스트 메뉴/드래그 방지
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    $('btnPlayGlossary').onclick = function () { renderQuickGlossary(); openSheet('sheetQuickGlossary'); };
    $('btnPlayScorecard').onclick = function () { openLiveScorecard(); };
    $('btnPlayExit').onclick = function () { openPause(); };
    $('btnRelief').onclick = function () { showReliefSheet(); };
    $('btnFlag').onclick = function () {
      var round = A.round; if (!round || round.turnId !== 'me' || !round.canShoot) return;
      if (round.lie !== 'green') { toast('그린 위에서만 깃대를 뽑고 세울 수 있어요'); return; }
      round.flagOut = !round.flagOut;
      A.scene.setFlagOut(round.flagOut);
      Sound.click(); updateFlagButtons();
      termBanner('flag');
      refSay(round.flagOut ? 'flagOut' : 'flagIn');
    };
    $('btnMark').onclick = function () {
      var round = A.round; if (!round || round.turnId !== 'me' || !round.canShoot) return;
      if (round.lie !== 'green') { toast('그린 위에서만 마커를 사용해요'); return; }
      Sound.click(); termBanner('marker'); refSay('mark');
    };
    $('rankChipToggle').onclick = function () { $('rankChip').classList.toggle('collapsed'); $('rankChipArrow').textContent = $('rankChip').classList.contains('collapsed') ? '▼' : '▲'; };
    $('windBadge').addEventListener('click', function () {
      var round = A.round; if (!round || round.mode !== 'practice' || !round.geom) return;
      round.geom.wind = { dirDeg: Math.round(Math.random() * 360), speed: Math.round((0.4 + Math.random() * 2.8) * 10) / 10 };
      updateWindBadge(); toast('바람 변경 ' + E.windLabel(round.geom.wind));
    });
    doc.querySelectorAll('[data-close-sheet]').forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.closeSheet;
        if (id === 'sheetOb' && A.round && A.round.turnId === 'me' && !A.round.canShoot) return; // OB는 선택 필수
        closeSheet(id);
        Sound.click();
      };
    });
    // v1.2: 바깥 어두운 배경 탭 시 닫기 (필수 선택 시트는 제외)
    doc.querySelectorAll('.sheet').forEach(function (sh) {
      sh.addEventListener('click', function (e) {
        if (e.target !== sh) return;
        if (sh.getAttribute('data-backdrop') !== 'close') return;
        if (sh.id === 'sheetOb' && A.round && A.round.turnId === 'me' && !A.round.canShoot) return;
        closeSheet(sh.id);
        Sound.click();
      });
    });
  }

  /* ============================================================
     초기화
     ============================================================ */
  function init() {
    buildCustomizeStatic();
    bindLobby(); bindTours(); bindCustomize(); bindGlossary(); bindRanking(); bindMatching(); bindFriendRoom(); bindPlay(); bindResult();
    bindBackgroundAudio();   // v2.1.1: 홈버튼·백그라운드에서 BGM 즉시 정지
    // v1.2: 첫 사용자 터치 후 Web Audio 시작 (효과음 + 계절·시간대 은은한 BGM)
    var unlockOnce = function () {
      try { Sound.unlock(); } catch (e) {}
      doc.removeEventListener('pointerdown', unlockOnce, true);
      doc.removeEventListener('touchstart', unlockOnce, true);
    };
    doc.addEventListener('pointerdown', unlockOnce, true);
    doc.addEventListener('touchstart', unlockOnce, true);
    $('segSunglasses').innerHTML = '<button class="seg-btn" data-sung="1">😎 착용</button><button class="seg-btn" data-sung="0">🙂 벗음</button>';
    renderLobby(); renderGear(); updateCurveUI();
    // 초기 해시(개발용 스크린 지정)
    var hash = String(global.location && global.location.hash || '').replace('#', '');
    if (hash === 'customize') showScreen('customize');
    else if (hash === 'glossary') showScreen('glossary');
    else if (hash === 'ranking') showScreen('ranking');
  }

  /* ============================================================
     개발/검증용 훅 (headless 스크린샷 · 자동 점검)
     ============================================================ */
  A.dev = {
    show: function (name) { showScreen(name); },
    startRound: function (opts) { startRound(opts || {}); },
    startPractice: function (holeNo) {
      A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { practiceHole: holeNo || 1 }));
      startRound({ mode: 'practice' });
    },
    setCustom: function (patch) {
      A.custom = E.saveCustom(storage, Object.assign({}, A.custom, patch));
      if (patch && patch.club) syncGearEquip('club', patch.club);
      if (patch && patch.ball) syncGearEquip('ball', patch.ball);
      renderCustomize(); renderLobby();
    },
    setSettings: function (patch) { A.settings = E.saveSettings(storage, Object.assign({}, A.settings, patch)); renderLobby(); if (A.round) applyRoundThemeFromSettings(); },
    forceCharge: function (power) {
      var round = A.round; if (!round) return;
      round.charging = true; round.canShoot = false;
      A.scene.setPhase('backswing'); A.scene.setCharge(power); A.scene.setPower(power, round.needPower);
      setPhaseBadge('백스윙', 'ph-backswing'); termBanner('backswing'); updateGauge(power);
    },
    forceAim: function (rad) {
      var round = A.round; if (!round) return;
      // 절대 월드 각도로 지정 → 핀 기준 상대 오프셋으로 환산
      var off = rad - (round.aimBase || 0);
      while (off > Math.PI) off -= 2 * Math.PI; while (off < -Math.PI) off += 2 * Math.PI;
      round.aimOff = clamp(off, -AIM_LIMIT, AIM_LIMIT);
      round.aim = round.aimBase + round.aimOff;
      A.scene.setAim(round.aim); A.scene.placeGolfer(myPlayer().x, myPlayer().z, round.aim);
      updateMinimap();
    },
    forceAimOffset: function (rad) {
      var round = A.round; if (!round) return;
      round.aimOff = clamp(rad, -AIM_LIMIT, AIM_LIMIT);
      round.aim = round.aimBase + round.aimOff;
      A.scene.setAim(round.aim); A.scene.placeGolfer(myPlayer().x, myPlayer().z, round.aim);
      updateMinimap();
    },
    setPreset: function (p) { return setPresetPower(p); },
    placeMyBall: function (x, z) {
      var round = A.round, p = myPlayer(); if (!round || !p) return;
      p.x = x; p.z = z; p.strokes = p.strokes || 1;
      A.scene.setBallPos('me', x, z);
      round.lie = E.classifyLie(round.geom, x, z);
      setupTurn('me');
    },
    getShotInfo: function () {
      var st = A, r = st.round; if (!r || !r.geom) return null;
      var p = myPlayer(); var g = r.geom;
      var toCup = Math.atan2(g.cup.x - p.x, -(g.cup.z - p.z));
      var err = r.aim - toCup;
      while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
      var cam = st.scene && st.scene.camera ? st.scene.camera.position : null;
      return {
        turnId: r.turnId, lie: r.lie, distToPin: +E.distToCup(g, p.x, p.z).toFixed(2),
        aimDeg: +(r.aim * 180 / Math.PI).toFixed(2), toCupDeg: +(toCup * 180 / Math.PI).toFixed(2), aimErrDeg: +(err * 180 / Math.PI).toFixed(2),
        aimBase: r.aimBase, aimOff: r.aimOff, shotMode: r.shotMode, shortGame: !!r.shortGame,
        maxDist: +Number(r.maxDist).toFixed(2), exp: r.exp, needPower: r.needPower, presetPower: r.presetPower,
        strokes: p.strokes, holedOut: !!p.holedOut, canShoot: !!r.canShoot,
        cam: cam ? [+cam.x.toFixed(2), +cam.y.toFixed(2), +cam.z.toFixed(2)] : null
      };
    },
    holeOutAllDemo: function (scoresMap) {
      // 점수판/스코어카드 스크린샷용: 완료 홀 점수 채움
      var round = A.round; if (!round) return;
      round.players.forEach(function (p, i) {
        var arr = scoresMap && (scoresMap[p.id] || scoresMap[i]);
        if (arr) p.scores = arr.slice();
      });
    },
    scorecardDemo: function () { openLiveScorecard(); },
    scorecardFilledDemo: function () {
      var round = A.round; if (!round) return;
      var demo = [[4, 5, 3, 4], [4, 4, 5, 4], [5, 5, 4, 5], [3, 6, 4, 4]];
      round.players.forEach(function (p, i) { p.scores = demo[i % 4].slice(); p.strokes = i === 0 ? 2 : 1; p.holedOut = false; });
      round.holeIndex = 4;
      updateRankChip();
      openLiveScorecard();
    },
    glossaryDemo: function () { renderQuickGlossary(); openSheet('sheetQuickGlossary'); },
    matchingPreview: function () {
      stopMatchingTimers();
      var me = meMatchSlot();
      var friends = [
        { id: 'u_강에메', name: '강에메', gender: 'f', age: 'youth', portraitKey: 'f_youth', isAI: false, color: '#FF9FB2' }
      ];
      A.matching = {
        mode: 'random', roomCode: 'PGAMEK', joined: [me].concat(friends), startAt: Date.now() - 3200,
        timerExpired: false, completed: false, online: true, aiAdded: 0, preview: true, players: null, pollBusy: false, note: ''
      };
      showScreen('matching');
      renderMatching();
      // 타이머 링 표시 (6.8초 남음)
      $('matchTimerRing').style.setProperty('--deg', Math.round(68 / 100 * 360) + 'deg');
      $('matchTimerNum').textContent = '7';
    },
    matchingFilledPreview: function () {
      stopMatchingTimers();
      var me = meMatchSlot();
      var friends = [{ id: 'u_강에메', name: '강에메', gender: 'f', age: 'youth', portraitKey: 'f_youth', isAI: false, color: '#FF9FB2' }];
      A.matching = { mode: 'random', roomCode: 'PGAMEK', joined: [me].concat(friends), startAt: Date.now() - 11000, timerExpired: true, completed: false, online: true, aiAdded: 0, preview: true, players: null, pollBusy: false, note: '' };
      showScreen('matching');
      var fill = E.matchingFill({ joined: A.matching.joined, timerExpired: true, rng: E.makeRng(7), seedSuffix: 'p' });
      A.matching.players = fill.players; A.matching.aiAdded = fill.aiCount; A.matching.completed = true;
      renderMatching();
    },
    resultDemo: function (mode) {
      // 대회 결과 연출용: 짧은 라운드를 끝까지 진행한 것으로 가짜 점수 구성
      var round = A.round; if (!round) return;
      var par = round.holeList.map(function (h) { return h.par; });
      var base = [[4, 5, 3, 4, 4, 5, 3, 4, 4], [4, 4, 4, 3, 5, 4, 4, 5, 4], [5, 5, 4, 4, 4, 5, 4, 4, 5], [3, 5, 4, 5, 4, 4, 5, 4, 4]];
      round.players.forEach(function (p, i) { p.scores = base[i % 4].slice(0, round.holeCount); });
      round.holeIndex = round.holeCount - 1;
      if (mode) round.mode = mode;
      A.round.finished = false;
      finishRound();
    },
    finishRoundNow: function () { finishRound(); },
    forceHoleOut: function (strokes) {
      var round = A.round, p = myPlayer(); if (!round || !p) return;
      p.strokes = strokes || 3;
      p.x = round.cup.x; p.z = round.cup.z;
      A.scene.setBallPos('me', p.x, p.z);
      holeOut(p, false);
    },
    openSheet: openSheet, closeSheet: closeSheet,
    setFlagOut: function (out) { if (A.round) { A.round.flagOut = !!out; A.scene.setFlagOut(!!out); updateFlagButtons(); } },
    // v1.2 dev hooks
    toggleSound: function (which) {
      if (which === 'sfx') A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { sfxOn: !A.settings.sfxOn }));
      else A.settings = E.saveSettings(storage, Object.assign({}, A.settings, { bgmOn: !A.settings.bgmOn }));
      Sound.applySettings(); renderLobby();
      return { sfxOn: A.settings.sfxOn, bgmOn: A.settings.bgmOn, mute: A.settings.mute };
    },
    soundState: function () { return { settings: { sfxOn: A.settings.sfxOn, bgmOn: A.settings.bgmOn, mute: A.settings.mute }, audio: AU && AU.state ? AU.state() : null }; },
    setBgm: function (season, time, weather) { if (AU && AU.setBgm) { if (weather !== undefined) A.weather = weather; return AU.setBgm(season, time, bgmOn(), weather !== undefined ? weather : A.weather); } return null; },
    setWeather: function (weather) { A.weather = weather || 'clear'; if (!AU) return null; if (AU.state && !AU.state().hasCtx) return null; return AU.setWeather ? AU.setWeather(A.weather) : null; },
    closeSheet: function (id) { closeSheet(id); },
    openSheetById: function (id) { openSheet(id); },
    // v2.0 슈퍼크루 dev hooks
    gear: function () { return JSON.parse(JSON.stringify(A.gear)); },
    grant: function (coins, cards) {
      var g = Object.assign({}, A.gear, { coins: Math.max(0, (A.gear.coins || 0) + (Number(coins) || 0)) });
      g.cards = Object.assign({}, A.gear.cards);
      if (cards && typeof cards === 'object') Object.keys(cards).forEach(function (k) { g.cards[k] = (g.cards[k] || 0) + (Number(cards[k]) || 0); });
      A.gear = E.saveGear(storage, g); renderGear(); renderTours();
      return A.gear;
    },
    gearTab: function (t) { A.gearTab = t === 'ball' ? 'ball' : 'club'; renderGear(); return A.gearTab; },
    equipGear: function (key) { equipGear(key); return A.custom; },
    upgradeGear: function (key) { var r = doUpgradeGear(key); return { ok: r.ok, reason: r.reason || null, fromLv: r.fromLv, toLv: r.toLv, deltas: r.deltas || null }; },
    openBox: function () { return openRewardBoxModal(); },
    grantBox: function (n) { return A.dev.grant(0, null); },
    tour: function () { return E.tourStatus(A.gear); },
    gearBonuses: function () { return E.gearBonuses(A.gear); },
    setCurve: function (v) { setCurveValue(v, true); return A.round ? A.round.curve : A.curve; },
    timingInfo: function () {
      var n = A.timing.override != null ? A.timing.override : E.timingNeedle(now());
      var j = E.judgeTiming(n, timingSweetMul());
      return { needle: n, override: A.timing.override, judge: j, sweetMul: timingSweetMul(), period: E.TIMING_PERIOD_MS };
    },
    setTimingOverride: function (n) { A.timing.override = (n == null) ? null : clamp(Number(n), 0, 1); return A.timing.override; },
    forceJudge: function (n) { A.timing.override = n; return currentTimingJudge(); },
    puttInfo: function () { return A.scene && A.scene.debugPutt ? A.scene.debugPutt() : null; },
    fieldInfo: function () { return A.scene && A.scene.debugField ? A.scene.debugField() : null; },
    boxAdd: function (n) { var g = Object.assign({}, A.gear, { boxes: (A.gear.boxes || 0) + (n || 1) }); A.gear = E.saveGear(storage, g); renderGear(); renderTours(); return A.gear.boxes; },
    // v2.1.1 초대 공유·백그라운드 오디오 dev hooks
    shareInvite: function () { return shareFriendInvite(); },
    copyRoomCode: function () { return copyFriendCode(); },
    inviteText: function () { return A.friend ? friendInviteMessage(A.friend.code) : ''; },
    pauseAudioBg: function () { pauseAudioForBackground(); return AU && AU.state ? AU.state() : null; },
    resumeAudioBg: function () { resumeAudioFromBackground(true); return AU && AU.state ? AU.state() : null; },
    audioBgState: function () { return { paused: !!AudioBg.paused, audio: AU && AU.state ? AU.state() : null }; },
    // v2.1 친구 방·이용 가이드 dev hooks
    friendInfo: function () {
      var F = A.friend;
      if (!F) return null;
      return {
        role: F.role, code: F.code, pid: F.pid, session: F.session, loading: !!F.loading, online: F.online, error: F.error || '',
        aiFill: !!F.aiFill, starting: !!F.starting, metaRowId: F.metaRowId, myRowId: F.myRowId,
        players: (F.players || []).map(function (p) { return { pid: p.pid, name: p.name, gender: p.gender, age: p.age }; }),
        metaStarted: !!(F.meta && F.meta.started)
      };
    },
    friendLive: function () {
      return {
        online: A.friendLive.online, note: A.friendLive.note || '',
        remotes: (A.friendLive.remotes || []).map(function (r) { return { pid: r.pid, name: r.name, total: r.total, holesDone: r.holesDone, parDone: r.parDone, finished: r.finished }; })
      };
    },
    friendSimScores: function (scores) {
      // headless 검증용: 완료 홀 점수를 설정하고 실제 completeHole과 같은 PATCH 페이로드로 전송
      var round = A.round; var me = myPlayer(); if (!round || !me || !round.friend) return null;
      me.scores = (scores || []).map(Number); me.strokes = 0; me.holedOut = false;
      round.holeScores = round.holeScores || [];
      me.scores.forEach(function (v, i) { round.holeScores[i] = round.holeScores[i] || { par: round.holeList[i].par, scores: {} }; round.holeScores[i].scores.me = v; });
      if (me.scores.length > round.holeIndex) round.holeIndex = me.scores.length;
      updateRankChip();
      return pushFriendProgress(false).then(function () { friendLivePoll(); return { scores: me.scores.slice() }; });
    },
    friendStandings: function () { var round = A.round; return (round && round.friend) ? friendStandingsFor(round) : []; },
    friendRowId: function () { return A.round && A.round.friend ? A.round.friend.myRowId : null; },
    guideOpen: function () { A.glossaryTab = 'guide'; showScreen('glossary'); return A.glossaryTab; }
  };

  global.PGApp = { state: A, showScreen: showScreen, startRound: startRound, sounds: Sound, dev: A.dev };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
