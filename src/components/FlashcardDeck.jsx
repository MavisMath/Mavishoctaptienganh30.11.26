import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import {
  Layers,
  Volume2,
  VolumeX,
  RotateCw,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Pencil,
  Save,
  X,
  Search,
  Sparkles,
  Zap,
  Headphones,
  Grid2X2,
  Clock,
  Trophy,
  Lightbulb,
  Eye,
  BookOpen,
  Loader2,
  Flame,
  RefreshCw,
  Turtle,
  Calendar,
  FolderOpen,
  FolderPlus,
  ArrowLeft,
  Target,
  FileDown,
} from 'lucide-react';
import MavisMascot from './MavisMascot';
import Tooltip, { InfoTooltip } from './Tooltip';
import { useLanguage } from '../context/LanguageContext';
import { autofillVocabularyWithAI } from '../services/geminiService';
import {
  SUPPORTED_LANGUAGES,
  LANG_META,
  detectCardLang,
  stripFrenchArticle,
} from '../utils/speechHelper';
import {
  speakVocabulary,
  playGameSound,
  stripToneAndDiacritics,
} from '../utils/vocabAudio';
import {
  DEFAULT_DECK_ID,
  DEFAULT_DECK_NAME,
  getDailyVocabGoal,
  saveDailyVocabGoal,
  normalizeFlashcard,
} from '../utils/storage';

const BEST_MATCH_KEY = 'mavis_match_game_best_ms_v1';

const FRENCH_QUICK_CHARS = ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'ô', 'ù', 'û', 'î', 'ï', 'œ', "'"];

const FALLBACK_DISTRACTORS_BY_LANG = {
  en: [
    { term: 'resilient', meaning: 'kiên cường, bền bỉ' },
    { term: 'inevitable', meaning: 'không thể tránh khỏi' },
    { term: 'elaborate', meaning: 'tỉ mỉ, chi tiết' },
    { term: 'perspective', meaning: 'góc nhìn, quan điểm' },
    { term: 'substantial', meaning: 'đáng kể, lớn lao' },
    { term: 'coherent', meaning: 'mạch lạc, chặt chẽ' },
  ],
  zh: [
    { term: '坚持', meaning: 'kiên trì, bền bỉ' },
    { term: '发展', meaning: 'phát triển' },
    { term: '交流', meaning: 'giao lưu, trao đổi' },
    { term: '提高', meaning: 'nâng cao, cải thiện' },
    { term: '决定', meaning: 'quyết định' },
    { term: '重要', meaning: 'quan trọng' },
  ],
  fr: [
    { term: 'le projet', meaning: 'dự án, kế hoạch' },
    { term: 'la réunion', meaning: 'cuộc họp' },
    { term: 'le contrat', meaning: 'bản hợp đồng' },
    { term: 'le client', meaning: 'khách hàng' },
    { term: 'la réussite', meaning: 'sự thành công' },
    { term: 'le marché', meaning: 'thị trường' },
  ],
};

// 9 curated sample words: 3 English (IELTS) + 3 Chinese (HSK) + 3 French (Communication / Business)
const SAMPLE_VOCAB_PACK = [
  // 3 Tiếng Anh IELTS
  {
    lang: 'en',
    term: 'consequence',
    phonetic: '/ˈkɒn.sɪ.kwəns/',
    sinoVietnamese: '',
    partOfSpeech: 'Danh từ (n)',
    meaning: 'hậu quả, kết quả tất yếu',
    explanation: 'Từ vựng trọng tâm IELTS Writing & Reading, hay đi cùng cụm "as a consequence" hoặc "suffer the consequences".',
    example: 'Climate change can have a serious consequence on coastal cities.',
    exampleVi: 'Biến đổi khí hậu có thể gây ra hậu quả nghiêm trọng đối với các thành phố ven biển.',
  },
  {
    lang: 'en',
    term: 'meticulous',
    phonetic: '/məˈtɪk.jə.ləs/',
    sinoVietnamese: '',
    partOfSpeech: 'Tính từ (adj)',
    meaning: 'tỉ mỉ, cẩn thận từng chi tiết',
    explanation: 'Từ vựng band 7.5+ miêu tả người làm việc hoặc bản kế hoạch được chuẩn bị cực kỳ chu đáo.',
    example: 'She kept meticulous notes for every IELTS Reading passage.',
    exampleVi: 'Cô ấy ghi chép cực kỳ tỉ mỉ cho từng bài đọc IELTS Reading.',
  },
  {
    lang: 'en',
    term: 'remarkable',
    phonetic: '/rɪˈmɑːr.kə.bəl/',
    sinoVietnamese: '',
    partOfSpeech: 'Tính từ (adj)',
    meaning: 'đáng chú ý, xuất sắc',
    explanation: 'Từ vựng ăn điểm IELTS khi khen thành tích hoặc sự thay đổi ấn tượng vượt bậc.',
    example: 'The team achieved remarkable results despite the short deadline.',
    exampleVi: 'Cả nhóm đã đạt được kết quả đáng kinh ngạc dù thời hạn rất gấp.',
  },
  // 3 Tiếng Trung HSK
  {
    lang: 'zh',
    term: '努力',
    phonetic: 'nǔ lì',
    sinoVietnamese: 'Nỗ lực',
    partOfSpeech: 'Tính từ / Động từ',
    meaning: 'nỗ lực, cố gắng chăm chỉ',
    explanation: 'Từ HSK cốt lõi, âm Hán Việt là "Nỗ lực" nên siêu dễ nhớ nghĩa lẫn cách dùng.',
    example: '她每天都很努力地学习外语。',
    exampleVi: 'Cô ấy mỗi ngày đều học ngoại ngữ rất chăm chỉ.',
  },
  {
    lang: 'zh',
    term: '习惯',
    phonetic: 'xí guàn',
    sinoVietnamese: 'Tập quán',
    partOfSpeech: 'Danh từ / Động từ',
    meaning: 'thói quen; quen với việc gì',
    explanation: 'Âm Hán Việt "Tập quán" — vừa làm danh từ (hảo tập quán = thói quen tốt) vừa làm động từ (đã quen rồi).',
    example: '养成每天复习生词的好习惯很重要。',
    exampleVi: 'Hình thành thói quen tốt ôn từ mới mỗi ngày rất quan trọng.',
  },
  {
    lang: 'zh',
    term: '经验',
    phonetic: 'jīng yàn',
    sinoVietnamese: 'Kinh nghiệm',
    partOfSpeech: 'Danh từ',
    meaning: 'kinh nghiệm thực tế',
    explanation: 'Từ HSK 4 rất phổ biến trong phỏng vấn & công việc, hay đi với động từ 积累 (tích lũy).',
    example: '他在国际贸易方面有丰富的经验。',
    exampleVi: 'Anh ấy có kinh nghiệm phong phú trong lĩnh vực thương mại quốc tế.',
  },
  // 3 Tiếng Pháp Giao tiếp / Thương mại
  {
    lang: 'fr',
    term: 'le rendez-vous',
    phonetic: '/lə ʁɑ̃.de.vu/',
    sinoVietnamese: '',
    partOfSpeech: 'Danh từ giống đực (n.m)',
    meaning: 'cuộc hẹn, lịch gặp mặt',
    explanation: 'Danh từ giống đực (le) cực kỳ thông dụng trong cả giao tiếp hằng ngày lẫn hẹn đối tác thương mại.',
    example: 'Nous avons un rendez-vous important avec le client demain matin.',
    exampleVi: 'Chúng tôi có một cuộc hẹn quan trọng với khách hàng vào sáng mai.',
  },
  {
    lang: 'fr',
    term: "l'entreprise",
    phonetic: '/lɑ̃.tʁə.pʁiz/',
    sinoVietnamese: '',
    partOfSpeech: 'Danh từ giống cái (n.f)',
    meaning: 'doanh nghiệp, công ty',
    explanation: 'Danh từ giống cái (une entreprise), rút gọn mạo từ thành l’ trước nguyên âm e và đọc nối âm nhẹ.',
    example: "L'entreprise développe ses activités en Asie cette année.",
    exampleVi: 'Doanh nghiệp đang mở rộng hoạt động tại châu Á trong năm nay.',
  },
  {
    lang: 'fr',
    term: 'la négociation',
    phonetic: '/la ne.ɡɔ.sja.sjɔ̃/',
    sinoVietnamese: '',
    partOfSpeech: 'Danh từ giống cái (n.f)',
    meaning: 'cuộc đàm phán, thương lượng',
    explanation: 'Từ vựng thương mại Tiếng Pháp then chốt; các danh từ đuôi "-tion" hầu hết đều là giống cái (la / une).',
    example: 'La négociation du contrat a abouti à un accord favorable.',
    exampleVi: 'Cuộc đàm phán hợp đồng đã đi đến một thỏa thuận thuận lợi.',
  },
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getMaskedContext(example, term) {
  if (!example || !term) return '';
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, 'gi');
  return example.replace(regex, '______');
}

function formatSrsBadge(card) {
  if (!card.nextReviewAt) return { label: 'Sẵn sàng ôn', tone: 'bg-[#FFF3CC] text-[#8F6500]' };
  const diffMs = new Date(card.nextReviewAt).getTime() - Date.now();
  if (diffMs <= 0) return { label: 'Đến hạn ôn ngay', tone: 'bg-[#FFD9DC] text-[#B93440]' };
  const days = Math.max(1, Math.ceil(diffMs / 86400000));
  if (card.status === 'mastered') {
    return { label: `Thuộc · ôn sau ${days} ngày`, tone: 'bg-[#D4F5E6] text-[#265C46]' };
  }
  return { label: `Ôn sau ${days} ngày`, tone: 'bg-[#FFF8E3] text-[#8F6500]' };
}

function readBestMatchTime() {
  try {
    const val = Number(localStorage.getItem(BEST_MATCH_KEY));
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

function saveBestMatchTime(ms) {
  try {
    localStorage.setItem(BEST_MATCH_KEY, String(ms));
  } catch {
    // ignore
  }
}

const GAME_MODE_CARDS = [
  {
    id: 'flip',
    label: 'Lật thẻ',
    desc: 'Ôn nhanh bằng Flashcard',
    icon: Layers,
    badgeClass: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200',
    hoverClass: 'hover:border-rose-300 dark:hover:border-rose-400/50',
  },
  {
    id: 'quiz',
    label: 'Trắc nghiệm',
    desc: 'Chọn nghĩa phản xạ nhanh',
    icon: Zap,
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
    hoverClass: 'hover:border-amber-300 dark:hover:border-amber-400/50',
  },
  {
    id: 'listen_type',
    label: 'Nghe & Gõ',
    desc: 'Luyện nghe & chính tả',
    icon: Headphones,
    badgeClass: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200',
    hoverClass: 'hover:border-sky-300 dark:hover:border-sky-400/50',
  },
  {
    id: 'match',
    label: 'Nối từ',
    desc: 'Ghép cặp từ & nghĩa',
    icon: Grid2X2,
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
    hoverClass: 'hover:border-emerald-300 dark:hover:border-emerald-400/50',
  },
];

export default function FlashcardDeck({
  isTabActive = true,
  apiKey = '',
  model = '',
  userAccess = null,
  flashcards = [],
  flashcardDecks = [],
  dailyVocabGoal: controlledDailyGoal,
  onChangeDailyVocabGoal,
  onAddFlashcard,
  onUpdateFlashcard,
  onDeleteFlashcard,
  onCreateDeck,
  onRenameDeck,
  onDeleteDeck,
  onAwardXp,
  onOpenPricing,
  onNotify,
}) {
  const { t } = useLanguage();
  const getLocalizedLangLabel = (code) => {
    if (code === 'zh') return t('flashcards.langFullZh');
    if (code === 'fr') return t('flashcards.langFullFr');
    return t('flashcards.langFullEn');
  };
  const getLocalizedLangBadge = (code) => {
    if (code === 'zh') return t('flashcards.langZh');
    if (code === 'fr') return t('flashcards.langFr');
    return t('flashcards.langEn');
  };

  // 2 Top-Level Areas inside "Thẻ ghi nhớ": 'daily' vs 'projects'
  const [deckArea, setDeckArea] = useState('daily'); // 'daily' | 'projects'
  const [activeProjectDeckId, setActiveProjectDeckId] = useState(null);
  const [langFilter, setLangFilter] = useState('all'); // 'all' | 'en' | 'zh' | 'fr'
  const [dailyGoal, setDailyGoal] = useState(() => controlledDailyGoal || getDailyVocabGoal());

  useEffect(() => {
    if (Number.isFinite(Number(controlledDailyGoal)) && Number(controlledDailyGoal) >= 5) {
      setDailyGoal(Number(controlledDailyGoal));
    }
  }, [controlledDailyGoal]);

  // New / Rename Project Deck UI state
  const [showNewDeckInput, setShowNewDeckInput] = useState(false);
  const [newDeckName, setNewDeckName] = useState('');
  const [renamingDeckId, setRenamingDeckId] = useState(null);
  const [renameDeckDraft, setRenameDeckDraft] = useState('');

  // Dedicated Focus Game View state: null (Overview Dashboard) | 'flip' | 'quiz' | 'listen_type' | 'match'
  const [activeGameMode, setActiveGameMode] = useState(null);
  const [soundMuted, setSoundMuted] = useState(false);

  // Normalize all incoming flashcards so word/term, meaning_vi/meaning, phonetic, example, deck_name, created_at are ALWAYS safe
  const safeFlashcards = useMemo(
    () =>
      (Array.isArray(flashcards) ? flashcards : [])
        .map((c) => normalizeFlashcard(c, flashcardDecks))
        .filter(Boolean),
    [flashcards, flashcardDecks]
  );

  // Scoped card set depending on whether user is in Daily Vocabulary or inside a specific Project Deck
  const dailyCards = useMemo(
    () => safeFlashcards.filter((c) => !c.deckId || c.deckId === DEFAULT_DECK_ID),
    [safeFlashcards]
  );

  const activeProjectDeck = useMemo(
    () => flashcardDecks.find((d) => d.id === activeProjectDeckId) || null,
    [flashcardDecks, activeProjectDeckId]
  );

  const baseScopedCards = useMemo(() => {
    if (deckArea === 'projects' && activeProjectDeck) {
      return safeFlashcards.filter((c) => c.deckId === activeProjectDeck.id);
    }
    return dailyCards;
  }, [deckArea, activeProjectDeck, safeFlashcards, dailyCards]);

  const langCounts = useMemo(() => {
    const counts = { all: baseScopedCards.length, en: 0, zh: 0, fr: 0 };
    for (const c of baseScopedCards) {
      const code = c.lang || detectCardLang(c.term);
      if (counts[code] !== undefined) counts[code] += 1;
    }
    return counts;
  }, [baseScopedCards]);

  const scopedCards = useMemo(() => {
    if (langFilter === 'all') return baseScopedCards;
    return baseScopedCards.filter((c) => (c.lang || detectCardLang(c.term)) === langFilter);
  }, [baseScopedCards, langFilter]);

  // Reset ALL mode states cleanly whenever switching between Daily, Project Deck, or Language Filter
  useEffect(() => {
    setActiveGameMode(null);
    setFlipDeck([]);
    setFlipIdx(0);
    setIsFlipped(false);
    setShowContextHint(false);
    setFlipCorrectCount(0);
    setFlipForgotCount(0);
    setFlipXpEarned(0);
    setFlipCombo(0);
    setFlipFinished(false);
    setQuizQuestions([]);
    setQuizIdx(0);
    setQuizSelected(null);
    setQuizScore(0);
    setQuizCombo(0);
    setQuizLastXp(0);
    setQuizFinished(false);
    setDictDeck([]);
    setDictIdx(0);
    setDictInput('');
    setDictRevealChars(0);
    setDictResult(null);
    setDictScore(0);
    setDictCombo(0);
    setDictLastXp(0);
    setDictFinished(false);
    setMatchTiles([]);
    setSelectedTileId(null);
    setMatchedPairIds(new Set());
    setWrongPairTileIds([]);
    setMatchStartMs(null);
    setMatchElapsedMs(0);
    setMatchCompletedMs(null);
    setMatchIsNewRecord(false);
    setMatchMisses(0);
    setEditingId(null);
    setShowAddForm(false);
  }, [deckArea, activeProjectDeckId, langFilter]);

  const todayIsoPrefix = new Date().toISOString().slice(0, 10);
  const reviewedTodayCount = useMemo(
    () =>
      dailyCards.filter(
        (c) => c.lastReviewedAt && String(c.lastReviewedAt).slice(0, 10) === todayIsoPrefix
      ).length,
    [dailyCards, todayIsoPrefix]
  );

  const handleChangeDailyGoal = (val) => {
    setDailyGoal(val);
    saveDailyVocabGoal(val);
    onChangeDailyVocabGoal?.(val);
  };

  const handleCreateProjectDeckSubmit = (e) => {
    e.preventDefault();
    if (!newDeckName.trim()) {
      onNotify?.('Hãy nhập tên cho Bộ thẻ / Project mới nhé!', 'info');
      return;
    }
    const created = onCreateDeck?.(newDeckName.trim());
    setNewDeckName('');
    setShowNewDeckInput(false);
    if (created?.id) {
      setActiveProjectDeckId(created.id);
    }
  };

  // Add & Manage Vocabulary Overview state (3 languages: 'en' | 'zh' | 'fr')
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLang, setNewLang] = useState('en'); // 'en' | 'zh' | 'fr'
  const [newTerm, setNewTerm] = useState('');
  const [newPhonetic, setNewPhonetic] = useState('');
  const [newSinoVietnamese, setNewSinoVietnamese] = useState('');
  const [newPartOfSpeech, setNewPartOfSpeech] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExplanation, setNewExplanation] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newExampleVi, setNewExampleVi] = useState('');
  const [isAutofilling, setIsAutofilling] = useState(false);
  const newTermInputRef = useRef(null);

  const openAddModal = (presetLang = null) => {
    const chosen = presetLang || (langFilter !== 'all' ? langFilter : 'en');
    setNewLang(chosen);
    setShowAddForm(true);
  };

  const insertCharIntoInput = (ref, value, setter, ch) => {
    const el = ref?.current;
    if (!el) {
      setter((value || '') + ch);
      return;
    }
    const start = el.selectionStart ?? (value || '').length;
    const end = el.selectionEnd ?? (value || '').length;
    const nextVal = (value || '').slice(0, start) + ch + (value || '').slice(end);
    setter(nextVal);
    window.requestAnimationFrame(() => {
      el.focus();
      try {
        el.setSelectionRange(start + ch.length, start + ch.length);
      } catch {
        // ignore
      }
    });
  };

  const handleAutofillNewWord = async () => {
    if (userAccess && !userAccess.hasAiVocab3Langs) {
      const msg =
        'Tính năng Từ vựng AI 3 ngôn ngữ (tự tra IPA/Pinyin, Hán Việt & ví dụ) có trong Dùng thử 24h, Pro và Premium. Bạn vẫn có thể tự thêm từ vựng thủ công hoàn toàn miễn phí!';
      onNotify?.(msg, 'info');
      onOpenPricing?.('pro', msg);
      return;
    }
    const clean = newTerm.trim();
    if (!clean) {
      onNotify?.('Hãy nhập từ vựng bạn muốn tra trước khi bấm AI tự động điền nhé!', 'info');
      newTermInputRef.current?.focus();
      return;
    }
    setIsAutofilling(true);
    try {
      const filled = await autofillVocabularyWithAI({
        apiKey,
        model,
        term: clean,
        lang: newLang,
      });
      if (filled.term) setNewTerm(filled.term);
      setNewPhonetic(filled.phonetic || '');
      setNewSinoVietnamese(filled.lang === 'zh' ? filled.sinoVietnamese || '' : '');
      setNewPartOfSpeech(filled.partOfSpeech || '');
      setNewMeaning(filled.meaning || '');
      setNewExplanation(filled.explanation || '');
      setNewExample(filled.example || '');
      setNewExampleVi(filled.exampleVi || '');
      onNotify?.(
        `✨ AI đã tự động điền chuẩn ${LANG_META[newLang]?.label || ''} cho "${filled.term || clean}"!`,
        'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể gọi AI tự động điền lúc này. Bạn thử lại nhé!', 'error');
    } finally {
      setIsAutofilling(false);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [listFilter, setListFilter] = useState('all'); // 'all' | 'due' | 'mastered'
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  // =========================================================
  // MODE 1: LẬT THẺ THÔNG MINH (FLASHCARD + SRS FOCUS ROUND)
  // =========================================================
  const [flipDeck, setFlipDeck] = useState([]);
  const [flipIdx, setFlipIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showContextHint, setShowContextHint] = useState(false);
  const [flipCorrectCount, setFlipCorrectCount] = useState(0);
  const [flipForgotCount, setFlipForgotCount] = useState(0);
  const [flipXpEarned, setFlipXpEarned] = useState(0);
  const [flipCombo, setFlipCombo] = useState(0);
  const [flipFinished, setFlipFinished] = useState(false);

  const dueCards = useMemo(() => {
    const now = Date.now();
    return scopedCards.filter((c) => !c.nextReviewAt || new Date(c.nextReviewAt).getTime() <= now);
  }, [scopedCards]);

  const startFlipSession = () => {
    if (scopedCards.length === 0) return;
    const sourcePool = dueCards.length > 0 ? dueCards : scopedCards;
    const roundCards = shuffleArray(sourcePool).slice(0, 10);
    setFlipDeck(roundCards);
    setFlipIdx(0);
    setIsFlipped(false);
    setShowContextHint(false);
    setFlipCorrectCount(0);
    setFlipForgotCount(0);
    setFlipXpEarned(0);
    setFlipCombo(0);
    setFlipFinished(false);
  };

  // Resolve latest card metadata (e.g. if AI finished enriching a card) while keeping stable round order
  const currentSrsCard = useMemo(() => {
    const rawCard = flipDeck[flipIdx];
    if (!rawCard) return null;
    return safeFlashcards.find((c) => c.id === rawCard.id) || rawCard;
  }, [flipDeck, flipIdx, safeFlashcards]);

  const handleSrsRate = (rating) => {
    if (!currentSrsCard || flipFinished) return;
    const now = Date.now();
    let nextCorrect = flipCorrectCount;

    if (rating === 'forgot') {
      playGameSound('wrong', soundMuted);
      onUpdateFlashcard?.(currentSrsCard.id, {
        status: 'learning',
        srsLevel: 0,
        nextReviewAt: new Date(now).toISOString(),
        lastReviewedAt: new Date(now).toISOString(),
      });
      setFlipForgotCount((c) => c + 1);
      setFlipCombo(0);
    } else if (rating === 'hard') {
      playGameSound('correct', soundMuted);
      onUpdateFlashcard?.(currentSrsCard.id, {
        status: 'learning',
        srsLevel: 1,
        nextReviewAt: new Date(now + 1 * 86400000).toISOString(),
        lastReviewedAt: new Date(now).toISOString(),
      });
      onAwardXp?.(5);
      nextCorrect += 1;
      setFlipCorrectCount(nextCorrect);
      setFlipXpEarned((xp) => xp + 5);
      setFlipCombo((c) => c + 1);
    } else if (rating === 'easy') {
      playGameSound('match', soundMuted);
      onUpdateFlashcard?.(currentSrsCard.id, {
        status: 'mastered',
        srsLevel: 2,
        nextReviewAt: new Date(now + 3 * 86400000).toISOString(),
        lastReviewedAt: new Date(now).toISOString(),
      });
      onAwardXp?.(10);
      nextCorrect += 1;
      setFlipCorrectCount(nextCorrect);
      setFlipXpEarned((xp) => xp + 10);
      setFlipCombo((c) => c + 1);
    }

    setIsFlipped(false);
    setShowContextHint(false);

    if (flipIdx + 1 >= flipDeck.length) {
      setFlipFinished(true);
      const pct = Math.round((nextCorrect / Math.max(1, flipDeck.length)) * 100);
      if (pct >= 80) {
        playGameSound('win', soundMuted);
        confetti({
          particleCount: 65,
          spread: 70,
          origin: { y: 0.65 },
          colors: ['#FADADD', '#FFE28A', '#A8E6CF', '#FF8B94'],
        });
      }
    } else {
      setFlipIdx((prev) => prev + 1);
    }
  };

  // =========================================================
  // MODE 2: TRẮC NGHIỆM PHẢN XẠ (QUIZ 4 ĐÁP ÁN + ĐẾM NGƯỢC)
  // =========================================================
  const QUIZ_SECONDS = 12;
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizSelected, setQuizSelected] = useState(null); // string | '__TIMEOUT__' | null
  const [quizTimeLeft, setQuizTimeLeft] = useState(QUIZ_SECONDS);
  const [quizScore, setQuizScore] = useState(0);
  const [quizCombo, setQuizCombo] = useState(0);
  const [quizLastXp, setQuizLastXp] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  const buildQuizRound = () => {
    if (scopedCards.length === 0) return;
    const pool = shuffleArray(scopedCards).slice(0, 10);
    const questions = pool.map((card, idx) => {
      const cardLang = card.lang || detectCardLang(card.term);
      const askForMeaning = idx % 2 === 0; // Alternate: Term -> Meaning & Meaning -> Term
      const sameLangOthers = baseScopedCards.filter(
        (c) => c.id !== card.id && (c.lang || detectCardLang(c.term)) === cardLang
      );
      const otherCards = scopedCards.filter(
        (c) => c.id !== card.id && !sameLangOthers.some((s) => s.id === c.id)
      );
      const langFallbacks =
        FALLBACK_DISTRACTORS_BY_LANG[cardLang] || FALLBACK_DISTRACTORS_BY_LANG.en;
      const distractorPool = [
        ...shuffleArray(sameLangOthers.map((c) => ({ term: c.term, meaning: c.meaning }))),
        ...shuffleArray(langFallbacks),
        ...shuffleArray(otherCards.map((c) => ({ term: c.term, meaning: c.meaning }))),
      ];

      const correctText = askForMeaning ? card.meaning : card.term;
      const wrongTexts = [];
      for (const d of distractorPool) {
        const candidate = askForMeaning ? d.meaning : d.term;
        if (
          candidate &&
          candidate.toLowerCase() !== String(correctText || '').toLowerCase() &&
          !wrongTexts.some((w) => w.toLowerCase() === candidate.toLowerCase())
        ) {
          wrongTexts.push(candidate);
        }
        if (wrongTexts.length === 3) break;
      }

      return {
        id: `${card.id}_${idx}`,
        card,
        askForMeaning,
        prompt: askForMeaning ? card.term : card.meaning,
        subPrompt: askForMeaning ? card.phonetic || card.partOfSpeech || '' : card.partOfSpeech || '',
        correctText,
        options: shuffleArray([correctText, ...wrongTexts]),
      };
    });

    setQuizQuestions(questions);
    setQuizIdx(0);
    setQuizSelected(null);
    setQuizTimeLeft(QUIZ_SECONDS);
    setQuizScore(0);
    setQuizCombo(0);
    setQuizLastXp(0);
    setQuizFinished(false);
  };

  useEffect(() => {
    if (activeGameMode === 'quiz' && scopedCards.length > 0 && quizQuestions.length === 0) {
      buildQuizRound();
    }
  }, [activeGameMode, scopedCards.length, quizQuestions.length]);

  // Countdown timer for active quiz question (automatically pauses while Keep-Alive tab is hidden!)
  useEffect(() => {
    if (
      !isTabActive ||
      activeGameMode !== 'quiz' ||
      quizFinished ||
      quizSelected !== null ||
      quizQuestions.length === 0
    ) {
      return;
    }
    if (quizTimeLeft <= 0) {
      setQuizSelected('__TIMEOUT__');
      setQuizCombo(0);
      playGameSound('wrong', soundMuted);
      return;
    }
    const timer = window.setTimeout(() => {
      setQuizTimeLeft((t) => t - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    isTabActive,
    activeGameMode,
    quizFinished,
    quizSelected,
    quizTimeLeft,
    quizQuestions.length,
    soundMuted,
  ]);

  const currentQuizQ = quizQuestions[quizIdx] || null;

  const handleQuizPick = (option) => {
    if (!currentQuizQ || quizSelected !== null) return;
    setQuizSelected(option);
    const isRight = option === currentQuizQ.correctText;
    if (isRight) {
      setQuizScore((s) => s + 1);
      setQuizCombo((c) => c + 1);
      playGameSound('correct', soundMuted);
    } else {
      setQuizCombo(0);
      playGameSound('wrong', soundMuted);
    }
    speakVocabulary(currentQuizQ.card.term, { lang: currentQuizQ.card.lang });
  };

  const handleQuizNext = () => {
    if (quizIdx + 1 >= quizQuestions.length) {
      setQuizFinished(true);
      const pct = Math.round((quizScore / Math.max(1, quizQuestions.length)) * 100);
      const xp = quizScore * 8 + (pct >= 80 ? 20 : 0);
      setQuizLastXp(xp);
      if (xp > 0) onAwardXp?.(xp);
      if (pct >= 80) {
        playGameSound('win', soundMuted);
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.65 },
          colors: ['#FADADD', '#FFE28A', '#A8E6CF', '#FF8B94'],
        });
      }
    } else {
      setQuizIdx((i) => i + 1);
      setQuizSelected(null);
      setQuizTimeLeft(QUIZ_SECONDS);
    }
  };

  // Keyboard 1-4 shortcuts for Quiz mode (ONLY active inside Focus Quiz view!)
  useEffect(() => {
    if (!isTabActive || activeGameMode !== 'quiz' || quizFinished || !currentQuizQ) return;
    const onKey = (e) => {
      if (!isTabActive) return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (quizSelected !== null && e.key === 'Enter') {
        e.preventDefault();
        handleQuizNext();
        return;
      }
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx !== -1 && quizSelected === null && currentQuizQ.options[idx]) {
        e.preventDefault();
        handleQuizPick(currentQuizQ.options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isTabActive, activeGameMode, quizFinished, currentQuizQ, quizSelected]);

  // =========================================================
  // MODE 3: NGHE & GÕ CHÍNH TẢ (DICTATION & SPELLING)
  // =========================================================
  const [dictDeck, setDictDeck] = useState([]);
  const [dictIdx, setDictIdx] = useState(0);
  const [dictInput, setDictInput] = useState('');
  const [dictRevealChars, setDictRevealChars] = useState(0);
  const [dictResult, setDictResult] = useState(null); // null | 'correct' | 'wrong'
  const [dictScore, setDictScore] = useState(0);
  const [dictCombo, setDictCombo] = useState(0);
  const [dictLastXp, setDictLastXp] = useState(0);
  const [dictShowMeaning, setDictShowMeaning] = useState(true);
  const [dictFinished, setDictFinished] = useState(false);
  const dictInputRef = useRef(null);

  const startDictationRound = () => {
    if (scopedCards.length === 0) return;
    const deck = shuffleArray(scopedCards).slice(0, 10);
    setDictDeck(deck);
    setDictIdx(0);
    setDictInput('');
    setDictRevealChars(0);
    setDictResult(null);
    setDictScore(0);
    setDictCombo(0);
    setDictLastXp(0);
    setDictFinished(false);
    if (deck[0]) {
      window.setTimeout(
        () => speakVocabulary(deck[0].term, { lang: deck[0].lang }),
        250
      );
    }
  };

  useEffect(() => {
    if (activeGameMode === 'listen_type' && scopedCards.length > 0 && dictDeck.length === 0) {
      startDictationRound();
    }
  }, [activeGameMode, scopedCards.length, dictDeck.length]);

  const currentDictCard = dictDeck[dictIdx] || null;

  const checkDictationAnswer = (e) => {
    e?.preventDefault();
    if (!currentDictCard) return;

    if (dictResult !== null) {
      // Advance to next word on Enter
      if (dictIdx + 1 >= dictDeck.length) {
        setDictFinished(true);
        const pct = Math.round((dictScore / Math.max(1, dictDeck.length)) * 100);
        const xp = dictScore * 10 + (pct >= 80 ? 20 : 0);
        setDictLastXp(xp);
        if (xp > 0) onAwardXp?.(xp);
        if (pct >= 80) {
          playGameSound('win', soundMuted);
          confetti({ particleCount: 65, spread: 65, origin: { y: 0.65 } });
        }
      } else {
        const nextCard = dictDeck[dictIdx + 1];
        setDictIdx((i) => i + 1);
        setDictInput('');
        setDictRevealChars(0);
        setDictResult(null);
        window.setTimeout(() => {
          speakVocabulary(nextCard.term, { lang: nextCard.lang });
          dictInputRef.current?.focus();
        }, 180);
      }
      return;
    }

    const typed = stripToneAndDiacritics(dictInput);
    if (!typed) {
      onNotify?.('Hãy nghe phát âm và gõ từ bạn nghe được nhé!', 'info');
      return;
    }

    const cardLang = currentDictCard.lang || detectCardLang(currentDictCard.term);
    const targetNorm = stripToneAndDiacritics(currentDictCard.term);
    const isChinese = cardLang === 'zh' || /[\u4e00-\u9fff]/.test(currentDictCard.term);
    const isFrench = cardLang === 'fr';

    // Chinese: accept Hanzi OR Pinyin (with or without tone marks/spaces)
    const pinyinNorm = isChinese
      ? stripToneAndDiacritics((currentDictCard.phonetic || '').replace(/[/[\]()]/g, ''))
      : '';
    const pinyinCompact = pinyinNorm.replace(/\s+/g, '');
    const typedCompact = typed.replace(/\s+/g, '');

    // French: accept full accented word, diacritic-stripped, OR without leading article (le/la/l'/un/une)
    const frenchBaseTarget = isFrench
      ? stripToneAndDiacritics(stripFrenchArticle(currentDictCard.term))
      : '';
    const frenchBaseTyped = isFrench ? stripToneAndDiacritics(stripFrenchArticle(dictInput)) : '';

    const isCorrect =
      typed === targetNorm ||
      (isChinese &&
        pinyinCompact.length >= 2 &&
        (typed === pinyinNorm || typedCompact === pinyinCompact)) ||
      (isFrench &&
        frenchBaseTarget.length >= 2 &&
        (typed === frenchBaseTarget ||
          (frenchBaseTyped.length >= 2 && frenchBaseTyped === frenchBaseTarget)));

    if (isCorrect) {
      setDictResult('correct');
      setDictScore((s) => s + 1);
      setDictCombo((c) => c + 1);
      playGameSound('correct', soundMuted);
    } else {
      setDictResult('wrong');
      setDictCombo(0);
      playGameSound('wrong', soundMuted);
    }
  };

  const getDictationMaskHint = () => {
    if (!currentDictCard || dictRevealChars <= 0) return '';
    const raw = currentDictCard.term.trim();
    const isChinese = /[\u4e00-\u9fff]/.test(raw);
    const source =
      isChinese && currentDictCard.phonetic
        ? `${raw.slice(0, dictRevealChars)}${' _'.repeat(Math.max(0, raw.length - dictRevealChars))}  (${currentDictCard.phonetic.slice(0, dictRevealChars + 2)}...)`
        : raw
            .split('')
            .map((ch, idx) => (ch === ' ' ? '  ' : idx < dictRevealChars ? ch : '_'))
            .join(' ');
    return source;
  };

  // =========================================================
  // MODE 4: NỐI TỪ TỐC ĐỘ (MATCH GAME — LƯỚI 12 Ô)
  // =========================================================
  const [matchTiles, setMatchTiles] = useState([]);
  const [selectedTileId, setSelectedTileId] = useState(null);
  const [matchedPairIds, setMatchedPairIds] = useState(new Set());
  const [wrongPairTileIds, setWrongPairTileIds] = useState([]);
  const [matchStartMs, setMatchStartMs] = useState(null);
  const [matchElapsedMs, setMatchElapsedMs] = useState(0);
  const [matchCompletedMs, setMatchCompletedMs] = useState(null);
  const [matchIsNewRecord, setMatchIsNewRecord] = useState(false);
  const [bestMatchMs, setBestMatchMs] = useState(() => readBestMatchTime());
  const [matchMisses, setMatchMisses] = useState(0);

  const startMatchGame = () => {
    if (scopedCards.length < 2) {
      setMatchTiles([]);
      return;
    }
    const chosen = shuffleArray(scopedCards).slice(0, 6);
    const tiles = shuffleArray(
      chosen.flatMap((card) => [
        {
          tileId: `term_${card.id}`,
          pairId: card.id,
          side: 'term',
          lang: card.lang || detectCardLang(card.term),
          text: card.term,
          sub: card.phonetic || '',
        },
        {
          tileId: `mean_${card.id}`,
          pairId: card.id,
          side: 'meaning',
          text: card.meaning,
          sub: card.partOfSpeech || '',
        },
      ])
    );

    setMatchTiles(tiles);
    setSelectedTileId(null);
    setMatchedPairIds(new Set());
    setWrongPairTileIds([]);
    setMatchStartMs(null);
    setMatchElapsedMs(0);
    setMatchCompletedMs(null);
    setMatchIsNewRecord(false);
    setMatchMisses(0);
  };

  useEffect(() => {
    if (activeGameMode === 'match' && scopedCards.length >= 2 && matchTiles.length === 0) {
      startMatchGame();
    }
  }, [activeGameMode, scopedCards.length, matchTiles.length]);

  useEffect(() => {
    if (!isTabActive || activeGameMode !== 'match' || !matchStartMs || matchCompletedMs !== null) {
      return;
    }
    const timer = window.setInterval(() => {
      setMatchElapsedMs(Date.now() - matchStartMs);
    }, 100);
    return () => window.clearInterval(timer);
  }, [isTabActive, activeGameMode, matchStartMs, matchCompletedMs]);

  const exitGameMode = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    setActiveGameMode(null);
  }, []);

  const launchGameMode = (mode) => {
    if (scopedCards.length === 0) {
      onNotify?.('Chưa có từ vựng nào trong mục này — hãy thêm từ hoặc nạp 9 từ mẫu trước nhé!', 'info');
      return;
    }
    if (mode === 'flip') startFlipSession();
    if (mode === 'quiz') buildQuizRound();
    if (mode === 'listen_type') startDictationRound();
    if (mode === 'match') startMatchGame();
    setActiveGameMode(mode);
  };

  // Lock background page scroll + Escape to exit while Dedicated Focus Game View is open
  useEffect(() => {
    if (!activeGameMode || !isTabActive || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        exitGameMode();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [activeGameMode, isTabActive, exitGameMode]);

  const handleTileClick = (tile) => {
    if (matchedPairIds.has(tile.pairId) || wrongPairTileIds.length > 0) return;

    const now = Date.now();
    const effectiveStart = matchStartMs || now;
    if (!matchStartMs) setMatchStartMs(now);

    if (tile.side === 'term') {
      speakVocabulary(tile.text, { lang: tile.lang, rate: 1.0 });
    }

    if (!selectedTileId) {
      setSelectedTileId(tile.tileId);
      return;
    }

    if (selectedTileId === tile.tileId) {
      setSelectedTileId(null);
      return;
    }

    const firstTile = matchTiles.find((t) => t.tileId === selectedTileId);
    if (!firstTile) {
      setSelectedTileId(tile.tileId);
      return;
    }

    // Check pair match (same pairId, opposite sides)
    if (firstTile.pairId === tile.pairId && firstTile.side !== tile.side) {
      const nextMatched = new Set(matchedPairIds);
      nextMatched.add(tile.pairId);
      setMatchedPairIds(nextMatched);
      setSelectedTileId(null);

      const totalPairs = matchTiles.length / 2;
      if (nextMatched.size >= totalPairs) {
        const finalMs = Date.now() - effectiveStart;
        setMatchElapsedMs(finalMs);
        setMatchCompletedMs(finalMs);
        playGameSound('win', soundMuted);
        confetti({
          particleCount: 80,
          spread: 75,
          origin: { y: 0.6 },
          colors: ['#FADADD', '#FFE28A', '#A8E6CF', '#FF8B94'],
        });
        onAwardXp?.(25);

        if (!bestMatchMs || finalMs < bestMatchMs) {
          setBestMatchMs(finalMs);
          saveBestMatchTime(finalMs);
          setMatchIsNewRecord(true);
          onNotify?.(
            `🏆 Kỷ lục mới: ${(finalMs / 1000).toFixed(1)} giây (+25 XP)!`,
            'success'
          );
        }
      } else {
        playGameSound('match', soundMuted);
      }
    } else {
      playGameSound('wrong', soundMuted);
      setMatchMisses((m) => m + 1);
      setWrongPairTileIds([firstTile.tileId, tile.tileId]);
      setSelectedTileId(null);
      window.setTimeout(() => {
        setWrongPairTileIds([]);
      }, 450);
    }
  };

  // =========================================================
  // VOCAB MANAGER HELPERS (ADD / EDIT / DELETE / LOAD SAMPLE)
  // =========================================================
  const handleCreateCard = (e) => {
    e.preventDefault();
    if (!newTerm.trim() || !newMeaning.trim()) {
      onNotify?.('Bạn nhớ nhập cả từ vựng và nghĩa tiếng Việt nhé!', 'info');
      return;
    }
    const targetDeckId =
      deckArea === 'projects' && activeProjectDeck ? activeProjectDeck.id : DEFAULT_DECK_ID;
    const targetDeckName =
      deckArea === 'projects' && activeProjectDeck
        ? activeProjectDeck.name
        : DEFAULT_DECK_NAME;
    const nowIso = new Date().toISOString();
    const cleanWord = newTerm.trim();
    const cleanMeaning = newMeaning.trim();
    onAddFlashcard?.({
      id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      word: cleanWord,
      term: cleanWord,
      lang: newLang,
      phonetic: newPhonetic.trim(),
      sinoVietnamese: newLang === 'zh' ? newSinoVietnamese.trim() : '',
      partOfSpeech: newPartOfSpeech.trim(),
      meaning_vi: cleanMeaning,
      meaning: cleanMeaning,
      explanation: newExplanation.trim() || 'Thẻ từ vựng tự thêm trong Thamie Study.',
      example: newExample.trim(),
      exampleVi: newExampleVi.trim(),
      sourceTitle: targetDeckName,
      deckId: targetDeckId,
      deckName: targetDeckName,
      deck_name: targetDeckName,
      status: 'learning',
      srsLevel: 0,
      nextReviewAt: nowIso,
      createdAt: nowIso,
      created_at: nowIso,
    });
    setNewTerm('');
    setNewPhonetic('');
    setNewSinoVietnamese('');
    setNewPartOfSpeech('');
    setNewMeaning('');
    setNewExplanation('');
    setNewExample('');
    setNewExampleVi('');
    setShowAddForm(false);
    onNotify?.(
      `Đã thêm từ ${LANG_META[newLang]?.badgeLabel || ''} "${cleanWord}" vào kho! ⭐`,
      'success'
    );
  };

  const handleLoadSamplePack = () => {
    const targetDeckId =
      deckArea === 'projects' && activeProjectDeck ? activeProjectDeck.id : DEFAULT_DECK_ID;
    const targetDeckName =
      deckArea === 'projects' && activeProjectDeck
        ? activeProjectDeck.name
        : DEFAULT_DECK_NAME;
    const nowIso = new Date().toISOString();
    SAMPLE_VOCAB_PACK.forEach((item, idx) => {
      onAddFlashcard?.({
        id: `fc_sample_${Date.now()}_${idx}`,
        ...item,
        word: item.term,
        lang: item.lang,
        sinoVietnamese: item.sinoVietnamese || '',
        meaning_vi: item.meaning,
        sourceTitle: 'Bộ từ mẫu 3 ngôn ngữ (Anh · Trung · Pháp)',
        deckId: targetDeckId,
        deckName: targetDeckName,
        deck_name: targetDeckName,
        status: 'learning',
        srsLevel: 0,
        nextReviewAt: nowIso,
        createdAt: nowIso,
        created_at: nowIso,
      });
    });
    onNotify?.(
      '✨ Đã nạp 9 từ mẫu (3 Anh IELTS + 3 Trung HSK + 3 Pháp giao tiếp) để chơi thử đủ 4 chế độ!',
      'success'
    );
  };

  const startEditingCard = (card) => {
    setEditingId(card.id);
    setEditDraft({
      lang: card.lang || detectCardLang(card.term),
      term: card.word || card.term || '',
      phonetic: card.phonetic || '',
      sinoVietnamese: card.sinoVietnamese || '',
      partOfSpeech: card.partOfSpeech || '',
      meaning: card.meaning_vi || card.meaning || '',
      explanation: card.explanation || '',
      example: card.example || '',
    });
  };

  const saveEditedCard = (cardId) => {
    if (!editDraft.term?.trim() || !editDraft.meaning?.trim()) {
      onNotify?.('Từ vựng và nghĩa tiếng Việt không được để trống!', 'info');
      return;
    }
    const cleanWord = editDraft.term.trim();
    const cleanMeaning = editDraft.meaning.trim();
    const chosenLang = editDraft.lang || detectCardLang(cleanWord);
    onUpdateFlashcard?.(cardId, {
      word: cleanWord,
      term: cleanWord,
      lang: chosenLang,
      phonetic: (editDraft.phonetic || '').trim(),
      sinoVietnamese: chosenLang === 'zh' ? (editDraft.sinoVietnamese || '').trim() : '',
      partOfSpeech: (editDraft.partOfSpeech || '').trim(),
      meaning_vi: cleanMeaning,
      meaning: cleanMeaning,
      explanation: (editDraft.explanation || '').trim(),
      example: (editDraft.example || '').trim(),
    });
    setEditingId(null);
    onNotify?.('Đã lưu chỉnh sửa nghĩa từ vựng! ✨', 'success');
  };

  const filteredOverviewCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    return scopedCards.filter((c) => {
      if (listFilter === 'due' && c.nextReviewAt && new Date(c.nextReviewAt).getTime() > now) {
        return false;
      }
      if (listFilter === 'mastered' && c.status !== 'mastered') {
        return false;
      }
      if (!q) return true;
      return (
        (c.term || '').toLowerCase().includes(q) ||
        (c.meaning || '').toLowerCase().includes(q) ||
        (c.phonetic || '').toLowerCase().includes(q) ||
        (c.sinoVietnamese || '').toLowerCase().includes(q) ||
        (c.explanation || '').toLowerCase().includes(q)
      );
    });
  }, [scopedCards, searchQuery, listFilter]);

  const masteredCount = scopedCards.filter((c) => c.status === 'mastered').length;
  const isShowingProjectsList = deckArea === 'projects' && !activeProjectDeck;
  const dailyGoalPct = Math.min(100, Math.round((reviewedTodayCount / Math.max(1, dailyGoal)) * 100));

  return (
    <div data-no-vocab-highlight="true" className="w-[calc(100%-24px)] sm:w-full max-w-5xl mx-auto sm:px-4 pb-8 md:pb-24 pt-3 sm:pt-4">
      {/* Compact Frosted Glass Header + 2 Main Areas Switcher */}
      <div className="page-header-glass p-4 sm:p-5 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl glass-inset flex items-center justify-center shrink-0 text-[#D97A87]">
              <Layers className="w-4.5 h-4.5" strokeWidth={1.75} />
            </span>
            <h2 className="page-header-title font-display font-semibold text-lg sm:text-2xl truncate">
              {t('flashcards.title')}
            </h2>
            <InfoTooltip
              content={t('flashcards.totalSummary', {
                total: safeFlashcards.length,
                daily: dailyCards.length,
                decks: flashcardDecks.length,
              })}
              position="bottom"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                if (userAccess && !userAccess.canExportPdf) {
                  const msg = 'Tính năng Xuất sổ từ vựng ra PDF sắc nét dành riêng cho gói Premium!';
                  onNotify?.(msg, 'info');
                  onOpenPricing?.('premium', msg);
                  return;
                }
                const targetCards = scopedCards.length > 0 ? scopedCards : safeFlashcards;
                if (targetCards.length === 0) {
                  onNotify?.('Chưa có thẻ từ vựng nào để xuất PDF!', 'info');
                  return;
                }
                const { exportFlashcardsToPdf } = await import('../utils/pdfExportHelper');
                const ok = exportFlashcardsToPdf(targetCards, {
                  title: activeProjectDeck?.name || 'Sổ từ vựng Thamie Study',
                });
                if (ok) {
                  onNotify?.(`Đang mở khung Xuất PDF cho ${targetCards.length} từ vựng...`, 'success');
                }
              }}
              className="btn-cream min-h-[44px] px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
              title={
                userAccess?.canExportPdf
                  ? 'Xuất danh sách từ vựng ra file PDF trình bày đẹp'
                  : 'Gói Premium — Xuất từ vựng ra PDF'
              }
            >
              <FileDown className="w-4 h-4 text-violet-600" strokeWidth={1.75} />
              <span>Xuất PDF</span>
              {userAccess && !userAccess.canExportPdf && (
                <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-700">
                  VIP
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSoundMuted((m) => !m)}
              className="btn-cream min-h-[44px] px-3.5 py-2 text-xs"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Volume2 className="w-4 h-4" strokeWidth={1.75} />
              )}
              {soundMuted ? t('flashcards.soundMuted') : t('flashcards.soundOn')}
            </button>
            {!isShowingProjectsList && (
              <button
                type="button"
                onClick={() => openAddModal()}
                className="btn-cocoa min-h-[44px] px-4 py-2 text-xs sm:text-sm"
              >
                <Plus className="w-4 h-4" strokeWidth={1.75} />
                {t('flashcards.addNewBtn')}
              </button>
            )}
          </div>
        </div>

        {/* 2 Concise Primary Area Tabs (1-col mobile, 2-col tablet+) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-4">
          <Tooltip
            content={t('flashcards.areaDailySub', {
              reviewed: reviewedTodayCount,
              goal: dailyGoal,
              count: dailyCards.length,
            })}
            position="bottom"
            className="w-full"
          >
            <button
              type="button"
              onClick={() => {
                setDeckArea('daily');
                setActiveProjectDeckId(null);
              }}
              className={`w-full px-4 py-2.5 rounded-2xl text-left transition-all flex items-center justify-between gap-2 ${
                deckArea === 'daily'
                  ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                  : 'glass-inset text-[#5C4033] hover:bg-black/[0.06]'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-bold text-xs sm:text-sm truncate">
                <Calendar
                  className={`w-4 h-4 shrink-0 ${
                    deckArea === 'daily' ? 'text-[#FFE28A]' : 'text-[#D97A87]'
                  }`}
                  strokeWidth={1.75}
                />
                <span className="truncate">{t('flashcards.areaDailyTitle')}</span>
              </span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${
                  deckArea === 'daily'
                    ? 'bg-white/20 text-[#FFFDF5]'
                    : 'bg-black/[0.06] text-[#5C4033]'
                }`}
              >
                {dailyCards.length}
              </span>
            </button>
          </Tooltip>

          <Tooltip content={t('flashcards.areaProjectsSub')} position="bottom" className="w-full">
            <button
              type="button"
              onClick={() => {
                setDeckArea('projects');
                setActiveProjectDeckId(null);
              }}
              className={`w-full px-4 py-2.5 rounded-2xl text-left transition-all flex items-center justify-between gap-2 ${
                deckArea === 'projects'
                  ? 'bg-[#5C4033] text-[#FFFDF5] shadow-sm'
                  : 'glass-inset text-[#5C4033] hover:bg-black/[0.06]'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-bold text-xs sm:text-sm truncate">
                <FolderOpen
                  className={`w-4 h-4 shrink-0 ${
                    deckArea === 'projects' ? 'text-[#FFE28A]' : 'text-[#D9A526]'
                  }`}
                  strokeWidth={1.75}
                />
                <span className="truncate">{t('flashcards.areaProjectsTitle')}</span>
              </span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${
                  deckArea === 'projects'
                    ? 'bg-white/20 text-[#FFFDF5]'
                    : 'bg-black/[0.06] text-[#5C4033]'
                }`}
              >
                {flashcardDecks.length}
              </span>
            </button>
          </Tooltip>
        </div>

        {/* Daily Goal Banner (Borderless Inset) */}
        {deckArea === 'daily' && (
          <div className="mt-3.5 p-3.5 sm:p-4 rounded-2xl glass-inset flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-[#5C4033]">
                  <Target className="w-4 h-4 text-[#D97A87]" strokeWidth={1.75} />
                  {t('flashcards.goalProgress', {
                    reviewed: reviewedTodayCount,
                    goal: dailyGoal,
                    pct: dailyGoalPct,
                  })}
                </span>
                <span className="text-[#B93440]">
                  {t('flashcards.dueCount', { count: dueCards.length })}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-black/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${dailyGoalPct}%`,
                    background: 'linear-gradient(90deg, #E07A8B, #34D399)',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-semibold text-[#8C6D5D]">{t('flashcards.goalLabel')}</span>
              {[10, 15, 20].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleChangeDailyGoal(g)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    dailyGoal === g
                      ? 'bg-[#5C4033] text-[#FFFDF5]'
                      : 'bg-black/[0.04] text-[#7D5D4E] hover:bg-black/[0.08]'
                  }`}
                >
                  {g} {t('flashcards.wordsUnit')}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Active Project Deck Breadcrumb */}
        {deckArea === 'projects' && activeProjectDeck && (
          <div className="mt-3.5 p-3.5 rounded-2xl glass-inset flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveProjectDeckId(null)}
                className="btn-cream px-3 py-1.5 text-xs shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                {t('flashcards.allDecksBtn')}
              </button>
              <span className="font-display font-bold text-sm sm:text-base text-[#5C4033] truncate">
                {t('flashcards.studyingDeck', {
                  name: activeProjectDeck.name,
                  count: scopedCards.length,
                })}
              </span>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#D4F5E6] text-[#265C46]">
              {t('flashcards.masteredProgress', {
                mastered: masteredCount,
                total: scopedCards.length,
              })}
            </span>
          </div>
        )}

        {/* 4-Tab Language Filter Bar */}
        {!isShowingProjectsList && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/85 border-2 border-[#EFE2D2]">
            <span className="text-xs font-extrabold text-[#7D5D4E] pl-1.5">
              {t('flashcards.langFilterLabel')}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: t('flashcards.langAll'), count: langCounts.all },
                { id: 'en', label: t('flashcards.langEn'), count: langCounts.en },
                { id: 'zh', label: t('flashcards.langZh'), count: langCounts.zh },
                { id: 'fr', label: t('flashcards.langFr'), count: langCounts.fr },
              ].map((tab) => {
                const active = langFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLangFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 ${
                      active ? 'glass-pill-btn-active' : 'glass-pill-btn'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded-full min-w-[20px] text-center ${
                        active
                          ? 'bg-[#FFE28A] text-[#5C4033]'
                          : 'bg-[#FCE8EA] text-[#7D5D4E]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2×2 Card Grid of 4 Study Game Launchers (zero hover tooltip overlap, clean centered vertical stack!) */}
        {!isShowingProjectsList && (
          <div
            data-vocab-mode-grid="true"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 mt-3.5"
          >
            {GAME_MODE_CARDS.map((card) => {
              const Icon = card.icon;
              const disabled = scopedCards.length === 0;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-vocab-mode-card={card.id}
                  onClick={() => launchGameMode(card.id)}
                  className={`group w-full min-h-[86px] sm:min-h-[96px] px-3 py-3 sm:px-4 sm:py-3.5 rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/90 dark:border-white/15 shadow-sm transition-all active:scale-[0.98] flex flex-col items-center justify-center text-center gap-1 ${
                    disabled
                      ? 'opacity-65 cursor-pointer'
                      : `${card.hoverClass} hover:bg-white dark:hover:bg-slate-800/90 hover:shadow-md`
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${card.badgeClass}`}
                  >
                    <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" strokeWidth={2} />
                  </span>
                  <span className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white leading-tight">
                    {card.label}
                  </span>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-snug">
                    {card.desc}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* AREA 2: PROJECT DECKS DIRECTORY ("Các Bộ thẻ / Project của tôi") */}
      {isShowingProjectsList ? (
        <div className="space-y-5 animate-pop-in">
          <div className="page-header-glass px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="page-header-title font-display text-lg sm:text-xl">
                📁 Bộ thẻ của tôi ({flashcardDecks.length})
              </h3>
              <InfoTooltip
                content="Mỗi Bộ thẻ có đủ 4 chế độ: Lật thẻ, Trắc nghiệm, Nghe & Gõ, Nối từ"
                position="bottom"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowNewDeckInput((v) => !v)}
              className="btn-pink px-4 py-2 text-xs sm:text-sm shrink-0"
            >
              <FolderPlus className="w-4 h-4" />
              Tạo Bộ thẻ
            </button>
          </div>

          {showNewDeckInput && (
            <form
              onSubmit={handleCreateProjectDeckSubmit}
              className="card-pastel p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 animate-pop-in"
            >
              <input
                type="text"
                value={newDeckName}
                onChange={(e) => setNewDeckName(e.target.value)}
                placeholder="Nhập tên Bộ thẻ / Project (VD: IELTS Reading - Environment)..."
                className="flex-1 px-4 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                autoFocus
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewDeckInput(false)}
                  className="btn-cream px-4 py-2.5 text-xs"
                >
                  Hủy
                </button>
                <button type="submit" className="btn-sage px-5 py-2.5 text-xs sm:text-sm">
                  Tạo ngay
                </button>
              </div>
            </form>
          )}

          {flashcardDecks.length === 0 ? (
            <div className="card-pastel p-10 text-center">
              <div className="flex justify-center mb-3">
                <MavisMascot size={74} mood="happy" />
              </div>
              <h4 className="font-display text-lg font-bold text-[#5C4033]">
                Chưa có Bộ thẻ / Project riêng nào!
              </h4>
              <p className="text-sm text-[#8C6D5D] mt-1.5 max-w-md mx-auto">
                Khi làm bài có Hộp từ vựng (Word Bank), hãy bấm <strong>&ldquo;Lưu từ vựng&rdquo;</strong> → chọn <strong>&ldquo;Tạo Bộ thẻ / Project mới&rdquo;</strong>, hoặc tự tạo một bộ mới ngay tại đây!
              </p>
              <button
                type="button"
                onClick={() => setShowNewDeckInput(true)}
                className="btn-butter px-5 py-2.5 text-sm mt-5"
              >
                <FolderPlus className="w-4 h-4" />
                Tạo Bộ thẻ đầu tiên
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {flashcardDecks.map((deck) => {
                const cardsInDeck = safeFlashcards.filter((c) => c.deckId === deck.id);
                const masteredInDeck = cardsInDeck.filter((c) => c.status === 'mastered').length;
                const pct =
                  cardsInDeck.length > 0
                    ? Math.round((masteredInDeck / cardsInDeck.length) * 100)
                    : 0;
                const isRenaming = renamingDeckId === deck.id;
                const createdMs = Date.parse(deck.created_at || deck.createdAt || '');
                const createdDateLabel = Number.isNaN(createdMs)
                  ? new Date().toLocaleDateString('vi-VN')
                  : new Date(createdMs).toLocaleDateString('vi-VN');

                return (
                  <div
                    key={deck.id}
                    className="card-pastel cv-list-item p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]">
                          <FolderOpen className="w-3 h-3" /> Bộ thẻ / Project
                        </span>
                        <span className="text-[11px] font-bold text-[#9B7B6B]">
                          {createdDateLabel}
                        </span>
                      </div>

                      {isRenaming ? (
                        <div className="flex items-center gap-2 mt-1">
                          <input
                            type="text"
                            value={renameDeckDraft}
                            onChange={(e) => setRenameDeckDraft(e.target.value)}
                            className="flex-1 px-3 py-1.5 rounded-xl border-2 border-[#E8B4BA] bg-white text-sm font-bold text-[#5C4033]"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (renameDeckDraft.trim()) {
                                onRenameDeck?.(deck.id, renameDeckDraft.trim());
                              }
                              setRenamingDeckId(null);
                            }}
                            className="btn-sage px-3 py-1.5 text-xs"
                          >
                            Lưu
                          </button>
                        </div>
                      ) : (
                        <h4 className="font-display font-bold text-lg text-[#5C4033] leading-snug">
                          {deck.name}
                        </h4>
                      )}

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs font-extrabold mb-1">
                          <span className="text-[#7D5D4E]">{cardsInDeck.length} từ vựng</span>
                          <span className="text-[#265C46]">
                            Đã thuộc {masteredInDeck}/{cardsInDeck.length} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[#FFF3CC]/75 border border-[#EFE0B9] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#5CC49E] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveProjectDeckId(deck.id)}
                        className="btn-sage px-4 py-2.5 text-xs sm:text-sm flex-1"
                      >
                        ▶️ Vào học bộ thẻ này
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingDeckId(deck.id);
                          setRenameDeckDraft(deck.name);
                        }}
                        className="p-2.5 rounded-xl border-2 border-[#EFE2D2] bg-[#FFFDF5] hover:bg-[#FFF8E3] text-[#5C4033]"
                        title="Đổi tên bộ thẻ"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDeck?.(deck.id)}
                        className="p-2.5 rounded-xl border-2 border-[#FFD9DC] bg-[#FFF0F1] hover:bg-[#FFD9DC] text-[#B93440]"
                        title="Xóa bộ thẻ này"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Add Card Modal ("+ Thêm từ mới" — 3 Languages + AI Auto-Fill) */}
      {showAddForm && (
        <div
          onClick={() => !isAutofilling && setShowAddForm(false)}
          className="fixed inset-0 z-50 bg-[#5C4033]/40 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateCard}
            className="w-full max-w-xl rounded-3xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float overflow-hidden animate-pop-in max-h-[92dvh] flex flex-col"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#FCE8EA] via-[#FFFDF5] to-[#FFF3CC] border-b border-[#EFE2D2] flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="font-display font-bold text-lg text-[#5C4033] flex items-center gap-2">
                  {t('flashcards.modalTitle')}
                </h3>
                <p className="text-xs font-semibold text-[#7D5D4E]">
                  {t('flashcards.modalSub')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isAutofilling && setShowAddForm(false)}
                className="p-2 rounded-xl bg-white/80 hover:bg-white border border-[#EFE2D2] text-[#8C6D5D] hover:text-[#5C4033]"
                aria-label={t('flashcards.cancel')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-3.5">
              {/* 3-Language Selector Bar */}
              <div>
                <label className="block text-xs font-extrabold text-[#5C4033] mb-1.5">
                  {t('flashcards.selectLangLabel')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SUPPORTED_LANGUAGES.map((item) => {
                    const selected = newLang === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => setNewLang(item.code)}
                        className={`py-2.5 px-3 rounded-2xl border-2 text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                          selected
                            ? 'bg-[#5C4033] text-[#FFFDF5] border-[#3E2A20] shadow-tactile-cocoa'
                            : 'bg-white text-[#5C4033] border-[#EFE2D2] hover:border-[#E8B4BA] hover:bg-[#FFF8E3]'
                        }`}
                      >
                        <span>{item.flag}</span>
                        <span>{getLocalizedLangLabel(item.code)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Term Input + Test Pronounce + AI Autofill CTA */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={newTermInputRef}
                    type="text"
                    value={newTerm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewTerm(val);
                      if (/[\u4e00-\u9fff]/.test(val) && newLang !== 'zh') {
                        setNewLang('zh');
                      }
                    }}
                    placeholder={
                      newLang === 'zh'
                        ? 'Nhập chữ Hán hoặc Pinyin (VD: 你好, 努力)... *'
                        : newLang === 'fr'
                          ? 'Nhập từ Tiếng Pháp (VD: rendez-vous, entreprise, bonjour)... *'
                          : 'Nhập từ / cụm từ Tiếng Anh (VD: consequence, meticulous)... *'
                    }
                    className="flex-1 px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                    required
                    autoFocus
                  />
                  <button
                    type="button"
                    disabled={!newTerm.trim()}
                    onClick={() => speakVocabulary(newTerm, { lang: newLang })}
                    className="p-2.5 rounded-xl border-2 border-[#EFE2D2] bg-[#FFF8E3] hover:bg-[#FADADD]/70 text-[#5C4033] disabled:opacity-45 shrink-0"
                    title={`Nghe thử phát âm ${LANG_META[newLang]?.label}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Mini French Accent Quick-Insert Bar inside Add Modal */}
                {newLang === 'fr' && (
                  <div className="flex flex-wrap items-center gap-1 bg-[#F7F3FF] border border-[#DDD0FA] rounded-xl px-2.5 py-1.5">
                    <span className="text-[10px] font-extrabold text-[#5E3A8C] mr-1">
                      Dấu Pháp:
                    </span>
                    {FRENCH_QUICK_CHARS.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() =>
                          insertCharIntoInput(newTermInputRef, newTerm, setNewTerm, ch)
                        }
                        className="px-2 py-0.5 rounded-lg bg-white hover:bg-[#EDE4FF] border border-[#D9C7FA] text-xs font-extrabold text-[#5C4033] transition-colors"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isAutofilling || !newTerm.trim()}
                  onClick={handleAutofillNewWord}
                  className="btn-butter w-full py-2.5 px-4 text-xs sm:text-sm justify-center disabled:opacity-60"
                >
                  {isAutofilling ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t('flashcards.aiAutofilling')}
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      {t('flashcards.aiAutofillBtn')} ({getLocalizedLangBadge(newLang)})
                    </>
                  )}
                </button>
              </div>

              {/* Phonetic + (Sino-Vietnamese for Chinese) + Part of Speech */}
              <div
                className={`grid grid-cols-1 ${
                  newLang === 'zh' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                } gap-2.5`}
              >
                <input
                  type="text"
                  value={newPhonetic}
                  onChange={(e) => setNewPhonetic(e.target.value)}
                  placeholder={
                    newLang === 'zh'
                      ? 'Pinyin có dấu (VD: nǐ hǎo)'
                      : newLang === 'fr'
                        ? 'Phiên âm IPA (VD: /bɔ̃.ʒuʁ/)'
                        : 'Phiên âm IPA (VD: /ˈkɒn.sɪ.kwəns/)'
                  }
                  className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-mono text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                />
                {newLang === 'zh' && (
                  <input
                    type="text"
                    value={newSinoVietnamese}
                    onChange={(e) => setNewSinoVietnamese(e.target.value)}
                    placeholder="Âm Hán Việt (VD: Nỗ lực)"
                    className="px-3.5 py-2.5 rounded-xl border-2 border-[#FFD4D8] bg-[#FFF8F8] text-sm font-bold text-[#B93440] focus:outline-none focus:border-[#FF8B94]"
                  />
                )}
                <input
                  type="text"
                  value={newPartOfSpeech}
                  onChange={(e) => setNewPartOfSpeech(e.target.value)}
                  placeholder={
                    newLang === 'fr'
                      ? 'Loại từ & giống (VD: Danh từ giống cái (n.f))'
                      : 'Loại từ (VD: Danh từ (n), Động từ (v))'
                  }
                  className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                />
              </div>

              {/* Meaning */}
              <input
                type="text"
                value={newMeaning}
                onChange={(e) => setNewMeaning(e.target.value)}
                placeholder="Nghĩa tiếng Việt sát ngữ cảnh *"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#265C46] focus:outline-none focus:border-[#E8B4BA]"
                required
              />

              {/* Example + Example Vi */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newExample}
                  onChange={(e) => setNewExample(e.target.value)}
                  placeholder={`Câu ví dụ ${LANG_META[newLang]?.label} (tùy chọn)`}
                  className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                />
                <input
                  type="text"
                  value={newExampleVi}
                  onChange={(e) => setNewExampleVi(e.target.value)}
                  placeholder="Dịch nghĩa câu ví dụ (tùy chọn)"
                  className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
                />
              </div>

              {/* Explanation / Memory Tip */}
              <input
                type="text"
                value={newExplanation}
                onChange={(e) => setNewExplanation(e.target.value)}
                placeholder="Mẹo ghi nhớ / sắc thái từ (tùy chọn)"
                className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
              />
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-white border-t border-[#EFE2D2] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={isAutofilling}
                onClick={() => setShowAddForm(false)}
                className="btn-cream px-4 py-2 text-xs sm:text-sm"
              >
                {t('flashcards.cancel')}
              </button>
              <button
                type="submit"
                disabled={isAutofilling}
                className="btn-sage px-5 py-2 text-xs sm:text-sm"
              >
                <Save className="w-4 h-4" />
                {t('flashcards.saveCard')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EMPTY DECK / EMPTY LANGUAGE PROMPT */}
      {scopedCards.length === 0 && (
        <div className="card-pastel px-5 py-8 sm:p-10 text-center mb-8 max-w-2xl mx-auto">
          <div className="flex justify-center mb-3.5">
            <MavisMascot size={64} mood="happy" />
          </div>
          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#5C4033]">
            {langFilter !== 'all' && baseScopedCards.length > 0
              ? t('flashcards.emptyLangTitle', { lang: getLocalizedLangBadge(langFilter) })
              : t('flashcards.emptyTitle')}
          </h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
            {t('flashcards.emptyDesc')}
          </p>
          <div className="mt-5 flex flex-col sm:flex-row flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={handleLoadSamplePack}
              className="btn-butter min-h-[44px] px-5 py-2.5 text-sm w-full sm:w-auto"
            >
              <Sparkles className="w-4 h-4" />
              {t('flashcards.loadSampleBtn')}
            </button>
            <button
              type="button"
              onClick={() => openAddModal(langFilter !== 'all' ? langFilter : 'en')}
              className="btn-pink min-h-[44px] px-5 py-2.5 text-sm w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              {t('flashcards.addFirstBtn')}
            </button>
            {langFilter !== 'all' && baseScopedCards.length > 0 && (
              <button
                type="button"
                onClick={() => setLangFilter('all')}
                className="btn-cream min-h-[44px] px-4 py-2.5 text-sm w-full sm:w-auto"
              >
                {t('flashcards.viewAllLangsBtn', { count: baseScopedCards.length })}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* OVERVIEW VOCABULARY MANAGER ("Kho từ vựng của tôi")       */}
      {/* ========================================================= */}
      <div className="mt-6">
        <div className="page-header-glass px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <h3 className="page-header-title font-display text-lg sm:text-xl flex items-center gap-2">
              {t('flashcards.listTitle', { count: scopedCards.length })}
            </h3>
            <InfoTooltip content={t('flashcards.listSub')} position="top" />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {baseScopedCards.length < 9 && baseScopedCards.length > 0 && (
              <button
                type="button"
                onClick={handleLoadSamplePack}
                className="btn-butter px-3 py-1.5 text-xs mr-1"
              >
                <Sparkles className="w-3.5 h-3.5" /> {t('flashcards.loadSampleBtn')}
              </button>
            )}
            {[
              { id: 'all', label: t('flashcards.filterAll', { count: scopedCards.length }) },
              { id: 'due', label: t('flashcards.filterDue', { count: dueCards.length }) },
              { id: 'mastered', label: t('flashcards.filterMastered', { count: masteredCount }) },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setListFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold ${
                  listFilter === f.id ? 'glass-pill-btn-active' : 'glass-pill-btn'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {scopedCards.length > 0 && (
          <div className="relative mb-4">
            <Search className="w-4 h-4 text-[#9B7B6B] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('flashcards.searchPlaceholder')}
              className="w-full pl-11 pr-4 py-2.5 rounded-2xl border-2 border-[#EFE2D2] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredOverviewCards.map((card) => {
            const isEditing = editingId === card.id;
            const srsBadge = formatSrsBadge(card);

            return (
              <div key={card.id} className="card-pastel cv-list-item p-4 sm:p-5 flex flex-col justify-between">
                {isEditing ? (
                  /* Inline Edit Mode */
                  <div className="space-y-2.5 animate-pop-in">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#9E424E]">
                        ✏️ Đang chỉnh sửa thẻ từ vựng
                      </span>
                      <div className="flex items-center gap-1">
                        {SUPPORTED_LANGUAGES.map((item) => (
                          <button
                            key={item.code}
                            type="button"
                            onClick={() => setEditDraft((d) => ({ ...d, lang: item.code }))}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                              (editDraft.lang || 'en') === item.code
                                ? 'bg-[#5C4033] text-[#FFFDF5] border-[#5C4033]'
                                : 'bg-white text-[#5C4033] border-[#EFE2D2]'
                            }`}
                          >
                            {item.flag} {item.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editDraft.term || ''}
                        onChange={(e) => setEditDraft((d) => ({ ...d, term: e.target.value }))}
                        placeholder="Từ vựng *"
                        className="px-3 py-2 rounded-xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-sm font-bold text-[#5C4033]"
                      />
                      <input
                        type="text"
                        value={editDraft.phonetic || ''}
                        onChange={(e) => setEditDraft((d) => ({ ...d, phonetic: e.target.value }))}
                        placeholder="Phiên âm IPA / Pinyin"
                        className="px-3 py-2 rounded-xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-xs font-mono text-[#5C4033]"
                      />
                    </div>
                    {editDraft.lang === 'zh' && (
                      <input
                        type="text"
                        value={editDraft.sinoVietnamese || ''}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, sinoVietnamese: e.target.value }))
                        }
                        placeholder="Âm Hán Việt (VD: Nỗ lực)"
                        className="w-full px-3 py-2 rounded-xl border-2 border-[#FFD4D8] bg-[#FFF8F8] text-xs font-bold text-[#B93440]"
                      />
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editDraft.meaning || ''}
                        onChange={(e) => setEditDraft((d) => ({ ...d, meaning: e.target.value }))}
                        placeholder="Nghĩa tiếng Việt *"
                        className="px-3 py-2 rounded-xl border-2 border-[#E8B4BA] bg-white text-sm font-bold text-[#265C46]"
                      />
                      <input
                        type="text"
                        value={editDraft.partOfSpeech || ''}
                        onChange={(e) =>
                          setEditDraft((d) => ({ ...d, partOfSpeech: e.target.value }))
                        }
                        placeholder="Loại từ"
                        className="px-3 py-2 rounded-xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-xs text-[#5C4033]"
                      />
                    </div>
                    <input
                      type="text"
                      value={editDraft.explanation || ''}
                      onChange={(e) =>
                        setEditDraft((d) => ({ ...d, explanation: e.target.value }))
                      }
                      placeholder="Phân tích / ghi chú thêm"
                      className="w-full px-3 py-2 rounded-xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-xs text-[#5C4033]"
                    />
                    <input
                      type="text"
                      value={editDraft.example || ''}
                      onChange={(e) => setEditDraft((d) => ({ ...d, example: e.target.value }))}
                      placeholder="Câu ví dụ gốc"
                      className="w-full px-3 py-2 rounded-xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-xs text-[#5C4033]"
                    />
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="btn-cream px-3 py-1.5 text-xs"
                      >
                        <X className="w-3.5 h-3.5" /> Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEditedCard(card.id)}
                        className="btn-sage px-4 py-1.5 text-xs"
                      >
                        <Save className="w-3.5 h-3.5" /> Lưu thay đổi
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Normal Overview Display */
                  <>
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                (LANG_META[card.lang] || LANG_META.en).pillTone
                              }`}
                            >
                              {(LANG_META[card.lang] || LANG_META.en).badgeLabel}
                            </span>
                            <h4 className="font-display font-bold text-lg text-[#5C4033] break-words">
                              {card.term}
                            </h4>
                            <button
                              type="button"
                              onClick={() => speakVocabulary(card.term, { lang: card.lang })}
                              className="p-1.5 rounded-lg bg-[#FFF8E3] hover:bg-[#FADADD]/60 text-[#5C4033]"
                              title={`Phát âm ${(LANG_META[card.lang] || LANG_META.en).label}`}
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {card.phonetic && (
                              <span className="text-xs text-[#8C6D5D] font-mono font-semibold">
                                {card.phonetic}
                              </span>
                            )}
                            {card.sinoVietnamese && (
                              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF0F1] text-[#B93440] border border-[#FFD4D8]">
                                Hán Việt: {card.sinoVietnamese}
                              </span>
                            )}
                            {card.partOfSpeech && (
                              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FCE8EA] text-[#5C4033] border border-[#F3C8CE]">
                                {card.partOfSpeech}
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${srsBadge.tone}`}
                            >
                              {srsBadge.label}
                            </span>
                            {card.isEnriching && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8F6500]">
                                <Loader2 className="w-3 h-3 animate-spin" /> Đang tải...
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-sm font-extrabold text-[#2E7D5E] mt-2 mb-1.5">
                        {card.meaning}
                      </div>

                      {card.explanation && (
                        <p className="text-xs text-[#5C4033] leading-relaxed mb-2">
                          {card.explanation}
                        </p>
                      )}

                      {card.example && (
                        <div className="p-2.5 rounded-xl bg-[#FFF8E3] border border-[#EFE0B9] text-xs text-[#5C4033]">
                          <strong>💬 {card.example}</strong>
                          {card.exampleVi && (
                            <div className="text-[#8C6D5D] mt-0.5">→ {card.exampleVi}</div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Footer: Source + Edit / Delete Controls */}
                    <div className="mt-3 pt-2.5 border-t border-[#F4ECE3] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#9B7B6B] font-semibold truncate max-w-[52%]">
                        {card.sourceTitle}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditingCard(card)}
                          className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-xl bg-[#FFF8E3] hover:bg-[#FFE28A]/70 text-[#5C4033] border border-[#EFE0B9]"
                        >
                          <Pencil className="w-3 h-3" /> {t('flashcards.editBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFlashcard?.(card.id)}
                          className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-xl bg-[#FFF0F1] hover:bg-[#FFD9DC] text-[#B93440] border border-[#FFD9DC]"
                        >
                          <Trash2 className="w-3 h-3" /> {t('flashcards.deleteBtn')}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
        </>
      )}

      {/* ========================================================= */}
      {/* DEDICATED FULL-SCREEN FOCUS GAME VIEW (createPortal)      */}
      {/* Covers Navbar, Mobile Bottom Nav & Overview at z-[9990]!  */}
      {/* ========================================================= */}
      {activeGameMode !== null &&
        isTabActive &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const activeCardMeta =
              GAME_MODE_CARDS.find((m) => m.id === activeGameMode) || GAME_MODE_CARDS[0];

            // Compute unified Top Bar progress & live stats
            let progressLabel = '';
            let progressPct = 0;
            let liveCombo = 0;
            let liveRightBadge = null;

            if (activeGameMode === 'flip') {
              const total = Math.max(1, flipDeck.length);
              const step = flipFinished ? total : Math.min(total, flipIdx + 1);
              progressLabel = `Thẻ ${step}/${total}`;
              progressPct = flipFinished ? 100 : Math.round((flipIdx / total) * 100);
              liveCombo = flipCombo;
              liveRightBadge = (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-400/35 text-xs font-extrabold">
                  +{flipXpEarned} XP
                </span>
              );
            } else if (activeGameMode === 'quiz') {
              const total = Math.max(1, quizQuestions.length);
              const step = quizFinished ? total : Math.min(total, quizIdx + 1);
              progressLabel = `Câu ${step}/${total}`;
              progressPct = quizFinished ? 100 : Math.round((quizIdx / total) * 100);
              liveCombo = quizCombo;
              liveRightBadge = !quizFinished ? (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-black px-2.5 py-1 rounded-full border ${
                    quizTimeLeft <= 4
                      ? 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-500/25 dark:text-rose-200 dark:border-rose-400/40 animate-pulse'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/35'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {quizTimeLeft}s
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold">
                  {quizScore}/{total}
                </span>
              );
            } else if (activeGameMode === 'listen_type') {
              const total = Math.max(1, dictDeck.length);
              const step = dictFinished ? total : Math.min(total, dictIdx + 1);
              progressLabel = `Câu ${step}/${total}`;
              progressPct = dictFinished ? 100 : Math.round((dictIdx / total) * 100);
              liveCombo = dictCombo;
              liveRightBadge = (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 border border-sky-300/70 dark:border-sky-400/35 text-xs font-extrabold">
                  Đúng {dictScore}/{total}
                </span>
              );
            } else if (activeGameMode === 'match') {
              const totalPairs = Math.max(1, Math.floor(matchTiles.length / 2));
              progressLabel = `${matchedPairIds.size}/${totalPairs} cặp`;
              progressPct = Math.round((matchedPairIds.size / totalPairs) * 100);
              liveRightBadge = (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-400/35 text-xs font-black font-mono">
                  <Clock className="w-3.5 h-3.5" />
                  {((matchCompletedMs ?? matchElapsedMs) / 1000).toFixed(1)}s
                </span>
              );
            }

            const renderSessionSummary = ({
              title,
              correctCount,
              totalCount,
              unitLabel = 'câu',
              accuracyPct,
              xpEarned,
              extraPill = null,
              onReplay,
            }) => (
              <div
                data-focus-session-summary="true"
                className="w-full max-w-md mx-auto rounded-3xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/15 shadow-2xl p-6 sm:p-7 text-center animate-pop-in space-y-4"
              >
                <div className="flex justify-center">
                  <MavisMascot size={78} mood={accuracyPct >= 80 ? 'celebrate' : 'happy'} />
                </div>

                <div>
                  {extraPill && <div className="mb-2">{extraPill}</div>}
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
                    {title}
                  </h2>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-400/30 p-3">
                    <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-200">
                      Số {unitLabel} đúng
                    </div>
                    <div className="text-lg sm:text-xl font-black text-emerald-900 dark:text-white mt-0.5">
                      {correctCount}/{totalCount}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 p-3">
                    <div className="text-[11px] font-bold text-sky-800 dark:text-sky-200">
                      Chính xác
                    </div>
                    <div className="text-lg sm:text-xl font-black text-sky-900 dark:text-white mt-0.5">
                      {accuracyPct}%
                    </div>
                  </div>
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/30 p-3">
                    <div className="text-[11px] font-bold text-amber-800 dark:text-amber-200">
                      Nhận thưởng
                    </div>
                    <div className="text-lg sm:text-xl font-black text-amber-900 dark:text-white mt-0.5">
                      +{xpEarned} XP
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    data-focus-replay-btn="true"
                    onClick={onReplay}
                    className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#2D1E2F] via-[#6B2D46] to-[#9E3552] dark:from-rose-600 dark:to-pink-600 text-white text-sm font-extrabold shadow-md hover:brightness-110 active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-all"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0" />
                    <span>Chơi lại</span>
                  </button>
                  <button
                    type="button"
                    data-focus-exit-summary-btn="true"
                    onClick={exitGameMode}
                    className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300/80 dark:border-white/15 text-slate-900 dark:text-slate-100 text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span>Về kho từ vựng</span>
                  </button>
                </div>
              </div>
            );

            return (
              <div
                data-focus-game-view="true"
                data-focus-mode={activeGameMode}
                data-no-vocab-highlight="true"
                role="dialog"
                aria-modal="true"
                aria-label={`Chế độ tập trung: ${activeCardMeta.label}`}
                className="fixed inset-0 z-[9990] h-[100dvh] w-screen bg-white/92 dark:bg-slate-950/92 backdrop-blur-xl text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden"
              >
                {/* TOP GAME BAR (Minimalist: ← Thoát | Progress Bar | Combo / Score / Timer) */}
                <header
                  data-focus-top-bar="true"
                  className="shrink-0 px-3 sm:px-6 pt-[max(0.6rem,env(safe-area-inset-top,0px))] pb-2.5 bg-white/85 dark:bg-slate-900/85 border-b border-slate-200/80 dark:border-white/10"
                >
                  <div className="max-w-3xl mx-auto flex items-center gap-2.5 sm:gap-4">
                    <button
                      type="button"
                      data-focus-exit-btn="true"
                      onClick={exitGameMode}
                      className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/90 dark:border-white/15 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors"
                      aria-label="Thoát về kho từ vựng"
                    >
                      <ArrowLeft className="w-4 h-4 shrink-0" />
                      <span>Thoát</span>
                    </button>

                    {/* Center Progress Bar */}
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-extrabold">
                        <span className="text-slate-700 dark:text-slate-200 truncate">
                          {activeCardMeta.label}
                        </span>
                        <span
                          data-focus-progress-label="true"
                          className="text-slate-900 dark:text-white whitespace-nowrap"
                        >
                          {progressLabel}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500 transition-all duration-300"
                          style={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }}
                        />
                      </div>
                    </div>

                    {/* Right Stats: Combo + Score/Timer + Sound Toggle */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {liveCombo >= 2 && (
                        <span className="hidden xs:inline-flex sm:inline-flex items-center gap-0.5 text-xs font-black px-2 py-1 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200 border border-rose-300/80 dark:border-rose-400/35">
                          <Flame className="w-3.5 h-3.5 fill-current" />x{liveCombo}
                        </span>
                      )}
                      {liveRightBadge}
                      <button
                        type="button"
                        onClick={() => setSoundMuted((m) => !m)}
                        aria-label={soundMuted ? 'Bật âm thanh trò chơi' : 'Tắt âm thanh trò chơi'}
                        className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition-colors"
                      >
                        {soundMuted ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </header>

                {/* CENTRAL GAME ARENA (flex-1 overflow-y-auto, fits comfortably inside 1 mobile 100dvh screen!) */}
                <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-6 py-3 sm:py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] flex flex-col">
                  <div className="my-auto w-full">
                    {/* ================================================= */}
                    {/* FOCUS MODE 1: LẬT THẺ (FLIP + SRS)                */}
                    {/* ================================================= */}
                    {activeGameMode === 'flip' && (
                      <div className="max-w-xl mx-auto">
                        {flipFinished ? (
                          renderSessionSummary({
                            title: 'Hoàn thành phiên Lật thẻ! ✨',
                            correctCount: flipCorrectCount,
                            totalCount: flipDeck.length,
                            unitLabel: 'thẻ',
                            accuracyPct: Math.round(
                              (flipCorrectCount / Math.max(1, flipDeck.length)) * 100
                            ),
                            xpEarned: flipXpEarned,
                            extraPill:
                              flipForgotCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200 text-xs font-extrabold">
                                  {flipForgotCount} thẻ sẽ được ưu tiên ôn lại sớm
                                </span>
                              ) : null,
                            onReplay: startFlipSession,
                          })
                        ) : currentSrsCard ? (
                          <div className="space-y-3 sm:space-y-4">
                            {/* 3D Flip Card */}
                            <div
                              role="button"
                              tabIndex={0}
                              data-self-click-sound="true"
                              onClick={() => {
                                playGameSound('tap', soundMuted);
                                setIsFlipped((f) => !f);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  playGameSound('tap', soundMuted);
                                  setIsFlipped((f) => !f);
                                }
                              }}
                              className="perspective-1000 cursor-pointer select-none"
                            >
                              <div
                                className={`relative w-full min-h-[340px] sm:min-h-[380px] transition-transform duration-500 transform-style-3d ${
                                  isFlipped ? 'rotate-y-180' : ''
                                }`}
                              >
                                {/* FRONT */}
                                <div className="absolute inset-0 backface-hidden rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200/90 dark:border-white/15 shadow-lg p-5 sm:p-8 flex flex-col items-center justify-between text-center">
                                  <div className="w-full flex items-center justify-between gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${
                                        (LANG_META[currentSrsCard.lang] || LANG_META.en).pillTone
                                      }`}
                                    >
                                      {(LANG_META[currentSrsCard.lang] || LANG_META.en).badgeLabel}
                                    </span>
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full font-extrabold text-[11px] shrink-0 ${
                                        formatSrsBadge(currentSrsCard).tone
                                      }`}
                                    >
                                      {formatSrsBadge(currentSrsCard).label}
                                    </span>
                                  </div>

                                  <div className="my-auto py-2 space-y-3 w-full">
                                    <div className="font-display text-3xl sm:text-5xl font-bold text-slate-900 dark:text-white break-words">
                                      {currentSrsCard.term}
                                    </div>

                                    <div className="flex items-center justify-center gap-2">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          speakVocabulary(currentSrsCard.term, {
                                            lang: currentSrsCard.lang,
                                            rate: 0.95,
                                          });
                                        }}
                                        className="btn-pink px-3.5 py-2 text-xs"
                                      >
                                        <Volume2 className="w-4 h-4" />
                                        {t('flashcards.pronounceNormal')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          speakVocabulary(currentSrsCard.term, {
                                            lang: currentSrsCard.lang,
                                            rate: 0.65,
                                          });
                                        }}
                                        className="btn-cream px-3 py-2 text-xs"
                                      >
                                        <Turtle className="w-4 h-4" />
                                        {t('flashcards.pronounceSlow')}
                                      </button>
                                    </div>

                                    {currentSrsCard.example && (
                                      <div className="pt-0.5">
                                        {!showContextHint ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setShowContextHint(true);
                                            }}
                                            className="text-xs font-extrabold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 px-3 py-1 rounded-xl border border-amber-200 dark:border-amber-400/30 inline-flex items-center gap-1"
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                            Gợi ý câu ngữ cảnh
                                          </button>
                                        ) : (
                                          <div
                                            onClick={(e) => e.stopPropagation()}
                                            className="max-w-md mx-auto p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-400/30 text-xs text-slate-800 dark:text-slate-100 font-semibold italic"
                                          >
                                            &ldquo;{getMaskedContext(currentSrsCard.example, currentSrsCard.term)}&rdquo;
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full">
                                    <RotateCw className="w-3.5 h-3.5" />
                                    {t('flashcards.flipHint')}
                                  </div>
                                </div>

                                {/* BACK */}
                                <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl bg-white dark:bg-slate-900 border-2 border-rose-300/90 dark:border-rose-400/40 shadow-lg p-5 sm:p-7 flex flex-col justify-between text-left overflow-y-auto">
                                  <div className="space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                                          {currentSrsCard.term}
                                        </span>
                                        {currentSrsCard.phonetic && (
                                          <span className="text-xs font-mono font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 rounded-full">
                                            {currentSrsCard.phonetic}
                                          </span>
                                        )}
                                        {currentSrsCard.sinoVietnamese && (
                                          <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200">
                                            Hán Việt: {currentSrsCard.sinoVietnamese}
                                          </span>
                                        )}
                                        {currentSrsCard.partOfSpeech && (
                                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                            {currentSrsCard.partOfSpeech}
                                          </span>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          speakVocabulary(currentSrsCard.term, {
                                            lang: currentSrsCard.lang,
                                          });
                                        }}
                                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                                        title="Nghe lại từ"
                                      >
                                        <Volume2 className="w-4 h-4" />
                                      </button>
                                    </div>

                                    <div className="font-display text-lg sm:text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                                      {currentSrsCard.isEnriching ? (
                                        <span className="inline-flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300">
                                          <Loader2 className="w-4 h-4 animate-spin" /> Đang tải nghĩa từ AI...
                                        </span>
                                      ) : (
                                        currentSrsCard.meaning
                                      )}
                                    </div>

                                    {currentSrsCard.explanation && (
                                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                                        {currentSrsCard.explanation}
                                      </div>
                                    )}

                                    {currentSrsCard.example && (
                                      <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-400/25 text-xs sm:text-sm">
                                        <div className="font-bold text-slate-900 dark:text-white">
                                          💬 {currentSrsCard.example}
                                        </div>
                                        {currentSrsCard.exampleVi && (
                                          <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                                            → {currentSrsCard.exampleVi}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* 3 Compact Horizontal SRS Rating Buttons (fits in 1 mobile screen with zero scroll!) */}
                            <div className="grid grid-cols-3 gap-2 sm:gap-3">
                              <button
                                type="button"
                                onClick={() => handleSrsRate('forgot')}
                                className="min-h-[56px] rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 border-2 border-rose-300 dark:border-rose-400/40 text-rose-700 dark:text-rose-200 px-2 py-2 flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-all"
                              >
                                <span className="text-xs sm:text-sm font-black leading-tight">
                                  {t('flashcards.rateForgot')}
                                </span>
                                <span className="text-[10px] sm:text-[11px] font-bold opacity-85">
                                  {t('flashcards.rateForgotSub')}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSrsRate('hard')}
                                className="min-h-[56px] rounded-2xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border-2 border-amber-300 dark:border-amber-400/40 text-amber-900 dark:text-amber-200 px-2 py-2 flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-all"
                              >
                                <span className="text-xs sm:text-sm font-black leading-tight">
                                  {t('flashcards.rateHard')}
                                </span>
                                <span className="text-[10px] sm:text-[11px] font-bold opacity-85">
                                  {t('flashcards.rateHardSub')}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSrsRate('easy')}
                                className="min-h-[56px] rounded-2xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 border-2 border-emerald-300 dark:border-emerald-400/40 text-emerald-800 dark:text-emerald-200 px-2 py-2 flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-all"
                              >
                                <span className="text-xs sm:text-sm font-black leading-tight">
                                  {t('flashcards.rateEasy')}
                                </span>
                                <span className="text-[10px] sm:text-[11px] font-bold opacity-85">
                                  {t('flashcards.rateEasySub')}
                                </span>
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}

                    {/* ================================================= */}
                    {/* FOCUS MODE 2: TRẮC NGHIỆM (QUIZ 4 ĐÁP ÁN)         */}
                    {/* ================================================= */}
                    {activeGameMode === 'quiz' && (
                      <div className="max-w-xl mx-auto">
                        {quizFinished ? (
                          renderSessionSummary({
                            title: 'Hoàn thành Trắc nghiệm! ⚡',
                            correctCount: quizScore,
                            totalCount: quizQuestions.length,
                            unitLabel: 'câu',
                            accuracyPct: Math.round(
                              (quizScore / Math.max(1, quizQuestions.length)) * 100
                            ),
                            xpEarned: quizLastXp,
                            onReplay: buildQuizRound,
                          })
                        ) : currentQuizQ ? (
                          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/15 shadow-lg p-4 sm:p-6 space-y-3 sm:space-y-4 animate-pop-in">
                            {/* Slim Countdown Strip */}
                            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full transition-all duration-1000 linear rounded-full"
                                style={{
                                  width: `${(quizTimeLeft / QUIZ_SECONDS) * 100}%`,
                                  backgroundColor: quizTimeLeft <= 4 ? '#F43F5E' : '#10B981',
                                }}
                              />
                            </div>

                            {/* Compact Question Prompt */}
                            <div className="text-center py-3 sm:py-4 px-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10">
                              <div className="flex items-center justify-center gap-1.5 mb-1">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                    (LANG_META[currentQuizQ.card.lang] || LANG_META.en).pillTone
                                  }`}
                                >
                                  {getLocalizedLangBadge(currentQuizQ.card.lang)}
                                </span>
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                  {currentQuizQ.askForMeaning
                                    ? t('flashcards.quizChooseMeaning')
                                    : t('flashcards.quizChooseTerm')}
                                </span>
                              </div>
                              <div className="font-display text-xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-snug break-words">
                                {currentQuizQ.prompt}
                              </div>
                              {currentQuizQ.subPrompt && (
                                <div className="text-xs font-mono font-semibold text-amber-800 dark:text-amber-300 mt-0.5">
                                  {currentQuizQ.subPrompt}
                                </div>
                              )}
                              {currentQuizQ.askForMeaning && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakVocabulary(currentQuizQ.card.term, {
                                      lang: currentQuizQ.card.lang,
                                    })
                                  }
                                  className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-rose-700 dark:text-rose-200 bg-rose-100/90 hover:bg-rose-200/80 dark:bg-rose-500/20 px-3 py-1 rounded-full transition-colors"
                                >
                                  <Volume2 className="w-3.5 h-3.5" /> Nghe phát âm
                                </button>
                              )}
                            </div>

                            {/* 4 Compact Touch-Friendly Options (fits cleanly in 1 mobile screen!) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5">
                              {currentQuizQ.options.map((opt, idx) => {
                                const isCorrectOpt = opt === currentQuizQ.correctText;
                                const isPicked = quizSelected === opt;
                                let style =
                                  'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-white/15 hover:border-rose-300 dark:hover:border-rose-400/50 text-slate-900 dark:text-slate-100';

                                if (quizSelected !== null) {
                                  if (isCorrectOpt) {
                                    style =
                                      'bg-emerald-50 dark:bg-emerald-500/25 border-emerald-500 text-emerald-900 dark:text-emerald-100';
                                  } else if (isPicked) {
                                    style =
                                      'bg-rose-50 dark:bg-rose-500/25 border-rose-500 text-rose-800 dark:text-rose-100';
                                  } else {
                                    style =
                                      'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/60 dark:border-white/5 text-slate-500 dark:text-slate-400 opacity-65';
                                  }
                                }

                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    data-focus-quiz-option={idx}
                                    disabled={quizSelected !== null}
                                    onClick={() => handleQuizPick(opt)}
                                    className={`min-h-[48px] px-3 py-2.5 sm:p-3.5 rounded-2xl border-2 text-left font-bold text-sm transition-all active:scale-[0.99] flex items-center justify-between gap-2 ${style}`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700 text-xs font-black flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                                        {idx + 1}
                                      </span>
                                      <span className="break-words leading-snug">{opt}</span>
                                    </div>
                                    {quizSelected !== null && isCorrectOpt && (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                                    )}
                                    {quizSelected !== null && isPicked && !isCorrectOpt && (
                                      <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Compact Feedback & Next Button (visible without scrolling!) */}
                            {quizSelected !== null && (
                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/45 border border-amber-300/80 dark:border-amber-400/30 animate-pop-in">
                                <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                  {quizSelected === '__TIMEOUT__'
                                    ? `⏰ Hết giờ! Đáp án: "${currentQuizQ.correctText}"`
                                    : quizSelected === currentQuizQ.correctText
                                      ? '🎉 Chính xác! Phản xạ cực nhanh!'
                                      : `💡 Đáp án đúng: "${currentQuizQ.correctText}"`}
                                </div>
                                <button
                                  type="button"
                                  data-focus-quiz-next="true"
                                  onClick={handleQuizNext}
                                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shrink-0 transition-colors"
                                >
                                  {quizIdx + 1 >= quizQuestions.length
                                    ? 'Xem tổng kết'
                                    : 'Câu tiếp theo →'}
                                </button>
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    )}

                    {/* ================================================= */}
                    {/* FOCUS MODE 3: NGHE & GÕ (DICTATION & SPELLING)    */}
                    {/* ================================================= */}
                    {activeGameMode === 'listen_type' && (
                      <div className="max-w-xl mx-auto">
                        {dictFinished ? (
                          renderSessionSummary({
                            title: 'Hoàn thành Nghe & Gõ! 🎧',
                            correctCount: dictScore,
                            totalCount: dictDeck.length,
                            unitLabel: 'từ',
                            accuracyPct: Math.round(
                              (dictScore / Math.max(1, dictDeck.length)) * 100
                            ),
                            xpEarned: dictLastXp,
                            onReplay: startDictationRound,
                          })
                        ) : currentDictCard ? (
                          <form
                            onSubmit={checkDictationAnswer}
                            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/15 shadow-lg p-4 sm:p-6 space-y-3.5 animate-pop-in"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                                  (LANG_META[currentDictCard.lang] || LANG_META.en).pillTone
                                }`}
                              >
                                {(LANG_META[currentDictCard.lang] || LANG_META.en).flag}{' '}
                                {(LANG_META[currentDictCard.lang] || LANG_META.en).label}
                              </span>
                              <button
                                type="button"
                                onClick={() => setDictShowMeaning((v) => !v)}
                                className="text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-xl border border-slate-200 dark:border-white/10"
                              >
                                {dictShowMeaning ? 'Ẩn nghĩa' : 'Hiện nghĩa'}
                              </button>
                            </div>

                            {/* Audio Center */}
                            <div className="text-center p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 space-y-2.5">
                              <div className="flex items-center justify-center gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakVocabulary(currentDictCard.term, {
                                      lang: currentDictCard.lang,
                                      rate: 0.95,
                                    })
                                  }
                                  className="w-14 h-14 rounded-full bg-rose-100 hover:bg-rose-200 dark:bg-rose-500/25 dark:hover:bg-rose-500/35 border-2 border-rose-300 dark:border-rose-400/50 flex items-center justify-center text-rose-700 dark:text-rose-200 transition-transform active:scale-95"
                                  title="Nghe phát âm chuẩn"
                                >
                                  <Volume2 className="w-7 h-7" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakVocabulary(currentDictCard.term, {
                                      lang: currentDictCard.lang,
                                      rate: 0.65,
                                    })
                                  }
                                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 text-xs font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                                >
                                  <Turtle className="w-4 h-4" />
                                  Nghe chậm
                                </button>
                              </div>

                              {dictShowMeaning && (
                                <div className="space-y-0.5">
                                  <div className="text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                                    {currentDictCard.meaning}
                                  </div>
                                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                    {currentDictCard.partOfSpeech && (
                                      <span>{currentDictCard.partOfSpeech}</span>
                                    )}
                                    {currentDictCard.sinoVietnamese && (
                                      <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200">
                                        Hán Việt: {currentDictCard.sinoVietnamese}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}

                              {dictRevealChars > 0 && (
                                <div className="inline-block px-3.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-400/35 font-mono text-sm sm:text-base font-black text-amber-900 dark:text-amber-200 tracking-widest">
                                  {getDictationMaskHint()}
                                </div>
                              )}
                            </div>

                            {/* Input + Submit */}
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                ref={dictInputRef}
                                type="text"
                                value={dictInput}
                                disabled={dictResult !== null}
                                onChange={(e) => setDictInput(e.target.value)}
                                placeholder={
                                  (currentDictCard.lang || detectCardLang(currentDictCard.term)) === 'zh'
                                    ? 'Gõ chữ Hán hoặc Pinyin...'
                                    : (currentDictCard.lang || detectCardLang(currentDictCard.term)) === 'fr'
                                      ? 'Gõ từ Tiếng Pháp...'
                                      : 'Nghe kỹ và gõ từ bạn nghe được...'
                                }
                                className={`flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl border-2 text-sm sm:text-base font-bold transition-all focus:outline-none ${
                                  dictResult === 'correct'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 text-emerald-900 dark:text-emerald-100'
                                    : dictResult === 'wrong'
                                      ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-500 text-rose-800 dark:text-rose-100'
                                      : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-white/15 focus:border-rose-400 text-slate-900 dark:text-white'
                                }`}
                                autoFocus
                              />

                              {dictResult === null ? (
                                <button
                                  type="submit"
                                  className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shrink-0 transition-colors"
                                >
                                  {t('flashcards.dictCheck')}
                                </button>
                              ) : (
                                <button
                                  type="submit"
                                  className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-extrabold shrink-0 transition-colors"
                                >
                                  {dictIdx + 1 >= dictDeck.length
                                    ? 'Xem tổng kết'
                                    : 'Câu tiếp theo →'}
                                </button>
                              )}
                            </div>

                            {/* French Quick-Accent Bar */}
                            {(currentDictCard.lang || detectCardLang(currentDictCard.term)) === 'fr' &&
                              dictResult === null && (
                                <div className="p-2 rounded-2xl bg-violet-50 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-400/30 flex flex-wrap items-center gap-1">
                                  {FRENCH_QUICK_CHARS.map((ch) => (
                                    <button
                                      key={ch}
                                      type="button"
                                      onClick={() =>
                                        insertCharIntoInput(dictInputRef, dictInput, setDictInput, ch)
                                      }
                                      className="min-w-[28px] h-7 px-1.5 rounded-lg bg-white dark:bg-slate-800 border border-violet-200 dark:border-white/15 text-xs font-black text-slate-900 dark:text-white"
                                    >
                                      {ch}
                                    </button>
                                  ))}
                                </div>
                              )}

                            {dictResult === null ? (
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDictRevealChars((c) =>
                                      Math.min(currentDictCard.term.length, c + 1)
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-400/35 text-xs font-extrabold inline-flex items-center gap-1"
                                >
                                  <Lightbulb className="w-3.5 h-3.5" />
                                  {dictRevealChars === 0
                                    ? 'Gợi ý chữ cái đầu'
                                    : `Mở chữ thứ ${dictRevealChars + 1}`}
                                </button>
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  Enter để kiểm tra
                                </span>
                              </div>
                            ) : (
                              <div
                                className={`p-3 rounded-2xl border animate-pop-in ${
                                  dictResult === 'correct'
                                    ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-400/35 text-emerald-900 dark:text-emerald-100'
                                    : 'bg-rose-50 dark:bg-rose-500/20 border-rose-300 dark:border-rose-400/35 text-rose-800 dark:text-rose-100'
                                }`}
                              >
                                <div className="font-extrabold text-xs sm:text-sm flex items-center gap-1.5">
                                  {dictResult === 'correct' ? (
                                    <>
                                      <CheckCircle2 className="w-4 h-4 shrink-0" /> Chính xác tuyệt đối!
                                    </>
                                  ) : (
                                    <>
                                      <XCircle className="w-4 h-4 shrink-0" /> Đáp án đúng:{' '}
                                      <span className="underline">{currentDictCard.term}</span>
                                    </>
                                  )}
                                  {currentDictCard.phonetic && (
                                    <span className="font-mono text-xs opacity-80 ml-1">
                                      {currentDictCard.phonetic}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </form>
                        ) : null}
                      </div>
                    )}

                    {/* ================================================= */}
                    {/* FOCUS MODE 4: NỐI TỪ (12-TILE SPEED MATCH)        */}
                    {/* ================================================= */}
                    {activeGameMode === 'match' && (
                      <div className="max-w-3xl mx-auto">
                        {scopedCards.length < 2 ? (
                          <div className="max-w-md mx-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 p-6 text-center space-y-4">
                            <p className="font-bold text-sm text-slate-800 dark:text-slate-100">
                              Cần ít nhất 2 từ vựng để chơi Nối từ (tối ưu nhất là 6 từ để đủ lưới 12 ô)!
                            </p>
                            <div className="flex flex-col sm:flex-row justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  handleLoadSamplePack();
                                  exitGameMode();
                                }}
                                className="btn-butter px-4 py-2.5 text-xs sm:text-sm"
                              >
                                <Sparkles className="w-4 h-4" />
                                Nạp 9 từ mẫu ngay
                              </button>
                              <button
                                type="button"
                                onClick={exitGameMode}
                                className="btn-cream px-4 py-2.5 text-xs sm:text-sm"
                              >
                                Về kho từ vựng
                              </button>
                            </div>
                          </div>
                        ) : matchCompletedMs !== null ? (
                          (() => {
                            const totalPairs = Math.max(1, Math.floor(matchTiles.length / 2));
                            const accuracyPct = Math.round(
                              (totalPairs / Math.max(1, totalPairs + matchMisses)) * 100
                            );
                            return renderSessionSummary({
                              title: `Quét sạch lưới trong ${(matchCompletedMs / 1000).toFixed(1)}s! 🚀`,
                              correctCount: totalPairs,
                              totalCount: totalPairs,
                              unitLabel: 'cặp',
                              accuracyPct,
                              xpEarned: 25,
                              extraPill: matchIsNewRecord ? (
                                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 text-xs font-black">
                                  <Trophy className="w-3.5 h-3.5" /> KỶ LỤC TỐC ĐỘ MỚI!
                                </span>
                              ) : bestMatchMs ? (
                                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold">
                                  <Trophy className="w-3.5 h-3.5 text-amber-600" /> Kỷ lục:{' '}
                                  {(bestMatchMs / 1000).toFixed(1)}s
                                </span>
                              ) : null,
                              onReplay: startMatchGame,
                            });
                          })()
                        ) : (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-600 dark:text-slate-300">
                                {bestMatchMs
                                  ? `🏆 Kỷ lục: ${(bestMatchMs / 1000).toFixed(1)}s`
                                  : 'Chạm 1 từ và 1 nghĩa tương ứng để ghép cặp'}
                              </span>
                              <button
                                type="button"
                                onClick={startMatchGame}
                                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100 font-bold inline-flex items-center gap-1"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Xáo lại
                              </button>
                            </div>

                            {/* 12-Tile Grid (3×4 on mobile, 4×3 on tablet/desktop — ALL 12 tiles visible at once!) */}
                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3">
                              {matchTiles.map((tile) => {
                                const isMatched = matchedPairIds.has(tile.pairId);
                                const isSelected = selectedTileId === tile.tileId;
                                const isWrong = wrongPairTileIds.includes(tile.tileId);

                                let tileStyle =
                                  tile.side === 'term'
                                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/15 hover:border-rose-300 text-slate-900 dark:text-white'
                                    : 'bg-amber-50/85 dark:bg-slate-800/90 border-amber-200/90 dark:border-amber-400/25 hover:border-rose-300 text-slate-900 dark:text-slate-100';

                                if (isSelected) {
                                  tileStyle =
                                    'bg-rose-100 dark:bg-rose-500/30 border-rose-500 text-rose-950 dark:text-white scale-[0.97] ring-2 ring-rose-400/40';
                                } else if (isWrong) {
                                  tileStyle =
                                    'bg-rose-200/80 dark:bg-rose-600/40 border-rose-500 text-rose-900 dark:text-white animate-wiggle';
                                }

                                return (
                                  <button
                                    key={tile.tileId}
                                    type="button"
                                    disabled={isMatched}
                                    onClick={() => handleTileClick(tile)}
                                    className={`min-h-[78px] sm:min-h-[96px] p-2 sm:p-3 rounded-2xl border-2 text-center flex flex-col items-center justify-center transition-all duration-200 ${
                                      isMatched
                                        ? 'opacity-0 scale-75 pointer-events-none border-transparent'
                                        : tileStyle
                                    }`}
                                  >
                                    <span
                                      className={`text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider mb-0.5 px-1.5 py-0.5 rounded-full ${
                                        tile.side === 'term'
                                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200'
                                          : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                      }`}
                                    >
                                      {tile.side === 'term' ? 'Từ vựng' : 'Nghĩa'}
                                    </span>
                                    <span className="font-bold text-xs sm:text-sm leading-tight break-words line-clamp-3">
                                      {tile.text}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </main>
              </div>
            );
          })(),
          document.body
        )}
    </div>
  );
}
