import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env.local first (if present) then .env, while NEVER overriding environment variables already injected by AI Studio runtime
for (const envFile of ['.env.local', '.env']) {
  const fullEnvPath = path.resolve(__dirname, envFile);
  if (fs.existsSync(fullEnvPath)) {
    dotenv.config({ path: fullEnvPath, override: false });
  }
}

process.env.DISABLE_HMR = 'true';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Reasonable payload limit (18MB covers base64 audio references & PDFs while preventing memory exhaustion)
app.use(express.json({ limit: '18mb' }));
app.use(express.urlencoded({ extended: true, limit: '18mb' }));

// Initialize server-side Gemini API client (preserve AI Studio injected GEMINI_API_KEY)
const getApiKey = (): string => (process.env.GEMINI_API_KEY || '').trim();
const isPlaceholderApiKey = (key: string): boolean => !key || key === 'MY_GEMINI_API_KEY';

export const MISSING_API_KEY_MESSAGE =
  'مفتاح Gemini غير مُعدّ على الخادم (GEMINI_API_KEY). للتشغيل المحلي: انسخ ملف .env.example إلى .env.local وضع فيه مفتاحك ثم أعد تشغيل الخادم. داخل AI Studio: أضف المفتاح من لوحة الأسرار (Secrets).';

if (isPlaceholderApiKey(getApiKey())) {
  console.warn(`[صوت مصر] تحذير: ${MISSING_API_KEY_MESSAGE} ستعمل الواجهة، لكن طلبات التوليد ستُرفض برسالة واضحة حتى يتم ضبط المفتاح.`);
}
const ai = new GoogleGenAI({
  apiKey: getApiKey() || 'MISSING_KEY',
  apiVersion: 'v1beta',
  httpOptions: {
    apiVersion: 'v1beta',
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const checkApiKey = (res: Response): boolean => {
  const currentKey = getApiKey();
  if (isPlaceholderApiKey(currentKey)) {
    // 500 (not 503) on purpose: the client must not auto-retry a configuration error.
    res.status(500).json({
      error: MISSING_API_KEY_MESSAGE,
      code: 'MISSING_GEMINI_API_KEY',
      retryable: false,
    });
    return false;
  }
  return true;
};

// ============================================================================
// Server-Side Input Validation, Concurrency & Rate-Limiting Guard (Section 6)
// ============================================================================
export const SERVER_LIMITS = {
  MAX_TEXT_CHARS: 8000,
  MAX_WORDS: 1000,
  MAX_STYLE_CHARS: 1500,
  MAX_AUDIO_BASE64_CHARS: 14_000_000, // ~10MB binary audio
  MAX_PDF_BASE64_CHARS: 18_000_000,   // ~13MB binary PDF
  MAX_CONCURRENT_PER_CLIENT: 2,
  MAX_REQUESTS_PER_MINUTE_PER_CLIENT: 24,
  MAX_TTS_QUEUE_DEPTH: 6,
  TTS_UPSTREAM_TIMEOUT_MS: 18000,
};

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
]);

interface ClientRateState {
  activeRequests: number;
  windowStartMs: number;
  requestsInWindow: number;
}

const clientRateMap = new Map<string, ClientRateState>();

function getClientIdentifier(req: Request): string {
  const sessionHeader = String(req.headers['x-studio-client-id'] || '').trim().slice(0, 64);
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = forwarded || req.ip || 'local';
  return sessionHeader ? `${ip}::${sessionHeader}` : ip;
}

export function createRateLimitAndConcurrencyMiddleware(
  maxRpm = SERVER_LIMITS.MAX_REQUESTS_PER_MINUTE_PER_CLIENT,
  maxConcurrent = SERVER_LIMITS.MAX_CONCURRENT_PER_CLIENT
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const clientId = getClientIdentifier(req);
    const now = Date.now();
    let state = clientRateMap.get(clientId);

    if (!state || now - state.windowStartMs >= 60_000) {
      state = { activeRequests: state?.activeRequests || 0, windowStartMs: now, requestsInWindow: 0 };
      clientRateMap.set(clientId, state);
    }

    if (state.activeRequests >= maxConcurrent) {
      res.status(429).json({
        error: `يوجد طلب قيد التنفيذ بالفعل (${state.activeRequests}/${maxConcurrent}). يرجى انتظار اكتمال الطلب الحالي قبل إرسال طلب جديد.`,
        retryable: true,
        retryAfterSeconds: 3,
      });
      return;
    }

    if (state.requestsInWindow >= maxRpm) {
      const retryAfterSec = Math.max(2, Math.ceil((60_000 - (now - state.windowStartMs)) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `تم تجاوز حد الطلبات المسموح به في الدقيقة (${maxRpm} طلب/دقيقة). يرجى الانتظار ${retryAfterSec} ثانية ثم إعادة المحاولة.`,
        retryable: true,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    state.activeRequests++;
    state.requestsInWindow++;

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      const current = clientRateMap.get(clientId);
      if (current) {
        current.activeRequests = Math.max(0, current.activeRequests - 1);
      }
    };

    res.on('finish', release);
    res.on('close', release);
    next();
  };
}

const apiGuard = createRateLimitAndConcurrencyMiddleware();

// Periodically drop idle client entries so the rate-limit map cannot grow without bound.
const rateMapCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [clientId, state] of clientRateMap) {
    if (state.activeRequests <= 0 && now - state.windowStartMs > 5 * 60_000) {
      clientRateMap.delete(clientId);
    }
  }
}, 60_000);
rateMapCleanupTimer.unref?.();

// Helper to parse Retry-After delay from Gemini error without claiming a fixed universal free-tier quota
export function parseRetryAfterSeconds(error: any): number | undefined {
  const rawMsg = String(error?.message || '');
  const match =
    rawMsg.match(/retry in ([0-9.]+)s/i) ||
    rawMsg.match(/retryDelay"?:\s*"?([0-9.]+)s?/i);
  if (match) {
    return Math.min(120, Math.max(2, Math.ceil(parseFloat(match[1]))));
  }
  return undefined;
}

export function formatGeminiError(error: any, defaultMsg: string): {
  statusCode: number;
  message: string;
  retryAfterSeconds?: number;
} {
  const rawMsg = String(error?.message || '');
  let statusCode = Number(error?.status) || 500;
  let message = defaultMsg;
  const retryAfterSeconds = parseRetryAfterSeconds(error);

  if (error instanceof SyntaxError) {
    // JSON.parse failure on a model response: report a clear Arabic message instead of a raw parser error
    return {
      statusCode: 502,
      message: 'أرجع النموذج استجابة غير منسقة (JSON غير صالح). يرجى إعادة المحاولة.',
      retryAfterSeconds,
    };
  }

  if (statusCode < 400 || statusCode > 599) {
    statusCode = 500;
  }

  if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || statusCode === 429) {
    statusCode = 429;
    const waitPart = retryAfterSeconds
      ? `يرجى الانتظار ${retryAfterSeconds} ثانية قبل إعادة المحاولة.`
      : 'يرجى الانتظار قليلاً قبل إعادة المحاولة.';
    message = `المحرك الصوتي مزدحم حالياً أو وصل إلى حد معدل الطلبات المسموح لحسابك (${waitPart})`;
  } else if (rawMsg.includes('API_KEY') || rawMsg.includes('PERMISSION_DENIED') || statusCode === 403) {
    statusCode = 403;
    message = 'يرجى التأكد من صلاحية مفتاح الخدمة في إعدادات البيئة.';
  } else if (error?.isTimeout || statusCode === 504) {
    statusCode = 504;
    message = rawMsg || 'انتهت مهلة الاتصال بمحرك الصوت قبل اكتمال الاستجابة.';
  } else if (statusCode === 503 || error?.isQueueFull) {
    statusCode = 503;
    message = /[\u0600-\u06FF]/.test(rawMsg)
      ? rawMsg
      : 'طابور التوليد ممتلئ حالياً، يرجى الانتظار ثواني وإعادة المحاولة.';
  } else if (
    error?.message &&
    typeof error.message === 'string' &&
    !error.message.startsWith('{') &&
    /[\u0600-\u06FF]/.test(error.message)
  ) {
    message = error.message;
  }

  return { statusCode, message, retryAfterSeconds };
}

/**
 * Enforces a strict timeout on an upstream promise and signals AbortController if provided.
 */
export function withPromiseTimeout<T>(
  promiseFactory: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      const err: any = new Error(`انتهت مهلة الاتصال بالنموذج (${label}) بعد ${Math.round(timeoutMs / 1000)} ثانية`);
      err.status = 504;
      err.isTimeout = true;
      reject(err);
    }, timeoutMs);

    promiseFactory(controller.signal)
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

// Helper to normalize raw WAV or PCM16 inlineData to headerless raw PCM16 base64
export function extractRawPcm16Base64(inlineDataBase64: string): string {
  const rawBuf = Buffer.from(inlineDataBase64, 'base64');
  if (
    rawBuf.length > 44 &&
    rawBuf[0] === 0x52 && // 'R'
    rawBuf[1] === 0x49 && // 'I'
    rawBuf[2] === 0x46 && // 'F'
    rawBuf[3] === 0x46    // 'F'
  ) {
    return rawBuf.subarray(44).toString('base64');
  }
  return inlineDataBase64;
}

// Primary TTS model and explicit model capability schema mapping (No silent model rotation to bypass limits)
export const PRIMARY_TTS_MODEL = 'gemini-3.8-flash-tts';

export interface TTSModelCapabilitySchema {
  model: string;
  supportsSpeechMetadataStyle: boolean;
  supportsSystemInstruction: boolean;
  supportedVoices: Set<string>;
}

const VALID_PREBUILT_VOICES = new Set(['Charon', 'Fenrir', 'Kore', 'Aoede', 'Puck']);

export function getTTSModelCapabilities(modelName: string): TTSModelCapabilitySchema {
  const is38Series = modelName.startsWith('gemini-3.8-');
  return {
    model: modelName,
    supportsSpeechMetadataStyle: is38Series,
    supportsSystemInstruction: !is38Series,
    supportedVoices: VALID_PREBUILT_VOICES,
  };
}

// ============================================================================
// Bounded Serialized TTS Queue + In-Flight Request Deduplication (Section 5)
// Never unlocks early while a previous task is still running!
// ============================================================================
export interface TTSJobResult {
  audioBase64: string;
  engine: string;
  model: string;
  voiceName: string;
  requestId: string;
  cached: boolean;
  deduplicated?: boolean;
  warnings: string[];
  spokenPreview: string;
  styleUsed: string;
}

let ttsQueueTail: Promise<void> = Promise.resolve();
let activeQueueDepth = 0;
const inFlightTTSJobs = new Map<string, Promise<TTSJobResult>>();

export function getTTSQueueState() {
  return {
    activeQueueDepth,
    inFlightCount: inFlightTTSJobs.size,
  };
}

export function enqueueTTSJob(
  dedupKey: string,
  jobFn: () => Promise<TTSJobResult>,
  maxQueueDepth = SERVER_LIMITS.MAX_TTS_QUEUE_DEPTH
): Promise<TTSJobResult> {
  // 1. In-flight deduplication: if an identical request is currently queued or running, share its promise
  const existingInFlight = inFlightTTSJobs.get(dedupKey);
  if (existingInFlight) {
    return existingInFlight.then((res) => ({
      ...res,
      deduplicated: true,
    }));
  }

  // 2. Bounded queue check
  if (activeQueueDepth >= maxQueueDepth) {
    const err: any = new Error(
      `طابور توليد الصوت مزدحم حالياً (${activeQueueDepth} مهام قيد الانتظار). يرجى الانتظار حتى انتهاء المهام الحالية.`
    );
    err.status = 503;
    err.isQueueFull = true;
    return Promise.reject(err);
  }

  activeQueueDepth++;

  // Chain strictly onto ttsQueueTail without any 14s premature unlock timer
  const taskPromise = ttsQueueTail.then(async () => {
    try {
      return await jobFn();
    } finally {
      activeQueueDepth = Math.max(0, activeQueueDepth - 1);
      inFlightTTSJobs.delete(dedupKey);
    }
  });

  // Advance queue tail only when taskPromise actually settles
  ttsQueueTail = taskPromise.then(
    () => {},
    () => {}
  );

  inFlightTTSJobs.set(dedupKey, taskPromise);
  return taskPromise;
}

const COLLOQUIAL_TANWEEN_WORDS = new Set([
  'شكرا', 'طبعا', 'فعلا', 'جدا', 'دايما', 'ابدا', 'مثلا', 'اصلا',
  'تقريبا', 'غالبا', 'خصوصا', 'عموما', 'اولا', 'ثانيا', 'ثالثا',
  'فورا', 'حتما', 'احيانا', 'مؤقتا', 'نهائيا', 'حرفيا', 'حالا', 'ايضا',
]);

export function cleanArabicAntiStutterPhonetics(input: string): string {
  return input
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/\u0640+/g, '')
    .replace(/[*#_~^|]+/g, ' ')
    .replace(/ل{3,}/g, 'لل')
    .replace(/([\u0621-\u063A\u0641-\u064A])\1{2,}/g, '$1')
    .replace(/([\u064E-\u0650\u0652])[\u064E-\u0650\u0652]+/g, '$1')
    .replace(/\u0651+/g, '\u0651');
}

export function sukunateArabicPauseWord(rawWord: string, forceExplicitMark = false): string {
  const word = cleanArabicAntiStutterPhonetics(rawWord);
  if (!word) return rawWord;

  const m = word.match(/^(.*)([\u0621-\u063A\u0641-\u064A\u0671])([\u064B-\u0652\u0670]*)$/);
  if (!m) return word;

  const prefix = m[1];
  const lastLetter = m[2];
  const trailingMarks = m[3] || '';

  const baseLettersCount = (word.match(/[\u0621-\u063A\u0641-\u064A\u0671]/g) || []).length;
  if (baseLettersCount < 2) return word;

  const hasInternalDiacritics = /[\u064B-\u0652\u0670]/.test(prefix);

  const hasFathatanOnLast = trailingMarks.includes('\u064B');
  const hasFathatanBeforeAlif =
    (lastLetter === '\u0627' || lastLetter === '\u0649') && /\u064B$/.test(prefix);
  if ((lastLetter === '\u0627' || lastLetter === '\u0649') && (hasFathatanOnLast || hasFathatanBeforeAlif)) {
    const bareNorm = word
      .replace(/[\u064B-\u0652\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ا');
    if (COLLOQUIAL_TANWEEN_WORDS.has(bareNorm)) {
      return word;
    }
    return prefix.replace(/\u064B$/g, '') + lastLetter;
  }

  if (lastLetter === '\u0629') {
    return prefix + lastLetter;
  }

  if (
    lastLetter === '\u0627' ||
    lastLetter === '\u0622' ||
    lastLetter === '\u0649' ||
    lastLetter === '\u0671'
  ) {
    return prefix + lastLetter;
  }

  if (lastLetter === '\u0648' || lastLetter === '\u064A') {
    if (trailingMarks.includes('\u0651')) {
      return prefix + lastLetter + (hasInternalDiacritics || forceExplicitMark ? '\u0651\u0652' : '\u0651');
    }
    if (/\u064E$/.test(prefix)) {
      return prefix + lastLetter + (hasInternalDiacritics || forceExplicitMark ? '\u0652' : '');
    }
    return prefix + lastLetter;
  }

  if (/[\u0621\u0623-\u0626\u0628\u062A-\u063A\u0641-\u0647]/.test(lastLetter)) {
    const hasShadda = trailingMarks.includes('\u0651');
    if (hasShadda) {
      return prefix + lastLetter + (hasInternalDiacritics || forceExplicitMark ? '\u0651\u0652' : '\u0651');
    }
    if (hasInternalDiacritics || forceExplicitMark) {
      return prefix + lastLetter + '\u0652';
    }
    return prefix + lastLetter;
  }

  return word;
}

/**
 * Formats punctuation for prosody while protecting URLs (https://...) and timestamps (10:30).
 */
export function formatPunctuationForServerProsody(input: string, forceExplicitSukoon = false): string {
  const isArabic = /[\u0600-\u06FF]/.test(input);
  const protectedTokens: string[] = [];
  const maskToken = (tok: string): string => {
    const idx = protectedTokens.length;
    protectedTokens.push(tok);
    return `__SRV_PROT_${idx}__`;
  };

  let out = cleanArabicAntiStutterPhonetics(input)
    .replace(/\bhttps?:\/\/[^\s)]+/gi, maskToken)
    .replace(/\bwww\.[^\s)]+/gi, maskToken)
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, maskToken)
    .replace(/…+/g, '...')
    .replace(/\.{2,}/g, '...')
    .replace(/\s*--\s*/g, ' — ')
    .replace(/\s+[-–—]\s+/g, ' — ');

  if (isArabic) {
    out = out
      .replace(/,/g, '،')
      .replace(/;/g, '؛')
      .replace(/\?/g, '؟');
  }

  out = out
    .replace(/[ \t]+(\.{3}|[،,؛;؟?!.])/g, '$1')
    .replace(/(\.{3}|[،,؛;؟?!.])(?=[^\s.؟?!،,؛;"»'’)\]}])/g, '$1 ')
    .replace(/\.\.\.\s*\.+/g, '...')
    .replace(/(?<!\.)\.\s*\.(?!\.)/g, '.')
    .replace(/،\s*،/g, '،')
    .replace(/؟\s*؟+/g, '؟')
    .replace(/!\s*!+/g, '!');

  if (isArabic) {
    out = out.replace(
      /([\u0621-\u063A\u0640-\u0652\u0670\u0671]+)(?=["»'’)\]}]*(?:\.{3}|[،,؛;؟?!.—–]|\s+[—–-](?:\s+|$)|\r?\n|$))/g,
      (_full, arabicWord) => sukunateArabicPauseWord(arabicWord, forceExplicitSukoon)
    );
  }

  out = out.replace(/__SRV_PROT_(\d+)__/g, (_m, idxStr) => {
    const idx = Number(idxStr);
    return protectedTokens[idx] ?? _m;
  });

  return out
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

export function inspectPcm16AudioQuality(
  pcmBase64: string,
  spokenText: string
): { ok: boolean; reason?: string } {
  try {
    const buf = Buffer.from(pcmBase64, 'base64');
    const numSamples = Math.floor(buf.length / 2);
    const sampleRate = 24000;
    const durationSec = numSamples / sampleRate;
    const words = spokenText.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    const minExpectedSec = Math.min(1.1, Math.max(0.22, wordCount * 0.1));
    if (durationSec < minExpectedSec) {
      return { ok: false, reason: 'truncated_audio' };
    }

    const frameSamples = 480; // 20ms
    const numFrames = Math.floor(numSamples / frameSamples);
    if (numFrames < 6) {
      return { ok: false, reason: 'too_short' };
    }

    let peakAbs = 0;
    let firstActiveFrame = -1;
    let lastActiveFrame = -1;
    const frameRms = new Float32Array(numFrames);

    for (let f = 0; f < numFrames; f++) {
      let sumSq = 0;
      const baseByte = f * frameSamples * 2;
      for (let i = 0; i < frameSamples; i++) {
        const s = buf.readInt16LE(baseByte + i * 2);
        const absS = Math.abs(s);
        if (absS > peakAbs) peakAbs = absS;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / frameSamples);
      frameRms[f] = rms;
      if (rms > 220) {
        if (firstActiveFrame === -1) firstActiveFrame = f;
        lastActiveFrame = f;
      }
    }

    if (peakAbs < 260 || firstActiveFrame === -1) {
      return { ok: false, reason: 'silent_audio' };
    }

    if (wordCount >= 3 && durationSec > Math.max(12, wordCount * 1.45 + 5.0)) {
      return { ok: false, reason: 'runaway_stutter_loop' };
    }

    const hasIntentionalLongPause = /\.\.\.|…|\n/.test(spokenText);
    if (!hasIntentionalLongPause && wordCount <= 22 && lastActiveFrame > firstActiveFrame + 100) {
      let consecutiveDeadFrames = 0;
      let maxDeadFrames = 0;
      for (let f = firstActiveFrame + 5; f <= lastActiveFrame - 5; f++) {
        if (frameRms[f] < 45) {
          consecutiveDeadFrames++;
          if (consecutiveDeadFrames > maxDeadFrames) maxDeadFrames = consecutiveDeadFrames;
        } else {
          consecutiveDeadFrames = 0;
        }
      }
      if (maxDeadFrames >= 90) {
        return { ok: false, reason: 'mid_sentence_dead_dropout' };
      }
    }

    return { ok: true };
  } catch {
    return { ok: true };
  }
}

// Server-side Verified Audio Cache (ONLY stores genuine Gemini TTS outputs, never fallback audio)
const ttsAudioCache = new Map<string, TTSJobResult>();
const MAX_CACHE_ENTRIES = 120;

function getCachedAudio(key: string): TTSJobResult | undefined {
  const val = ttsAudioCache.get(key);
  if (val) {
    ttsAudioCache.delete(key);
    ttsAudioCache.set(key, val);
    return { ...val, cached: true };
  }
  return undefined;
}

function setCachedAudio(key: string, result: TTSJobResult) {
  if (ttsAudioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
  ttsAudioCache.set(key, { ...result, cached: false });
}

/**
 * Builds a dialect-aware system instruction on the server so Fusha, Saidi, Gulf, Levant, Maghreb, or global languages
 * are never forced into Cairo Egyptian phonology.
 */
export function buildServerSystemInstruction(
  dialectId?: string,
  regionId?: string,
  styleSummary?: string
): string {
  let phonologyRule =
    'Phonology & Accent: Follow the exact dialect, language, and accent specified in the style directive with 100% native pronunciation, reading the text word-by-word exactly as written.';
  if (regionId === 'fusha' || dialectId === 'fusha' || dialectId === 'fusha_news') {
    phonologyRule =
      'Modern Standard Arabic (Fusha) Phonology: Use 100% authentic, eloquent Modern Standard Arabic (الفصحى السليمة) articulation with accurate letters and grammatical vowels inside clauses, while settling on a clean quiescent Sukoon at every pause and sentence end. Never slip into colloquial street slang.';
  } else if (dialectId === 'saidi') {
    phonologyRule =
      'Upper Egyptian (Saidi) Phonology: Use authentic Upper Egyptian (صعيدي مصري) pronunciation and cadence word-by-word as written, without formal Fusha Tanween or grammatical case endings (إعراب).';
  } else if (regionId === 'gulf') {
    phonologyRule =
      'Gulf / Iraqi / Yemeni Phonology: Use authentic native Gulf/Iraqi/Yemeni pronunciation and rhythm word-by-word as written—never slip into formal Fusha Tanween or Egyptian colloquial.';
  } else if (regionId === 'levant') {
    phonologyRule =
      'Levantine Arabic Phonology: Use authentic Levantine pronunciation and cadence word-by-word as written, without formal Fusha Tanween.';
  } else if (regionId === 'maghreb') {
    phonologyRule =
      'North African / Sudanese Phonology: Use authentic North African/Sudanese pronunciation and cadence word-by-word as written.';
  } else if (regionId === 'global_languages') {
    phonologyRule =
      'Global Language Phonology: Speak with 100% authentic native pronunciation in the requested language.';
  } else if (regionId === 'egypt' || dialectId === 'cairo') {
    phonologyRule =
      'Egyptian Arabic Phonology (قواعد النطق المصري الصارمة): Pronounce the text word-by-word in 100% authentic Egyptian Arabic exactly as written, WITHOUT converting to Fusha, WITHOUT Tanween (تنوين), and WITHOUT formal grammatical case endings (إعراب). Use any written diacritics or punctuation strictly for natural Egyptian rhythm and pacing.';
  }

  return `Role & Acoustic Identity: Act as a seasoned human voice actor in Studio VO recording into a close-proximity condenser microphone in an acoustically treated studio. Never sound like an AI or robotic TTS engine.
${styleSummary ? `Required Performance & Vocal Profile: ${styleSummary}\n` : ''}Clarity First (الوضوح أهم من التأثير): Keep vocal articulation crystal clear at all times—never use heavy vocal effects or mumbled theatrics that obscure the spoken words.
Word-by-Word Dialect Fidelity: Read the script word-by-word in the chosen dialect as written. If diacritics (تشكيل) or punctuation marks are present, use them for rhythm and phrasing.
Seamless Connected Fluency: Speak every phrase with smooth, continuous, unbroken vocal flow from start to finish. NEVER stutter, repeat syllables, or insert random mid-sentence hesitations.
Arabic Pausal Sukoon & Natural Punctuation: Only pause where punctuation marks explicitly appear. Whenever stopping at a sentence end or pause mark, settle the final letter cleanly on a natural quiescent Sukoon (حرف ساكن عند الوقف).
Natural Breathing Sounds at Long Pauses (تأثيرات التنفس الطبيعي عند الوقفات الطويلة ...): Whenever encountering an ellipsis (...) or long pause, naturally incorporate a subtle, organic human breath or soft sigh before resuming speech so the delivery sounds genuinely human and never robotic.
${phonologyRule}
Execution Rule: Deliver ONLY the spoken performance of the script from the first breath, without any introductory chatter or reading of stage directions.`;
}

const COMPACT_TTS_REALISM_STYLE =
  'بأداء ممثل صوتي بشري واقعي دافئ وواضح المخارج (الوضوح أهم من التأثير) بطلاقة وانسيابية متصلة تماماً كلمة بكلمة باللهجة المختارة بدون تقطيع أو تأتأة، مع إدراج أنفاس بشرية طبيعية عند الوقفات الطويلة (...) وتسكين الحرف الأخير بسلاسة عند نهاية الجمل وعلامات الوقف فقط';

const DEFAULT_AUDIO_TEMPERATURE = 0.58;

/**
 * Prepares the request payload for a specific TTS model according to its supported schema,
 * without blind 360-character slicing and while reporting any capability warnings transparently.
 */
export function buildModelMappedTTSRequest(params: {
  model: string;
  spokenText: string;
  styleDirective: string;
  inlineBracketCues: string[];
  requestedVoice: string;
  dialectId?: string;
  regionId?: string;
  customSystemInstruction?: string;
  temperature: number;
}): {
  model: string;
  chosenVoice: string;
  partPayload: Record<string, any>;
  genConfig: Record<string, any>;
  warnings: string[];
  styleUsed: string;
} {
  const capabilities = getTTSModelCapabilities(params.model);
  const warnings: string[] = [];

  let chosenVoice = params.requestedVoice || 'Charon';
  if (!capabilities.supportedVoices.has(chosenVoice)) {
    warnings.push(`الصوت المطلوب (${chosenVoice}) غير مدعوم في الموديل (${params.model})؛ تم استخدام الصوت الافتراضي (Charon).`);
    chosenVoice = 'Charon';
  }

  // Assemble full structured style without blind 360-char truncation (safe cap at SERVER_LIMITS.MAX_STYLE_CHARS)
  const fullStyleDirective = [
    params.styleDirective,
    params.inlineBracketCues.length > 0 ? `توجيهات المشهد: ${params.inlineBracketCues.join('، ')}` : '',
    COMPACT_TTS_REALISM_STYLE,
  ]
    .filter(Boolean)
    .join(' | ')
    .slice(0, SERVER_LIMITS.MAX_STYLE_CHARS);

  const partPayload: Record<string, any> = {
    text: params.spokenText,
  };

  const genConfig: Record<string, any> = {
    temperature: params.temperature,
    responseModalities: [Modality.AUDIO],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: chosenVoice,
        },
      },
    },
  };

  if (capabilities.supportsSpeechMetadataStyle) {
    if (fullStyleDirective) {
      partPayload.speechMetadata = {
        style: fullStyleDirective,
      };
    }
  } else if (capabilities.supportsSystemInstruction) {
    warnings.push(
      `الموديل (${params.model}) لا يدعم حقل speechMetadata.style المباشر؛ تم تمرير تعليمات اللهجة والانفعال والسرعة عبر systemInstruction.`
    );
    genConfig.systemInstruction =
      params.customSystemInstruction ||
      buildServerSystemInstruction(params.dialectId, params.regionId, fullStyleDirective);
  } else {
    warnings.push(`الموديل (${params.model}) لا يدعم توجيهات الأسلوب المتقدمة.`);
  }

  return {
    model: params.model,
    chosenVoice,
    partPayload,
    genConfig,
    warnings,
    styleUsed: fullStyleDirective,
  };
}

// ============================================================================
// 1. Text-To-Speech Endpoint (/api/tts)
// - NEVER silently falls back to any third-party external TTS endpoint
// - Returns engine, model, voiceName, requestId, warnings, spokenPreview
// - Deduplicates identical in-flight requests & uses bounded queue
// ============================================================================
app.post('/api/tts', apiGuard, async (req: Request, res: Response) => {
  try {
    if (!checkApiKey(res)) return;

    const {
      text,
      style,
      prompt,
      voiceName,
      model: requestedModelField,
      preferredModel,
      useVoiceDesign,
      systemInstruction,
      temperature,
      dialectId,
      regionId,
      requestId: clientRequestId,
    } = req.body || {};

    // The browser client sends `preferredModel`; older callers send `model`. Accept both.
    const requestedModel = requestedModelField ?? preferredModel;

    const rawSpokenText =
      typeof text === 'string' && text.trim()
        ? text.trim()
        : typeof prompt === 'string'
          ? prompt.trim()
          : '';

    if (!rawSpokenText) {
      res.status(400).json({ error: 'الرجاء إرسال نص صالح للتوليد' });
      return;
    }

    if (rawSpokenText.length > SERVER_LIMITS.MAX_TEXT_CHARS) {
      res.status(400).json({
        error: `النص يتجاوز الحد الأقصى المسموح به للطلب الواحد (${SERVER_LIMITS.MAX_TEXT_CHARS} حرف). يرجى تقصير النص أو تقسيمه.`,
      });
      return;
    }

    const styleDirective = typeof style === 'string' ? style.trim() : '';
    const requestedTemp =
      typeof temperature === 'number' && !Number.isNaN(temperature)
        ? temperature
        : DEFAULT_AUDIO_TEMPERATURE;
    const effectiveTemperature = Math.max(0.35, Math.min(0.65, requestedTemp));

    // Extract any remaining bracketed director cues [like this] into style directions (never spoken aloud)
    const inlineBracketCues: string[] = [];
    const strippedBracketsText = rawSpokenText.replace(/\[([^\]]+)\]/g, (_match, cue) => {
      const trimmedCue = String(cue || '').trim();
      if (trimmedCue && !/^\d{1,2}:\d{2}(?::\d{2})?$/.test(trimmedCue)) {
        if (/^(?:pause|short pause|long pause|وقفه|وقفة|وقفة قصيرة|وقفة طويلة|صمت|سكوت)$/i.test(trimmedCue)) {
          return '... ';
        }
        inlineBracketCues.push(trimmedCue);
      }
      return ' ';
    });

    const sanitizedSpokenText =
      formatPunctuationForServerProsody(strippedBracketsText, false) || rawSpokenText.trim();

    if (!sanitizedSpokenText) {
      res.status(400).json({ error: 'النص المنطوق فارغ بعد إزالة التوجيهات الإخراجية' });
      return;
    }

    const targetModel =
      typeof requestedModel === 'string' && requestedModel.trim()
        ? requestedModel.trim()
        : PRIMARY_TTS_MODEL;

    const mappedReq = buildModelMappedTTSRequest({
      model: targetModel,
      spokenText: sanitizedSpokenText,
      styleDirective,
      inlineBracketCues,
      requestedVoice: typeof voiceName === 'string' ? voiceName.trim() : 'Charon',
      dialectId: typeof dialectId === 'string' ? dialectId : undefined,
      regionId: typeof regionId === 'string' ? regionId : undefined,
      customSystemInstruction:
        typeof systemInstruction === 'string' && systemInstruction.trim()
          ? systemInstruction.trim()
          : undefined,
      temperature: effectiveTemperature,
    });

    const voiceDesignMode = Boolean(useVoiceDesign);
    const cacheKey = `V14::${mappedReq.model}::${voiceDesignMode ? 'APPROX' : 'STD'}::${mappedReq.chosenVoice}::${effectiveTemperature}::${mappedReq.styleUsed}::${sanitizedSpokenText}`;
    const requestId =
      typeof clientRequestId === 'string' && clientRequestId.trim()
        ? clientRequestId.trim().slice(0, 64)
        : `tts_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    // 1. Check verified cache first
    const cached = getCachedAudio(cacheKey);
    if (cached) {
      res.json({
        ...cached,
        requestId,
        cached: true,
      });
      return;
    }

    // 2. Enqueue with in-flight deduplication and strict sequential completion
    const jobResult = await enqueueTTSJob(cacheKey, async () => {
      const cachedNow = getCachedAudio(cacheKey);
      if (cachedNow) {
        return { ...cachedNow, requestId, cached: true };
      }

      const activeWarnings = [...mappedReq.warnings];

      // Single model execution (respects user/model choice without silent model rotation or external Google Translate fallback)
      const response = await withPromiseTimeout(
        (signal) =>
          ai.models.generateContent({
            model: mappedReq.model,
            contents: [
              {
                role: 'user',
                parts: [mappedReq.partPayload as any],
              },
            ],
            config: {
              ...mappedReq.genConfig,
              abortSignal: signal,
            } as any,
          }),
        SERVER_LIMITS.TTS_UPSTREAM_TIMEOUT_MS,
        mappedReq.model
      );

      const parts = response.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p: any) => p?.inlineData?.data);
      if (!audioPart?.inlineData?.data) {
        const finishReason = response.candidates?.[0]?.finishReason;
        throw new Error(
          finishReason && finishReason !== 'STOP'
            ? `تعذر إكمال التوليد الصوتي من النموذج (${mappedReq.model}) — سبب التوقف: ${finishReason}`
            : `لم يرجع النموذج (${mappedReq.model}) بيانات صوتية صالحة.`
        );
      }

      const candidatePcm = extractRawPcm16Base64(audioPart.inlineData.data);
      const quality = inspectPcm16AudioQuality(candidatePcm, sanitizedSpokenText);
      if (!quality.ok) {
        const arabicQualityReason: Record<string, string> = {
          silent_audio: 'صوت صامت بدون إشارة واضحة',
          truncated_audio: 'مقطع صوتي مقطوع قبل اكتمال الجملة',
          too_short: 'مقطع صوتي قصير جداً',
          runaway_stutter_loop: 'تكرار غير طبيعي في الصوت',
          mid_sentence_dead_dropout: 'فجوة صمت طويلة وسط الجملة',
        };
        const reasonLabel = arabicQualityReason[quality.reason || ''] || 'جودة صوتية غير مكتملة';
        if (quality.reason === 'silent_audio' || quality.reason === 'truncated_audio') {
          throw new Error(`الناتج الصوتي من النموذج غير مكتمل (${reasonLabel}). يرجى إعادة المحاولة.`);
        }
        activeWarnings.push(`ملاحظة فحص الجودة الصوتية: ${reasonLabel}`);
      }

      const verifiedResult: TTSJobResult = {
        audioBase64: candidatePcm,
        engine: 'Gemini Native Audio TTS',
        model: mappedReq.model,
        voiceName: mappedReq.chosenVoice,
        requestId,
        cached: false,
        warnings: activeWarnings,
        spokenPreview: sanitizedSpokenText,
        styleUsed: mappedReq.styleUsed,
      };

      setCachedAudio(cacheKey, verifiedResult);
      return verifiedResult;
    });

    res.json(jobResult);
  } catch (error: any) {
    console.warn('TTS error:', error?.message || error);
    const { statusCode, message, retryAfterSeconds } = formatGeminiError(
      error,
      'تعذر توليد الصوت من المحرك الأساسي حالياً.'
    );
    if (retryAfterSeconds) {
      res.setHeader('Retry-After', String(retryAfterSeconds));
    }
    res.status(statusCode).json({
      error: message,
      retryable: statusCode === 429 || statusCode === 503 || statusCode === 504,
      retryAfterSeconds,
    });
  }
});

// Helper for text endpoints
async function generateTextWithFallback(
  contents: any,
  config?: Record<string, any>,
  preferredModels: string[] = ['gemini-3.8-flash', 'gemini-3.1-flash-lite']
): Promise<string> {
  let lastErr: any = null;
  for (const model of preferredModels) {
    try {
      const mergedConfig: Record<string, any> = { ...(config || {}) };
      if (model === 'gemini-3.8-flash' && !mergedConfig.thinkingConfig) {
        mergedConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const response = await withPromiseTimeout(
        (signal) =>
          ai.models.generateContent({
            model,
            contents,
            config: {
              ...mergedConfig,
              abortSignal: signal,
            } as any,
          }),
        16000,
        model
      );
      const out = response.text?.trim();
      if (out) return out;
    } catch (err: any) {
      lastErr = err;
      const is429 = String(err?.message || '').includes('429') || err?.status === 429;
      if (is429) {
        // Respect rate limit immediately without rotating models to bypass limits
        throw err;
      }
    }
  }
  throw lastErr || new Error('لم يرجع النموذج استجابة صالحة');
}

// 2. AI Polish, Smart Tashkeel & Dialect Rewriter Endpoint
app.post('/api/polish', apiGuard, async (req: Request, res: Response) => {
  try {
    if (!checkApiKey(res)) return;

    const { text, mode, dialectId, dialectName, dialectPrompt, region } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'الرجاء إرسال نص صالح للتدقيق أو التحويل' });
      return;
    }
    if (text.length > SERVER_LIMITS.MAX_TEXT_CHARS) {
      res.status(400).json({ error: `النص يتجاوز الحد الأقصى المسموح به (${SERVER_LIMITS.MAX_TEXT_CHARS} حرف).` });
      return;
    }

    let prompt = '';
    if (mode === 'rewrite_dialect') {
      if (region === 'global_languages' || region === 'english') {
        prompt = `أنت مترجم وكاتب سيناريو ودبلجة صوتية محترف باللغات العالمية، وتحديداً (${dialectName || 'اللغة العالمية المختارة'} - ${dialectPrompt || ''}).
قم بترجمة وإعادة صياغة النص التالي إلى (${dialectName}) بأسلوب طبيعي وأصيل وعصري يناسب الإلقاء الصوتي والدبلجة الاحترافية كما يتحدث بها أهل اللغة الأصليون، مع الحفاظ الكامل على المعنى والروح الدرامية.
أرجع فقط النص النهائي باللغة المستهدفة بدون أي مقدمات أو شروحات:
"${text}"`;
      } else if (region === 'modern_arabic') {
        prompt = `أنت كاتب محتوى ومعد برامج بودكاست وإعلانات وسوشيال ميديا عربي محترف، متخصص في (${dialectName || 'اللهجة العربية الحديثة'} - ${dialectPrompt || ''}).
قم بإعادة صياغة النص التالي ليتناسب تماماً مع أسلوب ومفردات وإيقاع (${dialectName}):
أرجع فقط النص النهائي المحول بدون أي مقدمات أو شروحات:
"${text}"`;
      } else if (region === 'fusha') {
        prompt = `أنت أديب ولغوي خبير في اللغة العربية الفصحى.
قم بإعادة صياغة النص التالي وتحويله من العامية أو الصياغة العادية إلى لغة عربية فصحى بليغة وراقية ومشكولة تشكيلاً كاملاً ودقيقاً، مع الحفاظ على المعنى والروح الدرامية.
أرجع فقط النص الفصيح المشكول بدون أي مقدمات أو شروحات:
"${text}"`;
      } else if (dialectId === 'baltageya_street') {
        prompt = `أنت كاتب سيناريو دراما شعبية مصرية محترف، خبير بلهجة الحواري والفتوات والبلطجية في الشارع المصري الشعبي.
قم بتحويل وإعادة صياغة النص التالي إلى لهجة البلطجية والفتوات والحواري الشعبية المصرية القوية والحادة مع الحفاظ الكامل على المعنى الأساسي للنص، وإضافة التشكيل الصوتي الخفيف لضبط النطق.
أرجع فقط النص المحول بدون أي مقدمات أو شروحات:
"${text}"`;
      } else if (dialectId === 'shaabi_hawari') {
        prompt = `أنت كاتب سيناريو دراما مصرية خبير بلهجة أولاد البلد والحواري والمناطق الشعبية المصرية الأصيلة.
قم بتحويل وإعادة صياغة النص التالي إلى لهجة الحواري الشعبية المصرية الدافئة والجريئة مع الحفاظ على المعنى الأساسي، وإضافة تشكيل صوتي خفيف يضبط النطق.
أرجع فقط النص المحول بدون أي مقدمات أو شروحات:
"${text}"`;
      } else {
        prompt = `أنت كاتب سيناريو ومعد نصوص دوبلاج محترف وخبير أصيل في (${dialectName || 'اللهجة المختارة'} - ${dialectPrompt || ''}).
قم بإعادة صياغة وتحويل النص التالي بالكامل إلى مفردات ومصطلحات وطريقة كلام (${dialectName}) الأصيلة والطبيعية 100% كما يتحدث بها أهلها في الواقع والدراما، مع الحفاظ على المعنى الأساسي والروح الدرامية للنص، وإضافة التشكيل الصوتي الضروري لضبط مخارج الكلمات على محرك النطق.
أرجع فقط النص النهائي المحول بدون أي مقدمات أو شروحات:
"${text}"`;
      }
    } else if (mode === 'fusha_tashkeel' || region === 'fusha') {
      prompt = `أنت خبير لغوي باللغة العربية الفصحى وقواعد النحو والإعراب والأداء الصوتي.
قم بتشكيل النص التالي تشكيلاً كاملاً ودقيقاً (الحركات، الشدات، التنوين) ليتم إلقاؤه صوتياً بدقة نموذجية، مع الالتزام الصارم بقاعدة الوقف بالسكون ("العرب لا تقف على متحرك"):
- ضع علامة السكون (ْ) دائماً على الحرف الصحيح الأخير من كل كلمة تقع في نهاية الجملة أو قبل أي علامة وقف (، أو . أو ... أو ؟ أو ! أو ؛ أو —)، ولا تضع فتحة أو ضمة أو كسرة أو تنويناً على الحرف الأخير عند الوقف أبداً.
حافظ على النص وأي وسوم صوتية بين أقواس مثل (ضحكة) بدون اختصار أو زيادة. أرجع فقط النص المشكول بالكامل بدون أي مقدمات أو خاتمة:
"${text}"`;
    } else if (region === 'global_languages' || region === 'english') {
      prompt = `أنت خبير لغوي وصوتي في (${dialectName || 'اللغة العالمية المختارة'}).
قم بمراجعة النص التالي وضبط علامات الترقيم والوقفات الصوتية والإملاء لكي ينطقه محرك الصوت بلكنة (${dialectName}) بأعلى سلاسة ووضوح ممكن، وإذا كان النص مكتوباً بالعربية فقم بترجمته بدقة إلى (${dialectName}):
أرجع فقط النص النهائي المعالج بدون أي مقدمات أو شروحات:
"${text}"`;
    } else {
      prompt = `أنت خبير محترف في إعداد نصوص الأداء الصوتي والدوبلاج بـ (${dialectName || 'اللهجة المختارة'} - ${dialectPrompt || ''}).
قم بمراجعة النص التالي وتجهيزه ليتم نطقه بمحرك TTS بأعلى دقة وأصالة ممكنة:
1- أضف التشكيل الصوتي الدقيق على الكلمات لضمان نطقها بالوزن الصوتي الصحيح لـ (${dialectName}).
2- التزم بقاعدة الوقف بالسكون: ضع السكون (ْ) دائماً على الحرف الأخير من كل كلمة قبل أي علامة وقف (، أو . أو ... أو ؟ أو !) وفي نهاية الجملة.
3- حافظ على مفردات النص ومعناه تماماً وأي مؤثرات بين أقواس مثل (ضحكة) كما هي بدون أي تغيير.
أرجع فقط النص النهائي المعالج بدون أي مقدمات أو شروحات:
"${text}"`;
    }

    const rawPolished = (await generateTextWithFallback(prompt)).replace(/^["«]|["»]$/g, '').trim();
    const isFushaPolish = region === 'fusha' || mode === 'fusha_tashkeel';
    const finalPolished =
      region === 'global_languages' || region === 'english' || !/[\u0600-\u06FF]/.test(rawPolished)
        ? rawPolished
        : formatPunctuationForServerProsody(rawPolished, isFushaPolish);
    res.json({ text: finalPolished });
  } catch (error: any) {
    console.error('Error in /api/polish:', error?.message || error);
    const { statusCode, message, retryAfterSeconds } = formatGeminiError(error, 'حدث خطأ أثناء معالجة النص بالذكاء الاصطناعي');
    res.status(statusCode).json({ error: message, retryAfterSeconds });
  }
});

// 3. AI Dialogue & Script Scene Generator Endpoint
app.post('/api/generate-dialogue', apiGuard, async (req: Request, res: Response) => {
  try {
    if (!checkApiKey(res)) return;

    const body = req.body || {};
    const { topic, linesCount = 4 } = body;
    const dialectId = typeof body.dialectId === 'string' && body.dialectId.trim() ? body.dialectId.trim().slice(0, 64) : 'cairo';
    const dialectName =
      typeof body.dialectName === 'string' && body.dialectName.trim() ? body.dialectName.trim().slice(0, 120) : 'مصري قاهري';
    if (!topic || typeof topic !== 'string' || !topic.trim()) {
      res.status(400).json({ error: 'الرجاء كتابة فكرة المشهد أو موضوع الحوار أولاً' });
      return;
    }
    if (topic.length > 1200) {
      res.status(400).json({ error: 'وصف فكرة المشهد طويل جداً (الحد الأقصى 1200 حرف).' });
      return;
    }

    const clampedCount = Math.min(8, Math.max(2, Number(linesCount) || 4));
    const prompt = `أنت كاتب سيناريو درامي وإذاعي محترف.
اكتب مشهداً حوارياً درامياً طبيعياً وجذاباً حول الفكرة التالية:
"${topic.trim()}"

المطلوب:
- عدد أسطر الحوار: ${clampedCount} أسطر متتالية.
- اللهجة الأساسية الافتراضية للمشهد (إلا إذا تطلبت الفكرة لهجات متعددة): ${dialectName} (معرف اللهجة: ${dialectId}).
- اختر لكل سطر الشخصية الأنسب من القائمة التالية حصراً:
  ["aser", "sara", "tarek", "khadija", "omar", "mariam", "grandpa_mahmoud", "dr_sameh", "layla", "john_us", "criminal_male", "criminal_female", "demon"]
- اختر لكل سطر الشعور الدرامي (tone) الأنسب من القائمة التالية حصراً:
  ["calm", "sarcastic", "painful", "agonizing", "gloating", "whispering", "crying", "shocked", "arrogant", "pleading", "exhausted", "threatening", "suspicious", "hysterical", "nostalgic", "romantic", "regretful", "commanding", "happy", "excited", "sad", "angry", "scary", "fearful", "proud", "evil", "kind", "hurt"]
- اختر لكل سطر معرف اللهجة (dialect) الأنسب.
- اكتب نص السطر (text) بمفردات اللهجة أو اللغة المختارة بدقة وعفوية، بدون وضع اسم الشخصية داخل النص.

أرجع النتيجة بصيغة JSON فقط كمصفوفة من الكائنات بهذا الشكل الدقيق دون أي نص إضافي:
[
  { "persona": "tarek", "tone": "commanding", "dialect": "${dialectId}", "text": "..." }
]`;

    const rawOutput = await generateTextWithFallback(prompt, {
      responseMimeType: 'application/json',
    });

    const jsonMatch = rawOutput.match(/\[[\s\S]*\]/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawOutput);
    const lines = Array.isArray(parsed)
      ? parsed.filter(
          (line: any) => line && typeof line === 'object' && typeof line.text === 'string' && line.text.trim()
        )
      : [];
    if (lines.length === 0) {
      throw new Error('لم يتمكن النموذج من تنسيق أسطر الحوار');
    }

    res.json({ lines });
  } catch (error: any) {
    console.error('Error in /api/generate-dialogue:', error?.message || error);
    const { statusCode, message, retryAfterSeconds } = formatGeminiError(error, 'حدث خطأ أثناء توليد المشهد الحواري');
    res.status(statusCode).json({ error: message, retryAfterSeconds });
  }
});

// 4. Speech-to-Text Audio Transcription Endpoint
app.post('/api/transcribe-audio', apiGuard, async (req: Request, res: Response) => {
  try {
    if (!checkApiKey(res)) return;

    const { base64, mimeType = 'audio/webm' } = req.body || {};
    if (!base64 || typeof base64 !== 'string') {
      res.status(400).json({ error: 'بيانات التسجيل الصوتي غير صالحة' });
      return;
    }
    if (base64.length > SERVER_LIMITS.MAX_AUDIO_BASE64_CHARS) {
      res.status(413).json({ error: 'حجم التسجيل الصوتي يتجاوز الحد المسموح به.' });
      return;
    }
    const cleanMime = String(mimeType).split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) {
      res.status(400).json({ error: `نوع الملف الصوتي غير مدعوم (${cleanMime}).` });
      return;
    }

    const transcribed = await generateTextWithFallback(
      [
        {
          role: 'user',
          parts: [
            { inlineData: { data: base64, mimeType: cleanMime } },
            {
              text: 'قم بتفريغ وتحويل الكلام المسموع في هذا التسجيل الصوتي إلى نص مكتوب بدقة كما قيل تماماً (باللغة العربية أو اللهجة العامية المنطوقة أو الإنجليزية). أرجع فقط النص المسموع بدون أي مقدمات أو تعليقات أو علامات اقتباس.',
            },
          ],
        },
      ],
      undefined,
      ['gemini-3.5-transcribe', 'gemini-3.8-flash', 'gemini-3.1-flash-lite']
    );

    res.json({ text: transcribed.replace(/^["«]|["»]$/g, '').trim() });
  } catch (error: any) {
    console.error('Error in /api/transcribe-audio:', error?.message || error);
    const { statusCode, message, retryAfterSeconds } = formatGeminiError(error, 'حدث خطأ أثناء تحويل التسجيل الصوتي إلى نص');
    res.status(statusCode).json({ error: message, retryAfterSeconds });
  }
});

// 4b. Studio VO Transcript Studio Endpoint (Sentence-level Timestamped Arabic Transcription for TXT/DOCX/SRT export)
app.post('/api/transcribe-studio', apiGuard, async (req: Request, res: Response) => {
  try {
    if (!checkApiKey(res)) return;

    const { base64, mimeType = 'audio/mpeg', durationSec = 30 } = req.body || {};
    if (!base64 || typeof base64 !== 'string') {
      res.status(400).json({ error: 'بيانات الملف الصوتي غير صالحة للتفريغ' });
      return;
    }
    if (base64.length > SERVER_LIMITS.MAX_AUDIO_BASE64_CHARS) {
      res.status(413).json({ error: 'حجم الملف الصوتي يتجاوز الحد الأقصى المسموح به (~10 ميجابايت).' });
      return;
    }
    const cleanMime = String(mimeType).split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) {
      res.status(400).json({ error: `نوع الملف الصوتي غير مدعوم (${cleanMime}).` });
      return;
    }

    const parsedDuration = Number(durationSec);
    const totalSec = Math.min(4 * 3600, Math.max(4, Number.isFinite(parsedDuration) ? parsedDuration : 30));
    const prompt = `أنت خبير تفريغ صوتي عربي محترف في Studio VO.
قم بتفريغ الكلام المسموع في هذا الملف الصوتي إلى نص عربي دقيق جداً جملةً بجملة، مع تحديد التوقيت الزمني (البداية والنهاية بصيغة MM:SS) لكل جملة، وتحديد المتحدث إن أمكن.
المدة الإجمالية التقريبية للملف الصوتي هي ${Math.round(totalSec)} ثانية.

أرجع النتيجة بصيغة JSON فقط كمصفوفة من الجمل بهذا الشكل الدقيق دون أي شرح إضافي:
[
  {
    "startTime": "00:00",
    "endTime": "00:04",
    "speaker": "المتحدث 1",
    "text": "النص المنطوق في هذه الجملة بدقة عالية."
  }
]`;

    const rawResponse = await generateTextWithFallback(
      [
        {
          role: 'user',
          parts: [
            { inlineData: { data: base64, mimeType: cleanMime } },
            { text: prompt },
          ],
        },
      ],
      { responseMimeType: 'application/json' },
      ['gemini-3.5-transcribe', 'gemini-3.8-flash', 'gemini-3.1-flash-lite']
    );

    let segments: Array<{ id: number; startTime: string; endTime: string; speaker: string; text: string }> = [];
    try {
      const jsonMatch = rawResponse.match(/\[[\s\S]*\]/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawResponse);
      if (Array.isArray(parsed) && parsed.length > 0) {
        segments = parsed
          .map((item: any, idx: number) => ({
            id: idx + 1,
            startTime: String(item.startTime || '00:00').trim(),
            endTime: String(item.endTime || '00:04').trim(),
            speaker: String(item.speaker || 'المتحدث').trim(),
            text: String(item.text || '').trim(),
          }))
          .filter((s) => s.text.length > 0);
      }
    } catch {
      // Fallback: split plain text into sentences and distribute timestamps evenly across totalSec
      const cleanText = rawResponse.replace(/```json|```/g, '').trim();
      const sentences = cleanText
        .split(/(?<=[.!?؟\n])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const count = Math.max(1, sentences.length);
      const stepSec = totalSec / count;
      const fmtTime = (sec: number) => {
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
      };
      segments = sentences.map((sentence, idx) => ({
        id: idx + 1,
        startTime: fmtTime(idx * stepSec),
        endTime: fmtTime(Math.min(totalSec, (idx + 1) * stepSec)),
        speaker: 'المتحدث',
        text: sentence,
      }));
    }

    const fullText = segments.map((s) => s.text).join(' ');
    res.json({ segments, fullText });
  } catch (error: any) {
    console.error('Error in /api/transcribe-studio:', error?.message || error);
    const { statusCode, message, retryAfterSeconds } = formatGeminiError(error, 'حدث خطأ أثناء التفريغ الصوتي في Transcript Studio');
    res.status(statusCode).json({ error: message, retryAfterSeconds });
  }
});

// 4c. Studio VO Audiobook Studio Analyzer Endpoint (Splits book into chapters, separates Narrator from Characters, suggests consistent voices)
app.post('/api/analyze-audiobook', apiGuard, async (req: Request, res: Response) => {
  try {
    if (!checkApiKey(res)) return;

    const { text } = req.body || {};
    const rawDefaultDialect = (req.body || {}).defaultDialect;
    const defaultDialect =
      typeof rawDefaultDialect === 'string' && /^[a-z0-9_]{1,64}$/i.test(rawDefaultDialect.trim())
        ? rawDefaultDialect.trim()
        : 'cairo';
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'الرجاء إدخال أو رفع نص الكتاب أولاً' });
      return;
    }

    const excerpt = text.trim().slice(0, 7500);
    const prompt = `أنت مخرج كتب صوتية (Audiobook Director) محترف في Studio VO.
حلل نص الكتاب التالي وقسّمه إلى فصول مرتبة، وافصل داخل كل فصل بين كلام "الراوي" (السرد الوصفي) وبين حوارات "الشخصيات" (الكلام الحواري بين الشخصيات)، واقترح لكل شخصية صوتاً ثابتاً من الأصوات المتاحة ليبقى صوتها ثابتاً حتى نهاية الكتاب:
الأصوات المتاحة (اختر المعرف الأنسب لكل شخصية حسب الجنس والعمر والطابع):
- "tarek": رجل ناضج جهوري ورزين (ممتاز للراوي الرئيسي أو الشخصيات القيادية)
- "khadija": امرأة ناضجة دافئة ورصينة (ممتازة للراوية أو الشخصيات النسائية الناضجة)
- "aser": شاب حيوي وعصري (للشباب والأبطال الشباب)
- "sara": شابة رقيقة وعفوية (للشابات والبطلات)
- "grandpa_mahmoud": رجل مسن حكيم ووقور (للجد أو الشيوخ وكبار السن)
- "dr_sameh": رجل أكاديمي وهادئ (للعلماء والأطباء والحكماء)
- "layla": إلقاء فصيح ومتزن (للسرد الأدبي الفصيح)
- "omar": طفل ولد صغير
- "mariam": طفلة بنت صغيرة
- "criminal_male": رجل ذو صوت خشن وحاد (للأشرار أو الشخصيات القاسية)

أرجع النتيجة بصيغة JSON فقط بهذا الهيكل الدقيق:
{
  "bookTitle": "عنوان مقترح للكتاب أو القصة",
  "characters": [
    {
      "name": "الراوي",
      "role": "narrator",
      "description": "وصف قصير لدوره ونبرته",
      "suggestedPersona": "tarek",
      "suggestedTone": "calm",
      "suggestedDialect": "${defaultDialect}"
    }
  ],
  "chapters": [
    {
      "title": "الفصل الأول: ...",
      "segments": [
        {
          "speaker": "الراوي",
          "role": "narrator",
          "tone": "calm",
          "text": "نص السرد أو الحوار المنطوق فقط بدون اسم المتحدث..."
        }
      ]
    }
  ]
}

نص الكتاب:
"""
${excerpt}
"""`;

    const rawJson = await generateTextWithFallback(prompt, {
      responseMimeType: 'application/json',
    });

    const jsonMatch = rawJson.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawJson);
    res.json({ analysis: parsed });
  } catch (error: any) {
    console.error('Error in /api/analyze-audiobook:', error?.message || error);
    const { statusCode, message, retryAfterSeconds } = formatGeminiError(error, 'حدث خطأ أثناء تحليل الكتاب وتقسيم الفصول والشخصيات');
    res.status(statusCode).json({ error: message, retryAfterSeconds });
  }
});

// 5. PDF Document Extraction Endpoint
app.post('/api/extract-pdf', apiGuard, async (req: Request, res: Response) => {
  try {
    if (!checkApiKey(res)) return;

    const { base64 } = req.body || {};
    if (!base64 || typeof base64 !== 'string') {
      res.status(400).json({ error: 'الرجاء إرسال ترميز ملف PDF صالح' });
      return;
    }
    if (base64.length > SERVER_LIMITS.MAX_PDF_BASE64_CHARS) {
      res.status(413).json({ error: 'حجم ملف PDF يتجاوز الحد المسموح به.' });
      return;
    }

    const extractedText = await generateTextWithFallback([
      {
        role: 'user',
        parts: [
          { inlineData: { data: base64, mimeType: 'application/pdf' } },
          {
            text: 'Extract and return raw text from this PDF file. Do not summarize, explain, or interpret. Return ONLY the verbatim extracted text from the document in its original language (which is likely Arabic or English).',
          },
        ],
      },
    ]);

    res.json({ text: extractedText });
  } catch (error: any) {
    console.error('Error in /api/extract-pdf:', error?.message || error);
    const { statusCode, message, retryAfterSeconds } = formatGeminiError(error, 'حدث خطأ أثناء استخراج النص من PDF');
    res.status(statusCode).json({ error: message, retryAfterSeconds });
  }
});

// Coerces client-provided DSP measurements into safe values before they are embedded in the prompt/JSON template.
function sanitizeClientAcoustics(raw: any):
  | {
      targetPitchHz?: number;
      measuredPitchHz?: number;
      genderAndAge?: string;
      baseVoice?: string;
      pitchDetuneCents?: number;
      formantShiftCents?: number;
      spectralBandsDb?: number[];
    }
  | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const num = (v: any, min: number, max: number): number | undefined => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : undefined;
  };
  const baseVoice = typeof raw.baseVoice === 'string' && VALID_PREBUILT_VOICES.has(raw.baseVoice) ? raw.baseVoice : undefined;
  return {
    targetPitchHz: num(raw.targetPitchHz, 40, 600),
    measuredPitchHz: num(raw.measuredPitchHz, 40, 600),
    genderAndAge: typeof raw.genderAndAge === 'string' ? raw.genderAndAge.replace(/["\\\r\n]/g, ' ').slice(0, 120) : undefined,
    baseVoice,
    pitchDetuneCents: num(raw.pitchDetuneCents, -2400, 2400),
    formantShiftCents: num(raw.formantShiftCents, -1200, 1200),
    spectralBandsDb: Array.isArray(raw.spectralBandsDb)
      ? raw.spectralBandsDb.slice(0, 8).map((v: any) => num(v, -60, 60) ?? 0)
      : undefined,
  };
}

// 6. Audio Reference Timbre Approximation & Style Analyzer Endpoint (Honest naming & explicit warning on fallback)
app.post('/api/analyze-audio-reference', apiGuard, async (req: Request, res: Response) => {
  const { base64, mimeType = 'audio/wav', customName, clientAcoustics: rawClientAcoustics } = req.body || {};
  const fallbackCloneName =
    (customName ? String(customName).replace(/["\\\r\n]/g, ' ').trim().slice(0, 80) : '') || 'تقريب صوتي من عينة';
  const clientAcoustics = sanitizeClientAcoustics(rawClientAcoustics);

  try {
    if (!base64 || typeof base64 !== 'string') {
      res.status(400).json({ error: 'بيانات الملف الصوتي المرجعي غير صالحة' });
      return;
    }
    if (base64.length > SERVER_LIMITS.MAX_AUDIO_BASE64_CHARS) {
      res.status(413).json({ error: 'حجم العينة الصوتية يتجاوز الحد المسموح به للتحليل.' });
      return;
    }
    const cleanMime = String(mimeType).split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(cleanMime)) {
      res.status(400).json({ error: `صيغة الملف الصوتي غير مدعومة (${cleanMime}).` });
      return;
    }

    if (!checkApiKey(res)) return;

    const acousticContext = clientAcoustics
      ? `\nالقياسات الطيفية المحلية المحسوبة من الموجة الصوتية (DSP): التردد الأساسي للصوت F0=${clientAcoustics.targetPitchHz || clientAcoustics.measuredPitchHz || 140}Hz، التصنيف المبدئي=${clientAcoustics.genderAndAge || ''}، الركيزة المقترحة=${clientAcoustics.baseVoice || 'Charon'}، إزاحة الطبقة=${clientAcoustics.pitchDetuneCents || 0} سنت، رنين الحنجرة=${clientAcoustics.formantShiftCents || 0} سنت، التوازن الطيفي لـ 8 نطاقات=${JSON.stringify(clientAcoustics.spectralBandsDb || [0,0,0,0,0,0,0,0])}. التزم بهذه القياسات الفيزيائية لاختيار أقرب ركيزة صوتية متاحة.`
      : '';

    const analysisPrompt = `أنت مهندس صوت ومخرج أداء صوتي خبير.
استمع إلى هذه العينة الصوتية المرجعية بهدف **تقريب خامة الصوت وأسلوب الأداء** باستخدام أقرب ركيزة صوتية جاهزة ومعايرة التردد الأساسي (Pitch) والـ EQ الطيفي (دون ادعاء استنساخ بصمة متحدث حقيقية 100%):${acousticContext}
1. حلل خصائص العينة الصوتية:
   - التردد الأساسي التقريبي بالهرتز (targetPitchHz بين 80 و 320 هرتز).
   - إزاحة رنين الحنجرة والصدر المقترحة (formantShiftCents بين -150 و +150 سنت).
   - الفئة العمرية والجنس التقريبي للمتحدث.
2. اختر الركيزة الصوتية الجاهزة الأقرب لطبقة وجنس المتحدث (baseVoice):
   - "Fenrir": رجل ذو صوت عميق أو جهوري أو وقور (تردد F0 عادةً 80–128 Hz)
   - "Charon": رجل شاب/ناضج ذو طبقة متوسطة دافئة وواضحة (تردد F0 عادةً 128–168 Hz)
   - "Kore": امرأة ناضجة أو شابة ذات صوت متزن ودافئ وإذاعي (تردد F0 عادةً 170–215 Hz)
   - "Aoede": شابة ذات صوت أنثوي ناعم ورقيق وحيوي (تردد F0 عادةً 215–268 Hz)
   - "Puck": صوت شبابي خفيف الطبقة أو طفولي سريع الإيقاع
3. صمم توجيهاً صوتياً دقيقاً (voiceDesignDirective) يصف طبقة الصوت، الدفء أو الخشونة، سرعة الإيقاع، وطريقة الوقفات لتقريب الأداء من العينة المرجعية.

أرجع النتيجة بصيغة JSON فقط بهذا الهيكل الدقيق دون أي نص إضافي:
{
  "voiceCloneName": "${fallbackCloneName}",
  "genderAndAge": "وصف دقيق للجنس والعمر وطبقة الصوت المقاسة",
  "baseVoice": "${clientAcoustics?.baseVoice || 'Charon'}",
  "targetPitchHz": ${clientAcoustics?.targetPitchHz || clientAcoustics?.measuredPitchHz || 140},
  "pitchDetuneCents": ${clientAcoustics?.pitchDetuneCents || 0},
  "formantShiftCents": ${clientAcoustics?.formantShiftCents || 0},
  "voiceDesignDirective": "توجيه أداء صوتي مفصل لتقريب نبرة وإيقاع العينة المرجعية",
  "summary": "ملخص تحليلي بالعربية لخصائص العينة الصوتية (التردد الأساسي، الركيزة المقترحة، وإعدادات معالجة الرنين)",
  "recommendedPersona": "اختر الأقرب حصراً من: aser | sara | tarek | khadija | omar | mariam | grandpa_mahmoud | dr_sameh | layla | john_us | criminal_male | criminal_female | demon | robot | male | female | young_man | young_woman | forties_male | forties_female | elderly | boy | girl",
  "recommendedTone": "اختر الأقرب حصراً من: calm | sarcastic | painful | agonizing | gloating | whispering | crying | shocked | arrogant | pleading | exhausted | threatening | suspicious | hysterical | nostalgic | romantic | regretful | commanding | happy | excited | sad | angry | scary | fearful | proud | evil | kind | hurt | disappointed",
  "recommendedDialect": "اختر الأقرب حصراً من: cairo | shaabi_hawari | baltageya_street | saidi | alexandrian | canal | fallahi | fusha | fusha_news | white_arabic_podcast | youth_social_trend | commercial_promo_arabic | saudi_najdi | saudi_hijazi | emirati | kuwaiti | syrian_damascus | lebanese | moroccan | american_english | british_english | french_lang | spanish_lang | german_lang | turkish_lang",
  "recommendedSpeed": 1,
  "styleDirective": "توجيه إخراجي مفصل بالعربية لتقريب نبرة وطريقة إلقاء العينة المرجعية",
  "eqPreset": {
    "bass": 2,
    "mid": 1,
    "treble": 0,
    "acousticEffect": "none"
  },
  "spokenSample": "النص المنطوق المسموع في المقطع إن وجد، أو نص فارغ"
}`;

    const rawJson = await generateTextWithFallback(
      [
        {
          role: 'user',
          parts: [
            { inlineData: { data: base64, mimeType: cleanMime } },
            { text: analysisPrompt },
          ],
        },
      ],
      { responseMimeType: 'application/json' },
      ['gemini-3.8-flash', 'gemini-3.1-flash-lite']
    );

    const jsonMatch = rawJson.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawJson);
    res.json({
      analysis: {
        ...parsed,
        analysisSource: 'server_and_local',
      },
    });
  } catch (error: any) {
    console.warn('Error in /api/analyze-audio-reference:', error?.message || error);
    const { statusCode, message, retryAfterSeconds } = formatGeminiError(
      error,
      'تعذر تحليل العينة الصوتية على الخادم'
    );
    res.status(statusCode).json({
      error: message,
      retryAfterSeconds,
    });
  }
});

// Unknown API routes: answer with JSON instead of falling through to the SPA index.html
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'مسار الواجهة البرمجية غير موجود.' });
});

// JSON body errors (malformed JSON, payload too large) -> clear Arabic JSON response instead of an HTML stack page
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/api/') || res.headersSent) {
    next(err);
    return;
  }
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    res.status(413).json({ error: 'حجم الطلب يتجاوز الحد المسموح به (18 ميجابايت).' });
    return;
  }
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    res.status(400).json({ error: 'صيغة الطلب غير صالحة (JSON غير سليم).' });
    return;
  }
  console.error('Unhandled API error:', err?.message || err);
  res.status(500).json({ error: 'حدث خطأ غير متوقع في الخادم.' });
});

// Setup Vite dev middleware or serve production static files
export async function startServer() {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const patchedCode =
            `class __NoopViteHMRWebSocket {
              constructor() { this.readyState = 1; this.protocol = "vite-hmr"; }
              addEventListener(type, cb) {
                if (type === "open" && typeof cb === "function") {
                  setTimeout(() => cb(new Event("open")), 0);
                }
              }
              removeEventListener() {}
              send() {}
              close() {}
            }\n` +
            result.code.replace(/new WebSocket\(/g, 'new __NoopViteHMRWebSocket(');
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.status(200).send(patchedCode);
          return;
        }
      } catch {
        // Fallback to standard vite middleware
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });
}

if (process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    console.error('[صوت مصر] تعذر تشغيل الخادم:', err?.message || err);
    process.exit(1);
  });
}

export { app };
