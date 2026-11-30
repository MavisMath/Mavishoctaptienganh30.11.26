import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sparkles, BookmarkCheck, Loader2, X, KeyRound, Plus } from 'lucide-react';
import { explainHighlightWithAI } from '../services/geminiService';

export default function HighlightTooltip({
  containerRef,
  apiKey,
  isAiReady,
  model,
  worksheetTitle,
  onSaveFlashcard,
  onOpenApiKeyModal,
  onNotify,
}) {
  const [selectionState, setSelectionState] = useState(null); // { text, context, x, y }
  const [mode, setMode] = useState('pill'); // 'pill' | 'loading' | 'result' | 'manual'
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [manualMeaning, setManualMeaning] = useState('');
  const [savedCardId, setSavedCardId] = useState(null);

  const tooltipRef = useRef(null);

  const closeTooltip = useCallback(() => {
    setSelectionState(null);
    setMode('pill');
    setResult(null);
    setErrorMsg('');
    setManualMeaning('');
    setSavedCardId(null);
  }, []);

  useEffect(() => {
    const handleSelectionEnd = (e) => {
      if (tooltipRef.current && tooltipRef.current.contains(e.target)) {
        return;
      }

      const container = containerRef?.current;
      if (!container) return;

      // Ignore selections made inside inputs/textareas
      const targetTag = e.target?.tagName?.toLowerCase();
      if (targetTag === 'input' || targetTag === 'textarea') {
        return;
      }

      window.setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
          if (mode === 'pill') closeTooltip();
          return;
        }

        const text = sel.toString().trim().replace(/\s+/g, ' ');
        if (text.length < 2 || text.length > 140) {
          if (mode === 'pill') closeTooltip();
          return;
        }

        const range = sel.getRangeAt(0);
        const anchorNode = range.commonAncestorContainer;
        if (!container.contains(anchorNode)) {
          return;
        }

        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) return;

        const parentText = (anchorNode.textContent || '').trim();
        const x = Math.min(
          Math.max(rect.left + rect.width / 2, 145),
          window.innerWidth - 145
        );
        const y = Math.max(rect.top - 12, 76);

        setSelectionState({
          text,
          context: parentText.slice(0, 400),
          x,
          y,
        });
        setMode('pill');
        setResult(null);
        setErrorMsg('');
        setSavedCardId(null);
      }, 20);
    };

    const handleClickOutside = (e) => {
      if (tooltipRef.current && !tooltipRef.current.contains(e.target)) {
        if (mode !== 'pill') {
          closeTooltip();
        }
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeTooltip();
    };

    document.addEventListener('mouseup', handleSelectionEnd);
    document.addEventListener('touchend', handleSelectionEnd);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mouseup', handleSelectionEnd);
      document.removeEventListener('touchend', handleSelectionEnd);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, mode, closeTooltip]);

  if (!selectionState) return null;

  const handleExplainAndSave = async () => {
    setMode('loading');
    setErrorMsg('');

    try {
      const data = await explainHighlightWithAI({
        apiKey,
        model,
        selectedText: selectionState.text,
        contextText: selectionState.context,
        worksheetTitle,
      });

      const newCard = {
        id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        term: data.term || selectionState.text,
        phonetic: data.phonetic_or_type || '',
        meaning: data.meaning_vi || '',
        explanation: data.explanation_vi || '',
        example: data.example_sentence || '',
        exampleVi: data.example_vi || '',
        sourceTitle: worksheetTitle || 'Bài tập MavisStudy',
        status: 'learning',
        createdAt: new Date().toISOString(),
      };

      onSaveFlashcard?.(newCard);
      setSavedCardId(newCard.id);
      setResult(data);
      setMode('result');
      onNotify?.(`Đã lưu "${newCard.term}" vào Thẻ ghi nhớ! ⭐`, 'success');
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tra cứu nhanh lúc này.');
      setMode('manual');
    }
  };

  const handleManualSave = () => {
    const meaning = manualMeaning.trim() || 'Ghi chú từ bài học';
    const newCard = {
      id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      term: selectionState.text,
      phonetic: '',
      meaning,
      explanation: selectionState.context
        ? `Ngữ cảnh trong bài: "${selectionState.context.slice(0, 180)}"`
        : 'Đã lưu thủ công từ bài tập.',
      example: selectionState.context.slice(0, 150),
      exampleVi: '',
      sourceTitle: worksheetTitle || 'Bài tập MavisStudy',
      status: 'learning',
      createdAt: new Date().toISOString(),
    };
    onSaveFlashcard?.(newCard);
    onNotify?.(`Đã lưu thẻ nhớ "${newCard.term}"!`, 'success');
    closeTooltip();
  };

  const isExpanded = mode !== 'pill';

  return (
    <div
      ref={tooltipRef}
      style={{
        position: 'fixed',
        left: `${selectionState.x}px`,
        top: `${selectionState.y}px`,
        transform: isExpanded ? 'translate(-50%, 10px)' : 'translate(-50%, -100%)',
        zIndex: 60,
      }}
      className="animate-pop-in"
    >
      {mode === 'pill' && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleExplainAndSave}
          className="btn-cocoa px-3.5 py-2 text-xs whitespace-nowrap shadow-float"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#FFE28A]" />
          Lưu thẻ nhớ + Giải thích nhanh
        </button>
      )}

      {mode === 'loading' && (
        <div className="w-72 rounded-2xl bg-white border-2 border-[#E8B4BA] shadow-float p-4">
          <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#5C4033]">
            <Loader2 className="w-4 h-4 animate-spin text-[#D97A87]" />
            Mavis đang tra nghĩa & tạo thẻ...
          </div>
          <p className="text-xs text-[#8C6D5D] mt-1 truncate">
            &ldquo;{selectionState.text}&rdquo;
          </p>
        </div>
      )}

      {mode === 'result' && result && (
        <div className="w-80 max-w-[92vw] rounded-2xl bg-[#FFFDF5] border-2 border-[#A8E6CF] shadow-float p-4 text-left">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] mb-1">
                <BookmarkCheck className="w-3 h-3" />
                Đã lưu vào Thẻ ghi nhớ
              </span>
              <h4 className="font-display font-bold text-base text-[#5C4033] leading-tight">
                {result.term || selectionState.text}
              </h4>
              {result.phonetic_or_type && (
                <p className="text-xs text-[#8C6D5D] font-semibold">{result.phonetic_or_type}</p>
              )}
            </div>
            <button
              type="button"
              onClick={closeTooltip}
              className="p-1 rounded-lg hover:bg-[#EFE2D2]/50 text-[#8C6D5D]"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="text-sm font-extrabold text-[#2E7D5E] mb-1.5">{result.meaning_vi}</div>
          <p className="text-xs text-[#5C4033] leading-relaxed bg-white p-2.5 rounded-xl border border-[#EFE2D2]">
            {result.explanation_vi}
          </p>

          {result.example_sentence && (
            <div className="mt-2.5 p-2.5 rounded-xl bg-[#FFF8E3] border border-[#F2DFB0] text-xs">
              <div className="font-bold text-[#5C4033]">💬 {result.example_sentence}</div>
              {result.example_vi && (
                <div className="text-[#8C6D5D] mt-0.5">→ {result.example_vi}</div>
              )}
            </div>
          )}

          {savedCardId && (
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={closeTooltip}
                className="text-xs font-extrabold text-[#5C4033] hover:underline"
              >
                Đã hiểu, tiếp tục làm bài →
              </button>
            </div>
          )}
        </div>
      )}

      {mode === 'manual' && (
        <div className="w-80 max-w-[92vw] rounded-2xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float p-4">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <h4 className="font-display font-bold text-sm text-[#5C4033]">
                Lưu thẻ nhớ: &ldquo;{selectionState.text}&rdquo;
              </h4>
              <p className="text-[11px] text-[#8C6D5D] mt-0.5">
                {errorMsg ||
                  'Nhập Gemini API Key để Mavis tự dịch & đặt ví dụ, hoặc tự ghi nghĩa nhanh bên dưới:'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeTooltip}
              className="p-1 rounded-lg hover:bg-[#EFE2D2]/50 text-[#8C6D5D]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            type="text"
            value={manualMeaning}
            onChange={(e) => setManualMeaning(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleManualSave()}
            placeholder="Nhập nghĩa hoặc ghi chú ngắn..."
            className="w-full px-3 py-2 rounded-xl border border-[#E5D4C0] bg-white text-xs text-[#5C4033] focus:outline-none focus:border-[#E8B4BA] mb-2.5"
            autoFocus
          />

          <div className="flex items-center justify-between gap-2">
            {!isAiReady && (
              <button
                type="button"
                onClick={() => {
                  closeTooltip();
                  onOpenApiKeyModal?.();
                }}
                className="text-[11px] font-extrabold text-[#8C6D5D] hover:text-[#5C4033] inline-flex items-center gap-1"
              >
                <KeyRound className="w-3.5 h-3.5" /> Nhập API Key dự phòng
              </button>
            )}
            <button
              type="button"
              onClick={handleManualSave}
              className="btn-sage px-3 py-1.5 text-xs ml-auto"
            >
              <Plus className="w-3.5 h-3.5" /> Lưu thẻ ngay
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
