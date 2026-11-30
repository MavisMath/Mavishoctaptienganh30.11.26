import React, { useState, useRef, useEffect } from 'react';
import { Send, X, Sparkles, KeyRound, Loader2, Trash2, GripHorizontal } from 'lucide-react';
import MavisMascot from './MavisMascot';
import { askMavisAssistant } from '../services/geminiService';

export default function FloatingAssistant({
  apiKey,
  isAiReady,
  model,
  activeDocument,
  onOpenApiKeyModal,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [showBubble, setShowBubble] = useState(true);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'model',
      text: 'Chào bạn! Mình là Trợ lý Mavis ⭐ Bạn đang thắc mắc câu nào hay muốn giải thích lại ngữ pháp bằng ví dụ đời thường thì cứ hỏi mình nhé!',
    },
  ]);

  // Draggable position (bottom-right offset)
  const [pos, setPos] = useState({ x: 0, y: 0 }); // offset relative to bottom-right anchor
  const dragRef = useRef({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const messagesEndRef = useRef(null);
  const activeWorksheet = activeDocument?.worksheet || null;
  const gradedResult = activeDocument?.gradedResult || null;

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  // Determine mascot mood based on active progress
  const mood = isSending
    ? 'thinking'
    : gradedResult && gradedResult.percent >= 80
      ? 'celebrate'
      : 'happy';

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
        'MavisStudy có những tính năng học tập nào thú vị?',
        'Cho mình mẹo học tiếng Anh không bị quên từ vựng',
        'Cách học ngữ pháp nhanh qua bài tập điền từ',
      ];

  const handlePointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      dragRef.current.moved = true;
    }

    const minX = -(window.innerWidth - 110);
    const maxX = 12;
    const minY = -(window.innerHeight - 130);
    const maxY = 12;

    const nextX = Math.min(maxX, Math.max(minX, dragRef.current.origX + dx));
    const nextY = Math.min(maxY, Math.max(minY, dragRef.current.origY + dy));
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = () => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.dragging = false;
    if (!wasMoved) {
      setIsOpen((v) => !v);
      setShowBubble(false);
    }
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
          text: `Ối, Mavis gặp chút trục trặc: ${err.message}`,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      {/* Chat Drawer */}
      {isOpen && (
        <div className="fixed bottom-24 right-4 sm:right-6 z-50 w-[92vw] max-w-[390px] h-[520px] max-h-[76vh] rounded-3xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float flex flex-col overflow-hidden animate-pop-in">
          {/* Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-[#FADADD] via-[#FCE8EA] to-[#FFF3CC] border-b-2 border-[#EFE2D2] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <MavisMascot size={38} mood={mood} className="shrink-0" />
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm text-[#5C4033] leading-tight flex items-center gap-1">
                  Trợ lý Mavis
                  <Sparkles className="w-3.5 h-3.5 text-[#D97A87]" />
                </h3>
                <p className="text-[11px] font-bold text-[#7D5D4E] truncate">
                  {activeWorksheet
                    ? `Đang xem: ${activeWorksheet.title}`
                    : 'Sẵn sàng giải đáp mọi thắc mắc!'}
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
                      text: 'Mình đã làm mới khung chat rồi! Bạn cần Mavis hỗ trợ câu nào tiếp theo nè? ⭐',
                    },
                  ])
                }
                className="p-1.5 rounded-xl hover:bg-white/60 text-[#7D5D4E]"
                title="Làm mới cuộc trò chuyện"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-white/60 text-[#5C4033]"
                title="Thu gọn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FFFDF5]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#5C4033] text-[#FFFDF5] rounded-br-md font-semibold'
                      : 'bg-white border-2 border-[#EFE2D2] text-[#5C4033] rounded-bl-md shadow-sm'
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
                        <KeyRound className="w-3.5 h-3.5" />
                        Nhập Gemini API Key
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex justify-start">
                <div className="bg-white border-2 border-[#EFE2D2] rounded-2xl rounded-bl-md px-3.5 py-2.5 text-xs font-bold text-[#8C6D5D] inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D97A87]" />
                  Mavis đang suy nghĩ...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 pt-2 pb-1.5 bg-[#FFF8E3]/70 border-t border-[#EFE2D2] flex gap-1.5 overflow-x-auto">
            {quickPrompts.map((prompt, i) => (
              <button
                key={i}
                type="button"
                disabled={isSending}
                onClick={() => sendMessage(prompt)}
                className="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white hover:bg-[#FADADD]/50 text-[#5C4033] border border-[#E5D4C0] transition-colors max-w-[230px] truncate"
                title={prompt}
              >
                ✨ {prompt}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 bg-white border-t border-[#EFE2D2] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi Mavis bất kỳ câu nào trong bài..."
              className="flex-1 px-3.5 py-2.5 rounded-2xl border-2 border-[#EFE2D2] bg-[#FFFDF5] text-xs sm:text-sm text-[#5C4033] placeholder-[#B09788] focus:outline-none focus:border-[#E8B4BA]"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              className="btn-pink p-2.5 rounded-2xl shrink-0"
              aria-label="Gửi tin nhắn"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Draggable Floating Mascot Button */}
      <div
        style={{
          transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        }}
        className="fixed bottom-5 right-5 z-50 flex items-end gap-2 touch-none select-none"
      >
        {/* Contextual speech bubble */}
        {!isOpen && showBubble && (
          <div className="hidden sm:flex items-center gap-2 bg-white border-2 border-[#E8B4BA] rounded-2xl rounded-br-sm px-3.5 py-2 shadow-soft max-w-[210px] animate-pop-in">
            <span className="text-xs font-extrabold text-[#5C4033] leading-snug">
              {gradedResult && gradedResult.percent >= 80
                ? 'Đỉnh quá bạn ơi! Cần Mavis phân tích thêm không? ✨'
                : activeWorksheet
                  ? 'Bí câu nào cứ nhấn vào Mavis để hỏi nha! 💡'
                  : 'Chào bạn! Mavis luôn ở đây hỗ trợ học tập ⭐'}
            </span>
            <button
              type="button"
              onClick={() => setShowBubble(false)}
              className="text-[#9B7B6B] hover:text-[#5C4033] shrink-0"
              aria-label="Ẩn lời nhắc"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsOpen((v) => !v);
            }
          }}
          title="Nhấn để chat với Trợ lý Mavis (có thể kéo di chuyển tự do)"
          className="group relative w-16 h-16 rounded-full bg-gradient-to-br from-[#FFF8E3] to-[#FADADD] border-2 border-[#5C4033] shadow-float hover:scale-105 active:scale-95 transition-transform cursor-grab active:cursor-grabbing flex items-center justify-center"
        >
          <MavisMascot size={54} mood={mood} />
          <span className="absolute -top-1 -left-1 w-5 h-5 rounded-full bg-white border border-[#E5D4C0] flex items-center justify-center text-[#9B7B6B] opacity-0 group-hover:opacity-100 transition-opacity">
            <GripHorizontal className="w-3 h-3" />
          </span>
          <span className="absolute -bottom-1 right-0 w-3.5 h-3.5 rounded-full bg-[#5CC49E] border-2 border-white" />
        </div>
      </div>
    </>
  );
}
