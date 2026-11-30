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
} from 'lucide-react';
import MavisMascot from './MavisMascot';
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

const FALLBACK_DISTRACTORS = [
  { term: 'resilient', meaning: 'kiên cường, bền bỉ' },
  { term: 'inevitable', meaning: 'không thể tránh khỏi' },
  { term: 'elaborate', meaning: 'tỉ mỉ, chi tiết' },
  { term: 'perspective', meaning: 'góc nhìn, quan điểm' },
  { term: 'substantial', meaning: 'đáng kể, lớn lao' },
  { term: 'coherent', meaning: 'mạch lạc, chặt chẽ' },
];

const SAMPLE_VOCAB_PACK = [
  {
    term: 'perilous',
    phonetic: '/ˈper.əl.əs/',
    partOfSpeech: 'Tính từ (adj)',
    meaning: 'đầy nguy hiểm, hiểm trở',
    explanation: 'Đồng nghĩa mức C1 với "dangerous", thường dùng cho hành trình hoặc tình huống mạo hiểm.',
    example: 'The mountain trail seemed perilous in the heavy fog.',
    exampleVi: 'Con đường mòn trên núi trông thật hiểm trở trong màn sương dày.',
  },
  {
    term: 'ventured',
    phonetic: '/ˈven.tʃərd/',
    partOfSpeech: 'Động từ (v)',
    meaning: 'mạo hiểm đi, mạnh dạn bước tới',
    explanation: 'Diễn tả hành động dám đi vào nơi chưa biết rõ hoặc chấp nhận rủi ro.',
    example: 'The brave traveller ventured safely across the valley.',
    exampleVi: 'Người lữ hành dũng cảm đã mạo hiểm băng qua thung lũng an toàn.',
  },
  {
    term: 'sipping',
    phonetic: '/ˈsɪp.ɪŋ/',
    partOfSpeech: 'Động từ (v-ing)',
    meaning: 'nhâm nhi từng ngụm nhỏ',
    explanation: 'Khác với "drink" uống bình thường, "sip" gợi cảm giác thưởng thức đồ uống chậm rãi.',
    example: 'He loves sitting by the window while sipping warm matcha.',
    exampleVi: 'Cậu ấy thích ngồi cạnh cửa sổ vừa nhâm nhi ly matcha ấm.',
  },
  {
    term: 'remarkable',
    phonetic: '/rɪˈmɑːr.kə.bəl/',
    partOfSpeech: 'Tính từ (adj)',
    meaning: 'đáng chú ý, xuất sắc',
    explanation: 'Từ vựng ăn điểm IELTS khi khen thành tích hoặc sự thay đổi ấn tượng.',
    example: 'The team achieved remarkable results despite the short deadline.',
    exampleVi: 'Cả nhóm đã đạt được kết quả đáng kinh ngạc dù thời hạn rất gấp.',
  },
  {
    term: 'meticulous',
    phonetic: '/məˈtɪk.jə.ləs/',
    partOfSpeech: 'Tính từ (adj)',
    meaning: 'tỉ mỉ, cẩn thận từng chi tiết',
    explanation: 'Miêu tả người làm việc hoặc kế hoạch được chuẩn bị cực kỳ chu đáo.',
    example: 'She kept meticulous notes for every grammar rule she learned.',
    exampleVi: 'Cô ấy ghi chép cực kỳ tỉ mỉ mọi quy tắc ngữ pháp đã học.',
  },
  {
    term: '努力',
    phonetic: 'nǔ lì',
    partOfSpeech: 'Tính từ / Phó từ',
    meaning: 'nỗ lực, chăm chỉ',
    explanation: 'Từ tiếng Trung thông dụng dùng để khen sự cố gắng trong học tập và công việc.',
    example: '她每天都很努力地学习英语。',
    exampleVi: 'Cô ấy mỗi ngày đều học tiếng Anh rất chăm chỉ.',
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
  { id: 'dictation', label: 'Nghe & Chính tả', icon: Headphones, desc: 'Luyện nghe gõ IELTS / Pinyin' },
  { id: 'match', label: 'Nối từ tốc độ', icon: Grid2X2, desc: 'Lưới 12 ô đua kỷ lục' },
];

export default function FlashcardDeck({
  flashcards = [],
  flashcardDecks = [],
  onAddFlashcard,
  onUpdateFlashcard,
  onDeleteFlashcard,
  onCreateDeck,
  onRenameDeck,
  onDeleteDeck,
  onAwardXp,
  onNotify,
}) {
  // 2 Top-Level Areas inside "Thẻ ghi nhớ": 'daily' ("Học từ vựng hàng ngày") vs 'projects' ("Các Bộ thẻ / Project của tôi")
  const [deckArea, setDeckArea] = useState('daily'); // 'daily' | 'projects'
  const [activeProjectDeckId, setActiveProjectDeckId] = useState(null);
  const [dailyGoal, setDailyGoal] = useState(() => getDailyVocabGoal());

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

  const scopedCards = useMemo(() => {
    if (deckArea === 'projects' && activeProjectDeck) {
      return safeFlashcards.filter((c) => c.deckId === activeProjectDeck.id);
    }
    return dailyCards;
  }, [deckArea, activeProjectDeck, safeFlashcards, dailyCards]);

  // Reset ALL mode states cleanly whenever switching between Daily and a Project Deck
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
  }, [deckArea, activeProjectDeckId]);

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

  // Add & Manage Vocabulary Overview state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTerm, setNewTerm] = useState('');
  const [newPhonetic, setNewPhonetic] = useState('');
  const [newPartOfSpeech, setNewPartOfSpeech] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExplanation, setNewExplanation] = useState('');
  const [newExample, setNewExample] = useState('');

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
      const askForMeaning = idx % 2 === 0; // Alternate: Term -> Meaning & Meaning -> Term
      const otherCards = scopedCards.filter((c) => c.id !== card.id);
      const distractorPool = shuffleArray([
        ...otherCards.map((c) => ({ term: c.term, meaning: c.meaning })),
        ...FALLBACK_DISTRACTORS,
      ]);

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

  // Countdown timer for active quiz question
  useEffect(() => {
    if (studyMode !== 'quiz' || quizFinished || quizSelected !== null || quizQuestions.length === 0) {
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
  }, [studyMode, quizFinished, quizSelected, quizTimeLeft, quizQuestions.length, soundMuted]);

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
    speakVocabulary(currentQuizQ.card.term);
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

  // Keyboard 1-4 shortcuts for Quiz mode
  useEffect(() => {
    if (studyMode !== 'quiz' || quizFinished || !currentQuizQ) return;
    const onKey = (e) => {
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
  }, [studyMode, quizFinished, currentQuizQ, quizSelected]);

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
      window.setTimeout(() => speakVocabulary(deck[0].term), 250);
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
          speakVocabulary(nextCard.term);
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

    const targetNorm = stripToneAndDiacritics(currentDictCard.term);
    // Also accept Pinyin typing (with or without tones) for Chinese words!
    const isChinese = /[\u4e00-\u9fff]/.test(currentDictCard.term);
    const pinyinNorm = isChinese
      ? stripToneAndDiacritics((currentDictCard.phonetic || '').replace(/[/[\]()]/g, ''))
      : '';
    const pinyinCompact = pinyinNorm.replace(/\s+/g, '');
    const typedCompact = typed.replace(/\s+/g, '');

    const isCorrect =
      typed === targetNorm ||
      (isChinese &&
        pinyinCompact.length >= 2 &&
        (typed === pinyinNorm || typedCompact === pinyinCompact));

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
      speakVocabulary(tile.text, { rate: 1.05 });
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
      phonetic: newPhonetic.trim(),
      partOfSpeech: newPartOfSpeech.trim(),
      meaning_vi: cleanMeaning,
      meaning: cleanMeaning,
      explanation: newExplanation.trim() || 'Thẻ từ vựng tự thêm trong MavisStudy.',
      example: newExample.trim(),
      exampleVi: '',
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
    setNewPartOfSpeech('');
    setNewMeaning('');
    setNewExplanation('');
    setNewExample('');
    setShowAddForm(false);
    onNotify?.('Đã thêm từ vựng mới vào kho! ⭐', 'success');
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
        meaning_vi: item.meaning,
        sourceTitle: 'Bộ từ mẫu IELTS & HSK',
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
    onNotify?.('Đã nạp 6 từ vựng mẫu (Anh + Trung) để bạn chơi thử đủ 4 chế độ! ✨', 'success');
  };

  const startEditingCard = (card) => {
    setEditingId(card.id);
    setEditDraft({
      term: card.word || card.term || '',
      phonetic: card.phonetic || '',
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
    onUpdateFlashcard?.(cardId, {
      word: cleanWord,
      term: cleanWord,
      phonetic: (editDraft.phonetic || '').trim(),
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
        (c.explanation || '').toLowerCase().includes(q)
      );
    });
  }, [scopedCards, searchQuery, listFilter]);

  const masteredCount = scopedCards.filter((c) => c.status === 'mastered').length;
  const isShowingProjectsList = deckArea === 'projects' && !activeProjectDeck;
  const dailyGoalPct = Math.min(100, Math.round((reviewedTodayCount / Math.max(1, dailyGoal)) * 100));

  return (
    <div data-no-vocab-highlight="true" className="max-w-5xl mx-auto px-4 pb-24 pt-4">
      {/* Header + 2 Main Areas Switcher ("Học từ vựng hàng ngày" vs "Các Bộ thẻ / Project của tôi") */}
      <div className="rounded-3xl bg-gradient-to-br from-[#FCE8EA] via-[#FFFDF5] to-[#FFF3CC] border-2 border-[#EFE2D2] p-5 sm:p-6 mb-6 shadow-soft">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <MavisMascot size={66} mood="happy" className="shrink-0 animate-float-slow" />
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-white text-[#5C4033] border border-[#EAB8BF] mb-1">
                <Sparkles className="w-3.5 h-3.5 text-[#D97A87]" />
                HỌC TỪ VỰNG CHUYÊN SÂU · 4 CHẾ ĐỘ LUYỆN TẬP
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#5C4033] leading-tight">
                Thẻ Ghi Nhớ &amp; Bộ Thẻ Của Tôi
              </h2>
              <p className="text-xs sm:text-sm text-[#7D5D4E] mt-0.5 font-semibold">
                Tổng kho: <strong>{safeFlashcards.length} từ</strong> ·{' '}
                <strong className="text-[#B93440]">{dailyCards.length} từ học hàng ngày</strong> ·{' '}
                <strong className="text-[#265C46]">{flashcardDecks.length} Bộ thẻ / Project</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundMuted((m) => !m)}
              className="btn-cream px-3 py-2 text-xs"
              title={soundMuted ? 'Bật âm thanh hiệu ứng' : 'Tắt âm thanh hiệu ứng'}
            >
              {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              {soundMuted ? 'Đang tắt âm' : 'Âm thanh'}
            </button>
            {!isShowingProjectsList && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="btn-pink px-4 py-2 text-xs sm:text-sm"
              >
                <Plus className="w-4 h-4" />
                Thêm từ mới
              </button>
            )}
          </div>
        </div>

        {/* 2 Clear Primary Area Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-5">
          <button
            type="button"
            onClick={() => {
              setDeckArea('daily');
              setActiveProjectDeckId(null);
            }}
            className={`px-4 py-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-3 active:translate-y-[2px] ${
              deckArea === 'daily'
                ? 'bg-[#5C4033] text-[#FFFDF5] border-[#3E2A20] shadow-tactile-cocoa'
                : 'bg-white/95 text-[#5C4033] border-[#EFE2D2] hover:border-[#E8B4BA]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Calendar
                className={`w-5 h-5 shrink-0 ${
                  deckArea === 'daily' ? 'text-[#FFE28A]' : 'text-[#D97A87]'
                }`}
              />
              <div>
                <div className="font-extrabold text-sm">Học từ vựng hàng ngày</div>
                <div
                  className={`text-[11px] ${
                    deckArea === 'daily' ? 'text-[#F3E5D8]' : 'text-[#8C6D5D]'
                  }`}
                >
                  Mục tiêu hôm nay: {reviewedTodayCount}/{dailyGoal} từ · {dailyCards.length} từ
                </div>
              </div>
            </div>
            <span
              className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                deckArea === 'daily'
                  ? 'bg-[#FFE28A] text-[#5C4033]'
                  : 'bg-[#FCE8EA] text-[#5C4033]'
              }`}
            >
              {dailyCards.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDeckArea('projects');
              setActiveProjectDeckId(null);
            }}
            className={`px-4 py-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-3 active:translate-y-[2px] ${
              deckArea === 'projects'
                ? 'bg-[#5C4033] text-[#FFFDF5] border-[#3E2A20] shadow-tactile-cocoa'
                : 'bg-white/95 text-[#5C4033] border-[#EFE2D2] hover:border-[#E8B4BA]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <FolderOpen
                className={`w-5 h-5 shrink-0 ${
                  deckArea === 'projects' ? 'text-[#FFE28A]' : 'text-[#D9A526]'
                }`}
              />
              <div>
                <div className="font-extrabold text-sm">Các Bộ thẻ / Project của tôi</div>
                <div
                  className={`text-[11px] ${
                    deckArea === 'projects' ? 'text-[#F3E5D8]' : 'text-[#8C6D5D]'
                  }`}
                >
                  Các bộ từ vựng phân loại theo từng bài học &amp; chủ đề
                </div>
              </div>
            </div>
            <span
              className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                deckArea === 'projects'
                  ? 'bg-[#FFE28A] text-[#5C4033]'
                  : 'bg-[#FFF3CC] text-[#8F6500]'
              }`}
            >
              {flashcardDecks.length}
            </span>
          </button>
        </div>

        {/* Daily Goal Banner (when in "Học từ vựng hàng ngày") */}
        {deckArea === 'daily' && (
          <div className="mt-4 p-3.5 sm:p-4 rounded-2xl bg-white/90 border-2 border-[#EFE0B9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-[#5C4033]">
                  <Target className="w-4 h-4 text-[#D97A87]" />
                  Mục tiêu ôn tập hôm nay: {reviewedTodayCount}/{dailyGoal} từ ({dailyGoalPct}%)
                </span>
                <span className="text-[#B93440]">
                  {dueCards.length} từ đang đến hạn ôn
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#FFF3CC] border border-[#EFE0B9] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${dailyGoalPct}%`,
                    background: 'linear-gradient(90deg, #FADADD, #5CC49E)',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-bold text-[#8C6D5D]">Mục tiêu:</span>
              {[10, 15, 20].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleChangeDailyGoal(g)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-black border transition-all ${
                    dailyGoal === g
                      ? 'bg-[#5C4033] text-[#FFFDF5] border-[#5C4033]'
                      : 'bg-[#FFFDF5] text-[#7D5D4E] border-[#EFE2D2] hover:bg-[#FFF8E3]'
                  }`}
                >
                  {g} từ
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Active Project Deck Breadcrumb (when studying inside a specific Project Deck) */}
        {deckArea === 'projects' && activeProjectDeck && (
          <div className="mt-4 p-3.5 rounded-2xl bg-white/90 border-2 border-[#E8B4BA] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveProjectDeckId(null)}
                className="btn-cream px-3 py-1.5 text-xs shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Tất cả Bộ thẻ
              </button>
              <span className="font-display font-bold text-sm sm:text-base text-[#5C4033] truncate">
                📁 Đang học: {activeProjectDeck.name} ({scopedCards.length} từ)
              </span>
            </div>
            <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#D4F5E6] text-[#265C46]">
              Đã thuộc {masteredCount}/{scopedCards.length}
            </span>
          </div>
        )}

        {/* 4 Study Mode Sub-tabs (shown when in Daily Vocab OR inside a chosen Project Deck) */}
        {!isShowingProjectsList && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4">
            {MODE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = studyMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStudyMode(tab.id);
                    if (tab.id === 'quiz') buildQuizRound();
                    if (tab.id === 'dictation') startDictationRound();
                    if (tab.id === 'match') startMatchGame();
                  }}
                  className={`p-3 rounded-2xl border-2 text-left transition-all active:translate-y-[2px] ${
                    active
                      ? 'bg-[#FADADD] text-[#5C4033] border-[#E08A95] shadow-tactile-pink'
                      : 'bg-white/95 text-[#5C4033] border-[#EFE2D2] hover:border-[#E8B4BA] hover:bg-[#FFFDF5]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#5C4033]' : 'text-[#D97A87]'
                      }`}
                    />
                    <span className="truncate">{tab.label}</span>
                  </div>
                  <div className="text-[11px] mt-0.5 truncate text-[#7D5D4E]">{tab.desc}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* AREA 2: PROJECT DECKS DIRECTORY ("Các Bộ thẻ / Project của tôi") */}
      {isShowingProjectsList ? (
        <div className="space-y-5 animate-pop-in">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold text-[#5C4033]">
                📁 Các Bộ thẻ / Project của tôi ({flashcardDecks.length})
              </h3>
              <p className="text-xs sm:text-sm text-[#8C6D5D]">
                Mỗi Bộ thẻ có đủ 4 chế độ luyện tập riêng (Lật thẻ SRS, Trắc nghiệm, Nghe chính tả, Nối từ tốc độ).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewDeckInput((v) => !v)}
              className="btn-pink px-4 py-2.5 text-xs sm:text-sm"
            >
              <FolderPlus className="w-4 h-4" />
              Tạo Bộ thẻ mới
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
                    className="card-pastel p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-all"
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

      {/* Add Card Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCard}
          className="card-pastel p-5 mb-6 bg-[#FFFDF5] animate-pop-in space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-[#5C4033]">
              Thêm từ vựng mới vào kho
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1.5 rounded-lg hover:bg-[#FFF8E3] text-[#8C6D5D]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={newTerm}
              onChange={(e) => setNewTerm(e.target.value)}
              placeholder="Từ vựng / Cụm từ *"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
              required
            />
            <input
              type="text"
              value={newPhonetic}
              onChange={(e) => setNewPhonetic(e.target.value)}
              placeholder="Phiên âm IPA / Pinyin (VD: /ˈsɪp.ɪŋ/)"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-mono text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            />
            <input
              type="text"
              value={newPartOfSpeech}
              onChange={(e) => setNewPartOfSpeech(e.target.value)}
              placeholder="Loại từ (VD: Động từ (v))"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newMeaning}
              onChange={(e) => setNewMeaning(e.target.value)}
              placeholder="Nghĩa tiếng Việt sát ngữ cảnh *"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
              required
            />
            <input
              type="text"
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
              placeholder="Câu ví dụ gốc (tùy chọn)"
              className="px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            />
          </div>
          <input
            type="text"
            value={newExplanation}
            onChange={(e) => setNewExplanation(e.target.value)}
            placeholder="Phân tích từ gốc / mẹo ghi nhớ (tùy chọn)"
            className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="btn-cream px-4 py-2 text-xs"
            >
              Hủy
            </button>
            <button type="submit" className="btn-sage px-5 py-2 text-xs">
              Lưu từ mới
            </button>
          </div>
        </form>
      )}

      {/* EMPTY DECK PROMPT */}
      {scopedCards.length === 0 ? (
        <div className="card-pastel p-10 text-center mb-8">
          <div className="flex justify-center mb-3">
            <MavisMascot size={78} mood="happy" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#5C4033]">
            Kho từ vựng của bạn đang còn trống nè!
          </h3>
          <p className="text-sm text-[#8C6D5D] mt-1.5 max-w-lg mx-auto leading-relaxed">
            Bạn chỉ cần <strong>bôi đen bất kỳ từ nào</strong> trong bài đọc/giải thích rồi bấm{' '}
            <span className="font-extrabold text-[#5C4033]">✨ Thêm vào Thẻ ghi nhớ</span>, hoặc nạp nhanh bộ 6 từ mẫu bên dưới để chơi thử đủ 4 chế độ học ngay!
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleLoadSamplePack}
              className="btn-butter px-5 py-2.5 text-sm"
            >
              <Sparkles className="w-4 h-4" />
              Nạp 6 từ mẫu (Anh + Trung) chơi thử ngay
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="btn-pink px-5 py-2.5 text-sm"
            >
              <Plus className="w-4 h-4" />
              Tự thêm từ đầu tiên
            </button>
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
                    ? `Đang ôn ${dueCards.length} thẻ đến hạn hôm nay`
                    : '🎉 Đã ôn hết lịch hôm nay · Chế độ ôn tự do'}
                </span>
                <span className="text-[#8C6D5D]">
                  Thẻ {safeSrsIdx + 1} / {srsDeck.length}
                </span>
              </div>

              {/* 3D Flip Card */}
              <div
                onClick={() => setIsFlipped((f) => !f)}
                className="perspective-1000 cursor-pointer select-none"
              >
                <div
                  className={`relative w-full min-h-[340px] sm:min-h-[370px] transition-transform duration-500 transform-style-3d ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* FRONT */}
                  <div className="absolute inset-0 backface-hidden rounded-3xl bg-gradient-to-br from-[#FFFDF5] via-white to-[#FFF8E3] border-2 border-[#EFE2D2] shadow-soft p-6 sm:p-9 flex flex-col items-center justify-between text-center">
                    <div className="w-full flex items-center justify-between text-xs font-bold text-[#9B7B6B]">
                      <span className="inline-flex items-center gap-1 truncate max-w-[60%]">
                        <BookOpen className="w-3.5 h-3.5" />
                        {currentSrsCard.sourceTitle || 'MavisStudy'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-extrabold text-[11px] ${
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

                      {/* Pronunciation Speaker Buttons (Web Speech API) */}
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakVocabulary(currentSrsCard.term, { rate: 0.95 });
                          }}
                          className="btn-pink px-4 py-2 text-xs"
                          title="Nghe phát âm chuẩn"
                        >
                          <Volume2 className="w-4 h-4" />
                          Phát âm chuẩn
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakVocabulary(currentSrsCard.term, { rate: 0.65 });
                          }}
                          className="btn-cream px-3 py-2 text-xs"
                          title="Nghe phát âm chậm 0.65x"
                        >
                          <Turtle className="w-4 h-4" />
                          Chậm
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
                      Chạm vào thẻ để lật xem phiên âm, nghĩa &amp; ví dụ
                    </div>
                  </div>

                  {/* BACK */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl bg-gradient-to-br from-[#FCE8EA] via-[#FFFDF5] to-[#EEFAF5] border-2 border-[#E8B4BA] shadow-soft p-6 sm:p-8 flex flex-col justify-between text-left overflow-y-auto">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-bold text-xl text-[#5C4033]">
                            {currentSrsCard.term}
                          </span>
                          {currentSrsCard.phonetic && (
                            <span className="text-xs sm:text-sm font-mono font-bold text-[#7D5D4E] bg-white px-2.5 py-0.5 rounded-full border border-[#EFE2D2]">
                              {currentSrsCard.phonetic}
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
                            speakVocabulary(currentSrsCard.term);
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
                                speakVocabulary(currentSrsCard.example, { rate: 0.92 });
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
                      Chọn mức độ nhớ bên dưới để Mavis tự xếp lịch ôn SRS nhé!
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
                  <span className="text-sm font-black">😅 Quên rồi</span>
                  <span className="text-[11px] font-bold opacity-85">Học lại ngay</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSrsRate('hard')}
                  className="btn-butter py-3 px-4 flex-col gap-0.5"
                >
                  <span className="text-sm font-black">🤔 Hơi nhớ</span>
                  <span className="text-[11px] font-bold opacity-85">Ôn sau 1 ngày</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSrsRate('easy')}
                  className="btn-sage py-3 px-4 flex-col gap-0.5"
                >
                  <span className="text-sm font-black">🌟 Thuộc lòng</span>
                  <span className="text-[11px] font-bold opacity-85">Ôn sau 3 ngày</span>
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
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#9B7B6B] mb-1">
                      {currentQuizQ.askForMeaning
                        ? 'Chọn nghĩa tiếng Việt đúng nhất của từ:'
                        : 'Chọn từ vựng tương ứng với nghĩa:'}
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
                        onClick={() => speakVocabulary(currentQuizQ.card.term)}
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
                    ! Kỹ năng chính tả IELTS / Pinyin lên trình vù vù!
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
                    <div className="flex items-center justify-center gap-3 mb-3">
                      <button
                        type="button"
                        onClick={() => speakVocabulary(currentDictCard.term, { rate: 0.95 })}
                        className="w-16 h-16 rounded-full bg-[#FADADD] hover:bg-[#F5C7CE] border-2 border-[#E08A95] shadow-tactile-pink flex items-center justify-center text-[#5C4033] transition-transform active:scale-95"
                        title="Nghe phát âm"
                      >
                        <Volume2 className="w-8 h-8" />
                      </button>
                      <button
                        type="button"
                        onClick={() => speakVocabulary(currentDictCard.term, { rate: 0.65 })}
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
                        {currentDictCard.partOfSpeech && (
                          <div className="text-xs font-bold text-[#8C6D5D]">
                            {currentDictCard.partOfSpeech}
                          </div>
                        )}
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
                        /[\u4e00-\u9fff]/.test(currentDictCard.term)
                          ? 'Gõ chữ Hán hoặc Pinyin (VD: nuli)...'
                          : 'Nghe kỹ và gõ chính xác mặt chữ...'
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
                        Kiểm tra
                      </button>
                    ) : (
                      <button type="submit" className="btn-pink px-6 py-3.5 text-sm shrink-0">
                        {dictIdx + 1 >= dictDeck.length ? 'Tổng kết' : 'Từ tiếp theo →'}
                      </button>
                    )}
                  </div>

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
                    Nạp thêm 6 từ mẫu để chơi ngay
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
                      Xáo bài chơi lại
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
                              {tile.side === 'term' ? 'Từ vựng' : 'Nghĩa'}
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
      <div className="pt-6 border-t-2 border-dashed border-[#EFE2D2]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-xl font-bold text-[#5C4033] flex items-center gap-2">
              🗂️ Danh sách từ vựng ({scopedCards.length} từ)
            </h3>
            <p className="text-xs text-[#8C6D5D]">
              Tự quản lý kho từ của bạn: bấm &ldquo;Chỉnh sửa nghĩa&rdquo; để tùy biến hoặc &ldquo;Xóa từ&rdquo; bất cứ lúc nào.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {scopedCards.length < 6 && scopedCards.length > 0 && (
              <button
                type="button"
                onClick={handleLoadSamplePack}
                className="btn-butter px-3 py-1.5 text-xs mr-1"
              >
                <Sparkles className="w-3.5 h-3.5" /> + Nạp thêm từ mẫu
              </button>
            )}
            {[
              { id: 'all', label: `Tất cả (${scopedCards.length})` },
              { id: 'due', label: `Cần ôn (${dueCards.length})` },
              { id: 'mastered', label: `Đã thuộc (${masteredCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setListFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 transition-all ${
                  listFilter === f.id
                    ? 'bg-[#5C4033] text-[#FFFDF5] border-[#5C4033]'
                    : 'bg-white text-[#5C4033] border-[#EFE2D2] hover:bg-[#FFF8E3]'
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
              placeholder="Tìm nhanh theo từ vựng, phiên âm hoặc nghĩa tiếng Việt..."
              className="w-full pl-11 pr-4 py-2.5 rounded-2xl border-2 border-[#EFE2D2] bg-white text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredOverviewCards.map((card) => {
            const isEditing = editingId === card.id;
            const srsBadge = formatSrsBadge(card);

            return (
              <div key={card.id} className="card-pastel p-4 sm:p-5 flex flex-col justify-between">
                {isEditing ? (
                  /* Inline Edit Mode */
                  <div className="space-y-2.5 animate-pop-in">
                    <div className="text-xs font-extrabold text-[#9E424E]">
                      ✏️ Đang chỉnh sửa thẻ từ vựng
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
                          <div className="flex items-center gap-2">
                            <h4 className="font-display font-bold text-lg text-[#5C4033] break-words">
                              {card.term}
                            </h4>
                            <button
                              type="button"
                              onClick={() => speakVocabulary(card.term)}
                              className="p-1.5 rounded-lg bg-[#FFF8E3] hover:bg-[#FADADD]/60 text-[#5C4033]"
                              title="Phát âm từ này"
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
                          <Pencil className="w-3 h-3" /> Chỉnh sửa nghĩa
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFlashcard?.(card.id)}
                          className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-xl bg-[#FFF0F1] hover:bg-[#FFD9DC] text-[#B93440] border border-[#FFD9DC]"
                        >
                          <Trash2 className="w-3 h-3" /> Xóa từ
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
