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

/**
 * Compresses a PDF page or pasted screenshot for lightweight cloud storage in Firestore (`lesson_page_images`):
 * - Resizes horizontal width to <= `maxWidth` (default 1000px)
 * - Encodes to WebP (with JPEG fallback) at ~0.72 quality (~50–120 KB per page)
 * - Auto-steps down quality if a dense diagram exceeds `maxChars` (~240 KB) so every doc stays well under 350 KB / 1 MB.
 */
export function compressImageDataUrlForCloud(
  dataUrl,
  { maxWidth = 1000, quality = 0.72, maxChars = 240000 } = {}
) {
  return new Promise((resolve) => {
    if (!dataUrl || typeof dataUrl !== 'string' || typeof document === 'undefined') {
      resolve(dataUrl || '');
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const renderAt = (capW, q) => {
          let { width, height } = img;
          if (width > capW) {
            const ratio = capW / width;
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          const jpeg = canvas.toDataURL('image/jpeg', q);
          try {
            const webp = canvas.toDataURL('image/webp', q);
            if (webp.startsWith('data:image/webp') && webp.length < jpeg.length) {
              return webp;
            }
          } catch {
            // fallback to jpeg
          }
          return jpeg;
        };

        let out = renderAt(maxWidth, quality);
        if (out.length > maxChars) {
          out = renderAt(Math.min(860, maxWidth), Math.min(0.6, quality));
        }
        if (out.length > maxChars) {
          out = renderAt(720, 0.5);
        }
        resolve(out);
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

    const pageText = await extractPageTextLines(pdfDoc, pageNum);
    if (pageText) {
      extractedTexts.push(`[PDF tr. ${pageNum}]\n${pageText}`);
    }
  }

  return {
    images: renderedImages,
    pageNumbers: sorted,
    pdfStartPage: sorted[0] || 1,
    pdfEndPage: sorted[sorted.length - 1] || sorted[0] || 1,
    extractedText: extractedTexts.join('\n\n'),
  };
}

/**
 * Deterministically slices a single page's text into `totalParts` non-overlapping sequential chunks
 * (cutting cleanly on paragraph/line boundaries) when a 1-page unit is divided into Phần 1/N..N/N.
 */
export function sliceTextForSubPart(fullText, partIndex = 1, totalParts = 1) {
  const clean = String(fullText || '').trim();
  const partsCount = Math.max(1, Math.round(Number(totalParts) || 1));
  const idx = Math.max(1, Math.min(partsCount, Math.round(Number(partIndex) || 1)));
  if (!clean || partsCount <= 1 || clean.length < 360) return clean;

  const paragraphs = clean
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const units =
    paragraphs.length >= partsCount
      ? paragraphs
      : clean
          .split(/\n+/)
          .map((l) => l.trim())
          .filter(Boolean);

  if (units.length < partsCount) return clean;

  // Partition units proportionally by character length so each part gets a balanced, non-overlapping slice
  const totalChars = units.reduce((sum, u) => sum + u.length, 0);
  const targetStart = ((idx - 1) * totalChars) / partsCount;
  const targetEnd = (idx * totalChars) / partsCount;

  const selected = [];
  let cursor = 0;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const mid = cursor + u.length / 2;
    cursor += u.length;
    if (
      (idx === 1 && mid <= targetEnd) ||
      (idx === partsCount && mid > targetStart) ||
      (mid > targetStart && mid <= targetEnd)
    ) {
      selected.push(u);
    }
  }
  if (selected.length === 0) {
    const from = Math.floor(((idx - 1) * units.length) / partsCount);
    const to = Math.max(from + 1, Math.floor((idx * units.length) / partsCount));
    return units.slice(from, to).join('\n\n');
  }
  return selected.join('\n\n');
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
 * Extracts plausible printed book page numbers from the top 2 / bottom 2 lines of a physical PDF page.
 */
function extractPrintedPageCandidates(pageText, pdfPage, totalPages) {
  if (!pageText) return [];
  const lines = pageText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const edgeLines = [
    ...lines.slice(0, 2),
    ...(lines.length > 2 ? lines.slice(-2) : []),
  ];

  const candidates = new Set();
  const addCandidate = (rawNum) => {
    const n = Number(rawNum);
    if (!Number.isInteger(n)) return;
    if (n < 1 || n > Math.max(totalPages + 15, 500)) return;
    // Ignore years like 1998, 2024 and implausible huge offsets
    if (n >= 1900 && n <= 2100) return;
    const offset = pdfPage - n;
    if (offset >= -6 && offset <= 45) {
      candidates.add(n);
    }
  };

  for (const line of edgeLines) {
    // 1. Standalone page number line: "12", "- 12 -", "— 12 —"
    const standalone = line.match(/^(?:[-–—|•·]\s*)?(\d{1,3})(?:\s*[-–—|•·])?$/);
    if (standalone) {
      addCandidate(standalone[1]);
      continue;
    }

    // 2. Explicit "Page 12" / "Trang 12" / "p. 12"
    const explicit = line.match(/\b(?:page|trang|p\.)\s*(\d{1,3})\b/i);
    if (explicit) {
      addCandidate(explicit[1]);
    }

    // 3. Running header/footer with number at left or right edge: "12   Test 1" or "Listening   12"
    // Skip lines like "Section 1", "Test 1", "Part 1", "Unit 1", "Passage 1" where trailing digit is a section number
    const leftEdge = line.match(/^(\d{1,3})\s+[A-Za-zÀ-ỹ]/);
    if (leftEdge && line.length <= 75) {
      addCandidate(leftEdge[1]);
    }
    const rightEdge = line.match(/[A-Za-zÀ-ỹ]\s+(\d{1,3})$/);
    if (
      rightEdge &&
      line.length <= 75 &&
      !/\b(test|section|part|unit|passage|task|chapter|lesson|dossier|le[cç]on|module|exercise|question)\s+\d{1,3}$/i.test(
        line
      )
    ) {
      addCandidate(rightEdge[1]);
    }
  }

  return Array.from(candidates);
}

function looksLikeTocPage(pageText, pdfPage) {
  if (!pageText || pdfPage > 14) return false;
  const lower = pageText.toLowerCase();
  if (/\b(contents|table of contents|mục lục|sommaire|目录)\b/i.test(lower)) {
    return true;
  }
  // Dense lines ending in numbers (typical TOC entries)
  const lines = pageText.split('\n').map((l) => l.trim()).filter(Boolean);
  const trailingNumLines = lines.filter((l) => /[A-Za-zÀ-ỹ].*\s+\d{1,3}\s*$/.test(l)).length;
  return lines.length >= 6 && trailingNumLines >= 5;
}

/**
 * Estimates `pageOffset = pdfPageIndex - printedBookPage` by scanning the first 25–35 pages
 * for printed page numbers (strongly favoring monotonic consecutive runs) and cross-checking
 * TOC entries against actual body pages.
 */
export function detectPdfPageOffset(pageTextMap, totalPages) {
  const maxScan = Math.min(totalPages, 35);
  const pageCandidates = new Map();

  for (let p = 1; p <= maxScan; p++) {
    const txt = pageTextMap.get(p) || '';
    if (!txt) continue;
    const cands = extractPrintedPageCandidates(txt, p, totalPages);
    if (cands.length > 0) {
      pageCandidates.set(p, cands);
    }
  }

  const scores = new Map(); // offset -> score
  const samples = new Map(); // offset -> [{ pdfPage, bookPage }]

  for (let p = 1; p <= maxScan; p++) {
    const cands = pageCandidates.get(p) || [];
    for (const bookPage of cands) {
      const offset = p - bookPage;
      let weight = 1;
      // Big boost when consecutive physical pages have consecutive printed page numbers!
      const prevCands = pageCandidates.get(p - 1) || [];
      const nextCands = pageCandidates.get(p + 1) || [];
      if (prevCands.includes(bookPage - 1)) weight += 3;
      if (nextCands.includes(bookPage + 1)) weight += 3;
      // Extra boost if p+2 also continues the exact sequence
      const next2Cands = pageCandidates.get(p + 2) || [];
      if (next2Cands.includes(bookPage + 2)) weight += 2;

      scores.set(offset, (scores.get(offset) || 0) + weight);
      if (!samples.has(offset)) samples.set(offset, []);
      if (samples.get(offset).length < 6) {
        samples.get(offset).push({ pdfPage: p, bookPage });
      }
    }
  }

  // Secondary cross-check: match TOC lines ("Test 1 ... 12", "Unit 1 ... 6") against real body headings
  const tocText = [];
  for (let p = 1; p <= Math.min(10, totalPages); p++) {
    const txt = pageTextMap.get(p) || '';
    if (txt && looksLikeTocPage(txt, p)) {
      tocText.push(txt);
    }
  }
  if (tocText.length > 0) {
    const anchorRegex =
      /\b((?:practice\s+)?test\s*[1-4]|unit\s*[1-3]|module\s*[1-3]|dossier\s*[1-3]|introduction)\b[^\n]{0,40}?(\d{1,3})\s*$/gim;
    const joinedToc = tocText.join('\n');
    let m;
    while ((m = anchorRegex.exec(joinedToc)) !== null) {
      const headingPhrase = m[1].toLowerCase().replace(/\s+/g, ' ').trim();
      const printedNum = Number(m[2]);
      if (!Number.isInteger(printedNum) || printedNum < 1 || printedNum > totalPages) continue;

      // Search body pages (after TOC) for this exact heading phrase near the top of a page
      for (let p = Math.max(printedNum - 2, 4); p <= Math.min(totalPages, printedNum + 30); p++) {
        const txt = pageTextMap.get(p) || '';
        if (!txt || looksLikeTocPage(txt, p)) continue;
        const topRegion = txt.slice(0, 450).toLowerCase().replace(/\s+/g, ' ');
        if (topRegion.includes(headingPhrase)) {
          const offset = p - printedNum;
          if (offset >= -4 && offset <= 40) {
            scores.set(offset, (scores.get(offset) || 0) + 4);
            if (!samples.has(offset)) samples.set(offset, []);
            samples.get(offset).push({ pdfPage: p, bookPage: printedNum, anchor: headingPhrase });
          }
          break;
        }
      }
    }
  }

  let bestOffset = 0;
  let bestScore = 0;
  for (const [offset, score] of scores.entries()) {
    if (score > bestScore || (score === bestScore && offset > 0 && bestOffset <= 0)) {
      bestScore = score;
      bestOffset = offset;
    }
  }

  // Require at least a clear signal (>= 4 points) before applying a non-zero offset
  if (bestScore < 4) {
    return {
      pageOffset: 0,
      confidence: 0,
      sampleMatches: [],
    };
  }

  return {
    pageOffset: bestOffset,
    confidence: bestScore,
    sampleMatches: (samples.get(bestOffset) || []).slice(0, 5),
  };
}

function normalizeMatchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitleMatchSignals(unitTitle, lessonType = '') {
  const norm = normalizeMatchText(unitTitle);
  const testNum = norm.match(/\b(?:practice\s*)?test\s*(\d+)\b/)?.[1] || null;
  const unitNum = norm.match(/\b(?:unit|chapter|module|dossier|lesson|lecon)\s*(\d+)\b/)?.[1] || null;
  const sectionNum = norm.match(/\b(?:section|part)\s*(\d+)\b/)?.[1] || null;
  const passageNum = norm.match(/\b(?:reading\s*)?passage\s*(\d+)\b/)?.[1] || null;

  const skillKeywords = [];
  if (lessonType === 'listening' || /\b(listening|nghe|ecoute|comprehension orale)\b/.test(norm)) {
    skillKeywords.push('listening');
  }
  if (lessonType === 'reading' || /\b(reading|doc|comprehension ecrite)\b/.test(norm)) {
    skillKeywords.push('reading');
  }
  if (lessonType === 'writing' || /\b(writing|viet|production ecrite)\b/.test(norm)) {
    skillKeywords.push('writing');
  }
  if (lessonType === 'speaking' || /\b(speaking|noi)\b/.test(norm)) {
    skillKeywords.push('speaking');
  }
  if (lessonType === 'intro' || /\b(introduction|overview|how to use)\b/.test(norm)) {
    skillKeywords.push('introduction');
  }
  if (lessonType === 'answer_key' || /\b(answer key|tapescript|transcript|corriges)\b/.test(norm)) {
    skillKeywords.push('answer key', 'tapescript');
  }

  const stopWords = new Set([
    'phan',
    'bai',
    'hoc',
    'ngay',
    'test',
    'practice',
    'section',
    'part',
    'unit',
    'passage',
    'the',
    'and',
    'for',
    'with',
    'from',
    'trang',
  ]);
  const distinctiveWords = norm
    .split(' ')
    .filter((w) => w.length >= 4 && !stopWords.has(w) && !/^\d+$/.test(w))
    .slice(0, 6);

  return {
    norm,
    testNum,
    unitNum,
    sectionNum,
    passageNum,
    skillKeywords,
    distinctiveWords,
  };
}

function scorePageForUnit(pageText, pdfPage, signals, { allowToc = false } = {}) {
  if (!pageText) return -1;
  if (!allowToc && looksLikeTocPage(pageText, pdfPage)) return -10;

  const fullNorm = normalizeMatchText(pageText);
  const topNorm = normalizeMatchText(pageText.slice(0, 600));
  let score = 0;

  // Test number match (e.g. "Test 1" / "Practice Test 1")
  if (signals.testNum) {
    const testRe = new RegExp(`\\btest\\s*${signals.testNum}\\b`);
    if (testRe.test(topNorm)) score += 6;
    else if (testRe.test(fullNorm)) score += 3;
    else {
      // Penalize if the page header clearly belongs to a DIFFERENT test number!
      const otherTest = topNorm.match(/\btest\s*(\d+)\b/);
      if (otherTest && otherTest[1] !== signals.testNum) score -= 6;
    }
  }

  // Unit / Chapter number match
  if (signals.unitNum) {
    const unitRe = new RegExp(`\\b(?:unit|chapter|module|dossier|lesson|lecon)\\s*${signals.unitNum}\\b`);
    if (unitRe.test(topNorm)) score += 6;
    else if (unitRe.test(fullNorm)) score += 3;
  }

  // Section / Part number match
  if (signals.sectionNum) {
    const secRe = new RegExp(`\\b(?:section|part)\\s*${signals.sectionNum}\\b`);
    if (secRe.test(topNorm)) score += 6;
    else if (secRe.test(fullNorm)) score += 4;
  }

  // Reading Passage number match
  if (signals.passageNum) {
    const pasRe = new RegExp(`\\b(?:reading\\s*)?passage\\s*${signals.passageNum}\\b`);
    if (pasRe.test(topNorm)) score += 6;
    else if (pasRe.test(fullNorm)) score += 4;
  }

  // Skill keyword match (listening / reading / writing / speaking / introduction)
  for (const kw of signals.skillKeywords) {
    if (topNorm.includes(kw)) score += 4;
    else if (fullNorm.includes(kw)) score += 2;
  }

  // Penalize mismatch: looking for Listening/Reading/Writing but page is Introduction/Contents
  if (
    (signals.skillKeywords.includes('listening') ||
      signals.skillKeywords.includes('reading') ||
      signals.skillKeywords.includes('writing')) &&
    /\b(introduction|contents|about this book|how to use)\b/.test(topNorm) &&
    !topNorm.includes('section 1') &&
    !topNorm.includes('questions 1')
  ) {
    score -= 8;
  }

  // Distinctive content words
  for (const w of signals.distinctiveWords) {
    if (topNorm.includes(w)) score += 2;
    else if (fullNorm.includes(w)) score += 1;
  }

  return score;
}

/**
 * Deterministically verifies and corrects every AI-generated unit's physical PDF page range
 * (`pdf_start_page`, `pdf_end_page`) against the real extracted text of each PDF page,
 * preserving printed reference pages (`book_start_page`, `book_end_page`).
 */
export function verifyAndCorrectUnitsPdfPages(
  units = [],
  pageTextMap = null,
  { totalPages = 1, pageOffset = 0 } = {}
) {
  if (!Array.isArray(units) || units.length === 0) return [];
  const safeTotal = Math.max(1, Number(totalPages) || 1);
  const safeOffset = Number.isFinite(Number(pageOffset)) ? Math.round(Number(pageOffset)) : 0;
  const hasMap = pageTextMap instanceof Map && pageTextMap.size > 0;

  let prevPdfStart = 1;

  return units.map((rawUnit) => {
    const rawPdfStart = Math.max(
      1,
      Math.min(safeTotal, Math.round(Number(rawUnit.pdf_start_page ?? rawUnit.start_page) || 1))
    );
    const rawPdfEnd = Math.max(
      rawPdfStart,
      Math.min(safeTotal, Math.round(Number(rawUnit.pdf_end_page ?? rawUnit.end_page) || rawPdfStart))
    );
    const span = Math.max(0, rawPdfEnd - rawPdfStart);

    const rawBookStart =
      rawUnit.book_start_page != null
        ? Math.max(1, Math.round(Number(rawUnit.book_start_page) || 1))
        : Math.max(1, rawPdfStart - safeOffset);
    const rawBookEnd =
      rawUnit.book_end_page != null
        ? Math.max(rawBookStart, Math.round(Number(rawUnit.book_end_page) || rawBookStart))
        : Math.max(rawBookStart, rawPdfEnd - safeOffset);

    let chosenPdfStart = rawPdfStart;
    const signals = extractTitleMatchSignals(rawUnit.unit_title, rawUnit.lesson_type);
    const isIntroUnit = signals.skillKeywords.includes('introduction');

    if (hasMap && !isIntroUnit) {
      const currentScore = scorePageForUnit(
        pageTextMap.get(chosenPdfStart) || '',
        chosenPdfStart,
        signals
      );

      // 1. Check if AI returned unshifted printed page (e.g. pdf_start === book_start while offset !== 0)
      if (safeOffset !== 0) {
        const shiftedCandidate = Math.max(1, Math.min(safeTotal, rawBookStart + safeOffset));
        if (shiftedCandidate !== chosenPdfStart) {
          const shiftedScore = scorePageForUnit(
            pageTextMap.get(shiftedCandidate) || '',
            shiftedCandidate,
            signals
          );
          if (shiftedScore > currentScore + 1 || (currentScore <= 0 && shiftedScore >= 2)) {
            chosenPdfStart = shiftedCandidate;
          }
        }
      }

      // 2. Verify heading match at chosenPdfStart; if weak/mismatched, search nearby window for the exact page
      const verifiedScore = scorePageForUnit(
        pageTextMap.get(chosenPdfStart) || '',
        chosenPdfStart,
        signals
      );
      const needsSearch =
        verifiedScore < 4 &&
        (Boolean(signals.testNum) ||
          Boolean(signals.unitNum) ||
          Boolean(signals.sectionNum) ||
          Boolean(signals.passageNum) ||
          signals.skillKeywords.length > 0);

      if (needsSearch) {
        const minSearch = Math.max(1, Math.min(chosenPdfStart, prevPdfStart) - 2);
        const maxSearch = Math.min(safeTotal, Math.max(chosenPdfStart, rawBookStart + safeOffset) + 18);
        let bestPage = chosenPdfStart;
        let bestScore = verifiedScore;

        for (let p = minSearch; p <= maxSearch; p++) {
          const s = scorePageForUnit(pageTextMap.get(p) || '', p, signals);
          // Prefer closer page on tie, and require clear improvement (>= 4 and at least +2 over current)
          if (s > bestScore) {
            bestScore = s;
            bestPage = p;
          }
        }

        if (bestScore >= 4 && bestScore >= verifiedScore + 2) {
          chosenPdfStart = bestPage;
        }
      }
    }

    const finalPdfStart = Math.max(1, Math.min(safeTotal, chosenPdfStart));
    const finalPdfEnd = Math.max(finalPdfStart, Math.min(safeTotal, finalPdfStart + span));
    const finalBookStart =
      rawUnit.book_start_page != null && Math.abs(finalPdfStart - rawBookStart - safeOffset) <= 2
        ? rawBookStart
        : Math.max(1, finalPdfStart - safeOffset);
    const finalBookEnd = Math.max(finalBookStart, finalBookStart + (finalPdfEnd - finalPdfStart));

    prevPdfStart = Math.max(prevPdfStart, finalPdfStart);

    return {
      ...rawUnit,
      start_page: finalPdfStart,
      end_page: finalPdfEnd,
      pdf_start_page: finalPdfStart,
      pdf_end_page: finalPdfEnd,
      book_start_page: finalBookStart,
      book_end_page: finalBookEnd,
    };
  });
}

/**
 * Inspects Table of Contents, embedded PDF bookmarks, first 25–35 pages for automatic `pageOffset`
 * calculation (`pdfPageIndex - printedBookPage`), and page headings across the entire book for accurate AI splitting.
 */
export async function extractPdfTocAndHeaders(pdfDoc) {
  const numPages = pdfDoc.numPages;

  // 1. Check native PDF outline/bookmarks if available (already physical 1-based PDF pages!)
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
            `${prefix}- ${item.title}${pageNum ? ` (PDF tr. ${pageNum})` : ''}`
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

  // 2. Read text of all pages up to 240 pages (fast with pdfjs text layer!) to compute exact pageOffset & verify every unit
  const pageTextMap = new Map();
  const fullScanLimit = Math.min(numPages, 240);
  for (let p = 1; p <= fullScanLimit; p++) {
    const text = await extractPageTextLines(pdfDoc, p);
    if (text) {
      pageTextMap.set(p, text);
    }
  }

  // 3. Automatically calculate `pageOffset = pdfPageIndex - printedBookPage`
  const offsetResult = detectPdfPageOffset(pageTextMap, numPages);
  const { pageOffset, confidence: pageOffsetConfidence, sampleMatches: pageOffsetSamples } =
    offsetResult;

  // 4. First 10 pages for Table of Contents / Introduction
  const firstPagesLimit = Math.min(10, numPages);
  const tocChunks = [];
  for (let p = 1; p <= firstPagesLimit; p++) {
    const text = pageTextMap.get(p) || '';
    if (text) {
      tocChunks.push(`[PDF tr. ${p}]\n${text.slice(0, 900)}`);
    }
  }

  // 5. Build rich physical-page heading index (prioritizing structural heading pages like Test/Section/Unit/Listening/Reading!)
  const headingPriorityRegex =
    /\b((?:practice\s+)?test\s*\d+|section\s*[1-4]|part\s*[1-4]|reading\s+passage\s*\d+|listening|writing\s+task|speaking|unit\s*\d+|chapter\s*\d+|dossier\s*\d+|answer\s+key|tapescript)\b/i;

  const headerChunks = [];
  const addedPages = new Set();
  const pushHeader = (p) => {
    if (addedPages.has(p)) return;
    const text = pageTextMap.get(p) || '';
    if (!text) return;
    addedPages.add(p);
    const headingSnippet = text.split('\n').slice(0, 3).join(' | ').slice(0, 150);
    const approxBook = p - pageOffset;
    const bookLabel = approxBook >= 1 ? ` / sách in ~tr.${approxBook}` : '';
    headerChunks.push(`PDF tr. ${p}${bookLabel}: ${headingSnippet}`);
  };

  // First pass: capture ALL structural heading pages across the book (up to 70 entries)
  for (let p = firstPagesLimit + 1; p <= fullScanLimit && headerChunks.length < 70; p++) {
    const text = pageTextMap.get(p) || '';
    if (!text) continue;
    const topSlice = text.slice(0, 260);
    if (headingPriorityRegex.test(topSlice)) {
      pushHeader(p);
    }
  }

  // Second pass: ensure evenly spaced coverage if fewer than 40 headings were captured
  if (numPages > firstPagesLimit && headerChunks.length < 40) {
    const remaining = numPages - firstPagesLimit;
    const step = remaining <= 35 ? 1 : Math.ceil(remaining / 35);
    for (let p = firstPagesLimit + 1; p <= numPages; p += step) {
      if (!pageTextMap.has(p)) {
        const text = await extractPageTextLines(pdfDoc, p);
        if (text) pageTextMap.set(p, text);
      }
      pushHeader(p);
    }
  }

  headerChunks.sort((a, b) => {
    const pa = Number(a.match(/PDF tr\.\s*(\d+)/)?.[1] || 0);
    const pb = Number(b.match(/PDF tr\.\s*(\d+)/)?.[1] || 0);
    return pa - pb;
  });

  const tocText = [
    outlineLines.length > 0 ? `=== MỤC LỤC BOOKMARK CỦA FILE PDF (TRANG PDF VẬT LÝ) ===\n${outlineLines.join('\n')}` : '',
    tocChunks.length > 0 ? `=== NỘI DUNG 10 TRANG PDF ĐẦU TIÊN ===\n${tocChunks.join('\n\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const pageHeadersText = headerChunks.join('\n');

  // 6. If PDF is scanned (very little selectable text in first 10 pages), render 3 likely TOC pages as images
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
    pageOffset,
    pageOffsetConfidence,
    pageOffsetSamples,
    pageTextMap,
  };
}

/**
 * Extracts a specific physical PDF page range [startPage..endPage] for lazy-loading a roadmap day's exercise.
 * Returns exact 1-based physical `pageNumbers` matching `images` 1-to-1 so UI displays real PDF page numbers.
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
      extractedTexts.push(`[PDF tr. ${p}]\n${txt}`);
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
    pdfStartPage: safeStart,
    pdfEndPage: safeEnd,
    pageNumbers: pagesToRender,
    allPageNumbers: pageNumbers,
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
    const startP = Math.max(1, Math.min(numPages, Number(s.pdfStartPage ?? s.startPage) || 1));
    const endP = Math.max(startP, Math.min(numPages, Number(s.pdfEndPage ?? s.endPage) || startP));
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
    const startPage = Math.max(1, Math.min(numPages, Number(s.pdfStartPage ?? s.startPage) || 1));
    const endPage = Math.max(startPage, Math.min(numPages, Number(s.pdfEndPage ?? s.endPage) || startPage));

    const parts = [];
    for (let p = startPage; p <= endPage; p++) {
      const txt = pageTextMap.get(p);
      if (txt) {
        parts.push(`[PDF tr. ${p}]\n${txt}`);
      }
    }
    let rawText = parts.join('\n\n').slice(0, 120000);
    if (startPage === endPage && Number(s.totalParts) > 1 && Number(s.partIndex) >= 1) {
      rawText = sliceTextForSubPart(rawText, s.partIndex, s.totalParts);
    }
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

