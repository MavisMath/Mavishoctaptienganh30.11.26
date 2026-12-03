import React, { useState, useCallback, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import {
  PlusCircle,
  FolderOpen,
  BookX,
  Layers,
  Flame,
  Star,
  SlidersHorizontal,
  BookOpenCheck,
  Map as MapIcon,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  LogIn,
  LogOut,
  Lock,
  Check,
  ChevronDown,
  Headphones,
  User,
  Crown,
  Calculator,
  Heart,
  Moon,
  Sun,
  Clock,
  Image as ImageIcon,
  Palette,
  Film,
  Waves,
  MousePointerClick,
  EyeOff,
  Settings,
  Volume2,
  VolumeX,
  Sparkles,
  LayoutDashboard,
  GraduationCap,
  Globe,
  ExternalLink,
  Gem,
} from 'lucide-react';
import ThamieLogo from './components/ThamieLogo';
import PinkButterflyIcon from './components/PinkButterflyIcon';
import UploadZone from './components/UploadZone';
import LiveClockText from './components/LiveClockText';
import AmbientSkyCanvas from './components/AmbientSkyCanvas';
import ClickBurstOverlay from './components/ClickBurstOverlay';
import { UserAvatar } from './components/UserAvatar';
import {
  configureStudyTimerCallbacks,
  hydrateStudyTimeFromState,
  setTimerRuntimeFlags,
  startStudyTimeTracker,
  usePomodoroRunning,
} from './utils/studyTimerStore';
import {
  isSoundEnabled,
  toggleSoundEnabled,
  subscribeSoundEnabled,
  installAudioAutoUnlock,
  unlockAudioContext,
  playTap,
} from './utils/soundEffects';
import { useLanguage } from './context/LanguageContext';
import { useTheme, getThemeModeIcon } from './context/ThemeContext';
import HighlightTooltip from './components/HighlightTooltip';
import { SavedVocabProvider } from './components/SavedKeywordHighlighter';
import ErrorBoundary from './components/ErrorBoundary';
import ProFeatureGate from './components/ProFeatureGate';

// Resilient React.lazy wrapper: verifies default export and retries once on transient chunk fetch errors
function lazyWithRetry(importer) {
  return lazy(async () => {
    try {
      const mod = await importer();
      if (!mod || !mod.default) {
        throw new Error('Component module is missing a default export.');
      }
      return mod;
    } catch (firstErr) {
      await new Promise((r) => setTimeout(r, 300));
      const retryMod = await importer();
      if (!retryMod || !retryMod.default) {
        throw firstErr;
      }
      return retryMod;
    }
  });
}

// Code-split heavy secondary tabs & modals so initial bundle loads fast on mobile & desktop
const InteractiveExercise = lazyWithRetry(() => import('./components/InteractiveExercise'));
const SavedLibrary = lazyWithRetry(() => import('./components/SavedLibrary'));
const MistakeNotebook = lazyWithRetry(() => import('./components/MistakeNotebook'));
const FlashcardDeck = lazyWithRetry(() => import('./components/FlashcardDeck'));
const StudyRoadmap = lazyWithRetry(() => import('./components/StudyRoadmap'));
const SelfStudyHub = lazyWithRetry(() => import('./components/SelfStudyHub'));
const SelfStudyMiniPlayer = lazyWithRetry(() => import('./components/SelfStudyMiniPlayer'));
const ZenWallpaperDock = lazyWithRetry(() => import('./components/ZenWallpaperDock'));
const AdminDashboard = lazyWithRetry(() => import('./components/AdminDashboard'));
const PricingModal = lazyWithRetry(() => import('./components/PricingModal'));
const FloatingAssistant = lazyWithRetry(() => import('./components/FloatingAssistant'));
const ApiKeyModal = lazyWithRetry(() => import('./components/ApiKeyModal'));
const AuthModal = lazyWithRetry(() => import('./components/AuthModal'));
const UserProfileModal = lazyWithRetry(() => import('./components/UserProfileModal'));

function LazyTabFallback() {
  return (
    <div className="w-[calc(100%-24px)] sm:w-full max-w-2xl mx-auto py-12 px-4">
      <div className="card-pastel p-8 flex flex-col items-center justify-center gap-3 text-center">
        <div className="w-9 h-9 rounded-full border-2 border-[#E07A8B]/30 border-t-[#E07A8B] animate-spin" />
        <span className="text-xs font-bold text-[#7D5D4E]">Đang tải...</span>
      </div>
    </div>
  );
}
import {
  DEFAULT_DECK_ID,
  getApiKey,
  saveApiKey,
  getGeminiModel,
  saveGeminiModel,
  getSavedDocuments,
  saveDocuments,
  getMistakes,
  saveMistakes,
  getFlashcards,
  saveFlashcards,
  getFlashcardDecks,
  saveFlashcardDecks,
  getDailyVocabGoal,
  saveDailyVocabGoal,
  getLocalTodayDateString,
  getOrCreateGuestFocusUid,
  getDailyFocusState,
  saveDailyFocusState,
  getSelfStudyState,
  saveSelfStudyState,
  normalizeSelfStudyState,
  getStudyLogsMap,
  saveStudyLogsMap,
  upsertStudyLog,
  getLocalUserProfile,
  saveLocalUserProfile,
  getRoadmapSchedules,
  saveRoadmapSchedules,
  readGuestWorkspaceForMerge,
  setActiveStorageUid,
  resetLocalUserWorkspaceToGuest,
  normalizeFlashcard,
  normalizeFlashcardDeck,
  getUserStats,
  saveUserStats,
  awardUserProgress,
} from './utils/storage';
import {
  loadWorkspaceSession,
  saveWorkspaceSession,
  clearWorkspaceSession,
  clearExerciseDraft,
  clearAllExerciseDrafts,
} from './utils/sessionDraftStore';
import { subscribeAuthState, signOutUser } from './services/userProfileService';
import {
  ADMIN_EMAIL,
  resolveUserAccess,
  syncUserDataOnLogin,
  saveUserProfileGroup,
  recordUserExerciseActivity,
  subscribeUserAccountControl,
  activateUserTrial24h,
  recordUserAiUsage,
  recordUserRoadmapBookCreated,
  loadCachedWorksheetFromCloud,
  saveCachedWorksheetToCloud,
  saveUserFlashcardsGroup,
  saveUserMistakesGroup,
  saveUserSelfStudyGroup,
  saveStudyLogToCloud,
  saveUserRoadmapToCloud,
  saveRoadmapDayExerciseToCloud,
  syncDailyFocusStatus,
} from './services/userDataService';
import {
  checkAiQuota,
  incrementGuestDailyAiUsage,
} from './utils/planEntitlements';
import {
  computeWorksheetContentHash,
  getLocalCachedWorksheet,
  saveLocalCachedWorksheet,
} from './utils/aiWorksheetCache';
import {
  DEFAULT_MUSIC_PLAYLISTS,
  resolveNextTrackPointer,
} from './data/studyMusicCatalog';
import { loadYouTubeIframeApi } from './utils/youtubePlayerHelper';
import { playGameSound } from './utils/vocabAudio';
import {
  checkServerApiStatus,
  parseDocumentToWorksheet,
  generateSimilarPractice,
  setAiRuntimeContext,
} from './services/geminiService';
import { parseSharedQuizFromUrl } from './utils/shareLink';
import {
  deleteAudioFileFromDB,
  getRoadmapDayExerciseFromDB,
} from './utils/indexedDbHelper';
import { DEMO_WORKSHEET } from './data/demoWorksheet';

export default function App() {
  const { lang, setLang, t, languages } = useLanguage();
  const {
    themeMode,
    backgroundStyle,
    bgMotionEnabled,
    minimalWavesEnabled,
    effectiveTheme,
    setThemeMode,
    setBackgroundStyle,
    toggleBgMotion,
    toggleMinimalWaves,
    effectsEnabled,
    anyVisualMotionEnabled,
    ambientEffectsEnabled,
    clickEffectsEnabled,
    toggleAmbientEffects,
    toggleClickEffects,
    setAllEffects,
    setAllVisualEffects,
    timeMeta,
  } = useTheme();

  // Compact Navbar Dropdown State ('theme' | 'effects' | 'lang' | 'avatar' | 'apps' | null) & Mobile Quick Settings Sheet
  const [openNavMenu, setOpenNavMenu] = useState(null);
  const [showMobileSheet, setShowMobileSheet] = useState(false);
  const [assistantOpenTrigger, setAssistantOpenTrigger] = useState(0);
  const navDropdownRef = useRef(null);

  useEffect(() => {
    if (!openNavMenu && !showMobileSheet) return undefined;
    const handleOutsideClick = (e) => {
      if (openNavMenu && navDropdownRef.current && !navDropdownRef.current.contains(e.target)) {
        setOpenNavMenu(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpenNavMenu(null);
        setShowMobileSheet(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openNavMenu, showMobileSheet]);

  const activeThemeIcon =
    backgroundStyle === 'minimal'
      ? effectiveTheme === 'night'
        ? '🌙'
        : '☀️'
      : getThemeModeIcon(themeMode);

  const [documents, setDocuments] = useState(() => getSavedDocuments());
  const initialSession = useMemo(() => {
    const saved = loadWorkspaceSession();
    const docExists = Boolean(
      saved.activeDocId && documents.some((d) => d.id === saved.activeDocId)
    );
    const resolvedDocId = docExists ? saved.activeDocId : null;
    let resolvedTab = saved.activeTab || 'upload';
    if (resolvedTab === 'study' && !resolvedDocId) {
      resolvedTab = 'upload';
    }
    const resolvedQuickView =
      saved.lastQuickView === 'study' && resolvedDocId ? 'study' : 'upload';
    return {
      activeTab: resolvedTab,
      lastQuickView: resolvedQuickView,
      activeDocId: resolvedDocId,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [activeTab, setActiveTab] = useState(() => initialSession.activeTab); // 'upload' | 'study' | 'roadmap' | 'library' | 'mistakes' | 'flashcards' | 'selfstudy' | 'admin'
  const [lastQuickView, setLastQuickView] = useState(() => initialSession.lastQuickView); // remembers whether Tab 1 ("Làm bài nhanh") is on upload or active exercise
  const [visitedTabs, setVisitedTabs] = useState(() => ({
    [initialSession.activeTab]: true,
  }));
  const scrollPositionsRef = useRef({});
  const activeTabRef = useRef(activeTab);
  const hasRestoredInitialTabRef = useRef(false);

  const navigateToTab = useCallback((nextTab, { resetScroll = false } = {}) => {
    if (!nextTab) return;
    const currentTab = activeTabRef.current;

    if (nextTab === currentTab) {
      if (resetScroll && typeof window !== 'undefined') {
        const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
      }
      return;
    }

    if (typeof window !== 'undefined') {
      scrollPositionsRef.current[currentTab] = Math.max(
        0,
        window.scrollY || document.documentElement.scrollTop || 0
      );
    }
    if (resetScroll) {
      scrollPositionsRef.current[nextTab] = 0;
    }

    activeTabRef.current = nextTab;
    setVisitedTabs((prev) => (prev[nextTab] ? prev : { ...prev, [nextTab]: true }));
    setActiveTab(nextTab);
  }, []);

  const [apiKey, setApiKey] = useState(() => getApiKey());
  const [model, setModel] = useState(() => getGeminiModel());
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);
  const [showApiModal, setShowApiModal] = useState(false);

  const [activeDocId, setActiveDocId] = useState(() => initialSession.activeDocId);
  const [activeRoadmapDoc, setActiveRoadmapDoc] = useState(null);
  const [isStudentMode, setIsStudentMode] = useState(false);
  const [mistakes, setMistakes] = useState(() => getMistakes());
  const [flashcards, setFlashcards] = useState(() => getFlashcards());
  const [flashcardDecks, setFlashcardDecks] = useState(() => getFlashcardDecks());
  const [dailyVocabGoal, setDailyVocabGoal] = useState(() => getDailyVocabGoal());
  const [stats, setStats] = useState(() => getUserStats());

  // Firebase Auth & User Profile state (gracefully runs in Local/Guest mode when Firebase env vars aren't set)
  const [authUser, setAuthUser] = useState(null);
  const [userProfile, setUserProfile] = useState(() => getLocalUserProfile());
  const [isProfileCloudSynced, setIsProfileCloudSynced] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [pricingHighlight, setPricingHighlight] = useState('pro');
  const [pricingReason, setPricingReason] = useState('');
  const [guestUsageTick, setGuestUsageTick] = useState(0);
  const [completedRoadmapsCount, setCompletedRoadmapsCount] = useState(0);
  const [roadmapSyncVersion, setRoadmapSyncVersion] = useState(0);
  const [dailyFocusState, setDailyFocusState] = useState(() => getDailyFocusState());
  const [selfStudyState, setSelfStudyState] = useState(() => getSelfStudyState());
  const [studyLogs, setStudyLogs] = useState(() => getStudyLogsMap());

  // Persistent Self-Study YouTube Music Player State (Pomodoro & 1-sec Study Seconds live in isolated studyTimerStore!)
  const [musicCategory, setMusicCategory] = useState('motivation');
  const [musicIndex, setMusicIndex] = useState(0);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [hasStartedMusic, setHasStartedMusic] = useState(false);
  const [miniPlayerDismissed, setMiniPlayerDismissed] = useState(false);
  const [miniPlayerMinimized, setMiniPlayerMinimized] = useState(false);

  // Floating Butterfly Assistant visibility (persisted in localStorage so user can hide/show anytime)
  const [showFloatingAssistant, setShowFloatingAssistant] = useState(() => {
    try {
      const raw = localStorage.getItem('thamie_assistant_visible_v1');
      return raw === null ? true : raw !== 'false';
    } catch {
      return true;
    }
  });

  const setFloatingAssistantVisible = useCallback((nextVal) => {
    setShowFloatingAssistant((prev) => {
      const resolved = typeof nextVal === 'function' ? nextVal(prev) : Boolean(nextVal);
      try {
        localStorage.setItem('thamie_assistant_visible_v1', resolved ? 'true' : 'false');
      } catch {
        // ignore storage quota errors
      }
      return resolved;
    });
  }, []);

  // Only toggles on Start/Pause/Reset/Complete (NEVER re-renders App.jsx every second!)
  const pomodoroRunning = usePomodoroRunning();

  const ytMountRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const ytReadyRef = useRef(false);
  const ytConsecutiveErrorsRef = useRef(0);
  const ytRuntimeRef = useRef({});
  const hiddenSinceMsRef = useRef(null);
  const lastActivityMsRef = useRef(Date.now());
  const selfStudyRef = useRef(selfStudyState);
  selfStudyRef.current = selfStudyState;

  const cloudHydratedUidRef = useRef(null);
  const prevUnlockedRef = useRef(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isRemixing, setIsRemixing] = useState(false);
  const [isZenMode, setIsZenMode] = useState(false);
  const [soundEffectsEnabled, setSoundEffectsEnabled] = useState(() => isSoundEnabled());
  const enteredNativeFsRef = useRef(false);
  const [toasts, setToasts] = useState([]);
  const mainContentRef = useRef(null);

  useEffect(() => {
    installAudioAutoUnlock();
    return subscribeSoundEnabled(setSoundEffectsEnabled);
  }, []);

  const handleToggleSoundEffects = useCallback(() => {
    const next = toggleSoundEnabled();
    setSoundEffectsEnabled(next);
  }, []);

  // Crisp Duolingo-style tap sound on interactive buttons, tabs & options across the entire app
  // Uses capture phase so controls calling e.stopPropagation() (e.g. quiz choices) still trigger,
  // and defers playTap() by 1 microtask so synchronous playSuccess/playError/playCelebration take priority.
  useEffect(() => {
    const handleGlobalUiClick = (e) => {
      if (!isSoundEnabled()) return;
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('[data-sound-toggle="true"], [data-no-click-sound="true"]')) return;
      const interactive = target.closest(
        'button, a, [role="tab"], [role="button"], [role="menuitem"], [role="menuitemradio"], [role="option"], input[type="radio"], input[type="checkbox"], label'
      );
      if (!interactive || interactive.disabled || interactive.dataset?.selfClickSound === 'true') {
        return;
      }
      unlockAudioContext();
      // Defer to the next macrotask (~1ms) so capture + target + React onClick finish first;
      // if React onClick triggers playSuccess/playError/playCelebration, playTap auto-suppresses.
      window.setTimeout(() => {
        playTap();
      }, 0);
    };
    window.addEventListener('click', handleGlobalUiClick, { capture: true, passive: true });
    return () => window.removeEventListener('click', handleGlobalUiClick, { capture: true });
  }, []);

  const handleEnterZenMode = useCallback(() => {
    setIsZenMode(true);
    try {
      const el = document.documentElement;
      if (el?.requestFullscreen && !document.fullscreenElement) {
        const maybePromise = el.requestFullscreen();
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise
            .then(() => {
              enteredNativeFsRef.current = true;
            })
            .catch(() => {
              enteredNativeFsRef.current = false;
            });
        }
      }
    } catch {
      enteredNativeFsRef.current = false;
    }
  }, []);

  const handleExitZenMode = useCallback(() => {
    setIsZenMode(false);
    enteredNativeFsRef.current = false;
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isZenMode) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleExitZenMode();
      }
    };
    const onFullscreenChange = () => {
      if (enteredNativeFsRef.current && !document.fullscreenElement) {
        enteredNativeFsRef.current = false;
        setIsZenMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [isZenMode, handleExitZenMode]);

  const notify = useCallback((message, type = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Persist changes safely
  useEffect(() => {
    saveDocuments(documents);
  }, [documents]);

  useEffect(() => {
    saveMistakes(mistakes);
  }, [mistakes]);

  useEffect(() => {
    saveFlashcards(flashcards);
  }, [flashcards]);

  useEffect(() => {
    saveFlashcardDecks(flashcardDecks);
  }, [flashcardDecks]);

  const activeDocument = documents.find((d) => d.id === activeDocId) || null;
  const unresolvedMistakeCount = mistakes.filter((m) => !m.mastered).length;
  // Minute-only tick ONLY when Trial 24h is active (keeps countdown fresh with 0 timer re-renders for Free/Pro/Premium)
  const [trialMinuteTick, setTrialMinuteTick] = useState(0);
  useEffect(() => {
    if (userProfile?.plan !== 'trial') return undefined;
    const id = window.setInterval(() => {
      if (!document.hidden) setTrialMinuteTick((n) => n + 1);
    }, 60000);
    return () => window.clearInterval(id);
  }, [userProfile?.plan]);

  // Always let requests run directly against /api/gemini without blocking users to enter a key
  const isAiReady = true;
  const userAccess = useMemo(
    () => resolveUserAccess(authUser, userProfile, Date.now()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [authUser, userProfile, trialMinuteTick, guestUsageTick]
  );
  const {
    isAdmin,
    isBanned: isUserBanned,
    hasProAccess,
    hasRoadmapAccess,
  } = userAccess;

  // Keep geminiService runtime context synced with current UID & effective 4-tier plan (Model Routing + Anti-Abuse)
  useEffect(() => {
    setAiRuntimeContext({
      uid: authUser?.uid || '',
      plan: userAccess.effectivePlan,
    });
  }, [authUser?.uid, userAccess.effectivePlan]);

  const openPricingModal = useCallback((highlight = 'pro', reason = '') => {
    setPricingHighlight(highlight || 'pro');
    setPricingReason(reason || '');
    setShowPricingModal(true);
  }, []);

  const handleStartTrial24h = useCallback(async () => {
    if (!authUser?.uid) {
      setShowPricingModal(false);
      setShowAuthModal(true);
      notify('Đăng nhập Google để mở ngay 24h dùng thử Pro miễn phí nhé!', 'info');
      return;
    }
    try {
      const res = await activateUserTrial24h(authUser.uid, userProfile);
      setUserProfile(res.profile);
      saveLocalUserProfile(res.profile);
      setShowPricingModal(false);
      notify(
        '✨ Đã kích hoạt Dùng thử Pro miễn phí 24h! Mở khóa Lộ trình sách mẫu (≤ 20 trang, 3 ngày) & Chế độ Kỷ luật.',
        'success'
      );
    } catch (err) {
      notify(err?.message || 'Không thể kích hoạt dùng thử 24h lúc này.', 'error');
    }
  }, [authUser?.uid, userProfile, notify]);

  const handleConsumeAiUsage = useCallback(() => {
    if (userAccess.isAdmin || userAccess.isPremium) return;
    if (authUser?.uid) {
      recordUserAiUsage(authUser.uid, userProfile?.usage)
        .then((nextUsage) => {
          setUserProfile((prev) => {
            const next = { ...prev, usage: nextUsage };
            saveLocalUserProfile(next);
            return next;
          });
        })
        .catch(() => {});
    } else {
      incrementGuestDailyAiUsage();
      setGuestUsageTick((v) => v + 1);
    }
  }, [authUser?.uid, userAccess.isAdmin, userAccess.isPremium, userProfile?.usage]);

  const handleRoadmapBookCreated = useCallback(
    ({ isTrialMode = false } = {}) => {
      if (!authUser?.uid || userAccess.isAdmin || userAccess.isPremium) return;
      recordUserRoadmapBookCreated(authUser.uid, {
        currentUsage: userProfile?.usage,
        currentTrial: userProfile?.trial,
        isTrialMode,
      })
        .then(({ usage: nextUsage, trial: nextTrial }) => {
          setUserProfile((prev) => {
            const next = {
              ...prev,
              usage: nextUsage,
              ...(nextTrial ? { trial: nextTrial } : {}),
            };
            saveLocalUserProfile(next);
            return next;
          });
        })
        .catch(() => {});
    },
    [authUser?.uid, userAccess.isAdmin, userAccess.isPremium, userProfile?.usage, userProfile?.trial]
  );

  // Check whether backend /api/gemini has GEMINI_API_KEY configured on startup & when modal closes
  const refreshServerApiStatus = useCallback(async () => {
    const status = await checkServerApiStatus();
    setServerKeyConfigured(status.serverKeyConfigured);
  }, []);

  useEffect(() => {
    refreshServerApiStatus();
  }, [refreshServerApiStatus]);

  // Helper to compute completed 100% roadmaps count for User Profile stats
  const refreshCompletedRoadmapsCount = useCallback(() => {
    const schedules = getRoadmapSchedules();
    const count = (Array.isArray(schedules) ? schedules : []).filter((rm) => {
      const sessions = Array.isArray(rm?.sessions) ? rm.sessions : [];
      return sessions.length > 0 && sessions.every((s) => Boolean(s.completed));
    }).length;
    setCompletedRoadmapsCount(count);
  }, []);

  useEffect(() => {
    refreshCompletedRoadmapsCount();
  }, [activeTab, showProfileModal, refreshCompletedRoadmapsCount]);

  // Subscribe to Firebase Auth state -> Hydrate per-UID Firestore workspace & perform automatic Guest Merge
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuthState(async (fbUser) => {
      if (!active) return;
      setAuthUser(fbUser);

      if (!fbUser) {
        cloudHydratedUidRef.current = null;
        setIsProfileCloudSynced(false);
        return;
      }

      // Only merge localStorage if current workspace belongs to Guest (never leaks Account A -> Account B!)
      const guestSnapshot = readGuestWorkspaceForMerge();
      const result = await syncUserDataOnLogin(fbUser, guestSnapshot);
      if (!active) return;

      // Apply hydrated per-UID workspace cleanly
      setActiveStorageUid(fbUser.uid);
      setUserProfile(result.profile);
      saveLocalUserProfile(result.profile);

      const syncedGoal = result.profile?.dailyVocabGoal || 10;
      setDailyVocabGoal(syncedGoal);
      saveDailyVocabGoal(syncedGoal);

      setStats(result.stats);
      saveUserStats(result.stats);

      setFlashcardDecks(result.flashcardDecks);
      saveFlashcardDecks(result.flashcardDecks);

      setFlashcards(result.flashcards);
      saveFlashcards(result.flashcards);

      setMistakes(result.mistakes);
      saveMistakes(result.mistakes);

      saveRoadmapSchedules(result.roadmaps);
      setRoadmapSyncVersion((v) => v + 1);
      refreshCompletedRoadmapsCount();

      if (result.selfStudy) {
        const syncedSelfStudy = saveSelfStudyState(result.selfStudy);
        setSelfStudyState(syncedSelfStudy);
        hydrateStudyTimeFromState(syncedSelfStudy);
      }
      if (result.studyLogs) {
        const syncedLogs = saveStudyLogsMap(result.studyLogs);
        setStudyLogs(syncedLogs);
      }

      // Merge remote today's focus unlock status if user already unlocked on another device
      const todayKey = getLocalTodayDateString();
      if (result.remoteDailyFocus && result.remoteDailyFocus.date === todayKey) {
        setDailyFocusState((prev) => {
          const mergedFocus = {
            date: todayKey,
            roadmapCompletedToday: Boolean(
              (prev.date === todayKey && prev.roadmapCompletedToday) ||
                result.remoteDailyFocus.roadmapCompletedToday
            ),
            manualUnlocked: Boolean(
              (prev.date === todayKey && prev.manualUnlocked) ||
                result.remoteDailyFocus.manualUnlocked
            ),
          };
          saveDailyFocusState(mergedFocus);
          return mergedFocus;
        });
      }

      setIsProfileCloudSynced(result.synced);
      cloudHydratedUidRef.current = fbUser.uid;

      if (result.synced && result.mergedGuestCount > 0) {
        notify(t('toasts.guestMerged', { count: result.mergedGuestCount }), 'success');

        // Background-sync any Guest-cached parsed roadmap day exercise JSONs to Firestore
        (guestSnapshot?.roadmaps || []).forEach((rm) => {
          (rm.sessions || []).forEach((s) => {
            if (!s.cached) return;
            getRoadmapDayExerciseFromDB(rm.id, s.sessionIndex)
              .then((cachedDoc) => {
                if (cachedDoc) {
                  saveRoadmapDayExerciseToCloud(fbUser.uid, rm.id, s.sessionIndex, cachedDoc);
                }
              })
              .catch(() => {});
          });
        });
      }
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [notify, refreshCompletedRoadmapsCount]);

  // Subscribe in real-time to Admin/Plan flags (`role`, `plan`, `tier`, `trial`, `usage`, `isBanned`) on users/{uid}
  useEffect(() => {
    if (!authUser?.uid) return undefined;
    return subscribeUserAccountControl(authUser.uid, (flags) => {
      let upgradedPlanLabel = '';
      setUserProfile((prev) => {
        const same =
          prev?.role === flags.role &&
          prev?.tier === flags.tier &&
          prev?.plan === flags.plan &&
          Boolean(prev?.isBanned) === Boolean(flags.isBanned) &&
          JSON.stringify(prev?.trial || null) === JSON.stringify(flags.trial || null) &&
          JSON.stringify(prev?.usage || null) === JSON.stringify(flags.usage || null);
        if (same) return prev;
        if (
          (prev?.plan === 'free' || prev?.plan === 'trial' || prev?.tier === 'free') &&
          (flags.plan === 'pro' || flags.plan === 'premium') &&
          !flags.isBanned
        ) {
          upgradedPlanLabel = flags.plan === 'premium' ? 'Premium' : 'Pro';
        }
        const next = { ...prev, ...flags };
        saveLocalUserProfile(next);
        return next;
      });
      if (upgradedPlanLabel) {
        notify(
          upgradedPlanLabel === 'Premium'
            ? '💎 Tài khoản của bạn đã được nâng cấp lên gói Premium (Không giới hạn)!'
            : t('toasts.proActivated'),
          'success'
        );
      }
    });
  }, [authUser?.uid, notify, t]);

  // Close all open modals & pause Self-Study playback immediately if account becomes banned realtime
  useEffect(() => {
    if (!isUserBanned) return;
    setShowProfileModal(false);
    setShowApiModal(false);
    setShowAuthModal(false);
    setMusicPlaying(false);
    try {
      ytPlayerRef.current?.pauseVideo?.();
    } catch {
      // ignore
    }
  }, [isUserBanned]);

  // Never keep a non-admin user on the 'admin' tab
  useEffect(() => {
    if (!isAdmin && activeTab === 'admin') {
      navigateToTab('upload', { resetScroll: true });
    }
  }, [isAdmin, activeTab, navigateToTab]);

  // Restore saved per-tab scroll position smoothly after Keep-Alive tab becomes visible
  useEffect(() => {
    activeTabRef.current = activeTab;
    setVisitedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));

    if (!hasRestoredInitialTabRef.current) {
      hasRestoredInitialTabRef.current = true;
      return undefined;
    }

    const targetY = scrollPositionsRef.current[activeTab] ?? 0;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        window.scrollTo({
          top: targetY,
          behavior: prefersReduced ? 'auto' : 'smooth',
        });
      });
    });

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [activeTab]);

  // Auto-persist workspace tab, quick view & active document in localStorage for F5 reload recovery
  useEffect(() => {
    if (isStudentMode || activeTab === 'admin') return;
    saveWorkspaceSession({
      activeTab,
      lastQuickView,
      activeDocId: activeDocId || null,
    });
  }, [activeTab, lastQuickView, activeDocId, isStudentMode]);

  // Background debounced Firestore sync for Profile + Stats (runs only AFTER hydration for this uid)
  useEffect(() => {
    if (!authUser?.uid || cloudHydratedUidRef.current !== authUser.uid) return;
    const timer = window.setTimeout(() => {
      saveUserProfileGroup(
        authUser.uid,
        { ...userProfile, dailyVocabGoal },
        stats
      ).catch(() => {});
    }, 500);
    return () => window.clearTimeout(timer);
  }, [authUser?.uid, stats, dailyVocabGoal, userProfile]);

  // Background debounced Firestore sync for Flashcards + Decks
  useEffect(() => {
    if (!authUser?.uid || cloudHydratedUidRef.current !== authUser.uid) return;
    const timer = window.setTimeout(() => {
      saveUserFlashcardsGroup(authUser.uid, flashcards, flashcardDecks).catch(() => {});
    }, 500);
    return () => window.clearTimeout(timer);
  }, [authUser?.uid, flashcards, flashcardDecks]);

  // Background debounced Firestore sync for Mistakes Notebook
  useEffect(() => {
    if (!authUser?.uid || cloudHydratedUidRef.current !== authUser.uid) return;
    const timer = window.setTimeout(() => {
      saveUserMistakesGroup(authUser.uid, mistakes).catch(() => {});
    }, 500);
    return () => window.clearTimeout(timer);
  }, [authUser?.uid, mistakes]);

  // Background debounced Firestore sync for Self-Study (actualStudyMinutes, Pomodoros, customTracks, repeatMode, volume)
  useEffect(() => {
    if (!authUser?.uid || cloudHydratedUidRef.current !== authUser.uid) return;
    const timer = window.setTimeout(() => {
      saveUserSelfStudyGroup(authUser.uid, selfStudyState).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    authUser?.uid,
    selfStudyState.actualStudyMinutes,
    selfStudyState.completedPomodorosToday,
    selfStudyState.repeatMode,
    selfStudyState.volume,
    selfStudyState.customTracks,
  ]);

  // =========================================================================
  // PERSISTENT SELF-STUDY ENGINE: MUSIC (YOUTUBE IFRAME), POMODORO & STUDY TIME
  // =========================================================================
  const studyPlaylists = useMemo(() => {
    const merged = {
      motivation: [...DEFAULT_MUSIC_PLAYLISTS.motivation],
      instrumental: [...DEFAULT_MUSIC_PLAYLISTS.instrumental],
      whitenoise: [...DEFAULT_MUSIC_PLAYLISTS.whitenoise],
    };
    for (const tr of selfStudyState.customTracks || []) {
      const cat = merged[tr.category] ? tr.category : 'motivation';
      if (!merged[cat].some((item) => item.videoId === tr.videoId)) {
        merged[cat].push(tr);
      }
    }
    return merged;
  }, [selfStudyState.customTracks]);

  const currentMusicTrack = useMemo(() => {
    const list = studyPlaylists[musicCategory] || studyPlaylists.motivation;
    return list[musicIndex] || list[0] || null;
  }, [studyPlaylists, musicCategory, musicIndex]);

  // Keep ref fresh so YouTube player event listeners never see stale closures
  ytRuntimeRef.current = {
    playlists: studyPlaylists,
    currentCategory: musicCategory,
    currentIndex: musicIndex,
    currentTrack: currentMusicTrack,
    repeatMode: selfStudyState.repeatMode,
    volume: selfStudyState.volume,
    isMuted: musicMuted,
  };

  const ensureYouTubePlayerAndPlay = useCallback(
    async (track) => {
      if (!track?.videoId) return;
      setHasStartedMusic(true);
      setMiniPlayerDismissed(false);
      setMusicLoading(true);

      try {
        const YT = await loadYouTubeIframeApi();
        if (!ytMountRef.current) return;

        if (!ytPlayerRef.current) {
          ytReadyRef.current = false;
          ytPlayerRef.current = new YT.Player(ytMountRef.current, {
            width: '240',
            height: '180',
            videoId: track.videoId,
            playerVars: {
              autoplay: 1,
              controls: 0,
              rel: 0,
              modestbranding: 1,
              playsinline: 1,
              start: track.startSeconds || 0,
            },
            events: {
              onReady: (ev) => {
                ytReadyRef.current = true;
                const rt = ytRuntimeRef.current;
                try {
                  ev.target.setVolume(rt.volume ?? 75);
                  if (rt.isMuted) ev.target.mute();
                  else ev.target.unMute();
                  if (rt.currentTrack?.videoId) {
                    ev.target.loadVideoById({
                      videoId: rt.currentTrack.videoId,
                      startSeconds: rt.currentTrack.startSeconds || 0,
                    });
                  } else {
                    ev.target.playVideo();
                  }
                } catch {
                  // ignore
                }
                setMusicLoading(false);
              },
              onStateChange: (ev) => {
                const state = ev.data;
                if (state === 1) {
                  // PLAYING
                  ytConsecutiveErrorsRef.current = 0;
                  setMusicPlaying(true);
                  setMusicLoading(false);
                } else if (state === 2) {
                  // PAUSED
                  setMusicPlaying(false);
                  setMusicLoading(false);
                } else if (state === 3) {
                  // BUFFERING
                  setMusicLoading(true);
                } else if (state === 0) {
                  // ENDED -> Apply 3 Repeat Modes cleanly!
                  const rt = ytRuntimeRef.current;
                  const nextPtr = resolveNextTrackPointer({
                    playlists: rt.playlists,
                    currentCategory: rt.currentCategory,
                    currentIndex: rt.currentIndex,
                    repeatMode: rt.repeatMode,
                    direction: 1,
                    isAutoAdvance: true,
                  });
                  if (!nextPtr) return;
                  if (nextPtr.replaySame) {
                    const startAt = rt.currentTrack?.startSeconds || 0;
                    try {
                      ev.target.seekTo(startAt, true);
                      ev.target.playVideo();
                    } catch {
                      // ignore
                    }
                    return;
                  }
                  const nextTrack = rt.playlists?.[nextPtr.category]?.[nextPtr.index];
                  if (nextTrack) {
                    setMusicCategory(nextPtr.category);
                    setMusicIndex(nextPtr.index);
                    try {
                      ev.target.loadVideoById({
                        videoId: nextTrack.videoId,
                        startSeconds: nextTrack.startSeconds || 0,
                      });
                    } catch {
                      // ignore
                    }
                  }
                }
              },
              onError: () => {
                setMusicLoading(false);
                ytConsecutiveErrorsRef.current += 1;
                if (ytConsecutiveErrorsRef.current <= 3) {
                  notify(t('selfStudy.skipUnplayableToast'), 'info');
                  const rt = ytRuntimeRef.current;
                  const nextPtr = resolveNextTrackPointer({
                    playlists: rt.playlists,
                    currentCategory: rt.currentCategory,
                    currentIndex: rt.currentIndex,
                    repeatMode: rt.repeatMode,
                    direction: 1,
                    isAutoAdvance: false,
                  });
                  const nextTrack = nextPtr && rt.playlists?.[nextPtr.category]?.[nextPtr.index];
                  if (nextTrack && ytPlayerRef.current) {
                    setMusicCategory(nextPtr.category);
                    setMusicIndex(nextPtr.index);
                    try {
                      ytPlayerRef.current.loadVideoById({
                        videoId: nextTrack.videoId,
                        startSeconds: nextTrack.startSeconds || 0,
                      });
                    } catch {
                      // ignore
                    }
                  }
                } else {
                  setMusicPlaying(false);
                }
              },
            },
          });
        } else if (ytReadyRef.current) {
          ytPlayerRef.current.loadVideoById({
            videoId: track.videoId,
            startSeconds: track.startSeconds || 0,
          });
        }
      } catch {
        setMusicLoading(false);
      }
    },
    [notify, t]
  );

  // Clean up YouTube player only on full App unmount
  useEffect(() => {
    return () => {
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
      ytReadyRef.current = false;
    };
  }, []);

  const handleSelectMusicTrack = useCallback(
    (category, idx) => {
      const target = studyPlaylists[category]?.[idx];
      if (!target) return;
      if (category === musicCategory && idx === musicIndex && hasStartedMusic && ytPlayerRef.current && ytReadyRef.current) {
        try {
          if (musicPlaying) ytPlayerRef.current.pauseVideo();
          else ytPlayerRef.current.playVideo();
        } catch {
          // ignore
        }
        return;
      }
      setMusicCategory(category);
      setMusicIndex(idx);
      ensureYouTubePlayerAndPlay(target);
    },
    [studyPlaylists, musicCategory, musicIndex, hasStartedMusic, musicPlaying, ensureYouTubePlayerAndPlay]
  );

  const handleToggleMusicPlayPause = useCallback(() => {
    if (!hasStartedMusic || !ytPlayerRef.current || !ytReadyRef.current) {
      if (currentMusicTrack) ensureYouTubePlayerAndPlay(currentMusicTrack);
      return;
    }
    setMiniPlayerDismissed(false);
    try {
      if (musicPlaying) {
        ytPlayerRef.current.pauseVideo();
      } else {
        ytPlayerRef.current.playVideo();
      }
    } catch {
      if (currentMusicTrack) ensureYouTubePlayerAndPlay(currentMusicTrack);
    }
  }, [hasStartedMusic, musicPlaying, currentMusicTrack, ensureYouTubePlayerAndPlay]);

  const handleStepMusicTrack = useCallback(
    (direction) => {
      const nextPtr = resolveNextTrackPointer({
        playlists: studyPlaylists,
        currentCategory: musicCategory,
        currentIndex: musicIndex,
        repeatMode: selfStudyState.repeatMode,
        direction,
        isAutoAdvance: false,
      });
      if (!nextPtr) return;
      const target = studyPlaylists[nextPtr.category]?.[nextPtr.index];
      if (!target) return;
      setMusicCategory(nextPtr.category);
      setMusicIndex(nextPtr.index);
      ensureYouTubePlayerAndPlay(target);
    },
    [studyPlaylists, musicCategory, musicIndex, selfStudyState.repeatMode, ensureYouTubePlayerAndPlay]
  );

  const handleChangeMusicVolume = useCallback((nextVol) => {
    const safeVol = Math.max(0, Math.min(100, Math.round(Number(nextVol) || 0)));
    setMusicMuted(safeVol === 0);
    setSelfStudyState((prev) => saveSelfStudyState({ ...prev, volume: safeVol }));
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.setVolume(safeVol);
        if (safeVol > 0) ytPlayerRef.current.unMute();
      } catch {
        // ignore
      }
    }
  }, []);

  const handleToggleMusicMute = useCallback(() => {
    setMusicMuted((prevMuted) => {
      const nextMuted = !prevMuted;
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          if (nextMuted) ytPlayerRef.current.mute();
          else {
            ytPlayerRef.current.unMute();
            ytPlayerRef.current.setVolume(selfStudyRef.current.volume || 75);
          }
        } catch {
          // ignore
        }
      }
      return nextMuted;
    });
  }, []);

  const handleChangeRepeatMode = useCallback((mode) => {
    setSelfStudyState((prev) => saveSelfStudyState({ ...prev, repeatMode: mode }));
  }, []);

  const handleCycleRepeatMode = useCallback(() => {
    const order = ['repeat_one', 'repeat_category', 'sequential_all'];
    setSelfStudyState((prev) => {
      const idx = order.indexOf(prev.repeatMode);
      const nextMode = order[(idx + 1) % order.length];
      return saveSelfStudyState({ ...prev, repeatMode: nextMode });
    });
  }, []);

  const handleAddCustomMusicTrack = useCallback(
    (track) => {
      setSelfStudyState((prev) => {
        const nextCustom = [
          ...(prev.customTracks || []).filter(
            (tr) => !(tr.category === track.category && tr.videoId === track.videoId)
          ),
          track,
        ];
        return saveSelfStudyState({ ...prev, customTracks: nextCustom });
      });
    },
    []
  );

  const handleRemoveCustomMusicTrack = useCallback(
    (trackId) => {
      setSelfStudyState((prev) => {
        const nextCustom = (prev.customTracks || []).filter((tr) => tr.id !== trackId);
        return saveSelfStudyState({ ...prev, customTracks: nextCustom });
      });
      notify(t('selfStudy.removedYoutubeToast'), 'info');
    },
    [notify, t]
  );

  const handleStopAndCloseMiniPlayer = useCallback(() => {
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // ignore
      }
    }
    setMusicPlaying(false);
    setMiniPlayerMinimized(false);
    setMiniPlayerDismissed(true);
  }, []);

  const handleShowMiniPlayer = useCallback(() => {
    setHasStartedMusic(true);
    setMiniPlayerMinimized(false);
    setMiniPlayerDismissed(false);
  }, []);

  const handleHideAssistant = useCallback(() => {
    setFloatingAssistantVisible(false);
    notify(t('nav.assistantHiddenToast'), 'info');
  }, [setFloatingAssistantVisible, notify, t]);

  // Sync ban & music playback flags into isolated external studyTimerStore (zero 1-sec App.jsx re-renders!)
  useEffect(() => {
    setTimerRuntimeFlags({ isBanned: isUserBanned, isMusicPlaying: musicPlaying });
  }, [isUserBanned, musicPlaying]);

  // Wire low-frequency callbacks: App.jsx ONLY updates on Pomodoro completion or whole-minute rollovers (1x/60s)!
  useEffect(() => {
    configureStudyTimerCallbacks({
      onPomodoroComplete: (finishedPhase) => {
        playGameSound('pomodoro_bell', false);
        if (finishedPhase === 'focus') {
          setSelfStudyState((cur) =>
            saveSelfStudyState({
              ...cur,
              completedPomodorosToday: (cur.completedPomodorosToday || 0) + 1,
            })
          );
          setStats((curStats) => awardUserProgress(curStats, 15, false));
          notify(t('selfStudy.pomoFocusDoneToast'), 'success');
        } else {
          notify(t('selfStudy.pomoBreakDoneToast'), 'info');
        }
      },
      onStudyMinuteChange: (snap) => {
        setSelfStudyState((prev) => {
          const base =
            prev.date === snap.date
              ? prev
              : normalizeSelfStudyState({
                  ...prev,
                  date: snap.date,
                  actualStudySeconds: 0,
                  actualStudyMinutes: 0,
                  completedPomodorosToday: 0,
                });
          const nextState = {
            ...base,
            date: snap.date,
            actualStudySeconds: snap.actualStudySeconds,
            actualStudyMinutes: snap.actualStudyMinutes,
          };
          saveSelfStudyState(nextState);
          return nextState;
        });
      },
      onStudyCheckpointSave: (snap) => {
        const cur = selfStudyRef.current;
        const base =
          cur.date === snap.date
            ? cur
            : normalizeSelfStudyState({
                ...cur,
                date: snap.date,
                actualStudySeconds: 0,
                actualStudyMinutes: 0,
                completedPomodorosToday: 0,
              });
        saveSelfStudyState({
          ...base,
          date: snap.date,
          actualStudySeconds: snap.actualStudySeconds,
          actualStudyMinutes: snap.actualStudyMinutes,
        });
      },
    });
  }, [notify, t]);

  // Hydrate & start isolated external 1-sec study timer store once on mount
  useEffect(() => {
    hydrateStudyTimeFromState(selfStudyRef.current);
    return startStudyTimeTracker();
  }, []);

  const handleSaveDailyStudyLog = useCallback(
    async (logPayload, { silent = false } = {}) => {
      const { saved, allLogs } = upsertStudyLog(logPayload);
      setStudyLogs(allLogs);

      if (authUser?.uid) {
        const synced = await saveStudyLogToCloud(authUser.uid, saved);
        if (!silent) {
          notify(
            synced ? t('selfStudy.logSavedCloudToast') : t('selfStudy.logSavedLocalToast'),
            'success'
          );
        }
      } else if (!silent) {
        notify(t('selfStudy.logSavedLocalToast'), 'success');
      }
    },
    [authUser?.uid, notify, t]
  );

  const handleApplyRescheduledRoadmap = useCallback(
    async (updatedRoadmap) => {
      if (!updatedRoadmap?.id) return;
      const current = getRoadmapSchedules();
      const nextList = (Array.isArray(current) ? current : []).map((rm) =>
        rm.id === updatedRoadmap.id ? updatedRoadmap : rm
      );
      saveRoadmapSchedules(nextList);
      setRoadmapSyncVersion((v) => v + 1);
      refreshCompletedRoadmapsCount();
      if (authUser?.uid) {
        await saveUserRoadmapToCloud(authUser.uid, updatedRoadmap).catch(() => {});
      }
    },
    [authUser?.uid, refreshCompletedRoadmapsCount]
  );

  // Strict Focus Mode ("Chế độ Kỷ luật — Khóa App Giải Trí") live daily status calculation
  const focusUid = useMemo(
    () => authUser?.uid || getOrCreateGuestFocusUid(),
    [authUser?.uid]
  );

  const focusStatus = useMemo(() => {
    const todayStr = getLocalTodayDateString();

    const vocabReviewedToday = flashcards.filter((c) => {
      if (!c.lastReviewedAt) return false;
      const d = new Date(c.lastReviewedAt);
      if (Number.isNaN(d.getTime())) return false;
      const localYmd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return localYmd === todayStr;
    }).length;

    const schedules = getRoadmapSchedules();
    const hasCompletedTodaySession = (Array.isArray(schedules) ? schedules : []).some((rm) =>
      (rm?.sessions || []).some((s) => s.date === todayStr && Boolean(s.completed))
    );

    const roadmapCompletedToday =
      (dailyFocusState.date === todayStr && Boolean(dailyFocusState.roadmapCompletedToday)) ||
      hasCompletedTodaySession;
    const manualUnlocked =
      dailyFocusState.date === todayStr && Boolean(dailyFocusState.manualUnlocked);
    const vocabGoal = Math.max(5, Number(dailyVocabGoal) || 10);
    const vocabGoalReached = vocabReviewedToday >= vocabGoal;

    const unlocked = roadmapCompletedToday || vocabGoalReached || manualUnlocked;

    let reason = 'Chưa hoàn thành mục tiêu học tập hôm nay';
    if (roadmapCompletedToday) reason = 'Hoàn thành bài Lộ trình hôm nay';
    else if (vocabGoalReached) reason = `Đạt mục tiêu từ vựng (${vocabReviewedToday}/${vocabGoal} từ)`;
    else if (manualUnlocked) reason = 'Đã đánh dấu hoàn thành mục tiêu hôm nay';

    return {
      date: todayStr,
      status: unlocked ? 'UNLOCKED' : 'LOCKED',
      unlocked,
      reason,
      vocabReviewedToday,
      vocabGoal,
      roadmapCompletedToday,
      manualUnlocked,
    };
  }, [flashcards, dailyVocabGoal, dailyFocusState, roadmapSyncVersion, activeTab]);

  // Persist & sync Strict Focus status to Firestore (`focusStatus/{uid}`) + `/api/daily-status` (Pro & Admin only)
  useEffect(() => {
    if (!hasProAccess) return;
    if (authUser?.uid && cloudHydratedUidRef.current !== authUser.uid) return;

    const timer = window.setTimeout(() => {
      syncDailyFocusStatus(focusUid, focusStatus).catch(() => {});
    }, 300);

    // Celebrate automatic transition from LOCKED -> UNLOCKED
    if (focusStatus.unlocked && !prevUnlockedRef.current && (focusStatus.roadmapCompletedToday || focusStatus.vocabReviewedToday >= focusStatus.vocabGoal)) {
      notify(
        `🔓 Chế độ Kỷ luật đã MỞ KHÓA hôm nay (${focusStatus.reason})! API đã cập nhật trạng thái UNLOCKED.`,
        'success'
      );
    }
    prevUnlockedRef.current = focusStatus.unlocked;

    return () => window.clearTimeout(timer);
  }, [hasProAccess, authUser?.uid, focusUid, focusStatus, notify]);

  const handleRoadmapCompletedToday = useCallback(() => {
    const todayStr = getLocalTodayDateString();
    setDailyFocusState((prev) => {
      const next = {
        date: todayStr,
        roadmapCompletedToday: true,
        manualUnlocked: prev.date === todayStr ? Boolean(prev.manualUnlocked) : false,
      };
      saveDailyFocusState(next);
      return next;
    });
    refreshCompletedRoadmapsCount();
  }, [refreshCompletedRoadmapsCount]);

  const handleToggleManualDailyGoal = useCallback(
    (unlockNow) => {
      const todayStr = getLocalTodayDateString();
      const next = {
        date: todayStr,
        roadmapCompletedToday:
          dailyFocusState.date === todayStr ? Boolean(dailyFocusState.roadmapCompletedToday) : false,
        manualUnlocked: Boolean(unlockNow),
      };
      setDailyFocusState(next);
      saveDailyFocusState(next);
      notify(
        unlockNow ? t('toasts.focusUnlocked') : t('toasts.focusLocked'),
        unlockNow ? 'success' : 'info'
      );
    },
    [dailyFocusState, notify]
  );

  const handleChangeDailyVocabGoal = useCallback(
    (nextGoal) => {
      const safeVal = Math.max(5, Math.min(100, Number(nextGoal) || 10));
      setDailyVocabGoal(safeVal);
      saveDailyVocabGoal(safeVal);
    },
    []
  );

  const handleSaveUserProfile = async ({ displayName, studyGoal, dailyVocabGoal: nextGoal }) => {
    const updatedProfile = {
      ...userProfile,
      displayName,
      studyGoal,
      dailyVocabGoal: nextGoal,
      updatedAt: new Date().toISOString(),
    };
    setUserProfile(updatedProfile);
    saveLocalUserProfile(updatedProfile);
    setDailyVocabGoal(nextGoal);
    saveDailyVocabGoal(nextGoal);

    if (authUser?.uid) {
      const synced = await saveUserProfileGroup(authUser.uid, updatedProfile, stats);
      setIsProfileCloudSynced(synced);
      notify(
        synced ? t('toasts.profileSavedCloud') : t('toasts.profileSavedLocal'),
        'success'
      );
    } else {
      notify(t('toasts.profileSavedLocal'), 'success');
    }
  };

  const handleSignOut = async () => {
    try {
      cloudHydratedUidRef.current = null;
      await signOutUser();
      // Isolate local workspace on sign-out so next account on this browser never sees private data
      // (signed-out user's entire data remains safely stored in Firestore under users/{uid})
      const cleanGuest = resetLocalUserWorkspaceToGuest();
      setAuthUser(null);
      setIsProfileCloudSynced(false);
      setFlashcards([]);
      setFlashcardDecks([]);
      setMistakes([]);
      setStats(cleanGuest.stats);
      setUserProfile(cleanGuest.profile);
      setDailyVocabGoal(cleanGuest.dailyVocabGoal);
      const freshFocus = {
        date: getLocalTodayDateString(),
        roadmapCompletedToday: false,
        manualUnlocked: false,
      };
      setDailyFocusState(freshFocus);
      saveDailyFocusState(freshFocus);
      if (cleanGuest.selfStudy) {
        setSelfStudyState(cleanGuest.selfStudy);
        hydrateStudyTimeFromState(cleanGuest.selfStudy);
      }
      setStudyLogs({});
      setRoadmapSyncVersion((v) => v + 1);
      setCompletedRoadmapsCount(0);
      clearWorkspaceSession();
      clearAllExerciseDrafts();
      scrollPositionsRef.current = {};
      setActiveDocId(null);
      setLastQuickView('upload');
      if (activeTab === 'admin' || activeTab === 'study') {
        navigateToTab('upload', { resetScroll: true });
      }
      notify(t('toasts.signedOut'), 'info');
    } catch {
      notify(t('toasts.signOutError'), 'error');
    }
  };

  // Auto-detect ?quiz=<compressed> URL parameter and open directly in student exercise mode
  useEffect(() => {
    const shared = parseSharedQuizFromUrl(window.location.search);
    if (!shared) return;

    if (shared.error) {
      notify(shared.error, 'error');
      return;
    }

    setDocuments((prev) => {
      const existing = prev.find((d) => d.id === shared.stableId);
      if (existing) return prev;
      const sharedDoc = {
        id: shared.stableId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isSharedQuiz: true,
        sourcePreview: null,
        worksheet: shared.worksheet,
        studentName: '',
        userAnswers: {},
        hintLevels: {},
        assistedItems: {},
        gradedResult: null,
      };
      return [sharedDoc, ...prev];
    });

    setActiveDocId(shared.stableId);
    setIsStudentMode(true);
    setLastQuickView('study');
    navigateToTab('study', { resetScroll: true });
  }, [notify, navigateToTab]);

  const handleExitStudentMode = () => {
    setIsStudentMode(false);
    setLastQuickView('upload');
    navigateToTab('upload', { resetScroll: true });
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('quiz');
      window.history.replaceState({}, '', url.pathname + url.search);
    } catch {
      // ignore
    }
  };

  const handleSaveApiSettings = (newKey, newModel) => {
    setApiKey(newKey);
    setModel(newModel);
    saveApiKey(newKey);
    saveGeminiModel(newModel);
    refreshServerApiStatus();
    notify(
      newKey
        ? 'Đã lưu Gemini API Key cá nhân (dự phòng) thành công! ✨'
        : serverKeyConfigured
          ? 'Đã chuyển về dùng Gemini API Key tích hợp sẵn của hệ thống! ✨'
          : 'Đã xóa Gemini API Key cá nhân khỏi trình duyệt.',
      newKey || serverKeyConfigured ? 'success' : 'info'
    );
  };

  // Convert uploaded document -> interactive worksheet (0-token Content-Hash Cache + Daily Quota + RAG + Audio)
  const handleGenerateWorksheet = async ({
    images,
    textContent,
    answerKeyImages,
    answerKeyText,
    sourcePreview,
    ragContext = null,
    audioAttachment = null,
  }) => {
    setIsProcessing(true);
    try {
      const contentHash = computeWorksheetContentHash({
        textContent,
        images,
        answerKeyText,
        answerKeyImages,
      });

      const compactRagContext = ragContext
        ? {
            totalPdfPages: ragContext.totalPdfPages || null,
            detectedAnswerKeyPages: ragContext.detectedAnswerKeyPages || [],
            passageContext: (ragContext.passageContext || '').slice(0, 14000),
            answerKeyContext: (ragContext.answerKeyContext || '').slice(0, 16000),
            fullText: (ragContext.fullText || '').slice(0, 26000),
          }
        : null;

      // 1. Check 0-token Cache first (existing doc -> localStorage cache -> Firestore cache)
      const existingSameDoc = contentHash
        ? documents.find((d) => d.contentHash && d.contentHash === contentHash)
        : null;
      if (existingSameDoc) {
        setActiveDocId(existingSameDoc.id);
        setLastQuickView('study');
        navigateToTab('study', { resetScroll: existingSameDoc.id !== activeDocId });
        notify(
          `⚡ Mở lại ngay "${existingSameDoc.worksheet?.title || 'bài tập'}" từ bộ nhớ đệm (0 token AI)!`,
          'success'
        );
        return;
      }

      let cachedWorksheet = contentHash ? getLocalCachedWorksheet(contentHash) : null;
      if (!cachedWorksheet && contentHash && authUser?.uid) {
        cachedWorksheet = await loadCachedWorksheetFromCloud(authUser.uid, contentHash);
        if (cachedWorksheet) {
          saveLocalCachedWorksheet(contentHash, cachedWorksheet);
        }
      }

      if (cachedWorksheet) {
        const cachedDoc = {
          id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          contentHash,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          sourcePreview,
          ragContext: compactRagContext,
          ragVerified: false,
          audioAttachment: audioAttachment || null,
          worksheet: cachedWorksheet,
          userAnswers: {},
          hintLevels: {},
          assistedItems: {},
          gradedResult: null,
        };
        setDocuments((prev) => [cachedDoc, ...prev]);
        setActiveDocId(cachedDoc.id);
        setLastQuickView('study');
        navigateToTab('study', { resetScroll: true });
        notify(
          `⚡ Đã tải "${cachedWorksheet.title}" từ bộ nhớ cache (0 token AI, không trừ lượt hôm nay)!`,
          'success'
        );
        return;
      }

      // 2. Cache MISS -> Enforce Daily AI Quota before calling AI
      const quota = checkAiQuota(userAccess);
      if (!quota.allowed) {
        const reason =
          userAccess.isFree
            ? `Gói Free giới hạn ${quota.limit} lượt tạo bài AI/ngày. Hãy dùng thử Pro 24h miễn phí hoặc nâng cấp để tiếp tục học!`
            : `Bạn đã dùng hết ${quota.limit} lượt AI hôm nay của gói ${userAccess.spec?.name || 'hiện tại'}. Nâng cấp Premium để dùng Không giới hạn!`;
        notify(reason, 'info');
        openPricingModal(userAccess.isPro ? 'premium' : 'pro', reason);
        return;
      }

      const worksheet = await parseDocumentToWorksheet({
        apiKey,
        model,
        images,
        textContent,
        answerKeyImages,
        answerKeyText,
        ragContext,
      });

      handleConsumeAiUsage();

      // Save result JSON to local + cloud cache so re-opening/re-uploading costs 0 tokens
      if (contentHash) {
        saveLocalCachedWorksheet(contentHash, worksheet);
        if (authUser?.uid) {
          saveCachedWorksheetToCloud(authUser.uid, contentHash, worksheet).catch(() => {});
        }
      }

      const newDoc = {
        id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        contentHash,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sourcePreview,
        ragContext: compactRagContext,
        ragVerified: false,
        audioAttachment: audioAttachment || null,
        worksheet,
        userAnswers: {},
        hintLevels: {},
        assistedItems: {},
        gradedResult: null,
      };

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocId(newDoc.id);
      setLastQuickView('study');
      navigateToTab('study', { resetScroll: true });
      const akPages = compactRagContext?.detectedAnswerKeyPages || [];
      notify(
        akPages.length > 0
          ? `Đã tạo xong "${worksheet.title}" & tự tìm thấy trang đáp án (${akPages.slice(0, 4).join(', ')}) để đối chiếu RAG! ✨`
          : `Đã tạo xong bài tập "${worksheet.title}"! Chúc bạn học vui ✨`,
        'success'
      );
    } catch (err) {
      notify(err.message || 'Có lỗi khi phân tích tài liệu.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // Load Demo Worksheet immediately (auto-upgrades older cached demo with Reading Passage + Key Vocabulary)
  const handleLoadDemo = () => {
    const existing = documents.find((d) => d.id === DEMO_WORKSHEET.id);
    if (!existing) {
      const freshDemo = {
        ...DEMO_WORKSHEET,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setDocuments((prev) => [freshDemo, ...prev]);
    } else if (!existing.worksheet?.reading_passage_text || !existing.worksheet?.word_bank?.length) {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === DEMO_WORKSHEET.id
            ? {
                ...d,
                worksheet: DEMO_WORKSHEET.worksheet,
                updatedAt: new Date().toISOString(),
              }
            : d
        )
      );
    }
    setActiveDocId(DEMO_WORKSHEET.id);
    setLastQuickView('study');
    navigateToTab('study', { resetScroll: DEMO_WORKSHEET.id !== activeDocId });
    notify(t('toasts.demoLoaded'), 'success');
  };

  // Update active document progress in Saved Library
  const handleUpdateDocument = useCallback((docId, patch) => {
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? { ...doc, ...patch } : doc))
    );
  }, []);

  const handleOpenDocument = (docId) => {
    const isDifferentDoc = docId !== activeDocId;
    setActiveDocId(docId);
    setLastQuickView('study');
    navigateToTab('study', { resetScroll: isDifferentDoc });
  };

  const handleDeleteDocument = (docId) => {
    const target = documents.find((d) => d.id === docId);
    if (target?.audioAttachment?.kind === 'idb' && target.audioAttachment.audioId) {
      deleteAudioFileFromDB(target.audioAttachment.audioId).catch(() => {});
    }
    clearExerciseDraft(docId);
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    if (activeDocId === docId) {
      setActiveDocId(null);
      setLastQuickView('upload');
      if (activeTab === 'study') navigateToTab('library');
    }
    notify(t('toasts.docDeleted'), 'info');
  };

  // Grading callback: Award XP, update streak, record user exercise telemetry on Firestore, and auto-log mistakes
  const handleExerciseGraded = ({
    documentId,
    worksheetTitle,
    subject,
    result,
    wrongItems,
    xpEarned,
  }) => {
    const nextStats = awardUserProgress(stats, xpEarned, true);
    setStats(nextStats);

    const nowIso = new Date().toISOString();
    const nextTotalExercises = Math.max(
      Number(userProfile?.totalExercises) || 0,
      Number(nextStats.completedCount) || 0
    );
    const nextProfile = {
      ...userProfile,
      totalExercises: nextTotalExercises,
      lastActive: nowIso,
      updatedAt: nowIso,
    };
    setUserProfile(nextProfile);
    saveLocalUserProfile(nextProfile);

    if (authUser?.uid) {
      recordUserExerciseActivity(authUser.uid, {
        profile: nextProfile,
        stats: nextStats,
      }).catch(() => {});
    }

    if (wrongItems && wrongItems.length > 0) {
      setMistakes((prev) => {
        const next = [...prev];
        wrongItems.forEach(({ item, userAnswer }) => {
          const dedupeKey = `${documentId}::${item.item_id}`;
          const existingIdx = next.findIndex((m) => m.dedupeKey === dedupeKey);
          const entry = {
            id: existingIdx !== -1 ? next[existingIdx].id : `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            dedupeKey,
            documentId,
            worksheetTitle,
            subject,
            itemId: item.item_id,
            questionText: item.question_text || `Câu (${item.item_id}) trong bài "${worksheetTitle}"`,
            options: item.options || [],
            userWrongAnswer: userAnswer,
            correctAnswer: item.correct_answer,
            acceptableVariants: item.acceptable_variants || [],
            hints: item.hints || [],
            explanationVi: item.explanation_vi,
            mastered: false,
            updatedAt: new Date().toISOString(),
          };

          if (existingIdx !== -1) {
            next[existingIdx] = entry;
          } else {
            next.unshift(entry);
          }
        });
        return next;
      });
    }

    if (result.percent >= 80) {
      notify(
        `Chúc mừng! Bạn đạt ${result.percent}% và nhận +${xpEarned} XP ⭐ Pháo hoa tung trời luôn!`,
        'success'
      );
    } else {
      notify(
        `Bạn đạt ${result.percent}% (+${xpEarned} XP). ${wrongItems.length} câu chưa đúng đã lưu vào Sổ tay lỗi sai để ôn lại!`,
        'info'
      );
    }
  };

  // Infinite Practice Mode ("Biến hóa đề tương tự")
  const handleGenerateRemix = async (currentWorksheet, theme) => {
    const quota = checkAiQuota(userAccess);
    if (!quota.allowed) {
      const reason = `Bạn đã dùng hết ${quota.limit} lượt tạo bài AI hôm nay. Nâng cấp Pro hoặc Premium để biến hóa đề không giới hạn!`;
      notify(reason, 'info');
      openPricingModal(userAccess.isPro ? 'premium' : 'pro', reason);
      return;
    }

    setIsRemixing(true);
    try {
      const remixed = await generateSimilarPractice({
        apiKey,
        model,
        currentWorksheet,
        theme,
      });

      handleConsumeAiUsage();

      const newDoc = {
        id: `remix_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isRemix: true,
        sourcePreview: null,
        worksheet: remixed,
        userAnswers: {},
        hintLevels: {},
        assistedItems: {},
        gradedResult: null,
      };

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocId(newDoc.id);
      setLastQuickView('study');
      navigateToTab('study', { resetScroll: true });
      notify(`Đã biến hóa xong đề mới: "${remixed.title}" ✨`, 'success');
    } catch (err) {
      notify(err.message || 'Không thể tạo đề tương tự lúc này.', 'error');
    } finally {
      setIsRemixing(false);
    }
  };

  // Flashcard handlers (single source of truth via normalizeFlashcard: Daily Vocab + Project Decks + Highlight + Word Bank)
  const handleAddFlashcard = useCallback(
    (card) => {
      const normalized = normalizeFlashcard(card, flashcardDecks);
      if (!normalized) return;
      setFlashcards((prev) => {
        const normWord = normalized.word.toLowerCase();
        const targetDeckId = normalized.deckId || DEFAULT_DECK_ID;
        const existingIdx = prev.findIndex(
          (c) =>
            String(c.word || c.term || '').trim().toLowerCase() === normWord &&
            (c.deckId || DEFAULT_DECK_ID) === targetDeckId
        );
        if (existingIdx !== -1) {
          const prevCard = prev[existingIdx];
          const merged = normalizeFlashcard(
            {
              ...prevCard,
              ...normalized,
              // Preserve existing identity & SRS progress when re-saving the same word
              id: prevCard.id,
              status: prevCard.status,
              srsLevel: prevCard.srsLevel,
              nextReviewAt: prevCard.nextReviewAt,
              lastReviewedAt: prevCard.lastReviewedAt,
              createdAt: prevCard.createdAt,
              created_at: prevCard.created_at,
            },
            flashcardDecks
          );
          return prev.map((c, idx) => (idx === existingIdx ? merged : c));
        }
        return [normalized, ...prev];
      });
    },
    [flashcardDecks]
  );

  const handleSaveVocabBatch = useCallback(
    ({ newDeck, cards }) => {
      const normalizedDeck = newDeck ? normalizeFlashcardDeck(newDeck) : null;
      const nextDecks = normalizedDeck ? [normalizedDeck, ...flashcardDecks] : flashcardDecks;
      if (normalizedDeck) {
        setFlashcardDecks((prev) => [normalizedDeck, ...prev]);
      }
      if (Array.isArray(cards) && cards.length > 0) {
        setFlashcards((prev) => {
          const next = [...prev];
          cards.forEach((rawCard) => {
            const normalized = normalizeFlashcard(rawCard, nextDecks);
            if (!normalized) return;
            const normWord = normalized.word.toLowerCase();
            const deckId = normalized.deckId || DEFAULT_DECK_ID;
            const existingIdx = next.findIndex(
              (c) =>
                String(c.word || c.term || '').trim().toLowerCase() === normWord &&
                (c.deckId || DEFAULT_DECK_ID) === deckId
            );
            if (existingIdx !== -1) {
              const prevCard = next[existingIdx];
              next[existingIdx] = normalizeFlashcard(
                {
                  ...prevCard,
                  ...normalized,
                  id: prevCard.id,
                  status: prevCard.status,
                  srsLevel: prevCard.srsLevel,
                  nextReviewAt: prevCard.nextReviewAt,
                  lastReviewedAt: prevCard.lastReviewedAt,
                  createdAt: prevCard.createdAt,
                  created_at: prevCard.created_at,
                },
                nextDecks
              );
            } else {
              next.unshift(normalized);
            }
          });
          return next;
        });
      }
    },
    [flashcardDecks]
  );

  const handleCreateDeck = useCallback(
    (name) => {
      const deck = normalizeFlashcardDeck({
        id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        createdAt: new Date().toISOString(),
      });
      if (!deck) return null;
      setFlashcardDecks((prev) => [deck, ...prev]);
      notify(t('toasts.deckCreated', { name: deck.name }), 'success');
      return deck;
    },
    [notify, t]
  );

  const handleRenameDeck = useCallback(
    (deckId, newName) => {
      const cleanName = String(newName || '').trim();
      if (!cleanName) return;
      setFlashcardDecks((prev) =>
        prev.map((d) => (d.id === deckId ? { ...d, name: cleanName } : d))
      );
      setFlashcards((prev) =>
        prev.map((c) =>
          c.deckId === deckId ? { ...c, deckName: cleanName, deck_name: cleanName } : c
        )
      );
      notify(t('toasts.deckRenamed', { name: cleanName }), 'success');
    },
    [notify, t]
  );

  const handleDeleteDeck = useCallback(
    (deckId) => {
      setFlashcardDecks((prev) => prev.filter((d) => d.id !== deckId));
      setFlashcards((prev) => prev.filter((c) => c.deckId !== deckId));
      notify(t('toasts.deckDeleted'), 'info');
    },
    [notify, t]
  );

  const handleUpdateFlashcard = useCallback(
    (cardId, patch) => {
      setFlashcards((prev) =>
        prev.map((c) => {
          if (c.id !== cardId) return c;
          return normalizeFlashcard({ ...c, ...patch, id: c.id }, flashcardDecks) || c;
        })
      );
    },
    [flashcardDecks]
  );

  const handleDeleteFlashcard = (cardId) => {
    setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
    notify(t('toasts.cardDeleted'), 'info');
  };

  // Mistake Notebook handlers
  const handleMarkMistakeMastered = (mistakeId, awardXp = false) => {
    setMistakes((prev) =>
      prev.map((m) => (m.id === mistakeId ? { ...m, mastered: true } : m))
    );
    if (awardXp) {
      setStats((prev) => awardUserProgress(prev, 15, false));
    }
  };

  const handleResetMistakeMastered = (mistakeId) => {
    setMistakes((prev) =>
      prev.map((m) => (m.id === mistakeId ? { ...m, mastered: false } : m))
    );
  };

  const handleDeleteMistake = (mistakeId) => {
    setMistakes((prev) => prev.filter((m) => m.id !== mistakeId));
  };

  const handleClearMasteredMistakes = () => {
    setMistakes((prev) => prev.filter((m) => !m.mastered));
    notify(t('toasts.mistakesCleared'), 'success');
  };

  // Exactly 5 independent main tabs (+ Admin tab for Admin email only) — strictly single-language
  const navItems = isStudentMode
    ? [
        {
          id: 'study',
          label: t('nav.quickStudy'),
          icon: BookOpenCheck,
          highlight: true,
        },
        {
          id: 'mistakes',
          label: t('nav.mistakes'),
          icon: BookX,
          badge: unresolvedMistakeCount > 0 ? unresolvedMistakeCount : null,
          badgeStyle: 'bg-[#FF8B94] text-white',
        },
        {
          id: 'flashcards',
          label: t('nav.flashcards'),
          icon: Layers,
          badge: flashcards.length > 0 ? flashcards.length : null,
          badgeStyle: 'bg-[#FADADD] text-[#5C4033]',
        },
      ]
    : [
        {
          id: 'quick',
          label: t('nav.quickStudy'),
          icon: BookOpenCheck,
          highlight: Boolean(activeDocument),
        },
        {
          id: 'roadmap',
          label: t('nav.roadmap'),
          icon: MapIcon,
          badge: userAccess.isTrialActive
            ? userAccess.trialBadgeText
            : userAccess.isPremium
              ? 'PREMIUM'
              : userAccess.isPro
                ? 'PRO'
                : t('nav.proBadge'),
          mobileBadge: userAccess.isTrialActive
            ? 'Trial'
            : userAccess.isPremium
              ? 'VIP'
              : 'PRO',
          badgeStyle: userAccess.isTrialActive
            ? 'bg-sky-100 text-sky-800 border border-sky-300'
            : userAccess.isPremium
              ? 'bg-violet-100 text-violet-800 border border-violet-300'
              : 'bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]',
        },
        {
          id: 'library',
          label: t('nav.library'),
          icon: FolderOpen,
          badge: documents.length > 0 ? documents.length : null,
          badgeStyle: 'bg-[#FFF3CC] text-[#8F6500]',
        },
        {
          id: 'mistakes',
          label: t('nav.mistakes'),
          icon: BookX,
          badge: unresolvedMistakeCount > 0 ? unresolvedMistakeCount : null,
          badgeStyle: 'bg-[#FF8B94] text-white',
        },
        {
          id: 'flashcards',
          label: t('nav.flashcards'),
          icon: Layers,
          badge: flashcards.length > 0 ? flashcards.length : null,
          badgeStyle: 'bg-[#FADADD] text-[#5C4033]',
        },
        {
          id: 'selfstudy',
          label: t('nav.selfStudy'),
          icon: Headphones,
          badge: musicPlaying ? '♪' : pomodoroRunning ? '🍅' : null,
          badgeStyle: 'bg-[#EEFAF5] text-[#265C46] border border-[#A8E6CF]',
        },
      ];

  const isNavItemActive = (itemId) =>
    itemId === 'quick' ? activeTab === 'upload' || activeTab === 'study' : activeTab === itemId;

  const handleSelectNavItem = (itemId) => {
    if (itemId === 'quick') {
      if (activeTab === 'upload' || activeTab === 'study') return;
      if (activeDocument && lastQuickView === 'study') {
        navigateToTab('study');
      } else {
        navigateToTab('upload');
      }
      return;
    }
    navigateToTab(itemId);
  };

  // FULL-SCREEN LOCKDOWN when non-admin user is banned (`isBanned === true`) on login or realtime via onSnapshot
  if (isUserBanned) {
    return (
      <div className="min-h-[100dvh] relative flex items-center justify-center p-4">
        <AmbientSkyCanvas effectsEnabled={ambientEffectsEnabled} />
        <ClickBurstOverlay />
        <div className="relative z-10 w-full max-w-lg rounded-3xl bg-[#FFFDF5]/95 backdrop-blur-md border-2 border-[#FF8B94] shadow-float overflow-hidden animate-pop-in">
          <div className="px-6 py-7 sm:px-8 bg-gradient-to-r from-[#FFE3E6] via-[#FFFDF5] to-[#FFF3CC] border-b-2 border-[#F2D3D6] text-center">
            <div className="flex items-center justify-center gap-2.5 mb-4">
              <span className="w-14 h-14 rounded-2xl glass-inset flex items-center justify-center text-[#5C4033]">
                <ThamieLogo size={32} />
              </span>
              <div className="w-14 h-14 rounded-2xl bg-[#FFF0F1] flex items-center justify-center">
                <Lock className="w-6 h-6 text-[#C4454F]" strokeWidth={1.75} />
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF8B94] text-white text-xs font-black mb-3">
              {t('ban.badge')}
            </span>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#5C4033] leading-snug">
              {t('ban.title')}
            </h1>
          </div>

          <div className="p-6 sm:p-8 text-center space-y-5">
            <div className="rounded-2xl bg-white border border-[#EFE2D2] px-4 py-3 text-xs sm:text-sm font-semibold text-[#7D5D4E] space-y-1">
              <p>
                {t('ban.signedInAs')}{' '}
                <span className="font-extrabold text-[#5C4033]">{authUser?.email}</span>
              </p>
              <p>
                {t('ban.contactAdmin')}{' '}
                <span className="font-extrabold text-[#B93440]">{ADMIN_EMAIL}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="btn-pink px-6 py-3 text-sm w-full sm:w-auto justify-center"
            >
              <LogOut className="w-4 h-4" />
              {t('ban.signOut')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] relative flex flex-col max-w-full overflow-x-clip">
      {/* Layer 1 Video/Photo or Minimal Backdrop + Layer 2 Living Sky & Nature Effects */}
      <AmbientSkyCanvas zenMode={isZenMode} effectsEnabled={ambientEffectsEnabled} />
      {/* Top-most Full-Screen Click-Burst Overlay (z-[9999] — fires everywhere on pointerdown!) */}
      <ClickBurstOverlay />

      {/* Responsive Frosted-Glass Navbar (Safe Area top, ultra-clean 1-row on Mobile, 2-row balanced on Tablet, 1-row on Desktop) */}
      {!isZenMode && (
      <header ref={navDropdownRef} className="sticky top-0 z-[55] nav-glass-bar safe-pt">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          {/* LEFT: Adaptive Thamie Logo + Thamie Study + Desktop/Tablet 9-Dot Ecosystem App Switcher */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative min-w-0">
            <button
              type="button"
              onClick={() => {
                if (!isStudentMode) setLastQuickView('upload');
                navigateToTab(isStudentMode ? 'study' : 'upload');
              }}
              className="flex items-center gap-2 shrink-0 group text-left pr-1 min-h-[44px]"
            >
              <ThamieLogo
                size={30}
                className="group-hover:scale-105 transition-transform shrink-0"
              />
              <span className="font-display font-bold text-[16px] sm:text-[17px] tracking-tight text-[#5C4033] leading-none">
                Thamie<span className="font-semibold text-[#BE5064] dark:text-[#F49AA8] ml-1">Study</span>
              </span>
            </button>

            {/* Compact 9-Dot Ecosystem App Switcher (Tablet & Desktop — on Mobile lives cleanly inside Quick Settings Sheet) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() =>
                  setOpenNavMenu((prev) => (prev === 'apps' ? null : 'apps'))
                }
                aria-haspopup="menu"
                aria-expanded={openNavMenu === 'apps'}
                aria-label={t('apps.switcherTitle')}
                title={t('apps.switcherTitle')}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-xl transition-all ${
                  openNavMenu === 'apps'
                    ? 'bg-black/[0.09] text-[#5C4033]'
                    : 'nav-tab-inactive'
                }`}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <circle cx="3" cy="3" r="1.45" />
                  <circle cx="8" cy="3" r="1.45" />
                  <circle cx="13" cy="3" r="1.45" />
                  <circle cx="3" cy="8" r="1.45" />
                  <circle cx="8" cy="8" r="1.45" />
                  <circle cx="13" cy="8" r="1.45" />
                  <circle cx="3" cy="13" r="1.45" />
                  <circle cx="8" cy="13" r="1.45" />
                  <circle cx="13" cy="13" r="1.45" />
                </svg>
              </button>

              {openNavMenu === 'apps' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-2 w-[332px] sm:w-[364px] max-w-[92vw] max-h-[82dvh] overflow-y-auto rounded-2xl card-pastel p-3 z-50 animate-pop-in"
                >
                  <div className="px-1 pb-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      {t('apps.title')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        id: 'study',
                        name: 'Thamie Study',
                        desc: t('apps.studyDesc'),
                        href: null,
                        icon: BookOpenCheck,
                        accent: 'text-rose-700 dark:text-rose-300 bg-rose-100/90 dark:bg-rose-500/20',
                        active: true,
                      },
                      {
                        id: 'math9',
                        name: 'Thamie Math 9',
                        desc: t('apps.math9Desc'),
                        href: 'https://toan9-1.onrender.com/',
                        icon: Calculator,
                        accent: 'text-sky-700 dark:text-sky-300 bg-sky-500/15 dark:bg-sky-400/20',
                        active: false,
                      },
                      {
                        id: 'board',
                        name: 'Thamie Board',
                        desc: t('apps.boardDesc'),
                        href: 'https://mavischamhoc.onrender.com/',
                        icon: LayoutDashboard,
                        accent: 'text-amber-700 dark:text-amber-300 bg-amber-500/15 dark:bg-amber-400/20',
                        active: false,
                      },
                      {
                        id: 'life',
                        name: 'Thamie Life',
                        desc: t('apps.lifeDesc'),
                        href: 'https://mavisagentquanlycuocsong-252.streamlit.app/',
                        icon: Heart,
                        accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 dark:bg-emerald-400/20',
                        active: false,
                      },
                      {
                        id: 'sleep',
                        name: 'Thamie Sleep',
                        desc: t('apps.sleepDesc'),
                        href: 'https://chucbanngungon-2.onrender.com/',
                        icon: Moon,
                        accent: 'text-indigo-700 dark:text-indigo-300 bg-indigo-500/15 dark:bg-indigo-400/20',
                        active: false,
                      },
                      {
                        id: 'prep',
                        name: 'Thamie Prep',
                        desc: t('apps.prepDesc'),
                        href: 'https://mavisonthi.vercel.app/',
                        icon: GraduationCap,
                        accent: 'text-violet-700 dark:text-violet-300 bg-violet-500/15 dark:bg-violet-400/20',
                        active: false,
                      },
                      {
                        id: 'portfolio',
                        name: 'Thamie Portfolio',
                        desc: t('apps.portfolioDesc'),
                        href: 'https://mavisportfolio252.vercel.app/',
                        icon: Globe,
                        accent: 'text-teal-700 dark:text-teal-300 bg-teal-500/15 dark:bg-teal-400/20',
                        active: false,
                        fullRow: true,
                      },
                    ].map((appItem) => {
                      const AppIcon = appItem.icon;

                      if (appItem.active) {
                        return (
                          <button
                            key={appItem.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenNavMenu(null);
                              if (!isStudentMode) setLastQuickView('upload');
                              navigateToTab(isStudentMode ? 'study' : 'upload');
                            }}
                            className="group text-left p-2.5 rounded-xl transition-all flex flex-col gap-1.5 bg-slate-100/90 dark:bg-white/[0.08] ring-1 ring-rose-400/55 dark:ring-rose-400/45"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${appItem.accent}`}
                              >
                                <AppIcon className="w-4 h-4" strokeWidth={1.75} />
                              </span>
                              <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full leading-none bg-rose-100 text-rose-700 dark:bg-rose-500/25 dark:text-rose-200">
                                {t('apps.current')}
                              </span>
                            </div>
                            <div>
                              <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 leading-tight">
                                {appItem.name}
                              </div>
                              <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300 leading-snug mt-0.5 line-clamp-2">
                                {appItem.desc}
                              </div>
                            </div>
                          </button>
                        );
                      }

                      return (
                        <a
                          key={appItem.id}
                          href={appItem.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          role="menuitem"
                          onClick={() => setOpenNavMenu(null)}
                          className={`group text-left p-2.5 rounded-xl transition-all glass-inset hover:bg-black/[0.06] ${
                            appItem.fullRow
                              ? 'col-span-2 flex items-center justify-between gap-2.5'
                              : 'flex flex-col gap-1.5'
                          }`}
                        >
                          {appItem.fullRow ? (
                            <>
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${appItem.accent}`}
                                >
                                  <AppIcon className="w-4 h-4" strokeWidth={1.75} />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 leading-tight truncate">
                                    {appItem.name}
                                  </div>
                                  <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300 leading-snug mt-0.5 truncate">
                                    {appItem.desc}
                                  </div>
                                </div>
                              </div>
                              <ExternalLink
                                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0"
                                strokeWidth={1.75}
                              />
                            </>
                          ) : (
                            <>
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${appItem.accent}`}
                                >
                                  <AppIcon className="w-4 h-4" strokeWidth={1.75} />
                                </span>
                                <ExternalLink
                                  className="w-3 h-3 text-slate-500 dark:text-slate-400 opacity-50 group-hover:opacity-95 transition-opacity shrink-0"
                                  strokeWidth={1.75}
                                />
                              </div>
                              <div>
                                <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 leading-tight">
                                  {appItem.name}
                                </div>
                                <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300 leading-snug mt-0.5 line-clamp-2">
                                  {appItem.desc}
                                </div>
                              </div>
                            </>
                          )}
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* CENTER: Compact 6-Tab Navigation Switcher (High-Contrast Frosted Pill) */}
          <nav className="hidden lg:flex items-center gap-0.5 nav-tab-bar p-1 rounded-2xl">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isNavItemActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNavItem(item.id)}
                  className={`px-2.5 xl:px-3 py-1.5 rounded-xl text-xs xl:text-[13px] font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                      : item.highlight
                        ? 'bg-[#FCE8EA]/85 text-[#5C4033] hover:bg-[#FADADD]'
                        : 'nav-tab-inactive'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />}
                  <span>{item.label}</span>
                  {item.badge !== null && item.badge !== undefined && (
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded-full min-w-[18px] text-center leading-none ${
                        isActive ? 'bg-[#FFE28A] text-[#5C4033]' : item.badgeStyle
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* RIGHT: Strictly 4 Compact Controls (Clock->Theme, Speaker, Language, Circular Avatar->Menu) */}
          <div className="flex items-center gap-1.5 shrink-0 relative">
            {isStudentMode && (
              <button
                type="button"
                onClick={handleExitStudentMode}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl glass-inset hover:bg-black/[0.06] text-xs font-bold text-[#5C4033] transition-colors"
                title={t('nav.createNew')}
              >
                <PlusCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                {t('nav.createNew')}
              </button>
            )}

            {/* 1. Compact Live Clock (HH:MM) -> Background Style (Scenic / Minimal) & Time/Light-Dark Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenNavMenu((prev) => (prev === 'theme' ? null : 'theme'))
                }
                aria-haspopup="menu"
                aria-expanded={openNavMenu === 'theme'}
                className={`inline-flex items-center gap-1.5 h-9 md:h-8 px-2.5 rounded-xl text-xs font-bold transition-all ${
                  openNavMenu === 'theme'
                    ? 'bg-[#FCE8EA] text-[#5C4033]'
                    : 'nav-control-btn'
                }`}
                title={
                  backgroundStyle === 'minimal'
                    ? `${t('theme.bgMinimal')} · ${
                        themeMode === 'auto'
                          ? t('theme.autoShort')
                          : effectiveTheme === 'night'
                            ? t('theme.darkShort')
                            : t('theme.lightShort')
                      }`
                    : themeMode === 'auto'
                      ? t('theme.autoShort')
                      : themeMode === 'dawn'
                        ? t('theme.dawn')
                        : themeMode === 'noon'
                          ? t('theme.noon')
                          : themeMode === 'sunset'
                            ? t('theme.sunset')
                            : themeMode === 'dusk'
                              ? t('theme.dusk')
                              : t('theme.deepNight')
                }
              >
                <span aria-hidden="true" className="text-xs leading-none">
                  {activeThemeIcon}
                </span>
                <LiveClockText className="font-mono tracking-tight text-xs" />
              </button>

              {openNavMenu === 'theme' && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-[min(232px,calc(100vw-24px))] rounded-2xl card-pastel p-1.5 z-50 animate-pop-in"
                >
                  {/* Segmented Background Style Switch: Scenic Photo vs Minimal Clean */}
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl glass-inset">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={backgroundStyle === 'scenic'}
                      onClick={() => setBackgroundStyle('scenic')}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                        backgroundStyle === 'scenic'
                          ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                          : 'text-[#7D5D4E] hover:text-[#5C4033]'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{t('theme.bgScenic')}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={backgroundStyle === 'minimal'}
                      onClick={() => setBackgroundStyle('minimal')}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                        backgroundStyle === 'minimal'
                          ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                          : 'text-[#7D5D4E] hover:text-[#5C4033]'
                      }`}
                    >
                      <Palette className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{t('theme.bgMinimal')}</span>
                    </button>
                  </div>

                  <div className="my-1.5 border-t border-black/[0.06]" />

                  {backgroundStyle === 'minimal' ? (
                    /* Minimal Mode (No Wallpaper): Clean 3-Button Light / Dark / Auto + Flowing Water Stream Toggle */
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          {
                            id: 'light',
                            icon: Sun,
                            label: t('theme.lightShort'),
                            active: themeMode !== 'auto' && effectiveTheme === 'day',
                            onSelect: () => setThemeMode('noon'),
                          },
                          {
                            id: 'dark',
                            icon: Moon,
                            label: t('theme.darkShort'),
                            active: themeMode !== 'auto' && effectiveTheme === 'night',
                            onSelect: () => setThemeMode('night'),
                          },
                          {
                            id: 'auto',
                            icon: Clock,
                            label: t('theme.autoShort'),
                            active: themeMode === 'auto',
                            onSelect: () => setThemeMode('auto'),
                          },
                        ].map((opt) => {
                          const OptIcon = opt.icon;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={opt.active}
                              onClick={() => {
                                opt.onSelect();
                                setOpenNavMenu(null);
                              }}
                              className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-bold transition-all ${
                                opt.active
                                  ? 'bg-[#FCE8EA] text-[#5C4033] ring-1 ring-[#E07A8B]/40'
                                  : 'text-[#7D5D4E] hover:bg-black/[0.04] hover:text-[#5C4033]'
                              }`}
                            >
                              <OptIcon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                              <span className="truncate max-w-full">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="border-t border-black/[0.06]" />

                      {/* Minimal Mode Flowing Silk-Water Stream Toggle (Mavis Portfolio style) */}
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={minimalWavesEnabled}
                        onClick={toggleMinimalWaves}
                        className="w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 hover:bg-black/[0.04] transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-bold text-[#5C4033] truncate">
                          <Waves
                            className={`w-3.5 h-3.5 shrink-0 ${
                              minimalWavesEnabled ? 'text-[#D97A87]' : 'text-[#8C6D5D]'
                            }`}
                            strokeWidth={1.75}
                          />
                          <span className="truncate">{t('theme.minimalWaves')}</span>
                        </span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            minimalWavesEnabled ? 'bg-[#E07A8B]' : 'bg-black/15'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                              minimalWavesEnabled ? 'translate-x-4' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  ) : (
                    /* Scenic Wallpaper Mode: Auto + 5 Compact Time-of-Day Slots */
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={themeMode === 'auto'}
                        onClick={() => {
                          setThemeMode('auto');
                          setOpenNavMenu(null);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-colors ${
                          themeMode === 'auto'
                            ? 'bg-rose-50/90 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100'
                            : 'text-slate-700 hover:bg-black/[0.04] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <span className="text-sm leading-none">🕒</span>
                          <span className="truncate">{t('theme.autoShort')}</span>
                        </span>
                        {themeMode === 'auto' && (
                          <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" strokeWidth={2} />
                        )}
                      </button>

                      {[
                        { id: 'dawn', icon: '🌅', label: t('theme.dawnShort'), time: '06:00' },
                        { id: 'noon', icon: '☀️', label: t('theme.noonShort'), time: '11:00' },
                        { id: 'sunset', icon: '🌇', label: t('theme.sunsetShort'), time: '17:00' },
                        { id: 'dusk', icon: '🌆', label: t('theme.duskShort'), time: '18:30' },
                        { id: 'night', icon: '🌙', label: t('theme.nightShort'), time: '22:00' },
                      ].map((opt) => {
                        const active = themeMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            onClick={() => {
                              setThemeMode(opt.id);
                              setOpenNavMenu(null);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-colors ${
                              active
                                ? 'bg-rose-50/90 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100'
                                : 'text-slate-700 hover:bg-black/[0.04] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 truncate">
                              <span className="text-sm leading-none">{opt.icon}</span>
                              <span className="truncate">{opt.label}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{opt.time}</span>
                              {active && (
                                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" strokeWidth={2} />
                              )}
                            </span>
                          </button>
                        );
                      })}

                      <div className="my-1.5 border-t border-black/[0.06]" />

                      {/* Layer 1 Background Motion Switch (MP4 video / swaying meadow — independent from top effects!) */}
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={bgMotionEnabled}
                        onClick={toggleBgMotion}
                        className="w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 hover:bg-black/[0.04] transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-bold text-[#5C4033] truncate">
                          <Film
                            className={`w-3.5 h-3.5 shrink-0 ${
                              bgMotionEnabled ? 'text-[#D97A87]' : 'text-[#8C6D5D]'
                            }`}
                            strokeWidth={1.75}
                          />
                          <span className="truncate">{t('theme.bgMotion')}</span>
                        </span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            bgMotionEnabled ? 'bg-[#E07A8B]' : 'bg-black/15'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                              bgMotionEnabled ? 'translate-x-4' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 1B. Dedicated Effects Popover (Tablet/Desktop — grouped into Quick Settings Sheet on Mobile) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() =>
                  setOpenNavMenu((prev) => (prev === 'effects' ? null : 'effects'))
                }
                aria-haspopup="menu"
                aria-expanded={openNavMenu === 'effects'}
                aria-label={t('theme.effectsLabel')}
                title={t('theme.effectsLabel')}
                className={`relative inline-flex items-center justify-center w-8 h-8 rounded-xl transition-all ${
                  openNavMenu === 'effects'
                    ? 'bg-[#FCE8EA] text-[#5C4033]'
                    : effectsEnabled
                      ? 'nav-control-btn text-[#D97A87]'
                      : 'nav-control-btn opacity-50'
                }`}
              >
                <Sparkles className="w-4 h-4" strokeWidth={1.75} />
                {effectsEnabled && openNavMenu !== 'effects' && (
                  <span
                    className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#E07A8B]"
                    aria-hidden="true"
                  />
                )}
              </button>

              {openNavMenu === 'effects' && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-52 rounded-2xl card-pastel p-1.5 z-50 animate-pop-in space-y-0.5"
                >
                  {/* Toggle 1: Click Burst Effects */}
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={clickEffectsEnabled}
                    onClick={toggleClickEffects}
                    className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 hover:bg-black/[0.04] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-[#5C4033] truncate">
                      <MousePointerClick
                        className={`w-3.5 h-3.5 shrink-0 ${
                          clickEffectsEnabled ? 'text-[#D97A87]' : 'text-[#8C6D5D]'
                        }`}
                        strokeWidth={1.75}
                      />
                      <span className="truncate">{t('theme.effectClick')}</span>
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        clickEffectsEnabled ? 'bg-[#E07A8B]' : 'bg-black/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                          clickEffectsEnabled ? 'translate-x-4' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>

                  {/* Toggle 2: Ambient Butterflies (Day) / Falling Stars (Night) */}
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={ambientEffectsEnabled}
                    onClick={toggleAmbientEffects}
                    className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 hover:bg-black/[0.04] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-[#5C4033] truncate">
                      <span className="text-sm leading-none shrink-0" aria-hidden="true">
                        {effectiveTheme === 'day' ? '🦋' : '🌠'}
                      </span>
                      <span className="truncate">
                        {effectiveTheme === 'day'
                          ? t('theme.effectButterflies')
                          : t('theme.effectStars')}
                      </span>
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        ambientEffectsEnabled ? 'bg-[#E07A8B]' : 'bg-black/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                          ambientEffectsEnabled ? 'translate-x-4' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>

                  <div className="my-1 border-t border-black/[0.06]" />

                  {/* Quick 1-Tap All OFF / All ON */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setAllEffects(!effectsEnabled)}
                    className="w-full px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 text-[#7D5D4E] hover:bg-black/[0.05] hover:text-[#5C4033] transition-colors"
                  >
                    {effectsEnabled ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        <span>{t('theme.effectsTurnOffAll')}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-[#D97A87] shrink-0" strokeWidth={1.75} />
                        <span>{t('theme.effectsTurnOnAll')}</span>
                      </>
                    )}
                  </button>

                  <div className="my-1 border-t border-black/[0.06]" />

                  {/* Toggle 3: Show / Hide Floating Butterfly Assistant */}
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    data-assistant-toggle="true"
                    aria-checked={showFloatingAssistant}
                    onClick={() => setFloatingAssistantVisible((v) => !v)}
                    className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 hover:bg-black/[0.04] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-[#5C4033] truncate">
                      <PinkButterflyIcon size={17} className="shrink-0" />
                      <span className="truncate">{t('nav.showAssistant')}</span>
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        showFloatingAssistant ? 'bg-[#E07A8B]' : 'bg-black/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                          showFloatingAssistant ? 'translate-x-4' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* 2. Compact Interactive Sound Effects Button (Tablet/Desktop) */}
            <button
              type="button"
              data-sound-toggle="true"
              onClick={handleToggleSoundEffects}
              aria-pressed={soundEffectsEnabled}
              aria-label={
                soundEffectsEnabled ? t('theme.soundOnHint') : t('theme.soundOffHint')
              }
              title={soundEffectsEnabled ? t('theme.soundOnHint') : t('theme.soundOffHint')}
              className={`hidden md:inline-flex items-center justify-center w-8 h-8 rounded-xl transition-all ${
                soundEffectsEnabled
                  ? 'nav-control-btn'
                  : 'nav-control-btn opacity-55'
              }`}
            >
              {soundEffectsEnabled ? (
                <Volume2 className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <VolumeX className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>

            {/* 3. Compact Language Code Pill (Tablet/Desktop) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() =>
                  setOpenNavMenu((prev) => (prev === 'lang' ? null : 'lang'))
                }
                aria-haspopup="menu"
                aria-expanded={openNavMenu === 'lang'}
                className={`inline-flex items-center justify-center h-8 px-2.5 rounded-xl text-xs font-bold tracking-wide transition-all ${
                  openNavMenu === 'lang'
                    ? 'bg-[#FCE8EA] text-[#5C4033]'
                    : 'nav-control-btn'
                }`}
                title={t(`langMenu.${lang}`)}
              >
                {lang.toUpperCase()}
              </button>

              {openNavMenu === 'lang' && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-48 rounded-2xl card-pastel p-1.5 z-50 animate-pop-in"
                >
                  {languages.map((item) => {
                    const active = lang === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setLang(item.code);
                          setOpenNavMenu(null);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-colors ${
                          active
                            ? 'bg-[#FCE8EA] text-[#5C4033]'
                            : 'text-[#7D5D4E] hover:bg-black/[0.04] hover:text-[#5C4033]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <span className="text-sm leading-none">{item.flag}</span>
                          <span className="truncate">{t(`langMenu.${item.code}`)}</span>
                        </span>
                        {active && (
                          <Check className="w-3.5 h-3.5 text-[#265C46] shrink-0" strokeWidth={1.75} />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. Circular User Avatar (Tablet/Desktop) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() =>
                  setOpenNavMenu((prev) => (prev === 'avatar' ? null : 'avatar'))
                }
                aria-haspopup="menu"
                aria-expanded={openNavMenu === 'avatar'}
                aria-label={authUser ? t('nav.profileTitle') : t('nav.loginTitle')}
                title={
                  authUser
                    ? userProfile?.displayName || authUser.displayName || authUser.email
                    : t('nav.guestLabel')
                }
                className={`relative w-8 h-8 rounded-full flex items-center justify-center transition-all overflow-hidden ${
                  openNavMenu === 'avatar'
                    ? 'ring-2 ring-[#E07A8B]/60'
                    : 'ring-1 ring-black/[0.08] bg-black/[0.04] hover:ring-[#E07A8B]/50'
                }`}
              >
                {authUser ? (
                  <UserAvatar
                    photoURL={userProfile?.photoURL || authUser.photoURL}
                    displayName={userProfile?.displayName || authUser.displayName || authUser.email}
                    size="sm"
                  />
                ) : (
                  <User className="w-4 h-4 text-[#5C4033]" strokeWidth={1.75} />
                )}
              </button>

              {openNavMenu === 'avatar' && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 rounded-2xl card-pastel p-2 z-50 animate-pop-in space-y-1.5"
                >
                  {/* User Identity + Streak & XP Summary (Borderless Inset) */}
                  <div className="px-3 py-2.5 rounded-xl glass-inset">
                    <div className="font-bold text-sm text-[#5C4033] truncate">
                      {authUser
                        ? userProfile?.displayName ||
                          authUser.displayName ||
                          authUser.email?.split('@')[0]
                        : t('nav.guestLabel')}
                    </div>
                    {authUser?.email && (
                      <div className="text-[11px] font-medium text-[#8C6D5D] truncate">
                        {authUser.email}
                      </div>
                    )}
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span
                        title={t('nav.streakTitle')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF0F1] text-xs font-bold text-[#C4454F]"
                      >
                        <Flame className="w-3.5 h-3.5 text-[#E05A66]" strokeWidth={1.75} />
                        {stats.streak}
                      </span>
                      <span
                        title={t('nav.xpTitle')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF3CC] text-xs font-bold text-[#9C6F04]"
                      >
                        <Star className="w-3.5 h-3.5 text-[#D9A526]" strokeWidth={1.75} />
                        {stats.xp} XP
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                          userAccess.isPremium
                            ? 'bg-violet-100 text-violet-800'
                            : userAccess.isPro
                              ? 'bg-[#FFF3CC] text-[#8F6500]'
                              : userAccess.isTrialActive
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-white/80 text-[#7D5D4E]'
                        }`}
                      >
                        {userAccess.isPremium
                          ? 'PREMIUM'
                          : userAccess.isPro
                            ? 'PRO'
                            : userAccess.isTrialActive
                              ? userAccess.trialBadgeText
                              : 'Free'}
                      </span>
                    </div>
                    <div className="mt-2 pt-1.5 border-t border-black/[0.06] text-[11px] font-bold text-[#7D5D4E] flex items-center justify-between">
                      {userAccess.isPremium ? (
                        <span className="text-violet-700 inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Dung lượng AI: Không giới hạn
                        </span>
                      ) : (
                        <span>
                          AI hôm nay: {userAccess.dailyAiCount}/{userAccess.dailyAiLimit} lượt
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Links */}
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenNavMenu(null);
                        openPricingModal(userAccess.isPro ? 'premium' : 'pro');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#8F6500] bg-[#FFF8E3]/80 hover:bg-[#FFF3CC] flex items-center gap-2.5 transition-colors"
                    >
                      {userAccess.isPremium ? (
                        <Gem className="w-4 h-4 text-violet-600 shrink-0" strokeWidth={1.75} />
                      ) : (
                        <Crown className="w-4 h-4 text-[#D9A526] shrink-0" strokeWidth={1.75} />
                      )}
                      <span>{userAccess.isPremium ? 'Gói Premium · Không giới hạn' : 'Bảng giá & Nâng cấp'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenNavMenu(null);
                        setShowProfileModal(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#5C4033] hover:bg-black/[0.04] flex items-center gap-2.5 transition-colors"
                    >
                      <User className="w-4 h-4 text-[#D97A87] shrink-0" strokeWidth={1.75} />
                      <span>{t('nav.profileMenu')}</span>
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenNavMenu(null);
                          navigateToTab('admin', { resetScroll: true });
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2.5 transition-colors ${
                          activeTab === 'admin'
                            ? 'bg-[#FFF3CC] text-[#8F6500]'
                            : 'text-[#8F6500] hover:bg-black/[0.04]'
                        }`}
                      >
                        <Crown className="w-4 h-4 text-[#D9A526] shrink-0" strokeWidth={1.75} />
                        <span>{t('nav.admin')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenNavMenu(null);
                        setShowApiModal(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#5C4033] hover:bg-black/[0.04] flex items-center gap-2.5 transition-colors"
                    >
                      <SlidersHorizontal className="w-4 h-4 text-[#7D5D4E] shrink-0" strokeWidth={1.75} />
                      <span>{t('nav.settingsMenu')}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitemcheckbox"
                      data-assistant-toggle="true"
                      aria-checked={showFloatingAssistant}
                      onClick={() => setFloatingAssistantVisible((v) => !v)}
                      className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#5C4033] hover:bg-black/[0.04] flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <PinkButterflyIcon size={18} className="shrink-0" />
                        <span className="truncate">{t('nav.showAssistant')}</span>
                      </span>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          showFloatingAssistant ? 'bg-[#E07A8B]' : 'bg-black/15'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                            showFloatingAssistant ? 'translate-x-4' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  <div className="border-t border-black/[0.06] pt-1">
                    {authUser ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenNavMenu(null);
                          handleSignOut();
                        }}
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#B93440] hover:bg-[#FFF0F1] flex items-center gap-2.5 transition-colors"
                      >
                        <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                        <span>{t('nav.signOut')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenNavMenu(null);
                          setShowAuthModal(true);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#265C46] bg-[#EEFAF5] hover:bg-[#D4F5E6] flex items-center gap-2.5 transition-colors"
                      >
                        <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                        <span>{t('nav.login')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile-Only Quick Settings Button (44px Apple HIG touch target for Quick Settings Bottom Sheet) */}
            <button
              type="button"
              data-mobile-settings-btn="true"
              onClick={(e) => {
                e.stopPropagation();
                setOpenNavMenu(null);
                setShowMobileSheet((prev) => !prev);
              }}
              aria-label={t('nav.quickSettings')}
              aria-expanded={showMobileSheet}
              title={t('nav.quickSettings')}
              className="md:hidden relative z-10 inline-flex items-center justify-center w-11 h-11 rounded-xl nav-control-btn transition-all active:scale-95 touch-manipulation"
            >
              <Settings className="w-5 h-5 pointer-events-none" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Tablet-Only Balanced Navigation Row (768px - 1023px — spacious, centered, zero overflow) */}
        <div className="hidden md:flex lg:hidden border-t border-black/[0.06] px-4 py-2 items-center justify-center gap-1.5 flex-wrap">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = isNavItemActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNavItem(item.id)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  isActive
                    ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                    : 'nav-tab-bar nav-tab-inactive'
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />}
                <span>{item.label}</span>
                {item.badge !== null && item.badge !== undefined && (
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded-full leading-none ${
                      isActive ? 'bg-[#FFE28A] text-[#5C4033]' : item.badgeStyle
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>
      )}

      {/* Main Content (hidden cleanly in Fullscreen Zen Mode; includes safe bottom clearance for Mobile Bottom Nav Bar) */}
      {!isZenMode && (
      <main ref={mainContentRef} className="relative z-10 flex-1 pt-2 pb-[calc(82px+env(safe-area-inset-bottom,0px))] md:pb-8">
        <HighlightTooltip
          containerRef={mainContentRef}
          apiKey={apiKey}
          model={model}
          worksheetTitle={
            activeTab === 'study'
              ? activeDocument?.worksheet?.title
              : activeTab === 'roadmap'
                ? activeRoadmapDoc?.worksheet?.title || 'Học theo lộ trình'
                : activeTab === 'mistakes'
                  ? 'Sổ tay lỗi sai'
                  : 'Thamie Study'
          }
          flashcards={flashcards}
          activeTab={activeTab}
          onSaveFlashcard={handleAddFlashcard}
          onUpdateFlashcard={handleUpdateFlashcard}
          onNotify={notify}
        />
        {(() => {
          const isUploadVisible =
            (activeTab === 'upload' || (activeTab === 'study' && !activeDocument)) && !isStudentMode;
          const isStudyVisible = activeTab === 'study' && Boolean(activeDocument);
          const isRoadmapVisible = activeTab === 'roadmap' && !isStudentMode;
          const isLibraryVisible = activeTab === 'library';
          const isMistakesVisible = activeTab === 'mistakes';
          const isFlashcardsVisible = activeTab === 'flashcards';
          const isSelfStudyVisible = activeTab === 'selfstudy' && !isStudentMode;

          const handleBackToUploadTab = () => {
            setLastQuickView('upload');
            navigateToTab('upload');
          };

          return (
            <SavedVocabProvider
              flashcards={flashcards}
              activeTab={activeTab}
              apiKey={apiKey}
              model={model}
              onUpdateFlashcard={handleUpdateFlashcard}
              onAwardXp={(xp) => setStats((prev) => awardUserProgress(prev, xp, false))}
              onNotify={notify}
            >
              {/* Tab 1A: Upload Zone (Keep-Alive by CSS so pasted/staged files persist across tab switches) */}
              {!isStudentMode && (visitedTabs.upload || isUploadVisible) && (
                <div
                  data-keepalive-tab="upload"
                  className={isUploadVisible ? 'block' : 'hidden'}
                  aria-hidden={!isUploadVisible}
                >
                  <UploadZone
                    hasApiKey={isAiReady}
                    serverKeyConfigured={serverKeyConfigured}
                    hasUserApiKey={Boolean(apiKey)}
                    activeDocument={activeDocument}
                    onResumeActiveDocument={() => {
                      if (!activeDocument) return;
                      setLastQuickView('study');
                      navigateToTab('study');
                    }}
                    onOpenApiKeyModal={() => setShowApiModal(true)}
                    onGenerateWorksheet={handleGenerateWorksheet}
                    onLoadDemo={handleLoadDemo}
                    onNotify={notify}
                    isProcessing={isProcessing}
                  />
                </div>
              )}

              {/* Tab 1B: Active Quick Exercise (Keep-Alive by CSS — never unmounts when checking Từ vựng/Lỗi sai/Tài liệu/Tự học) */}
              {activeDocument && (visitedTabs.study || isStudyVisible) && (
                <div
                  data-keepalive-tab="study"
                  className={isStudyVisible ? 'block' : 'hidden'}
                  aria-hidden={!isStudyVisible}
                >
                  <ErrorBoundary resetKey={`study_${activeDocument.id}`} onBackHome={handleBackToUploadTab}>
                    <Suspense fallback={<LazyTabFallback />}>
                      <InteractiveExercise
                        documentRecord={activeDocument}
                        isTabActive={isStudyVisible}
                        apiKey={apiKey}
                        isAiReady={isAiReady}
                        model={model}
                        userAccess={userAccess}
                        flashcards={flashcards}
                        flashcardDecks={flashcardDecks}
                        isStudentMode={isStudentMode}
                        onUpdateDocument={handleUpdateDocument}
                        onExerciseGraded={handleExerciseGraded}
                        onSaveFlashcard={handleAddFlashcard}
                        onSaveVocabBatch={handleSaveVocabBatch}
                        onGenerateRemix={handleGenerateRemix}
                        isRemixing={isRemixing}
                        onBackToUpload={handleBackToUploadTab}
                        onOpenApiKeyModal={() => setShowApiModal(true)}
                        onOpenPricing={openPricingModal}
                        onNotify={notify}
                      />
                    </Suspense>
                  </ErrorBoundary>
                </div>
              )}

              {/* Tab 2: Study Roadmap (Keep-Alive by CSS — preserves open Timeline, active Day lesson & in-progress answers) */}
              {!isStudentMode && (visitedTabs.roadmap || isRoadmapVisible) && (
                <div
                  data-keepalive-tab="roadmap"
                  className={isRoadmapVisible ? 'block' : 'hidden'}
                  aria-hidden={!isRoadmapVisible}
                >
                  <ErrorBoundary resetKey="roadmap" onBackHome={handleBackToUploadTab}>
                    <Suspense fallback={<LazyTabFallback />}>
                      {Boolean(userAccess?.hasRoadmapAccess) ? (
                        <StudyRoadmap
                          isTabActive={isRoadmapVisible}
                          authUserId={authUser?.uid || null}
                          syncVersion={roadmapSyncVersion}
                          apiKey={apiKey}
                          model={model}
                          isAiReady={isAiReady}
                          userAccess={userAccess}
                          flashcards={flashcards}
                          flashcardDecks={flashcardDecks}
                          mistakes={mistakes}
                          onMarkMistakeMastered={handleMarkMistakeMastered}
                          onExerciseGraded={handleExerciseGraded}
                          onRoadmapCompletedToday={handleRoadmapCompletedToday}
                          onRoadmapBookCreated={handleRoadmapBookCreated}
                          onAiUsageConsumed={handleConsumeAiUsage}
                          onSaveFlashcard={handleAddFlashcard}
                          onSaveVocabBatch={handleSaveVocabBatch}
                          onOpenApiKeyModal={() => setShowApiModal(true)}
                          onOpenPricing={openPricingModal}
                          onActiveRoadmapDocChange={setActiveRoadmapDoc}
                          onNotify={notify}
                        />
                      ) : (
                        <ProFeatureGate
                          featureName="Học theo lộ trình sách PDF"
                          isSignedIn={Boolean(authUser?.uid)}
                          userEmail={authUser?.email || ''}
                          userAccess={userAccess}
                          onOpenAuth={() => setShowAuthModal(true)}
                          onStartTrial={handleStartTrial24h}
                          onOpenPricing={openPricingModal}
                          onGoToFreeStudy={handleBackToUploadTab}
                        />
                      )}
                    </Suspense>
                  </ErrorBoundary>
                </div>
              )}

              {/* Tab 3: Saved Library (Keep-Alive by CSS) */}
              {(visitedTabs.library || isLibraryVisible) && (
                <div
                  data-keepalive-tab="library"
                  className={isLibraryVisible ? 'block' : 'hidden'}
                  aria-hidden={!isLibraryVisible}
                >
                  <ErrorBoundary resetKey="library" onBackHome={handleBackToUploadTab}>
                    <Suspense fallback={<LazyTabFallback />}>
                      <SavedLibrary
                        documents={documents}
                        activeDocId={activeDocId}
                        onOpenDocument={handleOpenDocument}
                        onDeleteDocument={handleDeleteDocument}
                        onCreateNew={handleBackToUploadTab}
                        onLoadDemo={handleLoadDemo}
                      />
                    </Suspense>
                  </ErrorBoundary>
                </div>
              )}

              {/* Tab 4: Mistake Notebook (Keep-Alive by CSS) */}
              {(visitedTabs.mistakes || isMistakesVisible) && (
                <div
                  data-keepalive-tab="mistakes"
                  className={isMistakesVisible ? 'block' : 'hidden'}
                  aria-hidden={!isMistakesVisible}
                >
                  <ErrorBoundary resetKey="mistakes" onBackHome={handleBackToUploadTab}>
                    <Suspense fallback={<LazyTabFallback />}>
                      <MistakeNotebook
                        mistakes={mistakes}
                        onMarkMastered={handleMarkMistakeMastered}
                        onResetMastered={handleResetMistakeMastered}
                        onDeleteMistake={handleDeleteMistake}
                        onClearMastered={handleClearMasteredMistakes}
                        onNotify={notify}
                      />
                    </Suspense>
                  </ErrorBoundary>
                </div>
              )}

              {/* Tab 5: Flashcards & Vocab (Keep-Alive by CSS — passes isTabActive to guard Quiz 1-4 shortcuts & timer) */}
              {(visitedTabs.flashcards || isFlashcardsVisible) && (
                <div
                  data-keepalive-tab="flashcards"
                  className={isFlashcardsVisible ? 'block' : 'hidden'}
                  aria-hidden={!isFlashcardsVisible}
                >
                  <ErrorBoundary resetKey="flashcards" onBackHome={handleBackToUploadTab}>
                    <Suspense fallback={<LazyTabFallback />}>
                      <FlashcardDeck
                        isTabActive={isFlashcardsVisible}
                        apiKey={apiKey}
                        model={model}
                        userAccess={userAccess}
                        flashcards={flashcards}
                        flashcardDecks={flashcardDecks}
                        dailyVocabGoal={dailyVocabGoal}
                        onChangeDailyVocabGoal={handleChangeDailyVocabGoal}
                        onAddFlashcard={handleAddFlashcard}
                        onUpdateFlashcard={handleUpdateFlashcard}
                        onDeleteFlashcard={handleDeleteFlashcard}
                        onCreateDeck={handleCreateDeck}
                        onRenameDeck={handleRenameDeck}
                        onDeleteDeck={handleDeleteDeck}
                        onAwardXp={(xp) => setStats((prev) => awardUserProgress(prev, xp, false))}
                        onOpenPricing={openPricingModal}
                        onNotify={notify}
                      />
                    </Suspense>
                  </ErrorBoundary>
                </div>
              )}

              {/* Tab 6: Self-Study Hub (Keep-Alive by CSS) */}
              {!isStudentMode && (visitedTabs.selfstudy || isSelfStudyVisible) && (
                <div
                  data-keepalive-tab="selfstudy"
                  className={isSelfStudyVisible ? 'block' : 'hidden'}
                  aria-hidden={!isSelfStudyVisible}
                >
                  <ErrorBoundary resetKey="selfstudy" onBackHome={handleBackToUploadTab}>
                    <Suspense fallback={<LazyTabFallback />}>
                      <SelfStudyHub
                        playlists={studyPlaylists}
                        currentCategory={musicCategory}
                        currentIndex={musicIndex}
                        currentTrack={currentMusicTrack}
                        isPlaying={musicPlaying}
                        isLoadingTrack={musicLoading}
                        volume={selfStudyState.volume}
                        isMuted={musicMuted}
                        repeatMode={selfStudyState.repeatMode}
                        onSelectTrack={handleSelectMusicTrack}
                        onTogglePlayPause={handleToggleMusicPlayPause}
                        onPrevTrack={() => handleStepMusicTrack(-1)}
                        onNextTrack={() => handleStepMusicTrack(1)}
                        onChangeVolume={handleChangeMusicVolume}
                        onToggleMute={handleToggleMusicMute}
                        onChangeRepeatMode={handleChangeRepeatMode}
                        onAddCustomTrack={handleAddCustomMusicTrack}
                        onRemoveCustomTrack={handleRemoveCustomMusicTrack}
                        completedPomodorosToday={selfStudyState.completedPomodorosToday}
                        actualStudyMinutes={selfStudyState.actualStudyMinutes}
                        isCloudSynced={isProfileCloudSynced}
                        apiKey={apiKey}
                        model={model}
                        studyLogs={studyLogs}
                        roadmapSyncVersion={roadmapSyncVersion}
                        onSaveStudyLog={handleSaveDailyStudyLog}
                        onApplyRescheduledRoadmap={handleApplyRescheduledRoadmap}
                        onEnterZenMode={handleEnterZenMode}
                        miniPlayerDismissed={miniPlayerDismissed}
                        onShowMiniPlayer={handleShowMiniPlayer}
                        onNotify={notify}
                      />
                    </Suspense>
                  </ErrorBoundary>
                </div>
              )}

              {/* Admin Dashboard (on-demand mount only for Admin) */}
              {activeTab === 'admin' && isAdmin && (
                <ErrorBoundary resetKey="admin" onBackHome={handleBackToUploadTab}>
                  <Suspense fallback={<LazyTabFallback />}>
                    <AdminDashboard currentUser={authUser} onNotify={notify} />
                  </Suspense>
                </ErrorBoundary>
              )}
            </SavedVocabProvider>
          );
        })()}
      </main>
      )}

      {/* Compact Frosted-Glass Floating Control Dock in Fullscreen Zen Mode */}
      {isZenMode && (
        <Suspense fallback={null}>
          <ZenWallpaperDock
            currentTrack={currentMusicTrack}
            isPlaying={musicPlaying}
            isLoadingTrack={musicLoading}
            pomodoroRunning={pomodoroRunning}
            onTogglePlayPause={handleToggleMusicPlayPause}
            onExitZenMode={handleExitZenMode}
          />
        </Suspense>
      )}

      {/* Persistent Hidden YouTube IFrame Player Mount (never unmounts when switching tabs!) */}
      <div
        className="fixed -left-[9999px] bottom-0 w-[240px] h-[180px] opacity-0 pointer-events-none overflow-hidden"
        aria-hidden="true"
      >
        <div ref={ytMountRef} />
      </div>

      {/* Compact Floating Mini Player when switching away from Self-Study tab */}
      {!isZenMode &&
        activeTab !== 'selfstudy' &&
        !miniPlayerDismissed &&
        (hasStartedMusic || musicPlaying || pomodoroRunning) && (
          <Suspense fallback={null}>
            <SelfStudyMiniPlayer
              visible
              currentTrack={currentMusicTrack}
              isPlaying={musicPlaying}
              repeatMode={selfStudyState.repeatMode}
              isMinimized={miniPlayerMinimized}
              onToggleMinimize={setMiniPlayerMinimized}
              onTogglePlayPause={handleToggleMusicPlayPause}
              onPrevTrack={() => handleStepMusicTrack(-1)}
              onNextTrack={() => handleStepMusicTrack(1)}
              onCycleRepeatMode={handleCycleRepeatMode}
              onOpenSelfStudy={() => navigateToTab('selfstudy')}
              onStopAndClose={handleStopAndCloseMiniPlayer}
            />
          </Suspense>
        )}

      {/* Mobile Fixed Bottom Navigation Bar (< 768px — 1-thumb access to all 6 tabs + iOS Safe Area) */}
      {!isZenMode && !isUserBanned && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-[55] mobile-bottom-nav safe-pb"
        >
          <div className="grid grid-cols-6 gap-0.5 px-1.5 pt-1.5 pb-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isNavItemActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNavItem(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative min-h-[52px] rounded-2xl flex flex-col items-center justify-center gap-0.5 px-0.5 transition-all active:scale-95 ${
                    isActive
                      ? 'bg-[#FCE8EA]/90 text-[#5C4033] ring-1 ring-[#E07A8B]/40 font-extrabold'
                      : 'text-[#7D5D4E] hover:bg-black/[0.04] font-semibold'
                  }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    {Icon && (
                      <Icon
                        className={`w-[19px] h-[19px] shrink-0 ${
                          isActive ? 'text-[#C96477]' : ''
                        }`}
                        strokeWidth={isActive ? 2.1 : 1.75}
                      />
                    )}
                    {(item.mobileBadge ?? item.badge) !== null &&
                      (item.mobileBadge ?? item.badge) !== undefined && (
                      <span
                        className={`absolute -top-1.5 -right-2.5 text-[8.5px] font-black px-1 py-0.2 rounded-full min-w-[14px] text-center leading-tight ${
                          item.id === 'mistakes'
                            ? 'bg-[#FF6B78] text-white'
                            : item.id === 'roadmap'
                              ? userAccess.isTrialActive
                                ? 'bg-sky-500 text-white'
                                : userAccess.isPremium
                                  ? 'bg-violet-600 text-white'
                                  : 'bg-[#FFE28A] text-[#5C4033]'
                              : item.id === 'selfstudy'
                                ? 'bg-[#5CC49E] text-white'
                                : 'bg-[#5C4033] text-[#FFFDF5]'
                        }`}
                      >
                        {item.mobileBadge ?? item.badge}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] leading-tight truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Mobile Quick Settings Frosted Bottom Sheet (z-[70] sits cleanly above Header, Bottom Nav & Floating Assistant!) */}
      {showMobileSheet && (
        <div
          data-mobile-sheet-backdrop="true"
          className="md:hidden fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/35"
          onClick={() => setShowMobileSheet(false)}
          role="dialog"
          aria-modal="true"
          aria-label={t('nav.quickSettings')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-[26px] rounded-b-none card-pastel px-4 pt-2.5 pb-4 safe-pb max-h-[84dvh] overflow-y-auto animate-sheet-up space-y-3.5"
          >
            {/* Drag Handle + Sheet Header */}
            <div className="flex flex-col items-center">
              <span className="w-10 h-1 rounded-full bg-black/15 mb-2" aria-hidden="true" />
              <div className="w-full flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#5C4033]">
                  {t('nav.quickSettings')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowMobileSheet(false)}
                  aria-label={t('auth.close')}
                  className="w-11 h-11 -mr-1.5 rounded-xl flex items-center justify-center text-[#7D5D4E] hover:bg-black/[0.05] transition-colors"
                >
                  <X className="w-5 h-5" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* 1. Account / Login Card */}
            <div className="rounded-2xl glass-inset p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center overflow-hidden bg-white/80 ring-1 ring-black/[0.08] shrink-0">
                    {authUser ? (
                      <UserAvatar
                        photoURL={userProfile?.photoURL || authUser.photoURL}
                        displayName={
                          userProfile?.displayName || authUser.displayName || authUser.email
                        }
                        size="sm"
                      />
                    ) : (
                      <User className="w-5 h-5 text-[#5C4033]" strokeWidth={1.75} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#5C4033] truncate">
                      {authUser
                        ? userProfile?.displayName ||
                          authUser.displayName ||
                          authUser.email?.split('@')[0]
                        : t('nav.guestLabel')}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-xs font-bold">
                      <span className="inline-flex items-center gap-1 text-[#C4454F]">
                        <Flame className="w-3.5 h-3.5 text-[#E05A66]" strokeWidth={1.75} />
                        {stats.streak}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#9C6F04]">
                        <Star className="w-3.5 h-3.5 text-[#D9A526]" strokeWidth={1.75} />
                        {stats.xp} XP
                      </span>
                    </div>
                  </div>
                </div>

                {authUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileSheet(false);
                      setShowProfileModal(true);
                    }}
                    className="btn-cream px-3 py-2 min-h-[44px] text-xs shrink-0"
                  >
                    {t('nav.profileMenu')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileSheet(false);
                      setShowAuthModal(true);
                    }}
                    className="btn-primary-cta px-4 py-2 min-h-[44px] text-xs shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{t('nav.login')}</span>
                  </button>
                )}
              </div>

              {/* Compact Plan & Quota Row inside Mobile Quick Settings */}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/75 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="font-extrabold text-[#5C4033] truncate">
                    {userAccess.isPremium
                      ? '💎 Gói Premium · Không giới hạn'
                      : userAccess.isPro
                        ? `👑 Gói Pro · AI ${userAccess.dailyAiCount}/${userAccess.dailyAiLimit}`
                        : userAccess.isTrialActive
                          ? `⏱ ${userAccess.trialBadgeText}`
                          : `✨ Free · AI ${userAccess.dailyAiCount}/${userAccess.dailyAiLimit} hôm nay`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowMobileSheet(false);
                    openPricingModal(userAccess.isPro ? 'premium' : 'pro');
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-[#5C4033] text-[#FFFDF5] text-[11px] font-bold"
                >
                  Bảng giá
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowMobileSheet(false);
                    setShowApiModal(true);
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-white/75 hover:bg-white text-xs font-bold text-[#5C4033] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#7D5D4E]" strokeWidth={1.75} />
                  <span className="truncate">{t('nav.settingsMenu')}</span>
                </button>

                {authUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileSheet(false);
                      handleSignOut();
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-[#FFF0F1] text-xs font-bold text-[#B93440] flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span className="truncate">{t('nav.signOut')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileSheet(false);
                      setShowProfileModal(true);
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-white/75 hover:bg-white text-xs font-bold text-[#5C4033] flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <User className="w-3.5 h-3.5 text-[#D97A87]" strokeWidth={1.75} />
                    <span className="truncate">{t('nav.profileMenu')}</span>
                  </button>
                )}
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMobileSheet(false);
                    navigateToTab('admin', { resetScroll: true });
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#FFF3CC] text-xs font-bold text-[#8F6500] flex items-center justify-center gap-1.5"
                >
                  <Crown className="w-4 h-4 text-[#D9A526]" strokeWidth={1.75} />
                  <span>{t('nav.admin')}</span>
                </button>
              )}
            </div>

            {/* 2. Language Segmented Pills (VI / EN / ZH / FR) */}
            <div className="space-y-1.5">
              <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#8C6D5D]">
                {t('nav.languageLabel')}
              </div>
              <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl glass-inset">
                {languages.map((item) => {
                  const active = lang === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLang(item.code)}
                      className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center transition-all ${
                        active
                          ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                          : 'text-[#7D5D4E] hover:text-[#5C4033]'
                      }`}
                    >
                      <span>{item.code.toUpperCase()}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Sound & Visual Effects Master Switches */}
            <div className="rounded-2xl glass-inset p-1.5 space-y-1">
              {/* Sound Effects Toggle */}
              <button
                type="button"
                role="switch"
                data-sound-toggle="true"
                aria-checked={soundEffectsEnabled}
                onClick={handleToggleSoundEffects}
                className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 hover:bg-black/[0.04] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#5C4033]">
                  {soundEffectsEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#D97A87]" strokeWidth={1.75} />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#8C6D5D]" strokeWidth={1.75} />
                  )}
                  <span>{t('nav.soundLabel')}</span>
                </span>
                <span
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                    soundEffectsEnabled ? 'bg-[#E07A8B]' : 'bg-black/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      soundEffectsEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {/* Master Effects Switch (when OFF -> ALL background motion & effects freeze completely) */}
              <button
                type="button"
                role="switch"
                aria-checked={anyVisualMotionEnabled}
                onClick={() => setAllVisualEffects(!anyVisualMotionEnabled)}
                className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 hover:bg-black/[0.04] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#5C4033]">
                  <Sparkles
                    className={`w-4 h-4 ${
                      anyVisualMotionEnabled ? 'text-[#D97A87]' : 'text-[#8C6D5D]'
                    }`}
                    strokeWidth={1.75}
                  />
                  <span>{t('nav.allEffectsMaster')}</span>
                </span>
                <span
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                    anyVisualMotionEnabled ? 'bg-[#E07A8B]' : 'bg-black/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      anyVisualMotionEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {/* Show / Hide Floating Butterfly Assistant Switch (persisted in localStorage) */}
              <button
                type="button"
                role="switch"
                data-assistant-toggle="true"
                aria-checked={showFloatingAssistant}
                onClick={() => setFloatingAssistantVisible((v) => !v)}
                className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between gap-2 hover:bg-black/[0.04] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#5C4033]">
                  <PinkButterflyIcon size={20} className="shrink-0" />
                  <span>{t('nav.showAssistant')}</span>
                </span>
                <span
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                    showFloatingAssistant ? 'bg-[#E07A8B]' : 'bg-black/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      showFloatingAssistant ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {/* Granular 3-Chip Sub-Toggles */}
              <div className="grid grid-cols-3 gap-1.5 px-1.5 pt-1 pb-1.5">
                <button
                  type="button"
                  onClick={
                    backgroundStyle === 'minimal' ? toggleMinimalWaves : toggleBgMotion
                  }
                  className={`min-h-[40px] px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                    (backgroundStyle === 'minimal' ? minimalWavesEnabled : bgMotionEnabled)
                      ? 'bg-[#FCE8EA] text-[#5C4033] ring-1 ring-[#E07A8B]/40'
                      : 'bg-white/60 text-[#8C6D5D]'
                  }`}
                >
                  {backgroundStyle === 'minimal' ? (
                    <Waves className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  ) : (
                    <Film className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  )}
                  <span className="truncate">
                    {backgroundStyle === 'minimal'
                      ? t('theme.minimalWaves')
                      : t('theme.bgMotionShort')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleAmbientEffects}
                  className={`min-h-[40px] px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                    ambientEffectsEnabled
                      ? 'bg-[#FCE8EA] text-[#5C4033] ring-1 ring-[#E07A8B]/40'
                      : 'bg-white/60 text-[#8C6D5D]'
                  }`}
                >
                  <span aria-hidden="true">{effectiveTheme === 'day' ? '🦋' : '🌠'}</span>
                  <span className="truncate">
                    {effectiveTheme === 'day'
                      ? t('theme.effectButterflies')
                      : t('theme.effectStars')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleClickEffects}
                  className={`min-h-[40px] px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                    clickEffectsEnabled
                      ? 'bg-[#FCE8EA] text-[#5C4033] ring-1 ring-[#E07A8B]/40'
                      : 'bg-white/60 text-[#8C6D5D]'
                  }`}
                >
                  <MousePointerClick className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{t('theme.effectClick')}</span>
                </button>
              </div>
            </div>

            {/* 4. Trợ lý Mavis AI 1-Tap Launch */}
            <button
              type="button"
              onClick={() => {
                setShowMobileSheet(false);
                setAssistantOpenTrigger((n) => n + 1);
              }}
              className="w-full min-h-[46px] px-4 rounded-2xl glass-inset hover:bg-black/[0.05] flex items-center justify-between gap-2 text-sm font-bold text-[#5C4033] transition-colors"
            >
              <span className="inline-flex items-center gap-2.5">
                <PinkButterflyIcon size={24} className="shrink-0" />
                <span>{t('nav.openAssistant')}</span>
              </span>
              <Sparkles className="w-4 h-4 text-[#D97A87]" strokeWidth={1.75} />
            </button>

            {/* 5. Compact Ecosystem Apps Strip */}
            <div className="space-y-1.5 pt-0.5">
              <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#8C6D5D]">
                {t('apps.title')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { name: 'Thamie Math 9', href: 'https://toan9-1.onrender.com/', icon: Calculator, accent: 'text-sky-600' },
                  { name: 'Thamie Board', href: 'https://mavischamhoc.onrender.com/', icon: LayoutDashboard, accent: 'text-amber-600' },
                  { name: 'Thamie Life', href: 'https://mavisagentquanlycuocsong-252.streamlit.app/', icon: Heart, accent: 'text-emerald-600' },
                  { name: 'Thamie Sleep', href: 'https://chucbanngungon-2.onrender.com/', icon: Moon, accent: 'text-indigo-500' },
                  { name: 'Thamie Prep', href: 'https://mavisonthi.vercel.app/', icon: GraduationCap, accent: 'text-violet-600' },
                  { name: 'Thamie Portfolio', href: 'https://mavisportfolio252.vercel.app/', icon: Globe, accent: 'text-teal-600' },
                ].map((appItem) => {
                  const Icon = appItem.icon;
                  return (
                    <a
                      key={appItem.name}
                      href={appItem.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowMobileSheet(false)}
                      className="min-h-[44px] px-3 rounded-xl glass-inset hover:bg-black/[0.05] flex items-center justify-between gap-2 text-xs font-bold text-[#5C4033]"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Icon className={`w-4 h-4 shrink-0 ${appItem.accent}`} strokeWidth={1.75} />
                        <span className="truncate">{appItem.name}</span>
                      </span>
                      <ExternalLink className="w-3 h-3 opacity-45 shrink-0" strokeWidth={1.75} />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notifications (Sleek 1-Layer Frosted Glass, lifted cleanly above Mobile Bottom Nav Bar) */}
      <div className="fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] md:bottom-5 left-3 right-3 sm:right-auto sm:left-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl card-pastel px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm font-bold animate-pop-in ${
              toast.type === 'success'
                ? 'text-[#265C46]'
                : toast.type === 'error'
                  ? 'text-[#B93440]'
                  : 'text-[#5C4033]'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" strokeWidth={1.75} />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" strokeWidth={1.75} />
            ) : (
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#D97A87]" strokeWidth={1.75} />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="opacity-65 hover:opacity-100 shrink-0"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        ))}
      </div>

      {/* Draggable Floating Pink Butterfly Assistant ("Trợ lý Mavis AI" — lazy-loaded) */}
      {!isUserBanned && !isZenMode && (showFloatingAssistant || assistantOpenTrigger > 0) && (
        <Suspense fallback={null}>
          <FloatingAssistant
            apiKey={apiKey}
            isAiReady={isAiReady}
            model={model}
            externalOpenTrigger={assistantOpenTrigger}
            isHidden={!showFloatingAssistant}
            onHideAssistant={handleHideAssistant}
            avoidMiniPlayer={
              activeTab !== 'selfstudy' &&
              !miniPlayerDismissed &&
              !miniPlayerMinimized &&
              (hasStartedMusic || musicPlaying || pomodoroRunning)
            }
            motionEnabled={anyVisualMotionEnabled && ambientEffectsEnabled}
            activeDocument={
              activeTab === 'study'
                ? activeDocument
                : activeTab === 'roadmap'
                  ? activeRoadmapDoc
                  : null
            }
            onOpenApiKeyModal={() => setShowApiModal(true)}
          />
        </Suspense>
      )}

      {/* Lazy-Loaded Modals wrapped in ErrorBoundary (0 KB downloaded until opened!) */}
      <ErrorBoundary
        resetKey={`${showApiModal}_${showAuthModal}_${showProfileModal}_${showPricingModal}`}
      >
      {showApiModal && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[80] bg-slate-950/35 flex items-center justify-center p-4">
              <div className="card-pastel px-5 py-4 text-xs font-bold text-[#5C4033] flex items-center gap-2.5">
                <div className="w-4 h-4 rounded-full border-2 border-[#E07A8B]/30 border-t-[#E07A8B] animate-spin" />
                <span>Đang mở cài đặt...</span>
              </div>
            </div>
          }
        >
          <ApiKeyModal
            isOpen={showApiModal}
            initialApiKey={apiKey}
            initialModel={model}
            serverKeyConfigured={serverKeyConfigured}
            onSave={handleSaveApiSettings}
            onClose={() => setShowApiModal(false)}
          />
        </Suspense>
      )}

      {showAuthModal && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={showAuthModal}
            onClose={() => setShowAuthModal(false)}
            onAuthSuccess={(signedInUser, via) => {
              const label =
                signedInUser?.displayName || signedInUser?.email?.split('@')[0] || 'Thamie';
              notify(
                via === 'register'
                  ? t('toasts.welcomeNew', { name: label })
                  : t('toasts.welcomeBack', { name: label }),
                'success'
              );
            }}
            onContinueGuest={() => {
              notify(t('toasts.guestMode'), 'info');
            }}
          />
        </Suspense>
      )}

      {showProfileModal && (
        <Suspense fallback={null}>
          <UserProfileModal
            isOpen={showProfileModal}
            user={authUser}
            profile={userProfile}
            dailyVocabGoal={dailyVocabGoal}
            stats={stats}
            flashcardCount={flashcards.length}
            completedRoadmapsCount={completedRoadmapsCount}
            isCloudSynced={isProfileCloudSynced}
            hasProAccess={hasProAccess}
            userAccess={userAccess}
            focusStatus={focusStatus}
            focusUid={focusUid}
            onOpenAuth={() => {
              setShowProfileModal(false);
              setShowAuthModal(true);
            }}
            onOpenPricing={openPricingModal}
            onStartTrial={handleStartTrial24h}
            onToggleManualDailyGoal={handleToggleManualDailyGoal}
            onSaveProfile={handleSaveUserProfile}
            onSignOut={handleSignOut}
            onClose={() => setShowProfileModal(false)}
            onNotify={notify}
          />
        </Suspense>
      )}

      {showPricingModal && (
        <Suspense fallback={null}>
          <PricingModal
            isOpen={showPricingModal}
            onClose={() => setShowPricingModal(false)}
            userAccess={userAccess}
            authUser={authUser}
            onStartTrial={handleStartTrial24h}
            onRequireLogin={() => setShowAuthModal(true)}
            initialHighlight={pricingHighlight}
            reasonMessage={pricingReason}
          />
        </Suspense>
      )}
      </ErrorBoundary>
    </div>
  );
}
