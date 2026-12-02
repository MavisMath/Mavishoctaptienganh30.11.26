import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { computeCelestialArcs } from '../utils/skyAtmosphere';

const STORAGE_THEME_KEY = 'mavis_theme_mode_v1';
const STORAGE_BG_STYLE_KEY = 'mavis_bg_style_v1';
const STORAGE_EFFECTS_KEY = 'mavis_ambient_effects_v1';

/**
 * 5 Fixed Time-of-Day Presets + Auto real-time mode:
 * - auto:   Follows real local clock (05:30-17:59 Day, 18:00-05:29 Night)
 * - dawn:   06:00 Sunrise (soft peach-pink morning, day UI)
 * - noon:   11:00 Midday (crystal clear azure sky, bright sun, day UI)
 * - sunset: 17:00 Sunset (honey-amber & rosy clouds, day UI)
 * - dusk:   18:30 Twilight Dusk (sapphire-violet transitioning to night, stars emerging, night UI)
 * - night:  22:00 Deep Night (midnight blue sky, luminous moon & fireflies, night UI)
 */
export const THEME_TIME_PRESETS = [
  { id: 'dawn', hour: 6.0, timeLabel: '06:00', icon: '🌅', uiTheme: 'day', skyPhase: 'dawn' },
  { id: 'noon', hour: 11.0, timeLabel: '11:00', icon: '☀️', uiTheme: 'day', skyPhase: 'midday' },
  { id: 'sunset', hour: 17.0, timeLabel: '17:00', icon: '🌇', uiTheme: 'day', skyPhase: 'sunset' },
  { id: 'dusk', hour: 18.5, timeLabel: '18:30', icon: '🌆', uiTheme: 'night', skyPhase: 'night' },
  { id: 'night', hour: 22.0, timeLabel: '22:00', icon: '🌙', uiTheme: 'night', skyPhase: 'night' },
];

const PRESET_MAP = new Map(THEME_TIME_PRESETS.map((p) => [p.id, p]));
const VALID_MODES = new Set(['auto', ...THEME_TIME_PRESETS.map((p) => p.id)]);
const VALID_BG_STYLES = new Set(['scenic', 'minimal']);

function normalizeThemeMode(raw) {
  const cleaned = String(raw || '').trim().toLowerCase();
  // Backward-compatible migration from previous 'day' preset -> 'noon' (11:00)
  if (cleaned === 'day') return 'noon';
  if (VALID_MODES.has(cleaned)) return cleaned;
  return 'auto';
}

function normalizeBackgroundStyle(raw) {
  const cleaned = String(raw || '').trim().toLowerCase();
  return VALID_BG_STYLES.has(cleaned) ? cleaned : 'scenic';
}

function readInitialThemeMode() {
  try {
    return normalizeThemeMode(localStorage.getItem(STORAGE_THEME_KEY));
  } catch {
    return 'auto';
  }
}

function readInitialBackgroundStyle() {
  try {
    return normalizeBackgroundStyle(localStorage.getItem(STORAGE_BG_STYLE_KEY));
  } catch {
    return 'scenic';
  }
}

function readInitialEffectsEnabled() {
  // Always open ON by default whenever the user visits the app;
  // user can toggle individual effects (Click / Ambient) or turn both OFF anytime.
  return true;
}

/**
 * Resolves 24-hour real-time metadata from a Date object.
 */
export function getTimeOfDayMeta(date = new Date()) {
  const h = date.getHours();
  const m = date.getMinutes();
  const s = date.getSeconds();
  const decimalHour = h + m / 60 + s / 3600;
  const { isDay, sunProgress, moonProgress } = computeCelestialArcs(decimalHour);

  if (isDay && decimalHour < 9.0) {
    return {
      period: 'morning',
      skyPhase: 'dawn',
      icon: '🌅',
      autoTheme: 'day',
      decimalHour,
      dayProgress: sunProgress,
      nightProgress: 0,
    };
  }
  if (isDay && decimalHour < 15.0) {
    return {
      period: h < 11 ? 'morning' : 'noon',
      skyPhase: 'midday',
      icon: '☀️',
      autoTheme: 'day',
      decimalHour,
      dayProgress: sunProgress,
      nightProgress: 0,
    };
  }
  if (isDay) {
    return {
      period: 'afternoon',
      skyPhase: 'sunset',
      icon: '🌇',
      autoTheme: 'day',
      decimalHour,
      dayProgress: sunProgress,
      nightProgress: 0,
    };
  }
  return {
    period: h >= 18 && h < 21 ? 'evening' : 'night',
    skyPhase: 'night',
    icon: h >= 18 && h < 20 ? '🌆' : '🌙',
    autoTheme: 'night',
    decimalHour,
    dayProgress: 0,
    nightProgress: moonProgress,
  };
}

export function resolveEffectiveTheme(themeMode, date = new Date()) {
  const mode = normalizeThemeMode(themeMode);
  const preset = PRESET_MAP.get(mode);
  if (preset) return preset.uiTheme;
  return getTimeOfDayMeta(date).autoTheme;
}

export function resolveEffectiveSkyPhase(themeMode, date = new Date()) {
  const mode = normalizeThemeMode(themeMode);
  const preset = PRESET_MAP.get(mode);
  if (preset) return preset.skyPhase;
  return getTimeOfDayMeta(date).skyPhase;
}

/**
 * Resolves the effective 24h decimal hour driving the sky painting:
 * - 'auto' -> live real-time local hour
 * - Fixed preset ('dawn' 6.0 | 'noon' 11.0 | 'sunset' 17.0 | 'dusk' 18.5 | 'night' 22.0)
 */
export function resolveEffectiveDecimalHour(themeMode, date = new Date()) {
  const mode = normalizeThemeMode(themeMode);
  const preset = PRESET_MAP.get(mode);
  if (preset) return preset.hour;
  return getTimeOfDayMeta(date).decimalHour;
}

export function getThemeModeIcon(themeMode) {
  const mode = normalizeThemeMode(themeMode);
  const preset = PRESET_MAP.get(mode);
  return preset ? preset.icon : '🕒';
}

const ThemeContext = createContext({
  themeMode: 'auto',
  backgroundStyle: 'scenic',
  bgMotionEnabled: true,
  minimalWavesEnabled: true,
  effectiveTheme: 'day',
  skyPhase: 'midday',
  effectiveDecimalHour: 11.0,
  effectsEnabled: true,
  anyVisualMotionEnabled: true,
  ambientEffectsEnabled: true,
  clickEffectsEnabled: true,
  setBackgroundStyle: () => {},
  setBgMotionEnabled: () => {},
  toggleBgMotion: () => {},
  setMinimalWavesEnabled: () => {},
  toggleMinimalWaves: () => {},
  setAmbientEffectsEnabled: () => {},
  setClickEffectsEnabled: () => {},
  toggleAmbientEffects: () => {},
  toggleClickEffects: () => {},
  setAllEffects: () => {},
  setAllVisualEffects: () => {},
  setEffectsEnabled: () => {},
  toggleEffectsEnabled: () => {},
  setThemeMode: () => {},
  now: new Date(),
  timeMeta: getTimeOfDayMeta(new Date()),
});

export function ThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(readInitialThemeMode);
  const [backgroundStyle, setBackgroundStyleState] = useState(readInitialBackgroundStyle);
  const [bgMotionEnabled, setBgMotionEnabledState] = useState(readInitialEffectsEnabled);
  const [minimalWavesEnabled, setMinimalWavesEnabledState] = useState(readInitialEffectsEnabled);
  const [ambientEffectsEnabled, setAmbientEffectsEnabledState] = useState(
    readInitialEffectsEnabled
  );
  const [clickEffectsEnabled, setClickEffectsEnabledState] = useState(
    readInitialEffectsEnabled
  );
  const [now, setNow] = useState(() => new Date());

  // Minute-aligned clock tick (60x fewer updates than 1s interval; pauses while tab is hidden!)
  // The navbar HH:MM display has its own isolated <LiveClockText /> component so App.jsx never re-renders every second.
  useEffect(() => {
    let timeoutId = 0;

    const scheduleNextMinute = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      if (document.hidden) return;
      const current = new Date();
      setNow(current);
      const msUntilNextMinute =
        (60 - current.getSeconds()) * 1000 - current.getMilliseconds() + 120;
      timeoutId = window.setTimeout(scheduleNextMinute, Math.max(500, msUntilNextMinute));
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

  const setThemeMode = useCallback((nextMode) => {
    const normalized = normalizeThemeMode(nextMode);
    setThemeModeState(normalized);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, normalized);
    } catch {
      // ignore
    }
  }, []);

  const setBackgroundStyle = useCallback((nextStyle) => {
    const normalized = normalizeBackgroundStyle(nextStyle);
    setBackgroundStyleState(normalized);
    try {
      localStorage.setItem(STORAGE_BG_STYLE_KEY, normalized);
    } catch {
      // ignore
    }
  }, []);

  const setBgMotionEnabled = useCallback((nextValue) => {
    setBgMotionEnabledState(Boolean(nextValue));
  }, []);

  const toggleBgMotion = useCallback(() => {
    setBgMotionEnabledState((prev) => !prev);
  }, []);

  const setMinimalWavesEnabled = useCallback((nextValue) => {
    setMinimalWavesEnabledState(Boolean(nextValue));
  }, []);

  const toggleMinimalWaves = useCallback(() => {
    setMinimalWavesEnabledState((prev) => !prev);
  }, []);

  const setAmbientEffectsEnabled = useCallback((nextValue) => {
    setAmbientEffectsEnabledState(Boolean(nextValue));
  }, []);

  const setClickEffectsEnabled = useCallback((nextValue) => {
    setClickEffectsEnabledState(Boolean(nextValue));
  }, []);

  const toggleAmbientEffects = useCallback(() => {
    setAmbientEffectsEnabledState((prev) => !prev);
  }, []);

  const toggleClickEffects = useCallback(() => {
    setClickEffectsEnabledState((prev) => !prev);
  }, []);

  const setAllEffects = useCallback((nextValue) => {
    const enabled = Boolean(nextValue);
    setAmbientEffectsEnabledState(enabled);
    setClickEffectsEnabledState(enabled);
    try {
      localStorage.setItem(STORAGE_EFFECTS_KEY, enabled ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, []);

  // Master visual switch (used in Mobile Quick Settings: when OFF, background + all effects freeze 100%!)
  const setAllVisualEffects = useCallback((nextValue) => {
    const enabled = Boolean(nextValue);
    setBgMotionEnabledState(enabled);
    setMinimalWavesEnabledState(enabled);
    setAmbientEffectsEnabledState(enabled);
    setClickEffectsEnabledState(enabled);
    try {
      localStorage.setItem(STORAGE_EFFECTS_KEY, enabled ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, []);

  const effectsEnabled = ambientEffectsEnabled || clickEffectsEnabled;
  const anyVisualMotionEnabled =
    (backgroundStyle === 'minimal' ? minimalWavesEnabled : bgMotionEnabled) ||
    ambientEffectsEnabled ||
    clickEffectsEnabled;

  const toggleEffectsEnabled = useCallback(() => {
    const next = !(ambientEffectsEnabled || clickEffectsEnabled);
    setAllEffects(next);
  }, [ambientEffectsEnabled, clickEffectsEnabled, setAllEffects]);

  const timeMeta = useMemo(() => getTimeOfDayMeta(now), [now]);
  const effectiveTheme = useMemo(
    () => resolveEffectiveTheme(themeMode, now),
    [themeMode, now]
  );
  const skyPhase = useMemo(
    () => resolveEffectiveSkyPhase(themeMode, now),
    [themeMode, now]
  );
  const effectiveDecimalHour = useMemo(
    () => resolveEffectiveDecimalHour(themeMode, now),
    [themeMode, now]
  );

  // Apply data-theme, Tailwind `.dark` class, data-sky-phase & data-bg-style cleanly on <html>
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', effectiveTheme);
      document.documentElement.classList.toggle('dark', effectiveTheme === 'night');
      document.documentElement.setAttribute('data-sky-phase', skyPhase);
      document.documentElement.setAttribute('data-bg-style', backgroundStyle);
    }
  }, [effectiveTheme, skyPhase, backgroundStyle]);

  const value = useMemo(
    () => ({
      themeMode,
      backgroundStyle,
      bgMotionEnabled,
      minimalWavesEnabled,
      effectiveTheme,
      skyPhase,
      effectiveDecimalHour,
      effectsEnabled,
      anyVisualMotionEnabled,
      ambientEffectsEnabled,
      clickEffectsEnabled,
      setBackgroundStyle,
      setBgMotionEnabled,
      toggleBgMotion,
      setMinimalWavesEnabled,
      toggleMinimalWaves,
      setAmbientEffectsEnabled,
      setClickEffectsEnabled,
      toggleAmbientEffects,
      toggleClickEffects,
      setAllEffects,
      setAllVisualEffects,
      setEffectsEnabled: setAllEffects,
      toggleEffectsEnabled,
      setThemeMode,
      now,
      timeMeta,
    }),
    [
      themeMode,
      backgroundStyle,
      bgMotionEnabled,
      minimalWavesEnabled,
      effectiveTheme,
      skyPhase,
      effectiveDecimalHour,
      effectsEnabled,
      anyVisualMotionEnabled,
      ambientEffectsEnabled,
      clickEffectsEnabled,
      setBackgroundStyle,
      setBgMotionEnabled,
      toggleBgMotion,
      setMinimalWavesEnabled,
      toggleMinimalWaves,
      setAmbientEffectsEnabled,
      setClickEffectsEnabled,
      toggleAmbientEffects,
      toggleClickEffects,
      setAllEffects,
      setAllVisualEffects,
      toggleEffectsEnabled,
      setThemeMode,
      now,
      timeMeta,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
