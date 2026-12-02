/**
 * Smart Saved-Word Matching & SRS Tier Styling Engine for Thamie Study
 *
 * Matching rules:
 * 1. Longest saved term / phrase first (e.g. "revised version" always matches before "version").
 * 2. Case-insensitive matching.
 * 3. Strict word boundaries for Latin scripts (Unicode-aware \p{L}\p{N}_ so English \b & accented French work cleanly).
 * 4. Basic English inflections (-s, -es, -ed, -ing, plus -e -> -ed/-ing, consonant+y -> -ies/-ied, CVC doubling)
 *    for terms >= 3 chars so real reading passages match naturally without false positives.
 */

const CJK_RE = /[\u4e00-\u9fff]/;
const LATIN_WORD_RE = /^[a-zA-ZÀ-ÿ'-]+$/;
const VOWEL_RE = /[aeiouAEIOU]/;

export function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resolves visual SRS tier for a saved flashcard:
 * - 'mastered': status === 'mastered' || srsLevel >= 2
 * - 'reviewing': status !== 'mastered' && srsLevel >= 1
 * - 'new': status !== 'mastered' && srsLevel <= 0 (new or recently forgotten)
 */
export function getFlashcardSrsTier(card) {
  if (!card || typeof card !== 'object') return 'new';
  const lvl = Number(card.srsLevel) || 0;
  if (card.status === 'mastered' || lvl >= 2) return 'mastered';
  if (lvl >= 1) return 'reviewing';
  return 'new';
}

export function getSrsHighlightClassName(tier) {
  const base = 'rounded px-1 cursor-pointer transition-colors inline';
  if (tier === 'mastered') {
    return `${base} bg-emerald-500/15 text-emerald-950 hover:bg-emerald-500/25 border-b-2 border-dotted border-emerald-600/75 dark:bg-emerald-500/20 dark:text-emerald-100 dark:hover:bg-emerald-500/30 dark:border-emerald-400/60`;
  }
  if (tier === 'reviewing') {
    return `${base} bg-amber-400/20 text-amber-950 hover:bg-amber-400/30 border-b-2 border-solid border-amber-500 dark:bg-amber-400/20 dark:text-amber-100 dark:hover:bg-amber-400/30 dark:border-amber-400/80`;
  }
  return `${base} bg-rose-500/15 text-rose-950 hover:bg-rose-500/25 border-b-2 border-dashed border-rose-500 dark:bg-rose-500/20 dark:text-rose-100 dark:hover:bg-rose-500/30 dark:border-rose-400`;
}

export function getSrsTierMeta(tier) {
  if (tier === 'mastered') {
    return {
      label: 'Đã thuộc lòng',
      badgeClass:
        'bg-emerald-100/90 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/35',
    };
  }
  if (tier === 'reviewing') {
    return {
      label: 'Đang ôn tập',
      badgeClass:
        'bg-amber-100/90 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/35',
    };
  }
  return {
    label: 'Mới / Cần ôn',
    badgeClass:
      'bg-rose-100/90 text-rose-700 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/40',
  };
}

/**
 * Builds a regex fragment for a single Latin word allowing basic inflections (-s, -es, -ed, -ing)
 * when word length >= 3, while staying anchored inside strict word boundaries.
 */
function buildInflectedLatinTokenPattern(rawWord) {
  const word = String(rawWord || '').trim();
  const esc = escapeRegExp(word);
  if (word.length < 3 || !LATIN_WORD_RE.test(word)) {
    return esc;
  }

  const lower = word.toLowerCase();
  const variants = new Set([`${esc}(?:s|es|ed|ing)?`]);

  // Silent-e verb/noun stem: revise -> revises / revised / revising
  if (lower.endsWith('e') && !lower.endsWith('ee') && word.length >= 4) {
    const stem = escapeRegExp(word.slice(0, -1));
    variants.add(`${stem}(?:es|ed|ing)`);
  }

  // Consonant + y stem: study -> studies / studied / studying
  if (lower.endsWith('y') && word.length >= 4 && !VOWEL_RE.test(lower[lower.length - 2])) {
    const stem = escapeRegExp(word.slice(0, -1));
    variants.add(`${stem}(?:ies|ied|ying)`);
  }

  // Short CVC final consonant doubling: stop -> stopped / stopping, plan -> planned / planning
  if (
    word.length >= 3 &&
    word.length <= 8 &&
    /^[a-z]+$/i.test(word) &&
    !VOWEL_RE.test(lower[lower.length - 1]) &&
    !/[wxy]$/i.test(lower) &&
    VOWEL_RE.test(lower[lower.length - 2]) &&
    !VOWEL_RE.test(lower[lower.length - 3])
  ) {
    const lastChar = escapeRegExp(word[word.length - 1]);
    variants.add(`${esc}${lastChar}(?:ed|ing)`);
  }

  return variants.size === 1 ? Array.from(variants)[0] : `(?:${Array.from(variants).join('|')})`;
}

/**
 * Builds a complete regex pattern for a single word or multi-word phrase.
 */
function buildTermPattern(term) {
  const normalized = String(term || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!normalized) return null;

  // Chinese / CJK terms: direct match (no space-based word boundary in CJK sentences)
  if (CJK_RE.test(normalized)) {
    return escapeRegExp(normalized);
  }

  const words = normalized.split(' ').filter(Boolean);
  if (words.length === 0) return null;

  let core;
  if (words.length === 1) {
    core = buildInflectedLatinTokenPattern(words[0]);
  } else {
    // Allow flexible whitespace between phrase tokens and basic inflection on the final word
    // (e.g. "revised version" also matches "revised versions")
    const head = words.slice(0, -1).map(escapeRegExp);
    const tail = buildInflectedLatinTokenPattern(words[words.length - 1]);
    core = [...head, tail].join('\\s+');
  }

  // Unicode-safe word boundary (equivalent to \b for English, plus full support for French accents)
  return `(?<![\\p{L}\\p{N}_])${core}(?![\\p{L}\\p{N}_])`;
}

/**
 * Compiles all saved flashcards into a single longest-first RegExp + card resolver.
 * Memoize the result on the flashcards array in SavedVocabProvider for O(1) reuse across renders.
 */
export function compileSavedWordMatcher(flashcards = []) {
  if (!Array.isArray(flashcards) || flashcards.length === 0) {
    return { regex: null, entries: [], resolveCard: () => null };
  }

  // Deduplicate by normalized lowercase term while preserving cards with richest data
  const deduped = new Map();
  for (const card of flashcards) {
    if (!card || typeof card !== 'object') continue;
    const rawTerm = String(card.word || card.term || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (!rawTerm) continue;
    // Skip 1-character Latin terms to avoid noisy highlights; allow 1-char CJK kanji/hanzi
    if (!CJK_RE.test(rawTerm) && rawTerm.length < 2) continue;
    if (rawTerm.length > 80) continue;

    const key = rawTerm.toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, { term: rawTerm, key, card });
    }
  }

  if (deduped.size === 0) {
    return { regex: null, entries: [], resolveCard: () => null };
  }

  // Sort strictly by term length DESCENDING so multi-word phrases match before single words
  const sorted = Array.from(deduped.values())
    .sort((a, b) => b.term.length - a.term.length)
    .slice(0, 350);

  const entries = [];
  const patterns = [];

  for (const item of sorted) {
    const pat = buildTermPattern(item.term);
    if (!pat) continue;
    try {
      const entryRegex = new RegExp(`^(?:${pat})$`, 'iu');
      entries.push({
        term: item.term,
        key: item.key,
        card: item.card,
        tier: getFlashcardSrsTier(item.card),
        testRegex: entryRegex,
      });
      patterns.push(pat);
    } catch {
      // skip malformed regex edge case safely
    }
  }

  if (patterns.length === 0) {
    return { regex: null, entries: [], resolveCard: () => null };
  }

  let combinedRegex = null;
  try {
    combinedRegex = new RegExp(`(${patterns.join('|')})`, 'giu');
  } catch {
    return { regex: null, entries: [], resolveCard: () => null };
  }

  const exactMap = new Map(entries.map((e) => [e.key, e]));

  const resolveEntry = (matchedText) => {
    const clean = String(matchedText || '')
      .trim()
      .replace(/\s+/g, ' ');
    const exact = exactMap.get(clean.toLowerCase());
    if (exact) return exact;
    // Entries are already sorted longest-first -> first matching entry is the most specific match
    for (const entry of entries) {
      if (entry.testRegex.test(clean)) return entry;
    }
    return null;
  };

  return {
    regex: combinedRegex,
    entries,
    resolveEntry,
    resolveCard: (matchedText) => resolveEntry(matchedText)?.card || null,
  };
}

/**
 * Splits a plain string into alternating text & matched saved-word segments.
 */
export function segmentTextWithSavedWords(text, compiledMatcher) {
  const str = typeof text === 'string' ? text : String(text ?? '');
  if (!str || !compiledMatcher?.regex) {
    return str ? [{ type: 'text', value: str }] : [];
  }

  const regex = new RegExp(compiledMatcher.regex.source, compiledMatcher.regex.flags);
  const segments = [];
  let lastIndex = 0;
  let match;
  let guard = 0;

  while ((match = regex.exec(str)) !== null && guard < 400) {
    guard++;
    const matchedText = match[0];
    if (!matchedText) {
      regex.lastIndex += 1;
      continue;
    }

    const start = match.index;
    if (start > lastIndex) {
      segments.push({ type: 'text', value: str.slice(lastIndex, start) });
    }

    const resolved = compiledMatcher.resolveEntry(matchedText);
    if (resolved) {
      segments.push({
        type: 'match',
        value: matchedText,
        card: resolved.card,
        tier: resolved.tier,
      });
    } else {
      segments.push({ type: 'text', value: matchedText });
    }

    lastIndex = start + matchedText.length;
  }

  if (lastIndex < str.length) {
    segments.push({ type: 'text', value: str.slice(lastIndex) });
  }

  return segments;
}
