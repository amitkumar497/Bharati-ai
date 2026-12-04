import 'dotenv/config';
import dns from 'node:dns';
dns.setDefaultResultOrder('ipv4first');
import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import {
  MODEL_CATALOG,
  MAX_FILE_SIZE_BYTES,
  createSlidingWindowLimiter,
  type SupportedLocale,
} from '../src/utils/bharatai-logic.ts';
import { analyzeUploadedFile } from './files.ts';
import { formatGeminiError, runWebSearchQuery, streamBharatChat } from './gemini.ts';

if (!getApps().length) {
  const projectId = process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
  initializeApp(projectId ? { projectId } : undefined);
}

const adminAuth = getAuth();

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

const guestLimiter = createSlidingWindowLimiter(15, 60_000);
const userLimiter = createSlidingWindowLimiter(60, 60_000);

async function authenticateRequest(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (authHeader) {
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Invalid authorization header format.' });
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return res.status(401).json({ error: 'Missing authentication token.' });
    }
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      req.authUser = decoded;
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  }

  return next();
}

function enforceRateLimit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const key = req.authUser?.uid || req.ip || 'anonymous';
  const limiter = req.authUser ? userLimiter : guestLimiter;
  const check = limiter(key);
  if (!check.allowed) {
    return res.status(429).json({
      error: 'Too many requests. Please wait a few seconds before sending another message.',
      retryAfterMs: check.retryAfterMs,
    });
  }
  return next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 5,
  },
});

export function createApiApp(): Express {
  const app = express();

  app.set('trust proxy', true);
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get('/api/models', (_req, res) => {
    res.json({ models: MODEL_CATALOG });
  });

  app.post(
    '/api/files/analyze',
    authenticateRequest,
    enforceRateLimit,
    (req, res, next) => {
      upload.array('files', 5)(req, res, (err) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
              error: 'One or more files exceed the 10 MB maximum upload limit.',
            });
          }
          return res.status(400).json({ error: err.message || 'File upload failed.' });
        }
        next();
      });
    },
    async (req: AuthenticatedRequest, res: Response) => {
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        return res.status(400).json({ error: 'No files were attached to the request.' });
      }

      const analyzed = await Promise.all(
        files.map((file, idx) =>
          analyzeUploadedFile(file, `file_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`)
        )
      );

      res.json({ files: analyzed });
    }
  );

  app.post(
    '/api/search',
    authenticateRequest,
    enforceRateLimit,
    async (req: AuthenticatedRequest, res: Response) => {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      const locale: SupportedLocale =
        req.body?.locale === 'hi' || req.body?.locale === 'hinglish' ? req.body.locale : 'en';

      if (!query || query.length > 1000) {
        return res.status(400).json({ error: 'Search query must be between 1 and 1000 characters.' });
      }

      try {
        const result = await runWebSearchQuery(query, locale);
        res.json(result);
      } catch (error) {
        const formatted = formatGeminiError(error);
        res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
      }
    }
  );

  app.post(
    '/api/chat',
    authenticateRequest,
    enforceRateLimit,
    async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body || {};
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const modelId = typeof body.modelId === 'string' ? body.modelId : 'bharatai-fast';
      const locale: SupportedLocale =
        body.locale === 'hi' || body.locale === 'hinglish' ? body.locale : 'en';
      const webSearchEnabled = Boolean(body.webSearchEnabled);
      const projectName = typeof body.projectName === 'string' ? body.projectName.slice(0, 120) : undefined;
      const projectInstructions =
        typeof body.projectInstructions === 'string' ? body.projectInstructions.slice(0, 4000) : undefined;

      const history = Array.isArray(body.history)
        ? body.history
            .filter(
              (item: unknown): item is { role: 'user' | 'assistant'; content: string } =>
                typeof item === 'object' &&
                item !== null &&
                ((item as { role?: unknown }).role === 'user' ||
                  (item as { role?: unknown }).role === 'assistant') &&
                typeof (item as { content?: unknown }).content === 'string'
            )
            .slice(-40)
        : [];

      const attachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 5) : [];
      const memories = Array.isArray(body.memories)
        ? body.memories.filter((m: unknown): m is string => typeof m === 'string').slice(0, 20)
        : [];

      if (!message && attachments.length === 0) {
        return res.status(400).json({ error: 'Message or attachment is required.' });
      }
      if (message.length > 32000) {
        return res.status(400).json({ error: 'Message exceeds the maximum length of 32,000 characters.' });
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const abortController = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });

      try {
        for await (const event of streamBharatChat({
          modelId,
          locale,
          history,
          message: message || 'Please analyze the attached file(s).',
          attachments,
          webSearchEnabled,
          projectName,
          projectInstructions,
          memories,
          signal: abortController.signal,
        })) {
          if (abortController.signal.aborted) break;
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      } catch (error) {
        const formatted = formatGeminiError(error);
        if (!abortController.signal.aborted) {
          res.write(`data: ${JSON.stringify({ type: 'error', message: formatted.message, code: formatted.code })}\n\n`);
        }
      } finally {
        res.end();
      }
    }
  );

  return app;
}
