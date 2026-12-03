import React, { useState, useEffect } from 'react';
import {
  X,
  Flame,
  Star,
  Layers,
  Trophy,
  Target,
  BookOpen,
  Save,
  LogOut,
  Cloud,
  HardDrive,
  Loader2,
  UserRound,
  Shield,
  Lock,
  Unlock,
  Copy,
  Check,
  CheckCircle2,
  ExternalLink,
  Smartphone,
  Monitor,
  Crown,
  Gem,
  Sparkles,
  Clock,
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/shareLink';
import ProFeatureGate from './ProFeatureGate';
import { UserAvatar } from './UserAvatar';
import { useLanguage } from '../context/LanguageContext';

export { UserAvatar };

const DEFAULT_WIN_BLOCKED_APPS = 'Discord, Steam, LeagueClient, Valorant, RobloxPlayerBeta, EpicGamesLauncher';
const DEFAULT_WIN_BLOCKED_TABS = 'TikTok, YouTube, Facebook, Instagram, Netflix';

function escapePsSingleQuotes(str) {
  return String(str || '').replace(/'/g, "''");
}

function buildMavisLockPowerShellScript({
  apiUrl,
  mavisUrl,
  blockedAppsText = DEFAULT_WIN_BLOCKED_APPS,
  blockedTabsText = DEFAULT_WIN_BLOCKED_TABS,
}) {
  const apps = String(blockedAppsText || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim().replace(/\.exe$/i, ''))
    .filter(Boolean);
  const tabs = String(blockedTabsText || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const psApps = apps.map((a) => `'${escapePsSingleQuotes(a)}'`).join(', ');
  const psTabs = tabs.map((t) => `'${escapePsSingleQuotes(t)}'`).join(', ');

  return [
    '# ================================================================',
    '# MavisStudy - Che do Ky luat (Strict Focus Mode) cho Windows',
    '# Tu dong kiem tra trang thai hoc tap moi 15 giay.',
    '# Khi API tra ve UNLOCKED, script tu dong dung chan!',
    '# Cach chay: Chuot phai -> Run with PowerShell',
    '# Hoac mo PowerShell: powershell -ExecutionPolicy Bypass -File .\\MavisLock.ps1',
    '# ================================================================',
    '',
    `$ApiUrl = '${escapePsSingleQuotes(apiUrl)}'`,
    `$MavisUrl = '${escapePsSingleQuotes(mavisUrl)}'`,
    '$CheckIntervalSeconds = 15',
    `$BlockedProcesses = @(${psApps})`,
    `$BlockedBrowserKeywords = @(${psTabs})`,
    "$BrowserNames = @('chrome', 'msedge', 'brave', 'firefox', 'opera')",
    '',
    'Write-Host "====================================================" -ForegroundColor Magenta',
    'Write-Host "  MavisStudy Strict Focus Mode dang hoat dong..." -ForegroundColor Cyan',
    'Write-Host "  Hoan thanh muc tieu hom nay tren MavisStudy de mo khoa!" -ForegroundColor Yellow',
    'Write-Host "====================================================" -ForegroundColor Magenta',
    '',
    '$OpenedStudyOnce = $false',
    '',
    'while ($true) {',
    '    $status = "LOCKED"',
    '    try {',
    '        $resp = Invoke-RestMethod -Uri $ApiUrl -Method Get -TimeoutSec 10 -ErrorAction Stop',
    '        $status = ("$resp").Trim().ToUpper()',
    '    } catch {',
    '        Write-Host "[$(Get-Date -Format HH:mm:ss)] Khong ket noi duoc API - tam giu trang thai LOCKED." -ForegroundColor DarkYellow',
    '    }',
    '',
    '    if ($status -like "*UNLOCKED*") {',
    '        Write-Host ""',
    '        Write-Host "[$(Get-Date -Format HH:mm:ss)] UNLOCKED! Chuc mung ban da hoan thanh muc tieu hom nay!" -ForegroundColor Green',
    '        Write-Host "Che do Ky luat da tu dong tat. Chuc ban giai tri vui ve!" -ForegroundColor Green',
    '        break',
    '    }',
    '',
    '    $blockedAny = $false',
    '',
    '    # 1. Dong cac ung dung giai tri / game da cau hinh',
    '    foreach ($procName in $BlockedProcesses) {',
    '        $running = Get-Process -Name $procName -ErrorAction SilentlyContinue',
    '        if ($running) {',
    '            $running | Stop-Process -Force -ErrorAction SilentlyContinue',
    '            Write-Host "[$(Get-Date -Format HH:mm:ss)] LOCKED -> Da dong ung dung: $procName" -ForegroundColor Red',
    '            $blockedAny = $true',
    '        }',
    '    }',
    '',
    '    # 2. Dong cua so trinh duyet dang mo cac trang giai tri (giu nguyen tab MavisStudy)',
    '    if ($BlockedBrowserKeywords.Count -gt 0) {',
    '        $browsers = Get-Process -Name $BrowserNames -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle }',
    '        foreach ($b in $browsers) {',
    '            $title = $b.MainWindowTitle',
    '            if ($title -match "Thamie Study|MavisStudy|localhost:5173") { continue }',
    '            foreach ($kw in $BlockedBrowserKeywords) {',
    '                if ($title -match [regex]::Escape($kw)) {',
    '                    $null = $b.CloseMainWindow()',
    '                    Write-Host "[$(Get-Date -Format HH:mm:ss)] LOCKED -> Da dong cua so giai tri: $title" -ForegroundColor Red',
    '                    $blockedAny = $true',
    '                    break',
    '                }',
    '            }',
    '        }',
    '    }',
    '',
    '    if ($blockedAny -and -not $OpenedStudyOnce) {',
    '        Start-Process $MavisUrl',
    '        $OpenedStudyOnce = $true',
    '    }',
    '',
    '    Write-Host "[$(Get-Date -Format HH:mm:ss)] Trang thai: LOCKED (kiem tra lai sau $CheckIntervalSeconds giay)..." -ForegroundColor Yellow',
    '    Start-Sleep -Seconds $CheckIntervalSeconds',
    '}',
    '',
  ].join('\r\n');
}

const STUDY_GOAL_PRESETS = [
  'IELTS 7.0',
  'IELTS 8.0',
  'TOEIC 800+',
  'HSK 4',
  'HSK 5',
  'Giao tiếp tự tin',
];

const DAILY_VOCAB_PRESETS = [5, 10, 15, 20, 30];

export default function UserProfileModal({
  isOpen,
  user,
  profile,
  dailyVocabGoal = 10,
  stats = { streak: 1, xp: 0 },
  flashcardCount = 0,
  completedRoadmapsCount = 0,
  isCloudSynced = false,
  hasProAccess = false,
  userAccess = null,
  focusStatus = null,
  focusUid = '',
  onOpenAuth,
  onOpenPricing,
  onStartTrial,
  onToggleManualDailyGoal,
  onSaveProfile,
  onSignOut,
  onClose,
  onNotify,
}) {
  const { t } = useLanguage();
  const [nameInput, setNameInput] = useState('');
  const [goalInput, setGoalInput] = useState('');
  const [vocabGoalInput, setVocabGoalInput] = useState(dailyVocabGoal);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [copiedApiLink, setCopiedApiLink] = useState(false);
  const [copiedMavisUrl, setCopiedMavisUrl] = useState(false);
  const [setupDeviceTab, setSetupDeviceTab] = useState('iphone'); // 'iphone' | 'windows' | 'android'
  const [winBlockedApps, setWinBlockedApps] = useState(DEFAULT_WIN_BLOCKED_APPS);
  const [winBlockedTabs, setWinBlockedTabs] = useState(DEFAULT_WIN_BLOCKED_TABS);

  useEffect(() => {
    if (!isOpen) return;
    setNameInput(profile?.displayName || user?.displayName || 'Học viên Thamie');
    setGoalInput(profile?.studyGoal || 'IELTS 7.0');
    setVocabGoalInput(dailyVocabGoal || 10);
    setSaving(false);
    setSigningOut(false);
    setCopiedApiLink(false);
    setCopiedMavisUrl(false);
  }, [isOpen, profile, user, dailyVocabGoal]);

  if (!isOpen) return null;

  const mavisHomeUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const personalApiUrl =
    mavisHomeUrl && focusUid
      ? `${mavisHomeUrl}/api/daily-status?uid=${encodeURIComponent(focusUid)}`
      : '';

  const handleCopyFocusApiUrl = async () => {
    if (!personalApiUrl) return;
    const ok = await copyTextToClipboard(personalApiUrl);
    if (ok) {
      setCopiedApiLink(true);
      onNotify?.('Đã copy link API Chế độ Kỷ luật! Bạn có thể dán vào iOS Shortcuts / MacroDroid ngay.', 'success');
      window.setTimeout(() => setCopiedApiLink(false), 2500);
    } else {
      window.prompt('Sao chép link API cá nhân bên dưới:', personalApiUrl);
    }
  };

  const handleCopyMavisUrl = async () => {
    if (!mavisHomeUrl) return;
    const ok = await copyTextToClipboard(mavisHomeUrl);
    if (ok) {
      setCopiedMavisUrl(true);
      onNotify?.('Đã copy đường dẫn mở Thamie Study!', 'success');
      window.setTimeout(() => setCopiedMavisUrl(false), 2200);
    }
  };

  const handleDownloadWindowsScript = () => {
    if (!personalApiUrl) return;
    const scriptText = buildMavisLockPowerShellScript({
      apiUrl: personalApiUrl,
      mavisUrl: mavisHomeUrl || 'https://mavisstudy.vercel.app',
      blockedAppsText: winBlockedApps,
      blockedTabsText: winBlockedTabs,
    });
    const blob = new Blob([`\uFEFF${scriptText}`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MavisLock.ps1';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    onNotify?.(
      '⬇️ Đã tải file MavisLock.ps1 gắn sẵn tài khoản của bạn! Chuột phải chọn "Run with PowerShell" để bật khóa nhé.',
      'success'
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = nameInput.trim() || 'Học viên Thamie';
    const cleanGoal = goalInput.trim() || 'IELTS 7.0';
    const cleanVocabGoal = Math.max(5, Math.min(100, Number(vocabGoalInput) || 10));

    setSaving(true);
    try {
      await onSaveProfile?.({
        displayName: cleanName,
        studyGoal: cleanGoal,
        dailyVocabGoal: cleanVocabGoal,
      });
      onClose?.();
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutClick = async () => {
    setSigningOut(true);
    try {
      await onSignOut?.();
      onClose?.();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      data-no-vocab-highlight="true"
      onClick={() => !saving && !signingOut && onClose?.()}
      className="fixed inset-0 z-[10010] bg-[#5C4033]/40 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-3xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float overflow-hidden animate-pop-in max-h-[92dvh] flex flex-col"
      >
        {/* Top Pastel Profile Banner */}
        <div className="px-6 py-5 bg-gradient-to-r from-[#FCE8EA] via-[#FFFDF5] to-[#FFF3CC] border-b border-[#EFE2D2] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <UserAvatar
              photoURL={profile?.photoURL || user?.photoURL}
              displayName={nameInput || profile?.displayName || user?.displayName}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                    isCloudSynced
                      ? 'bg-[#D4F5E6] text-[#265C46] border-[#8ADAB9]'
                      : 'bg-white text-[#7D5D4E] border-[#E5D4C0]'
                  }`}
                >
                  {isCloudSynced ? (
                    <>
                      <Cloud className="w-3 h-3" /> {t('profile.cloudSynced')}
                    </>
                  ) : (
                    <>
                      <HardDrive className="w-3 h-3" /> {t('profile.localStored')}
                    </>
                  )}
                </span>
                {profile?.role === 'admin' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-[#FFE28A] text-[#5C4033] border border-[#E5BC4B]">
                    {t('profile.adminBadge')}
                  </span>
                )}
                {user && (
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                      userAccess?.isPremium
                        ? 'bg-violet-100 text-violet-800 border-violet-300'
                        : userAccess?.isPro
                          ? 'bg-[#FFF3CC] text-[#8F6500] border-[#F2D57E]'
                          : userAccess?.isTrialActive
                            ? 'bg-sky-100 text-sky-800 border-sky-300'
                            : 'bg-white/90 text-[#7D5D4E] border-[#EFE2D2]'
                    }`}
                  >
                    {userAccess?.isPremium ? (
                      <>
                        <Gem className="w-3 h-3" /> PREMIUM
                      </>
                    ) : userAccess?.isPro ? (
                      <>
                        <Crown className="w-3 h-3" /> PRO
                      </>
                    ) : userAccess?.isTrialActive ? (
                      <>
                        <Clock className="w-3 h-3" /> {userAccess.trialBadgeText}
                      </>
                    ) : (
                      t('profile.freeBadge')
                    )}
                  </span>
                )}
              </div>
              <h3 className="font-display font-bold text-xl text-[#5C4033] truncate">
                {profile?.displayName || user?.displayName || t('profile.defaultName')}
              </h3>
              {user?.email && (
                <p className="text-xs font-semibold text-[#8C6D5D] truncate">{user.email}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={saving || signingOut}
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/75 text-[#7D5D4E] shrink-0"
            aria-label={t('profile.close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* 4 Gamified Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#FFF0F1] border-2 border-[#FFD4D8] text-center">
              <Flame className="w-5 h-5 mx-auto fill-[#FF8B94] text-[#E05A66] mb-1" />
              <div className="font-display font-black text-xl text-[#C4454F] leading-none">
                {stats?.streak || 1}
              </div>
              <div className="text-[11px] font-extrabold text-[#8C5B60] mt-1">{t('profile.statStreak')}</div>
            </div>

            <div className="p-3 rounded-2xl bg-[#FFF3CC] border-2 border-[#F2D57E] text-center">
              <Star className="w-5 h-5 mx-auto fill-[#FFE28A] text-[#D9A526] mb-1" />
              <div className="font-display font-black text-xl text-[#9C6F04] leading-none">
                {stats?.xp || 0}
              </div>
              <div className="text-[11px] font-extrabold text-[#8F6500] mt-1">{t('profile.statXp')}</div>
            </div>

            <div className="p-3 rounded-2xl bg-[#FCE8EA] border-2 border-[#F2C8CE] text-center">
              <Layers className="w-5 h-5 mx-auto text-[#D97A87] mb-1" />
              <div className="font-display font-black text-xl text-[#5C4033] leading-none">
                {flashcardCount}
              </div>
              <div className="text-[11px] font-extrabold text-[#7D5D4E] mt-1">{t('profile.statCards')}</div>
            </div>

            <div className="p-3 rounded-2xl bg-[#EEFAF5] border-2 border-[#A8E6CF] text-center">
              <Trophy className="w-5 h-5 mx-auto text-[#265C46] mb-1" />
              <div className="font-display font-black text-xl text-[#265C46] leading-none">
                {completedRoadmapsCount}
              </div>
              <div className="text-[11px] font-extrabold text-[#2E7D5E] mt-1">{t('profile.statRoadmaps')}</div>
            </div>
          </div>

          {/* 4-Tier Plan & AI Quota Status Card */}
          {userAccess && (
            <div className="rounded-2xl border-2 border-[#EFE2D2] bg-gradient-to-br from-[#FFFDF8] via-white to-[#FFF7F9] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {userAccess.isPremium ? (
                    <span className="w-8 h-8 rounded-xl bg-violet-100 border border-violet-300 flex items-center justify-center text-violet-700 shrink-0">
                      <Gem className="w-4 h-4" />
                    </span>
                  ) : userAccess.isPro ? (
                    <span className="w-8 h-8 rounded-xl bg-[#FFF3CC] border border-[#F2D57E] flex items-center justify-center text-[#9C6F04] shrink-0">
                      <Crown className="w-4 h-4" />
                    </span>
                  ) : userAccess.isTrialActive ? (
                    <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-300 flex items-center justify-center text-sky-700 shrink-0">
                      <Clock className="w-4 h-4" />
                    </span>
                  ) : (
                    <span className="w-8 h-8 rounded-xl bg-[#FCE8EA] border border-[#F2C8CE] flex items-center justify-center text-[#C96B7D] shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </span>
                  )}
                  <div>
                    <div className="text-xs sm:text-sm font-extrabold text-[#5C4033]">
                      {userAccess.isPremium
                        ? 'Gói Premium'
                        : userAccess.isPro
                          ? 'Gói Pro'
                          : userAccess.isTrialActive
                            ? userAccess.trialBadgeText
                            : 'Gói Free'}
                    </div>
                    <div className="text-[11px] font-semibold text-[#8C6D5D]">
                      {userAccess.isPremium
                        ? 'Model AI ưu tiên · Xuất PDF · Hỗ trợ 3–4 thiết bị'
                        : userAccess.isPro
                          ? `Lộ trình sách: ${userAccess.monthlyBooksCount}/${userAccess.monthlyBooksLimit} cuốn/tháng · Tối đa ${userAccess.maxDevices} thiết bị`
                          : userAccess.isTrialActive
                            ? `Sách mẫu: ${userAccess.trial?.booksUsed || 0}/1 cuốn (≤ 20 trang, 3 ngày mẫu)`
                            : 'Nâng cấp hoặc dùng thử Pro 24h để mở Lộ trình & Kỷ luật'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {userAccess.canStartTrial && onStartTrial && (
                    <button
                      type="button"
                      onClick={() => onStartTrial()}
                      className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-400/35 text-amber-900 dark:text-amber-200 text-xs font-extrabold"
                    >
                      Dùng thử 24h
                    </button>
                  )}
                  {onOpenPricing && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose?.();
                        onOpenPricing(userAccess.isPro ? 'premium' : 'pro');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#5C4033] hover:bg-[#493228] text-[#FFFDF5] text-xs font-extrabold"
                    >
                      {userAccess.isPremium ? 'Xem quyền lợi' : 'Bảng giá'}
                    </button>
                  )}
                </div>
              </div>

              {/* Premium: strictly "Không giới hạn", NO % progress bar! */}
              {userAccess.isPremium ? (
                <div className="flex items-center justify-between rounded-xl bg-violet-50 dark:bg-violet-950/45 border border-violet-200 dark:border-violet-400/30 px-3 py-2 text-xs">
                  <span className="font-bold text-violet-800 dark:text-violet-200">Dung lượng AI &amp; Lộ trình</span>
                  <span className="inline-flex items-center gap-1 font-black text-violet-700 dark:text-violet-300">
                    <Sparkles className="w-3.5 h-3.5" /> Không giới hạn
                  </span>
                </div>
              ) : (
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-[#5C4033]">
                    <span>
                      Dung lượng AI hôm nay:{' '}
                      <span className="text-[#C4454F]">
                        {userAccess.dailyAiCount}/{userAccess.dailyAiLimit} lượt
                      </span>
                    </span>
                    <span className="text-[#8C6D5D] font-semibold">
                      Còn {userAccess.dailyAiRemaining} lượt
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#F3E9DF] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        userAccess.dailyAiCount >= userAccess.dailyAiLimit
                          ? 'bg-[#E05A66]'
                          : 'bg-gradient-to-r from-[#D98292] to-[#E5A97C]'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (userAccess.dailyAiCount / Math.max(1, userAccess.dailyAiLimit)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Editable Profile & Goals Form */}
          <form id="mavis-profile-form" onSubmit={handleSubmit} className="space-y-4">
            {/* Display Name */}
            <div>
              <label className="block text-xs sm:text-sm font-extrabold text-[#5C4033] mb-1.5">
                {t('profile.displayNameLabel')}
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={t('profile.displayNamePlaceholder')}
                className="w-full px-4 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                required
              />
            </div>

            {/* Study Goal */}
            <div>
              <label className="text-xs sm:text-sm font-extrabold text-[#5C4033] mb-1.5 flex items-center gap-1.5">
                <Target className="w-4 h-4 text-[#D97A87]" />
                {t('profile.studyGoalLabel')}
              </label>
              <input
                type="text"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder={t('profile.studyGoalPlaceholder')}
                className="w-full px-4 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {STUDY_GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGoalInput(preset)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition-all ${
                      goalInput.trim() === preset
                        ? 'bg-[#5C4033] text-[#FFFDF5] border-[#5C4033]'
                        : 'bg-[#FFF8E3] text-[#7D5D4E] border-[#EFE0B9] hover:bg-[#FFE28A]/60'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Daily Vocabulary Goal */}
            <div>
              <label className="text-xs sm:text-sm font-extrabold text-[#5C4033] mb-1.5 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#2E7D5E]" />
                {t('profile.dailyVocabLabel')}
              </label>
              <div className="grid grid-cols-5 gap-2">
                {DAILY_VOCAB_PRESETS.map((count) => {
                  const active = Number(vocabGoalInput) === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setVocabGoalInput(count)}
                      className={`py-2.5 rounded-xl border-2 text-xs font-black transition-all active:translate-y-[1px] ${
                        active
                          ? 'bg-[#FADADD] border-[#E08A95] text-[#5C4033] shadow-[0_3px_0_0_#E08A95]'
                          : 'bg-white border-[#E5D4C0] text-[#7D5D4E] hover:bg-[#FFF8E3]'
                      }`}
                    >
                      {count} {t('profile.wordsUnit')}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#8C6D5D] mt-1.5 font-semibold">
                {t('profile.dailyVocabHint')}
              </p>
            </div>
          </form>

          {/* STRICT FOCUS MODE — Trial / Pro / Premium / Admin */}
          {!hasProAccess ? (
            <ProFeatureGate
              compact
              featureName={t('proGate.focusFeature')}
              featureDescription={t('proGate.focusDesc')}
              isSignedIn={Boolean(user)}
              userEmail={user?.email || ''}
              userAccess={userAccess}
              onOpenAuth={onOpenAuth}
              onStartTrial={onStartTrial}
              onOpenPricing={(hl) => {
                onClose?.();
                onOpenPricing?.(hl);
              }}
            />
          ) : focusStatus && (
            <div
              className={`rounded-2xl border-2 p-4 space-y-3 transition-all ${
                focusStatus.unlocked
                  ? 'bg-gradient-to-br from-[#EEFAF5] via-[#FFFDF5] to-[#FFF3CC]/70 border-[#8ADAB9]'
                  : 'bg-gradient-to-br from-[#FFF0F1] via-[#FFFDF5] to-[#FFF8E3] border-[#F2C8CE]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                      focusStatus.unlocked
                        ? 'bg-[#D4F5E6] border-[#8ADAB9] text-[#265C46]'
                        : 'bg-[#FFD9DC] border-[#FF8B94] text-[#B93440]'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="font-display font-bold text-sm sm:text-base text-[#5C4033] leading-tight">
                      {t('profile.focusTitle')}
                    </h4>
                    <p className="text-[11px] font-semibold text-[#7D5D4E]">
                      {t('profile.focusSub')}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-black px-3 py-1 rounded-full border ${
                    focusStatus.unlocked
                      ? 'bg-[#5CC49E] text-white border-[#3FA680]'
                      : 'bg-[#FF8B94] text-white border-[#E0636E]'
                  }`}
                >
                  {focusStatus.unlocked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" /> {t('profile.focusUnlocked')}
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" /> {t('profile.focusLocked')}
                    </>
                  )}
                </span>
              </div>

              {/* Today's 2 auto-unlock progress indicators */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div
                  className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                    focusStatus.roadmapCompletedToday
                      ? 'bg-[#EEFAF5] border-[#A8E6CF] text-[#265C46]'
                      : 'bg-white/90 border-[#EFE2D2] text-[#7D5D4E]'
                  }`}
                >
                  <span className="font-bold">{t('profile.focusRoadmapRow')}</span>
                  <span className="font-black inline-flex items-center gap-1">
                    {focusStatus.roadmapCompletedToday ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> {t('profile.focusDone')}
                      </>
                    ) : (
                      t('profile.focusNotDone')
                    )}
                  </span>
                </div>

                <div
                  className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                    focusStatus.vocabReviewedToday >= focusStatus.vocabGoal
                      ? 'bg-[#EEFAF5] border-[#A8E6CF] text-[#265C46]'
                      : 'bg-white/90 border-[#EFE2D2] text-[#7D5D4E]'
                  }`}
                >
                  <span className="font-bold">{t('profile.focusVocabRow')}</span>
                  <span className="font-black">
                    {focusStatus.vocabReviewedToday}/{focusStatus.vocabGoal} {t('profile.wordsUnit')}
                  </span>
                </div>
              </div>

              {/* Manual Complete / Relock Toggle Button */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {focusStatus.unlocked ? (
                  <>
                    <span className="text-xs font-extrabold text-[#265C46]">
                      ✨ {t('profile.focusUnlocked')} (<code>UNLOCKED</code>)
                    </span>
                    {focusStatus.manualUnlocked &&
                      !focusStatus.roadmapCompletedToday &&
                      focusStatus.vocabReviewedToday < focusStatus.vocabGoal && (
                        <button
                          type="button"
                          onClick={() => onToggleManualDailyGoal?.(false)}
                          className="px-3 py-1.5 rounded-xl bg-white border border-[#FFD9DC] text-[11px] font-extrabold text-[#B93440] hover:bg-[#FFF0F1]"
                        >
                          {t('profile.focusRelock')}
                        </button>
                      )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleManualDailyGoal?.(true)}
                    className="btn-sage w-full sm:w-auto px-4 py-2 text-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {t('profile.focusMarkDone')}
                  </button>
                )}
              </div>

              {/* Personal API Link Box for iOS Shortcuts / Android Tasker */}
              {personalApiUrl && (
                <div className="pt-2.5 border-t border-dashed border-[#E5D4C0] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-[#5C4033]">
                      🔗 Link API cá nhân (dùng cho Phím tắt iOS / Android Tasker):
                    </span>
                    <a
                      href={personalApiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-extrabold text-[#2E7D5E] hover:underline inline-flex items-center gap-0.5 shrink-0"
                    >
                      Kiểm tra <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={personalApiUrl}
                      onFocus={(e) => e.target.select()}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#E5D4C0] bg-white text-[11px] font-mono font-bold text-[#5C4033] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyFocusApiUrl}
                      className={`px-3.5 py-2 text-xs shrink-0 ${
                        copiedApiLink ? 'btn-sage' : 'btn-pink'
                      }`}
                    >
                      {copiedApiLink ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Đã copy!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>
                  </div>
                  {/* 3 Quick-Setup Device Tabs: iPhone | Windows | Android */}
                  <div className="pt-2.5 space-y-2.5">
                    <div className="text-[11px] font-extrabold text-[#5C4033]">
                      ⚙️ Hướng dẫn cài đặt tự động khóa theo thiết bị (đã điền sẵn <code>uid</code> của bạn):
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 bg-[#FFF8E3] p-1 rounded-xl border border-[#EFE0B9]">
                      {[
                        { id: 'iphone', label: '📱 iPhone', sub: 'Shortcuts' },
                        { id: 'windows', label: '💻 Windows', sub: 'Script .ps1' },
                        { id: 'android', label: '🤖 Android', sub: 'MacroDroid' },
                      ].map((tab) => {
                        const active = setupDeviceTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSetupDeviceTab(tab.id)}
                            className={`px-2 py-2 rounded-lg text-xs font-extrabold transition-all text-center ${
                              active
                                ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                                : 'text-[#7D5D4E] hover:bg-white/80 hover:text-[#5C4033]'
                            }`}
                          >
                            <div className="leading-tight">{tab.label}</div>
                            <div
                              className={`text-[10px] font-bold mt-0.5 ${
                                active ? 'text-[#FFE28A]' : 'text-[#9B7B6B]'
                              }`}
                            >
                              {tab.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* TAB 1: iPHONE (APPLE SHORTCUTS) */}
                    {setupDeviceTab === 'iphone' && (
                      <div className="p-3.5 rounded-2xl bg-white/95 border border-[#EFE2D2] space-y-2.5 text-xs text-[#5C4033] animate-pop-in">
                        <div className="font-extrabold text-[#5C4033] flex items-center gap-1.5">
                          <Smartphone className="w-4 h-4 text-[#D97A87]" />
                          Cài đặt nhanh trên iPhone (Apple Shortcuts — 4 bước):
                        </div>

                        <ol className="space-y-2">
                          <li className="flex items-start gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#FADADD] text-[#5C4033] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                              1
                            </span>
                            <span className="leading-relaxed">
                              Mở app <strong>Phím tắt (Shortcuts)</strong> → tab <strong>Tự động hóa (Automation)</strong> → bấm <strong>+</strong> → chọn <strong>Ứng dụng (App)</strong>.
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#FADADD] text-[#5C4033] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                              2
                            </span>
                            <span className="leading-relaxed">
                              Chọn các app giải trí (<strong>TikTok, Facebook, YouTube, Game...</strong>) → tick <strong>Được mở (Is Opened)</strong> + <strong>Chạy ngay lập tức (Run Immediately)</strong> → bấm <em>Tạo tự động hóa trống mới</em>.
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#FFF3CC] text-[#8F6500] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                              3
                            </span>
                            <div className="flex-1 min-w-0 space-y-1">
                              <span className="leading-relaxed block">
                                Thêm hành động <strong>Lấy nội dung của URL (Get Contents of URL)</strong> và dán link API cá nhân của bạn:
                              </span>
                              <div className="flex items-center gap-1.5">
                                <code className="flex-1 min-w-0 truncate px-2 py-1 rounded-lg bg-[#FFF8E3] border border-[#EFE0B9] text-[10px] font-bold">
                                  {personalApiUrl}
                                </code>
                                <button
                                  type="button"
                                  onClick={handleCopyFocusApiUrl}
                                  className="px-2 py-1 rounded-lg bg-[#FADADD] hover:bg-[#F5C7CE] text-[10px] font-black text-[#5C4033] shrink-0"
                                >
                                  Copy API
                                </button>
                              </div>
                            </div>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#D4F5E6] text-[#265C46] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                              4
                            </span>
                            <div className="flex-1 min-w-0 space-y-1">
                              <span className="leading-relaxed block">
                                Thêm hành động <strong>Nếu (If)</strong> → chọn <em>Nội dung của URL</em> <strong>chứa (contains)</strong> <code>LOCKED</code> → bên trong thêm hành động <strong>Mở URL (Open URLs)</strong> dẫn về MavisStudy (hoặc <strong>Về Màn hình chính</strong>):
                              </span>
                              <div className="flex items-center gap-1.5">
                                <code className="flex-1 min-w-0 truncate px-2 py-1 rounded-lg bg-[#EEFAF5] border border-[#A8E6CF] text-[10px] font-bold text-[#265C46]">
                                  {mavisHomeUrl}
                                </code>
                                <button
                                  type="button"
                                  onClick={handleCopyMavisUrl}
                                  className="px-2 py-1 rounded-lg bg-[#D4F5E6] hover:bg-[#A8E6CF] text-[10px] font-black text-[#265C46] shrink-0"
                                >
                                  {copiedMavisUrl ? 'Đã copy ✓' : 'Copy URL'}
                                </button>
                              </div>
                            </div>
                          </li>
                        </ol>
                      </div>
                    )}

                    {/* TAB 2: WINDOWS (DOWNLOAD MAVISLOCK.PS1) */}
                    {setupDeviceTab === 'windows' && (
                      <div className="p-3.5 rounded-2xl bg-white/95 border border-[#EFE2D2] space-y-3 text-xs text-[#5C4033] animate-pop-in">
                        <div className="font-extrabold text-[#5C4033] flex items-center gap-1.5">
                          <Monitor className="w-4 h-4 text-[#2E7D5E]" />
                          Script khóa nhanh trên Windows (tự kiểm tra mỗi 15 giây):
                        </div>

                        <p className="text-[11px] text-[#7D5D4E] leading-relaxed">
                          File <code>MavisLock.ps1</code> đã gắn sẵn <code>uid</code> của bạn: khi API còn <code>LOCKED</code> sẽ tự đóng app game/giải trí và tab giải trí bên dưới (giữ nguyên tab MavisStudy); ngay khi đổi sang <code>UNLOCKED</code> sẽ <strong>tự dừng chặn</strong>!
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-extrabold text-[#7D5D4E] mb-1">
                              Tên tiến trình App/Game cần chặn:
                            </label>
                            <input
                              type="text"
                              value={winBlockedApps}
                              onChange={(e) => setWinBlockedApps(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-xl border border-[#E5D4C0] bg-[#FFFDF5] text-[11px] font-mono text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-extrabold text-[#7D5D4E] mb-1">
                              Từ khóa tab trình duyệt cần đóng:
                            </label>
                            <input
                              type="text"
                              value={winBlockedTabs}
                              onChange={(e) => setWinBlockedTabs(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-xl border border-[#E5D4C0] bg-[#FFFDF5] text-[11px] font-mono text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={handleDownloadWindowsScript}
                            className="btn-pink px-4 py-2 text-xs"
                          >
                            ⬇️ Tải file MavisLock.ps1
                          </button>

                          <span className="text-[10px] text-[#8C6D5D] font-semibold">
                            Cách chạy: Chuột phải <code>MavisLock.ps1</code> → <strong>Run with PowerShell</strong>
                          </span>
                        </div>
                      </div>
                    )}

                    {/* TAB 3: ANDROID (MACRODROID) */}
                    {setupDeviceTab === 'android' && (
                      <div className="p-3.5 rounded-2xl bg-white/95 border border-[#EFE2D2] space-y-2.5 text-xs text-[#5C4033] animate-pop-in">
                        <div className="font-extrabold text-[#5C4033] flex items-center gap-1.5">
                          <Smartphone className="w-4 h-4 text-[#265C46]" />
                          Cài đặt nhanh trên Android bằng MacroDroid (3 bước):
                        </div>

                        <ol className="space-y-2">
                          <li className="flex items-start gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#FADADD] text-[#5C4033] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                              1
                            </span>
                            <span className="leading-relaxed">
                              <strong>Trigger:</strong> Tạo Macro mới → bấm <strong>+</strong> ở mục <em>Triggers</em> → chọn <strong>Applications → Application Launched</strong> → tick các app giải trí cần khóa (TikTok, YouTube, Facebook, Game...).
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#FFF3CC] text-[#8F6500] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                              2
                            </span>
                            <div className="flex-1 min-w-0 space-y-1">
                              <span className="leading-relaxed block">
                                <strong>Action 1 (HTTP Request):</strong> Chọn <strong>Web Interactions → HTTP Request (GET)</strong> → dán link API cá nhân bên dưới và bật <em>Save HTTP response in string variable</em> (tên biến: <code>mavis_status</code>):
                              </span>
                              <div className="flex items-center gap-1.5">
                                <code className="flex-1 min-w-0 truncate px-2 py-1 rounded-lg bg-[#FFF8E3] border border-[#EFE0B9] text-[10px] font-bold">
                                  {personalApiUrl}
                                </code>
                                <button
                                  type="button"
                                  onClick={handleCopyFocusApiUrl}
                                  className="px-2 py-1 rounded-lg bg-[#FADADD] hover:bg-[#F5C7CE] text-[10px] font-black text-[#5C4033] shrink-0"
                                >
                                  Copy API
                                </button>
                              </div>
                            </div>
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="w-5 h-5 rounded-full bg-[#D4F5E6] text-[#265C46] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                              3
                            </span>
                            <div className="flex-1 min-w-0 space-y-1">
                              <span className="leading-relaxed block">
                                <strong>Action 2 (Chuyển hướng khi còn LOCKED):</strong> Thêm <strong>Conditions / Loops → If Clause</strong> kiểm tra biến <code>mavis_status</code> <strong>Contains</strong> <code>LOCKED</code> → bên trong chọn <strong>Web Interactions → Open Website</strong> nhập URL MavisStudy:
                              </span>
                              <div className="flex items-center gap-1.5">
                                <code className="flex-1 min-w-0 truncate px-2 py-1 rounded-lg bg-[#EEFAF5] border border-[#A8E6CF] text-[10px] font-bold text-[#265C46]">
                                  {mavisHomeUrl}
                                </code>
                                <button
                                  type="button"
                                  onClick={handleCopyMavisUrl}
                                  className="px-2 py-1 rounded-lg bg-[#D4F5E6] hover:bg-[#A8E6CF] text-[10px] font-black text-[#265C46] shrink-0"
                                >
                                  {copiedMavisUrl ? 'Đã copy ✓' : 'Copy URL'}
                                </button>
                              </div>
                            </div>
                          </li>
                        </ol>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-white border-t border-[#EFE2D2] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            disabled={saving || signingOut}
            onClick={handleLogoutClick}
            className="px-4 py-2.5 rounded-2xl border-2 border-[#FFD9DC] bg-[#FFF0F1] hover:bg-[#FFD9DC] text-[#B93440] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition-all"
          >
            {signingOut ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogOut className="w-4 h-4" />
            )}
            {t('profile.signOut')}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || signingOut}
              onClick={onClose}
              className="btn-cream px-4 py-2.5 text-xs sm:text-sm"
            >
              {t('profile.close')}
            </button>
            <button
              type="submit"
              form="mavis-profile-form"
              disabled={saving || signingOut}
              className="btn-sage px-5 py-2.5 text-xs sm:text-sm"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('profile.saving')}
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  {t('profile.saveChanges')}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
