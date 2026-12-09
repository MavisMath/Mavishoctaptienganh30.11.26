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
  Share2,
  BookOpen,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import StudyJournalPanel from './StudyJournalPanel';
import ShareCommunityModal from './ShareCommunityModal';
import Tooltip, { InfoTooltip } from './Tooltip';
import { publishCommunityPost } from '../services/userDataService';
import { useLanguage } from '../context/LanguageContext';
import {
  MUSIC_CATEGORIES,
  getYoutubeThumbnail,
  parseYoutubeUrl,
  fetchYoutubeOembedMeta,
} from '../data/studyMusicCatalog';
import {
  usePomodoroTimer,
  useStudyTimeSnapshot,
  switchPomodoroPhase,
  togglePomodoro,
  resetPomodoro,
} from '../utils/studyTimerStore';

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

// Isolated 1-second leaf pill so SelfStudyHub & App.jsx do NOT re-render every second!
const LiveStudyTimePill = React.memo(function LiveStudyTimePill({ isCloudSynced, t }) {
  const { actualStudySeconds, actualStudyMinutes, isPaused } = useStudyTimeSnapshot();
  const liveSecondsRemainder = Math.max(0, Math.floor(actualStudySeconds || 0)) % 60;

  return (
    <div className="rounded-2xl glass-inset px-3.5 py-2 min-h-[44px] flex items-center gap-2">
      <span className="text-xs font-semibold text-[#5C4033]">
        {t('selfStudy.actualTodayPrefix')}
      </span>
      <span className="text-sm sm:text-base font-bold text-[#265C46] bg-[#EEFAF5] px-2.5 py-0.5 rounded-xl">
        {formatActualDuration(actualStudyMinutes, t)}
      </span>
      <span
        title={
          isPaused
            ? t('selfStudy.trackingPaused')
            : `${t('selfStudy.trackingLive')} (+${String(liveSecondsRemainder).padStart(2, '0')}s)`
        }
        className={`w-2 h-2 rounded-full shrink-0 ${
          isPaused ? 'bg-[#D9A526]' : 'bg-emerald-400 animate-pulse'
        }`}
      />
      {isCloudSynced && (
        <span title={t('selfStudy.cloudSyncedHint')} className="shrink-0">
          <Cloud className="w-3.5 h-3.5 text-[#2E7D5E]" strokeWidth={1.75} />
        </span>
      )}
    </div>
  );
});

// Isolated Pomodoro Countdown Card so only this tiny card re-renders every second while ticking!
const PomodoroTimerCard = React.memo(function PomodoroTimerCard({ completedPomodorosToday, t }) {
  const { phase: pomodoroPhase, secondsLeft: pomodoroSecondsLeft, running: pomodoroRunning } =
    usePomodoroTimer();

  const totalPhaseSeconds = pomodoroPhase === 'break' ? 5 * 60 : 25 * 60;
  const pomoProgress = Math.max(
    0,
    Math.min(1, (totalPhaseSeconds - pomodoroSecondsLeft) / totalPhaseSeconds)
  );
  const ringRadius = 74;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - pomoProgress);

  return (
    <div className="card-pastel p-5 sm:p-6 text-center space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display font-semibold text-lg text-[#5C4033] inline-flex items-center gap-2">
          <Clock className="w-4.5 h-4.5 text-[#D97A87]" strokeWidth={1.75} />
          {t('selfStudy.pomoTitle')}
        </h2>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full glass-inset text-[#8F6500]">
          🍅 {completedPomodorosToday}
        </span>
      </div>

      {/* Phase Switcher: 25m Focus | 5m Break (min 44px touch targets) */}
      <div className="grid grid-cols-2 gap-1 glass-inset p-1 rounded-2xl">
        <button
          type="button"
          onClick={() => switchPomodoroPhase('focus')}
          className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
            pomodoroPhase === 'focus'
              ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
              : 'text-[#7D5D4E] hover:bg-black/[0.04]'
          }`}
        >
          {t('selfStudy.pomoFocus')}
        </button>
        <button
          type="button"
          onClick={() => switchPomodoroPhase('break')}
          className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
            pomodoroPhase === 'break'
              ? 'bg-[#5CC49E] text-white shadow-sm'
              : 'text-[#7D5D4E] hover:bg-black/[0.04]'
          }`}
        >
          {t('selfStudy.pomoBreak')}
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
            className="stroke-[#EFE2D2] dark:stroke-slate-700/80"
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

      {/* Pomodoro Action Buttons (min 44px touch targets) */}
      <div className="flex items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={togglePomodoro}
          className={`px-6 min-h-[44px] py-2.5 text-sm flex-1 ${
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
          onClick={resetPomodoro}
          className="btn-cream min-w-[44px] min-h-[44px] px-3 py-2.5 text-sm"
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
  );
});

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
  completedPomodorosToday,
  // Real study time tracker & Daily Study Journal + AI Rescheduler from App.jsx
  apiKey = '',
  model = '',
  actualStudyMinutes,
  isCloudSynced,
  studyLogs = {},
  roadmapSyncVersion = 0,
  onSaveStudyLog,
  onApplyRescheduledRoadmap,
  onEnterZenMode,
  miniPlayerDismissed = false,
  onShowMiniPlayer,
  authUserId = null,
  authUserEmail = '',
  authUserName = '',
  isAdminUser = false,
  onOpenAuth,
  onCommunityPostsChanged,
  onNotify,
}) {
  const { t } = useLanguage();
  const [viewingCategory, setViewingCategory] = useState(currentCategory || 'motivation');
  const [customUrl, setCustomUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);
  const [shareSongTarget, setShareSongTarget] = useState(null);
  const [sharingSong, setSharingSong] = useState(false);
  const [showSongStudyPanel, setShowSongStudyPanel] = useState(false);
  const [songBlankAnswers, setSongBlankAnswers] = useState({});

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

  const handleOpenShareSong = (track) => {
    if (!track) return;
    if (!authUserId) {
      onNotify?.('Vui lòng đăng nhập để chia sẻ bài hát lên Thư viện Cộng đồng nhé!', 'info');
      onOpenAuth?.();
      return;
    }
    setShareSongTarget(track);
  };

  const handleSubmitShareSong = async ({ title, description, tags, songExtras }) => {
    if (!shareSongTarget) return;
    setSharingSong(true);
    try {
      const published = await publishCommunityPost({
        type: 'song',
        title,
        description,
        tags,
        rawPayload: {
          title,
          artist: shareSongTarget.artist || 'YouTube',
          category: shareSongTarget.category || viewingCategory || 'motivation',
          videoId: shareSongTarget.videoId || '',
          externalUrl:
            shareSongTarget.externalUrl ||
            (shareSongTarget.videoId
              ? `https://www.youtube.com/watch?v=${shareSongTarget.videoId}`
              : ''),
          startSeconds: shareSongTarget.startSeconds || 0,
          lyrics: songExtras?.lyrics || shareSongTarget.lyrics || '',
          translation: songExtras?.translation || shareSongTarget.translation || '',
          vocab:
            (songExtras?.vocab || []).length > 0
              ? songExtras.vocab
              : shareSongTarget.vocab || [],
          fillBlanks:
            (songExtras?.fillBlanks || []).length > 0
              ? songExtras.fillBlanks
              : shareSongTarget.fillBlanks || [],
        },
        authorUid: authUserId,
        authorName: authUserName,
        authorEmail: authUserEmail,
        isAdminUser,
        isDefaultTemplate: false,
      });
      onCommunityPostsChanged?.();
      setShareSongTarget(null);
      onNotify?.(`Đã chia sẻ bài hát "${published.title}" lên Thư viện Cộng đồng! 🎵`, 'success');
    } catch (err) {
      onNotify?.(err?.message || 'Không thể chia sẻ bài hát lên Cộng đồng.', 'error');
    } finally {
      setSharingSong(false);
    }
  };

  const currentTrackHasStudyNotes = Boolean(
    currentTrack &&
      (currentTrack.lyrics ||
        currentTrack.translation ||
        (currentTrack.vocab || []).length > 0 ||
        (currentTrack.fillBlanks || []).length > 0)
  );

  return (
    <div data-no-vocab-highlight="true" className="w-[calc(100%-24px)] sm:w-full max-w-6xl mx-auto sm:px-4 pb-8 md:pb-24 pt-3 sm:pt-4">
      {/* Compact Frosted Glass Header + Real Study Time & Fullscreen Living Wallpaper */}
      <div className="page-header-glass px-4 py-4 sm:px-5 mb-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl glass-inset flex items-center justify-center shrink-0 text-[#D97A87]">
              <Headphones className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <h1 className="page-header-title font-display font-semibold text-lg sm:text-2xl truncate">
              {t('selfStudy.title')}
            </h1>
            <InfoTooltip content={t('selfStudy.subtitle')} position="bottom" />
          </div>

          {/* Isolated Real Study Time Pill + Fullscreen Living Wallpaper (Zen Mode) Button */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <LiveStudyTimePill isCloudSynced={isCloudSynced} t={t} />

            {onEnterZenMode && (
              <Tooltip content={t('selfStudy.zenModeTooltip')} position="left" wide>
                <button
                  type="button"
                  onClick={onEnterZenMode}
                  className="btn-cocoa px-4 py-2 min-h-[44px] text-xs sm:text-sm justify-center whitespace-nowrap"
                >
                  <Maximize2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>{t('selfStudy.zenModeShort')}</span>
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Responsive Studio Grid: 1-column stack on Mobile (<768px), 2-column balanced on Tablet (md) & Desktop (lg) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* LEFT COLUMN: ISOLATED POMODORO TIMER */}
        <div className="md:col-span-5 lg:col-span-4 space-y-4">
          <PomodoroTimerCard completedPomodorosToday={completedPomodorosToday} t={t} />
        </div>

        {/* RIGHT COLUMN: 3-CATEGORY YOUTUBE STUDY MUSIC PLAYER */}
        <div className="md:col-span-7 lg:col-span-8 space-y-5">
          {/* Now Playing Deck Card */}
          <div className="card-pastel p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              {/* Thumbnail */}
              <div className="relative w-full sm:w-36 h-24 rounded-2xl overflow-hidden glass-inset shrink-0">
                {currentTrack ? (
                  <img
                    src={getYoutubeThumbnail(currentTrack.videoId)}
                    alt={currentTrack.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#D97A87]">
                    <Music2 className="w-7 h-7" strokeWidth={1.75} />
                  </div>
                )}
                {isPlaying && (
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-slate-900/85 text-white text-[10px] font-bold inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    {t('selfStudy.nowPlaying')}
                  </span>
                )}
              </div>

              {/* Track Info & Transport Controls */}
              <div className="flex-1 min-w-0 space-y-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full glass-inset text-[#5C4033]">
                      {MUSIC_CATEGORIES.find((c) => c.id === currentCategory)?.icon}{' '}
                      {getCategoryLabel(currentCategory)}
                    </span>
                    {currentTrack?.startSeconds > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500]">
                        {t('selfStudy.startsAt', {
                          time: formatStartTimestamp(currentTrack.startSeconds),
                        })}
                      </span>
                    )}
                    {miniPlayerDismissed && onShowMiniPlayer && (
                      <button
                        type="button"
                        onClick={onShowMiniPlayer}
                        className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033] hover:bg-[#FADADD] inline-flex items-center gap-1 transition-colors"
                      >
                        <Music2 className="w-3 h-3 text-[#D97A87]" strokeWidth={1.75} />
                        {t('selfStudy.miniShowAgain')}
                      </button>
                    )}
                  </div>
                  <h3 className="font-display font-bold text-lg sm:text-xl text-[#5C4033] truncate">
                    {currentTrack?.title || t('selfStudy.readyToPlay')}
                  </h3>
                  <p className="text-xs font-medium text-[#8C6D5D] truncate">
                    {currentTrack?.artist || 'YouTube'}
                  </p>
                </div>

                {/* Controls Row: Prev, Play/Pause, Next, Volume (44x44px touch targets) */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onPrevTrack}
                      className="btn-cream min-w-[44px] min-h-[44px] p-2.5"
                      title={t('selfStudy.prevTrack')}
                      aria-label={t('selfStudy.prevTrack')}
                    >
                      <SkipBack className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={onTogglePlayPause}
                      className="btn-cocoa min-h-[44px] px-5 py-2.5 text-sm"
                      title={isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}
                    >
                      {isLoadingTrack ? (
                        <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                      ) : isPlaying ? (
                        <Pause className="w-4 h-4" strokeWidth={1.75} />
                      ) : (
                        <Play className="w-4 h-4" strokeWidth={1.75} />
                      )}
                      <span>{isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onNextTrack}
                      className="btn-cream min-w-[44px] min-h-[44px] p-2.5"
                      title={t('selfStudy.nextTrack')}
                      aria-label={t('selfStudy.nextTrack')}
                    >
                      <SkipForward className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  {/* Volume Slider */}
                  <div className="flex items-center gap-2 glass-inset px-3 py-1.5 rounded-xl">
                    <button
                      type="button"
                      onClick={onToggleMute}
                      className="text-[#5C4033] hover:text-[#D97A87]"
                      title={t('selfStudy.volume')}
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" strokeWidth={1.75} />
                      ) : (
                        <Volume2 className="w-4 h-4" strokeWidth={1.75} />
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
                    <span className="text-[11px] font-mono font-bold text-[#7D5D4E] w-7 text-right">
                      {isMuted ? 0 : volume}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Repeat Mode Selector Pills + Share Current Song */}
            <div className="pt-3 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {repeatOptions.map((opt) => {
                  const active = repeatMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeRepeatMode?.(opt.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        active
                          ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                          : 'glass-inset text-[#7D5D4E] hover:bg-black/[0.06] hover:text-[#5C4033]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {currentTrack && (
                <button
                  type="button"
                  onClick={() => handleOpenShareSong(currentTrack)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border border-[#EAB8BF] dark:border-rose-400/35 bg-[#FFF5F7] hover:bg-[#FCE8EA] dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-[#5C4033] dark:text-rose-100 transition-colors"
                  title="Chia sẻ bài hát đang phát lên Thư viện Cộng đồng"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#D97A87]" strokeWidth={1.75} />
                  <span>Chia sẻ bài hát lên Cộng đồng</span>
                </button>
              )}
            </div>

            {/* Study Drawer for Community Songs with Lyrics / Translation / Vocab / Fill-in-the-blanks */}
            {currentTrackHasStudyNotes && (
              <div className="rounded-2xl border border-[#EFE0B9] dark:border-amber-400/30 bg-[#FFFDF5]/80 dark:bg-slate-900/50 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowSongStudyPanel((prev) => !prev)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-extrabold text-[#5C4033] dark:text-amber-100 hover:bg-black/[0.03] transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#D97A87]" />
                    Lời bài hát, Bản dịch, Từ vựng &amp; Điền từ
                  </span>
                  {showSongStudyPanel ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showSongStudyPanel && (
                  <div className="p-3.5 pt-2 border-t border-black/[0.06] space-y-3 text-xs">
                    {currentTrack.lyrics && (
                      <div>
                        <div className="font-extrabold text-[#5C4033] dark:text-amber-200 mb-1">
                          🎵 Lời bài hát
                        </div>
                        <pre className="whitespace-pre-wrap font-sans leading-relaxed text-[#5C4033] dark:text-slate-200 bg-white/70 dark:bg-slate-800/70 p-3 rounded-xl max-h-44 overflow-y-auto">
                          {currentTrack.lyrics}
                        </pre>
                      </div>
                    )}
                    {currentTrack.translation && (
                      <div>
                        <div className="font-extrabold text-[#5C4033] dark:text-amber-200 mb-1">
                          🇻🇳 Bản dịch
                        </div>
                        <pre className="whitespace-pre-wrap font-sans leading-relaxed text-[#7D5D4E] dark:text-slate-300 bg-white/70 dark:bg-slate-800/70 p-3 rounded-xl max-h-40 overflow-y-auto">
                          {currentTrack.translation}
                        </pre>
                      </div>
                    )}
                    {(currentTrack.vocab || []).length > 0 && (
                      <div>
                        <div className="font-extrabold text-[#5C4033] dark:text-amber-200 mb-1.5">
                          ✨ Từ vựng nổi bật ({currentTrack.vocab.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {currentTrack.vocab.map((v, vIdx) => (
                            <div
                              key={`${v.word}_${vIdx}`}
                              className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-black/[0.05] flex items-baseline justify-between gap-2"
                            >
                              <span className="font-black text-[#5C4033] dark:text-rose-200">
                                {v.word}
                              </span>
                              <span className="text-[#7D5D4E] dark:text-slate-300 text-right">
                                {v.meaning}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {(currentTrack.fillBlanks || []).length > 0 && (
                      <div className="space-y-2">
                        <div className="font-extrabold text-[#5C4033] dark:text-amber-200">
                          ✍️ Luyện nghe điền từ ({currentTrack.fillBlanks.length} câu)
                        </div>
                        {currentTrack.fillBlanks.map((fb, qIdx) => {
                          const key = `${currentTrack.id}_${qIdx}`;
                          const val = songBlankAnswers[key] || '';
                          const isCorrect =
                            val.trim().length > 0 &&
                            val.trim().toLowerCase() === String(fb.answer || '').trim().toLowerCase();
                          return (
                            <div
                              key={key}
                              className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-black/[0.05] space-y-1.5"
                            >
                              <div className="font-semibold text-[#5C4033] dark:text-slate-200">
                                {qIdx + 1}. {fb.sentence}
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={val}
                                  onChange={(e) =>
                                    setSongBlankAnswers((prev) => ({
                                      ...prev,
                                      [key]: e.target.value,
                                    }))
                                  }
                                  placeholder="Gõ từ còn thiếu..."
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#E07A8B]"
                                />
                                {isCorrect && (
                                  <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400">
                                    ✓ Chính xác!
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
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
                    className={`px-3.5 py-3 rounded-2xl text-left transition-all flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                        : 'glass-inset text-[#5C4033] hover:bg-black/[0.06]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs sm:text-sm truncate flex items-center gap-1.5">
                        <span>{cat.icon}</span>
                        <span className="truncate">{getCategoryLabel(cat.id)}</span>
                      </div>
                      <div className={`text-[11px] font-medium mt-0.5 ${active ? 'opacity-80' : 'text-[#7D5D4E]'}`}>
                        {t('selfStudy.trackCount', { count })}
                        {isPlayingThisCat ? ' · ♪' : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Track List */}
            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
              {visibleTracks.map((tr, idx) => {
                const isCurrent =
                  currentCategory === viewingCategory && currentIndex === idx;
                return (
                  <div
                    key={tr.id}
                    className={`p-2.5 sm:p-3 rounded-2xl flex items-center justify-between gap-3 transition-all ${
                      isCurrent
                        ? 'bg-[#FCE8EA]/75 ring-1 ring-[#E07A8B]/40'
                        : 'glass-inset hover:bg-black/[0.05]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTrack?.(viewingCategory, idx)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      <div className="relative w-14 h-10 rounded-xl overflow-hidden shrink-0 bg-black/5">
                        <img
                          src={getYoutubeThumbnail(tr.videoId)}
                          alt={tr.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                        <span
                          className={`absolute inset-0 flex items-center justify-center transition-colors ${
                            isCurrent
                              ? 'bg-slate-900/55 text-[#FFE28A]'
                              : 'bg-black/25 text-white'
                          }`}
                        >
                          {isCurrent && isPlaying ? (
                            <Pause className="w-3.5 h-3.5" strokeWidth={1.75} />
                          ) : (
                            <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                          )}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono font-bold text-[#9B7B6B] shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-bold text-xs sm:text-sm text-[#5C4033] truncate">
                            {tr.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] font-medium text-[#8C6D5D]">
                          <span className="truncate">{tr.artist}</span>
                          {tr.startSeconds > 0 && (
                            <span className="px-1.5 py-0.2 rounded-md bg-[#FFF3CC] text-[#8F6500] font-bold text-[10px]">
                              @{formatStartTimestamp(tr.startSeconds)}
                            </span>
                          )}
                          {tr.isCustom && (
                            <span className="px-1.5 py-0.2 rounded-md bg-[#D4F5E6] text-[#265C46] font-bold text-[10px]">
                              {t('selfStudy.customTag')}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenShareSong(tr)}
                        className="p-2 rounded-xl hover:bg-[#FCE8EA] dark:hover:bg-rose-500/20 text-[#C96477] dark:text-rose-300 transition-colors"
                        title="Chia sẻ bài hát lên Cộng đồng"
                        aria-label="Chia sẻ bài hát lên Cộng đồng"
                      >
                        <Share2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>

                      {tr.isCustom && (
                        <button
                          type="button"
                          onClick={() => onRemoveCustomTrack?.(tr.id)}
                          className="p-2 rounded-xl hover:bg-rose-500/15 text-[#B93440] transition-colors"
                          title="Xóa bài hát này"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add Custom YouTube Link Form */}
            <form
              onSubmit={handleAddCustomSubmit}
              className="pt-4 border-t border-black/[0.06] space-y-2.5"
            >
              <div className="text-xs font-bold text-[#5C4033] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D97A87]" strokeWidth={1.75} />
                {t('selfStudy.addCustomTitle')} ({getCategoryLabel(viewingCategory)})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder={t('selfStudy.addCustomPlaceholder')}
                  className="sm:col-span-6 px-3.5 py-2.5 rounded-xl border border-black/[0.08] bg-white/80 text-xs sm:text-sm font-medium text-[#5C4033] focus:outline-none focus:ring-2 focus:ring-[#E07A8B]/30"
                />
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={t('selfStudy.addCustomNamePlaceholder')}
                  className="sm:col-span-4 px-3.5 py-2.5 rounded-xl border border-black/[0.08] bg-white/80 text-xs sm:text-sm text-[#5C4033] focus:outline-none focus:ring-2 focus:ring-[#E07A8B]/30"
                />
                <button
                  type="submit"
                  disabled={addingCustom || !customUrl.trim()}
                  className="sm:col-span-2 btn-sage px-3 py-2.5 text-xs justify-center"
                >
                  {addingCustom ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <>
                      <Plus className="w-4 h-4" strokeWidth={1.75} />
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

      {/* Modal: Chia sẻ bài hát lên Thư viện Cộng đồng */}
      <ShareCommunityModal
        open={Boolean(shareSongTarget)}
        type="song"
        initialTitle={shareSongTarget?.title || ''}
        initialDescription={
          shareSongTarget
            ? `Nhạc tự học bởi ${shareSongTarget.artist || 'YouTube'} (${getCategoryLabel(
                shareSongTarget.category || viewingCategory
              )}).`
            : ''
        }
        initialTags={[
          shareSongTarget?.category === 'instrumental'
            ? 'Không lời'
            : shareSongTarget?.category === 'whitenoise'
              ? 'Chill'
              : 'Động lực',
          'Nhạc tập trung',
        ]}
        initialSongMeta={shareSongTarget}
        isAdminUser={isAdminUser}
        submitting={sharingSong}
        onClose={() => setShareSongTarget(null)}
        onSubmit={handleSubmitShareSong}
      />
    </div>
  );
}
