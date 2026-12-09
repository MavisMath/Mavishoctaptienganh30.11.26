import { detectCardLang } from './speechHelper.js';

import { sanitizeWorksheetFillInBlanks } from './fillBlankValidator';

const KEYS = {
  API_KEY: 'mavis_gemini_api_key',
  MODEL: 'mavis_gemini_model',
  DOCUMENTS: 'mavis_saved_documents_v1',
  MISTAKES: 'mavis_mistake_notebook_v1',
  FLASHCARDS: 'mavis_flashcards_v1',
  FLASHCARD_DECKS: 'mavis_flashcard_decks_v1',
  DAILY_VOCAB_GOAL: 'mavis_daily_vocab_goal_v1',
  STATS: 'mavis_user_stats_v1',
  USER_PROFILE: 'mavis_user_profile_v1',
  ROADMAP_SCHEDULES: 'mavis_roadmap_schedules_v1',
  ACTIVE_UID: 'mavis_active_storage_uid_v1',
  DAILY_FOCUS: 'mavis_daily_focus_v1',
  GUEST_FOCUS_ID: 'mavis_guest_focus_id_v1',
  SELF_STUDY: 'mavis_self_study_v1',
  STUDY_LOGS: 'mavis_study_logs_v1',
  DISMISSED_TEMPLATE_IDS: 'mavis_dismissed_template_ids_v1',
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
  const sinoVietnamese = String(raw.sinoVietnamese ?? raw.sino_vietnamese ?? '').trim();
  const partOfSpeech = String(raw.partOfSpeech ?? raw.part_of_speech ?? '').trim();
  const explanation = String(raw.explanation ?? raw.explanation_vi ?? '').trim();
  const example = String(raw.example ?? raw.example_sentence ?? '').trim();
  const savedContext = String(raw.savedContext ?? raw.saved_context ?? '').trim();
  const exampleVi = String(raw.exampleVi ?? raw.example_vi ?? '').trim();
  const lang = detectCardLang(word, raw.lang ?? raw.language ?? null);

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
    lang,
    phonetic,
    sinoVietnamese,
    meaning_vi: meaningVi,
    example,
    savedContext,
    deck_name: deckName,
    created_at: createdIso,
    // Synchronized UI / SRS fields
    term: word,
    partOfSpeech,
    meaning: meaningVi,
    explanation,
    exampleVi,
    sourceTitle: String(raw.sourceTitle || deckName || 'Thamie Study').trim(),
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

  const normalized = {
    ...ws,
    title: String(ws.title || 'Bài học tương tác'),
    subject: String(ws.subject || 'Tổng hợp'),
    detected_language: ['en', 'zh', 'fr'].includes(String(ws.detected_language || '').toLowerCase())
      ? String(ws.detected_language).toLowerCase()
      : undefined,
    reading_passage_text: String(ws.reading_passage_text || '').trim(),
    word_bank: mergedWb,
    key_vocabulary: Array.isArray(ws.key_vocabulary) ? ws.key_vocabulary : [],
    sections: normalizedSections,
  };

  // Auto-heal any stored/cached fill_in_blanks numbering or ghost orphan items while preserving saved userAnswers IDs
  return sanitizeWorksheetFillInBlanks(normalized, { preserveItemIds: true });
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

export function getLocalUserProfile() {
  const defaults = {
    displayName: 'Học viên Thamie',
    studyGoal: 'IELTS 7.0',
    photoURL: '',
  };
  const saved = safeRead(KEYS.USER_PROFILE, defaults);
  return {
    ...defaults,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveLocalUserProfile(profile) {
  return safeWrite(KEYS.USER_PROFILE, profile);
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

export function getActiveStorageUid() {
  try {
    return (localStorage.getItem(KEYS.ACTIVE_UID) || 'guest').trim() || 'guest';
  } catch {
    return 'guest';
  }
}

export function setActiveStorageUid(uid) {
  try {
    localStorage.setItem(KEYS.ACTIVE_UID, uid ? String(uid).trim() : 'guest');
  } catch {
    // ignore
  }
}

/**
 * Reads local Guest data ONLY if the current browser workspace belongs to 'guest'
 * (prevents Account A's cached data from ever leaking into Account B on the same device).
 */
export function readGuestWorkspaceForMerge() {
  const owner = getActiveStorageUid();
  if (owner !== 'guest') return null;

  const flashcards = getFlashcards();
  const flashcardDecks = getFlashcardDecks();
  const mistakes = getMistakes();
  const roadmaps = getRoadmapSchedules();
  const stats = getUserStats();
  const profile = getLocalUserProfile();
  const dailyVocabGoal = getDailyVocabGoal();

  const selfStudy = getSelfStudyState();
  const studyLogs = getStudyLogsMap();
  const dismissedTemplateIds = getDismissedTemplateIds();
  const hasAnyData =
    flashcards.length > 0 ||
    flashcardDecks.length > 0 ||
    mistakes.length > 0 ||
    roadmaps.length > 0 ||
    dismissedTemplateIds.length > 0 ||
    (stats.xp || 0) > 0 ||
    (selfStudy.actualStudySeconds || 0) >= 60 ||
    (selfStudy.customTracks?.length || 0) > 0 ||
    Object.keys(studyLogs).length > 0;

  if (!hasAnyData) return null;

  return {
    profile,
    dailyVocabGoal,
    stats,
    flashcards,
    flashcardDecks,
    mistakes,
    roadmaps,
    dismissedTemplateIds,
    selfStudy,
    studyLogs,
  };
}

/**
 * Resets active user-scoped localStorage keys cleanly when signing out so the next
 * account or Guest session starts in an isolated space (cloud data stays safe in Firestore).
 */
export function getLocalTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getOrCreateGuestFocusUid() {
  try {
    const existing = (localStorage.getItem(KEYS.GUEST_FOCUS_ID) || '').trim();
    if (existing) return existing;
    const generated = `guest_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(KEYS.GUEST_FOCUS_ID, generated);
    return generated;
  } catch {
    return 'guest_mavis';
  }
}

export function getDailyFocusState() {
  const today = getLocalTodayDateString();
  const defaults = {
    date: today,
    roadmapCompletedToday: false,
    manualUnlocked: false,
  };
  const saved = safeRead(KEYS.DAILY_FOCUS, defaults);
  if (!saved || saved.date !== today) {
    return defaults;
  }
  return {
    date: today,
    roadmapCompletedToday: Boolean(saved.roadmapCompletedToday),
    manualUnlocked: Boolean(saved.manualUnlocked),
  };
}

export function saveDailyFocusState(state) {
  const today = getLocalTodayDateString();
  return safeWrite(KEYS.DAILY_FOCUS, {
    date: today,
    roadmapCompletedToday: Boolean(state?.roadmapCompletedToday),
    manualUnlocked: Boolean(state?.manualUnlocked),
  });
}

export function normalizeSelfStudyState(raw) {
  const today = getLocalTodayDateString();
  const isToday = raw && raw.date === today;
  const rawSeconds = isToday ? Math.max(0, Math.floor(Number(raw.actualStudySeconds) || 0)) : 0;
  const rawMins = isToday
    ? Math.max(Math.floor(rawSeconds / 60), Math.floor(Number(raw.actualStudyMinutes) || 0))
    : 0;
  const actualStudySeconds = Math.max(rawSeconds, rawMins * 60);
  const actualStudyMinutes = Math.floor(actualStudySeconds / 60);
  const completedPomodorosToday = isToday
    ? Math.max(0, Math.floor(Number(raw.completedPomodorosToday) || 0))
    : 0;

  const validRepeat = new Set(['repeat_one', 'repeat_category', 'sequential_all']);
  const repeatMode = validRepeat.has(raw?.repeatMode) ? raw.repeatMode : 'sequential_all';
  const volume = Number.isFinite(Number(raw?.volume))
    ? Math.max(0, Math.min(100, Math.round(Number(raw.volume))))
    : 75;

  const customTracks = Array.isArray(raw?.customTracks)
    ? raw.customTracks
        .filter((tr) => tr && typeof tr === 'object' && (tr.videoId || tr.externalUrl) && tr.category)
        .map((tr) => ({
          id: String(tr.id || `custom_${tr.videoId || Date.now()}`),
          videoId: String(tr.videoId || '').trim(),
          externalUrl: String(tr.externalUrl || '').trim(),
          startSeconds: Math.max(0, Math.floor(Number(tr.startSeconds) || 0)),
          title: String(tr.title || `YouTube (${tr.videoId || 'Audio'})`).trim(),
          artist: String(tr.artist || 'YouTube').trim(),
          category: ['motivation', 'instrumental', 'whitenoise'].includes(tr.category)
            ? tr.category
            : 'motivation',
          isCustom: true,
          ...(typeof tr.lyrics === 'string' && tr.lyrics.trim() ? { lyrics: tr.lyrics.slice(0, 12000) } : {}),
          ...(typeof tr.translation === 'string' && tr.translation.trim()
            ? { translation: tr.translation.slice(0, 12000) }
            : {}),
          ...(Array.isArray(tr.vocab) && tr.vocab.length > 0 ? { vocab: tr.vocab.slice(0, 40) } : {}),
          ...(Array.isArray(tr.fillBlanks) && tr.fillBlanks.length > 0
            ? { fillBlanks: tr.fillBlanks.slice(0, 25) }
            : {}),
          ...(tr.sourceCommunityPostId ? { sourceCommunityPostId: String(tr.sourceCommunityPostId).trim() } : {}),
        }))
        .slice(0, 60)
    : [];

  return {
    date: today,
    actualStudySeconds,
    actualStudyMinutes,
    completedPomodorosToday,
    repeatMode,
    volume,
    customTracks,
    updatedAt: raw?.updatedAt || new Date().toISOString(),
  };
}

export function getSelfStudyState() {
  const saved = safeRead(KEYS.SELF_STUDY, null);
  return normalizeSelfStudyState(saved);
}

export function saveSelfStudyState(state) {
  const normalized = normalizeSelfStudyState({
    ...state,
    updatedAt: new Date().toISOString(),
  });
  safeWrite(KEYS.SELF_STUDY, normalized);
  return normalized;
}

const VALID_COMPLETION_LEVELS = new Set(['done_100', 'done_75', 'under_50', 'busy_rest']);
const VALID_STUDY_MOODS = new Set(['excited', 'steady', 'overloaded', 'tired']);

export function normalizeStudyLog(raw, fallbackDate = null) {
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(raw?.date || ''))
    ? String(raw.date)
    : fallbackDate || getLocalTodayDateString();
  const actualStudyMinutes = Math.max(
    0,
    Math.min(1440, Math.round(Number(raw?.actualStudyMinutes) || 0))
  );
  const completionLevel = VALID_COMPLETION_LEVELS.has(raw?.completionLevel)
    ? raw.completionLevel
    : 'done_75';
  const mood = VALID_STUDY_MOODS.has(raw?.mood) ? raw.mood : 'steady';
  const rating = Math.max(1, Math.min(5, Math.round(Number(raw?.rating) || 4)));
  const note = String(raw?.note || '').trim().slice(0, 2000);

  return {
    date: dateStr,
    actualStudyMinutes,
    completionLevel,
    mood,
    rating,
    note,
    updatedAt: safeIsoDate(raw?.updatedAt),
  };
}

export function getStudyLogsMap() {
  const raw = safeRead(KEYS.STUDY_LOGS, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    clean[key] = normalizeStudyLog(val, key);
  }
  return clean;
}

export function saveStudyLogsMap(logsMap) {
  const clean = {};
  for (const [key, val] of Object.entries(logsMap || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    clean[key] = normalizeStudyLog(val, key);
  }
  safeWrite(KEYS.STUDY_LOGS, clean);
  return clean;
}

export function upsertStudyLog(log) {
  const normalized = normalizeStudyLog({
    ...log,
    updatedAt: new Date().toISOString(),
  });
  const current = getStudyLogsMap();
  const next = { ...current, [normalized.date]: normalized };
  saveStudyLogsMap(next);
  return { saved: normalized, allLogs: next };
}

export function getRecentStudyLogs(logsMap, days = 7) {
  const entries = Object.values(logsMap || {})
    .filter((item) => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date))
    .sort((a, b) => b.date.localeCompare(a.date));
  return entries.slice(0, Math.max(1, days));
}

export function getDismissedTemplateIds() {
  const raw = safeRead(KEYS.DISMISSED_TEMPLATE_IDS, []);
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((id) => String(id || '').trim()).filter(Boolean)));
}

export function saveDismissedTemplateIds(ids = []) {
  const clean = Array.from(
    new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean))
  );
  safeWrite(KEYS.DISMISSED_TEMPLATE_IDS, clean);
  return clean;
}

export function resetLocalUserWorkspaceToGuest() {
  const defaultStats = {
    xp: 0,
    streak: 1,
    lastActiveDate: null,
    completedCount: 0,
  };
  const defaultProfile = {
    displayName: 'Học viên Thamie',
    studyGoal: 'IELTS 7.0',
    photoURL: '',
  };
  const defaultSelfStudy = normalizeSelfStudyState(null);
  saveFlashcards([]);
  saveFlashcardDecks([]);
  saveMistakes([]);
  saveRoadmapSchedules([]);
  saveDismissedTemplateIds([]);
  saveUserStats(defaultStats);
  saveLocalUserProfile(defaultProfile);
  saveDailyVocabGoal(10);
  saveSelfStudyState(defaultSelfStudy);
  saveStudyLogsMap({});
  setActiveStorageUid('guest');
  return {
    stats: defaultStats,
    profile: defaultProfile,
    dailyVocabGoal: 10,
    selfStudy: defaultSelfStudy,
    studyLogs: {},
  };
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
