# 개선 계획 — Single Iron 타입 도입 (v23)

- 작성: 2026-11-27
- 배경: Shopify 상품 타입 정리(2026-11-26)로 단품 아이언이 `Etc` → **`Single Iron`** 으로 분리됨
  (Etc는 액세서리·수수료용으로 유지). 수집/정제 파이프라인(04 scrapping_mapping)은 이미 반영 완료.
  등록 앱도 같은 타입 체계로 맞춘다.
- 배포 원칙: 매칭 데이터부터 작업하되 **GitHub push는 Phase 1~3 완료 후 v23으로 한 번에**.
  (데이터만 먼저 올리면 현재 앱은 Single Iron을 모르는 상태에서 Etc 후보만 사라짐)

## 확정 사항 (사용자 결정 2026-11-27)

| 항목 | 결정 |
|---|---|
| TITLE 순서 | **앱 기존 규칙 유지** — `{Brand} Single Iron / {Model} / #7 Iron / [Women] / [Lefty] / {Flex}` (Flex 항상 맨 뒤, 로프트 미표기) |
| 웨지 번호 입력 | Single Iron에서 PW/AW/SW/GW/LW/#10/#11 입력 시 **Wedge로 자동 전환** |
| 기존 저장 데이터 | **저장 데이터(localStorage)까지 일괄 변환** (원본 백업 후) |
| 매칭 데이터 Etc | **Single Iron 기본값**, 예외만 수정 |
| 모델명이 비는 행 | 삭제 (자동완성에 무용) |

## Phase 1 — 매칭 데이터 업그레이드

1. `data/00 matching data.xlsx` (시트 `final`) Etc 238행 재분류
   - 기본 → `Single Iron`
   - 예외 → `Full Set`: Callaway EDGE, Cobra Fly XL / FLY-Z XL, Nicklaus Stix, STRATA S, Tour Edge LADY EDGE, Wilson PROFILE SGI / PROSTAFF / TIANA
   - 예외 → `Wedge`: Mizuno AW(Gap) / `Hybrid`: NICKENT 3DX Hybrid
   - 브랜드 수정: `Wedge`(P790 Forged(2021)) → TaylorMade, `Callaway Single` → Callaway, `Nickaus` → Nicklaus
2. 모델명 정리: 번호(`#7`)·`Single Iron`·오타 `Single iorn` 제거, 브랜드 중복 제거(`Nike VAPOR` → `VAPOR`). 정리 후 모델명이 비는 행 삭제
3. `build_match_tree.py`: TYPE 정규화에 `single iron`/`single iorn` 추가, 품질 경고(Etc 잔존·모델명 번호 포함) 추가
4. `data/incoming/README.txt`에 허용 TYPE 목록 명시
5. JSON 2종 재생성 → 검증 → 로컬 반영 (push 보류)

## Phase 2 — 앱 로직

1. `rules.js`에 `RULES.types` 단일 소스 → 촬영/편집/수정모달 3곳 참조
2. `normalizeIronNumber()`(`7`/`7I`/`I7`/`７Ｉ` → `#7`), `isWedgeNumber()`(PW/AW/SW/GW/LW/#10/#11, 단독 P/A/S/G; 단독 L 제외)
3. Single Iron 번호 선택(#3~#9 + 직접입력), 기존 `dl-single-iron` 제거
4. TITLE `… / #7 Iron / …` (로프트 미표기), SPEC `{shaft} shaft, {flex-full}, #7 Single Iron, {deg} degrees, {gender}'s {hand}-handed`
5. 웨지 자동 전환 + Wedge 선택지에 `PW`, `#10(PW)`, `#11(AW)` 추가 (#10/#11 로프트는 SPEC에만)
6. AI: 타입 목록에 Single Iron, `club_number` 필드 추가, `typeNormalize`에 single/utility/driving iron 추가
7. Quick Entry: Single Iron 선택 시 Single Iron + Iron Set 후보 합산

## Phase 3 — 저장 데이터 일괄 변환

- 앱 첫 실행 시 1회(`golf_migration_v23` 플래그), 변환 전 `golf_entries_bak_v22`로 원본 백업
- 대상: `type==='Etc'` + TITLE/SPEC에 `Single Iron`·`Single iorn`·`#숫자`
  - 일반 번호 → Single Iron (TITLE `Etc`→`Single Iron`, `#7 Single Iron`→`#7 Iron`, SPEC 번호 정규화)
  - PW/AW/SW 표기 → Wedge
  - 그 외 Etc 유지
- 기기별(폰마다) 첫 실행 시 각각 수행, 변환 건수 토스트 표시

## Phase 4 — 문서·검증·배포

- 문서: CLAUDE.md (TYPE 목록, TITLE 규칙, v23 이력), docs/data_analysis.md
- 검증: #7 Men R / Women L 생략 / Lefty / 로프트 입력해도 TITLE 미표기 / PW→Wedge 전환 /
  AI `iron` 응답 / Quick Entry(Single Iron·Full Set) / 저장 데이터 변환·백업
- 배포: Windows 측 `push.bat` (sw.js CACHE_VERSION 자동 갱신)
- 작업 방식: G: 드라이브는 device_bash 마운트 불가 → stage → 클라우드 수정 → 검증 → commit_files.
  대형 파일(index.html)은 저장 후 줄 수·내용 read-back 검증 (과거 마운트 절단 사고 재발 방지)

## 진행 기록

- 2026-11-27 계획 확정, Phase 1 착수
- 2026-11-27 **Phase 1 완료** (로컬 반영, push 보류)
  - 마스터 7,120 → **7,109행** (모델명 없는 단품 11행 삭제: NEX `#7 Single Iron` 5, TaylorMade 4, XXIO 2)
  - Etc 238행 → Single Iron 202 / Full Set 23 / Wedge 1 / Hybrid 1 / 삭제 11 → **Etc 0행**
  - 모델명 정리 18행(`RBLADEZ #7 Single Iron`→`RBLADEZ`, `FUSION Single iorn #4`→`FUSION`, `Nike VAPOR`→`VAPOR` 등),
    브랜드 수정: `Wedge`→TaylorMade, `Callaway Single`→Callaway, `Nickaus`→Nicklaus(타 타입 2행 포함 전체 5행)
  - 행 단위 변경 내역: `docs/single-iron_matching-data_changes_20261127.csv`
  - 변경 전 마스터 백업: `data/backup/00 matching data_20261127_pre-v23.xlsx` (git 미추적 폴더)
  - `match_tree.json` TYPE 8종(Driver/Wood/Hybrid/Iron Set/**Single Iron**/Wedge/Putter/**Full Set**) — Single Iron 24브랜드·88모델
  - 빌드 재현성 확인: 변경 전 마스터로 재빌드 시 기존 JSON과 바이트 단위 일치 → 이번 JSON 차이는 데이터 변경분만
  - `build_match_tree.py`: TYPE 정규화(single iron/single iorn/full set) + `quality_check()` 경고
    (허용 외 TYPE / Etc 잔존 / 아이언 계열 모델명의 `#번호`·`Single Iron`. 퍼터 `WHITE HOT #5` 등은 정상 모델명이라 제외)
  - `data/incoming/README.txt`·`_template.xlsx`(드롭다운·작성요령·예시)에 허용 TYPE 반영
  - ⚠ 주의: 이 JSON만 먼저 배포하면 현재 앱(v22)의 직접입력 `Etc` 후보가 사라짐 → Phase 2·3과 함께 배포
- 2026-11-27 **Phase 2 완료** (로컬 반영, push 보류)
  - `rules.js`: `RULES.types`(단일 소스) / `singleIronNumbers`(#1~#9) / `wedgeNumbers`(PW·AW·GW·SW·LW·#10(PW)·#11(AW)),
    `typeNormalize`에 single/utility/driving iron·full set·etc 추가, `normalizeIronNumber()` / `isWedgeNumber()`
  - `index.html`
    - 타입 select 3곳 → `fillTypeSelects()`(DOMContentLoaded) / 수정모달 `RULES.types`.
      ⚠ 인라인 스크립트는 `defer`가 무시되어 rules.js보다 **먼저** 실행됨 → RULES 참조는 반드시 함수 안이나 DOMContentLoaded에서
    - Single Iron 번호 select(#1~#9, 계획의 "#3~#9+직접입력"을 #1~#9 선택으로 단순화) + "Wedge로 전환" 그룹
    - `promoteToWedge()`: 웨지 번호 선택/AI 응답 시 Type→Wedge, **flex 유지**(정제 규칙과 동일)
    - Type 변경 UI를 `applyTypeUI()`로 분리(이벤트·웨지전환 공용)
    - TITLE `… / #7 Iron / …`(번호 없어도 로프트 미표기), SPEC `…, {flex}, #7 Single Iron, {deg} degrees, …`
    - Wedge `#10(PW)`/`#11(AW)`는 TITLE에 로프트 미표기(SPEC에만)
    - `populateEditForm()`: AI `club_number` 반영
    - 수정모달: 목록에 없는 옛 타입(Shaft 등)은 맨 앞에 보존 — 기존엔 첫 옵션(Driver)으로 저장되던 잠재 버그
    - 구 `dl-single-iron` datalist 및 `Etc` 분기 제거
  - `ai.js`: club_type 선택지에 Single Iron(유틸/드라이빙 아이언 포함 설명), `club_number` 필드, Single Iron/Wedge 사전선택 시 번호 판독 힌트
  - `match.js`: `MATCH_TYPE_FALLBACK = {'Single Iron': ['Iron Set']}` — 본 타입 후보 먼저, Iron Set 후보를 뒤에(브랜드/모델/샤프트 3차)
  - 검증: 헤드리스 Chrome 21케이스 PASS (#7 Men S / Women L·Lefty / 로프트만 입력 / PW→Wedge(flex 유지) / #10(PW) /
    AI `single iron`+`7I` / AI `P`→Wedge / 사전선택 우선 / AI `iron`→Iron Set 유지 / Hybrid·Driver·Iron Set 회귀 /
    Quick Entry Single Iron 88+Iron Set 보조 / Full Set 후보 / 샤프트 폴백 / 수정모달), JS 오류 0건
- 2026-11-27 **Phase 3 완료** (로컬 반영, push 보류)
  - `rules.js` `migrateEntryV23(e)` 순수 함수 — 원본 불변, 대상 아니면 null
    - 대상: `type==='Etc'` + TITLE/SPEC/MODEL에 `Single Iron`·`Single iorn`·`#숫자`
    - 번호 탐색 순서: TITLE 3번째 이후 세그먼트 → MODEL 세그먼트 → SPEC → model 필드
    - 옛 TITLE은 "도수 있으면 도수, 없으면 번호"였음 → 도수 세그먼트(`30.0`)를 번호 토큰으로 교체(Single Iron은 로프트 미표기),
      Wedge는 `PW(46.0)`, `#10(PW)`는 로프트 없이
    - SPEC: `#7 Single Iron` / Wedge는 `PW` (뒤의 `46.0 degrees` 유지), 번호 없는 `, Single Iron`은 제거
    - model 필드의 번호·단품 표기 제거 (자동완성 학습 오염 방지)
    - ⚠ 재발 방지: TITLE 세그먼트에서 웨지 판정은 **두 글자(PW/AW/SW/GW/LW)만**. 단독 `S`/`A`는 flex 세그먼트라
      처음 구현 때 `S` flex가 SW로 오인되는 버그가 있었음(단위 테스트로 발견·수정)
    - 비대상(그대로 Etc): 액세서리, `#`·`Single Iron` 표기 없이 맨숫자만 입력한 항목(`PING Etc / G425 / 7 / R`) — 필요 시 수정 모달에서 수동 변경
  - `index.html` `runMigrationV23()` (DOMContentLoaded, 기기별 1회)
    - 원본을 `golf_entries_bak_v22`에 백업 → 변환 → `golf_migration_v23` 플래그(건수 기록) → 토스트
    - 백업 실패(용량 부족) 시 변환하지 않고 플래그도 남기지 않음 → 다음 실행 때 재시도
    - 콘솔 `restoreEntriesV22()`로 복원(복원 후 재변환 안 함)
  - 검증: 변환 단위 13케이스 + 브라우저 14케이스(변환/비대상/백업/플래그/재실행 방지/목록/복원/빈 저장소/CSV) +
    용량 부족 1케이스 + Phase 2 회귀 21케이스 모두 PASS, JS 오류 0건
  - ⚠ 작업 중 사고: 수정 직후 commit 한 계획 문서가 **직전 버전으로 써짐** → read-back 대조로 발견, 재커밋 복구.
    교훈(CLAUDE.md "작업 도구 주의 2026-11-27"에 기록): 수정 후 몇 초 대기 후 commit, read-back 생략 금지
- 2026-11-27 **Phase 4 문서 완료**
  - CLAUDE.md: TYPE 목록·TITLE/SPEC 예시(Single Iron·Wedge), 현재 상태 v23, v23 변경 이력, 작업 도구 주의(2026-11-27), 회귀 방지 메모 5건
  - AGENTS.md: 사용자 결정으로 **삭제**(2026-11-27) — 저장소에 올리지 않음. 프로젝트 지침 문서는 CLAUDE.md 하나만 유지
  - docs/data_analysis.md: §3 v23 TYPE 체계·마스터 집계, §7-2 Single Iron 정규화·코드 위치
  - 남은 일: Windows `push.bat` 으로 v23 배포 → 폰 PWA 완전 종료 후 재실행 → 변환 토스트 확인
