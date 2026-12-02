import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import {
  BookX,
  CheckCircle2,
  XCircle,
  Play,
  Trash2,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Award,
  ArrowRight,
  Filter,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import { InfoTooltip } from './Tooltip';
import { useLanguage } from '../context/LanguageContext';
import { playSuccess, playError, playCelebration } from '../utils/soundEffects';

function normalizeAns(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.!?,;:]+$/g, '');
}

function isMatchMistake(userInput, mistake) {
  const norm = normalizeAns(userInput);
  if (!norm) return false;
  const candidates = [mistake.correctAnswer, ...(mistake.acceptableVariants || [])]
    .map(normalizeAns)
    .filter(Boolean);
  return candidates.includes(norm);
}

export default function MistakeNotebook({
  mistakes,
  onMarkMastered,
  onResetMastered,
  onDeleteMistake,
  onClearMastered,
  onNotify,
}) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState('active'); // 'active' | 'mastered' | 'all'
  const [practiceQueue, setPracticeQueue] = useState(null); // array of mistake objects when drilling
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [answerInput, setAnswerInput] = useState('');
  const [checkedStatus, setCheckedStatus] = useState(null); // null | 'correct' | 'wrong'
  const [showHint, setShowHint] = useState(false);
  const [sessionMastered, setSessionMastered] = useState(0);

  const activeMistakes = mistakes.filter((m) => !m.mastered);
  const masteredMistakes = mistakes.filter((m) => m.mastered);

  const visibleList =
    filter === 'active'
      ? activeMistakes
      : filter === 'mastered'
        ? masteredMistakes
        : mistakes;

  const startPractice = (items) => {
    if (!items.length) {
      onNotify?.('Bạn không còn lỗi sai nào cần ôn! Quá đỉnh luôn 🎉', 'success');
      return;
    }
    setPracticeQueue(items);
    setPracticeIdx(0);
    setAnswerInput('');
    setCheckedStatus(null);
    setShowHint(false);
    setSessionMastered(0);
  };

  const exitPractice = () => {
    setPracticeQueue(null);
    setPracticeIdx(0);
    setAnswerInput('');
    setCheckedStatus(null);
    setShowHint(false);
  };

  // Interactive Drill Mode
  if (practiceQueue) {
    const current = practiceQueue[practiceIdx];
    const isFinished = !current;

    if (isFinished) {
      return (
        <div className="max-w-2xl mx-auto px-4 pb-20 pt-6">
          <div className="card-pastel p-8 text-center animate-pop-in">
            <div className="flex justify-center mb-4">
              <MavisMascot size={88} mood="celebrate" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[#5C4033]">
              Hoàn thành phiên ôn lỗi sai! 🎉
            </h2>
            <p className="text-sm sm:text-base text-[#7D5D4E] mt-2">
              Bạn vừa chinh phục thành công{' '}
              <strong className="text-[#265C46]">
                {sessionMastered}/{practiceQueue.length}
              </strong>{' '}
              điểm yếu cũ. Kiến thức đã chắc chắn hơn rất nhiều rồi đó!
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button type="button" onClick={exitPractice} className="btn-sage px-6 py-3 text-sm">
                Quay lại Sổ tay lỗi sai
              </button>
            </div>
          </div>
        </div>
      );
    }

    const handleCheckPractice = (selectedOption = null) => {
      const val = selectedOption !== null ? selectedOption : answerInput;
      if (!String(val).trim()) {
        onNotify?.('Hãy nhập hoặc chọn đáp án trước khi kiểm tra nhé!', 'info');
        return;
      }

      const ok = isMatchMistake(val, current);
      if (selectedOption !== null) setAnswerInput(selectedOption);

      if (ok) {
        setCheckedStatus('correct');
        setSessionMastered((s) => s + 1);
        onMarkMastered?.(current.id, true);
        if (practiceIdx === practiceQueue.length - 1) {
          playCelebration();
          confetti({
            particleCount: 65,
            spread: 65,
            origin: { y: 0.65 },
            colors: ['#A8E6CF', '#FFE28A', '#FADADD'],
          });
        } else {
          playSuccess();
        }
      } else {
        setCheckedStatus('wrong');
        playError();
      }
    };

    const handleNext = () => {
      setPracticeIdx((i) => i + 1);
      setAnswerInput('');
      setCheckedStatus(null);
      setShowHint(false);
    };

    return (
      <div className="max-w-3xl mx-auto px-4 pb-20 pt-4">
        <div className="flex items-center justify-between gap-3 mb-4">
          <button type="button" onClick={exitPractice} className="btn-cream px-3.5 py-2 text-xs">
            ← Thoát chế độ ôn tập
          </button>
          <span className="text-xs font-extrabold text-[#5C4033] bg-[#FFF3CC] px-3.5 py-1.5 rounded-full border border-[#F2D57E]">
            Câu {practiceIdx + 1} / {practiceQueue.length}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-3 rounded-full bg-[#FFF3CC]/70 border border-[#EFE0B9] overflow-hidden mb-5">
          <div
            className="h-full bg-[#5CC49E] transition-all duration-300"
            style={{ width: `${((practiceIdx + 1) / practiceQueue.length) * 100}%` }}
          />
        </div>

        <div className="card-pastel p-6 sm:p-7 animate-pop-in">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#FCE8EA] text-[#5C4033]">
              {current.subject || 'Ôn tập'} · {current.worksheetTitle}
            </span>
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="text-xs font-extrabold text-[#8F6500] bg-[#FFF8E3] hover:bg-[#FFF0C2] px-3 py-1.5 rounded-xl border border-[#EFE0B9] inline-flex items-center gap-1"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              {showHint ? 'Ẩn gợi ý' : 'Xem gợi ý'}
            </button>
          </div>

          <h3 className="font-display text-lg sm:text-xl font-bold text-[#5C4033] leading-relaxed mb-4">
            {current.questionText}
          </h3>

          {showHint && current.hints?.length > 0 && (
            <div className="mb-4 p-3.5 rounded-2xl bg-[#FFF8E3] border border-[#F2D57E] text-xs sm:text-sm text-[#5C4033] space-y-1">
              <div>
                <strong>Gợi ý 1:</strong> {current.hints[0]}
              </div>
              {current.hints[1] && (
                <div>
                  <strong>Gợi ý 2:</strong> {current.hints[1]}
                </div>
              )}
            </div>
          )}

          {/* Options or Input */}
          {current.options && current.options.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
              {current.options.map((opt, idx) => {
                const isSelected = answerInput === opt;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={checkedStatus === 'correct'}
                    onClick={() => handleCheckPractice(opt)}
                    className={`p-3.5 rounded-2xl border-2 text-left text-sm font-bold transition-all ${
                      checkedStatus === 'correct' && isSelected
                        ? 'bg-[#A8E6CF]/70 border-[#5CC49E] text-[#1D5B42]'
                        : checkedStatus === 'wrong' && isSelected
                          ? 'bg-[#FF8B94]/30 border-[#FF8B94] text-[#9E2632]'
                          : 'bg-[#FFFDF5] border-[#E5D4C0] hover:border-[#E8B4BA] hover:bg-[#FFF5F6] text-[#5C4033]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
              <input
                type="text"
                value={answerInput}
                disabled={checkedStatus === 'correct'}
                onChange={(e) => {
                  setAnswerInput(e.target.value);
                  if (checkedStatus === 'wrong') setCheckedStatus(null);
                }}
                onKeyDown={(e) => e.key === 'Enter' && checkedStatus !== 'correct' && handleCheckPractice()}
                placeholder="Gõ lại đáp án đúng của bạn..."
                className="flex-1 px-4 py-3 rounded-2xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-base text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                autoFocus
              />
              {checkedStatus !== 'correct' && (
                <button
                  type="button"
                  onClick={() => handleCheckPractice()}
                  className="btn-pink px-6 py-3 text-sm"
                >
                  Kiểm tra
                </button>
              )}
            </div>
          )}

          {/* Feedback */}
          {checkedStatus === 'correct' && (
            <div className="p-4 rounded-2xl bg-[#EEFAF5] border-2 border-[#A8E6CF] animate-pop-in">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-extrabold text-[#265C46] inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-5 h-5" /> Chính xác rồi! Đã chinh phục lỗi này (+15 XP)
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#5C4033] mt-1">{current.explanationVi}</p>
              <div className="mt-4 flex justify-end">
                <button type="button" onClick={handleNext} className="btn-sage px-5 py-2.5 text-sm">
                  {practiceIdx + 1 < practiceQueue.length ? 'Câu tiếp theo' : 'Xem tổng kết'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {checkedStatus === 'wrong' && (
            <div className="p-4 rounded-2xl bg-[#FFF0F1] border-2 border-[#FF8B94] animate-pop-in">
              <div className="font-extrabold text-[#B93440] inline-flex items-center gap-1.5 mb-1">
                <XCircle className="w-5 h-5" /> Chưa khớp rồi nè! Thử nhìn lại giải thích nhé:
              </div>
              <div
                data-no-vocab-highlight="true"
                className="text-sm font-extrabold text-emerald-800 dark:text-emerald-200 bg-emerald-100/90 dark:bg-emerald-950/55 border border-emerald-300 dark:border-emerald-400/35 inline-block px-2.5 py-0.5 rounded-lg my-1"
              >
                Đáp án chuẩn: {current.correctAnswer}
              </div>
              <p className="text-xs sm:text-sm text-[#5C4033] mt-1">{current.explanationVi}</p>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCheckedStatus(null);
                    setAnswerInput('');
                  }}
                  className="btn-cream px-4 py-2 text-xs"
                >
                  Thử gõ lại
                </button>
                <button type="button" onClick={handleNext} className="btn-pink px-4 py-2 text-xs">
                  Bỏ qua câu này →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-[calc(100%-24px)] sm:w-full max-w-5xl mx-auto sm:px-4 pb-8 md:pb-20 pt-3 sm:pt-4">
      <div className="page-header-glass px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl glass-inset flex items-center justify-center shrink-0 text-[#B93440]">
            <BookX className="w-4.5 h-4.5" strokeWidth={1.75} />
          </span>
          <h2 className="page-header-title font-display font-semibold text-lg sm:text-2xl truncate">
            {t('mistakes.title')}
          </h2>
          <InfoTooltip content={t('mistakes.subtitle')} position="bottom" />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeMistakes.length > 0 && (
            <button
              type="button"
              onClick={() => startPractice(activeMistakes)}
              className="btn-sage min-h-[44px] px-4 py-2 text-xs sm:text-sm"
            >
              <Play className="w-4 h-4" strokeWidth={1.75} />
              {t('mistakes.drillBtn')} ({activeMistakes.length})
            </button>
          )}
          {masteredMistakes.length > 0 && (
            <button
              type="button"
              onClick={onClearMastered}
              className="btn-cream min-h-[44px] px-3.5 py-2 text-xs"
            >
              {t('mistakes.clearMastered')} ({masteredMistakes.length})
            </button>
          )}
        </div>
      </div>

      {/* High-Contrast Filter Tabs (44px touch targets) */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <span className="glass-pill-badge w-10 h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center shrink-0">
          <Filter className="w-3.5 h-3.5" strokeWidth={1.75} />
        </span>
        {[
          { id: 'active', label: `${t('mistakes.filterActive')} (${activeMistakes.length})` },
          { id: 'mastered', label: `${t('mistakes.filterMastered')} (${masteredMistakes.length})` },
          { id: 'all', label: `Tất cả (${mistakes.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold ${
              filter === tab.id ? 'glass-pill-btn-active' : 'glass-pill-btn'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleList.length === 0 ? (
        <div className="card-pastel px-5 py-8 sm:p-10 text-center max-w-2xl mx-auto">
          <div className="flex justify-center mb-3.5">
            <MavisMascot size={64} mood="celebrate" />
          </div>
          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#5C4033]">
            {mistakes.length === 0
              ? 'Sổ tay lỗi sai đang sạch bóng! ✨'
              : filter === 'active'
                ? 'Bạn đã chinh phục hết các lỗi sai rồi!'
                : 'Chưa có câu nào trong mục này'}
          </h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
            {mistakes.length === 0
              ? 'Khi bạn làm bài tập và bấm "Chấm điểm ngay", bất kỳ câu nào bị nhầm sẽ tự động được lưu gọn gàng vào đây để ôn lại.'
              : 'Tuyệt vời lắm! Hãy tiếp tục thử sức với bài học mới hoặc dùng tính năng Biến hóa đề tương tự nhé.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleList.map((m) => (
            <div
              key={m.id}
              className={`card-pastel cv-list-item p-4 sm:p-5 transition-all ${
                m.mastered ? 'bg-[#EEFAF5]/50 border-[#A8E6CF]' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033]">
                    {m.subject || 'Tổng hợp'}
                  </span>
                  <span className="text-xs font-bold text-[#8C6D5D]">{m.worksheetTitle}</span>
                  {m.mastered && (
                    <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] inline-flex items-center gap-1">
                      <Award className="w-3 h-3" /> Đã chinh phục
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {!m.mastered ? (
                    <button
                      type="button"
                      onClick={() => startPractice([m])}
                      className="text-xs font-extrabold px-3 py-1 rounded-xl bg-[#FFF3CC] hover:bg-[#FFE28A] text-[#5C4033] border border-[#F2D57E] inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" /> Luyện câu này
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onResetMastered?.(m.id)}
                      className="text-xs font-bold px-2.5 py-1 rounded-xl bg-white hover:bg-[#FFF8E3] text-[#7D5D4E] border border-[#E5D4C0] inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Ôn lại
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteMistake?.(m.id)}
                    className="p-1.5 rounded-xl text-[#B93440] hover:bg-[#FFF0F1]"
                    title="Xóa khỏi sổ tay"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="font-bold text-sm sm:text-base text-[#5C4033] mb-3 leading-relaxed">
                {m.questionText}
              </p>

              <div className="flex flex-wrap gap-2 text-xs sm:text-sm mb-3">
                <span
                  data-no-vocab-highlight="true"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-50/90 dark:bg-rose-950/45 border border-rose-200/90 dark:border-rose-400/30 text-rose-700 dark:text-rose-200 font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  Bạn từng điền:{' '}
                  <span className="line-through">
                    {m.userWrongAnswer || '(bỏ trống)'}
                  </span>
                </span>
                <span
                  data-no-vocab-highlight="true"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200/90 dark:border-emerald-400/35 text-emerald-800 dark:text-emerald-200 font-bold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  Đáp án chuẩn: {m.correctAnswer}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-400/25 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                <span className="inline-flex items-center gap-1 font-bold text-amber-800 dark:text-amber-300 mr-1">
                  <Lightbulb className="w-3.5 h-3.5 inline" strokeWidth={1.75} />
                  Giải thích:
                </span>
                {m.explanationVi}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
