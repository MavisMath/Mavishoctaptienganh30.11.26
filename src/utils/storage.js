const KEYS = {
  API_KEY: 'mavis_gemini_api_key',
  MODEL: 'mavis_gemini_model',
  DOCUMENTS: 'mavis_saved_documents_v1',
  MISTAKES: 'mavis_mistake_notebook_v1',
  FLASHCARDS: 'mavis_flashcards_v1',
  FLASHCARD_DECKS: 'mavis_flashcard_decks_v1',
  DAILY_VOCAB_GOAL: 'mavis_daily_vocab_goal_v1',
  STATS: 'mavis_user_stats_v1',
  ROADMAP_SCHEDULES: 'mavis_roadmap_schedules_v1',
};

export const DEFAULT_DECK_ID = 'daily';
export const DEFAULT_DECK_NAME = 'Từ vựng học hàng ngày';

function safeIsoDate(value) {
  if (typeof value === 'string' && value.trim()) {
    const t = Date.parse(value);
    if (!Number.isNaN(t)) return new Date(t).toISOString();
  }
  return new Date().toISOString();
}

/**
 * Normalizes a Flashcard Deck so createdAt & created_at are always valid ISO strings.
 */
export function normalizeFlashcardDeck(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || raw.deck_name || raw.deckName || '').trim();
  if (!name) return null;
  const iso = safeIsoDate(raw.created_at || raw.createdAt);
  return {
    id: String(raw.id || `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    name,
    sourceTitle: String(raw.sourceTitle || '').trim(),
    createdAt: iso,
    created_at: iso,
  };
}

/**
 * Single Source of Truth normalizer for every vocabulary Flashcard across:
 * - Highlight & underline saving (HighlightTooltip)
 * - Word Bank / List of Words & Key Vocabulary saving (SaveVocabModal & InteractiveExercise)
 * - 4 Intensive study modes & manual editor (FlashcardDeck)
 * Guarantees all required canonical fields (word, phonetic, meaning_vi, example, deck_name, created_at)
 * plus UI aliases (term, meaning, deckId, deckName, createdAt) are always defined and synchronized.
 */
export function normalizeFlashcard(raw, decks = []) {
  if (!raw || typeof raw !== 'object') return null;
  const word = String(raw.word ?? raw.term ?? '').trim();
  if (!word) return null;

  const meaningVi = String(raw.meaning_vi ?? raw.meaning ?? '').trim() || 'Chưa có nghĩa tiếng Việt';
  const phonetic = String(raw.phonetic ?? '').trim();
  const partOfSpeech = String(raw.partOfSpeech ?? raw.part_of_speech ?? '').trim();
  const explanation = String(raw.explanation ?? raw.explanation_vi ?? '').trim();
  const example = String(raw.example ?? raw.example_sentence ?? '').trim();
  const exampleVi = String(raw.exampleVi ?? raw.example_vi ?? '').trim();

  let deckId = String(raw.deckId ?? raw.deck_id ?? DEFAULT_DECK_ID).trim() || DEFAULT_DECK_ID;
  const matchedDeck = Array.isArray(decks) ? decks.find((d) => d && d.id === deckId) : null;
  let deckName = String(raw.deck_name ?? raw.deckName ?? '').trim();

  if (deckId === DEFAULT_DECK_ID) {
    deckName = DEFAULT_DECK_NAME;
  } else if (matchedDeck) {
    deckName = matchedDeck.name;
  } else if (!deckName) {
    deckName = DEFAULT_DECK_NAME;
    deckId = DEFAULT_DECK_ID;
  }

  const createdIso = safeIsoDate(raw.created_at || raw.createdAt);
  const nextReviewIso = raw.nextReviewAt ? safeIsoDate(raw.nextReviewAt) : createdIso;
  const lastReviewedIso = raw.lastReviewedAt ? safeIsoDate(raw.lastReviewedAt) : null;

  return {
    id: String(raw.id || `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    // Canonical fields
    word,
    phonetic,
    meaning_vi: meaningVi,
    example,
    deck_name: deckName,
    created_at: createdIso,
    // Synchronized UI / SRS fields
    term: word,
    partOfSpeech,
    meaning: meaningVi,
    explanation,
    exampleVi,
    sourceTitle: String(raw.sourceTitle || deckName || 'MavisStudy').trim(),
    deckId,
    deckName,
    status: raw.status === 'mastered' ? 'mastered' : 'learning',
    srsLevel: Number.isFinite(Number(raw.srsLevel)) ? Number(raw.srsLevel) : 0,
    nextReviewAt: nextReviewIso,
    lastReviewedAt: lastReviewedIso,
    isEnriching: Boolean(raw.isEnriching),
    createdAt: createdIso,
  };
}

/**
 * Ensures older documents / worksheets already stored in localStorage or IndexedDB
 * transparently get all new fields (reading_passage_text, word_bank, key_vocabulary,
 * passage_translation_vi, context_en, context_vi, analysis) without losing saved progress.
 */
export function normalizeStoredWorksheet(ws) {
  if (!ws || typeof ws !== 'object') return ws;
  const rawSections = Array.isArray(ws.sections) ? ws.sections : [];
  const normalizedSections = rawSections.map((sec, sIdx) => {
    const rawItems = Array.isArray(sec?.items) ? sec.items : [];
    const items = rawItems.map((it, iIdx) => {
      const correctAnswer = String(it?.correct_answer ?? '').trim();
      const explanationVi =
        String(it?.explanation_vi || it?.analysis || '').trim() ||
        (correctAnswer ? `Đáp án đúng là "${correctAnswer}".` : '');
      const questionText = String(it?.question_text || '').trim();
      const fallbackContextEn =
        String(it?.context_en || '').trim() ||
        (questionText
          ? /\{\{[^}]+\}\}|_{2,}/.test(questionText)
            ? questionText.replace(/\{\{[^}]+\}\}|_{2,}/, `**${correctAnswer}**`)
            : correctAnswer
              ? `${questionText} → **${correctAnswer}**`
              : questionText
          : correctAnswer
            ? `**${correctAnswer}**`
            : '');
      return {
        ...it,
        item_id: String(it?.item_id || `item_${sIdx + 1}_${iIdx + 1}`),
        question_text: questionText,
        options: Array.isArray(it?.options) ? it.options : [],
        correct_answer: correctAnswer,
        acceptable_variants: Array.isArray(it?.acceptable_variants) ? it.acceptable_variants : [],
        hints:
          Array.isArray(it?.hints) && it.hints.length >= 2
            ? it.hints
            : [
                it?.hints?.[0] || 'Hãy đọc kỹ ngữ cảnh câu trước và sau chỗ trống nhé.',
                it?.hints?.[1] ||
                  (correctAnswer
                    ? `Đáp án bắt đầu bằng "${correctAnswer[0]}...".`
                    : 'Thử xem gợi ý nấc 3 để mở khóa đáp án nhé.'),
              ],
        explanation_vi: explanationVi,
        context_en: fallbackContextEn,
        context_vi: String(it?.context_vi || '').trim(),
        analysis: String(it?.analysis || '').trim() || explanationVi,
      };
    });

    return {
      ...sec,
      section_id: String(sec?.section_id || `sec_${sIdx + 1}`),
      instruction: String(sec?.instruction || `Phần ${sIdx + 1}`),
      exercise_type: sec?.exercise_type || 'short_answer',
      passage_or_content: typeof sec?.passage_or_content === 'string' ? sec.passage_or_content : '',
      passage_translation_vi: String(sec?.passage_translation_vi || '').trim(),
      word_bank: Array.isArray(sec?.word_bank)
        ? sec.word_bank.map((w) => String(w || '').trim()).filter(Boolean)
        : [],
      items,
    };
  });

  const mergedWb = [];
  const seenWb = new Set();
  for (const w of [
    ...(Array.isArray(ws.word_bank) ? ws.word_bank : []),
    ...normalizedSections.flatMap((s) => s.word_bank || []),
  ]) {
    const clean = String(w || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seenWb.has(key)) {
      seenWb.add(key);
      mergedWb.push(clean);
    }
  }

  return {
    ...ws,
    title: String(ws.title || 'Bài học tương tác'),
    subject: String(ws.subject || 'Tổng hợp'),
    reading_passage_text: String(ws.reading_passage_text || '').trim(),
    word_bank: mergedWb,
    key_vocabulary: Array.isArray(ws.key_vocabulary) ? ws.key_vocabulary : [],
    sections: normalizedSections,
  };
}

export function normalizeStoredDocument(doc) {
  if (!doc || typeof doc !== 'object') return null;
  return {
    ...doc,
    worksheet: doc.worksheet ? normalizeStoredWorksheet(doc.worksheet) : null,
    userAnswers: doc.userAnswers && typeof doc.userAnswers === 'object' ? doc.userAnswers : {},
    hintLevels: doc.hintLevels && typeof doc.hintLevels === 'object' ? doc.hintLevels : {},
    assistedItems: doc.assistedItems && typeof doc.assistedItems === 'object' ? doc.assistedItems : {},
    audioAttachment: doc.audioAttachment || null,
  };
}

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`[MavisStorage] Không thể ghi vào localStorage (${key}):`, err);
    return false;
  }
}

export function getApiKey() {
  try {
    return (localStorage.getItem(KEYS.API_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveApiKey(key) {
  try {
    const cleaned = (key || '').trim();
    if (cleaned) {
      localStorage.setItem(KEYS.API_KEY, cleaned);
    } else {
      localStorage.removeItem(KEYS.API_KEY);
    }
  } catch (err) {
    console.warn('[MavisStorage] Lỗi lưu API key:', err);
  }
}

const LEGACY_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-pro']);

export function getGeminiModel() {
  try {
    const saved = localStorage.getItem(KEYS.MODEL);
    if (!saved || LEGACY_MODELS.has(saved)) return 'gemini-3.5-flash-lite';
    return saved;
  } catch {
    return 'gemini-3.5-flash-lite';
  }
}

export function saveGeminiModel(model) {
  try {
    localStorage.setItem(KEYS.MODEL, model || 'gemini-3.5-flash-lite');
  } catch {
    // ignore
  }
}

export function getSavedDocuments() {
  const raw = safeRead(KEYS.DOCUMENTS, []);
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeStoredDocument).filter((d) => d && d.id && d.worksheet);
}

export function saveDocuments(docs) {
  if (safeWrite(KEYS.DOCUMENTS, docs)) return true;

  // Fallback if quota exceeded: drop heavy full-size preview images from older docs
  const trimmed = docs.map((doc, idx) =>
    idx > 1
      ? {
          ...doc,
          sourcePreview: doc.sourcePreview
            ? {
                ...doc.sourcePreview,
                images: (doc.sourcePreview.images || []).slice(0, 1).map(() => ''),
              }
            : null,
        }
      : doc
  );
  if (safeWrite(KEYS.DOCUMENTS, trimmed)) return true;

  // Final fallback: keep structured JSON and progress without base64 originals or heavy RAG blobs
  const light = docs.map((doc) => ({
    ...doc,
    ragContext: doc.ragContext
      ? {
          totalPdfPages: doc.ragContext.totalPdfPages || null,
          detectedAnswerKeyPages: doc.ragContext.detectedAnswerKeyPages || [],
          passageContext: (doc.ragContext.passageContext || '').slice(0, 3000),
          answerKeyContext: (doc.ragContext.answerKeyContext || '').slice(0, 3000),
          fullText: '',
        }
      : null,
    sourcePreview: doc.sourcePreview
      ? {
          type: doc.sourcePreview.type,
          fileName: doc.sourcePreview.fileName,
          text: (doc.sourcePreview.text || '').slice(0, 4000),
          images: [],
        }
      : null,
  }));
  return safeWrite(KEYS.DOCUMENTS, light);
}

export function getMistakes() {
  return safeRead(KEYS.MISTAKES, []);
}

export function saveMistakes(mistakes) {
  return safeWrite(KEYS.MISTAKES, mistakes);
}

export function getFlashcardDecks() {
  const raw = safeRead(KEYS.FLASHCARD_DECKS, []);
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeFlashcardDeck).filter(Boolean);
}

export function saveFlashcardDecks(decks) {
  const normalized = Array.isArray(decks)
    ? decks.map(normalizeFlashcardDeck).filter(Boolean)
    : [];
  return safeWrite(KEYS.FLASHCARD_DECKS, normalized);
}

export function getFlashcards() {
  const decks = getFlashcardDecks();
  const raw = safeRead(KEYS.FLASHCARDS, []);
  if (!Array.isArray(raw)) return [];
  return raw.map((card) => normalizeFlashcard(card, decks)).filter(Boolean);
}

export function saveFlashcards(cards) {
  const decks = getFlashcardDecks();
  const normalized = Array.isArray(cards)
    ? cards.map((card) => normalizeFlashcard(card, decks)).filter(Boolean)
    : [];
  return safeWrite(KEYS.FLASHCARDS, normalized);
}

export function getDailyVocabGoal() {
  const val = Number(safeRead(KEYS.DAILY_VOCAB_GOAL, 10));
  return Number.isFinite(val) && val >= 5 ? val : 10;
}

export function saveDailyVocabGoal(goal) {
  return safeWrite(KEYS.DAILY_VOCAB_GOAL, goal);
}

export function getUserStats() {
  const defaultStats = {
    xp: 0,
    streak: 1,
    lastActiveDate: null,
    completedCount: 0,
  };
  const stats = safeRead(KEYS.STATS, defaultStats);
  return { ...defaultStats, ...stats };
}

export function saveUserStats(stats) {
  return safeWrite(KEYS.STATS, stats);
}

export function getRoadmapSchedules() {
  return safeRead(KEYS.ROADMAP_SCHEDULES, []);
}

export function saveRoadmapSchedules(schedules) {
  if (safeWrite(KEYS.ROADMAP_SCHEDULES, schedules)) return true;
  // Fallback: drop cover thumbnails if localStorage is tight
  const compact = schedules.map((rm) => ({ ...rm, coverThumb: '' }));
  return safeWrite(KEYS.ROADMAP_SCHEDULES, compact);
}

export function awardUserProgress(currentStats, xpEarned, markCompleted = false) {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  let nextStreak = currentStats.streak || 0;
  if (currentStats.lastActiveDate === today) {
    nextStreak = Math.max(1, nextStreak);
  } else if (currentStats.lastActiveDate === yesterday) {
    nextStreak = nextStreak + 1;
  } else {
    nextStreak = 1;
  }

  const updated = {
    xp: (currentStats.xp || 0) + Math.max(0, xpEarned),
    streak: nextStreak,
    lastActiveDate: today,
    completedCount: (currentStats.completedCount || 0) + (markCompleted ? 1 : 0),
  };

  saveUserStats(updated);
  return updated;
}
