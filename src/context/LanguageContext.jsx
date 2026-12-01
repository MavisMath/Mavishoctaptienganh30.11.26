import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { TRANSLATIONS, UI_LANGUAGES, translateKey } from '../i18n/translations';

const STORAGE_LANG_KEY = 'mavis_ui_language_v1';
const VALID_LANGS = new Set(['vi', 'en', 'zh', 'fr']);

function readInitialLanguage() {
  try {
    const saved = String(localStorage.getItem(STORAGE_LANG_KEY) || '').trim().toLowerCase();
    if (VALID_LANGS.has(saved)) return saved;
  } catch {
    // ignore storage access issues
  }
  return 'vi';
}

const LanguageContext = createContext({
  lang: 'vi',
  setLang: () => {},
  t: (key, vars) => translateKey('vi', key, vars),
  languages: UI_LANGUAGES,
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readInitialLanguage);

  const setLang = useCallback((nextLang) => {
    const normalized = String(nextLang || '').trim().toLowerCase();
    if (!VALID_LANGS.has(normalized)) return;
    setLangState(normalized);
    try {
      localStorage.setItem(STORAGE_LANG_KEY, normalized);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const t = useCallback(
    (key, vars) => translateKey(lang, key, vars),
    [lang]
  );

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      languages: UI_LANGUAGES,
      dictionary: TRANSLATIONS[lang] || TRANSLATIONS.vi,
    }),
    [lang, setLang, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
