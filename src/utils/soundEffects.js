/**
 * Synthesized Interactive Sound Effects for Thamie Study (100% Web Audio API — Duolingo-inspired!)
 *
 * Audio Signal Chain:
 *   Oscillators -> Voice Gain -> Dry Bus ----------------------+
 *                             -> Delay (85ms, feedback 0.20) -> Wet Gain -> DynamicsCompressor -> Destination
 *
 * Exports:
 * - isSoundEnabled(), setSoundEnabled(bool), toggleSoundEnabled(), subscribeSoundEnabled(fn)
 * - unlockAudioContext(), installAudioAutoUnlock()
 * - playTap()         (alias: playClick)        — Crisp bouncy "bloop/pop" (triangle+sine 380Hz->620Hz, 55ms, ~0.35 gain)
 * - playSuccess()     (alias: playCorrect)      — Bright 3-note triad C5->E5->G5 ringing 0.35s (~0.45 gain)
 * - playError()       (alias: playWrong)        — 2 rounded warm low notes 280Hz->210Hz (~0.38 gain)
 * - playCelebration()                           — Sparkling arpeggio C5->E5->G5->C6 ringing 0.6s (~0.45 gain)
 * - playPomodoroBell()                          — Bright completion chime (playSuccess)
 */

const SOUND_STORAGE_KEY = 'mavis_sound_effects_enabled_v1';
const ENGINE_GLOBAL_KEY = '__THAMIE_SOUND_ENGINE_V2__';

function readStoredSoundEnabled() {
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === null) return true; // Default ON when not saved yet
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

function getEngineState() {
  const root = typeof globalThis !== 'undefined' ? globalThis : {};
  if (!root[ENGINE_GLOBAL_KEY]) {
    root[ENGINE_GLOBAL_KEY] = {
      audioCtx: null,
      masterBus: null, // { input, compressor, delay, feedback, wet }
      unlockListenersInstalled: false,
      listeners: new Set(),
      soundEnabled: readStoredSoundEnabled(),
      lastTapSoundMs: 0,
      lastFeedbackSoundMs: 0,
    };
  }
  return root[ENGINE_GLOBAL_KEY];
}

export function isSoundEnabled() {
  return getEngineState().soundEnabled;
}

export function setSoundEnabled(enabled) {
  const state = getEngineState();
  const next = Boolean(enabled);
  state.soundEnabled = next;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, next ? 'true' : 'false');
  } catch {
    // ignore storage quota errors
  }
  state.listeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore listener errors
    }
  });
  return next;
}

export function subscribeSoundEnabled(callback) {
  if (typeof callback !== 'function') return () => {};
  const state = getEngineState();
  state.listeners.add(callback);
  return () => state.listeners.delete(callback);
}

/**
 * Lazily builds the shared AudioContext + Master DynamicsCompressor + 85ms Echo Delay bus.
 */
function ensureAudioGraph() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;

  const state = getEngineState();
  if (!state.audioCtx) {
    state.audioCtx = new Ctx();
  }

  if (!state.masterBus) {
    const ctx = state.audioCtx;

    // Input bus where all voices connect
    const input = ctx.createGain();
    input.gain.setValueAtTime(1.0, ctx.currentTime);

    // Punchy DynamicsCompressor so sounds stay loud, lively, and never clip
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.004, ctx.currentTime);
    compressor.release.setValueAtTime(0.14, ctx.currentTime);

    // Subtle 85ms stereo-like room echo (feedback 0.2) for crisp Duolingo bounce & resonance
    const delay = ctx.createDelay(0.5);
    delay.delayTime.setValueAtTime(0.085, ctx.currentTime);

    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(0.2, ctx.currentTime);

    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(3400, ctx.currentTime);

    const wet = ctx.createGain();
    wet.gain.setValueAtTime(0.28, ctx.currentTime);

    // Dry path: input -> compressor -> destination
    input.connect(compressor);

    // Wet echo loop: input -> delay -> echoFilter -> feedback -> delay, and echoFilter -> wet -> compressor
    input.connect(delay);
    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(wet);
    wet.connect(compressor);

    compressor.connect(ctx.destination);

    state.masterBus = { input, compressor, delay, feedback, wet };
  }

  return { ctx: state.audioCtx, bus: state.masterBus };
}

/**
 * Unlocks & resumes the Web Audio API context immediately on the first user gesture
 * (works across iOS Safari, Android Chrome, macOS, and Windows).
 */
export function unlockAudioContext() {
  const graph = ensureAudioGraph();
  if (!graph) return null;
  const { ctx } = graph;
  try {
    if (ctx.state === 'suspended') {
      const resumePromise = ctx.resume();
      if (resumePromise && typeof resumePromise.catch === 'function') {
        resumePromise.catch(() => {});
      }
    }
    // Silent 1-sample buffer trick guarantees instant iOS Safari unlock on first touch
    const silentBuffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silentBuffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // ignore autoplay quirks
  }
  return graph;
}

/**
 * Installs one-time window `pointerdown` and `keydown` listeners so the very first tap/key
 * anywhere on the page unlocks AudioContext automatically (no toggling speaker needed!).
 */
export function installAudioAutoUnlock() {
  if (typeof window === 'undefined') return;
  const state = getEngineState();
  if (state.unlockListenersInstalled) return;
  state.unlockListenersInstalled = true;

  const detach = () => {
    window.removeEventListener('pointerdown', handleFirstGesture, true);
    window.removeEventListener('keydown', handleFirstGesture, true);
  };

  const handleFirstGesture = (e) => {
    // Ignore pure modifier keys (e.g. Shift / Alt+Tab) which do not trigger browser audio activation
    if (
      e?.type === 'keydown' &&
      (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta')
    ) {
      return;
    }

    const graph = unlockAudioContext();
    if (!graph) {
      detach();
      return;
    }

    const { ctx } = graph;
    if (ctx.state === 'running') {
      detach();
      return;
    }

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') detach();
        })
        .catch(() => {});
    }
  };

  window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
}

// Automatically attach unlock listener as soon as module loads in browser
installAudioAutoUnlock();

/**
 * Runs a sound synthesis callback once the AudioContext is guaranteed running
 * (prevents swallowed first-tap audio when ctx was still suspended!).
 */
function withReadyAudio(playFn) {
  const graph = ensureAudioGraph();
  if (!graph) return;
  const { ctx, bus } = graph;

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        try {
          playFn(ctx, bus);
        } catch {
          // ignore
        }
      })
      .catch(() => {});
    return;
  }

  try {
    playFn(ctx, bus);
  } catch {
    // ignore
  }
}

function scheduleVoice(
  ctx,
  bus,
  {
    freqStart,
    freqEnd = null,
    delay = 0,
    duration = 0.14,
    type = 'triangle',
    peakGain = 0.35,
    attack = 0.005,
    lowpassHz = null,
    useEcho = true,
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

  // Route through full compressor + echo bus (or straight to compressor when dry)
  gain.connect(useEcho ? bus.input : bus.compressor);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function nowPerfMs() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * 1. playTap(): Crisp, bouncy Duolingo "bloop/pop" for buttons, tabs, options & flipping cards.
 *    Triangle + Sine layered sweep 380Hz -> 620Hz in 55ms (total gain ~0.35).
 */
export function playTap({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  const state = getEngineState();
  const nowMs = nowPerfMs();
  // Avoid double-firing on nested labels or right on top of playSuccess / playError / playCelebration
  if (!force && (nowMs - state.lastTapSoundMs < 55 || nowMs - state.lastFeedbackSoundMs < 140)) {
    return;
  }
  state.lastTapSoundMs = nowMs;

  withReadyAudio((ctx, bus) => {
    // Primary bouncy triangle sweep: 380Hz -> 620Hz in 55ms
    scheduleVoice(ctx, bus, {
      freqStart: 380,
      freqEnd: 620,
      delay: 0,
      duration: 0.055,
      type: 'triangle',
      peakGain: 0.22,
      attack: 0.004,
      lowpassHz: 3200,
    });
    // Smooth sine core body sweep: 380Hz -> 620Hz in 55ms (combined ~0.35 gain)
    scheduleVoice(ctx, bus, {
      freqStart: 380,
      freqEnd: 620,
      delay: 0,
      duration: 0.055,
      type: 'sine',
      peakGain: 0.14,
      attack: 0.004,
    });
  });
}

/**
 * 2. playSuccess(): Bright, cheerful 3-note major chord C5 -> E5 -> G5 ringing 0.35s (gain ~0.45)
 *    for right answers, flashcard matches, and completing Pomodoro sessions.
 */
export function playSuccess({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  getEngineState().lastFeedbackSoundMs = nowPerfMs();

  withReadyAudio((ctx, bus) => {
    const triad = [
      { freq: 523.25, delay: 0.0, dur: 0.35, triGain: 0.26, sineGain: 0.16 }, // C5
      { freq: 659.25, delay: 0.075, dur: 0.35, triGain: 0.27, sineGain: 0.17 }, // E5
      { freq: 783.99, delay: 0.15, dur: 0.35, triGain: 0.28, sineGain: 0.18 }, // G5
    ];
    for (const n of triad) {
      scheduleVoice(ctx, bus, {
        freqStart: n.freq,
        delay: n.delay,
        duration: n.dur,
        type: 'triangle',
        peakGain: n.triGain,
        attack: 0.008,
        lowpassHz: 4200,
      });
      scheduleVoice(ctx, bus, {
        freqStart: n.freq,
        delay: n.delay,
        duration: n.dur,
        type: 'sine',
        peakGain: n.sineGain,
        attack: 0.008,
      });
    }
  });
}

/**
 * 3. playError(): Two warm, rounded low notes 280Hz -> 210Hz (gain ~0.38) for wrong answers.
 */
export function playError({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  getEngineState().lastFeedbackSoundMs = nowPerfMs();

  withReadyAudio((ctx, bus) => {
    // Note 1: warm rounded 280Hz
    scheduleVoice(ctx, bus, {
      freqStart: 280,
      freqEnd: 258,
      delay: 0,
      duration: 0.14,
      type: 'triangle',
      peakGain: 0.22,
      attack: 0.008,
      lowpassHz: 920,
    });
    scheduleVoice(ctx, bus, {
      freqStart: 280,
      freqEnd: 258,
      delay: 0,
      duration: 0.14,
      type: 'sine',
      peakGain: 0.16,
      attack: 0.008,
    });
    // Note 2: deeper rounded 210Hz
    scheduleVoice(ctx, bus, {
      freqStart: 210,
      freqEnd: 196,
      delay: 0.105,
      duration: 0.22,
      type: 'triangle',
      peakGain: 0.23,
      attack: 0.009,
      lowpassHz: 780,
    });
    scheduleVoice(ctx, bus, {
      freqStart: 210,
      freqEnd: 196,
      delay: 0.105,
      duration: 0.22,
      type: 'sine',
      peakGain: 0.16,
      attack: 0.009,
    });
  });
}

/**
 * 4. playCelebration(): Joyful sparkling arpeggio C5 -> E5 -> G5 -> C6 ringing 0.6s
 *    when finishing an exercise, flashcard round, or roadmap day!
 */
export function playCelebration({ force = false } = {}) {
  if (!force && !isSoundEnabled()) return;
  getEngineState().lastFeedbackSoundMs = nowPerfMs();

  withReadyAudio((ctx, bus) => {
    const arpeggio = [
      { freq: 523.25, delay: 0.0, dur: 0.24, triGain: 0.25, sineGain: 0.16 }, // C5
      { freq: 659.25, delay: 0.085, dur: 0.26, triGain: 0.26, sineGain: 0.17 }, // E5
      { freq: 783.99, delay: 0.17, dur: 0.30, triGain: 0.27, sineGain: 0.18 }, // G5
      { freq: 1046.5, delay: 0.255, dur: 0.60, triGain: 0.29, sineGain: 0.19 }, // C6 (rings 0.6s!)
    ];
    for (const n of arpeggio) {
      scheduleVoice(ctx, bus, {
        freqStart: n.freq,
        delay: n.delay,
        duration: n.dur,
        type: 'triangle',
        peakGain: n.triGain,
        attack: 0.008,
        lowpassHz: 5200,
      });
      scheduleVoice(ctx, bus, {
        freqStart: n.freq,
        delay: n.delay,
        duration: n.dur,
        type: 'sine',
        peakGain: n.sineGain,
        attack: 0.008,
      });
    }
    // Delicate bell shimmer harmonic over final C6
    scheduleVoice(ctx, bus, {
      freqStart: 1567.98, // G6 sparkle
      delay: 0.28,
      duration: 0.52,
      type: 'sine',
      peakGain: 0.09,
      attack: 0.015,
    });
  });
}

export function toggleSoundEnabled() {
  const next = setSoundEnabled(!getEngineState().soundEnabled);
  if (next) {
    unlockAudioContext();
    playTap({ force: true });
  }
  return next;
}

// Backward-compatible aliases so existing callers work seamlessly
export const playClick = playTap;
export const playCorrect = playSuccess;
export const playWrong = playError;
export const playPomodoroBell = playSuccess;
