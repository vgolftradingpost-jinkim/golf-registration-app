/* ================================================================
   rules.js — 매핑 규칙 / 폼 기본값 / 공용 헬퍼
   단일 소스: docs/data_analysis.md §7-3, §7-1 과 동기화
   v12 (2026-05-30) 모듈 분리
   v23 (2026-11-27) Single Iron 타입 — types / singleIronNumbers / wedgeNumbers,
                    normalizeIronNumber() / isWedgeNumber()
   ================================================================ */

const RULES = {
  // Flex 코드 → SPEC 전체 표기 (docs §7-3 과 일치)
  flexMap: {
    '-':    '',
    'R':    'Regular-flex',
    'S':    'Stiff-flex',
    'R(S)': 'Stiff/Regular-flex',
    'X':    'eXtra stiff-flex',
    'L':    'Ladies-flex',
    'A':    'A(Senior)-flex',
    'Uni':  'Uniflex',
    'W':    'Wedge-flex'
  },
  // Wood/Hybrid 클럽 번호별 표준 loft (degrees)
  loftTable: {
    Wood: {
      Men:   { '2W':12.0,'3W':15.0,'4W':17.0,'5W':18.5,'7W':21.5,'9W':25.0 },
      Women: { '2W':14.0,'3W':16.5,'4W':18.5,'5W':20.5,'7W':23.5,'9W':27.0 }
    },
    Hybrid: {
      Men:   { '2H':17.0,'3H':19.5,'4H':22.0,'5H':24.5,'6H':27.5,'7H':30.5 },
      Women: { '2H':19.5,'3H':21.5,'4H':24.0,'5H':26.5,'6H':29.5,'7H':32.0 }
    }
  },
  // (v23) TYPE 목록 — 단일 소스. 촬영 Type / 편집 Type / 목록 수정 모달이 모두 여기를 참조.
  //   단품 아이언은 'Single Iron' (Shopify 타입 정리 2026-11-26). 'Etc' 는 액세서리·수수료용.
  types: ['Driver', 'Wood', 'Hybrid', 'Iron Set', 'Single Iron', 'Wedge', 'Putter', 'Full Set', 'Etc'],
  // (v23) Single Iron 번호 선택지 (TITLE '#7 Iron', SPEC '#7 Single Iron')
  singleIronNumbers: ['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8', '#9'],
  // (v23) Wedge 번호 선택지 — loft 는 선택지 표시용 참고값(degrees 자동채움 없음)
  //   '#10(PW)' / '#11(AW)' 는 TITLE 에 로프트를 붙이지 않고 SPEC 에만 표기
  wedgeNumbers: [
    { v: 'PW', loft: 46.0 }, { v: 'AW', loft: 52.0 }, { v: 'GW', loft: 52.0 },
    { v: 'SW', loft: 56.0 }, { v: 'LW', loft: 60.0 },
    { v: '#10(PW)', loft: null }, { v: '#11(AW)', loft: null }
  ],
  // AI 응답 club_type → 내부 TYPE 정규화
  typeNormalize: {
    'driver': 'Driver', 'wood': 'Wood', 'hybrid': 'Hybrid',
    'iron set': 'Iron Set', 'iron': 'Iron Set',
    'single iron': 'Single Iron', 'utility iron': 'Single Iron', 'driving iron': 'Single Iron',
    'wedge': 'Wedge', 'putter': 'Putter',
    'full set': 'Full Set', 'etc': 'Etc'
  },
  // 브랜드 표기 정규화 (소문자 → 공식 표기) — docs §7-1
  brandNormalize: {
    'taylormade': 'TaylorMade', 'taylor made': 'TaylorMade', 'taylormde': 'TaylorMade',
    'callaway': 'Callaway', 'callway': 'Callaway',
    'titleist': 'Titleist',
    'xxio': 'XXIO',
    'honma': 'HONMA',
    'mizuno': 'Mizuno',
    'ping': 'PING',
    'odyssey': 'Odyssey',
    'cleveland': 'Cleveland',
    'cobra': 'COBRA',
    'bridgestone': 'Bridgestone',
    'yamaha': 'YAMAHA',
    'nike': 'NIKE',
    'prgr': 'PRGR',
    'wilson': 'Wilson',
    'adams': 'ADAMS',
    'scotty cameron': 'Scotty Cameron',
    'srixon': 'SRIXON',
    'yonex': 'YONEX',
    'pxg': 'PXG'
  },
  // Condition select 값 → SPEC 접미사 매핑
  conditionMap: {
    '(New)':       { spec: '** Brand New' },
    '(Like new)':  { spec: '** Like new' },
    '(Scratches)': { spec: '** Minor scratches, but no impact on performance' },
    '(Dent)':      { spec: '** Minor dent on the head' }
  }
};

/* 헬퍼: 브랜드 정규화 (대소문자 무시, 알려진 표기로 변환) */
function normalizeBrand(raw) {
  if (!raw) return '';
  const key = String(raw).trim().toLowerCase();
  return RULES.brandNormalize[key] || String(raw).trim();
}

/* ================================================================
   TITLE FLEX 표기 규칙 — 단일 소스 (v21, 2026-08-22)
   1) Women(여성 클럽)이면 flex 'L'을 TITLE에 표기하지 않는다
      (Women 태그로 Ladies 사양이 이미 드러나므로 중복 표기)
   2) flex 'A'는 TITLE에 'A(Senior)'로 표기한다
      (R/S/R(S)/X/Uni 등 다른 flex는 기존 표기 유지)
   3) '-'(N/A)와 'W'(Wedge-flex)는 기존대로 항상 생략
   ⚠ TITLE의 flex 표기를 바꿀 때는 반드시 이 두 함수만 수정할 것.
     index.html(regenerateFields)·export.js가 모두 여기를 참조한다.
   ================================================================ */
const TITLE_FLEX_OMIT  = ['', '-', 'W'];            // 항상 생략하는 flex
const TITLE_FLEX_LABEL = { 'A': 'A(Senior)' };      // 특수 표기 flex
/* TITLE 앞 2개 세그먼트({Brand} {TYPE} / {Model})는 태그 판정에서 제외 */
const TITLE_TAG_START  = 2;

/* flex 코드 → TITLE에 넣을 문자열 (빈 문자열이면 표기 생략) */
function titleFlexLabel(flex, gender) {
  const f = String(flex ?? '').trim();
  if (TITLE_FLEX_OMIT.includes(f)) return '';
  if (f === 'L' && gender === 'Women') return '';   // 규칙 1
  return TITLE_FLEX_LABEL[f] || f;                  // 규칙 2 / 그 외 원본
}

/* 이미 만들어진 TITLE 문자열을 현재 규칙으로 교정
   - 구 규칙으로 저장된 항목·수기 편집분을 Export 시점에 맞춰 주기 위함
   - ' / ' 세그먼트 단위로만 판정 → 모델명·도수 등에는 영향 없음
   - Condition 접미사(' * *CHECK' 등)는 잘라 두고 원형 그대로 복원 */
function normalizeTitleTags(title, gender) {
  const raw = String(title ?? '');
  if (!raw) return raw;
  const cut  = raw.indexOf(' * ');                  // condition 접미사 분리
  const body = cut >= 0 ? raw.slice(0, cut) : raw;
  const tail = cut >= 0 ? raw.slice(cut) : '';
  const parts = body.split(' / ');
  const fixed = [];
  parts.forEach((seg, i) => {
    const base = seg.trim();
    if (i < TITLE_TAG_START) { fixed.push(seg); return; }
    if (base === 'L' && gender === 'Women') return;             // 규칙 1
    fixed.push(TITLE_FLEX_LABEL[base] || seg);                  // 규칙 2
  });
  return fixed.join(' / ') + tail;
}

/* ================================================================
   SINGLE IRON 번호 규칙 — 단일 소스 (v23, 2026-11-27)
   04 scrapping_mapping/shared/common/single_iron.py 와 같은 규칙
   - '7' / '#7' / '7I' / 'I7' / '７Ｉ' / '7 iron' → '#7'
   - 'PW'/'P', 'AW'/'A', 'SW'/'S', 'GW'/'G', 'LW' → 웨지 번호
     (단독 'L' 은 Ladies flex 와 혼동되므로 제외)
   - '#10' → '#10(PW)', '#11' → '#11(AW)'  (웨지)
   ================================================================ */
const WEDGE_LETTER_MAP = { 'PW':'PW','P':'PW','AW':'AW','A':'AW','SW':'SW','S':'SW','GW':'GW','G':'GW','LW':'LW' };

/* 번호 문자열 → 정규화된 번호 ('#7' / 'PW' / '#10(PW)' …). 판별 불가면 '' */
function normalizeIronNumber(raw) {
  if (raw == null) return '';
  let s = String(raw).normalize('NFKC').toUpperCase().trim();
  if (!s) return '';
  s = s.replace(/SINGLE\s*(IRON|IORN)/g, '').replace(/\bIRON\b/g, '').replace(/\s+/g, '');
  if (/^#10\(PW\)$/.test(s)) return '#10(PW)';
  if (/^#11\(AW\)$/.test(s)) return '#11(AW)';
  if (WEDGE_LETTER_MAP[s]) return WEDGE_LETTER_MAP[s];
  const m = s.match(/^#?(\d{1,2})I?$/) || s.match(/^I(\d{1,2})$/);
  if (!m) return '';
  const n = parseInt(m[1], 10);
  if (n >= 1 && n <= 9) return '#' + n;
  if (n === 10) return '#10(PW)';
  if (n === 11) return '#11(AW)';
  return '';
}

/* 정규화된 번호가 웨지로 보내야 하는 번호인지 */
function isWedgeNumber(num) {
  const n = normalizeIronNumber(num);
  return !!n && RULES.wedgeNumbers.some(w => w.v === n);
}

/* ================================================================
   저장 데이터 변환 — 순수 함수 (v23, 2026-11-27)
   옛 'Etc' 단품 아이언 항목 → 'Single Iron' (웨지 번호면 'Wedge')
   대상: type==='Etc' 이고 TITLE/SPEC/MODEL 에 'Single Iron'·'Single iorn'·'#숫자' 가 있는 항목
   (그 외 Etc — 액세서리 등 — 는 그대로)
   반환: 변환된 새 객체, 대상이 아니면 null. 원본 객체는 건드리지 않는다.
   ================================================================ */
const MIG_SI_TEXT  = /single\s*(iron|iorn)/i;
const MIG_HASH_NUM = /#\s?\d{1,2}\b/;
// '#7 Single Iron' / '7 Single iorn' / 'PW Single Iron'
const MIG_NUM_BEFORE = /(#?\s?\d{1,2}|PW|AW|SW|GW|LW)\s*single\s*(iron|iorn)/i;
// 'Single iorn #8'
const MIG_NUM_AFTER  = /single\s*(iron|iorn)\s*(#\s?\d{1,2})/i;
const MIG_DEG_SEG    = /^\d{1,2}\.\d$/;                 // 옛 TITLE 의 도수 세그먼트 '26.0'

/* 문자열에서 번호 토큰을 찾아 정규화 ('' = 없음) */
function migFindNumber(s) {
  const str = String(s || '');
  let m = str.match(MIG_NUM_BEFORE);
  if (m) return normalizeIronNumber(m[1]);
  m = str.match(MIG_NUM_AFTER);
  if (m) return normalizeIronNumber(m[2]);
  m = str.match(MIG_HASH_NUM);
  if (m) return normalizeIronNumber(m[0]);
  return '';
}

/* 모델명/세그먼트에서 번호·단품 표기 제거 */
function migStripNumber(s) {
  return String(s || '')
    .replace(MIG_NUM_BEFORE, ' ').replace(MIG_NUM_AFTER, ' ')
    .replace(/#\s?\d{1,2}\b/g, ' ').replace(MIG_SI_TEXT, ' ')
    .replace(/\s{2,}/g, ' ').trim();
}

function migrateEntryV23(e) {
  if (!e || e.type !== 'Etc') return null;
  const title = String(e.title || ''), spec = String(e.spec || ''), model = String(e.model || '');
  const hay = title + ' | ' + spec + ' | ' + model;
  if (!(MIG_SI_TEXT.test(hay) || MIG_HASH_NUM.test(hay))) return null;

  // TITLE 분해: condition 접미사(' * …')는 떼어 두었다가 복원
  const cut  = title.indexOf(' * ');
  const body = cut >= 0 ? title.slice(0, cut) : title;
  const tail = cut >= 0 ? title.slice(cut) : '';
  const parts = body.split(' / ');

  // 번호 찾기: TITLE 세그먼트(2번째 이후) → MODEL 세그먼트 → SPEC → MODEL 필드
  let num = '', numIdx = -1, degIdx = -1;
  parts.forEach((seg, i) => {
    if (i < 2) return;
    const s = seg.trim();
    if (MIG_DEG_SEG.test(s)) { if (degIdx < 0) degIdx = i; return; }
    // 웨지 표기는 두 글자(PW/AW/SW/GW/LW)만 — 단독 'S'/'A' 는 flex 세그먼트이므로 제외
    if (numIdx < 0 && (MIG_SI_TEXT.test(s) || MIG_HASH_NUM.test(s) || /^(PW|AW|SW|GW|LW)$/i.test(s))) {
      const n = migFindNumber(s) || normalizeIronNumber(s);
      numIdx = i; if (n) num = n;
    }
  });
  let modelSegHadNum = false;
  if (parts[1] && (MIG_SI_TEXT.test(parts[1]) || MIG_HASH_NUM.test(parts[1]))) {
    if (!num) num = migFindNumber(parts[1]);
    parts[1] = migStripNumber(parts[1]) || parts[1];
    modelSegHadNum = true;
  }
  if (!num) num = migFindNumber(spec) || migFindNumber(model);

  const newType = (num && isWedgeNumber(num)) ? 'Wedge' : 'Single Iron';
  const deg = degIdx >= 0 ? parts[degIdx].trim() : '';

  // 1) 첫 세그먼트 '{Brand} Etc' → '{Brand} {newType}'
  if (/\bEtc\b/.test(parts[0])) parts[0] = parts[0].replace(/\bEtc\b/, newType);

  // 2) 번호/도수 세그먼트 교체
  let token = '';
  if (newType === 'Single Iron') token = num ? `${num} Iron` : '';          // 로프트 미표기
  else token = (deg && !num.startsWith('#')) ? `${num}(${deg})` : num;      // PW(46.0) / #10(PW)
  const drop = new Set();
  if (numIdx >= 0) {
    if (token) parts[numIdx] = token; else drop.add(numIdx);
    if (degIdx >= 0) drop.add(degIdx);                       // 도수는 번호 토큰에 흡수/미표기
  } else if (degIdx >= 0) {
    if (token) parts[degIdx] = token; else drop.add(degIdx);
  } else if (token && modelSegHadNum) {
    parts.splice(2, 0, token);                               // 모델 세그먼트에서 뺀 번호를 바로 뒤에
  }
  const newTitle = parts.filter((_, i) => !drop.has(i)).join(' / ') + tail;

  // 3) SPEC: 번호 표기 정규화 (Single Iron '#7 Single Iron' / Wedge 'PW')
  const specTok = newType === 'Single Iron' ? `${num} Single Iron` : num;
  let newSpec = spec;
  if (num) {
    if (MIG_NUM_BEFORE.test(newSpec))      newSpec = newSpec.replace(MIG_NUM_BEFORE, specTok);
    else if (MIG_NUM_AFTER.test(newSpec))  newSpec = newSpec.replace(MIG_NUM_AFTER, specTok);
  } else {
    newSpec = newSpec.replace(/,\s*single\s*(iron|iorn)\b/i, '');
  }

  return Object.assign({}, e, {
    type: newType,
    title: newTitle,
    spec: newSpec,
    model: migStripNumber(model) || model
  });
}

/* ================================================================
   FORM_DEFAULTS — 편집 폼 기본값
   ================================================================ */
const FORM_DEFAULTS = {
  type: 'Driver',
  flex: 'R',           // 기본 flex (Wedge/Putter는 별도 '-'로 강제)
  flexNullable: '-',   // Wedge/Putter 진입 시 강제 flex
  shaftMaterial: 'Graphite',
  putterLength: '34"',
  gender: 'Men',
  handed: 'Right',
  grip: 'Standard'
};

/* 하위 호환: 기존 코드에서 LOFT_TABLE 직접 참조 사용 */
const LOFT_TABLE = RULES.loftTable;

/* ================================================================
   (v25) 음성 입력 규칙 — 단일 소스
   계획서: docs/improve-plan_voice-input_20261127.md
   PoC 실기기 1·2차(2026-11-27) 결과로 정리. 오인식 별칭을 늘릴 때는 여기만 고칠 것.
   ================================================================ */
/* Claude 모델 — 서비스 종료 모델은 앱 시작 시 기본 모델로 자동 교체 (2026-06-15 Sonnet 4 종료 사고) */
const CLAUDE_DEFAULT_MODEL = 'claude-sonnet-4-6';
const CLAUDE_MODELS = [
  { v: 'claude-sonnet-4-6',         label: 'Claude Sonnet 4.6 (Recommended)' },
  { v: 'claude-sonnet-5-5',         label: 'Claude Sonnet 5.5' },
  { v: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5 (Fast)' },
  { v: 'claude-opus-4-6',           label: 'Claude Opus 4.6 (Best)' },
];
const CLAUDE_RETIRED_MODELS = ['claude-sonnet-4-20250514', 'claude-opus-4-20250514', 'claude-opus-4-1-20250805', 'claude-3-7-sonnet-20250219',
  'claude-3-5-sonnet-20241022', 'claude-3-5-sonnet-20240620', 'claude-3-5-haiku-20241022', 'claude-3-haiku-20240307', 'claude-3-opus-20240229'];

const VOICE = {
  defaultLang: 'ko-KR',
  /* 받아쓰기 오인식 → 교정 (정규식, 순서대로 적용 — 앱 내 매칭 전용, Claude 에는 원문을 보냄) */
  sttAlias: [
    [/\b(route|rout|would)\b/g, 'wood'],
    [/\b(plex|flecks|flax)\b/g, 'flex'],
    [/\b(steve|steph|stiffs|stiffed)\b/g, 'stiff'],
    [/\b(veggie|wedgie|wedgy)\b/g, 'wedge'],
    [/\b(shopping|shot|shaped|chaft)\b/g, 'shaft'],
    [/\b(tennessee|ten say|tense a|10 day|10-day|ten day)\b/g, 'tensei'],
    [/\b(seem|sym)\b/g, 'sim'],
    [/\b(crawfish|grapple|graphic)\b/g, 'graphite'],
    [/\b(jealous|zeros|zealous)\b/g, 'zelos'],
    [/\b(prozellos|pro zellos|prozelos)\b/g, 'pro zelos'],
    [/\bwoman\b/g, 'women'],
    // 한국어 받아쓰기 — 용어
    [/스티브|스티프|스틱/g, ' stiff '], [/레귤러/g, ' regular '], [/시니어/g, ' senior '], [/레이디스|레이디/g, ' ladies '],
    [/엑스트라/g, ' extra '], [/플렉스|플렉/g, ' flex '], [/샤프트는|샤프트|샤트/g, ' shaft '],
    [/드라이버/g, ' driver '], [/우드/g, ' wood '], [/하이브리드|유틸리티|유틸/g, ' hybrid '], [/아이언/g, ' iron '], [/웨지/g, ' wedge '], [/퍼터/g, ' putter '],
    [/그라파이트|그라파이/g, ' graphite '], [/스틸/g, ' steel '], [/왼손|레프티/g, ' left '], [/여성용|여성/g, ' women '],
    [/텐세이|텐셋/g, ' tensei '], [/벤투스/g, ' ventus '], [/다이아마나/g, ' diamana '], [/모두스/g, ' modus '], [/다이나믹 ?골드/g, ' dynamic gold '],
    [/스피더/g, ' speeder '], [/복희|보키/g, ' vokey '],
    // 한국어 속 영어 숫자 ("쓰리우드" = three wood)
    [/원(?=\s*(wood|hybrid|iron| 번))/g, ' 1 '], [/쓰리/g, ' 3 '], [/파이브/g, ' 5 '], [/세븐/g, ' 7 '], [/나인/g, ' 9 '], [/식스/g, ' 6 '], [/에잇/g, ' 8 '],
  ],
  /* 한글 브랜드명 → DB 표기 (앱 내 매칭 전용. 2차 테스트에서 한국어 브랜드 로컬 인식 0/8이었음) */
  koBrandAlias: [
    [/테일러\s?메이드/g, 'TaylorMade'], [/캘러\s?웨이|켈러웨이|캘러워이/g, 'Callaway'], [/타이틀\s?리스트/g, 'Titleist'],
    [/젝시오/g, 'XXIO'], [/(^|\s)핑(?=\s|$)/g, '$1PING'], [/미즈노/g, 'Mizuno'], [/오디세이/g, 'Odyssey'], [/혼마/g, 'HONMA'],
    [/클리브\s?랜드|클리블랜드/g, 'Cleveland'], [/코브라/g, 'Cobra'], [/브리지\s?스톤|브릿지\s?스톤/g, 'Bridgestone'], [/야마하/g, 'YAMAHA'],
    [/윌슨/g, 'Wilson'], [/나이키/g, 'NIKE'], [/스카티\s?카메론|스코티\s?카메론/g, 'Scotty Cameron'], [/아담스/g, 'ADAMS'],
    [/스릭슨/g, 'SRIXON'], [/요넥스/g, 'YONEX'], [/투어\s?엣지/g, 'Tour Edge'], [/피엑스지/g, 'PXG'], [/맥그리거/g, 'MacGregor'],
    [/던롭/g, 'DUNLOP'], [/마제스티/g, 'Majesty'], [/온오프/g, 'ONOFF'], [/다이와/g, 'DAIWA'], [/마루망/g, 'Maruman'],
    [/미우라/g, 'MIURA'], [/벤\s?호건/g, 'Ben Hogan'], [/카타나/g, 'KATANA'], [/포틴/g, 'Fourteen'], [/프로기아|프로기어/g, 'PRGR'],
  ],
  numWords: { zero:0, oh:0, one:1, two:2, to:2, too:2, three:3, four:4, for:4, five:5, six:6, seven:7, eight:8, nine:9,
    ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19,
    twenty:20, thirty:30, forty:40, fourty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 },
  koCount: { 하나:1, 한:1, 둘:2, 두:2, 셋:3, 세:3, 넷:4, 네:4, 다섯:5, 여섯:6, 일곱:7, 여덟:8, 아홉:9, 열:10 },
  letterWords: { ex:'x', eks:'x', eye:'i', bee:'b', cee:'c', see:'c', dee:'d', gee:'g', jay:'j', kay:'k', el:'l', em:'m', en:'n',
    pee:'p', pea:'p', cue:'q', ar:'r', are:'r', ess:'s', tee:'t', tea:'t', vee:'v', zee:'z', zed:'z', oh:'o' },
  noiseWords: ['driver','drivers','wood','woods','fairway','hybrid','hybrids','utility','rescue','iron','irons','set','wedge','wedges','putter',
    'degree','degrees','loft','shaft','flex','the','a','an','uh','um','and','its','it','is','그리고','도'],
  /* 플렉스 발음 — 앞쪽이 우선 (stiff regular 이 stiff 보다 먼저) */
  flexSpoken: [
    ['R(S)', ['stiff regular', 'regular stiff', 'sr', 's r', 'firm', '에스알']],
    ['X',    ['extra stiff', 'x stiff', 'tour x', 'x', 'ex', '엑스']],
    ['S',    ['stiff', 'stif', 's', 'ess', '에스']],
    ['R',    ['regular', 'reg', 'r', 'are', '알']],
    ['L',    ['ladies', 'lady', 'l']],
    ['A',    ['senior', 'seniors', 'a', 'amateur', '에이']],
    ['Uni',  ['uniflex', 'uni', '유니']],
  ],
  flexCodes: ['R', 'S', 'R(S)', 'X', 'L', 'A', 'Uni'],
  numberTypes: ['Wood', 'Hybrid', 'Single Iron', 'Wedge'],

  /* (v27) 샤프트 재질 자동 선택 — 순서: 말한 재질 > 샤프트 이름(아래 목록) > 클럽 종류 기본값 (voice.js vInferMaterial)
     목록에 없는 샤프트 이름(Original·브랜드명 등 포함)은 클럽 종류 기본값을 따른다
     새 스틸/그라파이트 샤프트가 틀리게 잡히면 아래 정규식에만 추가할 것 */
  materialByType: { Driver: 'Graphite', Wood: 'Graphite', Hybrid: 'Graphite',
                    'Iron Set': 'Steel', 'Single Iron': 'Steel', Wedge: 'Steel', Putter: 'Steel' },
  // 스틸 브랜드 이름이지만 그라파이트인 모델 (스틸 판정보다 먼저 검사)
  graphiteShaft: /graphite|carbon(?!\s*steel)|kbs\s*(tgi|pgi|td\b|tour\s*driven)|hzrdus|even\s*flow|cypher|catalyst|riptide|denali|recoil|fujikura|atmos|mitsubishi|diamana|tensei|kuro\s*kage|fubuki|\bmmt\b|\bust\b|mamiya|aldila|rogue|tour\s*ad|speeder|ventus|xxio|\bmp\s*-?\d{3,4}|\balta\b|accra|matrix|miyazaki|oban|\btm\d-|speed\s*tuned|re-?\s*ax|\bmci\b|ping\s*tour|tava/i,
  steelShaft: /\bsteel\b|n\.?\s*s\.?\s*pro|nspro|modus|dynamic\s*gold|\bdg\b|\bkbs\b|true\s*temper|\bzelos\b|\bamt\b|elevate|\bxp\s*\d|project\s*x|\brifle\b|royal\s*precision|\bcfs\b|\bawt\b|\bjz\b|\bfst\b|\bspinner\b|\b[sxr][1-4]00\b|\d{3,4}\s*gh\b/i,
  steelFiberShaft: /steel\s*fiber/i,
  // (v27) 그립 — 확인 화면 기본 Standard, 문장에 사이즈를 말하면 자동 선택
  gripWords: [['Midsize', /mid\s*-?\s*size|미드\s*사이즈/i], ['Jumbo', /jumbo|점보/i]],
};
