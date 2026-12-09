// Deterministic Content-Hash Worksheet Cache (0 AI Tokens on Re-open / Re-upload!)
// Stores compact parsed worksheet JSON locally (localStorage) + synced to Firestore `users/{uid}/worksheetCache/{hash}`.

const LOCAL_CACHE_KEY = 'mavis_ai_worksheet_cache_v1';
const MAX_LOCAL_CACHE_ITEMS = 25;

/**
 * Fast, deterministic FNV-1a 64-bit-like hex hash for text/images payload (works offline & synchronously).
 */
export function computeWorksheetContentHash({
  images = [],
  textContent = '',
  answerKeyImages = [],
  answerKeyText = '',
  sourcePreview = null,
}) {
  const parts = [];
  const cleanText = String(textContent || '').replace(/\s+/g, ' ').trim();
  if (cleanText) {
    parts.push(`txt:${cleanText.length}:${cleanText.slice(0, 600)}:${cleanText.slice(-300)}`);
  }
  if (Array.isArray(images) && images.length > 0) {
    images.forEach((img, idx) => {
      const s = String(img || '');
      parts.push(`img${idx}:${s.length}:${s.slice(0, 120)}:${s.slice(Math.floor(s.length / 2), Math.floor(s.length / 2) + 80)}:${s.slice(-120)}`);
    });
  }
  const cleanAk = String(answerKeyText || '').replace(/\s+/g, ' ').trim();
  if (cleanAk) parts.push(`ak:${cleanAk.length}:${cleanAk.slice(0, 200)}`);
  if (Array.isArray(answerKeyImages) && answerKeyImages.length > 0) {
    parts.push(`akimg:${answerKeyImages.length}:${String(answerKeyImages[0] || '').slice(-100)}`);
  }
  if (sourcePreview?.fileName) {
    parts.push(`fn:${sourcePreview.fileName}`);
  }
  if (Array.isArray(sourcePreview?.pageNumbers) && sourcePreview.pageNumbers.length > 0) {
    parts.push(`pages:${sourcePreview.pageNumbers.join(',')}`);
  } else if (sourcePreview?.pdfStartPage != null) {
    parts.push(`pages:${sourcePreview.pdfStartPage}-${sourcePreview.pdfEndPage ?? sourcePreview.pdfStartPage}`);
  }
  if (parts.length === 0) return '';

  const joined = parts.join('|');
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < joined.length; i++) {
    const ch = joined.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `ws_${hex1}${hex2}`;
}

function readLocalCacheMap() {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getLocalCachedWorksheet(contentHash) {
  if (!contentHash) return null;
  const map = readLocalCacheMap();
  const entry = map[contentHash];
  if (!entry || !entry.worksheet) return null;
  return entry.worksheet;
}

export function saveLocalCachedWorksheet(contentHash, worksheet) {
  if (!contentHash || !worksheet) return;
  try {
    const map = readLocalCacheMap();
    map[contentHash] = {
      worksheet,
      cachedAt: new Date().toISOString(),
    };
    // Evict oldest entries if exceeding cap
    const keys = Object.keys(map);
    if (keys.length > MAX_LOCAL_CACHE_ITEMS) {
      keys
        .sort((a, b) => Date.parse(map[a]?.cachedAt || 0) - Date.parse(map[b]?.cachedAt || 0))
        .slice(0, keys.length - MAX_LOCAL_CACHE_ITEMS)
        .forEach((k) => delete map[k]);
    }
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}
