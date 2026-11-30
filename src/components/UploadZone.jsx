import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  FileText,
  ClipboardPaste,
  Sparkles,
  CheckCircle2,
  X,
  Plus,
  BookOpenCheck,
  Loader2,
  FileCheck2,
  ChevronDown,
  ChevronUp,
  Wand2,
  Headphones,
  Link2,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import {
  ACCEPTED_AUDIO_EXTENSIONS,
  isSupportedAudioFile,
  parseAudioLink,
} from '../utils/audioHelper';
import { saveAudioFileToDB, formatFileSize } from '../utils/indexedDbHelper';
import {
  ACCEPTED_EXTENSIONS,
  detectFileCategory,
  parseImageFile,
  extractClipboardImages,
  extractDocxText,
  loadPdfDocument,
  renderPdfThumbnails,
  renderSelectedPdfPages,
  extractFullPdfRagContext,
} from '../utils/fileParser';

const SCAN_MESSAGES = [
  'Mavis đang bật kính lúp X-Quang quét tài liệu & trích xuất ngữ cảnh RAG...',
  'Đang đối chiếu đoạn văn gốc và tìm phần Đáp án (Answer Key) trong tài liệu...',
  'Đang tạo các ô điền từ {{blank}}, phân tích tư duy chi tiết & bản dịch cả đoạn văn...',
  'Sắp xong rồi nè! Đang hoàn thiện giao diện bài tập tương tác...',
];

export default function UploadZone({
  hasApiKey,
  serverKeyConfigured,
  hasUserApiKey,
  activeDocument = null,
  onResumeActiveDocument,
  onOpenApiKeyModal,
  onGenerateWorksheet,
  onLoadDemo,
  onNotify,
  isProcessing,
}) {
  const [inputMode, setInputMode] = useState('file'); // 'file' | 'text'
  const [isDragging, setIsDragging] = useState(false);

  // Uploaded file states
  const [images, setImages] = useState([]);
  const [docxData, setDocxData] = useState(null); // { fileName, text }
  const [pastedText, setPastedText] = useState('');

  // PDF selector state
  const [pdfState, setPdfState] = useState(null); // { pdfDoc, fileName, numPages, thumbnails, selectedPages }
  const [loadingPdf, setLoadingPdf] = useState(false);

  // Optional Answer Key state
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [answerKeyImages, setAnswerKeyImages] = useState([]);
  const [answerKeyText, setAnswerKeyText] = useState('');

  // Optional Listening Audio state (Local MP3/M4A/WAV -> IndexedDB, or Google Drive / YouTube link)
  const [showAudioBox, setShowAudioBox] = useState(false);
  const [audioFile, setAudioFile] = useState(null);
  const [audioUrlInput, setAudioUrlInput] = useState('');

  // Scanning message rotation
  const [scanMsgIndex, setScanMsgIndex] = useState(0);

  const fileInputRef = useRef(null);
  const answerKeyInputRef = useRef(null);
  const audioFileInputRef = useRef(null);

  useEffect(() => {
    if (!isProcessing) {
      setScanMsgIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setScanMsgIndex((prev) => (prev + 1) % SCAN_MESSAGES.length);
    }, 2600);
    return () => clearInterval(timer);
  }, [isProcessing]);

  const handleFiles = useCallback(
    async (fileList, isForAnswerKey = false) => {
      const files = Array.from(fileList || []);
      if (!files.length) return;

      for (const file of files) {
        const category = detectFileCategory(file);
        if (category === 'unsupported') {
          onNotify?.(
            `Định dạng "${file.name}" chưa được hỗ trợ. Hãy chọn ảnh (PNG/JPG/WEBP), PDF hoặc Word (.docx) nhé!`,
            'error'
          );
          continue;
        }

        if (isForAnswerKey) {
          if (category === 'image') {
            const parsed = await parseImageFile(file);
            setAnswerKeyImages((prev) => [...prev, parsed].slice(0, 3));
            onNotify?.('Đã đính kèm ảnh đáp án!', 'success');
          } else if (category === 'docx') {
            try {
              const doc = await extractDocxText(file);
              setAnswerKeyText((prev) => (prev ? `${prev}\n\n${doc.text}` : doc.text));
              onNotify?.(`Đã đọc đáp án từ ${file.name}!`, 'success');
            } catch (err) {
              onNotify?.(err.message, 'error');
            }
          } else if (category === 'pdf') {
            try {
              const info = await loadPdfDocument(file);
              const rendered = await renderSelectedPdfPages(info.pdfDoc, [1]);
              setAnswerKeyImages((prev) =>
                [
                  ...prev,
                  {
                    id: `ak_pdf_${Date.now()}`,
                    name: `${file.name} (Trang 1)`,
                    dataUrl: rendered.images[0],
                  },
                ].slice(0, 3)
              );
              if (rendered.extractedText) {
                setAnswerKeyText((prev) =>
                  prev ? `${prev}\n\n${rendered.extractedText}` : rendered.extractedText
                );
              }
              onNotify?.(`Đã đính kèm trang 1 của PDF đáp án "${file.name}"!`, 'success');
            } catch (err) {
              onNotify?.(err.message, 'error');
            }
          }
          continue;
        }

        // Main document upload
        if (category === 'image') {
          setInputMode('file');
          setPdfState(null);
          setDocxData(null);
          const parsed = await parseImageFile(file);
          setImages((prev) => [...prev, parsed].slice(0, 4));
          onNotify?.(`Đã thêm ảnh "${parsed.name}"!`, 'success');
        } else if (category === 'docx') {
          try {
            setInputMode('file');
            setPdfState(null);
            setImages([]);
            const doc = await extractDocxText(file);
            setDocxData(doc);
            onNotify?.(`Đã đọc xong file Word "${doc.fileName}"!`, 'success');
          } catch (err) {
            onNotify?.(err.message, 'error');
          }
        } else if (category === 'pdf') {
          try {
            setInputMode('file');
            setImages([]);
            setDocxData(null);
            setLoadingPdf(true);
            const info = await loadPdfDocument(file);
            const thumbnails = await renderPdfThumbnails(info.pdfDoc, 24);
            setPdfState({
              ...info,
              thumbnails,
              selectedPages: [1],
            });
            onNotify?.(
              `Đã mở PDF "${info.fileName}" (${info.numPages} trang). Chọn 1–3 trang để chuyển đổi nhé!`,
              'success'
            );
          } catch (err) {
            onNotify?.(err.message, 'error');
          } finally {
            setLoadingPdf(false);
          }
        }
      }
    },
    [onNotify]
  );

  // Global Ctrl+V instant paste anywhere on Upload screen
  useEffect(() => {
    const onPaste = async (e) => {
      if (isProcessing) return;
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      const isTypingInInput =
        activeTag === 'textarea' ||
        (activeTag === 'input' && document.activeElement?.type === 'text');

      const { images: pastedImgs, text } = await extractClipboardImages(e.clipboardData);

      if (pastedImgs.length > 0) {
        e.preventDefault();
        setInputMode('file');
        setPdfState(null);
        setDocxData(null);
        setImages((prev) => [...prev, ...pastedImgs].slice(0, 4));
        onNotify?.('Đã dán ảnh chụp màn hình thành công (Ctrl + V)! ✨', 'success');
      } else if (text && text.trim().length > 20 && !isTypingInInput) {
        e.preventDefault();
        setInputMode('text');
        setPastedText(text.trim());
        onNotify?.('Đã dán văn bản bài tập từ khay nhớ tạm!', 'success');
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isProcessing, onNotify]);

  const togglePdfPage = (pageNum) => {
    setPdfState((prev) => {
      if (!prev) return prev;
      const exists = prev.selectedPages.includes(pageNum);
      if (exists) {
        if (prev.selectedPages.length === 1) {
          onNotify?.('Bạn cần chọn ít nhất 1 trang PDF nhé!', 'info');
          return prev;
        }
        return {
          ...prev,
          selectedPages: prev.selectedPages.filter((p) => p !== pageNum),
        };
      }
      if (prev.selectedPages.length >= 3) {
        onNotify?.('Mỗi lần chuyển đổi nên chọn tối đa 3 trang để AI giữ bố cục chuẩn xác nhất!', 'info');
        return prev;
      }
      return {
        ...prev,
        selectedPages: [...prev.selectedPages, pageNum].sort((a, b) => a - b),
      };
    });
  };

  const hasContentReady =
    inputMode === 'text'
      ? pastedText.trim().length >= 10
      : images.length > 0 || Boolean(docxData) || Boolean(pdfState);

  const handleSubmit = async () => {
    if (!hasContentReady) {
      onNotify?.('Hãy tải lên ảnh/PDF/Word, nhấn Ctrl+V dán ảnh, hoặc nhập văn bản bài tập trước nhé!', 'info');
      return;
    }

    let finalImages = [];
    let finalText = '';
    let sourcePreview = null;
    let ragContext = null;

    if (inputMode === 'text') {
      finalText = pastedText.trim();
      sourcePreview = {
        type: 'text',
        fileName: 'Văn bản dán trực tiếp',
        images: [],
        text: finalText,
      };
      ragContext = {
        fullText: finalText,
        passageContext: finalText,
        answerKeyContext: '',
      };
    } else if (pdfState) {
      try {
        const [rendered, extractedRag] = await Promise.all([
          renderSelectedPdfPages(pdfState.pdfDoc, pdfState.selectedPages),
          extractFullPdfRagContext(pdfState.pdfDoc, pdfState.selectedPages),
        ]);
        finalImages = rendered.images;
        finalText = rendered.extractedText;
        ragContext = extractedRag;
        sourcePreview = {
          type: 'pdf',
          fileName: `${pdfState.fileName} (Trang ${pdfState.selectedPages.join(', ')})`,
          images: rendered.images,
          text: rendered.extractedText,
        };
      } catch (err) {
        onNotify?.(err.message || 'Không thể kết xuất trang PDF đã chọn.', 'error');
        return;
      }
    } else if (docxData) {
      finalText = docxData.text;
      sourcePreview = {
        type: 'docx',
        fileName: docxData.fileName,
        images: [],
        text: docxData.text,
      };
      ragContext = {
        fullText: docxData.text,
        passageContext: docxData.text,
        answerKeyContext: '',
      };
    } else if (images.length > 0) {
      finalImages = images.map((i) => i.dataUrl);
      sourcePreview = {
        type: 'image',
        fileName: images.length === 1 ? images[0].name : `${images.length} trang ảnh bài tập`,
        images: finalImages,
        text: '',
      };
    }

    let audioAttachment = null;
    if (audioFile) {
      try {
        const audioId = `audio_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const saved = await saveAudioFileToDB(audioId, audioFile, audioFile.name);
        audioAttachment = {
          kind: 'idb',
          sourceType: 'local',
          audioId: saved.audioId,
          fileName: saved.fileName,
          fileSize: saved.fileSize,
        };
      } catch (err) {
        onNotify?.(err?.message || 'Không thể lưu file nghe vào IndexedDB.', 'error');
        return;
      }
    } else if (audioUrlInput.trim()) {
      const parsedAudio = parseAudioLink(audioUrlInput.trim());
      if (!parsedAudio) {
        onNotify?.(
          'Link file nghe chưa hợp lệ. Hãy kiểm tra lại link Google Drive / YouTube hoặc bỏ trống nhé!',
          'error'
        );
        return;
      }
      audioAttachment = parsedAudio;
    }

    await onGenerateWorksheet({
      images: finalImages,
      textContent: finalText,
      answerKeyImages: answerKeyImages.map((i) => i.dataUrl),
      answerKeyText: answerKeyText.trim(),
      sourcePreview,
      ragContext,
      audioAttachment,
    });
  };

  const clearUploads = () => {
    setImages([]);
    setDocxData(null);
    setPdfState(null);
    setPastedText('');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 pb-20 pt-4">
      {/* Quick-Resume Strip if user has an active exercise open */}
      {activeDocument?.worksheet && onResumeActiveDocument && (
        <div className="mb-4 rounded-2xl bg-gradient-to-r from-[#EEFAF5] via-[#FFFDF5] to-[#FCE8EA]/80 border-2 border-[#A8E6CF] px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm animate-pop-in">
          <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm font-extrabold text-[#5C4033]">
            <BookOpenCheck className="w-4 h-4 text-[#265C46] shrink-0" />
            <span className="truncate">
              Bài đang mở: <strong>{activeDocument.worksheet.title}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={onResumeActiveDocument}
            className="btn-sage px-3.5 py-1.5 text-xs shrink-0"
          >
            Quay lại làm tiếp →
          </button>
        </div>
      )}

      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFF8E3] via-[#FFFDF5] to-[#FCE8EA] border-2 border-[#F0DEC9] p-6 md:p-8 mb-6 shadow-soft">
        <div className="flex flex-col md:flex-row items-center gap-6">
          <div className="shrink-0 animate-float-slow">
            <MavisMascot size={86} mood={isProcessing ? 'thinking' : 'happy'} />
          </div>
          <div className="flex-1 text-center md:text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FADADD]/80 text-[#5C4033] text-xs font-extrabold tracking-wide mb-2.5 border border-[#EAB8BF]">
              <Sparkles className="w-3.5 h-3.5 text-[#D97A87]" />
              HỌC TẬP TƯƠNG TÁC CÙNG TRỢ LÝ MAVIS
            </div>
            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-[#5C4033] leading-tight">
              Biến ảnh chụp, PDF & Word thành{' '}
              <span className="inline-block bg-[#FFE28A]/80 px-2.5 py-0.5 rounded-xl">
                bài tập tương tác
              </span>{' '}
              chỉ trong 1 chạm!
            </h1>
            <p className="text-[#7D5D4E] text-sm sm:text-base mt-2.5 max-w-2xl leading-relaxed">
              Giữ nguyên bố cục bài gốc, tự động biến chỗ trống thành ô điền từ trực tiếp, gợi ý 3 nấc thông minh, chấm điểm tức thì và lưu lỗi sai vào sổ tay riêng.
            </p>
          </div>
          <div className="shrink-0 flex flex-col gap-2 w-full md:w-auto">
            <button
              type="button"
              onClick={onLoadDemo}
              disabled={isProcessing}
              className="btn-butter px-4 py-3 text-sm w-full md:w-auto"
            >
              <Wand2 className="w-4 h-4" />
              Chơi thử Đề Mẫu ngay
            </button>
          </div>
        </div>
      </div>

      {/* Main Input Card */}
      <div className="card-pastel p-5 sm:p-7 relative">
        {/* Scanning Overlay */}
        {isProcessing && (
          <div className="absolute inset-0 z-20 rounded-2xl bg-[#FFFDF5]/92 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-pop-in">
            <div className="relative mb-4">
              <div className="w-24 h-24 rounded-full bg-[#FADADD]/70 animate-ping absolute inset-0" />
              <MavisMascot size={96} mood="thinking" className="relative z-10 animate-wiggle" />
            </div>
            <h3 className="font-display text-xl font-bold text-[#5C4033] mb-2">
              Đang hô biến tài liệu...
            </h3>
            <p className="text-[#7D5D4E] font-semibold max-w-md text-sm sm:text-base min-h-[48px]">
              {SCAN_MESSAGES[scanMsgIndex]}
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs font-bold text-[#8C6D5D] bg-[#FFF3CC] px-4 py-2 rounded-full border border-[#F2D57E]">
              <Loader2 className="w-4 h-4 animate-spin text-[#C48B14]" />
              Mavis AI đang phân tích tài liệu thành cấu trúc JSON chuẩn xác
            </div>
          </div>
        )}

        {/* Mode Switch Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="inline-flex bg-[#FFF8E3] p-1.5 rounded-2xl border border-[#EFE2D2]">
            <button
              type="button"
              onClick={() => setInputMode('file')}
              className={`px-4 py-2 rounded-xl text-sm font-extrabold transition-all flex items-center gap-2 ${
                inputMode === 'file'
                  ? 'bg-white text-[#5C4033] shadow-sm border border-[#EFE2D2]'
                  : 'text-[#8C6D5D] hover:text-[#5C4033]'
              }`}
            >
              <UploadCloud className="w-4 h-4" />
              Ảnh / PDF / Word
            </button>
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`px-4 py-2 rounded-xl text-sm font-extrabold transition-all flex items-center gap-2 ${
                inputMode === 'text'
                  ? 'bg-white text-[#5C4033] shadow-sm border border-[#EFE2D2]'
                  : 'text-[#8C6D5D] hover:text-[#5C4033]'
              }`}
            >
              <FileText className="w-4 h-4" />
              Dán văn bản bài tập
            </button>
          </div>

          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#7D5D4E] bg-[#FCE8EA] px-3.5 py-2 rounded-xl border border-[#F3C8CE]">
            <ClipboardPaste className="w-4 h-4 text-[#D26A78]" />
            Mẹo nhanh: Chụp màn hình rồi nhấn{' '}
            <kbd className="px-1.5 py-0.5 bg-white rounded-md border border-[#E5B8BF] text-[#5C4033] font-extrabold">
              Ctrl + V
            </kbd>{' '}
            ở bất cứ đâu!
          </div>
        </div>

        {/* Mode 1: File Upload / Drag & Drop / Paste */}
        {inputMode === 'file' ? (
          <div>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files, false);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-3xl border-2 border-dashed transition-all p-7 sm:p-10 text-center ${
                isDragging
                  ? 'border-[#E88D99] bg-[#FCE8EA]/80 scale-[1.01]'
                  : 'border-[#DEC9B3] bg-[#FFFDF5] hover:bg-[#FFF8E3]/70 hover:border-[#CCA98A]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_EXTENSIONS}
                multiple
                className="hidden"
                onChange={(e) => {
                  handleFiles(e.target.files, false);
                  e.target.value = '';
                }}
              />

              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#FADADD] border-2 border-[#EAB8BF] flex items-center justify-center shadow-tactile-pink">
                <UploadCloud className="w-8 h-8 text-[#5C4033]" />
              </div>

              <h2 className="font-display text-lg sm:text-xl font-bold text-[#5C4033]">
                Kéo thả tài liệu vào đây, bấm để chọn file, hoặc nhấn Ctrl + V
              </h2>
              <p className="text-sm text-[#8C6D5D] mt-1.5">
                Hỗ trợ ảnh chụp trang sách (<span className="font-bold">PNG, JPG, WEBP</span>), file{' '}
                <span className="font-bold">PDF</span> nhiều trang & tài liệu Word{' '}
                <span className="font-bold">.docx</span>
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs font-bold text-[#7D5D4E]">
                <span className="px-3 py-1 rounded-full bg-white border border-[#EFE2D2] inline-flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#E08A95]" /> Tối đa 4 ảnh/lần
                </span>
                <span className="px-3 py-1 rounded-full bg-white border border-[#EFE2D2] inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#52B788]" /> Chọn 1–3 trang PDF
                </span>
                <span className="px-3 py-1 rounded-full bg-white border border-[#EFE2D2] inline-flex items-center gap-1.5">
                  <BookOpenCheck className="w-3.5 h-3.5 text-[#D9A526]" /> Đọc trực tiếp .docx
                </span>
              </div>
            </div>

            {/* Loading PDF thumbnails */}
            {loadingPdf && (
              <div className="mt-5 p-5 rounded-2xl bg-[#FFF8E3] border border-[#F1DFB5] flex items-center justify-center gap-3 text-sm font-bold text-[#5C4033]">
                <Loader2 className="w-5 h-5 animate-spin text-[#D9A526]" />
                Đang tạo ảnh thu nhỏ các trang PDF để bạn lựa chọn...
              </div>
            )}

            {/* Uploaded Images Preview */}
            {images.length > 0 && (
              <div className="mt-5 p-4 rounded-2xl bg-[#FFF8E3]/70 border-2 border-[#EFE2D2]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-extrabold text-[#5C4033] flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#D97A87]" />
                    Đã sẵn sàng {images.length} trang ảnh
                  </span>
                  <div className="flex items-center gap-2">
                    {images.length < 4 && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs font-extrabold text-[#5C4033] bg-white hover:bg-[#FADADD]/40 px-3 py-1.5 rounded-xl border border-[#E5D4C0] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Thêm ảnh
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearUploads}
                      className="text-xs font-bold text-[#B93440] hover:underline px-2 py-1"
                    >
                      Xóa hết
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {images.map((img, idx) => (
                    <div
                      key={img.id}
                      className="relative group rounded-2xl overflow-hidden border-2 border-[#E5D4C0] bg-white aspect-[3/4]"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 left-1.5 bg-[#5C4033]/85 text-[#FFFDF5] text-[11px] font-bold px-2 py-0.5 rounded-lg">
                        Trang {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-[#FF8B94] text-white flex items-center justify-center shadow hover:bg-[#EB5E6A]"
                        title="Xóa ảnh này"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PDF Page Selector */}
            {pdfState && (
              <div className="mt-5 p-4 sm:p-5 rounded-2xl bg-[#FFF8E3]/80 border-2 border-[#EFE2D2]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#5C4033] flex items-center gap-2">
                      <FileCheck2 className="w-4 h-4 text-[#2E7D5E]" />
                      {pdfState.fileName} ({pdfState.numPages} trang)
                    </h3>
                    <p className="text-xs text-[#7D5D4E] mt-0.5">
                      Nhấn chọn từ 1 đến 3 trang bạn muốn làm bài (đang chọn trang:{' '}
                      <span className="font-extrabold text-[#5C4033]">
                        {pdfState.selectedPages.join(', ')}
                      </span>
                      ) —{' '}
                      <span className="text-[#265C46] font-extrabold">
                        RAG tự động đọc cả đoạn văn gốc &amp; đáp án cuối file PDF để đối chiếu!
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearUploads}
                    className="text-xs font-bold text-[#B93440] bg-white px-3 py-1.5 rounded-xl border border-[#FFD9DC] hover:bg-[#FFF0F1]"
                  >
                    Đổi file khác
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-80 overflow-y-auto pr-1">
                  {pdfState.thumbnails.map((thumb) => {
                    const selected = pdfState.selectedPages.includes(thumb.pageNumber);
                    return (
                      <button
                        type="button"
                        key={thumb.pageNumber}
                        onClick={() => togglePdfPage(thumb.pageNumber)}
                        className={`relative rounded-2xl overflow-hidden border-2 transition-all text-left bg-white ${
                          selected
                            ? 'border-[#5CC49E] ring-2 ring-[#A8E6CF] scale-[0.99]'
                            : 'border-[#E5D4C0] hover:border-[#CCA98A] opacity-85 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={thumb.thumbUrl}
                          alt={`Trang ${thumb.pageNumber}`}
                          className="w-full aspect-[3/4] object-cover"
                        />
                        <div
                          className={`px-2 py-1.5 text-xs font-extrabold flex items-center justify-between ${
                            selected ? 'bg-[#D4F5E6] text-[#265C46]' : 'bg-[#FFFDF5] text-[#5C4033]'
                          }`}
                        >
                          <span>Trang {thumb.pageNumber}</span>
                          {selected && <CheckCircle2 className="w-4 h-4 text-[#2E7D5E]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {pdfState.numPages > 24 && (
                  <p className="text-xs text-[#8C6D5D] mt-2 italic">
                    * Đang hiển thị trước 24 trang đầu tiên của file PDF để tối ưu tốc độ trình duyệt.
                  </p>
                )}
              </div>
            )}

            {/* DOCX Preview */}
            {docxData && (
              <div className="mt-5 p-4 rounded-2xl bg-[#EEFAF5] border-2 border-[#A8E6CF]">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 font-extrabold text-sm text-[#265C46]">
                    <FileCheck2 className="w-4 h-4" />
                    Đã trích xuất Word: {docxData.fileName}
                  </div>
                  <button
                    type="button"
                    onClick={clearUploads}
                    className="text-xs font-bold text-[#B93440] hover:underline"
                  >
                    Xóa file
                  </button>
                </div>
                <pre className="text-xs sm:text-sm text-[#5C4033] bg-white/90 rounded-xl p-3 max-h-48 overflow-y-auto whitespace-pre-wrap font-sans border border-[#C6EEDB]">
                  {docxData.text.slice(0, 1400)}
                  {docxData.text.length > 1400 ? '\n... (còn nữa)' : ''}
                </pre>
              </div>
            )}
          </div>
        ) : (
          /* Mode 2: Paste Raw Text */
          <div>
            <label className="block text-sm font-extrabold text-[#5C4033] mb-2">
              Dán trực tiếp đề bài, đoạn văn đục lỗ hoặc câu hỏi trắc nghiệm vào đây:
            </label>
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={8}
              placeholder={`Ví dụ:\n1. She usually _____ (go) to the library on Saturdays.\n2. If it _____ (rain) tomorrow, we will stay at home.\n3. Choose the best answer:\n   What is the capital of Japan?\n   A. Seoul  B. Tokyo  C. Kyoto  D. Osaka`}
              className="w-full rounded-2xl border-2 border-[#E5D4C0] bg-[#FFFDF5] p-4 text-sm sm:text-base text-[#5C4033] placeholder-[#B09788] focus:outline-none focus:border-[#E8B4BA] focus:bg-white transition-all"
            />
          </div>
        )}

        {/* Optional Answer Key Attachment */}
        <div className="mt-5 rounded-2xl border-2 border-[#EFE2D2] bg-[#FFFDF5] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAnswerKey((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#FFF8E3]/60 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-xl bg-[#FADADD] flex items-center justify-center text-sm">
                🔑
              </span>
              <div>
                <span className="text-sm font-extrabold text-[#5C4033]">
                  Đính kèm Đáp án gốc (Tùy chọn)
                </span>
                <p className="text-xs text-[#8C6D5D]">
                  Không bắt buộc — nếu bỏ trống, Mavis AI sẽ tự động giải và kiểm chứng đáp án giúp bạn!
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {(answerKeyImages.length > 0 || answerKeyText.trim()) && (
                <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46]">
                  Đã đính kèm
                </span>
              )}
              {showAnswerKey ? (
                <ChevronUp className="w-5 h-5 text-[#8C6D5D]" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[#8C6D5D]" />
              )}
            </div>
          </button>

          {showAnswerKey && (
            <div className="p-4 border-t border-[#EFE2D2] bg-white space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => answerKeyInputRef.current?.click()}
                  className="btn-cream px-3.5 py-2 text-xs"
                >
                  <UploadCloud className="w-4 h-4" />
                  Tải ảnh / PDF / Word đáp án
                </button>
                <input
                  ref={answerKeyInputRef}
                  type="file"
                  accept={ACCEPTED_EXTENSIONS}
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleFiles(e.target.files, true);
                    e.target.value = '';
                  }}
                />
                {answerKeyImages.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {answerKeyImages.map((img) => (
                      <div
                        key={img.id}
                        className="inline-flex items-center gap-1.5 bg-[#FCE8EA] px-2.5 py-1 rounded-xl text-xs font-bold text-[#5C4033] border border-[#F2C6CD]"
                      >
                        <img
                          src={img.dataUrl}
                          alt={img.name}
                          className="w-5 h-5 rounded object-cover"
                        />
                        <span className="max-w-[140px] truncate">{img.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setAnswerKeyImages((prev) => prev.filter((i) => i.id !== img.id))
                          }
                          className="text-[#B93440] hover:scale-110"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <textarea
                value={answerKeyText}
                onChange={(e) => setAnswerKeyText(e.target.value)}
                rows={2}
                placeholder="Hoặc dán nhanh chuỗi đáp án vào đây (VD: 1. goes, 2. reading, 3. B, 4. A...)"
                className="w-full rounded-xl border border-[#E5D4C0] bg-[#FFFDF5] p-3 text-xs sm:text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
              />
            </div>
          )}
        </div>

        {/* Optional Listening Audio Attachment (MP3/M4A/WAV -> IndexedDB or Drive/YouTube Link) */}
        <div className="mt-4 rounded-2xl border-2 border-[#EFE2D2] bg-[#FFFDF5] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAudioBox((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#FFF8E3]/60 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-xl bg-[#FFF3CC] border border-[#F2D57E] flex items-center justify-center text-sm shrink-0">
                <Headphones className="w-4 h-4 text-[#5C4033]" />
              </span>
              <div>
                <span className="text-sm font-extrabold text-[#5C4033]">
                  Thêm file nghe (MP3/M4A/WAV) hoặc dán link Google Drive / YouTube (Tùy chọn)
                </span>
                <p className="text-xs text-[#8C6D5D]">
                  Chỉ cần dùng khi làm bài Listening — file tải từ máy được lưu gọn trong IndexedDB!
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {(audioFile || audioUrlInput.trim()) && (
                <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46]">
                  Đã gắn audio
                </span>
              )}
              {showAudioBox ? (
                <ChevronUp className="w-5 h-5 text-[#8C6D5D]" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[#8C6D5D]" />
              )}
            </div>
          </button>

          {showAudioBox && (
            <div className="p-4 border-t border-[#EFE2D2] bg-white space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  className="btn-pink px-3.5 py-2 text-xs"
                >
                  <Headphones className="w-4 h-4" />
                  Chọn file MP3 / M4A / WAV từ máy
                </button>
                <input
                  ref={audioFileInputRef}
                  type="file"
                  accept={ACCEPTED_AUDIO_EXTENSIONS}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (!isSupportedAudioFile(f)) {
                        onNotify?.('Vui lòng chọn file âm thanh MP3, M4A hoặc WAV nhé!', 'error');
                      } else {
                        setAudioFile(f);
                        setAudioUrlInput('');
                        onNotify?.(`Đã gắn file nghe "${f.name}" (${formatFileSize(f.size)})! 🎧`, 'success');
                      }
                    }
                    e.target.value = '';
                  }}
                />

                {audioFile && (
                  <div className="inline-flex items-center gap-2 bg-[#EEFAF5] px-3 py-1.5 rounded-xl text-xs font-extrabold text-[#265C46] border border-[#A8E6CF]">
                    <Headphones className="w-3.5 h-3.5 shrink-0" />
                    <span className="max-w-[200px] truncate">{audioFile.name}</span>
                    <span className="opacity-75">({formatFileSize(audioFile.size)})</span>
                    <button
                      type="button"
                      onClick={() => setAudioFile(null)}
                      className="text-[#B93440] hover:scale-110"
                      title="Gỡ file nghe"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-[#9B7B6B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={audioUrlInput}
                    onChange={(e) => {
                      setAudioUrlInput(e.target.value);
                      if (e.target.value.trim()) setAudioFile(null);
                    }}
                    placeholder="Hoặc dán link Google Drive (tự chuyển sang phát trực tiếp) / link YouTube..."
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-[#E5D4C0] bg-[#FFFDF5] text-xs sm:text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                  />
                </div>
                {(() => {
                  const previewParsed = audioUrlInput.trim()
                    ? parseAudioLink(audioUrlInput.trim())
                    : null;
                  if (!previewParsed) return null;
                  return (
                    <div className="mt-1.5 text-[11px] font-extrabold text-[#265C46] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      {previewParsed.sourceType === 'gdrive'
                        ? 'Đã nhận diện link Google Drive — tự động chuyển sang uc?export=download để phát trực tiếp!'
                        : previewParsed.sourceType === 'youtube'
                          ? 'Đã nhận diện link YouTube — sẽ ghim trình phát ngay trên đầu bài nghe!'
                          : 'Đã nhận diện link âm thanh trực tuyến!'}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>

        {/* Submit CTA */}
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs sm:text-sm text-[#8C6D5D]">
            <span className="inline-flex items-center gap-1.5 text-[#2E7D5E] font-bold">
              <CheckCircle2 className="w-4 h-4" />
              {hasUserApiKey
                ? 'Trợ lý AI Mavis đã sẵn sàng (dùng Key cá nhân dự phòng)!'
                : 'Trợ lý AI Mavis đã tích hợp sẵn — tải tài liệu lên là dùng ngay!'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isProcessing || !hasContentReady}
            className="btn-pink px-7 py-3.5 text-base w-full sm:w-auto"
          >
            <Sparkles className="w-5 h-5" />
            Biến thành bài tập tương tác ngay!
          </button>
        </div>
      </div>

      {/* 3 Quick Feature Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
        <div className="card-pastel p-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF3CC] flex items-center justify-center text-lg shrink-0 border border-[#F2D57E]">
            🔍
          </div>
          <div>
            <h4 className="font-extrabold text-sm text-[#5C4033]">Chế độ X-Quang song song</h4>
            <p className="text-xs text-[#8C6D5D] mt-0.5 leading-relaxed">
              Vừa xem tài liệu gốc bên trái, vừa điền trực tiếp vào từng ô trống bên phải.
            </p>
          </div>
        </div>
        <div className="card-pastel p-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EEFAF5] flex items-center justify-center text-lg shrink-0 border border-[#A8E6CF]">
            💡
          </div>
          <div>
            <h4 className="font-extrabold text-sm text-[#5C4033]">Bơm gợi ý 3 nấc thông minh</h4>
            <p className="text-xs text-[#8C6D5D] mt-0.5 leading-relaxed">
              Bí câu nào bấm đèn pin: Gợi ý ngữ pháp → Chữ cái đầu + nghĩa → Hiện đáp án.
            </p>
          </div>
        </div>
        <div className="card-pastel p-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FCE8EA] flex items-center justify-center text-lg shrink-0 border border-[#FADADD]">
            ✨
          </div>
          <div>
            <h4 className="font-extrabold text-sm text-[#5C4033]">Bôi đen → Thẻ ghi nhớ</h4>
            <p className="text-xs text-[#8C6D5D] mt-0.5 leading-relaxed">
              Bôi đen bất kỳ từ vựng nào trong bài để dịch nhanh 2 câu và lưu thành Flashcard.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
