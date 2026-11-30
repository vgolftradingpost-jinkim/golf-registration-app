/* ================================================================
   export.js — CSV / XLSX 출력
   의존: app.js의 STATE, toast, escHtml(미사용), csvCell 자체 포함
        rules.js의 normalizeTitleTags (TITLE flex 표기 규칙 단일 소스)
   외부: SheetJS (window.XLSX, CDN 또는 폴백)
   v12 (2026-05-30) 모듈 분리
   v21 (2026-08-22) Export 시 TITLE flex 표기 정규화 추가
   ================================================================ */

/* 출력용 TITLE — 현재 표기 규칙(Women+L 생략 / A→A(Senior))으로 교정.
   구 규칙으로 저장된 항목·수기 편집분도 내보내기 시점에 맞춰진다.
   저장 데이터(STATE.entries)는 변경하지 않는다. */
function exportTitle(e) {
  return (typeof normalizeTitleTags === 'function')
    ? normalizeTitleTags(e.title, e.gender)
    : e.title;
}

/* CSV 셀 값을 안전하게 이스케이프: 따옴표 처리 + 수식 인젝션 방어 */
function csvCell(val) {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r\n]/.test(s) ? "'" + s : s;
  return safe.includes('"') || safe.includes(',') || safe.includes('\n')
    ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function exportCSV() {
  if (STATE.entries.length === 0) { toast('No data to export', true); return; }
  const headers = ['NO','TYPE','TITLE','SPEC','PRICE','COST'];
  const rows = STATE.entries.map(e => [
    csvCell(e.no),
    csvCell(e.type),
    csvCell(exportTitle(e)),
    csvCell(e.spec),
    csvCell(e.price),
    csvCell(e.cost)
  ]);
  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const dateStr = new Date().toISOString().slice(0,10).replace(/-/g,'');
  a.download = `golf_clubs_${dateStr}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('CSV exported!');
}

/* ================================================================
   EXPORT XLSX (SheetJS) — CDN 로드 실패 시 CSV로 자동 폴백
   사용자 글로벌 규칙: 데이터 셀 배경색 무색(배경 없음) 유지
   ================================================================ */
function exportXLSX() {
  if (STATE.entries.length === 0) { toast('No data to export', true); return; }

  if (typeof XLSX === 'undefined') {
    toast('xlsx 라이브러리 로드 실패 — CSV로 내보냅니다.', true);
    exportCSV();
    return;
  }

  const headers = ['NO','TYPE','BRAND','MODEL','TITLE','SPEC','PRICE','COST','GENDER','HANDED','GRIP','DATE'];
  const aoa = [headers];
  STATE.entries.forEach(e => {
    aoa.push([
      e.no, e.type, e.brand, e.model, exportTitle(e), e.spec,
      e.price || 0, e.cost || 0,
      e.gender, e.handed, e.grip,
      e.timestamp ? e.timestamp.slice(0,10) : ''
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  ws['!cols'] = [
    {wch:10},{wch:9},{wch:14},{wch:18},{wch:38},{wch:48},
    {wch:8},{wch:8},{wch:7},{wch:7},{wch:9},{wch:11}
  ];

  // 데이터 셀 배경 무색 강제
  const range = XLSX.utils.decode_range(ws['!ref']);
  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      if (!ws[addr]) continue;
      ws[addr].s = Object.assign({}, ws[addr].s, {
        fill: { patternType: 'none' }
      });
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'data');
  const dateStr = new Date().toISOString().slice(0,10).replace(/-/g,'');
  XLSX.writeFile(wb, `golf_clubs_${dateStr}.xlsx`);
  toast('XLSX exported!');
}

/* ================================================================
   (v28) DB 신규 후보함 내보내기 — data/incoming 양식(시트 'final', TYPE/BRAND/MODEL/SHAFT)
   아직 안 내보낸 행만, 조합당 1행(빈도 부풀림 방지). 내보낸 행은 exported 날짜로 표시.
   PC: 파일을 data/incoming/ 에 두고 → py build_match_tree.py --dry-run → py build_match_tree.py → push.bat
   ================================================================ */
function exportNewDb() {
  const list = (typeof newDbPrune === 'function') ? newDbPrune() : [];
  const todo = list.filter(r => !r.exported);
  if (!todo.length) { toast(list.length ? '새로 내보낼 항목이 없습니다 (모두 내보냄)' : 'DB 신규 후보가 없습니다', true); return; }
  const aoa = [['TYPE', 'BRAND', 'MODEL', 'SHAFT']].concat(todo.map(r => [r.type, r.brand, r.model, r.shaft || '']));
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  let ok = false;
  if (typeof XLSX !== 'undefined') {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 12 }, { wch: 16 }, { wch: 26 }, { wch: 32 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'final');
    XLSX.writeFile(wb, `db_new_${stamp}.xlsx`);
    ok = true;
  } else {                                            // SheetJS 로드 실패 → CSV (build_match_tree.py 가 CSV 도 읽음)
    const csv = aoa.map(r => r.map(csvCell).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a'); a.href = url; a.download = `db_new_${stamp}.csv`; a.click();
    URL.revokeObjectURL(url);
    ok = true;
  }
  if (ok) {
    const day = d.toISOString().slice(0, 10);
    todo.forEach(r => { r.exported = day; });
    newDbWrite(list);
    if (typeof renderNewDbBox === 'function') renderNewDbBox();
    toast(`DB 신규 후보 ${todo.length}건 내보냄 → PC data/incoming 에 넣으세요`);
  }
}
