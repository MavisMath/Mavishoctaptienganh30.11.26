// Web Speech API Pronunciation (delegated to 3-language speechHelper.js) + Web Audio API Gamified Sound Effects

import {
  SUPPORTED_LANGUAGES,
  LANG_META,
  detectCardLang,
  detectSpeechLang,
  resolveSpeechLocale,
  pickBestVoice,
  speakText,
  speakVocabulary,
  stripFrenchArticle,
} from './speechHelper.js';
import {
  isSoundEnabled,
  playTap,
  playSuccess,
  playError,
  playCelebration,
} from './soundEffects.js';

export {
  SUPPORTED_LANGUAGES,
  LANG_META,
  detectCardLang,
  detectSpeechLang,
  resolveSpeechLocale,
  pickBestVoice,
  speakText,
  speakVocabulary,
  stripFrenchArticle,
};

export function playGameSound(kind = 'correct', muted = false) {
  if (muted || !isSoundEnabled()) return;
  if (kind === 'tap') {
    playTap();
  } else if (kind === 'correct' || kind === 'match' || kind === 'pomodoro_bell') {
    playSuccess();
  } else if (kind === 'wrong') {
    playError();
  } else if (kind === 'win') {
    playCelebration();
  }
}

export function stripToneAndDiacritics(str) {
  return String(str || '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .replace(/[’‘`´]/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\u4e00-\u9fff\s'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
