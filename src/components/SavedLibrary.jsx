import React, { useState } from 'react';
import {
  FolderOpen,
  Search,
  Trash2,
  Play,
  CheckCircle2,
  Clock,
  FileText,
  Sparkles,
  PlusCircle,
} from 'lucide-react';

export default function SavedLibrary({
  documents,
  activeDocId,
  onOpenDocument,
  onDeleteDocument,
  onCreateNew,
  onLoadDemo,
}) {
  const [query, setQuery] = useState('');

  const filtered = documents.filter((doc) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      (doc.worksheet?.title || '').toLowerCase().includes(q) ||
      (doc.worksheet?.subject || '').toLowerCase().includes(q)
    );
  });

  const countTotalItems = (doc) =>
    (doc.worksheet?.sections || []).reduce((sum, sec) => sum + (sec.items?.length || 0), 0);

  const countAnsweredItems = (doc) =>
    Object.values(doc.userAnswers || {}).filter((val) => String(val || '').trim().length > 0)
      .length;

  return (
    <div className="max-w-5xl mx-auto px-4 pb-20 pt-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#5C4033] flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#FFF3CC] border-2 border-[#F2D57E] flex items-center justify-center">
              <FolderOpen className="w-5 h-5 text-[#5C4033]" />
            </span>
            Tủ tài liệu của tôi
          </h2>
          <p className="text-sm text-[#8C6D5D] mt-1">
            Mọi bài tập đã quét đều được lưu tự động trên máy để bạn tiếp tục làm bất cứ lúc nào.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button type="button" onClick={onCreateNew} className="btn-pink px-4 py-2.5 text-sm">
            <PlusCircle className="w-4 h-4" />
            Tạo bài học mới
          </button>
        </div>
      </div>

      {/* Search bar */}
      {documents.length > 0 && (
        <div className="relative mb-5">
          <Search className="w-4 h-4 text-[#9B7B6B] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên bài tập hoặc môn học..."
            className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-[#EFE2D2] bg-white text-sm text-[#5C4033] placeholder-[#B09788] focus:outline-none focus:border-[#E8B4BA]"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="card-pastel p-10 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#FFF8E3] border-2 border-[#EFE2D2] flex items-center justify-center text-3xl">
            📚
          </div>
          <h3 className="font-display text-xl font-bold text-[#5C4033]">
            {documents.length === 0
              ? 'Tủ tài liệu còn trống trải quá nè!'
              : 'Không tìm thấy bài học phù hợp'}
          </h3>
          <p className="text-sm text-[#8C6D5D] mt-1.5 max-w-md mx-auto">
            {documents.length === 0
              ? 'Hãy tải lên một trang bài tập đầu tiên hoặc mở ngay Đề Mẫu để trải nghiệm MavisStudy nhé.'
              : 'Thử gõ từ khóa khác để tìm kiếm lại trong tủ tài liệu của bạn.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={onCreateNew} className="btn-pink px-5 py-2.5 text-sm">
              <Sparkles className="w-4 h-4" />
              Tải tài liệu mới
            </button>
            <button type="button" onClick={onLoadDemo} className="btn-butter px-5 py-2.5 text-sm">
              Mở Đề Mẫu thử ngay
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((doc) => {
            const total = countTotalItems(doc);
            const answered = countAnsweredItems(doc);
            const progressPct = total > 0 ? Math.round((answered / total) * 100) : 0;
            const thumb = doc.sourcePreview?.images?.[0];
            const isActive = doc.id === activeDocId;
            const graded = doc.gradedResult;

            return (
              <div
                key={doc.id}
                className={`card-pastel p-4 sm:p-5 flex flex-col justify-between transition-all hover:-translate-y-0.5 ${
                  isActive ? 'ring-2 ring-[#FADADD] border-[#E8B4BA]' : ''
                }`}
              >
                <div className="flex gap-4">
                  {/* Thumbnail or Icon */}
                  <div className="w-16 h-20 rounded-xl border-2 border-[#EFE2D2] bg-[#FFF8E3] overflow-hidden shrink-0 flex items-center justify-center">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={doc.worksheet?.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FileText className="w-7 h-7 text-[#C4A693]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033] border border-[#F3C8CE]">
                        {doc.worksheet?.subject || 'Tổng hợp'}
                      </span>
                      {doc.isRemix && (
                        <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]">
                          Biến hóa ✨
                        </span>
                      )}
                      {graded && (
                        <span
                          className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            graded.percent >= 80
                              ? 'bg-[#D4F5E6] text-[#265C46]'
                              : 'bg-[#FFD9DC] text-[#B93440]'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {graded.percent}%
                        </span>
                      )}
                    </div>

                    <h3 className="font-display font-bold text-base text-[#5C4033] line-clamp-2 leading-snug">
                      {doc.worksheet?.title || 'Bài tập chưa đặt tên'}
                    </h3>

                    <div className="flex items-center gap-3 mt-2 text-xs text-[#8C6D5D] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(doc.updatedAt || doc.createdAt).toLocaleDateString('vi-VN')}
                      </span>
                      <span>
                        {answered}/{total} câu
                      </span>
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-4">
                  <div className="w-full h-2.5 rounded-full bg-[#FFF3CC]/70 overflow-hidden border border-[#F0DFB7]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${progressPct}%`,
                        backgroundColor: graded
                          ? graded.percent >= 80
                            ? '#5CC49E'
                            : '#FF8B94'
                          : '#F4B8BF',
                      }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc.id)}
                    className="btn-sage px-4 py-2 text-xs sm:text-sm flex-1"
                  >
                    <Play className="w-4 h-4" />
                    {graded ? 'Xem lại / Làm tiếp' : answered > 0 ? 'Tiếp tục làm bài' : 'Bắt đầu làm bài'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.id)}
                    className="p-2.5 rounded-xl border-2 border-[#FFD9DC] bg-[#FFF0F1] text-[#B93440] hover:bg-[#FFD9DC] transition-colors"
                    title="Xóa tài liệu này"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
