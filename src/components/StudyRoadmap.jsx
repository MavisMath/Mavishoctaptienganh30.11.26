import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Map as MapIcon,
  UploadCloud,
  FileText,
  Calendar,
  Clock,
  CheckCircle2,
  Trash2,
  HardDrive,
  BookOpen,
  Sparkles,
  Loader2,
  ExternalLink,
  X,
  Play,
  CalendarPlus,
  PlusCircle,
  Zap,
  ArrowLeft,
  Award,
  AlertCircle,
  Headphones,
  Link2,
  Trophy,
  Target,
  RotateCcw,
  Star,
  FolderOpen,
  Cloud,
  Lock,
  Crown,
  Gem,
  Library,
  RefreshCw,
  Globe,
  Share2,
} from 'lucide-react';
import ShareCommunityModal from './ShareCommunityModal';
import {
  PLAN_CATALOG,
  checkAiQuota,
  checkRoadmapCreateQuota,
} from '../utils/planEntitlements';
import {
  loadWorkspaceSession,
  saveWorkspaceSession,
  clearExerciseDraft,
} from '../utils/sessionDraftStore';
import MavisMascot from './MavisMascot';
import InteractiveExercise from './InteractiveExercise';
import SavedKeywordHighlighter from './SavedKeywordHighlighter';
import Tooltip, { InfoTooltip } from './Tooltip';
import { playSuccess, playCelebration } from '../utils/soundEffects';
import {
  loadPdfDocument,
  renderPdfPageToImage,
  extractPdfTocAndHeaders,
  extractPdfPageRangeForExercise,
  extractFullPdfRagContext,
  extractAllRoadmapDaysRawText,
  sliceTextForSubPart,
  compressImageDataUrlForCloud,
} from '../utils/fileParser';
import {
  saveRoadmapToDB,
  getAllRoadmapsFromDB,
  getRoadmapByIdFromDB,
  updateRoadmapInDB,
  deleteRoadmapFromDB,
  saveRoadmapDayExerciseToDB,
  getRoadmapDayExerciseFromDB,
  deleteRoadmapDayExerciseFromDB,
  saveAudioFileToDB,
  saveAudioFilesBatchToDB,
  deleteAudioFileFromDB,
  deleteAudioFilesBatchFromDB,
  checkLocalAssetsForRoadmap,
  relinkRoadmapPdfInDB,
  formatFileSize,
} from '../utils/indexedDbHelper';
import {
  saveUserRoadmapToCloud,
  saveUserRoadmapsBatchToCloud,
  deleteUserRoadmapFromCloud,
  saveRoadmapDayExerciseToCloud,
  loadRoadmapDayExerciseFromCloud,
  saveRoadmapDayContentsBatchToCloud,
  loadRoadmapDayContentFromCloud,
  loadAllUserRoadmapDayContentsFromCloud,
  makeTemplateIdFromRoadmap,
  fetchCommunityPosts,
  fetchDefaultRoadmapTemplatesFromCommunity,
  loadCommunityRoadmapDayContent,
  publishCommunityPost,
  setCommunityPostDefaultTemplate,
  communityPostToRoadmapTemplate,
  saveDismissedTemplateIdsToCloud,
  detectWorksheetRequiresVisualImages,
  saveLessonPageImagesToCloud,
  loadLessonPageImagesFromCloud,
  markLessonPageImagesPublic,
} from '../services/userDataService';
import {
  ACCEPTED_AUDIO_EXTENSIONS,
  isSupportedAudioFile,
  parseAudioLink,
  isListeningLessonTitle,
  compareNaturalNames,
} from '../utils/audioHelper';
import {
  getRoadmapSchedules,
  saveRoadmapSchedules,
  getDismissedTemplateIds,
  saveDismissedTemplateIds,
  normalizeStoredDocument,
} from '../utils/storage';
import {
  analyzeBookUnitsWithAI,
  parseDocumentToWorksheet,
  buildSequentialCoverageSegments,
} from '../services/geminiService';
import {
  WEEKDAYS,
  getTodayDateString,
  formatDateVi,
  getFullWeekdayLabel,
  generateStudyDates,
  suggestRecommendedTotalDays,
  distributeUnitsAcrossDates,
  shiftUncompletedSessionsByOneSlot,
  rescheduleSessionsFromStartDate,
  shouldAutoCloneTemplate,
  buildClonedSampleRoadmap,
} from '../utils/roadmapScheduler';

const DAY_PRESETS = [14, 30, 45, 60, 90];

/**
 * Ensures every roadmap record always has a valid, non-empty `sessions` schedule array
 * (prevents 0/0 days even for legacy records restored from IndexedDB).
 */
function ensureValidRoadmapSchedule(rawRecord) {
  if (!rawRecord) return null;
  const fallbackStart = rawRecord.startDate || getTodayDateString();
  const fallbackTotalDays = Math.max(1, Number(rawRecord.totalDays) || 30);
  const fallbackWeekdays =
    Array.isArray(rawRecord.studyWeekdays) && rawRecord.studyWeekdays.length > 0
      ? rawRecord.studyWeekdays
      : [1, 2, 3, 4, 5];
  const totalPages = Math.max(1, Number(rawRecord.totalPages) || 1);

  const rawSessions = Array.isArray(rawRecord.sessions)
    ? rawRecord.sessions
    : Array.isArray(rawRecord.schedule)
      ? rawRecord.schedule
      : [];

  let normalizedSessions = [];
  if (rawSessions.length > 0) {
    normalizedSessions = rawSessions.map((s, idx) => {
      const dateStr = s.date || fallbackStart;
      const parsedDay =
        typeof s.weekday === 'number'
          ? s.weekday
          : new Date(`${dateStr}T00:00:00`).getDay();
      const safeOffset = Number.isFinite(Number(rawRecord.pageOffset))
        ? Math.round(Number(rawRecord.pageOffset))
        : 0;
      const pdfStart = Math.max(
        1,
        Math.min(totalPages, Number(s.pdfStartPage ?? s.startPage) || 1)
      );
      const pdfEnd = Math.max(
        pdfStart,
        Math.min(totalPages, Number(s.pdfEndPage ?? s.endPage) || totalPages)
      );
      const bookStart =
        s.bookStartPage != null
          ? Math.max(1, Number(s.bookStartPage) || 1)
          : Math.max(1, pdfStart - safeOffset);
      const bookEnd =
        s.bookEndPage != null
          ? Math.max(bookStart, Number(s.bookEndPage) || bookStart)
          : Math.max(bookStart, pdfEnd - safeOffset);
      return {
        sessionIndex: Number(s.sessionIndex) || idx + 1,
        date: dateStr,
        weekday: parsedDay,
        weekdayLabel: s.weekdayLabel || getFullWeekdayLabel(parsedDay),
        unitTitle: s.unitTitle || `Bài học phần ${idx + 1}`,
        summary:
          s.summary ||
          `Đọc hiểu và luyện tập bài tập từ trang PDF ${pdfStart} đến trang ${pdfEnd}.`,
        startPage: pdfStart,
        endPage: pdfEnd,
        pdfStartPage: pdfStart,
        pdfEndPage: pdfEnd,
        bookStartPage: bookStart,
        bookEndPage: bookEnd,
        ...(Number(s.totalParts) > 1
          ? { partIndex: Number(s.partIndex) || 1, totalParts: Number(s.totalParts) }
          : {}),
        completed: Boolean(s.completed),
        cached: Boolean(s.cached),
        lastScore: s.lastScore ?? null,
        matched_audio_files: Array.isArray(s.matched_audio_files)
          ? s.matched_audio_files.map((f) => String(f || '').trim()).filter(Boolean)
          : [],
        lessonType: String(s.lessonType || s.lesson_type || '').trim().toLowerCase(),
        audioAttachment: s.audioAttachment || null,
        audioCleared: Boolean(s.audioCleared),
        manualAudioAssigned: Boolean(s.manualAudioAssigned),
      };
    });
  } else {
    // Auto-heal empty schedule cleanly so totalSessions is never 0
    const dates = generateStudyDates({
      startDate: fallbackStart,
      totalDays: fallbackTotalDays,
      studyWeekdays: fallbackWeekdays,
    });
    const safeDates =
      dates.length > 0
        ? dates
        : generateStudyDates({
            startDate: fallbackStart,
            totalDays: Math.max(7, fallbackTotalDays),
            studyWeekdays: [1, 2, 3, 4, 5, 6, 0],
          });
    normalizedSessions = distributeUnitsAcrossDates([], safeDates, totalPages);
  }

  return {
    id: rawRecord.id,
    title: rawRecord.title || 'Lộ trình học sách PDF',
    subject: rawRecord.subject || 'Tổng hợp',
    startDate: fallbackStart,
    totalDays: fallbackTotalDays,
    studyWeekdays: fallbackWeekdays,
    fileName: rawRecord.fileName || 'Sach.pdf',
    fileSize: Number(rawRecord.fileSize) || 0,
    totalPages,
    pageOffset: Number.isFinite(Number(rawRecord.pageOffset))
      ? Math.round(Number(rawRecord.pageOffset))
      : 0,
    coverThumb: rawRecord.coverThumb || '',
    defaultAudioAttachment: rawRecord.defaultAudioAttachment || null,
    folderAudioLibrary: Array.isArray(rawRecord.folderAudioLibrary)
      ? rawRecord.folderAudioLibrary
      : [],
    aiSplit: Boolean(rawRecord.aiSplit),
    cloudTextReady: Boolean(rawRecord.cloudTextReady),
    cloudSyncedDaysCount: Number(rawRecord.cloudSyncedDaysCount) || 0,
    cloudSyncedAt: rawRecord.cloudSyncedAt || '',
    isSampleTemplate: Boolean(rawRecord.isSampleTemplate),
    sourceTemplateId: rawRecord.sourceTemplateId || '',
    templateId: rawRecord.templateId || '',
    templateUpdatedAt: rawRecord.templateUpdatedAt || '',
    sessions: normalizedSessions,
    createdAt: rawRecord.createdAt || new Date().toISOString(),
    updatedAt: rawRecord.updatedAt || rawRecord.createdAt || new Date().toISOString(),
  };
}

/**
 * Resolves the exact Audio Player attachment for a specific day on the Timeline:
 * 1. Manual per-day override if the learner uploaded one directly.
 * 2. AI-matched folder MP3 files (`session.matched_audio_files`) resolved against `roadmap.folderAudioLibrary`.
 * 3. Empty array on a Reading/Writing day in a folder-uploaded book -> returns null so Audio Player stays hidden!
 */
function resolveSessionAudioAttachment(roadmap, session) {
  if (!session) return null;

  const lessonId =
    roadmap?.id && session.sessionIndex != null
      ? `rm_${roadmap.id}_day_${session.sessionIndex}`
      : undefined;

  const isEligibleListening =
    Boolean(session.manualAudioAssigned) ||
    isListeningLessonTitle(session.unitTitle, session.summary, session.lessonType);

  if (
    session.audioAttachment &&
    session.audioAttachment.sourceType !== 'gdrive' &&
    session.audioAttachment.sourceType !== 'youtube'
  ) {
    // Only honor per-session attachment on non-listening days if explicitly manually assigned to this session
    if (isEligibleListening || session.manualAudioAssigned || session.audioAttachment.manualAssigned) {
      return {
        ...session.audioAttachment,
        ...(lessonId ? { lessonId } : {}),
        ...(session.manualAudioAssigned ? { manualAssigned: true } : {}),
      };
    }
    return null;
  }

  // Respect explicit user detach so cleared audio never resurrects on reopen
  if (session.audioCleared) {
    return null;
  }

  if (!isEligibleListening) {
    return null;
  }

  const matchedNames = Array.isArray(session.matched_audio_files)
    ? session.matched_audio_files.filter(Boolean)
    : [];
  const library = Array.isArray(roadmap?.folderAudioLibrary)
    ? roadmap.folderAudioLibrary
    : [];

  if (matchedNames.length > 0 && library.length > 0 && isEligibleListening) {
    const byLower = new Map(
      library.map((entry) => [String(entry.fileName || '').trim().toLowerCase(), entry])
    );
    const tracks = [];
    const seenIds = new Set();

    for (const rawName of matchedNames) {
      const key = String(rawName || '').trim().toLowerCase();
      const base = key.split(/[\\/]/).pop();
      const found =
        byLower.get(key) ||
        byLower.get(base) ||
        library.find(
          (e) =>
            String(e.fileName || '')
              .toLowerCase()
              .replace(/\.[^.]+$/, '') === base.replace(/\.[^.]+$/, '')
        );
      if (found && !seenIds.has(found.audioId)) {
        seenIds.add(found.audioId);
        tracks.push({
          kind: 'idb',
          sourceType: 'local',
          audioId: found.audioId,
          fileName: found.fileName,
          fileSize: found.fileSize || 0,
        });
      }
    }

    if (tracks.length > 0) {
      tracks.sort((a, b) => compareNaturalNames(a.fileName, b.fileName));
      return {
        kind: 'idb',
        sourceType: 'local',
        audioId: tracks[0].audioId,
        fileName: tracks[0].fileName,
        fileSize: tracks[0].fileSize,
        tracks,
        ...(lessonId ? { lessonId } : {}),
      };
    }
  }

  // If this roadmap used folder audio auto-matching and this day has [] or is non-listening -> keep player hidden!
  if (library.length > 0) {
    return null;
  }

  // Legacy single book-wide audio: ONLY auto-attach to genuine Listening lessons (never Introduction/Overview/Reading/Writing!)
  if (
    isEligibleListening &&
    roadmap?.defaultAudioAttachment &&
    roadmap.defaultAudioAttachment.sourceType !== 'gdrive' &&
    roadmap.defaultAudioAttachment.sourceType !== 'youtube'
  ) {
    return {
      ...roadmap.defaultAudioAttachment,
      ...(lessonId ? { lessonId } : {}),
    };
  }

  return null;
}

function getTracksFromAttachment(attachment) {
  if (!attachment || attachment.sourceType === 'gdrive' || attachment.sourceType === 'youtube') {
    return [];
  }
  if (Array.isArray(attachment.tracks) && attachment.tracks.length > 0) {
    return attachment.tracks;
  }
  return [attachment];
}

function buildAttachmentFromTracks(tracks) {
  const deduped = [];
  const seen = new Set();
  for (const tr of tracks || []) {
    if (!tr) continue;
    const key = tr.audioId || tr.url || String(tr.fileName || '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(tr);
  }
  if (deduped.length === 0) return null;
  deduped.sort((a, b) => compareNaturalNames(a.fileName, b.fileName));
  if (deduped.length === 1) {
    return {
      ...deduped[0],
      tracks: [deduped[0]],
      updatedAt: Date.now(),
    };
  }
  return {
    kind: deduped[0].kind || 'idb',
    sourceType: deduped[0].sourceType || 'local',
    audioId: deduped[0].audioId,
    url: deduped[0].url,
    fileName: deduped[0].fileName,
    fileSize: deduped[0].fileSize || 0,
    tracks: deduped,
    updatedAt: Date.now(),
  };
}

function syncCachedDocAudio(roadmap, session, cachedDoc) {
  if (!cachedDoc) return cachedDoc;
  const effectiveAudio = resolveSessionAudioAttachment(roadmap, session);
  const libraryIds = new Set((roadmap?.folderAudioLibrary || []).map((e) => e.audioId));
  const defaultId = roadmap?.defaultAudioAttachment?.audioId || null;

  if (session?.audioCleared) {
    return cachedDoc.audioAttachment ? { ...cachedDoc, audioAttachment: null } : cachedDoc;
  }
  if (session?.manualAudioAssigned) {
    return { ...cachedDoc, audioAttachment: effectiveAudio };
  }
  if (effectiveAudio) {
    if (!cachedDoc.audioAttachment) {
      return { ...cachedDoc, audioAttachment: effectiveAudio };
    }
    const cachedId = cachedDoc.audioAttachment?.audioId;
    if (
      (cachedId && (libraryIds.has(cachedId) || cachedId === defaultId)) ||
      (cachedDoc.audioAttachment?.lessonId && cachedDoc.audioAttachment.lessonId !== cachedDoc.id)
    ) {
      return { ...cachedDoc, audioAttachment: effectiveAudio };
    }
    return cachedDoc;
  }
  // Effective audio is null (e.g. Reading/Writing/Introduction/Speaking day):
  // strictly keep audio ONLY if the user explicitly manually attached it to THIS exact lesson_id!
  const isManualForThisLesson = Boolean(
    cachedDoc.audioAttachment?.manualAssigned &&
      cachedDoc.audioAttachment?.lessonId === cachedDoc.id
  );
  if (cachedDoc.audioAttachment && !isManualForThisLesson) {
    return { ...cachedDoc, audioAttachment: null };
  }
  return cachedDoc;
}

function getRoadmapStats(roadmap) {
  const schedule = Array.isArray(roadmap?.sessions) ? roadmap.sessions : [];
  const totalCount = schedule.length;
  const completedCount = schedule.filter((s) => Boolean(s.completed)).length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const isFullyCompleted = totalCount > 0 && completedCount === totalCount;
  const scoredSessions = schedule.filter(
    (s) => typeof s.lastScore === 'number' && Number.isFinite(s.lastScore)
  );
  const averageScore =
    scoredSessions.length > 0
      ? Math.round(
          scoredSessions.reduce((sum, s) => sum + s.lastScore, 0) / scoredSessions.length
        )
      : null;
  return {
    schedule,
    totalCount,
    completedCount,
    percent,
    isFullyCompleted,
    averageScore,
    scoredCount: scoredSessions.length,
  };
}

function getTodayOrNextMission(roadmap, todayStr) {
  const schedule = Array.isArray(roadmap?.sessions) ? roadmap.sessions : [];
  if (schedule.length === 0) return null;

  // 1. Exact today's uncompleted session
  const todayUncompleted = schedule.find((s) => s.date === todayStr && !s.completed);
  if (todayUncompleted) return { session: todayUncompleted, kind: 'today' };

  // 2. Earliest overdue uncompleted session
  const overdue = schedule.find((s) => s.date < todayStr && !s.completed);
  if (overdue) return { session: overdue, kind: 'overdue' };

  // 3. Exact today's session (even if completed)
  const todayAny = schedule.find((s) => s.date === todayStr);
  if (todayAny) return { session: todayAny, kind: 'today_done' };

  // 4. Next upcoming uncompleted session
  const upcoming = schedule.find((s) => !s.completed);
  if (upcoming) return { session: upcoming, kind: 'upcoming' };

  // 5. All completed -> return last session
  return { session: schedule[schedule.length - 1], kind: 'all_done' };
}

export default function StudyRoadmap({
  isTabActive = true,
  authUserId = null,
  authUserEmail = '',
  authUserName = '',
  isAdminUser = false,
  isWorkspaceReady = true,
  syncVersion = 0,
  apiKey,
  model,
  isAiReady,
  userAccess = null,
  flashcards = [],
  flashcardDecks = [],
  mistakes = [],
  onMarkMistakeMastered,
  onExerciseGraded,
  onRoadmapCompletedToday,
  onRoadmapBookCreated,
  onAiUsageConsumed,
  onSaveFlashcard,
  onSaveVocabBatch,
  onOpenApiKeyModal,
  onOpenAuth,
  onStartTrial,
  onOpenPricing,
  onOpenCommunity,
  onCommunityPostsChanged,
  onActiveRoadmapDocChange,
  onNotify,
}) {
  // Load & auto-heal schedules from localStorage safely (never crashes if storage is malformed)
  const readSafeRoadmaps = () => {
    try {
      const raw = getRoadmapSchedules();
      return (Array.isArray(raw) ? raw : []).map(ensureValidRoadmapSchedule).filter(Boolean);
    } catch {
      return [];
    }
  };

  const [roadmaps, setRoadmaps] = useState(readSafeRoadmaps);

  const initialRoadmapSession = useMemo(() => {
    const saved = loadWorkspaceSession();
    const validRoadmap =
      saved.activeRoadmapId && roadmaps.some((r) => r.id === saved.activeRoadmapId)
        ? saved.activeRoadmapId
        : null;
    const validLesson =
      saved.activeLessonId &&
      roadmaps.some((r) => r.id === saved.activeLessonId.roadmapId)
        ? saved.activeLessonId
        : null;
    const hasInProgress = roadmaps.some((rm) => !getRoadmapStats(rm).isFullyCompleted);
    const canCreateNew = Boolean(checkRoadmapCreateQuota(userAccess)?.allowed);
    const defaultSubTab = hasInProgress
      ? 'active'
      : roadmaps.length > 0
        ? 'completed'
        : canCreateNew
          ? 'create'
          : 'active';
    return {
      subTab:
        saved.roadmapSubTab && (saved.roadmapSubTab !== 'create' || canCreateNew)
          ? saved.roadmapSubTab
          : defaultSubTab,
      viewingTimelineId: validRoadmap || validLesson?.roadmapId || null,
      pendingLessonToRestore: validLesson,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 3 Sub-tabs: 'active' | 'create' | 'completed'
  const [subTab, setSubTab] = useState(() => initialRoadmapSession.subTab);

  // Detail Timeline View state (null = show 3 sub-tabs list; string id = open book Timeline)
  const [viewingTimelineId, setViewingTimelineId] = useState(
    () => initialRoadmapSession.viewingTimelineId
  );
  const [scrollTargetSessionIdx, setScrollTargetSessionIdx] = useState(null);
  const sessionNodeRefs = useRef({});
  const hasRestoredLessonRef = useRef(!initialRoadmapSession.pendingLessonToRestore);

  // Create Form state
  const [bookTitle, setBookTitle] = useState('');
  const [startDate, setStartDate] = useState(() => getTodayDateString());
  const [totalDays, setTotalDays] = useState(30);
  const [studyWeekdays, setStudyWeekdays] = useState([1, 2, 3, 4, 5]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [pdfMeta, setPdfMeta] = useState(null);
  const [folderName, setFolderName] = useState('');
  const [folderPdfCandidates, setFolderPdfCandidates] = useState([]); // if folder contains multiple PDFs
  const [folderAudioFiles, setFolderAudioFiles] = useState([]); // [{ file, fileName, relativePath, fileSize }]
  const [bookAudioFile, setBookAudioFile] = useState(null);
  const [bookAudioUrl, setBookAudioUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [readingPdf, setReadingPdf] = useState(false);
  const [creatingStep, setCreatingStep] = useState('');
  const [confirmingRoadmap, setConfirmingRoadmap] = useState(false);
  const [draftPreview, setDraftPreview] = useState(null);
  // draftPreview = { title, subject, startDate, totalDays, studyWeekdays, usedAiSplit, sessions, folderAudioCount }

  // Completed Roadmap actions: Restart date picker & Book Mistake Review exercise
  const [restartingRoadmapId, setRestartingRoadmapId] = useState(null);
  const [restartDateInput, setRestartDateInput] = useState(() => getTodayDateString());
  const [activeMistakeReview, setActiveMistakeReview] = useState(null);
  // activeMistakeReview = { roadmapId, roadmapTitle, mistakeIdsMap, documentRecord }

  // Lazy-loaded Day Exercise view state
  const [activeSessionContext, setActiveSessionContext] = useState(null);
  const [loadingSessionIndex, setLoadingSessionIndex] = useState(null);
  const [loadingSessionMessage, setLoadingSessionMessage] = useState('');
  const [isRegeneratingDay, setIsRegeneratingDay] = useState(false);

  // Per-day audio attachment inline drawer state
  const [audioEditorSessionIdx, setAudioEditorSessionIdx] = useState(null);
  const [dayAudioLinkInput, setDayAudioLinkInput] = useState('');
  const [savingDayAudio, setSavingDayAudio] = useState(false);

  // Cross-device local IndexedDB asset verification & "Chọn lại file PDF/MP3 gốc" state
  const [localAssetsMap, setLocalAssetsMap] = useState({}); // { [roadmapId]: { hasPdfBlob, hasAllAudio, missingAudioCount } }
  const [relinkingRoadmapId, setRelinkingRoadmapId] = useState(null);
  const [relinkBusy, setRelinkBusy] = useState(false);
  // Firestore dayContents cloud sync state (extracts rawText + cached lessons for all days -> Firestore)
  const [cloudSyncingState, setCloudSyncingState] = useState(null); // { roadmapId, message, completed, total }

  // Public Sample Roadmaps & Community Posts (`community_posts`) state
  const [publicTemplates, setPublicTemplates] = useState([]);
  const [communityRoadmapPosts, setCommunityRoadmapPosts] = useState([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [publishingTemplateState, setPublishingTemplateState] = useState(null); // { roadmapId, message }
  const [unpublishingTemplateId, setUnpublishingTemplateId] = useState(null);
  const [showTemplateLibrary, setShowTemplateLibrary] = useState(false);
  const [shareModalTarget, setShareModalTarget] = useState(null); // { roadmap, existingPost, defaultTemplateChecked }
  const [shareSubmitting, setShareSubmitting] = useState(false);
  const [shareProgressMsg, setShareProgressMsg] = useState('');
  const [dismissedTemplateIds, setDismissedTemplateIds] = useState(() => getDismissedTemplateIds());
  const roadmapsRef = useRef(roadmaps);
  roadmapsRef.current = roadmaps;
  const dismissedTemplateIdsRef = useRef(dismissedTemplateIds);
  dismissedTemplateIdsRef.current = dismissedTemplateIds;

  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const relinkPdfInputRef = useRef(null);
  const relinkFolderInputRef = useRef(null);
  const bookAudioFileRef = useRef(null);
  const dayAudioFileRef = useRef(null);
  const inFlightDayGenRef = useRef(new Map()); // Dedupes Day 1 lazy pre-gen & click
  const todayStr = getTodayDateString();
  const createQuota = checkRoadmapCreateQuota(userAccess);
  const isTrialActive = Boolean(userAccess?.isTrialActive);
  const isSoftLocked = Boolean(userAccess?.isRoadmapSoftLocked);

  const getCreateBlockedMessage = (check) => {
    if (!check || check.allowed) return '';
    switch (check.reason) {
      case 'TRIAL_EXPIRED':
        return 'Gói Dùng thử 24h đã hết hạn. Bạn vẫn xem được lộ trình & bài tập đã tạo; hãy nâng cấp Pro hoặc Premium để tạo lộ trình sách mới!';
      case 'TRIAL_BOOK_LIMIT':
        return 'Gói Dùng thử 24h cho phép tạo 1 lộ trình sách mẫu. Nâng cấp Pro (12 cuốn/tháng) hoặc Premium (Không giới hạn) để tạo thêm!';
      case 'PRO_MONTHLY_BOOK_LIMIT':
        return `Bạn đã dùng hết ${check.limit || 12} lộ trình sách trong tháng này của gói Pro. Nâng cấp Premium để tạo không giới hạn!`;
      default:
        return 'Nâng cấp gói Pro hoặc Premium để tạo lộ trình học theo sách PDF!';
    }
  };

  // Ensure non-standard directory attributes are always attached cleanly across Chromium/WebKit/Firefox
  useEffect(() => {
    const input = folderInputRef.current;
    if (input) {
      input.setAttribute('webkitdirectory', '');
      input.setAttribute('directory', '');
    }
    const relinkFolder = relinkFolderInputRef.current;
    if (relinkFolder) {
      relinkFolder.setAttribute('webkitdirectory', '');
      relinkFolder.setAttribute('directory', '');
    }
  }, [subTab, draftPreview, relinkingRoadmapId, viewingTimelineId]);

  // Auto-restore in-progress Roadmap Day Lesson after F5 / page reload from IndexedDB (or Cloud cache)
  useEffect(() => {
    const pending = initialRoadmapSession.pendingLessonToRestore;
    if (!pending) {
      hasRestoredLessonRef.current = true;
      return undefined;
    }

    let cancelled = false;
    (async () => {
      try {
        const targetRoadmap = roadmaps.find((r) => r.id === pending.roadmapId);
        const targetSession = targetRoadmap?.sessions?.find(
          (s) => s.sessionIndex === pending.sessionIndex
        );
        if (!targetRoadmap || !targetSession) return;

        const rawCachedDoc = await getRoadmapDayExerciseFromDB(
          pending.roadmapId,
          pending.sessionIndex
        );
        let cachedDoc = rawCachedDoc ? normalizeStoredDocument(rawCachedDoc) : null;

        if (!cachedDoc && authUserId) {
          const cloudDoc = await loadRoadmapDayExerciseFromCloud(
            authUserId,
            pending.roadmapId,
            pending.sessionIndex
          );
          if (cloudDoc) {
            cachedDoc = cloudDoc;
            saveRoadmapDayExerciseToDB(pending.roadmapId, pending.sessionIndex, cloudDoc).catch(
              () => {}
            );
          }
        }
        if (!cachedDoc && targetRoadmap.sourceTemplateId) {
          const tplContent = await loadCommunityRoadmapDayContent(
            targetRoadmap.sourceTemplateId,
            pending.sessionIndex
          );
          if (tplContent?.generatedLesson) {
            cachedDoc = tplContent.generatedLesson;
            saveRoadmapDayExerciseToDB(pending.roadmapId, pending.sessionIndex, cachedDoc).catch(
              () => {}
            );
          }
        }

        if (!cancelled && cachedDoc) {
          const syncedDoc = syncCachedDocAudio(targetRoadmap, targetSession, cachedDoc);
          setViewingTimelineId(targetRoadmap.id);
          setActiveSessionContext({
            roadmapId: targetRoadmap.id,
            sessionIndex: targetSession.sessionIndex,
            documentRecord: syncedDoc,
          });
        }
      } catch {
        // ignore restore errors gracefully
      } finally {
        if (!cancelled) {
          hasRestoredLessonRef.current = true;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-persist active roadmap timeline & open day lesson into localStorage for F5 reload recovery
  useEffect(() => {
    const patch = {
      roadmapSubTab: subTab,
      activeRoadmapId: viewingTimelineId || null,
    };
    if (hasRestoredLessonRef.current) {
      patch.activeLessonId = activeSessionContext
        ? {
            roadmapId: activeSessionContext.roadmapId,
            sessionIndex: activeSessionContext.sessionIndex,
          }
        : null;
    }
    saveWorkspaceSession(patch);
  }, [subTab, viewingTimelineId, activeSessionContext]);

  // Reload roadmaps cleanly whenever Auth account switches / Firestore sync finishes / User signs out
  useEffect(() => {
    if (syncVersion === 0) return;
    const syncedList = readSafeRoadmaps();
    setRoadmaps(syncedList);
    setDismissedTemplateIds(getDismissedTemplateIds());
    setActiveMistakeReview(null);
    setRelinkingRoadmapId(null);

    const saved = loadWorkspaceSession();
    const keepRoadmapId =
      saved.activeRoadmapId && syncedList.some((rm) => rm.id === saved.activeRoadmapId)
        ? saved.activeRoadmapId
        : null;

    if (keepRoadmapId) {
      setViewingTimelineId(keepRoadmapId);
      // If activeLessonId also belongs to this synced account & isn't open yet, restore it from cache/cloud
      const savedLesson = saved.activeLessonId;
      if (
        savedLesson &&
        savedLesson.roadmapId === keepRoadmapId &&
        (!activeSessionContext ||
          activeSessionContext.roadmapId !== savedLesson.roadmapId ||
          activeSessionContext.sessionIndex !== savedLesson.sessionIndex)
      ) {
        const targetRoadmap = syncedList.find((r) => r.id === savedLesson.roadmapId);
        const targetSession = targetRoadmap?.sessions?.find(
          (s) => s.sessionIndex === savedLesson.sessionIndex
        );
        if (targetRoadmap && targetSession) {
          (async () => {
            try {
              const rawCached = await getRoadmapDayExerciseFromDB(
                savedLesson.roadmapId,
                savedLesson.sessionIndex
              );
              let cachedDoc = rawCached ? normalizeStoredDocument(rawCached) : null;
              if (!cachedDoc && authUserId) {
                cachedDoc = await loadRoadmapDayExerciseFromCloud(
                  authUserId,
                  savedLesson.roadmapId,
                  savedLesson.sessionIndex
                );
              }
              if (!cachedDoc && targetRoadmap.sourceTemplateId) {
                const tplContent = await loadCommunityRoadmapDayContent(
                  targetRoadmap.sourceTemplateId,
                  savedLesson.sessionIndex
                );
                if (tplContent?.generatedLesson) {
                  cachedDoc = tplContent.generatedLesson;
                }
              }
              if (cachedDoc) {
                setActiveSessionContext({
                  roadmapId: targetRoadmap.id,
                  sessionIndex: targetSession.sessionIndex,
                  documentRecord: syncCachedDocAudio(targetRoadmap, targetSession, cachedDoc),
                });
              }
            } catch {
              // ignore
            } finally {
              hasRestoredLessonRef.current = true;
            }
          })();
        }
      }
      return;
    }

    setViewingTimelineId(null);
    setActiveSessionContext(null);
    hasRestoredLessonRef.current = true;
    saveWorkspaceSession({ activeRoadmapId: null, activeLessonId: null });
    const hasInProgress = syncedList.some((rm) => !getRoadmapStats(rm).isFullyCompleted);
    if (hasInProgress) setSubTab('active');
    else if (syncedList.length > 0) setSubTab('completed');
    else setSubTab(createQuota.allowed ? 'create' : 'active');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncVersion]);

  // Auto-fetch Default Sample Roadmaps (`community_posts` where `isDefaultTemplate === true`) & clone missing non-dismissed templates
  const refreshPublicTemplates = useCallback(
    async ({ autoClone = true } = {}) => {
      setLoadingTemplates(true);
      try {
        const [allPosts, templates] = await Promise.all([
          fetchCommunityPosts(),
          fetchDefaultRoadmapTemplatesFromCommunity(),
        ]);
        setCommunityRoadmapPosts(allPosts.filter((p) => p.type === 'roadmap'));
        setPublicTemplates(templates);

        if (!autoClone || !isWorkspaceReady || templates.length === 0) {
          return templates;
        }

        const currentRoadmaps = roadmapsRef.current || [];
        const currentDismissed = getDismissedTemplateIds();
        setDismissedTemplateIds(currentDismissed);

        const newlyCloned = [];
        for (const tpl of templates) {
          if (shouldAutoCloneTemplate(tpl, [...currentRoadmaps, ...newlyCloned], currentDismissed)) {
            const cloned = buildClonedSampleRoadmap(tpl);
            if (cloned) newlyCloned.push(cloned);
          }
        }

        if (newlyCloned.length > 0) {
          const nextList = [...newlyCloned, ...currentRoadmaps];
          saveRoadmapSchedules(nextList);
          setRoadmaps(nextList);
          if (currentRoadmaps.length === 0) {
            setSubTab('active');
          }
          if (authUserId) {
            saveUserRoadmapsBatchToCloud(authUserId, newlyCloned).catch(() => {});
          }
        }

        return templates;
      } catch {
        return [];
      } finally {
        setLoadingTemplates(false);
      }
    },
    [authUserId, isWorkspaceReady]
  );

  useEffect(() => {
    if (!isTabActive || !isWorkspaceReady) return;
    refreshPublicTemplates({ autoClone: true });
  }, [isTabActive, isWorkspaceReady, syncVersion, authUserId, refreshPublicTemplates]);

  const getCommunityPostForRoadmap = useCallback(
    (roadmap) => {
      if (!roadmap?.id) return null;
      return (
        communityRoadmapPosts.find(
          (p) =>
            p.sourceRoadmapId === roadmap.id &&
            (!authUserId || p.authorUid === authUserId || isAdminUser)
        ) || null
      );
    },
    [communityRoadmapPosts, authUserId, isAdminUser]
  );

  const getPublishedTemplateForRoadmap = useCallback(
    (roadmap) => {
      if (!roadmap?.id) return null;
      const post = getCommunityPostForRoadmap(roadmap);
      if (post && post.isDefaultTemplate) return post;
      const expectedId = makeTemplateIdFromRoadmap(roadmap.id);
      return (
        publicTemplates.find(
          (tpl) => tpl.sourceRoadmapId === roadmap.id || tpl.templateId === expectedId
        ) || null
      );
    },
    [getCommunityPostForRoadmap, publicTemplates]
  );

  // Collect per-day rawText & cached lessons cleanly before sanitizing & publishing to `community_posts`
  const collectSanitizedDayContentsForRoadmap = async (roadmap, onStepMessage) => {
    const sessions = Array.isArray(roadmap?.sessions) ? roadmap.sessions : [];
    const pdfBlob = (await getRoadmapByIdFromDB(roadmap.id).catch(() => null))?.pdfBlob || null;
    const rawTextByDay = {};
    if (pdfBlob) {
      onStepMessage?.('Đang trích xuất văn bản các ngày từ PDF...');
      const { pdfDoc } = await loadPdfDocument(pdfBlob, roadmap.fileName);
      const { dayItems } = await extractAllRoadmapDaysRawText(
        pdfDoc,
        sessions,
        ({ completed, total }) => {
          onStepMessage?.(`Trích xuất văn bản (${completed}/${total})...`);
        }
      );
      dayItems.forEach((item) => {
        rawTextByDay[Number(item.dayNumber)] = item;
      });
    }

    const cloudDayMap = authUserId
      ? await loadAllUserRoadmapDayContentsFromCloud(authUserId, roadmap.id)
      : {};

    return Promise.all(
      sessions.map(async (s) => {
        const dayNum = Number(s.sessionIndex);
        const localItem = rawTextByDay[dayNum] || null;
        const cloudItem = cloudDayMap[dayNum] || null;
        const localCached = await getRoadmapDayExerciseFromDB(roadmap.id, dayNum).catch(() => null);
        const generatedLesson = localCached
          ? normalizeStoredDocument(localCached)
          : cloudItem?.generatedLesson || null;
        const rawText =
          localItem?.rawText ||
          cloudItem?.rawText ||
          generatedLesson?.sourcePreview?.text ||
          '';
        const answerKeyContext =
          cloudItem?.answerKeyContext || generatedLesson?.ragContext?.answerKeyContext || '';

        return {
          dayNumber: dayNum,
          startPage: Number(s.pdfStartPage ?? s.startPage) || 1,
          endPage: Number(s.pdfEndPage ?? s.endPage ?? s.startPage) || 1,
          unitTitle: s.unitTitle || '',
          rawText,
          answerKeyContext,
          generatedLesson,
        };
      })
    );
  };

  // Opens "Chia sẻ lên Cộng đồng" modal (or prompts sign-in if Guest)
  const handleOpenShareRoadmapModal = (roadmap, { defaultTemplateChecked = false } = {}) => {
    if (!authUserId) {
      onNotify?.('Vui lòng đăng nhập để chia sẻ lộ trình lên Thư viện Cộng đồng nhé!', 'info');
      onOpenAuth?.();
      return;
    }
    const existingPost = getCommunityPostForRoadmap(roadmap);
    setShareModalTarget({
      roadmap,
      existingPost,
      defaultTemplateChecked: Boolean(
        isAdminUser && (defaultTemplateChecked || existingPost?.isDefaultTemplate)
      ),
    });
  };

  // Submits sanitized roadmap to `community_posts`
  const handleSubmitShareRoadmap = async ({ title, description, tags, isDefaultTemplate }) => {
    if (!shareModalTarget?.roadmap) return;
    const { roadmap, existingPost } = shareModalTarget;
    setShareSubmitting(true);
    setShareProgressMsg('Đang thu thập & làm sạch dữ liệu lộ trình...');

    try {
      const dayContents = await collectSanitizedDayContentsForRoadmap(roadmap, setShareProgressMsg);

      // Smart visual image sharing: ensure every visual-dependent day has public compressed page images in `lesson_page_images`
      const pdfBlobForShare = (await getRoadmapByIdFromDB(roadmap.id).catch(() => null))?.pdfBlob || null;
      let loadedSharePdf = null;
      for (const dc of dayContents) {
        const lesson = dc?.generatedLesson;
        if (!lesson) continue;
        const existingRefs = lesson.sourcePreview?.cloudPageImages || [];
        if (existingRefs.length > 0) {
          await markLessonPageImagesPublic(existingRefs);
          continue;
        }
        const needsVisual = detectWorksheetRequiresVisualImages(lesson.worksheet, lesson.lessonType);
        if (!needsVisual) continue;

        let localImgs = Array.isArray(lesson.sourcePreview?.images) ? lesson.sourcePreview.images : [];
        let localPageNums = Array.isArray(lesson.sourcePreview?.pageNumbers)
          ? lesson.sourcePreview.pageNumbers
          : [];
        if (localImgs.length === 0 && pdfBlobForShare) {
          try {
            if (!loadedSharePdf) {
              loadedSharePdf = (await loadPdfDocument(pdfBlobForShare, roadmap.fileName)).pdfDoc;
            }
            const slice = await extractPdfPageRangeForExercise(
              loadedSharePdf,
              dc.startPage || 1,
              dc.endPage || dc.startPage || 1
            );
            localImgs = slice.images || [];
            localPageNums = slice.pageNumbers || [];
          } catch {
            // ignore PDF slice failure
          }
        }
        if (localImgs.length > 0) {
          setShareProgressMsg(`Đang nén & đồng bộ ảnh trang minh họa Ngày ${dc.dayNumber}...`);
          const compressedPages = await Promise.all(
            localImgs.map(async (imgUrl, idx) => ({
              pageNumber: localPageNums[idx] || (dc.startPage || 1) + idx,
              imageData: await compressImageDataUrlForCloud(imgUrl, { maxWidth: 1000, quality: 0.72 }),
            }))
          );
          const refs = await saveLessonPageImagesToCloud({
            lessonKey: `rm_${roadmap.id}_day_${dc.dayNumber}`,
            ownerUid: authUserId,
            pages: compressedPages,
            isPublic: true,
          });
          if (refs.length > 0) {
            lesson.sourcePreview = {
              ...(lesson.sourcePreview || { type: 'pdf', fileName: roadmap.fileName, images: [] }),
              cloudPageImages: refs,
              pageNumbers: refs.map((r) => r.pageNumber),
            };
            saveRoadmapDayExerciseToDB(roadmap.id, dc.dayNumber, lesson).catch(() => {});
          }
        }
      }

      setShareProgressMsg('Đang làm sạch tiến độ cá nhân & đăng lên Cộng đồng...');

      const published = await publishCommunityPost({
        postId: existingPost?.id || '',
        type: 'roadmap',
        title,
        description,
        tags,
        rawPayload: { roadmap, dayContents },
        authorUid: authUserId,
        authorName: authUserName,
        authorEmail: authUserEmail,
        isAdminUser,
        isDefaultTemplate: Boolean(isAdminUser && isDefaultTemplate),
        sourceRoadmapId: roadmap.id,
      });

      setCommunityRoadmapPosts((prev) => [published, ...prev.filter((p) => p.id !== published.id)]);
      if (published.isDefaultTemplate) {
        const asTpl = communityPostToRoadmapTemplate(published);
        if (asTpl) {
          setPublicTemplates((prev) => [asTpl, ...prev.filter((t) => t.templateId !== asTpl.templateId)]);
        }
      } else {
        setPublicTemplates((prev) => prev.filter((t) => t.templateId !== published.id));
      }

      onCommunityPostsChanged?.();
      setShareModalTarget(null);
      onNotify?.(
        published.isDefaultTemplate
          ? `Đã đăng & đặt "${published.title}" làm ⭐ Lộ trình mẫu mặc định (0% tiến độ cá nhân)!`
          : `Đã chia sẻ "${published.title}" lên Thư viện Cộng đồng (đã xóa sạch tiến độ cá nhân)! ✨`,
        'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể đăng lộ trình lên Thư viện Cộng đồng.', 'error');
    } finally {
      setShareSubmitting(false);
      setShareProgressMsg('');
    }
  };

  // Admin quick toggle: turn off `isDefaultTemplate` without deleting Admin's roadmap or users' clones
  const handleUnpublishTemplate = async (tpl) => {
    const postId = tpl?.id || tpl?.templateId;
    if (!isAdminUser || !postId) return;
    if (unpublishingTemplateId === postId) return;
    const confirmed = window.confirm(
      `Tắt trạng thái "Lộ trình mẫu mặc định" cho "${tpl.title}"?\n\n• Lộ trình gốc trên máy bạn vẫn giữ nguyên.\n• Các học viên đã nhận trước đó vẫn học bình thường.\n• Người dùng mới sẽ không tự động được nạp lộ trình này (vẫn có thể tự lưu từ tab Cộng đồng).`
    );
    if (!confirmed) return;

    setUnpublishingTemplateId(postId);
    try {
      await setCommunityPostDefaultTemplate(postId, false);
      setCommunityRoadmapPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, isDefaultTemplate: false } : p))
      );
      setPublicTemplates((prev) => prev.filter((t) => t.templateId !== postId));
      onCommunityPostsChanged?.();
      onNotify?.(`Đã tắt Lộ trình mẫu mặc định cho "${tpl.title}".`, 'info');
    } catch (err) {
      onNotify?.(err?.message || 'Không thể cập nhật trạng thái Lộ trình mẫu.', 'error');
    } finally {
      setUnpublishingTemplateId(null);
    }
  };

  // User (Guest or Signed-in): Manually add or re-add a Public Sample Roadmap from "Thư viện Lộ trình mẫu"
  const handleManualAddTemplate = async (tpl) => {
    if (!tpl?.templateId || !tpl?.data) return;

    // If user already has this roadmap (or Admin owns the original), jump straight to it!
    const existingMatch = roadmaps.find(
      (rm) =>
        (tpl.sourceRoadmapId && rm.id === tpl.sourceRoadmapId) ||
        rm.sourceTemplateId === tpl.templateId ||
        rm.templateId === tpl.templateId
    );
    if (existingMatch) {
      setShowTemplateLibrary(false);
      handleOpenTimelineForRoadmap(existingMatch);
      return;
    }

    // Remove from dismissedTemplateIds so user can re-add cleanly
    const nextDismissed = dismissedTemplateIds.filter((id) => id !== tpl.templateId);
    if (nextDismissed.length !== dismissedTemplateIds.length) {
      setDismissedTemplateIds(nextDismissed);
      saveDismissedTemplateIds(nextDismissed);
      if (authUserId) {
        saveDismissedTemplateIdsToCloud(authUserId, nextDismissed).catch(() => {});
      }
    }

    const cloned = buildClonedSampleRoadmap(tpl);
    if (!cloned) return;

    setRoadmaps((prev) => {
      const next = [cloned, ...prev];
      saveRoadmapSchedules(next);
      return next;
    });
    if (authUserId) {
      saveUserRoadmapToCloud(authUserId, cloned).catch(() => {});
    }

    setShowTemplateLibrary(false);
    setSubTab('active');
    onNotify?.(
      `Đã thêm Lộ trình mẫu "${cloned.title}" vào danh sách học của bạn (bắt đầu từ 0%)! ✨`,
      'success'
    );
  };

  // Sync any IndexedDB-only roadmaps ONLY in Guest mode (never leaks another user's IndexedDB books into signed-in account!)
  useEffect(() => {
    if (authUserId) return undefined;
    let mounted = true;
    (async () => {
      try {
        const dbRecords = await getAllRoadmapsFromDB();
        if (!mounted || !dbRecords.length) return;

        setRoadmaps((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const missing = dbRecords
            .filter((r) => !existingIds.has(r.id))
            .map(ensureValidRoadmapSchedule)
            .filter(Boolean);

          if (!missing.length) return prev;
          const merged = [...prev, ...missing].sort(
            (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
          saveRoadmapSchedules(merged);
          if (prev.length === 0) {
            const hasInProgress = merged.some((rm) => !getRoadmapStats(rm).isFullyCompleted);
            setSubTab(hasInProgress ? 'active' : 'completed');
          }
          return merged;
        });
      } catch {
        // IndexedDB unavailable in private mode; ignore gracefully
      }
    })();
    return () => {
      mounted = false;
    };
  }, [authUserId]);

  // Check whether each roadmap's heavy local PDF/MP3 files exist in this device's IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      const entries = await Promise.all(
        roadmaps.map(async (rm) => {
          const expectedIds = (rm.folderAudioLibrary || []).map((tr) => tr.audioId).filter(Boolean);
          const status = await checkLocalAssetsForRoadmap(rm.id, expectedIds);
          return [rm.id, status];
        })
      );
      if (mounted) {
        setLocalAssetsMap(Object.fromEntries(entries));
      }
    })();
    return () => {
      mounted = false;
    };
  }, [roadmaps]);

  // Re-link local PDF or full PDF+MP3 folder for a cloud-synced roadmap on a new device
  const handleRelinkLocalAssets = async (roadmap, fileList) => {
    const files = Array.from(fileList || []);
    if (!roadmap || files.length === 0) return;

    setRelinkBusy(true);
    try {
      const pdfs = files
        .filter(
          (f) => f.type === 'application/pdf' || (f.name || '').toLowerCase().endsWith('.pdf')
        )
        .sort((a, b) => (b.size || 0) - (a.size || 0));
      const audios = files.filter((f) => isSupportedAudioFile(f));

      if (pdfs.length === 0 && audios.length === 0) {
        onNotify?.('Không tìm thấy file PDF hoặc MP3/M4A/WAV hợp lệ để gắn lại!', 'error');
        return;
      }

      let relinkedPdf = false;
      if (pdfs.length > 0) {
        await relinkRoadmapPdfInDB(roadmap, pdfs[0]);
        relinkedPdf = true;
      }

      let relinkedAudioCount = 0;
      if (audios.length > 0 && Array.isArray(roadmap.folderAudioLibrary) && roadmap.folderAudioLibrary.length > 0) {
        const audioByLower = new Map(
          audios.map((f) => [String(f.name || '').trim().toLowerCase(), f])
        );
        const batchEntries = [];
        roadmap.folderAudioLibrary.forEach((entry) => {
          const key = String(entry.fileName || '').trim().toLowerCase();
          const noExt = key.replace(/\.[^.]+$/, '');
          const matchedFile =
            audioByLower.get(key) ||
            audios.find((f) =>
              String(f.name || '')
                .toLowerCase()
                .replace(/\.[^.]+$/, '') === noExt
            );
          if (matchedFile) {
            batchEntries.push({
              audioId: entry.audioId,
              file: matchedFile,
              fileName: entry.fileName,
            });
          }
        });
        if (batchEntries.length > 0) {
          await saveAudioFilesBatchToDB(batchEntries);
          relinkedAudioCount = batchEntries.length;
        }
      }

      // Refresh local asset status immediately
      const expectedIds = (roadmap.folderAudioLibrary || []).map((tr) => tr.audioId).filter(Boolean);
      const nextStatus = await checkLocalAssetsForRoadmap(roadmap.id, expectedIds);
      setLocalAssetsMap((prev) => ({ ...prev, [roadmap.id]: nextStatus }));
      setRelinkingRoadmapId(null);

      // Auto-sync extracted rawText to Firestore if user just relinked PDF on a signed-in device and cloud text isn't synced yet
      if (relinkedPdf && authUserId && !roadmap.cloudTextReady) {
        syncRoadmapDaysTextToCloud(roadmap, { silent: true }).catch(() => {});
      }

      if (relinkedPdf && relinkedAudioCount > 0) {
        onNotify?.(
          `✅ Đã gắn lại file PDF gốc & ${relinkedAudioCount} file MP3 vào máy này — giữ nguyên toàn bộ tiến độ học!`,
          'success'
        );
      } else if (relinkedPdf) {
        onNotify?.(
          `✅ Đã gắn lại file PDF gốc "${pdfs[0].name}" vào IndexedDB trên máy này!`,
          'success'
        );
      } else if (relinkedAudioCount > 0) {
        onNotify?.(
          `✅ Đã gắn lại ${relinkedAudioCount} file Audio MP3 vào IndexedDB trên máy này! 🎧`,
          'success'
        );
      } else {
        onNotify?.(
          'Các file MP3 bạn chọn chưa khớp tên với danh sách Audio của lộ trình này. Hãy chọn đúng thư mục sách gốc nhé!',
          'info'
        );
      }
    } catch (err) {
      onNotify?.(err?.message || 'Không thể gắn lại file PDF/MP3 gốc lúc này.', 'error');
    } finally {
      setRelinkBusy(false);
    }
  };

  // Persist schedule updates to localStorage automatically
  useEffect(() => {
    saveRoadmapSchedules(roadmaps);
  }, [roadmaps]);

  // Inform App.jsx when studying a day exercise or book mistake review so FloatingAssistant knows the active context
  useEffect(() => {
    onActiveRoadmapDocChange?.(
      activeSessionContext?.documentRecord || activeMistakeReview?.documentRecord || null
    );
    return () => onActiveRoadmapDocChange?.(null);
  }, [activeSessionContext, activeMistakeReview, onActiveRoadmapDocChange]);

  // Auto-scroll smoothly to Today's / Next mission session when opening Timeline via "▶️ Vào học tiếp"
  useEffect(() => {
    if (!viewingTimelineId || scrollTargetSessionIdx === null || activeSessionContext) return;
    const timer = window.setTimeout(() => {
      const targetEl = sessionNodeRefs.current[scrollTargetSessionIdx];
      if (targetEl && typeof targetEl.scrollIntoView === 'function') {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setScrollTargetSessionIdx(null);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [viewingTimelineId, scrollTargetSessionIdx, activeSessionContext]);

  // Partition roadmaps into In-Progress vs Completed (100%)
  const { activeRoadmaps, completedRoadmaps } = useMemo(() => {
    const active = [];
    const completed = [];
    for (const rm of roadmaps) {
      const stats = getRoadmapStats(rm);
      if (stats.isFullyCompleted) {
        completed.push(rm);
      } else {
        active.push(rm);
      }
    }
    return { activeRoadmaps: active, completedRoadmaps: completed };
  }, [roadmaps]);

  const viewingRoadmap = useMemo(
    () => roadmaps.find((r) => r.id === viewingTimelineId) || null,
    [roadmaps, viewingTimelineId]
  );

  // If currently viewing a deleted roadmap, return to list
  useEffect(() => {
    if (viewingTimelineId && !viewingRoadmap) {
      setViewingTimelineId(null);
    }
  }, [viewingTimelineId, viewingRoadmap]);

  const previewStudyDates = useMemo(
    () => generateStudyDates({ startDate, totalDays, studyWeekdays }),
    [startDate, totalDays, studyWeekdays]
  );

  const handleOpenTimelineForRoadmap = (roadmap) => {
    const mission = getTodayOrNextMission(roadmap, todayStr);
    setViewingTimelineId(roadmap.id);
    setAudioEditorSessionIdx(null);
    if (mission?.session?.sessionIndex) {
      setScrollTargetSessionIdx(mission.session.sessionIndex);
    }
  };

  const handleSelectPdfFile = async (file) => {
    if (!file) return;
    const isPdf =
      file.type === 'application/pdf' || (file.name || '').toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      onNotify?.('Vui lòng chọn đúng file sách định dạng PDF (.pdf) nhé!', 'error');
      return;
    }

    setReadingPdf(true);
    try {
      const info = await loadPdfDocument(file);
      let coverThumb = '';
      try {
        coverThumb = await renderPdfPageToImage(info.pdfDoc, 1, 0.32, 'image/jpeg', 0.72);
      } catch {
        coverThumb = '';
      }

      setSelectedFile(file);
      setPdfMeta({
        fileName: file.name,
        fileSize: file.size,
        numPages: info.numPages,
        coverThumb,
        pdfDoc: info.pdfDoc,
      });

      if (!bookTitle.trim()) {
        const inferred = file.name
          .replace(/\.pdf$/i, '')
          .replace(/[_-]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        setBookTitle(inferred);
      }

      const recommendedDays = suggestRecommendedTotalDays(info.numPages, studyWeekdays, 2);
      setTotalDays(recommendedDays);

      onNotify?.(
        `Đã đọc sách "${file.name}" (${info.numPages} trang · ${formatFileSize(file.size)}) — gợi ý ${recommendedDays} ngày (~1–2 trang/buổi)!`,
        'success'
      );
    } catch (err) {
      onNotify?.(err.message || 'Không thể đọc file PDF này.', 'error');
    } finally {
      setReadingPdf(false);
    }
  };

  // Folder Upload handler: scans entire book folder -> picks main PDF + all MP3/M4A/WAV audio files
  const handleSelectFolderFiles = async (fileList) => {
    const allFiles = Array.from(fileList || []);
    if (allFiles.length === 0) return;

    const pdfs = allFiles
      .filter(
        (f) => f.type === 'application/pdf' || (f.name || '').toLowerCase().endsWith('.pdf')
      )
      .sort((a, b) => (b.size || 0) - (a.size || 0)); // Largest PDF is usually the main book

    const audios = allFiles
      .filter((f) => isSupportedAudioFile(f))
      .sort((a, b) =>
        (a.name || '').localeCompare(b.name || '', undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      )
      .map((f) => ({
        file: f,
        fileName: f.name,
        relativePath: f.webkitRelativePath || f.name,
        fileSize: f.size || 0,
      }));

    if (pdfs.length === 0) {
      onNotify?.(
        'Không tìm thấy file sách PDF (.pdf) nào trong thư mục vừa chọn. Hãy chọn thư mục chứa file PDF sách nhé!',
        'error'
      );
      return;
    }

    const firstRel = allFiles[0]?.webkitRelativePath || '';
    const detectedFolder = firstRel.includes('/') ? firstRel.split('/')[0] : '';

    setFolderName(detectedFolder);
    setFolderPdfCandidates(pdfs);
    setFolderAudioFiles(audios);

    // Clear single manual audio if folder already provides full MP3 track set
    if (audios.length > 0) {
      setBookAudioFile(null);
      setBookAudioUrl('');
    }

    if (!bookTitle.trim() && detectedFolder) {
      setBookTitle(detectedFolder.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim());
    }

    await handleSelectPdfFile(pdfs[0]);

    onNotify?.(
      audios.length > 0
        ? `📂 Đã quét thư mục "${detectedFolder || pdfs[0].name}": tìm thấy ${pdfs.length} file PDF + ${audios.length} file Audio MP3 sẵn sàng cho AI tự ghép lịch! 🎧`
        : `📂 Đã nạp file PDF từ thư mục "${detectedFolder || pdfs[0].name}" (không thấy file Audio MP3 đi kèm).`,
      'success'
    );
  };

  const toggleWeekday = (dayId) => {
    setStudyWeekdays((prev) => {
      if (prev.includes(dayId)) {
        if (prev.length === 1) {
          onNotify?.('Cần chọn ít nhất 1 ngày học trong tuần nhé!', 'info');
          return prev;
        }
        return prev.filter((d) => d !== dayId);
      }
      return [...prev, dayId];
    });
  };

  // STEP 1A: "Phân tích sách" -> Read TOC + AI Unit Split -> Open Preview Table before saving
  const handleAnalyzeBookForPreview = async (e) => {
    e.preventDefault();

    const quotaCheck = checkRoadmapCreateQuota(userAccess);
    if (!quotaCheck.allowed) {
      const msg = getCreateBlockedMessage(quotaCheck);
      onNotify?.(msg, 'info');
      onOpenPricing?.(quotaCheck.reason === 'PRO_MONTHLY_BOOK_LIMIT' ? 'premium' : 'pro', msg);
      return;
    }

    if (!selectedFile || !pdfMeta) {
      onNotify?.('Bạn hãy tải lên file sách PDF trước khi phân tích sách nhé!', 'info');
      return;
    }
    if (!bookTitle.trim()) {
      onNotify?.('Vui lòng nhập tên lộ trình / cuốn sách!', 'info');
      return;
    }
    const parsedDays = Number(totalDays);
    if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 365) {
      onNotify?.('Tổng số ngày hoàn thành nên từ 1 đến 365 ngày nhé!', 'info');
      return;
    }
    if (bookAudioUrl.trim() && !parseAudioLink(bookAudioUrl.trim())) {
      onNotify?.(
        'Link Audio tổng chưa hợp lệ. Hãy dán link Google Drive / YouTube / MP3 hoặc bỏ trống nhé!',
        'error'
      );
      return;
    }

    const rawStudyDates = generateStudyDates({
      startDate,
      totalDays: parsedDays,
      studyWeekdays,
    });
    if (rawStudyDates.length === 0) {
      onNotify?.('Không có buổi học nào rơi vào các thứ đã chọn trong khoảng ngày này!', 'info');
      return;
    }

    // Trial 24h limits: max 20 pages / 25,000 chars / 3 sample study days
    const trialSampleMode = Boolean(quotaCheck.isTrialSample || isTrialActive);
    const effectiveTotalPages = trialSampleMode
      ? Math.min(pdfMeta.numPages, PLAN_CATALOG.trial.maxTrialPages)
      : pdfMeta.numPages;
    const studyDates = trialSampleMode
      ? rawStudyDates.slice(0, PLAN_CATALOG.trial.maxTrialDays)
      : rawStudyDates;

    try {
      setCreatingStep(
        trialSampleMode
          ? `Bước 1/2 (Dùng thử 24h): Đang đọc Mục lục & đo độ lệch số trang tối đa ${effectiveTotalPages} trang đầu...`
          : 'Bước 1/2: Đang đọc Mục lục, đo độ lệch trang PDF thực tế (pageOffset) & tiêu đề các trang sách...'
      );
      const pdfDoc = pdfMeta.pdfDoc || (await loadPdfDocument(selectedFile)).pdfDoc;
      const tocInfo = await extractPdfTocAndHeaders(pdfDoc);
      const detectedPageOffset = Number.isFinite(Number(tocInfo.pageOffset))
        ? Math.round(Number(tocInfo.pageOffset))
        : 0;

      const safeTocText = trialSampleMode
        ? String(tocInfo.tocText || '').slice(0, PLAN_CATALOG.trial.maxTrialChars)
        : tocInfo.tocText;
      const remainingChars = Math.max(
        0,
        PLAN_CATALOG.trial.maxTrialChars - String(safeTocText || '').length
      );
      const safePageHeadersText = trialSampleMode
        ? String(tocInfo.pageHeadersText || '').slice(0, remainingChars)
        : tocInfo.pageHeadersText;

      setCreatingStep(
        folderAudioFiles.length > 0
          ? `Bước 2/2: Trợ lý Mavis AI đang tách bài học${
              detectedPageOffset !== 0 ? ` (đã căn chỉnh lệch ${detectedPageOffset > 0 ? '+' : ''}${detectedPageOffset} trang)` : ''
            } & ghép ${folderAudioFiles.length} file MP3 vào đúng ngày Listening...`
          : `Bước 2/2: Trợ lý Mavis AI đang tách bài học kèm xác minh trang PDF vật lý${
              detectedPageOffset !== 0 ? ` (lệch ${detectedPageOffset > 0 ? '+' : ''}${detectedPageOffset} trang so với mục lục)` : ''
            }...`
      );
      let aiUnits = [];
      let detectedSubject = 'Tổng hợp';
      let usedAiSplit = false;

      try {
        const aiResult = await analyzeBookUnitsWithAI({
          apiKey,
          model,
          bookTitle: bookTitle.trim(),
          totalPages: effectiveTotalPages,
          tocText: safeTocText,
          pageHeadersText: safePageHeadersText,
          tocImages: tocInfo.tocImages,
          audioFileNames: folderAudioFiles.map((a) => a.fileName),
          targetSessions: studyDates.length,
          pageOffset: detectedPageOffset,
          pageOffsetSamples: tocInfo.pageOffsetSamples || [],
          pageTextMap: tocInfo.pageTextMap || null,
        });
        aiUnits = aiResult.units || [];
        detectedSubject = aiResult.subject || 'Tổng hợp';
        usedAiSplit = aiUnits.length > 0;
      } catch (aiErr) {
        console.warn('[StudyRoadmap] AI TOC split fallback to even split:', aiErr);
        onNotify?.(
          'Trợ lý Mavis AI tạm chia đều số trang do chưa đọc được mục lục qua AI — bạn có thể xem trước bảng lịch ngay bên dưới!',
          'info'
        );
      }

      const audioFileNames = folderAudioFiles.map((a) => a.fileName);
      const sessions = distributeUnitsAcrossDates(aiUnits, studyDates, effectiveTotalPages, {
        audioFileNames,
        maxPagesPerUnit: 2,
        pageOffset: detectedPageOffset,
      });
      const matchedListeningDays = sessions.filter(
        (s) => Array.isArray(s.matched_audio_files) && s.matched_audio_files.length > 0
      ).length;

      setDraftPreview({
        title: bookTitle.trim(),
        subject: detectedSubject,
        startDate,
        totalDays: trialSampleMode ? Math.min(parsedDays, PLAN_CATALOG.trial.maxTrialDays) : parsedDays,
        studyWeekdays: [...studyWeekdays],
        usedAiSplit,
        isTrialSample: trialSampleMode,
        effectivePages: effectiveTotalPages,
        pageOffset: detectedPageOffset,
        folderAudioCount: folderAudioFiles.length,
        audioFileNames,
        rawAiUnits: aiUnits,
        matchedListeningDays,
        sessions,
      });

      onNotify?.(
        trialSampleMode
          ? `Gói Dùng thử 24h: Đã lập lộ trình mẫu ${sessions.length} ngày đầu (trong phạm vi ${effectiveTotalPages} trang đầu)! Xem trước rồi bấm Xác nhận nhé ✨`
          : folderAudioFiles.length > 0
            ? `Đã phân tích xong ${sessions.length} ngày học & AI tự ghép file MP3 vào ${matchedListeningDays} buổi Listening! Xem trước rồi bấm Xác nhận nhé 🎧✨`
            : `Đã phân tích xong ${sessions.length} ngày học! Hãy xem trước lịch chia và bấm "Xác nhận & Bắt đầu học" nhé ✨`,
        'success'
      );
    } catch (err) {
      onNotify?.(err.message || 'Không thể phân tích cuốn sách lúc này.', 'error');
    } finally {
      setCreatingStep('');
    }
  };

  // STEP 1B: "Xác nhận & Bắt đầu học" -> Persist PDF + optional Book Audio to IndexedDB & open Timeline immediately
  const handleConfirmDraftRoadmap = async () => {
    if (!draftPreview || !selectedFile || !pdfMeta) return;
    setConfirmingRoadmap(true);

    try {
      const roadmapId = `roadmap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();

      // 1. Save all folder MP3/M4A/WAV files into IndexedDB (with original fileName for auto-matching)
      let folderAudioLibrary = [];
      if (folderAudioFiles.length > 0) {
        const batchEntries = folderAudioFiles.map((item, idx) => ({
          audioId: `rm_${roadmapId}_track_${idx}`,
          file: item.file,
          fileName: item.fileName,
        }));
        const savedTracks = await saveAudioFilesBatchToDB(batchEntries);
        folderAudioLibrary = savedTracks.map((tr) => ({
          audioId: tr.audioId,
          fileName: tr.fileName,
          fileSize: tr.fileSize,
        }));
      }

      // 2. Save optional single book-level Audio (when user picked a single MP3 instead of a folder)
      let defaultAudioAttachment = null;
      if (folderAudioLibrary.length === 0) {
        if (bookAudioFile) {
          const audioId = `rm_book_audio_${roadmapId}`;
          const savedAudio = await saveAudioFileToDB(audioId, bookAudioFile, bookAudioFile.name);
          defaultAudioAttachment = {
            kind: 'idb',
            sourceType: 'local',
            audioId: savedAudio.audioId,
            fileName: savedAudio.fileName,
            fileSize: savedAudio.fileSize,
          };
        } else if (bookAudioUrl.trim()) {
          defaultAudioAttachment = parseAudioLink(bookAudioUrl.trim());
        }
      }

      const arrayBuffer = await selectedFile.arrayBuffer();
      const pdfBlob = new Blob([arrayBuffer], { type: 'application/pdf' });

      const scheduleRecord = {
        id: roadmapId,
        title: draftPreview.title,
        subject: draftPreview.subject,
        startDate: draftPreview.startDate,
        totalDays: draftPreview.totalDays,
        studyWeekdays: draftPreview.studyWeekdays,
        fileName: pdfMeta.fileName,
        fileSize: pdfMeta.fileSize,
        totalPages: pdfMeta.numPages,
        pageOffset: Number.isFinite(Number(draftPreview.pageOffset))
          ? Math.round(Number(draftPreview.pageOffset))
          : 0,
        coverThumb: pdfMeta.coverThumb || '',
        defaultAudioAttachment,
        folderAudioLibrary,
        aiSplit: draftPreview.usedAiSplit,
        sessions: draftPreview.sessions,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await saveRoadmapToDB({
        ...scheduleRecord,
        pdfBlob,
      });
      if (authUserId) {
        saveUserRoadmapToCloud(authUserId, scheduleRecord).catch(() => {});
      }

      setRoadmaps((prev) => [scheduleRecord, ...prev]);

      // Reset create form & preview
      setDraftPreview(null);
      setBookTitle('');
      setStartDate(getTodayDateString());
      setTotalDays(30);
      setStudyWeekdays([1, 2, 3, 4, 5]);
      setSelectedFile(null);
      setPdfMeta(null);
      setFolderName('');
      setFolderPdfCandidates([]);
      setFolderAudioFiles([]);
      setBookAudioFile(null);
      setBookAudioUrl('');

      // Record roadmap book creation usage (Trial 1 book / Pro 12 books/month)
      onRoadmapBookCreated?.({ isTrialMode: Boolean(draftPreview.isTrialSample || isTrialActive) });

      // Automatically switch to active tab & open the Timeline immediately!
      setSubTab('active');
      handleOpenTimelineForRoadmap(scheduleRecord);

      onNotify?.(
        folderAudioLibrary.length > 0
          ? `Đã lưu lộ trình "${scheduleRecord.title}" cùng ${folderAudioLibrary.length} file MP3! Đang đồng bộ nội dung chữ các ngày lên mây & dựng sẵn Ngày 1 🚀🎧`
          : `Đã lưu lộ trình "${scheduleRecord.title}"! Đang đồng bộ nội dung chữ các ngày lên mây & dựng sẵn Ngày 1 🚀`,
        'success'
      );

      // Automatically extract & push rawText of ALL study days to Firestore `dayContents/{dayNumber}`
      // so the learner can open & generate exercises for EVERY day on mobile without the original PDF!
      if (authUserId) {
        syncRoadmapDaysTextToCloud(scheduleRecord, {
          pdfBlobOverride: pdfBlob,
          silent: true,
        }).catch(() => {});
      }

      // Lazy Generation Strategy: Pre-generate ONLY Day 1 right after creation; Days 2+ remain strictly on-demand!
      const dayOneSession = scheduleRecord.sessions?.[0];
      if (dayOneSession && isAiReady && checkAiQuota(userAccess).allowed) {
        generateAndCacheRoadmapDay(scheduleRecord, dayOneSession, { silent: true }).catch(() => {});
      }
    } catch (err) {
      onNotify?.(err.message || 'Không thể lưu lộ trình lúc này.', 'error');
    } finally {
      setConfirmingRoadmap(false);
    }
  };

  // COMPLETED ACTION 1: "🔁 Học lại từ đầu" with a fresh start date (no PDF re-upload needed!)
  const handleConfirmRestartRoadmap = async (roadmap) => {
    const chosenStart = restartDateInput || getTodayDateString();
    const resetSessions = rescheduleSessionsFromStartDate(
      roadmap.sessions,
      chosenStart,
      roadmap.studyWeekdays
    );
    const updatedRoadmap = {
      ...roadmap,
      startDate: chosenStart,
      sessions: resetSessions,
      updatedAt: new Date().toISOString(),
    };

    setRoadmaps((prev) => prev.map((r) => (r.id === roadmap.id ? updatedRoadmap : r)));
    updateRoadmapInDB(roadmap.id, {
      startDate: chosenStart,
      sessions: resetSessions,
    }).catch(() => {});
    if (authUserId) {
      saveUserRoadmapToCloud(authUserId, updatedRoadmap).catch(() => {});
    }

    // Reset answers/grades on cached day exercises in IndexedDB while preserving the parsed worksheet JSON
    await Promise.all(
      resetSessions.map(async (s) => {
        try {
          const cached = await getRoadmapDayExerciseFromDB(roadmap.id, s.sessionIndex);
          if (cached) {
            await saveRoadmapDayExerciseToDB(roadmap.id, s.sessionIndex, {
              ...cached,
              userAnswers: {},
              hintLevels: {},
              assistedItems: {},
              gradedResult: null,
              updatedAt: new Date().toISOString(),
            });
          }
        } catch {
          // ignore
        }
      })
    );

    setRestartingRoadmapId(null);
    setSubTab('active');
    handleOpenTimelineForRoadmap(updatedRoadmap);
    onNotify?.(
      `Đã đặt lại lộ trình "${roadmap.title}" bắt đầu từ ${formatDateVi(chosenStart)} — sẵn sàng chinh phục vòng mới! 🔁`,
      'success'
    );
  };

  // COMPLETED ACTION 2: "🎯 Ôn lại câu từng sai trong sách này" -> Build combined interactive exercise
  const getBookMistakes = (roadmapId) =>
    (mistakes || []).filter(
      (m) => typeof m.documentId === 'string' && m.documentId.startsWith(`rm_${roadmapId}_day_`)
    );

  const handleOpenBookMistakeReview = (roadmap) => {
    const bookErrors = getBookMistakes(roadmap.id);
    if (bookErrors.length === 0) {
      onNotify?.(
        `🎉 Quá đỉnh! Bạn không có câu nào từng làm sai trong cuốn "${roadmap.title}"!`,
        'success'
      );
      return;
    }

    const mcMistakes = bookErrors.filter((m) => Array.isArray(m.options) && m.options.length >= 2);
    const openMistakes = bookErrors.filter(
      (m) => !Array.isArray(m.options) || m.options.length < 2
    );

    const sections = [];
    const mistakeIdsMap = {};

    if (mcMistakes.length > 0) {
      sections.push({
        section_id: 'sec_review_mc',
        instruction:
          'Phần trắc nghiệm: Chinh phục lại các câu trắc nghiệm bạn từng chọn nhầm trong cuốn sách này.',
        exercise_type: 'multiple_choice',
        passage_or_content: '',
        passage_translation_vi: '',
        items: mcMistakes.map((m, idx) => {
          const itemId = `rev_mc_${idx + 1}`;
          mistakeIdsMap[itemId] = m.id;
          return {
            item_id: itemId,
            question_text: m.questionText,
            options: m.options,
            correct_answer: m.correctAnswer,
            acceptable_variants: m.acceptableVariants || [],
            hints:
              m.hints?.length >= 2
                ? m.hints
                : [
                    'Đọc kỹ lại từ khóa chính và ngữ cảnh câu hỏi.',
                    `Đáp án bắt đầu bằng "${(m.correctAnswer || '')[0] || ''}...".`,
                  ],
            explanation_vi: m.explanationVi || `Đáp án đúng là "${m.correctAnswer}".`,
            context_en: `${m.questionText} → **${m.correctAnswer}**`,
            context_vi: '',
            analysis: m.explanationVi || `Đáp án chuẩn của câu này là **${m.correctAnswer}**.`,
          };
        }),
      });
    }

    if (openMistakes.length > 0) {
      sections.push({
        section_id: 'sec_review_open',
        instruction:
          'Phần điền từ / trả lời ngắn: Nhập lại đáp án đúng cho những câu bạn từng làm sai trong sách.',
        exercise_type: 'short_answer',
        passage_or_content: '',
        passage_translation_vi: '',
        items: openMistakes.map((m, idx) => {
          const itemId = `rev_open_${idx + 1}`;
          mistakeIdsMap[itemId] = m.id;
          return {
            item_id: itemId,
            question_text: m.questionText,
            options: [],
            correct_answer: m.correctAnswer,
            acceptable_variants: m.acceptableVariants || [],
            hints:
              m.hints?.length >= 2
                ? m.hints
                : [
                    'Nhớ lại loại từ hoặc thì cần dùng cho chỗ trống này.',
                    `Đáp án gồm ${(m.correctAnswer || '').split(/\s+/).length} từ, bắt đầu bằng "${(m.correctAnswer || '')[0] || ''}...".`,
                  ],
            explanation_vi: m.explanationVi || `Đáp án đúng là "${m.correctAnswer}".`,
            context_en: `${m.questionText} → **${m.correctAnswer}**`,
            context_vi: '',
            analysis: m.explanationVi || `Đáp án chuẩn của câu này là **${m.correctAnswer}**.`,
          };
        }),
      });
    }

    const reviewDoc = {
      id: `review_book_${roadmap.id}_${Date.now()}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ragVerified: true,
      audioAttachment: roadmap.defaultAudioAttachment || null,
      sourcePreview: null,
      worksheet: {
        title: `Ôn tập lỗi sai: ${roadmap.title}`,
        subject: roadmap.subject || 'Tổng hợp',
        reading_passage_text: '',
        word_bank: [],
        key_vocabulary: [],
        sections,
      },
      userAnswers: {},
      hintLevels: {},
      assistedItems: {},
      gradedResult: null,
    };

    setActiveMistakeReview({
      roadmapId: roadmap.id,
      roadmapTitle: roadmap.title,
      mistakeIdsMap,
      documentRecord: reviewDoc,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePostponeSchedule = (roadmap) => {
    if (!roadmap) return;
    const uncompleted = (roadmap.sessions || []).filter((s) => !s.completed);
    if (uncompleted.length === 0) {
      onNotify?.('Bạn đã hoàn thành hết tất cả các buổi học rồi! 🎉', 'success');
      return;
    }

    const shiftedSessions = shiftUncompletedSessionsByOneSlot(
      roadmap.sessions,
      roadmap.studyWeekdays
    );

    const updatedRoadmap = {
      ...roadmap,
      sessions: shiftedSessions,
      updatedAt: new Date().toISOString(),
    };
    setRoadmaps((prev) => prev.map((r) => (r.id === roadmap.id ? updatedRoadmap : r)));
    updateRoadmapInDB(roadmap.id, { sessions: shiftedSessions }).catch(() => {});
    if (authUserId) {
      saveUserRoadmapToCloud(authUserId, updatedRoadmap).catch(() => {});
    }
    onNotify?.(
      `Đã dời lịch "${roadmap.title}" lùi thêm 1 buổi học theo đúng thứ trong tuần! 📅`,
      'success'
    );
  };

  const handleToggleSessionComplete = (roadmapId, sessionIndex) => {
    let justFinishedRoadmapTitle = '';
    let markedCompletedNow = false;
    setRoadmaps((prev) =>
      prev.map((r) => {
        if (r.id !== roadmapId) return r;
        const wasDone = getRoadmapStats(r).isFullyCompleted;
        const nextSessions = (r.sessions || []).map((s) => {
          if (s.sessionIndex !== sessionIndex) return s;
          if (!s.completed) markedCompletedNow = true;
          return { ...s, completed: !s.completed };
        });
        const updated = { ...r, sessions: nextSessions, updatedAt: new Date().toISOString() };
        if (!wasDone && getRoadmapStats(updated).isFullyCompleted) {
          justFinishedRoadmapTitle = r.title;
        }
        updateRoadmapInDB(roadmapId, { sessions: nextSessions }).catch(() => {});
        if (authUserId) {
          saveUserRoadmapToCloud(authUserId, updated).catch(() => {});
        }
        return updated;
      })
    );

    if (markedCompletedNow) {
      if (justFinishedRoadmapTitle) {
        playCelebration();
      } else {
        playSuccess();
      }
      onRoadmapCompletedToday?.();
    }

    if (justFinishedRoadmapTitle) {
      onNotify?.(
        `Chúc mừng! Bạn đã hoàn thành 100% lộ trình "${justFinishedRoadmapTitle}" — đã chuyển vào mục Lộ trình đã xong! 🏆`,
        'success'
      );
    }
  };

  const handleOpenStoredPdf = async (roadmap) => {
    try {
      const dbRecord = await getRoadmapByIdFromDB(roadmap.id);
      if (!dbRecord?.pdfBlob) {
        onNotify?.('Không tìm thấy file PDF gốc trong IndexedDB.', 'error');
        return;
      }
      const blobUrl = URL.createObjectURL(dbRecord.pdfBlob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      onNotify?.(err.message || 'Không thể mở file PDF gốc.', 'error');
    }
  };

  const handleDeleteRoadmap = async (roadmap) => {
    try {
      await deleteRoadmapFromDB(roadmap.id);
      if (authUserId) {
        deleteUserRoadmapFromCloud(authUserId, roadmap.id).catch(() => {});
      }
      const audioIdsToClean = [];
      if (roadmap.defaultAudioAttachment?.kind === 'idb' && roadmap.defaultAudioAttachment.audioId) {
        audioIdsToClean.push(roadmap.defaultAudioAttachment.audioId);
      }
      (roadmap.folderAudioLibrary || []).forEach((tr) => {
        if (tr?.audioId) audioIdsToClean.push(tr.audioId);
      });
      (roadmap.sessions || []).forEach((s) => {
        if (s?.audioAttachment?.kind === 'idb' && s.audioAttachment.audioId) {
          audioIdsToClean.push(s.audioAttachment.audioId);
        }
      });
      if (audioIdsToClean.length > 0) {
        deleteAudioFilesBatchFromDB(audioIdsToClean).catch(() => {});
      }
      setRoadmaps((prev) => prev.filter((r) => r.id !== roadmap.id));
      if (viewingTimelineId === roadmap.id) setViewingTimelineId(null);
      if (activeSessionContext?.roadmapId === roadmap.id) setActiveSessionContext(null);
      if (activeMistakeReview?.roadmapId === roadmap.id) setActiveMistakeReview(null);

      // If this was a cloned Public Sample Roadmap, remember its templateId in `dismissedTemplateIds`
      // so F5 / re-login NEVER auto-adds it back (user can always re-add manually from "Thư viện Lộ trình mẫu")
      const dismissedTplId =
        roadmap.isSampleTemplate || roadmap.sourceTemplateId
          ? String(roadmap.sourceTemplateId || roadmap.templateId || '').trim()
          : '';
      if (dismissedTplId) {
        const nextDismissed = Array.from(new Set([...dismissedTemplateIdsRef.current, dismissedTplId]));
        setDismissedTemplateIds(nextDismissed);
        saveDismissedTemplateIds(nextDismissed);
        if (authUserId) {
          saveDismissedTemplateIdsToCloud(authUserId, nextDismissed).catch(() => {});
        }
        onNotify?.(
          `Đã xóa lộ trình mẫu "${roadmap.title}". Bạn có thể thêm lại bất kỳ lúc nào trong "Thư viện Lộ trình mẫu".`,
          'info'
        );
      } else {
        onNotify?.(`Đã xóa lộ trình "${roadmap.title}" khỏi máy.`, 'info');
      }
    } catch (err) {
      onNotify?.(err.message || 'Không thể xóa lộ trình.', 'error');
    }
  };

  // Per-day audio attachment helper
  const updateDaySessionAudio = async (roadmapId, sessionIndex, nextAudio) => {
    const targetRoadmap = roadmaps.find((r) => r.id === roadmapId);
    const targetSession = targetRoadmap?.sessions?.find((s) => s.sessionIndex === sessionIndex);
    const prevAudio = targetSession?.audioAttachment;
    if (
      prevAudio?.kind === 'idb' &&
      prevAudio.audioId &&
      prevAudio.audioId !== nextAudio?.audioId
    ) {
      deleteAudioFileFromDB(prevAudio.audioId).catch(() => {});
    }

    setRoadmaps((prev) =>
      prev.map((r) => {
        if (r.id !== roadmapId) return r;
        const nextSessions = (r.sessions || []).map((s) =>
          s.sessionIndex === sessionIndex ? { ...s, audioAttachment: nextAudio || null } : s
        );
        updateRoadmapInDB(roadmapId, { sessions: nextSessions }).catch(() => {});
        return { ...r, sessions: nextSessions, updatedAt: new Date().toISOString() };
      })
    );

    try {
      const cached = await getRoadmapDayExerciseFromDB(roadmapId, sessionIndex);
      if (cached) {
        await saveRoadmapDayExerciseToDB(roadmapId, sessionIndex, {
          ...cached,
          audioAttachment: nextAudio || null,
          updatedAt: new Date().toISOString(),
        });
      }
    } catch {
      // ignore if not cached yet
    }
  };

  const handleUploadDayAudioFile = async (roadmapId, sessionIndex, file) => {
    if (!file) return;
    if (!isSupportedAudioFile(file)) {
      onNotify?.('Vui lòng chọn file âm thanh định dạng MP3, M4A hoặc WAV nhé!', 'error');
      return;
    }
    setSavingDayAudio(true);
    try {
      const audioId = `rm_audio_${roadmapId}_d${sessionIndex}_${Date.now()}`;
      const saved = await saveAudioFileToDB(audioId, file, file.name);
      await updateDaySessionAudio(roadmapId, sessionIndex, {
        kind: 'idb',
        sourceType: 'local',
        audioId: saved.audioId,
        fileName: saved.fileName,
        fileSize: saved.fileSize,
      });
      setAudioEditorSessionIdx(null);
      onNotify?.(
        `Đã gắn file nghe "${saved.fileName}" (${formatFileSize(saved.fileSize)}) cho Ngày ${sessionIndex}! 🎧`,
        'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể lưu file âm thanh vào IndexedDB.', 'error');
    } finally {
      setSavingDayAudio(false);
    }
  };

  const handleSaveDayAudioLink = async (roadmapId, sessionIndex) => {
    const parsed = parseAudioLink(dayAudioLinkInput);
    if (!parsed) {
      onNotify?.('Link chưa hợp lệ. Hãy dán link Google Drive, YouTube hoặc link MP3 nhé!', 'error');
      return;
    }
    await updateDaySessionAudio(roadmapId, sessionIndex, parsed);
    setDayAudioLinkInput('');
    setAudioEditorSessionIdx(null);
    onNotify?.(
      parsed.sourceType === 'gdrive'
        ? `Đã gắn & tự chuyển link Google Drive cho Ngày ${sessionIndex}! 🎧`
        : `Đã gắn link nghe cho Ngày ${sessionIndex}! 🎧`,
      'success'
    );
  };

  // Syncs rawText (extracted from local IndexedDB PDF) + any already-generated lessons of EVERY day
  // to Firestore `users/{uid}/roadmaps/{roadmapId}/dayContents/{dayNumber}` so mobile devices work without the PDF!
  const syncRoadmapDaysTextToCloud = async (
    roadmap,
    { pdfBlobOverride = null, silent = false } = {}
  ) => {
    if (!roadmap?.id) return false;
    if (!authUserId) {
      if (!silent) {
        onNotify?.('Vui lòng đăng nhập tài khoản trước khi đồng bộ bài học lên mây nhé!', 'info');
      }
      return false;
    }
    if (cloudSyncingState?.roadmapId === roadmap.id) return false;

    const sessions = Array.isArray(roadmap.sessions) ? roadmap.sessions : [];
    if (sessions.length === 0) return false;

    setCloudSyncingState({
      roadmapId: roadmap.id,
      message: 'Đang đọc file PDF...',
      completed: 0,
      total: sessions.length,
    });

    try {
      const pdfBlob =
        pdfBlobOverride || (await getRoadmapByIdFromDB(roadmap.id).catch(() => null))?.pdfBlob;
      if (!pdfBlob) {
        if (!silent) {
          onNotify?.(
            'Thiết bị này chưa có file PDF gốc trong bộ nhớ. Hãy bấm nút này trên máy tính đã tải sách lên nhé!',
            'info'
          );
        }
        return false;
      }

      const { pdfDoc } = await loadPdfDocument(pdfBlob, roadmap.fileName);
      const { dayItems, nonEmptyDaysCount, totalDaysCount } = await extractAllRoadmapDaysRawText(
        pdfDoc,
        sessions,
        ({ completed, total }) => {
          setCloudSyncingState({
            roadmapId: roadmap.id,
            message: `Trích xuất trang (${completed}/${total})...`,
            completed,
            total,
          });
        }
      );

      // Also bundle any locally cached AI exercises (`generatedLesson`) for each day
      let cachedLessonsCount = 0;
      const enrichedItems = await Promise.all(
        dayItems.map(async (item) => {
          try {
            const localDoc = await getRoadmapDayExerciseFromDB(roadmap.id, item.dayNumber);
            if (localDoc) {
              cachedLessonsCount += 1;
              return { ...item, generatedLesson: localDoc };
            }
          } catch {
            // ignore per-day IDB error
          }
          return item;
        })
      );

      setCloudSyncingState({
        roadmapId: roadmap.id,
        message: `Đang đẩy lên mây (0/${enrichedItems.length})...`,
        completed: 0,
        total: enrichedItems.length,
      });

      const { syncedCount } = await saveRoadmapDayContentsBatchToCloud(
        authUserId,
        roadmap.id,
        enrichedItems,
        ({ completed, total }) => {
          setCloudSyncingState({
            roadmapId: roadmap.id,
            message: `Đang đẩy lên mây (${completed}/${total})...`,
            completed,
            total,
          });
        }
      );

      const nowIso = new Date().toISOString();
      const cloudMetaPatch = {
        cloudTextReady: nonEmptyDaysCount > 0 || cachedLessonsCount > 0,
        cloudSyncedDaysCount: Math.max(nonEmptyDaysCount, cachedLessonsCount),
        cloudSyncedAt: nowIso,
        updatedAt: nowIso,
      };

      setRoadmaps((prev) =>
        prev.map((r) => {
          if (r.id !== roadmap.id) return r;
          const updated = { ...r, ...cloudMetaPatch };
          updateRoadmapInDB(roadmap.id, cloudMetaPatch).catch(() => {});
          saveUserRoadmapToCloud(authUserId, updated).catch(() => {});
          return updated;
        })
      );

      if (!silent) {
        if (nonEmptyDaysCount === 0 && cachedLessonsCount === 0) {
          onNotify?.(
            `File PDF "${roadmap.fileName}" là bản scan ảnh (không có lớp chữ văn bản). Bạn hãy mở trước bài tập trên máy tính để đồng bộ bài tập đã tạo lên mây nhé!`,
            'info'
          );
        } else {
          playSuccess();
          onNotify?.(
            `☁️ Đã đồng bộ ${syncedCount}/${totalDaysCount} ngày học${
              cachedLessonsCount > 0 ? ` (kèm ${cachedLessonsCount} bài tập AI đã tạo)` : ''
            } lên Firestore! Giờ bạn có thể mở học mọi ngày trên điện thoại.`,
            'success'
          );
        }
      } else if (nonEmptyDaysCount > 0) {
        onNotify?.(
          `☁️ Đã đồng bộ sẵn nội dung chữ ${nonEmptyDaysCount}/${totalDaysCount} ngày lên mây — đăng nhập trên điện thoại là học được mọi ngày!`,
          'success'
        );
      }

      return true;
    } catch (err) {
      if (!silent) {
        onNotify?.(
          err?.message || 'Chưa thể đồng bộ nội dung lộ trình lên mây lúc này. Bạn thử lại nhé!',
          'error'
        );
      }
      return false;
    } finally {
      setCloudSyncingState((prev) => (prev?.roadmapId === roadmap.id ? null : prev));
    }
  };

  // Shared deduplicated Lazy Day Generator (used both for Day 1 pre-gen and on-demand Day N opening)
  // Works BOTH with local PDF in IndexedDB AND on mobile devices without PDF via Firestore `dayContents/{dayNumber}.rawText`!
  const generateAndCacheRoadmapDay = async (
    roadmap,
    session,
    { silent = false, cloudDayContent = null, fallbackText = '' } = {}
  ) => {
    const dedupeKey = `${roadmap.id}_day_${session.sessionIndex}`;
    if (inFlightDayGenRef.current.has(dedupeKey)) {
      return inFlightDayGenRef.current.get(dedupeKey);
    }

    const effectiveAudio = resolveSessionAudioAttachment(roadmap, session);
    const pdfStart = Math.max(1, Number(session.pdfStartPage ?? session.startPage) || 1);
    const pdfEnd = Math.max(pdfStart, Number(session.pdfEndPage ?? session.endPage) || pdfStart);
    const bookStart = session.bookStartPage ?? null;
    const bookEnd = session.bookEndPage ?? null;
    const isListeningSession = isListeningLessonTitle(
      session.unitTitle,
      session.summary,
      session.lessonType
    );

    const run = (async () => {
      if (!silent) {
        setLoadingSessionMessage(
          `Đang chuẩn bị nội dung Ngày ${session.sessionIndex} (PDF tr. ${pdfStart}–${pdfEnd})...`
        );
      }
      const dbRecord = await getRoadmapByIdFromDB(roadmap.id).catch(() => null);
      let extracted = null;
      let ragContext = null;
      let safeDayText = '';
      let isCloudTextOnly = false;

      if (dbRecord?.pdfBlob) {
        if (!silent) {
          setLoadingSessionMessage(
            `Đang lấy sách từ IndexedDB và cắt PDF tr. ${pdfStart}–${pdfEnd}...`
          );
        }
        const { pdfDoc } = await loadPdfDocument(dbRecord.pdfBlob, roadmap.fileName);
        const dayPages = [];
        for (let p = pdfStart; p <= pdfEnd; p++) dayPages.push(p);

        const [pdfExtracted, pdfRagContext] = await Promise.all([
          extractPdfPageRangeForExercise(pdfDoc, pdfStart, pdfEnd),
          extractFullPdfRagContext(pdfDoc, dayPages),
        ]);

        extracted = pdfExtracted;
        // STRICT PAGE ISOLATION: only pass Answer Key context into RAG (NEVER feed unrelated earlier Introduction/TOC pages!)
        ragContext = pdfRagContext
          ? {
              totalPdfPages: pdfRagContext.totalPdfPages || roadmap.totalPages || null,
              detectedAnswerKeyPages: pdfRagContext.detectedAnswerKeyPages || [],
              passageContext: '',
              answerKeyContext: pdfRagContext.answerKeyContext || '',
              fullText: '',
            }
          : null;
        safeDayText = isTrialActive
          ? String(extracted.extractedText || '').slice(0, PLAN_CATALOG.trial.maxTrialChars)
          : String(extracted.extractedText || '');
        // When a single page is divided into Phần 1/3, 2/3, 3/3, bind each part strictly to its own slice!
        if (pdfStart === pdfEnd && Number(session.totalParts) > 1 && Number(session.partIndex) >= 1) {
          safeDayText = sliceTextForSubPart(safeDayText, session.partIndex, session.totalParts);
        }
      } else {
        // Mobile / secondary device WITHOUT local PDF: read pre-synced `rawText` from user Firestore OR shared `roadmap_templates`!
        let resolvedCloud = cloudDayContent;
        if (!resolvedCloud && authUserId) {
          if (!silent) {
            setLoadingSessionMessage(
              `Đang tải nội dung văn bản Ngày ${session.sessionIndex} từ Firestore...`
            );
          }
          resolvedCloud = await loadRoadmapDayContentFromCloud(
            authUserId,
            roadmap.id,
            session.sessionIndex
          );
        }
        if ((!resolvedCloud || !String(resolvedCloud.rawText || '').trim()) && roadmap.sourceTemplateId) {
          if (!silent) {
            setLoadingSessionMessage(
              `Đang tải nội dung Ngày ${session.sessionIndex} từ kho Lộ trình mẫu...`
            );
          }
          const tplDay = await loadCommunityRoadmapDayContent(
            roadmap.sourceTemplateId,
            session.sessionIndex
          );
          if (tplDay) resolvedCloud = tplDay;
        }

        const cloudRawText = String(resolvedCloud?.rawText || fallbackText || '').trim();
        if (!cloudRawText) {
          if (!silent && !roadmap.isSampleTemplate) setRelinkingRoadmapId(roadmap.id);
          throw new Error(
            roadmap.isSampleTemplate
              ? 'Nội dung văn bản cho ngày học mẫu này chưa được Quản trị viên đồng bộ lên mây. Vui lòng thử lại sau!'
              : 'Nội dung chữ ngày học này chưa được đồng bộ lên mây và file PDF gốc chưa có trên máy này. Hãy bấm "☁️ Đồng bộ bài học lên mây" trên máy đã tải sách, hoặc chọn lại file PDF gốc tại đây!'
          );
        }

        isCloudTextOnly = true;
        safeDayText = isTrialActive
          ? cloudRawText.slice(0, PLAN_CATALOG.trial.maxTrialChars)
          : cloudRawText;
        const resolvedStart = resolvedCloud?.startPage || pdfStart;
        const resolvedEnd = resolvedCloud?.endPage || pdfEnd;
        const resolvedPageNums = [];
        for (let p = resolvedStart; p <= resolvedEnd; p++) resolvedPageNums.push(p);
        extracted = {
          startPage: resolvedStart,
          endPage: resolvedEnd,
          pdfStartPage: resolvedStart,
          pdfEndPage: resolvedEnd,
          pageNumbers: resolvedPageNums,
          images: [],
          extractedText: safeDayText,
        };
        if (resolvedCloud?.answerKeyContext) {
          ragContext = {
            totalPdfPages: roadmap.totalPages || null,
            detectedAnswerKeyPages: [],
            passageContext: '',
            answerKeyContext: resolvedCloud.answerKeyContext,
            fullText: '',
          };
        }
      }

      if (!silent) {
        setLoadingSessionMessage(
          isCloudTextOnly
            ? `☁️ Đã lấy văn bản từ mây — Mavis AI đang tạo bài tập Ngày ${session.sessionIndex} (PDF tr. ${extracted.startPage}–${extracted.endPage})...`
            : isListeningSession
              ? `🎧 Mavis AI đang phân tích ảnh trang Listening (PDF tr. ${extracted.startPage}–${extracted.endPage}) & đối chiếu đáp án...`
              : `Trợ lý Mavis AI đang đối chiếu đáp án sách & dựng bài tập PDF tr. ${extracted.startPage}–${extracted.endPage}...`
        );
      }
      const coverageSegments = buildSequentialCoverageSegments(safeDayText, {
        maxParts: 4,
        maxTotalChars: 24000,
      });

      const worksheet = await parseDocumentToWorksheet({
        apiKey,
        model,
        images: extracted.images,
        textContent: `Đơn vị bài học: "${session.unitTitle}" thuộc sách "${roadmap.title}" (PDF tr. ${extracted.startPage}–${extracted.endPage}${
          bookStart ? ` / sách in tr. ${bookStart}–${bookEnd || bookStart}` : ''
        }).\n\n${safeDayText}`,
        ragContext,
        coverageMode: !isListeningSession,
        coverageSegments,
        isListeningLesson: isListeningSession,
        lockedLessonTitle: session.unitTitle,
        pdfPageRangeLabel: `PDF tr. ${extracted.startPage}–${extracted.endPage}`,
      });

      onAiUsageConsumed?.();

      // Prevent AI from mutating a Listening/Reading session title into "Introduction" or another unit!
      const rawAiTitle = String(worksheet.title || '').trim();
      const aiTitleDriftedToIntro =
        /\b(introduction|overview|contents|mục lục|giới thiệu)\b/i.test(rawAiTitle) &&
        !/\b(introduction|overview|contents|mục lục|giới thiệu)\b/i.test(session.unitTitle || '');
      const lockedTitle =
        isListeningSession || aiTitleDriftedToIntro || rawAiTitle.length <= 6
          ? `Ngày ${session.sessionIndex}: ${session.unitTitle}`
          : `Ngày ${session.sessionIndex}: ${rawAiTitle}`;

      const chunkMeta = {
        chunkId: `${roadmap.id}::day_${session.sessionIndex}::p${extracted.startPage}_${extracted.endPage}`,
        pdfStartPage: extracted.startPage,
        pdfEndPage: extracted.endPage,
        pageNumbers: extracted.pageNumbers || [],
        bookStartPage: bookStart,
        bookEndPage: bookEnd,
        ...(Number(session.totalParts) > 1
          ? { partIndex: Number(session.partIndex) || 1, totalParts: Number(session.totalParts) }
          : {}),
      };

      const enrichedWorksheet = {
        ...worksheet,
        title: lockedTitle,
        subject: worksheet.subject || roadmap.subject || 'Tổng hợp',
        source_chunk: chunkMeta,
      };

      // Smart Cloud Sync for Visual-Dependent Lessons (diagrams, maps, pictures, charts, "Xem hình ở Ảnh PDF gốc"):
      // Compress ONLY this lesson's visual pages (<= 1000px, ~50–120KB) into `lesson_page_images/{lessonKey}_p{page}`!
      let cloudPageImages = [];
      const needsVisualCloudImages =
        Array.isArray(extracted.images) &&
        extracted.images.length > 0 &&
        detectWorksheetRequiresVisualImages(
          enrichedWorksheet,
          isListeningSession ? 'listening' : session.lessonType
        );
      if (needsVisualCloudImages && authUserId) {
        try {
          if (!silent) {
            setLoadingSessionMessage(
              `🖼️ Phát hiện câu hỏi cần hình minh họa — đang nén nhẹ & đồng bộ trang PDF lên mây...`
            );
          }
          const compressedPages = await Promise.all(
            extracted.images.map(async (imgUrl, idx) => ({
              pageNumber:
                Array.isArray(extracted.pageNumbers) && extracted.pageNumbers[idx] != null
                  ? extracted.pageNumbers[idx]
                  : extracted.startPage + idx,
              imageData: await compressImageDataUrlForCloud(imgUrl, {
                maxWidth: 1000,
                quality: 0.72,
              }),
            }))
          );
          cloudPageImages = await saveLessonPageImagesToCloud({
            lessonKey: `rm_${roadmap.id}_day_${session.sessionIndex}`,
            ownerUid: authUserId,
            pages: compressedPages,
            isPublic: false,
          });
        } catch {
          // Non-fatal: local images remain fully available in IndexedDB
        }
      }

      const docRecord = {
        id: `rm_${roadmap.id}_day_${session.sessionIndex}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isRoadmapDay: true,
        lessonType: isListeningSession ? 'listening' : session.lessonType || '',
        sessionUnitTitle: session.unitTitle || '',
        chunkMeta,
        ragContext,
        ragVerified: false,
        audioAttachment: effectiveAudio,
        sourcePreview: {
          type: 'pdf',
          fileName: `${roadmap.fileName} (PDF tr. ${extracted.startPage}–${extracted.endPage})`,
          images: extracted.images,
          pageNumbers: extracted.pageNumbers || [],
          ...(cloudPageImages.length > 0 ? { cloudPageImages } : {}),
          pdfStartPage: extracted.startPage,
          pdfEndPage: extracted.endPage,
          bookStartPage: bookStart,
          bookEndPage: bookEnd,
          text: safeDayText,
          ...(isCloudTextOnly ? { cloudTextOnly: true } : {}),
        },
        worksheet: enrichedWorksheet,
        userAnswers: {},
        hintLevels: {},
        assistedItems: {},
        gradedResult: null,
      };

      await saveRoadmapDayExerciseToDB(roadmap.id, session.sessionIndex, docRecord);
      if (authUserId) {
        saveRoadmapDayExerciseToCloud(authUserId, roadmap.id, session.sessionIndex, docRecord, {
          startPage: extracted.startPage,
          endPage: extracted.endPage,
          unitTitle: session.unitTitle,
          rawText: safeDayText,
          answerKeyContext: ragContext?.answerKeyContext || '',
        }).catch(() => {});
      }
      setRoadmaps((prev) =>
        prev.map((r) => {
          if (r.id !== roadmap.id) return r;
          const nextSessions = (r.sessions || []).map((s) =>
            s.sessionIndex === session.sessionIndex ? { ...s, cached: true } : s
          );
          const updated = { ...r, sessions: nextSessions, updatedAt: new Date().toISOString() };
          updateRoadmapInDB(roadmap.id, { sessions: nextSessions }).catch(() => {});
          if (authUserId) {
            saveUserRoadmapToCloud(authUserId, updated).catch(() => {});
          }
          return updated;
        })
      );

      return { docRecord, extracted };
    })();

    inFlightDayGenRef.current.set(dedupeKey, run);
    try {
      return await run;
    } finally {
      inFlightDayGenRef.current.delete(dedupeKey);
    }
  };

  // Lazy-load Day Exercise -> Check IndexedDB -> Check Firestore dayContents/{dayNumber} -> Generate (from local PDF OR cloud rawText!) -> Save both
  const handleOpenDayExercise = async (roadmap, session) => {
    if (loadingSessionIndex !== null) return;

    setLoadingSessionIndex(session.sessionIndex);
    setLoadingSessionMessage(`Đang kiểm tra bài tập đã lưu cho Ngày ${session.sessionIndex}...`);

    try {
      const rawCachedDoc = await getRoadmapDayExerciseFromDB(roadmap.id, session.sessionIndex);
      let cachedDoc = rawCachedDoc ? normalizeStoredDocument(rawCachedDoc) : null;
      let cloudContent = null;

      // Cross-device sync: check user's Firestore `dayContents/{dayNumber}` for generatedLesson AND rawText!
      if (!cachedDoc && authUserId) {
        setLoadingSessionMessage(
          `Đang kiểm tra bài học Ngày ${session.sessionIndex} trên Firestore...`
        );
        cloudContent = await loadRoadmapDayContentFromCloud(
          authUserId,
          roadmap.id,
          session.sessionIndex
        );
        if (cloudContent?.generatedLesson) {
          cachedDoc = cloudContent.generatedLesson;
          saveRoadmapDayExerciseToDB(roadmap.id, session.sessionIndex, cachedDoc).catch(() => {});
        }
      }

      // Public Sample Roadmap fallback: read pre-generated sanitized lesson & rawText directly from `roadmap_templates/{sourceTemplateId}/dayContents/{dayNumber}`!
      if (!cachedDoc && roadmap.sourceTemplateId) {
        setLoadingSessionMessage(
          `Đang tải bài học Ngày ${session.sessionIndex} từ kho Lộ trình mẫu...`
        );
        const tplDayContent = await loadCommunityRoadmapDayContent(
          roadmap.sourceTemplateId,
          session.sessionIndex
        );
        if (tplDayContent) {
          if (!cloudContent || !cloudContent.rawText) {
            cloudContent = tplDayContent;
          }
          if (tplDayContent.generatedLesson) {
            cachedDoc = {
              ...tplDayContent.generatedLesson,
              id: `rm_${roadmap.id}_day_${session.sessionIndex}`,
              userAnswers: {},
              hintLevels: {},
              assistedItems: {},
              gradedResult: null,
            };
            saveRoadmapDayExerciseToDB(roadmap.id, session.sessionIndex, cachedDoc).catch(() => {});
          }
        }
      }

      // CACHE HIT: Always opens instantly with 0 AI tokens & 0 quota deducted (even when Trial Soft-Locked!)
      if (cachedDoc) {
        let hydratedDoc = syncCachedDocAudio(roadmap, session, cachedDoc);
        // Ensure sourcePreview (images + pageNumbers + text) matches THIS exact session's pdfStartPage..pdfEndPage
        // (heals cloud-synced docs that have images: [] or stale pageNumbers when local PDF is available!)
        const expectedStart = Math.max(1, Number(session.pdfStartPage ?? session.startPage) || 1);
        const expectedEnd = Math.max(expectedStart, Number(session.pdfEndPage ?? session.endPage) || expectedStart);
        const cachedImgs = hydratedDoc?.sourcePreview?.images || [];
        const cachedStart = hydratedDoc?.sourcePreview?.pdfStartPage ?? null;
        const cachedEnd = hydratedDoc?.sourcePreview?.pdfEndPage ?? null;
        const needsLocalPageHydration =
          cachedImgs.length === 0 ||
          (cachedStart !== null && (cachedStart !== expectedStart || cachedEnd !== expectedEnd));

        if (needsLocalPageHydration) {
          try {
            const dbRec = await getRoadmapByIdFromDB(roadmap.id);
            if (dbRec?.pdfBlob) {
              const { pdfDoc } = await loadPdfDocument(dbRec.pdfBlob, roadmap.fileName);
              const freshSlice = await extractPdfPageRangeForExercise(pdfDoc, expectedStart, expectedEnd);
              let sliceText = freshSlice.extractedText || hydratedDoc?.sourcePreview?.text || '';
              if (expectedStart === expectedEnd && Number(session.totalParts) > 1 && Number(session.partIndex) >= 1) {
                sliceText = sliceTextForSubPart(sliceText, session.partIndex, session.totalParts);
              }
              hydratedDoc = {
                ...hydratedDoc,
                lessonType:
                  hydratedDoc.lessonType ||
                  (isListeningLessonTitle(session.unitTitle, session.summary, session.lessonType)
                    ? 'listening'
                    : session.lessonType || ''),
                sessionUnitTitle: hydratedDoc.sessionUnitTitle || session.unitTitle || '',
                sourcePreview: {
                  ...(hydratedDoc.sourcePreview || { type: 'pdf' }),
                  fileName: `${roadmap.fileName} (PDF tr. ${expectedStart}–${expectedEnd})`,
                  images: freshSlice.images,
                  pageNumbers: freshSlice.pageNumbers,
                  pdfStartPage: expectedStart,
                  pdfEndPage: expectedEnd,
                  bookStartPage: session.bookStartPage ?? hydratedDoc?.sourcePreview?.bookStartPage ?? null,
                  bookEndPage: session.bookEndPage ?? hydratedDoc?.sourcePreview?.bookEndPage ?? null,
                  text: sliceText || hydratedDoc?.sourcePreview?.text || '',
                  cloudTextOnly: false,
                },
              };
              saveRoadmapDayExerciseToDB(roadmap.id, session.sessionIndex, hydratedDoc).catch(() => {});
            }
          } catch {
            // Keep cachedDoc gracefully if local PDF cannot be opened
          }
        }

        // If local PDF isn't on this device (mobile or Sample Roadmap) but visual pages were synced to `lesson_page_images`, hydrate them automatically!
        if (
          (hydratedDoc?.sourcePreview?.images || []).length === 0 &&
          Array.isArray(hydratedDoc?.sourcePreview?.cloudPageImages) &&
          hydratedDoc.sourcePreview.cloudPageImages.length > 0
        ) {
          try {
            setLoadingSessionMessage('🖼️ Đang tải ảnh trang minh họa từ đám mây...');
            const cloudImgs = await loadLessonPageImagesFromCloud(
              hydratedDoc.sourcePreview.cloudPageImages
            );
            if (cloudImgs.images.length > 0) {
              hydratedDoc = {
                ...hydratedDoc,
                sourcePreview: {
                  ...hydratedDoc.sourcePreview,
                  images: cloudImgs.images,
                  pageNumbers:
                    cloudImgs.pageNumbers.length > 0
                      ? cloudImgs.pageNumbers
                      : hydratedDoc.sourcePreview.pageNumbers || [],
                  cloudTextOnly: false,
                },
              };
              saveRoadmapDayExerciseToDB(roadmap.id, session.sessionIndex, hydratedDoc).catch(
                () => {}
              );
            }
          } catch {
            // Keep graceful cloudTextOnly fallback if offline
          }
        }

        setActiveSessionContext({
          roadmapId: roadmap.id,
          sessionIndex: session.sessionIndex,
          documentRecord: hydratedDoc,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // CACHE MISS: Enforce Soft-Lock & Trial 3-day cap on personal roadmaps (Sample Roadmaps remain accessible within daily AI quota)
      if (!roadmap.isSampleTemplate && isSoftLocked) {
        const msg =
          'Gói Dùng thử 24h đã hết hạn. Bạn vẫn xem lại được các ngày học đã tạo; hãy nâng cấp Pro hoặc Premium để mở khóa ngày học tiếp theo!';
        onNotify?.(msg, 'info');
        onOpenPricing?.('pro', msg);
        return;
      }

      if (!roadmap.isSampleTemplate && isTrialActive && session.sessionIndex > PLAN_CATALOG.trial.maxTrialDays) {
        const msg = `Gói Dùng thử 24h cho phép tạo trước ${PLAN_CATALOG.trial.maxTrialDays} ngày học mẫu. Nâng cấp Pro hoặc Premium để mở khóa toàn bộ các ngày tiếp theo!`;
        onNotify?.(msg, 'info');
        onOpenPricing?.('pro', msg);
        return;
      }

      const aiQuota = checkAiQuota(userAccess);
      if (!aiQuota.allowed) {
        const msg = `Bạn đã dùng hết ${aiQuota.limit} lượt AI hôm nay. Nâng cấp gói cao hơn để tiếp tục dựng bài tập nhé!`;
        onNotify?.(msg, 'info');
        onOpenPricing?.(userAccess?.isPro ? 'premium' : 'pro', msg);
        return;
      }

      const { docRecord, extracted } = await generateAndCacheRoadmapDay(roadmap, session, {
        silent: false,
        cloudDayContent: cloudContent,
      });

      setActiveSessionContext({
        roadmapId: roadmap.id,
        sessionIndex: session.sessionIndex,
        documentRecord: docRecord,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onNotify?.(
        `Đã dựng xong bài tập Ngày ${session.sessionIndex} (Trang ${extracted.startPage}–${extracted.endPage}) và đồng bộ lên mây (lần sau mở lại 0 token)! ✨`,
        'success'
      );
    } catch (err) {
      onNotify?.(err.message || 'Không thể dựng bài tập cho ngày học này.', 'error');
    } finally {
      setLoadingSessionIndex(null);
      setLoadingSessionMessage('');
    }
  };

  const handleUpdateActiveDayDoc = async (_docId, patch) => {
    if (!activeSessionContext) return;
    const nextAudioAttachment =
      'audioAttachment' in patch
        ? patch.audioAttachment
          ? {
              ...patch.audioAttachment,
              lessonId: `rm_${activeSessionContext.roadmapId}_day_${activeSessionContext.sessionIndex}`,
              manualAssigned: true,
            }
          : null
        : undefined;
    const updatedDoc = {
      ...activeSessionContext.documentRecord,
      ...patch,
      ...(nextAudioAttachment !== undefined ? { audioAttachment: nextAudioAttachment } : {}),
    };
    setActiveSessionContext((prev) =>
      prev ? { ...prev, documentRecord: updatedDoc } : prev
    );
    if ('audioAttachment' in patch) {
      const nextAttachment = nextAudioAttachment;
      setRoadmaps((prev) =>
        prev.map((r) => {
          if (r.id !== activeSessionContext.roadmapId) return r;
          const nextSessions = (r.sessions || []).map((s) =>
            s.sessionIndex === activeSessionContext.sessionIndex
              ? {
                  ...s,
                  audioAttachment: nextAttachment,
                  ...(nextAttachment === null
                    ? { matched_audio_files: [], audioCleared: true, manualAudioAssigned: false }
                    : { audioCleared: false, manualAudioAssigned: true }),
                }
              : s
          );
          const updatedRm = { ...r, sessions: nextSessions, updatedAt: new Date().toISOString() };
          updateRoadmapInDB(activeSessionContext.roadmapId, { sessions: nextSessions }).catch(
            () => {}
          );
          if (authUserId) {
            saveUserRoadmapToCloud(authUserId, updatedRm).catch(() => {});
          }
          return updatedRm;
        })
      );
    }
    try {
      await saveRoadmapDayExerciseToDB(
        activeSessionContext.roadmapId,
        activeSessionContext.sessionIndex,
        updatedDoc
      );
      if (authUserId) {
        saveRoadmapDayExerciseToCloud(
          authUserId,
          activeSessionContext.roadmapId,
          activeSessionContext.sessionIndex,
          updatedDoc
        ).catch(() => {});
      }
    } catch {
      // ignore
    }
  };

  // Move audio track(s) from the active roadmap lesson straight to another session (NO re-upload / NO IndexedDB deletion!)
  const handleMoveActiveDayAudio = async (targetSessionIndex, { scope = 'all', track = null } = {}) => {
    if (!activeSessionContext) return;
    const { roadmapId, sessionIndex: sourceIdx, documentRecord } = activeSessionContext;
    const roadmap = roadmaps.find((r) => r.id === roadmapId);
    if (!roadmap) return;

    const sourceSession = (roadmap.sessions || []).find((s) => s.sessionIndex === sourceIdx);
    const targetSession = (roadmap.sessions || []).find(
      (s) => s.sessionIndex === Number(targetSessionIndex)
    );
    if (!sourceSession || !targetSession || sourceSession.sessionIndex === targetSession.sessionIndex) {
      return;
    }

    const currentTracks = getTracksFromAttachment(
      documentRecord?.audioAttachment || resolveSessionAudioAttachment(roadmap, sourceSession)
    );
    if (currentTracks.length === 0) return;

    const isSameTrack = (a, b) =>
      (a?.audioId && b?.audioId && a.audioId === b.audioId) ||
      (a?.url && b?.url && a.url === b.url) ||
      (a?.fileName && b?.fileName && a.fileName.toLowerCase() === b.fileName.toLowerCase());

    const movingTracks =
      scope === 'active' && track
        ? currentTracks.filter((tr) => isSameTrack(tr, track))
        : currentTracks;
    if (movingTracks.length === 0) return;

    const remainingSourceTracks = currentTracks.filter(
      (tr) => !movingTracks.some((m) => isSameTrack(tr, m))
    );
    const existingTargetTracks = getTracksFromAttachment(
      resolveSessionAudioAttachment(roadmap, targetSession)
    );
    const nextTargetTracks = [...existingTargetTracks, ...movingTracks];

    const rawSourceAttachment = buildAttachmentFromTracks(remainingSourceTracks);
    const rawTargetAttachment = buildAttachmentFromTracks(nextTargetTracks);
    const nextSourceAttachment = rawSourceAttachment
      ? {
          ...rawSourceAttachment,
          lessonId: `rm_${roadmapId}_day_${sourceIdx}`,
          manualAssigned: true,
        }
      : null;
    const nextTargetAttachment = rawTargetAttachment
      ? {
          ...rawTargetAttachment,
          lessonId: `rm_${roadmapId}_day_${targetSession.sessionIndex}`,
          manualAssigned: true,
        }
      : null;

    const libraryByName = new Set(
      (roadmap.folderAudioLibrary || []).map((e) => String(e.fileName || '').trim().toLowerCase())
    );
    const filterLibraryNames = (list) =>
      Array.from(
        new Set(
          list
            .map((t) => String(t.fileName || '').trim())
            .filter((name) => name && libraryByName.has(name.toLowerCase()))
        )
      ).sort(compareNaturalNames);

    const nowIso = new Date().toISOString();
    const nextSessions = (roadmap.sessions || []).map((s) => {
      if (s.sessionIndex === sourceIdx) {
        return {
          ...s,
          audioAttachment: nextSourceAttachment,
          matched_audio_files: filterLibraryNames(remainingSourceTracks),
          audioCleared: remainingSourceTracks.length === 0,
          manualAudioAssigned: remainingSourceTracks.length > 0,
        };
      }
      if (s.sessionIndex === targetSession.sessionIndex) {
        return {
          ...s,
          audioAttachment: nextTargetAttachment,
          matched_audio_files: filterLibraryNames(nextTargetTracks),
          audioCleared: false,
          manualAudioAssigned: true,
        };
      }
      return s;
    });

    const updatedRoadmap = { ...roadmap, sessions: nextSessions, updatedAt: nowIso };
    setRoadmaps((prev) => prev.map((r) => (r.id === roadmapId ? updatedRoadmap : r)));
    updateRoadmapInDB(roadmapId, { sessions: nextSessions }).catch(() => {});
    if (authUserId) {
      saveUserRoadmapToCloud(authUserId, updatedRoadmap).catch(() => {});
    }

    // Update active (source) day document right away
    const updatedSourceDoc = {
      ...documentRecord,
      audioAttachment: nextSourceAttachment,
      updatedAt: nowIso,
    };
    setActiveSessionContext((prev) =>
      prev ? { ...prev, documentRecord: updatedSourceDoc } : prev
    );
    saveRoadmapDayExerciseToDB(roadmapId, sourceIdx, updatedSourceDoc).catch(() => {});
    if (authUserId) {
      saveRoadmapDayExerciseToCloud(authUserId, roadmapId, sourceIdx, updatedSourceDoc).catch(
        () => {}
      );
    }

    // Also sync target session's cached day document if it was already generated
    try {
      const targetCached = await getRoadmapDayExerciseFromDB(roadmapId, targetSession.sessionIndex);
      if (targetCached) {
        const updatedTargetDoc = {
          ...targetCached,
          audioAttachment: nextTargetAttachment,
          updatedAt: nowIso,
        };
        await saveRoadmapDayExerciseToDB(roadmapId, targetSession.sessionIndex, updatedTargetDoc);
        if (authUserId) {
          saveRoadmapDayExerciseToCloud(
            authUserId,
            roadmapId,
            targetSession.sessionIndex,
            updatedTargetDoc
          ).catch(() => {});
        }
      }
    } catch {
      // ignore cache sync errors
    }

    const label =
      movingTracks.length === 1
        ? `"${movingTracks[0].fileName}"`
        : `${movingTracks.length} file nghe`;
    onNotify?.(
      `🎧 Đã chuyển ${label} sang Ngày ${targetSession.sessionIndex} (${targetSession.unitTitle})!`,
      'success'
    );
  };

  // Detach audio track(s) from the active lesson WITHOUT deleting the underlying IndexedDB blob
  const handleDetachActiveDayAudio = async ({ scope = 'all', track = null } = {}) => {
    if (!activeSessionContext) return;
    const { roadmapId, sessionIndex: sourceIdx, documentRecord } = activeSessionContext;
    const roadmap = roadmaps.find((r) => r.id === roadmapId);
    if (!roadmap) return;

    const sourceSession = (roadmap.sessions || []).find((s) => s.sessionIndex === sourceIdx);
    const currentTracks = getTracksFromAttachment(
      documentRecord?.audioAttachment || resolveSessionAudioAttachment(roadmap, sourceSession)
    );
    const isSameTrack = (a, b) =>
      (a?.audioId && b?.audioId && a.audioId === b.audioId) ||
      (a?.url && b?.url && a.url === b.url) ||
      (a?.fileName && b?.fileName && a.fileName.toLowerCase() === b.fileName.toLowerCase());

    const remaining =
      scope === 'active' && track
        ? currentTracks.filter((tr) => !isSameTrack(tr, track))
        : [];
    const nextAttachment = buildAttachmentFromTracks(remaining);

    const libraryByName = new Set(
      (roadmap.folderAudioLibrary || []).map((e) => String(e.fileName || '').trim().toLowerCase())
    );
    const remainingNames = Array.from(
      new Set(
        remaining
          .map((t) => String(t.fileName || '').trim())
          .filter((name) => name && libraryByName.has(name.toLowerCase()))
      )
    ).sort(compareNaturalNames);

    const nowIso = new Date().toISOString();
    const nextSessions = (roadmap.sessions || []).map((s) =>
      s.sessionIndex === sourceIdx
        ? {
            ...s,
            audioAttachment: nextAttachment,
            matched_audio_files: remainingNames,
            audioCleared: remaining.length === 0,
            manualAudioAssigned: remaining.length > 0,
          }
        : s
    );

    const updatedRoadmap = { ...roadmap, sessions: nextSessions, updatedAt: nowIso };
    setRoadmaps((prev) => prev.map((r) => (r.id === roadmapId ? updatedRoadmap : r)));
    updateRoadmapInDB(roadmapId, { sessions: nextSessions }).catch(() => {});
    if (authUserId) {
      saveUserRoadmapToCloud(authUserId, updatedRoadmap).catch(() => {});
    }

    const updatedDoc = {
      ...documentRecord,
      audioAttachment: nextAttachment,
      updatedAt: nowIso,
    };
    setActiveSessionContext((prev) =>
      prev ? { ...prev, documentRecord: updatedDoc } : prev
    );
    saveRoadmapDayExerciseToDB(roadmapId, sourceIdx, updatedDoc).catch(() => {});
    if (authUserId) {
      saveRoadmapDayExerciseToCloud(authUserId, roadmapId, sourceIdx, updatedDoc).catch(() => {});
    }

    onNotify?.(
      remaining.length === 0
        ? `Đã gỡ file nghe khỏi Ngày ${sourceIdx} (file gốc vẫn được giữ an toàn trong lộ trình).`
        : `Đã gỡ "${track?.fileName || '1 file nghe'}" khỏi Ngày ${sourceIdx}.`,
      'info'
    );
  };

  // Instant 0-token schedule expansion inside draftPreview so average <= 2 pages/session
  const handleExpandDraftToBiteSized = () => {
    if (!draftPreview || draftPreview.isTrialSample) return;
    const totalPages = draftPreview.effectivePages || pdfMeta?.numPages || 1;
    const recommendedDays = suggestRecommendedTotalDays(
      totalPages,
      draftPreview.studyWeekdays,
      2
    );
    const expandedDates = generateStudyDates({
      startDate: draftPreview.startDate,
      totalDays: recommendedDays,
      studyWeekdays: draftPreview.studyWeekdays,
    });
    if (expandedDates.length <= draftPreview.sessions.length) return;
    const nextSessions = distributeUnitsAcrossDates(
      draftPreview.rawAiUnits || [],
      expandedDates,
      totalPages,
      {
        audioFileNames: draftPreview.audioFileNames || [],
        maxPagesPerUnit: 2,
        pageOffset: draftPreview.pageOffset || 0,
      }
    );
    const matchedListeningDays = nextSessions.filter(
      (s) => Array.isArray(s.matched_audio_files) && s.matched_audio_files.length > 0
    ).length;
    setTotalDays(recommendedDays);
    setDraftPreview((prev) =>
      prev
        ? {
            ...prev,
            totalDays: recommendedDays,
            sessions: nextSessions,
            matchedListeningDays,
          }
        : prev
    );
    onNotify?.(
      `✨ Đã giãn lịch thành ${nextSessions.length} buổi (${recommendedDays} ngày, ~1–2 trang/buổi) & tự ghép lại audio chuẩn xác!`,
      'success'
    );
  };

  // "Tạo đề mới (Xóa cache bài này)" -> clears ONLY this day's cached JSON & calls Gemini for fresh 15–20 full-coverage questions
  const handleRegenerateActiveDayExercise = async () => {
    if (!activeSessionContext || isRegeneratingDay) return;
    const { roadmapId, sessionIndex, documentRecord } = activeSessionContext;
    const roadmap = roadmaps.find((r) => r.id === roadmapId);
    const session = roadmap?.sessions?.find((s) => s.sessionIndex === sessionIndex);
    if (!roadmap || !session) return;

    if (!isAiReady) {
      onNotify?.('Vui lòng kết nối hoặc nhập Gemini API Key để tạo lại đề mới nhé!', 'info');
      onOpenApiKeyModal?.();
      return;
    }
    if (isSoftLocked) {
      const msg =
        'Gói Dùng thử 24h đã hết hạn. Nâng cấp Pro hoặc Premium để tạo lại đề mới bằng Mavis AI nhé!';
      onNotify?.(msg, 'info');
      onOpenPricing?.('pro', msg);
      return;
    }
    const aiQuota = checkAiQuota(userAccess);
    if (!aiQuota.allowed) {
      const msg = `Bạn đã dùng hết ${aiQuota.limit} lượt AI hôm nay. Nâng cấp gói cao hơn để tạo đề mới nhé!`;
      onNotify?.(msg, 'info');
      onOpenPricing?.(userAccess?.isPro ? 'premium' : 'pro', msg);
      return;
    }

    setIsRegeneratingDay(true);
    try {
      // 1. Delete cached day exercise in IndexedDB & clear local draft answers for ONLY this session
      await deleteRoadmapDayExerciseFromDB(roadmapId, sessionIndex).catch(() => {});
      if (documentRecord?.id) {
        clearExerciseDraft(documentRecord.id);
      }

      // 2. Regenerate full-coverage 15–20 questions from local PDF OR cloud rawText (seamless on mobile!)
      const { docRecord, extracted } = await generateAndCacheRoadmapDay(roadmap, session, {
        silent: true,
        fallbackText:
          documentRecord?.sourcePreview?.text ||
          documentRecord?.worksheet?.reading_passage_text ||
          '',
      });

      const preservedAudio =
        docRecord.audioAttachment ??
        (isListeningLessonTitle(session.unitTitle, session.summary, session.lessonType) ||
        session.manualAudioAssigned ||
        session.audioAttachment
          ? documentRecord?.audioAttachment || null
          : null);

      const refreshedDoc = {
        ...docRecord,
        audioAttachment: preservedAudio,
        regeneratedAt: Date.now(),
      };

      await saveRoadmapDayExerciseToDB(roadmapId, sessionIndex, refreshedDoc).catch(() => {});
      if (authUserId) {
        saveRoadmapDayExerciseToCloud(authUserId, roadmapId, sessionIndex, refreshedDoc).catch(
          () => {}
        );
      }

      setActiveSessionContext({
        roadmapId,
        sessionIndex,
        documentRecord: refreshedDoc,
      });

      const totalQ = (refreshedDoc.worksheet?.sections || []).reduce(
        (sum, sec) => sum + (Array.isArray(sec.items) ? sec.items.length : 0),
        0
      );
      playSuccess();
      onNotify?.(
        `✨ Đã xóa cache cũ và tạo mới ${totalQ} câu hỏi phủ kín Trang ${extracted.startPage}–${extracted.endPage}!`,
        'success'
      );
    } catch (err) {
      onNotify?.(
        err?.message || 'Chưa thể tạo lại đề mới lúc này. Bạn kiểm tra file PDF gốc hoặc thử lại sau nhé!',
        'error'
      );
    } finally {
      setIsRegeneratingDay(false);
    }
  };

  const handleDayExerciseGraded = (payload) => {
    if (activeSessionContext) {
      const { roadmapId, sessionIndex } = activeSessionContext;
      let completedWholeTitle = '';
      setRoadmaps((prev) =>
        prev.map((r) => {
          if (r.id !== roadmapId) return r;
          const wasDone = getRoadmapStats(r).isFullyCompleted;
          const nextSessions = (r.sessions || []).map((s) =>
            s.sessionIndex === sessionIndex
              ? {
                  ...s,
                  completed: true,
                  cached: true,
                  lastScore: payload.result?.percent ?? s.lastScore,
                }
              : s
          );
          const updated = { ...r, sessions: nextSessions, updatedAt: new Date().toISOString() };
          if (!wasDone && getRoadmapStats(updated).isFullyCompleted) {
            completedWholeTitle = r.title;
          }
          updateRoadmapInDB(roadmapId, { sessions: nextSessions }).catch(() => {});
          if (authUserId) {
            saveUserRoadmapToCloud(authUserId, updated).catch(() => {});
          }
          return updated;
        })
      );
      if (completedWholeTitle) {
        onNotify?.(
          `🏆 Xuất sắc! Bạn đã hoàn thành 100% cuốn sách "${completedWholeTitle}" — đã tự chuyển sang mục Lộ trình đã xong!`,
          'success'
        );
      }
      onRoadmapCompletedToday?.();
    }
    onExerciseGraded?.(payload);
  };

  // In-place Community Share button (for all users) + Admin "Đặt làm Lộ trình mẫu mặc định" controls
  const renderAdminTemplateControls = (rm, { alignEnd = false } = {}) => {
    if (!rm?.id || rm.isSampleTemplate) return null;
    const existingPost = getCommunityPostForRoadmap(rm);
    const publishedTpl = getPublishedTemplateForRoadmap(rm);
    const isDefaultTpl = Boolean(existingPost?.isDefaultTemplate || publishedTpl);
    const isUnpublishing = Boolean(
      (existingPost?.id && unpublishingTemplateId === existingPost.id) ||
        (publishedTpl?.templateId && unpublishingTemplateId === publishedTpl.templateId)
    );

    return (
      <div className={`space-y-1.5 ${alignEnd ? 'w-full md:w-auto' : 'w-full'}`}>
        {/* Compact "Chia sẻ lên Cộng đồng" button for EVERY user */}
        {!isDefaultTpl && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenShareRoadmapModal(rm, { defaultTemplateChecked: false })}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-extrabold border-2 border-[#EAB8BF] dark:border-rose-400/40 bg-[#FFF5F7] hover:bg-[#FCE8EA] dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-[#5C4033] dark:text-rose-100 transition-all active:scale-[0.98]"
              title="Chia sẻ lộ trình này (đã xóa tiến độ cá nhân) lên Thư viện Cộng đồng"
            >
              <Share2 className="w-3.5 h-3.5 text-[#D97A87] shrink-0" />
              <span>{existingPost ? 'Cập nhật bài Cộng đồng' : 'Chia sẻ lên Cộng đồng'}</span>
            </button>

            {isAdminUser && (
              <button
                type="button"
                onClick={() => handleOpenShareRoadmapModal(rm, { defaultTemplateChecked: true })}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-extrabold border-2 border-amber-300 dark:border-amber-400/45 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 text-amber-900 dark:text-amber-100 transition-all active:scale-[0.98]"
                title="Đặt làm Lộ trình mẫu mặc định cho mọi tài khoản & khách"
              >
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                <span>Đặt làm Lộ trình mẫu mặc định</span>
              </button>
            )}
          </div>
        )}

        {/* Admin active Default Sample Roadmap status card */}
        {isAdminUser && isDefaultTpl && (
          <div className="rounded-2xl border-2 border-emerald-300/90 dark:border-emerald-400/40 bg-emerald-50/90 dark:bg-emerald-950/40 px-2.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-800 dark:text-emerald-200">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                Đang là Lộ trình mẫu mặc định
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isUnpublishing}
                onClick={() => handleOpenShareRoadmapModal(rm, { defaultTemplateChecked: true })}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold bg-white hover:bg-emerald-100/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-emerald-900 dark:text-emerald-100 border border-emerald-300 dark:border-emerald-400/40 transition-colors disabled:opacity-60"
                title="Cập nhật lại nội dung & bài tập mới nhất lên bản mẫu (vẫn reset tiến độ về 0%)"
              >
                <RefreshCw className="w-3 h-3 shrink-0" />
                <span>Cập nhật bản mẫu</span>
              </button>
              <button
                type="button"
                disabled={isUnpublishing}
                onClick={() => handleUnpublishTemplate(existingPost || publishedTpl)}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-400/35 transition-colors disabled:opacity-60"
                title="Tắt trạng thái Lộ trình mẫu mặc định (không xóa lộ trình gốc của bạn)"
              >
                {isUnpublishing ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                ) : (
                  <X className="w-3 h-3 shrink-0" />
                )}
                <span>Tắt mẫu</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Reusable cross-device relink banner: shown when a Firestore-synced roadmap's heavy PDF/MP3 isn't in this device's IndexedDB
  const renderRelinkAssetsBanner = (rm) => {
    // Public Sample Roadmaps run directly from Firestore `roadmap_templates` without requiring a local PDF file
    if (rm?.isSampleTemplate) return null;
    const assets = localAssetsMap[rm.id];
    if (!assets || (assets.hasPdfBlob && assets.hasAllAudio)) return null;

    const isExpanded = relinkingRoadmapId === rm.id;
    const isCloudReady = Boolean(rm.cloudTextReady);

    // If cloud rawText is already synced and no MP3s are missing, show a calm, positive cloud-ready bar instead of a missing-file warning!
    if (!assets.hasPdfBlob && assets.hasAllAudio && isCloudReady) {
      return (
        <div className="mt-3 p-3 rounded-2xl bg-sky-50/90 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-400/30 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Cloud className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-sky-900 dark:text-sky-100">
                  ☁️ Đã đồng bộ sẵn nội dung chữ lên mây — mở học &amp; tạo bài tập mọi ngày bình thường!
                </div>
                <p className="text-[11px] font-semibold text-sky-700/90 dark:text-sky-300/90">
                  Ảnh PDF gốc lưu trên máy tải sách; bạn chỉ cần gắn lại PDF nếu muốn xem trang ảnh gốc tại đây.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={relinkBusy}
              onClick={() => setRelinkingRoadmapId(isExpanded ? null : rm.id)}
              className="btn-cream px-3 py-1.5 text-[11px] shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Gắn PDF gốc (tùy chọn)
            </button>
          </div>

          {isExpanded && (
            <div className="pt-2 border-t border-sky-200/80 dark:border-sky-400/20 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={relinkBusy}
                onClick={() => relinkPdfInputRef.current?.click()}
                className="btn-pink px-3.5 py-2 text-xs"
              >
                <FileText className="w-3.5 h-3.5" />
                Chọn file PDF gốc ({rm.fileName})
              </button>
              <input
                ref={relinkPdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) handleRelinkLocalAssets(rm, e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          )}
        </div>
      );
    }

    const missingDesc =
      !assets.hasPdfBlob && !assets.hasAllAudio
        ? isCloudReady
          ? `☁️ Văn bản mọi ngày đã sẵn sàng từ mây · còn thiếu ${assets.missingAudioCount} file MP3 trên thiết bị này`
          : `File PDF gốc & ${assets.missingAudioCount} file MP3 chưa có trên thiết bị này`
        : !assets.hasPdfBlob
          ? 'File PDF gốc chưa có trên thiết bị này (bấm "☁️ Đồng bộ bài học lên mây" trên máy tải sách để học mọi ngày trên điện thoại!)'
          : `Còn thiếu ${assets.missingAudioCount} file Audio MP3 trên thiết bị này`;

    return (
      <div className="mt-3.5 p-3.5 rounded-2xl bg-[#FFF8E3] border-2 border-[#F2D57E] space-y-2.5 animate-pop-in">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <Cloud className="w-4 h-4 text-[#D9A526] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-black text-[#5C4033]">
                {missingDesc}
              </div>
              <p className="text-[11px] font-semibold text-[#8C6D5D]">
                {isCloudReady
                  ? 'Bạn vẫn mở học và tạo bài tập mọi ngày bình thường từ văn bản đám mây. Gắn lại thư mục chỉ khi cần nghe file MP3 gốc.'
                  : 'File gốc nặng chỉ lưu cục bộ. Nếu đã bấm "☁️ Đồng bộ bài học lên mây" trên máy tính, bạn vẫn mở học mọi ngày bình thường không cần gắn PDF.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={relinkBusy}
            onClick={() => setRelinkingRoadmapId(isExpanded ? null : rm.id)}
            className="btn-butter px-3.5 py-2 text-xs shrink-0"
          >
            {relinkBusy && isExpanded ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FolderOpen className="w-3.5 h-3.5" />
            )}
            📂 Chọn lại file PDF/MP3 gốc
          </button>
        </div>

        {isExpanded && (
          <div className="pt-2.5 border-t border-[#EFE0B9] flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={relinkBusy}
              onClick={() => relinkPdfInputRef.current?.click()}
              className="btn-pink px-3.5 py-2 text-xs"
            >
              <FileText className="w-3.5 h-3.5" />
              Chọn file PDF gốc ({rm.fileName})
            </button>
            <button
              type="button"
              disabled={relinkBusy}
              onClick={() => relinkFolderInputRef.current?.click()}
              className="btn-sage px-3.5 py-2 text-xs"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Chọn nguyên thư mục (PDF + MP3)
            </button>
            <input
              ref={relinkPdfInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleRelinkLocalAssets(rm, e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={relinkFolderInputRef}
              type="file"
              webkitdirectory=""
              directory=""
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleRelinkLocalAssets(rm, e.target.files);
                e.target.value = '';
              }}
            />
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // LEVEL 3B: COMBINED BOOK MISTAKE REVIEW EXERCISE VIEW
  // =========================================================================
  if (activeMistakeReview) {
    return (
      <div>
        <div className="max-w-7xl mx-auto px-4 pt-3">
          <div className="rounded-2xl bg-gradient-to-r from-[#FFF0F1] via-[#FFFDF5] to-[#FFF3CC] border-2 border-[#F2C8CE] px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-extrabold text-[#5C4033]">
              <button
                type="button"
                onClick={() => setActiveMistakeReview(null)}
                className="btn-cream px-3 py-1.5 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Quay lại Lộ trình đã xong
              </button>
              <span className="inline-flex items-center gap-1.5">
                🎯 Ôn tập tổng hợp câu từng sai — <strong>{activeMistakeReview.roadmapTitle}</strong>
              </span>
            </div>
            <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-[#FADADD] text-[#5C4033]">
              {Object.keys(activeMistakeReview.mistakeIdsMap || {}).length} câu hỏi
            </span>
          </div>
        </div>

        <InteractiveExercise
          key={`rm_mistake_${activeMistakeReview.roadmapId}`}
          documentRecord={activeMistakeReview.documentRecord}
          isTabActive={isTabActive}
          apiKey={apiKey}
          isAiReady={isAiReady}
          model={model}
          userAccess={userAccess}
          flashcards={flashcards}
          flashcardDecks={flashcardDecks}
          isStudentMode={false}
          onUpdateDocument={(_id, patch) =>
            setActiveMistakeReview((prev) =>
              prev ? { ...prev, documentRecord: { ...prev.documentRecord, ...patch } } : prev
            )
          }
          onExerciseGraded={(payload) => {
            const itemsMap = payload.result?.items || {};
            Object.entries(itemsMap).forEach(([itemId, res]) => {
              const mistakeId = activeMistakeReview.mistakeIdsMap?.[itemId];
              if (mistakeId && res?.isCorrect) {
                onMarkMistakeMastered?.(mistakeId, false);
              }
            });
            onExerciseGraded?.(payload);
          }}
          onSaveFlashcard={onSaveFlashcard}
          onSaveVocabBatch={onSaveVocabBatch}
          onBackToUpload={() => setActiveMistakeReview(null)}
          onOpenApiKeyModal={onOpenApiKeyModal}
          onOpenPricing={onOpenPricing}
          onNotify={onNotify}
        />
      </div>
    );
  }

  // =========================================================================
  // LEVEL 3: ACTIVE DAY INTERACTIVE EXERCISE VIEW
  // =========================================================================
  if (activeSessionContext) {
    const parentRoadmap = roadmaps.find((r) => r.id === activeSessionContext.roadmapId);
    const parentSession = parentRoadmap?.sessions?.find(
      (s) => s.sessionIndex === activeSessionContext.sessionIndex
    );

    const currentIsListening = Boolean(
      parentSession &&
        isListeningLessonTitle(
          parentSession.unitTitle,
          parentSession.summary,
          parentSession.lessonType
        )
    );

    return (
      <div>
        <div className="max-w-7xl mx-auto px-3 sm:px-4 pt-2">
          <div className="rounded-xl bg-gradient-to-r from-[#FFF8E3] via-[#FFFDF5] to-[#EEFAF5] border border-[#EFE2D2] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-[#5C4033] min-w-0">
              <button
                type="button"
                onClick={() => setActiveSessionContext(null)}
                className="btn-cream px-2.5 py-1 text-[11px]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Timeline
              </button>
              <span className="truncate max-w-[190px] sm:max-w-sm">
                📚 {parentRoadmap?.title}
              </span>
              {parentSession && (
                <span className="px-2 py-0.5 rounded-full bg-[#FADADD] text-[#5C4033] text-[11px] font-extrabold">
                  Ngày {parentSession.sessionIndex} · {formatDateVi(parentSession.date)}
                </span>
              )}
            </div>

            {parentSession && (
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] shrink-0">
                📖 Tr. {parentSession.startPage}–{parentSession.endPage}
              </span>
            )}
          </div>
        </div>

        <InteractiveExercise
          key={`rm_${activeSessionContext.roadmapId}_day_${activeSessionContext.sessionIndex}_${activeSessionContext.documentRecord?.regeneratedAt || 0}`}
          documentRecord={activeSessionContext.documentRecord}
          isTabActive={isTabActive}
          apiKey={apiKey}
          isAiReady={isAiReady}
          model={model}
          userAccess={userAccess}
          flashcards={flashcards}
          flashcardDecks={flashcardDecks}
          isStudentMode={false}
          isListeningLesson={currentIsListening}
          authUserId={authUserId}
          onRelinkPdfFile={async (pdfFile) => {
            if (!parentRoadmap || !parentSession || !pdfFile) return;
            await relinkRoadmapPdfInDB(parentRoadmap, pdfFile);
            setLocalAssetsMap((prev) => ({
              ...prev,
              [parentRoadmap.id]: {
                ...(prev[parentRoadmap.id] || { hasAllAudio: true, missingAudioCount: 0 }),
                hasPdfBlob: true,
              },
            }));
            const expectedStart = Math.max(
              1,
              Number(parentSession.pdfStartPage ?? parentSession.startPage) || 1
            );
            const expectedEnd = Math.max(
              expectedStart,
              Number(parentSession.pdfEndPage ?? parentSession.endPage) || expectedStart
            );
            const { pdfDoc } = await loadPdfDocument(pdfFile, parentRoadmap.fileName);
            const freshSlice = await extractPdfPageRangeForExercise(
              pdfDoc,
              expectedStart,
              expectedEnd
            );
            const curDoc = activeSessionContext.documentRecord;
            let cloudRefs = curDoc?.sourcePreview?.cloudPageImages || [];
            if (
              authUserId &&
              freshSlice.images.length > 0 &&
              detectWorksheetRequiresVisualImages(curDoc?.worksheet, curDoc?.lessonType)
            ) {
              const compressedPages = await Promise.all(
                freshSlice.images.map(async (imgUrl, idx) => ({
                  pageNumber: freshSlice.pageNumbers[idx] || expectedStart + idx,
                  imageData: await compressImageDataUrlForCloud(imgUrl, {
                    maxWidth: 1000,
                    quality: 0.72,
                  }),
                }))
              );
              const uploaded = await saveLessonPageImagesToCloud({
                lessonKey: `rm_${parentRoadmap.id}_day_${parentSession.sessionIndex}`,
                ownerUid: authUserId,
                pages: compressedPages,
                isPublic: false,
              });
              if (uploaded.length > 0) cloudRefs = uploaded;
            }
            await handleUpdateActiveDayDoc(curDoc.id, {
              sourcePreview: {
                ...(curDoc.sourcePreview || { type: 'pdf' }),
                fileName: `${parentRoadmap.fileName} (PDF tr. ${expectedStart}–${expectedEnd})`,
                images: freshSlice.images,
                pageNumbers: freshSlice.pageNumbers,
                ...(cloudRefs.length > 0 ? { cloudPageImages: cloudRefs } : {}),
                pdfStartPage: expectedStart,
                pdfEndPage: expectedEnd,
                cloudTextOnly: false,
              },
              updatedAt: new Date().toISOString(),
            });
            onNotify?.(
              `📂 Đã nạp lại file PDF "${pdfFile.name}" vào máy và khôi phục ${freshSlice.images.length} trang ảnh gốc!`,
              'success'
            );
          }}
          onUpdateDocument={handleUpdateActiveDayDoc}
          onExerciseGraded={handleDayExerciseGraded}
          onSaveFlashcard={onSaveFlashcard}
          onSaveVocabBatch={onSaveVocabBatch}
          onBackToUpload={() => setActiveSessionContext(null)}
          onOpenApiKeyModal={onOpenApiKeyModal}
          onOpenPricing={onOpenPricing}
          onAiUsageConsumed={onAiUsageConsumed}
          onRegenerateExercise={handleRegenerateActiveDayExercise}
          isRegeneratingExercise={isRegeneratingDay}
          roadmapSessions={(parentRoadmap?.sessions || []).map((s) => ({
            sessionIndex: s.sessionIndex,
            unitTitle: s.unitTitle,
            date: s.date,
            startPage: s.startPage,
            endPage: s.endPage,
            isListening: isListeningLessonTitle(s.unitTitle, s.summary, s.lessonType),
            audioCount: getTracksFromAttachment(resolveSessionAudioAttachment(parentRoadmap, s)).length,
          }))}
          currentSessionIndex={activeSessionContext.sessionIndex}
          onMoveAudioToSession={handleMoveActiveDayAudio}
          onDetachAudio={handleDetachActiveDayAudio}
          onNotify={onNotify}
        />
      </div>
    );
  }

  // =========================================================================
  // LEVEL 2: BOOK DETAIL TIMELINE VIEW (Opened via "▶️ Vào học tiếp")
  // =========================================================================
  if (viewingRoadmap) {
    const { schedule, totalCount, completedCount, percent, isFullyCompleted } =
      getRoadmapStats(viewingRoadmap);

    return (
      <div className="max-w-5xl mx-auto px-4 pb-24 pt-4 relative">
        {/* Lazy-Loading Day Overlay */}
        {loadingSessionIndex !== null && (
          <div className="fixed inset-0 z-50 bg-[#5C4033]/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float p-7 text-center animate-pop-in">
              <div className="flex justify-center mb-3">
                <MavisMascot size={82} mood="thinking" className="animate-wiggle" />
              </div>
              <h3 className="font-display text-xl font-bold text-[#5C4033] mb-1.5">
                Đang chuẩn bị bài học Ngày {loadingSessionIndex}...
              </h3>
              <p className="text-sm font-semibold text-[#7D5D4E] leading-relaxed">
                {loadingSessionMessage}
              </p>
              <div className="mt-4 inline-flex items-center gap-2 text-xs font-extrabold text-[#8F6500] bg-[#FFF3CC] px-4 py-2 rounded-full border border-[#F2D57E]">
                <Loader2 className="w-4 h-4 animate-spin" />
                Lần sau mở lại ngày này sẽ tức thì nhờ bộ nhớ cache!
              </div>
            </div>
          </div>
        )}

        {/* Back to Roadmap Sub-tabs */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setViewingTimelineId(null);
              setAudioEditorSessionIdx(null);
            }}
            className="btn-cream px-4 py-2 text-xs sm:text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại danh sách Lộ trình
          </button>

          {isFullyCompleted && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D4F5E6] text-[#265C46] text-xs font-black border border-[#A8E6CF]">
              <Trophy className="w-4 h-4" /> Đã hoàn thành 100%
            </span>
          )}
        </div>

        {/* Book Overview & Progress Header */}
        <div className="page-header-glass p-5 sm:p-6 mb-6">
          <div className="flex flex-col md:flex-row gap-5">
            <div className="w-20 h-28 rounded-2xl border-2 border-[#EFE2D2] bg-[#FFF8E3] overflow-hidden shrink-0 flex items-center justify-center mx-auto md:mx-0">
              {viewingRoadmap.coverThumb ? (
                <img
                  src={viewingRoadmap.coverThumb}
                  alt={viewingRoadmap.title}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : (
                <FileText className="w-8 h-8 text-[#C4A693]" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                {viewingRoadmap.isSampleTemplate && (
                  <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white inline-flex items-center gap-1 shadow-sm">
                    <Sparkles className="w-3 h-3" /> Lộ trình mẫu
                  </span>
                )}
                <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FADADD] text-[#5C4033]">
                  {viewingRoadmap.subject || 'Tổng hợp'}
                </span>
                {!viewingRoadmap.isSampleTemplate && (
                  <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] inline-flex items-center gap-1">
                    <HardDrive className="w-3 h-3" /> IndexedDB ·{' '}
                    {formatFileSize(viewingRoadmap.fileSize)}
                  </span>
                )}
                <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500]">
                  {viewingRoadmap.totalPages} trang · {totalCount} buổi học
                </span>
                {viewingRoadmap.cloudTextReady && (
                  <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 inline-flex items-center gap-1">
                    <Cloud className="w-3 h-3" /> Đã đồng bộ mây
                    {viewingRoadmap.cloudSyncedDaysCount > 0
                      ? ` (${viewingRoadmap.cloudSyncedDaysCount}/${totalCount} ngày)`
                      : ''}
                  </span>
                )}
              </div>

              <h2 className="page-header-title font-display text-xl sm:text-2xl leading-snug">
                {viewingRoadmap.title}
              </h2>
              <p className="page-header-desc text-xs mt-0.5">
                File gốc: {viewingRoadmap.fileName} · Bắt đầu:{' '}
                {formatDateVi(viewingRoadmap.startDate)}
              </p>

              {/* Progress Bar */}
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs font-extrabold mb-1.5">
                  <span className="text-[#5C4033]">Tiến độ hoàn thành lộ trình</span>
                  <span className="text-[#265C46]">
                    {completedCount}/{totalCount} ngày ({percent}%)
                  </span>
                </div>
                <div className="w-full h-3.5 rounded-full bg-[#FFF3CC]/80 border border-[#EFE0B9] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${percent}%`,
                      background: 'linear-gradient(90deg, #A8E6CF, #5CC49E)',
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-row md:flex-col flex-wrap items-center md:items-end justify-between gap-2 shrink-0">
              {!isFullyCompleted && (
                <button
                  type="button"
                  onClick={() => handlePostponeSchedule(viewingRoadmap)}
                  className="btn-butter px-4 py-2.5 text-xs sm:text-sm"
                  title="Đẩy lùi toàn bộ các buổi chưa học thêm 1 buổi theo lịch thứ trong tuần"
                >
                  <CalendarPlus className="w-4 h-4" />
                  Học bù / Dời lịch
                </button>
              )}

              {localAssetsMap[viewingRoadmap.id]?.hasPdfBlob && (
                <button
                  type="button"
                  disabled={cloudSyncingState?.roadmapId === viewingRoadmap.id}
                  onClick={() => syncRoadmapDaysTextToCloud(viewingRoadmap, { silent: false })}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold border-2 border-sky-300 dark:border-sky-400/40 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 text-sky-900 dark:text-sky-100 transition-all active:scale-[0.98] disabled:opacity-60"
                  title="Trích xuất nội dung chữ + bài tập đã tạo của toàn bộ các ngày đẩy lên Firestore để học trên điện thoại không cần file PDF"
                >
                  {cloudSyncingState?.roadmapId === viewingRoadmap.id ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{cloudSyncingState.message}</span>
                    </>
                  ) : (
                    <>
                      <Cloud className="w-3.5 h-3.5" />
                      <span>☁️ Đồng bộ bài học lên mây</span>
                    </>
                  )}
                </button>
              )}

              {renderAdminTemplateControls(viewingRoadmap, { alignEnd: true })}

              <div className="flex items-center gap-1.5">
                {(!viewingRoadmap.isSampleTemplate || localAssetsMap[viewingRoadmap.id]?.hasPdfBlob) && (
                  <button
                    type="button"
                    onClick={() => handleOpenStoredPdf(viewingRoadmap)}
                    className="btn-cream px-3 py-2 text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Mở PDF gốc
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteRoadmap(viewingRoadmap)}
                  className="p-2 rounded-xl border-2 border-[#FFD9DC] bg-[#FFF0F1] text-[#B93440] hover:bg-[#FFD9DC]"
                  title="Xóa lộ trình này"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
          {renderRelinkAssetsBanner(viewingRoadmap)}

          {isSoftLocked && (
            <div className="mt-3.5 rounded-2xl border border-rose-300 dark:border-rose-400/35 bg-rose-50/90 dark:bg-rose-950/45 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2 text-xs text-rose-900 dark:text-rose-200">
                <Lock className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                <span className="font-semibold leading-relaxed">
                  <strong>Dùng thử 24h đã kết thúc:</strong> Bạn vẫn có thể xem lại lộ trình &amp; mở các bài tập đã lưu cache (0 token). Nâng cấp Pro hoặc Premium để mở khóa các ngày học tiếp theo.
                </span>
              </div>
              {onOpenPricing && (
                <button
                  type="button"
                  onClick={() => onOpenPricing('pro')}
                  className="btn-pink px-3.5 py-2 text-xs shrink-0"
                >
                  <Crown className="w-3.5 h-3.5" /> Nâng cấp Pro / Premium
                </button>
              )}
            </div>
          )}
        </div>

        {/* Vertical Real-Time Timeline */}
        <div className="relative pl-6 sm:pl-8 space-y-3.5">
          <div className="absolute left-2.5 sm:left-3.5 top-3 bottom-3 w-1 rounded-full bg-[#EFE2D2]" />

          {schedule.map((session) => {
            const isToday = session.date === todayStr;
            const isOverdue = session.date < todayStr && !session.completed;
            const isDone = Boolean(session.completed);
            const isSessionLocked =
              !session.cached &&
              (isSoftLocked ||
                (isTrialActive && session.sessionIndex > PLAN_CATALOG.trial.maxTrialDays));

            let dotColor = 'bg-[#FFF8E3] border-[#DEC9B3]';
            let cardStyle = 'bg-white/95 border-[#EFE2D2]';

            if (isToday) {
              dotColor = 'bg-[#FF8B94] border-[#5C4033] ring-4 ring-[#FADADD]';
              cardStyle =
                'bg-gradient-to-r from-[#FFF8E3] via-[#FFFDF5] to-[#FCE8EA]/80 border-[#E08A95] ring-2 ring-[#FADADD]';
            } else if (isDone) {
              dotColor = 'bg-[#5CC49E] border-[#265C46]';
              cardStyle = 'bg-[#EEFAF5]/75 border-[#A8E6CF]';
            } else if (isOverdue) {
              dotColor = 'bg-[#FFE28A] border-[#D9A526]';
              cardStyle = 'bg-[#FFFDF5] border-[#F2C8CE]';
            }

            return (
              <div
                key={session.sessionIndex}
                ref={(el) => {
                  if (el) sessionNodeRefs.current[session.sessionIndex] = el;
                }}
                className="relative cv-list-item"
              >
                <span
                  className={`absolute -left-[22px] sm:-left-[26px] top-6 w-4 h-4 rounded-full border-2 transition-all ${dotColor}`}
                />

                <div
                  className={`rounded-2xl border-2 p-4 sm:p-5 shadow-soft transition-all hover:-translate-y-0.5 ${cardStyle}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span className="font-display font-bold text-sm sm:text-base text-[#5C4033]">
                          Ngày {session.sessionIndex} - {session.weekdayLabel},{' '}
                          {formatDateVi(session.date)}
                        </span>

                        {isToday && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-full bg-[#FF8B94] text-white shadow-sm animate-pulse">
                            ⭐ Hôm nay cần học
                          </span>
                        )}

                        {isDone && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46]">
                            <CheckCircle2 className="w-3 h-3" /> Đã hoàn thành
                          </span>
                        )}

                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF0F1] text-[#B93440] border border-[#FFD9DC]">
                            <AlertCircle className="w-3 h-3" /> Cần học bù
                          </span>
                        )}

                        {session.lastScore !== null && session.lastScore !== undefined && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFE28A] text-[#5C4033]">
                            <Award className="w-3 h-3" /> {session.lastScore}%
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-base text-[#5C4033] leading-snug">
                        <SavedKeywordHighlighter text={session.unitTitle} />
                      </h3>
                      {session.summary && (
                        <p className="text-xs sm:text-sm text-[#7D5D4E] mt-1 leading-relaxed">
                          <SavedKeywordHighlighter text={session.summary} />
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 mt-2.5">
                        <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-white border border-[#EFE2D2] text-[#5C4033]">
                          📖 Trang {session.startPage} – {session.endPage}
                        </span>
                        {Array.isArray(session.matched_audio_files) &&
                          session.matched_audio_files.length > 0 && (
                            <span
                              title={session.matched_audio_files.join(', ')}
                              className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-xl bg-[#FCE8EA] text-[#5C4033] border border-[#F3C8CE]"
                            >
                              <Headphones className="w-3 h-3 text-[#D97A87] shrink-0" />
                              <span className="max-w-[200px] truncate">
                                {session.matched_audio_files.length === 1
                                  ? session.matched_audio_files[0]
                                  : `${session.matched_audio_files.length} file nghe: ${session.matched_audio_files[0]}...`}
                              </span>
                            </span>
                          )}
                        {session.audioAttachment && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-xl bg-[#FCE8EA] text-[#5C4033] border border-[#F3C8CE]">
                            <Headphones className="w-3 h-3 text-[#D97A87]" />
                            <span className="max-w-[140px] truncate">
                              {session.audioAttachment.fileName || 'Đã gắn file nghe'}
                            </span>
                          </span>
                        )}
                        {session.cached && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-xl bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]">
                            <Zap className="w-3 h-3" /> Đã lưu cache — mở tức thì
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenDayExercise(viewingRoadmap, session)}
                        disabled={loadingSessionIndex !== null}
                        className={`px-4 py-2.5 text-xs sm:text-sm flex-1 sm:flex-initial ${
                          isSessionLocked
                            ? 'btn-cream border-rose-300 text-rose-700'
                            : isToday
                              ? 'btn-pink'
                              : session.cached
                                ? 'btn-sage'
                                : 'btn-butter'
                        }`}
                      >
                        {isSessionLocked ? (
                          <>
                            <Lock className="w-4 h-4" />
                            Mở khóa ngày tiếp theo
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" />
                            {session.cached
                              ? isDone
                                ? 'Ôn lại ngay ⚡'
                                : 'Tiếp tục học ⚡'
                              : 'Mở bài học ngay'}
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (audioEditorSessionIdx === session.sessionIndex) {
                              setAudioEditorSessionIdx(null);
                            } else {
                              setAudioEditorSessionIdx(session.sessionIndex);
                              setDayAudioLinkInput(session.audioAttachment?.originalUrl || '');
                            }
                          }}
                          className={`text-xs font-extrabold px-2.5 py-1.5 rounded-xl border inline-flex items-center gap-1 transition-colors ${
                            session.audioAttachment
                              ? 'bg-[#FCE8EA] text-[#5C4033] border-[#E8B4BA]'
                              : 'bg-white/80 hover:bg-[#FFF8E3] text-[#7D5D4E] border-[#EFE2D2]'
                          }`}
                        >
                          <Headphones className="w-3.5 h-3.5" />
                          {session.audioAttachment ? 'Đổi audio' : 'Thêm file nghe'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleToggleSessionComplete(viewingRoadmap.id, session.sessionIndex)
                          }
                          className="text-xs font-extrabold text-[#7D5D4E] hover:text-[#5C4033] px-2.5 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-[#EFE2D2]"
                        >
                          {isDone ? 'Bỏ xong' : 'Xong ✓'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Per-Day Optional Audio Picker Drawer */}
                  {audioEditorSessionIdx === session.sessionIndex && (
                    <div className="mt-3 pt-3 border-t border-[#EFE2D2] space-y-2.5 animate-pop-in">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#5C4033]">
                        <span className="inline-flex items-center gap-1.5">
                          <Headphones className="w-3.5 h-3.5 text-[#D97A87]" />
                          File nghe cho Ngày {session.sessionIndex} (MP3/M4A/WAV lưu IndexedDB hoặc link Google Drive / YouTube)
                        </span>
                        {session.audioAttachment && (
                          <button
                            type="button"
                            onClick={() => {
                              updateDaySessionAudio(viewingRoadmap.id, session.sessionIndex, null);
                              setAudioEditorSessionIdx(null);
                              onNotify?.('Đã gỡ file nghe của buổi học này.', 'info');
                            }}
                            className="text-[#B93440] hover:underline"
                          >
                            Gỡ audio
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <button
                          type="button"
                          disabled={savingDayAudio}
                          onClick={() => dayAudioFileRef.current?.click()}
                          className="btn-pink px-3.5 py-2 text-xs shrink-0"
                        >
                          {savingDayAudio ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Headphones className="w-3.5 h-3.5" />
                          )}
                          Chọn MP3 / M4A / WAV
                        </button>
                        <input
                          ref={dayAudioFileRef}
                          type="file"
                          accept={ACCEPTED_AUDIO_EXTENSIONS}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              handleUploadDayAudioFile(viewingRoadmap.id, session.sessionIndex, f);
                            }
                            e.target.value = '';
                          }}
                        />
                        <div className="relative flex-1">
                          <Link2 className="w-3.5 h-3.5 text-[#9B7B6B] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="url"
                            value={dayAudioLinkInput}
                            onChange={(e) => setDayAudioLinkInput(e.target.value)}
                            placeholder="Hoặc dán link Google Drive / YouTube..."
                            className="w-full pl-8 pr-3 py-2 rounded-xl border-2 border-[#E5D4C0] bg-white text-xs text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveDayAudioLink(viewingRoadmap.id, session.sessionIndex)
                          }
                          className="btn-sage px-4 py-2 text-xs shrink-0"
                        >
                          Lưu link
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // LEVEL 1: ROADMAP HUB WITH 3 CLEAR SUB-TABS
  // =========================================================================
  const totalStoredBytes = roadmaps.reduce((sum, r) => sum + Number(r.fileSize || 0), 0);

  const renderCourseCard = (rm, isCompletedList = false) => {
    const { totalCount, completedCount, percent, averageScore } = getRoadmapStats(rm);
    const mission = getTodayOrNextMission(rm, todayStr);
    const bookMistakeCount = isCompletedList ? getBookMistakes(rm.id).length : 0;
    const isRestarting = restartingRoadmapId === rm.id;

    return (
      <div
        key={rm.id}
        className={`card-pastel cv-list-item p-5 sm:p-6 transition-all hover:-translate-y-0.5 ${
          isCompletedList ? 'bg-[#EEFAF5]/45 border-[#A8E6CF]' : ''
        }`}
      >
        <div className="flex flex-col md:flex-row gap-5">
          {/* Book Cover */}
          <div className="w-20 h-28 rounded-2xl border-2 border-[#EFE2D2] bg-[#FFF8E3] overflow-hidden shrink-0 flex items-center justify-center mx-auto md:mx-0">
            {rm.coverThumb ? (
              <img
                src={rm.coverThumb}
                alt={rm.title}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            ) : (
              <FileText className="w-8 h-8 text-[#C4A693]" />
            )}
          </div>

          {/* Info + Progress + Today's Mission / Completion Stats */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              {rm.isSampleTemplate && (
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white inline-flex items-center gap-1 shadow-sm">
                  <Sparkles className="w-3 h-3" /> Lộ trình mẫu
                </span>
              )}
              {isCompletedList && (
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-[#5CC49E] text-white inline-flex items-center gap-1 shadow-sm">
                  <Trophy className="w-3 h-3" /> Huy hiệu Hoàn thành 100%
                </span>
              )}
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FADADD] text-[#5C4033]">
                {rm.subject || 'Tổng hợp'}
              </span>
              {!rm.isSampleTemplate && (
                <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] inline-flex items-center gap-1">
                  <HardDrive className="w-3 h-3" /> IndexedDB · {formatFileSize(rm.fileSize)}
                </span>
              )}
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500]">
                {rm.totalPages} trang · {totalCount} ngày học
              </span>
              {rm.cloudTextReady && (
                <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 inline-flex items-center gap-1">
                  <Cloud className="w-3 h-3" /> Đã đồng bộ mây
                  {rm.cloudSyncedDaysCount > 0 ? ` (${rm.cloudSyncedDaysCount}/${totalCount})` : ''}
                </span>
              )}
              {Array.isArray(rm.folderAudioLibrary) && rm.folderAudioLibrary.length > 0 ? (
                <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033] inline-flex items-center gap-1">
                  <Headphones className="w-3 h-3 text-[#D97A87]" /> {rm.folderAudioLibrary.length} file MP3 tự ghép
                </span>
              ) : (
                rm.defaultAudioAttachment && (
                  <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033] inline-flex items-center gap-1">
                    <Headphones className="w-3 h-3 text-[#D97A87]" /> Có Audio tổng
                  </span>
                )
              )}
            </div>

            <h3 className="font-display text-lg sm:text-xl font-bold text-[#5C4033] leading-snug">
              {rm.title}
            </h3>
            <p className="text-xs text-[#8C6D5D] font-semibold mt-0.5 truncate">
              File gốc: {rm.fileName} · Bắt đầu: {formatDateVi(rm.startDate)}
            </p>

            {/* Accurate Progress Bar (completedCount / schedule.length) */}
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs font-extrabold mb-1">
                <span className="text-[#5C4033]">Tiến độ hoàn thành</span>
                <span className="text-[#265C46]">
                  {completedCount}/{totalCount} ngày ({percent}%)
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-[#FFF3CC]/80 border border-[#EFE0B9] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${percent}%`,
                    background: 'linear-gradient(90deg, #A8E6CF, #5CC49E)',
                  }}
                />
              </div>
            </div>

            {/* Completed Summary Metrics Strip */}
            {isCompletedList && (
              <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-white/95 border border-[#A8E6CF] flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[#D4F5E6] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-[#265C46]" />
                  </span>
                  <div>
                    <div className="text-[10px] font-extrabold uppercase text-[#7D5D4E]">
                      Tổng số ngày đã học
                    </div>
                    <div className="text-sm font-black text-[#265C46]">
                      {completedCount} / {totalCount} ngày
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white/95 border border-[#F2D57E] flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[#FFF3CC] flex items-center justify-center shrink-0">
                    <Star className="w-4 h-4 fill-[#FFE28A] text-[#D9A526]" />
                  </span>
                  <div>
                    <div className="text-[10px] font-extrabold uppercase text-[#7D5D4E]">
                      Điểm trung bình toàn khóa
                    </div>
                    <div className="text-sm font-black text-[#5C4033]">
                      {averageScore !== null ? `${averageScore}%` : 'Hoàn thành (chưa chấm điểm)'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Today's Mission Callout right on In-Progress Course Card */}
            {!isCompletedList && mission?.session && (
              <div className="mt-3.5 p-3 rounded-2xl bg-gradient-to-r from-[#FFF8E3] via-[#FFFDF5] to-[#FCE8EA]/75 border-2 border-[#EFE0B9] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-[#5C4033] flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-[#D97A87] shrink-0" />
                    <span className="truncate">
                      <SavedKeywordHighlighter
                        text={
                          mission.kind === 'today'
                            ? `Nhiệm vụ hôm nay: Ngày ${mission.session.sessionIndex} — ${mission.session.unitTitle}`
                            : mission.kind === 'overdue'
                              ? `Nhiệm vụ hôm nay (học bù): Ngày ${mission.session.sessionIndex} — ${mission.session.unitTitle}`
                              : `Nhiệm vụ hôm nay / tiếp theo: Ngày ${mission.session.sessionIndex} — ${mission.session.unitTitle}`
                        }
                      />
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#8C6D5D] mt-0.5 pl-5">
                    📅 {mission.session.weekdayLabel}, {formatDateVi(mission.session.date)} · 📖 Trang{' '}
                    {mission.session.startPage} – {mission.session.endPage}
                  </div>
                </div>
              </div>
            )}

            {/* Cross-device Relink PDF/MP3 prompt if local IndexedDB blob is missing */}
            {renderRelinkAssetsBanner(rm)}
          </div>

          {/* Card Actions */}
          <div className="flex flex-col justify-between gap-2 shrink-0 md:w-60">
            {renderAdminTemplateControls(rm)}
            {localAssetsMap[rm.id]?.hasPdfBlob && (
              <button
                type="button"
                disabled={cloudSyncingState?.roadmapId === rm.id}
                onClick={() => syncRoadmapDaysTextToCloud(rm, { silent: false })}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-extrabold border-2 border-sky-300 dark:border-sky-400/40 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 text-sky-900 dark:text-sky-100 transition-all active:scale-[0.98] disabled:opacity-60"
                title="Trích xuất sẵn văn bản & bài tập đã tạo của mọi ngày đẩy lên Firestore để mở học trên điện thoại"
              >
                {cloudSyncingState?.roadmapId === rm.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span className="truncate">{cloudSyncingState.message}</span>
                  </>
                ) : (
                  <>
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                    <span>☁️ Đồng bộ bài học lên mây</span>
                  </>
                )}
              </button>
            )}
            {isCompletedList ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (isRestarting) {
                      setRestartingRoadmapId(null);
                    } else {
                      setRestartingRoadmapId(rm.id);
                      setRestartDateInput(getTodayDateString());
                    }
                  }}
                  className="btn-butter w-full py-2.5 px-3.5 text-xs sm:text-sm"
                >
                  <RotateCcw className="w-4 h-4" />
                  🔁 Học lại từ đầu
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenBookMistakeReview(rm)}
                  className="btn-pink w-full py-2.5 px-3.5 text-xs sm:text-sm"
                >
                  🎯 Ôn lại câu từng sai
                  {bookMistakeCount > 0 ? ` (${bookMistakeCount})` : ''}
                </button>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleOpenTimelineForRoadmap(rm)}
                    className="btn-cream px-2.5 py-2 text-[11px] flex-1"
                  >
                    Timeline
                  </button>
                  {(!rm.isSampleTemplate || localAssetsMap[rm.id]?.hasPdfBlob) && (
                    <button
                      type="button"
                      onClick={() => handleOpenStoredPdf(rm)}
                      className="btn-cream px-2.5 py-2 text-[11px] flex-1"
                      title="Mở file PDF gốc từ IndexedDB"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      PDF gốc
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteRoadmap(rm)}
                    className="p-2 rounded-xl border-2 border-[#FFD9DC] bg-[#FFF0F1] text-[#B93440] hover:bg-[#FFD9DC] shrink-0"
                    title="Xóa lộ trình này"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenTimelineForRoadmap(rm)}
                  className="btn-pink w-full py-3 px-4 text-sm"
                >
                  ▶️ Vào học tiếp
                </button>

                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePostponeSchedule(rm)}
                    className="btn-butter px-2.5 py-2 text-[11px] flex-1"
                    title="Đẩy lùi các buổi chưa học thêm 1 buổi"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Học bù / Dời lịch
                  </button>

                  {(!rm.isSampleTemplate || localAssetsMap[rm.id]?.hasPdfBlob) && (
                    <button
                      type="button"
                      onClick={() => handleOpenStoredPdf(rm)}
                      className="btn-cream px-2.5 py-2 text-[11px]"
                      title="Mở file PDF gốc từ IndexedDB"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Mở PDF gốc
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteRoadmap(rm)}
                    className="p-2 rounded-xl border-2 border-[#FFD9DC] bg-[#FFF0F1] text-[#B93440] hover:bg-[#FFD9DC] shrink-0"
                    title="Xóa lộ trình này"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Inline "Học lại từ đầu" New Start-Date Selector */}
        {isCompletedList && isRestarting && (
          <div className="mt-4 pt-4 border-t-2 border-dashed border-[#A8E6CF] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFF8E3]/80 p-4 rounded-2xl animate-pop-in">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <label className="text-xs sm:text-sm font-extrabold text-[#5C4033] inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#D9A526]" />
                Chọn ngày bắt đầu mới (không cần upload lại PDF):
              </label>
              <input
                type="date"
                value={restartDateInput}
                onChange={(e) => setRestartDateInput(e.target.value)}
                className="px-3.5 py-2 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
              />
            </div>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => setRestartingRoadmapId(null)}
                className="btn-cream px-3.5 py-2 text-xs"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => handleConfirmRestartRoadmap(rm)}
                className="btn-sage px-4 py-2 text-xs sm:text-sm"
              >
                🚀 Xác nhận học lại
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-[calc(100%-24px)] sm:w-full max-w-5xl mx-auto sm:px-4 pb-8 md:pb-24 pt-3 sm:pt-4">
      {/* Compact Frosted Glass Header + 3 Sub-tabs */}
      <div className="page-header-glass p-4 sm:p-5 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl glass-inset flex items-center justify-center shrink-0 text-[#265C46]">
              <MapIcon className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <h1 className="page-header-title font-display font-semibold text-lg sm:text-2xl truncate">
              Học theo lộ trình
            </h1>
            <InfoTooltip
              content={`AI đọc Mục lục sách PDF (5–10 trang đầu), dựng sẵn Ngày 1 và tạo lười các ngày sau · Đã lưu ${formatFileSize(totalStoredBytes)} trong IndexedDB`}
              position="bottom"
            />
          </div>

          {/* Template Library Trigger + Active Plan / Trial Countdown / Quota Pill */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowTemplateLibrary(true);
                refreshPublicTemplates({ autoClone: false });
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-extrabold border-2 border-violet-300 dark:border-violet-400/45 bg-violet-50 hover:bg-violet-100 dark:bg-violet-500/20 dark:hover:bg-violet-500/30 text-violet-900 dark:text-violet-100 transition-all hover:scale-[1.02] shrink-0"
              title="Xem kho Lộ trình mẫu công khai và thêm lại bất kỳ lộ trình nào bạn từng xóa"
            >
              <Library className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300 shrink-0" />
              <span>Thư viện Lộ trình mẫu</span>
              {publicTemplates.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-violet-600 text-white text-[10px] leading-none font-black">
                  {publicTemplates.length}
                </span>
              )}
            </button>

            {userAccess && (
              <button
                type="button"
                onClick={() => onOpenPricing?.(userAccess?.isPro ? 'premium' : 'pro')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold border transition-transform hover:scale-[1.02] shrink-0 ${
                  userAccess?.isPremium
                    ? 'bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-400/40'
                    : userAccess?.isPro
                      ? 'bg-amber-100/90 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/40'
                      : userAccess?.isTrialActive
                        ? 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/40'
                        : 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/40'
                }`}
              >
                {userAccess?.isPremium ? (
                  <>
                    <Gem className="w-3.5 h-3.5" />
                    <span>PREMIUM · Không giới hạn</span>
                  </>
                ) : userAccess?.isPro ? (
                  <>
                    <Crown className="w-3.5 h-3.5" />
                    <span>
                      PRO · {userAccess?.monthlyBooksCount ?? 0}/{userAccess?.monthlyBooksLimit ?? 12} cuốn/tháng
                    </span>
                  </>
                ) : userAccess?.isTrialActive ? (
                  <>
                    <Clock className="w-3.5 h-3.5" />
                    <span>{userAccess?.trialBadgeText || 'Trial 24h'}</span>
                  </>
                ) : isSoftLocked ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Dùng thử đã hết · Nâng cấp</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Miễn phí · Nâng cấp Pro</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Soft-Lock or Active Trial Notice */}
        {isSoftLocked && (
          <div className="mt-3.5 rounded-2xl border border-rose-300/80 dark:border-rose-400/35 bg-rose-50/90 dark:bg-rose-950/45 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 text-xs text-rose-900 dark:text-rose-200">
              <Lock className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
              <span className="font-semibold leading-relaxed">
                Gói Dùng thử 24h đã kết thúc. Bạn vẫn xem lại được toàn bộ lộ trình &amp; bài tập đã tạo; hãy nâng cấp Pro/Premium để tạo lộ trình mới hoặc mở khóa ngày tiếp theo.
              </span>
            </div>
            {onOpenPricing && (
              <button
                type="button"
                onClick={() => onOpenPricing('pro')}
                className="btn-pink px-3.5 py-1.5 text-xs shrink-0"
              >
                <Crown className="w-3.5 h-3.5" /> Nâng cấp Pro / Premium
              </button>
            )}
          </div>
        )}

        {isTrialActive && !isSoftLocked && (
          <div className="mt-3.5 rounded-2xl border border-sky-200 dark:border-sky-400/30 bg-sky-50/90 dark:bg-sky-950/45 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900 dark:text-sky-200">
            <span className="font-semibold">
              ✨ <strong>{userAccess?.trialBadgeText || 'Trial 24h'}</strong> · Tạo tối đa{' '}
              <strong>1 lộ trình sách mẫu</strong> (≤ {PLAN_CATALOG?.trial?.maxTrialPages ?? 20} trang / 25.000 ký tự, dựng trước {PLAN_CATALOG?.trial?.maxTrialDays ?? 3} ngày học mẫu). Đã dùng: {userAccess?.trial?.booksUsed || 0}/1 sách.
            </span>
            {onOpenPricing && (
              <button
                type="button"
                onClick={() => onOpenPricing('pro')}
                className="text-sky-700 dark:text-sky-300 font-extrabold hover:underline shrink-0"
              >
                Nâng cấp Pro →
              </button>
            )}
          </div>
        )}

        {/* 3 Compact Sub-tabs (Borderless Soft Tint, 44px touch height) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4">
          {[
            {
              id: 'active',
              label: `Đang học (${activeRoadmaps.length})`,
              icon: BookOpen,
              locked: false,
            },
            {
              id: 'create',
              label: 'Tạo lộ trình mới',
              icon: createQuota.allowed ? PlusCircle : Lock,
              locked: !createQuota.allowed,
            },
            {
              id: 'completed',
              label: `Đã xong (${completedRoadmaps.length})`,
              icon: Trophy,
              locked: false,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === 'create' && tab.locked) {
                    const msg = getCreateBlockedMessage(createQuota);
                    onNotify?.(msg, 'info');
                    onOpenPricing?.(
                      createQuota.reason === 'PRO_MONTHLY_BOOK_LIMIT' ? 'premium' : 'pro',
                      msg
                    );
                    return;
                  }
                  setSubTab(tab.id);
                }}
                className={`min-h-[44px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 ${
                  isSelected
                    ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                    : 'glass-inset text-[#5C4033] hover:bg-black/[0.06]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isSelected ? 'text-[#FFE28A]' : tab.locked ? 'text-rose-500' : 'text-[#D97A87]'
                  }`}
                  strokeWidth={1.75}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: LỘ TRÌNH ĐANG HỌC */}
      {subTab === 'active' && (
        <div className="space-y-4 animate-pop-in">
          {activeRoadmaps.length === 0 ? (
            <div className="card-pastel px-5 py-8 sm:p-10 text-center max-w-2xl mx-auto">
              <div className="flex justify-center mb-3.5">
                <MavisMascot size={64} mood="happy" />
              </div>
              <h3 className="font-display text-lg sm:text-xl font-semibold text-[#5C4033]">
                Bạn chưa có lộ trình nào đang học!
              </h3>
              <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                {createQuota.allowed
                  ? 'Hãy tải lên một cuốn sách PDF mới hoặc mở Thư viện Lộ trình mẫu để bắt đầu học ngay nhé.'
                  : 'Bạn có thể mở Thư viện Lộ trình mẫu miễn phí để học ngay, hoặc nâng cấp Pro / Dùng thử 24h để tự tải sách PDF của riêng bạn.'}
              </p>
              <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowTemplateLibrary(true);
                    refreshPublicTemplates({ autoClone: false });
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-2xl text-sm font-extrabold border-2 border-violet-300 dark:border-violet-400/45 bg-violet-50 hover:bg-violet-100 dark:bg-violet-500/20 dark:hover:bg-violet-500/30 text-violet-900 dark:text-violet-100 transition-all w-full sm:w-auto"
                >
                  <Library className="w-4 h-4" />
                  Thư viện Lộ trình mẫu{publicTemplates.length > 0 ? ` (${publicTemplates.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!createQuota.allowed) {
                      const msg = getCreateBlockedMessage(createQuota);
                      onNotify?.(msg, 'info');
                      onOpenPricing?.(
                        createQuota.reason === 'PRO_MONTHLY_BOOK_LIMIT' ? 'premium' : 'pro',
                        msg
                      );
                      return;
                    }
                    setSubTab('create');
                  }}
                  className="btn-primary-cta min-h-[48px] px-6 py-3 text-sm w-full sm:w-auto"
                >
                  {createQuota.allowed ? <PlusCircle className="w-4 h-4" /> : <Crown className="w-4 h-4" />}
                  {createQuota.allowed ? 'Tạo lộ trình mới ngay' : 'Mở khóa tạo lộ trình PDF'}
                </button>
              </div>
            </div>
          ) : (
            activeRoadmaps.map((rm) => renderCourseCard(rm, false))
          )}
        </div>
      )}

      {/* SUB-TAB 2: TẠO LỘ TRÌNH MỚI (Form -> "Phân tích sách" -> Preview Table -> "Xác nhận & Bắt đầu học") */}
      {subTab === 'create' && (
        <div className="space-y-6 animate-pop-in">
          {!draftPreview ? (
            <form onSubmit={handleAnalyzeBookForPreview} className="card-pastel p-5 sm:p-7 relative">
              {creatingStep && (
                <div className="absolute inset-0 z-20 rounded-2xl bg-[#FFFDF5]/94 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-pop-in">
                  <MavisMascot size={86} mood="thinking" className="animate-wiggle mb-3" />
                  <h3 className="font-display text-xl font-bold text-[#5C4033] mb-2">
                    Trợ lý Mavis AI đang phân tích cuốn sách của bạn...
                  </h3>
                  <p className="text-sm font-bold text-[#7D5D4E] max-w-md">{creatingStep}</p>
                  <div className="mt-4 inline-flex items-center gap-2 text-xs font-extrabold text-[#265C46] bg-[#EEFAF5] px-4 py-2 rounded-full border border-[#A8E6CF]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đọc nhanh 10 trang đầu (Mục lục) &amp; lập bảng xem trước
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 mb-5">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#5C4033] flex items-center gap-2">
                  <span className="w-9 h-9 rounded-2xl bg-[#FADADD] border border-[#EAB8BF] flex items-center justify-center">
                    <BookOpen className="w-5 h-5 text-[#5C4033]" />
                  </span>
                  Tạo lộ trình học từ sách PDF dày
                </h2>
              </div>

              {/* 1. PDF Upload Dropzone + Folder Upload (PDF + MP3) */}
              <div className="mb-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-sm font-extrabold text-[#5C4033]">
                    1. Sách PDF / Thư mục *
                  </label>
                  <Tooltip
                    content="Chọn cả thư mục sách (VD: Cambridge IELTS) để tự lọc PDF + toàn bộ file MP3 ghép đúng ngày Listening"
                    position="left"
                    wide
                  >
                    <button
                      type="button"
                      disabled={readingPdf || Boolean(creatingStep)}
                      onClick={() => folderInputRef.current?.click()}
                      className="btn-butter px-3.5 py-2 text-xs sm:text-sm"
                    >
                      <FolderOpen className="w-4 h-4" />
                      📂 Chọn thư mục sách
                    </button>
                  </Tooltip>
                  <input
                    ref={folderInputRef}
                    type="file"
                    webkitdirectory=""
                    directory=""
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        handleSelectFolderFiles(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                </div>

                {!pdfMeta ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const droppedFiles = Array.from(e.dataTransfer.files || []);
                      if (droppedFiles.length > 1) {
                        handleSelectFolderFiles(droppedFiles);
                      } else if (droppedFiles[0]) {
                        handleSelectPdfFile(droppedFiles[0]);
                      }
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`cursor-pointer rounded-3xl border-2 border-dashed p-6 sm:p-8 text-center transition-all ${
                      isDragging
                        ? 'border-[#5CC49E] bg-[#EEFAF5] scale-[1.01]'
                        : 'border-[#DEC9B3] bg-[#FFFDF5] hover:bg-[#FFF8E3]/70 hover:border-[#CCA98A]'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleSelectPdfFile(file);
                        e.target.value = '';
                      }}
                    />
                    {readingPdf ? (
                      <div className="flex flex-col items-center gap-2 py-2">
                        <Loader2 className="w-8 h-8 animate-spin text-[#D97A87]" />
                        <p className="text-sm font-extrabold text-[#5C4033]">
                          Đang đọc số trang &amp; ảnh bìa cuốn sách PDF...
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="w-12 h-12 mx-auto mb-2.5 rounded-2xl bg-[#FFF3CC] border-2 border-[#F2D57E] flex items-center justify-center shadow-tactile-butter">
                          <UploadCloud className="w-6 h-6 text-[#5C4033]" />
                        </div>
                        <p className="font-display font-bold text-sm sm:text-base text-[#5C4033]">
                          Kéo thả file PDF hoặc chọn thư mục sách
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-[#EEFAF5] border-2 border-[#A8E6CF] space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-14 h-20 rounded-xl border-2 border-[#8ADAB9] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                          {pdfMeta.coverThumb ? (
                            <img
                              src={pdfMeta.coverThumb}
                              alt={pdfMeta.fileName}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileText className="w-6 h-6 text-[#2E7D5E]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white text-[#265C46] border border-[#A8E6CF]">
                              <CheckCircle2 className="w-3 h-3" /> Sẵn sàng phân tích mục lục &amp; lưu IndexedDB
                            </span>
                            {folderName && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]">
                                <FolderOpen className="w-3 h-3" /> {folderName}
                              </span>
                            )}
                          </div>
                          <div className="font-extrabold text-sm sm:text-base text-[#5C4033] truncate">
                            {pdfMeta.fileName}
                          </div>
                          <div className="text-xs font-bold text-[#2E7D5E] mt-0.5">
                            {pdfMeta.numPages} trang · {formatFileSize(pdfMeta.fileSize)}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          setPdfMeta(null);
                          setFolderName('');
                          setFolderPdfCandidates([]);
                          setFolderAudioFiles([]);
                        }}
                        className="p-2 rounded-xl bg-white border border-[#FFD9DC] text-[#B93440] hover:bg-[#FFF0F1] shrink-0"
                        title="Chọn file PDF / thư mục khác"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* If folder had multiple PDFs, let user switch which PDF is the main book */}
                    {folderPdfCandidates.length > 1 && (
                      <div className="pt-2 border-t border-[#A8E6CF]/70 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-extrabold text-[#265C46]">
                          Chọn file PDF chính trong thư mục ({folderPdfCandidates.length} PDF):
                        </span>
                        <select
                          value={pdfMeta.fileName}
                          onChange={(e) => {
                            const chosen = folderPdfCandidates.find((p) => p.name === e.target.value);
                            if (chosen) handleSelectPdfFile(chosen);
                          }}
                          className="px-2.5 py-1 rounded-xl border border-[#8ADAB9] bg-white font-bold text-[#5C4033]"
                        >
                          {folderPdfCandidates.map((p, idx) => (
                            <option key={`${p.name}_${idx}`} value={p.name}>
                              {p.name} ({formatFileSize(p.size)})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {/* Folder Audio MP3 Summary Box (shown when folder contains audio files) */}
                {folderAudioFiles.length > 0 && (
                  <div className="p-4 rounded-2xl bg-[#FCE8EA]/65 border-2 border-[#E8B4BA] space-y-2.5 animate-pop-in">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-white border border-[#E8B4BA] flex items-center justify-center shrink-0">
                          <Headphones className="w-4 h-4 text-[#D97A87]" />
                        </span>
                        <div>
                          <div className="text-xs sm:text-sm font-black text-[#5C4033]">
                            🎧 Đã lọc {folderAudioFiles.length} file Audio MP3/M4A/WAV từ thư mục (
                            {formatFileSize(
                              folderAudioFiles.reduce((sum, a) => sum + (a.fileSize || 0), 0)
                            )}
                            )
                          </div>
                          <p className="text-[11px] font-semibold text-[#7D5D4E]">
                            AI sẽ đối chiếu tên các file này với Mục lục sách để tự động ghép vào đúng các ngày Listening!
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setFolderAudioFiles([])}
                        className="text-xs font-extrabold text-[#B93440] hover:underline shrink-0"
                      >
                        Bỏ danh sách Audio
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                      {folderAudioFiles.map((a, idx) => (
                        <span
                          key={`${a.fileName}_${idx}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-[#F2C8CE] text-[11px] font-bold text-[#5C4033]"
                        >
                          <Headphones className="w-3 h-3 text-[#D97A87] shrink-0" />
                          <span className="max-w-[200px] truncate">{a.fileName}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 2–5. Configuration Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="md:col-span-2">
                  <label
                    htmlFor="roadmap-title"
                    className="block text-sm font-extrabold text-[#5C4033] mb-1.5"
                  >
                    2. Tên lộ trình *
                  </label>
                  <input
                    id="roadmap-title"
                    type="text"
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    placeholder="Ví dụ: Chinh phục Cambridge IELTS 01 trong 30 ngày"
                    className="w-full px-4 py-3 rounded-2xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-sm sm:text-base font-bold text-[#5C4033] placeholder-[#B09788] focus:outline-none focus:border-[#E8B4BA] focus:bg-white"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="roadmap-start-date"
                    className="block text-sm font-extrabold text-[#5C4033] mb-1.5"
                  >
                    3. Ngày bắt đầu *
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#9B7B6B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="roadmap-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 rounded-2xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-sm sm:text-base font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA] focus:bg-white"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="roadmap-total-days"
                    className="block text-sm font-extrabold text-[#5C4033] mb-1.5"
                  >
                    4. Số ngày học *
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-[#9B7B6B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="roadmap-total-days"
                      type="number"
                      min={1}
                      max={365}
                      value={totalDays}
                      onChange={(e) => setTotalDays(e.target.value)}
                      className="w-full pl-10 pr-14 py-3 rounded-2xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-sm sm:text-base font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA] focus:bg-white"
                      required
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[#8C6D5D]">
                      ngày
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {DAY_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTotalDays(preset)}
                        className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border transition-all ${
                          Number(totalDays) === preset
                            ? 'bg-[#5C4033] text-[#FFFDF5] border-[#5C4033]'
                            : 'bg-[#FFF8E3] text-[#7D5D4E] border-[#EFE0B9] hover:bg-[#FFE28A]/60'
                        }`}
                      >
                        {preset} ngày
                      </button>
                    ))}
                    {pdfMeta?.numPages > 0 && (() => {
                      const rec = suggestRecommendedTotalDays(pdfMeta.numPages, studyWeekdays, 2);
                      return (
                        <button
                          type="button"
                          onClick={() => setTotalDays(rec)}
                          className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border transition-all ${
                            Number(totalDays) === rec
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                          }`}
                          title="Tự tính số ngày để trung bình mỗi buổi chỉ học 1–2 trang PDF"
                        >
                          ✨ Gợi ý: {rec} ngày (1–2 tr/buổi)
                        </button>
                      );
                    })()}
                  </div>
                </div>

                <div className="md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <label className="text-sm font-extrabold text-[#5C4033]">
                      5. Lịch học tuần *
                    </label>
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                      <button
                        type="button"
                        onClick={() => setStudyWeekdays([1, 2, 3, 4, 5, 6, 0])}
                        className="px-2.5 py-1 rounded-lg bg-[#FFF8E3] hover:bg-[#FFE28A]/60 text-[#5C4033] border border-[#EFE0B9]"
                      >
                        Cả tuần
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudyWeekdays([1, 2, 3, 4, 5])}
                        className="px-2.5 py-1 rounded-lg bg-[#FFF8E3] hover:bg-[#FFE28A]/60 text-[#5C4033] border border-[#EFE0B9]"
                      >
                        Thứ 2 – Thứ 6
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudyWeekdays([1, 3, 5])}
                        className="px-2.5 py-1 rounded-lg bg-[#FFF8E3] hover:bg-[#FFE28A]/60 text-[#5C4033] border border-[#EFE0B9]"
                      >
                        T2 · T4 · T6
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                    {WEEKDAYS.map((day) => {
                      const active = studyWeekdays.includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => toggleWeekday(day.id)}
                          className={`py-3 px-2 rounded-2xl border-2 text-center transition-all active:translate-y-[2px] ${
                            active
                              ? 'bg-[#FADADD] border-[#E08A95] text-[#5C4033] shadow-[0_3px_0_0_#E08A95]'
                              : 'bg-[#FFFDF5] border-[#E5D4C0] text-[#9B7B6B] hover:bg-[#FFF8E3]'
                          }`}
                        >
                          <div className="text-sm font-black">{day.short}</div>
                          <div className="text-[10px] font-bold mt-0.5 opacity-85">{day.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Optional Single Book-Level MP3 Audio (only shown if user uploaded a single PDF without folder MP3s) */}
                {folderAudioFiles.length === 0 && (
                  <div className="md:col-span-2 p-4 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2] space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-xl bg-[#FFF3CC] border border-[#F2D57E] flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4 text-[#5C4033]" />
                      </span>
                      <div>
                        <label className="block text-sm font-extrabold text-[#5C4033]">
                          6. Thêm file nghe MP3 / M4A / WAV riêng (Tùy chọn)
                        </label>
                        <p className="text-[11px] text-[#8C6D5D]">
                          Mẹo: Nếu sách có nhiều file nghe (VD: Cambridge IELTS), hãy dùng nút &ldquo;📂 Chọn nguyên thư mục sách (PDF + MP3)&rdquo; ở mục 1 để AI tự ghép từng file vào đúng ngày!
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => bookAudioFileRef.current?.click()}
                        className="btn-pink px-3.5 py-2.5 text-xs shrink-0"
                      >
                        <Headphones className="w-4 h-4" />
                        Chọn file MP3 / M4A / WAV từ máy
                      </button>
                      <input
                        ref={bookAudioFileRef}
                        type="file"
                        accept={ACCEPTED_AUDIO_EXTENSIONS}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            if (!isSupportedAudioFile(f)) {
                              onNotify?.('Vui lòng chọn file âm thanh MP3, M4A hoặc WAV nhé!', 'error');
                            } else {
                              setBookAudioFile(f);
                              setBookAudioUrl('');
                              onNotify?.(`Đã chọn Audio tổng "${f.name}" (${formatFileSize(f.size)})! 🎧`, 'success');
                            }
                          }
                          e.target.value = '';
                        }}
                      />

                      {bookAudioFile && (
                        <div className="inline-flex items-center gap-2 bg-[#EEFAF5] px-3 py-1.5 rounded-xl text-xs font-extrabold text-[#265C46] border border-[#A8E6CF]">
                          <Headphones className="w-3.5 h-3.5" />
                          <span className="max-w-[240px] truncate">{bookAudioFile.name}</span>
                          <span className="opacity-75">({formatFileSize(bookAudioFile.size)})</span>
                          <button
                            type="button"
                            onClick={() => setBookAudioFile(null)}
                            className="text-[#B93440]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 p-4 rounded-2xl bg-[#FFF8E3]/80 border-2 border-[#EFE0B9] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs sm:text-sm text-[#5C4033] space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#D9A526]" />
                    Dự kiến phân bổ lộ trình:
                  </div>
                  <p className="text-[#7D5D4E] font-semibold">
                    AI sẽ tách bài vào{' '}
                    <strong className="text-[#5C4033]">{previewStudyDates.length} buổi học</strong>{' '}
                    {previewStudyDates.length > 0 && (
                      <>
                        ({formatDateVi(previewStudyDates[0].date)} →{' '}
                        {formatDateVi(previewStudyDates[previewStudyDates.length - 1].date)})
                      </>
                    )}{' '}
                    để bạn xem trước rồi mới xác nhận.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={Boolean(creatingStep) || readingPdf}
                  className="btn-pink px-6 py-3.5 text-sm sm:text-base shrink-0 w-full sm:w-auto"
                >
                  <Sparkles className="w-4 h-4" />
                  Phân tích sách
                </button>
              </div>
            </form>
          ) : (
            /* STEP 1B: PREVIEW TABLE BEFORE CONFIRMING */
            <div className="card-pastel p-5 sm:p-7 space-y-5 animate-pop-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EFE2D2]">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] mb-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    {draftPreview.usedAiSplit
                      ? 'Trợ lý Mavis AI đã tách theo Mục lục sách'
                      : 'Lịch chia trang dự kiến'}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#5C4033]">
                    Xem trước lịch chia dự kiến: {draftPreview.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#7D5D4E] font-semibold mt-0.5">
                    Tổng cộng <strong>{draftPreview.sessions.length} ngày học</strong> · Môn:{' '}
                    <strong>{draftPreview.subject}</strong> · {pdfMeta?.numPages} trang
                    {draftPreview.folderAudioCount > 0 && (
                      <>
                        {' '}
                        · 🎧 Đã ghép <strong>{draftPreview.folderAudioCount} file MP3</strong> vào{' '}
                        <strong>{draftPreview.matchedListeningDays} buổi Listening</strong>
                      </>
                    )}
                    {draftPreview.folderAudioCount === 0 &&
                      (bookAudioFile || bookAudioUrl.trim()) &&
                      ' · 🎧 Kèm Audio tổng'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!draftPreview.isTrialSample &&
                    draftPreview.sessions.length > 0 &&
                    (draftPreview.effectivePages || pdfMeta?.numPages || 0) /
                      draftPreview.sessions.length >
                      2.5 && (
                      <button
                        type="button"
                        onClick={handleExpandDraftToBiteSized}
                        disabled={confirmingRoadmap}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                        title="Tự động giãn số buổi để tránh dồn 5–6 trang vào một ngày học"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Giãn lịch (≤ 2 trang/buổi)
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setDraftPreview(null)}
                    disabled={confirmingRoadmap}
                    className="btn-cream px-4 py-2 text-xs shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Chỉnh sửa thông số
                  </button>
                </div>
              </div>

              {/* Scrollable Preview Table */}
              <div className="rounded-2xl border-2 border-[#EFE2D2] overflow-hidden bg-[#FFFDF5]">
                <div className="max-h-[420px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-[#FFF3CC] text-[#5C4033] text-xs font-black uppercase border-b-2 border-[#EFE0B9]">
                      <tr>
                        <th className="py-3 px-3.5 w-24">Buổi</th>
                        <th className="py-3 px-3.5 w-44">Ngày học</th>
                        <th className="py-3 px-3.5">Bài học dự kiến (có thể sửa tên)</th>
                        {draftPreview.folderAudioCount > 0 && (
                          <th className="py-3 px-3.5 w-52">🎧 Audio AI tự ghép</th>
                        )}
                        <th className="py-3 px-3.5 w-28 text-right">Trang PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE2D2] text-xs sm:text-sm">
                      {draftPreview.sessions.map((s, idx) => (
                        <tr key={s.sessionIndex} className="hover:bg-[#FFF8E3]/60">
                          <td className="py-2.5 px-3.5 font-black text-[#5C4033] whitespace-nowrap">
                            Ngày {s.sessionIndex}
                          </td>
                          <td className="py-2.5 px-3.5 font-bold text-[#7D5D4E] whitespace-nowrap">
                            {s.weekdayLabel}, {formatDateVi(s.date)}
                          </td>
                          <td className="py-2.5 px-3.5">
                            <input
                              type="text"
                              value={s.unitTitle}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftPreview((prev) => {
                                  if (!prev) return prev;
                                  const next = [...prev.sessions];
                                  next[idx] = { ...next[idx], unitTitle: val };
                                  return { ...prev, sessions: next };
                                });
                              }}
                              className="w-full px-2.5 py-1 rounded-lg border border-transparent hover:border-[#E5D4C0] focus:border-[#E8B4BA] bg-transparent focus:bg-white font-bold text-[#5C4033] focus:outline-none"
                            />
                            {s.summary && (
                              <div className="text-[11px] text-[#8C6D5D] px-2.5 mt-0.5 line-clamp-1">
                                <SavedKeywordHighlighter text={s.summary} />
                              </div>
                            )}
                          </td>
                          {draftPreview.folderAudioCount > 0 && (
                            <td className="py-2.5 px-3.5">
                              {Array.isArray(s.matched_audio_files) &&
                              s.matched_audio_files.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {s.matched_audio_files.map((af, aIdx) => (
                                    <span
                                      key={`${af}_${aIdx}`}
                                      title={af}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FCE8EA] border border-[#F2C8CE] text-[10px] font-extrabold text-[#5C4033] max-w-[180px] truncate"
                                    >
                                      <Headphones className="w-3 h-3 text-[#D97A87] shrink-0" />
                                      <span className="truncate">{af}</span>
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[11px] font-semibold text-[#B09788]">
                                  — (Không cần audio)
                                </span>
                              )}
                            </td>
                          )}
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            <span className="inline-block px-2.5 py-0.5 rounded-lg bg-white border border-[#EFE2D2] font-extrabold text-xs text-[#265C46]">
                              Tr. {s.startPage} – {s.endPage}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Confirm & Start Learning Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <p className="text-xs text-[#8C6D5D] font-semibold">
                  Bấm xác nhận sẽ lưu file PDF gốc (và Audio tổng nếu có) vào <strong>IndexedDB</strong> và mở thẳng Timeline ngày học!
                </p>
                <div className="flex items-center gap-2.5 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={confirmingRoadmap}
                    onClick={() => setDraftPreview(null)}
                    className="btn-cream px-4 py-3 text-xs sm:text-sm"
                  >
                    Quay lại sửa
                  </button>
                  <button
                    type="button"
                    disabled={confirmingRoadmap}
                    onClick={handleConfirmDraftRoadmap}
                    className="btn-sage px-6 py-3 text-sm sm:text-base flex-1 sm:flex-initial"
                  >
                    {confirmingRoadmap ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Đang lưu vào IndexedDB...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Xác nhận &amp; Bắt đầu học
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: LỘ TRÌNH ĐÃ XONG (100%) */}
      {subTab === 'completed' && (
        <div className="space-y-4 animate-pop-in">
          {completedRoadmaps.length === 0 ? (
            <div className="card-pastel p-10 text-center">
              <div className="flex justify-center mb-3">
                <MavisMascot size={74} mood="happy" />
              </div>
              <h3 className="font-display text-xl font-bold text-[#5C4033]">
                Chưa có lộ trình nào hoàn thành 100%
              </h3>
              <p className="text-sm text-[#8C6D5D] mt-1.5 max-w-md mx-auto">
                Khi bạn chinh phục hết 100% các buổi học trong một cuốn sách, lộ trình đó sẽ tự động được vinh danh tại đây! 🏆
              </p>
              {activeRoadmaps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSubTab('active')}
                  className="btn-sage px-5 py-2.5 text-sm mt-5"
                >
                  Quay lại lộ trình đang học ({activeRoadmaps.length})
                </button>
              )}
            </div>
          ) : (
            completedRoadmaps.map((rm) => renderCourseCard(rm, true))
          )}
        </div>
      )}

      {/* MODAL: CHIA SẺ LỘ TRÌNH LÊN CỘNG ĐỒNG */}
      <ShareCommunityModal
        open={Boolean(shareModalTarget)}
        type="roadmap"
        initialTitle={shareModalTarget?.existingPost?.title || shareModalTarget?.roadmap?.title || ''}
        initialDescription={
          shareModalTarget?.existingPost?.description ||
          (shareModalTarget?.roadmap
            ? `${shareModalTarget.roadmap.subject || 'Tổng hợp'} • ${
                shareModalTarget.roadmap.sessions?.length || 0
              } buổi học • ${shareModalTarget.roadmap.totalPages || 1} trang`
            : '')
        }
        initialTags={
          shareModalTarget?.existingPost?.tags ||
          (shareModalTarget?.roadmap?.subject ? [shareModalTarget.roadmap.subject] : [])
        }
        initialIsDefaultTemplate={Boolean(shareModalTarget?.defaultTemplateChecked)}
        isUpdating={Boolean(shareModalTarget?.existingPost)}
        isAdminUser={isAdminUser}
        submitting={shareSubmitting}
        progressMessage={shareProgressMsg}
        onClose={() => setShareModalTarget(null)}
        onSubmit={handleSubmitShareRoadmap}
      />

      {/* MODAL: THƯ VIỆN LỘ TRÌNH MẪU (Portal z-[9992] so every user can browse & manually add/re-add templates anytime) */}
      {showTemplateLibrary &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9992] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setShowTemplateLibrary(false)}
          >
            <div
              className="w-full sm:max-w-2xl max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-2 border-violet-200 dark:border-violet-400/35 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/70 bg-gradient-to-r from-violet-50 via-fuchsia-50/60 to-amber-50/60 dark:from-violet-950/70 dark:via-slate-900 dark:to-slate-900 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white flex items-center justify-center shadow-sm shrink-0">
                    <Library className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                      Thư viện Lộ trình mẫu
                    </h3>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Các lộ trình chuẩn do Thamie tuyển chọn — thêm lại bất cứ lúc nào từ 0%.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={loadingTemplates}
                    onClick={() => refreshPublicTemplates({ autoClone: false })}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                    title="Tải lại danh sách mẫu"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingTemplates ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTemplateLibrary(false)}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                    aria-label="Đóng Thư viện Lộ trình mẫu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
                {loadingTemplates && publicTemplates.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-7 h-7 animate-spin text-violet-500" />
                    <span className="text-sm font-bold">Đang tải danh sách Lộ trình mẫu...</span>
                  </div>
                ) : publicTemplates.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <div className="flex justify-center">
                      <MavisMascot size={62} mood="happy" />
                    </div>
                    <h4 className="font-display text-base font-bold text-slate-800 dark:text-slate-100">
                      Chưa có Lộ trình mẫu nào được xuất bản
                    </h4>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      {isAdminUser
                        ? 'Với quyền Quản trị viên, bạn hãy bấm "Thêm vào Lộ trình mẫu" ngay trên thẻ lộ trình của bạn để chia sẻ cho mọi học viên nhé!'
                        : 'Quản trị viên sẽ sớm cập nhật các lộ trình học mẫu chất lượng tại đây.'}
                    </p>
                  </div>
                ) : (
                  publicTemplates.map((tpl) => {
                    const isOwnSource = Boolean(
                      tpl.sourceRoadmapId && roadmaps.some((r) => r.id === tpl.sourceRoadmapId)
                    );
                    const existingClone = roadmaps.find(
                      (r) => r.sourceTemplateId === tpl.templateId || r.templateId === tpl.templateId
                    );
                    const wasDismissed = dismissedTemplateIds.includes(tpl.templateId);

                    return (
                      <div
                        key={tpl.templateId}
                        className="p-4 rounded-2xl border-2 border-slate-200/90 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-500/25 text-violet-800 dark:text-violet-200">
                              {tpl.subject || 'Tổng hợp'}
                            </span>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200">
                              {tpl.totalDays || tpl.data?.sessions?.length || 0} buổi học
                            </span>
                            {tpl.cachedLessonsCount > 0 && (
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200">
                                ⚡ {tpl.cachedLessonsCount} bài tập mở ngay
                              </span>
                            )}
                            {wasDismissed && !existingClone && !isOwnSource && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                Đã xóa trước đó
                              </span>
                            )}
                          </div>

                          <h4 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                            {tpl.title}
                          </h4>
                          {tpl.description && (
                            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-2">
                              {tpl.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isOwnSource ? (
                            <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-extrabold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-400/35">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Bản gốc của bạn
                            </span>
                          ) : existingClone ? (
                            <button
                              type="button"
                              onClick={() => handleManualAddTemplate(tpl)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Đã có · Mở học
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleManualAddTemplate(tpl)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 text-white shadow-sm transition-all active:scale-[0.98]"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              {wasDismissed ? 'Thêm lại vào lộ trình' : 'Thêm vào lộ trình'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
