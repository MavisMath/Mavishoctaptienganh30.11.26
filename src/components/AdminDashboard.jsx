import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Crown,
  Users,
  Activity,
  Sparkles,
  Ban,
  Search,
  RefreshCw,
  CheckCircle2,
  Lock,
  Unlock,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  BookOpenCheck,
  Clock,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import { UserAvatar } from './UserAvatar';
import { useLanguage } from '../context/LanguageContext';
import {
  ADMIN_EMAIL,
  isAdminEmail,
  fetchAllUsersForAdmin,
  adminUpdateUserControl,
} from '../services/userDataService';
import { getLocalTodayDateString } from '../utils/storage';
import { copyTextToClipboard } from '../utils/shareLink';

const ADMIN_FIRESTORE_RULES_SNIPPET = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() { return request.auth != null; }
    function isAdmin() {
      return isSignedIn() && request.auth.token.email.lower() == '${ADMIN_EMAIL}';
    }
    function isOwner(uid) { return isSignedIn() && request.auth.uid == uid; }

    function isValidUserPlanChange(oldData, newData) {
      let oldPlan = oldData.get('plan', oldData.get('tier', 'free'));
      let newPlan = newData.get('plan', oldPlan);
      let oldTrial = oldData.get('trial', {'used': false, 'startedAt': null, 'expiresAt': null, 'booksUsed': 0});
      let newTrial = newData.get('trial', oldTrial);
      let unchanged = (newPlan == oldPlan)
        && (newData.get('tier', oldData.get('tier', 'free')) == oldData.get('tier', 'free'))
        && (newTrial.get('used', false) == oldTrial.get('used', false))
        && (newTrial.get('expiresAt', null) == oldTrial.get('expiresAt', null));
      let validTrialStart = (oldPlan == 'free') && (newPlan == 'trial')
        && (oldTrial.get('used', false) == false) && (newTrial.get('used', false) == true)
        && (newTrial.get('expiresAt', null) is string);
      return unchanged || validTrialStart;
    }

    match /users/{userId} {
      allow read: if isAdmin() || isOwner(userId);
      allow create: if isAdmin() || (isOwner(userId)
        && request.resource.data.get('plan', 'free') == 'free'
        && request.resource.data.get('role', 'user') == 'user'
        && request.resource.data.get('isBanned', false) == false);
      allow update: if isAdmin() || (isOwner(userId)
        && request.resource.data.get('role', resource.data.get('role', 'user')) == resource.data.get('role', 'user')
        && request.resource.data.get('isBanned', resource.data.get('isBanned', false)) == resource.data.get('isBanned', false)
        && isValidUserPlanChange(resource.data, request.resource.data));
      allow delete: if isAdmin();

      match /profile/main {
        allow read: if isAdmin() || isOwner(userId);
        allow create: if isAdmin() || (isOwner(userId) && request.resource.data.get('plan', 'free') == 'free');
        allow update: if isAdmin() || (isOwner(userId) && isValidUserPlanChange(resource.data, request.resource.data));
      }
      match /worksheetCache/{hashId} { allow read, write: if isAdmin() || isOwner(userId); }
      match /{document=**} { allow read, write: if isAdmin() || isOwner(userId); }
    }
    match /focusStatus/{userId} {
      allow read: if true;
      allow write: if isAdmin() || isOwner(userId);
    }
  }
}`;

function isDateTodayLocal(isoStr, todayYmd) {
  if (!isoStr) return false;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return false;
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
  return ymd === todayYmd;
}

function formatLastActiveVi(isoStr) {
  if (!isoStr) return 'Chưa có dữ liệu';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return 'Chưa có dữ liệu';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'Vừa mới online';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminDashboard({ currentUser, onNotify }) {
  const { t } = useLanguage();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'today' | 'pro' | 'banned'
  const [busyUidKey, setBusyUidKey] = useState(''); // `${uid}_tier` | `${uid}_ban`
  const [copiedRules, setCopiedRules] = useState(false);

  const authorized = isAdminEmail(currentUser?.email);
  const todayStr = getLocalTodayDateString();

  const loadUsers = useCallback(async () => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    const res = await fetchAllUsersForAdmin();
    setUsers(res.users || []);
    setErrorMsg(res.error || '');
    setLoading(false);
  }, [authorized]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const stats = useMemo(() => {
    const total = users.length;
    const activeToday = users.filter((u) => isDateTodayLocal(u.lastActive, todayStr)).length;
    const paidCount = users.filter((u) => u.plan === 'pro' || u.plan === 'premium' || u.tier === 'pro').length;
    const trialCount = users.filter((u) => u.plan === 'trial').length;
    const premiumCount = users.filter((u) => u.plan === 'premium').length;
    const bannedCount = users.filter((u) => Boolean(u.isBanned)).length;
    return { total, activeToday, proCount: paidCount, trialCount, premiumCount, bannedCount };
  }, [users, todayStr]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const planId = u.plan || (u.tier === 'pro' ? 'pro' : 'free');
      if (filterMode === 'today' && !isDateTodayLocal(u.lastActive, todayStr)) return false;
      if (filterMode === 'trial' && planId !== 'trial') return false;
      if (filterMode === 'pro' && planId !== 'pro') return false;
      if (filterMode === 'premium' && planId !== 'premium') return false;
      if (filterMode === 'banned' && !u.isBanned) return false;
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.studyGoal || '').toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, filterMode, todayStr]);

  const handleChangePlan = async (targetUser, nextPlan) => {
    const currentPlan = targetUser.plan || (targetUser.tier === 'pro' ? 'pro' : 'free');
    if (currentPlan === nextPlan) return;
    const key = `${targetUser.uid}_tier`;
    setBusyUidKey(key);
    try {
      await adminUpdateUserControl(targetUser.uid, { plan: nextPlan });
      const nextTier = nextPlan === 'free' ? 'free' : 'pro';
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === targetUser.uid ? { ...u, plan: nextPlan, tier: nextTier } : u
        )
      );
      const labelMap = {
        free: 'Free',
        trial: 'Trial 24h',
        pro: 'Pro',
        premium: 'Premium',
      };
      onNotify?.(
        `✨ Đã chuyển "${targetUser.displayName}" sang gói ${labelMap[nextPlan] || nextPlan}!`,
        'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể cập nhật gói học lúc này.', 'error');
    } finally {
      setBusyUidKey('');
    }
  };

  const handleToggleBan = async (targetUser, nextBanned) => {
    if (isAdminEmail(targetUser.email)) {
      onNotify?.('Không thể tự khóa tài khoản Quản trị viên chính!', 'info');
      return;
    }
    if (Boolean(targetUser.isBanned) === nextBanned) return;
    const key = `${targetUser.uid}_ban`;
    setBusyUidKey(key);
    try {
      await adminUpdateUserControl(targetUser.uid, { isBanned: nextBanned });
      setUsers((prev) =>
        prev.map((u) => (u.uid === targetUser.uid ? { ...u, isBanned: nextBanned } : u))
      );
      onNotify?.(
        nextBanned
          ? `🔒 Đã khóa tài khoản "${targetUser.displayName}" (${targetUser.email}).`
          : `🔓 Đã mở khóa tài khoản "${targetUser.displayName}" hoạt động trở lại!`,
        nextBanned ? 'info' : 'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể cập nhật trạng thái khóa tài khoản.', 'error');
    } finally {
      setBusyUidKey('');
    }
  };

  const handleCopyRules = async () => {
    const ok = await copyTextToClipboard(ADMIN_FIRESTORE_RULES_SNIPPET);
    if (ok) {
      setCopiedRules(true);
      onNotify?.('Đã copy Firestore Rules cho quyền Quản trị!', 'success');
      window.setTimeout(() => setCopiedRules(false), 2500);
    }
  };

  if (!authorized) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="card-pastel p-8">
          <Lock className="w-10 h-10 text-[#B93440] mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-[#5C4033]">
            Khu vực dành riêng cho Quản trị viên
          </h2>
          <p className="text-sm text-[#7D5D4E] mt-1.5">
            Tài khoản hiện tại không có quyền truy cập trang Quản trị Thamie Study.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div data-no-vocab-highlight="true" className="max-w-6xl mx-auto px-4 pb-24 pt-4">
      {/* Compact Frosted Glass Admin Header */}
      <div className="page-header-glass p-4 sm:p-5 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl glass-inset flex items-center justify-center shrink-0 text-[#D9A526]">
              <Crown className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <h1 className="page-header-title font-display text-xl sm:text-2xl truncate">
              {t('admin.title')}
            </h1>
            <span className="page-header-desc text-xs hidden sm:inline truncate">
              · {currentUser?.email}
            </span>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={loadUsers}
            className="btn-cocoa px-4 py-2 text-xs sm:text-sm shrink-0 self-start md:self-center"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            {t('admin.refresh')}
          </button>
        </div>

        {/* 4 Quick Stat Cards (Borderless Soft Tints) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <div className="p-4 rounded-2xl glass-inset flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FCE8EA]/70 flex items-center justify-center shrink-0 text-[#D97A87]">
              <Users className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <div>
              <div className="text-[11px] font-semibold text-[#8C6D5D]">{t('admin.statTotal')}</div>
              <div className="font-display font-bold text-2xl text-[#5C4033] leading-tight">
                {stats.total}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-inset flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#EEFAF5] flex items-center justify-center shrink-0 text-[#265C46]">
              <Activity className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <div>
              <div className="text-[11px] font-semibold text-[#2E7D5E]">{t('admin.statToday')}</div>
              <div className="font-display font-bold text-2xl text-[#265C46] leading-tight">
                {stats.activeToday}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-inset flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FFF3CC] flex items-center justify-center shrink-0 text-[#B8820D]">
              <Sparkles className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <div>
              <div className="text-[11px] font-semibold text-[#8F6500]">{t('admin.statPro')}</div>
              <div className="font-display font-bold text-2xl text-[#9C6F04] leading-tight">
                {stats.proCount}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-inset flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FFF0F1] flex items-center justify-center shrink-0 text-[#B93440]">
              <Ban className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <div>
              <div className="text-[11px] font-semibold text-[#B93440]">{t('admin.statBanned')}</div>
              <div className="font-display font-bold text-2xl text-[#B93440] leading-tight">
                {stats.bannedCount}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Firestore Rules Permission Helper (if Admin hasn't pasted the Admin rule in Firebase Console yet) */}
      {errorMsg === 'PERMISSION_DENIED' && (
        <div className="mb-6 rounded-3xl bg-[#FFF8E3] border-2 border-[#F2D57E] p-5 space-y-3 animate-pop-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-black text-[#5C4033]">
              <AlertCircle className="w-5 h-5 text-[#D9A526] shrink-0" />
              Cần cấp quyền Admin trong Firestore Rules để đọc toàn bộ collection <code>users</code>
            </div>
            <button
              type="button"
              onClick={handleCopyRules}
              className={`px-3.5 py-1.5 text-xs ${copiedRules ? 'btn-sage' : 'btn-pink'}`}
            >
              {copiedRules ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Đã copy Rules!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy Firestore Rules
                </>
              )}
            </button>
          </div>
          <p className="text-xs text-[#7D5D4E] font-semibold">
            Vào <strong>Firebase Console → Firestore Database → Rules</strong>, dán đoạn rules dưới đây và bấm <strong>Publish</strong>, sau đó bấm <strong>Làm mới danh sách</strong>:
          </p>
          <pre className="p-3.5 rounded-2xl bg-white border border-[#EFE0B9] text-[11px] font-mono text-[#5C4033] overflow-x-auto leading-relaxed">
            {ADMIN_FIRESTORE_RULES_SNIPPET}
          </pre>
        </div>
      )}

      {errorMsg && errorMsg !== 'PERMISSION_DENIED' && (
        <div className="mb-5 p-4 rounded-2xl bg-[#FFF0F1] border-2 border-[#FF8B94] text-sm font-bold text-[#B93440] flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search + Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#9B7B6B] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm người dùng theo tên, email hoặc mục tiêu học..."
            className="w-full pl-11 pr-4 py-2.5 rounded-2xl border-2 border-[#EFE2D2] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `Tất cả (${stats.total})` },
            { id: 'today', label: `Hôm nay (${stats.activeToday})` },
            { id: 'trial', label: `Trial (${stats.trialCount})` },
            { id: 'pro', label: `Pro (${stats.proCount - stats.premiumCount})` },
            { id: 'premium', label: `Premium (${stats.premiumCount})` },
            { id: 'banned', label: `Bị khóa (${stats.bannedCount})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold border-2 transition-all ${
                filterMode === f.id
                  ? 'bg-[#5C4033] text-[#FFFDF5] border-[#5C4033]'
                  : 'bg-white text-[#5C4033] border-[#EFE2D2] hover:bg-[#FFF8E3]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* User Management Table */}
      <div className="card-pastel overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-2">
            <Loader2 className="w-8 h-8 animate-spin text-[#D97A87] mx-auto" />
            <p className="text-sm font-extrabold text-[#7D5D4E]">
              Đang tải danh sách người dùng từ Firestore...
            </p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-lg font-bold text-[#5C4033]">
              Chưa có người dùng phù hợp với bộ lọc này.
            </p>
            <p className="text-xs text-[#8C6D5D] mt-1">
              Mỗi người dùng đăng nhập vào Thamie Study sẽ tự động xuất hiện tại đây!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#FFF8E3] border-b-2 border-[#EFE2D2] text-[11px] font-black uppercase tracking-wide text-[#7D5D4E]">
                <tr>
                  <th className="py-3.5 px-4">Người dùng</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Online gần nhất</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-center">Hoạt động &amp; AI</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Gói học (4 cấp)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Trạng thái tài khoản</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E8DC] text-xs sm:text-sm">
                {filteredUsers.map((u) => {
                  const isRowAdmin = isAdminEmail(u.email);
                  const activeToday = isDateTodayLocal(u.lastActive, todayStr);
                  const currentPlan = isRowAdmin
                    ? 'premium'
                    : u.plan || (u.tier === 'pro' ? 'pro' : 'free');
                  const isBanned = Boolean(u.isBanned);
                  const tierBusy = busyUidKey === `${u.uid}_tier`;
                  const banBusy = busyUidKey === `${u.uid}_ban`;

                  return (
                    <tr
                      key={u.uid}
                      className={`transition-colors ${
                        isBanned
                          ? 'bg-[#FFF0F1]/55 hover:bg-[#FFF0F1]/80'
                          : 'bg-white/95 hover:bg-[#FFFDF5]'
                      }`}
                    >
                      {/* User Avatar + Name + Email */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-[210px]">
                          <UserAvatar
                            photoURL={u.photoURL}
                            displayName={u.displayName || u.email}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-[#5C4033] truncate max-w-[180px]">
                                {u.displayName}
                              </span>
                              {isRowAdmin && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-black px-2 py-0.5 rounded-full bg-[#FFE28A] text-[#5C4033]">
                                  <Crown className="w-3 h-3" /> Admin
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-[#8C6D5D] truncate max-w-[220px]">
                              {u.email || '(Chưa có email)'}
                            </div>
                            {u.studyGoal && (
                              <div className="text-[10px] font-bold text-[#9B7B6B] mt-0.5 truncate max-w-[200px]">
                                🎯 {u.studyGoal}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Last Active */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 font-bold text-[#5C4033]">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              activeToday ? 'bg-[#5CC49E] ring-2 ring-[#D4F5E6]' : 'bg-[#D6C5B3]'
                            }`}
                          />
                          <Clock className="w-3.5 h-3.5 text-[#9B7B6B]" />
                          <span>{formatLastActiveVi(u.lastActive)}</span>
                        </div>
                      </td>

                      {/* Total Exercises + AI Usage */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FFF8E3] border border-[#EFE0B9] font-black text-[#5C4033]">
                          <BookOpenCheck className="w-3.5 h-3.5 text-[#D97A87]" />
                          <span>{u.totalExercises} bài</span>
                        </div>
                        <div className="text-[10px] font-bold text-[#9B7B6B] mt-0.5">
                          ⭐ {u.xp} XP · AI: {u.usage?.dailyAiCount || 0}/ngày · Sách: {u.usage?.monthlyBooksCount || 0}/tháng
                        </div>
                      </td>

                      {/* Control 1: 4-Tier Plan Switch (Free / Trial / Pro / Premium) */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="inline-flex p-1 rounded-xl bg-[#FFF8E3] border border-[#EFE0B9] gap-1">
                          {[
                            { id: 'free', label: 'Free', activeCls: 'bg-[#5C4033] text-[#FFFDF5]' },
                            { id: 'trial', label: 'Trial', activeCls: 'bg-sky-500 text-white' },
                            { id: 'pro', label: 'Pro', activeCls: 'bg-[#FFE28A] text-[#5C4033] border border-[#D9A526]' },
                            { id: 'premium', label: 'Premium', activeCls: 'bg-violet-600 text-white' },
                          ].map((opt) => {
                            const active = currentPlan === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={tierBusy || (isRowAdmin && opt.id !== 'premium')}
                                onClick={() => handleChangePlan(u, opt.id)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all inline-flex items-center gap-1 disabled:opacity-55 ${
                                  active
                                    ? `${opt.activeCls} shadow-sm`
                                    : 'text-[#7D5D4E] hover:bg-white'
                                }`}
                              >
                                {tierBusy && active ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : null}
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>

                      {/* Control 2: Account Status Switch (Hoạt động / Khóa tài khoản) */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="inline-flex p-1 rounded-xl bg-[#FFFDF5] border border-[#EFE2D2] gap-1">
                          <button
                            type="button"
                            disabled={banBusy || !isBanned}
                            onClick={() => handleToggleBan(u, false)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all inline-flex items-center gap-1 ${
                              !isBanned
                                ? 'bg-[#D4F5E6] text-[#265C46] border border-[#8ADAB9]'
                                : 'text-[#7D5D4E] hover:bg-[#EEFAF5]'
                            }`}
                          >
                            {banBusy && isBanned ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            Hoạt động
                          </button>
                          <button
                            type="button"
                            disabled={banBusy || isBanned || isRowAdmin}
                            onClick={() => handleToggleBan(u, true)}
                            title={
                              isRowAdmin
                                ? 'Không thể khóa tài khoản Quản trị viên'
                                : 'Khóa quyền truy cập của tài khoản này'
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all inline-flex items-center gap-1 disabled:opacity-50 ${
                              isBanned
                                ? 'bg-[#FF8B94] text-white border border-[#E0636E] shadow-sm'
                                : 'text-[#B93440] hover:bg-[#FFF0F1]'
                            }`}
                          >
                            {banBusy && !isBanned ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isBanned ? (
                              <Lock className="w-3 h-3" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                            Khóa tài khoản
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
