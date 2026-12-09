import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Share2,
  Sparkles,
  BookOpen,
  Music2,
  Loader2,
  Star,
  ShieldCheck,
  Tag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const ROADMAP_TAG_SUGGESTIONS = ['IELTS', 'VSTEP', 'TOEIC', 'HSK', 'Reading', 'Listening', 'Ngữ pháp', 'Từ vựng'];
const SONG_TAG_SUGGESTIONS = ['Pop', 'Lo-fi', 'Piano', 'Tiếng Anh', 'Nhạc tập trung', 'Chill', 'Không lời', 'Động lực'];

function parseVocabLines(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 40)
    .map((line) => {
      const parts = line.split(/\s*[-–:|]\s*/);
      return {
        word: (parts[0] || '').trim(),
        meaning: (parts.slice(1).join(' - ') || '').trim(),
        phonetic: '',
      };
    })
    .filter((v) => v.word);
}

function parseFillBlankLines(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 25)
    .map((line) => {
      // Support format: "Sentence with ___ here => answer" or "Sentence with [word] here"
      const arrow = line.split(/\s*(?:=>|=)\s*/);
      if (arrow.length >= 2) {
        return { sentence: arrow[0].trim(), answer: arrow[1].trim(), hint: '' };
      }
      const bracketMatch = line.match(/\[([^\]]+)\]/);
      if (bracketMatch) {
        return {
          sentence: line.replace(/\[([^\]]+)\]/, '_____'),
          answer: bracketMatch[1].trim(),
          hint: '',
        };
      }
      return null;
    })
    .filter(Boolean);
}

export default function ShareCommunityModal({
  open,
  type = 'roadmap', // 'roadmap' | 'song'
  initialTitle = '',
  initialDescription = '',
  initialTags = [],
  initialIsDefaultTemplate = false,
  initialSongMeta = null, // { lyrics, translation, vocab, fillBlanks, externalUrl, artist }
  isUpdating = false,
  isAdminUser = false,
  submitting = false,
  progressMessage = '',
  onClose,
  onSubmit,
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [isDefaultTemplate, setIsDefaultTemplate] = useState(false);

  // Song study enrichments (optional, strictly text/links — never MP3 upload)
  const [showSongExtras, setShowSongExtras] = useState(false);
  const [lyrics, setLyrics] = useState('');
  const [translation, setTranslation] = useState('');
  const [vocabText, setVocabText] = useState('');
  const [fillBlankText, setFillBlankText] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(initialTitle || '');
    setDescription(initialDescription || '');
    setTags(Array.isArray(initialTags) ? initialTags.slice(0, 6) : []);
    setCustomTagInput('');
    setIsDefaultTemplate(Boolean(initialIsDefaultTemplate && isAdminUser && type === 'roadmap'));

    if (type === 'song' && initialSongMeta) {
      const hasExtras = Boolean(
        initialSongMeta.lyrics ||
          initialSongMeta.translation ||
          (initialSongMeta.vocab || []).length > 0 ||
          (initialSongMeta.fillBlanks || []).length > 0
      );
      setShowSongExtras(hasExtras);
      setLyrics(initialSongMeta.lyrics || '');
      setTranslation(initialSongMeta.translation || '');
      setVocabText(
        (initialSongMeta.vocab || [])
          .map((v) => `${v.word}${v.meaning ? ` - ${v.meaning}` : ''}`)
          .join('\n')
      );
      setFillBlankText(
        (initialSongMeta.fillBlanks || [])
          .map((q) => `${q.sentence} => ${q.answer}`)
          .join('\n')
      );
    } else {
      setShowSongExtras(false);
      setLyrics('');
      setTranslation('');
      setVocabText('');
      setFillBlankText('');
    }
  }, [
    open,
    type,
    initialTitle,
    initialDescription,
    initialTags,
    initialIsDefaultTemplate,
    initialSongMeta,
    isAdminUser,
  ]);

  if (!open || typeof document === 'undefined') return null;

  const suggestions = type === 'song' ? SONG_TAG_SUGGESTIONS : ROADMAP_TAG_SUGGESTIONS;

  const toggleTag = (tagLabel) => {
    setTags((prev) => {
      if (prev.includes(tagLabel)) return prev.filter((t) => t !== tagLabel);
      if (prev.length >= 6) return prev;
      return [...prev, tagLabel];
    });
  };

  const handleAddCustomTag = () => {
    const clean = customTagInput.trim().slice(0, 24);
    if (!clean) return;
    setTags((prev) => (prev.includes(clean) || prev.length >= 6 ? prev : [...prev, clean]));
    setCustomTagInput('');
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    onSubmit?.({
      title: title.trim(),
      description: description.trim(),
      tags,
      isDefaultTemplate: Boolean(isAdminUser && type === 'roadmap' && isDefaultTemplate),
      songExtras:
        type === 'song'
          ? {
              lyrics: lyrics.trim(),
              translation: translation.trim(),
              vocab: parseVocabLines(vocabText),
              fillBlanks: parseFillBlankLines(fillBlankText),
            }
          : null,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9993] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#FADADD] dark:border-rose-400/35 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/70 bg-gradient-to-r from-[#FFF5F7] via-[#FFFDF5] to-[#FFF8E3] dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#E07A8B] to-[#F4B860] text-white flex items-center justify-center shadow-sm shrink-0">
              {type === 'song' ? <Music2 className="w-5 h-5" /> : <BookOpen className="w-5 h-5" />}
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                {type === 'song'
                  ? 'Chia sẻ bài hát lên Cộng đồng'
                  : isUpdating
                    ? 'Cập nhật lộ trình trên Cộng đồng'
                    : 'Chia sẻ lộ trình lên Cộng đồng'}
              </h3>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {type === 'song'
                  ? 'Chia sẻ link YouTube & ghi chú học qua bài hát cho cộng đồng Thamie.'
                  : 'Mọi người có thể xem trước và lưu bản độc lập về học ngay từ 0%.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shrink-0 disabled:opacity-50"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Privacy & Size Sanitization Notice */}
          <div className="rounded-2xl px-3.5 py-2.5 bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-400/30 flex items-start gap-2 text-xs text-emerald-900 dark:text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span className="font-semibold leading-relaxed">
              {type === 'song'
                ? 'Chỉ chia sẻ tiêu đề, link YouTube/link ngoài, lời bài hát & từ vựng (tuyệt đối không tải file MP3 nặng lên máy chủ).'
                : 'Hệ thống tự động xóa sạch tiến độ cá nhân, điểm số, đáp án đã chọn & ảnh PDF nặng trước khi đăng để mọi người bắt đầu từ 0%.'}
            </span>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              Tiêu đề hiển thị *
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'song'
                  ? 'VD: Lofi Piano Tập Trung Học IELTS...'
                  : 'VD: Lộ trình Cambridge IELTS 18 (30 ngày)...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B]"
            />
          </div>

          {/* Short Description */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              Mô tả ngắn (giúp mọi người hiểu nội dung)
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                type === 'song'
                  ? 'VD: Nhạc nhẹ giúp tập trung cao độ khi làm bài Reading, kèm từ vựng hay...'
                  : 'VD: Lộ trình bám sát sách gốc, mỗi buổi 1-2 trang phù hợp người bận rộn...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B] resize-none"
            />
          </div>

          {/* Tags */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5 inline-flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-[#E07A8B]" />
              Thẻ phân loại (tối đa 6 thẻ)
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {suggestions.map((sg) => {
                const active = tags.includes(sg);
                return (
                  <button
                    key={sg}
                    type="button"
                    onClick={() => toggleTag(sg)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-all ${
                      active
                        ? 'bg-[#5C4033] dark:bg-rose-500 text-white border-transparent shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#E07A8B]'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {sg}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomTag();
                  }
                }}
                placeholder="Thêm thẻ khác (VD: B1, Band 7.0)..."
                className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B]"
              />
              <button
                type="button"
                onClick={handleAddCustomTag}
                className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700"
              >
                Thêm thẻ
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {tags.map((tg) => (
                  <span
                    key={tg}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-[#FCE8EA] dark:bg-rose-500/20 text-[#5C4033] dark:text-rose-200"
                  >
                    #{tg}
                    <button
                      type="button"
                      onClick={() => toggleTag(tg)}
                      className="hover:text-rose-600"
                      aria-label={`Xóa thẻ ${tg}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Optional Song Study Fields (Lyrics, Translation, Vocab, Fill-in-the-blank) */}
          {type === 'song' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSongExtras((prev) => !prev)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Đính kèm Lời bài hát, Bản dịch, Từ vựng &amp; Điền từ (tùy chọn)
                </span>
                {showSongExtras ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showSongExtras && (
                <div className="p-3.5 pt-1 space-y-3 border-t border-slate-200/70 dark:border-slate-700/70">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Lời bài hát (Lyrics)
                    </label>
                    <textarea
                      rows={3}
                      value={lyrics}
                      onChange={(e) => setLyrics(e.target.value)}
                      placeholder="Dán lời bài hát tiếng Anh / Pháp / Trung..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Bản dịch tiếng Việt
                    </label>
                    <textarea
                      rows={2}
                      value={translation}
                      onChange={(e) => setTranslation(e.target.value)}
                      placeholder="Dán bản dịch nghĩa tương ứng..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Từ vựng hay (mỗi dòng: <code>từ - nghĩa tiếng Việt</code>)
                    </label>
                    <textarea
                      rows={2}
                      value={vocabText}
                      onChange={(e) => setVocabText(e.target.value)}
                      placeholder={'resilience - sự kiên cường\nserendipity - sự tình cờ may mắn'}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Bài tập điền từ (mỗi dòng: <code>Câu có [đáp án]</code> hoặc <code>Câu ___ =&gt; đáp án</code>)
                    </label>
                    <textarea
                      rows={2}
                      value={fillBlankText}
                      onChange={(e) => setFillBlankText(e.target.value)}
                      placeholder={'Keep [moving] forward even when it rains'}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Admin-only toggle: "Đặt làm Lộ trình mẫu mặc định" */}
          {isAdminUser && type === 'roadmap' && (
            <label className="flex items-start gap-3 p-3.5 rounded-2xl border-2 border-amber-300/90 dark:border-amber-400/40 bg-amber-50/90 dark:bg-amber-950/35 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isDefaultTemplate}
                onChange={(e) => setIsDefaultTemplate(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-amber-600 rounded shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-500 shrink-0" />
                  Đặt làm Lộ trình mẫu mặc định (Quản trị viên)
                </div>
                <p className="text-[11px] font-semibold text-amber-800/90 dark:text-amber-200/80 mt-0.5 leading-relaxed">
                  Tự động gắn nhãn <strong>⭐ Mẫu chính chủ</strong> và tự động nhân bản vào tab Lộ trình của mọi tài khoản mới &amp; khách (bắt đầu từ 0%).
                </p>
              </div>
            </label>
          )}

          {/* Progress bar message */}
          {submitting && progressMessage && (
            <div className="rounded-xl px-3.5 py-2.5 bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-400/30 flex items-center gap-2 text-xs font-bold text-violet-800 dark:text-violet-200">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{progressMessage}</span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold border border-slate-200 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="btn-pink px-5 py-2.5 text-xs sm:text-sm disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang đăng...</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>
                    {isUpdating ? 'Cập nhật lên Cộng đồng' : 'Đăng lên Cộng đồng'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
