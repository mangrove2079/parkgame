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
eq(A.holes.length, 9, '부주산 A코스 9홀');
eq(B.holes.length, 9, '부주산 B코스 9홀');
eq(A.holes.reduce((s, h) => s + h[1], 0), 33, 'A코스 PAR 33');
eq(B.holes.reduce((s, h) => s + h[1], 0), 33, 'B코스 PAR 33');
eq(A.holes.reduce((s, h) => s + h[0], 0), 608, 'A코스 총거리 608m');
eq(B.holes.reduce((s, h) => s + h[0], 0), 593, 'B코스 총거리 593m');
eq(JSON.stringify(E.HOLE_PLAY_RANGE), JSON.stringify({ 3: [40, 60], 4: [60, 100], 5: [100, 150] }), '공식 홀 거리 기준(파3 40~60·파4 60~100·파5 100~150)');
const allHoles = A.holes.concat(B.holes);
ok(allHoles.every(h => h[0] >= 40 && h[0] <= 150), '부주산 실거리 40~150m 범위');
ok(allHoles.every(h => h[1] !== 5 || h[0] >= 100 || h[0] === 100), '파5 홀 100m 이상');
ok(A.holes.every(h => h[0] < 130) && B.holes.every(h => h[0] <= 100), '부주산 A/B 실거리');
[A, B].forEach(c => { const total = c.holes.reduce((s, h) => s + h[0], 0); ok(total >= 500 && total <= 790, c.id + '코스 9홀 500~790m'); });
eq(A.holes.filter(h => h[1] === 3).length, 4, 'A코스 파3 4개');
eq(A.holes.filter(h => h[1] === 4).length, 4, 'A코스 파4 4개');
eq(A.holes.filter(h => h[1] === 5).length, 1, 'A코스 파5 1개');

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
  eq(bad.hat, 'cap', '잘못된 모자 → 기본값');
  eq(bad.hatColor, 0, '잘못된 모자색 → 기본값');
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
    { player_name: 'A', group_name: '남·청년', total_strokes: 40, holes_done: 9, course_name: '부주산 A코스', updated_at: '2026-12-24T01:00:00Z' },
    { player_name: 'B', group_name: '여·중년', total_strokes: 36, holes_done: 9, course_name: '부주산 A코스', updated_at: '2026-12-24T02:00:00Z' },
    { player_name: 'C', group_name: '남·어르신', total_strokes: 36, holes_done: 18, course_name: '부주산 A+B코스', updated_at: '2026-12-24T03:00:00Z' },
    { player_name: 'D', group_name: '', total_strokes: 0, holes_done: 9, course_name: '' }
  ];
  const sorted = E.sortRankingRows(rows);
  eq(sorted.length, 3, '총타수 0(미완료) 행 제외');
  eq(sorted[0].player_name, 'C', '동타면 9홀보다 18홀을 위로(정렬)');
  eq(sorted[1].player_name, 'B', '동타 18홀 우선 순서');
  eq(sorted[2].player_name, 'A', '최하위 정렬');

  const mergedLocal = { player_name: 'B', group_name: '여·중년', total_strokes: 36, holes_done: 9, course_name: '부주산 A코스', updated_at: '2026-12-24T02:00:00Z' };
  const merged = E.mergeRanking(sorted, [mergedLocal, { player_name: '로컬', group_name: '여·청년', total_strokes: 38, holes_done: 9, course_name: '부주산 B코스', updated_at: '2026-12-24T04:00:00Z' }]);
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

console.log('\n=== 파크게임 v1 jsdom 테스트: ' + pass + ' PASS / ' + fail + ' FAIL ===');
if (fail) { console.log(failures.join('\n')); process.exit(1); }
