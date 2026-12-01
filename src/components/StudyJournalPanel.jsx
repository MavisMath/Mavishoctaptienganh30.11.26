import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Star,
  Save,
  Sparkles,
  Loader2,
  CheckCircle2,
  ArrowRight,
  Calendar,
  Clock,
  RefreshCw,
  Lightbulb,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { analyzeStudyLogsAndRescheduleRoadmap } from '../services/geminiService';
import {
  getLocalTodayDateString,
  getRecentStudyLogs,
  getRoadmapSchedules,
} from '../utils/storage';
import { getFullWeekdayLabel } from '../utils/roadmapScheduler';

function formatShortDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export default function StudyJournalPanel({
  apiKey = '',
  model = '',
  actualStudyMinutes = 0,
  studyLogs = {},
  roadmapSyncVersion = 0,
  onSaveStudyLog,
  onApplyRescheduledRoadmap,
  onNotify,
}) {
  const { lang, t } = useLanguage();
  const todayStr = getLocalTodayDateString();
  const todaySavedLog = studyLogs?.[todayStr] || null;

  const [minutesInput, setMinutesInput] = useState(() =>
    todaySavedLog ? todaySavedLog.actualStudyMinutes : actualStudyMinutes
  );
  const [hasManualMinutes, setHasManualMinutes] = useState(() =>
    Boolean(todaySavedLog && todaySavedLog.actualStudyMinutes > actualStudyMinutes)
  );
  const [completionLevel, setCompletionLevel] = useState(
    () => todaySavedLog?.completionLevel || 'done_75'
  );
  const [mood, setMood] = useState(() => todaySavedLog?.mood || 'steady');
  const [rating, setRating] = useState(() => todaySavedLog?.rating || 4);
  const [note, setNote] = useState(() => todaySavedLog?.note || '');
  const [savingLog, setSavingLog] = useState(false);

  // Sync live study timer minutes automatically unless user explicitly typed a manual override
  useEffect(() => {
    if (!hasManualMinutes) {
      setMinutesInput((prev) => Math.max(prev, actualStudyMinutes));
    }
  }, [actualStudyMinutes, hasManualMinutes]);

  // Hydrate form when cloud logs load for today
  useEffect(() => {
    if (!todaySavedLog) return;
    setCompletionLevel(todaySavedLog.completionLevel || 'done_75');
    setMood(todaySavedLog.mood || 'steady');
    setRating(todaySavedLog.rating || 4);
    setNote(todaySavedLog.note || '');
    setMinutesInput(Math.max(todaySavedLog.actualStudyMinutes || 0, actualStudyMinutes));
  }, [todaySavedLog?.updatedAt]);

  // Load current roadmaps from localStorage so AI can rebalance remaining uncompleted sessions
  const roadmaps = useMemo(() => {
    const list = getRoadmapSchedules();
    return Array.isArray(list) ? list : [];
  }, [roadmapSyncVersion]);

  const [selectedRoadmapId, setSelectedRoadmapId] = useState(() => roadmaps[0]?.id || '');

  useEffect(() => {
    if (roadmaps.length > 0 && !roadmaps.some((r) => r.id === selectedRoadmapId)) {
      setSelectedRoadmapId(roadmaps[0].id);
    }
  }, [roadmaps, selectedRoadmapId]);

  const activeRoadmap = useMemo(
    () => roadmaps.find((r) => r.id === selectedRoadmapId) || roadmaps[0] || null,
    [roadmaps, selectedRoadmapId]
  );

  const remainingBeforeSessions = useMemo(
    () => (activeRoadmap?.sessions || []).filter((s) => !s.completed),
    [activeRoadmap]
  );

  // AI Rescheduler state
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [applyingSchedule, setApplyingSchedule] = useState(false);

  const recentLogs = useMemo(() => getRecentStudyLogs(studyLogs, 7), [studyLogs]);

  const completionOptions = [
    { id: 'done_100', label: t('selfStudy.compDone100') },
    { id: 'done_75', label: t('selfStudy.compDone75') },
    { id: 'under_50', label: t('selfStudy.compUnder50') },
    { id: 'busy_rest', label: t('selfStudy.compBusyRest') },
  ];

  const moodOptions = [
    { id: 'excited', label: t('selfStudy.moodExcited') },
    { id: 'steady', label: t('selfStudy.moodSteady') },
    { id: 'overloaded', label: t('selfStudy.moodOverloaded') },
    { id: 'tired', label: t('selfStudy.moodTired') },
  ];

  const buildCurrentTodayPayload = () => ({
    date: todayStr,
    actualStudyMinutes: Math.max(0, Math.round(Number(minutesInput) || 0)),
    completionLevel,
    mood,
    rating,
    note: note.trim(),
  });

  const handleSaveTodayLog = async (e) => {
    e?.preventDefault();
    setSavingLog(true);
    try {
      await onSaveStudyLog?.(buildCurrentTodayPayload());
    } finally {
      setSavingLog(false);
    }
  };

  const handleRunAiAnalysis = async () => {
    setAnalyzing(true);
    setAiResult(null);
    try {
      const todayPayload = buildCurrentTodayPayload();
      // Auto-persist today's check-in silently before asking AI so logs stay fresh
      await onSaveStudyLog?.(todayPayload, { silent: true });

      const combinedLogsMap = {
        ...(studyLogs || {}),
        [todayStr]: { ...todayPayload, updatedAt: new Date().toISOString() },
      };
      const last7 = getRecentStudyLogs(combinedLogsMap, 7);

      const analysis = await analyzeStudyLogsAndRescheduleRoadmap({
        apiKey,
        model,
        uiLang: lang,
        recentLogs: last7,
        roadmap: activeRoadmap,
        todayDate: todayStr,
      });

      setAiResult({
        ...analysis,
        roadmapId: activeRoadmap?.id || null,
        roadmapTitle: activeRoadmap?.title || '',
        beforeSessions: remainingBeforeSessions,
      });
    } catch (err) {
      onNotify?.(err?.message || 'AI analysis error.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplyNewSchedule = async () => {
    if (!aiResult || !activeRoadmap || !Array.isArray(aiResult.updated_days) || aiResult.updated_days.length === 0) {
      return;
    }
    setApplyingSchedule(true);
    try {
      const completedSessions = (activeRoadmap.sessions || []).filter((s) => Boolean(s.completed));
      const maxCompletedIdx = completedSessions.reduce(
        (max, s) => Math.max(max, Number(s.sessionIndex) || 0),
        0
      );
      const newUncompletedSessions = aiResult.updated_days.map((d, idx) => {
        const dt = new Date(`${d.date}T00:00:00`);
        const weekday = Number.isNaN(dt.getTime()) ? 1 : dt.getDay();
        return {
          sessionIndex: maxCompletedIdx + idx + 1,
          date: d.date,
          weekday,
          weekdayLabel: getFullWeekdayLabel(weekday),
          unitTitle: d.unit_title,
          summary: d.summary,
          startPage: d.start_page,
          endPage: d.end_page,
          matched_audio_files: Array.isArray(d.matched_audio_files) ? d.matched_audio_files : [],
          completed: false,
          cached: false,
          lastScore: null,
        };
      });

      const updatedRoadmap = {
        ...activeRoadmap,
        sessions: [...completedSessions, ...newUncompletedSessions],
        updatedAt: new Date().toISOString(),
      };

      await onApplyRescheduledRoadmap?.(updatedRoadmap);
      onNotify?.(
        t('selfStudy.appliedScheduleToast', { title: activeRoadmap.title }),
        'success'
      );
      setAiResult(null);
    } finally {
      setApplyingSchedule(false);
    }
  };

  const getStrategyBadge = (strategy) => {
    if (strategy === 'lighten_pace') {
      return {
        label: t('selfStudy.strategyLighten'),
        style: 'bg-[#FFF3CC] text-[#8F6500] border-[#F2D57E]',
      };
    }
    if (strategy === 'accelerate_pace') {
      return {
        label: t('selfStudy.strategyAccelerate'),
        style: 'bg-[#D4F5E6] text-[#265C46] border-[#8ADAB9]',
      };
    }
    return {
      label: t('selfStudy.strategyBalanced'),
      style: 'bg-[#FCE8EA] text-[#5C4033] border-[#E8B4BA]',
    };
  };

  return (
    <div className="mt-7 space-y-6">
      {/* Main Study Journal & Daily Check-In Card */}
      <div className="card-pastel p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-dashed border-[#EFE2D2]">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#5C4033]">
              {t('selfStudy.journalTitle')}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-[#7D5D4E] mt-0.5">
              {t('selfStudy.journalSub')}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF3CC] border border-[#F2D57E] text-xs font-black text-[#8F6500] shrink-0 self-start sm:self-center">
            <Calendar className="w-3.5 h-3.5" />
            {todayStr}
          </span>
        </div>

        <form onSubmit={handleSaveTodayLog} className="space-y-5">
          {/* Row 1: Actual Study Minutes (Auto from timer + Editable for paper study) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2] space-y-2.5">
              <label className="block text-xs sm:text-sm font-extrabold text-[#5C4033]">
                ⏱️ {t('selfStudy.journalMinutesLabel')}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={minutesInput}
                  onChange={(e) => {
                    setHasManualMinutes(true);
                    setMinutesInput(Math.max(0, Math.min(1440, Number(e.target.value) || 0)));
                  }}
                  className="w-28 px-3.5 py-2 rounded-xl border-2 border-[#E5D4C0] bg-white text-base font-black text-[#265C46] focus:outline-none focus:border-[#E8B4BA]"
                />
                <span className="text-xs font-extrabold text-[#7D5D4E]">
                  {t('selfStudy.minutesUnit')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setHasManualMinutes(true);
                    setMinutesInput((m) => Math.min(1440, (Number(m) || 0) + 15));
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#EEFAF5] hover:bg-[#D4F5E6] border border-[#A8E6CF] text-[11px] font-black text-[#265C46]"
                >
                  +15
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHasManualMinutes(true);
                    setMinutesInput((m) => Math.min(1440, (Number(m) || 0) + 30));
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#EEFAF5] hover:bg-[#D4F5E6] border border-[#A8E6CF] text-[11px] font-black text-[#265C46]"
                >
                  +30
                </button>
                {hasManualMinutes && (
                  <button
                    type="button"
                    onClick={() => {
                      setHasManualMinutes(false);
                      setMinutesInput(actualStudyMinutes);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-[#FFF8E3] border border-[#EFE0B9] text-[11px] font-extrabold text-[#7D5D4E] inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {t('selfStudy.journalUseTimerBtn')}
                  </button>
                )}
              </div>
              <p className="text-[11px] font-semibold text-[#8C6D5D]">
                {t('selfStudy.journalMinutesAutoHint')}
              </p>
            </div>

            {/* 1-5 Star Effectiveness Rating */}
            <div className="p-4 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2] space-y-2.5">
              <label className="block text-xs sm:text-sm font-extrabold text-[#5C4033]">
                ⭐ {t('selfStudy.journalRatingLabel')} ({rating}/5)
              </label>
              <div className="flex items-center gap-2 pt-1">
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const filled = starVal <= rating;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      onClick={() => setRating(starVal)}
                      className={`p-2 rounded-2xl border-2 transition-all active:scale-95 ${
                        filled
                          ? 'bg-[#FFF3CC] border-[#F2D57E] shadow-sm'
                          : 'bg-white border-[#EFE2D2] hover:bg-[#FFF8E3]'
                      }`}
                      aria-label={`${starVal} / 5`}
                    >
                      <Star
                        className={`w-6 h-6 transition-colors ${
                          filled
                            ? 'fill-[#FFE28A] text-[#D9A526]'
                            : 'text-[#D6C5B8]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Completion Level (4 quick pills) */}
          <div>
            <label className="block text-xs sm:text-sm font-extrabold text-[#5C4033] mb-2">
              {t('selfStudy.journalCompletionLabel')}
            </label>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {completionOptions.map((opt) => {
                const active = completionLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCompletionLevel(opt.id)}
                    className={`px-3.5 py-2.5 rounded-2xl border-2 text-xs sm:text-sm font-extrabold transition-all text-left ${
                      active
                        ? 'bg-[#5C4033] text-[#FFFDF5] border-[#3E2A20] shadow-tactile-cocoa'
                        : 'bg-white text-[#5C4033] border-[#EFE2D2] hover:border-[#E8B4BA] hover:bg-[#FFF8E3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 3: Mood & Energy (4 emotion pills) */}
          <div>
            <label className="block text-xs sm:text-sm font-extrabold text-[#5C4033] mb-2">
              {t('selfStudy.journalMoodLabel')}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {moodOptions.map((opt) => {
                const active = mood === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMood(opt.id)}
                    className={`px-3.5 py-2.5 rounded-2xl border-2 text-xs sm:text-sm font-extrabold transition-all text-left ${
                      active
                        ? 'bg-[#FADADD] text-[#5C4033] border-[#E08A95] shadow-tactile-pink'
                        : 'bg-white text-[#5C4033] border-[#EFE2D2] hover:border-[#E8B4BA] hover:bg-[#FFF8E3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 4: Daily Personal Note */}
          <div>
            <label className="block text-xs sm:text-sm font-extrabold text-[#5C4033] mb-1.5 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[#D97A87]" />
              {t('selfStudy.journalNoteLabel')}
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('selfStudy.journalNotePlaceholder')}
              className="w-full px-4 py-3 rounded-2xl border-2 border-[#E5D4C0] bg-white text-sm font-medium text-[#5C4033] focus:outline-none focus:border-[#E8B4BA] resize-y"
            />
          </div>

          {/* Action Bar: Save Today's Journal + AI Analyze & Reschedule */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={savingLog}
                className="btn-sage px-5 py-2.5 text-xs sm:text-sm"
              >
                {savingLog ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {t('selfStudy.saveLogBtn')}
              </button>

              {roadmaps.length > 1 && (
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7D5D4E]">
                  <span>{t('selfStudy.selectRoadmapLabel')}</span>
                  <select
                    value={selectedRoadmapId}
                    onChange={(e) => setSelectedRoadmapId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border-2 border-[#EFE2D2] bg-white text-xs font-bold text-[#5C4033]"
                  >
                    {roadmaps.map((rm) => (
                      <option key={rm.id} value={rm.id}>
                        {rm.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={analyzing}
              onClick={handleRunAiAnalysis}
              className="btn-butter px-5 py-2.5 text-xs sm:text-sm justify-center"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('selfStudy.aiRescheduling')}
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {t('selfStudy.aiRescheduleBtn')}
                </>
              )}
            </button>
          </div>

          {!activeRoadmap && (
            <p className="text-[11px] font-semibold text-[#8C6D5D]">
              💡 {t('selfStudy.noRoadmapHint')}
            </p>
          )}
        </form>

        {/* Recent 7-Day History Strip */}
        <div className="pt-4 border-t border-dashed border-[#EFE2D2] space-y-2.5">
          <div className="text-xs font-extrabold text-[#7D5D4E] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#D97A87]" />
            {t('selfStudy.recentLogsTitle')} ({recentLogs.length}/7)
          </div>
          {recentLogs.length === 0 ? (
            <p className="text-xs font-semibold text-[#9B7B6B]">{t('selfStudy.noRecentLogs')}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {recentLogs.map((item) => {
                const moodEmoji =
                  item.mood === 'excited'
                    ? '😄'
                    : item.mood === 'overloaded'
                      ? '😵‍💫'
                      : item.mood === 'tired'
                        ? '😫'
                        : '🙂';
                const compEmoji =
                  item.completionLevel === 'done_100'
                    ? '✅'
                    : item.completionLevel === 'under_50'
                      ? '🐢'
                      : item.completionLevel === 'busy_rest'
                        ? '😴'
                        : '⚡';
                return (
                  <div
                    key={item.date}
                    className="p-3 rounded-2xl bg-[#FFFDF5] border border-[#EFE2D2] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-extrabold text-[#5C4033]">
                      <span>
                        {formatShortDate(item.date)} · {moodEmoji} {compEmoji}
                      </span>
                      <span className="text-[#8F6500]">
                        {item.actualStudyMinutes} {t('selfStudy.minutesUnit')} · {'⭐'.repeat(item.rating || 1)}
                      </span>
                    </div>
                    {item.note && (
                      <p className="text-[11px] font-medium text-[#7D5D4E] line-clamp-2">
                        {item.note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* AI Analysis & Before-After Rescheduler Comparison Card */}
      {aiResult && (
        <div className="card-pastel p-5 sm:p-6 border-[#F2D57E] bg-gradient-to-br from-[#FFFDF5] via-[#FFF8E3]/75 to-[#EEFAF5]/70 space-y-5 animate-pop-in">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border ${
                  getStrategyBadge(aiResult.adjustment_strategy).style
                }`}
              >
                {getStrategyBadge(aiResult.adjustment_strategy).label}
              </span>
              <h3 className="font-display text-lg sm:text-xl font-bold text-[#5C4033]">
                {aiResult.strategy_headline || t('selfStudy.aiAnalysisHeading')}
              </h3>
            </div>
          </div>

          {/* Habit Analysis */}
          <div className="p-4 rounded-2xl bg-white/95 border border-[#EFE2D2] space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#9E424E]">
              ✨ {t('selfStudy.aiAnalysisHeading')}
            </div>
            <p className="text-sm font-semibold text-[#5C4033] leading-relaxed">
              {aiResult.habit_analysis}
            </p>
            {aiResult.actionable_tips?.length > 0 && (
              <ul className="pt-2 border-t border-dashed border-[#EFE2D2] space-y-1">
                {aiResult.actionable_tips.map((tip, idx) => (
                  <li
                    key={idx}
                    className="text-xs font-semibold text-[#265C46] flex items-start gap-1.5"
                  >
                    <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#D9A526]" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Before vs After Comparison Table */}
          {aiResult.updated_days?.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display font-bold text-base text-[#5C4033] flex items-center gap-2">
                  📊 {t('selfStudy.compareTitle')}
                  {aiResult.roadmapTitle && (
                    <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033]">
                      {aiResult.roadmapTitle}
                    </span>
                  )}
                </h4>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* BEFORE COLUMN */}
                <div className="rounded-2xl bg-white/90 border-2 border-[#EFE2D2] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#8C6D5D] uppercase">
                    {t('selfStudy.compareBefore', {
                      count: aiResult.beforeSessions?.length || 0,
                    })}
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {(aiResult.beforeSessions || []).map((s) => (
                      <div
                        key={`before_${s.sessionIndex}_${s.date}`}
                        className="p-2.5 rounded-xl bg-[#FFFDF5] border border-[#EFE2D2] text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 font-extrabold text-[#7D5D4E]">
                          <span>{formatShortDate(s.date)}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#FFF8E3] text-[#8F6500] text-[10px]">
                            {t('selfStudy.pagesLabel', {
                              start: s.startPage,
                              end: s.endPage,
                            })}
                          </span>
                        </div>
                        <div className="font-bold text-[#5C4033] mt-0.5 truncate">
                          {s.unitTitle}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* AFTER COLUMN */}
                <div className="rounded-2xl bg-[#EEFAF5]/85 border-2 border-[#8ADAB9] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#265C46] uppercase flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5" />
                    {t('selfStudy.compareAfter', {
                      count: aiResult.updated_days.length,
                    })}
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {aiResult.updated_days.map((d, idx) => (
                      <div
                        key={`after_${idx}_${d.date}`}
                        className="p-2.5 rounded-xl bg-white/95 border border-[#A8E6CF] text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 font-extrabold text-[#265C46]">
                          <span>{formatShortDate(d.date)}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] text-[10px]">
                            {t('selfStudy.pagesLabel', {
                              start: d.start_page,
                              end: d.end_page,
                            })}
                          </span>
                        </div>
                        <div className="font-bold text-[#5C4033]">{d.unit_title}</div>
                        {d.change_note && (
                          <div className="text-[11px] font-semibold text-[#2E7D5E]">
                            → {d.change_note}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Apply / Dismiss Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={applyingSchedule}
                  onClick={() => setAiResult(null)}
                  className="btn-cream px-4 py-2.5 text-xs sm:text-sm"
                >
                  {t('selfStudy.dismissProposalBtn')}
                </button>
                <button
                  type="button"
                  disabled={applyingSchedule}
                  onClick={handleApplyNewSchedule}
                  className="btn-sage px-5 py-2.5 text-xs sm:text-sm"
                >
                  {applyingSchedule ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {t('selfStudy.applyScheduleBtn')}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs font-bold text-[#7D5D4E]">{t('selfStudy.aiNoChangeNote')}</p>
          )}
        </div>
      )}
    </div>
  );
}
