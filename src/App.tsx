import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { ChatHeader } from './components/ChatHeader';
import { ChatCanvas } from './components/ChatCanvas';
import { ProjectsView } from './components/ProjectsView';
import { LibraryView } from './components/LibraryView';
import { ArchivedView } from './components/ArchivedView';
import { SettingsModal } from './components/SettingsModal';
import { AdminConsoleView } from './components/AdminConsoleView';
import { SharedConversationViewer, ShareLinkModal } from './components/ShareModal';
import { useBharatStore } from './hooks/useBharatStore';
import { exportConversationJson, exportConversationMarkdown } from './utils/bharatai-logic';

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function BharatAIWorkspace() {
  const store = useBharatStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (store.sharedView) {
    return (
      <SharedConversationViewer
        shared={store.sharedView}
        onExit={() => {
          store.setSharedView(null);
          window.history.replaceState({}, '', window.location.pathname);
        }}
      />
    );
  }

  const activeConversation =
    store.conversations.find((c) => c.id === store.activeConversationId) || null;
  const activeMessages = store.activeConversationId
    ? store.messagesByConv[store.activeConversationId] || []
    : [];
  const activeProject =
    store.projects.find(
      (p) => p.id === (activeConversation?.projectId || store.activeProjectId)
    ) || null;

  const handleExportMarkdown = () => {
    if (!activeConversation) return;
    const md = exportConversationMarkdown(
      activeConversation.title,
      activeMessages.map((m) => ({
        role: m.role,
        content: m.content,
        modelId: m.modelId,
        citations: m.citations,
      }))
    );
    downloadTextFile(`${activeConversation.title.slice(0, 40) || 'bharatai-chat'}.md`, md, 'text/markdown');
  };

  const handleExportJson = () => {
    if (!activeConversation) return;
    const json = exportConversationJson(
      activeConversation.id,
      activeConversation.title,
      activeMessages.map((m) => ({
        role: m.role,
        content: m.content,
        modelId: m.modelId,
        citations: m.citations,
      }))
    );
    downloadTextFile(`${activeConversation.title.slice(0, 40) || 'bharatai-chat'}.json`, json, 'application/json');
  };

  const handleExportAllData = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        profile: store.profile,
        projects: store.projects,
        memories: store.memories,
        conversations: store.conversations.map((c) => ({
          ...c,
          messages: store.messagesByConv[c.id] || [],
        })),
      },
      null,
      2
    );
    downloadTextFile('bharatai-account-export.json', payload, 'application/json');
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-white dark:bg-[#050B24] text-slate-900 dark:text-slate-100">
      <Sidebar
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isCollapsedDesktop={desktopSidebarCollapsed}
        onToggleCollapseDesktop={() => setDesktopSidebarCollapsed(true)}
        user={store.user}
        profile={store.profile}
        isAdmin={store.isAdmin}
        activeView={store.activeView}
        onSelectView={store.setActiveView}
        conversations={store.conversations}
        messagesByConv={store.messagesByConv}
        activeConversationId={store.activeConversationId}
        onSelectConversation={(id) => store.setActiveConversationId(id)}
        onNewChat={() => store.startNewChat('')}
        searchQuery={store.searchQuery}
        onSearchChange={store.setSearchQuery}
        projects={store.projects}
        activeProjectId={store.activeProjectId}
        onSelectProjectFilter={store.setActiveProjectId}
        onRenameConversation={(id, title) => void store.updateConversationMeta(id, { title })}
        onTogglePinConversation={(id, pinned) => void store.updateConversationMeta(id, { pinned })}
        onArchiveConversation={(id) => void store.updateConversationMeta(id, { status: 'archived' })}
        onDeleteConversation={(id) => void store.deleteConversation(id)}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignIn={() => void store.signInWithGoogle()}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full">
        <ChatHeader
          isCollapsedDesktop={desktopSidebarCollapsed}
          onExpandDesktop={() => setDesktopSidebarCollapsed(false)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          activeView={store.activeView}
          models={store.visibleModels}
          selectedModelId={store.selectedModelId}
          onSelectModel={store.setSelectedModelId}
          locale={store.locale}
          onChangeLocale={(loc) => void store.updatePreferences({ locale: loc })}
          theme={store.theme}
          onToggleTheme={() =>
            void store.updatePreferences({ theme: store.theme === 'dark' ? 'light' : 'dark' })
          }
          activeConversation={activeConversation}
          activeProject={activeProject}
          user={store.user}
          onSignIn={() => void store.signInWithGoogle()}
          onShareConversation={() =>
            activeConversation && void store.createShareLink(activeConversation.id)
          }
          onExportMarkdown={handleExportMarkdown}
          onExportJson={handleExportJson}
          onArchiveConversation={() =>
            activeConversation &&
            void store.updateConversationMeta(activeConversation.id, { status: 'archived' })
          }
          onDeleteConversation={() =>
            activeConversation && void store.deleteConversation(activeConversation.id)
          }
        />

        {store.activeView === 'chat' && (
          <ChatCanvas
            messages={activeMessages}
            locale={store.locale}
            announcement={store.appConfig.announcement}
            isStreaming={store.isStreaming && store.streamingConvId === store.activeConversationId}
            webSearchEnabledByAdmin={store.appConfig.webSearchEnabled}
            webSearchActive={store.webSearchActive}
            onToggleWebSearch={() => store.setWebSearchActive((prev) => !prev)}
            voiceEnabledByAdmin={store.appConfig.voiceEnabled}
            fileUploadEnabledByAdmin={store.appConfig.fileUploadEnabled}
            pendingAttachments={store.pendingAttachments}
            isUploadingFiles={store.isUploadingFiles}
            onUploadFiles={(files) => void store.uploadAndAnalyzeFiles(files)}
            onRemoveAttachment={store.removePendingAttachment}
            onSendMessage={(text) => void store.sendMessage(text)}
            onStopGeneration={store.stopGeneration}
            onRegenerate={() => void store.regenerateLastResponse()}
            onEditResubmit={(msgId, text) => void store.editAndResubmitMessage(msgId, text)}
            onFeedback={(msgId, fb) =>
              store.activeConversationId &&
              void store.setMessageFeedback(store.activeConversationId, msgId, fb)
            }
            statusNotice={store.statusNotice}
            onDismissNotice={() => store.setStatusNotice(null)}
          />
        )}

        {store.activeView === 'projects' && (
          <ProjectsView
            projects={store.projects}
            conversations={store.conversations}
            onCreateProject={store.createProject}
            onUpdateProject={store.updateProject}
            onDeleteProject={store.deleteProject}
            onOpenProjectChat={(projId) => store.startNewChat(projId)}
          />
        )}

        {store.activeView === 'library' && (
          <LibraryView
            files={store.files}
            onDeleteFile={store.deleteFileRecord}
            onUploadFiles={store.uploadAndAnalyzeFiles}
          />
        )}

        {store.activeView === 'archived' && (
          <ArchivedView
            conversations={store.conversations}
            onUnarchive={(id) => void store.updateConversationMeta(id, { status: 'active' })}
            onDelete={(id) => void store.deleteConversation(id)}
            onOpenChat={(id) => {
              store.setActiveConversationId(id);
              store.setActiveView('chat');
            }}
          />
        )}

        {store.activeView === 'admin' && store.isAdmin && (
          <AdminConsoleView
            appConfig={store.appConfig}
            users={store.adminUsers}
            usageLogs={store.usageLogs}
            auditLogs={store.adminAuditLogs}
            onUpdateConfig={store.updateAppConfigAdmin}
            onToggleUserStatus={store.toggleUserStatusAdmin}
          />
        )}
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        user={store.user}
        profile={store.profile}
        theme={store.theme}
        locale={store.locale}
        memoryEnabled={store.memoryEnabled}
        memories={store.memories}
        usageLogs={store.usageLogs}
        onUpdatePreferences={store.updatePreferences}
        onAddMemory={store.addMemory}
        onUpdateMemory={store.updateMemory}
        onDeleteMemory={store.deleteMemory}
        onExportAllData={handleExportAllData}
        onSignIn={store.signInWithGoogle}
        onSignOut={store.signOutUser}
      />

      {store.shareModalUrl && (
        <ShareLinkModal
          shareUrl={store.shareModalUrl}
          onClose={() => store.setShareModalUrl(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BharatAIWorkspace />
    </ErrorBoundary>
  );
}
