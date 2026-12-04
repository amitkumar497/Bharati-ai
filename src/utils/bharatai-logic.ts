export type SupportedLocale = 'en' | 'hi' | 'hinglish';
export type ThemeMode = 'light' | 'dark';
export type ReasoningPreset = 'fast' | 'balanced' | 'deep';

export interface AIModelDefinition {
  id: string;
  providerId: 'gemini';
  displayName: string;
  shortLabel: string;
  description: string;
  reasoningPreset: ReasoningPreset;
  providerModelId: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
  supportsVision: boolean;
  supportsSearch: boolean;
  supportsFiles: boolean;
  maxContextChars: number;
  enabledByDefault: boolean;
}

export const MODEL_CATALOG: AIModelDefinition[] = [
  {
    id: 'bharatai-fast',
    providerId: 'gemini',
    displayName: 'BharatAI Fast (Gemini 4 Hydrogen)',
    shortLabel: 'BharatAI Fast',
    description: 'Low-latency everyday assistant for Hindi, English, Hinglish, coding & files.',
    reasoningPreset: 'balanced',
    providerModelId: 'gemini-4-hydrogen',
    supportsVision: true,
    supportsSearch: true,
    supportsFiles: true,
    maxContextChars: 48000,
    enabledByDefault: true,
  },
  {
    id: 'bharatai-deep',
    providerId: 'gemini',
    displayName: 'BharatAI Deep Think (Gemini 4 Hydrogen)',
    shortLabel: 'Deep Think',
    description: 'Extended reasoning depth for architecture, STEM, debugging & multi-doc analysis.',
    reasoningPreset: 'deep',
    providerModelId: 'gemini-4-hydrogen',
    supportsVision: true,
    supportsSearch: true,
    supportsFiles: true,
    maxContextChars: 64000,
    enabledByDefault: true,
  },
  {
    id: 'bharatai-lite',
    providerId: 'gemini',
    displayName: 'BharatAI Lite (Gemini 3.1 Flash Lite)',
    shortLabel: 'BharatAI Lite',
    description: 'Ultra-lightweight model for instant translations, quick Q&A & summaries.',
    reasoningPreset: 'fast',
    providerModelId: 'gemini-3.1-flash-lite',
    supportsVision: true,
    supportsSearch: true,
    supportsFiles: true,
    maxContextChars: 32000,
    enabledByDefault: true,
  },
];

export function getModelById(modelId: string): AIModelDefinition {
  return MODEL_CATALOG.find((m) => m.id === modelId) ?? MODEL_CATALOG[0];
}

export function getVisibleModels(enabledIds?: string[]): AIModelDefinition[] {
  if (!enabledIds || enabledIds.length === 0) {
    return MODEL_CATALOG.filter((m) => m.enabledByDefault);
  }
  const filtered = MODEL_CATALOG.filter((m) => enabledIds.includes(m.id));
  return filtered.length > 0 ? filtered : [MODEL_CATALOG[0]];
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface TrimmedHistoryResult {
  turns: ChatTurnInput[];
  wasTruncated: boolean;
  totalChars: number;
}

export function trimConversationHistory(
  turns: ChatTurnInput[],
  maxChars: number
): TrimmedHistoryResult {
  if (maxChars <= 0 || turns.length === 0) {
    return { turns: [], wasTruncated: turns.length > 0, totalChars: 0 };
  }

  const kept: ChatTurnInput[] = [];
  let runningChars = 0;

  for (let i = turns.length - 1; i >= 0; i--) {
    const turn = turns[i];
    const len = turn.content.length;
    if (kept.length === 0 && len > maxChars) {
      kept.unshift({
        role: turn.role,
        content: turn.content.slice(0, maxChars),
      });
      runningChars = maxChars;
      break;
    }
    if (runningChars + len > maxChars) {
      return {
        turns: kept,
        wasTruncated: true,
        totalChars: runningChars,
      };
    }
    kept.unshift(turn);
    runningChars += len;
  }

  return {
    turns: kept,
    wasTruncated: kept.length < turns.length,
    totalChars: runningChars,
  };
}

export interface SystemInstructionOptions {
  locale: SupportedLocale;
  projectName?: string;
  projectInstructions?: string;
  memories?: string[];
  webSearchActive?: boolean;
}

export function buildSystemInstruction(opts: SystemInstructionOptions): string {
  const localeGuidance =
    opts.locale === 'hi'
      ? 'Respond primarily in clear, natural Hindi (Devanagari script) unless the user writes in another language or explicitly requests English/code.'
      : opts.locale === 'hinglish'
      ? 'Respond in natural, conversational Hinglish (Romanized Hindi blended smoothly with English) matching Indian everyday usage, keeping technical/code terms in English.'
      : 'Respond in clear, concise, helpful English, adapting smoothly if the user writes in Hindi, Hinglish, or any Indian regional language.';

  const parts: string[] = [
    'You are BharatAI, a reliable, accurate, multilingual AI conversational assistant built for Indian users.',
    localeGuidance,
    'Format responses with clean Markdown (headings, lists, tables, mathematical notation in LaTeX $...$ or $$...$$, and fenced code blocks with language tags).',
    'Never fabricate citations, file contents, or facts. If you are uncertain or if a file extraction failed, state that clearly.',
  ];

  if (opts.webSearchActive) {
    parts.push(
      'Web search grounding is enabled for this turn. Base factual and recent claims on the retrieved search results.'
    );
  }

  if (opts.projectInstructions && opts.projectInstructions.trim()) {
    parts.push(
      `Active Project Context (${opts.projectName || 'Project'}):\n${opts.projectInstructions.trim().slice(0, 4000)}`
    );
  }

  if (opts.memories && opts.memories.length > 0) {
    const formatted = opts.memories
      .map((m) => `- ${m.trim()}`)
      .filter((m) => m.length > 2)
      .slice(0, 20)
      .join('\n');
    if (formatted) {
      parts.push(`User Saved Memories (opt-in):\n${formatted}`);
    }
  }

  return parts.join('\n\n');
}

export const ALLOWED_FILE_EXTENSIONS = [
  'pdf',
  'txt',
  'docx',
  'csv',
  'xlsx',
  'png',
  'jpg',
  'jpeg',
  'webp',
] as const;

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  category?: 'image' | 'pdf' | 'text' | 'docx' | 'xlsx';
}

export function validateUploadFile(
  fileName: string,
  mimeType: string,
  sizeBytes: number
): FileValidationResult {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();

  if (sizeBytes <= 0) {
    return { valid: false, error: `"${fileName}" is empty (0 bytes).` };
  }
  if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `"${fileName}" exceeds the 10 MB limit (${formatBytes(sizeBytes)}).`,
    };
  }

  const extAllowed = (ALLOWED_FILE_EXTENSIONS as readonly string[]).includes(ext);
  const mimeAllowed = ALLOWED_MIME_TYPES.has(normalizedMime);

  if (!extAllowed && !mimeAllowed) {
    return {
      valid: false,
      error: `Unsupported file type "${ext || normalizedMime}". Supported: PDF, TXT, DOCX, CSV, XLSX, PNG, JPG, WEBP.`,
    };
  }

  if (normalizedMime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return { valid: true, category: 'image' };
  }
  if (normalizedMime === 'application/pdf' || ext === 'pdf') {
    return { valid: true, category: 'pdf' };
  }
  if (ext === 'docx' || normalizedMime.includes('wordprocessingml')) {
    return { valid: true, category: 'docx' };
  }
  if (ext === 'xlsx' || normalizedMime.includes('spreadsheetml')) {
    return { valid: true, category: 'xlsx' };
  }
  return { valid: true, category: 'text' };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface ConversationSummary {
  id: string;
  title: string;
  status: 'active' | 'archived';
  pinned: boolean;
  projectId: string;
  updatedAtMs: number;
  previewText?: string;
}

export function filterAndSortConversations<T extends ConversationSummary>(
  items: T[],
  options: {
    status?: 'active' | 'archived';
    query?: string;
    projectId?: string;
  }
): T[] {
  const q = (options.query || '').trim().toLowerCase();
  return items
    .filter((item) => {
      if (options.status && item.status !== options.status) return false;
      if (options.projectId && item.projectId !== options.projectId) return false;
      if (q) {
        const hay = `${item.title} ${item.previewText || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAtMs - a.updatedAtMs;
    });
}

export interface ExportCitation {
  title: string;
  uri: string;
}

export interface ExportMessage {
  role: 'user' | 'assistant';
  content: string;
  modelId?: string;
  citations?: ExportCitation[];
  createdAtIso?: string;
}

export function exportConversationMarkdown(
  title: string,
  messages: ExportMessage[]
): string {
  const lines: string[] = [
    `# ${title || 'BharatAI Conversation'}`,
    '',
    `Exported from BharatAI · ${new Date().toISOString()}`,
    '',
    '---',
    '',
  ];

  for (const msg of messages) {
    const label = msg.role === 'user' ? 'User' : `BharatAI (${msg.modelId || 'assistant'})`;
    lines.push(`### ${label}`);
    lines.push('');
    lines.push(msg.content);
    if (msg.citations && msg.citations.length > 0) {
      lines.push('');
      lines.push('**Sources:**');
      for (const c of msg.citations) {
        lines.push(`- [${c.title || c.uri}](${c.uri})`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function exportConversationJson(
  id: string,
  title: string,
  messages: ExportMessage[]
): string {
  return JSON.stringify(
    {
      id,
      title,
      exportedAt: new Date().toISOString(),
      messages,
    },
    null,
    2
  );
}

export function createSlidingWindowLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return function checkLimit(key: string, now = Date.now()): { allowed: boolean; retryAfterMs: number } {
    const timestamps = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (timestamps.length >= maxRequests) {
      const oldest = timestamps[0];
      hits.set(key, timestamps);
      return { allowed: false, retryAfterMs: Math.max(0, windowMs - (now - oldest)) };
    }
    timestamps.push(now);
    hits.set(key, timestamps);
    return { allowed: true, retryAfterMs: 0 };
  };
}
