import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Volume2,
  X,
  CheckCircle2,
  RotateCcw,
  Globe,
  BookMarked,
  Sparkles,
  Loader2,
  ExternalLink,
  Quote,
  AlertTriangle,
  Lightbulb,
} from 'lucide-react';
import {
  compileSavedWordMatcher,
  segmentTextWithSavedWords,
  getFlashcardSrsTier,
  getSrsHighlightClassName,
  getSrsTierMeta,
} from '../utils/savedWordMatcher';
import {
  lookupWordOnline,
  getCachedAiDeepExplain,
  setCachedAiDeepExplain,
} from '../services/vocabLookupService';
import { deepExplainVocabularyWithAI } from '../services/geminiService';
import { speakVocabulary } from '../utils/vocabAudio';
import { LANG_META, detectCardLang } from '../utils/speechHelper';
import { playTap, playSuccess, playError } from '../utils/soundEffects';

const SavedVocabContext = createContext({
  compiledMatcher: { regex: null, entries: [], resolveCard: () => null },
  openWordPopover: () => {},
});

function extractClickedSentence(el, matchedText) {
  let block = el;
  while (
    block &&
    block.tagName &&
    ['SPAN', 'STRONG', 'EM', 'MARK', 'B', 'I', 'U', 'A'].includes(block.tagName.toUpperCase())
  ) {
    block = block.parentElement;
  }
  const full = String(block?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!full || full.length <= 220) return full;
  const sentences = full.split(/(?<=[.!?])\s+/);
  const lower = String(matchedText || '').toLowerCase();
  const found = sentences.find((s) => s.toLowerCase().includes(lower));
  return found ? found.trim().slice(0, 280) : full.slice(0, 240);
}

function SavedWordPopover({
  card,
  matchedText,
  clickedContext,
  anchorRect,
  apiKey,
  model,
  onUpdateFlashcard,
  onAwardXp,
  onNotify,
  onClose,
}) {
  const popoverRef = useRef(null);
  const [activePane, setActivePane] = useState('card'); // 'card' | 'online'
  const [coords, setCoords] = useState({ left: 16, top: 80, ready: false });
  const [srsFeedback, setSrsFeedback] = useState(null); // { type: 'remembered' | 'forgot', label: string }

  // Online dictionary / Wikipedia state
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineData, setOnlineData] = useState(null);
  const [onlineError, setOnlineError] = useState('');

  // On-demand Mavis AI deep analysis state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiData, setAiData] = useState(null);
  const [aiError, setAiError] = useState('');

  const term = card?.word || card?.term || matchedText || '';
  const lang = card?.lang || detectCardLang(term);
  const tier = getFlashcardSrsTier(card);
  const tierMeta = getSrsTierMeta(tier);
  const savedOriginContext = (card?.savedContext || card?.example || '').trim();
  const displayContext = savedOriginContext || clickedContext || '';
  const isVariantForm =
    matchedText &&
    term &&
    matchedText.trim().toLowerCase() !== term.trim().toLowerCase();

  // Reset pane feedback & hydrate cached AI analysis whenever user switches to a different word
  useEffect(() => {
    setSrsFeedback(null);
    setOnlineData(null);
    setOnlineError('');
    setAiError('');
    setAiData(getCachedAiDeepExplain(term));
  }, [card?.id, term]);

  // Fetch free Dictionary API (with auto Wikipedia fallback) when user opens "Tra mạng" tab
  useEffect(() => {
    if (activePane !== 'online' || !term) return undefined;
    let active = true;
    const controller = new AbortController();

    setOnlineLoading(true);
    setOnlineError('');
    lookupWordOnline(term, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setOnlineData(res);
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setOnlineError('Không thể kết nối từ điển trực tuyến lúc này. Thử lại hoặc dùng Mavis AI nhé!');
      })
      .finally(() => {
        if (active) setOnlineLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [activePane, term]);

  // Smart viewport collision positioning — strictly clamps left >= 16px & right <= vw - 16px
  const reposition = useCallback(() => {
    if (!anchorRect || !popoverRef.current) return;
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    const margin = 16;
    const gap = 10;
    const popRect = popoverRef.current.getBoundingClientRect();
    const maxAllowedWidth = Math.max(220, vw - margin * 2);
    const popoverWidth = Math.min(
      popRect.width > 40 ? popRect.width : Math.min(388, maxAllowedWidth),
      maxAllowedWidth
    );
    const popH = popRect.height || 340;

    // Center horizontally on anchor word, then clamp strictly inside [16, vw - popoverWidth - 16]
    const calculatedLeft = anchorRect.left + anchorRect.width / 2 - popoverWidth / 2;
    const left = Math.max(margin, Math.min(calculatedLeft, vw - popoverWidth - margin));

    // Prefer opening below anchor; flip above if insufficient room below
    let top = anchorRect.bottom + gap;
    if (top + popH > vh - margin) {
      const aboveTop = anchorRect.top - popH - gap;
      if (aboveTop >= margin) {
        top = aboveTop;
      } else {
        top = Math.max(margin, vh - popH - margin);
      }
    }

    setCoords({ left: Math.round(left), top: Math.round(top), ready: true });
  }, [anchorRect]);

  useLayoutEffect(() => {
    reposition();
    const rafId = window.requestAnimationFrame(reposition);
    return () => window.cancelAnimationFrame(rafId);
  }, [reposition, activePane, onlineData, onlineLoading, aiData, aiLoading, srsFeedback]);

  // Re-clamp immediately if popover dimensions change (fonts / async lookup / viewport zoom)
  useEffect(() => {
    const node = popoverRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => reposition());
    ro.observe(node);
    const vv = window.visualViewport;
    vv?.addEventListener?.('resize', reposition);
    return () => {
      ro.disconnect();
      vv?.removeEventListener?.('resize', reposition);
    };
  }, [reposition]);

  // Close on outside click, Escape key, or viewport resize
  useEffect(() => {
    const handlePointerDown = (e) => {
      const target = e.target;
      if (popoverRef.current?.contains(target)) return;
      if (target?.closest?.('[data-saved-word-id]')) return;
      onClose?.();
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    const handleResize = () => reposition();

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [onClose, reposition]);

  const handlePronounce = () => {
    // Prefer native 3-language Web Speech API; if Dictionary API returned an MP3 for English, speakVocabulary handles cleanly offline/online
    speakVocabulary(term, { lang, rate: 0.94 });
  };

  const handleRemembered = () => {
    if (!card?.id) return;
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const curLevel = Number(card.srsLevel) || 0;
    const nextLevel = curLevel <= 0 ? 1 : Math.max(2, curLevel + 1);
    const nextStatus = nextLevel >= 2 ? 'mastered' : 'learning';
    const intervalDays = nextStatus === 'mastered' ? 3 : 1;

    onUpdateFlashcard?.(card.id, {
      status: nextStatus,
      srsLevel: nextLevel,
      nextReviewAt: new Date(now + intervalDays * 86400000).toISOString(),
      lastReviewedAt: nowIso,
    });
    onAwardXp?.(5);
    playSuccess();
    setSrsFeedback({
      type: 'remembered',
      label:
        nextStatus === 'mastered'
          ? 'Đã thuộc lòng! (+5 XP · ôn sau 3 ngày)'
          : 'Tuyệt vời! (+5 XP · ôn sau 1 ngày)',
    });
    onNotify?.(`Đã đánh dấu nhớ "${term}" (+5 XP) ✨`, 'success');
  };

  const handleForgot = () => {
    if (!card?.id) return;
    const nowIso = new Date().toISOString();
    onUpdateFlashcard?.(card.id, {
      status: 'learning',
      srsLevel: 0,
      nextReviewAt: nowIso,
      lastReviewedAt: nowIso,
    });
    playError();
    setSrsFeedback({
      type: 'forgot',
      label: 'Đã đưa về đầu hàng đợi để ôn lại sớm!',
    });
    onNotify?.(`Đã hẹn ôn lại sớm từ "${term}" trong tab Từ vựng.`, 'info');
  };

  const handleDeepExplainAI = async () => {
    if (aiLoading || !term) return;
    const cached = getCachedAiDeepExplain(term);
    if (cached) {
      setAiData(cached);
      return;
    }

    setAiLoading(true);
    setAiError('');
    try {
      const result = await deepExplainVocabularyWithAI({
        apiKey,
        model,
        term,
        contextSentence: displayContext,
        savedMeaning: card?.meaning_vi || card?.meaning || '',
      });
      setCachedAiDeepExplain(term, result);
      setAiData(result);
      playSuccess();
    } catch (err) {
      setAiError(err?.message || 'Trợ lý Mavis AI đang bận, bạn thử lại sau giây lát nhé!');
    } finally {
      setAiLoading(false);
    }
  };

  if (!card) return null;

  const popoverNode = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={`Tra cứu từ đã lưu: ${term}`}
      data-no-vocab-highlight="true"
      data-saved-word-popover="true"
      style={{
        position: 'fixed',
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        width: 'min(388px, calc(100vw - 32px))',
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'min(520px, calc(100dvh - 32px))',
        opacity: coords.ready ? 1 : 0,
      }}
      className="z-[9992] backdrop-blur-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/15 rounded-2xl shadow-2xl text-slate-800 dark:text-slate-100 flex flex-col overflow-hidden transition-opacity duration-150"
    >
      {/* Header: Term + IPA + Pronunciation + SRS Tier + Close */}
      <div className="px-4 pt-3.5 pb-3 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.03] shrink-0">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-tight break-words">
                {term}
              </h3>
              <button
                type="button"
                onClick={handlePronounce}
                data-saved-popover-speak="true"
                className="w-7 h-7 rounded-lg bg-amber-100/80 hover:bg-rose-100 text-amber-800 hover:text-rose-700 dark:bg-white/10 dark:hover:bg-rose-400/25 dark:text-amber-200 dark:hover:text-white flex items-center justify-center transition-colors shrink-0"
                title={`Phát âm (${(LANG_META[lang] || LANG_META.en).label})`}
                aria-label={`Phát âm ${term}`}
              >
                <Volume2 className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
              <span
                data-no-vocab-highlight="true"
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${tierMeta.badgeClass}`}
              >
                {tierMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
              {(card.phonetic || onlineData?.phonetic) && (
                <span className="font-mono text-amber-800 dark:text-amber-300 font-semibold">
                  {card.phonetic || onlineData?.phonetic}
                </span>
              )}
              {lang === 'zh' && card.sinoVietnamese && (
                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  Hán Việt: {card.sinoVietnamese}
                </span>
              )}
              {card.partOfSpeech && (
                <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-slate-200/75 text-slate-700 dark:bg-white/10 dark:text-slate-300 font-semibold">
                  {card.partOfSpeech}
                </span>
              )}
              {isVariantForm && (
                <span className="text-[10px] text-slate-600 dark:text-slate-400 italic">
                  khớp từ &ldquo;{matchedText}&rdquo;
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ tra từ"
            className="w-7 h-7 rounded-lg bg-slate-200/60 hover:bg-slate-200 text-slate-600 hover:text-slate-900 dark:bg-white/5 dark:hover:bg-white/15 dark:text-slate-300 dark:hover:text-white flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        {/* 2-Tab Switcher: Flashcard đã lưu | Tra mạng */}
        <div className="grid grid-cols-2 gap-1.5 mt-3 p-1 rounded-xl bg-slate-200/65 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10">
          <button
            type="button"
            data-popover-tab="card"
            onClick={() => setActivePane('card')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              activePane === 'card'
                ? 'bg-white text-rose-700 border border-rose-200 shadow-sm dark:bg-rose-400/25 dark:text-white dark:border-rose-300/40'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Flashcard đã lưu</span>
          </button>
          <button
            type="button"
            data-popover-tab="online"
            onClick={() => setActivePane('online')}
            className={`py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              activePane === 'online'
                ? 'bg-white text-sky-800 border border-sky-200 shadow-sm dark:bg-sky-400/25 dark:text-white dark:border-sky-300/40'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/5'
            }`}
          >
            <Globe className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Tra mạng &amp; Mavis AI</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="p-4 overflow-y-auto space-y-3.5 text-xs sm:text-[13px] leading-relaxed flex-1">
        {activePane === 'card' ? (
          <>
            {/* Saved Vietnamese Meaning & Explanation */}
            <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/75 border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                Nghĩa tiếng Việt đã lưu
              </div>
              <div className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-snug">
                {card.meaning_vi || card.meaning || 'Chưa có nghĩa tiếng Việt'}
              </div>
              {card.explanation && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-0.5">
                  {card.explanation}
                </p>
              )}
            </div>

            {/* First Saved Context Quote */}
            <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/45 border border-amber-200/90 dark:border-amber-400/25 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <span className="inline-flex items-center gap-1">
                  <Quote className="w-3 h-3" strokeWidth={2} />
                  Ngữ cảnh lần đầu lưu
                </span>
                {card.sourceTitle && (
                  <span className="normal-case font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[155px]">
                    {card.sourceTitle}
                  </span>
                )}
              </div>
              {displayContext ? (
                <>
                  <p className="text-xs text-slate-800 dark:text-slate-100 italic leading-relaxed">
                    &ldquo;{displayContext}&rdquo;
                  </p>
                  {card.exampleVi && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      → {card.exampleVi}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                  Từ này được thêm trực tiếp từ kho từ vựng (chưa có câu ngữ cảnh gốc).
                </p>
              )}
            </div>

            {/* Quick SRS Update Feedback Banner */}
            {srsFeedback && (
              <div
                className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-2 ${
                  srsFeedback.type === 'remembered'
                    ? 'bg-emerald-50 border border-emerald-300 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-400/35 dark:text-emerald-200'
                    : 'bg-rose-50 border border-rose-300 text-rose-700 dark:bg-rose-500/20 dark:border-rose-400/35 dark:text-rose-200'
                }`}
              >
                {srsFeedback.type === 'remembered' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <RotateCcw className="w-4 h-4 shrink-0" />
                )}
                <span>{srsFeedback.label}</span>
              </div>
            )}

            {/* 2 Quick SRS Action Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                data-popover-remember="true"
                onClick={handleRemembered}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 dark:border-emerald-400/40 dark:text-emerald-200 dark:hover:text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>Nhớ rồi (+5 XP)</span>
              </button>

              <button
                type="button"
                data-popover-forgot="true"
                onClick={handleForgot}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 dark:border-rose-400/40 dark:text-rose-200 dark:hover:text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95"
              >
                <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>Quên mất (Ôn lại sớm)</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Online Dictionary API + Wikipedia Auto Fallback */}
            {onlineLoading ? (
              <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/75 border border-slate-200/80 dark:border-white/10 p-4 flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-300" />
                <span>Đang tra Dictionary API &amp; Wikipedia...</span>
              </div>
            ) : onlineError ? (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/30 p-3 text-xs text-rose-700 dark:text-rose-200">
                {onlineError}
              </div>
            ) : onlineData?.source === 'dictionary' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    data-no-vocab-highlight="true"
                    className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-300 dark:bg-sky-400/20 dark:text-sky-200 dark:border-sky-400/30"
                  >
                    Dictionary API · EN
                  </span>
                  {onlineData.sourceUrl && (
                    <a
                      href={onlineData.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-slate-600 hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300 inline-flex items-center gap-1"
                    >
                      <span>Wiktionary</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {onlineData.meanings.map((m, idx) => (
                  <div
                    key={`${m.partOfSpeech}_${idx}`}
                    className="rounded-xl bg-slate-50/90 dark:bg-slate-800/75 border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5"
                  >
                    {m.partOfSpeech && (
                      <div className="text-[11px] font-bold italic text-amber-800 dark:text-amber-300">
                        {m.partOfSpeech}
                      </div>
                    )}
                    <ul className="space-y-1.5">
                      {m.definitions.map((d, dIdx) => (
                        <li key={dIdx} className="space-y-0.5">
                          <div className="text-xs text-slate-800 dark:text-slate-100 leading-snug">
                            • {d.definition}
                          </div>
                          {d.example && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 italic pl-2.5">
                              &ldquo;{d.example}&rdquo;
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}

                {onlineData.synonyms?.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Synonyms (Từ đồng nghĩa)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {onlineData.synonyms.map((syn) => (
                        <span
                          key={syn}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 dark:bg-white/10 dark:border-white/10 dark:text-sky-200"
                        >
                          {syn}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : onlineData?.source === 'wikipedia' ? (
              <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/75 border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    data-no-vocab-highlight="true"
                    className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300 dark:bg-indigo-400/20 dark:text-indigo-200 dark:border-indigo-400/30"
                  >
                    Wikipedia ({onlineData.lang?.toUpperCase() || 'EN'})
                  </span>
                  {onlineData.url && (
                    <a
                      href={onlineData.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Đọc thêm</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="flex items-start gap-2.5">
                  {onlineData.thumbnail && (
                    <img
                      src={onlineData.thumbnail}
                      alt={onlineData.title}
                      loading="lazy"
                      decoding="async"
                      className="w-14 h-14 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-white/15"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 dark:text-white leading-tight">
                      {onlineData.title}
                    </div>
                    {onlineData.description && (
                      <div className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                        {onlineData.description}
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed line-clamp-5">
                  {onlineData.extract}
                </p>
              </div>
            ) : onlineData?.message ? (
              <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/75 border border-slate-200/80 dark:border-white/10 p-3 text-xs text-slate-600 dark:text-slate-300">
                {onlineData.message}
              </div>
            ) : null}

            {/* On-demand Mavis AI Deep Analysis */}
            <div className="pt-1 border-t border-slate-200/80 dark:border-white/10 space-y-2.5">
              {!aiData ? (
                <button
                  type="button"
                  data-popover-mavis-ai="true"
                  disabled={aiLoading}
                  onClick={handleDeepExplainAI}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-60"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Trợ lý Mavis đang phân tích sâu...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" strokeWidth={2} />
                      <span>Trợ lý Mavis giải thích sâu</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="rounded-xl bg-amber-50/90 dark:bg-slate-800/85 border border-rose-200/90 dark:border-rose-400/30 p-3 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-rose-700 dark:text-rose-300">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                    <span>Phân tích chuyên sâu từ Mavis AI</span>
                  </div>

                  {aiData.nuance_vi && (
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        Sắc thái &amp; Cách dùng
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                        {aiData.nuance_vi}
                      </p>
                    </div>
                  )}

                  {aiData.collocations?.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                        Collocations đắt giá
                      </div>
                      <div className="space-y-1">
                        {aiData.collocations.map((col, idx) => (
                          <div
                            key={idx}
                            className="text-xs rounded-lg bg-white/90 dark:bg-slate-900/75 px-2.5 py-1.5 border border-slate-200/80 dark:border-white/10"
                          >
                            <span className="font-bold text-slate-900 dark:text-white">
                              {col.phrase}
                            </span>
                            {col.meaning_vi && (
                              <span className="text-slate-600 dark:text-slate-300">
                                {' '}
                                — {col.meaning_vi}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {aiData.grammar_traps?.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Bẫy ngữ pháp hay gặp
                      </div>
                      <ul className="space-y-1 text-xs text-slate-800 dark:text-slate-200">
                        {aiData.grammar_traps.map((trap, idx) => (
                          <li key={idx} className="leading-snug">
                            • {trap}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {aiData.memory_tip && (
                    <div className="rounded-lg bg-amber-100/80 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-400/30 px-2.5 py-1.5 text-[11px] text-amber-950 dark:text-amber-200 flex items-start gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                      <span>{aiData.memory_tip}</span>
                    </div>
                  )}
                </div>
              )}

              {aiError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-400/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {aiError}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(popoverNode, document.body);
}

/**
 * Shared provider wrapping the study workspace so the saved-word regex compiles ONCE
 * per flashcards update and all tabs share one zero-overflow frosted-glass Popover.
 */
export function SavedVocabProvider({
  flashcards = [],
  activeTab = '',
  apiKey = '',
  model = '',
  onUpdateFlashcard,
  onAwardXp,
  onNotify,
  children,
}) {
  const [activePopover, setActivePopover] = useState(null); // { cardId, matchedText, anchorRect, clickedContext }

  // Close open vocab lookup popover cleanly whenever user navigates to another Keep-Alive tab
  useEffect(() => {
    setActivePopover(null);
  }, [activeTab]);

  const compiledMatcher = useMemo(() => compileSavedWordMatcher(flashcards), [flashcards]);

  const activeCard = useMemo(() => {
    if (!activePopover?.cardId) return null;
    return (Array.isArray(flashcards) ? flashcards : []).find(
      (c) => c && c.id === activePopover.cardId
    ) || null;
  }, [flashcards, activePopover?.cardId]);

  // Auto-close popover immediately if the user deleted that flashcard from Từ vựng
  useEffect(() => {
    if (activePopover && !activeCard) {
      setActivePopover(null);
    }
  }, [activePopover, activeCard]);

  const openWordPopover = useCallback((payload) => {
    if (!payload?.cardId || !payload?.anchorRect) return;
    setActivePopover(payload);
  }, []);

  const closePopover = useCallback(() => {
    setActivePopover(null);
  }, []);

  const ctxValue = useMemo(
    () => ({
      compiledMatcher,
      openWordPopover,
    }),
    [compiledMatcher, openWordPopover]
  );

  return (
    <SavedVocabContext.Provider value={ctxValue}>
      {children}
      {activeCard && activePopover?.anchorRect && (
        <SavedWordPopover
          card={activeCard}
          matchedText={activePopover.matchedText}
          clickedContext={activePopover.clickedContext}
          anchorRect={activePopover.anchorRect}
          apiKey={apiKey}
          model={model}
          onUpdateFlashcard={onUpdateFlashcard}
          onAwardXp={onAwardXp}
          onNotify={onNotify}
          onClose={closePopover}
        />
      )}
    </SavedVocabContext.Provider>
  );
}

/**
 * Scans plain text for saved Flashcard words/phrases (longest-first, word-boundary + basic inflections),
 * renders SRS-tiered warm underlines, and opens the frosted-glass Popover on clean click
 * without interfering with drag text selection (HighlightTooltip).
 */
export default function SavedKeywordHighlighter({ text, className = '' }) {
  const { compiledMatcher, openWordPopover } = useContext(SavedVocabContext);
  const pointerDownPosRef = useRef(null);

  const segments = useMemo(
    () => segmentTextWithSavedWords(text, compiledMatcher),
    [text, compiledMatcher]
  );

  if (!segments.length) return null;

  const hasMatches = segments.some((s) => s.type === 'match');
  if (!hasMatches) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  const handleWordPointerDown = (e) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleWordClick = (e, seg) => {
    // 1. Respect drag text Selection so HighlightTooltip can save longer/new phrases conflict-free!
    const down = pointerDownPosRef.current;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) {
      return;
    }
    const sel = typeof window !== 'undefined' ? window.getSelection?.() : null;
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      return;
    }

    // 2. Clean click on saved keyword -> open Popover without accidentally clicking parent option buttons
    e.stopPropagation();
    playTap();
    const rect = e.currentTarget.getBoundingClientRect();
    const clickedContext = extractClickedSentence(e.currentTarget, seg.value);
    openWordPopover({
      cardId: seg.card.id,
      matchedText: seg.value,
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      },
      clickedContext,
    });
  };

  const handleWordKeyDown = (e, seg) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      playTap();
      const rect = e.currentTarget.getBoundingClientRect();
      openWordPopover({
        cardId: seg.card.id,
        matchedText: seg.value,
        anchorRect: {
          top: rect.top,
          bottom: rect.bottom,
          left: rect.left,
          right: rect.right,
          width: rect.width,
          height: rect.height,
        },
        clickedContext: extractClickedSentence(e.currentTarget, seg.value),
      });
    }
  };

  const content = segments.map((seg, idx) => {
    if (seg.type !== 'match') {
      return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
    }
    return (
      <span
        key={`${seg.card.id}_${idx}`}
        role="button"
        tabIndex={0}
        data-saved-word-id={seg.card.id}
        data-srs-tier={seg.tier}
        data-self-click-sound="true"
        onPointerDown={handleWordPointerDown}
        onClick={(e) => handleWordClick(e, seg)}
        onKeyDown={(e) => handleWordKeyDown(e, seg)}
        title={`${seg.card.word || seg.card.term}: ${seg.card.meaning_vi || seg.card.meaning || ''} (Bấm để tra & ôn nhanh)`}
        className={getSrsHighlightClassName(seg.tier)}
      >
        {seg.value}
      </span>
    );
  });

  return (
    <span data-saved-keyword-root="true" className={className || undefined}>
      {content}
    </span>
  );
}
