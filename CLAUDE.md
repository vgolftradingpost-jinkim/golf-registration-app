# Golf Club Registration App — Project Context

## 프로젝트 개요
중고 골프채 등록용 모바일 PWA 앱.
스마트폰 카메라로 골프채 사진 촬영 → Claude Vision API 자동 인식 → 가격 조회 → 등록.

**사용자:** Jin (vgolftradingpost@gmail.com)
**GitHub:** https://github.com/vgolftradingpost-jinkim/golf-registration-app
**라이브 URL:** https://vgolftradingpost-jinkim.github.io/golf-registration-app/app/
**로컬 서버:** `start_server.bat` 더블클릭 → http://[IP]:8080/app/

---

## 파일 구조
```
03 registration_app/          ← 폴더명 변경 (구: 03 golf-club-app)
├── app/index.html   ← 메인 앱 (단일 파일 PWA)
├── docs/data_analysis.md
├── CLAUDE.md
├── start_server.bat / push.bat / setup_github.ps1 / reset_and_push.bat
```
> ⚠️ `golf_db.json`, `brands.json`, `golf_inventory.xlsx` 은 v9에서 삭제됨

---

## 앱 구조 (index.html) — v28 기준
- **Screen 1 (Input):** Club Type 선택 → **🎤 음성 입력(기본)** 또는 ⌨️ 직접 입력. 음성: 한 문장 → Claude 해석 → DB 검증 → 확인 화면(틀린 필드만 후보 버튼/필드만 다시 말하기/자판) → Edit. (v25에서 사진 촬영·AI 사진 분석 **전량 제거**. 내부 ID `screen-capture`/`nav-capture`/`capture-type`는 유지)
- **Screen 2 (Edit):** 입력 결과 편집 + VGT Price(→ Gemini 앱으로 시세 질문 넘기기) + 저장. (v26에서 VGT Store 인앱 조회·eBay 링크 **삭제**)
- **Screen 3 (List):** 등록 목록 + CSV/XLSX 내보내기
- **API:** `callClaudeText()`(ai.js) → `https://api.anthropic.com/v1/messages` 직접 호출, **텍스트만** 전송(max_tokens 900). 후보 목록 블록은 프롬프트 캐싱. 모델 오류(404) 시 `CLAUDE_DEFAULT_MODEL`로 1회 재시도 + 설정값 교체
- **VGT Price (v26):** `openGeminiPrice()` → `TITLE\nSPEC\n중고시세` 를 클립보드 복사 → Gemini 앱 실행(안드로이드 intent, 그 외 웹) → 돌아오면 PRICE 칸 포커스. 시세 판단은 사용자 Gemini 의 스킬(“중고시세” 키워드로 자동 적용)이 담당, 가격은 수동 입력

---

## 데이터 기준 (매핑 규칙)

### TYPE
Driver / Wood / Hybrid / Iron Set / **Single Iron** / Wedge / Putter / Full Set / Etc  ← (v23) 앱 선택지. 코드 단일 소스: `app/rules.js` `RULES.types`
- **Single Iron**(v23 신설): 단품 아이언(#1~#9), 유틸리티·드라이빙 아이언 포함. 과거에는 `Etc`로 등록했음
- **Wedge**: PW/AW/SW/GW/LW, `#10(PW)`, `#11(AW)` — Single Iron에서 웨지 번호를 고르면 자동 전환
- **Etc**: 액세서리·수수료용으로만 사용 (Shopify 타입 정리 2026-11-26과 동일)
- `Shaft` / `Rental`: 과거 데이터에만 존재(앱 선택지 없음, 수정 모달에서는 보존)

### FLEX 코드 / 전체명
`-`(N/A) / R / S / R(S) / X / L / A / W(Wdg)
Regular-flex / Stiff-flex / Stiff/Regular-flex / eXtra stiff-flex / Ladies-flex / A(Senior)-flex / Wedge-flex

### TITLE 형식
`{Brand} {TYPE} / {Model} / {Degrees or ClubNum} [/ pcs] [/ Women] [/ Lefty] / {Flex}`  ← Flex는 항상 맨 뒤
- Wood/Hybrid: `TaylorMade Wood / SIM / 5W(18.5) / S`
- Iron Set: `Callaway Iron Set / Apex / 7pcs / R`
- Single Iron (v23): `TaylorMade Single Iron / P790 / #7 Iron / S` — **로프트 미표기**(번호를 안 골라도 도수는 TITLE에 넣지 않음)
- Wedge: `Mizuno Wedge / JPX 923 / PW(46.0) / S`, `#10(PW)`·`#11(AW)`는 로프트 없이 `Titleist Wedge / T200 / #10(PW) / S`

**TITLE의 Flex 표기 규칙 (v21)** — 코드 단일 소스: `app/rules.js` `titleFlexLabel()` / `normalizeTitleTags()`

| 조건 | TITLE 표기 | 예시 |
|------|-----------|------|
| Gender=**Women** + Flex `L` | **`L` 생략** (Women 태그로 이미 Ladies 사양이 드러남) | `XXIO Driver / 12 / 11.5 / Women` |
| Flex `A` | **`A(Senior)`** (다른 flex는 원본 유지) | `HONMA Wood / TW / 3W(15.0) / A(Senior)` |
| Flex `-`(N/A), `W`(Wedge) | 생략 (기존과 동일) | `TaylorMade Wedge / MG4 / SW(56.0)` |

> Export(CSV/XLSX)는 출력 직전 `normalizeTitleTags(e.title, e.gender)`를 거치므로
> **구 규칙으로 저장된 항목도 내보내기 결과에는 위 규칙이 적용**된다(저장 데이터 자체는 무변경).

### SPEC 형식
`{shaft} shaft, {weight}g, {flex-full}, [pcs,] {degrees} degrees, {gender}'s {handed}-handed`
- Iron Set: `Stiff-flex, 7pcs(#4,5,6,7,8,9,P), Men's right-handed`
- Single Iron (v23): `DG S200 Steel shaft, Stiff-flex, #7 Single Iron, 30.0 degrees, Men's right-handed`
- Wedge: `…, PW, 46.0 degrees, …` / `…, #10(PW), 45.0 degrees, …`
- Wedge/Putter: flex 생략 (단, Single Iron에서 Wedge로 자동 전환된 경우 아이언 샤프트 flex 유지)

### CODE 규칙
`YYMM + 4자리 시퀀스(2001부터)` 예: 26042001

---

## LOFT_TABLE (Wood/Hybrid 자동 도수)
```
Wood Men:   2W=12.0, 3W=15.0, 4W=17.0, 5W=18.5, 7W=21.5, 9W=25.0
Wood Women: 2W=14.0, 3W=16.5, 4W=18.5, 5W=20.5, 7W=23.5, 9W=27.0
Hybrid Men: 2H=17.0, 3H=19.5, 4H=22.0, 5H=24.5, 6H=27.5, 7H=30.5
Hybrid Women: 2H=19.5, 3H=21.5, 4H=24.0, 5H=26.5, 6H=29.5, 7H=32.0
```

---

## 현재 상태 (v26, 2026-11-28) — **VGT Price 단순화: 인앱 VGT 조회·eBay 삭제 → Gemini 앱으로 시세 질문 넘기기** (아래 v26 변경 참조)

## 이전 상태 (v25, 2026-11-27) — **사진 분석 제거 → 음성 입력 전환** (한 문장 + Claude 해석 + 확인 화면, 아래 v25 변경 참조)

## 이전 상태 (v24, 2026-11-27) — 매칭 마스터 통째 교체: Shopify 상품 export(2026_11.xlsx) 기반 9,181행, 브랜드·모델 표기 정규화 (아래 v24 변경 참조)

## 이전 상태 (v23, 2026-11-27) — Single Iron 타입 도입: 매칭 데이터 Etc 재분류 + 앱 로직 + 폰 저장 데이터 일괄 변환 (아래 v23 변경 참조)

## 이전 상태 (v22, 2026-08-27) — VGT Store 조회 복구: corsproxy.io 익명 사용 중단(403) 대응 프록시 폴백 체인 도입 (아래 v22 변경 참조)

## 이전 상태 (v21, 2026-08-22) — TITLE flex 표기 규칙 정정: Women+`L` 생략 / `A` → `A(Senior)`, Export 시점 정규화 도입 (아래 v21 변경 참조)

## 이전 상태 (v20, 2026-08-18) — DB 갱신을 **월 1회 수작업**으로 전환: `Export DB` 버튼 철회, `incoming/` + 양식 파일 유지 (아래 v20 변경 참조)

## 이전 상태 (v19, 2026-08-18) — 폰 누적분 → 기준 DB 흡수 경로 개통 (⚠️ **앱 부분은 v20에서 철회**)

## 이전 상태 (v18, 2026-08-17) — 저장소 정비: `.gitattributes`로 CRLF 노이즈 차단 + `sync_pull.bat` 안전화 (앱 코드 무변경)

## 이전 상태 (v17, 2026-06-28) — TITLE flex 위치 수정: flex가 항상 맨 뒤로 (아래 v17 변경 참조)

## 이전 상태 (v16, 2026-06-09) — 직접입력 순서 변경: Model 먼저 → Brand 자동확정(+수정) → Shaft 전체검색 (아래 v16 변경 참조)

## 이전 상태 (v15, 2026-06-04) — 1차 검증 피드백: SHAFT 전체 검색형 + VGT/eBay 조회 쿼리 단순화 (아래 v15 변경 참조)

## 이전 상태 (v14, 2026-06-04) — 직접 입력 UI 개편: 검색형 드롭다운 + 음성 제거 (아래 v14 변경 참조)

## 이전 상태 (v13, 2026-06-04) — 자판/음성 직접 입력 추가 (아래 v13 변경 참조)

## 이전 상태 (v12, 2026-05-30)
- 폴더명 변경: `03 golf-club-app` → `03 registration_app` (v11)
- Screen 2 하단 버튼 2개로 분리 (v11):
  - `Save` — 저장 후 현재 화면 유지 (일부 항목만 바꿔 재저장 가능)
  - `Save & Next` — 저장 후 캡처 화면으로 이동 (기존 동작)
- GitHub push 방식: git 히스토리 orphan 리셋 완료 (토큰 노출 커밋 제거)
- push.bat 경로 수정 완료 (`03 registration_app`)

### v12 변경 (2026-05-30, Code Review 1~3차 반영)

**1차 — 즉시 수정 4건**
- **SW 캐시 정리**: `sw.js` ASSETS에서 삭제된 `golf_db.json`/`brands.json` 제거, `icon-192/512.png` 추가, `CACHE_VERSION` v6 → **v7** 승급
- **캐시 우회 확장**: `corsproxy.io`, `golftradingpost.ca` 도메인도 항상 네트워크 직접 호출
- **CSV 헤더 수정**: `'Full Set'` → **`'TYPE'`** (실제 `e.type` 데이터와 일치)
- **Dead code 제거**: `getVGTToken()` 함수, `.btn-market`/`.btn-market-vgt` CSS, `CAPTURE_SEQUENCE` 상수, `populateEditForm`의 `matches` 파라미터
- **문서 동기화**: `docs/data_analysis.md` §7-3 Flex 표를 코드와 일치화

**2차 — 구조 개선 6건**
- **RULES / FORM_DEFAULTS 상수화**: flexMap, loftTable, typeNormalize, brandNormalize, conditionMap 통합
- **resetEditForm / buildEntry 공통화**: populateEditForm/goToEditManual/saveOnly/saveEntry 중복 통합 (-약 60줄)
- **AI JSON try/catch + 에러 분기**: parse_error/401/429/529/AbortError/network/오프라인 7단계
- **localStorage 4MB 경고**: saveToStorage 시 임계 초과 시 토스트 (세션당 1회)
- **push.bat 안전화**: 상시 `--force` 제거, sw.js `CACHE_VERSION` 자동 갱신(YYYYMMDD)
- **improve-plan.md v12 정리**: 완료 항목 18건 이동, 우선순위 재정렬

**3차 — 모듈 분리 및 기능 추가 4건**
- **AI 프롬프트 영문화** + RULES.brandNormalize 기반 브랜드 hint 20종 주입 + `putter_length` 응답 필드
- **xlsx 출력 도입**: SheetJS CDN 임베드, `Export XLSX` 버튼, 셀 배경 무색(글로벌 규칙) 강제, CDN 실패 시 CSV 자동 폴백
- **모듈 분리**: `app/rules.js`, `app/ai.js`, `app/export.js` 신규 파일. index.html 인라인 `<script defer>`로 변경
- **docs Flex 표 추가 메모**: `app/rules.js`의 `RULES.flexMap`을 단일 소스로 명시

### 새 파일 구조 (v12)
```
app/
├── index.html        ← UI + STATE + 폼 로직 (인라인 <script defer>)
├── rules.js          ← RULES / FORM_DEFAULTS / normalizeBrand / LOFT_TABLE
├── ai.js             ← callClaudeVision / analyzePhotos
├── export.js         ← csvCell / exportCSV / exportXLSX
├── sw.js             ← Service Worker (v7, 모듈 JS도 캐시)
├── manifest.json
└── icon-*.png/svg
```

### v13 변경 (2026-06-04, 자판/음성 직접 입력 + 계층 자동완성)

계획서: `docs/improve-plan_manual-input_20260604.md` (9장 순서대로 구현)

- **입력 방식 선택 추가**: Screen 1에 `📷 사진으로 분석` / `⌨️ 직접 입력` 2-버튼. 기존 사진/AI 경로는 **무수정 유지**(회귀 위험 0). 사진 영역은 `#photo-mode-wrap`, 직접입력은 `#manual-mode-wrap`으로 토글(`setInputMode`).
- **직접 입력(Quick Entry)**: TYPE 선택 → BRAND → MODEL → SHAFT 계층 자동완성(빈도순 칩 + 자판 실시간 필터 + 🎤 음성). BRAND/MODEL 확정 시 `populateEditForm()` 재활용해 Edit로 이동, 나머지는 FORM_DEFAULTS/LOFT_TABLE 자동.
- **SHAFT 3단계 폴백**: BRAND+MODEL(`이 모델 기준`) → BRAND(`이 브랜드 기준`) → TYPE 전체 상위 8개(`타입 전체`). 추천에 없으면 입력값 그대로 등록(강제 매칭 금지).
- **음성**: 브라우저 내장 Web Speech `en-US` 고정. 미지원 시 마이크 버튼 자동 비활성(자판 폴백). 인식 텍스트는 퍼지 매칭(점수≥0.8)으로 보정.
- **방법 A 자동 학습**: 자동완성 후보 = `match_tree.json`(기준 7,120건) + `STATE.entries`(직접 등록) 런타임 병합. 한 번 등록한 모델/샤프트는 다음부터 후보로 노출. → `buildEntry()`에 `shaftBrand`/`shaftModel` 필드 추가됨.
- **데이터 파이프라인**: `build_match_tree.py` (프로젝트 폴더에서 `py build_match_tree.py`) → `app/data/match_tree.json`(49KB) + `app/data/shaft_index.json`(209KB). 엑셀 원본 `data/00 matching data.xlsx`.
- **SW**: `CACHE_VERSION` → `20260604`, ASSETS에 `match.js` + JSON 2종 추가.

### 새 파일 구조 (v13)
```
app/
├── index.html        ← UI + STATE + 폼 로직 + 직접입력(Quick Entry) 컨트롤러
├── rules.js          ← RULES / FORM_DEFAULTS / normalizeBrand / LOFT_TABLE
├── ai.js             ← callClaudeVision / analyzePhotos
├── export.js         ← csvCell / exportCSV / exportXLSX
├── match.js          ← (신규) 계층 자동완성 / SHAFT 폴백 / 퍼지매칭 / Web Speech / 방법A 병합
├── sw.js             ← Service Worker (20260604, match.js+JSON 캐시)
├── data/match_tree.json   ← (신규) TYPE>BRAND>MODEL:count
├── data/shaft_index.json  ← (신규) byModel/byBrand/byType
├── manifest.json
└── icon-*.png/svg
build_match_tree.py   ← (신규) 엑셀→JSON 변환
data/00 matching data.xlsx ← (신규) 매칭 원본 7,120건
```

### v28 변경 (2026-11-29, DB 신규 후보함 — 폰 학습분을 메인 DB로 넘기는 경로)
- **배경(사용자 질문)**: DB에 없어 직접 입력한 브랜드·모델·샤프트는 어디에 남나? → 방법 A 학습분은 `STATE.entries`(=`localStorage.golf_entries`) **그 자체**라서 그 폰에만 있고, 상품 삭제·`Clear All`·캐시 삭제 시 함께 사라졌다. Export XLSX 에는 SHAFT 가 없어 복구도 불가. 영구 반영은 `_template.xlsx` 수작업뿐이었다.
- **v20 철회 사유와의 차이**: v19 `Export DB` 는 판매용 Export → Clear All 사이에 **매번 눌러야** 보존되는 구조라 철회됐다. v28 후보함은 **상품 목록과 별도 저장**이라 Clear All 과 무관 → 누르는 순서·시점 제약이 없다(월 1회 아무 때나).
- **`app/match.js`**: `NEWDB_KEY='match_new'` · `newDbRead/newDbWrite` · `matchBaseReady()`(DB 로드 실패 시 기록 안 함 — 전부 신규로 보이므로) · `newComboReason(type,brand,model,shaft)`(**기준 DB만**으로 판정, `vNameKey` 로 대소문자·공백·기호 무시, Single Iron 은 Iron Set 도 조회 → `신규 브랜드`/`신규 모델`/`신규 샤프트`/`모델-샤프트 신규 조합`/`''`) · `newDbRecord(entry)`(같은 조합은 count·last 만 갱신, 샤프트는 shaftBrand+shaftModel 한 칸, 이미 브랜드로 시작하면 중복 안 붙임) · `newDbPrune()`(메인 DB에 들어간 조합 자동 제거). `entriesAsCounter()` 가 후보함 행도 합산 → Clear All 뒤에도 그 폰에서 후보·음성 인식 유지.
- **`app/index.html`**: `persistEntry()` 에서 `newDbRecord(entry)` 호출([저장만]/[저장] 공통). List 화면 맨 아래 `#newdb-box`(요약·목록·[내보내기 (N건)]·[내보낸 항목 비우기]), `renderNewDbBox()`(renderList 에서 호출), `clearExportedNewDb()`.
- **`app/export.js`**: `exportNewDb()` — 미내보냄 행만, 조합당 1행, 시트 `final` 헤더 TYPE/BRAND/MODEL/SHAFT, 파일명 `db_new_yyyyMMdd-HHmm.xlsx`(SheetJS 없으면 같은 형식 CSV). 내보낸 행은 `exported` 날짜로 표시해 재내보내기 방지.
- **`data/incoming/README.txt`**: 앱 내보내기 경로를 맨 앞에 추가.
- **검증**: match.js/export.js/인라인 `node --check` OK, index.html NUL 0. 실DB 판정: M2+TM1-217(대소문자·공백 변형 포함)→DB 있음, 신규 모델/브랜드/샤프트/조합 각각 정확, 표기 변형 같은 조합→1행 count 2, Clear All 후에도 후보 노출. SheetJS(npm 0.18.5)로 만든 파일을 `build_match_tree.py --dry-run` 이 2행 정상 판독, 실제 빌드 후 재판정 시 반영된 2건 자동 제거·미반영 1건 유지. **폰 실기 테스트는 배포 후 사용자 확인 필요**.
- **미포함**: List 편집 모달(`saveEditModal`)에서 브랜드·모델을 고친 경우는 후보함에 기록하지 않는다(저장 시점 기준).

### v27 변경 (2026-11-29, 입력 화면 Men/Right/Standard 고정 · 재질 자동 선택 · Grip 토글)
- **배경(사용자 지적)**: ① Women 상품을 저장하면 다음 상품도 Women 으로 시작(Handed·Grip 도 동일). 원인: `buildEntry()` 가 저장 때 `STATE.gender/handed/grip` 에 직전 값을 기억 → `openVoiceConfirm()`·`resetEditForm()` 이 그 값으로 시작. ② 재질(Graphite/Steel)은 "그라파이트/스틸"을 **말했을 때만** 선택되고, 안 말하면 Edit 에서 Type 과 무관하게 항상 `Graphite`(`FORM_DEFAULTS.shaftMaterial`) → N.S.PRO 아이언·웨지·퍼터가 Graphite 로 등록될 위험.
- **`app/index.html`**
  - `buildEntry()`: `STATE.gender/handed/grip` 기억 3줄 삭제.
  - `resetEditForm()`: 토글 복원을 `STATE.*` → `FORM_DEFAULTS.gender/handed/grip`(Men/Right/Standard)으로. 직접 입력 경로도 동일하게 기본값 시작. [저장만]은 폼을 리셋하지 않으므로 기존대로 값 유지.
  - 확인 카드: 재질 토글 아래 `#vc-mat-note`(자동 선택 근거 표시) + **`#vc-grip` 토글(Standard / Midsize / Jumbo) 신설**.
- **`app/voice.js`**
  - `VS.materialSrc`(`spoken`|`button`|`shaft`|`type`|`''`), `VS.grip` 추가. `openVoiceConfirm()` 은 항상 `FORM_DEFAULTS` 로 시작, 말한 값(gender/handed/재질/그립 사이즈)만 반영.
  - 신규 `vInferMaterial(shaft,type)`: SteelFiber → 이름에 `steel` → `VOICE.graphiteShaft`(스틸 브랜드의 그라파이트 모델 포함, 먼저 검사) → `VOICE.steelShaft` → 그 외(목록에 없는 이름·빈칸)는 `VOICE.materialByType`(Driver/Wood/Hybrid=Graphite, Iron Set/Single Iron/Wedge/Putter=Steel). `vsAutoMaterial()` 은 말했거나 버튼으로 고른 값은 덮어쓰지 않음. 샤프트 필드가 바뀌면(`applyVoiceField`) 자동 재질 재판단. 같은 재질 버튼을 다시 누르면 해제 → 자동 선택으로 복귀.
  - 신규 `vParseGrip(text)`: 문장에 미드사이즈/midsize → Midsize, 점보/jumbo → Jumbo, 없으면 Standard. `voiceContinue()` 에서 `tg-grip` 로 넘김.
- **직접 입력(⌨️) 경로에도 재질 자동 선택 적용(사용자 요청 추가)**: `index.html` 신규 `editAutoMaterial(shaft,type)`(voice.js `vInferMaterial` 공용, 없으면 `FORM_DEFAULTS.shaftMaterial`). `populateEditForm()` 은 넘어온 `shaft_material` > 샤프트 이름·Type 자동, `resetEditForm()`(수동 편집 진입)은 Type 기본값. Edit 화면에서 Type 을 바꿀 때는 재질을 건드리지 않음(사용자가 고른 값 보호).
- **`app/rules.js`** `VOICE`: `materialByType`, `graphiteShaft`, `steelShaft`, `steelFiberShaft`, `gripWords` 추가.
- **검증**: voice.js/rules.js/인라인 스크립트 `node --check` OK, index.html NUL 0·`</html>` 종료. `shaft_index.json` byType 상위 샤프트명으로 재질 판정 확인(NS PRO·Dynamic Gold·MODUS·KBS·CFS→Steel, TENSEI·FUBUKI·ALTA·XXIO MP·Diamana·HZRDUS·KBS TGI→Graphite, Original·브랜드명→Type 기본값). VS 흐름 시뮬레이션: 직전 STATE 가 Women/Left/Jumbo 여도 Men/Right/Standard 로 시작, "여성용…미드사이즈 그립"→Women/Midsize, 말한 재질 우선, 버튼 고정·해제 동작 확인. **폰 실기 테스트는 배포 후 사용자 확인 필요**.

### v26 변경 (2026-11-28, VGT Price → Gemini 앱으로 넘기기)
- **배경**: v22 프록시 폴백 체인(cors.sh / corsproxy / allorigins)이 2026-11-28 기준 **3개 모두 실패**(`cors.sh:Failed to fetch / corsproxy:HTTP 401 / allorigins:Failed to fetch`) → VGT Store 조회 불능. 사용자는 이미 Gemini 유료 앱의 시세 스킬(“중고시세/중고가격” 단어가 있으면 자동 적용)로 시세를 잘 확인하고 있어, 인앱 조회를 유지하지 않고 Gemini 로 넘기는 단순 구조로 결정. V-GOLF 링크·eBay 링크는 불필요(사용자 결정).
- **검토 후 기각한 안**: ① Claude API 웹검색(건당 약 $0.05~0.15) ② Gemini API + Google 검색 grounding(구독 크레딧 연동 가능하나 결제 계정·API 키 설정 필요) ③ Shopify Storefront API 로 VGT 매물 조회. → 모두 “심플하게” 요구로 보류.
- **`app/index.html`**
  - 버튼 라벨 `VGT Price`·id `btn-market-search` 는 **유지**, `onclick` 만 `openGeminiPrice()` 로 교체.
  - 신규: `buildGeminiPriceQuery()`(TITLE + SPEC + `중고시세`, 줄바꿈 구분), `copyText()`(Clipboard API → 실패 시 `execCommand('copy')` 예비), `openGeminiPrice()`(복사 → 토스트 → 400ms 후 안드로이드 `intent://gemini.google.com/app#Intent;scheme=https;package=com.google.android.apps.bard;end`, 그 외 `window.open('https://gemini.google.com/app')`), `visibilitychange` 핸들러(돌아오면 PRICE 칸 스크롤·포커스).
  - 삭제: `MARKET_PROXIES`·`fetchViaProxies()`·`triggerMarketSearch()`·`buildMarketQuery()`·`triggerEbaySearch()`, `#market-search-panel` HTML, `.market-*`/`.vgt-*`/`.btn-ebay-inline` CSS, `resetEditForm()` 의 패널 리셋 3줄.
- **`app/sw.js`**: 캐시 우회 목록에서 `corsproxy.io`·`proxy.cors.sh`·`api.allorigins.win`·`golftradingpost.ca` 제거 → `api.anthropic.com` 만. `CACHE_VERSION` 은 push.bat 이 갱신.
- **검증**: 인라인 스크립트 `node --check` OK, `sw.js`(LF 변환) `node --check` OK, 다른 모듈(voice/match/export/rules/ai.js)에 삭제 함수 참조 없음 확인. **폰 실기 테스트는 배포 후 사용자 확인 필요**(Gemini 앱이 열리는지, 복사·붙여넣기, 돌아왔을 때 PRICE 포커스).
- 계획서: `docs/improve-plan_gemini-price_20261128.md`
- **후속 문제(2026-11-28 실기기)**: VGT Price 를 누를 때마다 Gemini 의 **Play 스토어 페이지**(Uninstall/Open)가 먼저 뜸 → Open 을 눌러야 앱이 열림. 원인: intent 에 `package=com.google.android.apps.bard` 를 지정했지만 Gemini 앱에는 `https://gemini.google.com/app` 를 받는 BROWSABLE 화면이 없어, Chrome 이 대상 화면을 못 찾고 해당 패키지의 스토어 페이지로 보냄(앱 설치 여부와 무관). Chrome intent 는 BROWSABLE 화면만 띄울 수 있어 런처 실행(MAIN/LAUNCHER)도 불가.
  - 대응 PoC: `app/gemini-link-test.html`(앱 미연결) — A 공유하기(Web Share) / B 일반 링크 / C 패키지 없는 intent / D Google 앱 패키지 intent / E 현재 방식(비교).
  - **실기기 결과**(Chrome 브라우저): A 열리지만 앱 선택+Share 2번 탭 필요 / **B·C·D 모두 정상, 결과 동일**(Play 스토어 없이 바로 열림) / E Play 스토어. 열린 화면 캡처 파일명이 `…_Google.jpg` → 이 폰의 Gemini 는 **Google 앱(`com.google.android.googlequicksearchbox`) 안에서** 동작, `apps.bard` 는 링크를 받는 화면이 없는 껍데기라 E 가 실패한 것.
  - **결정: B(일반 https 링크)** — 가장 단순, 모든 기기 공통, 구글이 앱 구조를 바꿔도 최소 웹으로 열림. C 는 B 와 같은데 안드로이드 전용, D 는 Google 앱 고정이라 구조 변경 시 E 처럼 깨질 수 있어 기각. `openGeminiPrice()` 에서 intent 분기·`GEMINI_ANDROID_INTENT` 삭제, 모든 기기 `window.open('https://gemini.google.com/app')`. PoC 페이지 삭제.
  - ⚠ 남은 확인: 홈 화면 설치 PWA(standalone)에서도 Google 앱 Gemini 로 열리는지(테스트는 Chrome 탭에서 수행).

### v25 변경 (2026-11-27, 사진 분석 제거 → 음성 입력)

대대적 업그레이드 1단계. 계획·PoC 실기기 결과·진행 기록 전문: `docs/improve-plan_voice-input_20261127.md`

**사용자 확정 사항**: 폰 Android(Chrome) · 구조 = **한 문장 + Claude 해석 기본, 확인 화면에서 틀린 필드만 단계별(DB 후보) 수정** · Type은 음성 전에 직접 선택 · ⌨️ 직접 입력 유지 · PoC 먼저 · 인식 언어 기본 한국어

**PoC(`app/voice-test.html`, 앱 미연결) 실기기 결과**
- 1차(en-US, 6건): Claude 전부 실패 — 폰에 저장된 모델 `claude-sonnet-4-20250514`가 2026-06-15 서비스 종료. 로컬 매칭만으로 말한 필드 17/29, 브랜드명이 샤프트로 들어가는 버그, 반복 오인식(wood→route, stiff→Steve 등) 확인
- 2차(ko-KR + Claude Sonnet 4.6, 8건): **말한 필드 38/40(95%), 8건 중 6건 무수정 확정**, 1건 중간값 약 46초(1차 약 85초), Claude 응답 2.9~3.7초, 1건 약 1.5센트. 놓친 것: 샤프트 재질("스틸 샤프트"→shaft "Steel"), Iron Set 개수("여섯 개"), Wood 문장 끝 번호("5")

**Phase 2 — 사진 기능 제거** (`index.html` 1,934 → 1,759줄)
- HTML: `#photo-mode-wrap`(촬영 박스 6개·Analyze 버튼), 숨김 file input 6개, `📷 사진으로 분석` 버튼, Edit 썸네일(`preview-0~5`)
- JS: `STATE.images`, `captureImage`/`onCapture`/`resizeImage`/`updateCaptureStatus`, 사진 라벨용 `onCaptureTypeChange` → 입력 패널 초기화로 교체, `resetCapture`/`resetEditForm`의 사진 부분
- CSS `.capture-*`, 문구 5곳(헤더·로딩·목록 빈 화면·API 키 안내·하단 탭 Capture→Input)
- `ai.js`: `callClaudeVision`/`analyzePhotos` 삭제. 저장 데이터에는 사진이 없어 **폰 데이터 변환 불필요**

**Phase 3 — 음성 입력** (PoC 코드를 모듈 구조로 이식 + 2차 결과 개선)
- `rules.js`: `CLAUDE_DEFAULT_MODEL`·`CLAUDE_MODELS`·`CLAUDE_RETIRED_MODELS`, `VOICE`(기본 언어, 오인식 별칭 `sttAlias`, 한글 브랜드 별칭 `koBrandAlias` 31종, 숫자/한글 개수/알파벳 단어, 노이즈 단어, 플렉스 발음, 번호 Type) — **음성 규칙 단일 소스**
- `match.js` 하단 "VOICE MATCHING": 발음 정규화 `vSpokenTokens`/`vNameKey`/`vSpokenKeys`, 점수 `vScoreKey`(정확/포함/앞부분≥3글자/가운데≥5글자/편집거리 + 자음 골격), 표기 변형 묶기 `vGroup`, 필드 후보 `vBrandCands`/`vModelCands`/`vShaftCands`(모델 표기 변형의 샤프트 합산), `vRankNames`, DB 검증 `vVerifyName`, 파서(플렉스/도수/번호/pcs/재질/성별·손잡이), 문장 로컬 추정 `vLocalGuess`. 모두 `ctx={type,brand,model}` 인자 — 전역 상태 의존 없음
- `ai.js`: `callClaudeText`(404 모델 오류 → 기본 모델 재시도·저장값 교체), `handleApiError`(401/429/529/parse/timeout/network), `buildVoicePrompt`(정적 블록=지시+Type별 브랜드·모델 목록 → `cache_control`, 동적 블록=받아쓴 N-best), `parseVoiceTranscript`, `claudePickField`(필드 재입력 시 로컬 확신 < 0.75)
  - 스키마 추가: `shaft_material`, `iron_pcs`("6pcs(5-P)"), Type별 번호 힌트(Wood/Hybrid 단독 숫자=번호, Wedge 52·56=도수)
- `voice.js`(신규): 음성 패널(한국어/English, 🎤, 받아쓴 문장 수정, 다시/이어 말하기), 확인 화면(필드 상태색·후보 버튼·필드만 다시 말하기·Men/Women·Right/Left·Graphite/Steel), Claude가 비운 칸은 앱 매칭 추정으로 노랑 채움, 후보 없는 재입력은 **덮어쓰지 않음**(못 알아들음 + [들은 그대로 쓰기]), `voiceContinue()` → `populateEditForm()` 재사용 + Wood/Hybrid 번호 select·Iron Set pcs·Price 반영, 튜닝용 기록 `localStorage.voice_log`(최근 100건, [음성 기록 복사])
- `index.html`: 음성 패널·확인 카드·CSS, 입력 방식 기본=음성, `setInputMode('voice'|'manual')`, 모델 목록을 `CLAUDE_MODELS`로 채우고 **서비스 종료 모델 자동 교체**(`initModelSetting`), `setModel()`
- `sw.js`: ASSETS에 `./voice.js` (`CACHE_VERSION`은 push.bat 자동 갱신)
- 2차 결과 반영: 재질 분리(샤프트 칸의 "Steel" → 재질), pcs, 번호 힌트, 한글 브랜드 별칭, 2글자 앞부분 일치 금지("gl"→GLOBERIDE 오탐), "four to p"→7pcs(4-P)

**검증** (jsdom, SpeechRecognition·fetch·Blob 모킹, 외부 defer 스크립트 실행 순서 재현) **104케이스 전부 PASS**, JS 오류 0, 파일 간 전역 이름 중복 0
- 사진 식별자 잔존 0 · 로드/기본 음성/종료 모델 교체 · 음성 전체 흐름(Driver: 캐싱 블록·N-best·DB 대표 표기·Edit 자동 채움·TITLE `TaylorMade Driver / Stealth PLUS / 10.5 / Lefty / S`·저장·초기화) · Type별(Wood 3W(16.0), Iron Set 6pcs(5-P)→SPEC #5~P, Wedge 52→도수, Putter Steel→재질·35") · 필드 재입력 · 한국어 문장 앱 매칭 + 1차 영어 6문장 회귀 · 오류(404 재시도, 401→키 창+앱 매칭, JSON 깨짐, 마이크 거부, 미지원) · 회귀(직접 입력, VGT 쿼리, 저장, Export CSV Women+L 정규화, 목록, 편집 모달, v23 변환)
- 실제 Chrome(headless)로 입력 → 확인 → Edit 화면 렌더링·콘솔 오류 0 확인

**남은 확인(실기기)**: Windows `push.bat` → 폰 PWA 완전 종료 후 재실행 → 실제 클럽 5개 이상 음성 등록. `voice-test.html`은 실기기 확인 후 삭제 여부 결정
**참고(범위 밖)**: `RULES.brandNormalize`가 `cobra`→`COBRA`로 바꿔 DB 표기(`Cobra`)와 다름 — 음성·직접 입력·옛 사진 경로 모두 Edit에서 `COBRA`로 표시됨. 필요 시 별도 정리

### 새 파일 구조 (v25)
```
app/
├── index.html        ← UI + STATE + 폼 로직 + 직접입력 컨트롤러 + 음성 패널/확인 카드 HTML
├── rules.js          ← RULES / FORM_DEFAULTS / ... + (v25) CLAUDE_* 모델 상수, VOICE 음성 규칙
├── ai.js             ← (v25) callClaudeText / buildVoicePrompt / parseVoiceTranscript / claudePickField / handleApiError
├── voice.js          ← (v25 신규) 음성 입력 화면·확인 화면·Edit 연동·음성 기록
├── match.js          ← 자동완성 + (v25) VOICE MATCHING
├── export.js / sw.js / manifest.json / icon-*
├── voice-test.html   ← PoC 테스트 페이지(앱 미연결, 실기기 확인 후 삭제 예정)
└── data/match_tree.json, shaft_index.json
```

### v24 변경 (2026-11-27, 매칭 마스터 통째 교체)

사용자가 `data/incoming/2026_11.xlsx`(Shopify `products_export` 전체, 시트명 `products_export_1`, 9,209 유효행)를 신규 반입 파일로 넣음.
사전 점검 결과 **신규분이 아니라 전체 상품 export** — 마스터와 완전 일치 1,748행, 브랜드+모델 기존 92%. `build_match_tree.py`는 기존 조합도 빈도에 **더하므로** 그대로 흡수하면 후보 순위가 왜곡됨 → 사용자 결정으로 **흡수 대신 마스터 통째 교체**.

**사용자 확정 사항**: 마스터 완전 교체 · 기존 마스터에만 있던 TYPE+BRAND+MODEL 123조합은 버림 · 확실한 브랜드 오타만 수정 · 모델명 대소문자 통일(작업 중 추가 확인)

**처리 내용** (정제 스크립트는 클라우드 작업공간에서 실행, 앱 코드·`build_match_tree.py` 무변경)
- 백업: `data/backup/00 matching data_20261127_pre-replace.xlsx` (교체 전 v23 마스터 7,109행, 바이트 동일)
- 새 마스터 `data/00 matching data.xlsx`: 시트 `final`, 헤더 TYPE/BRAND/MODEL/SHAFT, **9,181행** (고유 조합 6,277)
  - TYPE: Driver 2,058 / Wood 1,678 / Iron Set 1,631 / Wedge 1,349 / Hybrid 1,116 / Putter 1,010 / Single Iron 293 / Full Set 46 / Etc 0
- 브랜드 대소문자 통일 500행: 기존 마스터 표기 우선(`Ping`→`PING`, `Taylormade`→`TaylorMade`, `Honma`→`HONMA` …), 마스터에 없는 브랜드는 파일 내 최다 표기. 결과 대소문자 변형 0, 브랜드 205종
- 브랜드 오타 38행: `TaylorMde`/`TaylerMade`/`Reserved: TaylorMade`→TaylorMade, `Callway`→Callaway, `Donlop`→DUNLOP, `DIWA`→DAIWA, `Nickaus`→Nicklaus, `Ben Horgan`→Ben Hogan, `XXO`→XXIO, `Pin`→PING, `Wison`→Wilson, `Honma Golf`→HONMA, `POWER BELT`·`PowerBilt`→POWER BILT, `LAAZRUS`→LAZRUS. 애매한 `PG`/`RC`/`DEMO`/`General`/`Paradise`는 유지
- 모델명 대소문자 통일 529행(234그룹): 같은 TYPE+BRAND 안에서 최다 표기, 동률이면 기존 마스터 표기 우선 (`STEALTH`/`Stealth`, `SIM2 MAX`/`SIM2 Max` 등). 결과 변형 0
- 삭제: 모델명이 번호뿐인 Single Iron 17행(`Frantia #7 Iron` 등), Etc 액세서리 11행(카트·캐디백·연습기구). 필수값 누락 행은 빌드 규칙대로 제외
- 같은 조합의 반복 행은 유지(판매 빈도 = 후보 순위)
- 행 단위 내역: `docs/master-replace_changes_20261127.csv` (1,099건, ACTION별)

**검증**: (고유 조합 수는 모델명 대소문자 통일 후 기준 6,277 — 통일 전 6,386. Windows dry-run 결과와 일치 확인) 새 마스터 사본으로 `build_match_tree.py` 실행 — `--dry-run` 9,181건·품질 점검 이상 없음, 실빌드 시 match_tree 57KB(TYPE 8종, BRAND 조합 433) / shaft_index 245KB(byModel 2,163 / byBrand 130 / byType 8). 반영 파일 3종 read-back 바이트 대조 OK.

**남은 수작업(Windows)**: ① `data/incoming/2026_11.xlsx`를 incoming 밖으로 이동(남아 있으면 새 마스터에 다시 흡수돼 이중 집계) ② `py build_match_tree.py --dry-run` → `흡수 예정` 없음·9,181건 확인 → `py build_match_tree.py` ③ `push.bat` ④ 폰 앱 재시작

**참고**: SHAFT 표기 변형(대소문자만 다른 것)은 v23 마스터에도 97건 있었고 현재 126건 — 이번 범위 밖, 필요 시 별도 정리.

### v23 변경 (2026-11-27, Single Iron 타입 도입)

Shopify 상품 타입 정리(2026-11-26)로 단품 아이언이 `Etc` → **`Single Iron`** 으로 분리됨(`Etc`는 액세서리·수수료용).
수집/정제 파이프라인(04 scrapping_mapping, `shared/common/single_iron.py`)은 먼저 반영 완료 → 등록 앱을 같은 체계로 맞춤.
계획·진행 기록 전문: `docs/improve-plan_single-iron_20261127.md`

**사용자 확정 사항**: TITLE은 앱 기존 순서(`… / #7 Iron / [Women] / [Lefty] / {Flex}`) 유지 · 웨지 번호는 Wedge로 자동 전환 · 폰 저장 데이터까지 일괄 변환 · 매칭 데이터 Etc는 Single Iron 기본값 + 예외만 수정

**Phase 1 — 매칭 데이터**
- `data/00 matching data.xlsx`: 7,120 → **7,109행**. Etc 238행 → Single Iron 202 / Full Set 23 / Wedge 1 / Hybrid 1 / 삭제 11(모델명 없는 단품) → **Etc 0행**
  - 모델명 정리 18행(`RBLADEZ #7 Single Iron`→`RBLADEZ`, 오타 `Single iorn` 제거), 브랜드 수정(`Wedge`→TaylorMade, `Callaway Single`→Callaway, `Nickaus`→Nicklaus)
  - 행 단위 내역: `docs/single-iron_matching-data_changes_20261127.csv` / 변경 전 백업: `data/backup/00 matching data_20261127_pre-v23.xlsx`
- `match_tree.json` TYPE 8종(Single Iron·Full Set 신규, Etc 없음). 변경 전 마스터로 재빌드 시 기존 JSON과 바이트 일치 확인 → JSON 차이는 데이터 변경분뿐
- `build_match_tree.py`: TYPE 정규화(`single iron`/`single iorn`/`full set`) + `VALID_TYPES` + `quality_check()` 경고(허용 외 TYPE / Etc 잔존 / 아이언 계열 모델명의 `#번호`·`Single Iron`)
- `data/incoming/README.txt`·`_template.xlsx`(드롭다운·작성요령·예시)에 허용 TYPE 반영

**Phase 2 — 앱 로직**
- `rules.js`: `RULES.types`·`singleIronNumbers`(#1~#9)·`wedgeNumbers`(PW/AW/GW/SW/LW/#10(PW)/#11(AW)), `normalizeIronNumber()`(`7`/`7I`/`I7`/`７Ｉ`→`#7`), `isWedgeNumber()`(단독 `L` 제외), `typeNormalize`에 single/utility/driving iron·full set·etc
- `index.html`: 타입 select 3곳을 `RULES.types`로(`fillTypeSelects()`), Single Iron 번호 select + "Wedge로 전환" 그룹, `promoteToWedge()`(flex 유지), `applyTypeUI()` 분리, TITLE/SPEC 규칙, AI `club_number` 반영, 수정 모달에서 목록 외 옛 타입 보존(기존엔 Driver로 저장되던 잠재 버그), 구 `dl-single-iron`·`Etc` 분기 제거
- `ai.js`: club_type에 Single Iron, `club_number` 필드, Single Iron/Wedge 사전선택 시 번호 판독 힌트
- `match.js`: `MATCH_TYPE_FALLBACK = {'Single Iron': ['Iron Set']}` — 본 타입 후보 먼저, Iron Set 후보를 뒤에(브랜드/모델/샤프트 3차 폴백)

**Phase 3 — 폰 저장 데이터 일괄 변환**
- `rules.js` `migrateEntryV23(e)`(순수 함수): `type==='Etc'` + TITLE/SPEC/MODEL에 `Single Iron`·`Single iorn`·`#숫자` → Single Iron(웨지 번호면 Wedge). 옛 TITLE의 도수 세그먼트(`30.0`)는 번호 토큰으로 교체, SPEC 번호 정규화, model 필드 번호 제거
- `index.html` `runMigrationV23()`: DOMContentLoaded에서 기기별 1회. `golf_entries_bak_v22` 백업 → 변환 → `golf_migration_v23` 플래그 → 토스트. 백업 실패 시 변환 보류(다음 실행 재시도). 콘솔 `restoreEntriesV22()`로 복원
- 비대상(그대로 Etc): 액세서리, `#`/`Single Iron` 표기 없이 맨숫자만 넣은 항목 → 필요 시 수정 모달에서 수동 변경

**검증**: 헤드리스 Chrome + Node — Phase 2 21케이스, 변환 단위 13케이스, 변환 브라우저 14케이스(백업/플래그/재실행 방지/목록/복원/빈 저장소/CSV), 용량 부족 1케이스 전부 PASS, JS 오류 0건. 모든 반영 파일 read-back 바이트 대조.

### v22 변경 (2026-08-27, VGT Store 조회 실패 복구 — 프록시 폴백 체인)

폰에서 신규 등록 후 `VGT Price` 를 누르면 `조회 실패 (HTTP 403)` 만 나오는 문제. **앱 회귀가 아니라 외부 서비스 정책 변경**이었다.

**원인 규명 (라이브 앱 URL에서 실측)**

| 호출 방식 | 결과 |
|---|---|
| 기존 코드 `corsproxy.io/?<encoded>` | **403** `keyless_legacy_url` — "Anonymous legacy proxy URLs are no longer supported. Use the CORSPROXY API with an API key." |
| 신형식 `corsproxy.io/?url=<encoded>` | **401** "A valid API key is required" |
| 프록시 없이 직접 호출 | **CORS 차단**(status 0) — Shopify `suggest.json` 은 `Access-Control-Allow-Origin` 을 주지 않음 |

→ ① 프록시는 앞으로도 필요하고 ② 쓰던 프록시가 무료 익명 사용을 닫은 것. TITLE/SPEC·eBay 버튼(단순 링크)·AI 분석은 무관하며 v21 과도 무관.

**부수 발견 — SW 캐시 우회 목록이 프록시 교체의 숨은 함정**
`sw.js` 의 fetch 핸들러는 우회 목록(`api.anthropic.com`/`corsproxy.io`/`golftradingpost.ca`)에 없는 URL을 가로채고, 실패하면 `caches.match()` 의 `undefined` 를 `respondWith` 로 넘긴다. 그러면 페이지에는 **원인 없는 `Failed to fetch`** 만 보인다. 실제로 새 프록시 후보들을 앱 페이지에서 테스트하니 전부 즉시 실패했고, 같은 코드가 외부 오리진(example.com)에서는 정상 동작했다. **프록시를 추가할 때 SW 우회 목록을 같이 고치지 않으면 새 프록시도 죽는다.**

**개선 내용**
- **`app/index.html` — `MARKET_PROXIES` + `fetchViaProxies()` 신설**: 프록시를 순서대로 시도해 첫 성공 응답 사용. 순서는 `cors.sh`(8s) → `corsproxy`(8s, 키 발급 시 즉시 부활하는 자리) → `allorigins`(20s, 느리지만 살아 있는 예비).
  - **200 이어도 실패 판정**: JSON 파싱 실패(`JSON 아님`) 또는 `resources` 키 부재(`형식 불일치`)면 다음 프록시로. 프록시가 에러 HTML 을 200 으로 돌려주는 흔한 사고 방어.
  - 프록시별 개별 `AbortController` 타임아웃 → 전체 대기시간 상한 확보.
  - 예비 경로로 넘어가면 검색 라벨에 `· 예비 경로(이름)` 표기. 전부 실패 시 에러 메시지에 시도 이력 전부 표시(`cors.sh:HTTP 403 / corsproxy:HTTP 401 / ...`).
  - `buildMarketQuery()`·`triggerEbaySearch()`·TITLE/SPEC 로직은 **무변경**.
- **`app/sw.js`**: 우회 목록에 `proxy.cors.sh`·`api.allorigins.win` 추가(+ 함정 주석). `CACHE_VERSION` → `20260827-2200`.
  - ⚠️ 겸사겸사 정리: 직전 커밋 `2ecd911` 이 `CACHE_VERSION` 을 `20260822-2340` → `20260822-1716` 로 **되돌려** 놓은 상태였다(v21 배포분보다 낮은 값). SW 는 문자열 일치 비교라 치명적이진 않지만 배포 이력과 어긋나므로 새 값으로 승급.
- **검증**
  - `node --check`: index.html 인라인 스크립트(1,160줄)·`sw.js` 통과. NUL 0바이트, 1,841줄, `</html>` 정상 종료.
  - **폴백 로직 6케이스**(fetch 모킹, Node): ① 1순위 성공 ② 403→401→성공 ③ 200인데 HTML → 폴백 ④ 200인데 형식불일치 → 폴백 ⑤ 전부 실패 시 시도 이력 취합 예외 ⑥ 1순위 타임아웃(8초 후 폴백) 전부 통과.
  - **실네트워크 E2E**(라이브 앱 페이지에 신규 함수 주입, Chrome): `TaylorMade Driver M2`/`Callaway Iron Set Apex`/`PXG Driver 0811 X+` 3건 모두 `via=cors.sh`, 155~464ms, 상품 6건·가격 파싱 정상.
  - **실패 폴백 실측**: 죽은 corsproxy 2종을 1·2순위로 배치 → `corsproxy:HTTP 401` → `corsproxy-legacy:HTTP 403` → `cors.sh` 성공, 총 481ms.
- ⚠️ **한계**: 1·3순위 모두 제3자 무료 서비스라 같은 사고가 재발할 수 있다. 폴백 체인은 그때 버텨주는 장치일 뿐이며, 근본 해결은 **자체 프록시(Cloudflare Workers)** 또는 **Shopify Storefront API 전환**(CORS 허용이라 프록시 자체가 불필요). 별도 과제로 남김.
- ⚠️ **미커밋**: 마운트에서 git 명령 금지 규칙에 따라 커밋·푸시는 Windows 에서 `push.bat` 실행. 이후 폰 PWA 완전 종료 후 재실행.

### v21 변경 (2026-08-22, TITLE flex 표기 규칙 정정 + Export 정규화)

엑셀 Export 결과에서 ① 여성 클럽(Women)인데 `… / Women / L` 처럼 **`L`이 남아 있고**, ② Flex `A`가 `A(Senior)`가 아닌 `A`로만 나온다는 보고.

**원인 규명 (회귀 아님)**
- `git log -L 1400,1416:app/index.html` 로 추적한 결과, Women+`L` 생략 조건(`!(flex==='L' && gender==='Women')`)은 **v11 최초 커밋부터 한 번도 삭제된 적 없음**. v17은 flex 위치만 뒤로 옮겼고, 최근 커밋(`dfca006`/`bbd43f2`/`be69aae`)은 TITLE 로직 무변경. 현재 소스를 jsdom으로 재현 실행해도 `Women + L → … / Women`(정상)이었다. → **코드 회귀가 아니라 아래 경로 문제**
- **주원인 ①** `saveEditModal()`이 TITLE을 재조립하지 않음. 목록 편집 모달에서 Gender를 Men→Women으로 바꿔도 이미 굳은 `… / L` 이 그대로 남고, Export는 그 문자열을 그대로 출력.
- **원인 ②** v17 이전 저장분은 옛 표기 유지(당시 노트에도 명시). Export는 저장값을 가공 없이 출력하는 구조였음(`e.title` 직행).
- **원인 ③** `sw.js CACHE_VERSION`이 `20260817-1811`에서 멈춰 있어 폰에서 구버전 `index.html`이 서빙될 여지.
- **Flex `A` → `A(Senior)`는 회귀가 아니라 미구현 신규 규칙**. SPEC은 `RULES.flexMap`으로 이미 `A(Senior)-flex`를 내보내고 있어 TITLE만 어긋나 있었다.

**개선 내용**
- **규칙 단일 소스화**: `app/rules.js`에 `titleFlexLabel(flex, gender)` + `normalizeTitleTags(title, gender)` 신설. 상수 `TITLE_FLEX_OMIT`(`''`/`-`/`W`), `TITLE_FLEX_LABEL`(`A`→`A(Senior)`), `TITLE_TAG_START`(앞 2세그먼트는 태그 판정 제외 → 모델명 `A` 오변환 방지).
- **생성 경로**: `index.html` `regenerateFields()`의 인라인 조건식을 `titleFlexLabel()` 호출로 교체.
- **Export 경로**: `export.js`에 `exportTitle(e)` 추가 → `exportCSV`/`exportXLSX` 모두 출력 직전 정규화. **저장 데이터(`STATE.entries`)는 변경하지 않음** — 구 저장분도 내보내기 결과만 교정된다.
- **편집 모달**: `saveEditModal()` 저장 시 `normalizeTitleTags(e.title, e.gender)` 적용(원인 ①). 수기 편집 문구는 유지하고 flex 태그만 교정.
- **캐시**: `sw.js CACHE_VERSION` → `20260822-2340`.
- **검증**: jsdom 재현 하네스로 생성 경로 9건 + Export 경로 10건 전부 통과. 추가로 SheetJS로 실제 `.xlsx`를 만들어 TITLE 열을 되읽어 4행(일반/Women/A/Women+A) 확인, 원본 `entries` 무변경도 확인.
- ⚠️ **저장된 데이터는 그대로**다. 앱 목록 화면에는 여전히 옛 표기가 보일 수 있고, **Export 결과와 편집 모달 저장분에만** 새 규칙이 반영된다.

### v20 변경 (2026-08-18, DB 갱신을 월 1회 수작업으로 전환 — v19 앱 변경 철회)

v19에서 뚫은 "폰 내보내기 → 흡수" 경로를 실사용 검토 끝에 **철회**. 이유는 운영 실태와 안 맞았기 때문. 사용자의 평소 흐름은 `Export XLSX`(판매용) → `Clear All` 인데, 여기에 `Export DB` 를 매번 끼워 넣어야 학습분이 보존되는 구조였음. 버튼 하나를 빠뜨리면 조용히 유실되는 설계라 **"매월 한 번 손으로 채워 넣는" 명시적 절차**가 더 안전하다고 판단.

- **철회(앱)**: `app/export.js` 의 v19 블록 전량 삭제(`shaftFull`/`matchRows`/`MATCH_HEADERS`/`exportMatchXLSX`/`exportMatchCSV`) → **87줄 원상 복구**. `app/index.html` 의 `Export DB (자동완성 갱신용)` 버튼과 주석 2곳 원복 → **1797줄 원상 복구**. 기존 `Export XLSX`/`CSV` 는 원래부터 무변경.
- **유지(PC)**: `data/incoming/` → `build_match_tree.py` → JSON 재생성 → `push.bat` 파이프라인은 그대로. 반입 수단만 바뀜.
- **중복 방지 기준 교체 — `SRC_NO` → 파일 내용 해시**: v19 는 앱이 찍어주던 등록 CODE 로 재흡수를 막았는데, 수작업 파일에는 그런 ID가 없다. 대신 파일 **sha256** 을 `data/incoming/done/_processed.json` 대장에 기록해 판별. 같은 파일을 두 번 넣으면 "이미 반영된 파일 → 건너뜀" 으로 처리. 마스터 E열(`SRC_NO`)도 폐지 → **4열(TYPE/BRAND/MODEL/SHAFT) 유지**.
- **`_` 접두 파일 건너뛰기**: `data/incoming/_template.xlsx` 가 실수로 흡수되지 않도록 파일명이 `_` 로 시작하면 스킵(`~$` 엑셀 임시파일도 동일).
- **`data/incoming/_template.xlsx` 신규**: 시트 2개 — `final`(헤더만, A열 TYPE 드롭다운 검증 7종) + `작성요령`(절차·규칙·예시 6행). **예시를 별도 시트에 둔 이유**: `final` 에 예시를 넣으면 지우는 걸 잊었을 때 그대로 흡수돼 DB가 오염된다. 빌드는 `final` 시트만 읽는다.
- **정보성 경고 추가**: 반입 행 중 마스터에 이미 있는 조합이 몇 행인지 표시(`그중 N행은 마스터에 이미 있는 조합 — 빈도로 반영됨`). 차단하지는 않는다 — 빈도는 후보 순위의 신호이므로.
- **`.gitignore`**: `!data/incoming/_template.xlsx` 예외 추가(양식과 README 는 저장소에 유지, 실제 반입분·백업은 로컬 전용).
- **검증**: 실데이터 7,120건 사본으로 ① 템플릿만 있을 때 흡수 0 ② 수작업 파일 5행 중 유효 4행 흡수(BRAND 누락 행 무시) ③ 소문자 `wood`→`Wood` 정규화 ④ 빈 SHAFT 행은 tree 에는 들어가고 shaft 인덱스에서만 제외 ⑤ **같은 파일 재투입 시 대장으로 차단** ⑥ 1행 추가한 다른 파일은 정상 흡수 ⑦ 빈도 정합성 — Qi35 2+1+1=4, Vokey SM10 24+1=25, PXG 0811 X+ 1+1+1=3 전부 일치(이중 집계 없음). 실기기 `--dry-run` 으로 마스터 7,120건 정상 판독 확인.

#### 운영 순서 (v20 확정)
```
data/incoming/_template.xlsx 복사 → 2026-09.xlsx 등으로 저장
  → final 시트에 신규 TYPE/BRAND/MODEL/SHAFT 手입력
  → data/incoming/ 에 두고
       py build_match_tree.py --dry-run     (확인)
       py build_match_tree.py               (반영)
  → push.bat
  → 폰 앱 완전 종료 후 재실행
```
주기는 월 1회. 폰 등록분(방법 A)은 그 기기 안에서만 후보로 뜨고 `Clear All` 시 사라진다 — 이제 **영구 반영 경로는 이 수작업 절차 하나뿐**이다. → **(v28) 앱 List 화면 "DB 신규 후보" 내보내기 파일을 이 절차의 반입 파일로 쓸 수 있게 됨.**

### v19 변경 (2026-08-18, 방법 B 실행 경로 개통 — 폰 누적분을 기준 DB로 흡수)

> ⚠️ **이 절의 앱 변경(`Export DB` 버튼·`exportMatchXLSX`)은 v20에서 전량 철회됨.** `incoming/` + `build_match_tree.py` 파이프라인만 살아 있고, 반입 수단이 "폰 내보내기" → "월 1회 수작업"으로 바뀌었다. 아래 내용은 경위 기록으로만 읽을 것.

폰에 쌓인 등록 데이터(방법 A, `localStorage.golf_entries`)를 기준 DB로 흡수하려는 요청. 확인해 보니 **경로 자체가 막혀 있었음**: `exportXLSX()` 컬럼이 `NO/TYPE/BRAND/MODEL/TITLE/SPEC/PRICE/COST/GENDER/HANDED/GRIP/DATE` 로 **SHAFT가 없어서**, `build_match_tree.py`가 요구하는 TYPE/BRAND/MODEL/**SHAFT** 4열을 만들 수 없었음(= `shaft_index.json` 학습분 전량 유실). `buildEntry()`에는 `shaftBrand`/`shaftModel`이 이미 저장되고 있어 데이터는 있었고 **내보내기만 빠져 있던 상태**.

- **`app/export.js` — `exportMatchXLSX()` 신규**: 시트명 `final`, 헤더 `TYPE/BRAND/MODEL/SHAFT/SRC_NO`. `build_match_tree.py`가 수정 없이 그대로 읽는 형식. CDN 실패 시 `exportMatchCSV()` 폴백(빌드 스크립트가 .csv도 동일 형식으로 읽음). 기존 `exportXLSX`/`exportCSV`는 **무변경**(판매용 출력과 용도 분리).
- **`shaftFull(e)` 합성 규칙**: 기준 엑셀 SHAFT는 `TaylorMade REAX` 처럼 **브랜드+모델 합본 단일 문자열**. 앱은 `shaftBrand`/`shaftModel` 분리 저장(직접입력 경로는 shaftBrand가 비고 shaftModel에 전체가 들어옴). → 둘을 합치되 `shaftModel`이 이미 브랜드로 시작하면 접두 중복을 피함(`ALDILA` + `ALDILA ASCENT` → `ALDILA ASCENT`).
- **`app/index.html`**: List 화면에 `Export DB (자동완성 갱신용)` 버튼 1개 추가(기존 버튼 줄 아래 별도 행). 모듈 주석 2곳 동기화. 1797 → 1802줄.
- **`build_match_tree.py` — incoming 자동 병합**: `data/incoming/*.xlsx|*.csv` 를 마스터와 함께 읽어 **신규 행만 마스터에 흡수** 후 JSON 2종 재생성. 부가 동작 3가지 — ① 덮어쓰기 전 `data/backup/` 자동 백업 ② 처리한 파일은 `data/incoming/done/` 으로 이동(이름 충돌 시 타임스탬프 접미) ③ `--dry-run` 플래그로 흡수 없이 미리보기. 기존 인자(`py build_match_tree.py "경로.xlsx"`)와 출력 JSON 스키마는 **하위호환**.
- **중복 재흡수 방지 = `SRC_NO`(등록 CODE)**: 마스터 E열에 출처 CODE를 남기고, 이미 있는 SRC_NO는 건너뜀. **같은 파일을 두 번 넣어도 중복 집계되지 않음.** ⚠️ 단, 빈도(count)가 후보 순위에 직결되므로 **중복 "조합"(같은 BRAND+MODEL 반복 등록)은 일부러 제거하지 않음** — 그건 노이즈가 아니라 신호임.
- **`.gitignore`**: `data/incoming/*`(단 `README.txt` 예외) + `data/backup/` 제외. 반입 원본·백업은 로컬 전용.
- **`data/incoming/README.txt` 신규**: 폴더에 들어온 사람이 바로 따라 할 수 있는 4단계 운영 순서.
- **SW**: `CACHE_VERSION` `20260628` → 배포 시 `push.bat` 이 자동 갱신(실제 반영값 **`20260817`** — 작업 세션은 UTC 기준 8/18이었으나 push.bat 은 PC 로컬 날짜(America/Vancouver)를 쓰므로 8/17로 기록됨. SW 는 문자열 일치 비교라 순서 역전은 무해). `export.js`는 이미 ASSETS에 있어 목록 변경 불필요.
- **검증**: 마스터 실데이터 7,120건 사본으로 샌드박스 전 구간 통과 — ① xlsx 5행 + csv 1행 흡수 → 7,126건, JSON 재생성(byModel 2,418→2,419, byBrand 181→182) ② **같은 파일 재투입 시 신규 0행 / 중복 6행 건너뜀**(멱등성) ③ csv BOM + 소문자 type(`wood`→`Wood`) 정규화 ④ 백업·done 이동·충돌 리네임 ⑤ `shaftFull` 5개 케이스 Node 검증(빈 브랜드/접두중복/정상결합/샤프트없음/브랜드누락 제외). 실기기 `--dry-run`으로 실제 마스터 정상 판독(7,120건, 부작용 0) 확인.
- ⚠️ **샌드박스에서 실행 금지**: 마운트 FS는 rename/unlink 불가라 `shutil.move`(done 이동)가 실패함. `build_match_tree.py`의 실제 흡수는 **반드시 Windows에서** 실행할 것(`--dry-run`은 마운트에서도 안전).

- **배치 스크립트 3종 경로 하드코딩 제거**: `push.bat`·`reset_and_push.bat`·`start_server.bat` 의 `cd /d "C:\Users\redru\Desktop\01 Work_ai\03 registration_app"` (존재하지 않는 옛 경로)를 **`cd /d "%~dp0"`** 로 교체. `cd /d` 는 경로가 없어도 **에러 한 줄 찍고 그냥 진행**하므로, 그대로 두면 엉뚱한 폴더에서 `git push --force` 가 돌 수 있었음. 함께 **루트 검증 가드** 추가 — git 계열 2개는 `.git` 부재 시, `start_server.bat` 은 `app\index.html` 부재 시 즉시 `exit /b 1`. `commit.bat`/`sync_pull.bat` 은 이미 `%~dp0` 사용 중이라 무변경, `setup_github.ps1` 은 `Split-Path $MyInvocation` 방식이라 문제 없음.

#### 배포 사고 (2026-08-18) — `index.lock` 때문에 "Done!" 인데 아무것도 안 올라감

`push.bat` 실행 결과: `git add -A` / `git commit` 이 둘 다 `fatal: Unable to create '.../.git/index.lock': File exists` 로 실패했는데, 화면에는 `Everything up-to-date` → `Done!` 이 찍혀 **성공처럼 보였음**. 실제 HEAD 는 `dfca006` 그대로. 원인은 두 겹.

1. **스테일 잠금**: Cowork 세션이 마운트 경유로 `git status` 를 실행하면 git 이 `.git/index.lock` 을 만든 뒤 **unlink 불가(Operation not permitted)** 로 못 지워 0바이트 파일이 남는다. 남아 있는 동안 로컬 git 의 add/commit 이 전부 막힌다.
2. **실패 은폐**: 기존 `push.bat` 은 `git push` 의 errorlevel 만 검사했다. 커밋이 0건이면 push 는 정상적으로 "up-to-date" 를 반환하므로, **커밋 실패가 성공 메시지로 덮였다.**

- **대응**: `push.bat` 에 **Step 0(스테일 `index.lock` 자동 삭제)** 추가 + `git add`/`git commit` 각각 `if errorlevel 1 goto COMMIT_FAIL` 로 **즉시 중단**. push 실패는 `:PUSH_FAIL` 로 분리. 성공 시 `git log --oneline -1` 과 잔여 `git status -s` 를 함께 출력해 **실제 반영 여부를 눈으로 확인**하게 함. (`commit.bat`·`sync_pull.bat` 은 이미 잠금 삭제 단계 보유)
- ⚠️ **교훈**: 마운트에서 git **읽기 명령(`git status` 포함)** 도 잠금을 남긴다. 세션에서 로컬 repo 상태를 볼 일이 있으면 그 뒤 Windows 쪽 첫 git 작업이 막힐 수 있음을 전제할 것. 배포는 항상 Windows에서, 그리고 **`Done!` 이 아니라 `git log` 해시로 확인**할 것.

#### `CACHE_VERSION` 형식 변경 (2026-08-18) — 같은 날 재배포 시 캐시 미갱신 차단

`push.bat` 의 자동 갱신이 `Get-Date -Format yyyyMMdd`(날짜만)라, **같은 날 두 번째 푸시는 버전 문자열이 동일**해져 SW 가 캐시를 새것으로 인식하지 못했다. v14→v15 때 손으로 `20260604b`/`20260604c` 접미를 붙였던 게 바로 이 증상의 임시 대처였음.

- **형식**: `yyyyMMdd` → **`yyyyMMdd-HHmm`** (예: `20260817-1435`). 분 단위까지 들어가 매 푸시마다 새 버전이 보장됨. 변수명도 `TODAY` → `STAMP`.
- **가드 2종 추가**: ① PowerShell 날짜 취득 실패 시(`STAMP` 공백) 중단 ② 치환 후 `findstr` 로 `sw.js` 에 새 버전이 실제로 박혔는지 확인, 실패면 **커밋 전에** 중단. 치환만 조용히 실패하면 폰이 옛 캐시를 계속 쓰게 되므로.
- **`Get-Content`/`Set-Content` 방식은 유지**: PS 5.1 기본 인코딩이 ANSI라 한글 주석이 깨질 수 있는 구조지만, 실제 푸시 결과물(`app/sw.js` 56줄 UTF-8, 한글 정상)을 GitHub 클론으로 대조해 **현 PC 환경에서는 무해함을 확인**. `sw.js` 절단 이력이 있는 파일이라 검증되지 않은 개선(`[IO.File]::WriteAllText` 등)으로 바꾸지 않았다. 인코딩이 깨지는 날이 오면 그때 교체할 것.
- ※ `Set-Content` 가 LF→CRLF 로 바꾸므로 커밋 시 `CRLF will be replaced by LF` 경고가 뜬다. **`.gitattributes`(v18)가 정규화해 저장소는 LF 유지** — 정상 동작이며 무시해도 된다.

#### 운영 순서 (방법 B, v19 기준)
```
폰 List → [Export DB]  →  match_add_YYYYMMDD.xlsx 다운로드
        → PC의 data/incoming/ 에 저장
        → py build_match_tree.py        (백업·흡수·JSON 재생성 자동)
        → push.bat                      (sw.js CACHE_VERSION 자동 갱신)
        → 폰 PWA 새로고침 → 새 후보 수신
```

### v18 변경 (2026-08-17, 줄바꿈(CRLF) 노이즈 차단 + 동기화 스크립트 안전화)

GitHub 최신본 확인 요청에서 출발. 확인 결과 로컬 `main`은 이미 `origin/main`과 **같은 커밋(`dfca006`)** 이라 내려받을 것이 없었고, `git status`에 뜨던 수정 2건(`app/sw.js`, `docs/improve-plan_model-first_20260609.md`)은 내용 변경이 아니라 **CRLF↔LF 줄바꿈 차이**뿐이었음(`git diff --ignore-cr-at-eol --stat` 출력 공백으로 확인). Windows 마운트를 통해 파일이 열리며 CRLF로 바뀐 것이 원인.

- **`.gitattributes` 신규 추가**: `* text=auto eol=lf` (저장소는 항상 LF 저장/체크아웃) + `*.bat`/`*.cmd`/`*.ps1`은 `eol=crlf`(Windows 스크립트는 CRLF 유지) + `*.png/jpg/ico/webp/xlsx/xls/pdf/zip`은 `binary`. → 워킹트리가 CRLF여도 git이 정규화 후 비교하므로 **가짜 diff 자체가 사라짐**. 적용 직후 `git status`에서 위 2개 파일 소멸 확인.
- **`sync_pull.bat` 로직 교체**: 기존에는 `git checkout -- app/sw.js`로 **파일명을 하드코딩**해 되돌렸음(대상이 늘면 매번 수정 필요, 실제 작업분도 날릴 위험). 이제 `git diff --ignore-cr-at-eol --quiet`(+`--cached`)로 판정해 **줄바꿈 차이만이면 `git checkout -- .`, 실제 내용 변경이 있으면 아무것도 버리지 않고 경고 후 중단**. 단계 4/4 → 5/5.
- ⚠️ **`--name-only`는 `--ignore-cr-at-eol`을 무시함**(git 2.34 실측: CRLF-only 파일도 그대로 나열). 판정에는 반드시 `--quiet`(또는 `--stat`/`--numstat`)를 쓸 것. 이 함정은 `sync_pull.bat` 주석에도 기록해 둠.
- **앱 무영향**: `app/` 하위 코드·`sw.js` `CACHE_VERSION`(`20260628`) 전부 **무변경**. 재배포 불필요.
- **검증**: 파일 NUL 0바이트·`sync_pull.bat` CRLF 56줄·`goto`↔라벨 전부 해소 확인. `git check-attr text eol` 로 `app/sw.js`→`auto/lf`, `sync_pull.bat`→`set/crlf`, `icon-192.png`→`text unset` 확인. 적용 후 `git status`에 `sync_pull.bat`(실제 수정)과 `.gitattributes`(신규)만 남음.
- ⚠️ **미커밋 상태**: 이 세션의 로컬 실행 도구는 네트워크가 막혀 있어(프록시 403) `git fetch`/`push` 불가. 원격 대조는 클라우드 측 `git ls-remote`로 수행. **`.gitattributes`와 `sync_pull.bat` 커밋·푸시는 Windows에서 `push.bat` 실행 필요.**
- 🔴 **`push.bat` 경로 오류 발견** (→ **v19에서 수정 완료**): 4번째 줄이 `cd /d "C:\Users\redru\Desktop\01 Work_ai\03 registration_app"` 로 **실제 경로(`C:\Users\VGPT\Desktop\03 ai_wok\03 registration_app`)와 불일치**. 존재하지 않는 경로라 `cd`가 실패하고 엉뚱한 폴더에서 push가 시도됨. `cd /d "%~dp0"`(다른 스크립트와 동일 방식)로 교체 권장.

### v17 변경 (2026-06-28, TITLE flex 위치 수정 + GitHub 동기화)

수출(xlsx) 결과에서 TITLE의 flex가 `A / Lefty`, `S / 7pcs / Lefty`, `Uni / 7pcs`처럼 중간에 끼어 "섞여" 보이는 문제. 원인은 `regenerateFields()`의 `titleParts` 조립 순서가 **flex → pcs → Women → Lefty**로, flex가 먼저 push되던 것. 문서(이 파일·data_analysis.md)의 TITLE 형식 문자열도 `{Flex} [/ Women] [/ Lefty]`로 flex가 앞에 오게 적혀 있어 코드와 함께 옛 규칙을 따르고 있었음(단, data_analysis.md 예시 120~121줄은 이미 flex-last로 자기모순 상태였음).

- **TITLE 조립 순서 변경**: `app/index.html`의 `regenerateFields()`에서 `titleParts.push(flex)`를 pcs·Women·Lefty·putterLen **뒤로 이동**. 이제 flex가 TITLE **항상 맨 뒤**. SPEC 조립(별도 규칙)은 무변경.
- **문서 동기화**: `CLAUDE.md`·`docs/data_analysis.md`의 TITLE 형식 문자열을 `… [/ pcs] [/ Women] [/ Lefty] / {Flex}`로 통일.
- **검증**: 보고된 4개 행(2~8행 `Lefty / A`, 10행 `7pcs / Lefty / S`, 12행 `7pcs / Uni`, 31행 `2H(17.0) / Lefty / S`) Node 재현 테스트 전부 통과. ⚠️ **기존 저장 항목은 변경되지 않음** — 새로 생성되는 TITLE에만 적용.
- **SW**: `CACHE_VERSION` `20260609` → **`20260628`**.

#### 동기화/복구 사고 (2026-06-28)
- GitHub `origin/main`이 로컬보다 앞서(`6e605c8`) 있어 fast-forward 동기화 진행(로컬 detached HEAD v11 베이스 + 미커밋 v15 작업본 → 전부 origin에 포함돼 손실 없음 확인 후).
- ⚠️ 마운트(샌드박스) FS의 **unlink/rename 'Operation not permitted'** 때문에 git이 `.git/index.lock` 삭제·파일 교체에 실패. fast-forward 시 큰 파일 3개(`CLAUDE.md`·`app/index.html`·`app/match.js`)가 **끝부분 절단**됨(index.html 1798→1729줄). `git show HEAD:파일`로 원본 추출→**Python read-back 검증 쓰기**로 전량 복원 후 수정 재적용. 교훈: 마운트에서 git checkout/merge도 대형 파일 절단을 유발하므로, 배포용 git 작업은 Windows 측에서 수행.

### v16 변경 (2026-06-09, 직접입력 순서 Model-first 전환)

2차 피드백: 직접입력 시 Brand부터 좁혀가는 대신 **Model을 먼저** 입력하는 게 자연스럽다는 요청. 계획서 `docs/improve-plan_model-first_20260609.md`.

- **입력 순서 변경**: Quick Entry 가 `Brand→Model→Shaft` 에서 **`Model→Brand→Shaft`** 로 변경. Model 입력칸이 첫 활성, Brand는 Model 확정 후 활성, Shaft는 기존대로 전체검색.
- **Model→Brand 자동확정(+수정가능)**: Model 선택 시 그 모델 보유 브랜드가 **1개면 Brand 자동 채움**, 0/다중이면 비워 사용자 선택 유도. 자동확정돼도 Brand 칸 편집 가능. (실데이터: Driver 489개 모델 중 다중브랜드는 1개뿐 → 거의 자동확정)
- **match.js 함수 2개 신규**: `getAllModelCandidates(type)`(TYPE 전체 모델 빈도순) + `getBrandCandidatesByModel(type, model)`(모델 보유 브랜드 역조회). **JSON 재생성 불필요** — 기존 `match_tree.json` 런타임 역순회. 기존 `getBrandCandidates`/`getModelCandidates`는 롤백용으로 **보존**(미사용).
- **index.html**: HTML Brand↔Model 블록 위치 교체, `ddCandidates`(brand/model 분기 의미 반전), `pick`(model 선택 시 Brand 자동확정 + 하위 리셋 방향 반전), `syncStages`(model→brand→shaft 활성화 체인), `resetManual`(초기 disabled = brand/shaft) 수정.
- **무영향**: 사진→AI, Edit/Save/List/Export, shaft 전체검색(v15), 방법A 자동학습 모두 그대로. `manualContinue`→`populateEditForm` 전달값 동일(순서 무관).
- **SW**: `CACHE_VERSION` `20260604`(작업본 실제값) → **`20260609`**. ⚠️ CLAUDE.md v15엔 `20260604c`로 기재됐으나 작업본 sw.js 실제값은 base `20260604`였음(56줄 정상, 절단 없음).
- **검증**: match.js/sw.js `node --check`, index.html NUL 0·1797줄·`</html>` 종료 확인. Node(vm) 실데이터: M2→TaylorMade 자동확정, ASIRI→[KAMUI,Kamui Works] 다중노출, SIM2 Max→TaylorMade, 미등록모델→빈후보(입력값 진행), 방법A 학습 반영 전부 통과.

### v15 변경 (2026-06-04, 1차 모바일 검증 피드백 2건)

스마트폰 1차 검증에서 나온 2건 반영. 첫째, 직접입력 SHAFT 드롭다운이 모델/브랜드 종속이라 후보가 거의 안 뜸. 둘째, VGT/eBay 조회가 TITLE 전체(도수·Flex 포함)를 검색어로 써 "일치 상품 없음"이 빈번.

- **첨부1 — SHAFT 전체 검색형 전환**: `match.js`에 `getAllShaftCandidates()` 신규 추가 — `shaft_index.json`의 byModel/byBrand/byType + `STATE.entries`를 **전부 합산**해 전체 고유 샤프트(실데이터 2,290건)를 빈도순 반환. `index.html`의 `ddCandidates()` shaft 분기를 3단계 폴백(`getShaftCandidates`) 대신 **전체 풀 + `filterCandidates()` 부분일치**로 교체(BRAND 필드와 동일 동작). 헤드 라벨 `샤프트 검색 (전체, 사용 빈도순)`. → "ALDILA"/"ald" 등 한두 단어로도 전체에서 드롭다운 노출(node 실데이터 검증 통과). `getShaftCandidates`(3단계 폴백)는 코드에 남겨둠(미사용, 향후 참고용).
- **첨부2 — VGT/eBay 조회 쿼리 단순화**: `index.html`에 `buildMarketQuery()` 신규 — `f-brand`+`f-type`+`f-model` **세 항목만 공백 연결**(순서: **BRAND TYPE MODEL**, 예 `TaylorMade Hybrid GAPR LO`). `triggerMarketSearch()`·`triggerEbaySearch()` 둘 다 TITLE 대신 이 쿼리 사용(도수·Flex 제외 → 매칭률↑). 검색 라벨도 새 쿼리 표시. **TITLE 필드·저장 데이터는 무변경**, 조회 쿼리만 변경. 빈 입력 시 토스트 `BRAND/MODEL을 먼저 입력해 주세요`.
- **SW**: `CACHE_VERSION` `20260604` → **`20260604c`**. ⚠️ CLAUDE.md엔 v14에서 `20260604b`로 기재됐으나 실제 sw.js는 base(`20260604`)였음 — 작업본 sw.js가 53줄에서 **잘려 있던(`.catch` 폴백 누락) 손상 상태**라 `git show HEAD:app/sw.js`로 복원 후 버전만 치환해 복구(57줄 정상).
- **검증**: match.js/sw.js `node --check` 통과, index.html NUL 없음·`</html>` 정상 종료(1790→1793줄). Node(vm)로 실데이터 SHAFT 전체검색·ALDILA 필터 통과.

### v14 변경 (2026-06-04, 직접 입력 UI 개편)

1차 모바일 테스트 피드백 반영: 칩이 위쪽에 떠 안 보이고, 자판은 거의 완전히 쳐야 뜨고, 음성(en-US)이 모델명을 정확히 못 잡아 실효성 없음.

- **칩 → 검색형 드롭다운**: BRAND/MODEL/SHAFT 입력칸 바로 아래 `position:absolute` 드롭다운(`.mi-dd`). 다른 요소를 밀지 않음. 포커스 시 전체 후보, 한 글자만 쳐도 실시간 필터(부분일치→없으면 퍼지). ↑↓/Enter/Esc 키보드 네비, 바깥 클릭 시 닫힘.
- **음성 완전 제거**: `match.js`의 `startVoiceInput`/`isSpeechSupported` 삭제, index.html의 `voiceFill`·🎤 버튼·`.mi-mic` 제거.
- **SHAFT 폴백 라벨 유지**: 드롭다운 상단에 `추천 샤프트 (이 모델 기준/이 브랜드 기준/타입 전체)` 출처 표시.
- **함수 재구성**: 신규 `ddCandidates/renderDD/openDD/closeDD/ddKey/pick/syncStages`. `pick()`이 brand→model→shaft 단계 활성화 담당. `setInputMode/miType/resetManual` 유지.
- **검증**: Node(vm)로 실데이터 테스트 — "t/ta/tay" 단계 필터, "tailormade" 오타 보정, SHAFT 3단계 폴백, 음성함수 undefined 전부 통과.
- **SW**: `CACHE_VERSION` `20260604` → `20260604b` (같은 날 재배포 강제 갱신).

### 새 파일 구조 (v14)
v13과 동일(파일 추가/삭제 없음). `match.js`/`index.html` 내용만 수정, `.mi-chip*` CSS 제거.

### 작업 도구 주의 (2026-06-04 사고 기록)
Cowork **Edit 도구로 index.html/match.js/sw.js/CLAUDE.md 수정 시 파일 끝 NUL(\x00) 덧붙음 + 대형 편집 시 뒷부분 절단** 손상 반복 발생(index.html 1794→1503줄, CLAUDE.md 147→115줄로 잘림). 대응: `git show HEAD:파일`로 복원 후 재적용. 권장: 마운트 폴더 대형 파일은 Edit 대신 **Python 문자열 치환 + `.replace(b'\x00',b'')`** 후 `node --check` 검증. v14는 이 방식으로 완료.

### 작업 도구 주의 (2026-11-27, v23 작업 기록)
- **G: (Google Drive) 폴더는 `device_bash` 마운트 불가** → 셸에서 git/python 직접 실행 불가. 작업 흐름: `device_stage_files`로 가져오기 → 클라우드 작업공간에서 수정·테스트 → `device_commit_files`(`expectedMtimeMs` 가드)로 반영 → **다시 stage 해서 바이트 대조(read-back)**.
- ⚠️ **수정 직후 바로 commit 하면 옛 내용이 써질 수 있음**(실제 발생: 계획 문서가 직전 버전으로 덮어써짐 → read-back에서 발견, 재커밋으로 복구). 파일 수정 후 몇 초 대기하고 commit, 그리고 **read-back 대조는 생략하지 말 것**.
- git 커밋·푸시는 여전히 Windows `push.bat` 에서. 원격 대조는 `git ls-remote`.

### 회귀 방지 메모
- **(v28) 신규 판정은 반드시 기준 DB(`MATCH.tree`/`MATCH.shaft`)만으로** — 학습분(`entriesAsCounter`)이 섞인 후보 함수(`getModelCandidates` 등)로 판정하면 한 번 저장한 조합이 "DB에 있음"으로 보여 후보함에 안 쌓인다. 반대로 DB 로드 실패(`matchBaseReady()` false) 때 기록하면 전부 신규로 쌓이니 막아 둘 것.
- **(v28) 후보함 내보내기는 조합당 1행** — `build_match_tree.py` 는 행 수를 빈도로 더한다. count 만큼 행을 늘리면 후보 순위가 왜곡된다. 같은 파일 재투입은 해시 대장이 막지만, **같은 조합을 다른 파일로 다시 넣는 것은 못 막으니** `exported` 표시를 지울 때 주의.
- **(v27) Gender/Handed/Grip 을 직전 상품에서 이어받게 하지 말 것** — 새 상품은 항상 `FORM_DEFAULTS`(Men/Right/Standard)로 시작. 연속 등록 편의로 `STATE` 기억을 되살리면 Women/Lefty 상품 뒤에 남자용이 Women 으로 잘못 등록된다(v27 사용자 지적).
- **(v27) 재질 자동 판정이 틀리면 `rules.js` `VOICE.steelShaft`/`graphiteShaft` 정규식에만 추가** — 스틸 브랜드의 그라파이트 모델(KBS TGI/PGI/TD, Project X HZRDUS·Cypher 등)은 `graphiteShaft` 에 넣을 것(스틸보다 먼저 검사). DB 샤프트명에 "Original"·브랜드명·퍼터 헤드명이 많아 **목록에 없는 이름은 Type 기본값**으로 둔다(이름 있으면 Graphite 로 보던 첫 안은 퍼터가 전부 Graphite 가 되어 기각).
- **(v26) Gemini 질문문은 짧게 유지할 것** — 사용자 Gemini 가 “중고시세” 키워드로 스킬을 자동 적용한다. 스킬 지시문을 앱에 복제하면 스킬 수정 시 두 곳이 어긋난다. 키워드(`중고시세`)를 바꾸면 Gemini 쪽 트리거도 확인.
- **(v26) Gemini 는 일반 https 링크(`https://gemini.google.com/app`)로 열 것 — intent 로 앱 패키지를 지정하지 말 것.** `package=com.google.android.apps.bard` 는 매번 Play 스토어 페이지를 띄웠다(Gemini 실체가 Google 앱 안에 있음). intent 를 다시 쓰게 되더라도 `S.browser_fallback_url` 은 넣지 말 것(미설치 시 PWA 페이지가 이동해 Edit 폼이 사라짐).
- **(v26) Gemini 앱에 질문을 미리 채워 여는 공식 URL 파라미터는 없음** — 그래서 복사→붙여넣기. 클립보드 API 는 HTTPS(라이브 github.io)에서만 동작하므로 `http://IP:8080` 테스트에서는 예비 방식으로 동작하거나 실패할 수 있다.
- **(v25) 음성 오인식이 새로 보이면 `rules.js` `VOICE.sttAlias`(용어)·`koBrandAlias`(한글 브랜드)에 추가** — 앱 내 매칭 전용이고 Claude에는 받아쓴 원문을 그대로 보낸다. 실제 받아쓰기는 [음성 기록 복사]의 `alts`로 확인. 별칭은 정규식이라 짧은 한글(예: "핑")은 공백 경계로 묶을 것(다른 단어 속 오탐).
- **(v25) 음성 매칭 함수는 `ctx={type,brand,model}`를 받는 순수 함수** — 확인 화면 상태(`VS`)를 match.js 에서 참조하지 말 것. 모델 후보는 브랜드, 샤프트 후보는 브랜드+모델(표기 변형 합산)로 좁힌다.
- **(v25) 앞부분 일치는 3글자 이상만** — 2글자("gl")를 인정하면 브랜드 GLOBERIDE 같은 오탐이 난다(2차 테스트). 문장 매칭 임계 0.84, 필드 재입력 자동 확정 0.9(2위와 0.05 이상 차), 노랑 표시 0.6, 그 미만은 덮어쓰지 않음.
- **(v25) 재질(Steel/Graphite)은 샤프트 모델이 아니다** — Claude가 shaft에 넣어도 `openVoiceConfirm`에서 재질로 옮기고, 앱 매칭은 재질 단어만 있는 구간을 샤프트로 잡지 않는다(`skipWin`). Wedge의 52·56은 번호가 아니라 도수.
- **(v25) 음성 초기화는 DOMContentLoaded 에서** — `voice.js`는 외부 defer 스크립트라 인라인보다 늦게 실행된다(v23 메모와 같은 원리). 인라인 최상위에서 `VOICE`/`initVoice`/`CLAUDE_MODELS`를 참조하면 ReferenceError.
- **(v25) Claude 호출이 전부 실패하면 먼저 폰에 저장된 모델을 의심할 것** — `localStorage.claude_model`에 옛 버전 앱에서 고른 모델이 남는다. 2026-06-15 `claude-sonnet-4-20250514`(Sonnet 4) 서비스 종료 후 그 폰의 사진 분석·음성 해석이 모두 `model: claude-sonnet-4-20250514` 오류로 실패했음(PoC 1차에서 발견). 앱 API Key 화면에서 모델을 다시 골라 저장하면 즉시 해결. → **v25에서 반영**: 앱 시작 시 `CLAUDE_RETIRED_MODELS`에 있으면 자동 교체, 호출 중 404/`model:` 오류면 기본 모델로 1회 재시도 + 저장값 교체. **모델이 새로 종료되면 `rules.js` `CLAUDE_RETIRED_MODELS`·`CLAUDE_MODELS`만 고칠 것.**
- **(v25) 샤프트 매칭 시 브랜드명을 제외할 것** — DB에 샤프트명이 브랜드와 같은 행(`TaylorMade`, `Callaway`)과 `Driver` 같은 행이 있어, 문장에 브랜드가 나오면 그게 샤프트로 잡힌다(PoC 1차 3/6건).
- **(v25) 마이크(음성 인식)는 HTTPS에서만 동작** — 라이브 URL(github.io)은 OK, `start_server.bat`의 `http://[IP]:8080`에서는 막힌다. 음성 기능 테스트는 라이브 URL로.
- **(v25) 음성 매칭은 철자가 아니라 발음 기준으로 정규화할 것** — v13 실패 원인: `sim two max`↔`SIM2 MAX`를 철자 거리로 비교(0.47), `g four thirty`→후보 없음. 숫자 단어→숫자, 한 글자씩 읽은 알파벳 결합, 공백·기호 무시, `+`≡`plus` (`voice-test.html` `spokenTokens()`/`nameKey()`).
- **(v25) DB 모델·샤프트 표기 변형은 대소문자 외에 공백·기호로도 갈라져 있다**(`STEALTH PLUS+`/`Stealth PLUS`/`STEALTH PLUS +`, `P790`/`P 790`, `ULT240J`/`ULT 240J`). 공백·기호 무시 키로 묶으면 대표 표기는 최다 표기(`Stealth PLUS`). 모델별 샤프트(`byModel`)를 찾을 때도 **변형 키 전부를 합산**해야 누락이 없다(PoC 검증 중 발견).
- **(v23) TYPE을 추가·변경할 때 고칠 곳**: ① `app/rules.js` `RULES.types`(+필요시 `typeNormalize`) ② `build_match_tree.py` `TYPE_NORMALIZE`·`VALID_TYPES` ③ `data/incoming/_template.xlsx` 드롭다운·`README.txt` ④ `docs/data_analysis.md` ⑤ `ai.js` club_type 설명. 앱 화면 3곳(촬영/편집/수정 모달)은 ①만 고치면 따라옴.
- **(v23) 인라인 `<script defer>`의 `defer`는 무시된다** — 인라인 스크립트는 외부 `rules.js` 등보다 **먼저** 실행됨. 최상위 코드에서 `RULES`를 참조하면 ReferenceError. RULES가 필요한 초기화는 함수 안이나 `DOMContentLoaded`(외부 defer 스크립트 실행 후 발생)에서.
- **(v23) TITLE 세그먼트에서 웨지 번호 판정은 두 글자(PW/AW/SW/GW/LW)만** — 단독 `S`/`A`는 flex 세그먼트. 저장 데이터 변환 첫 구현에서 flex `S`를 SW로 오인한 버그가 있었음(단위 테스트로 발견). `normalizeIronNumber()`는 단독 P/A/S/G를 웨지로 받지만 이는 **번호 입력값 전용**.
- **(v23) Single Iron 후보가 이상할 때**: `MATCH.tree['Single Iron']` 존재 여부 → 없으면 JSON이 v23 이전(배포/SW 캐시 확인). 후보 뒤쪽은 Iron Set 보조 후보(정상).
- **(v23) 기존 Etc 항목이 안 바뀌었을 때**: `localStorage.golf_migration_v23` 확인 — `converted` 건수 / `restored:true`(복원함) / 없음(백업 실패로 보류 → 용량 정리 후 재실행). 맨숫자(`… / 7 / …`)만 있는 항목은 의도적으로 비대상.
- ~~(v26에서 VGT 조회 삭제 — 해당 없음)~~ **(v22) VGT 조회가 실패하면 앱 코드보다 프록시 정책 변경을 먼저 의심할 것**. 확인 순서: ① 브라우저 콘솔의 `VGT proxy failed:` 로그로 어느 프록시가 무슨 코드로 죽었는지 확인 ② 해당 프록시 URL을 직접 열어 응답 본문 확인(대개 403/401 + 안내 메시지) ③ 프록시 없이 직접 호출은 **항상 CORS 로 막히는 게 정상**이므로 이걸로 판단하지 말 것.
- ~~(v26에서 프록시 삭제 — 해당 없음, 단 외부 API 를 새로 부를 때 SW 우회 목록 함정은 여전히 유효)~~ **(v22) 프록시를 추가·교체할 때는 반드시 두 곳을 함께 고칠 것**: `app/index.html` 의 `MARKET_PROXIES` 배열 + `app/sw.js` 의 캐시 우회 `if` 목록. SW 우회 목록에 없으면 그 프록시는 SW 에 가로채여 **원인 표시 없이 `Failed to fetch`** 로만 죽는다(v22 조사에서 실제로 겪음).
- Code Review 본문: `docs/code_review_20260530.md`
- Flex/브랜드/타입 규칙 변경 시 **반드시 `app/rules.js`와 `docs/data_analysis.md §7-3` 동시 수정**
- **(v21) TITLE의 flex 표기를 바꿀 때**: `app/rules.js`의 `titleFlexLabel()`·`TITLE_FLEX_LABEL`·`TITLE_FLEX_OMIT` **한 곳만** 수정하면 생성(`regenerateFields`)·Export(`exportTitle`)·편집 모달(`saveEditModal`)에 동시 반영. `index.html`에 조건식을 다시 인라인으로 넣지 말 것(과거 이 인라인 조건이 규칙 이원화의 원인이었음).
- **(v21) "Export에 옛 표기가 나온다"는 보고를 받으면**: 먼저 코드가 아니라 **저장 데이터**를 의심할 것. TITLE은 저장 시점 문자열이 그대로 굳으며, 목록 화면은 정규화를 거치지 않는다. 재현은 `regenerateFields()`를 jsdom으로 직접 돌려 확인(생성 로직 정상 여부) → 정상이면 편집 모달·구 저장분·SW 캐시 3가지를 점검.
- **(v24) incoming 파일은 '신규분'만 넣을 것** — `build_match_tree.py`는 마스터에 이미 있는 조합도 빈도에 더한다(차단 안 함). Shopify 전체 export처럼 기존 데이터가 대부분인 파일은 흡수하면 후보 순위가 왜곡됨 → dry-run의 `그중 N행은 마스터에 이미 있는 조합` 수치를 먼저 확인하고, 크면 흡수 대신 마스터 교체(v24 방식) 또는 신규 조합만 추려 반입.
- **(v24) 허용 외 TYPE은 경고만 나고 그대로 흡수된다** — `Iron`은 `Iron Set`으로 바뀌므로 단품은 반드시 `Single Iron`. 반입 파일의 브랜드·모델 대소문자 변형도 그대로 후보가 갈라지니 반입 전 정리.
- **매칭 데이터 갱신 시**: `data/00 matching data.xlsx` 수정 → `py build_match_tree.py` 재실행 → JSON 2종 재생성 → push (sw.js CACHE_VERSION 자동 갱신). 자세한 운영(방법 A/B/C)은 계획서 §10-B.
- **직접 입력 후보가 안 뜰 때**: ① JSON 로드 실패(콘솔 확인) ② `STATE.entries` 필드명(`type/brand/model/shaftModel`)이 match.js 추출자와 일치하는지 확인.
- **드롭다운(v14)이 안 뜰 때**: ① `loadMatchData()` 완료 전이면 빈 목록 → `setInputMode('manual')`에서 로드 호출함 ② `mi-dd-*` 컨테이너 존재/`.open` 클래스 확인 ③ `MATCH.tree[TYPE]`에 해당 TYPE 키 존재 여부(`miType()` 폴백 Driver).
- **(v15) SHAFT 드롭다운이 비었을 때**: `getAllShaftCandidates()`는 `MATCH.shaft`(shaft_index.json) 로드 여부에 의존 → JSON 로드 실패 시 빈 목록. 콘솔에서 `MATCH.loaded`/`MATCH.shaft` 확인.
- **(v15) VGT/eBay 조회 쿼리 변경 시**: 검색어는 `buildMarketQuery()`(`f-brand`+`f-type`+`f-model`, 순서 **BRAND TYPE MODEL**)에서 단일 생성. 순서/항목 변경은 이 함수 한 곳만 수정하면 VGT·eBay 동시 반영. TITLE 필드(`f-title`)와는 독립.
- **(v15 사고) sw.js 절단 재발**: 작업본 sw.js가 53줄에서 `.catch` 폴백 누락된 채 잘려 있었음. `node --check`(CRLF는 LF 변환 후)로 매 배포 전 검증, 손상 시 `git show HEAD:app/sw.js` 복원 후 버전만 치환.
- **(v18) `git status`에 안 고친 파일이 뜰 때**: 십중팔구 CRLF 노이즈. `git diff --ignore-cr-at-eol --stat` 이 **비어 있으면 내용은 동일**하므로 `sync_pull.bat` 실행으로 정리. `.gitattributes` 가 지워지면 재발하므로 삭제 금지.
- **(v18) 줄바꿈 정책 변경 시**: `.gitattributes` 한 곳만 수정. `.bat/.cmd/.ps1`을 `eol=lf`로 바꾸면 Windows에서 `goto`/라벨이 깨질 수 있으니 CRLF 유지할 것.
- **(v18) 원격 최신 여부 확인법**: 마운트 쪽 `git fetch`는 프록시 403으로 불가. 커밋 해시 대조는 네트워크가 되는 환경에서 `git ls-remote <repo-url>` 로 하고, 실제 pull 은 Windows에서 `sync_pull.bat` 실행.
- **(v20) 폰 누적분이 자동완성에만 있고 DB에 없을 때**: 정상. 방법 A(런타임 병합)는 그 기기 `localStorage` 한정이라 **`Clear All`·캐시 삭제·기기 변경 시 사라짐**. 영구 반영은 월 1회 수작업(`_template.xlsx` 복사 → 작성 → `data/incoming/` → `py build_match_tree.py` → `push.bat`).
- **(v20) 흡수했는데 후보 순위가 안 바뀔 때**: ① `push.bat` 미실행(JSON이 GitHub에 안 올라감) ② 폰 SW 캐시 — `CACHE_VERSION` 승급 여부 확인 ③ 흡수 건수가 기준 7,120건 대비 작아 순위 변동이 안 보이는 것일 수 있음(`match_tree.json`에서 직접 count 확인).
- **(v20) 반입 양식을 바꿀 때**: 열 순서/시트명(`final`)을 바꾸면 `build_match_tree.py` 의 `norm_row()`·`read_incoming_xlsx()` 도 같이 고칠 것. `_template.xlsx` 의 `final` 시트에는 **예시 행을 절대 넣지 말 것**(지우는 걸 잊으면 그대로 흡수됨 — 예시는 `작성요령` 시트에).
- **(v19) 배치 스크립트에 절대경로 쓰지 말 것**: 반드시 `cd /d "%~dp0"`. 폴더명·사용자명이 바뀌어도 따라오고, `cd` 실패가 조용히 넘어가는 사고를 막는다. 새 스크립트를 만들 때도 루트 검증 가드(`if not exist ".git"` 등)를 같이 넣을 것.
- **(v19 사고) `push.bat` 이 Done 인데 GitHub에 반영이 안 됐을 때**: `.git/index.lock` 잔존으로 커밋이 조용히 실패한 경우. 현재 push.bat 은 Step 0 에서 자동 삭제하고 커밋 실패 시 중단하므로 **다시 실행하면 해결**. 반영 확인은 메시지가 아니라 `git log --oneline -1` 해시로 할 것.
- **(v19) Cowork 세션에서 마운트 repo에 git 명령 금지**: 읽기(`git status`)만 해도 `.git/index.lock` 이 남고 마운트에서는 지울 수 없다. 원격 커밋 대조가 필요하면 네트워크 되는 쪽에서 `git ls-remote` 를 쓸 것.
- **(v19) 앱을 고쳤는데 폰에 반영 안 될 때**: `push.bat` 이 `CACHE_VERSION` 을 `yyyyMMdd-HHmm` 으로 갱신하므로 정상이면 매 푸시마다 값이 바뀐다. GitHub의 `app/sw.js` 에서 값이 직전 배포와 같다면 치환 실패 — push.bat 이 findstr 가드로 잡아 커밋 전에 멈춘다. 그래도 안 되면 폰에서 PWA 완전 종료 후 재실행(SW 갱신은 탭 전체가 닫혀야 활성화됨).
- **(v20) 반입 파일이 흡수되지 않을 때**: ① 파일명이 `_` 로 시작하는지(양식으로 간주해 스킵) ② `done/_processed.json` 에 같은 해시가 있는지(이미 반영된 파일) ③ 데이터가 `final` 시트에 있는지 ④ TYPE/BRAND/MODEL 중 빈 칸이 있는 행은 통째로 무시됨.
- **(v20) 잘못 흡수했을 때 되돌리기**: `data/backup/` 의 직전 타임스탬프 파일을 `data/00 matching data.xlsx` 로 되돌린 뒤 `done/_processed.json` 에서 해당 해시 항목을 지우고 재실행.
