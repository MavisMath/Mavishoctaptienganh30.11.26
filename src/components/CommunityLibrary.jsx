import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Globe,
  Search,
  Heart,
  Download,
  BookOpen,
  Music2,
  Star,
  CheckCircle2,
  Trash2,
  Pin,
  PinOff,
  Loader2,
  RefreshCw,
  X,
  Play,
  Sparkles,
  User,
  ExternalLink,
  Calendar,
  Megaphone,
  MessageSquarePlus,
  Settings,
  Users,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import AdminEcosystemModal from './AdminEcosystemModal';
import { InfoTooltip } from './Tooltip';
import { getYoutubeThumbnail } from '../data/studyMusicCatalog';
import {
  DEFAULT_ECOSYSTEM_CONFIG,
  fetchCommunityPosts,
  toggleCommunityPostLike,
  incrementCommunityPostClones,
  setCommunityPostDefaultTemplate,
  deleteCommunityPost,
  communityPostToRoadmapTemplate,
  fetchAllFeedbacks,
} from '../services/userDataService';
import { getRoadmapSchedules } from '../utils/storage';

const FILTER_CHIPS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'official', label: '⭐ Mẫu chính chủ' },
  { id: 'roadmap', label: '📚 Lộ trình' },
  { id: 'song', label: '🎵 Bài hát' },
];

function formatRelativeDate(iso) {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs} giờ trước`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 30) return `${diffDays} ngày trước`;
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export default function CommunityLibrary({
  isTabActive = true,
  refreshToken = 0,
  feedbackRefreshToken = 0,
  roadmapSyncVersion = 0,
  authUserId = null,
  isAdminUser = false,
  customTracks = [],
  ecosystemConfig = DEFAULT_ECOSYSTEM_CONFIG,
  onEcosystemConfigChanged,
  onOpenFeedback,
  onSaveCommunityRoadmap,
  onSaveCommunitySong,
  onOpenRoadmapTab,
  onOpenSelfStudyTab,
  onOpenAuth,
  onNotify,
}) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'official' | 'roadmap' | 'song'
  const [sortBy, setSortBy] = useState('popular'); // 'popular' | 'newest'
  const [previewPost, setPreviewPost] = useState(null);
  const [savingPostId, setSavingPostId] = useState(null);
  const [busyAdminId, setBusyAdminId] = useState(null);
  const [likingId, setLikingId] = useState(null);
  const [justSavedIds, setJustSavedIds] = useState(() => new Set());
  // Admin Ecosystem Manager & Feedback Inbox
  const [showAdminEcosystemModal, setShowAdminEcosystemModal] = useState(false);
  const [adminFeedbacks, setAdminFeedbacks] = useState([]);
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(false);

  // Track user's current roadmaps live so saved/owned status is always accurate
  const userRoadmaps = useMemo(() => {
    void roadmapSyncVersion;
    void justSavedIds;
    return getRoadmapSchedules();
  }, [roadmapSyncVersion, justSavedIds]);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchCommunityPosts();
      setPosts(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isTabActive) return;
    loadPosts();
  }, [isTabActive, refreshToken, loadPosts]);

  const loadAdminFeedbacks = useCallback(async () => {
    if (!isAdminUser) return;
    setLoadingFeedbacks(true);
    try {
      const items = await fetchAllFeedbacks();
      setAdminFeedbacks(items);
    } finally {
      setLoadingFeedbacks(false);
    }
  }, [isAdminUser]);

  useEffect(() => {
    if (!isAdminUser || !isTabActive) return;
    loadAdminFeedbacks();
  }, [isAdminUser, isTabActive, feedbackRefreshToken, loadAdminFeedbacks]);

  const unreadFeedbackCount = useMemo(
    () => adminFeedbacks.filter((f) => f.status !== 'resolved').length,
    [adminFeedbacks]
  );

  const handleJoinFacebookGroup = () => {
    const url = String(ecosystemConfig?.fbGroupUrl || '').trim();
    if (!url) {
      onNotify?.('Admin đang cập nhật link Group Facebook!', 'info');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Determine whether the current user already owns or saved this post
  const isPostSavedByUser = useCallback(
    (post) => {
      if (!post) return false;
      if (justSavedIds.has(post.id)) return true;

      if (post.type === 'roadmap') {
        const srcId = post.sourceRoadmapId || post.payload?.sourceRoadmapId || '';
        return userRoadmaps.some(
          (rm) =>
            rm.sourceTemplateId === post.id ||
            rm.templateId === post.id ||
            (srcId && rm.id === srcId)
        );
      }

      if (post.type === 'song') {
        const vid = String(post.payload?.videoId || '').trim();
        const url = String(post.payload?.externalUrl || '').trim();
        return (customTracks || []).some(
          (tr) =>
            tr.sourceCommunityPostId === post.id ||
            (vid && tr.videoId === vid) ||
            (url && tr.externalUrl === url)
        );
      }
      return false;
    },
    [justSavedIds, userRoadmaps, customTracks]
  );

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (activeFilter === 'official' && !(p.isDefaultTemplate || p.isAdminPost)) return false;
      if (activeFilter === 'roadmap' && p.type !== 'roadmap') return false;
      if (activeFilter === 'song' && p.type !== 'song') return false;

      if (!q) return true;
      const hay = [
        p.title,
        p.description,
        p.authorName,
        ...(p.tags || []),
        p.payload?.roadmap?.subject || '',
        p.payload?.artist || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    return list.sort((a, b) => {
      if (sortBy === 'newest') {
        return Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
      }
      // Popularity score: default templates float softly on tie, weighted by likes & clones
      const scoreA = (a.likesCount || 0) * 2 + (a.clonesCount || 0) * 3 + (a.isDefaultTemplate ? 2 : 0);
      const scoreB = (b.likesCount || 0) * 2 + (b.clonesCount || 0) * 3 + (b.isDefaultTemplate ? 2 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
    });
  }, [posts, activeFilter, searchQuery, sortBy]);

  const handleToggleLike = async (e, post) => {
    e?.stopPropagation();
    if (!authUserId) {
      onNotify?.('Vui lòng đăng nhập tài khoản để thả tim bài chia sẻ nhé!', 'info');
      onOpenAuth?.();
      return;
    }
    if (likingId === post.id) return;
    setLikingId(post.id);

    // Optimistic update
    const alreadyLiked = (post.likedBy || []).includes(authUserId);
    const optimisticLikedBy = alreadyLiked
      ? (post.likedBy || []).filter((id) => id !== authUserId)
      : [...(post.likedBy || []), authUserId];
    const applyPatch = (item) =>
      item.id === post.id
        ? { ...item, likedBy: optimisticLikedBy, likesCount: optimisticLikedBy.length }
        : item;

    setPosts((prev) => prev.map(applyPatch));
    setPreviewPost((prev) => (prev && prev.id === post.id ? applyPatch(prev) : prev));

    try {
      const res = await toggleCommunityPostLike(post.id, authUserId);
      if (res) {
        const confirmPatch = (item) =>
          item.id === post.id
            ? { ...item, likedBy: res.likedBy, likesCount: res.likesCount }
            : item;
        setPosts((prev) => prev.map(confirmPatch));
        setPreviewPost((prev) => (prev && prev.id === post.id ? confirmPatch(prev) : prev));
      }
    } catch {
      // Revert on failure
      loadPosts();
      onNotify?.('Không thể cập nhật lượt thích lúc này.', 'error');
    } finally {
      setLikingId(null);
    }
  };

  const handleSaveToStudy = async (e, post) => {
    e?.stopPropagation();
    if (!post || savingPostId === post.id) return;

    // If already saved -> jump straight to the respective tab!
    if (isPostSavedByUser(post)) {
      setPreviewPost(null);
      if (post.type === 'song') {
        onOpenSelfStudyTab?.();
      } else {
        onOpenRoadmapTab?.();
      }
      return;
    }

    setSavingPostId(post.id);
    try {
      if (post.type === 'roadmap') {
        const tpl = communityPostToRoadmapTemplate(post);
        if (!tpl) {
          onNotify?.('Dữ liệu lộ trình này không hợp lệ.', 'error');
          return;
        }
        await onSaveCommunityRoadmap?.(tpl, post);
      } else {
        await onSaveCommunitySong?.(post.payload, post);
      }

      setJustSavedIds((prev) => new Set([...prev, post.id]));

      // Increment clonesCount in Firestore & local UI
      const nextCount = await incrementCommunityPostClones(post.id);
      const bump = (item) =>
        item.id === post.id
          ? { ...item, clonesCount: nextCount != null ? nextCount : (item.clonesCount || 0) + 1 }
          : item;
      setPosts((prev) => prev.map(bump));
      setPreviewPost((prev) => (prev && prev.id === post.id ? bump(prev) : prev));
    } catch (err) {
      onNotify?.(err?.message || 'Không thể lưu tài nguyên này về học.', 'error');
    } finally {
      setSavingPostId(null);
    }
  };

  const handleAdminTogglePin = async (e, post) => {
    e?.stopPropagation();
    if (!isAdminUser || post.type !== 'roadmap' || busyAdminId === post.id) return;
    setBusyAdminId(post.id);
    const nextState = !post.isDefaultTemplate;
    try {
      await setCommunityPostDefaultTemplate(post.id, nextState);
      const patch = (item) =>
        item.id === post.id ? { ...item, isDefaultTemplate: nextState } : item;
      setPosts((prev) => prev.map(patch));
      setPreviewPost((prev) => (prev && prev.id === post.id ? patch(prev) : prev));
      onNotify?.(
        nextState
          ? `Đã ghim "${post.title}" làm ⭐ Lộ trình mẫu mặc định cho mọi tài khoản!`
          : `Đã bỏ ghim Mẫu mặc định cho "${post.title}".`,
        'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể cập nhật trạng thái ghim mẫu.', 'error');
    } finally {
      setBusyAdminId(null);
    }
  };

  const handleDeletePost = async (e, post) => {
    e?.stopPropagation();
    const canDelete = isAdminUser || (authUserId && post.authorUid === authUserId);
    if (!canDelete || busyAdminId === post.id) return;

    const ok = window.confirm(
      `Xóa bài chia sẻ "${post.title}" khỏi Thư viện Cộng đồng?\n(Bản đã lưu trên máy các học viên khác vẫn giữ nguyên.)`
    );
    if (!ok) return;

    setBusyAdminId(post.id);
    try {
      await deleteCommunityPost(post.id);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      if (previewPost?.id === post.id) setPreviewPost(null);
      onNotify?.(`Đã xóa "${post.title}" khỏi Thư viện Cộng đồng.`, 'info');
    } catch (err) {
      onNotify?.(err?.message || 'Không thể xóa bài viết này.', 'error');
    } finally {
      setBusyAdminId(null);
    }
  };

  return (
    <div
      data-no-vocab-highlight="true"
      className="w-[calc(100%-24px)] sm:w-full max-w-6xl mx-auto sm:px-4 pb-10 md:pb-24 pt-3 sm:pt-4"
    >
      {/* Ecosystem Connect Banner (Hot Admin Announcement + Facebook Group + Feedback + Admin Manager) */}
      <div className="card-pastel px-4 py-3.5 sm:px-5 mb-4 space-y-3 border border-[#EAB8BF]/60 dark:border-rose-400/25">
        {ecosystemConfig?.announcementActive && ecosystemConfig?.announcementText?.trim() && (
          <div className="rounded-2xl px-3.5 py-2.5 bg-gradient-to-r from-amber-100/95 via-rose-100/85 to-amber-50/90 dark:from-amber-500/20 dark:via-rose-500/20 dark:to-amber-500/15 border border-amber-300/80 dark:border-amber-400/35 flex items-start gap-2.5">
            <Megaphone className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm font-bold text-[#5C4033] dark:text-amber-100 leading-snug">
              {ecosystemConfig.announcementText}
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1877F2]/15 to-[#E07A8B]/20 dark:from-sky-500/25 dark:to-rose-500/25 flex items-center justify-center shrink-0 text-[#1877F2] dark:text-sky-300">
              <Users className="w-4.5 h-4.5" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black text-[#5C4033] dark:text-white truncate">
                {ecosystemConfig?.fbGroupName || 'Cộng đồng Học tập Thamie Study'}
              </div>
              <p className="text-[11px] font-semibold text-[#8C6D5D] dark:text-slate-300 truncate">
                Kết nối cùng học viên Thamie, trao đổi tài liệu &amp; gửi góp ý cải tiến web.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleJoinFacebookGroup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold bg-[#1877F2] hover:bg-[#166FE5] text-white shadow-sm transition-all active:scale-[0.98]"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Tham gia Group Facebook</span>
              {!ecosystemConfig?.fbGroupUrl && (
                <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-[9.5px] font-black leading-none">
                  Sắp ra mắt
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenFeedback?.()}
              className="btn-butter px-3.5 py-2 text-xs"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
              <span>Góp ý / Báo lỗi</span>
            </button>

            {isAdminUser && (
              <button
                type="button"
                onClick={() => {
                  setShowAdminEcosystemModal(true);
                  loadAdminFeedbacks();
                }}
                className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-extrabold bg-violet-600 hover:bg-violet-700 text-white shadow-sm transition-all active:scale-[0.98]"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span>Quản lý Hệ sinh thái</span>
                {unreadFeedbackCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none ring-2 ring-white dark:ring-slate-900">
                    {unreadFeedbackCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Frosted Glass Header */}
      <div className="page-header-glass px-4 py-4 sm:px-5 mb-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl glass-inset flex items-center justify-center shrink-0 text-[#D97A87]">
              <Globe className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="page-header-title font-display font-semibold text-lg sm:text-2xl truncate">
                  Thư viện Cộng đồng
                </h1>
                <InfoTooltip
                  content="Khám phá Lộ trình học chuẩn và Bài hát Tự học do Admin & cộng đồng Thamie chia sẻ. Mọi bản lưu đều độc lập từ 0%!"
                  position="bottom"
                />
              </div>
              <p className="page-header-desc text-xs truncate">
                {posts.length} tài nguyên đang chia sẻ · Lưu về học ngay 1 chạm
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={loadPosts}
            className="btn-cream px-3.5 py-2 text-xs self-start sm:self-auto shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>

        {/* Search + 4 Chip Filters + Sort */}
        <div className="mt-4 space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#9B7B6B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm lộ trình, bài hát, thẻ IELTS, VSTEP, Pop..."
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-black/[0.08] dark:border-white/15 bg-white/85 dark:bg-slate-900/75 text-xs sm:text-sm font-semibold text-[#5C4033] dark:text-slate-100 placeholder:text-[#9B7B6B] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E07A8B]/40"
              />
            </div>

            {/* Sort Selector */}
            <div className="inline-flex items-center p-1 rounded-2xl glass-inset shrink-0 self-start sm:self-auto">
              {[
                { id: 'popular', label: 'Phổ biến nhất' },
                { id: 'newest', label: 'Mới nhất' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
                    sortBy === opt.id
                      ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                      : 'text-[#7D5D4E] dark:text-slate-300 hover:bg-black/[0.05]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4 Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_CHIPS.map((chip) => {
              const active = activeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setActiveFilter(chip.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-[#E07A8B] to-[#F2B866] text-white shadow-sm'
                      : 'glass-inset text-[#5C4033] dark:text-slate-200 hover:bg-black/[0.06] dark:hover:bg-white/10'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Loading / Empty / Card Grid */}
      {loading && posts.length === 0 ? (
        <div className="card-pastel py-16 px-6 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#E07A8B]" />
          <p className="text-sm font-bold text-[#7D5D4E] dark:text-slate-300">
            Đang tải Thư viện Cộng đồng...
          </p>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="card-pastel py-12 px-6 text-center max-w-xl mx-auto">
          <div className="flex justify-center mb-3">
            <MavisMascot size={68} mood="happy" />
          </div>
          <h3 className="font-display text-lg font-bold text-[#5C4033] dark:text-white">
            {posts.length === 0
              ? 'Thư viện Cộng đồng chưa có bài chia sẻ nào'
              : 'Không tìm thấy kết quả phù hợp'}
          </h3>
          <p className="text-xs sm:text-sm font-medium text-[#8C6D5D] dark:text-slate-300 mt-1.5 leading-relaxed">
            {posts.length === 0
              ? 'Hãy bấm "Chia sẻ lên Cộng đồng" trong tab Lộ trình hoặc tab Tự học để trở thành người đầu tiên đóng góp tài nguyên nhé!'
              : 'Thử đổi từ khóa tìm kiếm hoặc chuyển về bộ lọc "Tất cả" để xem thêm tài nguyên.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPosts.map((post) => {
            const isOfficial = Boolean(post.isDefaultTemplate || post.isAdminPost);
            const isLiked = Boolean(authUserId && (post.likedBy || []).includes(authUserId));
            const isSaved = isPostSavedByUser(post);
            const isSaving = savingPostId === post.id;
            const isAdminBusy = busyAdminId === post.id;
            const canDelete = isAdminUser || (authUserId && post.authorUid === authUserId);
            const roadmapSessionsCount = post.payload?.roadmap?.sessions?.length || 0;

            return (
              <div
                key={post.id}
                role="button"
                tabIndex={0}
                onClick={() => setPreviewPost(post)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPreviewPost(post);
                  }
                }}
                className="card-pastel p-4 sm:p-5 flex flex-col justify-between gap-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-lg cursor-pointer group"
              >
                <div className="space-y-2.5">
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[10.5px] font-black px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                        post.type === 'song'
                          ? 'bg-[#FCE8EA] text-[#9E3548] dark:bg-rose-500/20 dark:text-rose-200'
                          : 'bg-[#FFF3CC] text-[#7D5600] dark:bg-amber-500/20 dark:text-amber-200'
                      }`}
                    >
                      {post.type === 'song' ? (
                        <>
                          <Music2 className="w-3 h-3" /> Bài hát
                        </>
                      ) : (
                        <>
                          <BookOpen className="w-3 h-3" /> Lộ trình
                          {roadmapSessionsCount > 0 ? ` · ${roadmapSessionsCount} buổi` : ''}
                        </>
                      )}
                    </span>

                    {isOfficial && (
                      <span className="text-[10.5px] font-black px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-rose-400 text-slate-950 inline-flex items-center gap-1 shadow-sm">
                        <Star className="w-3 h-3 fill-slate-950" />
                        {post.isDefaultTemplate ? 'Mẫu mặc định' : 'Mẫu chính chủ'}
                      </span>
                    )}
                  </div>

                  {/* Song Thumbnail Preview if Song */}
                  {post.type === 'song' && post.payload?.videoId && (
                    <div className="relative h-28 w-full rounded-2xl overflow-hidden glass-inset">
                      <img
                        src={getYoutubeThumbnail(post.payload.videoId)}
                        alt={post.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-bold inline-flex items-center gap-1">
                        <Play className="w-2.5 h-2.5 fill-white" />
                        {post.payload.artist || 'YouTube'}
                      </span>
                    </div>
                  )}

                  {/* Title & Short Description */}
                  <div>
                    <h3 className="font-display text-base font-bold text-[#5C4033] dark:text-white leading-snug line-clamp-2 group-hover:text-[#BE5064] dark:group-hover:text-rose-300 transition-colors">
                      {post.title}
                    </h3>
                    {post.description && (
                      <p className="text-xs font-medium text-[#7D5D4E] dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                        {post.description}
                      </p>
                    )}
                  </div>

                  {/* Tags */}
                  {(post.tags || []).length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {post.tags.slice(0, 4).map((tg) => (
                        <span
                          key={tg}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full glass-inset text-[#7D5D4E] dark:text-slate-300"
                        >
                          #{tg}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Card Footer: Author + Stats + CTA + Admin Actions */}
                <div className="pt-3 border-t border-black/[0.06] dark:border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#8C6D5D] dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 min-w-0 truncate">
                      <User className="w-3.5 h-3.5 shrink-0 text-[#D97A87]" />
                      <span className="truncate">{post.authorName}</span>
                    </span>
                    <span className="shrink-0 text-[10px] opacity-80">
                      {formatRelativeDate(post.createdAt)}
                    </span>
                  </div>

                  {/* Like + Clones + Primary Save Button */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={likingId === post.id}
                        onClick={(e) => handleToggleLike(e, post)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-extrabold transition-all active:scale-95 ${
                          isLiked
                            ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/25 dark:text-rose-300'
                            : 'glass-inset text-[#7D5D4E] dark:text-slate-300 hover:text-rose-500'
                        }`}
                        title={isLiked ? 'Bỏ thả tim' : 'Thả tim'}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`}
                        />
                        <span>{post.likesCount || 0}</span>
                      </button>

                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold glass-inset text-[#7D5D4E] dark:text-slate-300"
                        title="Số lượt đã lưu về học"
                      >
                        <Download className="w-3.5 h-3.5 text-[#5CC49E]" />
                        <span>{post.clonesCount || 0}</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={(e) => handleSaveToStudy(e, post)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 transition-all active:scale-95 ${
                        isSaved
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                          : 'btn-pink'
                      }`}
                    >
                      {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isSaved ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Đã lưu (Mở)</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Lưu về học</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Admin Moderation Row (Pin/Unpin Default Template + Delete) or Author Delete */}
                  {(isAdminUser || canDelete) && (
                    <div className="pt-2 border-t border-dashed border-black/[0.06] dark:border-white/10 flex flex-wrap items-center justify-between gap-1.5">
                      {isAdminUser && post.type === 'roadmap' ? (
                        <button
                          type="button"
                          disabled={isAdminBusy}
                          onClick={(e) => handleAdminTogglePin(e, post)}
                          className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition-colors ${
                            post.isDefaultTemplate
                              ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-400/40'
                              : 'bg-white/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-300'
                          }`}
                        >
                          {isAdminBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : post.isDefaultTemplate ? (
                            <>
                              <PinOff className="w-3 h-3" />
                              <span>Bỏ ghim mẫu</span>
                            </>
                          ) : (
                            <>
                              <Pin className="w-3 h-3" />
                              <span>Ghim Mẫu mặc định</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span />
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          disabled={isAdminBusy}
                          onClick={(e) => handleDeletePost(e, post)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-400/30 transition-colors"
                          title="Xóa bài khỏi Thư viện Cộng đồng"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Xóa bài</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PREVIEW MODAL (Portal z-[9992]) */}
      {previewPost &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9992] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
            onClick={() => setPreviewPost(null)}
          >
            <div
              className="w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#FADADD] dark:border-rose-400/35 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/70 bg-gradient-to-r from-[#FFF5F7] via-[#FFFDF5] to-[#FFF8E3] dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/40 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-[#FADADD] dark:bg-rose-500/25 text-[#5C4033] dark:text-rose-200">
                      {previewPost.type === 'song' ? '🎵 Bài hát Tự học' : '📚 Lộ trình học'}
                    </span>
                    {(previewPost.isDefaultTemplate || previewPost.isAdminPost) && (
                      <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-rose-400 text-slate-950 inline-flex items-center gap-1">
                        <Star className="w-3 h-3 fill-slate-950" />
                        {previewPost.isDefaultTemplate ? 'Mẫu mặc định' : 'Mẫu chính chủ'}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-snug">
                    {previewPost.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <span>Đăng bởi: {previewPost.authorName}</span>
                    <span>•</span>
                    <span>❤️ {previewPost.likesCount || 0}</span>
                    <span>•</span>
                    <span>📥 {previewPost.clonesCount || 0} lượt lưu</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewPost(null)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
                  aria-label="Đóng xem trước"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {previewPost.description && (
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-700/70">
                    {previewPost.description}
                  </p>
                )}

                {(previewPost.tags || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {previewPost.tags.map((tg) => (
                      <span
                        key={tg}
                        className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#FCE8EA] dark:bg-rose-500/20 text-[#5C4033] dark:text-rose-200"
                      >
                        #{tg}
                      </span>
                    ))}
                  </div>
                )}

                {/* ROADMAP PREVIEW */}
                {previewPost.type === 'roadmap' && previewPost.payload?.roadmap && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#E07A8B]" />
                        Danh sách buổi học ({previewPost.payload.roadmap.sessions?.length || 0} buổi)
                      </h4>
                      {previewPost.payload.cachedLessonsCount > 0 && (
                        <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200">
                          ⚡ {previewPost.payload.cachedLessonsCount} buổi có sẵn bài tập mở ngay
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                      {(previewPost.payload.roadmap.sessions || []).map((s, idx) => (
                        <div
                          key={s.sessionIndex || idx}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/75 border border-slate-200/80 dark:border-slate-700/80 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              Ngày {s.sessionIndex || idx + 1}: {s.unitTitle}
                            </div>
                            {s.summary && (
                              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                                {s.summary}
                              </p>
                            )}
                          </div>
                          {s.hasTemplateLesson && (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 shrink-0">
                              Sẵn bài tập
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* SONG PREVIEW */}
                {previewPost.type === 'song' && previewPost.payload && (
                  <div className="space-y-3.5">
                    {previewPost.payload.videoId && (
                      <div className="relative h-44 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
                        <img
                          src={getYoutubeThumbnail(previewPost.payload.videoId)}
                          alt={previewPost.title}
                          className="w-full h-full object-cover"
                        />
                        {previewPost.payload.externalUrl && (
                          <a
                            href={previewPost.payload.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-950 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Mở link YouTube
                          </a>
                        )}
                      </div>
                    )}

                    {previewPost.payload.lyrics ? (
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          🎵 Lời bài hát (Lyrics)
                        </h4>
                        <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/75 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 max-h-52 overflow-y-auto">
                          {previewPost.payload.lyrics}
                        </pre>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-400/30 text-xs font-semibold text-amber-900 dark:text-amber-200">
                        Bài nhạc tập trung từ YouTube ({previewPost.payload.artist || 'YouTube'}) — bấm <strong>Lưu về học ngay</strong> để thêm vào trình phát tab Tự học!
                      </div>
                    )}

                    {previewPost.payload.translation && (
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          🇻🇳 Bản dịch tiếng Việt
                        </h4>
                        <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/75 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 max-h-44 overflow-y-auto">
                          {previewPost.payload.translation}
                        </pre>
                      </div>
                    )}

                    {(previewPost.payload.vocab || []).length > 0 && (
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          ✨ Từ vựng nổi bật ({previewPost.payload.vocab.length})
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {previewPost.payload.vocab.map((v, idx) => (
                            <div
                              key={`${v.word}_${idx}`}
                              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/75 border border-slate-200/80 dark:border-slate-700/80 flex items-baseline justify-between gap-2 text-xs"
                            >
                              <span className="font-black text-slate-900 dark:text-rose-200">
                                {v.word}
                              </span>
                              <span className="font-medium text-slate-600 dark:text-slate-300 text-right">
                                {v.meaning}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(previewPost.payload.fillBlanks || []).length > 0 && (
                      <div className="p-3 rounded-2xl bg-violet-50/80 dark:bg-violet-950/35 border border-violet-200 dark:border-violet-400/30 text-xs font-bold text-violet-900 dark:text-violet-200 inline-flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-violet-500" />
                        Kèm sẵn {previewPost.payload.fillBlanks.length} câu bài tập nghe điền từ trong tab Tự học!
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer CTA */}
              <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-700/70 bg-slate-50/90 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  disabled={likingId === previewPost.id}
                  onClick={(e) => handleToggleLike(e, previewPost)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border transition-all ${
                    authUserId && (previewPost.likedBy || []).includes(authUserId)
                      ? 'bg-rose-100 dark:bg-rose-500/25 text-rose-600 dark:text-rose-200 border-rose-300 dark:border-rose-400/40'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-rose-300'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      authUserId && (previewPost.likedBy || []).includes(authUserId)
                        ? 'fill-rose-500 text-rose-500'
                        : ''
                    }`}
                  />
                  <span>Thích ({previewPost.likesCount || 0})</span>
                </button>

                <button
                  type="button"
                  disabled={savingPostId === previewPost.id}
                  onClick={(e) => handleSaveToStudy(e, previewPost)}
                  className={`px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-black inline-flex items-center gap-2 transition-all active:scale-[0.98] ${
                    isPostSavedByUser(previewPost)
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md'
                      : 'btn-pink'
                  }`}
                >
                  {savingPostId === previewPost.id ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang lưu về máy...</span>
                    </>
                  ) : isPostSavedByUser(previewPost) ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>✓ Đã lưu (Mở học)</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Lưu về học ngay</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ADMIN ECOSYSTEM MANAGER MODAL */}
      {isAdminUser && (
        <AdminEcosystemModal
          open={showAdminEcosystemModal}
          ecosystemConfig={ecosystemConfig}
          feedbacks={adminFeedbacks}
          loadingFeedbacks={loadingFeedbacks}
          onRefreshFeedbacks={loadAdminFeedbacks}
          onEcosystemSaved={(saved) => onEcosystemConfigChanged?.(saved)}
          onFeedbacksChanged={setAdminFeedbacks}
          onClose={() => setShowAdminEcosystemModal(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
