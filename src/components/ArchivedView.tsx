import { ArchiveRestore, Trash2 } from 'lucide-react';
import type { Conversation } from '../types/chat';

interface ArchivedViewProps {
  conversations: Conversation[];
  onUnarchive: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenChat: (id: string) => void;
}

export function ArchivedView({
  conversations,
  onUnarchive,
  onDelete,
  onOpenChat,
}: ArchivedViewProps) {
  const archived = conversations.filter((c) => c.status === 'archived');

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-white dark:bg-[#050B24]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Archived Chats
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Restore archived conversations to your sidebar or remove them permanently.
          </p>
        </div>

        {archived.length === 0 ? (
          <div className="p-10 rounded-xl border border-dashed border-slate-300 dark:border-white/15 text-center text-sm text-slate-500 dark:text-slate-400">
            No archived conversations.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
            {archived.map((conv) => (
              <div
                key={conv.id}
                className="p-4 bg-white dark:bg-[#0B1437] flex items-center justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => onOpenChat(conv.id)}
                  className="min-w-0 text-left flex-1"
                >
                  <p className="font-medium text-sm text-slate-900 dark:text-white truncate">
                    {conv.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                    {conv.modelId} · {new Date(conv.updatedAtMs).toLocaleDateString()}
                  </p>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUnarchive(conv.id)}
                    aria-label={`Restore ${conv.title}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(conv.id)}
                    aria-label={`Delete ${conv.title}`}
                    className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
