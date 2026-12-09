import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  MessageSquarePlus,
  Send,
  Mail,
  Loader2,
  CheckCircle2,
  Lightbulb,
  Bug,
  BookOpen,
} from 'lucide-react';
import { ADMIN_EMAIL, submitUserFeedback } from '../services/userDataService';

const FEEDBACK_CATEGORIES = [
  { id: 'feature', label: '💡 Góp ý tính năng', shortLabel: 'Góp ý tính năng', icon: Lightbulb },
  { id: 'bug', label: '🐞 Báo lỗi web', shortLabel: 'Báo lỗi web', icon: Bug },
  {
    id: 'content',
    label: '📚 Đề xuất tài liệu / bài hát',
    shortLabel: 'Đề xuất tài liệu / bài hát',
    icon: BookOpen,
  },
];

export default function FeedbackModal({
  open,
  currentTab = 'upload',
  defaultEmail = '',
  contactEmailTarget = ADMIN_EMAIL,
  authUserId = '',
  authUserName = '',
  onClose,
  onSubmitted,
  onNotify,
}) {
  const [category, setCategory] = useState('feature');
  const [message, setMessage] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCategory('feature');
    setMessage('');
    setSenderEmail(defaultEmail || '');
    setSubmitting(false);
    setSubmittedOk(false);
  }, [open, defaultEmail]);

  if (!open || typeof document === 'undefined') return null;

  const targetMail = String(contactEmailTarget || ADMIN_EMAIL).trim() || ADMIN_EMAIL;
  const activeCat =
    FEEDBACK_CATEGORIES.find((c) => c.id === category) || FEEDBACK_CATEGORIES[0];
  const uaShort =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? navigator.userAgent.slice(0, 120)
      : 'Web';

  const mailtoHref = (() => {
    const subject = `[Thamie Study] ${activeCat.shortLabel}`;
    const bodyLines = [
      message.trim() || '(Nhập nội dung góp ý hoặc mô tả lỗi của bạn tại đây...)',
      '',
      '--- Thông tin ngữ cảnh ---',
      `Trang hiện tại: ${currentTab}`,
      senderEmail.trim() ? `Email liên hệ: ${senderEmail.trim()}` : '',
      `Thiết bị: ${uaShort}`,
    ].filter(Boolean);
    return `mailto:${encodeURIComponent(targetMail)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || submitting) return;
    if (trimmed.length > 2000) {
      onNotify?.('Nội dung tối đa 2000 ký tự nhé!', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await submitUserFeedback({
        category,
        message: trimmed,
        contactEmail: senderEmail.trim(),
        currentTab,
        userUid: authUserId,
        userName: authUserName,
      });
      setSubmittedOk(true);
      onSubmitted?.(saved);
      onNotify?.(
        'Cảm ơn bạn đã gửi góp ý cho Thamie Study! Quản trị viên sẽ xem và phản hồi sớm nhất 💌',
        'success'
      );
      window.setTimeout(() => {
        onClose?.();
      }, 1100);
    } catch (err) {
      onNotify?.(err?.message || 'Không thể gửi góp ý lúc này.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9994] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#FADADD] dark:border-rose-400/35 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/70 bg-gradient-to-r from-[#FFF5F7] via-[#FFFDF5] to-[#FFF8E3] dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#E07A8B] to-[#F4B860] text-white flex items-center justify-center shadow-sm shrink-0">
              <MessageSquarePlus className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                Góp ý / Báo lỗi Thamie Study
              </h3>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Mọi góp ý của bạn giúp Thamie Study ngày càng mượt mà hơn ✨
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {submittedOk ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="font-display text-lg font-black text-slate-900 dark:text-white">
              Đã tiếp nhận góp ý của bạn!
            </h4>
            <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
              Cảm ơn bạn rất nhiều. Admin sẽ kiểm tra và xử lý sớm nhất có thể!
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Category Selector */}
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-2">
                Bạn muốn gửi nội dung nào?
              </label>
              <div className="flex flex-wrap gap-2">
                {FEEDBACK_CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`px-3 py-2 rounded-2xl text-xs font-extrabold border-2 transition-all ${
                        active
                          ? 'bg-[#5C4033] dark:bg-rose-500 text-white border-transparent shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#E07A8B]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Message Textarea */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  Nội dung chi tiết *
                </label>
                <span
                  className={`text-[11px] font-bold ${
                    message.length > 1800
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {message.length}/2000
                </span>
              </div>
              <textarea
                rows={4}
                required
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  category === 'bug'
                    ? 'Mô tả thao tác bạn vừa làm và lỗi gặp phải (trên điện thoại/máy tính)...'
                    : category === 'content'
                      ? 'Nhập tên sách IELTS/VSTEP hoặc bài hát bạn muốn Thamie bổ sung...'
                      : 'Chia sẻ ý tưởng tính năng giúp bạn học hiệu quả hơn...'
                }
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B] resize-y"
              />
            </div>

            {/* Optional Contact Email */}
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                Email liên hệ (không bắt buộc — để Admin phản hồi khi xử lý xong)
              </label>
              <input
                type="email"
                maxLength={140}
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="emailcuaban@gmail.com (có thể để trống)"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B]"
              />
            </div>

            {/* Subtle auto-context note */}
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Ngữ cảnh tự động đính kèm: Tab <code className="font-bold">{currentTab}</code> · Trình duyệt hiện tại.
            </p>

            {/* Primary CTA + Secondary Mailto Link */}
            <div className="space-y-2.5 pt-1">
              <button
                type="submit"
                disabled={submitting || !message.trim()}
                className="btn-pink w-full py-3 text-sm justify-center disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang gửi góp ý...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Gửi góp ý ngay</span>
                  </>
                )}
              </button>

              <div className="text-center">
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#BE5064] dark:hover:text-rose-300 transition-colors underline underline-offset-2"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Hoặc gửi trực tiếp qua Email ({targetMail})</span>
                </a>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
