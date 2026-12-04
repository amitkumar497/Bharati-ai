import { useState } from 'react';
import {
  Archive,
  Download,
  Menu,
  Moon,
  PanelLeftOpen,
  Share2,
  Sun,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BharatAILogo } from './BharatAILogo';
import type { AIModelDefinition, SupportedLocale, ThemeMode } from '../utils/bharatai-logic';
import type { ActiveNavView, Conversation, Project } from '../types/chat';

interface ChatHeaderProps {
  isCollapsedDesktop: boolean;
  onExpandDesktop: () => void;
  onOpenMobileMenu: () => void;
  activeView: ActiveNavView;
  models: AIModelDefinition[];
  selectedModelId: string;
  onSelectModel: (id: string) => void;
  locale: SupportedLocale;
  onChangeLocale: (locale: SupportedLocale) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeConversation: Conversation | null;
  activeProject: Project | null;
  user: User | null;
  onSignIn: () => void;
  onShareConversation: () => void;
  onExportMarkdown: () => void;
  onExportJson: () => void;
  onArchiveConversation: () => void;
  onDeleteConversation: () => void;
}

export function ChatHeader({
  isCollapsedDesktop,
  onExpandDesktop,
  onOpenMobileMenu,
  activeView,
  models,
  selectedModelId,
  onSelectModel,
  locale,
  onChangeLocale,
  theme,
  onToggleTheme,
  activeConversation,
  activeProject,
  user,
  onSignIn,
  onShareConversation,
  onExportMarkdown,
  onExportJson,
  onArchiveConversation,
  onDeleteConversation,
}: ChatHeaderProps) {
  const [actionsOpen, setActionsOpen] = useState(false);

  return (
    <header className="h-14 shrink-0 px-2.5 sm:px-5 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#050B24] flex items-center justify-between gap-2">
      {/* Left: mobile menu / desktop expand + brand + model selector */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {isCollapsedDesktop && (
          <button
            type="button"
            onClick={onExpandDesktop}
            aria-label="Expand sidebar"
            className="hidden md:inline-flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        <div className="md:hidden shrink-0">
          <BharatAILogo size={26} showWordmark={false} />
        </div>

        {activeView === 'chat' ? (
          <div className="flex items-center gap-2 min-w-0">
            <label htmlFor="model-selector" className="sr-only">
              Select AI model
            </label>
            <select
              id="model-selector"
              value={selectedModelId}
              onChange={(e) => onSelectModel(e.target.value)}
              className="max-w-[125px] sm:max-w-[260px] truncate px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B1437] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#087BFF]/40"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.shortLabel}
                </option>
              ))}
            </select>

            {activeProject && (
              <span className="hidden lg:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                · {activeProject.name}
              </span>
            )}
          </div>
        ) : (
          <h1 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate capitalize">
            {activeView === 'library'
              ? 'Library & Files'
              : activeView === 'archived'
              ? 'Archived Chats'
              : activeView === 'admin'
              ? 'Admin Console'
              : 'Projects'}
          </h1>
        )}
      </div>

      {/* Right: language switcher, theme toggle, conversation actions or sign in */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div
          role="group"
          aria-label="Response language"
          className="hidden sm:flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B1437] border border-slate-200 dark:border-white/10"
        >
          {(
            [
              { id: 'en', label: 'EN' },
              { id: 'hi', label: 'हिन्दी' },
              { id: 'hinglish', label: 'Hinglish' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeLocale(item.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                locale === item.id
                  ? 'bg-white dark:bg-[#087BFF] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {activeView === 'chat' && activeConversation && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setActionsOpen((prev) => !prev)}
              aria-label="Conversation actions"
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap"
            >
              Actions
            </button>

            {actionsOpen && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1437] shadow-lg py-1 text-xs z-40">
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    onShareConversation();
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    onExportMarkdown();
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Markdown</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    onExportJson();
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    onArchiveConversation();
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    onDeleteConversation();
                  }}
                  className="w-full px-3 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Chat</span>
                </button>
              </div>
            )}
          </div>
        )}

        {!user && (
          <button
            type="button"
            onClick={onSignIn}
            className="px-3.5 py-1.5 rounded-lg bg-[#050B24] dark:bg-[#087BFF] text-white text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            Sign in
          </button>
        )}
      </div>
    </header>
  );
}
