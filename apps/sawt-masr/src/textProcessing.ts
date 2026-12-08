import { PERSONAS, TONES, DIALECTS, SPEEDS } from './constants';
import type { Dialect, DialectRegion, Persona, SpeedLimit, Tone } from './types';

export const AUDIO_GENERATION_TEMPERATURE = 0.58;

/**
 * Smart Arabic & Multilingual Search Normalization for Instant Dialect & Speaker Name Matching
 */
export function normalizeArabicSearch(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '') // Strip tashkeel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

/**
 * Builds a dialect-aware system instruction without forcing Cairo Egyptian phonology when Fusha, Saidi, Gulf, Levant, Maghreb, or global languages are selected.
 */
export function buildDialectSystemInstruction(
  dialectId?: Dialect | string,
  regionId?: DialectRegion | string,
  structuredStyleSummary?: string
): string {
  const dialectObj = DIALECTS.find(d => d.id === dialectId);
  const resolvedRegion = regionId || dialectObj?.region || 'egypt';

  let phonologyDirective = '';
  if (resolvedRegion === 'fusha' || dialectId === 'fusha' || dialectId === 'fusha_news') {
    phonologyDirective =
      'Modern Standard Arabic (Fusha) Phonology: Use 100% authentic, eloquent Modern Standard Arabic (الفصحى السليمة) articulation with accurate letters (ق، ث، ذ، ظ، ض) and grammatical case vowels inside clauses, while settling on a clean quiescent Sukoon at every pause and sentence end. Never slip into colloquial street slang.';
  } else if (dialectId === 'saidi') {
    phonologyDirective =
      'Upper Egyptian (Saidi) Phonology: Use authentic Upper Egyptian (صعيدي مصري) pronunciation, cadence, and resonant stress patterns.';
  } else if (dialectId === 'fallahi') {
    phonologyDirective =
      'Egyptian Delta Rural (Fallahi) Phonology: Use warm, authentic Egyptian rural Delta (فلاحي مصري) pronunciation and cadence.';
  } else if (dialectId === 'alexandrian' || dialectId === 'canal') {
    phonologyDirective =
      `Egyptian Coastal Phonology (${dialectObj?.name || dialectId}): Use authentic coastal Egyptian pronunciation and rhythm.`;
  } else if (resolvedRegion === 'gulf') {
    phonologyDirective =
      `Gulf / Iraqi / Yemeni Phonology (${dialectObj?.name || 'لهجة خليجية'}): Use 100% authentic native pronunciation, rhythm, and consonant articulation for ${dialectObj?.name || 'the selected Gulf dialect'}—never slip into Egyptian or stiff news-anchor Fusha.`;
  } else if (resolvedRegion === 'levant') {
    phonologyDirective =
      `Levantine Arabic Phonology (${dialectObj?.name || 'لهجة شامية'}): Use 100% authentic Levantine cadence, soft vowel inflection, and native pronunciation for ${dialectObj?.name || 'the selected Levantine dialect'}.`;
  } else if (resolvedRegion === 'maghreb') {
    phonologyDirective =
      `North African / Sudanese Phonology (${dialectObj?.name || 'لهجة مغاربية/سودانية'}): Use 100% authentic native pronunciation and rhythm for ${dialectObj?.name || 'the selected dialect'}.`;
  } else if (resolvedRegion === 'modern_arabic') {
    phonologyDirective =
      `Contemporary Pan-Arabic Phonology (${dialectObj?.name || 'عربية معاصرة'}): Use smooth, natural contemporary Arabic delivery suitable for podcasts and modern media.`;
  } else if (resolvedRegion === 'global_languages') {
    phonologyDirective =
      `Native Global Language Phonology (${dialectObj?.name || dialectId}): Speak with 100% native pronunciation, natural prosody, and authentic accent in ${dialectObj?.name || 'the target language'}.`;
  } else {
    phonologyDirective =
      `Egyptian Arabic Phonology (${dialectObj?.name || 'مصري قاهري'}): Use 100% authentic Egyptian Arabic phonology with natural word linkage, soft hamzas, and real conversational stress patterns—never slip into stiff Modern Standard Arabic (Fusha) unless explicitly written.`;
  }

  const styleBlock = structuredStyleSummary
    ? `\nRequired Performance & Vocal Profile: ${structuredStyleSummary}`
    : '';

  return `Role & Acoustic Identity: Act as a seasoned human voice actor recording into a close-proximity condenser microphone in an acoustically treated studio. Never sound like an AI or robotic TTS engine.${styleBlock}
Seamless Connected Fluency (انسيابية متصلة وطلاقة كاملة بدون تقطيع أو تأتأة): Speak every phrase with smooth, continuous, unbroken vocal flow and crisp, confident articulation from start to finish. NEVER stutter, repeat syllables, insert random mid-sentence hesitations, or break apart connected words inside a phrase.
Arabic Pausal Sukoon & Natural Punctuation (الوقف بالسكون عند نهاية الجمل وعلامات الترقيم فقط): Only pause where punctuation marks explicitly appear—a light natural breath at commas (،), a thoughtful beat at ellipses (...), an emotional pivot at em-dashes (—), and a clean full stop with falling intonation at periods (.), question marks (؟), and exclamation marks (!). Whenever stopping at a sentence end or pause mark, settle the final letter cleanly on a natural quiescent Sukoon (حرف ساكن عند الوقف) without pronouncing a trailing short vowel, and pronounce final Taa Marbuta (ة) at a pause as a soft quiescent Haa (هْ).
Natural Breathing Sounds at Long Pauses (تأثيرات التنفس الطبيعي عند الوقفات الطويلة ...): Whenever encountering an ellipsis (...) or long pause, naturally incorporate a subtle, organic human breath (نفس بشري خفيف أو شهيق لطيف) or soft expressive sigh (تنهيدة خفيفة طبيعية) before resuming speech, enhancing human warmth and eliminating any robotic cadence.
${phonologyDirective}
Director-Cue Parsing & Pause Support: Treat any acting/tone directions strictly as vocal performance instructions—and NEVER speak stage directions aloud.
Execution Rule: Deliver ONLY the spoken performance of the script from the first breath, without any introductory chatter.`;
}

// Default export for backward compatibility
export const AUDIO_SYSTEM_INSTRUCTION = buildDialectSystemInstruction('cairo', 'egypt');

/**
 * Converts a timestamp string like "00:05", "01:12.5", or "00:01:20,400" into seconds.
 */
export function parseSingleTimestampToSeconds(tsRaw: string): number | undefined {
  const clean = tsRaw.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.some(isNaN)) return undefined;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return undefined;
}

export function formatSecondsToTimestamp(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export interface SplitDialogueColonOptions {
  mode?: 'single' | 'dialogue';
  knownSpeakerNames?: string[];
  knownSpeakers?: string[];
  forceDialogueSplit?: boolean;
}

const DEFAULT_KNOWN_SPEAKER_TOKENS = new Set(
  [
    ...PERSONAS.map(p => normalizeArabicSearch(p.name.split('(')[0].trim())),
    ...PERSONAS.map(p => normalizeArabicSearch(p.id)),
    'اسر', 'آسر', 'ساره', 'سارة', 'طارق', 'خديجه', 'خديجة', 'عمر', 'مريم',
    'الجد محمود', 'محمود', 'د سامح', 'دكتور سامح', 'سامح', 'ليلي', 'ليلى',
    'جون', 'john', 'احمد', 'أحمد', 'محمد', 'كريم', 'نور', 'ياسمين', 'مها',
    'ريم', 'الراوي', 'راوي', 'راويه', 'المذيع', 'مذيع', 'مذيعه', 'المعلم',
    'معلم', 'شبح', 'شيطان', 'مجرم', 'روبوت',
  ].map(s => normalizeArabicSearch(s))
);

/**
 * Checks whether a candidate speaker prefix matches a known persona, cast character, cloned voice, or explicit character label.
 */
export function isKnownDialogueSpeakerPrefix(
  candidateSpeaker: string,
  extraKnownNames: string[] = []
): boolean {
  const norm = normalizeArabicSearch(candidateSpeaker);
  if (!norm) return false;
  if (DEFAULT_KNOWN_SPEAKER_TOKENS.has(norm)) return true;
  if (/^(?:شخصي[هة]|متحدث|المتحدث|صوت|دور|speaker|character)\s*\d*$/i.test(norm)) {
    return true;
  }
  for (const name of extraKnownNames) {
    const n = normalizeArabicSearch(name);
    if (n && (n === norm || n.includes(norm) || norm.includes(n))) {
      return true;
    }
  }
  return false;
}

/**
 * Splits a dialogue line at the speaker/metadata colon (':') while protecting:
 * - Single-voice prose before ':' (e.g. "الحقيقة هي: أنا كنت موجود.")
 * - URLs (https://..., http://...)
 * - Timestamps (00:05, 12:30:00)
 *
 * In 'single' mode: NEVER strips text before ':'.
 * In 'dialogue' mode: Only strips the prefix before ':' if it matches a known character/persona/cloned voice
 * OR if `forceDialogueSplit` is explicitly true (while still protecting URLs and prose sentences > 4 words).
 */
export function splitDialogueColonLine(
  rawLine: string,
  options: SplitDialogueColonOptions = {}
): {
  hasColonPrefix: boolean;
  hasColon: boolean;
  speakerName?: string;
  timestampLabel?: string;
  startTimeSec?: number;
  endTimeSec?: number;
  spokenBody: string;
  spokenText: string;
} {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return { hasColonPrefix: false, hasColon: false, spokenBody: '', spokenText: '' };
  }

  // In single-voice mode, never delete anything before ':'
  if (options.mode === 'single') {
    return { hasColonPrefix: false, hasColon: false, spokenBody: trimmed, spokenText: trimmed };
  }

  // Temporarily mask colons inside URLs (http://, https://, ftp://) and numeric timestamps (00:05, 01:02:03)
  const masked = trimmed
    .replace(/\b([a-zA-Z][a-zA-Z0-9+.-]*):\/\//g, (_m, proto) => `${proto}\uE000//`)
    .replace(/(\d{1,2}):(\d{2})(?::(\d{2}))?/g, (_m, p1, p2, p3) =>
      p3 !== undefined ? `${p1}\uE000${p2}\uE000${p3}` : `${p1}\uE000${p2}`
    );

  const colonIdx = masked.search(/[:：]/);
  if (colonIdx <= 0 || colonIdx > 65) {
    return { hasColonPrefix: false, hasColon: false, spokenBody: trimmed, spokenText: trimmed };
  }

  const rawPrefix = trimmed.slice(0, colonIdx).trim();
  const afterColon = trimmed.slice(colonIdx + 1).trim();
  if (!afterColon) {
    return { hasColonPrefix: false, hasColon: false, spokenBody: trimmed, spokenText: trimmed };
  }

  // Never treat a prefix containing a URL or sentence punctuation as a speaker name
  if (/https?:\/\/|www\.|[.!?؟،؛]/i.test(rawPrefix)) {
    return { hasColonPrefix: false, hasColon: false, spokenBody: trimmed, spokenText: trimmed };
  }

  // Extract all timestamps from rawPrefix (e.g. "00:05", "[00:05 - 00:09]", "(01:12)")
  const timeMatches = Array.from(rawPrefix.matchAll(/\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?/g)).map(m => m[0]);
  let startTimeSec: number | undefined;
  let endTimeSec: number | undefined;
  let timestampLabel: string | undefined;

  if (timeMatches.length >= 2) {
    startTimeSec = parseSingleTimestampToSeconds(timeMatches[0]);
    endTimeSec = parseSingleTimestampToSeconds(timeMatches[1]);
    timestampLabel = `${timeMatches[0].split(/[.,]/)[0]} - ${timeMatches[1].split(/[.,]/)[0]}`;
  } else if (timeMatches.length === 1) {
    startTimeSec = parseSingleTimestampToSeconds(timeMatches[0]);
    timestampLabel = timeMatches[0].split(/[.,]/)[0];
  } else {
    const secMatch = rawPrefix.match(/(?:^|[\s([{-])(\d{1,3}(?:\.\d+)?)\s*(?:s|sec|ث|ثانية|ثواني)(?:$|[\s)\]}])/i);
    if (secMatch) {
      startTimeSec = parseFloat(secMatch[1]);
      timestampLabel = formatSecondsToTimestamp(startTimeSec);
    }
  }

  // Remove timestamps, brackets, numbering, and connectors from rawPrefix to get the candidate character name
  const cleanedSpeaker = rawPrefix
    .replace(/\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?/g, ' ')
    .replace(/(?:^|[\s([{-])\d{1,3}(?:\.\d+)?\s*(?:s|sec|ث|ثانية|ثواني)(?:$|[\s)\]}])/gi, ' ')
    .replace(/-->/g, ' ')
    .replace(/^[\d#\-•*.)\s]+/, '')
    .replace(/[\[\]()—–\-|•/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const speakerWords = cleanedSpeaker ? cleanedSpeaker.split(/\s+/).length : 0;
  // Prose phrases like "الحقيقة هي" or "الخلاصة كانت" are not speaker names unless explicitly forced in dialogue parser
  const COMMON_PROSE_COLON_PREFIXES = new Set(
    [
      'الحقيقه هي', 'الحقيقه', 'الخلاصه', 'الخلاصه هي', 'المثال', 'مثال',
      'النتيجه', 'النتيجه هي', 'السؤال', 'الاجابه', 'ملحوظه', 'ملاحظه',
      'تنبيه', 'هام', 'السبب', 'القاعده', 'العنوان', 'الرابط', 'الموقع',
      'الساعه', 'الوقت', 'التاريخ', 'اولاً', 'ثانياً', 'ثالثاً',
    ].map(s => normalizeArabicSearch(s))
  );

  const normSpeaker = normalizeArabicSearch(cleanedSpeaker);
  if (COMMON_PROSE_COLON_PREFIXES.has(normSpeaker)) {
    return { hasColonPrefix: false, hasColon: false, spokenBody: trimmed, spokenText: trimmed };
  }

  const resolvedKnownNames = options.knownSpeakerNames || options.knownSpeakers || [];
  const isKnown = isKnownDialogueSpeakerPrefix(cleanedSpeaker, resolvedKnownNames);
  const hasExplicitTimestampAndShortName = Boolean(timestampLabel) && speakerWords <= 3;
  const allowSplit =
    isKnown ||
    hasExplicitTimestampAndShortName ||
    (Boolean(options.forceDialogueSplit) && speakerWords >= 1 && speakerWords <= 3);

  if (!allowSplit) {
    return { hasColonPrefix: false, hasColon: false, spokenBody: trimmed, spokenText: trimmed };
  }

  return {
    hasColonPrefix: true,
    hasColon: true,
    speakerName: cleanedSpeaker || undefined,
    timestampLabel,
    startTimeSec,
    endTimeSec,
    spokenBody: afterColon,
    spokenText: afterColon,
  };
}

const COLLOQUIAL_TANWEEN_WORDS_CLIENT = new Set([
  'شكرا', 'طبعا', 'فعلا', 'جدا', 'دايما', 'ابدا', 'مثلا', 'اصلا',
  'تقريبا', 'غالبا', 'خصوصا', 'عموما', 'اولا', 'ثانيا', 'ثالثا',
  'فورا', 'حتما', 'احيانا', 'مؤقتا', 'نهائيا', 'حرفيا', 'حالا', 'ايضا',
]);

/**
 * Automatic Arabic Anti-Stutter Phonetic Cleaner
 */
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

/**
 * BPE-Safe Arabic Pausal Sukoon Engine ("العرب لا تقف على متحرك" - تسكين الحرف الأخير عند الوقف بدون تفتيت الكلمات)
 */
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

  // 1. Tanween Fath ending (ـاً / ـًا / ـًى / ـىً)
  const hasFathatanOnLast = trailingMarks.includes('\u064B');
  const hasFathatanBeforeAlif =
    (lastLetter === '\u0627' || lastLetter === '\u0649') && /\u064B$/.test(prefix);
  if ((lastLetter === '\u0627' || lastLetter === '\u0649') && (hasFathatanOnLast || hasFathatanBeforeAlif)) {
    const bareNorm = word
      .replace(/[\u064B-\u0652\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ا');
    if (COLLOQUIAL_TANWEEN_WORDS_CLIENT.has(bareNorm)) {
      return word;
    }
    return prefix.replace(/\u064B$/g, '') + lastLetter;
  }

  // 2. Final Taa Marbuta (ة)
  if (lastLetter === '\u0629') {
    return prefix + lastLetter;
  }

  // 3. Pure Madd letters (ا, آ, ى, ٱ)
  if (
    lastLetter === '\u0627' ||
    lastLetter === '\u0622' ||
    lastLetter === '\u0649' ||
    lastLetter === '\u0671'
  ) {
    return prefix + lastLetter;
  }

  // 4. Final Waw (و) or Yaa (ي)
  if (lastLetter === '\u0648' || lastLetter === '\u064A') {
    if (trailingMarks.includes('\u0651')) {
      return prefix + lastLetter + (hasInternalDiacritics || forceExplicitMark ? '\u0651\u0652' : '\u0651');
    }
    if (/\u064E$/.test(prefix)) {
      return prefix + lastLetter + (hasInternalDiacritics || forceExplicitMark ? '\u0652' : '');
    }
    return prefix + lastLetter;
  }

  // 5. All True Arabic Consonants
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
 * Normalizes punctuation spacing, protects URLs and numeric times (e.g. 10:30, https://example.com),
 * and applies BPE-safe Arabic Pausal Sukoon before every pause mark and sentence end.
 */
export function applyArabicPausalSukoon(input: string, forceExplicitMark = false): string {
  const isArabic = /[\u0600-\u06FF]/.test(input);

  // Protect URLs and clock times so punctuation normalization never breaks "https://..." or "10:30"
  const protectedTokens: string[] = [];
  const maskToken = (tok: string): string => {
    const idx = protectedTokens.length;
    protectedTokens.push(tok);
    return `__PROT_TOK_${idx}__`;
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
      (_full, arabicWord) => sukunateArabicPauseWord(arabicWord, forceExplicitMark)
    );
  }

  // Restore protected URLs and timestamps intact
  out = out.replace(/__PROT_TOK_(\d+)__/g, (_m, idxStr) => {
    const idx = Number(idxStr);
    return protectedTokens[idx] ?? _m;
  });

  return out;
}

export interface NaturalBreathingOptions {
  enabled?: boolean;
  intensity?: 'subtle' | 'expressive';
}

export interface NaturalBreathingResult {
  processedText: string;
  breathingPauseCount: number;
  breathingStyleCues: string[];
}

/**
 * محرك «تأثيرات التنفس الطبيعي» (Natural Breathing Sounds Engine)
 * - يحمي الروابط (URLs) والتوقيتات (00:05) بالكامل.
 * - يحوّل وسوم التنفس والتنهيد مثل (تنهيدة خفيفة) أو (نفس طبيعي) أو [breath] إلى وقفات تنفس طبيعية (...) مع استخراج توجيه الأداء الصوتي دون نطق الوسم ككلام.
 * - يضبط الوقفات الطويلة (... أو … أو ..) لتدرج عندها تنهيدات خفيفة وأنفاس طبيعية تعزز الطابع البشري وتمنع الشعور بالروبوتية.
 */
export function injectNaturalBreathingEffects(
  rawText: string,
  options: NaturalBreathingOptions = {}
): NaturalBreathingResult {
  const enabled = options.enabled !== false;
  if (!rawText || !rawText.trim()) {
    return { processedText: rawText || '', breathingPauseCount: 0, breathingStyleCues: [] };
  }

  // 1. Protect URLs and numeric timestamps so their dots/colons are never touched
  const protectedTokens: string[] = [];
  let working = rawText.replace(
    /(https?:\/\/[^\s]+|www\.[^\s]+|\b\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\b)/gi,
    (match) => {
      const idx = protectedTokens.push(match) - 1;
      return `__BREATH_PROT_${idx}__`;
    }
  );

  const breathingStyleCues: string[] = [];
  let explicitBreathTagCount = 0;

  // 2. Parse explicit natural breathing / soft sigh tags into long pauses (...) + non-spoken style directives
  const breathingTagPatterns: { pattern: RegExp; cue: string }[] = [
    {
      pattern: /\s*(?:\(\s*(?:تنهيد[ةه]\s*خفيف[ةه]|تنهيد[ةه]\s*لطيف[ةه]|زفير\s*هادئ)\s*\)|\[\s*(?:soft sigh|gentle sigh|sigh)\s*\])/gi,
      cue: 'مع تنهيدة بشرية خفيفة ولطيفة مسموعة عند الوقفة (...)',
    },
    {
      pattern: /\s*(?:\(\s*(?:نفس\s*طبيعي|نفس\s*عميق|نفس\s*هادئ|شهيق\s*خفيف|أخذ\s*نفس)\s*\)|\[\s*(?:natural breath|deep breath|breath|inhale)\s*\])/gi,
      cue: 'مع أخذ نفس بشري طبيعي مسموع وهادئ عند الوقفة (...)',
    },
  ];

  for (const item of breathingTagPatterns) {
    if (item.pattern.test(working)) {
      const matches = working.match(item.pattern);
      explicitBreathTagCount += matches ? matches.length : 1;
      if (enabled && !breathingStyleCues.includes(item.cue)) {
        breathingStyleCues.push(item.cue);
      }
      working = working.replace(item.pattern, ' ... ');
    }
  }

  // 3. Normalize 2+ consecutive dots (.., ..., ....) or unicode ellipsis (…) into clean "..." breathing pause points
  working = working
    .replace(/…+/g, '...')
    .replace(/\.{2,}/g, '...');

  // Count all long pause ellipses (...) in the protected text
  const ellipsisMatches = working.match(/\.\.\./g);
  const breathingPauseCount = (ellipsisMatches ? ellipsisMatches.length : 0) + explicitBreathTagCount;

  if (enabled) {
    // Ensure clean breath spacing around mid-sentence ellipses (...) so the TTS engine takes an organic pause
    working = working
      .replace(/[ \t]*\.\.\.[ \t]*/g, '... ')
      .replace(/\.\.\. (\r?\n)/g, '...$1');

    if (breathingPauseCount > 0) {
      const coreBreathCue =
        options.intensity === 'expressive'
          ? 'تأثيرات التنفس الطبيعي (Breathing Sounds): أدرج تنهيدات خفيفة معبرة وأنفاساً بشرية طبيعية مسموعة عند كل وقفة طويلة (...) لتعزيز الإحساس الدرامي الحي ومنع أي شعور بالروبوتية'
          : 'تأثيرات التنفس الطبيعي (Breathing Sounds): أدرج تنهيدات خفيفة لطيفة وأنفاساً بشرية طبيعية هادئة عند الوقفات الطويلة (...) لتعزيز الطابع البشري الدافئ ومنع الشعور بالروبوتية';
      if (!breathingStyleCues.includes(coreBreathCue)) {
        breathingStyleCues.unshift(coreBreathCue);
      }
    }
  }

  // 4. Restore protected URLs and timestamps intact
  working = working.replace(/__BREATH_PROT_(\d+)__/g, (_m, idxStr) => {
    const idx = Number(idxStr);
    return protectedTokens[idx] ?? _m;
  });

  return {
    processedText: working,
    breathingPauseCount: ellipsisMatches ? ellipsisMatches.length : 0,
    breathingStyleCues,
  };
}

/**
 * يدرج وقفات تنفس طبيعية (...) تلقائياً في النصوص الطويلة بين الجمل والعبارات الممتدة
 * مع الحفاظ الكامل على الروابط والتوقيتات والنص قبل النقطتين (:).
 */
export function autoInsertBreathingPausesInText(rawText: string): string {
  if (!rawText || !rawText.trim()) return rawText;

  const protectedTokens: string[] = [];
  let out = rawText.replace(
    /(https?:\/\/[^\s]+|www\.[^\s]+|\b\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\b)/gi,
    (match) => {
      const idx = protectedTokens.push(match) - 1;
      return `__AUTOBREATH_PROT_${idx}__`;
    }
  );

  // Normalize existing 2+ dots or … into "..."
  out = out.replace(/…+/g, '...').replace(/\.{2,}/g, '...');

  // Convert semicolons (؛) and long clauses separated by commas into natural breathing pauses (...)
  out = out.replace(/\s*؛\s*/g, '... ');

  // Process line by line: if a line has long clauses (> 5 words before a comma or period in a multi-sentence line), convert strategic pause points to "..."
  out = out
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      // Convert comma after a clause of at least 5 words into a natural breathing pause "... "
      let updated = trimmed.replace(
        /((?:\S+\s+){4,}\S+)\s*[،,]\s+(?=\S)/g,
        '$1... '
      );
      // If the line still has no "..." and has multiple sentences separated by a single period, turn the first mid-line period into "... "
      if (!updated.includes('...')) {
        updated = updated.replace(/((?:\S+\s+){3,}\S+)\.(?=\s+\S)/, '$1... ');
      }
      // If a single long sentence (> 7 words) still has no "...", insert "... " near the middle clause boundary
      if (!updated.includes('...')) {
        const words = updated.split(/\s+/);
        if (words.length >= 7) {
          const mid = Math.floor(words.length / 2);
          const firstHalf = words.slice(0, mid).join(' ').replace(/[،,.؛]?$/, '');
          const secondHalf = words.slice(mid).join(' ');
          updated = `${firstHalf}... ${secondHalf}`;
        }
      }
      return updated;
    })
    .join('\n');

  out = out.replace(/__AUTOBREATH_PROT_(\d+)__/g, (_m, idxStr) => {
    const idx = Number(idxStr);
    return protectedTokens[idx] ?? _m;
  });

  return applyArabicPausalSukoon(out, false);
}

export interface StructuredStyleOptions {
  dialectId?: Dialect;
  toneId?: Tone;
  personaId?: Persona;
  speedId?: SpeedLimit;
  voiceApproxDirective?: string;
  notes?: string;
  autoEmotion?: boolean;
  naturalBreathing?: boolean;
  breathingPauseCount?: number;
  extractedStageCues?: string[];
  // Prompt-string fields used by App.tsx and acceptance tests
  dialectPrompt?: string;
  dialectInstruction?: string;
  tonePrompt?: string;
  toneStyle?: string;
  speedPrompt?: string;
  speedRate?: number;
  personaPrompt?: string;
  personaStyle?: string;
  personaOrVoicePrompt?: string;
  customNotes?: string;
  customStylePrompt?: string;
  extraNotes?: string | (string | undefined | null)[];
  clonedVoiceStyle?: string;
  voiceCloneStyle?: string;
}

/**
 * Builds a structured, priority-ordered style directive that NEVER blind-truncates dialect, emotion, or speed
 * even when a long voice description or custom note is present.
 */
export function buildStructuredStyleDirective(opts: StructuredStyleOptions): string {
  const dialect = DIALECTS.find(d => d.id === opts.dialectId);
  const tone = TONES.find(t => t.id === opts.toneId);
  const persona = PERSONAS.find(p => p.id === opts.personaId);
  const speed = SPEEDS.find(s => s.id === opts.speedId);

  const resolvedDialectPrompt = opts.dialectPrompt || opts.dialectInstruction || dialect?.prompt;
  const resolvedTonePrompt = opts.tonePrompt || opts.toneStyle || tone?.prompt;
  const resolvedSpeedPrompt =
    opts.speedPrompt ||
    (typeof opts.speedRate === 'number' ? `Reading speed ${opts.speedRate}x` : undefined) ||
    speed?.prompt;
  const resolvedPersonaPrompt =
    opts.personaPrompt || opts.personaStyle || opts.personaOrVoicePrompt || persona?.prompt;
  const resolvedVoiceApprox = opts.voiceApproxDirective || opts.clonedVoiceStyle || opts.voiceCloneStyle;
  const extraNotesStr = Array.isArray(opts.extraNotes)
    ? opts.extraNotes.map(s => (s || '').trim()).filter(Boolean).join(' — ')
    : opts.extraNotes;
  const resolvedNotes = opts.notes || opts.customNotes || opts.customStylePrompt || extraNotesStr;

  // Core non-negotiable axes first (Dialect, Tone/Emotion, Speed) so they are ALWAYS preserved
  const coreAxes: string[] = [];
  if (resolvedDialectPrompt) coreAxes.push(`اللهجة: ${resolvedDialectPrompt}`);
  if (resolvedTonePrompt) coreAxes.push(`الانفعال والنبرة: ${resolvedTonePrompt}`);
  if (resolvedSpeedPrompt) coreAxes.push(`السرعة والإيقاع: ${resolvedSpeedPrompt}`);

  const secondaryAxes: string[] = [];
  if (resolvedVoiceApprox) {
    secondaryAxes.push(`تقريب الخامة الصوتية: ${resolvedVoiceApprox.trim().slice(0, 240)}`);
  }
  if (resolvedPersonaPrompt) {
    secondaryAxes.push(`الشخصية: ${resolvedPersonaPrompt}`);
  } else if (persona?.name) {
    secondaryAxes.push(`الشخصية: بأسلوب ${persona.name}`);
  }

  if (resolvedNotes && resolvedNotes.trim() && resolvedNotes.trim() !== resolvedVoiceApprox?.trim()) {
    secondaryAxes.push(`ملاحظات الأداء: ${resolvedNotes.trim().slice(0, 220)}`);
  }

  if (opts.extractedStageCues && opts.extractedStageCues.length > 0) {
    secondaryAxes.push(`توجيهات المشهد: ${opts.extractedStageCues.join('، ').slice(0, 240)}`);
  }

  if (opts.autoEmotion) {
    secondaryAxes.push('تكيف تلقائياً مع المشاعر الدرامية في سياق الجمل');
  }

  if (opts.naturalBreathing !== false && (opts.breathingPauseCount === undefined || opts.breathingPauseCount > 0)) {
    secondaryAxes.push(
      'تأثيرات التنفس الطبيعي: أدرج تنهيدات خفيفة لطيفة وأنفاساً بشرية طبيعية عند الوقفات الطويلة (...) لتعزيز الطابع البشري ومنع الشعور بالروبوتية'
    );
  }

  const fluencyRule =
    'بأداء تمثيلي بشري واقعي دافئ وواضح المخارج (الوضوح أهم من التأثير) بطلاقة وانسيابية متصلة كلمة بكلمة باللهجة المختارة بدون تقطيع، مع تسكين الحرف الأخير عند نهاية الجمل وعلامات الوقف فقط';

  return [...coreAxes, ...secondaryAxes, fluencyRule].filter(Boolean).join(' | ');
}

/**
 * Strips formal Fusha Tanween (ـٌ / ـٍ / ـً) in Egyptian & colloquial dialects
 * so words are pronounced naturally in dialect without formal grammatical case endings (إعراب).
 */
export function stripColloquialFormalTanween(input: string, dialectId?: Dialect | string): string {
  if (!input || dialectId === 'fusha' || dialectId === 'fusha_news') return input;
  // Remove all Tanween marks (Fathatan \u064B, Dammatan \u064C, Kasratan \u064D) in Egyptian and colloquial dialects
  return input.replace(/[\u064B\u064C\u064D]/g, '');
}

export interface PrepareTranscriptOptions {
  mode?: 'single' | 'dialogue';
  knownSpeakerNames?: string[];
  knownSpeakers?: string[];
  forceDialogueSplit?: boolean;
  naturalBreathing?: boolean;
  structuredStyle?: StructuredStyleOptions;
}

/**
 * Separates the pure spoken transcript from stage tags and style instructions.
 * - In 'single' mode (default): preserves all text before ':', URLs, and inline timestamps!
 * - In 'dialogue' mode: strips speaker name & timestamp before ':' only when matching known characters or when forceDialogueSplit is set.
 * - Applies Natural Breathing Sounds (تأثيرات التنفس الطبيعي) at long pauses (...) when naturalBreathing is enabled (default true).
 * - Never leaks acting instructions into spokenText.
 */
export function prepareSpokenTranscriptAndStyle(
  rawText: string,
  baseStyleParts: string | (string | undefined | null)[],
  options: PrepareTranscriptOptions = {}
): {
  spokenText: string;
  styleDirective: string;
  extractedStageCues: string[];
  breathingPauseCount: number;
  naturalBreathingActive: boolean;
} {
  const normalizedBaseStyleParts = Array.isArray(baseStyleParts) ? baseStyleParts : [baseStyleParts];
  const mode = options.mode || 'single';
  const naturalBreathingEnabled = options.naturalBreathing !== false;
  const extractedStageCues: string[] = [];

  // 1. Handle lines according to mode ('single' preserves text before ':', 'dialogue' strips recognized speaker prefixes)
  const linesProcessed = rawText
    .split(/\r?\n/)
    .map(line => {
      const trimmedLine = line.trim();
      if (!trimmedLine) return '';
      if (mode === 'dialogue') {
        const parsed = splitDialogueColonLine(trimmedLine, {
          mode: 'dialogue',
          knownSpeakerNames: options.knownSpeakerNames || options.knownSpeakers,
          forceDialogueSplit: options.forceDialogueSplit,
        });
        const body = (parsed.hasColonPrefix ? parsed.spokenBody : trimmedLine).trim();
        if (!body) return '';
        return /(?:\.{2,}|[.!?؟؛،…—–-])["»'’)\]}]*$/.test(body) ? body : `${body}.`;
      } else {
        // Single mode: keep everything before and after ':', including URLs and timestamps
        return /(?:\.{2,}|[.!?؟؛،…—–-])["»'’)\]}]*$/.test(trimmedLine) ? trimmedLine : `${trimmedLine}.`;
      }
    })
    .filter(Boolean)
    .join('\n');

  // 2. Director-Cue Parsing: Extract acting/tone directions inside square brackets [like this], while preserving numeric timestamps in single mode if written
  let cleaned = linesProcessed.replace(/\[([^\]]+)\]/g, (_match, tagContent) => {
    const trimmed = (tagContent || '').trim();
    if (!trimmed) return ' ';
    if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(trimmed)) {
      return mode === 'single' ? ` ${trimmed} ` : ' ';
    }
    if (/^(?:pause|short pause|long pause|وقفه|وقفة|وقفة قصيرة|وقفة طويلة|صمت|سكوت)$/i.test(trimmed)) {
      return '... ';
    }
    if (/^(?:breath|natural breath|deep breath|inhale|sigh|soft sigh|نفس|نفس طبيعي|تنهيدة خفيفة)$/i.test(trimmed)) {
      if (naturalBreathingEnabled) {
        extractedStageCues.push('مع نفس بشري طبيعي وتنهيدة خفيفة عند الوقفة الطويلة (...)');
      }
      return '... ';
    }
    const matchedTone = TONES.find(t => t.name === trimmed || t.name.includes(trimmed));
    extractedStageCues.push(matchedTone ? matchedTone.prompt : `بنبرة تمثيلية (${trimmed})`);
    return ' ';
  });

  // 3. Apply Natural Breathing Sounds Engine (تأثيرات التنفس الطبيعي عند الوقفات الطويلة ...)
  const breathingResult = injectNaturalBreathingEffects(cleaned, {
    enabled: naturalBreathingEnabled,
  });
  cleaned = breathingResult.processedText;
  for (const cue of breathingResult.breathingStyleCues) {
    if (!extractedStageCues.includes(cue)) {
      extractedStageCues.push(cue);
    }
  }

  // 4. Convert parenthetical vocal effect & pause tags into non-spoken style cues + punctuation pauses
  const effectMap: { pattern: RegExp; styleCue?: string; pauseReplacement: string }[] = [
    { pattern: /\s*\(\s*ضحك[ةه]\s*ساخر[ةه]\s*\)/g, styleCue: 'مع ضحكة ساخرة متهكمة في الأداء', pauseReplacement: '... ' },
    { pattern: /\s*\(\s*ضحك[ةه]?\s*\)/g, styleCue: 'مع ضحكة طبيعية في الأداء', pauseReplacement: '... ' },
    { pattern: /\s*\(\s*آه[ةه]\s*ألم\s*\)/g, styleCue: 'مع أنين وتوجع مسموع من شدة الألم', pauseReplacement: '... ' },
    { pattern: /\s*\(\s*شهق[ةه]?\s*\)/g, styleCue: 'مع شهقة مفاجأة تعبيرية في الأداء', pauseReplacement: '... ' },
    { pattern: /\s*\(\s*تنهيد[ةه]?\s*\)/g, styleCue: 'مع تنهيدة حارة مسموعة في الأداء', pauseReplacement: '... ' },
    { pattern: /\s*\(\s*بكاء\s*\)/g, styleCue: 'بصوت متهدج يغالبه البكاء والدموع', pauseReplacement: '... ' },
    { pattern: /\s*\(\s*صرخ[ةه]?\s*\)/g, styleCue: 'بانفعال صاخب وعالٍ', pauseReplacement: '! ' },
    { pattern: /\s*\(\s*لهاث\s*\)/g, styleCue: 'مع أنفاس لاهثة متعبة من الإرهاق', pauseReplacement: '... ' },
    { pattern: /\s*\(\s*همس\s*\)/g, styleCue: 'بصوت هامس خافت وسري', pauseReplacement: '، ' },
    { pattern: /\s*\(\s*(?:وقف[ةه]\s*طويل[ةه]|صمت\s*درامي|صمت|سكوت)\s*\)/g, pauseReplacement: '... ' },
    { pattern: /\s*\(\s*(?:وقف[ةه]\s*قصير[ةه]|وقف[ةه]|نفس|تنفس)\s*\)/g, pauseReplacement: '، ' },
  ];

  for (const eff of effectMap) {
    if (eff.pattern.test(cleaned)) {
      if (eff.styleCue) extractedStageCues.push(eff.styleCue);
      cleaned = cleaned.replace(eff.pattern, eff.pauseReplacement);
    }
  }

  // Re-count ellipses after all pause tag replacements
  const finalEllipsisMatches = cleaned.match(/\.\.\./g);
  const finalBreathingPauseCount = Math.max(
    breathingResult.breathingPauseCount,
    finalEllipsisMatches ? finalEllipsisMatches.length : 0
  );
  if (naturalBreathingEnabled && finalBreathingPauseCount > 0 && breathingResult.breathingStyleCues.length === 0) {
    extractedStageCues.push(
      'تأثيرات التنفس الطبيعي (Breathing Sounds): أدرج تنهيدات خفيفة لطيفة وأنفاساً بشرية طبيعية هادئة عند الوقفات الطويلة (...) لتعزيز الطابع البشري الدافئ ومنع الشعور بالروبوتية'
    );
  }

  // 5. Apply BPE-safe Arabic Pausal Sukoon while protecting URLs and timestamps
  cleaned = applyArabicPausalSukoon(cleaned, false);

  const spokenText =
    cleaned
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .trim() ||
    linesProcessed.trim() ||
    rawText.trim();

  let styleDirective: string;
  if (options.structuredStyle) {
    styleDirective = buildStructuredStyleDirective({
      ...options.structuredStyle,
      naturalBreathing: naturalBreathingEnabled,
      breathingPauseCount: finalBreathingPauseCount,
      extractedStageCues: [
        ...(options.structuredStyle.extractedStageCues || []),
        ...extractedStageCues,
      ],
    });
  } else {
    const directorCueAndPauseRule =
      'بأداء تمثيلي بشري واقعي دافئ بطلاقة وانسيابية متصلة تماماً بدون أي تقطيع أو تأتأة في وسط الجمل، مع تسكين الحرف الأخير بسلاسة عند نهاية الجمل وعلامات الوقف فقط';
    styleDirective = [...normalizedBaseStyleParts, ...extractedStageCues, directorCueAndPauseRule]
      .map(s => (s || '').trim())
      .filter(Boolean)
      .join(' | ');
  }

  return {
    spokenText,
    styleDirective,
    extractedStageCues,
    breathingPauseCount: finalBreathingPauseCount,
    naturalBreathingActive: naturalBreathingEnabled && finalBreathingPauseCount > 0,
  };
}

/**
 * Splits long scripts/paragraphs strictly at full sentence boundaries (≤ 95 words per chunk)
 */
export function splitLongTextIntoTTSChunks(rawText: string, maxWordsPerChunk = 95): string[] {
  const clean = rawText.replace(/[ \t]+/g, ' ').replace(/\n+/g, '\n').trim();
  if (!clean) return [];

  const totalWords = clean.split(/\s+/).length;
  if (totalWords <= maxWordsPerChunk && clean.length <= 580) {
    return [clean];
  }

  const sentenceSegments = clean
    .split(/(?<=[.!?؟])\s+|\n+/)
    .map(s => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let currentParts: string[] = [];
  let currentWordCount = 0;

  for (const seg of sentenceSegments) {
    const segWords = seg.split(/\s+/).filter(Boolean);
    if (currentWordCount + segWords.length <= maxWordsPerChunk) {
      currentParts.push(seg);
      currentWordCount += segWords.length;
    } else {
      if (currentParts.length > 0) {
        chunks.push(currentParts.join(' '));
        currentParts = [];
        currentWordCount = 0;
      }
      if (segWords.length <= maxWordsPerChunk) {
        currentParts.push(seg);
        currentWordCount = segWords.length;
      } else {
        const clauseParts = seg.split(/(?<=[،,؛;—–])\s+/).map(s => s.trim()).filter(Boolean);
        for (const cp of clauseParts) {
          const cpWords = cp.split(/\s+/).filter(Boolean);
          if (currentWordCount + cpWords.length <= maxWordsPerChunk) {
            currentParts.push(cp);
            currentWordCount += cpWords.length;
          } else {
            if (currentParts.length > 0) {
              chunks.push(currentParts.join(' '));
              currentParts = [];
              currentWordCount = 0;
            }
            for (let i = 0; i < cpWords.length; i += maxWordsPerChunk) {
              const slice = cpWords.slice(i, i + maxWordsPerChunk);
              if (slice.length === maxWordsPerChunk || i + maxWordsPerChunk < cpWords.length) {
                chunks.push(slice.join(' '));
              } else {
                currentParts.push(slice.join(' '));
                currentWordCount = slice.length;
              }
            }
          }
        }
      }
    }
  }

  if (currentParts.length > 0) {
    chunks.push(currentParts.join(' '));
  }

  return chunks.length > 0 ? chunks : [clean];
}
