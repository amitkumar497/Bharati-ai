import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import type { SharedConversation } from '../types/chat';

export function ShareLinkModal({
  shareUrl,
  onClose,
}: {
  shareUrl: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share conversation link"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
    >
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1437] p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Share Conversation
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300">
          Anyone with this link can view a read-only snapshot of this conversation.
        </p>

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Shareable URL"
            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#050B24] text-xs font-mono text-slate-800 dark:text-slate-200"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#087BFF] text-white text-xs font-medium whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function SharedConversationViewer({
  shared,
  onExit,
}: {
  shared: SharedConversation;
  onExit: () => void;
}) {
  let turns: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  try {
    turns = JSON.parse(shared.snapshotText);
  } catch {
    turns = [];
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#050B24] text-slate-900 dark:text-slate-100">
      <header className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
        <div>
          <h1 className="font-display text-lg font-bold">{shared.title}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Read-only shared BharatAI snapshot
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-4 py-2 rounded-lg bg-[#087BFF] text-white text-xs font-medium"
        >
          Open BharatAI
        </button>
      </header>
      <main className="max-w-3xl mx-auto p-6 space-y-6">
        {turns.map((t, idx) => (
          <div
            key={idx}
            className={`p-4 rounded-xl border ${
              t.role === 'user'
                ? 'bg-slate-100 dark:bg-[#0B1437] border-slate-200 dark:border-white/10'
                : 'bg-white dark:bg-[#050B24] border-slate-200 dark:border-white/10'
            }`}
          >
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              {t.role === 'user' ? 'User' : 'BharatAI'}
            </p>
            <MarkdownRenderer content={t.content} />
          </div>
        ))}
      </main>
    </div>
  );
}
