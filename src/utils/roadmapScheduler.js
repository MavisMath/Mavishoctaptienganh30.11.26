import {
  isListeningLessonTitle,
  smartMatchAudioFilesToSessions,
} from './audioHelper';

// JS Date.getDay(): 0 = Chủ Nhật, 1 = Thứ Hai, ..., 6 = Thứ Bảy
export const WEEKDAYS = [
  { id: 1, short: 'T2', label: 'Thứ 2', fullLabel: 'Thứ Hai' },
  { id: 2, short: 'T3', label: 'Thứ 3', fullLabel: 'Thứ Ba' },
  { id: 3, short: 'T4', label: 'Thứ 4', fullLabel: 'Thứ Tư' },
  { id: 4, short: 'T5', label: 'Thứ 5', fullLabel: 'Thứ Năm' },
  { id: 5, short: 'T6', label: 'Thứ 6', fullLabel: 'Thứ Sáu' },
  { id: 6, short: 'T7', label: 'Thứ 7', fullLabel: 'Thứ Bảy' },
  { id: 0, short: 'CN', label: 'Chủ Nhật', fullLabel: 'Chủ Nhật' },
];

export function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateVi(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function getFullWeekdayLabel(dayId) {
  return WEEKDAYS.find((w) => w.id === dayId)?.fullLabel || '';
}

function toIsoDate(dateObj) {
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(
    dateObj.getDate()
  ).padStart(2, '0')}`;
}

function parseIsoDate(isoDate) {
  const [y, m, d] = String(isoDate || '').split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function generateStudyDates({ startDate, totalDays, studyWeekdays }) {
  const daysCount = Math.max(1, Math.min(365, Number(totalDays) || 30));
  const selectedSet = new Set(studyWeekdays || []);
  if (!startDate || selectedSet.size === 0) return [];

  const start = parseIsoDate(startDate);
  const dates = [];

  for (let offset = 0; offset < daysCount; offset++) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    if (selectedSet.has(cur.getDay())) {
      dates.push({
        date: toIsoDate(cur),
        weekday: cur.getDay(),
        weekdayLabel: getFullWeekdayLabel(cur.getDay()),
      });
    }
  }
  return dates;
}

function dedupeStrings(list) {
  const out = [];
  const seen = new Set();
  for (const item of list || []) {
    const s = String(item || '').trim();
    if (!s) continue;
    const key = s.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(s);
    }
  }
  return out;
}

/**
 * Suggests a comfortable total calendar-day span so a PDF averages ~1.5–2 pages/session
 * (never cramming 5–6 dense pages into a single study day by default).
 */
export function suggestRecommendedTotalDays(
  totalPages,
  studyWeekdays = [1, 2, 3, 4, 5],
  targetPagesPerSession = 2
) {
  const safePages = Math.max(1, Number(totalPages) || 1);
  const daysPerWeek = Math.max(
    1,
    Math.min(7, Array.isArray(studyWeekdays) && studyWeekdays.length > 0 ? studyWeekdays.length : 5)
  );
  const safeTarget = Math.max(1, Number(targetPagesPerSession) || 2);
  const idealSessions = Math.max(1, Math.ceil(safePages / safeTarget));
  const estimatedCalendarDays = Math.ceil((idealSessions * 7) / daysPerWeek);
  return Math.max(7, Math.min(365, estimatedCalendarDays));
}

/**
 * Breaks thick textbook units (> maxPagesPerUnit, default 2 pages) into bite-sized
 * sequential 1–2 page lessons so every session stays focused and AI covers 100% of each page.
 */
export function splitThickUnits(units = [], maxPagesPerUnit = 2, pageOffset = 0) {
  if (!Array.isArray(units) || units.length === 0) return [];
  const cap = Math.max(1, Math.round(Number(maxPagesPerUnit) || 2));
  const safeOffset = Number.isFinite(Number(pageOffset)) ? Math.round(Number(pageOffset)) : 0;
  const result = [];

  for (const u of units) {
    const start = Math.max(
      1,
      Math.round(Number(u?.pdf_start_page ?? u?.pdfStartPage ?? u?.start_page ?? u?.startPage) || 1)
    );
    const end = Math.max(
      start,
      Math.round(Number(u?.pdf_end_page ?? u?.pdfEndPage ?? u?.end_page ?? u?.endPage) || start)
    );
    const bookStartBase =
      u?.book_start_page ?? u?.bookStartPage ?? Math.max(1, start - safeOffset);
    const bookEndBase =
      u?.book_end_page ?? u?.bookEndPage ?? Math.max(bookStartBase, end - safeOffset);
    const unitOffset = start - Number(bookStartBase || start);
    const span = end - start + 1;
    const title = String(u?.unit_title ?? u?.unitTitle ?? 'Bài học').trim();
    const summary = String(u?.summary || '').trim();
    const lessonType = String(u?.lesson_type ?? u?.lessonType ?? '').trim().toLowerCase();
    const unitAudio = dedupeStrings(u?.matched_audio_files);

    if (span <= cap) {
      result.push({
        unit_title: title,
        summary,
        lesson_type: lessonType,
        start_page: start,
        end_page: end,
        pdf_start_page: start,
        pdf_end_page: end,
        book_start_page: Math.max(1, Math.round(Number(bookStartBase) || 1)),
        book_end_page: Math.max(
          Math.max(1, Math.round(Number(bookStartBase) || 1)),
          Math.round(Number(bookEndBase) || 1)
        ),
        matched_audio_files: isListeningLessonTitle(title, summary, lessonType) ? unitAudio : [],
      });
      continue;
    }

    const parts = Math.ceil(span / cap);
    const eligibleAudio = isListeningLessonTitle(title, summary, lessonType) ? unitAudio : [];
    for (let p = 0; p < parts; p++) {
      const partStart = Math.min(end, start + Math.floor((p * span) / parts));
      const partEnd =
        p === parts - 1
          ? end
          : Math.max(partStart, start + Math.floor(((p + 1) * span) / parts) - 1);
      const partBookStart = Math.max(1, Math.round(partStart - unitOffset));
      const partBookEnd = Math.max(partBookStart, Math.round(partEnd - unitOffset));

      let partAudio = [];
      if (eligibleAudio.length > 0) {
        if (eligibleAudio.length >= parts) {
          const aFrom = Math.floor((p * eligibleAudio.length) / parts);
          const aTo = Math.max(aFrom + 1, Math.floor(((p + 1) * eligibleAudio.length) / parts));
          partAudio = eligibleAudio.slice(aFrom, aTo);
        } else {
          partAudio = eligibleAudio;
        }
      }

      result.push({
        unit_title: `${title} (Phần ${p + 1}/${parts})`,
        summary,
        lesson_type: lessonType,
        start_page: partStart,
        end_page: partEnd,
        pdf_start_page: partStart,
        pdf_end_page: partEnd,
        book_start_page: partBookStart,
        book_end_page: partBookEnd,
        part_index: p + 1,
        total_parts: parts,
        matched_audio_files: partAudio,
      });
    }
  }

  return result;
}

/**
 * Evenly distributes AI-extracted book units (with start_page, end_page & matched_audio_files)
 * across the scheduled study dates, preferring bite-sized 1–2 page lessons and strictly guarding
 * audio assignment so ONLY Listening sessions receive matched MP3 files.
 */
export function distributeUnitsAcrossDates(
  units,
  studyDates,
  totalPages,
  { audioFileNames = [], maxPagesPerUnit = 2, pageOffset = 0 } = {}
) {
  const numSessions = studyDates.length;
  if (numSessions === 0) return [];

  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safeOffset = Number.isFinite(Number(pageOffset)) ? Math.round(Number(pageOffset)) : 0;
  const rawUnits = Array.isArray(units) && units.length > 0 ? units : [];

  const finalizeAudio = (sessions) =>
    smartMatchAudioFilesToSessions(sessions, audioFileNames, { preferExistingValid: true });

  // Fallback when no AI units exist: even page split across sessions
  if (rawUnits.length === 0) {
    const fallbackSessions = studyDates.map((d, idx) => {
      const startPage = Math.min(
        safeTotalPages,
        Math.floor((idx * safeTotalPages) / numSessions) + 1
      );
      const endPage =
        idx === numSessions - 1
          ? safeTotalPages
          : Math.max(startPage, Math.floor(((idx + 1) * safeTotalPages) / numSessions));
      const bookStartPage = Math.max(1, startPage - safeOffset);
      const bookEndPage = Math.max(bookStartPage, endPage - safeOffset);
      return {
        sessionIndex: idx + 1,
        date: d.date,
        weekday: d.weekday,
        weekdayLabel: d.weekdayLabel,
        unitTitle: `Bài học phần ${idx + 1}`,
        summary: `Đọc hiểu và thực hành bài tập từ trang PDF ${startPage} đến trang ${endPage}.`,
        lessonType: '',
        startPage,
        endPage,
        pdfStartPage: startPage,
        pdfEndPage: endPage,
        bookStartPage,
        bookEndPage,
        matched_audio_files: [],
        completed: false,
        cached: false,
        lastScore: null,
      };
    });
    // Never force audio onto generic unnamed fallback sessions (prevents wrong day attachment!)
    return fallbackSessions;
  }

  // Normalize incoming units so pdf_start_page / book_start_page always exist
  const normalizedRawUnits = rawUnits.map((u) => {
    const pdfStart = Math.max(
      1,
      Math.min(safeTotalPages, Math.round(Number(u?.pdf_start_page ?? u?.start_page) || 1))
    );
    const pdfEnd = Math.max(
      pdfStart,
      Math.min(safeTotalPages, Math.round(Number(u?.pdf_end_page ?? u?.end_page) || pdfStart))
    );
    const bookStart =
      u?.book_start_page != null
        ? Math.max(1, Math.round(Number(u.book_start_page) || 1))
        : Math.max(1, pdfStart - safeOffset);
    const bookEnd =
      u?.book_end_page != null
        ? Math.max(bookStart, Math.round(Number(u.book_end_page) || bookStart))
        : Math.max(bookStart, pdfEnd - safeOffset);
    return {
      ...u,
      start_page: pdfStart,
      end_page: pdfEnd,
      pdf_start_page: pdfStart,
      pdf_end_page: pdfEnd,
      book_start_page: bookStart,
      book_end_page: bookEnd,
    };
  });

  // If studyDates has enough capacity, pre-split thick units (> 2 pages) into clean 1–2 page chunks
  const fineGrained = splitThickUnits(normalizedRawUnits, maxPagesPerUnit, safeOffset);
  const cleanUnits =
    fineGrained.length <= numSessions
      ? fineGrained
      : normalizedRawUnits.map((u) => ({
          ...u,
          matched_audio_files: isListeningLessonTitle(
            u.unit_title,
            u.summary,
            u.lesson_type
          )
            ? dedupeStrings(u.matched_audio_files)
            : [],
        }));

  // Case A: Exact match
  if (cleanUnits.length === numSessions) {
    return finalizeAudio(
      studyDates.map((d, idx) => {
        const u = cleanUnits[idx];
        return {
          sessionIndex: idx + 1,
          date: d.date,
          weekday: d.weekday,
          weekdayLabel: d.weekdayLabel,
          unitTitle: u.unit_title,
          summary: u.summary,
          lessonType: u.lesson_type || '',
          startPage: u.pdf_start_page,
          endPage: u.pdf_end_page,
          pdfStartPage: u.pdf_start_page,
          pdfEndPage: u.pdf_end_page,
          bookStartPage: u.book_start_page,
          bookEndPage: u.book_end_page,
          ...(u.total_parts > 1 ? { partIndex: u.part_index, totalParts: u.total_parts } : {}),
          matched_audio_files: dedupeStrings(u.matched_audio_files),
          completed: false,
          cached: false,
          lastScore: null,
        };
      })
    );
  }

  // Case B: More units than study dates -> group consecutive units evenly per day
  if (cleanUnits.length > numSessions) {
    return finalizeAudio(
      studyDates.map((d, idx) => {
        const from = Math.floor((idx * cleanUnits.length) / numSessions);
        const to = Math.max(from + 1, Math.floor(((idx + 1) * cleanUnits.length) / numSessions));
        const slice = cleanUnits.slice(from, to);
        const startPage = Math.min(...slice.map((u) => u.pdf_start_page));
        const endPage = Math.max(...slice.map((u) => u.pdf_end_page));
        const bookStartPage = Math.min(...slice.map((u) => u.book_start_page));
        const bookEndPage = Math.max(...slice.map((u) => u.book_end_page));
        const unitTitle =
          slice.length === 1
            ? slice[0].unit_title
            : `${slice[0].unit_title} → ${slice[slice.length - 1].unit_title}`;
        const summary = slice.map((u) => u.summary).filter(Boolean).slice(0, 2).join(' ');
        const hasListeningUnit = slice.some((u) =>
          isListeningLessonTitle(u.unit_title, u.summary, u.lesson_type)
        );
        const mergedAudio = hasListeningUnit
          ? dedupeStrings(
              slice
                .filter((u) => isListeningLessonTitle(u.unit_title, u.summary, u.lesson_type))
                .flatMap((u) => u.matched_audio_files || [])
            )
          : [];

        return {
          sessionIndex: idx + 1,
          date: d.date,
          weekday: d.weekday,
          weekdayLabel: d.weekdayLabel,
          unitTitle,
          summary,
          lessonType: hasListeningUnit ? 'listening' : slice[0]?.lesson_type || '',
          startPage,
          endPage,
          pdfStartPage: startPage,
          pdfEndPage: endPage,
          bookStartPage,
          bookEndPage,
          matched_audio_files: mergedAudio,
          completed: false,
          cached: false,
          lastScore: null,
        };
      })
    );
  }

  // Case C: Fewer units than study dates -> proportionally assign extra sessions to thicker units
  const weights = cleanUnits.map((u) => Math.max(1, u.pdf_end_page - u.pdf_start_page + 1));
  const allocations = cleanUnits.map(() => 1);
  let remaining = numSessions - cleanUnits.length;

  while (remaining > 0) {
    let bestIdx = 0;
    let bestDensity = -1;
    for (let i = 0; i < cleanUnits.length; i++) {
      const density = weights[i] / allocations[i];
      if (density > bestDensity) {
        bestDensity = density;
        bestIdx = i;
      }
    }
    allocations[bestIdx] += 1;
    remaining -= 1;
  }

  const expandedUnits = [];
  cleanUnits.forEach((u, idx) => {
    const parts = allocations[idx];
    const span = Math.max(1, u.pdf_end_page - u.pdf_start_page + 1);
    const unitOffset = u.pdf_start_page - u.book_start_page;
    const eligibleAudio = isListeningLessonTitle(u.unit_title, u.summary, u.lesson_type)
      ? dedupeStrings(u.matched_audio_files)
      : [];

    for (let p = 0; p < parts; p++) {
      const partStart = Math.min(u.pdf_end_page, u.pdf_start_page + Math.floor((p * span) / parts));
      const partEnd =
        p === parts - 1
          ? u.pdf_end_page
          : Math.max(partStart, u.pdf_start_page + Math.floor(((p + 1) * span) / parts) - 1);
      const partBookStart = Math.max(1, Math.round(partStart - unitOffset));
      const partBookEnd = Math.max(partBookStart, Math.round(partEnd - unitOffset));

      let partAudio = [];
      if (eligibleAudio.length > 0) {
        if (parts === 1) {
          partAudio = eligibleAudio;
        } else if (eligibleAudio.length >= parts) {
          const aFrom = Math.floor((p * eligibleAudio.length) / parts);
          const aTo = Math.max(aFrom + 1, Math.floor(((p + 1) * eligibleAudio.length) / parts));
          partAudio = eligibleAudio.slice(aFrom, aTo);
        } else {
          partAudio = eligibleAudio;
        }
      }

      expandedUnits.push({
        unit_title: parts === 1 ? u.unit_title : `${u.unit_title} (Phần ${p + 1}/${parts})`,
        summary: u.summary,
        lesson_type: u.lesson_type || '',
        start_page: partStart,
        end_page: partEnd,
        pdf_start_page: partStart,
        pdf_end_page: partEnd,
        book_start_page: partBookStart,
        book_end_page: partBookEnd,
        part_index: parts > 1 ? p + 1 : u.part_index || 1,
        total_parts: parts > 1 ? parts : u.total_parts || 1,
        matched_audio_files: partAudio,
      });
    }
  });

  return finalizeAudio(
    studyDates.map((d, idx) => {
      const u = expandedUnits[idx] || expandedUnits[expandedUnits.length - 1];
      return {
        sessionIndex: idx + 1,
        date: d.date,
        weekday: d.weekday,
        weekdayLabel: d.weekdayLabel,
        unitTitle: u.unit_title,
        summary: u.summary,
        lessonType: u.lesson_type || '',
        startPage: u.pdf_start_page,
        endPage: u.pdf_end_page,
        pdfStartPage: u.pdf_start_page,
        pdfEndPage: u.pdf_end_page,
        bookStartPage: u.book_start_page,
        bookEndPage: u.book_end_page,
        matched_audio_files: dedupeStrings(u.matched_audio_files),
        completed: false,
        cached: false,
        lastScore: null,
      };
    })
  );
}

/**
 * Finds the next valid study date strictly AFTER `isoDate` matching `studyWeekdays`.
 */
export function getNextStudyDateAfter(isoDate, studyWeekdays) {
  const selectedSet = new Set(
    Array.isArray(studyWeekdays) && studyWeekdays.length > 0 ? studyWeekdays : [1, 2, 3, 4, 5]
  );
  const base = parseIsoDate(isoDate);

  for (let add = 1; add <= 14; add++) {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + add);
    if (selectedSet.has(candidate.getDay())) {
      return {
        date: toIsoDate(candidate),
        weekday: candidate.getDay(),
        weekdayLabel: getFullWeekdayLabel(candidate.getDay()),
      };
    }
  }

  const fallback = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
  return {
    date: toIsoDate(fallback),
    weekday: fallback.getDay(),
    weekdayLabel: getFullWeekdayLabel(fallback.getDay()),
  };
}

/**
 * "Học bù / Dời lịch": Shifts every uncompleted session forward by +1 study slot
 * along the chosen studyWeekdays while preserving completed sessions' original dates.
 */
export function shiftUncompletedSessionsByOneSlot(sessions, studyWeekdays) {
  if (!Array.isArray(sessions) || sessions.length === 0) return [];

  const nextSessions = sessions.map((s) => ({ ...s }));
  const uncompletedIndices = nextSessions
    .map((s, idx) => (!s.completed ? idx : -1))
    .filter((idx) => idx !== -1);

  if (uncompletedIndices.length === 0) return nextSessions;

  let prevAssignedDate = null;
  for (const idx of uncompletedIndices) {
    const current = nextSessions[idx];
    const baseDate =
      prevAssignedDate && prevAssignedDate >= current.date ? prevAssignedDate : current.date;
    const shifted = getNextStudyDateAfter(baseDate, studyWeekdays);
    nextSessions[idx] = {
      ...current,
      date: shifted.date,
      weekday: shifted.weekday,
      weekdayLabel: shifted.weekdayLabel,
    };
    prevAssignedDate = shifted.date;
  }

  return nextSessions;
}

/**
 * Generates an exact count of `sessionCount` study dates starting from `newStartDate`
 * along `studyWeekdays`, used by "Học lại từ đầu" to reset a completed roadmap cleanly.
 */
export function rescheduleSessionsFromStartDate(sessions, newStartDate, studyWeekdays) {
  if (!Array.isArray(sessions) || sessions.length === 0) return [];
  const selectedSet = new Set(
    Array.isArray(studyWeekdays) && studyWeekdays.length > 0 ? studyWeekdays : [1, 2, 3, 4, 5]
  );

  const start = parseIsoDate(newStartDate || getTodayDateString());
  const assignedDates = [];

  for (let offset = 0; offset < 730 && assignedDates.length < sessions.length; offset++) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    if (selectedSet.has(cur.getDay())) {
      assignedDates.push({
        date: toIsoDate(cur),
        weekday: cur.getDay(),
        weekdayLabel: getFullWeekdayLabel(cur.getDay()),
      });
    }
  }

  return sessions.map((s, idx) => {
    const d = assignedDates[idx] || {
      date: toIsoDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + idx)),
      weekday: start.getDay(),
      weekdayLabel: getFullWeekdayLabel(start.getDay()),
    };
    return {
      ...s,
      sessionIndex: idx + 1,
      date: d.date,
      weekday: d.weekday,
      weekdayLabel: d.weekdayLabel,
      completed: false,
      lastScore: null,
    };
  });
}

/**
 * Checks whether a Public Sample Roadmap (`template`) should be automatically cloned
 * into a user's personal roadmap list (skipping Admin's own source roadmap, existing clones,
 * and any template the user explicitly dismissed).
 */
export function shouldAutoCloneTemplate(template, existingRoadmaps = [], dismissedTemplateIds = []) {
  if (!template || !template.templateId || !template.data) return false;
  const tplId = String(template.templateId).trim();
  const srcId = String(template.sourceRoadmapId || template.data?.id || '').trim();
  const dismissedSet = new Set(
    (Array.isArray(dismissedTemplateIds) ? dismissedTemplateIds : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean)
  );
  if (dismissedSet.has(tplId)) return false;

  const list = Array.isArray(existingRoadmaps) ? existingRoadmaps : [];
  const alreadyHas = list.some((rm) => {
    if (!rm || typeof rm !== 'object') return false;
    if (srcId && rm.id === srcId) return true; // Original roadmap owned by Admin — never duplicate
    if (rm.sourceTemplateId === tplId || rm.templateId === tplId) return true;
    return false;
  });

  return !alreadyHas;
}

/**
 * Clones a sanitized Public Sample Roadmap into a fresh, independent 0%-progress roadmap
 * scheduled starting from today (or `startDateStr`).
 */
export function buildClonedSampleRoadmap(template, startDateStr = null) {
  if (!template || !template.templateId || !template.data) return null;
  const tplId = String(template.templateId).trim();
  const base = template.data;
  const today = startDateStr || getTodayDateString();
  const weekdays =
    Array.isArray(base.studyWeekdays) && base.studyWeekdays.length > 0
      ? base.studyWeekdays
      : [1, 2, 3, 4, 5];
  const rawSessions = Array.isArray(base.sessions) ? base.sessions : [];
  const rescheduledSessions = rescheduleSessionsFromStartDate(rawSessions, today, weekdays).map(
    (s, idx) => ({
      ...s,
      sessionIndex: Number(rawSessions[idx]?.sessionIndex) || idx + 1,
      completed: false,
      completedAt: null,
      lastScore: null,
      attempts: 0,
      cached: false,
      isMakeup: false,
      makeupDate: null,
      missed: false,
      audioAttachment: null,
      audioCleared: false,
      manualAudioAssigned: false,
      matched_audio_files: [],
    })
  );

  const nowIso = new Date().toISOString();
  const cloneId = `rm_tpl_${tplId
    .replace(/^tpl_/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 44)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  return {
    ...base,
    id: cloneId,
    title: template.title || base.title || 'Lộ trình mẫu',
    subject: template.subject || base.subject || 'Tổng hợp',
    startDate: today,
    studyWeekdays: weekdays,
    totalDays: Math.max(Number(base.totalDays) || 14, rescheduledSessions.length),
    defaultAudioAttachment: null,
    folderAudioLibrary: [],
    cloudTextReady: true,
    isSampleTemplate: true,
    sourceTemplateId: tplId,
    templateId: tplId,
    templateUpdatedAt: template.updatedAt || nowIso,
    sessions: rescheduledSessions,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
