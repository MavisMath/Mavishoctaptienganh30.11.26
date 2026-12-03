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
      selfStudy: guestData?.selfStudy || null,
      studyLogs: guestData?.studyLogs || {},
    };
  }
}
