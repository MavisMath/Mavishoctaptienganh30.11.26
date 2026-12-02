import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  Calendar,
  FolderPlus,
  Check,
  Loader2,
  BookMarked,
  CheckSquare,
  Square,
} from 'lucide-react';
import { enrichVocabularyBatchWithAI } from '../services/geminiService';

export default function SaveVocabModal({
  isOpen,
  candidates = [], // Array of { term, source: 'word_bank' | 'key_vocabulary', preset?: { phonetic, part_of_speech, meaning_vi, example_sentence, example_vi } }
  existingFlashcards = [],
  existingDecks = [],
  defaultDeckName = '',
  worksheetContext = '',
  apiKey,
  model,
  onConfirmSave, // ({ deck, cards }) => void
  onClose,
  onNotify,
}) {
  const [selectedTerms, setSelectedTerms] = useState(new Set());
  const [destination, setDestination] = useState('daily'); // 'daily' | 'new_project' | 'existing_project'
  const [projectName, setProjectName] = useState(defaultDeckName || '');
  const [selectedExistingDeckId, setSelectedExistingDeckId] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const existingTermsSet = useMemo(
    () =>
      new Set(
        (existingFlashcards || []).map((c) => String(c.word || c.term || '').trim().toLowerCase())
      ),
    [existingFlashcards]
  );

  // Initialize selection when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const initialSet = new Set();
    candidates.forEach((c) => {
      if (!existingTermsSet.has(c.term.trim().toLowerCase())) {
        initialSet.add(c.term);
      }
    });
    // If all were already saved, pre-select all so user can easily add them into a Project deck
    if (initialSet.size === 0) {
      candidates.forEach((c) => initialSet.add(c.term));
    }
    setSelectedTerms(initialSet);
    setProjectName(defaultDeckName || 'Bộ từ vựng mới');
    setDestination('daily');
    setSelectedExistingDeckId(existingDecks[0]?.id || '');
    setIsSaving(false);
  }, [isOpen, candidates, defaultDeckName, existingDecks, existingTermsSet]);

  if (!isOpen) return null;

  const toggleTerm = (term) => {
    setSelectedTerms((prev) => {
      const next = new Set(prev);
      if (next.has(term)) next.delete(term);
      else next.add(term);
      return next;
    });
  };

  const selectAll = () => setSelectedTerms(new Set(candidates.map((c) => c.term)));
  const deselectAll = () => setSelectedTerms(new Set());

  const handleConfirm = async () => {
    const chosenCandidates = candidates.filter((c) => selectedTerms.has(c.term));
    if (chosenCandidates.length === 0) {
      onNotify?.('Bạn hãy tick chọn ít nhất 1 từ vựng muốn lưu nhé!', 'info');
      return;
    }

    if (destination === 'new_project' && !projectName.trim()) {
      onNotify?.('Hãy nhập tên cho Bộ thẻ / Project mới nhé!', 'info');
      return;
    }

    setIsSaving(true);
    try {
      // Split into words that already have preset metadata vs words needing AI translation/phonetic
      const needsAi = chosenCandidates.filter(
        (c) => !c.preset || !c.preset.meaning_vi || !c.preset.phonetic
      );

      let aiMap = new Map();
      if (needsAi.length > 0) {
        try {
          const enriched = await enrichVocabularyBatchWithAI({
            apiKey,
            model,
            terms: needsAi.map((c) => c.term),
            contextText: worksheetContext,
            worksheetTitle: defaultDeckName,
          });
          enriched.forEach((item) => {
            if (item?.term) {
              aiMap.set(item.term.trim().toLowerCase(), item);
            }
          });
        } catch (err) {
          onNotify?.(
            `Không thể gọi AI dịch hàng loạt (${err.message}); vẫn lưu danh sách từ để bạn chỉnh sửa sau.`,
            'info'
          );
        }
      }

      let targetDeck = null;
      let targetDeckId = 'daily';
      let targetDeckName = 'Từ vựng học hàng ngày';

      if (destination === 'new_project') {
        const deckNow = new Date().toISOString();
        targetDeck = {
          id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: projectName.trim(),
          sourceTitle: defaultDeckName || '',
          createdAt: deckNow,
          created_at: deckNow,
        };
        targetDeckId = targetDeck.id;
        targetDeckName = targetDeck.name;
      } else if (destination === 'existing_project' && selectedExistingDeckId) {
        const found = existingDecks.find((d) => d.id === selectedExistingDeckId);
        if (found) {
          targetDeckId = found.id;
          targetDeckName = found.name;
        }
      }

      const nowIso = new Date().toISOString();
      const cardsToSave = chosenCandidates.map((cand, idx) => {
        const aiData = aiMap.get(cand.term.trim().toLowerCase());
        const preset = cand.preset || {};
        const finalWord = aiData?.term || cand.term;
        const finalMeaning = aiData?.meaning_vi || preset.meaning_vi || 'Từ vựng từ bài học';
        const finalLang = aiData?.lang || preset.lang || undefined;
        return {
          id: `fc_wb_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          word: finalWord,
          term: finalWord,
          lang: finalLang,
          phonetic: aiData?.phonetic || preset.phonetic || '',
          sinoVietnamese: aiData?.sino_vietnamese || preset.sino_vietnamese || preset.sinoVietnamese || '',
          partOfSpeech: aiData?.part_of_speech || preset.part_of_speech || '',
          meaning_vi: finalMeaning,
          meaning: finalMeaning,
          explanation:
            aiData?.explanation_vi ||
            `Trích xuất từ ${cand.source === 'word_bank' ? 'Hộp từ vựng (Word Bank)' : 'Từ vựng trọng tâm'} của bài "${defaultDeckName}".`,
          example: aiData?.example_sentence || preset.example_sentence || '',
          exampleVi: aiData?.example_vi || preset.example_vi || '',
          sourceTitle: defaultDeckName || 'Bài tập Thamie Study',
          deckId: targetDeckId,
          deckName: targetDeckName,
          deck_name: targetDeckName,
          status: 'learning',
          srsLevel: 0,
          nextReviewAt: nowIso,
          createdAt: nowIso,
          created_at: nowIso,
        };
      });

      onConfirmSave?.({
        newDeck: targetDeck,
        deckId: targetDeckId,
        deckName: targetDeckName,
        cards: cardsToSave,
      });

      onNotify?.(
        `Đã lưu ${cardsToSave.length} từ vựng (kèm phiên âm, nghĩa & ví dụ) vào "${targetDeckName}"! ⭐`,
        'success'
      );
      onClose?.();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      data-no-vocab-highlight="true"
      onClick={() => !isSaving && onClose?.()}
      className="fixed inset-0 z-50 bg-[#5C4033]/40 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-3xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float overflow-hidden animate-pop-in flex flex-col max-h-[88dvh]"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#FFF3CC] via-[#FFFDF5] to-[#FADADD] border-b border-[#EFE2D2] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-white border border-[#E8B4BA] flex items-center justify-center shrink-0">
              <BookMarked className="w-5 h-5 text-[#5C4033]" />
            </span>
            <div>
              <h3 className="font-display font-bold text-lg text-[#5C4033]">
                Lưu từ vựng vào Thẻ ghi nhớ
              </h3>
              <p className="text-xs text-[#7D5D4E]">
                Chọn từ cần học — Trợ lý Mavis AI sẽ tự tra phiên âm, dịch nghĩa &amp; tạo ví dụ!
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/70 text-[#7D5D4E]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* 1. Word Checklist */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs sm:text-sm font-extrabold text-[#5C4033]">
                1. Chọn lọc từ muốn lưu ({selectedTerms.size}/{candidates.length} từ):
              </span>
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                <button
                  type="button"
                  onClick={selectAll}
                  className="px-2.5 py-1 rounded-lg bg-[#FFF8E3] hover:bg-[#FFE28A]/70 text-[#5C4033] border border-[#EFE0B9]"
                >
                  Chọn tất cả
                </button>
                <button
                  type="button"
                  onClick={deselectAll}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#FFF0F1] text-[#8C6D5D] border border-[#EFE2D2]"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
              {candidates.map((cand) => {
                const checked = selectedTerms.has(cand.term);
                const alreadyInDeck = existingTermsSet.has(cand.term.trim().toLowerCase());
                return (
                  <button
                    key={cand.term}
                    type="button"
                    onClick={() => toggleTerm(cand.term)}
                    className={`px-3 py-2.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2 ${
                      checked
                        ? 'bg-[#EEFAF5] border-[#8ADAB9] text-[#265C46]'
                        : 'bg-white border-[#EFE2D2] text-[#8C6D5D] hover:bg-[#FFF8E3]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#2E7D5E] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-[#C4A693] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-[#5C4033] truncate">
                          {cand.term}
                        </div>
                        {cand.preset?.meaning_vi && (
                          <div className="text-[11px] text-[#7D5D4E] truncate">
                            {cand.preset.meaning_vi}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {cand.source === 'word_bank' && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-[#FFF3CC] text-[#8F6500]">
                          Word Bank
                        </span>
                      )}
                      {alreadyInDeck && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-[#FADADD] text-[#5C4033]">
                          Đã có
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Destination Selection */}
          <div className="space-y-2.5">
            <span className="block text-xs sm:text-sm font-extrabold text-[#5C4033]">
              2. Chọn nơi lưu trữ trong Thẻ ghi nhớ:
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Option A: Daily Vocabulary */}
              <button
                type="button"
                onClick={() => setDestination('daily')}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                  destination === 'daily'
                    ? 'bg-[#FADADD]/75 border-[#E08A95] shadow-[0_3px_0_0_#E08A95]'
                    : 'bg-white border-[#EFE2D2] hover:bg-[#FFF8E3]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm text-[#5C4033]">
                    <Calendar className="w-4 h-4 text-[#D97A87]" />
                    Thêm vào Từ vựng học hàng ngày
                  </span>
                  {destination === 'daily' && <Check className="w-4 h-4 text-[#5C4033]" />}
                </div>
                <p className="text-[11px] text-[#7D5D4E]">
                  Gộp vào danh sách mục tiêu ôn tập mỗi ngày (SRS).
                </p>
              </button>

              {/* Option B: New Project Deck */}
              <button
                type="button"
                onClick={() => setDestination('new_project')}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                  destination === 'new_project'
                    ? 'bg-[#FFF3CC] border-[#D9A526] shadow-[0_3px_0_0_#D9A526]'
                    : 'bg-white border-[#EFE2D2] hover:bg-[#FFF8E3]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm text-[#5C4033]">
                    <FolderPlus className="w-4 h-4 text-[#B8820D]" />
                    Tạo Bộ thẻ / Project mới
                  </span>
                  {destination === 'new_project' && <Check className="w-4 h-4 text-[#5C4033]" />}
                </div>
                <p className="text-[11px] text-[#7D5D4E]">
                  Lưu thành 1 bộ thẻ riêng biệt theo chủ đề hoặc bài học này.
                </p>
              </button>
            </div>

            {destination === 'new_project' && (
              <div className="p-3.5 rounded-2xl bg-[#FFF8E3]/80 border border-[#EFE0B9] animate-pop-in">
                <label className="block text-xs font-extrabold text-[#5C4033] mb-1.5">
                  Tên Bộ thẻ / Project mới:
                </label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Nhập tên bộ thẻ (VD: IELTS Unit 4 — Environment)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                  autoFocus
                />
              </div>
            )}

            {/* Optional quick add to existing project deck */}
            {existingDecks.length > 0 && (
              <div className="pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#7D5D4E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={destination === 'existing_project'}
                    onChange={(e) =>
                      setDestination(e.target.checked ? 'existing_project' : 'daily')
                    }
                    className="rounded accent-[#5C4033]"
                  />
                  Hoặc thêm vào một Bộ thẻ / Project đã tạo sẵn:
                </label>
                {destination === 'existing_project' && (
                  <select
                    value={selectedExistingDeckId}
                    onChange={(e) => setSelectedExistingDeckId(e.target.value)}
                    className="mt-2 w-full px-3 py-2 rounded-xl border-2 border-[#E5D4C0] bg-white text-xs sm:text-sm font-bold text-[#5C4033]"
                  >
                    {existingDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        📁 {d.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-white border-t border-[#EFE2D2] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="btn-cream px-4 py-2.5 text-xs sm:text-sm"
          >
            Để sau
          </button>

          <button
            type="button"
            disabled={isSaving || selectedTerms.size === 0}
            onClick={handleConfirm}
            className="btn-sage px-5 py-2.5 text-xs sm:text-sm"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Trợ lý Mavis AI đang dịch &amp; tạo thẻ...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Lưu {selectedTerms.size} từ vựng ngay
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
