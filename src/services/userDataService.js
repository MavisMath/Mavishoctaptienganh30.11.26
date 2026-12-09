import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  writeBatch,
  onSnapshot,
} from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { auth, db, isFirebaseReady } from './firebaseConfig.js';
import {
  DEFAULT_DECK_ID,
  normalizeFlashcard,
  normalizeFlashcardDeck,
  normalizeStoredDocument,
  normalizeSelfStudyState,
  normalizeStudyLog,
} from '../utils/storage.js';

import {
  ADMIN_EMAIL,
  TRIAL_DURATION_MS,
  VALID_PLANS,
  isAdminEmail,
  resolveUserAccess,
  normalizePlanId,
  normalizeTrialState,
  normalizeUsageState,
  getTodayYmd,
  getCurrentYm,
  getOrCreateDeviceId,
} from '../utils/planEntitlements.js';

export { ADMIN_EMAIL, isAdminEmail, resolveUserAccess };

// Firestore paths under users/{uid}/...
const usersColRef = () => collection(db, 'users');
const profileDocRef = (uid) => doc(db, 'users', uid, 'profile', 'main');
const userRootDocRef = (uid) => doc(db, 'users', uid);
const focusStatusDocRef = (uid) => doc(db, 'focusStatus', uid);
const flashcardsDocRef = (uid) => doc(db, 'users', uid, 'flashcards', 'store');
const mistakesDocRef = (uid) => doc(db, 'users', uid, 'mistakes', 'store');
const selfStudyDocRef = (uid) => doc(db, 'users', uid, 'selfStudy', 'store');
const studyLogsColRef = (uid) => collection(db, 'users', uid, 'studyLogs');
const studyLogDocRef = (uid, dateStr) => doc(db, 'users', uid, 'studyLogs', dateStr);
const roadmapsColRef = (uid) => collection(db, 'users', uid, 'roadmaps');
const roadmapDocRef = (uid, roadmapId) => doc(db, 'users', uid, 'roadmaps', roadmapId);
const dayContentsColRef = (uid, roadmapId) =>
  collection(db, 'users', uid, 'roadmaps', roadmapId, 'dayContents');
const dayContentDocRef = (uid, roadmapId, dayNumber) =>
  doc(db, 'users', uid, 'roadmaps', roadmapId, 'dayContents', String(dayNumber));
const dayExerciseDocRef = (uid, roadmapId, sessionIndex) =>
  doc(db, 'users', uid, 'roadmaps', roadmapId, 'dayExercises', `day_${sessionIndex}`);
const worksheetCacheDocRef = (uid, contentHash) =>
  doc(db, 'users', uid, 'worksheetCache', contentHash);
const roadmapTemplatesColRef = () => collection(db, 'roadmap_templates');
const roadmapTemplateDocRef = (templateId) => doc(db, 'roadmap_templates', templateId);
const roadmapTemplateDayContentsColRef = (templateId) =>
  collection(db, 'roadmap_templates', templateId, 'dayContents');
const roadmapTemplateDayContentDocRef = (templateId, dayNumber) =>
  doc(db, 'roadmap_templates', templateId, 'dayContents', String(dayNumber));
const communityPostsColRef = () => collection(db, 'community_posts');
const communityPostDocRef = (postId) => doc(db, 'community_posts', postId);
const ecosystemConfigDocRef = () => doc(db, 'app_config', 'ecosystem');
const feedbacksColRef = () => collection(db, 'feedbacks');
const feedbackDocRef = (feedbackId) => doc(db, 'feedbacks', feedbackId);
const lessonPageImageDocRef = (imageDocId) => doc(db, 'lesson_page_images', imageDocId);

function safeTimestampMs(iso) {
  const t = Date.parse(iso || '');
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Strips heavy binary/base64 blobs (PDF images, audio blobs, massive fullText) before storing
 * a roadmap day's parsed exercise JSON in Firestore (keeping docs tiny & fast across devices).
 */
export function compactDayExerciseForCloud(docRecord) {
  if (!docRecord || typeof docRecord !== 'object') return null;
  const src = docRecord.sourcePreview || null;
  return {
    id: docRecord.id,
    createdAt: docRecord.createdAt || new Date().toISOString(),
    updatedAt: docRecord.updatedAt || new Date().toISOString(),
    isRoadmapDay: true,
    lessonType: docRecord.lessonType || '',
    sessionUnitTitle: docRecord.sessionUnitTitle || '',
    ragVerified: Boolean(docRecord.ragVerified),
    verifiedWithAnswerKey: Boolean(docRecord.verifiedWithAnswerKey),
    audioAttachment: docRecord.audioAttachment || null,
    sourcePreview: src
      ? {
          type: src.type || 'pdf',
          fileName: src.fileName || '',
          text: String(src.text || '').slice(0, 30000),
          images: [], // Keep heavy page base64 images strictly local in IndexedDB
          ...(Array.isArray(src.pageNumbers) && src.pageNumbers.length > 0
            ? { pageNumbers: src.pageNumbers }
            : {}),
          ...(Array.isArray(src.cloudPageImages) && src.cloudPageImages.length > 0
            ? {
                cloudPageImages: src.cloudPageImages
                  .filter((ref) => ref && ref.docId)
                  .map((ref) => ({
                    docId: String(ref.docId).trim(),
                    pageNumber: Number(ref.pageNumber) || 1,
                  })),
              }
            : {}),
          ...(src.pdfStartPage != null ? { pdfStartPage: Number(src.pdfStartPage) } : {}),
          ...(src.pdfEndPage != null ? { pdfEndPage: Number(src.pdfEndPage) } : {}),
          ...(src.bookStartPage != null ? { bookStartPage: Number(src.bookStartPage) } : {}),
          ...(src.bookEndPage != null ? { bookEndPage: Number(src.bookEndPage) } : {}),
          ...(src.cloudTextOnly ? { cloudTextOnly: true } : {}),
        }
      : null,
    ragContext: docRecord.ragContext
      ? {
          totalPdfPages: docRecord.ragContext.totalPdfPages || null,
          detectedAnswerKeyPages: docRecord.ragContext.detectedAnswerKeyPages || [],
          passageContext: String(docRecord.ragContext.passageContext || '').slice(0, 4000),
          answerKeyContext: String(docRecord.ragContext.answerKeyContext || '').slice(0, 4000),
          fullText: '',
        }
      : null,
    worksheet: docRecord.worksheet || null,
    userAnswers: docRecord.userAnswers || {},
    hintLevels: docRecord.hintLevels || {},
    assistedItems: docRecord.assistedItems || {},
    gradedResult: docRecord.gradedResult || null,
  };
}

/**
 * Strips heavy local blobs from roadmap schedule metadata before writing to Firestore.
 */
export function compactRoadmapForCloud(roadmap) {
  if (!roadmap || typeof roadmap !== 'object' || !roadmap.id) return null;
  // Keep coverThumb only if tiny (< 35 KB), otherwise drop to keep Firestore light
  const safeThumb =
    typeof roadmap.coverThumb === 'string' && roadmap.coverThumb.length <= 35000
      ? roadmap.coverThumb
      : '';

  return {
    id: roadmap.id,
    title: roadmap.title || 'Lộ trình học sách PDF',
    subject: roadmap.subject || 'Tổng hợp',
    startDate: roadmap.startDate || '',
    totalDays: Number(roadmap.totalDays) || 30,
    studyWeekdays: Array.isArray(roadmap.studyWeekdays) ? roadmap.studyWeekdays : [1, 2, 3, 4, 5],
    fileName: roadmap.fileName || 'Sach.pdf',
    fileSize: Number(roadmap.fileSize) || 0,
    totalPages: Number(roadmap.totalPages) || 1,
    pageOffset: Number.isFinite(Number(roadmap.pageOffset)) ? Math.round(Number(roadmap.pageOffset)) : 0,
    coverThumb: safeThumb,
    defaultAudioAttachment: roadmap.defaultAudioAttachment || null,
    folderAudioLibrary: Array.isArray(roadmap.folderAudioLibrary)
      ? roadmap.folderAudioLibrary.map((tr) => ({
          audioId: tr.audioId,
          fileName: tr.fileName,
          fileSize: Number(tr.fileSize) || 0,
        }))
      : [],
    aiSplit: Boolean(roadmap.aiSplit),
    cloudTextReady: Boolean(roadmap.cloudTextReady),
    cloudSyncedDaysCount: Number(roadmap.cloudSyncedDaysCount) || 0,
    cloudSyncedAt: roadmap.cloudSyncedAt || '',
    isSampleTemplate: Boolean(roadmap.isSampleTemplate),
    sourceTemplateId: roadmap.sourceTemplateId || '',
    templateId: roadmap.templateId || '',
    templateUpdatedAt: roadmap.templateUpdatedAt || '',
    sessions: Array.isArray(roadmap.sessions) ? roadmap.sessions : [],
    createdAt: roadmap.createdAt || new Date().toISOString(),
    updatedAt: roadmap.updatedAt || new Date().toISOString(),
  };
}

// =========================================================================
// PURE DETERMINISTIC GUEST MERGE HELPERS (Never loses local or cloud progress)
// =========================================================================

export function mergeStats(remoteStats, guestStats) {
  const r = remoteStats || {};
  const g = guestStats || {};
  const rDate = r.lastActiveDate || null;
  const gDate = g.lastActiveDate || null;
  const latestDate =
    rDate && gDate ? (rDate >= gDate ? rDate : gDate) : rDate || gDate || null;

  return {
    xp: Math.max(Number(r.xp) || 0, Number(g.xp) || 0),
    streak: Math.max(Number(r.streak) || 1, Number(g.streak) || 1),
    completedCount: Math.max(Number(r.completedCount) || 0, Number(g.completedCount) || 0),
    lastActiveDate: latestDate,
  };
}

export function mergeFlashcardDecks(remoteDecks = [], guestDecks = []) {
  const byId = new Map();
  const byLowerName = new Map();

  for (const raw of [...(remoteDecks || []), ...(guestDecks || [])]) {
    const deck = normalizeFlashcardDeck(raw);
    if (!deck) continue;
    const nameKey = deck.name.toLowerCase();
    if (byId.has(deck.id)) continue;
    if (byLowerName.has(nameKey)) continue;
    byId.set(deck.id, deck);
    byLowerName.set(nameKey, deck);
  }

  return Array.from(byId.values()).sort(
    (a, b) => safeTimestampMs(b.created_at) - safeTimestampMs(a.created_at)
  );
}

export function mergeFlashcards(remoteCards = [], guestCards = [], mergedDecks = []) {
  // Map guest deck names to surviving merged deck IDs in case duplicate deck names collapsed
  const deckIdByName = new Map(
    mergedDecks.map((d) => [d.name.toLowerCase(), d.id])
  );
  const validDeckIds = new Set(mergedDecks.map((d) => d.id));

  const map = new Map();
  const ingest = (rawCard) => {
    const card = normalizeFlashcard(rawCard, mergedDecks);
    if (!card) return;

    let resolvedDeckId = card.deckId || DEFAULT_DECK_ID;
    if (resolvedDeckId !== DEFAULT_DECK_ID && !validDeckIds.has(resolvedDeckId)) {
      const byName = deckIdByName.get((card.deck_name || '').toLowerCase());
      resolvedDeckId = byName || DEFAULT_DECK_ID;
    }
    const cleanCard = normalizeFlashcard({ ...card, deckId: resolvedDeckId }, mergedDecks);
    if (!cleanCard) return;

    const key = `${cleanCard.deckId}::${cleanCard.word.toLowerCase()}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, cleanCard);
      return;
    }

    // Keep highest SRS mastery & richest phonetic/meaning/example metadata
    const keepMastered = existing.status === 'mastered' || cleanCard.status === 'mastered';
    const bestSrsLevel = Math.max(existing.srsLevel || 0, cleanCard.srsLevel || 0);
    const bestNextReview =
      safeTimestampMs(existing.nextReviewAt) >= safeTimestampMs(cleanCard.nextReviewAt)
        ? existing.nextReviewAt
        : cleanCard.nextReviewAt;
    const bestLastReviewed =
      safeTimestampMs(existing.lastReviewedAt) >= safeTimestampMs(cleanCard.lastReviewedAt)
        ? existing.lastReviewedAt
        : cleanCard.lastReviewedAt;

    map.set(
      key,
      normalizeFlashcard(
        {
          ...existing,
          lang: existing.lang || cleanCard.lang,
          phonetic: existing.phonetic || cleanCard.phonetic,
          sinoVietnamese: existing.sinoVietnamese || cleanCard.sinoVietnamese,
          partOfSpeech: existing.partOfSpeech || cleanCard.partOfSpeech,
          meaning_vi:
            existing.meaning_vi && existing.meaning_vi !== 'Chưa có nghĩa tiếng Việt'
              ? existing.meaning_vi
              : cleanCard.meaning_vi,
          explanation: existing.explanation || cleanCard.explanation,
          example: existing.example || cleanCard.example,
          exampleVi: existing.exampleVi || cleanCard.exampleVi,
          status: keepMastered ? 'mastered' : 'learning',
          srsLevel: bestSrsLevel,
          nextReviewAt: bestNextReview,
          lastReviewedAt: bestLastReviewed,
          isEnriching: false,
        },
        mergedDecks
      )
    );
  };

  (remoteCards || []).forEach(ingest);
  (guestCards || []).forEach(ingest);

  return Array.from(map.values()).sort(
    (a, b) => safeTimestampMs(b.created_at) - safeTimestampMs(a.created_at)
  );
}

export function mergeMistakes(remoteMistakes = [], guestMistakes = []) {
  const byKey = new Map();

  for (const m of [...(remoteMistakes || []), ...(guestMistakes || [])]) {
    if (!m || typeof m !== 'object') continue;
    const key = m.dedupeKey || m.id;
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, m);
      continue;
    }
    const prevTime = safeTimestampMs(prev.updatedAt);
    const curTime = safeTimestampMs(m.updatedAt);
    const newer = curTime > prevTime ? m : prev;
    byKey.set(key, {
      ...newer,
      mastered: Boolean(prev.mastered || m.mastered),
    });
  }

  return Array.from(byKey.values()).sort(
    (a, b) => safeTimestampMs(b.updatedAt) - safeTimestampMs(a.updatedAt)
  );
}

export function mergeRoadmaps(remoteRoadmaps = [], guestRoadmaps = []) {
  const byId = new Map();

  for (const rm of [...(remoteRoadmaps || []), ...(guestRoadmaps || [])]) {
    if (!rm || typeof rm !== 'object' || !rm.id) continue;
    const prev = byId.get(rm.id);
    if (!prev) {
      byId.set(rm.id, rm);
      continue;
    }

    // Merge session-level progress (never lose completed days or scores)
    const prevMap = new Map((prev.sessions || []).map((s) => [s.sessionIndex, s]));
    const curMap = new Map((rm.sessions || []).map((s) => [s.sessionIndex, s]));
    const allIndices = Array.from(new Set([...prevMap.keys(), ...curMap.keys()])).sort(
      (a, b) => a - b
    );

    const prevTime = safeTimestampMs(prev.updatedAt);
    const curTime = safeTimestampMs(rm.updatedAt);
    const newer = curTime > prevTime ? rm : prev;

    const mergedSessions = allIndices.map((idx) => {
      const a = prevMap.get(idx);
      const b = curMap.get(idx);
      if (!a) return b;
      if (!b) return a;
      const base = curTime > prevTime ? b : a;
      const bestScore =
        typeof base.lastScore === 'number'
          ? base.lastScore
          : typeof a.lastScore === 'number'
            ? a.lastScore
            : b.lastScore ?? null;
      return {
        ...base,
        completed: Boolean(a.completed || b.completed),
        cached: Boolean(a.cached || b.cached),
        lastScore: bestScore,
        matched_audio_files:
          Array.isArray(base.matched_audio_files) && base.matched_audio_files.length > 0
            ? base.matched_audio_files
            : a.matched_audio_files || b.matched_audio_files || [],
      };
    });

    byId.set(rm.id, {
      ...newer,
      pageOffset: Number.isFinite(Number(newer.pageOffset))
        ? Math.round(Number(newer.pageOffset))
        : Number.isFinite(Number(prev.pageOffset))
          ? Math.round(Number(prev.pageOffset))
          : 0,
      coverThumb: newer.coverThumb || prev.coverThumb || rm.coverThumb || '',
      cloudTextReady: Boolean(prev.cloudTextReady || rm.cloudTextReady || newer.cloudTextReady),
      cloudSyncedDaysCount: Math.max(
        Number(prev.cloudSyncedDaysCount) || 0,
        Number(rm.cloudSyncedDaysCount) || 0,
        Number(newer.cloudSyncedDaysCount) || 0
      ),
      cloudSyncedAt: newer.cloudSyncedAt || prev.cloudSyncedAt || rm.cloudSyncedAt || '',
      isSampleTemplate: Boolean(newer.isSampleTemplate || prev.isSampleTemplate || rm.isSampleTemplate),
      sourceTemplateId: newer.sourceTemplateId || prev.sourceTemplateId || rm.sourceTemplateId || '',
      templateId: newer.templateId || prev.templateId || rm.templateId || '',
      templateUpdatedAt: newer.templateUpdatedAt || prev.templateUpdatedAt || rm.templateUpdatedAt || '',
      folderAudioLibrary:
        Array.isArray(newer.folderAudioLibrary) && newer.folderAudioLibrary.length > 0
          ? newer.folderAudioLibrary
          : prev.folderAudioLibrary || rm.folderAudioLibrary || [],
      sessions: mergedSessions,
    });
  }

  return Array.from(byId.values()).sort(
    (a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt)
  );
}

// =========================================================================
// FIRESTORE READ / WRITE OPERATIONS FOR users/{uid}/...
// =========================================================================

export async function syncDailyFocusStatus(uid, statusPayload) {
  if (!uid || !statusPayload) return false;
  const record = {
    uid: String(uid).trim(),
    date: String(statusPayload.date || '').slice(0, 10),
    status: statusPayload.unlocked ? 'UNLOCKED' : 'LOCKED',
    reason: String(statusPayload.reason || '').trim(),
    vocabReviewedToday: Number(statusPayload.vocabReviewedToday) || 0,
    vocabGoal: Math.max(1, Number(statusPayload.vocabGoal) || 10),
    roadmapCompletedToday: Boolean(statusPayload.roadmapCompletedToday),
    manualUnlocked: Boolean(statusPayload.manualUnlocked),
    updatedAt: new Date().toISOString(),
  };

  let ok = false;

  // 1. Sync to Firestore (focusStatus/{uid} + users/{uid}/profile/main.dailyFocus) when signed in
  if (isFirebaseReady && db && auth?.currentUser && auth.currentUser.uid === uid) {
    try {
      await Promise.all([
        setDoc(focusStatusDocRef(uid), record, { merge: true }),
        setDoc(profileDocRef(uid), { dailyFocus: record, updatedAt: record.updatedAt }, { merge: true }),
      ]);
      ok = true;
    } catch (err) {
      console.warn('[userDataService] Không thể ghi focusStatus lên Firestore:', err);
    }
  }

  // 2. Also mirror via POST /api/daily-status so local dev / immediate Shortcuts testing works right away
  try {
    const res = await fetch('/api/daily-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
    if (res.ok) ok = true;
  } catch {
    // ignore offline
  }

  return ok;
}

export async function saveUserProfileGroup(uid, profile, stats, options = {}) {
  if (!isFirebaseReady || !db || !uid) return false;
  try {
    if (auth?.currentUser && auth.currentUser.uid === uid && profile?.displayName) {
      updateProfile(auth.currentUser, {
        displayName: String(profile.displayName).trim(),
      }).catch(() => {});
    }

    const nowIso = new Date().toISOString();
    const email = String(profile?.email || auth?.currentUser?.email || '').trim();
    const safeStats = stats || { xp: 0, streak: 1, lastActiveDate: null, completedCount: 0 };
    const totalExercises = Math.max(
      Number(profile?.totalExercises) || 0,
      Number(safeStats.completedCount) || 0
    );

    const payload = {
      uid,
      email,
      displayName: String(profile?.displayName || 'Học viên Thamie').trim(),
      photoURL: String(profile?.photoURL || auth?.currentUser?.photoURL || '').trim(),
      studyGoal: String(profile?.studyGoal || 'IELTS 7.0').trim(),
      dailyVocabGoal: Math.max(5, Math.min(100, Number(profile?.dailyVocabGoal) || 10)),
      stats: safeStats,
      lastActive: nowIso,
      totalExercises,
      updatedAt: nowIso,
    };

    // Only write governed account flags on initial account creation (or Admin),
    // ensuring strict Firestore Security Rules never reject routine profile updates!
    if (options.includeAccountFlags) {
      const adminUser = isAdminEmail(email);
      const resolvedPlan = normalizePlanId(profile?.plan, profile?.tier, adminUser);
      payload.role = adminUser ? 'admin' : 'user';
      payload.plan = adminUser ? 'premium' : resolvedPlan;
      payload.tier = adminUser || resolvedPlan === 'pro' || resolvedPlan === 'premium' ? 'pro' : 'free';
      payload.isBanned = adminUser ? false : Boolean(profile?.isBanned);
      payload.trial = normalizeTrialState(profile?.trial);
      payload.usage = normalizeUsageState(profile?.usage);
    } else if (options.includeUsageOnly && profile?.usage) {
      payload.usage = normalizeUsageState(profile.usage);
    }

    await Promise.all([
      setDoc(profileDocRef(uid), payload, { merge: true }),
      setDoc(userRootDocRef(uid), payload, { merge: true }),
    ]);
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu profile lên Firestore:', err);
    return false;
  }
}

/**
 * Activates the one-time 24-hour Free Pro Trial for a signed-in Free account.
 * Strictly guarded by Firestore Security Rules (`prevPlan == 'free' && prevTrialUsed == false`).
 */
export async function activateUserTrial24h(uid, currentProfile = null) {
  if (!uid) {
    throw new Error('Vui lòng đăng nhập tài khoản trước khi kích hoạt Dùng thử 24h.');
  }
  const existingTrial = normalizeTrialState(currentProfile?.trial);
  if (existingTrial.used) {
    throw new Error('Tài khoản này đã sử dụng lượt Dùng thử Pro 24h trước đó.');
  }

  const nowMs = Date.now();
  const startedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + TRIAL_DURATION_MS).toISOString();
  const nextTrial = {
    used: true,
    startedAt,
    expiresAt,
    booksUsed: 0,
  };

  const patch = {
    plan: 'trial',
    trial: nextTrial,
    updatedAt: startedAt,
  };

  if (isFirebaseReady && db) {
    await Promise.all([
      setDoc(userRootDocRef(uid), patch, { merge: true }),
      setDoc(profileDocRef(uid), patch, { merge: true }),
    ]);
  }

  return patch;
}

/**
 * Monotonically records 1 AI usage turn for the current day (`YYYY-MM-DD`) in Firestore.
 * Compatible with strict Firestore Security Rules (`dailyAiCount` increments +1 or rolls over on new date).
 */
export async function recordUserAiUsage(uid, currentUsage = null) {
  const now = new Date();
  const today = getTodayYmd(now);
  const ym = getCurrentYm(now);
  const base = normalizeUsageState(currentUsage, now);
  const deviceId = getOrCreateDeviceId();
  const activeDevices = Array.from(new Set([...(base.activeDevices || []), deviceId])).slice(-6);

  const nextUsage = {
    dailyAiCount: (base.lastDailyReset === today ? base.dailyAiCount : 0) + 1,
    lastDailyReset: today,
    monthlyBooksCount: base.lastMonthlyReset === ym ? base.monthlyBooksCount : 0,
    lastMonthlyReset: ym,
    activeDevices,
  };

  if (isFirebaseReady && db && uid) {
    const patch = { usage: nextUsage, lastActive: now.toISOString(), updatedAt: now.toISOString() };
    await Promise.all([
      setDoc(userRootDocRef(uid), patch, { merge: true }),
      setDoc(profileDocRef(uid), patch, { merge: true }),
    ]).catch((err) => {
      console.warn('[userDataService] Lỗi cập nhật usage AI lên Firestore:', err);
    });
  }

  return nextUsage;
}

/**
 * Monotonically records 1 newly created Study Roadmap book (increments `usage.monthlyBooksCount`
 * and `trial.booksUsed` when in Trial 24h mode).
 */
export async function recordUserRoadmapBookCreated(
  uid,
  { currentUsage = null, currentTrial = null, isTrialMode = false } = {}
) {
  const now = new Date();
  const today = getTodayYmd(now);
  const ym = getCurrentYm(now);
  const baseUsage = normalizeUsageState(currentUsage, now);
  const baseTrial = normalizeTrialState(currentTrial);
  const deviceId = getOrCreateDeviceId();
  const activeDevices = Array.from(new Set([...(baseUsage.activeDevices || []), deviceId])).slice(-6);

  const nextUsage = {
    dailyAiCount: baseUsage.lastDailyReset === today ? baseUsage.dailyAiCount : 0,
    lastDailyReset: today,
    monthlyBooksCount: (baseUsage.lastMonthlyReset === ym ? baseUsage.monthlyBooksCount : 0) + 1,
    lastMonthlyReset: ym,
    activeDevices,
  };

  const nextTrial = isTrialMode
    ? { ...baseTrial, booksUsed: (baseTrial.booksUsed || 0) + 1 }
    : baseTrial;

  const patch = {
    usage: nextUsage,
    ...(isTrialMode ? { trial: nextTrial } : {}),
    lastActive: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  if (isFirebaseReady && db && uid) {
    await Promise.all([
      setDoc(userRootDocRef(uid), patch, { merge: true }),
      setDoc(profileDocRef(uid), patch, { merge: true }),
    ]).catch((err) => {
      console.warn('[userDataService] Lỗi cập nhật số sách lộ trình lên Firestore:', err);
    });
  }

  return { usage: nextUsage, trial: nextTrial };
}

/**
 * Subscribes to real-time plan, trial, usage & Admin control flags on `users/{uid}`
 * so plan upgrades, Trial activation, usage telemetry & bans take effect immediately.
 */
export function subscribeUserAccountControl(uid, callback) {
  if (!isFirebaseReady || !db || !uid || typeof callback !== 'function') {
    return () => {};
  }
  return onSnapshot(
    userRootDocRef(uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() || {};
      const email = String(data.email || auth?.currentUser?.email || '').trim();
      const adminAccount = isAdminEmail(email);
      const resolvedPlan = normalizePlanId(data.plan, data.tier, adminAccount);
      callback({
        role: adminAccount ? 'admin' : data.role || 'user',
        plan: resolvedPlan,
        tier: adminAccount || resolvedPlan === 'pro' || resolvedPlan === 'premium' ? 'pro' : 'free',
        isBanned: adminAccount ? false : Boolean(data.isBanned),
        trial: normalizeTrialState(data.trial),
        usage: normalizeUsageState(data.usage),
      });
    },
    () => {
      // Ignore transient listener errors cleanly
    }
  );
}

/**
 * Records exercise completion & fresh lastActive timestamp directly onto users/{uid}
 * for accurate real-time Admin Dashboard telemetry.
 */
export async function recordUserExerciseActivity(uid, { profile, stats }) {
  if (!isFirebaseReady || !db || !uid) return false;
  try {
    const nowIso = new Date().toISOString();
    const email = String(profile?.email || auth?.currentUser?.email || '').trim();
    const totalExercises = Math.max(
      Number(profile?.totalExercises) || 0,
      Number(stats?.completedCount) || 0
    );

    const patch = {
      uid,
      email,
      displayName: String(profile?.displayName || auth?.currentUser?.displayName || 'Học viên Thamie').trim(),
      photoURL: String(profile?.photoURL || auth?.currentUser?.photoURL || '').trim(),
      lastActive: nowIso,
      totalExercises,
      stats: stats || { xp: 0, streak: 1, lastActiveDate: null, completedCount: totalExercises },
      updatedAt: nowIso,
    };

    await Promise.all([
      setDoc(userRootDocRef(uid), patch, { merge: true }),
      setDoc(profileDocRef(uid), patch, { merge: true }),
    ]);
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi cập nhật hoạt động bài tập lên Firestore:', err);
    return false;
  }
}

/**
 * Admin-only: Fetches all registered user records from `users` collection sorted by lastActive desc.
 */
export async function fetchAllUsersForAdmin() {
  if (!isFirebaseReady || !db) {
    return { users: [], error: 'Firebase chưa được khởi tạo.' };
  }
  const currentEmail = auth?.currentUser?.email || '';
  if (!isAdminEmail(currentEmail)) {
    return { users: [], error: 'Bạn không có quyền truy cập trang Quản trị.' };
  }

  try {
    const snap = await getDocs(usersColRef());
    const users = [];
    snap.forEach((d) => {
      const data = d.data() || {};
      const email = String(data.email || '').trim();
      const adminRow = isAdminEmail(email);
      const resolvedPlan = normalizePlanId(data.plan, data.tier, adminRow);
      users.push({
        uid: data.uid || d.id,
        email,
        displayName: String(data.displayName || email.split('@')[0] || 'Học viên Thamie').trim(),
        photoURL: String(data.photoURL || '').trim(),
        studyGoal: String(data.studyGoal || '').trim(),
        lastActive: data.lastActive || data.updatedAt || data.createdAt || null,
        createdAt: data.createdAt || null,
        totalExercises: Math.max(
          Number(data.totalExercises) || 0,
          Number(data.stats?.completedCount) || 0
        ),
        xp: Number(data.stats?.xp) || 0,
        streak: Number(data.stats?.streak) || 1,
        role: adminRow ? 'admin' : data.role || 'user',
        plan: resolvedPlan,
        tier: resolvedPlan === 'pro' || resolvedPlan === 'premium' || adminRow ? 'pro' : 'free',
        trial: normalizeTrialState(data.trial),
        usage: normalizeUsageState(data.usage),
        isBanned: adminRow ? false : Boolean(data.isBanned),
      });
    });

    users.sort((a, b) => safeTimestampMs(b.lastActive) - safeTimestampMs(a.lastActive));
    return { users, error: '' };
  } catch (err) {
    const code = String(err?.code || '').toLowerCase();
    if (code === 'permission-denied') {
      return {
        users: [],
        error: 'PERMISSION_DENIED',
      };
    }
    return {
      users: [],
      error: err?.message || 'Không thể tải danh sách người dùng từ Firestore.',
    };
  }
}

/**
 * Admin-only: Updates a user's `plan` ('free' | 'trial' | 'pro' | 'premium') or `isBanned` (boolean) on Firestore immediately.
 */
export async function adminUpdateUserControl(targetUid, patch = {}) {
  if (!isFirebaseReady || !db || !targetUid) {
    throw new Error('Không thể cập nhật: thiếu kết nối Firestore hoặc UID.');
  }
  if (!isAdminEmail(auth?.currentUser?.email)) {
    throw new Error('Chỉ Quản trị viên mới được phép thay đổi quyền người dùng.');
  }

  const nowIso = new Date().toISOString();
  const safePatch = { updatedAt: nowIso };
  if (patch.plan && VALID_PLANS.includes(patch.plan)) {
    safePatch.plan = patch.plan;
    safePatch.tier = patch.plan === 'pro' || patch.plan === 'premium' ? 'pro' : 'free';
    if (patch.plan === 'trial') {
      safePatch.trial = {
        used: true,
        startedAt: nowIso,
        expiresAt: new Date(Date.now() + TRIAL_DURATION_MS).toISOString(),
        booksUsed: 0,
      };
    }
  } else if (patch.tier === 'free' || patch.tier === 'pro') {
    safePatch.tier = patch.tier;
    safePatch.plan = patch.tier;
  }
  if (typeof patch.isBanned === 'boolean') {
    safePatch.isBanned = patch.isBanned;
  }

  await Promise.all([
    setDoc(userRootDocRef(targetUid), safePatch, { merge: true }),
    setDoc(profileDocRef(targetUid), safePatch, { merge: true }),
  ]);
  return true;
}

/**
 * Cloud Worksheet Content-Hash Cache (`users/{uid}/worksheetCache/{hash}` — 0 AI tokens on re-open!)
 */
export async function loadCachedWorksheetFromCloud(uid, contentHash) {
  if (!isFirebaseReady || !db || !uid || !contentHash) return null;
  try {
    const snap = await getDoc(worksheetCacheDocRef(uid, contentHash));
    if (!snap.exists()) return null;
    return snap.data()?.worksheet || null;
  } catch {
    return null;
  }
}

export async function saveCachedWorksheetToCloud(uid, contentHash, worksheet) {
  if (!isFirebaseReady || !db || !uid || !contentHash || !worksheet) return false;
  try {
    await setDoc(
      worksheetCacheDocRef(uid, contentHash),
      {
        contentHash,
        worksheet,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function saveUserFlashcardsGroup(uid, cards = [], decks = []) {
  if (!isFirebaseReady || !db || !uid) return false;
  try {
    const cleanDecks = (decks || []).map(normalizeFlashcardDeck).filter(Boolean);
    const cleanCards = (cards || []).map((c) => normalizeFlashcard(c, cleanDecks)).filter(Boolean);

    await setDoc(
      flashcardsDocRef(uid),
      {
        decks: cleanDecks,
        cards: cleanCards,
        count: cleanCards.length,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu flashcards lên Firestore:', err);
    return false;
  }
}

export function mergeSelfStudyState(remoteRaw = null, guestRaw = null) {
  const r = normalizeSelfStudyState(remoteRaw);
  const g = normalizeSelfStudyState(guestRaw);
  const seen = new Set();
  const mergedTracks = [];
  for (const tr of [...(r.customTracks || []), ...(g.customTracks || [])]) {
    const key = `${tr.category}::${tr.videoId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    mergedTracks.push(tr);
  }
  const actualStudySeconds = Math.max(r.actualStudySeconds || 0, g.actualStudySeconds || 0);
  return normalizeSelfStudyState({
    date: r.date,
    actualStudySeconds,
    actualStudyMinutes: Math.floor(actualStudySeconds / 60),
    completedPomodorosToday: Math.max(
      r.completedPomodorosToday || 0,
      g.completedPomodorosToday || 0
    ),
    repeatMode: remoteRaw?.repeatMode ? r.repeatMode : g.repeatMode,
    volume: remoteRaw?.volume !== undefined ? r.volume : g.volume,
    customTracks: mergedTracks,
  });
}

export async function saveUserSelfStudyGroup(uid, selfStudyState) {
  if (!isFirebaseReady || !db || !uid) return false;
  try {
    const clean = normalizeSelfStudyState(selfStudyState);
    await setDoc(
      selfStudyDocRef(uid),
      {
        ...clean,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu selfStudy lên Firestore:', err);
    return false;
  }
}

export function mergeStudyLogsMap(remoteMap = {}, guestMap = {}) {
  const merged = {};
  const allDates = new Set([
    ...Object.keys(remoteMap || {}),
    ...Object.keys(guestMap || {}),
  ]);
  for (const d of allDates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const r = remoteMap?.[d] ? normalizeStudyLog(remoteMap[d], d) : null;
    const g = guestMap?.[d] ? normalizeStudyLog(guestMap[d], d) : null;
    if (r && !g) {
      merged[d] = r;
    } else if (g && !r) {
      merged[d] = g;
    } else if (r && g) {
      const newer = safeTimestampMs(g.updatedAt) > safeTimestampMs(r.updatedAt) ? g : r;
      merged[d] = normalizeStudyLog(
        {
          ...newer,
          actualStudyMinutes: Math.max(r.actualStudyMinutes || 0, g.actualStudyMinutes || 0),
          note: newer.note || r.note || g.note || '',
        },
        d
      );
    }
  }
  return merged;
}

export async function saveStudyLogToCloud(uid, log) {
  if (!isFirebaseReady || !db || !uid || !log?.date) return false;
  try {
    const clean = normalizeStudyLog(log, log.date);
    await setDoc(studyLogDocRef(uid, clean.date), clean, { merge: true });
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu nhật ký buổi học lên Firestore:', err);
    return false;
  }
}

export async function saveStudyLogsBatchToCloud(uid, logsMap = {}) {
  if (!isFirebaseReady || !db || !uid || !logsMap) return false;
  const entries = Object.values(logsMap).filter((l) => l && /^\d{4}-\d{2}-\d{2}$/.test(l.date));
  if (entries.length === 0) return false;
  try {
    const batch = writeBatch(db);
    entries.forEach((item) => {
      const clean = normalizeStudyLog(item, item.date);
      batch.set(studyLogDocRef(uid, clean.date), clean, { merge: true });
    });
    await batch.commit();
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi đồng bộ loạt nhật ký học lên Firestore:', err);
    return false;
  }
}

export async function saveUserMistakesGroup(uid, mistakes = []) {
  if (!isFirebaseReady || !db || !uid) return false;
  try {
    await setDoc(
      mistakesDocRef(uid),
      {
        items: Array.isArray(mistakes) ? mistakes : [],
        count: Array.isArray(mistakes) ? mistakes.length : 0,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu mistakes lên Firestore:', err);
    return false;
  }
}

export async function saveUserRoadmapToCloud(uid, roadmap) {
  if (!isFirebaseReady || !db || !uid || !roadmap?.id) return false;
  try {
    const compact = compactRoadmapForCloud(roadmap);
    if (!compact) return false;
    await setDoc(roadmapDocRef(uid, compact.id), compact, { merge: true });
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu roadmap lên Firestore:', err);
    return false;
  }
}

export async function saveUserRoadmapsBatchToCloud(uid, roadmaps = []) {
  if (!isFirebaseReady || !db || !uid || !Array.isArray(roadmaps) || roadmaps.length === 0) {
    return false;
  }
  try {
    const batch = writeBatch(db);
    roadmaps.forEach((rm) => {
      const compact = compactRoadmapForCloud(rm);
      if (compact) {
        batch.set(roadmapDocRef(uid, compact.id), compact, { merge: true });
      }
    });
    await batch.commit();
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu danh sách roadmaps lên Firestore:', err);
    return false;
  }
}

export async function deleteUserRoadmapFromCloud(uid, roadmapId) {
  if (!isFirebaseReady || !db || !uid || !roadmapId) return false;
  try {
    // Delete both dayContents & legacy dayExercises subcollection docs cleanly alongside parent roadmap doc
    const dayContentsSnap = await getDocs(dayContentsColRef(uid, roadmapId));
    const legacyDayCol = collection(db, 'users', uid, 'roadmaps', roadmapId, 'dayExercises');
    const legacyDaySnap = await getDocs(legacyDayCol);

    const refsToDelete = [];
    dayContentsSnap.forEach((d) => refsToDelete.push(d.ref));
    legacyDaySnap.forEach((d) => refsToDelete.push(d.ref));
    refsToDelete.push(roadmapDocRef(uid, roadmapId));

    // Firestore writeBatch limit is 500 ops; chunk cleanly at 400
    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      refsToDelete.slice(i, i + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi xóa roadmap khỏi Firestore:', err);
    return false;
  }
}

function buildCloudDayContentPayload(roadmapId, dayNumber, entry = {}) {
  const payload = {
    roadmapId,
    dayNumber: Number(dayNumber),
    updatedAt: new Date().toISOString(),
  };
  if (entry.startPage !== undefined) payload.startPage = Number(entry.startPage) || 1;
  if (entry.endPage !== undefined) payload.endPage = Number(entry.endPage) || payload.startPage || 1;
  if (entry.unitTitle !== undefined) payload.unitTitle = String(entry.unitTitle || '').trim();
  if (typeof entry.rawText === 'string') {
    payload.rawText = entry.rawText.slice(0, 120000);
  }
  if (typeof entry.answerKeyContext === 'string' && entry.answerKeyContext.trim()) {
    payload.answerKeyContext = entry.answerKeyContext.slice(0, 14000);
  }
  if (entry.generatedLesson) {
    const compact = compactDayExerciseForCloud(entry.generatedLesson);
    if (compact) {
      payload.generatedLesson = compact;
    }
  }
  return payload;
}

/**
 * Saves a single day's rawText and/or generatedLesson into
 * `users/{uid}/roadmaps/{roadmapId}/dayContents/{dayNumber}` using `{ merge: true }`
 * so updating generatedLesson never wipes rawText and vice versa.
 */
export async function saveRoadmapDayContentToCloud(uid, roadmapId, dayNumber, entry = {}) {
  if (!isFirebaseReady || !db || !uid || !roadmapId || dayNumber == null) return false;
  try {
    const payload = buildCloudDayContentPayload(roadmapId, dayNumber, entry);
    await setDoc(dayContentDocRef(uid, roadmapId, dayNumber), payload, { merge: true });
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu dayContent lên Firestore:', err);
    return false;
  }
}

/**
 * Uploads multiple roadmap day contents (`rawText` + optional `generatedLesson`) in safe chunked batches
 * to `users/{uid}/roadmaps/{roadmapId}/dayContents/{dayNumber}` without hitting Firestore 1MB/doc or batch limits.
 */
export async function saveRoadmapDayContentsBatchToCloud(
  uid,
  roadmapId,
  items = [],
  onProgress = null
) {
  if (!isFirebaseReady || !db || !uid || !roadmapId || !Array.isArray(items) || items.length === 0) {
    return { syncedCount: 0, totalCount: Array.isArray(items) ? items.length : 0 };
  }

  const CHUNK_SIZE = 12;
  let syncedCount = 0;

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const slice = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((entry) => {
      if (!entry || entry.dayNumber == null) return;
      const payload = buildCloudDayContentPayload(roadmapId, entry.dayNumber, entry);
      batch.set(dayContentDocRef(uid, roadmapId, entry.dayNumber), payload, { merge: true });
    });
    await batch.commit();
    syncedCount += slice.length;
    if (typeof onProgress === 'function') {
      onProgress({
        phase: 'upload',
        completed: syncedCount,
        total: items.length,
      });
    }
  }

  return { syncedCount, totalCount: items.length };
}

/**
 * Reads `users/{uid}/roadmaps/{roadmapId}/dayContents/{dayNumber}` from Firestore
 * (returning both `rawText` and `generatedLesson`), with transparent fallback to legacy `dayExercises/day_{dayNumber}`.
 */
export async function loadRoadmapDayContentFromCloud(uid, roadmapId, dayNumber) {
  if (!isFirebaseReady || !db || !uid || !roadmapId || dayNumber == null) return null;
  try {
    const snap = await getDoc(dayContentDocRef(uid, roadmapId, dayNumber));
    const data = snap.exists() ? snap.data() || {} : null;

    let generatedLesson = data?.generatedLesson
      ? normalizeStoredDocument(data.generatedLesson)
      : null;

    // Backwards compatibility: check legacy dayExercises/day_{dayNumber} if dayContents doesn't have generatedLesson yet
    if (!generatedLesson) {
      try {
        const legacySnap = await getDoc(dayExerciseDocRef(uid, roadmapId, dayNumber));
        if (legacySnap.exists()) {
          const legacyRaw = legacySnap.data()?.documentRecord || null;
          if (legacyRaw) {
            generatedLesson = normalizeStoredDocument(legacyRaw);
          }
        }
      } catch {
        // ignore legacy lookup error
      }
    }

    if (!data && !generatedLesson) return null;

    const rawText = typeof data?.rawText === 'string' ? data.rawText : '';
    const answerKeyContext = typeof data?.answerKeyContext === 'string' ? data.answerKeyContext : '';

    // Enrich generatedLesson.sourcePreview.text with fuller rawText if available
    if (generatedLesson && rawText && (!generatedLesson.sourcePreview?.text || generatedLesson.sourcePreview.text.length < rawText.length)) {
      generatedLesson = {
        ...generatedLesson,
        sourcePreview: {
          ...(generatedLesson.sourcePreview || { type: 'pdf', fileName: '', images: [] }),
          text: rawText.slice(0, 30000),
        },
      };
    }

    return {
      roadmapId,
      dayNumber: Number(dayNumber),
      startPage: data?.startPage || null,
      endPage: data?.endPage || null,
      unitTitle: data?.unitTitle || '',
      rawText,
      answerKeyContext,
      generatedLesson,
      updatedAt: data?.updatedAt || null,
    };
  } catch (err) {
    console.warn('[userDataService] Lỗi tải dayContent từ Firestore:', err);
    return null;
  }
}

export async function saveRoadmapDayExerciseToCloud(
  uid,
  roadmapId,
  sessionIndex,
  docRecord,
  extraMeta = {}
) {
  if (!isFirebaseReady || !db || !uid || !roadmapId) return false;
  const compact = compactDayExerciseForCloud(docRecord);
  if (!compact) return false;

  const entry = {
    generatedLesson: compact,
    ...(extraMeta.startPage !== undefined ? { startPage: extraMeta.startPage } : {}),
    ...(extraMeta.endPage !== undefined ? { endPage: extraMeta.endPage } : {}),
    ...(extraMeta.unitTitle !== undefined ? { unitTitle: extraMeta.unitTitle } : {}),
    ...(typeof extraMeta.rawText === 'string' && extraMeta.rawText.trim()
      ? { rawText: extraMeta.rawText }
      : {}),
    ...(typeof extraMeta.answerKeyContext === 'string' && extraMeta.answerKeyContext.trim()
      ? { answerKeyContext: extraMeta.answerKeyContext }
      : {}),
  };

  return saveRoadmapDayContentToCloud(uid, roadmapId, sessionIndex, entry);
}

export async function loadRoadmapDayExerciseFromCloud(uid, roadmapId, sessionIndex) {
  const content = await loadRoadmapDayContentFromCloud(uid, roadmapId, sessionIndex);
  return content?.generatedLesson || null;
}

/**
 * Loads ALL dayContents (rawText + generatedLesson) for a user's roadmap from Firestore,
 * allowing Admin to publish/update a Sample Roadmap even from a device without the local PDF.
 */
export async function loadAllUserRoadmapDayContentsFromCloud(uid, roadmapId) {
  if (!isFirebaseReady || !db || !uid || !roadmapId) return {};
  try {
    const snap = await getDocs(dayContentsColRef(uid, roadmapId));
    const byDay = {};
    snap.forEach((d) => {
      const data = d.data() || {};
      const dayNum = Number(data.dayNumber || d.id);
      if (!Number.isFinite(dayNum) || dayNum <= 0) return;
      byDay[dayNum] = {
        dayNumber: dayNum,
        startPage: data.startPage || null,
        endPage: data.endPage || null,
        unitTitle: data.unitTitle || '',
        rawText: typeof data.rawText === 'string' ? data.rawText : '',
        answerKeyContext: typeof data.answerKeyContext === 'string' ? data.answerKeyContext : '',
        generatedLesson: data.generatedLesson ? normalizeStoredDocument(data.generatedLesson) : null,
      };
    });
    return byDay;
  } catch (err) {
    console.warn('[userDataService] Lỗi tải toàn bộ dayContents từ Firestore:', err);
    return {};
  }
}

// =========================================================================
// PUBLIC SAMPLE ROADMAPS (roadmap_templates) — ADMIN PUBLISH + GLOBAL SYNC
// =========================================================================

export function makeTemplateIdFromRoadmap(roadmapId) {
  const clean = String(roadmapId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  return clean ? `tpl_${clean}` : `tpl_${Date.now()}`;
}

/**
 * Deeply sanitizes a cached day exercise record before storing it in `roadmap_templates`,
 * wiping ALL personal answers, grades, hints, local audio bindings, and heavy local PDF images.
 */
export function sanitizeLessonForTemplate(docRecord) {
  const compact = compactDayExerciseForCloud(docRecord);
  if (!compact) return null;

  let cleanWorksheet = compact.worksheet || null;
  if (cleanWorksheet && typeof cleanWorksheet === 'object') {
    cleanWorksheet = { ...cleanWorksheet };
    delete cleanWorksheet.userAnswers;
    delete cleanWorksheet.gradedResult;
    delete cleanWorksheet.studentName;
    delete cleanWorksheet.completedAt;
  }

  return {
    ...compact,
    updatedAt: new Date().toISOString(),
    audioAttachment: null,
    sourcePreview: compact.sourcePreview
      ? {
          ...compact.sourcePreview,
          images: [],
          cloudTextOnly: true,
        }
      : null,
    worksheet: cleanWorksheet,
    userAnswers: {},
    hintLevels: {},
    assistedItems: {},
    gradedResult: null,
    studentName: '',
    completedAt: null,
  };
}

/**
 * Strips ALL personal Admin progress, scores, makeup markers, and device-local audio refs
 * from a roadmap so every recipient starts cleanly at 0%.
 */
export function sanitizeRoadmapForTemplate(roadmap) {
  if (!roadmap || typeof roadmap !== 'object' || !roadmap.id) return null;
  const compact = compactRoadmapForCloud(roadmap);
  if (!compact) return null;

  const cleanSessions = (compact.sessions || []).map((session, idx) => {
    const clean = {
      ...session,
      sessionIndex: Number(session.sessionIndex) || idx + 1,
      completed: false,
      completedAt: null,
      lastScore: null,
      attempts: 0,
      cached: false,
      isMakeup: false,
      makeupDate: null,
      missed: false,
      audioAttachment: null,
      audioCleared: false,
      manualAudioAssigned: false,
      matched_audio_files: [],
    };
    delete clean.userAnswers;
    delete clean.gradedResult;
    delete clean.hintLevels;
    delete clean.assistedItems;
    delete clean.history;
    delete clean.studentName;
    return clean;
  });

  return {
    ...compact,
    defaultAudioAttachment: null,
    folderAudioLibrary: [],
    cloudTextReady: true,
    isSampleTemplate: false,
    sourceTemplateId: '',
    templateId: makeTemplateIdFromRoadmap(roadmap.id),
    sessions: cleanSessions,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Publishes or updates a sanitized Public Sample Roadmap in `roadmap_templates/{templateId}`
 * with per-day `rawText` & sanitized `generatedLesson` stored in `dayContents/{dayNumber}` (1MB-safe).
 * Only callable by Admin (enforced by Firestore Security Rules).
 */
export async function publishRoadmapTemplateToCloud(
  {
    roadmap,
    dayContents = [],
    description = '',
    publishedBy = '',
    publishedByUid = '',
  },
  onProgress = null
) {
  if (!isFirebaseReady || !db) {
    throw new Error('Firebase chưa sẵn sàng để xuất bản Lộ trình mẫu.');
  }
  const sanitizedRoadmap = sanitizeRoadmapForTemplate(roadmap);
  if (!sanitizedRoadmap) {
    throw new Error('Dữ liệu lộ trình không hợp lệ để xuất bản.');
  }

  const templateId = makeTemplateIdFromRoadmap(roadmap.id);
  const nowIso = new Date().toISOString();

  // Sanitize every day's content and keep track of which days have pre-generated lessons
  const cleanDayEntries = [];
  const daysWithLesson = new Set();
  for (const item of Array.isArray(dayContents) ? dayContents : []) {
    if (!item || item.dayNumber == null) continue;
    const dayNumber = Number(item.dayNumber);
    if (!Number.isFinite(dayNumber) || dayNumber <= 0) continue;
    const cleanLesson = item.generatedLesson
      ? sanitizeLessonForTemplate(item.generatedLesson)
      : null;
    if (cleanLesson) daysWithLesson.add(dayNumber);
    const rawText =
      typeof item.rawText === 'string' && item.rawText.trim()
        ? item.rawText.slice(0, 120000)
        : String(cleanLesson?.sourcePreview?.text || '').slice(0, 120000);
    const answerKeyContext =
      typeof item.answerKeyContext === 'string' ? item.answerKeyContext.slice(0, 14000) : '';

    if (!rawText && !cleanLesson) continue;

    cleanDayEntries.push({
      templateId,
      dayNumber,
      startPage: Number(item.startPage) || 1,
      endPage: Number(item.endPage) || Number(item.startPage) || 1,
      unitTitle: String(item.unitTitle || '').trim(),
      rawText,
      ...(answerKeyContext ? { answerKeyContext } : {}),
      ...(cleanLesson ? { generatedLesson: cleanLesson } : {}),
      updatedAt: nowIso,
    });
  }

  // Mark sessions that have a pre-generated template lesson ready for instant study
  const finalRoadmapData = {
    ...sanitizedRoadmap,
    cloudTextReady: cleanDayEntries.length > 0,
    cloudSyncedDaysCount: cleanDayEntries.length,
    cloudSyncedAt: nowIso,
    sessions: sanitizedRoadmap.sessions.map((s) => ({
      ...s,
      hasTemplateLesson: daysWithLesson.has(Number(s.sessionIndex)),
    })),
  };

  const fallbackDesc = `${finalRoadmapData.subject || 'Tổng hợp'} • ${finalRoadmapData.sessions.length} buổi học • ${finalRoadmapData.totalPages || 1} trang`;
  const templateDocPayload = {
    templateId,
    sourceRoadmapId: roadmap.id,
    title: finalRoadmapData.title,
    description: String(description || fallbackDesc).trim(),
    subject: finalRoadmapData.subject || 'Tổng hợp',
    totalDays: finalRoadmapData.sessions.length,
    totalPages: finalRoadmapData.totalPages || 1,
    data: finalRoadmapData,
    dayContentsCount: cleanDayEntries.length,
    cachedLessonsCount: daysWithLesson.size,
    publishedBy: String(publishedBy || auth?.currentUser?.email || '').trim(),
    publishedByUid: String(publishedByUid || auth?.currentUser?.uid || '').trim(),
    updatedAt: nowIso,
  };

  // 1. Write parent template doc
  await setDoc(roadmapTemplateDocRef(templateId), templateDocPayload, { merge: true });

  // 2. Upload per-day contents in chunked batches (10 docs per batch stays well below Firestore limits)
  const CHUNK_SIZE = 10;
  let uploadedCount = 0;
  const validDayDocIds = new Set(cleanDayEntries.map((d) => String(d.dayNumber)));

  for (let i = 0; i < cleanDayEntries.length; i += CHUNK_SIZE) {
    const slice = cleanDayEntries.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((entry) => {
      batch.set(roadmapTemplateDayContentDocRef(templateId, entry.dayNumber), entry);
    });
    await batch.commit();
    uploadedCount += slice.length;
    if (typeof onProgress === 'function') {
      onProgress({
        phase: 'upload',
        completed: uploadedCount,
        total: cleanDayEntries.length,
      });
    }
  }

  // 3. Clean up obsolete dayContents docs if Admin reduced the session count on update
  try {
    const existingSnap = await getDocs(roadmapTemplateDayContentsColRef(templateId));
    const staleRefs = [];
    existingSnap.forEach((d) => {
      if (!validDayDocIds.has(d.id)) staleRefs.push(d.ref);
    });
    for (let i = 0; i < staleRefs.length; i += 400) {
      const batch = writeBatch(db);
      staleRefs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  } catch {
    // Non-fatal cleanup
  }

  return templateDocPayload;
}

/**
 * Removes a template from `roadmap_templates` (Admin only).
 * Does NOT delete Admin's original roadmap or clones already received by other users.
 */
export async function unpublishRoadmapTemplateFromCloud(templateId) {
  if (!isFirebaseReady || !db || !templateId) return false;
  const daySnap = await getDocs(roadmapTemplateDayContentsColRef(templateId));
  const refsToDelete = [];
  daySnap.forEach((d) => refsToDelete.push(d.ref));
  refsToDelete.push(roadmapTemplateDocRef(templateId));

  for (let i = 0; i < refsToDelete.length; i += 400) {
    const batch = writeBatch(db);
    refsToDelete.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
  return true;
}

/**
 * Fetches all public sample roadmaps from `roadmap_templates` (readable by guests & signed-in users).
 */
export async function fetchPublicRoadmapTemplates() {
  if (!isFirebaseReady || !db) return [];
  try {
    const snap = await getDocs(roadmapTemplatesColRef());
    const list = [];
    snap.forEach((d) => {
      const raw = d.data() || {};
      const templateId = raw.templateId || d.id;
      if (!templateId || !raw.data) return;
      list.push({
        templateId,
        sourceRoadmapId: raw.sourceRoadmapId || raw.data?.id || '',
        title: raw.title || raw.data?.title || 'Lộ trình mẫu',
        description: raw.description || '',
        subject: raw.subject || raw.data?.subject || 'Tổng hợp',
        totalDays: Number(raw.totalDays) || raw.data?.sessions?.length || 0,
        totalPages: Number(raw.totalPages) || raw.data?.totalPages || 1,
        data: raw.data,
        dayContentsCount: Number(raw.dayContentsCount) || 0,
        cachedLessonsCount: Number(raw.cachedLessonsCount) || 0,
        publishedBy: raw.publishedBy || '',
        updatedAt: raw.updatedAt || '',
      });
    });
    return list.sort((a, b) => safeTimestampMs(b.updatedAt) - safeTimestampMs(a.updatedAt));
  } catch (err) {
    console.warn('[userDataService] Không thể tải danh sách roadmap_templates:', err);
    return [];
  }
}

/**
 * Reads a single day's shared rawText & pre-generated sanitized lesson from `roadmap_templates/{templateId}/dayContents/{dayNumber}`.
 */
export async function loadTemplateDayContentFromCloud(templateId, dayNumber) {
  if (!isFirebaseReady || !db || !templateId || dayNumber == null) return null;
  try {
    const snap = await getDoc(roadmapTemplateDayContentDocRef(templateId, dayNumber));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    const rawText = typeof data.rawText === 'string' ? data.rawText : '';
    const answerKeyContext = typeof data.answerKeyContext === 'string' ? data.answerKeyContext : '';
    let generatedLesson = data.generatedLesson
      ? normalizeStoredDocument({
          ...data.generatedLesson,
          userAnswers: {},
          hintLevels: {},
          assistedItems: {},
          gradedResult: null,
        })
      : null;

    if (
      generatedLesson &&
      rawText &&
      (!generatedLesson.sourcePreview?.text || generatedLesson.sourcePreview.text.length < rawText.length)
    ) {
      generatedLesson = {
        ...generatedLesson,
        sourcePreview: {
          ...(generatedLesson.sourcePreview || { type: 'pdf', fileName: '', images: [] }),
          text: rawText.slice(0, 30000),
          cloudTextOnly: true,
        },
      };
    }

    return {
      templateId,
      dayNumber: Number(dayNumber),
      startPage: data.startPage || null,
      endPage: data.endPage || null,
      unitTitle: data.unitTitle || '',
      rawText,
      answerKeyContext,
      generatedLesson,
      updatedAt: data.updatedAt || null,
    };
  } catch (err) {
    console.warn('[userDataService] Lỗi tải dayContent của lộ trình mẫu:', err);
    return null;
  }
}

/**
 * Persists the list of sample roadmap template IDs the user explicitly deleted (`dismissedTemplateIds`)
 * into both `users/{uid}` and `users/{uid}/profile/main` (safe under `protectedFieldsUnchanged()`).
 */
export async function saveDismissedTemplateIdsToCloud(uid, dismissedTemplateIds = []) {
  if (!isFirebaseReady || !db || !uid) return false;
  try {
    const clean = Array.from(
      new Set(
        (Array.isArray(dismissedTemplateIds) ? dismissedTemplateIds : [])
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )
    );
    const patch = {
      dismissedTemplateIds: clean,
      updatedAt: new Date().toISOString(),
    };
    await Promise.all([
      setDoc(profileDocRef(uid), patch, { merge: true }),
      setDoc(userRootDocRef(uid), patch, { merge: true }),
    ]);
    return true;
  } catch (err) {
    console.warn('[userDataService] Lỗi lưu dismissedTemplateIds lên Firestore:', err);
    return false;
  }
}

// =========================================================================
// UNIFIED COMMUNITY LIBRARY (`community_posts`) — ROADMAPS + SONGS + DEFAULT TEMPLATES
// =========================================================================

const MAX_COMMUNITY_PAYLOAD_BYTES = 760_000; // Strict safety ceiling well under Firestore's 1MB single-doc limit
const communityPostCache = new Map();

function utf8ByteLength(value) {
  try {
    const json = JSON.stringify(value);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).length;
    }
    return json.length * 2;
  } catch {
    return 0;
  }
}

function stripHeavyBinaryStringsDeep(value) {
  if (typeof value === 'string') {
    if (/^data:(image|audio|video|application\/octet-stream|application\/pdf)/i.test(value) && value.length > 256) {
      return '';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => stripHeavyBinaryStringsDeep(item))
      .filter((item) => item !== undefined);
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (
        k === 'pdfBlob' ||
        k === 'audioBlob' ||
        k === 'blob' ||
        k === 'file' ||
        k === 'buffer' ||
        k === 'arrayBuffer' ||
        k === 'images'
      ) {
        if (k === 'images') out[k] = [];
        continue;
      }
      if (typeof v === 'function' || v === undefined) continue;
      out[k] = stripHeavyBinaryStringsDeep(v);
    }
    return out;
  }
  return value;
}

function sanitizeExternalMediaUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  // Strictly block binary data: or blob: URLs so MP3 files are never pushed to Firestore
  if (/^(data|blob|file):/i.test(s)) return '';
  if (!/^https?:\/\//i.test(s)) return '';
  return s.slice(0, 500);
}

/**
 * Sanitizes payload before publishing to `community_posts`:
 * - `roadmap`: wipes 100% personal progress, scores, answers, makeup markers, audio blobs & base64 PDF images;
 *   keeps clean schedule, reading texts, questions & vocab within strict < 760 KB UTF-8 budget (< 1MB Firestore limit).
 * - `song`: keeps ONLY title, artist, YouTube/external audio link, category, lyrics, translation, vocab & fill-in-the-blanks
 *   (strictly strips any MP3/blob/base64 binary data).
 */
export function sanitizePayload(type, rawData) {
  if (type === 'song') {
    const src = rawData && typeof rawData === 'object' ? rawData : {};
    const validCategories = new Set(['motivation', 'instrumental', 'whitenoise']);
    const category = validCategories.has(src.category) ? src.category : 'motivation';
    const videoId = String(src.videoId || '').trim().slice(0, 32);
    const externalUrl =
      sanitizeExternalMediaUrl(src.externalUrl || src.audioUrl || src.url) ||
      (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '');

    const vocab = Array.isArray(src.vocab)
      ? src.vocab
          .filter((v) => v && (v.word || v.term))
          .slice(0, 40)
          .map((v) => ({
            word: String(v.word || v.term || '').trim().slice(0, 80),
            phonetic: String(v.phonetic || '').trim().slice(0, 80),
            meaning: String(v.meaning || v.meaning_vi || '').trim().slice(0, 200),
          }))
      : [];

    const fillBlanks = Array.isArray(src.fillBlanks)
      ? src.fillBlanks
          .filter((q) => q && (q.sentence || q.question))
          .slice(0, 25)
          .map((q) => ({
            sentence: String(q.sentence || q.question || '').trim().slice(0, 300),
            answer: String(q.answer || '').trim().slice(0, 80),
            hint: String(q.hint || '').trim().slice(0, 140),
          }))
      : [];

    return {
      title: String(src.title || 'Bài hát tự học').trim().slice(0, 180),
      artist: String(src.artist || 'YouTube').trim().slice(0, 120),
      category,
      videoId,
      externalUrl,
      startSeconds: Math.max(0, Math.floor(Number(src.startSeconds) || 0)),
      lyrics: String(src.lyrics || '').trim().slice(0, 12000),
      translation: String(src.translation || '').trim().slice(0, 12000),
      vocab,
      fillBlanks,
    };
  }

  // Roadmap payload sanitization
  const rawRoadmap = rawData?.roadmap || rawData;
  const rawDayContents = Array.isArray(rawData?.dayContents)
    ? rawData.dayContents
    : rawData?.dayContents && typeof rawData.dayContents === 'object'
      ? Object.values(rawData.dayContents)
      : [];

  const sanitizedRoadmap = sanitizeRoadmapForTemplate(rawRoadmap);
  if (!sanitizedRoadmap) {
    throw new Error('Dữ liệu lộ trình không hợp lệ để chia sẻ.');
  }

  // Always drop coverThumb base64 if large (or strip binary data completely to keep docs ultra-light)
  const lightRoadmap = {
    ...sanitizedRoadmap,
    coverThumb: '',
  };

  const daysMap = {};
  const daysWithLesson = new Set();

  for (const item of rawDayContents) {
    if (!item || item.dayNumber == null) continue;
    const dayNum = Number(item.dayNumber);
    if (!Number.isFinite(dayNum) || dayNum <= 0) continue;

    const cleanLesson = item.generatedLesson
      ? stripHeavyBinaryStringsDeep(sanitizeLessonForTemplate(item.generatedLesson))
      : null;
    if (cleanLesson) {
      daysWithLesson.add(dayNum);
    }
    const rawText =
      typeof item.rawText === 'string' && item.rawText.trim()
        ? item.rawText.slice(0, 18000)
        : String(cleanLesson?.sourcePreview?.text || '').slice(0, 18000);
    const answerKeyContext =
      typeof item.answerKeyContext === 'string' && item.answerKeyContext.trim()
        ? item.answerKeyContext.slice(0, 3500)
        : '';

    if (!rawText && !cleanLesson) continue;

    daysMap[String(dayNum)] = {
      dayNumber: dayNum,
      startPage: Number(item.startPage) || 1,
      endPage: Number(item.endPage) || Number(item.startPage) || 1,
      unitTitle: String(item.unitTitle || '').trim().slice(0, 180),
      rawText,
      ...(answerKeyContext ? { answerKeyContext } : {}),
      ...(cleanLesson ? { generatedLesson: cleanLesson } : {}),
    };
  }

  const finalRoadmap = {
    ...lightRoadmap,
    cloudTextReady: Object.keys(daysMap).length > 0,
    cloudSyncedDaysCount: Object.keys(daysMap).length,
    sessions: (lightRoadmap.sessions || []).map((s) => ({
      ...s,
      hasTemplateLesson: daysWithLesson.has(Number(s.sessionIndex)),
    })),
  };

  const payload = {
    sourceRoadmapId: rawRoadmap.id,
    roadmap: finalRoadmap,
    dayContents: daysMap,
    dayContentsCount: Object.keys(daysMap).length,
    cachedLessonsCount: daysWithLesson.size,
  };

  // Enforce strict < 760 KB UTF-8 budget so Firestore's 1MB single-document limit is NEVER exceeded
  if (utf8ByteLength(payload) > MAX_COMMUNITY_PAYLOAD_BYTES) {
    // Pass 1: trim answerKeyContext & duplicate sourcePreview.text when rawText already exists
    for (const dayEntry of Object.values(payload.dayContents)) {
      delete dayEntry.answerKeyContext;
      if (dayEntry.generatedLesson?.ragContext) {
        dayEntry.generatedLesson.ragContext.answerKeyContext = '';
        dayEntry.generatedLesson.ragContext.passageContext = '';
      }
      if (dayEntry.generatedLesson?.sourcePreview?.text && dayEntry.rawText) {
        dayEntry.generatedLesson.sourcePreview.text = dayEntry.generatedLesson.sourcePreview.text.slice(0, 4000);
      }
    }
  }

  // Pass 2: proportionally cap per-day rawText length if book is very large (e.g., 45–90 days)
  const rawTextCaps = [8000, 4500, 2500, 1200, 600, 0];
  for (const cap of rawTextCaps) {
    if (utf8ByteLength(payload) <= MAX_COMMUNITY_PAYLOAD_BYTES) break;
    for (const dayEntry of Object.values(payload.dayContents)) {
      if (typeof dayEntry.rawText === 'string' && dayEntry.rawText.length > cap) {
        dayEntry.rawText = cap > 0 ? dayEntry.rawText.slice(0, cap) : '';
      }
      if (
        dayEntry.generatedLesson?.sourcePreview?.text &&
        dayEntry.generatedLesson.sourcePreview.text.length > cap
      ) {
        dayEntry.generatedLesson.sourcePreview.text =
          cap > 0 ? dayEntry.generatedLesson.sourcePreview.text.slice(0, cap) : '';
      }
    }
  }

  // Pass 3 (extreme safety for 90+ fully-cached days): keep schedule + as many full lessons as fit under 760KB
  if (utf8ByteLength(payload) > MAX_COMMUNITY_PAYLOAD_BYTES) {
    const keys = Object.keys(payload.dayContents).sort((a, b) => Number(b) - Number(a));
    for (const k of keys) {
      if (utf8ByteLength(payload) <= MAX_COMMUNITY_PAYLOAD_BYTES) break;
      if (payload.dayContents[k]?.generatedLesson) {
        delete payload.dayContents[k].generatedLesson;
      }
    }
    payload.cachedLessonsCount = Object.values(payload.dayContents).filter((d) =>
      Boolean(d.generatedLesson)
    ).length;
  }

  return stripHeavyBinaryStringsDeep(payload);
}

export function normalizeCommunityPost(raw, docId = '') {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || docId || '').trim();
  const type = raw.type === 'song' ? 'song' : 'roadmap';
  if (!id || !raw.payload) return null;
  const likedBy = Array.isArray(raw.likedBy)
    ? Array.from(new Set(raw.likedBy.map((u) => String(u || '').trim()).filter(Boolean)))
    : [];
  const tags = Array.isArray(raw.tags)
    ? Array.from(new Set(raw.tags.map((t) => String(t || '').trim()).filter(Boolean))).slice(0, 8)
    : [];
  return {
    id,
    type,
    title: String(raw.title || (type === 'song' ? 'Bài hát tự học' : 'Lộ trình học')).trim(),
    description: String(raw.description || '').trim(),
    tags,
    authorUid: String(raw.authorUid || '').trim(),
    authorName: String(raw.authorName || 'Học viên Thamie').trim(),
    authorEmail: String(raw.authorEmail || '').trim(),
    isAdminPost: Boolean(raw.isAdminPost || isAdminEmail(raw.authorEmail)),
    isDefaultTemplate: Boolean(raw.isDefaultTemplate) && type === 'roadmap',
    sourceRoadmapId: String(raw.sourceRoadmapId || raw.payload?.sourceRoadmapId || '').trim(),
    payload: raw.payload,
    likesCount: Math.max(Number(raw.likesCount) || 0, likedBy.length),
    likedBy,
    clonesCount: Math.max(0, Number(raw.clonesCount) || 0),
    createdAt: raw.createdAt || raw.updatedAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  };
}

/**
 * Converts a `community_posts` roadmap post into the standard template object used by
 * `shouldAutoCloneTemplate` and `buildClonedSampleRoadmap`.
 */
export function communityPostToRoadmapTemplate(post) {
  if (!post || post.type !== 'roadmap' || !post.payload?.roadmap) return null;
  const rm = post.payload.roadmap;
  return {
    templateId: post.id,
    sourceRoadmapId: post.sourceRoadmapId || post.payload.sourceRoadmapId || rm.id || '',
    title: post.title || rm.title || 'Lộ trình mẫu',
    description: post.description || '',
    subject: rm.subject || 'Tổng hợp',
    totalDays: Number(rm.sessions?.length) || Number(rm.totalDays) || 0,
    totalPages: Number(rm.totalPages) || 1,
    data: rm,
    dayContents: post.payload.dayContents || {},
    dayContentsCount: Number(post.payload.dayContentsCount) || Object.keys(post.payload.dayContents || {}).length,
    cachedLessonsCount: Number(post.payload.cachedLessonsCount) || 0,
    isDefaultTemplate: Boolean(post.isDefaultTemplate),
    isAdminPost: Boolean(post.isAdminPost),
    publishedBy: post.authorEmail || post.authorName || '',
    updatedAt: post.updatedAt || post.createdAt || '',
  };
}

/**
 * Fetches all posts in `community_posts` (readable by both Guests & signed-in accounts).
 */
export async function fetchCommunityPosts() {
  if (!isFirebaseReady || !db) return [];
  try {
    const snap = await getDocs(communityPostsColRef());
    const posts = [];
    snap.forEach((d) => {
      const normalized = normalizeCommunityPost(d.data(), d.id);
      if (normalized) {
        posts.push(normalized);
        communityPostCache.set(normalized.id, normalized);
      }
    });
    return posts.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
  } catch (err) {
    console.warn('[userDataService] Không thể tải community_posts:', err);
    return [];
  }
}

/**
 * Fetches all default sample roadmaps (`type === 'roadmap' && isDefaultTemplate === true`)
 * from the unified `community_posts` collection (with graceful fallback to legacy `roadmap_templates`).
 */
export async function fetchDefaultRoadmapTemplatesFromCommunity() {
  const posts = await fetchCommunityPosts();
  const communityTemplates = posts
    .filter((p) => p.type === 'roadmap' && p.isDefaultTemplate)
    .map(communityPostToRoadmapTemplate)
    .filter(Boolean);

  // Merge any legacy `roadmap_templates` not already represented in `community_posts`
  try {
    const legacy = await fetchPublicRoadmapTemplates();
    const seenSrc = new Set(communityTemplates.map((t) => t.sourceRoadmapId).filter(Boolean));
    const seenId = new Set(communityTemplates.map((t) => t.templateId));
    for (const item of legacy) {
      if (seenId.has(item.templateId)) continue;
      if (item.sourceRoadmapId && seenSrc.has(item.sourceRoadmapId)) continue;
      communityTemplates.push(item);
    }
  } catch {
    // ignore legacy lookup errors
  }

  return communityTemplates;
}

/**
 * Loads a single day's sanitized `rawText` & `generatedLesson` for a roadmap cloned from `community_posts/{postId}`
 * (with transparent fallback to legacy `roadmap_templates/{postId}/dayContents/{dayNumber}`).
 */
export async function loadCommunityRoadmapDayContent(postId, dayNumber) {
  if (!isFirebaseReady || !db || !postId || dayNumber == null) return null;
  try {
    let post = communityPostCache.get(postId) || null;
    if (!post) {
      const snap = await getDoc(communityPostDocRef(postId));
      if (snap.exists()) {
        post = normalizeCommunityPost(snap.data(), snap.id);
        if (post) communityPostCache.set(post.id, post);
      }
    }

    const dayEntry = post?.payload?.dayContents?.[String(dayNumber)] || null;
    if (dayEntry) {
      const rawText = typeof dayEntry.rawText === 'string' ? dayEntry.rawText : '';
      const answerKeyContext =
        typeof dayEntry.answerKeyContext === 'string' ? dayEntry.answerKeyContext : '';
      let generatedLesson = dayEntry.generatedLesson
        ? normalizeStoredDocument({
            ...dayEntry.generatedLesson,
            userAnswers: {},
            hintLevels: {},
            assistedItems: {},
            gradedResult: null,
          })
        : null;

      if (
        generatedLesson &&
        rawText &&
        (!generatedLesson.sourcePreview?.text ||
          generatedLesson.sourcePreview.text.length < rawText.length)
      ) {
        generatedLesson = {
          ...generatedLesson,
          sourcePreview: {
            ...(generatedLesson.sourcePreview || { type: 'pdf', fileName: '', images: [] }),
            text: rawText.slice(0, 30000),
            cloudTextOnly: true,
          },
        };
      }

      return {
        templateId: postId,
        dayNumber: Number(dayNumber),
        startPage: dayEntry.startPage || null,
        endPage: dayEntry.endPage || null,
        unitTitle: dayEntry.unitTitle || '',
        rawText,
        answerKeyContext,
        generatedLesson,
        updatedAt: post.updatedAt || null,
      };
    }

    // Legacy fallback for any roadmaps previously cloned from `roadmap_templates`
    return await loadTemplateDayContentFromCloud(postId, dayNumber);
  } catch (err) {
    console.warn('[userDataService] Lỗi tải dayContent từ community_posts:', err);
    return null;
  }
}

/**
 * Publishes or updates a post in the unified `community_posts` collection.
 * Strictly sanitizes `payload` via `sanitizePayload(type, rawPayload)` before writing!
 */
export async function publishCommunityPost({
  postId = '',
  type = 'roadmap',
  title = '',
  description = '',
  tags = [],
  rawPayload,
  authorUid = '',
  authorName = '',
  authorEmail = '',
  isAdminUser = false,
  isDefaultTemplate = false,
  sourceRoadmapId = '',
}) {
  if (!isFirebaseReady || !db) {
    throw new Error('Firebase chưa sẵn sàng để đăng lên Thư viện Cộng đồng.');
  }
  const uid = String(authorUid || auth?.currentUser?.uid || '').trim();
  const email = String(authorEmail || auth?.currentUser?.email || '').trim();
  if (!uid) {
    throw new Error('Vui lòng đăng nhập tài khoản trước khi chia sẻ lên Thư viện Cộng đồng nhé!');
  }

  const normalizedType = type === 'song' ? 'song' : 'roadmap';
  const adminFlag = Boolean(isAdminUser || isAdminEmail(email));
  const cleanPayload = sanitizePayload(normalizedType, rawPayload);
  const resolvedPostId =
    String(postId || '').trim() ||
    (normalizedType === 'roadmap' && sourceRoadmapId
      ? `cp_rm_${uid.slice(0, 8)}_${String(sourceRoadmapId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`
      : `cp_${normalizedType}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);

  const cleanTags = Array.from(
    new Set(
      (Array.isArray(tags) ? tags : String(tags || '').split(','))
        .map((t) => String(t || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 6);

  const nowIso = new Date().toISOString();
  let existingData = null;
  try {
    const snap = await getDoc(communityPostDocRef(resolvedPostId));
    if (snap.exists()) existingData = snap.data() || null;
  } catch {
    // ignore read error on brand new doc
  }

  const record = {
    id: resolvedPostId,
    type: normalizedType,
    title: String(title || cleanPayload.title || cleanPayload.roadmap?.title || 'Tài nguyên học tập')
      .trim()
      .slice(0, 160),
    description: String(description || '').trim().slice(0, 400),
    tags: cleanTags,
    authorUid: existingData?.authorUid || uid,
    authorName:
      String(authorName || auth?.currentUser?.displayName || email.split('@')[0] || 'Học viên Thamie')
        .trim()
        .slice(0, 80),
    authorEmail: email,
    isAdminPost: adminFlag,
    isDefaultTemplate: adminFlag && normalizedType === 'roadmap' ? Boolean(isDefaultTemplate) : false,
    sourceRoadmapId:
      normalizedType === 'roadmap'
        ? String(sourceRoadmapId || cleanPayload.sourceRoadmapId || '').trim()
        : '',
    payload: cleanPayload,
    likesCount: existingData ? Math.max(0, Number(existingData.likesCount) || 0) : 0,
    likedBy: Array.isArray(existingData?.likedBy) ? existingData.likedBy : [],
    clonesCount: existingData ? Math.max(0, Number(existingData.clonesCount) || 0) : 0,
    createdAt: existingData?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  await setDoc(communityPostDocRef(resolvedPostId), record);
  const normalized = normalizeCommunityPost(record, resolvedPostId);
  if (normalized) communityPostCache.set(normalized.id, normalized);
  return normalized;
}

/**
 * Toggles ❤️ like for a signed-in user on `community_posts/{postId}`.
 */
export async function toggleCommunityPostLike(postId, uid) {
  if (!isFirebaseReady || !db || !postId || !uid) return null;
  const snap = await getDoc(communityPostDocRef(postId));
  if (!snap.exists()) return null;
  const data = snap.data() || {};
  const prevLikedBy = Array.isArray(data.likedBy) ? data.likedBy.filter(Boolean) : [];
  const hasLiked = prevLikedBy.includes(uid);
  const nextLikedBy = hasLiked
    ? prevLikedBy.filter((id) => id !== uid)
    : Array.from(new Set([...prevLikedBy, uid]));
  const nextLikesCount = nextLikedBy.length;
  const nowIso = new Date().toISOString();

  await setDoc(
    communityPostDocRef(postId),
    {
      likedBy: nextLikedBy,
      likesCount: nextLikesCount,
      updatedAt: nowIso,
    },
    { merge: true }
  );

  const cached = communityPostCache.get(postId);
  if (cached) {
    communityPostCache.set(postId, {
      ...cached,
      likedBy: nextLikedBy,
      likesCount: nextLikesCount,
      updatedAt: nowIso,
    });
  }
  return { liked: !hasLiked, likedBy: nextLikedBy, likesCount: nextLikesCount };
}

/**
 * Increments `clonesCount` by +1 when any user (including Guest) saves a post from Community Library.
 */
export async function incrementCommunityPostClones(postId) {
  if (!isFirebaseReady || !db || !postId) return null;
  try {
    const snap = await getDoc(communityPostDocRef(postId));
    if (!snap.exists()) return null;
    const prevCount = Math.max(0, Number(snap.data()?.clonesCount) || 0);
    const nextCount = prevCount + 1;
    await setDoc(communityPostDocRef(postId), { clonesCount: nextCount }, { merge: true });
    const cached = communityPostCache.get(postId);
    if (cached) {
      communityPostCache.set(postId, { ...cached, clonesCount: nextCount });
    }
    return nextCount;
  } catch (err) {
    console.warn('[userDataService] Không thể tăng clonesCount:', err);
    return null;
  }
}

/**
 * Admin-only: Pin or unpin a roadmap post as a Default Sample Roadmap (`isDefaultTemplate`).
 */
export async function setCommunityPostDefaultTemplate(postId, isDefaultTemplate) {
  if (!isFirebaseReady || !db || !postId) return false;
  const nowIso = new Date().toISOString();
  await setDoc(
    communityPostDocRef(postId),
    {
      isDefaultTemplate: Boolean(isDefaultTemplate),
      updatedAt: nowIso,
    },
    { merge: true }
  );
  const cached = communityPostCache.get(postId);
  if (cached) {
    communityPostCache.set(postId, {
      ...cached,
      isDefaultTemplate: Boolean(isDefaultTemplate),
      updatedAt: nowIso,
    });
  }
  return true;
}

/**
 * Deletes a post from `community_posts` (Admin can delete any post; Author can delete their own).
 */
export async function deleteCommunityPost(postId) {
  if (!isFirebaseReady || !db || !postId) return false;
  await deleteDoc(communityPostDocRef(postId));
  communityPostCache.delete(postId);
  return true;
}

// =========================================================================
// DYNAMIC ECOSYSTEM CONFIG (`app_config/ecosystem`) & FEEDBACK INBOX (`feedbacks`)
// =========================================================================

export const DEFAULT_ECOSYSTEM_CONFIG = {
  fbGroupUrl: '',
  fbGroupName: 'Cộng đồng Học tập Thamie Study',
  announcementText: '',
  announcementActive: false,
  contactEmail: ADMIN_EMAIL,
  updatedAt: '',
};

export function normalizeEcosystemConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawUrl = String(src.fbGroupUrl || '').trim();
  const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 400) : '';
  return {
    fbGroupUrl: safeUrl,
    fbGroupName:
      String(src.fbGroupName || '').trim().slice(0, 120) || DEFAULT_ECOSYSTEM_CONFIG.fbGroupName,
    announcementText: String(src.announcementText || '').trim().slice(0, 500),
    announcementActive: Boolean(src.announcementActive),
    contactEmail:
      String(src.contactEmail || '').trim().slice(0, 120) || DEFAULT_ECOSYSTEM_CONFIG.contactEmail,
    updatedAt: String(src.updatedAt || ''),
  };
}

export async function fetchEcosystemConfig() {
  if (!isFirebaseReady || !db) return { ...DEFAULT_ECOSYSTEM_CONFIG };
  try {
    const snap = await getDoc(ecosystemConfigDocRef());
    if (!snap.exists()) return { ...DEFAULT_ECOSYSTEM_CONFIG };
    return normalizeEcosystemConfig(snap.data());
  } catch (err) {
    console.warn('[userDataService] Không thể tải app_config/ecosystem:', err);
    return { ...DEFAULT_ECOSYSTEM_CONFIG };
  }
}

export async function saveEcosystemConfig(nextConfig) {
  if (!isFirebaseReady || !db) {
    throw new Error('Firebase chưa sẵn sàng để lưu cấu hình Hệ sinh thái.');
  }
  const normalized = normalizeEcosystemConfig({
    ...nextConfig,
    updatedAt: new Date().toISOString(),
  });
  await setDoc(ecosystemConfigDocRef(), normalized, { merge: true });
  return normalized;
}

const VALID_FEEDBACK_TYPES = new Set(['feature', 'bug', 'content']);

export async function submitUserFeedback({
  category = 'feature',
  message = '',
  contactEmail = '',
  currentTab = 'upload',
  userUid = '',
  userName = '',
}) {
  if (!isFirebaseReady || !db) {
    throw new Error('Firebase chưa sẵn sàng để gửi góp ý. Bạn có thể bấm "Gửi trực tiếp qua Email" bên dưới nhé!');
  }
  const cleanMessage = String(message || '').trim().slice(0, 2000);
  if (!cleanMessage) {
    throw new Error('Vui lòng nhập nội dung góp ý hoặc mô tả lỗi trước khi gửi.');
  }
  const safeCategory = VALID_FEEDBACK_TYPES.has(category) ? category : 'feature';
  const nowIso = new Date().toISOString();
  const feedbackId = `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const userAgent =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? String(navigator.userAgent).slice(0, 280)
      : 'unknown';

  const record = {
    id: feedbackId,
    category: safeCategory,
    message: cleanMessage,
    contactEmail: String(contactEmail || '').trim().slice(0, 140),
    userUid: String(userUid || auth?.currentUser?.uid || '').trim(),
    userName: String(userName || auth?.currentUser?.displayName || '').trim().slice(0, 80),
    currentTab: String(currentTab || 'upload').trim().slice(0, 40),
    userAgent,
    status: 'new',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await setDoc(feedbackDocRef(feedbackId), record);
  return record;
}

export async function fetchAllFeedbacks() {
  if (!isFirebaseReady || !db) return [];
  try {
    const snap = await getDocs(feedbacksColRef());
    const list = [];
    snap.forEach((d) => {
      const data = d.data() || {};
      if (!data.message) return;
      list.push({
        id: data.id || d.id,
        category: VALID_FEEDBACK_TYPES.has(data.category) ? data.category : 'feature',
        message: String(data.message || ''),
        contactEmail: String(data.contactEmail || ''),
        userUid: String(data.userUid || ''),
        userName: String(data.userName || ''),
        currentTab: String(data.currentTab || ''),
        userAgent: String(data.userAgent || ''),
        status: data.status === 'resolved' ? 'resolved' : 'new',
        createdAt: data.createdAt || '',
        updatedAt: data.updatedAt || data.createdAt || '',
      });
    });
    return list.sort((a, b) => safeTimestampMs(b.createdAt) - safeTimestampMs(a.createdAt));
  } catch (err) {
    console.warn('[userDataService] Không thể tải hộp thư feedbacks:', err);
    return [];
  }
}

export async function updateFeedbackStatus(feedbackId, status = 'resolved') {
  if (!isFirebaseReady || !db || !feedbackId) return false;
  const safeStatus = status === 'resolved' ? 'resolved' : 'new';
  await setDoc(
    feedbackDocRef(feedbackId),
    {
      status: safeStatus,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
  return true;
}

export async function deleteFeedbackItem(feedbackId) {
  if (!isFirebaseReady || !db || !feedbackId) return false;
  await deleteDoc(feedbackDocRef(feedbackId));
  return true;
}

// =========================================================================
// SMART VISUAL PDF PAGE IMAGE SYNC (`lesson_page_images/{lessonKey}_p{page}`)
// 1 compressed page per document (~50–120 KB, strictly <= 350 KB)
// =========================================================================

const VISUAL_DEPENDENCY_REGEX =
  /(?:xem\s+hình|ảnh\s+pdf\s+gốc|xem\s+ảnh|hình\s+bên\s+trái|hình\s+minh\s+họa|sơ\s+đồ|bản\s+đồ|biểu\s+đồ|mặt\s+bằng|\b(?:picture|pictures|diagram|diagrams|map|maps|chart|charts|graph|graphs|floor\s*plan|plan\s+below|illustration|figure\s*\d*|flowchart|table\s+below|look\s+at\s+the\s+(?:image|picture|map|diagram)|what\s+does.{1,40}look\s+like|which\s+(?:picture|diagram|map|plan|drawing|photo))\b)/i;

/**
 * Detects whether a generated worksheet contains visual-dependent questions
 * (pictures, diagrams, maps, charts, plans, or "Xem hình ở Ảnh PDF gốc bên trái").
 */
export function detectWorksheetRequiresVisualImages(worksheet, lessonType = '') {
  if (!worksheet || typeof worksheet !== 'object') return false;
  if (worksheet.requires_visual_images === true || worksheet.requiresVisualImages === true) {
    return true;
  }

  for (const sec of worksheet.sections || []) {
    if (VISUAL_DEPENDENCY_REGEX.test(String(sec?.instruction || ''))) return true;
    for (const item of sec?.items || []) {
      if (item?.requiresVisual === true || item?.requires_visual === true) return true;
      const probe = [
        item?.question_text || '',
        item?.questionTranslation || '',
        ...(Array.isArray(item?.options) ? item.options : []),
        item?.analysis || '',
        item?.explanation_vi || '',
      ].join(' ');
      if (VISUAL_DEPENDENCY_REGEX.test(probe)) return true;
    }
  }

  // Also check worksheet title for explicit visual cues in Listening lessons
  if (
    String(lessonType || '').toLowerCase() === 'listening' &&
    /\b(map|plan|diagram|picture|chart|label)\b/i.test(String(worksheet.title || ''))
  ) {
    return true;
  }

  return false;
}

export function buildLessonPageImageDocId(lessonKey, pageNumber) {
  const safeKey = String(lessonKey || 'lesson')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 88);
  const safePage = Math.max(1, Math.round(Number(pageNumber) || 1));
  return `${safeKey}_p${safePage}`;
}

const lessonPageImageMemoryCache = new Map();

/**
 * Saves compressed visual page images individually to `lesson_page_images/{lessonKey}_p{pageNumber}`
 * (1 page per doc, max 350 KB) and returns lightweight references `[{ docId, pageNumber }]`.
 */
export async function saveLessonPageImagesToCloud({
  lessonKey,
  ownerUid = '',
  pages = [], // [{ pageNumber, imageData }]
  isPublic = false,
}) {
  if (!isFirebaseReady || !db || !lessonKey || !Array.isArray(pages) || pages.length === 0) {
    return [];
  }
  const uid = String(ownerUid || auth?.currentUser?.uid || '').trim();
  if (!uid) return [];

  const nowIso = new Date().toISOString();
  const savedRefs = [];

  for (const entry of pages) {
    const imgStr = String(entry?.imageData || '').trim();
    if (!imgStr || !imgStr.startsWith('data:image/') || imgStr.length > 345000) {
      continue;
    }
    const pageNumber = Math.max(1, Math.round(Number(entry?.pageNumber) || 1));
    const docId = buildLessonPageImageDocId(lessonKey, pageNumber);
    const payload = {
      id: docId,
      lessonKey: String(lessonKey).slice(0, 120),
      pageNumber,
      imageData: imgStr,
      ownerUid: uid,
      isPublic: Boolean(isPublic),
      updatedAt: nowIso,
    };
    try {
      await setDoc(lessonPageImageDocRef(docId), payload, { merge: true });
      lessonPageImageMemoryCache.set(docId, { pageNumber, imageData: imgStr });
      savedRefs.push({ docId, pageNumber });
    } catch (err) {
      console.warn(`[userDataService] Không thể lưu ảnh trang ${docId} lên Firestore:`, err);
    }
  }

  return savedRefs.sort((a, b) => a.pageNumber - b.pageNumber);
}

/**
 * Marks existing `lesson_page_images` documents as `isPublic: true` when a roadmap is shared
 * to `community_posts` (so Guests & other learners see the original diagrams immediately).
 */
export async function markLessonPageImagesPublic(cloudPageImages = []) {
  if (!isFirebaseReady || !db || !Array.isArray(cloudPageImages) || cloudPageImages.length === 0) {
    return false;
  }
  const nowIso = new Date().toISOString();
  await Promise.all(
    cloudPageImages
      .filter((ref) => ref && ref.docId)
      .map(async (ref) => {
        try {
          const snap = await getDoc(lessonPageImageDocRef(ref.docId));
          if (!snap.exists()) return;
          const existing = snap.data() || {};
          if (!existing.imageData) return;
          await setDoc(
            lessonPageImageDocRef(ref.docId),
            {
              ...existing,
              isPublic: true,
              updatedAt: nowIso,
            },
            { merge: true }
          );
        } catch {
          // ignore individual permission errors gracefully
        }
      })
  );
  return true;
}

/**
 * Fetches compressed visual page images from `lesson_page_images/{docId}` in parallel,
 * returning `{ images: string[], pageNumbers: number[] }` sorted by page number.
 */
export async function loadLessonPageImagesFromCloud(cloudPageImages = []) {
  if (!isFirebaseReady || !db || !Array.isArray(cloudPageImages) || cloudPageImages.length === 0) {
    return { images: [], pageNumbers: [] };
  }

  const results = await Promise.all(
    cloudPageImages
      .filter((ref) => ref && ref.docId)
      .map(async (ref) => {
        const docId = String(ref.docId).trim();
        const cached = lessonPageImageMemoryCache.get(docId);
        if (cached) return cached;
        try {
          const snap = await getDoc(lessonPageImageDocRef(docId));
          if (!snap.exists()) return null;
          const data = snap.data() || {};
          if (!data.imageData) return null;
          const entry = {
            pageNumber: Number(data.pageNumber || ref.pageNumber) || 1,
            imageData: String(data.imageData),
          };
          lessonPageImageMemoryCache.set(docId, entry);
          return entry;
        } catch {
          return null;
        }
      })
  );

  const valid = results.filter(Boolean).sort((a, b) => a.pageNumber - b.pageNumber);
  return {
    images: valid.map((v) => v.imageData),
    pageNumbers: valid.map((v) => v.pageNumber),
  };
}

/**
 * Loads ALL 4 data groups from Firestore (`profile`, `flashcards`, `mistakes`, `roadmaps`)
 * and performs automatic non-destructive Guest Merge when `guestData` is provided (first login).
 */
export async function syncUserDataOnLogin(authUser, guestData = null) {
  const uid = authUser?.uid;
  const fallbackName =
    String(authUser?.displayName || '').trim() ||
    String(guestData?.profile?.displayName || '').trim() ||
    String(authUser?.email || '').split('@')[0] ||
    'Học viên Thamie';

  const fallbackProfile = {
    uid: uid || '',
    email: authUser?.email || '',
    displayName: fallbackName,
    photoURL: authUser?.photoURL || guestData?.profile?.photoURL || '',
    studyGoal: String(guestData?.profile?.studyGoal || 'IELTS 7.0').trim(),
    dailyVocabGoal: Number(guestData?.dailyVocabGoal) || 10,
    updatedAt: new Date().toISOString(),
  };

  if (!isFirebaseReady || !db || !uid) {
    return {
      synced: false,
      mergedGuestCount: 0,
      profile: fallbackProfile,
      stats: guestData?.stats || { xp: 0, streak: 1, lastActiveDate: null, completedCount: 0 },
      flashcards: guestData?.flashcards || [],
      flashcardDecks: guestData?.flashcardDecks || [],
      mistakes: guestData?.mistakes || [],
      roadmaps: guestData?.roadmaps || [],
      dismissedTemplateIds: Array.isArray(guestData?.dismissedTemplateIds)
        ? guestData.dismissedTemplateIds
        : [],
      selfStudy: guestData?.selfStudy || null,
      studyLogs: guestData?.studyLogs || {},
    };
  }

  try {
    // 1. Fetch all Firestore user groups in parallel
    const [profileSnap, rootSnap, fcSnap, mistakesSnap, roadmapsSnap, selfStudySnap, studyLogsSnap] =
      await Promise.all([
        getDoc(profileDocRef(uid)),
        getDoc(userRootDocRef(uid)),
        getDoc(flashcardsDocRef(uid)),
        getDoc(mistakesDocRef(uid)),
        getDocs(roadmapsColRef(uid)),
        getDoc(selfStudyDocRef(uid)),
        getDocs(studyLogsColRef(uid)),
      ]);

    const remoteRootRaw = rootSnap.exists() ? rootSnap.data() : null;
    const remoteProfileRaw = profileSnap.exists()
      ? profileSnap.data()
      : remoteRootRaw;
    const remoteFcRaw = fcSnap.exists() ? fcSnap.data() : null;
    const remoteMistakesRaw = mistakesSnap.exists() ? mistakesSnap.data() : null;
    const remoteSelfStudyRaw = selfStudySnap.exists() ? selfStudySnap.data() : null;
    const remoteStudyLogsMap = {};
    studyLogsSnap.forEach((d) => {
      const data = d.data();
      if (data && /^\d{4}-\d{2}-\d{2}$/.test(data.date || d.id)) {
        const key = data.date || d.id;
        remoteStudyLogsMap[key] = normalizeStudyLog(data, key);
      }
    });
    const remoteRoadmaps = [];
    roadmapsSnap.forEach((d) => {
      const data = d.data();
      if (data && data.id) remoteRoadmaps.push(data);
    });

    const hasGuestData = Boolean(
      guestData &&
        ((guestData.flashcards?.length || 0) > 0 ||
          (guestData.flashcardDecks?.length || 0) > 0 ||
          (guestData.mistakes?.length || 0) > 0 ||
          (guestData.roadmaps?.length || 0) > 0 ||
          (guestData.stats?.xp || 0) > 0)
    );

    // 2. Merge Remote + Guest data non-destructively (Admin-controlled role/tier/isBanned always read from root/profile)
    const mergedStats = mergeStats(
      remoteProfileRaw?.stats || remoteRootRaw?.stats,
      hasGuestData ? guestData.stats : null
    );

    const userEmail = authUser.email || remoteRootRaw?.email || remoteProfileRaw?.email || '';
    const adminAccount = isAdminEmail(userEmail);
    const resolvedRole = adminAccount ? 'admin' : remoteRootRaw?.role || remoteProfileRaw?.role || 'user';
    const rawPlan = remoteRootRaw?.plan ?? remoteProfileRaw?.plan;
    const rawTier = remoteRootRaw?.tier ?? remoteProfileRaw?.tier;
    const resolvedPlan = normalizePlanId(rawPlan, rawTier, adminAccount);
    const resolvedTier =
      adminAccount || resolvedPlan === 'pro' || resolvedPlan === 'premium' ? 'pro' : 'free';
    const resolvedTrial = normalizeTrialState(remoteRootRaw?.trial ?? remoteProfileRaw?.trial);
    const baseUsage = normalizeUsageState(remoteRootRaw?.usage ?? remoteProfileRaw?.usage);
    const deviceId = getOrCreateDeviceId();
    const resolvedUsage = {
      ...baseUsage,
      activeDevices: Array.from(new Set([...(baseUsage.activeDevices || []), deviceId])).slice(-6),
    };
    const resolvedBanned = adminAccount
      ? false
      : Boolean(remoteRootRaw?.isBanned ?? remoteProfileRaw?.isBanned ?? false);
    const totalExercises = Math.max(
      Number(remoteRootRaw?.totalExercises) || 0,
      Number(remoteProfileRaw?.totalExercises) || 0,
      Number(mergedStats.completedCount) || 0
    );
    const nowIso = new Date().toISOString();

    const mergedProfile = {
      uid,
      email: userEmail,
      displayName: String(remoteProfileRaw?.displayName || remoteRootRaw?.displayName || fallbackName).trim(),
      photoURL: String(remoteProfileRaw?.photoURL || remoteRootRaw?.photoURL || authUser.photoURL || '').trim(),
      studyGoal: String(
        remoteProfileRaw?.studyGoal || guestData?.profile?.studyGoal || 'IELTS 7.0'
      ).trim(),
      dailyVocabGoal:
        Number.isFinite(Number(remoteProfileRaw?.dailyVocabGoal)) &&
        Number(remoteProfileRaw?.dailyVocabGoal) >= 5
          ? Number(remoteProfileRaw.dailyVocabGoal)
          : Number(guestData?.dailyVocabGoal) || 10,
      role: resolvedRole,
      plan: resolvedPlan,
      tier: resolvedTier,
      trial: resolvedTrial,
      usage: resolvedUsage,
      isBanned: resolvedBanned,
      totalExercises,
      lastActive: nowIso,
      updatedAt: nowIso,
    };

    const mergedDecks = mergeFlashcardDecks(
      remoteFcRaw?.decks || [],
      hasGuestData ? guestData.flashcardDecks || [] : []
    );
    const mergedCards = mergeFlashcards(
      remoteFcRaw?.cards || [],
      hasGuestData ? guestData.flashcards || [] : [],
      mergedDecks
    );
    const mergedMistakes = mergeMistakes(
      remoteMistakesRaw?.items || [],
      hasGuestData ? guestData.mistakes || [] : []
    );
    const mergedRoadmaps = mergeRoadmaps(
      remoteRoadmaps,
      hasGuestData ? guestData.roadmaps || [] : []
    );
    const remoteDismissedIds = Array.isArray(remoteProfileRaw?.dismissedTemplateIds)
      ? remoteProfileRaw.dismissedTemplateIds
      : Array.isArray(remoteRootRaw?.dismissedTemplateIds)
        ? remoteRootRaw.dismissedTemplateIds
        : [];
    const guestDismissedIds = Array.isArray(guestData?.dismissedTemplateIds)
      ? guestData.dismissedTemplateIds
      : [];
    const mergedDismissedTemplateIds = Array.from(
      new Set(
        [...remoteDismissedIds, ...guestDismissedIds]
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )
    );
    const mergedSelfStudy = mergeSelfStudyState(
      remoteSelfStudyRaw,
      guestData?.selfStudy || null
    );
    const mergedStudyLogs = mergeStudyLogsMap(
      remoteStudyLogsMap,
      guestData?.studyLogs || {}
    );

    const mergedGuestCount = hasGuestData
      ? (guestData.flashcards?.length || 0) +
        (guestData.mistakes?.length || 0) +
        (guestData.roadmaps?.length || 0)
      : 0;

    // 3. On brand-new accounts (or Admin), initialize governed account flags;
    //    on existing regular accounts, only write safe profile + valid device usage update (strict Firestore Rules safe!)
    const isBrandNewUser = !rootSnap.exists();
    const writes = [
      saveUserProfileGroup(uid, mergedProfile, mergedStats, {
        includeAccountFlags: isBrandNewUser || adminAccount,
        includeUsageOnly: !isBrandNewUser && !adminAccount,
      }),
    ];
    if (!remoteRootRaw?.createdAt) {
      writes.push(
        setDoc(userRootDocRef(uid), { createdAt: nowIso }, { merge: true }).catch(() => {})
      );
    }
    if (hasGuestData && ((guestData.flashcards?.length || 0) > 0 || (guestData.flashcardDecks?.length || 0) > 0)) {
      writes.push(saveUserFlashcardsGroup(uid, mergedCards, mergedDecks));
    }
    if (hasGuestData && (guestData.mistakes?.length || 0) > 0) {
      writes.push(saveUserMistakesGroup(uid, mergedMistakes));
    }
    if (hasGuestData && (guestData.roadmaps?.length || 0) > 0) {
      writes.push(saveUserRoadmapsBatchToCloud(uid, mergedRoadmaps));
    }
    if (mergedDismissedTemplateIds.length > remoteDismissedIds.length) {
      writes.push(saveDismissedTemplateIdsToCloud(uid, mergedDismissedTemplateIds));
    }
    if (
      guestData?.selfStudy &&
      ((guestData.selfStudy.actualStudySeconds || 0) >= 60 ||
        (guestData.selfStudy.customTracks?.length || 0) > 0)
    ) {
      writes.push(saveUserSelfStudyGroup(uid, mergedSelfStudy));
    }
    if (guestData?.studyLogs && Object.keys(guestData.studyLogs).length > 0) {
      writes.push(saveStudyLogsBatchToCloud(uid, mergedStudyLogs));
    }
    if (writes.length > 0) {
      await Promise.all(writes);
    }

    return {
      synced: true,
      mergedGuestCount,
      profile: mergedProfile,
      stats: mergedStats,
      remoteDailyFocus: remoteProfileRaw?.dailyFocus || null,
      flashcards: mergedCards,
      flashcardDecks: mergedDecks,
      mistakes: mergedMistakes,
      roadmaps: mergedRoadmaps,
      dismissedTemplateIds: mergedDismissedTemplateIds,
      selfStudy: mergedSelfStudy,
      studyLogs: mergedStudyLogs,
    };
  } catch (err) {
    console.warn('[userDataService] Không thể đồng bộ dữ liệu từ Firestore (dùng bản cục bộ):', err);
    return {
      synced: false,
      mergedGuestCount: 0,
      profile: fallbackProfile,
      stats: guestData?.stats || { xp: 0, streak: 1, lastActiveDate: null, completedCount: 0 },
      flashcards: guestData?.flashcards || [],
      flashcardDecks: guestData?.flashcardDecks || [],
      mistakes: guestData?.mistakes || [],
      roadmaps: guestData?.roadmaps || [],
      dismissedTemplateIds: Array.isArray(guestData?.dismissedTemplateIds)
        ? guestData.dismissedTemplateIds
        : [],
      selfStudy: guestData?.selfStudy || null,
      studyLogs: guestData?.studyLogs || {},
    };
  }
}
