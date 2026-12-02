/**
 * Online Vocabulary Lookup Service:
 * 1. Primary: Free Dictionary API (https://api.dictionaryapi.dev/api/v2/entries/en/<word>)
 *    -> English definitions, real usage examples, phonetics, and synonyms.
 * 2. Automatic Fallback: Wikipedia REST Summary API (EN -> search -> VI)
 *    -> Academic concepts, multi-word phrases, proper nouns, or terms absent from Dictionary API.
 * Includes in-memory caching so repeat clicks resolve in 0ms.
 */

const onlineLookupCache = new Map();
const aiDeepExplainCache = new Map();

function normalizeLookupKey(term) {
  return String(term || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

async function fetchDictionaryApi(term, signal) {
  const clean = String(term || '').trim();
  if (!clean) return null;

  const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean.toLowerCase())}`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;

  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;

  const first = data[0] || {};
  const phoneticObj = Array.isArray(first.phonetics)
    ? first.phonetics.find((p) => p?.text || p?.audio)
    : null;
  const audioUrl =
    (Array.isArray(first.phonetics) && first.phonetics.find((p) => p?.audio)?.audio) || '';

  const meanings = [];
  const synonymsSet = new Set();

  for (const entry of data.slice(0, 2)) {
    for (const m of entry.meanings || []) {
      if (meanings.length >= 3) break;
      const defs = (m.definitions || [])
        .filter((d) => d?.definition)
        .slice(0, 2)
        .map((d) => {
          (d.synonyms || []).forEach((s) => {
            if (s && synonymsSet.size < 10) synonymsSet.add(String(s).trim());
          });
          return {
            definition: String(d.definition).trim(),
            example: d.example ? String(d.example).trim() : '',
          };
        });
      (m.synonyms || []).forEach((s) => {
        if (s && synonymsSet.size < 10) synonymsSet.add(String(s).trim());
      });
      if (defs.length > 0) {
        meanings.push({
          partOfSpeech: String(m.partOfSpeech || '').trim(),
          definitions: defs,
        });
      }
    }
  }

  if (meanings.length === 0) return null;

  return {
    source: 'dictionary',
    word: first.word || clean,
    phonetic: first.phonetic || phoneticObj?.text || '',
    audioUrl,
    meanings,
    synonyms: Array.from(synonymsSet).slice(0, 8),
    sourceUrl:
      (Array.isArray(first.sourceUrls) && first.sourceUrls[0]) ||
      `https://en.wiktionary.org/wiki/${encodeURIComponent(clean.toLowerCase())}`,
  };
}

async function fetchWikipediaSummaryByTitle(lang, title, signal) {
  const slug = String(title || '')
    .trim()
    .replace(/\s+/g, '_');
  if (!slug) return null;

  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;

  const data = await res.json();
  if (!data || !data.extract || data.type === 'https://mediawiki.org/wiki/HyperSwitch/errors/not_found') {
    return null;
  }

  return {
    source: 'wikipedia',
    lang,
    title: data.title || title,
    description: data.description || '',
    extract: String(data.extract || '').trim(),
    url: data.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(slug)}`,
    thumbnail: data.thumbnail?.source || '',
  };
}

async function searchWikipediaTopTitle(lang, query, signal) {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=1&format=json&origin=*`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.query?.search?.[0]?.title || null;
}

async function fetchWikipediaFallback(term, signal) {
  const clean = String(term || '').trim();
  if (!clean) return null;

  // 1. Direct English Wikipedia summary
  const enDirect = await fetchWikipediaSummaryByTitle('en', clean, signal).catch(() => null);
  if (enDirect) return enDirect;

  // 2. English Wikipedia top search hit
  const enTitle = await searchWikipediaTopTitle('en', clean, signal).catch(() => null);
  if (enTitle) {
    const enHit = await fetchWikipediaSummaryByTitle('en', enTitle, signal).catch(() => null);
    if (enHit) return enHit;
  }

  // 3. Vietnamese Wikipedia fallback
  const viDirect = await fetchWikipediaSummaryByTitle('vi', clean, signal).catch(() => null);
  if (viDirect) return viDirect;

  const viTitle = await searchWikipediaTopTitle('vi', clean, signal).catch(() => null);
  if (viTitle) {
    const viHit = await fetchWikipediaSummaryByTitle('vi', viTitle, signal).catch(() => null);
    if (viHit) return viHit;
  }

  return null;
}

/**
 * Looks up a word or phrase via DictionaryAPI (EN), automatically falling back to Wikipedia summary.
 */
export async function lookupWordOnline(rawTerm, { signal } = {}) {
  const clean = String(rawTerm || '').trim();
  if (!clean) {
    return { source: 'none', message: 'Không có từ khóa để tra cứu.' };
  }

  const cacheKey = normalizeLookupKey(clean);
  if (onlineLookupCache.has(cacheKey)) {
    return onlineLookupCache.get(cacheKey);
  }

  let result = null;
  try {
    // 1. Free English Dictionary API (works great for English words & common compounds)
    result = await fetchDictionaryApi(clean, signal);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  // 2. If single/multi-word wasn't found in Dictionary API, try Wikipedia summary fallback
  if (!result) {
    try {
      result = await fetchWikipediaFallback(clean, signal);
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
    }
  }

  const finalResult =
    result || {
      source: 'not_found',
      word: clean,
      message: `Không tìm thấy mục từ "${clean}" trên Dictionary API hoặc Wikipedia. Hãy bấm "Trợ lý Mavis giải thích sâu" để phân tích ngay nhé!`,
    };

  onlineLookupCache.set(cacheKey, finalResult);
  return finalResult;
}

export function getCachedAiDeepExplain(term) {
  return aiDeepExplainCache.get(normalizeLookupKey(term)) || null;
}

export function setCachedAiDeepExplain(term, data) {
  if (!term || !data) return;
  aiDeepExplainCache.set(normalizeLookupKey(term), data);
}
