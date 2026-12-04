import { useState } from 'react';
import { FolderKanban, MessageSquarePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Conversation, Project } from '../types/chat';

interface ProjectsViewProps {
  projects: Project[];
  conversations: Conversation[];
  onCreateProject: (name: string, instructions: string) => Promise<string>;
  onUpdateProject: (id: string, name: string, instructions: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onOpenProjectChat: (projectId: string) => void;
}

export function ProjectsView({
  projects,
  conversations,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onOpenProjectChat,
}: ProjectsViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingId) {
      await onUpdateProject(editingId, name, instructions);
    } else {
      await onCreateProject(name, instructions);
    }
    setName('');
    setInstructions('');
    setEditingId(null);
    setShowForm(false);
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-white dark:bg-[#050B24]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Projects
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Group related conversations with shared instructions and context.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setName('');
              setInstructions('');
              setShowForm((prev) => !prev);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#087BFF] hover:bg-[#0669d9] text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="p-5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0B1437] space-y-4"
          >
            <div>
              <label
                htmlFor="project-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Project name
              </label>
              <input
                id="project-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., UPSC Preparation or React Refactor"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#050B24] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#087BFF]/40"
              />
            </div>

            <div>
              <label
                htmlFor="project-instructions"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Custom instructions
              </label>
              <textarea
                id="project-instructions"
                rows={3}
                maxLength={4000}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Add guidance, tone, domain context, or output format rules for all chats in this project..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#050B24] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#087BFF]/40"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3.5 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#087BFF] hover:bg-[#0669d9] text-white text-sm font-medium"
              >
                {editingId ? 'Save Changes' : 'Create Project'}
              </button>
            </div>
          </form>
        )}

        {projects.length === 0 ? (
          <div className="p-10 rounded-xl border border-dashed border-slate-300 dark:border-white/15 text-center space-y-3">
            <FolderKanban className="w-8 h-8 mx-auto text-[#FF9933]" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              No projects yet
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Create a project to keep study notes, coding tasks, or business plans organized with
              dedicated instructions.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((proj) => {
              const chatCount = conversations.filter(
                (c) => c.projectId === proj.id && c.status === 'active'
              ).length;
              return (
                <div
                  key={proj.id}
                  className="p-5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1437] flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {proj.name}
                      </h3>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${proj.name}`}
                          onClick={() => {
                            setEditingId(proj.id);
                            setName(proj.name);
                            setInstructions(proj.instructions);
                            setShowForm(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${proj.name}`}
                          onClick={() => onDeleteProject(proj.id)}
                          className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {chatCount} {chatCount === 1 ? 'conversation' : 'conversations'}
                    </p>

                    <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-3">
                      {proj.instructions || 'No custom instructions set.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenProjectChat(proj.id)}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#050B24] text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-[#087BFF] transition-colors"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5 text-[#087BFF]" />
                    <span>New Chat in Project</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
