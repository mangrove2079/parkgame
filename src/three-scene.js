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
      pole: 0, star: 0, fogNear: 60, fogFar: 620
    },
    day: {
      skyTop: '#2F8FE0', skyMid: '#79C4F2', skyHorizon: '#D6F3F8', fog: '#D4EEF4', sun: '#FFFBE8', sunScale: 1.0,
      hemiSky: '#F4FAFF', hemiGround: '#8CA67E', hemiInt: 0.5, sunInt: 0.74,
      sunDir: [0.42, 0.82, -0.38], tint: '#FFFFFF', tintAmt: 0.0, cloud: '#FFFFFF',
      pole: 0, star: 0, fogNear: 76, fogFar: 760
    },
    sunset: {
      skyTop: '#3A3F8E', skyMid: '#E9725A', skyHorizon: '#FFB765', fog: '#F5B27E', sun: '#FFC06A', sunScale: 1.45,
      hemiSky: '#FFD7B6', hemiGround: '#8A8162', hemiInt: 0.5, sunInt: 0.72,
      sunDir: [-0.85, 0.16, -0.45], tint: '#F7B070', tintAmt: 0.10, cloud: '#FFC28A',
      pole: 0.35, star: 0.15, fogNear: 56, fogFar: 560
    },
    night: {
      skyTop: '#050B1A', skyMid: '#0D1D3A', skyHorizon: '#1F3F64', fog: '#122742', sun: '#D8E6FF', sunScale: 0.85,
      hemiSky: '#5878A8', hemiGround: '#1B3A32', hemiInt: 0.42, sunInt: 0.3,
      sunDir: [-0.4, 0.7, -0.5], tint: '#1B3A58', tintAmt: 0.42, cloud: '#2A425E',
      pole: 1, star: 0.95, fogNear: 42, fogFar: 430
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
  function limbMesh(radius, mat) {
    var g = new THREE.CapsuleGeometry(radius, Math.max(0.05, 1 - 2 * radius), 3, 8);
    return new THREE.Mesh(g, mat);
  }

  /* ---------- 관절 골퍼 ---------- */
  function buildGolfer(custom) {
    var c = E.sanitizeCustom(custom);
    var colors = E.customizeColors(c);
    var age = c.age, gender = c.gender;
    var scale = age === 'child' ? 0.74 : age === 'senior' ? 0.94 : age === 'middle' ? 0.99 : 1.0;
    var headScale = age === 'child' ? 1.24 : 1.0;
    var shoulderW = (gender === 'f' ? 0.163 : 0.188) * (age === 'middle' && gender === 'm' ? 1.07 : 1) * scale;
    var skinC = 0xF7D3AE;
    var hairC = age === 'senior' ? 0xDDDAD2 : 0x2E2521;

    var M = {
      skin: new THREE.MeshLambertMaterial({ color: skinC }),
      hair: new THREE.MeshLambertMaterial({ color: hairC }),
      shirt: new THREE.MeshLambertMaterial({ color: 0xF7F2E0 }),
      vest: new THREE.MeshLambertMaterial({ color: colors.vest }),
      pants: new THREE.MeshLambertMaterial({ color: colors.pants }),
      shoe: new THREE.MeshLambertMaterial({ color: 0xFFFFFF }),
      sole: new THREE.MeshLambertMaterial({ color: 0x3A3A3A }),
      hat: new THREE.MeshLambertMaterial({ color: colors.hat }),
      hatDark: new THREE.MeshLambertMaterial({ color: mix(colors.hat, '#000000', 0.25) }),
      glass: new THREE.MeshBasicMaterial({ color: 0x1B1D24 }),
      glove: new THREE.MeshLambertMaterial({ color: 0xFFFFFF }),
      clubHead: new THREE.MeshLambertMaterial({ color: colors.club.head }),
      clubShaft: new THREE.MeshLambertMaterial({ color: colors.club.shaft }),
      clubAccent: new THREE.MeshLambertMaterial({ color: colors.club.accent }),
      clubGrip: new THREE.MeshLambertMaterial({ color: colors.club.grip }),
      shadow: new THREE.MeshBasicMaterial({ color: 0x031A10, transparent: true, opacity: 0.34, depthWrite: false })
    };

    var root = new THREE.Group();
    root.scale.setScalar(1);

    // 그림자 (바닥 접촉 블롭 — 선명하게 2겹)
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.46 * scale, 22), M.shadow);
    shadow.rotation.x = -PI / 2; shadow.position.set(0, 0.028, 0.12); root.add(shadow);
    var shadowSoft = new THREE.Mesh(new THREE.CircleGeometry(0.62 * scale, 22), new THREE.MeshBasicMaterial({ color: 0x031A10, transparent: true, opacity: 0.14, depthWrite: false }));
    shadowSoft.rotation.x = -PI / 2; shadowSoft.position.set(0.05, 0.022, 0.16); root.add(shadowSoft);

    // 골반/치마
    var pelvis = new THREE.Mesh(
      gender === 'f'
        ? new THREE.CylinderGeometry(0.155 * scale, 0.255 * scale, 0.27 * scale, 12)
        : new THREE.CylinderGeometry(0.175 * scale, 0.16 * scale, 0.2 * scale, 12),
      M.pants);
    root.add(pelvis);

    // 상체 그룹
    var torso = new THREE.Group(); root.add(torso);
    var chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.155 * scale, 0.28 * scale, 4, 10), M.vest);
    chest.scale.set(1.16, 1, 0.74); chest.position.set(0, 0.27 * scale, 0); torso.add(chest);
    var shirtCollar = new THREE.Mesh(new THREE.ConeGeometry(0.075 * scale, 0.09 * scale, 10, 1, true), M.shirt);
    shirtCollar.rotation.x = PI; shirtCollar.position.set(0, 0.535 * scale, 0.02 * scale); torso.add(shirtCollar);
    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * scale, 0.058 * scale, 0.1 * scale, 8), M.skin);
    neck.position.set(0, 0.57 * scale, 0.01 * scale); torso.add(neck);
    // 골드 트림(조끼 밑단)
    var trim = new THREE.Mesh(new THREE.TorusGeometry(0.152 * scale, 0.011 * scale, 6, 16), M.clubAccent);
    trim.rotation.x = PI / 2; trim.scale.set(1.15, 0.75, 1); trim.position.set(0, 0.045 * scale, 0); torso.add(trim);

    // 머리
    var head = new THREE.Group();
    head.position.set(0, 0.72 * scale, 0.02 * scale); torso.add(head);
    var skull = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale * headScale, 18, 14), M.skin);
    skull.scale.set(0.96, 1.02, 0.98); head.add(skull);
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.148 * scale * headScale, 18, 14), M.hair);
    hair.scale.set(1.02, 0.94, 1.0); hair.position.set(0, 0.04 * scale, -0.042 * scale); head.add(hair);
    // 눈 · 웃는 입
    var eyeGeo = new THREE.SphereGeometry(0.02 * scale * headScale, 10, 8);
    var eyeL = new THREE.Mesh(eyeGeo, M.glass); eyeL.position.set(0.05 * scale * headScale, 0.012 * scale, 0.126 * scale * headScale); head.add(eyeL);
    var eyeR = new THREE.Mesh(eyeGeo, M.glass); eyeR.position.set(-0.05 * scale * headScale, 0.012 * scale, 0.126 * scale * headScale); head.add(eyeR);
    var smile = new THREE.Mesh(new THREE.TorusGeometry(0.032 * scale * headScale, 0.008 * scale, 5, 12, Math.PI), M.hatDark);
    smile.rotation.z = Math.PI; smile.position.set(0, -0.052 * scale, 0.127 * scale * headScale); head.add(smile);
    var blushMat = new THREE.MeshBasicMaterial({ color: 0xF2A78F, transparent: true, opacity: 0.45 });
    var blushL = new THREE.Mesh(new THREE.CircleGeometry(0.024 * scale * headScale, 10), blushMat);
    blushL.position.set(0.078 * scale * headScale, -0.02 * scale, 0.116 * scale * headScale); blushL.rotation.y = 0.5; head.add(blushL);
    var blushR = new THREE.Mesh(new THREE.CircleGeometry(0.024 * scale * headScale, 10), blushMat);
    blushR.position.set(-0.078 * scale * headScale, -0.02 * scale, 0.116 * scale * headScale); blushR.rotation.y = -0.5; head.add(blushR);
    if (gender === 'f' && age !== 'senior') {
      var pony = new THREE.Mesh(new THREE.CapsuleGeometry(0.055 * scale * headScale, 0.2 * scale, 3, 8), M.hair);
      pony.position.set(0, -0.06 * scale, -0.19 * scale); pony.rotation.x = 0.5; head.add(pony);
      var tail = new THREE.Mesh(new THREE.SphereGeometry(0.07 * scale * headScale, 10, 8), M.hair);
      tail.position.set(0, -0.18 * scale, -0.27 * scale); head.add(tail);
    }
    if (age === 'senior' && gender === 'f') {
      var puff1 = new THREE.Mesh(new THREE.SphereGeometry(0.09 * scale * headScale, 10, 8), M.hair);
      puff1.position.set(0.09 * scale, 0.12 * scale, -0.05 * scale); head.add(puff1);
      var puff2 = puff1.clone(); puff2.position.x *= -1; head.add(puff2);
    }
    // 코
    var nose = new THREE.Mesh(new THREE.SphereGeometry(0.018 * scale * headScale, 8, 6), M.skin);
    nose.position.set(0, -0.018 * scale, 0.138 * scale * headScale); head.add(nose);
    // 선글라스
    if (c.sunglasses) {
      var lens = new THREE.Mesh(new THREE.BoxGeometry(0.2 * scale * headScale, 0.05 * scale, 0.03 * scale), M.glass);
      lens.position.set(0, 0.022 * scale, 0.131 * scale * headScale); head.add(lens);
      var bridge = new THREE.Mesh(new THREE.BoxGeometry(0.21 * scale, 0.012 * scale, 0.02 * scale), M.hatDark);
      bridge.position.set(0, 0.054 * scale, 0.129 * scale * headScale); head.add(bridge);
    }
    // 모자
    var hatG = new THREE.Group(); head.add(hatG);
    if (c.hat === 'cap') {
      var dome = new THREE.Mesh(new THREE.SphereGeometry(0.148 * scale * headScale, 14, 8, 0, PI * 2, 0, PI * 0.52), M.hat);
      dome.scale.set(1.04, 0.86, 1.04); dome.position.set(0, 0.045 * scale, -0.01 * scale); hatG.add(dome);
      var brim = new THREE.Mesh(new THREE.BoxGeometry(0.26 * scale * headScale, 0.022 * scale, 0.17 * scale), M.hat);
      brim.position.set(0, 0.062 * scale, 0.16 * scale * headScale); brim.rotation.x = 0.16; hatG.add(brim);
      var btn = new THREE.Mesh(new THREE.SphereGeometry(0.016 * scale, 6, 5), M.hatDark);
      btn.position.set(0, 0.185 * scale, -0.01 * scale); hatG.add(btn);
    } else if (c.hat === 'visor') {
      var band = new THREE.Mesh(new THREE.TorusGeometry(0.136 * scale * headScale, 0.02 * scale, 6, 16), M.hat);
      band.rotation.x = PI / 2; band.position.set(0, 0.07 * scale, 0); band.scale.set(1, 0.95, 1); hatG.add(band);
      var vbrim = new THREE.Mesh(new THREE.BoxGeometry(0.26 * scale * headScale, 0.022 * scale, 0.18 * scale), M.hat);
      vbrim.position.set(0, 0.062 * scale, 0.165 * scale * headScale); vbrim.rotation.x = 0.18; hatG.add(vbrim);
    } else if (c.hat === 'bucket') {
      var crown = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * scale * headScale, 0.15 * scale * headScale, 0.13 * scale, 14), M.hat);
      crown.position.set(0, 0.125 * scale, 0); hatG.add(crown);
      var bbrim = new THREE.Mesh(new THREE.CylinderGeometry(0.27 * scale * headScale, 0.29 * scale * headScale, 0.022 * scale, 18), M.hat);
      bbrim.position.set(0, 0.062 * scale, 0); bbrim.rotation.x = 0.06; hatG.add(bbrim);
    }

    // 손 위치용 마커 (어깨)
    var shoulderL = new THREE.Vector3(+shoulderW, 0.44 * scale, 0);
    var shoulderR = new THREE.Vector3(-shoulderW, 0.44 * scale, 0);

    // 팔 세그먼트 (루트 좌표계)
    var parts = {};
    parts.upperL = limbMesh(0.05 * scale, M.shirt); parts.upperR = limbMesh(0.05 * scale, M.shirt);
    parts.foreL = limbMesh(0.042 * scale, M.skin); parts.foreR = limbMesh(0.042 * scale, M.skin);
    parts.elbowL = new THREE.Mesh(new THREE.SphereGeometry(0.052 * scale, 8, 6), M.shirt);
    parts.elbowR = new THREE.Mesh(new THREE.SphereGeometry(0.052 * scale, 8, 6), M.shirt);
    parts.handL = new THREE.Mesh(new THREE.SphereGeometry(0.052 * scale, 8, 6), M.glove);
    parts.handR = new THREE.Mesh(new THREE.SphereGeometry(0.052 * scale, 8, 6), M.glove);
    [parts.upperL, parts.upperR, parts.foreL, parts.foreR, parts.elbowL, parts.elbowR, parts.handL, parts.handR].forEach(function (m) { root.add(m); });

    // 다리 세그먼트
    parts.thighL = limbMesh(0.075 * scale, M.pants); parts.thighR = limbMesh(0.075 * scale, M.pants);
    parts.shinL = limbMesh(0.06 * scale, M.pants); parts.shinR = limbMesh(0.06 * scale, M.pants);
    parts.kneeL = new THREE.Mesh(new THREE.SphereGeometry(0.072 * scale, 8, 6), M.pants);
    parts.kneeR = new THREE.Mesh(new THREE.SphereGeometry(0.072 * scale, 8, 6), M.pants);
    [parts.thighL, parts.thighR, parts.shinL, parts.shinR, parts.kneeL, parts.kneeR].forEach(function (m) { root.add(m); });
    // 신발 (둥근 캡슐형)
    var shoeGeo = new THREE.CapsuleGeometry(0.068 * scale, 0.17 * scale, 4, 10);
    var soleGeo = new THREE.CapsuleGeometry(0.074 * scale, 0.18 * scale, 3, 10);
    function foot(x, yaw) {
      var g = new THREE.Group();
      var so = new THREE.Mesh(soleGeo, M.sole); so.rotation.x = PI / 2; so.scale.set(1, 1, 0.55); so.position.set(0, -0.008 * scale, 0.03 * scale); g.add(so);
      var sh = new THREE.Mesh(shoeGeo, M.shoe); sh.rotation.x = PI / 2; sh.scale.set(1, 1, 0.88); sh.position.set(0, 0.042 * scale, 0.03 * scale); g.add(sh);
      g.position.set(x, 0.045 * scale, 0.03); g.rotation.y = yaw; root.add(g);
      return g;
    }
    parts.footL = foot(+0.17 * scale, 0.16);
    parts.footR = foot(-0.17 * scale, -0.12);

    // 클럽
    var club = new THREE.Group(); root.add(club);
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013 * scale, 0.016 * scale, 0.72 * scale, 8), M.clubShaft);
    shaft.position.y = 0.36 * scale; club.add(shaft);
    var grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * scale, 0.022 * scale, 0.2 * scale, 8), M.clubGrip);
    grip.position.y = 0.09 * scale; club.add(grip);
    var headG = new THREE.Group(); headG.position.y = 0.75 * scale; club.add(headG);
    var headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.125 * scale, 0.075 * scale, 0.17 * scale), M.clubHead);
    headMesh.position.set(0, 0, 0.035 * scale); headG.add(headMesh);
    var face = new THREE.Mesh(new THREE.BoxGeometry(0.135 * scale, 0.085 * scale, 0.03 * scale), M.clubAccent);
    face.position.set(0, 0, 0.115 * scale); headG.add(face);
    var neckClub = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * scale, 0.03 * scale, 0.05 * scale, 8), M.clubAccent);
    neckClub.position.y = -0.03 * scale; headG.add(neckClub);

    var g = {
      root: root, torso: torso, head: head, pelvis: pelvis, club: club, shadow: shadow,
      parts: parts, M: M, scale: scale, shoulderW: shoulderW, shoulderL: shoulderL, shoulderR: shoulderR,
      custom: c
    };

    // 포즈 적용
    g.updatePose = function (st) {
      var s = scale;
      var b = clamp01(st.sw || 0), f = clamp01(st.fin || 0);
      var t = st.t || 0;
      var idle = (st.phase === 'address' || st.phase === 'idle') && b < 0.01 && f < 0.01;
      var breath = idle ? Math.sin(t * 1.7) * 0.006 : 0;
      var lean = 0.42 + 0.05 * b - 0.34 * f;
      if (age === 'senior') lean += 0.05;
      var yaw = -0.80 * b + 0.76 * f;
      var roll = 0.05 * b - 0.10 * f;
      var hipY = (0.92 - 0.05 - 0.02 * b + 0.035 * f + breath) * s;

      torso.position.set(0, hipY, 0);
      torso.rotation.set(lean, yaw, roll, 'YXZ');
      pelvis.position.set(0, hipY - 0.02 * s, 0);
      pelvis.rotation.y = yaw * 0.35;

      // 그립 목표(몸통 좌표) — 어드레스 → 백스윙 / 피니시
      var ax = 0, ay = 0.20, az = 0.47;
      var bx = -0.22, by = 0.68, bz = 0.0;
      var fx = 0.22, fy = 0.64, fz = 0.02;
      var gxv = ax + (bx - ax) * b + (fx - ax) * f;
      var gyv = ay + (by - ay) * b + (fy - ay) * f;
      var gzv = az + (bz - az) * b + (fz - az) * f;
      var G = _v1.set(gxv * s, gyv * s, gzv * s).applyQuaternion(torso.quaternion).add(torso.position).clone();

      var SL = _v2.copy(shoulderL).clone().applyQuaternion(torso.quaternion).add(torso.position);
      var SR = _v3.copy(shoulderR).clone().applyQuaternion(torso.quaternion).add(torso.position);

      // 팔 IK
      var l1 = 0.27 * s, l2 = 0.265 * s;
      var hintL = new THREE.Vector3(0.8, -0.55, -0.25).applyQuaternion(torso.quaternion);
      var hintR = new THREE.Vector3(-0.8, -0.55, -0.25).applyQuaternion(torso.quaternion);
      var eL = new THREE.Vector3(), eR = new THREE.Vector3();
      solveTwoBone(SL, G, l1, l2, hintL, eL);
      solveTwoBone(SR, G, l1, l2, hintR, eR);
      orientSegment(parts.upperL, SL, eL);
      orientSegment(parts.upperR, SR, eR);
      orientSegment(parts.foreL, eL, G);
      orientSegment(parts.foreR, eR, G);
      parts.elbowL.position.copy(eL); parts.elbowR.position.copy(eR);
      // 두 손은 그립을 살짝 나눠 잡음
      parts.handL.position.copy(G).add(new THREE.Vector3(0, 0.035 * s, 0));
      parts.handR.position.copy(G).add(new THREE.Vector3(0, -0.035 * s, 0));

      // 클럽 방향 (몸통 좌표) — 어드레스 → 백스윙 / 피니시
      var dax = 0, day = -0.74, daz = 0.67;
      var dbx = -0.18, dby = 0.72, dbz = -0.62;
      var dfx = 0.28, dfy = 0.76, dfz = -0.58;
      var dir = new THREE.Vector3(
        dax + (dbx - dax) * b + (dfx - dax) * f,
        day + (dby - day) * b + (dfy - day) * f,
        daz + (dbz - daz) * b + (dfz - daz) * f
      ).applyQuaternion(torso.quaternion).normalize();
      club.position.copy(G);
      club.quaternion.setFromUnitVectors(UP, dir);

      // 다리 IK (발 고정)
      var hipJointY = hipY - 0.05 * s;
      var hipL = new THREE.Vector3(+0.10 * s, hipJointY, 0);
      var hipR = new THREE.Vector3(-0.10 * s, hipJointY, 0);
      var ankL = new THREE.Vector3(+0.17 * s, 0.13 * s, 0.02);
      var ankR = new THREE.Vector3(-0.17 * s, 0.13 * s, 0.02);
      var tl = 0.42 * s, sl = 0.41 * s;
      var kL = new THREE.Vector3(), kR = new THREE.Vector3();
      solveTwoBone(hipL, ankL, tl, sl, new THREE.Vector3(0.15, 0.1, 1), kL);
      solveTwoBone(hipR, ankR, tl, sl, new THREE.Vector3(-0.15, 0.1, 1), kR);
      orientSegment(parts.thighL, hipL, kL); orientSegment(parts.thighR, hipR, kR);
      orientSegment(parts.shinL, kL, ankL); orientSegment(parts.shinR, kR, ankR);
      parts.kneeL.position.copy(kL); parts.kneeR.position.copy(kR);
      parts.footL.position.set(+0.17 * s, 0.045 * s, 0.03);
      parts.footR.position.set(-0.17 * s, 0.045 * s, 0.03);
      g.lastGrip = G; g.lastClubDir = dir;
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
    scene.fog = new THREE.Fog(0xD9EEF0, 50, 480);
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
    }

    /* ---------- 홀 만들기 ---------- */
    function loadHole(geom, courseId) {
      S.geom = geom; S.courseId = courseId || 'A';
      if (S.holeGroup) { disposeObject(S.holeGroup); S.holeGroup = null; }
      var th = S.theme;
      var group = new THREE.Group(); scene.add(group); S.holeGroup = group; S.hole = geom;
      S.obstacles = []; S.shortGame = false; S.shotMode = 'full'; S.power = 0; S.needPower = null;
      var L = geom.len, bend = geom.bend, obHalf = geom.obHalf, fwHalf = geom.fwHalf, greenR = geom.greenR;
      var cup = geom.cup;
      var obBehind = E.obBehindOf ? E.obBehindOf(geom) : (geom.obBehind != null ? geom.obBehind : geom.greenR + 14);
      // v1.1: 그린 안전 반경(나무·소품 금지 구역 — 카메라가 그린 뒤에서도 막히지 않게)
      var GREEN_SAFE_R = 24;
      function inGreenSafe(x, z, extra) { return Math.hypot(x - cup.x, z - cup.z) < (extra == null ? GREEN_SAFE_R : extra); }

      var refs = {
        foliageMats: [], snowMats: [], leafMats: [], dotMats: [], lightPoles: []
      };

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
      var tmat = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), teeMatMat);
      tmat.rotation.x = -PI / 2; tmat.position.set(0, 0.032, -0.25); group.add(tmat);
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
      var flagBg = S.courseId === 'B' ? '#2E6DA4' : (S.courseId === 'C' ? '#E2B33C' : '#C0392B');
      var flagFg = S.courseId === 'C' ? '#1B1B1B' : '#FFFFFF';
      var flagTex = makeTextTexture(function (g, w, h) {
        g.fillStyle = flagBg; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = flagFg; g.font = '900 86px "Noto Sans CJK KR", "Noto Sans KR", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(geom.no), w / 2, h / 2 + 4);
      }, 200, 150);
      var flagMat = new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide });
      var cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.34, 2, 1), flagMat);
      cloth.position.set(0.26, 2.08, 0); flagGroup.add(cloth);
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
        g.font = '900 34px "Noto Sans CJK KR", sans-serif'; g.fillText(S.courseId + '코스', w / 2, 48);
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
      // 공이 골퍼 오른쪽 실루엣 밖으로 보이도록 살짝 왼쪽 어깨 뒤에서 오픈 스탠스
      S.golfer.root.position.set(x - d.x * 0.80 - rt.x * 0.28, 0, z - d.z * 0.80 - rt.z * 0.28);
      S.golfer.root.rotation.y = Math.atan2(d.x, d.z) - 0.16;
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
          var mat = new THREE.MeshPhongMaterial({ color: b.color || '#FFFFFF', specular: 0xffffff, shininess: 46 });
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

    /* ---------- 착지 링 / 조준선 ---------- */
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
      // v1.1: 게이지 예약 세기(S.power)가 있으면 그 세기로 실시간 착지 미리보기, 없으면 금색 존(핀) 기준
      var p = clamp(S.power > 0.045 ? S.power : (S.needPower != null ? S.needPower : 0.55), 0.05, 1);
      var d = dirOf(S.aim);
      var shortGame = !!(S.shortGame || lie === 'green');
      var dist0 = E.distanceForPower(p, maxDist, exp);
      // 바람·경사·러프 감속·OB 완충까지 실제 샷 계산(shotEndpoint)과 동일한 예상 지점
      var ep = E.shotEndpoint(geom, { fromX: bx, fromZ: bz, aim: S.aim, dist: dist0, errorDeg: 0, lie: lie, shortGame: shortGame });
      var dist = ep.effDist;
      var lx = ep.toX, lz = ep.toZ;
      var roll = shortGame ? 0 : dist * 0.14 * (S.slopeSign || 1);
      var sx = lx + d.x * roll, sz = lz + d.z * roll;

      S.ring.group.position.set(lx, 0, lz);
      var near = S.needPower != null && Math.abs(p - S.needPower) <= E.SWEET_BAND;
      var rc = near ? 0xFFE45C : 0xD4AF37;
      S.ring.outer.material.color.setHex(rc); S.ring.inner.material.color.setHex(rc);
      S.ring.stop.position.set(sx - lx, 0.06, sz - lz);

      var ap = S.aimLine.geometry.attributes.position;
      ap.setXYZ(0, bx, 0.09, bz); ap.setXYZ(1, lx, 0.09, lz); ap.setXYZ(2, lx, 0.09, lz); ap.setXYZ(3, lx, 0.09, lz);
      ap.needsUpdate = true; S.aimLine.computeLineDistances();
      var rp = S.rollLine.geometry.attributes.position;
      rp.setXYZ(0, lx, 0.075, lz); rp.setXYZ(1, sx, 0.075, sz); rp.setXYZ(2, sx, 0.075, sz); rp.setXYZ(3, sx, 0.075, sz);
      rp.needsUpdate = true; S.rollLine.computeLineDistances();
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
        S.flight = {
          id: o.id, mesh: mesh, fx: fx, fz: fz, lx: lx, lz: lz, tx: tx, tz: tz,
          apex: o.apex == null ? 2.6 : o.apex, flightMs: o.flightMs || 950, rollMs: o.rollMs || 620,
          t0: S.t, impacted: false, onImpact: o.onImpact || null, resolve: resolve,
          dirX: Math.atan2(dx, dz) // 방향(카메라 추적용)
        };
        S.trailPts = []; S.trailFade = 0;
        S.trail.material.opacity = 0.0;
        S.trail.geometry.setDrawRange(0, 0);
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
        var y = 0.09 + f.apex * Math.sin(PI * Math.pow(t, 0.82));
        m.position.set(x, y, z);
        pushTrail(x, y, z);
        S.camMode = 'follow';
        S.camBlend = 4.0;
        var vx = f.lx - f.fx, vz = f.lz - f.fz; var vl = Math.hypot(vx, vz) || 1;
        var px = x - (vx / vl) * 4.6, pz = z - (vz / vl) * 4.6;
        S.camPosT.set(clamp(px, -60, 60), Math.max(1.6, 1.2 + y * 0.55 + 1.0), pz);
        S.camLookT.set(x, Math.max(0.25, y * 0.7), z);
      } else if (el <= f.flightMs + f.rollMs) {
        var t2 = clamp01((el - f.flightMs) / f.rollMs);
        var ease = 1 - Math.pow(1 - t2, 2.2);
        var x2 = f.lx + (f.tx - f.lx) * ease, z2 = f.lz + (f.tz - f.lz) * ease;
        var bounce = Math.abs(Math.sin(t2 * PI * 2.2)) * (1 - t2) * 0.28;
        m.position.set(x2, 0.09 + bounce, z2);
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
      S.trail.material.opacity = 0.8;
    }

    /* ---------- 카메라 ---------- */
    var _camFinal = new THREE.Vector3();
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

      // 깃발 흔들림
      if (S.refs && S.refs.flagCloth) S.refs.flagCloth.rotation.y = Math.sin(S.t * 3.1) * 0.35;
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
        S.trail.material.opacity = 0.8 * S.trailFade;
        if (S.trailFade <= 0) { S.trailPts = []; S.trail.geometry.setDrawRange(0, 0); }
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
        return {
          visible: !!(g && g.visible), x: g ? g.position.x : 0, z: g ? g.position.z : 0,
          lineVisible: !!(S.aimLine && S.aimLine.visible), power: S.power, needPower: S.needPower,
          shortGame: !!S.shortGame
        };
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
    var camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    camera.position.set(1.0, 1.16, 2.45);
    camera.lookAt(0.05, 0.93, 0);
    scene.add(new THREE.HemisphereLight(0xFFF7E8, 0x6E8F74, 0.55));
    var dir = new THREE.DirectionalLight(0xFFF2D8, 0.6); dir.position.set(2.5, 4, 3.5); scene.add(dir);

    // 에메랄드 원형 단상
    var plat = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.38, 0.16, 28), new THREE.MeshLambertMaterial({ color: 0x14543D }));
    plat.position.y = -0.08; scene.add(plat);
    var top = new THREE.Mesh(new THREE.CircleGeometry(1.25, 28), new THREE.MeshLambertMaterial({ color: 0x3B8F60 }));
    top.rotation.x = -PI / 2; top.position.y = 0.002; scene.add(top);
    var goldRing = new THREE.Mesh(new THREE.RingGeometry(1.26, 1.36, 28), new THREE.MeshBasicMaterial({ color: 0xD4AF37 }));
    goldRing.rotation.x = -PI / 2; goldRing.position.y = 0.005; scene.add(goldRing);

    var P = { golfer: null, ball: null, custom: null, t: 0, raf: 0, disposed: false, running: false };
    function applyCustom(custom) {
      var c = E.sanitizeCustom(custom);
      P.custom = c;
      if (P.golfer) disposeObject(P.golfer.root);
      P.golfer = buildGolfer(c);
      P.golfer.root.rotation.y = 0.26;
      scene.add(P.golfer.root);
      if (P.ball) disposeObject(P.ball);
      var col = E.customizeColors(c).ball;
      P.ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 14), new THREE.MeshPhongMaterial({ color: col, specular: 0xffffff, shininess: 46 }));
      P.ball.position.set(0.4, 0.09, 0.62);
      scene.add(P.ball);
      // 공 약간 앞쪽으로 골퍼 이동
      P.golfer.root.position.set(-0.15, 0, -0.1);
    }
    function resize() {
      if (P.disposed) return;
      var w = container.clientWidth || 150, h = container.clientHeight || 170;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    function animate(ms) {
      if (P.disposed) return;
      P.raf = global.requestAnimationFrame(animate);
      var t = ms / 1000; var dt = Math.min(0.05, t - P.t || 0.016); P.t = t;
      if (P.golfer) {
        P.golfer.root.rotation.y = 0.26 + Math.sin(t * 0.55) * 0.2;
        P.golfer.updatePose({ sw: 0, fin: 0, phase: 'address', t: t });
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
