import { GoogleGenAI } from '@google/genai';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
];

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
  }

  const modelsToTry = [
    primaryModel,
    ...FALLBACK_MODELS.filter((m) => m !== primaryModel),
  ].slice(0, 4);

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
        28000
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
