// Vercel Serverless Function: GET & POST /api/daily-status?uid=<uid>
// Returns plain text "UNLOCKED" or "LOCKED" by default (ideal for iOS Shortcuts / Android Tasker),
// or compact JSON when ?format=json is passed.

const DEFAULT_FIREBASE_PROJECT_ID = 'mavisstudy-e6f51';

// In-memory sync cache (great for local dev & warm serverless fallback alongside Firestore)
const memoryStatusStore = new Map();

function getTodayVietnamDate() {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date()); // YYYY-MM-DD
  } catch {
    const vnNow = new Date(Date.now() + 7 * 3600 * 1000);
    return vnNow.toISOString().slice(0, 10);
  }
}

function getQueryParam(req, name) {
  if (req.query && req.query[name] !== undefined) {
    return String(Array.isArray(req.query[name]) ? req.query[name][0] : req.query[name]).trim();
  }
  try {
    const u = new URL(req.url || '', 'http://localhost');
    return String(u.searchParams.get(name) || '').trim();
  } catch {
    return '';
  }
}

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }
  return body;
}

/**
 * Unwraps a Firestore REST API Value object into plain JS value.
 */
function unwrapFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('mapValue' in val) {
    const out = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = unwrapFirestoreValue(v);
    }
    return out;
  }
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map(unwrapFirestoreValue);
  }
  return null;
}

function parseFirestoreDoc(json) {
  if (!json || typeof json !== 'object' || !json.fields) return null;
  const out = {};
  for (const [k, v] of Object.entries(json.fields)) {
    out[k] = unwrapFirestoreValue(v);
  }
  return out;
}

async function fetchFirestoreDocument(projectId, docPath) {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/${docPath}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    return parseFirestoreDoc(json);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function evaluateTodayStatus(record, todayStr) {
  if (!record || typeof record !== 'object') {
    return {
      status: 'LOCKED',
      unlocked: false,
      date: todayStr,
      reason: 'Chưa hoàn thành mục tiêu học tập hôm nay',
      vocabReviewedToday: 0,
      vocabGoal: 10,
      roadmapCompletedToday: false,
      manualUnlocked: false,
    };
  }

  // Only honor completion recorded for TODAY (automatically re-locks every day at 00:00 VN time!)
  const recordDate = String(record.date || '').slice(0, 10);
  if (recordDate !== todayStr) {
    return {
      status: 'LOCKED',
      unlocked: false,
      date: todayStr,
      reason: 'Ngày mới đã bắt đầu — hoàn thành mục tiêu hôm nay để mở khóa nhé!',
      vocabReviewedToday: 0,
      vocabGoal: Number(record.vocabGoal) || 10,
      roadmapCompletedToday: false,
      manualUnlocked: false,
    };
  }

  const vocabReviewedToday = Number(record.vocabReviewedToday) || 0;
  const vocabGoal = Math.max(1, Number(record.vocabGoal) || 10);
  const roadmapCompletedToday = Boolean(record.roadmapCompletedToday);
  const manualUnlocked = Boolean(record.manualUnlocked);
  const vocabGoalReached = vocabReviewedToday >= vocabGoal;

  const isUnlocked =
    record.status === 'UNLOCKED' || roadmapCompletedToday || vocabGoalReached || manualUnlocked;

  let reason = record.reason || '';
  if (!reason) {
    if (roadmapCompletedToday) reason = 'Đã hoàn thành bài học Lộ trình hôm nay';
    else if (vocabGoalReached) reason = `Đã đạt mục tiêu từ vựng (${vocabReviewedToday}/${vocabGoal} từ)`;
    else if (manualUnlocked) reason = 'Đã xác nhận hoàn thành mục tiêu hôm nay';
    else reason = 'Chưa hoàn thành mục tiêu học tập hôm nay';
  }

  return {
    status: isUnlocked ? 'UNLOCKED' : 'LOCKED',
    unlocked: isUnlocked,
    date: todayStr,
    reason,
    vocabReviewedToday,
    vocabGoal,
    roadmapCompletedToday,
    manualUnlocked,
    updatedAt: record.updatedAt || null,
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const todayStr = getQueryParam(req, 'date') || getTodayVietnamDate();

  // POST /api/daily-status -> Sync daily focus status snapshot from client
  if (req.method === 'POST') {
    const body = parseBody(req.body);
    const uid = String(body.uid || getQueryParam(req, 'uid') || '').trim();
    if (!uid) {
      return res.status(400).json({
        error: 'MISSING_UID',
        message: 'Thiếu tham số uid người dùng.',
      });
    }

    const record = {
      uid,
      date: String(body.date || todayStr).slice(0, 10),
      status: body.status === 'UNLOCKED' ? 'UNLOCKED' : 'LOCKED',
      reason: String(body.reason || '').trim(),
      vocabReviewedToday: Number(body.vocabReviewedToday) || 0,
      vocabGoal: Math.max(1, Number(body.vocabGoal) || 10),
      roadmapCompletedToday: Boolean(body.roadmapCompletedToday),
      manualUnlocked: Boolean(body.manualUnlocked),
      updatedAt: new Date().toISOString(),
    };

    memoryStatusStore.set(uid, record);
    const evaluated = evaluateTodayStatus(record, todayStr);
    return res.status(200).json({ ok: true, uid, ...evaluated });
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  const uid = getQueryParam(req, 'uid');
  const format = getQueryParam(req, 'format').toLowerCase();
  const wantsJson = format === 'json';

  if (!uid) {
    if (wantsJson) {
      return res.status(400).json({
        status: 'LOCKED',
        unlocked: false,
        error: 'MISSING_UID',
        message: 'Vui lòng truyền tham số ?uid=<uid_của_user>',
      });
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).end('LOCKED');
  }

  const projectId =
    (process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim() ||
    DEFAULT_FIREBASE_PROJECT_ID;

  // 1. Check Firestore public focusStatus/{uid} doc first (works across all Vercel instances & devices)
  let rawRecord = await fetchFirestoreDocument(
    projectId,
    `focusStatus/${encodeURIComponent(uid)}`
  );

  // 2. Fallback: check users/{uid}/profile/main.dailyFocus if readable
  if (!rawRecord) {
    const profileDoc = await fetchFirestoreDocument(
      projectId,
      `users/${encodeURIComponent(uid)}/profile/main`
    );
    if (profileDoc?.dailyFocus && typeof profileDoc.dailyFocus === 'object') {
      rawRecord = profileDoc.dailyFocus;
    }
  }

  // 3. Fallback: in-memory synced state (local Vite dev server & warm serverless cache)
  const memRecord = memoryStatusStore.get(uid) || null;
  if (!rawRecord && memRecord) {
    rawRecord = memRecord;
  } else if (rawRecord && memRecord) {
    const cloudMs = Date.parse(rawRecord.updatedAt || '') || 0;
    const memMs = Date.parse(memRecord.updatedAt || '') || 0;
    if (memMs > cloudMs) rawRecord = memRecord;
  }

  const evaluated = evaluateTodayStatus(rawRecord, todayStr);

  if (wantsJson) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).json({
      uid,
      ...evaluated,
    });
  }

  // Default ultra-clean plain text response ("UNLOCKED" or "LOCKED") for iOS Shortcuts / Tasker
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  return res.status(200).end(evaluated.status);
}
