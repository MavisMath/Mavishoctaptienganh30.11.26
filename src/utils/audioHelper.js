export const ACCEPTED_AUDIO_EXTENSIONS = '.mp3,.m4a,.wav,.ogg,.aac,audio/*';

export function isSupportedAudioFile(file) {
  if (!file) return false;
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return (
    type.startsWith('audio/') ||
    /\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i.test(name)
  );
}

export function extractGoogleDriveFileId(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url || !/drive\.google\.com|docs\.google\.com/i.test(url)) return null;

  // Match /file/d/<ID>/...
  const dMatch = /\/file\/d\/([a-zA-Z0-9_-]{15,})/i.exec(url);
  if (dMatch) return dMatch[1];

  // Match ?id=<ID> or &id=<ID>
  const idMatch = /[?&]id=([a-zA-Z0-9_-]{15,})/i.exec(url);
  if (idMatch) return idMatch[1];

  // Match /d/<ID>/
  const genericD = /\/d\/([a-zA-Z0-9_-]{15,})/i.exec(url);
  if (genericD) return genericD[1];

  return null;
}

export function extractYouTubeVideoId(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return null;

  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([a-zA-Z0-9_-]{11})/i,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/i,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/i,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/i,
  ];
  for (const re of patterns) {
    const m = re.exec(url);
    if (m) return m[1];
  }
  return null;
}

/**
 * Parses and converts an audio URL:
 * - Google Drive share links -> https://drive.google.com/uc?export=download&id=<FILE_ID>
 * - YouTube links -> compact embed player metadata
 * - Direct audio URLs (MP3/M4A/WAV) -> direct HTML5 <audio> playback
 */
export function parseAudioLink(rawUrl) {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned) return null;

  const driveId = extractGoogleDriveFileId(cleaned);
  if (driveId) {
    return {
      kind: 'url',
      sourceType: 'gdrive',
      fileId: driveId,
      originalUrl: cleaned,
      url: `https://drive.google.com/uc?export=download&id=${driveId}`,
      fallbackEmbedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      fileName: 'Audio từ Google Drive',
    };
  }

  const ytId = extractYouTubeVideoId(cleaned);
  if (ytId) {
    return {
      kind: 'url',
      sourceType: 'youtube',
      videoId: ytId,
      originalUrl: cleaned,
      url: `https://www.youtube.com/embed/${ytId}?enablejsapi=1&rel=0`,
      fileName: 'Audio từ YouTube',
    };
  }

  if (/^https?:\/\//i.test(cleaned)) {
    let guessedName = 'Audio trực tuyến';
    try {
      const u = new URL(cleaned);
      const lastPart = u.pathname.split('/').filter(Boolean).pop();
      if (lastPart) guessedName = decodeURIComponent(lastPart);
    } catch {
      // ignore
    }
    return {
      kind: 'url',
      sourceType: 'direct',
      originalUrl: cleaned,
      url: cleaned,
      fileName: guessedName,
    };
  }

  return null;
}

export function detectListeningWorksheet(worksheet) {
  if (!worksheet) return false;
  const haystacks = [
    worksheet.title || '',
    worksheet.subject || '',
    ...(worksheet.sections || []).map((s) => s.instruction || ''),
  ].join(' ');
  return /\b(listening|bài\s*nghe|nghe\s*hiểu|luyện\s*nghe|audio|track\s*\d+|recording|tapescript|transcript)\b/i.test(
    haystacks
  );
}

export function formatAudioTime(seconds) {
  const num = Number(seconds);
  const total = Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ============================================================================
// SMART AUDIO-TO-LESSON MATCHING (Strictly Listening lessons only!)
// ============================================================================

const MATCH_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'this', 'that', 'lesson', 'day',
  'page', 'pages', 'trang', 'ngay', 'buoi', 'bai', 'hoc', 'tap', 'practice',
  'ielts', 'cambridge', 'toeic', 'delf', 'dalf', 'hsk', 'academic', 'general',
  'training', 'student', 'book', 'workbook', 'official', 'authentic', 'mp3',
  'm4a', 'wav', 'ogg', 'aac', 'flac', 'audio', 'listening', 'section', 'part',
  'track', 'test', 'unit', 'phan', 'nghe', 'hieu', 'luyen',
]);

const HARD_EXCLUDED_LESSON_REGEX =
  /\b(introduction|intro|overview|preface|foreword|table\s+of\s+contents|contents|acknowledgements?|how\s+to\s+use|about\s+the\s+exam|about\s+this\s+book|gioi\s*thieu|tong\s*quan|muc\s*luc|huong\s*dan|loi\s*noi\s*dau|answer\s*keys?|answers|suggested\s*answers?|sample\s*answers?|model\s*answers?|corriges?|dap\s*an|loi\s*giai|bang\s*dap\s*an|tapescripts?|audioscripts?|audio\s*scripts?|transcripts?|appendix|appendices|glossary|index|score\s*chart|band\s*score|key\s+to\s+exercises?)\b/i;

const NON_LISTENING_SKILL_REGEX =
  /\b(reading|reading\s*passage|passage|academic\s*reading|general\s*reading|comprehension\s*ecrite|doc\s*hieu|bai\s*doc|writing|writing\s*task|academic\s*writing|general\s*writing|task\s*[12]|production\s*ecrite|luyen\s*viet|tap\s*viet|essay|speaking|production\s*orale|luyen\s*noi|grammar|grammaire|ngu\s*phap|vocabulary|vocabulaire|tu\s*vung|pronunciation\s*chart|summary\s*completion|matching\s*headings)\b|阅读|写作|口语|语法|词汇|答案|目录|简介/i;

const STRONG_LISTENING_REGEX =
  /\b(listening|listen|luyen\s*nghe|bai\s*nghe|nghe\s*hieu|ky\s*nang\s*nghe|nghe|audio|tracks?|recordings?|pistes?|ecoute|comprehension\s*orale|dictation|chinh\s*ta|cd\s*\d+|disc\s*\d+)\b|听力/i;

const GENERIC_AUDIO_UNIT_REGEX =
  /\b(section|sec|part|pt|track|audio|listening|recording|piste|nghe)\b/i;

const NATURAL_COLLATOR = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function normalizeMatchText(raw) {
  return String(raw || '')
    .replace(/\.(mp3|m4a|wav|ogg|aac|flac|webm|pdf)$/i, '')
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\\/_.,:;()[\]{}|+~-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compareNaturalNames(a, b) {
  return NATURAL_COLLATOR.compare(String(a || ''), String(b || ''));
}

/**
 * Returns true ONLY when a session/unit represents a genuine Listening lesson.
 * Explicitly blocks Introduction, Overview, Reading, Writing, Speaking, Grammar,
 * Tapescript, and Answer Key sessions from EVER receiving auto-matched audio.
 */
export function isListeningLessonTitle(title, summary = '', lessonType = '') {
  const normType = String(lessonType || '').trim().toLowerCase();
  if (normType && ['reading', 'writing', 'speaking', 'grammar', 'vocabulary', 'intro', 'overview', 'answer_key', 'tapescript'].includes(normType)) {
    return false;
  }

  const rawTitle = String(title || '').trim();
  const normTitle = normalizeMatchText(rawTitle);
  const normSummary = normalizeMatchText(summary);

  if (!normTitle) return false;

  // 1. Hard-block intro / overview / TOC / answer key / tapescript titles
  if (HARD_EXCLUDED_LESSON_REGEX.test(normTitle)) {
    return false;
  }

  const hasStrongListeningInTitle = STRONG_LISTENING_REGEX.test(rawTitle) || STRONG_LISTENING_REGEX.test(normTitle);
  const hasNonListeningSkillInTitle = NON_LISTENING_SKILL_REGEX.test(rawTitle) || NON_LISTENING_SKILL_REGEX.test(normTitle);

  // 2. If title explicitly marks a Reading / Writing / Speaking / Grammar lesson:
  //    only allow if it ALSO explicitly says "Listening" / "Nghe" (e.g., merged "Test 1: Listening & Reading"),
  //    NOT generic "Reading - Section 1" or "Speaking Part 2"!
  if (hasNonListeningSkillInTitle) {
    return hasStrongListeningInTitle;
  }

  // 3. Explicit Listening keyword in title (Listening, Audio, Track, Nghe, Écoute, 听力, Piste, CD)
  if (hasStrongListeningInTitle) {
    return true;
  }

  // 4. Generic "Section X" / "Part X" without any non-listening skill keyword
  if (GENERIC_AUDIO_UNIT_REGEX.test(normTitle)) {
    // Double-check summary isn't purely Reading/Writing/Speaking/Intro
    if (normSummary && NON_LISTENING_SKILL_REGEX.test(normSummary) && !STRONG_LISTENING_REGEX.test(normSummary)) {
      return false;
    }
    if (normSummary && HARD_EXCLUDED_LESSON_REGEX.test(normSummary) && !STRONG_LISTENING_REGEX.test(normSummary)) {
      return false;
    }
    return true;
  }

  // 5. Explicitly tagged by AI as listening (only when title has no conflicting non-listening keywords)
  if (normType === 'listening') {
    return true;
  }

  return false;
}

/**
 * Extracts normalized structural identifiers (test, unit, section, sectionRange, track, cd, tokens)
 * from either an audio filename (e.g. "Cambridge 18 - Test 1 - Section 2.mp3", "T1S3.mp3", "CD1-04.mp3")
 * or a lesson title (e.g. "Practice Test 1 - Listening (Sections 1-2)").
 */
export function extractAudioIdentifiers(raw) {
  const original = String(raw || '');
  const baseName = original.split(/[\\/]/).pop() || original;
  // Strip common book edition numbers like "Cambridge IELTS 18" / "Cam 17" / "IELTS 16" / "HSK 4" / "DELF B1"
  const stripped = normalizeMatchText(baseName).replace(
    /\b(?:cambridge\s*(?:ielts)?|cam|ielts|toeic|hsk|delf|dalf|book|vol|volume|edition|ed|tap|quyen)\s*0*\d+\b/gi,
    ' '
  );

  // Compact codes like T1S2 / T01P03 / U2L1 / C1T2
  const compactTS = /\bt0*(\d{1,2})\s*(?:s|sec|p|pt)0*(\d{1,2})\b/i.exec(stripped);

  const pickInt = (patterns) => {
    for (const re of patterns) {
      const m = re.exec(stripped);
      if (m && m[1] !== undefined) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n >= 0 && n <= 999) return n;
      }
    }
    return null;
  };

  const test =
    (compactTS ? parseInt(compactTS[1], 10) : null) ??
    pickInt([
      /\b(?:practice\s*test|full\s*test|mini\s*test|mock\s*test|progress\s*test|test|exam|de\s*thi|de\s*so|de|epreuve)\s*0*(\d{1,3})\b/i,
      /\bt\s*0*(\d{1,2})\b/i,
    ]);

  const unit = pickInt([
    /\b(?:unit|chapter|chap|lesson|bai|chuong|dossier|lecon|module|theme|topic|week|tuan)\s*0*(\d{1,3})\b/i,
    /\bu\s*0*(\d{1,2})\b/i,
  ]);

  // Check section range first: e.g. "Sections 1-2", "Section 1 & 2", "Part 3 to 4", "Parts 1-4"
  let sectionRange = null;
  const rangeMatch =
    /\b(?:sections?|secs?|parts?|pts?|phan)\s*0*(\d{1,2})\s*(?:to|and|va|den|&|\s)\s*(?:(?:sections?|secs?|parts?|pts?|phan)\s*)?0*(\d{1,2})\b/i.exec(
      stripped
    );
  if (rangeMatch) {
    const a = parseInt(rangeMatch[1], 10);
    const b = parseInt(rangeMatch[2], 10);
    // Avoid mistaking "Section 1 (Trang 12)" or "Section 1 (Phan 1/2)" -> cap span to <= 6
    if (Number.isFinite(a) && Number.isFinite(b) && b > a && b - a <= 6) {
      sectionRange = [a, b];
    }
  }

  let section = sectionRange
    ? null
    : (compactTS ? parseInt(compactTS[2], 10) : null) ??
      pickInt([
        /\b(?:section|sec|part|pt|recording|phan|exercice|ex|task)\s*0*(\d{1,2})\b/i,
        /\b(?:s|p)\s*0*(\d{1,2})\b/i,
      ]);

  const cd = pickInt([/\b(?:cd|disc|disk)\s*0*(\d{1,2})\b/i]);

  let track = pickInt([
    /\b(?:track|tr|piste|audio|file|no|num)\s*0*(\d{1,3})\b/i,
  ]);

  // Compact hyphen pair like "1-2.mp3" or "02_03.mp3" when no explicit keywords exist
  const cleanNoExt = baseName.replace(/\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i, '').trim();
  const barePair = /^0*(\d{1,2})\s*[-_.]\s*0*(\d{1,2})$/.exec(cleanNoExt);
  let inferredTest = test;
  if (barePair && inferredTest === null && unit === null && section === null) {
    inferredTest = parseInt(barePair[1], 10);
    section = parseInt(barePair[2], 10);
  }

  // Leading bare track number like "01 - Introduction..." or "03.mp3"
  if (track === null && inferredTest === null && unit === null && section === null) {
    const leadNum = /^0*(\d{1,3})(?:\b|\s|$)/.exec(stripped);
    if (leadNum) {
      track = parseInt(leadNum[1], 10);
    }
  }

  // Track split part notation like "(Phần 2/4)" only when no explicit section exists
  const splitPartMatch = /\(\s*(?:phan|part)\s*(\d+)\s*\/\s*(\d+)\s*\)/i.exec(
    original.replace(/[đĐ]/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  );
  const splitPart = splitPartMatch
    ? { index: parseInt(splitPartMatch[1], 10), total: parseInt(splitPartMatch[2], 10) }
    : null;

  const tokens = stripped
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !/^\d+$/.test(tok) && !MATCH_STOPWORDS.has(tok));

  return {
    normalized: stripped,
    test: inferredTest,
    unit,
    section,
    sectionRange,
    cd,
    track,
    splitPart,
    tokens: Array.from(new Set(tokens)),
  };
}

function scoreAudioToSession(fileId, sessMeta, wasAiMatched) {
  const { id: sessId, hasStrongListening } = sessMeta;
  let score = 0;
  let hasStructuralMatch = false;

  // 1. Test number comparison (HARD REJECT cross-test mismatches!)
  if (fileId.test !== null && sessId.test !== null) {
    if (fileId.test !== sessId.test) return -Infinity;
    score += 120;
    hasStructuralMatch = true;
  }

  // 2. Unit / Chapter / Lesson comparison (HARD REJECT cross-unit mismatches!)
  if (fileId.unit !== null && sessId.unit !== null) {
    if (fileId.unit !== sessId.unit) return -Infinity;
    score += 110;
    hasStructuralMatch = true;
  }

  // 3. CD / Disc comparison
  if (fileId.cd !== null && sessId.cd !== null) {
    if (fileId.cd !== sessId.cd) return -Infinity;
    score += 45;
    hasStructuralMatch = true;
  }

  // 4. Section / Part comparison
  if (fileId.section !== null) {
    if (sessId.sectionRange) {
      const [rStart, rEnd] = sessId.sectionRange;
      if (fileId.section < rStart || fileId.section > rEnd) return -Infinity;
      score += 95;
      hasStructuralMatch = true;
    } else if (sessId.section !== null) {
      if (fileId.section !== sessId.section) return -Infinity;
      score += 105;
      hasStructuralMatch = true;
    } else if (sessId.splitPart && sessId.splitPart.total >= 2) {
      // Listening unit split into "(Phần 1/4) ... (Phần 4/4)" -> gently prefer matching ordinal part
      if (fileId.section === sessId.splitPart.index) {
        score += 55;
      } else {
        score += 15;
      }
    } else if (fileId.test !== null && sessId.test === fileId.test) {
      // Whole-test Listening session (e.g. "Practice Test 1 - Listening") collects Sections 1..4 cleanly!
      score += 38;
    } else if (fileId.unit !== null && sessId.unit === fileId.unit) {
      score += 35;
    }
  }

  // 5. Track number comparison
  if (fileId.track !== null && sessId.track !== null) {
    if (fileId.track === sessId.track) {
      score += 95;
      hasStructuralMatch = true;
    } else {
      return -Infinity;
    }
  }

  // 6. Cross-label tolerance: file "Unit 3.mp3" vs lesson "Test 3 - Listening" only when neither conflicts
  if (!hasStructuralMatch && fileId.test === null && fileId.unit !== null && sessId.test === fileId.unit && sessId.unit === null) {
    score += 40;
    hasStructuralMatch = true;
  }

  // 7. File specifies a test number, but session has NO test number at all -> penalize heavily so it won't hijack an earlier generic day!
  if (fileId.test !== null && sessId.test === null) {
    score -= 45;
  }
  if (fileId.unit !== null && sessId.unit === null && !hasStructuralMatch) {
    score -= 35;
  }

  // 8. Keyword / topic overlap
  if (fileId.tokens.length > 0 && sessId.tokens.length > 0) {
    const sessTokenSet = new Set(sessId.tokens);
    let shared = 0;
    for (const tok of fileId.tokens) {
      if (sessTokenSet.has(tok)) shared += 1;
    }
    if (shared > 0) {
      score += Math.min(40, shared * 14);
      hasStructuralMatch = true;
    }
  }

  // 9. Prefer explicit "Listening / Nghe" sessions over generic "Section" labels
  if (hasStrongListening && score > 0) {
    score += 18;
  }

  // 10. Respect valid AI match as tie-breaker (ONLY if there was NO hard structural conflict above)
  if (wasAiMatched) {
    score += hasStructuralMatch ? 22 : 30;
  }

  return score;
}

/**
 * Deterministically assigns & validates folder MP3 audio files against roadmap units or sessions.
 * Works for BOTH raw AI units (`unit_title`) and scheduled sessions (`unitTitle`).
 * Guarantees:
 * - Non-listening lessons (Introduction, Overview, Reading, Writing, Speaking, Grammar, Answer Key) ALWAYS receive [].
 * - "Test 1 - Section 1.mp3" matches "Practice Test 1 - Listening" (or "Test 1 - Section 1"), NEVER pushed to earlier days.
 * - Tracks inside each Listening session are sorted naturally (Section 1, 2, 3, 4...).
 */
export function smartMatchAudioFilesToSessions(
  items = [],
  audioFileNames = [],
  { preferExistingValid = true } = {}
) {
  if (!Array.isArray(items) || items.length === 0) return [];

  const cleanFiles = [];
  const seenFiles = new Set();
  for (const name of audioFileNames || []) {
    const trimmed = String(name || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seenFiles.has(key)) {
      seenFiles.add(key);
      cleanFiles.push(trimmed);
    }
  }
  cleanFiles.sort(compareNaturalNames);

  // Pre-build resolver for checking existing AI-assigned filenames
  const fileByLower = new Map(cleanFiles.map((n) => [n.toLowerCase(), n]));
  const fileByNoExt = new Map(
    cleanFiles.map((n) => [n.replace(/\.[^.]+$/, '').toLowerCase(), n])
  );
  const resolveCanonical = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return null;
    const low = s.toLowerCase();
    const base = low.split(/[\\/]/).pop();
    const noExt = base.replace(/\.[^.]+$/, '');
    return fileByLower.get(low) || fileByLower.get(base) || fileByNoExt.get(noExt) || null;
  };

  // Analyze each unit/session & preserve manually overridden sessions
  const metas = items.map((item, idx) => {
    const title = item?.unitTitle ?? item?.unit_title ?? '';
    const summary = item?.summary ?? '';
    const lessonType = item?.lessonType ?? item?.lesson_type ?? '';
    const isManual = Boolean(item?.manualAudioAssigned);
    const eligible = isListeningLessonTitle(title, summary, lessonType);
    const existingCanonical = new Set(
      (Array.isArray(item?.matched_audio_files) ? item.matched_audio_files : [])
        .map(resolveCanonical)
        .filter(Boolean)
    );
    return {
      idx,
      title,
      eligible,
      isManual,
      hasStrongListening: STRONG_LISTENING_REGEX.test(title) || STRONG_LISTENING_REGEX.test(normalizeMatchText(title)),
      id: extractAudioIdentifiers(title),
      existingCanonical,
    };
  });

  // When no external audio library list was supplied, simply sanitize existing matches by stripping non-listening sessions
  if (cleanFiles.length === 0) {
    return items.map((item, idx) => {
      const m = metas[idx];
      if (m.isManual) return item;
      const cleanedExisting = m.eligible
        ? Array.from(new Set((item?.matched_audio_files || []).map((f) => String(f || '').trim()).filter(Boolean))).sort(compareNaturalNames)
        : [];
      return {
        ...item,
        matched_audio_files: cleanedExisting,
      };
    });
  }

  const eligibleMetas = metas.filter((m) => m.eligible && !m.isManual);
  const assignedBuckets = items.map((item, idx) =>
    metas[idx].isManual ? [...(item?.matched_audio_files || [])] : []
  );

  if (eligibleMetas.length > 0) {
    const assignedFiles = new Set();
    const unmatchedFiles = [];

    // Pass 1: Strict deterministic scoring across eligible Listening sessions ONLY
    for (const fileName of cleanFiles) {
      const fileId = extractAudioIdentifiers(fileName);
      let bestMeta = null;
      let bestScore = -Infinity;

      for (const sm of eligibleMetas) {
        const wasAi = preferExistingValid && sm.existingCanonical.has(fileName);
        const sc = scoreAudioToSession(fileId, sm, wasAi);
        if (sc > bestScore) {
          bestScore = sc;
          bestMeta = sm;
        }
      }

      if (bestMeta && bestScore >= 25) {
        assignedBuckets[bestMeta.idx].push(fileName);
        assignedFiles.add(fileName);
      } else {
        unmatchedFiles.push({ fileName, fileId });
      }
    }

    // Pass 2: Handle simple numbered audio sets (e.g., Track 01..04.mp3 with no test/unit labels)
    // ONLY when ALL listening sessions lack explicit test/section mismatch and we only assign to eligible Listening sessions!
    const pureTrackFiles = unmatchedFiles.filter(
      (u) => u.fileId.test === null && u.fileId.unit === null && u.fileId.track !== null
    );
    if (pureTrackFiles.length > 0 && assignedFiles.size === 0) {
      const emptyListening = eligibleMetas.filter((sm) => assignedBuckets[sm.idx].length === 0);
      if (emptyListening.length > 0) {
        pureTrackFiles.forEach((u, i) => {
          const targetIdx = Math.min(
            emptyListening.length - 1,
            Math.floor((i * emptyListening.length) / pureTrackFiles.length)
          );
          assignedBuckets[emptyListening[targetIdx].idx].push(u.fileName);
        });
      }
    }
  }

  return items.map((item, idx) => {
    const deduped = Array.from(new Set(assignedBuckets[idx])).sort(compareNaturalNames);
    return {
      ...item,
      matched_audio_files: deduped,
    };
  });
}
