import type { AcousticEffect, AudioReferenceMixMode, DialogueTimingMode } from './types';

let uiAudioCtx: AudioContext | null = null;
export const playUISound = (type: 'click' | 'dropdown' | 'success' | 'delete') => {
  try {
    if (!uiAudioCtx) {
      uiAudioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (uiAudioCtx.state === 'suspended') {
      uiAudioCtx.resume();
    }

    const osc = uiAudioCtx.createOscillator();
    const gainNode = uiAudioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(uiAudioCtx.destination);

    const now = uiAudioCtx.currentTime;

    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
      gainNode.gain.setValueAtTime(0.035, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === 'dropdown') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.045);
      gainNode.gain.setValueAtTime(0.025, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === 'success') {
      // Soft, warm, low-volume studio sine chime (zero harsh static/buzz)
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.08); // E5
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(0.028, now + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0005, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (type === 'delete') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
      gainNode.gain.setValueAtTime(0.04, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.095);
    }
  } catch {
    // Ignore audio context errors quietly
  }
};

/**
 * Helper to strip a 44-byte RIFF WAV header if present so bytes are always pure PCM16
 */
export const stripWavHeaderIfPresent = (bytes: Uint8Array): Uint8Array => {
  if (
    bytes.length > 44 &&
    bytes[0] === 0x52 && // 'R'
    bytes[1] === 0x49 && // 'I'
    bytes[2] === 0x46 && // 'F'
    bytes[3] === 0x46    // 'F'
  ) {
    return bytes.slice(44);
  }
  return bytes;
};

/**
 * High-precision 4-point Hermite cubic interpolation upsampler from 24,000 Hz to 48,000 Hz (2x broadcast oversampling)
 * Preserves full phase linearity and transient sharpness without aliasing.
 */
export const upsamplePcm16_24kTo48k = (in24k: Int16Array): Int16Array => {
  const n = in24k.length;
  if (n === 0) return new Int16Array(0);
  if (n === 1) {
    const out = new Int16Array(2);
    out[0] = in24k[0];
    out[1] = in24k[0];
    return out;
  }

  const out48k = new Int16Array(n * 2);
  const getSample = (idx: number): number => {
    if (idx < 0) return in24k[0];
    if (idx >= n) return in24k[n - 1];
    return in24k[idx];
  };

  for (let i = 0; i < n; i++) {
    // Even index: exact original sample
    out48k[i * 2] = in24k[i];

    // Odd index: 4-point Hermite midpoint (t = 0.5) between sample i and sample i+1
    const y0 = getSample(i - 1);
    const y1 = getSample(i);
    const y2 = getSample(i + 1);
    const y3 = getSample(i + 2);

    // At t = 0.5, Catmull-Rom / Hermite cubic simplifies to: (-y0 + 9*y1 + 9*y2 - y3) / 16
    const mid = Math.round((-y0 + 9 * y1 + 9 * y2 - y3) / 16);
    out48k[i * 2 + 1] = Math.max(-32768, Math.min(32767, mid));
  }

  return out48k;
};

/**
 * Decodes base64 PCM16 (or WAV) into an Int16Array in both browser and Node environments
 */
export const decodeBase64ToPcm16 = (base64Audio: string): Int16Array => {
  let rawBytes: Uint8Array;
  if (typeof window !== 'undefined' && typeof window.atob === 'function') {
    const binaryString = window.atob(base64Audio);
    rawBytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      rawBytes[i] = binaryString.charCodeAt(i);
    }
  } else {
    const buf = Buffer.from(base64Audio, 'base64');
    rawBytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const pcmBytes = stripWavHeaderIfPresent(rawBytes);
  return new Int16Array(pcmBytes.buffer, pcmBytes.byteOffset, Math.floor(pcmBytes.byteLength / 2));
};

/**
 * Builds a valid WAV Blob from 16-bit Mono PCM raw binary string or Int16Array,
 * supporting both 24,000 Hz (Standard) and 48,000 Hz (Broadcast / Video Production) export sample rates.
 */
export const pcm16ToWavBlob = (
  base64OrSamples: string | Int16Array,
  options: { targetSampleRate?: 24000 | 48000; inputSampleRate?: 24000 | 48000 } = {}
): Blob => {
  const targetSampleRate = options.targetSampleRate === 48000 ? 48000 : 24000;
  const inputSampleRate = options.inputSampleRate === 48000 ? 48000 : 24000;

  let int16Array: Int16Array;
  if (typeof base64OrSamples === 'string') {
    int16Array = decodeBase64ToPcm16(base64OrSamples);
  } else {
    int16Array = base64OrSamples;
  }

  if (targetSampleRate === 48000 && inputSampleRate === 24000) {
    int16Array = upsamplePcm16_24kTo48k(int16Array);
  }

  const length = int16Array.length * 2;
  const wav = new Uint8Array(44 + length);
  const view = new DataView(wav.buffer);

  view.setUint32(0, 0x52494646, false); // "RIFF"
  view.setUint32(4, 36 + length, true);
  view.setUint32(8, 0x57415645, false); // "WAVE"
  view.setUint32(12, 0x666d7420, false); // "fmt "
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // 1 channel (mono)
  view.setUint32(24, targetSampleRate, true); // sample rate (24000 or 48000)
  view.setUint32(28, targetSampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  view.setUint32(36, 0x64617461, false); // "data"
  view.setUint32(40, length, true);

  for (let i = 0; i < int16Array.length; i++) {
    view.setInt16(44 + i * 2, int16Array[i], true);
  }

  return new Blob([wav], { type: 'audio/wav' });
};

/**
 * Concatenates multiple PCM16 chunks with click-free cosine boundary fades,
 * inner dead-air trimming (never cutting speech), and adaptive natural pauses between segments.
 */
export const concatenatePCM16Chunks = (
  chunksBase64: string[],
  pauseSecondsOrList: number | number[] = 0.35
): string => {
  const sampleRate = 24000;
  const decodedChunks: Int16Array[] = [];

  for (let i = 0; i < chunksBase64.length; i++) {
    const binStr = window.atob(chunksBase64[i]);
    const rawBytes = new Uint8Array(binStr.length);
    for (let j = 0; j < binStr.length; j++) {
      rawBytes[j] = binStr.charCodeAt(j);
    }
    const pcmBytes = stripWavHeaderIfPresent(rawBytes);
    const rawSamples = new Int16Array(pcmBytes.buffer, pcmBytes.byteOffset, Math.floor(pcmBytes.byteLength / 2));

    let startIdx = 0;
    let endIdx = rawSamples.length;
    const silentThresh = 220;
    const keepPad = Math.floor(sampleRate * 0.06); // Keep 60ms natural acoustic breath/tail

    if (i > 0 && rawSamples.length > sampleRate * 0.3) {
      let lead = 0;
      while (lead < rawSamples.length - 1 && Math.abs(rawSamples[lead]) < silentThresh) lead++;
      if (lead > keepPad * 2) startIdx = Math.max(0, lead - keepPad);
    }
    if (i < chunksBase64.length - 1 && rawSamples.length > sampleRate * 0.3) {
      let tail = rawSamples.length - 1;
      while (tail > startIdx && Math.abs(rawSamples[tail]) < silentThresh) tail--;
      if (rawSamples.length - 1 - tail > keepPad * 2) {
        endIdx = Math.min(rawSamples.length, tail + keepPad);
      }
    }

    const trimmed = new Int16Array(rawSamples.subarray(startIdx, endIdx));
    const fadeLen = Math.min(192, Math.floor(trimmed.length / 4));
    for (let k = 0; k < fadeLen; k++) {
      const gainIn = 0.5 * (1 - Math.cos((Math.PI * k) / fadeLen));
      trimmed[k] = Math.round(trimmed[k] * gainIn);
      const outPos = trimmed.length - 1 - k;
      trimmed[outPos] = Math.round(trimmed[outPos] * gainIn);
    }
    decodedChunks.push(trimmed);
  }

  const getPauseSamples = (idx: number): number => {
    const sec = Array.isArray(pauseSecondsOrList)
      ? (pauseSecondsOrList[idx] ?? 0.32)
      : pauseSecondsOrList;
    return Math.max(0, Math.floor(sampleRate * sec));
  };

  let totalSamples = 0;
  for (let i = 0; i < decodedChunks.length; i++) {
    totalSamples += decodedChunks[i].length;
    if (i < decodedChunks.length - 1) {
      totalSamples += getPauseSamples(i);
    }
  }

  const combined = new Int16Array(totalSamples);
  let offset = 0;
  for (let i = 0; i < decodedChunks.length; i++) {
    combined.set(decodedChunks[i], offset);
    offset += decodedChunks[i].length;
    if (i < decodedChunks.length - 1) {
      offset += getPauseSamples(i);
    }
  }

  const uint8 = new Uint8Array(combined.buffer);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < uint8.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + chunkSize)));
  }
  return window.btoa(binary);
};

/**
 * Concatenates multiple dialogue PCM16 chunks either by synchronizing each line to its written timestamp
 * or sequentially with a fixed pause.
 */
export const concatenateDialogueWithTimestamps = (
  items: { audioBase64: string; startTimeSec?: number; endTimeSec?: number }[],
  mode: DialogueTimingMode,
  sequentialPauseSec: number = 0.4
): string => {
  if (items.length === 0) return '';
  if (mode === 'sequential' || items.every(it => it.startTimeSec === undefined)) {
    return concatenatePCM16Chunks(items.map(it => it.audioBase64), sequentialPauseSec);
  }

  const sampleRate = 24000;
  const minBreathSamples = Math.floor(sampleRate * 0.15);
  const defaultGapSamples = Math.floor(sampleRate * sequentialPauseSec);

  const decodedItems = items.map(it => {
    const binStr = window.atob(it.audioBase64);
    const rawBytes = new Uint8Array(binStr.length);
    for (let j = 0; j < binStr.length; j++) {
      rawBytes[j] = binStr.charCodeAt(j);
    }
    const pcmBytes = stripWavHeaderIfPresent(rawBytes);
    const samples = new Int16Array(pcmBytes.buffer, pcmBytes.byteOffset, Math.floor(pcmBytes.byteLength / 2));
    return {
      samples,
      startTimeSec: it.startTimeSec,
    };
  });

  const placements: { samples: Int16Array; startSample: number }[] = [];
  let cursorSamples = 0;

  for (let i = 0; i < decodedItems.length; i++) {
    const item = decodedItems[i];
    let startSample = cursorSamples;
    if (typeof item.startTimeSec === 'number' && !isNaN(item.startTimeSec) && item.startTimeSec >= 0) {
      const targetSample = Math.floor(item.startTimeSec * sampleRate);
      if (i === 0) {
        startSample = Math.min(targetSample, sampleRate * 15);
      } else if (targetSample >= cursorSamples) {
        startSample = Math.min(targetSample, cursorSamples + sampleRate * 20);
      } else {
        startSample = cursorSamples + minBreathSamples;
      }
    } else if (i > 0) {
      startSample = cursorSamples + defaultGapSamples;
    }

    placements.push({ samples: item.samples, startSample });
    cursorSamples = startSample + item.samples.length;
  }

  const totalSamples = Math.max(1, cursorSamples);
  const combined = new Int16Array(totalSamples);
  for (const pl of placements) {
    combined.set(pl.samples, pl.startSample);
  }

  const uint8 = new Uint8Array(combined.buffer);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < uint8.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + chunkSize)));
  }
  return window.btoa(binary);
};

/**
 * Mixes an uploaded AudioBuffer reference file with a 24kHz PCM16 TTS base64 string
 */
export async function mixReferenceAudioWithTTSBase64(
  ttsBase64: string,
  refBuffer: AudioBuffer,
  mode: AudioReferenceMixMode,
  refVolume: number
): Promise<string> {
  const binStr = window.atob(ttsBase64);
  const rawBytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    rawBytes[i] = binStr.charCodeAt(i);
  }
  const pcmBytes = stripWavHeaderIfPresent(rawBytes);
  const ttsInt16 = new Int16Array(pcmBytes.buffer, pcmBytes.byteOffset, Math.floor(pcmBytes.byteLength / 2));

  const sampleRate = 24000;
  const ttsDuration = Math.max(0.05, ttsInt16.length / sampleRate);
  const clampedRefDuration = Math.min(refBuffer.duration, 45);

  let totalDuration = ttsDuration;
  if (mode === 'background') {
    totalDuration = ttsDuration + 0.65;
  } else if (mode === 'intro') {
    totalDuration = clampedRefDuration + 0.2 + ttsDuration;
  } else if (mode === 'outro') {
    totalDuration = ttsDuration + 0.2 + clampedRefDuration;
  }

  const totalSamples = Math.max(1, Math.ceil(totalDuration * sampleRate));
  const offlineCtx = new OfflineAudioContext(1, totalSamples, sampleRate);

  const ttsAudioBuffer = offlineCtx.createBuffer(1, Math.max(1, ttsInt16.length), sampleRate);
  const ttsChannel = ttsAudioBuffer.getChannelData(0);
  for (let i = 0; i < ttsInt16.length; i++) {
    ttsChannel[i] = ttsInt16[i] / 32768.0;
  }

  const ttsSource = offlineCtx.createBufferSource();
  ttsSource.buffer = ttsAudioBuffer;
  const ttsGain = offlineCtx.createGain();
  ttsGain.gain.value = 1.0;
  ttsSource.connect(ttsGain);
  ttsGain.connect(offlineCtx.destination);

  const refSource = offlineCtx.createBufferSource();
  refSource.buffer = refBuffer;
  const refGain = offlineCtx.createGain();
  refSource.connect(refGain);
  refGain.connect(offlineCtx.destination);

  const safeVol = Math.max(0.02, Math.min(1.2, refVolume));

  if (mode === 'background') {
    refSource.loop = true;
    const fadeInEnd = Math.min(0.35, totalDuration * 0.2);
    const fadeOutStart = Math.max(fadeInEnd, totalDuration - 0.65);
    refGain.gain.setValueAtTime(0.01, 0);
    refGain.gain.linearRampToValueAtTime(safeVol, fadeInEnd);
    refGain.gain.setValueAtTime(safeVol, fadeOutStart);
    refGain.gain.linearRampToValueAtTime(0.001, totalDuration);

    refSource.start(0);
    refSource.stop(totalDuration);
    ttsSource.start(0);
  } else if (mode === 'intro') {
    const fadeOutStart = Math.max(0.05, clampedRefDuration - 0.25);
    refGain.gain.setValueAtTime(safeVol, 0);
    refGain.gain.setValueAtTime(safeVol, fadeOutStart);
    refGain.gain.linearRampToValueAtTime(0.001, clampedRefDuration);

    refSource.start(0, 0, clampedRefDuration);
    ttsSource.start(clampedRefDuration + 0.15);
  } else {
    const outroStart = ttsDuration + 0.15;
    const outroEnd = outroStart + clampedRefDuration;
    const fadeOutStart = Math.max(outroStart + 0.05, outroEnd - 0.35);

    ttsSource.start(0);
    refGain.gain.setValueAtTime(0.001, outroStart);
    refGain.gain.linearRampToValueAtTime(safeVol, Math.min(outroEnd, outroStart + 0.2));
    refGain.gain.setValueAtTime(safeVol, fadeOutStart);
    refGain.gain.linearRampToValueAtTime(0.001, outroEnd);

    refSource.start(outroStart, 0, clampedRefDuration);
  }

  const rendered = await offlineCtx.startRendering();
  const renderedData = rendered.getChannelData(0);
  const outInt16 = new Int16Array(renderedData.length);
  for (let i = 0; i < renderedData.length; i++) {
    const s = Math.max(-1, Math.min(1, renderedData[i]));
    outInt16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }

  const uint8 = new Uint8Array(outInt16.buffer);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < uint8.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + chunkSize)));
  }
  return window.btoa(binary);
}

export const SPECTRAL_BAND_FREQS = [125, 250, 500, 1000, 2000, 3200, 5000, 8000] as const;

export function compute8BandSpectralProfileDb(samples: Float32Array, sampleRate: number): number[] {
  const maxLen = Math.min(samples.length, Math.floor(sampleRate * 10));
  if (maxLen < 600) return [0, 0, 0, 0, 0, 0, 0, 0];

  const bandRms: number[] = [];
  for (const freq of SPECTRAL_BAND_FREQS) {
    if (freq >= sampleRate * 0.47) {
      bandRms.push(1e-4);
      continue;
    }
    const w0 = (2 * Math.PI * freq) / sampleRate;
    const sinW0 = Math.sin(w0);
    const cosW0 = Math.cos(w0);
    const Q = 1.45;
    const alpha = sinW0 / (2 * Q);

    const b0 = alpha;
    const b1 = 0;
    const b2 = -alpha;
    const a0 = 1 + alpha;
    const a1 = -2 * cosW0;
    const a2 = 1 - alpha;

    const nb0 = b0 / a0;
    const nb1 = b1 / a0;
    const nb2 = b2 / a0;
    const na1 = a1 / a0;
    const na2 = a2 / a0;

    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    let sumSq = 0;
    let count = 0;

    for (let i = 0; i < maxLen; i++) {
      const x0 = samples[i];
      const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
      x2 = x1;
      x1 = x0;
      y2 = y1;
      y1 = y0;
      if (Math.abs(x0) > 0.012) {
        sumSq += y0 * y0;
        count++;
      }
    }
    const rms = count > 100 ? Math.sqrt(sumSq / count) : 1e-4;
    bandRms.push(Math.max(1e-5, rms));
  }

  const rawDb = bandRms.map(r => 20 * Math.log10(r));
  const meanDb = rawDb.reduce((acc, v) => acc + v, 0) / rawDb.length;
  return rawDb.map(v => Math.max(-8, Math.min(8, Math.round((v - meanDb) * 10) / 10)));
}

export function measureMonoSignalPitchHz(samples: Float32Array, sampleRate: number): number {
  const maxSamples = Math.min(samples.length, Math.floor(sampleRate * 10));
  const frameSize = Math.floor(sampleRate * 0.035);
  const hopSize = Math.floor(sampleRate * 0.018);
  const minLag = Math.max(2, Math.floor(sampleRate / 330));
  const maxLag = Math.max(minLag + 2, Math.floor(sampleRate / 75));

  const pitches: number[] = [];
  const step = sampleRate > 20000 ? 2 : 1;

  for (let start = 0; start + frameSize < maxSamples; start += hopSize) {
    let sumSq = 0;
    for (let i = 0; i < frameSize; i++) {
      sumSq += samples[start + i] * samples[start + i];
    }
    const rms = Math.sqrt(sumSq / frameSize);
    if (rms < 0.02) continue;

    let bestLag = 0;
    let bestCorr = 0;
    const corrAtLag = (lag: number): number => {
      if (lag < minLag || lag > maxLag) return 0;
      let c = 0, nA = 0, nB = 0;
      for (let i = 0; i < frameSize - lag; i += 2) {
        const a = samples[start + i];
        const b = samples[start + i + lag];
        c += a * b;
        nA += a * a;
        nB += b * b;
      }
      const d = Math.sqrt(nA * nB);
      return d > 1e-6 ? c / d : 0;
    };

    for (let lag = minLag; lag <= maxLag; lag += step) {
      const c = corrAtLag(lag);
      if (c > bestCorr) {
        bestCorr = c;
        bestLag = lag;
      }
    }

    if (bestCorr > 0.54 && bestLag > 0) {
      const halfLag = Math.round(bestLag / 2);
      if (halfLag >= minLag) {
        const halfCorr = corrAtLag(halfLag);
        if (halfCorr >= bestCorr * 0.88) {
          bestLag = halfLag;
        }
      }
      const f0 = sampleRate / bestLag;
      if (f0 >= 75 && f0 <= 330) {
        pitches.push(f0);
      }
    }
  }

  if (pitches.length === 0) return 140;
  pitches.sort((a, b) => a - b);
  const trimStart = Math.floor(pitches.length * 0.2);
  const trimEnd = Math.max(trimStart + 1, Math.ceil(pitches.length * 0.8));
  const trimmed = pitches.slice(trimStart, trimEnd);
  return Math.round(trimmed[Math.floor(trimmed.length / 2)]);
}

function applyPeakingBiquadInPlace(samples: Float32Array, sampleRate: number, freq: number, gainDb: number, Q = 1.35) {
  if (Math.abs(gainDb) < 0.25 || freq >= sampleRate * 0.47) return;
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const sinW0 = Math.sin(w0);
  const cosW0 = Math.cos(w0);
  const alpha = sinW0 / (2 * Q);

  const b0 = 1 + alpha * A;
  const b1 = -2 * cosW0;
  const b2 = 1 - alpha * A;
  const a0 = 1 + alpha / A;
  const a1 = -2 * cosW0;
  const a2 = 1 - alpha / A;

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    samples[i] = y0;
  }
}

export interface ClonedVoiceDSPOptions {
  useVoiceDesign?: boolean;
  targetPitchHz?: number;
  autoLockPitch?: boolean;
  pitchDetuneCents?: number;
  formantShiftCents?: number;
  spectralBandsDb?: number[];
  spectralMatchRatio?: number;
}

/**
 * Voice Timbre Approximation DSP Pipeline (تقريب خامة الصوت من عينة عبر ضبط التردد الأساسي والـ EQ الطيفي)
 */
export function applyClonedVoiceSpectralAndPitchDSP(pcmBase64: string, dsp: ClonedVoiceDSPOptions): string {
  try {
    const binaryString = globalThis.atob(pcmBase64);
    const decodedBytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      decodedBytes[i] = binaryString.charCodeAt(i);
    }
    const rawBytes = stripWavHeaderIfPresent(decodedBytes);
    const inSamples = new Int16Array(rawBytes.buffer, rawBytes.byteOffset, Math.floor(rawBytes.byteLength / 2));
    const n = inSamples.length;
    if (n < 1200) return pcmBase64;

    const sampleRate = 24000;
    const floatIn = new Float32Array(n);
    let inputRmsSum = 0;
    for (let i = 0; i < n; i++) {
      const f = inSamples[i] / 32768;
      floatIn[i] = f;
      inputRmsSum += f * f;
    }
    const inputRms = Math.sqrt(inputRmsSum / n);

    let totalPitchCents = Math.round(Number(dsp.pitchDetuneCents) || 0);
    if (dsp.autoLockPitch !== false && dsp.targetPitchHz && dsp.targetPitchHz >= 75 && dsp.targetPitchHz <= 330) {
      const generatedPitchHz = measureMonoSignalPitchHz(floatIn, sampleRate);
      if (generatedPitchHz >= 75 && generatedPitchHz <= 330) {
        const lockDeltaCents = Math.round(1200 * Math.log2(dsp.targetPitchHz / generatedPitchHz));
        // Gentle pitch adjustment range (±160 cents) to avoid metallic formant distortion
        const clampedLockCents = Math.max(-160, Math.min(160, lockDeltaCents));
        totalPitchCents += clampedLockCents;
      }
    }
    totalPitchCents = Math.max(-240, Math.min(240, totalPitchCents));

    const pitchedFloat = new Float32Array(n);
    if (Math.abs(totalPitchCents) >= 8) {
      const pitchRatio = Math.pow(2, totalPitchCents / 1200);
      const rateDelta = 1 - pitchRatio;
      const grainSize = 720;

      const readInterp = (pos: number): number => {
        if (pos <= 0) return floatIn[0];
        if (pos >= n - 1) return floatIn[n - 1];
        const idx = Math.floor(pos);
        const frac = pos - idx;
        return floatIn[idx] * (1 - frac) + floatIn[idx + 1] * frac;
      };

      for (let i = 0; i < n; i++) {
        const rawPhase = ((i * Math.abs(rateDelta)) % grainSize) / grainSize;
        const phase0 = rawPhase;
        const phase1 = (rawPhase + 0.5) % 1.0;

        const delay0 = rateDelta >= 0 ? phase0 * grainSize : (1 - phase0) * grainSize;
        const delay1 = rateDelta >= 0 ? phase1 * grainSize : (1 - phase1) * grainSize;

        const weight0 = 0.5 * (1 - Math.cos(2 * Math.PI * phase0));
        const weight1 = 0.5 * (1 - Math.cos(2 * Math.PI * phase1));

        pitchedFloat[i] = readInterp(i - delay0) * weight0 + readInterp(i - delay1) * weight1;
      }
    } else {
      pitchedFloat.set(floatIn);
    }

    const matchRatio = typeof dsp.spectralMatchRatio === 'number'
      ? Math.max(0, Math.min(1, dsp.spectralMatchRatio))
      : 0.85;
    const formantCents = Math.max(-180, Math.min(180, Math.round(Number(dsp.formantShiftCents) || 0)));

    if ((Array.isArray(dsp.spectralBandsDb) && dsp.spectralBandsDb.length === 8 && matchRatio > 0.02) || Math.abs(formantCents) >= 5) {
      const currentBandsDb = compute8BandSpectralProfileDb(pitchedFloat, sampleRate);
      const targetBands = Array.isArray(dsp.spectralBandsDb) && dsp.spectralBandsDb.length === 8
        ? dsp.spectralBandsDb
        : currentBandsDb;

      const effectiveFormantWarpCents = formantCents - totalPitchCents * 0.35;
      const formantFreqRatio = Math.pow(2, effectiveFormantWarpCents / 1200);

      for (let b = 0; b < SPECTRAL_BAND_FREQS.length; b++) {
        const centerFreq = SPECTRAL_BAND_FREQS[b];
        const sourceFreq = centerFreq / formantFreqRatio;
        let warpedTargetDb = targetBands[b];
        if (sourceFreq <= SPECTRAL_BAND_FREQS[0]) {
          warpedTargetDb = targetBands[0];
        } else if (sourceFreq >= SPECTRAL_BAND_FREQS[7]) {
          warpedTargetDb = targetBands[7];
        } else {
          for (let k = 0; k < 7; k++) {
            const fLow = SPECTRAL_BAND_FREQS[k];
            const fHigh = SPECTRAL_BAND_FREQS[k + 1];
            if (sourceFreq >= fLow && sourceFreq <= fHigh) {
              const t = Math.log2(sourceFreq / fLow) / Math.log2(fHigh / fLow);
              warpedTargetDb = targetBands[k] * (1 - t) + targetBands[k + 1] * t;
              break;
            }
          }
        }

        const formantTiltDb =
          formantCents < 0
            ? (b <= 2 ? (-formantCents / 150) * 3.2 : b >= 5 ? (formantCents / 150) * 2.5 : 0)
            : (b <= 2 ? (-formantCents / 150) * 2.5 : b >= 4 ? (formantCents / 150) * 3.0 : 0);

        const diffDb = (warpedTargetDb - currentBandsDb[b]) * matchRatio + formantTiltDb;
        const clampedGainDb = Math.max(-7.0, Math.min(7.0, diffDb));
        applyPeakingBiquadInPlace(pitchedFloat, sampleRate, centerFreq, clampedGainDb, 1.35);
      }
    }

    let outRmsSum = 0;
    for (let i = 0; i < n; i++) {
      outRmsSum += pitchedFloat[i] * pitchedFloat[i];
    }
    const outRms = Math.sqrt(outRmsSum / n);
    const makeupGain = outRms > 1e-4 && inputRms > 1e-4
      ? Math.max(0.5, Math.min(2.2, inputRms / outRms))
      : 1.0;

    const outSamples = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      let s = pitchedFloat[i] * makeupGain;
      if (s > 0.88) {
        s = 0.88 + 0.12 * Math.tanh((s - 0.88) / 0.12);
      } else if (s < -0.88) {
        s = -0.88 - 0.12 * Math.tanh((-s - 0.88) / 0.12);
      }
      outSamples[i] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
    }

    const uint8 = new Uint8Array(outSamples.buffer);
    let binary = '';
    const chunkSize = 8192;
    for (let i = 0; i < uint8.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + chunkSize)));
    }
    return globalThis.btoa(binary);
  } catch (e) {
    console.warn('Cloned voice spectral/pitch DSP skipped, returning original PCM16:', e);
    return pcmBase64;
  }
}

/**
 * Zero-Splice Broadcast Studio Audio Mastering & Anti-Glitch DSP for 24kHz PCM16 audio
 * Includes post-speech noise gate & smooth cosine release so trailing codec hiss/static is completely silenced.
 */
export function masterStudioAudioPCM16(pcmBase64: string): string {
  try {
    const binStr = globalThis.atob(pcmBase64);
    const decodedBytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      decodedBytes[i] = binStr.charCodeAt(i);
    }
    const rawBytes = stripWavHeaderIfPresent(decodedBytes);
    const inSamples = new Int16Array(rawBytes.buffer, rawBytes.byteOffset, Math.floor(rawBytes.byteLength / 2));
    const n = inSamples.length;
    const sampleRate = 24000;
    if (n < 480) {
      return pcmBase64;
    }

    const work = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) {
      const f = inSamples[i] / 32768;
      work[i] = f;
      mean += f;
    }
    mean /= n;
    for (let i = 0; i < n; i++) {
      work[i] -= mean;
    }

    for (let i = 1; i < n - 1; i++) {
      const prev = work[i - 1];
      const cur = work[i];
      const next = work[i + 1];
      const avgNeighbors = 0.5 * (prev + next);
      const diffFromNeighbors = Math.abs(cur - avgNeighbors);
      const neighborDiff = Math.abs(prev - next);
      if (diffFromNeighbors > 0.32 && neighborDiff < 0.12) {
        work[i] = avgNeighbors;
      }
    }

    const frameSamples = 360; // 15ms
    const numFrames = Math.max(1, Math.floor(n / frameSamples));
    let activeSumSq = 0;
    let activeSamplesCount = 0;
    let lastActiveFrame = numFrames - 1;
    const frameRms = new Float32Array(numFrames);
    let maxRms = 0;

    for (let f = 0; f < numFrames; f++) {
      const base = f * frameSamples;
      let sumSq = 0;
      for (let k = 0; k < frameSamples; k++) {
        const s = work[base + k];
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / frameSamples);
      frameRms[f] = rms;
      if (rms > maxRms) maxRms = rms;
      if (rms > 0.015) {
        activeSumSq += sumSq;
        activeSamplesCount += frameSamples;
      }
    }

    const tailThresh = Math.max(0.005, maxRms * 0.032);
    while (lastActiveFrame > 0 && frameRms[lastActiveFrame] <= tailThresh) {
      lastActiveFrame--;
    }

    const activeRms = activeSamplesCount > 480 ? Math.sqrt(activeSumSq / activeSamplesCount) : 0;
    const targetRms = 0.125;
    const gain = activeRms > 0.012
      ? Math.max(0.65, Math.min(1.85, targetRms / activeRms))
      : 1.0;

    // Post-speech tail gate: allow 45ms consonant release after lastActiveFrame, then fade out over 20ms to pure 0
    const speechEndSample = Math.min(n, (lastActiveFrame + 1) * frameSamples + Math.floor(sampleRate * 0.045));
    const tailFadeSamples = Math.floor(sampleRate * 0.02);

    const trailingSilenceMs = Math.max(0, numFrames - 1 - lastActiveFrame) * 15;
    const minTailSilenceMs = 160;
    const extraTailSamples =
      trailingSilenceMs < minTailSilenceMs
        ? Math.floor(((minTailSilenceMs - trailingSilenceMs) / 1000) * sampleRate)
        : 0;

    const outSamples = new Int16Array(n + extraTailSamples);
    const fadeInLen = Math.min(192, Math.floor(n / 8));
    const fadeOutLen = Math.min(288, Math.floor(n / 8));

    for (let i = 0; i < n; i++) {
      if (i >= speechEndSample + tailFadeSamples) {
        outSamples[i] = 0;
        continue;
      }
      let s = work[i] * gain;
      if (i >= speechEndSample) {
        const rel = i - speechEndSample;
        s *= 0.5 * (1 + Math.cos((Math.PI * rel) / tailFadeSamples));
      }
      if (s > 0.88) {
        s = 0.88 + 0.11 * Math.tanh((s - 0.88) / 0.11);
      } else if (s < -0.88) {
        s = -0.88 - 0.11 * Math.tanh((-s - 0.88) / 0.11);
      }
      if (i < fadeInLen) {
        s *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeInLen));
      } else if (i >= n - fadeOutLen) {
        const k = n - 1 - i;
        s *= 0.5 * (1 - Math.cos((Math.PI * k) / fadeOutLen));
      }
      outSamples[i] = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
    }

    const uint8 = new Uint8Array(outSamples.buffer);
    let binary = '';
    const chunkSize = 8192;
    for (let i = 0; i < uint8.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + chunkSize)));
    }
    return globalThis.btoa(binary);
  } catch (e) {
    console.warn('Studio audio mastering skipped, returning original PCM16:', e);
    return pcmBase64;
  }
}

export function createHallImpulseResponse(ctx: BaseAudioContext, durationSec = 1.6, decay = 2.8): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(1, length, sampleRate);
  const channel = impulse.getChannelData(0);
  let seed = 1337;
  for (let i = 0; i < length; i++) {
    seed = (seed * 16807) % 2147483647;
    const white = (seed / 1073741823.5) - 1.0;
    const envelope = Math.pow(1 - i / length, decay);
    const earlyBoost = i < sampleRate * 0.06 && i % 480 < 20 ? 1.35 : 1.0;
    channel[i] = white * envelope * earlyBoost * 0.45;
  }
  return impulse;
}

export function createSaturationCurve(amount = 24): Float32Array {
  const nSamples = 8192;
  const curve = new Float32Array(nSamples);
  const deg = Math.PI / 180;
  for (let i = 0; i < nSamples; ++i) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export function connectAcousticEffectStage(
  ctx: BaseAudioContext,
  inputNode: AudioNode,
  destination: AudioNode,
  effect: AcousticEffect
): AudioNode[] {
  const createdNodes: AudioNode[] = [];
  inputNode.disconnect();

  if (effect === 'hall_reverb') {
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.78;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.48;

    const convolver = ctx.createConvolver();
    convolver.buffer = createHallImpulseResponse(ctx, 1.65, 2.6);

    inputNode.connect(dryGain);
    dryGain.connect(destination);

    inputNode.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(destination);

    createdNodes.push(dryGain, wetGain, convolver);
  } else if (effect === 'phone_call') {
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 450;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 3000;

    const midPeak = ctx.createBiquadFilter();
    midPeak.type = 'peaking';
    midPeak.frequency.value = 1350;
    midPeak.Q.value = 1.4;
    midPeak.gain.value = 6.5;

    const shaper = ctx.createWaveShaper();
    shaper.curve = createSaturationCurve(18) as Float32Array<ArrayBuffer>;
    shaper.oversample = '2x';

    const outGain = ctx.createGain();
    outGain.gain.value = 0.9;

    inputNode.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(midPeak);
    midPeak.connect(shaper);
    shaper.connect(outGain);
    outGain.connect(destination);

    createdNodes.push(highpass, lowpass, midPeak, shaper, outGain);
  } else if (effect === 'vintage_radio') {
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 320;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 3900;

    const warmth = ctx.createBiquadFilter();
    warmth.type = 'peaking';
    warmth.frequency.value = 950;
    warmth.Q.value = 1.1;
    warmth.gain.value = 4.5;

    const shaper = ctx.createWaveShaper();
    shaper.curve = createSaturationCurve(32) as Float32Array<ArrayBuffer>;
    shaper.oversample = '2x';

    const slapDelay = ctx.createDelay(0.2);
    slapDelay.delayTime.value = 0.042;
    const slapGain = ctx.createGain();
    slapGain.gain.value = 0.16;

    const outGain = ctx.createGain();
    outGain.gain.value = 0.88;

    inputNode.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(warmth);
    warmth.connect(shaper);
    shaper.connect(outGain);
    outGain.connect(destination);

    shaper.connect(slapDelay);
    slapDelay.connect(slapGain);
    slapGain.connect(destination);

    createdNodes.push(highpass, lowpass, warmth, shaper, slapDelay, slapGain, outGain);
  } else {
    inputNode.connect(destination);
  }

  return createdNodes;
}
