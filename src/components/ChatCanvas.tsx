import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Mic,
  MicOff,
  Paperclip,
  Pencil,
  RotateCcw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from 'lucide-react';
import { BharatAILogo } from './BharatAILogo';
import { MarkdownRenderer } from './MarkdownRenderer';
import { formatBytes, type SupportedLocale } from '../utils/bharatai-logic';
import type { ChatMessage, PendingAttachment } from '../types/chat';

interface ChatCanvasProps {
  messages: ChatMessage[];
  locale: SupportedLocale;
  announcement: string;
  isStreaming: boolean;
  webSearchEnabledByAdmin: boolean;
  webSearchActive: boolean;
  onToggleWebSearch: () => void;
  voiceEnabledByAdmin: boolean;
  fileUploadEnabledByAdmin: boolean;
  pendingAttachments: PendingAttachment[];
  isUploadingFiles: boolean;
  onUploadFiles: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onSendMessage: (text: string) => void;
  onStopGeneration: () => void;
  onRegenerate: () => void;
  onEditResubmit: (messageId: string, newContent: string) => void;
  onFeedback: (messageId: string, feedback: 'none' | 'like' | 'dislike') => void;
  statusNotice: { type: 'error' | 'info'; text: string } | null;
  onDismissNotice: () => void;
}

const STARTER_PROMPTS = [
  {
    title: 'Explain a concept clearly',
    prompt: 'Explain how UPI settlement works behind the scenes in simple steps.',
  },
  {
    title: 'Hindi or Hinglish conversation',
    prompt: 'Mujhe ek 5-day Rajasthan road trip plan bana kar do budget breakdown ke saath.',
  },
  {
    title: 'Debug or review code',
    prompt: 'Write a clean TypeScript debounce hook with cleanup and explain edge cases.',
  },
  {
    title: 'Business & spreadsheet prep',
    prompt: 'Draft a GST-compliant invoice checklist and follow-up email for a small agency.',
  },
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function ChatCanvas({
  messages,
  locale,
  announcement,
  isStreaming,
  webSearchEnabledByAdmin,
  webSearchActive,
  onToggleWebSearch,
  voiceEnabledByAdmin,
  fileUploadEnabledByAdmin,
  pendingAttachments,
  isUploadingFiles,
  onUploadFiles,
  onRemoveAttachment,
  onSendMessage,
  onStopGeneration,
  onRegenerate,
  onEditResubmit,
  onFeedback,
  statusNotice,
  onDismissNotice,
}: ChatCanvasProps) {
  const [inputText, setInputText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isStreaming]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isStreaming) return;
    if (!inputText.trim() && pendingAttachments.length === 0) return;
    onSendMessage(inputText);
    setInputText('');
  };

  const handleCopyMessage = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleToggleSpeech = (msgId: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceMessage('Text-to-speech is not supported in this browser.');
      return;
    }
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[#*`]/g, ''));
    utterance.lang = locale === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleVoiceInput = () => {
    if (!voiceEnabledByAdmin) {
      setVoiceMessage('Voice input has been disabled by an administrator.');
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceMessage(
        'Voice input is not supported in this browser. Please type your message or use Chrome/Edge.'
      );
      return;
    }

    setVoiceMessage(null);
    try {
      const rec = new SpeechRec();
      rec.lang = locale === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setVoiceMessage('Microphone permission denied. Allow microphone access in browser settings.');
        } else {
          setVoiceMessage(`Voice recognition unavailable (${event.error}).`);
        }
      };
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceMessage('Could not start voice recognition.');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-[#050B24]">
      {/* Admin announcement banner */}
      {announcement && (
        <div className="px-4 py-2 bg-[#087BFF]/10 border-b border-[#087BFF]/20 text-xs text-slate-800 dark:text-slate-100 text-center">
          {announcement}
        </div>
      )}

      {/* Main scrollable message area */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        {messages.length === 0 ? (
          <div className="max-w-3xl mx-auto pt-6 md:pt-12 space-y-8">
            <div className="space-y-3 text-center">
              <div className="flex justify-center">
                <BharatAILogo size={88} showWordmark={false} />
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                How can BharatAI help you today?
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
                Ask in English, हिन्दी, or Hinglish. Upload documents or images, search the web with
                real citations, or write and debug code.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onSendMessage(item.prompt)}
                  className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1437] hover:border-[#087BFF] dark:hover:border-[#087BFF] text-left transition-colors group"
                >
                  <p className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-1">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {item.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-6" data-testid="message-list">
            {messages.map((msg, index) => {
              const isUser = msg.role === 'user';
              const isLast = index === messages.length - 1;
              const isEditing = editingMsgId === msg.id;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  {isUser ? (
                    <div className="max-w-[85%] sm:max-w-[78%] space-y-2">
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            onEditResubmit(msg.id, editingText);
                            setEditingMsgId(null);
                          }}
                          className="w-full min-w-[260px] sm:min-w-[420px] p-3 rounded-xl border border-[#087BFF] bg-slate-50 dark:bg-[#0B1437] space-y-2"
                        >
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={3}
                            aria-label="Edit message"
                            className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none resize-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#087BFF] text-white hover:bg-[#0669d9]"
                            >
                              Save & Resubmit
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="group relative flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(msg.id);
                              setEditingText(msg.content);
                            }}
                            aria-label="Edit and resubmit message"
                            className="mt-2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <div className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-[#0B1437] border border-slate-200/80 dark:border-white/10 text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                            {msg.attachmentNames && msg.attachmentNames.length > 0 && (
                              <div className="mb-2 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                                {msg.attachmentNames.map((name, i) => (
                                  <span key={i} className="inline-flex items-center gap-1">
                                    <Paperclip className="w-3 h-3" />
                                    <span>{name}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                            {msg.content}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full space-y-2.5">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <BharatAILogo size={20} showWordmark={false} />
                        <span className="font-display font-semibold text-slate-800 dark:text-slate-200">
                          BharatAI
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.modelId}</span>
                        {msg.status === 'stopped' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Stopped</span>
                          </>
                        )}
                      </div>

                      <div className="pl-7">
                        {msg.content ? (
                          <MarkdownRenderer content={msg.content} />
                        ) : (
                          <p className="text-sm text-slate-500 dark:text-slate-400">
                            Thinking...
                          </p>
                        )}

                        {/* Web Search Grounding Citations */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              Sources
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {msg.citations.map((c, idx) => (
                                <a
                                  key={`${c.uri}_${idx}`}
                                  href={c.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B1437] hover:border-[#087BFF] text-xs text-slate-700 dark:text-slate-200 transition-colors"
                                >
                                  <span className="truncate font-medium">
                                    {idx + 1}. {c.title || c.uri}
                                  </span>
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#087BFF]" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Assistant response action bar */}
                        {msg.status !== 'streaming' && (
                          <div className="mt-3 flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg.id, msg.content)}
                              aria-label="Copy response"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-[#138808]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleSpeech(msg.id, msg.content)}
                              aria-label={speakingMsgId === msg.id ? 'Stop reading aloud' : 'Read aloud'}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>{speakingMsgId === msg.id ? 'Stop audio' : 'Listen'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onFeedback(msg.id, msg.feedback === 'like' ? 'none' : 'like')
                              }
                              aria-label="Helpful response"
                              className={`p-1.5 rounded-md transition-colors ${
                                msg.feedback === 'like'
                                  ? 'text-[#138808] bg-[#138808]/10'
                                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
                              }`}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onFeedback(msg.id, msg.feedback === 'dislike' ? 'none' : 'dislike')
                              }
                              aria-label="Unhelpful response"
                              className={`p-1.5 rounded-md transition-colors ${
                                msg.feedback === 'dislike'
                                  ? 'text-red-600 bg-red-500/10'
                                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
                              }`}
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                            </button>

                            {isLast && (
                              <button
                                type="button"
                                onClick={onRegenerate}
                                aria-label="Regenerate response"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Regenerate</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Notices (Errors, context trimming, voice fallback) */}
      {(statusNotice || voiceMessage) && (
        <div className="max-w-3xl w-full mx-auto px-4 pb-2">
          <div
            role="alert"
            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${
              statusNotice?.type === 'error' || voiceMessage
                ? 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
                : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B1437] text-slate-700 dark:text-slate-200'
            }`}
          >
            <span>{statusNotice?.text || voiceMessage}</span>
            <button
              type="button"
              onClick={() => {
                onDismissNotice();
                setVoiceMessage(null);
              }}
              aria-label="Dismiss message"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Composer */}
      <div className="shrink-0 px-3 sm:px-4 pb-4 pt-2">
        <form
          onSubmit={handleSubmit}
          className="max-w-3xl mx-auto rounded-2xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B1437] shadow-sm focus-within:border-[#087BFF] transition-colors"
        >
          {/* Attachment previews before send */}
          {pendingAttachments.length > 0 && (
            <div className="px-3.5 pt-3 flex flex-wrap gap-2">
              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#050B24] text-xs"
                >
                  {att.previewObjectUrl ? (
                    <img
                      src={att.previewObjectUrl}
                      alt={att.fileName}
                      className="w-7 h-7 rounded object-cover"
                    />
                  ) : (
                    <FileText className="w-4 h-4 text-[#087BFF]" />
                  )}
                  <div className="max-w-[140px]">
                    <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {att.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {formatBytes(att.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    aria-label={`Remove ${att.fileName}`}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              locale === 'hi'
                ? 'BharatAI से कुछ भी पूछें...'
                : locale === 'hinglish'
                ? 'BharatAI se kuch bhi poochhein...'
                : 'Message BharatAI...'
            }
            rows={2}
            aria-label="Message input"
            className="w-full px-4 pt-3.5 pb-2 bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none max-h-48"
          />

          <div className="flex items-center justify-between px-3 pb-2.5 pt-1 gap-2">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.txt,.docx,.csv,.xlsx,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onUploadFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                disabled={!fileUploadEnabledByAdmin || isUploadingFiles}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach files or images"
                title="Attach PDF, TXT, DOCX, CSV, XLSX, PNG, JPG, WEBP"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 transition-colors"
              >
                <Paperclip className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {isUploadingFiles ? 'Uploading...' : 'Attach'}
                </span>
              </button>

              {webSearchEnabledByAdmin && (
                <button
                  type="button"
                  onClick={onToggleWebSearch}
                  aria-pressed={webSearchActive}
                  aria-label="Search the web"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    webSearchActive
                      ? 'bg-[#087BFF]/15 text-[#087BFF] border border-[#087BFF]/40'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 border border-transparent'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                  <span>Search Web</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleVoiceInput}
                aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                className={`p-2 rounded-lg transition-colors ${
                  isListening
                    ? 'bg-[#FF9933]/20 text-[#FF9933]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStopGeneration}
                aria-label="Stop generation"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-[#050B24] text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputText.trim() && pendingAttachments.length === 0}
                aria-label="Send message"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#087BFF] hover:bg-[#0669d9] disabled:bg-slate-200 dark:disabled:bg-white/10 disabled:text-slate-400 text-white transition-colors"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>
        <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
          BharatAI can make mistakes. Verify critical information and check cited sources.
        </p>
      </div>
    </div>
  );
}
