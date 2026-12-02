import React from 'react';
import { Lock, Sparkles, Map, Shield, BookOpenCheck, LogIn, Mail } from 'lucide-react';
import MavisMascot from './MavisMascot';
import { ADMIN_EMAIL } from '../services/userDataService';
import { useLanguage } from '../context/LanguageContext';

export default function ProFeatureGate({
  featureName,
  featureDescription,
  compact = false,
  isSignedIn = false,
  userEmail = '',
  onOpenAuth,
  onGoToFreeStudy,
}) {
  const { t } = useLanguage();
  const resolvedFeature = featureName || t('proGate.roadmapFeature');
  const resolvedDesc = featureDescription || t('proGate.roadmapDesc');

  if (compact) {
    return (
      <div className="rounded-2xl border-2 border-[#F2D57E] bg-gradient-to-br from-[#FFFDF5] via-[#FFF8E3] to-[#FCE8EA]/65 p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#FFF3CC] border-2 border-[#F2D57E] flex items-center justify-center shrink-0 text-[#8F6500]">
            <Lock className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFE28A] text-[#5C4033] text-[10px] font-black mb-1">
              <Sparkles className="w-3 h-3" />
              {t('proGate.badgeUpper')}
            </div>
            <h4 className="font-display font-bold text-sm sm:text-base text-[#5C4033] leading-snug">
              {t('proGate.headline')}
            </h4>
            <p className="text-xs font-semibold text-[#7D5D4E] mt-1 leading-relaxed">
              <strong>{resolvedFeature}</strong> — {resolvedDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-dashed border-[#E8D5B7] text-[11px]">
          <span className="font-bold text-[#7D5D4E] inline-flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-[#D97A87]" />
            {t('proGate.adminContact')}{' '}
            <span className="font-extrabold text-[#5C4033]">{ADMIN_EMAIL}</span>
          </span>
          {!isSignedIn && onOpenAuth ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="btn-pink px-3 py-1.5 text-xs"
            >
              <LogIn className="w-3.5 h-3.5" />
              {t('proGate.loginShortBtn')}
            </button>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-white border border-[#EFE2D2] font-extrabold text-[#7D5D4E]">
              {t('proGate.currentFree')}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-[calc(100%-24px)] sm:w-full max-w-2xl mx-auto sm:px-4 py-5 sm:py-10">
      <div className="card-pastel overflow-hidden">
        <div className="px-5 py-6 sm:px-8 sm:py-7 text-center">
          <div className="flex items-center justify-center gap-2.5 mb-4">
            <MavisMascot size={48} />
            <span className="w-12 h-12 rounded-2xl glass-inset flex items-center justify-center text-[#8F6500]">
              <Lock className="w-5 h-5" strokeWidth={1.75} />
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF3CC] text-[#8F6500] text-xs font-bold mb-3">
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
            {t('proGate.badge')}
          </span>

          <h1 className="font-display font-semibold text-lg sm:text-2xl text-[#5C4033] leading-snug max-w-xl mx-auto">
            {t('proGate.headline')}
          </h1>

          <p className="text-sm font-medium text-slate-500 mt-2.5 max-w-lg mx-auto leading-relaxed">
            {resolvedDesc}
          </p>
        </div>

        <div className="px-5 pb-6 sm:px-8 sm:pb-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl glass-inset p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FCE8EA]/70 flex items-center justify-center shrink-0 text-[#D97A87]">
                <Map className="w-4 h-4" strokeWidth={1.75} />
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

          <div className="rounded-2xl glass-inset p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#5C4033]">
                {isSignedIn
                  ? t('proGate.signedInFreeNote', { email: userEmail })
                  : t('proGate.guestNote')}
              </p>
              <p className="text-xs font-medium text-[#7D5D4E]">
                {t('proGate.contactFull', { admin: ADMIN_EMAIL })}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 pt-1">
            {!isSignedIn && onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="btn-primary-cta min-h-[48px] px-5 py-2.5 text-sm w-full sm:w-auto"
              >
                <LogIn className="w-4 h-4" strokeWidth={1.75} />
                {t('proGate.loginBtn')}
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
