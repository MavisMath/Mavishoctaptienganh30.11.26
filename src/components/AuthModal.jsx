import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Lock,
  UserRound,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Sparkles,
  LogIn,
  UserPlus,
  Laptop,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import { useLanguage } from '../context/LanguageContext';
import { isFirebaseReady } from '../services/firebaseConfig';
import {
  signInWithGoogle,
  signInWithEmail,
  registerWithEmail,
  formatFirebaseAuthError,
} from '../services/userProfileService';

function GoogleColorLogo() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export default function AuthModal({ isOpen, onClose, onAuthSuccess, onContinueGuest }) {
  const { t } = useLanguage();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyAction, setBusyAction] = useState(''); // '' | 'google' | 'email'
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setBusyAction('');
      setPassword('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isBusy = Boolean(busyAction);

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setBusyAction('google');
    try {
      const user = await signInWithGoogle();
      onAuthSuccess?.(user, 'google');
      onClose?.();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusyAction('');
    }
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg(t('auth.errRequired'));
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setErrorMsg(t('auth.errShortPass'));
      return;
    }

    setBusyAction('email');
    try {
      const user =
        mode === 'register'
          ? await registerWithEmail(cleanEmail, password, displayName)
          : await signInWithEmail(cleanEmail, password);
      onAuthSuccess?.(user, mode);
      onClose?.();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div
      data-auth-modal="true"
      data-no-vocab-highlight="true"
      onClick={() => !isBusy && onClose?.()}
      className="fixed inset-0 z-[10010] bg-[#5C4033]/40 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float overflow-hidden animate-pop-in max-h-[92dvh] flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#FCE8EA] via-[#FFFDF5] to-[#FFF3CC] border-b border-[#EFE2D2] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <MavisMascot size={46} mood="happy" className="shrink-0" />
            <div>
              <h3 className="font-display font-bold text-lg text-[#5C4033] leading-tight">
                {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
              </h3>
              <p className="text-xs text-[#7D5D4E] font-semibold mt-0.5">
                {t('auth.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/75 text-[#7D5D4E]"
            aria-label={t('auth.close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Gentle notice if Firebase env vars aren't configured yet (zero crash!) */}
          {!isFirebaseReady && (
            <div className="p-3.5 rounded-2xl bg-[#FFF8E3] border-2 border-[#F2D57E] text-xs text-[#7D5D4E] leading-relaxed flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#D9A526] shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-[#5C4033]">
                  {t('auth.localTitle')}
                </div>
                <p className="mt-0.5">{t('auth.localDesc')}</p>
              </div>
            </div>
          )}

          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#FFF8E3] p-1.5 rounded-2xl border border-[#EFE2D2]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`py-2 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                mode === 'login'
                  ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                  : 'text-[#7D5D4E] hover:bg-white/70'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              {t('auth.tabLogin')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`py-2 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                mode === 'register'
                  ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                  : 'text-[#7D5D4E] hover:bg-white/70'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              {t('auth.tabRegister')}
            </button>
          </div>

          {/* Quick Google Sign-In */}
          <button
            type="button"
            disabled={isBusy}
            onClick={handleGoogleLogin}
            className="w-full py-3 px-4 rounded-2xl border-2 border-[#E5D4C0] bg-white hover:bg-[#FFF8E3] text-[#5C4033] font-extrabold text-sm shadow-[0_3px_0_0_#E5D4C0] active:translate-y-[2px] active:shadow-none transition-all flex items-center justify-center gap-2.5 disabled:opacity-60"
          >
            {busyAction === 'google' ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#D97A87]" />
            ) : (
              <GoogleColorLogo />
            )}
            <span>{t('auth.googleBtn')}</span>
          </button>

          {/* Divider */}
          <div className="relative flex items-center justify-center">
            <div className="w-full border-t border-[#EFE2D2]" />
            <span className="bg-[#FFFDF5] px-3 text-[11px] font-extrabold text-[#9B7B6B] whitespace-nowrap">
              {t('auth.orEmail')}
            </span>
            <div className="w-full border-t border-[#EFE2D2]" />
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-extrabold text-[#5C4033] mb-1">
                  {t('auth.displayNameLabel')}
                </label>
                <div className="relative">
                  <UserRound className="w-4 h-4 text-[#9B7B6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={t('auth.displayNamePlaceholder')}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-semibold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-extrabold text-[#5C4033] mb-1">
                {t('auth.emailLabel')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#9B7B6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  autoComplete="email"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-semibold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#5C4033] mb-1">
                {t('auth.passwordLabel')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9B7B6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'register'
                      ? t('auth.passwordPlaceholderRegister')
                      : t('auth.passwordPlaceholderLogin')
                  }
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  required
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-semibold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8C6D5D] hover:text-[#5C4033]"
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#FFF0F1] border border-[#FF8B94] text-xs font-bold text-[#B93440] flex items-start gap-2 animate-pop-in">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="btn-pink w-full py-3 text-sm mt-1"
            >
              {busyAction === 'email' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('auth.processing')}
                </>
              ) : mode === 'login' ? (
                t('auth.submitLogin')
              ) : (
                t('auth.submitRegister')
              )}
            </button>
          </form>

          {/* Continue as Guest Button */}
          <div className="pt-2 border-t border-dashed border-[#EFE2D2]">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                onContinueGuest?.();
                onClose?.();
              }}
              className="btn-cream w-full py-2.5 text-xs sm:text-sm"
            >
              <Laptop className="w-4 h-4 text-[#7D5D4E]" />
              {t('auth.continueGuest')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
