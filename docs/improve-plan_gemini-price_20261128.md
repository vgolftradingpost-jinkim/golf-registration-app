# 개선 계획 — VGT Price → Gemini 앱으로 시세 질문 넘기기 (v26, 2026-11-28)

## 배경
- Edit 화면의 **VGT Price** 는 v22부터 무료 CORS 프록시 3개(cors.sh / corsproxy / allorigins)를 거쳐 golftradingpost.ca 검색 결과를 보여 줬으나, 2026-11-28 세 프록시가 모두 실패해 조회 불능.
  - 화면 오류: `조회 실패 (cors.sh:Failed to fetch / corsproxy:HTTP 401 / allorigins:Failed to fetch)`
- 사용자는 Gemini 유료 앱에서 시세 스킬을 사용 중. 앱에 "중고시세", "중고가격" 같은 단어를 넣으면 스킬이 자동 적용되어 캐나다(CAD) 시세 표를 돌려줌.

## 결정 (사용자)
- VGT Price 를 누르면 **Gemini 앱으로 넘기는 단순 방식**으로 간다.
- V-GOLF 링크 불필요, eBay 링크 삭제.
- 버튼 이름 **"VGT Price" 유지**.

## 검토했으나 채택하지 않은 안
| 안 | 내용 | 보류 사유 |
|---|---|---|
| Claude API + 웹검색 | 앱 안에서 시세 표 자동 생성, PRICE 자동 입력 | 건당 약 $0.05~0.15, 구현 범위 큼 |
| Gemini API + Google 검색 grounding | 구독 크레딧($10/월)으로 API 사용 | 결제 계정 연결·API 키 설정 필요 |
| Shopify Storefront API | 프록시 없이 VGT 매물 조회 | V-GOLF 링크 불필요로 결정 |

## 동작
1. VGT Price 클릭 → `TITLE` + 줄바꿈 + `SPEC` + 줄바꿈 + `중고시세` 를 클립보드에 복사
2. 토스트 "복사됨 — Gemini에 길게 눌러 붙여넣으세요"
3. 안드로이드: intent 로 Gemini 앱(`com.google.android.apps.bard`) 실행 / 그 외: gemini.google.com 새 탭
4. Gemini 에 붙여넣기 → 스킬이 시세 응답
5. 앱으로 돌아오면 PRICE 칸으로 스크롤·포커스 → 가격 수동 입력

## 변경 파일
- `app/index.html` — `openGeminiPrice()` 등 추가, VGT 조회·프록시·eBay·패널·CSS 삭제
- `app/sw.js` — 캐시 우회 목록에서 프록시·golftradingpost 제거
- `CLAUDE.md` — v26 변경·회귀 방지 메모

## 폰 실기 확인 항목 (배포 후)
- [ ] VGT Price → Gemini **앱**이 열리는지 (웹으로 열리면 알려 주기)
- [ ] Gemini 입력창을 길게 눌러 붙여넣기 → TITLE/SPEC/중고시세 3줄이 들어가는지
- [ ] 스킬이 자동 적용되는지
- [ ] 등록 앱으로 돌아왔을 때 PRICE 칸으로 이동하는지
- [ ] TITLE 이 비어 있을 때 오류 토스트가 뜨는지

## 위험·주의
- Gemini 앱에 질문을 미리 채워 여는 공식 URL 은 없음 → 복사·붙여넣기 방식.
- intent 에 fallback URL 을 넣으면 미설치 시 PWA 페이지가 이동해 폼이 사라짐 → 넣지 않음.
- 클립보드 API 는 HTTPS 에서만 동작(라이브 URL 사용).
