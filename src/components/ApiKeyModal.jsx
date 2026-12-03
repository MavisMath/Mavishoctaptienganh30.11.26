import React, { useState, useEffect } from 'react';
import {
  SlidersHorizontal,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
  ShieldCheck,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { testGeminiConnection } from '../services/geminiService';

const MODEL_OPTIONS = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Mặc định — Siêu tốc 1–2 giây & ổn định)',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite (Ổn định cao)',
  },
  {
    id: 'gemini-3-flash-preview',
    label: 'Gemini 3 Flash (Đa phương thức nâng cao)',
  },
  {
    id: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro (Suy luận sâu cho đề toán/đọc hiểu khó)',
  },
];

export default function ApiKeyModal({
  isOpen,
  initialApiKey,
  initialModel,
  serverKeyConfigured = false,
  onSave,
  onClose,
}) {
  const [apiKeyInput, setApiKeyInput] = useState(initialApiKey || '');
  const [modelInput, setModelInput] = useState(initialModel || 'gemini-3.5-flash-lite');
  const [showKey, setShowKey] = useState(false);
  const [showAdvancedKey, setShowAdvancedKey] = useState(Boolean(initialApiKey));
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setApiKeyInput(initialApiKey || '');
      setModelInput(initialModel || 'gemini-3.5-flash-lite');
      setShowAdvancedKey(Boolean(initialApiKey));
      setTestResult(null);
    }
  }, [isOpen, initialApiKey, initialModel]);

  if (!isOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testGeminiConnection(apiKeyInput.trim(), modelInput);
    setTestResult(res);
    setTesting(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave?.(apiKeyInput.trim(), modelInput);
    onClose?.();
  };

  return (
    <div
      data-api-key-modal="true"
      className="fixed inset-0 z-[10010] bg-[#5C4033]/40 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl bg-[#FFFDF5] border-2 border-[#E8B4BA] shadow-float overflow-hidden animate-pop-in"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#FFF3CC] via-[#FFFDF5] to-[#FADADD] border-b border-[#EFE2D2] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-white border border-[#E8B4BA] flex items-center justify-center">
              <SlidersHorizontal className="w-5 h-5 text-[#5C4033]" />
            </div>
            <div>
              <h3 className="font-display font-bold text-lg text-[#5C4033]">
                Cài đặt Trợ lý Mavis AI
              </h3>
              <p className="text-xs text-[#7D5D4E]">
                Hệ thống AI chạy sẵn phía máy chủ — không cần nhập API Key
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/70 text-[#7D5D4E]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3.5 rounded-2xl border-2 bg-[#EEFAF5] border-[#A8E6CF] text-[#265C46] text-xs flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold text-sm">
                {serverKeyConfigured
                  ? 'Kết nối AI hệ thống đang hoạt động bảo mật!'
                  : 'Kết nối qua máy chủ bảo mật (/api/gemini)'}
              </div>
              <p className="mt-0.5 leading-relaxed">
                Người dùng sử dụng toàn bộ tính năng học tập ngay lập tức mà không cần tự thiết lập API Key.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-extrabold text-[#5C4033] mb-1.5">
              Chọn Model Gemini ưu tiên
            </label>
            <select
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-[#E5D4C0] bg-white text-sm font-bold text-[#5C4033] focus:outline-none focus:border-[#E8B4BA]"
            >
              {MODEL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#8C6D5D] mt-1">
              Trợ lý Mavis AI tự động chuyển sang model dự phòng nếu model chính đang cao tải.
            </p>
          </div>

          {/* Optional Advanced Fallback Key (collapsed by default) */}
          <div className="rounded-2xl border border-[#EFE2D2] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedKey((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-extrabold text-[#7D5D4E] hover:bg-[#FFFDF5]"
            >
              <span>Tùy chọn nâng cao: Dùng API Key dự phòng cá nhân (không bắt buộc)</span>
              {showAdvancedKey ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showAdvancedKey && (
              <div className="p-4 pt-2 border-t border-[#EFE2D2] space-y-2">
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKeyInput}
                    onChange={(e) => {
                      setApiKeyInput(e.target.value);
                      setTestResult(null);
                    }}
                    placeholder="Để trống để dùng AI tích hợp sẵn của hệ thống..."
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border-2 border-[#E5D4C0] bg-[#FFFDF5] text-xs sm:text-sm text-[#5C4033] focus:outline-none focus:border-[#E8B4BA] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8C6D5D] hover:text-[#5C4033]"
                    title={showKey ? 'Ẩn' : 'Hiện'}
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {initialApiKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setApiKeyInput('');
                      onSave?.('', modelInput);
                      onClose?.();
                    }}
                    className="text-xs font-bold text-[#B93440] hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa Key cá nhân (quay về dùng AI hệ thống)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Test Connection Result */}
          {testResult && (
            <div
              className={`p-3 rounded-2xl border text-xs font-bold flex items-start gap-2 animate-pop-in ${
                testResult.ok
                  ? 'bg-[#EEFAF5] border-[#A8E6CF] text-[#265C46]'
                  : 'bg-[#FFF0F1] border-[#FF8B94] text-[#B93440]'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="btn-cream px-3.5 py-2 text-xs"
            >
              {testing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Đang kiểm tra...
                </>
              ) : (
                'Kiểm tra kết nối AI'
              )}
            </button>

            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="btn-cream px-4 py-2 text-xs">
                Đóng
              </button>
              <button type="submit" className="btn-sage px-5 py-2 text-sm">
                Lưu cài đặt
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
