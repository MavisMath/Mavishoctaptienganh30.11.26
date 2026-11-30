// Web Speech API Pronunciation + Web Audio API Gamified Sound Effects

export function detectSpeechLang(text) {
  const s = String(text || '');
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh-CN';
  if (/[\u3040-\u30ff]/.test(s)) return 'ja-JP';
  if (/[\uac00-\ud7af]/.test(s)) return 'ko-KR';
  if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(s)) {
    return 'vi-VN';
  }
  return 'en-US';
}

export function speakVocabulary(text, { rate = 0.95, lang = null } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const cleaned = String(text || '').trim();
  if (!cleaned) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    const targetLang = lang || detectSpeechLang(cleaned);
    utterance.lang = targetLang;
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices?.() || [];
    if (voices.length > 0) {
      const langPrefix = targetLang.split('-')[0].toLowerCase();
      const matched =
        voices.find((v) => v.lang?.toLowerCase() === targetLang.toLowerCase()) ||
        voices.find((v) => v.lang?.toLowerCase().startsWith(langPrefix));
      if (matched) utterance.voice = matched;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

let sharedAudioCtx = null;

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

function playTone(ctx, freq, startOffset, duration, type = 'sine', peakGain = 0.12) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playGameSound(kind = 'correct', muted = false) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (kind === 'correct' || kind === 'match') {
      playTone(ctx, 523.25, 0, 0.14, 'triangle', 0.13); // C5
      playTone(ctx, 659.25, 0.08, 0.18, 'triangle', 0.13); // E5
      if (kind === 'match') {
        playTone(ctx, 783.99, 0.16, 0.22, 'sine', 0.12); // G5
      }
    } else if (kind === 'wrong') {
      playTone(ctx, 260, 0, 0.16, 'sawtooth', 0.07);
      playTone(ctx, 210, 0.11, 0.22, 'sawtooth', 0.07);
    } else if (kind === 'win') {
      playTone(ctx, 523.25, 0, 0.14, 'triangle', 0.14);
      playTone(ctx, 659.25, 0.1, 0.14, 'triangle', 0.14);
      playTone(ctx, 783.99, 0.2, 0.16, 'triangle', 0.14);
      playTone(ctx, 1046.5, 0.3, 0.35, 'sine', 0.15);
    }
  } catch {
    // ignore Web Audio autoplay restrictions
  }
}

export function stripToneAndDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\u4e00-\u9fff\s'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
