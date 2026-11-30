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
          term: { type: SCHEMA_TYPE.STRING },
          phonetic: {
            type: SCHEMA_TYPE.STRING,
            description: 'IPA pronunciation (English) or Pinyin with tone marks (Chinese)',
          },
          part_of_speech: {
            type: SCHEMA_TYPE.STRING,
            description: 'Part of speech in Vietnamese (e.g., Động từ (v), Tính từ (adj), Cụm từ)',
          },
          meaning_vi: { type: SCHEMA_TYPE.STRING, description: 'Natural Vietnamese meaning in context' },
          example_sentence: { type: SCHEMA_TYPE.STRING, description: 'Short natural example or quote from the passage' },
          example_vi: { type: SCHEMA_TYPE.STRING, description: 'Vietnamese translation of the example' },
        },
        required: ['term', 'phonetic', 'part_of_speech', 'meaning_vi', 'example_sentence', 'example_vi'],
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
  required: ['title', 'subject', 'reading_passage_text', 'word_bank', 'key_vocabulary', 'sections'],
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

  const rawKeyVocab = Array.isArray(raw?.key_vocabulary) ? raw.key_vocabulary : [];
  const keyVocabulary = rawKeyVocab
    .map((v) => ({
      term: String(v?.term || '').trim(),
      phonetic: String(v?.phonetic || '').trim(),
      part_of_speech: String(v?.part_of_speech || '').trim(),
      meaning_vi: String(v?.meaning_vi || '').trim(),
      example_sentence: String(v?.example_sentence || '').trim(),
      example_vi: String(v?.example_vi || '').trim(),
    }))
    .filter((v) => v.term && v.meaning_vi)
    .slice(0, 10);

  return {
    title: String(raw?.title || 'Bài học tương tác mới').trim(),
    subject: String(raw?.subject || 'Tổng hợp').trim(),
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
  const systemPrompt = `Bạn là Mavis — chuyên gia chuyển đổi tài liệu học tập thành bài tập tương tác chuẩn xác với cơ chế đối chiếu RAG (đọc hiểu bài đọc gốc + đối chiếu Answer Key trong tài liệu).
NHIỆM VỤ:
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
   - hints[0]: Gợi ý nấc 1 — chỉ ra từ loại, thì, từ nối hoặc quy tắc tư duy (KHÔNG lộ đáp án).
   - hints[1]: Gợi ý nấc 2 — tiết lộ chữ cái đầu tiên + nghĩa tiếng Việt thân thiện.
   - context_en: Viết lại CÂU HOÀN CHỈNH sau khi đã điền đáp án đúng, dùng dấu **...** để in đậm đúng từ/cụm từ đáp án (VD: "The project seemed impossible, yet the team **achieved** remarkable results.").
   - context_vi: Dịch nghĩa tiếng Việt tự nhiên, mượt mà của câu context_en đó.
   - analysis: Phân tích chi tiết tư duy làm bài bằng tiếng Việt gần gũi — BẮT BUỘC chỉ rõ dấu hiệu ngữ cảnh hoặc từ nối tương phản/nhân quả (như 'yet', 'however', 'although', 'because'...), xác định loại từ/thì cần điền, và trích dẫn trực tiếp câu hoặc cặp từ đồng nghĩa tương ứng trong bài đọc gốc/PDF (nếu có).
   - explanation_vi: Tóm gọn ngắn 1–2 câu để dùng cho Sổ tay lỗi sai.
5. BẢN DỊCH TOÀN BỘ ĐOẠN VĂN (passage_translation_vi):
   - Nếu section có đoạn văn/danh sách câu trong passage_or_content, BẮT BUỘC cung cấp bản dịch tiếng Việt hoàn chỉnh vào "passage_translation_vi", trong đó bôi đậm các từ vựng đáp án kèm từ gốc tiếng Anh trong ngoặc theo mẫu: **nghĩa tiếng Việt** (English word).
6. BÓC TÁCH BÀI ĐỌC GỐC, HỘP TỪ VỰNG CHO SẴN (WORD BANK) & TỪ VỰNG TRỌNG TÂM:
   - word_bank: Nếu tài liệu có khung "List of Words", "Word Bank", bảng/hộp danh sách từ cho sẵn để chọn điền vào chỗ trống, BẮT BUỘC trích xuất ĐẦY ĐỦ từng từ/cụm từ trong khung đó vào mảng "word_bank" (cả ở cấp worksheet lẫn cấp section tương ứng, giữ nguyên cả từ nhiễu không dùng đến!). Nếu bài không có hộp từ cho sẵn thì trả mảng rỗng [].
   - reading_passage_text: Trích xuất NGUYÊN VĂN toàn bộ bài đọc (Reading Passage) dạng chữ sạch đẹp từ ảnh/PDF/ngữ cảnh RAG (nếu bài có bài đọc hoặc đoạn văn dài), GIỮ NGUYÊN tiêu đề, ký hiệu đoạn (A, B, C...) và xuống dòng rõ ràng giữa các đoạn (\\n\\n). Nếu tài liệu là bài Reading có bài đọc ở trang lân cận trong ngữ cảnh RAG, hãy trích xuất trọn vẹn bài đọc đó vào reading_passage_text!
   - key_vocabulary: Chọn lọc 5–8 từ vựng / cụm từ học thuật hoặc quan trọng nhất trong bài đọc/bài tập kèm phiên âm chuẩn (IPA hoặc Pinyin), loại từ, nghĩa tiếng Việt sát ngữ cảnh và 1 câu ví dụ kèm dịch tiếng Việt.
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
      text: `Bạn là hệ thống đối chiếu RAG và giải thích chuyên sâu của MavisStudy.
NHIỆM VỤ KHI CHẤM ĐIỂM:
1. Đối chiếu TỪNG CÂU HỎI trong bài tập dưới đây với ĐOẠN VĂN GỐC và PHẦN ĐÁP ÁN (Answer Key) trích xuất từ tài liệu PDF/Word (nếu có).
2. Nếu tài liệu gốc có Answer Key, BẮT BUỘC sửa lại correct_answer khớp tuyệt đối 100% với Answer Key (không tự đoán khác đáp án sách!).
3. Với mỗi câu hỏi (item_id), tạo đầy đủ 3 trường giải thích chuyên sâu:
   - context_en: Câu hoàn chỉnh sau khi đã điền đáp án đúng, dùng **...** để in đậm từ/cụm từ điền.
   - context_vi: Dịch nghĩa tiếng Việt tự nhiên của câu đó.
   - analysis: Phân tích chi tiết tư duy làm bài (chỉ rõ các từ nối tương phản như 'yet', 'however', 'although'..., loại từ cần điền, và trích dẫn chính xác câu/từ đồng nghĩa tương ứng trong bài đọc gốc của tài liệu nếu có).
4. Với mỗi section có đoạn văn (passage_or_content), cung cấp "passage_translation_vi": bản dịch tiếng Việt hoàn chỉnh của cả đoạn văn, bôi đậm các từ vựng đáp án kèm từ gốc tiếng Anh trong ngoặc theo dạng **nghĩa tiếng Việt** (English word).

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
  const prompt = `Bạn là giáo viên chấm bài dịch / tự luận thân thiện của MavisStudy (môn: ${subject}).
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
      term: { type: SCHEMA_TYPE.STRING, description: 'Clean vocabulary word or phrase' },
      phonetic: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Accurate IPA phonetic transcription for English (e.g., "/ˈventʃər/") or Pinyin with tones for Chinese (e.g., "nǔ lì"). Empty string only if not a language term.',
      },
      part_of_speech: {
        type: SCHEMA_TYPE.STRING,
        description:
          'Part of speech in Vietnamese + abbreviation (e.g., "Động từ (v)", "Danh từ (n)", "Tính từ (adj)", "Trạng từ (adv)", "Cụm từ (phrase)")',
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
          'Original context sentence containing the word (cleaned neatly) if provided, or a natural example sentence',
      },
      example_vi: { type: SCHEMA_TYPE.STRING, description: 'Vietnamese translation of example_sentence' },
    },
    required: [
      'term',
      'phonetic',
      'part_of_speech',
      'meaning_vi',
      'explanation_vi',
      'example_sentence',
      'example_vi',
    ],
  };

  const prompt = `Người học vừa bôi đen từ / cụm từ: "${selectedText}"
Ngữ cảnh câu đang đọc trong bài "${worksheetTitle}": "${contextText.slice(0, 600)}"

Hãy trả về JSON đầy đủ cho Thẻ ghi nhớ (Flashcard):
1. phonetic: Phiên âm IPA chuẩn (nếu là tiếng Anh) hoặc Pinyin có dấu thanh (nếu là tiếng Trung).
2. part_of_speech: Loại từ chính xác trong ngữ cảnh câu này (VD: "Động từ (v)", "Danh từ (n)", "Tính từ (adj)", "Cụm động từ (phr. v)").
3. meaning_vi: Nghĩa tiếng Việt sát nhất với ngữ cảnh câu đang đọc (ngắn gọn, rõ ràng).
4. explanation_vi: 1–2 câu giải thích cách dùng bằng tiếng Việt đời thường, dễ nhớ.
5. example_sentence: Giữ lại câu ví dụ gốc đang đọc (chỉnh gọn sạch nếu bị dính ký hiệu ô trống) để người học nhớ đúng ngữ cảnh gốc.
6. example_vi: Dịch tiếng Việt mượt mà của câu ví dụ gốc đó.`;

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
  return parseJsonSafely(response.text);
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
            phonetic: {
              type: SCHEMA_TYPE.STRING,
              description: 'IPA for English or Pinyin with tones for Chinese',
            },
            part_of_speech: {
              type: SCHEMA_TYPE.STRING,
              description: 'Part of speech in Vietnamese (e.g., Động từ (v), Tính từ (adj))',
            },
            meaning_vi: { type: SCHEMA_TYPE.STRING, description: 'Clear Vietnamese meaning in context' },
            explanation_vi: { type: SCHEMA_TYPE.STRING, description: '1 concise Vietnamese usage tip' },
            example_sentence: { type: SCHEMA_TYPE.STRING, description: '1 short natural example sentence' },
            example_vi: { type: SCHEMA_TYPE.STRING, description: 'Vietnamese translation of example' },
          },
          required: [
            'term',
            'phonetic',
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

  const prompt = `Hãy dịch nghĩa tiếng Việt, tra phiên âm (IPA cho tiếng Anh hoặc Pinyin có dấu cho tiếng Trung), xác định loại từ và đặt 1 câu ví dụ ngắn gọn kèm dịch tiếng Việt cho từng từ/cụm từ sau trong bài học "${worksheetTitle}":

Danh sách từ cần xử lý: ${JSON.stringify(cleanTerms)}
${contextText ? `\nNgữ cảnh bài đọc (để dịch sát nghĩa nhất):\n${contextText.slice(0, 1800)}` : ''}

Trả về đủ đúng ${cleanTerms.length} mục theo thứ tự tương ứng trong mảng items.`;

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
        description: 'Detected subject in Vietnamese (e.g., Tiếng Anh, IELTS, Toán học, Ngữ pháp)',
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
    required: ['subject', 'units'],
  };

  const audioInstructionBlock =
    cleanAudioNames.length > 0
      ? `\n5. TỰ ĐỘNG GHÉP FILE NGHE AUDIO CHO TỪNG BÀI LISTENING (RẤT QUAN TRỌNG):
   - Thư mục cuốn sách có sẵn ${cleanAudioNames.length} file Audio sau (CHỈ ĐƯỢC chọn đúng tên chính xác từ danh sách này, TUYỆT ĐỐI không tự bịa tên khác):
     ${JSON.stringify(cleanAudioNames)}
   - Với mỗi đơn vị bài học dạng Listening / Nghe hiểu (VD: "Test 1 - Listening Section 1" hoặc "Test 1 - Listening"), hãy điền tên file MP3 khớp chính xác vào mảng "matched_audio_files" (VD: ["Test 1 - Section 1.mp3"] hoặc cả 4 section nếu buổi đó học trọn bài Listening).
   - Nếu đơn vị bài học đó là Reading, Writing, Speaking, Vocabulary, Grammar, Tapescript hoặc Answer Key (không phải bài nghe), BẮT BUỘC trả mảng rỗng [].
   - Nếu sách là dạng Cambridge IELTS có đủ Listening + Reading + Writing cho từng Test, hãy tách riêng buổi Listening khỏi buổi Reading để ghép file nghe thật chuẩn xác!`
      : '\n5. Không có danh sách file Audio đính kèm -> trả mảng rỗng [] cho trường matched_audio_files ở tất cả các đơn vị.';

  const parts = [
    {
      text: `Bạn là chuyên gia lập lộ trình học tập từ sách giáo trình của MavisStudy.
Thông tin cuốn sách PDF:
- Tên lộ trình / cuốn sách: "${bookTitle}"
- Tổng số trang PDF thực tế: ${totalPages} trang (đánh số từ trang 1 đến trang ${totalPages})
- Số buổi học dự kiến của học viên: ${targetSessions} buổi

NHIỆM VỤ:
1. Dựa vào Mục lục (10 trang đầu) và tiêu đề các trang dưới đây, hãy tách cuốn sách thành các đơn vị bài học (Unit / Chương / Test / Listening / Reading) hợp lý và tuần tự từ đầu đến cuối sách.
2. Mỗi đơn vị bài học phải có start_page và end_page nằm trong khoảng [1, ${totalPages}] với start_page <= end_page. Lưu ý: số trang in trên mục lục có thể lệch vài trang so với số trang PDF thực tế — hãy đối chiếu thêm tiêu đề các trang PDF để căn chỉnh chuẩn xác nhất.
3. Gợi ý số lượng đơn vị bài học nên nằm gần khoảng ${Math.min(Math.max(4, targetSessions), 40)} đơn vị (nếu sách có ít chương lớn thì chia theo các phần hợp lý trong chương; tránh tạo các đơn vị quá nhỏ chỉ 0 trang hoặc vượt quá ${totalPages}).
4. Viết summary ngắn gọn 1 câu bằng tiếng Việt tự nhiên, thân thiện.${audioInstructionBlock}`,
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
    units: cleanedUnits,
  };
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
