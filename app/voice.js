/* ================================================================
   voice.js — 음성 입력 (v25)
   흐름: Type 직접 선택 → 🎤 한 문장 → Claude 해석(ai.js) → DB 검증(match.js)
        → 확인 화면(틀린 필드만 후보 버튼 / 이 필드만 다시 말하기 / 자판) → populateEditForm → Edit
   Claude 실패·키 없음 → 앱 내 매칭(vLocalGuess)으로 채우고 확인 화면에서 단계별 입력
   의존: rules.js(VOICE, FORM_DEFAULTS), match.js(v* 함수, loadMatchData), ai.js(parseVoiceTranscript,
        claudePickField, handleApiError), index.html 전역(toast, escHtml, showLoading, hideLoading,
        populateEditForm, regenerateFields, showScreen, getApiKey, STATE)
   검증 근거: PoC voice-test.html 실기기 2차(ko-KR + Claude) 말한 필드 38/40, 8건 중 6건 무수정
   계획서: docs/improve-plan_voice-input_20261127.md
   ================================================================ */

const VOICE_LOG_KEY = 'voice_log';
const VOICE_LOG_MAX = 100;
const VS = {
  lang: VOICE.defaultLang,
  alts: [], appendBase: [], rec: null, listening: false,
  fieldRec: null, fieldListening: null,
  fields: {}, gender: 'Men', handed: 'Right', material: '', materialSrc: '', grip: 'Standard', extra: {},
  record: null,
};
const VF = [
  { k: 'brand',  label: 'Brand' },
  { k: 'model',  label: 'Model' },
  { k: 'shaft',  label: 'Shaft' },
  { k: 'flex',   label: 'Flex' },
  { k: 'loft',   label: 'Loft (도수)' },
  { k: 'number', label: 'Club No.' },
  { k: 'pcs',    label: 'Pcs (구성)' },
];

function vsEl(id) { return document.getElementById(id); }
function vsType() { return (vsEl('capture-type') || {}).value || ''; }
function vsCtx() { return { type: vsType(), brand: (VS.fields.brand || {}).value || '', model: (VS.fields.model || {}).value || '' }; }
function vsSR() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }

/* ---------------- 초기화 ---------------- */
function initVoice() {
  try { const l = localStorage.getItem('voice_lang'); if (l === 'ko-KR' || l === 'en-US') VS.lang = l; } catch (e) {}
  if (!vsSR()) vsEl('vc-unsupported').style.display = '';
  if (window.isSecureContext === false) vsEl('vc-insecure').style.display = '';
  renderVoiceLang(); renderVoiceMic(); renderVoiceLogCount();
}
function setVoiceLang(l) {
  VS.lang = l;
  try { localStorage.setItem('voice_lang', l); } catch (e) {}
  renderVoiceLang();
}
function renderVoiceLang() {
  document.querySelectorAll('#vc-lang button').forEach(b => b.classList.toggle('on', b.dataset.lang === VS.lang));
}
/* Type 변경·저장 후 다음 클럽 — 입력 내용만 비움(언어·Type 유지) */
function resetVoice() {
  stopVoiceMain(); stopVoiceField();
  VS.alts = []; VS.appendBase = []; VS.fields = {}; VS.extra = {}; VS.material = ''; VS.materialSrc = ''; VS.grip = FORM_DEFAULTS.grip; VS.record = null;
  if (vsEl('vc-transcript')) { vsEl('vc-transcript').value = ''; vsEl('vc-alts').innerHTML = ''; vsEl('vc-interim').textContent = ''; }
  if (vsEl('vc-confirm-card')) vsEl('vc-confirm-card').style.display = 'none';
  renderVoiceMic();
}

/* ---------------- 음성 인식 ---------------- */
function vsMakeRec(continuous) {
  const r = new (vsSR())();
  r.lang = VS.lang; r.interimResults = true; r.maxAlternatives = 5; r.continuous = continuous;
  return r;
}
/* 결과 → N-best 문장 (세그먼트별 k번째 대안을 이어붙임) */
function vsCollectAlts(results) {
  const segs = results.map(res => { const a = []; for (let k = 0; k < res.length; k++) a.push(res[k].transcript.trim()); return a; });
  const out = [];
  for (let k = 0; k < 5; k++) {
    const s = segs.map(seg => seg[k] || seg[0] || '').join(' ').replace(/\s+/g, ' ').trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}
function vsErrorMsg(e) {
  return ({ 'not-allowed': '마이크 권한이 거부됐습니다 — 주소창 자물쇠 → 마이크 허용', 'service-not-allowed': '마이크 사용이 허용되지 않았습니다',
    'no-speech': '말소리가 들리지 않았어요. 다시 시도해 주세요', 'network': '음성 인식 서버 연결 실패 — 인터넷 확인', 'audio-capture': '마이크를 찾을 수 없습니다',
    'language-not-supported': '이 언어는 지원되지 않습니다' })[e] || ('음성 인식 오류: ' + e);
}
function vsNewRecord() {
  VS.record = { ts: new Date().toISOString(), lang: VS.lang, type: vsType(), model: (typeof getModel === 'function' ? getModel() : ''),
    alts: [], text: '', editedByHand: false, mode: '', claude: null, localGuess: null, initial: null, corrections: [], misses: [], errors: [], t0: 0 };
}

function toggleVoiceMain() { VS.listening ? stopVoiceMain() : startVoiceMain(false); }
function startVoiceMain(append) {
  if (!vsType()) { toast('Club Type을 먼저 선택하세요', true); return; }
  if (!vsSR()) { toast('이 브라우저는 음성 인식을 지원하지 않습니다 — 직접 입력을 사용하세요', true); return; }
  if (VS.listening) stopVoiceMain();
  stopVoiceField();
  VS.appendBase = append ? VS.alts.slice() : [];
  if (!append) { VS.alts = []; vsEl('vc-transcript').value = ''; vsEl('vc-alts').innerHTML = ''; }
  if (!VS.record || !append) vsNewRecord();
  const r = vsMakeRec(true);
  VS.rec = r;
  r.onresult = (ev) => {
    let interim = '';
    const finals = [];
    for (let i = 0; i < ev.results.length; i++) {
      if (ev.results[i].isFinal) finals.push(ev.results[i]);
      else if (i >= ev.resultIndex) interim += ev.results[i][0].transcript;
    }
    vsEl('vc-interim').textContent = interim;
    if (finals.length) {
      const base = VS.appendBase[0] || '';
      VS.alts = vsCollectAlts(finals).map(s => (base + ' ' + s).trim());
      vsEl('vc-transcript').value = VS.alts[0] || '';
      vsEl('vc-alts').innerHTML = VS.alts.slice(1).map(a => '<li>' + escHtml(a) + '</li>').join('');
    }
  };
  r.onerror = (ev) => { if (VS.record) VS.record.errors.push('main:' + ev.error); toast(vsErrorMsg(ev.error), true); };
  r.onend = () => { VS.listening = false; VS.rec = null; vsEl('vc-interim').textContent = ''; renderVoiceMic(); };
  try { r.start(); VS.listening = true; VS.record.t0 = VS.record.t0 || Date.now(); }
  catch (e) { toast('음성 시작 실패: ' + e.message, true); }
  renderVoiceMic();
}
function stopVoiceMain() { if (VS.rec) { try { VS.rec.stop(); } catch (e) {} } }
function renderVoiceMic() {
  const mic = vsEl('vc-mic'); if (!mic) return;
  mic.classList.toggle('on', VS.listening);
  mic.disabled = !vsType();
  vsEl('vc-hint').textContent = !vsType() ? 'Club Type을 먼저 선택하세요' : (VS.listening ? '듣는 중… 다 말했으면 다시 누르세요' : '눌러서 한 문장으로 말하기');
}

/* ---------------- 해석 ---------------- */
function vsTexts() {
  const edited = vsEl('vc-transcript').value.trim();
  if (!edited) return [];
  if (VS.alts.length && edited === VS.alts[0]) return VS.alts.slice();
  return [edited, ...VS.alts.filter(a => a !== edited)];
}
async function runVoiceParse() {
  const type = vsType();
  if (!type) { toast('Club Type을 먼저 선택하세요', true); return; }
  stopVoiceMain();
  const texts = vsTexts();
  if (!texts.length) { toast('먼저 말하거나 문장을 입력하세요', true); return; }
  if (!VS.record) vsNewRecord();
  if (typeof loadMatchData === 'function') await loadMatchData();
  Object.assign(VS.record, { alts: VS.alts.slice(), text: texts[0], editedByHand: !VS.alts.length || texts[0] !== VS.alts[0] });
  VS.record.localGuess = vLocalGuess(texts, type);
  if (!getApiKey()) {
    VS.record.mode = 'local(no-key)';
    toast('API 키가 없어 앱 매칭으로 채웠습니다 — 확인해 주세요');
    openVoiceConfirm(null, VS.record.localGuess); return;
  }
  showLoading('Analyzing...', 'Claude is reading your description');
  try {
    const r = await parseVoiceTranscript(texts, type);
    VS.record.claude = { ms: r.ms, model: r.model, fallbackFrom: r.fallbackFrom, usage: r.usage, result: r.json };
    VS.record.mode = 'claude';
    openVoiceConfirm(r.json, VS.record.localGuess);
  } catch (e) {
    VS.record.claude = { error: String(e.message || e), status: e.status || null, raw: e.raw || null };
    VS.record.mode = 'local(claude-error)';
    handleApiError(e);
    openVoiceConfirm(null, VS.record.localGuess);
  } finally { hideLoading(); }
}

/* ---------------- 확인 화면 ---------------- */
function vsVal(o) { return (o && typeof o === 'object') ? o.value : o; }
function openVoiceConfirm(parsed, guess) {
  const type = vsType();
  VS.fields = {}; VS.extra = {}; VS.material = ''; VS.materialSrc = '';
  // (v27) 항상 Men / Right / Standard 로 시작 — 말했거나 버튼으로 바꿀 때만 변경 (직전 상품 값 이어받기 제거)
  VS.gender = FORM_DEFAULTS.gender;
  VS.handed = FORM_DEFAULTS.handed;
  VS.grip = vParseGrip((vsEl('vc-transcript') || {}).value || '') || FORM_DEFAULTS.grip;
  VF.forEach(d => { VS.fields[d.k] = { value: '', status: 'empty', source: '' }; });
  if (parsed) {
    const g = k => (parsed[k] && typeof parsed[k] === 'object') ? parsed[k] : { value: parsed[k] };
    const meta = k => ({ heard: g(k).heard || '', conf: g(k).confidence || '' });
    VS.fields.brand = Object.assign(vVerifyName('brand', vsVal(g('brand')), vsCtx(), g('brand').in_db), meta('brand'));
    VS.fields.model = Object.assign(vVerifyName('model', vsVal(g('model')), vsCtx(), g('model').in_db), meta('model'));
    VS.fields.shaft = Object.assign(vVerifyName('shaft', vsVal(g('shaft')), vsCtx()), meta('shaft'));
    const fx = vNormFlex(vsVal(g('flex')));
    if (fx) VS.fields.flex = Object.assign({ value: fx, status: 'ok', source: '' }, meta('flex'));
    const lf = parseFloat(vsVal(g('loft')));
    if (!isNaN(lf)) VS.fields.loft = Object.assign({ value: String(lf), status: 'ok', source: '' }, meta('loft'));
    const nb = vNormNumber(vsVal(g('club_number')), type);
    if (nb) VS.fields.number = Object.assign({ value: nb, status: 'ok', source: '' }, meta('club_number'));
    else if (type === 'Wedge' && !VS.fields.loft.value) {   // 웨지 "52" 를 번호로 준 경우 → 도수로
      const wl = parseFloat(vsVal(g('club_number'))); if (wl >= 40 && wl <= 70) VS.fields.loft = { value: String(wl), status: 'ok', source: '' };
    }
    const pc = vNormPcs(vsVal(g('iron_pcs')));
    if (pc && type === 'Iron Set') VS.fields.pcs = { value: pc, status: 'ok', source: '' };
    const mat = String(vsVal(g('shaft_material')) || '');
    if (/^(graphite|steel)$/i.test(mat)) VS.material = mat[0].toUpperCase() + mat.slice(1).toLowerCase();
    if (parsed.gender === 'Women' || parsed.gender === 'Men') VS.gender = parsed.gender;
    if (parsed.handed === 'Left' || parsed.handed === 'Right') VS.handed = parsed.handed;
    const pr = parseFloat(vsVal(g('price'))); if (!isNaN(pr)) VS.extra.price = pr;
    const pl = parseFloat(vsVal(g('putter_length'))); if (!isNaN(pl)) VS.extra.putter_length = pl;
    // Claude 가 재질을 샤프트 칸에 넣은 경우 보정 (2차 테스트: 퍼터 "스틸 샤프트" → shaft "Steel")
    if (/^(steel|graphite)$/i.test(VS.fields.shaft.value)) {
      VS.material = VS.material || (VS.fields.shaft.value[0].toUpperCase() + VS.fields.shaft.value.slice(1).toLowerCase());
      VS.fields.shaft = { value: '', status: 'empty', source: '' };
    }
  }
  // 앱 매칭으로 빈 칸 채우기 — Claude 없을 땐 전부, Claude 모드에선 Claude가 비운 칸만(노랑)
  if (guess) {
    const tag = parsed ? '앱 매칭 추정 (Claude 미검출)' : '앱 매칭';
    ['brand', 'model', 'shaft'].forEach(k => {
      if (guess[k] && !VS.fields[k].value) {
        const v = vVerifyName(k, guess[k], vsCtx());
        VS.fields[k] = Object.assign(v, { source: tag, status: parsed ? 'check' : v.status });
      }
    });
    ['flex', 'loft', 'number', 'pcs'].forEach(k => {
      if (guess[k] && !VS.fields[k].value) VS.fields[k] = { value: guess[k], status: parsed ? 'check' : 'ok', source: parsed ? tag : '앱 매칭' };
    });
    if (guess.material && !VS.material) VS.material = guess.material;
    if (guess.gender === 'Women' && !(parsed && parsed.gender)) VS.gender = 'Women';
    if (guess.handed === 'Left' && !(parsed && parsed.handed)) VS.handed = 'Left';
  }
  if (VS.material) VS.materialSrc = 'spoken';
  vsAutoMaterial();
  VS.record.initial = vsSnapshot();
  vsEl('vc-confirm-card').style.display = '';
  renderVoiceFields();
  if (vsEl('vc-confirm-card').scrollIntoView) vsEl('vc-confirm-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function vsSnapshot() {
  const o = {};
  VF.forEach(d => { const f = VS.fields[d.k] || {}; o[d.k] = { value: f.value || '', status: f.status || 'empty' }; });
  Object.assign(o, { gender: VS.gender, handed: VS.handed, material: VS.material, materialSrc: VS.materialSrc, grip: VS.grip });
  return o;
}
function vsVisible() {
  const t = vsType();
  return VF.filter(d => {
    if (d.k === 'number') return VOICE.numberTypes.includes(t);
    if (d.k === 'pcs') return t === 'Iron Set';
    if (d.k === 'loft') return !['Putter', 'Iron Set', 'Full Set'].includes(t);
    if (d.k === 'flex') return t !== 'Putter';
    return true;
  });
}
function renderVoiceFields() {
  const TL = V_TIER_LABEL;
  vsEl('vc-fields').innerHTML = vsVisible().map(d => {
    const f = VS.fields[d.k] || { value: '', status: 'empty' };
    const badge = f.status === 'ok' ? ('✓ ' + (f.source || '확인됨')) : f.status === 'check' ? ('⚠ ' + (f.source || '확인 필요')) : '못 들음';
    const chips = (f.cands || []).filter(c => c.value !== f.value).slice(0, 3)
      .map(c => `<button type="button" class="vc-chip" data-f="${d.k}" data-v="${escHtml(c.value)}">${escHtml(c.value)}<small>${c.tier ? TL[c.tier] + ' ' : ''}${Math.round(c.score * 100)}</small></button>`).join('');
    const flexChips = d.k === 'flex' ? VOICE.flexCodes.filter(c => c !== f.value).map(c => `<button type="button" class="vc-chip" data-f="flex" data-v="${c}">${c}</button>`).join('') : '';
    const canSay = d.k !== 'pcs';
    const listening = VS.fieldListening === d.k;
    return `<div class="vc-field ${f.status}" id="vcf-${d.k}">
      <div class="vc-f-head"><span class="vc-f-label">${d.label}</span><span class="vc-f-badge">${escHtml(badge)}</span></div>
      <input type="text" class="form-input vc-f-input" id="vci-${d.k}" value="${escHtml(f.value)}" placeholder="—" data-f="${d.k}">
      ${f.heard ? `<div class="vc-f-heard">들은 말: "${escHtml(f.heard)}"</div>` : ''}
      ${f.miss ? `<div class="vc-f-miss">못 알아들음: "${escHtml(f.miss)}" <button type="button" class="btn-sm btn-outline" data-raw="${d.k}">들은 그대로 쓰기</button></div>` : ''}
      ${(chips || flexChips) ? `<div class="vc-chips">${chips}${flexChips}</div>` : ''}
      ${canSay ? `<button type="button" class="btn-sm btn-outline vc-say ${listening ? 'listening' : ''}" data-say="${d.k}">${listening ? '● 듣는 중… (누르면 중지)' : '🎤 이 필드만 다시 말하기'}</button>` : ''}
    </div>`;
  }).join('');
  const box = vsEl('vc-fields');
  box.querySelectorAll('.vc-chip').forEach(el => el.addEventListener('click', () => applyVoiceField(el.dataset.f, el.dataset.v, 'button')));
  box.querySelectorAll('[data-say]').forEach(el => el.addEventListener('click', () => sayVoiceField(el.dataset.say)));
  box.querySelectorAll('[data-raw]').forEach(el => el.addEventListener('click', () => { const k = el.dataset.raw; applyVoiceField(k, (VS.fields[k] || {}).miss || '', 'voice-raw'); }));
  box.querySelectorAll('.vc-f-input').forEach(el => el.addEventListener('change', () => applyVoiceField(el.dataset.f, el.value.trim(), 'keyboard')));
  renderVoiceToggles();
  const ex = [];
  if (VS.extra.price != null) ex.push('Price $' + VS.extra.price);
  if (VS.extra.putter_length != null) ex.push('Putter ' + VS.extra.putter_length + '"');
  vsEl('vc-extra').textContent = ex.join(' · ');
}
function renderVoiceToggles() {
  document.querySelectorAll('#vc-gender button').forEach(b => b.classList.toggle('active', b.dataset.val === VS.gender));
  document.querySelectorAll('#vc-handed button').forEach(b => b.classList.toggle('active', b.dataset.val === VS.handed));
  document.querySelectorAll('#vc-material button').forEach(b => b.classList.toggle('active', b.dataset.val === VS.material));
  document.querySelectorAll('#vc-grip button').forEach(b => b.classList.toggle('active', b.dataset.val === VS.grip));
  const note = vsEl('vc-mat-note');
  if (note) {
    const why = { shaft: '샤프트 이름 기준', type: vsType() + ' 기본값' }[VS.materialSrc];
    note.textContent = why ? '재질 자동: ' + VS.material + ' (' + why + ') — 틀리면 버튼으로 변경' : '';
  }
}
function setVoiceToggle(which, v) {
  const before = VS[which];
  if (which === 'material') {
    if (before === v && VS.materialSrc !== 'shaft' && VS.materialSrc !== 'type') { VS.material = ''; VS.materialSrc = ''; vsAutoMaterial(); }  // 다시 누르면 해제 → 자동 선택으로
    else { VS.material = v; VS.materialSrc = 'button'; }
  } else VS[which] = v;
  if (VS.record && before !== VS[which]) VS.record.corrections.push({ field: which, from: before, to: VS[which], via: 'button' });
  renderVoiceToggles();
}
/* (v27) 샤프트 재질 자동 선택 — 순서: 말한 재질 > 샤프트 이름 > 클럽 종류 기본값. 말하거나 버튼으로 고른 값은 덮어쓰지 않음 */
function vInferMaterial(shaft, type) {
  const s = String(shaft || '').trim();
  if (s) {
    if (VOICE.steelFiberShaft.test(s)) return { v: 'SteelFiber', src: 'shaft' };
    if (/\bsteel\b/i.test(s)) return { v: 'Steel', src: 'shaft' };
    if (VOICE.graphiteShaft.test(s)) return { v: 'Graphite', src: 'shaft' };
    if (VOICE.steelShaft.test(s)) return { v: 'Steel', src: 'shaft' };
    // 목록에 없는 이름(DB의 "Original"·브랜드명·퍼터 헤드명 등)은 판단하지 않고 클럽 종류 기본값으로
  }
  const d = VOICE.materialByType[type];
  return d ? { v: d, src: 'type' } : { v: '', src: '' };
}
function vsAutoMaterial() {
  if (VS.materialSrc === 'spoken' || VS.materialSrc === 'button') return;
  const r = vInferMaterial((VS.fields.shaft || {}).value, vsType());
  VS.material = r.v; VS.materialSrc = r.src;
}
function vParseGrip(text) {
  for (const [v, re] of VOICE.gripWords) if (re.test(String(text || ''))) return v;
  return '';
}
/* 필드 값 교체 — 브랜드/모델이 바뀌면 하위 필드 재검증 */
function applyVoiceField(field, value, via, log) {
  const type = vsType();
  const before = (VS.fields[field] || {}).value || '';
  let f;
  if (field === 'brand' || field === 'model' || field === 'shaft') {
    if (field !== 'brand') { /* ctx 는 현재 브랜드/모델 기준 */ }
    f = value ? vVerifyName(field, value, vsCtx()) : { value: '', status: 'empty', source: '', cands: [] };
    if (via !== 'keyboard' && f.status === 'check' && value) f.source = 'DB에 없음 — 들은 그대로';
  } else if (field === 'flex') {
    const v = vNormFlex(value);
    f = v ? { value: v, status: 'ok', source: '' } : { value, status: value ? 'check' : 'empty', source: value ? '허용값 아님' : '' };
  } else if (field === 'number') {
    const v = vNormNumber(value, type);
    f = v ? { value: v, status: 'ok', source: '' } : { value, status: value ? 'check' : 'empty', source: value ? '번호 형식 확인' : '' };
  } else if (field === 'pcs') {
    const v = vNormPcs(value);
    f = v ? { value: v, status: 'ok', source: '' } : { value, status: value ? 'check' : 'empty', source: value ? '예: 7pcs(4-P)' : '' };
  } else {
    const v = parseFloat(value);
    f = !isNaN(v) ? { value: String(v), status: 'ok', source: '' } : { value, status: value ? 'check' : 'empty', source: '' };
  }
  if (log && log.cands) f.cands = log.cands;
  if (log && log.heard) f.heard = log.heard;
  VS.fields[field] = f;
  if (field === 'brand' && VS.fields.model.value) VS.fields.model = Object.assign(vVerifyName('model', VS.fields.model.value, vsCtx()), { heard: VS.fields.model.heard });
  if ((field === 'brand' || field === 'model') && VS.fields.shaft.value) VS.fields.shaft = Object.assign(vVerifyName('shaft', VS.fields.shaft.value, vsCtx()), { heard: VS.fields.shaft.heard });
  vsAutoMaterial();   // (v27) 샤프트가 바뀌면 자동 재질도 다시 판단
  if (VS.record && before !== f.value) {
    const c = { field, from: before, to: f.value, via };
    if (log) ['alts', 'scores', 'path', 'claudeMs', 'claudePick', 'claudeError'].forEach(k => { if (log[k] !== undefined) c[k] = log[k]; });
    VS.record.corrections.push(c);
  }
  renderVoiceFields();
}

/* ---------------- 이 필드만 다시 말하기 (단계별) ---------------- */
function stopVoiceField() { if (VS.fieldRec) { try { VS.fieldRec.stop(); } catch (e) {} } }
function sayVoiceField(field) {
  if (VS.fieldListening === field) { stopVoiceField(); return; }
  stopVoiceMain(); stopVoiceField();
  if (!vsSR()) { toast('이 브라우저는 음성 인식을 지원하지 않습니다', true); return; }
  const r = vsMakeRec(false);
  VS.fieldRec = r; VS.fieldListening = field;
  let alts = [];
  r.onresult = (ev) => { const fin = []; for (let i = 0; i < ev.results.length; i++) if (ev.results[i].isFinal) fin.push(ev.results[i]); if (fin.length) alts = vsCollectAlts(fin); };
  r.onerror = (ev) => { if (VS.record) VS.record.errors.push('field:' + field + ':' + ev.error); toast(vsErrorMsg(ev.error), true); };
  r.onend = async () => { VS.fieldRec = null; VS.fieldListening = null; renderVoiceFields(); if (alts.length) await resolveVoiceField(field, alts); };
  try { r.start(); } catch (e) { VS.fieldListening = null; toast('음성 시작 실패: ' + e.message, true); }
  renderVoiceFields();
}
async function resolveVoiceField(field, alts) {
  const type = vsType();
  const log = { alts, path: 'local' };
  if (field === 'flex')   { const v = vParseFlex(alts);         return v ? applyVoiceField('flex', v, 'voice', log)   : toast('플렉스를 못 알아들었어요: ' + alts[0], true); }
  if (field === 'loft')   { const v = vParseLoft(alts);         return v ? applyVoiceField('loft', v, 'voice', log)   : toast('숫자를 못 알아들었어요: ' + alts[0], true); }
  if (field === 'number') { const v = vParseNumber(alts, type); return v ? applyVoiceField('number', v, 'voice', log) : toast('번호를 못 알아들었어요: ' + alts[0], true); }
  // 이름 필드: 앱 매칭 → 확신 낮고 키가 있으면 Claude 보조
  const ctx = vsCtx();
  const ranked = vRankNames(field, alts, ctx, 5);
  log.scores = ranked.map(r => [r.value, +r.score.toFixed(2)]);
  const top = ranked[0], second = ranked[1];
  if (top && top.score >= 0.9 && (!second || top.score - second.score >= 0.05))
    return applyVoiceField(field, top.value, 'voice', Object.assign(log, { cands: ranked, heard: alts[0] }));
  if (getApiKey() && (!top || top.score < 0.75)) {
    try {
      const pick = await claudePickField(field, alts, ctx);
      Object.assign(log, { path: 'claude-assist', claudeMs: pick.ms, claudePick: { value: pick.value, in_db: pick.in_db } });
      if (pick && pick.value) {
        const v = vVerifyName(field, pick.value, ctx);
        return applyVoiceField(field, v.value, 'voice', Object.assign(log, { cands: vRankNames(field, [pick.value, ...alts], ctx, 3), heard: alts[0] }));
      }
    } catch (e) { log.claudeError = String(e.message || e); }
  }
  if (top && top.score >= 0.6) {     // 애매: 1위로 채우되 노랑 + 후보 버튼
    applyVoiceField(field, top.value, 'voice', Object.assign(log, { cands: ranked, heard: alts[0] }));
    VS.fields[field].status = 'check'; VS.fields[field].source = '후보 중 확인 필요'; renderVoiceFields();
    return;
  }
  // 맞는 후보 없음 → 칸을 덮어쓰지 않음 (PoC 1차: "Tennessee", "symptomaticity" 같은 글자가 칸에 들어가던 문제)
  const f = VS.fields[field];
  f.miss = alts[0];
  if (ranked.length) f.cands = ranked;
  if (VS.record) VS.record.misses.push(Object.assign({ field }, log));
  toast('못 알아들었어요: "' + alts[0] + '" — 다시 말하거나 [들은 그대로 쓰기]', true);
  renderVoiceFields();
}

/* ---------------- Edit 로 넘기기 ---------------- */
function voiceContinue() {
  const type = vsType();
  if (!type) { toast('Club Type을 먼저 선택하세요', true); return; }
  stopVoiceField();
  const F = k => (VS.fields[k] || {}).value || '';
  if (!F('brand') && !F('model')) { toast('Brand / Model 중 하나는 있어야 합니다', true); return; }
  // populateEditForm 은 사진 AI 결과 형식을 그대로 받는다 (샤프트는 한 문자열 → shaft_model, 직접 입력 경로와 동일)
  populateEditForm({
    club_type: type, brand: F('brand'), model: F('model'),
    loft: F('loft') || null, shaft_brand: '', shaft_model: F('shaft'),
    shaft_flex: F('flex') || '-', shaft_material: VS.material || '',
    gender: VS.gender, handed: VS.handed,
    club_number: (type === 'Single Iron' || type === 'Wedge') ? (F('number') || null) : null,
    putter_length: VS.extra.putter_length != null ? VS.extra.putter_length : null,
  });
  if ((type === 'Wood' || type === 'Hybrid') && F('number')) {
    const sel = document.getElementById('f-club-number');
    if ([...sel.options].some(o => o.value === F('number'))) sel.value = F('number');
  }
  if (type === 'Iron Set' && F('pcs')) document.getElementById('f-iron-pcs').value = F('pcs');
  setToggleVal('tg-grip', VS.grip || FORM_DEFAULTS.grip);   // (v27) 확인 화면 Grip → Edit
  if (VS.extra.price != null) document.getElementById('f-price').value = VS.extra.price;
  regenerateFields();
  vsSaveRecord();
  showScreen('edit');
  toast('음성 입력 반영 — 나머지를 확인하세요');
}

/* ---------------- 기록 (튜닝용, 최근 100건) ---------------- */
function vsReadLog() { try { return JSON.parse(localStorage.getItem(VOICE_LOG_KEY) || '[]'); } catch (e) { return []; } }
function vsSaveRecord() {
  if (!VS.record) return;
  const final = vsSnapshot();
  const shown = vsVisible().map(d => d.k);
  const rec = Object.assign({}, VS.record, {
    final, fieldsShown: shown,
    changedFields: shown.filter(k => (VS.record.initial && VS.record.initial[k] || {}).value !== final[k].value),
    totalMs: VS.record.t0 ? Date.now() - VS.record.t0 : null,
  });
  delete rec.t0;
  const log = vsReadLog(); log.push(rec);
  while (log.length > VOICE_LOG_MAX) log.shift();
  try { localStorage.setItem(VOICE_LOG_KEY, JSON.stringify(log)); } catch (e) { console.warn('voice_log 저장 실패', e); }
  VS.record = null;
  renderVoiceLogCount();
}
function renderVoiceLogCount() { const el = vsEl('vc-log-count'); if (el) el.textContent = vsReadLog().length; }
async function copyVoiceLog() {
  const log = vsReadLog();
  if (!log.length) { toast('음성 기록이 없습니다'); return; }
  const text = JSON.stringify({ app: 'registration_app v25 voice', ua: navigator.userAgent, count: log.length, records: log });
  try { await navigator.clipboard.writeText(text); toast('음성 기록 ' + log.length + '건 복사됨'); }
  catch (e) { const ta = vsEl('vc-log-fallback'); ta.value = text; ta.style.display = ''; ta.focus(); ta.select(); toast('자동 복사 실패 — 아래 내용을 길게 눌러 복사하세요', true); }
}
