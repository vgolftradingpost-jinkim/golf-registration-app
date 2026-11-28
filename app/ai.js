/* ================================================================
   ai.js — Claude 텍스트 호출 (음성 해석)
   의존: rules.js (CLAUDE_DEFAULT_MODEL, CLAUDE_RETIRED_MODELS, VOICE, RULES),
        match.js (getBrandCandidates, getModelCandidates, vGroup, vCandsFor),
        index.html 전역 (getApiKey, getModel, setModel, toast, openApiKeyModal)
   v12 (2026-05-30) 모듈 분리
   v25 (2026-11-27) 사진 분석(callClaudeVision/analyzePhotos) 제거 → 음성 받아쓰기 해석으로 교체
                    · 텍스트만 전송(사진 6장 대비 가벼움) · 후보 목록은 프롬프트 캐싱
                    · 모델 없음/서비스 종료(404) 시 기본 모델로 1회 재시도 + 저장값 교체
   계획서: docs/improve-plan_voice-input_20261127.md
   ================================================================ */

function isModelError(status, msg) {
  return status === 404 || /^model:/i.test(msg || '') || /not[_ ]found/i.test(msg || '');
}

/* content: 문자열 또는 content block 배열. 반환 { json, usage, model, ms } */
async function callClaudeText(content, maxTokens = 900, timeoutMs = 25000) {
  const apiKey = getApiKey();
  if (!apiKey) { const e = new Error('No API key set'); e.code = 'no_key'; throw e; }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = Date.now();
  const send = (model) => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal: ctrl.signal,
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'user', content }] }),
  });
  try {
    let model = getModel();
    let resp = await send(model);
    let fallbackFrom = null;
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      const msg = (err.error && err.error.message) || ('API error ' + resp.status);
      if (isModelError(resp.status, msg) && model !== CLAUDE_DEFAULT_MODEL) {
        // 저장된 모델을 쓸 수 없음 → 기본 모델로 재시도하고 설정값도 교체 (다음부터 바로 기본 모델)
        fallbackFrom = model;
        model = CLAUDE_DEFAULT_MODEL;
        if (typeof setModel === 'function') setModel(model);
        toast('모델 ' + fallbackFrom + ' 사용 불가 → ' + model + '로 변경했습니다');
        resp = await send(model);
        if (!resp.ok) { const e2 = await resp.json().catch(() => ({})); const er = new Error((e2.error && e2.error.message) || ('API error ' + resp.status)); er.status = resp.status; throw er; }
      } else { const er = new Error(msg); er.status = resp.status; throw er; }
    }
    const data = await resp.json();
    const text = ((data.content && data.content[0] && data.content[0].text) || '').trim();
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    const body = m ? m[1].trim() : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    try {
      return { json: JSON.parse(body), usage: data.usage || null, model, fallbackFrom, ms: Date.now() - t0 };
    } catch (e) {
      console.error('AI JSON parse failed. Raw response:', text);
      const er = new Error('AI 응답 형식 오류 — 다시 시도하거나 확인 화면에서 직접 고쳐 주세요.');
      er.code = 'parse_error'; er.raw = text; throw er;
    }
  } finally { clearTimeout(timer); }
}

/* 공통 오류 안내 — 반환: 사용자에게 보인 메시지 */
function handleApiError(err) {
  const msg = String((err && err.message) || err || '');
  let shown;
  if (err && err.code === 'no_key') { shown = 'API 키가 없습니다 — 앱 매칭으로 채운 값을 확인해 주세요.'; }
  else if (msg.includes('API key') || msg.includes('x-api-key') || (err && err.status === 401) || msg.includes('authentication')) {
    shown = 'API 키가 유효하지 않습니다. 설정을 확인하세요.'; openApiKeyModal();
  }
  else if ((err && err.status === 429) || msg.toLowerCase().includes('rate_limit')) shown = '요청 한도 초과 — 잠시 후 다시 시도해 주세요.';
  else if ((err && err.status === 529) || msg.toLowerCase().includes('overloaded')) shown = 'Claude 서버 혼잡 — 잠시 후 다시 시도해 주세요.';
  else if (err && err.code === 'parse_error') shown = msg;
  else if ((err && err.name === 'AbortError') || msg.toLowerCase().includes('timeout')) shown = '응답 지연으로 중단됨 — 네트워크 확인 후 다시 시도해 주세요.';
  else if (msg.toLowerCase().includes('failed to fetch') || msg.toLowerCase().includes('network')) shown = '네트워크 연결 실패 — 인터넷 상태를 확인하세요.';
  else shown = 'Claude 해석 실패: ' + msg;
  toast(shown, true);
  return shown;
}

/* ---- 음성 문장 해석 ---- */
function voiceCandidateText(type) {
  const lines = [];
  for (const b of getBrandCandidates(type)) {
    const models = vGroup(getModelCandidates(type, b)).map(c => c.value);
    if (models.length) lines.push(b + ': ' + models.join(' | '));
  }
  return lines.join('\n');
}
function voiceNumberHint(type) {
  if (type === 'Wood')   return '- club_number: wood number like "3W", "5W". A standalone small number (2-9) near "wood"/"우드" or at the end of the sentence is usually the club number, NOT the flex.';
  if (type === 'Hybrid') return '- club_number: hybrid number like "3H", "4H". A standalone small number (2-7) near "hybrid"/"하이브리드"/"유틸" or "N번" is usually the club number.';
  if (type === 'Single Iron') return '- club_number: iron number like "7", "4", or wedge letters "P","A","S" if spoken.';
  if (type === 'Wedge')  return '- club_number: only PW / AW / GW / SW / LW if spoken. A number like 52 or 56 is the loft, not club_number.';
  return '- club_number: null.';
}
/* 정적 부분(지시 + 후보 목록)은 Type 별로 동일 → cache_control 로 캐싱. 받아쓴 문장만 매번 바뀜 */
function buildVoicePrompt(type, texts) {
  const staticText = `You convert a spoken golf club description into structured fields.
The text comes from phone speech-to-text and may be misrecognized. It may be English or Korean (Korean words are often phonetic spellings of English brand/model/shaft names).

Club type (already confirmed by the user): ${type}

Our sales database — brands and models for this club type (models separated by " | "). Use the EXACT spelling from this list when the spoken item matches it:
${voiceCandidateText(type)}

Rules:
- Fix misrecognition by sound and context, e.g. "venus red" → "Ventus Red", "ten say"/"10-day"/"텐셋" → "TENSEI", "sim two max"/"seem to max" → "SIM2 MAX", "g four thirty" → "G430", "route" → "wood", "Steve"/"스티브"/"스틱" → stiff, "복희" → "Vokey", "젝시오" → "XXIO".
- If the speaker corrects themselves ("X ... no, Y" or repeats a more specific name), use the final/more specific one.
- brand / model: if it matches the list, return the exact list spelling with "in_db": true. Otherwise return your best English spelling with "in_db": false. The model must belong to the returned brand.
- Do not add anything that was not spoken. A field that was not spoken is null.
- shaft: shaft brand + model as spoken (e.g. "Fujikura Ventus Red 6"), without flex. Do NOT put a material alone ("steel", "graphite", "스틸") here — that is shaft_material.
- shaft_material: "Graphite" or "Steel" only if spoken (graphite/그라파이트/steel/스틸), else null.
- flex: one of R, S, R(S), X, L, A, Uni (stiff=S, regular=R, stiff-regular/SR=R(S), extra stiff=X, ladies=L, senior=A).
- loft: number only (e.g. 10.5).
${voiceNumberHint(type)}
- iron_pcs: ${type === 'Iron Set' ? 'number of clubs in the set as "Npcs", plus the range if spoken as "Npcs(start-end)" — e.g. "7pcs(4-P)", "6pcs(5-P)", "8pcs(4-P,A)", "6pcs". "여섯 개"=6, "4번부터 P까지"=4-P.' : 'null.'}
- gender: "Women" only if ladies/women/여성 was spoken, otherwise null. handed: "Left" only if left/lefty/left-handed/왼손 was spoken, otherwise null.
- price: number if a price was spoken, otherwise null. putter_length: number in inches if spoken, otherwise null.
- confidence per field: "high" | "medium" | "low". heard: the exact words from the speech you used for that field.

Return ONE JSON object only, no markdown:
{"brand":{"value":"","in_db":true,"confidence":"","heard":""},"model":{"value":"","in_db":true,"confidence":"","heard":""},"shaft":{"value":"","confidence":"","heard":""},"shaft_material":null,"flex":{"value":"","confidence":"","heard":""},"loft":{"value":null,"confidence":"","heard":""},"club_number":{"value":null,"confidence":"","heard":""},"iron_pcs":null,"gender":null,"handed":null,"price":null,"putter_length":null}`;
  const dynamicText = `Speech recognition alternatives (best first):\n${texts.map((t, i) => (i + 1) + '. ' + t).join('\n')}`;
  return [
    { type: 'text', text: staticText, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: dynamicText },
  ];
}
async function parseVoiceTranscript(texts, type) {
  return callClaudeText(buildVoicePrompt(type, texts), 900);
}
/* 필드 하나 재입력 시 로컬 매칭 확신이 낮을 때 — 그 필드 후보 안에서 고르기 */
async function claudePickField(field, alts, ctx) {
  const list = vCandsFor(field, ctx).slice(0, field === 'shaft' ? 250 : 300).map(c => c.value);
  const label = { brand: 'golf club brand', model: 'golf club model', shaft: 'golf shaft' }[field];
  const prompt = `Phone speech-to-text heard a ${label} (may be misrecognized; may be Korean phonetic spelling of an English name).
Club type: ${ctx.type}${field !== 'brand' && ctx.brand ? ', brand: ' + ctx.brand : ''}${field === 'shaft' && ctx.model ? ', model: ' + ctx.model : ''}
Heard (alternatives): ${alts.map(a => '"' + a + '"').join(', ')}
Candidates from our database (most common first): ${list.join(' | ')}
If one candidate matches what was said, return it exactly. Otherwise return your best English spelling and "in_db": false.
Return JSON only: {"value":"","in_db":true}`;
  const r = await callClaudeText(prompt, 200, 15000);
  return Object.assign({}, r.json, { ms: r.ms, model: r.model });
}
