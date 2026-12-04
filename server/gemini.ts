import { GoogleGenAI, ThinkingLevel, type Part, type Content } from '@google/genai';
import {
  buildSystemInstruction,
  getModelById,
  trimConversationHistory,
  type ChatTurnInput,
  type ExportCitation,
  type SupportedLocale,
} from '../src/utils/bharatai-logic.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 30000,
      retryOptions: {
        attempts: 2,
        initialDelay: 0.4,
        maxDelay: 1.5,
        expBase: 2.0,
        httpStatusCodes: [408, 500, 502, 503, 504],
      },
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface StreamChatAttachmentInput {
  fileName: string;
  mimeType: string;
  category: 'image' | 'pdf' | 'text' | 'docx' | 'xlsx';
  extractedText?: string;
  inlineBase64?: string;
}

export interface StreamChatRequest {
  modelId: string;
  locale: SupportedLocale;
  history: ChatTurnInput[];
  message: string;
  attachments?: StreamChatAttachmentInput[];
  webSearchEnabled?: boolean;
  projectName?: string;
  projectInstructions?: string;
  memories?: string[];
  signal?: AbortSignal;
}

export type StreamEvent =
  | { type: 'meta'; modelId: string; providerModelId: string; wasTruncated: boolean }
  | { type: 'delta'; text: string }
  | { type: 'citations'; citations: ExportCitation[] }
  | { type: 'usage'; promptTokens: number; outputTokens: number }
  | { type: 'done' }
  | { type: 'error'; message: string; code: string };

export function formatGeminiError(
  error: unknown,
  options?: { webSearchEnabled?: boolean }
): {
  message: string;
  code: string;
  status: number;
} {
  console.error('Gemini API error:', error);
  const raw = error instanceof Error ? error.message : String(error);
  const causeMsg =
    error instanceof Error && error.cause
      ? error.cause instanceof Error
        ? error.cause.message
        : String(error.cause)
      : '';
  const combined = `${raw} ${causeMsg}`.trim();
  const statusProp =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : NaN;

  if (combined.includes('GEMINI_API_KEY is not configured')) {
    return {
      code: 'NOT_CONFIGURED',
      status: 503,
      message: 'AI provider key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (
    statusProp === 403 ||
    combined.includes('API_KEY_INVALID') ||
    combined.includes('PERMISSION_DENIED') ||
    combined.includes('403')
  ) {
    return {
      code: 'AUTH_ERROR',
      status: 403,
      message: 'AI provider authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (
    statusProp === 429 ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    combined.includes('429')
  ) {
    return {
      code: 'QUOTA_EXHAUSTED',
      status: 429,
      message: options?.webSearchEnabled
        ? 'Rate limit or search grounding quota reached for the AI provider. Try disabling Search Web or upgrading your key in Settings > Secrets.'
        : 'Rate limit or quota reached for the AI provider. Please wait a moment and try again.',
    };
  }
  if (
    statusProp === 404 ||
    combined.includes('NOT_FOUND') ||
    combined.includes('404')
  ) {
    return {
      code: 'MODEL_UNAVAILABLE',
      status: 404,
      message: 'The selected AI model is currently unavailable. Please switch models and try again.',
    };
  }
  if (combined.includes('abort') || combined.includes('AbortError')) {
    return {
      code: 'ABORTED',
      status: 499,
      message: 'Response generation was stopped.',
    };
  }
  if (statusProp === 400 || combined.includes('INVALID_ARGUMENT')) {
    return {
      code: 'INVALID_REQUEST',
      status: 400,
      message: 'The AI request could not be processed. Please adjust your prompt or attachments and try again.',
    };
  }
  if (
    statusProp === 503 ||
    statusProp === 500 ||
    statusProp === 502 ||
    statusProp === 504 ||
    combined.includes('UNAVAILABLE') ||
    combined.includes('INTERNAL') ||
    combined.includes('DEADLINE_EXCEEDED') ||
    combined.includes('fetch failed') ||
    combined.includes('ECONNRESET') ||
    combined.includes('ETIMEDOUT') ||
    combined.includes('ENOTFOUND') ||
    combined.includes('503') ||
    combined.includes('500')
  ) {
    return {
      code: 'SERVICE_UNAVAILABLE',
      status: 503,
      message: 'The AI service is temporarily experiencing high demand. Please try again in a few seconds.',
    };
  }
  return {
    code: 'PROVIDER_ERROR',
    status: 502,
    message: 'Unable to complete the AI request right now. Please try again shortly.',
  };
}

export async function* streamBharatChat(
  input: StreamChatRequest
): AsyncGenerator<StreamEvent, void, unknown> {
  const modelDef = getModelById(input.modelId);

  const trimmed = trimConversationHistory(input.history, modelDef.maxContextChars);
  const systemInstruction = buildSystemInstruction({
    locale: input.locale,
    projectName: input.projectName,
    projectInstructions: input.projectInstructions,
    memories: input.memories,
    webSearchActive: Boolean(input.webSearchEnabled && modelDef.supportsSearch),
  });

  const contents: Content[] = trimmed.turns.map((turn) => ({
    role: turn.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: turn.content }],
  }));

  const currentParts: Part[] = [];
  if (input.attachments && input.attachments.length > 0) {
    for (const att of input.attachments) {
      if ((att.category === 'image' || att.category === 'pdf') && att.inlineBase64) {
        currentParts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.inlineBase64,
          },
        });
      } else if (att.extractedText) {
        currentParts.push({
          text: `[Attached file: ${att.fileName}]\n\`\`\`\n${att.extractedText}\n\`\`\``,
        });
      }
    }
  }
  currentParts.push({ text: input.message });
  contents.push({ role: 'user', parts: currentParts });

  const candidateModels: Array<'gemini-4-hydrogen' | 'gemini-3.1-flash-lite'> =
    modelDef.providerModelId === 'gemini-4-hydrogen' && !input.webSearchEnabled
      ? ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
      : [modelDef.providerModelId];

  for (let i = 0; i < candidateModels.length; i++) {
    const targetModel = candidateModels[i];
    const isLastCandidate = i === candidateModels.length - 1;
    let emittedAnyDelta = false;

    const config: Record<string, unknown> = {
      systemInstruction,
    };

    if (input.signal) {
      config.abortSignal = input.signal;
    }

    if (targetModel === 'gemini-4-hydrogen' && modelDef.reasoningPreset === 'deep') {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
    }

    if (input.webSearchEnabled && modelDef.supportsSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    if (i === 0) {
      yield {
        type: 'meta',
        modelId: modelDef.id,
        providerModelId: targetModel,
        wasTruncated: trimmed.wasTruncated,
      };
    }

    try {
      const ai = getGeminiClient();
      const stream = await ai.models.generateContentStream({
        model: targetModel,
        contents,
        config,
      });

      const citationMap = new Map<string, ExportCitation>();
      let promptTokens = 0;
      let outputTokens = 0;

      for await (const chunk of stream) {
        if (input.signal?.aborted) {
          return;
        }

        if (chunk.text) {
          emittedAnyDelta = true;
          yield { type: 'delta', text: chunk.text };
        }

        const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks)) {
          for (const gChunk of groundingChunks) {
            const uri = gChunk?.web?.uri;
            const title = gChunk?.web?.title;
            if (uri && (uri.startsWith('https://') || uri.startsWith('http://'))) {
              citationMap.set(uri, { title: title || uri, uri });
            }
          }
        }

        if (chunk.usageMetadata) {
          promptTokens = chunk.usageMetadata.promptTokenCount ?? promptTokens;
          outputTokens = chunk.usageMetadata.candidatesTokenCount ?? outputTokens;
        }
      }

      if (citationMap.size > 0) {
        yield { type: 'citations', citations: Array.from(citationMap.values()) };
      }

      yield { type: 'usage', promptTokens, outputTokens };
      yield { type: 'done' };
      return;
    } catch (error) {
      if (input.signal?.aborted) {
        return;
      }
      const formatted = formatGeminiError(error, {
        webSearchEnabled: Boolean(input.webSearchEnabled),
      });
      const canFailover =
        !emittedAnyDelta &&
        !isLastCandidate &&
        (formatted.code === 'QUOTA_EXHAUSTED' || formatted.code === 'SERVICE_UNAVAILABLE');
      if (canFailover) {
        continue;
      }
      yield { type: 'error', message: formatted.message, code: formatted.code };
      return;
    }
  }
}

export async function runWebSearchQuery(query: string, locale: SupportedLocale) {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: query,
    config: {
      systemInstruction: buildSystemInstruction({
        locale,
        webSearchActive: true,
      }),
      tools: [{ googleSearch: {} }],
    },
  });

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const citations: ExportCitation[] = [];
  const seen = new Set<string>();
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (uri && !seen.has(uri) && (uri.startsWith('https://') || uri.startsWith('http://'))) {
      seen.add(uri);
      citations.push({ title: title || uri, uri });
    }
  }

  return {
    answer: response.text || '',
    citations,
  };
}
