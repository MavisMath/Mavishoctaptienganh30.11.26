import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Check, Volume2, X, Loader2 } from 'lucide-react';
import { explainHighlightWithAI } from '../services/geminiService';
import { speakVocabulary } from '../utils/vocabAudio';
import { LANG_META, detectCardLang } from '../utils/speechHelper';
import { useLanguage } from '../context/LanguageContext';

function extractContainingSentence(node, selectedText) {
  let el = node?.nodeType === 3 ? node.parentElement : node;
  while (
    el &&
    el.tagName &&
    ['SPAN', 'STRONG', 'EM', 'MARK', 'B', 'I', 'U', 'A'].includes(el.tagName.toUpperCase())
  ) {
    el = el.parentElement;
  }
  const blockText = (el?.textContent || node?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!blockText) return selectedText;
  if (blockText.length <= 240) return blockText;

  // Split into sentence-like chunks and find the one containing selectedText
  const lowerSel = selectedText.toLowerCase();
  const sentences = blockText.split(/(?<=[.!?])\s+/);
  const found = sentences.find((s) => s.toLowerCase().includes(lowerSel));
  if (found && found.length <= 320) return found.trim();

  const idx = blockText.toLowerCase().indexOf(lowerSel);
  if (idx === -1) return blockText.slice(0, 260);
  const start = Math.max(0, idx - 90);
  const end = Math.min(blockText.length, idx + selectedText.length + 110);
  return blockText.slice(start, end).trim();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Registers CSS Custom Highlights (::highlight(mavis-saved-vocab)) for saved vocabulary terms
 * across the container without mutating any React-managed DOM nodes.
 */
function syncCssCustomHighlights(container, savedTerms, pinnedRanges) {
  if (
    typeof window === 'undefined' ||
    typeof CSS === 'undefined' ||
    !CSS.highlights ||
    typeof Highlight === 'undefined'
  ) {
    return;
  }

  const ranges = [];

  // Keep any freshly pinned ranges that are still connected in DOM (skipping ranges already rendered by SavedKeywordHighlighter)
  for (const r of pinnedRanges) {
    try {
      const startEl =
        r.startContainer?.nodeType === 3 ? r.startContainer.parentElement : r.startContainer;
      if (
        r.startContainer?.isConnected &&
        r.endContainer?.isConnected &&
        !r.collapsed &&
        !startEl?.closest?.('[data-saved-keyword-root="true"], [data-saved-word-id]')
      ) {
        ranges.push(r);
      }
    } catch {
      // ignore detached range
    }
  }

  // Scan visible text nodes inside container for all saved flashcard terms
  if (container && savedTerms.length > 0) {
    const cleanTerms = savedTerms
      .map((t) => String(t || '').trim())
      .filter((t) => t.length >= 2 && t.length <= 80)
      .slice(0, 80);

    if (cleanTerms.length > 0) {
      const pattern = new RegExp(
        `(?<![\\p{L}\\p{N}])(${cleanTerms.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}])`,
        'giu'
      );

      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
        acceptNode(textNode) {
          const parent = textNode.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const tag = parent.tagName?.toUpperCase();
          if (
            tag === 'SCRIPT' ||
            tag === 'STYLE' ||
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'BUTTON' ||
            tag === 'SELECT' ||
            tag === 'OPTION' ||
            parent.closest(
              '[data-no-vocab-highlight="true"], [data-saved-keyword-root="true"], [data-saved-word-id], [data-badge="true"], header, nav'
            )
          ) {
            return NodeFilter.FILTER_REJECT;
          }
          // Skip small pill/badge spans (e.g. "Đáp án: ...", status chips) so highlight tint never smears badge text
          if (tag === 'SPAN') {
            const cls = typeof parent.className === 'string' ? parent.className : '';
            if (
              /\b(rounded-full|rounded-lg|rounded-md)\b/.test(cls) &&
              /\b(bg-|border)\b/.test(cls)
            ) {
              return NodeFilter.FILTER_REJECT;
            }
          }
          return textNode.nodeValue && textNode.nodeValue.trim().length >= 2
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_REJECT;
        },
      });

      let node;
      let matchCount = 0;
      while ((node = walker.nextNode()) && matchCount < 250) {
        const text = node.nodeValue || '';
        pattern.lastIndex = 0;
        let m;
        while ((m = pattern.exec(text)) !== null && matchCount < 250) {
          try {
            const range = document.createRange();
            range.setStart(node, m.index);
            range.setEnd(node, m.index + m[0].length);
            ranges.push(range);
            matchCount++;
          } catch {
            // ignore out-of-range
          }
        }
      }
    }
  }

  if (ranges.length > 0) {
    CSS.highlights.set('mavis-saved-vocab', new Highlight(...ranges));
  } else {
    CSS.highlights.delete('mavis-saved-vocab');
  }
}

export default function HighlightTooltip({
  containerRef,
  apiKey,
  model,
  worksheetTitle,
  flashcards = [],
  activeTab,
  onSaveFlashcard,
  onUpdateFlashcard,
  onNotify,
}) {
  const { t } = useLanguage();
  const [selectionState, setSelectionState] = useState(null); // { text, context, x, y, alreadySaved }
  const [quickExplainCard, setQuickExplainCard] = useState(null); // non-blocking instant explanation pill
  const tooltipRef = useRef(null);
  const selectedRangeRef = useRef(null);
  const pinnedRangesRef = useRef([]);

  const closeTooltip = useCallback(() => {
    setSelectionState(null);
    selectedRangeRef.current = null;
  }, []);

  // Keep dashed yellow/pink underlines synced across all readable areas whenever flashcards or content change
  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;

    const terms = flashcards.map((c) => c.word || c.term).filter(Boolean);
    const runSync = () => syncCssCustomHighlights(container, terms, pinnedRangesRef.current);

    runSync();

    let debounceTimer = null;
    const observer = new MutationObserver(() => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(runSync, 180);
    });
    observer.observe(container, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, [containerRef, flashcards, activeTab]);

  // Listen to mouseup / touchend across the whole study area
  useEffect(() => {
    const handleSelectionEnd = (e) => {
      if (tooltipRef.current && tooltipRef.current.contains(e.target)) {
        return;
      }

      const container = containerRef?.current;
      if (!container) return;

      // Ignore selections inside inputs, textareas, buttons, or the Flashcards tab itself
      const targetEl = e.target;
      const targetTag = targetEl?.tagName?.toLowerCase();
      if (
        targetTag === 'input' ||
        targetTag === 'textarea' ||
        targetTag === 'select' ||
        targetEl?.closest?.('[data-no-vocab-highlight="true"]')
      ) {
        return;
      }

      window.setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
          closeTooltip();
          return;
        }

        const text = sel.toString().trim().replace(/\s+/g, ' ');
        if (text.length < 2 || text.length > 120) {
          closeTooltip();
          return;
        }

        const range = sel.getRangeAt(0);
        const anchorNode = range.commonAncestorContainer;
        if (!container.contains(anchorNode)) {
          closeTooltip();
          return;
        }

        const parentEl = anchorNode.nodeType === 3 ? anchorNode.parentElement : anchorNode;
        if (parentEl?.closest?.('[data-no-vocab-highlight="true"]')) {
          closeTooltip();
          return;
        }

        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) return;

        const x = Math.min(Math.max(rect.left + rect.width / 2, 125), window.innerWidth - 125);
        const y = Math.max(rect.top - 10, 74);

        const contextSentence = extractContainingSentence(anchorNode, text);
        const alreadySaved = flashcards.some(
          (c) => String(c.word || c.term || '').trim().toLowerCase() === text.toLowerCase()
        );

        selectedRangeRef.current = range.cloneRange();
        setSelectionState({
          text,
          context: contextSentence,
          x,
          y,
          alreadySaved,
        });
      }, 15);
    };

    const handleScrollOrKey = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      closeTooltip();
    };

    document.addEventListener('mouseup', handleSelectionEnd);
    document.addEventListener('touchend', handleSelectionEnd);
    document.addEventListener('keydown', handleScrollOrKey);
    window.addEventListener('scroll', handleScrollOrKey, true);

    return () => {
      document.removeEventListener('mouseup', handleSelectionEnd);
      document.removeEventListener('touchend', handleSelectionEnd);
      document.removeEventListener('keydown', handleScrollOrKey);
      window.removeEventListener('scroll', handleScrollOrKey, true);
    };
  }, [containerRef, flashcards, closeTooltip]);

  if (!selectionState && !quickExplainCard) return null;

  const handleAddToFlashcards = () => {
    const term = selectionState.text;
    const contextSentence = selectionState.context;
    const rangeClone = selectedRangeRef.current;

    // 1. Immediately pin the dashed yellow/pink underline right in place
    if (rangeClone) {
      pinnedRangesRef.current = [...pinnedRangesRef.current.slice(-40), rangeClone];
      syncCssCustomHighlights(
        containerRef?.current,
        [...flashcards.map((c) => c.word || c.term), term],
        pinnedRangesRef.current
      );
    }

    // Clear native blue selection so the dashed yellow/pink underline shines immediately
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }

    // 2. Check if already in Flashcards so we never wipe SRS progress or duplicate IDs
    const existingCard = flashcards.find(
      (c) => String(c.word || c.term || '').trim().toLowerCase() === term.toLowerCase()
    );
    const nowIso = new Date().toISOString();
    const cardId = existingCard?.id || `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    if (existingCard && existingCard.phonetic && (existingCard.meaning_vi || existingCard.meaning) && !existingCard.isEnriching) {
      // Already saved with full details: show instant explanation card immediately without touching SRS!
      onNotify?.(`Từ "${term}" đã có sẵn trong Thẻ ghi nhớ (${existingCard.deck_name || existingCard.deckName || 'Từ vựng học hàng ngày'})!`, 'info');
      setQuickExplainCard({
        id: existingCard.id,
        term: existingCard.word || existingCard.term,
        lang: existingCard.lang || detectCardLang(existingCard.word || existingCard.term),
        phonetic: existingCard.phonetic,
        sinoVietnamese: existingCard.sinoVietnamese || '',
        partOfSpeech: existingCard.partOfSpeech,
        meaning: existingCard.meaning_vi || existingCard.meaning,
        explanation: existingCard.explanation,
        example: existingCard.example,
        exampleVi: existingCard.exampleVi,
        loading: false,
      });
      closeTooltip();
      return;
    }

    const guessedLang = detectCardLang(term) !== 'en'
      ? detectCardLang(term)
      : detectCardLang(contextSentence);

    if (!existingCard) {
      // Optimistically save immediately to Flashcards (increments navbar badge +1 right away!)
      const initialCard = {
        id: cardId,
        word: term,
        term,
        lang: guessedLang,
        phonetic: '',
        sinoVietnamese: '',
        partOfSpeech: '',
        meaning_vi: 'Đang lấy phiên âm & nghĩa sát ngữ cảnh...',
        meaning: 'Đang lấy phiên âm & nghĩa sát ngữ cảnh...',
        explanation: '',
        example: contextSentence || '',
        savedContext: contextSentence || '',
        exampleVi: '',
        sourceTitle: worksheetTitle || 'Bài tập Thamie Study',
        deckId: 'daily',
        deckName: 'Từ vựng học hàng ngày',
        deck_name: 'Từ vựng học hàng ngày',
        status: 'learning',
        srsLevel: 0,
        nextReviewAt: nowIso,
        isEnriching: true,
        createdAt: nowIso,
        created_at: nowIso,
      };
      onSaveFlashcard?.(initialCard);
      onNotify?.(
        `Đã lưu từ ${LANG_META[guessedLang]?.badgeLabel || ''} "${term}" vào Thẻ ghi nhớ!`,
        'success'
      );
    } else {
      onNotify?.(`Đang cập nhật phiên âm & giải thích cho "${term}"...`, 'info');
    }

    setQuickExplainCard({
      id: cardId,
      term,
      lang: existingCard?.lang || guessedLang,
      loading: true,
    });
    closeTooltip();

    // 3. Silently call Gemini API in the background to detect lang (en/zh/fr) + fill IPA/Pinyin, Sino-Vietnamese, part of speech, contextual meaning & original example
    explainHighlightWithAI({
      apiKey,
      model,
      selectedText: term,
      contextText: contextSentence,
      worksheetTitle,
    })
      .then((data) => {
        const cleanTerm = data.term || term;
        const resolvedLang = detectCardLang(cleanTerm, data.lang || guessedLang);
        const cleanMeaning = data.meaning_vi || 'Đã lưu vào Thẻ ghi nhớ';
        const enriched = {
          word: cleanTerm,
          term: cleanTerm,
          lang: resolvedLang,
          phonetic: data.phonetic || '',
          sinoVietnamese: resolvedLang === 'zh' ? data.sino_vietnamese || '' : '',
          partOfSpeech: data.part_of_speech || '',
          meaning_vi: cleanMeaning,
          meaning: cleanMeaning,
          explanation: data.explanation_vi || '',
          example: data.example_sentence || contextSentence || '',
          savedContext: contextSentence || existingCard?.savedContext || '',
          exampleVi: data.example_vi || '',
          isEnriching: false,
        };
        onUpdateFlashcard?.(cardId, enriched);
        setQuickExplainCard((prev) =>
          prev && prev.id === cardId ? { ...enriched, id: cardId, loading: false } : prev
        );
      })
      .catch(() => {
        onUpdateFlashcard?.(cardId, {
          meaning_vi: 'Đã lưu từ ngữ cảnh bài đọc',
          meaning: 'Đã lưu từ ngữ cảnh bài đọc',
          explanation: contextSentence ? `Câu gốc: "${contextSentence}"` : '',
          isEnriching: false,
        });
        setQuickExplainCard((prev) => (prev && prev.id === cardId ? null : prev));
      });
  };

  return (
    <>
      {selectionState && (
        <div
          ref={tooltipRef}
          style={{
            position: 'fixed',
            left: `${selectionState.x}px`,
            top: `${selectionState.y}px`,
            transform: 'translate(-50%, -100%)',
            zIndex: 65,
          }}
          className="animate-pop-in"
        >
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleAddToFlashcards}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FADADD] hover:bg-[#F5C7CE] text-[#5C4033] border-2 border-[#E08A95] shadow-[0_4px_0_0_#E08A95,0_10px_24px_-6px_rgba(92,64,51,0.22)] text-xs font-black whitespace-nowrap transition-all active:translate-y-[2px] active:shadow-none"
            >
              {selectionState.alreadySaved ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#2E7D5E]" />
                  {t('highlight.savedBtn')}
                </>
              ) : (
                <span>{t('highlight.saveBtn')}</span>
              )}
            </button>

            {/* Little pastel pointer triangle */}
            <span
              className="w-3 h-3 bg-[#FADADD] border-r-2 border-b-2 border-[#E08A95] rotate-45 absolute left-1/2 -translate-x-1/2 -bottom-[7px] pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>
      )}

      {/* Non-blocking Instant Vocabulary Explanation Card */}
      {quickExplainCard && (
        <div
          data-no-vocab-highlight="true"
          className="fixed bottom-20 left-4 z-50 w-80 max-w-[90vw] rounded-2xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float p-4 animate-pop-in"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {quickExplainCard.lang && LANG_META[quickExplainCard.lang] && (
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                      LANG_META[quickExplainCard.lang].pillTone
                    }`}
                  >
                    {LANG_META[quickExplainCard.lang].badgeLabel}
                  </span>
                )}
                <span className="font-display font-bold text-base text-[#5C4033]">
                  {quickExplainCard.term}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    speakVocabulary(quickExplainCard.term, { lang: quickExplainCard.lang })
                  }
                  className="p-1 rounded-lg bg-[#FFF8E3] hover:bg-[#FADADD]/60 text-[#5C4033]"
                  title="Phát âm chuẩn bản xứ"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                {quickExplainCard.phonetic && (
                  <span className="text-xs font-mono text-[#8C6D5D]">
                    {quickExplainCard.phonetic}
                  </span>
                )}
                {quickExplainCard.sinoVietnamese && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF0F1] text-[#B93440] border border-[#FFD4D8]">
                    Hán Việt: {quickExplainCard.sinoVietnamese}
                  </span>
                )}
                {quickExplainCard.partOfSpeech && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033]">
                    {quickExplainCard.partOfSpeech}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQuickExplainCard(null)}
              className="p-1 rounded-lg hover:bg-[#FFF8E3] text-[#8C6D5D] shrink-0"
              aria-label="Đóng giải thích nhanh"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {quickExplainCard.loading ? (
            <div className="mt-2 flex items-center gap-2 text-xs font-bold text-[#8F6500]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {t('highlight.loading')}
            </div>
          ) : (
            <div className="mt-2 space-y-1.5">
              <div className="text-sm font-extrabold text-[#265C46]">
                {quickExplainCard.meaning}
              </div>
              {quickExplainCard.explanation && (
                <p className="text-xs text-[#5C4033] leading-relaxed">
                  {quickExplainCard.explanation}
                </p>
              )}
              {quickExplainCard.example && (
                <div className="p-2 rounded-xl bg-[#FFF8E3] border border-[#EFE0B9] text-[11px] text-[#5C4033]">
                  <strong>💬 {quickExplainCard.example}</strong>
                  {quickExplainCard.exampleVi && (
                    <div className="text-[#8C6D5D] mt-0.5">→ {quickExplainCard.exampleVi}</div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
