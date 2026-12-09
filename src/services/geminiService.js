import { smartMatchAudioFilesToSessions } from '../utils/audioHelper';
import { verifyAndCorrectUnitsPdfPages } from '../utils/fileParser';
import { sanitizeWorksheetFillInBlanks } from '../utils/fillBlankValidator';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const API_ENDPOINT = '/api/gemini';

// Runtime user context for automatic Model Routing & Anti-Abuse Rate Limit (10 req/min/uid)
let aiRuntimeContext = { uid: '', plan: 'free' };
const clientRequestTimestamps = [];

export function setAiRuntimeContext({ uid = '', plan = 'free' } = {}) {
  aiRuntimeContext = {
    uid: String(uid || '').trim(),
    plan: String(plan || 'free').trim().toLowerCase(),
  };
}

export function getRoutedModelForTask(taskType = 'standard', plan = aiRuntimeContext.plan, fallbackModel = DEFAULT_MODEL) {
  const p = String(plan || 'free').toLowerCase();
  const t = String(taskType || 'standard').toLowerCase();
  if (t === 'light') return 'gemini-3.5-flash-lite';
  if (t === 'deep' || (t === 'ocr' && p === 'premium')) {
    if (p === 'premium') return 'gemini-3.1-pro-preview';
    if (p === 'pro') return 'gemini-3-flash-preview';
    return 'gemini-3.5-flash-lite';
  }
  if (p === 'premium') return 'gemini-3-flash-preview';
  return fallbackModel || DEFAULT_MODEL;
}

function checkClientAntiAbuseLimit() {
  const now = Date.now();
  while (clientRequestTimestamps.length > 0 && now - clientRequestTimestamps[0] >= 60000) {
    clientRequestTimestamps.shift();
  }
  if (clientRequestTimestamps.length >= 10) {
    const retrySec = Math.max(1, Math.ceil((60000 - (now - clientRequestTimestamps[0])) / 1000));
    throw new Error(
      `Bạn đang gửi yêu cầu AI hơi nhanh (tối đa 10 lượt/phút). Vui lòng đợi ${retrySec} giây rồi thử lại nhé!`
    );
  }
  clientRequestTimestamps.push(now);
}

const SCHEMA_TYPE = {
  OBJECT: 'OBJECT',
  ARRAY: 'ARRAY',
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  BOOLEAN: 'BOOLEAN',
};

export function formatGeminiError(err) {
  const raw = err?.message || String(err || 'Lỗi không xác định');
  const lower = raw.toLowerCase();

  if (lower.includes('missing_api_key') || lower.includes('chưa cấu hình biến môi trường')) {
    return 'Máy chủ chưa có biến môi trường GEMINI_API_KEY. Nếu bạn vừa deploy lên Vercel, hãy thêm GEMINI_API_KEY trong Project Settings → Environment Variables nhé!';
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return 'Gemini API Key trên máy chủ không hợp lệ hoặc chưa được kích hoạt. Vui lòng kiểm tra lại biến môi trường GEMINI_API_KEY.';
  }
  if (lower.includes('503') || lower.includes('high demand') || lower.includes('unavailable')) {
    return 'Máy chủ Gemini AI đang quá tải trong giây lát. Bạn đợi vài giây rồi thử bấm lại nhé!';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'Hệ thống AI tạm thời chạm hạn mức trong phút này. Bạn đợi khoảng 30 giây rồi thử lại nhé!';
  }
  if (lower.includes('413') || lower.includes('payload too large') || lower.includes('quá lớn')) {
    return 'Ảnh tài liệu hơi nặng so với giới hạn máy chủ. Bạn thử chọn ít trang hơn (1–2 trang/lần) rồi quét lại nhé!';
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Không thể kết nối tới máy chủ /api/gemini. Hãy kiểm tra kết nối mạng hoặc đảm bảo server đang chạy nhé!';
  }
  if (lower.includes('model') && lower.includes('not found')) {
    return 'Model AI hiện tại chưa khả dụng. Bạn thử chuyển sang model gemini-3.5-flash-lite hoặc gemini-3.1-flash-lite trong mục Cài đặt nhé!';
  }
  if (lower.includes('safety') || lower.includes('blocked')) {
    return 'Nội dung bị bộ lọc an toàn của AI chặn. Bạn thử cắt gọn vùng bài tập rõ nét hơn và gửi lại nhé!';
  }
  return raw;
}

export async function checkServerApiStatus() {
  try {
    const res = await fetch(API_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { serverKeyConfigured: false, defaultModel: DEFAULT_MODEL };
    }
    const data = await res.json();
    return {
      serverKeyConfigured: Boolean(data?.serverKeyConfigured),
      defaultModel: data?.defaultModel || DEFAULT_MODEL,
    };
  } catch {
    return { serverKeyConfigured: false, defaultModel: DEFAULT_MODEL };
  }
}

async function callGeminiProxy({
  apiKey = '',
  model = DEFAULT_MODEL,
  taskType = 'standard',
  contents,
  generationConfig,
}) {
  // Silent client-side Anti-Abuse Rate Limit (10 requests / minute)
  checkClientAntiAbuseLimit();

  const routedModel = getRoutedModelForTask(taskType, aiRuntimeContext.plan, model);

  const headers = {
    'Content-Type': 'application/json',
    'x-user-plan': aiRuntimeContext.plan || 'free',
  };

  if (aiRuntimeContext.uid) {
    headers['x-user-uid'] = aiRuntimeContext.uid;
  }

  // Optional personal fallback key: only sent if user explicitly entered one in Settings
  const cleanedUserKey = (apiKey || '').trim();
  if (cleanedUserKey) {
    headers['x-gemini-api-key'] = cleanedUserKey;
  }

  let res;
  try {
    res = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: routedModel,
        taskType,
        userPlan: aiRuntimeContext.plan || 'free',
        contents,
        generationConfig,
      }),
    });
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON response (e.g., 413/504 gateway error)
  }

  if (!res.ok) {
    const serverMsg = data?.message || data?.error || `Lỗi máy chủ (${res.status})`;
    throw new Error(formatGeminiError(new Error(serverMsg)));
  }

  return {
    text: data?.text || '',
    keySource: data?.keySource || 'server',
    model: data?.model || routedModel,
  };
}

function parseJsonSafely(text) {
  if (!text) throw new Error('AI không trả về dữ liệu. Vui lòng thử lại.');
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Không thể đọc cấu trúc JSON từ AI. Vui lòng thử quét lại tài liệu.');
  }
}

const WORKSHEET_SCHEMA = {
  type: SCHEMA_TYPE.OBJECT,
  properties: {
    title: {
      type: SCHEMA_TYPE.STRING,
      description: 'Inferred concise Vietnamese or original title of the worksheet/lesson',
    },
    subject: {
      type: SCHEMA_TYPE.STRING,
      description:
        'Subject name in Vietnamese (e.g., Tiếng Anh, Tiếng Anh IELTS, Tiếng Trung HSK, Tiếng Pháp DELF, Tiếng Pháp thương mại, Toán học, Tổng hợp)',
    },
    detected_language: {
      type: SCHEMA_TYPE.STRING,
      enum: ['en', 'zh', 'fr'],
      description:
        'Primary foreign language detected in the document: "en" (English / IELTS / THPT), "zh" (Chinese / HSK), or "fr" (French / DELF / DALF / business French). Default "en" if non-language subject.',
    },
    reading_passage_text: {
      type: SCHEMA_TYPE.STRING,
      description:
        'Full original reading passage text extracted cleanly from the image/PDF/document, preserving original title, paragraph labels (A, B, C...) and blank lines between paragraphs (\\n\\n). Empty string only if the worksheet has no reading passage at all.',
    },
    word_bank: {
      type: SCHEMA_TYPE.ARRAY,
      description:
        'List of given words/phrases from any "List of Words", "Word Bank", or vocabulary box printed in the document (empty array if none exists).',
      items: { type: SCHEMA_TYPE.STRING },
    },
    key_vocabulary: {
      type: SCHEMA_TYPE.ARRAY,
      description: '5 to 8 most important vocabulary words or phrases from the reading passage/exercises',
      items: {
        type: SCHEMA_TYPE.OBJECT,
        properties: {
          term: {
            type: SCHEMA_TYPE.STRING,
            description:
              'Vocabulary word/phrase (for French nouns include gender article le/la/l\'/un/une; for Chinese use clean Hanzi)',
          },
          lang: {
            type: SCHEMA_TYPE.STRING,
            enum: ['en', 'zh', 'fr'],
            description: 'Language code of the vocabulary term: en, zh, or fr',
          },
          phonetic: {
            type: SCHEMA_TYPE.STRING,
            description:
              'Accurate IPA pronunciation for English (e.g., /ˈkɒn.sɪ.kwəns/) or French (e.g., /bɔ̃.ʒuʁ/), or Pinyin with tone marks for Chinese (e.g., nǐ hǎo)',
          },
          sino_vietnamese: {
            type: SCHEMA_TYPE.STRING,
            description:
              'Sino-Vietnamese reading (Âm Hán Việt) ONLY for Chinese words (e.g., "Nỗ lực"), empty string "" for English and French',
          },
          part_of_speech: {
            type: SCHEMA_TYPE.STRING,
            description:
              'Part of speech in Vietnamese (e.g., Động từ (v), Tính từ (adj), Danh từ giống đực (n.m), Danh từ giống cái (n.f))',
          },
          meaning_vi: { type: SCHEMA_TYPE.STRING, description: 'Natural Vietnamese meaning in context' },
          example_sentence: { type: SCHEMA_TYPE.STRING, description: 'Short natural example or quote from the passage' },
          example_vi: { type: SCHEMA_TYPE.STRING, description: 'Vietnamese translation of the example' },
        },
        required: [
          'term',
          'lang',
          'phonetic',
          'sino_vietnamese',
          'part_of_speech',
          'meaning_vi',
          'example_sentence',
          'example_vi',
        ],
      },
    },
    sections: {
      type: SCHEMA_TYPE.ARRAY,
      items: {
        type: SCHEMA_TYPE.OBJECT,
        properties: {
          section_id: { type: SCHEMA_TYPE.STRING },
          instruction: { type: SCHEMA_TYPE.STRING },
          exercise_type: {
            type: SCHEMA_TYPE.STRING,
            enum: ['fill_in_blanks', 'multiple_choice', 'translation', 'short_answer'],
          },
          passage_or_content: {
            type: SCHEMA_TYPE.STRING,
            description:
              'For fill_in_blanks, exact passage/sentences with inline {{blank_1}}, {{blank_2}} markers matching item_id. For other types, optional reading passage or context.',
          },
          passage_translation_vi: {
            type: SCHEMA_TYPE.STRING,
            description:
              'Complete natural Vietnamese translation of the entire passage_or_content (if present), with answer vocabulary bolded alongside the original English term in parentheses using **nghĩa tiếng Việt** (English word) format. Empty string if there is no passage.',
          },
          word_bank: {
            type: SCHEMA_TYPE.ARRAY,
            description:
              'List of given words/phrases in the Word Bank / List of Words box specifically for this section (empty array if none).',
            items: { type: SCHEMA_TYPE.STRING },
          },
          items: {
            type: SCHEMA_TYPE.ARRAY,
            items: {
              type: SCHEMA_TYPE.OBJECT,
              properties: {
                item_id: { type: SCHEMA_TYPE.STRING },
                question_text: { type: SCHEMA_TYPE.STRING },
                questionTranslation: {
                  type: SCHEMA_TYPE.STRING,
                  description:
                    'Accurate, natural Vietnamese translation of question_text (empty string only if fill_in_blanks has no standalone question).',
                },
                options: {
                  type: SCHEMA_TYPE.ARRAY,
                  description:
                    'For multiple_choice: MUST contain EXACTLY 4 non-empty distinct options (A, B, C, D) without redundant "A. " prefixes (or exact 3 options for True/False/Not Given). Empty array [] for fill_in_blanks/translation/short_answer.',
                  items: { type: SCHEMA_TYPE.STRING },
                },
                optionsTranslation: {
                  type: SCHEMA_TYPE.ARRAY,
                  description:
                    'For multiple_choice: Vietnamese translations matching options 1-to-1 in exact order [A_vi, B_vi, C_vi, D_vi]. Empty array [] for non-MCQ.',
                  items: { type: SCHEMA_TYPE.STRING },
                },
                correct_answer: { type: SCHEMA_TYPE.STRING },
                correctAnswerTranslation: {
                  type: SCHEMA_TYPE.STRING,
                  description: 'Clear Vietnamese translation of correct_answer.',
                },
                acceptable_variants: {
                  type: SCHEMA_TYPE.ARRAY,
                  items: { type: SCHEMA_TYPE.STRING },
                },
                hints: {
                  type: SCHEMA_TYPE.ARRAY,
                  items: { type: SCHEMA_TYPE.STRING },
                },
                explanation_vi: { type: SCHEMA_TYPE.STRING },
                context_en: {
                  type: SCHEMA_TYPE.STRING,
                  description:
                    'Complete sentence after filling in the correct answer, wrapping the answer word/phrase in **bold** markdown (e.g., "She **usually goes** to school.").',
                },
                context_vi: {
                  type: SCHEMA_TYPE.STRING,
                  description: 'Natural Vietnamese translation of context_en.',
                },
                analysis: {
                  type: SCHEMA_TYPE.STRING,
                  description:
                    'Detailed step-by-step Vietnamese reasoning: point out contrast/discourse connectors (e.g., "yet", "however", "although"), required part of speech or grammar rule, and quote matching sentences/synonyms from the original passage or PDF answer key if present.',
                },
              },
              required: [
                'item_id',
                'question_text',
                'questionTranslation',
                'options',
                'optionsTranslation',
                'correct_answer',
                'correctAnswerTranslation',
                'acceptable_variants',
                'hints',
                'explanation_vi',
                'context_en',
                'context_vi',
                'analysis',
              ],
            },
          },
        },
        required: [
          'section_id',
          'instruction',
          'exercise_type',
          'passage_or_content',
          'passage_translation_vi',
          'word_bank',
          'items',
        ],
      },
    },
  },
  required: [
    'title',
    'subject',
    'detected_language',
    'reading_passage_text',
    'word_bank',
    'key_vocabulary',
    'sections',
  ],
};

function buildFallbackHints(item) {
  const ans = (item.correct_answer || '').trim();
  const firstChar = ans ? ans[0] : '';
  const wordCount = ans ? ans.split(/\s+/).length : 1;
  const h1 =
    'Hãy đọc kỹ ngữ cảnh câu trước và sau chỗ trống để xác định từ loại hoặc công thức cần dùng nhé.';
  const h2 = ans
    ? `Đáp án gồm ${wordCount} từ, bắt đầu bằng ký tự "${firstChar}..." (${ans.length} ký tự).`
    : 'Hãy xem lại yêu cầu đề bài và thử kiểm tra gợi ý bước 3 để xem đáp án nhé.';
  return [h1, h2];
}

const MCQ_LETTER_INDEX = { a: 0, b: 1, c: 2, d: 3 };

function stripOptionLetterPrefix(str) {
  return String(str || '')
    .trim()
    .replace(/^[A-Da-d][\.\)\:\-]\s*/, '')
    .trim();
}

export function isTrueFalseNotGivenOptions(options = []) {
  if (!Array.isArray(options) || options.length !== 3) return false;
  const joined = options.map((o) => stripOptionLetterPrefix(o).toLowerCase()).join('|');
  return (
    (joined.includes('true') && joined.includes('false')) ||
    (joined.includes('yes') && joined.includes('no')) ||
    (joined.includes('vrai') && joined.includes('faux')) ||
    (joined.includes('对') && joined.includes('错'))
  );
}

export function findMatchingOptionIndex(options = [], correctAnswer = '') {
  if (!Array.isArray(options) || options.length === 0) return -1;
  const rawAns = String(correctAnswer || '').trim();
  if (!rawAns) return -1;
  const normAns = stripOptionLetterPrefix(rawAns).toLowerCase();

  // 1. Exact or prefix-stripped text match
  const exactIdx = options.findIndex(
    (opt) =>
      String(opt || '').trim().toLowerCase() === rawAns.toLowerCase() ||
      stripOptionLetterPrefix(opt).toLowerCase() === normAns
  );
  if (exactIdx !== -1) return exactIdx;

  // 2. Standalone letter match ("A", "B", "C", "D")
  const letterMatch = rawAns.match(/^([A-Da-d])[\.\)\:\-]?$/);
  if (letterMatch) {
    const idx = MCQ_LETTER_INDEX[letterMatch[1].toLowerCase()];
    if (idx != null && idx < options.length) return idx;
  }
  return -1;
}

/**
 * Inspects a normalized worksheet and returns all multiple_choice items that violate strict MCQ integrity:
 * - missing/empty options (< 2 choices), OR
 * - standard MCQ (non-TFNG) having fewer than 4 options, OR
 * - correct_answer not matching any of the options.
 */
export function findInvalidMcqItems(worksheet) {
  const broken = [];
  for (const sec of worksheet?.sections || []) {
    if (sec?.exercise_type !== 'multiple_choice') continue;
    for (const item of sec.items || []) {
      const opts = Array.isArray(item.options)
        ? item.options.map((o) => String(o || '').trim()).filter(Boolean)
        : [];
      const isTfng = isTrueFalseNotGivenOptions(opts);
      const minRequired = isTfng ? 3 : 4;
      const matchIdx = findMatchingOptionIndex(opts, item.correct_answer);
      const reasons = [];
      if (opts.length < 2) reasons.push('missing_options');
      else if (opts.length < minRequired) reasons.push(`only_${opts.length}_options`);
      if (opts.length >= 2 && matchIdx === -1) reasons.push('answer_not_in_options');

      if (reasons.length > 0) {
        broken.push({
          sectionId: sec.section_id,
          itemId: item.item_id,
          item,
          reasons,
        });
      }
    }
  }
  return broken;
}

export function normalizeWorksheet(raw) {
  const sections = Array.isArray(raw?.sections) ? raw.sections : [];
  let blankGlobalCounter = 1;

  const normalizedSections = sections
    .map((sec, sIdx) => {
      const validTypes = ['fill_in_blanks', 'multiple_choice', 'translation', 'short_answer'];
      const exerciseType = validTypes.includes(sec?.exercise_type)
        ? sec.exercise_type
        : 'short_answer';
      const sectionId = sec?.section_id || `sec_${sIdx + 1}`;
      let passage = typeof sec?.passage_or_content === 'string' ? sec.passage_or_content : '';

      const rawItems = Array.isArray(sec?.items) ? sec.items : [];
      const items = rawItems.map((it, iIdx) => {
        let itemId = (it?.item_id || '').trim();
        if (!itemId) {
          itemId =
            exerciseType === 'fill_in_blanks'
              ? `blank_${blankGlobalCounter++}`
              : `${sectionId}_item_${iIdx + 1}`;
        }

        let correctAnswer = String(it?.correct_answer ?? '').trim();
        const acceptableVariants = Array.isArray(it?.acceptable_variants)
          ? it.acceptable_variants.map((v) => String(v).trim()).filter(Boolean)
          : [];
        const rawOptions = Array.isArray(it?.options)
          ? it.options.map((o) => String(o || '').trim()).filter(Boolean)
          : [];
        const rawOptionsTrans = Array.isArray(
          it?.optionsTranslation ?? it?.options_translation ?? it?.options_translation_vi
        )
          ? (it?.optionsTranslation ?? it?.options_translation ?? it?.options_translation_vi).map(
              (t) => String(t || '').trim()
            )
          : [];

        // Deduplicate options cleanly while preserving index alignment with optionsTranslation
        const options = [];
        const optionsTranslation = [];
        const seenOpt = new Set();
        rawOptions.forEach((opt, oIdx) => {
          const key = stripOptionLetterPrefix(opt).toLowerCase() || opt.toLowerCase();
          if (seenOpt.has(key)) return;
          seenOpt.add(key);
          options.push(opt);
          if (rawOptionsTrans.length > 0) {
            optionsTranslation.push(rawOptionsTrans[oIdx] || '');
          }
        });

        // Align single-letter correct_answer ("A" / "B" / "C" / "D") to exact option text for MCQ
        let matchedOptIdx = -1;
        if (exerciseType === 'multiple_choice' && options.length >= 2) {
          matchedOptIdx = findMatchingOptionIndex(options, correctAnswer);
          if (matchedOptIdx !== -1) {
            correctAnswer = options[matchedOptIdx];
          }
        }

        const questionTranslation = String(
          it?.questionTranslation ?? it?.question_translation ?? it?.question_translation_vi ?? ''
        ).trim();
        const correctAnswerTranslation =
          String(
            it?.correctAnswerTranslation ??
              it?.correct_answer_translation ??
              it?.correct_answer_translation_vi ??
              ''
          ).trim() ||
          (matchedOptIdx !== -1 && optionsTranslation[matchedOptIdx]
            ? optionsTranslation[matchedOptIdx]
            : '');

        const rawHints = Array.isArray(it?.hints)
          ? it.hints.map((h) => String(h).trim()).filter(Boolean)
          : [];
        const fallback = buildFallbackHints({ correct_answer: correctAnswer });
        const hints = [rawHints[0] || fallback[0], rawHints[1] || fallback[1]];

        const explanationVi =
          String(it?.explanation_vi || '').trim() ||
          String(it?.analysis || '').trim() ||
          `Đáp án đúng là "${correctAnswer}". Hãy ghi nhớ cấu trúc này để lần sau làm thật chuẩn nhé!`;

        const fallbackContextEn = (() => {
          const qt = String(it?.question_text || '').trim();
          if (!qt) return correctAnswer ? `**${correctAnswer}**` : '';
          if (/\{\{[^}]+\}\}|_{2,}/.test(qt)) {
            return qt.replace(/\{\{[^}]+\}\}|_{2,}/, `**${correctAnswer}**`);
          }
          return `${qt} → **${correctAnswer}**`;
        })();

        return {
          item_id: itemId,
          question_text: String(it?.question_text || '').trim(),
          questionTranslation,
          options,
          optionsTranslation:
            optionsTranslation.some(Boolean) ? optionsTranslation.slice(0, options.length) : [],
          correct_answer: correctAnswer,
          correctAnswerTranslation,
          acceptable_variants: acceptableVariants,
          hints,
          explanation_vi: explanationVi,
          context_en: String(it?.context_en || '').trim() || fallbackContextEn,
          context_vi: String(it?.context_vi || '').trim(),
          analysis: String(it?.analysis || '').trim() || explanationVi,
        };
      });

      if (exerciseType === 'fill_in_blanks' && items.length > 0) {
        if (!passage.trim()) {
          passage = items
            .map((it, idx) => {
              const marker = `{{${it.item_id}}}`;
              const qt = it.question_text || `${idx + 1}. ${marker}`;
              if (qt.includes(marker)) return qt;
              if (/_{2,}|\(\s*\.\.\.\s*\)|\[\s*\]/.test(qt)) {
                return qt.replace(/_{2,}|\(\s*\.\.\.\s*\)|\[\s*\]/, marker);
              }
              return `${idx + 1}. ${qt} ${marker}`;
            })
            .join('\n');
        } else {
          items.forEach((it, idx) => {
            const exact = `{{${it.item_id}}}`;
            if (!passage.includes(exact)) {
              const altRegex = new RegExp(`\\{\\{\\s*(?:blank[_\\s-]*)?${idx + 1}\\s*\\}\\}`, 'i');
              if (altRegex.test(passage)) {
                passage = passage.replace(altRegex, exact);
              }
            }
          });
        }
      }

      const secWordBank = Array.isArray(sec?.word_bank)
        ? sec.word_bank.map((w) => String(w || '').trim()).filter(Boolean)
        : [];

      return {
        section_id: sectionId,
        instruction: String(sec?.instruction || `Phần ${sIdx + 1}`).trim(),
        exercise_type: exerciseType,
        passage_or_content: passage,
        passage_translation_vi: String(sec?.passage_translation_vi || '').trim(),
        word_bank: secWordBank,
        items,
      };
    })
    .filter((s) => s.items.length > 0);

  const rawWordBank = Array.isArray(raw?.word_bank)
    ? raw.word_bank.map((w) => String(w || '').trim()).filter(Boolean)
    : [];
  const mergedWordBank = [];
  const seenWb = new Set();
  for (const w of [
    ...rawWordBank,
    ...normalizedSections.flatMap((s) => s.word_bank || []),
  ]) {
    const k = w.toLowerCase();
    if (!seenWb.has(k)) {
      seenWb.add(k);
      mergedWordBank.push(w);
    }
  }

  const inferredDocLang = (() => {
    const rawLang = String(raw?.detected_language || '').trim().toLowerCase();
    if (['en', 'zh', 'fr'].includes(rawLang)) return rawLang;
    const probe = `${raw?.subject || ''} ${raw?.title || ''} ${raw?.reading_passage_text || ''}`;
    if (/[\u4e00-\u9fff]|hsk|tiếng trung|hán ngữ/i.test(probe)) return 'zh';
    if (/delf|dalf|tiếng pháp|français|\b(?:bonjour|entreprise|négociation|compréhension)\b/i.test(probe)) {
      return 'fr';
    }
    return 'en';
  })();

  const rawKeyVocab = Array.isArray(raw?.key_vocabulary) ? raw.key_vocabulary : [];
  const keyVocabulary = rawKeyVocab
    .map((v) => {
      const term = String(v?.term || '').trim();
      const rawVLang = String(v?.lang || '').trim().toLowerCase();
      const vLang = ['en', 'zh', 'fr'].includes(rawVLang)
        ? rawVLang
        : /[\u4e00-\u9fff]/.test(term)
          ? 'zh'
          : inferredDocLang;
      return {
        term,
        lang: vLang,
        phonetic: String(v?.phonetic || '').trim(),
        sino_vietnamese: vLang === 'zh' ? String(v?.sino_vietnamese || v?.sinoVietnamese || '').trim() : '',
        part_of_speech: String(v?.part_of_speech || '').trim(),
        meaning_vi: String(v?.meaning_vi || '').trim(),
        example_sentence: String(v?.example_sentence || '').trim(),
        example_vi: String(v?.example_vi || '').trim(),
      };
    })
    .filter((v) => v.term && v.meaning_vi)
    .slice(0, 10);

  const baseWorksheet = {
    title: String(raw?.title || 'Bài học tương tác mới').trim(),
    subject: String(raw?.subject || 'Tổng hợp').trim(),
    detected_language: inferredDocLang,
    reading_passage_text: String(raw?.reading_passage_text || '').trim(),
    word_bank: mergedWordBank,
    key_vocabulary: keyVocabulary,
    sections: normalizedSections,
  };

  // Strict post-API validation: enforce 1-to-1 placeholder <-> item mapping, sequential 1..N ordering,
  // and eliminate any duplicate/ghost orphan fill_in_blanks items before returning!
  return sanitizeWorksheetFillInBlanks(baseWorksheet, { preserveItemIds: false });
}

// ============================================================================
// FULL-COVERAGE HELPERS (Anti-Truncation: chia bài thành Đầu → Giữa → Cuối)
// ============================================================================

const COVERAGE_PART_LABELS = [
  'ĐẦU BÀI',
  'GIỮA BÀI',
  'CUỐI BÀI',
  'PHẦN KẾT (CUỐI TRANG)',
];

/**
 * Splits a lesson's raw text into 3–4 sequential parts (Đầu bài → Giữa bài → Cuối bài),
 * balanced by character length while never cutting through a paragraph.
 */
export function buildSequentialCoverageSegments(rawText, { maxParts = 4, maxTotalChars = 24000 } = {}) {
  const text = String(rawText || '').replace(/\r\n?/g, '\n').trim();
  if (!text) return [];

  const totalLen = text.length;
  const desiredParts = totalLen < 900 ? 2 : totalLen < 6500 ? 3 : Math.max(3, Math.min(4, maxParts));

  // Prefer paragraph blocks; fall back to individual lines when the page has few blank lines
  let blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length < desiredParts * 2) {
    blocks = text
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean);
  }
  if (blocks.length === 0) return [];

  const partsCount = Math.max(1, Math.min(desiredParts, blocks.length));
  const targetPerPart = totalLen / partsCount;
  const parts = [];
  let buffer = [];
  let bufferLen = 0;

  blocks.forEach((block, idx) => {
    buffer.push(block);
    bufferLen += block.length + 1;
    const remainingBlocks = blocks.length - idx - 1;
    const remainingPartsNeeded = partsCount - parts.length - 1;
    const shouldClose =
      parts.length < partsCount - 1 &&
      (bufferLen >= targetPerPart || remainingBlocks <= remainingPartsNeeded) &&
      remainingBlocks >= remainingPartsNeeded;
    if (shouldClose) {
      parts.push(buffer.join('\n'));
      buffer = [];
      bufferLen = 0;
    }
  });
  if (buffer.length > 0) parts.push(buffer.join('\n'));

  const perPartCap = Math.max(1500, Math.floor(maxTotalChars / Math.max(1, parts.length)));
  return parts.map((partText, idx) => {
    const isLast = idx === parts.length - 1;
    const label =
      parts.length <= 3
        ? isLast
          ? COVERAGE_PART_LABELS[2]
          : COVERAGE_PART_LABELS[idx]
        : COVERAGE_PART_LABELS[Math.min(idx, COVERAGE_PART_LABELS.length - 1)];
    return {
      index: idx + 1,
      label,
      text: partText.length > perPartCap ? `${partText.slice(0, perPartCap)}…` : partText,
    };
  });
}

function formatCoverageSegmentsForPrompt(segments) {
  return segments
    .map(
      (seg) =>
        `===== PHẦN ${seg.index}/${segments.length}: ${seg.label} =====\n${seg.text}`
    )
    .join('\n\n');
}

/**
 * Guarantees every item_id is unique across the whole worksheet (renaming duplicates and
 * rewriting the matching {{marker}} inside that section's passage) so answers never collide.
 */
function ensureUniqueWorksheetItemIds(worksheet, prefix = '') {
  if (!worksheet || !Array.isArray(worksheet.sections)) return worksheet;
  const used = new Set();
  const sections = worksheet.sections.map((sec, sIdx) => {
    let passage = sec.passage_or_content || '';
    const items = (sec.items || []).map((it, iIdx) => {
      const original = it.item_id || `item_${sIdx + 1}_${iIdx + 1}`;
      let nextId = prefix ? `${prefix}${original}` : original;
      let bump = 2;
      while (used.has(nextId)) {
        nextId = `${prefix}${original}_${bump++}`;
      }
      used.add(nextId);
      if (nextId !== original) {
        const markerRe = new RegExp(`\\{\\{\\s*${original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`);
        if (markerRe.test(passage)) {
          passage = passage.replace(markerRe, `{{${nextId}}}`);
        }
      }
      return { ...it, item_id: nextId };
    });
    return {
      ...sec,
      section_id: prefix ? `${prefix}${sec.section_id || `sec_${sIdx + 1}`}` : sec.section_id,
      passage_or_content: passage,
      items,
    };
  });
  return { ...worksheet, sections };
}

const FULL_COVERAGE_PROMPT_BLOCK = `
8. CHẾ ĐỘ PHỦ KÍN 100% NỘI DUNG BUỔI HỌC (FULL-COVERAGE / ANTI-TRUNCATION) — ƯU TIÊN CAO NHẤT:
   - Nội dung buổi học đã được hệ thống chia sẵn thành các PHẦN TUẦN TỰ (Phần 1: Đầu bài → Phần 2: Giữa bài → Phần 3: Cuối bài ...). Bạn PHẢI đọc hết TẤT CẢ các phần trước khi soạn câu hỏi.
   - Nếu trang sách đã có sẵn bài tập gốc: trích xuất ĐẦY ĐỦ toàn bộ câu gốc ở MỌI phần (kể cả các câu nằm ở giữa và cuối trang), sau đó BỔ SUNG câu tự soạn bám sát văn bản cho những phần/đoạn văn chưa có câu kiểm tra.
   - TỔNG CỘNG 15–20 CÂU HỎI (nếu câu gốc nhiều hơn 20 thì giữ nguyên toàn bộ câu gốc, KHÔNG cắt bớt), chia thành 3–4 sections (khối bài tập):
     (a) "fill_in_blanks" — Điền từ theo ngữ cảnh: viết lại các câu then chốt TRÍCH TỪ NHIỀU PHẦN KHÁC NHAU của bài vào passage_or_content kèm {{blank_1}}, {{blank_2}}...
     (b) "multiple_choice" — Trắc nghiệm A/B/C/D: đúng 4 lựa chọn sạch (KHÔNG cần ghi lặp tiền tố "A. ", "B. " ở đầu mỗi lựa chọn vì giao diện đã có sẵn huy hiệu tròn A/B/C/D) và correct_answer trùng khớp 100% một lựa chọn.
     (c) "multiple_choice" — True / False / Not Given: options CHÍNH XÁC là ["True", "False", "Not Given"] (với tiếng Pháp dùng ["Vrai", "Faux", "Non mentionné"], tiếng Trung dùng ["对", "错", "未提及"]).
     (d) (tùy chọn) "short_answer" — Trả lời ngắn tối đa 3 từ lấy nguyên văn từ bài.
   - BẮT BUỘC: MỖI PHẦN và MỖI đề mục / đoạn văn (A, B, C...) trong trang đều phải có ÍT NHẤT 2–3 câu hỏi kiểm tra. Phân bổ đều theo độ dài từng phần; câu hỏi về PHẦN CUỐI BÀI BẮT BUỘC phải xuất hiện.
   - NGHIÊM CẤM chỉ tạo câu hỏi cho vài đoạn đầu tiên rồi dừng. Trước khi trả kết quả, hãy tự rà soát: có phần/đoạn nào chưa có câu hỏi không? Nếu có -> bổ sung ngay.
   - Trong mỗi section, sắp xếp câu hỏi theo đúng thứ tự xuất hiện trong văn bản (từ đầu đến cuối), và ghi rõ trong "instruction" khối đó bao phủ đoạn/phần nào.
   - item_id phải DUY NHẤT trên toàn bài (VD: blank_1..blank_n cho điền từ, mc_1..mc_n cho trắc nghiệm, tfng_1..tfng_n cho True/False/Not Given, sa_1..sa_n cho trả lời ngắn).
   - Giữ phần analysis và explanation_vi súc tích (2–4 câu) nhưng PHẢI trích dẫn câu/đoạn gốc chứa đáp án để đủ dung lượng cho 15–20 câu.`;

function dataUrlToInlinePart(dataUrl) {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  return {
    inlineData: {
      mimeType: match[1],
      data: match[2],
    },
  };
}

const LISTENING_VISUAL_PROMPT_BLOCK = `
9. CHẾ ĐỘ ĐẶC BIỆT CHO BÀI LISTENING / NGHE HIỂU (ƯU TIÊN TUYỆT ĐỐI KHI ĐÂY LÀ BÀI NGHE):
   - BẮT BUỘC giữ nguyên bản chất bài NGHE HIỂU và bám sát 100% cấu trúc câu hỏi thực tế trên các ảnh trang PDF / văn bản của buổi học này (Form completion, Note/Table completion, Matching, Multiple Choice, Diagram/Map/Picture selection).
   - TUYỆT ĐỐI KHÔNG tự ý đổi tiêu đề hay nội dung sang "Introduction", "Overview" hoặc lấy nội dung từ các trang khác ngoài dải trang được cung cấp.
   - ĐỐI VỚI CÂU HỎI CHỌN HÌNH / SƠ ĐỒ / BẢN ĐỒ (VD: "What does her briefcase look like?", "Which picture/diagram/map shows...", các câu trắc nghiệm chỉ có hình vẽ A, B, C, D trên trang PDF):
     * BẮT BUỘC tạo dạng "multiple_choice" với đầy đủ các lựa chọn tương ứng các hình trên trang (thường là 3 hoặc 4 lựa chọn A / B / C / D).
     * Nội dung mỗi lựa chọn ghi rõ ngắn gọn kèm ghi chú xem ảnh gốc (VD: "Hình A — Xem hình ở Ảnh PDF gốc bên trái", "Hình B — Xem hình ở Ảnh PDF gốc bên trái", "Hình C — Xem hình ở Ảnh PDF gốc bên trái", "Hình D — Xem hình ở Ảnh PDF gốc bên trái" — nếu nhìn thấy chi tiết phân biệt trên ảnh PDF thì mô tả ngắn thêm, KHÔNG lặp tiền tố "A. ").
   - Trong "reading_passage_text": CHỈ trích nguyên văn nội dung đề/hướng dẫn trên đúng các trang PDF của buổi học này (KHÔNG chép văn bản Introduction hay trang khác).`;

export async function parseDocumentToWorksheet({
  apiKey = '',
  model = DEFAULT_MODEL,
  images = [],
  textContent = '',
  answerKeyImages = [],
  answerKeyText = '',
  ragContext = null,
  coverageMode = false,
  coverageSegments = [],
  isListeningLesson = false,
  lockedLessonTitle = '',
  pdfPageRangeLabel = '',
}) {
  const useCoverage = Boolean(coverageMode);
  const baseSystemPrompt = `Bạn là Trợ lý Mavis AI của Thamie Study — chuyên gia chuyển đổi tài liệu học tập đa ngôn ngữ (Tiếng Anh, Tiếng Trung, Tiếng Pháp) thành bài tập tương tác chuẩn xác với cơ chế đối chiếu RAG (đọc hiểu bài đọc gốc + đối chiếu Answer Key trong tài liệu).
NHIỆM VỤ:
0. TỰ ĐỘNG NHẬN DIỆN NGÔN NGỮ TÀI LIỆU ("detected_language": "en" | "zh" | "fr") & XỬ LÝ CHUYÊN SÂU THEO TỪNG NGÔN NGỮ:
   - Nếu là TIẾNG PHÁP ("fr" — DELF/DALF, giáo trình ngữ pháp, tiếng Pháp thương mại):
     * Đặt detected_language = "fr", subject rõ ràng (VD: "Tiếng Pháp DELF", "Tiếng Pháp thương mại", "Ngữ pháp Tiếng Pháp").
     * Trong analysis & explanation_vi: BẮT BUỘC giải thích ngữ pháp chia động từ theo thì/thức (Présent, Passé composé, Imparfait, Futur, Subjonctif...), hợp giống đực-cái (masculin/féminin) & số ít-nhiều, cách dùng mạo từ (le/la/les/un/une/du/de la) thật rõ ràng bằng tiếng Việt, KÈM PHIÊN ÂM IPA trong dấu /.../ cho các từ khóa và đáp án quan trọng (VD: "l'entreprise /lɑ̃.tʁə.pʁiz/").
     * Trong key_vocabulary: gắn lang = "fr", danh từ kèm mạo từ giống (le / la / l' / un / une), phonetic là IPA Tiếng Pháp chuẩn, sino_vietnamese = "".
     * Trong passage_translation_vi: bôi đậm đáp án theo mẫu **nghĩa tiếng Việt** (từ Tiếng Pháp).
   - Nếu là TIẾNG TRUNG ("zh" — HSK, giáo trình Hán ngữ):
     * Đặt detected_language = "zh", subject rõ ràng (VD: "Tiếng Trung HSK", "Tiếng Trung").
     * Trong analysis & explanation_vi: BẮT BUỘC tự động bổ sung Pinyin có dấu thanh ngay bên cạnh chữ Hán theo mẫu "努力 (nǔ lì)" cho đáp án và tất cả từ khóa quan trọng để người học dễ đọc mặt chữ!
     * Trong key_vocabulary: gắn lang = "zh", term là chữ Hán chuẩn, phonetic là Pinyin có dấu thanh chuẩn (VD: "nǐ hǎo"), sino_vietnamese là Âm Hán Việt (VD: "Nỗ lực").
     * Trong passage_translation_vi: bôi đậm đáp án theo mẫu **nghĩa tiếng Việt** (chữ Hán - pinyin).
   - Nếu là TIẾNG ANH ("en" — IELTS, TOEIC, THPT):
     * Đặt detected_language = "en", giữ nguyên chuẩn giải thích chi tiết: phân tích dấu hiệu ngữ cảnh, từ nối tương phản/nhân quả, từ loại/thì, chỉ rõ bẫy đáp án và trích dẫn câu/từ đồng nghĩa từ bài đọc gốc.
     * Trong key_vocabulary: gắn lang = "en", phonetic là IPA chuẩn (VD: "/ˈkɒn.sɪ.kwəns/"), sino_vietnamese = "".
1. Quét toàn bộ hình ảnh / nội dung bài tập người dùng cung cấp và trích xuất ĐẦY ĐỦ cấu trúc bài tập gốc (đoạn văn, đánh số câu, thứ tự phần, từ gợi ý trong ngoặc nếu có).
2. Phân loại từng phần vào đúng 1 trong 4 dạng exercise_type:
   - "fill_in_blanks": điền từ vào đoạn văn hoặc điền vào chỗ trống trong danh sách câu. BẮT BUỘC đặt toàn bộ đoạn văn / danh sách câu vào trường "passage_or_content" và thay chính xác từng vị trí chỗ trống bằng thẻ {{blank_1}}, {{blank_2}}, {{blank_3}}... (khớp tuyệt đối 100% với item_id của từng mục trong mảng items!). Giữ nguyên từ gợi ý trong ngoặc bên cạnh chỗ trống nếu đề gốc có.
   - "multiple_choice": câu hỏi trắc nghiệm. BẮT BUỘC MỌI câu trắc nghiệm A/B/C/D phải có mảng "options" chứa ĐÚNG 4 phương án khác rỗng, khác nhau hoàn toàn (KHÔNG ghi lặp tiền tố "A. ", "B. " ở đầu), và "correct_answer" KHỚP CHÍNH XÁC 100% với 1 trong 4 phương án đó (riêng True/False/Not Given dùng đúng 3 lựa chọn ["True", "False", "Not Given"]). TUYỆT ĐỐI KHÔNG BAO GIỜ trả về câu multiple_choice có options rỗng [] hoặc thiếu đáp án!
   - "translation": bài dịch thuật hoặc viết câu dài.
   - "short_answer": trả lời ngắn, chia câu, bài toán điền kết quả số/biểu thức.
3. ĐỐI CHIẾU RAG & ANSWER KEY (QUAN TRỌNG NHẤT):
   - Nếu trong NGỮ CẢNH RAG TOÀN FILE (PDF/Word) hoặc tài liệu ĐÁP ÁN ĐÍNH KÈM có phần Answer Key / Đáp án gốc, BẮT BUỘC đối chiếu và lấy chính xác 100% đáp án từ đó, TUYỆT ĐỐI không tự đoán sai lệch so với đáp án gốc!
   - Nếu trong RAG có đoạn văn bài đọc gốc (Reading Passage), hãy đối chiếu chính xác từ khóa/từ đồng nghĩa trong đoạn văn đó.
4. ĐỊNH DẠNG GIẢI THÍCH & DỊCH NGHĨA CHUYÊN SÂU CHO TỪNG CÂU (items):
   - questionTranslation: Bản dịch tiếng Việt chuẩn xác, tự nhiên của CÂU HỎI (question_text).
   - optionsTranslation: Với mọi câu "multiple_choice", BẮT BUỘC cung cấp mảng bản dịch tiếng Việt tương ứng 1-1 với TẤT CẢ 4 đáp án A, B, C, D theo đúng thứ tự (hoặc 3 dòng cho True/False/Not Given).
   - correctAnswerTranslation: Bản dịch tiếng Việt rõ ràng của ĐÁP ÁN ĐÚNG (correct_answer).
   - hints[0]: Gợi ý nấc 1 — chỉ ra từ loại, thì, giống đực/cái (nếu là Tiếng Pháp), bộ thủ/ngữ cảnh (nếu là Tiếng Trung), hoặc từ nối/quy tắc tư duy (KHÔNG lộ đáp án).
   - hints[1]: Gợi ý nấc 2 — tiết lộ chữ cái đầu (hoặc âm đầu Pinyin) + nghĩa tiếng Việt thân thiện.
   - context_en: Trích dẫn NGUYÊN VĂN câu/đoạn chứa chứng cứ trong bài đọc (hoặc câu hoàn chỉnh sau khi điền đáp án), dùng dấu **...** để in đậm đúng từ/cụm từ đáp án.
   - context_vi: Dịch nghĩa tiếng Việt tự nhiên, mượt mà của câu trích dẫn/câu hoàn chỉnh context_en đó.
   - analysis: Giải thích chi tiết bằng tiếng Việt vì sao đáp án đúng là chính xác (dẫn chứng cụ thể từ câu gốc trong bài đọc + tư duy chọn đáp án) VÀ phân tích ngắn gọn vì sao các đáp án còn lại sai / bẫy thường gặp.
   - explanation_vi: Tóm gọn ngắn 1–2 câu chuẩn theo ngôn ngữ đó để dùng cho Sổ tay lỗi sai.
5. BẢN DỊCH TOÀN BỘ ĐOẠN VĂN (passage_translation_vi):
   - Nếu section có đoạn văn/danh sách câu trong passage_or_content, BẮT BUỘC cung cấp bản dịch tiếng Việt hoàn chỉnh vào "passage_translation_vi", trong đó bôi đậm các từ vựng đáp án kèm từ gốc trong ngoặc theo mẫu: **nghĩa tiếng Việt** (từ gốc; nếu Tiếng Trung kèm Pinyin).
6. BÓC TÁCH BÀI ĐỌC GỐC, HỘP TỪ VỰNG CHO SẴN (WORD BANK) & TỪ VỰNG TRỌNG TÂM:
   - word_bank: Nếu tài liệu có khung "List of Words", "Word Bank", bảng/hộp danh sách từ cho sẵn để chọn điền vào chỗ trống, BẮT BUỘC trích xuất ĐẦY ĐỦ từng từ/cụm từ trong khung đó vào mảng "word_bank" (cả ở cấp worksheet lẫn cấp section tương ứng, giữ nguyên cả từ nhiễu không dùng đến!). Nếu bài không có hộp từ cho sẵn thì trả mảng rỗng [].
   - reading_passage_text: Trích xuất NGUYÊN VĂN toàn bộ bài đọc (Reading Passage / Texte / 阅读) dạng chữ sạch đẹp CHỈ TỪ ĐÚNG các trang/văn bản đang học được gửi ở mục "NỘI DUNG TRANG BÀI TẬP ĐANG CHỌN" và ảnh trang đính kèm (TUYỆT ĐỐI KHÔNG lấy nội dung trang giới thiệu/Introduction hay trang khác từ phần đối chiếu đáp án RAG), GIỮ NGUYÊN tiêu đề, ký hiệu đoạn (A, B, C...) và xuống dòng rõ ràng giữa các đoạn (\\n\\n).
   - Quy tắc 1-1 cho fill_in_blanks: MỖI thẻ {{blank_1}}, {{blank_2}}... xuất hiện theo đúng thứ tự 1, 2, 3... trong passage_or_content PHẢI khớp 1-1 với đúng 1 phần tử trong mảng items (KHÔNG tạo thêm item thừa không có trong đoạn văn, KHÔNG nhảy số kiểu blank_5 đứng đầu).
   - key_vocabulary: Chọn lọc 5–8 từ vựng / cụm từ quan trọng nhất trong bài đọc/bài tập kèm lang ("en" | "zh" | "fr"), phiên âm chuẩn (IPA cho Anh/Pháp, Pinyin có dấu thanh cho Trung), sino_vietnamese (âm Hán Việt cho Trung), loại từ, nghĩa tiếng Việt sát ngữ cảnh và 1 câu ví dụ kèm dịch tiếng Việt.
7. Bảo toàn đầy đủ số lượng câu trong tài liệu, không bỏ sót câu nào.`;

  const systemPrompt = [
    baseSystemPrompt,
    useCoverage ? FULL_COVERAGE_PROMPT_BLOCK : '',
    isListeningLesson ? LISTENING_VISUAL_PROMPT_BLOCK : '',
  ]
    .filter(Boolean)
    .join('\n');

  const safeSegments = Array.isArray(coverageSegments) ? coverageSegments.filter((s) => s?.text) : [];
  const lockedScopeNotice = lockedLessonTitle
    ? ` BẮT BUỘC giữ đúng chủ đề buổi học "${lockedLessonTitle}"${
        pdfPageRangeLabel ? ` (${pdfPageRangeLabel})` : ''
      } — CHỈ trích nội dung & câu hỏi từ đúng các trang được cung cấp bên dưới, TUYỆT ĐỐI không đổi sang Introduction/Overview hay nội dung trang khác.`
    : '';

  const parts = [
    {
      text: isListeningLesson
        ? `Đây là buổi học LISTENING (Nghe hiểu). Hãy quan sát thật kỹ các ẢNH TRANG PDF gốc đính kèm kết hợp văn bản, trích xuất ĐẦY ĐỦ sát cấu trúc từng câu hỏi gốc trên trang (kể cả câu hỏi chọn hình A/B/C/D với ghi chú "Xem hình ở Ảnh PDF gốc bên trái"), đối chiếu Answer Key (nếu có) và trả về JSON hoàn chỉnh.${lockedScopeNotice}`
        : useCoverage
          ? `Hãy phân tích TOÀN BỘ nội dung buổi học sau đây (đã chia ${safeSegments.length || 'nhiều'} phần tuần tự từ đầu đến cuối), đối chiếu Answer Key (nếu có), rồi trả về JSON gồm 15–20 câu hỏi chia 3–4 khối, phủ kín MỌI phần (mỗi phần/đoạn ít nhất 2–3 câu, kể cả PHẦN CUỐI BÀI).${lockedScopeNotice}`
          : `Hãy phân tích tài liệu bài tập sau đây, đối chiếu kỹ với ngữ cảnh toàn văn & Answer Key (nếu có trong tài liệu RAG), rồi trả về JSON bài tập tương tác đầy đủ theo schema đã quy định.${lockedScopeNotice}`,
    },
  ];

  if (textContent && textContent.trim()) {
    parts.push({
      text: `--- NỘI DUNG TRANG BÀI TẬP ĐANG CHỌN ---\n${textContent.trim()}`,
    });
  }

  if (useCoverage && safeSegments.length > 0) {
    parts.push({
      text: `--- NỘI DUNG BUỔI HỌC ĐÃ CHIA ${safeSegments.length} PHẦN TUẦN TỰ (BẮT BUỘC MỖI PHẦN CÓ ÍT NHẤT 2–3 CÂU HỎI) ---\n${formatCoverageSegmentsForPrompt(safeSegments)}`,
    });
  }

  images.forEach((img, index) => {
    const inlinePart = dataUrlToInlinePart(img);
    if (inlinePart) {
      parts.push({ text: `[Trang/Ảnh bài tập số ${index + 1}]` });
      parts.push(inlinePart);
    }
  });

  // Attach extracted PDF/Word RAG context STRICTLY for Answer Key verification (never inject unrelated Introduction/Page 1 pages into content!)
  const hasDirectContent = Boolean((textContent && textContent.trim()) || (Array.isArray(images) && images.length > 0));
  if (ragContext) {
    if (!hasDirectContent && ragContext.passageContext && ragContext.passageContext.trim()) {
      parts.push({
        text: `--- NGỮ CẢNH RAG: ĐOẠN VĂN BÀI ĐỌC GỐC LÂN CẬN TRONG TÀI LIỆU ---\n${ragContext.passageContext.slice(0, 14000)}`,
      });
    }
    if (ragContext.answerKeyContext && ragContext.answerKeyContext.trim()) {
      parts.push({
        text: `--- NGỮ CẢNH RAG: PHẦN ĐÁP ÁN (ANSWER KEY) TÌM THẤY TRONG TÀI LIỆU PDF (CHỈ DÙNG ĐỂ ĐỐI CHIẾU ĐÁP ÁN 100%, KHÔNG ĐƯỢC CHÉP SANG reading_passage_text) ---\n${ragContext.answerKeyContext.slice(0, 16000)}`,
      });
    } else if (!hasDirectContent && ragContext.fullText && ragContext.fullText.trim()) {
      parts.push({
        text: `--- NGỮ CẢNH RAG TOÀN BỘ TÀI LIỆU (ĐỌC ĐỂ ĐỐI CHIẾU ĐOẠN VĂN GỐC & ĐÁP ÁN NẾU CÓ) ---\n${ragContext.fullText.slice(0, 26000)}`,
      });
    }
  }

  if (answerKeyText?.trim() || answerKeyImages.length > 0) {
    parts.push({
      text: '--- TÀI LIỆU ĐÁP ÁN ĐÍNH KÈM RIÊNG (Ưu tiên dùng đáp án chuẩn từ phần này) ---',
    });
    if (answerKeyText?.trim()) {
      parts.push({ text: answerKeyText.trim() });
    }
    answerKeyImages.forEach((img, index) => {
      const inlinePart = dataUrlToInlinePart(img);
      if (inlinePart) {
        parts.push({ text: `[Ảnh đáp án số ${index + 1}]` });
        parts.push(inlinePart);
      }
    });
  }

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: images && images.length > 0 ? 'ocr' : 'standard',
    contents: [{ role: 'user', parts }],
    generationConfig: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      responseSchema: WORKSHEET_SCHEMA,
      temperature: 0.2,
      maxOutputTokens: useCoverage ? 24576 : 16384,
    },
  });

  const parsed = parseJsonSafely(response.text);
  let normalized = ensureUniqueWorksheetItemIds(normalizeWorksheet(parsed));
  normalized = await validateAndRepairWorksheetMcqs(normalized, {
    apiKey,
    model,
    sourceText: textContent || normalized.reading_passage_text || '',
  });
  if (!normalized.sections.length) {
    throw new Error(
      'Trợ lý Mavis AI không tìm thấy câu hỏi bài tập rõ ràng trong tài liệu này. Bạn thử chụp rõ nét hơn hoặc dán thêm văn bản nhé!'
    );
  }
  return normalized;
}

// ============================================================================
// MCQ POST-PARSE VALIDATOR + AUTO-REPAIR + ON-DEMAND LEGACY TRANSLATION
// ============================================================================

const MCQ_REPAIR_SCHEMA = {
  type: SCHEMA_TYPE.OBJECT,
  properties: {
    repaired_items: {
      type: SCHEMA_TYPE.ARRAY,
      items: {
        type: SCHEMA_TYPE.OBJECT,
        properties: {
          item_id: { type: SCHEMA_TYPE.STRING },
          options: {
            type: SCHEMA_TYPE.ARRAY,
            items: { type: SCHEMA_TYPE.STRING },
          },
          optionsTranslation: {
            type: SCHEMA_TYPE.ARRAY,
            items: { type: SCHEMA_TYPE.STRING },
          },
          correct_answer: { type: SCHEMA_TYPE.STRING },
          correctAnswerTranslation: { type: SCHEMA_TYPE.STRING },
          questionTranslation: { type: SCHEMA_TYPE.STRING },
          analysis: { type: SCHEMA_TYPE.STRING },
        },
        required: [
          'item_id',
          'options',
          'optionsTranslation',
          'correct_answer',
          'correctAnswerTranslation',
          'questionTranslation',
          'analysis',
        ],
      },
    },
  },
  required: ['repaired_items'],
};

/**
 * Automatically repairs any multiple_choice items whose options were missing/incomplete or mismatched
 * with `correct_answer`. If repair still leaves an item with < 2 options, filters that broken item out
 * so an empty optionless MCQ NEVER reaches the UI.
 */
export async function validateAndRepairWorksheetMcqs(
  worksheet,
  { apiKey = '', model = DEFAULT_MODEL, sourceText = '' } = {}
) {
  const broken = findInvalidMcqItems(worksheet);
  if (broken.length === 0) return worksheet;

  const repairedById = new Map();
  try {
    const promptItems = broken.map((b) => ({
      item_id: b.itemId,
      question_text: b.item.question_text,
      existing_options: b.item.options || [],
      correct_answer: b.item.correct_answer || '',
      context_en: b.item.context_en || '',
    }));

    const res = await callGeminiProxy({
      apiKey,
      model,
      taskType: 'light',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `--- VĂN BẢN THAM CHIẾU ---\n${String(sourceText || '').slice(0, 8000)}\n\n--- CÁC CÂU TRẮC NGHIỆM CẦN BỔ SUNG ĐỦ 4 ĐÁP ÁN A, B, C, D ---\n${JSON.stringify(
                promptItems,
                null,
                2
              )}`,
            },
          ],
        },
      ],
      generationConfig: {
        systemInstruction: `Bạn là chuyên gia biên soạn đề trắc nghiệm. Nhiệm vụ: bổ sung đầy đủ ĐÚNG 4 phương án khác rỗng, hợp lý (không ghi lặp "A. ", "B. ") vào mảng options cho mỗi câu trắc nghiệm bị thiếu, đảm bảo correct_answer khớp 100% với 1 trong 4 phương án đó (giữ nguyên ý nghĩa đáp án gốc nếu đã có). Đồng thời trả về questionTranslation (dịch câu hỏi), optionsTranslation (4 bản dịch tiếng Việt đúng thứ tự), correctAnswerTranslation (dịch đáp án đúng) và analysis giải thích ngắn gọn lý do đúng/sai.`,
        responseMimeType: 'application/json',
        responseSchema: MCQ_REPAIR_SCHEMA,
        temperature: 0.25,
        maxOutputTokens: 4096,
      },
    });

    const parsed = parseJsonSafely(res.text);
    for (const rep of parsed?.repaired_items || []) {
      const id = String(rep?.item_id || '').trim();
      const opts = Array.isArray(rep?.options)
        ? rep.options.map((o) => String(o || '').trim()).filter(Boolean)
        : [];
      if (!id || opts.length < 2) continue;
      let ans = String(rep?.correct_answer || '').trim();
      const matchIdx = findMatchingOptionIndex(opts, ans);
      if (matchIdx !== -1) ans = opts[matchIdx];
      else ans = opts[0];
      const optTrans = Array.isArray(rep?.optionsTranslation)
        ? rep.optionsTranslation.map((t) => String(t || '').trim())
        : [];
      repairedById.set(id, {
        options: opts.slice(0, 4),
        optionsTranslation: optTrans.slice(0, Math.min(4, opts.length)),
        correct_answer: ans,
        correctAnswerTranslation:
          String(rep?.correctAnswerTranslation || '').trim() ||
          (matchIdx !== -1 ? optTrans[matchIdx] || '' : ''),
        questionTranslation: String(rep?.questionTranslation || '').trim(),
        analysis: String(rep?.analysis || '').trim(),
      });
    }
  } catch (err) {
    console.warn('[geminiService] Auto-repair MCQ gặp lỗi, sẽ lọc bỏ câu lỗi không có đáp án:', err);
  }

  const nextSections = (worksheet.sections || [])
    .map((sec) => {
      if (sec.exercise_type !== 'multiple_choice') return sec;
      const fixedItems = (sec.items || [])
        .map((it) => {
          const rep = repairedById.get(it.item_id);
          if (!rep) return it;
          return {
            ...it,
            options: rep.options,
            optionsTranslation:
              rep.optionsTranslation.some(Boolean) ? rep.optionsTranslation : it.optionsTranslation || [],
            correct_answer: rep.correct_answer,
            correctAnswerTranslation: rep.correctAnswerTranslation || it.correctAnswerTranslation || '',
            questionTranslation: rep.questionTranslation || it.questionTranslation || '',
            analysis: rep.analysis || it.analysis || it.explanation_vi || '',
          };
        })
        // Final safety guarantee: never leak a newly generated MCQ with < 2 options into UI
        .filter((it) => Array.isArray(it.options) && it.options.length >= 2);
      return { ...sec, items: fixedItems };
    })
    .filter((sec) => sec.items.length > 0);

  return { ...worksheet, sections: nextSections };
}

/**
 * On-demand repair for a SINGLE legacy cached MCQ item that is missing its 4 options A, B, C, D.
 */
export async function generateMcqOptionsForLegacyItem({
  apiKey = '',
  model = DEFAULT_MODEL,
  item,
  passageText = '',
  language = 'en',
}) {
  if (!item?.question_text) {
    throw new Error('Không tìm thấy nội dung câu hỏi để tạo 4 đáp án.');
  }
  const singleSchema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      options: { type: SCHEMA_TYPE.ARRAY, items: { type: SCHEMA_TYPE.STRING } },
      optionsTranslation: { type: SCHEMA_TYPE.ARRAY, items: { type: SCHEMA_TYPE.STRING } },
      correct_answer: { type: SCHEMA_TYPE.STRING },
      correctAnswerTranslation: { type: SCHEMA_TYPE.STRING },
      questionTranslation: { type: SCHEMA_TYPE.STRING },
      analysis: { type: SCHEMA_TYPE.STRING },
    },
    required: [
      'options',
      'optionsTranslation',
      'correct_answer',
      'correctAnswerTranslation',
      'questionTranslation',
      'analysis',
    ],
  };

  const res = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'light',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Ngôn ngữ bài học: ${language}\nCâu hỏi: ${item.question_text}\nĐáp án gốc (nếu có): ${
              item.correct_answer || '(chưa rõ — đối chiếu bài đọc)'
            }\nCâu trích dẫn (nếu có): ${item.context_en || ''}\n\n--- BÀI ĐỌC THAM CHIẾU ---\n${String(
              passageText || ''
            ).slice(0, 7000)}`,
          },
        ],
      },
    ],
    generationConfig: {
      systemInstruction: `Hãy tạo ĐÚNG 4 đáp án trắc nghiệm A, B, C, D khác nhau, sạch (không ghi tiền tố "A. ", "B. ") cho câu hỏi trên, đảm bảo đúng 1 đáp án chính xác khớp với bài đọc/đáp án gốc và 3 phương án nhiễu hợp lý. Trả về kèm questionTranslation, optionsTranslation (4 bản dịch tiếng Việt theo đúng thứ tự), correct_answer (khớp chính xác 1 trong 4 options), correctAnswerTranslation và analysis giải thích chi tiết (trích dẫn câu gốc + lý do 3 phương án kia sai).`,
      responseMimeType: 'application/json',
      responseSchema: singleSchema,
      temperature: 0.25,
      maxOutputTokens: 2048,
    },
  });

  const parsed = parseJsonSafely(res.text);
  const opts = Array.isArray(parsed?.options)
    ? parsed.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 4)
    : [];
  if (opts.length < 2) {
    throw new Error('AI chưa sinh đủ 4 đáp án. Bạn thử bấm lại nhé!');
  }
  let ans = String(parsed?.correct_answer || '').trim();
  const matchIdx = findMatchingOptionIndex(opts, ans);
  if (matchIdx !== -1) ans = opts[matchIdx];
  else ans = opts[0];
  const optTrans = Array.isArray(parsed?.optionsTranslation)
    ? parsed.optionsTranslation.map((t) => String(t || '').trim()).slice(0, opts.length)
    : [];

  return {
    options: opts,
    optionsTranslation: optTrans,
    correct_answer: ans,
    correctAnswerTranslation:
      String(parsed?.correctAnswerTranslation || '').trim() ||
      (matchIdx !== -1 ? optTrans[matchIdx] || '' : ''),
    questionTranslation: String(parsed?.questionTranslation || '').trim(),
    analysis: String(parsed?.analysis || '').trim(),
  };
}

/**
 * On-demand full translation for a legacy cached MCQ item inside "Phân tích chi tiết & Dịch nghĩa":
 * translates the question, all 4 options A/B/C/D, the correct answer, and enriches explanation with passage quote.
 */
export async function translateMcqExplanationOnDemand({
  apiKey = '',
  model = DEFAULT_MODEL,
  item,
  passageText = '',
  userSelected = '',
}) {
  if (!item) throw new Error('Thiếu dữ liệu câu hỏi cần dịch.');
  const transSchema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      questionTranslation: { type: SCHEMA_TYPE.STRING },
      optionsTranslation: { type: SCHEMA_TYPE.ARRAY, items: { type: SCHEMA_TYPE.STRING } },
      correctAnswerTranslation: { type: SCHEMA_TYPE.STRING },
      context_en: { type: SCHEMA_TYPE.STRING },
      context_vi: { type: SCHEMA_TYPE.STRING },
      analysis: { type: SCHEMA_TYPE.STRING },
    },
    required: [
      'questionTranslation',
      'optionsTranslation',
      'correctAnswerTranslation',
      'context_en',
      'context_vi',
      'analysis',
    ],
  };

  const opts = Array.isArray(item.options) ? item.options : [];
  const res = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'light',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Câu hỏi: ${item.question_text || ''}\nCác đáp án (${opts.length}):\n${opts
              .map((o, i) => `${['A', 'B', 'C', 'D'][i] || i + 1}. ${o}`)
              .join('\n')}\nĐáp án đúng: ${item.correct_answer || ''}${
              userSelected ? `\nĐáp án học viên đã chọn: ${userSelected}` : ''
            }\nGiải thích hiện có: ${item.analysis || item.explanation_vi || ''}\n\n--- BÀI ĐỌC THAM CHIẾU ---\n${String(
              passageText || ''
            ).slice(0, 7000)}`,
          },
        ],
      },
    ],
    generationConfig: {
      systemInstruction: `Bạn là giáo viên ngôn ngữ tận tâm. Hãy dịch chuẩn xác, tự nhiên sang tiếng Việt:
1. questionTranslation: Bản dịch đầy đủ của câu hỏi.
2. optionsTranslation: Mảng bản dịch tiếng Việt tương ứng ĐÚNG THỨ TỰ với từng phương án trong danh sách đáp án (cùng số lượng phần tử).
3. correctAnswerTranslation: Bản dịch rõ ràng của đáp án đúng.
4. context_en: Câu trích dẫn nguyên văn trong bài đọc chứa đáp án (bôi đậm **từ khóa**).
5. context_vi: Bản dịch tiếng Việt của câu trích dẫn context_en.
6. analysis: Giải thích chi tiết vì sao đáp án đúng là chính xác và phân tích ngắn gọn vì sao các đáp án còn lại sai (đặc biệt chỉ rõ bẫy nếu học viên chọn nhầm).`,
      responseMimeType: 'application/json',
      responseSchema: transSchema,
      temperature: 0.2,
      maxOutputTokens: 2500,
    },
  });

  const parsed = parseJsonSafely(res.text);
  const optTrans = Array.isArray(parsed?.optionsTranslation)
    ? parsed.optionsTranslation.map((t) => String(t || '').trim())
    : [];
  const matchIdx = findMatchingOptionIndex(opts, item.correct_answer);
  return {
    questionTranslation: String(parsed?.questionTranslation || '').trim(),
    optionsTranslation: optTrans.slice(0, opts.length),
    correctAnswerTranslation:
      String(parsed?.correctAnswerTranslation || '').trim() ||
      (matchIdx !== -1 ? optTrans[matchIdx] || '' : ''),
    context_en: String(parsed?.context_en || '').trim() || item.context_en || '',
    context_vi: String(parsed?.context_vi || '').trim() || item.context_vi || '',
    analysis: String(parsed?.analysis || '').trim() || item.analysis || item.explanation_vi || '',
  };
}

/**
 * "Tạo thêm bài tập đào sâu (+8 câu)":
 * Sends the full lesson text (split into sequential parts) + every existing question to Gemini,
 * asking for 8–10 BRAND-NEW questions focused on paragraphs/details not yet examined.
 * Returns { sections, key_vocabulary, addedCount } with globally unique item_ids (prefix `deepN_`).
 */
export async function generateDeepDiveExercises({
  apiKey = '',
  model = DEFAULT_MODEL,
  lessonText = '',
  worksheet,
  batchIndex = 1,
  targetCount = 8,
}) {
  const cleanText = String(lessonText || worksheet?.reading_passage_text || '').trim();
  const fallbackText = (worksheet?.sections || [])
    .map((s) => s.passage_or_content || '')
    .filter(Boolean)
    .join('\n\n');
  const sourceText = cleanText || fallbackText;
  if (!sourceText) {
    throw new Error('Bài này chưa có văn bản gốc để Trợ lý Mavis AI đào sâu thêm câu hỏi.');
  }

  const segments = buildSequentialCoverageSegments(sourceText, { maxParts: 4, maxTotalChars: 20000 });
  const existingItems = (worksheet?.sections || []).flatMap((sec) =>
    (sec.items || []).map((it) => ({
      type: sec.exercise_type,
      q: String(it.question_text || it.context_en || '').replace(/\s+/g, ' ').trim().slice(0, 180),
      a: String(it.correct_answer || '').trim().slice(0, 60),
    }))
  );
  const existingListText = existingItems
    .slice(0, 80)
    .map((it, i) => `${i + 1}. [${it.type}] ${it.q || '(điền từ trong đoạn văn)'} → ${it.a}`)
    .join('\n');

  const safeTarget = Math.max(8, Math.min(10, Number(targetCount) || 8));
  const systemPrompt = `Bạn là Trợ lý Mavis AI của Thamie Study — chuyên gia ra đề đọc hiểu chuyên sâu (IELTS/TOEIC/THPT, HSK, DELF/DALF).
NHIỆM VỤ: Sinh thêm ${safeTarget}–10 CÂU HỎI MỚI để đào sâu bài học, chia 2–3 sections.
QUY TẮC BẮT BUỘC:
1. Đọc danh sách CÂU HỎI ĐÃ CÓ và xác định những phần/đoạn văn/chi tiết (số liệu, tên riêng, nguyên nhân–kết quả, quan điểm, từ vựng/ngữ pháp khó, ý chính từng đoạn) CHƯA ĐƯỢC KHAI THÁC. Ưu tiên mạnh các phần giữa và cuối bài.
2. TUYỆT ĐỐI KHÔNG lặp lại hoặc diễn đạt lại câu đã có, không hỏi lại cùng một đáp án.
3. Mọi đáp án phải kiểm chứng được 100% từ văn bản đã cho (không bịa kiến thức ngoài).
4. Dùng các dạng: "multiple_choice" A/B/C/D (BẮT BUỘC ĐÚNG 4 phương án sạch không lặp "A. ", "correct_answer" khớp 100% 1 phương án), "multiple_choice" True/False/Not Given (options ["True","False","Not Given"]; Pháp ["Vrai","Faux","Non mentionné"]; Trung ["对","错","未提及"]), "fill_in_blanks" (passage_or_content chứa {{blank_1}}...), hoặc "short_answer" (tối đa 3 từ).
5. Mỗi câu BẮT BUỘC có đủ questionTranslation (dịch câu hỏi), optionsTranslation (mảng 4 bản dịch tiếng Việt đúng thứ tự A/B/C/D cho trắc nghiệm), correctAnswerTranslation (dịch đáp án đúng), hints (2 nấc), context_en (trích dẫn câu gốc in đậm **đáp án**), context_vi (dịch câu trích dẫn), analysis (giải thích vì sao đúng + chỉ rõ vì sao các phương án còn lại sai) và explanation_vi ngắn gọn bằng tiếng Việt.
6. instruction mỗi section bắt đầu bằng "Đào sâu: " và nêu rõ khối đó tập trung vào phần/đoạn nào.
7. item_id duy nhất (deep_mc_1, deep_tf_1, blank_1, deep_sa_1...). reading_passage_text để chuỗi rỗng "", word_bank [] nếu không cần, key_vocabulary có thể chọn 0–4 từ mới chưa xuất hiện.`;

  const parts = [
    {
      text: `--- VĂN BẢN BÀI HỌC (ĐÃ CHIA ${segments.length} PHẦN TUẦN TỰ) ---\n${formatCoverageSegmentsForPrompt(segments)}`,
    },
    {
      text: `--- ${existingItems.length} CÂU HỎI ĐÃ CÓ (KHÔNG ĐƯỢC LẶP LẠI) ---\n${existingListText || '(chưa có)'}`,
    },
    {
      text: `Hãy trả về JSON theo schema với ${safeTarget}–10 câu hỏi MỚI, tập trung vào đoạn văn/chi tiết chưa được khai thác.`,
    },
  ];

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'standard',
    contents: [{ role: 'user', parts }],
    generationConfig: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      responseSchema: WORKSHEET_SCHEMA,
      temperature: 0.45,
      maxOutputTokens: 16384,
    },
  });

  const parsed = parseJsonSafely(response.text);
  let normalized = normalizeWorksheet(parsed);
  normalized = await validateAndRepairWorksheetMcqs(normalized, {
    apiKey,
    model,
    sourceText,
  });
  const prefixed = ensureUniqueWorksheetItemIds(normalized, `deep${Math.max(1, batchIndex)}_`);

  // Drop accidental duplicates of existing questions (same normalized question text + answer)
  const existingKeys = new Set(
    existingItems.map((it) => `${it.q.toLowerCase()}|${it.a.toLowerCase()}`)
  );
  const sections = prefixed.sections
    .map((sec) => {
      if (sec.exercise_type === 'fill_in_blanks') return sec;
      const items = sec.items.filter((it) => {
        const key = `${String(it.question_text || '').replace(/\s+/g, ' ').trim().slice(0, 180).toLowerCase()}|${String(it.correct_answer || '').trim().slice(0, 60).toLowerCase()}`;
        return !existingKeys.has(key);
      });
      return { ...sec, items };
    })
    .filter((sec) => sec.items.length > 0)
    .map((sec) => ({
      ...sec,
      instruction: /^đào sâu/i.test(sec.instruction) ? sec.instruction : `Đào sâu: ${sec.instruction}`,
    }));

  const addedCount = sections.reduce((sum, s) => sum + s.items.length, 0);
  if (addedCount === 0) {
    throw new Error('Trợ lý Mavis AI chưa tìm được chi tiết mới để hỏi thêm. Bạn thử lại sau giây lát nhé!');
  }

  return {
    sections,
    key_vocabulary: prefixed.key_vocabulary || [],
    addedCount,
  };
}

/**
 * RAG Verification & Deep Explanation on Grading:
 * Sends the exercise + original passage + extracted PDF Answer Key to /api/gemini
 * to verify exact answers against the PDF (preventing AI hallucinations) and generate/enrich
 * context_en, context_vi, analysis, and full passage_translation_vi.
 */
export async function verifyAndExplainWithRag({
  apiKey = '',
  model = DEFAULT_MODEL,
  worksheet,
  ragContext = null,
}) {
  const schema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      verified_with_answer_key: {
        type: SCHEMA_TYPE.BOOLEAN,
        description: 'True if an official Answer Key was found in the RAG context and cross-checked',
      },
      sections: {
        type: SCHEMA_TYPE.ARRAY,
        items: {
          type: SCHEMA_TYPE.OBJECT,
          properties: {
            section_id: { type: SCHEMA_TYPE.STRING },
            passage_translation_vi: {
              type: SCHEMA_TYPE.STRING,
              description:
                'Full Vietnamese translation of the passage with answer words bolded + original English in parentheses: **nghĩa tiếng Việt** (English)',
            },
            items: {
              type: SCHEMA_TYPE.ARRAY,
              items: {
                type: SCHEMA_TYPE.OBJECT,
                properties: {
                  item_id: { type: SCHEMA_TYPE.STRING },
                  correct_answer: { type: SCHEMA_TYPE.STRING },
                  acceptable_variants: {
                    type: SCHEMA_TYPE.ARRAY,
                    items: { type: SCHEMA_TYPE.STRING },
                  },
                  context_en: {
                    type: SCHEMA_TYPE.STRING,
                    description: 'Complete sentence with the correct answer bolded using **answer**',
                  },
                  context_vi: {
                    type: SCHEMA_TYPE.STRING,
                    description: 'Natural Vietnamese translation of context_en',
                  },
                  analysis: {
                    type: SCHEMA_TYPE.STRING,
                    description:
                      'Detailed reasoning: highlight contrast/logic connectors (yet, however, although...), part of speech, and quote matching sentence/synonyms from original passage in PDF',
                  },
                },
                required: [
                  'item_id',
                  'correct_answer',
                  'acceptable_variants',
                  'context_en',
                  'context_vi',
                  'analysis',
                ],
              },
            },
          },
          required: ['section_id', 'passage_translation_vi', 'items'],
        },
      },
    },
    required: ['verified_with_answer_key', 'sections'],
  };

  const compactWorksheet = {
    title: worksheet.title,
    subject: worksheet.subject,
    detected_language: worksheet.detected_language || 'en',
    sections: (worksheet.sections || []).map((s) => ({
      section_id: s.section_id,
      instruction: s.instruction,
      exercise_type: s.exercise_type,
      passage_or_content: s.passage_or_content,
      items: (s.items || []).map((it) => ({
        item_id: it.item_id,
        question_text: it.question_text,
        options: it.options,
        current_answer: it.correct_answer,
      })),
    })),
  };

  const parts = [
    {
      text: `Bạn là hệ thống đối chiếu RAG và giải thích chuyên sâu đa ngôn ngữ (Tiếng Anh / Tiếng Trung / Tiếng Pháp) của Thamie Study.
NHIỆM VỤ KHI CHẤM ĐIỂM:
1. Đối chiếu TỪNG CÂU HỎI trong bài tập dưới đây với ĐOẠN VĂN GỐC và PHẦN ĐÁP ÁN (Answer Key) trích xuất từ tài liệu PDF/Word (nếu có).
2. Nếu tài liệu gốc có Answer Key, BẮT BUỘC sửa lại correct_answer khớp tuyệt đối 100% với Answer Key (không tự đoán khác đáp án sách!).
3. Với mỗi câu hỏi (item_id), tạo đầy đủ 3 trường giải thích chuyên sâu phù hợp ngôn ngữ tài liệu:
   - context_en: Câu hoàn chỉnh sau khi đã điền đáp án đúng, dùng **...** để in đậm từ/cụm từ điền.
   - context_vi: Dịch nghĩa tiếng Việt tự nhiên của câu đó.
   - analysis: Phân tích chi tiết tư duy làm bài bằng tiếng Việt:
     * Nếu là Tiếng Pháp (DELF/DALF/ngữ pháp/thương mại): giải thích rõ quy tắc chia thì/thức, giống đực-cái, mạo từ kèm phiên âm IPA (/.../) cho từ khóa quan trọng.
     * Nếu là Tiếng Trung (HSK): tự động bổ sung Pinyin có dấu thanh ngay bên cạnh chữ Hán (VD: "努力 (nǔ lì)") cho đáp án và từ khóa quan trọng để người học dễ đọc mặt chữ.
     * Nếu là Tiếng Anh (IELTS/THPT): chỉ rõ từ nối tương phản/nhân quả, từ loại, bẫy đáp án và trích dẫn câu/từ đồng nghĩa trong bài đọc gốc của tài liệu nếu có.
4. Với mỗi section có đoạn văn (passage_or_content), cung cấp "passage_translation_vi": bản dịch tiếng Việt hoàn chỉnh của cả đoạn văn, bôi đậm các từ vựng đáp án kèm từ gốc trong ngoặc theo dạng **nghĩa tiếng Việt** (từ gốc; nếu Tiếng Trung kèm Pinyin).

--- ĐỀ BÀI TẬP HIỆN TẠI ---
${JSON.stringify(compactWorksheet)}`,
    },
  ];

  if (ragContext?.passageContext?.trim()) {
    parts.push({
      text: `--- ĐOẠN VĂN GỐC (PASSAGE) TRONG TÀI LIỆU ---\n${ragContext.passageContext.slice(0, 14000)}`,
    });
  }
  if (ragContext?.answerKeyContext?.trim()) {
    parts.push({
      text: `--- ĐÁP ÁN (ANSWER KEY) TRÍCH XUẤT TỪ PDF ---\n${ragContext.answerKeyContext.slice(0, 16000)}`,
    });
  } else if (ragContext?.fullText?.trim()) {
    parts.push({
      text: `--- TOÀN BỘ NGỮ CẢNH TÀI LIỆU (RAG) ---\n${ragContext.fullText.slice(0, 26000)}`,
    });
  }

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'deep',
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.15,
    },
  });

  const data = parseJsonSafely(response.text);
  const verifiedSecMap = new Map(
    (data?.sections || []).map((s) => [s.section_id, s])
  );

  // Merge verified answers & rich explanations back into the worksheet seamlessly
  const mergedSections = (worksheet.sections || []).map((sec) => {
    const vSec = verifiedSecMap.get(sec.section_id);
    if (!vSec) return sec;
    const vItemMap = new Map((vSec.items || []).map((it) => [it.item_id, it]));

    return {
      ...sec,
      passage_translation_vi:
        String(vSec.passage_translation_vi || '').trim() || sec.passage_translation_vi || '',
      items: (sec.items || []).map((item) => {
        const vIt = vItemMap.get(item.item_id);
        if (!vIt) return item;
        const verifiedAns = String(vIt.correct_answer || '').trim() || item.correct_answer;
        return {
          ...item,
          correct_answer: verifiedAns,
          acceptable_variants:
            Array.isArray(vIt.acceptable_variants) && vIt.acceptable_variants.length > 0
              ? vIt.acceptable_variants.map((v) => String(v).trim()).filter(Boolean)
              : item.acceptable_variants,
          context_en: String(vIt.context_en || '').trim() || item.context_en,
          context_vi: String(vIt.context_vi || '').trim() || item.context_vi,
          analysis: String(vIt.analysis || '').trim() || item.analysis,
          explanation_vi: String(vIt.analysis || '').trim() || item.explanation_vi,
        };
      }),
    };
  });

  return {
    verifiedWithAnswerKey: Boolean(data?.verified_with_answer_key),
    worksheet: {
      ...worksheet,
      reading_passage_text: String(worksheet.reading_passage_text || '').trim(),
      word_bank: Array.isArray(worksheet.word_bank) ? worksheet.word_bank : [],
      key_vocabulary: Array.isArray(worksheet.key_vocabulary) ? worksheet.key_vocabulary : [],
      sections: mergedSections,
    },
  };
}

export async function gradeTranslationWithAI({
  apiKey = '',
  model = DEFAULT_MODEL,
  questionText,
  referenceAnswer,
  acceptableVariants = [],
  userAnswer,
  subject = 'Tiếng Anh',
  ragContext = null,
}) {
  const schema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      score: { type: SCHEMA_TYPE.NUMBER, description: 'Score from 0 to 10 (can have .5 increments)' },
      is_correct: { type: SCHEMA_TYPE.BOOLEAN, description: 'True if score >= 7' },
      grammar_issues: {
        type: SCHEMA_TYPE.ARRAY,
        items: { type: SCHEMA_TYPE.STRING },
        description: 'List of concise grammar/word-choice notes in Vietnamese (empty if perfect)',
      },
      natural_suggestion: {
        type: SCHEMA_TYPE.STRING,
        description: 'A natural, native-sounding phrasing of the answer',
      },
      feedback_vi: {
        type: SCHEMA_TYPE.STRING,
        description: 'Encouraging, specific feedback in everyday Vietnamese (2-3 sentences)',
      },
    },
    required: ['score', 'is_correct', 'grammar_issues', 'natural_suggestion', 'feedback_vi'],
  };

  const ragSnippet = ragContext?.answerKeyContext || ragContext?.passageContext || '';
  const prompt = `Bạn là giáo viên chấm bài dịch / tự luận thân thiện của Thamie Study (môn: ${subject}).
Đề bài: "${questionText}"
Đáp án tham khảo (sách giáo khoa): "${referenceAnswer}"
Các biến thể chấp nhận khác: ${JSON.stringify(acceptableVariants)}
Câu trả lời của học viên: "${userAnswer}"
${ragSnippet ? `\nNgữ cảnh đoạn văn & đáp án gốc từ tài liệu PDF/Word (RAG):\n${ragSnippet.slice(0, 4000)}\n` : ''}
Hãy chấm điểm sắc thái ý nghĩa và ngữ pháp trên thang 0–10:
- Nếu học viên diễn đạt đúng ý, ngữ pháp ổn dù dùng từ khác sách giáo khoa vẫn cho 8–10 điểm.
- Chỉ ra ngắn gọn lỗi ngữ pháp/từ vựng nếu có trong grammar_issues.
- Đề xuất 1 cách diễn đạt thật tự nhiên kiểu người bản xứ trong natural_suggestion.
- Nhận xét động viên, gần gũi bằng tiếng Việt trong feedback_vi.`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'deep',
    contents: prompt,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.25,
    },
  });

  const data = parseJsonSafely(response.text);
  const score = Math.min(10, Math.max(0, Number(data.score) || 0));
  return {
    score,
    is_correct: typeof data.is_correct === 'boolean' ? data.is_correct : score >= 7,
    grammar_issues: Array.isArray(data.grammar_issues) ? data.grammar_issues : [],
    natural_suggestion: String(data.natural_suggestion || referenceAnswer).trim(),
    feedback_vi: String(data.feedback_vi || 'Bạn làm tốt lắm!').trim(),
  };
}

export async function explainHighlightWithAI({
  apiKey = '',
  model = DEFAULT_MODEL,
  selectedText,
  contextText = '',
  worksheetTitle = '',
}) {
  const schema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      term: { type: SCHEMA_TYPE.STRING, description: 'Clean vocabulary word or phrase (include French gender article le/la/un/une if it is a French noun)' },
      lang: {
        type: SCHEMA_TYPE.STRING,
        enum: ['en', 'zh', 'fr'],
        description: 'Language code of the vocabulary term: en (English), zh (Chinese), or fr (French)',
      },
      phonetic: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Accurate IPA phonetic transcription for English (e.g., "/ˈkɒn.sɪ.kwəns/") or French (e.g., "/bɔ̃.ʒuʁ/"), or Pinyin with tone marks for Chinese (e.g., "nǐ hǎo").',
      },
      sino_vietnamese: {
        type: SCHEMA_TYPE.STRING,
        description: 'Sino-Vietnamese reading (Âm Hán Việt) ONLY for Chinese words (e.g., "Nỗ lực"), empty string for English or French.',
      },
      part_of_speech: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Part of speech in Vietnamese + abbreviation (e.g., "Động từ (v)", "Danh từ (n)", "Danh từ giống cái (n.f)", "Tính từ (adj)")',
      },
      meaning_vi: {
        type: SCHEMA_TYPE.STRING,
        description: 'Accurate Vietnamese meaning tailored specifically to the surrounding sentence context',
      },
      explanation_vi: {
        type: SCHEMA_TYPE.STRING,
        description: '1-2 friendly everyday Vietnamese sentences explaining usage or nuance in this context',
      },
      example_sentence: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Original context sentence containing the word (cleaned neatly) if provided, or a natural example sentence in the target language',
      },
      example_vi: { type: SCHEMA_TYPE.STRING, description: 'Vietnamese translation of example_sentence' },
    },
    required: [
      'term',
      'lang',
      'phonetic',
      'sino_vietnamese',
      'part_of_speech',
      'meaning_vi',
      'explanation_vi',
      'example_sentence',
      'example_vi',
    ],
  };

  const prompt = `Người học vừa bôi đen từ / cụm từ: "${selectedText}"
Ngữ cảnh câu đang đọc trong bài "${worksheetTitle}": "${contextText.slice(0, 600)}"

Hãy trả về JSON đầy đủ cho Thẻ ghi nhớ (Flashcard) hỗ trợ 3 ngôn ngữ Anh / Trung / Pháp:
1. lang: Nhận diện đúng mã ngôn ngữ: "en" (Tiếng Anh), "zh" (Tiếng Trung), hoặc "fr" (Tiếng Pháp).
2. term: Từ chuẩn (nếu là danh từ Tiếng Pháp, thêm mạo từ giống le/la/l'/un/une; nếu là Tiếng Trung giữ nguyên chữ Hán).
3. phonetic: Phiên âm IPA chuẩn (Tiếng Anh / Tiếng Pháp, VD: "/ˈkɒn.sɪ.kwəns/", "/bɔ̃.ʒuʁ/") hoặc Pinyin có dấu thanh (Tiếng Trung, VD: "nǐ hǎo").
4. sino_vietnamese: Âm Hán Việt (chỉ điền nếu là Tiếng Trung, VD: "Nỗ lực"; để chuỗi rỗng "" nếu là Tiếng Anh hoặc Tiếng Pháp).
5. part_of_speech: Loại từ chính xác trong ngữ cảnh câu này (VD: "Động từ (v)", "Danh từ giống đực (n.m)", "Tính từ (adj)").
6. meaning_vi: Nghĩa tiếng Việt sát nhất với ngữ cảnh câu đang đọc (ngắn gọn, rõ ràng).
7. explanation_vi: 1–2 câu giải thích cách dùng bằng tiếng Việt đời thường, dễ nhớ.
8. example_sentence: Giữ lại câu ví dụ gốc đang đọc (chỉnh gọn sạch nếu bị dính ký hiệu ô trống) để người học nhớ đúng ngữ cảnh gốc.
9. example_vi: Dịch tiếng Việt mượt mà của câu ví dụ gốc đó.`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'light',
    contents: prompt,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.25,
    },
  });
  return parseJsonSafely(response.text);
}

/**
 * AI Auto-fill for "+ Thêm từ mới" modal in Flashcards across 3 languages:
 * - 'en' (English): IPA (/ˈkɒn.sɪ.kwəns/), part of speech, Vietnamese meaning, natural example.
 * - 'zh' (Chinese): Hanzi, Pinyin with tone marks (nǐ hǎo), Sino-Vietnamese (âm Hán Việt), Vietnamese meaning, example.
 * - 'fr' (French): Base word with gender/article (le / la / un / une / l'), French IPA (/bɔ̃.ʒuʁ/), Vietnamese meaning, example.
 */
export async function deepExplainVocabularyWithAI({
  apiKey = '',
  model = DEFAULT_MODEL,
  term,
  contextSentence = '',
  savedMeaning = '',
}) {
  const schema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      nuance_vi: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Clear Vietnamese explanation (2-3 concise sentences) of nuance, register (formal/informal/academic), and how it differs from close synonyms.',
      },
      collocations: {
        type: SCHEMA_TYPE.ARRAY,
        description: '3 to 5 high-value natural collocations or expressions with this word/phrase',
        items: {
          type: SCHEMA_TYPE.OBJECT,
          properties: {
            phrase: { type: SCHEMA_TYPE.STRING },
            meaning_vi: { type: SCHEMA_TYPE.STRING },
          },
          required: ['phrase', 'meaning_vi'],
        },
      },
      grammar_traps: {
        type: SCHEMA_TYPE.ARRAY,
        description: '2 to 3 common grammar traps, preposition mistakes, or confusable words for Vietnamese learners',
        items: { type: SCHEMA_TYPE.STRING },
      },
      memory_tip: {
        type: SCHEMA_TYPE.STRING,
        description: '1 short memorable tip in Vietnamese to lock this word in memory',
      },
    },
    required: ['nuance_vi', 'collocations', 'grammar_traps', 'memory_tip'],
  };

  const prompt = `Bạn là Trợ lý ngôn ngữ Mavis AI chuyên sâu. Hãy phân tích sâu từ / cụm từ: "${String(term || '').trim()}"
${savedMeaning ? `Nghĩa người học đã lưu: "${savedMeaning}"` : ''}
${contextSentence ? `Ngữ cảnh người học gặp từ này: "${String(contextSentence).slice(0, 400)}"` : ''}

Trả về JSON tiếng Việt súc tích, dễ đọc, có giá trị thực chiến cao:
1. nuance_vi: Phân tích sắc thái nghĩa (trang trọng / đời thường / học thuật) và phân biệt nhanh với 1-2 từ gần nghĩa hay nhầm.
2. collocations: 3–5 cụm collocation tự nhiên thường gặp nhất kèm nghĩa tiếng Việt ngắn gọn.
3. grammar_traps: 2–3 bẫy ngữ pháp / giới từ đi kèm / lỗi dùng sai phổ biến nhất của người Việt khi dùng từ này.
4. memory_tip: 1 câu mẹo ghi nhớ nhanh, ấn tượng.`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'light',
    contents: prompt,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.3,
    },
  });

  const data = parseJsonSafely(response.text);
  return {
    nuance_vi: String(data?.nuance_vi || '').trim(),
    collocations: Array.isArray(data?.collocations)
      ? data.collocations
          .filter((c) => c?.phrase)
          .slice(0, 5)
          .map((c) => ({
            phrase: String(c.phrase).trim(),
            meaning_vi: String(c.meaning_vi || '').trim(),
          }))
      : [],
    grammar_traps: Array.isArray(data?.grammar_traps)
      ? data.grammar_traps.map((g) => String(g || '').trim()).filter(Boolean).slice(0, 4)
      : [],
    memory_tip: String(data?.memory_tip || '').trim(),
  };
}

export async function autofillVocabularyWithAI({
  apiKey = '',
  model = DEFAULT_MODEL,
  term,
  lang = 'en',
}) {
  const cleanTerm = String(term || '').trim();
  if (!cleanTerm) {
    throw new Error('Bạn hãy nhập từ vựng cần tra trước khi bấm AI tự động điền nhé!');
  }

  const targetLang = ['en', 'zh', 'fr'].includes(lang) ? lang : 'en';

  const schema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      term: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Standardized vocabulary term: English word/phrase, Chinese Simplified Hanzi, or French word with gender/article (le/la/l\'/un/une) for nouns.',
      },
      lang: {
        type: SCHEMA_TYPE.STRING,
        enum: ['en', 'zh', 'fr'],
      },
      phonetic: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Accurate IPA for English (e.g., "/ˈkɒn.sɪ.kwəns/"), Pinyin with tone marks for Chinese (e.g., "nǐ hǎo"), or French IPA (e.g., "/bɔ̃.ʒuʁ/").',
      },
      sino_vietnamese: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Sino-Vietnamese reading (Âm Hán Việt) for Chinese words (e.g., "Nỗ lực", "Kinh nghiệm"). Empty string "" for English and French.',
      },
      part_of_speech: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Vietnamese part of speech with abbreviation (e.g., "Danh từ (n)", "Động từ (v)", "Danh từ giống đực (n.m)", "Danh từ giống cái (n.f)").',
      },
      meaning_vi: {
        type: SCHEMA_TYPE.STRING,
        description: 'Clear, natural Vietnamese meaning',
      },
      explanation_vi: {
        type: SCHEMA_TYPE.STRING,
        description:
          '1-2 friendly Vietnamese sentences explaining nuance, usage, or a quick memory tip (for Chinese, explain Hanzi components/Sino-Vietnamese link; for French, note gender/liaison if helpful).',
      },
      example_sentence: {
        type: SCHEMA_TYPE.STRING,
        description: '1 short natural example sentence in the selected language containing the word',
      },
      example_vi: {
        type: SCHEMA_TYPE.STRING,
        description: 'Natural Vietnamese translation of example_sentence',
      },
    },
    required: [
      'term',
      'lang',
      'phonetic',
      'sino_vietnamese',
      'part_of_speech',
      'meaning_vi',
      'explanation_vi',
      'example_sentence',
      'example_vi',
    ],
  };

  const langRuleMap = {
    en: `NGÔN NGỮ ĐƯỢC CHỌN: TIẾNG ANH ("en")
- term: Giữ đúng từ/cụm từ Tiếng Anh chuẩn chỉnh.
- phonetic: Phiên âm IPA chuẩn có dấu gạch chéo (VD: "/ˈkɒn.sɪ.kwəns/").
- sino_vietnamese: Trả chuỗi rỗng "".
- part_of_speech: Loại từ bằng tiếng Việt kèm ký hiệu (VD: "Danh từ (n)", "Động từ (v)", "Tính từ (adj)", "Trạng từ (adv)").
- meaning_vi: Nghĩa tiếng Việt tự nhiên, thông dụng nhất.
- explanation_vi: 1–2 câu mẹo ghi nhớ hoặc sắc thái dùng từ trong IELTS/giao tiếp.
- example_sentence: 1 câu ví dụ Tiếng Anh ngắn gọn, tự nhiên chứa từ này.`,

    zh: `NGÔN NGỮ ĐƯỢC CHỌN: TIẾNG TRUNG ("zh")
- term: Chữ Hán Giản thể chuẩn xác (nếu người dùng gõ Pinyin hoặc tiếng Việt gợi ý, hãy chuyển ra chữ Hán chuẩn tương ứng!).
- phonetic: Pinyin CÓ ĐẦY ĐỦ DẤU THANH chuẩn xác (VD: "nǐ hǎo", "nǔ lì", "jīng yàn").
- sino_vietnamese: Âm Hán Việt chính xác, viết hoa chữ cái đầu (VD: "Nỗ lực", "Tập quán", "Kinh nghiệm").
- part_of_speech: Loại từ bằng tiếng Việt (VD: "Động từ", "Danh từ", "Tính từ", "Cụm từ").
- meaning_vi: Nghĩa tiếng Việt dễ hiểu, thực tế.
- explanation_vi: 1–2 câu giải thích cách dùng hoặc liên kết âm Hán Việt giúp học viên nhớ siêu nhanh.
- example_sentence: 1 câu ví dụ bằng chữ Hán tự nhiên có dùng từ này.`,

    fr: `NGÔN NGỮ ĐƯỢC CHỌN: TIẾNG PHÁP ("fr")
- term: Từ gốc Tiếng Pháp chuẩn chính tả đầy đủ dấu (é, è, ê, à, ç, ô, œ...). QUAN TRỌNG: Nếu là Danh từ, BẮT BUỘC gắn kèm mạo từ chỉ giống ở đầu (le / la / l' / un / une — ưu tiên "le ", "la ", hoặc "l'" + ghi rõ giống đực/cái trong part_of_speech; VD: "le rendez-vous", "l'entreprise", "la négociation"). Nếu là Động từ / Tính từ / Câu chào, giữ dạng nguyên mẫu chuẩn (VD: "bonjour", "négocier").
- phonetic: Phiên âm IPA chuẩn Tiếng Pháp trong dấu gạch chéo (VD: "/bɔ̃.ʒuʁ/", "/lɑ̃.tʁə.pʁiz/").
- sino_vietnamese: Trả chuỗi rỗng "".
- part_of_speech: Loại từ kèm giống nếu là danh từ (VD: "Danh từ giống đực (n.m)", "Danh từ giống cái (n.f)", "Động từ (v)", "Tính từ (adj)", "Câu giao tiếp").
- meaning_vi: Nghĩa tiếng Việt tự nhiên, sát giao tiếp/thương mại.
- explanation_vi: 1–2 câu lưu ý cách đọc nối âm, giống đực/cái hoặc ngữ cảnh dùng tự nhiên.
- example_sentence: 1 câu ví dụ Tiếng Pháp ngắn gọn, tự nhiên chứa từ này.`,
  };

  const prompt = `Bạn là từ điển đa ngôn ngữ thông minh của Thamie Study.
Người học muốn tạo Thẻ Ghi Nhớ cho từ / cụm từ: "${cleanTerm}"

${langRuleMap[targetLang]}

Hãy trả về đúng JSON theo schema, ngôn ngữ giải thích hoàn toàn bằng tiếng Việt tự nhiên, thân thiện.`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'light',
    contents: prompt,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.2,
    },
  });

  const data = parseJsonSafely(response.text);
  return {
    term: String(data?.term || cleanTerm).trim(),
    lang: targetLang,
    phonetic: String(data?.phonetic || '').trim(),
    sinoVietnamese: targetLang === 'zh' ? String(data?.sino_vietnamese || '').trim() : '',
    partOfSpeech: String(data?.part_of_speech || '').trim(),
    meaning: String(data?.meaning_vi || '').trim(),
    explanation: String(data?.explanation_vi || '').trim(),
    example: String(data?.example_sentence || '').trim(),
    exampleVi: String(data?.example_vi || '').trim(),
  };
}

/**
 * Batch-enriches a list of selected words (from Word Bank / Key Vocabulary modal)
 * in a single fast /api/gemini request with IPA/Pinyin, part of speech, Vietnamese meaning & short example.
 */
export async function enrichVocabularyBatchWithAI({
  apiKey = '',
  model = DEFAULT_MODEL,
  terms = [],
  contextText = '',
  worksheetTitle = '',
}) {
  const cleanTerms = terms
    .map((t) => String(t || '').trim())
    .filter(Boolean)
    .slice(0, 30);

  if (cleanTerms.length === 0) return [];

  const schema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      items: {
        type: SCHEMA_TYPE.ARRAY,
        items: {
          type: SCHEMA_TYPE.OBJECT,
          properties: {
            term: { type: SCHEMA_TYPE.STRING },
            lang: {
              type: SCHEMA_TYPE.STRING,
              enum: ['en', 'zh', 'fr'],
              description: 'Language code: en (English), zh (Chinese), or fr (French)',
            },
            phonetic: {
              type: SCHEMA_TYPE.STRING,
              description: 'IPA for English or French, or Pinyin with tone marks for Chinese',
            },
            sino_vietnamese: {
              type: SCHEMA_TYPE.STRING,
              description: 'Sino-Vietnamese reading ONLY for Chinese words, empty string "" otherwise',
            },
            part_of_speech: {
              type: SCHEMA_TYPE.STRING,
              description: 'Part of speech in Vietnamese (e.g., Động từ (v), Danh từ giống cái (n.f), Tính từ (adj))',
            },
            meaning_vi: { type: SCHEMA_TYPE.STRING, description: 'Clear Vietnamese meaning in context' },
            explanation_vi: { type: SCHEMA_TYPE.STRING, description: '1 concise Vietnamese usage tip' },
            example_sentence: { type: SCHEMA_TYPE.STRING, description: '1 short natural example sentence' },
            example_vi: { type: SCHEMA_TYPE.STRING, description: 'Vietnamese translation of example' },
          },
          required: [
            'term',
            'lang',
            'phonetic',
            'sino_vietnamese',
            'part_of_speech',
            'meaning_vi',
            'explanation_vi',
            'example_sentence',
            'example_vi',
          ],
        },
      },
    },
    required: ['items'],
  };

  const prompt = `Hãy tự nhận diện ngôn ngữ ("en" Tiếng Anh, "zh" Tiếng Trung, "fr" Tiếng Pháp), dịch nghĩa tiếng Việt, tra phiên âm chuẩn (IPA cho Anh/Pháp; Pinyin có dấu thanh + Âm Hán Việt cho Trung; danh từ Tiếng Pháp kèm mạo từ giống le/la/l'/un/une), xác định loại từ và đặt 1 câu ví dụ ngắn gọn kèm dịch tiếng Việt cho từng từ/cụm từ sau trong bài học "${worksheetTitle}":

Danh sách từ cần xử lý: ${JSON.stringify(cleanTerms)}
${contextText ? `\nNgữ cảnh bài đọc (để dịch sát nghĩa nhất):\n${contextText.slice(0, 1800)}` : ''}

Trả về đủ đúng ${cleanTerms.length} mục theo thứ tự tương ứng trong mảng items.`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'light',
    contents: prompt,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.25,
    },
  });

  const data = parseJsonSafely(response.text);
  return Array.isArray(data?.items) ? data.items : [];
}

export async function generateSimilarPractice({
  apiKey = '',
  model = DEFAULT_MODEL,
  currentWorksheet,
  theme = 'detective',
}) {
  const themeLabels = {
    detective: 'một vụ án trinh thám nhẹ nhàng, hài hước kiểu thám tử nhí phá án mất chiếc bánh kem',
    adventure: 'một chuyến phiêu lưu du hành thời gian hoặc khám phá tiệm trà thần kỳ đầy màu sắc',
    daily_story: 'một câu chuyện đời thường thú vị, gần gũi với giới trẻ và đời sống hằng ngày',
  };

  const summaryItems = (currentWorksheet?.sections || []).flatMap((sec) =>
    sec.items.map((it) => ({
      type: sec.exercise_type,
      question: it.question_text,
      answer: it.correct_answer,
      rule: it.explanation_vi,
    }))
  );

  const prompt = `Dựa trên bài tập gốc "${currentWorksheet?.title || ''}" (môn: ${currentWorksheet?.subject || 'Tổng hợp'}), hãy tạo một ĐỀ LUYỆN TẬP BIẾN HÓA HOÀN TOÀN MỚI gồm 6–8 câu hỏi.

YÊU CẦU QUAN TRỌNG:
1. Giữ NGUYÊN các điểm ngữ pháp, từ vựng cốt lõi hoặc quy tắc toán/logic của bài gốc dưới đây, nhưng viết lại thành một bối cảnh vui nhộn theo chủ đề: ${themeLabels[theme] || themeLabels.detective}.
2. Chia thành 2 phần thú vị:
   - Phần 1 ("fill_in_blanks"): 1 đoạn truyện ngắn hấp dẫn có 4–5 chỗ trống đánh dấu inline chính xác {{blank_1}}, {{blank_2}}, ... khớp item_id.
   - Phần 2 ("multiple_choice"): 2–3 câu trắc nghiệm nối tiếp câu chuyện để kiểm tra lại các bẫy hay sai.
3. Mỗi item phải có đủ 2 gợi ý tiến bộ (hints[0], hints[1]), câu hoàn chỉnh in đậm đáp án (context_en), dịch nghĩa câu (context_vi), phân tích tư duy (analysis) và giải thích thân thiện bằng tiếng Việt (explanation_vi).
4. Phần điền từ cần có bản dịch toàn bộ đoạn văn (passage_translation_vi) và tùy chọn word_bank nếu bài gốc dùng hộp từ cho sẵn; rút 5 từ vựng trọng tâm vào key_vocabulary.

KIẾN THỨC CỐT LÕI TỪ BÀI GỐC:
${JSON.stringify(summaryItems.slice(0, 15))}`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'standard',
    contents: prompt,
    generationConfig: {
      systemInstruction:
        'Bạn là Trợ lý Mavis AI — người kể chuyện sáng tạo tạo đề luyện tập tương tự theo đúng JSON schema, giọng văn vui tươi và dễ hiểu.',
      responseMimeType: 'application/json',
      responseSchema: WORKSHEET_SCHEMA,
      temperature: 0.7,
    },
  });

  const parsed = parseJsonSafely(response.text);
  return normalizeWorksheet(parsed);
}

export async function askMavisAssistant({
  apiKey = '',
  model = DEFAULT_MODEL,
  message,
  history = [],
  activeWorksheet = null,
  userAnswers = {},
  gradedResult = null,
}) {
  let contextBlock =
    'Hiện người học chưa mở bài tập cụ thể nào (đang ở màn hình chính hoặc tủ tài liệu).';
  if (activeWorksheet) {
    const compactSections = (activeWorksheet.sections || []).map((sec, sIdx) => ({
      section: sIdx + 1,
      instruction: sec.instruction,
      type: sec.exercise_type,
      passage: (sec.passage_or_content || '').slice(0, 1200),
      items: sec.items.map((it, iIdx) => ({
        number: iIdx + 1,
        id: it.item_id,
        question: it.question_text,
        userAnswer: userAnswers?.[it.item_id] ?? '(chưa điền)',
        correctAnswer: it.correct_answer,
        isCorrect: gradedResult?.items?.[it.item_id]?.isCorrect ?? 'chưa chấm',
        explanation: it.explanation_vi,
      })),
    }));

    contextBlock = `BÀI HỌC ĐANG MỞ: "${activeWorksheet.title}" (Môn: ${activeWorksheet.subject})
Trạng thái chấm điểm: ${gradedResult ? `Đã chấm (${gradedResult.percent}% - đúng ${gradedResult.correctCount}/${gradedResult.totalCount})` : 'Đang làm bài (chưa nộp)'}
Chi tiết câu hỏi & bài làm của người học:
${JSON.stringify(compactSections)}`;
  }

  const systemInstruction = `Bạn là "Trợ lý Mavis AI" — một bạn sao nhỏ dễ thương, ấm áp và thông minh đồng hành cùng học viên trong ứng dụng MavisStudy.
PHONG CÁCH TRẢ LỜI:
- Luôn dùng tiếng Việt tự nhiên, gần gũi, xưng "Trợ lý Mavis AI" và gọi người học là "bạn".
- Giải thích ngắn gọn, dùng ví dụ đời thường dễ hình dung, tránh lý thuyết học thuật khô khan.
- Nếu bài đang làm chưa nộp và người học chỉ hỏi gợi ý, hãy hướng dẫn tư duy trước thay vì tuôn đáp án ngay (trừ khi bạn ấy yêu cầu xem đáp án rõ ràng).
- Dùng gạch đầu dòng ngắn gọn và emoji tinh tế (✨, 💡, 🌟) để dễ đọc trong khung chat nhỏ.

NGỮ CẢNH HIỆN TẠI:
${contextBlock}`;

  const contents = [
    ...history.slice(-8).map((msg) => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'standard',
    contents,
    generationConfig: {
      systemInstruction,
      temperature: 0.6,
    },
  });
  return (response.text || 'Trợ lý Mavis AI chưa nghĩ ra câu trả lời, bạn hỏi lại giúp mình nhé!').trim();
}

export async function analyzeBookUnitsWithAI({
  apiKey = '',
  model = DEFAULT_MODEL,
  bookTitle,
  totalPages,
  tocText = '',
  pageHeadersText = '',
  tocImages = [],
  audioFileNames = [],
  targetSessions = 14,
  pageOffset = 0,
  pageOffsetSamples = [],
  pageTextMap = null,
}) {
  const cleanAudioNames = Array.isArray(audioFileNames)
    ? audioFileNames.map((n) => String(n || '').trim()).filter(Boolean)
    : [];
  const safePageOffset = Number.isFinite(Number(pageOffset)) ? Math.round(Number(pageOffset)) : 0;

  const schema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      subject: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Detected subject in Vietnamese (e.g., Tiếng Anh IELTS, Tiếng Trung HSK, Tiếng Pháp DELF/DALF, Tiếng Pháp thương mại, Toán học, Ngữ pháp)',
      },
      detected_language: {
        type: SCHEMA_TYPE.STRING,
        enum: ['en', 'zh', 'fr'],
        description:
          'Detected primary language of the textbook: "en" (English), "zh" (Chinese/HSK), or "fr" (French/DELF/DALF/business French)',
      },
      units: {
        type: SCHEMA_TYPE.ARRAY,
        items: {
          type: SCHEMA_TYPE.OBJECT,
          properties: {
            unit_title: {
              type: SCHEMA_TYPE.STRING,
              description: 'Short clear title of the chapter/unit/test section',
            },
            summary: {
              type: SCHEMA_TYPE.STRING,
              description: '1 concise Vietnamese sentence summarizing what the learner will practice',
            },
            pdf_start_page: {
              type: SCHEMA_TYPE.NUMBER,
              description:
                '1-based PHYSICAL PDF page number where this unit actually starts in the PDF file (already adjusted by pageOffset)',
            },
            pdf_end_page: {
              type: SCHEMA_TYPE.NUMBER,
              description:
                '1-based PHYSICAL PDF page number where this unit ends in the PDF file (inclusive, already adjusted by pageOffset)',
            },
            book_start_page: {
              type: SCHEMA_TYPE.NUMBER,
              description: 'Printed page number shown in the book Table of Contents / footer where this unit starts',
            },
            book_end_page: {
              type: SCHEMA_TYPE.NUMBER,
              description: 'Printed page number shown in the book where this unit ends (inclusive)',
            },
            start_page: {
              type: SCHEMA_TYPE.NUMBER,
              description: 'Same as pdf_start_page (1-based physical PDF page number)',
            },
            end_page: {
              type: SCHEMA_TYPE.NUMBER,
              description: 'Same as pdf_end_page (1-based physical PDF page number)',
            },
            lesson_type: {
              type: SCHEMA_TYPE.STRING,
              enum: [
                'listening',
                'reading',
                'writing',
                'speaking',
                'grammar',
                'vocabulary',
                'intro',
                'answer_key',
                'mixed',
              ],
              description:
                'Skill type of this lesson. Use "listening" ONLY for genuine listening sections; "intro" for Introduction/Overview/Contents/How to use; "answer_key" for Answer Keys/Tapescripts/Transcripts.',
            },
            matched_audio_files: {
              type: SCHEMA_TYPE.ARRAY,
              description:
                'Exact filenames from the provided audio file list that match this Listening unit (e.g., ["Test 1 - Section 1.mp3"]). MUST be an empty array [] for Reading, Writing, Speaking, Grammar, Answer Key, or non-listening units.',
              items: { type: SCHEMA_TYPE.STRING },
            },
          },
          required: [
            'unit_title',
            'summary',
            'pdf_start_page',
            'pdf_end_page',
            'book_start_page',
            'book_end_page',
            'start_page',
            'end_page',
            'lesson_type',
            'matched_audio_files',
          ],
        },
      },
    },
    required: ['subject', 'detected_language', 'units'],
  };

  const offsetInstructionBlock =
    safePageOffset !== 0
      ? `\n- ĐỘ LỆCH SỐ TRANG ĐÃ ĐO TỰ ĐỘNG (PAGE OFFSET — CỰC KỲ QUAN TRỌNG): pageOffset = ${
          safePageOffset > 0 ? `+${safePageOffset}` : safePageOffset
        } (nghĩa là: pdf_page = book_page ${
          safePageOffset > 0 ? `+ ${safePageOffset}` : `- ${Math.abs(safePageOffset)}`
        }${
          Array.isArray(pageOffsetSamples) && pageOffsetSamples.length > 0
            ? `; ví dụ đo được: ${pageOffsetSamples
                .slice(0, 3)
                .map((s) => `trang sách in ${s.bookPage} = PDF tr. ${s.pdfPage}`)
                .join(', ')}`
            : ''
        }). BẮT BUỘC điền số trang VẬT LÝ CỦA FILE PDF vào pdf_start_page / pdf_end_page / start_page / end_page (khớp với cột "PDF tr. X" trong danh sách tiêu đề trang), và điền số trang IN TRÊN SÁCH vào book_start_page / book_end_page!`
      : `\n- BẮT BUỘC phân biệt rõ: pdf_start_page / pdf_end_page / start_page / end_page PHẢI là số trang VẬT LÝ 1-based của file PDF (khớp chính xác cột "PDF tr. X" bên dưới); book_start_page / book_end_page là số trang in trên sách.`;

  const audioInstructionBlock =
    cleanAudioNames.length > 0
      ? `\n5. TỰ ĐỘNG GHÉP FILE NGHE AUDIO CHO TỪNG BÀI LISTENING (RẤT QUAN TRỌNG):
   - Thư mục cuốn sách có sẵn ${cleanAudioNames.length} file Audio sau (CHỈ ĐƯỢC chọn đúng tên chính xác từ danh sách này, TUYỆT ĐỐI không tự bịa tên khác):
     ${JSON.stringify(cleanAudioNames)}
   - Với mỗi đơn vị bài học dạng Listening / Nghe hiểu (lesson_type = "listening"; Tiếng Anh: Listening/Section/Part/Track; Tiếng Pháp: Compréhension orale / Écoute / Piste / Audio; Tiếng Trung: 听力 / Nghe hiểu HSK), hãy điền tên file MP3 khớp chính xác vào mảng "matched_audio_files" (VD: ["Test 1 - Section 1.mp3"] hoặc ["Piste 01.mp3"]).
   - KHỚP ĐÚNG SỐ ĐỀ / UNIT: file "Test 1 - Section 1.mp3" CHỈ được gắn vào buổi Listening của Test 1 (VD: "Practice Test 1 - Listening" hoặc "Test 1 - Listening Section 1"), TUYỆT ĐỐI không đẩy nhầm lên các buổi phía trước hay sang Test khác.
   - Nếu đơn vị bài học đó là Introduction / Overview / Mục lục / How to use (lesson_type = "intro"), Reading / Compréhension écrite / 阅读, Writing / Production écrite, Speaking, Grammar / Grammaire, Vocabulary, Tapescript hoặc Answer Key / Corrigés (không phải bài nghe), BẮT BUỘC trả mảng rỗng [].
   - Nếu sách là dạng Cambridge IELTS, DELF/DALF hoặc HSK có đủ bài Nghe + Đọc + Viết cho từng Đề/Chương, hãy tách riêng buổi Nghe khỏi buổi Đọc để ghép file nghe thật chuẩn xác!`
      : '\n5. Không có danh sách file Audio đính kèm -> trả mảng rỗng [] cho trường matched_audio_files ở tất cả các đơn vị.';

  const parts = [
    {
      text: `Bạn là chuyên gia lập lộ trình học tập đa ngôn ngữ (Tiếng Anh, Tiếng Trung HSK, Tiếng Pháp DELF/DALF & Thương mại) từ sách giáo trình của Thamie Study.
Thông tin cuốn sách PDF:
- Tên lộ trình / cuốn sách: "${bookTitle}"
- Tổng số trang PDF thực tế: ${totalPages} trang (đánh số vật lý từ PDF tr. 1 đến PDF tr. ${totalPages})
- Số buổi học dự kiến của học viên: ${targetSessions} buổi${offsetInstructionBlock}

NHIỆM VỤ:
1. Tự động nhận diện ngôn ngữ chính của cuốn sách ("detected_language": "en" | "zh" | "fr") và ghi tên môn thật chuẩn vào "subject" (VD: "Tiếng Pháp DELF", "Tiếng Pháp thương mại", "Tiếng Trung HSK", "Tiếng Anh IELTS").
2. Dựa vào Mục lục và danh sách "TIÊU ĐỀ CÁC TRANG PDF VẬT LÝ" bên dưới, hãy tách cuốn sách thành các đơn vị bài học (Unit / Dossier / Leçon / Chương / 课 / Test / Listening / Reading) hợp lý và tuần tự từ đầu đến cuối sách.
3. Mỗi đơn vị bài học BẮT BUỘC trả về đúng 2 cặp trang riêng biệt:
   - pdf_start_page & pdf_end_page (và start_page / end_page trùng khớp): số trang VẬT LÝ 1-based trong file PDF [1, ${totalPages}], ĐÃ CỘNG độ lệch pageOffset và đối chiếu khớp với cột "PDF tr. X" trong danh sách tiêu đề trang.
   - book_start_page & book_end_page: số trang IN trên sách (từ mục lục / chân trang) để hiển thị tham khảo.
4. CHIA NHỎ VỪA SỨC (1–2 TRANG / BUỔI): mỗi đơn vị bài học nên dài trung bình 1–2 trang PDF (tối đa 3 trang nếu là một bài đọc liền mạch không thể tách). MỖI Listening Section / Part và MỖI Reading Passage phải là MỘT đơn vị riêng (VD: "Test 1 - Listening Section 1", "Test 1 - Reading Passage 2"). Tuyệt đối không dồn 5–6 trang vào một buổi gây quá tải. Gán chính xác "lesson_type" cho từng đơn vị. Gợi ý số lượng đơn vị khoảng ${Math.min(Math.max(4, Math.ceil(totalPages / 2)), 100)} đơn vị (có thể nhiều hơn số buổi học dự kiến — hệ thống sẽ tự cân đối). Viết summary ngắn gọn 1 câu bằng tiếng Việt tự nhiên nêu rõ trọng tâm bài học (với sách Tiếng Pháp ghi rõ chủ điểm ngữ pháp/giao tiếp/DELF; với Tiếng Trung ghi rõ chủ điểm HSK/chữ Hán; với Tiếng Anh ghi rõ kỹ năng IELTS/ngữ pháp).${audioInstructionBlock}`,
    },
  ];

  if (tocText && tocText.trim()) {
    parts.push({ text: tocText.slice(0, 9500) });
  }

  if (pageHeadersText && pageHeadersText.trim()) {
    parts.push({
      text: `=== TIÊU ĐỀ CÁC TRANG PDF VẬT LÝ TRONG SÁCH (DÙNG ĐỂ XÁC MINH pdf_start_page CHÍNH XÁC) ===\n${pageHeadersText.slice(0, 7500)}`,
    });
  }

  tocImages.forEach((img) => {
    const inlinePart = dataUrlToInlinePart(img.dataUrl);
    if (inlinePart) {
      parts.push({ text: `[Ảnh trang ${img.pageNumber} của cuốn sách]` });
      parts.push(inlinePart);
    }
  });

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'light',
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.2,
      maxOutputTokens: 8192,
    },
  });

  const data = parseJsonSafely(response.text);
  const rawUnits = Array.isArray(data?.units) ? data.units : [];

  // Build strict resolver map so every returned audio filename matches a real file in the folder
  const audioByLower = new Map(cleanAudioNames.map((n) => [n.toLowerCase(), n]));
  const audioByNoExt = new Map(
    cleanAudioNames.map((n) => [n.replace(/\.[^.]+$/, '').toLowerCase(), n])
  );

  const resolveMatchedAudio = (arr) => {
    if (!Array.isArray(arr) || cleanAudioNames.length === 0) return [];
    const resolved = [];
    const seen = new Set();
    for (const rawName of arr) {
      const candidate = String(rawName || '').trim();
      if (!candidate) continue;
      const lower = candidate.toLowerCase();
      const base = lower.split(/[\\/]/).pop();
      const noExt = base.replace(/\.[^.]+$/, '');
      const exact =
        audioByLower.get(lower) ||
        audioByLower.get(base) ||
        audioByNoExt.get(noExt) ||
        cleanAudioNames.find((n) => n.toLowerCase().includes(noExt) && noExt.length >= 4);
      if (exact && !seen.has(exact)) {
        seen.add(exact);
        resolved.push(exact);
      }
    }
    return resolved;
  };

  const cleanedUnits = rawUnits
    .map((u, idx) => {
      const pdfStart = Math.max(
        1,
        Math.min(totalPages, Math.round(Number(u?.pdf_start_page ?? u?.start_page) || 1))
      );
      const pdfEnd = Math.max(
        pdfStart,
        Math.min(totalPages, Math.round(Number(u?.pdf_end_page ?? u?.end_page) || pdfStart))
      );
      const bookStart =
        u?.book_start_page != null
          ? Math.max(1, Math.round(Number(u.book_start_page) || 1))
          : Math.max(1, pdfStart - safePageOffset);
      const bookEnd =
        u?.book_end_page != null
          ? Math.max(bookStart, Math.round(Number(u.book_end_page) || bookStart))
          : Math.max(bookStart, pdfEnd - safePageOffset);

      return {
        unit_title: String(u?.unit_title || `Bài học ${idx + 1}`).trim(),
        summary: String(u?.summary || 'Luyện tập kiến thức trọng tâm trong phần này.').trim(),
        lesson_type: String(u?.lesson_type || '').trim().toLowerCase(),
        start_page: pdfStart,
        end_page: pdfEnd,
        pdf_start_page: pdfStart,
        pdf_end_page: pdfEnd,
        book_start_page: bookStart,
        book_end_page: bookEnd,
        matched_audio_files: resolveMatchedAudio(u?.matched_audio_files),
      };
    })
    .filter((u) => u.pdf_start_page <= totalPages)
    .sort((a, b) => a.pdf_start_page - b.pdf_start_page);

  // Deterministic post-validation 1: verify & correct every unit's physical PDF pages against real pageTextMap!
  const pageVerifiedUnits = verifyAndCorrectUnitsPdfPages(cleanedUnits, pageTextMap, {
    totalPages,
    pageOffset: safePageOffset,
  }).sort((a, b) => a.pdf_start_page - b.pdf_start_page);

  // Deterministic post-validation 2: strictly strip audio from non-Listening units
  // and match normalized filenames (Test / Unit / Section / Part / Track) accurately.
  const verifiedUnits = smartMatchAudioFilesToSessions(pageVerifiedUnits, cleanAudioNames, {
    preferExistingValid: true,
  });

  return {
    subject: String(data?.subject || 'Tổng hợp').trim(),
    detected_language: ['en', 'zh', 'fr'].includes(String(data?.detected_language || '').toLowerCase())
      ? String(data.detected_language).toLowerCase()
      : 'en',
    pageOffset: safePageOffset,
    units: verifiedUnits,
  };
}

/**
 * Analyzes the learner's last 7 days of study logs (actualStudyMinutes, completionLevel, mood, rating, note)
 * together with remaining uncompleted sessions in their Study Roadmap, returning habit coaching + `updated_days`.
 */
export async function analyzeStudyLogsAndRescheduleRoadmap({
  apiKey = '',
  model = DEFAULT_MODEL,
  uiLang = 'vi',
  recentLogs = [],
  roadmap = null,
  todayDate = '',
}) {
  const safeToday =
    /^\d{4}-\d{2}-\d{2}$/.test(todayDate) ? todayDate : new Date().toISOString().slice(0, 10);

  const remainingSessions = Array.isArray(roadmap?.sessions)
    ? roadmap.sessions.filter((s) => !s.completed)
    : [];
  const totalPages = Math.max(1, Number(roadmap?.totalPages) || 1);
  const studyWeekdays =
    Array.isArray(roadmap?.studyWeekdays) && roadmap.studyWeekdays.length > 0
      ? roadmap.studyWeekdays
      : [1, 2, 3, 4, 5];

  const outputLangName =
    uiLang === 'en'
      ? 'English'
      : uiLang === 'zh'
        ? 'Simplified Chinese (简体中文)'
        : uiLang === 'fr'
          ? 'French (Français)'
          : 'Vietnamese (Tiếng Việt)';

  const schema = {
    type: SCHEMA_TYPE.OBJECT,
    properties: {
      habit_analysis: {
        type: SCHEMA_TYPE.STRING,
        description: `3-4 concise, empathetic sentences in ${outputLangName} analyzing actual study time, completion rates, mood/energy trends, and personal notes from the last 7 days.`,
      },
      adjustment_strategy: {
        type: SCHEMA_TYPE.STRING,
        enum: ['lighten_pace', 'accelerate_pace', 'keep_balanced'],
        description:
          'lighten_pace if user is overloaded/tired/low study time/low completion; accelerate_pace if user is excited/high rating/100% completion/high study time; keep_balanced otherwise.',
      },
      strategy_headline: {
        type: SCHEMA_TYPE.STRING,
        description: `1 crisp headline in ${outputLangName} summarizing how the schedule is being adjusted.`,
      },
      actionable_tips: {
        type: SCHEMA_TYPE.ARRAY,
        items: { type: SCHEMA_TYPE.STRING },
        description: `2-3 short practical study habit tips in ${outputLangName}.`,
      },
      updated_days: {
        type: SCHEMA_TYPE.ARRAY,
        description:
          'Rescheduled remaining uncompleted sessions starting on or after todayDate. Empty array [] ONLY if there are no remaining sessions.',
        items: {
          type: SCHEMA_TYPE.OBJECT,
          properties: {
            date: {
              type: SCHEMA_TYPE.STRING,
              description: 'ISO date YYYY-MM-DD (must be >= todayDate and align with preferred studyWeekdays)',
            },
            unit_title: { type: SCHEMA_TYPE.STRING },
            summary: { type: SCHEMA_TYPE.STRING },
            start_page: { type: SCHEMA_TYPE.NUMBER },
            end_page: { type: SCHEMA_TYPE.NUMBER },
            change_note: {
              type: SCHEMA_TYPE.STRING,
              description: `Short change explanation in ${outputLangName} (e.g. split lighter, merged faster, shifted date)`,
            },
          },
          required: ['date', 'unit_title', 'summary', 'start_page', 'end_page', 'change_note'],
        },
      },
    },
    required: [
      'habit_analysis',
      'adjustment_strategy',
      'strategy_headline',
      'actionable_tips',
      'updated_days',
    ],
  };

  const compactLogs = (recentLogs || []).slice(0, 7).map((l) => ({
    date: l.date,
    actualStudyMinutes: l.actualStudyMinutes,
    completionLevel: l.completionLevel,
    mood: l.mood,
    rating: l.rating,
    note: (l.note || '').slice(0, 300),
  }));

  const compactRemaining = remainingSessions.slice(0, 20).map((s) => ({
    sessionIndex: s.sessionIndex,
    date: s.date,
    unitTitle: s.unitTitle,
    summary: s.summary,
    startPage: s.startPage,
    endPage: s.endPage,
  }));

  const prompt = `Bạn là cố vấn học tập thông minh của Thamie Study. Hãy viết toàn bộ nội dung phản hồi bằng ngôn ngữ: ${outputLangName}.

NGÀY HÔM NAY: ${safeToday}

1. DỮ LIỆU KHẢO SÁT & THỜI GIAN HỌC THỰC TẾ 7 NGÀY GẦN NHẤT:
${JSON.stringify(compactLogs, null, 2)}

2. LỘ TRÌNH HỌC SÁCH HIỆN TẠI (${roadmap ? `"${roadmap.title}" - Tổng ${totalPages} trang - Các thứ học trong tuần (0=CN..6=T7): ${JSON.stringify(studyWeekdays)}` : 'Chưa tạo lộ trình sách'}):
Các buổi CHƯA HOÀN THÀNH cần xem xét điều chỉnh (${remainingSessions.length} buổi):
${JSON.stringify(compactRemaining, null, 2)}

NHIỆM VỤ:
- Phân tích thật sát thực tế thói quen & hiệu quả học tuần qua trong "habit_analysis" (nhắc cụ thể số phút học thực tế, mức hoàn thành, tâm trạng và ghi chú cá nhân nếu có).
- Xác định "adjustment_strategy":
  * "lighten_pace": Nếu người học đang mệt mỏi/quá tải ("overloaded"/"tired"), thời gian học ít (<30 phút/ngày) hoặc thường hoàn thành <50%/bận -> TỰ ĐỘNG GIÃN NHỎ khối lượng trang mỗi buổi (chia các buổi nhiều trang thành nhiều ngày nhẹ nhàng hơn, giữ nguyên toàn bộ dải trang không bỏ sót kiến thức).
  * "accelerate_pace": Nếu người học đang hào hứng ("excited"), hoàn thành 100%, đánh giá 4-5 sao và học đều nhiều phút -> TỰ ĐỘNG GỘP TĂNG TỐC các buổi ngắn liên tiếp để hoàn thành cuốn sách sớm hơn.
  * "keep_balanced": Nếu tiến độ ổn định -> giữ nhịp cân bằng, chỉ dời các ngày đã quá hạn (trước ${safeToday}) sang lịch mới hợp lý từ ${safeToday} trở đi.
- Nếu không có buổi chưa học nào (danh sách rỗng), trả "updated_days": [] và vẫn phân tích đầy đủ "habit_analysis" + "actionable_tips".
- Mọi buổi trong "updated_days" phải có:
  * date theo đúng định dạng YYYY-MM-DD >= ${safeToday}, tăng dần và khớp các thứ học ${JSON.stringify(studyWeekdays)}.
  * start_page và end_page nằm trong [1, ${totalPages}], start_page <= end_page, phủ trọn toàn bộ các trang còn lại chưa học.`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    taskType: 'light',
    contents: prompt,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.25,
    },
  });

  const data = parseJsonSafely(response.text);
  const rawDays = Array.isArray(data?.updated_days) ? data.updated_days : [];

  // Map overlapping matched_audio_files from original remaining sessions so Listening days stay linked!
  const findOverlappingAudio = (sp, ep) => {
    const audioSet = new Set();
    for (const orig of remainingSessions) {
      const oStart = Number(orig.startPage) || 1;
      const oEnd = Number(orig.endPage) || oStart;
      if (oStart <= ep && oEnd >= sp) {
        (orig.matched_audio_files || []).forEach((f) => audioSet.add(f));
      }
    }
    return Array.from(audioSet);
  };

  // Ensure every rescheduled date is valid YYYY-MM-DD >= today
  const updatedDays = rawDays
    .map((d, idx) => {
      const startPage = Math.max(1, Math.min(totalPages, Math.round(Number(d?.start_page) || 1)));
      const endPage = Math.max(
        startPage,
        Math.min(totalPages, Math.round(Number(d?.end_page) || startPage))
      );
      let dateStr = String(d?.date || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || dateStr < safeToday) {
        const base = new Date(`${safeToday}T00:00:00`);
        base.setDate(base.getDate() + idx);
        dateStr = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(
          base.getDate()
        ).padStart(2, '0')}`;
      }
      return {
        date: dateStr,
        unit_title: String(d?.unit_title || `Buổi ${idx + 1}`).trim(),
        summary: String(d?.summary || '').trim(),
        start_page: startPage,
        end_page: endPage,
        change_note: String(d?.change_note || '').trim(),
        matched_audio_files: findOverlappingAudio(startPage, endPage),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    habit_analysis: String(data?.habit_analysis || '').trim(),
    adjustment_strategy: ['lighten_pace', 'accelerate_pace', 'keep_balanced'].includes(
      data?.adjustment_strategy
    )
      ? data.adjustment_strategy
      : 'keep_balanced',
    strategy_headline: String(data?.strategy_headline || '').trim(),
    actionable_tips: Array.isArray(data?.actionable_tips)
      ? data.actionable_tips.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 4)
      : [],
    updated_days: updatedDays,
  };
}

export async function testGeminiConnection(apiKey = '', model = DEFAULT_MODEL) {
  try {
    const response = await callGeminiProxy({
      apiKey,
      model,
      taskType: 'light',
      contents: 'Trả lời đúng 1 câu tiếng Việt ngắn gọn: "Trợ lý Mavis AI đã sẵn sàng đồng hành cùng bạn!"',
    });
    const sourceLabel =
      response.keySource === 'user'
        ? 'API Key cá nhân (dự phòng)'
        : 'API Key tích hợp sẵn trên máy chủ';
    return {
      ok: true,
      keySource: response.keySource,
      message: `${(response.text || 'Kết nối Gemini thành công!').trim()} (${sourceLabel})`,
    };
  } catch (err) {
    return {
      ok: false,
      message: formatGeminiError(err),
    };
  }
}
