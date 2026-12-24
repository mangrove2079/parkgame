/* 파크게임 v1 — jsdom 규칙 엔진 자동 테스트
   실행: node work/parkgame/tests/engine.test.cjs
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('/workspace/.tools/jsdomtest/node_modules/jsdom');

const ROOT = path.resolve(__dirname, '..');
const WS = path.resolve(ROOT, '..', '..');
const SRC = path.join(ROOT, 'src');

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name) {
  if (cond) { pass++; }
  else { fail++; failures.push(name); console.log('FAIL:', name); }
}
function eq(a, b, name) { ok(a === b, name + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function near(a, b, eps, name) { ok(Math.abs(a - b) <= eps, name + ' (got ' + a + ', want ' + b + '±' + eps + ')'); }

/* ---------- jsdom + 데이터/엔진 로드 ---------- */
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://parkgame.test/', runScripts: 'outside-only' });
const win = dom.window;
win.eval(fs.readFileSync(path.join(SRC, 'data.js'), 'utf8'));
win.eval(fs.readFileSync(path.join(SRC, 'engine.js'), 'utf8'));
const D = win.PG_DATA, E = win.PG_ENGINE;
const ls = win.localStorage;

/* ============================================================
   1. 공식 데이터 무결성
   ============================================================ */
eq(D.PORTRAITS.length, 8, '초상화 8종');
const combos = new Set(D.PORTRAITS.map(p => p.gender + '_' + p.age));
['m_child','f_child','m_youth','f_youth','m_middle','f_middle','m_senior','f_senior'].forEach(k => ok(combos.has(k), '초상화 조합 ' + k));
ok(D.PORTRAITS.every(p => p.label && p.ageLabel), '초상화 라벨');

const A = D.COURSES.A, B = D.COURSES.B;
eq(A.holes.length, 9, '초급 코스 9홀');
eq(B.holes.length, 9, '중급 코스 9홀');
eq(A.holes.reduce((s, h) => s + h[1], 0), 33, '초급 코스 PAR 33');
eq(B.holes.reduce((s, h) => s + h[1], 0), 33, '중급 코스 PAR 33');
eq(A.holes.reduce((s, h) => s + h[0], 0), 608, '초급 코스 총거리 608m');
eq(B.holes.reduce((s, h) => s + h[0], 0), 593, '중급 코스 총거리 593m');
eq(JSON.stringify(E.HOLE_PLAY_RANGE), JSON.stringify({ 3: [40, 60], 4: [60, 100], 5: [100, 150] }), '공식 홀 거리 기준(파3 40~60·파4 60~100·파5 100~150)');
const allHoles = A.holes.concat(B.holes);
ok(allHoles.every(h => h[0] >= 40 && h[0] <= 150), '코스 홀 거리 40~150m 범위');
ok(allHoles.every(h => h[1] !== 5 || h[0] >= 100 || h[0] === 100), '파5 홀 100m 이상');
ok(A.holes.every(h => h[0] < 130) && B.holes.every(h => h[0] <= 100), '초급/중급 실거리');
[A, B].forEach(c => { const total = c.holes.reduce((s, h) => s + h[0], 0); ok(total >= 500 && total <= 790, c.id + '코스 9홀 500~790m'); });
eq(A.holes.filter(h => h[1] === 3).length, 4, '초급 코스 파3 4개');
eq(A.holes.filter(h => h[1] === 4).length, 4, '초급 코스 파4 4개');
eq(A.holes.filter(h => h[1] === 5).length, 1, '초급 코스 파5 1개');

// 용품 공식 규격
ok(D.EQUIP_SPEC.club.indexOf('길이 ≤ 86cm') >= 0, '클럽 길이 ≤ 86cm 칩');
ok(D.EQUIP_SPEC.club.indexOf('무게 ≤ 600g') >= 0, '클럽 무게 ≤ 600g 칩');
ok(D.EQUIP_SPEC.ball.indexOf('지름 60mm') >= 0, '공 지름 60mm 칩');
ok(D.EQUIP_SPEC.ball.indexOf('무게 80~95g') >= 0, '공 무게 80~95g 칩');
ok(D.EQUIP_SPEC.ball.indexOf('합성수지') >= 0, '공 합성수지 칩');
ok(D.EQUIP_TIPS.tee.indexOf('23mm') >= 0 && D.EQUIP_TIPS.hat.length > 5 && D.EQUIP_TIPS.glove.length > 5, '티·모자·장갑 팁');

// 용어 도감
ok(D.TERMS.length >= 40, '공식 용어 40개 이상 (' + D.TERMS.length + ')');
const needTerms = ['어드레스','백스윙','임팩트','피니시','오너','원구 우선','OB','분실구','언플레이어블','오구 (뒤바뀐 공)','마커','백카운트','깃대 규정','10초 룰','티잉 그라운드','그린','홀컵','도그레그','컵인','홀아웃','홀인원','이글','버디','파','보기','벌타','2클럽 후방 반원','서든데스','실격'];
needTerms.forEach(t => ok(D.TERMS.some(x => x.term === t), '용어 포함: ' + t));
ok(D.TERMS.every(t => t.term && t.def && t.rule && t.cat), '모든 용어에 뜻·근거 포함');
ok(D.RULES.length >= 12, '공식 규칙 카드 12개 이상 (' + D.RULES.length + ')');
ok(D.EQUIPMENT.length >= 8, '용품 카드 8개 이상');
['ob','lost','unplayable','wrongBall','originalFirst','owner','marker','flag','cupIn','holeOut','green','bunker','rough','dogleg','tee'].forEach(k => ok(!!D.TERM_BANNERS[k], '상황별 1줄 배너: ' + k));
['address','backswing','impact','finish'].forEach(k => ok(!!D.TERM_BANNERS[k], '스윙 4단계 배너: ' + k));

// 금지 출처 0건 (모든 소스)
const forbidden = ['S0hTX0xBQg==', 'a2hzX2xhYg==', '7Iqk7Y+s7Lig7JWI7KCE7J6s64uo', '7JWI7KCE6rWQ7Iuk'].map(b => Buffer.from(b, 'base64').toString('utf8'));
const srcFiles = ['data.js', 'engine.js', 'three-scene.js', 'app.js', 'index.html', 'styles.css'];
srcFiles.forEach(f => {
  const txt = fs.readFileSync(path.join(SRC, f), 'utf8');
  forbidden.forEach(w => ok(txt.indexOf(w) < 0, '금지 출처 0건 ' + f));
});

/* ============================================================
   2. 벌타 · 구제 규칙
   ============================================================ */
{
  const r = E.applyPenalty(3, 'OB');
  eq(r.strokes, 5, 'OB +2벌타');
  eq(r.penalty, 2, 'OB penalty=2');
  ok(r.event.call.indexOf('+2벌타') >= 0 && r.event.call.indexOf('2클럽') >= 0, '심판 OB 판정 멘트');
  ok(r.event.rule.indexOf('OB +2벌타') >= 0, 'OB 규칙 1줄');
  ['LOST', 'UNPLAYABLE', 'WRONG_BALL'].forEach(k => {
    const p = E.applyPenalty(4, k);
    eq(p.strokes, 6, k + ' +2벌타');
  });
  ok(E.PENALTY_EVENTS.WRONG_BALL.rule.indexOf('타수 미가산') >= 0, '오구 타수 미가산 규칙');
  ok(E.PENALTY_EVENTS.LOST.rule.indexOf('실격') >= 0, '분실구 예비공 없으면 실격 안내');
  ok(E.PENALTY_EVENTS.UNPLAYABLE.rule.indexOf('2클럽') >= 0, '언플레이어블 2클럽 안내');
  eq(E.PENALTY_STROKES, 2, '기본 벌타 2타');

  // 2클럽 후방 반원 (클럽 길이 0.86m × 2 = 1.72m)
  eq(E.RELIEF_RADIUS_M, 1.72, '2클럽 반경 1.72m');
  const cross = { x: 10, z: -50 }, back = { x: 0, z: 1 };
  const c = E.reliefPosition({ cross, back, option: 'center' });
  near(c.dist, 1.72, 1e-9, '중앙 구제 거리 = 2클럽');
  near(c.x, 10, 1e-9, '중앙 구제 x 유지');
  near(c.z, -50 + 1.72, 1e-9, '중앙 구제 후방 1.72m');
  ok((c.x - cross.x) * back.x + (c.z - cross.z) * back.z >= 0, '구제 위치는 후방 반원 안');
  const l = E.reliefPosition({ cross, back, option: 'left' });
  const rr = E.reliefPosition({ cross, back, option: 'right' });
  near(Math.hypot(l.x - cross.x, l.z - cross.z), 1.72, 1e-9, '왼쪽 구제 반경 유지');
  near(Math.hypot(rr.x - cross.x, rr.z - cross.z), 1.72, 1e-9, '오른쪽 구제 반경 유지');
  ok(l.x !== rr.x && l.x < cross.x && rr.x > cross.x, '왼쪽/오른쪽 구제 좌우 대칭');
  ok(l.z > cross.z && rr.z > cross.z, '왼쪽/오른쪽 모두 후방');
  const diagonal = E.reliefPosition({ cross, back: { x: 1, z: 0 }, option: 'center' });
  near(diagonal.x, cross.x + 1.72, 1e-9, '임의 후방 벡터 반경 1.72m');
}

/* ============================================================
   3. 홀 형상 · 라이 · 경사
   ============================================================ */
{
  const g3 = E.buildHole({ no: 1, par: 3, len: 49, bend: 0, elev: 0.4 });
  eq(g3.fwHalf, 5.5, '파3 페어웨이 반폭');
  eq(g3.obHalf, 10, '파3 OB 반폭');
  eq(E.classifyLie(g3, 0, 0), 'tee', '티잉 그라운드 판정');
  eq(E.classifyLie(g3, 0, -20), 'fairway', '페어웨이 판정');
  eq(E.classifyLie(g3, 7.0, -20), 'rough', '러프 판정');
  eq(E.classifyLie(g3, 12, -20), 'OB', 'OB 판정');
  eq(E.classifyLie(g3, g3.cup.x, g3.cup.z), 'green', '그린 판정');
  const b = g3.bunkers[0];
  eq(E.classifyLie(g3, b.x, b.z), 'bunker', '벙커 판정');
  eq(E.classifyLie(g3, 0, 3), 'OB', '티 뒤 OB 판정');

  const gd = E.buildHole({ no: 2, par: 4, len: 80, bend: 7, elev: 0.9 });
  eq(E.centerX(gd, 0), 0, '도그레그 중앙선 시작 x=0');
  near(E.centerX(gd, -gd.len), 7, 1e-9, '도그레그 중앙선 컵 x=bend');
  ok(E.centerX(gd, -30) > 0 && E.centerX(gd, -30) < 7, '도그레그 중앙선 곡선');
  ok(E.distToCup(gd, 0, 0) > 80, '티→컵 거리');
  eq(E.slopeLabel(gd, 0, 0), '오르막', '고도차 오르막 판정');
  eq(E.slopeLabel(gd, gd.cup.x, gd.cup.z), '평지', '컵 위치는 평지');
  ok(E.slopeLabel(E.buildHole({ no: 3, par: 4, len: 70, bend: 0, elev: -0.8 }), 0, 0) === '내리막', '고도차 내리막 판정');
  eq(E.windLabel({ dirDeg: 45, speed: 1.2 }), '↗ 1.2m/s', '바람 나침반 라벨');
  eq(E.windLabel({ dirDeg: 0, speed: 0.5 }), '↑ 0.5m/s', '순풍 화살표');
  const we = E.windEffect({ dirDeg: 90, speed: 2 }, 0, 60);
  ok(we.driftX > 0, '오른쪽 바람 → 오른쪽 드리프트');
  const wt = E.windEffect({ dirDeg: 0, speed: 2 }, 0, 60);
  ok(wt.distAdd > 0, '순풍 → 비거리 증가');
}

/* ============================================================
   4. 오너(타순) · 원구 우선
   ============================================================ */
{
  const players = [{ id: 'me' }, { id: 'ai1' }, { id: 'ai2' }, { id: 'ai3' }];
  const rng = E.makeRng(42);
  const t0 = E.computeTeeOrder(players, 0, {}, rng);
  eq(t0.length, 4, '1홀 티샷 순서 4명');
  eq(new Set(t0).size, 4, '1홀 티샷 순서 = 무작위 순열(중복 없음)');
  ok(players.every(p => t0.indexOf(p.id) >= 0), '1홀 티샷 순서에 전원 포함');
  const t0b = E.computeTeeOrder(players, 0, {}, E.makeRng(42));
  eq(JSON.stringify(t0), JSON.stringify(t0b), '시드 RNG 재현성');

  // 2홀: 전 홀 최저 타수 순
  const scores = { me: [4], ai1: [3], ai2: [5], ai3: [4] };
  const t1 = E.computeTeeOrder(players, 1, scores, rng);
  eq(t1[0], 'ai1', '오너 = 전 홀 최저 타수자(3타)');
  eq(t1[3], 'ai2', '최고 타수자는 마지막 순서');

  // 동타 → 이전 홀 백카운트로 순서 결정
  const scores2 = { me: [5, 4], ai1: [3, 4], ai2: [6, 4], ai3: [2, 4] };
  const t2 = E.computeTeeOrder(players, 2, scores2, rng);
  eq(t2[0], 'ai3', '동타 → 백카운트(마지막 3홀 합 최저) 오너');
  ok(t2.indexOf('ai3') < t2.indexOf('me'), '백카운트에서 ai3가 me보다 앞');

  // 원구 우선: 컵에서 가장 먼 공부터, 동률이면 티샷 순서
  const cup = { x: 0, z: -50 };
  const pl = [
    { id: 'me', x: 10, z: -10, holedOut: false },
    { id: 'ai1', x: 0, z: -20, holedOut: false },
    { id: 'ai2', x: 0, z: -45, holedOut: false },
    { id: 'ai3', x: 0, z: -48, holedOut: true }
  ];
  eq(E.farthestFirst(pl, cup, ['me', 'ai1', 'ai2', 'ai3']), 'me', '원구 우선: 컵에서 가장 먼 공(me 41.2m > ai1 30m)');
  const pl1b = [
    { id: 'me', x: 0, z: -40, holedOut: false },
    { id: 'ai1', x: 0, z: -10, holedOut: false },
    { id: 'ai2', x: 0, z: -45, holedOut: false }
  ];
  eq(E.farthestFirst(pl1b, cup, ['me', 'ai1', 'ai2']), 'ai1', '원구 우선: ai1(40m)이 가장 멂');
  const pl2 = [
    { id: 'me', x: 0, z: -20, holedOut: false },
    { id: 'ai1', x: 0, z: -20, holedOut: false }
  ];
  eq(E.farthestFirst(pl2, cup, ['me', 'ai1']), 'me', '원구 우선 동률 → 티샷 순서 우선');
  eq(E.farthestFirst(pl2, cup, ['ai1', 'me']), 'ai1', '원구 우선 동률 → 티샷 순서 우선(반대 순서)');
  eq(E.farthestFirst([{ id: 'me', x: 0, z: 0, holedOut: true }], cup, ['me']), null, '전원 홀아웃 → null');
}

/* ============================================================
   5. 동타 · 백카운트 · 순위
   ============================================================ */
{
  eq(E.backCountCompare([4, 4], [4, 5]), -1, '백카운트: 마지막 홀 비교');
  eq(E.backCountCompare([5, 4, 5, 4, 4, 4, 4], [4, 5, 4, 4, 4, 4, 5]), -1, '백카운트: 마지막 6홀 합 비교');
  eq(E.backCountCompare([4, 4, 4], [4, 4, 4]), 0, '백카운트 완전 동률');

  const P = [
    { id: 'me', name: '나', scores: [4, 4, 4, 4, 4, 4, 4, 4, 4] },     // 36
    { id: 'a', name: 'A', scores: [5, 4, 4, 4, 4, 4, 4, 4, 3] },      // 36 (마지막 3타)
    { id: 'b', name: 'B', scores: [4, 4, 4, 4, 4, 4, 4, 4, 4] },      // 36 (완전 동타 with me)
    { id: 'c', name: 'C', scores: [5, 5, 5, 5, 5, 5, 5, 5, 5] }       // 45
  ];
  const rk = E.rankPlayers(P, 9);
  eq(rk[0].id, 'a', '동타 백카운트 1위');
  eq(rk[0].rank, 1, '백카운트 승자 1위');
  ok(rk[0].backCount === true, '백카운트로 가려짐 표시');
  eq(rk[3].id, 'c', '최하위');
  eq(rk[3].rank, 4, '최하위 4위');
  const meRow = rk.filter(r => r.id === 'me')[0];
  const bRow = rk.filter(r => r.id === 'b')[0];
  eq(meRow.rank, 2, '완전 동타 공동 2위(나)');
  eq(bRow.rank, 2, '완전 동타 공동 2위(B)');
  ok(meRow.tied && bRow.tied, '공동 순위 tied 표시');
  eq(rk.map(r => r.total).join(','), '36,36,36,45', '총타수 순 정렬');
}

/* ============================================================
   6. 점수 명칭
   ============================================================ */
{
  eq(E.holeScoreName(1, 3).key, 'holeinone', '1타 = 홀인원');
  eq(E.holeScoreName(1, 4).key, 'holeinone', '파4 1타 = 홀인원');
  eq(E.holeScoreName(2, 4).key, 'eagle', '파4 2타 = 이글');
  eq(E.holeScoreName(3, 5).key, 'eagle', '파5 3타 = 이글');
  eq(E.holeScoreName(2, 3).key, 'birdie', '파3 2타 = 버디');
  eq(E.holeScoreName(3, 3).key, 'par', '파3 3타 = 파');
  eq(E.holeScoreName(4, 3).key, 'bogey', '파3 4타 = 보기');
  eq(E.holeScoreName(5, 3).key, 'double', '파3 5타 = 더블보기');
  eq(E.holeScoreName(6, 3).key, 'triple', '파3 6타 = 트리플보기');
  eq(E.holeScoreName(1, 3).en, 'HOLE-IN-ONE!', '홀인원 영문 배너');
  eq(E.holeScoreName(2, 3).en, 'BIRDIE!', '버디 영문 배너');
  eq(E.holeScoreName(3, 3).en, 'PAR!', '파 영문 배너');
  eq(E.holeScoreName(4, 3).ko, '보기', '보기 한글');
}

/* ============================================================
   7. 파워 게이지 · 샷 평가
   ============================================================ */
{
  eq(E.SWEET_BAND, 0.035, '금색 존 ±3.5%');
  eq(E.RELIEF_CLUBS, 2, '2클럽 구제');
  eq(E.CLUB_MAX_LEN_CM, 86, '클럽 86cm');
  near(E.distanceForPower(E.powerForDistance(60, 105, 1.6), 105, 1.6), 60, 1e-6, '거리↔파워 역변환');
  near(E.powerForDistance(0, 105, 1.6), 0, 1e-9, '거리 0 → 파워 0');
  const need = E.powerForDistance(60, 105, 1.6);
  const perfect = E.evaluateShot({ power: need + 0.02, needPower: need, maxDist: 105, exp: 1.6, rng: E.makeRng(1) });
  ok(perfect.perfect === true, '금색 존 안 → 완벽 스트레이트');
  ok(Math.abs(perfect.errorDeg) <= 0.25 + 1e-9, '완벽 스트레이트 편차 ±0.25° 이내');
  const miss = E.evaluateShot({ power: need + 0.24, needPower: need, maxDist: 105, exp: 1.6, rng: E.makeRng(2) });
  ok(miss.perfect === false, '금색 존 밖 → 정확도 실패');
  ok(Math.abs(miss.errorDeg) <= E.MAX_ACC_DEG + 1e-9, '실패 편차 ≤ ±12°');
  ok(miss.dist > perfect.dist, '파워가 크면 더 멀리');
  const soft = E.evaluateShot({ power: 0.2, needPower: need, maxDist: 105, exp: 1.6, rng: E.makeRng(3) });
  ok(soft.dist < perfect.dist, '약한 파워 → 짧은 비거리');
}

/* ============================================================
   8. 커스터마이즈 저장/복원 + 설정 + 스탯
   ============================================================ */
{
  ls.clear();
  const def = E.loadCustom(ls);
  eq(def.gender, 'f', '기본 성별');
  eq(def.age, 'youth', '기본 연령');
  eq(E.portraitKeyOf(def), 'f_youth', '기본 초상화 키');

  const saved = E.saveCustom(ls, {
    nick: '  테스트골퍼아주긴닉네임입니다  ', gender: 'm', age: 'senior',
    hat: 'bucket', hatColor: 3, vestColor: 2, pantsColor: 1, sunglasses: false, club: 'gold', ball: 'mint'
  });
  eq(saved.nick.length, 12, '닉네임 12자 제한');
  eq(saved.gender, 'm', '성별 저장');
  eq(saved.age, 'senior', '연령 저장');
  eq(saved.hat, 'bucket', '모자 저장');
  eq(saved.hatColor, 3, '모자 색 저장');
  eq(saved.vestColor, 2, '조끼 색 저장');
  eq(saved.pantsColor, 1, '하의 색 저장');
  eq(saved.sunglasses, false, '선글라스 저장');
  eq(saved.club, 'gold', '클럽 저장');
  eq(saved.ball, 'mint', '공 색 저장');
  const loaded = E.loadCustom(ls);
  eq(JSON.stringify(loaded), JSON.stringify(saved), 'localStorage 저장/복원 라운드트립');
  eq(E.portraitKeyOf(loaded), 'm_senior', '초상화 키 = 남 어르신');

  const bad = E.sanitizeCustom({ gender: 'x', age: 'old', hat: 'crown', hatColor: 99, vestColor: -3, pantsColor: 'a', club: 'laser', ball: 'rainbow', nick: '' });
  eq(bad.gender, 'f', '잘못된 성별 → 기본값');
  eq(bad.age, 'youth', '잘못된 연령 → 기본값');
  eq(bad.hat, 'visor', '잘못된 모자 → 기본값(v1.3 초상화 여 청년 = 크림 선바이저)');
  eq(bad.hatColor, 1, '잘못된 모자색 → 기본값(크림)');
  eq(E.defaultCustom().sunglasses, false, 'v1.3 기본 선글라스 = 벗음(얼굴이 보이게)');
  eq(JSON.stringify(E.portraitLook('f', 'youth')), JSON.stringify({ hat: 'visor', hatColor: 1 }), 'v1.3 초상화 여 = 크림 선바이저');
  eq(JSON.stringify(E.portraitLook('m', 'youth')), JSON.stringify({ hat: 'cap', hatColor: 0 }), 'v1.3 초상화 남 청년 = 딥그린 캡');
  eq(JSON.stringify(E.portraitLook('m', 'senior')), JSON.stringify({ hat: 'bucket', hatColor: 1 }), 'v1.3 초상화 남 어르신 = 크림 벙거지');
  eq(bad.club, 'classic', '잘못된 클럽 → 기본값');
  eq(bad.ball, 'white', '잘못된 공색 → 기본값');
  ok(bad.nick.length > 0, '빈 닉네임 → 기본 닉네임');

  // 8종 초상화 키 전환
  const keys = [];
  ['m', 'f'].forEach(g => ['child', 'youth', 'middle', 'senior'].forEach(a => keys.push(E.portraitKeyOf({ gender: g, age: a }))));
  eq(new Set(keys).size, 8, '성별×연령 8종 키');
  eq(keys[0], 'm_child', '남 아이 키');
  eq(keys[7], 'f_senior', '여 어르신 키');

  const colors = E.customizeColors(saved);
  eq(colors.club.id, 'gold', '커스텀 클럽 색상 객체');
  ok(/^#/.test(colors.vest) && /^#/.test(colors.hat) && /^#/.test(colors.ball) && /^#/.test(colors.pants), '커스텀 색상 hex');
  ok(D.CLUBS.length >= 4 && D.BALL_COLORS.length === 6 && D.HAT_COLORS.length === 6 && D.VEST_COLORS.length === 6 && D.PANTS_COLORS.length === 4 && D.HAT_TYPES.length === 4, '꾸미기 옵션 수(모자 4종·색 6·상의 6·하의 4·공 6·클럽 4)');

  // 설정 저장/복원
  E.saveSettings(ls, { mute: true, course: 'B', holes: 18, season: 'autumn', time: 'night', practiceHole: 5 });
  const st = E.loadSettings(ls);
  eq(st.mute, true, '설정 mute 저장'); eq(st.course, 'B', '설정 코스 저장'); eq(st.holes, 18, '설정 홀수 저장');
  eq(st.season, 'autumn', '설정 계절 저장'); eq(st.time, 'night', '설정 시간대 저장'); eq(st.practiceHole, 5, '연습 홀 저장');
  const stBad = E.sanitizeSettings({ course: 'Z', holes: 7, season: 'monsoon', time: 'dawn', practiceHole: 99 });
  eq(stBad.course, 'A', '잘못된 코스 → A'); eq(stBad.holes, 9, '잘못된 홀수 → 9'); eq(stBad.season, 'auto', '잘못된 계절 → auto'); eq(stBad.time, 'auto', '잘못된 시간 → auto');

  // 스탯
  E.saveStats(ls, E.defaultStats());
  E.recordRound(ls, { holes: 9, strokes: 38, holesInOne: 1, birdies: 2 });
  E.recordRound(ls, { holes: 9, strokes: 41, holesInOne: 0, birdies: 1 });
  E.recordRound(ls, { holes: 18, strokes: 72, holesInOne: 0, birdies: 3 });
  const stats = E.loadStats(ls);
  eq(stats.rounds, 3, '라운딩 횟수 누적');
  eq(stats.best9, 38, '베스트 9홀 최저 기록');
  eq(stats.best18, 72, '베스트 18홀 기록');
  eq(stats.holesInOne, 1, '홀인원 누적');

  // 계절·시간대 자동 판정
  eq(E.seasonTimeOf({ season: 'auto', time: 'auto' }, new Date(2026, 6, 15, 12, 0)).season, 'summer', '자동 계절(7월=여름)');
  eq(E.seasonTimeOf({ season: 'auto', time: 'auto' }, new Date(2026, 6, 15, 12, 0)).time, 'day', '자동 시간(12시=낮)');
  eq(E.seasonTimeOf({ season: 'auto', time: 'auto' }, new Date(2026, 11, 24, 20, 0)).season, 'winter', '자동 계절(12월=겨울)');
  eq(E.seasonTimeOf({ season: 'auto', time: 'auto' }, new Date(2026, 11, 24, 20, 0)).time, 'night', '자동 시간(20시=야간)');
  const manual = E.seasonTimeOf({ season: 'autumn', time: 'sunset' }, new Date(2026, 6, 15, 12, 0));
  eq(manual.season, 'autumn', '수동 계절 우선'); eq(manual.time, 'sunset', '수동 시간 우선');
  eq(D.SEASONS.length, 4, '사계절 4종'); eq(D.TIMES.length, 4, '시간대 4종');
}

/* ============================================================
   9. 랜덤 매칭 — 방 코드 + 10초 AI 폴백
   ============================================================ */
{
  for (let i = 0; i < 20; i++) {
    const code = E.generateRoomCode(E.makeRng(100 + i));
    ok(/^PGAME[A-Z0-9]$/.test(code), 'PGAME* 예약 방 코드 형식: ' + code);
    ok(E.isReservedRoomCode(code), 'PGAME 예약 코드 판별');
  }
  eq(E.isReservedRoomCode('NZHLFQ'), false, '일반 대회방 코드는 예약 아님');
  ok(E.isFriendCode('AB12') && E.isFriendCode('ABC123'), '친구 방 코드 4~6자리 허용');
  ok(!E.isFriendCode('A1') && !E.isFriendCode('TOOLONG7') && !E.isFriendCode('AB-12'), '친구 방 코드 형식 오류 거부');

  const me = { id: 'me', name: '파크주연', gender: 'f', age: 'youth', portraitKey: 'f_youth', isAI: false, color: '#FFFFFF' };
  // 4명 미충원 + 타이머 전 → 대기
  const waiting = E.matchingFill({ joined: [me], timerExpired: false, rng: E.makeRng(5) });
  eq(waiting.needsMore, true, '대기 중에는 AI 미투입');
  eq(waiting.remaining, 3, '남은 자리 3');
  eq(waiting.players.length, 1, '대기 중 인원 1');
  eq(waiting.aiCount, 0, '대기 중 AI 0');
  // 10초 경과 → AI 3명 자동 투입
  const filled = E.matchingFill({ joined: [me], timerExpired: true, rng: E.makeRng(5), seedSuffix: 'a' });
  eq(filled.complete, true, '10초 경과 → 매칭 완료');
  eq(filled.players.length, 4, '10초 경과 → 4인 완성');
  eq(filled.aiCount, 3, 'AI 골퍼 3명 자동 투입');
  ok(filled.players[0].id === 'me' && !filled.players[0].isAI, '내 자리는 실제 참가자');
  ok(filled.aiAdded.every(p => p.isAI === true), 'AI 골퍼 [AI] 플래그');
  ok(filled.aiAdded.every(p => p.portraitKey && D.PORTRAITS.some(x => x.key === p.portraitKey)), 'AI 골퍼 초상화 키 유효');
  ok(new Set(filled.aiAdded.map(p => p.name)).size === 3, 'AI 골퍼 이름 3명 모두 다름');
  ok(filled.aiAdded.every(p => p.skill > 0 && p.skill <= 1), 'AI 골퍼 실력값');
  const keysAI = filled.aiAdded.map(p => p.portraitKey);
  ok(new Set(keysAI).size === 3 && keysAI.indexOf('f_youth') < 0, 'AI 3명 서로 다른 성별×연령대(내 조합 제외)');
  // 4명 실제 입장 → AI 투입 안 함
  const four = [
    me,
    { id: 'u1', name: '친구1', gender: 'm', age: 'youth', isAI: false },
    { id: 'u2', name: '친구2', gender: 'm', age: 'middle', isAI: false },
    { id: 'u3', name: '친구3', gender: 'f', age: 'senior', isAI: false }
  ];
  const full = E.matchingFill({ joined: four, timerExpired: false, rng: E.makeRng(9) });
  eq(full.complete, true, '4명 입장 → 즉시 완료');
  eq(full.aiCount, 0, '4명 입장 → AI 0');
  eq(full.players.length, 4, '4명 입장 → 4인');
  // 2명 입장 후 10초 경과 → AI 2명
  const half = E.matchingFill({ joined: four.slice(0, 2), timerExpired: true, rng: E.makeRng(11), seedSuffix: 'b' });
  eq(half.players.length, 4, '2명 + AI 2명 = 4인');
  eq(half.aiCount, 2, '부족한 2자리만 AI 투입');
  // 4인 1조 AI 라운딩 (연습/대회)
  const group = E.makeAIGroup({ name: '파크주연', gender: 'f', age: 'youth' }, E.makeRng(21), 3);
  eq(group.length, 4, '4인 1조 AI 라운딩 = 4명');
  eq(group.filter(p => p.isAI).length, 3, '4인 1조 AI 라운딩 = AI 3명');
  ok(group[0].id === 'me', '4인 1조 첫 번째는 나');
}

/* ============================================================
   10. 전국 랭킹 정렬/병합
   ============================================================ */
{
  const rows = [
    { player_name: 'A', group_name: '남·청년', total_strokes: 40, holes_done: 9, course_name: '초급 코스', updated_at: '2026-12-24T01:00:00Z' },
    { player_name: 'B', group_name: '여·중년', total_strokes: 36, holes_done: 9, course_name: '초급 코스', updated_at: '2026-12-24T02:00:00Z' },
    { player_name: 'C', group_name: '남·어르신', total_strokes: 36, holes_done: 18, course_name: '초급+중급 18홀', updated_at: '2026-12-24T03:00:00Z' },
    { player_name: 'D', group_name: '', total_strokes: 0, holes_done: 9, course_name: '' }
  ];
  const sorted = E.sortRankingRows(rows);
  eq(sorted.length, 3, '총타수 0(미완료) 행 제외');
  eq(sorted[0].player_name, 'C', '동타면 9홀보다 18홀을 위로(정렬)');
  eq(sorted[1].player_name, 'B', '동타 18홀 우선 순서');
  eq(sorted[2].player_name, 'A', '최하위 정렬');

  const mergedLocal = { player_name: 'B', group_name: '여·중년', total_strokes: 36, holes_done: 9, course_name: '초급 코스', updated_at: '2026-12-24T02:00:00Z' };
  const merged = E.mergeRanking(sorted, [mergedLocal, { player_name: '로컬', group_name: '여·청년', total_strokes: 38, holes_done: 9, course_name: '중급 코스', updated_at: '2026-12-24T04:00:00Z' }]);
  eq(merged.length, 4, '서버+로컬 병합 중복 제거');
  ok(merged.some(r => r.player_name === '로컬'), '오프라인 로컬 기록 포함');
  eq(merged[0].player_name, 'C', '병합 후 1위 유지');
  eq(D.SUPABASE.rankingRoom, 'PGMRK1', '전국 랭킹전 예약 방 코드 PGMRK1');
  eq(D.SUPABASE.roomPrefix, 'PGAME', '랜덤 매칭 예약 방 접두어 PGAME');
}

/* ============================================================
   11. 빌드 산출물(parkgame.html) 구조·문자열 검증
   ============================================================ */
{
  const htmlPath = path.join(WS, 'downloads', 'parkgame.html');
  ok(fs.existsSync(htmlPath), 'downloads/parkgame.html 존재');
  const html = fs.readFileSync(htmlPath, 'utf8');
  ok(html.length > 500000, '단일 HTML 크기(3D·에셋 내장)');
  ok(html.indexOf('<title>파크게임 · 남녀노소 리얼 파크골프게임</title>') >= 0, '최종 확정 타이틀 반영');
  ok(html.indexOf('남녀노소 리얼 파크골프게임') >= 0, '최종 확정 타이틀 본문 반영');
  forbidden.forEach(w => ok(html.indexOf(w) < 0, '빌드 HTML 금지 출처 0건'));
  ok(html.indexOf('data:image/webp;base64,') >= 0, '초상화 WebP base64 내장');
  const portraitCount = (html.match(/data:image\/webp;base64,/g) || []).length;
  ok(portraitCount >= 9, '초상화 8종 + 로비 배경 base64 내장 (' + portraitCount + ')');
  ok(html.indexOf('PG_ASSETS') >= 0, 'PG_ASSETS 내장');
  // 인라인 스크립트 문법 검사 (node --check 동등)
  const scripts = [];
  html.replace(/<script>([\s\S]*?)<\/script>/g, (m, code) => { scripts.push(code); return m; });
  ok(scripts.length >= 6, '인라인 스크립트 6개 이상 (' + scripts.length + ')');
  let syntaxOk = true;
  scripts.forEach((code, i) => {
    try { new vm.Script(code, { filename: 'inline-' + i + '.js' }); } catch (e) { syntaxOk = false; console.log('SYNTAX ERROR inline-' + i + ': ' + e.message); }
  });
  ok(syntaxOk, '모든 인라인 스크립트 new vm.Script 문법 통과 (node --check 동등)');
  // DOM 구조 (정적 파싱)
  const dom2 = new JSDOM(html, { runScripts: 'outside-only' });
  const doc = dom2.window.document;
  ['scr-lobby','scr-customize','scr-ranking','scr-glossary','scr-matching','scr-play','scr-result'].forEach(id => ok(!!doc.getElementById(id), '화면 존재: ' + id));
  ['shotBtn','powerGauge','pgGold','hudMinimap','rankChip','flagTag','windBadge','phaseBadge','refBubble','termBanner','emojiLine','certImg','glossaryTabs','matchSlots'].forEach(id => ok(!!doc.getElementById(id), 'HUD/요소 존재: ' + id));
  ok(doc.querySelectorAll('#portraitGrid .portrait-cell').length === 0, '초상화 그리드는 런타임 생성(정적 HTML 비어있음)');
  ok(doc.body.innerHTML.indexOf('거대') < 0, '거대 반투명 박스 없음');
}

/* ============================================================
   12. v1.1 — 그린 뒤 OB 완충 · 안전 구제 · 숏게임 자동모드 · 타수 상한
   ============================================================ */
{
  const g3 = E.buildHole({ no: 1, par: 3, len: 49, bend: 0, elev: 0.4 });
  // 그린 뒤 완충(그린 반경 +14m) & 옆 확장(+5m)
  near(g3.obBehind, g3.greenR + 14, 1e-9, 'v1.1 그린 뒤 완충 = 그린 반경 + 14m');
  eq(g3.greenSideExtra, 5, 'v1.1 그린 옆 OB 확장 5m');
  eq(E.classifyLie(g3, 0, -(49 + 4.2 + 10)), 'rough', '그린 뒤 10m 러프(완충)는 OB 아님');
  eq(E.classifyLie(g3, 0, -(49 + g3.obBehind - 0.3)), 'rough', '그린 뒤 완충 경계 안쪽은 러프');
  eq(E.classifyLie(g3, 0, -(49 + g3.obBehind + 0.5)), 'OB', '그린 뒤 완충 경계 바깥은 OB');
  eq(E.classifyLie(g3, 12, -47), 'rough', '그린 옆 확장(반폭 15m) 안쪽 x=12는 러프');
  eq(E.classifyLie(g3, 16, -47), 'OB', '그린 옆 확장 바깥 x=16은 OB');
  eq(E.classifyLie(g3, 12, -20), 'OB', '그린 앞쪽은 기존 OB 반폭 유지(x=12)');
  near(E.obLimitAt(g3, 20), 10, 1e-9, '그린 16m 앞은 기존 OB 반폭');
  near(E.obLimitAt(g3, 47), 15, 1e-9, '그린 옆은 확장 반폭 15m');
  near(E.obBehindOf(g3), 18.2, 1e-9, 'obBehindOf = 18.2m');
  [D.COURSES.A, D.COURSES.B, D.COURSES.C].forEach((c, ci) => {
    c.holes.forEach((h, i) => {
      const g = E.buildHole({ no: i + 1, par: h[1], len: h[0], bend: c.bends[i], elev: c.elevs[i] });
      ok(g.obBehind >= g.greenR + 14 - 1e-9, '모든 홀 그린 뒤 완충 ≥14m ' + (ci ? '' : 'A') + (i + 1));
      ok(E.classifyLie(g, g.cup.x, g.cup.z + g.obBehind - 0.6) !== 'OB', '그린 뒤 완충 안쪽은 무조건 인바운드 (' + i + ')');
    });
  });

  // 안전 구제: 그린 뒤 OB → 반드시 코스 안전 영역 안쪽
  const crossBack = { x: 0, z: -g3.obBehind - 49 };
  const safeBack = E.safeReliefPosition(g3, { cross: crossBack, back: { x: 0, z: 1 }, option: 'center' });
  ok(E.classifyLie(g3, safeBack.x, safeBack.z) !== 'OB', '그린 뒤 OB 구제 위치는 OB 아님');
  ok(-safeBack.z <= 49 + g3.obBehind - 1.0, '구제 위치 s ≤ OB 경계 - 1m');
  ok(E.classifyLie(g3, safeBack.rawX, safeBack.rawZ) !== 'OB' || safeBack.clamped, '원 구제점이 OB면 clamped=true');
  // 모든 홀 × 모든 OB 경계(뒤·좌우 모서리) × 후방 벡터 × 3옵션에서 절대 OB 아니고 여유 확보
  [D.COURSES.A, D.COURSES.B].forEach((c) => {
    c.holes.forEach((h, i) => {
      const g = E.buildHole({ no: i + 1, par: h[1], len: h[0], bend: c.bends[i], elev: c.elevs[i] });
      const L = g.len, sMax = L + g.obBehind;
      const crosses = [
        { x: g.cup.x, z: -sMax },
        { x: E.centerXOf(L, g.bend, L) + E.obLimitAt(g, sMax), z: -sMax },
        { x: E.centerXOf(L, g.bend, L) - E.obLimitAt(g, sMax), z: -sMax },
        { x: E.centerXOf(L, g.bend, 30) + E.obLimitAt(g, 30), z: -30 },
        { x: E.centerXOf(L, g.bend, 30) - E.obLimitAt(g, 30), z: -30 }
      ];
      const backs = [{ x: 0, z: 1 }, { x: 0, z: -1 }, { x: 0.7, z: 0.7 }, { x: -0.7, z: 0.7 }];
      crosses.forEach((cr) => backs.forEach((bk) => ['center', 'left', 'right'].forEach((opt) => {
        const rp = E.safeReliefPosition(g, { cross: cr, back: bk, option: opt });
        const lie = E.classifyLie(g, rp.x, rp.z);
        if (lie === 'OB') { ok(false, 'v1.1 안전 구제 OB 누락 L' + L + ' opt=' + opt); }
        else pass++;
        const s = -rp.z;
        if (s < 1.15 || s > L + g.obBehind - 1.05) ok(false, 'v1.1 안전 구제 s 범위 이탈 L' + L);
        else pass++;
      })));
    });
  });
  // 구제 후 핀 정면 조준(상대 조준): 그린 뒤·옆 어디서든 aimBaseToCup 방향이 컵을 향해야 함
  [[0, -65.5], [5, -54], [-3.2, -56], [-8, -49], [8, -49], [0, -64]].forEach((pt) => {
    const a = E.aimBaseToCup(g3, pt[0], pt[1]);
    const dx = Math.sin(a), dz = -Math.cos(a);
    const tx = g3.cup.x - pt[0], tz = g3.cup.z - pt[1];
    const len = Math.hypot(tx, tz) || 1;
    near(dx * tx / len + dz * tz / len, 1, 1e-9, 'aimBaseToCup 정면 조준 ' + pt.join(','));
  });
  ok(Math.abs(E.aimBaseToCup(g3, 0, -54.5)) > Math.PI / 2, '그린 뒤에서는 기준각이 뒤쪽(±90° 초과)을 향함');

  // 숏게임 자동 모드
  const cfgGreen = E.shotConfigFor('green', 3);
  eq(cfgGreen.mode, 'putter', '그린 위 → 퍼터 모드');
  eq(cfgGreen.shortGame, true, '퍼터 모드 shortGame');
  eq(cfgGreen.maxDist, 12, '그린 위 최대 사거리 = max(12, 3×1.45) = 12');
  eq(cfgGreen.exp, 1.25, '숏게임 exp 1.25');
  const cfg7 = E.shotConfigFor('fairway', 7.1);
  eq(cfg7.mode, 'approach', '7.1m 평지 → 어프로치 모드');
  eq(cfg7.shortGame, true, '어프로치 shortGame');
  near(cfg7.maxDist, 12, 1e-9, '7.1m 최대 사거리 = max(12, 7.1×1.45)=12');
  const cfg18 = E.shotConfigFor('fairway', 18);
  near(cfg18.maxDist, 18 * 1.45, 1e-9, '18m 최대 사거리 = 18×1.45');
  eq(cfg18.mode, 'approach', '18m 경계 → 어프로치 모드');
  const cfg19 = E.shotConfigFor('fairway', 18.01);
  eq(cfg19.shortGame, false, '18.01m → 일반 모드');
  eq(cfg19.maxDist, 105, '일반 페어웨이 최대 사거리 105');
  eq(E.shotConfigFor('rough', 12).shortGame, true, '러프 12m도 숏게임');
  eq(E.shotConfigFor('bunker', 10).mode, 'approach', '벙커 10m도 어프로치');
  eq(E.shotConfigFor('tee', 49).shortGame, false, '티샷 49m는 일반 모드');
  ok(E.shotModeOf('fairway', 30) === null, '30m는 숏게임 아님');

  // 7.1m 숏게임 파워 정확도: 금색 존 = 실제 distToPin 정확 안착(컵인 0.72m 이내)
  const ball7 = { x: 5, z: -54 };
  const dist7 = E.distToCup(g3, ball7.x, ball7.z);
  near(dist7, 7.07, 0.01, '7.1m 시나리오 거리(≈7.07m)');
  const c7 = E.shotConfigFor('fairway', dist7);
  const need7 = E.powerForDistance(dist7, c7.maxDist, c7.exp);
  near(E.distanceForPower(need7, c7.maxDist, c7.exp), dist7, 1e-9, 'power→distance 일치');
  const aim7 = E.aimBaseToCup(g3, ball7.x, ball7.z);
  let worst7 = 0;
  [0, 45, 90, 135, 180, 225, 270, 315].forEach((wd) => {
    const gg = Object.assign({}, g3, { wind: { dirDeg: wd, speed: 2.8 } });
    for (let seed = 1; seed <= 6; seed++) {
      const ev = E.evaluateShot({ power: need7, needPower: need7, maxDist: c7.maxDist, exp: c7.exp, rng: E.makeRng(seed) });
      ok(ev.perfect === true, '7.1m 금색 존 → perfect');
      const ep = E.shotEndpoint(gg, { fromX: ball7.x, fromZ: ball7.z, aim: aim7, dist: ev.dist, errorDeg: ev.errorDeg, lie: 'fairway', shortGame: true });
      const dc = E.distToCup(gg, ep.toX, ep.toZ);
      worst7 = Math.max(worst7, dc);
      ok(dc <= 0.72, '7.1m 금색 존 샷 컵인 0.72m 이내 (wind ' + wd + ' seed ' + seed + ' → ' + dc.toFixed(3) + 'm)');
    }
  });
  ok(worst7 <= 0.4, '7.1m 최악 오차도 0.4m 이내 (' + worst7.toFixed(3) + ')');
  // 그린 위 퍼터·그린 뒤/옆 여러 지점에서도 금색 존 = 컵 안착
  [[0, -54.5], [-3.2, -56], [3, -60], [0, -64], [-1.2, -50.6], [0, -47], [2.8, -46]].forEach((pt) => {
    const d = E.distToCup(g3, pt[0], pt[1]);
    const lie = E.classifyLie(g3, pt[0], pt[1]);
    const cfg = E.shotConfigFor(lie, d);
    ok(cfg.shortGame === true, 'v1.1 근거리 자동 숏게임 (' + pt.join(',') + ' d=' + d.toFixed(1) + ')');
    const nd = E.powerForDistance(d, cfg.maxDist, cfg.exp);
    const ev = E.evaluateShot({ power: nd, needPower: nd, maxDist: cfg.maxDist, exp: cfg.exp, rng: E.makeRng(7) });
    const ep = E.shotEndpoint(g3, { fromX: pt[0], fromZ: pt[1], aim: E.aimBaseToCup(g3, pt[0], pt[1]), dist: ev.dist, errorDeg: ev.errorDeg, lie: lie, shortGame: true });
    const dc = E.distToCup(g3, ep.toX, ep.toZ);
    ok(dc <= 0.72, '숏게임 금색 존 → 컵인 (' + pt.join(',') + ' → ' + dc.toFixed(3) + 'm)');
  });
  // 숏게임 풀파워(145%)도 그린 뒤 OB 경계까지 닿지 않음
  const epFull = E.shotEndpoint(g3, { fromX: ball7.x, fromZ: ball7.z, aim: aim7, dist: 12, errorDeg: 0, lie: 'fairway', shortGame: true });
  ok(E.classifyLie(g3, epFull.toX, epFull.toZ) !== 'OB', '숏게임 풀파워도 OB 아님');

  // 일반 샷: 러프/벙커 감속 + OB 완충 바운스
  const gNoWind = Object.assign({}, g3, { wind: { dirDeg: 0, speed: 0 } });
  const epFair = E.shotEndpoint(gNoWind, { fromX: 0, fromZ: -20, aim: 0, dist: 60, errorDeg: 0, lie: 'fairway', shortGame: false });
  const epRough = E.shotEndpoint(gNoWind, { fromX: 0, fromZ: -20, aim: 0, dist: 60, errorDeg: 0, lie: 'rough', shortGame: false });
  const epBunker = E.shotEndpoint(gNoWind, { fromX: 0, fromZ: -20, aim: 0, dist: 60, errorDeg: 0, lie: 'bunker', shortGame: false });
  ok(epRough.effDist < epFair.effDist, '러프 감속(같은 파워 → 더 짧게)');
  ok(epBunker.effDist < epRough.effDist, '벙커 감속(러프보다 더 짧게)');
  // 그린 뒤 경계를 살짝 넘는 샷(2m)은 완충 러프에 튕겨 멈춤
  const boundaryS = 49 + g3.obBehind;
  const distToBoundary = boundaryS - 20 + 2;
  const fullDist = distToBoundary / 0.92; // 오르막 0.92 보정 후 경계를 2m 초과
  const epBounce = E.shotEndpoint(gNoWind, { fromX: 0, fromZ: -20, aim: 0, dist: fullDist, errorDeg: 0, lie: 'fairway', shortGame: false });
  ok(epBounce.bounced === true, '경계를 2m 살짝 넘으면 OB 완충 바운스');
  ok(E.classifyLie(g3, epBounce.toX, epBounce.toZ) !== 'OB', '바운스 후 인바운드');
  ok(-epBounce.toZ > 49, '바운스 후에도 그린 뒤 완충 구역');
  // 크게 벗어나는 샷(105m)은 그대로 OB
  const epBig = E.shotEndpoint(gNoWind, { fromX: 0, fromZ: -20, aim: 0, dist: 105, errorDeg: 0, lie: 'fairway', shortGame: false });
  eq(E.classifyLie(g3, epBig.toX, epBig.toZ), 'OB', '크게 벗어나는 샷은 그대로 OB');
  eq(epBig.bounced, false, '큰 미스는 bounced=false');

  // 홀 타수 상한(파×2, 최대 10타)
  eq(E.holeStrokeLimit(3), 6, '파3 상한 = 6타(더블파)');
  eq(E.holeStrokeLimit(4), 8, '파4 상한 = 8타');
  eq(E.holeStrokeLimit(5), 10, '파5 상한 = 10타');
  eq(E.MAX_STROKES_PER_HOLE, 10, '홀 최대 10타');
  ok(E.holeLimitInfo(5, 3).reached === false, '파3 5타는 아직 미도달');
  ok(E.holeLimitInfo(6, 3).reached === true && E.holeLimitInfo(6, 3).hardCap === false, '파3 6타 → 더블파 안내, 자동마감 아님');
  ok(E.holeLimitInfo(10, 3).hardCap === true, '파3 10타 → 자동 마감');
  ok(E.holeLimitInfo(8, 4).reached === true && E.holeLimitInfo(8, 4).hardCap === false, '파4 8타 도달');
  ok(E.holeLimitInfo(10, 5).reached && E.holeLimitInfo(10, 5).hardCap, '파5 10타는 도달=자동마감');
  ok(E.holeLimitInfo(11, 3).hardCap === true, '11타(OB 누적)도 자동 마감');
}

/* ============================================================
   13. v1.1 빌드 HTML — 파워 게이지 직접 조절 UI · 숏게임 모드 배지
   ============================================================ */
{
  const html = fs.readFileSync(path.join(WS, 'downloads', 'parkgame.html'), 'utf8');
  ok(html.indexOf('id="pgTrack"') >= 0, 'v1.1 게이지 트랙 id=pgTrack');
  ok(html.indexOf('id="pgHint"') >= 0, 'v1.1 게이지 힌트 id=pgHint');
  ok(html.indexOf('id="shotModeBadge"') >= 0, 'v1.1 숏게임 모드 배지 id=shotModeBadge');
  ok(html.indexOf('id="powerGauge"') >= 0 && html.indexOf('role="slider"') >= 0, 'v1.1 게이지 슬라이더 접근성');
  ok(html.indexOf('드래그로') >= 0, 'v1.1 게이지 드래그 힌트 문구');
  ok(/\.power-gauge\s*\{[^}]*width:\s*44px/.test(html), 'v1.1 게이지 폭 44px 투명 히트 영역');
  ok(/\.power-gauge\s*\{[^}]*touch-action:\s*none/.test(html), 'v1.1 게이지 touch-action none');
  ok(/\.pg-hint\s*\{/.test(html), 'v1.1 pg-hint CSS');
  ok(/\.shot-mode-badge\s*\{/.test(html), 'v1.1 숏게임 모드 배지 CSS');
  ok(/\.pg-knob\s*\{[^}]*border-radius:\s*50%/.test(html), 'v1.1 게이지 둥근 손잡이(핸들) CSS');
  ok(html.indexOf('TAP_MS') >= 0 && html.indexOf('bindPowerGauge') >= 0 && html.indexOf('setPresetPower') >= 0, 'v1.1 게이지 조절·탭 발사 로직 포함');
  ok(html.indexOf('safeReliefPosition') >= 0 && html.indexOf('shotEndpoint') >= 0, 'v1.1 안전 구제·샷 엔드포인트 로직 포함');
  ok(html.indexOf('sheetLimit') >= 0 && html.indexOf('limitCloseBtn') >= 0, 'v1.1 타수 상한 마감 시트 포함');
  ok(html.indexOf('v2.1.1') >= 0, 'v2.1.1 버전 표기');
}

/* ============================================================
   14. v1.1 앱 컨트롤러 jsdom 통합 (가짜 3D 씬 + 가짜 시계)
       - 오른쪽 세로 게이지 직접 탭·드래그 조절(5~100%) · 실시간 표시/미리보기
       - 게이지 예약 후 샷 버튼 짧은 탭 = 예약 세기 발사 / 꾹 누르면 충전 발사
       - 7.1m 숏게임 자동 어프로치 모드: 금색 존 → 컵인
       - 그린 뒤 OB → 안전 구역 구제 + 홀컵 정방향 자동 재정렬
       - 파×2 도달 더블파 마감 / 10타 자동 마감
   ============================================================ */
async function runV11AppTest() {
  const htmlSrc = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const domA = new JSDOM(htmlSrc, { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const w = domA.window;
  const doc = w.document;
  const $ = (id) => doc.getElementById(id);

  // --- 가짜 시계·타이머·rAF ---
  let fakeNow = 0;
  let timerSeq = 1;
  let timers = [];
  w.setTimeout = function (fn, ms) { const id = timerSeq++; timers.push({ id, at: fakeNow + Math.max(0, Number(ms) || 0), fn }); return id; };
  w.clearTimeout = function (id) { timers = timers.filter(t => t.id !== id); };
  w.setInterval = function () { return 0; };
  w.clearInterval = function () {};
  w.requestAnimationFrame = function () { return 1; };
  w.cancelAnimationFrame = function () {};
  try { Object.defineProperty(w.performance, 'now', { value: () => fakeNow, configurable: true, writable: true }); }
  catch (e) { w.performance.now = () => fakeNow; }
  const flush = () => new Promise(r => setImmediate(r));
  async function tick(ms) {
    const target = fakeNow + ms;
    for (;;) {
      await flush();
      const due = timers.filter(t => t.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter(t => t !== due);
      fakeNow = Math.max(fakeNow, due.at);
      due.fn();
      await flush(); await flush();
    }
    fakeNow = target;
    await flush();
  }
  // --- 캔버스 2d 컨텍스트 스텁 ---
  const ctxStub = new Proxy({}, {
    get(t, k) { if (k === 'canvas') return null; if (!(k in t)) t[k] = () => {}; return t[k]; },
    set(t, k, v) { t[k] = v; return true; }
  });
  w.HTMLCanvasElement.prototype.getContext = function () { return ctxStub; };

  // --- 가짜 3D 씬 ---
  const sState = { power: 0, needPower: null, config: null, lastShot: null, aim: 0, phase: 'idle', powerCalls: [], ballPos: {} };
  const fakeScene = {
    renderer: { domElement: doc.createElement('canvas') },
    pause() {}, resume() {}, resize() {}, loadHole() {}, setTheme() {}, setFlagOut() {}, setGolferCustom() {},
    setBalls() {}, setActiveBall() {}, setPhase(p) { sState.phase = p; }, placeGolfer() {},
    setAim(a) { sState.aim = a; }, setCharge() {},
    setPower(p, n) { sState.power = p; sState.needPower = n; sState.powerCalls.push(p); },
    setShotConfig(c) { sState.config = c; },
    setBallPos(id, x, z) { sState.ballPos[id] = { x, z }; },
    playShot(o) { sState.lastShot = Object.assign({}, o); return new Promise(res => w.setTimeout(res, 60)); },
    project() { return { x: 100, y: 100, visible: true }; },
    dispose() {}
  };
  w.PGScene = { available: true, create: () => fakeScene, createPreview: () => null };
  w.eval(fs.readFileSync(path.join(SRC, 'data.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'engine.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'app.js'), 'utf8'));
  const E = w.PG_ENGINE, App = w.PGApp, S = App.state;
  // 예측 가능한 샷을 위해 창 난수 고정(0.5 → 정확도 편차 0)
  w.Math.random = () => 0.5;
  ok(!!App && !!S.round === false, 'v1.1 앱 jsdom 로드(초기 라운드 없음)');
  ok(S.scene === null, 'v1.1 초기 씬 없음');

  // 게이지 트랙 렉트 (상단 y=400, 하단 y=600 → 높이 200px)
  const TRACK = { top: 400, bottom: 600, height: 200, y: 400, left: 370, right: 382, width: 12, x: 370 };
  $('pgTrack').getBoundingClientRect = () => TRACK;
  const yForPower = (p) => 600 - p * 200;
  function ptr(el, type, props) {
    const e = new w.Event(type, { bubbles: true, cancelable: true });
    Object.assign(e, { pointerId: 1, clientX: 20, clientY: 20, isPrimary: true }, props || {});
    el.dispatchEvent(e);
    return e;
  }
  function shotHold(ms) {
    ptr($('shotBtn'), 'pointerdown', {});
    fakeNow += ms;
    ptr($('shotBtn'), 'pointerup', {});
  }

  // ---------- (A) 티샷: 게이지 직접 탭 조절 + 짧은 탭 발사 ----------
  App.dev.startPractice(1);
  await tick(900);
  let info = App.dev.getShotInfo();
  eq(info.turnId, 'me', 'v1.1(A) 티샷 내 차례');
  eq(info.shotMode, 'full', 'v1.1(A) 49m 티샷은 일반 모드');
  eq(info.maxDist, 105, 'v1.1(A) 티샷 최대 105m');
  eq(info.aimErrDeg, 0, 'v1.1(A) 티샷 핀 정면 조준');
  eq($('pgLabel').textContent, '0%', 'v1.1(A) 초기 게이지 0%');
  // 게이지 30% 지점 탭
  ptr($('powerGauge'), 'pointerdown', { clientY: yForPower(0.30) });
  ptr($('powerGauge'), 'pointerup', { clientY: yForPower(0.30) });
  near(S.round.presetPower, 0.30, 0.004, 'v1.1(A) 게이지 탭 → 예약 파워 30%');
  eq($('pgLabel').textContent, '30%', 'v1.1(A) 게이지 0% 숫자 실시간 30%');
  eq($('pgFill').style.height, '30.0%', 'v1.1(A) 게이지 채움 바 30%');
  eq($('pgKnob').style.bottom, '30.0%', 'v1.1(A) 게이지 핸들 30%');
  ok($('powerGauge').classList.contains('preset'), 'v1.1(A) 게이지 preset 강조');
  ok($('shotBtnSub').textContent.indexOf('30%') >= 0, 'v1.1(A) 샷 버튼에 탭 발사 안내');
  near(sState.power, 0.30, 1e-9, 'v1.1(A) 3D 씬 미리보기 파워 실시간 반영');
  // 게이지 드래그로 5% 최소값 확인 (아래 끝 밖으로)
  ptr($('powerGauge'), 'pointerdown', { clientY: 700 });
  near(S.round.presetPower, 0.05, 1e-9, 'v1.1(A) 게이지 최소 5% 클램프');
  eq($('pgLabel').textContent, '5%', 'v1.1(A) 게이지 5% 표시');
  // 다시 30%로 드래그(pointermove)
  ptr($('powerGauge'), 'pointermove', { clientY: yForPower(0.30) });
  near(S.round.presetPower, 0.30, 0.004, 'v1.1(A) 게이지 위아래 드래그 실시간 조절');
  ptr($('powerGauge'), 'pointerup', { clientY: yForPower(0.30) });
  ok(!S.gauge.dragging, 'v1.1(A) 드래그 종료');
  // 샷 버튼 짧은 탭(60ms) → 예약 30%로 발사
  shotHold(60);
  eq(S.round.players[0].strokes, 1, 'v1.1(A) 짧은 탭 → 스트로크 1');
  eq(S.round.presetPower, 0, 'v1.1(A) 발사 후 예약 파워 초기화');
  ok(!$('powerGauge').classList.contains('preset'), 'v1.1(A) 발사 후 preset 해제');
  await tick(260);
  ok(!!sState.lastShot, 'v1.1(A) playShot 호출됨');
  const dA = Math.hypot(sState.lastShot.toX - sState.lastShot.fromX, sState.lastShot.toZ - sState.lastShot.fromZ);
  const expDA = E.distanceForPower(0.30, 105, 1.6) * 0.92; // 오르막 0.92
  ok(Math.abs(dA - expDA) <= 3.2, 'v1.1(A) 짧은 탭 = 예약 30% 세기로 발사 (' + dA.toFixed(1) + 'm vs ' + expDA.toFixed(1) + 'm)');
  await tick(1300);
  eq(App.dev.getShotInfo().turnId, 'me', 'v1.1(A) 샷 후 다시 내 차례');

  // ---------- (B) 꾹 누르면 충전 → 떼기 발사(기존 방식 유지) ----------
  const beforeHold = S.round.players[0].strokes;
  shotHold(600); // 600/950 = 63.2%
  eq(S.round.players[0].strokes, beforeHold + 1, 'v1.1(B) 꾹 누르기 → 스트로크 증가');
  await tick(260);
  const dB = Math.hypot(sState.lastShot.toX - sState.lastShot.fromX, sState.lastShot.toZ - sState.lastShot.fromZ);
  const expDB = E.distanceForPower(600 / 950, 105, 1.6) * 0.92;
  ok(Math.abs(dB - expDB) <= 5.5, 'v1.1(B) 꾹 누르기 = 충전 세기(63%)로 발사 (' + dB.toFixed(1) + 'm vs ' + expDB.toFixed(1) + 'm)');
  ok(dB > dA + 15, 'v1.1(B) 30% 탭보다 63% 꾹 누르기가 훨씬 멀리');
  await tick(1300);
  // 짧은 탭(60ms)인데 예약 파워가 없으면 기존처럼 최소 파워 미달 → 취소
  const stCanc = S.round.players[0].strokes;
  shotHold(40);
  eq(S.round.players[0].strokes, stCanc, 'v1.1(B) 예약 없이 너무 짧은 탭은 취소(스트로크 미가산)');

  // ---------- (C) 7.1m 숏게임 자동 어프로치 모드: 금색 존 → 컵인 ----------
  App.dev.startPractice(1);
  await tick(900);
  App.dev.placeMyBall(5, -54);
  await tick(100);
  info = App.dev.getShotInfo();
  near(info.distToPin, 7.07, 0.02, 'v1.1(C) 그린 뒤 오른쪽 7.1m');
  eq(info.shotMode, 'approach', 'v1.1(C) 7.1m → 자동 어프로치 모드');
  eq(info.shortGame, true, 'v1.1(C) shortGame=true');
  near(info.maxDist, 12, 1e-9, 'v1.1(C) 최대 사거리 = max(12, 7.07×1.45) = 12');
  eq(info.exp, 1.25, 'v1.1(C) 숏게임 exp 1.25');
  eq(info.aimErrDeg, 0, 'v1.1(C) 그린 뒤에서도 핀 정면(aimErr 0)');
  ok(info.aimDeg < -90, 'v1.1(C) 그린 뒤 기준각(-135°)을 그대로 사용');
  ok($('shotModeBadge').style.display !== 'none' && $('shotModeBadge').textContent.indexOf('어프로치 모드') >= 0, 'v1.1(C) 어프로치 모드 배지 표시');
  ok($('shotModeBadge').textContent.indexOf('7.1m') >= 0, 'v1.1(C) 배지에 남은 거리 표시');
  ok($('pgGold').style.display === 'block', 'v1.1(C) 금색 존 표시');
  const needC = info.needPower;
  near(E.distanceForPower(needC, info.maxDist, info.exp), info.distToPin, 0.011, 'v1.1(C) 금색 존 파워 → 거리 정확 일치');
  // 게이지를 금색 존 근처로 드래그 → 자석 스냅
  ptr($('powerGauge'), 'pointerdown', { clientY: yForPower(needC + 0.015) });
  ptr($('powerGauge'), 'pointerup', { clientY: yForPower(needC + 0.015) });
  near(S.round.presetPower, needC, 1e-9, 'v1.1(C) 금색 존 근처 → needPower로 자동 스냅');
  eq($('pgLabel').textContent, Math.round(needC * 100) + '%', 'v1.1(C) 게이지 숫자 = 금색 존 %');
  ok($('pgHint').textContent.length > 0, 'v1.1(C) 게이지 힌트 표시');
  // 짧은 탭 발사 → 금색 존 정확 안착 → 컵인
  shotHold(50);
  await tick(260);
  ok(!!sState.lastShot, 'v1.1(C) 어프로치 샷 발사');
  const dC = Math.hypot(sState.lastShot.toX - S.round.cup.x, sState.lastShot.toZ - S.round.cup.z);
  ok(dC <= 0.72, 'v1.1(C) 금색 존 탭 → 컵 0.72m 이내 안착 (' + dC.toFixed(3) + 'm)');
  await tick(400);
  ok(S.round.players[0].holedOut === true, 'v1.1(C) 7.1m 숏게임 컵인 성공');
  eq(S.round.players[0].strokes, 2, 'v1.1(C) 컵인 타수 2타(버디)');
  await tick(2000);
  ok($('sheetHole').classList.contains('open'), 'v1.1(C) 홀 완료 시트 열림');
  ok($('holeSheetBody').innerHTML.indexOf('버디') >= 0 && $('holeSheetBody').innerHTML.indexOf('2타') >= 0, 'v1.1(C) 홀 완료 시트 버디 2타');
  App.dev.closeSheet('sheetHole');

  // ---------- (D) OB → 안전 구역 구제 + 홀컵 정방향 자동 재정렬 ----------
  App.dev.startPractice(1);
  await tick(900);
  App.dev.placeMyBall(0, -30); // 19m 앞 페어웨이(일반 모드 · 평지)
  await tick(100);
  eq(App.dev.getShotInfo().shortGame, false, 'v1.1(D) 19m는 일반 모드');
  ptr($('powerGauge'), 'pointerdown', { clientY: yForPower(1.0) });
  ptr($('powerGauge'), 'pointerup', { clientY: yForPower(1.0) });
  near(S.round.presetPower, 1.0, 0.004, 'v1.1(D) 게이지 100% 예약');
  shotHold(50);
  await tick(260);
  await tick(400); // 착지 → OB 판정
  ok($('sheetOb').classList.contains('open'), 'v1.1(D) OB 시트 열림');
  const obBtns = Array.from(doc.querySelectorAll('#obBody [data-ob]'));
  ok(obBtns.length >= 2, 'v1.1(D) OB 구제 선택지 존재(' + obBtns.length + ')');
  const gD = S.round.geom;
  let allSafe = true;
  obBtns.forEach((b) => {
    if (b.dataset.ob === 'tee') return;
    const x = Number(b.dataset.x), z = Number(b.dataset.z);
    if (E.classifyLie(gD, x, z) === 'OB') allSafe = false;
    const s = -z, cx = E.centerXOf(gD.len, gD.bend, Math.min(s, gD.len));
    if (Math.abs(x - cx) > E.obLimitAt(gD, s) - 1.0) allSafe = false;
  });
  ok(allSafe, 'v1.1(D) OB 구제 후보 전부 코스 안전 영역 안쪽');
  const centerBtn = obBtns.filter(b => b.dataset.ob === 'center')[0] || obBtns[0];
  const rx = Number(centerBtn.dataset.x), rz = Number(centerBtn.dataset.z);
  ok(E.classifyLie(gD, rx, rz) !== 'OB', 'v1.1(D) 선택한 구제 위치는 OB 아님');
  ok(-rz <= gD.len + gD.obBehind - 1.0 && -rz > gD.len, 'v1.1(D) 그린 뒤 완충 구역 안쪽으로 구제 (' + (-rz).toFixed(1) + 'm)');
  centerBtn.dispatchEvent(new w.Event('click', { bubbles: true }));
  await tick(100);
  near(S.round.players[0].x, rx, 0.011, 'v1.1(D) 구제 위치로 공 이동(x)');
  near(S.round.players[0].z, rz, 0.011, 'v1.1(D) 구제 위치로 공 이동(z)');
  eq(S.round.players[0].strokes, 4, 'v1.1(D) placeMyBall 1타 + 샷 1타 + OB 2벌타 = 4타');
  await tick(500); // advanceTurn → setupTurn → beginPlayerTurn
  info = App.dev.getShotInfo();
  eq(info.turnId, 'me', 'v1.1(D) 구제 후 내 차례');
  eq(info.aimErrDeg, 0, 'v1.1(D) 구제 후 홀컵 정방향 aim 자동 재정렬');
  eq(info.shortGame, true, 'v1.1(D) 그린 뒤 16.5m 남음 → 자동 어프로치 모드');
  ok(info.distToPin <= 18, 'v1.1(D) 구제 후 남은 거리 ≤ 18m (' + info.distToPin + 'm)');
  ok(E.classifyLie(gD, S.round.players[0].x, S.round.players[0].z) !== 'OB', 'v1.1(D) 구제 후 공은 인바운드');
  ok(info.aimDeg > 90, 'v1.1(D) 그린 뒤에서 핀 쪽(뒤→앞)을 정면으로 조준');

  // ---------- (E) 파×2 도달 → 더블파 마감 시트 → 마감 ----------
  App.dev.startPractice(1);
  await tick(900);
  App.dev.placeMyBall(5, -54);
  await tick(100);
  S.round.players[0].strokes = 5; // 6타째 도전
  ptr($('powerGauge'), 'pointerdown', { clientY: yForPower(0.10) });
  ptr($('powerGauge'), 'pointerup', { clientY: yForPower(0.10) });
  shotHold(50);
  await tick(260);
  await tick(500); // 착지 → finishShotCommon → checkStrokeLimit
  ok(!!$('sheetLimit') && $('sheetLimit').classList.contains('open'), 'v1.1(E) 파3 6타 도달 → 더블파 마감 안내 시트');
  ok(!!$('limitCloseBtn') && !!$('limitContBtn'), 'v1.1(E) 마감/계속 치기 선택지');
  ok($('limitBody').innerHTML.indexOf('6타') >= 0, 'v1.1(E) 안내에 6타 기준 표시');
  $('limitCloseBtn').dispatchEvent(new w.Event('click', { bubbles: true }));
  await tick(100);
  eq(S.round.players[0].holedOut, true, 'v1.1(E) 더블파 마감 → 홀아웃');
  eq(S.round.players[0].strokes, 6, 'v1.1(E) 더블파 마감 스코어 = 6타');
  ok(!$('sheetLimit').classList.contains('open'), 'v1.1(E) 마감 시트 닫힘');
  await tick(2000);
  ok($('sheetHole').classList.contains('open'), 'v1.1(E) 홀 완료 시트');
  eq(S.round.players[0].scores[0], 6, 'v1.1(E) 스코어카드에 6타 기록');
  App.dev.closeSheet('sheetHole');

  // ---------- (F) 10타 도달 → 자동 마감 ----------
  App.dev.startPractice(1);
  await tick(900);
  App.dev.placeMyBall(5, -54);
  await tick(100);
  S.round.players[0].strokes = 9;
  S.round.players[0].limitPrompted = true;
  ptr($('powerGauge'), 'pointerdown', { clientY: yForPower(0.10) });
  ptr($('powerGauge'), 'pointerup', { clientY: yForPower(0.10) });
  shotHold(50);
  await tick(260);
  await tick(500);
  eq(S.round.players[0].holedOut, true, 'v1.1(F) 10타 도달 → 자동 마감');
  eq(S.round.players[0].strokes, 10, 'v1.1(F) 자동 마감 스코어 10타 상한');
  ok(!$('sheetLimit').classList.contains('open'), 'v1.1(F) 자동 마감은 시트 없이 진행');

  domA.window.close();
}

/* ============================================================
   15. v1.2 — 초급·중급·고급 3코스 · 저탄도/런 물리 · 나무 클럽 타격음 + 계절 BGM
       · 캐릭터 3D 100% 동기화 · 측면 어드레스 · × 닫기 44px · 경사/지형지물
   ============================================================ */
function runV12StaticTests() {
  // ---------- (A) 초급·중급·고급 3코스 & "부주산" 0건 ----------
  const cs = ['A', 'B', 'C'].map(k => D.COURSES[k]);
  const names = cs.map(c => c.name);
  eq(JSON.stringify(names), JSON.stringify(['초급 코스', '중급 코스', '고급 코스']), 'v1.2 코스 3종 = 초급/중급/고급');
  eq(JSON.stringify(cs.map(c => c.short)), JSON.stringify(['초급', '중급', '고급']), 'v1.2 코스 짧은 라벨');
  ok(!D.VENUE, 'v1.2 VENUE(부주산) 제거');
  ['data.js', 'engine.js', 'audio.js', 'three-scene.js', 'app.js', 'index.html', 'styles.css'].forEach(f => {
    const txt = fs.readFileSync(path.join(SRC, f), 'utf8');
    ok(txt.indexOf('부주산') < 0 && txt.indexOf('목포 부주산') < 0, 'v1.2 부주산 0건 ' + f);
  });
  const builtHtml = fs.readFileSync(path.join(WS, 'downloads', 'parkgame.html'), 'utf8');
  ok(builtHtml.indexOf('부주산') < 0, 'v1.2 빌드 HTML 부주산 0건');
  ok(builtHtml.indexOf('목포 부주산') < 0, 'v1.2 빌드 HTML 목포 부주산 0건');
  ['data-course="A">🟢 초급', 'data-course="B">🔵 중급', 'data-course="C">🟡 고급'].forEach(t => ok(builtHtml.indexOf(t) >= 0, 'v1.2 로비 코스 칩: ' + t));
  cs.forEach(c => {
    eq(c.holes.length, 9, 'v1.2 ' + c.name + ' 9홀');
    eq(c.holes.reduce((s, h) => s + h[1], 0), 33, 'v1.2 ' + c.name + ' PAR 33');
    const tot = c.holes.reduce((s, h) => s + h[0], 0);
    ok(tot >= 500 && tot <= 790, 'v1.2 ' + c.name + ' 9홀 500~790m (' + tot + ')');
    eq(c.holes.filter(h => h[1] === 3).length, 4, 'v1.2 ' + c.name + ' 파3 4개');
    eq(c.holes.filter(h => h[1] === 4).length, 4, 'v1.2 ' + c.name + ' 파4 4개');
    eq(c.holes.filter(h => h[1] === 5).length, 1, 'v1.2 ' + c.name + ' 파5 1개');
    ok(c.holes.every(h => h[0] >= 40 && h[0] <= 150), 'v1.2 ' + c.name + ' 홀 거리 40~150m');
  });
  const tA = D.COURSES.A.traits, tB = D.COURSES.B.traits, tC = D.COURSES.C.traits;
  ok(tA.fwScale > tB.fwScale && tB.fwScale > tC.fwScale, 'v1.2 페어웨이 넓이 초급 > 중급 > 고급');
  ok(tA.obExtra > tB.obExtra && tB.obExtra > tC.obExtra, 'v1.2 OB 여유 초급 > 중급 > 고급 (고급 타이트)');
  ok(tA.bunkerScale < tB.bunkerScale && tB.bunkerScale < tC.bunkerScale, 'v1.2 벙커 초급 최소 < 중급 < 고급');
  ok(tA.undulation < tB.undulation && tB.undulation < tC.undulation, 'v1.2 언듈레이션 초급 < 중급 < 고급');
  // 같은 홀에서 초급이 페어웨이·OB가 넓고 벙커가 적다
  const hdA = E.holeDefOf('A', 1), hdB = E.holeDefOf('B', 1), hdC = E.holeDefOf('C', 1);
  const gA = E.buildHole(hdA), gB = E.buildHole(hdB), gC = E.buildHole(hdC);
  ok(gA.fwHalf > gB.fwHalf && gB.fwHalf > gC.fwHalf, 'v1.2 buildHole 페어웨이 반폭 초급>중급>고급 (' + [gA.fwHalf, gB.fwHalf, gC.fwHalf].join('/') + ')');
  ok(gA.obHalf > gB.obHalf && gB.obHalf > gC.obHalf, 'v1.2 buildHole OB 반폭 초급>중급>고급 (' + [gA.obHalf, gB.obHalf, gC.obHalf].join('/') + ')');
  ok(gA.undulation < gB.undulation && gB.undulation < gC.undulation, 'v1.2 buildHole 언듈레이션 전달');
  let bunkA = 0, bunkB = 0, bunkC = 0;
  for (let i = 1; i <= 9; i++) {
    bunkA += E.buildHole(E.holeDefOf('A', i)).bunkers.length;
    bunkB += E.buildHole(E.holeDefOf('B', i)).bunkers.length;
    bunkC += E.buildHole(E.holeDefOf('C', i)).bunkers.length;
  }
  ok(bunkA < bunkB && bunkB < bunkC, 'v1.2 벙커 수 초급(' + bunkA + ') < 중급(' + bunkB + ') < 고급(' + bunkC + ')');
  ok(gC.bunkers[0].r > gB.bunkers[0].r * 0.95 || gC.bunkers.length > 1, 'v1.2 고급 벙커 강화');
  // 18홀 대회 = 선택 난이도 + 다음 난이도
  eq(JSON.stringify(E.coursePairFor('A')), JSON.stringify(['A', 'B']), 'v1.2 18홀 초급 → 초급+중급');
  eq(JSON.stringify(E.coursePairFor('B')), JSON.stringify(['B', 'C']), 'v1.2 18홀 중급 → 중급+고급');
  eq(JSON.stringify(E.coursePairFor('C')), JSON.stringify(['C', 'A']), 'v1.2 18홀 고급 → 고급+초급');
  eq(E.courseLabel('A'), '초급', 'v1.2 코스 라벨 A=초급');
  eq(E.courseName('C'), '고급 코스', 'v1.2 코스 이름 C=고급 코스');
  // 기존 규정 텍스트에 옛 코스 표기 남지 않음
  const allD = JSON.stringify(D);
  ok(allD.indexOf('부주산') < 0 && allD.indexOf('A코스') < 0 && allD.indexOf('B코스') < 0 && allD.indexOf('A·B') < 0, 'v1.2 데이터 전체에 옛 코스 표기 0건');

  // ---------- (B) 저탄도 · 런(굴리기) 물리 ----------
  ok(E.CARRY_FRAC.full <= 0.25 && E.CARRY_FRAC.full >= 0.2, 'v1.2 일반 샷 캐리 비율 20~25% (' + E.CARRY_FRAC.full + ')');
  ok(Math.abs((1 - E.CARRY_FRAC.full) - 0.78) < 0.04, 'v1.2 일반 샷 런 비율 ≈75~80% (' + (1 - E.CARRY_FRAC.full) + ')');
  ok(E.APEX_MAX.full <= 1.6 && E.APEX_MAX.full >= 1.4, 'v1.2 일반 샷 최고 높이 상한 1.4~1.6m');
  ok(E.APEX_MAX.approach <= 0.25, 'v1.2 어프로치 최고 높이 ≤0.25m');
  ok(E.APEX_MAX.putter <= 0.06, 'v1.2 퍼터 최고 높이 ≤0.06m');
  let worstFullApex = 0, minCarry = 1, maxCarry = 0;
  [5, 12, 25, 49, 70, 100].forEach(d => {
    const pf = E.shotFlightProfile('fairway', false, d);
    worstFullApex = Math.max(worstFullApex, pf.apex);
    minCarry = Math.min(minCarry, pf.carryFrac); maxCarry = Math.max(maxCarry, pf.carryFrac);
    ok(pf.apex >= 0.7 - 1e-9 && pf.apex <= 1.4 + 1e-9, 'v1.2 일반 샷 최고 높이 0.7~1.4m (' + d + 'm → ' + pf.apex.toFixed(2) + 'm)');
    ok(pf.rollFrac >= 0.75, 'v1.2 일반 샷 런 비율 ≥75% (' + d + 'm → ' + (pf.rollFrac * 100).toFixed(0) + '%)');
    ok(pf.rollMs > pf.flightMs * 1.5, 'v1.2 일반 샷 굴림 시간이 비행보다 훨씬 길다 (' + d + 'm)');
    ok(pf.rollBounce > 0 && pf.rollBounce <= 0.12, 'v1.2 착지 후 작은 바운스 존재 (' + pf.rollBounce + ')');
  });
  ok(worstFullApex <= 1.4 + 1e-9, 'v1.2 모든 일반 샷 최고 높이 ≤1.4m (' + worstFullApex.toFixed(2) + ')');
  ok(minCarry >= 0.2 && maxCarry <= 0.25, 'v1.2 모든 일반 샷 캐리 20~25%');
  [3, 7, 12, 18].forEach(d => {
    const pa = E.shotFlightProfile('fairway', true, d);
    ok(pa.apex <= 0.25 + 1e-9 && pa.apex >= 0.05 - 1e-9, 'v1.2 어프로치 최고 높이 0.05~0.25m (' + d + 'm → ' + pa.apex.toFixed(3) + 'm)');
    ok(pa.kind === 'approach' && pa.rollFrac >= 0.75, 'v1.2 어프로치도 런 위주 (' + d + 'm)');
  });
  [1, 3, 7, 12].forEach(d => {
    const pp = E.shotFlightProfile('green', true, d);
    ok(pp.kind === 'putter' && pp.apex <= 0.06 + 1e-9, 'v1.2 퍼터 최고 높이 ≤0.06m (' + d + 'm → ' + pp.apex.toFixed(3) + ')');
    ok(pp.carryFrac >= 0.97, 'v1.2 퍼터는 거의 완전 굴림 (carryFrac ' + pp.carryFrac + ')');
  });
  // shotTrajectory: 캐리 지점 = 시작 + (최종-시작)×carryFrac, 최종점은 shotEndpoint와 100% 일치
  const gT = E.buildHole({ no: 1, par: 3, len: 49, bend: 0, elev: 0.4 });
  const tr = E.shotTrajectory(gT, { fromX: 0, fromZ: -1, aim: 0, dist: 60, errorDeg: 0, lie: 'tee', shortGame: false });
  const epT = E.shotEndpoint(gT, { fromX: 0, fromZ: -1, aim: 0, dist: 60, errorDeg: 0, lie: 'tee', shortGame: false });
  near(tr.toX, epT.toX, 1e-9, 'v1.2 shotTrajectory 최종점 = shotEndpoint (x)');
  near(tr.toZ, epT.toZ, 1e-9, 'v1.2 shotTrajectory 최종점 = shotEndpoint (z)');
  near(tr.carryX, 0 + (tr.toX - 0) * tr.carryFrac, 1e-9, 'v1.2 캐리 지점 x = 시작 + 변위×carryFrac');
  near(tr.carryZ, -1 + (tr.toZ + 1) * tr.carryFrac, 1e-9, 'v1.2 캐리 지점 z = 시작 + 변위×carryFrac');
  ok(Math.abs(tr.toZ - tr.carryZ) > Math.abs(tr.carryZ - tr.fromZ) * 2, 'v1.2 굴러가는 거리(런)가 비행(캐리)보다 훨씬 길다');
  near(tr.apex, tr.profile.apex, 1e-12, 'v1.2 apex = profile.apex');

  // ---------- (C) 내 골퍼 3D 모델 스펙 100% 일치 ----------
  const hats = D.HAT_TYPES.map(h => h.id);
  const clubs = D.CLUBS.map(c => c.id);
  const balls = D.BALL_COLORS.map(b => b.id);
  let combosChecked = 0;
  D.PORTRAITS.forEach(p => {
    hats.forEach((hat, hi) => {
      const custom = E.sanitizeCustom({
        nick: '테스트', gender: p.gender, age: p.age, hat: hat,
        hatColor: (hi + 1) % D.HAT_COLORS.length, vestColor: (hi + 2) % D.VEST_COLORS.length,
        pantsColor: hi % D.PANTS_COLORS.length, sunglasses: hi % 2 === 0,
        club: clubs[(hi + 1) % clubs.length], ball: balls[(hi + 2) % balls.length]
      });
      const spec = E.golferModelSpec(custom);
      const col = E.customizeColors(custom);
      eq(spec.gender, custom.gender, 'v1.2 스펙 성별 일치 ' + p.key);
      eq(spec.age, custom.age, 'v1.2 스펙 연령 일치 ' + p.key);
      eq(spec.portraitKey, custom.gender + '_' + custom.age, 'v1.2 스펙 초상화 키 일치');
      eq(spec.hat, custom.hat, 'v1.2 스펙 모자 종류 일치');
      eq(spec.hatColor, String(col.hat).toLowerCase(), 'v1.2 스펙 모자 색 일치');
      eq(spec.vestColor, String(col.vest).toLowerCase(), 'v1.2 스펙 상의 색 일치');
      eq(spec.pantsColor, String(col.pants).toLowerCase(), 'v1.2 스펙 하의 색 일치');
      eq(spec.sunglasses, !!custom.sunglasses, 'v1.2 스펙 선글라스 일치');
      eq(spec.clubId, custom.club, 'v1.2 스펙 클럽 종류 일치');
      eq(spec.clubHead, String(col.club.head).toLowerCase(), 'v1.2 스펙 클럽 헤드 색 일치');
      eq(spec.ballId, custom.ball, 'v1.2 스펙 공 색 일치');
      eq(spec.ballColor, String(col.ball).toLowerCase(), 'v1.2 스펙 공 색상 hex 일치');
      combosChecked++;
    });
  });
  ok(combosChecked === 8 * 4, 'v1.2 8종 초상화 × 4모자 스펙 조합 검증 (' + combosChecked + ')');
  const spChild = E.golferModelSpec({ gender: 'm', age: 'child' });
  const spSenior = E.golferModelSpec({ gender: 'f', age: 'senior' });
  const spYouth = E.golferModelSpec({ gender: 'f', age: 'youth' });
  ok(spChild.scale < spYouth.scale && spChild.headScale > 1, 'v1.2 아이 체형: 작은 키·큰 머리');
  ok(spSenior.hairColor !== spYouth.hairColor, 'v1.2 어르신 은발/백발 헤어 색');
  ok(spSenior.hairStyle === 'puffed' && spYouth.hairStyle === 'ponytail', 'v1.2 여성 머리 모양 연령별 구분');
  eq(E.golferModelSpec({ gender: 'm', age: 'youth' }).hairStyle, 'short', 'v1.2 남성 짧은 머리');
  eq(E.golferModelSpec({ gender: 'm', age: 'youth' }).bodyStyle, 'pants', 'v1.2 남성 바지');
  eq(spYouth.bodyStyle, 'skirt', 'v1.2 여성 스커트');
  eq(E.golferModelSpec({ gender: 'f', age: 'middle' }).hairStyle, 'bob', 'v1.2 여성 중년 단발');
  eq(E.golferModelSpec({ gender: 'f', age: 'child' }).hairStyle, 'twin', 'v1.2 여아 트윈테일');

  // ---------- (D) effect sounds / BGM 프로파일 (순수) ----------
  const domB = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const wB = domB.window;
  wB.eval(fs.readFileSync(path.join(SRC, 'audio.js'), 'utf8'));
  const AU = wB.PG_AUDIO;
  ok(!!AU && typeof AU.sfxRecipe === 'function' && typeof AU.bgmProfile === 'function', 'v1.2 audio.js 로드 (PG_AUDIO)');
  // 나무 클럽 타격음: 저중역 220~480Hz 중심, 날카로운 2~6kHz 고역 없음
  const recHit = AU.sfxRecipe('hit', 0.75);
  ok(recHit.kind === 'wood-club-hit', 'v1.2 타격음 = 나무 클럽 헤드');
  ok(recHit.tones.length >= 2, 'v1.2 타격음 저중역 몸통 공명 다층');
  recHit.tones.forEach(t => ok(t.freq >= 80 && t.freq <= 600 && t.toFreq <= 600, 'v1.2 타격음 톤 저중역(≤600Hz) ' + t.freq + '→' + t.toFreq));
  ok(recHit.tones.some(t => t.freq >= 220 && t.freq <= 480), 'v1.2 타격음 220~480Hz 따뜻한 몸통 공명');
  ok(recHit.noise && recHit.noise.filter === 'bandpass' && recHit.noise.freq >= 400 && recHit.noise.freq <= 900, 'v1.2 타격음 어택 노이즈 400~900Hz 밴드패스');
  ok(recHit.noise.q <= 2 && recHit.tones.every(t => t.type !== 'square'), 'v1.2 날카로운 고역/사각파 없음');
  const recLow = AU.sfxRecipe('hit', 0.2), recHi = AU.sfxRecipe('hit', 1);
  ok(recHi.gain > recLow.gain && recHi.tones[0].freq > recLow.tones[0].freq, 'v1.2 타격음 세기 연동');
  const recPutt = AU.sfxRecipe('putt', 0.4);
  ok(recPutt.gain < recHi.gain && recPutt.tones.every(t => t.freq <= 600), 'v1.2 숏게임/퍼터는 더 작고 부드러운 톡');
  const recCup = AU.sfxRecipe('cupIn');
  ok(recCup.kind === 'cup-clack' && recCup.tones[0].freq >= 600, 'v1.2 컵인 찰칵 소리');
  const recRoll = AU.sfxRecipe('roll');
  ok(recRoll.noise && recRoll.noise.filter === 'lowpass' && recRoll.noise.freq <= 700, 'v1.2 잔디 굴림 마찰음 lowpass');
  // 16조합 계절×시간대 BGM 프로파일
  const seasons = ['spring', 'summer', 'autumn', 'winter'], times = ['morning', 'day', 'sunset', 'night'];
  const profs = {};
  let combo = 0;
  seasons.forEach(se => times.forEach(ti => {
    const pr = AU.bgmProfile(se, ti);
    profs[se + '_' + ti] = pr;
    ok(pr.root > 50 && pr.scale.length >= 5 && pr.tempo >= 2000, 'v1.2 BGM 프로파일 ' + se + '/' + ti);
    ok(pr.gain >= 0.05 && pr.gain <= 0.10, 'v1.2 BGM 볼륨 은은(0.05~0.10) ' + se + '/' + ti + ' = ' + pr.gain);
    ok(pr.filterHz > 300 && pr.filterHz <= 3200, 'v1.2 BGM 로우패스 필터 ' + se + '/' + ti);
    const nt = AU.bgmNotes(pr, 3);
    ok(isFinite(nt.mel) && nt.mel > 100 && isFinite(nt.bass) && nt.bass > 40, 'v1.2 BGM 음 생성 ' + se + '/' + ti);
    combo++;
  }));
  ok(combo === 16, 'v1.2 BGM 16조합 전부 통과');
  ok(new Set(seasons.map(se => profs[se + '_day'].root + '|' + profs[se + '_day'].scale.join(','))).size === 4, 'v1.2 4계절 음색/멜로디 서로 다름');
  ok(profs.spring_night.filterHz < profs.spring_day.filterHz, 'v1.2 야간은 로우패스로 더 부드럽게');
  ok(profs.spring_sunset.tempo > profs.spring_day.tempo, 'v1.2 노을은 더 느린 템포');
  ok(profs.winter_night.layers.indexOf('cricket') >= 0, 'v1.2 야간 밤풀벌레 레이어');
  ok(profs.spring_day.layers.indexOf('breeze') >= 0 && profs.winter_day.layers.indexOf('bell') >= 0, 'v1.2 계절별 레이어(봄 바람·겨울 벨)');
  // AudioContext 없는 jsdom에서 16조합 setBgm/stopBgm 예외 0건
  let noThrow = true;
  try {
    seasons.forEach(se => times.forEach(ti => { AU.setEnabled(true, true); AU.setBgm(se, ti, true); AU.stopBgm(); }));
    AU.setEnabled(false, true); AU.setEnabled(true, false); AU.setEnabled(true, true);
  } catch (e) { noThrow = false; console.log(e); }
  ok(noThrow, 'v1.2 AudioContext 없이 16조합 setBgm 예외 0건');
  // ---------- (F) v1.3: 실제 악기 MP3 BGM 프로파일 (계절 × 날씨 × 시간대) ----------
  ok(typeof AU.bgmMp3Profile === 'function' && typeof AU.weatherFromWind === 'function', 'v1.3 MP3 BGM 프로파일 함수 존재');
  ok(AU.weatherFromWind({ speed: 2.8 }) === 'windy' && AU.weatherFromWind({ speed: 1.0 }) === 'clear', 'v1.3 바람 세기 → windy/clear');
  var mp = { spring_morning: AU.bgmMp3Profile('spring', 'morning'), spring_day: AU.bgmMp3Profile('spring', 'day'),
    spring_sunset: AU.bgmMp3Profile('spring', 'sunset'), spring_night: AU.bgmMp3Profile('spring', 'night'),
    summer_day: AU.bgmMp3Profile('summer', 'day'), autumn_day: AU.bgmMp3Profile('autumn', 'day'), winter_day: AU.bgmMp3Profile('winter', 'day'),
    rain_day: AU.bgmMp3Profile('spring', 'day', 'rain'), windy_day: AU.bgmMp3Profile('spring', 'day', 'windy'), cloudy_day: AU.bgmMp3Profile('spring', 'day', 'cloudy') };
  ok(mp.spring_day.track === 'sunny' && mp.spring_morning.track === 'sunny', 'v1.3 아침·낮 = sunny 트랙');
  ok(mp.spring_sunset.track === 'evening' && mp.spring_night.track === 'evening', 'v1.3 노을·밤 = evening 트랙');
  ok(mp.spring_day.trackSrc === 'audio/parkgame-bgm-sunny.mp3' && mp.spring_night.trackSrc === 'audio/parkgame-bgm-evening.mp3', 'v1.3 MP3 상대경로 = audio/*.mp3');
  ok(mp.spring_day.playbackRate === 1 && mp.summer_day.playbackRate === 1 && mp.autumn_day.playbackRate === 1 && mp.winter_day.playbackRate === 1, 'v2.1.1 계절별 재생속도 전부 1.00 고정(늘어짐 제거)');
  ok(mp.spring_night.playbackRate === 1, 'v2.1.1 밤도 1.00배속(느려지지 않음)');
  ok(mp.spring_sunset.lowpassHz === 13000 && mp.spring_night.lowpassHz === 9000, 'v2.1.1 노을 로우패스 13kHz · 밤 9kHz (최소 8kHz 이상)');
  ok(mp.spring_morning.highShelfDb > mp.spring_day.highShelfDb && mp.spring_morning.reverbWet < mp.spring_day.reverbWet + 0.1, 'v1.3 아침 = 밝은 하이셸프·낮은 리버브');
  ok(mp.spring_night.reverbWet > mp.spring_day.reverbWet, 'v1.3 밤 = 잔향 증가');
  ok(mp.rain_day.lowpassHz < mp.spring_day.lowpassHz, 'v1.3.1 비 = 먹먹한 로우패스 유지');
  ok(mp.windy_day.ambience.length === 0 && mp.rain_day.ambience.length === 0 && mp.cloudy_day.ambience.length === 0, 'v1.3.1 바람·비·흐림 합성 환경음 레이어 0개(OFF)');
  ok(mp.cloudy_day.lowpassHz < mp.spring_day.lowpassHz && mp.cloudy_day.highShelfDb < mp.spring_day.highShelfDb, 'v1.3 흐림 = 차분한 톤');
  ok(mp.spring_day.ambience.length === 0 && mp.summer_day.ambience.length === 0 && mp.autumn_day.ambience.length === 0 && mp.winter_day.ambience.length === 0 && mp.spring_night.ambience.length === 0, 'v1.3.1 계절·밤 합성 자연환경음(새·매미·낙엽·글로켄슈필·밤풀벌레) 완전 OFF');
  ok(mp.spring_day.layers.join(',') === 'mp3:sunny' && mp.spring_night.layers.join(',') === 'mp3:evening', 'v1.3.1 BGM 레이어는 MP3 음악만');
  ok(['spring', 'summer', 'autumn', 'winter'].every(se => ['morning', 'day', 'sunset', 'night'].every(ti => ['clear', 'cloudy', 'windy', 'rain'].every(w => AU.bgmMp3Profile(se, ti, w).ambience.length === 0))), 'v1.3.1 64조합 전부 합성 환경음 0개');
  var mpKeys = new Set(['spring', 'summer', 'autumn', 'winter'].flatMap(se => ['morning', 'day', 'sunset', 'night'].map(ti => JSON.stringify([AU.bgmMp3Profile(se, ti, 'clear').track, AU.bgmMp3Profile(se, ti, 'clear').playbackRate, AU.bgmMp3Profile(se, ti, 'clear').lowpassHz]))));
  ok(mpKeys.size >= 10, 'v1.3 16조합이 트랙·속도·로우패스로 서로 다름 (' + mpKeys.size + '가지)');
  (function () {
    let threw = false;
    try {
      ['spring', 'summer', 'autumn', 'winter'].forEach(se => ['morning', 'day', 'sunset', 'night'].forEach(ti => {
        ['clear', 'cloudy', 'windy', 'rain'].forEach(w => { AU.setEnabled(true, true); AU.setBgm(se, ti, true, w); AU.setWeather(w); });
      }));
      AU.stopBgm(); AU.setEnabled(true, false); AU.setEnabled(true, true);
    } catch (e) { threw = true; console.log(e); }
    ok(!threw, 'v1.3 AudioContext 없이 4계절×4시간대×4날씨 setBgm/setWeather 예외 0건');
  })();
  domB.window.close();

  // ---------- (E) 빌드 HTML: v1.2 UI / × 닫기 44px / 설정 토글 / 겹침 방지 / 경사·지형 ----------
  ok(builtHtml.indexOf('id="chipSfx"') >= 0 && builtHtml.indexOf('id="chipBgm"') >= 0, 'v1.2 효과음/배경음악 토글 UI');
  ok(builtHtml.indexOf('data-sfx-toggle') >= 0 && builtHtml.indexOf('data-bgm-toggle') >= 0, 'v1.2 소리 토글 버튼 속성');
  ok(/\.sheet\s+\.icon-btn,\s*\.sheet-head\s+\.icon-btn\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px[^}]*width:\s*44px[^}]*height:\s*44px[^}]*font-size:\s*22px[^}]*touch-action:\s*manipulation/.test(builtHtml), 'v1.2 모든 시트 × 버튼 44×44px·22px·touch-action');
  ok(builtHtml.indexOf('data-backdrop="close"') >= 0, 'v1.2 시트 배경 탭 닫기 속성');
  ok((builtHtml.match(/data-backdrop="close"/g) || []).length >= 4, 'v1.2 배경 탭 닫기 시트 4개 이상');
  const sheetObTag = builtHtml.slice(builtHtml.indexOf('id="sheetOb"') - 80, builtHtml.indexOf('id="sheetOb"') + 40);
  ok(sheetObTag.indexOf('data-backdrop') < 0, 'v1.2 필수 선택 OB 시트는 배경 탭으로 안 닫힘');
  ok(/\.shot-mode-badge\s*\{[^}]*max-width:\s*126px/.test(builtHtml) && /\.shot-mode-badge\s*\{[^}]*flex-direction:\s*column/.test(builtHtml), 'v1.2 어프로치 배지 컴팩트 2줄(최대 126px)');
  ok(/\.shot-mode-badge\s*\{[^}]*top:\s*calc\(43px/.test(builtHtml), 'v1.2 어프로치 배지 어드레스 칩 바로 아래 위치');
  ok(builtHtml.indexOf('buildSlopeOverlay') >= 0 && builtHtml.indexOf('slope-overlay') >= 0, 'v1.2 경사 시각화 오버레이 포함');
  ok(builtHtml.indexOf('detailCounts') >= 0 && builtHtml.indexOf("'slope-overlay'") >= 0, 'v1.2 코스별 지형지물 디테일 포함');
  ok(builtHtml.indexOf('golferModelSpec') >= 0 && builtHtml.indexOf('modelInfo') >= 0, 'v1.2 골퍼 모델 스펙·메타 포함');
  ok(builtHtml.indexOf('stance = \'side-on\'') >= 0, 'v1.2 측면 어드레스 스탠스 포함');
  ok(builtHtml.indexOf('rotateOnWorldAxis') >= 0 && builtHtml.indexOf('breakM') >= 0, 'v1.2 공 회전·경사 브레이크 굴림 포함');
  ok(builtHtml.indexOf('PG_AUDIO') >= 0 && builtHtml.indexOf('wood-club-hit') >= 0, 'v1.2 오디오 모듈 포함');
  // ---------- (G) v1.3: 셀셰이딩 3D 캐릭터 + 실제 악기 MP3 BGM 내장 ----------
  ok(builtHtml.indexOf('MeshToonMaterial') >= 0 && builtHtml.indexOf('gradientMap') >= 0 && builtHtml.indexOf('DataTexture') >= 0, 'v1.3 셀셰이딩 MeshToonMaterial·4단 램프');
  ok(builtHtml.indexOf('OUTLINE_HEX') >= 0 && builtHtml.indexOf('THREE.BackSide') >= 0 && builtHtml.indexOf('addOutlineLimb') >= 0, 'v1.3 아웃라인 셸(BackSide) 포함');
  ok(builtHtml.indexOf('function paintFace') >= 0 && builtHtml.indexOf('function paintChest') >= 0 && builtHtml.indexOf('MeshBasicMaterial({ map: faceTex') >= 0, 'v1.3 512×512 얼굴·가슴 캔버스 텍스처(무광 얼굴)');
  ['ponytail', 'twin', 'bob', 'puffed', 'short_silver', 'fringe('].forEach(k => ok(builtHtml.indexOf(k) >= 0, 'v1.3 헤어 스타일 코드: ' + k));
  ok(builtHtml.indexOf('preview: true') >= 0 && builtHtml.indexOf('st.preview') >= 0, 'v1.3 미리보기 전용 어깨에 클럽 멘 포즈');
  ok(builtHtml.indexOf('audio/parkgame-bgm-sunny.mp3') >= 0 && builtHtml.indexOf('audio/parkgame-bgm-evening.mp3') >= 0, 'v1.3 MP3 BGM 2곡 상대경로 내장 참조');
  ok(builtHtml.indexOf('decodeAudioData') >= 0 && builtHtml.indexOf('createBufferSource') >= 0 && builtHtml.indexOf('createConvolver') >= 0, 'v1.3 MP3 디코드·루프 재생·리버브 체인');
  ok(builtHtml.indexOf('bgmMp3Profile') >= 0 && builtHtml.indexOf('weatherFromWind') >= 0 && builtHtml.indexOf('setWeather') >= 0, 'v1.3 계절×날씨×시간대 BGM 프로파일/날씨 API');
  ok(builtHtml.indexOf('var AMBIENCE_ENABLED = false') >= 0, 'v1.3.1 합성 자연음 레이어 기본 완전 OFF 플래그');
  ['birds', 'cicada', 'leaves', 'chime', 'cricket', 'wind', 'rain'].forEach(id => ok(builtHtml.indexOf("layer: '" + id + "'") < 0, 'v1.3.1 합성 자연음 레이어 비활성: ' + id));
  ['parkgame-bgm-sunny.mp3', 'parkgame-bgm-evening.mp3'].forEach(f => {
    const fp = path.join(ROOT, 'assets', 'audio', f);
    const wwwp = path.join(ROOT, 'android-project', 'www', 'audio', f);
    ok(fs.existsSync(fp) && fs.statSync(fp).size > 380000 && fs.statSync(fp).size < 560000, 'v1.3 MP3 파일 크기 380~560KB: ' + f + (fs.existsSync(fp) ? ' (' + Math.round(fs.statSync(fp).size / 1024) + 'KB)' : ''));
    ok(fs.existsSync(wwwp), 'v1.3 www/audio 동기화: ' + f);
  });
  ok(builtHtml.indexOf('custom-preview-wrap { position: relative; flex: 1; height: 150px; border-radius: 18px; overflow: hidden;\n  background: radial-gradient(circle at 50% 30%, #FFFEF8 0%, #EBF7EF 56%, #CDE9DB 100%)') >= 0, 'v1.3 미리보기 크림-민트 배경');
  ok(builtHtml.indexOf('preview-badge { position: absolute; right: 8px') >= 0, 'v1.3 3D 미리보기 배지 우측(클럽 가림 방지)');
  ok(builtHtml.indexOf('portraitLook') >= 0, 'v1.3 초상화 클릭 → 모자 동기화');
  ok(builtHtml.indexOf('v2.1.1') >= 0, 'v2.1.1 버전 표기');
  ok(builtHtml.indexOf('v2.1.1') >= 0 && builtHtml.indexOf('GUIDE_VIDEO_URL') >= 0 && builtHtml.indexOf('GUIDES') >= 0, 'v2.1 이용 가이드 카드·영상 자리 포함');
  ok(builtHtml.indexOf('btnFriendCreate') >= 0 && builtHtml.indexOf('scr-friendroom') >= 0 && builtHtml.indexOf('isValidRoomCode') >= 0 && builtHtml.indexOf('friendStartPlan') >= 0 && builtHtml.indexOf('friendStandings') >= 0, 'v2.1 친구 방번호 UI·동기화 코드 포함');
  // README-KO.md 부주산 0건 (push 저장소 사본 기준)
  const readmePath = path.join(WS, 'tmp', 'parkgame-push', 'README-KO.md');
  if (fs.existsSync(readmePath)) {
    const rd = fs.readFileSync(readmePath, 'utf8');
    ok(rd.indexOf('부주산') < 0, 'v1.2 README-KO.md 부주산 0건');
  }
}

/* ---------- 3D 골퍼 실모델(THREE) 속성 100% 일치 · 자세 IK 검증 ---------- */
async function runV12GolferModelTest() {
  const domC = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const wC = domC.window;
  try {
    wC.eval(fs.readFileSync(path.join(SRC, 'data.js'), 'utf8'));
    wC.eval(fs.readFileSync(path.join(SRC, 'engine.js'), 'utf8'));
    wC.eval(fs.readFileSync(path.join(ROOT, 'vendor', 'three149.min.js'), 'utf8'));
    wC.eval(fs.readFileSync(path.join(SRC, 'three-scene.js'), 'utf8'));
    ok(!!wC.THREE && !!wC.PGScene && typeof wC.PGScene.buildGolfer === 'function', 'v1.2 THREE + PGScene.buildGolfer 로드');
    const E2 = wC.PG_ENGINE, Scene = wC.PGScene;
    const custom = E2.sanitizeCustom({ nick: '검증', gender: 'm', age: 'senior', hat: 'bucket', hatColor: 3, vestColor: 2, pantsColor: 1, sunglasses: false, club: 'gold', ball: 'mint' });
    const g = Scene.buildGolfer(custom);
    const mi = g.modelInfo;
    eq(mi.hatType, 'bucket', 'v1.2 3D 모델 모자 종류 = 벙거지');
    eq(mi.hatHex, String(E2.customizeColors(custom).hat).toLowerCase(), 'v1.2 3D 모델 모자 색 일치');
    ok(mi.hatParts >= 2, 'v1.2 벙거지 챙+크라운 메시 존재 (' + mi.hatParts + ')');
    eq(mi.sunglassesVisible, false, 'v1.2 선글라스 벗음 → 3D 미표시');
    eq(mi.vestHex, String(E2.customizeColors(custom).vest).toLowerCase(), 'v1.2 3D 조끼 색 일치');
    eq(mi.pantsHex, String(E2.customizeColors(custom).pants).toLowerCase(), 'v1.2 3D 하의 색 일치');
    eq(mi.clubHeadHex, String(E2.customizeColors(custom).club.head).toLowerCase(), 'v1.2 3D 클럽 헤드 색 일치');
    eq(mi.bodyStyle, 'pants', 'v1.2 남성 3D = 바지');
    eq(mi.hairStyle, 'short_silver', 'v1.2 어르신 남성 = 은발 짧은 머리');
    eq(mi.style, 'toon', 'v1.3 3D 스타일 = 셀셰이딩 toon');
    ok(mi.outline === true, 'v1.3 아웃라인 셸 사용');
    ok(!!g.parts.shoulderL && !!g.parts.shoulderR, 'v1.3 어깨 소매 메시 존재');
    (function () {
      let outlines = 0, toon = 0;
      g.root.traverse(o => { if (o.isMesh) { if (o.userData.isOutline) outlines++; if (o.material && o.material.isMeshToonMaterial) toon++; } });
      ok(outlines >= 25 && toon >= 20, 'v1.3 Toon 재질·아웃라인 메시 다수 (' + toon + ' toon / ' + outlines + ' outline)');
    })();
    ok(mi.hairHex !== '#2e2521', 'v1.2 어르신 머리색이 검정이 아님 (' + mi.hairHex + ')');
    // 모자 없음 / 선글라스 착용
    const c2 = E2.sanitizeCustom({ gender: 'f', age: 'child', hat: 'none', hatColor: 2, vestColor: 4, pantsColor: 0, sunglasses: true, club: 'carbon', ball: 'pink' });
    const g2 = Scene.buildGolfer(c2);
    eq(g2.modelInfo.hatType, 'none', 'v1.2 모자 없음');
    eq(g2.modelInfo.hatParts, 0, 'v1.2 모자 없음 → 모자 메시 0개');
    eq(g2.modelInfo.sunglassesVisible, true, 'v1.2 선글라스 착용 → 3D 표시');
    eq(g2.modelInfo.bodyStyle, 'skirt', 'v1.2 여아 3D = 스커트');
    eq(g2.modelInfo.hairStyle, 'twin', 'v1.2 여아 = 트윈테일');
    ok(g2.modelInfo.scale < g.modelInfo.scale, 'v1.2 아이 키 < 어르신 키');
    ok(g2.modelInfo.hatHex === String(E2.customizeColors(c2).hat).toLowerCase(), 'v1.2 모자 없음이어도 색상 데이터 보존');
    // 8종 × 모자 4종 메시 반영
    let meshOk = 0;
    wC.PG_DATA.PORTRAITS.forEach(p => wC.PG_DATA.HAT_TYPES.forEach((h, hi) => {
      const cc = E2.sanitizeCustom({ gender: p.gender, age: p.age, hat: h.id, hatColor: hi, vestColor: hi, pantsColor: hi % 4, sunglasses: hi % 2 === 0, club: wC.PG_DATA.CLUBS[hi % 4].id, ball: wC.PG_DATA.BALL_COLORS[hi % 6].id });
      const gg = Scene.buildGolfer(cc);
      const info = gg.modelInfo;
      const spec = E2.golferModelSpec(cc);
      if (info.hatType === spec.hat && (spec.hat === 'none' ? info.hatParts === 0 : info.hatParts > 0) &&
          info.hatHex === spec.hatColor && info.vestHex === spec.vestColor && info.pantsHex === spec.pantsColor &&
          info.sunglassesVisible === spec.sunglasses && info.hairStyle === spec.hairStyle && info.hairHex === spec.hairColor &&
          info.clubHeadHex === spec.clubHead && info.clubShaftHex === spec.clubShaft && info.scale === spec.scale) meshOk++;
    }));
    eq(meshOk, 32, 'v1.2 8초상화×4모자 3D 메시 속성 100% 일치 (32/32)');
    // 스윙 자세 IK: 양팔이 과도하게 꺾이거나 펴지지 않음 (어깨→손 거리, 팔꿈치 각도)
    const gg = Scene.buildGolfer(E2.sanitizeCustom({ gender: 'f', age: 'youth' }));
    let poseOk = true, worstBend = 0;
    [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [0, 1]].forEach(st => {
      gg.updatePose({ sw: st[0], fin: st[1], phase: 'address', t: 0 });
      gg.root.updateMatrixWorld(true);
      const sh = gg.shoulderL.clone().applyQuaternion(gg.torso.quaternion).add(gg.torso.position);
      const G = gg.lastGrip;
      const d = G.distanceTo(sh);
      const dR = G.distanceTo(gg.shoulderR.clone().applyQuaternion(gg.torso.quaternion).add(gg.torso.position));
      if (!isFinite(d) || d > 0.535 * gg.scale + 1e-6 || dR > 0.535 * gg.scale + 1e-6) poseOk = false;
      const e = gg.parts.elbowL.position, hnd = gg.parts.handL.position;
      // 팔꿈치 각도(어깨-팔꿈치-손) — 완전히 접히거나(0°) 일직선(180°) 방지
      const u = sh.clone().sub(e), w2 = hnd.clone().sub(e);
      const cosA = u.dot(w2) / ((u.length() * w2.length()) || 1);
      const ang = Math.acos(Math.max(-1, Math.min(1, cosA))) * 180 / Math.PI;
      worstBend = Math.max(worstBend, Math.abs(180 - ang));
      if (ang < 25 || ang > 179) poseOk = false;
    });
    ok(poseOk, 'v1.2 스윙 전 구간 팔 IK 자연스러움 (어깨→손 거리 ≤ 팔 길이, 팔꿈치 각도 25~179°)');
    // 미리보기·플레이 동일 빌더 사용 (같은 buildGolfer 호출)
    const srcScene = fs.readFileSync(path.join(SRC, 'three-scene.js'), 'utf8');
    ok((srcScene.match(/buildGolfer\(/g) || []).length >= 4, 'v1.2 미리보기·플레이 모두 buildGolfer 사용');
    ok(srcScene.indexOf('createPreview') >= 0 && srcScene.indexOf('P.golfer = buildGolfer(c)') >= 0 && srcScene.indexOf('var g = buildGolfer(c)') >= 0, 'v1.2 createPreview 와 setGolferCustom 이 동일 builder 호출');
    const srcApp = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
    ok(srcApp.indexOf('A.scene.setGolferCustom(A.custom)') >= 0 && srcApp.indexOf('A.scene.setGolferCustom(p.custom)') >= 0, 'v1.2 플레이 턴마다 저장된 커스텀을 3D에 적용');
    // 측면 어드레스 배치 공식: 몸은 목표선 오른쪽(+rt)을 향하고 왼쪽 어깨(+X)가 목표(d)를 가리킴
    ok(srcScene.indexOf("S.golfer.root.rotation.y = Math.atan2(rt.x, rt.z)") >= 0, 'v1.2 측면 어드레스 회전 공식');
    ok(srcScene.indexOf("S.golfer.root.userData.stance = 'side-on'") >= 0, 'v1.2 stance=side-on 기록');
  } catch (e) {
    fail++; failures.push('v1.2 3D 모델 테스트 예외: ' + (e && e.stack || e));
    console.log('FAIL: v1.2 3D 모델 테스트 예외', e && e.stack || e);
  }
  domC.window.close();
}

/* ---------- v1.2 앱 jsdom 통합 (가짜 3D 씬 + 가짜 시계) ---------- */
async function runV12AppTest() {
  const htmlSrc = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const domA = new JSDOM(htmlSrc, { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const w = domA.window;
  const doc = w.document;
  const $ = (id) => doc.getElementById(id);
  let fakeNow = 0, timerSeq = 1, timers = [];
  w.setTimeout = function (fn, ms) { const id = timerSeq++; timers.push({ id, at: fakeNow + Math.max(0, Number(ms) || 0), fn }); return id; };
  w.clearTimeout = function (id) { timers = timers.filter(t => t.id !== id); };
  w.setInterval = function () { return 0; }; w.clearInterval = function () {};
  w.requestAnimationFrame = function () { return 1; }; w.cancelAnimationFrame = function () {};
  try { Object.defineProperty(w.performance, 'now', { value: () => fakeNow, configurable: true, writable: true }); }
  catch (e) { w.performance.now = () => fakeNow; }
  const flush = () => new Promise(r => setImmediate(r));
  async function tick(ms) {
    const target = fakeNow + ms;
    for (;;) {
      await flush();
      const due = timers.filter(t => t.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter(t => t !== due);
      fakeNow = Math.max(fakeNow, due.at);
      due.fn(); await flush(); await flush();
    }
    fakeNow = target; await flush();
  }
  const ctxStub = new Proxy({}, { get(t, k) { if (k === 'canvas') return null; if (!(k in t)) t[k] = () => {}; return t[k]; }, set(t, k, v) { t[k] = v; return true; } });
  w.HTMLCanvasElement.prototype.getContext = function () { return ctxStub; };
  const sState = { power: 0, needPower: null, config: null, lastShot: null, aim: 0, phase: 'idle', ballPos: {}, custom: null, customCalls: [] };
  const fakeScene = {
    renderer: { domElement: doc.createElement('canvas') },
    pause() {}, resume() {}, resize() {}, loadHole() {}, setTheme() {}, setFlagOut() {},
    setGolferCustom(c) { sState.custom = JSON.parse(JSON.stringify(c)); sState.customCalls.push(c); },
    setBalls() {}, setActiveBall() {}, setPhase(p) { sState.phase = p; }, placeGolfer() {},
    setAim(a) { sState.aim = a; }, setCharge() {},
    setPower(p, n) { sState.power = p; sState.needPower = n; },
    setShotConfig(c) { sState.config = c; },
    setBallPos(id, x, z) { sState.ballPos[id] = { x, z }; },
    playShot(o) { sState.lastShot = Object.assign({}, o); return new Promise(res => w.setTimeout(res, 60)); },
    project() { return { x: 100, y: 100, visible: true }; },
    dispose() {}
  };
  w.PGScene = { available: true, create: () => fakeScene, createPreview: () => null };
  w.eval(fs.readFileSync(path.join(SRC, 'data.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'engine.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'audio.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'app.js'), 'utf8'));
  await new Promise(res => { if (doc.readyState !== 'loading') res(); else doc.addEventListener('DOMContentLoaded', res); });
  await flush();
  const E = w.PG_ENGINE, App = w.PGApp, S = App.state;
  w.Math.random = () => 0.5;
  const TRACK = { top: 400, bottom: 600, height: 200, y: 400, left: 370, right: 382, width: 12, x: 370 };
  $('pgTrack').getBoundingClientRect = () => TRACK;
  const yForPower = (p) => 600 - p * 200;
  function ptr(el, type, props) {
    const e = new w.Event(type, { bubbles: true, cancelable: true });
    Object.assign(e, { pointerId: 1, clientX: 20, clientY: 20, isPrimary: true }, props || {});
    el.dispatchEvent(e);
    return e;
  }
  function shotHold(ms) { ptr($('shotBtn'), 'pointerdown', {}); fakeNow += ms; ptr($('shotBtn'), 'pointerup', {}); }

  try {
    // ---------- (A) 로비 초급/중급/고급 칩 & 소리 토글 저장/복원 ----------
    ok($('chipSfx').textContent.indexOf('효과음 ON') >= 0 && $('chipBgm').textContent.indexOf('배경음악 ON') >= 0, 'v1.2 기본 효과음·배경음악 ON');
    ok($('chipSfx').classList.contains('active') && $('chipBgm').classList.contains('active'), 'v1.2 소리 토글 active');
    $('chipSfx').dispatchEvent(new w.Event('click', { bubbles: true }));
    eq(S.settings.sfxOn, false, 'v1.2 효과음만 OFF');
    eq(S.settings.bgmOn, true, 'v1.2 배경음악은 그대로 ON (독립 토글)');
    ok($('chipSfx').textContent.indexOf('OFF') >= 0 && $('chipBgm').textContent.indexOf('ON') >= 0, 'v1.2 토글 라벨 갱신');
    let saved = E.loadSettings(w.localStorage);
    eq(saved.sfxOn, false, 'v1.2 효과음 OFF localStorage 저장');
    eq(saved.bgmOn, true, 'v1.2 배경음악 ON localStorage 저장');
    $('chipBgm').dispatchEvent(new w.Event('click', { bubbles: true }));
    eq(S.settings.bgmOn, false, 'v1.2 배경음악도 OFF');
    saved = E.loadSettings(w.localStorage);
    eq(saved.sfxOn, false, 'v1.2 sfxOn 복원 유지'); eq(saved.bgmOn, false, 'v1.2 bgmOn 복원 유지');
    eq(saved.mute, true, 'v1.2 둘 다 끄면 전체 mute');
    $('btnMuteLobby').dispatchEvent(new w.Event('click', { bubbles: true }));
    eq(S.settings.sfxOn, true, 'v1.2 전체 소리 버튼 → 효과음 ON'); eq(S.settings.bgmOn, true, 'v1.2 전체 소리 버튼 → 배경음악 ON');
    eq(E.loadSettings(w.localStorage).mute, false, 'v1.2 전체 소리 켜짐 저장');
    doc.querySelector('#setCourseChips [data-course="C"]').dispatchEvent(new w.Event('click', { bubbles: true }));
    eq(S.settings.course, 'C', 'v1.2 고급 코스 선택');
    ok($('chipHoles18').textContent.indexOf('고급+초급') >= 0, 'v1.2 18홀 라벨 고급+초급 (' + $('chipHoles18').textContent + ')');

    // ---------- (B) 18홀 = 선택 난이도 + 다음 난이도 ----------
    App.dev.setSettings({ course: 'C', holes: 18, season: 'spring', time: 'day' });
    App.dev.startRound({ mode: 'solo' });
    await tick(900);
    eq(S.round.holeList.length, 18, 'v1.2 18홀 라운드 = 18홀');
    eq(S.round.holeList[0].courseKey, 'C', 'v1.2 고급 선택 18홀 첫 9홀 = 고급');
    eq(S.round.holeList[9].courseKey, 'A', 'v1.2 고급 선택 18홀 뒤 9홀 = 초급');
    ok($('holeChip').textContent.indexOf('고급 1홀') >= 0, 'v1.2 HUD 홀 칩 고급 1홀 (' + $('holeChip').textContent + ')');
    ok(S.round.geom.fwHalf < E.buildHole(E.holeDefOf('A', 1)).fwHalf, 'v1.2 고급 페어웨이는 초급보다 좁다');

    // ---------- (C) 내 골퍼 세팅 → 플레이 3D 즉시 100% 동기화 ----------
    const want = { nick: '검증골퍼', gender: 'm', age: 'senior', hat: 'bucket', hatColor: 3, vestColor: 2, pantsColor: 1, sunglasses: false, club: 'gold', ball: 'mint' };
    App.dev.setCustom(want);
    App.dev.setSettings({ course: 'A', holes: 9, season: 'spring', time: 'day' });
    App.dev.startPractice(1);
    await tick(900);
    ok(!!sState.custom, 'v1.2 플레이 3D에 커스텀 적용됨');
    eq(sState.custom.gender, 'm', 'v1.2 플레이 3D 성별 = 남');
    eq(sState.custom.age, 'senior', 'v1.2 플레이 3D 연령 = 어르신');
    eq(sState.custom.hat, 'bucket', 'v1.2 플레이 3D 모자 = 벙거지');
    eq(sState.custom.hatColor, 3, 'v1.2 플레이 3D 모자 색 = 테라코타');
    eq(sState.custom.vestColor, 2, 'v1.2 플레이 3D 상의 색');
    eq(sState.custom.pantsColor, 1, 'v1.2 플레이 3D 하의 색');
    eq(sState.custom.sunglasses, false, 'v1.2 플레이 3D 선글라스 = 벗음');
    eq(sState.custom.club, 'gold', 'v1.2 플레이 3D 클럽 = 골드');
    eq(sState.custom.ball, 'mint', 'v1.2 플레이 3D 공 = 민트');
    eq(S.round.players[0].color.toLowerCase(), '#9be8d2', 'v1.2 공 색상도 민트로 반영');
    ok($('holeChip').textContent.indexOf('초급 1홀') >= 0, 'v1.2 연습 HUD 초급 1홀');
    ok($('shotModeBadge').style.display === 'none', 'v1.2 일반 티샷은 모드 배지 숨김');

    // ---------- (D) 저탄도·런 샷: 티샷 full 파워 ----------
    ptr($('powerGauge'), 'pointerdown', { clientY: yForPower(1.0) });
    ptr($('powerGauge'), 'pointerup', { clientY: yForPower(1.0) });
    shotHold(50);
    await tick(260);
    ok(!!sState.lastShot, 'v1.2 티샷 발사');
    ok(sState.lastShot.apex <= 1.4 + 1e-9, 'v1.2 티샷 최고 높이 ≤1.4m (' + sState.lastShot.apex.toFixed(2) + ')');
    ok(sState.lastShot.carryFrac >= 0.2 && sState.lastShot.carryFrac <= 0.25, 'v1.2 티샷 캐리 20~25% (' + sState.lastShot.carryFrac + ')');
    ok(sState.lastShot.rollMs > sState.lastShot.flightMs, 'v1.2 티샷 굴림 시간 > 비행 시간');
    ok(sState.lastShot.rollBounce > 0 && sState.lastShot.rollBounce <= 0.12, 'v1.2 착지 후 작은 바운스');
    await tick(1500);

    // ---------- (E) 7.1m 어프로치: 초저탄도(≤0.25m) · 배지 컴팩트 2줄 · 금색 존 컵인 ----------
    App.dev.startPractice(1);
    await tick(900);
    App.dev.placeMyBall(5, -54);
    await tick(100);
    const infoE = App.dev.getShotInfo();
    eq(infoE.shotMode, 'approach', 'v1.2 7.1m → 어프로치 모드');
    ok($('shotModeBadge').style.display !== 'none', 'v1.2 어프로치 배지 표시');
    ok($('shotModeBadge').innerHTML.indexOf('<span>') >= 0 && $('shotModeBadge').innerHTML.indexOf('<small>') >= 0, 'v1.2 어프로치 배지 2줄 컴팩트');
    ok($('shotModeBadge').textContent.indexOf('어프로치 모드') >= 0 && $('shotModeBadge').textContent.indexOf('7.1m') >= 0, 'v1.2 배지 문구 유지');
    const needE = infoE.needPower;
    ptr($('powerGauge'), 'pointerdown', { clientY: yForPower(needE + 0.012) });
    ptr($('powerGauge'), 'pointerup', { clientY: yForPower(needE + 0.012) });
    shotHold(50);
    await tick(260);
    ok(!!sState.lastShot, 'v1.2 어프로치 발사');
    ok(sState.lastShot.apex <= 0.25 + 1e-9, 'v1.2 어프로치 최고 높이 ≤0.25m (' + sState.lastShot.apex.toFixed(3) + ')');
    ok(sState.lastShot.carryFrac <= 0.25, 'v1.2 어프로치 캐리 ≤25%');
    const dC = Math.hypot(sState.lastShot.toX - S.round.cup.x, sState.lastShot.toZ - S.round.cup.z);
    ok(dC <= 0.72, 'v1.2 어프로치 금색 존 → 컵 안착 (' + dC.toFixed(3) + 'm)');
    await tick(500);
    eq(S.round.players[0].holedOut, true, 'v1.2 어프로치 컵인 성공');
    await tick(2000);
    App.dev.closeSheet('sheetHole');

    // ---------- (F) × 닫기 버튼 · 배경 탭 닫기 ----------
    App.dev.startPractice(1);
    await tick(900);
    // 스코어카드: 배경 탭 닫힘
    App.dev.openSheetById('sheetScorecard');
    ok($('sheetScorecard').classList.contains('open'), 'v1.2 스코어카드 시트 열림');
    $('sheetScorecard').dispatchEvent(new w.Event('click', { bubbles: true }));   // target = sheet
    ok(!$('sheetScorecard').classList.contains('open'), 'v1.2 스코어카드 배경 탭 → 닫힘');
    // 일시정지: × 버튼 닫힘
    App.dev.openSheetById('sheetPause');
    const closeBtn = doc.querySelector('#sheetPause [data-close-sheet="sheetPause"]');
    ok(!!closeBtn, 'v1.2 일시정지 × 버튼 존재');
    closeBtn.dispatchEvent(new w.Event('click', { bubbles: true }));
    ok(!$('sheetPause').classList.contains('open'), 'v1.2 일시정지 × 버튼 → 닫힘');
    // OB 필수 선택 중: × / 배경 모두 무시
    S.round.canShoot = false; S.round.turnId = 'me';
    App.dev.openSheetById('sheetOb');
    $('sheetOb').dispatchEvent(new w.Event('click', { bubbles: true }));
    ok($('sheetOb').classList.contains('open'), 'v1.2 필수 OB 시트는 배경 탭으로 안 닫힘');
    const obClose = doc.querySelector('#sheetOb [data-close-sheet="sheetOb"]');
    obClose.dispatchEvent(new w.Event('click', { bubbles: true }));
    ok($('sheetOb').classList.contains('open'), 'v1.2 필수 OB 시트는 × 로도 안 닫힘');
    S.round.canShoot = true;
    obClose.dispatchEvent(new w.Event('click', { bubbles: true }));
    ok(!$('sheetOb').classList.contains('open'), 'v1.2 OB 선택 후에는 × 로 닫힘');
    // 홀 완료 시트는 배경 탭으로 안 닫힘
    App.dev.openSheetById('sheetHole');
    $('sheetHole').dispatchEvent(new w.Event('click', { bubbles: true }));
    ok($('sheetHole').classList.contains('open'), 'v1.2 홀 완료 시트는 배경 탭으로 안 닫힘');
    App.dev.closeSheet('sheetHole');

    // ---------- (G) 경사·지형지물 디테일 코스별 차이 (실제 씬 아님 → 소스/스펙 확인) ----------
    const srcScene = fs.readFileSync(path.join(SRC, 'three-scene.js'), 'utf8');
    ok(srcScene.indexOf("courseLevel === 1") >= 0 && srcScene.indexOf('꽃밭') >= 0 && srcScene.indexOf('addBench') >= 0, 'v1.2 초급 디테일: 꽃밭·나무 벤치');
    ok(srcScene.indexOf('나무 울타리') >= 0 && srcScene.indexOf('파라솔 휴식터') >= 0 && srcScene.indexOf('TorusGeometry(b.r * 1.26') >= 0, 'v1.2 중급 디테일: 둔덕·벙커 립·울타리·휴식터');
    ok(srcScene.indexOf('DodecahedronGeometry') >= 0 && srcScene.indexOf('해저드 연못') >= 0 && srcScene.indexOf('도그레그 코너 표지판') >= 0 && srcScene.indexOf('reedMat') >= 0, 'v1.2 고급 디테일: 2단 언듈레이션·연못·갈대/바위·도그레그 표지');
    ok((srcScene.match(/register\(/g) || []).length >= 7, 'v1.2 새 지형지물 전부 카메라 장애물 레지스트리 등록');
  } catch (e) {
    fail++; failures.push('v1.2 앱 jsdom 예외: ' + (e && e.stack || e));
    console.log('FAIL: v1.2 앱 jsdom 예외', e && e.stack || e);
  }
  domA.window.close();
}


/* ============================================================
   16. v2.0 슈퍼크루 에디션 — 타이밍 샷 · DRAW/FADE 커브 · 장비 강화 · 투어/보상
   ============================================================ */
{
  // 데이터
  eq(D.VERSION, '2.1.1', 'v2.1.1 데이터 버전 2.1.1');
  eq(D.TOURS.length, 3, 'v2.0 투어 3단계');
  eq(D.TOURS.map(t => t.key).join(','), 'A,B,C', 'v2.0 투어 키 초급·중급·고급');
  eq(D.TOURS.map(t => t.course).join(','), '초급 코스,중급 코스,고급 코스', 'v2.0 투어 코스명');
  ok(D.TOURS.every(t => t.goal >= 3 && t.name.indexOf('투어') === 0), 'v2.0 투어 트로피 목표·이름');
  eq(D.GEAR_CLUBS.length, 4, 'v2.0 클럽 4종');
  eq(D.GEAR_BALLS.length, 4, 'v2.0 공 4종');
  eq(D.GEAR_CLUBS.map(c => c.name).join(','), '클래식 퍼시몬,입문 우드,카본 투어,골드 티타늄', 'v2.0 파크골프 전용 클럽 4종 이름');
  eq(D.GEAR_BALLS.map(b => b.name).join(','), '화이트 솔리드,에메랄드 우레탄,골드 펄,핑크 투어', 'v2.0 공 4종 이름');
  eq(D.GEAR_STATS.map(s => s.label).join(','), '파워,정확도,직진성,굴림', 'v2.0 장비 스탯 4종(파워·정확도·직진성·굴림)');
  ok(D.GEAR_CLUBS.concat(D.GEAR_BALLS).every(it => ['power','accuracy','straight','roll'].every(k => it.stats[k] >= 40 && it.stats[k] <= 100)), 'v2.0 장비 기본 스탯 40~100');
  ok(D.CLUBS.map(c => c.id).join(',') === 'classic,emerald,gold,carbon' && D.BALL_COLORS.length === 6, 'v2.0 기존 꾸미기 클럽 id·공 색 6종 유지');

  // 타이밍 바늘 · 판정
  eq(E.TIMING_PERIOD_MS, 1600, 'v2.0 타이밍 주기 1600ms');
  near(E.timingNeedle(0), 0.5, 1e-9, '타이밍 바늘 시작 = 중앙 0.5');
  near(E.timingNeedle(400), 1.0, 1e-9, '타이밍 바늘 400ms = 오른쪽 끝 1.0');
  near(E.timingNeedle(800), 0.5, 1e-9, '타이밍 바늘 800ms = 중앙 0.5');
  near(E.timingNeedle(1200), 0.0, 1e-9, '타이밍 바늘 1200ms = 왼쪽 끝 0.0');
  near(E.timingNeedle(1600), 0.5, 1e-9, '타이밍 바늘 1600ms = 중앙 복귀');
  near(E.timingNeedle(250), E.timingNeedle(550), 1e-9, '타이밍 바늘 오른쪽 상승·하강 대칭(250ms·550ms)');
  near(E.timingNeedle(1000), E.timingNeedle(1400), 1e-9, '타이밍 바늘 왼쪽 하강·상승 대칭(1000ms·1400ms)');
  ok(E.timingNeedle(1000) < 0.5 && E.timingNeedle(1400) < 0.5, '타이밍 바늘 왼쪽 구간은 0.5 미만');
  eq(E.judgeTiming(0.5, 1).grade, 'perfect', '판정: 중앙 = PERFECT');
  eq(E.judgeTiming(0.5, 1).label, 'PERFECT!', '판정 배지 PERFECT!');
  eq(E.judgeTiming(0.58, 1).grade, 'nice', '판정: +0.08 = NICE');
  eq(E.judgeTiming(0.58, 1).label, 'NICE!', '판정 배지 NICE!');
  eq(E.judgeTiming(0.67, 1).grade, 'good', '판정: +0.17 = GOOD');
  eq(E.judgeTiming(0.67, 1).label, 'GOOD!', '판정 배지 GOOD!');
  eq(E.judgeTiming(0.2, 1).grade, 'miss', '판정: 끝 = MISS');
  near(E.judgeTiming(0.5, 1).offset, 0, 1e-9, '판정 오프셋 = |needle-0.5|');
  ok(E.judgeTiming(0.5, 1).errMax < E.judgeTiming(0.58, 1).errMax && E.judgeTiming(0.58, 1).errMax < E.judgeTiming(0.67, 1).errMax && E.judgeTiming(0.67, 1).errMax < E.judgeTiming(0.2, 1).errMax, '판정별 최대 오차: PERFECT < NICE < GOOD < MISS');
  eq(E.judgeTiming(0.562, 1).grade, 'nice', '기본 정확도: 0.562 = NICE');
  eq(E.judgeTiming(0.562, 1.5).grade, 'perfect', '정확도 보너스 1.5배 → PERFECT 존 확장');
  eq(E.judgeTiming(0.562, 1.5).errMax, E.TIMING_ERR_DEG.perfect, '확장된 PERFECT도 오차 등급은 PERFECT');

  // evaluateShot 타이밍/장비 반영
  const baseEv = { power: 0.6, needPower: 0.6, maxDist: 105, exp: 1.6 };
  const evP = E.evaluateShot(Object.assign({}, baseEv, { rng: () => 1, grade: 'perfect' }));
  const evN = E.evaluateShot(Object.assign({}, baseEv, { rng: () => 1, grade: 'nice' }));
  const evG = E.evaluateShot(Object.assign({}, baseEv, { rng: () => 1, grade: 'good' }));
  const evM = E.evaluateShot(Object.assign({}, baseEv, { rng: () => 1, grade: 'miss' }));
  ok(evP.perfect === true && evP.timingGrade === 'perfect', '금색 존 + PERFECT 판정');
  ok(Math.abs(evP.errorDeg) < Math.abs(evN.errorDeg) && Math.abs(evN.errorDeg) < Math.abs(evG.errorDeg) && Math.abs(evG.errorDeg) < Math.abs(evM.errorDeg), '타이밍 등급이 낮을수록 편차 각도 증가');
  const evNoGrade = E.evaluateShot(Object.assign({}, baseEv, { rng: () => 1 }));
  ok(evNoGrade.timingGrade === null && Math.abs(evNoGrade.errorDeg) < Math.abs(evP.errorDeg), '등급 미지정(기존 호환): 기존 편차 그대로');
  const evMul = E.evaluateShot(Object.assign({}, baseEv, { rng: () => 1, grade: 'miss', errorMul: 0.6 }));
  ok(Math.abs(evMul.errorDeg) < Math.abs(evM.errorDeg), '직진성 보너스(errorMul) → 타이밍 편차 감소');
  const evShort = E.evaluateShot(Object.assign({}, baseEv, { rng: () => 1, grade: 'miss', shortGame: true }));
  ok(Math.abs(evShort.errorDeg) < Math.abs(evM.errorDeg) * 0.5, '숏게임 타이밍 편차는 완만(×0.25)');
  const evSweet = E.evaluateShot({ power: 0.6, needPower: 0.57, maxDist: 105, exp: 1.6, rng: () => 1, sweetBand: 0.035 * 1.5 });
  ok(evSweet.perfect === true && evSweet.sweetBand > E.SWEET_BAND, '장비 정확도 sweetBand → 금색 존 판정 확장');
  const evR = E.evaluateShot(Object.assign({}, baseEv, { rng: () => 0.5, grade: 'miss' }));
  near(evR.timingErrorDeg, 0, 1e-9, 'rng 0.5 → 타이밍 오차 0(재현 테스트 호환)');

  // DRAW / FADE 커브
  near(E.curveLateral(0, 50, false), 0, 1e-9, '커브 0 = 직진');
  ok(E.curveLateral(1, 50, false) > 3 && E.curveLateral(-1, 50, false) < -3, '커브 ±1: 일반 샷 좌우 ±3m 이상');
  ok(Math.abs(E.curveLateral(1, 50, true)) < Math.abs(E.curveLateral(1, 50, false)) * 0.5, '숏게임은 커브 영향 작음');
  eq(E.curveLabel(0), '직진', '커브 라벨 직진');
  eq(E.curveLabel(-0.6), 'DRAW 60%', '커브 라벨 DRAW 60%');
  eq(E.curveLabel(0.45), 'FADE 45%', '커브 라벨 FADE 45%');
  const gC = E.buildHole({ no: 1, par: 3, len: 49, bend: 0, elev: 0.4 });
  const ep0 = E.shotEndpoint(gC, { fromX: 0, fromZ: -0.2, aim: 0, dist: 55, errorDeg: 0, lie: 'tee', shortGame: false });
  const epF = E.shotEndpoint(gC, { fromX: 0, fromZ: -0.2, aim: 0, dist: 55, errorDeg: 0, lie: 'tee', shortGame: false, curve: 0.8 });
  const epD = E.shotEndpoint(gC, { fromX: 0, fromZ: -0.2, aim: 0, dist: 55, errorDeg: 0, lie: 'tee', shortGame: false, curve: -0.8 });
  ok(epF.toX - ep0.toX > 2.0, 'FADE(+curve) → 오른쪽(+x) 횡이동');
  ok(epD.toX - ep0.toX < -2.0, 'DRAW(-curve) → 왼쪽(-x) 횡이동');
  near((epF.toX - ep0.toX) + (epD.toX - ep0.toX), 0, 1e-6, 'DRAW·FADE 대칭');
  near((epF.toX - ep0.toX), E.curveLateral(0.8, 55, false), 1e-6, '커브 횡이동 = curveLateral 공식');
  eq(epF.curve, 0.8, 'shotEndpoint 결과에 curve 포함');
  const trC = E.shotTrajectory(gC, { fromX: 0, fromZ: -0.2, aim: 0, dist: 55, errorDeg: 0, lie: 'tee', shortGame: false, curve: 0.8 });
  near(trC.toX, epF.toX, 1e-9, 'shotTrajectory 최종점에 커브 반영');
  ok(trC.curve === 0.8 && Math.abs(trC.carryX - (0 + (trC.toX - 0) * trC.carryFrac)) < 1e-9, 'shotTrajectory 캐리 지점도 커브 반영');
  // 굴림 보너스
  const tr0 = E.shotTrajectory(gC, { fromX: 0, fromZ: -0.2, aim: 0, dist: 55, errorDeg: 0, lie: 'tee', shortGame: false });
  const trR = E.shotTrajectory(gC, { fromX: 0, fromZ: -0.2, aim: 0, dist: 55, errorDeg: 0, lie: 'tee', shortGame: false, gear: { rollBonus: 0.05 } });
  ok(trR.carryFrac < tr0.carryFrac && trR.carryFrac >= 0.2, '장비 굴림 보너스 → 캐리 비율 감소·런 증가 (' + trR.carryFrac.toFixed(4) + ')');
  near(tr0.carryFrac, E.CARRY_FRAC.full, 1e-9, '기본 장비(Lv.1) 캐리 22% 그대로');
  const pfHi = E.shotFlightProfile('fairway', false, 60, 1); ok(pfHi.carryFrac >= 0.2, '굴림 보너스 과다 입력도 캐리 20% 이상 유지');

  // 장비 컬렉션 · 레벨업
  const dg = E.defaultGear();
  eq(dg.coins, 300, '기본 코인 300');
  eq(Object.keys(dg.levels).length, 8, '장비 8종 Lv.1 보유');
  ok(Object.keys(dg.levels).every(k => dg.levels[k] === 1), '초기 장비 전부 Lv.1');
  eq(dg.equipClub, 'classic', '기본 장착 클럽 classic');
  eq(dg.equipBall, 'white', '기본 장착 공 white');
  const gBad = E.sanitizeGear({ coins: -50, levels: { 'club:gold': 99, 'ball:white': 0 }, cards: { 'club:gold': -3 }, equipClub: 'laser', equipBall: 'rainbow', bag: 500, boxes: -2 });
  ok(gBad.coins === 0 && gBad.levels['club:gold'] === 5 && gBad.levels['ball:white'] === 1 && gBad.cards['club:gold'] === 0 && gBad.equipClub === 'classic' && gBad.equipBall === 'white' && gBad.bag === 99 && gBad.boxes === 0, 'gear sanitize: 범위·잘못된 값 보정');
  const gLs = win.localStorage; gLs.removeItem('pgame_gear_v1');
  eq(E.loadGear(gLs).coins, 300, '저장본 없으면 기본 gear');
  const gSaved = E.saveGear(gLs, { coins: 777, levels: { 'club:gold': 3 }, cards: { 'club:gold': 2 }, equipClub: 'gold', equipBall: 'pink' });
  const gLoaded = E.loadGear(gLs);
  ok(gLoaded.coins === 777 && gLoaded.levels['club:gold'] === 3 && gLoaded.cards['club:gold'] === 2 && gLoaded.equipClub === 'gold' && gLoaded.equipBall === 'pink', 'gear localStorage 저장·복원');
  ok(gSaved.levels['club:emerald'] === 1 && gLoaded.levels['ball:white'] === 1, '저장 시 빠진 장비는 Lv.1 기본값');
  const st1 = E.gearItemAt('club:gold', 1), st5 = E.gearItemAt('club:gold', 5);
  eq(st1.stats.power, 82, '골드 티타늄 Lv.1 파워 82');
  ok(st5.stats.power > st1.stats.power && st5.stats.accuracy > st1.stats.accuracy && st5.stats.straight > st1.stats.straight && st5.stats.roll > st1.stats.roll && st5.stats.power <= 100, 'Lv.5 스탯 상승·100 상한');
  eq(E.gearItemAt('ball:emerald', 1), null, '없는 장비 키 null');
  const c1 = E.gearUpgradeCost('club:gold', 1), c4 = E.gearUpgradeCost('club:gold', 4);
  ok(c1.coins === 60 && c1.cards === 1 && c4.coins === 240 && c4.cards === 4 && E.gearUpgradeCost('club:gold', 5) === null, '강화 비용: Lv.1→2 60코인·1장 … Lv.4→5 240코인·4장 · Lv.5 최대');
  const gbDef = E.gearBonuses(dg);
  ok(gbDef.maxDistMul === 1 && gbDef.sweetBandMul === 1 && gbDef.errorMul === 1 && gbDef.rollBonus === 0 && gbDef.sweetBand === E.SWEET_BAND, 'Lv.1 기본 장비: 물리 보너스 0(기존 105m·±3.5% 유지)');
  // 실패 케이스
  eq(E.upgradeGear(dg, 'club:gold').reason, 'cards', '카드 없으면 강화 불가(cards)');
  const gCoins = E.sanitizeGear(Object.assign({}, dg, { coins: 10, cards: { 'club:gold': 1 } }));
  eq(E.upgradeGear(gCoins, 'club:gold').reason, 'coins', '코인 부족(coins)');
  const gMax = E.sanitizeGear(Object.assign({}, dg, { coins: 9999, levels: { 'club:gold': 5 }, cards: { 'club:gold': 9 } }));
  eq(E.upgradeGear(gMax, 'club:gold').reason, 'max', 'Lv.5 최대 레벨');
  // 성공 케이스
  const gUp = E.sanitizeGear(Object.assign({}, dg, { coins: 500, cards: { 'club:gold': 3, 'ball:pink': 1 }, equipClub: 'gold' }));
  const upR = E.upgradeGear(gUp, 'club:gold');
  ok(upR.ok === true && upR.fromLv === 1 && upR.toLv === 2 && upR.gear.levels['club:gold'] === 2 && upR.gear.cards['club:gold'] === 2 && upR.gear.coins === 440, '골드 티타늄 강화: Lv.1→2 · 카드 1장·코인 60 소모');
  ok(upR.deltas.power > 0 && upR.deltas.accuracy > 0 && upR.deltas.straight > 0 && upR.deltas.roll > 0 && upR.after.power === upR.before.power + upR.deltas.power, '강화 Δ: 파워·정확도·직진성·굴림 +Δ 표시');
  const gbUp = E.gearBonuses(upR.gear);
  ok(gbUp.maxDistMul > 1 && gbUp.sweetBandMul > 1 && gbUp.errorMul < 1 && gbUp.rollBonus > 0 && gbUp.clubKey === 'club:gold', '강화 장착 장비 → 파워·정확도·직진성·굴림 보너스 발생');
  near(gbUp.maxDistMul, 1 + 0.25 * 0.82 * 0.10, 1e-9, 'Lv.2 파워 보너스 = (1/4)×0.82×10%');
  ok(gbUp.sweetBand === E.SWEET_BAND * gbUp.sweetBandMul, 'sweetBand = ±3.5% × 정확도 배율');
  const gMaxB = E.sanitizeGear(Object.assign({}, dg, { levels: { 'club:gold': 5, 'ball:gold': 5 }, equipClub: 'gold', equipBall: 'gold' }));
  const gbMax = E.gearBonuses(gMaxB);
  ok(gbMax.maxDistMul <= 1.16 && gbMax.sweetBandMul <= 2.0 && gbMax.errorMul >= 0.6 && gbMax.rollBonus <= 0.06, 'Lv.5 최대 강화 보너스 상한(파워 +≤16%·굴림 ≤6%·직진성 ≥0.6)');
  const gBallPink = E.sanitizeGear(Object.assign({}, dg, { levels: { 'ball:pink': 3 }, equipBall: 'pink' }));
  const gbPink = E.gearBonuses(gBallPink);
  ok(gbPink.sweetBandMul > 1 && gbPink.ballKey === 'ball:pink', '공만 강화해도 정확도 보너스 반영');

  // 라운딩 보상 · 보상 가방 · 투어
  const r1 = E.awardRoundRewards(dg, { mode: 'tournament', rank: 1, courseKey: 'B', rng: E.makeRng(11) });
  ok(r1.ok && r1.gain.coins === 225 && r1.gain.trophies === 3 && r1.gain.courseKey === 'B' && r1.gain.bagGain === 90, '대회 1위 보상: 코인 225 + 트로피 3 + 보상가방 +90%');
  eq(r1.gain.cards.reduce((s, c) => s + c.count, 0), 3, '대회 1위 카드 3장(랜덤 클럽/공)');
  ok(r1.gain.cards.every(c => c.key.indexOf('club:') === 0 || c.key.indexOf('ball:') === 0) && r1.gear.cards[r1.gain.cards[0].key] >= 1, '획득 카드가 gear.cards에 반영');
  eq(r1.gear.trophies.B, 3, '트로피가 투어(코스)별 누적');
  eq(r1.gear.coins, 300 + 225, '보상 코인 누적');
  const r4 = E.awardRoundRewards(dg, { mode: 'group', rank: 4, courseKey: 'A', rng: E.makeRng(3) });
  ok(r4.gain.trophies === 0 && r4.gain.coins === 70 && r4.gain.bagGain === 40, '4위: 트로피 0 · 코인 70 · 가방 +40%');
  eq(r4.gain.cards.reduce((s, c) => s + c.count, 0), 1, '4위 카드 1장');
  const gBag = E.sanitizeGear(Object.assign({}, dg, { bag: 70 }));
  const rBox = E.awardRoundRewards(gBag, { mode: 'group', rank: 1, courseKey: 'A', rng: E.makeRng(5) });
  ok(rBox.gain.boxesReady === 1 && rBox.gear.boxes === 1 && rBox.gear.bag === 50 && rBox.gain.bagGain === 80, '가방 100% 돌파 → 보상 상자 1개 완성 + 잔여 50%');
  eq(E.awardRoundRewards(dg, { mode: 'tournament', rank: 2, courseKey: 'C', rng: E.makeRng(9) }).gain.trophies, 2, '2위 트로피 2');
  eq(E.awardRoundRewards(dg, { mode: 'tournament', rank: 3, courseKey: 'C', rng: E.makeRng(9) }).gain.trophies, 1, '3위 트로피 1');
  eq(E.openRewardBox(dg, E.makeRng(1)).ok, false, '보상 상자 없으면 개봉 불가');
  const gBox1 = E.sanitizeGear(Object.assign({}, dg, { boxes: 2 }));
  const ob = E.openRewardBox(gBox1, E.makeRng(7));
  ok(ob.ok && ob.reward.coins >= 150 && ob.reward.coins <= 250 && ob.reward.coins % 25 === 0 && ob.gear.boxes === 1 && ob.gear.openedBoxes === 1, '보상 상자 개봉: 코인 150~250 · 상자 1개 소모');
  ok(ob.reward.cards.reduce((s, c) => s + c.count, 0) >= 3 && ob.reward.cards.reduce((s, c) => s + c.count, 0) <= 4, '보상 상자 카드 3~4장');
  ok(ob.reward.cards.every(c => c.count >= 1 && c.name) && ob.gear.coins === gBox1.coins + ob.reward.coins, '개봉 카드·코인 합산 정확');
  const ts0 = E.tourStatus(dg);
  ok(ts0.length === 3 && ts0[0].pct === 0 && ts0[0].complete === false && ts0[0].goal === 3, '투어 현황: 3개·초기 0%');
  const ts1 = E.tourStatus(E.sanitizeGear(Object.assign({}, dg, { trophies: { A: 3, B: 2, C: 7 } })));
  ok(ts1[0].complete && ts1[0].pct === 100 && !ts1[1].complete && ts1[1].pct === 40 && ts1[2].complete, '투어 진행도·완주 판정');
  ok(ts1.every(t => t.bag === 0 && t.boxes === 0), '투어 현황에 보상 가방·상자 수 반영');

  // v2.0 3D·필드 소스
  const sc = fs.readFileSync(path.join(SRC, 'three-scene.js'), 'utf8');
  ok(sc.indexOf("name = 'putt-grid'") >= 0 && sc.indexOf('pdot') >= 0 && sc.indexOf('setPuttingMode') >= 0, 'v2.0 퍼팅 그리드(격자+흐르는 점) 3D 구현');
  ok(sc.indexOf('rimLight') >= 0 && sc.indexOf('trailGlow') >= 0 && sc.indexOf('hairHi') >= 0 && sc.indexOf('contactShadow: 3') >= 0, 'v2.0 3D 고도화: 림라이트·트레일 글로우·헤어 하이라이트·3겹 그림자');
  ok(sc.indexOf('teeMat3d') >= 0 && sc.indexOf('flagWave') >= 0 && sc.indexOf('cloudDrift') >= 0 && sc.indexOf('tmaBase') < 0 && sc.indexOf('TorusGeometry(0.085, 0.012') >= 0, 'v2.0 필드: 입체 티샷 매트·깃발 물결·구름 흐름');
}

/* ---------- v2.0 앱 jsdom 통합 (가짜 3D 씬 + 가짜 시계) ---------- */
async function runV20AppTest() {
  const htmlSrc = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const domA = new JSDOM(htmlSrc, { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const w = domA.window;
  const doc = w.document;
  const $ = (id) => doc.getElementById(id);
  let fakeNow = 0, timerSeq = 1, timers = [];
  w.setTimeout = function (fn, ms) { const id = timerSeq++; timers.push({ id, at: fakeNow + Math.max(0, Number(ms) || 0), fn }); return id; };
  w.clearTimeout = function (id) { timers = timers.filter(t => t.id !== id); };
  w.setInterval = function () { return 0; };
  w.clearInterval = function () {};
  w.requestAnimationFrame = function () { return 1; };
  w.cancelAnimationFrame = function () {};
  try { Object.defineProperty(w.performance, 'now', { value: () => fakeNow, configurable: true, writable: true }); }
  catch (e) { w.performance.now = () => fakeNow; }
  const flush = () => new Promise(r => setImmediate(r));
  async function tick(ms) {
    const target = fakeNow + ms;
    for (;;) {
      await flush();
      const due = timers.filter(t => t.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter(t => t !== due);
      fakeNow = Math.max(fakeNow, due.at);
      due.fn();
      await flush(); await flush();
    }
    fakeNow = target;
    await flush();
  }
  const gradientStub = { addColorStop() {} };
  const ctxBase = { measureText: () => ({ width: 10 }), createLinearGradient: () => gradientStub, createRadialGradient: () => gradientStub, createPattern: () => null };
  const ctxStub = new Proxy(ctxBase, { get(t, k) { if (k === 'canvas') return null; if (k in t) return t[k]; if (!(k in t)) t[k] = () => {}; return t[k]; }, set(t, k, v) { t[k] = v; return true; } });
  w.HTMLCanvasElement.prototype.getContext = function () { return ctxStub; };
  const sState = { power: 0, needPower: null, config: null, lastShot: null, aim: 0, phase: 'idle', ballPos: {}, custom: null, putting: false, calls: [] };
  const fakeScene = {
    renderer: { domElement: doc.createElement('canvas') },
    pause() {}, resume() {}, resize() {}, loadHole() {}, setTheme() {}, setFlagOut(out) { sState.sceneFlagOut = out; },
    setGolferCustom(c) { sState.custom = JSON.parse(JSON.stringify(c)); },
    setBalls() {}, setActiveBall() {}, setPhase(p) { sState.phase = p; }, placeGolfer() {},
    setAim(a) { sState.aim = a; }, setCharge() {},
    setPower(p, n) { sState.power = p; sState.needPower = n; },
    setShotConfig(c) { sState.config = c; },
    setBallPos(id, x, z) { sState.ballPos[id] = { x, z }; },
    setPuttingMode(on) { sState.putting = !!on; sState.calls.push('putting:' + !!on); },
    playShot(o) { sState.lastShot = Object.assign({}, o); return new Promise(res => w.setTimeout(res, 60)); },
    project() { return { x: 100, y: 100, visible: true }; },
    dispose() {}
  };
  w.PGScene = { available: true, create: () => fakeScene, createPreview: () => null };
  w.eval(fs.readFileSync(path.join(SRC, 'data.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'engine.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'app.js'), 'utf8'));
  await new Promise(res => { if (doc.readyState !== 'loading') res(); else doc.addEventListener('DOMContentLoaded', res); });
  await flush();
  const E2 = w.PG_ENGINE, App = w.PGApp, S = App.state;
  w.Math.random = () => 0.5;
  const TRACK = { top: 400, bottom: 600, height: 200, y: 400, left: 370, right: 382, width: 12, x: 370 };
  $('pgTrack').getBoundingClientRect = () => TRACK;
  const yForPower = (p) => 600 - p * 200;
  function ptr(el, type, props) {
    const e = new w.Event(type, { bubbles: true, cancelable: true });
    Object.assign(e, { pointerId: 1, clientX: 20, clientY: 20, isPrimary: true }, props || {});
    el.dispatchEvent(e);
    return e;
  }
  function shotHold(ms) { ptr($('shotBtn'), 'pointerdown', {}); fakeNow += ms; ptr($('shotBtn'), 'pointerup', {}); }
  try {
    // (A) 로비 투어 캐러셀 + 4인 크루 파티
    ok(doc.querySelectorAll('#tourCarousel .tour-card').length === 3, 'v2.0 로비 투어 카드 3장');
    ok(doc.querySelectorAll('#tourCarousel [data-tour-play]').length === 3 && doc.querySelectorAll('#tourCarousel [data-crew-party]').length === 3, 'v2.0 투어 도전·4인 크루 파티 버튼');
    ok($('lobbyCoins').textContent.indexOf('300') >= 0, 'v2.0 로비 코인 표시');
    doc.querySelector('.tour-card [data-crew-party]').click();
    await tick(900);
    ok(S.round && S.round.mode === 'group' && S.round.players.length === 4 && S.round.courseKey === 'A' && S.round.crewParty === true, 'v2.0 4인 크루 파티 원탭 → 초급 4인 라운딩');
    ok(doc.querySelectorAll('#rankChipList li').length === 4 && !!doc.querySelector('#rankChipList .rc-no.r1') && !!doc.querySelector('#rankChipList .rc-no.r3'), 'v2.0 4인 순위 칩 금·은·동 배지');
    ok($('holeChip').textContent.indexOf('PAR 3') >= 0 && $('holeChip').textContent.indexOf('49m') >= 0, 'v2.0 홀 정보 칩 유지');
    S.round = null; App.showScreen('lobby'); await tick(50);

    // (B) 보상 가방 개봉
    App.dev.boxAdd(1);
    ok(!!doc.querySelector('#tourCarousel [data-box-open]'), 'v2.0 가방 완성 시 로비 카드에 열기 버튼');
    doc.querySelector('#tourCarousel [data-box-open]').click();
    await tick(30);
    ok($('sheetBox').classList.contains('open') && $('boxStage') && $('boxStage').classList.contains('shake'), 'v2.0 보상 가방 개봉 연출 시작');
    await tick(900);
    const boxCards = Array.from(doc.querySelectorAll('#boxBody .box-card .bc-n')).map(x => parseInt(x.textContent.replace(/[^0-9]/g, ''), 10));
    ok(!!doc.querySelector('#boxStage.reveal') && boxCards.length >= 1 && boxCards.reduce((a, b) => a + b, 0) >= 3, 'v2.0 가방 개봉 → 카드 3~4장·코인 획득');
    ok(S.gear.coins > 300 && S.gear.boxes === 0 && $('boxBody').textContent.indexOf('코인') >= 0, 'v2.0 개봉 보상 반영');
    $('boxOkBtn').click(); await tick(20);

    // (C) 장비 래커룸: 탭·강화 모달·장착 3D 동기화
    App.showScreen('customize'); await tick(60);
    ok(doc.querySelectorAll('#gearGrid .gear-card').length === 4 && doc.querySelector('#gearGrid .gc-name').textContent === '클래식 퍼시몬', 'v2.0 장비 래커룸 클럽 4종 표시');
    doc.querySelector('#gearTabs [data-geartab="ball"]').click(); await tick(20);
    ok(doc.querySelectorAll('#gearGrid .gear-card').length === 4 && Array.from(doc.querySelectorAll('#gearGrid .gc-name')).map(x => x.textContent).join(',') === '화이트 솔리드,에메랄드 우레탄,골드 펄,핑크 투어', 'v2.0 장비 래커룸 공 4종 표시');
    doc.querySelector('#gearTabs [data-geartab="club"]').click(); await tick(20);
    App.dev.grant(500, { 'club:gold': 3 });
    const upCoins0 = S.gear.coins, upCards0 = S.gear.cards['club:gold'];
    doc.querySelector('#gearGrid [data-gear-up="club:gold"]').click();
    await tick(150);
    ok($('sheetUpgrade').classList.contains('open') && $('upBody').textContent.indexOf('골드 티타늄') >= 0 && $('upBody').textContent.indexOf('Lv.1') >= 0 && $('upBody').textContent.indexOf('Lv.2') >= 0, 'v2.0 강화 모달 Lv.1 » Lv.2');
    ok(Array.from(doc.querySelectorAll('#upBody .gs-fill')).map(x => x.style.width).join(',') === '84%,60%,68%,69%' && Array.from(doc.querySelectorAll('#upBody .gs-delta')).every(x => x.textContent.indexOf('+') === 0), 'v2.0 강화 모달 스탯 상승 바 + Δ');
    ok(S.gear.levels['club:gold'] === 2 && S.gear.cards['club:gold'] === upCards0 - 1 && S.gear.coins === upCoins0 - 60, 'v2.0 강화 저장: Lv.2·카드 1장·코인 60 소모');
    $('upOkBtn').click(); await tick(20);
    doc.querySelector('#gearGrid [data-gear-equip="club:gold"]').click(); await tick(20);
    doc.querySelector('#gearTabs [data-geartab="ball"]').click(); await tick(20);
    doc.querySelector('#gearGrid [data-gear-equip="ball:gold"]').click(); await tick(20);
    ok(S.custom.club === 'gold' && S.custom.ball === 'gold', 'v2.0 장비 장착 → 내 골퍼 클럽·공 변경');
    ok(E2.customizeColors(S.custom).ball.toLowerCase() === '#ffd34d' && E2.golferModelSpec(S.custom).ballColor === '#ffd34d', 'v2.0 선택한 공 색상(gold #ffd34d)이 3D 모델 스펙에 반영');
    const gspec = E2.golferModelSpec(S.custom);
    ok(gspec.clubHead === '#d4af37' && gspec.ballId === 'gold' && JSON.parse(w.localStorage.getItem('pgame_gear_v1')).equipClub === 'gold', 'v2.0 골드 클럽 헤드·공·장착 저장 동기화');

    // (D) 타이밍 샷 · DRAW/FADE 커브 · 판정 팝업
    App.dev.startPractice(1);
    await tick(900);
    App.dev.setTimingOverride(0.5);
    const i0 = App.dev.getShotInfo();
    ok(i0.turnId === 'me' && i0.maxDist > 105 && i0.maxDist < 110, 'v2.0 강화 장비 파워 → 최대 비거리 105m 초과 (' + i0.maxDist.toFixed(2) + ')');
    ok($('timingBar').textContent.indexOf('PERFECT') >= 0 && $('timingBar').textContent.indexOf('MISS') >= 0 && !!$('timingNeedle'), 'v2.0 타이밍 바·바늘 존재');
    ok($('curveDraw') && $('curveFade') && $('curveLabel').textContent === '직진', 'v2.0 DRAW/FADE 커브 칩 초기 직진');
    App.dev.setCurve(0.8);
    ok(S.round.curve === 0.8 && $('curveLabel').textContent === 'FADE 80%' && $('curveFade').classList.contains('on'), 'v2.0 FADE 커브 80% UI 반영');
    App.dev.setCurve(-0.45);
    ok(S.round.curve === -0.45 && $('curveLabel').textContent === 'DRAW 45%' && $('curveDraw').classList.contains('on'), 'v2.0 DRAW 커브 45% UI 반영');
    App.dev.setCurve(0.8);
    // 금색 존 파워 예약 + PERFECT 판정 샷
    ptr($('powerGauge'), 'pointerdown', { clientY: yForPower(i0.needPower) });
    ptr($('powerGauge'), 'pointerup', { clientY: yForPower(i0.needPower) });
    shotHold(40);
    await tick(260);
    ok(S.round.players[0].strokes === 1 && !!sState.lastShot, 'v2.0 타이밍 샷 발사');
    ok(S.timing.last && S.timing.last.grade === 'perfect' && $('timingPopLabel').textContent === 'PERFECT!' && $('timingPop').classList.contains('show'), 'v2.0 PERFECT! 판정 배지 팝업');
    ok(sState.lastShot.curve === 0.8 && sState.lastShot.toX > 2.0, 'v2.0 FADE 커브가 실제 샷 궤적·최종점에 반영 (toX ' + (sState.lastShot && sState.lastShot.toX.toFixed(2)) + ')');
    ok(sState.lastShot.timingGrade === 'perfect' && S.timing.last.grade === 'perfect' && Math.abs(sState.lastShot.errorDeg) < 0.5, 'v2.0 PERFECT 판정 → 완벽 스트레이트(오차 ±0.5° 이내)');
    const baseEp = E2.shotEndpoint(S.round.geom, { fromX: 0, fromZ: -0.2, aim: S.round.aim, dist: sState.lastShot.dist, errorDeg: 0, lie: 'tee', shortGame: false });
    ok(sState.lastShot.toX > baseEp.toX + 1.5, 'v2.0 커브 횡가속 물리: 직진 대비 오른쪽 이동');
    await tick(1400);
    // 판정 문구 4종
    ok(App.dev.forceJudge(0.5).label === 'PERFECT!' && App.dev.forceJudge(0.62).label === 'NICE!' && App.dev.forceJudge(0.70).label === 'GOOD!' && App.dev.forceJudge(0.12).label === 'MISS', 'v2.0 판정 문구 4종');
    App.dev.setTimingOverride(null);

    // (E) 퍼팅 모드(그리드) + 우상단 깃대 뽑기/꽂기 토글
    App.dev.startPractice(1); await tick(900);
    App.dev.placeMyBall(1, -47); await tick(100);
    ok(App.dev.getShotInfo().lie === 'green' && App.dev.getShotInfo().shotMode === 'putter', 'v2.0 그린 위 자동 퍼터 모드');
    ok(sState.putting === true && $('playHud').classList.contains('putting') && $('shotModeBadge').textContent.indexOf('퍼터 모드') >= 0, 'v2.0 퍼팅 모드 진입 → 장면 퍼팅 그리드 ON + HUD 퍼터 모드');
    ok(!!$('btnFlag').closest('.hud-tr') && $('btnFlag').classList.contains('dim') === false && $('btnFlagLabel').textContent === '깃대 뽑기' && $('flagTip').textContent.indexOf('2벌타') >= 0, 'v2.0 우상단 깃대 뽑기 토글 + 규칙 팁');
    $('btnFlag').click(); await tick(20);
    ok(S.round.flagOut === false && sState.sceneFlagOut === false && $('btnFlagLabel').textContent === '깃대 꽂기' && $('btnFlag').classList.contains('on'), 'v2.0 깃대 뽑기 → 3D 깃발 숨김 연동');
    $('btnFlag').click(); await tick(20);
    ok(S.round.flagOut === true && sState.sceneFlagOut === true && $('btnFlagLabel').textContent === '깃대 뽑기', 'v2.0 깃대 다시 꽂기 → 3D 깃발 표시');
    App.dev.startPractice(1); await tick(900);
    App.dev.placeMyBall(0, -20); await tick(100);
    ok(sState.putting === false && !$('playHud').classList.contains('putting'), 'v2.0 일반 샷에서는 퍼팅 그리드 OFF');

    // (F) 라운딩 보상 · 투어 진행 · 결과 화면 가방 열기
    App.dev.startRound({ mode: 'group', courseKey: 'A', holes: 9 }); await tick(900);
    S.gear.bag = 92; App.dev.grant(0, null);
    const beforeC = S.gear.coins, beforeCards = Object.keys(S.gear.cards).reduce((s, k) => s + S.gear.cards[k], 0);
    App.dev.resultDemo('group'); await tick(60);
    ok($('resultReward').textContent.indexOf('라운딩 보상') >= 0 && $('resultReward').textContent.indexOf('보상 가방') >= 0 && doc.querySelectorAll('#resultReward .rr-card').length >= 1, 'v2.0 결과 화면 라운딩 보상 표시');
    const afterCards = Object.keys(S.gear.cards).reduce((s, k) => s + S.gear.cards[k], 0);
    ok(S.gear.coins > beforeC && afterCards > beforeCards && S.gear.trophies.A === 3 && S.gear.boxes === 1, 'v2.0 코인·카드·트로피 지급 + 가방 100% 돌파 → 상자 1개');
    ok(!!$('rrOpenBoxBtn') && App.dev.tour()[0].complete === true && App.dev.tour()[0].pct === 100, 'v2.0 투어 1 완주(3/3) + 결과 화면 [보상 가방 열기] 버튼');
    $('rrOpenBoxBtn').click(); await tick(900);
    ok($('sheetBox').classList.contains('open') && doc.querySelectorAll('#boxBody .box-card').length >= 1 && S.gear.boxes === 0, 'v2.0 결과 화면에서 보상 가방 개봉 연동');
    $('boxOkBtn').click(); await tick(20);
  } catch (e) {
    fail++; failures.push('v2.0 앱 jsdom 예외: ' + (e && e.stack || e));
    console.log('FAIL: v2.0 앱 jsdom 예외', e && e.stack || e);
  }
  domA.window.close();
}

/* ============================================================
   v2.1 정적 테스트: 친구 방번호 2~4명 + 홈/인게임 BGM 분리 + 이용 가이드
   ============================================================ */
function runV21StaticTests() {
  const D2 = win.PG_DATA, E2 = win.PG_ENGINE;
  // (1) 방번호 체계
  for (let i = 1; i <= 60; i++) {
    const c = E2.generateFriendCode(E2.makeRng(i * 7 + 1));
    ok(/^PG[A-Z0-9]{4}$/.test(c), 'v2.1 친구 방번호 6자리(PG+4) 형식: ' + c);
    ok(!/^PGAME/.test(c) && c !== D2.SUPABASE.rankingRoom, 'v2.1 예약 코드(PGAME*/PGMRK1) 회피: ' + c);
    ok(E2.isValidRoomCode(c), 'v2.1 isValidRoomCode 6자리 PG**** 허용: ' + c);
  }
  const uniq = new Set();
  for (let i = 0; i < 300; i++) uniq.add(E2.generateFriendCode(Math.random));
  ok(uniq.size >= 285, 'v2.1 친구 방번호 충돌 없음(300개 중 ' + uniq.size + '개 고유)');
  ok(E2.isValidRoomCode('PG4829') && E2.isValidRoomCode('PGH7K2') && E2.isValidRoomCode('PGAMEK'), 'v2.1 PG4829·PGH7K2·기존 PGAME* 모두 허용');
  ok(!E2.isValidRoomCode('PG123') && !E2.isValidRoomCode('PG4829X') && !E2.isValidRoomCode('AB1234') && !E2.isValidRoomCode('PG482!') && !E2.isValidRoomCode(''), 'v2.1 잘못된 방번호 거부(5자·7자·PG없음·특수문자)');
  ok(E2.isReservedRoomCode('PGAMEK') && !E2.isReservedRoomCode('PG4829'), 'v2.1 기존 PGAME* 예약 판별 유지');
  eq(E2.normalizeRoomCode('pg4829'), 'PG4829', 'v2.1 소문자 → 대문자 자동 변환');
  eq(E2.normalizeRoomCode(' 48-29 '), 'PG4829', 'v2.1 숫자 4자리 → PG 자동 접두');
  eq(E2.normalizeRoomCode('PG 4829'), 'PG4829', 'v2.1 공백·기호 제거');
  eq(E2.normalizeRoomCode('pgamek'), 'PGAMEK', 'v2.1 기존 PGAME* 코드 호환');
  eq(E2.normalizeRoomCode('PG12'), 'PG12', 'v2.1 PG로 시작하는 모자란 코드는 접두 중복 안 함');
  ok(!E2.isValidRoomCode(E2.normalizeRoomCode('PG12')), 'v2.1 PG12 → 잘못된 방번호로 거부');
  eq(D2.SUPABASE.friendPrefix, 'PG', 'v2.1 SUPABASE 친구 방 접두어 PG');

  const mkRow = (id, pid, name, session, extra) => ({
    id, room_code: 'PG4829', player_name: name, group_name: '여 · 청년', total_strokes: 0, total_par: 0, holes_done: 0, updated_at: '2026-12-24T10:00:0' + (extra && extra.t || 0) + 'Z',
    holes_json: Object.assign({ pgame: 1, friend: 1, pid, session, gender: 'f', age: 'youth', color: '#FF9FB2', joinedAt: 100 + (extra && extra.j || 0), scores: [], parDone: 0 }, (extra && extra.hj) || {})
  });
  const rowsSample = [
    mkRow('m1', '', '__ROOM__', '', { hj: { meta: 1, hostPid: 'p1', hostName: '주연', session: 'sessA', started: false, courseKey: 'A', holes: 9 }, t: 0 }),
    mkRow('r1', 'p1', '주연', 'sessA', { j: 1 }),
    mkRow('r2', 'p2', '민수', 'sessA', { j: 2, hj: { scores: [4, 5], parDone: 8 }, t: 5 }),
    mkRow('r2b', 'p2', '민수', 'sessA', { j: 2, hj: { scores: [4, 3], parDone: 7, finished: true }, t: 9 }),
    mkRow('r3', 'p3', '지영', 'sessA', { j: 3 }),
    mkRow('old', 'p9', '지난라운드', 'sessOLD', { j: 0 })
  ];
  rowsSample[1].total_strokes = 0; rowsSample[4].total_strokes = 0;
  const room = E2.friendRoomFromRows(rowsSample);
  ok(!!room.meta && room.meta.session === 'sessA' && room.meta.hostPid === 'p1' && room.meta.started === false, 'v2.1 meta 행 파싱(방장·세션·시작 여부)');
  eq(room.metaRowId, 'm1', 'v2.1 meta 행 id 추출');
  eq(room.players.length, 3, 'v2.1 같은 세션 플레이어 3명(지난 세션 행 제외)');
  ok(room.players.every(p => p.pid !== 'p9'), 'v2.1 이전 라운드(다른 세션) 행 무시');
  const p2 = room.players.filter(p => p.pid === 'p2')[0];
  ok(p2 && p2.scores.length === 2 && p2.scores[1] === 3 && p2.finished === true, 'v2.1 같은 pid 중복 행은 최신 updated_at 우선');
  eq(room.players[0].pid, 'p1', 'v2.1 입장 순서(joinedAt) 정렬');

  // (2) 정원·시작 규칙
  const j3 = E2.friendCheckJoin(room, { pid: 'p4' });
  eq(j3.ok, true, 'v2.1 3명 방에 4번째 입장 가능'); eq(j3.count, 4, 'v2.1 입장 후 4명');
  const room4 = { meta: room.meta, players: room.players.concat([{ pid: 'p4', name: '넷째' }]) };
  const j5 = E2.friendCheckJoin(room4, { pid: 'p5' });
  ok(j5.ok === false && j5.reason === 'full' && j5.message === '정원이 4명 모두 찼어요', 'v2.1 5번째 입장 → "정원이 4명 모두 찼어요"');
  ok(E2.friendCheckJoin(room4, { pid: 'p1' }).ok === true, 'v2.1 이미 들어있는 내 pid 재입장 허용');
  const startedRoom = { meta: Object.assign({}, room.meta, { started: true }), players: room.players };
  const jStart = E2.friendCheckJoin(startedRoom, { pid: 'p5' });
  ok(jStart.ok === false && jStart.reason === 'started', 'v2.1 이미 시작된 방 입장 거부');
  ok(E2.friendCheckJoin(room, { pid: 'p1' }).ok === true, 'v2.1 1명 방에 2번째 입장 가능');

  // (3) 방장 시작 계획: 2~4명 그대로 / AI 채우기
  const rp = (pid, name, gender, age) => ({ pid, name, gender, age, color: '#FFFFFF' });
  const plan2 = E2.friendStartPlan({ players: [rp('p1', '주연', 'f', 'youth'), rp('p2', '민수', 'm', 'middle')], hostPid: 'p1', aiFill: false, session: 'S1' });
  ok(plan2.ok && plan2.total === 2 && plan2.aiCount === 0 && plan2.realCount === 2, 'v2.1 2명 그대로 시작 가능(AI 0)');
  ok(plan2.players[0].host === true && plan2.players[1].host === false && plan2.players.every(p => !p.isAI), 'v2.1 로스터 방장 표시·AI 없음');
  const plan3 = E2.friendStartPlan({ players: [rp('p1', '주연', 'f', 'youth'), rp('p2', '민수', 'm', 'middle'), rp('p3', '지영', 'f', 'senior')], hostPid: 'p1', aiFill: false, session: 'S1' });
  ok(plan3.ok && plan3.total === 3 && plan3.aiCount === 0, 'v2.1 3명 그대로 시작 가능');
  const plan4 = E2.friendStartPlan({ players: [rp('p1', '주연', 'f', 'youth'), rp('p2', '민수', 'm', 'middle'), rp('p3', '지영', 'f', 'senior'), rp('p4', '넷째', 'm', 'child')], hostPid: 'p1', aiFill: false, session: 'S1' });
  ok(plan4.ok && plan4.total === 4 && plan4.aiCount === 0, 'v2.1 4명 그대로 시작 가능');
  const plan1 = E2.friendStartPlan({ players: [rp('p1', '주연', 'f', 'youth')], hostPid: 'p1', aiFill: false, session: 'S1' });
  ok(plan1.ok === false && plan1.reason === 'need-two' && plan1.message.indexOf('2명부터') >= 0, 'v2.1 혼자·AI 채우기 OFF → 시작 불가(2명부터 안내)');
  const planAi1 = E2.friendStartPlan({ players: [rp('p1', '주연', 'f', 'youth')], hostPid: 'p1', aiFill: true, session: 'S1', rng: E2.makeRng(5) });
  ok(planAi1.ok && planAi1.total === 4 && planAi1.aiCount === 3 && planAi1.players.slice(1).every(p => p.isAI && p.portraitKey), 'v2.1 빈자리 AI 채우기 → 혼자 시작 시 AI 3명 = 4인');
  const planAi3 = E2.friendStartPlan({ players: [rp('p1', '주연', 'f', 'youth'), rp('p2', '민수', 'm', 'middle'), rp('p3', '지영', 'f', 'senior')], hostPid: 'p1', aiFill: true, session: 'S1', rng: E2.makeRng(7) });
  ok(planAi3.ok && planAi3.total === 4 && planAi3.aiCount === 1 && planAi3.realCount === 3, 'v2.1 3명 + AI 1명 = 4인');
  const planCap = E2.friendStartPlan({ players: [rp('p1', 'A', 'f', 'youth'), rp('p2', 'B', 'm', 'youth'), rp('p3', 'C', 'f', 'youth'), rp('p4', 'D', 'm', 'youth'), rp('p5', 'E', 'f', 'youth')], hostPid: 'p1', aiFill: false, session: 'S1' });
  ok(planCap.ok && planCap.total === E2.FRIEND_MAX_PLAYERS && planCap.players.length === 4, 'v2.1 최대 4명 상한');
  const planDup = E2.friendStartPlan({ players: [rp('p1', 'A', 'f', 'youth'), rp('p1', 'A중복', 'f', 'youth'), rp('p2', 'B', 'm', 'youth')], hostPid: 'p1', aiFill: false, session: 'S1' });
  ok(planDup.ok && planDup.total === 2, 'v2.1 같은 pid 중복 제거');

  // (4) 폰별 로컬 선수 구성 + 실시간 순위
  const roster = planAi3.players;
  const localGuest = E2.friendLocalPlayers(roster, 'p2');
  ok(localGuest.length === 2 && localGuest[0].id === 'me' && localGuest[0].name === '민수' && localGuest[1].isAI === true, 'v2.1 내 폰 로컬 선수 = 나 + AI(1명), 다른 실제 친구는 제외');
  const localAiRoom = E2.friendLocalPlayers(planAi1.players, 'p1');
  ok(localAiRoom.length === 4 && localAiRoom[0].id === 'me' && localAiRoom.filter(p => p.isAI).length === 3, 'v2.1 AI 채우기 방은 나 + AI 3명이 로컬 플레이');
  // 파 리스트: [4,3,4,...]
  const parList = [4, 3, 4, 4, 4, 3, 4, 3, 4];
  const std = E2.friendStandings(
    [{ id: 'me', pid: 'p1', name: '주연', color: '#fff', isAI: false, scores: [4], strokes: 2, holedOut: false }],
    [
      { pid: 'p2', name: '민수', total: 5, holesDone: 2, parDone: 7, finished: false, scores: [4, 1] },
      { pid: 'p3', name: '지영', total: 3, holesDone: 1, parDone: 4, finished: false },
      { pid: 'p4', name: '넷째', total: 0, holesDone: 0, parDone: 0, finished: false }
    ], parList);
  eq(std.length, 4, 'v2.1 실시간 순위 4명 합산');
  ok(std[0].name === '민수' && std[0].toPar === -2 && std[0].rank === 1, 'v2.1 민수 5타/2홀(파7) → -2 1위');
  ok(std[1].name === '지영' && std[1].toPar === -1 && std[1].rank === 2, 'v2.1 지영 3타/1홀(파4) → -1 2위');
  ok(std[2].isMe && std[2].total === 6 && std[2].toPar === 2 && std[2].rank === 3, 'v2.1 내 점수(완료 4 + 진행 2 = 6) → 3위');
  ok(std[3].name === '넷째' && std[3].toPar === null && std[3].rank === 4, 'v2.1 아직 0홀인 친구는 맨 아래');
  ok(E2.friendStandings([], [{ pid: 'p2', name: 'A', total: 4, holesDone: 1, parDone: 4 }], parList)[0].toPar === 0, 'v2.1 parDone 없으면 파 리스트로 계산');

  // (5) 홈 vs 인게임 BGM 분리 (audio.js 순수 프로파일)
  const domC = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const wC = domC.window; wC.eval(fs.readFileSync(path.join(SRC, 'audio.js'), 'utf8'));
  const AU = wC.PG_AUDIO;
  const lobbyPr = AU.bgmMp3Profile('spring', 'day', 'clear', 'lobby');
  const lobbyPrNight = AU.bgmMp3Profile('summer', 'night', 'rain', 'lobby');
  const playDay = AU.bgmMp3Profile('spring', 'day', 'clear', 'play');
  const playNight = AU.bgmMp3Profile('spring', 'night', 'clear', 'play');
  ok(lobbyPr.scene === 'lobby' && lobbyPr.track === 'evening' && lobbyPr.trackSrc === 'audio/parkgame-bgm-evening.mp3', 'v2.1 홈 BGM = 항상 evening 트랙');
  ok(lobbyPr.playbackRate === 1 && lobbyPr.lowpassHz === 12000 && lobbyPr.volume < playDay.volume, 'v2.1.1 홈 BGM = 1.00배속 · 로우패스 12000Hz(먹먹 컷 제거) · 인게임보다 낮은 볼륨 (' + lobbyPr.volume + ' < ' + playDay.volume + ')');
  ok(lobbyPr.ambience.length === 0 && lobbyPr.layers.join(',') === 'mp3:evening', 'v2.1 홈 BGM 합성 자연음 0개 · evening만');
  ok(JSON.stringify(lobbyPr) === JSON.stringify(lobbyPrNight), 'v2.1 홈 BGM은 계절·시간·날씨와 무관하게 차분한 동일 톤');
  ok(playDay.scene === 'play' && playDay.track === 'sunny' && playDay.track !== lobbyPr.track && playDay.lowpassHz !== lobbyPr.lowpassHz, 'v2.1.1 인게임 낮 = sunny 트랙 · 홈(evening)과 트랙·톤 분리');
  ok(playNight.track === 'evening' && playNight.lowpassHz === 9000 && playNight.playbackRate === 1 && playNight.lowpassHz !== lobbyPr.lowpassHz, 'v2.1.1 인게임 밤 = evening(9kHz) — 홈(12kHz)과 톤 구분');
  ok(AU.bgmMp3Profile('spring', 'day').track === 'sunny' && AU.bgmMp3Profile('spring', 'day').scene === 'play', 'v2.1 scene 미지정 시 기본 인게임 프로파일(기존 호환)');
  let bgmThrew = false;
  try {
    AU.setEnabled(true, true); AU.setScene('lobby'); AU.setBgm('spring', 'day', true, 'clear', 'lobby');
    AU.setScene('play'); AU.setBgm('spring', 'day', true, 'clear', 'play'); AU.setScene('lobby'); AU.stopBgm(); AU.setEnabled(true, false); AU.setEnabled(true, true);
  } catch (e) { bgmThrew = true; console.log(e); }
  ok(!bgmThrew, 'v2.1 AudioContext 없이 setScene(lobby↔play)·setBgm 예외 0건');
  domC.window.close();

  // (6) 이용 가이드 데이터
  ok(Array.isArray(D2.GUIDES) && D2.GUIDES.length === 5, 'v2.1 이용 가이드 카드 5장');
  ok(D2.GUIDES[0].id === 'shot' && D2.GUIDES[1].id === 'putting' && D2.GUIDES[2].id === 'gear' && D2.GUIDES[3].id === 'friend' && D2.GUIDES[4].id === 'video', 'v2.1 가이드 순서: 샷·퍼팅·장비·친구방·영상');
  ok(D2.GUIDES.every(g => g.icon && g.title && g.lead && g.steps.length >= 2), 'v2.1 가이드 카드 5장 모두 제목·요약·단계 포함');
  ok(D2.GUIDES[0].steps.join(' ').indexOf('PERFECT') >= 0 && D2.GUIDES[0].steps.join(' ').indexOf('DRAW') >= 0 && D2.GUIDES[0].steps.join(' ').indexOf('44px') >= 0, 'v2.1 가이드 1: 타이밍 PERFECT·DRAW/FADE·44px 게이지 설명');
  ok(D2.GUIDES[1].steps.join(' ').indexOf('18m') >= 0 && D2.GUIDES[1].steps.join(' ').indexOf('+2벌타') >= 0, 'v2.1 가이드 2: 18m 이하 퍼터 모드·깃대 미제거 +2벌타 설명');
  ok((D2.GUIDES[2].lead + ' ' + D2.GUIDES[2].steps.join(' ')).indexOf('300') >= 0 && (D2.GUIDES[2].lead + ' ' + D2.GUIDES[2].steps.join(' ')).indexOf('Lv.5') >= 0, 'v2.1 가이드 3: 초기 300코인·Lv.5 강화 설명');
  ok(D2.GUIDES[3].steps.join(' ').indexOf('PG4829') >= 0 && D2.GUIDES[3].steps.join(' ').indexOf('정원이 4명 모두 찼어요') >= 0 && D2.GUIDES[3].steps.join(' ').indexOf('실시간 순위') >= 0, 'v2.1 가이드 4: 6자리 방번호·정원 4명·실시간 순위 설명');
  ok(D2.GUIDE_VIDEO_URL === '', 'v2.1 GUIDE_VIDEO_URL 빈 값(영상 준비 중 자리)');
}

/* ============================================================
   v2.1 앱(jsdom) 테스트 — 가짜 Supabase로 2세션(호스트·친구) 실시간 방·순위·결과 + 스코어카드 회귀
   ============================================================ */
function makeFakeSupabase() {
  const db = { rooms: [], scores: [], seq: 1, clock: Date.parse('2026-12-24T10:00:00Z') };
  function nowIso() { db.clock += 1000; return new Date(db.clock).toISOString(); }
  function reply(status, data) { return Promise.resolve({ ok: status >= 200 && status < 300, status, text: () => Promise.resolve(data === undefined || data === null ? '' : JSON.stringify(data)) }); }
  function fetchImpl(url, opts) {
    opts = opts || {};
    const u = new URL(url);
    const table = u.pathname.split('/rest/v1/')[1];
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : null;
    const prefer = (opts.headers && (opts.headers.Prefer || opts.headers.prefer)) || '';
    const params = u.searchParams;
    if (method === 'GET') {
      let out = (table === 'tournament_rooms' ? db.rooms : db.scores).slice();
      params.forEach((v, k) => {
        if (k === 'select' || k === 'order' || k === 'limit') return;
        if (v.indexOf('eq.') === 0) { const val = v.slice(3); out = out.filter(r => String(r[k]) === val); }
      });
      const lim = Number(params.get('limit') || 0); if (lim) out = out.slice(0, lim);
      out.sort((a, b) => String(a.updated_at || a.created_at || '').localeCompare(String(b.updated_at || b.created_at || '')));
      return reply(200, out.map(r => JSON.parse(JSON.stringify(r))));
    }
    if (method === 'POST') {
      if (table === 'tournament_rooms') {
        if (db.rooms.some(r => r.code === body.code)) return reply(201, prefer.indexOf('representation') >= 0 ? [] : null);
        const row = Object.assign({ created_at: nowIso() }, body); db.rooms.push(row);
        return reply(201, prefer.indexOf('representation') >= 0 ? [JSON.parse(JSON.stringify(row))] : null);
      }
      const row = Object.assign({ id: 'row-' + (db.seq++), updated_at: nowIso() }, body);
      db.scores.push(row);
      return reply(201, prefer.indexOf('representation') >= 0 ? [JSON.parse(JSON.stringify(row))] : null);
    }
    if (method === 'PATCH') {
      const idv = params.get('id') || ''; const rid = idv.indexOf('eq.') === 0 ? idv.slice(3) : '';
      const hit = db.scores.filter(r => r.id === rid);
      if (!hit.length) return reply(400, { code: 'PGRST116', message: 'no row' });
      hit.forEach(r => { Object.assign(r, body); r.updated_at = nowIso(); });
      return reply(200, prefer.indexOf('representation') >= 0 ? hit.map(r => JSON.parse(JSON.stringify(r))) : null);
    }
    return reply(405, { message: 'method not allowed' });
  }
  return { db, fetchImpl, nowIso };
}

async function makeV21App(db, opts) {
  opts = opts || {};
  const htmlSrc = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const dom = new JSDOM(htmlSrc, { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const w = dom.window, doc = w.document;
  const $ = (id) => doc.getElementById(id);
  let fakeNow = 0, timerSeq = 1, timers = [], intervals = [];
  w.setTimeout = (fn, ms) => { const id = timerSeq++; timers.push({ id, at: fakeNow + Math.max(0, Number(ms) || 0), fn }); return id; };
  w.clearTimeout = (id) => { timers = timers.filter(t => t.id !== id); };
  w.setInterval = (fn, ms) => { const id = timerSeq++; const p = Math.max(1, Number(ms) || 0); intervals.push({ id, period: p, at: fakeNow + p, fn }); return id; };
  w.clearInterval = (id) => { intervals = intervals.filter(it => it.id !== id); };
  w.requestAnimationFrame = () => 1; w.cancelAnimationFrame = () => {};
  try { Object.defineProperty(w.performance, 'now', { value: () => fakeNow, configurable: true, writable: true }); } catch (e) {}
  const flush = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };
  async function tick(ms) {
    const target = fakeNow + ms;
    for (;;) {
      await flush();
      const dueT = timers.filter(t => t.at <= target).sort((a, b) => a.at - b.at)[0];
      const dueI = intervals.filter(i => i.at <= target).sort((a, b) => a.at - b.at)[0];
      const tAt = dueT ? dueT.at : Infinity, iAt = dueI ? dueI.at : Infinity;
      if (tAt === Infinity && iAt === Infinity) break;
      if (tAt <= iAt) { timers = timers.filter(t => t !== dueT); fakeNow = Math.max(fakeNow, dueT.at); dueT.fn(); }
      else { const at = dueI.at; dueI.at = dueI.at + dueI.period; fakeNow = Math.max(fakeNow, at); dueI.fn(); }
      await flush();
    }
    fakeNow = target; await flush();
  }
  const gradientStub = { addColorStop() {} };
  const ctxBase = { measureText: () => ({ width: 10 }), createLinearGradient: () => gradientStub, createRadialGradient: () => gradientStub, createPattern: () => null };
  const ctxStub = new Proxy(ctxBase, { get(t, k) { if (k === 'canvas') return null; if (k in t) return t[k]; if (!(k in t)) t[k] = () => {}; return t[k]; }, set(t, k, v) { t[k] = v; return true; } });
  w.HTMLCanvasElement.prototype.getContext = function () { return ctxStub; };
  const sState = { lastShot: null };
  const fakeScene = {
    renderer: { domElement: doc.createElement('canvas') }, pause() {}, resume() {}, resize() {}, loadHole() {}, setTheme() {}, setFlagOut() {},
    setGolferCustom() {}, setBalls() {}, setActiveBall() {}, setPhase() {}, placeGolfer() {}, setAim() {}, setCharge() {}, setPower() {}, setShotConfig() {}, setBallPos() {},
    setPuttingMode() {}, playShot(o) { sState.lastShot = o; return new Promise(res => w.setTimeout(res, 60)); }, project() { return { x: 100, y: 100, visible: true }; }, dispose() {}
  };
  w.PGScene = { available: true, create: () => fakeScene, createPreview: () => null };
  w.fetch = db.fetchImpl;
  if (typeof opts.beforeEval === 'function') opts.beforeEval(w, doc);
  w.eval(fs.readFileSync(path.join(SRC, 'data.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'engine.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'audio.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(SRC, 'app.js'), 'utf8'));
  await new Promise(res => { if (doc.readyState !== 'loading') res(); else doc.addEventListener('DOMContentLoaded', res); });
  await flush();
  const App = w.PGApp, S = App.state;
  if (opts.nick) App.dev.setCustom({ nick: opts.nick, gender: opts.gender || 'f', age: opts.age || 'youth' });
  if (opts.settings) App.dev.setSettings(opts.settings);
  return { dom, w, doc, $, App, S, tick, flush, close: () => dom.window.close() };
}

function addSyntheticFriend(db, code, index, name) {
  const meta = db.db.scores.filter(r => r.room_code === code && r.holes_json && r.holes_json.meta)[0];
  const session = meta.holes_json.session;
  const row = {
    id: 'syn-' + index, room_code: code, player_name: name, group_name: '남 · 청년', total_strokes: 0, total_par: 0, holes_done: 0, updated_at: db.nowIso(),
    holes_json: { pgame: 1, friend: 1, pid: 'syn_pid_' + index, session, gender: 'm', age: 'youth', color: '#7FD4F5', joinedAt: Date.now() + index, scores: [], parDone: 0, finished: false }
  };
  db.db.scores.push(row);
  return row;
}

async function runV21AppTest() {
  const db = makeFakeSupabase();
  const host = await makeV21App(db, { nick: '주연호스트', gender: 'f', age: 'youth' });
  const guest = await makeV21App(db, { nick: '친구민수', gender: 'm', age: 'middle', settings: { course: 'C', holes: 18 } });
  try {
    // (A) 로비 UI — 친구 방 버튼 2개 + 이용 가이드 아이콘
    ok(!!host.$('btnFriendCreate') && !!host.$('btnFriendJoin'), 'v2.1 로비 친구 방 만들기·방번호로 입장 버튼 존재');
    ok(host.$('btnFriendCreate').textContent.indexOf('친구 방 만들기') >= 0 && host.$('btnFriendCreate').textContent.indexOf('🏠') >= 0, 'v2.1 로비 "🏠 친구 방 만들기" 버튼 라벨');
    ok(host.$('btnFriendJoin').textContent.indexOf('방번호로 입장') >= 0 && host.$('btnFriendJoin').textContent.indexOf('🔑') >= 0, 'v2.1 로비 "🔑 방번호로 입장" 버튼 라벨');
    ok(!!host.$('btnLobbyGuide') && host.$('btnLobbyGuide').textContent.indexOf('📖') >= 0, 'v2.1 로비 우상단 이용 가이드 아이콘');
    ok(host.S.audioScene === 'lobby', 'v2.1 홈(로비) BGM 장면 = lobby');

    // (B) 방 만들기
    host.$('btnFriendCreate').click();
    await host.tick(400);
    const hf = host.App.dev.friendInfo();
    ok(!!hf && hf.role === 'host' && /^PG[A-Z0-9]{4}$/.test(hf.code), 'v2.1 친구 방 만들기 → 6자리 방번호 즉시 생성', hf && hf.code);
    ok(host.S.screen === 'friendroom' && host.$('frCode').textContent === hf.code, 'v2.1 대기실 화면 + 큰 방번호 표시', host.$('frCode').textContent);
    ok(host.$('btnFrCopy').textContent.indexOf('방번호 복사') >= 0 && host.$('btnFrShare').textContent.indexOf('친구 초대 공유') >= 0, 'v2.1 📋 방번호 복사 · 📤 친구 초대 공유 버튼');
    ok(db.db.rooms.some(r => r.code === hf.code), 'v2.1 Supabase tournament_rooms에 방 코드 등록');
    ok(db.db.scores.filter(r => r.room_code === hf.code).length === 2, 'v2.1 meta 행(__ROOM__) + 방장 플레이어 행 생성');
    ok(host.$('btnFrStart').disabled === true && host.$('frHint').textContent.indexOf('2명부터') >= 0, 'v2.1 혼자일 때 시작 비활성 + "2명부터" 안내');
    ok(host.$('frSlots').querySelectorAll('.m-slot:not(.empty)').length === 1 && host.$('frSlots').textContent.indexOf('방장') >= 0, 'v2.1 대기실 1번 슬롯 나 + 👑 방장 배지');
    ok(host.$('frStatus').textContent.indexOf('1명 입장') >= 0, 'v2.1 대기 상태 표시(1명 입장)', host.$('frStatus').textContent);

    // (C) 방번호 입력 UI + 오류 안내
    guest.$('btnFriendJoin').click(); await guest.tick(60);
    ok(guest.$('sheetFriendJoin').classList.contains('open') && !!guest.$('inpRoomCode') && !!guest.$('btnRoomJoinGo'), 'v2.1 🔑 방번호로 입장 시트: 입력창 + 입장하기 버튼');
    const inp = guest.$('inpRoomCode');
    const typeCode = (v) => { inp.value = v; inp.dispatchEvent(new guest.w.Event('input', { bubbles: true })); };
    typeCode('ab12'); ok(inp.value === 'PGAB12', 'v2.1 입력창 자동 대문자화 + PG 자동 접두', inp.value);
    typeCode('pgh7k2'); ok(inp.value === 'PGH7K2', 'v2.1 입력창 6자 대문자 유지', inp.value);
    typeCode('pg9999'); guest.$('btnRoomJoinGo').click(); await guest.tick(300);
    ok(guest.$('roomJoinError').textContent === '방번호를 찾을 수 없어요. 다시 확인해 주세요.' && guest.S.screen !== 'friendroom', 'v2.1 없는 방번호 → "방번호를 찾을 수 없어요. 다시 확인해 주세요."', guest.$('roomJoinError').textContent);
    typeCode('PG123'); guest.$('btnRoomJoinGo').click(); await guest.tick(80);
    ok(guest.$('roomJoinError').textContent.indexOf('PG + 숫자/영문 4자리') >= 0, 'v2.1 형식이 틀린 방번호 → 입력 형식 안내', guest.$('roomJoinError').textContent);

    // (D) 정상 입장 → 2명 대기실 (2초 폴링)
    typeCode(hf.code.toLowerCase()); guest.$('btnRoomJoinGo').click(); await guest.tick(500);
    ok(guest.S.screen === 'friendroom' && !guest.$('sheetFriendJoin').classList.contains('open'), 'v2.1 친구가 방번호로 입장 → 친구 방 대기실');
    await host.tick(2300); await guest.tick(2300);
    ok(host.App.dev.friendInfo().players.length === 2 && guest.App.dev.friendInfo().players.length === 2, 'v2.1 2초 폴링 → 호스트·친구 대기실에 둘 다 2명 표시');
    ok(host.$('frSlots').querySelectorAll('.m-slot:not(.empty)').length === 2 && host.$('frSlots').textContent.indexOf('친구민수') >= 0, 'v2.1 대기실 슬롯에 친구 닉네임·초상화 실시간 표시');
    ok(host.$('frSlots').textContent.indexOf('방장') >= 0 && host.$('frSlots').textContent.indexOf('준비') >= 0, 'v2.1 대기실 👑 방장 · ✔ 준비 배지');
    ok(host.$('btnFrStart').disabled === false && host.$('btnFrStart').textContent.indexOf('게임 시작 (2명)') >= 0, 'v2.1 방장 시작 버튼 "🚀 게임 시작 (2명)" 활성');
    ok(guest.$('btnFrStart').style.display === 'none' && guest.$('frHint').textContent.indexOf('방장이 시작하기를 기다리는 중') >= 0, 'v2.1 게스트는 시작 버튼 대신 방장 대기 안내');
    ok(guest.$('frSlots').textContent.indexOf('방장') >= 0 && guest.$('frAiToggleWrap').style.display === 'none', 'v2.1 게스트 화면에도 방장 배지 표시 · AI 채우기 토글은 방장만');

    // (E) 3명 · 4명 입장 + 5번째 정원 초과
    addSyntheticFriend(db, hf.code, 3, '친구지영');
    await host.tick(2300);
    ok(host.App.dev.friendInfo().players.length === 3 && host.$('btnFrStart').textContent.indexOf('게임 시작 (3명)') >= 0, 'v2.1 3명 입장 → "게임 시작 (3명)"');
    addSyntheticFriend(db, hf.code, 4, '친구넷째');
    await host.tick(2300);
    ok(host.App.dev.friendInfo().players.length === 4 && host.$('btnFrStart').textContent.indexOf('게임 시작 (4명)') >= 0 && host.$('frSlots').querySelectorAll('.m-slot:not(.empty)').length === 4, 'v2.1 4명 정원 → "게임 시작 (4명)" · 슬롯 4칸 표시', host.$('btnFrStart').textContent);
    ok(host.$('frStatus').textContent.indexOf('정원이 모두 찼어요') >= 0, 'v2.1 4명일 때 정원 충원 안내', host.$('frStatus').textContent);
    const fifth = await makeV21App(db, { nick: '다섯번째' });
    fifth.$('btnFriendJoin').click(); await fifth.tick(40);
    fifth.$('inpRoomCode').value = hf.code; fifth.$('inpRoomCode').dispatchEvent(new fifth.w.Event('input', { bubbles: true }));
    fifth.$('btnRoomJoinGo').click(); await fifth.tick(400);
    ok(fifth.$('roomJoinError').textContent.indexOf('정원이 4명 모두 찼어요') >= 0 && fifth.S.screen !== 'friendroom', 'v2.1 5번째 입장 → "정원이 4명 모두 찼어요" 안내', fifth.$('roomJoinError').textContent);
    fifth.close();

    // (F) 방장 시작 → 대기 중인 친구 폰 자동 감지 · 같은 코스/홀로 동시 출발
    host.$('btnFrStart').click(); await host.tick(600);
    ok(host.S.screen === 'play' && host.S.round.mode === 'friend' && host.S.round.roomCode === hf.code, 'v2.1 방장 🚀 게임 시작 → 라운딩 시작(친구 방 코드)');
    ok(host.S.round.players.length === 1 && host.S.round.players[0].id === 'me', 'v2.1 친구 방 = 각자 자기 폰에서 플레이(로컬 선수는 나만)');
    ok(host.S.audioScene === 'play', 'v2.1 인게임 라운딩 BGM 장면 = play');
    await guest.tick(2500);
    ok(guest.S.screen === 'play' && guest.S.round.mode === 'friend' && guest.S.round.roomCode === hf.code, 'v2.1 대기 중인 친구 폰 자동 감지 → 동시 출발');
    ok(guest.S.round.courseKey === host.S.round.courseKey && guest.S.round.holeCount === host.S.round.holeCount && guest.S.round.holeList[0].no === 1, 'v2.1 방장 설정과 같은 코스·같은 홀수로 출발(친구 로컬 설정 무시)', JSON.stringify({ gk: guest.S.round.courseKey, hk: host.S.round.courseKey, gh: guest.S.round.holeCount }));
    ok(guest.S.audioScene === 'play', 'v2.1 친구 폰도 인게임 장면 = play');

    // (G) 실시간 타수·순위 동기화 (홀 완료 PATCH → 3.5초 폴링 → 순위 칩)
    await host.tick(3700); await guest.tick(3700);
    ok(host.App.dev.friendLive().remotes.length === 3, 'v2.1 플레이 중 3.5초 폴링으로 같은 방 친구 3명(총 4인) 진행도 수신', JSON.stringify(host.App.dev.friendLive().remotes.map(r => r.name)));
    await host.App.dev.friendSimScores([4]); await guest.App.dev.friendSimScores([3]);
    await host.tick(150); await guest.tick(150);
    await host.tick(3700); await guest.tick(3700);
    const hs = host.App.dev.friendStandings();
    const gPar1 = host.S.round.holeList[0].par;
    ok(hs[0].name === '친구민수' && hs[0].isRemote && hs[0].rank === 1 && hs[0].total === 3 && hs[0].holesDone === 1, 'v2.1 친구 3타(1홀) → 실시간 1위', JSON.stringify(hs[0]));
    ok(hs.some(r => r.isMe && r.rank === 2 && r.total === 4), 'v2.1 내 4타(1홀) → 실시간 2위', JSON.stringify(hs.find(r => r.isMe)));
    ok(hs[0].toPar === 3 - gPar1 && hs.find(r => r.isMe).toPar === 4 - gPar1, 'v2.1 순위는 완료 홀 타수-파(toPar) 기준');
    ok(host.$('rankChipList').querySelectorAll('li').length === 4 && !!host.doc.querySelector('#rankChipList .rc-no.r1') && !!host.doc.querySelector('#rankChipList .rc-no.r2') && !!host.doc.querySelector('#rankChipList .rc-no.r3'), 'v2.1 좌상단 4인 실시간 순위 칩: 1위 금·2위 은·3위 동 배지');
    ok(host.$('rankChipList').textContent.indexOf('친구') >= 0 && host.doc.querySelector('#rankChipList .rc-no.r1').parentNode.textContent.indexOf('친구민수') >= 0 && host.$('rankChipList').textContent.indexOf('1홀') >= 0, 'v2.1 순위 칩: 친구 이름·타수·홀 진행도 실시간 갱신', host.$('rankChipList').textContent.replace(/\s+/g, ' ').slice(0, 120));
    ok(getComputedStyleSafe(host, 'rankChip') !== 'none', 'v2.1 친구 방 순위 칩 표시');

    // (H) 결과 화면 친구 방 결과표
    host.App.dev.resultDemo('friend'); await host.tick(400);
    ok(host.S.screen === 'result' && host.S.result.mode === 'friend', 'v2.1 친구 방 라운딩 완료 → 결과 화면');
    ok(host.$('resultFriends').textContent.indexOf('친구 방 결과') >= 0 && host.$('resultFriends').textContent.indexOf('친구민수') >= 0, 'v2.1 결과 화면에 친구 방 결과표 공유(친구 이름 포함)', host.$('resultFriends').textContent.replace(/\s+/g, ' ').slice(0, 120));
    ok(host.$('resultFriends').querySelectorAll('.rf-row').length === 4, 'v2.1 결과표: 친구 3명 + 나 = 4명');
    const guestRow = db.db.scores.filter(r => r.room_code === hf.code && r.holes_json && r.holes_json.pid && r.player_name === '친구민수')[0];
    ok(guestRow && guestRow.total_strokes === 3 && guestRow.holes_done === 1, 'v2.1 Supabase tournament_scores에 친구 점수 PATCH 저장(total 3, 1홀)');
    const myRow = db.db.scores.filter(r => r.room_code === hf.code && r.player_name === '주연호스트')[0];
    ok(myRow && myRow.holes_done === 9 && myRow.holes_json.finished === true, 'v2.1 내 최종 점수 PATCH(finished=true, 9홀)');

    // (I) 이용 가이드 (도감 1순위 + 로비 1탭)
    host.S.result = null; host.S.round = null; host.App.dev.show('lobby');
    host.$('btnLobbyGuide').click(); await host.tick(60);
    ok(host.S.screen === 'glossary' && host.S.glossaryTab === 'guide' && host.doc.querySelectorAll('#glossaryTabs .subtab')[0].dataset.gt === 'guide', 'v2.1 로비 📖 아이콘 → 도감 1순위 이용 가이드 탭');
    ok(host.doc.querySelectorAll('#glossaryBody .guide-card').length === 5, 'v2.1 이용 가이드 카드 5장 표시');
    const gtxt = host.$('glossaryBody').textContent;
    ok(gtxt.indexOf('샷 & 커브 조작법') >= 0 && gtxt.indexOf('퍼팅 격자 & 깃대 뽑기') >= 0 && gtxt.indexOf('코인·가방·장비 강화') >= 0 && gtxt.indexOf('방번호로 2~4명 친구 같이 치기') >= 0 && gtxt.indexOf('영상 가이드') >= 0, 'v2.1 가이드 5카드: 샷·퍼팅·장비·친구방·영상');
    ok(gtxt.indexOf('곧 영상 가이드가 올라올 예정이에요') >= 0 && !host.doc.querySelector('#glossaryBody .guide-video-btn'), 'v2.1 GUIDE_VIDEO_URL 빈 값 → "곧 영상 가이드가 올라올 예정이에요!" 안내');
    ok(!!host.doc.querySelector('#glossaryTabs .subtab[data-gt="terms"]') && !!host.doc.querySelector('#glossaryTabs .subtab[data-gt="rules"]') && !!host.doc.querySelector('#glossaryTabs .subtab[data-gt="equip"]'), 'v2.1 기존 용어·규칙·용품 서브탭 유지');
  } catch (e) {
    fail++; failures.push('v2.1 앱 jsdom 예외: ' + (e && e.stack || e));
    console.log('FAIL: v2.1 앱 jsdom 예외', e && e.stack || e);
  }
  host.close(); guest.close();

  // (J) 빈자리 AI 채우기 — 혼자여도 4명으로 시작
  try {
    const db2 = makeFakeSupabase();
    const solo = await makeV21App(db2, { nick: '혼자방장', settings: { course: 'B', holes: 9 } });
    solo.$('btnFriendCreate').click(); await solo.tick(400);
    ok(solo.$('btnFrStart').disabled === true && solo.$('frAiFill').checked === false, 'v2.1 (새 방) 빈자리 AI 채우기 기본 OFF → 혼자 시작 비활성');
    solo.$('frAiFill').checked = true; solo.$('frAiFill').dispatchEvent(new solo.w.Event('change', { bubbles: true })); await solo.tick(80);
    ok(solo.$('btnFrStart').disabled === false && solo.$('btnFrStart').textContent.indexOf('4명') >= 0 && solo.$('frHint').textContent.indexOf('AI 3명') >= 0, 'v2.1 빈자리 AI 채우기 ON → "게임 시작 (4명)" · AI 3명 안내', solo.$('btnFrStart').textContent + ' / ' + solo.$('frHint').textContent);
    solo.$('btnFrStart').click(); await solo.tick(600);
    ok(solo.S.round && solo.S.round.mode === 'friend' && solo.S.round.courseKey === 'B' && solo.S.round.players.length === 4 && solo.S.round.players.filter(p => p.isAI).length === 3, 'v2.1 AI 채우기 시작 → 나 + AI 3명 = 4인 라운딩');
    solo.close();
  } catch (e) { fail++; failures.push('v2.1 AI 채우기 예외: ' + (e && e.stack || e)); console.log('FAIL: v2.1 AI 채우기 예외', e && e.stack || e); }

  // (K) 스코어카드 C1 누락 버그 회귀 — 대회 18홀 C+A: C1 완료 → C2에서 스코어카드 4명 전원 숫자 표시
  try {
    const db3 = makeFakeSupabase();
    const sc = await makeV21App(db3, { nick: '파크주연', settings: { course: 'C', holes: 18 } });
    sc.S.settings.course = 'C'; sc.S.settings.holes = 18;
    sc.App.dev.startRound({ mode: 'tournament', courseKey: 'C', holes: 18 });
    await sc.tick(1000);
    ok(sc.S.round.holeCount === 18 && sc.S.round.holeList[0].courseKey === 'C' && sc.S.round.holeList[9].courseKey === 'A', 'v2.1 대회 18홀 C+A 구성(C1~C9, A1~A9)');
    const players = sc.S.round.players;
    players.forEach((p, i) => { if (i > 0) { p.strokes = 4 + i; p.holedOut = true; } });
    sc.S.round.turnId = 'me'; sc.S.round.canShoot = true; sc.S.round.busy = false;
    sc.App.dev.forceHoleOut(4);
    await sc.tick(2800);
    ok(sc.$('sheetHole').classList.contains('open'), 'v2.1 C1 홀 완료 시트 열림');
    ok(players.every(p => p.scores[0] >= 4) && sc.S.round.holeScores.length === 1 && sc.S.round.holeScores[0].scores.me === 4, 'v2.1 C1 완료 즉시 4명 scores[0] + 원장(holeScores[0]) 기록');
    sc.$('holeNextBtn').click(); await sc.tick(150);
    ok(sc.S.round.holeIndex === 1 && sc.S.round.holeList[1].courseKey === 'C' && sc.S.round.holeList[1].no === 2 && sc.$('holeChip').textContent.indexOf('고급 2홀') >= 0, 'v2.1 C1 완료 → C2(고급 2홀) 진입', sc.$('holeChip').textContent);
    ok(players.every(p => p.scores.length === 1 && p.scores[0] >= 4), 'v2.1 C2 진입 후에도 4명 C1 점수 유지');
    sc.App.dev.scorecardDemo(); await sc.tick(60);
    const readRows = () => Array.from(sc.doc.querySelectorAll('#scorecardBody tr')).map(tr => Array.from(tr.children).map(td => td.textContent.trim()));
    let rows = readRows();
    let c1 = rows.find(r => r[0] === 'C1');
    ok(!!c1 && c1.length === 6 && c1.slice(2).every(v => /^\d+$/.test(v)), 'v2.1 [회귀] C2에서 연 스코어카드: C1 칸 4명 전원 점수 숫자 표시', JSON.stringify(c1));
    ok(c1 && c1[2] === '4' && c1[3] === '5' && c1[4] === '6' && c1[5] === '7', 'v2.1 스코어카드 C1 값 = 내 4타·AI 5·6·7타', JSON.stringify(c1));
    const sumRow = rows.find(r => r[0] === '합계');
    ok(!!sumRow && sumRow[2] === '4' && sumRow[3] === '5' && sumRow[5] === '7', 'v2.1 스코어카드 합계 행에도 C1 타수 반영', JSON.stringify(sumRow));
    ok(sc.doc.querySelectorAll('#scorecardBody .sc-sign-cell.stamped').length === 4 && sc.$('scorecardBody').textContent.indexOf('서명 확인') >= 0, 'v2.1 스코어카드 서명 박스 4칸: 완료 선수 서명 확인 스탬프 표시');
    sc.App.dev.closeSheet('sheetScorecard');
    // 보고된 증상 재현: scores[]가 비워진 상태에서도 원장으로 표시 복구
    players.forEach(p => { p.scores = []; });
    sc.App.dev.scorecardDemo(); await sc.tick(30);
    rows = readRows(); c1 = rows.find(r => r[0] === 'C1');
    ok(!!c1 && c1.slice(2).every(v => /^\d+$/.test(v)), 'v2.1 scores[] 소실 상태에서도 원장(holeScores)으로 C1 점수 표시(누락 재발 방지)', JSON.stringify(c1));
    sc.App.dev.closeSheet('sheetScorecard');
    // 이번 홀 다시 시작 → 원장에서 scores 복원
    sc.$('btnPlayExit').click(); await sc.tick(60);
    sc.$('pauseRestart').click(); await sc.tick(900);
    ok(players.every(p => p.scores.length === 1 && p.scores[0] >= 4), 'v2.1 "이번 홀 다시 시작" 후에도 원장에서 완료 홀 점수 복원', JSON.stringify(players.map(p => p.scores)));
    // C2 완료 → 다음 홀 연타에도 홀 건너뜀 없음 + C1·C2 순차 기록
    players.forEach((p, i) => { if (i > 0) { p.strokes = 3 + i; p.holedOut = true; } });
    sc.S.round.turnId = 'me'; sc.S.round.canShoot = true; sc.S.round.busy = false;
    sc.App.dev.forceHoleOut(3); await sc.tick(2800);
    sc.$('holeNextBtn').click(); sc.$('holeNextBtn').click(); await sc.tick(400);
    ok(sc.S.round.holeIndex === 2 && players.every(p => p.scores.length === 2 && p.scores[0] >= 4 && p.scores[1] >= 3), 'v2.1 "다음 홀" 연타에도 홀 건너뜀 없음 · C1·C2 순차 기록', JSON.stringify({ hi: sc.S.round.holeIndex, sc: players.map(p => p.scores) }));
    sc.App.dev.scorecardDemo(); await sc.tick(30);
    rows = readRows();
    const c2 = rows.find(r => r[0] === 'C2');
    ok(!!c2 && c2.slice(2).every(v => /^\d+$/.test(v)) && c2[2] === '3', 'v2.1 C3에서 연 스코어카드: C1·C2 모두 4명 숫자 표시', JSON.stringify(c2));
    sc.close();
  } catch (e) { fail++; failures.push('v2.1 스코어카드 회귀 예외: ' + (e && e.stack || e)); console.log('FAIL: v2.1 스코어카드 회귀 예외', e && e.stack || e); }
}
function getComputedStyleSafe(app, id) { try { const el = app.$(id); return el ? (el.style.display || 'block') : 'none'; } catch (e) { return 'none'; } }

/* ============================================================
   v2.1.1 긴급 수정 테스트 — ① 초대 공유 다단계 폴백 ② 배경음 1.00배속·늘어짐 제거
   ③ 홈버튼/백그라운드 BGM 즉시 정지(visibilitychange·pagehide·blur·appStateChange·MainActivity)
   ============================================================ */
const sleepMs = (ms) => new Promise(r => setTimeout(r, ms));

/* 가짜 AudioContext — suspend/resume/stop/playbackRate 호출을 기록 */
function makeFakeAudio() {
  const calls = { suspend: 0, resume: 0, start: 0, stop: 0 };
  function P(v) { this.value = v; }
  P.prototype.setValueAtTime = function (v) { this.value = v; };
  P.prototype.setTargetAtTime = function (v) { this.value = v; };
  P.prototype.linearRampToValueAtTime = function (v) { this.value = v; };
  P.prototype.exponentialRampToValueAtTime = function (v) { this.value = v; };
  P.prototype.cancelScheduledValues = function () {};
  function N(extra) { return Object.assign({ connect() {}, disconnect() {} }, extra || {}); }
  class FakeAC {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = N(); }
    createGain() { return N({ gain: new P(1) }); }
    createBiquadFilter() { return N({ type: 'lowpass', frequency: new P(350), Q: new P(1), gain: new P(0) }); }
    createConvolver() { return N({ buffer: null }); }
    createBuffer(ch, len) { const arr = new Float32Array(Math.min(len, 16)); return { getChannelData() { return arr; } }; }
    createBufferSource() { return N({ playbackRate: new P(1), buffer: null, loop: false, start() { calls.start++; }, stop() { calls.stop++; } }); }
    decodeAudioData(ab, ok) { const b = { duration: 12.3 }; if (ok) ok(b); return Promise.resolve(b); }
    suspend() { this.state = 'suspended'; calls.suspend++; return Promise.resolve(); }
    resume() { this.state = 'running'; calls.resume++; return Promise.resolve(); }
  }
  return { FakeAC, calls };
}

async function runV211StaticTests() {
  const built = fs.readFileSync(path.join(WS, 'downloads', 'parkgame.html'), 'utf8');
  // (1) 정적: 공유 폴백 · 수동 복사 시트 · MainActivity 훅
  ok(built.indexOf('function capNativePlugin') >= 0 && built.indexOf('Cap.nativePromise') >= 0 && built.indexOf("Cap.PluginHeaders") >= 0, 'v2.1.1 [공유 1순위] Capacitor PluginHeaders+nativePromise 브리지 직접 호출');
  ok(built.indexOf('function nativeShareText') >= 0 && built.indexOf('function webShareText') >= 0 && built.indexOf('function copyTextResult') >= 0 && built.indexOf('function legacyCopy') >= 0, 'v2.1.1 [공유 2·3순위] navigator.share · clipboard.writeText · execCommand(copy) 폴백 체인');
  ok(built.indexOf("execCommand('copy')") >= 0 && built.indexOf('초대 문구를 복사했어요! 카톡에 붙여넣기 하세요') >= 0 && built.indexOf('.toast.big') >= 0, 'v2.1.1 초대 문구 복사 큰 토스트 안내');
  ok(built.indexOf('id="sheetInvite"') >= 0 && built.indexOf('id="inviteMsg"') >= 0 && built.indexOf('id="btnInviteCopy"') >= 0, 'v2.1.1 자동 복사 실패 시 수동 복사 시트');
  ok(built.indexOf('function shareFriendInvite') >= 0 && built.indexOf('Share canceled') < 0 && built.indexOf('/cancel/i') >= 0, 'v2.1.1 공유 취소(Share canceled)는 실패 폴백이 아니라 취소로 처리');
  ok(built.indexOf('PG_PAUSE_AUDIO_V211') < 0 && built.indexOf('global.__pgPauseAudio = pauseAudioForBackground') >= 0 && built.indexOf('global.__pgResumeAudio') >= 0 && built.indexOf('global.__pgPauseAudio') >= 0, 'v2.1.1 네이티브 MainActivity 가 호출할 window.__pgPauseAudio/__pgResumeAudio');
  const patchPy = fs.readFileSync(path.join(ROOT, 'scripts', 'patch-android-manifest.py'), 'utf8');
  ok(patchPy.indexOf('PG_PAUSE_AUDIO_V211') >= 0 && patchPy.indexOf('wv.onPause()') >= 0 && patchPy.indexOf('wv.onResume()') >= 0 && patchPy.indexOf('onPause()') >= 0 && patchPy.indexOf('onStop()') >= 0 && patchPy.indexOf('onResume()') >= 0, 'v2.1.1 MainActivity.java onPause/onStop/onResume 패치 스크립트');
  ok(patchPy.indexOf('@capacitor/app') >= 0 && patchPy.indexOf('@capacitor/share') >= 0, 'v2.1.1 capacitor.plugins.json Share·App 등록 확인');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  ok(String(pkg.dependencies['@capacitor/app'] || '').indexOf('^6') === 0 && pkg.version === '2.1.1', 'v2.1.1 @capacitor/app 6 의존성 + package.json version 2.1.1');
  const sw = fs.readFileSync(path.join(ROOT, 'www', 'sw.js'), 'utf8');
  ok(sw.indexOf('parkgame-v2.1.1') >= 0, 'v2.1.1 sw.js 캐시 버전');

  // (2) 오디오 프로파일: 모든 MP3 1.00배속 · 최소 8kHz · 홈/인게임 구분 · 합성 자연음 0
  const domA = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const wA = domA.window; wA.eval(fs.readFileSync(path.join(SRC, 'audio.js'), 'utf8'));
  const A2 = wA.PG_AUDIO;
  const seasons2 = ['spring', 'summer', 'autumn', 'winter'], times2 = ['morning', 'day', 'sunset', 'night'], weathers2 = ['clear', 'cloudy', 'windy', 'rain'];
  let allRate1 = true, allLp8k = true, allAmb0 = true;
  seasons2.forEach(se => times2.forEach(ti => weathers2.forEach(w => {
    const pr = A2.bgmMp3Profile(se, ti, w, 'play');
    if (pr.playbackRate !== 1) allRate1 = false;
    if (pr.lowpassHz < 8000) allLp8k = false;
    if (pr.ambience.length !== 0) allAmb0 = false;
  })));
  ok(allRate1, 'v2.1.1 인게임 64조합 전부 playbackRate === 1.00 (늘어짐 0건)');
  ok(allLp8k, 'v2.1.1 인게임 64조합 전부 lowpassHz >= 8000Hz (2800~3600Hz 먹먹 컷 0건)');
  ok(allAmb0, 'v2.1.1 합성 자연음(귀뚜라미·매미·새·바람·빗소리) 0개 유지');
  ok(A2.LOBBY_MP3.rate === 1 && A2.LOBBY_MP3.lowpassHz === 12000 && A2.LOBBY_MP3.lowpassHz >= 8000, 'v2.1.1 홈 LOBBY_MP3 = 1.00배속 · 12kHz');
  seasons2.forEach(se => times2.forEach(ti => {
    const lob = A2.bgmMp3Profile(se, ti, 'clear', 'lobby');
    ok(lob.playbackRate === 1 && lob.lowpassHz === 12000 && lob.track === 'evening' && lob.ambience.length === 0, 'v2.1.1 홈 프로파일 1.00배속·12kHz·evening (' + se + '/' + ti + ')');
  }));
  ok(A2.bgmMp3Profile('spring', 'day', 'clear', 'play').track === 'sunny' && A2.bgmMp3Profile('spring', 'day', 'clear', 'lobby').track === 'evening', 'v2.1.1 홈(evening) vs 인게임 낮(sunny) 트랙 자체가 다름');
  ok(A2.bgmMp3Profile('spring', 'day', 'clear', 'play').lowpassHz === 16000 && A2.bgmMp3Profile('spring', 'night', 'clear', 'play').lowpassHz === 9000, 'v2.1.1 인게임 낮 sunny 16kHz · 밤 evening 9kHz');
  ok(A2.bgmMp3Profile('spring', 'day', 'clear', 'lobby').volume < A2.bgmMp3Profile('spring', 'day', 'clear', 'play').volume, 'v2.1.1 홈이 인게임보다 살짝 낮은 볼륨');
  ok(typeof A2.pauseForBackground === 'function' && typeof A2.resumeFromBackground === 'function', 'v2.1.1 pauseForBackground / resumeFromBackground API');
  // AudioContext 없는 환경에서도 안전
  let bgSafe = true; try { A2.pauseForBackground(); A2.resumeFromBackground(); A2.setBgm('spring', 'day', true, 'clear', 'lobby'); } catch (e) { bgSafe = false; }
  ok(bgSafe && A2.state().bgPaused === false, 'v2.1.1 AudioContext 없이 pauseForBackground/resumeFromBackground 예외 0건');
  domA.window.close();

  // (3) 가짜 AudioContext 로 실제 정지/재개 검증: suspend · BufferSource.stop · 재개 시 다시 재생
  const domE = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://parkgame.test/', runScripts: 'outside-only' });
  const wE = domE.window, fa = makeFakeAudio();
  wE.AudioContext = fa.FakeAC;
  wE.fetch = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) });
  wE.eval(fs.readFileSync(path.join(SRC, 'audio.js'), 'utf8'));
  const A3 = wE.PG_AUDIO;
  A3.setEnabled(true, true); A3.setScene('lobby');
  A3.setBgm('spring', 'day', true, 'clear', 'lobby');
  await sleepMs(450);
  let st3 = A3.state();
  ok(st3.mp3.playing === true && st3.mp3.srcTrack === 'evening' && st3.mp3.playbackRate === 1 && st3.mp3.lowpassHz === 12000, 'v2.1.1 [실재생] 홈 BGM evening·1.00배속·12kHz 재생 중', JSON.stringify(st3.mp3));
  const stopsBefore = fa.calls.stop;
  const pr1 = A3.pauseForBackground();
  st3 = A3.state();
  ok(pr1.paused === true && st3.bgPaused === true && st3.mp3.playing === false && st3.bgmRunning === false && st3.ctxState === 'suspended' && fa.calls.suspend === 1 && fa.calls.stop > stopsBefore, 'v2.1.1 [백그라운드] pauseForBackground → MP3 소스 stop + AudioContext.suspend + bgPaused', JSON.stringify({ playing: st3.mp3.playing, ctx: st3.ctxState, suspend: fa.calls.suspend }));
  ok(st3.bgmOn === true && st3.bgmWasRunning === true, 'v2.1.1 [백그라운드] BGM ON 사용자 설정 보존');
  // 백그라운드 중 setBgm/setScene 이 와도 소리를 켜지 않는다
  const startsWhileBg = fa.calls.start;
  A3.setBgm('spring', 'day', true, 'clear', 'lobby'); A3.setScene('play'); A3.setScene('lobby');
  await sleepMs(250);
  st3 = A3.state();
  ok(st3.bgPaused === true && st3.mp3.playing === false && fa.calls.start === startsWhileBg, 'v2.1.1 [백그라운드] setBgm/setScene 호출돼도 재생 시작 안 함');
  // 복귀 → ctx.resume + 다시 재생
  const startsBefore = fa.calls.start;
  const rr1 = A3.resumeFromBackground();
  await sleepMs(450);
  st3 = A3.state();
  ok(rr1.resumed === true && st3.bgPaused === false && st3.mp3.playing === true && fa.calls.resume >= 1 && fa.calls.start > startsBefore, 'v2.1.1 [복귀] resumeFromBackground → AudioContext.resume + BGM 재생 재개', JSON.stringify({ playing: st3.mp3.playing, resume: fa.calls.resume, start: fa.calls.start }));
  ok(st3.mp3.playbackRate === 1 && st3.mp3.lowpassHz === 12000 && st3.mp3.srcTrack === 'evening', 'v2.1.1 [복귀] 재시작된 BGM 도 1.00배속·12kHz 유지');
  // BGM OFF 사용자: 복귀해도 음악이 켜지지 않는다
  A3.setEnabled(true, false); await sleepMs(60);
  A3.pauseForBackground(); A3.resumeFromBackground(); await sleepMs(250);
  st3 = A3.state();
  ok(st3.bgmOn === false && st3.mp3.playing === false && st3.bgPaused === false, 'v2.1.1 [복귀] BGM OFF 사용자는 복귀해도 재생 안 함');
  // 중복 호출 안전
  let dupSafe = true; try { A3.pauseForBackground(); A3.pauseForBackground(); A3.resumeFromBackground(); A3.resumeFromBackground(); } catch (e) { dupSafe = false; }
  ok(dupSafe, 'v2.1.1 pause/resume 중복 호출 예외 0건');
  domE.window.close();
}

function stubCapacitorShare(w, impl) {
  const calls = [];
  w.Capacitor = {
    PluginHeaders: [
      { name: 'Share', methods: [{ name: 'share', rtype: 'promise' }, { name: 'canShare', rtype: 'promise' }] },
      { name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }] }
    ],
    nativePromise: function (plugin, method, opts) { calls.push({ plugin: plugin, method: method, opts: opts }); return impl(plugin, method, opts); }
  };
  return calls;
}
function stubClipboard(w, impl) { Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: impl }, configurable: true }); }
function stubNavigatorShare(w, impl) { Object.defineProperty(w.navigator, 'share', { value: impl, configurable: true }); }

async function runV211AppTest() {
  const db = makeFakeSupabase();
  const host = await makeV21App(db, { nick: '초대호스트', gender: 'f', age: 'youth' });
  try {
    host.$('btnFriendCreate').click(); await host.tick(400);
    const hf = host.App.dev.friendInfo();
    const code = hf.code;
    const expectInvite = host.App.dev.inviteText();
    ok(expectInvite.indexOf(code) >= 0 && expectInvite.indexOf('파크게임 같이 쳐요') >= 0, 'v2.1.1 초대 문구에 방번호 포함');

    // ① Capacitor.Plugins 없음(실기기 단일 HTML과 동일) + PluginHeaders만 → nativePromise 로 Share 호출
    const capCalls = stubCapacitorShare(host.w, () => Promise.resolve({ activityType: 'com.kakao.talk' }));
    host.$('btnFrShare').click(); await host.tick(40); await host.flush();
    ok(capCalls.length === 1 && capCalls[0].plugin === 'Share' && capCalls[0].method === 'share', 'v2.1.1 [1순위] Capacitor.Plugins 없이 PluginHeaders+nativePromise → 네이티브 Share.share 직접 호출 (기존 실패 원인 수정)');
    ok(capCalls[0].opts.title === '파크게임 친구 초대' && capCalls[0].opts.text === expectInvite && /친구 초대/.test(capCalls[0].opts.dialogTitle || ''), 'v2.1.1 네이티브 공유 payload(title·text·dialogTitle)');
    ok(host.$('toast').textContent.indexOf('친구 초대를 공유했어요 📤') >= 0, 'v2.1.1 네이티브 공유 성공 토스트');

    // Capacitor.Plugins.Share 가 직접 있으면 그대로 사용
    const directCalls = [];
    host.w.Capacitor = { Plugins: { Share: { share: (o) => { directCalls.push(o); return Promise.resolve({}); } } } };
    host.$('btnFrShare').click(); await host.tick(30); await host.flush();
    ok(directCalls.length === 1 && directCalls[0].text === expectInvite, 'v2.1.1 Capacitor.Plugins.Share 직접 존재 시 그 경로 사용');

    // 공유 시트 취소('Share canceled') → 복사 폴백으로 넘어가지 않고 취소 안내
    let clipCalled = 0; stubClipboard(host.w, () => { clipCalled++; return Promise.resolve(); });
    stubCapacitorShare(host.w, () => Promise.reject(new Error('Share canceled')));
    host.$('btnFrShare').click(); await host.tick(30); await host.flush();
    ok(host.$('toast').textContent.indexOf('공유를 취소했어요') >= 0 && clipCalled === 0, 'v2.1.1 네이티브 공유 취소 시 복사 폴백 없이 "공유를 취소했어요"');

    // ② 네이티브 실패 → navigator.share
    const webCalls = [];
    stubNavigatorShare(host.w, (o) => { webCalls.push(o); return Promise.resolve(); });
    stubCapacitorShare(host.w, () => Promise.reject(new Error('Share plugin not implemented')));
    host.$('btnFrShare').click(); await host.tick(30); await host.flush();
    ok(webCalls.length === 1 && webCalls[0].title === '파크게임 친구 초대' && webCalls[0].text === expectInvite && host.$('toast').textContent.indexOf('친구 초대를 공유했어요 📤') >= 0, 'v2.1.1 [2순위] 네이티브 실패 → navigator.share 호출·성공 토스트');

    // ③-1 네이티브·웹 공유 불가 → navigator.clipboard.writeText 성공 + 큰 토스트
    stubNavigatorShare(host.w, undefined);
    host.w.Capacitor = undefined;
    let copied = null; stubClipboard(host.w, (t) => { copied = t; return Promise.resolve(); });
    host.$('btnFrShare').click(); await host.tick(30); await host.flush();
    ok(copied === expectInvite && host.$('toast').textContent === '초대 문구를 복사했어요! 카톡에 붙여넣기 하세요' && host.$('toast').classList.contains('big'), 'v2.1.1 [3순위] 클립보드 복사 성공 → 큰 토스트 "초대 문구를 복사했어요! 카톡에 붙여넣기 하세요"');

    // ③-2 clipboard 거부 → execCommand('copy') 폴백 + 큰 토스트
    stubClipboard(host.w, () => Promise.reject(new Error('denied')));
    let execCount = 0, execText = null;
    host.doc.execCommand = (cmd) => { execCount++; try { const ta = host.doc.querySelector('textarea[readonly]'); execText = ta ? ta.value : null; } catch (e) {} return cmd === 'copy'; };
    host.$('btnFrShare').click(); await host.tick(30); await host.flush();
    ok(execCount >= 1 && host.$('toast').textContent === '초대 문구를 복사했어요! 카톡에 붙여넣기 하세요' && host.$('toast').classList.contains('big'), 'v2.1.1 [3순위 폴백] clipboard 거부 → execCommand(copy) 성공 + 큰 토스트');

    // ③-3 clipboard 동작 안 하고(resolve 안 됨) → 안전 타이머 후 execCommand 폴백
    stubClipboard(host.w, () => new Promise(() => {}));
    execCount = 0;
    host.$('btnFrShare').click(); await host.tick(30); await host.flush();
    await host.tick(1700);
    ok(execCount >= 1 && host.$('toast').textContent === '초대 문구를 복사했어요! 카톡에 붙여넣기 하세요', 'v2.1.1 clipboard 무응답 → 1.5초 후 execCommand(copy) 폴백');

    // ③-4 클립보드·execCommand 모두 실패 → 삼키지 않고 수동 복사 시트 + 큰 안내 토스트
    stubClipboard(host.w, () => Promise.reject(new Error('denied')));
    host.doc.execCommand = () => false;
    host.$('btnFrShare').click(); await host.tick(30); await host.flush();
    ok(host.$('sheetInvite').classList.contains('open') && host.$('inviteMsg').value === expectInvite, 'v2.1.1 복사까지 실패 → 초대 문구 시트 열림(방번호·문구 표시)');
    ok(host.$('toast').textContent.indexOf('자동 복사가 안 됐어요') >= 0 && host.$('toast').classList.contains('big'), 'v2.1.1 복사 실패를 조용히 삼키지 않고 즉시 큰 안내 표시');
    // 시트의 복사 버튼 → execCommand 성공 시 안내
    host.doc.execCommand = () => true;
    host.$('btnInviteCopy').click(); await host.tick(30); await host.flush();
    ok(host.$('toast').textContent.indexOf('초대 문구를 복사했어요! 카톡에 붙여넣기 하세요') >= 0, 'v2.1.1 초대 시트 [초대 문구 복사] 버튼 동작');
    host.$('sheetInvite').classList.remove('open');

    // ④ 📋 방번호 복사 — clipboard 성공 / 실패 시 execCommand 폴백 / 둘 다 실패 시 안내
    stubClipboard(host.w, (t) => { copied = t; return Promise.resolve(); });
    host.$('btnFrCopy').click(); await host.tick(30); await host.flush();
    ok(copied === code && host.$('toast').textContent.indexOf('방번호 ' + code + ' 복사 완료! 📋') >= 0, 'v2.1.1 📋 방번호 복사 = clipboard 성공');
    stubClipboard(host.w, () => Promise.reject(new Error('denied')));
    host.doc.execCommand = (cmd) => cmd === 'copy';
    host.$('btnFrCopy').click(); await host.tick(30); await host.flush();
    ok(host.$('toast').textContent.indexOf('방번호 ' + code + ' 복사 완료! 📋') >= 0, 'v2.1.1 📋 방번호 복사 = clipboard 거부 시 execCommand(copy) 폴백');
    host.doc.execCommand = () => false;
    host.$('btnFrCopy').click(); await host.tick(30); await host.flush();
    ok(host.$('sheetInvite').classList.contains('open') && host.$('toast').textContent.indexOf('자동 복사가 안 됐어요') >= 0, 'v2.1.1 📋 방번호 복사 둘 다 실패 → 수동 복사 시트·안내');
    host.$('sheetInvite').classList.remove('open');

    // ⑤ 홈버튼·백그라운드 → BGM 즉시 정지 (visibilitychange · pagehide · blur · __pgPauseAudio)
    ok(typeof host.w.__pgPauseAudio === 'function' && typeof host.w.__pgResumeAudio === 'function', 'v2.1.1 MainActivity 가 호출할 window.__pgPauseAudio / __pgResumeAudio 등록');
    const setHidden = (v) => {
      Object.defineProperty(host.doc, 'hidden', { value: v, configurable: true });
      Object.defineProperty(host.doc, 'visibilityState', { value: v ? 'hidden' : 'visible', configurable: true });
    };
    setHidden(true);
    host.doc.dispatchEvent(new host.w.Event('visibilitychange'));
    let bg = host.App.dev.audioBgState();
    ok(bg.paused === true && bg.audio.bgPaused === true && bg.audio.bgmOn === true, 'v2.1.1 visibilitychange(hidden) → pauseForBackground 즉시 호출 · BGM ON 설정 유지');
    setHidden(false);
    host.doc.dispatchEvent(new host.w.Event('visibilitychange'));
    bg = host.App.dev.audioBgState();
    ok(bg.paused === false && bg.audio.bgPaused === false, 'v2.1.1 visibilitychange(visible) → resumeFromBackground 복귀');

    // hidden 이 아닌 blur/pagehide → 정지, focus/pageshow → 복귀
    host.w.dispatchEvent(new host.w.Event('blur')); await host.flush();
    ok(host.App.dev.audioBgState().paused === true, 'v2.1.1 window blur → BGM 즉시 정지');
    host.w.dispatchEvent(new host.w.Event('focus')); await host.flush();
    ok(host.App.dev.audioBgState().paused === false, 'v2.1.1 window focus → BGM 복귀');
    host.w.dispatchEvent(new host.w.Event('pagehide')); await host.flush();
    ok(host.App.dev.audioBgState().paused === true, 'v2.1.1 pagehide → BGM 즉시 정지');
    host.w.dispatchEvent(new host.w.Event('pageshow')); await host.flush();
    ok(host.App.dev.audioBgState().paused === false, 'v2.1.1 pageshow → BGM 복귀');

    // 네이티브 MainActivity 훅 직접 호출
    host.w.__pgPauseAudio();
    ok(host.App.dev.audioBgState().paused === true && host.App.dev.audioBgState().audio.bgPaused === true, 'v2.1.1 __pgPauseAudio() (MainActivity.onPause/onStop) → BGM 정지');
    host.w.__pgResumeAudio();
    ok(host.App.dev.audioBgState().paused === false, 'v2.1.1 __pgResumeAudio() (MainActivity.onResume) → BGM 복귀');

    // hidden 상태에서 focus/pageshow 가 와도 재개하지 않는다
    setHidden(true);
    host.w.dispatchEvent(new host.w.Event('blur'));
    host.w.dispatchEvent(new host.w.Event('focus'));
    host.w.dispatchEvent(new host.w.Event('pageshow'));
    ok(host.App.dev.audioBgState().paused === true, 'v2.1.1 아직 hidden 이면 focus/pageshow 가 와도 재개 안 함', JSON.stringify(host.App.dev.audioBgState()));
    setHidden(false); host.doc.dispatchEvent(new host.w.Event('visibilitychange'));
    ok(host.App.dev.audioBgState().paused === false && host.App.dev.audioBgState().audio.bgPaused === false, 'v2.1.1 다시 visible 되면 복귀');
  } catch (e) {
    fail++; failures.push('v2.1.1 앱 jsdom 예외: ' + (e && e.stack || e));
    console.log('FAIL: v2.1.1 앱 jsdom 예외', e && e.stack || e);
  }
  host.close();

  // ⑥ Capacitor App.addListener('appStateChange') (네이티브 onStop/onResume)
  let appCb = null; const appAdds = [];
  const host2 = await makeV21App(db, { nick: '앱상태', beforeEval: (w) => {
    w.Capacitor = {
      PluginHeaders: [{ name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }] }, { name: 'Share', methods: [{ name: 'share', rtype: 'promise' }] }],
      nativeCallback: function (plugin, method, opts, cb) { appAdds.push({ plugin: plugin, method: method, opts: opts }); if (plugin === 'App' && method === 'addListener') appCb = cb; return 'cb-app-1'; }
    };
  } });
  try {
    ok(appAdds.length === 1 && appAdds[0].plugin === 'App' && appAdds[0].method === 'addListener' && appAdds[0].opts.eventName === 'appStateChange' && typeof appCb === 'function', 'v2.1.1 Capacitor App.addListener(appStateChange) 연결(PluginHeaders 브리지)');
    Object.defineProperty(host2.doc, 'hidden', { value: true, configurable: true });
    Object.defineProperty(host2.doc, 'visibilityState', { value: 'hidden', configurable: true });
    appCb({ isActive: false });
    ok(host2.App.dev.audioBgState().paused === true && host2.App.dev.audioBgState().audio.bgPaused === true, 'v2.1.1 appStateChange({isActive:false}) → BGM 즉시 정지');
    // WebView visibilitystate 갱신이 늦어 hidden 이 남아 있어도 네이티브 isActive=true 면 복귀(force)
    appCb({ isActive: true });
    ok(host2.App.dev.audioBgState().paused === false && host2.App.dev.audioBgState().audio.bgPaused === false, 'v2.1.1 appStateChange({isActive:true}) → hidden 플래그가 남아 있어도 복귀 재개');
    appCb(null);
    ok(host2.App.dev.audioBgState().paused === false, 'v2.1.1 appStateChange(null) 안전 무시');
  } catch (e) {
    fail++; failures.push('v2.1.1 appStateChange 예외: ' + (e && e.stack || e));
    console.log('FAIL: v2.1.1 appStateChange 예외', e && e.stack || e);
  }
  host2.close();
}

(async function () {
  try {
    runV12StaticTests();
    await runV12GolferModelTest();
    await runV11AppTest();
    await runV12AppTest();
    await runV20AppTest();
    runV21StaticTests();
    await runV21AppTest();
    await runV211StaticTests();
    await runV211AppTest();

  } catch (e) {
    fail++; failures.push('v1.1 앱 jsdom 예외: ' + (e && e.stack || e));
    console.log('FAIL: v1.1 앱 jsdom 예외', e && e.stack || e);
  }
  console.log('\n=== 파크게임 v1 jsdom 테스트: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  if (fail) { console.log(failures.join('\n')); process.exit(1); }
})();
