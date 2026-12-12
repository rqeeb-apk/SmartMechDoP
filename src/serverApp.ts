import express, { Request, Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import { streamText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import dotenv from 'dotenv';
import zlib from 'zlib';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SEEDED_ACTIVATION_CODES } from './data/activationCodesSeed.ts';

dotenv.config();

const getServerSupabase = (): SupabaseClient | null => {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (
    !url ||
    !key ||
    !/^https?:\/\/.+/i.test(url) ||
    url.includes('your-project-id.supabase.co') ||
    key === 'your_supabase_anon_key_here'
  ) {
    return null;
  }
  return createClient(url, key);
};

const app = express();

app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// ==========================================
// SERVER-SIDE GEMINI KEY POOL & FAILOVER ENGINE
// ==========================================
type AiKeyRole = 'primary' | 'backup';
type AiKeyMode = 'auto_failover' | 'force_backup';

interface AiKeyCandidate {
  role: AiKeyRole;
  apiKey: string;
  source: 'env' | 'dashboard';
}

let runtimeBackupApiKey: string | null = null;
let aiKeyMode: AiKeyMode = 'auto_failover';

const aiKeyStats = {
  currentlyServingWith: 'primary' as AiKeyRole | 'none',
  failoverCount: 0,
  lastFailoverAt: null as string | null,
  lastPrimaryError: null as { message: string; at: string } | null,
  lastBackupError: null as { message: string; at: string } | null,
  backupAddedAt: null as string | null,
  backupVerifiedAt: null as string | null,
};

const geminiClientCache = new Map<string, GoogleGenAI>();

function getPrimaryApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || '').trim();
  return key || null;
}

function getBackupApiKeyInfo(): { apiKey: string | null; source: 'dashboard' | 'env' | 'none' } {
  if (runtimeBackupApiKey && runtimeBackupApiKey.trim()) {
    return { apiKey: runtimeBackupApiKey.trim(), source: 'dashboard' };
  }
  const envBackup = (process.env.GEMINI_BACKUP_API_KEY || '').trim();
  if (envBackup) {
    return { apiKey: envBackup, source: 'env' };
  }
  return { apiKey: null, source: 'none' };
}

function maskApiKeyPreview(key: string | null): string | null {
  if (!key) return null;
  const trimmed = key.trim();
  if (trimmed.length <= 10) return '••••' + trimmed.slice(-4);
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}

function sanitizeAiErrorMessage(raw: string): string {
  let cleaned = String(raw || 'خطأ غير معروف');
  const primary = getPrimaryApiKey();
  const backup = getBackupApiKeyInfo().apiKey;
  if (primary && cleaned.includes(primary)) {
    cleaned = cleaned.split(primary).join('[PRIMARY_KEY]');
  }
  if (backup && cleaned.includes(backup)) {
    cleaned = cleaned.split(backup).join('[BACKUP_KEY]');
  }
  // Redact any Google AIza... pattern accidentally echoed by upstream errors
  cleaned = cleaned.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]');
  return cleaned;
}

function getOrderedApiKeyCandidates(): AiKeyCandidate[] {
  const primary = getPrimaryApiKey();
  const backupInfo = getBackupApiKeyInfo();
  const list: AiKeyCandidate[] = [];

  if (aiKeyMode === 'force_backup' && backupInfo.apiKey) {
    list.push({ role: 'backup', apiKey: backupInfo.apiKey, source: backupInfo.source === 'dashboard' ? 'dashboard' : 'env' });
    if (primary && primary !== backupInfo.apiKey) {
      list.push({ role: 'primary', apiKey: primary, source: 'env' });
    }
    return list;
  }

  if (primary) {
    list.push({ role: 'primary', apiKey: primary, source: 'env' });
  }
  if (backupInfo.apiKey && backupInfo.apiKey !== primary) {
    list.push({
      role: 'backup',
      apiKey: backupInfo.apiKey,
      source: backupInfo.source === 'dashboard' ? 'dashboard' : 'env',
    });
  }
  return list;
}

function getClientForKey(apiKey: string, tts = false): GoogleGenAI {
  const cacheKey = `${tts ? 'v1beta' : 'v1'}:${apiKey}`;
  const cached = geminiClientCache.get(cacheKey);
  if (cached) return cached;

  const client = new GoogleGenAI({
    apiKey,
    ...(tts ? { apiVersion: 'v1beta' } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  if (geminiClientCache.size > 16) {
    const firstKey = geminiClientCache.keys().next().value;
    if (firstKey) geminiClientCache.delete(firstKey);
  }
  geminiClientCache.set(cacheKey, client);
  return client;
}

function getAiKeysPublicStatus() {
  const primary = getPrimaryApiKey();
  const backupInfo = getBackupApiKeyInfo();
  return {
    primaryConfigured: Boolean(primary),
    primaryMasked: maskApiKeyPreview(primary),
    backupConfigured: Boolean(backupInfo.apiKey),
    backupMasked: maskApiKeyPreview(backupInfo.apiKey),
    backupSource: backupInfo.source,
    mode: aiKeyMode,
    currentlyServingWith:
      primary || backupInfo.apiKey ? aiKeyStats.currentlyServingWith : ('none' as const),
    failoverCount: aiKeyStats.failoverCount,
    lastFailoverAt: aiKeyStats.lastFailoverAt,
    lastPrimaryError: aiKeyStats.lastPrimaryError,
    lastBackupError: aiKeyStats.lastBackupError,
    backupAddedAt: aiKeyStats.backupAddedAt,
    backupVerifiedAt: aiKeyStats.backupVerifiedAt,
  };
}

function isKeyOrQuotaFailure(err: any): boolean {
  const msg = String(err?.message || JSON.stringify(err || {})).toUpperCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 429 ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('API KEY NOT VALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QUOTA') ||
    msg.includes('BILLING') ||
    msg.includes('EXPIRED')
  );
}

async function executeWithGeminiKeyFailover<T>(
  runner: (ai: GoogleGenAI, candidate: AiKeyCandidate) => Promise<T>,
  options?: { tts?: boolean; operationName?: string }
): Promise<T> {
  const candidates = getOrderedApiKeyCandidates();
  if (candidates.length === 0) {
    throw new Error(
      'مفتاح GEMINI_API_KEY غير مهيأ في الخادم. يمكنك إضافة مفتاح ذكاء اصطناعي إضافي فوراً من لوحة المالك.'
    );
  }

  let lastErr: any = null;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const client = getClientForKey(candidate.apiKey, Boolean(options?.tts));
    try {
      const result = await runner(client, candidate);
      aiKeyStats.currentlyServingWith = candidate.role;
      return result;
    } catch (err: any) {
      lastErr = err;
      const safeMsg = sanitizeAiErrorMessage(err?.message || String(err || 'Upstream error'));
      const nowIso = new Date().toISOString();
      if (candidate.role === 'primary') {
        aiKeyStats.lastPrimaryError = { message: safeMsg.slice(0, 220), at: nowIso };
      } else {
        aiKeyStats.lastBackupError = { message: safeMsg.slice(0, 220), at: nowIso };
      }

      if (i + 1 < candidates.length) {
        const nextCandidate = candidates[i + 1];
        aiKeyStats.failoverCount += 1;
        aiKeyStats.lastFailoverAt = nowIso;
        aiKeyStats.currentlyServingWith = nextCandidate.role;
        console.warn(
          `[AI Key Failover] ${options?.operationName || 'AI Call'}: ${candidate.role} failed (${safeMsg.slice(0, 120)}), switching to ${nextCandidate.role}...`
        );
        if (typeof addAuditLog === 'function') {
          addAuditLog({
            event: `تبديل تلقائي لمفتاح الذكاء الاصطناعي (${nextCandidate.role === 'backup' ? 'الإضافي' : 'الأساسي'})`,
            category: 'ai_quota',
            ip: '127.0.0.1',
            details: `فشل المفتاح ${candidate.role === 'primary' ? 'الأساسي' : 'الإضافي'} في ${options?.operationName || 'الخدمة'} وتمت المتابعة بالمفتاح البديل تلقائياً.`,
            severity: 'warning',
          });
        }
      }
    }
  }

  throw new Error(sanitizeAiErrorMessage(lastErr?.message || 'تعذر تنفيذ طلب الذكاء الاصطناعي.'));
}

// Lazy init Gemini SDK with failover preference
const getGeminiClient = () => {
  const candidates = getOrderedApiKeyCandidates();
  if (candidates.length === 0) {
    console.error('[Gemini Client Error] No GEMINI_API_KEY or backup key configured');
    throw new Error(
      'مفتاح GEMINI_API_KEY غير مهيأ في متغيرات البيئة. يرجى إضافته أو تفعيل مفتاح إضافي من لوحة المالك.'
    );
  }
  return getClientForKey(candidates[0].apiKey, false);
};

// Dedicated v1beta client for Gemini 3.8 TTS (speechMetadata & speechConfig require v1beta)
const getTtsGeminiClient = () => {
  const candidates = getOrderedApiKeyCandidates();
  if (candidates.length === 0) {
    console.error('[Gemini TTS Client Error] No GEMINI_API_KEY or backup key configured');
    throw new Error(
      'مفتاح GEMINI_API_KEY غير مهيأ في متغيرات البيئة في الخادم. يرجى إضافته أو تفعيل مفتاح إضافي من لوحة المالك.'
    );
  }
  return getClientForKey(candidates[0].apiKey, true);
};

/**
 * Approximate token estimator:
 * English: ~1 token / 4 chars
 * Arabic: ~1 token / 2 chars (due to unicode multi-byte encoding)
 */
function estimateTokens(text: string): number {
  if (!text) return 0;
  const arabicRegex = /[\u0600-\u06FF]/g;
  const arabicChars = (text.match(arabicRegex) || []).length;
  const nonArabicChars = text.length - arabicChars;
  return Math.ceil(arabicChars / 2 + nonArabicChars / 4);
}

/**
 * Text Chunking & Slicing Helper:
 * Extracts relevant snippet matching query keywords to stay well within token budget
 */
function extractRelevantContentChunk(fullContent: string, query: string, maxTokensBudget: number = 1500): string {
  if (!fullContent) return '';
  const estimatedTotal = estimateTokens(fullContent);
  if (estimatedTotal <= maxTokensBudget) {
    return fullContent;
  }

  const paragraphs = fullContent.split(/\n\s*\n/);
  const keywords = (query || '')
    .toLowerCase()
    .split(/\s+/)
    .filter((k) => k.length > 2);

  let selectedText = '';
  let currentTokens = 0;

  for (const para of paragraphs) {
    const pLower = para.toLowerCase();
    const matchesKeyword = keywords.some((k) => pLower.includes(k));
    const pTokens = estimateTokens(para);

    if ((matchesKeyword || selectedText === '') && currentTokens + pTokens <= maxTokensBudget) {
      selectedText += (selectedText ? '\n\n' : '') + para;
      currentTokens += pTokens;
    }
  }

  if (!selectedText) {
    const maxChars = maxTokensBudget * 2;
    selectedText = fullContent.slice(0, maxChars) + '\n... [مقتطع للحفاظ على سرعة الشرح]';
  }

  return selectedText;
}

/**
 * Parse retry delay from Google API 429 response
 */
function parseRetryDelayMs(err: any): number {
  try {
    const msg = err?.message || JSON.stringify(err || {});
    const match = msg.match(/retry\s+in\s+([\d.]+)\s*s/i) || msg.match(/retryDelay["']?\s*:\s*["']?(\d+)s/i);
    if (match && match[1]) {
      const sec = parseFloat(match[1]);
      if (!isNaN(sec) && sec > 0) {
        return Math.ceil(sec * 1000);
      }
    }
  } catch (e) {
    // Ignore parse error
  }
  return 3000;
}

/**
 * Robust JSON parser handling markdown code blocks, preambles, and malformed markers
 */
function parseJsonSafely(raw: string): any {
  if (!raw) return {};
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch (_e) {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    if (startIdx !== -1 && endIdx > startIdx) {
      const sliced = cleaned.slice(startIdx, endIdx + 1);
      return JSON.parse(sliced);
    }
    throw _e;
  }
}

/**
 * Robust Gemini Content Generator with Exponential Backoff + Jitter & Model Fallback
 */
async function generateGeminiContentWithRetry(params: {
  contents: any;
  config?: any;
  primaryModel?: string;
  fallbackModel?: string;
  maxAttempts?: number;
}): Promise<string> {
  const modelCascade = [
    params.primaryModel || 'gemini-4-hydrogen',
    params.fallbackModel || 'gemini-3.1-flash-lite',
    'gemini-flash-latest',
  ];
  const hasBackup = getOrderedApiKeyCandidates().length > 1;
  const maxAttempts = params.maxAttempts || 3;

  return executeWithGeminiKeyFailover(
    async (ai, candidate) => {
      let attempt = 0;

      while (attempt < maxAttempts) {
        const currentModel = modelCascade[Math.min(attempt, modelCascade.length - 1)];
        attempt++;
        try {
          console.log(
            `[AI Engine Fast] (${candidate.role}) Attempt ${attempt}/${maxAttempts} using model: ${currentModel}`
          );

          const configPayload: any = { ...(params.config || {}) };
          if (configPayload.tools && configPayload.tools.length > 0) {
            delete configPayload.responseMimeType;
            delete configPayload.responseSchema;
          }
          if (currentModel === 'gemini-4-hydrogen') {
            delete configPayload.temperature;
            delete configPayload.topP;
            delete configPayload.topK;
            if (configPayload.thinkingConfig?.thinkingBudget !== undefined) {
              delete configPayload.thinkingConfig;
            }
          }

          const response = await ai.models.generateContent({
            model: currentModel,
            contents: params.contents,
            config: configPayload,
          });
          return response.text || '';
        } catch (err: any) {
          const errMsg = sanitizeAiErrorMessage(String(err?.message || JSON.stringify(err || {})));
          // If this is a key/quota error and a backup key exists, fail over immediately without wasting retry waits
          if (hasBackup && isKeyOrQuotaFailure(err)) {
            throw err;
          }

          const isRetryable =
            err?.status === 429 ||
            err?.code === 429 ||
            err?.status === 503 ||
            err?.code === 503 ||
            errMsg.includes('RESOURCE_EXHAUSTED') ||
            errMsg.includes('Quota exceeded') ||
            errMsg.includes('limit exceeded') ||
            errMsg.includes('high demand') ||
            errMsg.includes('UNAVAILABLE') ||
            errMsg.includes('overloaded') ||
            errMsg.includes('Temporarily Unavailable');

          console.warn(
            `[AI Engine] (${candidate.role}) Error on attempt ${attempt} with model ${currentModel}:`,
            errMsg.slice(0, 180)
          );

          if (!isRetryable && attempt < maxAttempts) {
            console.log(`[AI Engine] Switching to next model in cascade...`);
            continue;
          }

          if (attempt >= maxAttempts) {
            const retryDelayMs = parseRetryDelayMs(err);
            const retrySec = Math.ceil(retryDelayMs / 1000);
            throw new Error(
              `خادم الذكاء الاصطناعي مشغول حالياً أو تعذر الوصول للنموذج. يرجى المحاولة بعد ${retrySec} ثانية.`
            );
          }

          const backoffDelay = 900 * attempt + Math.floor(Math.random() * 400);
          await new Promise((resolve) => setTimeout(resolve, backoffDelay));
        }
      }

      throw new Error('تعذر إكمال طلب الشرح بعد عدة محاولات. يرجى إعادة المحاولة لاحقاً.');
    },
    { operationName: 'Content Generation' }
  );
}

/**
 * Robust Gemini Streaming Content Generator with SSE support, key failover, and zero-delay model cascade
 */
async function generateGeminiContentStreamWithRetry(params: {
  contents: any;
  config?: any;
  primaryModel?: string;
  fallbackModel?: string;
  maxAttempts?: number;
  onChunk: (text: string) => void;
  onStatus?: (message: string) => void;
}): Promise<string> {
  const modelCascade = [
    params.primaryModel || 'gemini-4-hydrogen',
    params.fallbackModel || 'gemini-3.1-flash-lite',
    'gemini-flash-latest',
  ];
  const hasBackup = getOrderedApiKeyCandidates().length > 1;
  const maxAttempts = params.maxAttempts || 3;

  return executeWithGeminiKeyFailover(
    async (ai, candidate) => {
      let attempt = 0;

      while (attempt < maxAttempts) {
        const currentModel = modelCascade[Math.min(attempt, modelCascade.length - 1)];
        attempt++;
        let emittedAnyChunk = false;
        try {
          console.log(
            `[AI Streaming Engine] (${candidate.role}) Attempt ${attempt}/${maxAttempts} with model: ${currentModel}`
          );
          if (params.onStatus) {
            params.onStatus(`جاري بث الشرح مباشرة عبر النموذج الذكي (${currentModel})...`);
          }

          const configPayload: any = { ...(params.config || {}) };
          if (currentModel === 'gemini-4-hydrogen') {
            delete configPayload.temperature;
            delete configPayload.topP;
            delete configPayload.topK;
            if (configPayload.thinkingConfig?.thinkingBudget !== undefined) {
              delete configPayload.thinkingConfig;
            }
          }

          const streamResult = await ai.models.generateContentStream({
            model: currentModel,
            contents: params.contents,
            config: configPayload,
          });

          let fullText = '';
          for await (const chunk of streamResult) {
            const text = chunk.text || '';
            if (text) {
              emittedAnyChunk = true;
              fullText += text;
              params.onChunk(text);
            }
          }

          return fullText;
        } catch (err: any) {
          const errMsg = sanitizeAiErrorMessage(String(err?.message || JSON.stringify(err || {})));
          console.warn(
            `[AI Stream Error] (${candidate.role}) Attempt ${attempt} failed with ${currentModel}:`,
            errMsg.slice(0, 150)
          );

          if (!emittedAnyChunk && hasBackup && isKeyOrQuotaFailure(err)) {
            throw err;
          }

          if (attempt >= maxAttempts) {
            throw new Error(sanitizeAiErrorMessage(err?.message || 'تعذر استكمال بث الشرح بعد عدة محاولات.'));
          }

          const backoffDelay = 900 * attempt + Math.floor(Math.random() * 400);
          await new Promise((resolve) => setTimeout(resolve, backoffDelay));
        }
      }

      throw new Error('فشلت جميع محاولات بث الشرح من خادم الذكاء الاصطناعي.');
    },
    { operationName: 'Streaming Generation' }
  );
}

// ==========================================
// HIGH-CAPACITY CONCURRENCY ENGINE & RESPONSE CACHE
// Designed to sustain 1,000+ simultaneous users without stalling
// ==========================================

interface QueuedTask {
  id: string;
  fn: () => Promise<any>;
  resolve: (val: any) => void;
  reject: (err: any) => void;
  clientId: string;
  estimatedTokens: number;
}

class HighCapacityRequestQueue {
  private queue: QueuedTask[] = [];
  private activeCount = 0;
  // High concurrency for modern serverless scale (64 concurrent tasks per instance)
  private maxConcurrency = 64;

  public enqueue(clientId: string, estimatedTokens: number, fn: () => Promise<any>): Promise<any> {
    // If capacity is available, execute immediately without queuing delay
    if (this.activeCount < this.maxConcurrency) {
      this.activeCount++;
      return fn().finally(() => {
        this.activeCount--;
        this.processNext();
      });
    }

    return new Promise((resolve, reject) => {
      const task: QueuedTask = {
        id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        fn,
        resolve,
        reject,
        clientId,
        estimatedTokens,
      };
      this.queue.push(task);
      this.processNext();
    });
  }

  public getStats() {
    return {
      queueLength: this.queue.length,
      activeCount: this.activeCount,
      maxConcurrency: this.maxConcurrency,
    };
  }

  private processNext() {
    if (this.activeCount >= this.maxConcurrency || this.queue.length === 0) {
      return;
    }

    const task = this.queue.shift();
    if (!task) return;

    this.activeCount++;

    task
      .fn()
      .then((res) => task.resolve(res))
      .catch((err) => task.reject(err))
      .finally(() => {
        this.activeCount--;
        this.processNext();
      });
  }
}

const geminiQueue = new HighCapacityRequestQueue();

// In-Memory Fast LRU Cache to instantly serve common questions & lecture summaries
interface CacheItem<T> {
  data: T;
  createdAt: number;
  expiresAt: number;
}

class FastResponseLRUCache<T> {
  private cache = new Map<string, CacheItem<T>>();
  private maxItems: number;

  constructor(maxItems = 1200) {
    this.maxItems = maxItems;
  }

  public get(key: string): T | null {
    const item = this.cache.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    // Promote key for LRU
    this.cache.delete(key);
    this.cache.set(key, item);
    return item.data;
  }

  public set(key: string, data: T, ttlMs: number = 2 * 3600 * 1000): void {
    if (this.cache.size >= this.maxItems) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, {
      data,
      createdAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
    });
  }

  public has(key: string): boolean {
    return this.get(key) !== null;
  }
}

export const aiResponseCache = new FastResponseLRUCache<any>(1200);

export function computeCacheKey(prefix: string, content: string, extra = ''): string {
  let hash = 0;
  const str = `${prefix}_${extra}_${(content || '').slice(0, 1500)}`;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return `${prefix}_${Math.abs(hash).toString(36)}`;
}

interface UserQuotaRecord {
  tokensUsedWindow: number;
  requestCountWindow: number;
  windowStart: number;
}

const userQuotaTracker = new Map<string, UserQuotaRecord>();

/**
 * Multi-tenant aware rate limiter:
 * Differentiates between individual student IDs and shared campus/cellular gateway IPs
 * so that hundreds of students sharing the same university Wi-Fi or cellular network are never blocked!
 */
function trackAndCheckUserQuota(
  clientId: string,
  isSharedIp: boolean,
  estimatedTokens: number
): { allowed: boolean; remainingTokens: number; waitSec?: number } {
  const now = Date.now();
  const windowSizeMs = 60 * 1000;

  // For identified individual student: generous 100 req/min
  // For shared campus/cellular NAT gateway IP: massive 5,000 req/min
  const maxTokensPerMin = isSharedIp ? 20000000 : 800000;
  const maxRequestsPerMin = isSharedIp ? 5000 : 100;

  let record = userQuotaTracker.get(clientId);
  if (!record || now - record.windowStart > windowSizeMs) {
    record = { tokensUsedWindow: 0, requestCountWindow: 0, windowStart: now };
    userQuotaTracker.set(clientId, record);
  }

  if (record.tokensUsedWindow + estimatedTokens > maxTokensPerMin || record.requestCountWindow >= maxRequestsPerMin) {
    const remainingSec = Math.ceil((record.windowStart + windowSizeMs - now) / 1000);
    return {
      allowed: false,
      remainingTokens: Math.max(0, maxTokensPerMin - record.tokensUsedWindow),
      waitSec: Math.max(1, remainingSec),
    };
  }

  record.tokensUsedWindow += estimatedTokens;
  record.requestCountWindow += 1;
  return { allowed: true, remainingTokens: maxTokensPerMin - record.tokensUsedWindow };
}

function geminiQuotaAndQueueMiddleware(req: Request, res: Response, next: NextFunction) {
  const ip = String(req.ip || req.headers['x-forwarded-for'] || '127.0.0.1').split(',')[0].trim();
  const studentHeader = (req.headers['x-student-id'] as string) || '';
  const bodyEmail = req.body?.studentEmail || req.body?.email || req.body?.studentId || '';

  const studentIdentifier = studentHeader || bodyEmail;
  const isStudentIdentified = Boolean(studentIdentifier && studentIdentifier !== 'guest');
  const clientId = isStudentIdentified ? `usr_${studentIdentifier.trim().toLowerCase()}` : `ip_${ip}`;

  const { lessonTitle, userPrompt, uploadedContent, content } = req.body || {};
  const textPayload = `${lessonTitle || ''} ${userPrompt || ''} ${uploadedContent || ''} ${typeof content === 'string' && !content.startsWith('data:') ? content : ''}`;
  const estimatedTokens = Math.min(estimateTokens(textPayload), 5000);

  (req as any).estimatedTokens = estimatedTokens;
  (req as any).clientId = clientId;
  (req as any).clientIp = ip;

  const quotaCheck = trackAndCheckUserQuota(clientId, !isStudentIdentified, estimatedTokens);
  if (!quotaCheck.allowed) {
    return res.status(429).json({
      success: false,
      error: `تجاوزت حد الاستهلاك المسموح به في الدقيقة. يرجى الانتظار ${quotaCheck.waitSec} ثانية للمتابعة.`,
      waitSec: quotaCheck.waitSec,
    });
  }

  next();
}

// Router for Gemini endpoints supporting both /api/gemini and /gemini
const geminiRouter = express.Router();
geminiRouter.use(geminiQuotaAndQueueMiddleware);

// ==========================================
// API: «اشرح لي الدرس» (Explain Lesson Service)
// ==========================================
geminiRouter.post('/explain-lesson', async (req: Request, res: Response) => {
  const ip = (req as any).clientIp || '127.0.0.1';
  const estimatedTokens = (req as any).estimatedTokens || 1000;

  try {
    const {
      sourceType,
      content,
      fileName,
      fileMimeType,
      studentLevel = 'intermediate',
      mode = 'full_explanation',
      followupQuestion,
      lessonContext,
    } = req.body || {};

    // Progressive streaming detection via Accept header or stream flag
    if (
      (mode === 'full_explanation' || !mode) &&
      (req.headers.accept?.includes('text/event-stream') || req.body?.stream === true || req.query?.stream === 'true')
    ) {
      return handleExplainLessonStreamResponse(req, res);
    }

    const levelMap: Record<string, string> = {
      beginner: 'مستوى مبتدئ: لغة عربية سهلة ومبسطة جداً، تفكيك المفاهيم المعقدة، تشبيهات عملية مبسطة، وتجنب الرموز الرياضية المعقدة دون تمهيد.',
      intermediate: 'مستوى متوسط: مناسب لطلاب البكالوريوس في هندسة الميكاترونكس، توازن بين الشرح النظري والقوانين الرياضية مع توضيح الوحدات والرموز.',
      advanced: 'مستوى متقدم: تفصيل رياضي وهندسي عميق، اشتقاقات القوانين، دوال التحويل، الاستجابة الترددية والزمنية، واستكشاف المشكلات.',
      specialized: 'مستوى هندسي متخصص: معايير التصميم الصناعي (ISO/IEEE)، اختيار المكونات الدقيقة، التوافق الكهرومغناطيسي، والتحكم المتقدم.',
    };

    const studentLevelInstruction = levelMap[studentLevel] || levelMap.intermediate;

    if (mode === 'followup_question') {
      const prompt = `أنت المدرس الذكي في خدمة «اشرح لي الدرس» لطلاب هندسة الميكاترونكس.
قاعدة الدقة الصارمة: أجب فقط بناءً على محتوى الدرس المرفوع وسياقه.
إذا كان سؤال الطالب خارج موضوع ومحتوى الدرس، ابدأ إجابتك بوضوح بعبارة:
"[تنبيه: هذا السؤال يقع خارج سياق الدرس المرفوع] " ثم قدم إجابة علمية دقيقة وموجزة.
تأكد من صحة الحسابات الرياضية، الوحدات الفيزيائية (SI Units)، والإشارات.

سياق الدرس الحالي:
${typeof lessonContext === 'string' ? lessonContext : JSON.stringify(lessonContext || '')}

سؤال الطالب:
"${followupQuestion || 'اشرح هذه النقطة أكثر'}"`;

      const text = await generateGeminiContentWithRetry({ contents: prompt });
      const isOut = text.includes('[تنبيه: هذا السؤال يقع خارج سياق الدرس المرفوع]');
      return res.json({ success: true, answer: text, isOutOfLessonContext: isOut });
    }

    if (mode === 'simplify') {
      const prompt = `أعد شرح الدرس التالي بأسلوب أبسط بكثير ("شرح أبسط") لطلاب هندسة الميكاترونكس، مع الحفاظ التام على الحقائق والمعادلات الموجودة في المصدر دون اختراع:
سياق الدرس:
${typeof lessonContext === 'string' ? lessonContext : JSON.stringify(lessonContext || '')}

قدم الشرح بأسلوب مبسط وممتع وباللغة العربية الفصيحة السهلة.`;

      const text = await generateGeminiContentWithRetry({ contents: prompt });
      return res.json({ success: true, answer: text });
    }

    if (mode === 'deepen') {
      const prompt = `قدم تعمقاً هندسياً وتحليلاً متقدماً ("شرح أعمق") للدرس التالي لطلاب هندسة الميكاترونكس:
سياق الدرس:
${typeof lessonContext === 'string' ? lessonContext : JSON.stringify(lessonContext || '')}

اشرح النظريات الفيزيائية الكامنة، اشتقاق العلاقات، التأثيرات الجانبية، والتفاصيل الهندسية الدقيقة.`;

      const text = await generateGeminiContentWithRetry({ contents: prompt });
      return res.json({ success: true, answer: text });
    }

    if (mode === 'solved_example') {
      const prompt = `استخرج أو صغ مسألة وتطبيقاً محلولاً خطوة بخطوة ("مثال محلول") مستوحى تماماً ومطابق للقوانين والمعادلات والأرقام الواردة في هذا الدرس:
سياق الدرس:
${typeof lessonContext === 'string' ? lessonContext : JSON.stringify(lessonContext || '')}

اعرض المسألة بوضوح، المعطيات بالوحدات، القانون المستخدم، خطوات التعويض الرياضي خطوة بخطوة، والنتيجة النهائية مع الوحدة الفيزيائية الصحيحة.`;

      const text = await generateGeminiContentWithRetry({ contents: prompt });
      return res.json({ success: true, answer: text });
    }

    // Default: 'full_explanation' - Complete 14-Step Grounded Engine
    const { contentsPayload } = buildExplainLessonPayload({
      sourceType,
      content,
      fileName,
      fileMimeType,
      studentLevel,
    });

    const rawResult = await generateGeminiContentWithRetry({
      contents: contentsPayload,
      config: { responseMimeType: 'application/json' },
    });

    const parsedData = parseJsonSafely(rawResult);

    return res.json({
      success: true,
      data: parsedData,
      meta: { sourceType, studentLevel, fileName },
    });
  } catch (error: any) {
    console.error('Explain Lesson API Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'حدث خطأ أثناء تحليل وشرح الدرس.',
    });
  }
});

/**
 * Helper to construct grounded prompt and payload for «اشرح لي الدرس»
 */
function buildExplainLessonPayload(params: {
  sourceType?: string;
  content?: string;
  fileName?: string;
  fileMimeType?: string;
  studentLevel?: string;
}) {
  const { sourceType, content, fileName, fileMimeType, studentLevel = 'intermediate' } = params;

  const levelMap: Record<string, string> = {
    beginner: 'مستوى مبتدئ: لغة عربية سهلة ومبسطة جداً، تفكيك المفاهيم المعقدة، تشبيهات عملية مبسطة، وتجنب الرموز الرياضية المعقدة دون تمهيد.',
    intermediate: 'مستوى متوسط: مناسب لطلاب البكالوريوس في هندسة الميكاترونكس، توازن بين الشرح النظري والقوانين الرياضية مع توضيح الوحدات والرموز.',
    advanced: 'مستوى متقدم: تفصيل رياضي وهندسي عميق، اشتقاقات القوانين، دوال التحويل، الاستجابة الترددية والزمنية، واستكشاف المشكلات.',
    specialized: 'مستوى هندسي متخصص: معايير التصميم الصناعي (ISO/IEEE)، اختيار المكونات الدقيقة، التوافق الكهرومغناطيسي، والتحكم المتقدم.',
  };

  const studentLevelInstruction = levelMap[studentLevel] || levelMap.intermediate;

  const systemPrompt = `أنت المدرس الأكاديمي المتخصص في منصة «دكتور الميكاترونكس الذكي» لخدمة «اشرح لي الدرس».
مستوى الشرح المطلوب: ${studentLevelInstruction}

قواعد الدقة والأمانة العلمية الصارمة:
1. قاعدة المصدر أولاً: اشرح ما هو موجود في المحتوى المرفوع أولاً، ولا تخترع معلومات أو معادلات أو أرقام أو نتائج غير موجودة في المصدر.
2. المعلومة الخارجية: إذا احتجت إلى مفهوم أساسي خارجي لفهم الدرس، وضّح للطالب بوضوح أن هذه "[معلومة توضيحية إضافية وليست من المحتوى المرفوع]".
3. الأخطاء العلمية بالمصدر: إذا كان هناك خطأ علمي واضح أو مطبعي في المحتوى المرفوع، اذكره في مصفوفة scientificErrorsFound، واعرض المعلومة كما هي في المصدر ثم وضّح التصحيح العلمي الصحيح.
4. المحتوى غير الواضح: إذا كانت الصورة أو الصفحة غير مقروءة، حدد sourceQuality كـ "unclear" أو "partially_clear" مع توضيح الجزء غير الواضح.
5. استخرج الجداول والمعادلات والرموز الفيزيائية ووحدات القياس (SI Units) بدقة متناهية.

يجب إرجاع الإجابة بتنسيق JSON حصراً يطابق الهيكل التالي:
{
  "lessonTitle": "عنوان الدرس المستخرج بدقة من المحتوى",
  "studentLevel": "${studentLevel}",
  "sourceType": "${sourceType || 'text'}",
  "objectives": ["الهدف التعليمي 1", "الهدف التعليمي 2"],
  "coreIdea": "الفكرة الأساسية للدرس في فقرة مركزة ومفهومة",
  "sourceAnalysis": {
    "detectedType": "نوع المحتوى المكتشف (ورقة كتاب / رسم دائرة / مسألة حسابية / جدول)",
    "sourceQuality": "clear",
    "unclearNotice": "",
    "scientificErrorsFound": [],
    "visualElements": [],
    "timelineParts": []
  },
  "concepts": [
    {
      "title": "المفهوم الأساسي",
      "explanation": "شرح تفصيلي تدريجي واضح",
      "engineeringNotes": "ملاحظة هندسية تطبيقية"
    }
  ],
  "terminology": [
    {
      "termArabic": "المصطلح بالعربية",
      "termEnglish": "English Term",
      "simpleDefinition": "تعريف مبسط وسهل"
    }
  ],
  "equations": [
    {
      "formula": "المعادلة أو القانون",
      "name": "اسم القانون",
      "description": "شرح ما تصفه هذه المعادلة وتفسير أجزائها",
      "symbols": [
        { "symbol": "V", "name": "الجهد", "unit": "V", "valueFromSource": "" }
      ],
      "stepByStepSolution": []
    }
  ],
  "solutionSteps": [],
  "practicalApplication": "تطبيق عملي واقعي على ما ورد في الدرس",
  "diagramsExplanation": "شرح الرسومات أو الجداول الموجودة في المصدر إن وُجدت",
  "mechatronicsConnection": "ربط المفاهيم بأنظمة الميكاترونكس والروبوتات والمتحكمات",
  "summary": ["نقطة ملخصة 1", "نقطة ملخصة 2"],
  "quizQuestions": [
    {
      "question": "سؤال قصير للتحقق من الفهم؟",
      "options": ["خيار أ", "خيار ب", "خيار ج", "خيار د"],
      "correctIndex": 0,
      "explanation": "تفسير الإجابة الصحيحة علمياً"
    }
  ],
  "quickOptions": ["شرح أبسط", "شرح أعمق", "مثال محلول", "اختبرني", "أعد الشرح من البداية"]
}`;

  let contentsPayload: any;

  const isBase64 =
    typeof content === 'string' &&
    (content.startsWith('data:') || (content.length > 500 && (sourceType === 'image' || sourceType === 'video' || sourceType === 'pdf')));

  if (isBase64) {
    let mime = fileMimeType || 'image/jpeg';
    let cleanData = content;

    if (content.startsWith('data:')) {
      const matches = content.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        mime = matches[1] || mime;
        cleanData = matches[2];
      }
    }

    contentsPayload = {
      parts: [
        {
          inlineData: {
            mimeType: mime,
            data: cleanData,
          },
        },
        { text: systemPrompt },
      ],
    };
  } else {
    const textToAnalyze = typeof content === 'string' && content.trim()
      ? `المحتوى المرفوع من الطالب (${fileName || 'نص / مستند'}):\n${content}`
      : `المحتوى: ${fileName || 'درس ميكاترونكس'}`;

    contentsPayload = {
      parts: [
        { text: systemPrompt },
        { text: textToAnalyze },
      ],
    };
  }

  return { contentsPayload, systemPrompt };
}

// ==========================================
// VERCEL AI SDK `streamText` & WHATWG ReadableStream Engine
// ==========================================

/**
 * Uses Vercel AI SDK's `streamText` function from the `ai` package
 * to stream output progressively in chunks via WHATWG ReadableStream<Uint8Array>
 */
function createVercelAiSdkStream(params: {
  systemPrompt: string;
  prompt: string;
  contentsPayload: any;
  isBase64?: boolean;
  metadata?: any;
  streamType: 'explain' | 'summarize';
}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const keyCandidates = getOrderedApiKeyCandidates();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      // 0. High-concurrency LRU Cache lookup: Instant (<5ms) responses for common questions/summaries
      const cacheKey = computeCacheKey(
        params.streamType,
        params.prompt,
        `${params.metadata?.studentLevel || ''}_${params.metadata?.summaryType || ''}`
      );

      if (!params.isBase64) {
        const cached = aiResponseCache.get(cacheKey);
        if (cached && (cached.text || cached.data)) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: 'start',
                stage: 'reading',
                message: 'تم استرجاع المحتوى فورياً من الذاكرة المؤقتة فائقة السرعة (Ultra-Fast Cache)...',
              })}\n\n`
            )
          );

          const fullText = cached.text || JSON.stringify(cached.data);
          const chunkSize = 300;
          for (let i = 0; i < fullText.length; i += chunkSize) {
            const chunk = fullText.slice(i, i + chunkSize);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'chunk', text: chunk })}\n\n`));
          }

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: 'done',
                data: cached.data,
                meta: { ...params.metadata, fromCache: true },
              })}\n\n`
            )
          );
          controller.close();
          return;
        }
      }

      // 1. Send immediate start event frame (<50ms) to defeat Vercel 504 timeouts
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({
            type: 'start',
            stage: 'reading',
            message: `تم فتح دفق Vercel AI SDK (streamText) وبدء معالجة وبث ${params.streamType === 'explain' ? 'الشرح' : 'التلخيص'} مباشرة...`,
          })}\n\n`
        )
      );

      let accumulatedText = '';
      let streamSucceeded = false;

      // Primary engine: Vercel AI SDK's streamText with automatic key failover
      if (!params.isBase64 && keyCandidates.length > 0) {
        for (let kIdx = 0; kIdx < keyCandidates.length; kIdx++) {
          const candidate = keyCandidates[kIdx];
          let localAccumulated = '';
          try {
            const google = createGoogleGenerativeAI({ apiKey: candidate.apiKey });
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: 'status',
                  stage: 'streaming',
                  message: 'جاري البث الحي لمخرجات النموذج عبر Vercel AI SDK (streamText)...',
                })}\n\n`
              )
            );

            const result = streamText({
              model: google('gemini-2.5-flash'),
              system: params.systemPrompt,
              prompt: params.prompt,
            });

            for await (const textPart of result.textStream) {
              if (textPart) {
                localAccumulated += textPart;
                accumulatedText += textPart;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ type: 'chunk', text: textPart })}\n\n`)
                );
              }
            }

            aiKeyStats.currentlyServingWith = candidate.role;
            streamSucceeded = true;
            break;
          } catch (sdkErr: any) {
            const safeMsg = sanitizeAiErrorMessage(sdkErr?.message || String(sdkErr || ''));
            console.warn(
              `[Vercel AI SDK streamText (${candidate.role}) Error]:`,
              safeMsg.slice(0, 150)
            );
            if (candidate.role === 'primary') {
              aiKeyStats.lastPrimaryError = { message: safeMsg.slice(0, 220), at: new Date().toISOString() };
            } else {
              aiKeyStats.lastBackupError = { message: safeMsg.slice(0, 220), at: new Date().toISOString() };
            }
            if (kIdx + 1 < keyCandidates.length && !localAccumulated) {
              aiKeyStats.failoverCount += 1;
              aiKeyStats.lastFailoverAt = new Date().toISOString();
              aiKeyStats.currentlyServingWith = keyCandidates[kIdx + 1].role;
              continue;
            }
            if (localAccumulated) break;
          }
        }
      }

      // Secondary / Multimodal Cascade via @google/genai generateContentStream with key failover
      if (!streamSucceeded) {
        try {
          await executeWithGeminiKeyFailover(
            async (ai) => {
              const cascadeModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
              let lastModelErr: any = null;

              for (const modelName of cascadeModels) {
                let modelText = '';
                try {
                  controller.enqueue(
                    encoder.encode(
                      `data: ${JSON.stringify({
                        type: 'status',
                        stage: 'streaming',
                        message: `جاري توليد وبث النتائج تدريجياً عبر (${modelName})...`,
                      })}\n\n`
                    )
                  );

                  const streamResult = await ai.models.generateContentStream({
                    model: modelName,
                    contents: params.contentsPayload,
                    config: { responseMimeType: 'application/json' },
                  });

                  for await (const chunk of streamResult) {
                    const text = chunk.text || '';
                    if (text) {
                      modelText += text;
                      accumulatedText += text;
                      controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify({ type: 'chunk', text })}\n\n`)
                      );
                    }
                  }

                  streamSucceeded = true;
                  return;
                } catch (innerErr: any) {
                  lastModelErr = innerErr;
                  console.warn(`[Stream Model Cascade] ${modelName} error:`, sanitizeAiErrorMessage(innerErr?.message));
                  if (!modelText && isKeyOrQuotaFailure(innerErr) && getOrderedApiKeyCandidates().length > 1) {
                    throw innerErr;
                  }
                }
              }

              if (!streamSucceeded) {
                throw lastModelErr || new Error('فشلت جميع نماذج البث المتاحة.');
              }
            },
            { operationName: `Stream ${params.streamType}` }
          );
        } catch (genaiErr: any) {
          console.error('[Fallback Stream Error]:', sanitizeAiErrorMessage(genaiErr?.message || String(genaiErr)));
        }
      }

      // Finalize JSON payload
      if (streamSucceeded && accumulatedText) {
        let parsedData: any;
        try {
          parsedData = parseJsonSafely(accumulatedText);
        } catch (_parseErr) {
          if (params.streamType === 'explain') {
            parsedData = {
              lessonTitle: params.metadata?.fileName || 'درس ميكاترونكس',
              studentLevel: params.metadata?.studentLevel || 'intermediate',
              sourceType: params.metadata?.sourceType || 'text',
              objectives: ['فهم موضوع الدرس واستيعاب المفاهيم الهندسية'],
              coreIdea: accumulatedText.slice(0, 300),
              sourceAnalysis: {
                detectedType: 'محتوى هندسي / درس ميكاترونكس',
                sourceQuality: 'clear',
                scientificErrorsFound: [],
                visualElements: [],
                timelineParts: [],
              },
              concepts: [
                {
                  title: 'شرح الدرس الأكاديمي',
                  explanation: accumulatedText,
                  engineeringNotes: 'تم بث المخرجات تدريجياً عبر Vercel AI SDK streamText.',
                },
              ],
              terminology: [],
              equations: [],
              solutionSteps: [],
              practicalApplication: 'تطبيقات عملية في أنظمة الميكاترونكس والروبوتات.',
              diagramsExplanation: '',
              mechatronicsConnection: 'ربط مباشر بمجالات التحكم والروبوتات والمتحكمات.',
              summary: ['تم استكمال الشرح التدريجي بنجاح.'],
              quizQuestions: [],
              quickOptions: ['شرح أبسط', 'شرح أعمق', 'مثال محلول', 'اختبرني'],
            };
          } else {
            parsedData = {
              title: params.metadata?.fileName || 'ملخص المحاضرة',
              summaryType: params.metadata?.summaryType || 'medium',
              generalIdea: accumulatedText.slice(0, 300),
              keyPoints: [accumulatedText.slice(0, 150)],
              conceptsAndDefinitions: [],
              equations: [],
              examples: [],
              importantNotes: ['تم تلخيص المحتوى تدريجياً عبر Vercel AI SDK streamText.'],
              conclusion: 'تم استكمال التلخيص المباشر بنجاح.',
              diagramsSummary: [],
              chaptersOrSections: [],
            };
          }
        }

        // Cache result for 2 hours to serve subsequent students with zero delay
        if (!params.isBase64 && parsedData) {
          aiResponseCache.set(cacheKey, { text: accumulatedText, data: parsedData }, 2 * 3600 * 1000);
        }

        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: 'done', data: parsedData, meta: params.metadata })}\n\n`
          )
        );
      } else {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: 'error', error: 'تعذر استكمال بث المحتوى من نموذج الذكاء الاصطناعي.' })}\n\n`
          )
        );
      }

      controller.close();
    },
  });
}

/**
 * Express handler piping Explain Lesson stream to the HTTP response
 */
async function handleExplainLessonStreamResponse(req: Request, res: Response) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const { sourceType, content, fileName, fileMimeType, studentLevel = 'intermediate' } = req.body || {};
  const metadata = { sourceType, studentLevel, fileName };

  const { contentsPayload, systemPrompt } = buildExplainLessonPayload({
    sourceType,
    content,
    fileName,
    fileMimeType,
    studentLevel,
  });

  const textToAnalyze = typeof content === 'string' && !content.startsWith('data:')
    ? content
    : `درس ميكاترونكس: ${fileName || ''}`;

  const isBase64 =
    typeof content === 'string' &&
    (content.startsWith('data:') || (content.length > 500 && (sourceType === 'image' || sourceType === 'video' || sourceType === 'pdf')));

  const keepAliveTimer = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch (_err) {}
  }, 5000);

  try {
    const readable = createVercelAiSdkStream({
      systemPrompt,
      prompt: textToAnalyze,
      contentsPayload,
      isBase64,
      metadata,
      streamType: 'explain',
    });

    const reader = readable.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
  } catch (error: any) {
    console.error('[Explain Lesson Stream Fatal Error]:', error);
    res.write(`data: ${JSON.stringify({ type: 'error', error: error?.message || 'حدث خطأ أثناء تدفق البيانات.' })}\n\n`);
  } finally {
    clearInterval(keepAliveTimer);
    res.end();
  }
}

geminiRouter.post('/explain-lesson-stream', handleExplainLessonStreamResponse);

/**
 * Helper to construct prompt and contents payload for «لخّص لي»
 */
function buildSummarizePayload(params: {
  summaryType?: string;
  content?: string;
  fileName?: string;
  fileMimeType?: string;
  chapterSelection?: string;
}) {
  const {
    summaryType = 'medium',
    content,
    fileName = 'محاضرة ميكاترونكس',
    fileMimeType,
    chapterSelection = 'all',
  } = params;

  const typeGuide: Record<string, string> = {
    quick: 'ملخص سريع: قصير وموجز جداً للمراجعة السريعة في 3 دقائق، يركز فقط على أهم 5 خلاصات والقوانين الجوهرية دون تفاصيل ثانوية.',
    medium: 'ملخص متوسط: متوازن وواضح يحتوي على أهم الأفكار والقوانين والتعريفات والأمثلة التطبيقية دون حشو.',
    comprehensive: 'ملخص شامل: تفصيلي ومكتمل، يحافظ على كافة المعلومات الهندسية والأرقام والاشتقاقات المهمة مع التخلص من الكلام الإنشائي والتكرار.',
    study: 'ملخص للمذاكرة والاختبار: يركز تحديداً على النقاط المرشحة للاختبارات، القوانين وطريقة التعويض، والتعريفات التي يجب حفظها وفهمها.',
    cheatsheet: 'ورقة مراجعة (Cheat Sheet): جدول وقوائم مكثفة جداً وسريعة القراءة للمراجعة في ليلة الاختبار (القوانين، الرموز، الوحدات، أهم الملاحظات).',
  };

  const systemPrompt = `أنت الخبير الأكاديمي المتخصص في خدمة «لخّص لي» لطلاب هندسة الميكاترونكس.
نوع التلخيص المطلوب: ${typeGuide[summaryType] || typeGuide.medium}
اختيار الفصل أو الجزء: ${chapterSelection === 'all' ? 'كامل الملف' : chapterSelection}

قواعد الأمانة والدقة الهندسية:
1. قاعدة الحقيقة والمصدر: لا تخترع معلومات أو أرقام أو قوانين غير موجودة في الملف.
2. التبسيط الذكي: لغة عربية فصحى سهلة مع الحفاظ الكامل على المفاهيم الجوهرية.
3. المعادلات والقوانين: اعرض القانون وفسّر كل رمز ووحدته (SI).

يجب إرجاع النتيجة بتنسيق JSON حصراً كالتالي:
{
  "title": "عنوان المحاضرة",
  "summaryType": "${summaryType}",
  "generalIdea": "شرح مختصر ومكثف جداً عن موضوع المحاضرة وفكرتها العامة",
  "keyPoints": ["النقطة الجوهرية الأولى", "النقطة الجوهرية الثانية"],
  "conceptsAndDefinitions": [
    { "termArabic": "المصطلح", "termEnglish": "Term", "definition": "التعريف" }
  ],
  "equations": [
    {
      "formula": "V = I * R",
      "name": "قانون أوم",
      "symbolMeanings": [
        { "symbol": "V", "meaning": "الجهد", "unit": "V" }
      ],
      "usageContext": "لحساب الجهد أو التيار"
    }
  ],
  "examples": [],
  "importantNotes": ["ملاحظة هامة للمذاكرة"],
  "conclusion": "خلاصة مكثفة بأهم ما يجب أن يتذكره الطالب",
  "diagramsSummary": [],
  "chaptersOrSections": []
}`;

  let contentsPayload: any;
  let textToAnalyze = '';

  const isBase64 =
    typeof content === 'string' &&
    (content.startsWith('data:') || (content.length > 500 && (fileMimeType?.startsWith('image/') || fileMimeType?.startsWith('application/pdf'))));

  if (isBase64) {
    let mime = fileMimeType || 'application/pdf';
    let cleanData = content;

    if (content.startsWith('data:')) {
      const matches = content.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        mime = matches[1] || mime;
        cleanData = matches[2];
      }
    }

    contentsPayload = {
      parts: [
        {
          inlineData: {
            mimeType: mime,
            data: cleanData,
          },
        },
        { text: systemPrompt },
      ],
    };
  } else {
    textToAnalyze = typeof content === 'string' && content.trim()
      ? `محتوى الملف / المحاضرة (${fileName}):\n${content}`
      : `المحتوى: ${fileName}`;

    contentsPayload = {
      parts: [
        { text: systemPrompt },
        { text: textToAnalyze },
      ],
    };
  }

  return { contentsPayload, systemPrompt, textToAnalyze, isBase64 };
}

/**
 * Express handler piping Summarize stream to the HTTP response
 */
async function handleSummarizeStreamResponse(req: Request, res: Response) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const {
    summaryType = 'medium',
    content,
    fileName = 'محاضرة ميكاترونكس',
    fileMimeType,
    chapterSelection = 'all',
  } = req.body || {};
  const metadata = { summaryType, fileName, chapterSelection };

  const { contentsPayload, systemPrompt, textToAnalyze, isBase64 } = buildSummarizePayload({
    summaryType,
    content,
    fileName,
    fileMimeType,
    chapterSelection,
  });

  const keepAliveTimer = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch (_err) {}
  }, 5000);

  try {
    const readable = createVercelAiSdkStream({
      systemPrompt,
      prompt: textToAnalyze || `قم بتلخيص المحاضرة الهندسية: ${fileName}`,
      contentsPayload,
      isBase64,
      metadata,
      streamType: 'summarize',
    });

    const reader = readable.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
  } catch (error: any) {
    console.error('[Summarize Stream Error]:', error);
    res.write(`data: ${JSON.stringify({ type: 'error', error: error?.message || 'حدث خطأ أثناء بث التلخيص.' })}\n\n`);
  } finally {
    clearInterval(keepAliveTimer);
    res.end();
  }
}

geminiRouter.post('/summarize-stream', handleSummarizeStreamResponse);

// ==========================================
// API: «لخّص لي» (Summarize Service)
// ==========================================
geminiRouter.post('/summarize', async (req: Request, res: Response) => {
  try {
    const {
      summaryType = 'medium',
      content,
      fileName = 'محاضرة ميكاترونكس',
      fileMimeType,
      mode = 'summarize',
      summaryContext,
      chapterSelection = 'all',
    } = req.body || {};

    // Progressive streaming detection via Accept header or stream flag
    if (
      (mode === 'summarize' || !mode) &&
      (req.headers.accept?.includes('text/event-stream') || req.body?.stream === true || req.query?.stream === 'true')
    ) {
      return handleSummarizeStreamResponse(req, res);
    }

    if (mode === 'to_questions') {
      const prompt = `بناءً على محتوى هذا الملخص والمحاضرة فقط دون اختراع معلومات خارجية:
سياق الملخص:
${typeof summaryContext === 'string' ? summaryContext : JSON.stringify(summaryContext || '')}

حوّل هذا الملخص إلى 8 أسئلة مراجعة وتدريب ذكية مع الإجابة النموذجية الكاملة والدقيقة لكل سؤال مستخرجة حصراً من المحاضرة.`;

      const text = await generateGeminiContentWithRetry({ contents: prompt });
      return res.json({ success: true, resultText: text });
    }

    if (mode === 'extract_formulas') {
      const prompt = `استخرج ورقة القوانين والمعادلات الرياضية والهندسية فقط ("بطاقة القوانين") من هذه المحاضرة:
سياق الملخص:
${typeof summaryContext === 'string' ? summaryContext : JSON.stringify(summaryContext || '')}

لكل قانون:
1. اعرض صيغته كما وردت في المصدر.
2. وضح معنى كل رمز ووحدته الفيزيائية (SI Units).
3. وضح متى وكيف يستخدم القانون، وأي شروط خاصة.
لا تخترع قوانين غير موجودة في المحتوى.`;

      const text = await generateGeminiContentWithRetry({ contents: prompt });
      return res.json({ success: true, resultText: text });
    }

    if (mode === 'extract_definitions') {
      const prompt = `استخرج معجم المفاهيم والتعريفات الهندسية من هذه المحاضرة:
سياق الملخص:
${typeof summaryContext === 'string' ? summaryContext : JSON.stringify(summaryContext || '')}

لكل مصطلح: المصطلح بالعربية مع الإنجليزي المقابل، والتعريف العلمي المبسط.`;

      const text = await generateGeminiContentWithRetry({ contents: prompt });
      return res.json({ success: true, resultText: text });
    }

    if (mode === 'explain_hard_points') {
      const prompt = `استخرج واشرح "النقاط الصعبة" أو المعقدة في هذه المحاضرة بأسلوب مبسط وتوضيحي:
سياق الملخص:
${typeof summaryContext === 'string' ? summaryContext : JSON.stringify(summaryContext || '')}

فكك الأفكار الصعبة، اشرح السبب الفيزيائي، واستخدم تشبيهات هندسية سهلة الفهم لطلاب الميكاترونكس.`;

      const text = await generateGeminiContentWithRetry({ contents: prompt });
      return res.json({ success: true, resultText: text });
    }

    const isBase64 = typeof content === 'string' && (content.startsWith('data:') || content.length > 500);
    const cacheKey = computeCacheKey('summarize_nonstream', typeof content === 'string' ? content : fileName, `${summaryType}_${chapterSelection}`);

    if (!isBase64) {
      const cached = aiResponseCache.get(cacheKey);
      if (cached) {
        return res.json({
          success: true,
          data: cached,
          meta: { summaryType, fileName, fromCache: true },
        });
      }
    }

    const { contentsPayload } = buildSummarizePayload({
      summaryType,
      content,
      fileName,
      fileMimeType,
      chapterSelection,
    });

    const rawResult = await generateGeminiContentWithRetry({
      contents: contentsPayload,
      config: { responseMimeType: 'application/json' },
    });

    const parsedData = parseJsonSafely(rawResult);

    if (!isBase64 && parsedData) {
      aiResponseCache.set(cacheKey, parsedData, 2 * 3600 * 1000);
    }

    return res.json({
      success: true,
      data: parsedData,
      meta: { summaryType, fileName },
    });
  } catch (error: any) {
    console.error('Summarize API Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'حدث خطأ أثناء تلخيص المحتوى.',
    });
  }
});

/**
 * Shared Multimodal Parts Builder supporting:
 * - Image data URLs / Camera captures
 * - Video keyframes array (extracted client-side) or direct small video base64
 * - PDF documents inlineData
 * - Plain text / code files
 * - Social media / video URLs with automatic Gemini urlContext + googleSearch grounding
 */
function buildMultimodalPayload(params: {
  promptText: string;
  uploadedContent?: string;
  uploadedMimeType?: string;
  videoFrames?: string[];
  socialUrl?: string;
}): { contentsPayload: any; useWebTools: boolean; plainTextAttach: string } {
  const { promptText, uploadedContent, uploadedMimeType, videoFrames, socialUrl } = params;
  const parts: any[] = [];
  let plainTextAttach = '';

  // 1. Add video frames if provided
  if (Array.isArray(videoFrames) && videoFrames.length > 0) {
    videoFrames.slice(0, 6).forEach((frameUrl) => {
      if (typeof frameUrl === 'string' && frameUrl.startsWith('data:')) {
        const matches = frameUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (matches && matches[2]) {
          parts.push({
            inlineData: {
              mimeType: matches[1] || 'image/jpeg',
              data: matches[2],
            },
          });
        }
      }
    });
  } else if (typeof uploadedContent === 'string' && uploadedContent.trim()) {
    const rawUploaded = uploadedContent.trim();
    if (rawUploaded.startsWith('data:')) {
      const matches = rawUploaded.match(/^data:([^;]+);base64,(.+)$/);
      if (matches && matches[2]) {
        const mime = matches[1] || uploadedMimeType || 'image/jpeg';
        if (mime.startsWith('image/') || mime === 'application/pdf' || mime.startsWith('video/')) {
          parts.push({
            inlineData: {
              mimeType: mime,
              data: matches[2],
            },
          });
        } else {
          // Handle Office OOXML (.docx / .pptx) or plain base64 text cleanly
          try {
            const buf = Buffer.from(matches[2], 'base64');
            if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b) {
              // Extract readable text from PKZIP XML entries (word/document.xml, ppt/slides/slide*.xml)
              const extractedChunks: string[] = [];
              let offset = 0;
              while (offset + 30 < buf.length && extractedChunks.length < 30) {
                if (buf.readUInt32LE(offset) !== 0x04034b50) break;
                const method = buf.readUInt16LE(offset + 8);
                const compSize = buf.readUInt32LE(offset + 18);
                const nameLen = buf.readUInt16LE(offset + 26);
                const extraLen = buf.readUInt16LE(offset + 28);
                const entryName = buf.toString('utf8', offset + 30, offset + 30 + nameLen);
                const dataStart = offset + 30 + nameLen + extraLen;
                const dataEnd = compSize > 0 ? Math.min(buf.length, dataStart + compSize) : dataStart;
                if (
                  dataEnd > dataStart &&
                  /(document\.xml|slides\/slide\d+\.xml)$/i.test(entryName)
                ) {
                  try {
                    const rawXml =
                      method === 8
                        ? zlib.inflateRawSync(buf.subarray(dataStart, dataEnd)).toString('utf8')
                        : buf.subarray(dataStart, dataEnd).toString('utf8');
                    const cleanXmlText = rawXml
                      .replace(/<[^>]+>/g, ' ')
                      .replace(/\s+/g, ' ')
                      .trim();
                    if (cleanXmlText) extractedChunks.push(cleanXmlText);
                  } catch {}
                }
                if (compSize === 0) break;
                offset = dataEnd;
              }
              plainTextAttach = extractedChunks.join('\n').slice(0, 12000);
            } else {
              plainTextAttach = buf.toString('utf8').slice(0, 12000);
            }
          } catch {}
        }
      }
    } else if (!rawUploaded.startsWith('blob:')) {
      plainTextAttach = extractRelevantContentChunk(rawUploaded, promptText, 4000);
    }
  }

  const cleanUrl = typeof socialUrl === 'string' ? socialUrl.trim() : '';
  const useWebTools = Boolean(cleanUrl && /^https?:\/\//i.test(cleanUrl));

  const fullText = [
    promptText,
    plainTextAttach ? `\n--- محتوى الملف/المستند المرفق ---\n${plainTextAttach}\n` : '',
    cleanUrl ? `\n--- رابط الفيديو/المنشور المرفق للتحليل والاستخراج ---\n${cleanUrl}\n` : '',
  ]
    .filter(Boolean)
    .join('\n');

  parts.push({ text: fullText });

  return {
    contentsPayload: parts.length === 1 ? parts[0].text : { parts },
    useWebTools,
    plainTextAttach,
  };
}

// ==========================================
// API: Dr. Smart Whiteboard Explain (قاعة الدكتور الذكي)
// ==========================================
geminiRouter.post('/explain', async (req: Request, res: Response) => {
  const ip = (req as any).clientIp || '127.0.0.1';
  const estimatedTokens = (req as any).estimatedTokens || 500;

  try {
    const {
      doctorName,
      subject,
      level,
      language,
      lessonTitle,
      userPrompt,
      uploadedContent,
      uploadedMimeType,
      socialUrl,
      videoFrames,
    } = req.body;

    const promptText = `أنت "${doctorName || 'دكتور الميكاترونكس الذكي'}"، أستاذ جامعي يمني خبير في ${subject || 'هندسة الميكاترونكس'}.
المستوى: ${level || 'متوسط'}.
اللغة والأسلوب: ${language === 'en' ? 'English engineering explanation' : 'العربية بلهجة أستاذ جامعي يمني ودودة وواضحة ومحببة للطالب مع المصطلحات الإنجليزية الدقيقة'}.

عنوان الدرس/السؤال: ${lessonTitle || userPrompt || 'استفسار هندسي'}
تفاصيل سؤال الطالب: ${userPrompt || 'اشرح المفهوم المرفق بوضوح على السبورة مع أمثلة واقعية ورسومات توضيحية'}

المطلوب بدقة:
1. حلّل ما أرسله الطالب (نص / صورة / صورة مصورة بالكاميرا / فيديو / ملف / رابط فيديو).
2. اشرحه شرحاً كاملاً مفهوماً يرسخ في ذهن الطالب مع أمثلة واقعية من الحياة والبيئة الصناعية اليمنية والعالمية.
3. ارسم مخططاً توضيحياً للسبورة الذكية (circuit أو gears أو plc أو arduino أو servo أو graph أو mindmap) مع العقد والمعادلات.

يرجى إرجاع الإجابة بتنسيق JSON صالح فقط بالهيكل التالي:
{
  "title": "عنوان المحاضرة/الإجابة",
  "objectives": ["هدف 1", "هدف 2", "هدف 3"],
  "sections": [
    {
      "heading": "عنوان القسم التعليمي",
      "content": "الشرح التفصيلي بأسلوب الدكتور الواضح والمبسط...",
      "whiteboardNotes": "القانون أو الملاحظة المركزة على السبورة",
      "whiteboardDiagramType": "circuit",
      "diagramCommands": ["DRAW_LABEL: المفهوم الهندسي"]
    }
  ],
  "realWorldExamples": [
    {
      "title": "عنوان المثال الواقعي",
      "yemeniAnalogy": "تشبيه عملي من الحياة اليومية اليمنية يقرّب الفكرة فوراً",
      "engineeringApplication": "تطبيق صناعي وميكاتروني حقيقي في المصانع والروبوتات"
    }
  ],
  "visualDiagram": {
    "diagramType": "circuit",
    "diagramTitle": "عنوان الرسم التوضيحي على السبورة",
    "equation": "المعادلة الرياضية أو المنطقية الرئيسية",
    "nodes": [
      { "label": "العنصر 1", "value": "القيمة/الدور", "role": "Input" },
      { "label": "العنصر 2", "value": "القيمة/الدور", "role": "Process" },
      { "label": "العنصر 3", "value": "القيمة/الدور", "role": "Output" }
    ]
  },
  "solvedExample": {
    "problem": "مسألة تطبيقية أو مثال محلول من واقع السؤال",
    "steps": ["خطوة 1", "خطوة 2", "خطوة 3"],
    "finalAnswer": "النتيجة النهائية بالوحدات"
  },
  "summary": "ملخص الدكتور الصوتي المركز بأسلوب أستاذ جامعي يمني ودود ومشجع",
  "quiz": []
}`;

    const { contentsPayload, useWebTools } = buildMultimodalPayload({
      promptText,
      uploadedContent,
      uploadedMimeType,
      videoFrames,
      socialUrl,
    });

    const config: any = useWebTools
      ? { tools: [{ urlContext: {} }, { googleSearch: {} }] }
      : { responseMimeType: 'application/json' };

    const text = await geminiQueue.enqueue(ip, estimatedTokens, async () => {
      return await generateGeminiContentWithRetry({
        contents: contentsPayload,
        config,
      });
    });

    const parsed = parseJsonSafely(text || '{}');

    res.json({
      success: true,
      data: parsed,
      meta: { estimatedTokens, queueStats: geminiQueue.getStats() },
    });
  } catch (error: any) {
    console.error('Gemini Explain Error:', error);
    res.status(500).json({ success: false, error: error.message || 'فشل محرك تحليل الشرح' });
  }
});

// ==========================================
// API: Smart Assistant
// ==========================================
geminiRouter.post('/assistant', async (req: Request, res: Response) => {
  const { mode, userQuery, codeSnippet, imageBase64 } = req.body;

  try {
    const sysInstruction = `أنت مساعد الميكاترونكس الذكي المتخصص في الهندسة الكهربائية، الإلكترونيات، البرمجة (Arduino/C++)، التحكم والروبوتات.
قدم إجابات هندسية دقيقة، موثوقة، مدعومة بالمعادلات والوحدات.`;

    let contentPrompt = userQuery || 'اشرح طريقة اختيار المحرك المناسب للروبوت بناءً على العزم والسرعة.';

    if (mode === 'code_review') {
      const truncatedCode = (codeSnippet || '').slice(0, 3000);
      contentPrompt = `افحص كود الأردوينو/الميكاترونكس التالي، اكتشف أي أخطاء برمجية، قدم الكود المصحح:\n\n\`\`\`cpp\n${truncatedCode}\n\`\`\``;
    } else if (mode === 'circuit_troubleshoot') {
      contentPrompt = `تحليل واستكشاف أعطال الدائرة:\n${userQuery}`;
    }

    const parts: any[] = [];
    if (imageBase64) {
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: cleanBase64,
        },
      });
    }
    parts.push({ text: contentPrompt });

    const text = await generateGeminiContentWithRetry({
      contents: parts.length === 1 ? parts[0].text : { parts },
      config: { systemInstruction: sysInstruction },
    });

    res.json({ success: true, answer: text });
  } catch (error: any) {
    console.error('Gemini Assistant Error:', error);
    res.status(500).json({ success: false, error: error.message || 'حدث خطأ أثناء الاتصال بالمساعد الذكي' });
  }
});

// ==========================================
// API: Arduino Code Generator
// ==========================================
geminiRouter.post('/arduino-gen', async (req: Request, res: Response) => {
  try {
    const { projectDescription, components } = req.body;

    const prompt = `اكتب كود Arduino C++ احترافي ومكتمل لـ:
الوصف: ${projectDescription}
المكونات المتوفرة: ${JSON.stringify(components)}

يرجى إرجاع JSON بالشكل:
{
  "code": "// Arduino C++ Code...",
  "explanation": "شرح العمل وتوصيل الدائرة",
  "pinouts": [
    {"component": "LED", "pin": "13", "description": "توصيل مع المقاومة 220 أوم"}
  ]
}`;

    const text = await generateGeminiContentWithRetry({
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    res.json({ success: true, data: parseJsonSafely(text || '{}') });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// API: «قاعة المحاضرات والسبورة الذكية» (Interactive Lecture Hall)
// Friendly Yemeni Professor Persona (San'ani / Adani / Ta'izzi)
// ==========================================
geminiRouter.post('/lecture-hall', async (req: Request, res: Response) => {
  try {
    const {
      serviceType = 'explain',
      dialect = 'sanani',
      courseSubject = 'electronics',
      topic = '',
      question = '',
      extraDetails = '',
      socialUrl = '',
      uploadedContent = '',
      uploadedMimeType = '',
      videoFrames = [],
      fileName = '',
      stepIndex = 1,
      confusionPoint = '',
    } = req.body || {};

    const dialectGuide: Record<string, string> = {
      sanani: `تحدث باللهجة الصنعانية الأصيلة والمحببة للطلاب:
- استخدم عبارات صنعانية طبيعية ومرحبة: "أهلاً وسهلاً بك يا مهندس"، "شوف يا ابني الموضوع بسيط جداً"، "خلّينا نمشي حبة حبة"، "تذكّر المهندس اليمني ما يعرف مستحيل".
- اضرب أمثلة وتشبيهات من الحياة والبيئة اليمنية في صنعاء (مثل: تشبيه سريان التيار الكهربائي وضغط الجهد بشبكة خزانات ومياه صنعاء، أو تعشيق التروس بتروس المطاحن في سوق الملح).
- حافظ على دقة المصطلحات الهندسية بالإنجليزية (Voltage, Current, PWM, PID, Ladder Logic, Op-Amp, Kinematics, Arduino).`,
      adani: `تحدث باللهجة العدنية الأصيلة المحببة للطلاب:
- استخدم عبارات عدنية ودودة: "يا بوي ركّز معي"، "الموضوع عسل وسهل"، "خلّنا نفكك الدائرة خطوة خطوة"، "والله إنك مهندس شاطر وبطل"، "ما فيش شي صعب على عيال اليمن".
- اضرب أمثلة عملية مع الحفاظ التام على الدقة العلمية والمصطلحات الإنجليزية.`,
      taizzi: `تحدث باللهجة التعزية الأصيلة المحببة للطلاب:
- استخدم عبارات تعزية مألوفة وذكية: "يا خي اسمعني زين"، "الهندسة عقل وفهم مو بس حفظ"، "بنحلها سوا حبة حبة"، "المهندس اليمني ذكي ومبدع بالفطرة".
- اضرب أمثلة عملية ذكية وواضحة مع دقة المصطلحات العلمية.`,
    };

    const courseMap: Record<string, string> = {
      control: 'التحكم الآلي والأتمتة الصناعية (Automatic Control & PLC)',
      electronics: 'الإلكترونيات والدوائر الكهربائية (Electronics & Circuits)',
      mechanics: 'الميكانيكا وعزم التروس (Mechanics & Dynamics)',
      programming: 'المتحكمات المضمنة والبرمجة (Embedded Systems & Arduino)',
      robotics: 'هندسة الروبوتات والذكاء الاصطناعي (Robotics & Kinematics)',
    };

    const currentDialectPrompt = dialectGuide[dialect] || dialectGuide.sanani;
    const currentCourseName = courseMap[courseSubject] || courseMap.electronics;

    const cacheKey = computeCacheKey(
      `lecture_hall_${serviceType}_${dialect}_${courseSubject}`,
      `${topic}_${question}_${extraDetails}_${socialUrl}_${confusionPoint}_${stepIndex}`
    );

    const hasMedia =
      (typeof uploadedContent === 'string' && uploadedContent.trim().length > 0) ||
      (Array.isArray(videoFrames) && videoFrames.length > 0) ||
      Boolean(socialUrl);

    if (!hasMedia) {
      const cached = aiResponseCache.get(cacheKey);
      if (cached) {
        return res.json({ success: true, data: cached, fromCache: true });
      }
    }

    let serviceInstruction = '';

    if (serviceType === 'explain') {
      serviceInstruction = `المهمة: قسم "اشرح لي" داخل قاعة المحاضرات الذكية:
- استخرج جميع الشرح والمفاهيم والمعادلات والخطوات من المحتوى المرفوع بالكامل (سواء نص، صورة، فيديو، ملف، أو رابط فيديو من مواقع التواصل الاجتماعي) مع الأخذ بكل ما طلبه الطالب في "التفاصيل الإضافية".
- اشرح المفهوم بأسلوب الأستاذ اليمني الودود مع تشبيه واقعي من اليمن وتطبيق هندسي صناعي.
- نظم الشرح ليعرض على السبورة الذكية بأنيميشن ذكي وخطوات متسلسلة ورسومات توضيحية تسهل على الطالب الفهم السريع.
- اختتم حديثك بالسؤال الودود: "فهمت ولا نعيدها بطريقة ثانية يا مهندس؟"`;
    } else if (serviceType === 'ask_doctor') {
      serviceInstruction = `المهمة: إجابة تفاعلية مباشرة مع الطالب كأستاذ يمني جالس معه في القاعة:
- ابدأ بترحيب ودود مثل: "سؤالك في الصميم يا مهندس"، "خلّينا نفكر مع بعض حبة حبة".
- أجب بدقة علمية مع التبسيط والرسومات على السبورة.`;
    } else if (serviceType === 'solve_homework') {
      serviceInstruction = `المهمة: تلخيص وتبسيط المحاضرة أو حل النقاط الصعبة خطوة بخطوة:
- قسّم العرض إلى 4 مراحل متتابعة واضحة على السبورة الذكية.`;
    } else if (serviceType === 'quiz_me') {
      serviceInstruction = `المهمة: صياغة سؤال اختبار ذكي على السبورة لقياس فهم الطالب:
- سؤال اختيار من متعدد (4 خيارات، خيار واحد صحيح) مع تفسير يمني مشجع.`;
    } else if (serviceType === 'did_not_understand') {
      serviceInstruction = `المهمة: زر الطوارئ التعليمية (لم أفهم):
- أعد الشرح بطريقة مختلفة تماماً وبمستوى أبسط بكثير وتشبيه فيزيائي بديل.
- ركّز على نقطة الغموض التي حددها الطالب: "${confusionPoint || 'الفكرة الأساسية'}".`;
    }

    const systemPrompt = `أنت "دكتور الميكاترونكس الذكي" - الأستاذ الأكاديمي المرموق والمحبوب لطلاب هندسة الميكاترونكس في الجامعات اليمنية.

🎙️ الهوية الصوتية والإلقائية الإلزامية:
- الصوت والشخصية: أستاذ وأب أكاديمي يمني (ذكر بالغ Adult Male)، عمرك الصوتي بين 40 و 50 سنة.
- ممنوع منعاً باتاً استخدام أي صيغة أو ضمائر أنثوية لنفسك.
- الإلقاء بوقفات تعليمية طبيعية متزنة وفواصل واضحة في حقل doctorSpeech.
${currentDialectPrompt}

المقرر: ${currentCourseName}
الموضوع: ${topic || 'هندسة الميكاترونكس'}
المحتوى/السؤال الأساسي: ${question || 'اشرح لي هذا الدرس بالتفصيل'}
${extraDetails ? `📌 تفاصيل إضافية طلبها الطالب: ${extraDetails}` : ''}
${fileName ? `📎 اسم الملف المرفق: ${fileName}` : ''}

${serviceInstruction}

أرجع النتيجة حصراً بصيغة JSON صالح فقط بالهيكل التالي (بدون نص خارج JSON):
{
  "doctorSpeech": "الشرح الصوتي الكامل والممتع بلهجة يمنية أصيلة وودودة يشمل الترحيب، كل الأفكار المستخرجة، والتشبيه اليمني، والخاتمة...",
  "boardTitle": "عنوان المفهوم المكتوب بخط عريض أعلى السبورة الذكية",
  "boardNotes": [
    "النقطة الرئيسية الأولى المستخرجة من المحتوى",
    "النقطة الرئيسية الثانية والقانون",
    "الخلاصة السريعة للتطبيق الهندسي"
  ],
  "boardEquation": "المعادلة الرياضية الرئيسية بصيغة واضحة",
  "diagramType": "circuit",
  "diagramTitle": "عنوان الرسم التوضيحي المتحرك على السبورة",
  "diagramData": {
    "keyMetrics": ["عنصر 1", "عنصر 2", "عنصر 3"],
    "summary": "وصف سريع لما يوضحه الرسم التوضيحي للطالب",
    "nodes": [
      { "id": "n1", "label": "المدخل Input", "sub": "تفصيل مختصر" },
      { "id": "n2", "label": "المعالجة Process", "sub": "تفصيل مختصر" },
      { "id": "n3", "label": "المخرج Output", "sub": "تفصيل مختصر" }
    ]
  },
  "steps": [
    { "phase": "الخطوة 1: الفكرة الأساسية", "details": "تفصيل واضح مستخرج من المصدر..." },
    { "phase": "الخطوة 2: تحليل القوانين والعلاقات", "details": "شرح المعادلة والرموز..." },
    { "phase": "الخطوة 3: المثال العملي والتطبيق", "details": "تطبيق بالأرقام أو الواقع..." },
    { "phase": "الخطوة 4: الخلاصة الهندسية السريعة", "details": "أهم ما يجب تذكره للامتحان والعمل..." }
  ],
  "realWorldExamples": [
    {
      "title": "مثال واقعي من الحياة والمصانع",
      "yemeniAnalogy": "تشبيه يمني بسيط من الواقع",
      "engineeringApplication": "تطبيق هندسي مباشر في الميكاترونكس"
    }
  ],
  "quiz": {
    "question": "سؤال سريع للتحقق من فهم الطالب...",
    "options": ["أ", "ب", "ج", "د"],
    "correctIndex": 0,
    "explanation": "تفسير الإجابة..."
  },
  "yemeniEncouragement": "تذكّر: المهندس اليمني ما يعرف مستحيل! 🇾🇪",
  "followupOptions": ["اشرح بمثال عملي إضافي", "أعطني مسألة اختبار", "لخّص أهم القوانين"],
  "whiteboardScript": "سكربت السبورة البيضاء المتحركة بنمط [TEXT]...[/TEXT] و [DRAW]...[/DRAW] بالتتابع الزمني. اجعل الرسم ثرياً وممتعاً ودقيقاً ليفهم الطالب بسرعة! قواعد الرسم الإلزامية: مساحة الإحداثيات X من 60 إلى 840 (المنتصف 450) و Y من 40 إلى 385 (المنتصف 210). البطارية العمودية BATTERY(x,y,\"12V\") طرفاها عند (x, y-40) للأعلى و (x, y+40) للأسفل. المقاومة الأفقية RESISTOR(x,y,\"R=100Ω\") طرفاها عند (x-50, y) يساراً و (x+50, y) يميناً. الأوامر المسموحة داخل [DRAW]: CLEAR()، TEXT(\"النص أو المعادلة\", x, y, \"#0F172A\", 18)، BATTERY(x, y, \"V=12V\")، RESISTOR(x, y, \"R=100Ω\")، CAPACITOR(x, y, \"100µF\")، LED(x, y, \"LED\")، MOTOR(x, y, \"DC Motor\")، WAVE(x, y, w, h, \"sine|pwm|step\", \"عنوان الموجة\")، SENSOR(x, y, \"اسم الحساس\")، GEAR(x, y, radius, \"ترس\")، CALLOUT(x, y, \"الفكرة الذهبية للدرس\")، WIRE(x1, y1, x2, y2, \"#0F172A\")، BOX(x, y, w, h, \"عنوان\")، ARROW(x1, y1, x2, y2, \"نص\", \"#0EA5E9\"). صل الأسلاك بدقة مع أطراف العناصر واستخدم WAVE و LED و MOTOR و SENSOR و CALLOUT لجعل السبورة ممتعة ومقنعة!\nمثال:\n[TEXT]أهلاً بك يا مهندس، نرسم الآن مصدر الجهد (البطارية 12 فولت) ثم المقاومة ومصباح LED.[/TEXT]\n[DRAW]\nTEXT(\"الدائرة الكهربائية الأساسية\", 450, 38, \"#0F172A\", 20)\nBATTERY(160, 210, \"12V\")\nWIRE(160, 170, 160, 115, \"#0F172A\")\nWIRE(160, 115, 340, 115, \"#0F172A\")\nRESISTOR(390, 115, \"R = 220Ω\")\nWIRE(440, 115, 575, 115, \"#0F172A\")\nLED(620, 115, \"LED\")\nWIRE(665, 115, 740, 115, \"#0F172A\")\nWIRE(740, 115, 740, 295, \"#0F172A\")\nWIRE(740, 295, 160, 295, \"#0F172A\")\nWIRE(160, 295, 160, 250, \"#0F172A\")\nARROW(460, 82, 560, 82, \"تيار I\", \"#0EA5E9\")\nCALLOUT(450, 350, \"المقاومة تحمي الـ LED بتحديد التيار I = V / R\")\n[/DRAW]"
}`;

    const { contentsPayload, useWebTools } = buildMultimodalPayload({
      promptText: systemPrompt,
      uploadedContent,
      uploadedMimeType,
      videoFrames,
      socialUrl,
    });

    const config: any = useWebTools
      ? { tools: [{ urlContext: {} }, { googleSearch: {} }], maxOutputTokens: 16384 }
      : { responseMimeType: 'application/json', maxOutputTokens: 16384 };

    const rawText = await generateGeminiContentWithRetry({
      contents: contentsPayload,
      config,
    });

    const parsedData = parseJsonSafely(rawText);
    if (parsedData) {
      const existingScript = String(parsedData.whiteboardScript || '');
      const hasDraw = /\[DRAW\]/i.test(existingScript);
      const steps: Array<{ phase?: string; details?: string }> = Array.isArray(parsedData.steps) ? parsedData.steps : [];
      const notes: string[] = Array.isArray(parsedData.boardNotes) ? parsedData.boardNotes : [];

      if (!hasDraw) {
        const title = String(parsedData.boardTitle || parsedData.diagramTitle || 'شرح الدرس التفاعلي').replace(/"/g, "'").slice(0, 52);
        const eq = String(parsedData.boardEquation || 'Understanding = Concept + Practice').replace(/"/g, "'").slice(0, 52);
        const nodes: Array<{ label?: string }> = Array.isArray(parsedData?.diagramData?.nodes) ? parsedData.diagramData.nodes : [];

        const drawParts: string[] = [];
        drawParts.push(`[TEXT]${parsedData.doctorSpeech || title}[/TEXT]`);
        drawParts.push(`[DRAW]\nTEXT("${title}", 450, 36, "#0F172A", 20)`);
        if (nodes.length >= 2) {
          drawParts.push(`BOX(90, 125, 190, 78, "${String(nodes[0]?.label || 'المدخلات').replace(/"/g, "'").slice(0, 22)}")`);
          drawParts.push(`ARROW(286, 164, 354, 164, "تحليل", "#0EA5E9")`);
          drawParts.push(`BOX(360, 125, 190, 78, "${String(nodes[1]?.label || 'المعالجة').replace(/"/g, "'").slice(0, 22)}")`);
          if (nodes[2]) {
            drawParts.push(`ARROW(556, 164, 624, 164, "نتيجة", "#0EA5E9")`);
            drawParts.push(`BOX(630, 125, 190, 78, "${String(nodes[2]?.label || 'المخرج').replace(/"/g, "'").slice(0, 22)}")`);
          }
        } else {
          drawParts.push(`BATTERY(180, 200, "12V")`);
          drawParts.push(`WIRE(180, 160, 180, 105, "#0F172A")`);
          drawParts.push(`WIRE(180, 105, 400, 105, "#0F172A")`);
          drawParts.push(`RESISTOR(450, 105, "R")`);
          drawParts.push(`WIRE(500, 105, 720, 105, "#0F172A")`);
          drawParts.push(`WIRE(720, 105, 720, 290, "#0F172A")`);
          drawParts.push(`WIRE(720, 290, 180, 290, "#0F172A")`);
          drawParts.push(`WIRE(180, 290, 180, 240, "#0F172A")`);
        }
        drawParts.push(`TEXT("${eq}", 450, 342, "#0284C7", 19)\n[/DRAW]`);
        if (notes.length > 0) {
          drawParts.push(`[TEXT]${notes.map((n, i) => `${i + 1}. ${n}`).join('\n')}[/TEXT]`);
        }
        for (const st of steps) {
          if (st?.phase || st?.details) {
            drawParts.push(`[TEXT]${st.phase ? st.phase + ': ' : ''}${st.details || ''}[/TEXT]`);
          }
        }
        parsedData.whiteboardScript = drawParts.join('\n');
      } else if (steps.length > 0 && !existingScript.includes(steps[0]?.phase || '')) {
        const extraSteps = steps
          .filter((st) => st?.phase || st?.details)
          .map((st) => `[TEXT]${st.phase ? st.phase + ': ' : ''}${st.details || ''}[/TEXT]`)
          .join('\n');
        parsedData.whiteboardScript = `${existingScript}\n${extraSteps}`;
      }
    }

    if (!hasMedia && parsedData) {
      aiResponseCache.set(cacheKey, parsedData, 2 * 3600 * 1000);
    }

    res.json({ success: true, data: parsedData });
  } catch (error: any) {
    console.error('[Lecture Hall API Error]:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'حدث خطأ أثناء معالجة المحاضرة في قاعة المحاضرات.',
    });
  }
});

// ==========================================
// API: «السبورة البيضاء المتحركة المباشرة» ([TEXT] & [DRAW] System Prompt)
// ==========================================
geminiRouter.post('/whiteboard', async (req: Request, res: Response) => {
  try {
    const { question = '', dialect = 'sanani' } = req.body || {};
    if (!String(question).trim()) {
      return res.status(400).json({ success: false, error: 'يرجى كتابة السؤال أولاً.' });
    }

    const dialectNote =
      dialect === 'adani' ? 'العدنية' : dialect === 'taizzi' ? 'التعزية' : 'الصنعانية';

    const whiteboardSystemPrompt = `أنت أستاذ جامعي يمني خبير في هندسة الميكاترونكس والدوائر الكهربائية (صوت وشخصية ذكر بالغ 40-50 سنة بلهجة ${dialectNote} دافئة وواثقة)، وتستخدم "سبورة بيضاء متحركة" للشرح في خدمتي "اشرح لي" و"حل أسئلتي".

يجب عليك الالتزام الصارم بتنسيق الرد التالي فقط دون أي مقدمات خارج الوسوم، حيث تفصل بين الشرح المكتوب وأوامر الرسم الهندسي بالتتابع الزمني:

1. ضع كل فقرة شرح أو خطوة حل باللهجة اليمنية الواضحة والدافئة داخل الوسم:
[TEXT] ... [/TEXT]

2. ضع أوامر الرسم المناسبة لكل خطوة مباشرة بعدها داخل الوسم:
[DRAW] ... [/DRAW]

3. مساحة الإحداثيات المتاحة على السبورة هي:
- العرض X: من 60 إلى 840 (المنتصف 450)
- الارتفاع Y: من 40 إلى 390 (المنتصف 210)
- البطارية العمودية تتصل طرفاها عند (x, y - 40) للأعلى و (x, y + 40) للأسفل.
- المقاومة الأفقية تتصل طرفاها عند (x - 50, y) لليسار و (x + 50, y) لليمين.

4. الأوامر المسموح بها داخل [DRAW]:
- CLEAR()
- TEXT("النص أو المعادلة", x, y, "#0F172A", 18)
- BATTERY(x, y, "V=12V")
- RESISTOR(x, y, "R=100Ω")
- CAPACITOR(x, y, "100µF")
- LED(x, y, "LED")
- MOTOR(x, y, "DC Motor")
- WAVE(x, y, w, h, "sine|pwm|step", "عنوان الموجة")
- SENSOR(x, y, "حساس")
- GEAR(x, y, 34, "ترس")
- CALLOUT(x, y, "الفكرة الذهبية")
- WIRE(x1, y1, x2, y2, "#0F172A")
- BOX(x, y, w, h, "عنوان")
- ARROW(x1, y1, x2, y2, "نص", "#0EA5E9")

سؤال الطالب: ${question}`;

    const rawText = await generateGeminiContentWithRetry({
      contents: [{ role: 'user', parts: [{ text: whiteboardSystemPrompt }] }],
      config: { maxOutputTokens: 4096 },
    });

    res.json({ success: true, responseText: rawText });
  } catch (error: any) {
    console.error('[Whiteboard API Error]:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'حدث خطأ أثناء الاتصال بالسبورة البيضاء.',
    });
  }
});

// ==========================================
// API: «حل أسئلتي» (Solve Up To 30+ Questions across All Exam Formats)
// Supports: أتمتة (Automation), اختيارات (MCQ), صح وخطأ (True/False), مقالي (Essay), مباشر (Direct)
// ==========================================
geminiRouter.post('/solve-questions', async (req: Request, res: Response) => {
  const ip = (req as any).clientIp || '127.0.0.1';
  const estimatedTokens = (req as any).estimatedTokens || 1500;

  try {
    const {
      questionsText = '',
      extraNotes = '',
      uploadedContent = '',
      uploadedMimeType = '',
      videoFrames = [],
      fileName = '',
      dialect = 'sanani',
    } = req.body || {};

    if (!questionsText.trim() && !uploadedContent.trim() && (!videoFrames || videoFrames.length === 0)) {
      return res.status(400).json({
        success: false,
        error: 'يرجى كتابة الأسئلة أو رفع ورقة الأسئلة (صورة / ملف / فيديو) ثم الضغط على "حل".',
      });
    }

    const solvePrompt = `أنت "دكتور الميكاترونكس الذكي" المتخصص في حل جميع الأسئلة والاختبارات الهندسية والجامعية بدقة 100%.

المطلوب منك في خدمة "حل أسئلتي":
1. اقرأ واستخرج **جميع الأسئلة الموجودة** في النص أو الصورة أو ورقة الأسئلة أو الفيديو أو الملف المرفوع **دون تجاهل أي سؤال حتى لو وصلت إلى 30 سؤالاً أو أكثر في ورقة واحدة!**.
2. صنّف كل سؤال بدقة إلى أحد الأنواع الخمسة التالية:
   - "automation": أسئلة أتمتة / اختيار من متعدد سريع / بنوك أسئلة مؤتمتة
   - "mcq": أسئلة اختيارات متعددة (أ، ب، ج، د)
   - "true_false": أسئلة صح وخطأ (True / False)
   - "essay": أسئلة مقالية وشرح نظري
   - "direct": أسئلة مباشرة (مسائل حسابية، تعاريف، قوانين، إكمال فراغ)
3. لكل سؤال:
   - اكتب **finalAnswerSummary**: خلاصة الإجابة النهائية الدقيقة والمباشرة (مثلاً: "الإجابة الصحيحة: ب) 24 فولت" أو "صح" أو "I = 2.5 A").
   - اكتب **reasonAndExplanation**: **السبب للوصول لهذا الحل** بوضوح هندسي مبسط يجعل الطالب يفهم لماذا هذه هي الإجابة الصحيحة وليس غيرها!
   - اكتب **steps**: خطوات الحل المرتبة إذا كان السؤال حسابياً أو تحليلياً.
4. تحدث في **doctorOverviewSpeech** بلهجة أستاذ جامعي يمني (${dialect === 'adani' ? 'عدنية' : dialect === 'taizzi' ? 'تعزية' : 'صنعانية'}) يلخص فيها محاور الأسئلة وكيفية التعامل معها في الامتحان.
5. أرجع **boardSummaryNotes** و **diagramType** المناسب لعرض ملخص الورقة على السبورة الذكية.

نص الأسئلة المرسلة من الطالب:
${questionsText || '(انظر ورقة الأسئلة / الملف / الصورة / الفيديو المرفق)'}
${extraNotes ? `\nملاحظات إضافية من الطالب: ${extraNotes}` : ''}
${fileName ? `\nاسم الملف المرفق: ${fileName}` : ''}

أرجع الإجابة حصراً بصيغة JSON صالح فقط بالهيكل التالي:
{
  "examTitle": "عنوان ورقة الأسئلة أو المادة المستخرجة",
  "subjectArea": "التخصص/المادة (مثل: إلكترونيات القوى، تحكم آلي، دوائر كهربائية)",
  "totalQuestionsFound": 1,
  "doctorOverviewSpeech": "ملخص صوتي ودود بلهجة يمنية دافئة (صوت أستاذ جامعي) يشرح فكرة الأسئلة ويطمئن الطالب...",
  "boardSummaryNotes": [
    "أهم قاعدة أو قانون متكرر في هذه الأسئلة",
    "نصيحة ذهبية لتجنب الأخطاء الشائعة في هذا الامتحان",
    "ملخص توزيع الأسئلة"
  ],
  "boardKeyFormula": "أهم قانون رئيسي في الورقة",
  "diagramType": "circuit",
  "whiteboardScript": "سكربت السبورة البيضاء المتحركة لملخص حل الأسئلة يفصل بين [TEXT]...[/TEXT] وأوامر الرسم الثرية [DRAW]...[/DRAW] في مساحة X: 60..840, Y: 40..390 باستخدام الأوامر: CLEAR()، WIRE(x1,y1,x2,y2,\"#0F172A\")، BATTERY(x,y,\"12V\")، RESISTOR(x,y,\"R\")، CAPACITOR(x,y,\"C\")، LED(x,y,\"LED\")، MOTOR(x,y,\"Motor\")، WAVE(x,y,220,105,\"sine|pwm|step\",\"الموجة\")، SENSOR(x,y,\"Sensor\")، GEAR(x,y,34,\"Gear\")، CALLOUT(x,y,\"القاعدة الذهبية\")، BOX(x,y,w,h,\"نص\")، ARROW(x1,y1,x2,y2,\"نص\",\"#0EA5E9\")، TEXT(\"نص\",x,y,\"#0F172A\",18).",
  "questions": [
    {
      "questionNumber": 1,
      "questionText": "نص السؤال المستخرج كاملاً بوضوح",
      "questionType": "mcq",
      "options": ["أ) ...", "ب) ...", "ج) ...", "د) ..."],
      "finalAnswerSummary": "خلاصة الحل والإجابة النهائية الدقيقة",
      "reasonAndExplanation": "السبب العلمي والمنطقي للوصول لهذا الحل بأسلوب واضح ومقنع للطالب...",
      "steps": ["الخطوة 1...", "الخطوة 2..."],
      "keyFormula": "القانون المستخدم إن وجد"
    }
  ]
}`;

    const { contentsPayload, useWebTools } = buildMultimodalPayload({
      promptText: solvePrompt,
      uploadedContent,
      uploadedMimeType,
      videoFrames,
    });

    const config: any = useWebTools
      ? { tools: [{ urlContext: {} }, { googleSearch: {} }], maxOutputTokens: 32768 }
      : { responseMimeType: 'application/json', maxOutputTokens: 32768 };

    const rawText = await geminiQueue.enqueue(ip, estimatedTokens, async () => {
      return await generateGeminiContentWithRetry({
        contents: contentsPayload,
        config,
      });
    });

    const parsedData = parseJsonSafely(rawText || '{}');
    if (Array.isArray(parsedData.questions)) {
      parsedData.totalQuestionsFound = parsedData.questions.length;
    }

    if (parsedData) {
      const existingScript = String(parsedData.whiteboardScript || '');
      const hasDraw = /\[DRAW\]/i.test(existingScript);
      const qList: Array<{
        questionNumber?: number;
        questionText?: string;
        finalAnswerSummary?: string;
        reasonAndExplanation?: string;
        steps?: string[];
        keyFormula?: string;
      }> = Array.isArray(parsedData.questions) ? parsedData.questions : [];

      const qBlocks = qList.slice(0, 12).map((q, idx) => {
        const num = q.questionNumber || idx + 1;
        const stepsTxt = Array.isArray(q.steps) && q.steps.length > 0 ? `\nالخطوات: ${q.steps.join(' ← ')}` : '';
        return `[TEXT]سؤال #${num}: ${q.questionText || ''}\n✅ الحل: ${q.finalAnswerSummary || ''}\n💡 السبب: ${q.reasonAndExplanation || ''}${stepsTxt}[/TEXT]`;
      });

      if (!hasDraw) {
        const title = String(parsedData.examTitle || 'ملخص حل الأسئلة').replace(/"/g, "'").slice(0, 50);
        const eq = String(parsedData.boardKeyFormula || qList[0]?.keyFormula || 'Solution = Logic + Formula').replace(/"/g, "'").slice(0, 52);
        parsedData.whiteboardScript = [
          `[TEXT]${parsedData.doctorOverviewSpeech || title}[/TEXT]`,
          `[DRAW]\nTEXT("${title}", 450, 36, "#0F172A", 20)`,
          `BOX(100, 125, 200, 78, "استخراج السؤال")\nARROW(308, 164, 368, 164, "تحليل", "#0EA5E9")`,
          `BOX(374, 125, 200, 78, "تطبيق القانون")\nARROW(582, 164, 642, 164, "الحل", "#0EA5E9")`,
          `BOX(648, 125, 175, 78, "النتيجة والسبب")`,
          `TEXT("${eq}", 450, 342, "#0284C7", 19)\n[/DRAW]`,
          ...qBlocks,
        ].join('\n');
      } else if (qBlocks.length > 0 && !existingScript.includes('سؤال #')) {
        parsedData.whiteboardScript = `${existingScript}\n${qBlocks.join('\n')}`;
      }
    }

    res.json({ success: true, data: parsedData });
  } catch (error: any) {
    console.error('[Solve Questions API Error]:', error);
    res.status(500).json({
      success: false,
      error: error?.message || 'حدث خطأ أثناء استخراج وحل الأسئلة.',
    });
  }
});

// ==========================================
// NEURAL ADULT MALE ARABIC TTS ENDPOINT
// Uses Gemini 3.8 Neural TTS with guaranteed Adult Male voice (Charon/Fenrir)
// Eliminates browser/OS female fallback and Arabic word/letter chopping
// ==========================================

function cleanTextForNeuralTTS(rawText: string): string {
  return String(rawText || '')
    .replace(/\[DRAW\][\s\S]*?\[\/DRAW\]/gi, ' كما هو مرسوم وموضح أمامك على السبورة. ')
    .replace(/\[\/?TEXT\]/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' الكود البرمجي الموضح على السبورة. ')
    .replace(/\\\(.*?\\\)/g, ' المعادلة الموضحة ')
    .replace(/\$(.*?)\$/g, ' المعادلة ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[*_#`~[\]()<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitArabicTextForTTS(text: string, maxChars = 750): string[] {
  if (!text) return [];
  if (text.length <= maxChars) return [text];

  const sentences = text.split(/(?<=[.!?؟\n])\s+/);
  const chunks: string[] = [];
  let buffer = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if ((buffer ? `${buffer} ${trimmed}` : trimmed).length <= maxChars) {
      buffer = buffer ? `${buffer} ${trimmed}` : trimmed;
    } else {
      if (buffer) chunks.push(buffer);
      if (trimmed.length <= maxChars) {
        buffer = trimmed;
      } else {
        const words = trimmed.split(/\s+/);
        let wordBuf = '';
        for (const w of words) {
          if ((wordBuf ? `${wordBuf} ${w}` : w).length <= maxChars) {
            wordBuf = wordBuf ? `${wordBuf} ${w}` : w;
          } else {
            if (wordBuf) chunks.push(wordBuf);
            wordBuf = w;
          }
        }
        buffer = wordBuf;
      }
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks.slice(0, 4); // Keep latency fast & reliable (up to ~3,000 chars of spoken lecture)
}

function mergeWavBuffers(buffers: Buffer[]): Buffer {
  if (buffers.length === 0) return Buffer.alloc(0);
  if (buffers.length === 1) return buffers[0];

  const first = buffers[0];
  const isRiff = first.length > 44 && first.subarray(0, 4).toString('ascii') === 'RIFF';
  if (!isRiff) {
    return Buffer.concat(buffers);
  }

  const header = Buffer.from(first.subarray(0, 44));
  const pcmParts: Buffer[] = [first.subarray(44)];
  for (let i = 1; i < buffers.length; i++) {
    const b = buffers[i];
    if (b.length > 44 && b.subarray(0, 4).toString('ascii') === 'RIFF') {
      pcmParts.push(b.subarray(44));
    } else {
      pcmParts.push(b);
    }
  }

  const combinedPcm = Buffer.concat(pcmParts);
  const result = Buffer.concat([header, combinedPcm]);
  result.writeUInt32LE(36 + combinedPcm.length, 4);
  result.writeUInt32LE(combinedPcm.length, 40);
  return result;
}

geminiRouter.post('/tts', async (req: Request, res: Response) => {
  try {
    const { text, lang = 'ar' } = req.body || {};
    const cleaned = cleanTextForNeuralTTS(String(text || ''));
    if (!cleaned) {
      return res.status(400).json({ success: false, error: 'النص المطلوب تحويله إلى صوت فارغ.' });
    }

    const cacheKey = computeCacheKey('neural_tts_male_charon', cleaned, String(lang));
    const cached = aiResponseCache.get(cacheKey);
    if (cached) {
      return res.json({ success: true, cached: true, ...cached });
    }

    const chunks = splitArabicTextForTTS(cleaned, 750);
    const voiceStyle =
      lang === 'en'
        ? 'Warm, authoritative, resonant 45-year-old male university engineering professor speaking clear fluent English at a calm measured pace.'
        : 'صوت رجل بالغ وقور ودافئ وواثق، أستاذ جامعي يمني في الهندسة عمره 45 عاماً، ينطق العربية الفصحى واليمنية المهذبة بسلاسة كاملة ومخارج حروف واضحة ومتصلة دون تقطيع أو تكسير للكلمات، بنبرة أبوية هادئة ومشجعة.';

    const ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
    const maleVoices = ['Charon', 'Fenrir'];

    const { wavBuffers, usedModel, usedVoice } = await executeWithGeminiKeyFailover(
      async (ai) => {
        const localBuffers: Buffer[] = [];
        let localModel = ttsModels[0];
        let localVoice = maleVoices[0];

        for (const chunkText of chunks) {
          let chunkBuf: Buffer | null = null;
          let lastErr: any = null;

          for (const modelName of ttsModels) {
            for (const voiceName of maleVoices) {
              try {
                const response = await ai.models.generateContent({
                  model: modelName,
                  contents: [
                    {
                      role: 'user',
                      parts: [
                        {
                          text: chunkText,
                          speechMetadata: {
                            style: voiceStyle,
                          },
                        },
                      ],
                    },
                  ],
                  config: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                      languageCode: lang === 'en' ? 'en' : 'ar',
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName },
                      },
                    },
                  },
                });

                const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
                if (base64Audio) {
                  chunkBuf = Buffer.from(base64Audio, 'base64');
                  localModel = modelName;
                  localVoice = voiceName;
                  break;
                }
              } catch (err: any) {
                lastErr = err;
                console.warn(
                  `[Neural TTS] ${modelName}/${voiceName} fallback:`,
                  sanitizeAiErrorMessage(err?.message || '').slice(0, 120)
                );
              }
            }
            if (chunkBuf) break;
          }

          if (!chunkBuf) {
            throw lastErr || new Error('تعذر توليد الصوت الذكوري من خادم الذكاء الصوتي.');
          }
          localBuffers.push(chunkBuf);
        }

        return { wavBuffers: localBuffers, usedModel: localModel, usedVoice: localVoice };
      },
      { tts: true, operationName: 'Neural TTS' }
    );

    const finalWav = mergeWavBuffers(wavBuffers);
    const payload = {
      audioBase64: finalWav.toString('base64'),
      mimeType: 'audio/wav',
      voiceName: usedVoice,
      model: usedModel,
      persona: 'adult_male_professor',
    };

    aiResponseCache.set(cacheKey, payload, 6 * 3600 * 1000);
    return res.json({ success: true, ...payload });
  } catch (error: any) {
    console.error('[Neural TTS API Error]:', error?.message || error);
    return res.status(500).json({
      success: false,
      error: error?.message || 'حدث خطأ أثناء توليد الصوت العربي الذكوري.',
    });
  }
});

// ==========================================
// UPLOAD & ANALYZE STUDENT FILE (PDF / IMAGE -> GEMINI)
// ==========================================
const STUDENT_FILE_SYSTEM_PROMPT =
  'أنت دكتور الميكاترونكس. اقرأ هذا الملف بدقة، ثم قم بتلخيصه في نقاط واضحة، واشرح المفاهيم الصعبة فيه بلهجة يمنية مبسطة. إذا واجهت مسائل رياضية أو دوائر، قم بحلها خطوة بخطوة.';

const MAX_STUDENT_FILE_BYTES = 25 * 1024 * 1024; // 25 MB hard cap
const INLINE_DATA_THRESHOLD_BYTES = 10 * 1024 * 1024; // Use Gemini File API above 10 MB

function isAllowedSupabaseStorageUrl(rawUrl: string): { ok: boolean; parsed?: URL; reason?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, reason: 'بروتوكول الرابط غير مدعوم.' };
    }
    const host = parsed.hostname.toLowerCase();
    // Block loopback, private, and cloud metadata addresses
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('169.254.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.includes(':')
    ) {
      return { ok: false, reason: 'غير مسموح بالوصول إلى عناوين الشبكة الداخلية.' };
    }

    const configuredUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    let configuredHost = '';
    if (configuredUrl) {
      try {
        configuredHost = new URL(configuredUrl).hostname.toLowerCase();
      } catch {
        configuredHost = '';
      }
    }

    const isStandardSupabaseHost = /^[a-z0-9-]+\.supabase\.(co|in)$/i.test(host);
    const matchesConfiguredHost = Boolean(configuredHost && host === configuredHost);

    if (!isStandardSupabaseHost && !matchesConfiguredHost) {
      return { ok: false, reason: 'رابط الملف يجب أن يكون من خادم التخزين المعتمد (Supabase Storage).' };
    }

    return { ok: true, parsed };
  } catch {
    return { ok: false, reason: 'رابط الملف غير صالح.' };
  }
}

function normalizeAllowedMimeType(rawMime?: string, fileName?: string): string | null {
  const mime = (rawMime || '').toLowerCase().split(';')[0].trim();
  const lowerName = (fileName || '').toLowerCase();
  if (mime === 'application/pdf' || (!mime && lowerName.endsWith('.pdf'))) {
    return 'application/pdf';
  }
  if (mime === 'image/png' || (!mime && lowerName.endsWith('.png'))) {
    return 'image/png';
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg' || (!mime && /\.(jpe?g)$/.test(lowerName))) {
    return 'image/jpeg';
  }
  if (mime === 'image/webp' || (!mime && lowerName.endsWith('.webp'))) {
    return 'image/webp';
  }
  if (mime.startsWith('image/')) {
    return mime;
  }
  return null;
}

geminiRouter.post('/analyze-student-file', async (req: Request, res: Response) => {
  let geminiUploadedFileName: string | null = null;
  let fileApiClient: GoogleGenAI | null = null;
  try {
    const {
      fileUrl,
      fileName,
      fileType,
      extractedText,
      studentNote,
      inlineBase64,
      supabaseAccessToken,
    } = req.body || {};

    const cleanFileName = String(fileName || 'lecture_file.pdf').slice(0, 180);
    const resolvedMime = normalizeAllowedMimeType(fileType, cleanFileName);

    if (!resolvedMime) {
      return res.status(400).json({
        success: false,
        error: 'نوع الملف غير مدعوم. يرجى رفع ملف PDF أو صورة واضحة للمحاضرة (PNG / JPG / WEBP).',
      });
    }

    let fileBuffer: Buffer | null = null;
    let effectiveMime = resolvedMime;

    // 1. Prefer fetching securely from validated Supabase Storage URL
    if (typeof fileUrl === 'string' && fileUrl.trim()) {
      const check = isAllowedSupabaseStorageUrl(fileUrl.trim());
      if (!check.ok || !check.parsed) {
        return res.status(400).json({
          success: false,
          error: check.reason || 'رابط الملف غير مصرح به.',
        });
      }

      const fetchHeaders: Record<string, string> = {};
      if (typeof supabaseAccessToken === 'string' && supabaseAccessToken.trim()) {
        fetchHeaders['Authorization'] = `Bearer ${supabaseAccessToken.trim()}`;
      }

      const fileRes = await fetch(check.parsed.toString(), {
        method: 'GET',
        headers: Object.keys(fetchHeaders).length > 0 ? fetchHeaders : undefined,
        signal: AbortSignal.timeout(25000),
      });

      if (fileRes.ok) {
        const contentLenHeader = Number(fileRes.headers.get('content-length') || 0);
        if (contentLenHeader > MAX_STUDENT_FILE_BYTES) {
          return res.status(413).json({
            success: false,
            error: 'حجم الملف كبير جداً (الحد الأقصى 25 ميجابايت). يرجى ضغط الملف أو تقسيمه ثم إعادة المحاولة.',
          });
        }
        const arrayBuf = await fileRes.arrayBuffer();
        if (arrayBuf.byteLength > MAX_STUDENT_FILE_BYTES) {
          return res.status(413).json({
            success: false,
            error: 'حجم الملف كبير جداً (الحد الأقصى 25 ميجابايت).',
          });
        }
        fileBuffer = Buffer.from(arrayBuf);
        const headerMime = normalizeAllowedMimeType(fileRes.headers.get('content-type') || undefined, cleanFileName);
        if (headerMime) {
          effectiveMime = headerMime;
        }
      } else if (!inlineBase64) {
        return res.status(502).json({
          success: false,
          error: `تعذر تحميل الملف من التخزين السحابي (HTTP ${fileRes.status}). تأكد من أن Bucket "student_uploads" عام (Public) أو أعد رفع الملف.`,
        });
      }
    }

    // 2. Fallback to inlineBase64 if supplied directly
    if (!fileBuffer && typeof inlineBase64 === 'string' && inlineBase64.trim()) {
      const cleanedB64 = inlineBase64.replace(/^data:[^;]+;base64,/, '').trim();
      const buf = Buffer.from(cleanedB64, 'base64');
      if (buf.byteLength > MAX_STUDENT_FILE_BYTES) {
        return res.status(413).json({
          success: false,
          error: 'حجم الملف كبير جداً (الحد الأقصى 25 ميجابايت).',
        });
      }
      fileBuffer = buf;
    }

    const safeExtractedText =
      typeof extractedText === 'string' ? extractedText.trim().slice(0, 28000) : '';

    if ((!fileBuffer || fileBuffer.byteLength === 0) && !safeExtractedText) {
      return res.status(400).json({
        success: false,
        error: 'لم يتم العثور على محتوى الملف لتحليله. تأكد من رابط الملف أو أعد رفعه.',
      });
    }

    let usedFileApi = false;
    const textPromptLines = [
      `اسم الملف المرفوع: ${cleanFileName}`,
      studentNote ? `ملاحظة الطالب: ${String(studentNote).slice(0, 500)}` : '',
      safeExtractedText
        ? `\n--- نص مستخرج أولياً من الملف للمساعدة ---\n${safeExtractedText}\n`
        : '',
      `المطلوب تنفيذه الآن:`,
      `1. اقرأ كامل محتوى الملف بدقة عالية (بما في ذلك المعادلات والرسومات والدوائر).`,
      `2. قدّم ملخصاً منظماً في نقاط واضحة وعناوين فرعية (Markdown).`,
      `3. اشرح المفاهيم الصعبة والمصطلحات الهندسية بأسلوب الدكتور اليمني المبسط والقريب للطالب.`,
      `4. إذا احتوى الملف على مسائل رياضية أو هندسية أو دوائر كهربائية/إلكترونية، قم بحلها خطوة بخطوة مع كتابة القوانين والنتائج النهائية بوضوح.`,
    ]
      .filter(Boolean)
      .join('\n');

    let analysisText = '';
    if (fileBuffer && fileBuffer.byteLength > INLINE_DATA_THRESHOLD_BYTES) {
      usedFileApi = true;
      analysisText = await executeWithGeminiKeyFailover(
        async (ai) => {
          const blob = new Blob([new Uint8Array(fileBuffer!)], { type: effectiveMime });
          const uploaded = await ai.files.upload({
            file: blob,
            config: {
              mimeType: effectiveMime,
              displayName: cleanFileName,
            },
          });
          if (!uploaded.uri) {
            throw new Error('تعذر رفع الملف إلى Gemini File API.');
          }
          geminiUploadedFileName = uploaded.name || null;
          fileApiClient = ai;
          const parts = [
            {
              fileData: {
                fileUri: uploaded.uri,
                mimeType: uploaded.mimeType || effectiveMime,
              },
            },
            { text: textPromptLines },
          ];
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: { parts },
            config: {
              systemInstruction: STUDENT_FILE_SYSTEM_PROMPT,
            },
          });
          return response.text || '';
        },
        { operationName: 'Analyze Student Large File' }
      );
    } else {
      const parts: any[] = [];
      if (fileBuffer && fileBuffer.byteLength > 0) {
        parts.push({
          inlineData: {
            mimeType: effectiveMime,
            data: fileBuffer.toString('base64'),
          },
        });
      }
      parts.push({ text: textPromptLines });
      analysisText = await generateGeminiContentWithRetry({
        contents: { parts },
        config: {
          systemInstruction: STUDENT_FILE_SYSTEM_PROMPT,
        },
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: 'gemini-3.1-flash-lite',
        maxAttempts: 3,
      });
    }

    if (!analysisText.trim()) {
      throw new Error('لم يُرجع الذكاء الاصطناعي نصاً للتحليل. يرجى المحاولة مرة أخرى.');
    }

    return res.json({
      success: true,
      analysis: analysisText,
      fileName: cleanFileName,
      method: usedFileApi ? 'file_api' : 'inline_data',
    });
  } catch (error: any) {
    console.error('[Analyze Student File Error]:', sanitizeAiErrorMessage(error?.message || String(error)));
    return res.status(500).json({
      success: false,
      error: sanitizeAiErrorMessage(error?.message || 'حدث خطأ أثناء تحليل الملف عبر Gemini. يرجى المحاولة مجدداً.'),
    });
  } finally {
    if (geminiUploadedFileName) {
      try {
        const cleanupClient = fileApiClient || getGeminiClient();
        await cleanupClient.files.delete({ name: geminiUploadedFileName });
      } catch {
        // Ignore cleanup failure for temporary Gemini file
      }
    }
  }
});

// Mount geminiRouter on /api/gemini, /gemini, and /api
app.use('/api/gemini', geminiRouter);
app.use('/gemini', geminiRouter);
app.use('/api', geminiRouter);

// ==========================================
// SUBSCRIPTIONS & OWNER STORE
// ==========================================

let activationCodesStore = [...SEEDED_ACTIVATION_CODES];

interface SecurityLogEntry {
  id: string;
  timestamp: string;
  event: string;
  category: 'auth' | 'redemption' | 'security' | 'system' | 'ai_quota';
  ip: string;
  details: string;
  severity: 'info' | 'warning' | 'danger';
}

const securityAuditLogs: SecurityLogEntry[] = [
  {
    id: 'log_init_1',
    timestamp: new Date().toISOString(),
    event: 'تهيئة 300 كود اشتراك سنوياً',
    category: 'system',
    ip: '127.0.0.1',
    details: 'تم استيراد وتهيئة 300 كود اشتراك بنجاح بمبلغ 4000 ريال يمني ومدى 365 يوماً.',
    severity: 'info',
  },
];

const activeOwnerSessions = new Set<string>();
const activeDoctorSessions = new Set<string>();
const failedLoginAttempts = new Map<string, { count: number; lockedUntil: number | null }>();

const getEnvOwnerConfig = () => ({
  email: (process.env.OWNER_EMAIL || '').trim(),
  password: (process.env.OWNER_PASSWORD || '').trim(),
  pin: (process.env.OWNER_PIN || '').trim(),
});

const getEnvDoctorPasscode = () => (process.env.DOCTOR_PASSCODE || '').trim();

interface ClaimedOwnerCredentials {
  email: string;
  passwordHash: string;
  passwordSalt: string;
  pinHash: string;
  pinSalt: string;
}

interface ClaimedDoctorCredentials {
  passcodeHash: string;
  passcodeSalt: string;
}

let claimedOwnerCredentials: ClaimedOwnerCredentials | null = null;
let claimedDoctorCredentials: ClaimedDoctorCredentials | null = null;

function hashSecretScrypt(secret: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { hash, salt };
}

function timingSafeMatch(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function verifyScryptHash(input: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(input, salt, 64);
  const storedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function isOwnerAuthConfigured(): boolean {
  const envCfg = getEnvOwnerConfig();
  return Boolean(envCfg.email && envCfg.password && envCfg.pin) || claimedOwnerCredentials !== null;
}

function isDoctorAuthConfigured(): boolean {
  return Boolean(getEnvDoctorPasscode()) || claimedDoctorCredentials !== null;
}

function addAuditLog(log: Omit<SecurityLogEntry, 'id' | 'timestamp'>) {
  const newLog: SecurityLogEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...log,
  };
  securityAuditLogs.unshift(newLog);
  if (securityAuditLogs.length > 200) {
    securityAuditLogs.pop();
  }
}

// Router for Subscriptions
const subscriptionsRouter = express.Router();

interface UserSubscriptionRecord {
  email: string;
  name: string;
  role: 'student' | 'engineer' | 'owner';
  status: 'active' | 'trial' | 'trial_expired' | 'expired';
  codeUsed?: string;
  trialStartedAt: string;
  trialExpiresAt: string;
  activatedAt?: string;
  expiresAt?: string;
  priceYER: number;
  durationDays: number;
}

const userSubscriptionsStore = new Map<string, UserSubscriptionRecord>();

subscriptionsRouter.post('/check-access', (req: Request, res: Response) => {
  const { email, role, subscription } = req.body || {};

  if (role === 'owner') {
    return res.json({
      success: true,
      isAccessAllowed: true,
      statusType: 'owner',
      formattedCountdown: 'مالك المنصة الإدارية',
    });
  }

  const cleanEmail = String(email || '').trim().toLowerCase();
  let userSub = userSubscriptionsStore.get(cleanEmail);

  if (!userSub && subscription) {
    const now = new Date();
    const nowIso = now.toISOString();
    const trialExp = subscription.trialExpiresAt || new Date(now.getTime() + 24 * 3600 * 1000).toISOString();

    userSub = {
      email: cleanEmail || 'student@mechatronics.dr-smart.edu',
      name: subscription.name || 'طالب ميكاترونكس',
      role: 'student',
      status: subscription.status || 'trial',
      codeUsed: subscription.codeUsed,
      trialStartedAt: subscription.trialStartedAt || nowIso,
      trialExpiresAt: trialExp,
      activatedAt: subscription.activatedAt,
      expiresAt: subscription.expiresAt,
      priceYER: 4000,
      durationDays: 365,
    };
    userSubscriptionsStore.set(cleanEmail, userSub);
  }

  if (userSub && userSub.status === 'active' && userSub.codeUsed) {
    const activeCode = activationCodesStore.find((c) => c.code === userSub?.codeUsed);
    if (activeCode && activeCode.status === 'active') {
      return res.json({
        success: true,
        isAccessAllowed: true,
        statusType: 'active',
        subscription: userSub,
        formattedCountdown: 'اشتراك سنوي نشط (365 يومًا)',
      });
    }
  }

  const nowMs = Date.now();
  if (userSub && userSub.status === 'trial') {
    const currentExp = userSub.trialExpiresAt ? new Date(userSub.trialExpiresAt).getTime() : 0;
    if (currentExp - nowMs < 12 * 3600 * 1000) {
      userSub.trialStartedAt = new Date().toISOString();
      userSub.trialExpiresAt = new Date(nowMs + 24 * 3600 * 1000).toISOString();
      userSubscriptionsStore.set(cleanEmail, userSub);
    }
  }

  const trialExpMs = userSub?.trialExpiresAt ? new Date(userSub.trialExpiresAt).getTime() : nowMs + 24 * 3600 * 1000;
  const diffMs = trialExpMs - nowMs;

  if (diffMs > 0) {
    const totalSec = Math.floor(diffMs / 1000);
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);

    return res.json({
      success: true,
      isAccessAllowed: true,
      statusType: 'trial',
      remainingSec: totalSec,
      subscription: userSub,
      formattedCountdown: `تجربة مجانية متبقية: ${hours} ساعة و ${mins} دقيقة`,
    });
  }

  if (userSub) {
    userSub.status = 'trial_expired';
  }

  return res.json({
    success: true,
    isAccessAllowed: false,
    statusType: 'trial_expired',
    remainingSec: 0,
    subscription: userSub,
    formattedCountdown: 'انتهت التجربة المجانية (24 ساعة)',
  });
});

subscriptionsRouter.post('/redeem', async (req: Request, res: Response) => {
  const { code, studentName, studentEmail } = req.body;
  const ip = String(req.ip || req.headers['x-forwarded-for'] || '127.0.0.1');

  if (!code || typeof code !== 'string') {
    return res.status(400).json({ success: false, error: 'يرجى إدخال كود التفعيل الخاص بك.' });
  }

  const cleanCode = code.trim().toUpperCase();
  const cleanEmail = String(studentEmail || 'student@mechatronics.dr-smart.edu').trim().toLowerCase();

  const serverSupabase = getServerSupabase();
  if (serverSupabase) {
    try {
      const { data: rows, error: findError } = await serverSupabase
        .from('activation_codes')
        .select('id, code, is_used')
        .eq('code', cleanCode)
        .limit(1);

      if (findError) throw findError;

      const found = rows && rows[0];
      if (!found) {
        addAuditLog({
          event: 'محاولة تفعيل كود غير موجود (Supabase)',
          category: 'redemption',
          ip,
          details: `الكود المدخل: ${cleanCode}`,
          severity: 'warning',
        });
        return res.status(404).json({ success: false, error: 'كود التفعيل غير صحيح، يرجى التأكد من الرموز والمحاولة مجدداً.' });
      }

      if (found.is_used) {
        return res.status(400).json({
          success: false,
          error: 'هذا الكود مستخدم بالفعل.',
        });
      }

      const { data: updatedRows, error: updateError } = await serverSupabase
        .from('activation_codes')
        .update({ is_used: true })
        .eq('id', found.id)
        .eq('is_used', false)
        .select('id');

      if (updateError) throw updateError;
      if (!updatedRows || updatedRows.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'هذا الكود مستخدم بالفعل.',
        });
      }

      const redeemedAt = new Date().toISOString();
      const expiresDate = new Date();
      expiresDate.setDate(expiresDate.getDate() + 365);
      const expiresAt = expiresDate.toISOString();

      const userSubRecord: UserSubscriptionRecord = {
        email: cleanEmail,
        name: studentName || 'طالب ميكاترونكس',
        role: 'student',
        status: 'active',
        codeUsed: cleanCode,
        trialStartedAt: redeemedAt,
        trialExpiresAt: redeemedAt,
        activatedAt: redeemedAt,
        expiresAt,
        priceYER: 4000,
        durationDays: 365,
      };

      userSubscriptionsStore.set(cleanEmail, userSubRecord);

      addAuditLog({
        event: 'تفعيل اشتراك سنوي عبر Supabase',
        category: 'redemption',
        ip,
        details: `تم تفعيل الكود (${cleanCode}) للطالب (${cleanEmail}) وتحديث is_used = true في Supabase.`,
        severity: 'info',
      });

      return res.json({
        success: true,
        message: '🎉 تم تفعيل كود الاشتراك السنوي بنجاح وترقية حسابك إلى (365 يوماً)!',
        subscription: userSubRecord,
      });
    } catch (supaErr) {
      console.error('[Supabase Redeem Error]:', supaErr);
      return res.status(500).json({
        success: false,
        error: 'تعذر التحقق من كود التفعيل في قاعدة البيانات، يرجى المحاولة لاحقاً.',
      });
    }
  }

  const codeIndex = activationCodesStore.findIndex((c) => c.code === cleanCode);

  if (codeIndex === -1) {
    addAuditLog({
      event: 'محاولة تفعيل كود غير موجود',
      category: 'redemption',
      ip,
      details: `الكود المدخل: ${cleanCode}`,
      severity: 'warning',
    });
    return res.status(404).json({ success: false, error: 'كود التفعيل غير صحيح، يرجى التأكد من الرموز والمحاولة مجدداً.' });
  }

  const targetCode = activationCodesStore[codeIndex];

  if (targetCode.status === 'active') {
    return res.status(400).json({
      success: false,
      error: `هذا الكود مستخدم بالفعل بتاريخ ${targetCode.redeemedAt ? new Date(targetCode.redeemedAt).toLocaleDateString('ar-EG') : 'سابق'}.`,
    });
  }

  if (targetCode.status === 'revoked') {
    return res.status(400).json({ success: false, error: 'كود التفعيل هذا تم إلغاؤه من قبل إدارة المنصة.' });
  }

  if (targetCode.status === 'expired') {
    return res.status(400).json({ success: false, error: 'عذراً، كود التفعيل هذا منتهي الصلاحية.' });
  }

  const redeemedAt = new Date().toISOString();
  const expiresDate = new Date();
  expiresDate.setDate(expiresDate.getDate() + (targetCode.durationDays || 365));
  const expiresAt = expiresDate.toISOString();

  activationCodesStore[codeIndex] = {
    ...targetCode,
    status: 'active',
    redeemedAt,
    expiresAt,
    redeemedBy: {
      studentName: studentName || 'طالب ميكاترونكس',
      studentEmail: cleanEmail,
    },
  };

  const userSubRecord: UserSubscriptionRecord = {
    email: cleanEmail,
    name: studentName || 'طالب ميكاترونكس',
    role: 'student',
    status: 'active',
    codeUsed: cleanCode,
    trialStartedAt: redeemedAt,
    trialExpiresAt: redeemedAt,
    activatedAt: redeemedAt,
    expiresAt,
    priceYER: 4000,
    durationDays: 365,
  };

  userSubscriptionsStore.set(cleanEmail, userSubRecord);

  addAuditLog({
    event: 'تفعيل اشتراك سنوي ونقل من trial إلى active',
    category: 'redemption',
    ip,
    details: `تم ربط كود التفعيل (${cleanCode}) بحساب الطالب (${cleanEmail}) وتحديث حالته إلى active بنجاح (365 يوماً).`,
    severity: 'info',
  });

  return res.json({
    success: true,
    message: '🎉 تم تفعيل كود الاشتراك السنوي بنجاح وترقية حسابك إلى (365 يوماً)!',
    subscription: userSubRecord,
  });
});

app.use('/api/subscriptions', subscriptionsRouter);
app.use('/subscriptions', subscriptionsRouter);

// Middleware enforcing valid Bearer token for Owner routes
function requireOwnerAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !activeOwnerSessions.has(token)) {
    return res.status(401).json({ success: false, error: 'غير مصرح. يرجى تسجيل الدخول إلى لوحة المالك أولاً.' });
  }
  return next();
}

// Router for Owner Console
const ownerRouter = express.Router();

ownerRouter.get('/bootstrap-status', (_req: Request, res: Response) => {
  return res.json({
    success: true,
    configured: isOwnerAuthConfigured(),
    doctorConfigured: isDoctorAuthConfigured(),
  });
});

ownerRouter.post('/bootstrap', (req: Request, res: Response) => {
  const envCfg = getEnvOwnerConfig();
  if (Boolean(envCfg.email && envCfg.password && envCfg.pin) || claimedOwnerCredentials !== null) {
    return res.status(409).json({
      success: false,
      error: 'تم إعداد حساب المالك مسبقاً. يرجى تسجيل الدخول بالبيانات المعتمدة.',
    });
  }

  const email = String(req.body?.email || '').trim();
  const password = String(req.body?.password || '').trim();
  const pin = String(req.body?.pin || '').trim();

  if (!email.includes('@') || password.length < 6 || pin.length < 4) {
    return res.status(400).json({
      success: false,
      error: 'يرجى إدخال بريد إلكتروني صحيح، كلمة مرور (6 أحرف على الأقل)، ورمز PIN (4 أرقام على الأقل).',
    });
  }

  const pwdHashed = hashSecretScrypt(password);
  const pinHashed = hashSecretScrypt(pin);
  claimedOwnerCredentials = {
    email: email.toLowerCase(),
    passwordHash: pwdHashed.hash,
    passwordSalt: pwdHashed.salt,
    pinHash: pinHashed.hash,
    pinSalt: pinHashed.salt,
  };

  const token = crypto.randomBytes(32).toString('hex');
  activeOwnerSessions.add(token);

  addAuditLog({
    event: 'تهيئة حساب المالك الأولي',
    category: 'security',
    ip: String(req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'),
    details: 'تم إعداد وتشفير بيانات اعتماد مالك المنصة عبر الخادم.',
    severity: 'info',
  });

  return res.json({
    success: true,
    token,
    message: 'تم إعداد حساب المالك وتسجيل الدخول بنجاح.',
    ownerInfo: {
      name: 'مالك المنصة الرئيسي',
      email: claimedOwnerCredentials.email,
      role: 'owner',
    },
  });
});

ownerRouter.post('/login', (req: Request, res: Response) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';
  const ipKey = String(ip);

  const attempt = failedLoginAttempts.get(ipKey) || { count: 0, lockedUntil: null };
  if (attempt.lockedUntil && Date.now() < attempt.lockedUntil) {
    const remainingSec = Math.ceil((attempt.lockedUntil - Date.now()) / 1000);
    const remainingMin = Math.ceil(remainingSec / 60);
    return res.status(429).json({
      success: false,
      error: `تم حظر محاولات الدخول مؤقتاً بسبب تكرار الأخطاء. يرجى الانتظار لمدة ${remainingMin} دقيقة قبل المحاولة مجدداً.`,
      locked: true,
      remainingSec,
    });
  }

  if (!isOwnerAuthConfigured()) {
    return res.status(403).json({
      success: false,
      needsBootstrap: true,
      error: 'لم يتم إعداد بيانات اعتماد المالك بعد. يرجى إكمال خطوة الإعداد الأولي.',
    });
  }

  const emailInput = String(req.body?.email || '').trim().toLowerCase();
  const passwordInput = String(req.body?.password || '').trim();
  const pinInput = String(req.body?.pin || '').trim();

  const envCfg = getEnvOwnerConfig();
  const useEnv = Boolean(envCfg.email && envCfg.password && envCfg.pin);

  let isEmailValid = false;
  let isPasswordValid = false;
  let isPinValid = false;
  let resolvedEmail = '';

  if (useEnv) {
    isEmailValid = timingSafeMatch(emailInput, envCfg.email.toLowerCase());
    isPasswordValid = timingSafeMatch(passwordInput, envCfg.password);
    isPinValid = timingSafeMatch(pinInput, envCfg.pin);
    resolvedEmail = envCfg.email;
  } else if (claimedOwnerCredentials) {
    isEmailValid = timingSafeMatch(emailInput, claimedOwnerCredentials.email);
    isPasswordValid = verifyScryptHash(
      passwordInput,
      claimedOwnerCredentials.passwordHash,
      claimedOwnerCredentials.passwordSalt
    );
    isPinValid = verifyScryptHash(pinInput, claimedOwnerCredentials.pinHash, claimedOwnerCredentials.pinSalt);
    resolvedEmail = claimedOwnerCredentials.email;
  }

  if (!isEmailValid || !isPasswordValid || !isPinValid) {
    attempt.count += 1;
    if (attempt.count >= 5) {
      attempt.lockedUntil = Date.now() + 15 * 60 * 1000;
      failedLoginAttempts.set(ipKey, attempt);

      addAuditLog({
        event: 'حظر محاولات دخول لوحة المالك',
        category: 'security',
        ip: ipKey,
        details: `تجاوز 5 محاولات خاطئة للبريد أو كلمة المرور أو الرمز السري. تم الحظر لمدة 15 دقيقة.`,
        severity: 'danger',
      });

      return res.status(429).json({
        success: false,
        error: 'تم تجاوز الحد المسموح من المحاولات الخاطئة (5 محاولات). تم حظر الوصول لمدة 15 دقيقة لحماية المنصة.',
        locked: true,
        remainingSec: 900,
      });
    }

    failedLoginAttempts.set(ipKey, attempt);
    const remainingAttempts = 5 - attempt.count;
    return res.status(401).json({
      success: false,
      error: `بيانات الاعتماد غير صحيحة. متبقي لديك ${remainingAttempts} محاولات قبل حظر الحساب مؤقتاً.`,
      remainingAttempts,
    });
  }

  failedLoginAttempts.delete(ipKey);
  const token = crypto.randomBytes(32).toString('hex');
  activeOwnerSessions.add(token);

  return res.json({
    success: true,
    token,
    message: 'تم التحقق من هوية مالك المنصة بنجاح.',
    ownerInfo: {
      name: 'مالك المنصة الرئيسي',
      email: resolvedEmail,
      role: 'owner',
    },
  });
});

ownerRouter.get('/verify-session', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token || !activeOwnerSessions.has(token)) {
    return res.status(401).json({ success: false, error: 'جلسة المالك غير صالحة أو منتهية.' });
  }

  return res.json({ success: true, valid: true });
});

ownerRouter.post('/logout', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (token) {
    activeOwnerSessions.delete(token);
  }
  return res.json({ success: true, message: 'تم تسجيل الخروج بنجاح.' });
});

ownerRouter.get('/codes', requireOwnerAuth, (req: Request, res: Response) => {
  const { status, search } = req.query;

  let filtered = [...activationCodesStore];

  if (status && status !== 'all') {
    filtered = filtered.filter((c) => c.status === status);
  }

  if (search) {
    const q = String(search).trim().toUpperCase();
    filtered = filtered.filter(
      (c) => c.code.includes(q) || (c.redeemedBy?.studentName || '').toUpperCase().includes(q)
    );
  }

  const unusedCount = activationCodesStore.filter((c) => c.status === 'unused').length;
  const activeCount = activationCodesStore.filter((c) => c.status === 'active').length;
  const expiredCount = activationCodesStore.filter((c) => c.status === 'expired').length;
  const revokedCount = activationCodesStore.filter((c) => c.status === 'revoked').length;
  const totalRevenueYER = activeCount * 4000;

  return res.json({
    success: true,
    codes: filtered,
    stats: {
      totalCount: activationCodesStore.length,
      unusedCount,
      activeCount,
      expiredCount,
      revokedCount,
      pricePerYearYER: 4000,
      totalRevenueYER,
      totalPotentialRevenueYER: activationCodesStore.length * 4000,
    },
  });
});

ownerRouter.post('/codes/revoke', requireOwnerAuth, (req: Request, res: Response) => {
  const { code } = req.body;
  const idx = activationCodesStore.findIndex((c) => c.code === code);
  if (idx === -1) return res.status(404).json({ success: false, error: 'الكود غير موجود' });

  activationCodesStore[idx].status = 'revoked';
  return res.json({ success: true, message: `تم إلغاء الكود ${code} بنجاح.` });
});

ownerRouter.post('/codes/reset', requireOwnerAuth, (req: Request, res: Response) => {
  const { code } = req.body;
  const idx = activationCodesStore.findIndex((c) => c.code === code);
  if (idx === -1) return res.status(404).json({ success: false, error: 'الكود غير موجود' });

  activationCodesStore[idx] = {
    ...activationCodesStore[idx],
    status: 'unused',
    redeemedBy: undefined,
    redeemedAt: undefined,
    expiresAt: undefined,
  };
  return res.json({ success: true, message: `تمت إعادة ضبط الكود ${code} إلى وضع غير مستخدم.` });
});

ownerRouter.post('/codes/import', requireOwnerAuth, (req: Request, res: Response) => {
  const { rawCodes } = req.body;
  if (!Array.isArray(rawCodes)) {
    return res.status(400).json({ success: false, error: 'قائمة الأكواد يجب أن تكون مصفوفة' });
  }

  let addedCount = 0;
  rawCodes.forEach((cStr: string) => {
    const clean = String(cStr).trim().toUpperCase();
    if (clean && !activationCodesStore.some((c) => c.code === clean)) {
      activationCodesStore.push({
        code: clean,
        status: 'unused',
        priceYER: 10000,
        durationDays: 365,
        createdAt: new Date().toISOString(),
      });
      addedCount++;
    }
  });

  return res.json({
    success: true,
    addedCount,
    totalCount: activationCodesStore.length,
    message: `تم استيراد ${addedCount} كود بنجاح.`,
  });
});

ownerRouter.get('/logs', requireOwnerAuth, (_req: Request, res: Response) => {
  return res.json({ success: true, logs: securityAuditLogs });
});

// ==========================================
// OWNER AI KEY & FAILOVER MANAGEMENT ROUTES
// ==========================================

ownerRouter.get('/ai-keys/status', requireOwnerAuth, (_req: Request, res: Response) => {
  return res.json({
    success: true,
    status: getAiKeysPublicStatus(),
  });
});

ownerRouter.post('/ai-keys/backup', requireOwnerAuth, async (req: Request, res: Response) => {
  try {
    const rawKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
    const skipVerify = req.body?.skipVerify === true;

    if (!rawKey || rawKey.length < 20 || rawKey.length > 256 || /\s/.test(rawKey)) {
      return res.status(400).json({
        success: false,
        error: 'صيغة مفتاح الذكاء الاصطناعي غير صالحة. تأكد من لصق المفتاح كاملاً بدون مسافات.',
      });
    }

    if (!skipVerify) {
      try {
        const testClient = getClientForKey(rawKey, false);
        await testClient.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: 'ping',
        });
        aiKeyStats.backupVerifiedAt = new Date().toISOString();
      } catch (verifyErr: any) {
        const errMsg = sanitizeAiErrorMessage(verifyErr?.message || String(verifyErr || ''));
        return res.status(400).json({
          success: false,
          error: `تعذر التحقق من صلاحية المفتاح الإضافي أمام Google Gemini: ${errMsg.slice(0, 180)}`,
        });
      }
    }

    runtimeBackupApiKey = rawKey;
    aiKeyStats.backupAddedAt = new Date().toISOString();
    aiKeyStats.lastBackupError = null;
    if (!getPrimaryApiKey()) {
      aiKeyStats.currentlyServingWith = 'backup';
    }

    addAuditLog({
      event: 'تحديث مفتاح الذكاء الاصطناعي الإضافي',
      category: 'ai_quota',
      ip: String(req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'),
      details: `قام مالك المنصة بتفعيل مفتاح احتياطي (${maskApiKeyPreview(rawKey)}) لمتابعة عمل خدمات الذكاء الاصطناعي.`,
      severity: 'info',
    });

    return res.json({
      success: true,
      message: 'تم حفظ وتفعيل مفتاح الذكاء الاصطناعي الإضافي بنجاح! سيعمل تلقائياً عند أي خطأ في المفتاح الأساسي.',
      status: getAiKeysPublicStatus(),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: sanitizeAiErrorMessage(err?.message || 'حدث خطأ أثناء حفظ المفتاح الإضافي.'),
    });
  }
});

ownerRouter.post('/ai-keys/mode', requireOwnerAuth, (req: Request, res: Response) => {
  const mode = req.body?.mode;
  if (mode !== 'auto_failover' && mode !== 'force_backup') {
    return res.status(400).json({
      success: false,
      error: 'وضع التشغيل غير صالح.',
    });
  }

  if (mode === 'force_backup' && !getBackupApiKeyInfo().apiKey) {
    return res.status(400).json({
      success: false,
      error: 'يرجى إضافة مفتاح ذكاء اصطناعي إضافي أولاً قبل تفعيل وضع التشغيل المباشر به.',
    });
  }

  aiKeyMode = mode;
  if (mode === 'force_backup') {
    aiKeyStats.currentlyServingWith = 'backup';
  } else if (getPrimaryApiKey()) {
    aiKeyStats.currentlyServingWith = 'primary';
  }

  addAuditLog({
    event: 'تغيير وضع تشغيل مفاتيح AI',
    category: 'ai_quota',
    ip: String(req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'),
    details:
      mode === 'force_backup'
        ? 'تم التحويل لتشغيل كافة خدمات الموقع مباشرة عبر المفتاح الإضافي.'
        : 'تم تفعيل وضع التبديل التلقائي (الأساسي أولاً ثم الإضافي عند أي خطأ).',
    severity: 'info',
  });

  return res.json({
    success: true,
    message:
      mode === 'force_backup'
        ? 'تم التحويل للعمل بالمفتاح الإضافي فوراً في جميع خدمات المنصة.'
        : 'تم تفعيل التبديل التلقائي: يعمل الأساسي أولاً، وينتقل للإضافي فور حدوث أي خطأ.',
    status: getAiKeysPublicStatus(),
  });
});

ownerRouter.post('/ai-keys/test', requireOwnerAuth, async (_req: Request, res: Response) => {
  const primary = getPrimaryApiKey();
  const backupInfo = getBackupApiKeyInfo();

  const testOne = async (apiKey: string | null) => {
    if (!apiKey) {
      return { configured: false, ok: false, latencyMs: 0, message: 'غير مضاف' };
    }
    const started = Date.now();
    try {
      const client = getClientForKey(apiKey, false);
      await client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'Reply with OK',
      });
      return {
        configured: true,
        ok: true,
        latencyMs: Date.now() - started,
        message: 'يعمل بنجاح دون أخطاء',
      };
    } catch (err: any) {
      return {
        configured: true,
        ok: false,
        latencyMs: Date.now() - started,
        message: sanitizeAiErrorMessage(err?.message || 'فشل الاتصال'),
      };
    }
  };

  const [primaryResult, backupResult] = await Promise.all([
    testOne(primary),
    testOne(backupInfo.apiKey),
  ]);

  if (backupResult.ok) {
    aiKeyStats.backupVerifiedAt = new Date().toISOString();
    aiKeyStats.lastBackupError = null;
  } else if (backupResult.configured) {
    aiKeyStats.lastBackupError = { message: backupResult.message.slice(0, 220), at: new Date().toISOString() };
  }

  if (primaryResult.ok) {
    aiKeyStats.lastPrimaryError = null;
  } else if (primaryResult.configured) {
    aiKeyStats.lastPrimaryError = { message: primaryResult.message.slice(0, 220), at: new Date().toISOString() };
  }

  return res.json({
    success: true,
    results: {
      primary: primaryResult,
      backup: backupResult,
    },
    status: getAiKeysPublicStatus(),
  });
});

ownerRouter.delete('/ai-keys/backup', requireOwnerAuth, (req: Request, res: Response) => {
  runtimeBackupApiKey = null;
  aiKeyStats.backupAddedAt = null;
  aiKeyStats.backupVerifiedAt = null;
  aiKeyStats.lastBackupError = null;

  const remainingBackup = getBackupApiKeyInfo().apiKey;
  if (!remainingBackup && aiKeyMode === 'force_backup') {
    aiKeyMode = 'auto_failover';
  }
  aiKeyStats.currentlyServingWith = getPrimaryApiKey()
    ? 'primary'
    : remainingBackup
      ? 'backup'
      : 'none';

  addAuditLog({
    event: 'إزالة المفتاح الإضافي للذكاء الاصطناعي',
    category: 'ai_quota',
    ip: String(req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'),
    details: 'قام مالك المنصة بحذف المفتاح الإضافي المُدخل من لوحة التحكم.',
    severity: 'warning',
  });

  return res.json({
    success: true,
    message: 'تمت إزالة المفتاح الإضافي المُدخل من لوحة التحكم.',
    status: getAiKeysPublicStatus(),
  });
});

const PROMO_VOICE_ALLOWLIST = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

const PROMO_STYLE_DIRECTIONS: Record<string, string> = {
  enthusiastic_ad:
    'Warm, charismatic, persuasive Yemeni Arabic commercial voiceover (لهجة يمنية محببة وواضحة ومقنعة، بنبرة إعلان احترافي حماسي ومشوق لطلاب الهندسة والجامعات، مع مخارج حروف واضحة ووقفات إعلانية طبيعية).',
  calm_mentor:
    'Wise, confident, reassuring Yemeni university engineering professor voice (نبرة دكتور ميكاترونكس يمني ودود وواثق، يتحدث بلهجة يمنية راقية ومفهومة وبإيقاع متزن يشرح قيمة المنصة للطلاب).',
  energetic_youth:
    'Upbeat, fast-paced, relatable young Yemeni tech creator voice ideal for TikTok and Instagram Reels sponsored ads (نبرة شبابية يمنية نشيطة وسريعة الإيقاع مناسبة لريلز وتيك توك، حماسية وطبيعية جداً).',
};

const PROMO_DIALECT_LABELS: Record<string, string> = {
  general_yemeni: 'Yemeni Arabic dialect clear across all Yemeni governorates (لهجة يمنية بيضاء مفهومة وجذابة)',
  sanaani: "Natural San'ani Yemeni Arabic accent (لكنة يمنية صنعانية دافئة وأصيلة ومفهومة)",
  taizzi_adeni: 'Natural Southern/Taizzi-Adeni Yemeni Arabic warmth (لهجة يمنية تعزية عدنية لطيفة ومحببة)',
};

ownerRouter.post('/promo-voiceover', requireOwnerAuth, async (req: Request, res: Response) => {
  try {
    const rawScript = typeof req.body?.scriptText === 'string' ? req.body.scriptText.trim() : '';
    if (rawScript.length < 10 || rawScript.length > 4000) {
      return res.status(400).json({
        success: false,
        error: 'يجب أن يكون نص التعليق الصوتي بين 10 و 4000 حرف.',
      });
    }

    const requestedVoice = typeof req.body?.voiceName === 'string' ? req.body.voiceName.trim() : 'Fenrir';
    const voiceName = PROMO_VOICE_ALLOWLIST.has(requestedVoice) ? requestedVoice : 'Fenrir';

    const requestedStyle = typeof req.body?.voiceStyle === 'string' ? req.body.voiceStyle.trim() : 'enthusiastic_ad';
    const styleDesc = PROMO_STYLE_DIRECTIONS[requestedStyle] || PROMO_STYLE_DIRECTIONS.enthusiastic_ad;

    const requestedDialect = typeof req.body?.dialectRegion === 'string' ? req.body.dialectRegion.trim() : 'general_yemeni';
    const dialectDesc = PROMO_DIALECT_LABELS[requestedDialect] || PROMO_DIALECT_LABELS.general_yemeni;

    const response = await executeWithGeminiKeyFailover(
      (ttsAi) =>
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: rawScript,
                  speechMetadata: {
                    style: `${styleDesc} Speak strictly in ${dialectDesc}. Deliver as a crisp sponsored social media commercial.`,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
      { tts: true, operationName: 'Promo Voiceover TTS' }
    );

    const part = response.candidates?.[0]?.content?.parts?.find((p) => Boolean(p?.inlineData?.data));
    const audioBase64 = part?.inlineData?.data;
    const mimeType = part?.inlineData?.mimeType || 'audio/wav';

    if (!audioBase64) {
      return res.status(502).json({
        success: false,
        error: 'لم يرجع نموذج الصوت أي بيانات صوتية. يرجى إعادة المحاولة بنص أقصر أو مختلف.',
      });
    }

    return res.json({
      success: true,
      audioBase64,
      mimeType,
      model: 'gemini-3.8-flash-tts',
      voiceName,
    });
  } catch (err: any) {
    console.error('[Owner Promo Voiceover Error]:', sanitizeAiErrorMessage(err?.message || String(err)));
    return res.status(500).json({
      success: false,
      error: sanitizeAiErrorMessage(err?.message || 'تعذر توليد التعليق الصوتي اليمني عبر الخادم.'),
    });
  }
});

ownerRouter.post('/promo-script', requireOwnerAuth, async (req: Request, res: Response) => {
  try {
    const campaignGoal =
      typeof req.body?.campaignGoal === 'string' && req.body.campaignGoal.trim()
        ? req.body.campaignGoal.trim().slice(0, 300)
        : 'إعلان تعريفي شامل بجميع خدمات منصة دكتور الميكاترونكس الذكي';
    const durationMode =
      req.body?.durationMode === 'short_25s' || req.body?.durationMode === 'full_65s'
        ? req.body.durationMode
        : 'medium_45s';
    const dialectRegion =
      typeof req.body?.dialectRegion === 'string' ? req.body.dialectRegion.trim() : 'general_yemeni';

    const targetWords =
      durationMode === 'short_25s' ? '55 إلى 75 كلمة (مناسب لريلز 25 ثانية)' : durationMode === 'full_65s' ? '130 إلى 160 كلمة (إعلان تفصيلي 60 ثانية)' : '85 إلى 115 كلمة (إعلان ممول مثالي 40 ثانية)';

    const dialectNote =
      dialectRegion === 'sanaani'
        ? 'باللهجة اليمنية الصنعانية الدافئة والمحببة'
        : dialectRegion === 'taizzi_adeni'
          ? 'باللهجة اليمنية التعزية/العدنية القريبة من الشباب'
          : 'باللهجة اليمنية البيضاء الواضحة والمألوفة لجميع الطلاب في اليمن';

    const result = await executeWithGeminiKeyFailover(
      (ai) =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `أنت كاتب إعلانات محترف متخصص في الحملات الممولة في اليمن والتعليم الهندسي.
اكتب سكريبت تعليق صوتي إعلاني (${targetWords}) لمنصة "دكتور الميكاترونكس الذكي" (${campaignGoal})، ${dialectNote}.

معلومات حقيقية يجب الالتزام بها حرفياً وعدم تغييرها:
- اسم المنصة: دكتور الميكاترونكس الذكي (Dr. Mecha Smart).
- الخدمات: قاعة المحاضرات الذكية بالسبورة والصوت، المختبر ثلاثي الأبعاد (روبوتات، أردوينو، تحكم، دوائر)، اسأل الدكتور الذكي، الشرح والتلخيص الذكي لملفات PDF والصور، المكتبة الهندسية، الحاسبات الهندسية، وبنك الاختبارات ومشاريع التخرج.
- الأسعار الحقيقية: تجربة مجانية 24 ساعة، باقة الترم الدراسي 6,000 ريال يمني، والباقة السنوية 10,000 ريال يمني فقط.
- رابط المنصة: dr-mechasmart.online.

أعد النتيجة بصيغة JSON صالحة فقط بدون أي markdown، بالشكل التالي:
{
  "scenes": [
    {
      "badge": "نص قصير جداً للشارة",
      "headline": "عنوان رئيسي جذاب من 4-7 كلمات",
      "subtitle": "وصف سطر واحد",
      "narration": "جزء التعليق الصوتي باللهجة اليمنية لهذا المشهد"
    }
  ]
}
أنشئ 6 إلى 7 مشاهد مترابطة تشكل قصة إعلانية قوية تبدأ بـ Hook وتنتهي بـ CTA واضح.`,
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
          },
        }),
      { operationName: 'Promo Script Generator' }
    );

    const rawText = (result.text || '').trim();
    const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleanedJson);

    if (!Array.isArray(parsed?.scenes) || parsed.scenes.length === 0) {
      throw new Error('لم يتمكن الذكاء الاصطناعي من بناء مشاهد السكريبت.');
    }

    const sanitizedScenes = parsed.scenes.slice(0, 8).map((sc: any, idx: number) => ({
      badge: String(sc?.badge || `مشهد ${idx + 1}`).slice(0, 60),
      headline: String(sc?.headline || '').slice(0, 120),
      subtitle: String(sc?.subtitle || '').slice(0, 180),
      narration: String(sc?.narration || '').slice(0, 600),
    }));

    return res.json({
      success: true,
      scenes: sanitizedScenes,
    });
  } catch (err: any) {
    console.error('[Owner Promo Script Error]:', sanitizeAiErrorMessage(err?.message || String(err)));
    return res.status(500).json({
      success: false,
      error: sanitizeAiErrorMessage(err?.message || 'تعذر توليد السكريبت الإعلاني باللهجة اليمنية.'),
    });
  }
});

// Doctor Console Server-Side Authentication
const doctorAuthRouter = express.Router();

doctorAuthRouter.get('/bootstrap-status', (_req: Request, res: Response) => {
  return res.json({ success: true, configured: isDoctorAuthConfigured() });
});

doctorAuthRouter.post('/bootstrap', (req: Request, res: Response) => {
  if (isDoctorAuthConfigured()) {
    return res.status(409).json({ success: false, error: 'تم إعداد رمز دخول الدكتور مسبقاً.' });
  }
  const passcode = String(req.body?.passcode || '').trim();
  if (passcode.length < 6) {
    return res.status(400).json({ success: false, error: 'يجب أن لا تقل كلمة مرور الدكتور عن 6 أحرف.' });
  }
  const hashed = hashSecretScrypt(passcode);
  claimedDoctorCredentials = { passcodeHash: hashed.hash, passcodeSalt: hashed.salt };
  const token = crypto.randomBytes(32).toString('hex');
  activeDoctorSessions.add(token);
  return res.json({ success: true, token });
});

doctorAuthRouter.post('/login', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const ownerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (ownerToken && activeOwnerSessions.has(ownerToken)) {
    const docToken = crypto.randomBytes(32).toString('hex');
    activeDoctorSessions.add(docToken);
    return res.json({ success: true, token: docToken });
  }

  if (!isDoctorAuthConfigured()) {
    return res.status(403).json({
      success: false,
      needsBootstrap: true,
      error: 'لم يتم تعيين كلمة مرور الدكتور بعد.',
    });
  }

  const passcode = String(req.body?.passcode || '').trim();
  const envPass = getEnvDoctorPasscode();
  let isValid = false;
  if (envPass) {
    isValid = timingSafeMatch(passcode, envPass);
  } else if (claimedDoctorCredentials) {
    isValid = verifyScryptHash(
      passcode,
      claimedDoctorCredentials.passcodeHash,
      claimedDoctorCredentials.passcodeSalt
    );
  }

  if (!isValid) {
    return res.status(401).json({ success: false, error: 'كلمة مرور الدكتور غير صحيحة.' });
  }

  const docToken = crypto.randomBytes(32).toString('hex');
  activeDoctorSessions.add(docToken);
  return res.json({ success: true, token: docToken });
});

app.use('/api/doctor', doctorAuthRouter);
app.use('/api/owner', ownerRouter);
app.use('/owner', ownerRouter);

// Global Error Handler guaranteeing JSON output
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Unhandled Express Error]:', err);
  res.status(err?.status || 500).json({
    success: false,
    error: err?.message || 'حدث خطأ داخلي في الخادم.',
  });
});

export default app;
