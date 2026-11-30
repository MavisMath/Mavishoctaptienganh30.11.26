const KEYS = {
  API_KEY: 'mavis_gemini_api_key',
  MODEL: 'mavis_gemini_model',
  DOCUMENTS: 'mavis_saved_documents_v1',
  MISTAKES: 'mavis_mistake_notebook_v1',
  FLASHCARDS: 'mavis_flashcards_v1',
  STATS: 'mavis_user_stats_v1',
};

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
  return safeRead(KEYS.DOCUMENTS, []);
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

  // Final fallback: keep structured JSON and progress without base64 originals
  const light = docs.map((doc) => ({
    ...doc,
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

export function getFlashcards() {
  return safeRead(KEYS.FLASHCARDS, []);
}

export function saveFlashcards(cards) {
  return safeWrite(KEYS.FLASHCARDS, cards);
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
