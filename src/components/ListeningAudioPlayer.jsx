import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Headphones,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Repeat,
  Upload,
  Trash2,
  X,
  HardDrive,
  Loader2,
  Volume2,
  Square,
  ArrowRightLeft,
  Unlink,
} from 'lucide-react';
import {
  ACCEPTED_AUDIO_EXTENSIONS,
  isSupportedAudioFile,
  formatAudioTime,
} from '../utils/audioHelper';
import {
  saveAudioFileToDB,
  getAudioFileFromDB,
  formatFileSize,
} from '../utils/indexedDbHelper';
import { pickBestVoice, resolveSpeechLocale } from '../utils/speechHelper';

const SPEED_OPTIONS = [0.75, 1, 1.25];
const ACCENT_OPTIONS = [
  { id: 'en-US', label: '🇺🇸 Anh - Mỹ (en-US)' },
  { id: 'en-GB', label: '🇬🇧 Anh - Anh (en-GB)' },
  { id: 'zh-CN', label: '🇨🇳 Tiếng Trung (zh-CN)' },
  { id: 'fr-FR', label: '🇫🇷 Tiếng Pháp (fr-FR)' },
];

/**
 * Splits a long passage into natural sentence chunks (<= 220 chars) so Chrome/Edge
 * window.speechSynthesis never stalls mid-passage.
 */
function splitReadableChunks(rawText) {
  const cleaned = String(rawText || '')
    .replace(/\{\{[^}]+\}\}/g, ' ... ')
    .replace(/_{3,}/g, ' ... ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const rawSentences = cleaned.split(/(?<=[.!?。！？])\s+/);
  const chunks = [];
  let buffer = '';

  for (const sent of rawSentences) {
    const trimmed = sent.trim();
    if (!trimmed) continue;
    if ((buffer + ' ' + trimmed).trim().length <= 210) {
      buffer = buffer ? `${buffer} ${trimmed}` : trimmed;
    } else {
      if (buffer) chunks.push(buffer);
      if (trimmed.length <= 220) {
        buffer = trimmed;
      } else {
        // Hard wrap extra-long sentences cleanly at word boundaries
        const words = trimmed.split(' ');
        let part = '';
        for (const w of words) {
          if ((part + ' ' + w).trim().length > 200 && part) {
            chunks.push(part);
            part = w;
          } else {
            part = part ? `${part} ${w}` : w;
          }
        }
        buffer = part;
      }
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

function formatTrackPillLabel(fileName, idx) {
  const clean = String(fileName || '').replace(/\.[^.]+$/, '').trim();
  if (!clean) return `File ${idx + 1}`;
  const secMatch = /(?:section|part|track|recording)\s*[-_#]?\s*(\d+)/i.exec(clean);
  if (secMatch) {
    const labelWord = /part/i.test(secMatch[0])
      ? 'Part'
      : /track/i.test(secMatch[0])
        ? 'Track'
        : /recording/i.test(secMatch[0])
          ? 'Recording'
          : 'Section';
    return `${labelWord} ${Number(secMatch[1])}`;
  }
  return clean.length > 26 ? `${clean.slice(0, 24)}…` : clean;
}

export default function ListeningAudioPlayer({
  documentId,
  audioAttachment,
  isListeningLesson = true,
  aiReadText = '',
  isAiReadOpen = false,
  onCloseAiRead,
  onAttachAudio,
  onRemoveAudio,
  roadmapSessions = [],
  currentSessionIndex = null,
  onMoveAudioToSession = null,
  onDetachAudio = null,
  onNotify,
}) {
  const audioRef = useRef(null);
  const fileInputRef = useRef(null);

  // Strict lesson_id ownership & non-Listening guard:
  // never display another lesson's audio or stale auto-matched audio on Reading/Writing lessons!
  const isWrongLessonAudio = Boolean(
    audioAttachment?.lessonId && documentId && audioAttachment.lessonId !== documentId
  );
  const isUnwantedNonListeningAudio = Boolean(
    !isListeningLesson &&
      audioAttachment &&
      !audioAttachment.manualAssigned &&
      audioAttachment.lessonId !== documentId
  );

  // Treat legacy Google Drive embeds as ignored (clean local MP3 / direct audio only)
  const validAudio =
    audioAttachment &&
    audioAttachment.sourceType !== 'gdrive' &&
    audioAttachment.sourceType !== 'youtube' &&
    !isWrongLessonAudio &&
    !isUnwantedNonListeningAudio
      ? audioAttachment
      : null;

  const tracks = useMemo(() => {
    if (!validAudio) return [];
    if (Array.isArray(validAudio.tracks) && validAudio.tracks.length > 0) {
      return validAudio.tracks;
    }
    return [validAudio];
  }, [validAudio]);

  const [activeTrackIdx, setActiveTrackIdx] = useState(0);
  const autoPlayAfterTrackSwitchRef = useRef(false);

  // Reset selected track when changing lessons or replacing audio attachment
  useEffect(() => {
    setActiveTrackIdx(0);
    autoPlayAfterTrackSwitchRef.current = false;
  }, [documentId, validAudio?.audioId, validAudio?.updatedAt, tracks.length]);

  const activeTrack = tracks[activeTrackIdx] || tracks[0] || null;

  const [resolvedSrc, setResolvedSrc] = useState('');
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [missingLocalFile, setMissingLocalFile] = useState(false);
  const [savingAudio, setSavingAudio] = useState(false);

  // Move / Detach audio between roadmap sessions without re-uploading
  const otherSessions = useMemo(() => {
    if (!Array.isArray(roadmapSessions) || roadmapSessions.length === 0) return [];
    return roadmapSessions.filter((s) => s.sessionIndex !== currentSessionIndex);
  }, [roadmapSessions, currentSessionIndex]);
  const hasSessionTransfer = Boolean(otherSessions.length > 0 && onMoveAudioToSession);
  const [showReassignPanel, setShowReassignPanel] = useState(false);
  const [transferScope, setTransferScope] = useState('active'); // 'active' | 'all'
  const [targetSessionIdx, setTargetSessionIdx] = useState('');
  const [movingAudio, setMovingAudio] = useState(false);

  useEffect(() => {
    setShowReassignPanel(false);
    setTransferScope('active');
    if (otherSessions.length > 0) {
      const preferredListening = otherSessions.find((s) => s.isListening);
      setTargetSessionIdx(String((preferredListening || otherSessions[0]).sessionIndex));
    } else {
      setTargetSessionIdx('');
    }
  }, [documentId, currentSessionIndex, otherSessions]);

  const handleConfirmMoveAudio = async () => {
    if (!onMoveAudioToSession || !targetSessionIdx || movingAudio) return;
    const destIdx = Number(targetSessionIdx);
    if (!Number.isFinite(destIdx)) return;
    setMovingAudio(true);
    try {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      await onMoveAudioToSession(destIdx, {
        scope: tracks.length > 1 ? transferScope : 'all',
        track: activeTrack,
      });
      setShowReassignPanel(false);
    } finally {
      setMovingAudio(false);
    }
  };

  const handleConfirmDetachAudio = async () => {
    if (movingAudio) return;
    setMovingAudio(true);
    try {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      if (onDetachAudio) {
        await onDetachAudio({
          scope: tracks.length > 1 ? transferScope : 'all',
          track: activeTrack,
        });
      } else {
        await onRemoveAudio?.();
      }
      setShowReassignPanel(false);
    } finally {
      setMovingAudio(false);
    }
  };

  // MP3 Transport & A-B Loop State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loopA, setLoopA] = useState(null);
  const [loopB, setLoopB] = useState(null);

  // AI Read-Aloud (window.speechSynthesis) State — auto-detects en-US / zh-CN / fr-FR from passage
  const detectedPassageLocale = useMemo(() => {
    const loc = resolveSpeechLocale(aiReadText);
    return ACCENT_OPTIONS.some((opt) => opt.id === loc) ? loc : 'en-US';
  }, [aiReadText]);

  const [ttsAccent, setTtsAccent] = useState(detectedPassageLocale);
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsPaused, setTtsPaused] = useState(false);
  const [ttsChunkIdx, setTtsChunkIdx] = useState(0);
  const [availableVoices, setAvailableVoices] = useState([]);
  const ttsRunIdRef = useRef(0);

  useEffect(() => {
    setTtsAccent(detectedPassageLocale);
  }, [detectedPassageLocale]);

  const ttsChunks = useMemo(() => splitReadableChunks(aiReadText), [aiReadText]);

  // Load browser speech voices (handles Chrome async voiceschanged)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
    const syncVoices = () => {
      try {
        setAvailableVoices(window.speechSynthesis.getVoices() || []);
      } catch {
        setAvailableVoices([]);
      }
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  const stopAiSpeech = useCallback(() => {
    ttsRunIdRef.current += 1;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    setTtsPlaying(false);
    setTtsPaused(false);
  }, []);

  const speakChunkSequence = useCallback(
    (startIndex, accent, rate) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onNotify?.('Trình duyệt hiện tại chưa hỗ trợ giọng đọc AI (Web Speech API).', 'info');
        return;
      }
      if (!ttsChunks.length) {
        onNotify?.('Bài tập này chưa có đoạn văn bản để AI đọc thành tiếng.', 'info');
        return;
      }

      const safeStart = Math.max(0, Math.min(ttsChunks.length - 1, startIndex));
      const runId = ++ttsRunIdRef.current;

      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }

      setTtsPlaying(true);
      setTtsPaused(false);
      setTtsChunkIdx(safeStart);

      const voices =
        availableVoices.length > 0
          ? availableVoices
          : window.speechSynthesis.getVoices?.() || [];
      const chosenVoice = pickBestVoice(voices, accent);

      const speakNext = (idx) => {
        if (ttsRunIdRef.current !== runId) return;
        if (idx >= ttsChunks.length) {
          setTtsPlaying(false);
          setTtsPaused(false);
          setTtsChunkIdx(0);
          return;
        }

        setTtsChunkIdx(idx);
        const utter = new SpeechSynthesisUtterance(ttsChunks[idx]);
        utter.lang = accent;
        utter.rate = rate;
        utter.pitch = 1.0;
        if (chosenVoice) utter.voice = chosenVoice;

        utter.onend = () => {
          if (ttsRunIdRef.current !== runId) return;
          speakNext(idx + 1);
        };
        utter.onerror = (ev) => {
          if (ttsRunIdRef.current !== runId) return;
          if (ev?.error === 'interrupted' || ev?.error === 'canceled') return;
          setTtsPlaying(false);
          setTtsPaused(false);
        };

        window.speechSynthesis.speak(utter);
      };

      speakNext(safeStart);
    },
    [ttsChunks, availableVoices, onNotify]
  );

  // Stop AI speech on unmount, document change, or when MP3 is attached
  useEffect(() => {
    return () => stopAiSpeech();
  }, [stopAiSpeech, documentId]);

  useEffect(() => {
    if (validAudio) {
      stopAiSpeech();
    }
  }, [validAudio, stopAiSpeech]);

  // Auto-start reading aloud when user opens the AI Read-Aloud bar (when no MP3 attached)
  useEffect(() => {
    if (!validAudio && isAiReadOpen && ttsChunks.length > 0) {
      speakChunkSequence(0, ttsAccent, ttsRate);
    } else if (!isAiReadOpen) {
      stopAiSpeech();
    }
    // Only trigger auto-start when panel open flag toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAiReadOpen, Boolean(validAudio)]);

  // Resolve active MP3 track blob from IndexedDB (or direct URL)
  useEffect(() => {
    let active = true;
    let createdObjectUrl = '';

    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setLoopA(null);
    setLoopB(null);
    setMissingLocalFile(false);

    if (!activeTrack) {
      setResolvedSrc('');
      return undefined;
    }

    if (activeTrack.kind === 'idb' && activeTrack.audioId) {
      setLoadingBlob(true);
      getAudioFileFromDB(activeTrack.audioId)
        .then((record) => {
          if (!active) return;
          if (!record?.audioBlob || record.audioBlob.size === 0) {
            setMissingLocalFile(true);
            setResolvedSrc('');
            return;
          }
          createdObjectUrl = URL.createObjectURL(record.audioBlob);
          setResolvedSrc(createdObjectUrl);
        })
        .catch(() => {
          if (!active) return;
          setMissingLocalFile(true);
          setResolvedSrc('');
        })
        .finally(() => {
          if (active) setLoadingBlob(false);
        });
    } else if (activeTrack.kind === 'url' && activeTrack.url) {
      // Never try to play an expired ephemeral blob: URL left from a previous session
      if (String(activeTrack.url).startsWith('blob:')) {
        setMissingLocalFile(true);
        setResolvedSrc('');
      } else {
        setResolvedSrc(activeTrack.url);
      }
    }

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [documentId, activeTrack?.audioId, activeTrack?.url, activeTrack?.kind, validAudio?.updatedAt]);

  // Keep playbackRate synced on HTML5 <audio>
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, resolvedSrc]);

  const togglePlayPause = async () => {
    const el = audioRef.current;
    if (!el || !resolvedSrc) return;
    try {
      if (el.paused) {
        if (loopA !== null && loopB !== null && (el.currentTime < loopA || el.currentTime >= loopB)) {
          el.currentTime = loopA;
        }
        await el.play();
      } else {
        el.pause();
      }
    } catch {
      onNotify?.('Trình duyệt chưa thể phát file này. Bạn thử chọn file MP3/M4A/WAV khác nhé!', 'info');
    }
  };

  const seekBy = (deltaSeconds) => {
    const el = audioRef.current;
    if (!el) return;
    const maxTime = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 999999;
    const target = Math.max(0, Math.min(maxTime, (el.currentTime || 0) + deltaSeconds));
    el.currentTime = target;
    setCurrentTime(target);
  };

  const handleScrub = (e) => {
    const val = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
    setCurrentTime(val);
  };

  // A-B Loop 3-step cycle: Idle -> Set A -> Set B (Active Loop) -> Off
  const handleToggleABLoop = () => {
    const el = audioRef.current;
    if (!el || !duration) return;
    const now = el.currentTime || 0;

    if (loopA === null) {
      setLoopA(now);
      setLoopB(null);
      onNotify?.(
        `Đã đánh dấu điểm A (${formatAudioTime(now)}). Nghe tới cuối đoạn khó rồi bấm lại nút để đặt điểm B nhé! 🔁`,
        'info'
      );
      return;
    }

    if (loopB === null) {
      let start = loopA;
      let end = now;
      if (end < start) {
        [start, end] = [end, start];
      }
      if (end - start < 0.8) {
        end = Math.min(duration, start + 3);
      }
      setLoopA(start);
      setLoopB(end);
      el.currentTime = start;
      setCurrentTime(start);
      if (el.paused) {
        el.play().catch(() => {});
      }
      onNotify?.(
        `Đang tự động lặp đoạn ${formatAudioTime(start)} – ${formatAudioTime(end)}! 🔁`,
        'success'
      );
      return;
    }

    // Active -> Clear loop
    setLoopA(null);
    setLoopB(null);
    onNotify?.('Đã tắt chế độ lặp đoạn (A-B).', 'info');
  };

  const clearABLoop = (e) => {
    e?.stopPropagation();
    setLoopA(null);
    setLoopB(null);
  };

  const handleTimeUpdate = (e) => {
    const el = e.currentTarget;
    const t = el.currentTime || 0;
    if (loopA !== null && loopB !== null && t >= loopB) {
      el.currentTime = loopA;
      setCurrentTime(loopA);
      if (el.paused) {
        el.play().catch(() => {});
      }
      return;
    }
    setCurrentTime(t);
  };

  const handleReplaceLocalAudio = async (file) => {
    if (!file) return;
    if (!isSupportedAudioFile(file)) {
      onNotify?.('Vui lòng chọn file âm thanh định dạng MP3, M4A hoặc WAV nhé!', 'error');
      return;
    }
    setSavingAudio(true);
    try {
      const audioId = documentId
        ? `lesson_audio_${documentId}`
        : `audio_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const saved = await saveAudioFileToDB(audioId, file, file.name);
      onAttachAudio?.({
        kind: 'idb',
        sourceType: 'local',
        audioId: saved.audioId,
        fileName: saved.fileName,
        fileSize: saved.fileSize,
        ...(documentId ? { lessonId: documentId } : {}),
        manualAssigned: true,
        updatedAt: Date.now(),
      });
      onNotify?.(
        `Đã nạp file nghe "${saved.fileName}" (${formatFileSize(saved.fileSize)}) vào bài học! 🎧`,
        'success'
      );
    } catch (err) {
      onNotify?.(err?.message || 'Không thể lưu file âm thanh vào IndexedDB.', 'error');
    } finally {
      setSavingAudio(false);
    }
  };

  // When NO valid audio is attached to this lesson (or stale missing file on a non-Listening lesson)
  // AND AI Read-Aloud is closed -> collapse into a single compact "+ Gắn audio cho bài này" pill button!
  if ((!validAudio || (missingLocalFile && !isListeningLesson && !validAudio.manualAssigned)) && !isAiReadOpen) {
    if (!onAttachAudio) return null;
    return (
      <div
        data-no-vocab-highlight="true"
        data-audio-collapsed-bar="true"
        className="relative z-20 mt-2 mb-3 flex items-center"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_AUDIO_EXTENSIONS}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleReplaceLocalAudio(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          data-attach-audio-compact="true"
          disabled={savingAudio}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFDF5]/95 hover:bg-[#FFF8E3] dark:bg-slate-800/90 dark:hover:bg-slate-700/90 border border-[#E5D4C0] dark:border-white/15 text-xs font-extrabold text-[#7D5D4E] hover:text-[#5C4033] dark:text-slate-200 shadow-sm transition-all active:scale-[0.98] disabled:opacity-60"
          title="Đính kèm file nghe MP3/M4A/WAV cho riêng bài học này"
        >
          {savingAudio ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D97A87]" />
          ) : (
            <Headphones className="w-3.5 h-3.5 text-[#D97A87]" />
          )}
          <span>+ Gắn audio cho bài này</span>
        </button>
      </div>
    );
  }

  // =========================================================================
  // VIEW A: COMPACT PASTEL "🎙️ AI ĐỌC BÀI" BAR (When no MP3 is attached)
  // =========================================================================
  if (!validAudio && isAiReadOpen) {
    const handleToggleTtsPlay = () => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      if (ttsPlaying && !ttsPaused) {
        window.speechSynthesis.pause();
        setTtsPaused(true);
      } else if (ttsPlaying && ttsPaused) {
        window.speechSynthesis.resume();
        setTtsPaused(false);
      } else {
        speakChunkSequence(ttsChunkIdx, ttsAccent, ttsRate);
      }
    };

    const handleChangeAccent = (nextAccent) => {
      setTtsAccent(nextAccent);
      if (ttsPlaying || ttsPaused) {
        speakChunkSequence(ttsChunkIdx, nextAccent, ttsRate);
      }
    };

    const handleChangeTtsRate = (nextRate) => {
      setTtsRate(nextRate);
      if (ttsPlaying || ttsPaused) {
        speakChunkSequence(ttsChunkIdx, ttsAccent, nextRate);
      }
    };

    return (
      <div
        data-no-vocab-highlight="true"
        className="relative z-20 mt-2.5 mb-4 rounded-2xl bg-gradient-to-r from-[#EEFAF5] via-[#FFFDF5] to-[#FFF8E3] border-2 border-[#A8E6CF] shadow-soft px-4 py-3 animate-pop-in"
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Play/Pause + Stop */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleTtsPlay}
              disabled={!ttsChunks.length}
              className="w-10 h-10 rounded-2xl bg-[#A8E6CF] hover:bg-[#8EDBBF] border-2 border-[#5CC49E] shadow-tactile-sage flex items-center justify-center text-[#1D5B42] transition-all active:translate-y-[2px] active:shadow-none disabled:opacity-50"
              title={ttsPlaying && !ttsPaused ? 'Tạm dừng đọc' : 'Đọc thành tiếng'}
            >
              {ttsPlaying && !ttsPaused ? (
                <Pause className="w-4 h-4 fill-[#1D5B42]" />
              ) : (
                <Play className="w-4 h-4 fill-[#1D5B42] ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                stopAiSpeech();
                setTtsChunkIdx(0);
              }}
              className="p-2 rounded-xl bg-white hover:bg-[#FFF0F1] border-2 border-[#E5D4C0] text-[#7D5D4E] hover:text-[#B93440]"
              title="Dừng và đọc lại từ đầu"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>

          {/* Status & Current Sentence Preview */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <span className="inline-flex items-center gap-1 text-xs font-black text-[#265C46]">
                <Volume2 className="w-3.5 h-3.5" />
                🎙️ AI Đọc bài thành tiếng
              </span>
              {ttsChunks.length > 0 && (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white border border-[#A8E6CF] text-[#265C46]">
                  Đoạn {Math.min(ttsChunkIdx + 1, ttsChunks.length)} / {ttsChunks.length}
                </span>
              )}
            </div>
            <p className="text-xs text-[#7D5D4E] truncate font-semibold">
              {ttsChunks[ttsChunkIdx] || 'Sẵn sàng đọc nội dung bài tập bằng giọng tiếng Anh chuẩn.'}
            </p>
          </div>

          {/* Accent (en-US / en-GB) + Speed + Close */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 shrink-0">
            <div className="inline-flex bg-white p-1 rounded-xl border border-[#DCEEE6]">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeAccent(opt.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all ${
                    ttsAccent === opt.id
                      ? 'bg-[#5C4033] text-[#FFFDF5]'
                      : 'text-[#7D5D4E] hover:bg-[#FFF8E3]'
                  }`}
                >
                  {opt.id === 'en-US' ? '🇺🇸 US' : '🇬🇧 UK'}
                </button>
              ))}
            </div>

            <div className="inline-flex bg-white p-1 rounded-xl border border-[#DCEEE6]">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => handleChangeTtsRate(spd)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-black transition-all ${
                    ttsRate === spd
                      ? 'bg-[#5C4033] text-[#FFFDF5]'
                      : 'text-[#7D5D4E] hover:bg-[#FFF8E3]'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                stopAiSpeech();
                onCloseAiRead?.();
              }}
              className="p-1.5 rounded-xl bg-white border border-[#E5D4C0] text-[#8C6D5D] hover:text-[#5C4033] hover:bg-[#FFF8E3]"
              title="Đóng thanh AI Đọc bài"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: STICKY PASTEL MP3 PLAYER (With -5s/+5s, Speed, A-B Loop, Swap/Delete)
  // =========================================================================
  const hasActiveLoop = loopA !== null && loopB !== null;
  const isWaitingForB = loopA !== null && loopB === null;
  const loopStartPct = duration > 0 && loopA !== null ? Math.min(100, (loopA / duration) * 100) : 0;
  const loopEndPct = duration > 0 && loopB !== null ? Math.min(100, (loopB / duration) * 100) : loopStartPct;

  return (
    <div
      data-no-vocab-highlight="true"
      data-audio-player-bar="true"
      className="relative z-20 mt-2.5 mb-4 rounded-xl bg-gradient-to-r from-[#FFF8E3] via-[#FFFDF5] to-[#FCE8EA] border border-[#E8B4BA] shadow-soft px-3 py-2.5 animate-pop-in"
    >
      {/* Hidden local file input for swapping MP3/M4A/WAV */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_AUDIO_EXTENSIONS}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleReplaceLocalAudio(f);
          e.target.value = '';
        }}
      />

      {/* Native HTML5 audio element */}
      {resolvedSrc && (
        <audio
          ref={audioRef}
          src={resolvedSrc}
          preload="metadata"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            if (loopA !== null && loopB !== null && audioRef.current) {
              audioRef.current.currentTime = loopA;
              audioRef.current.play().catch(() => {});
            } else {
              setIsPlaying(false);
            }
          }}
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration || 0);
            e.currentTarget.playbackRate = playbackRate;
            if (autoPlayAfterTrackSwitchRef.current) {
              autoPlayAfterTrackSwitchRef.current = false;
              e.currentTarget.play().catch(() => {});
            }
          }}
          onTimeUpdate={handleTimeUpdate}
        />
      )}

      {missingLocalFile ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#7D5D4E]">
          <span className="inline-flex items-center gap-1.5">
            <Headphones className="w-4 h-4 text-[#D97A87]" />
            File âm thanh trước đó không còn trong bộ nhớ trình duyệt.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-pink px-3 py-1.5 text-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              Chọn lại MP3
            </button>
            {hasSessionTransfer && (
              <button
                type="button"
                data-audio-reassign-btn="true"
                onClick={() => setShowReassignPanel((v) => !v)}
                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border border-amber-300/80 dark:border-amber-400/35 text-xs font-extrabold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Chuyển buổi / Gỡ
              </button>
            )}
            {!hasSessionTransfer && onRemoveAudio && (
              <button
                type="button"
                onClick={onRemoveAudio}
                className="btn-cream px-3 py-1.5 text-xs text-[#B93440]"
              >
                Gỡ khỏi bài này
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Quick Multi-Track Switcher Bar (when a Listening day has multiple matched MP3 files like Section 1, Section 2...) */}
          {tracks.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#EFE0B9]/90">
              <span className="text-[11px] font-black text-[#7D5D4E] mr-1 inline-flex items-center gap-1">
                <Headphones className="w-3.5 h-3.5 text-[#D97A87]" />
                Chuyển nhanh ({tracks.length} file):
              </span>
              {tracks.map((tr, idx) => {
                const isSelected = idx === activeTrackIdx;
                return (
                  <button
                    key={`${tr.audioId || tr.fileName}_${idx}`}
                    type="button"
                    onClick={() => {
                      if (idx === activeTrackIdx) return;
                      autoPlayAfterTrackSwitchRef.current = true;
                      setActiveTrackIdx(idx);
                    }}
                    title={tr.fileName}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition-all active:translate-y-[1px] inline-flex items-center gap-1 ${
                      isSelected
                        ? 'bg-[#5C4033] text-[#FFFDF5] border-[#3E2A20] shadow-sm'
                        : 'bg-white text-[#5C4033] border-[#E5D4C0] hover:bg-[#FADADD]/55 hover:border-[#E08A95]'
                    }`}
                  >
                    {isSelected && <Play className="w-2.5 h-2.5 fill-current" />}
                    <span>{formatTrackPillLabel(tr.fileName, idx)}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            {/* Left: Play/Pause & -5s / +5s */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={loadingBlob || !resolvedSrc}
                onClick={togglePlayPause}
                className="w-11 h-11 rounded-2xl bg-[#FADADD] hover:bg-[#F5C7CE] border-2 border-[#E08A95] shadow-tactile-pink flex items-center justify-center text-[#5C4033] transition-all active:translate-y-[2px] active:shadow-none disabled:opacity-50 shrink-0"
                title={isPlaying ? 'Tạm dừng' : 'Phát bài nghe'}
              >
                {loadingBlob ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-5 h-5 fill-[#5C4033]" />
                ) : (
                  <Play className="w-5 h-5 fill-[#5C4033] ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => seekBy(-5)}
                disabled={!resolvedSrc}
                className="px-2.5 py-2 rounded-xl bg-white hover:bg-[#FFF8E3] border-2 border-[#E5D4C0] text-xs font-black text-[#5C4033] inline-flex items-center gap-1 active:translate-y-[1px]"
                title="Tua lùi 5 giây"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                5s
              </button>
              <button
                type="button"
                onClick={() => seekBy(5)}
                disabled={!resolvedSrc}
                className="px-2.5 py-2 rounded-xl bg-white hover:bg-[#FFF8E3] border-2 border-[#E5D4C0] text-xs font-black text-[#5C4033] inline-flex items-center gap-1 active:translate-y-[1px]"
                title="Tua tới 5 giây"
              >
                5s
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Center: File Title + Timeline with A-B Loop Highlight */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Headphones className="w-3.5 h-3.5 text-[#D97A87] shrink-0" />
                  <span className="text-xs font-extrabold text-[#5C4033] truncate">
                    {activeTrack?.fileName || 'Bài nghe MP3'}
                  </span>
                  {activeTrack?.kind === 'idb' && activeTrack.fileSize > 0 && (
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#D4F5E6] text-[#265C46] shrink-0">
                      <HardDrive className="w-2.5 h-2.5" />
                      {formatFileSize(activeTrack.fileSize)}
                    </span>
                  )}
                </div>
                <span className="text-xs font-mono font-extrabold text-[#7D5D4E] shrink-0">
                  {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
                </span>
              </div>

              <div className="relative flex items-center">
                {/* Visual A-B Loop Highlight Band on Timeline */}
                {loopA !== null && duration > 0 && (
                  <div
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 h-2.5 rounded-full bg-[#FFE28A] border border-[#D9A526] z-0"
                    style={{
                      left: `${loopStartPct}%`,
                      width: `${hasActiveLoop ? Math.max(1.5, loopEndPct - loopStartPct) : 1.5}%`,
                    }}
                  />
                )}
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={Math.min(currentTime, duration || 100)}
                  onChange={handleScrub}
                  disabled={!resolvedSrc || !duration}
                  aria-label="Thanh kéo thời gian bài nghe"
                  className="relative z-10 w-full h-2 rounded-full accent-[#5C4033] bg-[#F2DEC8]/80 cursor-pointer"
                />
              </div>
            </div>

            {/* Right: A-B Loop + Speed (0.75x / 1x / 1.25x) + Đổi file / Xóa Audio */}
            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 shrink-0">
              {/* A-B Segment Loop Button */}
              <div className="inline-flex items-center">
                <button
                  type="button"
                  disabled={!resolvedSrc || !duration}
                  onClick={handleToggleABLoop}
                  className={`px-2.5 py-1.5 rounded-xl border-2 text-[11px] font-extrabold inline-flex items-center gap-1 transition-all active:translate-y-[1px] disabled:opacity-50 ${
                    hasActiveLoop
                      ? 'bg-[#D4F5E6] border-[#5CC49E] text-[#1D5B42]'
                      : isWaitingForB
                        ? 'bg-[#FFF3CC] border-[#D9A526] text-[#8F6500] animate-pulse'
                        : 'bg-white border-[#E5D4C0] text-[#5C4033] hover:bg-[#FFF8E3]'
                  }`}
                  title={
                    hasActiveLoop
                      ? 'Đang tự động lặp đoạn A-B (bấm để tắt)'
                      : isWaitingForB
                        ? 'Bấm để chốt điểm cuối B và bắt đầu lặp đoạn'
                        : 'Bấm lần 1 đặt điểm A, lần 2 đặt điểm B để tự động lặp đoạn khó nghe'
                  }
                >
                  <Repeat className="w-3.5 h-3.5 shrink-0" />
                  {hasActiveLoop
                    ? `Lặp ${formatAudioTime(loopA)}–${formatAudioTime(loopB)}`
                    : isWaitingForB
                      ? `Đặt B (từ ${formatAudioTime(loopA)})`
                      : 'Lặp đoạn (A-B)'}
                </button>
                {(hasActiveLoop || isWaitingForB) && (
                  <button
                    type="button"
                    onClick={clearABLoop}
                    className="ml-1 p-1 rounded-lg bg-white border border-[#E5D4C0] text-[#8C6D5D] hover:text-[#B93440]"
                    title="Hủy lặp đoạn A-B"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Speed Switcher */}
              <div className="inline-flex bg-white p-1 rounded-xl border border-[#E5D4C0]">
                {SPEED_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackRate(spd)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-black transition-all ${
                      playbackRate === spd
                        ? 'bg-[#5C4033] text-[#FFFDF5]'
                        : 'text-[#7D5D4E] hover:bg-[#FFF8E3]'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>

              {/* Swap / Move Session / Detach Audio */}
              <div className="inline-flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingAudio}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#FFF8E3] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#E5D4C0] dark:border-white/15 text-[11px] font-extrabold text-[#5C4033] dark:text-slate-100 inline-flex items-center gap-1"
                  title="Chọn file MP3/M4A/WAV khác"
                >
                  {savingAudio ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Đổi file
                </button>
                {hasSessionTransfer ? (
                  <button
                    type="button"
                    data-audio-reassign-btn="true"
                    aria-expanded={showReassignPanel}
                    onClick={() => setShowReassignPanel((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors ${
                      showReassignPanel
                        ? 'bg-[#5C4033] text-[#FFFDF5] border-[#3E2A20] dark:bg-amber-400 dark:text-slate-950 dark:border-amber-300'
                        : 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 border-amber-300/90 dark:border-amber-400/35 text-amber-900 dark:text-amber-200'
                    }`}
                    title="Chuyển nhanh file nghe này sang buổi học khác trong lộ trình hoặc gỡ khỏi bài hiện tại"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>Chuyển buổi / Gỡ khỏi bài này</span>
                  </button>
                ) : (
                  (onDetachAudio || onRemoveAudio) && (
                    <button
                      type="button"
                      onClick={() => (onDetachAudio ? handleConfirmDetachAudio() : onRemoveAudio?.())}
                      className="px-2.5 py-1.5 rounded-xl bg-[#FFF0F1] hover:bg-[#FFD9DC] dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-[#FFD9DC] dark:border-rose-400/30 text-[11px] font-extrabold text-[#B93440] dark:text-rose-200 inline-flex items-center gap-1"
                      title="Gỡ file Audio khỏi bài học này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Gỡ khỏi bài này
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inline Move / Detach Session Panel (zero viewport clipping on Mobile & Desktop!) */}
      {showReassignPanel && hasSessionTransfer && (
        <div
          data-audio-reassign-panel="true"
          className="mt-3 pt-3 border-t border-[#E8B4BA]/70 dark:border-white/15 rounded-xl bg-white/90 dark:bg-slate-900/90 px-3 py-2.5 text-slate-900 dark:text-slate-100 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5 text-rose-600 dark:text-rose-300 shrink-0" />
              <span>Chuyển nhanh file nghe sang buổi khác (không cần tải lại)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowReassignPanel(false)}
              aria-label="Đóng bảng chuyển buổi"
              className="p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {tracks.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-slate-600 dark:text-slate-300 mr-1">Áp dụng cho:</span>
              <button
                type="button"
                onClick={() => setTransferScope('active')}
                className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                  transferScope === 'active'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                    : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-white/10'
                }`}
              >
                Chỉ file đang chọn ({formatTrackPillLabel(activeTrack?.fileName, activeTrackIdx)})
              </button>
              <button
                type="button"
                onClick={() => setTransferScope('all')}
                className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                  transferScope === 'all'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                    : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-white/10'
                }`}
              >
                Tất cả {tracks.length} file của buổi này
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              data-audio-target-session="true"
              value={targetSessionIdx}
              onChange={(e) => setTargetSessionIdx(e.target.value)}
              aria-label="Chọn buổi học đích"
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-400/40"
            >
              {otherSessions.map((s) => (
                <option key={s.sessionIndex} value={String(s.sessionIndex)}>
                  {`Ngày ${s.sessionIndex}${s.isListening ? ' · 🎧' : ''} — ${s.unitTitle} (Tr. ${s.startPage}–${s.endPage})${s.audioCount > 0 ? ` [${s.audioCount} file]` : ''}`}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-audio-confirm-move="true"
                disabled={movingAudio || !targetSessionIdx}
                onClick={handleConfirmMoveAudio}
                className="flex-1 sm:flex-initial min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                {movingAudio ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                )}
                <span>Chuyển sang buổi này</span>
              </button>
              <button
                type="button"
                data-audio-confirm-detach="true"
                disabled={movingAudio}
                onClick={handleConfirmDetachAudio}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-300/80 dark:border-rose-400/35 text-rose-700 dark:text-rose-200 text-xs font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-50 transition-colors"
                title="Chỉ gỡ liên kết khỏi bài học này, giữ nguyên file gốc trong bộ nhớ máy"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>Gỡ khỏi bài này</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
