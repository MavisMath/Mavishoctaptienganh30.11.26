import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  FileText,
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
  KeyRound,
  ArrowRight,
  Camera,
} from 'lucide-react';
import ThamieLogo from './ThamieLogo';
import Tooltip, { InfoTooltip } from './Tooltip';
import { useLanguage } from '../context/LanguageContext';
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
  'Trợ lý Mavis AI đang quét tài liệu & trích xuất ngữ cảnh bài đọc...',
  'Trợ lý Mavis AI đang đối chiếu đoạn văn gốc và tìm phần Đáp án (Answer Key)...',
  'Đang tạo các ô điền từ tương tác, phân tích chi tiết & bản dịch chuẩn xác...',
  'Sắp xong rồi! Đang hoàn thiện giao diện bài tập...',
];

export default function UploadZone({
  activeDocument = null,
  onResumeActiveDocument,
  onGenerateWorksheet,
  onLoadDemo,
  onNotify,
  isProcessing,
}) {
  const { t } = useLanguage();
  const [inputMode, setInputMode] = useState('file'); // 'file' | 'text'
  const [isDragging, setIsDragging] = useState(false);

  // Uploaded file states
  const [images, setImages] = useState([]);
  const [docxData, setDocxData] = useState(null);
  const [pastedText, setPastedText] = useState('');

  // PDF selector state
  const [pdfState, setPdfState] = useState(null);
  const [loadingPdf, setLoadingPdf] = useState(false);

  // Optional Answer Key state (collapsed by default)
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [answerKeyImages, setAnswerKeyImages] = useState([]);
  const [answerKeyText, setAnswerKeyText] = useState('');

  // Optional Listening Audio state (collapsed by default)
  const [showAudioBox, setShowAudioBox] = useState(false);
  const [audioFile, setAudioFile] = useState(null);
  const [audioUrlInput, setAudioUrlInput] = useState('');

  // Scanning message rotation
  const [scanMsgIndex, setScanMsgIndex] = useState(0);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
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
        // STRICT PAGE ISOLATION: only pass Answer Key context in ragContext so earlier pages (e.g. Page 1 Introduction)
        // can NEVER leak into reading_passage_text or questions of the selected pages!
        ragContext = extractedRag
          ? {
              totalPdfPages: extractedRag.totalPdfPages || pdfState.numPages || null,
              detectedAnswerKeyPages: extractedRag.detectedAnswerKeyPages || [],
              passageContext: '',
              answerKeyContext: extractedRag.answerKeyContext || '',
              fullText: '',
            }
          : null;
        sourcePreview = {
          type: 'pdf',
          fileName: `${pdfState.fileName} (PDF tr. ${rendered.pageNumbers.join(', ')})`,
          images: rendered.images,
          pageNumbers: rendered.pageNumbers,
          pdfStartPage: rendered.pdfStartPage,
          pdfEndPage: rendered.pdfEndPage,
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

  const hasAnswerKeyAttached = answerKeyImages.length > 0 || Boolean(answerKeyText.trim());
  const hasAudioAttached = Boolean(audioFile) || Boolean(audioUrlInput.trim());

  return (
    <div className="w-[calc(100%-24px)] sm:w-full max-w-2xl mx-auto sm:px-4 pb-8 md:pb-24 pt-4 sm:pt-8 space-y-4">
      {/* Quick-Resume Strip if user has an active exercise open */}
      {activeDocument?.worksheet && onResumeActiveDocument && (
        <div className="card-pastel px-4 py-3 flex flex-wrap items-center justify-between gap-2 animate-pop-in">
          <div className="flex items-center gap-2.5 min-w-0 text-xs sm:text-sm font-semibold text-[#5C4033]">
            <BookOpenCheck className="w-4 h-4 text-[#265C46] shrink-0" strokeWidth={1.75} />
            <span className="truncate">
              {t('upload.activeBanner')} <strong>{activeDocument.worksheet.title}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={onResumeActiveDocument}
            className="btn-sage px-3.5 min-h-[40px] sm:min-h-0 py-1.5 text-xs shrink-0"
          >
            {t('upload.resumeBtn')}
          </button>
        </div>
      )}

      {/* Single-Layer Luxury Frosted Glass Workspace */}
      <div className="card-pastel p-5 sm:p-8 relative">
        {/* Scanning Overlay */}
        {isProcessing && (
          <div className="absolute inset-0 z-20 rounded-[22px] bg-white/90 backdrop-blur-xl flex flex-col items-center justify-center p-8 text-center animate-pop-in">
            <div className="relative mb-5">
              <div className="w-20 h-20 rounded-full bg-[#E07A8B]/20 animate-ping absolute inset-0" />
              <div className="relative z-10 w-20 h-20 rounded-3xl glass-inset flex items-center justify-center text-[#5C4033]">
                <ThamieLogo size={46} />
              </div>
            </div>
            <h3 className="font-display text-lg sm:text-xl font-semibold text-[#5C4033] mb-2">
              {t('upload.converting')}
            </h3>
            <p className="text-slate-500 font-medium max-w-sm text-sm min-h-[44px]">
              {SCAN_MESSAGES[scanMsgIndex]}
            </p>
          </div>
        )}

        {/* Top Bar: Mode Segmented Pill + Subtle Demo Action */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-5 sm:mb-6">
          <div className="inline-flex items-center gap-1 glass-inset p-1 rounded-2xl max-w-full">
            <button
              type="button"
              onClick={() => setInputMode('file')}
              className={`min-h-[40px] sm:min-h-0 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 ${
                inputMode === 'file'
                  ? 'bg-white text-[#5C4033] shadow-sm'
                  : 'text-[#7D5D4E] hover:text-[#5C4033]'
              }`}
            >
              <UploadCloud className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Ảnh / PDF / Word</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`min-h-[40px] sm:min-h-0 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 ${
                inputMode === 'text'
                  ? 'bg-white text-[#5C4033] shadow-sm'
                  : 'text-[#7D5D4E] hover:text-[#5C4033]'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Dán văn bản</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <InfoTooltip content={t('upload.dropzoneHint')} position="bottom" />
            <Tooltip content={t('library.openDemoBtn')} position="left">
              <button
                type="button"
                onClick={onLoadDemo}
                disabled={isProcessing}
                className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-xl glass-inset hover:bg-black/[0.06] text-xs font-semibold text-[#5C4033] transition-colors shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#D97A87]" strokeWidth={1.75} />
                <span>{t('upload.tryDemoBtn')}</span>
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Mode 1: Airy Borderless Dropzone + Touch Camera Capture */}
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
              className={`cursor-pointer rounded-2xl transition-all px-5 py-8 sm:px-6 sm:py-12 text-center ${
                isDragging
                  ? 'bg-[#FCE8EA]/70 ring-2 ring-[#E07A8B]/50 scale-[1.005]'
                  : 'glass-inset hover:bg-black/[0.05] border border-dashed border-black/[0.14]'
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
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  handleFiles(e.target.files, false);
                  e.target.value = '';
                }}
              />

              <div className="w-12 h-12 mx-auto mb-3.5 rounded-2xl bg-white/85 text-[#5C4033] flex items-center justify-center shadow-sm">
                <UploadCloud className="w-6 h-6" strokeWidth={1.75} />
              </div>

              <h2 className="font-display text-[15px] sm:text-lg font-semibold text-[#5C4033] leading-snug">
                <span className="hidden md:inline">{t('upload.dropzoneShort')}</span>
                <span className="md:hidden">{t('upload.dropzoneMobile')}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1.5 font-medium">
                PNG · JPG · PDF · Word (.docx)
              </p>
            </div>

            {/* Secondary Touch Camera Button (Mobile & Tablet) */}
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={isProcessing}
              className="lg:hidden btn-cream w-full mt-3 min-h-[46px] px-4 py-2.5 text-sm justify-center"
            >
              <Camera className="w-4 h-4 text-[#D97A87] shrink-0" strokeWidth={1.75} />
              <span>{t('upload.cameraCaptureBtn')}</span>
            </button>

            {/* Loading PDF thumbnails */}
            {loadingPdf && (
              <div className="mt-4 p-4 rounded-2xl glass-inset flex items-center justify-center gap-3 text-sm font-semibold text-[#5C4033]">
                <Loader2 className="w-4 h-4 animate-spin text-[#D97A87]" strokeWidth={1.75} />
                Đang tạo ảnh thu nhỏ các trang PDF...
              </div>
            )}

            {/* Uploaded Images Preview */}
            {images.length > 0 && (
              <div className="mt-4 p-4 rounded-2xl glass-inset">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs sm:text-sm font-bold text-[#5C4033] flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#D97A87]" strokeWidth={1.75} />
                    Đã sẵn sàng {images.length} trang ảnh
                  </span>
                  <div className="flex items-center gap-2">
                    {images.length < 4 && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs font-bold text-[#5C4033] bg-white/80 hover:bg-white px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} /> Thêm ảnh
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearUploads}
                      className="text-xs font-semibold text-[#B93440] hover:underline px-1.5 py-1"
                    >
                      Xóa hết
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {images.map((img, idx) => (
                    <div
                      key={img.id}
                      className="relative group rounded-xl overflow-hidden bg-white aspect-[3/4] shadow-sm"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 left-1.5 bg-slate-900/85 text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                        Trang {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/70 text-white flex items-center justify-center hover:bg-rose-500 transition-colors"
                        title="Xóa ảnh này"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PDF Page Selector */}
            {pdfState && (
              <div className="mt-4 p-4 rounded-2xl glass-inset">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#5C4033] flex items-center gap-2 truncate">
                      <FileCheck2 className="w-4 h-4 text-[#2E7D5E] shrink-0" strokeWidth={1.75} />
                      <span className="truncate">
                        {pdfState.fileName} ({pdfState.numPages} trang)
                      </span>
                    </h3>
                    <p className="text-xs text-[#7D5D4E] mt-0.5">
                      Chọn 1–3 trang (đang chọn:{' '}
                      <span className="font-bold text-[#5C4033]">
                        {pdfState.selectedPages.join(', ')}
                      </span>
                      )
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearUploads}
                    className="text-xs font-bold text-[#B93440] bg-white/80 px-2.5 py-1 rounded-lg hover:bg-white transition-colors"
                  >
                    Đổi file
                  </button>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {pdfState.thumbnails.map((thumb) => {
                    const selected = pdfState.selectedPages.includes(thumb.pageNumber);
                    return (
                      <button
                        type="button"
                        key={thumb.pageNumber}
                        onClick={() => togglePdfPage(thumb.pageNumber)}
                        className={`relative rounded-xl overflow-hidden transition-all text-left bg-white ${
                          selected
                            ? 'ring-2 ring-emerald-500 shadow-sm'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={thumb.thumbUrl}
                          alt={`Trang ${thumb.pageNumber}`}
                          loading="lazy"
                          decoding="async"
                          className="w-full aspect-[3/4] object-cover"
                        />
                        <div
                          className={`px-2 py-1 text-[11px] font-bold flex items-center justify-between ${
                            selected ? 'bg-[#D4F5E6] text-[#265C46]' : 'bg-white text-[#5C4033]'
                          }`}
                        >
                          <span>Tr. {thumb.pageNumber}</span>
                          {selected && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D5E]" strokeWidth={1.75} />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {pdfState.numPages > 24 && (
                  <p className="text-[11px] text-[#8C6D5D] mt-2 italic">
                    * Đang hiển thị trước 24 trang đầu tiên của file PDF.
                  </p>
                )}
              </div>
            )}

            {/* DOCX Preview */}
            {docxData && (
              <div className="mt-4 p-4 rounded-2xl glass-inset">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 font-bold text-sm text-[#265C46]">
                    <FileCheck2 className="w-4 h-4" strokeWidth={1.75} />
                    {docxData.fileName}
                  </div>
                  <button
                    type="button"
                    onClick={clearUploads}
                    className="text-xs font-semibold text-[#B93440] hover:underline"
                  >
                    Xóa file
                  </button>
                </div>
                <pre className="text-xs text-[#5C4033] bg-white/75 rounded-xl p-3 max-h-40 overflow-y-auto whitespace-pre-wrap font-sans">
                  {docxData.text.slice(0, 1200)}
                  {docxData.text.length > 1200 ? '\n... (còn nữa)' : ''}
                </pre>
              </div>
            )}
          </div>
        ) : (
          /* Mode 2: Paste Raw Text */
          <div>
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={7}
              placeholder={`Dán trực tiếp đề bài, đoạn văn đục lỗ hoặc câu hỏi trắc nghiệm vào đây...\n\nVí dụ:\n1. She usually _____ (go) to the library on Saturdays.\n2. If it _____ (rain) tomorrow, we will stay at home.`}
              className="w-full rounded-2xl border border-black/[0.08] bg-white/75 p-4 text-sm text-[#5C4033] placeholder-[#A89388] focus:outline-none focus:ring-2 focus:ring-[#E07A8B]/30 transition-all"
            />
          </div>
        )}

        {/* 2 Slim Collapsed 1-Line Optional Rows (Answer Key & Listening Audio) */}
        <div className="mt-4 space-y-2">
          {/* Row 1: Optional Answer Key */}
          <div className="rounded-xl glass-inset overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAnswerKey((v) => !v)}
              aria-expanded={showAnswerKey}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-black/[0.04] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <KeyRound className="w-4 h-4 text-[#D97A87] shrink-0" strokeWidth={1.75} />
                <span className="text-xs sm:text-sm font-semibold text-[#5C4033] truncate">
                  Đính kèm đáp án
                </span>
                {hasAnswerKeyAttached && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] shrink-0">
                    Đã đính kèm
                  </span>
                )}
              </div>
              {showAnswerKey ? (
                <ChevronUp className="w-4 h-4 text-[#8C6D5D] shrink-0" strokeWidth={1.75} />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#8C6D5D] shrink-0" strokeWidth={1.75} />
              )}
            </button>

            {showAnswerKey && (
              <div className="px-3.5 pb-3.5 pt-2 space-y-2.5 animate-pop-in">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => answerKeyInputRef.current?.click()}
                    className="btn-cream px-3 py-1.5 text-xs"
                  >
                    <UploadCloud className="w-3.5 h-3.5" strokeWidth={1.75} />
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
                  {answerKeyImages.map((img) => (
                    <div
                      key={img.id}
                      className="inline-flex items-center gap-1.5 bg-white/80 px-2 py-1 rounded-lg text-xs font-semibold text-[#5C4033]"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        loading="lazy"
                        decoding="async"
                        className="w-4 h-4 rounded object-cover"
                      />
                      <span className="max-w-[130px] truncate">{img.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAnswerKeyImages((prev) => prev.filter((i) => i.id !== img.id))
                        }
                        className="text-[#B93440]"
                      >
                        <X className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                </div>

                <textarea
                  value={answerKeyText}
                  onChange={(e) => setAnswerKeyText(e.target.value)}
                  rows={2}
                  placeholder="Hoặc dán nhanh chuỗi đáp án (VD: 1. goes, 2. reading, 3. B...)"
                  className="w-full rounded-xl border border-black/[0.08] bg-white/80 p-2.5 text-xs text-[#5C4033] focus:outline-none focus:ring-2 focus:ring-[#E07A8B]/30"
                />
              </div>
            )}
          </div>

          {/* Row 2: Optional Listening Audio */}
          <div className="rounded-xl glass-inset overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAudioBox((v) => !v)}
              aria-expanded={showAudioBox}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-black/[0.04] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Headphones className="w-4 h-4 text-[#D97A87] shrink-0" strokeWidth={1.75} />
                <span className="text-xs sm:text-sm font-semibold text-[#5C4033] truncate">
                  Thêm file nghe
                </span>
                {hasAudioAttached && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] shrink-0">
                    Đã gắn audio
                  </span>
                )}
              </div>
              {showAudioBox ? (
                <ChevronUp className="w-4 h-4 text-[#8C6D5D] shrink-0" strokeWidth={1.75} />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#8C6D5D] shrink-0" strokeWidth={1.75} />
              )}
            </button>

            {showAudioBox && (
              <div className="px-3.5 pb-3.5 pt-2 space-y-2.5 animate-pop-in">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => audioFileInputRef.current?.click()}
                    className="btn-cream px-3 py-1.5 text-xs"
                  >
                    <Headphones className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Chọn MP3 / M4A / WAV từ máy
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
                          onNotify?.(`Đã gắn file nghe "${f.name}" (${formatFileSize(f.size)})!`, 'success');
                        }
                      }
                      e.target.value = '';
                    }}
                  />

                  {audioFile && (
                    <div className="inline-flex items-center gap-1.5 bg-[#EEFAF5] px-2.5 py-1 rounded-lg text-xs font-bold text-[#265C46]">
                      <Headphones className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="max-w-[180px] truncate">{audioFile.name}</span>
                      <span className="opacity-70">({formatFileSize(audioFile.size)})</span>
                      <button
                        type="button"
                        onClick={() => setAudioFile(null)}
                        className="text-[#B93440]"
                        title="Gỡ file nghe"
                      >
                        <X className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <div className="relative">
                    <Link2
                      className="w-3.5 h-3.5 text-[#9B7B6B] absolute left-3 top-1/2 -translate-y-1/2"
                      strokeWidth={1.75}
                    />
                    <input
                      type="url"
                      value={audioUrlInput}
                      onChange={(e) => {
                        setAudioUrlInput(e.target.value);
                        if (e.target.value.trim()) setAudioFile(null);
                      }}
                      placeholder="Hoặc dán link Google Drive / YouTube..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-black/[0.08] bg-white/80 text-xs text-[#5C4033] focus:outline-none focus:ring-2 focus:ring-[#E07A8B]/30"
                    />
                  </div>
                  {(() => {
                    const previewParsed = audioUrlInput.trim()
                      ? parseAudioLink(audioUrlInput.trim())
                      : null;
                    if (!previewParsed) return null;
                    return (
                      <div className="mt-1.5 text-[11px] font-bold text-[#265C46] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        {previewParsed.sourceType === 'gdrive'
                          ? 'Đã nhận diện link Google Drive — tự động phát trực tiếp!'
                          : previewParsed.sourceType === 'youtube'
                            ? 'Đã nhận diện link YouTube — sẽ ghim trình phát trên đầu bài nghe!'
                            : 'Đã nhận diện link âm thanh trực tuyến!'}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Crisp, Deep Primary Submit CTA (min 48px touch target) */}
        <div className="mt-6">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isProcessing || !hasContentReady}
            className="btn-primary-cta w-full min-h-[48px] py-3.5 px-6 text-sm sm:text-[15px]"
          >
            <Sparkles className="w-4 h-4" strokeWidth={1.75} />
            <span>Tạo bài tập ngay</span>
            <ArrowRight className="w-4 h-4 opacity-80" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}
