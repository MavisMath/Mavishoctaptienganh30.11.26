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
export function splitThickUnits(units = [], maxPagesPerUnit = 2) {
  if (!Array.isArray(units) || units.length === 0) return [];
  const cap = Math.max(1, Math.round(Number(maxPagesPerUnit) || 2));
  const result = [];

  for (const u of units) {
    const start = Math.max(1, Math.round(Number(u?.start_page ?? u?.startPage) || 1));
    const end = Math.max(start, Math.round(Number(u?.end_page ?? u?.endPage) || start));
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
  { audioFileNames = [], maxPagesPerUnit = 2 } = {}
) {
  const numSessions = studyDates.length;
  if (numSessions === 0) return [];

  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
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
      return {
        sessionIndex: idx + 1,
        date: d.date,
        weekday: d.weekday,
        weekdayLabel: d.weekdayLabel,
        unitTitle: `Bài học phần ${idx + 1}`,
        summary: `Đọc hiểu và thực hành bài tập từ trang ${startPage} đến trang ${endPage}.`,
        lessonType: '',
        startPage,
        endPage,
        matched_audio_files: [],
        completed: false,
        cached: false,
        lastScore: null,
      };
    });
    // Never force audio onto generic unnamed fallback sessions (prevents wrong day attachment!)
    return fallbackSessions;
  }

  // If studyDates has enough capacity, pre-split thick units (> 2 pages) into clean 1–2 page chunks
  const fineGrained = splitThickUnits(rawUnits, maxPagesPerUnit);
  const cleanUnits =
    fineGrained.length <= numSessions
      ? fineGrained
      : rawUnits.length <= numSessions
        ? rawUnits.map((u) => ({
            ...u,
            matched_audio_files: isListeningLessonTitle(
              u.unit_title,
              u.summary,
              u.lesson_type
            )
              ? dedupeStrings(u.matched_audio_files)
              : [],
          }))
        : rawUnits.map((u) => ({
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
          startPage: u.start_page,
          endPage: u.end_page,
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
        const startPage = Math.min(...slice.map((u) => u.start_page));
        const endPage = Math.max(...slice.map((u) => u.end_page));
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
          matched_audio_files: mergedAudio,
          completed: false,
          cached: false,
          lastScore: null,
        };
      })
    );
  }

  // Case C: Fewer units than study dates -> proportionally assign extra sessions to thicker units
  const weights = cleanUnits.map((u) => Math.max(1, u.end_page - u.start_page + 1));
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
    const span = Math.max(1, u.end_page - u.start_page + 1);
    const eligibleAudio = isListeningLessonTitle(u.unit_title, u.summary, u.lesson_type)
      ? dedupeStrings(u.matched_audio_files)
      : [];

    for (let p = 0; p < parts; p++) {
      const partStart = Math.min(u.end_page, u.start_page + Math.floor((p * span) / parts));
      const partEnd =
        p === parts - 1
          ? u.end_page
          : Math.max(partStart, u.start_page + Math.floor(((p + 1) * span) / parts) - 1);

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
        startPage: u.start_page,
        endPage: u.end_page,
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
