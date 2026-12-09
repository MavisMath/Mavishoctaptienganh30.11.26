const SESSION_KEY = 'thamie_workspace_session_v1';
const DRAFTS_KEY = 'thamie_exercise_drafts_v1';
const MAX_STORED_DRAFTS = 30;

const VALID_PRIMARY_TABS = new Set([
  'upload',
  'study',
  'roadmap',
  'library',
  'mistakes',
  'flashcards',
  'selfstudy',
  'community',
]);

function safeParseJson(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[sessionDraftStore] Could not write ${key}:`, err);
  }
}

function safeRemoveKey(key) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function hasAnyDraftEntries(draft) {
  if (!draft || typeof draft !== 'object') return false;
  const answers = draft.userAnswers && typeof draft.userAnswers === 'object' ? draft.userAnswers : {};
  const hints = draft.hintLevels && typeof draft.hintLevels === 'object' ? draft.hintLevels : {};
  const assisted = draft.assistedItems && typeof draft.assistedItems === 'object' ? draft.assistedItems : {};

  const hasAnswer = Object.values(answers).some((val) => {
    if (val == null) return false;
    if (typeof val === 'string') return val.trim().length > 0;
    return true;
  });
  if (hasAnswer) return true;
  if (Object.values(hints).some((level) => Number(level) > 0)) return true;
  if (Object.values(assisted).some(Boolean)) return true;
  return false;
}

/**
 * Load saved workspace session state (active tab, quick view, active document, active roadmap/lesson).
 */
export function loadWorkspaceSession() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const parsed = safeParseJson(window.localStorage.getItem(SESSION_KEY), {});
    const session = {};

    if (typeof parsed.activeTab === 'string' && VALID_PRIMARY_TABS.has(parsed.activeTab)) {
      session.activeTab = parsed.activeTab;
    }
    if (parsed.lastQuickView === 'upload' || parsed.lastQuickView === 'study') {
      session.lastQuickView = parsed.lastQuickView;
    }
    if (typeof parsed.activeDocId === 'string' && parsed.activeDocId.trim()) {
      session.activeDocId = parsed.activeDocId;
    } else if (parsed.activeDocId === null) {
      session.activeDocId = null;
    }

    if (typeof parsed.activeRoadmapId === 'string' && parsed.activeRoadmapId.trim()) {
      session.activeRoadmapId = parsed.activeRoadmapId;
    } else if (parsed.activeRoadmapId === null) {
      session.activeRoadmapId = null;
    }

    if (
      parsed.roadmapSubTab === 'active' ||
      parsed.roadmapSubTab === 'create' ||
      parsed.roadmapSubTab === 'completed'
    ) {
      session.roadmapSubTab = parsed.roadmapSubTab;
    }

    if (
      parsed.activeLessonId &&
      typeof parsed.activeLessonId === 'object' &&
      typeof parsed.activeLessonId.roadmapId === 'string' &&
      Number.isInteger(parsed.activeLessonId.sessionIndex) &&
      parsed.activeLessonId.sessionIndex >= 0
    ) {
      session.activeLessonId = {
        roadmapId: parsed.activeLessonId.roadmapId,
        sessionIndex: parsed.activeLessonId.sessionIndex,
      };
    } else if (parsed.activeLessonId === null) {
      session.activeLessonId = null;
    }

    if (typeof parsed.updatedAt === 'number') {
      session.updatedAt = parsed.updatedAt;
    }
    return session;
  } catch {
    return {};
  }
}

/**
 * Merge partial fields into the persisted workspace session in localStorage.
 */
export function saveWorkspaceSession(patch = {}) {
  if (!patch || typeof patch !== 'object') return;
  const current = loadWorkspaceSession();
  const next = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  };

  // Never persist admin or invalid tabs
  if (next.activeTab && !VALID_PRIMARY_TABS.has(next.activeTab)) {
    next.activeTab = current.activeTab || 'upload';
  }

  safeWriteJson(SESSION_KEY, next);
}

/**
 * Clear persisted workspace session (e.g. on sign-out or account switch).
 */
export function clearWorkspaceSession() {
  safeRemoveKey(SESSION_KEY);
}

/**
 * Load all stored draft answers map from localStorage.
 */
export function loadAllExerciseDrafts() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    return safeParseJson(window.localStorage.getItem(DRAFTS_KEY), {});
  } catch {
    return {};
  }
}

/**
 * Load in-progress draft answers for a specific exercise/document ID.
 * Returns null if no draft exists.
 */
export function loadExerciseDraft(docId) {
  if (!docId || typeof docId !== 'string') return null;
  const all = loadAllExerciseDrafts();
  const entry = all[docId];
  if (!entry || typeof entry !== 'object') return null;
  return {
    userAnswers: entry.userAnswers && typeof entry.userAnswers === 'object' ? { ...entry.userAnswers } : {},
    hintLevels: entry.hintLevels && typeof entry.hintLevels === 'object' ? { ...entry.hintLevels } : {},
    assistedItems: entry.assistedItems && typeof entry.assistedItems === 'object' ? { ...entry.assistedItems } : {},
    updatedAt: Number(entry.updatedAt) || 0,
  };
}

/**
 * Save in-progress draft answers for an exercise/document ID.
 * If all answers/hints are empty, removes that draft cleanly.
 */
export function saveExerciseDraft(docId, draft = {}) {
  if (!docId || typeof docId !== 'string') return;
  const all = loadAllExerciseDrafts();

  if (!hasAnyDraftEntries(draft)) {
    if (all[docId]) {
      delete all[docId];
      safeWriteJson(DRAFTS_KEY, all);
    }
    return;
  }

  all[docId] = {
    userAnswers: draft.userAnswers && typeof draft.userAnswers === 'object' ? draft.userAnswers : {},
    hintLevels: draft.hintLevels && typeof draft.hintLevels === 'object' ? draft.hintLevels : {},
    assistedItems: draft.assistedItems && typeof draft.assistedItems === 'object' ? draft.assistedItems : {},
    updatedAt: Date.now(),
  };

  // Prune oldest entries beyond MAX_STORED_DRAFTS so localStorage stays lean
  const keys = Object.keys(all);
  if (keys.length > MAX_STORED_DRAFTS) {
    keys
      .sort((a, b) => (Number(all[a]?.updatedAt) || 0) - (Number(all[b]?.updatedAt) || 0))
      .slice(0, keys.length - MAX_STORED_DRAFTS)
      .forEach((oldKey) => {
        delete all[oldKey];
      });
  }

  safeWriteJson(DRAFTS_KEY, all);
}

/**
 * Remove a specific exercise's draft (called after submission/grading or exercise reset).
 */
export function clearExerciseDraft(docId) {
  if (!docId || typeof docId !== 'string') return;
  const all = loadAllExerciseDrafts();
  if (Object.prototype.hasOwnProperty.call(all, docId)) {
    delete all[docId];
    safeWriteJson(DRAFTS_KEY, all);
  }
}

/**
 * Remove all stored exercise drafts (e.g. when clearing workspace or signing out).
 */
export function clearAllExerciseDrafts() {
  safeRemoveKey(DRAFTS_KEY);
}
