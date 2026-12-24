/* ============================================================
   파크게임 · 리얼 파크골프 — 3D 무대 (three-scene.js)
   Three.js r149 · 저폴리 지오메트리
   - 3D 관절 골퍼: 어드레스 → 백스윙(충전 비례) → 임팩트 → 피니시
   - 사계절 × 시간대(아침·낮·노을·야간 조명탑) · 파티클
   - 클럽하우스 · 파라솔&벤치 · 정수기 · 조명탑 · 심판
   - 착지 링 / 롤링 점선 / 공 추적 카메라 / 공 궤적 트레일
   - 미니 프리뷰(내 골퍼 꾸미기 화면) 겸용
   ============================================================ */
(function (global) {
  'use strict';

  var THREE = global.THREE;
  var E = global.PG_ENGINE;
  var D = global.PG_DATA;

  if (!THREE || !E || !D) {
    global.PGScene = { available: false, create: function () { return null; }, createPreview: function () { return null; } };
    return;
  }

  var PI = Math.PI;
  var UP = new THREE.Vector3(0, 1, 0);
  var _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
  var clamp = E.clamp, clamp01 = E.clamp01;

  function C(hex) { return new THREE.Color(hex); }
  function mix(a, b, f) { return new THREE.Color(a).lerp(new THREE.Color(b), f); }

  /* ---------- 사계절 × 시간대 테마 ---------- */
  var SEASON_RGB = {
    spring: {
      fairLight: '#8FD987', fairDark: '#63B96E', rough: '#2E7550', fringe: '#57B168',
      greenLight: '#B8EEA4', greenDark: '#8CD689', sand: '#F2E3BC', ground: '#387C50',
      foliage: ['#F4A9C4', '#F9C6D8', '#7CC57A', '#EFAFC5', '#F7D2DF'], trunk: '#6E4C3A',
      mountainFar: '#8FC19A', mountainNear: '#6AA67F', snow: 0,
      particle: { color: '#FFC4D6', size: 0.34, type: 'petal', fall: 0.85, drift: 0.9 }
    },
    summer: {
      fairLight: '#6FCB6E', fairDark: '#48A856', rough: '#1E6538', fringe: '#379050',
      greenLight: '#95E89B', greenDark: '#6FD07D', sand: '#F5E8C0', ground: '#215F39',
      foliage: ['#2B7A3B', '#3C934C', '#236B33', '#4AA25C'], trunk: '#5E4231',
      mountainFar: '#4C9463', mountainNear: '#357A50', snow: 0,
      particle: { color: '#FFFFFF', size: 0.14, type: 'mote', fall: 0.18, drift: 0.5 }
    },
    autumn: {
      fairLight: '#BCD26F', fairDark: '#94B757', rough: '#6E843A', fringe: '#93A64B',
      greenLight: '#D2E385', greenDark: '#B3CD6C', sand: '#F1E2BC', ground: '#64763A',
      foliage: ['#E0812D', '#D0542F', '#EDBE3D', '#C06A1F', '#D95E33'], trunk: '#66452A',
      mountainFar: '#B79A6A', mountainNear: '#8F7A50', snow: 0,
      particle: { color: '#E38C3E', size: 0.34, type: 'leaf', fall: 1.15, drift: 1.1 }
    },
    winter: {
      fairLight: '#A9D8C3', fairDark: '#86C2AB', rough: '#5E9E8A', fringe: '#86BFA9',
      greenLight: '#D2EFE1', greenDark: '#B2E0CC', sand: '#F2EDDF', ground: '#4F8C7B',
      foliage: ['#3B8A71', '#57A188', '#D8EFE7', '#6DB59C'], trunk: '#5C4A42',
      mountainFar: '#B6CDD9', mountainNear: '#8FB0C2', snow: 1,
      particle: { color: '#FFFFFF', size: 0.30, type: 'snow', fall: 1.5, drift: 0.6 }
    }
  };
  var TIME_RGB = {
    morning: {
      skyTop: '#4F9EDC', skyMid: '#A7D2EE', skyHorizon: '#FFE2BE', fog: '#F4E8D6', sun: '#FFE7BE', sunScale: 1.1,
      hemiSky: '#EAF2FF', hemiGround: '#88A07C', hemiInt: 0.48, sunInt: 0.6,
      sunDir: [-0.55, 0.36, -0.6], tint: '#FFE2B8', tintAmt: 0.08, cloud: '#FFF4E4',
      pole: 0, star: 0, fogNear: 50, fogFar: 540
    },
    day: {
      skyTop: '#2F8FE0', skyMid: '#79C4F2', skyHorizon: '#D6F3F8', fog: '#D4EEF4', sun: '#FFFBE8', sunScale: 1.0,
      hemiSky: '#F4FAFF', hemiGround: '#8CA67E', hemiInt: 0.5, sunInt: 0.74,
      sunDir: [0.42, 0.82, -0.38], tint: '#FFFFFF', tintAmt: 0.0, cloud: '#FFFFFF',
      pole: 0, star: 0, fogNear: 42, fogFar: 560
    },
    sunset: {
      skyTop: '#3A3F8E', skyMid: '#E9725A', skyHorizon: '#FFB765', fog: '#F5B27E', sun: '#FFC06A', sunScale: 1.45,
      hemiSky: '#FFD7B6', hemiGround: '#8A8162', hemiInt: 0.5, sunInt: 0.72,
      sunDir: [-0.85, 0.16, -0.45], tint: '#F7B070', tintAmt: 0.10, cloud: '#FFC28A',
      pole: 0.35, star: 0.15, fogNear: 38, fogFar: 480
    },
    night: {
      skyTop: '#050B1A', skyMid: '#0D1D3A', skyHorizon: '#1F3F64', fog: '#122742', sun: '#D8E6FF', sunScale: 0.85,
      hemiSky: '#5878A8', hemiGround: '#1B3A32', hemiInt: 0.42, sunInt: 0.3,
      sunDir: [-0.4, 0.7, -0.5], tint: '#1B3A58', tintAmt: 0.42, cloud: '#2A425E',
      pole: 1, star: 0.95, fogNear: 32, fogFar: 380
    }
  };

  function makeTheme(season, time) {
    var S = SEASON_RGB[season] || SEASON_RGB.spring;
    var T = TIME_RGB[time] || TIME_RGB.day;
    function col(hex, reduce) {
      var base = C(hex);
      if (T.tintAmt > 0) base.lerp(C(T.tint), reduce ? T.tintAmt * 0.55 : T.tintAmt);
      return base;
    }
    return {
      season: season, time: time, night: time === 'night',
      skyTop: C(T.skyTop), skyMid: C(T.skyMid), skyHorizon: C(T.skyHorizon), fog: C(T.fog), sun: C(T.sun), sunScale: T.sunScale,
      hemiSky: C(T.hemiSky), hemiGround: C(T.hemiGround), hemiInt: T.hemiInt, sunInt: T.sunInt, sunDir: T.sunDir,
      cloud: C(T.cloud), poleGlow: T.pole, star: T.star, fogNear: T.fogNear, fogFar: T.fogFar,
      fairLight: col(S.fairLight), fairDark: col(S.fairDark), rough: col(S.rough), ground: col(S.ground),
      fringe: col(S.fringe), greenLight: col(S.greenLight), greenDark: col(S.greenDark), sand: col(S.sand),
      foliage: S.foliage.map(function (c) { return col(c, true); }), trunk: col(S.trunk, true),
      mountainFar: col(S.mountainFar), mountainNear: col(S.mountainNear), snow: S.snow,
      particle: { color: C(S.particle.color), size: S.particle.size, type: S.particle.type, fall: S.particle.fall, drift: S.particle.drift }
    };
  }

  /* ---------- 스트라이프(모잉) 텍스처 ---------- */
  function newGrassTex(size) {
    var cv = document.createElement('canvas');
    cv.width = size || 512; cv.height = size || 512;
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }
  function hexOfC(c) { return '#' + new THREE.Color(c).getHexString(); }
  // 선명한 2톤 모잉 스트라이프 + 잔디 결 노이즈 (512×512)
  function paintStripedGrass(cv, light, dark, bands, seed) {
    var g = cv.getContext('2d'); var W = cv.width, H = cv.height;
    var rng = E.makeRng(seed || 11);
    var bh = H / bands;
    for (var b = 0; b < bands; b++) {
      g.fillStyle = (b % 2 === 0) ? hexOfC(light) : hexOfC(dark);
      g.fillRect(0, Math.floor(b * bh), W, Math.ceil(bh) + 1);
    }
    // v2.0 선명한 2톤 모잉 셰인 + 잔디 깎은 경계선
    for (var sb2 = 0; sb2 < bands; sb2++) {
      var sy0 = Math.floor(sb2 * bh), sh2 = Math.ceil(bh) + 1;
      var sheen = g.createLinearGradient(0, sy0, W, sy0);
      var tone = sb2 % 2 === 0 ? 'rgba(255,255,215,' : 'rgba(0,42,20,';
      sheen.addColorStop(0, tone + '0.20)'); sheen.addColorStop(0.5, tone + '0.0)'); sheen.addColorStop(1, tone + '0.20)');
      g.fillStyle = sheen; g.fillRect(0, sy0, W, sh2);
      g.fillStyle = 'rgba(0,34,17,0.33)'; g.fillRect(0, sy0, W, 2.5);
    }
    // 결 방향(진행 방향) 잔디 줄기
    for (var i = 0; i < 7000; i++) {
      var x = rng() * W, y = rng() * H;
      var a = 0.05 + rng() * 0.10;
      g.fillStyle = rng() < 0.5 ? 'rgba(255,255,235,' + a.toFixed(3) + ')' : 'rgba(0,48,24,' + a.toFixed(3) + ')';
      var w = 1 + rng() * 1.4, h = 3 + rng() * 7;
      g.fillRect(x, y, w, h);
    }
    // 부드러운 얼룩(잔디 결 변화)
    for (var j = 0; j < 46; j++) {
      var cx = rng() * W, cy = rng() * H, r = 24 + rng() * 60;
      var grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      var col = rng() < 0.5 ? '255,255,210' : '0,70,35';
      grd.addColorStop(0, 'rgba(' + col + ',0.07)'); grd.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = grd; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
  function paintRoughGrass(cv, base, seed) {
    var g = cv.getContext('2d'); var W = cv.width, H = cv.height;
    var rng = E.makeRng(seed || 23);
    g.fillStyle = hexOfC(base); g.fillRect(0, 0, W, H);
    for (var i = 0; i < 9000; i++) {
      var x = rng() * W, y = rng() * H;
      var light = rng() < 0.55;
      g.fillStyle = light ? 'rgba(190,235,150,' + (0.05 + rng() * 0.09).toFixed(3) + ')' : 'rgba(0,36,20,' + (0.06 + rng() * 0.12).toFixed(3) + ')';
      g.fillRect(x, y, 1.6 + rng() * 1.4, 4 + rng() * 8);
    }
    for (var j = 0; j < 40; j++) {
      var cx = rng() * W, cy = rng() * H, r = 20 + rng() * 50;
      var grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      var col = rng() < 0.5 ? '120,180,90' : '0,40,20';
      grd.addColorStop(0, 'rgba(' + col + ',0.08)'); grd.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = grd; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
  function paintSand(cv, base, lip, seed) {
    var g = cv.getContext('2d'); var W = cv.width, H = cv.height;
    var rng = E.makeRng(seed || 37);
    g.fillStyle = hexOfC(base); g.fillRect(0, 0, W, H);
    // 잔물결
    for (var r = 0; r < 26; r++) {
      g.strokeStyle = 'rgba(120,95,55,' + (0.07 + rng() * 0.07).toFixed(3) + ')';
      g.lineWidth = 2 + rng() * 2;
      g.beginPath();
      var yy = rng() * H;
      g.moveTo(0, yy);
      for (var x = 0; x <= W; x += 24) g.lineTo(x, yy + Math.sin(x * 0.03 + r) * 8);
      g.stroke();
    }
    // 모래 알갱이
    for (var i = 0; i < 6000; i++) {
      var px = rng() * W, py = rng() * H;
      g.fillStyle = rng() < 0.5 ? 'rgba(255,250,225,' + (0.15 + rng() * 0.2).toFixed(3) + ')' : 'rgba(110,85,45,' + (0.08 + rng() * 0.12).toFixed(3) + ')';
      g.fillRect(px, py, 1.2 + rng() * 1.2, 1.2 + rng() * 1.2);
    }
  }
  function paintTurfMat(cv, dark, light, seed) {
    var g = cv.getContext('2d'); var W = cv.width, H = cv.height;
    var rng = E.makeRng(seed || 41);
    g.fillStyle = hexOfC(dark); g.fillRect(0, 0, W, H);
    for (var i = 0; i < 2200; i++) {
      g.fillStyle = rng() < 0.5 ? hexOfC(light) : 'rgba(0,30,15,0.35)';
      g.fillRect(rng() * W, rng() * H, 1.5, 5 + rng() * 5);
    }
  }
  function makeDotTexture() {
    var cv = document.createElement('canvas'); cv.width = 32; cv.height = 32;
    var g = cv.getContext('2d');
    var gr = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(cv);
  }
  function makeTextTexture(draw, w, h) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    var tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    return tex;
  }

  function disposeObject(obj) {
    if (!obj) return;
    obj.traverse(function (o) {
      if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose();
      if (o.material) {
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) { if (m && m.map && m.map.isCanvasTexture) m.map.dispose(); if (m && m.dispose) m.dispose(); });
      }
    });
    if (obj.parent) obj.parent.remove(obj);
  }

  /* ---------- 두 뼈대 IK ---------- */
  function solveTwoBone(S, T, l1, l2, hint, outE) {
    var d = _v1.subVectors(T, S);
    var rawLen = d.length();
    var len = Math.max(1e-4, Math.min(rawLen, (l1 + l2) * 0.999));
    var dir = d.multiplyScalar(1 / Math.max(rawLen, 1e-4));
    var a = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
    var h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    var perp = _v2.copy(hint); perp.addScaledVector(dir, -perp.dot(dir));
    if (perp.lengthSq() < 1e-6) perp.set(0, 1, 0);
    perp.normalize();
    outE.copy(S).addScaledVector(dir, a).addScaledVector(perp, h);
    return outE;
  }
  function orientSegment(mesh, from, to) {
    var dir = _v3.subVectors(to, from);
    var len = dir.length();
    if (len < 1e-4) { mesh.visible = false; return; }
    mesh.visible = true;
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(UP, dir.multiplyScalar(1 / len));
  }
  /* ============================================================
     v1.3: 셀셰이딩(Toon) 3D 캐릭터 — 초상화 8종과 일치하는 3D 골퍼
     - MeshToonMaterial(4단 그라데이션 ramp) + BackSide 아웃라인 셸(#2C221E)
     - 512×512 캔버스 얼굴 텍스처(MeshBasicMaterial — 모자 챙 아래에서도 절대 까매지지 않음)
     - 8종 헤어(하이 포니테일·단발 보브·은발 퍼머·숏 등) · 초상화와 같은 모자·조끼·스커트
     ============================================================ */
  var OUTLINE_HEX = 0x2C221E;
  var _toonRamp = null;
  function toonRampTex() {
    if (_toonRamp) return _toonRamp;
    try {
      var data = new Uint8Array([92, 0, 0, 255, 150, 0, 0, 255, 208, 0, 0, 255, 238, 0, 0, 255]);
      var t = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
      t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter;
      t.generateMipmaps = false; t.needsUpdate = true;
      _toonRamp = t;
    } catch (e) { _toonRamp = null; }
    return _toonRamp;
  }
  function toonMaterial(hex, opt) {
    opt = opt || {};
    var p = { color: hex };
    var ramp = toonRampTex();
    if (ramp) p.gradientMap = ramp;
    if (opt.map) p.map = opt.map;
    if (opt.side) p.side = opt.side;
    if (opt.transparent) { p.transparent = true; p.alphaTest = opt.alphaTest == null ? 0.35 : opt.alphaTest; }
    // v2.0: 옷감·머리 셰이딩 — 그림자 속에서도 색이 살아 있도록 은은한 emissive
    if (opt.emissive) { p.emissive = new THREE.Color(opt.emissive); p.emissiveIntensity = opt.emissiveIntensity == null ? 0.10 : opt.emissiveIntensity; }
    return new THREE.MeshToonMaterial(p);
  }
  function shadeHex(hex, f) {
    var col = new THREE.Color(hex);
    if (f >= 0) col.lerp(new THREE.Color(0xffffff), f); else col.lerp(new THREE.Color(0x000000), -f);
    return '#' + col.getHexString();
  }
  function makeCanvas2D(w, h) {
    try {
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var g = cv.getContext('2d');
      if (!g) return null;
      return { cv: cv, g: g, w: w, h: h };
    } catch (e) { return null; }
  }

  /* ---------- 512×512 얼굴 캔버스 텍스처 (연령·성별별 표정) ---------- */
  function paintFace(spec) {
    var c = makeCanvas2D(512, 512);
    if (!c) return null;
    var g = c.g, W = c.w, H = c.h, cx = W / 2;
    var age = spec.age, gender = spec.gender;
    var skin = spec.skinColor, hair = spec.hairColor;

    // 피부 베이스 (가운데는 밝고 가장자리·턱 아래는 부드럽게 어둡게) — 캔버스 전체(턱 아래까지) 채움
    g.fillStyle = skin; g.fillRect(0, 0, W, H);
    var base = g.createRadialGradient(cx, 230, 30, cx, 250, 330);
    base.addColorStop(0, shadeHex(skin, 0.16)); base.addColorStop(0.55, skin); base.addColorStop(1, shadeHex(skin, -0.13));
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    // 패치가 턱 아래(theta 2.33rad)까지 길어져 이목구비는 기존 각도 그대로 보이도록 세로 0.867배로 그린다
    g.save(); g.scale(1, 0.867);

    // 볼 터치 (홍조)
    [-1, 1].forEach(function (sd) {
      var bx = cx + sd * 128, by = 330, br = age === 'child' ? 52 : 46;
      var bl = g.createRadialGradient(bx, by, 2, bx, by, br);
      var a = age === 'child' ? 0.5 : age === 'youth' ? 0.42 : 0.32;
      bl.addColorStop(0, 'rgba(240,136,120,' + a + ')'); bl.addColorStop(1, 'rgba(240,136,120,0)');
      g.fillStyle = bl; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
    });

    var P = {
      child:  { eyeW: 94, eyeH: 104, eyeY: 250, eyeDX: 104, iris: 38, lash: 10, brow: 10, browY: 170 },
      youth:  { eyeW: 88, eyeH: 74, eyeY: 250, eyeDX: 100, iris: 31, lash: 9,  brow: 9,  browY: 176 },
      middle: { eyeW: 80, eyeH: 54, eyeY: 250, eyeDX: 96,  iris: 27, lash: 8,  brow: 8,  browY: 180 },
      senior: { eyeW: 74, eyeH: 46, eyeY: 250, eyeDX: 92,  iris: 24, lash: 7,  brow: 7,  browY: 182 }
    }[age] || { eyeW: 88, eyeH: 74, eyeY: 250, eyeDX: 100, iris: 31, lash: 9, brow: 9, browY: 176 };
    if (gender === 'f' && age !== 'child') { P.lash += 2; P.brow = Math.max(5, P.brow - 2); }
    if (gender === 'm') { P.lash = Math.max(5, P.lash - 1); P.brow += age === 'child' ? 0 : 2; }
    if (gender === 'm' && age === 'youth') { P.eyeW = 84; P.eyeH = 62; }
    if (gender === 'f' && age === 'youth') { P.eyeW = 90; P.eyeH = 76; }
    if (gender === 'm' && age === 'middle') { P.eyeW = 78; P.eyeH = 48; }
    var browCol = age === 'senior' ? (gender === 'f' ? '#8e897f' : '#7c7a74') : shadeHex(hair, 0.06);

    // 눈 (흰자·홍채·동공·하이라이트 2개·속눈썹)
    [-1, 1].forEach(function (sd) {
      var ex = cx + sd * P.eyeDX, ey = P.eyeY, rx = P.eyeW / 2, ry = P.eyeH / 2, ir = P.iris;
      g.save();
      // 흰자
      g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
      g.fillStyle = '#fffdf7'; g.fill();
      // 홍채 (갈색 그라데이션)
      var ig = g.createRadialGradient(ex, ey + ir * 0.18, ir * 0.15, ex, ey + 1, ir);
      ig.addColorStop(0, '#96612c'); ig.addColorStop(0.55, '#5f3918'); ig.addColorStop(1, '#2c190c');
      g.beginPath(); g.arc(ex, ey + 1, ir, 0, Math.PI * 2); g.fillStyle = ig; g.fill();
      // 동공
      g.beginPath(); g.arc(ex, ey + 1, ir * 0.46, 0, Math.PI * 2); g.fillStyle = '#1b1008'; g.fill();
      // 하이라이트 2개
      g.beginPath(); g.arc(ex - ir * 0.36, ey - ir * 0.40, Math.max(3, ir * 0.34), 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
      g.beginPath(); g.arc(ex + ir * 0.38, ey + ir * 0.38, Math.max(2, ir * 0.16), 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.92)'; g.fill();
      // 상단 속눈썹 (두꺼운 아치)
      g.beginPath(); g.ellipse(ex, ey, rx + 1.5, ry + 2, 0, Math.PI * 1.03, Math.PI * 1.97);
      g.strokeStyle = '#2a1c15'; g.lineWidth = P.lash; g.lineCap = 'round'; g.stroke();
      // 아이라인 윙 (여성 청년·중년)
      if (gender === 'f' && (age === 'youth' || age === 'middle')) {
        g.beginPath();
        g.moveTo(ex + sd * (rx - 4), ey - ry * 0.24);
        g.quadraticCurveTo(ex + sd * (rx + 12), ey - ry * 0.42, ex + sd * (rx + 20), ey - ry * 0.66);
        g.strokeStyle = '#241812'; g.lineWidth = Math.max(4, P.lash * 0.8); g.lineCap = 'round'; g.stroke();
      }
      // 아래 눈꺼풀 얇은 선
      g.beginPath(); g.ellipse(ex, ey, rx + 0.5, ry + 1, 0, Math.PI * 0.14, Math.PI * 0.86);
      g.strokeStyle = 'rgba(128,80,54,0.5)'; g.lineWidth = Math.max(2, P.lash * 0.36); g.stroke();
      // 쌍꺼풀 / 눈웃음 살
      if (age === 'child' || age === 'youth') {
        g.beginPath(); g.ellipse(ex, ey - 2, rx * 0.9, ry * 0.92, 0, Math.PI * 1.08, Math.PI * 1.92);
        g.strokeStyle = 'rgba(150,96,66,0.42)'; g.lineWidth = 3; g.stroke();
      } else {
        g.beginPath();
        g.moveTo(ex - rx * 0.66, ey + ry + 11); g.quadraticCurveTo(ex, ey + ry + 20, ex + rx * 0.66, ey + ry + 11);
        g.strokeStyle = 'rgba(150,94,68,0.38)'; g.lineWidth = 3.5; g.lineCap = 'round'; g.stroke();
      }
      // 어르신 눈가 주름 (3가닥)
      if (age === 'senior') {
        for (var k = -1; k <= 1; k++) {
          g.beginPath();
          g.moveTo(ex + sd * (rx + 4), ey + k * 5 - 4);
          g.lineTo(ex + sd * (rx + 19), ey + k * 13 - 4);
          g.strokeStyle = 'rgba(126,84,62,0.46)'; g.lineWidth = 3; g.lineCap = 'round'; g.stroke();
        }
      }
      g.restore();

      // 눈썹
      var bx = ex, by = P.browY + (age === 'senior' ? 4 : 0);
      var lift = age === 'child' ? -4 : (gender === 'f' ? -6 : -2);
      g.beginPath();
      g.moveTo(bx - sd * 40, by + 8);
      g.quadraticCurveTo(bx - sd * 2, by - 13 + lift, bx + sd * 40, by + 3);
      g.strokeStyle = browCol; g.lineWidth = P.brow; g.lineCap = 'round'; g.stroke();
    });

    // 이마·미소 주름 (어르신)
    if (age === 'senior') {
      g.strokeStyle = 'rgba(140,96,70,0.28)'; g.lineWidth = 3; g.lineCap = 'round';
      [84, 108].forEach(function (yy) {
        g.beginPath(); g.moveTo(cx - 92, yy); g.quadraticCurveTo(cx, yy - 10, cx + 92, yy); g.stroke();
      });
      [-1, 1].forEach(function (sd) {
        g.beginPath();
        g.moveTo(cx + sd * 56, 336); g.quadraticCurveTo(cx + sd * 76, 376, cx + sd * 64, 414);
        g.strokeStyle = 'rgba(140,92,66,0.42)'; g.lineWidth = 4; g.stroke();
      });
    }

    // 코 그림자 + 콧등 하이라이트
    g.beginPath(); g.moveTo(cx - 10, 316); g.quadraticCurveTo(cx - 2, 334, cx + 9, 326);
    g.strokeStyle = 'rgba(166,102,74,0.62)'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke();
    g.beginPath(); g.ellipse(cx - 1, 298, 4, 12, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.32)'; g.fill();

    // 입
    var my = 396;
    if (age === 'child') {
      var mw = 70;
      g.beginPath();
      g.moveTo(cx - mw, my); g.quadraticCurveTo(cx, my + 14, cx + mw, my - 2);
      g.quadraticCurveTo(cx + mw * 0.72, my + 66, cx, my + 72);
      g.quadraticCurveTo(cx - mw * 0.72, my + 66, cx - mw, my);
      g.closePath(); g.fillStyle = '#7d2f2b'; g.fill();
      g.beginPath(); g.moveTo(cx - mw * 0.72, my + 5); g.quadraticCurveTo(cx, my + 17, cx + mw * 0.72, my + 3);
      g.quadraticCurveTo(cx, my + 31, cx - mw * 0.72, my + 5); g.closePath(); g.fillStyle = '#fffdf6'; g.fill();
      g.beginPath(); g.ellipse(cx, my + 58, mw * 0.42, 15, 0, 0, Math.PI * 2); g.fillStyle = '#ea8a80'; g.fill();
      g.beginPath();
      g.moveTo(cx - mw, my); g.quadraticCurveTo(cx, my + 14, cx + mw, my - 2);
      g.quadraticCurveTo(cx + mw * 0.72, my + 66, cx, my + 72);
      g.quadraticCurveTo(cx - mw * 0.72, my + 66, cx - mw, my);
      g.strokeStyle = '#8a3d34'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke();
    } else if (age === 'youth') {
      var ymw = gender === 'f' ? 58 : 66, yd = gender === 'f' ? 42 : 34;
      g.beginPath();
      g.moveTo(cx - ymw, my - 2); g.quadraticCurveTo(cx, my + 11, cx + ymw, my - 4);
      g.quadraticCurveTo(cx + ymw * 0.76, my + yd, cx, my + yd + 7);
      g.quadraticCurveTo(cx - ymw * 0.76, my + yd, cx - ymw, my - 2);
      g.closePath(); g.fillStyle = '#8a3832'; g.fill();
      g.beginPath(); g.moveTo(cx - ymw * 0.7, my + 4); g.quadraticCurveTo(cx, my + 15, cx + ymw * 0.7, my + 2);
      g.quadraticCurveTo(cx, my + 27, cx - ymw * 0.7, my + 4); g.closePath(); g.fillStyle = '#fffdf6'; g.fill();
      g.beginPath();
      g.moveTo(cx - ymw, my - 2); g.quadraticCurveTo(cx, my + 11, cx + ymw, my - 4);
      g.quadraticCurveTo(cx + ymw * 0.76, my + yd, cx, my + yd + 7);
      g.quadraticCurveTo(cx - ymw * 0.76, my + yd, cx - ymw, my - 2);
      g.strokeStyle = gender === 'f' ? '#c0605c' : '#a85a4a'; g.lineWidth = gender === 'f' ? 6 : 5; g.lineJoin = 'round'; g.stroke();
    } else if (age === 'middle') {
      var cmw = gender === 'f' ? 54 : 58;
      g.beginPath();
      g.moveTo(cx - cmw, my - 4); g.quadraticCurveTo(cx, my + 26, cx + cmw, my - 4);
      g.strokeStyle = gender === 'f' ? '#b25f58' : '#9f5c4e'; g.lineWidth = gender === 'f' ? 7 : 6; g.lineCap = 'round'; g.stroke();
      g.beginPath();
      g.moveTo(cx - cmw * 0.55, my + 18); g.quadraticCurveTo(cx, my + 38, cx + cmw * 0.55, my + 18);
      g.strokeStyle = 'rgba(214,138,126,0.55)'; g.lineWidth = 5; g.stroke();
      [-1, 1].forEach(function (sd) {
        g.beginPath();
        g.moveTo(cx + sd * (cmw - 4), my - 10); g.quadraticCurveTo(cx + sd * (cmw + 10), my - 2, cx + sd * (cmw - 2), my + 7);
        g.strokeStyle = 'rgba(150,95,72,0.45)'; g.lineWidth = 3.5; g.lineCap = 'round'; g.stroke();
      });
    } else {
      var smw = gender === 'f' ? 50 : 56;
      g.beginPath();
      g.moveTo(cx - smw, my - 2); g.quadraticCurveTo(cx, my + 22, cx + smw, my - 2);
      g.strokeStyle = gender === 'f' ? '#b27165' : '#9f6657'; g.lineWidth = 6; g.lineCap = 'round'; g.stroke();
      g.beginPath();
      g.moveTo(cx - smw * 0.5, my + 15); g.quadraticCurveTo(cx, my + 31, cx + smw * 0.5, my + 15);
      g.strokeStyle = 'rgba(206,134,120,0.5)'; g.lineWidth = 4; g.stroke();
    }

    g.restore();
    var tex = new THREE.CanvasTexture(c.cv);
    tex.anisotropy = 4;
    return tex;
  }

  /* ---------- 가슴 V넥 셔츠 + 골드 트리밍 + 카라 패치 (투명 캔버스) ---------- */
  function paintChest(spec) {
    var c = makeCanvas2D(256, 384);
    if (!c) return null;
    var g = c.g, W = c.w, H = c.h, cx = W / 2;
    g.clearRect(0, 0, W, H);
    // 흰 폴로 카라 (좌우 접힌 깃 — 먼저 그리고 그 위에 V넥·트리밍을 얹는다)
    [-1, 1].forEach(function (sd) {
      g.beginPath();
      g.moveTo(cx + sd * 100, -6);
      g.lineTo(cx + sd * 16, -6);
      g.lineTo(cx + sd * 30, 44);
      g.lineTo(cx + sd * 104, 16);
      g.closePath();
      g.fillStyle = '#fffdf4'; g.fill();
      g.strokeStyle = '#bdb49a'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.stroke();
    });
    // 흰 셔츠 V넥 (목에서 가슴 V 꼭짓점까지)
    g.beginPath();
    g.moveTo(cx - 80, -4); g.lineTo(cx + 80, -4);
    g.quadraticCurveTo(cx + 62, H * 0.44, cx, H * 0.80);
    g.quadraticCurveTo(cx - 62, H * 0.44, cx - 80, -4);
    g.closePath();
    g.fillStyle = spec.shirtColor; g.fill();
    // 셔츠 안쪽 그림자 (V 오른쪽 절반만 살짝)
    g.beginPath();
    g.moveTo(cx + 4, 0); g.lineTo(cx + 62, 0);
    g.quadraticCurveTo(cx + 42, H * 0.42, cx, H * 0.795);
    g.closePath(); g.fillStyle = shadeHex(spec.shirtColor, -0.10); g.fill();
    // 단추 2개
    g.fillStyle = '#cfc6ad';
    [0.42, 0.60].forEach(function (f) { g.beginPath(); g.arc(cx, H * f, 4.5, 0, Math.PI * 2); g.fill(); });
    // 골드 V라인 트리밍 두 줄 (선명하게)
    function vStroke(inset, lw, col) {
      g.beginPath();
      g.moveTo(cx - 80 + inset, -4);
      g.quadraticCurveTo(cx - 62 + inset * 0.5, H * 0.44, cx, H * 0.80 - inset * 1.1);
      g.quadraticCurveTo(cx + 62 - inset * 0.5, H * 0.44, cx + 80 - inset, -4);
      g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
    }
    vStroke(-5, 10, '#D8B256');
    vStroke(10, 5, '#B9923A');
    var tex = new THREE.CanvasTexture(c.cv);
    tex.anisotropy = 4;
    return tex;
  }

  /* ---------- 플리츠(주름) 스커트 그레이스케일 텍스처 ---------- */
  var _pleatTex = null;
  function pleatTexture() {
    if (_pleatTex) return _pleatTex;
    var c = makeCanvas2D(256, 64);
    if (!c) return null;
    var g = c.g, W = c.w, H = c.h, n = 16, sw = W / n;
    for (var i = 0; i < n; i++) {
      var x0 = i * sw;
      var gr = g.createLinearGradient(x0, 0, x0 + sw, 0);
      gr.addColorStop(0, '#9aa0a0');
      gr.addColorStop(0.45, '#ffffff');
      gr.addColorStop(0.55, '#f4f4f4');
      gr.addColorStop(1, '#a6acac');
      g.fillStyle = gr; g.fillRect(x0, 0, sw + 1, H);
    }
    var t = new THREE.CanvasTexture(c.cv);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  /* ---------- 아웃라인 셸 (BackSide) ---------- */
  function addOutline(mesh, mat, thickness, radius) {
    if (!mesh || !mesh.geometry) return null;
    var sx = Math.abs(mesh.scale.x) || 1, sy = Math.abs(mesh.scale.y) || 1, sz = Math.abs(mesh.scale.z) || 1;
    var r = Math.max(0.004, radius || 0.05);
    var o = new THREE.Mesh(mesh.geometry, mat);
    o.scale.set(1 + thickness / (r * sx), 1 + thickness / (r * sy), 1 + thickness / (r * sz));
    o.userData.isOutline = true;
    o.userData.role = mesh.userData.role || 'outline';
    mesh.add(o);
    return o;
  }
  // 단위 길이(높이 1) 캡슐·원통형 팔다리 전용 아웃라인
  function addOutlineLimb(mesh, mat, thickness, radius) {
    if (!mesh || !mesh.geometry) return null;
    var r = Math.max(0.004, radius || 0.05);
    var o = new THREE.Mesh(mesh.geometry, mat);
    o.scale.set(1 + thickness / r, 1 + thickness * 1.4, 1 + thickness / r);
    o.userData.isOutline = true;
    mesh.add(o);
    return o;
  }
  function limbMesh(radius, mat) {
    var g = new THREE.CapsuleGeometry(radius, Math.max(0.05, 1 - 2 * radius), 3, 8);
    return new THREE.Mesh(g, mat);
  }
  function unitTaperGeo(rBottom, rTop, seg) {
    return new THREE.CylinderGeometry(rTop, rBottom, 1, seg || 10, 1, false);
  }
  function sphGeo(r, ws, hs) {
    var g = new THREE.SphereGeometry(r, ws || 14, hs || 10);
    g.userData.rad = r;
    return g;
  }

  /* ---------- v1.3: 셀셰이딩 3D 골퍼 (미리보기·플레이 100% 동일 빌더) ---------- */
  function buildGolfer(custom) {
    var c = E.sanitizeCustom(custom);
    var spec = E.golferModelSpec ? E.golferModelSpec(c) : null;
    var colors = E.customizeColors(c);
    if (!spec) {
      spec = { gender: c.gender, age: c.age, scale: 1, headScale: 1, shoulderW: 0.17, hairColor: '#2e2521', hairStyle: 'short',
        hat: c.hat, hatColor: colors.hat, hatColorDark: colors.hat, sunglasses: !!c.sunglasses, vestColor: colors.vest,
        pantsColor: colors.pants, shirtColor: '#f7f2e0', skinColor: '#f7d3ae', clubHead: colors.club.head, clubShaft: colors.club.shaft,
        clubAccent: colors.club.accent, clubGrip: colors.club.grip, bodyStyle: c.gender === 'f' ? 'skirt' : 'pants', skirtLen: 0.28 };
    }
    var age = spec.age, gender = spec.gender;
    var scale = spec.scale, headScale = spec.headScale, shoulderW = spec.shoulderW;
    var s = scale;
    var hr = 0.14 * s * headScale;            // 머리 반지름 단위(H)
    var ot = 0.0065 * s;                      // 아웃라인 두께

    var M = {
      skin: toonMaterial(spec.skinColor, { emissive: '#7a4a32', emissiveIntensity: 0.08 }),
      hair: toonMaterial(spec.hairColor, { emissive: shadeHex(spec.hairColor, -0.45), emissiveIntensity: 0.07 }),
      hairHi: toonMaterial(shadeHex(spec.hairColor, 0.34), { emissive: shadeHex(spec.hairColor, 0.34), emissiveIntensity: 0.20 }),
      shirt: toonMaterial(spec.shirtColor, { emissive: '#6e6350', emissiveIntensity: 0.06 }),
      vest: toonMaterial(spec.vestColor, { emissive: shadeHex(spec.vestColor, 0.22), emissiveIntensity: 0.09 }),
      pants: toonMaterial(spec.pantsColor, { emissive: shadeHex(spec.pantsColor, -0.2), emissiveIntensity: 0.07 }),
      shoe: toonMaterial(spec.shoeColor || '#ffffff'),
      sole: toonMaterial(spec.soleColor || '#3a3a3a'),
      hat: toonMaterial(spec.hatColor, { emissive: shadeHex(spec.hatColor, -0.15), emissiveIntensity: 0.06 }),
      hatDark: toonMaterial(spec.hatColorDark),
      glass: new THREE.MeshBasicMaterial({ color: 0x1B1D24 }),
      glove: toonMaterial(spec.gloveColor || '#ffffff'),
      clubHead: toonMaterial(spec.clubHead),
      clubShaft: toonMaterial(spec.clubShaft),
      clubAccent: toonMaterial(spec.clubAccent),
      clubGrip: toonMaterial(spec.clubGrip),
      trim: new THREE.MeshBasicMaterial({ color: 0xD8B256 }),
      outline: new THREE.MeshBasicMaterial({ color: OUTLINE_HEX, side: THREE.BackSide }),
      shadow: new THREE.MeshBasicMaterial({ color: 0x031A10, transparent: true, opacity: 0.34, depthWrite: false })
    };

    var root = new THREE.Group();
    root.scale.setScalar(1);

    // v2.0 부드러운 3겹 접지 그림자 (진한 접촉면 → 중간 → 은은한 번짐)
    var shadowHalo = new THREE.Mesh(new THREE.CircleGeometry(0.82 * s, 26), new THREE.MeshBasicMaterial({ color: 0x031A10, transparent: true, opacity: 0.07, depthWrite: false }));
    shadowHalo.rotation.x = -PI / 2; shadowHalo.position.set(0.07, 0.018, 0.17); root.add(shadowHalo);
    var shadowSoft = new THREE.Mesh(new THREE.CircleGeometry(0.64 * s, 24), new THREE.MeshBasicMaterial({ color: 0x031A10, transparent: true, opacity: 0.16, depthWrite: false }));
    shadowSoft.rotation.x = -PI / 2; shadowSoft.position.set(0.05, 0.023, 0.16); root.add(shadowSoft);
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.43 * s, 22), new THREE.MeshBasicMaterial({ color: 0x02140C, transparent: true, opacity: 0.42, depthWrite: false }));
    shadow.rotation.x = -PI / 2; shadow.position.set(0, 0.029, 0.12); root.add(shadow);

    /* ---------- 골반 / 스커트(여성) 또는 바지(남성) ---------- */
    var isSkirt = spec.bodyStyle === 'skirt';
    var pelvis;
    if (isSkirt) {
      var skLen = (spec.skirtLen || 0.28) * s;
      var pleat = pleatTexture();
      var skirtMat = pleat
        ? toonMaterial(spec.pantsColor, { map: pleat, side: THREE.DoubleSide })
        : toonMaterial(spec.pantsColor, { side: THREE.DoubleSide });
      skirtMat.map = pleat || null;
      if (pleat && pleat.repeat) { pleat.repeat.set(1, 1); }
      pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.143 * s, 0.252 * s, skLen, 26, 1, true), skirtMat);
      pelvis.position.y = -0.02 * s;
      pelvis.userData.role = 'skirt';
      // 허리 밴드
      var waist = new THREE.Mesh(new THREE.TorusGeometry(0.144 * s, 0.014 * s, 6, 20), M.pants);
      waist.rotation.x = PI / 2; waist.scale.set(1, 0.76, 1); waist.position.y = -0.02 * s + skLen / 2 - 0.012 * s; pelvis.add(waist);
      addOutline(pelvis, M.outline, ot, 0.25 * s);
    } else {
      pelvis = new THREE.Mesh(sphGeo(0.160 * s, 16, 10), M.pants);
      pelvis.scale.set(1.04, 0.70, 0.74); pelvis.position.y = -0.02 * s;
      pelvis.userData.role = 'pelvis';
      addOutline(pelvis, M.outline, ot, 0.165 * s);
    }
    root.add(pelvis);

    /* ---------- 상체 그룹 ---------- */
    var torso = new THREE.Group(); root.add(torso);

    // 조끼 몸통 (부드러운 테이퍼드 Lathe — 어깨→허리 실루엣)
    var torsoPts = [
      new THREE.Vector2(0.129 * s, -0.085 * s),
      new THREE.Vector2(0.133 * s, 0.010 * s),
      new THREE.Vector2(0.147 * s, 0.140 * s),
      new THREE.Vector2(0.162 * s, 0.300 * s),
      new THREE.Vector2(0.163 * s, 0.412 * s),
      new THREE.Vector2(0.134 * s, 0.492 * s),
      new THREE.Vector2(0.082 * s, 0.538 * s),
      new THREE.Vector2(0.057 * s, 0.548 * s)
    ];
    var chest = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 22, -PI, PI * 2), M.vest);
    chest.scale.set(1, 1, 0.74);
    chest.userData.role = 'torso';
    addOutline(chest, M.outline, ot, 0.163 * s);
    torso.add(chest);

    // 조끼 밑단 골드 라인
    var hem = new THREE.Mesh(new THREE.TorusGeometry(0.131 * s, 0.0065 * s, 6, 22), M.trim);
    hem.rotation.x = PI / 2; hem.scale.set(1, 0.74, 1); hem.position.y = -0.012 * s; torso.add(hem);

    // 가슴 V넥 흰 셔츠 + 골드 트리밍 + 카라 (투명 캔버스 패치)
    var chestTex = paintChest(spec);
    if (chestTex) {
      // 조끼 몸통(Lathe) 표면을 그대로 따라가는 앞면 패치 (반지름 +0.006s 바깥 → 절대 몸통에 묻히지 않음)
      var cpPts = [
        new THREE.Vector2(0.153 * s, 0.212 * s),
        new THREE.Vector2(0.166 * s, 0.300 * s),
        new THREE.Vector2(0.167 * s, 0.412 * s),
        new THREE.Vector2(0.139 * s, 0.492 * s),
        new THREE.Vector2(0.089 * s, 0.538 * s),
        new THREE.Vector2(0.067 * s, 0.552 * s)
      ];
      var chestPatch = new THREE.Mesh(
        new THREE.LatheGeometry(cpPts, 14, -0.52, 1.04),
        new THREE.MeshBasicMaterial({ map: chestTex, transparent: true, alphaTest: 0.3, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      );
      chestPatch.scale.set(1, 1, 0.765);
      chestPatch.userData.role = 'chestPatch';
      torso.add(chestPatch);
    } else {
      // 캔버스 미지원 환경(테스트) — 단순 흰 V넥 판
      var vPanel = new THREE.Mesh(new THREE.ConeGeometry(0.085 * s, 0.22 * s, 4), M.shirt);
      vPanel.rotation.x = PI; vPanel.scale.set(1, 1, 0.3); vPanel.position.set(0, 0.40 * s, 0.104 * s);
      torso.add(vPanel);
    }
    // 카라 스탠드 (목 뒤쪽만 살짝 — 앞면은 V넥 패치가 담당)
    var collar = new THREE.Mesh(new THREE.CylinderGeometry(0.064 * s, 0.074 * s, 0.030 * s, 12, 1, true), M.shirt);
    collar.position.set(0, 0.535 * s, -0.022 * s); collar.scale.set(1, 1, 0.8); torso.add(collar);

    // 목
    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * s, 0.058 * s, 0.13 * s, 10), M.skin);
    neck.position.set(0, 0.575 * s, 0.0); torso.add(neck);
    addOutline(neck, M.outline, ot * 0.8, 0.05 * s);

    /* ---------- 머리 ---------- */
    var head = new THREE.Group();
    head.position.set(0, 0.72 * s, 0.02 * s); torso.add(head);

    // 두개골 (피부 toon)
    var skull = new THREE.Mesh(sphGeo(hr, 22, 16), M.skin);
    skull.scale.set(0.96, 1.02, 0.98);
    skull.userData.role = 'skull';
    head.add(skull);

    // 얼굴 패치 (512×512 캔버스 — MeshBasicMaterial이라 챙 그늘에 까매지지 않음)
    var faceTex = paintFace(spec);
    var faceMesh = null;
    if (faceTex) {
      faceMesh = new THREE.Mesh(
        new THREE.SphereGeometry(hr * 1.012, 28, 22, PI / 2 - 1.05, 2.10, 0.42, 2.33),
        new THREE.MeshBasicMaterial({ map: faceTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      );
      faceMesh.scale.set(0.96, 1.02, 0.98);
      faceMesh.userData.role = 'face';
      head.add(faceMesh);
    }

    // 두개골 아웃라인 (얼굴 뒤쪽 실루엣)
    addOutline(skull, M.outline, ot, hr);

    // 귀
    [-1, 1].forEach(function (sd) {
      var ear = new THREE.Mesh(sphGeo(hr * 0.2, 8, 6), M.skin);
      ear.scale.set(0.42, 1.0, 0.72);
      ear.position.set(sd * hr * 0.93, -0.04 * hr, -0.02 * hr);
      head.add(ear);
      addOutline(ear, M.outline, ot * 0.7, hr * 0.2);
    });

    /* ---------- 헤어스타일 8종 (초상화와 1:1) ---------- */
    var hairGroup = new THREE.Group(); hairGroup.name = 'hair-style-' + spec.hairStyle; head.add(hairGroup);
    function hp(geo, x, y, z, sx, sy, sz, rx, ry, rz, noOut) {
      var m = new THREE.Mesh(geo, M.hair);
      m.position.set(x * hr, y * hr, z * hr);
      m.scale.set(sx, sy, sz);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.userData.role = 'hair';
      if (!noOut) addOutline(m, M.outline, ot, geo.userData.rad || hr);
      hairGroup.add(m);
      return m;
    }
    function fringe(phiHalf, thetaStart, thetaLen, radMul) {
      var r = hr * (radMul || 1.03);
      var geo = new THREE.SphereGeometry(r, 24, 6, PI / 2 - phiHalf, phiHalf * 2, thetaStart, thetaLen);
      geo.userData.rad = r;
      var m = new THREE.Mesh(geo, M.hair);
      m.userData.role = 'hair';
      addOutline(m, M.outline, ot * 0.45, r);
      hairGroup.add(m);
      return m;
    }
    function tube(pts, rad, tRad) {
      var curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return new THREE.Vector3(p[0] * hr, p[1] * hr, p[2] * hr); }));
      var geo = new THREE.TubeGeometry(curve, 18, rad * hr, 7, false);
      geo.userData.rad = rad * hr;
      var m = new THREE.Mesh(geo, M.hair);
      m.userData.role = 'hair';
      addOutline(m, M.outline, ot, rad * hr);
      hairGroup.add(m);
      return m;
    }
    // v2.0 헤어 하이라이트(광택 가닥) 헬퍼
    function hi(geo, x, y, z, sx, sy, sz, rx, ry, rz) {
      var m = new THREE.Mesh(geo, M.hairHi);
      m.position.set(x * hr, y * hr, z * hr);
      m.scale.set(sx, sy, sz);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.userData.role = 'hairHi';
      hairGroup.add(m);
      return m;
    }
    // 공통 뒤통수 모자(헤어 캡) — v2.0: 볼륨을 키우고 뒤로 살짝 물러서 얼굴을 가리지 않음
    hp(sphGeo(hr * 1.075, 22, 14), 0, 0.025, -0.095, 1.01, 1.03, 1.0);
    // 정수리·앞머리 광택 하이라이트 (모자 챙 아래에서도 보이는 띠)
    hi(sphGeo(hr * 0.68, 16, 8), 0.06, 0.66, 0.36, 0.92, 0.24, 0.56, -0.52, 0, -0.24);
    hi(sphGeo(hr * 0.30, 10, 6), -0.42, 0.70, 0.20, 0.62, 0.20, 0.72, -0.42, 0, 0.5);

    if (spec.hairStyle === 'ponytail') {
      // f_youth: 앞머리(가르마 가닥) + 볼 옆 잔머리 + 높이 묶은 곡선 하이 포니테일
      fringe(1.0, 0.50, 0.50);
      // 이마 위 가르마 앞머리 가닥 3개 (눈썹 위까지만 내려오는 끝)
      hp(sphGeo(hr * 0.12, 8, 6), -0.42, 0.485, 0.93, 0.85, 1.3, 0.6, 0.12, 0, 0.32);
      hp(sphGeo(hr * 0.12, 8, 6), 0.02, 0.475, 0.97, 0.95, 1.3, 0.6, 0.1, 0, -0.08);
      hp(sphGeo(hr * 0.115, 8, 6), 0.44, 0.49, 0.91, 0.8, 1.25, 0.6, 0.12, 0, -0.3);
      // 볼 옆 잔머리 (양옆 가는 가닥)
      [-1, 1].forEach(function (sd) {
        hp(sphGeo(hr * 0.125, 8, 6), sd * 0.88, -0.36, 0.30, 0.62, 2.3, 0.72, 0.06, 0, sd * 0.10);
      });
      // 하이 포니테일 (뒤통수 위 묶음 → 왼쪽 어깨 옆으로 길게 흘러내림)
      tube([[0.06, 0.80, -0.70], [0.18, 1.20, -1.00], [0.48, 0.86, -1.26], [0.76, 0.16, -1.20], [0.88, -0.62, -0.96], [0.90, -1.28, -0.74]], 0.27);
      tube([[0.90, -1.22, -0.76], [0.88, -1.60, -0.60]], 0.17);
      hp(sphGeo(hr * 0.19, 10, 8), 0.87, -1.66, -0.56, 1.0, 1.2, 0.9);
      // 머리끈
      var tie1 = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.235, hr * 0.055, 6, 14), M.trim);
      tie1.position.set(0.13 * hr, 0.86 * hr, -0.86 * hr); tie1.rotation.x = 0.9; hairGroup.add(tie1);
    } else if (spec.hairStyle === 'twin') {
      // f_child: 동글동글 앞머리 + 경쾌한 하이 포니테일 (초상화와 같은 밝은 묶음머리)
      fringe(1.0, 0.50, 0.53);
      // 동글동글 앞머리 끝 4가닥
      hp(sphGeo(hr * 0.145, 8, 6), -0.55, 0.445, 0.90, 0.95, 1.05, 0.65, 0.1, 0.15, 0.3);
      hp(sphGeo(hr * 0.155, 8, 6), -0.18, 0.43, 0.96, 0.95, 1.08, 0.65, 0.1, 0, 0.12);
      hp(sphGeo(hr * 0.155, 8, 6), 0.20, 0.43, 0.96, 0.95, 1.08, 0.65, 0.1, 0, -0.12);
      hp(sphGeo(hr * 0.145, 8, 6), 0.56, 0.445, 0.90, 0.95, 1.05, 0.65, 0.1, -0.15, -0.3);
      [-1, 1].forEach(function (sd) {
        hp(sphGeo(hr * 0.13, 8, 6), sd * 0.88, -0.30, 0.30, 0.64, 1.9, 0.72, 0.06, 0, sd * 0.1);
      });
      // 경쾌한 포니테일 (더 높고 짧게 둥글게 — 왼쪽 어깨 옆으로)
      tube([[0.06, 0.88, -0.60], [0.18, 1.36, -0.92], [0.50, 1.06, -1.24], [0.74, 0.42, -1.22], [0.84, -0.18, -1.00]], 0.25);
      hp(sphGeo(hr * 0.19, 10, 8), 0.85, -0.30, -0.96, 1.0, 1.2, 0.9);
      var tie2 = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.22, hr * 0.055, 6, 14), M.trim);
      tie2.position.set(0.12 * hr, 0.93 * hr, -0.78 * hr); tie2.rotation.x = 0.8; hairGroup.add(tie2);
    } else if (spec.hairStyle === 'bob') {
      // f_middle: 가르마 있는 어깨 단발 웨이브 보브
      hp(sphGeo(hr * 1.08, 18, 12), 0, -0.38, -0.24, 1.07, 1.16, 1.02);
      hp(sphGeo(hr * 0.96, 16, 10), 0, -1.14, -0.18, 1.10, 0.58, 1.02);
      [-1, 1].forEach(function (sd) {
        // 얼굴 옆을 감싸는 단발 컬 (얼굴 패치 바깥쪽에서)
        hp(sphGeo(hr * 0.25, 10, 8), sd * 0.94, -0.42, 0.14, 0.85, 2.4, 0.95, 0, 0, sd * 0.08);
        hp(sphGeo(hr * 0.29, 10, 8), sd * 0.92, -1.28, 0.10, 0.9, 0.85, 1.0, 0, 0, sd * -0.28);
      });
      // 가르마 앞머리 (한쪽으로 쓸어 넘긴 앞머리)
      fringe(1.0, 0.50, 0.50);
      // 옆으로 쓸어 넘긴 가르마 앞머리
      hp(sphGeo(hr * 0.28, 12, 8), 0.34, 0.485, 0.86, 1.4, 0.5, 0.5, -0.28, 0.25, -0.55);
      hp(sphGeo(hr * 0.17, 8, 6), -0.5, 0.455, 0.84, 0.9, 1.05, 0.6, 0.1, 0.1, 0.5);
      hp(sphGeo(hr * 0.125, 8, 6), 0.05, 0.47, 0.95, 0.9, 1.2, 0.6, 0.1, 0, -0.25);
    } else if (spec.hairStyle === 'puffed') {
      // f_senior: 풍성하고 부드러운 은회색 웨이브 숏펌 (구름처럼 폭신한 구형 클러스터)
      var puff = [
        [0.0, 0.94, -0.10, 0.64], [-0.62, 0.72, -0.02, 0.51], [0.62, 0.72, -0.02, 0.51],
        [-1.0, 0.26, -0.12, 0.46], [1.0, 0.26, -0.12, 0.46],
        [-0.94, -0.24, -0.16, 0.40], [0.94, -0.24, -0.16, 0.40],
        [0.0, 0.44, -0.78, 0.62], [-0.50, 0.02, -0.76, 0.50], [0.50, 0.02, -0.76, 0.50],
        [0.0, 0.62, 0.50, 0.38], [-0.48, 0.60, 0.42, 0.32], [0.48, 0.60, 0.42, 0.32],
        [-0.30, 0.30, 0.78, 0.21], [0.30, 0.30, 0.78, 0.21], [0.0, 0.34, 0.84, 0.21]
      ];
      puff.forEach(function (p) { hp(sphGeo(hr * p[3], 12, 9), p[0], p[1], p[2], 1.0, 0.92, 0.95); });
      // 이마 위 잔컬 앞머리
      hp(sphGeo(hr * 0.145, 8, 6), -0.38, 0.46, 0.90, 0.95, 1.1, 0.65, 0.1, 0.1, 0.3);
      hp(sphGeo(hr * 0.145, 8, 6), 0.0, 0.44, 0.96, 0.95, 1.08, 0.65, 0.1, 0, 0);
      hp(sphGeo(hr * 0.145, 8, 6), 0.38, 0.46, 0.90, 0.95, 1.1, 0.65, 0.1, -0.1, -0.3);
    } else if (spec.hairStyle === 'short_silver') {
      // m_senior: 흰/은발 옆머리 (벙거지 아래로 보이는 옆·뒷머리)
      [-1, 1].forEach(function (sd) {
        hp(sphGeo(hr * 0.32, 10, 8), sd * 0.88, 0.04, -0.26, 0.72, 1.0, 1.15);
        hp(sphGeo(hr * 0.20, 8, 6), sd * 0.91, -0.16, -0.02, 0.66, 1.1, 0.7);
      });
      hp(sphGeo(hr * 0.52, 12, 8), 0, 0.14, -0.70, 1.1, 0.95, 0.7);
      hp(sphGeo(hr * 0.24, 10, 7), 0.0, 0.44, 0.78, 1.6, 0.42, 0.4, -0.2, 0, 0);
    } else {
      // m_child / m_youth / m_middle: 짧은 머리 + 캡 아래로 살짝 보이는 앞머리
      fringe(0.96, 0.50, 0.43);
      // 짧은 앞머리 가닥 3개
      hp(sphGeo(hr * 0.105, 8, 6), -0.34, 0.525, 0.92, 0.8, 1.15, 0.6, 0.12, 0.1, 0.34);
      hp(sphGeo(hr * 0.105, 8, 6), 0.02, 0.515, 0.95, 0.85, 1.15, 0.6, 0.1, 0, -0.1);
      hp(sphGeo(hr * 0.105, 8, 6), 0.36, 0.525, 0.91, 0.8, 1.12, 0.6, 0.12, -0.1, -0.34);
      [-1, 1].forEach(function (sd) {
        hp(sphGeo(hr * 0.11, 8, 6), sd * 0.90, -0.06, 0.16, 0.65, 1.3, 0.7);
      });
    }
    hairGroup.traverse(function (o) { if (o.isMesh && !o.userData.isOutline) o.userData.role = 'hair'; });

    /* ---------- 선글라스 (착용 ON/OFF) ---------- */
    var sunglassesG = new THREE.Group(); sunglassesG.name = 'sunglasses'; sunglassesG.visible = !!c.sunglasses; head.add(sunglassesG);
    [-1, 1].forEach(function (sd) {
      var lens = new THREE.Mesh(sphGeo(hr * 0.27, 12, 8), M.glass);
      lens.scale.set(1.15, 0.74, 0.32);
      lens.position.set(sd * hr * 0.36, hr * 0.14, hr * 0.90);
      lens.rotation.y = -sd * 0.38;
      sunglassesG.add(lens);
      var hl = new THREE.Mesh(sphGeo(hr * 0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
      hl.position.set(sd * hr * 0.28, hr * 0.20, hr * 1.01); hl.scale.set(1.2, 0.5, 0.2); sunglassesG.add(hl);
      var temple = new THREE.Mesh(new THREE.BoxGeometry(0.022 * s, 0.02 * s, 0.15 * s), M.glass);
      temple.position.set(sd * hr * 0.76, hr * 0.17, hr * 0.42); temple.rotation.y = sd * 0.2; sunglassesG.add(temple);
    });
    var sgBridge = new THREE.Mesh(new THREE.BoxGeometry(0.035 * s, 0.012 * s, 0.014 * s), M.glass);
    sgBridge.position.set(0, hr * 0.16, hr * 0.99); sunglassesG.add(sgBridge);
    sunglassesG.traverse(function (o) { if (o.isMesh) o.userData.role = 'sunglasses'; });

    /* ---------- 모자 (캡 / 바이저 / 벙거지 / 없음) ---------- */
    var hatG = new THREE.Group(); hatG.name = 'hat-' + c.hat; head.add(hatG);
    function hatPiece(mesh, radius) {
      mesh.userData.role = 'hat';
      addOutline(mesh, M.outline, ot, radius);
      hatG.add(mesh);
      return mesh;
    }
    if (c.hat === 'cap') {
      // 딥그린 볼캡 — 눈·눈썹보다 높게 앉아 얼굴을 가리지 않음
      var dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.08, 20, 10, 0, PI * 2, 0, PI * 0.5), M.hat);
      dome.scale.set(1.03, 0.80, 1.05); dome.position.set(0, hr * 0.62, -hr * 0.04);
      hatPiece(dome, hr * 1.08);
      var brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.96, hr * 0.96, hr * 0.055, 16, 1, false, -PI / 2, PI), M.hat);
      brim.scale.set(1.0, 1, 1.22); brim.position.set(0, hr * 0.66, hr * 0.13); brim.rotation.x = 0.05;
      hatPiece(brim, hr * 0.96);
      var btn = new THREE.Mesh(sphGeo(hr * 0.10, 8, 6), M.hatDark);
      btn.position.set(0, hr * 1.50, -hr * 0.04); hatPiece(btn, hr * 0.10);
      // 앞면 로고 자수 느낌의 골드 점
      var logo = new THREE.Mesh(sphGeo(hr * 0.07, 8, 6), M.trim);
      logo.scale.set(1.4, 0.9, 0.5); logo.position.set(0, hr * 0.88, hr * 1.01); hatG.add(logo);
    } else if (c.hat === 'visor') {
      // 크림 선바이저 — 머리 위는 트여 있고 띠 + 챙만
      var band = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.055, hr * 1.075, hr * 0.21, 22, 1, true), M.hat);
      band.scale.set(1.0, 1, 1.02); band.position.set(0, hr * 0.665, -hr * 0.02);
      hatG.add(band); band.userData.role = 'hat';
      var bandTrim = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.06, hr * 0.032, 6, 22), M.hatDark);
      bandTrim.rotation.x = PI / 2; bandTrim.position.set(0, hr * 0.567, -hr * 0.02); hatG.add(bandTrim);
      var vbrim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.97, hr * 0.97, hr * 0.065, 16, 1, false, -PI / 2, PI), M.hat);
      vbrim.scale.set(1.0, 1, 1.30); vbrim.position.set(0, hr * 0.60, hr * 0.12); vbrim.rotation.x = 0.075;
      hatPiece(vbrim, hr * 0.97);
    } else if (c.hat === 'bucket') {
      // 크림 벙거지 — 크라운 + 둘레 챙
      var crown = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.86, hr * 1.06, hr * 0.52, 20, 1, false), M.hat);
      crown.position.set(0, hr * 0.92, -hr * 0.02); hatPiece(crown, hr * 1.06);
      var crownTop = new THREE.Mesh(sphGeo(hr * 0.86, 16, 8), M.hat);
      crownTop.scale.set(1, 0.32, 1); crownTop.position.set(0, hr * 1.18, -hr * 0.02);
      hatG.add(crownTop);
      var bbrim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.32, hr * 1.52, hr * 0.08, 22), M.hat);
      bbrim.position.set(0, hr * 0.64, 0); hatPiece(bbrim, hr * 1.52);
      var hatBand = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.05, hr * 0.035, 6, 20), M.hatDark);
      hatBand.rotation.x = PI / 2; hatBand.position.set(0, hr * 0.74, -hr * 0.02); hatG.add(hatBand);
    }
    var hatParts = 0;
    hatG.traverse(function (o) { if (o.isMesh) { o.userData.role = 'hat'; hatParts++; } });

    /* ---------- 어깨 마커 · 팔다리 (캡슐/테이퍼드 실루엣 + 아웃라인) ---------- */
    var shoulderL = new THREE.Vector3(+shoulderW, 0.44 * s, 0);
    var shoulderR = new THREE.Vector3(-shoulderW, 0.44 * s, 0);

    var parts = {};
    // 위팔 = 흰 반팔 소매 (어깨 굵고 팔꿈치로 갈수록 가늘게)
    var sleeveGeo = unitTaperGeo(0.057 * s, 0.045 * s, 12);
    parts.upperL = new THREE.Mesh(sleeveGeo, M.shirt); parts.upperR = new THREE.Mesh(sleeveGeo, M.shirt);
    var foreGeo = unitTaperGeo(0.042 * s, 0.032 * s, 12);
    parts.foreL = new THREE.Mesh(foreGeo, M.skin); parts.foreR = new THREE.Mesh(foreGeo, M.skin);
    parts.elbowL = new THREE.Mesh(sphGeo(0.051 * s, 10, 8), M.shirt);
    parts.elbowR = new THREE.Mesh(sphGeo(0.051 * s, 10, 8), M.shirt);
    parts.handL = new THREE.Mesh(sphGeo(0.045 * s, 10, 8), M.glove);
    parts.handR = new THREE.Mesh(sphGeo(0.045 * s, 10, 8), M.glove);
    parts.handL.scale.set(0.86, 1.14, 0.92); parts.handR.scale.set(0.86, 1.14, 0.92);
    parts.shoulderL = new THREE.Mesh(sphGeo(0.064 * s, 12, 9), M.shirt);
    parts.shoulderR = new THREE.Mesh(sphGeo(0.064 * s, 12, 9), M.shirt);
    [parts.shoulderL, parts.shoulderR, parts.upperL, parts.upperR, parts.foreL, parts.foreR, parts.elbowL, parts.elbowR, parts.handL, parts.handR].forEach(function (m) { m.userData.role = 'arm'; root.add(m); });
    addOutlineLimb(parts.upperL, M.outline, ot, 0.057 * s); addOutlineLimb(parts.upperR, M.outline, ot, 0.057 * s);
    addOutlineLimb(parts.foreL, M.outline, ot, 0.042 * s); addOutlineLimb(parts.foreR, M.outline, ot, 0.042 * s);
    addOutline(parts.elbowL, M.outline, ot, 0.051 * s); addOutline(parts.elbowR, M.outline, ot, 0.051 * s);
    addOutline(parts.handL, M.outline, ot, 0.045 * s); addOutline(parts.handR, M.outline, ot, 0.045 * s);
    addOutline(parts.shoulderL, M.outline, ot, 0.064 * s); addOutline(parts.shoulderR, M.outline, ot, 0.064 * s);

    // 다리 (스커트면 맨다리 피부, 바지면 바지색)
    var legMat = isSkirt ? M.skin : M.pants;
    var thighGeo = unitTaperGeo(0.078 * s, 0.055 * s, 12);
    var shinGeo = unitTaperGeo(0.052 * s, 0.038 * s, 12);
    var kneeR = isSkirt ? 0.042 * s : 0.053 * s;
    parts.thighL = new THREE.Mesh(thighGeo, legMat); parts.thighR = new THREE.Mesh(thighGeo, legMat);
    parts.shinL = new THREE.Mesh(shinGeo, legMat); parts.shinR = new THREE.Mesh(shinGeo, legMat);
    parts.kneeL = new THREE.Mesh(sphGeo(kneeR, 10, 8), legMat);
    parts.kneeR = new THREE.Mesh(sphGeo(kneeR, 10, 8), legMat);
    [parts.thighL, parts.thighR, parts.shinL, parts.shinR, parts.kneeL, parts.kneeR].forEach(function (m) { m.userData.role = 'leg'; root.add(m); });
    addOutlineLimb(parts.thighL, M.outline, ot, 0.078 * s); addOutlineLimb(parts.thighR, M.outline, ot, 0.078 * s);
    addOutlineLimb(parts.shinL, M.outline, ot, 0.052 * s); addOutlineLimb(parts.shinR, M.outline, ot, 0.052 * s);
    addOutline(parts.kneeL, M.outline, ot, kneeR); addOutline(parts.kneeR, M.outline, ot, kneeR);

    // 신발 (둥근 캡슐형)
    var shoeGeo = new THREE.CapsuleGeometry(0.068 * s, 0.17 * s, 4, 10);
    var soleGeo = new THREE.CapsuleGeometry(0.074 * s, 0.18 * s, 3, 10);
    function foot(x, yaw) {
      var g = new THREE.Group();
      var so = new THREE.Mesh(soleGeo, M.sole); so.rotation.x = PI / 2; so.scale.set(1, 1, 0.55); so.position.set(0, -0.008 * s, 0.03 * s); g.add(so);
      var sh = new THREE.Mesh(shoeGeo, M.shoe); sh.rotation.x = PI / 2; sh.scale.set(1, 1, 0.88); sh.position.set(0, 0.042 * s, 0.03 * s); g.add(sh);
      g.position.set(x, 0.045 * s, 0.03); g.rotation.y = yaw; g.userData.role = 'foot'; root.add(g);
      return g;
    }
    parts.footL = foot(+0.162 * s, 0.16);
    parts.footR = foot(-0.162 * s, -0.12);

    // 클럽 (색상: 헤드·샤프트·포인트·그립)
    var club = new THREE.Group(); root.add(club);
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013 * s, 0.016 * s, 0.72 * s, 8), M.clubShaft);
    shaft.position.y = 0.36 * s; club.add(shaft);
    var grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * s, 0.022 * s, 0.2 * s, 8), M.clubGrip);
    grip.position.y = 0.09 * s; club.add(grip);
    var headG = new THREE.Group(); headG.position.y = 0.75 * s; club.add(headG);
    var headMesh = new THREE.Mesh(sphGeo(0.074 * s, 14, 10), M.clubHead);
    headMesh.scale.set(0.95, 0.64, 1.28);
    headMesh.position.set(0, 0, 0.035 * s); headMesh.userData.role = 'clubHead'; headG.add(headMesh);
    addOutline(headMesh, M.outline, ot * 0.8, 0.074 * s);
    var face = new THREE.Mesh(new THREE.BoxGeometry(0.092 * s, 0.058 * s, 0.025 * s), M.clubAccent);
    face.position.set(0, 0, 0.125 * s); headG.add(face);
    var neckClub = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * s, 0.03 * s, 0.05 * s, 8), M.clubAccent);
    neckClub.position.y = -0.03 * s; headG.add(neckClub);

    var g = {
      root: root, torso: torso, head: head, pelvis: pelvis, club: club, shadow: shadow, hatGroup: hatG, sunglassesGroup: sunglassesG,
      parts: parts, M: M, scale: scale, shoulderW: shoulderW, shoulderL: shoulderL, shoulderR: shoulderR,
      custom: c, applied: spec
    };
    // 실제 메시에 반영된 값 (테스트·디버그용 — 커스텀 세팅과 100% 일치 검증)
    g.modelInfo = {
      spec: spec,
      scale: scale, headScale: headScale,
      hairStyle: spec.hairStyle, hairHex: '#' + M.hair.color.getHexString(),
      hatType: c.hat, hatParts: hatParts, hatHex: '#' + M.hat.color.getHexString(), hatDarkHex: '#' + M.hatDark.color.getHexString(),
      sunglasses: !!c.sunglasses, sunglassesVisible: sunglassesG.visible,
      vestHex: '#' + M.vest.color.getHexString(), pantsHex: '#' + M.pants.color.getHexString(),
      shirtHex: '#' + M.shirt.color.getHexString(), skinHex: '#' + M.skin.color.getHexString(),
      bodyStyle: spec.bodyStyle,
      clubHeadHex: '#' + M.clubHead.color.getHexString(), clubShaftHex: '#' + M.clubShaft.color.getHexString(),
      clubAccentHex: '#' + M.clubAccent.color.getHexString(), clubGripHex: '#' + M.clubGrip.color.getHexString(),
      style: 'toon', faceTexture: !!faceTex, outline: true,
      hairHi: true, clothShading: true, contactShadow: 3, proportions: 'v2-slim'
    };
    root.userData.modelInfo = g.modelInfo;

    // 포즈 적용 (v1.3: IK·스윙 수학 유지 + 미리보기 전용 '어깨에 클럽 멘' 포즈 추가)
    g.updatePose = function (st) {
      var b = clamp01(st.sw || 0), f = clamp01(st.fin || 0);
      var t = st.t || 0;
      var idle = (st.phase === 'address' || st.phase === 'idle') && b < 0.01 && f < 0.01;
      var breath = idle ? Math.sin(t * 1.7) * 0.006 : 0;
      var lean = 0.30 + 0.04 * b - 0.24 * f;
      if (age === 'senior') lean += 0.05;
      if (st.preview) lean = 0.035 + breath * 0.5;
      var yaw = -0.55 * b + 0.52 * f;
      var roll = 0.05 * b - 0.10 * f;
      if (st.preview) { yaw = 0.06; roll = 0.035; }
      var hipY = (0.92 - 0.05 - 0.015 * b + 0.03 * f + breath) * s;

      torso.position.set(0, hipY, 0);
      torso.rotation.set(lean, yaw, roll, 'YXZ');
      pelvis.position.set(0, hipY - 0.02 * s, 0);
      pelvis.rotation.y = yaw * 0.30;

      var SL = _v2.copy(shoulderL).clone().applyQuaternion(torso.quaternion).add(torso.position);
      var SR = _v3.copy(shoulderR).clone().applyQuaternion(torso.quaternion).add(torso.position);
      var l1 = 0.27 * s, l2 = 0.265 * s;

      if (st.preview) {
        // 내 골퍼 미리보기: 오른손으로 클럽을 어깨에 멋지게 메고, 왼손은 허리에
        var GR = new THREE.Vector3(-0.13 * s, 0.36 * s, 0.26 * s).applyQuaternion(torso.quaternion).add(torso.position);
        var GL = new THREE.Vector3(0.16 * s, 0.07 * s, 0.14 * s).applyQuaternion(torso.quaternion).add(torso.position);
        var eR = new THREE.Vector3(), eL = new THREE.Vector3();
        solveTwoBone(SR, GR, l1, l2, new THREE.Vector3(-0.86, -0.42, -0.28).applyQuaternion(torso.quaternion), eR);
        solveTwoBone(SL, GL, l1, l2, new THREE.Vector3(0.92, -0.12, -0.36).applyQuaternion(torso.quaternion), eL);
        orientSegment(parts.upperR, SR, eR); orientSegment(parts.upperL, SL, eL);
        orientSegment(parts.foreR, eR, GR); orientSegment(parts.foreL, eL, GL);
        parts.elbowR.position.copy(eR); parts.elbowL.position.copy(eL);
        parts.handR.position.copy(GR); parts.handL.position.copy(GL);
        parts.handR.rotation.set(0.4, 0, 0.5); parts.handL.rotation.set(0, 0, 0);
        // 클럽: 오른손 그립에서 오른쪽 어깨 뒤 위로 비스듬히
        var pdir = new THREE.Vector3(-0.34, 0.56, -0.76).normalize().applyQuaternion(torso.quaternion);
        club.position.copy(GR);
        club.quaternion.setFromUnitVectors(UP, pdir);
        parts.shoulderL.position.copy(SL); parts.shoulderR.position.copy(SR);
        g.lastGrip = GR; g.lastClubDir = pdir;
      } else {
        // 그립 목표(몸통 좌표) — 어깨에서 팔 길이(0.535s) 안쪽으로 여유 있게
        var ax = 0, ay = 0.16, az = 0.36;
        var bx = -0.14, by = 0.46, bz = 0.22;
        var fx = 0.14, fy = 0.44, fz = 0.24;
        var gxv = ax + (bx - ax) * b + (fx - ax) * f;
        var gyv = ay + (by - ay) * b + (fy - ay) * f;
        var gzv = az + (bz - az) * b + (fz - az) * f;
        var G = _v1.set(gxv * s, gyv * s, gzv * s).applyQuaternion(torso.quaternion).add(torso.position).clone();

        // 팔 IK — 팔꿈치는 몸 바깥·아래쪽으로 자연스럽게
        var hintL = new THREE.Vector3(0.82, -0.52, -0.22).applyQuaternion(torso.quaternion);
        var hintR = new THREE.Vector3(-0.82, -0.52, -0.22).applyQuaternion(torso.quaternion);
        var eL2 = new THREE.Vector3(), eR2 = new THREE.Vector3();
        solveTwoBone(SL, G, l1, l2, hintL, eL2);
        solveTwoBone(SR, G, l1, l2, hintR, eR2);
        orientSegment(parts.upperL, SL, eL2);
        orientSegment(parts.upperR, SR, eR2);
        orientSegment(parts.foreL, eL2, G);
        orientSegment(parts.foreR, eR2, G);
        parts.elbowL.position.copy(eL2); parts.elbowR.position.copy(eR2);
        parts.handL.position.copy(G).add(new THREE.Vector3(0, 0.03 * s, 0));
        parts.handR.position.copy(G).add(new THREE.Vector3(0, -0.03 * s, 0));
        parts.handL.rotation.set(0, 0, 0); parts.handR.rotation.set(0, 0, 0);
        parts.shoulderL.position.copy(SL); parts.shoulderR.position.copy(SR);

        // 클럽 방향 (몸통 좌표) — 어드레스 → 백스윙 / 피니시
        var dax = 0, day = -0.80, daz = 0.60;
        var dbx = -0.18, dby = 0.70, dbz = -0.64;
        var dfx = 0.26, dfy = 0.72, dfz = -0.60;
        var dir = new THREE.Vector3(
          dax + (dbx - dax) * b + (dfx - dax) * f,
          day + (dby - day) * b + (dfy - day) * f,
          daz + (dbz - daz) * b + (dfz - daz) * f
        ).applyQuaternion(torso.quaternion).normalize();
        club.position.copy(G);
        club.quaternion.setFromUnitVectors(UP, dir);
        g.lastGrip = G; g.lastClubDir = dir;
      }

      // 다리 IK (발 고정)
      var hipJointY = hipY - 0.05 * s;
      var hipL = new THREE.Vector3(+0.094 * s, hipJointY, 0);
      var hipR = new THREE.Vector3(-0.094 * s, hipJointY, 0);
      var ankL = new THREE.Vector3(+0.162 * s, 0.13 * s, 0.02);
      var ankR = new THREE.Vector3(-0.162 * s, 0.13 * s, 0.02);
      var tl = 0.42 * s, sl = 0.41 * s;
      var kL = new THREE.Vector3(), kR = new THREE.Vector3();
      solveTwoBone(hipL, ankL, tl, sl, new THREE.Vector3(0.15, 0.1, 1), kL);
      solveTwoBone(hipR, ankR, tl, sl, new THREE.Vector3(-0.15, 0.1, 1), kR);
      orientSegment(parts.thighL, hipL, kL); orientSegment(parts.thighR, hipR, kR);
      orientSegment(parts.shinL, kL, ankL); orientSegment(parts.shinR, kR, ankR);
      parts.kneeL.position.copy(kL); parts.kneeR.position.copy(kR);
      parts.footL.position.set(+0.162 * s, 0.045 * s, 0.03);
      parts.footR.position.set(-0.162 * s, 0.045 * s, 0.03);
    };
    g.updatePose({ sw: 0, fin: 0, phase: 'address', t: 0 });
    return g;
  }

  /* ---------- 심판 캐릭터 ---------- */
  function buildReferee() {
    var M = {
      navy: new THREE.MeshLambertMaterial({ color: 0x223A5C }),
      shirt: new THREE.MeshLambertMaterial({ color: 0xF5F1E3 }),
      pants: new THREE.MeshLambertMaterial({ color: 0x2B3037 }),
      skin: new THREE.MeshLambertMaterial({ color: 0xF0C9A4 }),
      shoe: new THREE.MeshLambertMaterial({ color: 0xFFFFFF }),
      badge: new THREE.MeshBasicMaterial({ color: 0xD4AF37 }),
      shadow: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })
    };
    var root = new THREE.Group();
    var sh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 14), M.shadow);
    sh.rotation.x = -PI / 2; sh.position.y = 0.025; root.add(sh);
    // 다리
    [-0.1, 0.1].forEach(function (x) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.8, 8), M.pants);
      leg.position.set(x, 0.45, 0); root.add(leg);
      var shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.26), M.shoe);
      shoe.position.set(x, 0.05, 0.05); root.add(shoe);
    });
    // 몸통(네이비 조끼)
    var chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.3, 4, 10), M.navy);
    chest.scale.set(1.12, 1, 0.72); chest.position.y = 1.08; root.add(chest);
    var collar = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.08, 10, 1, true), M.shirt);
    collar.rotation.x = PI; collar.position.set(0, 1.36, 0.02); root.add(collar);
    // 배지 (가슴)
    var badge = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), M.badge);
    badge.position.set(0.07, 1.17, 0.135); root.add(badge);
    // 팔 (한 손은 뻗어 신호)
    var armL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.56, 8), M.shirt);
    armL.position.set(0.24, 1.08, 0.06); armL.rotation.z = 0.45; armL.rotation.x = -0.5; root.add(armL);
    var handL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M.skin);
    handL.position.set(0.4, 1.3, 0.2); root.add(handL);
    var armR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.52, 8), M.shirt);
    armR.position.set(-0.22, 1.02, 0); armR.rotation.z = -0.16; root.add(armR);
    // 머리 + 네이비 캡
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 10), M.skin);
    head.position.set(0, 1.5, 0.01); root.add(head);
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.134, 14, 10), new THREE.MeshLambertMaterial({ color: 0x2B2320 }));
    hair.scale.set(1.02, 0.9, 1); hair.position.set(0, 1.54, -0.03); root.add(hair);
    var cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 8, 0, PI * 2, 0, PI * 0.52), M.navy);
    cap.scale.set(1.04, 0.86, 1.04); cap.position.set(0, 1.55, 0); root.add(cap);
    var brim = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.022, 0.16), M.navy);
    brim.position.set(0, 1.565, 0.16); brim.rotation.x = 0.16; root.add(brim);
    // 호루라기 끈
    var lanyard = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 5, 14), M.badge);
    lanyard.position.set(0, 1.33, 0.06); lanyard.rotation.x = 1.05; root.add(lanyard);
    root.userData.idle = 0;
    return root;
  }

  /* ============================================================
     메인 3D 컨트롤러
     ============================================================ */
  function create(container, opts) {
    opts = opts || {};
    if (!container) return null;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (e) { return null; }
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    if ('outputColorSpace' in renderer) { /* r149: outputEncoding 사용 안 함 */ }
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xD9EEF0, 42, 540);
    var camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
    camera.position.set(0, 5.2, 6.0);

    var hemi = new THREE.HemisphereLight(0xF0F7FF, 0x86A078, 0.56);
    scene.add(hemi);
    var sunLight = new THREE.DirectionalLight(0xFFF8E0, 0.62);
    sunLight.position.set(42, 82, -38);
    scene.add(sunLight);
    var playerLight = new THREE.PointLight(0xFFE4AE, 0, 26);
    playerLight.position.set(0, 3.2, 0);
    scene.add(playerLight);
    // v2.0: 골퍼·필드 실루엣을 살려주는 림라이트(뒤쪽 위 골드) + 쿨톤 보조광
    var rimLight = new THREE.DirectionalLight(0xFFE9C0, 0.55);
    rimLight.position.set(-36, 28, 46);
    scene.add(rimLight);
    var fillLight = new THREE.DirectionalLight(0xCFE8FF, 0.18);
    fillLight.position.set(32, 14, 40);
    scene.add(fillLight);

    // ---- 하늘 돔 (정점 색 그라데이션) ----
    var skyGeo = new THREE.SphereGeometry(430, 24, 12);
    skyGeo = skyGeo.toNonIndexed();
    var skyColors = new Float32Array(skyGeo.attributes.position.count * 3);
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
    var skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    var skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // 해/달
    var sunMesh = new THREE.Mesh(new THREE.SphereGeometry(11, 16, 12), new THREE.MeshBasicMaterial({ fog: false }));
    scene.add(sunMesh);
    var sunHalo = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, fog: false, depthWrite: false }));
    scene.add(sunHalo);

    // 별 (야간)
    var starGeo = new THREE.BufferGeometry();
    var starPos = new Float32Array(150 * 3);
    var srng = E.makeRng(20261224);
    for (var si = 0; si < 150; si++) {
      var az = srng() * PI * 2, el = 0.12 + srng() * 1.25;
      starPos[si * 3] = Math.cos(az) * Math.cos(el) * 400;
      starPos[si * 3 + 1] = Math.sin(el) * 400;
      starPos[si * 3 + 2] = Math.sin(az) * Math.cos(el) * 400;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    var starMat = new THREE.PointsMaterial({ color: 0xFFFFFF, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    var stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // 구름
    var clouds = new THREE.Group();
    var cloudMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.92, fog: false });
    var cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    var crng = E.makeRng(9917);
    var cloudSpots = [[-78, 40, -190], [-20, 52, -230], [52, 44, -205], [104, 36, -170], [-130, 34, -170], [20, 30, -160]];
    cloudSpots.forEach(function (cp) {
      var cg = new THREE.Group();
      for (var cj = 0; cj < 5; cj++) {
        var puff = new THREE.Mesh(cloudGeo, cloudMat);
        var rad = 9 + crng() * 7;
        puff.scale.set(rad * 1.9, rad * 0.6, rad * 1.1);
        puff.position.set((cj - 2) * 11 + crng() * 5, crng() * 3, crng() * 4);
        cg.add(puff);
      }
      cg.position.set(cp[0], cp[1], cp[2]);
      cg.userData.baseX = cp[0]; cg.userData.baseY = cp[1]; cg.userData.ph = clouds.children.length * 1.7;
      clouds.add(cg);
    });
    scene.add(clouds);

    // ---- 상태 ----
    var S = {
      theme: makeTheme('spring', 'day'),
      hole: null, holeGroup: null, refs: null, courseId: 'A',
      golfer: null, ref: null,
      aim: 0, power: 0, needPower: null, phase: 'address', sw: 0, fin: 0, tSw: 0, tFin: 0,
      t: 0, flagOut: true, activeBallId: 'me',
      camMode: 'aim', camPos: new THREE.Vector3(0, 3, 7), camLook: new THREE.Vector3(0, 1, -8),
      camPosT: new THREE.Vector3(0, 3, 7), camLookT: new THREE.Vector3(0, 1, -8),
      camBlend: 5.5, orbit: 0, holeBaseY: 0,
      ballsGroup: null, ballMeshes: {}, ballShadow: null, activeBall: null,
      flight: null, trail: null, trailPts: [], trailFade: 0,
      particles: null, pData: null,
      raf: 0, running: false, lastMs: 0, disposed: false,
      aimGroup: null, obstacles: [], shortGame: false, shotMode: 'full'
    };

    // 공통 오브젝트: 공들/그림자/트레일
    S.ballsGroup = new THREE.Group(); scene.add(S.ballsGroup);
    S.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.13, 18), new THREE.MeshBasicMaterial({ color: 0x031A10, transparent: true, opacity: 0.38, depthWrite: false }));
    S.ballShadow.rotation.x = -PI / 2; scene.add(S.ballShadow);

    // v1.2 공 회전(스핀)이 눈에 보이도록 줄무늬 공 텍스처 (색은 material.color로 유지)
    var ballSpinTex = (function () {
      var cv = document.createElement('canvas'); cv.width = 64; cv.height = 32;
      var g = cv.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 32);
      g.strokeStyle = 'rgba(70,70,70,0.42)'; g.lineWidth = 2;
      for (var i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 8 + 4); g.lineTo(64, i * 8 + 4); g.stroke(); }
      g.fillStyle = 'rgba(50,50,50,0.5)'; g.beginPath(); g.arc(32, 16, 3.2, 0, Math.PI * 2); g.fill();
      var t = new THREE.CanvasTexture(cv);
      if (THREE.RepeatWrapping) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
      return t;
    })();
    S.ballSpinTex = ballSpinTex;

    // 궤적 트레일 (흰색 잔상)
    var trailGeo = new THREE.BufferGeometry();
    var trailArr = new Float32Array(90 * 3);
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailArr, 3));
    trailGeo.setDrawRange(0, 0);
    var trailMat = new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.0, depthWrite: false });
    S.trail = new THREE.Line(trailGeo, trailMat);
    S.trail.frustumCulled = false;
    scene.add(S.trail);
    S.trailArr = trailArr;
    // v2.0: 빛나는 흰색/골드 잔상 트레일 — 라인 위에 더하는(additive) 골드 글로우 + 화이트 코어 포인트
    var glowGeo = new THREE.BufferGeometry();
    var glowArr = new Float32Array(90 * 3);
    glowGeo.setAttribute('position', new THREE.BufferAttribute(glowArr, 3));
    glowGeo.setDrawRange(0, 0);
    var trailGlowMat = new THREE.PointsMaterial({ map: makeDotTexture(), color: 0xFFE27A, size: 0.40, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    var trailGlow = new THREE.Points(glowGeo, trailGlowMat);
    trailGlow.frustumCulled = false; scene.add(trailGlow);
    var trailCoreMat = new THREE.PointsMaterial({ map: makeDotTexture(), color: 0xFFFFFF, size: 0.24, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    var trailCore = new THREE.Points(glowGeo, trailCoreMat);
    trailCore.frustumCulled = false; scene.add(trailCore);
    S.trailGlow = trailGlow; S.trailCore = trailCore; S.trailGlowArr = glowArr;

    // 착지 링 + 조준선 + 롤 점선
    var aimGroup = new THREE.Group(); scene.add(aimGroup); S.aimGroup = aimGroup;
    var ringOuter = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.08, 36), new THREE.MeshBasicMaterial({ color: 0xFFD34D, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
    ringOuter.rotation.x = -PI / 2; ringOuter.position.y = 0.06; aimGroup.add(ringOuter);
    var ringInner = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshBasicMaterial({ color: 0xFFD34D, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    ringInner.rotation.x = -PI / 2; ringInner.position.y = 0.055; aimGroup.add(ringInner);
    var ringStop = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.42, 24), new THREE.MeshBasicMaterial({ color: 0xF8F4E8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ringStop.rotation.x = -PI / 2; ringStop.position.y = 0.06; aimGroup.add(ringStop);
    S.ring = { group: aimGroup, outer: ringOuter, inner: ringInner, stop: ringStop };

    var aimLineGeo = new THREE.BufferGeometry();
    aimLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 3), 3));
    var aimLineMat = new THREE.LineDashedMaterial({ color: 0xF8F4E8, dashSize: 0.55, gapSize: 0.4, transparent: true, opacity: 0.85, depthWrite: false });
    var aimLine = new THREE.Line(aimLineGeo, aimLineMat);
    aimLine.frustumCulled = false; scene.add(aimLine);
    S.aimLine = aimLine;

    var rollLineGeo = new THREE.BufferGeometry();
    rollLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 3), 3));
    var rollLineMat = new THREE.LineDashedMaterial({ color: 0xFFD34D, dashSize: 0.42, gapSize: 0.32, transparent: true, opacity: 0.95, depthWrite: false });
    var rollLine = new THREE.Line(rollLineGeo, rollLineMat);
    rollLine.frustumCulled = false; scene.add(rollLine);
    S.rollLine = rollLine;

    // 파티클
    var dotTex = makeDotTexture();
    var PCOUNT = 160;
    var pGeo = new THREE.BufferGeometry();
    S.pData = { pos: new Float32Array(PCOUNT * 3), seed: new Float32Array(PCOUNT) };
    pGeo.setAttribute('position', new THREE.BufferAttribute(S.pData.pos, 3));
    var pMat = new THREE.PointsMaterial({ size: 0.3, map: dotTex, color: 0xFFC4D6, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true });
    S.particles = new THREE.Points(pGeo, pMat);
    S.particles.frustumCulled = false;
    scene.add(S.particles);
    var prng = E.makeRng(777);
    for (var pi = 0; pi < PCOUNT; pi++) {
      S.pData.pos[pi * 3] = (prng() - 0.5) * 70;
      S.pData.pos[pi * 3 + 1] = prng() * 14 + 0.5;
      S.pData.pos[pi * 3 + 2] = 8 - prng() * 60;
      S.pData.seed[pi] = prng();
    }

    // 골퍼/심판
    var golfer = buildGolfer(E.defaultCustom());
    scene.add(golfer.root);
    S.golfer = golfer;
    S.ref = buildReferee();
    S.ref.visible = false;
    scene.add(S.ref);

    function resize() {
      if (S.disposed) return;
      var w = container.clientWidth || 390, h = container.clientHeight || 844;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();

    /* ---------- 테마 적용 ---------- */
    function applyTheme(season, time) {
      var th = makeTheme(season, time);
      S.theme = th;
      scene.fog.color.copy(th.fog); scene.fog.near = th.fogNear; scene.fog.far = th.fogFar;
      hemi.color.copy(th.hemiSky); hemi.groundColor.copy(th.hemiGround); hemi.intensity = th.hemiInt;
      sunLight.color.copy(th.sun); sunLight.intensity = th.sunInt;
      var sd = new THREE.Vector3(th.sunDir[0], th.sunDir[1], th.sunDir[2]).normalize();
      sunLight.position.copy(sd).multiplyScalar(90);
      sunMesh.position.copy(sd).multiplyScalar(360);
      sunMesh.material.color.copy(th.sun);
      sunMesh.scale.setScalar(th.sunScale || 1);
      sunHalo.position.copy(sd).multiplyScalar(360);
      sunHalo.material.color.copy(th.sun);
      sunHalo.material.opacity = th.night ? 0.28 : 0.2;
      starMat.opacity = th.star;
      cloudMat.color.copy(th.cloud);
      cloudMat.opacity = time === 'sunset' ? 0.88 : 0.94;
      clouds.children.forEach(function (c) { c.visible = time !== 'night'; });

      // 하늘 돔 정점 색 (horizon → mid → top 3단 그라데이션)
      var pos = skyGeo.attributes.position;
      var col = skyGeo.attributes.color;
      for (var i = 0; i < pos.count; i++) {
        var y = pos.getY(i) / 430;
        var t = clamp01((y + 0.02) / 0.55);
        var c;
        if (t < 0.34) c = th.skyHorizon.clone().lerp(th.skyMid, t / 0.34);
        else c = th.skyMid.clone().lerp(th.skyTop, Math.pow((t - 0.34) / 0.66, 0.85));
        if (y < 0) c.lerp(th.rough, clamp01(-y * 2.2));
        col.setXYZ(i, c.r, c.g, c.b);
      }
      col.needsUpdate = true;

      // 파티클
      S.particles.material.color.copy(th.particle.color);
      S.particles.material.size = th.particle.size;

      // 홀 오브젝트 색
      var R = S.refs;
      if (R) {
        R.fringeMat.color.copy(th.fringe);
        R.sandRimMat.color.copy(mix('#FFF6E0', th.tint, th.tintAmt * 0.5));
        R.trunkMat.color.copy(th.trunk);
        R.foliageMats.forEach(function (m, i) { m.color.copy(th.foliage[i % th.foliage.length]); });
        R.mountainFarMat.color.copy(th.mountainFar);
        R.mountainNearMat.color.copy(th.mountainNear);
        R.snowMats.forEach(function (m) { m.visible = th.snow > 0; });
        R.poleBulbMat.color.copy(th.night ? new THREE.Color(0xFFE6A8) : new THREE.Color(0xBFC7CC));
        R.windowMat.color.copy(th.night ? new THREE.Color(0xFFD98A) : new THREE.Color(0x9FC0D0));
        R.lightPoles.forEach(function (pl) { pl.intensity = 1.55 * th.poleGlow; });
        R.bushMats.forEach(function (m, i) { m.color.copy(th.foliage[i % th.foliage.length]); });
        // 512×512 잔디·모래 텍스처 다시 그리기
        if (R.fairCv) paintStripedGrass(R.fairCv, th.fairLight, th.fairDark, 8, 101);
        if (R.roughCv) paintRoughGrass(R.roughCv, th.rough, 202);
        if (R.greenCv) paintStripedGrass(R.greenCv, th.greenLight, th.greenDark, 8, 303);
        if (R.sandCv) paintSand(R.sandCv, th.sand, null, 404);
        if (R.matCv) paintTurfMat(R.matCv, mix(th.fringe, '#0B3D2E', 0.45), mix(th.fringe, '#FFFFFF', 0.28), 505);
        if (R.teeBoxCv) paintStripedGrass(R.teeBoxCv, mix(th.fairLight, th.fringe, 0.5), mix(th.fairDark, th.fringe, 0.35), 4, 606);
        if (R.teeBoxTex) R.teeBoxTex.needsUpdate = true;
        if (R.poleHalos) R.poleHalos.forEach(function (sp) { sp.material.opacity = 0.9 * th.poleGlow; sp.visible = th.poleGlow > 0.05; });
        if (R.fairTex) R.fairTex.needsUpdate = true;
        if (R.roughTex) R.roughTex.needsUpdate = true;
        if (R.greenTex) R.greenTex.needsUpdate = true;
        if (R.sandTex) R.sandTex.needsUpdate = true;
        if (R.matTex) R.matTex.needsUpdate = true;
        // 클럽하우스 지붕·벽
        R.roofMat.color.copy(mix('#14543D', th.skyTop, 0.14));
        R.wallMat.color.copy(mix('#F6ECD4', th.tint, th.tintAmt * 0.5));
      }
      playerLight.intensity = th.night ? 1.35 : 0;
      rimLight.intensity = th.night ? 0.4 : (time === 'sunset' ? 0.72 : 0.55);
      rimLight.color.copy(th.night ? new THREE.Color(0xBFD8FF) : new THREE.Color(0xFFE9C0));
      fillLight.intensity = th.night ? 0.1 : 0.18;
    }

    /* ---------- 홀 만들기 ---------- */
    function loadHole(geom, courseId) {
      S.geom = geom; S.courseId = courseId || 'A';
      if (S.holeGroup) { disposeObject(S.holeGroup); S.holeGroup = null; }
      var th = S.theme;
      var group = new THREE.Group(); scene.add(group); S.holeGroup = group; S.hole = geom;
      S.obstacles = []; S.shortGame = false; S.shotMode = 'full'; S.power = 0; S.needPower = null;
      S.slopeGroup = null; S.detailCounts = null;
      var L = geom.len, bend = geom.bend, obHalf = geom.obHalf, fwHalf = geom.fwHalf, greenR = geom.greenR;
      var cup = geom.cup;
      var obBehind = E.obBehindOf ? E.obBehindOf(geom) : (geom.obBehind != null ? geom.obBehind : geom.greenR + 14);
      // v1.1: 그린 안전 반경(나무·소품 금지 구역 — 카메라가 그린 뒤에서도 막히지 않게)
      var GREEN_SAFE_R = 24;
      function inGreenSafe(x, z, extra) { return Math.hypot(x - cup.x, z - cup.z) < (extra == null ? GREEN_SAFE_R : extra); }

      var refs = {
        foliageMats: [], snowMats: [], leafMats: [], dotMats: [], lightPoles: [], detailMats: []
      };
      var cLabel = (E.courseLabel ? E.courseLabel(S.courseId) : S.courseId);
      var detailCounts = { flowers: 0, benches: 0, mounds: 0, fences: 0, ponds: 0, reeds: 0, rocks: 0, cornerSigns: 0, slopeLines: 0 };

      // ---- 바닥(러프) ---- (v1.1: 그린 뒤 완충+카메라 여유까지 충분히 확장)
      var halfW = obHalf + 26 + Math.abs(bend);
      var roughTex = newGrassTex(512); refs.roughTex = roughTex; refs.roughCv = roughTex.image;
      roughTex.repeat.set((halfW * 2) / 9, (L + 90) / 9);
      var roughMat = new THREE.MeshLambertMaterial({ map: roughTex });
      var rough = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, L + 90), roughMat);
      rough.rotation.x = -PI / 2; rough.position.set(bend / 2, 0, -(L + 26) / 2);
      group.add(rough); refs.roughMat = roughMat;

      // ---- 페어웨이 리본 (모잉 스트라이프) ----
      var fairTex = newGrassTex(512); refs.fairTex = fairTex; refs.fairCv = fairTex.image;
      fairTex.generateMipmaps = false; fairTex.minFilter = THREE.LinearFilter; fairTex.magFilter = THREE.LinearFilter;
      var fairMat = new THREE.MeshLambertMaterial({ map: fairTex });
      var N = 26, POS = [];
      for (var i = 0; i <= N; i++) {
        var s = (L - 2.5) * i / N + 0.6;
        var cx = E.centerXOf(L, bend, s);
        var w = fwHalf * (0.9 + 0.1 * Math.sin(s * 0.12 + geom.no));
        POS.push(cx - w, 0.02, -s, cx + w, 0.02, -s);
      }
      var idx = [];
      for (var q = 0; q < N; q++) { var a = q * 2, b2 = q * 2 + 1, c2 = q * 2 + 2, d2 = q * 2 + 3; idx.push(a, c2, b2, b2, c2, d2); }
      var fairGeo = new THREE.BufferGeometry();
      var fairPos = new Float32Array(POS.length);
      for (var pi2 = 0; pi2 < POS.length; pi2++) fairPos[pi2] = POS[pi2];
      var uv = new Float32Array((N + 1) * 4);
      for (var ui = 0; ui <= N; ui++) {
        var ss = (L - 2.5) * ui / N + 0.6;
        uv[ui * 4] = 0; uv[ui * 4 + 1] = ss / 28;
        uv[ui * 4 + 2] = 1; uv[ui * 4 + 3] = ss / 28;
      }
      fairGeo.setAttribute('position', new THREE.BufferAttribute(fairPos, 3));
      fairGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      fairGeo.setIndex(idx); fairGeo.computeVertexNormals();
      var fair = new THREE.Mesh(fairGeo, fairMat);
      group.add(fair);

      // ---- 그린 + 프린지 ----
      var greenTex = newGrassTex(512); refs.greenTex = greenTex; refs.greenCv = greenTex.image;
      greenTex.repeat.set(3.2, 3.2); greenTex.generateMipmaps = false; greenTex.minFilter = THREE.LinearFilter;
      var greenMat = new THREE.MeshLambertMaterial({ map: greenTex });
      var green = new THREE.Mesh(new THREE.CircleGeometry(greenR, 44), greenMat);
      green.rotation.x = -PI / 2; green.position.set(cup.x, 0.035, cup.z); group.add(green);
      var fringeMat = new THREE.MeshLambertMaterial({ color: th.fringe });
      var fringe = new THREE.Mesh(new THREE.RingGeometry(greenR, greenR + 0.85, 44), fringeMat);
      fringe.rotation.x = -PI / 2; fringe.position.set(cup.x, 0.03, cup.z); group.add(fringe);
      refs.fringeMat = fringeMat;

      // ============================================================
      // v2.0 퍼팅 그리드 — 반투명 에메랄드-네온 격자 + 경사 방향으로 흐르는 빛나는 점
      // ============================================================
      var puttG = new THREE.Group(); puttG.name = 'putt-grid'; puttG.visible = false; group.add(puttG);
      var pgridCv = document.createElement('canvas'); pgridCv.width = 256; pgridCv.height = 256;
      var pg2 = pgridCv.getContext('2d');
      pg2.clearRect(0, 0, 256, 256);
      var cell = 32;
      for (var gi = 0; gi <= 8; gi++) {
        var gp = gi * cell;
        var lineGrad = pg2.createLinearGradient(0, 0, 256, 0);
        pg2.strokeStyle = 'rgba(124,255,214,0.62)'; pg2.lineWidth = gi % 2 === 0 ? 2.2 : 1.2;
        pg2.beginPath(); pg2.moveTo(0, gp + 0.5); pg2.lineTo(256, gp + 0.5); pg2.stroke();
        pg2.beginPath(); pg2.moveTo(gp + 0.5, 0); pg2.lineTo(gp + 0.5, 256); pg2.stroke();
        pg2.fillStyle = 'rgba(220,255,244,0.85)';
        for (var gj = 0; gj <= 8; gj++) { pg2.beginPath(); pg2.arc(gp, gj * cell, 2.1, 0, Math.PI * 2); pg2.fill(); }
      }
      var pgridTex = new THREE.CanvasTexture(pgridCv);
      pgridTex.wrapS = THREE.RepeatWrapping; pgridTex.wrapT = THREE.RepeatWrapping;
      pgridTex.repeat.set(4.5, 4.5); pgridTex.anisotropy = 4;
      var pgridMat = new THREE.MeshBasicMaterial({ map: pgridTex, color: 0x6CFFC8, transparent: true, opacity: 0.70, depthWrite: false, blending: THREE.AdditiveBlending });
      var pgrid = new THREE.Mesh(new THREE.CircleGeometry(greenR * 1.38, 52), pgridMat);
      pgrid.rotation.x = -PI / 2; pgrid.position.set(cup.x, 0.064, cup.z); puttG.add(pgrid);
      // 흐르는 빛 점(30개) — 경사 방향으로 천천히 이동하며 그린 원 안에서 순환
      var PDOTN = 30;
      var pdotArr = new Float32Array(PDOTN * 3), pdotSeed = [];
      var pdrng = E.makeRng(geom.no * 913 + Math.round(L) * 7 + 31);
      var pdotPos = [];
      for (var pdi = 0; pdi < PDOTN; pdi++) {
        var pa = pdrng() * PI * 2, pr = Math.sqrt(pdrng()) * greenR * 1.18;
        var px0 = Math.cos(pa) * pr, pz0 = Math.sin(pa) * pr;
        pdotPos.push({ x: px0, z: pz0, ph: pdrng() * 6.28, sp: 0.7 + pdrng() * 0.7 });
        pdotArr[pdi * 3] = cup.x + px0; pdotArr[pdi * 3 + 1] = 0.085; pdotArr[pdi * 3 + 2] = cup.z + pz0;
        pdotSeed.push(pdrng());
      }
      var pdotGeo = new THREE.BufferGeometry();
      pdotGeo.setAttribute('position', new THREE.BufferAttribute(pdotArr, 3));
      var pdotMat = new THREE.PointsMaterial({ map: makeDotTexture(), color: 0x7CFFD0, size: 0.115, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
      var pdot = new THREE.Points(pdotGeo, pdotMat);
      pdot.frustumCulled = false; puttG.add(pdot);
      var puttFlow = { x: -clamp(bend * 0.06, -0.5, 0.5), z: (geom.elev || 0) >= 0 ? 1 : -1 };
      var pfl = Math.hypot(puttFlow.x, puttFlow.z) || 1; puttFlow.x /= pfl; puttFlow.z /= pfl;
      S.putt = { group: puttG, mesh: pgrid, mat: pgridMat, tex: pgridTex, dots: pdot, dotGeo: pdotGeo, dotArr: pdotArr, dotPos: pdotPos, flow: puttFlow, R: greenR * 1.18, cx: cup.x, cz: cup.z, speed: 0.32 + 0.3 * clamp(geom.undulation == null ? 0.4 : geom.undulation, 0, 1) };
      puttG.visible = false;

      // ---- 티잉 그라운드 ----
      var teeBoxTex = newGrassTex(256); refs.teeBoxTex = teeBoxTex; refs.teeBoxCv = teeBoxTex.image;
      teeBoxTex.repeat.set(2, 2); teeBoxTex.generateMipmaps = false; teeBoxTex.minFilter = THREE.LinearFilter;
      var teeMat = new THREE.MeshLambertMaterial({ map: teeBoxTex });
      var teeBox = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.9), teeMat);
      teeBox.rotation.x = -PI / 2; teeBox.position.set(0, 0.025, -1.45); group.add(teeBox);
      refs.teeMat = teeMat;
      var matTex = newGrassTex(128); refs.matTex = matTex; refs.matCv = matTex.image;
      matTex.repeat.set(2.2, 2.2);
      var teeMatMat = new THREE.MeshLambertMaterial({ map: matTex });
      // v2.0 입체 티샷 매트 — 딥에메랄드 고무 베이스 + 미드그린 쿠션 + 인조잔디 상판 + 골드 티 링
      var tmatBase = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.03, 1.22), new THREE.MeshLambertMaterial({ color: 0x082B1E }));
      tmatBase.position.set(0, 0.032, -0.25); group.add(tmatBase);
      var tmatRim = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.024, 1.04), new THREE.MeshLambertMaterial({ color: 0x1A5C43 }));
      tmatRim.position.set(0, 0.048, -0.25); group.add(tmatRim);
      var tmat = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94), teeMatMat);
      tmat.rotation.x = -PI / 2; tmat.position.set(0, 0.061, -0.25); group.add(tmat);
      var teeRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 6, 18), new THREE.MeshBasicMaterial({ color: 0xFFE45C }));
      teeRing.rotation.x = -PI / 2; teeRing.position.set(0, 0.064, -0.2); group.add(teeRing);
      refs.teeMat3d = tmatBase;
      var markerMat = new THREE.MeshLambertMaterial({ color: 0xD4AF37 });
      [-0.9, 0.9].forEach(function (mx) {
        var mk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.07, 12), markerMat);
        mk.position.set(mx, 0.045, 0.35); group.add(mk);
      });

      // ---- 벙커 ----
      var sandTex = newGrassTex(512); refs.sandTex = sandTex; refs.sandCv = sandTex.image;
      sandTex.repeat.set(1.5, 1.5);
      var sandMat = new THREE.MeshLambertMaterial({ map: sandTex });
      var sandRimMat = new THREE.MeshLambertMaterial({ color: mix('#FFF6E0', th.tint, th.tintAmt * 0.5) });
      geom.bunkers.forEach(function (b) {
        var rim = new THREE.Mesh(new THREE.RingGeometry(b.r * 0.9, b.r * 1.24, 30), sandRimMat);
        rim.rotation.x = -PI / 2; rim.scale.set(1.25, 0.85, 1); rim.position.set(b.x, 0.036, b.z); group.add(rim);
        var sand = new THREE.Mesh(new THREE.CircleGeometry(b.r * 1.06, 30), sandMat);
        sand.rotation.x = -PI / 2; sand.scale.set(1.25, 0.85, 1); sand.position.set(b.x, 0.043, b.z); group.add(sand);
      });
      refs.sandMat = sandMat; refs.sandRimMat = sandRimMat;

      // ---- OB 말뚝 + 로프 ---- (v1.1: 그린 옆 확장 경계 · 그린 뒤 완충 경계선 포함)
      var stakeMat = new THREE.MeshLambertMaterial({ color: 0xFFFFFF });
      var ropeMat = new THREE.LineBasicMaterial({ color: 0xF8F4E8, transparent: true, opacity: 0.85 });
      var obLimitAt = E.obLimitAt || function () { return obHalf; };
      var sEndRope = L + obBehind;
      function stakeAt(x, z) {
        var st = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.58, 6), stakeMat);
        st.position.set(x, 0.29, z); group.add(st);
      }
      [-1, 1].forEach(function (side) {
        var ropePts = [];
        for (var s = -1; s <= sEndRope + 0.01; s += 6) {
          var sc = clamp(s, 0, L);
          var x = E.centerXOf(L, bend, sc) + side * obLimitAt(geom, s);
          stakeAt(x, -s);
          ropePts.push(new THREE.Vector3(x, 0.5, -s));
        }
        var rg = new THREE.BufferGeometry().setFromPoints(ropePts);
        group.add(new THREE.Line(rg, ropeMat));
      });
      // 그린 뒤 완충 경계 로프
      var backCx = E.centerXOf(L, bend, L);
      var backLim = obLimitAt(geom, sEndRope);
      var backRope = [];
      for (var xb = -backLim; xb <= backLim + 0.01; xb += 5) {
        stakeAt(backCx + xb, -sEndRope);
        backRope.push(new THREE.Vector3(backCx + xb, 0.5, -sEndRope));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(backRope), ropeMat));
      // 수리지(노란 말뚝) · 도그레그 적색 말뚝
      var yellowMat = new THREE.MeshLambertMaterial({ color: 0xF2C230 });
      [[-1, 0.42], [1, 0.68], [-1, 0.88]].forEach(function (pair) {
        var s = L * pair[1]; var x = E.centerXOf(L, bend, s) + pair[0] * (fwHalf + 2.2);
        var yst = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.52, 6), yellowMat);
        yst.position.set(x, 0.26, -s); group.add(yst);
      });
      if (bend) {
        var redMat = new THREE.MeshLambertMaterial({ color: 0xC0392B });
        var sr2 = L * 0.56;
        var rx = E.centerXOf(L, bend, sr2) - Math.sign(bend) * (fwHalf + 1.8);
        var rst = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.56, 6), redMat);
        rst.position.set(rx, 0.28, -sr2); group.add(rst);
      }

      // ---- 나무들 ----
      var trng = E.makeRng(geom.no * 3301 + Math.round(L) * 17 + 5);
      var trunkMat = new THREE.MeshLambertMaterial({ color: th.trunk });
      var foliageMats = th.foliage.map(function (c) { return new THREE.MeshLambertMaterial({ color: c }); });
      refs.foliageMats = foliageMats; refs.trunkMat = trunkMat;
      var snowMats = [];
      var bushMats = th.foliage.map(function (c) { return new THREE.MeshLambertMaterial({ color: c }); });
      refs.bushMats = bushMats;
      var snowMatBase = new THREE.MeshLambertMaterial({ color: 0xF6FAFC });
      var sphereGeo = new THREE.SphereGeometry(1, 12, 9); sphereGeo.userData.shared = true;
      var blobShadowGeo = new THREE.CircleGeometry(1, 18); blobShadowGeo.userData.shared = true;
      var blobShadowMat = new THREE.MeshBasicMaterial({ color: 0x06281A, transparent: true, opacity: 0.16, depthWrite: false });
      var trunkGeo = new THREE.CylinderGeometry(1, 1.5, 1, 7); trunkGeo.userData.shared = true;
      function addTree(x, z, sc, variant, noRegister) {
        // 나무 한 그룹(그림자·줄기·잎 클러스터·눈 캡) — 카메라 가림 시 그룹째 숨김
        var tg = new THREE.Group();
        var sh = new THREE.Mesh(blobShadowGeo, blobShadowMat);
        sh.rotation.x = -PI / 2; sh.scale.set(1.55 * sc, 1.3 * sc, 1); sh.position.set(x + 0.35 * sc, 0.03, z + 0.3 * sc); tg.add(sh);
        var tr = new THREE.Mesh(trunkGeo, trunkMat);
        tr.scale.set(0.16 * sc, 2.1 * sc, 0.16 * sc); tr.position.set(x, 1.05 * sc, z); tg.add(tr);
        var n = 5;
        for (var k = 0; k < n; k++) {
          var ang = (k / (n - 1)) * Math.PI * 2 + variant * 0.7;
          var rr = k === 0 ? 0 : (0.55 + (k % 2) * 0.22) * sc;
          var rad = (k === 0 ? 1.42 : 0.88 + (k % 2) * 0.16) * sc;
          var fy = (k === 0 ? 2.75 : 2.3 + (k % 2) * 0.55) * sc;
          var blob = new THREE.Mesh(sphereGeo, foliageMats[(variant + k) % foliageMats.length]);
          blob.scale.set(rad, rad * 0.9, rad * 0.94);
          blob.position.set(x + Math.cos(ang) * rr, fy, z + Math.sin(ang) * rr * 0.85);
          tg.add(blob);
        }
        var cap = new THREE.Mesh(sphereGeo, snowMatBase);
        cap.scale.set(1.25 * sc, 0.5 * sc, 1.2 * sc); cap.position.set(x, 3.5 * sc, z); tg.add(cap);
        snowMats.push(cap);
        var cap2 = new THREE.Mesh(sphereGeo, snowMatBase);
        cap2.scale.set(0.7 * sc, 0.32 * sc, 0.68 * sc); cap2.position.set(x + 0.7 * sc, 2.95 * sc, z + 0.3 * sc); tg.add(cap2);
        snowMats.push(cap2);
        group.add(tg);
        if (!noRegister) S.obstacles.push({ x: x, z: z, r: 2.25 * sc, h: 4.4 * sc, obj: tg, kind: 'tree' });
        return tg;
      }
      var variant = 0;
      var tsStart = 6;
      for (var ts = tsStart; ts < L + 10; ts += 7.6) {
        [-1, 1].forEach(function (side) {
          if (trng() < 0.14) return;
          var cx = E.centerXOf(L, bend, clamp(ts, 0, L));
          var x;
          if (trng() < 0.5) x = cx + side * (fwHalf + 2.6 + trng() * 1.4);        // 러프 가장자리
          else x = cx + side * (obHalf + 2.0 + trng() * 4.2);                       // OB 바깥
          var z = -ts + (trng() - 0.5) * 3.0;
          if (inGreenSafe(x, z)) return;                                            // 그린 주변 24m는 나무 금지
          addTree(x, z, 1.05 + trng() * 0.6, variant++);
        });
      }
      // 꽃/관목 덤불 (러프 경계) — 계절 색, 둥근 클러스터
      for (var bs2 = 9; bs2 < L + 4; bs2 += 7.5) {
        [-1, 1].forEach(function (side) {
          if (trng() < 0.28) return;
          var cxb = E.centerXOf(L, bend, clamp(bs2, 0, L));
          var bx3 = cxb + side * (fwHalf + 1.0 + trng() * 0.9);
          var bz3 = -bs2 + (trng() - 0.5) * 2;
          if (inGreenSafe(bx3, bz3, greenR + 6)) return;                            // 그린 앞뒤 덤불 최소화
          var bush = new THREE.Mesh(sphereGeo, bushMats[variant % bushMats.length]);
          bush.scale.set(0.62 + trng() * 0.2, 0.38, 0.56); bush.position.set(bx3, 0.32, bz3); group.add(bush);
          var bush2 = new THREE.Mesh(sphereGeo, bushMats[(variant + 1) % bushMats.length]);
          bush2.scale.set(0.4, 0.26, 0.38); bush2.position.set(bx3 + 0.55, 0.24, bz3 + 0.3); group.add(bush2);
          variant++;
        });
      }
      // 티잉 그라운드 앞쪽 포인트 나무 (그린 안전반경 밖일 때만)
      if (!inGreenSafe(-(fwHalf + 4.2), -Math.min(22, L * 0.32))) addTree(-(fwHalf + 4.2), -Math.min(22, L * 0.32), 1.25, variant++);
      if (!inGreenSafe(fwHalf + 4.4, -Math.min(26, L * 0.36))) addTree(fwHalf + 4.4, -Math.min(26, L * 0.36), 1.15, variant++);
      // 배경 나무 (코스 바깥쪽 · 그린 안전반경 밖)
      for (var bt = 0; bt < 14; bt++) {
        var bs = 4 + trng() * (L + obBehind + 6);
        var bx2 = E.centerXOf(L, bend, clamp(bs, 0, L)) + (bt % 2 ? 1 : -1) * (obHalf + (geom.greenSideExtra || 0) + 6 + trng() * 9);
        if (inGreenSafe(bx2, -bs)) continue;
        addTree(bx2, -bs, 1.25 + trng() * 0.6, variant++);
      }
      // 그린 뒤 배경 나무 — 완충 구역 바깥 + 14m부터 (카메라·시야 절대 방해 금지)
      for (var gbt = 0; gbt < 7; gbt++) {
        var sBack = L + obBehind + 14 + trng() * 12;
        var xBack = cup.x + (gbt - 3) * (7 + trng() * 3) + (trng() - 0.5) * 4;
        addTree(xBack, -sBack, 1.3 + trng() * 0.5, variant++);
      }
      refs.snowMats = snowMats;

      // ---- 언덕 ---- (v1.1: 그린 뒤 최소 35~45m 이상 더 멀리 — 어떤 샷에서도 회색 산벽이 시야를 막지 않게)
      var mFarMat = new THREE.MeshLambertMaterial({ color: th.mountainFar });
      var mNearMat = new THREE.MeshLambertMaterial({ color: th.mountainNear });
      refs.mountainFarMat = mFarMat; refs.mountainNearMat = mNearMat;
      [[-110, -L - 215, 125, 34, mFarMat], [100, -L - 245, 150, 42, mFarMat], [0, -L - 150, 80, 20, mNearMat], [-60, -L - 132, 66, 15, mNearMat], [70, -L - 128, 60, 13, mNearMat]].forEach(function (h) {
        var hill = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), h[4]);
        hill.scale.set(h[2], h[3], h[2] * 0.7); hill.position.set(h[0], -2, h[1]); group.add(hill);
        var cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6), snowMatBase);
        cap.scale.set(h[2] * 0.42, h[3] * 0.42, h[2] * 0.3);
        cap.position.set(h[0], h[3] * 0.72, h[1]); group.add(cap); snowMats.push(cap);
      });

      // ---- 컵 & 깃대 ----
      var cupRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 22), new THREE.MeshBasicMaterial({ color: 0xF8F4E8 }));
      cupRing.rotation.x = -PI / 2; cupRing.position.set(cup.x, 0.045, cup.z); group.add(cupRing);
      var cupHole = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), new THREE.MeshBasicMaterial({ color: 0x0A0F0C }));
      cupHole.rotation.x = -PI / 2; cupHole.position.set(cup.x, 0.048, cup.z); group.add(cupHole);

      var flagGroup = new THREE.Group(); flagGroup.position.set(cup.x, 0, cup.z); group.add(flagGroup);
      var redPoleMat = new THREE.MeshLambertMaterial({ color: 0xC0392B });
      var creamPoleMat = new THREE.MeshLambertMaterial({ color: 0xF8F4E8 });
      for (var fp = 0; fp < 6; fp++) {
        var seg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.4, 6), fp % 2 ? creamPoleMat : redPoleMat);
        seg.position.y = 0.2 + fp * 0.4; flagGroup.add(seg);
      }
      var poleTop = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshLambertMaterial({ color: 0xD4AF37 }));
      poleTop.position.y = 2.46; flagGroup.add(poleTop);
      var flagBg = S.courseId === 'B' ? '#2E6DA4' : (S.courseId === 'C' ? '#D9A92C' : '#C0392B');
      var flagFg = S.courseId === 'C' ? '#1B1B1B' : '#FFFFFF';
      var flagTex = makeTextTexture(function (g, w, h) {
        g.fillStyle = flagBg; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = flagFg; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '900 86px "Noto Sans CJK KR", "Noto Sans KR", sans-serif'; g.fillText(String(geom.no), w / 2, h / 2 + 4);
      }, 200, 150);
      var flagMat = new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide });
      var cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.34, 8, 4), flagMat);
      cloth.position.set(0.26, 2.08, 0); flagGroup.add(cloth);
      cloth.userData.base = cloth.geometry.attributes.position.array.slice();
      refs.flagPoleGroup = flagGroup; refs.flagCloth = cloth;
      flagGroup.visible = S.flagOut;
      S.flagGroup = flagGroup;

      // ---- 홀 표지판 ----
      var signBg = S.courseId === 'B' ? '#2E6DA4' : (S.courseId === 'C' ? '#E2B33C' : '#C0392B');
      var signFg = S.courseId === 'C' ? '#1B1B1B' : '#1B1B1B';
      var signTex = makeTextTexture(function (g, w, h) {
        g.fillStyle = signBg; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#F8F4E8'; g.lineWidth = 8; g.strokeRect(5, 5, w - 10, h - 10);
        g.fillStyle = signFg; g.textAlign = 'center';
        g.font = '900 42px "Noto Sans CJK KR", sans-serif'; g.fillText(cLabel + ' 코스', w / 2, 52);
        g.font = '900 80px "Noto Sans CJK KR", sans-serif'; g.fillText(geom.no + '홀', w / 2, 140);
        g.font = '800 40px "Noto Sans CJK KR", sans-serif'; g.fillText('PAR ' + geom.par + ' · ' + geom.len + 'm', w / 2, 200);
      }, 300, 240);
      var signGroup = new THREE.Group();
      var signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.35, 6), trunkMat);
      signPost.position.y = 0.68; signGroup.add(signPost);
      var signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.06, 0.08), [trunkMat, trunkMat, trunkMat, trunkMat, new THREE.MeshBasicMaterial({ map: signTex }), trunkMat]);
      signBoard.position.y = 1.62; signGroup.add(signBoard);
      signGroup.position.set(fwHalf + 2.4, 0, -7.4);
      signGroup.rotation.y = -0.15;
      group.add(signGroup);
      S.obstacles.push({ x: fwHalf + 2.4, z: -7.4, r: 0.85, h: 2.4, obj: signGroup, kind: 'sign' });

      // ---- 클럽하우스 ----
      var clubhouse = new THREE.Group();
      var wallMat = new THREE.MeshLambertMaterial({ color: mix('#F3E9CF', th.tint, th.tintAmt * 0.6) });
      var roofMat = new THREE.MeshLambertMaterial({ color: mix('#12543C', th.skyTop, 0.1) });
      var woodMat = new THREE.MeshLambertMaterial({ color: 0x8B5E3C });
      var windowMat = new THREE.MeshBasicMaterial({ color: th.night ? 0xFFD98A : 0x9FC0D0 });
      refs.wallMat = wallMat; refs.roofMat = roofMat; refs.windowMat = windowMat;
      var bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.7, 4.2), wallMat);
      bodyMesh.position.y = 1.35; clubhouse.add(bodyMesh);
      var roofMesh = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.9, 4), roofMat);
      roofMesh.rotation.y = PI / 4; roofMesh.scale.set(1.12, 1, 0.8); roofMesh.position.y = 3.6; clubhouse.add(roofMesh);
      var porch = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 1.0), woodMat);
      porch.position.set(0, 0.4, 2.4); clubhouse.add(porch);
      var door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.7, 0.1), woodMat);
      door.position.set(0, 1.0, 2.12); clubhouse.add(door);
      [-1.9, 1.9].forEach(function (wx) {
        var win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.08), windowMat);
        win.position.set(wx, 1.55, 2.12); clubhouse.add(win);
      });
      var chSignTex = makeTextTexture(function (g, w, h) {
        g.fillStyle = '#0B3D2E'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#D4AF37'; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10);
        g.fillStyle = '#F8F4E8'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '900 45px "Noto Sans CJK KR", sans-serif'; g.fillText('CLUB HOUSE', w / 2, h / 2 - 16);
        g.font = '700 28px "Noto Sans CJK KR", sans-serif'; g.fillText('휴식 · 음수대', w / 2, h / 2 + 28);
      }, 360, 130);
      var chSign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.76), new THREE.MeshBasicMaterial({ map: chSignTex }));
      chSign.position.set(0, 2.85, 2.2); clubhouse.add(chSign);
      // v1.1: 클럽하우스는 코스 옆으로 더 넓게 비켜 배치(그린 뒤·옆 카메라 시야 확보)
      var facZ = clamp(L * 0.34, 16, 30);
      clubhouse.position.set(-(fwHalf + 5.4), 0, -facZ);
      clubhouse.rotation.y = 1.15;
      group.add(clubhouse);
      S.obstacles.push({ x: -(fwHalf + 5.4), z: -facZ, r: 4.3, h: 4.6, obj: clubhouse, kind: 'clubhouse' });

      // ---- 파라솔 & 벤치 ----
      var parasol = new THREE.Group();
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 8), new THREE.MeshLambertMaterial({ color: 0xE9E1CF }));
      pole.position.y = 1.25; parasol.add(pole);
      var canopyTex = makeTextTexture(function (g, w, h) {
        var n = 8;
        for (var k = 0; k < n; k++) { g.fillStyle = (k % 2 === 0) ? '#F8F4E8' : '#C9643F'; g.fillRect(w * k / n, 0, w / n + 1, h); }
      }, 256, 32);
      var canopy = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.62, 16, 1, true), new THREE.MeshLambertMaterial({ map: canopyTex, side: THREE.DoubleSide }));
      canopy.position.y = 2.65; parasol.add(canopy);
      var finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshLambertMaterial({ color: 0xD4AF37 }));
      finial.position.y = 3.0; parasol.add(finial);
      var bench = new THREE.Group();
      var seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.5), woodMat); seat.position.y = 0.52; bench.add(seat);
      var backrest = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 0.08), woodMat); backrest.position.set(0, 0.86, -0.24); backrest.rotation.x = -0.18; bench.add(backrest);
      [-0.7, 0.7].forEach(function (lx) { [-0.18, 0.18].forEach(function (lz) { var leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.5, 0.09), woodMat); leg.position.set(lx, 0.26, lz); bench.add(leg); }); });
      bench.position.set(0, 0, 0.1);
      parasol.add(bench);
      parasol.position.set(fwHalf + 4.2, 0, -(facZ + 4.5));
      parasol.rotation.y = -0.55;
      group.add(parasol);
      S.obstacles.push({ x: fwHalf + 4.2, z: -(facZ + 4.5), r: 2.2, h: 3.1, obj: parasol, kind: 'parasol' });

      // ---- 정수기 / 음수대 ----
      var dispenser = new THREE.Group();
      var dBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.5), new THREE.MeshLambertMaterial({ color: 0x0B3D2E }));
      dBody.position.y = 0.48; dispenser.add(dBody);
      var dTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.36, 0.54), new THREE.MeshLambertMaterial({ color: 0xF8F4E8 }));
      dTop.position.y = 1.12; dispenser.add(dTop);
      var dTank = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.42, 10), new THREE.MeshLambertMaterial({ color: 0x9BE8D2 }));
      dTank.position.y = 1.5; dispenser.add(dTank);
      var dCup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.14, 8), new THREE.MeshLambertMaterial({ color: 0xFFFFFF }));
      dCup.position.set(0.18, 0.98, 0.28); dispenser.add(dCup);
      var dRoof = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.3, 4), new THREE.MeshLambertMaterial({ color: 0x14543D }));
      dRoof.rotation.y = PI / 4; dRoof.position.y = 1.92; dispenser.add(dRoof);
      dispenser.position.set(fwHalf + 5.2, 0, -(facZ + 8.5));
      dispenser.rotation.y = -0.35;
      group.add(dispenser);
      S.obstacles.push({ x: fwHalf + 5.2, z: -(facZ + 8.5), r: 0.9, h: 2.2, obj: dispenser, kind: 'dispenser' });

      // ============================================================
      // v1.2 코스별 지형지물 디테일 (모든 입체 소품은 카메라 장애물 레지스트리에 등록)
      //   초급: 꽃밭 · 나무 벤치 · 낮은 마운드 / 중급: 둔덕 · 벙커 립 · 돌담·나무 울타리 · 파라솔 휴식터
      //   고급: 2단 언듈레이션 · 작은 해저드 연못(노란 말뚝) · 갈대·바위 · 도그레그 코너 표지판
      // ============================================================
      var courseLevel = S.courseId === 'C' ? 3 : S.courseId === 'B' ? 2 : 1;
      var dRng = E.makeRng(geom.no * 9173 + courseLevel * 733 + Math.round(L) * 13 + 7);
      function register(obj, x, z, r, h, kind) { S.obstacles.push({ x: x, z: z, r: r, h: h || 1, obj: obj, kind: kind || 'prop' }); }
      function isFreeSpot(x, z, pad) {
        var sPos = -z;
        if (sPos < 3 || sPos > L + obBehind) return false;
        var cx0 = E.centerXOf(L, bend, clamp(sPos, 0, L));
        if (Math.abs(x - cx0) < fwHalf + (pad == null ? 1.4 : pad)) return false;      // 페어웨이·그린 근처 금지
        if (Math.hypot(x - cup.x, z - cup.z) < GREEN_SAFE_R) return false;              // 그린 안전반경
        for (var bi = 0; bi < geom.bunkers.length; bi++) {
          var bk = geom.bunkers[bi];
          if (Math.hypot(x - bk.x, z - bk.z) < bk.r + 1.5) return false;
        }
        return true;
      }
      function addBench(x, z, rotY, title) {
        var bg = new THREE.Group();
        var seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.46), woodMat); seat.position.y = 0.5; bg.add(seat);
        var back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.08), woodMat); back.position.set(0, 0.82, -0.22); back.rotation.x = -0.16; bg.add(back);
        [-0.62, 0.62].forEach(function (lx) { [-0.16, 0.16].forEach(function (lz) { var leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.08), woodMat); leg.position.set(lx, 0.25, lz); bg.add(leg); }); });
        [-0.5, 0.5].forEach(function (lx) { var arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.46), woodMat); arm.position.set(lx, 0.64, 0); bg.add(arm); });
        bg.position.set(x, 0, z); bg.rotation.y = rotY || 0; group.add(bg); detailCounts.benches++;
        register(bg, x, z, 1.15, 1.15, 'bench');
      }
      function addMound(x, z, rx, ry, rz, col, tiers, tierH) {
        var mg = new THREE.Group();
        var mm = new THREE.MeshLambertMaterial({ color: col });
        refs.detailMats.push(mm);
        var m1 = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 11), mm);
        m1.scale.set(rx, ry, rz); m1.position.set(0, 0, 0); mg.add(m1);
        if (tiers > 1) {
          var m2 = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshLambertMaterial({ color: mix(col, '#ffffff', 0.12) }));
          refs.detailMats.push(m2.material);
          m2.scale.set(rx * 0.58, ry * 0.7, rz * 0.58); m2.position.set(rx * 0.18, tierH || ry * 0.68, -rz * 0.1); mg.add(m2);
        }
        mg.position.set(x, 0, z); group.add(mg); detailCounts.mounds++;
        if (ry * (tiers > 1 ? 1.75 : 1) > 1.7) register(mg, x, z, Math.max(rx, rz) * 0.82, ry * 1.8, 'mound');
        return mg;
      }

      if (courseLevel === 1) {
        // ---- 초급: 꽃밭 · 나무 벤치 · 낮은 마운드 ----
        var flowerCols = [0xFF8FA3, 0xFFD166, 0xFFFFFF, 0xC7A6FF, 0xFFB067];
        for (var fs = 12; fs < L - 6; fs += 11) {
          var sideF = (Math.floor(fs / 11) % 2 === 0) ? 1 : -1;
          var cfx = E.centerXOf(L, bend, clamp(fs, 0, L));
          var obL = E.obLimitAt ? E.obLimitAt(geom, fs) : obHalf;
          var fx0 = cfx + sideF * (fwHalf + 1.6 + dRng() * 0.9);
          if (!isFreeSpot(fx0, -fs, 1.2) || Math.abs(fx0 - cfx) > obL - 1.0) continue;
          for (var fi = 0; fi < 9; fi++) {
            var px = fx0 + (dRng() - 0.5) * 2.4, pz = -fs + (dRng() - 0.5) * 2.2;
            var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.26, 5), new THREE.MeshLambertMaterial({ color: 0x3E8A5C }));
            stem.position.set(px, 0.13, pz); group.add(stem);
            var petal = new THREE.Mesh(new THREE.SphereGeometry(0.12 + dRng() * 0.07, 8, 6), new THREE.MeshLambertMaterial({ color: flowerCols[(fi + Math.floor(fs)) % flowerCols.length] }));
            petal.position.set(px, 0.3 + dRng() * 0.07, pz); group.add(petal);
            detailCounts.flowers++;
          }
        }
        [Math.max(14, L * 0.24), Math.max(26, L * 0.56)].forEach(function (bs, bi) {
          var sideB = bi % 2 === 0 ? -1 : 1;
          var cbx = E.centerXOf(L, bend, bs) + sideB * (fwHalf + 2.8);
          if (isFreeSpot(cbx, -bs, 1.8)) addBench(cbx, -bs, sideB > 0 ? -PI / 2 : PI / 2);
        });
        [[L * 0.18, 1], [L * 0.42, -1], [L * 0.72, 1]].forEach(function (mp) {
          var ms = mp[0], mx = E.centerXOf(L, bend, ms) + mp[1] * (fwHalf + 4.2), mz = -ms;
          if (Math.hypot(mx - cup.x, mz - cup.z) < GREEN_SAFE_R + 4) return;
          var mmCol = mix(th.fairway || '#4E9A5E', th.tint || '#000000', 0.06);
          addMound(mx, mz, 3.2, 0.5, 2.1, mmCol, 1, 0);
        });
      } else if (courseLevel === 2) {
        // ---- 중급: 완만한 둔덕 · 입체 벙커 턱(잔디 립) · 돌담/나무 울타리 · 파라솔 휴식터 ----
        [[L * 0.16, -1, 3.4, 1.1, 2.4], [L * 0.34, 1, 3.8, 1.25, 2.6], [L * 0.52, -1, 3.2, 1.0, 2.3], [L * 0.72, 1, 3.5, 1.15, 2.4]].forEach(function (mp) {
          var ms = mp[0], mx = E.centerXOf(L, bend, ms) + mp[1] * (fwHalf + 4.6), mz = -ms;
          if (Math.hypot(mx - cup.x, mz - cup.z) < GREEN_SAFE_R + 2) return;
          addMound(mx, mz, mp[2], mp[3], mp[4], mix(th.fairway || '#4E9A5E', th.tint || '#000000', 0.08), 1, 0);
        });
        // 벙커 잔디 립(입체 턱) — 흰 모래결 위에 진한 잔디 테두리
        var lipMat = new THREE.MeshLambertMaterial({ color: mix(th.fairway || '#4E9A5E', '#0B3D2E', 0.28) });
        refs.detailMats.push(lipMat);
        geom.bunkers.forEach(function (b) {
          var lip = new THREE.Mesh(new THREE.RingGeometry(b.r * 1.2, b.r * 1.42, 28), lipMat);
          lip.rotation.x = -PI / 2; lip.scale.set(1.25, 0.85, 1); lip.position.set(b.x, 0.038, b.z); group.add(lip);
          var lip2 = new THREE.Mesh(new THREE.TorusGeometry(b.r * 1.26, 0.09, 6, 24), lipMat);
          lip2.rotation.x = PI / 2; lip2.scale.set(1.25, 0.85, 1); lip2.position.set(b.x, 0.08, b.z); group.add(lip2);
        });
        // 나무 울타리 & 낮은 돌담 (한쪽 OB 라인 구간)
        var fenceMat = new THREE.MeshLambertMaterial({ color: 0xB08A5A });
        refs.detailMats.push(fenceMat);
        var stoneMat = new THREE.MeshLambertMaterial({ color: 0xB9B2A4 });
        refs.detailMats.push(stoneMat);
        var fenceGroup = new THREE.Group();
        for (var sFG = 9; sFG < Math.min(L * 0.46, 46); sFG += 3.4) {
          var cxFG = E.centerXOf(L, bend, sFG) - (fwHalf + 2.4);
          var post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.82, 6), fenceMat);
          post.position.set(cxFG, 0.41, -sFG); fenceGroup.add(post);
          var rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 3.4), fenceMat);
          rail.position.set(cxFG, 0.55, -(sFG + 1.7)); fenceGroup.add(rail);
          var rail2 = rail.clone(); rail2.position.y = 0.28; fenceGroup.add(rail2);
          detailCounts.fences++;
        }
        group.add(fenceGroup);
        // 울타리 구간은 통째로 장애물 등록 (긴 선형 구간 → 점 3개로 근사)
        for (var sFO = 9; sFO < Math.min(L * 0.46, 46); sFO += 9) {
          var cxFO = E.centerXOf(L, bend, clamp(sFO, 0, L)) - (fwHalf + 2.4);
          register(fenceGroup, cxFO, -sFO, 1.6, 0.9, 'fence');
        }
        // 낮은 돌담 (반대쪽 OB 라인 일부)
        var wallGroup = new THREE.Group();
        for (var sWG = Math.max(L * 0.55, 18); sWG < L - 14; sWG += 0.75) {
          if (Math.hypot(E.centerXOf(L, bend, sWG) + fwHalf + 2.6 - cup.x, -sWG - cup.z) < GREEN_SAFE_R) continue;
          var sx = E.centerXOf(L, bend, sWG) + (fwHalf + 2.6);
          var stone = new THREE.Mesh(new THREE.SphereGeometry(0.28 + dRng() * 0.1, 7, 5), stoneMat);
          stone.scale.set(1.2, 0.8, 1.1); stone.position.set(sx + (dRng() - 0.5) * 0.12, 0.2 + dRng() * 0.05, -sWG); wallGroup.add(stone);
        }
        group.add(wallGroup);
        // 파라솔 휴식터 (추가 파라솔 + 벤치)
        var rest = new THREE.Group();
        var rPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.4, 8), new THREE.MeshLambertMaterial({ color: 0xE9E1CF })); rPole.position.y = 1.2; rest.add(rPole);
        var rCanopy = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.6, 16, 1, true), new THREE.MeshLambertMaterial({ map: canopyTex, side: THREE.DoubleSide })); rCanopy.position.y = 2.55; rest.add(rCanopy);
        var rSeat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.46), woodMat); rSeat.position.set(0, 0.5, 0.8); rest.add(rSeat);
        var rBack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 0.08), woodMat); rBack.position.set(0, 0.8, 0.6); rest.add(rBack);
        var rS = E.centerXOf(L, bend, L * 0.4) + (fwHalf + 4.8), rZ = -L * 0.4;
        if (Math.hypot(rS - cup.x, rZ - cup.z) > GREEN_SAFE_R) {
          rest.position.set(rS, 0, rZ); group.add(rest);
          register(rest, rS, rZ, 2.1, 3.0, 'rest');
        }
      } else {
        // ---- 고급: 2단 언듈레이션 · 작은 해저드 연못(노란 말뚝) · 갈대·바위 · 도그레그 코너 표지판 ----
        [[L * 0.16, 1, 3.6, 1.35, 2.6], [L * 0.33, -1, 3.9, 1.55, 2.7], [L * 0.52, 1, 3.4, 1.25, 2.4], [L * 0.7, -1, 3.7, 1.45, 2.5]].forEach(function (mp) {
          var ms = mp[0], mx = E.centerXOf(L, bend, ms) + mp[1] * (fwHalf + 4.4), mz = -ms;
          if (Math.hypot(mx - cup.x, mz - cup.z) < GREEN_SAFE_R + 2) return;
          addMound(mx, mz, mp[2], mp[3], mp[4], mix(th.fairway || '#4E9A5E', th.tint || '#000000', 0.1), 2, mp[3] * 0.72);
        });
        // 작은 해저드 연못 (긴 홀의 페어웨이 옆)
        var pondS = L * 0.62, pondSide = -1;
        if (L >= 70) {
          var pCx = E.centerXOf(L, bend, pondS) + pondSide * (fwHalf + 4.6);
          var pCz = -pondS;
          if (Math.hypot(pCx - cup.x, pCz - cup.z) > GREEN_SAFE_R + 2) {
            var pondG = new THREE.Group();
            var bank = new THREE.Mesh(new THREE.RingGeometry(2.55, 3.05, 36), new THREE.MeshLambertMaterial({ color: 0xC9B98A }));
            bank.rotation.x = -PI / 2; bank.position.y = 0.035; pondG.add(bank);
            var water = new THREE.Mesh(new THREE.CircleGeometry(2.55, 36), new THREE.MeshPhongMaterial({ color: 0x3BA9C9, specular: 0xffffff, shininess: 110, transparent: true, opacity: 0.9 }));
            water.rotation.x = -PI / 2; water.position.y = 0.042; pondG.add(water);
            var rippleMat = new THREE.MeshBasicMaterial({ color: 0xDFF8FF, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
            [1.3, 1.9].forEach(function (rr, ri) {
              var ripple = new THREE.Mesh(new THREE.RingGeometry(rr - 0.05, rr + 0.02, 28), rippleMat);
              ripple.rotation.x = -PI / 2; ripple.position.y = 0.046; ripple.userData.ripple = ri; pondG.add(ripple);
            });
            var yellowHazMat = new THREE.MeshLambertMaterial({ color: 0xF2C230 });
            for (var hi = 0; hi < 5; hi++) {
              var ha = hi / 5 * PI * 2 + 0.4;
              var yst2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.55, 6), yellowHazMat);
              yst2.position.set(Math.cos(ha) * 3.1, 0.27, Math.sin(ha) * 3.1); pondG.add(yst2);
            }
            // 갈대 + 바위
            var reedMat = new THREE.MeshLambertMaterial({ color: 0x6E8B3D });
            var reedTopMat = new THREE.MeshLambertMaterial({ color: 0x8B5A2B });
            for (var ri2 = 0; ri2 < 14; ri2++) {
              var ra = dRng() * PI * 2, rr2 = 2.65 + dRng() * 0.45;
              var rh = 0.75 + dRng() * 0.55;
              var reed = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, rh, 5), reedMat);
              reed.position.set(Math.cos(ra) * rr2, rh / 2, Math.sin(ra) * rr2); pondG.add(reed);
              var top2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 2, 6), reedTopMat);
              top2.position.set(Math.cos(ra) * rr2, rh + 0.05, Math.sin(ra) * rr2); pondG.add(top2);
              detailCounts.reeds++;
            }
            var rockMat = new THREE.MeshLambertMaterial({ color: 0x8D918C });
            for (var rk = 0; rk < 4; rk++) {
              var rka = 0.7 + rk * 1.35 + dRng() * 0.4;
              var rkMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 + dRng() * 0.2, 0), rockMat);
              rkMesh.position.set(Math.cos(rka) * 2.95, 0.24, Math.sin(rka) * 2.95); rkMesh.rotation.set(dRng(), dRng() * 3, dRng()); pondG.add(rkMesh);
              detailCounts.rocks++;
            }
            pondG.position.set(pCx, 0, pCz); group.add(pondG); detailCounts.ponds++;
            register(pondG, pCx, pCz, 3.1, 0.6, 'pond');
          }
        }
        // 도그레그 코너 표지판 (휘는 홀)
        if (bend) {
          var cs = L * 0.5, csx = E.centerXOf(L, bend, cs) - Math.sign(bend) * (fwHalf + 2.3), csz = -cs;
          if (Math.hypot(csx - cup.x, csz - cup.z) > GREEN_SAFE_R) {
            var cg = new THREE.Group();
            var cpost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.5, 6), woodMat); cpost.position.y = 0.75; cg.add(cpost);
            var cTex = makeTextTexture(function (g, w, h) {
              g.fillStyle = '#0B3D2E'; g.fillRect(0, 0, w, h); g.strokeStyle = '#D4AF37'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
              g.fillStyle = '#FFE9A8'; g.textAlign = 'center'; g.textBaseline = 'middle';
              g.font = '900 56px "Noto Sans CJK KR", sans-serif'; g.fillText('도그레그', w / 2, 44);
              g.font = '900 86px "Noto Sans CJK KR", sans-serif'; g.fillText(bend > 0 ? '우측 커브 ▶' : '◀ 좌측 커브', w / 2, 132);
            }, 320, 180);
            var cBoard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 0.07), [woodMat, woodMat, woodMat, woodMat, new THREE.MeshBasicMaterial({ map: cTex }), woodMat]);
            cBoard.position.y = 1.66; cg.add(cBoard);
            cg.position.set(csx, 0, csz); cg.rotation.y = bend > 0 ? -0.5 : 0.5; group.add(cg);
            detailCounts.cornerSigns++;
            register(cg, csx, csz, 0.8, 2.0, 'cornerSign');
          }
        }
        // 페어웨이 옆 자연 바위 몇 개
        [[L * 0.27, 1], [L * 0.44, -1], [L * 0.78, 1]].forEach(function (rp) {
          var rs = rp[0], rxx = E.centerXOf(L, bend, rs) + rp[1] * (fwHalf + 2.9), rzz = -rs;
          if (Math.hypot(rxx - cup.x, rzz - cup.z) < GREEN_SAFE_R) return;
          var rockG = new THREE.Group();
          var rm = new THREE.MeshLambertMaterial({ color: 0x9AA09A }); refs.detailMats.push(rm);
          var r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), rm); r1.position.y = 0.38; r1.rotation.set(dRng(), dRng() * 3, dRng()); rockG.add(r1);
          var r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), rm); r2.position.set(0.62, 0.24, 0.18); r2.rotation.set(dRng() * 2, dRng(), dRng()); rockG.add(r2);
          rockG.position.set(rxx, 0, rzz); group.add(rockG); detailCounts.rocks++;
          register(rockG, rxx, rzz, 1.0, 1.0, 'rock');
        });
      }

      // ============================================================
      // v1.2 경사 시각화 — 은은한 흐르는 등고선·화살표 (높음=따뜻한 주황/골드, 낮음=시원한 청록)
      //   그린 위 등고선/브레이크 화살표 + 페어웨이 단면 등고선 + 진행 방향 경사 화살표
      // ============================================================
      var slopeGroup = new THREE.Group(); slopeGroup.name = 'slope-overlay'; group.add(slopeGroup); S.slopeGroup = slopeGroup;
      (function buildSlopeOverlay() {
        var elev = geom.elev || 0, undul = geom.undulation == null ? 0.4 : geom.undulation;
        var strength = clamp(0.35 + 0.65 * undul, 0.35, 1);
        var warmHex = '#FFB45A', coolHex = '#49C7B8';
        function cvTex(draw, w, h) {
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          var c2 = cv.getContext('2d'); draw(c2, w, h);
          var tx = new THREE.CanvasTexture(cv); tx.needsUpdate = true; return tx;
        }
        // 1) 그린 등고선 + 경사/브레이크 화살표 (원형 텍스처)
        var greenTex2 = cvTex(function (g, w, h) {
          var cx2 = w / 2, cy2 = h / 2, R = w / 2 - 4;
          // 은은한 높낮이 워시 (위쪽=높음 따뜻한 골드, 아래쪽=낮음 청록)
          var grd = g.createLinearGradient(0, h, 0, 0);
          var up = elev >= 0;
          grd.addColorStop(0, up ? 'rgba(73,199,184,0.16)' : 'rgba(255,180,90,0.16)');
          grd.addColorStop(1, up ? 'rgba(255,180,90,0.20)' : 'rgba(73,199,184,0.14)');
          g.save(); g.beginPath(); g.arc(cx2, cy2, R, 0, Math.PI * 2); g.clip();
          g.fillStyle = grd; g.fillRect(0, 0, w, h);
          // 브레이크(좌우 기울기) = bend 방향으로 등고선을 살짝 회전
          var rot = clamp(bend * 0.05, -0.55, 0.55);
          g.translate(cx2, cy2); g.rotate(rot); g.translate(-cx2, -cy2);
          // 물결 등고선 5줄
          for (var li = 0; li < 5; li++) {
            var y0 = 24 + li * (h - 48) / 4;
            g.beginPath();
            for (var x2 = 0; x2 <= w; x2 += 8) {
              var y2 = y0 + Math.sin((x2 / w) * Math.PI * 2 + li * 1.1) * (5 + li * 1.2);
              if (x2 === 0) g.moveTo(x2, y2); else g.lineTo(x2, y2);
            }
            g.strokeStyle = 'rgba(255,244,214,' + (0.26 + 0.10 * strength) + ')'; g.lineWidth = 2; g.setLineDash([7, 7]); g.stroke(); g.setLineDash([]);
          }
          // 화살표 3개 (오르막이면 위/핀 방향, 내리막이면 아래/티 방향)
          g.strokeStyle = up ? 'rgba(255,214,120,0.9)' : 'rgba(140,235,220,0.9)';
          g.fillStyle = g.strokeStyle; g.lineWidth = 4; g.lineCap = 'round';
          [0.3, 0.5, 0.7].forEach(function (fx2, ai) {
            var ax = w * fx2, ay = cy2;
            var dirUp = up ? -1 : 1;
            g.beginPath(); g.moveTo(ax, ay + 16 * -dirUp); g.lineTo(ax, ay - 14 * -dirUp); g.stroke();
            g.beginPath(); g.moveTo(ax - 8, ay - 2 * -dirUp); g.lineTo(ax, ay - 15 * -dirUp); g.lineTo(ax + 8, ay - 2 * -dirUp); g.closePath(); g.fill();
          });
          // 좌우 브레이크 화살표 (휘는 홀)
          if (Math.abs(bend) > 3) {
            var bx2 = cx2, by2 = cy2, sgn = bend > 0 ? 1 : -1;
            g.strokeStyle = 'rgba(255,255,255,0.75)'; g.beginPath();
            g.moveTo(bx2 - 26 * sgn, by2 - 20); g.lineTo(bx2 + 24 * sgn, by2 - 20); g.stroke();
            g.beginPath(); g.moveTo(bx2 + 12 * sgn, by2 - 28); g.lineTo(bx2 + 26 * sgn, by2 - 20); g.lineTo(bx2 + 12 * sgn, by2 - 12); g.closePath(); g.fill();
          }
          g.restore();
        }, 256, 256);
        var greenOverlay = new THREE.Mesh(new THREE.CircleGeometry(greenR * 0.985, 40), new THREE.MeshBasicMaterial({ map: greenTex2, transparent: true, opacity: 0.9 * strength, depthWrite: false }));
        greenOverlay.rotation.x = -PI / 2; greenOverlay.position.set(cup.x, 0.055, cup.z); slopeGroup.add(greenOverlay);
        detailCounts.slopeLines++;
        // 2) 페어웨이 등고선 (높낮이 색조) — 8m 간격 가로선
        var cWarm = new THREE.Color(warmHex), cCool = new THREE.Color(coolHex);
        for (var ss = 5; ss < L - 2.5; ss += 8) {
          var sl = ss / L;
          var hiSide = elev >= 0 ? sl : 1 - sl;             // 컵 쪽이 높으면 진행할수록 따뜻한 색
          var col = cCool.clone().lerp(cWarm, clamp(hiSide, 0, 1));
          var lineMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: (0.26 + 0.18 * undul), depthWrite: false });
          var cxs = E.centerXOf(L, bend, ss);
          var wLine = fwHalf * 1.95 * (0.9 + 0.1 * Math.sin(ss * 0.12 + geom.no));
          var line = new THREE.Mesh(new THREE.PlaneGeometry(wLine, 0.07 + 0.04 * undul), lineMat);
          line.rotation.x = -PI / 2; line.position.set(cxs, 0.046, -ss);
          line.userData.slopeLine = true; slopeGroup.add(line); detailCounts.slopeLines++;
        }
        // 3) 페어웨이 경사 화살표 (16m 간격, 오르막=앞쪽 / 내리막=뒤쪽)
        var arrowTex = cvTex(function (g, w, h) {
          g.clearRect(0, 0, w, h);
          g.strokeStyle = 'rgba(255,250,235,0.95)'; g.fillStyle = 'rgba(255,244,214,0.95)'; g.lineWidth = 6; g.lineCap = 'round';
          g.beginPath(); g.moveTo(w / 2, h * 0.78); g.lineTo(w / 2, h * 0.32); g.stroke();
          g.beginPath(); g.moveTo(w * 0.24, h * 0.44); g.lineTo(w / 2, h * 0.18); g.lineTo(w * 0.76, h * 0.44); g.closePath(); g.fill();
        }, 96, 128);
        var arrowMat = new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, opacity: clamp(0.34 + 0.36 * strength, 0.34, 0.8) * (Math.abs(elev) > 0.12 ? 1 : 0.45), depthWrite: false });
        for (var as = 11; as < L - 4; as += 16) {
          var cxa = E.centerXOf(L, bend, as);
          var ar = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.25), arrowMat);
          ar.rotation.x = -PI / 2; ar.rotation.z = elev >= 0 ? 0 : PI;
          ar.position.set(cxa, 0.05, -as); slopeGroup.add(ar); detailCounts.slopeLines++;
        }
        // 4) 그린 브레이크 화살표 (그린 옆 작은 화살표 — bend 방향)
        if (Math.abs(bend) > 2) {
          var brkMat = new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, opacity: 0.55, depthWrite: false, color: 0xA8ECDE });
          var brk = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.8), brkMat);
          brk.rotation.x = -PI / 2; brk.rotation.z = bend > 0 ? -PI / 2 : PI / 2;
          brk.position.set(cup.x, 0.058, cup.z + greenR * 0.45); slopeGroup.add(brk); detailCounts.slopeLines++;
        }
      })();
      S.detailCounts = detailCounts;

      // ---- 조명탑 5개 ----
      var poleMat = new THREE.MeshLambertMaterial({ color: 0x7D8A8F });
      var poleBulbMat = new THREE.MeshBasicMaterial({ color: th.night ? 0xFFE6A8 : 0xBFC7CC });
      refs.poleBulbMat = poleBulbMat;
      var lpPos = [
        [-(fwHalf + 2.6), -L * 0.26], [fwHalf + 2.6, -L * 0.42], [-(fwHalf + 2.6), -L * 0.56],
        [fwHalf + 2.6, -L * 0.70], [-(fwHalf + 2.8), -(L - 12)]
      ];
      refs.poleHalos = [];
      var haloDot = makeDotTexture();
      lpPos.forEach(function (pp, i) {
        var lp = new THREE.Group();
        var tall = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6.4, 8), poleMat);
        tall.position.y = 3.2; lp.add(tall);
        var dirX = pp[0] > 0 ? -1 : 1;
        var arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.1), poleMat);
        arm.position.set(dirX * 0.5, 6.35, 0); lp.add(arm);
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), poleBulbMat);
        bulb.position.set(dirX * 1.0, 6.28, 0); lp.add(bulb);
        var lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.26, 10, 1, true), poleMat);
        lampShade.position.set(dirX * 1.0, 6.48, 0); lp.add(lampShade);
        var halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloDot, color: 0xFFE2A6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.scale.set(4.2, 4.2, 1); halo.position.set(dirX * 1.0, 6.28, 0); lp.add(halo);
        refs.poleHalos.push(halo);
        lp.position.set(pp[0], 0, pp[1]);
        group.add(lp);
        S.obstacles.push({ x: pp[0], z: pp[1], r: 0.6, h: 6.6, obj: lp, kind: 'pole' });
      });
      // 야간 포인트 라이트 2개
      [[E.centerXOf(L, bend, L * 0.3), -L * 0.3], [E.centerXOf(L, bend, L * 0.72), -L * 0.72]].forEach(function (pl2) {
        var light = new THREE.PointLight(0xFFD98A, 1.55 * th.poleGlow, Math.max(46, L * 0.62), 1.6);
        light.position.set(pl2[0], 5.6, pl2[1]);
        group.add(light); refs.lightPoles.push(light);
      });

      S.refs = refs;
      applyThemeColorsOnly();
      S.holeGroup = group;
      // 파티클 영역을 홀에 맞게 재배치
      var pr = E.makeRng(geom.no * 71 + 3);
      for (var pj = 0; pj < PCOUNT; pj++) {
        S.pData.pos[pj * 3] = (pr() - 0.5) * (obHalf * 2 + 30);
        S.pData.pos[pj * 3 + 1] = pr() * 13 + 0.6;
        S.pData.pos[pj * 3 + 2] = 8 - pr() * (L + 24);
      }
      S.particles.geometry.attributes.position.needsUpdate = true;
      return group;
    }

    function applyThemeColorsOnly() {
      // applyTheme 전체를 다시 호출하면 하늘/파티클까지 갱신됨
      var th = S.theme;
      applyThemeByName(th.season, th.time);
    }
    function applyThemeByName(season, time) {
      // applyTheme 내부에서 S.refs가 이미 준비돼 있으면 홀 색도 함께 갱신
      applyTheme(season, time);
    }

    /* ---------- 골퍼/공/심판 배치 ---------- */
    function setGolferCustom(custom) {
      var c = E.sanitizeCustom(custom);
      if (S.golfer && S.golfer.custom && JSON.stringify(S.golfer.custom) === JSON.stringify(c)) return;
      if (S.golfer) { disposeObject(S.golfer.root); }
      var g = buildGolfer(c);
      scene.add(g.root);
      S.golfer = g;
    }
    function dirOf(aimRad) { return new THREE.Vector3(Math.sin(aimRad), 0, -Math.cos(aimRad)); }
    function placeGolferAt(x, z, aimRad) {
      var d = dirOf(aimRad);
      var rt = { x: Math.cos(aimRad), z: Math.sin(aimRad) };
      // v1.2 측면 어드레스(오른손잡이): 몸은 목표선에서 오른쪽(+rt)을 향해 90° 서고
      // 왼쪽 어깨(로컬 +X)가 목표 방향(d)을 가리킨다. 양발·어깨는 목표선과 나란히!
      var sc = (S.golfer && S.golfer.scale) ? S.golfer.scale : 1;
      var off = 0.66 * sc;   // 클럽 헤드가 공에 닿도록 몸 중심을 공에서 -rt 방향으로
      S.golfer.root.position.set(x - rt.x * off - d.x * 0.04, 0, z - rt.z * off - d.z * 0.04);
      S.golfer.root.rotation.y = Math.atan2(rt.x, rt.z);   // 로컬 +Z → +rt, 로컬 +X → +d
      S.golfer.root.userData.stance = 'side-on';
    }
    function placeRefereeAt(x, z, aimRad) {
      var d = dirOf(aimRad);
      var rx = x + Math.cos(aimRad) * 3.6 - d.x * 2.4;
      var rz = z + Math.sin(aimRad) * 3.6 - d.z * 2.4;
      S.ref.position.set(rx, 0, rz);
      S.ref.rotation.y = Math.atan2(x - rx, z - rz);
      S.ref.visible = true;
    }
    function setBalls(list) {
      // list: [{id, x, z, color, active}]
      var seen = {};
      list.forEach(function (b) {
        seen[b.id] = 1;
        var mesh = S.ballMeshes[b.id];
        if (!mesh) {
          var mat = new THREE.MeshPhongMaterial({ color: b.color || '#FFFFFF', map: S.ballSpinTex, specular: 0xffffff, shininess: 46 });
          mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 14), mat);
          S.ballsGroup.add(mesh); S.ballMeshes[b.id] = mesh;
        } else {
          mesh.material.color.set(b.color || '#FFFFFF');
        }
        if (!S.flight || S.flight.id !== b.id) mesh.position.set(b.x, 0.09, b.z);
      });
      Object.keys(S.ballMeshes).forEach(function (id) {
        if (!seen[id]) { disposeObject(S.ballMeshes[id]); delete S.ballMeshes[id]; }
      });
    }
    function setActiveBall(id) { S.activeBallId = id; }

    /* ---------- 착지 링 / 조준선 (v1.2: 저탄도 캐리 26% → 긴 굴림 74% 궤적 미리보기) ---------- */
    function updateAimVisuals() {
      var geom = S.geom;
      if (!geom || !S.ballPos) { S.ring.group.visible = false; S.aimLine.visible = false; S.rollLine.visible = false; return; }
      var show = (S.phase === 'address' || S.phase === 'backswing') && !S.flight;
      S.ring.group.visible = show; S.aimLine.visible = show; S.rollLine.visible = show;
      if (!show) return;
      var bx = S.ballPos.x, bz = S.ballPos.z;
      var lie = S.lie || 'fairway';
      var maxDist = S.maxDist || 105;
      var exp = S.exp || 1.6;
      // 게이지 예약 세기(S.power)가 있으면 그 세기로 실시간 미리보기, 없으면 금색 존(핀) 기준
      var p = clamp(S.power > 0.045 ? S.power : (S.needPower != null ? S.needPower : 0.55), 0.05, 1);
      var shortGame = !!(S.shortGame || lie === 'green');
      var dist0 = E.distanceForPower(p, maxDist, exp);
      // 바람·경사·러프 감속·OB 완충까지 실제 샷 계산(shotEndpoint)과 동일한 예상 지점
      var traj = E.shotTrajectory
        ? E.shotTrajectory(geom, { fromX: bx, fromZ: bz, aim: S.aim, dist: dist0, errorDeg: 0, lie: lie, shortGame: shortGame })
        : (function () {
            var ep = E.shotEndpoint(geom, { fromX: bx, fromZ: bz, aim: S.aim, dist: dist0, errorDeg: 0, lie: lie, shortGame: shortGame });
            return { carryX: bx + (ep.toX - bx) * 0.26, carryZ: bz + (ep.toZ - bz) * 0.26, toX: ep.toX, toZ: ep.toZ, apex: 1.2, carryFrac: 0.26 };
          })();
      var cx = traj.carryX, cz = traj.carryZ;   // 낮게 날아간 착지(캐리) 지점
      var ex = traj.toX, ez = traj.toZ;         // 길게 굴러 멈추는 최종 안착 지점
      S.lastTraj = traj;

      // 바깥 금색 링 = 공이 최종적으로 멈출 자리 (금색 존 = 핀 정확 안착)
      S.ring.group.position.set(ex, 0, ez);
      var near = S.needPower != null && Math.abs(p - S.needPower) <= E.SWEET_BAND;
      var rc = near ? 0xFFE45C : 0xD4AF37;
      S.ring.outer.material.color.setHex(rc); S.ring.inner.material.color.setHex(rc);
      // 안쪽 흰 링 = 첫 착지(캐리) 지점
      S.ring.stop.position.set(cx - ex, 0.06, cz - ez);

      var ap = S.aimLine.geometry.attributes.position;
      ap.setXYZ(0, bx, 0.09, bz); ap.setXYZ(1, cx, 0.09, cz); ap.setXYZ(2, cx, 0.09, cz); ap.setXYZ(3, cx, 0.09, cz);
      ap.needsUpdate = true; S.aimLine.computeLineDistances();
      var rp = S.rollLine.geometry.attributes.position;
      rp.setXYZ(0, cx, 0.075, cz); rp.setXYZ(1, ex, 0.075, ez); rp.setXYZ(2, ex, 0.075, ez); rp.setXYZ(3, ex, 0.075, ez);
      rp.needsUpdate = true; S.rollLine.computeLineDistances();
      S.aimMeta = { carryX: cx, carryZ: cz, toX: ex, toZ: ez, apex: traj.apex || 0, carryFrac: traj.carryFrac || 0.26 };
    }

    /* ---------- 샷 애니메이션 ---------- */
    var shotResolve = null;
    function playShot(o) {
      // o: {id, fromX, fromZ, toX, toZ, apex, flightMs, rollMs, onImpact}
      return new Promise(function (resolve) {
        var mesh = S.ballMeshes[o.id];
        if (!mesh) return resolve();
        var fx = o.fromX, fz = o.fromZ, tx = o.toX, tz = o.toZ;
        var dx = tx - fx, dz = tz - fz;
        var carryFrac = o.carryFrac == null ? 0.8 : o.carryFrac;
        var lx = fx + dx * carryFrac, lz = fz + dz * carryFrac;
        var travelLen = Math.hypot(dx, dz) || 1;
        var trx = -dz / travelLen, trz = dx / travelLen;        // 진행 방향 오른쪽 단위벡터
        var bendAmt = S.geom ? (S.geom.bend || 0) : 0;
        var undul = (S.geom && S.geom.undulation != null) ? S.geom.undulation : 0.4;
        var elevS = S.geom ? (S.geom.elev || 0) : 0;
        // v1.2: 잔디 좌우 브레이크(휘는 정도) + 오르막 감속/내리막 가속 + 굴러가는 회전
        var breakM = (o.shortGame || o.lie === 'green') ? 0 : clamp(bendAmt * 0.010 * (0.4 + undul) * travelLen / 60, -0.55, 0.55);
        S.flight = {
          id: o.id, mesh: mesh, fx: fx, fz: fz, lx: lx, lz: lz, tx: tx, tz: tz,
          apex: o.apex == null ? 1.1 : o.apex, flightMs: o.flightMs || 480, rollMs: o.rollMs || 1100,
          rollBounce: o.rollBounce == null ? 0.07 : o.rollBounce,
          breakM: o.rollBreak == null ? breakM : o.rollBreak,
          easePow: elevS > 0.18 ? 2.45 : elevS < -0.18 ? 1.75 : 2.15,
          trx: trx, trz: trz, prevX: fx, prevZ: fz, spin: 0,
          t0: S.t, impacted: false, onImpact: o.onImpact || null, resolve: resolve,
          dirX: Math.atan2(dx, dz) // 방향(카메라 추적용)
        };
        S.trailPts = []; S.trailFade = 0;
        S.trail.material.opacity = 0.0;
        S.trail.geometry.setDrawRange(0, 0);
        if (S.trailGlow) { S.trailGlow.material.opacity = 0; S.trailGlow.geometry.setDrawRange(0, 0); }
        if (S.trailCore) { S.trailCore.material.opacity = 0; S.trailCore.geometry.setDrawRange(0, 0); }
        S.ring.group.visible = false; S.aimLine.visible = false; S.rollLine.visible = false;
      });
    }

    function updateFlight() {
      var f = S.flight; if (!f) return;
      var el = (S.t - f.t0) * 1000;
      var m = f.mesh;
      if (el <= f.flightMs) {
        var t = clamp01(el / f.flightMs);
        if (!f.impacted) { f.impacted = true; if (f.onImpact) f.onImpact(); }
        var x = f.fx + (f.lx - f.fx) * t, z = f.fz + (f.lz - f.fz) * t;
        var y = 0.09 + f.apex * Math.sin(PI * Math.pow(t, 0.95));
        m.position.set(x, y, z);
        // 비행 중 약한 역회전(백스핀 느낌)
        if (m.rotateOnWorldAxis) { _spinAxis.set(f.tx - f.fx, 0, f.tz - f.fz).normalize(); if (_spinAxis.lengthSq() > 0) m.rotateOnWorldAxis(_spinAxis, -0.9 * (1 / 60)); }
        f.prevX = x; f.prevZ = z;
        pushTrail(x, y, z);
        S.camMode = 'follow';
        S.camBlend = 4.0;
        var vx = f.lx - f.fx, vz = f.lz - f.fz; var vl = Math.hypot(vx, vz) || 1;
        var px = x - (vx / vl) * 4.6, pz = z - (vz / vl) * 4.6;
        S.camPosT.set(clamp(px, -60, 60), Math.max(1.55, 1.25 + y * 0.35), pz);
        S.camLookT.set(x, Math.max(0.22, y * 0.55), z);
      } else if (el <= f.flightMs + f.rollMs) {
        var t2 = clamp01((el - f.flightMs) / f.rollMs);
        var ease = 1 - Math.pow(1 - t2, f.easePow || 2.15);
        var lat = Math.sin(PI * t2) * (f.breakM || 0);        // 잔디 좌우 브레이크로 휘어 굴러감
        var x2 = f.lx + (f.tx - f.lx) * ease + (f.trx || 0) * lat;
        var z2 = f.lz + (f.tz - f.lz) * ease + (f.trz || 0) * lat;
        var bounce = Math.abs(Math.sin(t2 * PI * 2.2)) * (1 - t2) * (f.rollBounce == null ? 0.07 : f.rollBounce);
        m.position.set(x2, 0.09 + bounce, z2);
        // 굴러가는 공 회전(스핀): 이동한 거리 / 공 반지름(0.09m)만큼 진행 방향 축으로 회전
        var pdx = x2 - (f.prevX == null ? f.lx : f.prevX), pdz = z2 - (f.prevZ == null ? f.lz : f.prevZ);
        var pd = Math.hypot(pdx, pdz);
        if (pd > 1e-5 && m.rotateOnWorldAxis) {
          _spinAxis.set(pdz / pd, 0, -pdx / pd).normalize();
          m.rotateOnWorldAxis(_spinAxis, pd / 0.09);
        }
        f.prevX = x2; f.prevZ = z2;
        pushTrail(x2, 0.12 + bounce, z2);
        var cx = f.tx, cz = f.tz;
        var dStart = Math.hypot(f.fx - S.geom.cup.x, f.fz - S.geom.cup.z);
        var dEnd = Math.hypot(f.tx - S.geom.cup.x, f.tz - S.geom.cup.z);
        if (dEnd < 9.5) {
          // 깃대 근처 클로즈업
          var toCupX = S.geom.cup.x - x2, toCupZ = S.geom.cup.z - z2; var tcl = Math.hypot(toCupX, toCupZ) || 1;
          S.camPosT.set(x2 - (toCupX / tcl) * 3.0 + 0.7, 1.35, z2 - (toCupZ / tcl) * 3.0 + 0.4);
          S.camLookT.set(S.geom.cup.x * 0.55 + x2 * 0.45, 0.45, S.geom.cup.z * 0.55 + z2 * 0.45);
        } else {
          S.camPosT.set(x2 - (f.tx - f.fx) / Math.max(1, Math.hypot(f.tx - f.fx, f.tz - f.fz)) * 5.0, 2.3,
            z2 - (f.tz - f.fz) / Math.max(1, Math.hypot(f.tx - f.fx, f.tz - f.fz)) * 5.0);
          S.camLookT.set(x2, 0.3, z2);
        }
        S.camBlend = 4.5;
      } else {
        var res = f.resolve; S.flight = null;
        S.trailFade = 1.0;
        if (res) res();
      }
    }
    var TRAIL_MAX = 90;
    function pushTrail(x, y, z) {
      if (S.trailPts.length >= TRAIL_MAX) S.trailPts.shift();
      S.trailPts.push(x, y, z);
      var n = S.trailPts.length / 3;
      for (var i = 0; i < S.trailPts.length; i++) S.trailArr[i] = S.trailPts[i];
      S.trail.geometry.attributes.position.needsUpdate = true;
      S.trail.geometry.setDrawRange(0, n);
      S.trail.material.opacity = 0.82;
      if (S.trailGlowArr) {
        for (var j = 0; j < S.trailPts.length; j++) S.trailGlowArr[j] = S.trailPts[j];
        if (S.trailGlow) {
          S.trailGlow.geometry.attributes.position.needsUpdate = true;
          S.trailGlow.geometry.setDrawRange(0, n);
          S.trailGlow.material.opacity = 0.95;
        }
        if (S.trailCore) { S.trailCore.material.opacity = 0.9; }
      }
    }

    /* ---------- 카메라 ---------- */
    var _camFinal = new THREE.Vector3();
    var _spinAxis = new THREE.Vector3(1, 0, 0);
    function distPointSeg2D(px, pz, ax, az, bx2, bz2) {
      var vx = bx2 - ax, vz = bz2 - az;
      var l2 = vx * vx + vz * vz || 1;
      var t = clamp01(((px - ax) * vx + (pz - az) * vz) / l2);
      return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
    }
    // v1.1: 카메라 최소 안전 높이(terrainY + 1.8m) + 조명탑·나무·클럽하우스·파라솔 회피
    function resolveCameraSafety() {
      _camFinal.copy(S.camPos);
      if (_camFinal.y < 1.8) _camFinal.y = 1.8;
      var obs = S.obstacles || [];
      for (var i = 0; i < obs.length; i++) {
        var o = obs[i];
        var dx = _camFinal.x - o.x, dz = _camFinal.z - o.z;
        var d = Math.hypot(dx, dz);
        var rr = o.r + 0.9;
        if (d < rr) {
          if (d < 0.001) { dx = 1; dz = 0; d = 1; }
          _camFinal.x = o.x + (dx / d) * rr;
          _camFinal.z = o.z + (dz / d) * rr;
        }
      }
      // 그린/퍼터 모드에서도 최소 높이 보장
      if (_camFinal.y < 1.8) _camFinal.y = 1.8;
    }
    // 카메라 → 시선 타겟 선분에 3.5m 이내로 가까운 소품은 자동 숨김(가림 방지)
    function updateObstacleOcclusion() {
      var obs = S.obstacles || [];
      var cx = _camFinal.x, cz = _camFinal.z;
      var lx = S.camLook.x, lz = S.camLook.z;
      for (var i = 0; i < obs.length; i++) {
        var o = obs[i];
        var dSeg = distPointSeg2D(o.x, o.z, cx, cz, lx, lz);
        var dCam = Math.hypot(o.x - cx, o.z - cz);
        var hide = (dSeg < 3.5 && dCam < 22) || dCam < o.r + 0.9;
        if (hide !== !!o.hidden) {
          o.hidden = hide;
          if (o.obj) o.obj.visible = !hide;
        }
      }
    }
    function updateCamera(dt) {
      if (S.camMode === 'aim' && S.ballPos) {
        var geom = S.geom;
        var d = dirOf(S.aim);
        var bx = S.ballPos.x, bz = S.ballPos.z;
        var putting = S.lie === 'green';
        var approach = !putting && !!S.shortGame;
        var back = putting ? 3.2 : (approach ? 5.2 : 6.2);
        var up = putting ? 1.85 : (approach ? 3.2 : 5.35);
        var rx = Math.cos(S.aim), rz = Math.sin(S.aim);
        var lat = putting ? 0.55 : (approach ? 1.05 : 0.95);
        var onGreen = putting || approach;
        S.camPosT.set(bx - d.x * back + rx * lat, up, bz - d.z * back + rz * lat);
        S.camLookT.set(bx + d.x * (onGreen ? 6 : 5.6) + rx * (onGreen ? 0.1 : 0.22), onGreen ? 0.35 : 0.12, bz + d.z * (onGreen ? 6 : 5.6) + rz * (onGreen ? 0.1 : 0.22));
        S.camBlend = 6.0;
      }
      var k = 1 - Math.exp(-dt * S.camBlend);
      S.camPos.lerp(S.camPosT, k);
      S.camLook.lerp(S.camLookT, k);
      resolveCameraSafety();
      camera.position.copy(_camFinal);
      camera.lookAt(S.camLook);
      updateObstacleOcclusion();
    }
    function snapCamera() {
      S.camPos.copy(S.camPosT); S.camLook.copy(S.camLookT);
      resolveCameraSafety();
      camera.position.copy(_camFinal); camera.lookAt(S.camLook);
      updateObstacleOcclusion();
    }

    /* ---------- 프레임 루프 ---------- */
    function animate(ms) {
      if (S.disposed) return;
      S.raf = global.requestAnimationFrame(animate);
      var now = ms / 1000;
      var dt = Math.min(0.05, S.lastMs ? now - S.lastMs : 0.016);
      S.lastMs = now;
      S.t += dt;

      // 스윙 상태 부드럽게 보간
      var ks = 1 - Math.exp(-dt * 16);
      S.sw += (S.tSw - S.sw) * ks;
      S.fin += (S.tFin - S.fin) * ks;
      if (S.golfer) {
        S.golfer.updatePose({ sw: S.sw, fin: S.fin, phase: S.phase, t: S.t });
      }
      // 심판 미세 움직임
      if (S.ref && S.ref.visible) S.ref.position.y = Math.sin(S.t * 1.4) * 0.012;

      // v2.0 컬러 깃발 흔들림 — 천을 여러 조각 메시로 물결치게(바람에 펄럭)
      if (S.refs && S.refs.flagCloth) {
        var fc = S.refs.flagCloth, ba = fc.userData.base, pa = fc.geometry.attributes.position;
        if (ba && pa) {
          for (var fi = 0; fi < pa.count; fi++) {
            var bx0 = ba[fi * 3], by0 = ba[fi * 3 + 1];
            var kf = clamp01((bx0 + 0.23) / 0.46);
            pa.setZ(fi, Math.sin(bx0 * 15 - S.t * 5.4 + by0 * 5) * 0.07 * kf + Math.sin(S.t * 2.3 + bx0 * 6) * 0.022 * kf);
            pa.setY(fi, by0 - kf * kf * 0.035 + Math.sin(bx0 * 9 - S.t * 4.2) * 0.014 * kf);
          }
          pa.needsUpdate = true; fc.geometry.computeVertexNormals();
        }
        fc.rotation.y = Math.sin(S.t * 1.6) * 0.12;
      }
      // v2.0 천천히 흐르는 구름 — 좌우로 완만하게 이동 + 살짝 떠다님
      clouds.children.forEach(function (c, ci) {
        if (c.userData.baseX == null) return;
        c.position.x = c.userData.baseX + Math.sin(S.t * 0.045 + c.userData.ph * 0.4) * 26 + ((ci % 2) ? 1 : -1) * ((S.t * 0.5) % 14);
        c.position.y = c.userData.baseY + Math.sin(S.t * 0.22 + ci) * 1.2;
      });
      // v2.0 퍼팅 그리드: 격자 텍스처가 경사 방향으로 흐르고, 빛나는 점이 굴러 내려간다
      if (S.putt && S.putt.group.visible) {
        var pt = S.putt, spd = pt.speed, fl = pt.flow;
        pt.tex.offset.x -= fl.x * spd * 0.22 * dt;
        pt.tex.offset.y -= fl.z * spd * 0.22 * dt;
        pt.mat.opacity = 0.66 + 0.14 * Math.sin(S.t * 2.6);
        var Rg = pt.R || 5;
        for (var di = 0; di < pt.dotPos.length; di++) {
          var dd = pt.dotPos[di];
          dd.x += fl.x * spd * dd.sp * dt; dd.z += fl.z * spd * dd.sp * dt;
          if (Math.hypot(dd.x, dd.z) > Rg) { dd.x = -dd.x * 0.2 + (pt.flow.z || 0) * (Math.sin(di * 2.1) * Rg * 0.5); dd.z = -dd.z * 0.2 - (pt.flow.x || 0) * (Math.sin(di * 2.1) * Rg * 0.5); }
          pt.dotArr[di * 3] = pt.cx + dd.x; pt.dotArr[di * 3 + 1] = 0.085 + 0.02 * Math.sin(S.t * 3 + dd.ph); pt.dotArr[di * 3 + 2] = pt.cz + dd.z;
        }
        pt.dotGeo.attributes.position.needsUpdate = true;
        pt.dots.material.opacity = 0.72 + 0.24 * Math.sin(S.t * 3.4);
      }
      // 경사 오버레이 은은한 숨쉬기 + 연못 물결 반짝임
      if (S.slopeGroup) S.slopeGroup.children.forEach(function (ch, ci) { if (ch.userData && ch.userData.ripple != null) ch.scale.setScalar(1 + 0.06 * Math.sin(S.t * 1.8 + ci)); });
      if (S.flagGroup) S.flagGroup.visible = S.flagOut;

      // 공 비행
      updateFlight();

      // 공 그림자
      if (S.ballMeshes[S.activeBallId]) {
        var bm = S.ballMeshes[S.activeBallId];
        S.ballShadow.position.set(bm.position.x, 0.04, bm.position.z);
        var sc = clamp(1 - (bm.position.y - 0.09) / 12, 0.35, 1);
        S.ballShadow.scale.setScalar(sc);
        S.ballShadow.material.opacity = 0.4 * sc;
      }

      // 트레일 페이드
      if (S.trailFade > 0) {
        S.trailFade = Math.max(0, S.trailFade - dt * 1.4);
        S.trail.material.opacity = 0.82 * S.trailFade;
        if (S.trailGlow) S.trailGlow.material.opacity = 0.95 * S.trailFade;
        if (S.trailCore) S.trailCore.material.opacity = 0.9 * S.trailFade;
        if (S.trailFade <= 0) {
          S.trailPts = []; S.trail.geometry.setDrawRange(0, 0);
          if (S.trailGlow) S.trailGlow.geometry.setDrawRange(0, 0);
        }
      }

      // 파티클
      if (S.particles && S.pData) {
        var th = S.theme.particle;
        var arr = S.pData.pos, seeds = S.pData.seed;
        var fall = th.fall, drift = th.drift;
        for (var i = 0; i < PCOUNT; i++) {
          var ix = i * 3;
          arr[ix + 1] -= fall * dt * (0.7 + seeds[i] * 0.6);
          arr[ix] += Math.sin(S.t * 0.8 + seeds[i] * 9) * drift * dt + drift * 0.35 * dt;
          if (arr[ix + 1] < 0.2) { arr[ix + 1] = 13 + seeds[i] * 2; arr[ix] = (seeds[i] - 0.5) * 60; arr[ix + 2] = 5 - ((S.t * 7 + seeds[i] * 50) % 60); }
          if (th.type === 'mote' && arr[ix + 1] < 3) arr[ix + 1] += 0.4;
        }
        S.particles.geometry.attributes.position.needsUpdate = true;
      }

      // 조준 시각물
      if (S.golfer) placeGolferAt(S.golferBall ? S.golferBall.x : 0, S.golferBall ? S.golferBall.z : 0, S.aim);
      updateAimVisuals();

      // 플레이어 라이트 위치
      if (S.ballPos) playerLight.position.set(S.ballPos.x, 3.2, S.ballPos.z - 1.0);

      updateCamera(dt);
      renderer.render(scene, camera);
    }

    function start() {
      if (S.running || S.disposed) return;
      S.running = true; S.lastMs = 0;
      S.raf = global.requestAnimationFrame(animate);
    }

    // 초기 테마 적용
    applyTheme('spring', 'day');

    var ctrl = {
      three: THREE, renderer: renderer, scene: scene, camera: camera,
      resize: resize, start: start,
      pause: function () { S.running = false; if (S.raf) { global.cancelAnimationFrame(S.raf); S.raf = 0; } },
      resume: function () { if (S.disposed) return; start(); },
      loadHole: function (geom, courseId) { loadHole(geom, courseId); },
      setTheme: function (season, time) { applyThemeByName(season, time); },
      setGolferCustom: setGolferCustom,
      placeGolfer: function (x, z, aimRad) {
        S.golferBall = { x: x, z: z };
        S.aim = aimRad;
        placeGolferAt(x, z, aimRad);
        placeRefereeAt(x, z, aimRad);
      },
      setAim: function (a) { S.aim = a; },
      setPower: function (p, needPower) { S.power = p; S.needPower = needPower; },
      setShotConfig: function (cfg) {
        // {ballPos:{x,z}, lie, maxDist, exp, needPower, slopeSign, shortGame, mode}
        if (cfg.ballPos) S.ballPos = { x: cfg.ballPos.x, z: cfg.ballPos.z };
        if (cfg.lie) S.lie = cfg.lie;
        if (cfg.maxDist) S.maxDist = cfg.maxDist;
        if (cfg.exp) S.exp = cfg.exp;
        if (cfg.needPower !== undefined) S.needPower = cfg.needPower;
        if (cfg.slopeSign !== undefined) S.slopeSign = cfg.slopeSign;
        if (cfg.shortGame !== undefined) S.shortGame = !!cfg.shortGame;
        if (cfg.mode) S.shotMode = cfg.mode;
      },
      setPhase: function (phase) {
        S.phase = phase;
        if (phase === 'address') { S.tSw = 0; S.tFin = 0; S.camMode = 'aim'; }
        else if (phase === 'backswing') { S.tFin = 0; }
        else if (phase === 'impact') { S.tSw = 0; S.tFin = 0; }
        else if (phase === 'finish') { S.tSw = 0; S.tFin = 1; }
      },
      setCharge: function (power) { S.tSw = clamp01(power); },
      snapCamera: snapCamera,
      setFlagOut: function (out) { S.flagOut = !!out; },
      setPuttingMode: function (on) { S.putting = !!on; if (S.putt) S.putt.group.visible = !!on; },
      setBalls: setBalls,
      setActiveBall: setActiveBall,
      setBallPos: function (id, x, z) {
        var m = S.ballMeshes[id];
        if (m) m.position.set(x, 0.09, z);
      },
      playShot: playShot,
      placeReferee: placeRefereeAt,
      hideReferee: function () { S.ref.visible = false; },
      project: function (x, y, z) {
        var v = new THREE.Vector3(x, y, z).project(camera);
        var w = container.clientWidth || 390, h = container.clientHeight || 844;
        return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 && v.z > -1 };
      },
      debugCamera: function () {
        return {
          cam: [_camFinal.x, _camFinal.y, _camFinal.z],
          look: [S.camLook.x, S.camLook.y, S.camLook.z],
          obstacles: (S.obstacles || []).length,
          hidden: (S.obstacles || []).filter(function (o) { return o.hidden; }).length,
          shortGame: !!S.shortGame, shotMode: S.shotMode
        };
      },
      debugAimVisual: function () {
        var g = S.ring && S.ring.group;
        var m = S.aimMeta || {};
        return {
          visible: !!(g && g.visible), x: g ? g.position.x : 0, z: g ? g.position.z : 0,
          lineVisible: !!(S.aimLine && S.aimLine.visible), power: S.power, needPower: S.needPower,
          shortGame: !!S.shortGame,
          carryX: m.carryX, carryZ: m.carryZ, toX: m.toX, toZ: m.toZ, apex: m.apex, carryFrac: m.carryFrac,
          slopeItems: S.slopeGroup ? S.slopeGroup.children.length : 0,
          details: S.detailCounts || null
        };
      },
      debugGolfer: function () {
        return S.golfer ? { modelInfo: S.golfer.modelInfo, custom: S.golfer.custom } : null;
      },
      debugCourse: function () {
        return { courseId: S.courseId, details: S.detailCounts || null, slopeItems: S.slopeGroup ? S.slopeGroup.children.length : 0, obstacles: (S.obstacles || []).length };
      },
      debugPutt: function () {
        var p = S.putt || null;
        return {
          putting: !!S.putting, visible: !!(p && p.group && p.group.visible), dots: p ? p.dotPos.length : 0,
          flow: p ? [+p.flow.x.toFixed(2), +p.flow.z.toFixed(2)] : null, speed: p ? +p.speed.toFixed(2) : 0,
          offset: p ? [+p.tex.offset.x.toFixed(3), +p.tex.offset.y.toFixed(3)] : null, opacity: p ? +p.mat.opacity.toFixed(2) : 0
        };
      },
      debugField: function () {
        var fc = S.refs && S.refs.flagCloth;
        return {
          rimLight: +rimLight.intensity.toFixed(2), fogNear: scene.fog.near, fogFar: scene.fog.far,
          clouds: clouds.children.length, cloudDrift: clouds.children[0] ? +clouds.children[0].position.x.toFixed(2) : 0,
          flagWave: !!(fc && fc.userData.base), flagSegments: fc ? fc.geometry.attributes.position.count : 0,
          teeMat3d: !!(S.refs && S.refs.teeMat3d), trailGlow: !!S.trailGlow, trailGlowOpacity: S.trailGlow ? +S.trailGlow.material.opacity.toFixed(2) : 0, flagOut: !!S.flagOut
        };
      },
      debugBall: function (id) {
        var m = S.ballMeshes[id || S.activeBallId];
        return m ? {
          x: +m.position.x.toFixed(3), y: +m.position.y.toFixed(3), z: +m.position.z.toFixed(3),
          flight: !!S.flight, spin: S.flight ? +S.flight.spin : 0,
          flightInfo: S.flight ? { apex: S.flight.apex, flightMs: S.flight.flightMs, rollMs: S.flight.rollMs, rollBounce: S.flight.rollBounce, breakM: S.flight.breakM, easePow: S.flight.easePow } : null,
          quat: [+m.quaternion.x.toFixed(3), +m.quaternion.y.toFixed(3), +m.quaternion.z.toFixed(3), +m.quaternion.w.toFixed(3)],
          stance: S.golfer ? (S.golfer.root.userData.stance || null) : null,
          golferRotY: S.golfer ? +S.golfer.root.rotation.y.toFixed(3) : null
        } : null;
      },
      getState: function () { return { phase: S.phase, flight: !!S.flight, theme: S.theme.time, season: S.theme.season }; },
      dispose: function () {
        S.disposed = true; S.running = false;
        if (S.raf) global.cancelAnimationFrame(S.raf);
        try { renderer.dispose(); } catch (e) {}
        if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
    return ctrl;
  }

  /* ============================================================
     미니 프리뷰 (내 골퍼 꾸미기 화면)
     ============================================================ */
  function createPreview(container, opts) {
    opts = opts || {};
    if (!container) return null;
    var renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch (e) { return null; }
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'; renderer.domElement.style.display = 'block';
    container.innerHTML = ''; container.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(36, 1, 0.05, 40);
    // 밝고 따뜻한 크림-민트 조명 (셀셰이딩 색이 선명하게)
    scene.add(new THREE.HemisphereLight(0xFFF8EA, 0x9CC7AE, 0.68));
    var dir = new THREE.DirectionalLight(0xFFF3DC, 0.58); dir.position.set(1.8, 3.6, 3.0); scene.add(dir);
    var fill = new THREE.DirectionalLight(0xFFF0DA, 0.26); fill.position.set(-2.2, 1.6, 2.4); scene.add(fill);
    // v2.0: 뒤쪽 림라이트(골드) + 쿨톤 캐치라이트 — 머리·옷감 하이라이트가 또렷하게
    var rim = new THREE.DirectionalLight(0xFFE4B0, 0.64); rim.position.set(-1.6, 2.5, -2.0); scene.add(rim);
    var catchL = new THREE.DirectionalLight(0xBFE8FF, 0.22); catchL.position.set(1.2, 0.8, -1.8); scene.add(catchL);

    var P = { golfer: null, custom: null, t: 0, raf: 0, disposed: false, running: false };
    function frameFor(g) {
      // 얼굴·헤어·모자·조끼가 크게 잘 잡히는 정면~살짝 3/4 구도 (허리 위~머리끝)
      var sc = (g && g.scale) ? g.scale : 1;
      camera.fov = 40;
      camera.position.set(0.36 * sc, 1.45 * sc, 1.46 * sc);
      camera.lookAt(0, 1.355 * sc, 0);
      camera.updateProjectionMatrix();
    }
    function applyCustom(custom) {
      var c = E.sanitizeCustom(custom);
      P.custom = c;
      if (P.golfer) disposeObject(P.golfer.root);
      P.golfer = buildGolfer(c);
      P.golfer.root.rotation.y = 0.16;
      P.golfer.root.position.set(0, 0, 0);
      scene.add(P.golfer.root);
      frameFor(P.golfer);
    }
    function resize() {
      if (P.disposed) return;
      var w = container.clientWidth || 150, h = container.clientHeight || 170;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    function animate(ms) {
      if (P.disposed) return;
      P.raf = global.requestAnimationFrame(animate);
      var t = ms / 1000;
      P.t = t;
      if (P.golfer) {
        P.golfer.root.rotation.y = 0.16 + Math.sin(t * 0.55) * 0.11;
        P.golfer.updatePose({ sw: 0, fin: 0, phase: 'address', t: t, preview: true });
      }
      renderer.render(scene, camera);
    }
    resize();
    if (opts.custom) applyCustom(opts.custom);
    P.raf = global.requestAnimationFrame(animate);

    return {
      applyCustom: applyCustom,
      resize: resize,
      dispose: function () {
        P.disposed = true; if (P.raf) global.cancelAnimationFrame(P.raf);
        try { renderer.dispose(); } catch (e) {}
        if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }

  global.PGScene = { available: true, create: create, createPreview: createPreview, buildGolfer: buildGolfer };
})(typeof window !== 'undefined' ? window : globalThis);
