매칭 DB 반입 폴더 — 월 1회 수작업 갱신
=========================================

자동완성(직접입력의 MODEL / BRAND / SHAFT 후보)이 참조하는 기준 DB를
갱신할 때 쓰는 폴더입니다. 한 달에 한 번 정도 신규 모델/샤프트를
손으로 채워 넣고 반영하면 됩니다.

[가장 쉬운 방법 — 폰 앱의 "DB 신규 후보" 내보내기] (v28, 2026-11-29)
 앱이 저장할 때 메인 DB에 없던 브랜드/모델/샤프트 조합을 자동으로 모아 둡니다.
 (상품 삭제·Clear All·Export 를 해도 지워지지 않음)
 1. 폰 앱 List 화면 맨 아래 "DB 신규 후보" -> [내보내기]
       -> db_new_날짜-시간.xlsx 파일이 받아짐 (이 양식 그대로)
 2. 엑셀로 열어 오타·잘못 들어간 줄을 고치거나 지움
 3. 이 폴더에 넣고 아래 [사용 순서] 3~5 와 동일하게 진행
 4. 반영이 끝나면 폰의 해당 항목은 앱이 자동으로 목록에서 뺍니다
    ※ 내보낸 파일은 한 번만 넣으세요(같은 조합을 다른 파일로 또 넣으면 빈도가 두 번 오릅니다)
    ※ 이 보관함도 폰 안에 저장되므로, 앱 데이터 삭제·폰 교체 전에는 꼭 내보내기

[사용 순서] (손으로 채울 때)
 1. _template.xlsx 를 복사해서 새 이름으로 저장
       예: 2026-09.xlsx
       ※ 파일명이 _ 로 시작하면 빌드가 건너뜁니다.
          _template.xlsx 원본은 그대로 두세요.
 2. final 시트에 신규 데이터를 채웁니다 (TYPE / BRAND / MODEL / SHAFT)
       - TYPE/BRAND/MODEL 필수, SHAFT 는 비워도 됨(퍼터 등)
       - TYPE 허용값 (v23, 2026-11-27):
           Driver / Wood / Hybrid / Iron Set / Single Iron /
           Wedge / Putter / Full Set / Etc
         ※ 단품 아이언은 Etc 가 아니라 Single Iron (Etc 는 액세서리·수수료용)
         ※ 유틸리티/드라이빙 아이언도 Single Iron
         ※ PW / AW / SW / GW / LW 단품은 Wedge
       - MODEL 에는 번호를 넣지 마세요: RBLADEZ #7 Single Iron (X) -> RBLADEZ (O)
         (번호는 앱에서 따로 선택. 빌드 시 위반 행은 경고로 표시됩니다)
       - SHAFT 는 브랜드+모델을 한 칸에: TaylorMade REAX
       - 작성요령 시트에 예시가 있습니다
 3. 그 파일을 이 폴더(data/incoming/)에 두고, 프로젝트 폴더에서:
       py build_match_tree.py --dry-run     <- 먼저 확인 (파일 안 건드림)
       py build_match_tree.py               <- 실제 반영
 4. push.bat 실행
 5. 폰에서 앱 완전 종료 후 재실행 -> 새 후보 수신

[자동 처리되는 것]
 - 마스터(data/00 matching data.xlsx) 백업 -> data/backup/
 - 신규 행을 마스터에 흡수
 - 처리 끝난 파일은 done/ 으로 이동하고 done/_processed.json 에 기록
 -> 같은 파일을 두 번 넣어도 중복 반영되지 않습니다 (내용 해시로 판별)

[파일 형식]
 시트명 final / 헤더 TYPE, BRAND, MODEL, SHAFT
 .csv 도 같은 형식이면 읽습니다 (UTF-8).
