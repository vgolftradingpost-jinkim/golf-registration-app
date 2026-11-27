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
