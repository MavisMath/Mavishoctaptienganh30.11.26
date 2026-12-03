import React, { useState, useRef, useEffect } from 'react';
import { Send, X, Sparkles, KeyRound, Loader2, Trash2, GripHorizontal } from 'lucide-react';
import PinkButterflyIcon from './PinkButterflyIcon';
import { useLanguage } from '../context/LanguageContext';
import { askMavisAssistant } from '../services/geminiService';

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

  // Draggable position (bottom-right offset) — reliable tap on Mobile (tolerates natural thumb wobble up to 16px)
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const dragRef = useRef({
    dragging: false,
    moved: false,
    pointerId: null,
    pointerType: 'mouse',
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    lastDragEndMs: 0,
  });

  const messagesEndRef = useRef(null);
  const activeWorksheet = activeDocument?.worksheet || null;
  const gradedResult = activeDocument?.gradedResult || null;

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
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
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Ignore taps targeting the corner ✕ hide button
    if (e.target?.closest?.('[data-assistant-hide="true"]')) return;
    dragRef.current = {
      dragging: true,
      moved: false,
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      lastDragEndMs: dragRef.current.lastDragEndMs,
    };
    // Only capture pointer on mouse/pen; on touch let browser fire reliable native click unless user intentionally drags > 16px!
    if (e.pointerType !== 'touch') {
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore capture error
      }
    }
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.dragging) return;
    if (dragRef.current.pointerId !== null && e.pointerId !== dragRef.current.pointerId) return;

    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    // Touch fingers naturally wobble 6-14px on tap; require intentional drag (> 16px touch, > 7px mouse) before moving!
    const dragThreshold = dragRef.current.pointerType === 'touch' ? 16 : 7;
    if (!dragRef.current.moved) {
      if (Math.hypot(dx, dy) <= dragThreshold) return;
      dragRef.current.moved = true;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    }

    const minX = -(window.innerWidth - 76);
    const maxX = 8;
    const minY = -(window.innerHeight - 170);
    const maxY = 8;

    const nextX = Math.min(maxX, Math.max(minX, dragRef.current.origX + dx));
    const nextY = Math.min(maxY, Math.max(minY, dragRef.current.origY + dy));
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e) => {
    if (!dragRef.current.dragging) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.dragging = false;
    dragRef.current.pointerId = null;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (wasMoved) {
      dragRef.current.lastDragEndMs = Date.now();
    }
  };

  const handlePointerCancel = () => {
    dragRef.current.dragging = false;
    dragRef.current.moved = false;
    dragRef.current.pointerId = null;
  };

  const handleTriggerClick = (e) => {
    if (e.target?.closest?.('[data-assistant-hide="true"]')) return;
    // Suppress click only right after a genuine drag gesture ended
    if (Date.now() - dragRef.current.lastDragEndMs < 240) return;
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

  if (isHidden && !isOpen) return null;

  return (
    <>
      {/* Minimalist Frosted-Glass Chat Drawer */}
      {isOpen && (
        <div
          data-assistant-drawer="true"
          className={`fixed right-3 sm:right-4 lg:right-5 z-[60] w-[calc(100vw-24px)] max-w-[390px] h-[min(510px,calc(100dvh-195px))] rounded-[22px] card-pastel flex flex-col overflow-hidden animate-pop-in transition-[bottom] duration-200 ${
            avoidMiniPlayer
              ? 'bottom-[calc(146px+env(safe-area-inset-bottom,0px))] lg:bottom-[88px]'
              : 'bottom-[calc(76px+env(safe-area-inset-bottom,0px))] lg:bottom-24'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3.5 glass-inset rounded-none flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#fff1f7] to-[#fce7f3] border border-[#f9a8d4]/60 flex items-center justify-center shrink-0">
                <PinkButterflyIcon size={28} />
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm text-[#5C4033] leading-tight flex items-center gap-1.5">
                  Trợ lý Mavis AI
                  <Sparkles className="w-3.5 h-3.5 text-[#E07A8B]" strokeWidth={1.75} />
                </h3>
                <p className="text-[11px] font-semibold text-[#7D5D4E] truncate">
                  {activeWorksheet
                    ? `Đang xem: ${activeWorksheet.title}`
                    : 'Sẵn sàng giải đáp mọi thắc mắc'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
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
                className="p-1.5 rounded-xl hover:bg-black/[0.05] text-[#7D5D4E] transition-colors"
                title="Làm mới cuộc trò chuyện"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-black/[0.05] text-[#5C4033] transition-colors"
                title="Thu gọn"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#5C4033] text-[#FFFDF5] rounded-br-md font-semibold'
                      : 'glass-inset text-[#5C4033] rounded-bl-md'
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
                <div className="glass-inset rounded-2xl rounded-bl-md px-3.5 py-2.5 text-xs font-bold text-[#8C6D5D] inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E07A8B]" strokeWidth={1.75} />
                  Trợ lý Mavis AI đang suy nghĩ...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 pt-2 pb-1.5 flex gap-1.5 overflow-x-auto">
            {quickPrompts.map((prompt, i) => (
              <button
                key={i}
                type="button"
                disabled={isSending}
                onClick={() => sendMessage(prompt)}
                className="shrink-0 text-[11px] font-bold px-2.5 py-1.5 rounded-full glass-inset hover:bg-black/[0.06] text-[#5C4033] transition-colors max-w-[230px] truncate"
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
            className="p-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi Trợ lý Mavis AI bất kỳ câu nào trong bài..."
              className="flex-1 px-3.5 py-2.5 rounded-2xl border border-black/[0.08] bg-white/80 text-xs sm:text-sm text-[#5C4033] placeholder-[#B09788] focus:outline-none focus:ring-2 focus:ring-[#E07A8B]/30"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="btn-cocoa p-2.5 rounded-2xl shrink-0"
              aria-label="Gửi tin nhắn"
            >
              <Send className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </form>
        </div>
      )}

      {/* Draggable Anime Pink Butterfly Floating Assistant (visible on Mobile, Tablet & Desktop; auto-lifts above Mini Player) */}
      {!isHidden && (
        <div
          data-floating-assistant="true"
          data-avoiding-mini-player={avoidMiniPlayer ? 'true' : 'false'}
          style={{
            transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
          }}
          className={`fixed right-3 lg:right-5 z-[60] flex items-end gap-2 select-none transition-[bottom] duration-200 ${
            avoidMiniPlayer
              ? 'bottom-[calc(146px+env(safe-area-inset-bottom,0px))] lg:bottom-[88px]'
              : 'bottom-[calc(76px+env(safe-area-inset-bottom,0px))] lg:bottom-5'
          }`}
        >
          <div className="relative">
            <button
              type="button"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onClick={handleTriggerClick}
              data-assistant-trigger="true"
              data-motion-enabled={motionEnabled ? 'true' : 'false'}
              aria-label="Trợ lý Mavis AI"
              aria-expanded={isOpen}
              className="butterfly-assistant-trigger group relative w-12 h-12 rounded-2xl card-pastel hover:scale-105 active:scale-95 transition-all cursor-pointer md:cursor-grab md:active:cursor-grabbing flex items-center justify-center text-[#4a2033] touch-manipulation"
            >
              {/* Hover-only frosted tooltip (Desktop/Tablet) */}
              {!isOpen && (
                <span
                  role="tooltip"
                  className="pointer-events-none select-none hidden sm:block absolute right-full top-1/2 -translate-y-1/2 mr-2.5 whitespace-nowrap px-3 py-1.5 rounded-xl bg-slate-900/92 text-white border border-white/15 shadow-lg text-[11px] font-bold opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150"
                >
                  {gradedResult && gradedResult.percent >= 80
                    ? 'Hỏi Trợ lý Mavis AI phân tích thêm ✨'
                    : activeWorksheet
                      ? 'Hỏi Trợ lý Mavis AI về bài này'
                      : 'Hỏi Trợ lý Mavis AI ✨'}
                </span>
              )}

              <PinkButterflyIcon size={36} className="pointer-events-none drop-shadow-[0_2px_4px_rgba(244,114,182,0.35)]" />

              {/* Subtle Drag Indicator (Desktop hover) */}
              <span className="hidden md:flex absolute -top-1 -left-1 w-4 h-4 rounded-full bg-white/95 border border-black/10 items-center justify-center text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <GripHorizontal className="w-2.5 h-2.5" strokeWidth={1.75} />
              </span>

              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white/90 pointer-events-none" />
            </button>

            {/* Corner ✕ Hide Button (sibling outside trigger button — zero nested-button conflict or accidental thumb swallow) */}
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
                className="absolute -top-2 -right-2 z-10 w-5 h-5 rounded-full bg-white/95 border border-[#f472b6]/45 text-[#4a2033] hover:bg-[#fce7f3] hover:text-[#be185d] shadow-sm flex items-center justify-center transition-all active:scale-90"
              >
                <X className="w-3 h-3" strokeWidth={2.25} />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
