import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Send,
  X,
  Sparkles,
  KeyRound,
  Loader2,
  Trash2,
  GripHorizontal,
  EyeOff,
} from 'lucide-react';
import PinkButterflyIcon from './PinkButterflyIcon';
import { useLanguage } from '../context/LanguageContext';
import { askMavisAssistant } from '../services/geminiService';

const DRAG_THRESHOLD_PX = 6;
const POSITION_STORAGE_KEY = 'thamie_assistant_pos_v1';
const SAFE_EDGE_X = 8;
const SAFE_TOP_NAV = 64;
const SAFE_BOTTOM_MOBILE = 88;
const SAFE_BOTTOM_DESKTOP = 12;

function readSavedPos() {
  try {
    const raw = window.localStorage.getItem(POSITION_STORAGE_KEY);
    if (!raw) return { x: 0, y: 0 };
    const parsed = JSON.parse(raw);
    if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      return { x: parsed.x, y: parsed.y };
    }
  } catch {
    // ignore storage errors
  }
  return { x: 0, y: 0 };
}

function savePos(pos) {
  try {
    window.localStorage.setItem(
      POSITION_STORAGE_KEY,
      JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) })
    );
  } catch {
    // ignore storage errors
  }
}

function clampOffsetToViewport(candidateX, candidateY, baseLeft, baseTop, width, height) {
  const vw = window.innerWidth || 390;
  const vh = window.innerHeight || 844;
  const isMobile = vw < 768;

  const minLeft = SAFE_EDGE_X;
  const maxLeft = Math.max(minLeft, vw - width - SAFE_EDGE_X);
  const minTop = SAFE_TOP_NAV;
  const bottomClearance = isMobile ? SAFE_BOTTOM_MOBILE : SAFE_BOTTOM_DESKTOP;
  const maxTop = Math.max(minTop, vh - height - bottomClearance);

  const clampedLeft = Math.min(maxLeft, Math.max(minLeft, baseLeft + candidateX));
  const clampedTop = Math.min(maxTop, Math.max(minTop, baseTop + candidateY));

  return {
    x: Math.round(clampedLeft - baseLeft),
    y: Math.round(clampedTop - baseTop),
  };
}

export default function FloatingAssistant({
  apiKey,
  model,
  activeDocument,
  onOpenApiKeyModal,
  externalOpenTrigger = 0,
  isHidden = false,
  onHideAssistant,
  avoidMiniPlayer = false,
  motionEnabled = true,
}) {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (externalOpenTrigger > 0) {
      setIsOpen(true);
    }
  }, [externalOpenTrigger]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'model',
      text: 'Chào bạn! Mình là Trợ lý Mavis AI ✨ Bạn đang thắc mắc câu nào hay muốn giải thích lại ngữ pháp bằng ví dụ đời thường thì cứ hỏi mình nhé!',
    },
  ]);

  // Draggable offset relative to CSS bottom-right anchor, clamped to safe viewport bounds
  const [pos, setPos] = useState(() => (typeof window !== 'undefined' ? readSavedPos() : { x: 0, y: 0 }));
  const [isDragging, setIsDragging] = useState(false);
  const posRef = useRef(pos);
  posRef.current = pos;

  const wrapperRef = useRef(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    baseLeft: 0,
    baseTop: 0,
    width: 40,
    height: 40,
    latestPos: { x: 0, y: 0 },
    lastPointerUpMs: 0,
  });

  const messagesEndRef = useRef(null);
  const activeWorksheet = activeDocument?.worksheet || null;
  const gradedResult = activeDocument?.gradedResult || null;

  const reclampCurrentPosition = useCallback(() => {
    const el = wrapperRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const cur = posRef.current;
    const baseLeft = rect.left - cur.x;
    const baseTop = rect.top - cur.y;
    const clamped = clampOffsetToViewport(cur.x, cur.y, baseLeft, baseTop, rect.width, rect.height);
    if (clamped.x !== cur.x || clamped.y !== cur.y) {
      setPos(clamped);
      savePos(clamped);
    }
  }, []);

  useEffect(() => {
    if (isHidden) return undefined;
    const rafId = window.requestAnimationFrame(reclampCurrentPosition);
    window.addEventListener('resize', reclampCurrentPosition);
    window.addEventListener('orientationchange', reclampCurrentPosition);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', reclampCurrentPosition);
      window.removeEventListener('orientationchange', reclampCurrentPosition);
    };
  }, [isHidden, avoidMiniPlayer, reclampCurrentPosition]);

  useEffect(() => {
    if (!isOpen) return undefined;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [messages, isOpen]);

  const quickPrompts = activeWorksheet
    ? gradedResult
      ? [
          'Giải thích lại các câu mình làm sai bằng ví dụ đời thường giúp mình',
          'Tóm tắt những điểm ngữ pháp/kiến thức quan trọng nhất trong bài này',
          'Mẹo ghi nhớ nhanh để lần sau không nhầm các câu này nữa',
        ]
      : [
          'Gợi ý cách làm bài này thật chắc mà chưa lộ đáp án ngay nhé',
          'Tóm tắt nhanh các quy tắc cần dùng trong bài tập này',
          'Giải thích lại câu 1 bằng ví dụ đời thường giúp mình',
        ]
    : [
        'Thamie Study có những tính năng học tập nào thú vị?',
        'Cho mình mẹo học tiếng Anh không bị quên từ vựng',
        'Cách học ngữ pháp nhanh qua bài tập điền từ',
      ];

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Ignore taps targeting the desktop corner ✕ hide button
    if (e.target?.closest?.('[data-assistant-hide="true"]')) return;

    const el = wrapperRef.current || e.currentTarget;
    const rect = el.getBoundingClientRect();
    const cur = posRef.current;

    dragRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: cur.x,
      origY: cur.y,
      baseLeft: rect.left - cur.x,
      baseTop: rect.top - cur.y,
      width: rect.width || 40,
      height: rect.height || 40,
      latestPos: { x: cur.x, y: cur.y },
      lastPointerUpMs: dragRef.current.lastPointerUpMs,
    };

    // Unified Pointer Capture for mouse, touch & pen so dragging tracks smoothly without losing pointer
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if browser disallows capture for synthetic events
    }
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d.active) return;
    if (d.pointerId !== null && e.pointerId !== d.pointerId) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const dist = Math.hypot(dx, dy);

    if (!d.moved) {
      if (dist < DRAG_THRESHOLD_PX) return;
      d.moved = true;
      setIsDragging(true);
    }

    const nextPos = clampOffsetToViewport(
      d.origX + dx,
      d.origY + dy,
      d.baseLeft,
      d.baseTop,
      d.width,
      d.height
    );
    d.latestPos = nextPos;
    setPos(nextPos);
  };

  const handlePointerUp = (e) => {
    const d = dragRef.current;
    if (!d.active) return;
    if (d.pointerId !== null && e.pointerId !== d.pointerId) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const dist = Math.hypot(dx, dy);
    const wasMoved = d.moved || dist >= DRAG_THRESHOLD_PX;

    d.active = false;
    d.pointerId = null;
    d.lastPointerUpMs = Date.now();
    setIsDragging(false);

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (!wasMoved) {
      // < 6px movement -> directly toggle chat drawer without waiting for iOS Safari's fragile click event
      setIsOpen((v) => !v);
      return;
    }

    // >= 6px movement -> clamp & persist final dragged position
    const finalPos = clampOffsetToViewport(
      d.origX + dx,
      d.origY + dy,
      d.baseLeft,
      d.baseTop,
      d.width,
      d.height
    );
    d.latestPos = finalPos;
    setPos(finalPos);
    savePos(finalPos);
  };

  const handlePointerCancel = (e) => {
    const d = dragRef.current;
    if (!d.active) return;
    const wasMoved = d.moved;
    const latest = d.latestPos;
    d.active = false;
    d.moved = false;
    d.pointerId = null;
    setIsDragging(false);

    try {
      if (e?.currentTarget?.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (wasMoved) {
      savePos(latest);
    }
  };

  const handleTriggerClick = (e) => {
    if (e.target?.closest?.('[data-assistant-hide="true"]')) return;
    // Pointer interactions (touch/mouse/pen) are handled directly inside onPointerUp above;
    // keep onClick exclusively for keyboard activation (Enter/Space) and accessibility tools.
    if (Date.now() - dragRef.current.lastPointerUpMs < 400) return;
    setIsOpen((v) => !v);
  };

  const sendMessage = async (textToSend) => {
    const cleaned = (textToSend ?? input).trim();
    if (!cleaned || isSending) return;

    const userMsg = { id: `u_${Date.now()}`, role: 'user', text: cleaned };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');

    setIsSending(true);
    try {
      const reply = await askMavisAssistant({
        apiKey,
        model,
        message: cleaned,
        history: nextHistory.filter((m) => m.id !== 'welcome' && !m.needsKey),
        activeWorksheet,
        userAnswers: activeDocument?.userAnswers || {},
        gradedResult,
      });

      setMessages((prev) => [
        ...prev,
        { id: `m_${Date.now()}`, role: 'model', text: reply },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'model',
          text: `Ối, Trợ lý Mavis AI gặp chút trục trặc: ${err.message}`,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  if ((isHidden && !isOpen) || typeof document === 'undefined') return null;

  const assistantPortal = (
    <div data-floating-assistant-portal="true" data-no-vocab-highlight="true">
      {/* Draggable Anime Pink Butterfly Trigger (createPortal on document.body, z-[9995], touch-none select-none) */}
      {!isHidden && (
        <div
          ref={wrapperRef}
          data-floating-assistant="true"
          data-dragging={isDragging ? 'true' : 'false'}
          data-avoiding-mini-player={avoidMiniPlayer ? 'true' : 'false'}
          style={{
            transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
            touchAction: 'none',
          }}
          className={`fixed right-3 lg:right-5 z-[9995] flex items-end gap-2 touch-none select-none ${
            isDragging ? '' : 'transition-[bottom] duration-200'
          } ${
            avoidMiniPlayer
              ? 'bottom-[calc(10rem+env(safe-area-inset-bottom,0px))] lg:bottom-[88px]'
              : 'bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:bottom-5'
          }`}
        >
          <div className="relative touch-none select-none">
            <button
              type="button"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onClick={handleTriggerClick}
              onDragStart={(e) => e.preventDefault()}
              data-assistant-trigger="true"
              data-motion-enabled={motionEnabled ? 'true' : 'false'}
              aria-label="Trợ lý Mavis AI"
              aria-expanded={isOpen}
              style={{ touchAction: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
              className={`butterfly-assistant-trigger group relative w-11 h-11 rounded-[15px] sm:w-12 sm:h-12 sm:rounded-2xl card-pastel touch-none select-none flex items-center justify-center text-[#4a2033] ${
                isDragging
                  ? 'scale-105 shadow-xl cursor-grabbing'
                  : 'hover:scale-105 active:scale-95 transition-transform cursor-grab'
              }`}
            >
              {/* Hover-only frosted tooltip (Desktop/Tablet) */}
              {!isOpen && !isDragging && (
                <span
                  role="tooltip"
                  className="pointer-events-none select-none hidden md:block absolute right-full top-1/2 -translate-y-1/2 mr-2.5 whitespace-nowrap px-3 py-1.5 rounded-xl bg-slate-900/92 text-white border border-white/15 shadow-lg text-[11px] font-bold opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150"
                >
                  {gradedResult && gradedResult.percent >= 80
                    ? 'Hỏi Trợ lý Mavis AI phân tích thêm ✨'
                    : activeWorksheet
                      ? 'Hỏi Trợ lý Mavis AI về bài này'
                      : 'Hỏi Trợ lý Mavis AI ✨'}
                </span>
              )}

              <PinkButterflyIcon
                size={36}
                className="w-7 h-7 sm:w-9 sm:h-9 pointer-events-none drop-shadow-[0_2px_4px_rgba(244,114,182,0.35)]"
              />

              {/* Subtle Drag Indicator (Desktop hover) */}
              <span className="hidden md:flex absolute -top-1 -left-1 w-4 h-4 rounded-full bg-white/95 border border-black/10 items-center justify-center text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <GripHorizontal className="w-2.5 h-2.5" strokeWidth={1.75} />
              </span>

              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white/90 pointer-events-none" />
            </button>

            {/* Desktop-only corner ✕ hide button (removed on mobile < 768px to prevent accidental thumb-hiding; mobile uses the clear "Ẩn trợ lý" button in the chat header) */}
            {onHideAssistant && (
              <button
                type="button"
                data-assistant-hide="true"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  onHideAssistant();
                }}
                aria-label={t('nav.hideAssistantHint')}
                title={t('nav.hideAssistantHint')}
                className="hidden md:flex absolute -top-2 -right-2 z-10 w-5 h-5 rounded-full bg-white/95 border border-[#f472b6]/45 text-[#4a2033] hover:bg-[#fce7f3] hover:text-[#be185d] shadow-sm items-center justify-center transition-all active:scale-90"
              >
                <X className="w-3 h-3" strokeWidth={2.25} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Subtle tap-outside backdrop on mobile when chat drawer is open */}
      {isOpen && (
        <div
          data-assistant-backdrop="true"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
          className="md:hidden fixed inset-0 z-[9994] bg-slate-950/35"
        />
      )}

      {/* Frosted-Glass Chat Drawer (rendered AFTER trigger at z-[9995] so it cleanly sits on top when open; centered bottom panel on mobile < 768px) */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Trợ lý Mavis AI"
          data-assistant-drawer="true"
          className={`fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] max-h-[70dvh] h-[min(520px,70dvh)] rounded-3xl z-[9995] bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 border border-slate-200/90 dark:border-white/15 shadow-[0_18px_50px_rgba(15,23,42,0.3)] backdrop-blur-md flex flex-col overflow-hidden animate-pop-in md:inset-x-auto md:right-5 md:w-[390px] md:max-h-none md:h-[min(520px,calc(100dvh-140px))] md:rounded-[22px] ${
            avoidMiniPlayer ? 'md:bottom-[88px]' : 'md:bottom-24'
          }`}
        >
          {/* Header */}
          <div className="px-3 sm:px-4 py-3 bg-slate-50/95 dark:bg-slate-800/85 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-rose-50 to-pink-100 dark:from-rose-500/20 dark:to-pink-500/20 border border-pink-300/70 dark:border-pink-400/35 flex items-center justify-center shrink-0">
                <PinkButterflyIcon size={26} className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-extrabold text-[13px] sm:text-sm text-slate-900 dark:text-white leading-tight flex items-center gap-1 truncate">
                  <span className="truncate">Mavis AI</span>
                  <Sparkles className="w-3.5 h-3.5 text-rose-500 dark:text-rose-300 shrink-0" strokeWidth={2} />
                </h3>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {activeWorksheet
                    ? `Đang xem: ${activeWorksheet.title}`
                    : 'Trợ lý học tập'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {onHideAssistant && (
                <button
                  type="button"
                  data-assistant-hide-header="true"
                  onClick={() => {
                    setIsOpen(false);
                    onHideAssistant();
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200/80 dark:border-rose-400/30 text-rose-700 dark:text-rose-200 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                  title="Ẩn nút bướm trợ lý (bật lại trong Cài đặt)"
                >
                  <EyeOff className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span>Ẩn trợ lý</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setMessages([
                    {
                      id: 'welcome',
                      role: 'model',
                      text: 'Mình đã làm mới khung chat rồi! Bạn cần Trợ lý Mavis AI hỗ trợ câu nào tiếp theo nhé? ✨',
                    },
                  ])
                }
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
                title="Làm mới cuộc trò chuyện"
                aria-label="Làm mới cuộc trò chuyện"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.85} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100 flex items-center justify-center transition-colors"
                title="Thu gọn"
                aria-label="Thu gọn"
              >
                <X className="w-4 h-4" strokeWidth={2.1} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 overscroll-contain">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#5C4033] dark:bg-rose-700 text-white rounded-br-md font-semibold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/70 dark:border-white/10 rounded-bl-md'
                  }`}
                >
                  {msg.text}
                  {msg.needsKey && (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onOpenApiKeyModal?.();
                        }}
                        className="btn-butter px-3 py-1.5 text-xs"
                      >
                        <KeyRound className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Nhập Gemini API Key
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex justify-start">
                <div className="bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 rounded-2xl rounded-bl-md px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500 dark:text-rose-300" strokeWidth={2} />
                  Trợ lý Mavis AI đang suy nghĩ...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 pt-2 pb-1.5 flex gap-1.5 overflow-x-auto border-t border-slate-200/60 dark:border-white/10 shrink-0">
            {quickPrompts.map((prompt, i) => (
              <button
                key={i}
                type="button"
                disabled={isSending}
                onClick={() => sendMessage(prompt)}
                className="shrink-0 text-[11px] font-bold px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-white/10 transition-colors max-w-[230px] truncate"
                title={prompt}
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 pt-1.5 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi Trợ lý Mavis AI bất kỳ câu nào trong bài..."
              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-2xl border border-slate-300/90 dark:border-white/15 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-400/40"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="w-10 h-10 rounded-2xl shrink-0 bg-[#5C4033] hover:bg-[#4A3227] dark:bg-rose-600 dark:hover:bg-rose-500 disabled:opacity-45 text-white flex items-center justify-center transition-colors"
              aria-label="Gửi tin nhắn"
            >
              <Send className="w-4 h-4" strokeWidth={2} />
            </button>
          </form>
        </div>
      )}
    </div>
  );

  return createPortal(assistantPortal, document.body);
}
