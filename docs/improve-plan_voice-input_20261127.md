# 개선 계획서 — "사진으로 분석" 제거 + 음성 입력 전환 (v25 예정)

- 작성: 2026-11-27 / 상태: **Phase 1~4 완료, Phase 5 문서 완료 — 배포(push.bat)·실기기 확인 대기**
- 대상: `app/index.html`, `app/ai.js`, `app/match.js`, `app/rules.js`, `app/sw.js`, 신규 `app/voice.js`, 문서 4종
- 배경: 대대적 업그레이드의 1단계. 첫 화면의 사진 촬영 → Claude Vision 분석 경로를 통째로 없애고 음성 입력으로 전환

---

## 1. 목표

1. 첫 화면에서 **사진 촬영·AI 사진 분석 기능 전량 제거** (UI·코드·문구)
2. **음성 입력**을 기본 입력 방식으로 — 아래 2장의 혼합형 구조
3. Edit · VGT Price · eBay · Save · List · Export 는 **그대로 유지**

## 2. 확정 구조 — 한 문장 + Claude 기본, 틀린 필드만 단계별 수정 (2026-11-27 사용자 확정)

```
① Type 직접 선택 (필수)
② 🎤 한 문장으로 말하기   예) "테일러메이드 스텔스 플러스, 벤투스 레드 식스, 스티프, 텐 포인트 파이브"
      └ Chrome 음성인식 → 받아쓴 후보 최대 5개(N-best) + 수정 가능한 입력칸
③ Claude 해석 (텍스트만 전송)
      └ 보내는 것: 받아쓴 후보 전부 + Type + 그 Type의 브랜드·모델 목록(압축)
      └ 받는 것: 필드별 { 값, DB 표기 여부, 확신도, 근거 원문 }
④ 앱에서 DB 검증
      └ 브랜드·모델: DB에 실제로 있는지 대조 (초록=DB 일치 / 노랑=DB에 없음·추정 / 빈칸=못 들음)
      └ 샤프트: Claude 값을 "그 모델에서 실제로 쓰인 샤프트 → 브랜드 → 전체" 순으로 재매칭
⑤ 확인 화면 — 필드별로
      └ DB 후보 상위 3개 버튼(탭하면 교체) · 🎤 이 필드만 다시 말하기 · ⌨️ 직접 수정
      └ "이 필드만 다시 말하기" = 단계별 방식: 그 필드의 DB 후보 안에서만 매칭
         (브랜드→그 Type 브랜드 / 모델→그 브랜드 모델 / 샤프트→그 모델 샤프트→전체 / 플렉스→7개)
⑥ Edit 화면 (기존 populateEditForm 재사용) → 저장
```

- **Claude 실패 시 폴백**: API 키 없음·오류·응답 지연이면 ⑤ 확인 화면을 빈 상태로 열어 필드별 단계 입력으로 진행
- **필드별 재입력 매칭 방식**: 발음 정규화(숫자 단어→숫자 `four thirty`→`430`, 한 글자씩 읽은 알파벳 결합, 공백·기호 무시) + 받아쓴 후보 5개 전부 대조 + 확신도에 따라 자동 확정 / 상위 3개 버튼 / 원문 유지
- ~~음성 인식 단계 바이어스(phrases)~~ — 사용자 폰 Chrome에서 미지원 확인(PoC 1차) → 제외
- **골프 오인식 별칭 사전**: 실기기에서 반복 관찰된 받아쓰기 오류를 해석 전에 교정 (route→wood, Steve→stiff, Plex→flex, veggie→wedge, shopping/shot→shaft, Tennessee/10-day→TENSEI, seem→sim, crawfish/grapple→graphite, jealous→zelos …) — 규칙 단일 소스로 `rules.js`에
- 기존 원칙 유지: **DB에 없으면 강제 변환하지 않고 원문 유지**(신모델 대응)

### 왜 이 구조인가 (검토 요약)

- Claude는 소리를 듣지 않고 **받아쓴 글자만** 해석한다 → 받아쓰기 정확도 자체는 그대로, **해석·교정 정확도**를 끌어올림 (필드 경계 나누기, 비슷한 발음 `venus red`→Ventus Red, 한글 발음 `젝시오`→XXIO, 말 바꾸기, 신모델)
- Claude의 약점은 **그럴듯한 오답**(G425↔G430 등) → ④ DB 검증 + ⑤ 사람 확인으로 차단
- v13 음성 입력 실패 원인은 철자 기준 퍼지매칭(`sim two max`→SIM2 MAX 0.47, `g four thirty max`→후보 없음). 필드별 재입력에는 발음 정규화를 넣어 같은 사례가 1.0으로 매칭됨을 확인(2026-11-27, 샘플 9건 시뮬레이션 — 실제 받아쓰기 결과는 PoC로 확인)

## 3. 단계별 후보 규모 (현재 DB 9,181행)

| 필드 | 후보 범위 | 규모 |
|---|---|---|
| 브랜드 | 선택한 Type의 브랜드 | 전체 205 → Type별 31~103 |
| 모델 | 그 브랜드의 그 Type 모델 | Driver 전체 548 → TaylorMade 128 / PING 34 / Titleist 24 |
| 샤프트 | 그 모델에 쓰인 샤프트 → 브랜드 → 전체 | 모델별 중간값 1, 90%가 4 이하, 상위 3개가 등록의 72% 커버 |
| 플렉스 | 고정 | 7개 |

Claude에 보내는 브랜드·모델 목록 크기: Driver 약 6천 자, 최대 Putter 약 1.1만 자 (사진 6장보다 가벼움). 샤프트는 전체를 보내지 않고 ④에서 앱이 매칭.

## 4. 작업 범위

### 4-1. 제거 (사진 분석)

| 파일 | 제거 대상 |
|---|---|
| `index.html` HTML | `#photo-mode-wrap` 전체(촬영 박스 6개, Analyze 버튼), 숨김 file input 6개, `📷 사진으로 분석` 버튼, Edit 화면 썸네일 카드(`preview-0~5`) |
| `index.html` JS | `STATE.images`, `captureImage`, `onCapture`, `resizeImage`, `updateCaptureStatus`, `onCaptureTypeChange`, `resetCapture`의 사진 부분, `resetEditForm`의 미리보기 부분 |
| `index.html` CSS | `.capture-grid`, `.capture-box*` |
| `index.html` 문구 | "Capture club images for AI analysis", "Analyzing photos… / Claude Vision AI…", "Start by capturing photos!", API 키 모달 "AI photo analysis", "(select before capturing)", 하단 탭 "Capture" |
| `ai.js` | `callClaudeVision()`, `analyzePhotos()` → 음성 해석 함수로 교체(오류 처리는 공통 함수로 재사용) |

- 저장 데이터(`golf_entries`)에는 사진이 없음 → **폰 데이터 변환 불필요**
- 내부 ID(`screen-capture`, `nav-capture`)는 유지, 표시 문구만 변경

### 4-2. 신규 / 변경

| 파일 | 내용 |
|---|---|
| `app/voice.js` (신규) | Web Speech 래퍼: 시작/정지, 실시간 표시, N-best, 언어(en-US/ko-KR), phrases 바이어스(지원 시), 미지원·권한 거부·무음 처리 |
| `ai.js` | `parseVoiceTranscript(alts, type)` — 텍스트 프롬프트 + 후보 목록, JSON 파싱, 공통 오류 처리 `handleApiError()` |
| `match.js` | 발음 정규화 `spokenNorm()`, 필드별 매칭 `matchField(field, alts, ctx)`, DB 검증 `verifyParsed()`, 표기 변형 묶기(`P790`/`P 790`, `STEALTH PLUS+`/`STEALTH PLUS +`) |
| `rules.js` | 음성 키워드 사전(플렉스 발음 stiff/regular/senior/ladies/스티프/레귤러…, 왼손/레프티, 숫자 단어) — 규칙 단일 소스 |
| `index.html` | 음성 패널, 확인 화면(필드별 상태색·후보 버튼·필드 재입력), `setInputMode('voice'|'manual')`, 문구 교체 |
| `sw.js` | ASSETS에 `voice.js` 추가 (`CACHE_VERSION`은 push.bat 자동 갱신) |
| `index.html` 모델 설정 | (PoC 1차 결과로 추가) API Key 모달의 모델 목록 정리 + 폰에 저장된 **서비스 종료 모델 자동 교체**(`claude-sonnet-4-20250514` 등 → `claude-sonnet-4-6`), 모델 없음(404) 시 기본 모델로 1회 재시도 |

### 4-3. 문서
`CLAUDE.md`(v25), `docs/data_analysis.md`, `workflow.md`, `improve-plan.md`, 이 계획서

### 4-4. 범위 밖
Edit 이후 로직, TITLE/SPEC 규칙, Export, 매칭 DB 구조, VGT 프록시, ⌨️ 직접 입력 동작 — 무변경

## 5. 진행 단계

| Phase | 내용 | 완료 기준 |
|---|---|---|
| 0. 결정 | 8장 | ✅ 완료 |
| **1. PoC** | 앱과 별개 테스트 페이지 `app/voice-test.html` — 2장 흐름 그대로 구현, 매 클럽마다 받아쓴 후보·Claude 결과·DB 검증·최종 선택·수정한 필드·소요시간 기록, [결과 복사] | 사용자가 Android에서 클럽 10개 내외 테스트 → 로그로 정규화 규칙·프롬프트 조정 → 계속/변경/중단 결정 |
| 2. 사진 기능 제거 | 4-1 | 첫 화면이 Type + 직접 입력만으로 정상 동작 (중간 보고) |
| 3. 음성 입력 이식 | PoC 코드를 4-2 모듈 구조로 이식 | 음성 → 확인 화면 → Edit 자동 채움 |
| 4. 검증 | 6장 | 전 케이스 통과 |
| 5. 문서·배포 | 4-3 + Windows `push.bat` + 폰 PWA 재시작 | `git log` 해시로 확인 |

## 6. 검증 계획

- 자동(Node + jsdom, SpeechRecognition·fetch 모킹): 해석 20케이스 이상(오인식, 한글 발음, Single Iron 번호, 웨지 전환, pcs, 퍼터 길이, Women+L, Lefty, DB에 없는 신모델), 오류 분기(키 없음/401/429/오프라인/JSON 깨짐/음성 미지원/권한 거부), 필드 재입력, 회귀(직접 입력·Edit·Save·Export·v23 변환·VGT), 사진 관련 식별자 잔존 0건
- 파일 무결성: NUL 0, `</html>` 종료, `node --check`, read-back 바이트 대조
- 실기기(사용자): 라이브 URL에서 실제 클럽 5개 이상 등록

## 7. 위험 요소와 대응

| 위험 | 대응 |
|---|---|
| 받아쓰기 품질 | 한 문장 문맥 + Claude 교정 + 필드별 재입력 + 입력칸 직접 수정, PoC 선검증 |
| Claude의 그럴듯한 오답 | DB 검증 색 표시 + 확인 화면 필수 |
| HTTPS 필요 | 라이브 URL은 OK, `start_server.bat`(`http://IP:8080`)에서는 마이크 차단 |
| phrases 바이어스 미지원 | 사용자 Chrome(Android, v158)에서 미지원 확인 → **사용 안 함** |
| 저장된 모델이 서비스 종료 | 2026-06-15 Sonnet 4 종료로 폰의 옛 설정이 전부 실패한 사례 → 자동 교체 + 재시도 |
| DB 표기 변형(대소문자 외 공백·기호) | 화면 표시 시 묶음 처리, 저장은 대표 표기 |
| 대형 파일 편집 손상 이력 | Python 치환 + read-back 대조 |
| SW 캐시 | push.bat 자동 갱신 + PWA 완전 종료 후 재실행 |

## 8. 결정 사항 (2026-11-27 확정)

1. 폰: **Android (Chrome)**
2. 구조: **한 문장 + Claude 기본, 확인 화면에서 틀린 필드만 단계별(DB 후보) 수정** — Claude 실패 시 단계별 입력으로 폴백
3. 인식 언어: PoC에서 `en-US`·`ko-KR` 비교 후 결정
4. ⌨️ 직접 입력: **유지**
5. **PoC 먼저**
6. Type: 음성 전에 **직접 선택(필수)**

## 9. 진행 기록

- 2026-11-27: 1차 계획 작성(한 문장 + Claude) → 결정사항 1·3·4·5 확정
- 2026-11-27: 사용자 제안(Type 선택 후 브랜드→모델→샤프트→플렉스 단계별) 검토 — v13과 같은 구조임을 확인, 발음 정규화·N-best·확신도별 처리로 보완 가능함을 시뮬레이션으로 확인
- 2026-11-27: Claude 해석 처리 방식 설명 후 **혼합형 구조 확정** → Phase 1(PoC) 착수
- 2026-11-27: **PoC `app/voice-test.html` 작성** (앱 미연결, `rules.js`·`match.js` 재사용, 앱과 같은 API 키 저장소)
  - 기능: 언어 en-US/ko-KR 전환, phrases 바이어스 토글(기능 감지), 한 문장 N-best 5, Claude 해석(목록은 표기 변형 묶어 대표 표기만 전송), DB 검증 색 표시, 필드별 후보 버튼·필드만 다시 말하기(로컬 매칭 → 확신 낮으면 Claude 보조), 키 없음/Claude 오류 시 로컬 매칭 프리필 폴백, Claude 모드에서도 로컬 추정값을 비교용으로 기록, 확정 시 로그(`voice_poc_log`) → [결과 복사]
  - 검증: jsdom + SpeechRecognition/fetch/clipboard 모킹 **87케이스 전부 PASS**, JS 오류 0 — 정규화 단위 15, 로드 6, 한 문장+Claude 20, 필드 재입력 10, 기록/복사 11, 키 없음 폴백(Wood) 9, 오류 분기(401/JSON 깨짐/권한 거부/무음/미지원/Putter/Type 변경) 16
  - 발견·수정: 모델 표기 변형(`STEALTH PLUS+`/`Stealth PLUS`/`STEALTH PLUS +`)을 묶으면 대표 표기만 남는데, 모델별 샤프트 조회가 대표 표기 키만 봐서 다른 변형의 샤프트가 누락됨 → 변형 키 전부 합산하도록 수정
  - 확인된 한계: Claude가 말한 샤프트가 그 모델의 DB 이력에 없으면(예: Stealth PLUS + Ventus Red 6) 노랑으로 남고 근접 후보 버튼만 제시 — 의도된 동작(강제 변환 금지)
- 2026-11-27: **PoC 1차 실기기 테스트** (Android Chrome 158, en-US, 클럽 6개 — Driver 1 / Wood 2 / Hybrid 2 / Wedge 1)
  - **Claude 6건 전부 실패**: 폰 앱에 저장된 모델 `claude-sonnet-4-20250514`가 2026-06-15 서비스 종료 → API가 `model: …` 오류. (이 폰에서는 앱의 사진 분석도 같은 원인으로 실패 중이었을 것) → 결과적으로 6건 모두 로컬 매칭 폴백으로 처리됨
  - 로컬 매칭(v1): 브랜드 6/6, 모델 3/6, 샤프트 2/6, 말한 필드 전체 17/29(59%)
  - 버그: **브랜드명이 샤프트로 들어감**(DB에 샤프트명이 "TaylorMade"/"Callaway"인 행 존재) 3건
  - 반복 오인식: wood→route(2), stiff→Steve(2), flex→Plex, shaft→shopping/shot, TENSEI→10-day/Tennessee, SIM2→seem to, wedge→veggie, graphite shaft→crawfish/grapple shot
  - 필드만 다시 말하기: 한 단어만 말하면 받아쓰기가 더 나빠짐("Tennessee", "symptomaticity", "jealous 7") + 후보가 없을 때 그 글자를 칸에 덮어쓰던 문제
  - phrases 미지원, 1건당 58~131초(탐색 포함)
- 2026-11-27: **PoC v2 반영** — ① 모델: 종료 모델 자동 대체(Sonnet 4.6) + 모델 오류 시 1회 재시도·기록 + 화면 모델 선택(앱 설정/Sonnet 4.6/Sonnet 5.5) + 앱 설정이 종료 모델이면 경고 ② 문장 매칭: 오인식 별칭, 자음 골격 비교, 단어 묶음(1~5개) 퍼지, 샤프트 후보에서 브랜드·모델명·"Driver" 제외 + "shaft" 뒤 구간 우선, 플렉스("flex Sr"/"stiff regular"), 번호("3 wood"/"for hybrid"/"M23 route"→M2+3W/"N번"), 성별·손잡이, 정확 일치 시 긴 이름 우선 ③ Claude가 비운 칸은 로컬 추정으로 노랑 채움 ④ 필드 재입력: 별칭·골격 적용, 후보 없으면 덮어쓰지 않고 "못 알아들음 + [들은 그대로 쓰기]", Claude 보조 오류 기록 ⑤ phrases 옵션 제거
  - 같은 6문장 재실행(로컬만): 받아쓰기 자체가 망가진 샤프트 2건("2:00 p.m. 1:30 217", "280 t achi 60")을 제외한 말한 필드 전부 정답. ⚠ 별칭 일부가 이 6문장에서 나왔으므로 새 문장에서는 낮아질 수 있음
  - 검증: jsdom 모킹 **120케이스 전부 PASS** (기존 87 갱신 + 모델 대체 6, 실제 받아쓰기 회귀 13, 필드 재입력 v2 9, Claude+로컬 보완 5)
- 2026-11-27: **PoC 2차 실기기 테스트** (Android Chrome 158, **ko-KR**, Claude 정상 — 앱 설정은 여전히 종료 모델이었으나 자동 대체로 `claude-sonnet-4-6` 사용, 클럽 8개: Driver 1 / Wood 2 / Hybrid 2 / Wedge 1 / Putter 1 / Iron Set 1)
  - **말한 필드 40개 중 38개 첫 결과부터 정답(95%), 8개 중 6개는 수정 없이 확정** (1차 로컬만: 6개 중 5개 수정 필요)
  - 1건 소요(말하기+확인 포함) 33~62초, 중간값 약 46초 (1차 약 85초) / Claude 응답 2.9~3.7초 / 입력 2,867~6,036토큰(평균 약 4.1천)·출력 약 180토큰 → Sonnet 4.6 단가($3/$15 per MTok) 기준 1건 약 1.5센트
  - Claude가 잘 푼 사례: 말 바꾸기("스텔스 2 드라이버 스텔스 2 HD"→Stealth 2 HD), 한글 발음("복희 vsm9"→Vokey SM9, "텐셋 블루샵 TM 60"→TENSEI BLUE TM60, "바이오세/바이오셀"→BIO CELL, "shift moders 3 투어 105"→MODUS3 TOUR 105), 한국어 받아쓰기의 "스티브/스틱"→S
  - 놓친 것 2건: ① Cobra 우드 문장 끝 "플렉스 5"의 5(=5번 우드)를 번호로 안 잡음 ② 퍼터 "스틸 샤프트"를 샤프트 모델 "Steel"로 넣음 — 실제로는 샤프트 **재질**(앱의 `f-shaft-material`)
  - 스키마에 없어 못 받은 것: Iron Set **구성 개수**("여섯 개" = 6pcs, 앱의 `f-iron-pcs`), 샤프트 재질("그라파이"/"스틸")
  - 한국어에서 로컬 매칭(비교 기록)은 약함: 브랜드 0/8(한글 브랜드명 미대응) + 오탐 1건(GLOBERIDE — "GL 6600"의 "gl" 두 글자가 브랜드 앞부분 일치로 잡힘), 모델은 영문으로 받아쓰인 경우만 맞춤 → **한국어는 Claude가 필수, 로컬은 보조**
  - Sonnet 5.5 비교·영어+Claude 조합은 미시험
  - 본작업 반영 예정: 샤프트 재질 필드, Iron Set pcs(개수+시작번호), Wood/Hybrid 문장 속 단독 숫자 → 번호 힌트 프롬프트, 한글 브랜드 별칭(주요 브랜드), 문장 창 매칭에서 두 글자 앞부분 일치 금지, 프롬프트 캐싱(후보 목록) 검토, 인식 언어 기본 ko-KR
- 2026-11-27: **Phase 2 사진 기능 제거 완료** — index.html 1,934 → 1,759줄, ai.js Vision 코드 삭제, 사진 식별자 잔존 0 (내부 ID `screen-capture` 등은 유지)
- 2026-11-27: **Phase 3 음성 입력 이식 완료** — rules.js(CLAUDE_* 모델 상수·VOICE 규칙), match.js(VOICE MATCHING, ctx 인자 순수 함수), ai.js(callClaudeText·프롬프트 캐싱·404 재시도·handleApiError·buildVoicePrompt·claudePickField), voice.js(신규: 음성 패널·확인 화면·Edit 연동·voice_log), index.html(패널·확인 카드·기본=음성·모델 목록·종료 모델 자동 교체), sw.js(voice.js)
  - 2차 결과 반영: 샤프트 재질 분리, Iron Set pcs, Wood/Hybrid 번호 힌트·Wedge 52=도수, 한글 브랜드 별칭 31종, 2글자 앞부분 일치 금지, "four to p"→7pcs(4-P), 재질 단어만 있는 구간은 샤프트로 안 잡음
- 2026-11-27: **Phase 4 검증** — jsdom 104케이스 전부 PASS(사진 잔존 5, 로드 11, 음성 전체 흐름 23, Type별 필드 11, 필드 재입력 12, 한국어 앱 매칭+1차 회귀 14, 오류 분기 11, 회귀 12 외), 실제 Chrome 렌더링 콘솔 오류 0
  - 테스트 중 수정: 퍼터 "스틸 샤프트"에서 앱 매칭이 "CFSSteel"을 샤프트로 잡던 문제 → 재질 단어 구간 제외 / "four to p"의 "to"가 숫자 2로 바뀌던 문제 → 범위 표현 선처리
- 2026-11-27: **Phase 5 문서** — CLAUDE.md v25(앱 구조·현재 상태·v25 변경·파일 구조·회귀 메모 5건), workflow.md(옛 사진 흐름 안내), improve-plan.md(완료·폐기 표시)
- 다음: Windows `push.bat` → 폰 PWA 완전 종료 후 재실행 → 실제 클럽 5개 이상 음성 등록 → 문제 없으면 `voice-test.html` 삭제 여부 결정
