/**
 * Synthesized Interactive Sound Effects for MavisStudy (100% Web Audio API — zero external MP3s!)
 *
 * Exports:
 * - isSoundEnabled(), setSoundEnabled(bool), toggleSoundEnabled(), subscribeSoundEnabled(fn)
 * - playClick():   Soft wooden pop/tap when clicking tabs, toolbar buttons, or answer options
 * - playCorrect(): Crisp cheerful ding-dong chime (Duolingo-style) for right answers & flashcards
 * - playWrong():   Warm muted low thud (gentle, never harsh) for wrong answers
 * - playSuccess(): Uplifting celebratory chord arpeggio on completing exercises or roadmap days
 * - playPomodoroBell(): Gentle wind-chime bell for Pomodoro focus/break completion
 */

const SOUND_STORAGE_KEY = 'mavis_sound_effects_enabled_v1';

let sharedAudioCtx = null;
const listeners = new Set();

function readStoredSoundEnabled() {
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === null) return true; // Default ON
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

let soundEnabledCache = readStoredSoundEnabled();

export function isSoundEnabled() {
  return soundEnabledCache;
}

export function setSoundEnabled(enabled) {
  const next = Boolean(enabled);
  soundEnabledCache = next;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, next ? 'true' : 'false');
  } catch {
    // ignore storage quota errors
  }
  listeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore listener errors
    }
  });
  return next;
}

export function toggleSoundEnabled() {
  const next = setSoundEnabled(!soundEnabledCache);
  if (next) {
    // Play a soft wooden tap immediately to confirm sound is now ON
    playClick({ force: true });
  }
  return next;
}

export function subscribeSoundEnabled(callback) {
  if (typeof callback !== 'function') return () => {};
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx,
  {
    freqStart,
    freqEnd = null,
    delay = 0,
    duration = 0.14,
    type = 'sine',
    peakGain = 0.1,
    attack = 0.01,
    lowpassHz = null,
  }
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd && freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  if (lowpassHz) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpassHz, now);
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }

  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.025);
}

let lastClickSoundMs = 0;

/**
 * Soft, pleasant wooden pop/tap when switching tabs, clicking toolbar buttons, or choosing options.
 */
export function playClick({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!force && nowMs - lastClickSoundMs < 55) return; // Prevent double-firing on nested labels
  lastClickSoundMs = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    // Warm wooden body pop (rapid downward pitch drop)
    scheduleTone(ctx, {
      freqStart: 540,
      freqEnd: 265,
      delay: 0,
      duration: 0.048,
      type: 'sine',
      peakGain: 0.085,
      attack: 0.004,
      lowpassHz: 1700,
    });
    // Tiny crisp tactile tap overtone
    scheduleTone(ctx, {
      freqStart: 1120,
      freqEnd: 740,
      delay: 0,
      duration: 0.022,
      type: 'triangle',
      peakGain: 0.032,
      attack: 0.003,
      lowpassHz: 2200,
    });
  } catch {
    // ignore autoplay blocks
  }
}

/**
 * Bright, cheerful two-tone ding-dong (Duolingo-inspired) when answering correctly or completing a card.
 */
export function playCorrect({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    // Note 1: Crisp C5
    scheduleTone(ctx, {
      freqStart: 523.25,
      delay: 0,
      duration: 0.14,
      type: 'triangle',
      peakGain: 0.11,
      attack: 0.008,
    });
    scheduleTone(ctx, {
      freqStart: 1046.5,
      delay: 0,
      duration: 0.11,
      type: 'sine',
      peakGain: 0.035,
      attack: 0.008,
    });
    // Note 2: Bright uplifting E5 -> soft G5 shimmer
    scheduleTone(ctx, {
      freqStart: 659.25,
      delay: 0.085,
      duration: 0.24,
      type: 'triangle',
      peakGain: 0.125,
      attack: 0.008,
    });
    scheduleTone(ctx, {
      freqStart: 1318.5,
      delay: 0.085,
      duration: 0.2,
      type: 'sine',
      peakGain: 0.04,
      attack: 0.01,
    });
  } catch {
    // ignore
  }
}

/**
 * Gentle, rounded muted low thud ("bộp/trầm") — soft and non-jarring on wrong answers.
 */
export function playWrong({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    scheduleTone(ctx, {
      freqStart: 225,
      freqEnd: 155,
      delay: 0,
      duration: 0.14,
      type: 'triangle',
      peakGain: 0.1,
      attack: 0.008,
      lowpassHz: 460,
    });
    scheduleTone(ctx, {
      freqStart: 168,
      freqEnd: 122,
      delay: 0.09,
      duration: 0.19,
      type: 'sine',
      peakGain: 0.11,
      attack: 0.01,
      lowpassHz: 380,
    });
  } catch {
    // ignore
  }
}

/**
 * Joyful short celebratory chord arpeggio when completing an exercise, flashcard run, or roadmap day!
 */
export function playSuccess({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const notes = [
      { freq: 523.25, delay: 0.0, dur: 0.16, gain: 0.11 }, // C5
      { freq: 659.25, delay: 0.09, dur: 0.17, gain: 0.115 }, // E5
      { freq: 783.99, delay: 0.18, dur: 0.2, gain: 0.12 }, // G5
      { freq: 1046.5, delay: 0.27, dur: 0.42, gain: 0.135 }, // C6
    ];
    for (const n of notes) {
      scheduleTone(ctx, {
        freqStart: n.freq,
        delay: n.delay,
        duration: n.dur,
        type: 'triangle',
        peakGain: n.gain,
        attack: 0.01,
      });
    }
    // Soft bell sparkle harmony on final C6 chord
    scheduleTone(ctx, {
      freqStart: 1318.5,
      delay: 0.29,
      duration: 0.36,
      type: 'sine',
      peakGain: 0.045,
      attack: 0.015,
    });
  } catch {
    // ignore
  }
}

/**
 * Gentle wind-chime bell for Pomodoro focus/break completion.
 */
export function playPomodoroBell({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    scheduleTone(ctx, { freqStart: 523.25, delay: 0, duration: 0.42, type: 'sine', peakGain: 0.11 });
    scheduleTone(ctx, { freqStart: 659.25, delay: 0.18, duration: 0.46, type: 'sine', peakGain: 0.1 });
    scheduleTone(ctx, { freqStart: 783.99, delay: 0.36, duration: 0.52, type: 'sine', peakGain: 0.1 });
    scheduleTone(ctx, { freqStart: 1046.5, delay: 0.56, duration: 0.72, type: 'sine', peakGain: 0.11 });
  } catch {
    // ignore
  }
}
