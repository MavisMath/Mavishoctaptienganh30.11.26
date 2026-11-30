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
 * Evenly distributes AI-extracted book units (with start_page, end_page & matched_audio_files)
 * across the scheduled study dates.
 */
export function distributeUnitsAcrossDates(units, studyDates, totalPages) {
  const numSessions = studyDates.length;
  if (numSessions === 0) return [];

  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const cleanUnits = Array.isArray(units) && units.length > 0 ? units : [];

  // Fallback when no AI units exist: even page split across sessions
  if (cleanUnits.length === 0) {
    return studyDates.map((d, idx) => {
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
        startPage,
        endPage,
        matched_audio_files: [],
        completed: false,
        cached: false,
        lastScore: null,
      };
    });
  }

  // Case A: Exact match
  if (cleanUnits.length === numSessions) {
    return studyDates.map((d, idx) => {
      const u = cleanUnits[idx];
      return {
        sessionIndex: idx + 1,
        date: d.date,
        weekday: d.weekday,
        weekdayLabel: d.weekdayLabel,
        unitTitle: u.unit_title,
        summary: u.summary,
        startPage: u.start_page,
        endPage: u.end_page,
        matched_audio_files: dedupeStrings(u.matched_audio_files),
        completed: false,
        cached: false,
        lastScore: null,
      };
    });
  }

  // Case B: More units than study dates -> group consecutive units evenly per day
  if (cleanUnits.length > numSessions) {
    return studyDates.map((d, idx) => {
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
      const mergedAudio = dedupeStrings(slice.flatMap((u) => u.matched_audio_files || []));

      return {
        sessionIndex: idx + 1,
        date: d.date,
        weekday: d.weekday,
        weekdayLabel: d.weekdayLabel,
        unitTitle,
        summary,
        startPage,
        endPage,
        matched_audio_files: mergedAudio,
        completed: false,
        cached: false,
        lastScore: null,
      };
    });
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
    const unitAudio = dedupeStrings(u.matched_audio_files);

    for (let p = 0; p < parts; p++) {
      const partStart = Math.min(u.end_page, u.start_page + Math.floor((p * span) / parts));
      const partEnd =
        p === parts - 1
          ? u.end_page
          : Math.max(partStart, u.start_page + Math.floor(((p + 1) * span) / parts) - 1);

      // Distribute matched audio files proportionally if a Listening unit spans multiple days
      let partAudio = [];
      if (unitAudio.length > 0) {
        if (parts === 1) {
          partAudio = unitAudio;
        } else if (unitAudio.length >= parts) {
          const aFrom = Math.floor((p * unitAudio.length) / parts);
          const aTo = Math.max(aFrom + 1, Math.floor(((p + 1) * unitAudio.length) / parts));
          partAudio = unitAudio.slice(aFrom, aTo);
        } else {
          // Fewer audio files than split parts -> keep them accessible on each part of that Listening unit
          partAudio = unitAudio;
        }
      }

      expandedUnits.push({
        unit_title: parts === 1 ? u.unit_title : `${u.unit_title} (Phần ${p + 1}/${parts})`,
        summary: u.summary,
        start_page: partStart,
        end_page: partEnd,
        matched_audio_files: partAudio,
      });
    }
  });

  return studyDates.map((d, idx) => {
    const u = expandedUnits[idx] || expandedUnits[expandedUnits.length - 1];
    return {
      sessionIndex: idx + 1,
      date: d.date,
      weekday: d.weekday,
      weekdayLabel: d.weekdayLabel,
      unitTitle: u.unit_title,
      summary: u.summary,
      startPage: u.start_page,
      endPage: u.end_page,
      matched_audio_files: dedupeStrings(u.matched_audio_files),
      completed: false,
      cached: false,
      lastScore: null,
    };
  });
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
