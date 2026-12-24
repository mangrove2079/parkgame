/* ============================================================
   파크게임 v2.1.1 · 오디오 (audio.js)
   - 실제 악기 MP3 BGM 2곡 내장(오프라인/APK): audio/parkgame-bgm-sunny.mp3 · audio/parkgame-bgm-evening.mp3
     · 시간대: morning/day → sunny, sunset/night → evening
     · 계절(재생속도·톤) × 날씨(필터·먹먹함) × 시간대(로우패스·리버브)별로 음악 분위기가 조금씩 달라짐
     · v1.3.1: 합성 자연 환경음 레이어(새소리·매미·낙엽바람·겨울 글로켄슈필·밤풀벌레·빗소리·바람)는 기본 완전 OFF
       (AMBIENCE_ENABLED = false) — 순수한 MP3 음악만 깨끗하고 선명하게 재생. EQ·로우패스·하이셸프·재생속도·리버브는 유지
     · MP3 로드/디코드 실패 시 기존 Web Audio 절차형 BGM으로 안전 폴백
     · v2.1.1: 모든 MP3 재생속도 1.00 고정(늘어짐 제거) · 로우패스 최소 8kHz(맑은 음질) · 홈/인게임 트랙·볼륨·톤 구분
     · v2.1.1: pauseForBackground()/resumeFromBackground() — 홈버튼·백그라운드 시 소스 정지 + AudioContext.suspend()
   - Web Audio API 효과음(나무 클럽 타격음 "똑!/탁!") 유지
   - 첫 사용자 터치 후 시작(ctx resume) · 효과음(sfxOn) · 배경음악(bgmOn)은 설정에서 개별 ON/OFF
   ============================================================ */
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function clamp01(v) { return clamp(Number(v) || 0, 0, 1); }

  /* ---------- 효과음 레시피 (순수 함수 — 테스트·검증용) ---------- */
  // kind: 'hit' | 'putt' | 'roll' | 'cupIn' | 'click' | 'penalty' | 'cheer' | 'match' | 'holeOut'
  function sfxRecipe(kind, power) {
    var p = clamp(power == null ? 0.6 : Number(power) || 0, 0, 1);
    if (kind === 'hit') {
      // 묵직한 나무 헤드 타격: 저중역 몸통 공명(220~480Hz) + 부드러운 400~900Hz 어택
      return {
        kind: 'wood-club-hit', gain: 0.24 + 0.12 * p,
        tones: [
          { freq: 300 + 150 * p, toFreq: 185, dur: 0.105, type: 'triangle', gain: 0.24, delay: 0 },
          { freq: 220 + 60 * p, toFreq: 122, dur: 0.185, type: 'sine', gain: 0.20, delay: 0.004 },
          { freq: 110, toFreq: 84, dur: 0.14, type: 'sine', gain: 0.15, delay: 0 }
        ],
        noise: { dur: 0.052, gain: 0.085 + 0.055 * p, filter: 'bandpass', freq: 520 + 180 * p, q: 1.15 }
      };
    }
    if (kind === 'putt' || kind === 'approach') {
      // 숏게임·퍼터: 더 작고 부드러운 "톡"
      return {
        kind: 'soft-tok', gain: 0.13 + 0.06 * p,
        tones: [
          { freq: 380 + 80 * p, toFreq: 250, dur: 0.07, type: 'sine', gain: 0.12, delay: 0 },
          { freq: 220, toFreq: 168, dur: 0.1, type: 'sine', gain: 0.08, delay: 0.004 }
        ],
        noise: { dur: 0.03, gain: 0.045 + 0.02 * p, filter: 'bandpass', freq: 640, q: 1.0 }
      };
    }
    if (kind === 'roll') {
      // 지면 굴림: 은은한 잔디 마찰음 (저역 lowpass)
      return {
        kind: 'grass-roll', gain: 0.05,
        tones: [],
        noise: { dur: 0.5, gain: 0.036, filter: 'lowpass', freq: 560, q: 0.7, fade: true }
      };
    }
    if (kind === 'cupIn') {
      // 컵인: 맑은 속빈 플라스틱/금속 컵 "찰칵"
      return {
        kind: 'cup-clack', gain: 0.2,
        tones: [
          { freq: 690, toFreq: 520, dur: 0.055, type: 'triangle', gain: 0.085, delay: 0 },
          { freq: 1040, toFreq: 940, dur: 0.07, type: 'sine', gain: 0.06, delay: 0.012 },
          { freq: 230, toFreq: 190, dur: 0.09, type: 'sine', gain: 0.05, delay: 0 }
        ],
        noise: { dur: 0.045, gain: 0.055, filter: 'bandpass', freq: 1250, q: 1.6 }
      };
    }
    if (kind === 'click') {
      return { kind: 'ui-click', gain: 0.06, tones: [{ freq: 620, toFreq: 480, dur: 0.05, type: 'sine', gain: 0.06, delay: 0 }], noise: null };
    }
    if (kind === 'penalty') {
      return { kind: 'penalty', gain: 0.09, tones: [
        { freq: 196, toFreq: 150, dur: 0.2, type: 'triangle', gain: 0.09, delay: 0 },
        { freq: 147, toFreq: 110, dur: 0.24, type: 'triangle', gain: 0.08, delay: 0.12 }
      ], noise: null };
    }
    if (kind === 'cheer') {
      return { kind: 'cheer', gain: 0.07, tones: [], noise: { dur: 0.32, gain: 0.065, filter: 'lowpass', freq: 1400, q: 0.6, fade: true } };
    }
    if (kind === 'match') {
      return { kind: 'match', gain: 0.09, tones: [
        { freq: 523, toFreq: 523, dur: 0.16, type: 'triangle', gain: 0.08, delay: 0 },
        { freq: 659, toFreq: 659, dur: 0.16, type: 'triangle', gain: 0.08, delay: 0.09 },
        { freq: 784, toFreq: 784, dur: 0.18, type: 'triangle', gain: 0.08, delay: 0.18 }
      ], noise: null };
    }
    if (kind === 'holeOut') {
      // 점수별 짧은 차임 (부담 없이 은은하게)
      return { kind: 'holeout', gain: 0.1, tones: [
        { freq: 523, toFreq: 523, dur: 0.2, type: 'sine', gain: 0.09, delay: 0 },
        { freq: 659, toFreq: 659, dur: 0.2, type: 'sine', gain: 0.09, delay: 0.1 },
        { freq: 784, toFreq: 784, dur: 0.24, type: 'sine', gain: 0.09, delay: 0.2 }
      ], noise: null };
    }
    return { kind: kind || 'click', gain: 0.08, tones: [], noise: null };
  }

  /* ---------- 계절 × 시간대 절차형 BGM 프로파일 (v1.2 유지 — MP3 폴백 · 테스트용) ---------- */
  // 반환: { root(Hz), scale(반음 배열), tempo(ms), filterHz(lowpass), wave, reverbish(0~1), layers:[...] }
  function bgmProfile(season, time) {
    var S = {
      spring: { root: 392.00, scale: [0, 2, 4, 7, 9], wave: 'sine', tempo: 2600, filterHz: 2400, arp: [0, 2, 4, 2], bass: 98.0, layers: ['breeze', 'chime'] },
      summer: { root: 329.63, scale: [0, 2, 4, 5, 7, 9, 11], wave: 'triangle', tempo: 2300, filterHz: 2800, arp: [0, 4, 7, 4], bass: 82.41, layers: ['pad', 'breeze'] },
      autumn: { root: 261.63, scale: [0, 2, 4, 5, 7, 9], wave: 'triangle', tempo: 3000, filterHz: 1700, arp: [0, 3, 5, 4], bass: 130.81, layers: ['warm', 'leaves'] },
      winter: { root: 440.00, scale: [0, 2, 4, 7, 11], wave: 'sine', tempo: 3200, filterHz: 2100, arp: [0, 4, 7, 11], bass: 110.0, layers: ['bell', 'snow'] }
    }[season] || { root: 392.00, scale: [0, 2, 4, 7, 9], wave: 'sine', tempo: 2600, filterHz: 2200, arp: [0, 2, 4, 2], bass: 98.0, layers: ['breeze'] };
    var T = {
      morning: { tempoMul: 1.05, filterMul: 1.0, gain: 0.07, layers: ['dew'] },
      day:     { tempoMul: 1.0, filterMul: 1.0, gain: 0.065, layers: ['air'] },
      sunset:  { tempoMul: 1.22, filterMul: 0.78, gain: 0.075, layers: ['warm'] },
      night:   { tempoMul: 1.32, filterMul: 0.42, gain: 0.068, layers: ['night', 'cricket'] }
    }[time] || { tempoMul: 1.0, filterMul: 1.0, gain: 0.065, layers: ['air'] };
    return {
      season: season || 'spring', time: time || 'day',
      root: S.root, scale: S.scale.slice(), wave: S.wave,
      tempo: Math.round(S.tempo * T.tempoMul), filterHz: Math.round(S.filterHz * T.filterMul),
      arp: S.arp.slice(), bass: S.bass,
      gain: T.gain, layers: S.layers.concat(T.layers), night: time === 'night'
    };
  }
  function bgmNotes(profile, step) {
    var sc = profile.scale;
    var semi = sc[(profile.arp[step % profile.arp.length]) % sc.length];
    var mel = profile.root * Math.pow(2, semi / 12);
    var bass = profile.bass * Math.pow(2, (step % 4 === 2 ? 7 : 0) / 12);
    return { mel: mel, bass: bass };
  }

  /* ---------- v1.3: 실제 악기 MP3 BGM + 계절×날씨×시간대 프로파일 (순수 함수) ---------- */
  var MP3_TRACKS = {
    sunny: 'audio/parkgame-bgm-sunny.mp3',     // 맑은 낮·아침용 (밝은 어쿠스틱)
    evening: 'audio/parkgame-bgm-evening.mp3'  // 노을·밤용 (차분한 저녁 테마)
  };
  var SEASON_MP3 = {
    // v2.1.1: 재생속도는 모든 계절 1.00 고정 (0.98~1.00) — 늘어짐·피치 하강 제거, 계절 차이는 미세한 톤(EQ)으로만
    spring: { rate: 1.00, lpMul: 1.00, highAdd: +0.5, lowAdd: 0.0, reverbAdd: 0.00, layer: null, layerGain: 0 },
    summer: { rate: 1.00, lpMul: 1.00, highAdd: +1.5, lowAdd: 0.0, reverbAdd: 0.00, layer: null, layerGain: 0 },
    autumn: { rate: 1.00, lpMul: 0.96, highAdd: -0.5, lowAdd: +0.3, reverbAdd: 0.01, layer: null, layerGain: 0 },
    winter: { rate: 1.00, lpMul: 0.92, highAdd: -1.0, lowAdd: +0.3, reverbAdd: 0.02, layer: null, layerGain: 0 }
  };
  var TIME_MP3 = {
    // v2.1.1: 모든 시간대 1.00배속 · 로우패스 9kHz 이상(맑고 경쾌한 원곡 음질 유지)
    morning: { track: 'sunny', rate: 1.00, lowpassHz: 15000, highDb: +2.5, lowDb: 0.0, reverb: 0.03, volume: 0.86, layer: null, layerGain: 0 },
    day:     { track: 'sunny', rate: 1.00, lowpassHz: 16000, highDb: +1.0, lowDb: 0.0, reverb: 0.00, volume: 0.80, layer: null, layerGain: 0 },
    sunset:  { track: 'evening', rate: 1.00, lowpassHz: 13000, highDb: -0.5, lowDb: +0.8, reverb: 0.05, volume: 0.85, layer: null, layerGain: 0 },
    night:   { track: 'evening', rate: 1.00, lowpassHz: 9000, highDb: -1.5, lowDb: +1.5, reverb: 0.10, volume: 0.78, layer: null, layerGain: 0 }
  };
  var WEATHER_MP3 = {
    clear:  { lpMul: 1.00, highMul: 1.00, highAdd: 0.0, lowAdd: 0.0, reverbMul: 1.00, volMul: 1.00, layer: null, layerGain: 0 },
    cloudy: { lpMul: 0.90, highMul: 0.55, highAdd: -0.8, lowAdd: +0.2, reverbMul: 1.10, volMul: 0.96, layer: null, layerGain: 0 },
    windy:  { lpMul: 0.95, highMul: 0.75, highAdd: -0.4, lowAdd: 0.0, reverbMul: 1.00, volMul: 0.96, layer: null, layerGain: 0 },
    rain:   { lpMul: 0.72, highMul: 0.40, highAdd: -1.5, lowAdd: +0.8, reverbMul: 1.05, volMul: 0.96, layer: null, layerGain: 0 }
  };
  // v1.3.1: 합성 자연음(매미·귀뚜라미·새·글로켄슈필·바람·빗소리·낙엽) 앰비언트 레이어 마스터 스위치 — 기본 완전 OFF
  var AMBIENCE_ENABLED = false;
  var WEATHER_IDS = ['clear', 'cloudy', 'windy', 'rain'];
  function normalizeWeather(w) { return WEATHER_IDS.indexOf(w) >= 0 ? w : 'clear'; }
  // 앱에는 별도 날씨 데이터가 없어 라운드 바람(speed m/s)으로 'windy'를 유추한다.
  function weatherFromWind(wind) {
    var sp = wind && typeof wind === 'object' ? Number(wind.speed) || 0 : 0;
    return sp >= 2.2 ? 'windy' : 'clear';
  }

  // v2.1.1: 홈(로비·내 골퍼·랭킹·도감·대기실) vs 인게임 라운딩 BGM 분리 — 트랙 자체를 다르게(evening vs sunny)
  //  - 홈: evening 트랙 1.00배속 · 로우패스 12000Hz(맑고 깔끔, 2800~3600Hz 먹먹한 컷 금지) · 인게임보다 살짝 낮은 볼륨
  //  - 인게임: 계절×시간대×날씨 프로파일 (낮/아침 sunny 16kHz, 노을/야간 evening 13kHz/9kHz — 모두 1.00배속)
  var LOBBY_MP3 = { track: 'evening', rate: 1.00, lowpassHz: 12000, highShelfDb: -1.0, lowShelfDb: 0.8, reverbWet: 0.06, volume: 0.70 };
  function bgmMp3Profile(season, time, weather, scene) {
    var sc = scene === 'lobby' ? 'lobby' : 'play';
    if (sc === 'lobby') {
      return {
        scene: 'lobby', season: 'calm', time: 'lobby', weather: 'clear',
        track: LOBBY_MP3.track, trackSrc: MP3_TRACKS[LOBBY_MP3.track],
        playbackRate: LOBBY_MP3.rate, lowpassHz: LOBBY_MP3.lowpassHz,
        highShelfDb: LOBBY_MP3.highShelfDb, lowShelfDb: LOBBY_MP3.lowShelfDb,
        reverbWet: LOBBY_MP3.reverbWet, volume: LOBBY_MP3.volume,
        ambience: [], layers: ['mp3:' + LOBBY_MP3.track]
      };
    }
    var se = SEASON_MP3[season] ? season : 'spring';
    var ti = TIME_MP3[time] ? time : 'day';
    var we = normalizeWeather(weather);
    var S = SEASON_MP3[se], T = TIME_MP3[ti], W = WEATHER_MP3[we];
    // v2.1.1: 재생속도는 항상 1.00 고정(허용 0.98~1.00) — 배경음이 늘어지거나 피치가 내려가지 않게
    var rate = clamp(T.rate * S.rate, 0.98, 1.00);
    // v2.1.1: 로우패스 컷은 최소 8000Hz — 2800~3600Hz 컷으로 먹먹하게 만들지 않는다
    var lowpassHz = clamp(Math.round(T.lowpassHz * W.lpMul * S.lpMul), 8000, 18000);
    var highShelfDb = clamp(((T.highDb + S.highAdd) * W.highMul) + W.highAdd, -9, 6);
    var lowShelfDb = clamp(T.lowDb + S.lowAdd + W.lowAdd, -3, 5);
    var reverb = clamp((T.reverb + S.reverbAdd) * W.reverbMul, 0, 0.36);
    var volume = clamp(T.volume * W.volMul, 0.6, 0.95);
    var layers = {};
    function addLayer(id, g) { if (!id || !(g > 0)) return; layers[id] = Math.max(layers[id] || 0, g); }
    addLayer(S.layer, S.layerGain);
    addLayer(T.layer, T.layerGain);
    addLayer(W.layer, W.layerGain);
    var ambience = AMBIENCE_ENABLED ? Object.keys(layers).map(function (id) { return { id: id, gain: Math.round(layers[id] * 1000) / 1000 }; }) : [];
    return {
      scene: 'play', season: se, time: ti, weather: we,
      track: T.track, trackSrc: MP3_TRACKS[T.track],
      playbackRate: Math.round(rate * 1000) / 1000,
      lowpassHz: lowpassHz, highShelfDb: Math.round(highShelfDb * 100) / 100, lowShelfDb: Math.round(lowShelfDb * 100) / 100,
      reverbWet: Math.round(reverb * 1000) / 1000, volume: Math.round(volume * 1000) / 1000,
      ambience: ambience,
      layers: ['mp3:' + T.track].concat(ambience.map(function (a) { return a.id; }))
    };
  }
  function sameMp3Profile(a, b) {
    if (!a || !b) return false;
    if ((a.scene || 'play') !== (b.scene || 'play')) return false;
    if (a.season !== b.season || a.time !== b.time || a.weather !== b.weather || a.track !== b.track) return false;
    if (Math.abs(a.playbackRate - b.playbackRate) > 1e-3 || a.lowpassHz !== b.lowpassHz) return false;
    if (Math.abs(a.highShelfDb - b.highShelfDb) > 1e-3 || Math.abs(a.lowShelfDb - b.lowShelfDb) > 1e-3) return false;
    if (Math.abs(a.reverbWet - b.reverbWet) > 1e-3 || Math.abs(a.volume - b.volume) > 1e-3) return false;
    if (a.ambience.length !== b.ambience.length) return false;
    for (var i = 0; i < a.ambience.length; i++) {
      if (a.ambience[i].id !== b.ambience[i].id || Math.abs(a.ambience[i].gain - b.ambience[i].gain) > 1e-3) return false;
    }
    return true;
  }

  /* ---------- Web Audio 런타임 ---------- */
  var MP3_GAIN_SCALE = 0.42;   // 전체 배경음량(은은하게)
  var A = {
    ctx: null, master: null, sfxBus: null, bgmBus: null, bgmFilter: null,
    sfxOn: true, bgmOn: true,
    bgPaused: false, bgmWasRunning: false,   // v2.1.1: 홈버튼·백그라운드 정지 상태
    weather: 'clear',
    bgm: { timer: 0, profile: null, mp3Profile: null, step: 0, fadeTimer: 0, running: false, season: 'spring', time: 'day', mode: 'idle', scene: 'lobby' },
    mp3: {
      buffer: {}, loading: {}, loaded: {}, failed: {}, mode: 'idle',
      src: null, srcTrack: null, gain: null, low: null, high: null, lowshelf: null, dry: null, conv: null, wet: null, chainReady: false,
      playing: false, startedAt: 0
    },
    amb: { ready: false, bus: null, gains: {}, nodes: {}, noiseBuf: null, timer: 0, active: false, nextBird: 0, nextChime: 0, activeLayers: [] }
  };

  function ensure() {
    if (A.ctx) {
      if (A.ctx.state === 'suspended' && A.ctx.resume) { try { A.ctx.resume(); } catch (e) {} }
      return A.ctx;
    }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      A.ctx = new AC();
      A.master = A.ctx.createGain(); A.master.gain.value = 1; A.master.connect(A.ctx.destination);
      A.sfxBus = A.ctx.createGain(); A.sfxBus.gain.value = 1; A.sfxBus.connect(A.master);
      A.bgmFilter = A.ctx.createBiquadFilter(); A.bgmFilter.type = 'lowpass'; A.bgmFilter.frequency.value = 2200; A.bgmFilter.Q.value = 0.5;
      A.bgmBus = A.ctx.createGain(); A.bgmBus.gain.value = 0;
      A.bgmFilter.connect(A.bgmBus); A.bgmBus.connect(A.master);
    } catch (e) { A.ctx = null; return null; }
    if (A.ctx.state === 'suspended' && A.ctx.resume) { try { A.ctx.resume(); } catch (e) {} }
    return A.ctx;
  }

  function tone(ctx, bus, spec) {
    try {
      var t0 = ctx.currentTime + (spec.delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = spec.type || 'sine';
      o.frequency.setValueAtTime(Math.max(30, spec.freq), t0);
      if (spec.toFreq && spec.toFreq !== spec.freq) {
        if (o.frequency.exponentialRampToValueAtTime) o.frequency.exponentialRampToValueAtTime(Math.max(30, spec.toFreq), t0 + spec.dur);
      }
      var peak = Math.max(0.0002, spec.gain || 0.1);
      var atk = Math.min(0.02, spec.dur * 0.25);   // 아주 부드러운 어택
      g.gain.setValueAtTime(0.0001, t0);
      if (g.gain.exponentialRampToValueAtTime) {
        g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.dur);
      } else { g.gain.value = peak; }
      o.connect(g); g.connect(bus || A.sfxBus);
      o.start(t0); o.stop(t0 + spec.dur + 0.03);
    } catch (e) {}
  }

  function noise(ctx, bus, spec) {
    try {
      var t0 = ctx.currentTime + (spec.delay || 0);
      var dur = Math.max(0.01, spec.dur || 0.06);
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        var env = Math.pow(1 - i / len, spec.fade ? 1.2 : 2.2);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      var src = ctx.createBufferSource(); src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = spec.filter || 'lowpass';
      f.frequency.value = spec.freq || 700;
      f.Q.value = spec.q == null ? 1 : spec.q;
      var g = ctx.createGain(); g.gain.value = spec.gain || 0.08;
      src.connect(f); f.connect(g); g.connect(bus || A.sfxBus);
      src.start(t0);
    } catch (e) {}
  }

  function playRecipe(recipe, bus) {
    var ctx = ensure(); if (!ctx || !recipe) return;
    (recipe.tones || []).forEach(function (t) { tone(ctx, bus, t); });
    if (recipe.noise) noise(ctx, bus, recipe.noise);
  }

  function sfxAllowed() { return A.sfxOn; }

  /* ---------- v1.3: MP3 BGM 체인 ---------- */
  function makeImpulse(ctx, seconds, decay) {
    // 간단한 잔향 임펄스 (노이즈 감쇠) — 노을/밤의 아늑한 공간감
    var rate = ctx.sampleRate, len = Math.max(1, Math.floor(rate * seconds));
    var buf = ctx.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        var t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < rate * 0.01 ? 0.15 : 1);
      }
    }
    return buf;
  }
  function ensureMp3Chain(ctx) {
    if (A.mp3.chainReady || !ctx) return;
    try {
      A.mp3.gain = ctx.createGain(); A.mp3.gain.gain.value = 0.0001;
      A.mp3.low = ctx.createBiquadFilter(); A.mp3.low.type = 'lowpass'; A.mp3.low.frequency.value = 16000; A.mp3.low.Q.value = 0.45;
      A.mp3.high = ctx.createBiquadFilter(); A.mp3.high.type = 'highshelf'; A.mp3.high.frequency.value = 3200; A.mp3.high.gain.value = 1;
      A.mp3.lowshelf = ctx.createBiquadFilter(); A.mp3.lowshelf.type = 'lowshelf'; A.mp3.lowshelf.frequency.value = 220; A.mp3.lowshelf.gain.value = 0;
      A.mp3.dry = ctx.createGain(); A.mp3.dry.gain.value = 1;
      A.mp3.wet = ctx.createGain(); A.mp3.wet.gain.value = 0;
      A.mp3.gain.connect(A.mp3.low); A.mp3.low.connect(A.mp3.high); A.mp3.high.connect(A.mp3.lowshelf);
      A.mp3.lowshelf.connect(A.mp3.dry); A.mp3.dry.connect(A.bgmBus);
      A.mp3.lowshelf.connect(A.mp3.wet); A.mp3.wet.connect(A.bgmBus);
      if (ctx.createConvolver) {
        try {
          A.mp3.conv = ctx.createConvolver();
          A.mp3.conv.buffer = makeImpulse(ctx, 1.9, 2.6);
          // wet 경로: lowshelf → convolver → wet → bgmBus
          try { A.mp3.lowshelf.disconnect(A.mp3.wet); } catch (e1) {}
          A.mp3.lowshelf.connect(A.mp3.conv); A.mp3.conv.connect(A.mp3.wet); A.mp3.wet.connect(A.bgmBus);
        } catch (e2) { try { A.mp3.lowshelf.connect(A.mp3.wet); } catch (e3) {} }
      }
      A.mp3.chainReady = true;
    } catch (e) { A.mp3.chainReady = false; }
  }
  function setParam(param, value, now, tau) {
    if (!param) return;
    try {
      if (param.setTargetAtTime) param.setTargetAtTime(value, now, tau || 0.12);
      else param.value = value;
    } catch (e) { try { param.value = value; } catch (e2) {} }
  }
  function setNow(param, value) {
    if (!param) return;
    try { param.value = value; } catch (e) {}
  }

  // file:// 로 단일 HTML을 직접 연 경우(오프라인 브라우저) fetch가 막혀 콘솔 오류가 나므로,
  // http(s) 환경(Capacitor APK · 로컬 서버 · 웹호스팅)에서만 MP3를 불러오고 file://는 절차형 BGM으로 폴백한다.
  function mp3Allowed() {
    try { return !(global.location && global.location.protocol === 'file:'); } catch (e) { return true; }
  }
  function loadMp3(track) {
    var ctx = ensure();
    if (!ctx) return Promise.reject(new Error('no-audio-context'));
    if (!mp3Allowed()) return Promise.reject(new Error('file-protocol-synth-fallback'));
    if (A.mp3.buffer[track]) return Promise.resolve(A.mp3.buffer[track]);
    if (A.mp3.loading[track]) return A.mp3.loading[track];
    var url = MP3_TRACKS[track];
    var p;
    try {
      if (typeof fetch !== 'function') throw new Error('no-fetch');
      p = fetch(url, { cache: 'force-cache' }).then(function (res) {
        if (!res || !res.ok) throw new Error('http ' + (res && res.status));
        return res.arrayBuffer();
      }).then(function (ab) {
        return new Promise(function (resolve, reject) {
          var settled = false;
          function ok(b) { if (!settled) { settled = true; resolve(b); } }
          function bad(e) { if (!settled) { settled = true; reject(e || new Error('decode-failed')); } }
          try {
            var ret = ctx.decodeAudioData(ab, ok, bad);
            if (ret && typeof ret.then === 'function') ret.then(ok, bad);
          } catch (e) { bad(e); }
        });
      }).then(function (buf) {
        A.mp3.buffer[track] = buf; A.mp3.loaded[track] = true;
        delete A.mp3.loading[track];
        return buf;
      });
    } catch (e) {
      p = Promise.reject(e);
    }
    p = p.catch(function (err) {
      A.mp3.failed[track] = String((err && err.message) || err || 'load-failed');
      delete A.mp3.loading[track];
      throw err;
    });
    A.mp3.loading[track] = p;
    return p;
  }
  function preload() {
    var ctx = ensure();
    if (!ctx) return Promise.resolve({ loaded: {}, failed: {} });
    var ps = ['sunny', 'evening'].map(function (t) { return loadMp3(t).catch(function () { return null; }); });
    return Promise.all(ps).then(function () { return { loaded: Object.keys(A.mp3.loaded), failed: A.mp3.failed }; });
  }

  function stopMp3Source() {
    if (A.mp3.src) {
      try { A.mp3.src.stop(); } catch (e) {}
      try { A.mp3.src.disconnect(); } catch (e2) {}
      A.mp3.src = null;
    }
    A.mp3.playing = false;
  }
  function applyMp3Chain(pr) {
    var ctx = A.ctx; if (!ctx || !A.mp3.chainReady) return;
    var now = ctx.currentTime;
    setParam(A.mp3.gain.gain, Math.max(0.0002, pr.volume * MP3_GAIN_SCALE), now, 0.18);
    setParam(A.mp3.low.frequency, pr.lowpassHz, now, 0.25);
    setParam(A.mp3.high.gain, pr.highShelfDb, now, 0.25);
    setParam(A.mp3.lowshelf.gain, pr.lowShelfDb, now, 0.25);
    setParam(A.mp3.wet.gain, pr.reverbWet, now, 0.3);
    if (A.mp3.src && A.mp3.playing) {
      try {
        if (A.mp3.src.playbackRate.setTargetAtTime) A.mp3.src.playbackRate.setTargetAtTime(pr.playbackRate, now, 0.25);
        else A.mp3.src.playbackRate.value = pr.playbackRate;
      } catch (e) { try { A.mp3.src.playbackRate.value = pr.playbackRate; } catch (e2) {} }
    }
  }
  function startMp3Source(pr) {
    var ctx = ensure(); if (!ctx) return false;
    ensureMp3Chain(ctx);
    var buf = A.mp3.buffer[pr.track];
    if (!buf || !A.mp3.chainReady) return false;
    stopMp3Source();
    try {
      var src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      try { src.playbackRate.value = pr.playbackRate; } catch (e) {}
      src.connect(A.mp3.gain);
      src.start(0);
      A.mp3.src = src; A.mp3.srcTrack = pr.track; A.mp3.playing = true; A.mp3.startedAt = Date.now();
      A.mp3.mode = 'mp3';
      return true;
    } catch (e) { A.mp3.playing = false; return false; }
  }
  function startMp3Flow(pr) {
    var ctx = ensure(); if (!ctx) return;
    if (!mp3Allowed()) { enableSynthFallback(); return; }
    ensureMp3Chain(ctx);
    if (A.mp3.buffer[pr.track]) {
      A.mp3.mode = 'mp3';
      startMp3Source(pr);
      applyMp3Chain(pr);
      return;
    }
    if (A.mp3.failed[pr.track] && !A.mp3.loading[pr.track]) {
      // 이미 실패한 트랙 → 절차형 BGM으로 안전 폴백
      enableSynthFallback();
      return;
    }
    A.mp3.mode = 'mp3';
    // 아직 디코드 전: 로드 완료되면 현재 프로파일과 같을 때만 재생 시작
    loadMp3(pr.track).then(function () {
      if (!A.bgm.running || !A.bgmOn || !A.bgm.mp3Profile) return;
      var cur = A.bgm.mp3Profile;
      if (cur.track !== pr.track) return;   // 이미 다른 트랙으로 바뀜
      startMp3Source(cur);
      applyMp3Chain(cur);
    }).catch(function () {
      // MP3 실패 → 절차형 BGM으로 안전 폴백
      enableSynthFallback();
    });
  }
  function enableSynthFallback() {
    if (!A.bgm.running || !A.bgmOn) return;
    A.mp3.mode = 'synth'; A.bgm.mode = 'synth';
    stopMp3Source();
    var ctx = A.ctx; if (!ctx || !A.bgmFilter) return;
    try { A.bgmFilter.frequency.value = A.bgm.profile ? A.bgm.profile.filterHz : 2200; } catch (e) {}
    fadeBgmTo(A.bgm.profile ? Math.min(1, A.bgm.profile.gain / 0.065 * 0.85) : 0.85, 400);
    bgmStep();
  }

  /* ---------- v1.3: 자연 환경음 레이어 (절차 합성 — 아주 은은하게) ---------- */
  function ensureAmb() {
    var ctx = A.ctx; if (!ctx) return false;
    if (!AMBIENCE_ENABLED) return false;   // v1.3.1: 합성 자연음 레이어 완전 OFF
    if (A.amb.ready) return true;
    try {
      A.amb.bus = ctx.createGain(); A.amb.bus.gain.value = 1; A.amb.bus.connect(A.bgmBus);
      var rate = ctx.sampleRate, len = Math.floor(rate * 2.0);
      var buf = ctx.createBuffer(1, len, rate);
      var d = buf.getChannelData(0);
      // 부드러운 핑크빛 노이즈 (간단한 저역 강조 필터)
      var last = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        last = last * 0.86 + white * 0.14;
        d[i] = last * 1.8 + white * 0.25;
      }
      A.amb.noiseBuf = buf;
      A.amb.ready = true;
      return true;
    } catch (e) { A.amb.ready = false; return false; }
  }
  function makeLoopNoise(ctx) {
    var src = ctx.createBufferSource(); src.buffer = A.amb.noiseBuf; src.loop = true;
    return src;
  }
  function ambNode(id) {
    if (A.amb.nodes[id]) return A.amb.nodes[id];
    var ctx = A.ctx; if (!ctx || !A.amb.ready) return null;
    try {
      if (id === 'wind') {
        // 바람결: 노이즈 → 로우패스(느린 LFO 스윕) → 트레몰로 → 출력
        var src = makeLoopNoise(ctx);
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 460; f.Q.value = 0.6;
        var amp = ctx.createGain(); amp.gain.value = 0.72;
        var out = ctx.createGain(); out.gain.value = 0.0001;
        src.connect(f); f.connect(amp); amp.connect(out); out.connect(A.amb.bus);
        var lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.11;
        var lfoG = ctx.createGain(); lfoG.gain.value = 210;
        lfo.connect(lfoG); lfoG.connect(f.frequency); lfo.start();
        var lfo2 = ctx.createOscillator(); lfo2.type = 'sine'; lfo2.frequency.value = 0.23;
        var lfo2G = ctx.createGain(); lfo2G.gain.value = 0.28;
        lfo2.connect(lfo2G); lfo2G.connect(amp.gain); lfo2.start();
        src.start();
        A.amb.nodes[id] = { out: out, src: src };
        return A.amb.nodes[id];
      }
      if (id === 'rain') {
        // 부드러운 빗소리: 노이즈 → 하이패스 420 → 로우패스 3600 → 출력
        var rs = makeLoopNoise(ctx);
        var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420; hp.Q.value = 0.5;
        var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.5;
        var rout = ctx.createGain(); rout.gain.value = 0.0001;
        var ramp = ctx.createGain(); ramp.gain.value = 0.9;
        rs.connect(hp); hp.connect(lp); lp.connect(ramp); ramp.connect(rout); rout.connect(A.amb.bus);
        var rlfo = ctx.createOscillator(); rlfo.type = 'sine'; rlfo.frequency.value = 0.17;
        var rlfoG = ctx.createGain(); rlfoG.gain.value = 0.08;
        rlfo.connect(rlfoG); rlfoG.connect(ramp.gain); rlfo.start();
        rs.start();
        A.amb.nodes[id] = { out: rout, src: rs };
        return A.amb.nodes[id];
      }
      if (id === 'leaves') {
        // 낙엽 바람: 노이즈 → 밴드패스 950(Q 0.8, LFO 스윕) → 출력
        var ls = makeLoopNoise(ctx);
        var bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 950; bf.Q.value = 0.75;
        var lamp = ctx.createGain(); lamp.gain.value = 0.7;
        var lout = ctx.createGain(); lout.gain.value = 0.0001;
        ls.connect(bf); bf.connect(lamp); lamp.connect(lout); lout.connect(A.amb.bus);
        var llfo = ctx.createOscillator(); llfo.type = 'sine'; llfo.frequency.value = 0.31;
        var llfoG = ctx.createGain(); llfoG.gain.value = 300;
        llfo.connect(llfoG); llfoG.connect(bf.frequency); llfo.start();
        var llfo2 = ctx.createOscillator(); llfo2.type = 'sine'; llfo2.frequency.value = 0.47;
        var llfo2G = ctx.createGain(); llfo2G.gain.value = 0.24;
        llfo2.connect(llfo2G); llfo2G.connect(lamp.gain); llfo2.start();
        ls.start();
        A.amb.nodes[id] = { out: lout, src: ls };
        return A.amb.nodes[id];
      }
      if (id === 'cicada') {
        // 여름 매미 소곤거림: 노이즈 → 밴드패스 5200(Q 2.2) → 빠른 트레몰로(34Hz) → 출력 (아주 작게)
        var cs = makeLoopNoise(ctx);
        var cb = ctx.createBiquadFilter(); cb.type = 'bandpass'; cb.frequency.value = 5200; cb.Q.value = 2.2;
        var camp = ctx.createGain(); camp.gain.value = 0.55;
        var cout = ctx.createGain(); cout.gain.value = 0.0001;
        cs.connect(cb); cb.connect(camp); camp.connect(cout); cout.connect(A.amb.bus);
        var clfo = ctx.createOscillator(); clfo.type = 'sine'; clfo.frequency.value = 34;
        var clfoG = ctx.createGain(); clfoG.gain.value = 0.42;
        clfo.connect(clfoG); clfoG.connect(camp.gain); clfo.start();
        cs.start();
        A.amb.nodes[id] = { out: cout, src: cs };
        return A.amb.nodes[id];
      }
      if (id === 'cricket') {
        // 밤풀벌레: 높은 사인파(3.8kHz) → 26Hz 트레몰로 → 출력 (아주 작게)
        var osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 3850;
        var oamp = ctx.createGain(); oamp.gain.value = 0.5;
        var oout = ctx.createGain(); oout.gain.value = 0.0001;
        osc.connect(oamp); oamp.connect(oout); oout.connect(A.amb.bus);
        var olfo = ctx.createOscillator(); olfo.type = 'sine'; olfo.frequency.value = 26;
        var olfoG = ctx.createGain(); olfoG.gain.value = 0.48;
        olfo.connect(olfoG); olfoG.connect(oamp.gain); olfo.start();
        osc.start();
        A.amb.nodes[id] = { out: oout, osc: osc };
        return A.amb.nodes[id];
      }
    } catch (e) { return null; }
    return null;
  }
  function applyAmbience(pr) {
    var ctx = A.ctx; if (!ctx) return;
    // v1.3.1: 합성 자연음 레이어 OFF — 노이즈 버퍼·오실레이터·스케줄 타이머를 만들지 않고 기존 레이어도 정지
    if (!AMBIENCE_ENABLED) { stopAmbience(); return; }
    if (!ensureAmb()) return;
    var want = {};
    (pr.ambience || []).forEach(function (a) { want[a.id] = a.gain; });
    A.amb.activeLayers = Object.keys(want);
    // 연속 레이어
    ['wind', 'rain', 'leaves', 'cicada', 'cricket'].forEach(function (id) {
      var g = want[id] || 0;
      if (g <= 0 && !A.amb.nodes[id]) return;
      var n = ambNode(id); if (!n) return;
      var now = ctx.currentTime;
      setParam(n.out.gain, g > 0 ? Math.max(0.0002, g) : 0.0001, now, 0.4);
    });
    A.amb.gains = want;
    // 스케줄 레이어(새소리·글로켄슈필)
    if ((want.birds > 0 || want.chime > 0) && !A.amb.timer) {
      var now2 = ctx.currentTime;
      A.amb.nextBird = now2 + 0.8; A.amb.nextChime = now2 + 1.6;
      A.amb.timer = global.setInterval(ambTick, 380);
    }
  }
  function stopAmbience() {
    if (A.amb.timer) { try { global.clearInterval(A.amb.timer); } catch (e) {} A.amb.timer = 0; }
    A.amb.activeLayers = [];
    var ctx = A.ctx; if (!ctx) return;
    try {
      Object.keys(A.amb.nodes).forEach(function (id) {
        var n = A.amb.nodes[id];
        if (n && n.out) setParam(n.out.gain, 0.0001, ctx.currentTime, 0.2);
      });
    } catch (e) {}
  }
  function playBirdChirp(g) {
    if (!AMBIENCE_ENABLED) return;
    var ctx = A.ctx; if (!ctx) return;
    try {
      var base = 2400 + Math.random() * 1700;
      var n = 2 + Math.floor(Math.random() * 3);
      for (var i = 0; i < n; i++) {
        var t0 = ctx.currentTime + i * (0.085 + Math.random() * 0.05);
        var o = ctx.createOscillator(), gg = ctx.createGain();
        o.type = 'sine';
        var f0 = base * (0.92 + Math.random() * 0.2);
        o.frequency.setValueAtTime(f0, t0);
        try { o.frequency.exponentialRampToValueAtTime(f0 * (1.18 + Math.random() * 0.25), t0 + 0.07); } catch (e1) {}
        var peak = Math.max(0.0004, g * 0.55);
        gg.gain.setValueAtTime(0.0001, t0);
        try { gg.gain.exponentialRampToValueAtTime(peak, t0 + 0.012); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09); } catch (e2) {}
        o.connect(gg); gg.connect(A.amb.bus);
        o.start(t0); o.stop(t0 + 0.12);
      }
    } catch (e) {}
  }
  function playChime(g) {
    if (!AMBIENCE_ENABLED) return;
    var ctx = A.ctx; if (!ctx) return;
    try {
      var notes = [1567.98, 2093.00, 2637.02, 2349.32, 1975.53];
      var f = notes[Math.floor(Math.random() * notes.length)];
      var t0 = ctx.currentTime;
      var o = ctx.createOscillator(), o2 = ctx.createOscillator(), gg = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      o2.type = 'sine'; o2.frequency.value = f * 2.01;
      var peak = Math.max(0.0004, g * 0.5);
      gg.gain.setValueAtTime(0.0001, t0);
      try { gg.gain.exponentialRampToValueAtTime(peak, t0 + 0.015); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5); } catch (e1) {}
      var g2 = ctx.createGain(); g2.gain.value = 0.25;
      o.connect(gg); o2.connect(g2); g2.connect(gg); gg.connect(A.amb.bus);
      o.start(t0); o.stop(t0 + 1.6); o2.start(t0); o2.stop(t0 + 1.6);
    } catch (e) {}
  }
  function ambTick() {
    if (!AMBIENCE_ENABLED) return;
    var ctx = A.ctx; if (!ctx || !A.bgmOn || !A.bgm.running) return;
    var now = ctx.currentTime, g = A.amb.gains || {};
    if (g.birds > 0 && now >= A.amb.nextBird) {
      playBirdChirp(g.birds);
      A.amb.nextBird = now + 1.7 + Math.random() * 3.4;
    }
    if (g.chime > 0 && now >= A.amb.nextChime) {
      playChime(g.chime);
      A.amb.nextChime = now + 2.6 + Math.random() * 4.0;
    }
  }

  /* ---------- 절차형 BGM 스케줄러 (MP3 폴백 전용 — v1.2 유지) ---------- */
  function stopBgmTimer() {
    if (A.bgm.timer) { try { global.clearTimeout(A.bgm.timer); } catch (e) {} A.bgm.timer = 0; }
    if (A.bgm.fadeTimer) { try { global.clearTimeout(A.bgm.fadeTimer); } catch (e) {} A.bgm.fadeTimer = 0; }
  }
  function bgmStep() {
    if (!A.bgm.running || !A.bgm.profile || A.bgm.mode !== 'synth') return;
    var ctx = A.ctx;
    if (ctx && A.bgmOn) {
      var pr = A.bgm.profile;
      var n = bgmNotes(pr, A.bgm.step);
      var g = pr.gain / 0.065;
      tone(ctx, A.bgmFilter, { freq: n.mel, toFreq: n.mel, dur: Math.min(2.4, pr.tempo / 1000 * 0.9), type: pr.wave, gain: 0.055 * g, delay: 0 });
      if (A.bgm.step % 2 === 0) tone(ctx, A.bgmFilter, { freq: n.bass, toFreq: n.bass, dur: 2.2, type: 'sine', gain: 0.05 * g, delay: 0.05 });
      if (pr.season === 'winter' || pr.season === 'spring') {
        if (A.bgm.step % 4 === 1) tone(ctx, A.bgmFilter, { freq: n.mel * 2, toFreq: n.mel * 2, dur: 1.1, type: 'sine', gain: 0.022 * g, delay: 0.3 });
      }
      // v1.3.1: 절차형 폴백에서도 밤풀벌레(귀뚜라미) 합성음 제거 — 멜로디·베이스만 재생
    }
    A.bgm.step++;
    if (A.bgm.running) {
      var ms = (A.bgm.profile && A.bgm.profile.tempo) || 2600;
      A.bgm.timer = global.setTimeout(bgmStep, ms);
    }
  }
  function fadeBgmTo(target, ms, done) {
    var ctx = A.ctx; if (!ctx || !A.bgmBus || !A.bgmBus.gain) { if (done) done(); return; }
    try {
      var t = ctx.currentTime;
      var g = A.bgmBus.gain;
      if (g.cancelScheduledValues) g.cancelScheduledValues(t);
      if (g.setValueAtTime) g.setValueAtTime(g.value == null ? 0 : g.value, t);
      if (g.linearRampToValueAtTime) g.linearRampToValueAtTime(target, t + ms / 1000);
      else g.value = target;
    } catch (e) {}
    if (done) A.bgm.fadeTimer = global.setTimeout(done, ms + 20);
  }

  function currentMp3Profile() { return bgmMp3Profile(A.bgm.season, A.bgm.time, A.weather, A.bgm.scene); }

  // 계절/시간대 설정 + ON/OFF (+ v1.3: 날씨, + v2.1: scene 'lobby'|'play'). ON이면 부드럽게 전환.
  function setBgm(season, time, on, weather, scene) {
    var pr = bgmProfile(season || 'spring', time || 'day');
    A.bgm.season = pr.season; A.bgm.time = pr.time;
    if (scene !== undefined && scene !== null) A.bgm.scene = scene === 'lobby' ? 'lobby' : 'play';
    if (weather !== undefined && weather !== null) A.weather = normalizeWeather(weather);
    var mpr = currentMp3Profile();
    A.bgmOn = !!on;
    if (!A.bgmOn) {
      stopBgmTimer(); stopAmbience();
      A.bgm.running = false; A.bgm.mode = 'idle';
      stopMp3Source();
      if (A.ctx) fadeBgmTo(0, 300);
      return pr;
    }
    // v2.1.1: 백그라운드/홈 상태에서는 프로파일만 기억하고 소리를 켜지 않는다 (복귀 때 resumeFromBackground가 재생)
    if (A.bgPaused) { A.bgm.mp3Profile = mpr; A.bgm.appliedMp3 = null; A.bgm.running = false; return pr; }
    var ctx = ensure();
    if (!ctx) return pr;
    A.bgm.profile = pr; A.bgm.mp3Profile = mpr;
    if (A.bgm.running && A.mp3.mode === 'mp3' && A.mp3.playing && sameMp3Profile(A.bgm.appliedMp3, mpr)) {
      return pr;   // 같은 프로파일이면 계속 재생
    }
    stopBgmTimer();
    A.bgm.running = true;
    A.bgm.appliedMp3 = mpr;
    fadeBgmTo(0, 130, function () {
      if (!A.bgm.running || !A.bgmOn) return;
      var cur = A.bgm.mp3Profile || currentMp3Profile();
      startMp3Flow(cur);
      applyAmbience(cur);
      fadeBgmTo(1, 420);
    });
    return pr;
  }
  function setWeather(weather) {
    A.weather = normalizeWeather(weather);
    if (!A.bgmOn || !A.bgm.running || !A.ctx || A.bgPaused) return currentMp3Profile();
    var mpr = currentMp3Profile();
    if (A.bgm.mode === 'mp3' && A.mp3.mode === 'mp3' && sameMp3Profile(A.bgm.appliedMp3, mpr)) return mpr;
    A.bgm.mp3Profile = mpr; A.bgm.appliedMp3 = mpr;
    if (A.mp3.playing && A.mp3.srcTrack === mpr.track) {
      // 트랙은 그대로 두고 톤·필터·환경음만 바꾼다
      applyMp3Chain(mpr);
      applyAmbience(mpr);
    } else {
      startMp3Flow(mpr);
      applyAmbience(mpr);
    }
    return mpr;
  }
  // v2.1: 홈(로비·메뉴·대기실) ↔ 인게임 라운딩 BGM 장면 전환 — 부드러운 크로스페이드
  function setScene(scene) {
    var sc = scene === 'play' ? 'play' : 'lobby';
    if (A.bgm.scene === sc) return currentMp3Profile();
    A.bgm.scene = sc;
    var mpr = currentMp3Profile();
    if (!A.bgmOn || !A.bgm.running || !A.ctx || A.bgPaused) { A.bgm.mp3Profile = mpr; A.bgm.appliedMp3 = mpr; if (A.bgPaused) A.bgm.appliedMp3 = null; return mpr; }
    A.bgm.mp3Profile = mpr; A.bgm.appliedMp3 = mpr;
    if (A.mp3.playing && A.mp3.mode === 'mp3' && A.mp3.srcTrack === mpr.track) {
      // 같은 트랙이면 재시작 없이 속도·로우패스·볼륨을 부드럽게 글라이드(크로스페이드)
      applyMp3Chain(mpr);
      applyAmbience(mpr);
      return mpr;
    }
    fadeBgmTo(0, 140, function () {
      if (!A.bgm.running || !A.bgmOn) return;
      var cur = A.bgm.mp3Profile || currentMp3Profile();
      startMp3Flow(cur);
      applyAmbience(cur);
      fadeBgmTo(1, 460);
    });
    return mpr;
  }
  function stopBgm() {
    stopBgmTimer(); stopAmbience();
    A.bgm.running = false; A.bgm.mode = 'idle';
    stopMp3Source();
    if (A.ctx) fadeBgmTo(0, 250);
  }

  /* ---------- v2.1.1: 홈버튼·백그라운드 전환 시 BGM 즉시 완전 정지 ---------- */
  // - 재생 중이던 MP3 BufferSource를 즉시 stop() → 스피커로 나가던 소리 차단
  // - AudioContext.suspend() → 오디오 스레드 정지(효과음·배경음 모두 무음)
  // - bgmOn(사용자 설정)은 그대로 보존 → foreground 복귀(resumeFromBackground) 시에만 이어서 재생
  function pauseForBackground() {
    if (A.bgPaused) return { paused: true, wasRunning: !!A.bgmWasRunning, already: true };
    A.bgPaused = true;
    A.bgmWasRunning = !!(A.bgm.running && A.bgmOn);
    stopBgmTimer(); stopAmbience();
    if (A.amb.timer) { try { global.clearInterval(A.amb.timer); } catch (e0) {} A.amb.timer = 0; }
    stopMp3Source();
    A.mp3.mode = 'idle';
    A.bgm.running = false; A.bgm.mode = 'idle';
    try {
      if (A.ctx && A.ctx.state === 'running' && typeof A.ctx.suspend === 'function') {
        var sp = A.ctx.suspend();
        if (sp && typeof sp.catch === 'function') sp.catch(function () {});
      }
    } catch (e) {}
    // HTMLAudioElement 방식(있다면)도 즉시 일시정지
    try { if (A.mp3.el && typeof A.mp3.el.pause === 'function') A.mp3.el.pause(); } catch (e2) {}
    return { paused: true, wasRunning: !!A.bgmWasRunning, ctxState: A.ctx ? A.ctx.state : null };
  }
  function resumeFromBackground() {
    if (!A.bgPaused) return { resumed: false, already: true };
    A.bgPaused = false;
    try {
      if (A.ctx && typeof A.ctx.resume === 'function') {
        var rp = A.ctx.resume();
        if (rp && typeof rp.catch === 'function') rp.catch(function () {});
      }
    } catch (e) {}
    if (A.bgmOn) {
      // 사용자가 BGM ON 이었으면 자연스럽게 재개 (bgPaused 해제 후 setBgm이 실제 재생 시작)
      A.bgm.running = false; A.bgm.appliedMp3 = null; A.bgm.mode = 'idle';
      setBgm(A.bgm.season, A.bgm.time, true, A.weather, A.bgm.scene);
    }
    return { resumed: true, bgmOn: A.bgmOn, ctxState: A.ctx ? A.ctx.state : null };
  }
  function setEnabled(sfxOn, bgmOn) {
    A.sfxOn = !!sfxOn; A.bgmOn = !!bgmOn;
    if (!A.bgmOn) { stopBgmTimer(); stopAmbience(); A.bgm.running = false; A.bgm.mode = 'idle'; stopMp3Source(); if (A.ctx) fadeBgmTo(0, 250); }
    else if (!A.bgm.running && A.ctx && !A.bgPaused) setBgm(A.bgm.season, A.bgm.time, true, A.weather, A.bgm.scene);
  }
  function unlock(season, time, scene) {
    ensure();
    if (season) { A.bgm.season = season; }
    if (time) { A.bgm.time = time; }
    if (scene) { A.bgm.scene = scene === 'play' ? 'play' : 'lobby'; }
    if (A.bgmOn && !A.bgm.running) setBgm(A.bgm.season, A.bgm.time, true);
  }

  /* ---------- 공개 API ---------- */
  var PG_AUDIO = {
    ensure: ensure,
    sfxRecipe: sfxRecipe,
    bgmProfile: bgmProfile,
    bgmNotes: bgmNotes,
    bgmMp3Profile: bgmMp3Profile,
    mp3Profile: bgmMp3Profile,
    weatherFromWind: weatherFromWind,
    preload: preload,
    loadMp3: loadMp3,
    playRecipe: function (kind, power) { if (!sfxAllowed()) return; playRecipe(sfxRecipe(kind, power)); },
    click: function () { this.playRecipe('click'); },
    hit: function (power) { this.playRecipe('hit', power); this.roll(power); },
    putt: function () { this.playRecipe('putt', 0.35); this.roll(0.25, 0.25); },
    roll: function (power, scale) {
      if (!sfxAllowed()) return;
      var ctx = ensure(); if (!ctx) return;
      var r = sfxRecipe('roll');
      if (scale != null) r.noise.gain *= Math.max(0.2, scale);
      noise(ctx, A.sfxBus, r.noise);
    },
    cupIn: function () { this.playRecipe('cupIn'); },
    penalty: function () { this.playRecipe('penalty'); },
    cheer: function () { this.playRecipe('cheer'); },
    match: function () { this.playRecipe('match'); },
    holeOut: function (key) {
      var seq = (key === 'holeinone' || key === 'eagle') ? [523, 659, 784, 1047, 1319]
        : key === 'birdie' ? [523, 659, 784, 1047] : key === 'par' ? [523, 659, 784] : [392, 330];
      if (!sfxAllowed()) return;
      var ctx = ensure(); if (!ctx) return;
      seq.forEach(function (f, i) { tone(ctx, A.sfxBus, { freq: f, toFreq: f, dur: 0.2, type: 'sine', gain: 0.085, delay: i * 0.09 }); });
      if (key === 'holeinone' || key === 'eagle') noise(ctx, A.sfxBus, { dur: 0.45, gain: 0.06, filter: 'lowpass', freq: 1800, q: 0.6, fade: true, delay: 0.45 });
    },
    setBgm: setBgm,
    setWeather: setWeather,
    setScene: setScene,
    LOBBY_MP3: LOBBY_MP3,
    stopBgm: stopBgm,
    pauseForBackground: pauseForBackground,
    resumeFromBackground: resumeFromBackground,
    setEnabled: setEnabled,
    unlock: unlock,
    state: function () {
      var m = A.mp3, ctx = A.ctx;
      return {
        hasCtx: !!ctx, ctxState: ctx ? ctx.state : null,
        bgPaused: !!A.bgPaused, bgmWasRunning: !!A.bgmWasRunning,
        sfxOn: A.sfxOn, bgmOn: A.bgmOn, bgmRunning: A.bgm.running, mode: A.mp3.mode || A.bgm.mode,
        season: A.bgm.season, time: A.bgm.time, weather: A.weather, scene: A.bgm.scene,
        profile: A.bgm.profile, mp3Profile: A.bgm.mp3Profile,
        mp3: {
          loaded: { sunny: !!m.loaded.sunny, evening: !!m.loaded.evening },
          failed: Object.keys(m.failed).length ? Object.assign({}, m.failed) : null,
          playing: !!m.playing, srcTrack: m.srcTrack, mode: m.mode,
          playbackRate: m.src ? +Number(m.src.playbackRate.value).toFixed(3) : null,
          lowpassHz: m.low ? Math.round(m.low.frequency.value) : null,
          highShelfDb: m.high ? +Number(m.high.gain.value).toFixed(2) : null,
          lowShelfDb: m.lowshelf ? +Number(m.lowshelf.gain.value).toFixed(2) : null,
          reverbWet: m.wet ? +Number(m.wet.gain.value).toFixed(3) : null,
          gain: m.gain ? +Number(m.gain.gain.value).toFixed(3) : null,
          ambience: (A.amb.activeLayers || []).slice()
        }
      };
    }
  };

  global.PG_AUDIO = PG_AUDIO;
  if (typeof module !== 'undefined' && module.exports) module.exports = PG_AUDIO;
})(typeof window !== 'undefined' ? window : globalThis);
