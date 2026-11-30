import React, { useState, useCallback, useEffect } from 'react';
import {
  PlusCircle,
  FolderOpen,
  BookX,
  Layers,
  Flame,
  Star,
  SlidersHorizontal,
  BookOpenCheck,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
} from 'lucide-react';
import MavisMascot from './components/MavisMascot';
import UploadZone from './components/UploadZone';
import InteractiveExercise from './components/InteractiveExercise';
import SavedLibrary from './components/SavedLibrary';
import MistakeNotebook from './components/MistakeNotebook';
import FlashcardDeck from './components/FlashcardDeck';
import FloatingAssistant from './components/FloatingAssistant';
import ApiKeyModal from './components/ApiKeyModal';
import {
  getApiKey,
  saveApiKey,
  getGeminiModel,
  saveGeminiModel,
  getSavedDocuments,
  saveDocuments,
  getMistakes,
  saveMistakes,
  getFlashcards,
  saveFlashcards,
  getUserStats,
  awardUserProgress,
} from './utils/storage';
import {
  checkServerApiStatus,
  parseDocumentToWorksheet,
  generateSimilarPractice,
} from './services/geminiService';
import { DEMO_WORKSHEET } from './data/demoWorksheet';

export default function App() {
  const [activeTab, setActiveTab] = useState('upload'); // 'upload' | 'study' | 'library' | 'mistakes' | 'flashcards'
  const [apiKey, setApiKey] = useState(() => getApiKey());
  const [model, setModel] = useState(() => getGeminiModel());
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);
  const [showApiModal, setShowApiModal] = useState(false);

  const [documents, setDocuments] = useState(() => getSavedDocuments());
  const [activeDocId, setActiveDocId] = useState(null);
  const [mistakes, setMistakes] = useState(() => getMistakes());
  const [flashcards, setFlashcards] = useState(() => getFlashcards());
  const [stats, setStats] = useState(() => getUserStats());

  const [isProcessing, setIsProcessing] = useState(false);
  const [isRemixing, setIsRemixing] = useState(false);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Persist changes safely
  useEffect(() => {
    saveDocuments(documents);
  }, [documents]);

  useEffect(() => {
    saveMistakes(mistakes);
  }, [mistakes]);

  useEffect(() => {
    saveFlashcards(flashcards);
  }, [flashcards]);

  const activeDocument = documents.find((d) => d.id === activeDocId) || null;
  const unresolvedMistakeCount = mistakes.filter((m) => !m.mastered).length;
  // Always let requests run directly against /api/gemini without blocking users to enter a key
  const isAiReady = true;

  // Check whether backend /api/gemini has GEMINI_API_KEY configured on startup & when modal closes
  const refreshServerApiStatus = useCallback(async () => {
    const status = await checkServerApiStatus();
    setServerKeyConfigured(status.serverKeyConfigured);
  }, []);

  useEffect(() => {
    refreshServerApiStatus();
  }, [refreshServerApiStatus]);

  const handleSaveApiSettings = (newKey, newModel) => {
    setApiKey(newKey);
    setModel(newModel);
    saveApiKey(newKey);
    saveGeminiModel(newModel);
    refreshServerApiStatus();
    notify(
      newKey
        ? 'Đã lưu Gemini API Key cá nhân (dự phòng) thành công! ✨'
        : serverKeyConfigured
          ? 'Đã chuyển về dùng Gemini API Key tích hợp sẵn của hệ thống! ✨'
          : 'Đã xóa Gemini API Key cá nhân khỏi trình duyệt.',
      newKey || serverKeyConfigured ? 'success' : 'info'
    );
  };

  // Convert uploaded document -> interactive worksheet
  const handleGenerateWorksheet = async ({
    images,
    textContent,
    answerKeyImages,
    answerKeyText,
    sourcePreview,
  }) => {
    setIsProcessing(true);
    try {
      const worksheet = await parseDocumentToWorksheet({
        apiKey,
        model,
        images,
        textContent,
        answerKeyImages,
        answerKeyText,
      });

      const newDoc = {
        id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sourcePreview,
        worksheet,
        userAnswers: {},
        hintLevels: {},
        assistedItems: {},
        gradedResult: null,
      };

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocId(newDoc.id);
      setActiveTab('study');
      notify(`Đã tạo xong bài tập "${worksheet.title}"! Chúc bạn học vui ✨`, 'success');
    } catch (err) {
      notify(err.message || 'Có lỗi khi phân tích tài liệu.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // Load Demo Worksheet immediately (no API key needed)
  const handleLoadDemo = () => {
    const existing = documents.find((d) => d.id === DEMO_WORKSHEET.id);
    if (!existing) {
      const freshDemo = {
        ...DEMO_WORKSHEET,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setDocuments((prev) => [freshDemo, ...prev]);
    }
    setActiveDocId(DEMO_WORKSHEET.id);
    setActiveTab('study');
    notify('Đã mở Đề Mẫu tương tác! Thử điền ô trống, bấm gợi ý 3 nấc và chấm điểm ngay nhé ⭐', 'success');
  };

  // Update active document progress in Saved Library
  const handleUpdateDocument = useCallback((docId, patch) => {
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? { ...doc, ...patch } : doc))
    );
  }, []);

  const handleOpenDocument = (docId) => {
    setActiveDocId(docId);
    setActiveTab('study');
  };

  const handleDeleteDocument = (docId) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    if (activeDocId === docId) {
      setActiveDocId(null);
      if (activeTab === 'study') setActiveTab('library');
    }
    notify('Đã xóa tài liệu khỏi tủ.', 'info');
  };

  // Grading callback: Award XP, update streak, and auto-log mistakes
  const handleExerciseGraded = ({
    documentId,
    worksheetTitle,
    subject,
    result,
    wrongItems,
    xpEarned,
  }) => {
    setStats((prev) => awardUserProgress(prev, xpEarned, true));

    if (wrongItems && wrongItems.length > 0) {
      setMistakes((prev) => {
        const next = [...prev];
        wrongItems.forEach(({ item, userAnswer }) => {
          const dedupeKey = `${documentId}::${item.item_id}`;
          const existingIdx = next.findIndex((m) => m.dedupeKey === dedupeKey);
          const entry = {
            id: existingIdx !== -1 ? next[existingIdx].id : `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            dedupeKey,
            documentId,
            worksheetTitle,
            subject,
            itemId: item.item_id,
            questionText: item.question_text || `Câu (${item.item_id}) trong bài "${worksheetTitle}"`,
            options: item.options || [],
            userWrongAnswer: userAnswer,
            correctAnswer: item.correct_answer,
            acceptableVariants: item.acceptable_variants || [],
            hints: item.hints || [],
            explanationVi: item.explanation_vi,
            mastered: false,
            updatedAt: new Date().toISOString(),
          };

          if (existingIdx !== -1) {
            next[existingIdx] = entry;
          } else {
            next.unshift(entry);
          }
        });
        return next;
      });
    }

    if (result.percent >= 80) {
      notify(
        `Chúc mừng! Bạn đạt ${result.percent}% và nhận +${xpEarned} XP ⭐ Pháo hoa tung trời luôn!`,
        'success'
      );
    } else {
      notify(
        `Bạn đạt ${result.percent}% (+${xpEarned} XP). ${wrongItems.length} câu chưa đúng đã lưu vào Sổ tay lỗi sai để ôn lại!`,
        'info'
      );
    }
  };

  // Infinite Practice Mode ("Biến hóa đề tương tự")
  const handleGenerateRemix = async (currentWorksheet, theme) => {
    setIsRemixing(true);
    try {
      const remixed = await generateSimilarPractice({
        apiKey,
        model,
        currentWorksheet,
        theme,
      });

      const newDoc = {
        id: `remix_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isRemix: true,
        sourcePreview: null,
        worksheet: remixed,
        userAnswers: {},
        hintLevels: {},
        assistedItems: {},
        gradedResult: null,
      };

      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDocId(newDoc.id);
      setActiveTab('study');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify(`Đã biến hóa xong đề mới: "${remixed.title}" ✨`, 'success');
    } catch (err) {
      notify(err.message || 'Không thể tạo đề tương tự lúc này.', 'error');
    } finally {
      setIsRemixing(false);
    }
  };

  // Flashcard handlers
  const handleAddFlashcard = (card) => {
    setFlashcards((prev) => {
      const exists = prev.some(
        (c) => c.term.toLowerCase() === (card.term || '').toLowerCase()
      );
      if (exists) {
        return prev.map((c) =>
          c.term.toLowerCase() === card.term.toLowerCase() ? { ...c, ...card, id: c.id } : c
        );
      }
      return [card, ...prev];
    });
  };

  const handleUpdateFlashcardStatus = (cardId, status) => {
    setFlashcards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, status } : c))
    );
    if (status === 'mastered') {
      setStats((prev) => awardUserProgress(prev, 5, false));
    }
  };

  const handleDeleteFlashcard = (cardId) => {
    setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
    notify('Đã xóa thẻ ghi nhớ.', 'info');
  };

  // Mistake Notebook handlers
  const handleMarkMistakeMastered = (mistakeId, awardXp = false) => {
    setMistakes((prev) =>
      prev.map((m) => (m.id === mistakeId ? { ...m, mastered: true } : m))
    );
    if (awardXp) {
      setStats((prev) => awardUserProgress(prev, 15, false));
    }
  };

  const handleResetMistakeMastered = (mistakeId) => {
    setMistakes((prev) =>
      prev.map((m) => (m.id === mistakeId ? { ...m, mastered: false } : m))
    );
  };

  const handleDeleteMistake = (mistakeId) => {
    setMistakes((prev) => prev.filter((m) => m.id !== mistakeId));
  };

  const handleClearMasteredMistakes = () => {
    setMistakes((prev) => prev.filter((m) => !m.mastered));
    notify('Đã dọn sạch các câu đã chinh phục!', 'success');
  };

  const navItems = [
    {
      id: 'upload',
      label: 'Tạo bài học mới',
      icon: PlusCircle,
    },
    ...(activeDocument
      ? [
          {
            id: 'study',
            label: 'Bài đang làm',
            icon: BookOpenCheck,
            highlight: true,
          },
        ]
      : []),
    {
      id: 'library',
      label: 'Tủ tài liệu',
      icon: FolderOpen,
      badge: documents.length > 0 ? documents.length : null,
      badgeStyle: 'bg-[#FFF3CC] text-[#8F6500]',
    },
    {
      id: 'mistakes',
      label: 'Sổ tay lỗi sai',
      icon: BookX,
      badge: unresolvedMistakeCount > 0 ? unresolvedMistakeCount : null,
      badgeStyle: 'bg-[#FF8B94] text-white',
    },
    {
      id: 'flashcards',
      label: 'Thẻ ghi nhớ',
      icon: Layers,
      badge: flashcards.length > 0 ? flashcards.length : null,
      badgeStyle: 'bg-[#FADADD] text-[#5C4033]',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-[#FFFDF5]/95 backdrop-blur-md border-b-2 border-[#EFE2D2]">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-16 flex items-center justify-between gap-2">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className="flex items-center gap-2 shrink-0 group text-left"
          >
            <MavisMascot
              size={40}
              mood="happy"
              className="group-hover:rotate-6 transition-transform"
            />
            <div>
              <span className="font-display font-bold text-xl tracking-tight text-[#5C4033] block leading-none">
                Mavis<span className="text-[#D97A87]">Study</span>
              </span>
              <span className="text-[10px] font-extrabold text-[#9B7B6B] hidden sm:block">
                Học tương tác siêu vui
              </span>
            </div>
          </button>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden lg:flex items-center gap-1.5 bg-[#FFF8E3] p-1.5 rounded-2xl border border-[#EFE2D2]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs xl:text-sm font-extrabold transition-all flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                      : item.highlight
                        ? 'bg-[#FCE8EA] text-[#5C4033] hover:bg-[#FADADD]'
                        : 'text-[#7D5D4E] hover:bg-white/80 hover:text-[#5C4033]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.badge !== null && item.badge !== undefined && (
                    <span
                      className={`text-[11px] font-black px-1.5 py-0.5 rounded-full min-w-[20px] text-center ${
                        isActive ? 'bg-[#FFE28A] text-[#5C4033]' : item.badgeStyle
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Streak, XP, API Key Settings */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              title="Chuỗi ngày học liên tiếp (Daily Streak)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFF0F1] border border-[#FFD4D8] text-xs font-black text-[#C4454F]"
            >
              <Flame className="w-4 h-4 fill-[#FF8B94] text-[#E05A66]" />
              <span>{stats.streak}</span>
            </div>

            <div
              title="Tổng điểm sao kinh nghiệm (XP Stars)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFF3CC] border border-[#F2D57E] text-xs font-black text-[#9C6F04]"
            >
              <Star className="w-4 h-4 fill-[#FFE28A] text-[#D9A526]" />
              <span>{stats.xp}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowApiModal(true)}
              className="p-2 rounded-xl border-2 border-[#EFE2D2] bg-[#FFFDF5] hover:bg-[#FFF8E3] text-[#7D5D4E] hover:text-[#5C4033] transition-all active:translate-y-[1px]"
              title="Cài đặt Model AI"
              aria-label="Cài đặt Model AI"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Tabs */}
        <div className="lg:hidden border-t border-[#F2E8DC] px-3 py-2 flex items-center gap-1.5 overflow-x-auto bg-[#FFFDF5]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all ${
                  isActive
                    ? 'bg-[#5C4033] text-[#FFFDF5]'
                    : 'bg-[#FFF8E3] text-[#7D5D4E] border border-[#EFE2D2]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge !== null && item.badge !== undefined && (
                  <span
                    className={`text-[10px] font-black px-1.5 rounded-full ${
                      isActive ? 'bg-[#FFE28A] text-[#5C4033]' : item.badgeStyle
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pt-2">
        {activeTab === 'upload' && (
          <UploadZone
            hasApiKey={isAiReady}
            serverKeyConfigured={serverKeyConfigured}
            hasUserApiKey={Boolean(apiKey)}
            onOpenApiKeyModal={() => setShowApiModal(true)}
            onGenerateWorksheet={handleGenerateWorksheet}
            onLoadDemo={handleLoadDemo}
            onNotify={notify}
            isProcessing={isProcessing}
          />
        )}

        {activeTab === 'study' && activeDocument && (
          <InteractiveExercise
            documentRecord={activeDocument}
            apiKey={apiKey}
            isAiReady={isAiReady}
            model={model}
            onUpdateDocument={handleUpdateDocument}
            onExerciseGraded={handleExerciseGraded}
            onSaveFlashcard={handleAddFlashcard}
            onGenerateRemix={handleGenerateRemix}
            isRemixing={isRemixing}
            onBackToUpload={() => setActiveTab('upload')}
            onOpenApiKeyModal={() => setShowApiModal(true)}
            onNotify={notify}
          />
        )}

        {activeTab === 'library' && (
          <SavedLibrary
            documents={documents}
            activeDocId={activeDocId}
            onOpenDocument={handleOpenDocument}
            onDeleteDocument={handleDeleteDocument}
            onCreateNew={() => setActiveTab('upload')}
            onLoadDemo={handleLoadDemo}
          />
        )}

        {activeTab === 'mistakes' && (
          <MistakeNotebook
            mistakes={mistakes}
            onMarkMastered={handleMarkMistakeMastered}
            onResetMastered={handleResetMistakeMastered}
            onDeleteMistake={handleDeleteMistake}
            onClearMastered={handleClearMasteredMistakes}
            onNotify={notify}
          />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardDeck
            flashcards={flashcards}
            onAddFlashcard={handleAddFlashcard}
            onUpdateStatus={handleUpdateFlashcardStatus}
            onDeleteFlashcard={handleDeleteFlashcard}
            onNotify={notify}
          />
        )}
      </main>

      {/* Toast Notifications */}
      <div className="fixed bottom-5 left-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl border-2 px-4 py-3 shadow-float flex items-start gap-2.5 text-xs sm:text-sm font-bold animate-pop-in ${
              toast.type === 'success'
                ? 'bg-[#EEFAF5] border-[#A8E6CF] text-[#265C46]'
                : toast.type === 'error'
                  ? 'bg-[#FFF0F1] border-[#FF8B94] text-[#B93440]'
                  : 'bg-[#FFFDF5] border-[#E8B4BA] text-[#5C4033]'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#D97A87]" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="opacity-65 hover:opacity-100 shrink-0"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Draggable Floating Assistant ("Trợ lý Mavis") */}
      <FloatingAssistant
        apiKey={apiKey}
        isAiReady={isAiReady}
        model={model}
        activeDocument={activeTab === 'study' ? activeDocument : null}
        onOpenApiKeyModal={() => setShowApiModal(true)}
      />

      {/* Gemini API Key Settings Modal */}
      <ApiKeyModal
        isOpen={showApiModal}
        initialApiKey={apiKey}
        initialModel={model}
        serverKeyConfigured={serverKeyConfigured}
        onSave={handleSaveApiSettings}
        onClose={() => setShowApiModal(false)}
      />
    </div>
  );
}
