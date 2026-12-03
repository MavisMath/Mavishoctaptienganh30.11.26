// Heavy document parsers (pdfjs-dist & mammoth) are loaded lazily on demand
// so initial landing page bundle stays fast and lightweight!
let pdfjsPromise = null;
let mammothPromise = null;

async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([pdfjsLib, workerMod]) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
      return pdfjsLib;
    });
  }
  return pdfjsPromise;
}

async function getMammoth() {
  if (!mammothPromise) {
    mammothPromise = import('mammoth').then((m) => m.default || m);
  }
  return mammothPromise;
}

export const ACCEPTED_EXTENSIONS = '.jpg,.jpeg,.png,.webp,.pdf,.docx';

export function detectFileCategory(file) {
  if (!file) return 'unsupported';
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();

  if (type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(name)) {
    return 'image';
  }
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    name.endsWith('.docx')
  ) {
    return 'docx';
  }
  return 'unsupported';
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp tin. Vui lòng thử lại.'));
    reader.readAsDataURL(file);
  });
}

export function optimizeImageDataUrl(dataUrl, maxWidth = 1500, quality = 0.82) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width <= maxWidth && height <= maxWidth) {
          resolve(dataUrl);
          return;
        }
        const ratio = Math.min(maxWidth / width, maxWidth / height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function parseImageFile(file) {
  const raw = await fileToDataUrl(file);
  const optimized = await optimizeImageDataUrl(raw);
  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name || `Anh_dan_${new Date().toLocaleTimeString('vi-VN')}.png`,
    dataUrl: optimized,
  };
}

export async function extractClipboardImages(clipboardData) {
  if (!clipboardData) return { images: [], text: '' };

  const items = Array.from(clipboardData.items || []);
  const imageFiles = [];

  for (const item of items) {
    if (item.type && item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) imageFiles.push(file);
    }
  }

  if (imageFiles.length > 0) {
    const parsedImages = [];
    for (const file of imageFiles) {
      parsedImages.push(await parseImageFile(file));
    }
    return { images: parsedImages, text: '' };
  }

  const text = clipboardData.getData('text/plain') || '';
  return { images: [], text };
}

export async function extractDocxText(file) {
  try {
    const [arrayBuffer, mammoth] = await Promise.all([file.arrayBuffer(), getMammoth()]);
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = (result.value || '').replace(/\r\n/g, '\n').trim();
    if (!text) {
      throw new Error('File Word này không chứa văn bản đọc được (có thể chỉ chứa hình ảnh).');
    }
    return {
      fileName: file.name,
      text,
    };
  } catch (err) {
    throw new Error(
      err?.message || 'Không thể đọc file .docx này. Hãy kiểm tra lại định dạng Word (.docx) nhé!'
    );
  }
}

export async function loadPdfDocument(fileOrBlob, fallbackName = 'Sach.pdf') {
  try {
    const [arrayBuffer, pdfjsLib] = await Promise.all([fileOrBlob.arrayBuffer(), getPdfJs()]);
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    return {
      pdfDoc,
      numPages: pdfDoc.numPages,
      fileName: fileOrBlob.name || fallbackName,
    };
  } catch (err) {
    console.error('[fileParser] PDF load error:', err);
    throw new Error(
      'Không thể mở file PDF này. File có thể bị hỏng hoặc được đặt mật khẩu bảo vệ.'
    );
  }
}

export async function renderPdfPageToImage(
  pdfDoc,
  pageNumber,
  scale = 0.45,
  format = 'image/jpeg',
  quality = 0.82
) {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = viewport.width;
  canvas.height = viewport.height;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.toDataURL(format, quality);
}

export async function renderPdfThumbnails(pdfDoc, maxPages = 24) {
  const total = Math.min(pdfDoc.numPages, maxPages);
  const thumbnails = [];
  for (let i = 1; i <= total; i++) {
    const thumbUrl = await renderPdfPageToImage(pdfDoc, i, 0.42, 'image/jpeg', 0.8);
    thumbnails.push({
      pageNumber: i,
      thumbUrl,
    });
  }
  return thumbnails;
}

export async function renderSelectedPdfPages(pdfDoc, pageNumbers = [1]) {
  const sorted = [...pageNumbers].sort((a, b) => a - b);
  const renderedImages = [];
  const extractedTexts = [];

  for (const pageNum of sorted) {
    const highResUrl = await renderPdfPageToImage(pdfDoc, pageNum, 1.65, 'image/jpeg', 0.82);
    renderedImages.push(highResUrl);

    try {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item) => item.str).join(' ').trim();
      if (pageText) {
        extractedTexts.push(`[Trang ${pageNum}]\n${pageText}`);
      }
    } catch {
      // Text layer extraction is optional; visual scan covers scanned PDFs
    }
  }

  return {
    images: renderedImages,
    extractedText: extractedTexts.join('\n\n'),
  };
}

async function extractPageTextLines(pdfDoc, pageNumber) {
  try {
    const page = await pdfDoc.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const raw = textContent.items
      .map((item) => (item.hasEOL ? `${item.str}\n` : `${item.str} `))
      .join('')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{2,}/g, '\n')
      .trim();
    return raw;
  } catch {
    return '';
  }
}

/**
 * Quickly inspects the first 10 pages (Table of Contents), embedded PDF bookmarks,
 * and sampled page headers across a thick PDF book for AI roadmap splitting.
 */
export async function extractPdfTocAndHeaders(pdfDoc) {
  const numPages = pdfDoc.numPages;

  // 1. Check native PDF outline/bookmarks if available
  const outlineLines = [];
  try {
    const outline = await pdfDoc.getOutline();
    if (Array.isArray(outline) && outline.length > 0) {
      const flatten = async (items, depth = 0) => {
        for (const item of items) {
          if (outlineLines.length >= 80) return;
          let pageNum = null;
          try {
            let dest = item.dest;
            if (typeof dest === 'string') {
              dest = await pdfDoc.getDestination(dest);
            }
            if (Array.isArray(dest) && dest[0]) {
              const pageIdx = await pdfDoc.getPageIndex(dest[0]);
              pageNum = pageIdx + 1;
            }
          } catch {
            // ignore unresolved bookmark dest
          }
          const prefix = '  '.repeat(Math.min(depth, 2));
          outlineLines.push(
            `${prefix}- ${item.title}${pageNum ? ` (Trang ${pageNum})` : ''}`
          );
          if (Array.isArray(item.items) && item.items.length > 0) {
            await flatten(item.items, depth + 1);
          }
        }
      };
      await flatten(outline, 0);
    }
  } catch {
    // outline is optional
  }

  // 2. Read text of the first 10 pages (Table of Contents / Introduction)
  const firstPagesLimit = Math.min(10, numPages);
  const tocChunks = [];
  for (let p = 1; p <= firstPagesLimit; p++) {
    const text = await extractPageTextLines(pdfDoc, p);
    if (text) {
      tocChunks.push(`[Trang ${p}]\n${text.slice(0, 900)}`);
    }
  }

  // 3. Scan page headers/headings across the rest of the book (sampled if very thick)
  const headerChunks = [];
  if (numPages > firstPagesLimit) {
    const remaining = numPages - firstPagesLimit;
    const step = remaining <= 35 ? 1 : Math.ceil(remaining / 35);
    for (let p = firstPagesLimit + 1; p <= numPages; p += step) {
      const text = await extractPageTextLines(pdfDoc, p);
      if (text) {
        const headingSnippet = text.split('\n').slice(0, 3).join(' | ').slice(0, 180);
        headerChunks.push(`Trang ${p}: ${headingSnippet}`);
      }
    }
  }

  const tocText = [
    outlineLines.length > 0 ? `=== MỤC LỤC BOOKMARK CỦA FILE PDF ===\n${outlineLines.join('\n')}` : '',
    tocChunks.length > 0 ? `=== NỘI DUNG 10 TRANG ĐẦU ===\n${tocChunks.join('\n\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const pageHeadersText = headerChunks.join('\n');

  // 4. If PDF is scanned (very little selectable text in first 10 pages), render 3 likely TOC pages as images
  const tocImages = [];
  if (tocText.trim().length < 250) {
    const candidatePages =
      numPages >= 4 ? [2, 3, 4] : Array.from({ length: Math.min(3, numPages) }, (_, i) => i + 1);
    for (const p of candidatePages) {
      try {
        const imgUrl = await renderPdfPageToImage(pdfDoc, p, 0.9, 'image/jpeg', 0.72);
        tocImages.push({ pageNumber: p, dataUrl: imgUrl });
      } catch {
        // ignore
      }
    }
  }

  return {
    numPages,
    tocText,
    pageHeadersText,
    tocImages,
  };
}

/**
 * Extracts a specific page range [startPage..endPage] from a PDF for lazy-loading a roadmap day's exercise.
 * Keeps visual payload lightweight for Vercel serverless limits while extracting full text of every page.
 */
export async function extractPdfPageRangeForExercise(pdfDoc, startPage, endPage) {
  const safeStart = Math.max(1, Math.min(pdfDoc.numPages, Number(startPage) || 1));
  const safeEnd = Math.max(safeStart, Math.min(pdfDoc.numPages, Number(endPage) || safeStart));
  const pageNumbers = [];
  for (let p = safeStart; p <= safeEnd; p++) {
    pageNumbers.push(p);
  }

  const extractedTexts = [];
  for (const p of pageNumbers) {
    const txt = await extractPageTextLines(pdfDoc, p);
    if (txt) {
      extractedTexts.push(`[Trang ${p}]\n${txt}`);
    }
  }

  // Render visual pages (cap at 3 pages sent to AI to stay well within Vercel 4.5MB body limit)
  const pagesToRender = pageNumbers.slice(0, 3);
  const scale = pagesToRender.length >= 3 ? 1.35 : 1.55;
  const images = [];
  for (const p of pagesToRender) {
    const imgUrl = await renderPdfPageToImage(pdfDoc, p, scale, 'image/jpeg', 0.78);
    images.push(imgUrl);
  }

  return {
    startPage: safeStart,
    endPage: safeEnd,
    images,
    extractedText: extractedTexts.join('\n\n'),
  };
}

/**
 * Extracts rawText for EVERY session in a PDF roadmap in a single pass (each unique PDF page is read once)
 * so every day's text can be synced to Firestore `users/{uid}/roadmaps/{roadmapId}/dayContents/{dayNumber}`.
 * Also detects compact Answer Key text from the end of the book for cross-device AI RAG verification.
 */
export async function extractAllRoadmapDaysRawText(pdfDoc, sessions = [], onProgress = null) {
  if (!pdfDoc || !Array.isArray(sessions) || sessions.length === 0) {
    return { dayItems: [], nonEmptyDaysCount: 0, totalDaysCount: 0 };
  }

  const numPages = pdfDoc.numPages || 1;
  const neededPages = new Set();

  sessions.forEach((s) => {
    const startP = Math.max(1, Math.min(numPages, Number(s.startPage) || 1));
    const endP = Math.max(startP, Math.min(numPages, Number(s.endPage) || startP));
    for (let p = startP; p <= endP; p++) {
      neededPages.add(p);
    }
  });

  // Also inspect the tail pages (up to last 8 pages) for Answer Key verification on mobile
  const tailStart = Math.max(1, numPages - 7);
  for (let p = tailStart; p <= numPages; p++) {
    neededPages.add(p);
  }

  const sortedPages = Array.from(neededPages).sort((a, b) => a - b);
  const pageTextMap = new Map();
  const totalPagesToRead = sortedPages.length;

  for (let i = 0; i < sortedPages.length; i++) {
    const p = sortedPages[i];
    const txt = await extractPageTextLines(pdfDoc, p);
    if (txt) {
      pageTextMap.set(p, txt);
    }
    if (typeof onProgress === 'function' && (i % 3 === 0 || i === sortedPages.length - 1)) {
      onProgress({
        phase: 'extract',
        completed: i + 1,
        total: totalPagesToRead,
      });
    }
  }

  // Collect compact Answer Key context once if the book contains answer keys near the end
  const answerKeyChunks = [];
  for (let p = tailStart; p <= numPages; p++) {
    const txt = pageTextMap.get(p) || '';
    if (txt && looksLikeAnswerKeyPage(txt)) {
      answerKeyChunks.push(`[Trang đáp án ${p}]\n${txt}`);
    }
  }
  const sharedAnswerKeyContext = answerKeyChunks.join('\n\n').slice(0, 14000);

  let nonEmptyDaysCount = 0;
  const dayItems = sessions.map((s, idx) => {
    const dayNumber = Number(s.sessionIndex) || idx + 1;
    const startPage = Math.max(1, Math.min(numPages, Number(s.startPage) || 1));
    const endPage = Math.max(startPage, Math.min(numPages, Number(s.endPage) || startPage));

    const parts = [];
    for (let p = startPage; p <= endPage; p++) {
      const txt = pageTextMap.get(p);
      if (txt) {
        parts.push(`[Trang ${p}]\n${txt}`);
      }
    }
    const rawText = parts.join('\n\n').slice(0, 120000);
    if (rawText.trim().length > 0) {
      nonEmptyDaysCount += 1;
    }

    return {
      dayNumber,
      startPage,
      endPage,
      unitTitle: String(s.unitTitle || `Ngày ${dayNumber}`).trim(),
      rawText,
      answerKeyContext: sharedAnswerKeyContext,
    };
  });

  return {
    dayItems,
    nonEmptyDaysCount,
    totalDaysCount: dayItems.length,
  };
}

const ANSWER_KEY_REGEX =
  /\b(answer\s*key|answers\s*key|key\s*to\s*exercises?|suggested\s*answers?|model\s*answers?|listening\s*and\s*reading\s*answer|đáp\s*án|lời\s*giải|bảng\s*đáp\s*án|key\s*:)\b/i;

function looksLikeAnswerKeyPage(text) {
  if (!text) return false;
  if (ANSWER_KEY_REGEX.test(text)) return true;
  // Detect dense numbered answer lists like "1. A  2. C  3. true  4. ..."
  const numberedMatches = text.match(/(?:^|\s)(?:[1-9]|[1-4]\d)[.)]\s*[A-Za-zÀ-ỹ0-9'-]{1,22}(?=\s|$)/g);
  return Array.isArray(numberedMatches) && numberedMatches.length >= 8;
}

/**
 * Extracts full RAG context from a PDF (selected pages, surrounding passage pages,
 * full text for small/medium PDFs, and Answer Key pages typically located at the end).
 */
export async function extractFullPdfRagContext(pdfDoc, selectedPages = [1]) {
  const numPages = pdfDoc.numPages;
  const maxPagesToScan = Math.min(numPages, 220);
  const pageTexts = new Map();

  for (let p = 1; p <= maxPagesToScan; p++) {
    const txt = await extractPageTextLines(pdfDoc, p);
    if (txt) {
      pageTexts.set(p, txt);
    }
  }

  const sortedSelected = [...selectedPages].sort((a, b) => a - b);
  const minSel = sortedSelected[0] || 1;
  const maxSel = sortedSelected[sortedSelected.length - 1] || 1;

  // Detect Answer Key pages across the PDF (and always inspect last 10 pages for keys)
  const answerKeyPages = [];
  const tailStart = Math.max(1, maxPagesToScan - 9);
  for (let p = 1; p <= maxPagesToScan; p++) {
    const txt = pageTexts.get(p) || '';
    if (!txt) continue;
    const isSelected = sortedSelected.includes(p);
    if (!isSelected && (looksLikeAnswerKeyPage(txt) || (p >= tailStart && numPages >= 4))) {
      if (looksLikeAnswerKeyPage(txt) || p >= Math.max(1, maxPagesToScan - 5)) {
        answerKeyPages.push(p);
      }
    }
  }

  // Surrounding passage pages around selected questions (e.g., 3 pages before, 2 pages after)
  const neighboringPages = [];
  for (let p = Math.max(1, minSel - 3); p <= Math.min(maxPagesToScan, maxSel + 2); p++) {
    if (!sortedSelected.includes(p) && pageTexts.has(p)) {
      neighboringPages.push(p);
    }
  }

  // If the whole PDF is moderately sized, keep the entire text; otherwise build focused RAG chunks
  const allCombined = Array.from(pageTexts.entries())
    .map(([p, txt]) => `[Trang ${p}]\n${txt}`)
    .join('\n\n');

  const passageContext = neighboringPages
    .map((p) => `[Trang ngữ cảnh/đoạn văn gốc ${p}]\n${pageTexts.get(p)}`)
    .join('\n\n')
    .slice(0, 18000);

  const answerKeyContext = answerKeyPages
    .map((p) => `[Trang đáp án tiềm năng ${p}]\n${pageTexts.get(p)}`)
    .join('\n\n')
    .slice(0, 20000);

  const fullText =
    allCombined.length <= 42000
      ? allCombined
      : [
          ...sortedSelected
            .filter((p) => pageTexts.has(p))
            .map((p) => `[Trang bài tập đã chọn ${p}]\n${pageTexts.get(p)}`),
          passageContext,
          answerKeyContext,
        ]
          .filter(Boolean)
          .join('\n\n')
          .slice(0, 48000);

  return {
    totalPdfPages: numPages,
    selectedPages: sortedSelected,
    neighboringPages,
    detectedAnswerKeyPages: answerKeyPages,
    passageContext,
    answerKeyContext,
    fullText,
  };
}

