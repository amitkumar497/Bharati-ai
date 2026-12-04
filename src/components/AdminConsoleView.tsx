import { useState } from 'react';
import { MODEL_CATALOG } from '../utils/bharatai-logic';
import type {
  AdminAuditLogRecord,
  AppConfig,
  UsageLogRecord,
  UserProfile,
} from '../types/chat';

interface AdminConsoleViewProps {
  appConfig: AppConfig;
  users: UserProfile[];
  usageLogs: UsageLogRecord[];
  auditLogs: AdminAuditLogRecord[];
  onUpdateConfig: (
    updates: Partial<{
      enabledModels: string[];
      webSearchEnabled: boolean;
      voiceEnabled: boolean;
      fileUploadEnabled: boolean;
      announcement: string;
    }>,
    auditAction: string
  ) => Promise<void>;
  onToggleUserStatus: (userId: string, nextStatus: 'active' | 'suspended') => Promise<void>;
}

export function AdminConsoleView({
  appConfig,
  users,
  usageLogs,
  auditLogs,
  onUpdateConfig,
  onToggleUserStatus,
}: AdminConsoleViewProps) {
  const [announcementInput, setAnnouncementInput] = useState(appConfig.announcement);

  const totalPromptTokens = usageLogs.reduce((acc, u) => acc + u.promptTokens, 0);
  const totalOutputTokens = usageLogs.reduce((acc, u) => acc + u.outputTokens, 0);

  const handleToggleModel = (modelId: string) => {
    const isEnabled = appConfig.enabledModels.includes(modelId);
    const next = isEnabled
      ? appConfig.enabledModels.filter((id) => id !== modelId)
      : [...appConfig.enabledModels, modelId];
    if (next.length === 0) return; // Keep at least 1 model active
    void onUpdateConfig(
      { enabledModels: next },
      `${isEnabled ? 'Disabled' : 'Enabled'} model ${modelId}`
    );
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-white dark:bg-[#050B24]">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Admin Console
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Manage enabled AI models, feature flags, platform announcements, user access, and audit
            logs.
          </p>
        </div>

        {/* Usage Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B1437]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Registered Users</p>
            <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {users.length}
            </p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B1437]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Logged AI Requests</p>
            <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {usageLogs.length}
            </p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B1437]">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Tokens Recorded</p>
            <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {(totalPromptTokens + totalOutputTokens).toLocaleString()}
            </p>
          </div>
        </div>

        {/* Enabled Models & Feature Flags */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1437] space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Enabled Models (Gemini Adapter)
            </h3>
            <div className="space-y-2.5">
              {MODEL_CATALOG.map((m) => {
                const active = appConfig.enabledModels.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-white dark:bg-[#050B24] border border-slate-200 dark:border-white/10"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {m.displayName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {m.providerModelId} · {m.reasoningPreset}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleModel(m.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                        active
                          ? 'bg-[#138808] text-white'
                          : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {active ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1437] space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Feature Flags & Announcement
            </h3>

            <div className="space-y-2.5">
              {(
                [
                  {
                    key: 'webSearchEnabled',
                    label: 'Web Search Grounding',
                    val: appConfig.webSearchEnabled,
                  },
                  { key: 'voiceEnabled', label: 'Voice Input & Speech', val: appConfig.voiceEnabled },
                  {
                    key: 'fileUploadEnabled',
                    label: 'File Uploads & Analysis',
                    val: appConfig.fileUploadEnabled,
                  },
                ] as const
              ).map((flag) => (
                <div
                  key={flag.key}
                  className="flex items-center justify-between p-3 rounded-lg bg-white dark:bg-[#050B24] border border-slate-200 dark:border-white/10"
                >
                  <span className="text-sm text-slate-800 dark:text-slate-200">{flag.label}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig(
                        { [flag.key]: !flag.val },
                        `Toggled ${flag.key} to ${!flag.val}`
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                      flag.val
                        ? 'bg-[#087BFF] text-white'
                        : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {flag.val ? 'On' : 'Off'}
                  </button>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onUpdateConfig(
                  { announcement: announcementInput.trim() },
                  'Updated global announcement'
                );
              }}
              className="space-y-2 pt-2"
            >
              <label
                htmlFor="admin-announcement"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Global Banner Announcement
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="admin-announcement"
                  type="text"
                  maxLength={500}
                  value={announcementInput}
                  onChange={(e) => setAnnouncementInput(e.target.value)}
                  placeholder="Optional notice displayed above chat..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#050B24] text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-[#087BFF] text-white text-xs font-medium whitespace-nowrap"
                >
                  Publish
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* User Management */}
        <div className="space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Users
          </h3>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#0B1437] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Locale</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10 bg-white dark:bg-[#050B24]">
                {users.map((u) => (
                  <tr key={u.userId}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{u.displayName}</p>
                      <p className="text-slate-500 dark:text-slate-400">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{u.locale}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          u.status === 'active'
                            ? 'text-[#138808] font-medium'
                            : 'text-red-600 dark:text-red-400 font-medium'
                        }
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleUserStatus(
                            u.userId,
                            u.status === 'active' ? 'suspended' : 'active'
                          )
                        }
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        {u.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit Logs */}
        <div className="space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Operational Audit Logs
          </h3>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No audit entries yet.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10 overflow-hidden">
              {auditLogs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="px-4 py-2.5 bg-white dark:bg-[#0B1437] flex items-center justify-between gap-4 text-xs"
                >
                  <span className="text-slate-800 dark:text-slate-200">{log.action}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {new Date(log.createdAtMs).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
