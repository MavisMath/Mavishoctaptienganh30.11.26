import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Settings,
  Inbox,
  Save,
  Loader2,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Mail,
  RefreshCw,
  Megaphone,
  ExternalLink,
  Smartphone,
} from 'lucide-react';
import {
  saveEcosystemConfig,
  fetchAllFeedbacks,
  updateFeedbackStatus,
  deleteFeedbackItem,
} from '../services/userDataService';

const CATEGORY_META = {
  feature: { label: '💡 Góp ý tính năng', tone: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200' },
  bug: { label: '🐞 Báo lỗi web', tone: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200' },
  content: { label: '📚 Đề xuất tài liệu', tone: 'bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200' },
};

function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} · ${String(
    d.getDate()
  ).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export default function AdminEcosystemModal({
  open,
  ecosystemConfig,
  feedbacks = [],
  loadingFeedbacks = false,
  onRefreshFeedbacks,
  onEcosystemSaved,
  onFeedbacksChanged,
  onClose,
  onNotify,
}) {
  const [activeTab, setActiveTab] = useState('inbox'); // 'inbox' | 'settings'
  const [statusFilter, setStatusFilter] = useState('new'); // 'new' | 'resolved' | 'all'

  // Settings form state
  const [fbGroupUrl, setFbGroupUrl] = useState('');
  const [fbGroupName, setFbGroupName] = useState('');
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementActive, setAnnouncementActive] = useState(false);
  const [contactEmail, setContactEmail] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const [busyFeedbackId, setBusyFeedbackId] = useState(null);

  useEffect(() => {
    if (!open) return;
    setFbGroupUrl(ecosystemConfig?.fbGroupUrl || '');
    setFbGroupName(ecosystemConfig?.fbGroupName || 'Cộng đồng Học tập Thamie Study');
    setAnnouncementText(ecosystemConfig?.announcementText || '');
    setAnnouncementActive(Boolean(ecosystemConfig?.announcementActive));
    setContactEmail(ecosystemConfig?.contactEmail || 'thamgiaovien2k4@gmail.com');
  }, [open, ecosystemConfig]);

  const unreadCount = useMemo(
    () => feedbacks.filter((f) => f.status !== 'resolved').length,
    [feedbacks]
  );

  const filteredFeedbacks = useMemo(() => {
    if (statusFilter === 'new') return feedbacks.filter((f) => f.status !== 'resolved');
    if (statusFilter === 'resolved') return feedbacks.filter((f) => f.status === 'resolved');
    return feedbacks;
  }, [feedbacks, statusFilter]);

  if (!open || typeof document === 'undefined') return null;

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (savingConfig) return;
    setSavingConfig(true);
    try {
      const saved = await saveEcosystemConfig({
        fbGroupUrl: fbGroupUrl.trim(),
        fbGroupName: fbGroupName.trim(),
        announcementText: announcementText.trim(),
        announcementActive,
        contactEmail: contactEmail.trim(),
      });
      onEcosystemSaved?.(saved);
      onNotify?.('Đã lưu cấu hình Hệ sinh thái lên Firestore (hiệu lực ngay cho mọi người dùng)! ✨', 'success');
    } catch (err) {
      onNotify?.(err?.message || 'Không thể lưu cấu hình Hệ sinh thái.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleStatus = async (fb) => {
    if (busyFeedbackId === fb.id) return;
    setBusyFeedbackId(fb.id);
    const nextStatus = fb.status === 'resolved' ? 'new' : 'resolved';
    try {
      await updateFeedbackStatus(fb.id, nextStatus);
      const updated = feedbacks.map((item) =>
        item.id === fb.id ? { ...item, status: nextStatus } : item
      );
      onFeedbacksChanged?.(updated);
      onNotify?.(
        nextStatus === 'resolved' ? 'Đã đánh dấu góp ý này là Đã xử lý.' : 'Đã chuyển lại về Chưa đọc.',
        'info'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể cập nhật trạng thái góp ý.', 'error');
    } finally {
      setBusyFeedbackId(null);
    }
  };

  const handleDelete = async (fb) => {
    if (busyFeedbackId === fb.id) return;
    const ok = window.confirm('Xóa vĩnh viễn góp ý này khỏi hộp thư?');
    if (!ok) return;
    setBusyFeedbackId(fb.id);
    try {
      await deleteFeedbackItem(fb.id);
      onFeedbacksChanged?.(feedbacks.filter((item) => item.id !== fb.id));
      onNotify?.('Đã xóa góp ý khỏi hộp thư.', 'info');
    } catch (err) {
      onNotify?.(err?.message || 'Không thể xóa góp ý.', 'error');
    } finally {
      setBusyFeedbackId(null);
    }
  };

  const handleReloadInbox = async () => {
    if (onRefreshFeedbacks) {
      await onRefreshFeedbacks();
    } else {
      const fresh = await fetchAllFeedbacks();
      onFeedbacksChanged?.(fresh);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9994] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-2 border-violet-300 dark:border-violet-400/40 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/70 bg-gradient-to-r from-violet-50 via-rose-50/70 to-amber-50/70 dark:from-violet-950/60 dark:via-slate-900 dark:to-slate-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-rose-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <Settings className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                Quản lý Hệ sinh thái (Admin)
              </h3>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Điều khiển Group Facebook, Thông báo nóng &amp; Hộp thư Góp ý thời gian thực.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2 Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-2 bg-slate-50/60 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition-all ${
              activeTab === 'inbox'
                ? 'bg-[#5C4033] dark:bg-violet-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Inbox className="w-4 h-4" />
            <span>Hộp thư Góp ý</span>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition-all ${
              activeTab === 'settings'
                ? 'bg-[#5C4033] dark:bg-violet-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Megaphone className="w-4 h-4" />
            <span>Cài đặt nhanh</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'settings' ? (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    Tên Group Facebook
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={fbGroupName}
                    onChange={(e) => setFbGroupName(e.target.value)}
                    placeholder="Cộng đồng Học tập Thamie Study"
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    Email nhận góp ý trực tiếp
                  </label>
                  <input
                    type="email"
                    maxLength={120}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="thamgiaovien2k4@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                  Link Group Facebook (để trống = hiển thị &ldquo;Sắp ra mắt&rdquo;)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    maxLength={400}
                    value={fbGroupUrl}
                    onChange={(e) => setFbGroupUrl(e.target.value)}
                    placeholder="https://www.facebook.com/groups/..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                  />
                  {fbGroupUrl.trim() && (
                    <a
                      href={fbGroupUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200"
                      title="Mở thử link Group"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-2xl border-2 border-amber-200 dark:border-amber-400/35 bg-amber-50/70 dark:bg-amber-950/30 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                  <div>
                    <div className="text-xs sm:text-sm font-black text-amber-950 dark:text-amber-200">
                      📢 Bật thanh Thông báo nóng đầu tab Cộng đồng
                    </div>
                    <p className="text-[11px] font-medium text-amber-800/90 dark:text-amber-200/80">
                      Khi bật, mọi học viên mở tab Cộng đồng sẽ nhìn thấy thông báo này ngay lập tức.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={announcementActive}
                    onChange={(e) => setAnnouncementActive(e.target.checked)}
                    className="w-5 h-5 accent-amber-600 rounded shrink-0"
                  />
                </label>

                <textarea
                  rows={3}
                  maxLength={500}
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="VD: Thamie Study vừa ra mắt bộ Lộ trình mẫu Cambridge IELTS 18 miễn phí cho tất cả mọi người!"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-amber-200/90 dark:border-amber-400/30 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="btn-pink px-6 py-2.5 text-sm disabled:opacity-50"
                >
                  {savingConfig ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Lưu cấu hình lên Firestore</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3.5">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'new', label: `Chưa đọc (${unreadCount})` },
                    { id: 'resolved', label: `Đã xử lý (${feedbacks.length - unreadCount})` },
                    { id: 'all', label: `Tất cả (${feedbacks.length})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                        statusFilter === f.id
                          ? 'bg-violet-600 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={loadingFeedbacks}
                  onClick={handleReloadInbox}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingFeedbacks ? 'animate-spin' : ''}`} />
                  <span>Tải lại</span>
                </button>
              </div>

              {/* Feedback Cards */}
              {loadingFeedbacks && feedbacks.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-violet-500" />
                  <span className="text-xs font-bold">Đang tải hộp thư góp ý...</span>
                </div>
              ) : filteredFeedbacks.length === 0 ? (
                <div className="py-12 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  <p className="text-sm font-bold">
                    {statusFilter === 'new'
                      ? 'Tuyệt vời! Không còn góp ý chưa đọc nào 🎉'
                      : 'Chưa có góp ý nào trong mục này.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredFeedbacks.map((fb) => {
                    const cat = CATEGORY_META[fb.category] || CATEGORY_META.feature;
                    const isResolved = fb.status === 'resolved';
                    const isBusy = busyFeedbackId === fb.id;
                    const replyHref = fb.contactEmail
                      ? `mailto:${encodeURIComponent(
                          fb.contactEmail
                        )}?subject=${encodeURIComponent(
                          `[Thamie Study] Phản hồi góp ý của bạn`
                        )}&body=${encodeURIComponent(
                          `Chào ${fb.userName || 'bạn'},\n\nCảm ơn bạn đã gửi góp ý cho Thamie Study:\n"${fb.message.slice(
                            0,
                            300
                          )}"\n\nPhản hồi từ Thamie Study:\n`
                        )}`
                      : '';

                    return (
                      <div
                        key={fb.id}
                        className={`p-4 rounded-2xl border-2 space-y-2.5 transition-all ${
                          isResolved
                            ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/70 opacity-85'
                            : 'bg-white dark:bg-slate-800/90 border-rose-200 dark:border-rose-400/35 shadow-sm'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${cat.tone}`}>
                              {cat.label}
                            </span>
                            {!isResolved ? (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500 text-white">
                                Mới
                              </span>
                            ) : (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                Đã xử lý
                              </span>
                            )}
                            {fb.currentTab && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                Tab: {fb.currentTab}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {formatDateTime(fb.createdAt)}
                          </span>
                        </div>

                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                          {fb.message}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-300">
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-bold">
                              Người gửi: {fb.userName || 'Khách'}
                              {fb.contactEmail ? ` · ${fb.contactEmail}` : ' (không để lại email)'}
                            </div>
                            {fb.userAgent && (
                              <div className="inline-flex items-center gap-1 text-[10px] text-slate-400 truncate max-w-md">
                                <Smartphone className="w-3 h-3 shrink-0" />
                                <span className="truncate">{fb.userAgent}</span>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {replyHref && (
                              <a
                                href={replyHref}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-400/35"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                <span>Trả lời qua Email</span>
                              </a>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleStatus(fb)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition-colors ${
                                isResolved
                                  ? 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white border-transparent'
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isResolved ? (
                                <>
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Chưa đọc</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Đánh dấu đã xử lý</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(fb)}
                              className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-400/30"
                              title="Xóa góp ý"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
