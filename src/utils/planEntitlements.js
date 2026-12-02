// Centralized 4-Tier Plan, Trial 24h, Token Quota & Device Entitlement Engine
// Plans: 'free' | 'trial' | 'pro' | 'premium'

export const ADMIN_EMAIL = 'thamgiaovien2k4@gmail.com';
export const VALID_PLANS = ['free', 'trial', 'pro', 'premium'];
export const TRIAL_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours
export const ANTI_ABUSE_MAX_PER_MIN = 10;

export const PLAN_CATALOG = {
  free: {
    id: 'free',
    name: 'Free',
    monthlyPrice: 0,
    yearlyPrice: 0,
    dailyAiLimit: 3,
    monthlyBooksLimit: 0,
    maxDevices: 1,
    strictFocus: false,
    aiVocab3Langs: false,
    exportPdf: false,
    priorityModel: false,
    showUsageMeter: true,
  },
  trial: {
    id: 'trial',
    name: 'Trial 24h',
    monthlyPrice: 0,
    yearlyPrice: 0,
    dailyAiLimit: 10,
    monthlyBooksLimit: 1,
    maxTrialBooks: 1,
    maxTrialPages: 20,
    maxTrialChars: 25000,
    maxTrialDays: 3,
    maxDevices: 1,
    strictFocus: true,
    aiVocab3Langs: true,
    exportPdf: false,
    priorityModel: false,
    showUsageMeter: true,
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    monthlyPrice: 69000,
    yearlyPrice: 499000,
    dailyAiLimit: 30, // Fair Use 30 AI generations / day
    monthlyBooksLimit: 12,
    maxDevices: 2,
    strictFocus: true,
    aiVocab3Langs: true,
    exportPdf: false,
    priorityModel: true,
    showUsageMeter: true,
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    monthlyPrice: 169000,
    yearlyPrice: 1290000,
    dailyAiLimit: Infinity, // Shown strictly as "Không giới hạn"
    monthlyBooksLimit: Infinity,
    maxDevices: 4,
    strictFocus: true,
    aiVocab3Langs: true,
    exportPdf: true,
    priorityModel: true,
    showUsageMeter: false, // Never show % bar or numeric counter for Premium
  },
};

export function isAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

export function getTodayYmd(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentYm(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function toMillisSafe(ts) {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts instanceof Date) {
    const t = ts.getTime();
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof ts === 'object') {
    if (typeof ts?.toMillis === 'function') {
      try {
        const ms = ts.toMillis();
        return Number.isFinite(ms) ? ms : 0;
      } catch {
        return 0;
      }
    }
    if (typeof ts?.toDate === 'function') {
      try {
        const d = ts.toDate();
        const ms = d instanceof Date ? d.getTime() : 0;
        return Number.isFinite(ms) ? ms : 0;
      } catch {
        return 0;
      }
    }
    const sec = ts?.seconds ?? ts?._seconds;
    if (typeof sec === 'number' && Number.isFinite(sec)) {
      return sec * 1000;
    }
  }
  try {
    const parsed = Date.parse(String(ts));
    return Number.isNaN(parsed) ? 0 : parsed;
  } catch {
    return 0;
  }
}

export function getOrCreateDeviceId() {
  const KEY = 'mavis_device_id_v1';
  try {
    const existing = localStorage.getItem(KEY);
    if (existing && existing.length >= 8) return existing;
    const uaHash =
      typeof navigator !== 'undefined'
        ? Math.abs(
            Array.from(navigator.userAgent || '').reduce(
              (acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0,
              0
            )
          ).toString(36)
        : 'web';
    const next = `dev_${uaHash}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(KEY, next);
    return next;
  } catch {
    return 'dev_session';
  }
}

export function normalizePlanId(rawPlan, legacyTier = null, isAdmin = false) {
  if (isAdmin) return 'premium';
  const p = String(rawPlan || '').trim().toLowerCase();
  if (VALID_PLANS.includes(p)) return p;
  if (String(legacyTier || '').trim().toLowerCase() === 'pro') return 'pro';
  return 'free';
}

export function normalizeTrialState(rawTrial) {
  const t = rawTrial && typeof rawTrial === 'object' ? rawTrial : {};
  const startedMs = toMillisSafe(t.startedAt);
  const expiresMs = toMillisSafe(t.expiresAt);
  return {
    used: Boolean(t.used || startedMs > 0),
    startedAt: startedMs > 0 ? new Date(startedMs).toISOString() : null,
    expiresAt: expiresMs > 0 ? new Date(expiresMs).toISOString() : null,
    booksUsed: Math.max(0, Number(t.booksUsed) || 0),
  };
}

export function normalizeUsageState(rawUsage, nowDate = new Date()) {
  const u = rawUsage && typeof rawUsage === 'object' ? rawUsage : {};
  const today = getTodayYmd(nowDate);
  const ym = getCurrentYm(nowDate);

  const lastDailyReset =
    typeof u.lastDailyReset === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(u.lastDailyReset)
      ? u.lastDailyReset
      : today;
  const lastMonthlyReset =
    typeof u.lastMonthlyReset === 'string' && /^\d{4}-\d{2}$/.test(u.lastMonthlyReset)
      ? u.lastMonthlyReset
      : ym;

  const dailyAiCount =
    lastDailyReset === today ? Math.max(0, Number(u.dailyAiCount) || 0) : 0;
  const monthlyBooksCount =
    lastMonthlyReset === ym ? Math.max(0, Number(u.monthlyBooksCount) || 0) : 0;

  const activeDevices = Array.isArray(u.activeDevices)
    ? Array.from(
        new Set(u.activeDevices.map((d) => String(d || '').trim()).filter(Boolean))
      ).slice(-6)
    : [];

  return {
    dailyAiCount,
    lastDailyReset: today,
    monthlyBooksCount,
    lastMonthlyReset: ym,
    activeDevices,
  };
}

// Guest daily local AI counter (Free 3/day cap even before sign-in)
const GUEST_USAGE_KEY = 'mavis_guest_usage_v1';

export function readGuestUsageState(nowDate = new Date()) {
  try {
    const raw = localStorage.getItem(GUEST_USAGE_KEY);
    return normalizeUsageState(raw ? JSON.parse(raw) : null, nowDate);
  } catch {
    return normalizeUsageState(null, nowDate);
  }
}

export function incrementGuestDailyAiUsage(nowDate = new Date()) {
  const cur = readGuestUsageState(nowDate);
  const next = {
    ...cur,
    dailyAiCount: cur.dailyAiCount + 1,
    lastDailyReset: getTodayYmd(nowDate),
  };
  try {
    localStorage.setItem(GUEST_USAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function formatTrialRemaining(ms) {
  const safe = Math.max(0, Number(ms) || 0);
  const totalMin = Math.ceil(safe / 60000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours <= 0) return `${Math.max(1, mins)}p`;
  return `${hours}h${String(mins).padStart(2, '0')}p`;
}

/**
 * Computes complete 4-tier entitlements, Trial countdown, Soft-Lock flags, and quota limits.
 */
export function resolveUserAccess(authUser, userProfile, nowMs = Date.now()) {
  try {
    const safeAuth = authUser && typeof authUser === 'object' ? authUser : null;
    const safeProfile = userProfile && typeof userProfile === 'object' ? userProfile : {};
    const safeNowMs = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    const nowDate = new Date(safeNowMs);

    const email = String(safeAuth?.email || '').trim();
    const isAdmin = isAdminEmail(email);
    const isSignedIn = Boolean(safeAuth?.uid);
    const isBanned = Boolean(isSignedIn && !isAdmin && safeProfile?.isBanned === true);

    const rawPlan = isSignedIn
      ? normalizePlanId(safeProfile?.plan, safeProfile?.tier, isAdmin)
      : 'free';

    const trial = normalizeTrialState(safeProfile?.trial);
    const usage = isSignedIn
      ? normalizeUsageState(safeProfile?.usage, nowDate)
      : readGuestUsageState(nowDate);
    const activeDevices = Array.isArray(usage?.activeDevices) ? usage.activeDevices : [];

    const trialExpiresMs = toMillisSafe(trial?.expiresAt);
    const isTrialActive =
      !isAdmin &&
      isSignedIn &&
      rawPlan === 'trial' &&
      trialExpiresMs > safeNowMs;
    const isTrialExpired =
      !isAdmin &&
      isSignedIn &&
      (rawPlan === 'trial' || Boolean(trial?.used)) &&
      rawPlan !== 'pro' &&
      rawPlan !== 'premium' &&
      !isTrialActive;

    const trialRemainingMs = isTrialActive ? Math.max(0, trialExpiresMs - safeNowMs) : 0;
    const trialBadgeText = isTrialActive
      ? `Trial · còn ${formatTrialRemaining(trialRemainingMs)}`
      : '';

    // Effective active plan (expired trial degrades cleanly to 'free' while keeping Soft-Lock read access)
    const effectivePlan = isAdmin
      ? 'premium'
      : rawPlan === 'premium'
        ? 'premium'
        : rawPlan === 'pro'
          ? 'pro'
          : isTrialActive
            ? 'trial'
            : 'free';

    const spec = PLAN_CATALOG[effectivePlan] || PLAN_CATALOG.free;
    const hasPaidPlan = effectivePlan === 'pro' || effectivePlan === 'premium';
    const hasProAccess = isAdmin || hasPaidPlan || isTrialActive;

    // Soft-Lock: expired trial users still see their existing sample roadmap & cached days,
    // but cannot create new books or unlock uncached days without upgrading.
    const isRoadmapSoftLocked = isTrialExpired;
    const canStartTrial = isSignedIn && !isAdmin && effectivePlan === 'free' && !trial?.used;

    const dailyAiCount = Number(usage?.dailyAiCount) || 0;
    const dailyAiLimit = spec?.dailyAiLimit ?? 3;
    const dailyAiRemaining = Number.isFinite(dailyAiLimit)
      ? Math.max(0, dailyAiLimit - dailyAiCount)
      : Infinity;

    const monthlyBooksCount = Number(usage?.monthlyBooksCount) || 0;
    const monthlyBooksLimit = spec?.monthlyBooksLimit ?? 0;
    const monthlyBooksRemaining = Number.isFinite(monthlyBooksLimit)
      ? Math.max(0, monthlyBooksLimit - monthlyBooksCount)
      : Infinity;

    const maxDevices = Number(spec?.maxDevices) || 1;

    return {
      isSignedIn,
      isAdmin,
      isBanned,
      rawPlan,
      effectivePlan,
      // Backward compatibility alias ('pro' when trial/pro/premium)
      tier: hasProAccess ? 'pro' : 'free',
      hasProAccess,
      hasPaidPlan,
      isPremium: effectivePlan === 'premium',
      isPro: effectivePlan === 'pro',
      isFree: effectivePlan === 'free',
      isTrialActive,
      isTrialExpired,
      trialRemainingMs,
      trialBadgeText,
      canStartTrial,
      trial,
      usage,
      spec,
      hasRoadmapAccess: hasProAccess || isRoadmapSoftLocked,
      isRoadmapSoftLocked,
      hasStrictFocusAccess: Boolean(spec?.strictFocus),
      hasAiVocab3Langs: Boolean(spec?.aiVocab3Langs),
      canExportPdf: Boolean(spec?.exportPdf),
      isPriorityModel: Boolean(spec?.priorityModel),
      showUsageMeter: Boolean(spec?.showUsageMeter),
      dailyAiCount,
      dailyAiLimit,
      dailyAiRemaining,
      monthlyBooksCount,
      monthlyBooksLimit,
      monthlyBooksRemaining,
      maxDevices,
      activeDevicesCount: activeDevices.length,
      isDeviceLimitExceeded: isSignedIn && !isAdmin && activeDevices.length > maxDevices,
    };
  } catch {
    const spec = PLAN_CATALOG.free;
    const trial = normalizeTrialState(null);
    const usage = normalizeUsageState(null);
    return {
      isSignedIn: false,
      isAdmin: false,
      isBanned: false,
      rawPlan: 'free',
      effectivePlan: 'free',
      tier: 'free',
      hasProAccess: false,
      hasPaidPlan: false,
      isPremium: false,
      isPro: false,
      isFree: true,
      isTrialActive: false,
      isTrialExpired: false,
      trialRemainingMs: 0,
      trialBadgeText: '',
      canStartTrial: false,
      trial,
      usage,
      spec,
      hasRoadmapAccess: false,
      isRoadmapSoftLocked: false,
      hasStrictFocusAccess: false,
      hasAiVocab3Langs: false,
      canExportPdf: false,
      isPriorityModel: false,
      showUsageMeter: true,
      dailyAiCount: 0,
      dailyAiLimit: spec.dailyAiLimit,
      dailyAiRemaining: spec.dailyAiLimit,
      monthlyBooksCount: 0,
      monthlyBooksLimit: 0,
      monthlyBooksRemaining: 0,
      maxDevices: spec.maxDevices,
      activeDevicesCount: 0,
      isDeviceLimitExceeded: false,
    };
  }
}

/**
 * Checks whether the current user can invoke an AI generation (Quick Study / Remix / Day Gen).
 */
export function checkAiQuota(access) {
  if (!access || typeof access !== 'object') return { allowed: true };
  if (access?.isAdmin || access?.isPremium) return { allowed: true };
  const limit = access?.dailyAiLimit;
  const used = Number(access?.dailyAiCount) || 0;
  if (Number.isFinite(limit) && used >= limit) {
    return {
      allowed: false,
      reason: 'DAILY_AI_LIMIT',
      limit,
      used,
      plan: access?.effectivePlan || 'free',
    };
  }
  return { allowed: true };
}

/**
 * Checks whether the user can create a new Study Roadmap book.
 */
export function checkRoadmapCreateQuota(access) {
  if (!access || typeof access !== 'object') return { allowed: false, reason: 'LOGIN_REQUIRED' };
  if (access?.isAdmin || access?.isPremium) return { allowed: true };
  if (access?.isRoadmapSoftLocked) {
    return { allowed: false, reason: 'TRIAL_EXPIRED' };
  }
  if (access?.isTrialActive) {
    const maxTrialBooks = PLAN_CATALOG?.trial?.maxTrialBooks ?? 1;
    if ((Number(access?.trial?.booksUsed) || 0) >= maxTrialBooks) {
      return { allowed: false, reason: 'TRIAL_BOOK_LIMIT' };
    }
    return { allowed: true, isTrialSample: true };
  }
  if (access?.isPro) {
    const proLimit = PLAN_CATALOG?.pro?.monthlyBooksLimit ?? 12;
    if ((Number(access?.monthlyBooksCount) || 0) >= proLimit) {
      return {
        allowed: false,
        reason: 'PRO_MONTHLY_BOOK_LIMIT',
        limit: proLimit,
      };
    }
    return { allowed: true };
  }
  return { allowed: false, reason: 'UPGRADE_REQUIRED' };
}

export function formatVnd(amount) {
  const n = Number(amount) || 0;
  if (n <= 0) return '0đ';
  return `${n.toLocaleString('vi-VN')}đ`;
}
