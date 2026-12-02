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
                options: {
                  type: SCHEMA_TYPE.ARRAY,
                  items: { type: SCHEMA_TYPE.STRING },
                },
                correct_answer: { type: SCHEMA_TYPE.STRING },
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
                'options',
                'correct_answer',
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

        const correctAnswer = String(it?.correct_answer ?? '').trim();
        const acceptableVariants = Array.isArray(it?.acceptable_variants)
          ? it.acceptable_variants.map((v) => String(v).trim()).filter(Boolean)
          : [];
        const options = Array.isArray(it?.options)
          ? it.options.map((o) => String(o).trim()).filter(Boolean)
          : [];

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
          options,
          correct_answer: correctAnswer,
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

  return {
    title: String(raw?.title || 'Bài học tương tác mới').trim(),
    subject: String(raw?.subject || 'Tổng hợp').trim(),
    detected_language: inferredDocLang,
    reading_passage_text: String(raw?.reading_passage_text || '').trim(),
    word_bank: mergedWordBank,
    key_vocabulary: keyVocabulary,
    sections: normalizedSections,
  };
}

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

export async function parseDocumentToWorksheet({
  apiKey = '',
  model = DEFAULT_MODEL,
  images = [],
  textContent = '',
  answerKeyImages = [],
  answerKeyText = '',
  ragContext = null,
}) {
  const systemPrompt = `Bạn là Trợ lý Mavis AI của Thamie Study — chuyên gia chuyển đổi tài liệu học tập đa ngôn ngữ (Tiếng Anh, Tiếng Trung, Tiếng Pháp) thành bài tập tương tác chuẩn xác với cơ chế đối chiếu RAG (đọc hiểu bài đọc gốc + đối chiếu Answer Key trong tài liệu).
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
   - "multiple_choice": câu hỏi trắc nghiệm. Đưa 2–4 lựa chọn sạch vào mảng "options", và đặt đúng nội dung đáp án vào "correct_answer".
   - "translation": bài dịch thuật hoặc viết câu dài.
   - "short_answer": trả lời ngắn, chia câu, bài toán điền kết quả số/biểu thức.
3. ĐỐI CHIẾU RAG & ANSWER KEY (QUAN TRỌNG NHẤT):
   - Nếu trong NGỮ CẢNH RAG TOÀN FILE (PDF/Word) hoặc tài liệu ĐÁP ÁN ĐÍNH KÈM có phần Answer Key / Đáp án gốc, BẮT BUỘC đối chiếu và lấy chính xác 100% đáp án từ đó, TUYỆT ĐỐI không tự đoán sai lệch so với đáp án gốc!
   - Nếu trong RAG có đoạn văn bài đọc gốc (Reading Passage), hãy đối chiếu chính xác từ khóa/từ đồng nghĩa trong đoạn văn đó.
4. ĐỊNH DẠNG GIẢI THÍCH CHUYÊN SÂU CHO TỪNG CÂU (items):
   - hints[0]: Gợi ý nấc 1 — chỉ ra từ loại, thì, giống đực/cái (nếu là Tiếng Pháp), bộ thủ/ngữ cảnh (nếu là Tiếng Trung), hoặc từ nối/quy tắc tư duy (KHÔNG lộ đáp án).
   - hints[1]: Gợi ý nấc 2 — tiết lộ chữ cái đầu (hoặc âm đầu Pinyin) + nghĩa tiếng Việt thân thiện.
   - context_en: Viết lại CÂU HOÀN CHỈNH sau khi đã điền đáp án đúng, dùng dấu **...** để in đậm đúng từ/cụm từ đáp án.
   - context_vi: Dịch nghĩa tiếng Việt tự nhiên, mượt mà của câu context_en đó.
   - analysis: Phân tích chi tiết tư duy làm bài bằng tiếng Việt gần gũi theo đúng chuẩn ngôn ngữ ở mục 0 (Tiếng Pháp có phân tích chia thì/giống đực-cái + IPA; Tiếng Trung có Pinyin bên cạnh chữ Hán; Tiếng Anh chỉ rõ từ nối & bẫy đáp án) và trích dẫn trực tiếp câu/từ đồng nghĩa trong bài đọc gốc/PDF (nếu có).
   - explanation_vi: Tóm gọn ngắn 1–2 câu chuẩn theo ngôn ngữ đó để dùng cho Sổ tay lỗi sai.
5. BẢN DỊCH TOÀN BỘ ĐOẠN VĂN (passage_translation_vi):
   - Nếu section có đoạn văn/danh sách câu trong passage_or_content, BẮT BUỘC cung cấp bản dịch tiếng Việt hoàn chỉnh vào "passage_translation_vi", trong đó bôi đậm các từ vựng đáp án kèm từ gốc trong ngoặc theo mẫu: **nghĩa tiếng Việt** (từ gốc; nếu Tiếng Trung kèm Pinyin).
6. BÓC TÁCH BÀI ĐỌC GỐC, HỘP TỪ VỰNG CHO SẴN (WORD BANK) & TỪ VỰNG TRỌNG TÂM:
   - word_bank: Nếu tài liệu có khung "List of Words", "Word Bank", bảng/hộp danh sách từ cho sẵn để chọn điền vào chỗ trống, BẮT BUỘC trích xuất ĐẦY ĐỦ từng từ/cụm từ trong khung đó vào mảng "word_bank" (cả ở cấp worksheet lẫn cấp section tương ứng, giữ nguyên cả từ nhiễu không dùng đến!). Nếu bài không có hộp từ cho sẵn thì trả mảng rỗng [].
   - reading_passage_text: Trích xuất NGUYÊN VĂN toàn bộ bài đọc (Reading Passage / Texte / 阅读) dạng chữ sạch đẹp từ ảnh/PDF/ngữ cảnh RAG (nếu bài có bài đọc hoặc đoạn văn dài), GIỮ NGUYÊN tiêu đề, ký hiệu đoạn (A, B, C...) và xuống dòng rõ ràng giữa các đoạn (\\n\\n).
   - key_vocabulary: Chọn lọc 5–8 từ vựng / cụm từ quan trọng nhất trong bài đọc/bài tập kèm lang ("en" | "zh" | "fr"), phiên âm chuẩn (IPA cho Anh/Pháp, Pinyin có dấu thanh cho Trung), sino_vietnamese (âm Hán Việt cho Trung), loại từ, nghĩa tiếng Việt sát ngữ cảnh và 1 câu ví dụ kèm dịch tiếng Việt.
7. Bảo toàn đầy đủ số lượng câu trong tài liệu, không bỏ sót câu nào.`;

  const parts = [
    {
      text: 'Hãy phân tích tài liệu bài tập sau đây, đối chiếu kỹ với ngữ cảnh toàn văn & Answer Key (nếu có trong tài liệu RAG), rồi trả về JSON bài tập tương tác đầy đủ theo schema đã quy định.',
    },
  ];

  if (textContent && textContent.trim()) {
    parts.push({
      text: `--- NỘI DUNG TRANG BÀI TẬP ĐANG CHỌN ---\n${textContent.trim()}`,
    });
  }

  images.forEach((img, index) => {
    const inlinePart = dataUrlToInlinePart(img);
    if (inlinePart) {
      parts.push({ text: `[Trang/Ảnh bài tập số ${index + 1}]` });
      parts.push(inlinePart);
    }
  });

  // Attach extracted PDF/Word RAG context (Original Passage + Answer Key at end of document)
  if (ragContext) {
    if (ragContext.passageContext && ragContext.passageContext.trim()) {
      parts.push({
        text: `--- NGỮ CẢNH RAG: ĐOẠN VĂN BÀI ĐỌC GỐC LÂN CẬN TRONG TÀI LIỆU ---\n${ragContext.passageContext.slice(0, 14000)}`,
      });
    }
    if (ragContext.answerKeyContext && ragContext.answerKeyContext.trim()) {
      parts.push({
        text: `--- NGỮ CẢNH RAG: PHẦN ĐÁP ÁN (ANSWER KEY) TÌM THẤY TRONG TÀI LIỆU PDF (ƯU TIÊN ĐỐI CHIẾU CHÍNH XÁC 100%) ---\n${ragContext.answerKeyContext.slice(0, 16000)}`,
      });
    } else if (ragContext.fullText && ragContext.fullText.trim()) {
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
    },
  });

  const parsed = parseJsonSafely(response.text);
  const normalized = normalizeWorksheet(parsed);
  if (!normalized.sections.length) {
    throw new Error(
      'Trợ lý Mavis AI không tìm thấy câu hỏi bài tập rõ ràng trong tài liệu này. Bạn thử chụp rõ nét hơn hoặc dán thêm văn bản nhé!'
    );
  }
  return normalized;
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
}) {
  const cleanAudioNames = Array.isArray(audioFileNames)
    ? audioFileNames.map((n) => String(n || '').trim()).filter(Boolean)
    : [];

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
            start_page: {
              type: SCHEMA_TYPE.NUMBER,
              description: '1-based PDF page number where this unit starts',
            },
            end_page: {
              type: SCHEMA_TYPE.NUMBER,
              description: '1-based PDF page number where this unit ends (inclusive)',
            },
            matched_audio_files: {
              type: SCHEMA_TYPE.ARRAY,
              description:
                'Exact filenames from the provided audio file list that match this Listening unit (e.g., ["Test 1 - Section 1.mp3"]). MUST be an empty array [] for Reading, Writing, Speaking, Grammar, Answer Key, or non-listening units.',
              items: { type: SCHEMA_TYPE.STRING },
            },
          },
          required: ['unit_title', 'summary', 'start_page', 'end_page', 'matched_audio_files'],
        },
      },
    },
    required: ['subject', 'detected_language', 'units'],
  };

  const audioInstructionBlock =
    cleanAudioNames.length > 0
      ? `\n5. TỰ ĐỘNG GHÉP FILE NGHE AUDIO CHO TỪNG BÀI LISTENING (RẤT QUAN TRỌNG):
   - Thư mục cuốn sách có sẵn ${cleanAudioNames.length} file Audio sau (CHỈ ĐƯỢC chọn đúng tên chính xác từ danh sách này, TUYỆT ĐỐI không tự bịa tên khác):
     ${JSON.stringify(cleanAudioNames)}
   - Với mỗi đơn vị bài học dạng Listening / Nghe hiểu (Tiếng Anh: Listening/Section; Tiếng Pháp: Compréhension orale / Écoute / Piste / Audio; Tiếng Trung: 听力 / Nghe hiểu HSK), hãy điền tên file MP3 khớp chính xác vào mảng "matched_audio_files" (VD: ["Test 1 - Section 1.mp3"] hoặc ["Piste 01.mp3"]).
   - Nếu đơn vị bài học đó là Reading / Compréhension écrite / 阅读, Writing / Production écrite, Grammar / Grammaire, Tapescript hoặc Answer Key / Corrigés (không phải bài nghe), BẮT BUỘC trả mảng rỗng [].
   - Nếu sách là dạng Cambridge IELTS, DELF/DALF hoặc HSK có đủ bài Nghe + Đọc + Viết cho từng Đề/Chương, hãy tách riêng buổi Nghe khỏi buổi Đọc để ghép file nghe thật chuẩn xác!`
      : '\n5. Không có danh sách file Audio đính kèm -> trả mảng rỗng [] cho trường matched_audio_files ở tất cả các đơn vị.';

  const parts = [
    {
      text: `Bạn là chuyên gia lập lộ trình học tập đa ngôn ngữ (Tiếng Anh, Tiếng Trung HSK, Tiếng Pháp DELF/DALF & Thương mại) từ sách giáo trình của Thamie Study.
Thông tin cuốn sách PDF:
- Tên lộ trình / cuốn sách: "${bookTitle}"
- Tổng số trang PDF thực tế: ${totalPages} trang (đánh số từ trang 1 đến trang ${totalPages})
- Số buổi học dự kiến của học viên: ${targetSessions} buổi

NHIỆM VỤ:
1. Tự động nhận diện ngôn ngữ chính của cuốn sách ("detected_language": "en" | "zh" | "fr") và ghi tên môn thật chuẩn vào "subject" (VD: "Tiếng Pháp DELF", "Tiếng Pháp thương mại", "Tiếng Trung HSK", "Tiếng Anh IELTS").
2. Dựa vào Mục lục (10 trang đầu) và tiêu đề các trang dưới đây, hãy tách cuốn sách thành các đơn vị bài học (Unit / Dossier / Leçon / Chương / 课 / Test / Listening / Reading) hợp lý và tuần tự từ đầu đến cuối sách.
3. Mỗi đơn vị bài học phải có start_page và end_page nằm trong khoảng [1, ${totalPages}] với start_page <= end_page. Lưu ý: số trang in trên mục lục có thể lệch vài trang so với số trang PDF thực tế — hãy đối chiếu thêm tiêu đề các trang PDF để căn chỉnh chuẩn xác nhất.
4. Gợi ý số lượng đơn vị bài học nên nằm gần khoảng ${Math.min(Math.max(4, targetSessions), 40)} đơn vị. Viết summary ngắn gọn 1 câu bằng tiếng Việt tự nhiên nêu rõ trọng tâm bài học (với sách Tiếng Pháp ghi rõ chủ điểm ngữ pháp/giao tiếp/DELF; với Tiếng Trung ghi rõ chủ điểm HSK/chữ Hán; với Tiếng Anh ghi rõ kỹ năng IELTS/ngữ pháp).${audioInstructionBlock}`,
    },
  ];

  if (tocText && tocText.trim()) {
    parts.push({ text: tocText.slice(0, 9500) });
  }

  if (pageHeadersText && pageHeadersText.trim()) {
    parts.push({
      text: `=== TIÊU ĐỀ MẪU CÁC TRANG TRONG SÁCH ===\n${pageHeadersText.slice(0, 5000)}`,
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
      const start = Math.max(1, Math.min(totalPages, Math.round(Number(u?.start_page) || 1)));
      const end = Math.max(start, Math.min(totalPages, Math.round(Number(u?.end_page) || start)));
      return {
        unit_title: String(u?.unit_title || `Bài học ${idx + 1}`).trim(),
        summary: String(u?.summary || 'Luyện tập kiến thức trọng tâm trong phần này.').trim(),
        start_page: start,
        end_page: end,
        matched_audio_files: resolveMatchedAudio(u?.matched_audio_files),
      };
    })
    .filter((u) => u.start_page <= totalPages)
    .sort((a, b) => a.start_page - b.start_page);

  return {
    subject: String(data?.subject || 'Tổng hợp').trim(),
    detected_language: ['en', 'zh', 'fr'].includes(String(data?.detected_language || '').toLowerCase())
      ? String(data.detected_language).toLowerCase()
      : 'en',
    units: cleanedUnits,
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
