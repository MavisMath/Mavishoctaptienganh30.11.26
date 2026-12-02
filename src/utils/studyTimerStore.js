import { useSyncExternalStore } from 'react';
import { getLocalTodayDateString } from './storage';

const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

// =========================================================================
// ISOLATED EXTERNAL STORE FOR 1-SECOND TIMERS (Pomodoro + Study Seconds)
// Keeps high-frequency 1-second ticks completely OUTSIDE App.jsx React state
// so only tiny leaf UI components subscribe and re-render!
// =========================================================================

let pomodoroSnapshot = {
  phase: 'focus', // 'focus' | 'break'
  secondsLeft: FOCUS_SECONDS,
  running: false,
};

let studyTimeSnapshot = {
  date: getLocalTodayDateString(),
  actualStudySeconds: 0,
  actualStudyMinutes: 0,
  isPaused: false,
};

const pomodoroListeners = new Set();
const runningListeners = new Set();
const studyTimeListeners = new Set();

let pomodoroIntervalId = 0;
let studyIntervalId = 0;
let isUserBannedFlag = false;
let isMusicPlayingFlag = false;
let hiddenSinceMs = null;
let lastActivityMs = Date.now();
let unsavedStudyTicks = 0;

let callbacks = {
  onPomodoroComplete: null, // (completedPhase: 'focus' | 'break') => void
  onStudyMinuteChange: null, // ({ date, actualStudySeconds, actualStudyMinutes }) => void
  onStudyCheckpointSave: null, // ({ date, actualStudySeconds, actualStudyMinutes }) => void
};

function emitPomodoro(runningChanged = false) {
  for (const listener of pomodoroListeners) listener();
  if (runningChanged) {
    for (const listener of runningListeners) listener();
  }
}

function emitStudyTime() {
  for (const listener of studyTimeListeners) listener();
}

function stopPomodoroInterval() {
  if (pomodoroIntervalId) {
    window.clearInterval(pomodoroIntervalId);
    pomodoroIntervalId = 0;
  }
}

function startPomodoroInterval() {
  stopPomodoroInterval();
  if (!pomodoroSnapshot.running || isUserBannedFlag) return;
  pomodoroIntervalId = window.setInterval(() => {
    if (!pomodoroSnapshot.running || isUserBannedFlag) {
      stopPomodoroInterval();
      return;
    }
    if (pomodoroSnapshot.secondsLeft > 1) {
      pomodoroSnapshot = {
        ...pomodoroSnapshot,
        secondsLeft: pomodoroSnapshot.secondsLeft - 1,
      };
      emitPomodoro(false);
      return;
    }

    // Phase complete!
    const finishedPhase = pomodoroSnapshot.phase;
    const nextPhase = finishedPhase === 'focus' ? 'break' : 'focus';
    const nextSeconds = nextPhase === 'break' ? BREAK_SECONDS : FOCUS_SECONDS;
    pomodoroSnapshot = {
      phase: nextPhase,
      secondsLeft: nextSeconds,
      running: false,
    };
    stopPomodoroInterval();
    emitPomodoro(true);
    callbacks.onPomodoroComplete?.(finishedPhase);
  }, 1000);
}

export function configureStudyTimerCallbacks(nextCallbacks = {}) {
  callbacks = { ...callbacks, ...nextCallbacks };
}

export function setTimerRuntimeFlags({ isBanned, isMusicPlaying } = {}) {
  if (typeof isBanned === 'boolean') {
    isUserBannedFlag = isBanned;
    if (isBanned && pomodoroSnapshot.running) {
      pomodoroSnapshot = { ...pomodoroSnapshot, running: false };
      stopPomodoroInterval();
      emitPomodoro(true);
    }
  }
  if (typeof isMusicPlaying === 'boolean') {
    isMusicPlayingFlag = isMusicPlaying;
  }
}

export function switchPomodoroPhase(phase) {
  const safePhase = phase === 'break' ? 'break' : 'focus';
  const wasRunning = pomodoroSnapshot.running;
  stopPomodoroInterval();
  pomodoroSnapshot = {
    phase: safePhase,
    secondsLeft: safePhase === 'break' ? BREAK_SECONDS : FOCUS_SECONDS,
    running: false,
  };
  emitPomodoro(wasRunning);
}

export function togglePomodoro() {
  if (isUserBannedFlag) return;
  const nextRunning = !pomodoroSnapshot.running;
  pomodoroSnapshot = { ...pomodoroSnapshot, running: nextRunning };
  if (nextRunning) startPomodoroInterval();
  else stopPomodoroInterval();
  emitPomodoro(true);
}

export function resetPomodoro() {
  const wasRunning = pomodoroSnapshot.running;
  stopPomodoroInterval();
  pomodoroSnapshot = {
    ...pomodoroSnapshot,
    secondsLeft: pomodoroSnapshot.phase === 'break' ? BREAK_SECONDS : FOCUS_SECONDS,
    running: false,
  };
  emitPomodoro(wasRunning);
}

export function hydrateStudyTimeFromState({ date, actualStudySeconds = 0, actualStudyMinutes = 0 } = {}) {
  const todayKey = getLocalTodayDateString();
  const safeDate = date === todayKey ? todayKey : todayKey;
  const safeSec =
    date === todayKey
      ? Math.max(0, Math.floor(Number(actualStudySeconds) || 0), Math.floor((Number(actualStudyMinutes) || 0) * 60))
      : 0;
  const safeMin = Math.floor(safeSec / 60);

  if (
    studyTimeSnapshot.date === safeDate &&
    studyTimeSnapshot.actualStudySeconds === safeSec &&
    studyTimeSnapshot.actualStudyMinutes === safeMin
  ) {
    return;
  }
  studyTimeSnapshot = {
    ...studyTimeSnapshot,
    date: safeDate,
    actualStudySeconds: safeSec,
    actualStudyMinutes: safeMin,
  };
  emitStudyTime();
}

export function getStudyTimeSnapshot() {
  return studyTimeSnapshot;
}

export function startStudyTimeTracker() {
  if (typeof window === 'undefined') return () => {};
  if (studyIntervalId) return () => {};

  let lastTouchThrottle = 0;
  const markUserActive = () => {
    const nowMs = Date.now();
    if (nowMs - lastTouchThrottle < 4000) return;
    lastTouchThrottle = nowMs;
    lastActivityMs = nowMs;
    if (!document.hidden && studyTimeSnapshot.isPaused) {
      hiddenSinceMs = null;
      studyTimeSnapshot = { ...studyTimeSnapshot, isPaused: false };
      emitStudyTime();
    }
  };

  const handleVisibility = () => {
    if (document.hidden) {
      hiddenSinceMs = Date.now();
    } else {
      hiddenSinceMs = null;
      lastActivityMs = Date.now();
      if (studyTimeSnapshot.isPaused) {
        studyTimeSnapshot = { ...studyTimeSnapshot, isPaused: false };
        emitStudyTime();
      }
    }
  };

  const handleBeforeUnload = () => {
    callbacks.onStudyCheckpointSave?.(studyTimeSnapshot);
  };

  window.addEventListener('pointerdown', markUserActive, { passive: true });
  window.addEventListener('keydown', markUserActive, { passive: true });
  window.addEventListener('scroll', markUserActive, { passive: true });
  window.addEventListener('mousemove', markUserActive, { passive: true });
  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('beforeunload', handleBeforeUnload);

  unsavedStudyTicks = 0;
  studyIntervalId = window.setInterval(() => {
    if (isUserBannedFlag) return;
    const nowMs = Date.now();
    const todayKey = getLocalTodayDateString();

    const awayOverTwoMin =
      document.hidden && hiddenSinceMs !== null && nowMs - hiddenSinceMs > 120000;
    const idleWhileVisible =
      !document.hidden &&
      nowMs - lastActivityMs > 600000 &&
      !pomodoroSnapshot.running &&
      !isMusicPlayingFlag;

    if (awayOverTwoMin || idleWhileVisible) {
      if (!studyTimeSnapshot.isPaused) {
        studyTimeSnapshot = { ...studyTimeSnapshot, isPaused: true };
        emitStudyTime();
      }
      return;
    }

    const sameDay = studyTimeSnapshot.date === todayKey;
    const baseSec = sameDay ? studyTimeSnapshot.actualStudySeconds : 0;
    const prevMin = sameDay ? studyTimeSnapshot.actualStudyMinutes : -1;
    const nextSec = baseSec + 1;
    const nextMin = Math.floor(nextSec / 60);

    studyTimeSnapshot = {
      date: todayKey,
      actualStudySeconds: nextSec,
      actualStudyMinutes: nextMin,
      isPaused: false,
    };
    emitStudyTime();

    unsavedStudyTicks += 1;
    if (nextMin !== prevMin || !sameDay) {
      unsavedStudyTicks = 0;
      callbacks.onStudyMinuteChange?.(studyTimeSnapshot);
    } else if (unsavedStudyTicks >= 15) {
      unsavedStudyTicks = 0;
      callbacks.onStudyCheckpointSave?.(studyTimeSnapshot);
    }
  }, 1000);

  return () => {
    if (studyIntervalId) {
      window.clearInterval(studyIntervalId);
      studyIntervalId = 0;
    }
    window.removeEventListener('pointerdown', markUserActive);
    window.removeEventListener('keydown', markUserActive);
    window.removeEventListener('scroll', markUserActive);
    window.removeEventListener('mousemove', markUserActive);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('beforeunload', handleBeforeUnload);
  };
}

// =========================================================================
// SURGICAL REACT 18 SUBSCRIPTION HOOKS
// =========================================================================
const subscribePomodoro = (cb) => {
  pomodoroListeners.add(cb);
  return () => pomodoroListeners.delete(cb);
};
const getPomodoroSnap = () => pomodoroSnapshot;

const subscribePomodoroRunning = (cb) => {
  runningListeners.add(cb);
  return () => runningListeners.delete(cb);
};
const getPomodoroRunningSnap = () => pomodoroSnapshot.running;

const subscribeStudyTime = (cb) => {
  studyTimeListeners.add(cb);
  return () => studyTimeListeners.delete(cb);
};
const getStudyTimeSnap = () => studyTimeSnapshot;

export function usePomodoroTimer() {
  return useSyncExternalStore(subscribePomodoro, getPomodoroSnap, getPomodoroSnap);
}

export function usePomodoroRunning() {
  return useSyncExternalStore(
    subscribePomodoroRunning,
    getPomodoroRunningSnap,
    getPomodoroRunningSnap
  );
}

export function useStudyTimeSnapshot() {
  return useSyncExternalStore(subscribeStudyTime, getStudyTimeSnap, getStudyTimeSnap);
}
