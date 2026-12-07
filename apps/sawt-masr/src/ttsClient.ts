import {
  ClonedVoiceDSPOptions,
  applyClonedVoiceSpectralAndPitchDSP,
  concatenatePCM16Chunks,
  masterStudioAudioPCM16,
} from './audioDSP';
import {
  AUDIO_GENERATION_TEMPERATURE,
  buildDialectSystemInstruction,
  splitLongTextIntoTTSChunks,
} from './textProcessing';
import { Dialect, DialectRegion, TTSGenerationMeta } from './types';

const STUDIO_CLIENT_ID_KEY = 'egyptian_tts_studio_client_id';

export function getStudioClientId(): string {
  try {
    const existing = localStorage.getItem(STUDIO_CLIENT_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated = `client_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(STUDIO_CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return 'client_session_ephemeral';
  }
}

/**
 * Waits for `ms` milliseconds, rejecting early (and cleaning up its listener) if the caller aborts.
 */
function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('تم إلغاء طلب التوليد أثناء الانتظار.'));
      return;
    }
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new Error('تم إلغاء طلب التوليد أثناء الانتظار.'));
    };
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface SingleChunkTTSResponse {
  audioBase64: string;
  meta: TTSGenerationMeta;
}

export interface CallServerTTSResult {
  audioBase64: string;
  meta: TTSGenerationMeta;
}

export interface CallServerTTSOptions extends ClonedVoiceDSPOptions {
  dialectId?: Dialect | string;
  regionId?: DialectRegion | string;
  systemInstruction?: string;
  preferredModel?: string;
  signal?: AbortSignal;
  onRawUnshiftedAudio?: (rawPcmBase64: string) => void;
  onRetryStatus?: (statusMsg: string) => void;
  onChunkProgress?: (currentChunk: number, totalChunks: number) => void;
}

/**
 * Single-chunk HTTP request helper for /api/tts with:
 * - Unified client/server timeout + caller AbortSignal propagation
 * - Explicit requestId & x-studio-client-id header
 * - Bounded retries (max 2 retries) that respect Retry-After
 * - Zero silent style truncation and zero hardcoded "3 requests/min" assumptions
 */
export async function callSingleChunkServerTTS(
  chunkText: string,
  style: string,
  voiceName?: string,
  options?: {
    useVoiceDesign?: boolean;
    dialectId?: Dialect | string;
    regionId?: DialectRegion | string;
    systemInstruction?: string;
    preferredModel?: string;
    signal?: AbortSignal;
    onRetryStatus?: (statusMsg: string) => void;
  }
): Promise<SingleChunkTTSResponse> {
  const maxAttempts = 3; // 1 initial + max 2 bounded retries
  let lastError: any = null;
  const clientId = getStudioClientId();
  const baseRequestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const resolvedSystemInstruction =
    options?.systemInstruction ||
    buildDialectSystemInstruction(options?.dialectId, options?.regionId);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (options?.signal?.aborted) {
      throw new Error('تم إلغاء طلب التوليد بناءً على طلب المستخدم.');
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 32000);
    const abortListener = () => controller.abort();
    options?.signal?.addEventListener('abort', abortListener, { once: true });

    try {
      const requestId = `${baseRequestId}_a${attempt + 1}`;
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-studio-client-id': clientId,
        },
        signal: controller.signal,
        body: JSON.stringify({
          requestId,
          text: chunkText,
          style, // Never truncate style on retry
          voiceName,
          useVoiceDesign: Boolean(options?.useVoiceDesign),
          dialectId: options?.dialectId,
          regionId: options?.regionId,
          preferredModel: options?.preferredModel,
          systemInstruction: resolvedSystemInstruction,
          temperature: AUDIO_GENERATION_TEMPERATURE,
        }),
      });
      window.clearTimeout(timeoutId);
      options?.signal?.removeEventListener('abort', abortListener);

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        const status = res.status;
        let errMsg = errData?.error;
        if (!errMsg || typeof errMsg !== 'string') {
          errMsg = `تعذر توليد الصوت من المحرك المختار (رمز الحالة ${status}).`;
        }

        const retryAfterHeader = res.headers.get('Retry-After');
        const retryAfterSecFromHeader = retryAfterHeader ? parseInt(retryAfterHeader, 10) : NaN;
        const retryAfterSec =
          typeof errData?.retryAfterSeconds === 'number' && errData.retryAfterSeconds > 0
            ? errData.retryAfterSeconds
            : !isNaN(retryAfterSecFromHeader) && retryAfterSecFromHeader > 0
              ? retryAfterSecFromHeader
              : status === 429
                ? 6
                : 2;

        const isRetryableStatus =
          (status === 429 || status === 408 || status === 503 || status === 504 || Boolean(errData?.retryable)) &&
          retryAfterSec <= 25;

        if (isRetryableStatus && attempt < maxAttempts - 1) {
          const waitMs = Math.min(25000, Math.max(1500, retryAfterSec * 1000));
          options?.onRetryStatus?.(
            status === 429
              ? `المحرك مشغول حالياً (احترام مهلة الانتظار ${retryAfterSec} ثانية)... إعادة محاولة (${attempt + 1}/${maxAttempts - 1})`
              : `جاري إعادة المحاولة تلقائياً بعد ${retryAfterSec} ثانية (${attempt + 1}/${maxAttempts - 1})...`
          );
          await waitWithAbort(waitMs, options?.signal);
          continue;
        }

        throw new Error(errMsg);
      }

      const data = await res.json();
      if (!data?.audioBase64) {
        throw new Error('لم يُرجع الخادم بيانات صوتية صالحة.');
      }

      const meta: TTSGenerationMeta = {
        engine: data.engine || 'gemini-tts',
        model: data.model || 'gemini-2.5-flash-preview-tts',
        voiceName: data.voiceName || voiceName || 'Charon',
        requestId: data.requestId || requestId,
        cached: Boolean(data.cached),
        deduplicated: Boolean(data.deduplicated),
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
        spokenPreview: data.spokenPreview || chunkText,
        styleUsed: data.styleUsed || style,
        timestamp: Date.now(),
      };

      return {
        audioBase64: data.audioBase64,
        meta,
      };
    } catch (err: any) {
      window.clearTimeout(timeoutId);
      options?.signal?.removeEventListener('abort', abortListener);

      if (options?.signal?.aborted) {
        throw new Error('تم إلغاء طلب التوليد بناءً على طلب المستخدم.');
      }

      lastError = err;
      const rawMsg = String(err?.message || err || '');
      const isNetworkOrTimeout =
        err?.name === 'AbortError' ||
        rawMsg.includes('Failed to fetch') ||
        rawMsg.includes('NetworkError') ||
        rawMsg.includes('Load failed') ||
        rawMsg.includes('انتهت مهلة الاتصال');

      if (isNetworkOrTimeout && attempt < maxAttempts - 1) {
        const waitMs = 2000 + attempt * 1500;
        options?.onRetryStatus?.(
          `تأخر استجابة الشبكة... إعادة محاولة محدودة (${attempt + 1}/${maxAttempts - 1})...`
        );
        await waitWithAbort(waitMs, options?.signal);
        continue;
      }

      if (isNetworkOrTimeout) {
        throw new Error(
          'انتهت مهلة الاتصال بمحرك الصوت المختار. لم يتم التحويل لأي خدمة بديلة حفاظاً على جودة الصوت وخصوصية النص. يرجى المحاولة مرة أخرى.'
        );
      }
      if (!/[\u0600-\u06FF]/.test(rawMsg)) {
        throw new Error('تعذر إتمام الاتصال بمحرك التوليد الصوتي حالياً. يرجى التحقق من الاتصال والمحاولة مرة أخرى.');
      }
      throw err;
    }
  }

  throw lastError || new Error('تعذر توليد الصوت حالياً من المحرك المختار.');
}

/**
 * Multi-chunk Text-To-Speech orchestrator:
 * - Reports real chunk progress (المقطع X من Y) instead of fake percentage timers
 * - Enforces model consistency across chunks (warns if engine/model/voice changes or emits warnings)
 * - Applies zero-splice studio mastering & optional voice timbre approximation DSP
 */
export async function callServerTTS(
  text: string,
  style: string,
  voiceName?: string,
  options?: CallServerTTSOptions
): Promise<CallServerTTSResult> {
  const chunks = splitLongTextIntoTTSChunks(text, 95);
  const rawChunkAudios: string[] = [];
  const interChunkPausesSec: number[] = [];
  const aggregatedWarnings: string[] = [];
  let firstChunkMeta: TTSGenerationMeta | null = null;
  let allCached = true;
  let anyDeduplicated = false;

  for (let i = 0; i < chunks.length; i++) {
    if (options?.signal?.aborted) {
      throw new Error('تم إلغاء طلب التوليد بناءً على طلب المستخدم.');
    }

    options?.onChunkProgress?.(i + 1, chunks.length);
    options?.onRetryStatus?.(
      chunks.length > 1
        ? `جاري توليد المقطع ${i + 1} من ${chunks.length}...`
        : 'جاري توليد المقطع الصوتي (1 من 1)...'
    );

    if (chunks.length > 1 && i > 0) {
      await new Promise((r) => setTimeout(r, 350));
    }

    const chunkResult = await callSingleChunkServerTTS(chunks[i], style, voiceName, {
      useVoiceDesign: options?.useVoiceDesign,
      dialectId: options?.dialectId,
      regionId: options?.regionId,
      systemInstruction: options?.systemInstruction,
      preferredModel: firstChunkMeta?.model || options?.preferredModel,
      signal: options?.signal,
      onRetryStatus: options?.onRetryStatus,
    });

    if (!firstChunkMeta) {
      firstChunkMeta = chunkResult.meta;
    } else {
      if (chunkResult.meta.model !== firstChunkMeta.model) {
        const diffWarn = `تنبيه: تغير الموديل في المقطع ${i + 1} من (${firstChunkMeta.model}) إلى (${chunkResult.meta.model}).`;
        if (!aggregatedWarnings.includes(diffWarn)) {
          aggregatedWarnings.push(diffWarn);
        }
      }
      if (chunkResult.meta.voiceName !== firstChunkMeta.voiceName) {
        const voiceWarn = `تنبيه: تغير الصوت في المقطع ${i + 1} من (${firstChunkMeta.voiceName}) إلى (${chunkResult.meta.voiceName}).`;
        if (!aggregatedWarnings.includes(voiceWarn)) {
          aggregatedWarnings.push(voiceWarn);
        }
      }
    }

    if (!chunkResult.meta.cached) allCached = false;
    if (chunkResult.meta.deduplicated) anyDeduplicated = true;
    for (const w of chunkResult.meta.warnings || []) {
      if (!aggregatedWarnings.includes(w)) {
        aggregatedWarnings.push(w);
      }
    }

    const masteredChunkAudio = masterStudioAudioPCM16(chunkResult.audioBase64);
    rawChunkAudios.push(masteredChunkAudio);

    if (i < chunks.length - 1) {
      const trimmedChunk = chunks[i].trim();
      if (/(\.\.\.|…)$/.test(trimmedChunk)) {
        interChunkPausesSec.push(0.42);
      } else if (/[.!?؟]$/.test(trimmedChunk)) {
        interChunkPausesSec.push(0.32);
      } else {
        interChunkPausesSec.push(0.14);
      }
    }
  }

  const combinedRawPcm =
    rawChunkAudios.length === 1
      ? rawChunkAudios[0]
      : concatenatePCM16Chunks(rawChunkAudios, interChunkPausesSec);

  if (options?.onRawUnshiftedAudio) {
    options.onRawUnshiftedAudio(combinedRawPcm);
  }

  const finalAudioBase64 = options?.useVoiceDesign
    ? applyClonedVoiceSpectralAndPitchDSP(combinedRawPcm, options)
    : combinedRawPcm;

  const finalMeta: TTSGenerationMeta = {
    engine: firstChunkMeta?.engine || 'gemini-tts',
    model: firstChunkMeta?.model || 'gemini-2.5-flash-preview-tts',
    voiceName: firstChunkMeta?.voiceName || voiceName || 'Charon',
    requestId: firstChunkMeta?.requestId,
    cached: allCached,
    deduplicated: anyDeduplicated,
    warnings: aggregatedWarnings,
    spokenPreview: text,
    styleUsed: firstChunkMeta?.styleUsed || style,
    timestamp: Date.now(),
  };

  return {
    audioBase64: finalAudioBase64,
    meta: finalMeta,
  };
}
