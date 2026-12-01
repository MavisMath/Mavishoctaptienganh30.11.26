import React, { useState, useEffect } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Clock,
  Music2,
  Minimize2,
  Loader2,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatClock(dateObj) {
  const d = dateObj instanceof Date ? dateObj : new Date();
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default function ZenWallpaperDock({
  currentTrack,
  isPlaying,
  isLoadingTrack,
  pomodoroPhase,
  pomodoroSecondsLeft,
  pomodoroRunning,
  onTogglePlayPause,
  onPrevTrack,
  onNextTrack,
  onTogglePomodoro,
  onExitZenMode,
}) {
  const { effectiveTheme, now, timeMeta } = useTheme();
  const { t } = useLanguage();
  const [showPomodoro, setShowPomodoro] = useState(() => Boolean(pomodoroRunning));

  // Automatically show Pomodoro countdown when user starts it
  useEffect(() => {
    if (pomodoroRunning) setShowPomodoro(true);
  }, [pomodoroRunning]);

  const isNight = effectiveTheme === 'night';

  const dockShell = isNight
    ? 'bg-[#121933]/65 border-[#95B2F0]/35 text-[#F6EFE6] shadow-[0_12px_36px_rgba(4,8,24,0.55)]'
    : 'bg-white/65 border-white/85 text-[#4A352A] shadow-[0_12px_32px_rgba(42,72,96,0.2)]';

  const subtleDivider = isNight ? 'bg-white/15' : 'bg-[#5C4033]/15';
  const subText = isNight ? 'text-[#C8D4F0]' : 'text-[#6A5144]';
  const iconBtn = isNight
    ? 'hover:bg-white/15 text-[#F6EFE6]'
    : 'hover:bg-white/80 text-[#4A352A]';
  const playBtn = isNight
    ? 'bg-[#FFE28A]/90 hover:bg-[#FFE28A] text-[#2A2018]'
    : 'bg-[#FADADD]/95 hover:bg-[#F7C7CD] text-[#4A352A] border border-[#E6B0B8]';
  const exitBtn = isNight
    ? 'bg-white/10 hover:bg-[#FF8B94]/25 border border-white/20 text-[#FFF4EA]'
    : 'bg-white/75 hover:bg-[#FCE8EA] border border-[#E8C8CD] text-[#5C4033]';

  return (
    <div
      data-no-vocab-highlight="true"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-[70] flex justify-end pointer-events-none"
    >
      <div
        className={`pointer-events-auto backdrop-blur-xl border rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 sm:gap-3 max-w-full transition-colors duration-300 ${dockShell}`}
      >
        {/* 1. Real-Time Clock / Pomodoro Toggle Pill */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowPomodoro((v) => !v)}
            title={t('selfStudy.zenPomodoroToggle')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-black tabular-nums transition-colors ${iconBtn}`}
          >
            {showPomodoro ? (
              <>
                <span>{pomodoroPhase === 'break' ? '☕' : '🍅'}</span>
                <span className="text-sm">{formatCountdown(pomodoroSecondsLeft)}</span>
              </>
            ) : (
              <>
                <Clock className="w-3.5 h-3.5 opacity-80" />
                <span className="text-sm">{formatClock(now)}</span>
                <span className="text-xs opacity-85">{timeMeta?.icon || ''}</span>
              </>
            )}
          </button>

          {showPomodoro && (
            <button
              type="button"
              onClick={onTogglePomodoro}
              title={pomodoroRunning ? t('selfStudy.pomoPause') : t('selfStudy.pomoStart')}
              className={`p-1.5 rounded-lg transition-colors ${iconBtn}`}
            >
              {pomodoroRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        <span className={`hidden sm:inline-block w-px h-6 ${subtleDivider}`} />

        {/* 2. Compact Study Music Controls */}
        <div className="flex items-center gap-1.5 min-w-0">
          <Music2 className={`w-3.5 h-3.5 shrink-0 ${isPlaying ? 'animate-pulse text-[#E07A8B]' : 'opacity-65'}`} />
          <span
            className={`text-[11px] font-extrabold truncate max-w-[110px] sm:max-w-[155px] ${subText}`}
            title={currentTrack?.title || t('selfStudy.zenNoTrack')}
          >
            {currentTrack?.title || t('selfStudy.zenNoTrack')}
          </span>

          <div className="flex items-center gap-0.5 ml-1">
            <button
              type="button"
              onClick={onPrevTrack}
              title={t('selfStudy.prevTrack')}
              className={`p-1.5 rounded-lg transition-colors ${iconBtn}`}
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onTogglePlayPause}
              title={isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-all shadow-sm ${playBtn}`}
            >
              {isLoadingTrack ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNextTrack}
              title={t('selfStudy.nextTrack')}
              className={`p-1.5 rounded-lg transition-colors ${iconBtn}`}
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <span className={`hidden sm:inline-block w-px h-6 ${subtleDivider}`} />

        {/* 3. Exit Fullscreen Zen Mode Button */}
        <button
          type="button"
          onClick={onExitZenMode}
          title={t('selfStudy.zenHintEsc')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors shrink-0 ${exitBtn}`}
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>{t('selfStudy.zenExitBtn')}</span>
        </button>
      </div>
    </div>
  );
}
