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
  ok(html.indexOf('v1.1.0') >= 0, 'v1.1 버전 표기');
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

(async function () {
  try {
    await runV11AppTest();
  } catch (e) {
    fail++; failures.push('v1.1 앱 jsdom 예외: ' + (e && e.stack || e));
    console.log('FAIL: v1.1 앱 jsdom 예외', e && e.stack || e);
  }
  console.log('\n=== 파크게임 v1 jsdom 테스트: ' + pass + ' PASS / ' + fail + ' FAIL ===');
  if (fail) { console.log(failures.join('\n')); process.exit(1); }
})();
