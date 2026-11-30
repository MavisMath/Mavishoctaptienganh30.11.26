import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const ACCEPTED_EXTENSIONS = '.jpg,.jpeg,.png,.webp,.pdf,.docx';

export function detectFileCategory(file) {
  if (!file) return 'unsupported';
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();

  if (
    type.startsWith('image/') ||
    /\.(png|jpe?g|webp)$/i.test(name)
  ) {
    return 'image';
  }
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    name.endsWith('.docx')
  ) {
    return 'docx';
  }
  return 'unsupported';
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp tin. Vui lòng thử lại.'));
    reader.readAsDataURL(file);
  });
}

export function optimizeImageDataUrl(dataUrl, maxWidth = 1500, quality = 0.82) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width <= maxWidth && height <= maxWidth) {
          resolve(dataUrl);
          return;
        }
        const ratio = Math.min(maxWidth / width, maxWidth / height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function parseImageFile(file) {
  const raw = await fileToDataUrl(file);
  const optimized = await optimizeImageDataUrl(raw);
  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name || `Anh_dan_${new Date().toLocaleTimeString('vi-VN')}.png`,
    dataUrl: optimized,
  };
}

export async function extractClipboardImages(clipboardData) {
  if (!clipboardData) return { images: [], text: '' };

  const items = Array.from(clipboardData.items || []);
  const imageFiles = [];

  for (const item of items) {
    if (item.type && item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) imageFiles.push(file);
    }
  }

  if (imageFiles.length > 0) {
    const parsedImages = [];
    for (const file of imageFiles) {
      parsedImages.push(await parseImageFile(file));
    }
    return { images: parsedImages, text: '' };
  }

  const text = clipboardData.getData('text/plain') || '';
  return { images: [], text };
}

export async function extractDocxText(file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = (result.value || '').replace(/\r\n/g, '\n').trim();
    if (!text) {
      throw new Error('File Word này không chứa văn bản đọc được (có thể chỉ chứa hình ảnh).');
    }
    return {
      fileName: file.name,
      text,
    };
  } catch (err) {
    throw new Error(
      err?.message || 'Không thể đọc file .docx này. Hãy kiểm tra lại định dạng Word (.docx) nhé!'
    );
  }
}

export async function loadPdfDocument(file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    return {
      pdfDoc,
      numPages: pdfDoc.numPages,
      fileName: file.name,
    };
  } catch (err) {
    console.error('[fileParser] PDF load error:', err);
    throw new Error(
      'Không thể mở file PDF này. File có thể bị hỏng hoặc được đặt mật khẩu bảo vệ.'
    );
  }
}

export async function renderPdfPageToImage(pdfDoc, pageNumber, scale = 0.45, format = 'image/jpeg') {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = viewport.width;
  canvas.height = viewport.height;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas.toDataURL(format, 0.82);
}

export async function renderPdfThumbnails(pdfDoc, maxPages = 24) {
  const total = Math.min(pdfDoc.numPages, maxPages);
  const thumbnails = [];
  for (let i = 1; i <= total; i++) {
    const thumbUrl = await renderPdfPageToImage(pdfDoc, i, 0.42, 'image/jpeg');
    thumbnails.push({
      pageNumber: i,
      thumbUrl,
    });
  }
  return thumbnails;
}

export async function renderSelectedPdfPages(pdfDoc, pageNumbers = [1]) {
  const sorted = [...pageNumbers].sort((a, b) => a - b);
  const renderedImages = [];
  const extractedTexts = [];

  for (const pageNum of sorted) {
    const highResUrl = await renderPdfPageToImage(pdfDoc, pageNum, 1.65, 'image/jpeg');
    renderedImages.push(highResUrl);

    try {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item) => item.str).join(' ').trim();
      if (pageText) {
        extractedTexts.push(`[Trang ${pageNum}]\n${pageText}`);
      }
    } catch {
      // Text layer extraction is optional; visual scan covers scanned PDFs
    }
  }

  return {
    images: renderedImages,
    extractedText: extractedTexts.join('\n\n'),
  };
}
