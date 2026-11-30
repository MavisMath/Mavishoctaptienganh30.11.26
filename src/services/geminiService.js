const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const API_ENDPOINT = '/api/gemini';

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
    return 'Model AI hiện tại chưa khả dụng. Bạn thử chuyển sang model gemini-2.5-flash trong mục Cài đặt nhé!';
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

async function callGeminiProxy({ apiKey = '', model = DEFAULT_MODEL, contents, generationConfig }) {
  const headers = {
    'Content-Type': 'application/json',
  };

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
        model: model || DEFAULT_MODEL,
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
    model: data?.model || model,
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
        'Subject name in Vietnamese (e.g., Tiếng Anh, Toán học, Tiếng Trung, Ngữ văn, Khoa học, Tổng hợp)',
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
              },
              required: [
                'item_id',
                'question_text',
                'options',
                'correct_answer',
                'acceptable_variants',
                'hints',
                'explanation_vi',
              ],
            },
          },
        },
        required: ['section_id', 'instruction', 'exercise_type', 'passage_or_content', 'items'],
      },
    },
  },
  required: ['title', 'subject', 'sections'],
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

        return {
          item_id: itemId,
          question_text: String(it?.question_text || '').trim(),
          options,
          correct_answer: correctAnswer,
          acceptable_variants: acceptableVariants,
          hints,
          explanation_vi:
            String(it?.explanation_vi || '').trim() ||
            `Đáp án đúng là "${correctAnswer}". Hãy ghi nhớ cấu trúc này để lần sau làm thật chuẩn nhé!`,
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

      return {
        section_id: sectionId,
        instruction: String(sec?.instruction || `Phần ${sIdx + 1}`).trim(),
        exercise_type: exerciseType,
        passage_or_content: passage,
        items,
      };
    })
    .filter((s) => s.items.length > 0);

  return {
    title: String(raw?.title || 'Bài học tương tác mới').trim(),
    subject: String(raw?.subject || 'Tổng hợp').trim(),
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
}) {
  const systemPrompt = `Bạn là Mavis — chuyên gia chuyển đổi tài liệu học tập thành bài tập tương tác chuẩn xác.
NHIỆM VỤ:
1. Quét toàn bộ hình ảnh / nội dung bài tập người dùng cung cấp và trích xuất ĐẦY ĐỦ cấu trúc bài tập gốc (đoạn văn, đánh số câu, thứ tự phần, từ gợi ý trong ngoặc nếu có).
2. Phân loại từng phần vào đúng 1 trong 4 dạng exercise_type:
   - "fill_in_blanks": điền từ vào đoạn văn hoặc điền vào chỗ trống trong danh sách câu. BẮT BUỘC đặt toàn bộ đoạn văn / danh sách câu vào trường "passage_or_content" và thay chính xác từng vị trí chỗ trống bằng thẻ {{blank_1}}, {{blank_2}}, {{blank_3}}... (khớp tuyệt đối 100% với item_id của từng mục trong mảng items!). Giữ nguyên từ gợi ý trong ngoặc bên cạnh chỗ trống nếu đề gốc có, ví dụ: "He {{blank_1}} (usually / go) to school."
   - "multiple_choice": câu hỏi trắc nghiệm. Đưa 2–4 lựa chọn sạch (không cần lặp lại tiền tố A., B., C., D. ở đầu nếu có thể) vào mảng "options", và đặt đúng nội dung đáp án vào "correct_answer".
   - "translation": bài dịch thuật hoặc viết câu dài.
   - "short_answer": trả lời ngắn, chia câu, bài toán điền kết quả số/biểu thức.
3. Nếu người dùng đính kèm ĐÁP ÁN GỐC (Answer Key), hãy trích xuất đáp án chuẩn từ đó. Nếu không có, bạn hãy TỰ GIẢI thật chính xác 100%.
4. Với MỖI câu hỏi (item), bắt buộc tạo đúng 2 gợi ý tiếng Việt tự nhiên trong mảng "hints":
   - hints[0]: Gợi ý nấc 1 — chỉ ra từ loại, thì, quy tắc ngữ pháp hoặc hướng tư duy logic (KHÔNG lộ đáp án).
   - hints[1]: Gợi ý nấc 2 — tiết lộ chữ cái đầu tiên (hoặc công thức gần sát) + nghĩa tiếng Việt thân thiện.
5. Trường "explanation_vi": Giải thích bằng tiếng Việt đời thường, dễ hiểu, ấm áp, tránh giọng hàn lâm khô khan.
6. Bảo toàn đầy đủ số lượng câu trong tài liệu, không bỏ sót câu nào.`;

  const parts = [
    {
      text: 'Hãy phân tích tài liệu bài tập sau đây và chuyển đổi thành cấu trúc JSON bài tập tương tác chính xác tuyệt đối theo schema đã quy định.',
    },
  ];

  if (textContent && textContent.trim()) {
    parts.push({
      text: `--- NỘI DUNG TÀI LIỆU BÀI TẬP ---\n${textContent.trim()}`,
    });
  }

  images.forEach((img, index) => {
    const inlinePart = dataUrlToInlinePart(img);
    if (inlinePart) {
      parts.push({ text: `[Trang/Ảnh bài tập số ${index + 1}]` });
      parts.push(inlinePart);
    }
  });

  if (answerKeyText?.trim() || answerKeyImages.length > 0) {
    parts.push({
      text: '--- TÀI LIỆU ĐÁP ÁN ĐÍNH KÈM (Hãy ưu tiên dùng đáp án chuẩn từ phần này) ---',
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
      'Mavis không tìm thấy câu hỏi bài tập rõ ràng trong tài liệu này. Bạn thử chụp rõ nét hơn hoặc dán thêm văn bản nhé!'
    );
  }
  return normalized;
}

export async function gradeTranslationWithAI({
  apiKey = '',
  model = DEFAULT_MODEL,
  questionText,
  referenceAnswer,
  acceptableVariants = [],
  userAnswer,
  subject = 'Tiếng Anh',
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

  const prompt = `Bạn là giáo viên chấm bài dịch / tự luận thân thiện của MavisStudy (môn: ${subject}).
Đề bài: "${questionText}"
Đáp án tham khảo (sách giáo khoa): "${referenceAnswer}"
Các biến thể chấp nhận khác: ${JSON.stringify(acceptableVariants)}
Câu trả lời của học viên: "${userAnswer}"

Hãy chấm điểm sắc thái ý nghĩa và ngữ pháp trên thang 0–10:
- Nếu học viên diễn đạt đúng ý, ngữ pháp ổn dù dùng từ khác sách giáo khoa vẫn cho 8–10 điểm.
- Chỉ ra ngắn gọn lỗi ngữ pháp/từ vựng nếu có trong grammar_issues.
- Đề xuất 1 cách diễn đạt thật tự nhiên kiểu người bản xứ trong natural_suggestion.
- Nhận xét động viên, gần gũi bằng tiếng Việt trong feedback_vi.`;

  const response = await callGeminiProxy({
    apiKey,
    model,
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
      term: { type: SCHEMA_TYPE.STRING },
      phonetic_or_type: {
        type: SCHEMA_TYPE.STRING,
        description: 'Phonetic transcription + part of speech, or short concept label',
      },
      meaning_vi: { type: SCHEMA_TYPE.STRING, description: 'Short direct Vietnamese meaning' },
      explanation_vi: {
        type: SCHEMA_TYPE.STRING,
        description: 'Exactly 2 friendly everyday Vietnamese sentences explaining usage/nuance',
      },
      example_sentence: { type: SCHEMA_TYPE.STRING, description: '1 short natural example sentence' },
      example_vi: { type: SCHEMA_TYPE.STRING, description: 'Vietnamese translation of the example' },
    },
    required: [
      'term',
      'phonetic_or_type',
      'meaning_vi',
      'explanation_vi',
      'example_sentence',
      'example_vi',
    ],
  };

  const prompt = `Người học đang bôi đen cụm từ / khái niệm: "${selectedText}"
Ngữ cảnh trong bài "${worksheetTitle}": "${contextText.slice(0, 500)}"

Hãy giải thích nhanh gọn bằng tiếng Việt đời thường, dễ nhớ (đúng 2 câu cho explanation_vi), kèm phiên âm/loại từ (hoặc khái niệm ngắn nếu là môn Toán/Khoa học) và 1 câu ví dụ sinh động kèm dịch tiếng Việt.`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    contents: prompt,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
      temperature: 0.4,
    },
  });
  return parseJsonSafely(response.text);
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
3. Mỗi item phải có đủ 2 gợi ý tiến bộ (hints[0], hints[1]) và giải thích thân thiện bằng tiếng Việt (explanation_vi).

KIẾN THỨC CỐT LÕI TỪ BÀI GỐC:
${JSON.stringify(summaryItems.slice(0, 15))}`;

  const response = await callGeminiProxy({
    apiKey,
    model,
    contents: prompt,
    generationConfig: {
      systemInstruction:
        'Bạn là Mavis — người kể chuyện sáng tạo tạo đề luyện tập tương tự theo đúng JSON schema, giọng văn vui tươi và dễ hiểu.',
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

  const systemInstruction = `Bạn là "Trợ lý Mavis" — một bạn sao nhỏ dễ thương, ấm áp và thông minh đồng hành cùng học viên trong ứng dụng MavisStudy.
PHONG CÁCH TRẢ LỜI:
- Luôn dùng tiếng Việt tự nhiên, gần gũi, xưng "Mavis" và gọi người học là "bạn".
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
    contents,
    generationConfig: {
      systemInstruction,
      temperature: 0.6,
    },
  });
  return (response.text || 'Mavis chưa nghĩ ra câu trả lời, bạn hỏi lại giúp Mavis nhé!').trim();
}

export async function testGeminiConnection(apiKey = '', model = DEFAULT_MODEL) {
  try {
    const response = await callGeminiProxy({
      apiKey,
      model,
      contents: 'Trả lời đúng 1 câu tiếng Việt ngắn gọn: "Mavis đã sẵn sàng đồng hành cùng bạn!"',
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
