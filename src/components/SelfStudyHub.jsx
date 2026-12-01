import React, { useState } from 'react';
import {
  Headphones,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  RotateCcw,
  Plus,
  Trash2,
  Music2,
  Clock,
  CheckCircle2,
  Sparkles,
  Loader2,
  Cloud,
  Maximize2,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import StudyJournalPanel from './StudyJournalPanel';
import Tooltip, { InfoTooltip } from './Tooltip';
import { useLanguage } from '../context/LanguageContext';
import {
  MUSIC_CATEGORIES,
  getYoutubeThumbnail,
  parseYoutubeUrl,
  fetchYoutubeOembedMeta,
} from '../data/studyMusicCatalog';

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatStartTimestamp(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (!s) return '';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatActualDuration(totalMinutes, t) {
  const safeMins = Math.max(0, Math.floor(Number(totalMinutes) || 0));
  const hrs = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  if (hrs > 0) {
    return `${hrs} ${t('selfStudy.hoursUnit')} ${mins} ${t('selfStudy.minutesUnit')}`;
  }
  return `${mins} ${t('selfStudy.minutesUnit')}`;
}

export default function SelfStudyHub({
  // Music player controller from App.jsx
  playlists,
  currentCategory,
  currentIndex,
  currentTrack,
  isPlaying,
  isLoadingTrack,
  volume,
  isMuted,
  repeatMode,
  onSelectTrack,
  onTogglePlayPause,
  onPrevTrack,
  onNextTrack,
  onChangeVolume,
  onToggleMute,
  onChangeRepeatMode,
  onAddCustomTrack,
  onRemoveCustomTrack,
  // Pomodoro controller from App.jsx
  pomodoroPhase, // 'focus' | 'break'
  pomodoroSecondsLeft,
  pomodoroRunning,
  completedPomodorosToday,
  onSwitchPomodoroPhase,
  onTogglePomodoro,
  onResetPomodoro,
  // Real study time tracker & Daily Study Journal + AI Rescheduler from App.jsx
  apiKey = '',
  model = '',
  actualStudyMinutes,
  actualStudySeconds,
  isStudyTrackerPaused,
  isCloudSynced,
  studyLogs = {},
  roadmapSyncVersion = 0,
  onSaveStudyLog,
  onApplyRescheduledRoadmap,
  onEnterZenMode,
  onNotify,
}) {
  const { t } = useLanguage();
  const [viewingCategory, setViewingCategory] = useState(currentCategory || 'motivation');
  const [customUrl, setCustomUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);

  const visibleTracks = playlists?.[viewingCategory] || [];

  const getCategoryLabel = (catId) => {
    if (catId === 'instrumental') return t('selfStudy.catInstrumental');
    if (catId === 'whitenoise') return t('selfStudy.catWhitenoise');
    return t('selfStudy.catMotivation');
  };

  const repeatOptions = [
    { id: 'repeat_one', label: t('selfStudy.repeatOne') },
    { id: 'repeat_category', label: t('selfStudy.repeatCategory') },
    { id: 'sequential_all', label: t('selfStudy.repeatSequential') },
  ];

  // SVG Ring progress for Pomodoro
  const totalPhaseSeconds = pomodoroPhase === 'break' ? 5 * 60 : 25 * 60;
  const pomoProgress = Math.max(
    0,
    Math.min(1, (totalPhaseSeconds - pomodoroSecondsLeft) / totalPhaseSeconds)
  );
  const ringRadius = 74;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - pomoProgress);

  const handleAddCustomSubmit = async (e) => {
    e.preventDefault();
    const parsed = parseYoutubeUrl(customUrl);
    if (!parsed) {
      onNotify?.(t('selfStudy.invalidYoutubeToast'), 'error');
      return;
    }

    setAddingCustom(true);
    try {
      let resolvedTitle = customTitle.trim();
      let resolvedArtist = 'YouTube';
      if (!resolvedTitle) {
        const meta = await fetchYoutubeOembedMeta(parsed.videoId);
        if (meta?.title) resolvedTitle = meta.title;
        if (meta?.artist) resolvedArtist = meta.artist;
      }
      if (!resolvedTitle) {
        resolvedTitle = `YouTube (${parsed.videoId})`;
      }

      onAddCustomTrack?.({
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        videoId: parsed.videoId,
        startSeconds: parsed.startSeconds || 0,
        title: resolvedTitle,
        artist: resolvedArtist,
        category: viewingCategory,
        isCustom: true,
      });
      setCustomUrl('');
      setCustomTitle('');
      onNotify?.(t('selfStudy.addedYoutubeToast', { title: resolvedTitle }), 'success');
    } finally {
      setAddingCustom(false);
    }
  };

  const liveSecondsRemainder = Math.max(0, Math.floor(actualStudySeconds || 0)) % 60;

  return (
    <div data-no-vocab-highlight="true" className="max-w-6xl mx-auto px-4 pb-24 pt-4">
      {/* Compact Frosted Glass Header + Real Study Time & Fullscreen Living Wallpaper */}
      <div className="page-header-glass px-5 py-4 mb-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#FCE8EA] border-2 border-[#EAB8BF] flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4 text-[#D97A87]" />
            </span>
            <h1 className="page-header-title font-display text-xl sm:text-2xl truncate">
              {t('selfStudy.title')}
            </h1>
            <InfoTooltip content={t('selfStudy.subtitle')} position="bottom" />
          </div>

          {/* Real Study Time Pill + Fullscreen Living Wallpaper (Zen Mode) Button */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="rounded-2xl bg-white/95 border-2 border-[#A8E6CF] px-3.5 py-2 shadow-sm flex items-center gap-2.5">
              <span className="text-xs font-extrabold text-[#5C4033]">
                {t('selfStudy.actualTodayPrefix')}
              </span>
              <span className="text-sm sm:text-base font-black text-[#265C46] bg-[#EEFAF5] px-2 py-0.5 rounded-xl border border-[#A8E6CF]">
                {formatActualDuration(actualStudyMinutes, t)}
              </span>
              <span
                title={
                  isStudyTrackerPaused
                    ? t('selfStudy.trackingPaused')
                    : `${t('selfStudy.trackingLive')} (+${String(liveSecondsRemainder).padStart(2, '0')}s)`
                }
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  isStudyTrackerPaused ? 'bg-[#D9A526]' : 'bg-[#5CC49E] animate-pulse'
                }`}
              />
              {isCloudSynced && (
                <span title={t('selfStudy.cloudSyncedHint')} className="shrink-0">
                  <Cloud className="w-3.5 h-3.5 text-[#2E7D5E]" />
                </span>
              )}
            </div>

            {onEnterZenMode && (
              <Tooltip content={t('selfStudy.zenModeTooltip')} position="left" wide>
                <button
                  type="button"
                  onClick={onEnterZenMode}
                  className="btn-pink px-3.5 py-2 text-xs sm:text-sm justify-center whitespace-nowrap"
                >
                  <Maximize2 className="w-4 h-4 shrink-0" />
                  <span>{t('selfStudy.zenModeShort')}</span>
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (4 cols): POMODORO TIMER */}
        <div className="lg:col-span-4 space-y-4">
          <div className="card-pastel p-5 sm:p-6 text-center space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg text-[#5C4033] inline-flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#D97A87]" />
                {t('selfStudy.pomoTitle')}
              </h2>
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]">
                🍅 {completedPomodorosToday}
              </span>
            </div>

            {/* Phase Switcher: 25m Focus | 5m Break */}
            <div className="grid grid-cols-2 gap-1.5 bg-[#FFF8E3] p-1.5 rounded-2xl border border-[#EFE2D2]">
              <button
                type="button"
                onClick={() => onSwitchPomodoroPhase?.('focus')}
                className={`py-2 px-2 rounded-xl text-xs font-extrabold transition-all ${
                  pomodoroPhase === 'focus'
                    ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                    : 'text-[#7D5D4E] hover:bg-white/75'
                }`}
              >
                🔥 {t('selfStudy.pomoFocus')}
              </button>
              <button
                type="button"
                onClick={() => onSwitchPomodoroPhase?.('break')}
                className={`py-2 px-2 rounded-xl text-xs font-extrabold transition-all ${
                  pomodoroPhase === 'break'
                    ? 'bg-[#5CC49E] text-white shadow-sm'
                    : 'text-[#7D5D4E] hover:bg-white/75'
                }`}
              >
                🍵 {t('selfStudy.pomoBreak')}
              </button>
            </div>

            {/* Circular Pastel Progress Ring */}
            <div className="relative w-44 h-44 mx-auto flex items-center justify-center">
              <svg className="w-44 h-44 -rotate-90" viewBox="0 0 176 176">
                <circle
                  cx="88"
                  cy="88"
                  r={ringRadius}
                  fill="none"
                  stroke="#EFE2D2"
                  strokeWidth="12"
                />
                <circle
                  cx="88"
                  cy="88"
                  r={ringRadius}
                  fill="none"
                  stroke={pomodoroPhase === 'focus' ? '#FF8B94' : '#5CC49E'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono font-black text-4xl tracking-tight text-[#5C4033]">
                  {formatCountdown(pomodoroSecondsLeft)}
                </span>
                <span className="text-[11px] font-extrabold text-[#8C6D5D] mt-1">
                  {pomodoroPhase === 'focus' ? t('selfStudy.pomoFocus') : t('selfStudy.pomoBreak')}
                </span>
              </div>
            </div>

            {/* Pomodoro Action Buttons */}
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onTogglePomodoro}
                className={`px-6 py-2.5 text-sm flex-1 ${
                  pomodoroRunning ? 'btn-butter' : 'btn-pink'
                }`}
              >
                {pomodoroRunning ? (
                  <>
                    <Pause className="w-4 h-4" />
                    {t('selfStudy.pomoPause')}
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    {t('selfStudy.pomoStart')}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onResetPomodoro}
                className="btn-cream px-3.5 py-2.5 text-sm"
                title={t('selfStudy.pomoReset')}
                aria-label={t('selfStudy.pomoReset')}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-3 border-t border-dashed border-[#EFE2D2] text-xs font-extrabold text-[#7D5D4E] flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#2E7D5E]" />
              {t('selfStudy.pomoCompleted', { count: completedPomodorosToday })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (8 cols): 3-CATEGORY YOUTUBE STUDY MUSIC PLAYER */}
        <div className="lg:col-span-8 space-y-5">
          {/* Now Playing Deck Card */}
          <div className="card-pastel p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              {/* Thumbnail */}
              <div className="relative w-full sm:w-36 h-24 rounded-2xl overflow-hidden border-2 border-[#E8B4BA] bg-[#FFF8E3] shrink-0">
                {currentTrack ? (
                  <img
                    src={getYoutubeThumbnail(currentTrack.videoId)}
                    alt={currentTrack.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#D97A87]">
                    <Music2 className="w-8 h-8" />
                  </div>
                )}
                {isPlaying && (
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-[#5C4033]/85 text-[#FFE28A] text-[10px] font-black inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A8E6CF] animate-ping" />
                    {t('selfStudy.nowPlaying')}
                  </span>
                )}
              </div>

              {/* Track Info & Transport Controls */}
              <div className="flex-1 min-w-0 space-y-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033] border border-[#F3C8CE]">
                      {MUSIC_CATEGORIES.find((c) => c.id === currentCategory)?.icon}{' '}
                      {getCategoryLabel(currentCategory)}
                    </span>
                    {currentTrack?.startSeconds > 0 && (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]">
                        {t('selfStudy.startsAt', {
                          time: formatStartTimestamp(currentTrack.startSeconds),
                        })}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display font-bold text-lg sm:text-xl text-[#5C4033] truncate">
                    {currentTrack?.title || t('selfStudy.readyToPlay')}
                  </h3>
                  <p className="text-xs font-semibold text-[#8C6D5D] truncate">
                    {currentTrack?.artist || 'YouTube'}
                  </p>
                </div>

                {/* Controls Row: Prev, Play/Pause, Next, Volume */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onPrevTrack}
                      className="btn-cream p-2.5"
                      title={t('selfStudy.prevTrack')}
                      aria-label={t('selfStudy.prevTrack')}
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onTogglePlayPause}
                      className="btn-pink px-5 py-2.5 text-sm"
                      title={isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}
                    >
                      {isLoadingTrack ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                      <span>{isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onNextTrack}
                      className="btn-cream p-2.5"
                      title={t('selfStudy.nextTrack')}
                      aria-label={t('selfStudy.nextTrack')}
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Volume Slider */}
                  <div className="flex items-center gap-2 bg-[#FFF8E3] px-3 py-1.5 rounded-xl border border-[#EFE2D2]">
                    <button
                      type="button"
                      onClick={onToggleMute}
                      className="text-[#5C4033] hover:text-[#D97A87]"
                      title={t('selfStudy.volume')}
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => onChangeVolume?.(Number(e.target.value))}
                      className="w-24 accent-[#D97A87] cursor-pointer"
                      aria-label={t('selfStudy.volume')}
                    />
                    <span className="text-[11px] font-mono font-extrabold text-[#7D5D4E] w-7 text-right">
                      {isMuted ? 0 : volume}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Repeat Mode Selector Pills */}
            <div className="pt-3 border-t border-dashed border-[#EFE2D2] flex flex-wrap items-center gap-1.5">
              {repeatOptions.map((opt) => {
                const active = repeatMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeRepeatMode?.(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition-all ${
                      active
                        ? 'bg-[#5C4033] text-[#FFFDF5] border-[#5C4033] shadow-sm'
                        : 'bg-white text-[#7D5D4E] border-[#EFE2D2] hover:border-[#E8B4BA] hover:text-[#5C4033]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3 Category Tabs + Tracklist + Add Custom YouTube Link */}
          <div className="card-pastel p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {MUSIC_CATEGORIES.map((cat) => {
                const active = viewingCategory === cat.id;
                const count = (playlists?.[cat.id] || []).length;
                const isPlayingThisCat = currentCategory === cat.id && isPlaying;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setViewingCategory(cat.id)}
                    className={`px-3.5 py-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#FADADD] text-[#5C4033] border-[#E08A95] shadow-tactile-pink'
                        : 'bg-white/95 text-[#5C4033] border-[#EFE2D2] hover:border-[#E8B4BA]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs sm:text-sm truncate flex items-center gap-1.5">
                        <span>{cat.icon}</span>
                        <span className="truncate">{getCategoryLabel(cat.id)}</span>
                      </div>
                      <div className="text-[11px] font-bold text-[#7D5D4E] mt-0.5">
                        {t('selfStudy.trackCount', { count })}
                        {isPlayingThisCat ? ' · ♪' : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Track List */}
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {visibleTracks.map((tr, idx) => {
                const isCurrent =
                  currentCategory === viewingCategory && currentIndex === idx;
                return (
                  <div
                    key={tr.id}
                    className={`p-2.5 sm:p-3 rounded-2xl border-2 flex items-center justify-between gap-3 transition-all ${
                      isCurrent
                        ? 'bg-[#FCE8EA]/85 border-[#E08A95] shadow-sm'
                        : 'bg-white/90 border-[#EFE2D2] hover:border-[#E8B4BA] hover:bg-[#FFFDF5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTrack?.(viewingCategory, idx)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      <div className="relative w-14 h-10 rounded-xl overflow-hidden border border-[#EFE2D2] shrink-0 bg-[#FFF8E3]">
                        <img
                          src={getYoutubeThumbnail(tr.videoId)}
                          alt={tr.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                        <span
                          className={`absolute inset-0 flex items-center justify-center transition-colors ${
                            isCurrent
                              ? 'bg-[#5C4033]/55 text-[#FFE28A]'
                              : 'bg-black/25 text-white'
                          }`}
                        >
                          {isCurrent && isPlaying ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4" />
                          )}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono font-black text-[#9B7B6B] shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-extrabold text-xs sm:text-sm text-[#5C4033] truncate">
                            {tr.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] font-semibold text-[#8C6D5D]">
                          <span className="truncate">{tr.artist}</span>
                          {tr.startSeconds > 0 && (
                            <span className="px-1.5 py-0.2 rounded-md bg-[#FFF3CC] text-[#8F6500] font-extrabold text-[10px]">
                              @{formatStartTimestamp(tr.startSeconds)}
                            </span>
                          )}
                          {tr.isCustom && (
                            <span className="px-1.5 py-0.2 rounded-md bg-[#D4F5E6] text-[#265C46] font-extrabold text-[10px]">
                              {t('selfStudy.customTag')}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {tr.isCustom && (
                      <button
                        type="button"
                        onClick={() => onRemoveCustomTrack?.(tr.id)}
                        className="p-2 rounded-xl bg-[#FFF0F1] hover:bg-[#FFD9DC] text-[#B93440] border border-[#FFD4D8] shrink-0"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add Custom YouTube Link Form */}
            <form
              onSubmit={handleAddCustomSubmit}
              className="pt-4 border-t-2 border-dashed border-[#EFE2D2] space-y-2.5"
            >
              <div className="text-xs font-extrabold text-[#5C4033] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D97A87]" />
                {t('selfStudy.addCustomTitle')} ({getCategoryLabel(viewingCategory)})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder={t('selfStudy.addCustomPlaceholder')}
                  className="sm:col-span-6 px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-xs sm:text-sm font-semibold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                />
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={t('selfStudy.addCustomNamePlaceholder')}
                  className="sm:col-span-4 px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-xs sm:text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                />
                <button
                  type="submit"
                  disabled={addingCustom || !customUrl.trim()}
                  className="sm:col-span-2 btn-sage px-3 py-2.5 text-xs justify-center"
                >
                  {addingCustom ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>{t('selfStudy.addCustomBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
      {/* Daily Study Journal, End-of-Day Survey & AI Adaptive Roadmap Rescheduler */}
      <StudyJournalPanel
        apiKey={apiKey}
        model={model}
        actualStudyMinutes={actualStudyMinutes}
        studyLogs={studyLogs}
        roadmapSyncVersion={roadmapSyncVersion}
        onSaveStudyLog={onSaveStudyLog}
        onApplyRescheduledRoadmap={onApplyRescheduledRoadmap}
        onNotify={onNotify}
      />
    </div>
  );
}
