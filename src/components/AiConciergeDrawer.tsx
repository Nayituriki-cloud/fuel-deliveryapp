import React, { useState } from 'react';
import { Bot, Send, X } from 'lucide-react';
import type { LaunchMarketId, UserRole } from '../types';

interface AiConciergeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  marketId: LaunchMarketId;
  role: UserRole;
}

interface ChatMessage {
  sender: 'user' | 'assistant';
  text: string;
}

export function AiConciergeDrawer({ isOpen, onClose, marketId, role }: AiConciergeDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: 'assistant',
      text: 'Welcome to Fuel Express Dispatch AI. Ask about fuel grades, bulk fleet pricing, mobile money payments, or safety compliance.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  async function sendMessage(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { sender: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed, marketId, role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Assistant unavailable.');
      setMessages((prev) => [...prev, { sender: 'assistant', text: data.reply }]);
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'Unable to reach Fuel Express AI right now. Please check Settings > Secrets.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
      <div className="flex items-center justify-between bg-[#111318] px-5 py-4 text-white">
        <div className="flex items-center gap-2.5">
          <Bot className="h-5 w-5 text-orange-400" />
          <div>
            <h3 className="text-sm font-semibold">Fuel Express Dispatch Assistant</h3>
            <p className="text-[11px] text-slate-400">Live inventory, pricing & safety guidance</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI assistant"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
              m.sender === 'user'
                ? 'ml-auto bg-orange-600 text-white'
                : 'bg-white border border-slate-200 text-slate-800'
            }`}
          >
            {m.text}
          </div>
        ))}
        {loading && (
          <div className="max-w-[70%] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500">
            Checking depot stock and routing data...
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 bg-white p-3 space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {[
            'Estimate 2,000L bulk diesel cost',
            'Which payment methods work in Rwanda?',
            'What safety checks happen at delivery?',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => void sendMessage(preset)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-orange-400 hover:text-orange-700"
            >
              {preset}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about fuel grades, pricing, or safety..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
