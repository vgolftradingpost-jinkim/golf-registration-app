/* ================================================================
   match.js — 자판 직접 입력용 자동완성 엔진 (검색형 드롭다운)
   ----------------------------------------------------------------
   · 계층 자동완성 (TYPE > BRAND > MODEL)        — match_tree.json
   · SHAFT 3단계 폴백 (BRAND+MODEL > BRAND > TYPE) — shaft_index.json
   · 퍼지 매칭 (오타 보정, 후보 0건일 때 폴백 필터)
   · 방법 A: STATE.entries(직접 등록 항목) 런타임 병합 — 자동 학습
   · (v28) DB 신규 후보함(localStorage 'match_new'): 메인 DB에 없는 조합을 상품 목록과 별도로 보관
     — 상품 삭제·Clear All·Export 와 무관하게 유지, 후보에도 병합, List 화면에서 incoming 양식으로 내보내기
   계획서: docs/improve-plan_manual-input_20260604.md
   v14 (2026-06-04) — 음성(Web Speech) 제거, 칩→드롭다운 전환
   v23 (2026-11-27) — Single Iron 후보에 Iron Set 후보를 뒤에 합산 (MATCH_TYPE_FALLBACK)
   v25 (2026-11-27) — 음성 입력용 매칭 엔진 추가(파일 하단 "VOICE MATCHING"): 발음 정규화·오인식 별칭·
                      자음 골격·단어 묶음 퍼지·DB 검증. 규칙(별칭/숫자/플렉스)은 rules.js VOICE
   ================================================================ */

const MATCH = {
  tree: null,          // { TYPE: { BRAND: { MODEL: count } } }
  shaft: null,         // { byModel, byBrand, byType }
  loaded: false,
  SHAFT_TYPE_LIMIT: 8,   // 폴백 3차(TYPE 전체) 노출 후보 개수 (확정 사항 #3)
  SHAFT_CHIP_LIMIT: 8,   // 1·2차 칩 표시 상한 (전체는 자판/음성으로 입력 가능)
};

/* ---- 데이터 로드 (앱 시작 시 1회) ---- */
async function loadMatchData() {
  if (MATCH.loaded) return;
  try {
    const [t, s] = await Promise.all([
      fetch('data/match_tree.json').then(r => r.json()),
      fetch('data/shaft_index.json').then(r => r.json()),
    ]);
    MATCH.tree = t;
    MATCH.shaft = s;
    MATCH.loaded = true;
  } catch (e) {
    console.warn('match 데이터 로드 실패 — 자동완성은 등록 항목만 사용', e);
    MATCH.tree = {};
    MATCH.shaft = { byModel: {}, byBrand: {}, byType: {} };
    MATCH.loaded = true;
  }
}

/* ================================================================
   방법 A — STATE.entries 병합 (자동 학습)
   직접 등록한 항목을 기준 데이터와 같은 구조로 집계하여 후보에 합침.
   entry 필드: { type, brand, model, shaftBrand, shaftModel } 가정.
   ================================================================ */
function entriesAsCounter(extractor) {
  // extractor(entry) → [key, ...] (없으면 빈 배열)
  const c = Object.create(null);
  const list = (typeof STATE !== 'undefined' && Array.isArray(STATE.entries)) ? STATE.entries : [];
  // (v28) 신규 후보함도 학습분으로 합산 — Clear All 뒤에도 그 폰에서는 계속 후보로 나온다
  const extra = newDbRead().map(r => ({ type: r.type, brand: r.brand, model: r.model, shaftModel: r.shaft }));
  for (const e of list.concat(extra)) {
    for (const k of extractor(e)) {
      if (k) c[k] = (c[k] || 0) + 1;
    }
  }
  return c;
}

/* ================================================================
   (v28) DB 신규 후보함 — 메인 DB(match_tree / shaft_index)에 없는 조합만 모아 incoming 으로 넘긴다
   행: { key, type, brand, model, shaft, reason, count, first, last, exported(날짜|'') }
   판정은 기준 DB만 사용(학습분 제외), 표기 변형은 vNameKey(대소문자·공백·기호 무시)로 같은 것으로 본다
   ================================================================ */
const NEWDB_KEY = 'match_new';
function newDbRead() {
  try { const a = JSON.parse(localStorage.getItem(NEWDB_KEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function newDbWrite(list) {
  try { localStorage.setItem(NEWDB_KEY, JSON.stringify(list)); return true; }
  catch (e) { console.warn('match_new 저장 실패', e); return false; }
}
function matchBaseReady() { return !!(MATCH.loaded && MATCH.tree && Object.keys(MATCH.tree).length); }
/* 기준 DB에 없는 부분 → 사유 문자열, 전부 있으면 '' */
function newComboReason(type, brand, model, shaft) {
  const tKeys = [type].concat(MATCH_TYPE_FALLBACK[type] || []);
  const bk = vNameKey(brand), mk = vNameKey(model), sk = vNameKey(shaft);
  let brandHit = false, modelHit = false;
  for (const ty of tKeys) {
    const t = MATCH.tree[ty] || {};
    for (const b in t) {
      if (vNameKey(b) !== bk) continue;
      brandHit = true;
      for (const m in t[b]) if (vNameKey(m) === mk) { modelHit = true; break; }
    }
  }
  if (!brandHit) return '신규 브랜드';
  if (!modelHit) return '신규 모델';
  if (!sk) return '';
  const sh = MATCH.shaft || {};
  for (const key in (sh.byModel || {})) {
    const i = key.indexOf('||');
    if (vNameKey(key.slice(0, i)) !== bk || vNameKey(key.slice(i + 2)) !== mk) continue;
    for (const s in sh.byModel[key]) if (vNameKey(s) === sk) return '';
  }
  const anywhere = getAllShaftBaseKeys().has(sk);
  return anywhere ? '모델-샤프트 신규 조합' : '신규 샤프트';
}
let _shaftBaseKeys = null;
function getAllShaftBaseKeys() {
  if (_shaftBaseKeys) return _shaftBaseKeys;
  const set = new Set(), sh = MATCH.shaft || {};
  ['byModel', 'byBrand', 'byType'].forEach(g => { const o = sh[g] || {}; for (const k in o) for (const n in o[k]) set.add(vNameKey(n)); });
  return (_shaftBaseKeys = set);
}
/* 등록 항목 저장 시 호출 — 신규면 후보함에 기록(같은 조합은 count 만 증가) */
function newDbRecord(e) {
  if (!e || !matchBaseReady()) return;               // DB 로드 실패 시 전부 신규로 보이므로 기록하지 않음
  const type = e.type || '', brand = (e.brand || '').trim(), model = (e.model || '').trim();
  if (!type || !brand || !model) return;
  const sb = (e.shaftBrand || '').trim(), sm = (e.shaftModel || '').trim();
  const shaft = (sb && !vNameKey(sm).startsWith(vNameKey(sb))) ? (sb + ' ' + sm).trim() : (sm || sb);
  const reason = newComboReason(type, brand, model, shaft);
  if (!reason) return;
  const key = [type, vNameKey(brand), vNameKey(model), vNameKey(shaft)].join('|');
  const list = newDbRead(), now = new Date().toISOString().slice(0, 10);
  const hit = list.find(r => r.key === key);
  if (hit) { hit.count = (hit.count || 1) + 1; hit.last = now; }
  else list.push({ key, type, brand, model, shaft, reason, count: 1, first: now, last: now, exported: '' });
  newDbWrite(list);
}
/* 메인 DB 갱신으로 이미 들어간 조합은 자동 제거 */
function newDbPrune() {
  if (!matchBaseReady()) return newDbRead();
  const list = newDbRead();
  const keep = list.filter(r => newComboReason(r.type, r.brand, r.model, r.shaft));
  if (keep.length !== list.length) newDbWrite(keep);
  return keep;
}

/* 두 count 맵을 합산하여 빈도 내림차순 key 배열 반환 */
function mergeRank(base, extra) {
  const m = Object.create(null);
  if (base)  for (const k in base)  m[k] = (m[k] || 0) + base[k];
  if (extra) for (const k in extra) m[k] = (m[k] || 0) + extra[k];
  return Object.keys(m).sort((a, b) => m[b] - m[a]);
}

/* ================================================================
   (v23) 보조 TYPE — 기준 데이터가 적은 타입은 같은 모델 라인의 타입 후보를 뒤에 덧붙임
   Single Iron 은 Iron Set 에서 빠진 한 자루이므로 Iron Set 의 BRAND/MODEL 이 그대로 유효.
   순위: 본 타입(기준+등록) 후보 먼저 → 보조 타입에만 있는 후보를 그 뒤에 (빈도순)
   ================================================================ */
const MATCH_TYPE_FALLBACK = { 'Single Iron': ['Iron Set'] };

function withFallback(type, primaryRank, baseFor) {
  const extra = MATCH_TYPE_FALLBACK[type];
  if (!extra) return primaryRank;
  const seen = new Set(primaryRank);
  const out = primaryRank.slice();
  for (const ft of extra) {
    for (const k of mergeRank(baseFor(ft), null)) {
      if (!seen.has(k)) { seen.add(k); out.push(k); }
    }
  }
  return out;
}

/* ================================================================
   계층 자동완성
   ================================================================ */
/* TYPE 의 BRAND 후보 (빈도순) — 기준 + 등록 병합 */
function brandCountsOf(type) {
  const base = {};
  const t = (MATCH.tree && MATCH.tree[type]) || {};
  for (const b in t) base[b] = Object.values(t[b]).reduce((a, c) => a + c, 0);
  return base;
}
function getBrandCandidates(type) {
  const learned = entriesAsCounter(e =>
    (e.type === type && e.brand) ? [e.brand] : []);
  return withFallback(type, mergeRank(brandCountsOf(type), learned), brandCountsOf);
}

/* BRAND 의 MODEL 후보 (빈도순) — TYPE 안에서 */
function getModelCandidates(type, brand) {
  const baseFor = (ty) => (MATCH.tree && MATCH.tree[ty] && MATCH.tree[ty][brand]) || {};
  const learned = entriesAsCounter(e =>
    (e.type === type && e.brand === brand && e.model) ? [e.model] : []);
  return withFallback(type, mergeRank(baseFor(type), learned), baseFor);
}

/* ================================================================
   SHAFT 3단계 폴백
   반환: { stage: 'model'|'brand'|'type', label, list:[shaft...] }
   ================================================================ */
function getShaftCandidates(type, brand, model) {
  const sh = MATCH.shaft || { byModel: {}, byBrand: {}, byType: {} };

  // 1차: BRAND + MODEL
  const mKey = `${brand}||${model}`;
  const baseModel = sh.byModel[mKey] || {};
  const learnedModel = entriesAsCounter(e =>
    (e.brand === brand && e.model === model && e.shaftModel) ? [e.shaftModel] : []);
  let list = mergeRank(baseModel, learnedModel);
  if (list.length > 0) {
    return { stage: 'model', label: '이 모델 기준', list: list.slice(0, MATCH.SHAFT_CHIP_LIMIT) };
  }

  // 2차: BRAND 전체
  const baseBrand = sh.byBrand[brand] || {};
  const learnedBrand = entriesAsCounter(e =>
    (e.brand === brand && e.shaftModel) ? [e.shaftModel] : []);
  list = mergeRank(baseBrand, learnedBrand);
  if (list.length > 0) {
    return { stage: 'brand', label: '이 브랜드 기준', list: list.slice(0, MATCH.SHAFT_CHIP_LIMIT) };
  }

  // 3차: TYPE 전체 (상위 8개)
  const baseType = sh.byType[type] || {};
  const learnedType = entriesAsCounter(e =>
    (e.type === type && e.shaftModel) ? [e.shaftModel] : []);
  list = withFallback(type, mergeRank(baseType, learnedType), ty => sh.byType[ty] || {})
    .slice(0, MATCH.SHAFT_TYPE_LIMIT);
  return { stage: 'type', label: '타입 전체', list };
}

/* (v16) Model-first 진입용 — TYPE 의 전체 MODEL 후보 (빈도순).
   브랜드를 가로질러 같은 모델명 count 합산. 기준 + 등록(STATE.entries) 병합. */
function modelCountsOf(type) {
  const base = {};
  const t = (MATCH.tree && MATCH.tree[type]) || {};
  for (const b in t)
    for (const m in t[b]) base[m] = (base[m] || 0) + t[b][m];
  return base;
}
function getAllModelCandidates(type) {
  const learned = entriesAsCounter(e =>
    (e.type === type && e.model) ? [e.model] : []);
  return withFallback(type, mergeRank(modelCountsOf(type), learned), modelCountsOf);
}

/* (v16) MODEL 을 보유한 BRAND 후보 (빈도순) — 자동확정/수정 후보용. */
function getBrandCandidatesByModel(type, model) {
  const baseFor = (ty) => {
    const base = {};
    const t = (MATCH.tree && MATCH.tree[ty]) || {};
    for (const b in t)
      if (t[b][model]) base[b] = (base[b] || 0) + t[b][model];
    return base;
  };
  const learned = entriesAsCounter(e =>
    (e.type === type && e.model === model && e.brand) ? [e.brand] : []);
  return withFallback(type, mergeRank(baseFor(type), learned), baseFor);
}

/* (v15) 전체 샤프트 풀 — BRAND 필드처럼 전체에서 부분단어 검색용.
   byModel/byBrand/byType 전부 + STATE.entries 를 합산해 고유 샤프트를 빈도순 반환.
   모델/브랜드 종속 없이 어떤 입력값이든 전체에서 매칭되도록 함. */
function getAllShaftCandidates() {
  const sh = MATCH.shaft || { byModel: {}, byBrand: {}, byType: {} };
  const m = Object.create(null);
  const addMap = (obj) => {
    for (const k in obj) {
      const inner = obj[k];
      for (const name in inner) m[name] = (m[name] || 0) + inner[name];
    }
  };
  addMap(sh.byModel);
  addMap(sh.byBrand);
  addMap(sh.byType);
  const learned = entriesAsCounter(e => (e.shaftModel ? [e.shaftModel] : []));
  for (const k in learned) m[k] = (m[k] || 0) + learned[k];
  return Object.keys(m).sort((a, b) => m[b] - m[a]);
}

/* ================================================================
   퍼지 매칭 — 오타/음성 오인식 보정
   ================================================================ */
function fzNorm(s) {
  return String(s || '').toLowerCase().replace(/[\s\-_.]/g, '');
}

/* Levenshtein 거리 (경량) */
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let prevDiag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, prevDiag + cost);
      prevDiag = tmp;
    }
  }
  return prev[b.length];
}

/* 입력값을 후보 리스트와 비교해 상위 매치 반환
   반환: [{ value, score }] (score 0~1, 높을수록 일치)
   - 완전/부분 일치 우선, 그다음 편집거리 유사도 */
function fuzzyMatch(input, candidates, limit = 6) {
  const q = fzNorm(input);
  if (!q) return [];
  const scored = [];
  for (const cand of candidates) {
    const c = fzNorm(cand);
    if (!c) continue;
    let score;
    if (c === q) score = 1.0;
    else if (c.startsWith(q)) score = 0.9;
    else if (c.includes(q)) score = 0.8;
    else {
      const dist = levenshtein(q, c);
      const sim = 1 - dist / Math.max(q.length, c.length);
      score = sim * 0.7; // 편집거리 기반은 상한 0.7
    }
    if (score >= 0.34) scored.push({ value: cand, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/* 입력 텍스트로 후보 실시간 필터 (자판 입력용)
   - 한 글자만 입력해도 부분일치(startsWith → includes) 즉시 노출
   - 일치 0건일 때만 퍼지(편집거리) 폴백 */
function filterCandidates(input, candidates, limit = 30) {
  const q = fzNorm(input);
  if (!q) return candidates.slice(0, limit);
  const starts = [], includes = [];
  for (const c of candidates) {
    const n = fzNorm(c);
    if (n.startsWith(q)) starts.push(c);
    else if (n.includes(q)) includes.push(c);
  }
  let out = starts.concat(includes).slice(0, limit);
  if (out.length === 0) out = fuzzyMatch(input, candidates, limit).map(x => x.value);
  return out;
}

/* (v14) Web Speech 음성 입력 제거 — 모델/샤프트 영어 음성 인식 정확도 부족.
   (v25) 음성 입력 재도입 — 이번에는 한 문장 + Claude 해석 + 아래 발음 기준 매칭으로 보완 (voice.js) */

/* ================================================================
   VOICE MATCHING (v25) — 음성 받아쓰기 결과 ↔ 매칭 DB
   v13 실패 원인: 철자 거리만 비교("sim two max"↔SIM2 MAX 0.47). 여기서는 발음 기준으로 정규화한다.
   · 숫자 단어→숫자("four thirty"→430, "ten point five"→10.5), 한 글자씩 읽은 알파벳 결합, 공백·기호 무시, "+"≡"plus"
   · 오인식 별칭(rules.js VOICE.sttAlias / koBrandAlias), 자음 골격(maverick≈mavrik)
   · 모든 함수는 ctx = { type, brand, model } 을 받는다 (전역 상태 의존 없음)
   ================================================================ */
const V_NOISE = new Set(VOICE.noiseWords);
const V_TIER_BONUS = { model: 0.06, brand: 0.03, all: 0, '': 0 };
const V_TIER_LABEL = { model: '이 모델', brand: '이 브랜드', all: '전체' };

function vApplyAlias(s) {
  let t = ' ' + String(s || '').toLowerCase() + ' ';
  for (const [re, to] of VOICE.koBrandAlias) t = t.replace(re, to);
  for (const [re, to] of VOICE.sttAlias) t = t.replace(re, to);
  return t.toLowerCase().replace(/\s+/g, ' ').trim();
}
function vSpokenTokens(s, { letters = false, dropNoise = false } = {}) {
  const raw = String(s || '').toLowerCase()
    .replace(/\+/g, ' plus ')
    .replace(/(\d)\s*(도|°|번)/g, '$1 ')
    .replace(/[^a-z0-9.가-힣\s]/g, ' ');
  let toks = raw.split(/\s+/).map(w => w.replace(/^\.+|\.+$/g, '')).filter(Boolean);
  toks = toks.map(w => (letters && w in VOICE.letterWords) ? VOICE.letterWords[w] : (w in VOICE.numWords ? String(VOICE.numWords[w]) : w));
  const isNum = x => /^\d+$/.test(x || '');
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i], p = out[out.length - 1];
    if (w === 'point' && isNum(p) && isNum(toks[i + 1])) { out[out.length - 1] = p + '.' + toks[i + 1]; i++; continue; }
    if (w === 'and' && toks[i + 1] === 'a' && toks[i + 2] === 'half' && isNum(p)) { out[out.length - 1] = p + '.5'; i += 2; continue; }
    if (isNum(w) && isNum(p)) {
      if (p.length >= 2 && p !== '10' && p.endsWith('0') && +w < 10) out[out.length - 1] = p.slice(0, -1) + w; // twenty five→25
      else out[out.length - 1] = p + w;                                                                      // four thirty→430
      continue;
    }
    if (dropNoise && V_NOISE.has(w)) continue;
    out.push(w);
  }
  return out;
}
function vNameKey(s) {
  return String(s || '').toLowerCase().replace(/\+/g, 'plus').replace(/[^a-z0-9가-힣]/g, '').replace(/(plus)+/g, 'plus');
}
function vSkeleton(k) { return String(k).replace(/ck/g, 'k').replace(/ph/g, 'f').replace(/(?!^)[aeiouy]/g, '').replace(/(.)\1+/g, '$1'); }
function vSpokenKeys(s) {
  const keys = new Set();
  for (const src of [vApplyAlias(s), s]) {
    keys.add(vNameKey(vSpokenTokens(src, { dropNoise: true }).join('')));
    keys.add(vNameKey(vSpokenTokens(src, { dropNoise: true, letters: true }).join('')));
  }
  keys.delete('');
  return [...keys];
}
function vScoreKey(q, c) {
  if (!q || !c) return 0;
  if (q === c) return 1;
  let s;
  if (c.length >= 3 && q.includes(c)) s = 0.82 + 0.15 * (c.length / q.length);          // 후보가 말 안에 통째로
  else if (q.length >= 3 && c.startsWith(q)) s = 0.8 + 0.15 * (q.length / c.length);     // 말이 후보 앞부분 (2글자는 불인정 — "gl"→GLOBERIDE 오탐)
  else if (q.length >= 5 && c.includes(q)) s = 0.8 + 0.15 * (q.length / c.length);       // 말이 후보 가운데·뒤
  else s = Math.max(0, 1 - levenshtein(q, c) / Math.max(q.length, c.length)) * 0.9;
  if (s < 0.85) { const sq = vSkeleton(q), sc = vSkeleton(c); if (sq.length >= 3 && sq === sc) s = 0.85; }
  return s;
}
/* 표기 변형(대소문자·공백·기호) 묶기 — 빈도순 첫 표기가 대표 */
function vGroup(list) {
  const seen = new Map();
  for (const item of list) {
    const v = typeof item === 'string' ? item : item.value;
    const k = vNameKey(v);
    if (!k || seen.has(k)) continue;
    seen.set(k, typeof item === 'string' ? { value: v, tier: '' } : item);
  }
  return [...seen.entries()].map(([key, it]) => ({ key, value: it.value, tier: it.tier || '' }));
}

/* ---- 필드별 후보 (앞 필드로 좁힘) ---- */
function vBrandCands(ctx) { return vGroup(getBrandCandidates(ctx.type)); }
function vModelCands(ctx) {
  const ok = ctx.brand && getBrandCandidates(ctx.type).includes(ctx.brand);
  return vGroup(ok ? getModelCandidates(ctx.type, ctx.brand) : getAllModelCandidates(ctx.type));
}
function vShaftCands(ctx) {
  const sh = MATCH.shaft || { byModel: {}, byBrand: {} };
  const fromMap = (obj, tier) => obj ? Object.keys(obj).sort((x, y) => obj[y] - obj[x]).map(v => ({ value: v, tier })) : [];
  // 모델 표기 변형(STEALTH PLUS+ / Stealth PLUS / STEALTH PLUS +)의 샤프트를 모두 합산
  const mk = vNameKey(ctx.model), merged = {};
  if (ctx.brand && mk) {
    for (const key in sh.byModel) {
      const i = key.indexOf('||');
      if (key.slice(0, i) !== ctx.brand || vNameKey(key.slice(i + 2)) !== mk) continue;
      const inner = sh.byModel[key];
      for (const s in inner) merged[s] = (merged[s] || 0) + inner[s];
    }
  }
  return vGroup([...fromMap(merged, 'model'), ...fromMap(sh.byBrand[ctx.brand], 'brand'),
    ...getAllShaftCandidates().map(v => ({ value: v, tier: 'all' }))]);
}
function vCandsFor(field, ctx) {
  return field === 'brand' ? vBrandCands(ctx) : field === 'model' ? vModelCands(ctx) : field === 'shaft' ? vShaftCands(ctx) : [];
}

/* 이름 필드 순위 — 받아쓴 후보 전부 × 정규화 키 × DB 후보 */
function vRankNames(field, texts, ctx, limit = 3) {
  const cands = vCandsFor(field, ctx);
  const qs = [];
  texts.forEach(t => vSpokenKeys(t).forEach(k => k && qs.push(k)));
  if (!qs.length) return [];
  const scored = cands.map(c => {
    let best = 0;
    for (const q of qs) best = Math.max(best, vScoreKey(q, c.key));
    return { value: c.value, tier: c.tier, score: Math.min(1, best + (best > 0.5 ? V_TIER_BONUS[c.tier] || 0 : 0)) };
  }).filter(x => x.score >= 0.45);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}
/* DB 검증 — 반환 { value, status:'ok'|'check'|'empty', source, cands } */
function vVerifyName(field, value, ctx, inDbClaim) {
  if (!value) return { value: '', status: 'empty', source: '', cands: [] };
  const cands = vCandsFor(field, ctx);
  const k = vNameKey(value);
  const exact = cands.find(c => c.key === k);
  const ranked = vRankNames(field, [value], ctx);
  if (exact) return { value: exact.value, status: 'ok', source: field === 'shaft' ? ('DB · ' + (V_TIER_LABEL[exact.tier] || '')) : 'DB 일치', cands: ranked };
  if (field === 'shaft' && ranked[0] && ranked[0].tier === 'model' && ranked[0].score >= 0.8)
    return { value: ranked[0].value, status: 'ok', source: 'DB · 이 모델', cands: ranked };
  if (field !== 'shaft' && ranked[0] && ranked[0].score >= 0.95)
    return { value: ranked[0].value, status: 'ok', source: 'DB 일치(표기 보정)', cands: ranked };
  return { value, status: 'check', source: inDbClaim === false ? 'DB에 없음 (신모델?)' : 'DB와 불일치 — 확인', cands: ranked };
}

/* ---- 플렉스 / 도수 / 번호 / 개수 / 성별·손잡이 ---- */
function vNormFlex(v) {
  const x = String(v || '').toUpperCase().replace(/^SR$/, 'R(S)').replace(/^UNI$/, 'Uni');
  return VOICE.flexCodes.includes(x) ? x : '';
}
function vParseFlex(texts0) {                        // 필드 재입력용 (짧은 말 — 한 글자 코드 허용)
  for (const t of texts0.map(vApplyAlias)) {
    const s = ' ' + t.replace(/[^a-z가-힣()\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
    for (const [code, words] of VOICE.flexSpoken) for (const w of words) if (s.includes(' ' + w + ' ')) return code;
  }
  return '';
}
function vParseFlexSentence(texts0) {                // 문장용 (한두 글자 영문은 flex 옆일 때만)
  for (const t of texts0.map(vApplyAlias)) {
    const s = ' ' + t.replace(/[^a-z가-힣()\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
    if (/ (stiff regular|regular stiff) /.test(s)) return 'R(S)';
    const m = s.match(/ flex (x|s|r|sr|l|a|uni) /) || s.match(/ (x|s|r|sr|l|a) flex /);
    if (m) return { x: 'X', s: 'S', r: 'R', sr: 'R(S)', l: 'L', a: 'A', uni: 'Uni' }[m[1]];
    for (const [code, words] of VOICE.flexSpoken) for (const w of words) {
      if (/^[a-z ]+$/.test(w) && w.replace(/ /g, '').length <= 2) continue;
      if (w === 'are' || w === 'ess') continue;
      if (s.includes(' ' + w + ' ')) return code;
    }
  }
  return '';
}
function vParseLoft(texts) {                          // 필드 재입력용 — 첫 숫자(5~80)
  for (const t of texts) for (const tok of vSpokenTokens(vApplyAlias(t))) {
    if (/^\d+(\.\d)?$/.test(tok)) { const n = parseFloat(tok); if (n >= 5 && n <= 80) return String(n); }
  }
  return '';
}
function vParseLoftSentence(texts) {                  // 문장용 — "10.5", "15 degrees", "16도"
  for (const t of texts) {
    const ko = String(t || '').match(/(\d{1,2}(?:\.\d)?)\s*(도|°)/);
    if (ko) return String(parseFloat(ko[1]));
    const toks = vSpokenTokens(vApplyAlias(t));
    for (let i = 0; i < toks.length; i++) {
      const n = parseFloat(toks[i]);
      if (/^\d{1,2}\.\d$/.test(toks[i]) && n >= 5 && n <= 80) return String(n);
      if (/^\d{1,2}$/.test(toks[i]) && /^degrees?$/.test(toks[i + 1] || '') && n >= 5 && n <= 80) return String(n);
    }
  }
  return '';
}
/* 번호 정규화 — Wood 3W / Hybrid 4H / Single Iron #7 / Wedge PW (Wedge의 52·56 같은 숫자는 번호가 아니라 도수) */
function vNormNumber(raw, type) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (type === 'Wood' || type === 'Hybrid') {
    const m = s.match(/\d{1,2}/); if (!m || +m[0] < 1 || +m[0] > 11) return '';
    return m[0] + (type === 'Wood' ? 'W' : 'H');
  }
  if (type === 'Wedge' && /^\d{2}(\.\d)?$/.test(s)) return '';
  return (typeof normalizeIronNumber === 'function' ? normalizeIronNumber(s) : '') || '';
}
function vParseNumber(texts, type) {                  // 필드 재입력용
  for (const t of texts.map(vApplyAlias)) for (const tok of vSpokenTokens(t, { letters: true })) {
    if (/^(pw|aw|sw|gw|lw|p|a|s|g)$/.test(tok) && (type === 'Single Iron' || type === 'Wedge')) { const n = vNormNumber(tok, type); if (n) return n; }
    if (/^\d{1,2}$/.test(tok)) { const n = vNormNumber(tok, type); if (n) return n; }
  }
  return '';
}
function vParseNumberSentence(texts, type) {          // 문장용 — "3 wood", "for hybrid"(=4), "5번", "pw"
  for (const t of texts) {
    const ko = String(t).match(/(\d{1,2})\s*번/);
    if (ko) { const n = vNormNumber(ko[1], type); if (n) return n; }
    const toks = vSpokenTokens(vApplyAlias(t));
    for (let i = 0; i < toks.length; i++) {
      const a = toks[i], b = toks[i + 1] || '';
      if (/^\d{1,2}$/.test(a) && /^(wood|w|hybrid|h|utility|ut|rescue|iron|i)$/.test(b)) { const n = vNormNumber(a, type); if (n) return n; }
      if (/^\d{1,2}(w|h|i)$/.test(a)) { const n = vNormNumber(a.replace(/\D/g, ''), type); if (n) return n; }
      if ((type === 'Wedge' || type === 'Single Iron') && /^(pw|aw|sw|gw|lw)$/.test(a)) return a.toUpperCase();
    }
  }
  return '';
}
/* Iron Set 구성 — "6pcs(5-P)" 형식 (앱 f-iron-pcs, parseIronSetPcs 와 동일) */
function vNormPcs(raw) {
  const s = String(raw || '').replace(/\s+/g, '');
  const full = s.match(/^(\d{1,2})pcs\((\d)[-,~]([^)]+)\)$/i);
  if (full) return `${full[1]}pcs(${full[2]}-${full[3].toUpperCase()})`;
  const simple = s.match(/^(\d{1,2})(pcs|pc|개|pieces?)?$/i);
  return simple ? simple[1] + 'pcs' : '';
}
function vParsePcsSentence(texts) {
  for (const t0 of texts) {
    let t = String(t0 || '');
    for (const [w, n] of Object.entries(VOICE.koCount)) t = t.replace(new RegExp('(^|\\s)' + w + '\\s*(개|피스)', 'g'), `$1${n}개`);
    // "four to p" — 'to' 가 숫자 2로 바뀌기 전에 범위로 표시
    const a = vApplyAlias(t).replace(/\b(one|two|three|four|five|six|seven|eight|nine|\d)\s+(?:to|through|thru)\s+(p|pw|a|s|9|nine)\b/g,
      (m, x, y) => `${VOICE.numWords[x] != null ? VOICE.numWords[x] : x} 부터 ${y === 'nine' ? 9 : y}`);
    const cnt = a.match(/(\d{1,2})\s*(개|pcs|pieces?|piece set|피스)/) || vSpokenTokens(a).join(' ').match(/\b(\d{1,2}) (pieces?|pcs)\b/);
    const rng = vSpokenTokens(a).join(' ').match(/\b(\d)\s*(?:to|through|부터|~|-)\s*(p|pw|a|s|9)\b/) || a.match(/(\d)\s*번?\s*부터\s*(p|피|9)/i);
    const endKey = rng ? (/^(p|pw|피)$/i.test(rng[2]) ? 'P' : rng[2].toUpperCase()) : '';
    // 끝 번호 → parseIronSetPcs 형식의 끝 글자 목록 + 개수 (4-P = #4~9 + P = 7개)
    const END = { '9': ['9', 10], 'P': ['P', 11], 'A': ['P,A', 12], 'S': ['P,A,S', 13] }[endKey];
    if (rng && END) {
      const start = +rng[1];
      return `${cnt ? cnt[1] : END[1] - start}pcs(${start}-${END[0]})`;
    }
    if (cnt) return cnt[1] + 'pcs';
  }
  return '';
}
function vParseMaterial(texts) {
  const s = ' ' + texts.map(vApplyAlias).join(' ') + ' ';
  if (/\bgraphite\b/.test(s)) return 'Graphite';
  if (/\bsteel\b/.test(s) && !/steel ?fiber/.test(s)) return 'Steel';
  return '';
}
function vParseGenderHanded(texts) {
  const s = ' ' + texts.map(vApplyAlias).join(' ') + ' ';
  return { gender: /\b(women|womens|ladies|lady)\b/.test(s) ? 'Women' : '', handed: /\b(left|lefty|lefthanded)\b/.test(s) ? 'Left' : '' };
}

/* ---- 문장 전체 로컬 추정 (Claude 없을 때 폴백 / Claude가 비운 칸 보완) ---- */
function vWindows(s, maxN = 5) {
  const toks = vSpokenTokens(s);
  const out = [];
  for (let i = 0; i < toks.length; i++) for (let n = 1; n <= maxN && i + n <= toks.length; n++) {
    const w = toks.slice(i, i + n).filter(t => !V_NOISE.has(t));
    if (w.length) out.push(vNameKey(w.join('')));
  }
  return [...new Set(out)];
}
function vBestWindow(cands, texts, opts = {}) {
  const { minLen = 2, exclude = [], noEmbed = false, skipWin = [] } = opts;
  const bad = k => exclude.some(x => x && (k === x || x.includes(k) || (noEmbed && x.length >= 3 && k.includes(x))));
  const cs = cands.filter(c => c.key.length >= minLen && !V_NOISE.has(c.key) && !bad(c.key));
  let best = null;
  for (const t of texts) for (const wk of vWindows(t)) {
    if (wk.length < minLen || skipWin.includes(wk) || exclude.some(x => x && (wk === x || x.includes(wk)))) continue;
    for (const c of cs) {
      const base = vScoreKey(wk, c.key);
      if (base < 0.8) continue;
      const sc = base + (base < 1 ? (V_TIER_BONUS[c.tier] || 0) * 0.5 : 0) + Math.min(0.06, c.key.length * 0.004);  // 정확 일치면 긴 이름 우선
      if (!best || sc > best.score) best = { value: c.value, score: sc, heard: wk };
    }
  }
  return best && best.score >= 0.84 ? best : null;
}
function vTextVariants(texts) {
  const out = [];
  for (const t of texts) {
    const a = vApplyAlias(t); out.push(a);
    const split = a.replace(/\b([a-z]+\d)(\d)\s+(wood|hybrid|iron|utility)\b/g, '$1 $2 $3');   // "m23 wood" → "m2 3 wood"
    if (split !== a) out.push(split);
  }
  return [...new Set(out)];
}
function vShaftSegments(texts) {
  const segs = [];
  for (const t of texts) { const m = t.match(/\bshaft\b(.*)$/); if (m && m[1].trim()) segs.push(m[1].replace(/\bflex\b.*$/, '').trim() || m[1]); }
  return segs;
}
function vLocalGuess(texts0, type) {
  const texts = vTextVariants(texts0);
  const ctx = { type };
  const b = vBestWindow(vBrandCands(ctx), texts, { minLen: 2 });
  if (b) ctx.brand = b.value;
  const bk = b ? vNameKey(b.value) : '';
  const m = vBestWindow(vModelCands(ctx), texts, { minLen: 2, exclude: [bk] });
  if (m) ctx.model = m.value;
  const mk = m ? vNameKey(m.value) : '';
  // 재질 단어만 말한 경우("스틸 샤프트")는 샤프트 모델로 잡지 않음 — 2차 테스트 퍼터 사례
  const sOpt = { minLen: 4, exclude: [bk, mk], noEmbed: true, skipWin: ['steel', 'graphite', 'steelfiber', 'carbon'] };
  const segs = vShaftSegments(texts);
  const s1 = segs.length ? vBestWindow(vShaftCands(ctx), segs, sOpt) : null;   // 'shaft' 뒤 구간 우선
  const s2 = vBestWindow(vShaftCands(ctx), texts, sOpt);                         // 문장 전체
  const sh = (s1 && (!s2 || s1.score + 0.05 >= s2.score)) ? s1 : s2;
  const gh = vParseGenderHanded(texts);
  return { brand: b ? b.value : '', model: m ? m.value : '', shaft: sh ? sh.value : '',
    flex: vParseFlexSentence(texts), loft: vParseLoftSentence(texts0.concat(texts)),
    number: VOICE.numberTypes.includes(type) ? vParseNumberSentence(texts0.concat(texts), type) : '',
    pcs: type === 'Iron Set' ? vParsePcsSentence(texts0) : '', material: vParseMaterial(texts),
    gender: gh.gender, handed: gh.handed };
}
