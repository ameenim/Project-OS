'use strict';
// Excel and PDF files. Excel is written with SheetJS (the same library the platform uses); PDF is the print view of
// the window, so it looks exactly like the screen's print preview.
const XLSX = require('xlsx');

function xlsx(sheets) {
  const wb = XLSX.utils.book_new();
  for (const s of (sheets || []).slice(0, 10)) {
    const ws = XLSX.utils.aoa_to_sheet((s.rows || []).map((r) => r.map((c) => (c == null ? '' : c))));
    if (Array.isArray(s.cols)) ws['!cols'] = s.cols.map((w) => ({ wch: Number(w) || 12 }));
    ws['!freeze'] = { xSplit: 0, ySplit: 1 };
    XLSX.utils.book_append_sheet(wb, ws, String(s.name || 'Sheet').replace(/[[\]*?/\\:]/g, ' ').slice(0, 31));
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

async function pdf(win, o) {
  return win.webContents.printToPDF({
    landscape: o.landscape !== false, printBackground: true, pageSize: ['A4', 'A3', 'Letter', 'Legal'].includes(o.pageSize) ? o.pageSize : 'A3',
    margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#666;font-family:Segoe UI">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
  });
}

module.exports = { xlsx, pdf };
