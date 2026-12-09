import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  User,
  Flame,
  Star,
  LogIn,
  LogOut,
  Crown,
  Gem,
  Clock,
  Sparkles,
  Volume2,
  VolumeX,
  Music,
  Film,
  Waves,
  MousePointerClick,
  SlidersHorizontal,
  KeyRound,
  BookOpenCheck,
  Calculator,
  LayoutDashboard,
  Heart,
  Moon,
  GraduationCap,
  Globe,
  ExternalLink,
  ChevronRight,
  MessageSquarePlus,
} from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import PinkButterflyIcon from './PinkButterflyIcon';

/**
 * Full-featured Mobile Settings Bottom Sheet (< 768px).
 * Mounted directly on `document.body` via `createPortal` (backdrop `z-[9998]`, sheet `z-[9999]`)
 * so sticky headers, overflow-x wrappers, backdrop-blur cards, or canvases can NEVER trap or cover it.
 */
export default function MobileSettingsSheet({
  isOpen,
  onClose,
  t,
  // Account & plan
  authUser,
  userProfile,
  userAccess,
  stats,
  isAdmin,
  onOpenAuth,
  onOpenProfile,
  onOpenPricing,
  onOpenAdmin,
  onSignOut,
  // Language
  lang,
  languages,
  onSelectLang,
  // Audio & visual effects
  musicPlaying,
  currentMusicTrack,
  onToggleMusicPlayPause,
  soundEffectsEnabled,
  onToggleSoundEffects,
  anyVisualMotionEnabled,
  onToggleAllVisualEffects,
  backgroundStyle,
  bgMotionEnabled,
  minimalWavesEnabled,
  ambientEffectsEnabled,
  clickEffectsEnabled,
  effectiveTheme,
  onToggleBgMotion,
  onToggleMinimalWaves,
  onToggleAmbientEffects,
  onToggleClickEffects,
  // Assistant
  showFloatingAssistant,
  onToggleFloatingAssistant,
  onOpenAssistant,
  // Ecosystem & API Settings
  hasUserApiKey,
  serverKeyConfigured,
  onOpenApiModal,
  onOpenFeedback,
  onGoHome,
}) {
  // Lock body scroll cleanly while the bottom sheet is visible + close on Escape
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const displayName = authUser
    ? userProfile?.displayName || authUser.displayName || authUser.email?.split('@')[0]
    : t('nav.guestLabel');

  const planBadge = userAccess?.isPremium
    ? {
        label: 'PREMIUM',
        detail: 'Không giới hạn lượt AI & lộ trình',
        icon: Gem,
        cls: 'bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-400/35',
      }
    : userAccess?.isPro
      ? {
          label: 'PRO',
          detail: `AI ${userAccess?.dailyAiCount ?? 0}/${userAccess?.dailyAiLimit ?? 30} hôm nay`,
          icon: Crown,
          cls: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/35',
        }
      : userAccess?.isTrialActive
        ? {
            label: 'TRIAL 24H',
            detail: userAccess?.trialBadgeText || 'Đang dùng thử Pro 24h',
            icon: Clock,
            cls: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/35',
          }
        : {
            label: 'FREE',
            detail: `AI ${userAccess?.dailyAiCount ?? 0}/${userAccess?.dailyAiLimit ?? 3} hôm nay`,
            icon: Sparkles,
            cls: 'bg-slate-200/80 text-slate-800 border-slate-300 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
          };

  const PlanIcon = planBadge.icon;

  // Ordered VI / EN / FR / ZH as intuitive language selector
  const orderedLangCodes = ['vi', 'en', 'fr', 'zh'];
  const langOptions = orderedLangCodes
    .map((code) => (Array.isArray(languages) ? languages.find((l) => l.code === code) : null))
    .filter(Boolean);
  const displayLangs = langOptions.length > 0 ? langOptions : languages || [];

  const ecosystemApps = [
    {
      id: 'study',
      name: 'Thamie Study',
      href: null,
      icon: BookOpenCheck,
      accent: 'text-rose-700 bg-rose-100 dark:text-rose-300 dark:bg-rose-500/20',
      active: true,
    },
    {
      id: 'math9',
      name: 'Thamie Math 9',
      href: 'https://toan9-1.onrender.com/',
      icon: Calculator,
      accent: 'text-sky-700 bg-sky-100 dark:text-sky-300 dark:bg-sky-500/20',
    },
    {
      id: 'board',
      name: 'Thamie Board',
      href: 'https://mavischamhoc.onrender.com/',
      icon: LayoutDashboard,
      accent: 'text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-500/20',
    },
    {
      id: 'life',
      name: 'Thamie Life',
      href: 'https://mavisagentquanlycuocsong-252.streamlit.app/',
      icon: Heart,
      accent: 'text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-500/20',
    },
    {
      id: 'sleep',
      name: 'Thamie Sleep',
      href: 'https://chucbanngungon-2.onrender.com/',
      icon: Moon,
      accent: 'text-indigo-700 bg-indigo-100 dark:text-indigo-300 dark:bg-indigo-500/20',
    },
    {
      id: 'prep',
      name: 'Thamie Prep',
      href: 'https://mavisonthi.vercel.app/',
      icon: GraduationCap,
      accent: 'text-violet-700 bg-violet-100 dark:text-violet-300 dark:bg-violet-500/20',
    },
    {
      id: 'portfolio',
      name: 'Thamie Portfolio',
      href: 'https://mavisportfolio252.vercel.app/',
      icon: Globe,
      accent: 'text-teal-700 bg-teal-100 dark:text-teal-300 dark:bg-teal-500/20',
      fullRow: true,
    },
  ];

  const sheetPortal = (
    <div
      className="md:hidden"
      data-mobile-settings-portal="true"
      data-no-vocab-highlight="true"
    >
      {/* Dimmed Backdrop (z-[9998] — tap outside to close cleanly) */}
      <div
        data-mobile-sheet-backdrop="true"
        onClick={() => onClose?.()}
        aria-hidden="true"
        className="fixed inset-0 z-[9998] bg-slate-950/55 transition-opacity"
      />

      {/* Slide-Up Bottom Sheet Panel (z-[9999] — ALWAYS visible even under Reduce Motion!) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('nav.quickSettings')}
        data-mobile-sheet-panel="true"
        onClick={(e) => e.stopPropagation()}
        className="fixed inset-x-0 bottom-0 z-[9999] mx-auto w-full max-w-lg rounded-t-3xl bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 border-t border-slate-200/90 dark:border-white/15 shadow-[0_-16px_48px_rgba(15,23,42,0.28)] max-h-[86dvh] flex flex-col overflow-hidden animate-sheet-up"
      >
        {/* Subtle top rose-gold accent hairline */}
        <div
          className="h-[3px] w-full shrink-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(224,122,139,0.2) 0%, rgba(224,122,139,0.8) 38%, rgba(246,196,83,0.75) 68%, rgba(224,122,139,0.2) 100%)',
          }}
        />

        {/* Grab Handle + Sticky Header */}
        <div className="px-4 pt-2.5 pb-2 border-b border-slate-200/80 dark:border-white/10 shrink-0">
          <div className="flex justify-center mb-2">
            <span
              className="w-11 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600"
              aria-hidden="true"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" strokeWidth={2} />
              </span>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                {t('nav.quickSettings')}
              </h2>
            </div>
            <button
              type="button"
              data-mobile-sheet-close="true"
              onClick={() => onClose?.()}
              aria-label={t('auth.close')}
              className="w-11 h-11 -mr-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-slate-700 dark:text-slate-100 flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-5 h-5" strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-4">
          {/* 1. TÀI KHOẢN & ĐỒNG BỘ */}
          <section className="space-y-2">
            <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Tài khoản &amp; Đồng bộ
            </div>
            <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 p-3.5 space-y-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full flex items-center justify-center overflow-hidden bg-white dark:bg-slate-700 ring-1 ring-slate-200 dark:ring-white/15 shrink-0">
                  {authUser ? (
                    <UserAvatar
                      photoURL={userProfile?.photoURL || authUser.photoURL}
                      displayName={displayName}
                      size="sm"
                    />
                  ) : (
                    <User className="w-5 h-5 text-slate-700 dark:text-slate-200" strokeWidth={1.75} />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {displayName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${planBadge.cls}`}
                    >
                      <PlanIcon className="w-2.5 h-2.5" />
                      {planBadge.label}
                    </span>
                  </div>
                  {authUser?.email && (
                    <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate mt-0.5">
                      {authUser.email}
                    </div>
                  )}
                  <div className="flex items-center gap-3 mt-1 text-xs font-bold">
                    <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300">
                      <Flame className="w-3.5 h-3.5" strokeWidth={2} />
                      {stats?.streak ?? 0} ngày
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                      <Star className="w-3.5 h-3.5" strokeWidth={2} />
                      {stats?.xp ?? 0} XP
                    </span>
                  </div>
                </div>
              </div>

              {/* Plan quota row */}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 px-3 py-2 text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                  {planBadge.detail}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onOpenPricing?.(userAccess?.isPro ? 'premium' : 'pro');
                  }}
                  className="shrink-0 min-h-[34px] px-3 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[11px] font-extrabold"
                >
                  Bảng giá
                </button>
              </div>

              {/* Primary Account Buttons */}
              {!authUser ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    data-mobile-google-login="true"
                    onClick={() => {
                      onClose?.();
                      onOpenAuth?.();
                    }}
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-gradient-to-r from-[#2D1E2F] via-[#6B2D46] to-[#9E3552] dark:from-[#881337] dark:via-[#9D174D] dark:to-[#831843] text-white text-xs sm:text-sm font-extrabold shadow-md hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4 shrink-0" strokeWidth={2} />
                    <span>Đăng nhập bằng Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      onOpenProfile?.();
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-900/75 dark:hover:bg-slate-700 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <User className="w-3.5 h-3.5 text-rose-600 dark:text-rose-300" strokeWidth={2} />
                    <span>{t('nav.profileMenu')}</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      onOpenProfile?.();
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-900/75 dark:hover:bg-slate-700 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <User className="w-3.5 h-3.5 text-rose-600 dark:text-rose-300" strokeWidth={2} />
                    <span className="truncate">{t('nav.profileMenu')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      onSignOut?.();
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-400/30 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={2} />
                    <span className="truncate">{t('nav.signOut')}</span>
                  </button>
                </div>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onOpenAdmin?.();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-amber-100/90 dark:bg-amber-950/55 border border-amber-300 dark:border-amber-400/35 text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center justify-center gap-1.5"
                >
                  <Crown className="w-4 h-4 text-amber-600 dark:text-amber-300" strokeWidth={2} />
                  <span>{t('nav.admin')}</span>
                </button>
              )}
            </div>
          </section>

          {/* 2. NGÔN NGỮ HIỂN THỊ (VI / EN / FR / ZH) */}
          <section className="space-y-1.5">
            <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {t('nav.languageLabel')}
            </div>
            <div className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10">
              {displayLangs.map((item) => {
                const active = lang === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => onSelectLang?.(item.code)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 transition-all ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10'
                    }`}
                  >
                    <span>{item.code.toUpperCase()}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. ÂM THANH & HIỆU ỨNG */}
          <section className="space-y-1.5">
            <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Âm thanh &amp; Hiệu ứng
            </div>
            <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 p-1.5 space-y-1">
              {/* Background Music Switch */}
              <button
                type="button"
                role="switch"
                data-mobile-music-toggle="true"
                aria-checked={Boolean(musicPlaying)}
                onClick={onToggleMusicPlayPause}
                className="w-full min-h-[46px] px-3 rounded-xl flex items-center justify-between gap-2 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0 text-left">
                  <Music
                    className={`w-4 h-4 shrink-0 ${
                      musicPlaying
                        ? 'text-emerald-600 dark:text-emerald-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    strokeWidth={2}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
                      Nhạc nền tự học
                    </span>
                    {currentMusicTrack?.title && (
                      <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate max-w-[195px]">
                        {musicPlaying ? `Đang phát: ${currentMusicTrack.title}` : currentMusicTrack.title}
                      </span>
                    )}
                  </span>
                </span>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    musicPlaying ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      musicPlaying ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {/* Interactive SFX Sound Toggle */}
              <button
                type="button"
                role="switch"
                data-sound-toggle="true"
                aria-checked={Boolean(soundEffectsEnabled)}
                onClick={onToggleSoundEffects}
                className="w-full min-h-[46px] px-3 rounded-xl flex items-center justify-between gap-2 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                  {soundEffectsEnabled ? (
                    <Volume2 className="w-4 h-4 text-rose-600 dark:text-rose-300" strokeWidth={2} />
                  ) : (
                    <VolumeX className="w-4 h-4 text-slate-500 dark:text-slate-400" strokeWidth={2} />
                  )}
                  <span>{t('nav.soundLabel')}</span>
                </span>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    soundEffectsEnabled ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      soundEffectsEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {/* Master Interactive & Ambient Effects Toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(anyVisualMotionEnabled)}
                onClick={() => onToggleAllVisualEffects?.(!anyVisualMotionEnabled)}
                className="w-full min-h-[46px] px-3 rounded-xl flex items-center justify-between gap-2 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Sparkles
                    className={`w-4 h-4 ${
                      anyVisualMotionEnabled
                        ? 'text-rose-600 dark:text-rose-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    strokeWidth={2}
                  />
                  <span>{t('nav.allEffectsMaster')}</span>
                </span>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    anyVisualMotionEnabled ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      anyVisualMotionEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {/* Granular 3-Chip Sub-Toggles */}
              <div className="grid grid-cols-3 gap-1.5 px-1.5 pt-1 pb-1.5">
                <button
                  type="button"
                  onClick={
                    backgroundStyle === 'minimal' ? onToggleMinimalWaves : onToggleBgMotion
                  }
                  className={`min-h-[40px] px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-all ${
                    (backgroundStyle === 'minimal' ? minimalWavesEnabled : bgMotionEnabled)
                      ? 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/35'
                      : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-900/60 dark:text-slate-400 dark:border-white/10'
                  }`}
                >
                  {backgroundStyle === 'minimal' ? (
                    <Waves className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  ) : (
                    <Film className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  )}
                  <span className="truncate">
                    {backgroundStyle === 'minimal'
                      ? t('theme.minimalWaves')
                      : t('theme.bgMotionShort')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleAmbientEffects}
                  className={`min-h-[40px] px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-all ${
                    ambientEffectsEnabled
                      ? 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/35'
                      : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-900/60 dark:text-slate-400 dark:border-white/10'
                  }`}
                >
                  <span aria-hidden="true">{effectiveTheme === 'day' ? '🦋' : '🌠'}</span>
                  <span className="truncate">
                    {effectiveTheme === 'day'
                      ? t('theme.effectButterflies')
                      : t('theme.effectStars')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleClickEffects}
                  className={`min-h-[40px] px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-all ${
                    clickEffectsEnabled
                      ? 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/35'
                      : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-900/60 dark:text-slate-400 dark:border-white/10'
                  }`}
                >
                  <MousePointerClick className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{t('theme.effectClick')}</span>
                </button>
              </div>

              <div className="border-t border-slate-200/80 dark:border-white/10 my-1" />

              {/* Show / Hide Floating Butterfly Assistant Switch */}
              <button
                type="button"
                role="switch"
                data-assistant-toggle="true"
                aria-checked={Boolean(showFloatingAssistant)}
                onClick={onToggleFloatingAssistant}
                className="w-full min-h-[46px] px-3 rounded-xl flex items-center justify-between gap-2 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <PinkButterflyIcon size={22} className="shrink-0" />
                  <span>{t('nav.showAssistant')}</span>
                </span>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    showFloatingAssistant ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      showFloatingAssistant ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              {/* 1-Tap Launch Trợ lý Mavis AI */}
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onOpenAssistant?.();
                }}
                className="w-full min-h-[44px] px-3 rounded-xl bg-rose-50/90 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200/90 dark:border-rose-400/25 flex items-center justify-between gap-2 text-xs font-extrabold text-rose-800 dark:text-rose-200 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-rose-600 dark:text-rose-300" strokeWidth={2} />
                  <span>{t('nav.openAssistant')}</span>
                </span>
                <ChevronRight className="w-4 h-4 opacity-70" />
              </button>
            </div>
          </section>

          {/* 4. CHUYỂN NHANH ỨNG DỤNG (THAMIE ECOSYSTEM — ĐỦ 7 APP) */}
          <section className="space-y-1.5">
            <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Chuyển nhanh ứng dụng (Thamie Ecosystem)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {ecosystemApps.map((appItem) => {
                const Icon = appItem.icon;
                if (appItem.active) {
                  return (
                    <button
                      key={appItem.id}
                      type="button"
                      onClick={() => {
                        onClose?.();
                        onGoHome?.();
                      }}
                      className="min-h-[50px] px-3 py-2 rounded-2xl bg-rose-50/90 dark:bg-rose-500/15 border border-rose-300/80 dark:border-rose-400/40 flex items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${appItem.accent}`}
                        >
                          <Icon className="w-4 h-4" strokeWidth={2} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {appItem.name}
                          </span>
                          <span className="block text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            {t('apps.current')}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                }
                return (
                  <a
                    key={appItem.id}
                    href={appItem.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onClose?.()}
                    className={`min-h-[50px] px-3 py-2 rounded-2xl bg-slate-50/90 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 transition-colors ${
                      appItem.fullRow ? 'col-span-2' : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${appItem.accent}`}
                      >
                        <Icon className="w-4 h-4" strokeWidth={2} />
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {appItem.name}
                      </span>
                    </span>
                    <ExternalLink
                      className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0"
                      strokeWidth={1.75}
                    />
                  </a>
                );
              })}
            </div>
          </section>

          {/* 5. CẤU HÌNH NÂNG CAO (GEMINI API KEY CÁ NHÂN) */}
          <section className="space-y-1.5">
            <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Cấu hình nâng cao
            </div>
            <button
              type="button"
              data-mobile-api-settings-btn="true"
              onClick={() => {
                onClose?.();
                onOpenApiModal?.();
              }}
              className="w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-amber-50/90 hover:bg-amber-100/90 dark:bg-amber-950/45 dark:hover:bg-amber-900/50 border border-amber-200/90 dark:border-amber-400/30 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-amber-200/70 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    Gemini API Key cá nhân &amp; Model AI
                  </span>
                  <span className="block text-[11px] font-semibold text-amber-800 dark:text-amber-300 truncate">
                    {hasUserApiKey
                      ? 'Đang dùng API Key cá nhân'
                      : serverKeyConfigured
                        ? 'Đang dùng API Key tích hợp sẵn'
                        : 'Chạm để nhập API Key cá nhân'}
                  </span>
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
            </button>

            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onOpenFeedback();
                }}
                className="w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-rose-50/90 hover:bg-rose-100/90 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 border border-rose-200/90 dark:border-rose-400/30 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-rose-200/70 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                    <MessageSquarePlus className="w-4 h-4" strokeWidth={2} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      Góp ý / Báo lỗi Thamie Study
                    </span>
                    <span className="block text-[11px] font-semibold text-rose-700 dark:text-rose-300 truncate">
                      Gửi phản hồi nhanh tới Quản trị viên
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0" />
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );

  return createPortal(sheetPortal, document.body);
}
