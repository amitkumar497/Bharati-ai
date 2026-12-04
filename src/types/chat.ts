import type { ExportCitation, SupportedLocale, ThemeMode } from '../utils/bharatai-logic';

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  avatarUrl?: string;
  locale: SupportedLocale;
  theme: ThemeMode;
  memoryEnabled: boolean;
  status: 'active' | 'suspended';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  instructions: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  modelId: string;
  status: 'active' | 'archived';
  pinned: boolean;
  projectId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: string;
  feedback: 'none' | 'like' | 'dislike';
  attachmentNames?: string[];
  citations?: ExportCitation[];
  status: 'streaming' | 'complete' | 'stopped' | 'error';
  createdAtMs: number;
}

export interface MemoryItem {
  id: string;
  userId: string;
  memoryText: string;
  enabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UploadedFileRecord {
  id: string;
  userId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractedPreview: string;
  processingStatus: 'ready' | 'failed';
  conversationId: string;
  createdAtMs: number;
}

export interface PendingAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: 'image' | 'pdf' | 'text' | 'docx' | 'xlsx';
  processingStatus: 'ready' | 'failed';
  extractedText?: string;
  extractedPreview: string;
  inlineBase64?: string;
  previewObjectUrl?: string;
  error?: string;
}

export interface SharedConversation {
  shareToken: string;
  conversationId: string;
  userId: string;
  title: string;
  snapshotText: string;
  revoked: boolean;
  createdAtMs: number;
}

export interface UsageLogRecord {
  id: string;
  userId: string;
  modelId: string;
  requestType: 'chat' | 'web_search' | 'file_analysis' | 'vision';
  promptTokens: number;
  outputTokens: number;
  status: 'success' | 'error' | 'stopped';
  createdAtMs: number;
}

export interface AppConfig {
  id: string;
  enabledModels: string[];
  webSearchEnabled: boolean;
  voiceEnabled: boolean;
  fileUploadEnabled: boolean;
  announcement: string;
  updatedAtMs: number;
}

export interface AdminAuditLogRecord {
  id: string;
  adminUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  createdAtMs: number;
}

export type ActiveNavView = 'chat' | 'projects' | 'library' | 'archived' | 'admin';
