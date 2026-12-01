// Centralized 3-Language Native Text-to-Speech Helper (English, Chinese, French)
// Automatically detects vocabulary/passage language and picks the best browser voice.

export const SUPPORTED_LANGUAGES = [
  {
    code: 'en',
    flag: '🇬🇧',
    shortLabel: 'Anh',
    label: 'Tiếng Anh',
    speechLang: 'en-US',
    badgeLabel: '🇬🇧 Anh',
    pillTone: 'bg-[#EEF4FF] text-[#2F4F8F] border-[#C5D8FA]',
  },
  {
    code: 'zh',
    flag: '🇨🇳',
    shortLabel: 'Trung',
    label: 'Tiếng Trung',
    speechLang: 'zh-CN',
    badgeLabel: '🇨🇳 Trung',
    pillTone: 'bg-[#FFF0F1] text-[#B93440] border-[#FFD4D8]',
  },
  {
    code: 'fr',
    flag: '🇫🇷',
    shortLabel: 'Pháp',
    label: 'Tiếng Pháp',
    speechLang: 'fr-FR',
    badgeLabel: '🇫🇷 Pháp',
    pillTone: 'bg-[#F3EEFF] text-[#5E3A8C] border-[#D9C7FA]',
  },
];

export const LANG_META = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((item) => [item.code, item])
);

const VIETNAMESE_ONLY_REGEX =
  /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỷỹỵ]/i;
const CHINESE_HANZI_REGEX = /[\u4e00-\u9fff]/;
const FRENCH_ACCENT_REGEX = /[çœæéèêëàâîïôùûüÿ]/i;
const FRENCH_LEXICAL_REGEX =
  /^(?:le|la|les|un|une|des|du|au|aux|mon|ma|mes|ce|cette|ces|je|tu|il|elle|nous|vous|bonjour|bonsoir|merci|salut|comment|pourquoi|beaucoup|très|bienvenue)\b|^l['’][a-zàâçéèêëîïôûùüÿœæ]+/i;
const FRENCH_INLINE_REGEX =
  /\b(?:bonjour|bonsoir|merci|s['’]il vous pla[iî]t|rendez-vous|entreprise|n[eé]gociation|r[eé]union|contrat|march[eé]|client[e]?s?|tr[eè]s|avec|dans|pour|vous|nous|est-ce|c['’]est|j['’]ai|d['’]accord)\b/i;

/**
 * Normalizes an explicit language code ('en' | 'zh' | 'fr' | 'en-US' | 'zh-CN' | 'fr-FR')
 * to one of the 3 canonical card language codes, or returns null if unknown.
 */
export function normalizeCardLangCode(lang) {
  const raw = String(lang || '').trim().toLowerCase();
  if (!raw) return null;
  if (raw === 'en' || raw.startsWith('en-') || raw.startsWith('en_') || raw.includes('anh') || raw.includes('english')) {
    return 'en';
  }
  if (raw === 'zh' || raw.startsWith('zh-') || raw.startsWith('zh_') || raw.includes('trung') || raw.includes('chinese') || raw.includes('mandarin')) {
    return 'zh';
  }
  if (raw === 'fr' || raw.startsWith('fr-') || raw.startsWith('fr_') || raw.includes('pháp') || raw.includes('phap') || raw.includes('french')) {
    return 'fr';
  }
  return null;
}

/**
 * Detects canonical Flashcard language ('en' | 'zh' | 'fr') from explicit tag or text content.
 */
export function detectCardLang(text, explicitLang = null) {
  const normalizedExplicit = normalizeCardLangCode(explicitLang);
  if (normalizedExplicit) return normalizedExplicit;

  const s = String(text || '').trim();
  if (!s) return 'en';

  if (CHINESE_HANZI_REGEX.test(s)) return 'zh';

  // Detect French safely without mistaking Vietnamese text for French
  if (!VIETNAMESE_ONLY_REGEX.test(s)) {
    if (FRENCH_ACCENT_REGEX.test(s) || FRENCH_LEXICAL_REGEX.test(s) || FRENCH_INLINE_REGEX.test(s)) {
      return 'fr';
    }
  }

  return 'en';
}

/**
 * Resolves exact BCP-47 speechSynthesis locale ('en-US' | 'en-GB' | 'zh-CN' | 'fr-FR' | 'vi-VN')
 * from an explicit language/locale tag or automatic text detection.
 */
export function resolveSpeechLocale(text, lang = null, preferredEnAccent = 'en-US') {
  const raw = String(lang || '').trim();
  const lower = raw.toLowerCase();

  // Preserve explicit BCP-47 locales directly (e.g., en-GB, en-US, zh-CN, fr-FR)
  if (lower === 'en-gb' || lower === 'en_gb') return 'en-GB';
  if (lower === 'en-us' || lower === 'en_us') return 'en-US';
  if (lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('fr')) return 'fr-FR';
  if (lower.startsWith('vi')) return 'vi-VN';

  const cardLang = normalizeCardLangCode(raw);
  if (cardLang === 'zh') return 'zh-CN';
  if (cardLang === 'fr') return 'fr-FR';
  if (cardLang === 'en') return preferredEnAccent === 'en-GB' ? 'en-GB' : 'en-US';

  // Auto-detect from text
  const s = String(text || '').trim();
  if (CHINESE_HANZI_REGEX.test(s)) return 'zh-CN';
  if (/[\u3040-\u30ff]/.test(s)) return 'ja-JP';
  if (/[\uac00-\ud7af]/.test(s)) return 'ko-KR';
  if (VIETNAMESE_ONLY_REGEX.test(s)) return 'vi-VN';
  if (FRENCH_ACCENT_REGEX.test(s) || FRENCH_LEXICAL_REGEX.test(s) || FRENCH_INLINE_REGEX.test(s)) {
    return 'fr-FR';
  }
  return preferredEnAccent === 'en-GB' ? 'en-GB' : 'en-US';
}

export function detectSpeechLang(text, lang = null) {
  return resolveSpeechLocale(text, lang);
}

/**
 * Picks the highest-quality native voice available in window.speechSynthesis for a target locale.
 */
export function pickBestVoice(voices, locale = 'en-US') {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const target = String(locale || 'en-US').toLowerCase().replace('_', '-');
  const prefix = target.split('-')[0];

  const qualityHint =
    prefix === 'zh'
      ? /natural|google|xiaoxiao|yunxi|tingting|huihui|yaoyao|kangkang|chinese|mandarin/i
      : prefix === 'fr'
        ? /natural|google|denise|henri|thomas|amelie|hortense|paul|julie|french/i
        : /natural|google|samantha|daniel|aria|jenny|libby|guy|sonia|english/i;

  const exactMatches = voices.filter(
    (v) => String(v.lang || '').toLowerCase().replace('_', '-') === target
  );
  if (exactMatches.length > 0) {
    return exactMatches.find((v) => qualityHint.test(v.name || '')) || exactMatches[0];
  }

  const prefixMatches = voices.filter((v) =>
    String(v.lang || '')
      .toLowerCase()
      .replace('_', '-')
      .startsWith(`${prefix}-`) || String(v.lang || '').toLowerCase() === prefix
  );
  if (prefixMatches.length > 0) {
    return prefixMatches.find((v) => qualityHint.test(v.name || '')) || prefixMatches[0];
  }

  return null;
}

/**
 * Speaks a word, phrase, or sentence using native browser TTS for English, Chinese, or French.
 */
export function speakText(text, { rate = 0.95, lang = null, preferredEnAccent = 'en-US' } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const cleaned = String(text || '').trim();
  if (!cleaned) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    const targetLocale = resolveSpeechLocale(cleaned, lang, preferredEnAccent);
    utterance.lang = targetLocale;
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices?.() || [];
    const matched = pickBestVoice(voices, targetLocale);
    if (matched) utterance.voice = matched;

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function speakVocabulary(text, options = {}) {
  return speakText(text, options);
}

/**
 * Strips leading French articles (le, la, les, un, une, des, l') for flexible dictation grading.
 */
export function stripFrenchArticle(str) {
  return String(str || '')
    .trim()
    .replace(/^(?:l['’]\s*|(?:le|la|les|un|une|des|du|au|aux)\s+)/i, '')
    .trim();
}
