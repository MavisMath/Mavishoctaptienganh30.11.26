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
import { useLanguage } from '../context/LanguageContext';
import { InfoTooltip } from './Tooltip';

export default function SavedLibrary({
  documents,
  activeDocId,
  onOpenDocument,
  onDeleteDocument,
  onCreateNew,
  onLoadDemo,
}) {
  const { t } = useLanguage();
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
    <div className="w-[calc(100%-24px)] sm:w-full max-w-5xl mx-auto sm:px-4 pb-8 md:pb-20 pt-3 sm:pt-5">
      <div className="page-header-glass px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl glass-inset flex items-center justify-center shrink-0 text-[#5C4033]">
            <FolderOpen className="w-4.5 h-4.5" strokeWidth={1.75} />
          </span>
          <h2 className="page-header-title font-display font-semibold text-lg sm:text-2xl truncate">
            {t('library.title')}
          </h2>
          <InfoTooltip content={t('library.subtitle')} position="bottom" />
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="btn-cocoa min-h-[44px] px-4 py-2 text-xs sm:text-sm shrink-0"
        >
          <PlusCircle className="w-4 h-4" strokeWidth={1.75} />
          {t('library.createNew')}
        </button>
      </div>

      {/* Search bar */}
      {documents.length > 0 && (
        <div className="relative mb-5">
          <Search
            className="w-4 h-4 text-[#8C6D5D] absolute left-4 top-1/2 -translate-y-1/2 z-10"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('library.searchPlaceholder')}
            className="w-full min-h-[44px] pl-11 pr-4 py-3 rounded-2xl card-pastel text-sm font-medium text-[#5C4033] placeholder-[#8C6D5D] focus:outline-none focus:ring-2 focus:ring-[#E07A8B]/30"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="card-pastel px-5 py-8 sm:p-10 text-center max-w-2xl mx-auto">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl glass-inset flex items-center justify-center text-[#7D5D4E]">
            <FolderOpen className="w-6 h-6" strokeWidth={1.5} />
          </div>
          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#5C4033]">
            {documents.length === 0 ? t('library.emptyTitle') : t('library.noMatchTitle')}
          </h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
            {documents.length === 0 ? t('library.emptyDesc') : t('library.noMatchDesc')}
          </p>
          <div className="mt-6 flex flex-col sm:flex-row flex-wrap justify-center gap-2.5">
            <button type="button" onClick={onCreateNew} className="btn-primary-cta min-h-[46px] px-5 py-2.5 text-sm w-full sm:w-auto">
              <Sparkles className="w-4 h-4" strokeWidth={1.75} />
              {t('library.uploadNewBtn')}
            </button>
            <button type="button" onClick={onLoadDemo} className="btn-cream min-h-[46px] px-5 py-2.5 text-sm w-full sm:w-auto">
              {t('library.openDemoBtn')}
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
                className={`card-pastel cv-list-item p-5 flex flex-col justify-between transition-all hover:-translate-y-0.5 ${
                  isActive ? 'ring-2 ring-[#E07A8B]/50' : ''
                }`}
              >
                <div className="flex gap-4">
                  {/* Borderless Soft-Inset Thumbnail */}
                  <div className="w-16 h-20 rounded-xl glass-inset overflow-hidden shrink-0 flex items-center justify-center">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={doc.worksheet?.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FileText className="w-6 h-6 text-[#9B7B6B]" strokeWidth={1.75} />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full glass-inset text-[#5C4033]">
                        {doc.worksheet?.subject || 'Tổng hợp'}
                      </span>
                      {doc.isRemix && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500]">
                          Biến hóa ✨
                        </span>
                      )}
                      {graded && (
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            graded.percent >= 80
                              ? 'bg-[#D4F5E6] text-[#265C46]'
                              : 'bg-[#FFD9DC] text-[#B93440]'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} />
                          {graded.percent}%
                        </span>
                      )}
                    </div>

                    <h3 className="font-display font-bold text-base text-[#5C4033] line-clamp-2 leading-snug">
                      {doc.worksheet?.title || 'Bài tập chưa đặt tên'}
                    </h3>

                    <div className="flex items-center gap-3 mt-2 text-xs text-[#8C6D5D] font-medium">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                        {new Date(doc.updatedAt || doc.createdAt).toLocaleDateString('vi-VN')}
                      </span>
                      <span>
                        {answered}/{total} {t('library.questionsUnit')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Borderless Progress Track */}
                <div className="mt-4">
                  <div className="w-full h-1.5 rounded-full glass-inset overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${progressPct}%`,
                        backgroundColor: graded
                          ? graded.percent >= 80
                            ? '#34D399'
                            : '#F472B6'
                          : '#E07A8B',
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
                    <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                    {graded ? t('library.reviewBtn') : t('library.continueBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.id)}
                    className="p-2.5 rounded-xl glass-inset hover:bg-rose-500/15 text-[#B93440] transition-colors"
                    title={t('library.deleteTitle')}
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} />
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
