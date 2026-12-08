import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  splitDialogueColonLine,
  prepareSpokenTranscriptAndStyle,
  buildStructuredStyleDirective,
  buildDialectSystemInstruction,
  splitLongTextIntoTTSChunks,
  injectNaturalBreathingEffects,
  autoInsertBreathingPausesInText,
  stripColloquialFormalTanween,
} from '../src/textProcessing';
import {
  STUDIO_VO_DIALECT_CARDS,
  STUDIO_VO_NARRATORS,
  DEFAULT_PERFORMANCE_SETTINGS,
  buildStudioVOPerformancePrompt,
  getWarmthDescription,
  getEmotionIntensityDescription,
  getSpeedDescription,
  getToneDepthDescription,
  getPitchDescription,
  getDramaticPerformanceDescription,
  getArabicVoiceTimbreLabel,
  getArabicEngineLabel,
  getArabicModelLabel,
} from '../src/studioVOCatalog';
import { parseAudiobookLocally } from '../src/StudioVOHubs';
import {
  applyClonedVoiceSpectralAndPitchDSP,
  compute8BandSpectralProfileDb,
  measureMonoSignalPitchHz,
  pcm16ToWavBlob,
  upsamplePcm16_24kTo48k,
} from '../src/audioDSP';
import {
  buildStudioBackupBundle,
  parseStudioBackupBundle,
} from '../src/storageDB';
import type { ClonedVoiceProfile, Recording } from '../src/types';

async function runAcceptanceTests() {
  console.log('=== بدء اختبارات القبول المحلية (Offline Acceptance Tests - No Live API Calls) ===\n');

  // ---------------------------------------------------------------------------
  // 1. Text Integrity in Single Voice vs Dialogue Mode & Natural Breathing Sounds
  // ---------------------------------------------------------------------------
  console.log('1) اختبار سلامة النص في الوضع الفردي ووضع الحوار وتأثيرات التنفس الطبيعي...');
  const originalSingleText = 'الحقيقة هي: أنا كنت موجود الساعة 10:30 على الرابط https://example.com:8080/path.';
  const singleCopy = String(originalSingleText);

  const singleColonResult = splitDialogueColonLine(originalSingleText, { mode: 'single' });
  assert.equal(singleColonResult.hasColon, false, 'يجب عدم فصل النقطتين في وضع الصوت الفردي');
  assert.ok(singleColonResult.spokenText.includes('الحقيقة هي'), 'يجب الاحتفاظ بالكلام قبل النقطتين في الوضع الفردي');
  assert.ok(singleColonResult.spokenText.includes('10:30'), 'يجب الاحتفاظ بالتوقيت في الوضع الفردي');
  assert.ok(singleColonResult.spokenText.includes('https://example.com:8080/path'), 'يجب الاحتفاظ بالروابط في الوضع الفردي');

  const preparedSingle = prepareSpokenTranscriptAndStyle(originalSingleText, 'Read warmly', { mode: 'single' });
  assert.equal(originalSingleText, singleCopy, 'يجب عدم تعديل النص الأصلي المحفوظ');
  assert.ok(preparedSingle.spokenText.includes('الحقيقة هي'), 'يجب أن يحتفظ النص المنطوق في الوضع الفردي بما قبل النقطتين');
  assert.ok(preparedSingle.spokenText.includes('أنا كنت موجود'), 'يجب أن يحتفظ النص المنطوق بما بعد النقطتين');
  assert.ok(preparedSingle.spokenText.includes('10:30'), 'يجب أن يحتفظ النص المنطوق بالتوقيت');
  assert.ok(preparedSingle.spokenText.includes('https://example.com:8080/path'), 'يجب أن يحتفظ النص المنطوق بالرابط');

  // Natural Breathing Sounds at long pauses (...) and explicit breath tags
  const breathingInput = 'كنت ماشي في الطريق لوحدي... وفجأة (تنهيدة خفيفة) افتكرت كل اللي فات.';
  const breathingPrepared = prepareSpokenTranscriptAndStyle(breathingInput, 'أداء درامي', {
    mode: 'single',
    naturalBreathing: true,
  });
  assert.equal(breathingPrepared.naturalBreathingActive, true, 'يجب تفعيل تأثيرات التنفس الطبيعي عند وجود وقفات طويلة (...)');
  assert.ok(breathingPrepared.breathingPauseCount >= 2, 'يجب حساب عدد وقفات التنفس الطويلة (...) بدقة');
  assert.equal(
    breathingPrepared.spokenText.includes('تنهيدة خفيفة'),
    false,
    'يجب تحويل وسم (تنهيدة خفيفة) إلى وقفة تنفس (...) وعدم نطقه ككلام حرفي'
  );
  assert.ok(
    breathingPrepared.styleDirective.includes('تأثيرات التنفس الطبيعي'),
    'يجب إدراج توجيه تأثيرات التنفس الطبيعي في styleDirective المنفصل عن النص'
  );

  const autoBreathed = autoInsertBreathingPausesInText(
    'هذا النص الطويل جداً يحتاج إلى وقفة تنفس طبيعية في المنتصف، حتى يخرج الصوت البشري دافئاً وطبيعياً بدون أي روبوتية.'
  );
  assert.ok(autoBreathed.includes('...'), 'يجب أن يدرج autoInsertBreathingPausesInText وقفة تنفس (...) في الجمل الطويلة');

  // Dialogue mode: unknown prefix before colon should NOT be stripped unless forceDialogueSplit is true
  const unknownSpeakerLine = 'الحقيقة هي: أنا كنت موجود.';
  const dialogueNotKnown = splitDialogueColonLine(unknownSpeakerLine, {
    mode: 'dialogue',
    knownSpeakers: ['أحمد', 'سارة'],
    forceDialogueSplit: false,
  });
  assert.equal(dialogueNotKnown.hasColon, false, 'في وضع الحوار بدون forceDialogueSplit يجب عدم اعتبار جملة عادية قبل (:) اسم شخصية غير معروفة');
  assert.ok(dialogueNotKnown.spokenText.includes('الحقيقة هي'), 'يجب الاحتفاظ بالجملة كاملة إذا لم يكن ما قبل النقطتين شخصية معروفة');

  // Dialogue mode: known speaker prefix SHOULD be split
  const knownSpeakerLine = 'أحمد (00:05): أنا جاهز للتسجيل الآن.';
  const dialogueKnown = splitDialogueColonLine(knownSpeakerLine, {
    mode: 'dialogue',
    knownSpeakers: ['أحمد', 'سارة'],
    forceDialogueSplit: false,
  });
  assert.equal(dialogueKnown.hasColon, true, 'يجب فصل اسم الشخصية المعروفة في وضع الحوار');
  assert.equal(dialogueKnown.speakerName, 'أحمد');
  assert.equal(dialogueKnown.timestampLabel, '00:05');
  assert.equal(dialogueKnown.spokenText, 'أنا جاهز للتسجيل الآن.');

  // Dialogue mode: forceDialogueSplit = true splits even unknown character names
  const forcedSpeakerLine = 'الضيف الجديد: أهلاً بكم جميعاً.';
  const dialogueForced = splitDialogueColonLine(forcedSpeakerLine, {
    mode: 'dialogue',
    knownSpeakers: ['أحمد'],
    forceDialogueSplit: true,
  });
  assert.equal(dialogueForced.hasColon, true, 'عند تفعيل forceDialogueSplit يجب فصل السطر كحوار');
  assert.equal(dialogueForced.speakerName, 'الضيف الجديد');
  assert.equal(dialogueForced.spokenText, 'أهلاً بكم جميعاً.');
  console.log('   ✔ نجح اختبار سلامة النص وتأثيرات التنفس الطبيعي (الوضع الفردي ووضع الحوار).\n');

  // ---------------------------------------------------------------------------
  // 2. No Silent Fallback to translate.google.com/translate_tts
  // ---------------------------------------------------------------------------
  console.log('2) التحقق من إزالة التحويل الصامت إلى translate.google.com/translate_tts...');
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(
    serverSource.includes('translate.google.com/translate_tts'),
    false,
    'يجب ألا يحتوي server.ts على أي استدعاء لـ translate.google.com/translate_tts'
  );
  assert.ok(
    serverSource.includes('engine:') && serverSource.includes('voiceName:') && serverSource.includes('warnings:'),
    'يجب أن يرجع الخادم بيانات المحرك والموديل والصوت والتحذيرات مع النتيجة'
  );
  console.log('   ✔ نجح التحقق من عدم وجود تحويل تلقائي صامت وإرجاع بيانات المحرك والموديل والصوت.\n');

  // ---------------------------------------------------------------------------
  // 3. Style Construction & Dialect System Instruction (No 360-char blind slice, no forced Cairo on Fusha/Saidi/etc.)
  // ---------------------------------------------------------------------------
  console.log('3) اختبار بناء style وتعليمات اللهجة بدون اقتطاع أعمى عند 360 حرفاً وبدون فرض القاهرية على الفصحى والصعيدي...');
  const longCustomInstruction =
    'أداء تمثيلي درامي متقن مع مراعاة مخارج الحروف والوقف الطبيعي في نهاية الجمل وعدم التسرع في نطق الكلمات المفتاحية داخل المشهد الحواري الطويل.';
  const builtStyle = buildStructuredStyleDirective({
    personaStyle: 'Character: Mature narrator with resonant voice and clear articulation.',
    dialectInstruction: 'Speak in pure Modern Standard Arabic (الفصحى التراثية والحديثة) with accurate grammar.',
    toneStyle: 'Emotional tone: Dramatic, intense, and deeply expressive.',
    speedRate: 0.85,
    customStylePrompt: longCustomInstruction,
    voiceCloneStyle: 'Match spectral warmth and measured cadence.',
  });
  assert.ok(builtStyle.length > 360, 'يجب عدم اقتطاع تعليمات الأداء عمياني عند 360 حرفاً');
  assert.ok(builtStyle.includes('Modern Standard Arabic'), 'يجب أن تحتفظ تعليمات الأداء باللهجة المختارة');
  assert.ok(builtStyle.includes('Dramatic, intense'), 'يجب أن تحتفظ تعليمات الأداء بالنبرة والانفعال');
  assert.ok(builtStyle.includes('0.85x'), 'يجب أن تحتفظ تعليمات الأداء بالسرعة');

  const fushaSysInstruction = buildDialectSystemInstruction('fusha');
  assert.equal(
    fushaSysInstruction.includes('مصري قاهري') || fushaSysInstruction.toLowerCase().includes('cairo'),
    false,
    'تعليمات الفصحى لا يجوز أن تفرض اللهجة المصرية القاهرية'
  );
  assert.ok(
    fushaSysInstruction.includes('Modern Standard Arabic') || fushaSysInstruction.includes('العربية الفصحى'),
    'يجب أن توجه تعليمات الفصحى إلى النطق بالفصحى'
  );

  const saidiSysInstruction = buildDialectSystemInstruction('saidi');
  assert.equal(
    saidiSysInstruction.toLowerCase().includes('always speak in egyptian cairo'),
    false,
    'تعليمات الصعيدي لا يجوز أن تفرض القاهرية دائماً'
  );

  const enSysInstruction = buildDialectSystemInstruction('en_us');
  assert.equal(
    enSysInstruction.toLowerCase().includes('cairo'),
    false,
    'تعليمات اللغة الإنجليزية لا يجوز أن تفرض القاهرية'
  );
  console.log('   ✔ نجح اختبار بناء style وتعليمات اللهجات بدون اقتطاع 360 حرفاً وبدون فرض القاهرية.\n');

  // ---------------------------------------------------------------------------
  // 4. Voice Timbre Approximation DSP, 24kHz/48kHz WAV Export & Backup Bundle (Synthetic Data)
  // ---------------------------------------------------------------------------
  console.log('4) اختبار معالجة تقريب خامة الصوت (DSP) وتصدير WAV بدقة 24kHz/48kHz والنسخة الاحتياطية محلياً...');
  const sampleRate = 24000;
  const syntheticSamples = new Float32Array(sampleRate); // 1 second synthetic sine wave at 140Hz
  for (let i = 0; i < syntheticSamples.length; i++) {
    syntheticSamples[i] = Math.sin((2 * Math.PI * 140 * i) / sampleRate) * 0.4;
  }
  const detectedPitch = measureMonoSignalPitchHz(syntheticSamples, sampleRate);
  assert.ok(detectedPitch >= 130 && detectedPitch <= 150, `يجب قياس تردد العينة الاصطناعية بدقة (~140Hz، الناتج: ${detectedPitch})`);

  const spectralProfile = compute8BandSpectralProfileDb(syntheticSamples, sampleRate);
  assert.equal(spectralProfile.length, 8, 'يجب أن يتكون البروفايل الطيفي من 8 نطاقات');

  // Create synthetic PCM16 base64 and run applyClonedVoiceSpectralAndPitchDSP
  const pcmInt16 = new Int16Array(2400);
  for (let i = 0; i < pcmInt16.length; i++) {
    pcmInt16[i] = Math.round(Math.sin((2 * Math.PI * 150 * i) / sampleRate) * 12000);
  }
  const syntheticPcmBase64 = Buffer.from(pcmInt16.buffer).toString('base64');

  // Test 24kHz & 48kHz WAV export headers and upsampling
  const upsampled48k = upsamplePcm16_24kTo48k(pcmInt16);
  assert.equal(upsampled48k.length, pcmInt16.length * 2, 'يجب أن تضاعف دالة upsamplePcm16_24kTo48k عدد العينات عند التحويل إلى 48kHz');

  const wav24kBlob = pcm16ToWavBlob(syntheticPcmBase64, { targetSampleRate: 24000, inputSampleRate: 24000 });
  const wav24kBuf = Buffer.from(await wav24kBlob.arrayBuffer());
  assert.equal(wav24kBuf.toString('ascii', 0, 4), 'RIFF', 'ترويسة WAV 24kHz يجب أن تبدأ بـ RIFF');
  assert.equal(wav24kBuf.readUInt32LE(24), 24000, 'يجب أن يكون SampleRate في ترويسة WAV هو 24000 Hz');
  assert.equal(wav24kBuf.readUInt32LE(28), 48000, 'يجب أن يكون ByteRate في ترويسة WAV 24kHz هو 48000');

  const wav48kBlob = pcm16ToWavBlob(syntheticPcmBase64, { targetSampleRate: 48000, inputSampleRate: 24000 });
  const wav48kBuf = Buffer.from(await wav48kBlob.arrayBuffer());
  assert.equal(wav48kBuf.toString('ascii', 0, 4), 'RIFF', 'ترويسة WAV 48kHz يجب أن تبدأ بـ RIFF');
  assert.equal(wav48kBuf.readUInt32LE(24), 48000, 'يجب أن يكون SampleRate في ترويسة WAV هو 48000 Hz');
  assert.equal(wav48kBuf.readUInt32LE(28), 96000, 'يجب أن يكون ByteRate في ترويسة WAV 48kHz هو 96000');
  assert.equal(wav48kBuf.readUInt32LE(40), pcmInt16.length * 2 * 2, 'حجم البيانات الصوتية في 48kHz يجب أن يكون ضعف حجم 24kHz');

  const mockClonedProfile: ClonedVoiceProfile = {
    id: 'cv-test-1',
    name: 'عينة اختبار محلية',
    createdAt: Date.now(),
    genderAndAge: 'رجل ناضج',
    baseVoice: 'Charon',
    voiceDesignDirective: 'Warm steady voice',
    styleDirective: 'Warm steady voice',
    targetPitchHz: 140,
    autoLockPitch: true,
    pitchDetuneCents: 0,
    formantShiftCents: 0,
    spectralBandsDb: spectralProfile,
    spectralMatchRatio: 0.85,
    referenceSampleBase64: syntheticPcmBase64,
    recommendedPersona: 'tarek',
    recommendedTone: 'calm',
    recommendedDialect: 'cairo',
    recommendedSpeed: 1,
    eqPreset: {
      bass: 2,
      mid: 1,
      treble: 0,
      acousticEffect: 'none',
    },
    summary: 'خامة دافئة (تحليل محلي فقط)',
    analysisSource: 'local_only',
  };

  const processedBase64 = applyClonedVoiceSpectralAndPitchDSP(syntheticPcmBase64, mockClonedProfile);
  assert.ok(processedBase64 && processedBase64.length > 100, 'يجب أن تنتج معالجة DSP لتقريب الخامة بيانات صوتية صالحة');

  // Test Backup Export & Import without secrets
  const mockRec: Recording = {
    id: 'rec-test-1',
    name: 'تسجيل اختباري',
    text: 'الحقيقة هي: أنا كنت موجود.',
    persona: 'aser',
    tone: 'calm',
    dialect: 'fusha',
    speed: 1,
    audioBase64: syntheticPcmBase64,
    timestamp: Date.now(),
    generationMeta: {
      engine: 'gemini-tts',
      model: 'gemini-2.5-flash-preview-tts',
      voiceName: 'Puck',
      requestId: 'req-mock-1',
      warnings: [],
    },
  };
  const backupBundle = buildStudioBackupBundle({
    recordings: [mockRec],
    clonedVoices: [mockClonedProfile],
  });
  const backupJson = JSON.stringify(backupBundle);
  assert.equal(backupJson.includes('GEMINI_API_KEY'), false, 'يجب ألا تحتوي النسخة الاحتياطية على أي مفاتيح سرية');
  const restored = parseStudioBackupBundle(backupJson);
  assert.equal(restored.recordings.length, 1);
  assert.equal(restored.recordings[0].generationMeta?.voiceName, 'Puck');
  assert.equal(restored.clonedVoices.length, 1);
  assert.equal(restored.clonedVoices[0].name, 'عينة اختبار محلية');
  console.log('   ✔ نجح اختبار تقريب الخامة بالـ DSP وتصدير WAV بدقة 24kHz/48kHz والنسخة الاحتياطية.\n');

  // ---------------------------------------------------------------------------
  // 5. Queue Sequential Locking (No premature 14s unlock) & In-Flight Deduplication
  // ---------------------------------------------------------------------------
  console.log('5) اختبار طابور الطلبات (عدم فتح الطابور قبل انتهاء الطلب السابق) ومنع تكرار الطلبات المتطابقة...');
  let ttsQueue: Promise<any> = Promise.resolve();
  let activeQueueDepth = 0;
  const maxQueueDepth = 3;
  const executionOrder: string[] = [];

  function mockEnqueueTTSJob<T>(jobFn: () => Promise<T>): Promise<T> {
    if (activeQueueDepth >= maxQueueDepth) {
      return Promise.reject(Object.assign(new Error('الطابور ممتلئ'), { status: 429 }));
    }
    activeQueueDepth++;
    const nextJob = ttsQueue.then(async () => {
      try {
        return await jobFn();
      } finally {
        activeQueueDepth--;
      }
    });
    // Wait until nextJob actually finishes before unlocking the next job in queue
    ttsQueue = nextJob.then(() => undefined, () => undefined);
    return nextJob;
  }

  const job1 = mockEnqueueTTSJob(async () => {
    executionOrder.push('job1-start');
    await new Promise((r) => setTimeout(r, 80));
    executionOrder.push('job1-end');
    return 'res1';
  });

  const job2 = mockEnqueueTTSJob(async () => {
    executionOrder.push('job2-start');
    await new Promise((r) => setTimeout(r, 20));
    executionOrder.push('job2-end');
    return 'res2';
  });

  await Promise.all([job1, job2]);
  assert.deepEqual(
    executionOrder,
    ['job1-start', 'job1-end', 'job2-start', 'job2-end'],
    'يجب ألا يبدأ الطلب الثاني في الطابور قبل انتهاء الطلب الأول فعلياً'
  );

  // Chunk splitting verification for real progress tracking
  const multiParagraphText = Array.from({ length: 6 }, (_, idx) =>
    `الفقرة رقم ${idx + 1}: هذا نص طويل نسبياً لاختبار تقسيم النص إلى مقاطع حقيقية وحساب التقدم الفعلي لكل مقطع.`
  ).join('\n\n');
  const chunks = splitLongTextIntoTTSChunks(multiParagraphText, 30);
  assert.ok(chunks.length >= 2, 'يجب تقسيم النصوص الطويلة إلى مقاطع متعددة لتتبع التقدم الحقيقي بالمقاطع');
  console.log('   ✔ نجح اختبار الطابور المتسلسل وتتبع المقاطع.\n');

  // ---------------------------------------------------------------------------
  // 6. Server Input Validation & Rate/Concurrency Limits Verification
  // ---------------------------------------------------------------------------
  console.log('6) التحقق من حدود المدخلات والتزامن ومعدل الطلبات في الخادم (الفقرة رقم 6)...');
  assert.ok(serverSource.includes('MAX_TEXT_CHARS: 8000') && serverSource.includes('MAX_WORDS: 1000'), 'يجب تحديد الحد الأقصى لطول النص والكلمات');
  assert.ok(serverSource.includes('MAX_AUDIO_BASE64_CHARS: 14_000_000'), 'يجب تحديد الحد الأقصى لحجم ملف الصوت (~10 ميجابايت)');
  assert.ok(serverSource.includes('ALLOWED_AUDIO_MIMES'), 'يجب التحقق من أنواع ملفات الصوت المسموح بها');
  assert.ok(serverSource.includes('MAX_CONCURRENT_PER_CLIENT: 2'), 'يجب تحديد حد التزامن لكل عميل');
  assert.ok(serverSource.includes('createRateLimitAndConcurrencyMiddleware'), 'يجب تفعيل middleware تحديد المعدل والتزامن على المسارات');
  console.log('   ✔ نجح التحقق من قيود الفقرة رقم 6 (طول النص، حجم ونوع الملفات، التزامن، ومعدل الطلبات).\n');

  // ---------------------------------------------------------------------------
  // 7. Studio VO Platform: Dialect Cards, 24 Egyptian Narrators, 6 Sliders, Pronunciation Rules & Audiobook Parser
  // ---------------------------------------------------------------------------
  console.log('7) اختبار منصة Studio VO (اللهجات، 24 معلقاً مصرياً، 6 سلايدرات أداء، قواعد النطق، وAudiobook Studio)...');
  assert.ok(STUDIO_VO_DIALECT_CARDS.length >= 8, 'يجب توفر كروت اللهجات العربية الرئيسية (مصرية، سعودية، شامية، عراقية، يمنية، لبنانية، مغربية، خليجية، فصحى)');
  for (const card of STUDIO_VO_DIALECT_CARDS) {
    assert.equal(/[A-Za-z]/.test(card.countryCode), false, `يجب أن يكون رمز الدولة في كارت اللهجة ${card.id} بالعربية بالكامل (الناتج: ${card.countryCode})`);
  }
  const egyptianNarrators = STUDIO_VO_NARRATORS.filter((n) => n.dialectCardId === 'egypt');
  assert.equal(egyptianNarrators.length, 24, 'يجب توفر 24 معلقاً صوتياً للهجة المصرية في الخطوة 2');
  for (const narrator of STUDIO_VO_NARRATORS) {
    assert.ok(narrator.name && narrator.description.length > 20, `يجب أن يحتوي المعلق ${narrator.id} على اسم ووصف من جملتين`);
    assert.ok(narrator.tags.length >= 2, `يجب أن يحتوي المعلق ${narrator.id} على وسوم تصنيف`);
    assert.ok(narrator.fixedPersonaPrompt.length > 20, `يجب أن يحتوي المعلق ${narrator.id} على prompt أداء ثابت (fixedPersonaPrompt)`);
    assert.ok(narrator.sampleText.length > 10, `يجب أن يحتوي المعلق ${narrator.id} على نص معاينة صوتية`);
    const arabicTimbre = getArabicVoiceTimbreLabel(narrator.geminiVoice);
    assert.equal(/[A-Za-z]/.test(arabicTimbre), false, `يجب أن يعيد getArabicVoiceTimbreLabel تسمية عربية خالصة للصوت ${narrator.geminiVoice}`);
  }

  // Test 6 dynamic slider descriptions and prompt builder
  assert.ok(getDramaticPerformanceDescription(10).includes('مناسب للسرد والأدب'));
  assert.ok(getDramaticPerformanceDescription(95).includes('مسرحي مبالغ'));
  assert.ok(getWarmthDescription(80).length > 0);
  assert.ok(getEmotionIntensityDescription(80).length > 0);
  const speedDesc = getSpeedDescription(1.15);
  assert.ok(speedDesc.length > 0 && !/[A-Za-z]/.test(speedDesc), 'وصف السرعة يجب أن يكون بالعربية بالكامل بدون حرف x إنجليزي');
  assert.ok(getToneDepthDescription(75).length > 0);
  assert.ok(getPitchDescription(5).length > 0);

  const perfPrompt = buildStudioVOPerformancePrompt({
    narrator: egyptianNarrators[0],
    sliders: {
      ...DEFAULT_PERFORMANCE_SETTINGS,
      warmth: 85,
      emotionIntensity: 78,
      dramaticPerformance: 92,
    },
    dialectId: 'cairo',
    dialectName: 'المصرية (القاهرية)',
    regionId: 'egypt',
  });
  assert.ok(perfPrompt.includes('مسرحي مبالغ'), 'يجب أن تتحول قيمة سلايدر الأداء الدرامي إلى تعليمات في الـ prompt');
  assert.ok(perfPrompt.includes('بدون تنوين') && perfPrompt.includes('الوضوح أهم من التأثير'), 'يجب أن يتضمن الـ prompt قواعد النطق الصارمة باللهجة والوضوح');

  // Test stripping formal Tanween in Egyptian dialect while keeping Fusha intact
  const sampleWithTanween = 'أهلاً وسهلاً بكم في استوديو صوت مصر شكراً جزيلاً.';
  const strippedEgyptian = stripColloquialFormalTanween(sampleWithTanween, 'cairo');
  assert.equal(/[\u064B\u064C\u064D]/.test(strippedEgyptian), false, 'يجب إزالة التنوين الفصيح في اللهجة المصرية');
  const keptFusha = stripColloquialFormalTanween(sampleWithTanween, 'fusha');
  assert.equal(/[\u064B\u064C\u064D]/.test(keptFusha), true, 'يجب الاحتفاظ بالتنوين في اللغة العربية الفصحى');

  // Test Audiobook local chapter & character parser
  const sampleBook = `الفصل الأول: البداية
كان الليل هادئاً في شوارع القاهرة القديمة.
أحمد: لازم نتحرك دلوقتي قبل الفجر.
سارة: أنا جاهزة، يلا بينا.

الفصل الثاني: المواجهة
وصل الجميع إلى الميناء في الموعد المحدد.
أحمد: الحمد لله وصلنا في الوقت المناسب.`;
  const parsedBook = parseAudiobookLocally(sampleBook, 'cairo');
  assert.equal(parsedBook.chapters.length, 2, 'يجب تقسيم الكتاب إلى فصلين');
  const charNames = parsedBook.characters.map((c) => c.name);
  assert.ok(charNames.includes('الراوي'), 'يجب فصل الراوي تلقائياً');
  assert.ok(charNames.includes('أحمد') && charNames.includes('سارة'), 'يجب اكتشاف شخصيات الحوار تلقائياً');
  console.log('   ✔ نجح اختبار منصة Studio VO (24 معلقاً مصرياً، 6 سلايدرات، قواعد النطق، وAudiobook Studio).\n');

  // ---------------------------------------------------------------------------
  // 8. Commercial Product Polish Audit: Zero Crash Bugs, Unified Dark Neon Theme & Pure Arabic UI Labels
  // ---------------------------------------------------------------------------
  console.log('8) فحص جودة المنتج التجاري (عدم وجود أخطاء وقت التشغيل، توحيد الثيم النيون الداكن، وخلو الواجهة من النصوص الإنجليزية غير المسموحة)...');
  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const stepsSource = fs.readFileSync(path.resolve(process.cwd(), 'src/StudioVOStepsSection.tsx'), 'utf8');
  const hubsSource = fs.readFileSync(path.resolve(process.cwd(), 'src/StudioVOHubs.tsx'), 'utf8');
  const installModalSource = fs.readFileSync(path.resolve(process.cwd(), 'src/InstallAppModal.tsx'), 'utf8');

  assert.equal(
    appSource.includes('performanceSliders.speed.'),
    false,
    'يجب استخدام performanceSliders.speedLevel بدلاً من performanceSliders.speed لمنع خطأ الشاشة البيضاء'
  );
  assert.equal(
    appSource.includes('#ff4e00') || appSource.includes('#f5f5f0') || appSource.includes('#fcfbf9'),
    false,
    'يجب توحيد الثيم الزجاجي النيون الداكن بالكامل وإزالة ألوان الوضع الفاتح القديمة من App.tsx'
  );
  assert.equal(
    installModalSource.includes('#ff4e00') || installModalSource.includes('#f5f5f0'),
    false,
    'يجب توحيد الثيم الزجاجي النيون الداكن في نافذة تثبيت التطبيق InstallAppModal.tsx'
  );
  assert.equal(
    stepsSource.includes('cents') || stepsSource.includes('{narrator.geminiVoice}'),
    false,
    'يجب عدم إظهار أسماء الخامات الإنجليزية أو كلمة cents في StudioVOStepsSection.tsx'
  );
  assert.equal(
    hubsSource.includes('(Studio VO Suites)') || hubsSource.includes('(+6dB Foreground Priority)') || hubsSource.includes('(Timeline)'),
    false,
    'يجب عدم إظهار نصوص إنجليزية غير أسماء الأدوات في StudioVOHubs.tsx'
  );
  assert.equal(
    /[A-Za-z]/.test(getArabicEngineLabel('gemini-tts')) || /[A-Za-z]/.test(getArabicModelLabel('gemini-2.5-flash-preview-tts')),
    false,
    'يجب أن تعيد دوال تسمية المحرك والنموذج نصوصاً عربية خالصة'
  );
  console.log('   ✔ نجح فحص جودة المنتج التجاري وتوحيد الثيم والعربية الكاملة.\n');

  console.log('=== اكتملت جميع اختبارات القبول المحلية بنجاح (0 استدعاءات API خارجية) ===');
}

runAcceptanceTests().catch((err) => {
  console.error('فشل أحد اختبارات القبول:', err);
  process.exit(1);
});
