// Premium PDF Export Helper using an isolated print iframe.
// Preserves full Unicode typography (Vietnamese diacritics, English IPA, Chinese Hanzi + Pinyin, French accents)
// with zero external font-encoding issues and never gets blocked by popup blockers.

function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(text) {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

function triggerPrintHtml(htmlContent, documentTitle = 'Thamie Study Export') {
  if (typeof document === 'undefined') return false;

  const existing = document.getElementById('thamie-pdf-print-frame');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'thamie-pdf-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentWindow?.document;
  if (!frameDoc) {
    iframe.remove();
    return false;
  }

  frameDoc.open();
  frameDoc.write(htmlContent);
  frameDoc.close();

  const prevTitle = document.title;
  const runPrint = () => {
    try {
      document.title = documentTitle;
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        document.title = prevTitle;
        iframe.remove();
      }, 1200);
    }
  };

  setTimeout(runPrint, 280);
  return true;
}

const BASE_PRINT_STYLES = `
  @page { size: A4; margin: 15mm 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Nunito', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    color: #2B211E;
    line-height: 1.55;
    font-size: 13px;
    background: #FFFFFF;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    border-bottom: 2px solid #D98292;
    padding-bottom: 10px;
    margin-bottom: 18px;
  }
  .brand {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #B85C6E;
  }
  .title {
    font-size: 20px;
    font-weight: 800;
    margin: 3px 0 0;
    color: #2B211E;
  }
  .meta {
    font-size: 11px;
    color: #6B5A55;
    text-align: right;
  }
  .section {
    margin-bottom: 18px;
    page-break-inside: avoid;
  }
  .section-title {
    font-size: 14px;
    font-weight: 800;
    color: #8C3D4E;
    background: #FDF2F4;
    border-left: 3.5px solid #D98292;
    padding: 6px 10px;
    border-radius: 6px;
    margin: 0 0 8px;
  }
  .instruction {
    font-size: 12px;
    color: #5C4B46;
    font-style: italic;
    margin: 0 0 8px;
  }
  .passage {
    background: #FAF8F7;
    border: 1px solid #E8DCD8;
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 10px;
    white-space: pre-wrap;
  }
  .word-bank {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 8px 0 10px;
  }
  .word-pill {
    display: inline-block;
    border: 1px solid #D98292;
    background: #FFF7F9;
    color: #7D3342;
    border-radius: 999px;
    padding: 2px 9px;
    font-size: 12px;
    font-weight: 700;
  }
  .item {
    margin-bottom: 10px;
    padding-bottom: 8px;
    border-bottom: 1px dashed #EAE0DC;
    page-break-inside: avoid;
  }
  .q-text {
    font-weight: 700;
    margin-bottom: 4px;
  }
  .options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px 12px;
    margin: 4px 0 6px 12px;
    font-size: 12.5px;
  }
  .answer-box {
    margin-top: 4px;
    padding: 6px 9px;
    background: #F2FBF6;
    border-left: 3px solid #2E9E6B;
    border-radius: 4px;
    font-size: 12px;
  }
  .answer-label {
    font-weight: 800;
    color: #1D754D;
  }
  .explain {
    color: #463A36;
    margin-top: 2px;
  }
  table.vocab-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
  }
  table.vocab-table th {
    background: #FDF2F4;
    color: #7D3342;
    font-weight: 800;
    text-align: left;
    padding: 7px 8px;
    border: 1px solid #E9D2D7;
    font-size: 12px;
  }
  table.vocab-table td {
    padding: 7px 8px;
    border: 1px solid #EDE3E0;
    vertical-align: top;
    font-size: 12px;
  }
  .term {
    font-weight: 800;
    font-size: 13px;
    color: #2B211E;
  }
  .phonetic {
    color: #8C3D4E;
    font-size: 11.5px;
  }
  .pos {
    display: inline-block;
    font-size: 10.5px;
    color: #6B5A55;
    background: #F4EFEF;
    border-radius: 4px;
    padding: 1px 5px;
    margin-top: 2px;
  }
  .example {
    color: #4A3E3A;
    margin-top: 3px;
    font-size: 11.5px;
  }
  .footer {
    margin-top: 18px;
    padding-top: 8px;
    border-top: 1px solid #EAE0DC;
    text-align: center;
    font-size: 10.5px;
    color: #8A7A75;
  }
`;

export function exportWorksheetToPdf(documentRecord, { includeAnswers = true } = {}) {
  const ws = documentRecord?.worksheet || documentRecord;
  if (!ws) return false;

  const title = ws.title || documentRecord?.title || 'Đề luyện tập Thamie Study';
  const subject = ws.subject || '';
  const sections = Array.isArray(ws.sections) ? ws.sections : [];
  const today = new Date().toLocaleDateString('vi-VN');

  const sectionsHtml = sections
    .map((sec, sIdx) => {
      const passageHtml = sec.passage
        ? `<div class="passage">${escapeHtml(sec.passage).replace(/\{\{([^}]+)\}\}/g, '<strong>[ ______ ]</strong>')}</div>`
        : '';
      const wordBankHtml =
        Array.isArray(sec.word_bank) && sec.word_bank.length > 0
          ? `<div class="word-bank">${sec.word_bank
              .map((w) => `<span class="word-pill">${escapeHtml(w)}</span>`)
              .join('')}</div>`
          : '';
      const itemsHtml = (Array.isArray(sec.items) ? sec.items : [])
        .map((item, qIdx) => {
          const opts = Array.isArray(item.options) && item.options.length > 0
            ? `<div class="options">${item.options
                .map((opt, oIdx) => `<div><strong>${String.fromCharCode(65 + oIdx)}.</strong> ${escapeHtml(opt)}</div>`)
                .join('')}</div>`
            : '';
          const ansHtml = includeAnswers
            ? `<div class="answer-box">
                 <div><span class="answer-label">Đáp án:</span> ${escapeHtml(item.correct_answer || '—')}</div>
                 ${item.explanation_vi ? `<div class="explain">${formatInlineMarkdown(item.explanation_vi)}</div>` : ''}
               </div>`
            : '';
          return `<div class="item">
            <div class="q-text">${qIdx + 1}. ${escapeHtml(item.question_text || item.item_id || '')}</div>
            ${opts}
            ${ansHtml}
          </div>`;
        })
        .join('');

      return `<div class="section">
        <h2 class="section-title">Phần ${sIdx + 1}: ${escapeHtml(sec.section_title || 'Bài tập')}</h2>
        ${sec.instruction ? `<p class="instruction">${escapeHtml(sec.instruction)}</p>` : ''}
        ${passageHtml}
        ${wordBankHtml}
        ${itemsHtml}
      </div>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — Thamie Study</title>
  <style>${BASE_PRINT_STYLES}</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Thamie Study · Premium PDF Export</div>
      <h1 class="title">${escapeHtml(title)}</h1>
    </div>
    <div class="meta">
      ${subject ? `<div>Môn: ${escapeHtml(subject)}</div>` : ''}
      <div>Ngày xuất: ${escapeHtml(today)}</div>
      <div>${includeAnswers ? 'Kèm đáp án & giải thích' : 'Bản đề trống'}</div>
    </div>
  </div>
  ${sectionsHtml}
  <div class="footer">Xuất từ Thamie Study · Hệ sinh thái học tập thông minh</div>
</body>
</html>`;

  return triggerPrintHtml(html, `${title} - Thamie Study`);
}

export function exportFlashcardsToPdf(cards = [], { title = 'Sổ từ vựng Thamie Study' } = {}) {
  if (!Array.isArray(cards) || cards.length === 0) return false;
  const today = new Date().toLocaleDateString('vi-VN');
  const langLabel = { en: 'EN', zh: 'ZH', fr: 'FR' };

  const rowsHtml = cards
    .map((card, idx) => {
      const langTag = langLabel[card.lang] || 'EN';
      const sino = card.sinoVietnamese
        ? `<div class="phonetic">Hán Việt: ${escapeHtml(card.sinoVietnamese)}</div>`
        : '';
      const ex = card.example
        ? `<div class="example"><strong>VD:</strong> ${escapeHtml(card.example)}${
            card.exampleVi ? `<br/><em>${escapeHtml(card.exampleVi)}</em>` : ''
          }</div>`
        : '';
      return `<tr>
        <td style="text-align:center;width:34px;">${idx + 1}</td>
        <td style="width:27%;">
          <div class="term">${escapeHtml(card.term)} <span class="pos">${langTag}</span></div>
          ${card.phonetic ? `<div class="phonetic">${escapeHtml(card.phonetic)}</div>` : ''}
          ${sino}
          ${card.partOfSpeech ? `<div class="pos">${escapeHtml(card.partOfSpeech)}</div>` : ''}
        </td>
        <td style="width:28%;"><strong>${escapeHtml(card.meaning || '')}</strong>${
          card.explanation ? `<div class="example">${escapeHtml(card.explanation)}</div>` : ''
        }</td>
        <td>${ex}</td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — Thamie Study</title>
  <style>${BASE_PRINT_STYLES}</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Thamie Study · Sổ Từ Vựng Premium PDF</div>
      <h1 class="title">${escapeHtml(title)}</h1>
    </div>
    <div class="meta">
      <div>Tổng số thẻ: ${cards.length} từ</div>
      <div>Ngày xuất: ${escapeHtml(today)}</div>
    </div>
  </div>
  <table class="vocab-table">
    <thead>
      <tr>
        <th>#</th>
        <th>Từ vựng &amp; Phiên âm</th>
        <th>Nghĩa &amp; Ghi chú</th>
        <th>Ví dụ ngữ cảnh</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
  <div class="footer">Xuất từ Thamie Study · Hệ sinh thái học tập thông minh</div>
</body>
</html>`;

  return triggerPrintHtml(html, `${title} - Thamie Study`);
}
