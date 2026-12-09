/**
 * Strict 1-to-1 Fill-in-the-Blank Validator & Normalizer
 *
 * Prevents:
 * 1. Misnumbered inline blanks (e.g. [5], [2], [3], [4] instead of [1], [2], [3], [4])
 * 2. Ghost fallback boxes at the bottom (e.g. "1. Fill in the blank with the correct word from the passage.")
 * 3. Mismatched placeholders vs items / hints / answers / Word Bank counts
 */

const GENERIC_FALLBACK_QUESTION_RE =
  /^(?:fill\s+in\s+the\s+blank(?:s)?(?:\s+with\s+the\s+correct\s+word(?:\s+from\s+the\s+passage)?)?|complete\s+the\s+(?:blank|gap|sentence)|điền\s+(?:từ\s+)?(?:thích\s+hợp\s+)?vào\s+chỗ\s+trống|chỗ\s+trống\s*\d*|blank\s*\d*|question\s*\d*)[.:\s]*$/i;

function normalizeTextForCompare(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isGenericBlankPrompt(questionText) {
  const clean = String(questionText || '').trim();
  if (!clean) return true;
  if (GENERIC_FALLBACK_QUESTION_RE.test(clean)) return true;
  // Also catch numbered variants like "1. Fill in the blank..."
  const withoutNum = clean.replace(/^\d+[\.\)\:\-]\s*/, '').trim();
  return !withoutNum || GENERIC_FALLBACK_QUESTION_RE.test(withoutNum);
}

function dedupeWordBank(words = []) {
  const out = [];
  const seen = new Set();
  for (const raw of words || []) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = normalizeTextForCompare(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * Extracts significant context words immediately before and after a placeholder position in the passage
 * so even if Gemini mismatched `{{blank_5}}` vs `item_id: "blank_1"`, we can pair them by sentence context.
 */
function scoreItemAgainstPassageContext(item, passage, matchStart, matchEnd) {
  const ctxEn = normalizeTextForCompare(item?.context_en || '');
  const qText = normalizeTextForCompare(item?.question_text || '');
  const candidate = ctxEn || qText;
  if (!candidate || candidate.length < 8) return 0;

  const before = normalizeTextForCompare(passage.slice(Math.max(0, matchStart - 75), matchStart));
  const after = normalizeTextForCompare(passage.slice(matchEnd, Math.min(passage.length, matchEnd + 75)));
  const windowWords = new Set(
    `${before} ${after}`
      .split(' ')
      .filter((w) => w.length >= 4)
  );
  if (windowWords.size === 0) return 0;

  let hits = 0;
  for (const w of candidate.split(' ')) {
    if (w.length >= 4 && windowWords.has(w)) hits += 1;
  }
  return hits;
}

/**
 * Validates and repairs a single `fill_in_blanks` section so that:
 * - Every `{{...}}` placeholder in `passage_or_content` maps 1-to-1 with an item in `section.items`
 * - Items and placeholders are strictly ordered sequentially 1, 2, 3... matching passage appearance order
 * - Hints (3 tiers), correct_answer, acceptable_variants, explanation_vi, analysis stay attached to the exact blank
 * - Duplicate / ghost orphan items (such as "Fill in the blank with the correct word from the passage.")
 *   never spawn extra fallback inputs at the bottom
 *
 * @param {object} section - A worksheet section object
 * @param {object} options
 * @param {boolean} [options.preserveItemIds=false] - Keep existing item_id strings (for already-saved docs with userAnswers)
 * @param {number} [options.startingBlankIndex=1] - Starting global blank counter when re-indexing IDs
 * @param {string[]} [options.worksheetWordBank=[]] - Parent worksheet-level word bank (for validation)
 * @returns {{ section: object, nextBlankIndex: number }}
 */
export function sanitizeFillInBlanksSection(
  section,
  { preserveItemIds = false, startingBlankIndex = 1, worksheetWordBank = [] } = {}
) {
  if (!section || section.exercise_type !== 'fill_in_blanks') {
    return { section, nextBlankIndex: startingBlankIndex };
  }

  const rawItems = Array.isArray(section.items) ? section.items.filter(Boolean) : [];
  if (rawItems.length === 0) {
    return { section, nextBlankIndex: startingBlankIndex };
  }

  let passage = typeof section.passage_or_content === 'string' ? section.passage_or_content : '';
  const sectionWb = dedupeWordBank(section.word_bank || []);
  const effectiveWb = sectionWb.length > 0 ? sectionWb : dedupeWordBank(worksheetWordBank || []);

  // Case 1: Empty passage -> construct clean inline passage from items (1..N)
  if (!passage.trim()) {
    let counter = startingBlankIndex;
    const builtItems = [];
    const lines = rawItems.map((it, idx) => {
      const nextId = preserveItemIds
        ? String(it.item_id || `blank_${counter++}`).trim()
        : `blank_${counter++}`;
      const marker = `{{${nextId}}}`;
      builtItems.push({ ...it, item_id: nextId });
      const qt = String(it.question_text || '').trim();
      if (!qt || isGenericBlankPrompt(qt)) {
        return `${idx + 1}. ${marker}`;
      }
      if (/\{\{[^}]+\}\}/.test(qt)) {
        return qt.replace(/\{\{[^}]+\}\}/, marker);
      }
      if (/_{2,}|\(\s*\.\.\.\s*\)|\[\s*\]/.test(qt)) {
        return qt.replace(/_{2,}|\(\s*\.\.\.\s*\)|\[\s*\]/, marker);
      }
      return `${idx + 1}. ${qt} ${marker}`;
    });

    return {
      section: {
        ...section,
        passage_or_content: lines.join('\n'),
        word_bank: sectionWb,
        items: builtItems,
      },
      nextBlankIndex: counter,
    };
  }

  // Normalize bare numbered blanks if passage has NO {{...}} placeholders at all (e.g. "___" or "(1) ____")
  if (!/\{\{[^}]+\}\}/.test(passage)) {
    let blankAutoIdx = 0;
    const replaced = passage.replace(/(?:\(\s*\d+\s*\)\s*)?_{3,}|\[\s*\d*\s*\]/g, () => {
      blankAutoIdx += 1;
      const targetItem = rawItems[blankAutoIdx - 1];
      return targetItem ? `{{${targetItem.item_id || `blank_${blankAutoIdx}`}}}` : `{{blank_${blankAutoIdx}}}`;
    });
    if (blankAutoIdx > 0) {
      passage = replaced;
    }
  }

  // Extract all {{...}} placeholders in exact left-to-right appearance order
  const placeholderRegex = /\{\{([^}]+)\}\}/g;
  const occurrences = [];
  let m;
  while ((m = placeholderRegex.exec(passage)) !== null) {
    occurrences.push({
      fullMatch: m[0],
      rawKey: m[1].trim(),
      start: m.index,
      end: m.index + m[0].length,
    });
  }

  // If still no placeholders in passage (rare malformed AI output), append inline blank lines cleanly
  if (occurrences.length === 0) {
    let counter = startingBlankIndex;
    const builtItems = [];
    const extraLines = rawItems.map((it, idx) => {
      const nextId = preserveItemIds
        ? String(it.item_id || `blank_${counter++}`).trim()
        : `blank_${counter++}`;
      const marker = `{{${nextId}}}`;
      builtItems.push({ ...it, item_id: nextId });
      const qt = String(it.question_text || '').trim();
      if (!qt || isGenericBlankPrompt(qt)) return `${idx + 1}. ${marker}`;
      return `${idx + 1}. ${qt} ${marker}`;
    });
    return {
      section: {
        ...section,
        passage_or_content: `${passage.trim()}\n\n${extraLines.join('\n')}`,
        word_bank: sectionWb,
        items: builtItems,
      },
      nextBlankIndex: counter,
    };
  }

  // Build lookup structures for exact 1-to-1 matching
  const usedRawIndices = new Set();
  const matchedEntries = []; // [{ occ, item, rawIdx }]

  const findUnusedIndexByExactId = (rawKey) => {
    const lower = rawKey.toLowerCase();
    for (let i = 0; i < rawItems.length; i++) {
      if (usedRawIndices.has(i)) continue;
      if (String(rawItems[i].item_id || '').trim().toLowerCase() === lower) {
        return i;
      }
    }
    return -1;
  };

  const findUnusedIndexByNumber = (rawKey) => {
    const numMatch = /(\d+)$/.exec(rawKey);
    if (!numMatch) return -1;
    const targetNum = Number(numMatch[1]);
    // 1. Prefer item whose item_id ends with the exact same number (e.g. deep1_blank_5 or blank_5)
    for (let i = 0; i < rawItems.length; i++) {
      if (usedRawIndices.has(i)) continue;
      const itemNumMatch = /(\d+)$/.exec(String(rawItems[i].item_id || '').trim());
      if (itemNumMatch && Number(itemNumMatch[1]) === targetNum) {
        return i;
      }
    }
    // 2. Otherwise check 1-based positional index if within bounds
    const posIdx = targetNum - 1;
    if (posIdx >= 0 && posIdx < rawItems.length && !usedRawIndices.has(posIdx)) {
      return posIdx;
    }
    return -1;
  };

  // Pass 1: Lock exact item_id matches first so non-sequential IDs (e.g. {{blank_5}} matching item_id "blank_5")
  // keep their exact hints & answer before positional fallbacks run!
  const occToRawIdx = new Array(occurrences.length).fill(-1);
  occurrences.forEach((occ, oIdx) => {
    const exactIdx = findUnusedIndexByExactId(occ.rawKey);
    if (exactIdx !== -1) {
      occToRawIdx[oIdx] = exactIdx;
      usedRawIndices.add(exactIdx);
    }
  });

  // Pass 2: Match remaining occurrences by context overlap, then numeric suffix, then sequential unused item
  occurrences.forEach((occ, oIdx) => {
    if (occToRawIdx[oIdx] !== -1) return;

    // 2a. Sentence context match (best when Gemini misnumbered {{blank_5}} for item 1!)
    let bestCtxIdx = -1;
    let bestCtxScore = 0;
    for (let i = 0; i < rawItems.length; i++) {
      if (usedRawIndices.has(i)) continue;
      const score = scoreItemAgainstPassageContext(rawItems[i], passage, occ.start, occ.end);
      if (score > bestCtxScore) {
        bestCtxScore = score;
        bestCtxIdx = i;
      }
    }
    if (bestCtxIdx !== -1 && bestCtxScore >= 2) {
      occToRawIdx[oIdx] = bestCtxIdx;
      usedRawIndices.add(bestCtxIdx);
      return;
    }

    // 2b. Numeric suffix match
    const numIdx = findUnusedIndexByNumber(occ.rawKey);
    if (numIdx !== -1) {
      occToRawIdx[oIdx] = numIdx;
      usedRawIndices.add(numIdx);
      return;
    }

    // 2c. Next unused item (preferring items whose answer is not already covered)
    const coveredAnswers = new Set(
      occToRawIdx
        .filter((idx) => idx !== -1)
        .map((idx) => normalizeTextForCompare(rawItems[idx]?.correct_answer))
        .filter(Boolean)
    );
    let fallbackIdx = -1;
    for (let i = 0; i < rawItems.length; i++) {
      if (usedRawIndices.has(i)) continue;
      const ans = normalizeTextForCompare(rawItems[i]?.correct_answer);
      if (ans && !coveredAnswers.has(ans)) {
        fallbackIdx = i;
        break;
      }
      if (fallbackIdx === -1) fallbackIdx = i;
    }
    if (fallbackIdx !== -1) {
      occToRawIdx[oIdx] = fallbackIdx;
      usedRawIndices.add(fallbackIdx);
    }
  });

  // Rebuild passage & ordered items 1-to-1 in exact appearance order (1, 2, 3, ..., N)
  let counter = startingBlankIndex;
  const finalItems = [];
  let rebuiltPassage = '';
  let lastCursor = 0;

  occurrences.forEach((occ, oIdx) => {
    const rawIdx = occToRawIdx[oIdx];
    rebuiltPassage += passage.slice(lastCursor, occ.start);
    lastCursor = occ.end;

    if (rawIdx === -1) {
      // Placeholder in passage with no corresponding item -> drop stray empty marker cleanly
      rebuiltPassage += '______';
      return;
    }

    const srcItem = rawItems[rawIdx];
    const nextId = preserveItemIds
      ? String(srcItem.item_id || `blank_${counter++}`).trim()
      : `blank_${counter++}`;

    finalItems.push({
      ...srcItem,
      item_id: nextId,
    });
    rebuiltPassage += `{{${nextId}}}`;
    matchedEntries.push({ occ, item: srcItem, rawIdx });
  });
  rebuiltPassage += passage.slice(lastCursor);

  // Check leftover (unmatched) rawItems:
  // NEVER spawn ghost fallback boxes for items that:
  //   - have generic prompt ("Fill in the blank with the correct word from the passage.")
  //   - duplicate an answer already placed in the passage
  //   - would exceed the Word Bank count when the passage already matches the Word Bank
  // Only append genuinely distinct non-generic sentence items inline if passage omitted them AND they fit.
  const matchedAnswers = new Set(
    finalItems.map((it) => normalizeTextForCompare(it.correct_answer)).filter(Boolean)
  );
  const wbAnswersSet = new Set(effectiveWb.map((w) => normalizeTextForCompare(w)).filter(Boolean));
  const passageMatchesWordBankCount =
    effectiveWb.length > 0 && finalItems.length >= effectiveWb.length;

  const extraInlineLines = [];
  for (let i = 0; i < rawItems.length; i++) {
    if (usedRawIndices.has(i)) continue;
    const leftover = rawItems[i];
    const normAns = normalizeTextForCompare(leftover.correct_answer);
    const isDuplicateAns = Boolean(normAns && matchedAnswers.has(normAns));
    const isGeneric = isGenericBlankPrompt(leftover.question_text);
    const isOutsideWordBank =
      wbAnswersSet.size > 0 && normAns && !wbAnswersSet.has(normAns);

    // Drop ghost / duplicate / over-word-bank fallback items!
    if (isDuplicateAns || isGeneric || passageMatchesWordBankCount || isOutsideWordBank) {
      continue;
    }

    // Genuine standalone sentence omitted from passage -> fold cleanly inline at the end (sequential N+1)
    const nextId = preserveItemIds
      ? String(leftover.item_id || `blank_${counter++}`).trim()
      : `blank_${counter++}`;
    const marker = `{{${nextId}}}`;
    const qt = String(leftover.question_text || '').trim();
    const inlineLine = /\{\{[^}]+\}\}/.test(qt)
      ? qt.replace(/\{\{[^}]+\}\}/, marker)
      : /_{2,}|\(\s*\.\.\.\s*\)|\[\s*\]/.test(qt)
        ? qt.replace(/_{2,}|\(\s*\.\.\.\s*\)|\[\s*\]/, marker)
        : `${qt} ${marker}`;
    extraInlineLines.push(inlineLine);
    finalItems.push({ ...leftover, item_id: nextId });
    if (normAns) matchedAnswers.add(normAns);
  }

  if (extraInlineLines.length > 0) {
    rebuiltPassage = `${rebuiltPassage.trim()}\n${extraInlineLines.join('\n')}`;
  }

  return {
    section: {
      ...section,
      passage_or_content: rebuiltPassage,
      word_bank: sectionWb,
      items: finalItems,
    },
    nextBlankIndex: counter,
  };
}

/**
 * Applies `sanitizeFillInBlanksSection` across every `fill_in_blanks` section of a worksheet.
 */
export function sanitizeWorksheetFillInBlanks(worksheet, { preserveItemIds = false } = {}) {
  if (!worksheet || !Array.isArray(worksheet.sections)) return worksheet;
  let blankCounter = 1;
  const worksheetWordBank = Array.isArray(worksheet.word_bank) ? worksheet.word_bank : [];

  const sanitizedSections = worksheet.sections.map((sec) => {
    if (sec?.exercise_type !== 'fill_in_blanks') return sec;
    const { section: cleanSec, nextBlankIndex } = sanitizeFillInBlanksSection(sec, {
      preserveItemIds,
      startingBlankIndex: blankCounter,
      worksheetWordBank,
    });
    blankCounter = nextBlankIndex;
    return cleanSec;
  });

  return {
    ...worksheet,
    sections: sanitizedSections,
  };
}
