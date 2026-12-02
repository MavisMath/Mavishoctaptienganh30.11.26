import React, { useState, useEffect } from 'react';
import { Play, Pause, Clock, Minimize2, Loader2 } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import LiveClockText from './LiveClockText';
import { usePomodoroTimer } from '../utils/studyTimerStore';

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const ZenPomodoroCountdown = React.memo(function ZenPomodoroCountdown() {
  const { secondsLeft } = usePomodoroTimer();
  return <span>{formatCountdown(secondsLeft)}</span>;
});

/**
 * Ultra-minimal bottom-right frosted pill for Fullscreen Zen Mode:
 * Strictly displays ONLY Clock (HH:MM) + Play/Pause music + Exit button
 * so the user enjoys 98%+ unobstructed living artwork.
 */
export default function ZenWallpaperDock({
  currentTrack,
  isPlaying,
  isLoadingTrack,
  pomodoroRunning,
  onTogglePlayPause,
  onExitZenMode,
}) {
  const { effectiveTheme } = useTheme();
  const { t } = useLanguage();
  const [showPomodoro, setShowPomodoro] = useState(() => Boolean(pomodoroRunning));

  useEffect(() => {
    if (pomodoroRunning) setShowPomodoro(true);
  }, [pomodoroRunning]);

  const isNight = effectiveTheme === 'night';

  const pillStyle = isNight
    ? 'bg-slate-950/75 border-white/[0.12] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
    : 'bg-white/75 border-white/60 text-slate-800 shadow-[0_8px_32px_rgba(31,38,135,0.12)]';

  const dividerStyle = isNight ? 'bg-white/15' : 'bg-black/10';
  const subtleBtn = isNight
    ? 'hover:bg-white/15 text-slate-100'
    : 'hover:bg-black/[0.06] text-slate-800';
  const playBtnStyle = isNight
    ? 'bg-white/15 hover:bg-white/25 text-white'
    : 'bg-slate-900 hover:bg-slate-800 text-white';

  return (
    <div
      data-no-vocab-highlight="true"
      className="fixed bottom-5 right-5 z-[70] pointer-events-none"
    >
      <div
        className={`pointer-events-auto backdrop-blur-sm md:backdrop-blur-xl border rounded-full px-3 py-1.5 inline-flex items-center gap-2 transition-colors duration-300 ${pillStyle}`}
      >
        {/* 1. Isolated Live Clock / Pomodoro Countdown (never re-renders App.jsx!) */}
        <button
          type="button"
          onClick={() => setShowPomodoro((v) => !v)}
          title={t('selfStudy.zenPomodoroToggle')}
          className={`inline-flex items-center gap-1.5 px-1.5 py-1 rounded-full text-xs font-bold font-mono tabular-nums transition-colors active:scale-95 ${subtleBtn}`}
        >
          <Clock className="w-3.5 h-3.5 opacity-75" strokeWidth={1.75} />
          {showPomodoro ? <ZenPomodoroCountdown /> : <LiveClockText />}
        </button>

        <span className={`w-px h-4 ${dividerStyle}`} />

        {/* 2. Single Play / Pause Music Button */}
        <button
          type="button"
          onClick={onTogglePlayPause}
          title={
            currentTrack?.title
              ? `${isPlaying ? t('selfStudy.pause') : t('selfStudy.play')} · ${currentTrack.title}`
              : isPlaying
                ? t('selfStudy.pause')
                : t('selfStudy.play')
          }
          aria-label={isPlaying ? t('selfStudy.pause') : t('selfStudy.play')}
          className={`w-7 h-7 rounded-full flex items-center justify-center transition-all active:scale-95 ${playBtnStyle}`}
        >
          {isLoadingTrack ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5" strokeWidth={1.75} />
          ) : (
            <Play className="w-3.5 h-3.5 ml-0.5" strokeWidth={1.75} />
          )}
        </button>

        <span className={`w-px h-4 ${dividerStyle}`} />

        {/* 3. Compact Exit Button */}
        <button
          type="button"
          onClick={onExitZenMode}
          title={t('selfStudy.zenHintEsc')}
          aria-label={t('selfStudy.zenExitBtn')}
          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors active:scale-95 ${subtleBtn}`}
        >
          <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
