/* ============================================================
   파크게임 · 리얼 파크골프 — 공식 데이터 (data.js)
   출처: 대한파크골프협회 공개 경기규칙(2024.02.05) ·
         경기용구·설치물·파크골프장 공인 및 검정규정(2026.07.14) ·
         대회 규정(2026.02.05)
   ※ 정제된 공식 용어만 수록 (외부 기관명·강의 출처 미사용)
   ============================================================ */
(function (global) {
  'use strict';

  var PORTRAITS = [
    { key: 'm_child',  gender: 'm', age: 'child',  label: '남 아이',   ageLabel: '아이' },
    { key: 'f_child',  gender: 'f', age: 'child',  label: '여 아이',   ageLabel: '아이' },
    { key: 'm_youth',  gender: 'm', age: 'youth',  label: '남 청년',   ageLabel: '청년' },
    { key: 'f_youth',  gender: 'f', age: 'youth',  label: '여 청년',   ageLabel: '청년' },
    { key: 'm_middle', gender: 'm', age: 'middle', label: '남 중년',   ageLabel: '중년' },
    { key: 'f_middle', gender: 'f', age: 'middle', label: '여 중년',   ageLabel: '중년' },
    { key: 'm_senior', gender: 'm', age: 'senior', label: '남 어르신', ageLabel: '어르신' },
    { key: 'f_senior', gender: 'f', age: 'senior', label: '여 어르신', ageLabel: '어르신' }
  ];
  var GENDERS = [
    { id: 'm', label: '남', icon: '♂' },
    { id: 'f', label: '여', icon: '♀' }
  ];
  var AGES = [
    { id: 'child',  label: '아이',   icon: '🧒' },
    { id: 'youth',  label: '청년',   icon: '🧑' },
    { id: 'middle', label: '중년',   icon: '🧔' },
    { id: 'senior', label: '어르신', icon: '👴' }
  ];

  /* ---------- 꾸미기 팔레트 ---------- */
  var HAT_TYPES = [
    { id: 'cap',    label: '캡',     icon: '🧢' },
    { id: 'visor',  label: '바이저', icon: '🪖' },
    { id: 'bucket', label: '벙거지', icon: '👒' },
    { id: 'none',   label: '없음',   icon: '🚫' }
  ];
  var HAT_COLORS = [
    { id: 'emerald', label: '에메랄드', hex: '#0B3D2E' },
    { id: 'cream',   label: '크림',     hex: '#F8F4E8' },
    { id: 'gold',    label: '골드',     hex: '#D4AF37' },
    { id: 'terra',   label: '테라코타', hex: '#C9643F' },
    { id: 'navy',    label: '네이비',   hex: '#2B4C6F' },
    { id: 'plum',    label: '플럼',     hex: '#5A3A5E' }
  ];
  var VEST_COLORS = [
    { id: 'emerald', label: '딥에메랄드', hex: '#0B3D2E' },
    { id: 'forest',  label: '포레스트',   hex: '#14543D' },
    { id: 'terra',   label: '테라코타',   hex: '#C9643F' },
    { id: 'gold',    label: '골드',       hex: '#D4AF37' },
    { id: 'navy',    label: '네이비',     hex: '#2B4C6F' },
    { id: 'cream',   label: '크림',       hex: '#EFE3C6' }
  ];
  var PANTS_COLORS = [
    { id: 'cream',   label: '크림',     hex: '#EFE3C6' },
    { id: 'charcoal',label: '차콜',     hex: '#333B42' },
    { id: 'khaki',   label: '카키',     hex: '#7A6240' },
    { id: 'forest',  label: '포레스트', hex: '#3D5648' }
  ];
  var BALL_COLORS = [
    { id: 'white',  label: '화이트', hex: '#FFFFFF' },
    { id: 'yellow', label: '옐로',   hex: '#FFF2A8' },
    { id: 'pink',   label: '핑크',   hex: '#FF9FB2' },
    { id: 'orange', label: '오렌지', hex: '#FFB067' },
    { id: 'mint',   label: '민트',   hex: '#9BE8D2' },
    { id: 'gold',   label: '골드',   hex: '#FFD34D' }
  ];
  var CLUBS = [
    { id: 'classic', label: '클래식 퍼시몬', desc: '천연목(감나무) 헤드', head: '#8B5A2B', shaft: '#6B4A2F', accent: '#D4AF37', grip: '#2E2118' },
    { id: 'emerald', label: '입문 우드',     desc: '에메랄드 도장 · 가벼운 입문용', head: '#0B3D2E', shaft: '#2C2F33', accent: '#D4AF37', grip: '#F8F4E8' },
    { id: 'gold',    label: '골드 티타늄',   desc: '골드 메탈 헤드',     head: '#D4AF37', shaft: '#3A3D42', accent: '#FFF1B8', grip: '#2E2118' },
    { id: 'carbon',  label: '카본 투어',     desc: '카본 샤프트 투어 스펙', head: '#23282E', shaft: '#4A525C', accent: '#C9643F', grip: '#C9643F' }
  ];

  /* ---------- v2.0 슈퍼크루 에디션: 투어 · 장비 컬렉션 ---------- */
  var TOURS = [
    { id: 1, key: 'A', name: '투어 1', course: '초급 코스', icon: '🥉', accent: '#2E8B6A', goal: 3,
      desc: '넓은 페어웨이 · 첫 트로피를 노려요', rewardCoins: 150 },
    { id: 2, key: 'B', name: '투어 2', course: '중급 코스', icon: '🥈', accent: '#3A6FA8', goal: 5,
      desc: '도그레그 · 벙커를 넘어 투어 2로', rewardCoins: 220 },
    { id: 3, key: 'C', name: '투어 3', course: '고급 코스', icon: '🥇', accent: '#B8892A', goal: 7,
      desc: '좁은 페어웨이 · 슈퍼크루 챔피언 도전', rewardCoins: 320 }
  ];
  /* 클럽 4종 · 공 4종 — 레벨 1~5 강화(코인 + 카드)로 파워/정확도/직진성/굴림이 좋아진다 */
  var GEAR_CLUBS = [
    { id: 'classic', key: 'club:classic', type: 'club', name: '클래식 퍼시몬', tier: 1, emblem: '🪵',
      desc: '천연목 감나무 헤드 · 균형형', stats: { power: 58, accuracy: 64, straight: 62, roll: 60 } },
    { id: 'emerald', key: 'club:emerald', type: 'club', name: '입문 우드', tier: 1, emblem: '🌿',
      desc: '가볍고 정확한 입문용', stats: { power: 48, accuracy: 74, straight: 68, roll: 58 } },
    { id: 'carbon', key: 'club:carbon', type: 'club', name: '카본 투어', tier: 2, emblem: '⚫',
      desc: '카본 샤프트 · 직진성 특화', stats: { power: 72, accuracy: 60, straight: 76, roll: 68 } },
    { id: 'gold', key: 'club:gold', type: 'club', name: '골드 티타늄', tier: 3, emblem: '🏆',
      desc: '골드 메탈 헤드 · 최대 파워', stats: { power: 82, accuracy: 56, straight: 64, roll: 66 } }
  ];
  var GEAR_BALLS = [
    { id: 'white', key: 'ball:white', type: 'ball', name: '화이트 솔리드', tier: 1, emblem: '⚪', hex: '#FFFFFF',
      desc: '기본 합성수지 · 표준', stats: { power: 50, accuracy: 66, straight: 66, roll: 60 } },
    { id: 'mint', key: 'ball:mint', type: 'ball', name: '에메랄드 우레탄', tier: 2, emblem: '🟢', hex: '#9BE8D2',
      desc: '우레탄 커버 · 잘 굴러가요', stats: { power: 56, accuracy: 60, straight: 70, roll: 74 } },
    { id: 'gold', key: 'ball:gold', type: 'ball', name: '골드 펄', tier: 2, emblem: '🟡', hex: '#FFD34D',
      desc: '펄 코팅 · 파워와 균형', stats: { power: 64, accuracy: 62, straight: 60, roll: 66 } },
    { id: 'pink', key: 'ball:pink', type: 'ball', name: '핑크 투어', tier: 2, emblem: '🌸', hex: '#FF9FB2',
      desc: '투어용 소프트 · 정확도 특화', stats: { power: 52, accuracy: 74, straight: 64, roll: 64 } }
  ];
  var GEAR_STATS = [
    { id: 'power', label: '파워', icon: '💥' },
    { id: 'accuracy', label: '정확도', icon: '🎯' },
    { id: 'straight', label: '직진성', icon: '📏' },
    { id: 'roll', label: '굴림', icon: '🌀' }
  ];
  var EQUIP_SPEC = {
    club: ['길이 ≤ 86cm', '무게 ≤ 600g', '헤드 천연목(감나무)'],
    ball: ['지름 60mm', '무게 80~95g', '합성수지']
  };
  var EQUIP_TIPS = {
    hat: '모자 팁 · 햇빛과 눈부심을 막아 주는 기본 장비예요',
    glove: '장갑 팁 · 그립 미끄럼을 막아 스윙을 안정시켜요',
    tee: '티 규격 · 높이 23mm · 지름 80mm (공거치대)',
    ball: '공 규격 · 지름 60±0.5mm · 무게 80~95g · 합성수지 · 경도 45~60 · 반사 65cm',
    club: '클럽 규격 · 성인 길이 86cm 이하 · 무게 600g 이하 · 라이각 65~72° · α 90(+1)° · β 0° 이상 · 보강재 8mm 이하'
  };

  /* ---------- 난이도별 3코스 (초급 · 중급 · 고급 · 각 9홀 Par 33) ---------- */
  /* traits: 페어웨이 넓이 배율(fwScale) · OB 여유(obExtra m) · 벙커 배율(bunkerScale) ·
     지형 언듈레이션(undulation 0~1) — buildHole(holeDef)에 그대로 전달됩니다. */
  var COURSES = {
    A: {
      id: 'A', key: 'beginner', name: '초급 코스', short: '초급', label: '초급', level: 1,
      desc: '넓은 평지 페어웨이 · 벙커 최소 · 완만한 직선 위주 — 입문·어르신 친화',
      total: 608, par: 33,
      holes: [[49, 3], [80, 4], [50, 3], [43, 3], [49, 3], [61, 4], [78, 4], [73, 4], [125, 5]],
      bends:   [0, 3, 0, -2, 0, -3, 4, 3, -5],
      elevs:   [0.4, 0.5, -0.2, 0.1, 0.3, 0.4, 0.6, 0.4, 0.8],
      traits:  { fwScale: 1.38, obExtra: 5.6, bunkerScale: 0.35, undulation: 0.15 }
    },
    B: {
      id: 'B', key: 'intermediate', name: '중급 코스', short: '중급', label: '중급', level: 2,
      desc: '완만한 오르막·내리막 · 도그레그 · 벙커 배치',
      total: 593, par: 33,
      holes: [[55, 3], [55, 3], [70, 4], [52, 3], [71, 4], [65, 4], [64, 4], [61, 3], [100, 5]],
      bends:   [0, -7, 9, 0, -8, 6, -6, 4, 10],
      elevs:   [0.4, 0.7, -0.3, 0.2, 0.7, 0.5, -0.4, 0.5, 1.0],
      traits:  { fwScale: 1.0, obExtra: 4.5, bunkerScale: 1.0, undulation: 0.55 }
    },
    C: {
      id: 'C', key: 'advanced', name: '고급 코스', short: '고급', label: '고급', level: 3,
      desc: '좁은 페어웨이 · 깊은 커브 · 강한 경사·언듈레이션 · 벙커·타이트한 OB',
      total: 558, par: 33,
      holes: [[64, 4], [41, 3], [102, 5], [56, 3], [62, 4], [44, 3], [61, 4], [52, 3], [76, 4]],
      bends:   [0, -12, 14, 5, -13, -7, 13, -9, 16],
      elevs:   [0.8, 1.3, -1.0, 0.6, 1.1, 0.9, -0.9, 0.8, 1.6],
      traits:  { fwScale: 0.78, obExtra: 3.2, bunkerScale: 1.5, undulation: 1.0 }
    }
  };
  var COURSE_ORDER = ['A', 'B', 'C'];
  var CLUBHOUSE = '파크게임 클럽하우스';

  /* ---------- 사계절 × 시간대 ---------- */
  var SEASONS = [
    { id: 'spring', label: '봄',  icon: '🌸', desc: '벚꽃 잎 흩날림 · 파스텔 핑크 나무' },
    { id: 'summer', label: '여름', icon: '🌿', desc: '짙은 신록 · 선명한 햇살' },
    { id: 'autumn', label: '가을', icon: '🍁', desc: '단풍 · 낙엽 파티클' },
    { id: 'winter', label: '겨울', icon: '❄️', desc: '눈송이 · 살짝 눈 덮인 언덕' }
  ];
  var TIMES = [
    { id: 'morning', label: '아침', icon: '🌅', desc: '은은한 살구빛 안개' },
    { id: 'day',     label: '낮',   icon: '☀️', desc: '맑은 하늘 · 화사한 잔디' },
    { id: 'sunset',  label: '노을', icon: '🌇', desc: '황금빛 석양 · 긴 그림자' },
    { id: 'night',   label: '야간', icon: '🌙', desc: '조명탑 점등 · 남색 밤하늘' }
  ];

  /* ---------- AI 골퍼 풀 (랜덤 매칭 10초 미충원 시 투입) ---------- */
  var AI_GOLFERS = [
    { name: '김파크', gender: 'm', age: 'youth',  skill: 0.88, color: '#7FD4F5' },
    { name: '강에메', gender: 'f', age: 'youth',  skill: 0.86, color: '#FF9FB2' },
    { name: '박클럽', gender: 'm', age: 'middle', skill: 0.82, color: '#FFD34D' },
    { name: '윤크림', gender: 'f', age: 'middle', skill: 0.80, color: '#C7A6FF' },
    { name: '최순자', gender: 'f', age: 'senior', skill: 0.78, color: '#9BE8D2' },
    { name: '이골드', gender: 'm', age: 'senior', skill: 0.74, color: '#FFB067' },
    { name: '서하늘', gender: 'f', age: 'child',  skill: 0.62, color: '#A5D8FF' },
    { name: '한민준', gender: 'm', age: 'child',  skill: 0.64, color: '#FFC2D1' },
    { name: '장버디', gender: 'm', age: 'youth',  skill: 0.84, color: '#B9E769' },
    { name: '오그린', gender: 'f', age: 'youth',  skill: 0.90, color: '#F7A8E8' },
    { name: '임테라', gender: 'f', age: 'senior', skill: 0.72, color: '#FFD8A8' },
    { name: '송티',   gender: 'm', age: 'middle', skill: 0.77, color: '#91A7FF' }
  ];

  /* ---------- 공식 용어 도감 ---------- */
  var TERMS = [
    { term: '어드레스', en: 'Address', cat: '스윙·자세', def: '공을 치기 위한 준비 자세. 무릎을 살짝 굽히고 상체를 앞으로 기울여 두 손으로 클럽을 잡고 공 뒤 정중앙에 정렬합니다.', rule: '기본 자세' },
    { term: '백스윙', en: 'Backswing', cat: '스윙·자세', def: '어드레스에서 클럽을 뒤로 들어 올리는 동작. 파워가 클수록 크게 올라갑니다.', rule: '스윙 3단계' },
    { term: '임팩트', en: 'Impact', cat: '스윙·자세', def: '클럽 헤드가 공에 정확히 닿는 순간.', rule: '스윙 3단계' },
    { term: '피니시', en: 'Finish', cat: '스윙·자세', def: '임팩트 후 클럽을 목표 방향으로 감아 올려 마무리하는 자세.', rule: '스윙 3단계' },
    { term: '스트로크', en: 'Stroke', cat: '스윙·자세', def: '클럽으로 공을 한 번 치는 행위. 공이 맞으면 1타로 계산합니다.', rule: '경기규칙 제17조' },
    { term: '헛스윙', en: 'Air shot', cat: '스윙·자세', def: '클럽이 공에 맞지 않고 지나간 경우. 공이 정지해 있으면 스트로크가 아니고, 공이 움직이면 스트로크입니다.', rule: '경기규칙 제17조②' },
    { term: '연습 스윙', en: 'Practice swing', cat: '스윙·자세', def: '스트로크 전 연습 동작. 1회는 허용되며 공에 맞으면 스트로크로 계산하고, 2회 이상은 매너위반입니다.', rule: '제15-2조④ · 부칙 3' },
    { term: '티샷', en: 'Tee shot', cat: '스윙·자세', def: '각 홀의 첫 번째 샷. 티잉 그라운드에서 칩니다.', rule: '경기규칙 제9조' },
    { term: '어프로치', en: 'Approach', cat: '스윙·자세', def: '그린을 향해 짧게 치는 샷.', rule: '경기 용어' },
    { term: '퍼팅', en: 'Putting', cat: '스윙·자세', def: '그린 위에서 홀컵에 넣기 위해 공을 굴리는 샷.', rule: '경기 용어' },

    { term: '티잉 그라운드', en: 'Teeing ground', cat: '코스·시설', def: '각 홀의 첫 샷을 치는 구역. 1.5m×1.5m~2.0m×2.0m이며 사방 티는 폭 100mm·두께 20mm 이상 고무판입니다.', rule: '검정규정 제8조·제9조' },
    { term: '티 (공거치대)', en: 'Tee', cat: '코스·시설', def: '티잉 그라운드에서 공을 올려놓는 받침. 규격은 높이 23mm·지름 80mm입니다.', rule: '검정규정 제7조④' },
    { term: '페어웨이', en: 'Fairway', cat: '코스·시설', def: '티잉 그라운드와 그린 사이, 잔디를 곱게 깎아 놓은 공략 구역입니다.', rule: '코스 구성' },
    { term: '러프', en: 'Rough', cat: '코스·시설', def: '페어웨이 바깥쪽의 잔디가 길게 자란 지역입니다.', rule: '코스 구성' },
    { term: '그린', en: 'Green', cat: '코스·시설', def: '홀컵이 있는 짧게 깎은 퍼팅 구역. 지름 5m 정도, 경사도 3% 내외(주변 10m ±15도 이내)입니다.', rule: '검정규정 제8조①5' },
    { term: '홀컵', en: 'Hole cup', cat: '코스·시설', def: '공을 넣는 구멍. 내경 200mm, 깊이 170mm 이상(울림판 상부 100mm), 외경 210mm(설치물 기준 220mm 내외)입니다.', rule: '검정규정 제8조·제9조' },
    { term: '깃대', en: 'Flagstick', cat: '코스·시설', def: '홀컵에 꽂는 막대. 길이 2000~2500mm, 지름 13mm, 높이 2m 이상이며 적색·백색 교차 도색입니다.', rule: '검정규정 제9조⑥' },
    { term: '깃발', en: 'Flag', cat: '코스·시설', def: '깃대에 다는 천. 400mm×300mm이며 코스 구분에 따라 초급은 적색, 중급은 청색, 고급은 금색 바탕에 글자를 넣습니다.', rule: '검정규정 제9조⑥' },
    { term: '홀 표지판', en: 'Hole sign', cat: '코스·시설', def: '400mm×300mm 내외. 코스명·홀명·파 수·거리를 표기하며 초급은 적색, 중급은 청색, 고급은 금색 바탕에 흑색 글자입니다.', rule: '검정규정 제9조③' },
    { term: 'OB 말뚝 · OB 선', en: 'OB stake & line', cat: '코스·시설', def: '흰색 말뚝(직경 40mm·길이 400mm)을 2~3m 간격으로 세우고 둘레에 5mm 두께의 OB 선을 두릅니다.', rule: '검정규정 제8조·제9조' },
    { term: 'OB', en: 'Out of Bounds', cat: '규칙·벌타', def: '코스 밖 구역. OB 말뚝과 OB 선 바깥으로 공이 나간 경우입니다.', rule: '경기규칙 제23조' },
    { term: 'OB 티', en: 'OB tee', cat: '코스·시설', def: 'OB 구제 시 2클럽 후방 반원 대신 이용할 수 있는 지정 티입니다.', rule: '경기규칙 제23조' },
    { term: '벙커', en: 'Bunker', cat: '코스·시설', def: '모래로 조성한 장애물 구역. 공이 빠지면 다음 샷의 파워가 줄어듭니다.', rule: '코스 구성' },
    { term: '도그레그', en: 'Dog-leg', cat: '코스·시설', def: '홀 방향이 휘어지는 홀. 휘어짐 135도 이상을 유지하며 직선 공략지점에 적색 OB 말뚝 1개를 설치합니다.', rule: '검정규정 제8조①5' },
    { term: '수리지', en: 'Ground under repair', cat: '코스·시설', def: '보수 중인 구역. 상단이 청색인 말뚝으로 표시하며 무벌타로 구제합니다.', rule: '검정규정 제8조·제9조' },
    { term: '해저드', en: 'Hazard', cat: '코스·시설', def: '벙커·물·수리지처럼 공략을 방해하는 장애 구역입니다.', rule: '코스 구성' },

    { term: '벌타', en: 'Penalty', cat: '규칙·벌타', def: '규칙 위반 시 더하는 타수. 파크골프의 모든 벌타는 2타입니다.', rule: '경기규칙 제8조' },
    { term: 'OB 벌타', en: 'OB penalty', cat: '규칙·벌타', def: 'OB는 +2벌타. 마지막 OB 말뚝·라인을 벗어난 추정 지점에서 2클럽 후방 반원(또는 OB 티)에서 다음 샷을 합니다.', rule: '경기규칙 제23조' },
    { term: '2클럽 후방 반원', en: 'Two-club semicircle', cat: '규칙·벌타', def: '기준 지점에서 클럽 길이 2개(약 1.72m)를 반지름으로 하는 뒤쪽 반원 안에 공을 놓는 구제 방법입니다.', rule: '경기규칙 제23조·제24조' },
    { term: '분실구', en: 'Lost ball', cat: '규칙·벌타', def: '3분 이내에 찾지 못한 공. +2벌타, 분실 추정 지점 기준 2클럽 후방 반원에서 다음 샷. 예비 공이 없으면 실격이며, 찾아도 분실구로 처리합니다.', rule: '경기규칙 제23조①·②' },
    { term: '언플레이어블', en: 'Unplayable', cat: '규칙·벌타', def: '+2벌타, 정지 지점 기준 2클럽(양팔 후방 반원)에서 다음 샷. 샷이 불가능한 지점이면 추가 벌타 없이 이전 샷 방향으로 이동합니다.', rule: '경기규칙 제24조' },
    { term: '오구 (뒤바뀐 공)', en: 'Wrong ball', cat: '규칙·벌타', def: '+2벌타, 타수 미가산, 동반자 공을 원위치. 둘 다 쳤으면 홀아웃까지 진행하고 각각 2벌타. 1번 홀 거치대의 공은 무벌타입니다.', rule: '경기규칙 제18조' },
    { term: '깃대 규정', en: 'Flagstick rule', cat: '규칙·벌타', def: '그린에서 깃대를 뽑지 않고 퍼팅해 깃대에 맞으면 2벌타. 깃대에 걸린 공은 10초 안에 컵인되어야 합니다.', rule: '경기규칙 제19조·제19-1조' },
    { term: '10초 룰', en: '10-second rule', cat: '규칙·벌타', def: '깃대에 걸린 공이 10초 안에 홀컵에 들어가야 컵인으로 인정됩니다.', rule: '경기규칙 제19-1조' },
    { term: '마커', en: 'Ball marker', cat: '규칙·벌타', def: '그린 위 공 위치를 표시하는 마커. 홀컵을 바라보고 공 뒤에 마크하며 클럽헤드 2개까지 이동할 수 있습니다. 세컨드 샷부터 20m 이내에서 요구할 수 있고, 마크 없이 집으면 2벌타(요구 불응은 부칙상 매너위반)입니다.', rule: '경기규칙 제21-1~21-4조' },
    { term: '매너위반', en: 'Etiquette breach', cat: '규칙·벌타', def: '경기 매너 규칙 위반. 연습 스윙 2회 이상, 마크 요구 불응 등이 해당합니다.', rule: '부칙 1·부칙 3' },
    { term: '실격', en: 'Disqualification', cat: '규칙·벌타', def: '합의 반칙(전원), 서명 누락·미제출·적게 기록, 연습 스트로크, 용구 위반, 경기 시작 후 도착, 컵인 없이 다음 홀 티샷(해당 홀 실격), 분실구 예비 공 없음 등.', rule: '경기규칙 제9조·제12조·제13조·제19-1조·제23조' },

    { term: '오너', en: 'Owner', cat: '점수·순위', def: '티샷 순서의 첫 번째 경기자. 첫 홀은 순서 뽑기로 정하고, 다음 홀부터는 전 홀 최저 타수자(동타 시 이전 홀 백카운트)가 오너가 됩니다.', rule: '경기규칙 제14조' },
    { term: '원구 우선', en: 'Original ball first', cat: '점수·순위', def: '티샷 이후에는 홀컵에서 가장 먼 공을 가진 경기자가 먼저 플레이합니다.', rule: '경기규칙 제14조' },
    { term: '컵인', en: 'Cup-in', cat: '점수·순위', def: '공이 홀컵에 들어가 멈춘 상태. 컵인 없이 다음 홀 티샷을 하면 해당 홀 실격입니다.', rule: '경기규칙 제19-1조' },
    { term: '홀아웃', en: 'Hole out', cat: '점수·순위', def: '공이 홀컵에 들어가 그 홀을 마치는 것.', rule: '경기 용어' },
    { term: '홀인원', en: 'Hole-in-one', cat: '점수·순위', def: '티샷 1타로 홀컵에 넣는 것. 1타로 홀을 마칩니다.', rule: '점수 명칭' },
    { term: '이글', en: 'Eagle', cat: '점수·순위', def: '기준타수보다 2타 적은 성적(파5에서 3타 등).', rule: '점수 명칭' },
    { term: '버디', en: 'Birdie', cat: '점수·순위', def: '기준타수보다 1타 적은 성적.', rule: '점수 명칭' },
    { term: '파', en: 'Par', cat: '점수·순위', def: '기준타수와 같은 타수. 파3·파4·파5가 있습니다.', rule: '검정규정 제8조' },
    { term: '보기', en: 'Bogey', cat: '점수·순위', def: '기준타수보다 1타 많은 성적.', rule: '점수 명칭' },
    { term: '더블보기', en: 'Double bogey', cat: '점수·순위', def: '기준타수보다 2타 많은 성적.', rule: '점수 명칭' },
    { term: '기준타수', en: 'Par 33', cat: '점수·순위', def: '1개 코스의 파 합계. 9홀은 파3 4개·파4 4개·파5 1개로 33타, 18홀은 66타(9홀 코스 2개)입니다.', rule: '검정규정 제8조①1' },
    { term: '홀 거리', en: 'Hole length', cat: '점수·순위', def: '티잉 그라운드 중앙에서 그린의 홀까지 거리. 파3 40~60m, 파4 60~100m, 파5 100~150m, 9홀 500~790m입니다.', rule: '검정규정 제8조①3' },
    { term: '백카운트', en: 'Back-count', cat: '점수·순위', def: '동타일 때 마지막 홀부터 거꾸로 6·3·1홀 타수를 비교해 순위를 정하는 방식입니다.', rule: '대회규정 제9조②' },
    { term: '서든데스', en: 'Sudden death', cat: '점수·순위', def: '동타일 때 한 홀씩 이어 쳐 승부를 가리는 연장 방식입니다.', rule: '대회규정 제9조②' },
    { term: '스코어카드', en: 'Scorecard', cat: '점수·순위', def: '홀별 타수와 합계를 적는 기록지. 경기자 4인의 서명란, 개인별 합계 타수란, 동반자 서명란, 공 색상을 기록합니다.', rule: '검정규정 제7조⑤' },
    { term: '심판', en: 'Referee', cat: '점수·순위', def: '경기 규정에 따라 OB·분실구·언플레이어블·벌타 등을 판정하고 고지하는 사람입니다.', rule: '심판 규정' }
  ];

  /* ---------- 공식 규칙 카드 ---------- */
  var RULES = [
    { id: 'r-base', title: '기본 벌타 2타', term: '벌타', text: '파크골프의 모든 벌타는 2타입니다.', ref: '경기규칙 제8조' },
    { id: 'r-ob', title: 'OB', term: 'OB', text: 'OB는 +2벌타. 마지막 OB 말뚝·라인을 벗어난 추정 지점을 기준으로 2클럽 후방 반원(또는 OB 티)에서 다음 샷. 그린 주변은 OB 라인을 우선하고 도그레그 홀은 적색 말뚝 안쪽을 기준으로 합니다.', ref: '경기규칙 제23조' },
    { id: 'r-lost', title: '분실구', term: '분실구', text: '3분 이내에 찾지 못하면 +2벌타. 분실 추정 지점 기준 2클럽 후방 반원에서 다음 샷. 예비 공이 없으면 실격이며, 찾아도 분실구로 처리합니다.', ref: '경기규칙 제23조①·②' },
    { id: 'r-unplayable', title: '언플레이어블', term: '언플레이어블', text: '+2벌타. 정지 지점 기준 2클럽(양팔 후방 반원)에서 다음 샷. 샷이 불가능한 지점이면 추가 벌타 없이 이전 샷 방향으로 이동합니다.', ref: '경기규칙 제24조' },
    { id: 'r-wrong', title: '오구 (뒤바뀐 공)', term: '오구', text: '+2벌타, 타수는 가산하지 않고 동반자 공을 원위치. 둘 다 쳤으면 홀아웃까지 진행하고 각각 2벌타. 1번 홀 거치대의 공은 무벌타입니다.', ref: '경기규칙 제18조' },
    { id: 'r-owner', title: '오너 · 티샷 순서', term: '오너', text: '첫 홀은 순서 뽑기로 정하고, 다음 홀부터는 전 홀 최저 타수자(동타 시 이전 홀 백카운트)가 먼저 칩니다. 티샷 후에는 홀컵에서 가장 먼 공부터 플레이합니다(원구 우선).', ref: '경기규칙 제14조' },
    { id: 'r-flag', title: '깃대 · 컵인 · 10초 룰', term: '깃대 규정', text: '그린에서 깃대를 뽑지 않고 퍼팅해 깃대에 맞으면 2벌타. 홀컵 2클럽 이내 동반자에게 알리고 우선 마크·컵인. 깃대에 걸린 공은 10초 안에 컵인되어야 하며, 컵인 없이 다음 홀 티샷을 하면 해당 홀 실격입니다.', ref: '경기규칙 제19조·제19-1조' },
    { id: 'r-marker', title: '마커 규칙', term: '마커', text: '홀컵을 바라보고 공 뒤에 마크하며 클럽헤드 2개까지 이동할 수 있습니다. 세컨드 샷부터 20m 이내에서 마크를 요구할 수 있고, 마크 없이 공을 집으면 2벌타(요구 불응은 부칙상 매너위반)입니다.', ref: '경기규칙 제21-1~21-4조' },
    { id: 'r-tie', title: '동타 · 백카운트', term: '백카운트', text: '동타일 때는 대회요강에 미리 공지한 방법(서든데스 또는 백카운트)으로 순위를 정합니다. 백카운트는 마지막 홀부터 거꾸로 6·3·1홀 타수를 비교합니다.', ref: '대회규정 제9조②' },
    { id: 'r-swing', title: '헛스윙 · 연습 스윙', term: '헛스윙', text: '헛스윙으로 공이 정지해 있으면 스트로크가 아니고, 공이 움직이면 스트로크입니다. 연습 스윙은 1회 허용하고 공에 맞으면 스트로크, 2회 이상은 매너위반입니다.', ref: '경기규칙 제17조②·제15-2조④·부칙 3' },
    { id: 'r-course', title: '코스 구성 · 기준타수', term: '기준타수', text: '9홀은 파3 4개·파4 4개·파5 1개로 기준타수 33타, 18홀은 66타입니다. 파3 40~60m, 파4 60~100m, 파5 100~150m, 9홀 총 500~790m입니다.', ref: '검정규정 제8조' },
    { id: 'r-dogleg', title: '도그레그 · 그린', term: '도그레그', text: '도그레그 홀은 휘어짐 135도 이상을 유지합니다. 그린은 지름 5m 정도, 경사도 3% 내외(그린 주변 10m ±15도 이내), 페어웨이 종방향 구배 15% 이내입니다.', ref: '검정규정 제8조①5' },
    { id: 'r-disq', title: '실격 사유', term: '실격', text: '합의 반칙(전원), 서명 누락·미제출·적게 기록, 연습 스트로크, 용구 위반, 경기 시작 후 도착, 컵인 없이 다음 홀 티샷(해당 홀 실격), 분실구 예비 공 없음.', ref: '경기규칙 제9조·제12조·제13조·제19-1조·제23조' },
    { id: 'r-manner', title: '매너 · 복장', term: '매너위반', text: '연습 스윙 2회 이상, 마크 요구 불응 등은 매너위반입니다. 복장·휴대품 제한(안면가리개·등산화 금지) 규정이 있습니다.', ref: '부칙 1 · 대회규정 제12조④' }
  ];

  /* ---------- 공식 용품 도감 ---------- */
  var EQUIPMENT = [
    { id: 'club', name: '파크골프 클럽', icon: '🏑', chips: ['길이 ≤ 86cm', '무게 ≤ 600g', '헤드 천연목(감나무)'],
      facts: ['성인 기준 길이 86cm 이하 · 무게 600g 이하', '샤프트 유리섬유·탄소섬유', '라이각 65~72°', '타구면 각도 α 90(+1)° · β 0° 이상', '타구면 보강재 두께 8mm 이하'], ref: '검정규정 제7조②' },
    { id: 'ball', name: '파크골프 공', icon: '⚪', chips: ['지름 60mm', '무게 80~95g', '합성수지'],
      facts: ['지름 60±0.5mm', '무게 80~95g', '합성수지 · 반사 65cm · 경도 45~60'], ref: '검정규정 제7조③ · [별표 제3호]' },
    { id: 'tee', name: '티 (공거치대)', icon: '📍', chips: ['높이 23mm', '지름 80mm'],
      facts: ['티잉 그라운드 사방 티: 폭 100mm · 두께 20mm 이상 고무판'], ref: '검정규정 제8조·제9조' },
    { id: 'marker', name: '공 마커', icon: '🔘', chips: ['그린 위 공 위치 표시'],
      facts: ['홀컵을 바라보고 공 뒤에 마크', '클럽헤드 2개까지 이동 가능', '마크 없이 집으면 2벌타'], ref: '경기규칙 제21-1~21-4조' },
    { id: 'glove', name: '장갑', icon: '🧤', chips: ['그립 미끄럼 방지'],
      facts: ['손에 맞는 장갑으로 그립을 안정시켜요'], ref: '용품 팁' },
    { id: 'hat', name: '모자 · 선글라스', icon: '🧢', chips: ['햇빛 차단'],
      facts: ['모자와 선글라스로 눈부심과 자외선을 줄여요'], ref: '용품 팁' },
    { id: 'flag', name: '깃대 · 홀컵', icon: '⛳', chips: ['깃대 2000~2500mm', '지름 13mm', '홀컵 내경 200mm', '깊이 170mm 이상'],
      facts: ['깃발 400mm × 300mm', '깃대 적색·백색 교차 도색 · 높이 2m 이상'], ref: '검정규정 제8조·제9조' },
    { id: 'obstake', name: 'OB 말뚝 · OB 선', icon: '🚩', chips: ['직경 40mm', '길이 400mm', '2~3m 간격', 'OB 선 5mm'],
      facts: ['흰색 말뚝으로 OB 구역 표시', '수리지 표시는 상단 청색 말뚝'], ref: '검정규정 제8조·제9조' },
    { id: 'sign', name: '홀 표지판', icon: '🪧', chips: ['400mm × 300mm 내외'],
      facts: ['코스명·홀명·파 수·거리 표기', '초급 적색 · 중급 청색 · 고급 금색 바탕에 흑색 글자'], ref: '검정규정 제9조③' }
  ];

  /* ---------- 심판 판정 멘트 ---------- */
  var REF_CALLS = {
    tee: '티샷 순서를 확인하세요. 오너부터 시작합니다!',
    ob: 'OB입니다! +2벌타, 2클럽 후방 반원에서 다음 샷',
    obTee: 'OB 티에서 다음 샷을 치세요. +2벌타입니다',
    lost: '분실구입니다! +2벌타, 추정 지점에서 2클럽 후방 반원',
    unplayable: '언플레이어블! +2벌타, 정지 지점에서 2클럽 후방 반원',
    wrongBall: '오구입니다! +2벌타, 타수 미가산 · 동반자 공 원위치',
    originalFirst: '원구 우선, 먼 공부터 진행하세요',
    flagOut: '깃대를 뽑았습니다. 10초 룰을 기억하세요',
    flagIn: '깃대를 세워 둔 채 퍼팅하면 2벌타입니다',
    mark: '마커 확인! 홀컵을 바라보고 공 뒤에 마크하세요',
    holeOut: '컵인! 홀아웃입니다',
    penalty: '+2벌타가 적용되었습니다',
    good: '나이스 샷!',
    green: '그린입니다. 퍼팅 준비하세요'
  };

  /* ---------- 샷 상황별 1줄 용어 배너 ---------- */
  var TERM_BANNERS = {
    address: { term: '어드레스', text: '공 뒤 정중앙에 클럽을 정렬한 준비 자세' },
    backswing: { term: '백스윙', text: '파워 게이지만큼 클럽을 뒤로 들어 올려요' },
    impact: { term: '임팩트', text: '클럽 헤드가 공에 정확히 닿는 순간!' },
    finish: { term: '피니시', text: '클럽을 감아 올려 마무리 자세' },
    tee: { term: '티잉 그라운드', text: '티 규격 높이 23mm · 지름 80mm — 첫 샷을 치는 구역' },
    fairway: { term: '페어웨이', text: '잔디를 곱게 깎은 공략 구역' },
    rough: { term: '러프', text: '페어웨이 바깥 긴 잔디 — 파워가 조금 줄어요' },
    bunker: { term: '벙커', text: '모래 장애 구역 — 다음 샷 파워가 줄어요' },
    green: { term: '그린', text: '지름 5m 정도의 퍼팅 구역' },
    dogleg: { term: '도그레그', text: '휘어짐 135도 이상 홀 — 안쪽을 노려 공략' },
    ob: { term: 'OB', text: 'OB +2벌타 · 2클럽 후방 반원(또는 OB 티)에서 다음 샷' },
    lost: { term: '분실구', text: '분실구 +2벌타 · 3분 내 미발견 · 예비 공 없으면 실격' },
    unplayable: { term: '언플레이어블', text: '언플레이어블 +2벌타 · 정지 지점에서 2클럽 후방 반원' },
    wrongBall: { term: '오구', text: '오구 +2벌타 · 타수 미가산 · 동반자 공 원위치' },
    originalFirst: { term: '원구 우선', text: '홀컵에서 가장 먼 공부터 플레이' },
    owner: { term: '오너', text: '전 홀 최저 타수자부터 — 동타 시 백카운트' },
    marker: { term: '마커', text: '홀컵 바라보고 공 뒤에 마크 · 클럽헤드 2개까지 이동' },
    flag: { term: '깃대', text: '뽑지 않고 퍼팅해 맞으면 2벌타 · 걸린 공은 10초 룰' },
    cupIn: { term: '컵인', text: '컵인 없이 다음 홀 티샷을 하면 해당 홀 실격' },
    holeOut: { term: '홀아웃', text: '컵인 후 그 홀 종료' }
  };

  var STORE_TITLE = '파크게임 · 남녀노소 리얼 파크골프게임';
  var APP_NAME = '파크게임';
  var APP_ID = 'com.khslab.parkgame';
  var VERSION = '2.1.1';
  var SUPABASE = {
    url: 'https://jkpmnczmtgznkpdmziun.supabase.co',
    key: 'sb_publishable_eoblh_OVG75tSOKYXiPbUg_V2UdWUMv',
    roomPrefix: 'PGAME',          // 랜덤 매칭 예약 방 코드 접두어 (PGAME + 1자 = 6자)
    friendPrefix: 'PG',           // v2.1 친구 방 코드 접두어 (PG + 4자리 숫자/대문자 = 6자, 예: PG4829)
    rankingRoom: 'PGMRK1'          // 전국 랭킹전 예약 방 코드
  };

  /* ---------- v2.1 이용 가이드 (도감 상단 서브탭 · 큰 글씨·쉬운 말 카드 5장) ---------- */
  var GUIDE_VIDEO_URL = '';   // 유튜브 쇼츠/가이드 영상 주소를 나중에 여기에 1줄로 넣으면 카드에서 바로 열려요
  var GUIDES = [
    {
      id: 'shot', icon: '🎯', title: '샷 & 커브 조작법',
      lead: '중앙 원형 샷 버튼 하나로 파워 → 타이밍 → 휘어치기까지!',
      steps: [
        '중앙 아래 원형 [샷] 버튼을 꾹 누르면 파워가 차올라요. 떼는 순간 스윙!',
        '버튼 위 가로 타이밍 바의 바늘이 한가운데 PERFECT에 올 때 떼면 완벽 스트레이트! (NICE·GOOD·MISS 순으로 오차가 커져요)',
        '샷 버튼 좌우 ◀ DRAW / FADE ▶ 칩을 누르거나 드래그하면 공이 왼쪽·오른쪽으로 휘어 나가요.',
        '오른쪽 세로 게이지(44px)를 직접 탭하거나 위아래로 드래그해 세기를 미리 맞춘 뒤 샷 버튼을 짧게 탭해도 발사돼요.'
      ]
    },
    {
      id: 'putting', icon: '🟩', title: '퍼팅 격자 & 깃대 뽑기',
      lead: '그린에서 흐르는 경사 점을 읽고, 깃대를 뽑고 퍼팅해요!',
      steps: [
        '남은 거리 18m 이하이거나 그린 위에 오르면 자동으로 퍼터/어프로치 모드로 바뀌어요.',
        '그린 위 반투명 격자와 흐르는 빛 점은 경사가 흐르는 방향을 보여줘요. 점이 흐르는 쪽으로 공이 휘어요.',
        '우상단 [깃대 뽑기] 버튼을 꼭 누르세요! 깃대를 뽑지 않고 퍼팅해 맞으면 +2벌타예요.',
        '홀컵에 공이 들어가면 컵인! 깃대는 다음 홀에서 자동으로 다시 꽂혀요.'
      ]
    },
    {
      id: 'gear', icon: '🪙', title: '코인·가방·장비 강화',
      lead: '라운딩하고 모은 코인·카드로 클럽과 공을 Lv.1 → Lv.5까지 강화!',
      steps: [
        '처음 시작하면 코인 300개와 클럽 4종·공 4종 Lv.1을 갖고 시작해요.',
        '라운딩 완료·입상(1~3위)·대회 참가 보상으로 코인과 랜덤 장비 카드가 들어와요.',
        '보상 가방 게이지가 100%가 되면 상자 1개! 보상 가방을 열면 코인 150~250개와 카드 3~4장을 받아요.',
        '[내 골퍼] 탭의 🏆 장비 래커룸에서 카드+코인으로 강화하고 장착하면 파워·정확도(PERFECT 존 폭)·직진성·굴림이 실제 샷에 반영돼요.'
      ]
    },
    {
      id: 'friend', icon: '👥', title: '방번호로 2~4명 친구 같이 치기',
      lead: '방 만들기 → 6자리 방번호 복사/공유 → 친구 입장 → 방장 시작!',
      steps: [
        '로비 [🏠 친구 방 만들기]를 누르면 PG4829 같은 6자리 방번호가 바로 만들어져요.',
        '[📋 방번호 복사] 또는 [📤 친구 초대 공유]로 친구에게 방번호를 보내세요.',
        '친구는 로비 [🔑 방번호로 입장]에서 방번호를 입력해 들어오면 대기실이 2초마다 실시간으로 갱신돼요. (최대 4명 · 5번째는 정원이 4명 모두 찼어요 안내)',
        '2~4명 그대로 시작하거나 빈자리 AI 채우기를 켤 수 있어요. 방장이 [🚀 게임 시작]을 누르면 모두 같은 코스·같은 홀로 동시 출발!',
        '플레이 중에는 각자 자기 폰에서 치고, 홀을 마칠 때마다 좌상단 실시간 순위 칩(금·은·동)과 결과표에 타수·홀 진행도가 공유돼요.'
      ]
    },
    {
      id: 'video', icon: '🎬', title: '영상 가이드 (준비 중)',
      lead: '짧은 영상으로 조작법을 따라 하는 가이드가 곧 올라와요.',
      steps: [
        '영상 가이드는 유튜브 쇼츠로 만들고 있어요. 준비되면 이 카드에서 바로 열려요.',
        '그동안은 위 4개 카드와 [용어·규칙·용품 도감]에서 궁금한 내용을 확인해 주세요.'
      ]
    }
  ];

  var DATA = {
    VERSION: VERSION, APP_NAME: APP_NAME, STORE_TITLE: STORE_TITLE, APP_ID: APP_ID,
    PORTRAITS: PORTRAITS, GENDERS: GENDERS, AGES: AGES,
    HAT_TYPES: HAT_TYPES, HAT_COLORS: HAT_COLORS, VEST_COLORS: VEST_COLORS,
    PANTS_COLORS: PANTS_COLORS, BALL_COLORS: BALL_COLORS, CLUBS: CLUBS,
    TOURS: TOURS, GEAR_CLUBS: GEAR_CLUBS, GEAR_BALLS: GEAR_BALLS, GEAR_STATS: GEAR_STATS,
    EQUIP_SPEC: EQUIP_SPEC, EQUIP_TIPS: EQUIP_TIPS,
    COURSES: COURSES, COURSE_ORDER: COURSE_ORDER, CLUBHOUSE: CLUBHOUSE,
    SEASONS: SEASONS, TIMES: TIMES,
    AI_GOLFERS: AI_GOLFERS, TERMS: TERMS, RULES: RULES, EQUIPMENT: EQUIPMENT,
    REF_CALLS: REF_CALLS, TERM_BANNERS: TERM_BANNERS, SUPABASE: SUPABASE,
    GUIDES: GUIDES, GUIDE_VIDEO_URL: GUIDE_VIDEO_URL
  };

  global.PG_DATA = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
