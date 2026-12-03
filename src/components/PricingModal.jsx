import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  FileDown,
  Gem,
  Lock,
  LogIn,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  PLAN_CATALOG,
  formatVnd,
} from '../utils/planEntitlements';

export default function PricingModal({
  isOpen,
  onClose,
  userAccess,
  authUser,
  onStartTrial,
  onRequireLogin,
  initialHighlight = 'pro',
  reasonMessage = '',
}) {
  const [billingCycle, setBillingCycle] = useState('yearly'); // 'monthly' | 'yearly'
  const [trialLoading, setTrialLoading] = useState(false);
  const [selectedUpgradePlan, setSelectedUpgradePlan] = useState(null); // 'pro' | 'premium' | null
  const [copiedField, setCopiedField] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    setSelectedUpgradePlan(null);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isYearly = billingCycle === 'yearly';
  const proPrice = isYearly ? PLAN_CATALOG.pro.yearlyPrice : PLAN_CATALOG.pro.monthlyPrice;
  const premiumPrice = isYearly
    ? PLAN_CATALOG.premium.yearlyPrice
    : PLAN_CATALOG.premium.monthlyPrice;

  const handleActivateTrialClick = async () => {
    if (!authUser) {
      onClose?.();
      onRequireLogin?.();
      return;
    }
    if (!userAccess?.canStartTrial || trialLoading) return;
    setTrialLoading(true);
    try {
      await onStartTrial?.();
    } finally {
      setTrialLoading(false);
    }
  };

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(key);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const currentPlan = userAccess?.effectivePlan || 'free';
  const upgradeTargetSpec =
    selectedUpgradePlan === 'premium' ? PLAN_CATALOG.premium : PLAN_CATALOG.pro;
  const upgradeTargetPrice =
    selectedUpgradePlan === 'premium' ? premiumPrice : proPrice;
  const upgradeNote = `Nang cap Thamie Study ${selectedUpgradePlan === 'premium' ? 'Premium' : 'Pro'} (${isYearly ? '1 nam' : '1 thang'} - ${formatVnd(upgradeTargetPrice)}) | Email: ${authUser?.email || 'Chua dang nhap'}`;

  return (
    <div
      className="fixed inset-0 z-[10010] flex items-center justify-center bg-slate-900/45 dark:bg-black/70 backdrop-blur-md p-2.5 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Bảng giá gói học Thamie Study"
    >
      <div className="relative w-full max-w-5xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-[24px] bg-white/95 md:bg-white/92 dark:bg-slate-900/95 backdrop-blur-sm md:backdrop-blur-2xl border border-slate-200/80 dark:border-white/15 shadow-2xl">
        {/* Top brand rose-gold accent line */}
        <div className="h-1 w-full bg-gradient-to-r from-[#D48A94] via-[#E5A97C] to-[#9B8AD8]" />

        <div className="p-4 sm:p-6 md:p-7">
          {/* Header row */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-100/90 dark:bg-rose-500/15 border border-rose-300/70 dark:border-rose-400/35 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 mb-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Gói học Thamie Study</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Chọn gói học phù hợp nhịp độ của bạn
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                Học ngoại ngữ thông minh cùng Trợ lý Mavis AI — nâng cấp linh hoạt bất cứ lúc nào.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-white transition-colors"
              aria-label="Đóng bảng giá"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Optional contextual reason banner */}
          {reasonMessage && (
            <div className="mt-4 rounded-2xl border border-amber-300/70 dark:border-amber-400/30 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <Zap className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
              <span className="leading-relaxed">{reasonMessage}</span>
            </div>
          )}

          {/* Active Trial or Soft-Lock status strip */}
          {userAccess?.isTrialActive && (
            <div className="mt-4 rounded-2xl border border-sky-300/60 dark:border-sky-400/30 bg-sky-50/85 dark:bg-sky-950/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-sky-900 dark:text-sky-200 font-semibold">
                <Clock className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" />
                <span>{userAccess.trialBadgeText}</span>
                <span className="font-normal text-sky-700/90 dark:text-sky-300/85">
                  · Đã dùng {userAccess.trial?.booksUsed || 0}/1 sách mẫu (tối đa 20 trang, 3 ngày mẫu)
                </span>
              </div>
            </div>
          )}

          {userAccess?.isRoadmapSoftLocked && (
            <div className="mt-4 rounded-2xl border border-rose-300/60 dark:border-rose-400/30 bg-rose-50/85 dark:bg-rose-950/35 px-3.5 py-2.5 flex items-start gap-2 text-xs sm:text-sm text-rose-900 dark:text-rose-200">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
              <span>
                Gói Dùng thử 24h đã hết hạn. Bạn vẫn có thể xem lại lộ trình & bài tập đã tạo; hãy nâng cấp Pro hoặc Premium để tạo lộ trình mới và mở khóa các ngày tiếp theo.
              </span>
            </div>
          )}

          {/* Billing cycle toggle */}
          <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex self-start sm:self-auto items-center p-1 rounded-2xl bg-slate-100/90 dark:bg-white/10 border border-slate-200/80 dark:border-white/10">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  !isYearly
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Theo tháng
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  isYearly
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>Theo năm</span>
                <span className="rounded-full bg-gradient-to-r from-[#D47A8A] to-[#E59E6D] px-2 py-0.5 text-[10px] font-extrabold text-white">
                  Tiết kiệm ~30%
                </span>
              </button>
            </div>

            {(!authUser || userAccess?.canStartTrial) && (
              <button
                type="button"
                onClick={handleActivateTrialClick}
                disabled={trialLoading}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-105 text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-md transition-all disabled:opacity-60"
              >
                {authUser ? <Sparkles className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                <span>
                  {trialLoading
                    ? 'Đang kích hoạt 24h...'
                    : authUser
                      ? 'Dùng thử Pro miễn phí 24h'
                      : 'Đăng nhập Google để dùng thử Pro 24h'}
                </span>
              </button>
            )}
          </div>

          {/* 3-Column Pricing Grid (1 col on mobile 375px, 3 cols on md+) */}
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
            {/* FREE PLAN */}
            <div className="relative flex flex-col rounded-[22px] border border-slate-200 dark:border-white/12 bg-slate-50/90 dark:bg-slate-800/75 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Free</h3>
                {currentPlan === 'free' && (
                  <span className="rounded-full bg-slate-200/80 dark:bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-slate-800 dark:text-white">
                    Hiện tại
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Làm quen và luyện tập cơ bản mỗi ngày.
              </p>

              <div className="mt-4 pb-4 border-b border-slate-200/80 dark:border-white/10">
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">0đ</span>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    / mãi mãi
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                  Tặng 1 lần dùng thử Pro 24h miễn phí
                </p>
              </div>

              <ul className="mt-4 space-y-2.5 text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 flex-1">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Làm bài nhanh AI:</strong> tối đa 3 lượt/ngày
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Tủ tài liệu &amp; Sổ tay lỗi sai không giới hạn</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Từ vựng Flashcard (tự thêm) &amp; Không gian Tự học</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>1 lần dùng thử Pro 24h (1 sách mẫu ≤ 20 trang, 3 ngày)</span>
                </li>
              </ul>

              <div className="mt-5">
                {!authUser ? (
                  <button
                    type="button"
                    onClick={handleActivateTrialClick}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-white/20 bg-white/90 dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/15 text-xs sm:text-sm font-bold text-slate-900 dark:text-white transition-colors"
                  >
                    Đăng nhập để dùng thử 24h
                  </button>
                ) : userAccess?.canStartTrial ? (
                  <button
                    type="button"
                    onClick={handleActivateTrialClick}
                    disabled={trialLoading}
                    className="w-full py-2.5 px-4 rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/45 hover:bg-amber-100/80 dark:hover:bg-amber-900/50 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200 transition-colors"
                  >
                    {trialLoading ? 'Đang mở Trial 24h...' : 'Dùng thử Pro miễn phí 24h'}
                  </button>
                ) : (
                  <div className="w-full py-2.5 px-4 rounded-xl bg-slate-200/70 dark:bg-white/5 text-center text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {currentPlan === 'free' ? 'Gói đang sử dụng' : 'Gói cơ bản'}
                  </div>
                )}
              </div>
            </div>

            {/* PRO PLAN — MOST POPULAR */}
            <div
              className={`relative flex flex-col rounded-[22px] border-2 p-5 shadow-lg transition-transform ${
                initialHighlight === 'pro'
                  ? 'border-[#D98292] dark:border-[#E598A8] bg-gradient-to-b from-[#FFF7F9]/95 via-white/95 to-[#FFF9F2]/95 dark:from-[#261F33]/95 dark:via-[#1E2236]/95 dark:to-[#1B2033]/95'
                  : 'border-[#D98292]/75 dark:border-[#E598A8]/70 bg-white/90 dark:bg-slate-800/85'
              }`}
            >
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#D47A8A] to-[#E59E6D] px-3 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                Phổ biến nhất
              </div>

              <div className="flex items-center justify-between gap-2 mt-1">
                <div className="flex items-center gap-1.5">
                  <Crown className="w-5 h-5 text-amber-500 dark:text-amber-300 shrink-0" />
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Pro</h3>
                </div>
                {currentPlan === 'pro' && (
                  <span className="rounded-full bg-amber-100/90 dark:bg-amber-500/20 border border-amber-400/50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    Đang dùng
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Lộ trình sách bài bản &amp; kỷ luật mỗi ngày.
              </p>

              <div className="mt-4 pb-4 border-b border-slate-200/80 dark:border-white/10">
                <div className="flex items-baseline gap-1 flex-wrap">
                  <span className="text-2xl lg:text-3xl font-black text-slate-900 dark:text-white">
                    {formatVnd(proPrice)}
                  </span>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    /{isYearly ? 'năm' : 'tháng'}
                  </span>
                </div>
                <p className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold mt-1">
                  {isYearly
                    ? 'Chỉ ~41.600đ/tháng · Tiết kiệm 329.000đ/năm'
                    : 'Hoặc 499.000đ/năm (Tiết kiệm ~30%)'}
                </p>
              </div>

              <ul className="mt-4 space-y-2.5 text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 flex-1">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                  <span>
                    <strong>Làm bài AI Fair Use:</strong> 30 lượt/ngày
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                  <span>
                    <strong>Lộ trình sách toàn tập:</strong> tối đa 12 cuốn/tháng
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                  <span>
                    Mở full <strong>Chế độ Kỷ luật</strong> (Strict Focus)
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                  <span>
                    <strong>Từ vựng AI 3 ngôn ngữ</strong> (Anh · Trung · Pháp)
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
                  <span>Đồng bộ mượt mà tối đa 2 thiết bị</span>
                </li>
              </ul>

              <div className="mt-5 space-y-2">
                {currentPlan === 'pro' ? (
                  <div className="w-full py-2.5 px-4 rounded-xl bg-amber-100/90 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-400/35 text-center text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200">
                    Đang sử dụng gói Pro
                  </div>
                ) : currentPlan === 'premium' ? (
                  <div className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-white/5 text-center text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Đã bao gồm trong Premium
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedUpgradePlan('pro')}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D47A8A] to-[#E59E6D] hover:brightness-105 text-white text-xs sm:text-sm font-extrabold shadow-md transition-all"
                  >
                    Nâng cấp Pro · {formatVnd(proPrice)}
                  </button>
                )}
              </div>
            </div>

            {/* PREMIUM PLAN */}
            <div
              className={`relative flex flex-col rounded-[22px] border p-5 shadow-md ${
                initialHighlight === 'premium'
                  ? 'border-2 border-violet-400 dark:border-violet-400/80 bg-gradient-to-b from-violet-50/90 via-white/95 to-rose-50/85 dark:from-[#231D3A]/95 dark:via-[#1C1F34]/95 dark:to-[#191D30]/95'
                  : 'border-violet-300/65 dark:border-violet-400/35 bg-gradient-to-b from-violet-50/60 via-white/90 to-white/85 dark:from-[#201C36]/90 dark:via-[#1A1E31]/90 dark:to-[#181C2E]/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Gem className="w-5 h-5 text-violet-600 dark:text-violet-300 shrink-0" />
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Premium</h3>
                </div>
                {currentPlan === 'premium' && (
                  <span className="rounded-full bg-violet-100 dark:bg-violet-500/20 border border-violet-300 dark:border-violet-400/40 px-2.5 py-0.5 text-[11px] font-bold text-violet-800 dark:text-violet-200">
                    Đang dùng
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Trải nghiệm không giới hạn &amp; Model AI cao cấp nhất.
              </p>

              <div className="mt-4 pb-4 border-b border-slate-200/80 dark:border-white/10">
                <div className="flex items-baseline gap-1 flex-wrap">
                  <span className="text-2xl lg:text-3xl font-black text-slate-900 dark:text-white">
                    {formatVnd(premiumPrice)}
                  </span>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    /{isYearly ? 'năm' : 'tháng'}
                  </span>
                </div>
                <p className="text-[11px] text-violet-700 dark:text-violet-300 font-semibold mt-1">
                  {isYearly
                    ? 'Chỉ ~107.500đ/tháng · Tiết kiệm 738.000đ/năm'
                    : 'Hoặc 1.290.000đ/năm (Tiết kiệm ~30%)'}
                </p>
              </div>

              <ul className="mt-4 space-y-2.5 text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 flex-1">
                <li className="flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-300 shrink-0 mt-0.5" />
                  <span>
                    <strong>Không giới hạn</strong> lượt AI &amp; lộ trình sách
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-violet-600 dark:text-violet-300 shrink-0 mt-0.5" />
                  <span>
                    Ưu tiên <strong>Model AI mạnh hơn</strong> cho giải thích chuyên sâu &amp; OCR sách scan
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <FileDown className="w-4 h-4 text-violet-600 dark:text-violet-300 shrink-0 mt-0.5" />
                  <span>
                    <strong>Xuất đề thi &amp; Từ vựng ra PDF</strong> trình bày đẹp
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-violet-600 dark:text-violet-300 shrink-0 mt-0.5" />
                  <span>Đồng bộ linh hoạt trên 3–4 thiết bị</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-violet-600 dark:text-violet-300 shrink-0 mt-0.5" />
                  <span>Đầy đủ toàn bộ quyền lợi gói Pro</span>
                </li>
              </ul>

              <div className="mt-5">
                {currentPlan === 'premium' ? (
                  <div className="w-full py-2.5 px-4 rounded-xl bg-violet-100/90 dark:bg-violet-500/20 border border-violet-300 dark:border-violet-400/40 text-center text-xs sm:text-sm font-bold text-violet-800 dark:text-violet-200">
                    Đang sử dụng Premium · Không giới hạn
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedUpgradePlan('premium')}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white text-xs sm:text-sm font-extrabold shadow-md transition-all"
                  >
                    Nâng cấp Premium · {formatVnd(premiumPrice)}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Inline Upgrade Activation Panel when user selects Pro or Premium */}
          {selectedUpgradePlan && (
            <div className="mt-5 rounded-2xl border border-[#D98292]/45 dark:border-violet-400/35 bg-gradient-to-r from-[#FFF7F9]/95 to-[#F6F3FF]/95 dark:from-[#231F36]/95 dark:to-[#1E243B]/95 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    Kích hoạt gói {upgradeTargetSpec.name} ({isYearly ? 'Theo năm' : 'Theo tháng'} — {formatVnd(upgradeTargetPrice)})
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUpgradePlan(null)}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Ẩn hướng dẫn
                </button>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                Gửi email tài khoản đăng nhập của bạn tới quản trị viên Thamie Study để kích hoạt ngay gói{' '}
                <strong className="text-slate-900 dark:text-white">{upgradeTargetSpec.name}</strong> (áp dụng tức thì sau khi xác nhận):
              </p>

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider font-bold text-slate-600 dark:text-slate-300">
                      Email quản trị kích hoạt
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {ADMIN_EMAIL}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(ADMIN_EMAIL, 'email')}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/20 px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-white"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedField === 'email' ? 'Đã chép' : 'Chép'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-white/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider font-bold text-slate-600 dark:text-slate-300">
                      Nội dung đăng ký sẵn
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {upgradeNote}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(upgradeNote, 'note')}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/20 px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-white"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedField === 'note' ? 'Đã chép' : 'Chép'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
