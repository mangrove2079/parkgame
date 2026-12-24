/* ============================================================
   파크게임 v1.2 · 오디오 (audio.js)
   - Web Audio API 초경량·오프라인 효과음 + 은은한 계절·시간대 앰비언트 BGM
   - 외부 MP3 없음. 첫 사용자 터치 후 시작(ctx resume).
   - 효과음(sfxOn) · 배경음악(bgmOn)은 설정에서 개별 ON/OFF.
   - 나무 클럽 타격음: 따뜻하고 묵직한 퍼시몬/단풍나무 헤드 "똑!/탁!" (저중역 220~480Hz)
     날카로운 고역(2~6kHz) 화투 찰싹 소리 없음.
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

  /* ---------- 계절 × 시간대 BGM 프로파일 (순수 함수 — 16조합) ---------- */
  // 반환: { root(Hz), scale(반음 배열), tempo(ms), filterHz(lowpass), wave, reverbish(0~1), layers:[...] }
  function bgmProfile(season, time) {
    var S = {
      spring: { root: 392.00, scale: [0, 2, 4, 7, 9], wave: 'sine', tempo: 2600, filterHz: 2400, arp: [0, 2, 4, 2], bass: 98.0, layers: ['breeze', 'chime'] },   // 맑은 펜타토닉 플루트+차임
      summer: { root: 329.63, scale: [0, 2, 4, 5, 7, 9, 11], wave: 'triangle', tempo: 2300, filterHz: 2800, arp: [0, 4, 7, 4], bass: 82.41, layers: ['pad', 'breeze'] }, // 밝은 메이저 패드
      autumn: { root: 261.63, scale: [0, 2, 4, 5, 7, 9], wave: 'triangle', tempo: 3000, filterHz: 1700, arp: [0, 3, 5, 4], bass: 130.81, layers: ['warm', 'leaves'] },   // 따뜻한 어쿠스틱·노을 화음
      winter: { root: 440.00, scale: [0, 2, 4, 7, 11], wave: 'sine', tempo: 3200, filterHz: 2100, arp: [0, 4, 7, 11], bass: 110.0, layers: ['bell', 'snow'] }         // 포근한 오르골/벨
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
    // 한 스텝의 음 2개(베이스 + 아르페지오) — 부드러운 반복
    var sc = profile.scale;
    var semi = sc[(profile.arp[step % profile.arp.length] + (step % 8 >= 4 ? 0 : 0)) % sc.length];
    var mel = profile.root * Math.pow(2, semi / 12);
    var bass = profile.bass * Math.pow(2, (step % 4 === 2 ? 7 : 0) / 12);
    return { mel: mel, bass: bass };
  }

  /* ---------- Web Audio 런타임 ---------- */
  var A = {
    ctx: null, master: null, sfxBus: null, bgmBus: null, bgmFilter: null,
    sfxOn: true, bgmOn: true,
    bgm: { timer: 0, profile: null, step: 0, fadeTimer: 0, running: false, season: 'spring', time: 'day' }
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

  /* ---------- BGM 스케줄러 ---------- */
  function stopBgmTimer() {
    if (A.bgm.timer) { try { global.clearTimeout(A.bgm.timer); } catch (e) {} A.bgm.timer = 0; }
    if (A.bgm.fadeTimer) { try { global.clearTimeout(A.bgm.fadeTimer); } catch (e) {} A.bgm.fadeTimer = 0; }
  }
  function bgmStep() {
    if (!A.bgm.running || !A.bgm.profile) return;
    var ctx = A.ctx;
    if (ctx && A.bgmOn) {
      var pr = A.bgm.profile;
      var n = bgmNotes(pr, A.bgm.step);
      var g = pr.gain / 0.065;
      // 멜로디(아르페지오) 아주 은은하게
      tone(ctx, A.bgmFilter, { freq: n.mel, toFreq: n.mel, dur: Math.min(2.4, pr.tempo / 1000 * 0.9), type: pr.wave, gain: 0.055 * g, delay: 0 });
      // 2스텝마다 부드러운 베이스
      if (A.bgm.step % 2 === 0) tone(ctx, A.bgmFilter, { freq: n.bass, toFreq: n.bass, dur: 2.2, type: 'sine', gain: 0.05 * g, delay: 0.05 });
      // 한 스텝 걸러 아주 작은 반짝임(차임)
      if (pr.season === 'winter' || pr.season === 'spring') {
        if (A.bgm.step % 4 === 1) tone(ctx, A.bgmFilter, { freq: n.mel * 2, toFreq: n.mel * 2, dur: 1.1, type: 'sine', gain: 0.022 * g, delay: 0.3 });
      }
      // 밤풀벌레/바람 레이어 (아주 작게)
      if (pr.layers.indexOf('cricket') >= 0 && A.bgm.step % 4 === 2) {
        tone(ctx, A.bgmFilter, { freq: 1760, toFreq: 1600, dur: 0.18, type: 'sine', gain: 0.008, delay: 0.4 });
      }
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

  // 계절/시간대 설정 + ON/OFF. ON이면 크로스페이드로 부드럽게 전환.
  function setBgm(season, time, on) {
    var pr = bgmProfile(season || 'spring', time || 'day');
    var same = A.bgm.profile && A.bgm.profile.season === pr.season && A.bgm.profile.time === pr.time;
    A.bgm.season = pr.season; A.bgm.time = pr.time;
    A.bgmOn = !!on;
    if (!A.bgmOn) {
      stopBgmTimer();
      A.bgm.running = false;
      if (A.ctx) fadeBgmTo(0, 300);
      return pr;
    }
    var ctx = ensure();
    if (!ctx || !A.bgmFilter) return pr;
    try { A.bgmFilter.frequency.value = pr.filterHz; } catch (e) {}
    if (same && A.bgm.running) return pr;   // 같은 프로파일이면 계속 재생
    // 크로스페이드: 기존 소리를 잠시 줄이고 새 프로파일로 전환
    stopBgmTimer();
    A.bgm.profile = pr; A.bgm.step = 0; A.bgm.running = true;
    fadeBgmTo(0, 220, function () {
      if (!A.bgm.running || !A.bgmOn) return;
      try { A.bgmFilter.frequency.value = A.bgm.profile.filterHz; } catch (e) {}
      fadeBgmTo(A.bgm.profile.gain / 0.065 * 0.85, 500);
      bgmStep();
    });
    return pr;
  }
  function stopBgm() {
    stopBgmTimer(); A.bgm.running = false;
    if (A.ctx) fadeBgmTo(0, 250);
  }
  function setEnabled(sfxOn, bgmOn) {
    A.sfxOn = !!sfxOn; A.bgmOn = !!bgmOn;
    if (!A.bgmOn) { stopBgmTimer(); A.bgm.running = false; if (A.ctx) fadeBgmTo(0, 250); }
    else if (!A.bgm.running && A.ctx) setBgm(A.bgm.season, A.bgm.time, true);
  }
  function unlock(season, time) {
    ensure();
    if (season) { A.bgm.season = season; }
    if (time) { A.bgm.time = time; }
    if (A.bgmOn && !A.bgm.running) setBgm(A.bgm.season, A.bgm.time, true);
  }

  var PG_AUDIO = {
    ensure: ensure,
    sfxRecipe: sfxRecipe,
    bgmProfile: bgmProfile,
    bgmNotes: bgmNotes,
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
      var self = this;
      seq.forEach(function (f, i) { tone(ctx, A.sfxBus, { freq: f, toFreq: f, dur: 0.2, type: 'sine', gain: 0.085, delay: i * 0.09 }); });
      if (key === 'holeinone' || key === 'eagle') noise(ctx, A.sfxBus, { dur: 0.45, gain: 0.06, filter: 'lowpass', freq: 1800, q: 0.6, fade: true, delay: 0.45 });
    },
    setBgm: setBgm,
    stopBgm: stopBgm,
    setEnabled: setEnabled,
    unlock: unlock,
    state: function () {
      return { hasCtx: !!A.ctx, sfxOn: A.sfxOn, bgmOn: A.bgmOn, bgmRunning: A.bgm.running,
        season: A.bgm.season, time: A.bgm.time, profile: A.bgm.profile };
    }
  };

  global.PG_AUDIO = PG_AUDIO;
  if (typeof module !== 'undefined' && module.exports) module.exports = PG_AUDIO;
})(typeof window !== 'undefined' ? window : globalThis);
