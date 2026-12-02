import React, { useState } from 'react';
import {
  Lock,
  Sparkles,
  Map as MapIcon,
  Shield,
  BookOpenCheck,
  LogIn,
  Mail,
  Crown,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import { ADMIN_EMAIL } from '../utils/planEntitlements';
import { useLanguage } from '../context/LanguageContext';

export default function ProFeatureGate({
  featureName,
  featureDescription,
  compact = false,
  isSignedIn = false,
  userEmail = '',
  userAccess = null,
  onOpenAuth,
  onStartTrial,
  onOpenPricing,
  onGoToFreeStudy,
}) {
  const { t } = useLanguage();
  const [startingTrial, setStartingTrial] = useState(false);

  const safeAccess = userAccess && typeof userAccess === 'object' ? userAccess : {};
  const safeTrial = safeAccess?.trial && typeof safeAccess.trial === 'object' ? safeAccess.trial : {};
  const safeEmail = String(userEmail || '').trim();
  const resolvedFeature = featureName || t('proGate.roadmapFeature');
  const resolvedDesc = featureDescription || t('proGate.roadmapDesc');

  const trialAlreadyUsed = Boolean(safeTrial?.used || safeAccess?.isTrialExpired);
  const canStartTrial = isSignedIn
    ? Boolean(safeAccess?.canStartTrial ?? !trialAlreadyUsed)
    : false;
  const dailyAiCount = Number(safeAccess?.dailyAiCount) || 0;
  const dailyAiLimit = Number.isFinite(safeAccess?.dailyAiLimit) ? safeAccess.dailyAiLimit : 3;

  const handleTrialCta = async () => {
    if (!isSignedIn) {
      onOpenAuth?.();
      return;
    }
    if (!canStartTrial || startingTrial) return;
    setStartingTrial(true);
    try {
      await onStartTrial?.();
    } finally {
      setStartingTrial(false);
    }
  };

  if (compact) {
    return (
      <div className="rounded-2xl border-2 border-[#F2D57E] bg-gradient-to-br from-[#FFFDF5] via-[#FFF8E3] to-[#FCE8EA]/65 p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#FFF3CC] border-2 border-[#F2D57E] flex items-center justify-center shrink-0 text-[#8F6500]">
            <Lock className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 border border-[#E5D4C0] text-[#7D5D4E] text-[10px] font-extrabold">
                Gói hiện tại: Free
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFE28A] text-[#5C4033] text-[10px] font-black">
                <Sparkles className="w-3 h-3" />
                {t('proGate.badgeUpper')}
              </span>
            </div>
            <h4 className="font-display font-bold text-sm sm:text-base text-[#5C4033] leading-snug">
              {resolvedFeature}
            </h4>
            <p className="text-xs font-semibold text-[#7D5D4E] mt-1 leading-relaxed">
              {resolvedDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-dashed border-[#E8D5B7] text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            {(!isSignedIn || canStartTrial) && (
              <button
                type="button"
                disabled={startingTrial}
                onClick={handleTrialCta}
                className="btn-pink px-3 py-1.5 text-xs disabled:opacity-60"
              >
                {startingTrial ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : !isSignedIn ? (
                  <LogIn className="w-3.5 h-3.5" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {startingTrial ? 'Đang mở Trial 24h...' : 'Dùng thử Pro 24h'}
                </span>
              </button>
            )}
            {onOpenPricing && (
              <button
                type="button"
                onClick={() => onOpenPricing('pro')}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#E5D4C0] hover:bg-[#FFF8E3] text-xs font-extrabold text-[#5C4033] inline-flex items-center gap-1"
              >
                <Crown className="w-3.5 h-3.5 text-[#D9A526]" />
                <span>Nâng cấp Pro / Premium</span>
              </button>
            )}
          </div>

          <span className="font-bold text-[#7D5D4E] inline-flex items-center gap-1">
            <Mail className="w-3.5 h-3.5 text-[#D97A87]" />
            <span className="font-extrabold text-[#5C4033]">{ADMIN_EMAIL}</span>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-roadmap-free-gate="true"
      className="w-[calc(100%-24px)] sm:w-full max-w-2xl mx-auto sm:px-4 py-5 sm:py-10"
    >
      <div className="card-pastel overflow-hidden">
        <div className="px-5 py-6 sm:px-8 sm:py-7 text-center">
          <div className="flex items-center justify-center gap-2.5 mb-4">
            <MavisMascot size={48} />
            <span className="w-12 h-12 rounded-2xl glass-inset flex items-center justify-center text-[#8F6500]">
              <MapIcon className="w-5 h-5" strokeWidth={1.75} />
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-inset text-[#5C4033] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D5E]" strokeWidth={1.75} />
              {isSignedIn ? 'Gói hiện tại: Free' : 'Chế độ Khách · Gói Free'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF3CC] text-[#8F6500] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
              {t('proGate.badge')}
            </span>
          </div>

          <h1 className="font-display font-semibold text-lg sm:text-2xl text-[#5C4033] leading-snug max-w-xl mx-auto">
            {resolvedFeature}
          </h1>

          <p className="text-sm font-medium text-slate-500 mt-2.5 max-w-lg mx-auto leading-relaxed">
            {resolvedDesc}
          </p>
        </div>

        <div className="px-5 pb-6 sm:px-8 sm:pb-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl glass-inset p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FCE8EA]/70 flex items-center justify-center shrink-0 text-[#D97A87]">
                <MapIcon className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="font-bold text-sm text-[#5C4033]">
                  {t('proGate.cardRoadmapTitle')}
                </h3>
                <p className="text-xs font-medium text-[#7D5D4E] mt-0.5 leading-relaxed">
                  {t('proGate.cardRoadmapDesc')}
                </p>
              </div>
            </div>

            <div className="rounded-2xl glass-inset p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#EEFAF5] flex items-center justify-center shrink-0 text-[#265C46]">
                <Shield className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="font-bold text-sm text-[#5C4033]">
                  {t('proGate.cardFocusTitle')}
                </h3>
                <p className="text-xs font-medium text-[#7D5D4E] mt-0.5 leading-relaxed">
                  {t('proGate.cardFocusDesc')}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl glass-inset p-4 space-y-1.5">
            <p className="text-xs sm:text-sm font-bold text-[#5C4033] leading-relaxed">
              {!isSignedIn
                ? 'Bạn đang dùng Gói Free (chưa đăng nhập). Đăng nhập Google để nhận ngay 24h Dùng thử Pro miễn phí (1 lộ trình sách mẫu ≤ 20 trang, 3 ngày học) hoặc nâng cấp Pro/Premium!'
                : canStartTrial
                  ? `Tài khoản ${safeEmail || 'của bạn'} hiện đang ở Gói Free — bấm "Dùng thử Pro 24h" bên dưới để mở ngay 1 lộ trình sách mẫu (≤ 20 trang, 3 ngày học) & Chế độ Kỷ luật!`
                  : `Tài khoản ${safeEmail || 'của bạn'} hiện đang ở Gói Free (đã sử dụng lượt Dùng thử 24h). Nâng cấp lên Pro hoặc Premium để mở khóa toàn bộ tính năng Lộ trình sách!`}
            </p>
            <p className="text-xs font-medium text-[#7D5D4E]">
              Gói Free hôm nay: <strong>{dailyAiCount}/{dailyAiLimit} lượt làm bài AI</strong> · Hỗ trợ kích hoạt nhanh: <strong>{ADMIN_EMAIL}</strong>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 pt-1">
            {(!isSignedIn || canStartTrial) && (
              <button
                type="button"
                data-roadmap-trial-cta="true"
                disabled={startingTrial}
                onClick={handleTrialCta}
                className="btn-primary-cta min-h-[48px] px-5 py-2.5 text-sm w-full sm:w-auto disabled:opacity-60"
              >
                {startingTrial ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : !isSignedIn ? (
                  <LogIn className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <Sparkles className="w-4 h-4" strokeWidth={1.75} />
                )}
                <span>
                  {startingTrial ? 'Đang kích hoạt Trial 24h...' : 'Dùng thử Pro miễn phí 24h'}
                </span>
              </button>
            )}

            {onOpenPricing && (
              <button
                type="button"
                data-roadmap-pricing-cta="true"
                onClick={() => onOpenPricing('pro')}
                className="btn-pink min-h-[46px] px-5 py-2.5 text-sm w-full sm:w-auto"
              >
                <Crown className="w-4 h-4" strokeWidth={1.75} />
                <span>Nâng cấp Pro / Premium</span>
              </button>
            )}

            {onGoToFreeStudy && (
              <button
                type="button"
                onClick={onGoToFreeStudy}
                className="btn-cream min-h-[46px] px-5 py-2.5 text-sm w-full sm:w-auto"
              >
                <BookOpenCheck className="w-4 h-4" strokeWidth={1.75} />
                {t('proGate.backFreeBtn')}
              </button>
            )}
          </div>

          <p className="text-center text-xs font-medium text-[#8C6D5D]">
            {t('proGate.freeFooter')}
          </p>
        </div>
      </div>
    </div>
  );
}
