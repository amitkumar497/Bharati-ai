import { useState } from 'react';
import { Download, LogOut, Plus, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { SupportedLocale, ThemeMode } from '../utils/bharatai-logic';
import type { MemoryItem, UsageLogRecord, UserProfile } from '../types/chat';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  profile: UserProfile | null;
  theme: ThemeMode;
  locale: SupportedLocale;
  memoryEnabled: boolean;
  memories: MemoryItem[];
  usageLogs: UsageLogRecord[];
  onUpdatePreferences: (updates: {
    theme?: ThemeMode;
    locale?: SupportedLocale;
    memoryEnabled?: boolean;
    displayName?: string;
  }) => Promise<void>;
  onAddMemory: (text: string) => Promise<void>;
  onUpdateMemory: (id: string, updates: { memoryText?: string; enabled?: boolean }) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onExportAllData: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsModal({
  isOpen,
  onClose,
  user,
  profile,
  theme,
  locale,
  memoryEnabled,
  memories,
  usageLogs,
  onUpdatePreferences,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onExportAllData,
  onSignIn,
  onSignOut,
}: SettingsModalProps) {
  const [tab, setTab] = useState<'general' | 'memory' | 'privacy'>('general');
  const [displayNameInput, setDisplayNameInput] = useState(
    profile?.displayName || user?.displayName || ''
  );
  const [newMemoryText, setNewMemoryText] = useState('');

  if (!isOpen) return null;

  const totalTokens = usageLogs.reduce(
    (sum, item) => sum + item.promptTokens + item.outputTokens,
    0
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings and profile"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
    >
      <div className="max-w-2xl w-full max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1437] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Settings & Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 dark:border-white/10 flex items-center gap-2">
          {(
            [
              { id: 'general', label: 'General & Language' },
              { id: 'memory', label: 'Memory Controls' },
              { id: 'privacy', label: 'Privacy & Data' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'border-[#087BFF] text-[#087BFF]'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'general' && (
            <>
              {/* Account */}
              <div className="space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Account
                </h3>
                {user ? (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#050B24] space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {user.email}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {usageLogs.length} requests · {totalTokens.toLocaleString()} tokens recorded
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/10"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign out</span>
                      </button>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (displayNameInput.trim()) {
                          void onUpdatePreferences({ displayName: displayNameInput.trim() });
                        }
                      }}
                      className="flex items-center gap-2"
                    >
                      <label htmlFor="profile-display-name" className="sr-only">
                        Display name
                      </label>
                      <input
                        id="profile-display-name"
                        type="text"
                        value={displayNameInput}
                        onChange={(e) => setDisplayNameInput(e.target.value)}
                        placeholder="Display name"
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B1437] text-sm text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-[#087BFF] text-white text-xs font-medium"
                      >
                        Save
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#050B24] flex items-center justify-between gap-4">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Sign in with Google to save conversations, projects, files, and memories across
                      devices.
                    </p>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="px-3.5 py-2 rounded-lg bg-[#087BFF] text-white text-xs font-medium whitespace-nowrap"
                    >
                      Sign in with Google
                    </button>
                  </div>
                )}
              </div>

              {/* Theme & Language */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Theme
                  </label>
                  <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#050B24] border border-slate-200 dark:border-white/10">
                    {(['light', 'dark'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdatePreferences({ theme: mode })}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg capitalize transition-colors ${
                          theme === mode
                            ? 'bg-white dark:bg-[#087BFF] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="settings-locale"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Default Response Language
                  </label>
                  <select
                    id="settings-locale"
                    value={locale}
                    onChange={(e) =>
                      onUpdatePreferences({ locale: e.target.value as SupportedLocale })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#050B24] text-sm text-slate-900 dark:text-white"
                  >
                    <option value="en">English (India)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="hinglish">Hinglish (Conversational)</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {tab === 'memory' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#050B24]">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Use Saved Memories in Chats
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Opt-in personalization. Only enabled items below are included in AI context.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={memoryEnabled}
                  aria-label="Toggle saved memories"
                  onClick={() => onUpdatePreferences({ memoryEnabled: !memoryEnabled })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    memoryEnabled
                      ? 'bg-[#138808] text-white'
                      : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {memoryEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (newMemoryText.trim()) {
                    void onAddMemory(newMemoryText.trim());
                    setNewMemoryText('');
                  }
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={1000}
                  value={newMemoryText}
                  onChange={(e) => setNewMemoryText(e.target.value)}
                  placeholder="Add a memory (e.g., I prefer TypeScript and concise examples)"
                  aria-label="New saved memory"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#050B24] text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#087BFF] text-white text-xs font-medium whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>

              {memories.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  No saved memories yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
                  {memories.map((mem) => (
                    <div
                      key={mem.id}
                      className="p-3.5 bg-white dark:bg-[#050B24] flex items-center justify-between gap-3"
                    >
                      <p className="text-sm text-slate-800 dark:text-slate-200 flex-1">
                        {mem.memoryText}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateMemory(mem.id, { enabled: !mem.enabled })}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                            mem.enabled
                              ? 'bg-[#087BFF]/15 text-[#087BFF]'
                              : 'bg-slate-100 dark:bg-white/10 text-slate-500'
                          }`}
                        >
                          {mem.enabled ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(mem.id)}
                          aria-label={`Delete memory ${mem.memoryText}`}
                          className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#050B24] space-y-2">
                <h3 className="font-display font-semibold text-slate-900 dark:text-white">
                  Third-Party AI Processing & Data Privacy
                </h3>
                <p className="text-xs leading-relaxed">
                  Prompts, uploaded file excerpts, and optional search queries are routed securely
                  through BharatAI server endpoints to Google Gemini for response generation. Your
                  conversations, projects, and memories are isolated per account and protected by
                  Firebase security rules.
                </p>
              </div>

              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#050B24]">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white text-sm">
                    Export Your Data
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Download your conversations, projects, and memories as JSON.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onExportAllData}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B1437] text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
