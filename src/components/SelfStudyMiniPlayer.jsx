import React, { useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
  Headphones,
  ChevronDown,
  ChevronUp,
  Music2,
  Repeat,
  Repeat1,
  ListMusic,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getYoutubeThumbnail } from '../data/studyMusicCatalog';
import Tooltip from './Tooltip';

function formatMiniPomo(sec) {
  const safe = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export default function SelfStudyMiniPlayer({
  visible,
  currentTrack,
  isPlaying,
  isMuted,
  repeatMode,
  pomodoroRunning,
  pomodoroPhase,
  pomodoroSecondsLeft,
  onTogglePlayPause,
  onPrevTrack,
  onNextTrack,
  onToggleMute,
  onCycleRepeatMode,
  onOpenSelfStudy,
  onStopAndClose,
}) {
  const { t } = useLanguage();
  const [isMinimized, setIsMinimized] = useState(false);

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

  // Collapsed Circular Floating Music Orb at bottom-left (keeps music playing smoothly!)
  if (isMinimized) {
    return (
      <div
        data-no-vocab-highlight="true"
        className="fixed bottom-[calc(74px+env(safe-area-inset-bottom,0px))] md:bottom-4 left-3 md:left-4 z-40 flex items-center gap-1.5 animate-pop-in"
      >
        <Tooltip
          content={`${currentTrack.title}${pomodoroRunning ? ` · ${formatMiniPomo(pomodoroSecondsLeft)}` : ''} — ${t('selfStudy.miniExpand')}`}
          position="right"
          wide
        >
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            aria-label={t('selfStudy.miniExpand')}
            className="relative w-11 h-11 rounded-full card-pastel hover:scale-105 active:scale-95 transition-transform flex items-center justify-center text-[#5C4033]"
          >
            <Music2
              className={`w-4.5 h-4.5 ${isPlaying ? 'animate-spin-slow text-[#D97A87]' : 'opacity-70'}`}
              strokeWidth={1.75}
            />
            {isPlaying && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white/90 animate-pulse" />
            )}
          </button>
        </Tooltip>

        <Tooltip content={t('selfStudy.miniExpand')} position="top">
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            aria-label={t('selfStudy.miniExpand')}
            className="w-7 h-7 rounded-full card-pastel text-[#5C4033] flex items-center justify-center hover:scale-105 transition-transform"
          >
            <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </Tooltip>
      </div>
    );
  }

  return (
    <div
      data-no-vocab-highlight="true"
      className="fixed bottom-[calc(74px+env(safe-area-inset-bottom,0px))] md:bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-24px)] max-w-md rounded-2xl card-pastel px-3 py-2 flex items-center gap-2.5 animate-pop-in"
    >
      {/* Thumbnail + Jump to Self-Study */}
      <Tooltip content={t('selfStudy.miniOpenHub')} position="top">
        <button
          type="button"
          onClick={onOpenSelfStudy}
          className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 group shadow-sm"
        >
          <img
            src={getYoutubeThumbnail(currentTrack.videoId)}
            alt={currentTrack.title}
            className="w-full h-full object-cover"
          />
          {isPlaying && (
            <span className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-white animate-pulse" />
          )}
        </button>
      </Tooltip>

      {/* Track Title + Optional Live Pomodoro Pill */}
      <button
        type="button"
        onClick={onOpenSelfStudy}
        className="flex-1 min-w-0 text-left"
        title={t('selfStudy.miniOpenHub')}
      >
        <div className="text-xs font-bold text-[#5C4033] truncate leading-tight">
          {currentTrack.title}
        </div>
        <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-medium text-[#8C6D5D]">
          <Headphones className="w-3 h-3 text-[#D97A87] shrink-0" strokeWidth={1.75} />
          <span className="truncate">{currentTrack.artist}</span>
          {pomodoroRunning && (
            <span className="px-1.5 py-0.5 rounded-full glass-inset text-[#8F6500] font-mono font-bold shrink-0">
              {pomodoroPhase === 'focus' ? 'Focus' : 'Break'} {formatMiniPomo(pomodoroSecondsLeft)}
            </span>
          )}
        </div>
      </button>

      {/* Compact Controls + Minimize + Close */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onPrevTrack}
          className="p-1.5 rounded-xl hover:bg-black/[0.05] text-[#5C4033] transition-colors"
          title={t('selfStudy.prevTrack')}
        >
          <SkipBack className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onTogglePlayPause}
          className="w-8 h-8 rounded-xl bg-[#5C4033] text-[#FFFDF5] flex items-center justify-center hover:opacity-90 transition-opacity"
          title={isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}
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
          className="p-1.5 rounded-xl hover:bg-black/[0.05] text-[#5C4033] transition-colors"
          title={t('selfStudy.nextTrack')}
        >
          <SkipForward className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onCycleRepeatMode}
          className="p-1.5 rounded-xl hover:bg-black/[0.05] text-[#7D5D4E] transition-colors"
          title={repeatTitle}
        >
          <RepeatIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          className="p-1.5 rounded-xl hover:bg-black/[0.05] text-[#5C4033] hidden sm:inline-flex transition-colors"
          title={t('selfStudy.volume')}
        >
          {isMuted ? (
            <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} />
          ) : (
            <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          )}
        </button>

        {/* Minimize to floating bottom-left music orb (keeps music playing!) */}
        <Tooltip content={t('selfStudy.miniMinimize')} position="top">
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            className="p-1.5 rounded-xl hover:bg-black/[0.05] text-[#7D5D4E] hover:text-[#5C4033] transition-colors"
            aria-label={t('selfStudy.miniMinimize')}
          >
            <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </Tooltip>

        {/* Stop music & close Mini Player */}
        <Tooltip content={t('selfStudy.miniClose')} position="top">
          <button
            type="button"
            onClick={() => {
              setIsMinimized(false);
              onStopAndClose?.();
            }}
            className="p-1.5 rounded-xl hover:bg-rose-500/10 text-[#8C6D5D] hover:text-[#B93440] transition-colors"
            aria-label={t('selfStudy.miniClose')}
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
