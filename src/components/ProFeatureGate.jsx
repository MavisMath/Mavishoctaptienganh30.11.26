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
    <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12">
      <div className="rounded-3xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-pastel overflow-hidden">
        <div className="px-6 py-7 sm:px-8 bg-gradient-to-r from-[#FCE8EA] via-[#FFFDF5] to-[#FFF3CC] border-b-2 border-[#EFE2D2] text-center">
          <div className="flex items-center justify-center gap-2 mb-3">
            <MavisMascot size={54} mood="happy" />
            <span className="w-11 h-11 rounded-2xl bg-[#FFF3CC] border-2 border-[#F2D57E] flex items-center justify-center text-[#8F6500] shadow-sm">
              <Lock className="w-5 h-5" />
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFE28A] text-[#5C4033] text-xs font-black border border-[#E5BC4B] mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            {t('proGate.badge')}
          </span>

          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#5C4033] leading-snug max-w-2xl mx-auto">
            {t('proGate.headline')}
          </h1>

          <p className="text-sm font-semibold text-[#7D5D4E] mt-2.5 max-w-xl mx-auto leading-relaxed">
            {resolvedDesc}
          </p>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#FFF8E3]/80 border border-[#EFE2D2] p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FCE8EA] border border-[#E8B4BA] flex items-center justify-center shrink-0 text-[#5C4033]">
                <Map className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-[#5C4033]">
                  {t('proGate.cardRoadmapTitle')}
                </h3>
                <p className="text-xs font-semibold text-[#7D5D4E] mt-0.5 leading-relaxed">
                  {t('proGate.cardRoadmapDesc')}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#EEFAF5]/80 border border-[#C6EEDB] p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D4F5E6] border border-[#8ADAB9] flex items-center justify-center shrink-0 text-[#265C46]">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-[#5C4033]">
                  {t('proGate.cardFocusTitle')}
                </h3>
                <p className="text-xs font-semibold text-[#7D5D4E] mt-0.5 leading-relaxed">
                  {t('proGate.cardFocusDesc')}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white border-2 border-dashed border-[#E5D4C0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-extrabold text-[#5C4033]">
                {isSignedIn
                  ? t('proGate.signedInFreeNote', { email: userEmail })
                  : t('proGate.guestNote')}
              </p>
              <p className="text-xs font-semibold text-[#7D5D4E]">
                {t('proGate.contactFull', { admin: ADMIN_EMAIL })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {!isSignedIn && onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="btn-pink px-5 py-2.5 text-sm"
              >
                <LogIn className="w-4 h-4" />
                {t('proGate.loginBtn')}
              </button>
            )}
            {onGoToFreeStudy && (
              <button
                type="button"
                onClick={onGoToFreeStudy}
                className="btn-sage px-5 py-2.5 text-sm"
              >
                <BookOpenCheck className="w-4 h-4" />
                {t('proGate.backFreeBtn')}
              </button>
            )}
          </div>

          <p className="text-center text-xs font-semibold text-[#9B7B6B]">
            {t('proGate.freeFooter')}
          </p>
        </div>
      </div>
    </div>
  );
}
