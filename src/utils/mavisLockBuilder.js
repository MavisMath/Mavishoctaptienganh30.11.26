// Pure-ASCII Windows Strict Focus Script Builders for Thamie Study
// Generates:
// 1. MavisLock.ps1 (2-layer blocker: Hosts file + Desktop/UWP/Electron Apps & Browser Tabs)
// 2. CaiDatMavisLock.bat (Auto-UAC installer embedding MavisLock.ps1 via Base64 -> Scheduled Task ONLOGON HIGHEST)
// 3. GoMavisLock.bat (Auto-UAC uninstaller stopping task/process, restoring hosts, flushing DNS, deleting folder)

export const DEFAULT_WIN_BLOCKED_APPS =
  'Messenger, Facebook, Discord, Steam, LeagueClient, Valorant, RobloxPlayerBeta, EpicGamesLauncher';

export const DEFAULT_WIN_BLOCKED_DOMAINS =
  'facebook.com, messenger.com, youtube.com, instagram.com, tiktok.com, netflix.com';

export const DEFAULT_WIN_BLOCKED_TABS = 'TikTok, YouTube, Facebook, Instagram, Netflix';

export const WIN_LOCK_STORAGE_KEY = 'mavis_win_strict_focus_config_v2';

const PROTECTED_STUDY_DOMAINS = new Set([
  'mavisstudy.vercel.app',
  'localhost',
  '127.0.0.1',
]);

/**
 * Strips Vietnamese diacritics and any non-ASCII chars so generated .bat and .ps1
 * files are 100% pure printable ASCII (0x20-0x7E) with CRLF line endings.
 */
export function toPureAscii(raw) {
  return String(raw || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

function escapePsSingleQuotes(str) {
  return toPureAscii(str).replace(/'/g, "''");
}

function encodeAsciiToBase64(asciiText) {
  const bytes = new TextEncoder().encode(asciiText);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function extractHostFromUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    return toPureAscii(u.hostname || '').toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function parseBlockedDomains(rawText, mavisUrl = '') {
  const studyHost = extractHostFromUrl(mavisUrl);
  const blockedSet = new Set();
  const out = [];

  for (const part of String(rawText || '').split(/[,;\n\s]+/)) {
    let clean = toPureAscii(part).toLowerCase();
    clean = clean.replace(/^https?:\/\//i, '');
    clean = clean.split('/')[0].split('?')[0].split('#')[0].split(':')[0];
    clean = clean.replace(/^(?:www\.|m\.|web\.)+/i, '');
    clean = clean.replace(/[^a-z0-9.-]/g, '').replace(/^\.+|\.+$/g, '');

    if (!clean || !clean.includes('.') || clean.length < 4) continue;
    if (
      PROTECTED_STUDY_DOMAINS.has(clean) ||
      clean === 'mavisstudy.vercel.app' ||
      (studyHost && clean === studyHost)
    ) {
      continue;
    }
    if (!blockedSet.has(clean)) {
      blockedSet.add(clean);
      out.push(clean);
    }
  }

  return out;
}

export function parseBlockedProcesses(rawText) {
  const seen = new Set();
  const out = [];
  for (const part of String(rawText || '').split(/[,;\n]+/)) {
    const clean = toPureAscii(part).replace(/\.exe$/i, '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function parseBlockedKeywords(rawText) {
  const seen = new Set();
  const out = [];
  for (const part of String(rawText || '').split(/[,;\n]+/)) {
    const clean = toPureAscii(part).trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Generates pure-ASCII PowerShell 5.1+ daemon script `C:\ProgramData\MavisLock\MavisLock.ps1`.
 */
export function buildMavisLockPowerShellScript({
  apiUrl,
  mavisUrl = 'https://mavisstudy.vercel.app',
  blockedAppsText = DEFAULT_WIN_BLOCKED_APPS,
  blockedDomainsText = DEFAULT_WIN_BLOCKED_DOMAINS,
  blockedTabsText = DEFAULT_WIN_BLOCKED_TABS,
}) {
  const safeApiUrl = escapePsSingleQuotes(apiUrl);
  const safeMavisUrl = escapePsSingleQuotes(mavisUrl || 'https://mavisstudy.vercel.app');
  const studyHost = extractHostFromUrl(mavisUrl);

  const apps = parseBlockedProcesses(blockedAppsText);
  const domains = parseBlockedDomains(blockedDomainsText, mavisUrl);
  const tabs = parseBlockedKeywords(blockedTabsText);

  const whitelistHosts = Array.from(
    new Set(['mavisstudy.vercel.app', 'localhost', '127.0.0.1', ...(studyHost ? [studyHost] : [])])
  );

  const psApps = apps.map((a) => `'${escapePsSingleQuotes(a)}'`).join(', ');
  const psDomains = domains.map((d) => `'${escapePsSingleQuotes(d)}'`).join(', ');
  const psTabs = tabs.map((t) => `'${escapePsSingleQuotes(t)}'`).join(', ');
  const psWhitelist = whitelistHosts.map((h) => `'${escapePsSingleQuotes(h)}'`).join(', ');

  return [
    '# ================================================================',
    '# Thamie Study / MavisStudy - Strict Focus Mode (2-Layer Blocker)',
    '# Chay ngam tren Windows qua Scheduled Task MavisStudyStrictFocus',
    '# Kiem tra API daily-status moi 15 giay (Hosts + App/Game + Tab)',
    '# ================================================================',
    '',
    "$ErrorActionPreference = 'SilentlyContinue'",
    '',
    '# Single-instance guard so only one MavisLock daemon runs at a time',
    '$CreatedNew = $false',
    '$LockMutex = New-Object System.Threading.Mutex($true, "Global\\MavisStudyStrictFocusMutex", [ref]$CreatedNew)',
    'if (-not $CreatedNew) {',
    '    exit 0',
    '}',
    '',
    `$ApiUrl = '${safeApiUrl}'`,
    `$MavisUrl = '${safeMavisUrl}'`,
    '$CheckIntervalSeconds = 15',
    '$HostsPath = Join-Path $env:SystemRoot "System32\\drivers\\etc\\hosts"',
    "$StartMarker = '# >>> MAVISLOCK_START'",
    "$EndMarker = '# <<< MAVISLOCK_END'",
    `$WhitelistDomains = @(${psWhitelist})`,
    `$BlockedDomains = @(${psDomains})`,
    `$BlockedProcesses = @(${psApps})`,
    `$BlockedBrowserKeywords = @(${psTabs})`,
    "$BrowserNames = @('chrome', 'msedge', 'brave', 'firefox', 'opera', 'coccoc', 'vivaldi')",
    "$ProtectedSystemProcs = @('explorer', 'svchost', 'lsass', 'csrss', 'winlogon', 'dwm', 'powershell', 'pwsh', 'cmd', 'conhost', 'sihost', 'taskhostw', 'searchhost', 'runtimebroker', 'applicationframehost', 'chrome', 'msedge', 'brave', 'firefox', 'opera', 'coccoc', 'vivaldi')",
    '',
    'function Build-MavisHostsBlock {',
    '    if ($BlockedDomains.Count -eq 0) { return "" }',
    '    $lines = New-Object System.Collections.Generic.List[string]',
    '    $lines.Add($StartMarker)',
    '    $seenHost = @{}',
    '    foreach ($rawDomain in $BlockedDomains) {',
    '        $d = ("$rawDomain").Trim().ToLower()',
    '        if (-not $d) { continue }',
    '        if ($WhitelistDomains -contains $d -or $d -eq "mavisstudy.vercel.app") { continue }',
    '        $variants = @($d, "www.$d", "m.$d", "web.$d")',
    '        foreach ($hostName in $variants) {',
    '            if ($WhitelistDomains -contains $hostName -or $hostName -like "*mavisstudy.vercel.app*") { continue }',
    '            if ($seenHost.ContainsKey($hostName)) { continue }',
    '            $seenHost[$hostName] = $true',
    '            $lines.Add("127.0.0.1 $hostName")',
    '            $lines.Add("::1 $hostName")',
    '        }',
    '    }',
    '    $lines.Add($EndMarker)',
    '    if ($lines.Count -le 2) { return "" }',
    '    return ($lines -join "`r`n")',
    '}',
    '',
    'function Strip-MavisHostsBlock([string]$RawText) {',
    '    if (-not $RawText) { return "" }',
    '    $allLines = $RawText -split "`r?`n"',
    '    $kept = New-Object System.Collections.Generic.List[string]',
    '    $inside = $false',
    '    foreach ($line in $allLines) {',
    '        $trim = $line.Trim()',
    '        if ($trim -eq $StartMarker) {',
    '            $inside = $true',
    '            continue',
    '        }',
    '        if ($inside) {',
    '            if ($trim -eq $EndMarker) { $inside = $false }',
    '            continue',
    '        }',
    '        $kept.Add($line)',
    '    }',
    '    return (($kept -join "`r`n").TrimEnd())',
    '}',
    '',
    'function Write-HostsFileSafe([string]$NewContent) {',
    '    for ($attempt = 1; $attempt -le 3; $attempt++) {',
    '        try {',
    '            $item = Get-Item -LiteralPath $HostsPath -ErrorAction SilentlyContinue',
    '            if ($item -and $item.IsReadOnly) { $item.IsReadOnly = $false }',
    '            $enc = New-Object System.Text.UTF8Encoding($false)',
    '            [System.IO.File]::WriteAllText($HostsPath, $NewContent, $enc)',
    '            Start-Process -FilePath "ipconfig.exe" -ArgumentList "/flushdns" -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue',
    '            return $true',
    '        } catch {',
    '            Start-Sleep -Milliseconds 350',
    '        }',
    '    }',
    '    return $false',
    '}',
    '',
    'function Enable-MavisHostsBlock {',
    '    $desiredBlock = Build-MavisHostsBlock',
    '    if (-not $desiredBlock) { return }',
    '    $currentRaw = ""',
    '    if (Test-Path -LiteralPath $HostsPath) {',
    '        $currentRaw = [System.IO.File]::ReadAllText($HostsPath)',
    '    }',
    '    if ($currentRaw.Contains($desiredBlock)) {',
    '        return',
    '    }',
    '    $cleanBase = Strip-MavisHostsBlock $currentRaw',
    '    $nextContent = if ($cleanBase) { "$cleanBase`r`n`r`n$desiredBlock`r`n" } else { "$desiredBlock`r`n" }',
    '    $null = Write-HostsFileSafe $nextContent',
    '}',
    '',
    'function Disable-MavisHostsBlock {',
    '    if (-not (Test-Path -LiteralPath $HostsPath)) { return }',
    '    $currentRaw = [System.IO.File]::ReadAllText($HostsPath)',
    '    if (-not $currentRaw.Contains($StartMarker)) {',
    '        return',
    '    }',
    '    $cleanBase = Strip-MavisHostsBlock $currentRaw',
    '    $nextContent = if ($cleanBase) { "$cleanBase`r`n" } else { "" }',
    '    $null = Write-HostsFileSafe $nextContent',
    '}',
    '',
    'function Stop-BlockedAppsAndTabs {',
    '    $allProcs = Get-Process -ErrorAction SilentlyContinue',
    '    if (-not $allProcs) { return }',
    '',
    '    # 1. Dong cac ung dung / game / Microsoft Store / Electron app da cau hinh',
    '    foreach ($target in $BlockedProcesses) {',
    '        $tLower = ("$target").Trim().ToLower()',
    '        if (-not $tLower) { continue }',
    '        foreach ($p in $allProcs) {',
    '            $pName = ("$($p.ProcessName)").ToLower()',
    '            if ($ProtectedSystemProcs -contains $pName) {',
    '                # For UWP apps hosted inside ApplicationFrameHost (e.g. Messenger/Facebook Store App), close only matching window',
    '                if ($pName -eq "applicationframehost" -and $p.MainWindowTitle) {',
    '                    $uwpTitle = "$($p.MainWindowTitle)"',
    '                    if ($uwpTitle -notmatch "Thamie Study|MavisStudy" -and $uwpTitle -match [regex]::Escape($target)) {',
    '                        $null = $p.CloseMainWindow()',
    '                    }',
    '                }',
    '                continue',
    '            }',
    '            $isExact = ($pName -eq $tLower)',
    '            $isWildcard = ($tLower.Length -ge 4 -and $pName -like "*$tLower*")',
    '            $isTitleMatch = ($p.MainWindowTitle -and $tLower.Length -ge 4 -and $p.MainWindowTitle -notmatch "Thamie Study|MavisStudy" -and $p.MainWindowTitle -match [regex]::Escape($target))',
    '            if ($isExact -or $isWildcard -or $isTitleMatch) {',
    '                Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue',
    '            }',
    '        }',
    '    }',
    '',
    '    # 2. Lop phu: dong cua so/tab trinh duyet dang mo san khop tu khoa (luon bao ve Thamie Study / MavisStudy)',
    '    if ($BlockedBrowserKeywords.Count -gt 0) {',
    '        $browsers = $allProcs | Where-Object { ($BrowserNames -contains $_.ProcessName.ToLower()) -and $_.MainWindowTitle }',
    '        foreach ($b in $browsers) {',
    '            $title = "$($b.MainWindowTitle)"',
    '            if ($title -match "Thamie Study|MavisStudy|localhost:5173|localhost:5174") { continue }',
    '            foreach ($kw in $BlockedBrowserKeywords) {',
    '                if ($title -match [regex]::Escape($kw)) {',
    '                    $null = $b.CloseMainWindow()',
    '                    break',
    '                }',
    '            }',
    '        }',
    '    }',
    '}',
    '',
    '$LastState = "UNKNOWN"',
    '',
    'try {',
    '    while ($true) {',
    '        $status = $null',
    '        try {',
    '            $resp = Invoke-RestMethod -Uri $ApiUrl -Method Get -TimeoutSec 10 -ErrorAction Stop',
    '            $status = ("$resp").Trim().ToUpper()',
    '        } catch {',
    '            $status = $null',
    '        }',
    '',
    '        if ($status -and ($status -like "*UNLOCKED*")) {',
    '            if ($LastState -ne "UNLOCKED") {',
    '                Disable-MavisHostsBlock',
    '                $LastState = "UNLOCKED"',
    '            }',
    '        } elseif ($status -and ($status -like "*LOCKED*")) {',
    '            if ($LastState -ne "LOCKED") {',
    '                Enable-MavisHostsBlock',
    '                $LastState = "LOCKED"',
    '            } else {',
    '                # Re-ensure hosts block only if manually altered (no disk write when unchanged)',
    '                Enable-MavisHostsBlock',
    '            }',
    '            Stop-BlockedAppsAndTabs',
    '        } elseif ($LastState -eq "LOCKED") {',
    '            # Offline while already LOCKED -> keep enforcing local protection',
    '            Stop-BlockedAppsAndTabs',
    '        }',
    '',
    '        Start-Sleep -Seconds $CheckIntervalSeconds',
    '    }',
    '} finally {',
    '    try { $LockMutex.ReleaseMutex() } catch {}',
    '    try { $LockMutex.Dispose() } catch {}',
    '}',
    '',
  ].join('\r\n');
}

/**
 * Generates pure-ASCII `CaiDatMavisLock.bat` embedding `MavisLock.ps1` as chunked Base64
 * so CMD NEVER hits special-character escaping bugs (%, !, ^, >, |, &).
 */
export function buildCaiDatMavisLockBat({
  apiUrl,
  mavisUrl = 'https://mavisstudy.vercel.app',
  blockedAppsText = DEFAULT_WIN_BLOCKED_APPS,
  blockedDomainsText = DEFAULT_WIN_BLOCKED_DOMAINS,
  blockedTabsText = DEFAULT_WIN_BLOCKED_TABS,
}) {
  const psScript = buildMavisLockPowerShellScript({
    apiUrl,
    mavisUrl,
    blockedAppsText,
    blockedDomainsText,
    blockedTabsText,
  });
  const base64 = encodeAsciiToBase64(psScript);
  const b64Chunks = [];
  for (let i = 0; i < base64.length; i += 120) {
    b64Chunks.push(base64.slice(i, i + 120));
  }

  // PowerShell snippet (also Base64-encoded for -EncodedCommand OR passed safely via simple ASCII)
  // to register the Scheduled Task with ONLOGON, HIGHEST, battery-safe, auto-restart & immediate launch!
  const registerPsLines = [
    '$ErrorActionPreference = "Stop"',
    '$InstallDir = "C:\\ProgramData\\MavisLock"',
    '$PsPath = Join-Path $InstallDir "MavisLock.ps1"',
    '$B64Path = Join-Path $InstallDir "MavisLock.b64"',
    '$TaskName = "MavisStudyStrictFocus"',
    '$b64 = ((Get-Content -LiteralPath $B64Path) -join "").Trim()',
    '$bytes = [System.Convert]::FromBase64String($b64)',
    '[System.IO.File]::WriteAllBytes($PsPath, $bytes)',
    'Remove-Item -LiteralPath $B64Path -Force -ErrorAction SilentlyContinue',
    'try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch {}',
    'Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*MavisLock.ps1*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }',
    '$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PsPath`""',
    '$Trigger = New-ScheduledTaskTrigger -AtLogOn',
    '$UserId = if ($env:USERDOMAIN) { "$env:USERDOMAIN\\$env:USERNAME" } else { "$env:USERNAME" }',
    '$Principal = New-ScheduledTaskPrincipal -UserId $UserId -LogonType Interactive -RunLevel Highest',
    '$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Days 0) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew',
    'Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings -Description "Thamie Study Strict Focus Mode (2-layer hosts + app blocker)" -Force | Out-Null',
    'Start-ScheduledTask -TaskName $TaskName',
  ].join('\r\n');

  const registerB64 = encodeAsciiToBase64(registerPsLines);
  const regChunks = [];
  for (let i = 0; i < registerB64.length; i += 120) {
    regChunks.push(registerB64.slice(i, i + 120));
  }

  return [
    '@echo off',
    'setlocal EnableExtensions',
    'title Thamie Study - Cai Dat Che Do Ky Luat (MavisLock)',
    '',
    'REM 1. Tu dong kiem tra va nang quyen Administrator (UAC)',
    'net session >nul 2>&1',
    'if %errorlevel% neq 0 (',
    '    echo Dang yeu cau quyen Administrator... Vui long bam Yes tren hop thoai UAC.',
    '    set "MAVIS_SELF=%~f0"',
    '    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath $env:MAVIS_SELF -Verb RunAs"',
    '    exit /b',
    ')',
    '',
    'echo ============================================================',
    'echo   THAMIE STUDY - CAI DAT CHE DO KY LUAT (MAVISLOCK)',
    'echo ============================================================',
    'echo.',
    '',
    'set "INSTALL_DIR=C:\\ProgramData\\MavisLock"',
    'set "B64_PS=%INSTALL_DIR%\\MavisLock.b64"',
    'set "B64_REG=%INSTALL_DIR%\\RegisterTask.b64"',
    'set "REG_PS=%INSTALL_DIR%\\RegisterTask.ps1"',
    '',
    'if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"',
    'if exist "%B64_PS%" del /f /q "%B64_PS%" >nul 2>&1',
    'if exist "%B64_REG%" del /f /q "%B64_REG%" >nul 2>&1',
    'if exist "%REG_PS%" del /f /q "%REG_PS%" >nul 2>&1',
    '',
    'echo [1/3] Dang ghi script MavisLock.ps1 vao C:\\ProgramData\\MavisLock ...',
    ...b64Chunks.map((chunk) => `>>"%B64_PS%" echo ${chunk}`),
    ...regChunks.map((chunk) => `>>"%B64_REG%" echo ${chunk}`),
    '',
    'echo [2/3] Dang tao Scheduled Task MavisStudyStrictFocus (chay ngam ONLOGON + Admin)...',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$b=((Get-Content -LiteralPath \'%B64_REG%\') -join \'\').Trim(); [IO.File]::WriteAllBytes(\'%REG_PS%\',[Convert]::FromBase64String($b)); & \'%REG_PS%\'"',
    'set "INSTALL_ERR=%errorlevel%"',
    'if exist "%B64_REG%" del /f /q "%B64_REG%" >nul 2>&1',
    'if exist "%REG_PS%" del /f /q "%REG_PS%" >nul 2>&1',
    '',
    'if %INSTALL_ERR% neq 0 (',
    '    echo.',
    '    echo [LOI] Khong the hoan tat cai dat (Ma loi: %INSTALL_ERR%).',
    '    echo Vui long thu nhay dup lai file va bam Yes khi Windows hoi quyen Admin.',
    '    echo.',
    '    pause',
    '    exit /b %INSTALL_ERR%',
    ')',
    '',
    'echo [3/3] Da khoi chay MavisStudyStrictFocus thanh cong!',
    'echo.',
    'echo ============================================================',
    'echo   CAI DAT THANH CONG!',
    'echo   - Script luu co dinh tai: C:\\ProgramData\\MavisLock\\MavisLock.ps1',
    'echo   - Tu dong chay ngam moi khi mo may Windows (khong hoi lai UAC)',
    'echo   - Hoan thanh muc tieu hom nay tren Thamie Study de tu dong MO KHOA!',
    'echo   - Ban co the xoa file CaiDatMavisLock.bat trong Downloads.',
    'echo ============================================================',
    'echo.',
    'pause',
    'exit /b 0',
    '',
  ].join('\r\n');
}

/**
 * Generates pure-ASCII `GoMavisLock.bat` (clean uninstaller: elevates Admin, stops & deletes task,
 * kills running MavisLock.ps1, restores hosts file, flushes DNS, deletes C:\ProgramData\MavisLock).
 */
export function buildGoMavisLockBat() {
  const uninstallPsLines = [
    '$ErrorActionPreference = "SilentlyContinue"',
    '$TaskName = "MavisStudyStrictFocus"',
    '$InstallDir = "C:\\ProgramData\\MavisLock"',
    '$HostsPath = Join-Path $env:SystemRoot "System32\\drivers\\etc\\hosts"',
    '$StartMarker = "# >>> MAVISLOCK_START"',
    '$EndMarker = "# <<< MAVISLOCK_END"',
    '',
    'try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch {}',
    'try { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue } catch {}',
    'Start-Process -FilePath "schtasks.exe" -ArgumentList "/Delete /TN MavisStudyStrictFocus /F" -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue',
    '',
    'Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*MavisLock.ps1*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }',
    '',
    'if (Test-Path -LiteralPath $HostsPath) {',
    '    $raw = [System.IO.File]::ReadAllText($HostsPath)',
    '    if ($raw.Contains($StartMarker)) {',
    '        $lines = $raw -split "`r?`n"',
    '        $kept = New-Object System.Collections.Generic.List[string]',
    '        $inside = $false',
    '        foreach ($line in $lines) {',
    '            $t = $line.Trim()',
    '            if ($t -eq $StartMarker) { $inside = $true; continue }',
    '            if ($inside) {',
    '                if ($t -eq $EndMarker) { $inside = $false }',
    '                continue',
    '            }',
    '            $kept.Add($line)',
    '        }',
    '        $clean = (($kept -join "`r`n").TrimEnd())',
    '        $nextContent = if ($clean) { "$clean`r`n" } else { "" }',
    '        $item = Get-Item -LiteralPath $HostsPath -ErrorAction SilentlyContinue',
    '        if ($item -and $item.IsReadOnly) { $item.IsReadOnly = $false }',
    '        $enc = New-Object System.Text.UTF8Encoding($false)',
    '        [System.IO.File]::WriteAllText($HostsPath, $nextContent, $enc)',
    '    }',
    '}',
    '',
    'Start-Process -FilePath "ipconfig.exe" -ArgumentList "/flushdns" -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue',
    'if (Test-Path -LiteralPath $InstallDir) {',
    '    Remove-Item -LiteralPath $InstallDir -Recurse -Force -ErrorAction SilentlyContinue',
    '}',
  ].join('\r\n');

  const uninstB64 = encodeAsciiToBase64(uninstallPsLines);
  const chunks = [];
  for (let i = 0; i < uninstB64.length; i += 120) {
    chunks.push(uninstB64.slice(i, i + 120));
  }

  return [
    '@echo off',
    'setlocal EnableExtensions',
    'title Thamie Study - Go Cai Dat Che Do Ky Luat (GoMavisLock)',
    '',
    'REM 1. Tu dong kiem tra va nang quyen Administrator (UAC)',
    'net session >nul 2>&1',
    'if %errorlevel% neq 0 (',
    '    echo Dang yeu cau quyen Administrator... Vui long bam Yes tren hop thoai UAC.',
    '    set "MAVIS_SELF=%~f0"',
    '    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath $env:MAVIS_SELF -Verb RunAs"',
    '    exit /b',
    ')',
    '',
    'echo ============================================================',
    'echo   THAMIE STUDY - GO CAI DAT CHE DO KY LUAT (MAVISLOCK)',
    'echo ============================================================',
    'echo.',
    'echo Dang dung tien trinh, xoa Scheduled Task va khoi phuc file hosts...',
    '',
    'set "TMP_B64=C:\\Windows\\Temp\\GoMavisLock_%RANDOM%.b64"',
    'set "TMP_PS=C:\\Windows\\Temp\\GoMavisLock_%RANDOM%.ps1"',
    'if exist "%TMP_B64%" del /f /q "%TMP_B64%" >nul 2>&1',
    'if exist "%TMP_PS%" del /f /q "%TMP_PS%" >nul 2>&1',
    ...chunks.map((chunk) => `>>"%TMP_B64%" echo ${chunk}`),
    '',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$b=((Get-Content -LiteralPath \'%TMP_B64%\') -join \'\').Trim(); [IO.File]::WriteAllBytes(\'%TMP_PS%\',[Convert]::FromBase64String($b)); & \'%TMP_PS%\'"',
    'if exist "%TMP_B64%" del /f /q "%TMP_B64%" >nul 2>&1',
    'if exist "%TMP_PS%" del /f /q "%TMP_PS%" >nul 2>&1',
    '',
    'echo.',
    'echo ============================================================',
    'echo   DA GO CAI DAT MAVISLOCK THANH CONG!',
    'echo   - Da dung va xoa Scheduled Task MavisStudyStrictFocus',
    'echo   - Da xoa sach vung chan khoi file hosts va flush DNS',
    'echo   - Da xoa thu muc C:\\ProgramData\\MavisLock',
    'echo ============================================================',
    'echo.',
    'pause',
    'exit /b 0',
    '',
  ].join('\r\n');
}
