import React, { useState } from 'react';
import {
  Layers,
  RotateCw,
  CheckCircle2,
  Repeat,
  Plus,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import MavisMascot from './MavisMascot';

export default function FlashcardDeck({
  flashcards,
  onAddFlashcard,
  onUpdateStatus,
  onDeleteFlashcard,
  onNotify,
}) {
  const [viewMode, setViewMode] = useState('study'); // 'study' | 'list'
  const [studyIndex, setStudyIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual add card form
  const [newTerm, setNewTerm] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExplanation, setNewExplanation] = useState('');
  const [newExample, setNewExample] = useState('');

  const learningCards = flashcards.filter((c) => c.status !== 'mastered');
  const masteredCards = flashcards.filter((c) => c.status === 'mastered');
  const studyDeck = learningCards.length > 0 ? learningCards : flashcards;

  const safeIdx = studyDeck.length > 0 ? studyIndex % studyDeck.length : 0;
  const currentCard = studyDeck[safeIdx];

  const filteredCards = flashcards.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.term || '').toLowerCase().includes(q) ||
      (c.meaning || '').toLowerCase().includes(q) ||
      (c.explanation || '').toLowerCase().includes(q)
    );
  });

  const handleCreateCard = (e) => {
    e.preventDefault();
    if (!newTerm.trim() || !newMeaning.trim()) {
      onNotify?.('Bạn nhớ nhập cả từ vựng/khái niệm và nghĩa tiếng Việt nhé!', 'info');
      return;
    }
    onAddFlashcard?.({
      id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      term: newTerm.trim(),
      phonetic: '',
      meaning: newMeaning.trim(),
      explanation: newExplanation.trim() || 'Thẻ ghi nhớ tự tạo trong MavisStudy.',
      example: newExample.trim(),
      exampleVi: '',
      sourceTitle: 'Tự thêm thủ công',
      status: 'learning',
      createdAt: new Date().toISOString(),
    });
    setNewTerm('');
    setNewMeaning('');
    setNewExplanation('');
    setNewExample('');
    setShowAddForm(false);
    onNotify?.('Đã thêm thẻ ghi nhớ mới! ⭐', 'success');
  };

  const handleCardReview = (status) => {
    if (!currentCard) return;
    onUpdateStatus?.(currentCard.id, status);
    setIsFlipped(false);
    setStudyIndex((prev) => (prev + 1) % Math.max(1, studyDeck.length));
  };

  return (
    <div className="max-w-5xl mx-auto px-4 pb-20 pt-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#5C4033] flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#FADADD] border-2 border-[#EAB8BF] flex items-center justify-center">
              <Layers className="w-5 h-5 text-[#5C4033]" />
            </span>
            Thẻ ghi nhớ (Flashcards)
          </h2>
          <p className="text-sm text-[#8C6D5D] mt-1">
            Bôi đen bất kỳ từ nào lúc làm bài để lưu siêu tốc vào đây, rồi lật thẻ ôn mỗi ngày!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-[#FFF8E3] p-1 rounded-2xl border border-[#EFE2D2]">
            <button
              type="button"
              onClick={() => {
                setViewMode('study');
                setIsFlipped(false);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                viewMode === 'study'
                  ? 'bg-white text-[#5C4033] shadow-sm'
                  : 'text-[#8C6D5D]'
              }`}
            >
              Lật thẻ học
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                viewMode === 'list'
                  ? 'bg-white text-[#5C4033] shadow-sm'
                  : 'text-[#8C6D5D]'
              }`}
            >
              Danh sách ({flashcards.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="btn-pink px-4 py-2 text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4" />
            Thêm thẻ mới
          </button>
        </div>
      </div>

      {/* Add Card Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCard}
          className="card-pastel p-5 mb-6 bg-[#FFFDF5] animate-pop-in space-y-3"
        >
          <h3 className="font-display font-bold text-base text-[#5C4033]">
            Tạo thẻ ghi nhớ mới
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newTerm}
              onChange={(e) => setNewTerm(e.target.value)}
              placeholder="Mặt trước: Từ vựng / Công thức / Khái niệm *"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
              required
            />
            <input
              type="text"
              value={newMeaning}
              onChange={(e) => setNewMeaning(e.target.value)}
              placeholder="Mặt sau: Nghĩa tiếng Việt ngắn gọn *"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newExplanation}
              onChange={(e) => setNewExplanation(e.target.value)}
              placeholder="Giải thích thêm hoặc mẹo nhớ (tùy chọn)"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            />
            <input
              type="text"
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
              placeholder="Câu ví dụ minh họa (tùy chọn)"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="btn-cream px-4 py-2 text-xs"
            >
              Hủy
            </button>
            <button type="submit" className="btn-sage px-5 py-2 text-xs">
              Lưu thẻ ngay
            </button>
          </div>
        </form>
      )}

      {/* Empty State */}
      {flashcards.length === 0 ? (
        <div className="card-pastel p-10 text-center">
          <div className="flex justify-center mb-3">
            <MavisMascot size={76} mood="happy" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#5C4033]">
            Chưa có thẻ ghi nhớ nào trong bộ sưu tập!
          </h3>
          <p className="text-sm text-[#8C6D5D] mt-1.5 max-w-md mx-auto">
            Trong lúc làm bài tập, bạn chỉ cần <strong>bôi đen bất kỳ từ hay cụm từ nào</strong> rồi bấm{' '}
            <span className="font-extrabold text-[#5C4033]">
              &ldquo;Lưu thẻ nhớ + Giải thích nhanh&rdquo;
            </span>
            , thẻ mới sẽ lập tức xuất hiện ở đây!
          </p>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="btn-pink px-5 py-2.5 text-sm mt-5"
          >
            <Plus className="w-4 h-4" />
            Tạo thẻ đầu tiên ngay
          </button>
        </div>
      ) : viewMode === 'study' ? (
        /* 3D FLIP STUDY MODE */
        <div className="max-w-2xl mx-auto">
          {/* Stats summary */}
          <div className="flex items-center justify-between gap-2 mb-4 text-xs font-extrabold">
            <span className="px-3 py-1 rounded-full bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]">
              Đang ôn: {learningCards.length} thẻ
            </span>
            <span className="text-[#8C6D5D]">
              Thẻ {safeIdx + 1} / {studyDeck.length}
            </span>
            <span className="px-3 py-1 rounded-full bg-[#D4F5E6] text-[#265C46] border border-[#8ADAB9]">
              Đã thuộc: {masteredCards.length} thẻ
            </span>
          </div>

          {/* 3D Flip Card */}
          {currentCard && (
            <div
              onClick={() => setIsFlipped((f) => !f)}
              className="perspective-1000 cursor-pointer select-none"
            >
              <div
                className={`relative w-full min-h-[320px] sm:min-h-[350px] transition-transform duration-500 transform-style-3d ${
                  isFlipped ? 'rotate-y-180' : ''
                }`}
              >
                {/* FRONT */}
                <div className="absolute inset-0 backface-hidden rounded-3xl bg-gradient-to-br from-[#FFFDF5] via-white to-[#FFF8E3] border-2 border-[#EFE2D2] shadow-soft p-7 sm:p-10 flex flex-col items-center justify-between text-center">
                  <div className="w-full flex items-center justify-between text-xs font-bold text-[#9B7B6B]">
                    <span className="inline-flex items-center gap-1 truncate max-w-[70%]">
                      <BookOpen className="w-3.5 h-3.5" />
                      {currentCard.sourceTitle || 'MavisStudy'}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                        currentCard.status === 'mastered'
                          ? 'bg-[#D4F5E6] text-[#265C46]'
                          : 'bg-[#FCE8EA] text-[#9E424E]'
                      }`}
                    >
                      {currentCard.status === 'mastered' ? 'Đã thuộc' : 'Đang học'}
                    </span>
                  </div>

                  <div className="my-auto py-4">
                    <div className="font-display text-2xl sm:text-4xl font-bold text-[#5C4033] break-words">
                      {currentCard.term}
                    </div>
                    {currentCard.phonetic && (
                      <div className="text-sm sm:text-base text-[#8C6D5D] font-semibold mt-2">
                        {currentCard.phonetic}
                      </div>
                    )}
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#8C6D5D] bg-[#FFF8E3] px-3.5 py-1.5 rounded-full border border-[#EFE0B9]">
                    <RotateCw className="w-3.5 h-3.5" />
                    Chạm vào thẻ để lật xem nghĩa & ví dụ
                  </div>
                </div>

                {/* BACK */}
                <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl bg-gradient-to-br from-[#FCE8EA] via-[#FFFDF5] to-[#EEFAF5] border-2 border-[#E8B4BA] shadow-soft p-6 sm:p-8 flex flex-col justify-between text-left">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#9E424E] mb-1">
                      Nghĩa & Giải thích đời thường
                    </div>
                    <div className="font-display text-xl sm:text-2xl font-bold text-[#265C46] mb-3">
                      {currentCard.meaning}
                    </div>

                    {currentCard.explanation && (
                      <p className="text-sm text-[#5C4033] leading-relaxed bg-white/90 p-3.5 rounded-2xl border border-[#EFE2D2]">
                        {currentCard.explanation}
                      </p>
                    )}

                    {currentCard.example && (
                      <div className="mt-3 p-3.5 rounded-2xl bg-[#FFF8E3] border border-[#F2DFB0] text-xs sm:text-sm">
                        <div className="font-extrabold text-[#5C4033]">
                          💬 {currentCard.example}
                        </div>
                        {currentCard.exampleVi && (
                          <div className="text-[#7D5D4E] mt-1">→ {currentCard.exampleVi}</div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="text-center text-xs font-bold text-[#9B7B6B] pt-2">
                    Nhấn lại vào thẻ để quay về mặt trước
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Study Controls */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setIsFlipped(false);
                setStudyIndex((prev) => (prev - 1 + studyDeck.length) % studyDeck.length);
              }}
              className="btn-cream px-3.5 py-2.5 text-sm"
              title="Thẻ trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex flex-1 justify-center gap-3">
              <button
                type="button"
                onClick={() => handleCardReview('learning')}
                className="btn-pink px-5 py-2.5 text-sm flex-1 max-w-[200px]"
              >
                <Repeat className="w-4 h-4" />
                Cần ôn lại
              </button>
              <button
                type="button"
                onClick={() => handleCardReview('mastered')}
                className="btn-sage px-5 py-2.5 text-sm flex-1 max-w-[200px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                Đã thuộc ✨
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsFlipped(false);
                setStudyIndex((prev) => (prev + 1) % studyDeck.length);
              }}
              className="btn-cream px-3.5 py-2.5 text-sm"
              title="Thẻ sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        /* LIST VIEW */
        <div>
          <div className="relative mb-5">
            <Search className="w-4 h-4 text-[#9B7B6B] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm từ vựng, khái niệm hoặc nghĩa tiếng Việt..."
              className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-[#EFE2D2] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCards.map((card) => (
              <div key={card.id} className="card-pastel p-4 sm:p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div>
                      <h4 className="font-display font-bold text-lg text-[#5C4033]">
                        {card.term}
                      </h4>
                      {card.phonetic && (
                        <div className="text-xs text-[#8C6D5D] font-semibold">{card.phonetic}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStatus?.(
                            card.id,
                            card.status === 'mastered' ? 'learning' : 'mastered'
                          )
                        }
                        className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full border ${
                          card.status === 'mastered'
                            ? 'bg-[#D4F5E6] text-[#265C46] border-[#8ADAB9]'
                            : 'bg-[#FFF3CC] text-[#8F6500] border-[#F2D57E]'
                        }`}
                      >
                        {card.status === 'mastered' ? '✓ Đã thuộc' : 'Đang ôn'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFlashcard?.(card.id)}
                        className="p-1.5 rounded-lg text-[#B93440] hover:bg-[#FFF0F1]"
                        title="Xóa thẻ này"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="text-sm font-extrabold text-[#2E7D5E] mb-2">{card.meaning}</div>
                  {card.explanation && (
                    <p className="text-xs sm:text-sm text-[#5C4033] leading-relaxed mb-2">
                      {card.explanation}
                    </p>
                  )}
                  {card.example && (
                    <div className="p-2.5 rounded-xl bg-[#FFF8E3] border border-[#EFE0B9] text-xs text-[#5C4033]">
                      <Sparkles className="w-3 h-3 inline mr-1 text-[#D9A526]" />
                      <strong>{card.example}</strong>
                      {card.exampleVi && (
                        <div className="text-[#8C6D5D] mt-0.5">{card.exampleVi}</div>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 pt-2 border-t border-[#F4ECE3] text-[11px] text-[#9B7B6B] font-semibold flex justify-between">
                  <span className="truncate max-w-[70%]">{card.sourceTitle}</span>
                  <span>{new Date(card.createdAt).toLocaleDateString('vi-VN')}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
