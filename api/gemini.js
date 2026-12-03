import { GoogleGenAI } from '@google/genai';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

const FAST_LIGHT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
];

const BALANCED_STANDARD_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

const DEEP_PRIORITY_MODELS = [
  'gemini-3.1-pro-preview',
  'gemini-3-flash-preview',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
];

const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
];

// Silent Anti-Abuse Sliding-Window Rate Limiter: max 10 AI requests / minute / uid (or IP)
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 10;
const rateBuckets = new Map();

function checkAntiAbuseRateLimit(identityKey) {
  const now = Date.now();
  const key = String(identityKey || 'anon').slice(0, 128);
  const existing = rateBuckets.get(key) || [];
  const recent = existing.filter((ts) => now - ts < RATE_WINDOW_MS);

  if (recent.length >= RATE_MAX_REQUESTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    rateBuckets.set(key, recent);
    return { allowed: false, retryAfterSec, count: recent.length };
  }

  recent.push(now);
  rateBuckets.set(key, recent);

  // Prevent unbounded memory growth across warm serverless invocations
  if (rateBuckets.size > 1200) {
    for (const [k, list] of rateBuckets.entries()) {
      if (!list.length || now - list[list.length - 1] > RATE_WINDOW_MS * 2) {
        rateBuckets.delete(k);
      }
    }
  }
  return { allowed: true, retryAfterSec: 0, count: recent.length };
}

/**
 * Task & Plan-Aware Model Routing:
 * - 'light' (TOC split, vocab translation, flashcard autofill): always fast/cheap flash-lite
 * - 'deep' (deep RAG grading, deep mistake analysis) & 'ocr' (scanned books):
 *   prioritizes stronger models for Pro / Premium plans!
 */
function resolveRoutedModelChain({ requestedModel, taskType = 'standard', userPlan = 'free' }) {
  const plan = String(userPlan || 'free').toLowerCase();
  const task = String(taskType || 'standard').toLowerCase();

  let chain;
  if (task === 'light') {
    chain = [...FAST_LIGHT_MODELS];
  } else if (task === 'deep' || (task === 'ocr' && plan === 'premium')) {
    if (plan === 'premium') {
      chain = [...DEEP_PRIORITY_MODELS];
    } else if (plan === 'pro') {
      chain = [...BALANCED_STANDARD_MODELS];
    } else {
      chain = [requestedModel, ...FAST_LIGHT_MODELS];
    }
  } else if (plan === 'premium' || plan === 'pro') {
    chain = [
      ...(plan === 'premium' ? ['gemini-3-flash-preview', 'gemini-3.5-flash'] : ['gemini-3.5-flash-lite', 'gemini-3-flash-preview']),
      requestedModel,
      ...FALLBACK_MODELS,
    ];
  } else {
    chain = [requestedModel, ...FAST_LIGHT_MODELS];
  }

  const deduped = [];
  for (const m of chain) {
    if (m && ALLOWED_MODELS.has(m) && !deduped.includes(m)) {
      deduped.push(m);
    }
  }
  return deduped.length > 0 ? deduped.slice(0, 4) : [DEFAULT_MODEL];
}

const ALLOWED_MODELS = new Set([
  'gemini-3-flash-preview',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.1-pro-preview',
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-pro-latest',
]);

const LEGACY_MODEL_MAP = {
  'gemini-2.5-flash': 'gemini-3-flash-preview',
  'gemini-2.5-pro': 'gemini-3.1-pro-preview',
  'gemini-2.0-flash': 'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.1-flash-lite',
};

const PLACEHOLDER_KEYS = new Set([
  '',
  'your_api_key_here',
  'YOUR_GEMINI_API_KEY',
  'REPLACE_ME',
]);

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '12mb',
    },
  },
};

function getServerApiKey() {
  const raw = (process.env.GEMINI_API_KEY || '').trim();
  return PLACEHOLDER_KEYS.has(raw) ? '' : raw;
}

function getHeaderValue(headers, name) {
  if (!headers) return '';
  const direct = headers[name] || headers[name.toLowerCase()];
  if (Array.isArray(direct)) return String(direct[0] || '').trim();
  return String(direct || '').trim();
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

function classifyErrorStatus(err) {
  const status = Number(err?.status || err?.statusCode || 0);
  if (status >= 400 && status < 600) return status;

  const msg = String(err?.message || '').toLowerCase();
  if (msg.includes('api_key_invalid') || msg.includes('api key') || msg.includes('401')) {
    return 401;
  }
  if (msg.includes('403') || msg.includes('permission')) {
    return 403;
  }
  if (msg.includes('429') || msg.includes('quota') || msg.includes('resource_exhausted')) {
    return 429;
  }
  if (msg.includes('503') || msg.includes('unavailable') || msg.includes('high demand')) {
    return 503;
  }
  if (msg.includes('404') || msg.includes('not found') || msg.includes('no longer available')) {
    return 404;
  }
  if (msg.includes('400') || msg.includes('invalid argument')) {
    return 400;
  }
  return 500;
}

function shouldRetryWithFallback(statusCode) {
  return statusCode === 404 || statusCode === 503 || statusCode === 429 || statusCode === 504;
}

function withTimeout(promise, ms = 28000) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Model phản hồi quá chậm, đang tự động chuyển sang model dự phòng...');
      err.status = 504;
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(204).end();
  }

  // Health/status check — never leaks the actual API key
  if (req.method === 'GET') {
    const serverKey = getServerApiKey();
    return res.status(200).json({
      ok: true,
      serverKeyConfigured: Boolean(serverKey),
      defaultModel: process.env.GEMINI_MODEL || DEFAULT_MODEL,
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({
      error: 'METHOD_NOT_ALLOWED',
      message: 'Endpoint /api/gemini chỉ hỗ trợ phương thức GET hoặc POST.',
    });
  }

  const payload = parseBody(req.body);
  const userOverrideKey = getHeaderValue(req.headers, 'x-gemini-api-key');
  const userUidHeader = getHeaderValue(req.headers, 'x-user-uid');
  const userPlanHeader = getHeaderValue(req.headers, 'x-user-plan') || payload.userPlan || 'free';
  const taskType = String(payload.taskType || 'standard').trim().toLowerCase();

  // Silent Anti-Abuse Rate Limit (10 requests / minute / uid or IP) — protects against bots & account sharing
  const forwardedIp = getHeaderValue(req.headers, 'x-forwarded-for').split(',')[0].trim();
  const rateIdentity = userUidHeader
    ? `uid:${userUidHeader}`
    : `ip:${forwardedIp || req.socket?.remoteAddress || 'local'}`;
  const rateCheck = checkAntiAbuseRateLimit(rateIdentity);
  if (!rateCheck.allowed) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
    return res.status(429).json({
      error: 'ANTI_ABUSE_RATE_LIMIT',
      retryAfterSec: rateCheck.retryAfterSec,
      message: `Bạn đang thao tác hơi nhanh (tối đa ${RATE_MAX_REQUESTS} yêu cầu AI/phút). Vui lòng đợi ${rateCheck.retryAfterSec} giây rồi thử lại nhé!`,
    });
  }

  const serverKey = getServerApiKey();

  const activeKey = userOverrideKey || serverKey;
  const keySource = userOverrideKey ? 'user' : 'server';

  if (!activeKey) {
    return res.status(401).json({
      error: 'MISSING_API_KEY',
      message:
        'Hệ thống chưa cấu hình biến môi trường GEMINI_API_KEY trên máy chủ. Vui lòng thiết lập GEMINI_API_KEY trong .env.local hoặc Vercel Environment Variables.',
    });
  }

  const rawRequested = String(payload.model || process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  const mappedModel = LEGACY_MODEL_MAP[rawRequested] || rawRequested;
  const primaryModel = ALLOWED_MODELS.has(mappedModel) ? mappedModel : DEFAULT_MODEL;

  const { contents, generationConfig } = payload;
  if (!contents) {
    return res.status(400).json({
      error: 'INVALID_REQUEST',
      message: 'Thiếu dữ liệu nội dung (contents) gửi lên Gemini AI.',
    });
  }

  // Whitelist safe config fields only
  const safeConfig = {};
  if (generationConfig && typeof generationConfig === 'object') {
    if (
      typeof generationConfig.systemInstruction === 'string' &&
      generationConfig.systemInstruction.trim()
    ) {
      safeConfig.systemInstruction = generationConfig.systemInstruction;
    }
    if (
      typeof generationConfig.responseMimeType === 'string' &&
      generationConfig.responseMimeType.trim()
    ) {
      safeConfig.responseMimeType = generationConfig.responseMimeType;
    }
    if (generationConfig.responseSchema && typeof generationConfig.responseSchema === 'object') {
      safeConfig.responseSchema = generationConfig.responseSchema;
    }
    if (
      typeof generationConfig.temperature === 'number' &&
      Number.isFinite(generationConfig.temperature)
    ) {
      safeConfig.temperature = Math.min(2, Math.max(0, generationConfig.temperature));
    }
    if (
      typeof generationConfig.maxOutputTokens === 'number' &&
      Number.isFinite(generationConfig.maxOutputTokens)
    ) {
      safeConfig.maxOutputTokens = Math.min(
        16384,
        Math.max(256, Math.round(generationConfig.maxOutputTokens))
      );
    }
  }

  const requestTimeoutMs =
    safeConfig.maxOutputTokens && safeConfig.maxOutputTokens >= 8192 ? 45000 : 28000;

  const modelsToTry = resolveRoutedModelChain({
    requestedModel: primaryModel,
    taskType,
    userPlan: userPlanHeader,
  });

  const ai = new GoogleGenAI({ apiKey: activeKey });
  let lastError = null;
  let lastStatus = 500;

  for (const candidateModel of modelsToTry) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: candidateModel,
          contents,
          ...(Object.keys(safeConfig).length > 0 ? { config: safeConfig } : {}),
        }),
        requestTimeoutMs
      );

      return res.status(200).json({
        text: response.text || '',
        model: candidateModel,
        keySource,
      });
    } catch (err) {
      lastError = err;
      lastStatus = classifyErrorStatus(err);
      if (!shouldRetryWithFallback(lastStatus)) {
        break;
      }
    }
  }

  return res.status(lastStatus).json({
    error: 'GEMINI_API_ERROR',
    keySource,
    message:
      lastError?.message || 'Đã xảy ra lỗi khi gọi Gemini AI từ máy chủ. Vui lòng thử lại.',
  });
}
