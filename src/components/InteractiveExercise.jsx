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
} from 'lucide-react';
import HighlightTooltip from './HighlightTooltip';
import MavisMascot from './MavisMascot';
import { gradeTranslationWithAI } from '../services/geminiService';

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
        : 'Bạn đã nắm được một phần ý chính. Hãy đối chiếu với câu tham khảo và nhập Gemini API Key để Mavis chấm sắc thái chuẩn xác hơn nhé!',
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
  apiKey,
  isAiReady,
  model,
  onUpdateDocument,
  onExerciseGraded,
  onSaveFlashcard,
  onGenerateRemix,
  isRemixing,
  onBackToUpload,
  onOpenApiKeyModal,
  onNotify,
}) {
  const worksheet = documentRecord?.worksheet;
  const sourcePreview = documentRecord?.sourcePreview;
  const hasSourcePreview = Boolean(
    sourcePreview &&
      ((sourcePreview.images && sourcePreview.images.length > 0) ||
        (sourcePreview.text && sourcePreview.text.trim().length > 0))
  );

  const [showSourcePanel, setShowSourcePanel] = useState(hasSourcePreview);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [imageZoom, setImageZoom] = useState(100);

  const [userAnswers, setUserAnswers] = useState(documentRecord?.userAnswers || {});
  const [hintLevels, setHintLevels] = useState(documentRecord?.hintLevels || {});
  const [assistedItems, setAssistedItems] = useState(documentRecord?.assistedItems || {});
  const [gradedResult, setGradedResult] = useState(documentRecord?.gradedResult || null);

  const [openHintItemId, setOpenHintItemId] = useState(null);
  const [openExplanations, setOpenExplanations] = useState({});
  const [activeMcItemId, setActiveMcItemId] = useState(null);
  const [isGrading, setIsGrading] = useState(false);
  const [remixTheme, setRemixTheme] = useState('detective');

  const canvasRef = useRef(null);

  // Sync local state when switching between documents in SavedLibrary
  useEffect(() => {
    setUserAnswers(documentRecord?.userAnswers || {});
    setHintLevels(documentRecord?.hintLevels || {});
    setAssistedItems(documentRecord?.assistedItems || {});
    setGradedResult(documentRecord?.gradedResult || null);
    setOpenHintItemId(null);
    setOpenExplanations({});
    setActiveImageIdx(0);
    setImageZoom(100);
    const hasSrc = Boolean(
      documentRecord?.sourcePreview &&
        ((documentRecord.sourcePreview.images && documentRecord.sourcePreview.images.length > 0) ||
          (documentRecord.sourcePreview.text && documentRecord.sourcePreview.text.trim().length > 0))
    );
    setShowSourcePanel(hasSrc);
  }, [documentRecord?.id]);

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

  // Keyboard shortcuts 1-4 for active Multiple Choice card
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (gradedResult) return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;

      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx === -1 || mcItems.length === 0) return;

      const currentMc = mcItems.find((it) => it.item_id === activeMcItemId) || mcItems[0];
      if (!currentMc || !currentMc.options?.[idx]) return;

      e.preventDefault();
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
  }, [mcItems, activeMcItemId, userAnswers, hintLevels, assistedItems, gradedResult]);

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

  // Submit & Auto-Grade
  const handleGradeExercise = async () => {
    if (!allItems.length) return;
    setIsGrading(true);

    try {
      const itemResults = {};
      const wrongItemsToLog = [];
      let correctCount = 0;

      // Run objective grading immediately, collect translation items for AI semantic grading
      const translationTasks = [];

      for (const item of allItems) {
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

      // Grade translation items in parallel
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
                  subject: worksheet.subject,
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

      const totalCount = allItems.length;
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
        gradedAt: new Date().toISOString(),
        items: itemResults,
      };

      setGradedResult(finalResult);
      setOpenHintItemId(null);

      // Auto-expand explanations for wrong items
      const autoOpenExp = {};
      wrongItemsToLog.forEach(({ item }) => {
        autoOpenExp[item.item_id] = true;
      });
      setOpenExplanations(autoOpenExp);

      persistProgress(userAnswers, hintLevels, assistedItems, finalResult);

      if (percent >= 80) {
        fireCelebrationConfetti();
      }

      onExerciseGraded?.({
        documentId: documentRecord.id,
        worksheetTitle: worksheet.title,
        subject: worksheet.subject,
        result: finalResult,
        wrongItems: wrongItemsToLog,
        xpEarned,
      });
    } finally {
      setIsGrading(false);
    }
  };

  const handleResetExercise = () => {
    setUserAnswers({});
    setHintLevels({});
    setAssistedItems({});
    setGradedResult(null);
    setOpenHintItemId(null);
    setOpenExplanations({});
    persistProgress({}, {}, {}, null);
    onNotify?.('Đã làm mới bài tập! Chúc bạn chinh phục 100% nhé ✨', 'info');
  };

  const answeredCount = allItems.filter(
    (it) => String(userAnswers[it.item_id] || '').trim().length > 0
  ).length;
  const progressPercent =
    allItems.length > 0 ? Math.round((answeredCount / allItems.length) * 100) : 0;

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
            <div className="p-2.5 rounded-xl bg-[#EEFAF5] border border-[#A8E6CF] animate-pop-in">
              <span className="font-extrabold text-[#265C46]">Nấc 3 (Đáp án mở khóa): </span>
              <span className="font-black text-[#265C46] bg-white px-2 py-0.5 rounded-lg border border-[#A8E6CF]">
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

  // Render expandable "Tại sao lại thế?" box
  const renderExplanationBox = (item, idxLabel) => {
    const res = gradedResult?.items?.[item.item_id];
    if (!res) return null;
    const isOpen = Boolean(openExplanations[item.item_id]);

    return (
      <div className="mt-2">
        <button
          type="button"
          onClick={() => toggleExplanation(item.item_id)}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7D5D4E] hover:text-[#5C4033] bg-[#FFF8E3] hover:bg-[#FFF0C2] px-3 py-1.5 rounded-xl border border-[#EFE0B9] transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#D9A526]" />
          {idxLabel ? `Câu ${idxLabel}: ` : ''}Tại sao lại thế?
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {isOpen && (
          <div className="mt-2 p-3.5 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2] text-xs sm:text-sm text-[#5C4033] leading-relaxed animate-pop-in">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="font-extrabold text-[#265C46] bg-[#D4F5E6] px-2.5 py-0.5 rounded-lg">
                Đáp án chuẩn: {item.correct_answer}
              </span>
              {item.acceptable_variants?.length > 0 && (
                <span className="text-[11px] font-bold text-[#7D5D4E]">
                  (Hoặc: {item.acceptable_variants.join(' / ')})
                </span>
              )}
              {res.isAssisted && (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FADADD] text-[#5C4033]">
                  Đã dùng gợi ý Nấc 3
                </span>
              )}
            </div>
            <p>{item.explanation_vi}</p>
          </div>
        )}
      </div>
    );
  };

  // Render inline passage with {{blank_X}} replaced directly by auto-expanding inputs
  const renderFillInBlanksSection = (section) => {
    const passage = section.passage_or_content || '';
    const itemsById = new Map();
    const itemsByLower = new Map();
    section.items.forEach((it) => {
      itemsById.set(it.item_id, it);
      itemsByLower.set(it.item_id.toLowerCase(), it);
    });

    const renderedItemIds = new Set();
    let fallbackCursor = 0;

    const resolveItemForToken = (rawKey) => {
      const key = rawKey.trim();
      if (itemsById.has(key)) return itemsById.get(key);
      if (itemsByLower.has(key.toLowerCase())) return itemsByLower.get(key.toLowerCase());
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

      const charWidth = Math.min(34, Math.max(9, val.length + 3));

      let inputStyle =
        'bg-[#FFFDF5] border-[#DEC9B3] text-[#5C4033] focus:border-[#E88D99] focus:bg-white';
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
            <span className="inline-flex items-center gap-1 text-xs font-extrabold px-2 py-0.5 rounded-lg bg-[#D4F5E6] text-[#265C46] border border-[#8ADAB9]">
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
            if (!match) return <React.Fragment key={`txt_${tIdx}`}>{token}</React.Fragment>;

            const item = resolveItemForToken(match[1]);
            if (!item) return <React.Fragment key={`unk_${tIdx}`}>{token}</React.Fragment>;

            renderedItemIds.add(item.item_id);
            const numLabel = section.items.findIndex((x) => x.item_id === item.item_id) + 1;
            return renderBlankWidget(item, numLabel);
          })}
        </p>
      );
    });

    // Fallback: any items not referenced in passage_or_content
    const orphanItems = section.items.filter((it) => !renderedItemIds.has(it.item_id));
    const activeHintItem = section.items.find((it) => it.item_id === openHintItemId);

    return (
      <div>
        {passage.trim() && (
          <div className="p-4 sm:p-6 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2] shadow-inner">
            {renderedParagraphs}
          </div>
        )}

        {/* Active 3-tier hint popover for any blank in this passage */}
        {activeHintItem && renderHintPopover(activeHintItem)}

        {/* Orphan items if passage didn't contain their placeholder */}
        {orphanItems.length > 0 && (
          <div className="mt-4 space-y-3">
            {orphanItems.map((item) => {
              const idx = section.items.findIndex((x) => x.item_id === item.item_id) + 1;
              return (
                <div
                  key={item.item_id}
                  className="p-3.5 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2]"
                >
                  <p className="text-sm font-bold text-[#5C4033] mb-2">
                    {idx}. {item.question_text}
                  </p>
                  {renderBlankWidget(item, idx)}
                </div>
              );
            })}
          </div>
        )}

        {/* Post-grading Explanations list for all blanks in this section */}
        {gradedResult && (
          <div className="mt-4 pt-3 border-t-2 border-dashed border-[#EFE2D2] space-y-2">
            <p className="text-xs font-extrabold text-[#8C6D5D] uppercase tracking-wider">
              Giải thích từng ô trống
            </p>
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
                    } ${isOpen ? 'ring-2 ring-[#FFE28A]' : ''}`}
                  >
                    {res?.isCorrect ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    Ô #{idx + 1}: Tại sao lại thế?
                  </button>
                );
              })}
            </div>

            {section.items.map((item, idx) => {
              if (!openExplanations[item.item_id]) return null;
              const res = gradedResult.items?.[item.item_id];
              return (
                <div
                  key={`exp_${item.item_id}`}
                  className="p-3.5 rounded-2xl bg-[#FFF8E3]/70 border-2 border-[#EFE0B9] text-xs sm:text-sm text-[#5C4033] animate-pop-in"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="font-extrabold">
                      💡 Ô #{idx + 1} — Đáp án đúng:{' '}
                      <span className="text-[#265C46] bg-[#D4F5E6] px-2 py-0.5 rounded-lg">
                        {item.correct_answer}
                      </span>
                    </span>
                    {res?.isAssisted && (
                      <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FADADD]">
                        Có hỗ trợ
                      </span>
                    )}
                  </div>
                  <p className="leading-relaxed">{item.explanation_vi}</p>
                </div>
              );
            })}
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
          {section.passage_or_content}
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
                  {item.question_text}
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

                return (
                  <button
                    key={`${item.item_id}_opt_${optIdx}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveMcItemId(item.item_id);
                      handleAnswerChange(item.item_id, option);
                    }}
                    className={`group text-left px-3.5 py-3 rounded-2xl border-2 transition-all active:translate-y-[2px] active:shadow-none flex items-center justify-between gap-2.5 ${cardStyle}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-white text-[#5C4033] border-[#E08A95]'
                            : 'bg-[#FFF8E3] text-[#5C4033] border-[#EFE0B9]'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="text-sm font-bold leading-snug break-words">{option}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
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
                  </button>
                );
              })}
            </div>

            {renderHintPopover(item)}
            {renderExplanationBox(item)}
          </div>
        );
      })}
    </div>
  );

  // Render Translation or Short Answer Section
  const renderOpenOrShortSection = (section) => {
    const isTranslation = section.exercise_type === 'translation';

    return (
      <div className="space-y-4">
        {section.passage_or_content?.trim() && (
          <div className="p-4 rounded-2xl bg-[#FFF8E3]/70 border-2 border-[#EFE2D2] text-sm sm:text-base text-[#5C4033] whitespace-pre-line leading-relaxed">
            {section.passage_or_content}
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
                    {item.question_text}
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
              {renderExplanationBox(item)}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 pb-24 pt-3">
      {/* Top Workspace Header */}
      <div className="card-pastel p-4 sm:p-5 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToUpload}
              className="p-2.5 rounded-xl bg-[#FFF8E3] hover:bg-[#FADADD]/60 border border-[#EFE2D2] text-[#5C4033] shrink-0 transition-colors"
              title="Quay lại trang tải tài liệu"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#FADADD] text-[#5C4033]">
                  {worksheet.subject || 'Tổng hợp'}
                </span>
                {documentRecord.isDemo && (
                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500]">
                    Đề Mẫu Tương Tác
                  </span>
                )}
                {documentRecord.isRemix && (
                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46]">
                    Biến hóa vô tận ✨
                  </span>
                )}
                <span className="text-xs font-bold text-[#8C6D5D]">
                  {answeredCount}/{allItems.length} câu đã điền
                </span>
              </div>
              <h1 className="font-display text-lg sm:text-2xl font-bold text-[#5C4033] leading-snug truncate">
                {worksheet.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasSourcePreview && (
              <button
                type="button"
                onClick={() => setShowSourcePanel((v) => !v)}
                className="btn-cream px-3.5 py-2 text-xs sm:text-sm"
              >
                {showSourcePanel ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showSourcePanel ? 'Ẩn tài liệu gốc' : 'Xem tài liệu gốc'}
              </button>
            )}
            <button
              type="button"
              onClick={handleResetExercise}
              className="btn-cream px-3.5 py-2 text-xs sm:text-sm"
              title="Xóa hết câu trả lời để làm lại từ đầu"
            >
              <RotateCcw className="w-4 h-4" />
              Làm lại
            </button>
          </div>
        </div>

        {/* Gamified Progress Bar */}
        <div className="mt-4 flex items-center gap-3">
          <div className="flex-1 h-3 rounded-full bg-[#FFF3CC]/80 border border-[#F0DFB7] overflow-hidden">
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
          <span className="text-xs font-extrabold text-[#5C4033] min-w-[42px] text-right">
            {progressPercent}%
          </span>
        </div>

        {/* Tip strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C6D5D]">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#D97A87]" />
            Mẹo: <strong>Bôi đen bất kỳ từ hoặc câu nào</strong> bên dưới để giải thích nhanh & lưu Thẻ ghi nhớ!
          </span>
          {mcItems.length > 0 && !gradedResult && (
            <span className="hidden sm:inline-flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-[#9B7B6B]" />
              Trắc nghiệm: dùng phím <kbd className="px-1.5 py-0.5 rounded bg-[#FFF8E3] border border-[#E5D4C0] font-bold text-[#5C4033]">1–4</kbd> để chọn nhanh
            </span>
          )}
        </div>
      </div>

      {/* Score Banner when Graded */}
      {gradedResult && (
        <div
          className={`mb-5 p-5 rounded-3xl border-2 flex flex-col sm:flex-row items-center justify-between gap-4 animate-pop-in ${
            gradedResult.percent >= 80
              ? 'bg-gradient-to-r from-[#EEFAF5] via-[#FFFDF5] to-[#FFF3CC] border-[#A8E6CF]'
              : 'bg-gradient-to-r from-[#FFF0F1] via-[#FFFDF5] to-[#FFF8E3] border-[#FADADD]'
          }`}
        >
          <div className="flex items-center gap-4">
            <MavisMascot
              size={66}
              mood={gradedResult.percent >= 80 ? 'celebrate' : 'happy'}
              className="shrink-0"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#5C4033]">
                  {gradedResult.percent >= 80
                    ? 'Xuất sắc quá đi mất! 🎉'
                    : gradedResult.percent >= 50
                      ? 'Cố gắng rất tốt, sắp cán đích rồi! 💪'
                      : 'Đừng nản nhé, sai đâu Mavis ghi sổ ôn ngay! 🌱'}
                </h2>
                <span className="px-3 py-1 rounded-full bg-[#FFE28A] text-[#5C4033] text-xs font-black inline-flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" /> +{gradedResult.xpEarned} XP
                </span>
              </div>
              <p className="text-sm text-[#7D5D4E] mt-1 font-semibold">
                Bạn làm đúng{' '}
                <strong className="text-[#5C4033]">
                  {gradedResult.correctCount}/{gradedResult.totalCount} câu ({gradedResult.percent}%)
                </strong>
                {gradedResult.assistedCount > 0 && (
                  <span> · {gradedResult.assistedCount} câu có trợ giúp nấc 3</span>
                )}
                {gradedResult.correctCount < gradedResult.totalCount && (
                  <span> · Các câu sai đã tự động lưu vào Sổ tay lỗi sai!</span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetExercise}
            className="btn-cream px-4 py-2.5 text-sm shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            Thử chinh phục lại
          </button>
        </div>
      )}

      {/* Main Split-Screen X-Ray Workspace */}
      <div
        className={`grid gap-5 items-start ${
          showSourcePanel && hasSourcePreview
            ? 'grid-cols-1 lg:grid-cols-12'
            : 'grid-cols-1 max-w-4xl mx-auto'
        }`}
      >
        {/* LEFT PANEL: Original Document Viewer */}
        {showSourcePanel && hasSourcePreview && (
          <aside className="lg:col-span-5 lg:sticky lg:top-20 card-pastel p-4 overflow-hidden">
            <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#EFE2D2]">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="w-4 h-4 text-[#D97A87] shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold text-[#5C4033] truncate">
                  Tài liệu gốc: {sourcePreview.fileName || 'Bài tập'}
                </span>
              </div>

              {sourcePreview.images?.length > 0 && (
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
              )}
            </div>

            {sourcePreview.images?.length > 0 ? (
              <div>
                {sourcePreview.images.length > 1 && (
                  <div className="flex gap-1.5 mb-3 overflow-x-auto pb-1">
                    {sourcePreview.images.map((_, idx) => (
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
                        Trang {idx + 1}
                      </button>
                    ))}
                  </div>
                )}

                <div className="max-h-[68vh] overflow-auto rounded-xl border border-[#EFE2D2] bg-[#FFF8E3]/40 p-2">
                  <img
                    src={sourcePreview.images[activeImageIdx] || sourcePreview.images[0]}
                    alt="Tài liệu gốc"
                    style={{ width: `${imageZoom}%`, maxWidth: 'none' }}
                    className="rounded-lg shadow-sm mx-auto transition-all"
                  />
                </div>
              </div>
            ) : (
              <div className="max-h-[68vh] overflow-y-auto rounded-xl bg-[#FFFDF5] border border-[#EFE2D2] p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#8C6D5D] mb-2">
                  <FileText className="w-3.5 h-3.5" /> Nội dung văn bản gốc
                </div>
                <pre className="text-xs sm:text-sm text-[#5C4033] whitespace-pre-wrap font-sans leading-relaxed">
                  {sourcePreview.text}
                </pre>
              </div>
            )}
          </aside>
        )}

        {/* RIGHT PANEL: Interactive Exercise Canvas */}
        <section
          ref={canvasRef}
          className={showSourcePanel && hasSourcePreview ? 'lg:col-span-7 space-y-5' : 'space-y-5'}
        >
          <HighlightTooltip
            containerRef={canvasRef}
            apiKey={apiKey}
            isAiReady={isAiReady}
            model={model}
            worksheetTitle={worksheet.title}
            onSaveFlashcard={onSaveFlashcard}
            onOpenApiKeyModal={onOpenApiKeyModal}
            onNotify={onNotify}
          />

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
                  {section.instruction}
                </h3>

                {section.exercise_type === 'fill_in_blanks' && renderFillInBlanksSection(section)}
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
                  Mavis đang chấm điểm...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  {gradedResult ? 'Chấm điểm lại ngay' : 'Chấm điểm ngay'}
                </>
              )}
            </button>
          </div>

          {/* Infinite Practice Mode ("Biến hóa đề tương tự") */}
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
        </section>
      </div>
    </div>
  );
}
