import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  getVisibleModels,
  MODEL_CATALOG,
  type ExportCitation,
  type SupportedLocale,
  type ThemeMode,
} from '../utils/bharatai-logic';
import type {
  ActiveNavView,
  AdminAuditLogRecord,
  AppConfig,
  ChatMessage,
  Conversation,
  MemoryItem,
  PendingAttachment,
  Project,
  SharedConversation,
  UploadedFileRecord,
  UsageLogRecord,
  UserProfile,
} from '../types/chat';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

const DEFAULT_APP_CONFIG: AppConfig = {
  id: 'global',
  enabledModels: MODEL_CATALOG.map((m) => m.id),
  webSearchEnabled: true,
  voiceEnabled: true,
  fileUploadEnabled: true,
  announcement: '',
  updatedAtMs: Date.now(),
};

export function useBharatStore() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('bharatai_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });
  const [locale, setLocale] = useState<SupportedLocale>(() => {
    try {
      const saved = window.localStorage.getItem('bharatai_locale');
      if (saved === 'hi' || saved === 'hinglish' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [activeView, setActiveView] = useState<ActiveNavView>('chat');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModelId, setSelectedModelId] = useState<string>('bharatai-fast');
  const [webSearchActive, setWebSearchActive] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(true);
  const [files, setFiles] = useState<UploadedFileRecord[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLogRecord[]>([]);
  const [appConfig, setAppConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);

  // Admin datasets
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLogRecord[]>([]);

  // Shared read-only view (if ?share=token in URL)
  const [sharedView, setSharedView] = useState<SharedConversation | null>(null);
  const [shareModalUrl, setShareModalUrl] = useState<string | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingConvId, setStreamingConvId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(
    null
  );
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);

  const streamAbortRef = useRef<AbortController | null>(null);

  const isAdmin = Boolean(
    user && user.email === ADMIN_EMAIL && user.emailVerified
  );

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('bharatai_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem('bharatai_locale', locale);
    } catch {
      // ignore
    }
  }, [locale]);

  // Check for ?share=token in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareToken = params.get('share');
    if (shareToken && /^[a-zA-Z0-9_-]{1,128}$/.test(shareToken)) {
      getDoc(doc(db, 'shared_conversations', shareToken))
        .then((snap) => {
          if (snap.exists()) {
            const d = snap.data();
            if (!d.revoked) {
              setSharedView({
                shareToken: d.shareToken,
                conversationId: d.conversationId,
                userId: d.userId,
                title: d.title,
                snapshotText: d.snapshotText,
                revoked: Boolean(d.revoked),
                createdAtMs: toMs(d.createdAt),
              });
            }
          }
        })
        .catch(() => {
          // Invalid or revoked share token
        });
    }
  }, []);

  // Auth listener & Firestore startup check
  useEffect(() => {
    void testFirestoreConnection();

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser && firebaseUser.emailVerified) {
        const userRef = doc(db, 'users', firebaseUser.uid);
        try {
          const existing = await getDoc(userRef);
          if (!existing.exists()) {
            await setDoc(userRef, {
              userId: firebaseUser.uid,
              displayName: firebaseUser.displayName || 'BharatAI User',
              email: firebaseUser.email || '',
              avatarUrl: firebaseUser.photoURL || '',
              locale,
              theme,
              memoryEnabled: true,
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          if (firebaseUser.email === ADMIN_EMAIL) {
            const cfgRef = doc(db, 'app_config', 'global');
            const cfgSnap = await getDoc(cfgRef);
            if (!cfgSnap.exists()) {
              await setDoc(cfgRef, {
                id: 'global',
                enabledModels: MODEL_CATALOG.map((m) => m.id),
                webSearchEnabled: true,
                voiceEnabled: true,
                fileUploadEnabled: true,
                announcement: '',
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch (err) {
          console.error('Failed to initialize user profile:', err);
        }
      } else {
        setProfile(null);
      }
    });

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to global app_config
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'app_config', 'global'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setAppConfig({
            id: d.id,
            enabledModels: Array.isArray(d.enabledModels) ? d.enabledModels : DEFAULT_APP_CONFIG.enabledModels,
            webSearchEnabled: Boolean(d.webSearchEnabled),
            voiceEnabled: Boolean(d.voiceEnabled),
            fileUploadEnabled: Boolean(d.fileUploadEnabled),
            announcement: typeof d.announcement === 'string' ? d.announcement : '',
            updatedAtMs: toMs(d.updatedAt),
          });
        }
      },
      () => {
        // Ignore unconfigured app_config before admin seeds it
      }
    );
    return () => unsub();
  }, []);

  // Subscribe to user-owned Firestore collections when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          const p: UserProfile = {
            userId: d.userId,
            displayName: d.displayName,
            email: d.email,
            avatarUrl: d.avatarUrl,
            locale: d.locale,
            theme: d.theme,
            memoryEnabled: Boolean(d.memoryEnabled),
            status: d.status,
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
          setProfile(p);
          setLocale(p.locale);
          setTheme(p.theme);
          setMemoryEnabled(p.memoryEnabled);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubConvs = onSnapshot(
      query(collection(db, 'conversations'), where('userId', '==', uid)),
      (snap) => {
        const list: Conversation[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            title: d.title,
            modelId: d.modelId,
            status: d.status,
            pinned: Boolean(d.pinned),
            projectId: d.projectId || '',
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setConversations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );

    const unsubProjects = onSnapshot(
      query(collection(db, 'projects'), where('userId', '==', uid)),
      (snap) => {
        const list: Project[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            name: d.name,
            instructions: d.instructions || '',
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setProjects(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
    );

    const unsubMemories = onSnapshot(
      query(collection(db, 'memories'), where('userId', '==', uid)),
      (snap) => {
        const list: MemoryItem[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            memoryText: d.memoryText,
            enabled: Boolean(d.enabled),
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setMemories(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'memories')
    );

    const unsubFiles = onSnapshot(
      query(collection(db, 'files'), where('userId', '==', uid)),
      (snap) => {
        const list: UploadedFileRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            fileName: d.fileName,
            mimeType: d.mimeType,
            sizeBytes: Number(d.sizeBytes || 0),
            extractedPreview: d.extractedPreview || '',
            processingStatus: d.processingStatus,
            conversationId: d.conversationId || '',
            createdAtMs: toMs(d.createdAt),
          };
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFiles(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'files')
    );

    const unsubUsage = onSnapshot(
      query(collection(db, 'usage_logs'), where('userId', '==', uid)),
      (snap) => {
        const list: UsageLogRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            modelId: d.modelId,
            requestType: d.requestType,
            promptTokens: Number(d.promptTokens || 0),
            outputTokens: Number(d.outputTokens || 0),
            status: d.status,
            createdAtMs: toMs(d.createdAt),
          };
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setUsageLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'usage_logs')
    );

    return () => {
      unsubUser();
      unsubConvs();
      unsubProjects();
      unsubMemories();
      unsubFiles();
      unsubUsage();
    };
  }, [authReady, user]);

  // Subscribe to messages of active conversation when signed in
  useEffect(() => {
    if (!authReady || !user || !activeConversationId) return;
    // Skip guest conversations
    const conv = conversations.find((c) => c.id === activeConversationId);
    if (conv && conv.userId === 'guest') return;

    const path = `conversations/${activeConversationId}/messages`;
    const unsub = onSnapshot(
      query(collection(db, path), where('userId', '==', user.uid)),
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            conversationId: d.conversationId,
            userId: d.userId,
            role: d.role,
            content: d.content,
            modelId: d.modelId,
            feedback: d.feedback || 'none',
            attachmentNames: Array.isArray(d.attachmentNames) ? d.attachmentNames : [],
            citations: Array.isArray(d.citations) ? d.citations : [],
            status: d.status,
            createdAtMs: toMs(d.createdAt),
          };
        });
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setMessagesByConv((prev) => ({ ...prev, [activeConversationId]: list }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );

    return () => unsub();
  }, [authReady, user, activeConversationId, conversations]);

  // Subscribe to Admin datasets when verified admin opens Admin Console
  useEffect(() => {
    if (!isAdmin || activeView !== 'admin') return;

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setAdminUsers(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              userId: d.userId,
              displayName: d.displayName,
              email: d.email,
              avatarUrl: d.avatarUrl,
              locale: d.locale,
              theme: d.theme,
              memoryEnabled: Boolean(d.memoryEnabled),
              status: d.status,
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubAudit = onSnapshot(
      collection(db, 'admin_audit_logs'),
      (snap) => {
        const logs = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            adminUserId: d.adminUserId,
            action: d.action,
            targetType: d.targetType,
            targetId: d.targetId,
            createdAtMs: toMs(d.createdAt),
          };
        });
        logs.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAdminAuditLogs(logs);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admin_audit_logs')
    );

    return () => {
      unsubUsers();
      unsubAudit();
    };
  }, [isAdmin, activeView]);

  const visibleModels = useMemo(
    () => getVisibleModels(appConfig.enabledModels),
    [appConfig.enabledModels]
  );

  useEffect(() => {
    if (!visibleModels.some((m) => m.id === selectedModelId)) {
      setSelectedModelId(visibleModels[0].id);
    }
  }, [visibleModels, selectedModelId]);

  const signInWithGoogle = useCallback(async () => {
    setStatusNotice(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setStatusNotice({ type: 'error', text: msg });
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setConversations([]);
    setMessagesByConv({});
    setProjects([]);
    setMemories([]);
    setFiles([]);
    setUsageLogs([]);
    setActiveConversationId(null);
    setActiveView('chat');
  }, []);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (!user) return {};
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  }, [user]);

  const updatePreferences = useCallback(
    async (updates: Partial<{ theme: ThemeMode; locale: SupportedLocale; memoryEnabled: boolean; displayName: string }>) => {
      if (updates.theme) setTheme(updates.theme);
      if (updates.locale) setLocale(updates.locale);
      if (typeof updates.memoryEnabled === 'boolean') setMemoryEnabled(updates.memoryEnabled);

      if (user) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            ...updates,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
    },
    [user]
  );

  const startNewChat = useCallback((projectId = '') => {
    setActiveConversationId(null);
    if (projectId) setActiveProjectId(projectId);
    setActiveView('chat');
    setStatusNotice(null);
  }, []);

  const uploadAndAnalyzeFiles = useCallback(
    async (fileList: FileList | File[]) => {
      if (!appConfig.fileUploadEnabled) {
        setStatusNotice({ type: 'error', text: 'File uploads are currently disabled by administrator.' });
        return;
      }
      const arr = Array.from(fileList).slice(0, 5);
      if (arr.length === 0) return;

      setIsUploadingFiles(true);
      setStatusNotice(null);

      try {
        const formData = new FormData();
        arr.forEach((f) => formData.append('files', f));
        const headers = await getAuthHeaders();

        const res = await fetch('/api/files/analyze', {
          method: 'POST',
          headers,
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) {
          setStatusNotice({ type: 'error', text: data.error || 'Failed to upload files.' });
          return;
        }

        const analyzed = (data.files || []) as PendingAttachment[];
        const ready: PendingAttachment[] = [];
        const errors: string[] = [];

        for (let i = 0; i < analyzed.length; i++) {
          const item = analyzed[i];
          if (item.processingStatus === 'failed') {
            errors.push(item.error || `Failed to process "${item.fileName}".`);
          } else {
            const sourceFile = arr[i];
            const previewUrl =
              item.category === 'image' && sourceFile ? URL.createObjectURL(sourceFile) : undefined;
            ready.push({ ...item, previewObjectUrl: previewUrl });

            if (user) {
              const fileId = makeId('file');
              await setDoc(doc(db, 'files', fileId), {
                id: fileId,
                userId: user.uid,
                fileName: item.fileName,
                mimeType: item.mimeType,
                sizeBytes: item.sizeBytes,
                extractedPreview: item.extractedPreview || '',
                processingStatus: 'ready',
                conversationId: activeConversationId || '',
                createdAt: serverTimestamp(),
              }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `files/${fileId}`));
            } else {
              setFiles((prev) => [
                {
                  id: item.id,
                  userId: 'guest',
                  fileName: item.fileName,
                  mimeType: item.mimeType,
                  sizeBytes: item.sizeBytes,
                  extractedPreview: item.extractedPreview || '',
                  processingStatus: 'ready',
                  conversationId: activeConversationId || '',
                  createdAtMs: Date.now(),
                },
                ...prev,
              ]);
            }
          }
        }

        if (ready.length > 0) {
          setPendingAttachments((prev) => [...prev, ...ready].slice(0, 5));
        }
        if (errors.length > 0) {
          setStatusNotice({ type: 'error', text: errors.join(' ') });
        }
      } catch (err) {
        setStatusNotice({
          type: 'error',
          text: err instanceof Error ? err.message : 'File analysis request failed.',
        });
      } finally {
        setIsUploadingFiles(false);
      }
    },
    [activeConversationId, appConfig.fileUploadEnabled, getAuthHeaders, user]
  );

  const removePendingAttachment = useCallback((id: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewObjectUrl) URL.revokeObjectURL(target.previewObjectUrl);
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const stopGeneration = useCallback(() => {
    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    setIsStreaming(false);
    setStreamingConvId(null);
  }, []);

  const sendMessage = useCallback(
    async (
      rawText: string,
      options?: {
        overrideConvId?: string;
        overrideHistory?: ChatMessage[];
        skipUserInsert?: boolean;
      }
    ) => {
      if (profile?.status === 'suspended') {
        setStatusNotice({ type: 'error', text: 'Your account has been suspended by an administrator.' });
        return;
      }

      const text = rawText.trim();
      const attachmentsToSend = options?.skipUserInsert ? [] : [...pendingAttachments];
      if (!text && attachmentsToSend.length === 0) return;

      const userId = user?.uid || 'guest';
      let convId = options?.overrideConvId ?? activeConversationId;
      const isNewConv = !convId;

      if (!convId) {
        convId = makeId('conv');
        const derivedTitle = (text || attachmentsToSend[0]?.fileName || 'New Chat').slice(0, 72);
        const newConv: Conversation = {
          id: convId,
          userId,
          title: derivedTitle,
          modelId: selectedModelId,
          status: 'active',
          pinned: false,
          projectId: activeProjectId,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };

        if (user) {
          try {
            await setDoc(doc(db, 'conversations', convId), {
              id: convId,
              userId: user.uid,
              title: derivedTitle,
              modelId: selectedModelId,
              status: 'active',
              pinned: false,
              projectId: activeProjectId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}`);
          }
        } else {
          setConversations((prev) => [newConv, ...prev]);
        }
        setActiveConversationId(convId);
      }

      const priorMessages = options?.overrideHistory ?? (messagesByConv[convId] || []);
      const userMsgId = makeId('msg');
      const assistantMsgId = makeId('msg');
      const attachmentNames = attachmentsToSend.map((a) => a.fileName);

      if (!options?.skipUserInsert) {
        const userMsg: ChatMessage = {
          id: userMsgId,
          conversationId: convId,
          userId,
          role: 'user',
          content: text || `Analyze ${attachmentNames.join(', ')}`,
          modelId: selectedModelId,
          feedback: 'none',
          attachmentNames,
          status: 'complete',
          createdAtMs: Date.now(),
        };

        setMessagesByConv((prev) => ({
          ...prev,
          [convId!]: [...priorMessages, userMsg],
        }));

        if (user) {
          try {
            await setDoc(doc(db, `conversations/${convId}/messages`, userMsgId), {
              id: userMsgId,
              conversationId: convId,
              userId: user.uid,
              role: 'user',
              content: userMsg.content,
              modelId: selectedModelId,
              feedback: 'none',
              attachmentNames,
              status: 'complete',
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/messages/${userMsgId}`);
          }
        }
        setPendingAttachments([]);
      }

      // Placeholder streaming assistant message
      const initialAssistant: ChatMessage = {
        id: assistantMsgId,
        conversationId: convId,
        userId,
        role: 'assistant',
        content: '',
        modelId: selectedModelId,
        feedback: 'none',
        citations: [],
        status: 'streaming',
        createdAtMs: Date.now() + 1,
      };

      setMessagesByConv((prev) => ({
        ...prev,
        [convId!]: [...(prev[convId!] || priorMessages), initialAssistant],
      }));

      setIsStreaming(true);
      setStreamingConvId(convId);
      setStatusNotice(null);

      const abortController = new AbortController();
      streamAbortRef.current = abortController;

      const activeProject = projects.find(
        (p) =>
          p.id ===
          (conversations.find((c) => c.id === convId)?.projectId || activeProjectId)
      );
      const activeMemories = memoryEnabled
        ? memories.filter((m) => m.enabled).map((m) => m.memoryText)
        : [];

      let accumulatedText = '';
      let finalCitations: ExportCitation[] = [];
      let finalStatus: 'complete' | 'stopped' | 'error' = 'complete';
      let promptTokens = 0;
      let outputTokens = 0;

      try {
        const headers = {
          'Content-Type': 'application/json',
          ...(await getAuthHeaders()),
        };

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers,
          signal: abortController.signal,
          body: JSON.stringify({
            modelId: selectedModelId,
            locale,
            history: priorMessages.map((m) => ({ role: m.role, content: m.content })),
            message: text || `Please analyze the attached file(s): ${attachmentNames.join(', ')}`,
            attachments: attachmentsToSend.map((a) => ({
              fileName: a.fileName,
              mimeType: a.mimeType,
              category: a.category,
              extractedText: a.extractedText,
              inlineBase64: a.inlineBase64,
            })),
            webSearchEnabled: webSearchActive && appConfig.webSearchEnabled,
            projectName: activeProject?.name,
            projectInstructions: activeProject?.instructions,
            memories: activeMemories,
          }),
        });

        if (!response.ok || !response.body) {
          const errPayload = await response.json().catch(() => ({}));
          throw new Error(errPayload.error || `Request failed (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const block of lines) {
            const dataLine = block
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;

            const payload = JSON.parse(dataLine.slice(6));
            if (payload.type === 'meta' && payload.wasTruncated) {
              setStatusNotice({
                type: 'info',
                text: 'Earlier messages were trimmed to stay within the model context window.',
              });
            } else if (payload.type === 'delta' && payload.text) {
              accumulatedText += payload.text;
              setMessagesByConv((prev) => ({
                ...prev,
                [convId!]: (prev[convId!] || []).map((m) =>
                  m.id === assistantMsgId ? { ...m, content: accumulatedText } : m
                ),
              }));
            } else if (payload.type === 'citations' && Array.isArray(payload.citations)) {
              finalCitations = payload.citations;
              setMessagesByConv((prev) => ({
                ...prev,
                [convId!]: (prev[convId!] || []).map((m) =>
                  m.id === assistantMsgId ? { ...m, citations: finalCitations } : m
                ),
              }));
            } else if (payload.type === 'usage') {
              promptTokens = Number(payload.promptTokens || 0);
              outputTokens = Number(payload.outputTokens || 0);
            } else if (payload.type === 'error') {
              finalStatus = 'error';
              accumulatedText =
                accumulatedText || payload.message || 'An error occurred generating a response.';
              setStatusNotice({ type: 'error', text: payload.message });
            }
          }
        }
      } catch (err) {
        if (abortController.signal.aborted) {
          finalStatus = 'stopped';
          if (!accumulatedText) {
            accumulatedText = '_Generation stopped._';
          }
        } else {
          finalStatus = 'error';
          const errMsg = err instanceof Error ? err.message : 'Unable to connect to BharatAI.';
          accumulatedText = accumulatedText || errMsg;
          setStatusNotice({ type: 'error', text: errMsg });
        }
      } finally {
        setIsStreaming(false);
        setStreamingConvId(null);
        streamAbortRef.current = null;

        setMessagesByConv((prev) => ({
          ...prev,
          [convId!]: (prev[convId!] || []).map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: accumulatedText || 'No response returned.',
                  citations: finalCitations,
                  status: finalStatus,
                }
              : m
          ),
        }));

        if (user) {
          try {
            await setDoc(doc(db, `conversations/${convId}/messages`, assistantMsgId), {
              id: assistantMsgId,
              conversationId: convId,
              userId: user.uid,
              role: 'assistant',
              content: accumulatedText || 'No response returned.',
              modelId: selectedModelId,
              feedback: 'none',
              citations: finalCitations,
              status: finalStatus,
              createdAt: serverTimestamp(),
            });

            if (!isNewConv) {
              await updateDoc(doc(db, 'conversations', convId), {
                modelId: selectedModelId,
                updatedAt: serverTimestamp(),
              });
            }

            const logId = makeId('usage');
            const reqType =
              attachmentsToSend.some((a) => a.category === 'image')
                ? 'vision'
                : attachmentsToSend.length > 0
                ? 'file_analysis'
                : webSearchActive
                ? 'web_search'
                : 'chat';

            await setDoc(doc(db, 'usage_logs', logId), {
              id: logId,
              userId: user.uid,
              modelId: selectedModelId,
              requestType: reqType,
              promptTokens,
              outputTokens,
              status: finalStatus === 'complete' ? 'success' : finalStatus,
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            console.error('Failed saving assistant message:', err);
          }
        } else {
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, updatedAtMs: Date.now() } : c))
          );
        }
      }
    },
    [
      activeConversationId,
      activeProjectId,
      appConfig.webSearchEnabled,
      conversations,
      getAuthHeaders,
      locale,
      memories,
      memoryEnabled,
      messagesByConv,
      pendingAttachments,
      profile?.status,
      projects,
      selectedModelId,
      user,
      webSearchActive,
    ]
  );

  const regenerateLastResponse = useCallback(async () => {
    if (!activeConversationId || isStreaming) return;
    const msgs = messagesByConv[activeConversationId] || [];
    if (msgs.length === 0) return;

    // Find last user message
    let lastUserIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;

    const targetUserMsg = msgs[lastUserIdx];
    const historyBefore = msgs.slice(0, lastUserIdx);
    const msgsToDelete = msgs.slice(lastUserIdx + 1);

    setMessagesByConv((prev) => ({
      ...prev,
      [activeConversationId]: msgs.slice(0, lastUserIdx + 1),
    }));

    if (user && msgsToDelete.length > 0) {
      const batch = writeBatch(db);
      for (const m of msgsToDelete) {
        batch.delete(doc(db, `conversations/${activeConversationId}/messages`, m.id));
      }
      await batch.commit().catch(() => {});
    }

    await sendMessage(targetUserMsg.content, {
      overrideConvId: activeConversationId,
      overrideHistory: historyBefore,
      skipUserInsert: true,
    });
  }, [activeConversationId, isStreaming, messagesByConv, sendMessage, user]);

  const editAndResubmitMessage = useCallback(
    async (messageId: string, newContent: string) => {
      if (!activeConversationId || isStreaming || !newContent.trim()) return;
      const msgs = messagesByConv[activeConversationId] || [];
      const idx = msgs.findIndex((m) => m.id === messageId && m.role === 'user');
      if (idx === -1) return;

      const historyBefore = msgs.slice(0, idx);
      const msgsToDelete = msgs.slice(idx);

      setMessagesByConv((prev) => ({
        ...prev,
        [activeConversationId]: historyBefore,
      }));

      if (user && msgsToDelete.length > 0) {
        const batch = writeBatch(db);
        for (const m of msgsToDelete) {
          batch.delete(doc(db, `conversations/${activeConversationId}/messages`, m.id));
        }
        await batch.commit().catch(() => {});
      }

      await sendMessage(newContent.trim(), {
        overrideConvId: activeConversationId,
        overrideHistory: historyBefore,
      });
    },
    [activeConversationId, isStreaming, messagesByConv, sendMessage, user]
  );

  const setMessageFeedback = useCallback(
    async (convId: string, msgId: string, feedback: 'none' | 'like' | 'dislike') => {
      setMessagesByConv((prev) => ({
        ...prev,
        [convId]: (prev[convId] || []).map((m) => (m.id === msgId ? { ...m, feedback } : m)),
      }));
      if (user) {
        try {
          await updateDoc(doc(db, `conversations/${convId}/messages`, msgId), { feedback });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
        }
      }
    },
    [user]
  );

  const updateConversationMeta = useCallback(
    async (
      convId: string,
      updates: Partial<{ title: string; pinned: boolean; status: 'active' | 'archived'; projectId: string }>
    ) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, ...updates, updatedAtMs: Date.now() } : c))
      );
      if (user) {
        try {
          await updateDoc(doc(db, 'conversations', convId), {
            ...updates,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}`);
        }
      }
    },
    [user]
  );

  const deleteConversation = useCallback(
    async (convId: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
      }
      if (user) {
        try {
          const msgSnap = await getDocs(
            query(collection(db, `conversations/${convId}/messages`), where('userId', '==', user.uid))
          );
          const batch = writeBatch(db);
          msgSnap.docs.forEach((d) => batch.delete(d.ref));
          batch.delete(doc(db, 'conversations', convId));
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `conversations/${convId}`);
        }
      }
    },
    [activeConversationId, user]
  );

  // Projects CRUD
  const createProject = useCallback(
    async (name: string, instructions: string) => {
      const id = makeId('proj');
      const now = Date.now();
      const item: Project = {
        id,
        userId: user?.uid || 'guest',
        name: name.trim(),
        instructions: instructions.trim(),
        createdAtMs: now,
        updatedAtMs: now,
      };
      if (user) {
        try {
          await setDoc(doc(db, 'projects', id), {
            id,
            userId: user.uid,
            name: item.name,
            instructions: item.instructions,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `projects/${id}`);
        }
      } else {
        setProjects((prev) => [item, ...prev]);
      }
      return id;
    },
    [user]
  );

  const updateProject = useCallback(
    async (id: string, name: string, instructions: string) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, name, instructions, updatedAtMs: Date.now() } : p))
      );
      if (user) {
        try {
          await updateDoc(doc(db, 'projects', id), {
            name: name.trim(),
            instructions: instructions.trim(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `projects/${id}`);
        }
      }
    },
    [user]
  );

  const deleteProject = useCallback(
    async (id: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== id));
      if (activeProjectId === id) setActiveProjectId('');
      if (user) {
        try {
          await deleteDoc(doc(db, 'projects', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `projects/${id}`);
        }
      }
    },
    [activeProjectId, user]
  );

  // Memories CRUD
  const addMemory = useCallback(
    async (memoryText: string) => {
      const id = makeId('mem');
      const clean = memoryText.trim();
      if (!clean) return;
      if (user) {
        try {
          await setDoc(doc(db, 'memories', id), {
            id,
            userId: user.uid,
            memoryText: clean,
            enabled: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `memories/${id}`);
        }
      } else {
        setMemories((prev) => [
          { id, userId: 'guest', memoryText: clean, enabled: true, createdAtMs: Date.now(), updatedAtMs: Date.now() },
          ...prev,
        ]);
      }
    },
    [user]
  );

  const updateMemory = useCallback(
    async (id: string, updates: Partial<{ memoryText: string; enabled: boolean }>) => {
      setMemories((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...updates, updatedAtMs: Date.now() } : m))
      );
      if (user) {
        try {
          await updateDoc(doc(db, 'memories', id), {
            ...updates,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `memories/${id}`);
        }
      }
    },
    [user]
  );

  const deleteMemory = useCallback(
    async (id: string) => {
      setMemories((prev) => prev.filter((m) => m.id !== id));
      if (user) {
        try {
          await deleteDoc(doc(db, 'memories', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `memories/${id}`);
        }
      }
    },
    [user]
  );

  const deleteFileRecord = useCallback(
    async (id: string) => {
      setFiles((prev) => prev.filter((f) => f.id !== id));
      if (user) {
        try {
          await deleteDoc(doc(db, 'files', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `files/${id}`);
        }
      }
    },
    [user]
  );

  // Share Link
  const createShareLink = useCallback(
    async (convId: string) => {
      const conv = conversations.find((c) => c.id === convId);
      const msgs = messagesByConv[convId] || [];
      if (!conv) return null;

      if (!user) {
        setStatusNotice({
          type: 'info',
          text: 'Sign in with Google to create persistent shareable conversation links.',
        });
        return null;
      }

      const shareToken = makeId('share');
      const snapshotText = JSON.stringify(
        msgs.map((m) => ({
          role: m.role,
          content: m.content,
          citations: m.citations || [],
        }))
      );

      try {
        await setDoc(doc(db, 'shared_conversations', shareToken), {
          shareToken,
          conversationId: convId,
          userId: user.uid,
          title: conv.title,
          snapshotText,
          revoked: false,
          createdAt: serverTimestamp(),
        });
        const url = `${window.location.origin}/?share=${shareToken}`;
        setShareModalUrl(url);
        return url;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `shared_conversations/${shareToken}`);
      }
    },
    [conversations, messagesByConv, user]
  );

  // Admin Console Mutations
  const updateAppConfigAdmin = useCallback(
    async (
      updates: Partial<{
        enabledModels: string[];
        webSearchEnabled: boolean;
        voiceEnabled: boolean;
        fileUploadEnabled: boolean;
        announcement: string;
      }>,
      auditAction: string
    ) => {
      if (!isAdmin || !user) return;
      const next = { ...appConfig, ...updates, updatedAtMs: Date.now() };
      setAppConfig(next);

      try {
        await setDoc(doc(db, 'app_config', 'global'), {
          id: 'global',
          enabledModels: next.enabledModels,
          webSearchEnabled: next.webSearchEnabled,
          voiceEnabled: next.voiceEnabled,
          fileUploadEnabled: next.fileUploadEnabled,
          announcement: next.announcement,
          updatedAt: serverTimestamp(),
        });

        const logId = makeId('audit');
        await setDoc(doc(db, 'admin_audit_logs', logId), {
          id: logId,
          adminUserId: user.uid,
          action: auditAction,
          targetType: 'app_config',
          targetId: 'global',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'app_config/global');
      }
    },
    [appConfig, isAdmin, user]
  );

  const toggleUserStatusAdmin = useCallback(
    async (targetUserId: string, nextStatus: 'active' | 'suspended') => {
      if (!isAdmin || !user) return;
      try {
        await updateDoc(doc(db, 'users', targetUserId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        const logId = makeId('audit');
        await setDoc(doc(db, 'admin_audit_logs', logId), {
          id: logId,
          adminUserId: user.uid,
          action: `Set user status to ${nextStatus}`,
          targetType: 'user',
          targetId: targetUserId,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${targetUserId}`);
      }
    },
    [isAdmin, user]
  );

  return {
    authReady,
    user,
    profile,
    isAdmin,
    theme,
    locale,
    activeView,
    setActiveView,
    searchQuery,
    setSearchQuery,
    selectedModelId,
    setSelectedModelId,
    visibleModels,
    webSearchActive,
    setWebSearchActive,
    conversations,
    activeConversationId,
    setActiveConversationId,
    messagesByConv,
    projects,
    activeProjectId,
    setActiveProjectId,
    memories,
    memoryEnabled,
    files,
    usageLogs,
    appConfig,
    adminUsers,
    adminAuditLogs,
    sharedView,
    setSharedView,
    shareModalUrl,
    setShareModalUrl,
    isStreaming,
    streamingConvId,
    statusNotice,
    setStatusNotice,
    pendingAttachments,
    isUploadingFiles,
    signInWithGoogle,
    signOutUser,
    updatePreferences,
    startNewChat,
    uploadAndAnalyzeFiles,
    removePendingAttachment,
    sendMessage,
    stopGeneration,
    regenerateLastResponse,
    editAndResubmitMessage,
    setMessageFeedback,
    updateConversationMeta,
    deleteConversation,
    createProject,
    updateProject,
    deleteProject,
    addMemory,
    updateMemory,
    deleteMemory,
    deleteFileRecord,
    createShareLink,
    updateAppConfigAdmin,
    toggleUserStatusAdmin,
  };
}
