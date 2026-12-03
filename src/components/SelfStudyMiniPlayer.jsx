import React, { useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  X,
  Headphones,
  ChevronDown,
  Music2,
  Repeat,
  Repeat1,
  ListMusic,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getYoutubeThumbnail } from '../data/studyMusicCatalog';
import { usePomodoroTimer } from '../utils/studyTimerStore';

function formatMiniPomo(sec) {
  const safe = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

const MiniSubtitleRow = React.memo(function MiniSubtitleRow({ artist }) {
  const { running, phase, secondsLeft } = usePomodoroTimer();
  if (running) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full glass-inset text-[#8F6500] font-mono font-bold shrink-0">
        {phase === 'focus' ? 'Focus' : 'Break'} {formatMiniPomo(secondsLeft)}
      </span>
    );
  }
  return (
    <>
      <Headphones className="w-3 h-3 text-[#D97A87] shrink-0" strokeWidth={1.75} />
      <span className="truncate">{artist}</span>
    </>
  );
});

export default function SelfStudyMiniPlayer({
  visible,
  currentTrack,
  isPlaying,
  repeatMode,
  isMinimized: controlledMinimized,
  onToggleMinimize,
  onTogglePlayPause,
  onPrevTrack,
  onNextTrack,
  onCycleRepeatMode,
  onOpenSelfStudy,
  onStopAndClose,
}) {
  const { t } = useLanguage();
  const [internalMinimized, setInternalMinimized] = useState(false);

  const isMinimized =
    typeof controlledMinimized === 'boolean' ? controlledMinimized : internalMinimized;
  const setMinimized = (nextVal) => {
    if (typeof onToggleMinimize === 'function') {
      onToggleMinimize(nextVal);
    } else {
      setInternalMinimized(nextVal);
    }
  };

  if (!visible || !currentTrack) return null;

  const RepeatIcon =
    repeatMode === 'repeat_one'
      ? Repeat1
      : repeatMode === 'repeat_category'
        ? Repeat
        : ListMusic;
  const repeatTitle =
    repeatMode === 'repeat_one'
      ? t('selfStudy.repeatOne')
      : repeatMode === 'repeat_category'
        ? t('selfStudy.repeatCategory')
        : t('selfStudy.repeatSequential');

  // Collapsed compact Music Note Orb at bottom-left (keeps music playing, never collides with Butterfly Assistant on bottom-right!)
  if (isMinimized) {
    return (
      <div
        data-no-vocab-highlight="true"
        data-mini-player-orb="true"
        className="fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] lg:bottom-4 left-3 md:left-4 z-[56] flex items-center animate-pop-in"
      >
        <div className="relative">
          <button
            type="button"
            data-mini-player-expand="true"
            onClick={() => setMinimized(false)}
            aria-label={t('selfStudy.miniExpand')}
            title={`${currentTrack.title} — ${t('selfStudy.miniExpand')}`}
            className="relative w-11 h-11 rounded-full card-pastel hover:scale-105 active:scale-95 transition-transform flex items-center justify-center text-[#5C4033]"
          >
            <Music2
              className={`w-4.5 h-4.5 ${isPlaying ? 'animate-spin-slow text-[#D97A87]' : 'opacity-70'}`}
              strokeWidth={1.75}
            />
            {isPlaying && (
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white/90 animate-pulse pointer-events-none" />
            )}
          </button>

          <button
            type="button"
            data-mini-player-close="true"
            onClick={(e) => {
              e.stopPropagation();
              setMinimized(false);
              onStopAndClose?.();
            }}
            aria-label={t('selfStudy.miniClose')}
            title={t('selfStudy.miniClose')}
            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-white/95 border border-black/10 text-[#7D5D4E] hover:bg-rose-50 hover:text-[#B93440] shadow-sm flex items-center justify-center transition-all active:scale-90"
          >
            <X className="w-3 h-3" strokeWidth={2.25} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-no-vocab-highlight="true"
      data-mini-player-bar="true"
      className="fixed left-3 right-3 bottom-[calc(74px+env(safe-area-inset-bottom,0px))] sm:left-auto sm:right-4 sm:w-[340px] lg:bottom-4 z-[56] rounded-2xl card-pastel px-2.5 py-2 flex items-center gap-2 animate-pop-in"
    >
      {/* Thumbnail + Jump to Self-Study */}
      <button
        type="button"
        onClick={onOpenSelfStudy}
        title={t('selfStudy.miniOpenHub')}
        aria-label={t('selfStudy.miniOpenHub')}
        className="relative w-9 h-9 rounded-xl overflow-hidden shrink-0 group shadow-sm"
      >
        <img
          src={getYoutubeThumbnail(currentTrack.videoId)}
          alt={currentTrack.title}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
        />
        {isPlaying && (
          <span className="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-white animate-pulse" />
        )}
      </button>

      {/* Track Title + Optional Live Pomodoro Pill */}
      <button
        type="button"
        onClick={onOpenSelfStudy}
        className="flex-1 min-w-0 text-left overflow-hidden"
        title={t('selfStudy.miniOpenHub')}
      >
        <div className="text-xs font-bold text-[#5C4033] truncate leading-tight">
          {currentTrack.title}
        </div>
        <div className="flex items-center gap-1 mt-0.5 text-[10px] font-medium text-[#8C6D5D] min-w-0">
          <MiniSubtitleRow artist={currentTrack.artist} />
        </div>
      </button>

      {/* Compact Controls + Repeat + Minimize (icon orb) + Hide/Close — sized to NEVER clip at 340px or 375px */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onPrevTrack}
          className="w-7 h-7 rounded-lg hover:bg-black/[0.05] text-[#5C4033] flex items-center justify-center transition-colors shrink-0"
          title={t('selfStudy.prevTrack')}
          aria-label={t('selfStudy.prevTrack')}
        >
          <SkipBack className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={onTogglePlayPause}
          className="w-8 h-8 rounded-xl bg-[#5C4033] text-[#FFFDF5] flex items-center justify-center hover:opacity-90 transition-opacity shrink-0"
          title={isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}
          aria-label={isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5" strokeWidth={1.75} />
          ) : (
            <Play className="w-3.5 h-3.5 ml-0.5" strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          onClick={onNextTrack}
          className="w-7 h-7 rounded-lg hover:bg-black/[0.05] text-[#5C4033] flex items-center justify-center transition-colors shrink-0"
          title={t('selfStudy.nextTrack')}
          aria-label={t('selfStudy.nextTrack')}
        >
          <SkipForward className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          data-mini-player-repeat="true"
          onClick={onCycleRepeatMode}
          className="w-7 h-7 rounded-lg hover:bg-black/[0.05] text-[#7D5D4E] flex items-center justify-center transition-colors shrink-0"
          title={repeatTitle}
          aria-label={repeatTitle}
        >
          <RepeatIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>

        {/* Collapse to compact floating Music Note orb (keeps music playing) */}
        <button
          type="button"
          data-mini-player-minimize="true"
          onClick={() => setMinimized(true)}
          className="w-7 h-7 rounded-lg hover:bg-black/[0.05] text-[#7D5D4E] hover:text-[#5C4033] flex items-center justify-center transition-colors shrink-0"
          title={t('selfStudy.miniMinimize')}
          aria-label={t('selfStudy.miniMinimize')}
        >
          <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>

        {/* Hide / Close Mini Player completely (re-enable anytime in Self-Study tab) */}
        <button
          type="button"
          data-mini-player-close="true"
          onClick={() => {
            setMinimized(false);
            onStopAndClose?.();
          }}
          className="w-7 h-7 rounded-lg hover:bg-rose-500/10 text-[#8C6D5D] hover:text-[#B93440] flex items-center justify-center transition-colors shrink-0"
          title={t('selfStudy.miniClose')}
          aria-label={t('selfStudy.miniClose')}
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
