import { useState } from 'react';
import {
  Archive,
  FolderKanban,
  FolderOpen,
  MessageSquarePlus,
  MoreHorizontal,
  PanelLeftClose,
  Pin,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BharatAILogo } from './BharatAILogo';
import { filterAndSortConversations } from '../utils/bharatai-logic';
import type { ActiveNavView, ChatMessage, Conversation, Project, UserProfile } from '../types/chat';

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  isCollapsedDesktop: boolean;
  onToggleCollapseDesktop: () => void;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  activeView: ActiveNavView;
  onSelectView: (view: ActiveNavView) => void;
  conversations: Conversation[];
  messagesByConv: Record<string, ChatMessage[]>;
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  projects: Project[];
  activeProjectId: string;
  onSelectProjectFilter: (projectId: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onTogglePinConversation: (id: string, pinned: boolean) => void;
  onArchiveConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
}

export function Sidebar({
  isOpenMobile,
  onCloseMobile,
  isCollapsedDesktop,
  onToggleCollapseDesktop,
  user,
  profile,
  isAdmin,
  activeView,
  onSelectView,
  conversations,
  messagesByConv,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  searchQuery,
  onSearchChange,
  projects,
  activeProjectId,
  onSelectProjectFilter,
  onRenameConversation,
  onTogglePinConversation,
  onArchiveConversation,
  onDeleteConversation,
  onOpenSettings,
  onSignIn,
}: SidebarProps) {
  const [menuConvId, setMenuConvId] = useState<string | null>(null);
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const activeConversations = filterAndSortConversations(
    conversations.map((c) => {
      const msgs = messagesByConv[c.id] || [];
      const preview = msgs.map((m) => m.content).join(' ').slice(0, 200);
      return { ...c, previewText: preview };
    }),
    {
      status: 'active',
      query: searchQuery,
      projectId: activeProjectId || undefined,
    }
  );

  const pinnedChats = activeConversations.filter((c) => c.pinned);
  const recentChats = activeConversations.filter((c) => !c.pinned);

  const commitRename = (convId: string) => {
    const clean = editingTitle.trim();
    if (clean) {
      onRenameConversation(convId, clean);
    }
    setEditingConvId(null);
    setEditingTitle('');
  };

  const renderChatRow = (conv: Conversation) => {
    const isActive = activeView === 'chat' && activeConversationId === conv.id;
    const isEditing = editingConvId === conv.id;
    const isMenuOpen = menuConvId === conv.id;

    return (
      <div key={conv.id} className="relative group">
        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitRename(conv.id);
            }}
            className="px-2 py-1"
          >
            <input
              type="text"
              value={editingTitle}
              onChange={(e) => setEditingTitle(e.target.value)}
              onBlur={() => commitRename(conv.id)}
              autoFocus
              aria-label={`Rename conversation ${conv.title}`}
              className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-[#087BFF] bg-white dark:bg-[#050B24] text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </form>
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onSelectConversation(conv.id);
                onSelectView('chat');
                onCloseMobile();
              }}
              className={`flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-sm transition-colors ${
                isActive
                  ? 'bg-slate-200/80 dark:bg-white/10 text-slate-950 dark:text-white font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              {conv.pinned && (
                <Pin className="w-3.5 h-3.5 shrink-0 text-[#FF9933]" aria-hidden="true" />
              )}
              <span className="truncate">{conv.title}</span>
            </button>
            <button
              type="button"
              aria-label={`Actions for ${conv.title}`}
              onClick={() => setMenuConvId(isMenuOpen ? null : conv.id)}
              className={`p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-opacity ${
                isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>
        )}

        {isMenuOpen && !isEditing && (
          <div className="absolute right-1 top-9 z-30 w-44 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1437] shadow-lg py-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setEditingConvId(conv.id);
                setEditingTitle(conv.title);
                setMenuConvId(null);
              }}
              className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              Rename
            </button>
            <button
              type="button"
              onClick={() => {
                onTogglePinConversation(conv.id, !conv.pinned);
                setMenuConvId(null);
              }}
              className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              {conv.pinned ? 'Unpin chat' : 'Pin chat'}
            </button>
            <button
              type="button"
              onClick={() => {
                onArchiveConversation(conv.id);
                setMenuConvId(null);
              }}
              className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              Archive
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteConversation(conv.id);
                setMenuConvId(null);
              }}
              className="w-full px-3 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  if (isCollapsedDesktop) {
    return null;
  }

  const sidebarContent = (
    <aside
      aria-label="Workspace navigation"
      className="w-[272px] h-full flex flex-col bg-slate-50 dark:bg-[#071030] border-r border-slate-200 dark:border-white/10 select-none"
    >
      {/* Top brand + collapse */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10">
        <BharatAILogo size={30} />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleCollapseDesktop}
            aria-label="Collapse sidebar"
            className="hidden md:inline-flex p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="md:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* New Chat + Search */}
      <div className="p-3 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#087BFF] hover:bg-[#0669d9] text-white text-sm font-medium transition-colors whitespace-nowrap"
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" />
          <span>New Chat</span>
        </button>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search chats"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#050B24] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#087BFF]/40"
          />
        </div>
      </div>

      {/* Primary navigation links */}
      <nav aria-label="Primary sections" className="px-3 pb-2 space-y-1">
        <button
          type="button"
          onClick={() => {
            onSelectView('projects');
            onCloseMobile();
          }}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${
            activeView === 'projects'
              ? 'bg-slate-200/80 dark:bg-white/10 text-slate-950 dark:text-white font-medium'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/5'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <FolderKanban className="w-4 h-4 text-[#FF9933]" />
            <span>Projects</span>
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {projects.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView('library');
            onCloseMobile();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
            activeView === 'library'
              ? 'bg-slate-200/80 dark:bg-white/10 text-slate-950 dark:text-white font-medium'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/5'
          }`}
        >
          <FolderOpen className="w-4 h-4 text-[#087BFF]" />
          <span>Library & Files</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView('archived');
            onCloseMobile();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
            activeView === 'archived'
              ? 'bg-slate-200/80 dark:bg-white/10 text-slate-950 dark:text-white font-medium'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/5'
          }`}
        >
          <Archive className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          <span>Archived Chats</span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              onSelectView('admin');
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
              activeView === 'admin'
                ? 'bg-slate-200/80 dark:bg-white/10 text-slate-950 dark:text-white font-medium'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/5'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-[#138808]" />
            <span>Admin Console</span>
          </button>
        )}
      </nav>

      {/* Project filter indicator if active */}
      {activeProjectId && (
        <div className="mx-3 mb-2 px-3 py-1.5 rounded-lg bg-[#FF9933]/10 border border-[#FF9933]/30 flex items-center justify-between text-xs text-slate-800 dark:text-slate-200">
          <span className="truncate">
            Project: {projects.find((p) => p.id === activeProjectId)?.name || 'Selected'}
          </span>
          <button
            type="button"
            onClick={() => onSelectProjectFilter('')}
            aria-label="Clear project filter"
            className="ml-2 text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Conversations scroll list */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {pinnedChats.length > 0 && (
          <div>
            <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              Pinned
            </p>
            <div className="space-y-0.5">{pinnedChats.map(renderChatRow)}</div>
          </div>
        )}

        <div>
          <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Recent Chats
          </p>
          {recentChats.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-400">
              {searchQuery ? 'No matching conversations.' : 'Start a conversation to see history here.'}
            </p>
          ) : (
            <div className="space-y-0.5">{recentChats.map(renderChatRow)}</div>
          )}
        </div>
      </div>

      {/* Bottom account & settings */}
      <div className="p-3 border-t border-slate-200 dark:border-white/10 space-y-2">
        {!user && (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B1437] text-slate-900 dark:text-white text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            Sign in with Google to Sync
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/5 text-left transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={profile?.displayName || 'User avatar'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-[#050B24] dark:bg-[#087BFF] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(profile?.displayName || user?.email || 'G')[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                {profile?.displayName || user?.displayName || 'Guest Session'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user ? user.email : 'Local preview · Settings'}
              </p>
            </div>
          </div>
          <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden md:block h-full shrink-0">{sidebarContent}</div>

      {/* Mobile slide-over drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
