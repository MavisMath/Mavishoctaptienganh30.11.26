import React, { useState, useEffect, useRef, useMemo } from 'react';
import confetti from 'canvas-confetti';
import {
  Eye,
  EyeOff,
  Lightbulb,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  RefreshCw,
  Sparkles,
  Award,
  ZoomIn,
  ZoomOut,
  FileText,
  Loader2,
  HelpCircle,
  Wand2,
  BookOpen,
  ArrowLeft,
  Keyboard,
  Check,
  UserRound,
  Languages,
  ShieldCheck,
  BookMarked,
  Image as ImageIcon,
  Volume2,
  Plus,
  BookmarkCheck,
  BookmarkPlus,
  Headphones,
  FileDown,
  FolderOpen,
  Upload,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import SavedKeywordHighlighter from './SavedKeywordHighlighter';
import { playTap, playSuccess, playError, playCelebration } from '../utils/soundEffects';
import ListeningAudioPlayer from './ListeningAudioPlayer';
import SaveVocabModal from './SaveVocabModal';
import {
  gradeTranslationWithAI,
  verifyAndExplainWithRag,
  generateDeepDiveExercises,
  generateMcqOptionsForLegacyItem,
  translateMcqExplanationOnDemand,
} from '../services/geminiService';
import {
  saveLessonPageImagesToCloud,
  loadLessonPageImagesFromCloud,
} from '../services/userDataService';
import {
  compressImageDataUrlForCloud,
  parseImageFile,
  extractClipboardImages,
  loadPdfDocument,
  extractPdfPageRangeForExercise,
} from '../utils/fileParser';
import { checkAiQuota } from '../utils/planEntitlements';
import { buildSharedQuizUrl, copyTextToClipboard } from '../utils/shareLink';
import { speakVocabulary } from '../utils/vocabAudio';
import { LANG_META } from '../utils/speechHelper';
import {
  ACCEPTED_AUDIO_EXTENSIONS,
  isSupportedAudioFile,
  isListeningLessonTitle,
} from '../utils/audioHelper';
import {
  saveAudioFileToDB,
  deleteAudioFileFromDB,
  formatFileSize,
} from '../utils/indexedDbHelper';
import {
  loadExerciseDraft,
  saveExerciseDraft,
  clearExerciseDraft,
} from '../utils/sessionDraftStore';
import { sanitizeWorksheetFillInBlanks } from '../utils/fillBlankValidator';

/**
 * Removes redundant leading option prefixes ("A. ", "B) ", "C: ", "D- ") before rendering MCQ text
 * because each option card already displays a round A/B/C/D badge on the left.
 */
function formatCleanMcqOptionText(rawOption) {
  const raw = String(rawOption || '').trim();
  const cleaned = raw.replace(/^[A-Da-d][\.\)\:\-]\s*/, '').trim();
  if (cleaned) return cleaned;
  if (/^[A-Da-d][\.\)\:\-]?$/.test(raw)) {
    return 'Xem hình ở Ảnh PDF gốc bên trái';
  }
  return raw;
}

/**
 * Ensures the Reading Text tab ALWAYS matches the exact extracted text of the active chunk / PDF pages
 * (`pdfStartPage..pdfEndPage`) — applies to BOTH Roadmap days AND Tab Làm bài uploaded PDFs,
 * preventing AI-hallucinated Introduction text or mismatched pages from ever showing in the left column.
 */
function resolveSynchronizedReadingText(docRecord, isListeningDoc) {
  const sourceText = String(docRecord?.sourcePreview?.text || '').trim();
  const aiPassage = String(docRecord?.worksheet?.reading_passage_text || '').trim();

  if (!sourceText) return aiPassage;
  if (!aiPassage) return sourceText;
  // For Listening lessons (especially roadmap PDF pages), always show the exact extracted text of pdfStartPage..pdfEndPage
  if (isListeningDoc) return sourceText;

  // Guard against Introduction / Table-of-Contents drift when the actual selected PDF pages are NOT Introduction
  const introRe = /\b(introduction|table of contents|about this book|how to use this book)\b/i;
  if (introRe.test(aiPassage.slice(0, 260)) && !introRe.test(sourceText.slice(0, 260))) {
    return sourceText;
  }

  // Verify token overlap between AI's reading_passage_text and the exact extracted PDF/chunk source text
  const tokenize = (s) =>
    new Set(
      String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9à-ỹ\s]/gi, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 5)
    );
  const aiTokens = tokenize(aiPassage);
  const srcTokens = tokenize(sourceText);
  if (aiTokens.size === 0 || srcTokens.size === 0) return sourceText;

  let shared = 0;
  for (const w of aiTokens) {
    if (srcTokens.has(w)) shared += 1;
  }
  const overlapRatio = shared / Math.min(aiTokens.size, srcTokens.size);
  // If AI passage drifted to a different page/chunk (< 22% overlap with exact source pages), force exact sourcePreview.text!
  return overlapRatio >= 0.22 ? aiPassage : sourceText;
}

function resolveExerciseDraftState(doc) {
  const baseAnswers = doc?.userAnswers || {};
  const baseHints = doc?.hintLevels || {};
  const baseAssisted = doc?.assistedItems || {};
  if (!doc?.id || doc?.gradedResult) {
    return {
      userAnswers: baseAnswers,
      hintLevels: baseHints,
      assistedItems: baseAssisted,
    };
  }
  const savedDraft = loadExerciseDraft(doc.id);
  if (!savedDraft) {
    return {
      userAnswers: baseAnswers,
      hintLevels: baseHints,
      assistedItems: baseAssisted,
    };
  }
  return {
    userAnswers: { ...baseAnswers, ...savedDraft.userAnswers },
    hintLevels: { ...baseHints, ...savedDraft.hintLevels },
    assistedItems: { ...baseAssisted, ...savedDraft.assistedItems },
  };
}

/**
 * Safely renders **bold** markdown fragments as highlighted pastel spans
 * (used in context_en and passage_translation_vi).
 */
function renderRichBoldText(text) {
  if (!text) return null;
  const segments = String(text).split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    const match = /^\*\*([^*]+)\*\*$/.exec(seg);
    if (!match) return <React.Fragment key={idx}>{seg}</React.Fragment>;
    return (
      <strong
        key={idx}
        data-no-vocab-highlight="true"
        className="font-black text-amber-950 dark:text-amber-200 bg-amber-200/80 dark:bg-amber-500/25 px-1.5 py-0.5 rounded-md border border-amber-300/90 dark:border-amber-400/35 mx-0.5"
      >
        {match[1]}
      </strong>
    );
  });
}

function normalizeAnswer(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/[.!?,;:]+$/g, '');
}

function checkObjectiveMatch(userValue, item) {
  const normUser = normalizeAnswer(userValue);
  if (!normUser) return false;

  const candidates = [item.correct_answer, ...(item.acceptable_variants || [])]
    .map(normalizeAnswer)
    .filter(Boolean);

  if (candidates.includes(normUser)) return true;

  // For multiple choice, also match if user picked option text that begins with "A. ..." or matches stripped prefix
  const stripPrefix = (s) => s.replace(/^[a-d][.)]\s*/i, '').trim();
  const strippedUser = stripPrefix(normUser);
  return candidates.some((c) => stripPrefix(c) === strippedUser);
}

function evaluateTranslationLocally(userAnswer, item) {
  const normUser = normalizeAnswer(userAnswer);
  if (!normUser) {
    return {
      score: 0,
      is_correct: false,
      grammar_issues: ['Bạn chưa nhập câu dịch nào.'],
      natural_suggestion: item.correct_answer,
      feedback_vi: 'Hãy thử viết bản dịch của riêng bạn rồi chấm lại nhé!',
      isLocalFallback: true,
    };
  }
  const refs = [item.correct_answer, ...(item.acceptable_variants || [])].filter(Boolean);
  let bestOverlap = 0;
  for (const ref of refs) {
    const refWords = new Set(normalizeAnswer(ref).split(' ').filter((w) => w.length > 2));
    const userWords = new Set(normUser.split(' ').filter((w) => w.length > 2));
    if (refWords.size === 0) continue;
    let matched = 0;
    refWords.forEach((w) => {
      if (userWords.has(w)) matched++;
    });
    bestOverlap = Math.max(bestOverlap, matched / refWords.size);
  }
  const score = Math.round(Math.min(10, Math.max(2, bestOverlap * 10)) * 2) / 2;
  return {
    score,
    is_correct: score >= 7,
    grammar_issues:
      score < 7
        ? ['So sánh nhanh theo từ khóa: còn một vài cụm từ chính khác so với đáp án tham khảo.']
        : [],
    natural_suggestion: item.correct_answer,
    feedback_vi:
      score >= 7
        ? 'Ý nghĩa rất sát với câu gốc rồi đó! Nhập Gemini API Key để AI nhận xét chi tiết sắc thái bản xứ hơn nữa nhé.'
        : 'Bạn đã nắm được một phần ý chính. Hãy đối chiếu với câu tham khảo và nhập Gemini API Key để Trợ lý Mavis AI chấm sắc thái chuẩn xác hơn nhé!',
    isLocalFallback: true,
  };
}

function fireCelebrationConfetti() {
  const colors = ['#FADADD', '#FFE28A', '#A8E6CF', '#FF8B94', '#5C4033'];
  confetti({
    particleCount: 75,
    spread: 70,
    origin: { y: 0.65 },
    colors,
  });
  window.setTimeout(() => {
    confetti({
      particleCount: 45,
      angle: 60,
      spread: 55,
      origin: { x: 0.1, y: 0.7 },
      colors,
    });
    confetti({
      particleCount: 45,
      angle: 120,
      spread: 55,
      origin: { x: 0.9, y: 0.7 },
      colors,
    });
  }, 240);
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const EXERCISE_TYPE_LABELS = {
  fill_in_blanks: { label: 'Điền vào chỗ trống', emoji: '✏️', bg: 'bg-[#FFF3CC] text-[#8F6500]' },
  multiple_choice: { label: 'Trắc nghiệm', emoji: '🔘', bg: 'bg-[#FCE8EA] text-[#9E424E]' },
  translation: { label: 'Dịch thuật & Tự luận', emoji: '🌐', bg: 'bg-[#EEFAF5] text-[#265C46]' },
  short_answer: { label: 'Trả lời ngắn', emoji: '💬', bg: 'bg-[#F3ECE6] text-[#5C4033]' },
};

export default function InteractiveExercise({
  documentRecord,
  isTabActive = true,
  apiKey,
  isAiReady,
  model,
  userAccess = null,
  flashcards = [],
  flashcardDecks = [],
  isStudentMode = false,
  isListeningLesson = false,
  authUserId = null,
  onRelinkPdfFile = null,
  onUpdateDocument,
  onExerciseGraded,
  onSaveFlashcard,
  onSaveVocabBatch,
  onGenerateRemix,
  isRemixing,
  onRegenerateExercise = null,
  isRegeneratingExercise = false,
  onBackToUpload,
  onOpenApiKeyModal,
  onOpenPricing,
  onAiUsageConsumed,
  roadmapSessions = [],
  currentSessionIndex = null,
  onMoveAudioToSession = null,
  onDetachAudio = null,
  onNotify,
}) {
  // Pre-render 1-to-1 Fill-in-the-Blank validation (guarantees sequential 1..N blanks, exact hints/answers, 0 ghost orphans)
  const worksheet = useMemo(
    () =>
      documentRecord?.worksheet
        ? sanitizeWorksheetFillInBlanks(documentRecord.worksheet, { preserveItemIds: true })
        : null,
    [documentRecord?.worksheet]
  );
  const sourcePreview = documentRecord?.sourcePreview;
  const isListeningDoc = Boolean(
    documentRecord?.lessonType === 'listening' ||
      isListeningLessonTitle(
        documentRecord?.sessionUnitTitle || worksheet?.title || '',
        '',
        documentRecord?.lessonType || ''
      )
  );
  const readingPassageText = resolveSynchronizedReadingText(documentRecord, isListeningDoc);
  const keyVocabulary = Array.isArray(worksheet?.key_vocabulary) ? worksheet.key_vocabulary : [];
  const hasOriginalImages = Boolean(sourcePreview?.images && sourcePreview.images.length > 0);
  const hasReadableText = Boolean(readingPassageText || (sourcePreview?.text || '').trim());
  const hasSourcePreview = Boolean(
    hasOriginalImages || hasReadableText || keyVocabulary.length > 0
  );

  const [showSourcePanel, setShowSourcePanel] = useState(hasSourcePreview);
  // For Listening lessons with original PDF images, open "Ảnh PDF gốc" by default so learners can see diagrams/pictures while listening!
  const [leftPanelTab, setLeftPanelTab] = useState(() => {
    if (isListeningDoc && hasOriginalImages) return 'original';
    return hasReadableText || keyVocabulary.length > 0 ? 'reading' : 'original';
  }); // 'reading' | 'original'
  const [readingFontSize, setReadingFontSize] = useState(16); // 14..20px
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [imageZoom, setImageZoom] = useState(100);

  const initialDraft = useMemo(
    () => resolveExerciseDraftState(documentRecord),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [userAnswers, setUserAnswers] = useState(() => initialDraft.userAnswers);
  const [hintLevels, setHintLevels] = useState(() => initialDraft.hintLevels);
  const [assistedItems, setAssistedItems] = useState(() => initialDraft.assistedItems);
  const [gradedResult, setGradedResult] = useState(documentRecord?.gradedResult || null);
  const [studentName, setStudentName] = useState(documentRecord?.studentName || '');
  const [isGeneratingDeepDive, setIsGeneratingDeepDive] = useState(false);
  const [repairingMcqItemId, setRepairingMcqItemId] = useState(null);
  const [translatingExpItemId, setTranslatingExpItemId] = useState(null);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const [openHintItemId, setOpenHintItemId] = useState(null);
  const [openExplanations, setOpenExplanations] = useState({});
  const [activeMcItemId, setActiveMcItemId] = useState(null);
  const [focusedBlankId, setFocusedBlankId] = useState(null);
  const [showSaveVocabModal, setShowSaveVocabModal] = useState(false);
  const [dismissVocabBanner, setDismissVocabBanner] = useState(false);
  const [isAiReadOpen, setIsAiReadOpen] = useState(false);
  const [isDraggingAudio, setIsDraggingAudio] = useState(false);
  const [savingQuickAudio, setSavingQuickAudio] = useState(false);
  const [relinkingPdfNow, setRelinkingPdfNow] = useState(false);
  const [uploadingPageImgNow, setUploadingPageImgNow] = useState(false);
  const [showPasteImageHint, setShowPasteImageHint] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [gradingStatusText, setGradingStatusText] = useState('');
  const [remixTheme, setRemixTheme] = useState('detective');

  const canvasRef = useRef(null);
  const quickAudioInputRef = useRef(null);
  const relinkPdfInputRef = useRef(null);
  const pageImageInputRef = useRef(null);
  const dragDepthRef = useRef(0);

  // Sync local state when switching between documents in SavedLibrary or Roadmap days (hydrating localStorage draft if ungraded)
  useEffect(() => {
    const resolved = resolveExerciseDraftState(documentRecord);
    setUserAnswers(resolved.userAnswers);
    setHintLevels(resolved.hintLevels);
    setAssistedItems(resolved.assistedItems);
    setGradedResult(documentRecord?.gradedResult || null);
    setStudentName(documentRecord?.studentName || '');
    setCopiedShareLink(false);
    setOpenHintItemId(null);
    setOpenExplanations({});
    setFocusedBlankId(null);
    setShowSaveVocabModal(false);
    setDismissVocabBanner(false);
    setIsAiReadOpen(false);
    setIsDraggingAudio(false);
    dragDepthRef.current = 0;
    setActiveImageIdx(0);
    setImageZoom(100);
    const nextIsListening = Boolean(
      documentRecord?.lessonType === 'listening' ||
        isListeningLessonTitle(
          documentRecord?.sessionUnitTitle || documentRecord?.worksheet?.title || '',
          '',
          documentRecord?.lessonType || ''
        )
    );
    const nextReadingText = resolveSynchronizedReadingText(documentRecord, nextIsListening);
    const nextHasReading = Boolean(
      nextReadingText ||
        (documentRecord?.sourcePreview?.text || '').trim() ||
        (documentRecord?.worksheet?.key_vocabulary || []).length > 0
    );
    const nextHasImages = Boolean(
      documentRecord?.sourcePreview?.images && documentRecord.sourcePreview.images.length > 0
    );
    setShowSourcePanel(nextHasReading || nextHasImages);
    setLeftPanelTab(
      nextIsListening && nextHasImages ? 'original' : nextHasReading ? 'reading' : 'original'
    );
  }, [
    documentRecord?.id,
    documentRecord?.regeneratedAt,
    sourcePreview?.pdfStartPage,
    sourcePreview?.pdfEndPage,
  ]);

  // Auto-hydrate cloud-synced visual page images (`lesson_page_images`) whenever a doc has `cloudPageImages` but no local `images`
  useEffect(() => {
    const refs = sourcePreview?.cloudPageImages;
    if (!documentRecord?.id || hasOriginalImages || !Array.isArray(refs) || refs.length === 0) {
      return undefined;
    }
    let cancelled = false;
    loadLessonPageImagesFromCloud(refs)
      .then((res) => {
        if (cancelled || !res?.images?.length) return;
        onUpdateDocument?.(documentRecord.id, {
          sourcePreview: {
            ...(sourcePreview || { type: 'pdf' }),
            images: res.images,
            pageNumbers:
              res.pageNumbers.length > 0 ? res.pageNumbers : sourcePreview?.pageNumbers || [],
            cloudTextOnly: false,
          },
          updatedAt: new Date().toISOString(),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentRecord?.id, hasOriginalImages, sourcePreview?.cloudPageImages?.length]);

  // Quick recovery #1: Relink local PDF directly from "Ảnh PDF gốc" tab without recreating roadmap or losing progress
  const handleQuickRelinkPdfFile = async (pdfFile) => {
    if (!pdfFile || relinkingPdfNow) return;
    if (pdfFile.type !== 'application/pdf' && !String(pdfFile.name || '').toLowerCase().endsWith('.pdf')) {
      onNotify?.('Vui lòng chọn đúng file định dạng .PDF nhé!', 'error');
      return;
    }
    setRelinkingPdfNow(true);
    try {
      if (onRelinkPdfFile) {
        await onRelinkPdfFile(pdfFile);
      } else {
        const expectedStart = Math.max(1, Number(sourcePreview?.pdfStartPage) || 1);
        const expectedEnd = Math.max(expectedStart, Number(sourcePreview?.pdfEndPage) || expectedStart);
        const { pdfDoc } = await loadPdfDocument(pdfFile, sourcePreview?.fileName || pdfFile.name);
        const freshSlice = await extractPdfPageRangeForExercise(pdfDoc, expectedStart, expectedEnd);
        onUpdateDocument?.(documentRecord.id, {
          sourcePreview: {
            ...(sourcePreview || { type: 'pdf' }),
            fileName: pdfFile.name,
            images: freshSlice.images,
            pageNumbers: freshSlice.pageNumbers,
            pdfStartPage: expectedStart,
            pdfEndPage: expectedEnd,
            cloudTextOnly: false,
          },
          updatedAt: new Date().toISOString(),
        });
        onNotify?.(`📂 Đã nạp lại ${freshSlice.images.length} trang ảnh từ "${pdfFile.name}"!`, 'success');
      }
      setActiveImageIdx(0);
      setShowPasteImageHint(false);
    } catch (err) {
      onNotify?.(err?.message || 'Không thể nạp lại file PDF này. Bạn kiểm tra lại file giúp mình nhé!', 'error');
    } finally {
      setRelinkingPdfNow(false);
    }
  };

  // Quick recovery #2: Upload or Ctrl+V paste compressed screenshot(s) directly onto this lesson & sync to `lesson_page_images`
  const handleAddLessonPageImages = async (rawDataUrls = []) => {
    const validUrls = (Array.isArray(rawDataUrls) ? rawDataUrls : []).filter(
      (u) => typeof u === 'string' && u.startsWith('data:image/')
    );
    if (validUrls.length === 0 || uploadingPageImgNow || !documentRecord?.id) return;

    setUploadingPageImgNow(true);
    try {
      const compressedList = await Promise.all(
        validUrls.map((u) => compressImageDataUrlForCloud(u, { maxWidth: 1000, quality: 0.72 }))
      );

      const prevImages = Array.isArray(sourcePreview?.images) ? sourcePreview.images : [];
      const prevPageNums = Array.isArray(sourcePreview?.pageNumbers) ? sourcePreview.pageNumbers : [];
      const baseStartPage = Number(sourcePreview?.pdfStartPage) || 1;
      const pagesToUpload = compressedList.map((imgData, idx) => {
        const assignedPage =
          prevImages.length === 0
            ? baseStartPage + idx
            : (prevPageNums[prevPageNums.length - 1] || baseStartPage + prevImages.length - 1) +
              1 +
              idx;
        return { pageNumber: assignedPage, imageData: imgData };
      });

      const mergedImages = [...prevImages, ...compressedList];
      const mergedPageNums = [
        ...prevPageNums,
        ...pagesToUpload.map((p) => p.pageNumber),
      ];

      let mergedCloudRefs = Array.isArray(sourcePreview?.cloudPageImages)
        ? [...sourcePreview.cloudPageImages]
        : [];
      if (authUserId) {
        const uploadedRefs = await saveLessonPageImagesToCloud({
          lessonKey: documentRecord.id,
          ownerUid: authUserId,
          pages: pagesToUpload,
          isPublic: false,
        });
        if (uploadedRefs.length > 0) {
          const byId = new Map(mergedCloudRefs.map((r) => [r.docId, r]));
          uploadedRefs.forEach((r) => byId.set(r.docId, r));
          mergedCloudRefs = Array.from(byId.values()).sort((a, b) => a.pageNumber - b.pageNumber);
        }
      }

      onUpdateDocument?.(documentRecord.id, {
        sourcePreview: {
          ...(sourcePreview || { type: 'pdf', fileName: worksheet?.title || 'Trang bài học' }),
          images: mergedImages,
          pageNumbers: mergedPageNums,
          ...(mergedCloudRefs.length > 0 ? { cloudPageImages: mergedCloudRefs } : {}),
          cloudTextOnly: false,
        },
        updatedAt: new Date().toISOString(),
      });

      setActiveImageIdx(prevImages.length);
      setShowPasteImageHint(false);
      playSuccess();
      onNotify?.(
        authUserId
          ? `🖼️ Đã nén nhẹ & lưu ${compressedList.length} ảnh trang học lên đám mây thành công!`
          : `🖼️ Đã thêm ${compressedList.length} ảnh trang học vào máy! (Đăng nhập để đồng bộ lên đám mây)`,
        'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể lưu ảnh trang học này.', 'error');
    } finally {
      setUploadingPageImgNow(false);
    }
  };

  const handleSelectPageImageFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) =>
      String(f?.type || '').startsWith('image/')
    );
    if (files.length === 0) {
      onNotify?.('Vui lòng chọn file ảnh (PNG, JPG, WebP) nhé!', 'error');
      return;
    }
    const parsed = await Promise.all(files.slice(0, 6).map((f) => parseImageFile(f)));
    await handleAddLessonPageImages(parsed.map((p) => p.dataUrl));
  };

  // Support instant Ctrl+V image pasting whenever tab "Ảnh PDF gốc" is open
  useEffect(() => {
    if (!isTabActive || leftPanelTab !== 'original') return undefined;
    const onWindowPaste = async (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const hasClipboardImage = items.some((it) => it.type && it.type.startsWith('image/'));
      if (!hasClipboardImage) return;
      e.preventDefault();
      try {
        const { images: pasted } = await extractClipboardImages(e.clipboardData);
        if (pasted.length > 0) {
          await handleAddLessonPageImages(pasted.map((p) => p.dataUrl));
        }
      } catch {
        // ignore clipboard error
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTabActive, leftPanelTab, documentRecord?.id, sourcePreview, authUserId, uploadingPageImgNow]);

  // All flattened items for progress & keyboard shortcut lookup
  const allItems = useMemo(() => {
    if (!worksheet?.sections) return [];
    return worksheet.sections.flatMap((sec) =>
      (sec.items || []).map((item) => ({
        ...item,
        section_id: sec.section_id,
        exercise_type: sec.exercise_type,
        section_instruction: sec.instruction,
      }))
    );
  }, [worksheet]);

  const mcItems = useMemo(
    () => allItems.filter((it) => it.exercise_type === 'multiple_choice'),
    [allItems]
  );

  // Default focus first MC item if present
  useEffect(() => {
    if (mcItems.length > 0 && !activeMcItemId) {
      setActiveMcItemId(mcItems[0].item_id);
    }
  }, [mcItems, activeMcItemId]);

  const persistProgress = (nextAnswers, nextHints, nextAssisted, nextGraded) => {
    if (documentRecord?.id) {
      if (nextGraded) {
        clearExerciseDraft(documentRecord.id);
      } else {
        saveExerciseDraft(documentRecord.id, {
          userAnswers: nextAnswers,
          hintLevels: nextHints,
          assistedItems: nextAssisted,
        });
      }
    }
    onUpdateDocument?.(documentRecord.id, {
      userAnswers: nextAnswers,
      hintLevels: nextHints,
      assistedItems: nextAssisted,
      gradedResult: nextGraded,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAnswerChange = (itemId, value) => {
    const nextAnswers = { ...userAnswers, [itemId]: value };
    setUserAnswers(nextAnswers);
    // If editing after grading, clear stale grade for smoother retry feel? Keep gradedResult until re-submit or reset, or allow re-grading directly.
    persistProgress(nextAnswers, hintLevels, assistedItems, gradedResult);
  };

  // Keyboard shortcuts 1-4 for active Multiple Choice card (ONLY when this Keep-Alive tab is currently visible!)
  useEffect(() => {
    if (!isTabActive || gradedResult) return undefined;

    const handleKeyDown = (e) => {
      if (!isTabActive || gradedResult) return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;

      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx === -1 || mcItems.length === 0) return;

      const currentMc = mcItems.find((it) => it.item_id === activeMcItemId) || mcItems[0];
      if (!currentMc || !currentMc.options?.[idx]) return;

      e.preventDefault();
      playTap();
      const chosenOption = currentMc.options[idx];
      const nextAnswers = { ...userAnswers, [currentMc.item_id]: chosenOption };
      setUserAnswers(nextAnswers);
      persistProgress(nextAnswers, hintLevels, assistedItems, gradedResult);

      // Advance focus to next MC item
      const currentIdx = mcItems.findIndex((it) => it.item_id === currentMc.item_id);
      if (currentIdx !== -1 && currentIdx < mcItems.length - 1) {
        setActiveMcItemId(mcItems[currentIdx + 1].item_id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTabActive, mcItems, activeMcItemId, userAnswers, hintLevels, assistedItems, gradedResult]);

  // 3-Tier Progressive Hint handler
  const handleHintClick = (item) => {
    const id = item.item_id;
    const currentLevel = hintLevels[id] || 0;

    // If popover is closed and user already unlocked hints, open it first; if already open, advance tier (up to 3)
    let nextLevel = currentLevel;
    if (openHintItemId !== id) {
      nextLevel = currentLevel === 0 ? 1 : currentLevel;
      setOpenHintItemId(id);
    } else if (currentLevel < 3) {
      nextLevel = currentLevel + 1;
    } else {
      setOpenHintItemId(null);
      return;
    }

    const nextHints = { ...hintLevels, [id]: nextLevel };
    let nextAssisted = assistedItems;
    let nextAnswers = userAnswers;

    if (nextLevel === 3) {
      nextAssisted = { ...assistedItems, [id]: true };
      if (!String(userAnswers[id] || '').trim()) {
        nextAnswers = { ...userAnswers, [id]: item.correct_answer };
        setUserAnswers(nextAnswers);
      }
      setAssistedItems(nextAssisted);
    }

    setHintLevels(nextHints);
    persistProgress(nextAnswers, nextHints, nextAssisted, gradedResult);
  };

  const advanceHintTier = (item) => {
    const id = item.item_id;
    const currentLevel = hintLevels[id] || 1;
    if (currentLevel >= 3) return;
    const nextLevel = currentLevel + 1;
    const nextHints = { ...hintLevels, [id]: nextLevel };
    let nextAssisted = assistedItems;
    let nextAnswers = userAnswers;

    if (nextLevel === 3) {
      nextAssisted = { ...assistedItems, [id]: true };
      if (!String(userAnswers[id] || '').trim()) {
        nextAnswers = { ...userAnswers, [id]: item.correct_answer };
        setUserAnswers(nextAnswers);
      }
      setAssistedItems(nextAssisted);
    }

    setHintLevels(nextHints);
    persistProgress(nextAnswers, nextHints, nextAssisted, gradedResult);
  };

  const toggleExplanation = (itemId) => {
    setOpenExplanations((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  };

  // Submit & Auto-Grade (with RAG Answer Key + Passage Cross-Check when available)
  const handleGradeExercise = async () => {
    if (!allItems.length) return;
    setIsGrading(true);
    setGradingStatusText('Trợ lý Mavis AI đang chấm điểm...');

    try {
      let effectiveWorksheet = worksheet;
      let ragVerifiedNow = Boolean(documentRecord?.ragVerified);
      let verifiedWithKey = Boolean(documentRecord?.verifiedWithAnswerKey);

      const hasRagContext = Boolean(
        documentRecord?.ragContext &&
          (documentRecord.ragContext.fullText ||
            documentRecord.ragContext.answerKeyContext ||
            documentRecord.ragContext.passageContext)
      );
      const missingDeepFields = allItems.some(
        (it) => !it.context_en || !it.context_vi || !it.analysis
      );
      const missingPassageTranslation = (worksheet.sections || []).some(
        (sec) => sec.passage_or_content?.trim() && !sec.passage_translation_vi?.trim()
      );

      // Cross-verify against full PDF/Word RAG context (Original Passage + Answer Key) before scoring
      if (isAiReady && !ragVerifiedNow && (hasRagContext || missingDeepFields || missingPassageTranslation)) {
        setGradingStatusText(
          hasRagContext
            ? 'Đang đối chiếu đáp án & ngữ cảnh gốc từ PDF (RAG)...'
            : 'Đang tạo giải thích chuyên sâu & bản dịch đoạn văn...'
        );
        try {
          const ragCheck = await verifyAndExplainWithRag({
            apiKey,
            model,
            worksheet,
            ragContext: documentRecord?.ragContext || null,
          });
          if (ragCheck?.worksheet) {
            effectiveWorksheet = ragCheck.worksheet;
            ragVerifiedNow = true;
            verifiedWithKey = Boolean(ragCheck.verifiedWithAnswerKey);
          }
        } catch (ragErr) {
          console.warn('[InteractiveExercise] RAG cross-check skipped gracefully:', ragErr);
        }
      }

      setGradingStatusText('Đang tổng hợp điểm số...');

      const effectiveItems = (effectiveWorksheet.sections || []).flatMap((sec) =>
        (sec.items || []).map((item) => ({
          ...item,
          section_id: sec.section_id,
          exercise_type: sec.exercise_type,
          section_instruction: sec.instruction,
        }))
      );

      const itemResults = {};
      const wrongItemsToLog = [];
      let correctCount = 0;

      // Run objective grading immediately, collect translation items for AI semantic grading
      const translationTasks = [];

      for (const item of effectiveItems) {
        const userAns = String(userAnswers[item.item_id] || '').trim();
        const isAssisted = Boolean(assistedItems[item.item_id]);

        if (item.exercise_type === 'translation') {
          translationTasks.push({ item, userAns, isAssisted });
        } else {
          const isMatch = checkObjectiveMatch(userAns, item);
          const isCorrect = isMatch;
          if (isCorrect) correctCount++;

          itemResults[item.item_id] = {
            isCorrect,
            isAssisted,
            userAnswer: userAns,
            correctAnswer: item.correct_answer,
          };

          if (!isCorrect) {
            wrongItemsToLog.push({
              item,
              userAnswer: userAns,
            });
          }
        }
      }

      // Grade translation items in parallel (grounded with RAG context)
      if (translationTasks.length > 0) {
        await Promise.all(
          translationTasks.map(async ({ item, userAns, isAssisted }) => {
            let evalData;
            if (userAns.length > 0) {
              try {
                evalData = await gradeTranslationWithAI({
                  apiKey,
                  model,
                  questionText: item.question_text,
                  referenceAnswer: item.correct_answer,
                  acceptableVariants: item.acceptable_variants,
                  userAnswer: userAns,
                  subject: effectiveWorksheet.subject,
                  ragContext: documentRecord?.ragContext || null,
                });
              } catch {
                evalData = evaluateTranslationLocally(userAns, item);
              }
            } else {
              evalData = evaluateTranslationLocally(userAns, item);
            }

            const isCorrect = Boolean(evalData.is_correct);
            if (isCorrect) correctCount++;

            itemResults[item.item_id] = {
              isCorrect,
              isAssisted,
              userAnswer: userAns,
              correctAnswer: item.correct_answer,
              translationEval: evalData,
            };

            if (!isCorrect) {
              wrongItemsToLog.push({
                item,
                userAnswer: userAns,
              });
            }
          })
        );
      }

      const totalCount = effectiveItems.length;
      const percent = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
      const assistedCount = Object.values(assistedItems).filter(Boolean).length;

      // XP Calculation
      let xpEarned = correctCount * 10;
      if (percent >= 80) xpEarned += 30;
      if (percent === 100 && assistedCount === 0) xpEarned += 20;

      const finalResult = {
        correctCount,
        totalCount,
        percent,
        assistedCount,
        xpEarned,
        verifiedWithAnswerKey: verifiedWithKey,
        gradedAt: new Date().toISOString(),
        items: itemResults,
      };

      setGradedResult(finalResult);
      setOpenHintItemId(null);

      // Auto-expand all fill_in_blanks items (and any wrong items) so rich breakdown displays right away
      const autoOpenExp = {};
      effectiveItems.forEach((item) => {
        if (item.exercise_type === 'fill_in_blanks' || !itemResults[item.item_id]?.isCorrect) {
          autoOpenExp[item.item_id] = true;
        }
      });
      setOpenExplanations(autoOpenExp);

      // Clear saved in-progress draft once exercise has been submitted & graded
      clearExerciseDraft(documentRecord?.id);

      onUpdateDocument?.(documentRecord.id, {
        worksheet: effectiveWorksheet,
        ragVerified: ragVerifiedNow,
        verifiedWithAnswerKey: verifiedWithKey,
        userAnswers,
        hintLevels,
        assistedItems,
        gradedResult: finalResult,
        updatedAt: new Date().toISOString(),
      });

      if (percent >= 80) {
        fireCelebrationConfetti();
      }
      if (percent >= 70) {
        playCelebration();
      } else if (correctCount > 0) {
        playSuccess();
      } else {
        playError();
      }

      onExerciseGraded?.({
        documentId: documentRecord.id,
        worksheetTitle: effectiveWorksheet.title,
        subject: effectiveWorksheet.subject,
        result: finalResult,
        wrongItems: wrongItemsToLog,
        xpEarned,
      });
    } finally {
      setIsGrading(false);
      setGradingStatusText('');
    }
  };

  const handleResetExercise = () => {
    clearExerciseDraft(documentRecord?.id);
    setUserAnswers({});
    setHintLevels({});
    setAssistedItems({});
    setGradedResult(null);
    setOpenHintItemId(null);
    setOpenExplanations({});
    persistProgress({}, {}, {}, null);
    onNotify?.('Đã làm mới bài tập! Chúc bạn chinh phục 100% nhé ✨', 'info');
  };

  const handleStudentNameChange = (value) => {
    setStudentName(value);
    onUpdateDocument?.(documentRecord.id, {
      studentName: value,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleShareQuiz = async () => {
    try {
      const shareUrl = buildSharedQuizUrl(worksheet);
      const ok = await copyTextToClipboard(shareUrl);
      if (ok) {
        setCopiedShareLink(true);
        onNotify?.('Đã copy link bài tập!', 'success');
        window.setTimeout(() => setCopiedShareLink(false), 2600);
      } else {
        window.prompt('Sao chép đường link bài tập bên dưới gửi cho học sinh:', shareUrl);
        onNotify?.('Đã tạo link bài tập!', 'info');
      }
    } catch (err) {
      onNotify?.(err?.message || 'Không thể tạo link chia sẻ bài tập lúc này.', 'error');
    }
  };

  const savedTermsSet = useMemo(
    () => new Set((flashcards || []).map((c) => String(c.word || c.term || '').trim().toLowerCase())),
    [flashcards]
  );

  const handleSaveKeyVocabItem = (vocabItem) => {
    if (!vocabItem?.term) return;
    const nowIso = new Date().toISOString();
    const meaningVi = vocabItem.meaning_vi || 'Từ vựng trọng tâm';
    onSaveFlashcard?.({
      id: `fc_kv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      word: vocabItem.term,
      term: vocabItem.term,
      lang: vocabItem.lang || worksheet?.detected_language || undefined,
      phonetic: vocabItem.phonetic || '',
      sinoVietnamese: vocabItem.sino_vietnamese || vocabItem.sinoVietnamese || '',
      partOfSpeech: vocabItem.part_of_speech || '',
      meaning_vi: meaningVi,
      meaning: meaningVi,
      explanation: vocabItem.example_vi
        ? `Từ trọng tâm trong bài "${worksheet?.title || ''}".`
        : 'Từ vựng trọng tâm trích xuất từ bài đọc.',
      example: vocabItem.example_sentence || '',
      exampleVi: vocabItem.example_vi || '',
      sourceTitle: worksheet?.title || 'Bài đọc Thamie Study',
      deckId: 'daily',
      deckName: 'Từ vựng học hàng ngày',
      deck_name: 'Từ vựng học hàng ngày',
      status: 'learning',
      srsLevel: 0,
      nextReviewAt: nowIso,
      createdAt: nowIso,
      created_at: nowIso,
    });
    onNotify?.(`Đã lưu từ "${vocabItem.term}" vào Thẻ ghi nhớ!`, 'success');
  };

  const handleSaveAllKeyVocab = () => {
    if (!keyVocabulary.length) return;
    let addedCount = 0;
    const nowIso = new Date().toISOString();
    keyVocabulary.forEach((v, idx) => {
      if (!savedTermsSet.has(v.term.trim().toLowerCase())) {
        addedCount++;
      }
      const meaningVi = v.meaning_vi || 'Từ vựng trọng tâm';
      onSaveFlashcard?.({
        id: `fc_kv_all_${Date.now()}_${idx}`,
        word: v.term,
        term: v.term,
        lang: v.lang || worksheet?.detected_language || undefined,
        phonetic: v.phonetic || '',
        sinoVietnamese: v.sino_vietnamese || v.sinoVietnamese || '',
        partOfSpeech: v.part_of_speech || '',
        meaning_vi: meaningVi,
        meaning: meaningVi,
        explanation: `Từ trọng tâm trong bài "${worksheet?.title || ''}".`,
        example: v.example_sentence || '',
        exampleVi: v.example_vi || '',
        sourceTitle: worksheet?.title || 'Bài đọc Thamie Study',
        deckId: 'daily',
        deckName: 'Từ vựng học hàng ngày',
        deck_name: 'Từ vựng học hàng ngày',
        status: 'learning',
        srsLevel: 0,
        nextReviewAt: nowIso,
        createdAt: nowIso,
        created_at: nowIso,
      });
    });
    onNotify?.(
      addedCount > 0
        ? `Đã lưu tất cả ${keyVocabulary.length} từ vựng trọng tâm vào Flashcard! ⭐`
        : 'Tất cả từ vựng trọng tâm này đều đã có trong Flashcard của bạn!',
      'success'
    );
  };

  const answeredCount = allItems.filter(
    (it) => String(userAnswers[it.item_id] || '').trim().length > 0
  ).length;
  const progressPercent =
    allItems.length > 0 ? Math.round((answeredCount / allItems.length) * 100) : 0;

  const isSharedRoadmapAudioId = (audioId) =>
    Boolean(documentRecord?.isRoadmapDay) ||
    /^rm_(?:.*_track_|book_audio_)/i.test(String(audioId || ''));

  const handleAttachAudioToDoc = (audioObj) => {
    const oldAudio = documentRecord?.audioAttachment;
    if (
      oldAudio?.kind === 'idb' &&
      oldAudio.audioId &&
      oldAudio.audioId !== audioObj?.audioId &&
      !isSharedRoadmapAudioId(oldAudio.audioId)
    ) {
      deleteAudioFileFromDB(oldAudio.audioId).catch(() => {});
    }
    const scopedAudio = audioObj
      ? {
          ...audioObj,
          lessonId: documentRecord.id,
          manualAssigned: true,
        }
      : null;
    onUpdateDocument?.(documentRecord.id, {
      audioAttachment: scopedAudio,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRemoveAudioFromDoc = () => {
    if (onDetachAudio) {
      onDetachAudio({ scope: 'all', track: null });
      return;
    }
    const oldAudio = documentRecord?.audioAttachment;
    if (oldAudio?.kind === 'idb' && oldAudio.audioId && !isSharedRoadmapAudioId(oldAudio.audioId)) {
      deleteAudioFileFromDB(oldAudio.audioId).catch(() => {});
    }
    onUpdateDocument?.(documentRecord.id, {
      audioAttachment: null,
      updatedAt: new Date().toISOString(),
    });
    onNotify?.('Đã gỡ file nghe khỏi bài tập.', 'info');
  };

  // "Tạo thêm bài tập đào sâu (+8 câu)" — strictly uses the active page/chunk text (never pulls earlier Introduction RAG pages!)
  const deepDiveSourceText = useMemo(() => {
    const parts = [
      (sourcePreview?.text || '').trim(),
      readingPassageText,
    ].filter(Boolean);
    if (parts.length > 0) {
      const unique = [];
      for (const p of parts) {
        if (!unique.some((u) => u.includes(p.slice(0, 120)))) unique.push(p);
      }
      return unique.join('\n\n');
    }
    return (worksheet?.sections || [])
      .map((s) => (s.passage_or_content || '').trim())
      .filter(Boolean)
      .join('\n\n');
  }, [sourcePreview?.text, readingPassageText, worksheet?.sections]);

  const handleGenerateDeepDive = async () => {
    if (isGeneratingDeepDive || !worksheet) return;
    if (!isAiReady) {
      onNotify?.('Vui lòng kết nối hoặc nhập Gemini API Key để sinh thêm câu hỏi đào sâu nhé!', 'info');
      onOpenApiKeyModal?.();
      return;
    }
    if (userAccess) {
      const quota = checkAiQuota(userAccess);
      if (!quota.allowed) {
        const msg = `Bạn đã dùng hết ${quota.limit} lượt AI hôm nay. Nâng cấp gói để tạo thêm bài tập đào sâu nhé!`;
        onNotify?.(msg, 'info');
        onOpenPricing?.(userAccess?.isPro ? 'premium' : 'pro', msg);
        return;
      }
    }
    if (!deepDiveSourceText) {
      onNotify?.('Bài này chưa có nội dung văn bản gốc để đào sâu thêm câu hỏi.', 'info');
      return;
    }

    setIsGeneratingDeepDive(true);
    try {
      const existingDeepBatches = (worksheet.sections || []).filter((s) =>
        /^deep\d+_/i.test(String(s.section_id || ''))
      ).length;
      const batchIndex = existingDeepBatches + 1;

      const { sections: newSections, key_vocabulary: extraVocab, addedCount } =
        await generateDeepDiveExercises({
          apiKey,
          model,
          lessonText: deepDiveSourceText,
          worksheet,
          batchIndex,
          targetCount: 8,
        });

      onAiUsageConsumed?.();

      // Merge any genuinely new vocabulary suggestions cleanly
      const prevVocab = Array.isArray(worksheet.key_vocabulary) ? worksheet.key_vocabulary : [];
      const seenTerms = new Set(prevVocab.map((v) => String(v?.term || '').trim().toLowerCase()));
      const mergedVocab = [
        ...prevVocab,
        ...(extraVocab || []).filter((v) => {
          const k = String(v?.term || '').trim().toLowerCase();
          if (!k || seenTerms.has(k)) return false;
          seenTerms.add(k);
          return true;
        }),
      ].slice(0, 18);

      const nextSections = [...(worksheet.sections || []), ...newSections];
      const nextWorksheet = {
        ...worksheet,
        sections: nextSections,
        key_vocabulary: mergedVocab,
      };
      const totalQuestionsNow = nextSections.reduce(
        (sum, s) => sum + (Array.isArray(s.items) ? s.items.length : 0),
        0
      );

      // Clear previous graded banner so learner can answer & grade including the brand-new questions
      setGradedResult(null);
      onUpdateDocument?.(documentRecord.id, {
        worksheet: nextWorksheet,
        userAnswers,
        hintLevels,
        assistedItems,
        gradedResult: null,
        updatedAt: new Date().toISOString(),
      });

      playSuccess();
      onNotify?.(
        `✨ Đã bổ sung thêm ${addedCount} câu hỏi đào sâu mới (tổng ${totalQuestionsNow} câu)!`,
        'success'
      );
    } catch (err) {
      onNotify?.(
        err?.message || 'Trợ lý Mavis AI chưa thể tạo thêm câu hỏi đào sâu lúc này. Thử lại sau nhé!',
        'error'
      );
    } finally {
      setIsGeneratingDeepDive(false);
    }
  };

  // Helper: patches a single item inside `worksheet.sections` and persists immediately to IndexedDB + Cloud
  const patchWorksheetItemById = (itemId, patchFields) => {
    if (!worksheet || !itemId || !patchFields) return;
    const nextSections = (worksheet.sections || []).map((sec) => ({
      ...sec,
      items: (sec.items || []).map((it) =>
        it.item_id === itemId ? { ...it, ...patchFields } : it
      ),
    }));
    const nextWorksheet = { ...worksheet, sections: nextSections };
    onUpdateDocument?.(documentRecord.id, {
      worksheet: nextWorksheet,
      updatedAt: new Date().toISOString(),
    });
  };

  // Legacy repair: regenerate 4 A/B/C/D options via AI for an old cached MCQ item missing `options`
  const handleRepairLegacyMcqOptions = async (item) => {
    if (!item || repairingMcqItemId === item.item_id) return;
    if (!isAiReady) {
      onNotify?.('Vui lòng kết nối hoặc nhập Gemini API Key để tạo lại 4 đáp án nhé!', 'info');
      onOpenApiKeyModal?.();
      return;
    }
    if (userAccess) {
      const quota = checkAiQuota(userAccess);
      if (!quota.allowed) {
        const msg = `Bạn đã dùng hết ${quota.limit} lượt AI hôm nay. Nâng cấp gói để tiếp tục nhé!`;
        onNotify?.(msg, 'info');
        onOpenPricing?.(userAccess?.isPro ? 'premium' : 'pro', msg);
        return;
      }
    }

    setRepairingMcqItemId(item.item_id);
    try {
      const repaired = await generateMcqOptionsForLegacyItem({
        apiKey,
        model,
        item,
        passageText: deepDiveSourceText,
        language: worksheet?.detected_language || 'en',
      });
      onAiUsageConsumed?.();
      patchWorksheetItemById(item.item_id, {
        options: repaired.options,
        optionsTranslation: repaired.optionsTranslation,
        correct_answer: repaired.correct_answer,
        correctAnswerTranslation: repaired.correctAnswerTranslation,
        questionTranslation: repaired.questionTranslation || item.questionTranslation || '',
        analysis: repaired.analysis || item.analysis || item.explanation_vi || '',
      });
      playSuccess();
      onNotify?.('✨ Đã tạo đầy đủ 4 đáp án A, B, C, D và lưu lại cho câu hỏi này!', 'success');
    } catch (err) {
      onNotify?.(err?.message || 'Chưa thể tạo lại 4 đáp án lúc này. Thử lại sau nhé!', 'error');
    } finally {
      setRepairingMcqItemId(null);
    }
  };

  // Legacy enhancement: translate question + all 4 options A/B/C/D + correct answer & cache permanently
  const handleTranslateLegacyExplanation = async (item) => {
    if (!item || translatingExpItemId === item.item_id) return;
    if (!isAiReady) {
      onNotify?.('Vui lòng kết nối hoặc nhập Gemini API Key để dịch đầy đủ câu hỏi & 4 đáp án nhé!', 'info');
      onOpenApiKeyModal?.();
      return;
    }
    if (userAccess) {
      const quota = checkAiQuota(userAccess);
      if (!quota.allowed) {
        const msg = `Bạn đã dùng hết ${quota.limit} lượt AI hôm nay. Nâng cấp gói để tiếp tục nhé!`;
        onNotify?.(msg, 'info');
        onOpenPricing?.(userAccess?.isPro ? 'premium' : 'pro', msg);
        return;
      }
    }

    setTranslatingExpItemId(item.item_id);
    try {
      const enriched = await translateMcqExplanationOnDemand({
        apiKey,
        model,
        item,
        passageText: deepDiveSourceText,
        userSelected: userAnswers[item.item_id] || '',
      });
      onAiUsageConsumed?.();
      patchWorksheetItemById(item.item_id, {
        questionTranslation: enriched.questionTranslation,
        optionsTranslation: enriched.optionsTranslation,
        correctAnswerTranslation: enriched.correctAnswerTranslation,
        context_en: enriched.context_en,
        context_vi: enriched.context_vi,
        analysis: enriched.analysis,
      });
      playSuccess();
      onNotify?.('✨ Đã dịch đầy đủ câu hỏi & 4 đáp án và lưu vào bộ nhớ bài học!', 'success');
    } catch (err) {
      onNotify?.(err?.message || 'Chưa thể dịch bổ sung lúc này. Bạn thử lại sau nhé!', 'error');
    } finally {
      setTranslatingExpItemId(null);
    }
  };

  // Strict lesson-scoped audio: only show audio that genuinely belongs to THIS lesson_id
  // (and never leak another Listening lesson's audio onto Reading/Writing lessons!)
  const effectiveAudioAttachment = useMemo(() => {
    const att = documentRecord?.audioAttachment;
    if (!att || att.sourceType === 'gdrive' || att.sourceType === 'youtube') return null;
    if (att.lessonId && documentRecord?.id && att.lessonId !== documentRecord.id) return null;
    if (
      !isListeningDoc &&
      !isListeningLesson &&
      !att.manualAssigned &&
      att.lessonId !== documentRecord?.id
    ) {
      return null;
    }
    return att;
  }, [documentRecord?.audioAttachment, documentRecord?.id, isListeningDoc, isListeningLesson]);

  const hasLocalAudio = Boolean(effectiveAudioAttachment);

  // Readable text for "🎙️ AI Đọc bài" (prefers full Reading Passage, falls back to section passages / questions)
  const aiReadText = useMemo(() => {
    if (!worksheet) return '';
    if (readingPassageText) return readingPassageText;
    const sectionPassages = (worksheet.sections || [])
      .map((s) => String(s.passage_or_content || '').trim())
      .filter(Boolean)
      .join('\n\n');
    if (sectionPassages) return sectionPassages;
    const questionLines = (worksheet.sections || [])
      .flatMap((s) => (s.items || []).map((it) => String(it.question_text || '').trim()))
      .filter(Boolean)
      .join('. ');
    return questionLines || (sourcePreview?.text || '').trim();
  }, [worksheet, readingPassageText, sourcePreview?.text]);

  const handleUploadOrDropAudioFile = async (file) => {
    if (!file) return;
    if (!isSupportedAudioFile(file)) {
      onNotify?.('Vui lòng chọn hoặc kéo thả file âm thanh định dạng MP3, M4A hoặc WAV nhé!', 'error');
      return;
    }
    setSavingQuickAudio(true);
    try {
      const audioId = documentRecord?.id
        ? `lesson_audio_${documentRecord.id}`
        : `audio_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const saved = await saveAudioFileToDB(audioId, file, file.name);
      handleAttachAudioToDoc({
        kind: 'idb',
        sourceType: 'local',
        audioId: saved.audioId,
        fileName: saved.fileName,
        fileSize: saved.fileSize,
        updatedAt: Date.now(),
      });
      setIsAiReadOpen(false);
      onNotify?.(
        `Đã gắn file nghe "${saved.fileName}" (${formatFileSize(saved.fileSize)}) vào bài học này! 🎧`,
        'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể lưu file âm thanh vào IndexedDB.', 'error');
    } finally {
      setSavingQuickAudio(false);
    }
  };

  const handleWorkspaceDragEnter = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingAudio(true);
  };

  const handleWorkspaceDragOver = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleWorkspaceDragLeave = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingAudio(false);
    }
  };

  const handleWorkspaceDrop = (e) => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingAudio(false);
    const droppedAudio = Array.from(e.dataTransfer.files).find(isSupportedAudioFile);
    if (droppedAudio) {
      handleUploadOrDropAudioFile(droppedAudio);
    } else {
      onNotify?.('Chỉ hỗ trợ kéo thả file âm thanh (.mp3, .m4a, .wav) trực tiếp vào bài làm nhé!', 'info');
    }
  };

  // Collect all unique detected vocabulary candidates from Word Bank + Key Vocabulary for the save banner & modal
  const detectedVocabCandidates = useMemo(() => {
    if (!worksheet) return [];
    const list = [];
    const seen = new Set();

    const keyVocabByLower = new Map(
      (worksheet.key_vocabulary || []).map((v) => [
        String(v.term || '').trim().toLowerCase(),
        v,
      ])
    );

    const allWordBankTerms = [
      ...(worksheet.word_bank || []),
      ...(worksheet.sections || []).flatMap((s) => s.word_bank || []),
    ];

    for (const rawTerm of allWordBankTerms) {
      const term = String(rawTerm || '').trim();
      if (!term) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        term,
        source: 'word_bank',
        preset: keyVocabByLower.get(key) || null,
      });
    }

    for (const kv of worksheet.key_vocabulary || []) {
      const term = String(kv.term || '').trim();
      if (!term) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        term,
        source: 'key_vocabulary',
        preset: kv,
      });
    }

    return list;
  }, [worksheet]);

  if (!worksheet) return null;

  // Render the 3-tier hint popover box for an item
  const renderHintPopover = (item) => {
    const level = hintLevels[item.item_id] || 0;
    if (openHintItemId !== item.item_id || level === 0) return null;

    return (
      <div className="mt-2.5 mb-2 p-3.5 rounded-2xl bg-[#FFF8E3] border-2 border-[#F2D57E] shadow-soft text-left animate-pop-in">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-extrabold text-[#8F6500] inline-flex items-center gap-1.5">
            <Lightbulb className="w-4 h-4 text-[#D9A526]" />
            Gợi ý nấc {level}/3
            {level === 3 && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-[#FADADD] text-[#5C4033] text-[10px]">
                Có hỗ trợ
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => setOpenHintItemId(null)}
            className="text-xs font-bold text-[#8C6D5D] hover:text-[#5C4033]"
          >
            Thu gọn
          </button>
        </div>

        <div className="space-y-2 text-xs sm:text-sm text-[#5C4033]">
          <div className="p-2.5 rounded-xl bg-white/90 border border-[#F2E2B6]">
            <span className="font-extrabold text-[#B8820D]">Nấc 1 (Ngữ pháp / Logic): </span>
            {item.hints?.[0]}
          </div>

          {level >= 2 && (
            <div className="p-2.5 rounded-xl bg-white/90 border border-[#F2E2B6] animate-pop-in">
              <span className="font-extrabold text-[#D26A78]">Nấc 2 (Chữ cái đầu & Nghĩa): </span>
              {item.hints?.[1]}
            </div>
          )}

          {level >= 3 && (
            <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/45 border border-emerald-300/80 dark:border-emerald-400/30 animate-pop-in">
              <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                Nấc 3 (Đáp án mở khóa):{' '}
              </span>
              <span
                data-no-vocab-highlight="true"
                className="font-black text-emerald-900 dark:text-emerald-100 bg-white/95 dark:bg-slate-900/80 px-2 py-0.5 rounded-lg border border-emerald-300 dark:border-emerald-400/35"
              >
                {item.correct_answer}
              </span>
            </div>
          )}
        </div>

        {level < 3 && (
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => advanceHintTier(item)}
              className="btn-butter px-3 py-1.5 text-xs"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              {level === 1
                ? 'Bơm thêm gợi ý nấc 2'
                : 'Mở khóa đáp án (Nấc 3 — Có hỗ trợ)'}
            </button>
          </div>
        )}
      </div>
    );
  };

  // Render upgraded structured explanation card:
  // 1) Dịch câu hỏi -> 2) Dịch tất cả các đáp án (A/B/C/D, tô xanh đáp án đúng, tô đỏ đáp án chọn sai)
  // -> 3) Đáp án đúng & Dịch nghĩa -> 4) Giải thích chi tiết & Đối chiếu bài đọc
  // Backwards-compatible with legacy cached lessons + 1-click "✨ Dịch đầy đủ câu hỏi & 4 đáp án" button!
  const renderStructuredExplanationCard = (item, badgeTitle, res) => {
    const contextEn = item.context_en || '';
    const contextVi = item.context_vi || '';
    const analysis = item.analysis || item.explanation_vi || '';
    const options = Array.isArray(item.options) ? item.options.filter(Boolean) : [];
    const hasOptions = options.length >= 2;
    const questionTrans = String(
      item.questionTranslation || item.question_translation || ''
    ).trim();
    const optionsTrans = Array.isArray(item.optionsTranslation || item.options_translation)
      ? item.optionsTranslation || item.options_translation
      : [];
    const userSelectedVal = userAnswers[item.item_id] || '';
    const matchedCorrectIdx = hasOptions
      ? options.findIndex((opt) => checkObjectiveMatch(opt, item))
      : -1;
    const correctAnsTrans =
      String(
        item.correctAnswerTranslation || item.correct_answer_translation || ''
      ).trim() || (matchedCorrectIdx !== -1 ? String(optionsTrans[matchedCorrectIdx] || '').trim() : '');

    const hasOptionsTranslation =
      hasOptions && optionsTrans.filter((t) => String(t || '').trim().length > 0).length >= options.length;
    const isMissingFullTranslation =
      !questionTrans || (hasOptions && !hasOptionsTranslation) || !correctAnsTrans;
    const isTranslatingNow = translatingExpItemId === item.item_id;

    return (
      <div
        key={`exp_card_${item.item_id}`}
        className="rounded-2xl bg-white/95 dark:bg-slate-900/90 border-2 border-[#EFE2D2] dark:border-white/15 p-4 space-y-3 shadow-sm animate-pop-in"
      >
        {/* Top Metadata Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-no-vocab-highlight="true"
              className={`inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full ${
                res?.isCorrect
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
              }`}
            >
              {res?.isCorrect ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              {badgeTitle}
            </span>
            {res?.isAssisted && (
              <span
                data-no-vocab-highlight="true"
                className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200"
              >
                Có hỗ trợ nấc 3
              </span>
            )}
            {documentRecord?.verifiedWithAnswerKey && (
              <span
                data-no-vocab-highlight="true"
                className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/35"
              >
                <ShieldCheck className="w-3 h-3" /> Đã đối chiếu Answer Key
              </span>
            )}
          </div>

          {/* Backward-compatible 1-click AI translation button for legacy cached lessons */}
          {isMissingFullTranslation && (
            <button
              type="button"
              disabled={isTranslatingNow}
              onClick={() => handleTranslateLegacyExplanation(item)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-extrabold bg-violet-50 hover:bg-violet-100 dark:bg-violet-500/20 dark:hover:bg-violet-500/30 text-violet-800 dark:text-violet-200 border border-violet-300 dark:border-violet-400/35 transition-colors disabled:opacity-60"
              title="Gọi Gemini dịch bổ sung câu hỏi & 4 đáp án rồi lưu cache luôn"
            >
              {isTranslatingNow ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang dịch...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {hasOptions ? '✨ Dịch đầy đủ câu hỏi & 4 đáp án' : '✨ Dịch đầy đủ câu hỏi & đáp án'}
                  </span>
                </>
              )}
            </button>
          )}
        </div>

        {/* 1) DỊCH CÂU HỎI */}
        {questionTrans && (
          <div className="p-3 rounded-xl bg-rose-50/85 dark:bg-rose-950/30 border border-rose-200/85 dark:border-rose-400/30">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-rose-700 dark:text-rose-300 mb-0.5">
              1. Dịch câu hỏi
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
              {questionTrans}
            </p>
          </div>
        )}

        {/* 2) DỊCH TẤT CẢ CÁC ĐÁP ÁN (A, B, C, D) */}
        {hasOptions && (hasOptionsTranslation || optionsTrans.some(Boolean)) && (
          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/75 border border-slate-200/80 dark:border-white/10 space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1">
              2. Dịch tất cả các đáp án ({options.map((_, i) => OPTION_LETTERS[i] || i + 1).join(', ')})
            </div>
            <div className="space-y-1.5">
              {options.map((opt, oIdx) => {
                const letter = OPTION_LETTERS[oIdx] || String(oIdx + 1);
                const isCorrectOpt = checkObjectiveMatch(opt, item);
                const isWrongSelected = Boolean(
                  !isCorrectOpt &&
                    userSelectedVal &&
                    (userSelectedVal === opt ||
                      formatCleanMcqOptionText(userSelectedVal).toLowerCase() ===
                        formatCleanMcqOptionText(opt).toLowerCase())
                );
                const viText = String(optionsTrans[oIdx] || '').trim();
                const rowTone = isCorrectOpt
                  ? 'bg-emerald-50/95 dark:bg-emerald-950/45 border-emerald-400/85 dark:border-emerald-400/45 text-emerald-950 dark:text-emerald-100'
                  : isWrongSelected
                    ? 'bg-rose-50/95 dark:bg-rose-950/45 border-rose-400/85 dark:border-rose-400/45 text-rose-950 dark:text-rose-100'
                    : 'bg-white/90 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-200';

                return (
                  <div
                    key={`${item.item_id}_exp_opt_${oIdx}`}
                    className={`px-3 py-2 rounded-xl border text-xs sm:text-[13px] flex items-start gap-2 ${rowTone}`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5 ${
                        isCorrectOpt
                          ? 'bg-emerald-600 text-white'
                          : isWrongSelected
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {letter}
                    </span>
                    <div className="min-w-0 flex-1 leading-snug">
                      <span className="font-bold">{formatCleanMcqOptionText(opt)}</span>
                      {viText && (
                        <span className="font-medium opacity-90"> — {viText}</span>
                      )}
                    </div>
                    {isCorrectOpt && (
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
                        Đúng
                      </span>
                    )}
                    {isWrongSelected && (
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-rose-600 text-white shrink-0">
                        Bạn chọn
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3) ĐÁP ÁN ĐÚNG & DỊCH NGHĨA */}
        <div className="p-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300/90 dark:border-emerald-400/35">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-800 dark:text-emerald-300 mb-0.5">
            {hasOptions ? '3. Đáp án đúng & Dịch nghĩa' : 'Đáp án đúng & Dịch nghĩa'}
          </div>
          <div className="text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-emerald-100 leading-relaxed">
            <span>
              {matchedCorrectIdx !== -1 ? `${OPTION_LETTERS[matchedCorrectIdx]}. ` : ''}
              {formatCleanMcqOptionText(item.correct_answer)}
            </span>
            {correctAnsTrans && (
              <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                {' '}— {correctAnsTrans}
              </span>
            )}
          </div>
          {item.acceptable_variants?.length > 0 && (
            <div className="text-[11px] font-bold text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
              (Đáp án tương đương: {item.acceptable_variants.join(' / ')})
            </div>
          )}
        </div>

        {/* 4) GIẢI THÍCH CHI TIẾT & ĐỐI CHIẾU BÀI ĐỌC */}
        {(contextEn || contextVi || analysis) && (
          <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-400/30 space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-amber-800 dark:text-amber-300 flex items-center gap-1">
              <BookMarked className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
              {hasOptions
                ? '4. Giải thích chi tiết & Đối chiếu bài đọc'
                : 'Giải thích chi tiết & Đối chiếu bài đọc'}
            </div>

            {contextEn && (
              <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-amber-200/70 dark:border-white/10 space-y-1">
                <div className="text-[10.5px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                  ✨ Trích dẫn / Câu hoàn chỉnh
                </div>
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                  {renderRichBoldText(contextEn)}
                </p>
                {contextVi && (
                  <p className="text-xs font-medium text-rose-800 dark:text-rose-200 leading-relaxed">
                    💬 Dịch: {contextVi}
                  </p>
                )}
              </div>
            )}

            {!contextEn && contextVi && (
              <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                💬 {contextVi}
              </p>
            )}

            {analysis && (
              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                {renderRichBoldText(analysis)}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  // Render full Vietnamese translation box for a section's passage
  const renderFullPassageTranslation = (section) => {
    if (!gradedResult || !section.passage_translation_vi?.trim()) return null;

    return (
      <div className="mt-5 rounded-2xl bg-amber-50/90 dark:bg-slate-900/85 border-2 border-amber-200/90 dark:border-amber-400/25 p-4 sm:p-5 shadow-sm animate-pop-in">
        <div className="flex items-center gap-2 mb-2.5">
          <span className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-400/30 flex items-center justify-center shrink-0">
            <Languages className="w-4 h-4 text-rose-700 dark:text-rose-300" />
          </span>
          <div>
            <h4 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100">
              Bản dịch toàn bộ đoạn văn
            </h4>
            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Từ vựng đáp án được bôi đậm kèm từ gốc tiếng Anh trong ngoặc để bạn ghi nhớ sâu hơn
            </p>
          </div>
        </div>
        <div className="p-3.5 sm:p-4 rounded-xl bg-white/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-sm sm:text-[15px] text-slate-800 dark:text-slate-100 leading-[1.9] whitespace-pre-line">
          {renderRichBoldText(section.passage_translation_vi)}
        </div>
      </div>
    );
  };

  // Render expandable "Tại sao lại thế?" box (for MC / Short Answer / Translation)
  const renderExplanationBox = (item, idxLabel) => {
    const res = gradedResult?.items?.[item.item_id];
    if (!res) return null;
    const isOpen = Boolean(openExplanations[item.item_id]);

    return (
      <div className="mt-2.5">
        <button
          type="button"
          onClick={() => toggleExplanation(item.item_id)}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-800 hover:text-amber-950 bg-amber-50/90 hover:bg-amber-100 dark:text-amber-300 dark:hover:text-amber-200 dark:bg-amber-950/45 dark:hover:bg-amber-900/55 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-400/30 transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#D9A526]" />
          {idxLabel ? `Câu ${idxLabel}: ` : ''}Phân tích chi tiết &amp; Dịch nghĩa
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {isOpen && (
          <div className="mt-2.5">
            {renderStructuredExplanationCard(
              item,
              idxLabel ? `Câu ${idxLabel}` : 'Giải thích chi tiết',
              res
            )}
          </div>
        )}
      </div>
    );
  };

  // Render inline passage with {{blank_X}} replaced directly by auto-expanding inputs (+ Interactive Word Bank!)
  const renderFillInBlanksSection = (section, isFirstFillSection) => {
    const passage = section.passage_or_content || '';
    const itemsById = new Map();
    const itemsByLower = new Map();
    section.items.forEach((it) => {
      itemsById.set(it.item_id, it);
      itemsByLower.set(it.item_id.toLowerCase(), it);
    });

    const sectionWordBank =
      Array.isArray(section.word_bank) && section.word_bank.length > 0
        ? section.word_bank
        : isFirstFillSection && Array.isArray(worksheet.word_bank) && worksheet.word_bank.length > 0
          ? worksheet.word_bank
          : [];

    // Count how many times each normalized answer is currently used in this section's blanks
    const usedCounts = new Map();
    section.items.forEach((it) => {
      const norm = normalizeAnswer(userAnswers[it.item_id] || '');
      if (norm) {
        usedCounts.set(norm, (usedCounts.get(norm) || 0) + 1);
      }
    });

    const handleWordBankChipClick = (word) => {
      const belongsToSection = section.items.some((it) => it.item_id === focusedBlankId);
      const firstEmpty = section.items.find(
        (it) => !String(userAnswers[it.item_id] || '').trim()
      );
      const targetItem =
        (belongsToSection && section.items.find((it) => it.item_id === focusedBlankId)) ||
        firstEmpty ||
        section.items[0];

      if (!targetItem) return;

      handleAnswerChange(targetItem.item_id, word);

      // Advance active focus smoothly to the next empty blank
      const nextEmpty = section.items.find(
        (it) => it.item_id !== targetItem.item_id && !String(userAnswers[it.item_id] || '').trim()
      );
      setFocusedBlankId(nextEmpty ? nextEmpty.item_id : null);
    };

    const renderedItemIds = new Set();
    let fallbackCursor = 0;
    let displayedBlankSeq = 0;

    const resolveItemForToken = (rawKey) => {
      const key = rawKey.trim();
      if (itemsById.has(key) && !renderedItemIds.has(itemsById.get(key).item_id)) {
        return itemsById.get(key);
      }
      if (
        itemsByLower.has(key.toLowerCase()) &&
        !renderedItemIds.has(itemsByLower.get(key.toLowerCase()).item_id)
      ) {
        return itemsByLower.get(key.toLowerCase());
      }
      // Try numeric suffix e.g. blank_2 -> index 1
      const numMatch = /(\d+)$/.exec(key);
      if (numMatch) {
        const byNum = section.items[Number(numMatch[1]) - 1];
        if (byNum && !renderedItemIds.has(byNum.item_id)) return byNum;
      }
      while (
        fallbackCursor < section.items.length &&
        renderedItemIds.has(section.items[fallbackCursor].item_id)
      ) {
        fallbackCursor++;
      }
      return section.items[fallbackCursor] || null;
    };

    const lines = passage.split('\n');

    const renderBlankWidget = (item, numberLabel) => {
      const val = userAnswers[item.item_id] || '';
      const hintLevel = hintLevels[item.item_id] || 0;
      const isAssisted = Boolean(assistedItems[item.item_id]);
      const grade = gradedResult?.items?.[item.item_id];
      const isFocusedBlank = focusedBlankId === item.item_id;

      const charWidth = Math.min(34, Math.max(9, val.length + 3));

      let inputStyle = isFocusedBlank
        ? 'bg-white border-[#E08A95] ring-2 ring-[#FADADD] text-[#5C4033]'
        : 'bg-[#FFFDF5] border-[#DEC9B3] text-[#5C4033] focus:border-[#E88D99] focus:bg-white';
      if (grade) {
        inputStyle = grade.isCorrect
          ? 'bg-[#A8E6CF]/65 border-[#5CC49E] text-[#1D5B42] font-extrabold'
          : 'bg-[#FF8B94]/25 border-[#FF8B94] text-[#9E2632] font-extrabold';
      } else if (isAssisted) {
        inputStyle = 'bg-[#FFF3CC] border-[#E0A316] text-[#5C4033] font-bold';
      }

      return (
        <span
          key={item.item_id}
          className="inline-flex flex-wrap items-center gap-1 mx-1 my-0.5 align-baseline"
        >
          <span className="inline-flex items-center gap-1">
            <span className="text-[11px] font-extrabold text-[#9B7B6B] bg-[#FFF3CC] px-1.5 py-0.5 rounded-md border border-[#EFE0B9]">
              {numberLabel}
            </span>
            <input
              type="text"
              value={val}
              onFocus={() => setFocusedBlankId(item.item_id)}
              onClick={() => setFocusedBlankId(item.item_id)}
              onChange={(e) => handleAnswerChange(item.item_id, e.target.value)}
              placeholder="..."
              style={{ width: `${charWidth}ch` }}
              aria-label={`Ô điền từ ${numberLabel}`}
              className={`px-2.5 py-1 rounded-xl border-2 text-sm sm:text-base transition-all focus:outline-none ${inputStyle}`}
            />
            <button
              type="button"
              onClick={() => handleHintClick(item)}
              title={`Gợi ý 3 nấc cho ô #${numberLabel} (đang mở nấc ${hintLevel}/3)`}
              className={`w-7 h-7 rounded-xl border inline-flex items-center justify-center transition-all shrink-0 ${
                openHintItemId === item.item_id
                  ? 'bg-[#FFE28A] border-[#D9A526] text-[#5C4033] scale-105'
                  : hintLevel > 0
                    ? 'bg-[#FFF3CC] border-[#E8C86A] text-[#A87508]'
                    : 'bg-white border-[#E5D4C0] text-[#9B7B6B] hover:bg-[#FFF8E3] hover:text-[#5C4033]'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
            </button>
          </span>

          {/* Show inline correction badge right next to wrong blank */}
          {grade && !grade.isCorrect && (
            <span
              data-no-vocab-highlight="true"
              className="inline-flex items-center gap-1 text-xs font-extrabold px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-400/40"
            >
              ✓ {item.correct_answer}
            </span>
          )}
          {grade && grade.isCorrect && (
            <CheckCircle2 className="w-4 h-4 text-[#2E7D5E] inline shrink-0" />
          )}
        </span>
      );
    };

    const renderedParagraphs = lines.map((line, lineIdx) => {
      if (!line.trim()) return <div key={`sp_${lineIdx}`} className="h-3" />;
      const tokens = line.split(/(\{\{[^}]+\}\})/g);

      return (
        <p key={`line_${lineIdx}`} className="leading-[2.35] text-[15px] sm:text-base text-[#5C4033] mb-2">
          {tokens.map((token, tIdx) => {
            const match = /^\{\{([^}]+)\}\}$/.exec(token);
            if (!match) {
              return (
                <React.Fragment key={`txt_${tIdx}`}>
                  <SavedKeywordHighlighter text={token} />
                </React.Fragment>
              );
            }

            const item = resolveItemForToken(match[1]);
            if (!item) {
              return (
                <React.Fragment key={`unk_${tIdx}`}>
                  <SavedKeywordHighlighter text={token} />
                </React.Fragment>
              );
            }

            renderedItemIds.add(item.item_id);
            displayedBlankSeq += 1;
            return renderBlankWidget(item, displayedBlankSeq);
          })}
        </p>
      );
    });

    // All valid fill_in_blanks items are already 1-to-1 mapped inline by sanitizeWorksheetFillInBlanks;
    // never spawn ghost fallback boxes ("1. Fill in the blank...") underneath the passage!
    const activeHintItem = section.items.find((it) => it.item_id === openHintItemId);

    // Track chip consumption for duplicate-safe dimming
    const chipSeenCounts = new Map();

    return (
      <div>
        {/* Interactive Word Bank ("Hộp từ vựng cho sẵn") right above fill-in-the-blanks */}
        {sectionWordBank.length > 0 && (
          <div
            data-no-vocab-highlight="true"
            className="mb-4 p-4 rounded-2xl bg-gradient-to-br from-[#FFF8E3] via-[#FFFDF5] to-[#FCE8EA]/70 border-2 border-[#EFE0B9]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs sm:text-sm font-black text-[#5C4033] inline-flex items-center gap-1.5">
                📦 Hộp từ vựng cho sẵn (Word Bank)
              </span>
              <span className="text-[11px] font-bold text-[#8C6D5D]">
                Bấm vào 1 từ để tự điền vào{' '}
                {focusedBlankId && section.items.some((it) => it.item_id === focusedBlankId)
                  ? `Ô #${section.items.findIndex((it) => it.item_id === focusedBlankId) + 1} đang chọn`
                  : 'ô trống kế tiếp'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {sectionWordBank.map((word, wIdx) => {
                const norm = normalizeAnswer(word);
                const seenSoFar = chipSeenCounts.get(norm) || 0;
                chipSeenCounts.set(norm, seenSoFar + 1);
                const usedCount = usedCounts.get(norm) || 0;
                const isUsed = seenSoFar < usedCount;

                return (
                  <button
                    key={`${word}_${wIdx}`}
                    type="button"
                    onClick={() => handleWordBankChipClick(word)}
                    title={
                      isUsed
                        ? 'Từ này đã được điền vào bài (bấm để dùng lại nếu muốn)'
                        : 'Bấm để điền vào ô trống đang chọn'
                    }
                    className={`px-3 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold transition-all active:translate-y-[2px] inline-flex items-center gap-1.5 ${
                      isUsed
                        ? 'bg-[#F4ECE3]/85 border-[#E5D4C0] text-[#A89080] line-through opacity-60 hover:opacity-85'
                        : 'bg-white border-[#E5D4C0] hover:border-[#E08A95] hover:bg-[#FADADD]/45 text-[#5C4033] shadow-[0_3px_0_0_#E5D4C0] active:shadow-none'
                    }`}
                  >
                    {isUsed && <Check className="w-3.5 h-3.5 text-[#5CC49E] shrink-0" />}
                    <span>{word}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {passage.trim() && (
          <div className="p-4 sm:p-6 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2] shadow-inner">
            {renderedParagraphs}
          </div>
        )}

        {/* Active 3-tier hint popover for any blank in this passage */}
        {activeHintItem && renderHintPopover(activeHintItem)}

        {/* Upgraded Post-grading Explanations ("GIẢI THÍCH TỪNG Ô TRỐNG") + Full Passage Translation */}
        {gradedResult && (
          <div className="mt-5 pt-4 border-t-2 border-dashed border-[#EFE2D2] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display text-sm sm:text-base font-bold text-[#5C4033] uppercase tracking-wide flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-[#FFF3CC] border border-[#F2D57E] flex items-center justify-center text-sm">
                  📖
                </span>
                GIẢI THÍCH TỪNG Ô TRỐNG
              </h4>

              <button
                type="button"
                onClick={() => {
                  const allOpen = section.items.every((it) => openExplanations[it.item_id]);
                  const next = { ...openExplanations };
                  section.items.forEach((it) => {
                    next[it.item_id] = !allOpen;
                  });
                  setOpenExplanations(next);
                }}
                className="text-xs font-extrabold text-[#7D5D4E] hover:text-[#5C4033] bg-[#FFF8E3] px-3 py-1 rounded-xl border border-[#EFE0B9]"
              >
                {section.items.every((it) => openExplanations[it.item_id])
                  ? 'Thu gọn tất cả'
                  : 'Mở tất cả ô trống'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {section.items.map((item, idx) => {
                const res = gradedResult.items?.[item.item_id];
                const isOpen = Boolean(openExplanations[item.item_id]);
                return (
                  <button
                    key={item.item_id}
                    type="button"
                    onClick={() => toggleExplanation(item.item_id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition-all inline-flex items-center gap-1.5 ${
                      res?.isCorrect
                        ? 'bg-[#EEFAF5] border-[#A8E6CF] text-[#265C46]'
                        : 'bg-[#FFF0F1] border-[#FF8B94] text-[#B93440]'
                    } ${isOpen ? 'ring-2 ring-[#FFE28A]' : 'opacity-80 hover:opacity-100'}`}
                  >
                    {res?.isCorrect ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    Ô #{idx + 1}: {item.correct_answer}
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              {section.items.map((item, idx) => {
                if (!openExplanations[item.item_id]) return null;
                const res = gradedResult.items?.[item.item_id];
                return renderStructuredExplanationCard(item, `Ô #${idx + 1}`, res);
              })}
            </div>

            {/* Full Passage Translation Box at the bottom */}
            {renderFullPassageTranslation(section)}
          </div>
        )}
      </div>
    );
  };

  // Render Multiple Choice Section
  const renderMultipleChoiceSection = (section) => (
    <div className="space-y-4">
      {section.passage_or_content?.trim() && (
        <div className="p-4 rounded-2xl bg-[#FFF8E3]/70 border-2 border-[#EFE2D2] text-sm sm:text-base text-[#5C4033] whitespace-pre-line leading-relaxed">
          <SavedKeywordHighlighter text={section.passage_or_content} />
        </div>
      )}

      {section.items.map((item, idx) => {
        const selectedVal = userAnswers[item.item_id] || '';
        const grade = gradedResult?.items?.[item.item_id];
        const isFocused = activeMcItemId === item.item_id;
        const hintLevel = hintLevels[item.item_id] || 0;

        return (
          <div
            key={item.item_id}
            onClick={() => setActiveMcItemId(item.item_id)}
            className={`p-4 sm:p-5 rounded-2xl border-2 transition-all bg-[#FFFDF5] ${
              isFocused && !gradedResult
                ? 'border-[#E8B4BA] ring-2 ring-[#FADADD]/60'
                : 'border-[#EFE2D2]'
            }`}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-xl bg-[#FADADD] text-[#5C4033] text-xs font-black flex items-center justify-center shrink-0 mt-0.5 border border-[#EAB8BF]">
                  {idx + 1}
                </span>
                <p className="font-bold text-sm sm:text-base text-[#5C4033] leading-relaxed">
                  <SavedKeywordHighlighter text={item.question_text} />
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleHintClick(item);
                }}
                title="Bơm gợi ý 3 nấc"
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition-all ${
                  openHintItemId === item.item_id
                    ? 'bg-[#FFE28A] border-[#D9A526] text-[#5C4033]'
                    : 'bg-white border-[#E5D4C0] text-[#8C6D5D] hover:bg-[#FFF8E3] hover:text-[#5C4033]'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 text-[#D9A526]" />
                Gợi ý{hintLevel > 0 ? ` (${hintLevel}/3)` : ''}
              </button>
            </div>

            {(item.options || []).filter(Boolean).length < 2 ? (
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-amber-50/75 dark:bg-amber-950/25 border-2 border-dashed border-amber-300/90 dark:border-amber-400/35">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                    Câu này bị thiếu danh sách đáp án A/B/C/D — bạn có thể gõ đáp án ngắn trực tiếp hoặc bấm tạo lại 4 đáp án:
                  </span>
                  <button
                    type="button"
                    disabled={repairingMcqItemId === item.item_id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRepairLegacyMcqOptions(item);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-60 shrink-0"
                  >
                    {repairingMcqItemId === item.item_id ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang tạo 4 đáp án...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>✨ Tạo lại 4 đáp án bằng AI</span>
                      </>
                    )}
                  </button>
                </div>

                <input
                  type="text"
                  value={selectedVal}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => handleAnswerChange(item.item_id, e.target.value)}
                  placeholder="Nhập câu trả lời của bạn tại đây..."
                  className={`w-full px-3.5 py-2.5 rounded-xl border-2 text-sm font-bold transition-all focus:outline-none ${
                    grade
                      ? grade.isCorrect
                        ? 'bg-[#EEFAF5] border-[#5CC49E] text-[#1D5B42]'
                        : 'bg-[#FFF0F1] border-[#FF8B94] text-[#9E2632]'
                      : 'bg-white border-[#E5D4C0] text-[#5C4033] focus:border-[#E08A95]'
                  }`}
                />
              </div>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(item.options || []).map((option, optIdx) => {
                const isSelected = selectedVal === option;
                const isOptionCorrect = checkObjectiveMatch(option, item);
                const letter = OPTION_LETTERS[optIdx] || String(optIdx + 1);

                let cardStyle =
                  'bg-white border-[#E5D4C0] hover:border-[#E8B4BA] hover:bg-[#FFF5F6] text-[#5C4033] shadow-[0_3px_0_0_#E5D4C0]';

                if (grade) {
                  if (isOptionCorrect) {
                    cardStyle =
                      'bg-[#A8E6CF]/70 border-[#5CC49E] text-[#1D5B42] shadow-[0_3px_0_0_#6CC4A3]';
                  } else if (isSelected && !grade.isCorrect) {
                    cardStyle =
                      'bg-[#FF8B94]/35 border-[#FF8B94] text-[#9E2632] shadow-[0_3px_0_0_#E0636E]';
                  } else {
                    cardStyle = 'bg-white/60 border-[#EFE2D2] text-[#9B7B6B] opacity-75';
                  }
                } else if (isSelected) {
                  cardStyle =
                    'bg-[#FADADD] border-[#E08A95] text-[#5C4033] shadow-[0_3px_0_0_#E08A95]';
                }

                const selectThisOption = () => {
                  setActiveMcItemId(item.item_id);
                  handleAnswerChange(item.item_id, option);
                };

                return (
                  <div
                    key={`${item.item_id}_opt_${optIdx}`}
                    role="button"
                    tabIndex={0}
                    data-mcq-option-card="true"
                    aria-pressed={isSelected}
                    onClick={(e) => {
                      e.stopPropagation();
                      // Do not toggle answer when clicking an underlined saved keyword popover
                      if (e.target?.closest?.('[data-saved-word-id]')) return;
                      // Do not toggle answer when the learner is highlighting/selecting text (or using Google Translate)
                      const selectedText = window.getSelection?.()?.toString().trim() || '';
                      if (selectedText.length > 0) return;
                      selectThisOption();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        selectThisOption();
                      }
                    }}
                    className={`group text-left px-3.5 py-3 rounded-2xl border-2 transition-all flex items-center justify-between gap-2.5 cursor-pointer select-text ${cardStyle}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        role="button"
                        tabIndex={-1}
                        data-mcq-option-badge="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          try {
                            window.getSelection?.()?.removeAllRanges();
                          } catch {
                            // ignore
                          }
                          selectThisOption();
                        }}
                        title={`Chọn đáp án ${letter}`}
                        className={`w-7 h-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 border select-none cursor-pointer transition-transform active:scale-95 ${
                          isSelected
                            ? 'bg-white text-[#5C4033] border-[#E08A95]'
                            : 'bg-[#FFF8E3] text-[#5C4033] border-[#EFE0B9]'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="text-sm font-bold leading-snug break-words select-text cursor-text">
                        <SavedKeywordHighlighter text={formatCleanMcqOptionText(option)} />
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 select-none">
                      {!gradedResult && optIdx < 4 && (
                        <kbd className="hidden sm:inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FFFDF5]/90 border border-[#E5D4C0] text-[#9B7B6B]">
                          {optIdx + 1}
                        </kbd>
                      )}
                      {grade && isOptionCorrect && (
                        <CheckCircle2 className="w-4 h-4 text-[#265C46]" />
                      )}
                      {grade && isSelected && !grade.isCorrect && (
                        <XCircle className="w-4 h-4 text-[#B93440]" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            )}

            {renderHintPopover(item)}
            {renderExplanationBox(item, idx + 1)}
          </div>
        );
      })}
      {renderFullPassageTranslation(section)}
    </div>
  );

  // Render Translation or Short Answer Section
  const renderOpenOrShortSection = (section) => {
    const isTranslation = section.exercise_type === 'translation';

    return (
      <div className="space-y-4">
        {section.passage_or_content?.trim() && (
          <div className="p-4 rounded-2xl bg-[#FFF8E3]/70 border-2 border-[#EFE2D2] text-sm sm:text-base text-[#5C4033] whitespace-pre-line leading-relaxed">
            <SavedKeywordHighlighter text={section.passage_or_content} />
          </div>
        )}

        {section.items.map((item, idx) => {
          const val = userAnswers[item.item_id] || '';
          const grade = gradedResult?.items?.[item.item_id];
          const tEval = grade?.translationEval;
          const hintLevel = hintLevels[item.item_id] || 0;

          let fieldStyle =
            'bg-white border-[#E5D4C0] focus:border-[#E8B4BA] text-[#5C4033]';
          if (grade) {
            fieldStyle = grade.isCorrect
              ? 'bg-[#EEFAF5] border-[#5CC49E] text-[#1D5B42]'
              : 'bg-[#FFF0F1] border-[#FF8B94] text-[#9E2632]';
          }

          return (
            <div
              key={item.item_id}
              className="p-4 sm:p-5 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2]"
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-start gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-[#A8E6CF] text-[#265C46] text-xs font-black flex items-center justify-center shrink-0 mt-0.5 border border-[#6CC4A3]">
                    {idx + 1}
                  </span>
                  <p className="font-bold text-sm sm:text-base text-[#5C4033] leading-relaxed">
                    <SavedKeywordHighlighter text={item.question_text} />
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleHintClick(item)}
                  className="px-2.5 py-1.5 rounded-xl border border-[#E5D4C0] bg-white hover:bg-[#FFF8E3] text-xs font-extrabold text-[#8C6D5D] hover:text-[#5C4033] inline-flex items-center gap-1 shrink-0"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#D9A526]" />
                  Gợi ý{hintLevel > 0 ? ` (${hintLevel}/3)` : ''}
                </button>
              </div>

              {isTranslation ? (
                <textarea
                  value={val}
                  onChange={(e) => handleAnswerChange(item.item_id, e.target.value)}
                  rows={3}
                  placeholder="Gõ bản dịch hoặc câu trả lời của bạn vào đây..."
                  className={`w-full rounded-2xl border-2 p-3.5 text-sm sm:text-base transition-all focus:outline-none ${fieldStyle}`}
                />
              ) : (
                <input
                  type="text"
                  value={val}
                  onChange={(e) => handleAnswerChange(item.item_id, e.target.value)}
                  placeholder="Nhập câu trả lời ngắn của bạn..."
                  className={`w-full rounded-2xl border-2 px-4 py-3 text-sm sm:text-base transition-all focus:outline-none ${fieldStyle}`}
                />
              )}

              {/* Short Answer wrong correction */}
              {!isTranslation && grade && !grade.isCorrect && (
                <div className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#D4F5E6] text-[#265C46] text-xs sm:text-sm font-extrabold">
                  <CheckCircle2 className="w-4 h-4" />
                  Đáp án chuẩn: {item.correct_answer}
                </div>
              )}

              {/* Semantic Translation Evaluation Card */}
              {isTranslation && tEval && (
                <div className="mt-3 p-4 rounded-2xl bg-white border-2 border-[#EFE2D2] space-y-2.5 animate-pop-in">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black inline-flex items-center gap-1.5 ${
                        tEval.score >= 7
                          ? 'bg-[#D4F5E6] text-[#265C46]'
                          : 'bg-[#FFD9DC] text-[#B93440]'
                      }`}
                    >
                      ⭐ Điểm sắc thái: {tEval.score}/10
                    </span>
                    {tEval.isLocalFallback && !isAiReady && (
                      <button
                        type="button"
                        onClick={onOpenApiKeyModal}
                        className="text-[11px] font-extrabold text-[#B8820D] hover:underline"
                      >
                        Nhập API Key dự phòng để chấm AI sâu hơn →
                      </button>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-[#5C4033] leading-relaxed">
                    {tEval.feedback_vi}
                  </p>

                  {tEval.grammar_issues?.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-[#FFF0F1] border border-[#FFD9DC] text-xs text-[#9E2632]">
                      <div className="font-extrabold mb-1">📌 Điểm cần chú ý:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {tEval.grammar_issues.map((issue, i) => (
                          <li key={i}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-[#EEFAF5] border border-[#A8E6CF]">
                      <div className="font-extrabold text-[#265C46] mb-1">
                        ✨ Cách diễn đạt tự nhiên (Native):
                      </div>
                      <div className="font-bold text-[#5C4033]">{tEval.natural_suggestion}</div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FFF8E3] border border-[#EFE0B9]">
                      <div className="font-extrabold text-[#8F6500] mb-1">
                        📖 Đáp án sách giáo khoa:
                      </div>
                      <div className="font-bold text-[#5C4033]">{item.correct_answer}</div>
                    </div>
                  </div>
                </div>
              )}

              {renderHintPopover(item)}
              {renderExplanationBox(item, idx + 1)}
            </div>
          );
        })}
        {renderFullPassageTranslation(section)}
      </div>
    );
  };

  return (
    <div
      onDragEnter={handleWorkspaceDragEnter}
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={handleWorkspaceDragLeave}
      onDrop={handleWorkspaceDrop}
      className="max-w-7xl mx-auto px-3 sm:px-4 pb-24 pt-2 relative"
    >
      {/* Hidden quick-pick MP3/M4A/WAV file input */}
      <input
        ref={quickAudioInputRef}
        type="file"
        accept={ACCEPTED_AUDIO_EXTENSIONS}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadOrDropAudioFile(f);
          e.target.value = '';
        }}
      />

      {/* Pastel Drag & Drop MP3 Overlay */}
      {isDraggingAudio && (
        <div className="fixed inset-0 z-50 pointer-events-none bg-[#5C4033]/25 backdrop-blur-sm flex items-center justify-center p-6 animate-pop-in">
          <div className="rounded-3xl bg-[#FFFDF5] border-4 border-dashed border-[#E08A95] shadow-float px-8 py-7 text-center max-w-md">
            <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#FADADD] border-2 border-[#E08A95] flex items-center justify-center">
              <Headphones className="w-8 h-8 text-[#5C4033]" />
            </div>
            <h3 className="font-display text-xl font-bold text-[#5C4033]">
              Thả file Audio (MP3 / M4A / WAV) vào đây!
            </h3>
            <p className="text-xs sm:text-sm text-[#7D5D4E] mt-1 font-semibold">
              Trợ lý Mavis AI sẽ lưu gọn vào IndexedDB gắn với bài học này và mở thanh nghe ngay tức thì 🎧
            </p>
          </div>
        </div>
      )}

      {/* Compact Unified Top Frosted Glass Header (~20–26% max viewport height so Reading & Questions appear immediately!) */}
      <div
        data-exercise-compact-header="true"
        className="page-header-glass px-3.5 py-2.5 mb-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {!isStudentMode && (
              <button
                type="button"
                onClick={onBackToUpload}
                className="p-1.5 rounded-xl bg-[#FFF8E3] hover:bg-[#FADADD]/60 border border-[#EFE2D2] text-[#5C4033] shrink-0 transition-colors"
                title="Quay lại"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FADADD] text-[#5C4033] shrink-0">
                  {worksheet.subject || 'Tổng hợp'}
                </span>
                {isStudentMode && (
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] shrink-0">
                    Bài giáo viên giao
                  </span>
                )}
                {documentRecord.isDemo && !isStudentMode && (
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500] shrink-0">
                    Đề mẫu
                  </span>
                )}
                {documentRecord.isRemix && !isStudentMode && (
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] shrink-0">
                    Biến hóa ✨
                  </span>
                )}
                <h1 className="page-header-title font-display text-sm sm:text-base font-bold leading-tight truncate">
                  {worksheet.title}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Compact AI Read-Aloud control (audio upload lives cleanly in ListeningAudioPlayer below!) */}
            {!hasLocalAudio && aiReadText.length > 0 && (
              <button
                type="button"
                onClick={() => setIsAiReadOpen((v) => !v)}
                className={`px-2.5 py-1.5 text-xs ${isAiReadOpen ? 'btn-sage' : 'btn-cream'}`}
                title="Dùng giọng AI đọc trực tiếp bài học để luyện nghe"
              >
                <span>{isAiReadOpen ? '🔊 Đang đọc' : '🎙️ AI Đọc'}</span>
              </button>
            )}

            {!isStudentMode && (
              <button
                type="button"
                onClick={async () => {
                  if (userAccess && !userAccess.canExportPdf) {
                    const msg =
                      'Tính năng Xuất đề thi kèm đáp án ra PDF dành riêng cho gói Premium!';
                    onNotify?.(msg, 'info');
                    onOpenPricing?.('premium', msg);
                    return;
                  }
                  const { exportWorksheetToPdf } = await import('../utils/pdfExportHelper');
                  const ok = exportWorksheetToPdf(documentRecord, { includeAnswers: true });
                  if (ok) {
                    onNotify?.('Đang mở khung Xuất / Lưu PDF bài tập...', 'success');
                  }
                }}
                className="btn-cream px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
                title={
                  userAccess?.canExportPdf
                    ? 'Xuất đề bài & giải thích ra file PDF trình bày đẹp'
                    : 'Gói Premium — Xuất đề bài ra PDF'
                }
              >
                <FileDown className="w-3.5 h-3.5 text-violet-600" />
                <span>PDF</span>
                {userAccess && !userAccess.canExportPdf && (
                  <span className="text-[9px] font-black px-1 py-0.2 rounded-full bg-violet-100 text-violet-700">
                    VIP
                  </span>
                )}
              </button>
            )}

            {!isStudentMode && (
              <button
                type="button"
                onClick={handleShareQuiz}
                className={`px-2.5 py-1.5 text-xs ${copiedShareLink ? 'btn-sage' : 'btn-pink'}`}
                title="Tạo đường link nén bài tập để gửi trực tiếp cho học sinh làm ngay"
              >
                {copiedShareLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Đã copy!
                  </>
                ) : (
                  <span>🔗 Chia sẻ</span>
                )}
              </button>
            )}

            {hasSourcePreview && (
              <button
                type="button"
                onClick={() => setShowSourcePanel((v) => !v)}
                className="btn-cream px-2.5 py-1.5 text-xs"
              >
                {showSourcePanel ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{showSourcePanel ? 'Ẩn gốc' : 'Xem gốc'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetExercise}
              className="btn-cream px-2.5 py-1.5 text-xs"
              title="Xóa hết câu trả lời để làm lại từ đầu"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Làm lại
            </button>

            {!isStudentMode && onRegenerateExercise && (
              <button
                type="button"
                data-regenerate-exercise-btn="true"
                disabled={isRegeneratingExercise}
                onClick={onRegenerateExercise}
                className="px-2.5 py-1.5 rounded-xl bg-amber-100/90 hover:bg-amber-200/80 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border border-amber-300/90 dark:border-amber-400/35 text-amber-900 dark:text-amber-200 text-xs font-extrabold inline-flex items-center gap-1 transition-colors disabled:opacity-60"
                title="Xóa cache JSON cũ của riêng buổi học này và gọi Mavis AI sinh bộ 15–20 câu mới phủ kín toàn trang"
              >
                {isRegeneratingExercise ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Đang tạo đề...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Tạo đề mới</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Student Name Input Box when opened via shared ?quiz= link */}
        {isStudentMode && (
          <div className="mt-2 p-2.5 rounded-xl bg-gradient-to-r from-[#FFF8E3] to-[#FCE8EA]/70 border border-[#EFE0B9] flex flex-col sm:flex-row sm:items-center gap-2">
            <label
              htmlFor="mavis-student-name"
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#5C4033] shrink-0"
            >
              <UserRound className="w-3.5 h-3.5 text-[#D97A87]" />
              Tên học sinh:
            </label>
            <input
              id="mavis-student-name"
              type="text"
              value={studentName}
              onChange={(e) => handleStudentNameChange(e.target.value)}
              placeholder="Nhập họ và tên của bạn..."
              className="flex-1 px-3 py-1.5 rounded-lg border border-[#E5D4C0] bg-white text-xs sm:text-sm font-bold text-[#5C4033] placeholder-[#B09788] focus:outline-none focus:border-[#E88D99]"
            />
          </div>
        )}

        {/* Slim Combined Progress Bar + Quick Tip Row */}
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 flex-1 min-w-[160px]">
            <div className="flex-1 h-2 rounded-full bg-[#FFF3CC]/80 border border-[#F0DFB7] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPercent}%`,
                  background:
                    gradedResult && gradedResult.percent >= 80
                      ? 'linear-gradient(90deg, #A8E6CF, #5CC49E)'
                      : 'linear-gradient(90deg, #FADADD, #FFE28A)',
                }}
              />
            </div>
            <span className="text-[11px] font-extrabold text-[#5C4033] whitespace-nowrap">
              {answeredCount}/{allItems.length} ({progressPercent}%)
            </span>
          </div>

          {!gradedResult && (
            <div className="hidden md:flex items-center gap-3 text-[11px] text-[#8C6D5D] shrink-0">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#D97A87]" />
                Quét từ để lưu Flashcard
              </span>
              {mcItems.length > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Keyboard className="w-3 h-3 text-[#9B7B6B]" />
                  Phím <kbd className="px-1 rounded bg-[#FFF8E3] border border-[#E5D4C0] font-bold text-[#5C4033]">1–4</kbd>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Integrated Compact Score & +XP Ribbon when Graded (replaces bulky standalone score banner!) */}
        {gradedResult && (
          <div
            data-graded-score-ribbon="true"
            className={`mt-2 px-3 py-1.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 animate-pop-in ${
              gradedResult.percent >= 80
                ? 'bg-gradient-to-r from-[#EEFAF5] via-[#FFFDF5] to-[#FFF3CC] border-[#A8E6CF]'
                : 'bg-gradient-to-r from-[#FFF0F1] via-[#FFFDF5] to-[#FFF8E3] border-[#FADADD]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <MavisMascot
                size={28}
                mood={gradedResult.percent >= 80 ? 'celebrate' : 'happy'}
                className="shrink-0"
              />
              {isStudentMode && studentName.trim() && (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white border border-[#E8B4BA] text-[#5C4033]">
                  {studentName.trim()}
                </span>
              )}
              <span className="font-display text-xs sm:text-sm font-bold text-[#5C4033]">
                {gradedResult.percent >= 80
                  ? 'Xuất sắc! 🎉'
                  : gradedResult.percent >= 50
                    ? 'Rất tốt! 💪'
                    : 'Ôn lại câu sai nhé! 🌱'}
              </span>
              <span className="text-xs font-extrabold text-[#5C4033]">
                Đúng {gradedResult.correctCount}/{gradedResult.totalCount} ({gradedResult.percent}%)
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FFE28A] text-[#5C4033] text-[11px] font-black inline-flex items-center gap-1">
                <Award className="w-3 h-3" /> +{gradedResult.xpEarned} XP
              </span>
              {gradedResult.correctCount < gradedResult.totalCount && (
                <span className="hidden lg:inline text-[11px] font-semibold text-[#7D5D4E]">
                  · Đã lưu câu sai vào Sổ lỗi sai
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleResetExercise}
              className="btn-cream px-2.5 py-1 text-[11px] shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              Làm lại
            </button>
          </div>
        )}
      </div>

      {/* Non-overlapping Lesson-Scoped Audio Player (collapses to compact "+ Gắn audio cho bài này" pill when empty!) */}
      <ListeningAudioPlayer
        documentId={documentRecord?.id}
        audioAttachment={effectiveAudioAttachment}
        isListeningLesson={isListeningDoc || isListeningLesson}
        aiReadText={aiReadText}
        isAiReadOpen={isAiReadOpen}
        onCloseAiRead={() => setIsAiReadOpen(false)}
        onAttachAudio={handleAttachAudioToDoc}
        onRemoveAudio={hasLocalAudio ? handleRemoveAudioFromDoc : null}
        roadmapSessions={roadmapSessions}
        currentSessionIndex={currentSessionIndex}
        onMoveAudioToSession={onMoveAudioToSession}
        onDetachAudio={onDetachAudio}
        onNotify={onNotify}
      />

      {/* Slim Single-Row Detected Vocabulary Strip */}
      {!isStudentMode && detectedVocabCandidates.length > 0 && !dismissVocabBanner && (
        <div
          data-no-vocab-highlight="true"
          className="mb-2.5 rounded-xl bg-gradient-to-r from-[#FFF3CC] via-[#FFFDF5] to-[#FADADD]/85 border border-[#E8B4BA] px-3 py-1.5 shadow-sm flex flex-wrap items-center justify-between gap-2 animate-pop-in"
        >
          <div className="flex items-center gap-2 min-w-0 text-xs font-bold text-[#5C4033]">
            <span className="shrink-0">✨</span>
            <span className="truncate">
              Phát hiện <strong>{detectedVocabCandidates.length} từ vựng</strong> nổi bật trong bài — lưu nhanh vào Flashcard?
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSaveVocabModal(true)}
              className="btn-pink px-3 py-1 text-xs"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Lưu từ vựng
            </button>
            <button
              type="button"
              onClick={() => setDismissVocabBanner(true)}
              className="p-1 rounded-lg hover:bg-white/70 text-[#8C6D5D]"
              title="Ẩn thông báo này"
              aria-label="Ẩn thông báo từ vựng"
            >
              <XCircle className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split-Screen X-Ray Workspace */}
      <div
        className={`pt-1 grid gap-5 items-start ${
          showSourcePanel && hasSourcePreview
            ? 'grid-cols-1 lg:grid-cols-12'
            : 'grid-cols-1 max-w-4xl mx-auto'
        }`}
      >
        {/* LEFT PANEL: Upgraded Reading Text + Key Vocabulary / Original PDF Image Switcher */}
        {showSourcePanel && hasSourcePreview && (
          <aside className="lg:col-span-5 lg:sticky lg:top-20 card-pastel p-4 overflow-hidden flex flex-col max-h-[82dvh]">
            {/* 2-Tab Switcher Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#EFE2D2] shrink-0">
              <div className="inline-flex bg-[#FFF8E3] p-1 rounded-2xl border border-[#EFE2D2]">
                <button
                  type="button"
                  onClick={() => setLeftPanelTab('reading')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all inline-flex items-center gap-1.5 ${
                    leftPanelTab === 'reading'
                      ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                      : 'text-[#7D5D4E] hover:text-[#5C4033]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Văn bản bài đọc
                </button>
                <button
                  type="button"
                  onClick={() => setLeftPanelTab('original')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all inline-flex items-center gap-1.5 ${
                    leftPanelTab === 'original'
                      ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                      : 'text-[#7D5D4E] hover:text-[#5C4033]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Ảnh PDF gốc
                </button>
              </div>

              {/* Controls depending on active left tab */}
              {leftPanelTab === 'reading' ? (
                <div className="flex items-center gap-1 shrink-0" title="Chỉnh cỡ chữ bài đọc">
                  <button
                    type="button"
                    onClick={() => setReadingFontSize((s) => Math.max(14, s - 1))}
                    className="px-2 py-1 rounded-lg bg-[#FFF8E3] hover:bg-[#FADADD]/50 text-xs font-black text-[#5C4033]"
                  >
                    A-
                  </button>
                  <span className="text-[11px] font-bold text-[#8C6D5D] w-8 text-center">
                    {readingFontSize}px
                  </span>
                  <button
                    type="button"
                    onClick={() => setReadingFontSize((s) => Math.min(21, s + 1))}
                    className="px-2 py-1 rounded-lg bg-[#FFF8E3] hover:bg-[#FADADD]/50 text-xs font-black text-[#5C4033]"
                  >
                    A+
                  </button>
                </div>
              ) : (
                hasOriginalImages && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.max(80, z - 25))}
                      className="p-1.5 rounded-lg bg-[#FFF8E3] hover:bg-[#FADADD]/50 text-[#5C4033]"
                      title="Thu nhỏ"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-bold text-[#8C6D5D] w-10 text-center">
                      {imageZoom}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.min(200, z + 25))}
                      className="p-1.5 rounded-lg bg-[#FFF8E3] hover:bg-[#FADADD]/50 text-[#5C4033]"
                      title="Phóng to"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )
              )}
            </div>

            {/* LEFT TAB 1: VĂN BẢN BÀI ĐỌC + HỘP TỪ VỰNG CẦN HỌC */}
            {leftPanelTab === 'reading' ? (
              <div className="overflow-y-auto pr-1 space-y-4 flex-1">
                {/* Selectable Reading Passage */}
                {hasReadableText ? (
                  <div className="rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2] p-4 sm:p-5">
                    <div className="mb-3 px-3 py-1.5 rounded-xl bg-[#FCE8EA]/70 border border-[#F3C8CE] text-[11px] font-extrabold text-[#7D5D4E] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#D97A87] shrink-0" />
                      Bôi đen từ mới để lưu vào Flashcard · Bấm vào từ gạch chân để tra &amp; ôn nhanh
                    </div>

                    <article
                      key={`reading_${documentRecord?.id || 'doc'}_${documentRecord?.regeneratedAt || 0}`}
                      style={{ fontSize: `${readingFontSize}px` }}
                      className="text-[#5C4033] leading-[1.88] space-y-3.5 select-text"
                    >
                      {(readingPassageText || sourcePreview?.text || '')
                        .split(/\n{2,}/)
                        .map((block) => block.trim())
                        .filter(Boolean)
                        .map((block, bIdx) => {
                          const isHeading =
                            bIdx === 0 &&
                            block.length <= 95 &&
                            !block.includes('\n') &&
                            !/[.!?]$/.test(block);
                          if (isHeading) {
                            return (
                              <h3
                                key={bIdx}
                                className="font-display font-bold text-lg sm:text-xl text-[#5C4033] pb-2 border-b-2 border-[#FADADD] leading-snug"
                              >
                                <SavedKeywordHighlighter text={block} />
                              </h3>
                            );
                          }
                          return (
                            <p key={bIdx} className="whitespace-pre-line font-medium">
                              <SavedKeywordHighlighter text={block} />
                            </p>
                          );
                        })}
                    </article>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#FFF8E3]/70 border border-[#EFE0B9] p-5 text-center text-xs sm:text-sm text-[#7D5D4E]">
                    Tài liệu này chưa có đoạn văn đọc hiểu riêng — bạn có thể bấm sang tab{' '}
                    <button
                      type="button"
                      onClick={() => setLeftPanelTab('original')}
                      className="font-extrabold text-[#5C4033] underline"
                    >
                      Ảnh PDF gốc
                    </button>{' '}
                    để đối chiếu hình ảnh nhé!
                  </div>
                )}

                {/* HỘP TỪ VỰNG CẦN HỌC (key_vocabulary) */}
                {keyVocabulary.length > 0 && (
                  <div
                    data-no-vocab-highlight="true"
                    className="rounded-2xl bg-gradient-to-br from-[#FFF8E3] via-[#FFFDF5] to-[#FCE8EA]/70 border-2 border-[#EED9B7] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display font-bold text-sm sm:text-base text-[#5C4033] flex items-center gap-1.5">
                          🌟 Từ vựng cần học ({keyVocabulary.length})
                        </h4>
                        <p className="text-[11px] font-semibold text-[#8C6D5D]">
                          Từ khóa quan trọng nhất rút ra từ bài đọc này
                        </p>
                      </div>

                      {(() => {
                        const allSaved = keyVocabulary.every((v) =>
                          savedTermsSet.has(v.term.trim().toLowerCase())
                        );
                        return (
                          <button
                            type="button"
                            onClick={handleSaveAllKeyVocab}
                            className={`px-3 py-1.5 text-xs ${
                              allSaved ? 'btn-sage' : 'btn-pink'
                            }`}
                          >
                            {allSaved ? (
                              <>
                                <BookmarkCheck className="w-3.5 h-3.5" />
                                Đã lưu tất cả
                              </>
                            ) : (
                              <>
                                <BookmarkPlus className="w-3.5 h-3.5" />+ Lưu tất cả vào Flashcard
                              </>
                            )}
                          </button>
                        );
                      })()}
                    </div>

                    <div className="space-y-2.5">
                      {keyVocabulary.map((vocab, vIdx) => {
                        const isSaved = savedTermsSet.has(vocab.term.trim().toLowerCase());
                        return (
                          <div
                            key={`${vocab.term}_${vIdx}`}
                            className="p-3 rounded-xl bg-white/95 border border-[#EFE2D2] space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(vocab.lang || worksheet?.detected_language) &&
                                    LANG_META[vocab.lang || worksheet?.detected_language] && (
                                      <span
                                        className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full border ${
                                          LANG_META[vocab.lang || worksheet?.detected_language]
                                            .pillTone
                                        }`}
                                      >
                                        {
                                          LANG_META[vocab.lang || worksheet?.detected_language]
                                            .badgeLabel
                                        }
                                      </span>
                                    )}
                                  <span className="font-display font-bold text-sm sm:text-base text-[#5C4033]">
                                    {vocab.term}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      speakVocabulary(vocab.term, {
                                        lang: vocab.lang || worksheet?.detected_language,
                                      })
                                    }
                                    className="p-1 rounded-lg bg-[#FFF8E3] hover:bg-[#FADADD]/70 text-[#5C4033]"
                                    title="Nghe phát âm chuẩn bản xứ"
                                  >
                                    <Volume2 className="w-3.5 h-3.5" />
                                  </button>
                                  {vocab.phonetic && (
                                    <span className="text-xs font-mono text-[#8C6D5D]">
                                      {vocab.phonetic}
                                    </span>
                                  )}
                                  {(vocab.sino_vietnamese || vocab.sinoVietnamese) && (
                                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF0F1] text-[#B93440] border border-[#FFD4D8]">
                                      Hán Việt: {vocab.sino_vietnamese || vocab.sinoVietnamese}
                                    </span>
                                  )}
                                  {vocab.part_of_speech && (
                                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033]">
                                      {vocab.part_of_speech}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs sm:text-sm font-extrabold text-[#265C46] mt-0.5">
                                  {vocab.meaning_vi}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleSaveKeyVocabItem(vocab)}
                                className={`shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition-all inline-flex items-center gap-1 ${
                                  isSaved
                                    ? 'bg-[#D4F5E6] text-[#265C46] border-[#8ADAB9]'
                                    : 'bg-[#FFFDF5] hover:bg-[#FADADD]/70 text-[#5C4033] border-[#E5D4C0]'
                                }`}
                              >
                                {isSaved ? (
                                  <>
                                    <Check className="w-3 h-3" /> Đã lưu
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-3 h-3" /> Lưu từ
                                  </>
                                )}
                              </button>
                            </div>

                            {vocab.example_sentence && (
                              <div className="text-[11px] sm:text-xs text-[#5C4033] bg-[#FFFDF5] px-2.5 py-1.5 rounded-lg border border-[#F3EAE0] leading-relaxed">
                                <span className="font-semibold">💬 {vocab.example_sentence}</span>
                                {vocab.example_vi && (
                                  <div className="text-[#8C6D5D] mt-0.5">→ {vocab.example_vi}</div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* LEFT TAB 2: ẢNH PDF GỐC (giữ nguyên trình xem ảnh PDF & phóng to/thu nhỏ) */
              <div className="flex-1 overflow-hidden flex flex-col">
                {hasOriginalImages ? (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5 mb-3 overflow-x-auto pb-1 shrink-0">
                      {sourcePreview.images.map((_, idx) => {
                        const realPdfPage =
                          Array.isArray(sourcePreview.pageNumbers) &&
                          sourcePreview.pageNumbers[idx] != null
                            ? sourcePreview.pageNumbers[idx]
                            : Number.isFinite(Number(sourcePreview.pdfStartPage))
                              ? Number(sourcePreview.pdfStartPage) + idx
                              : idx + 1;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setActiveImageIdx(idx)}
                            className={`px-3 py-1 rounded-xl text-xs font-extrabold border shrink-0 transition-all ${
                              activeImageIdx === idx
                                ? 'bg-[#FADADD] border-[#E08A95] text-[#5C4033]'
                                : 'bg-[#FFFDF5] border-[#E5D4C0] text-[#8C6D5D]'
                            }`}
                          >
                            PDF tr. {realPdfPage}
                          </button>
                        );
                      })}
                      {sourcePreview.bookStartPage &&
                        sourcePreview.pdfStartPage &&
                        sourcePreview.bookStartPage !== sourcePreview.pdfStartPage && (
                          <span className="text-[11px] font-bold text-[#8C6D5D] px-2 py-0.5 rounded-lg bg-[#FFF8E3] border border-[#EFE0B9] shrink-0">
                            Sách in tr. {sourcePreview.bookStartPage}
                            {sourcePreview.bookEndPage &&
                            sourcePreview.bookEndPage !== sourcePreview.bookStartPage
                              ? `–${sourcePreview.bookEndPage}`
                              : ''}
                          </span>
                        )}
                      {!isStudentMode && (
                        <button
                          type="button"
                          disabled={uploadingPageImgNow}
                          onClick={() => pageImageInputRef.current?.click()}
                          className="ml-auto px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-white hover:bg-[#FFF8E3] border border-[#E5D4C0] text-[#5C4033] inline-flex items-center gap-1 shrink-0 transition-colors"
                          title="Tải thêm hoặc bấm Ctrl+V để dán ảnh chụp trang học"
                        >
                          {uploadingPageImgNow ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3 text-[#D97A87]" />
                          )}
                          <span>+ Dán/Tải ảnh</span>
                        </button>
                      )}
                    </div>

                    <div className="flex-1 overflow-auto rounded-xl border border-[#EFE2D2] bg-[#FFF8E3]/40 p-2">
                      <img
                        key={`pdf_img_${documentRecord?.id || 'doc'}_${activeImageIdx}`}
                        src={
                          sourcePreview.images[
                            Math.min(activeImageIdx, Math.max(0, sourcePreview.images.length - 1))
                          ] || sourcePreview.images[0]
                        }
                        alt="Tài liệu gốc"
                        loading="lazy"
                        decoding="async"
                        style={{ width: `${imageZoom}%`, maxWidth: 'none' }}
                        className="rounded-lg shadow-sm mx-auto transition-all"
                      />
                    </div>
                  </>
                ) : (
                  <div className="flex-1 overflow-y-auto rounded-xl bg-[#FFFDF5] dark:bg-slate-900/70 border border-[#EFE2D2] dark:border-white/10 p-4 space-y-3">
                    {documentRecord?.isRoadmapDay ||
                    sourcePreview?.type === 'pdf' ||
                    sourcePreview?.cloudTextOnly ? (
                      <div className="p-3.5 rounded-xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-400/30 text-sky-900 dark:text-sky-100 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-black">
                          <FileText className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" />
                          <span>Ảnh gốc lưu trên máy tải sách</span>
                        </div>
                        <p className="text-xs font-medium text-sky-800/90 dark:text-sky-200/90 leading-relaxed">
                          Thiết bị hiện tại chưa lưu file PDF gốc. Toàn bộ văn bản bài đọc và câu hỏi đã được đồng bộ đầy đủ từ đám mây — nếu bài có câu hỏi xem hình/sơ đồ, bạn có thể nạp lại file PDF hoặc dán nhanh ảnh trang ngay dưới đây!
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {hasReadableText && (
                            <button
                              type="button"
                              onClick={() => setLeftPanelTab('reading')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold transition-colors"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Mở Văn bản bài đọc
                            </button>
                          )}

                          {!isStudentMode && (
                            <>
                              <button
                                type="button"
                                disabled={relinkingPdfNow}
                                onClick={() => relinkPdfInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-400/40 text-xs font-extrabold transition-colors disabled:opacity-60"
                                title="Chọn lại đúng file PDF sách từ máy tính/điện thoại để nạp vào IndexedDB mà không mất tiến độ"
                              >
                                {relinkingPdfNow ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <FolderOpen className="w-3.5 h-3.5" />
                                )}
                                <span>📂 Nạp lại file PDF từ máy</span>
                              </button>

                              <button
                                type="button"
                                disabled={uploadingPageImgNow}
                                onClick={() => setShowPasteImageHint((prev) => !prev)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 text-rose-900 dark:text-rose-100 border border-rose-300 dark:border-rose-400/40 text-xs font-extrabold transition-colors disabled:opacity-60"
                                title="Chọn ảnh hoặc dán Ctrl+V ảnh chụp trang này để nén nhẹ & lưu lên đám mây"
                              >
                                {uploadingPageImgNow ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ImageIcon className="w-3.5 h-3.5" />
                                )}
                                <span>🖼️ Dán / Tải ảnh trang này</span>
                              </button>
                            </>
                          )}
                        </div>

                        {showPasteImageHint && !isStudentMode && (
                          <div className="mt-2 p-3 rounded-xl bg-white/90 dark:bg-slate-900/80 border-2 border-dashed border-rose-300 dark:border-rose-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-pop-in">
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                              Bấm <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 font-mono font-bold">Ctrl+V</kbd> để dán ảnh chụp màn hình ngay lập tức, hoặc chọn file ảnh từ máy (tự nén nhẹ ~80KB &amp; đồng bộ đám mây).
                            </div>
                            <button
                              type="button"
                              disabled={uploadingPageImgNow}
                              onClick={() => pageImageInputRef.current?.click()}
                              className="btn-pink px-3 py-1.5 text-xs shrink-0"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Chọn file ảnh
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#8C6D5D] dark:text-slate-300">
                        <FileText className="w-3.5 h-3.5" /> Tài liệu này được nhập từ văn bản/Word (không có ảnh PDF)
                      </div>
                    )}
                    {(sourcePreview?.text || readingPassageText) && (
                      <pre className="text-xs sm:text-sm text-[#5C4033] dark:text-slate-100 whitespace-pre-wrap font-sans leading-relaxed">
                        {sourcePreview?.text || readingPassageText}
                      </pre>
                    )}
                  </div>
                )}

                {/* Hidden file inputs for quick PDF relink & compressed page image upload */}
                <input
                  ref={relinkPdfInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleQuickRelinkPdfFile(file);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={pageImageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) handleSelectPageImageFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>
            )}
          </aside>
        )}

        {/* RIGHT PANEL: Interactive Exercise Canvas */}
        <section
          ref={canvasRef}
          className={showSourcePanel && hasSourcePreview ? 'lg:col-span-7 space-y-5' : 'space-y-5'}
        >
          {worksheet.sections.map((section, sIdx) => {
            const typeMeta = EXERCISE_TYPE_LABELS[section.exercise_type] || EXERCISE_TYPE_LABELS.short_answer;

            return (
              <div key={section.section_id || sIdx} className="card-pastel p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full ${typeMeta.bg}`}
                  >
                    <span>{typeMeta.emoji}</span>
                    {typeMeta.label}
                  </span>
                  <span className="text-xs font-bold text-[#9B7B6B]">
                    {section.items.length} câu hỏi
                  </span>
                </div>

                <h3 className="font-display text-base sm:text-lg font-bold text-[#5C4033] mb-4 leading-snug">
                  <SavedKeywordHighlighter text={section.instruction} />
                </h3>

                {section.exercise_type === 'fill_in_blanks' &&
                  renderFillInBlanksSection(
                    section,
                    worksheet.sections.findIndex((s) => s.exercise_type === 'fill_in_blanks') === sIdx
                  )}
                {section.exercise_type === 'multiple_choice' && renderMultipleChoiceSection(section)}
                {(section.exercise_type === 'translation' || section.exercise_type === 'short_answer') &&
                  renderOpenOrShortSection(section)}
              </div>
            );
          })}

          {/* Primary Submit / Grade Bar */}
          <div className="card-pastel p-5 flex flex-col sm:flex-row items-center justify-between gap-4 bg-gradient-to-r from-[#FFFDF5] to-[#FFF8E3]">
            <div className="text-center sm:text-left">
              <h4 className="font-display font-bold text-base text-[#5C4033]">
                {gradedResult
                  ? 'Bạn có thể chỉnh sửa lại câu trả lời và bấm chấm lại bất cứ lúc nào!'
                  : answeredCount === allItems.length
                    ? 'Tuyệt vời! Bạn đã hoàn thành đủ tất cả các câu rồi nè!'
                    : `Còn ${allItems.length - answeredCount} câu chưa điền — bạn vẫn có thể chấm thử ngay.`}
              </h4>
              <p className="text-xs text-[#8C6D5D] mt-0.5">
                Đạt từ 80% trở lên sẽ nhận pháo hoa chúc mừng & thưởng thêm ⭐ XP!
              </p>
            </div>

            <button
              type="button"
              onClick={handleGradeExercise}
              disabled={isGrading}
              className="btn-sage px-7 py-3.5 text-base w-full sm:w-auto shrink-0"
            >
              {isGrading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {gradingStatusText || 'Trợ lý Mavis AI đang chấm điểm...'}
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  {gradedResult ? 'Chấm điểm lại ngay' : 'Chấm điểm ngay'}
                </>
              )}
            </button>
          </div>

          {/* Deep-Dive Full-Coverage Booster ("Tạo thêm bài tập đào sâu (+8 câu)") */}
          {!isStudentMode && Boolean(deepDiveSourceText) && (
            <div
              data-no-vocab-highlight="true"
              className="rounded-3xl bg-white/90 dark:bg-slate-900/80 border-2 border-amber-300/80 dark:border-amber-400/30 p-4 sm:p-5 shadow-soft flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5"
            >
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100/90 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-300/70 dark:border-amber-400/30 mb-1.5">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>ĐÀO SÂU TOÀN BÀI · HIỆN CÓ {allItems.length} CÂU</span>
                </div>
                <h4 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                  Muốn luyện kỹ hơn các đoạn giữa &amp; cuối trang?
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                  Mavis AI sẽ đối chiếu {allItems.length} câu đã có và sinh thêm 8–10 câu hỏi mới xoáy vào chi tiết chưa được khai thác.
                </p>
              </div>

              <button
                type="button"
                data-deep-dive-btn="true"
                onClick={handleGenerateDeepDive}
                disabled={isGeneratingDeepDive}
                className="w-full sm:w-auto shrink-0 min-h-[44px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#5C4033] to-[#7D4E3D] hover:brightness-110 dark:from-amber-500 dark:to-rose-500 text-white dark:text-slate-950 text-xs sm:text-sm font-extrabold shadow-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60"
              >
                {isGeneratingDeepDive ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Đang tạo thêm +8 câu...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                    <span>Tạo thêm bài tập đào sâu (+8 câu)</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Infinite Practice Mode ("Biến hóa đề tương tự") — hidden in focused shared student or roadmap view */}
          {!isStudentMode && onGenerateRemix && (
            <div className="rounded-3xl bg-gradient-to-br from-[#FCE8EA] via-[#FFFDF5] to-[#FFF3CC] border-2 border-[#F2C8CE] p-5 sm:p-6 shadow-soft">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-white text-[#5C4033] border border-[#EFE2D2] mb-2">
                    <Wand2 className="w-3.5 h-3.5 text-[#D97A87]" />
                    CHẾ ĐỘ LUYỆN TẬP VÔ TẬN
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#5C4033]">
                    Biến hóa đề tương tự với bối cảnh truyện cực cuốn!
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7D5D4E] mt-1 max-w-xl">
                    Giữ nguyên 100% kiến thức ngữ pháp / từ vựng / dạng toán của bài này nhưng biến tấu thành 6–8 câu hỏi hoàn toàn mới.
                  </p>

                  <div className="flex flex-wrap gap-2 mt-3">
                    {[
                      { id: 'detective', label: '🕵️ Vụ án trinh thám' },
                      { id: 'adventure', label: '🧭 Phiêu lưu kỳ thú' },
                      { id: 'daily_story', label: '☕ Chuyện đời thường' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setRemixTheme(t.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition-all ${
                          remixTheme === t.id
                            ? 'bg-[#5C4033] text-[#FFFDF5] border-[#5C4033]'
                            : 'bg-white text-[#5C4033] border-[#E5D4C0] hover:bg-[#FFF8E3]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onGenerateRemix?.(worksheet, remixTheme)}
                  disabled={isRemixing}
                  className="btn-pink px-5 py-3.5 text-sm w-full md:w-auto shrink-0"
                >
                  {isRemixing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Đang biến hóa đề mới...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Biến hóa đề tương tự ✨
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Save Detected Vocabulary Modal (Word Bank / Key Vocabulary -> Daily or Project Deck) */}
      <SaveVocabModal
        isOpen={showSaveVocabModal}
        candidates={detectedVocabCandidates}
        existingFlashcards={flashcards}
        existingDecks={flashcardDecks}
        defaultDeckName={worksheet.title}
        worksheetContext={
          readingPassageText ||
          (worksheet.sections || []).map((s) => s.passage_or_content || '').join('\n')
        }
        apiKey={apiKey}
        model={model}
        onConfirmSave={({ newDeck, cards }) => {
          if (onSaveVocabBatch) {
            onSaveVocabBatch({ newDeck, cards });
          } else {
            cards.forEach((c) => onSaveFlashcard?.(c));
          }
          setDismissVocabBanner(true);
        }}
        onClose={() => setShowSaveVocabModal(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
