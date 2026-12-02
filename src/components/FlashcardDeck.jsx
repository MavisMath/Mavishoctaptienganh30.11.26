import React, { useState, useEffect, useMemo, useRef } from 'react';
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

const MODE_TABS = [
  { id: 'srs', label: 'Lật thẻ + SRS', icon: Layers, desc: 'Lặp lại ngắt quãng & phát âm' },
  { id: 'quiz', label: 'Trắc nghiệm phản xạ', icon: Zap, desc: '4 đáp án có đếm ngược' },
  { id: 'dictation', label: 'Nghe & Chính tả', icon: Headphones, desc: 'Luyện nghe gõ Anh / Pinyin / Pháp' },
  { id: 'match', label: 'Nối từ tốc độ', icon: Grid2X2, desc: 'Lưới 12 ô đua kỷ lục' },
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
  const modeTabs = [
    { id: 'srs', label: t('flashcards.modeSrs'), icon: Layers, desc: t('flashcards.modeSrsDesc') },
    { id: 'quiz', label: t('flashcards.modeQuiz'), icon: Zap, desc: t('flashcards.modeQuizDesc') },
    { id: 'dictation', label: t('flashcards.modeDict'), icon: Headphones, desc: t('flashcards.modeDictDesc') },
    { id: 'match', label: t('flashcards.modeMatch'), icon: Grid2X2, desc: t('flashcards.modeMatchDesc') },
  ];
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

  const [studyMode, setStudyMode] = useState('srs'); // 'srs' | 'quiz' | 'dictation' | 'match'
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
    setSrsIndex(0);
    setIsFlipped(false);
    setShowContextHint(false);
    setRequeueIds([]);
    setQuizQuestions([]);
    setQuizIdx(0);
    setQuizSelected(null);
    setQuizScore(0);
    setQuizCombo(0);
    setQuizFinished(false);
    setDictDeck([]);
    setDictIdx(0);
    setDictInput('');
    setDictRevealChars(0);
    setDictResult(null);
    setDictScore(0);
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
  // MODE 1: LẬT THẺ THÔNG MINH (FLASHCARD + SRS)
  // =========================================================
  const [srsIndex, setSrsIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showContextHint, setShowContextHint] = useState(false);
  const [requeueIds, setRequeueIds] = useState([]);

  const dueCards = useMemo(() => {
    const now = Date.now();
    return scopedCards.filter((c) => !c.nextReviewAt || new Date(c.nextReviewAt).getTime() <= now);
  }, [scopedCards]);

  const srsDeck = useMemo(() => {
    const base = dueCards.length > 0 ? dueCards : scopedCards;
    if (requeueIds.length === 0) return base;
    const extras = requeueIds
      .map((id) => scopedCards.find((c) => c.id === id))
      .filter(Boolean);
    const seen = new Set();
    return [...base, ...extras].filter((c) => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [dueCards, scopedCards, requeueIds]);

  const safeSrsIdx = srsDeck.length > 0 ? srsIndex % srsDeck.length : 0;
  const currentSrsCard = srsDeck[safeSrsIdx] || null;

  const handleSrsRate = (rating) => {
    if (!currentSrsCard) return;
    const now = Date.now();

    if (rating === 'forgot') {
      playGameSound('wrong', soundMuted);
      onUpdateFlashcard?.(currentSrsCard.id, {
        status: 'learning',
        srsLevel: 0,
        nextReviewAt: new Date(now).toISOString(),
        lastReviewedAt: new Date(now).toISOString(),
      });
      setRequeueIds((prev) => [...prev, currentSrsCard.id]);
      onNotify?.(`Đã giữ "${currentSrsCard.term}" lại trong vòng ôn hôm nay!`, 'info');
    } else if (rating === 'hard') {
      playGameSound('correct', soundMuted);
      onUpdateFlashcard?.(currentSrsCard.id, {
        status: 'learning',
        srsLevel: 1,
        nextReviewAt: new Date(now + 1 * 86400000).toISOString(),
        lastReviewedAt: new Date(now).toISOString(),
      });
      onAwardXp?.(5);
      onNotify?.(`Đã hẹn ôn lại "${currentSrsCard.term}" sau 1 ngày (+5 XP)!`, 'success');
    } else if (rating === 'easy') {
      playGameSound('match', soundMuted);
      onUpdateFlashcard?.(currentSrsCard.id, {
        status: 'mastered',
        srsLevel: 2,
        nextReviewAt: new Date(now + 3 * 86400000).toISOString(),
        lastReviewedAt: new Date(now).toISOString(),
      });
      onAwardXp?.(10);
      onNotify?.(`Xuất sắc! "${currentSrsCard.term}" sẽ ôn lại sau 3 ngày (+10 XP) ⭐`, 'success');
    }

    setIsFlipped(false);
    setShowContextHint(false);
    setSrsIndex((prev) => (prev + 1) % Math.max(1, srsDeck.length));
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
    setQuizFinished(false);
  };

  useEffect(() => {
    if (studyMode === 'quiz' && scopedCards.length > 0 && quizQuestions.length === 0) {
      buildQuizRound();
    }
  }, [studyMode, scopedCards.length, quizQuestions.length]);

  // Countdown timer for active quiz question (automatically pauses while Keep-Alive tab is hidden!)
  useEffect(() => {
    if (
      !isTabActive ||
      studyMode !== 'quiz' ||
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
    studyMode,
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

  // Keyboard 1-4 shortcuts for Quiz mode (ONLY active when Từ vựng tab is currently visible!)
  useEffect(() => {
    if (!isTabActive || studyMode !== 'quiz' || quizFinished || !currentQuizQ) return;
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
  }, [isTabActive, studyMode, quizFinished, currentQuizQ, quizSelected]);

  // =========================================================
  // MODE 3: NGHE & GÕ CHÍNH TẢ (DICTATION & SPELLING)
  // =========================================================
  const [dictDeck, setDictDeck] = useState([]);
  const [dictIdx, setDictIdx] = useState(0);
  const [dictInput, setDictInput] = useState('');
  const [dictRevealChars, setDictRevealChars] = useState(0);
  const [dictResult, setDictResult] = useState(null); // null | 'correct' | 'wrong'
  const [dictScore, setDictScore] = useState(0);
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
    setDictFinished(false);
    if (deck[0]) {
      window.setTimeout(
        () => speakVocabulary(deck[0].term, { lang: deck[0].lang }),
        250
      );
    }
  };

  useEffect(() => {
    if (studyMode === 'dictation' && scopedCards.length > 0 && dictDeck.length === 0) {
      startDictationRound();
    }
  }, [studyMode, scopedCards.length, dictDeck.length]);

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
      playGameSound('correct', soundMuted);
    } else {
      setDictResult('wrong');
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
    if (studyMode === 'match' && scopedCards.length >= 2 && matchTiles.length === 0) {
      startMatchGame();
    }
  }, [studyMode, scopedCards.length, matchTiles.length]);

  useEffect(() => {
    if (studyMode !== 'match' || !matchStartMs || matchCompletedMs !== null) return;
    const timer = window.setInterval(() => {
      setMatchElapsedMs(Date.now() - matchStartMs);
    }, 100);
    return () => window.clearInterval(timer);
  }, [studyMode, matchStartMs, matchCompletedMs]);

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

        {/* 4 Concise Study Mode Sub-tabs (1-col stacked on mobile, 2-col on tablet, 4-col on desktop; 44px touch height) */}
        {!isShowingProjectsList && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mt-3.5">
            {modeTabs.map((tab) => {
              const Icon = tab.icon;
              const active = studyMode === tab.id;
              return (
                <Tooltip key={tab.id} content={tab.desc} position="top" className="w-full">
                  <button
                    type="button"
                    onClick={() => {
                      setStudyMode(tab.id);
                      if (tab.id === 'quiz') buildQuizRound();
                      if (tab.id === 'dictation') startDictationRound();
                      if (tab.id === 'match') startMatchGame();
                    }}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl transition-all flex items-center justify-center gap-2 font-bold text-xs sm:text-sm ${
                      active
                        ? 'bg-[#FCE8EA] text-[#5C4033] ring-1 ring-[#E07A8B]/40 shadow-sm'
                        : 'glass-inset text-[#5C4033] hover:bg-black/[0.06]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#C96477]' : 'text-[#8C6D5D]'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{tab.label}</span>
                  </button>
                </Tooltip>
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
      {scopedCards.length === 0 ? (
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
      ) : (
        /* ACTIVE STUDY MODE ARENA */
        <div className="mb-10">
          {/* ===================================================== */}
          {/* MODE 1: LẬT THẺ THÔNG MINH (FLASHCARD + SRS)          */}
          {/* ===================================================== */}
          {studyMode === 'srs' && currentSrsCard && (
            <div className="max-w-2xl mx-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs font-extrabold">
                <span className="px-3 py-1 rounded-full bg-[#FFF3CC] text-[#8F6500] border border-[#F2D57E]">
                  {dueCards.length > 0
                    ? t('flashcards.dueBanner', { count: dueCards.length })
                    : t('flashcards.freeReviewBanner')}
                </span>
                <span className="text-[#8C6D5D]">
                  {t('flashcards.cardCounter', { current: safeSrsIdx + 1, total: srsDeck.length })}
                </span>
              </div>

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
                  className={`relative w-full min-h-[340px] sm:min-h-[370px] transition-transform duration-500 transform-style-3d ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* FRONT */}
                  <div className="absolute inset-0 backface-hidden rounded-3xl bg-gradient-to-br from-[#FFFDF5] via-white to-[#FFF8E3] border-2 border-[#EFE2D2] shadow-soft p-6 sm:p-9 flex flex-col items-center justify-between text-center">
                    <div className="w-full flex items-center justify-between gap-2 text-xs font-bold text-[#9B7B6B]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${
                            (LANG_META[currentSrsCard.lang] || LANG_META.en).pillTone
                          }`}
                        >
                          {(LANG_META[currentSrsCard.lang] || LANG_META.en).badgeLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{currentSrsCard.sourceTitle || 'Thamie Study'}</span>
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-extrabold text-[11px] shrink-0 ${
                          formatSrsBadge(currentSrsCard).tone
                        }`}
                      >
                        {formatSrsBadge(currentSrsCard).label}
                      </span>
                    </div>

                    <div className="my-auto py-3 space-y-3 w-full">
                      <div className="font-display text-3xl sm:text-5xl font-bold text-[#5C4033] break-words">
                        {currentSrsCard.term}
                      </div>

                      {/* Pronunciation Speaker Buttons (Native 3-Language Web Speech API) */}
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
                          className="btn-pink px-4 py-2 text-xs"
                          title={`Nghe phát âm chuẩn ${(LANG_META[currentSrsCard.lang] || LANG_META.en).label}`}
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
                          title="0.65x"
                        >
                          <Turtle className="w-4 h-4" />
                          {t('flashcards.pronounceSlow')}
                        </button>
                      </div>

                      {/* Context Hint Toggle */}
                      {currentSrsCard.example && (
                        <div className="pt-1">
                          {!showContextHint ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowContextHint(true);
                              }}
                              className="text-xs font-extrabold text-[#8F6500] bg-[#FFF8E3] hover:bg-[#FFE28A]/60 px-3 py-1.5 rounded-xl border border-[#EFE0B9] inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Hiện gợi ý ngữ cảnh câu
                            </button>
                          ) : (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="max-w-lg mx-auto p-3 rounded-2xl bg-[#FFF8E3]/90 border border-[#EFE0B9] text-xs sm:text-sm text-[#5C4033] font-semibold animate-pop-in"
                            >
                              💡 Ngữ cảnh:{' '}
                              <span className="italic">
                                &ldquo;{getMaskedContext(currentSrsCard.example, currentSrsCard.term)}&rdquo;
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#8C6D5D] bg-[#FFF8E3] px-3.5 py-1.5 rounded-full border border-[#EFE0B9]">
                      <RotateCw className="w-3.5 h-3.5" />
                      {t('flashcards.flipHint')}
                    </div>
                  </div>

                  {/* BACK */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl bg-gradient-to-br from-[#FCE8EA] via-[#FFFDF5] to-[#EEFAF5] border-2 border-[#E8B4BA] shadow-soft p-6 sm:p-8 flex flex-col justify-between text-left overflow-y-auto">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              (LANG_META[currentSrsCard.lang] || LANG_META.en).pillTone
                            }`}
                          >
                            {(LANG_META[currentSrsCard.lang] || LANG_META.en).badgeLabel}
                          </span>
                          <span className="font-display font-bold text-xl text-[#5C4033]">
                            {currentSrsCard.term}
                          </span>
                          {currentSrsCard.phonetic && (
                            <span className="text-xs sm:text-sm font-mono font-bold text-[#7D5D4E] bg-white px-2.5 py-0.5 rounded-full border border-[#EFE2D2]">
                              {currentSrsCard.phonetic}
                            </span>
                          )}
                          {currentSrsCard.sinoVietnamese && (
                            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF0F1] text-[#B93440] border border-[#FFD4D8]">
                              Hán Việt: {currentSrsCard.sinoVietnamese}
                            </span>
                          )}
                          {currentSrsCard.partOfSpeech && (
                            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#FADADD] text-[#5C4033]">
                              {currentSrsCard.partOfSpeech}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakVocabulary(currentSrsCard.term, { lang: currentSrsCard.lang });
                          }}
                          className="p-2 rounded-xl bg-white border border-[#E8B4BA] text-[#5C4033] hover:bg-[#FFF8E3]"
                          title="Nghe lại từ"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="font-display text-xl sm:text-2xl font-bold text-[#265C46]">
                        {currentSrsCard.isEnriching ? (
                          <span className="inline-flex items-center gap-2 text-base text-[#8F6500]">
                            <Loader2 className="w-4 h-4 animate-spin" /> Đang tải nghĩa từ AI...
                          </span>
                        ) : (
                          currentSrsCard.meaning
                        )}
                      </div>

                      {currentSrsCard.explanation && (
                        <div className="p-3 rounded-2xl bg-white/90 border border-[#EFE2D2] text-xs sm:text-sm text-[#5C4033] leading-relaxed">
                          <div className="text-[11px] font-extrabold uppercase text-[#9E424E] mb-0.5">
                            🔎 Phân tích từ gốc &amp; sắc thái
                          </div>
                          {currentSrsCard.explanation}
                        </div>
                      )}

                      {currentSrsCard.example && (
                        <div className="p-3 rounded-2xl bg-[#FFF8E3] border border-[#F2DFB0] text-xs sm:text-sm">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[11px] font-extrabold uppercase text-[#8F6500]">
                              💬 Câu ví dụ gốc
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                speakVocabulary(currentSrsCard.example, {
                                  lang: currentSrsCard.lang,
                                  rate: 0.92,
                                });
                              }}
                              className="text-[11px] font-extrabold text-[#5C4033] bg-white px-2 py-0.5 rounded-lg border border-[#EFE0B9] inline-flex items-center gap-1"
                            >
                              <Volume2 className="w-3 h-3" /> Nghe câu
                            </button>
                          </div>
                          <div className="font-bold text-[#5C4033]">{currentSrsCard.example}</div>
                          {currentSrsCard.exampleVi && (
                            <div className="text-[#7D5D4E] mt-1">→ {currentSrsCard.exampleVi}</div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="text-center text-[11px] font-bold text-[#9B7B6B] pt-2">
                      Chọn mức độ nhớ bên dưới để Trợ lý Mavis AI tự xếp lịch ôn SRS nhé!
                    </div>
                  </div>
                </div>
              </div>

              {/* 3 SRS Rating Buttons */}
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => handleSrsRate('forgot')}
                  className="btn-tactile bg-[#FFF0F1] hover:bg-[#FFD9DC] text-[#B93440] border-[#FF8B94] shadow-tactile-coral py-3 px-4 flex-col gap-0.5"
                >
                  <span className="text-sm font-black">{t('flashcards.rateForgot')}</span>
                  <span className="text-[11px] font-bold opacity-85">{t('flashcards.rateForgotSub')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSrsRate('hard')}
                  className="btn-butter py-3 px-4 flex-col gap-0.5"
                >
                  <span className="text-sm font-black">{t('flashcards.rateHard')}</span>
                  <span className="text-[11px] font-bold opacity-85">{t('flashcards.rateHardSub')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSrsRate('easy')}
                  className="btn-sage py-3 px-4 flex-col gap-0.5"
                >
                  <span className="text-sm font-black">{t('flashcards.rateEasy')}</span>
                  <span className="text-[11px] font-bold opacity-85">{t('flashcards.rateEasySub')}</span>
                </button>
              </div>
            </div>
          )}

          {/* ===================================================== */}
          {/* MODE 2: TRẮC NGHIỆM PHẢN XẠ (QUIZ 4 ĐÁP ÁN)           */}
          {/* ===================================================== */}
          {studyMode === 'quiz' && (
            <div className="max-w-2xl mx-auto">
              {quizFinished ? (
                <div className="card-pastel p-8 text-center animate-pop-in">
                  <div className="flex justify-center mb-3">
                    <MavisMascot
                      size={84}
                      mood={
                        quizScore / Math.max(1, quizQuestions.length) >= 0.8
                          ? 'celebrate'
                          : 'happy'
                      }
                    />
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#5C4033]">
                    Hoàn thành vòng Trắc nghiệm phản xạ! ⚡
                  </h3>
                  <p className="text-base font-bold text-[#7D5D4E] mt-2">
                    Bạn trả lời đúng{' '}
                    <strong className="text-[#265C46]">
                      {quizScore}/{quizQuestions.length} câu (
                      {Math.round((quizScore / Math.max(1, quizQuestions.length)) * 100)}%)
                    </strong>
                  </p>
                  <button
                    type="button"
                    onClick={buildQuizRound}
                    className="btn-pink px-6 py-3 text-sm mt-5"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Chơi vòng phản xạ mới
                  </button>
                </div>
              ) : currentQuizQ ? (
                <div className="card-pastel p-5 sm:p-7 animate-pop-in">
                  {/* Top Bar: Question index, Combo & Countdown */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-[#FFF3CC] text-[#8F6500]">
                      Câu {quizIdx + 1} / {quizQuestions.length} · Điểm: {quizScore}
                    </span>

                    <div className="flex items-center gap-2">
                      {quizCombo >= 2 && (
                        <span className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-1 rounded-full bg-[#FFF0F1] text-[#C4454F] border border-[#FF8B94]">
                          <Flame className="w-3.5 h-3.5 fill-[#FF8B94]" /> Combo x{quizCombo}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-black px-3 py-1 rounded-full border ${
                          quizTimeLeft <= 4
                            ? 'bg-[#FFD9DC] text-[#B93440] border-[#FF8B94] animate-pulse'
                            : 'bg-[#EEFAF5] text-[#265C46] border-[#A8E6CF]'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" /> {quizTimeLeft}s
                      </span>
                    </div>
                  </div>

                  {/* Countdown Bar */}
                  <div className="w-full h-2.5 rounded-full bg-[#FFF3CC]/70 overflow-hidden mb-5">
                    <div
                      className="h-full transition-all duration-1000 linear rounded-full"
                      style={{
                        width: `${(quizTimeLeft / QUIZ_SECONDS) * 100}%`,
                        backgroundColor: quizTimeLeft <= 4 ? '#FF8B94' : '#5CC49E',
                      }}
                    />
                  </div>

                  {/* Question Prompt */}
                  <div className="text-center py-4 px-3 rounded-2xl bg-[#FFFDF5] border-2 border-[#EFE2D2] mb-5">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                          (LANG_META[currentQuizQ.card.lang] || LANG_META.en).pillTone
                        }`}
                      >
                        {getLocalizedLangBadge(currentQuizQ.card.lang)}
                      </span>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#9B7B6B]">
                        {currentQuizQ.askForMeaning
                          ? t('flashcards.quizChooseMeaning')
                          : t('flashcards.quizChooseTerm')}
                      </span>
                    </div>
                    <div className="font-display text-2xl sm:text-3xl font-bold text-[#5C4033] mt-1">
                      {currentQuizQ.prompt}
                    </div>
                    {currentQuizQ.subPrompt && (
                      <div className="text-xs font-mono font-semibold text-[#8C6D5D] mt-1">
                        {currentQuizQ.subPrompt}
                      </div>
                    )}
                    {currentQuizQ.askForMeaning && (
                      <button
                        type="button"
                        onClick={() =>
                          speakVocabulary(currentQuizQ.card.term, { lang: currentQuizQ.card.lang })
                        }
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-extrabold text-[#5C4033] bg-[#FADADD]/70 hover:bg-[#FADADD] px-3 py-1 rounded-full"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Nghe phát âm
                      </button>
                    )}
                  </div>

                  {/* 4 Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentQuizQ.options.map((opt, idx) => {
                      const isCorrectOpt = opt === currentQuizQ.correctText;
                      const isPicked = quizSelected === opt;
                      let style =
                        'bg-white border-[#E5D4C0] hover:border-[#E8B4BA] hover:bg-[#FFF5F6] text-[#5C4033] shadow-[0_3px_0_0_#E5D4C0]';

                      if (quizSelected !== null) {
                        if (isCorrectOpt) {
                          style =
                            'bg-[#A8E6CF]/75 border-[#5CC49E] text-[#1D5B42] shadow-[0_3px_0_0_#6CC4A3]';
                        } else if (isPicked) {
                          style =
                            'bg-[#FF8B94]/40 border-[#FF8B94] text-[#9E2632] shadow-[0_3px_0_0_#E0636E]';
                        } else {
                          style = 'bg-white/60 border-[#EFE2D2] text-[#9B7B6B] opacity-65';
                        }
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={quizSelected !== null}
                          onClick={() => handleQuizPick(opt)}
                          className={`p-4 rounded-2xl border-2 text-left font-extrabold text-sm sm:text-base transition-all active:translate-y-[2px] active:shadow-none flex items-center justify-between gap-2 ${style}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 rounded-xl bg-[#FFF8E3] border border-[#EFE0B9] text-xs font-black flex items-center justify-center shrink-0 text-[#5C4033]">
                              {idx + 1}
                            </span>
                            <span className="break-words">{opt}</span>
                          </div>
                          {quizSelected !== null && isCorrectOpt && (
                            <CheckCircle2 className="w-5 h-5 text-[#265C46] shrink-0" />
                          )}
                          {quizSelected !== null && isPicked && !isCorrectOpt && (
                            <XCircle className="w-5 h-5 text-[#B93440] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Feedback & Next Button */}
                  {quizSelected !== null && (
                    <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FFF8E3] border border-[#EFE0B9] animate-pop-in">
                      <div className="text-xs sm:text-sm font-extrabold text-[#5C4033]">
                        {quizSelected === '__TIMEOUT__'
                          ? `⏰ Hết giờ rồi! Đáp án chuẩn là "${currentQuizQ.correctText}".`
                          : quizSelected === currentQuizQ.correctText
                            ? '🎉 Chính xác tuyệt đối! Phản xạ cực nhanh!'
                            : `💡 Gần đúng rồi! Đáp án chuẩn là "${currentQuizQ.correctText}".`}
                      </div>
                      <button
                        type="button"
                        onClick={handleQuizNext}
                        className="btn-sage px-5 py-2 text-xs sm:text-sm shrink-0"
                      >
                        {quizIdx + 1 >= quizQuestions.length ? 'Xem tổng kết' : 'Câu tiếp theo →'}
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}

          {/* ===================================================== */}
          {/* MODE 3: NGHE & GÕ CHÍNH TẢ (DICTATION & SPELLING)     */}
          {/* ===================================================== */}
          {studyMode === 'dictation' && (
            <div className="max-w-2xl mx-auto">
              {dictFinished ? (
                <div className="card-pastel p-8 text-center animate-pop-in">
                  <div className="flex justify-center mb-3">
                    <MavisMascot
                      size={84}
                      mood={
                        dictScore / Math.max(1, dictDeck.length) >= 0.8 ? 'celebrate' : 'happy'
                      }
                    />
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#5C4033]">
                    Hoàn thành bài Nghe &amp; Gõ chính tả! 🎧
                  </h3>
                  <p className="text-base font-bold text-[#7D5D4E] mt-2">
                    Bạn gõ chuẩn xác{' '}
                    <strong className="text-[#265C46]">
                      {dictScore}/{dictDeck.length} từ
                    </strong>
                    ! Kỹ năng nghe gõ Anh / Pinyin / Pháp lên trình vù vù!
                  </p>
                  <button
                    type="button"
                    onClick={startDictationRound}
                    className="btn-pink px-6 py-3 text-sm mt-5"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Luyện vòng nghe mới
                  </button>
                </div>
              ) : currentDictCard ? (
                <form onSubmit={checkDictationAnswer} className="card-pastel p-6 sm:p-7 animate-pop-in">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                    <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-[#FFF3CC] text-[#8F6500]">
                      Từ {dictIdx + 1} / {dictDeck.length} · Đúng: {dictScore}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDictShowMeaning((v) => !v)}
                      className="text-xs font-extrabold text-[#7D5D4E] hover:text-[#5C4033] bg-[#FFF8E3] px-3 py-1 rounded-xl border border-[#EFE0B9]"
                    >
                      {dictShowMeaning ? 'Ẩn nghĩa (Thử thách)' : 'Hiện nghĩa hỗ trợ'}
                    </button>
                  </div>

                  {/* Audio Play Center */}
                  <div className="text-center p-6 rounded-3xl bg-gradient-to-br from-[#FFFDF5] to-[#FCE8EA]/60 border-2 border-[#EFE2D2] mb-5">
                    <div className="flex justify-center mb-3">
                      <span
                        className={`px-3 py-0.5 rounded-full text-xs font-extrabold border ${
                          (LANG_META[currentDictCard.lang] || LANG_META.en).pillTone
                        }`}
                      >
                        {(LANG_META[currentDictCard.lang] || LANG_META.en).flag}{' '}
                        {(LANG_META[currentDictCard.lang] || LANG_META.en).label}
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-3 mb-3">
                      <button
                        type="button"
                        onClick={() =>
                          speakVocabulary(currentDictCard.term, {
                            lang: currentDictCard.lang,
                            rate: 0.95,
                          })
                        }
                        className="w-16 h-16 rounded-full bg-[#FADADD] hover:bg-[#F5C7CE] border-2 border-[#E08A95] shadow-tactile-pink flex items-center justify-center text-[#5C4033] transition-transform active:scale-95"
                        title="Nghe phát âm chuẩn bản xứ"
                      >
                        <Volume2 className="w-8 h-8" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          speakVocabulary(currentDictCard.term, {
                            lang: currentDictCard.lang,
                            rate: 0.65,
                          })
                        }
                        className="btn-cream px-3.5 py-2.5 text-xs"
                        title="Nghe chậm 0.65x"
                      >
                        <Turtle className="w-4 h-4" />
                        Nghe chậm
                      </button>
                    </div>

                    {dictShowMeaning && (
                      <div className="space-y-1">
                        <div className="text-base sm:text-lg font-extrabold text-[#265C46]">
                          {currentDictCard.meaning}
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-[#8C6D5D]">
                          {currentDictCard.partOfSpeech && <span>{currentDictCard.partOfSpeech}</span>}
                          {currentDictCard.sinoVietnamese && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FFF0F1] text-[#B93440] border border-[#FFD4D8]">
                              Hán Việt: {currentDictCard.sinoVietnamese}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* First-Letter Hint Display */}
                    {dictRevealChars > 0 && (
                      <div className="mt-3 inline-block px-4 py-1.5 rounded-xl bg-[#FFF3CC] border border-[#F2D57E] font-mono text-base font-black text-[#5C4033] tracking-widest animate-pop-in">
                        {getDictationMaskHint()}
                      </div>
                    )}
                  </div>

                  {/* Spelling Input */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      ref={dictInputRef}
                      type="text"
                      value={dictInput}
                      disabled={dictResult !== null}
                      onChange={(e) => setDictInput(e.target.value)}
                      placeholder={
                        (currentDictCard.lang || detectCardLang(currentDictCard.term)) === 'zh'
                          ? 'Gõ chữ Hán hoặc Pinyin (VD: 努力 hoặc nuli)...'
                          : (currentDictCard.lang || detectCardLang(currentDictCard.term)) === 'fr'
                            ? 'Gõ từ Tiếng Pháp (bấm thanh dấu nhanh bên dưới nếu cần)...'
                            : 'Nghe kỹ và gõ chính xác từ Tiếng Anh...'
                      }
                      className={`flex-1 px-4 py-3.5 rounded-2xl border-2 text-base font-bold transition-all focus:outline-none ${
                        dictResult === 'correct'
                          ? 'bg-[#EEFAF5] border-[#5CC49E] text-[#1D5B42]'
                          : dictResult === 'wrong'
                            ? 'bg-[#FFF0F1] border-[#FF8B94] text-[#9E2632]'
                            : 'bg-[#FFFDF5] border-[#E5D4C0] focus:border-[#E8B4BA] text-[#5C4033]'
                      }`}
                      autoFocus
                    />

                    {dictResult === null ? (
                      <button type="submit" className="btn-sage px-6 py-3.5 text-sm shrink-0">
                        {t('flashcards.dictCheck')}
                      </button>
                    ) : (
                      <button type="submit" className="btn-pink px-6 py-3.5 text-sm shrink-0">
                        {dictIdx + 1 >= dictDeck.length ? t('flashcards.dictSummary') : t('flashcards.dictNext')}
                      </button>
                    )}
                  </div>

                  {/* French Quick-Accent Character Bar (auto-shown when practicing French cards) */}
                  {(currentDictCard.lang || detectCardLang(currentDictCard.term)) === 'fr' &&
                    dictResult === null && (
                      <div className="mt-3 p-2.5 rounded-2xl bg-[#F7F3FF] border-2 border-[#DDD0FA] animate-pop-in">
                    <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-extrabold text-[#5E3A8C] mr-1">
                            {t('flashcards.dictFrenchBar')}
                          </span>
                          {FRENCH_QUICK_CHARS.map((ch) => (
                            <button
                              key={ch}
                              type="button"
                              onClick={() =>
                                insertCharIntoInput(dictInputRef, dictInput, setDictInput, ch)
                              }
                              className="min-w-[30px] h-8 px-2 rounded-xl bg-white hover:bg-[#EDE4FF] active:translate-y-[1px] border-2 border-[#D9C7FA] text-sm font-black text-[#5C4033] shadow-sm transition-all"
                              title={`Chèn ký tự "${ch}"`}
                            >
                              {ch}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Hint Button Row */}
                  {dictResult === null && (
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDictRevealChars((c) => Math.min(currentDictCard.term.length, c + 1))
                        }
                        className="btn-butter px-3.5 py-2 text-xs"
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        {dictRevealChars === 0
                          ? 'Gợi ý chữ cái đầu'
                          : `Mở thêm chữ thứ ${dictRevealChars + 1}`}
                      </button>
                      <span className="text-[11px] font-bold text-[#9B7B6B]">
                        Nhấn Enter để kiểm tra nhanh
                      </span>
                    </div>
                  )}

                  {/* Feedback */}
                  {dictResult !== null && (
                    <div
                      className={`mt-4 p-4 rounded-2xl border-2 animate-pop-in ${
                        dictResult === 'correct'
                          ? 'bg-[#EEFAF5] border-[#A8E6CF] text-[#265C46]'
                          : 'bg-[#FFF0F1] border-[#FF8B94] text-[#B93440]'
                      }`}
                    >
                      <div className="font-extrabold text-sm flex items-center gap-1.5">
                        {dictResult === 'correct' ? (
                          <>
                            <CheckCircle2 className="w-5 h-5" /> Chính xác tuyệt đối!
                          </>
                        ) : (
                          <>
                            <XCircle className="w-5 h-5" /> Chưa chính xác! Mặt chữ đúng là:
                          </>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="font-display text-lg font-black text-[#5C4033] bg-white px-3 py-0.5 rounded-xl border border-[#EFE2D2]">
                          {currentDictCard.term}
                        </span>
                        {currentDictCard.phonetic && (
                          <span className="text-xs font-mono font-bold text-[#7D5D4E]">
                            {currentDictCard.phonetic}
                          </span>
                        )}
                      </div>
                      {currentDictCard.example && (
                        <p className="text-xs text-[#5C4033] mt-2">
                          💬 {currentDictCard.example}
                        </p>
                      )}
                    </div>
                  )}
                </form>
              ) : null}
            </div>
          )}

          {/* ===================================================== */}
          {/* MODE 4: NỐI TỪ TỐC ĐỘ (MATCH GAME — LƯỚI 12 Ô)        */}
          {/* ===================================================== */}
          {studyMode === 'match' && (
            <div className="max-w-4xl mx-auto">
              {scopedCards.length < 2 ? (
                <div className="card-pastel p-8 text-center">
                  <p className="font-bold text-[#5C4033]">
                    Cần ít nhất 2 từ vựng để chơi Nối từ tốc độ (tối ưu nhất là 6 từ để đủ lưới 12 ô)!
                  </p>
                  <button
                    type="button"
                    onClick={handleLoadSamplePack}
                    className="btn-butter px-5 py-2.5 text-sm mt-4"
                  >
                    <Sparkles className="w-4 h-4" />
                    ✨ Nạp 9 từ mẫu (Anh + Trung + Pháp) chơi thử ngay
                  </button>
                </div>
              ) : (
                <div className="card-pastel p-5 sm:p-6">
                  {/* Match Top Stats Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl bg-[#FFF3CC] border border-[#F2D57E] text-sm font-black text-[#5C4033]">
                        <Clock className="w-4 h-4 text-[#D9A526]" />
                        {(matchElapsedMs / 1000).toFixed(1)}s
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#EEFAF5] border border-[#A8E6CF] text-xs font-extrabold text-[#265C46]">
                        Đã nối: {matchedPairIds.size}/{matchTiles.length / 2} cặp
                      </span>
                      {bestMatchMs && (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold px-3 py-1.5 rounded-2xl bg-[#FCE8EA] border border-[#F3C8CE] text-[#9E424E]">
                          <Trophy className="w-3.5 h-3.5 text-[#D97A87]" />
                          Kỷ lục: {(bestMatchMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={startMatchGame}
                      className="btn-cream px-3.5 py-2 text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {t('flashcards.matchShuffle')}
                    </button>
                  </div>

                  {/* Win Banner */}
                  {matchCompletedMs !== null ? (
                    <div className="p-8 rounded-3xl bg-gradient-to-br from-[#EEFAF5] via-[#FFFDF5] to-[#FFF3CC] border-2 border-[#A8E6CF] text-center animate-pop-in">
                      <div className="flex justify-center mb-3">
                        <MavisMascot size={86} mood="celebrate" />
                      </div>
                      {matchIsNewRecord && (
                        <span className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-[#FFE28A] text-[#5C4033] text-xs font-black mb-2">
                          <Trophy className="w-3.5 h-3.5" /> KỶ LỤC TỐC ĐỘ MỚI!
                        </span>
                      )}
                      <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#5C4033]">
                        Quét sạch lưới trong {(matchCompletedMs / 1000).toFixed(1)} giây! 🚀
                      </h3>
                      <p className="text-sm font-bold text-[#7D5D4E] mt-1.5">
                        Số lần nối nhầm: {matchMisses} · Thưởng +25 ⭐ XP
                      </p>
                      <button
                        type="button"
                        onClick={startMatchGame}
                        className="btn-pink px-6 py-3 text-sm mt-5"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Phá kỷ lục vòng mới!
                      </button>
                    </div>
                  ) : (
                    /* 12-Tile Pastel Match Grid */
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {matchTiles.map((tile) => {
                        const isMatched = matchedPairIds.has(tile.pairId);
                        const isSelected = selectedTileId === tile.tileId;
                        const isWrong = wrongPairTileIds.includes(tile.tileId);

                        let tileStyle =
                          tile.side === 'term'
                            ? 'bg-[#FFFDF5] border-[#E5D4C0] hover:border-[#E8B4BA] hover:bg-[#FFF5F6] text-[#5C4033] shadow-[0_4px_0_0_#E5D4C0]'
                            : 'bg-[#FFF8E3]/80 border-[#EFE0B9] hover:border-[#E8B4BA] hover:bg-[#FCE8EA]/50 text-[#5C4033] shadow-[0_4px_0_0_#E8D5A7]';

                        if (isSelected) {
                          tileStyle =
                            'bg-[#FADADD] border-[#E08A95] text-[#5C4033] scale-[0.98] shadow-[0_2px_0_0_#E08A95]';
                        } else if (isWrong) {
                          tileStyle =
                            'bg-[#FF8B94]/40 border-[#FF8B94] text-[#9E2632] animate-wiggle';
                        }

                        return (
                          <button
                            key={tile.tileId}
                            type="button"
                            disabled={isMatched}
                            onClick={() => handleTileClick(tile)}
                            className={`min-h-[96px] p-3.5 rounded-2xl border-2 text-center flex flex-col items-center justify-center transition-all duration-300 ${
                              isMatched
                                ? 'opacity-0 scale-75 pointer-events-none border-transparent'
                                : tileStyle
                            }`}
                          >
                            <span
                              className={`text-[10px] font-extrabold uppercase tracking-wider mb-1 px-2 py-0.5 rounded-full ${
                                tile.side === 'term'
                                  ? 'bg-[#FCE8EA] text-[#9E424E]'
                                  : 'bg-[#EEFAF5] text-[#265C46]'
                              }`}
                            >
                              {tile.side === 'term'
                                ? `${(LANG_META[tile.lang] || LANG_META.en).flag} Từ vựng`
                                : 'Nghĩa'}
                            </span>
                            <span className="font-bold text-sm sm:text-base leading-snug break-words">
                              {tile.text}
                            </span>
                            {tile.sub && (
                              <span className="text-[11px] text-[#8C6D5D] font-mono mt-0.5 truncate max-w-full">
                                {tile.sub}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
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
    </div>
  );
}
