import React, { useEffect, useState } from 'react';

function formatHHMM(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Isolated live HH:MM clock component with its own minute-aligned timer.
 * Never triggers re-renders in parent components (App.jsx / ZenWallpaperDock).
 */
function LiveClockText({ className = '' }) {
  const [clockText, setClockText] = useState(() => formatHHMM());

  useEffect(() => {
    let timeoutId = 0;

    const scheduleNextMinute = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      if (document.hidden) return;
      const now = new Date();
      setClockText(formatHHMM(now));
      const msUntilNextMinute =
        (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 60;
      timeoutId = window.setTimeout(scheduleNextMinute, Math.max(250, msUntilNextMinute));
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (timeoutId) {
          window.clearTimeout(timeoutId);
          timeoutId = 0;
        }
      } else {
        scheduleNextMinute();
      }
    };

    scheduleNextMinute();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return <span className={className}>{clockText}</span>;
}

export default React.memo(LiveClockText);
