import LZString from 'lz-string';
import { normalizeWorksheet } from '../services/geminiService.js';

export function buildSharedQuizUrl(exerciseData) {
  if (!exerciseData) {
    throw new Error('Không có dữ liệu bài tập để chia sẻ.');
  }
  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(exerciseData));
  return `${window.location.origin}/?quiz=${compressed}`;
}

export function parseSharedQuizFromUrl(searchString = window.location.search) {
  try {
    const params = new URLSearchParams(searchString);
    const quizParam = params.get('quiz');
    if (!quizParam || !quizParam.trim()) return null;

    const decompressed = LZString.decompressFromEncodedURIComponent(quizParam.trim());
    if (!decompressed) {
      return {
        error: 'Đường link bài tập không hợp lệ hoặc đã bị cắt bớt ký tự. Bạn hãy xin lại link đầy đủ từ giáo viên nhé!',
      };
    }

    const parsed = JSON.parse(decompressed);
    const worksheet = normalizeWorksheet(parsed);

    if (!worksheet.sections || worksheet.sections.length === 0) {
      return {
        error: 'Link bài tập không chứa câu hỏi hợp lệ. Vui lòng kiểm tra lại đường dẫn nhé!',
      };
    }

    // Generate a deterministic short ID so the student's progress persists on refresh
    let hash = 0;
    for (let i = 0; i < quizParam.length; i++) {
      hash = (hash * 31 + quizParam.charCodeAt(i)) | 0;
    }
    const stableId = `shared_quiz_${Math.abs(hash).toString(36)}`;

    return {
      stableId,
      worksheet,
    };
  } catch {
    return {
      error: 'Không thể giải nén bài tập từ đường link này. Link có thể đã bị thiếu ký tự khi sao chép.',
    };
  }
}

export async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
