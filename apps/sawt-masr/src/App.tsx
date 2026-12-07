/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect, useMemo, ChangeEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Volume2, 
  VolumeX,
  Play, 
  Pause,
  RotateCcw,
  Loader2, 
  Settings2, 
  Users, 
  Mic,
  Mic2,
  Square,
  AlertCircle,
  Sparkles,
  Wind,
  Save,
  Download,
  Share2,
  Trash2,
  Edit2,
  History,
  Check,
  ChevronDown,
  X,
  FileAudio,
  Ghost,
  MapPin,
  Rabbit,
  Turtle,
  Gauge,
  FileText,
  Upload,
  Flame,
  Activity,
  Globe,
  Wand2,
  Info,
  Type,
  Copy,
  Plus,
  Film,
  BookOpen,
  Undo2,
  Smartphone,
  Search
} from 'lucide-react';
import { InstallAppModal } from './InstallAppModal';
import { OfflineIndicator } from './OfflineIndicator';

import {
  Persona,
  Tone,
  DialectRegion,
  Dialect,
  SpeedLimit,
  AcousticEffect,
  AudioReferenceMixMode,
  ExportSampleRate,
  TTSGenerationMeta,
  AudioReferenceAnalysis,
  ClonedVoiceProfile,
  Recording,
  DialogueLine,
  CharacterCastMapping,
  DialogueTimingMode,
  SampleScene,
} from './types';

import {
  PERSONAS,
  TONES,
  DIALECT_REGIONS,
  DIALECTS,
  SPEEDS,
  SOUND_EFFECTS,
  SAMPLE_SCENES,
  ACOUSTIC_EFFECTS,
} from './constants';

import {
  normalizeArabicSearch,
  parseSingleTimestampToSeconds,
  formatSecondsToTimestamp,
  splitDialogueColonLine,
  sukunateArabicPauseWord,
  applyArabicPausalSukoon,
  stripColloquialFormalTanween,
  injectNaturalBreathingEffects,
  autoInsertBreathingPausesInText,
  prepareSpokenTranscriptAndStyle,
  buildDialectSystemInstruction,
  splitLongTextIntoTTSChunks,
} from './textProcessing';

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
  type DialectCardId,
  type StudioVODialectCard,
  type StudioVONarrator,
  type StudioVOPerformanceSettings,
} from './studioVOCatalog';
import { StudioVOStepsSection } from './StudioVOStepsSection';
import { StudioVOHubs } from './StudioVOHubs';

import {
  playUISound,
  stripWavHeaderIfPresent,
  pcm16ToWavBlob,
  concatenateDialogueWithTimestamps,
  mixReferenceAudioWithTTSBase64,
  SPECTRAL_BAND_FREQS,
  compute8BandSpectralProfileDb,
  measureMonoSignalPitchHz,
  applyClonedVoiceSpectralAndPitchDSP,
  connectAcousticEffectStage,
} from './audioDSP';

import {
  getAllRecordingsFromDB,
  saveAllRecordingsToDB,
  getAllClonedVoicesFromDB,
  saveAllClonedVoicesToDB,
  deleteClonedVoiceFromDB,
  buildStudioBackupBundle,
  parseStudioBackupBundle,
} from './storageDB';

import {
  callServerTTS,
  getStudioClientId,
} from './ttsClient';

export type {
  Persona,
  Tone,
  DialectRegion,
  Dialect,
  SpeedLimit,
  AcousticEffect,
  AudioReferenceMixMode,
  TTSGenerationMeta,
  AudioReferenceAnalysis,
  ClonedVoiceProfile,
  Recording,
  DialogueLine,
  CharacterCastMapping,
  DialogueTimingMode,
  SampleScene,
};

export {
  PERSONAS,
  TONES,
  DIALECT_REGIONS,
  DIALECTS,
  SPEEDS,
  SOUND_EFFECTS,
  SAMPLE_SCENES,
  ACOUSTIC_EFFECTS,
  splitDialogueColonLine,
  prepareSpokenTranscriptAndStyle,
  buildDialectSystemInstruction,
};

function filterDialectsSmart(rawQuery: string, fallbackRegion: DialectRegion) {
  const normalizedQuery = normalizeArabicSearch(rawQuery);
  if (!normalizedQuery) {
    return DIALECTS.filter(d => d.region === fallbackRegion);
  }
  return DIALECTS.filter(d => {
    const regionObj = DIALECT_REGIONS.find(r => r.id === d.region);
    const searchableText = normalizeArabicSearch(
      `${d.name} ${d.country} ${d.subCategory} ${regionObj?.name || ''} ${regionObj?.shortName || ''} ${d.id}`
    );
    return searchableText.includes(normalizedQuery);
  });
}

export default function App() {
  // Navigation Mode
  const [activeTab, setActiveTab] = useState<'single' | 'dialogue' | 'scenes'>('single');

  // Single Voice States
  const [text, setText] = useState('');
  const [originalTextBackup, setOriginalTextBackup] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [selectedPersona, setSelectedPersona] = useState<Persona>('aser');
  const [personaCategory, setPersonaCategory] = useState<'named' | 'dramatic' | 'general' | 'cloned'>('named');
  const [selectedTone, setSelectedTone] = useState<Tone>('calm');
  const [selectedRegion, setSelectedRegion] = useState<DialectRegion>('egypt');
  const [selectedDialect, setSelectedDialect] = useState<Dialect>('cairo');
  const [selectedSpeed, setSelectedSpeed] = useState<SpeedLimit>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [chunkProgress, setChunkProgress] = useState<{ current: number; total: number } | null>(null);
  const [loadingStatusText, setLoadingStatusText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [showSpokenPreview, setShowSpokenPreview] = useState<boolean>(true);
  const [forceDialogueSplit, setForceDialogueSplit] = useState<boolean>(true);
  const [activeGenerationMeta, setActiveGenerationMeta] = useState<TTSGenerationMeta | null>(null);
  const activeSpeakAbortRef = useRef<AbortController | null>(null);

  // Voice Timbre Approximation Profiles (Stored in IndexedDB to support large reference samples safely)
  const normalizeClonedVoiceProfile = (v: any): ClonedVoiceProfile => ({
    ...v,
    targetPitchHz: typeof v.targetPitchHz === 'number' && v.targetPitchHz >= 75 ? v.targetPitchHz : 140,
    autoLockPitch: typeof v.autoLockPitch === 'boolean' ? v.autoLockPitch : true,
    pitchDetuneCents: typeof v.pitchDetuneCents === 'number' ? v.pitchDetuneCents : 0,
    formantShiftCents: typeof v.formantShiftCents === 'number' ? v.formantShiftCents : 0,
    spectralBandsDb: Array.isArray(v.spectralBandsDb) && v.spectralBandsDb.length === 8
      ? v.spectralBandsDb
      : [0, 0, 0, 0, 0, 0, 0, 0],
    spectralMatchRatio: typeof v.spectralMatchRatio === 'number' ? v.spectralMatchRatio : 0.85,
  });

  const [clonedVoices, setClonedVoices] = useState<ClonedVoiceProfile[]>(() => {
    try {
      const raw = localStorage.getItem('egyptian_tts_cloned_voices');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map(normalizeClonedVoiceProfile);
        }
      }
    } catch {}
    return [];
  });
  const [activeClonedVoiceId, setActiveClonedVoiceId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('egyptian_tts_active_cloned_voice_id') || null;
    } catch {
      return null;
    }
  });
  const [customCloneVoiceName, setCustomCloneVoiceName] = useState<string>('');
  const [editingClonedVoiceId, setEditingClonedVoiceId] = useState<string | null>(null);
  const [editingClonedVoiceName, setEditingClonedVoiceName] = useState<string>('');
  const [isRecordingCloneSample, setIsRecordingCloneSample] = useState<boolean>(false);
  const [uncalibratedClonedRawPcmBase64, setUncalibratedClonedRawPcmBase64] = useState<string | null>(null);
  const [isPlayingOrigRefA, setIsPlayingOrigRefA] = useState<boolean>(false);
  const [refAnalysisIsLocalFallback, setRefAnalysisIsLocalFallback] = useState<boolean>(false);
  const origRefAudioElementRef = useRef<HTMLAudioElement | null>(null);
  const cloneRecorderRef = useRef<MediaRecorder | null>(null);
  const cloneRecordedChunksRef = useRef<Blob[]>([]);

  const activeClonedVoice = clonedVoices.find(v => v.id === activeClonedVoiceId) || null;

  // Save cloned voices to IndexedDB (full with audio samples) and lightweight metadata to localStorage
  const persistClonedVoicesState = (updater: ClonedVoiceProfile[] | ((prev: ClonedVoiceProfile[]) => ClonedVoiceProfile[])) => {
    setClonedVoices(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveAllClonedVoicesToDB(next).catch((err) => {
        console.warn('IndexedDB save for clonedVoices failed:', err);
        setStorageWarning('تنبيه: تعذر حفظ عينة الصوت الكاملة في قاعدة بيانات المتصفح (IndexedDB). تم حفظ إعدادات الصوت الأساسية فقط.');
      });
      try {
        // Save compact metadata in localStorage without large referenceSampleBase64 to prevent QuotaExceededError
        const compactList = next.map(({ referenceSampleBase64, ...metaOnly }) => metaOnly);
        localStorage.setItem('egyptian_tts_cloned_voices', JSON.stringify(compactList));
      } catch (lsErr) {
        console.warn('localStorage compact metadata save warning:', lsErr);
      }
      return next;
    });
  };

  useEffect(() => {
    try {
      if (activeClonedVoiceId) {
        localStorage.setItem('egyptian_tts_active_cloned_voice_id', activeClonedVoiceId);
      } else {
        localStorage.removeItem('egyptian_tts_active_cloned_voice_id');
      }
    } catch {}
  }, [activeClonedVoiceId]);

  // AI Polish & Dialect Rewriter states
  const [isPolishing, setIsPolishing] = useState(false);
  const [polishingMode, setPolishingMode] = useState<'rewrite_dialect' | 'smart_tashkeel' | null>(null);
  const [polishMessage, setPolishMessage] = useState<string | null>(null);

  // Multi-Speaker Dialogue & Full Script / Character Casting States
  const [dialogueLines, setDialogueLines] = useState<DialogueLine[]>([
    {
      id: '1',
      persona: 'tarek',
      tone: 'scary',
      dialect: 'cairo',
      speakerName: 'طارق',
      timestampLabel: '00:00',
      startTimeSec: 0,
      text: 'أسر، انت متأكد إن البيت ده مهجور من سنين؟',
    },
    {
      id: '2',
      persona: 'aser',
      tone: 'fearful',
      dialect: 'cairo',
      speakerName: 'آسر',
      timestampLabel: '00:04',
      startTimeSec: 4,
      text: 'يا عم طارق بقولك الصوت طالع من الدور التاني.. تعالى نبص ونخرج علطول!',
    },
    {
      id: '3',
      persona: 'tarek',
      tone: 'scary',
      dialect: 'cairo',
      speakerName: 'طارق',
      timestampLabel: '00:09',
      startTimeSec: 9,
      text: 'استنى هنا! متمدش خطوة واحدة.. الباب اللي ورانا اتقفل لوحده!',
    },
  ]);
  const [dialogueInputMode, setDialogueInputMode] = useState<'full_script' | 'ai_idea'>('full_script');
  const [fullScriptText, setFullScriptText] = useState<string>(
    `طارق (00:00): أسر، انت متأكد إن البيت ده مهجور من سنين؟\nآسر (00:04): يا عم طارق بقولك الصوت طالع من الدور التاني.. تعالى نبص ونخرج علطول!\nطارق (00:09): استنى هنا! متمدش خطوة واحدة.. الباب اللي ورانا اتقفل لوحده!`
  );
  const [characterCastings, setCharacterCastings] = useState<CharacterCastMapping[]>([
    { characterName: 'طارق', persona: 'tarek', dialect: 'cairo', tone: 'scary' },
    { characterName: 'آسر', persona: 'aser', dialect: 'cairo', tone: 'fearful' },
  ]);
  const [newCastCharacterName, setNewCastCharacterName] = useState<string>('');
  const [newCastVoiceKey, setNewCastVoiceKey] = useState<string>('sara');
  const [scriptFileName, setScriptFileName] = useState<string | null>(null);
  const [isParsingScriptFile, setIsParsingScriptFile] = useState<boolean>(false);
  const [scriptParseFeedback, setScriptParseFeedback] = useState<string | null>(null);
  const [dialogueTimingMode, setDialogueTimingMode] = useState<DialogueTimingMode>('timeline_sync');
  const [sequentialPauseSec, setSequentialPauseSec] = useState<number>(0.4);
  const [isGeneratingDialogue, setIsGeneratingDialogue] = useState(false);
  const [dialogueProgressText, setDialogueProgressText] = useState<string>('');

  // AI Dialogue Scene Generator States
  const [dialogueTopic, setDialogueTopic] = useState<string>('');
  const [dialogueSceneLinesCount, setDialogueSceneLinesCount] = useState<number>(4);
  const [isGeneratingAIScene, setIsGeneratingAIScene] = useState<boolean>(false);

  // Live Microphone Speech-to-Text Dictation States
  const [isRecordingMic, setIsRecordingMic] = useState<boolean>(false);
  const [isTranscribingMic, setIsTranscribingMic] = useState<boolean>(false);
  const [activeMicTarget, setActiveMicTarget] = useState<'single' | string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const speechTranscriptRef = useRef<string>('');

  // Audio Player State (Unified player for both single and dialogue recordings)
  const [activeAudioBase64, setActiveAudioBase64] = useState<string | null>(null);
  const [activeAudioTitle, setActiveAudioTitle] = useState<string>('');
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // 3-Band Equalizer & Studio Acoustic Filter State
  const [showEqualizer, setShowEqualizer] = useState<boolean>(true);
  const [eqBass, setEqBass] = useState<number>(0);
  const [eqMid, setEqMid] = useState<number>(0);
  const [eqTreble, setEqTreble] = useState<number>(0);
  const [acousticEffect, setAcousticEffect] = useState<AcousticEffect>('none');
  const eqAudioCtxRef = useRef<AudioContext | null>(null);
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const midFilterRef = useRef<BiquadFilterNode | null>(null);
  const trebleFilterRef = useRef<BiquadFilterNode | null>(null);
  const acousticNodesRef = useRef<AudioNode[]>([]);

  // Saved Clips Library
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  
  // Custom dropdown states
  const [isToneOpen, setIsToneOpen] = useState(false);
  const [isDialectOpen, setIsDialectOpen] = useState(false);
  const [dialectSearchQuery, setDialectSearchQuery] = useState('');
  const [openDialogueDialectLineId, setOpenDialogueDialectLineId] = useState<string | null>(null);
  const [dialogueDialectSearchQuery, setDialogueDialectSearchQuery] = useState('');

  // Document states
  const [isParsingDoc, setIsParsingDoc] = useState(false);
  const [uploadedDocName, setUploadedDocName] = useState<string | null>(null);

  // Audio Reference Upload, AI Tone Analysis & TTS Mixing States
  const [refAudioName, setRefAudioName] = useState<string | null>(null);
  const [refAudioBase64, setRefAudioBase64] = useState<string | null>(null);
  const [refAudioMimeType, setRefAudioMimeType] = useState<string>('audio/mpeg');
  const [refAudioPreviewUrl, setRefAudioPreviewUrl] = useState<string | null>(null);
  const [refAudioBuffer, setRefAudioBuffer] = useState<AudioBuffer | null>(null);
  const [isAnalyzingRefAudio, setIsAnalyzingRefAudio] = useState<boolean>(false);
  const [refAudioAnalysis, setRefAudioAnalysis] = useState<AudioReferenceAnalysis | null>(null);
  const [refAnalysisAppliedMsg, setRefAnalysisAppliedMsg] = useState<string | null>(null);
  const [refMixMode, setRefMixMode] = useState<AudioReferenceMixMode>('background');
  const [refMixVolume, setRefMixVolume] = useState<number>(0.25);
  const [autoMixRefOnGenerate, setAutoMixRefOnGenerate] = useState<boolean>(false);
  const [isMixingRefAudio, setIsMixingRefAudio] = useState<boolean>(false);
  const [rawUnmixedTtsBase64, setRawUnmixedTtsBase64] = useState<string | null>(null);
  const [isCurrentAudioMixedWithRef, setIsCurrentAudioMixedWithRef] = useState<boolean>(false);

  // Auto Emotion & Word Limit Modal states
  const [autoEmotion, setAutoEmotion] = useState<boolean>(false);
  const [showWordLimitModal, setShowWordLimitModal] = useState<boolean>(false);
  const [showInstallModal, setShowInstallModal] = useState<boolean>(false);
  const [naturalBreathing, setNaturalBreathing] = useState<boolean>(true);
  const [exportSampleRate, setExportSampleRate] = useState<ExportSampleRate>(24000);

  // Studio VO 4-Step Workflow States (Step 1 Dialect Card, Step 2 Narrator, Step 3 Performance Sliders)
  const [selectedDialectCardId, setSelectedDialectCardId] = useState<DialectCardId>('egypt');
  const [selectedNarrator, setSelectedNarrator] = useState<StudioVONarrator>(() => STUDIO_VO_NARRATORS[0]);
  const [performanceSliders, setPerformanceSliders] = useState<StudioVOPerformanceSettings>(DEFAULT_PERFORMANCE_SETTINGS);
  const [previewingSampleId, setPreviewingSampleId] = useState<string | null>(null);

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const charCount = text.length;
  const MAX_WORDS = 1000;

  // Live preview of the cleaned spoken transcript & structured style in Single Voice mode (without altering user text)
  const singleVoiceSpokenPreview = useMemo(() => {
    if (!text.trim()) return null;
    const persona = PERSONAS.find(p => p.id === selectedPersona);
    const tone = TONES.find(t => t.id === selectedTone);
    const dialect = DIALECTS.find(d => d.id === selectedDialect);
    const speed = SPEEDS.find(s => s.id === selectedSpeed);

    const cleanedDialectText = stripColloquialFormalTanween(text, selectedDialect);
    const studioVoPerfPrompt = buildStudioVOPerformancePrompt({
      narrator: selectedNarrator,
      sliders: performanceSliders,
      dialectId: selectedDialect,
      dialectName: dialect?.name || 'مصري قاهري',
      regionId: dialect?.region || selectedRegion,
    });

    const styleParts = activeClonedVoice
      ? [
          activeClonedVoice.voiceDesignDirective,
          activeClonedVoice.styleDirective !== activeClonedVoice.voiceDesignDirective
            ? activeClonedVoice.styleDirective
            : undefined,
          studioVoPerfPrompt,
          dialect?.prompt,
          tone?.prompt,
          speed?.prompt,
          notes && notes !== activeClonedVoice.voiceDesignDirective ? notes : undefined,
          autoEmotion ? 'تكيف تلقائياً مع المشاعر الدرامية في سياق الجمل' : undefined,
        ]
      : [
          studioVoPerfPrompt,
          dialect?.prompt,
          tone?.prompt,
          selectedNarrator.fixedPersonaPrompt || persona?.prompt || (persona?.name ? `بأسلوب ${persona.name}` : undefined),
          speed?.prompt,
          notes ? notes : undefined,
          autoEmotion ? 'تكيف تلقائياً مع المشاعر الدرامية في سياق الجمل' : undefined,
        ];

    return prepareSpokenTranscriptAndStyle(cleanedDialectText, styleParts, {
      mode: 'single',
      naturalBreathing,
      structuredStyle: {
        dialectPrompt: dialect?.prompt,
        tonePrompt: tone?.prompt,
        speedPrompt: speed?.prompt,
        personaOrVoicePrompt: activeClonedVoice
          ? activeClonedVoice.voiceDesignDirective
          : `${selectedNarrator.fixedPersonaPrompt} | ${studioVoPerfPrompt}`,
        notes: notes || undefined,
        autoEmotion,
        naturalBreathing,
      },
    });
  }, [
    text,
    selectedPersona,
    selectedTone,
    selectedDialect,
    selectedRegion,
    selectedSpeed,
    selectedNarrator,
    performanceSliders,
    notes,
    autoEmotion,
    naturalBreathing,
    activeClonedVoice,
  ]);

  // Known speaker names for smart colon detection in Dialogue mode
  const knownSpeakerNames = useMemo(() => {
    const names = new Set<string>();
    characterCastings.forEach(c => {
      if (c.characterName.trim()) names.add(c.characterName.trim());
    });
    PERSONAS.forEach(p => {
      const shortName = p.name.split('(')[0].trim();
      if (shortName) names.add(shortName);
      names.add(p.id);
    });
    clonedVoices.forEach(cv => {
      if (cv.name.trim()) names.add(cv.name.trim());
    });
    dialogueLines.forEach(l => {
      if (l.speakerName?.trim()) names.add(l.speakerName.trim());
    });
    return Array.from(names);
  }, [characterCastings, clonedVoices, dialogueLines]);

  // Restore saved library, cloned voices & drafts on initial load (with automatic migration from localStorage to IndexedDB)
  useEffect(() => {
    let isMounted = true;
    const normalizeRecording = (r: any): Recording => ({
      ...r,
      dialect: r.dialect || 'cairo',
      speed: r.speed || 1,
      persona: r.persona === 'child' ? 'boy' : (r.persona === 'youth' ? 'young_man' : r.persona)
    });

    (async () => {
      // 1. Migrate & Load Recordings from IndexedDB + legacy localStorage
      let legacyItems: Recording[] = [];
      try {
        const savedLegacy = localStorage.getItem('egyptian_tts_recordings');
        if (savedLegacy) {
          const parsed = JSON.parse(savedLegacy);
          if (Array.isArray(parsed)) {
            legacyItems = parsed.map(normalizeRecording);
          }
        }
      } catch (e) {
        console.warn('Failed to parse legacy localStorage recordings', e);
      }

      try {
        const dbItems = await getAllRecordingsFromDB();
        const combinedMap = new Map<string, Recording>();
        for (const item of [...dbItems, ...legacyItems]) {
          if (item && item.id) {
            combinedMap.set(item.id, normalizeRecording(item));
          }
        }
        const merged = Array.from(combinedMap.values()).sort(
          (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
        );
        if (isMounted) {
          setRecordings(merged);
        }
        if (legacyItems.length > 0) {
          await saveAllRecordingsToDB(merged);
          try {
            localStorage.removeItem('egyptian_tts_recordings');
          } catch {}
        }
      } catch (dbErr) {
        console.warn('IndexedDB unavailable for recordings, falling back to in-memory/legacy:', dbErr);
        if (isMounted) {
          setStorageWarning('تنبيه: تخزين المتصفح الموسع (IndexedDB) غير متاح حالياً؛ قد لا يتم حفظ المقاطع الصوتية الكبيرة بعد إغلاق الصفحة.');
          if (legacyItems.length > 0) {
            setRecordings(legacyItems);
          }
        }
      }

      // 2. Migrate & Load Cloned Voices (with large referenceSampleBase64) from IndexedDB + localStorage
      let legacyVoices: ClonedVoiceProfile[] = [];
      try {
        const rawVoices = localStorage.getItem('egyptian_tts_cloned_voices');
        if (rawVoices) {
          const parsedVoices = JSON.parse(rawVoices);
          if (Array.isArray(parsedVoices)) {
            legacyVoices = parsedVoices.map(normalizeClonedVoiceProfile);
          }
        }
      } catch {}

      try {
        const dbVoices = await getAllClonedVoicesFromDB();
        const voiceMap = new Map<string, ClonedVoiceProfile>();
        // Merge legacy first, then overwrite with IndexedDB (or preserve referenceSampleBase64 from whichever has it)
        for (const v of [...legacyVoices, ...dbVoices]) {
          if (v && v.id) {
            const existing = voiceMap.get(v.id);
            const norm = normalizeClonedVoiceProfile({
              ...existing,
              ...v,
              referenceSampleBase64: v.referenceSampleBase64 || existing?.referenceSampleBase64,
            });
            voiceMap.set(v.id, norm);
          }
        }
        const mergedVoices = Array.from(voiceMap.values()).sort(
          (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
        );
        if (isMounted && mergedVoices.length > 0) {
          setClonedVoices(mergedVoices);
        }
        if (mergedVoices.length > 0) {
          await saveAllClonedVoicesToDB(mergedVoices);
          // Rewrite localStorage with compact metadata (stripping huge base64 audio from localStorage)
          try {
            const compactList = mergedVoices.map(({ referenceSampleBase64, ...metaOnly }) => metaOnly);
            localStorage.setItem('egyptian_tts_cloned_voices', JSON.stringify(compactList));
          } catch {}
        }
      } catch (voiceDbErr) {
        console.warn('IndexedDB unavailable for clonedVoices:', voiceDbErr);
      }
    })();

    try {
      const savedDraft = localStorage.getItem('egyptian_tts_draft_text');
      if (savedDraft && !text) {
        setText(savedDraft);
      }
    } catch {}

    return () => {
      isMounted = false;
    };
  }, []);

  // Save drafts safely
  useEffect(() => {
    if (text) {
      try {
        localStorage.setItem('egyptian_tts_draft_text', text);
      } catch {
        // If localStorage is full, notify user without crashing
      }
    }
  }, [text]);

  const saveRecordings = (updated: Recording[]) => {
    setRecordings(updated);
    saveAllRecordingsToDB(updated).catch((err) => {
      console.warn('IndexedDB save failed, attempting compact localStorage fallback:', err);
      setStorageWarning('تنبيه: تعذر حفظ التسجيلات في قاعدة بيانات المتصفح (IndexedDB). يُنصح بتصدير نسخة احتياطية JSON أو تنزيل ملف WAV.');
      try {
        localStorage.removeItem('egyptian_tts_recordings');
        localStorage.setItem('egyptian_tts_recordings', JSON.stringify(updated.slice(0, 2)));
      } catch (quotaErr) {
        console.warn('Storage quota exceeded completely:', quotaErr);
      }
    });
  };

  // Export & Import Studio Project Backup (JSON without secrets)
  const handleExportStudioBackup = () => {
    playUISound('click');
    try {
      const bundle = buildStudioBackupBundle({
        recordings,
        clonedVoices,
        draftText: text,
        fullScriptText,
      });
      const jsonStr = JSON.stringify(bundle, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      a.download = `sawt-masr-backup-${dateStr}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupFeedback(`تم تصدير النسخة الاحتياطية بنجاح (${recordings.length} تسجيلات، ${clonedVoices.length} ملفات تقريب خامة صوتية — بدون أي مفاتيح سرية).`);
      setTimeout(() => setBackupFeedback(null), 6000);
    } catch (err: any) {
      setError(`تعذر تصدير النسخة الاحتياطية: ${err?.message || err}`);
    }
  };

  const handleImportStudioBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    playUISound('click');
    setError(null);

    try {
      if (file.size > 40 * 1024 * 1024) {
        throw new Error('حجم ملف النسخة الاحتياطية كبير جداً (الحد الأقصى 40 ميجابايت).');
      }
      const rawJson = await file.text();
      const parsed = parseStudioBackupBundle(rawJson);

      if (parsed.recordings.length > 0) {
        const recMap = new Map<string, Recording>();
        for (const r of [...recordings, ...parsed.recordings]) {
          if (r && r.id) recMap.set(r.id, r);
        }
        const mergedRecs = Array.from(recMap.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        saveRecordings(mergedRecs);
      }

      if (parsed.clonedVoices.length > 0) {
        const voiceMap = new Map<string, ClonedVoiceProfile>();
        for (const v of [...clonedVoices, ...parsed.clonedVoices]) {
          if (v && v.id) voiceMap.set(v.id, normalizeClonedVoiceProfile(v));
        }
        const mergedVoices = Array.from(voiceMap.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        persistClonedVoicesState(mergedVoices);
      }

      if (parsed.draftText && !text.trim()) {
        setText(parsed.draftText);
      }
      if (parsed.fullScriptText && !fullScriptText.trim()) {
        setFullScriptText(parsed.fullScriptText);
      }

      playUISound('success');
      setBackupFeedback(`تم استيراد النسخة الاحتياطية بنجاح (${parsed.recordings.length} تسجيلات و${parsed.clonedVoices.length} أصوات مقتربة).`);
      setTimeout(() => setBackupFeedback(null), 6000);
    } catch (err: any) {
      setError(err?.message || 'فشل استيراد ملف النسخة الاحتياطية.');
    } finally {
      e.target.value = '';
    }
  };

  // Setup audio element listeners & Web Audio API 3-Band Equalizer + Studio Acoustic Effects when audioBlobUrl changes
  useEffect(() => {
    if (!audioBlobUrl) return;
    
    const audio = new Audio(audioBlobUrl);
    audio.crossOrigin = 'anonymous';
    audioRef.current = audio;
    audio.volume = volume;
    audio.muted = isMuted;
    audio.playbackRate = selectedSpeed;

    let sourceNode: MediaElementAudioSourceNode | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!eqAudioCtxRef.current || eqAudioCtxRef.current.state === 'closed') {
          eqAudioCtxRef.current = new AudioCtx();
        }
        const ctx = eqAudioCtxRef.current;

        const bassFilter = ctx.createBiquadFilter();
        bassFilter.type = 'lowshelf';
        bassFilter.frequency.value = 200;
        bassFilter.gain.value = eqBass;

        const midFilter = ctx.createBiquadFilter();
        midFilter.type = 'peaking';
        midFilter.frequency.value = 1000;
        midFilter.Q.value = 1.0;
        midFilter.gain.value = eqMid;

        const trebleFilter = ctx.createBiquadFilter();
        trebleFilter.type = 'highshelf';
        trebleFilter.frequency.value = 3500;
        trebleFilter.gain.value = eqTreble;

        sourceNode = ctx.createMediaElementSource(audio);
        sourceNode.connect(bassFilter);
        bassFilter.connect(midFilter);
        midFilter.connect(trebleFilter);

        acousticNodesRef.current = connectAcousticEffectStage(ctx, trebleFilter, ctx.destination, acousticEffect);

        bassFilterRef.current = bassFilter;
        midFilterRef.current = midFilter;
        trebleFilterRef.current = trebleFilter;
      }
    } catch (eqErr) {
      console.warn('Web Audio Equalizer initialization skipped:', eqErr);
    }

    audio.onloadedmetadata = () => {
      setDuration(audio.duration || 0);
      setCurrentTime(0);
      audio.playbackRate = activeTab === 'single' ? performanceSliders.speedLevel : selectedSpeed;
    };

    audio.ontimeupdate = () => {
      setCurrentTime(audio.currentTime || 0);
    };

    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.onplay = () => {
      if (eqAudioCtxRef.current && eqAudioCtxRef.current.state === 'suspended') {
        eqAudioCtxRef.current.resume().catch(() => {});
      }
      setIsPlaying(true);
    };
    audio.onpause = () => setIsPlaying(false);

    if (eqAudioCtxRef.current && eqAudioCtxRef.current.state === 'suspended') {
      eqAudioCtxRef.current.resume().catch(() => {});
    }

    audio.play().catch(e => {
      console.warn("Auto-play prevented by browser policy", e);
      setIsPlaying(false);
    });

    return () => {
      audio.pause();
      audio.src = '';
      try {
        sourceNode?.disconnect();
        bassFilterRef.current?.disconnect();
        midFilterRef.current?.disconnect();
        trebleFilterRef.current?.disconnect();
        acousticNodesRef.current.forEach(n => {
          try { n.disconnect(); } catch {}
        });
      } catch {
        // Ignore disconnect errors on cleanup
      }
    };
  }, [audioBlobUrl]);

  // Update Equalizer filter gains in real time when Bass, Mid, or Treble sliders move
  useEffect(() => {
    if (bassFilterRef.current) {
      bassFilterRef.current.gain.value = eqBass;
    }
    if (midFilterRef.current) {
      midFilterRef.current.gain.value = eqMid;
    }
    if (trebleFilterRef.current) {
      trebleFilterRef.current.gain.value = eqTreble;
    }
  }, [eqBass, eqMid, eqTreble]);

  // Update Studio Acoustic Effect (Dry / Hall Reverb / Phone Call / Vintage Radio) in real time
  useEffect(() => {
    const ctx = eqAudioCtxRef.current;
    const treble = trebleFilterRef.current;
    if (!ctx || !treble) return;
    try {
      acousticNodesRef.current.forEach(n => {
        try { n.disconnect(); } catch {}
      });
      acousticNodesRef.current = connectAcousticEffectStage(ctx, treble, ctx.destination, acousticEffect);
    } catch (err) {
      console.warn('Acoustic effect switch warning:', err);
    }
  }, [acousticEffect]);

  // Update real-time playback speed whenever selectedSpeed or performanceSliders.speedLevel changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = activeTab === 'single' ? performanceSliders.speedLevel : selectedSpeed;
    }
  }, [selectedSpeed, performanceSliders.speedLevel, activeTab]);

  const applyEqualizerPreset = (bass: number, mid: number, treble: number) => {
    playUISound('click');
    setEqBass(bass);
    setEqMid(mid);
    setEqTreble(treble);
  };

  // Load audio into master player (supports optional automatic mixing with uploaded Audio Reference & attaches generationMeta)
  const loadAudioToPlayer = (base64: string, title: string, isRawTtsOutput = true, generationMeta?: TTSGenerationMeta | null) => {
    if (isRawTtsOutput) {
      setRawUnmixedTtsBase64(base64);
      setIsCurrentAudioMixedWithRef(false);
    }
    if (generationMeta !== undefined) {
      setActiveGenerationMeta(generationMeta);
    }

    const finalizeLoad = (finalBase64: string, finalTitle: string, mixedFlag: boolean) => {
      setActiveAudioBase64(finalBase64);
      setActiveAudioTitle(finalTitle);
      setIsCurrentAudioMixedWithRef(mixedFlag);

      if (audioBlobUrl) {
        URL.revokeObjectURL(audioBlobUrl);
      }

      const blob = pcm16ToWavBlob(finalBase64);
      const newUrl = URL.createObjectURL(blob);
      setAudioBlobUrl(newUrl);
    };

    if (isRawTtsOutput && autoMixRefOnGenerate && refAudioBuffer) {
      setIsMixingRefAudio(true);
      mixReferenceAudioWithTTSBase64(base64, refAudioBuffer, refMixMode, refMixVolume)
        .then((mixedBase64) => {
          finalizeLoad(mixedBase64, `${title} (مدمج مع المرجع الصوتي)`, true);
        })
        .catch((err) => {
          console.warn('Auto reference mix failed, loading raw TTS:', err);
          finalizeLoad(base64, title, false);
        })
        .finally(() => {
          setIsMixingRefAudio(false);
        });
      return;
    }

    finalizeLoad(base64, title, !isRawTtsOutput);
  };

  const togglePlayPause = () => {
    if (!audioRef.current) return;
    playUISound('click');
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch(console.error);
    }
  };

  const handleSeek = (time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const toggleMute = () => {
    playUISound('click');
    if (audioRef.current) {
      audioRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs)) return '00:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleDocumentUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 12 * 1024 * 1024) {
      setError('حجم المستند كبير جداً. الحد الأقصى المسموح به هو 12 ميجابايت.');
      e.target.value = '';
      return;
    }

    setIsParsingDoc(true);
    setUploadedDocName(file.name);
    setError(null);
    playUISound('click');

    try {
      if (file.name.toLowerCase().endsWith('.docx')) {
        const arrayBuffer = await file.arrayBuffer();
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ arrayBuffer });
        const extractedText = result.value;
        if (!extractedText.trim()) {
          throw new Error('الملف فارغ أو لم نتمكن من قراءة أي نص منه.');
        }
        setText(extractedText.trim());
        playUISound('success');
      } else if (file.name.toLowerCase().endsWith('.pdf')) {
        const reader = new FileReader();
        reader.onloadend = async () => {
          try {
            const base64 = reader.result?.toString().split(',')[1];
            if (!base64) {
              throw new Error('فشل قراءة ملف الـ PDF كترميز Base64');
            }
            
            const res = await fetch('/api/extract-pdf', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-studio-client-id': getStudioClientId(),
              },
              body: JSON.stringify({ base64 })
            });

            if (!res.ok) {
              const errData = await res.json().catch(() => null);
              throw new Error(errData?.error || `فشل الاستخراج من الخادم (رمز ${res.status})`);
            }

            const data = await res.json();
            if (data.text) {
              setText(data.text.trim());
              playUISound('success');
            } else {
              throw new Error('لم يرجع النموذج أي نص من ملف الـ PDF.');
            }
          } catch (innerError: any) {
            console.error("Failed to parse PDF:", innerError);
            setError(`فشل استخراج النص من ملف PDF: ${innerError.message || innerError}`);
            setUploadedDocName(null);
          } finally {
            setIsParsingDoc(false);
          }
        };

        reader.onerror = () => {
          setError('فشل في قراءة ملف الـ PDF.');
          setIsParsingDoc(false);
          setUploadedDocName(null);
        };
        reader.readAsDataURL(file);
        return;
      } else {
        throw new Error('صيغة الملف غير مدعومة. يرجى رفع ملف Word (.docx) أو PDF (.pdf)');
      }
    } catch (err: any) {
      console.error("Document parsing failed:", err);
      setError(err.message || 'حدث خطأ أثناء قراءة الملف المعني.');
      setUploadedDocName(null);
    } finally {
      setIsParsingDoc(false);
    }
  };

  // Activate an Approximated Voice Timbre Profile to read & generate written texts in the studio
  const activateClonedVoice = (voice: ClonedVoiceProfile, keepExistingMessage = false) => {
    playUISound('click');
    setActiveClonedVoiceId(voice.id);
    setPersonaCategory('cloned');

    const validPersona = PERSONAS.find(p => p.id === voice.recommendedPersona);
    if (validPersona) {
      setSelectedPersona(validPersona.id);
    }

    const validTone = TONES.find(t => t.id === voice.recommendedTone);
    if (validTone) {
      setSelectedTone(validTone.id);
    }

    const validDialect = DIALECTS.find(d => d.id === voice.recommendedDialect);
    if (validDialect) {
      setSelectedRegion(validDialect.region);
      setSelectedDialect(validDialect.id);
    }

    const validSpeed = SPEEDS.find(s => s.id === voice.recommendedSpeed);
    if (validSpeed) {
      setSelectedSpeed(validSpeed.id);
    }

    if (voice.styleDirective || voice.voiceDesignDirective) {
      setNotes(voice.voiceDesignDirective || voice.styleDirective);
    }

    if (voice.eqPreset) {
      const clampEq = (v: number) => Math.max(-12, Math.min(12, Math.round(Number(v) || 0)));
      setEqBass(clampEq(voice.eqPreset.bass));
      setEqMid(clampEq(voice.eqPreset.mid));
      setEqTreble(clampEq(voice.eqPreset.treble));
      if (['none', 'hall_reverb', 'phone_call', 'vintage_radio'].includes(voice.eqPreset.acousticEffect)) {
        setAcousticEffect(voice.eqPreset.acousticEffect);
      }
    }

    if (!keepExistingMessage) {
      setRefAnalysisIsLocalFallback(false);
      setRefAnalysisAppliedMsg(
        `تم تفعيل تقريب الخامة الصوتية "${voice.name}" (التردد: ${voice.targetPitchHz || 140}Hz · شدة معالجة الرنين الطيفي: ${Math.round((voice.spectralMatchRatio ?? 0.85) * 100)}%).`
      );
      setTimeout(() => setRefAnalysisAppliedMsg(null), 7000);
    }
  };

  // Update any acoustic/resonance/pitch parameter on a ClonedVoiceProfile
  const updateClonedVoiceParams = (voiceId: string, updates: Partial<ClonedVoiceProfile>) => {
    persistClonedVoicesState(prev =>
      prev.map(v => {
        if (v.id !== voiceId) return v;
        return {
          ...v,
          ...updates,
          pitchDetuneCents:
            updates.pitchDetuneCents !== undefined
              ? Math.max(-250, Math.min(250, Math.round(updates.pitchDetuneCents)))
              : v.pitchDetuneCents,
          formantShiftCents:
            updates.formantShiftCents !== undefined
              ? Math.max(-180, Math.min(180, Math.round(updates.formantShiftCents)))
              : v.formantShiftCents,
          spectralMatchRatio:
            updates.spectralMatchRatio !== undefined
              ? Math.max(0, Math.min(1, updates.spectralMatchRatio))
              : v.spectralMatchRatio,
        };
      })
    );
  };

  const updateClonedVoicePitch = (voiceId: string, newPitchCents: number) => {
    updateClonedVoiceParams(voiceId, { pitchDetuneCents: newPitchCents });
  };

  // Instant DSP re-calibration on cached raw TTS audio without re-calling the API
  const reapplyClonedVoiceDSPInstantly = (overrideProfile?: ClonedVoiceProfile) => {
    const profile = overrideProfile || activeClonedVoice;
    if (!profile) return;
    playUISound('click');

    if (uncalibratedClonedRawPcmBase64) {
      if (origRefAudioElementRef.current) {
        origRefAudioElementRef.current.pause();
        setIsPlayingOrigRefA(false);
      }
      const recalibratedBase64 = applyClonedVoiceSpectralAndPitchDSP(uncalibratedClonedRawPcmBase64, {
        useVoiceDesign: true,
        targetPitchHz: profile.targetPitchHz,
        autoLockPitch: profile.autoLockPitch,
        pitchDetuneCents: profile.pitchDetuneCents,
        formantShiftCents: profile.formantShiftCents,
        spectralBandsDb: profile.spectralBandsDb,
        spectralMatchRatio: profile.spectralMatchRatio,
      });
      const shortSnippet = text.length > 30 ? text.substring(0, 30) + '...' : (text || 'معاينة الصوت المقترب');
      loadAudioToPlayer(recalibratedBase64, `[${profile.name} — بعد المعايرة] ${shortSnippet}`);
    } else if (text.trim()) {
      handleSpeak();
    } else {
      setError('اكتب نصاً في مربع النص ليتم نطقه ومقارنته بالعينة الأصلية');
    }
  };

  // A/B Instant Comparison Player: Play Original Reference Sample (A)
  const togglePlayOriginalSampleA = (voice?: ClonedVoiceProfile | null) => {
    playUISound('click');
    const targetVoice = voice || activeClonedVoice;

    if (isPlayingOrigRefA && origRefAudioElementRef.current) {
      origRefAudioElementRef.current.pause();
      origRefAudioElementRef.current.currentTime = 0;
      setIsPlayingOrigRefA(false);
      return;
    }

    // Stop main TTS player (B) if playing so A/B comparison is clean
    if (audioRef.current && isPlaying) {
      audioRef.current.pause();
    }

    const srcUrl = refAudioPreviewUrl
      ? refAudioPreviewUrl
      : targetVoice?.referenceSampleBase64
        ? `data:audio/wav;base64,${targetVoice.referenceSampleBase64}`
        : null;

    if (!srcUrl) {
      setError('لا توجد عينة صوتية أصلية محفوظة لهذا الصوت المقترب. يمكنك رفع الملف الصوتي مرة أخرى للمقارنة.');
      return;
    }

    try {
      if (origRefAudioElementRef.current) {
        origRefAudioElementRef.current.pause();
      }
      const audioEl = new Audio(srcUrl);
      origRefAudioElementRef.current = audioEl;
      setIsPlayingOrigRefA(true);
      audioEl.onended = () => setIsPlayingOrigRefA(false);
      audioEl.onerror = () => setIsPlayingOrigRefA(false);
      audioEl.play().catch(() => setIsPlayingOrigRefA(false));
    } catch {
      setIsPlayingOrigRefA(false);
    }
  };

  const deleteClonedVoice = (voiceId: string) => {
    playUISound('delete');
    persistClonedVoicesState(prev => prev.filter(v => v.id !== voiceId));
    deleteClonedVoiceFromDB(voiceId);
    if (activeClonedVoiceId === voiceId) {
      setActiveClonedVoiceId(null);
      setPersonaCategory('named');
    }
    setDialogueLines(prev =>
      prev.map(line => (line.clonedVoiceId === voiceId ? { ...line, clonedVoiceId: undefined, audioBase64: undefined } : line))
    );
  };

  const confirmRenameClonedVoice = (voiceId: string) => {
    if (!editingClonedVoiceName.trim()) {
      setEditingClonedVoiceId(null);
      return;
    }
    playUISound('success');
    persistClonedVoicesState(prev =>
      prev.map(v => (v.id === voiceId ? { ...v, name: editingClonedVoiceName.trim() } : v))
    );
    setEditingClonedVoiceId(null);
  };

  const applyAllDialogueLinesWithClonedVoice = (voiceId: string) => {
    const found = clonedVoices.find(v => v.id === voiceId);
    if (!found) return;
    playUISound('success');
    setDialogueLines(prev =>
      prev.map(line => ({
        ...line,
        clonedVoiceId: found.id,
        audioBase64: undefined,
      }))
    );
  };

  // Audio Reference Upload, Vocal Timbre Approximation Analyzer & Web Audio TTS Mixer Handlers
  const applyReferenceAnalysisToStudio = (
    analysis: AudioReferenceAnalysis,
    sourceLabel?: string,
    compactSampleB64?: string,
    keepExistingMessage = false
  ) => {
    playUISound('click');
    const cleanFileLabel = (sourceLabel || refAudioName || '').replace(/\.[^/.]+$/, '').trim();
    const chosenCloneName =
      customCloneVoiceName.trim() ||
      (cleanFileLabel ? `صوت مقترب (${cleanFileLabel})` : analysis.voiceCloneName || `صوت مقترب ${clonedVoices.length + 1}`);

    const validBaseVoices = ['Charon', 'Fenrir', 'Kore', 'Aoede', 'Puck'] as const;
    const matchedPersona = PERSONAS.find(p => p.id === analysis.recommendedPersona) || PERSONAS[0];
    const resolvedBaseVoice =
      analysis.baseVoice && (validBaseVoices as readonly string[]).includes(analysis.baseVoice)
        ? analysis.baseVoice
        : ((matchedPersona.voice as 'Charon' | 'Fenrir' | 'Kore' | 'Aoede' | 'Puck') || 'Charon');

    const measuredHz =
      typeof analysis.targetPitchHz === 'number' && analysis.targetPitchHz >= 75 && analysis.targetPitchHz <= 330
        ? Math.round(analysis.targetPitchHz)
        : resolvedBaseVoice === 'Fenrir'
          ? 110
          : resolvedBaseVoice === 'Kore'
            ? 192
            : resolvedBaseVoice === 'Aoede'
              ? 235
              : resolvedBaseVoice === 'Puck'
                ? 265
                : 140;

    const clampEq = (v: number) => Math.max(-12, Math.min(12, Math.round(Number(v) || 0)));
    const newClonedProfile: ClonedVoiceProfile = {
      id: `cloned_${Date.now()}`,
      name: chosenCloneName,
      genderAndAge: analysis.genderAndAge || `${matchedPersona.name} (${measuredHz} Hz)`,
      baseVoice: resolvedBaseVoice,
      voiceDesignDirective:
        analysis.voiceDesignDirective ||
        analysis.styleDirective ||
        matchedPersona.prompt ||
        'بصوت طبيعي يقترب من خامة وطبقة العينة المرجعية',
      styleDirective: analysis.styleDirective || analysis.voiceDesignDirective || '',
      targetPitchHz: measuredHz,
      autoLockPitch: true,
      pitchDetuneCents: Math.max(-200, Math.min(200, Math.round(Number(analysis.pitchDetuneCents) || 0))),
      formantShiftCents: Math.max(-150, Math.min(150, Math.round(Number(analysis.formantShiftCents) || 0))),
      spectralBandsDb:
        Array.isArray(analysis.spectralBandsDb) && analysis.spectralBandsDb.length === 8
          ? analysis.spectralBandsDb
          : [0, 0, 0, 0, 0, 0, 0, 0],
      spectralMatchRatio: typeof analysis.spectralMatchRatio === 'number' ? analysis.spectralMatchRatio : 0.85,
      referenceSampleBase64: compactSampleB64 || refAudioBase64 || undefined,
      recommendedPersona: matchedPersona.id,
      recommendedTone: TONES.find(t => t.id === analysis.recommendedTone)?.id || 'calm',
      recommendedDialect: DIALECTS.find(d => d.id === analysis.recommendedDialect)?.id || selectedDialect,
      recommendedSpeed: SPEEDS.find(s => s.id === analysis.recommendedSpeed)?.id || 1,
      eqPreset: {
        bass: clampEq(analysis.eqPreset?.bass ?? 0),
        mid: clampEq(analysis.eqPreset?.mid ?? 0),
        treble: clampEq(analysis.eqPreset?.treble ?? 0),
        acousticEffect: ['none', 'hall_reverb', 'phone_call', 'vintage_radio'].includes(
          analysis.eqPreset?.acousticEffect || ''
        )
          ? (analysis.eqPreset!.acousticEffect as AcousticEffect)
          : 'none',
      },
      summary: analysis.summary || 'إعداد تقريب خامة صوتية جاهز لقراءة النصوص المكتوبة',
      sourceFileName: sourceLabel || refAudioName || undefined,
      createdAt: Date.now(),
    };

    persistClonedVoicesState(prev => [newClonedProfile, ...prev.filter(v => v.name !== newClonedProfile.name)]);
    activateClonedVoice(newClonedProfile, keepExistingMessage);
  };

  // Downsamples & trims an AudioBuffer to a compact 8kHz 16-bit Mono WAV Base64 (< 150KB for 9s)
  // so Cloud Run / iframe proxies never abort or reset large audio upload requests with "TypeError: Failed to fetch".
  const encodeCompactMonoWavBase64 = (audioBuffer: AudioBuffer, maxDurationSec = 9, targetRate = 8000): string => {
    const srcRate = audioBuffer.sampleRate;
    const numChannels = audioBuffer.numberOfChannels;
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = numChannels > 1 ? audioBuffer.getChannelData(1) : null;

    const maxSrcSamples = Math.min(audioBuffer.length, Math.floor(srcRate * maxDurationSec));
    const ratio = srcRate / targetRate;
    const outLength = Math.max(1, Math.floor(maxSrcSamples / ratio));

    const wavBuffer = new ArrayBuffer(44 + outLength * 2);
    const view = new DataView(wavBuffer);

    const writeAscii = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeAscii(0, 'RIFF');
    view.setUint32(4, 36 + outLength * 2, true);
    writeAscii(8, 'WAVE');
    writeAscii(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeAscii(36, 'data');
    view.setUint32(40, outLength * 2, true);

    let offset = 44;
    for (let i = 0; i < outLength; i++) {
      const srcIdx = Math.min(maxSrcSamples - 1, Math.floor(i * ratio));
      const sample = ch1 ? 0.5 * (ch0[srcIdx] + ch1[srcIdx]) : ch0[srcIdx];
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }

    const uint8 = new Uint8Array(wavBuffer);
    let binary = '';
    const chunkSize = 8192;
    for (let i = 0; i < uint8.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + chunkSize)));
    }
    return window.btoa(binary);
  };

  // Real-time Web Audio DSP Vocal Timbre, 8-Band Spectral Envelope & Harmonic F0 Analyzer
  const analyzeAudioBufferAcousticsDSP = (
    audioBuffer: AudioBuffer,
    sourceLabel?: string
  ): AudioReferenceAnalysis & { measuredPitchHz: number } => {
    const sr = audioBuffer.sampleRate;
    const ch0 = audioBuffer.getChannelData(0);
    const maxSamples = Math.min(ch0.length, Math.floor(sr * 12));

    // 1. Harmonic-aware F0 Pitch Measurement (Hz) & 8-Band Spectral Fingerprint (dB)
    const medianPitchHz = measureMonoSignalPitchHz(ch0, sr);
    const spectralBandsDb = compute8BandSpectralProfileDb(ch0, sr);

    const frameSize = Math.floor(sr * 0.032);
    const hopSize = Math.floor(sr * 0.016);
    let totalRms = 0;
    let voicedFrames = 0;

    for (let start = 0; start + frameSize < maxSamples; start += hopSize) {
      let frameSumSq = 0;
      for (let i = 0; i < frameSize; i++) {
        const s = ch0[start + i];
        frameSumSq += s * s;
      }
      const rms = Math.sqrt(frameSumSq / frameSize);
      totalRms += rms;
      if (rms > 0.018) voicedFrames++;
    }

    // 2. Map measured F0 (Hz) to closest Gemini Voice Design baseVoice
    let baseVoice: 'Charon' | 'Fenrir' | 'Kore' | 'Aoede' | 'Puck' = 'Charon';
    let recommendedPersona: Persona = 'aser';
    let genderAndAge = `رجل شاب/ناضج — باريتون متزن (${medianPitchHz} Hz)`;

    if (medianPitchHz < 126) {
      baseVoice = 'Fenrir';
      recommendedPersona = medianPitchHz < 102 ? 'grandpa_mahmoud' : 'omar';
      genderAndAge = `رجل ذو طبقة عميقة وجهورية (${medianPitchHz} Hz)`;
    } else if (medianPitchHz < 168) {
      baseVoice = 'Charon';
      recommendedPersona = medianPitchHz > 150 ? 'tarek' : 'aser';
      genderAndAge = `رجل ذو طبقة متوسطة دافئة (${medianPitchHz} Hz)`;
    } else if (medianPitchHz < 215) {
      baseVoice = 'Kore';
      recommendedPersona = medianPitchHz < 190 ? 'khadija' : 'sara';
      genderAndAge = `صوت نسائي متزن ودافئ (${medianPitchHz} Hz)`;
    } else if (medianPitchHz < 268) {
      baseVoice = 'Aoede';
      recommendedPersona = 'mariam';
      genderAndAge = `صوت نسائي ناعم وحيوي (${medianPitchHz} Hz)`;
    } else {
      baseVoice = 'Puck';
      recommendedPersona = 'boy';
      genderAndAge = `صوت شبابي/طفولي خفيف الطبقة (${medianPitchHz} Hz)`;
    }

    // Estimate chest vs throat formant resonance from 8-band spectral balance
    const lowChestDb = (spectralBandsDb[0] + spectralBandsDb[1] + spectralBandsDb[2]) / 3;
    const upperFormantDb = (spectralBandsDb[4] + spectralBandsDb[5] + spectralBandsDb[6]) / 3;
    const formantShiftCents = Math.max(
      -90,
      Math.min(90, Math.round((upperFormantDb - lowChestDb) * 10))
    );

    const bass = Math.max(-8, Math.min(8, Math.round((spectralBandsDb[0] + spectralBandsDb[1]) / 2)));
    const mid = Math.max(-8, Math.min(8, Math.round((spectralBandsDb[2] + spectralBandsDb[3] + spectralBandsDb[4]) / 3)));
    const treble = Math.max(-8, Math.min(8, Math.round((spectralBandsDb[5] + spectralBandsDb[6] + spectralBandsDb[7]) / 3)));

    const totalFrames = Math.max(1, Math.floor((maxSamples - frameSize) / hopSize));
    const voicedRatio = voicedFrames / totalFrames;
    const recommendedSpeed: SpeedLimit = voicedRatio > 0.72 ? 1.25 : voicedRatio < 0.32 ? 0.75 : 1;
    const avgRms = totalRms / totalFrames;
    const recommendedTone: Tone = avgRms > 0.14 ? 'excited' : avgRms < 0.045 ? 'calm' : 'commanding';

    const cleanName = (sourceLabel || refAudioName || '').replace(/\.[^/.]+$/, '').trim();
    const voiceCloneName =
      customCloneVoiceName.trim() ||
      (cleanName ? `صوت مقترب (${cleanName})` : `صوت مقترب (${medianPitchHz}Hz)`);

    const voiceDesignDirective = `بتقريب خامة الصوت والطبقة الصوتية من العينة المرجعية (${genderAndAge})، بتردد أساسي ${medianPitchHz} هرتز، مع محاكاة رنين الصدر والحنجرة ودفء النبرة وطريقة الوقفات الطبيعية عند قراءة النصوص المكتوبة`;

    return {
      measuredPitchHz: medianPitchHz,
      targetPitchHz: medianPitchHz,
      voiceCloneName,
      genderAndAge,
      baseVoice,
      voiceDesignDirective,
      pitchDetuneCents: 0,
      formantShiftCents,
      spectralBandsDb,
      spectralMatchRatio: 0.85,
      summary: `تم قياس الخصائص الفيزيائية للعينة المرجعية (التردد الأساسي F0: ${medianPitchHz} Hz · الصوت الأساسي الأقرب: ${baseVoice} · إزاحة الرنين: ${formantShiftCents > 0 ? '+' : ''}${formantShiftCents}c · توزيع 8 نطاقات ترددية). يتم تطبيق تقريب الخامة والطبقة الصوتية (Pitch & EQ) على الصوت المولد دون ادعاء استنساخ بصمة متحدث حقيقية.`,
      recommendedPersona,
      recommendedTone,
      recommendedDialect: selectedDialect,
      recommendedSpeed,
      styleDirective: voiceDesignDirective,
      eqPreset: {
        bass,
        mid,
        treble,
        acousticEffect: 'none',
      },
      spokenSample: '',
      analysisSource: 'local_only',
    };
  };

  const handleAnalyzeReferenceAudio = async (
    customBase64?: string,
    customMimeType?: string,
    customSourceLabel?: string,
    customBuffer?: AudioBuffer
  ) => {
    const activeBuf = customBuffer || refAudioBuffer;
    const rawB64 = customBase64 || refAudioBase64;
    if (!rawB64 && !activeBuf) {
      setError('يرجى رفع ملف صوتي أو تسجيل عينة صوتية أولاً لتقريب خامة الصوت');
      return;
    }

    setIsAnalyzingRefAudio(true);
    setError(null);
    setRefAnalysisAppliedMsg(null);
    setRefAnalysisIsLocalFallback(false);
    playUISound('click');

    // Compute real client-side DSP acoustic measurements first (F0 Hz + 8-Band Spectral Profile)
    const clientAcoustics = activeBuf
      ? analyzeAudioBufferAcousticsDSP(activeBuf, customSourceLabel || refAudioName || undefined)
      : null;

    // Encode a compact <150KB 8kHz mono WAV snippet so the HTTP request never exceeds Cloud Run proxy limits
    let compactBase64 = rawB64 || '';
    let compactMime = customMimeType || refAudioMimeType || 'audio/wav';
    if (activeBuf) {
      try {
        compactBase64 = encodeCompactMonoWavBase64(activeBuf, 9, 8000);
        compactMime = 'audio/wav';
      } catch (e) {
        console.warn('Compact WAV encoding skipped:', e);
      }
    } else if (compactBase64.length > 350000) {
      compactBase64 = compactBase64.slice(0, 350000);
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 18000);

      const res = await fetch('/api/analyze-audio-reference', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-studio-client-id': getStudioClientId(),
        },
        signal: controller.signal,
        body: JSON.stringify({
          base64: compactBase64,
          mimeType: compactMime,
          customName: customCloneVoiceName.trim() || customSourceLabel || refAudioName || undefined,
          clientAcoustics,
        }),
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || `فشل تحليل الملف الصوتي على الخادم (${res.status})`);
      }

      const data = await res.json();
      if (data?.analysis) {
        const mergedAnalysis: AudioReferenceAnalysis = {
          ...(clientAcoustics || {}),
          ...data.analysis,
          targetPitchHz: clientAcoustics?.targetPitchHz || data.analysis.targetPitchHz || 140,
          spectralBandsDb: clientAcoustics?.spectralBandsDb || [0, 0, 0, 0, 0, 0, 0, 0],
          spectralMatchRatio: 0.85,
          formantShiftCents:
            typeof data.analysis.formantShiftCents === 'number' && data.analysis.formantShiftCents !== 0
              ? data.analysis.formantShiftCents
              : (clientAcoustics?.formantShiftCents ?? 0),
          pitchDetuneCents: 0,
          analysisSource: 'server_and_local',
        };
        setRefAnalysisIsLocalFallback(false);
        setRefAudioAnalysis(mergedAnalysis);
        applyReferenceAnalysisToStudio(mergedAnalysis, customSourceLabel || refAudioName || undefined, compactBase64, false);
        playUISound('success');
      } else {
        throw new Error('لم يرجع الخادم بيانات تحليل صالحة');
      }
    } catch (err: any) {
      console.warn('Server audio analysis unreachable or failed, using local DSP measurements only:', err);
      if (clientAcoustics) {
        const localFallbackAnalysis: AudioReferenceAnalysis = {
          ...clientAcoustics,
          analysisSource: 'local_only',
        };
        setRefAnalysisIsLocalFallback(true);
        setRefAudioAnalysis(localFallbackAnalysis);
        applyReferenceAnalysisToStudio(localFallbackAnalysis, customSourceLabel || refAudioName || undefined, compactBase64, true);
        setRefAnalysisAppliedMsg(
          `تنبيه: تعذر تحليل العينة عبر الخادم (${err?.message || 'غير متاح'})؛ تم ضبط تقريب الخامة باستخدام القياسات الفيزيائية المحلية فقط (التردد الأساسي F0 ومعادل النطاقات الطيفية EQ).`
        );
        playUISound('click');
      } else {
        setError(err.message || 'حدث خطأ أثناء تحليل العينة الصوتية');
      }
    } finally {
      setIsAnalyzingRefAudio(false);
    }
  };

  // Record a live voice sample from the microphone to approximate the user's vocal timbre
  const toggleRecordCloneVoiceSample = async () => {
    playUISound('click');
    setError(null);

    if (isRecordingCloneSample) {
      try {
        if (cloneRecorderRef.current && cloneRecorderRef.current.state !== 'inactive') {
          cloneRecorderRef.current.stop();
        }
      } catch {}
      setIsRecordingCloneSample(false);
      return;
    }

    cloneRecordedChunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setIsRecordingCloneSample(true);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      cloneRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          cloneRecordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setIsRecordingCloneSample(false);

        const cleanMime = (recorder.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(cloneRecordedChunksRef.current, { type: cleanMime });
        if (blob.size < 800) {
          setError('التسجيل قصير جداً. يرجى التحدث لمدة 4 إلى 10 ثوانٍ لتحليل وتقريب خامة الصوت بدقة.');
          return;
        }

        const sampleLabel = customCloneVoiceName.trim() || `عينتي الصوتية (${new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })})`;
        setRefAudioName(`${sampleLabel}.webm`);
        setRefAudioMimeType(cleanMime);
        if (refAudioPreviewUrl) {
          URL.revokeObjectURL(refAudioPreviewUrl);
        }
        setRefAudioPreviewUrl(URL.createObjectURL(blob));

        try {
          const arrayBuffer = await blob.arrayBuffer();
          const uint8 = new Uint8Array(arrayBuffer);
          let binary = '';
          const chunkSize = 8192;
          for (let i = 0; i < uint8.length; i += chunkSize) {
            binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + chunkSize)));
          }
          const b64 = window.btoa(binary);
          setRefAudioBase64(b64);

          let decodedBuffer: AudioBuffer | undefined = undefined;
          try {
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            const decodeCtx = new AudioCtx();
            decodedBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
            setRefAudioBuffer(decodedBuffer);
            await decodeCtx.close().catch(() => {});
          } catch {}

          // Immediately analyze and activate the recorded voice timbre approximation
          await handleAnalyzeReferenceAudio(b64, cleanMime, sampleLabel, decodedBuffer);
        } catch (err: any) {
          setError('تعذر معالجة العينة المسجلة لتقريب خامة الصوت.');
        }
      };

      recorder.start();
    } catch (err) {
      setIsRecordingCloneSample(false);
      setError('يرجى السماح بصلاحية الميكروفون لتسجيل العينة الصوتية وتقريب خامتها.');
    }
  };

  const handleReferenceAudioUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('حجم الملف الصوتي كبير جداً. الحد الأقصى المسموح به هو 10 ميجابايت.');
      e.target.value = '';
      return;
    }

    const allowedAudioExt = /\.(wav|mp3|m4a|aac|ogg|webm|flac)$/i;
    if (file.type && !file.type.startsWith('audio/') && !allowedAudioExt.test(file.name)) {
      setError('نوع الملف غير مدعوم. يرجى رفع ملف صوتي بصيغة WAV أو MP3 أو M4A أو OGG أو WebM.');
      e.target.value = '';
      return;
    }

    playUISound('click');
    setError(null);
    setRefAudioName(file.name);
    const detectedMime = file.type || 'audio/mpeg';
    setRefAudioMimeType(detectedMime);
    setRefAudioAnalysis(null);
    setRefAnalysisAppliedMsg(null);
    setRefAnalysisIsLocalFallback(false);

    if (refAudioPreviewUrl) {
      URL.revokeObjectURL(refAudioPreviewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    setRefAudioPreviewUrl(previewUrl);

    try {
      const arrayBuffer = await file.arrayBuffer();

      // Decode into Web Audio API AudioBuffer for real-time mixing & compact WAV extraction
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const decodeCtx = new AudioCtx();
      const decodedBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
      setRefAudioBuffer(decodedBuffer);
      try {
        await decodeCtx.close();
      } catch {}

      // Store compact WAV base64 so state stays lightweight and fast
      const compactB64 = encodeCompactMonoWavBase64(decodedBuffer, 9, 8000);
      setRefAudioBase64(compactB64);

      playUISound('success');
      // Automatically analyze & approximate the uploaded voice timbre
      await handleAnalyzeReferenceAudio(compactB64, 'audio/wav', file.name, decodedBuffer);
    } catch (err: any) {
      console.error('Failed to decode uploaded reference audio:', err);
      setError('تعذر قراءة أو فك تشفير الملف الصوتي المرفوع. يرجى تجربة ملف بصيغة MP3 أو WAV أو M4A.');
    }
  };

  const clearReferenceAudio = () => {
    playUISound('delete');
    if (refAudioPreviewUrl) {
      URL.revokeObjectURL(refAudioPreviewUrl);
    }
    setRefAudioName(null);
    setRefAudioBase64(null);
    setRefAudioPreviewUrl(null);
    setRefAudioBuffer(null);
    setRefAudioAnalysis(null);
    setRefAnalysisAppliedMsg(null);
    setRefAnalysisIsLocalFallback(false);
    setAutoMixRefOnGenerate(false);
    if (isCurrentAudioMixedWithRef && rawUnmixedTtsBase64) {
      loadAudioToPlayer(rawUnmixedTtsBase64, activeAudioTitle.replace(' (مدمج مع المرجع الصوتي)', ''), true);
    }
  };

  const handleMixReferenceWithActiveTTS = async () => {
    const sourceTts = rawUnmixedTtsBase64 || activeAudioBase64;
    if (!sourceTts) {
      setError('قم بتوليد مقطع صوتي (Text-to-Speech) أولاً ليتم دمجه مع الملف الصوتي المرفوع');
      return;
    }
    if (!refAudioBuffer) {
      setError('يرجى رفع ملف صوتي مرجعي أولاً لدمجه مع مخرجات الـ TTS');
      return;
    }

    setIsMixingRefAudio(true);
    setError(null);
    playUISound('click');

    try {
      const mixedBase64 = await mixReferenceAudioWithTTSBase64(
        sourceTts,
        refAudioBuffer,
        refMixMode,
        refMixVolume
      );
      const baseTitle = activeAudioTitle.replace(' (مدمج مع المرجع الصوتي)', '');
      loadAudioToPlayer(mixedBase64, `${baseTitle} (مدمج مع المرجع الصوتي)`, false);
      playUISound('success');
    } catch (err: any) {
      console.error('Failed to mix reference audio with TTS:', err);
      setError('حدث خطأ أثناء دمج الملف الصوتي مع مخرجات الـ TTS');
    } finally {
      setIsMixingRefAudio(false);
    }
  };

  const restoreUnmixedTTSAudio = () => {
    if (!rawUnmixedTtsBase64) return;
    playUISound('click');
    const cleanTitle = activeAudioTitle.replace(' (مدمج مع المرجع الصوتي)', '');
    loadAudioToPlayer(rawUnmixedTtsBase64, cleanTitle, true);
  };

  // Render PCM16 audio through OfflineAudioContext with current 3-band EQ, Studio Acoustic Filter, Playback Speed, and chosen Export Sample Rate (24kHz or 48kHz)
  const getProcessedAudioWavBlob = async (
    audioBase64: string,
    targetRate: ExportSampleRate = exportSampleRate
  ): Promise<Blob> => {
    const effectiveSpeed = activeTab === 'single' ? performanceSliders.speedLevel : selectedSpeed;
    const hasDSP =
      eqBass !== 0 ||
      eqMid !== 0 ||
      eqTreble !== 0 ||
      acousticEffect !== 'none' ||
      effectiveSpeed !== 1;

    if ((!hasDSP && targetRate === 24000) || typeof OfflineAudioContext === 'undefined') {
      return pcm16ToWavBlob(audioBase64, { targetSampleRate: targetRate, inputSampleRate: 24000 });
    }
    try {
      const binaryString = window.atob(audioBase64);
      const rawBytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        rawBytes[i] = binaryString.charCodeAt(i);
      }
      const pcmBytes = stripWavHeaderIfPresent(rawBytes);
      const int16Array = new Int16Array(pcmBytes.buffer, pcmBytes.byteOffset, Math.floor(pcmBytes.byteLength / 2));
      const inputRate = 24000;
      const ratio = targetRate / inputRate;
      const tailSamples =
        acousticEffect === 'hall_reverb' ? Math.floor(targetRate * 1.4) : Math.floor(targetRate * 0.1);
      const outputLength = Math.max(1, Math.ceil((int16Array.length * ratio) / effectiveSpeed) + tailSamples);

      const offlineCtx = new OfflineAudioContext(1, outputLength, targetRate);
      const audioBuffer = offlineCtx.createBuffer(1, int16Array.length, inputRate);
      const channelData = audioBuffer.getChannelData(0);
      for (let i = 0; i < int16Array.length; i++) {
        channelData[i] = int16Array[i] / 32768.0;
      }

      const source = offlineCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.playbackRate.value = effectiveSpeed;

      const bass = offlineCtx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 200;
      bass.gain.value = eqBass;

      const mid = offlineCtx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1000;
      mid.Q.value = 1.0;
      mid.gain.value = eqMid;

      const treble = offlineCtx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 3500;
      treble.gain.value = eqTreble;

      source.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      connectAcousticEffectStage(offlineCtx, treble, offlineCtx.destination, acousticEffect);
      source.start(0);

      const renderedBuffer = await offlineCtx.startRendering();
      const renderedFloats = renderedBuffer.getChannelData(0);
      const processedInt16 = new Int16Array(renderedFloats.length);
      for (let i = 0; i < renderedFloats.length; i++) {
        const clamped = Math.max(-1, Math.min(1, renderedFloats[i]));
        processedInt16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7FFF;
      }
      return pcm16ToWavBlob(processedInt16, {
        targetSampleRate: targetRate,
        inputSampleRate: targetRate,
      });
    } catch (e) {
      console.warn('Offline EQ/Acoustic rendering fallback to direct WAV:', e);
      return pcm16ToWavBlob(audioBase64, { targetSampleRate: targetRate, inputSampleRate: 24000 });
    }
  };

  const handleDownload = async (
    audioBase64: string,
    name: string,
    rateOverride?: ExportSampleRate,
    format: 'wav' | 'mp3' = 'wav'
  ) => {
    playUISound('click');
    const chosenRate = rateOverride || exportSampleRate;
    const rateLabel = chosenRate === 48000 ? '48kHz' : '24kHz';
    const rawWavBlob = await getProcessedAudioWavBlob(audioBase64, chosenRate);
    const finalBlob =
      format === 'mp3'
        ? new Blob([rawWavBlob], { type: 'audio/mpeg' })
        : rawWavBlob;
    const url = URL.createObjectURL(finalBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name || 'studio-vo'}-${rateLabel}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async (audioBase64: string, name: string) => {
    playUISound('click');
    const rateLabel = exportSampleRate === 48000 ? '48kHz' : '24kHz';
    const blob = await getProcessedAudioWavBlob(audioBase64, exportSampleRate);
    const file = new File([blob], `${name}-${rateLabel}.wav`, { type: 'audio/wav' });
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'تسجيل صوت مصر',
          text: 'اسمع المقطع ده المولد عبر تطبيق صوت مصر',
          files: [file]
        });
      } catch (e) {
        console.error("Sharing failed", e);
      }
    } else {
      setError("خاصية المشاركة المباشرة غير مدعومة في متصفحك. يمكنك تنزيل المقطع كملف صوتي مباشرة.");
    }
  };

  const handleSave = (customTitle?: string) => {
    if (!activeAudioBase64) return;
    playUISound('success');
    const newRecording: Recording = {
      id: Date.now().toString(),
      name: customTitle || activeAudioTitle || `تسجيل صوتي ${recordings.length + 1}`,
      text: activeTab === 'single' ? text : dialogueLines.map(l => {
        const cVoice = l.clonedVoiceId ? clonedVoices.find(v => v.id === l.clonedVoiceId) : null;
        const speakerLabel = cVoice ? cVoice.name : (PERSONAS.find(p => p.id === l.persona)?.name || l.persona);
        return `${speakerLabel}: ${l.text}`;
      }).join('\n'),
      notes: notes,
      audioBase64: activeAudioBase64,
      timestamp: Date.now(),
      persona: selectedPersona,
      clonedVoiceId: activeClonedVoice?.id,
      clonedVoiceName: activeClonedVoice?.name,
      tone: selectedTone,
      dialect: selectedDialect,
      speed: selectedSpeed,
      isDialogue: activeTab === 'dialogue',
      generationMeta: activeGenerationMeta || undefined,
    };
    saveRecordings([newRecording, ...recordings]);
  };

  const insertSoundEffect = (tag: string) => {
    playUISound('click');
    setText(prev => {
      const cleanTag = tag.trim();
      const isAttachedPunct = /^(?:\.{2,}|[،,؛;؟?!.…])/.test(cleanTag);
      if (isAttachedPunct) {
        const trimmedPrev = prev.replace(/[ \t]+$/, '');
        const sukunatedPrev = trimmedPrev.replace(
          /([\u0621-\u063A\u0640-\u0652\u0670\u0671]+)$/,
          (_m, w) => sukunateArabicPauseWord(w, false)
        );
        return `${sukunatedPrev}${cleanTag} `;
      }
      if (cleanTag === '—') {
        const trimmedPrev = prev.replace(/[ \t]+$/, '');
        const sukunatedPrev = trimmedPrev.replace(
          /([\u0621-\u063A\u0640-\u0652\u0670\u0671]+)$/,
          (_m, w) => sukunateArabicPauseWord(w, false)
        );
        return `${sukunatedPrev} — `;
      }
      const spacer = prev && !prev.endsWith(' ') ? ' ' : '';
      return prev + spacer + cleanTag + ' ';
    });
  };

  const handleDelete = (id: string) => {
    playUISound('delete');
    saveRecordings(recordings.filter(r => r.id !== id));
  };

  const startEditing = (rec: Recording) => {
    playUISound('click');
    setEditingId(rec.id);
    setNewName(rec.name);
  };

  const confirmRename = () => {
    playUISound('success');
    saveRecordings(recordings.map(r => r.id === editingId ? { ...r, name: newName } : r));
    setEditingId(null);
  };

  // Unified AI Dialect Rewriter & Smart Phonetic/Grammatical Tashkeel
  const handleAIPolish = async (mode: 'rewrite_dialect' | 'smart_tashkeel') => {
    if (!text.trim()) {
      setError('يرجى كتابة نص أولاً في المربع قبل التحويل أو التشكيل');
      return;
    }

    setIsPolishing(true);
    setPolishingMode(mode);
    setError(null);
    setPolishMessage(null);
    playUISound('click');

    const currentDialectObj = DIALECTS.find(d => d.id === selectedDialect);
    const activeRegion = currentDialectObj?.region || selectedRegion;

    try {
      const response = await fetch('/api/polish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-studio-client-id': getStudioClientId(),
        },
        body: JSON.stringify({
          text,
          mode: mode === 'smart_tashkeel' && activeRegion === 'fusha' ? 'fusha_tashkeel' : mode,
          dialectId: selectedDialect,
          dialectName: currentDialectObj?.name,
          dialectPrompt: currentDialectObj?.prompt,
          region: activeRegion
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.error || `خطأ في الاتصال بالخادم (${response.status})`);
      }

      const data = await response.json();
      if (data.text) {
        setOriginalTextBackup(text);
        const polishedOut =
          activeRegion === 'global_languages' || activeRegion === 'english'
            ? data.text.trim()
            : applyArabicPausalSukoon(data.text.trim());
        setText(polishedOut);
        setPolishMessage(
          mode === 'rewrite_dialect'
            ? `تم تحويل صياغة ومفردات النص إلى (${currentDialectObj?.name || 'اللهجة المختارة'}) مع تسكين الوقفات بنجاح!`
            : activeRegion === 'fusha'
              ? 'تم التشكيل النحوي الكامل للفصحى مع تسكين أواخر الجمل والوقفات (ْ) بدقة!'
              : `تم ضبط التشكيل الصوتي وتسكين الوقفات لـ (${currentDialectObj?.name || 'اللهجة المختارة'}) بنجاح!`
        );
        playUISound('success');
      } else {
        throw new Error('لم يرجع النموذج نصاً معدلاً');
      }
    } catch (err: any) {
      console.error("AI Polish error:", err);
      setError(`فشل معالجة النص بالذكاء الاصطناعي: ${err.message || err}`);
    } finally {
      setIsPolishing(false);
      setPolishingMode(null);
    }
  };

  const undoAIPolish = () => {
    if (originalTextBackup !== null) {
      playUISound('click');
      setText(originalTextBackup);
      setOriginalTextBackup(null);
      setPolishMessage(null);
    }
  };

  const handleClearSingleText = () => {
    if (!text.trim()) return;
    playUISound('delete');
    setOriginalTextBackup(text);
    setText('');
    setUploadedDocName(null);
    setPolishMessage(null);
    setError(null);
    try {
      localStorage.removeItem('egyptian_tts_draft_text');
    } catch {}
  };

  // Live Microphone Speech-to-Text Dictation (Web Speech API + Gemini Audio Transcription Fallback)
  const appendDictatedText = (target: 'single' | string, dictated: string) => {
    const clean = dictated.trim();
    if (!clean) return;
    if (target === 'single') {
      setText(prev => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
    } else {
      setDialogueLines(prev =>
        prev.map(line =>
          line.id === target
            ? { ...line, text: line.text.trim() ? `${line.text.trim()} ${clean}` : clean, audioBase64: undefined }
            : line
        )
      );
    }
    playUISound('success');
  };

  const stopMicrophoneDictation = () => {
    try {
      if (speechRecRef.current) {
        speechRecRef.current.stop();
      }
    } catch {}
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {}
    setIsRecordingMic(false);
  };

  const toggleMicrophoneDictation = async (target: 'single' | string) => {
    playUISound('click');
    setError(null);

    if (isRecordingMic) {
      stopMicrophoneDictation();
      return;
    }

    setActiveMicTarget(target);
    speechTranscriptRef.current = '';
    recordedChunksRef.current = [];

    // Map current dialect/region to SpeechRecognition locale
    const dialectLocaleMap: Partial<Record<Dialect, string>> = {
      american_english: 'en-US',
      british_english: 'en-GB',
      french_lang: 'fr-FR',
      spanish_lang: 'es-ES',
      german_lang: 'de-DE',
      italian_lang: 'it-IT',
      turkish_lang: 'tr-TR',
      russian_lang: 'ru-RU',
      hindi_lang: 'hi-IN',
      japanese_lang: 'ja-JP',
    };
    const langMap: Record<DialectRegion, string> = {
      egypt: 'ar-EG',
      fusha: 'ar-SA',
      modern_arabic: 'ar-EG',
      gulf: 'ar-SA',
      levant: 'ar-SY',
      maghreb: 'ar-MA',
      global_languages: dialectLocaleMap[selectedDialect] || 'en-US',
    };
    const recLang = dialectLocaleMap[selectedDialect] || langMap[selectedRegion] || 'ar-EG';

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setIsRecordingMic(true);

      // Start browser SpeechRecognition in parallel if available for fast recognition
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.lang = recLang;
          recognition.continuous = true;
          recognition.interimResults = false;
          recognition.onresult = (event: any) => {
            let finalChunk = '';
            for (let i = event.resultIndex; i < event.results.length; ++i) {
              if (event.results[i].isFinal) {
                finalChunk += event.results[i][0].transcript + ' ';
              }
            }
            if (finalChunk.trim()) {
              speechTranscriptRef.current += ' ' + finalChunk.trim();
            }
          };
          recognition.start();
          speechRecRef.current = recognition;
        } catch {
          speechRecRef.current = null;
        }
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setIsRecordingMic(false);

        // Wait briefly for SpeechRecognition final event
        await new Promise(r => setTimeout(r, 250));
        if (speechTranscriptRef.current.trim()) {
          appendDictatedText(target, speechTranscriptRef.current);
          setActiveMicTarget(null);
          return;
        }

        // Fallback to Gemini server-side audio transcription
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) {
          setActiveMicTarget(null);
          return;
        }

        setIsTranscribingMic(true);
        try {
          const base64Audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = reader.result?.toString().split(',')[1];
              if (res) resolve(res);
              else reject(new Error('فشل قراءة التسجيل الصوتي'));
            };
            reader.onerror = () => reject(new Error('خطأ في قراءة الصوت'));
            reader.readAsDataURL(blob);
          });

          const response = await fetch('/api/transcribe-audio', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-studio-client-id': getStudioClientId(),
            },
            body: JSON.stringify({
              base64: base64Audio,
              mimeType: (recorder.mimeType || 'audio/webm').split(';')[0],
            }),
          });

          if (!response.ok) {
            const errData = await response.json().catch(() => null);
            throw new Error(errData?.error || 'تعذر تحويل الصوت إلى نص');
          }
          const data = await response.json();
          if (data.text) {
            appendDictatedText(target, data.text);
          }
        } catch (err: any) {
          setError(err.message || 'حدث خطأ أثناء الإملاء الصوتي');
        } finally {
          setIsTranscribingMic(false);
          setActiveMicTarget(null);
        }
      };

      recorder.start();
    } catch (err: any) {
      console.error('Microphone access error:', err);
      setIsRecordingMic(false);
      setActiveMicTarget(null);
      setError('يرجى السماح بصلاحية الميكروفون في المتصفح لاستخدام الإملاء الصوتي المباشر.');
    }
  };

  // AI Dialogue Script & Scene Generator Handler
  const handleGenerateAIScene = async () => {
    if (!dialogueTopic.trim()) {
      setError('يرجى كتابة فكرة المشهد أو موضوع الحوار أولاً (مثال: مواجهة في حارة شعبية، أو نقاش طريف بين صديقين)');
      return;
    }

    setIsGeneratingAIScene(true);
    setError(null);
    playUISound('click');

    const currentDialectObj = DIALECTS.find(d => d.id === selectedDialect);

    try {
      const response = await fetch('/api/generate-dialogue', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-studio-client-id': getStudioClientId(),
        },
        body: JSON.stringify({
          topic: dialogueTopic.trim(),
          linesCount: dialogueSceneLinesCount,
          dialectId: selectedDialect,
          dialectName: currentDialectObj?.name || 'مصري قاهري',
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.error || `فشل توليد المشهد (${response.status})`);
      }

      const data = await response.json();
      if (Array.isArray(data.lines) && data.lines.length > 0) {
        const validPersonas = new Set(PERSONAS.map(p => p.id));
        const validTones = new Set(TONES.map(t => t.id));
        const validDialects = new Set(DIALECTS.map(d => d.id));

        const generated: DialogueLine[] = data.lines.map((item: any, idx: number) => ({
          id: `${Date.now()}_${idx}`,
          persona: validPersonas.has(item.persona) ? item.persona : (idx % 2 === 0 ? 'tarek' : 'aser'),
          tone: validTones.has(item.tone) ? item.tone : 'calm',
          dialect: validDialects.has(item.dialect) ? item.dialect : selectedDialect,
          text: String(item.text || '').trim(),
        })).filter((l: DialogueLine) => l.text.length > 0);

        if (generated.length > 0) {
          setDialogueLines(generated);
          playUISound('success');
        } else {
          throw new Error('لم يتم إرجاع أسطر حوار صالحة');
        }
      } else {
        throw new Error('لم يتمكن النموذج من كتابة السيناريو');
      }
    } catch (err: any) {
      console.error('AI Scene generation error:', err);
      setError(err.message || 'حدث خطأ أثناء توليد المشهد الحواري بالذكاء الاصطناعي');
    } finally {
      setIsGeneratingAIScene(false);
    }
  };

  const copyTextToClipboard = async () => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopySuccess(true);
      playUISound('click');
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (e) {
      console.error(e);
    }
  };

  const cancelSpeakGeneration = () => {
    if (activeSpeakAbortRef.current) {
      activeSpeakAbortRef.current.abort();
      activeSpeakAbortRef.current = null;
    }
    setIsLoading(false);
    setChunkProgress(null);
    setLoadingStatusText('');
  };

  // Studio VO Step 1: Select Dialect Card
  const handleSelectDialectCard = (card: StudioVODialectCard) => {
    playUISound('click');
    setSelectedDialectCardId(card.id);
    setSelectedRegion(card.region);
    setSelectedDialect(card.defaultDialect);
    const matchingNarrator =
      STUDIO_VO_NARRATORS.find(n => n.dialectCardId === card.id) || STUDIO_VO_NARRATORS[0];
    if (matchingNarrator) {
      setSelectedNarrator(matchingNarrator);
      setSelectedPersona(matchingNarrator.personaId);
      setSelectedTone(matchingNarrator.defaultTone);
      setEqBass(matchingNarrator.eqPreset.bass);
      setEqMid(matchingNarrator.eqPreset.mid);
      setEqTreble(matchingNarrator.eqPreset.treble);
    }
  };

  // Studio VO Step 2: Select Narrator
  const handleSelectNarrator = (narrator: StudioVONarrator) => {
    playUISound('click');
    setActiveClonedVoiceId(null);
    setSelectedNarrator(narrator);
    setSelectedPersona(narrator.personaId);
    setSelectedTone(narrator.defaultTone);
    setSelectedSpeed(narrator.defaultSpeed);
    setPerformanceSliders(prev => ({ ...prev, speedLevel: narrator.defaultSpeed }));
    setEqBass(narrator.eqPreset.bass);
    setEqMid(narrator.eqPreset.mid);
    setEqTreble(narrator.eqPreset.treble);
  };

  // Studio VO Step 3: Change 6 Performance Sliders
  const handleChangePerformanceSliders = (updated: StudioVOPerformanceSettings) => {
    setPerformanceSliders(updated);
    const closestSpeed: SpeedLimit =
      updated.speedLevel <= 0.63
        ? 0.5
        : updated.speedLevel <= 0.88
          ? 0.75
          : updated.speedLevel <= 1.12
            ? 1
            : updated.speedLevel <= 1.37
              ? 1.25
              : 1.5;
    setSelectedSpeed(closestSpeed);
    const baseEq = selectedNarrator.eqPreset;
    const warmthDelta = Math.round(((updated.warmth - 50) / 50) * 3);
    const depthDelta = Math.round(((updated.toneDepth - 50) / 50) * 4);
    setEqBass(Math.max(-12, Math.min(12, baseEq.bass + depthDelta)));
    setEqMid(Math.max(-12, Math.min(12, baseEq.mid + warmthDelta)));
  };

  // Quick Sample Preview for Step 1 & Step 2 cards
  const handlePlaySamplePreview = async (
    sampleId: string,
    sampleText: string,
    narrator: StudioVONarrator,
    dialect: Dialect
  ) => {
    if (previewingSampleId) return;
    playUISound('click');
    setPreviewingSampleId(sampleId);
    setError(null);

    try {
      const dialectObj = DIALECTS.find(d => d.id === dialect) || DIALECTS[0];
      const cleanedSample = stripColloquialFormalTanween(sampleText, dialect);
      const perfPrompt = buildStudioVOPerformancePrompt({
        narrator,
        sliders: performanceSliders,
        dialectId: dialect,
        dialectName: dialectObj.name,
        regionId: dialectObj.region,
      });

      const { spokenText, styleDirective } = prepareSpokenTranscriptAndStyle(
        cleanedSample,
        [perfPrompt, dialectObj.prompt, narrator.fixedPersonaPrompt],
        {
          mode: 'single',
          naturalBreathing: true,
          structuredStyle: {
            dialectPrompt: dialectObj.prompt,
            personaOrVoicePrompt: `${narrator.fixedPersonaPrompt} | ${perfPrompt}`,
            naturalBreathing: true,
          },
        }
      );

      const { audioBase64, meta } = await callServerTTS(spokenText, styleDirective, narrator.geminiVoice, {
        useVoiceDesign: true,
        targetPitchHz: narrator.targetPitchHz,
        autoLockPitch: true,
        pitchDetuneCents: narrator.pitchDetuneCents + performanceSliders.pitchLevel,
        formantShiftCents: narrator.formantShiftCents,
        dialectId: dialect,
        regionId: dialectObj.region,
        systemInstruction: buildDialectSystemInstruction(dialect, dialectObj.region),
      });

      if (audioBase64) {
        playUISound('success');
        loadAudioToPlayer(audioBase64, `معاينة: ${narrator.name} (${dialectObj.country})`, true, meta);
      }
    } catch (err: any) {
      setError(err?.message || 'تعذر تشغيل المعاينة الصوتية السريعة.');
    } finally {
      setPreviewingSampleId(null);
    }
  };

  // Single Segment TTS helper for Audiobook Studio & Podcast Studio
  const handleGenerateHubSegmentTTS = async (params: {
    text: string;
    persona: Persona;
    tone: Tone;
    dialect: Dialect;
    extraPrompt?: string;
  }): Promise<string> => {
    const personaObj = PERSONAS.find(p => p.id === params.persona) || PERSONAS[0];
    const toneObj = TONES.find(t => t.id === params.tone) || TONES[0];
    const dialectObj = DIALECTS.find(d => d.id === params.dialect) || DIALECTS[0];
    const matchedNarrator =
      STUDIO_VO_NARRATORS.find(n => n.personaId === params.persona) || STUDIO_VO_NARRATORS[0];

    const cleanedText = stripColloquialFormalTanween(params.text, params.dialect);
    const { spokenText, styleDirective } = prepareSpokenTranscriptAndStyle(
      cleanedText,
      [
        dialectObj.prompt,
        toneObj.prompt,
        matchedNarrator.fixedPersonaPrompt || personaObj.prompt,
        params.extraPrompt,
      ],
      {
        mode: 'single',
        naturalBreathing: true,
        structuredStyle: {
          dialectPrompt: dialectObj.prompt,
          tonePrompt: toneObj.prompt,
          personaOrVoicePrompt: matchedNarrator.fixedPersonaPrompt || personaObj.prompt,
          notes: params.extraPrompt,
          naturalBreathing: true,
        },
      }
    );

    const { audioBase64 } = await callServerTTS(
      spokenText,
      styleDirective,
      matchedNarrator.geminiVoice || (personaObj.voice as any) || 'Charon',
      {
        useVoiceDesign: true,
        targetPitchHz: matchedNarrator.targetPitchHz,
        autoLockPitch: true,
        pitchDetuneCents: matchedNarrator.pitchDetuneCents,
        formantShiftCents: matchedNarrator.formantShiftCents,
        dialectId: dialectObj.id,
        regionId: dialectObj.region,
        systemInstruction: buildDialectSystemInstruction(dialectObj.id, dialectObj.region),
      }
    );
    return audioBase64;
  };

  // Single Voice TTS Generation (Supports Studio VO 4-Step Narrators + Sliders, Approximated Voice Timbre Profiles, and Standard Personas)
  const handleSpeak = async () => {
    if (!text.trim()) {
      setError('يرجى كتابة نص أو استيراد ملف مستند أولاً');
      return;
    }

    if (wordCount > MAX_WORDS) {
      setError(`النص يتجاوز الحد المسموح به في المرة الواحدة (${wordCount} كلمة من أصل ${MAX_WORDS} كلمة كحد أقصى). يرجى تقليل النص قليلاً أو تقسيمه للحصول على أفضل جودة صوتية.`);
      return;
    }

    if (activeSpeakAbortRef.current) {
      activeSpeakAbortRef.current.abort();
    }
    const abortController = new AbortController();
    activeSpeakAbortRef.current = abortController;

    playUISound('click');
    setIsLoading(true);
    setChunkProgress({ current: 1, total: 1 });
    setLoadingStatusText('جاري تحضير النص وإرسال الطلب...');
    setError(null);

    try {
      const persona = PERSONAS.find(p => p.id === selectedPersona);
      const tone = TONES.find(t => t.id === selectedTone);
      const dialect = DIALECTS.find(d => d.id === selectedDialect);
      const speed = SPEEDS.find(s => s.id === selectedSpeed);

      const cleanedDialectText = stripColloquialFormalTanween(text, selectedDialect);
      const studioVoPerfPrompt = buildStudioVOPerformancePrompt({
        narrator: selectedNarrator,
        sliders: performanceSliders,
        dialectId: selectedDialect,
        dialectName: dialect?.name || 'مصري قاهري',
        regionId: dialect?.region || selectedRegion,
      });

      const styleParts = activeClonedVoice
        ? [
            activeClonedVoice.voiceDesignDirective,
            activeClonedVoice.styleDirective !== activeClonedVoice.voiceDesignDirective
              ? activeClonedVoice.styleDirective
              : undefined,
            studioVoPerfPrompt,
            dialect?.prompt,
            tone?.prompt,
            speed?.prompt,
            notes && notes !== activeClonedVoice.voiceDesignDirective ? notes : undefined,
            autoEmotion ? 'تكيف تلقائياً مع المشاعر الدرامية في سياق الجمل' : undefined,
          ]
        : [
            studioVoPerfPrompt,
            dialect?.prompt,
            tone?.prompt,
            selectedNarrator.fixedPersonaPrompt || persona?.prompt || (persona?.name ? `بأسلوب ${persona.name}` : undefined),
            speed?.prompt,
            notes ? notes : undefined,
            autoEmotion ? 'تكيف تلقائياً مع المشاعر الدرامية في سياق الجمل' : undefined,
          ];

      const { spokenText, styleDirective } = prepareSpokenTranscriptAndStyle(cleanedDialectText, styleParts, {
        mode: 'single',
        naturalBreathing,
        structuredStyle: {
          dialectPrompt: dialect?.prompt,
          tonePrompt: tone?.prompt,
          speedPrompt: speed?.prompt,
          personaPrompt: activeClonedVoice
            ? activeClonedVoice.voiceDesignDirective
            : `${selectedNarrator.fixedPersonaPrompt} | ${studioVoPerfPrompt}`,
          naturalBreathing,
          extraNotes: [
            notes && notes !== activeClonedVoice?.voiceDesignDirective ? notes : undefined,
            autoEmotion ? 'تكيف تلقائياً مع المشاعر الدرامية في سياق الجمل' : undefined,
          ],
        },
      });

      const chosenBaseVoice = activeClonedVoice
        ? activeClonedVoice.baseVoice
        : (selectedNarrator.geminiVoice || (persona?.voice as any) || 'Kore');

      const { audioBase64, meta } = await callServerTTS(spokenText, styleDirective, chosenBaseVoice, {
        useVoiceDesign: true,
        targetPitchHz: activeClonedVoice ? activeClonedVoice.targetPitchHz : selectedNarrator.targetPitchHz,
        autoLockPitch: activeClonedVoice ? activeClonedVoice.autoLockPitch : true,
        pitchDetuneCents: activeClonedVoice
          ? activeClonedVoice.pitchDetuneCents || 0
          : selectedNarrator.pitchDetuneCents + performanceSliders.pitchLevel,
        formantShiftCents: activeClonedVoice
          ? activeClonedVoice.formantShiftCents || 0
          : selectedNarrator.formantShiftCents,
        spectralBandsDb: activeClonedVoice?.spectralBandsDb,
        spectralMatchRatio: activeClonedVoice?.spectralMatchRatio ?? 0.85,
        dialectId: selectedDialect,
        regionId: dialect?.region || selectedRegion,
        systemInstruction: buildDialectSystemInstruction(selectedDialect, dialect?.region || selectedRegion),
        signal: abortController.signal,
        onChunkProgress: (current, total) => {
          setChunkProgress({ current, total });
          setLoadingStatusText(`جاري توليد المقطع ${current} من ${total}...`);
        },
        onRetryStatus: (msg) => {
          setLoadingStatusText(msg);
        },
        onRawUnshiftedAudio: activeClonedVoice
          ? (rawPcm) => setUncalibratedClonedRawPcmBase64(rawPcm)
          : undefined,
      });

      if (audioBase64) {
        playUISound('success');
        const shortSnippet = text.length > 30 ? text.substring(0, 30) + '...' : text;
        const clipTitle = activeClonedVoice
          ? `[${activeClonedVoice.name}] ${shortSnippet}`
          : `[${selectedNarrator.name}] ${shortSnippet}`;
        loadAudioToPlayer(audioBase64, clipTitle, true, meta);
      } else {
        throw new Error('فشل توليد الصوت من الخادم');
      }
    } catch (err: any) {
      if (err?.message?.includes('تم إلغاء الطلب')) {
        setError('تم إلغاء طلب توليد الصوت بناءً على طلبك.');
      } else {
        setError(err.message || 'حدث خطأ أثناء المحاولة');
      }
    } finally {
      if (activeSpeakAbortRef.current === abortController) {
        activeSpeakAbortRef.current = null;
      }
      setIsLoading(false);
      setChunkProgress(null);
      setLoadingStatusText('');
    }
  };

  // Helper to resolve or infer a CharacterCastMapping for a character name written before ':'
  const resolveCharacterCastMapping = (
    rawSpeakerName: string,
    charIndex: number,
    existingCastList: CharacterCastMapping[]
  ): CharacterCastMapping => {
    const cleanName = rawSpeakerName.trim() || `شخصية ${charIndex + 1}`;
    const normTarget = normalizeArabicSearch(cleanName);

    // 1. Check if already in participating character castings
    const foundExisting = existingCastList.find(
      c => normalizeArabicSearch(c.characterName) === normTarget
    );
    if (foundExisting) {
      return foundExisting;
    }

    // 2. Check if matches a saved Cloned Voice name
    const foundCloned = clonedVoices.find(
      cv => normalizeArabicSearch(cv.name) === normTarget || normalizeArabicSearch(cv.name).includes(normTarget)
    );
    if (foundCloned) {
      return {
        characterName: cleanName,
        persona: foundCloned.recommendedPersona,
        clonedVoiceId: foundCloned.id,
        dialect: foundCloned.recommendedDialect || selectedDialect || 'cairo',
        tone: foundCloned.recommendedTone || 'calm',
      };
    }

    // 3. Heuristic match against studio personas
    let inferredPersona: Persona = 'aser';
    let inferredTone: Tone = 'calm';

    if (/طارق|معلم|فتو[ةه]|ريس|باشا|زعيم/.test(normTarget)) {
      inferredPersona = 'tarek';
      inferredTone = 'commanding';
    } else if (/اسر|احمد|محمد|كريم|شاب|بطل|محمود شاب/.test(normTarget)) {
      inferredPersona = 'aser';
    } else if (/سار[ةه]|نور|ياسمين|مها|ريم|فتا[ةه]|بنت|شاب[ةه]/.test(normTarget)) {
      inferredPersona = 'sara';
    } else if (/خديج[ةه]|ام |الام|مدام|هانم|زوج[ةه]|سيد[ةه]/.test(normTarget)) {
      inferredPersona = 'khadija';
      inferredTone = 'kind';
    } else if (/جد|حاج|شيخ|عجوز|عم محمود/.test(normTarget)) {
      inferredPersona = 'grandpa_mahmoud';
    } else if (/دكتور|طبيب|سامح|استاذ|مفكر/.test(normTarget)) {
      inferredPersona = 'dr_sameh';
    } else if (/ليل[ىي]|مذيع[ةه]|راوي[ةه]|راوي|سارد/.test(normTarget)) {
      inferredPersona = 'layla';
    } else if (/عمر|طفل|ولد صغير/.test(normTarget)) {
      inferredPersona = 'omar';
    } else if (/مريم|طفل[ةه]|بنت صغير[ةه]/.test(normTarget)) {
      inferredPersona = 'mariam';
    } else if (/شبح|عفريت|وحش|شيطان|ظل/.test(normTarget)) {
      inferredPersona = 'demon';
      inferredTone = 'scary';
    } else if (/مجرم|بلطجي|لص/.test(normTarget)) {
      inferredPersona = 'criminal_male';
      inferredTone = 'angry';
    } else if (/john|alex|sam|david|مارك|جون/i.test(normTarget)) {
      inferredPersona = 'john_us';
    } else {
      const rotation: Persona[] = ['tarek', 'aser', 'sara', 'khadija', 'dr_sameh', 'layla', 'grandpa_mahmoud', 'omar'];
      inferredPersona = rotation[charIndex % rotation.length];
    }

    return {
      characterName: cleanName,
      persona: inferredPersona,
      dialect: selectedDialect || 'cairo',
      tone: inferredTone,
    };
  };

  // Parse a full multi-speaker script (or SRT/TXT/DOCX/PDF text) into DialogueLines & Character Castings
  // In Dialogue Mode, treats text before ':' as speaker name ONLY if it matches a known character/persona/voice or if forceDialogueSplit is enabled.
  const parseFullScriptAndExtractCast = (rawScriptInput?: string) => {
    const sourceText = typeof rawScriptInput === 'string' ? rawScriptInput : fullScriptText;
    if (!sourceText.trim()) {
      setError('يرجى كتابة أو لصق نص المشهد الحواري أو رفع ملف نصي أولاً');
      return;
    }

    playUISound('click');
    setError(null);

    const rawLines = sourceText.split(/\r?\n/);
    const updatedCastList: CharacterCastMapping[] = [...characterCastings];
    const parsedDialogueLines: DialogueLine[] = [];

    let pendingSrtStartSec: number | undefined = undefined;
    let pendingSrtEndSec: number | undefined = undefined;
    let pendingSrtLabel: string | undefined = undefined;

    for (let i = 0; i < rawLines.length; i++) {
      const lineStr = rawLines[i].trim();
      if (!lineStr) continue;

      // Ignore pure SRT numeric index lines ("1", "2", "3"...)
      if (/^\d+$/.test(lineStr)) {
        continue;
      }

      // Detect standalone SRT/VTT timestamp range line: e.g. "00:00:04,000 --> 00:00:08,500" or "00:04 - 00:08"
      const srtMatch = lineStr.match(
        /^(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*(?:-->|->|-|–)\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)$/
      );
      if (srtMatch) {
        pendingSrtStartSec = parseSingleTimestampToSeconds(srtMatch[1]);
        pendingSrtEndSec = parseSingleTimestampToSeconds(srtMatch[2]);
        pendingSrtLabel = `${srtMatch[1].split(/[.,]/)[0]} - ${srtMatch[2].split(/[.,]/)[0]}`;
        continue;
      }

      const currentKnownSpeakers = [
        ...knownSpeakerNames,
        ...updatedCastList.map(c => c.characterName),
      ];
      const splitResult = splitDialogueColonLine(lineStr, {
        mode: 'dialogue',
        knownSpeakers: currentKnownSpeakers,
        forceDialogueSplit,
      });

      if (splitResult.hasColonPrefix) {
        const speakerName = splitResult.speakerName || updatedCastList[parsedDialogueLines.length % Math.max(1, updatedCastList.length)]?.characterName || `شخصية ${(parsedDialogueLines.length % 2) + 1}`;
        const startTimeSec = splitResult.startTimeSec !== undefined ? splitResult.startTimeSec : pendingSrtStartSec;
        const endTimeSec = splitResult.endTimeSec !== undefined ? splitResult.endTimeSec : pendingSrtEndSec;
        const timestampLabel = splitResult.timestampLabel || pendingSrtLabel;

        pendingSrtStartSec = undefined;
        pendingSrtEndSec = undefined;
        pendingSrtLabel = undefined;

        const cast = resolveCharacterCastMapping(speakerName, updatedCastList.length, updatedCastList);
        if (!updatedCastList.some(c => normalizeArabicSearch(c.characterName) === normalizeArabicSearch(cast.characterName))) {
          updatedCastList.push(cast);
        }

        parsedDialogueLines.push({
          id: `${Date.now()}_${i}_${parsedDialogueLines.length}`,
          persona: cast.persona,
          clonedVoiceId: cast.clonedVoiceId,
          dialect: cast.dialect,
          tone: cast.tone,
          speakerName: cast.characterName,
          timestampLabel,
          startTimeSec,
          endTimeSec,
          text: splitResult.spokenBody, // ONLY the text after the colon ':' is stored as spoken text when matched!
        });
      } else {
        // Line has no recognized speaker colon prefix: keep the full line intact
        const fallbackCast =
          updatedCastList[parsedDialogueLines.length % Math.max(1, updatedCastList.length)] ||
          resolveCharacterCastMapping(`شخصية ${(parsedDialogueLines.length % 2) + 1}`, parsedDialogueLines.length, updatedCastList);

        if (!updatedCastList.some(c => normalizeArabicSearch(c.characterName) === normalizeArabicSearch(fallbackCast.characterName))) {
          updatedCastList.push(fallbackCast);
        }

        parsedDialogueLines.push({
          id: `${Date.now()}_${i}_${parsedDialogueLines.length}`,
          persona: fallbackCast.persona,
          clonedVoiceId: fallbackCast.clonedVoiceId,
          dialect: fallbackCast.dialect,
          tone: fallbackCast.tone,
          speakerName: fallbackCast.characterName,
          timestampLabel: pendingSrtLabel,
          startTimeSec: pendingSrtStartSec,
          endTimeSec: pendingSrtEndSec,
          text: lineStr,
        });

        pendingSrtStartSec = undefined;
        pendingSrtEndSec = undefined;
        pendingSrtLabel = undefined;
      }
    }

    if (parsedDialogueLines.length === 0) {
      setError('لم يتم العثور على جمل منطوقة في النص المدخل.');
      return;
    }

    setCharacterCastings(updatedCastList);
    setDialogueLines(parsedDialogueLines);
    const timedCount = parsedDialogueLines.filter(l => l.startTimeSec !== undefined).length;
    setScriptParseFeedback(
      `تم تحليل المشهد بنجاح: ${parsedDialogueLines.length} جملة حوارية · ${updatedCastList.length} شخصيات مشاركة${
        timedCount > 0 ? ` · ${timedCount} توقيت زمني مضبوط` : ''
      } (${forceDialogueSplit ? 'تفسير صريح لكل سطر بنقطتين كحوار' : 'تم فصل أسماء الشخصيات المعروفة قبل النقطتين مع حماية الجمل العادية والروابط'}).`
    );
    playUISound('success');
  };

  // Update a character's voice/dialect/tone in the Participating Characters Casting Table and sync all their lines
  const updateCharacterCast = (characterName: string, updates: Partial<CharacterCastMapping>) => {
    playUISound('click');
    const normTarget = normalizeArabicSearch(characterName);

    setCharacterCastings(prev =>
      prev.map(c => (normalizeArabicSearch(c.characterName) === normTarget ? { ...c, ...updates } : c))
    );

    setDialogueLines(prev =>
      prev.map(line => {
        if (normalizeArabicSearch(line.speakerName || '') !== normTarget) return line;
        return {
          ...line,
          ...(updates.persona !== undefined ? { persona: updates.persona } : {}),
          ...('clonedVoiceId' in updates ? { clonedVoiceId: updates.clonedVoiceId } : {}),
          ...(updates.dialect !== undefined ? { dialect: updates.dialect } : {}),
          ...(updates.tone !== undefined ? { tone: updates.tone } : {}),
          audioBase64: undefined,
        };
      })
    );
  };

  // Pre-select / Add a participating character to the scene casting table
  const addParticipatingCharacter = (customName?: string, voiceSelectionKey?: string) => {
    const rawName = (customName !== undefined ? customName : newCastCharacterName).trim();
    const vKey = voiceSelectionKey || newCastVoiceKey;

    let chosenPersona: Persona = 'aser';
    let chosenClonedId: string | undefined = undefined;
    let chosenDialect: Dialect = selectedDialect || 'cairo';
    let chosenTone: Tone = 'calm';
    let fallbackDisplayName = 'شخصية جديدة';

    if (vKey.startsWith('cloned:')) {
      const cId = vKey.replace('cloned:', '');
      const cv = clonedVoices.find(v => v.id === cId);
      if (cv) {
        chosenPersona = cv.recommendedPersona;
        chosenClonedId = cv.id;
        chosenDialect = cv.recommendedDialect || chosenDialect;
        chosenTone = cv.recommendedTone || 'calm';
        fallbackDisplayName = cv.name;
      }
    } else {
      const pObj = PERSONAS.find(p => p.id === vKey) || PERSONAS[0];
      chosenPersona = pObj.id;
      fallbackDisplayName = pObj.name.split('(')[0].trim();
    }

    const finalCharName = rawName || fallbackDisplayName;
    const normTarget = normalizeArabicSearch(finalCharName);

    playUISound('click');
    setCharacterCastings(prev => {
      const exists = prev.some(c => normalizeArabicSearch(c.characterName) === normTarget);
      if (exists) {
        return prev.map(c =>
          normalizeArabicSearch(c.characterName) === normTarget
            ? { ...c, persona: chosenPersona, clonedVoiceId: chosenClonedId, dialect: chosenDialect, tone: chosenTone }
            : c
        );
      }
      return [
        ...prev,
        {
          characterName: finalCharName,
          persona: chosenPersona,
          clonedVoiceId: chosenClonedId,
          dialect: chosenDialect,
          tone: chosenTone,
        },
      ];
    });

    if (customName === undefined) {
      setNewCastCharacterName('');
    }
  };

  const removeParticipatingCharacter = (characterName: string) => {
    playUISound('delete');
    const normTarget = normalizeArabicSearch(characterName);
    setCharacterCastings(prev => prev.filter(c => normalizeArabicSearch(c.characterName) !== normTarget));
  };

  // Insert "CharacterName (MM:SS): " at the bottom of the full script editor for rapid writing
  const insertCharacterCueIntoScript = (characterName: string) => {
    playUISound('click');
    const linesCount = fullScriptText.trim() ? fullScriptText.trim().split(/\r?\n/).length : 0;
    const suggestedSec = linesCount * 4;
    const ts = formatSecondsToTimestamp(suggestedSec);
    const prefixLine = `${characterName} (${ts}): `;
    setFullScriptText(prev => (prev.trim() ? `${prev.trimEnd()}\n${prefixLine}` : prefixLine));
  };

  // Upload a full script file (.txt, .srt, .vtt, .docx, .pdf) directly into the Multi-Speaker Dialogue Studio
  const handleDialogueScriptFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 12 * 1024 * 1024) {
      setError('حجم ملف السيناريو كبير جداً. الحد الأقصى المسموح به هو 12 ميجابايت.');
      e.target.value = '';
      return;
    }

    setIsParsingScriptFile(true);
    setScriptFileName(file.name);
    setError(null);
    setScriptParseFeedback(null);
    playUISound('click');

    const lowerName = file.name.toLowerCase();

    try {
      if (lowerName.endsWith('.txt') || lowerName.endsWith('.srt') || lowerName.endsWith('.vtt') || lowerName.endsWith('.md')) {
        const content = await file.text();
        if (!content.trim()) {
          throw new Error('الملف النصي فارغ.');
        }
        setFullScriptText(content.trim());
        parseFullScriptAndExtractCast(content.trim());
      } else if (lowerName.endsWith('.docx')) {
        const arrayBuffer = await file.arrayBuffer();
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ arrayBuffer });
        const extracted = result.value?.trim() || '';
        if (!extracted) {
          throw new Error('لم يتم العثور على نص داخل ملف Word.');
        }
        setFullScriptText(extracted);
        parseFullScriptAndExtractCast(extracted);
      } else if (lowerName.endsWith('.pdf')) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const b64 = reader.result?.toString().split(',')[1];
            if (b64) resolve(b64);
            else reject(new Error('تعذر قراءة ملف PDF'));
          };
          reader.onerror = () => reject(new Error('تعذر قراءة ملف PDF'));
          reader.readAsDataURL(file);
        });

        const res = await fetch('/api/extract-pdf', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-studio-client-id': getStudioClientId(),
          },
          body: JSON.stringify({ base64 }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          throw new Error(errData?.error || `فشل استخراج النص من PDF (${res.status})`);
        }
        const data = await res.json();
        const extracted = String(data?.text || '').trim();
        if (!extracted) {
          throw new Error('لم يرجع الخادم نصاً من ملف PDF.');
        }
        setFullScriptText(extracted);
        parseFullScriptAndExtractCast(extracted);
      } else {
        throw new Error('صيغة الملف غير مدعومة. يرجى رفع ملف نصي (.txt أو .srt) أو Word (.docx) أو PDF (.pdf).');
      }
    } catch (err: any) {
      setError(err?.message || 'حدث خطأ أثناء قراءة ملف السيناريو.');
      setScriptFileName(null);
    } finally {
      setIsParsingScriptFile(false);
      e.target.value = '';
    }
  };

  // Dialogue Studio Line Management
  const addDialogueLine = () => {
    playUISound('click');
    const lastLine = dialogueLines[dialogueLines.length - 1];
    const nextCast =
      characterCastings.length > 0
        ? characterCastings[dialogueLines.length % characterCastings.length]
        : null;
    const nextPersona: Persona = nextCast
      ? nextCast.persona
      : lastLine?.persona === 'tarek'
        ? 'aser'
        : 'tarek';
    const nextStartSec =
      typeof lastLine?.startTimeSec === 'number' ? lastLine.startTimeSec + 4 : dialogueLines.length * 4;
    const newLine: DialogueLine = {
      id: Date.now().toString(),
      persona: nextPersona,
      clonedVoiceId: nextCast?.clonedVoiceId || activeClonedVoice?.id,
      tone: nextCast?.tone || 'calm',
      dialect: nextCast?.dialect || lastLine?.dialect || selectedDialect || 'cairo',
      speakerName: nextCast?.characterName || (PERSONAS.find(p => p.id === nextPersona)?.name.split('(')[0].trim() || 'شخصية'),
      timestampLabel: formatSecondsToTimestamp(nextStartSec),
      startTimeSec: nextStartSec,
      text: '',
    };
    setDialogueLines([...dialogueLines, newLine]);
  };

  const updateDialogueLine = (id: string, updates: Partial<DialogueLine>) => {
    setDialogueLines(dialogueLines.map(line => {
      if (line.id !== id) return line;
      const willContentChange = ('text' in updates && updates.text !== line.text) ||
                                ('persona' in updates && updates.persona !== line.persona) ||
                                ('clonedVoiceId' in updates && updates.clonedVoiceId !== line.clonedVoiceId) ||
                                ('tone' in updates && updates.tone !== line.tone) ||
                                ('dialect' in updates && updates.dialect !== line.dialect);
      return {
        ...line,
        ...updates,
        ...(willContentChange ? { audioBase64: undefined } : {})
      };
    }));
  };

  const removeDialogueLine = (id: string) => {
    playUISound('delete');
    setDialogueLines(dialogueLines.filter(line => line.id !== id));
  };

  // Preview an individual dialogue line
  const previewDialogueLine = async (line: DialogueLine) => {
    if (!line.text.trim()) {
      setError('السطر فارغ، اكتب كلاماً للشخصية أولاً');
      return;
    }

    updateDialogueLine(line.id, { isGenerating: true });
    playUISound('click');

    try {
      const inlineColonSplit = splitDialogueColonLine(line.text, {
        mode: 'dialogue',
        knownSpeakers: knownSpeakerNames,
        forceDialogueSplit,
      });
      const effectiveSpokenInput = inlineColonSplit.hasColonPrefix ? inlineColonSplit.spokenBody : line.text;

      const lineClonedVoice = line.clonedVoiceId
        ? clonedVoices.find(v => v.id === line.clonedVoiceId)
        : null;
      const persona = PERSONAS.find(p => p.id === line.persona);
      const tone = TONES.find(t => t.id === line.tone);
      const lineDialect = DIALECTS.find(d => d.id === (line.dialect || 'cairo')) || DIALECTS[0];

      const { spokenText, styleDirective } = prepareSpokenTranscriptAndStyle(
        effectiveSpokenInput,
        lineClonedVoice
          ? [
              lineClonedVoice.voiceDesignDirective,
              lineClonedVoice.styleDirective !== lineClonedVoice.voiceDesignDirective
                ? lineClonedVoice.styleDirective
                : undefined,
              lineDialect.prompt,
              tone?.prompt,
            ]
          : [
              lineDialect.prompt,
              tone?.prompt,
              persona?.prompt || (persona?.name ? `بأسلوب ${persona.name}` : undefined),
            ],
        {
          mode: 'dialogue',
          knownSpeakers: knownSpeakerNames,
          forceDialogueSplit,
          naturalBreathing,
          structuredStyle: {
            dialectPrompt: lineDialect.prompt,
            tonePrompt: tone?.prompt,
            naturalBreathing,
            personaPrompt: lineClonedVoice
              ? lineClonedVoice.voiceDesignDirective
              : (persona?.prompt || (persona?.name ? `بأسلوب ${persona.name}` : undefined)),
          },
        }
      );

      const voiceToUse = lineClonedVoice ? lineClonedVoice.baseVoice : ((persona?.voice as any) || 'Charon');
      const { audioBase64: base64Audio, meta } = await callServerTTS(spokenText, styleDirective, voiceToUse, {
        useVoiceDesign: Boolean(lineClonedVoice),
        targetPitchHz: lineClonedVoice?.targetPitchHz,
        autoLockPitch: lineClonedVoice?.autoLockPitch,
        pitchDetuneCents: lineClonedVoice?.pitchDetuneCents || 0,
        formantShiftCents: lineClonedVoice?.formantShiftCents || 0,
        spectralBandsDb: lineClonedVoice?.spectralBandsDb,
        spectralMatchRatio: lineClonedVoice?.spectralMatchRatio ?? 0.85,
        dialectId: lineDialect.id,
        regionId: lineDialect.region,
        systemInstruction: buildDialectSystemInstruction(lineDialect.id, lineDialect.region),
      });

      if (base64Audio) {
        updateDialogueLine(line.id, {
          audioBase64: base64Audio,
          ...(inlineColonSplit.hasColonPrefix
            ? {
                text: inlineColonSplit.spokenBody,
                speakerName: inlineColonSplit.speakerName || line.speakerName,
                timestampLabel: inlineColonSplit.timestampLabel || line.timestampLabel,
                startTimeSec: inlineColonSplit.startTimeSec ?? line.startTimeSec,
              }
            : {}),
        });
        const speakerLabel =
          line.speakerName || (lineClonedVoice ? lineClonedVoice.name : (persona?.name || 'شخصية'));
        const timeBadge = line.timestampLabel ? ` [${line.timestampLabel}]` : '';
        loadAudioToPlayer(base64Audio, `${speakerLabel}${timeBadge} (${lineDialect.country}): ${spokenText}`, true, meta);
      } else {
        throw new Error('تعذر توليد صوت السطر');
      }
    } catch (err: any) {
      setError(`خطأ أثناء تجربة السطر: ${err.message || err}`);
    } finally {
      updateDialogueLine(line.id, { isGenerating: false });
    }
  };

  // Generate & Stitch the Whole Dialogue Scene (Supports Timeline Timestamp Sync vs Sequential Merge)
  const generateFullDialogue = async () => {
    const validLines = dialogueLines.filter(l => l.text.trim().length > 0);
    if (validLines.length === 0) {
      setError('يرجى كتابة أسطر الحوار أولاً قبل التوليد');
      return;
    }

    setIsGeneratingDialogue(true);
    setError(null);
    playUISound('click');

    const timedChunks: { audioBase64: string; startTimeSec?: number; endTimeSec?: number }[] = [];
    let generatedNewCount = 0;
    let lastGenerationMeta: TTSGenerationMeta | null = null;
    const sceneWarnings: string[] = [];

    try {
      for (let i = 0; i < validLines.length; i++) {
        const line = validLines[i];
        const inlineColonSplit = splitDialogueColonLine(line.text, {
          mode: 'dialogue',
          knownSpeakers: knownSpeakerNames,
          forceDialogueSplit,
        });
        const effectiveSpokenInput = inlineColonSplit.hasColonPrefix ? inlineColonSplit.spokenBody : line.text;
        const effectiveStartSec = inlineColonSplit.startTimeSec ?? line.startTimeSec;
        const effectiveEndSec = inlineColonSplit.endTimeSec ?? line.endTimeSec;

        const lineClonedVoice = line.clonedVoiceId
          ? clonedVoices.find(v => v.id === line.clonedVoiceId)
          : null;
        const persona = PERSONAS.find(p => p.id === line.persona);
        const tone = TONES.find(t => t.id === line.tone);
        const lineDialect = DIALECTS.find(d => d.id === (line.dialect || 'cairo')) || DIALECTS[0];
        const speakerLabel =
          line.speakerName ||
          inlineColonSplit.speakerName ||
          (lineClonedVoice ? lineClonedVoice.name : (persona?.name || 'الشخصية'));

        const allLinesAlreadyHaveAudio = validLines.every(l => Boolean(l.audioBase64));
        if (line.audioBase64 && !allLinesAlreadyHaveAudio) {
          setDialogueProgressText(`السطر ${i + 1} من ${validLines.length} (محفوظ مسبقاً بصوت ${speakerLabel})...`);
          timedChunks.push({
            audioBase64: line.audioBase64,
            startTimeSec: effectiveStartSec,
            endTimeSec: effectiveEndSec,
          });
          continue;
        }

        if (generatedNewCount > 0) {
          setDialogueProgressText(`جاري التحضير للسطر ${i + 1} من ${validLines.length} (موازنة معدل الطلبات)...`);
          await new Promise(resolve => setTimeout(resolve, 1600));
        }

        setDialogueProgressText(
          `جاري تسجيل سطر ${i + 1} من ${validLines.length} (بصوت ${speakerLabel}${
            line.timestampLabel ? ` · التوقيت ${line.timestampLabel}` : ''
          } - ${lineDialect.country})...`
        );

        const { spokenText, styleDirective } = prepareSpokenTranscriptAndStyle(
          effectiveSpokenInput,
          lineClonedVoice
            ? [
                lineClonedVoice.voiceDesignDirective,
                lineClonedVoice.styleDirective !== lineClonedVoice.voiceDesignDirective
                  ? lineClonedVoice.styleDirective
                  : undefined,
                lineDialect.prompt,
                tone?.prompt,
              ]
            : [
                lineDialect.prompt,
                tone?.prompt,
                persona?.prompt || (persona?.name ? `بأسلوب ${persona.name}` : undefined),
              ],
          {
            mode: 'dialogue',
            knownSpeakers: knownSpeakerNames,
            forceDialogueSplit,
            naturalBreathing,
            structuredStyle: {
              dialectPrompt: lineDialect.prompt,
              tonePrompt: tone?.prompt,
              naturalBreathing,
              personaPrompt: lineClonedVoice
                ? lineClonedVoice.voiceDesignDirective
                : (persona?.prompt || (persona?.name ? `بأسلوب ${persona.name}` : undefined)),
            },
          }
        );

        const voiceToUse = lineClonedVoice ? lineClonedVoice.baseVoice : ((persona?.voice as any) || 'Charon');
        const { audioBase64: base64Audio, meta } = await callServerTTS(spokenText, styleDirective, voiceToUse, {
          useVoiceDesign: Boolean(lineClonedVoice),
          targetPitchHz: lineClonedVoice?.targetPitchHz,
          autoLockPitch: lineClonedVoice?.autoLockPitch,
          pitchDetuneCents: lineClonedVoice?.pitchDetuneCents || 0,
          formantShiftCents: lineClonedVoice?.formantShiftCents || 0,
          spectralBandsDb: lineClonedVoice?.spectralBandsDb,
          spectralMatchRatio: lineClonedVoice?.spectralMatchRatio ?? 0.85,
          dialectId: lineDialect.id,
          regionId: lineDialect.region,
          systemInstruction: buildDialectSystemInstruction(lineDialect.id, lineDialect.region),
          onRetryStatus: (retryMsg) => {
            setDialogueProgressText(`السطر ${i + 1} من ${validLines.length}: ${retryMsg}`);
          },
        });
        if (!base64Audio) {
          throw new Error(`فشل توليد الصوت للسطر رقم ${i + 1}`);
        }

        lastGenerationMeta = meta;
        if (meta.warnings) {
          for (const w of meta.warnings) {
            if (!sceneWarnings.includes(w)) sceneWarnings.push(w);
          }
        }

        generatedNewCount++;
        updateDialogueLine(line.id, {
          audioBase64: base64Audio,
          ...(inlineColonSplit.hasColonPrefix
            ? {
                text: inlineColonSplit.spokenBody,
                speakerName: inlineColonSplit.speakerName || line.speakerName,
                timestampLabel: inlineColonSplit.timestampLabel || line.timestampLabel,
                startTimeSec: effectiveStartSec,
              }
            : {}),
        });
        timedChunks.push({
          audioBase64: base64Audio,
          startTimeSec: effectiveStartSec,
          endTimeSec: effectiveEndSec,
        });
      }

      setDialogueProgressText(
        dialogueTimingMode === 'timeline_sync'
          ? 'جاري مزامنة الجمل مع التوقيتات الزمنية ودمج المشهد بالكامل...'
          : 'جاري دمج ومونتاج المشهد المتتالي بالكامل بسلاسة...'
      );
      const combinedBase64 = concatenateDialogueWithTimestamps(
        timedChunks,
        dialogueTimingMode,
        sequentialPauseSec
      );

      playUISound('success');
      loadAudioToPlayer(
        combinedBase64,
        `مشهد حواري كامل (${validLines.length} أسطر — ${
          dialogueTimingMode === 'timeline_sync' ? 'مزامنة بالتوقيت' : 'دمج متتالي'
        })`,
        true,
        lastGenerationMeta
          ? {
              ...lastGenerationMeta,
              warnings: sceneWarnings,
            }
          : null
      );
    } catch (err: any) {
      console.warn('Full dialogue generation notice:', err?.message || err);
      if (timedChunks.length > 0) {
        const partialCombined = concatenateDialogueWithTimestamps(
          timedChunks,
          dialogueTimingMode,
          sequentialPauseSec
        );
        loadAudioToPlayer(
          partialCombined,
          `مشهد حواري (${timedChunks.length} من ${validLines.length} أسطر)`,
          true,
          lastGenerationMeta
        );
        setError(
          `تم توليد ودمج ${timedChunks.length} من ${validLines.length} أسطر بنجاح وحفظها تلقائياً. اضغط «توليد السيناريو كاملاً» مرة أخرى لإكمال الأسطر المتبقية فوراً.`
        );
      } else {
        setError(err?.message || 'حدث خطأ أثناء دمج وتوليد السيناريو، يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setIsGeneratingDialogue(false);
      setDialogueProgressText('');
    }
  };

  // Load a curated sample scene (also syncs fullScriptText & characterCastings)
  const loadSampleScene = (scene: SampleScene) => {
    playUISound('success');
    if (scene.type === 'single' && scene.singleData) {
      setText(scene.singleData.text);
      setSelectedPersona(scene.singleData.persona);
      setSelectedTone(scene.singleData.tone);
      setSelectedDialect(scene.singleData.dialect);
      const foundD = DIALECTS.find(d => d.id === scene.singleData!.dialect);
      if (foundD) {
        setSelectedRegion(foundD.region);
      }
      if (scene.singleData.notes) setNotes(scene.singleData.notes);
      setActiveTab('single');
    } else if (scene.type === 'dialogue' && scene.dialogueLines) {
      const castMap = new Map<string, CharacterCastMapping>();
      const mapped: DialogueLine[] = scene.dialogueLines.map((l, idx) => {
        const pObj = PERSONAS.find(p => p.id === l.persona) || PERSONAS[0];
        const speakerLabel = pObj.name.split('(')[0].trim();
        const startSec = idx * 4;
        const tsLabel = formatSecondsToTimestamp(startSec);
        if (!castMap.has(speakerLabel)) {
          castMap.set(speakerLabel, {
            characterName: speakerLabel,
            persona: l.persona,
            dialect: l.dialect || 'cairo',
            tone: l.tone,
          });
        }
        return {
          id: (Date.now() + idx).toString(),
          persona: l.persona,
          tone: l.tone,
          dialect: l.dialect || 'cairo',
          speakerName: speakerLabel,
          timestampLabel: tsLabel,
          startTimeSec: startSec,
          text: l.text,
        };
      });
      setCharacterCastings(Array.from(castMap.values()));
      setDialogueLines(mapped);
      setFullScriptText(
        mapped.map(m => `${m.speakerName} (${m.timestampLabel}): ${m.text}`).join('\n')
      );
      setActiveTab('dialogue');
    }
  };

  return (
    <div className="min-h-screen bg-[#070B19] text-slate-100 font-sans pb-32 relative selection:bg-cyan-500 selection:text-slate-950" dir="rtl">
      {/* Dark Neon Blue/Purple Background Atmosphere */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 right-0 w-[55vw] h-[55vw] bg-gradient-to-br from-sky-500/20 via-indigo-600/20 to-purple-600/15 blur-[150px] rounded-full" />
        <div className="absolute bottom-0 -left-24 w-[45vw] h-[45vw] bg-gradient-to-tr from-purple-600/20 via-indigo-500/15 to-cyan-500/15 blur-[140px] rounded-full" />
      </div>

      {/* Studio VO Header (Glassmorphic Dark Neon with Microphone + Soundwave Logo) */}
      <header className="relative z-20 border-b border-indigo-400/20 bg-[#070B19]/85 backdrop-blur-xl sticky top-0 px-4 md:px-0 shadow-lg shadow-indigo-950/50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {/* Microphone + Soundwave SVG Logo */}
            <div className="w-12 h-12 rounded-2xl studio-neon-gradient p-0.5 shadow-lg shadow-indigo-500/30 flex-shrink-0">
              <div className="w-full h-full rounded-[14px] bg-slate-950/85 flex items-center justify-center relative overflow-hidden">
                <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
                  {/* Soundwaves left & right */}
                  <path d="M5 17V23" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M9 13V27" stroke="#6366f1" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M31 13V27" stroke="#a855f7" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M35 17V23" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
                  {/* Center Studio Microphone */}
                  <rect x="16" y="8" width="8" height="14" rx="4" stroke="#ffffff" strokeWidth="2.2" fill="rgba(56,189,248,0.25)" />
                  <path d="M13 18C13 21.866 16.134 25 20 25C23.866 25 27 21.866 27 18" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M20 25V31M16 31H24" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </div>
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2.5 flex-wrap">
                <span className="studio-neon-text">Studio VO</span>
                <span className="text-[10px] bg-indigo-500/20 text-cyan-300 border border-cyan-400/30 px-2.5 py-0.5 rounded-full">
                  الإصدار الاحترافي • صوت مصر
                </span>
              </h1>
              <p className="text-xs sm:text-sm font-semibold text-slate-300 mt-0.5">
                توليد صوتي فائق الواقعية بأعرق اللهجات العربية
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                playUISound('click');
                setShowInstallModal(true);
              }}
              title="تثبيت التطبيق على الهاتف أو سطح المكتب"
              className="px-3.5 py-2 studio-neon-gradient text-white rounded-xl transition-all shadow-md shadow-indigo-500/25 flex items-center gap-1.5 text-xs font-bold cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>تثبيت التطبيق</span>
            </button>

            <button
              onClick={() => {
                playUISound('click');
                setShowWordLimitModal(true);
              }}
              title="معلومات ومواصفات التطبيق"
              className="px-3 py-2 bg-slate-900/80 hover:bg-slate-800 border border-indigo-400/20 rounded-xl transition-all text-slate-300 hover:text-cyan-300 flex items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <Info className="w-4 h-4 text-cyan-400" />
              <span className="hidden sm:inline">سعة الكلمات والمواصفات</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-wrap items-center gap-2 border-t border-indigo-400/15 pt-2.5 pb-2.5">
          <button
            onClick={() => { playUISound('click'); setActiveTab('single'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'single'
                ? 'studio-neon-gradient text-white shadow-md shadow-indigo-500/25'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Mic2 className="w-4 h-4 text-cyan-300" />
            <span>الاستوديو الرئيسي (4 خطوات مرقمة)</span>
          </button>

          <button
            onClick={() => { playUISound('click'); setActiveTab('dialogue'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all relative cursor-pointer ${
              activeTab === 'dialogue'
                ? 'studio-neon-gradient text-white shadow-md shadow-indigo-500/25'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Film className="w-4 h-4 text-purple-300" />
            <span>استوديو السيناريو والحوار (متعدد الشخصيات)</span>
            <span className="bg-cyan-400 text-slate-950 text-[9px] px-1.5 py-0.2 rounded-full font-extrabold">احترافي</span>
          </button>

          <button
            onClick={() => { playUISound('click'); setActiveTab('scenes'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'scenes'
                ? 'studio-neon-gradient text-white shadow-md shadow-indigo-500/25'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4 text-cyan-300" />
            <span>نماذج وسيناريوهات جاهزة للتجربة</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-1 gap-6 sm:gap-8">
          {storageWarning && (
            <div className="bg-amber-500/15 border border-amber-400/40 text-amber-200 px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                <span>{storageWarning}</span>
              </div>
              <button
                type="button"
                onClick={() => setStorageWarning(null)}
                className="text-amber-300 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {backupFeedback && (
            <div className="bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>{backupFeedback}</span>
              </div>
              <button
                type="button"
                onClick={() => setBackupFeedback(null)}
                className="text-emerald-300 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: SINGLE VOICE STUDIO (WITH NUMBERED STEPS 1, 2, 3, 4) */}
          {activeTab === 'single' && (
            <div className="space-y-7">
              {/* STEPS 1, 2, 3: Studio VO Numbered Dialect Cards, 24+ Narrator Cards, and 6 Dynamic Sliders */}
              <StudioVOStepsSection
                selectedDialectCardId={selectedDialectCardId}
                selectedDialect={selectedDialect}
                selectedRegion={selectedRegion}
                selectedNarrator={selectedNarrator}
                performanceSliders={performanceSliders}
                previewingId={previewingSampleId}
                onSelectDialectCard={handleSelectDialectCard}
                onSelectSubDialect={(dialect, region) => {
                  playUISound('click');
                  setSelectedDialect(dialect);
                  setSelectedRegion(region);
                }}
                onSelectNarrator={handleSelectNarrator}
                onChangeSliders={handleChangePerformanceSliders}
                onResetSliders={() => {
                  playUISound('click');
                  handleChangePerformanceSliders(DEFAULT_PERFORMANCE_SETTINGS);
                }}
                onPlaySamplePreview={handlePlaySamplePreview}
              />

              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="studio-glass rounded-[40px] shadow-2xl shadow-black/40 border border-white/10 p-6 sm:p-8 space-y-7 text-slate-100"
              >
              {/* UNIFIED CHARACTER & VOICE SELECTOR (Includes Approximated Voices Tab) */}
              <div className="space-y-3.5 pb-6 border-b border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-cyan-400" />
                    <label className="text-[11px] uppercase tracking-[0.15em] font-bold text-white">
                      اختيار الصوت والشخصية ({activeClonedVoice ? `تقريب خامة الصوت: ${activeClonedVoice.name}` : PERSONAS.find(p => p.id === selectedPersona)?.name})
                    </label>
                  </div>

                  {/* Category Filter Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => { playUISound('click'); setPersonaCategory('cloned'); }}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        personaCategory === 'cloned'
                          ? 'studio-neon-gradient text-white shadow-sm'
                          : activeClonedVoice
                            ? 'bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
                            : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <FileAudio className="w-3.5 h-3.5" />
                      <span>أصوات مقتربة من عينة ({clonedVoices.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { playUISound('click'); setPersonaCategory('named'); }}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        personaCategory === 'named' ? 'studio-neon-gradient text-white shadow-sm' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      شخصيات مسمّاة (10)
                    </button>
                    <button
                      type="button"
                      onClick={() => { playUISound('click'); setPersonaCategory('dramatic'); }}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        personaCategory === 'dramatic' ? 'studio-neon-gradient text-white shadow-sm' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      درامية وخيالية (4)
                    </button>
                    <button
                      type="button"
                      onClick={() => { playUISound('click'); setPersonaCategory('general'); }}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        personaCategory === 'general' ? 'studio-neon-gradient text-white shadow-sm' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      أصوات وأعمار عامة (9)
                    </button>
                  </div>
                </div>

                {/* Active Approximated Voice Status Banner */}
                {activeClonedVoice && (
                  <div className="bg-gradient-to-r from-slate-950 via-indigo-950/90 to-slate-950 text-white p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 border border-cyan-400/40 shadow-md">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 studio-neon-gradient text-white rounded-xl flex-shrink-0">
                        <Mic2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white">
                            تقريب خامة الصوت المفعل لتوليد النصوص المكتوبة: {activeClonedVoice.name}
                          </span>
                          <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-md font-bold">
                            نشط الآن لقراءة أي نص
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 truncate mt-0.5 tabular-nums">
                          {activeClonedVoice.genderAndAge} · الخامة الأساسية: {getArabicVoiceTimbreLabel(activeClonedVoice.baseVoice)} · التردد: {activeClonedVoice.targetPitchHz || 130} هرتز · إزاحة الرنين: {(activeClonedVoice.formantShiftCents || 0) > 0 ? `+${activeClonedVoice.formantShiftCents}` : (activeClonedVoice.formantShiftCents || 0)} سنت
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {(activeClonedVoice.referenceSampleBase64 || refAudioPreviewUrl) && (
                        <button
                          type="button"
                          onClick={() => togglePlayOriginalSampleA(activeClonedVoice)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5 ${
                            isPlayingOrigRefA
                              ? 'studio-neon-gradient text-white'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          {isPlayingOrigRefA ? <Square className="w-3 h-3 fill-white" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-400" />}
                          <span>{isPlayingOrigRefA ? 'إيقاف العينة الأصلية' : 'سماع العينة الأصلية'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          playUISound('click');
                          setActiveClonedVoiceId(null);
                          setPersonaCategory('named');
                        }}
                        className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-[11px] font-bold transition cursor-pointer"
                      >
                        العودة للأصوات الافتراضية
                      </button>
                    </div>
                  </div>
                )}

                {personaCategory === 'cloned' ? (
                  <div className="space-y-3">
                    {clonedVoices.length === 0 ? (
                      <div className="bg-slate-900/75 border border-dashed border-cyan-400/30 rounded-2xl p-5 text-center space-y-3">
                        <FileAudio className="w-7 h-7 text-cyan-400 mx-auto" />
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-white">
                            لا توجد إعدادات تقريب خامة صوتية محفوظة بعد
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            ارفع عينة صوتية مرجعية أو سجل بالميكروفون بالأسفل ليتم تحليل الطبقة الصوتية والرنين الطيفي وتقريب خامة الصوت عند قراءة النصوص المكتوبة.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <label
                            htmlFor="audio-ref-upload"
                            className="inline-flex items-center gap-2 studio-neon-gradient text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all shadow-sm"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>رفع عينة صوتية لتقريب خامتها الآن</span>
                          </label>
                          <button
                            type="button"
                            onClick={toggleRecordCloneVoiceSample}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                              isRecordingCloneSample
                                ? 'bg-red-600 text-white animate-pulse'
                                : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/10'
                            }`}
                          >
                            <Mic className="w-3.5 h-3.5 text-cyan-400" />
                            <span>{isRecordingCloneSample ? 'إيقاف التسجيل وتقريب الخامة' : 'تسجيل عينة بالميكروفون لتقريب الخامة'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {clonedVoices.map(cv => {
                          const isSelectedClone = activeClonedVoiceId === cv.id;
                          return (
                            <div
                              key={cv.id}
                              onClick={() => activateClonedVoice(cv)}
                              className={`p-3.5 rounded-2xl text-right transition-all border cursor-pointer flex flex-col justify-between gap-2.5 ${
                                isSelectedClone
                                  ? 'bg-gradient-to-br from-indigo-950/95 via-slate-900 to-purple-950/90 text-white border-cyan-400/70 shadow-lg shadow-cyan-500/20'
                                  : 'bg-slate-900/75 text-slate-200 border-white/10 hover:bg-slate-900'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className={`p-2 rounded-xl flex-shrink-0 ${isSelectedClone ? 'studio-neon-gradient text-white' : 'bg-slate-800 text-cyan-400'}`}>
                                    <Mic2 className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    {editingClonedVoiceId === cv.id ? (
                                      <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                        <input
                                          type="text"
                                          value={editingClonedVoiceName}
                                          onChange={e => setEditingClonedVoiceName(e.target.value)}
                                          onKeyDown={e => e.key === 'Enter' && confirmRenameClonedVoice(cv.id)}
                                          className="bg-slate-950 text-white border border-cyan-400/40 px-2 py-0.5 rounded text-xs font-bold w-28 outline-none"
                                          autoFocus
                                        />
                                        <button
                                          type="button"
                                          onClick={() => confirmRenameClonedVoice(cv.id)}
                                          className="p-1 bg-cyan-500/20 rounded text-cyan-300"
                                        >
                                          <Check className="w-3 h-3" />
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="text-xs font-bold truncate text-white">{cv.name}</div>
                                    )}
                                    <div className={`text-[10px] truncate ${isSelectedClone ? 'text-cyan-200' : 'text-slate-400'}`}>
                                      {cv.genderAndAge}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingClonedVoiceId(cv.id);
                                      setEditingClonedVoiceName(cv.name);
                                    }}
                                    className="p-1 rounded-lg transition hover:bg-white/15 text-slate-300"
                                    title="تغيير اسم الصوت المقترب"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteClonedVoice(cv.id)}
                                    className="p-1 rounded-lg transition hover:bg-red-500/20 text-red-400"
                                    title="حذف الصوت المقترب"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <p className="text-[10px] line-clamp-2 leading-relaxed text-slate-300">
                                {cv.summary}
                              </p>

                              <div className="flex items-center justify-between text-[10px] pt-1 border-t border-white/10">
                                <span className="font-bold text-cyan-300">
                                  {isSelectedClone ? '✓ مفعل لتوليد النصوص' : 'اضغط لتفعيله لقراءة النصوص'}
                                </span>
                                <span className="text-slate-400">{getArabicVoiceTimbreLabel(cv.baseVoice)}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                    {PERSONAS.filter(p => {
                      const namedIds = ['aser', 'sara', 'tarek', 'khadija', 'omar', 'mariam', 'grandpa_mahmoud', 'dr_sameh', 'layla', 'john_us'];
                      const dramaticIds = ['criminal_male', 'criminal_female', 'demon', 'robot'];
                      if (personaCategory === 'named') return namedIds.includes(p.id);
                      if (personaCategory === 'dramatic') return dramaticIds.includes(p.id);
                      return !namedIds.includes(p.id) && !dramaticIds.includes(p.id);
                    }).map(p => {
                      const isSelected = !activeClonedVoiceId && selectedPersona === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            playUISound('click');
                            setActiveClonedVoiceId(null);
                            setSelectedPersona(p.id);
                            if (p.id === 'john_us') {
                              setSelectedRegion('global_languages');
                              setSelectedDialect('american_english');
                            }
                          }}
                          className={`flex items-center gap-2.5 p-3 rounded-2xl text-right transition-all border cursor-pointer ${
                            isSelected
                              ? 'studio-neon-gradient text-white border-cyan-400/60 shadow-md shadow-indigo-500/25'
                              : 'bg-slate-900/75 text-slate-200 border-white/10 hover:bg-slate-800 hover:border-cyan-400/30'
                          }`}
                        >
                          <div className={`p-1.5 rounded-xl flex-shrink-0 ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-800 text-cyan-400'}`}>
                            <p.icon className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-bold leading-snug line-clamp-2">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* SEPARATED DIALECT REGIONS SELECTOR (LEVEL 1: 7 ORGANIZED CATEGORIES) */}
              <div className="space-y-3 pb-6 border-b border-white/10">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-cyan-400" />
                    <label className="text-[11px] uppercase tracking-[0.15em] font-bold text-white">
                      تصنيفات اللهجات العربية واللغات العالمية (اختر التصنيف لعرض قائمته المقسمة فرعياً)
                    </label>
                  </div>
                  <span className="text-[11px] text-cyan-300 font-semibold">
                    {DIALECT_REGIONS.find(r => r.id === selectedRegion)?.description}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 pt-1">
                  {DIALECT_REGIONS.map(region => {
                    const isActive = selectedRegion === region.id;
                    const regionDialectsCount = DIALECTS.filter(d => d.region === region.id).length;
                    const countLabel =
                      region.id === 'global_languages'
                        ? `${regionDialectsCount} لغات`
                        : regionDialectsCount > 2
                          ? `${regionDialectsCount} لهجات`
                          : `${regionDialectsCount} لهجة`;
                    return (
                      <button
                        key={region.id}
                        type="button"
                        onClick={() => {
                          playUISound('click');
                          setSelectedRegion(region.id);
                          setSelectedDialect(region.defaultDialect);
                          setDialectSearchQuery('');
                          setIsDialectOpen(false);
                        }}
                        className={`flex flex-col items-start justify-between p-3 rounded-2xl text-right transition-all border cursor-pointer ${
                          isActive
                            ? 'bg-gradient-to-br from-indigo-950/90 via-slate-900 to-purple-950/90 text-white border-cyan-400/60 shadow-lg shadow-indigo-500/20'
                            : 'bg-slate-900/75 hover:bg-slate-800/90 text-slate-200 border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-2">
                          <div className={`p-1.5 rounded-lg ${isActive ? 'studio-neon-gradient text-white' : 'bg-slate-800 text-cyan-400'}`}>
                            <region.icon className="w-4 h-4" />
                          </div>
                          <span className={`text-[10px] tabular-nums ${isActive ? 'text-cyan-200' : 'text-slate-400'}`}>
                            {countLabel}
                          </span>
                        </div>
                        <div className="font-bold text-xs leading-snug">{region.name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dialect & Tone Controls (2 Clean Columns) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-white/10">
                {/* Custom Categorized Dialect Dropdown with Sub-Groups & Quick Search */}
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <label className="block text-[10px] uppercase tracking-[0.2em] font-bold text-slate-300">
                      قائمة {DIALECT_REGIONS.find(r => r.id === selectedRegion)?.name}
                    </label>
                    <span className="text-[10px] font-semibold text-cyan-300">
                      {DIALECTS.find(d => d.id === selectedDialect)?.subCategory}
                    </span>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      playUISound('dropdown');
                      setIsDialectOpen(!isDialectOpen);
                      setIsToneOpen(false);
                    }}
                    className="w-full flex items-center justify-between bg-slate-900/85 hover:bg-slate-800 transition-all rounded-2xl px-5 py-4 font-medium border border-white/15 text-white cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 bg-slate-800 rounded-lg text-cyan-400 flex-shrink-0">
                        {(() => {
                          const D = DIALECTS.find(d => d.id === selectedDialect);
                          return D ? <D.icon className="w-4 h-4" /> : <MapPin className="w-4 h-4" />;
                        })()}
                      </div>
                      <span className="truncate text-sm font-bold text-white">{DIALECTS.find(d => d.id === selectedDialect)?.name}</span>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform flex-shrink-0 ${isDialectOpen ? 'rotate-180' : ''}`} />
                  </button>

                  <AnimatePresence>
                    {isDialectOpen && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute z-50 top-full mt-2 left-0 right-0 bg-slate-950 border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden p-3 max-h-[410px] flex flex-col text-white"
                      >
                        {/* Quick Search Bar inside Single Text Dialect Dropdown */}
                        <div className="space-y-1.5 mb-2.5 flex-shrink-0">
                          <div className="relative">
                            <Search className="w-4 h-4 text-cyan-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              autoFocus
                              value={dialectSearchQuery}
                              onChange={(e) => setDialectSearchQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setIsDialectOpen(false);
                                } else if (e.key === 'Enter') {
                                  const matches = filterDialectsSmart(dialectSearchQuery, selectedRegion);
                                  if (matches.length > 0) {
                                    playUISound('click');
                                    setSelectedRegion(matches[0].region);
                                    setSelectedDialect(matches[0].id);
                                    setDialectSearchQuery('');
                                    setIsDialectOpen(false);
                                  }
                                }
                              }}
                              placeholder="ابحث فورياً في كل اللهجات والدول واللغات (مثال: صعيدي، بلطجية، نجدي، فرنسي)..."
                              className="w-full bg-slate-900 border border-white/15 focus:border-cyan-400 rounded-xl pr-10 pl-8 py-2.5 text-xs font-bold text-white placeholder:text-slate-500 outline-none transition-all"
                            />
                            {dialectSearchQuery && (
                              <button
                                type="button"
                                onClick={() => setDialectSearchQuery('')}
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                                title="مسح البحث"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="flex items-center justify-between px-1 text-[10px] text-slate-400">
                            <span>
                              {dialectSearchQuery.trim()
                                ? 'نتائج البحث الشامل في جميع التصنيفات (ينتقل للقسم تلقائياً)'
                                : `عرض عناصر قسم: ${DIALECT_REGIONS.find(r => r.id === selectedRegion)?.name}`}
                            </span>
                            {dialectSearchQuery.trim() && (
                              <span className="font-bold text-cyan-300 tabular-nums">
                                {filterDialectsSmart(dialectSearchQuery, selectedRegion).length} نتيجة
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="overflow-y-auto space-y-2.5 pr-0.5">
                          {(() => {
                            const isSearchingAll = Boolean(dialectSearchQuery.trim());
                            const filteredList = filterDialectsSmart(dialectSearchQuery, selectedRegion);

                            if (filteredList.length === 0) {
                              return (
                                <div className="py-8 text-center space-y-2">
                                  <p className="text-xs font-bold text-slate-400">
                                    لا توجد لهجة أو لغة مطابقة لـ "{dialectSearchQuery}"
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setDialectSearchQuery('')}
                                    className="text-[11px] text-cyan-400 underline font-bold cursor-pointer"
                                  >
                                    عرض جميع لهجات القسم الحالي
                                  </button>
                                </div>
                              );
                            }

                            const subGroups = Array.from(new Set(filteredList.map(d => d.subCategory)));
                            return subGroups.map(subCat => {
                              const items = filteredList.filter(d => d.subCategory === subCat);
                              const regionObj = DIALECT_REGIONS.find(r => r.id === items[0]?.region);
                              return (
                                <div key={subCat} className="space-y-1">
                                  <div className="px-3 py-1 text-[10px] font-bold text-cyan-300 bg-cyan-500/10 rounded-lg flex items-center justify-between">
                                    <span>
                                      {isSearchingAll && regionObj ? `${regionObj.shortName} · ${subCat}` : subCat}
                                    </span>
                                    <span className="text-[9px] text-slate-400 tabular-nums">{items.length}</span>
                                  </div>
                                  {items.map(d => {
                                    const itemRegion = DIALECT_REGIONS.find(r => r.id === d.region);
                                    return (
                                      <button
                                        key={d.id}
                                        type="button"
                                        onClick={() => {
                                          playUISound('click');
                                          setSelectedRegion(d.region);
                                          setSelectedDialect(d.id);
                                          setDialectSearchQuery('');
                                          setIsDialectOpen(false);
                                        }}
                                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl transition-all text-right cursor-pointer ${
                                          selectedDialect === d.id ? 'studio-neon-gradient text-white' : 'hover:bg-white/10 text-slate-200'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <d.icon className={`w-4 h-4 flex-shrink-0 ${selectedDialect === d.id ? 'text-white' : 'text-cyan-400'}`} />
                                          <span className="font-medium text-xs sm:text-sm truncate">{d.name}</span>
                                        </div>
                                        <span className={`text-[10px] flex-shrink-0 ${selectedDialect === d.id ? 'text-white/90' : 'text-slate-400'}`}>
                                          {isSearchingAll && itemRegion ? `${itemRegion.shortName} · ${d.country}` : d.country}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Custom Tone Dropdown (All 29 Emotions) */}
                <div className="relative">
                  <label className="block text-[10px] uppercase tracking-[0.2em] font-bold text-slate-300 mb-3">
                    نبرة الصوت والمشاعر الدرامية ({TONES.length} شعور)
                  </label>
                  <button 
                    type="button"
                    onClick={() => {
                      playUISound('dropdown');
                      setIsToneOpen(!isToneOpen);
                      setIsDialectOpen(false);
                    }}
                    className="w-full flex items-center justify-between bg-slate-900/85 hover:bg-slate-800 border border-white/15 transition-all rounded-2xl px-5 py-4 font-medium text-white cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-slate-800 rounded-lg text-cyan-400">
                        {(() => {
                          const T = TONES.find(t => t.id === selectedTone);
                          return T ? <T.icon className="w-4 h-4" /> : <Wind className="w-4 h-4" />;
                        })()}
                      </div>
                      <span className="truncate font-bold text-sm text-white">{TONES.find(t => t.id === selectedTone)?.name}</span>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform flex-shrink-0 ${isToneOpen ? 'rotate-180' : ''}`} />
                  </button>

                  <AnimatePresence>
                    {isToneOpen && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute z-50 top-full mt-2 left-0 right-0 bg-slate-950 border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden p-2 max-h-[320px] overflow-y-auto text-white"
                      >
                        {TONES.map(t => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              playUISound('click');
                              setSelectedTone(t.id);
                              setIsToneOpen(false);
                            }}
                            className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl transition-all text-right cursor-pointer ${selectedTone === t.id ? 'studio-neon-gradient text-white' : 'hover:bg-white/10 text-slate-200'}`}
                          >
                            <t.icon className={`w-4 h-4 flex-shrink-0 ${selectedTone === t.id ? 'text-white' : 'text-cyan-400'}`} />
                            <span className="font-medium text-sm">{t.name}</span>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Speed Slider Control + Contextual Emotion Toggle */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-900/80 border border-white/10 rounded-2xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <div className="flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-cyan-400" />
                      <label className="text-[11px] font-bold text-white">سرعة الصوت الفعلية (تشغيل وتصدير)</label>
                    </div>
                    <span className="text-cyan-300 font-bold text-xs bg-slate-950 px-3 py-1 rounded-full shadow-sm border border-cyan-400/30 tabular-nums">
                      {getSpeedDescription(performanceSliders.speedLevel).split('—')[0].trim()}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <Turtle className="w-4 h-4 text-slate-400" />
                    <div className="relative flex-grow h-2 bg-slate-800 rounded-full">
                      <div 
                        className="absolute top-0 left-0 h-full studio-neon-gradient rounded-full"
                        style={{ 
                          width: `${((performanceSliders.speedLevel - 0.5) / (1.5 - 0.5)) * 100}%`,
                          right: 0,
                          left: 'auto' 
                        }}
                      />
                      <input 
                        type="range" 
                        min="0.5" 
                        max="1.5" 
                        step="0.05"
                        dir="ltr"
                        value={performanceSliders.speedLevel}
                        onChange={(e) => {
                           const val = parseFloat(e.target.value);
                           handleChangePerformanceSliders({ ...performanceSliders, speedLevel: val });
                        }}
                        onMouseUp={() => playUISound('click')}
                        onTouchEnd={() => playUISound('click')}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                    <Rabbit className="w-4 h-4 text-slate-400" />
                  </div>
                </div>

                {/* Automatic Contextual Emotion & Natural Breathing Sounds Switches */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-900/80 p-4 rounded-2xl border border-indigo-400/25 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-2.5 rounded-xl transition-all ${autoEmotion ? 'studio-neon-gradient text-white shadow-md shadow-indigo-500/25' : 'bg-slate-800 text-cyan-400'}`}>
                        <Wand2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-white">تقمص المشاعر التلقائي من السياق</h4>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          يضبط انفعال الصوت تلقائياً حسب معنى كل جملة في النص
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playUISound('click');
                        setAutoEmotion(!autoEmotion);
                      }}
                      className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        autoEmotion ? 'bg-cyan-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          autoEmotion ? 'translate-x-0' : '-translate-x-5'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Natural Breathing Sounds Switch */}
                  <div className="bg-slate-900/80 p-4 rounded-2xl border border-cyan-400/25 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-2.5 rounded-xl transition-all ${naturalBreathing ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20' : 'bg-slate-800 text-cyan-400'}`}>
                        <Wind className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-white">تأثيرات التنفس الطبيعي (...)</h4>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          يدرج تنهيدات خفيفة وأنفاساً طبيعية عند الوقفات الطويلة (...) لمنع الروبوتية
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playUISound('click');
                        setNaturalBreathing(!naturalBreathing);
                      }}
                      className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        naturalBreathing ? 'bg-cyan-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          naturalBreathing ? 'translate-x-0' : '-translate-x-5'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Human Vocal Bursts Row */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <Mic2 className="w-3.5 h-3.5 text-cyan-400" />
                    <label className="text-[10px] uppercase tracking-[0.15em] font-bold text-slate-300">
                      إدراج مؤثرات صوتية بشرية في موضع الكلام (تُحول تلقائياً لأداء صوتي بدون نطق الكلمة)
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {SOUND_EFFECTS.map(effect => (
                    <button
                      key={effect.id}
                      type="button"
                      onClick={() => insertSoundEffect(effect.tag)}
                      className="group flex items-center gap-1.5 bg-slate-900/80 hover:bg-indigo-600/30 text-slate-200 hover:text-white transition-all px-3 py-1.5 rounded-xl text-xs font-bold border border-white/10 hover:border-cyan-400/40 cursor-pointer"
                    >
                      <effect.icon className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform" />
                      <span>{effect.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Document Upload & Performance Notes Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-900/80 rounded-2xl p-3.5 flex items-center justify-between gap-3 border border-dashed border-cyan-400/30">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-slate-800 rounded-xl text-cyan-400 shadow-sm flex-shrink-0">
                      <FileText className={`w-4 h-4 ${isParsingDoc ? 'animate-bounce' : ''}`} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-white truncate">استيراد ملف نصي (وورد أو بي دي إف)</h4>
                      <p className="text-[10px] text-slate-400 truncate">
                        {isParsingDoc 
                          ? 'جاري استخراج النص...' 
                          : uploadedDocName 
                            ? `الملف: ${uploadedDocName}` 
                            : 'قراءة النصوص والروايات مباشرة'}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <input 
                      type="file" 
                      id="doc-upload" 
                      accept=".docx,.pdf" 
                      onChange={handleDocumentUpload} 
                      className="hidden" 
                      disabled={isParsingDoc}
                    />
                    
                    {isParsingDoc ? (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-500/15 text-cyan-300 rounded-xl text-xs font-bold">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري...</span>
                      </div>
                    ) : uploadedDocName ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedDocName(null);
                            setText('');
                          }}
                          className="px-2.5 py-1 bg-red-500/20 text-red-300 rounded-xl text-xs font-semibold hover:bg-red-500/30 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                          <span>مسح</span>
                        </button>
                        <label 
                          htmlFor="doc-upload"
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 rounded-xl text-xs font-bold cursor-pointer transition-all"
                        >
                          ملف آخر
                        </label>
                      </div>
                    ) : (
                      <label 
                        htmlFor="doc-upload"
                        className="flex items-center gap-1.5 studio-neon-gradient text-white transition-all px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer shadow-sm"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>رفع ملف</span>
                      </label>
                    )}
                  </div>
                </div>

                {/* Performance Notes Input */}
                <div className="flex items-center gap-3 p-3.5 bg-slate-900/80 rounded-2xl transition-all border border-white/10 focus-within:border-cyan-400/50">
                  <div className="p-2 bg-slate-800 rounded-xl text-cyan-400 flex-shrink-0">
                    <Settings2 className="w-4 h-4" />
                  </div>
                  <div className="flex-grow min-w-0">
                    <label className="block text-[10px] font-bold text-slate-300">توجيه إخراجي إضافي للصوت (اختياري)</label>
                    <input 
                      type="text"
                      className="w-full bg-transparent outline-none text-xs font-medium text-white placeholder:text-slate-500 mt-0.5"
                      placeholder="مثال: نبرة درامية خافتة كأنك تروي سراً..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* بصمتي الصوتية — AUDIO REFERENCE UPLOAD, VOICE TIMBRE APPROXIMATION & TTS MIXER STUDIO */}
              <div className="bg-slate-900/85 rounded-3xl p-5 border border-cyan-400/25 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 studio-neon-gradient text-white rounded-2xl shadow-md shadow-indigo-500/20 flex-shrink-0">
                      <FileAudio className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-xs sm:text-sm font-bold text-white">
                          بصمتي الصوتية — تقريب خامة ونبرة الصوت من عينة مرجعية
                        </h3>
                        <span className="text-[10px] font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/30 px-2 py-0.5 rounded-lg">
                          تقريب للنبرة وليس استنساخاً حقيقياً للصوت
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        ارفع أو سجّل عينة قصيرة لتحليل الطبقة الصوتية والسرعة والدفء، واختيار أقرب صوت جاهز مع ضبط الإعدادات تلقائياً (هذه الميزة تقوم بتقريب النبرة والخامة الصوتية وليست استنساخاً حقيقياً لبصمة المتحدث).
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={customCloneVoiceName}
                      onChange={(e) => setCustomCloneVoiceName(e.target.value)}
                      placeholder="اسم الصوت المقترب (اختياري)..."
                      className="px-3 py-2 bg-slate-950 border border-white/15 focus:border-cyan-400 rounded-xl text-xs text-white placeholder:text-slate-500 outline-none w-44 sm:w-52"
                    />

                    {/* Live Mic Recording for Voice Timbre Approximation */}
                    <button
                      type="button"
                      onClick={toggleRecordCloneVoiceSample}
                      disabled={isAnalyzingRefAudio}
                      className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer shadow-sm ${
                        isRecordingCloneSample
                          ? 'bg-red-600 text-white animate-pulse shadow-red-500/30'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                      title="سجّل عينة من صوتك بالميكروفون لمدة 4-10 ثوانٍ لتحليل الطبقة والرنين وتقريب الخامة الصوتية"
                    >
                      {isRecordingCloneSample ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>إيقاف التسجيل وتقريب الخامة</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          <span>تسجيل عينة لتقريب الخامة</span>
                        </>
                      )}
                    </button>

                    <input
                      type="file"
                      id="audio-ref-upload"
                      accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac"
                      onChange={handleReferenceAudioUpload}
                      className="hidden"
                    />
                    {refAudioName ? (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="audio-ref-upload"
                          className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white border border-white/15 rounded-xl text-xs font-bold cursor-pointer transition-all"
                        >
                          رفع ملف صوتي آخر
                        </label>
                        <button
                          type="button"
                          onClick={clearReferenceAudio}
                          className="px-3 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    ) : (
                      <label
                        htmlFor="audio-ref-upload"
                        className="flex items-center gap-2 studio-neon-gradient text-white px-4 py-2.5 rounded-2xl text-xs font-bold cursor-pointer transition-all shadow-md"
                      >
                        <Upload className="w-4 h-4" />
                        <span>رفع عينة صوتية لتقريب الخامة</span>
                      </label>
                    )}
                  </div>
                </div>

                {/* Active Approximated Voice Ready-to-Use & Live Calibration Studio */}
                {activeClonedVoice && (
                  <div className="bg-slate-950/90 text-white p-4 sm:p-5 rounded-2xl border border-cyan-400/40 space-y-4 shadow-md">
                    {/* Top Header & Instant Comparison Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2.5 studio-neon-gradient text-white rounded-xl">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold text-white">
                              لوحة معايرة وتقريب خامة الصوت من العينة: {activeClonedVoice.name}
                            </span>
                            <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 rounded-md tabular-nums">
                              التردد الأساسي: {activeClonedVoice.targetPitchHz || 130} هرتز
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5">
                            قارن بين العينة المرجعية الأصلية والصوت المولد بعد المعالجة، واضبط التردد الأساسي وإزاحة الرنين وشدة المعالجة الطيفية
                          </p>
                        </div>
                      </div>

                      {/* Instant Comparison Buttons */}
                      <div className="flex flex-wrap items-center gap-2">
                        {(activeClonedVoice.referenceSampleBase64 || refAudioPreviewUrl) && (
                          <button
                            type="button"
                            onClick={() => togglePlayOriginalSampleA(activeClonedVoice)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 border ${
                              isPlayingOrigRefA
                                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                                : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                            }`}
                          >
                            {isPlayingOrigRefA ? (
                              <>
                                <Square className="w-3.5 h-3.5 fill-current" />
                                <span>إيقاف العينة المرجعية الأصلية</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                                <span>تشغيل العينة المرجعية الأصلية</span>
                              </>
                            )}
                          </button>
                        )}

                        {uncalibratedClonedRawPcmBase64 && (
                          <button
                            type="button"
                            onClick={() => reapplyClonedVoiceDSPInstantly()}
                            disabled={isLoading}
                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
                            title="تطبيق تعديلات الرنين والطبقة فوراً على آخر نص منطوق دون انتظار"
                          >
                            <Wand2 className="w-3.5 h-3.5" />
                            <span>تطبيق المعايرة وسماع الصوت المقترب فوراً</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleSpeak}
                          disabled={isLoading || !text.trim()}
                          className="px-4 py-2 studio-neon-gradient text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer flex items-center gap-2 shadow-md shadow-indigo-500/30"
                        >
                          {isLoading ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>جاري التوليد ومعالجة الرنين...</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-white" />
                              <span>توليد ونطق النص بالصوت المقترب</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Base Vocal Cord Selector (5 Distinct Vocal Timbres) */}
                    <div className="pt-3 border-t border-white/10 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                          <Mic className="w-3.5 h-3.5 text-cyan-400" />
                          <span>الخامة الصوتية الأساسية في المحرك (اختر الأقرب لطبقة وخامة العينة المرجعية):</span>
                        </span>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {activeClonedVoice.genderAndAge}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {[
                          { id: 'Fenrir' as const, label: 'خامة رجالية عميقة وجهورية', sub: 'نبرة رخيمة وعميقة' },
                          { id: 'Charon' as const, label: 'خامة رجالية دافئة ومتزنة', sub: 'نبرة طبيعية هادئة' },
                          { id: 'Puck' as const, label: 'خامة شبابية خفيفة وحيوية', sub: 'طبقة متوسطة سريعة' },
                          { id: 'Kore' as const, label: 'خامة نسائية دافئة ومتزنة', sub: 'نبرة نسائية واضحة' },
                          { id: 'Aoede' as const, label: 'خامة نسائية ناعمة وعالية', sub: 'طبقة نسائية رقيقة' },
                        ].map((vb) => {
                          const isSelectedBase = activeClonedVoice.baseVoice === vb.id;
                          return (
                            <button
                              key={vb.id}
                              type="button"
                              onClick={() => updateClonedVoiceParams(activeClonedVoice.id, { baseVoice: vb.id })}
                              className={`p-2 rounded-xl text-right transition-all cursor-pointer border ${
                                isSelectedBase
                                  ? 'studio-neon-gradient text-white border-cyan-400 shadow-sm'
                                  : 'bg-white/5 hover:bg-white/10 text-slate-200 border-white/10'
                              }`}
                            >
                              <div className="text-[11px] font-bold truncate">{vb.label}</div>
                              <div className={`text-[9px] mt-0.5 truncate ${isSelectedBase ? 'text-white/90' : 'text-slate-400'}`}>
                                {vb.sub}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Multi-Parameter Acoustic & Resonance Calibration Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                      {/* 1. Closed-Loop Target Pitch Hz + Auto Pitch Lock */}
                      <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeClonedVoice.autoLockPitch ?? true}
                              onChange={(e) =>
                                updateClonedVoiceParams(activeClonedVoice.id, { autoLockPitch: e.target.checked })
                              }
                              className="accent-cyan-400 rounded cursor-pointer"
                            />
                            <span>قفل التردد الأساسي التلقائي على طبقة العينة</span>
                          </label>
                          <span className="text-xs font-bold text-cyan-300 tabular-nums">
                            {activeClonedVoice.targetPitchHz || 130} هرتز
                          </span>
                        </div>
                        <input
                          type="range"
                          min="75"
                          max="300"
                          step="1"
                          dir="ltr"
                          value={activeClonedVoice.targetPitchHz || 130}
                          onChange={(e) =>
                            updateClonedVoiceParams(activeClonedVoice.id, {
                              targetPitchHz: parseInt(e.target.value, 10),
                              autoLockPitch: true,
                            })
                          }
                          className="w-full studio-slider cursor-pointer"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>75 هرتز (رجالي عميق جداً)</span>
                          <span>135 هرتز (متوسط)</span>
                          <span>260 هرتز (نسائي/طفل)</span>
                        </div>
                      </div>

                      {/* 2. Vocal Tract Formant & Throat Resonance Calibration */}
                      <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-200">
                            إزاحة رنين الصدر والحنجرة:
                          </span>
                          <span className="text-xs font-bold text-cyan-300 tabular-nums">
                            {(activeClonedVoice.formantShiftCents || 0) > 0
                              ? `+${activeClonedVoice.formantShiftCents}`
                              : activeClonedVoice.formantShiftCents || 0} سنت
                          </span>
                        </div>
                        <input
                          type="range"
                          min="-150"
                          max="150"
                          step="5"
                          dir="ltr"
                          value={activeClonedVoice.formantShiftCents || 0}
                          onChange={(e) =>
                            updateClonedVoiceParams(activeClonedVoice.id, {
                              formantShiftCents: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full studio-slider cursor-pointer"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>-150 سنت (تضخيم الصدر والعمق)</span>
                          <span>0 سنت (طبيعي)</span>
                          <span>+150 سنت (تنعيم وتفتيح الرنين)</span>
                        </div>
                      </div>

                      {/* 3. Fine Pitch Detune Offset */}
                      <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-200">
                            إزاحة الطبقة الدقيقة:
                          </span>
                          <span className="text-xs font-bold text-cyan-300 tabular-nums">
                            {activeClonedVoice.pitchDetuneCents > 0
                              ? `+${activeClonedVoice.pitchDetuneCents}`
                              : activeClonedVoice.pitchDetuneCents} سنت
                          </span>
                        </div>
                        <input
                          type="range"
                          min="-200"
                          max="200"
                          step="5"
                          dir="ltr"
                          value={activeClonedVoice.pitchDetuneCents}
                          onChange={(e) =>
                            updateClonedVoiceParams(activeClonedVoice.id, {
                              pitchDetuneCents: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full studio-slider cursor-pointer"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>-200 سنت (أعمق)</span>
                          <span>0 سنت (متوازن)</span>
                          <span>+200 سنت (أحدّ)</span>
                        </div>
                      </div>

                      {/* 4. 8-Band Spectral Processing Intensity */}
                      <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-200">
                            شدة معالجة الرنين الطيفي لـ 8 ترددات (ليست نسبة شبه مقاسة):
                          </span>
                          <span className="text-xs font-bold text-cyan-300 tabular-nums">
                            شدة المعالجة {Math.round((activeClonedVoice.spectralMatchRatio ?? 0.85) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          dir="ltr"
                          value={Math.round((activeClonedVoice.spectralMatchRatio ?? 0.85) * 100)}
                          onChange={(e) =>
                            updateClonedVoiceParams(activeClonedVoice.id, {
                              spectralMatchRatio: parseInt(e.target.value, 10) / 100,
                            })
                          }
                          className="w-full studio-slider cursor-pointer"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>0% (بدون معالجة طيفية)</span>
                          <span>85% (شدة معالجة متوازنة)</span>
                          <span>100% (أقصى تصفية طيفية)</span>
                        </div>
                      </div>
                    </div>

                    {/* 8-Band Captured Spectral Profile Visualizer */}
                    {activeClonedVoice.spectralBandsDb && activeClonedVoice.spectralBandsDb.length === 8 && (
                      <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[10px] text-slate-300 font-bold">
                          توزيع الطاقة الطيفية المقاس للعينة المرجعية (8 نطاقات ترددية بالهرتز):
                        </span>
                        <div className="flex items-end gap-1.5 h-8 bg-black/30 px-3 py-1.5 rounded-xl border border-white/10" dir="ltr">
                          {SPECTRAL_BAND_FREQS.map((freq, idx) => {
                            const dbVal = activeClonedVoice.spectralBandsDb?.[idx] ?? 0;
                            const normHeight = Math.max(15, Math.min(100, ((dbVal + 18) / 36) * 100));
                            return (
                              <div key={freq} className="flex flex-col items-center gap-0.5">
                                <div className="w-3 bg-white/10 rounded-sm h-4 flex items-end overflow-hidden">
                                  <div
                                    className="w-full bg-cyan-400"
                                    style={{ height: `${normHeight}%` }}
                                  />
                                </div>
                                <span className="text-[8px] tabular-nums text-slate-400">
                                  {freq}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {refAudioName && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4 pt-3 border-t border-white/10"
                  >
                    {/* Uploaded File Preview & Tone Analysis Trigger */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center bg-slate-950/80 p-4 rounded-2xl border border-white/10">
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate">
                            العينة الصوتية المرجعية الأصلية: {refAudioName}
                          </span>
                          {refAudioBuffer && (
                            <span className="text-[10px] tabular-nums text-slate-400 flex-shrink-0">
                              المدة: {formatTime(refAudioBuffer.duration)}
                            </span>
                          )}
                        </div>
                        {refAudioPreviewUrl && (
                          <audio
                            controls
                            src={refAudioPreviewUrl}
                            className="w-full h-9 rounded-lg"
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleAnalyzeReferenceAudio()}
                          disabled={isAnalyzingRefAudio}
                          className="flex-grow sm:flex-grow-0 flex items-center justify-center gap-2 px-4 py-2.5 studio-neon-gradient hover:shadow-lg text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                        >
                          {isAnalyzingRefAudio ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>جاري قياس الترددات وتقريب الخامة الصوتية...</span>
                            </>
                          ) : (
                            <>
                              <Wand2 className="w-4 h-4" />
                              <span>إعادة تحليل العينة وتقريب خامة الصوت</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Voice Timbre Approximation Analysis Results Card */}
                    {refAudioAnalysis && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-slate-950/90 p-4 rounded-2xl border border-cyan-400/30 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Sparkles className="w-4 h-4 text-cyan-400" />
                            <h4 className="text-xs font-bold text-white">
                              نتيجة تحليل العينة وتقريب الخامة: {refAudioAnalysis.voiceCloneName || 'صوت مقترب'}
                            </h4>
                            {refAudioAnalysis.genderAndAge && (
                              <span className="text-[10px] font-semibold text-cyan-200 bg-slate-900 px-2 py-0.5 rounded-lg border border-white/10">
                                {refAudioAnalysis.genderAndAge}
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                                refAudioAnalysis.analysisSource === 'local_only' || refAnalysisIsLocalFallback
                                  ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                                  : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                              }`}
                            >
                              {refAudioAnalysis.analysisSource === 'local_only' || refAnalysisIsLocalFallback
                                ? 'قياسات فيزيائية محلية فقط (بدون تحليل الخادم)'
                                : 'تحليل الخادم + القياسات الصوتية المحلية'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => applyReferenceAnalysisToStudio(refAudioAnalysis)}
                            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-white/10"
                          >
                            <Check className="w-3.5 h-3.5 text-cyan-400" />
                            <span>تحديث وتفعيل تقريب الخامة للنصوص</span>
                          </button>
                        </div>

                        <p className="text-xs text-slate-200 leading-relaxed bg-slate-900/90 p-3 rounded-xl border border-white/10">
                          {refAudioAnalysis.summary}
                        </p>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div className="bg-slate-900/90 p-2.5 rounded-xl border border-white/10">
                            <span className="text-slate-400 block text-[10px]">الخامة الأساسية الأقرب</span>
                            <span className="font-bold text-white">
                              {getArabicVoiceTimbreLabel(refAudioAnalysis.baseVoice || 'Charon')} ({PERSONAS.find(p => p.id === refAudioAnalysis.recommendedPersona)?.name || refAudioAnalysis.recommendedPersona})
                            </span>
                          </div>
                          <div className="bg-slate-900/90 p-2.5 rounded-xl border border-white/10">
                            <span className="text-slate-400 block text-[10px]">التردد الأساسي المقاس</span>
                            <span className="font-bold text-cyan-300 tabular-nums">
                              {refAudioAnalysis.targetPitchHz || 130} هرتز ({refAudioAnalysis.pitchDetuneCents ?? 0} سنت)
                            </span>
                          </div>
                          <div className="bg-slate-900/90 p-2.5 rounded-xl border border-white/10">
                            <span className="text-slate-400 block text-[10px]">إزاحة الرنين والسرعة</span>
                            <span className="font-bold text-cyan-300 tabular-nums">
                              {(refAudioAnalysis.formantShiftCents ?? 0) > 0 ? `+${refAudioAnalysis.formantShiftCents}` : (refAudioAnalysis.formantShiftCents ?? 0)} سنت · السرعة {refAudioAnalysis.recommendedSpeed}
                            </span>
                          </div>
                          <div className="bg-slate-900/90 p-2.5 rounded-xl border border-white/10">
                            <span className="text-slate-400 block text-[10px]">اللهجة والنبرة المقترحة</span>
                            <span className="font-bold text-white">
                              {DIALECTS.find(d => d.id === refAudioAnalysis.recommendedDialect)?.name || refAudioAnalysis.recommendedDialect}
                            </span>
                          </div>
                        </div>

                        {refAudioAnalysis.spokenSample && (
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-950/60 p-3 rounded-xl border border-cyan-400/25">
                            <div className="text-xs text-slate-200">
                              <span className="font-bold text-cyan-300 ml-1">النص المسموع في العينة المرفوعة:</span>
                              <span>"{refAudioAnalysis.spokenSample}"</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                playUISound('click');
                                setText(refAudioAnalysis.spokenSample || '');
                              }}
                              className="px-3 py-1 studio-neon-gradient text-white rounded-lg text-[11px] font-bold transition-all cursor-pointer flex-shrink-0"
                            >
                              نسخ لمربع النص للمقارنة المباشرة
                            </button>
                          </div>
                        )}

                        {refAnalysisAppliedMsg && (
                          <div
                            className={`text-xs font-bold px-3 py-2.5 rounded-xl flex items-center gap-2 border ${
                              refAnalysisIsLocalFallback
                                ? 'text-amber-200 bg-amber-500/15 border-amber-400/30'
                                : 'text-emerald-200 bg-emerald-500/15 border-emerald-400/30'
                            }`}
                          >
                            {refAnalysisIsLocalFallback ? (
                              <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                            ) : (
                              <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                            )}
                            <span>{refAnalysisAppliedMsg}</span>
                          </div>
                        )}
                      </motion.div>
                    )}

                    {/* Audio Mixing & Blending Controls with Generated Speech Output */}
                    <div className="bg-slate-950/80 p-4 rounded-2xl border border-white/10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold text-white">
                            دمج الملف الصوتي المرفوع مع الصوت المولد (اختياري)
                          </h4>
                          <p className="text-[10px] text-slate-400">
                            اختر طريقة دمج الملف المرفوع مع الصوت المتولد (خلفية متزامنة، مقدمة قبل الكلام، أو خاتمة بعد الكلام)
                          </p>
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer select-none bg-slate-900 px-3 py-1.5 rounded-xl border border-white/10">
                          <input
                            type="checkbox"
                            checked={autoMixRefOnGenerate}
                            onChange={(e) => {
                              playUISound('click');
                              setAutoMixRefOnGenerate(e.target.checked);
                            }}
                            className="accent-cyan-400 w-3.5 h-3.5 rounded cursor-pointer"
                          />
                          <span className="text-[11px] font-bold text-slate-200">
                            دمج تلقائي مع كل توليد صوت جديد
                          </span>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        {[
                          {
                            id: 'background' as AudioReferenceMixMode,
                            title: 'خلفية صوتية متزامنة مع الكلام',
                            desc: 'يعمل تحت صوت المتحدث طوال مدة الكلام',
                            defaultVol: 0.25,
                          },
                          {
                            id: 'intro' as AudioReferenceMixMode,
                            title: 'مقدمة صوتية قبل الكلام',
                            desc: 'يُعزف أولاً ثم يبدأ النص المنطوق',
                            defaultVol: 0.85,
                          },
                          {
                            id: 'outro' as AudioReferenceMixMode,
                            title: 'خاتمة صوتية بعد الكلام',
                            desc: 'يبدأ النص المنطوق ثم يُختتم بالملف المرفوع',
                            defaultVol: 0.85,
                          },
                        ].map(m => {
                          const isSelectedMode = refMixMode === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                playUISound('click');
                                setRefMixMode(m.id);
                                setRefMixVolume(m.defaultVol);
                              }}
                              className={`p-3 rounded-xl text-right border transition-all cursor-pointer ${
                                isSelectedMode
                                  ? 'studio-neon-gradient text-white border-cyan-400/50'
                                  : 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border-white/10'
                              }`}
                            >
                              <div className="text-xs font-bold">{m.title}</div>
                              <div className={`text-[10px] mt-0.5 ${isSelectedMode ? 'text-white/90' : 'text-slate-400'}`}>
                                {m.desc}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                        {/* Reference Volume Slider */}
                        <div className="flex items-center gap-3 flex-grow max-w-md bg-slate-900 px-3.5 py-2 rounded-xl border border-white/10">
                          <Volume2 className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                          <span className="text-[11px] font-bold text-slate-200 whitespace-nowrap">
                            مستوى صوت الملف المدمج:
                          </span>
                          <input
                            type="range"
                            min="0.05"
                            max="1.0"
                            step="0.05"
                            dir="ltr"
                            value={refMixVolume}
                            onChange={(e) => setRefMixVolume(parseFloat(e.target.value))}
                            className="flex-grow studio-slider cursor-pointer"
                          />
                          <span className="text-xs font-bold text-cyan-300 tabular-nums w-10 text-left">
                            {Math.round(refMixVolume * 100)}%
                          </span>
                        </div>

                        {/* Mix Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2">
                          {isCurrentAudioMixedWithRef && rawUnmixedTtsBase64 && (
                            <button
                              type="button"
                              onClick={restoreUnmixedTTSAudio}
                              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-white/10"
                            >
                              <Undo2 className="w-3.5 h-3.5" />
                              <span>استعادة الصوت الخام قبل الدمج</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={handleMixReferenceWithActiveTTS}
                            disabled={isMixingRefAudio || (!activeAudioBase64 && !rawUnmixedTtsBase64)}
                            className="px-4 py-2.5 studio-neon-gradient text-white rounded-xl text-xs font-bold transition-all disabled:opacity-40 cursor-pointer flex items-center gap-2 shadow-sm"
                            title={
                              activeAudioBase64
                                ? 'دمج الملف الصوتي المرفوع مع الصوت المتولد الحالي وتشغيله'
                                : 'قم بتوليد الصوت أولاً لتفعيل الدمج المباشر'
                            }
                          >
                            {isMixingRefAudio ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>جاري دمج الصوتين...</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 fill-white" />
                                <span>دمج مع الصوت المتولد وتشغيل النتيجة</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* STEP 4: WRITE THE SCRIPT + STICKY SELECTION SUMMARY BAR */}
              <div className="space-y-4 pt-3 border-t border-white/10">
                {/* Step 4 Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl studio-neon-gradient flex items-center justify-center text-white font-black text-sm shadow-md shadow-indigo-500/30">
                      4
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2 flex-wrap">
                        <span>الخطوة 4: اكتب النص</span>
                        <span className="text-[11px] font-semibold text-cyan-300 bg-indigo-500/20 px-2.5 py-0.5 rounded-md border border-cyan-400/30">
                          نطق كلمة بكلمة باللهجة المختارة · الوضوح أهم من التأثير
                        </span>
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        يُنطق النص باللهجة المختارة كما هو مكتوب بدون تنوين أو إعراب فصيح في العامية، ولا تُعتبر النقطتان «:» اسم متحدث إلا في وضع الحوار.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Sticky Active Selections Bar (شريط ثابت يعرض الاختيارات) */}
                <div className="sticky top-[112px] z-20 bg-gradient-to-r from-[#0B1228] via-[#131C38] to-[#0B1228] text-white rounded-2xl p-3.5 border border-indigo-400/30 shadow-lg shadow-indigo-950/30 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[11px] font-extrabold text-cyan-300 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>اختياراتك النشطة:</span>
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/30 font-bold text-cyan-200">
                      اللهجة: {DIALECTS.find(d => d.id === selectedDialect)?.name || 'مصري قاهري'}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-400/30 font-bold text-purple-200">
                      المعلق: {activeClonedVoice ? `بصمتي (${activeClonedVoice.name})` : selectedNarrator.name}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700 font-semibold text-slate-200">
                      الأداء: {getDramaticPerformanceDescription(performanceSliders.dramaticPerformance).split('—')[0].trim()}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700 text-cyan-300 tabular-nums">
                      السرعة: {performanceSliders.speedLevel.toFixed(2)} · الطبقة: {performanceSliders.pitchLevel > 0 ? `+${performanceSliders.pitchLevel}` : performanceSliders.pitchLevel} سنت
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-300 tabular-nums">
                    <span>عداد الحروف: <b className="text-cyan-300">{charCount}</b></span>
                    <span>•</span>
                    <span>الكلمات: <b className="text-cyan-300">{wordCount}</b>/{MAX_WORDS}</span>
                  </div>
                </div>

                {/* Text Area Toolbar with Microphone Dictation, AI Dialect Rewriter & Unified Smart Tashkeel */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Type className="w-4 h-4 text-cyan-400" />
                    <span className="text-xs font-bold text-white">
                      {activeClonedVoice
                        ? `النص المكتوب المراد نطقه بتقريب الخامة (${activeClonedVoice.name})`
                        : `النص المراد نطقه بصوت (${selectedNarrator.name})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playUISound('click');
                        setShowWordLimitModal(true);
                      }}
                      className="flex items-center gap-1 px-2 py-0.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 rounded-lg text-[10px] font-bold transition-all border border-cyan-400/30 cursor-pointer"
                    >
                      <Info className="w-3 h-3" />
                      <span>1,000 كلمة</span>
                    </button>
                  </div>

                  {/* Smart Studio Tools: Mic Dictation + Dialect Rewriter + Smart Tashkeel */}
                  <div className="flex flex-wrap items-center gap-2">
                    {originalTextBackup && (
                      <button
                        type="button"
                        onClick={undoAIPolish}
                        className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition-all cursor-pointer border border-white/10"
                        title="تراجع عن آخر تعديل بالذكاء الاصطناعي"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>تراجع</span>
                      </button>
                    )}

                    {/* 1. Live Microphone Speech-to-Text Dictation */}
                    <button
                      type="button"
                      onClick={() => toggleMicrophoneDictation('single')}
                      disabled={isTranscribingMic}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                        isRecordingMic && activeMicTarget === 'single'
                          ? 'bg-red-600 text-white border-red-600 animate-pulse shadow-md shadow-red-500/30'
                          : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/30'
                      }`}
                      title="تحدث في الميكروفون ليتم كتابة كلامك تلقائياً في المربع"
                    >
                      {isTranscribingMic && activeMicTarget === 'single' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>جاري كتابة كلامك...</span>
                        </>
                      ) : isRecordingMic && activeMicTarget === 'single' ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>إيقاف الإملاء الصوتي</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 text-emerald-400" />
                          <span>إملاء صوتي بالميكروفون</span>
                        </>
                      )}
                    </button>

                    {/* 2. AI Dialect Rewriter */}
                    <button
                      type="button"
                      onClick={() => handleAIPolish('rewrite_dialect')}
                      disabled={isPolishing || !text.trim()}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white border border-white/15 rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-sm"
                      title="يعيد صياغة النص بالكامل إلى مفردات ومصطلحات اللهجة المختارة"
                    >
                      {isPolishing && polishingMode === 'rewrite_dialect' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5 text-cyan-400" />
                      )}
                      <span>
                        تحويل صياغة النص لـ ({DIALECTS.find(d => d.id === selectedDialect)?.name.split('—')[0]?.trim() || 'اللهجة'})
                      </span>
                    </button>

                    {/* 3. Unified Smart Tashkeel */}
                    <button
                      type="button"
                      onClick={() => handleAIPolish('smart_tashkeel')}
                      disabled={isPolishing || !text.trim()}
                      className="flex items-center gap-1.5 px-3 py-1.5 studio-neon-gradient hover:shadow-md text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                      title="يضيف التشكيل الصوتي أو النحوي تلقائياً حسب اللهجة المختارة لضمان نطق سليم"
                    >
                      {isPolishing && polishingMode === 'smart_tashkeel' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {selectedRegion === 'fusha'
                          ? 'تشكيل نحوي للفصحى'
                          : selectedRegion === 'global_languages'
                            ? 'ضبط علامات الترقيم والنطق الصوتي'
                            : 'تشكيل وضبط نطق اللهجة'}
                      </span>
                    </button>

                    {selectedRegion !== 'global_languages' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!text.trim()) return;
                          playUISound('success');
                          setOriginalTextBackup(text);
                          setText(applyArabicPausalSukoon(text, true));
                          setPolishMessage('تم تنظيف النص وتسكين الحرف الأخير (ْ) عند جميع علامات الوقف ونهايات الجمل تلقائياً!');
                        }}
                        disabled={!text.trim()}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                        title="قاعدة الوقف بالسكون: يضع السكون (ْ) على الحرف الأخير من كل كلمة قبل أي علامة وقف أو نهاية جملة"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>تسكين الوقفات (ْ)</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (!text.trim()) return;
                        playUISound('success');
                        setOriginalTextBackup(text);
                        setNaturalBreathing(true);
                        const withBreaths = autoInsertBreathingPausesInText(text);
                        setText(withBreaths);
                        setPolishMessage('تم إدراج وقفات التنفس الطبيعي (...) بين الجمل الطويلة وتفعيل الأنفاس والتنهيدات الخفيفة لتعزيز الطابع البشري!');
                      }}
                      disabled={!text.trim()}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-400/30 rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                      title="يدرج وقفات طويلة (...) في المواضع الطبيعية داخل النص لتفعيل الأنفاس البشرية والتنهيدات الخفيفة ومنع الشعور بالروبوتية"
                    >
                      <Wind className="w-3.5 h-3.5 text-cyan-400" />
                      <span>توزيع أنفاس طبيعية (...)</span>
                    </button>

                    <button
                      type="button"
                      onClick={copyTextToClipboard}
                      disabled={!text.trim()}
                      className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer disabled:opacity-40 border border-white/10"
                      title="نسخ النص"
                    >
                      {copySuccess ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={handleClearSingleText}
                      disabled={!text.trim()}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-400/30 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      title="حذف النص بالكامل لكتابة نص جديد (يمكنك الضغط على تراجع لاستعادته)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف النص</span>
                    </button>
                  </div>
                </div>

                {polishMessage && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-2.5 bg-emerald-500/15 border border-emerald-400/30 rounded-xl text-xs font-bold text-emerald-200 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-1.5">
                      <Check className="w-4 h-4 text-emerald-400" />
                      {polishMessage}
                    </span>
                    <button onClick={undoAIPolish} className="text-emerald-300 underline text-[11px] hover:text-white cursor-pointer">
                      تراجع عن التعديل
                    </button>
                  </motion.div>
                )}

                <textarea
                  className="w-full h-40 bg-slate-950/75 text-white text-xl sm:text-2xl font-medium leading-relaxed outline-none border border-white/15 focus:border-cyan-400/60 rounded-2xl p-4 resize-y placeholder:text-slate-500"
                  placeholder={
                    activeClonedVoice
                      ? `اكتب أي نص هنا ليتم توليده ونطقه بتقريب الخامة (${activeClonedVoice.name}) وبلهجة (${DIALECTS.find(d => d.id === selectedDialect)?.name || 'اللهجة المختارة'})...`
                      : `اكتب النص هنا أو استخدم "إملاء صوتي بالميكروفون" أو "تحويل صياغة النص" ليتحدث بصوت (${selectedNarrator.name}) ولهجة (${DIALECTS.find(d => d.id === selectedDialect)?.name || 'اللهجة المختارة'})...`
                  }
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-2 border-t border-white/10">
                  <div className="flex items-center gap-4">
                    <span className={wordCount > MAX_WORDS ? 'text-red-400 font-bold' : ''}>
                      الكلمات: <b className="text-white">{wordCount}</b> / {MAX_WORDS}
                    </span>
                    <span>الأحرف: <b className="text-white">{charCount}</b></span>
                  </div>
                  {text.trim() && (
                    <button
                      type="button"
                      onClick={handleClearSingleText}
                      className="flex items-center gap-1 text-red-400 hover:text-red-300 hover:bg-red-500/15 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer"
                      title="حذف النص من الخانة للبدء في تسجيل جديد"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>مسح النص بعد الانتهاء</span>
                    </button>
                  )}
                </div>

                {/* Live Spoken Text Preview after Cleaning */}
                {text.trim() && singleVoiceSpokenPreview && (
                  <div className="bg-slate-900/85 border border-white/10 rounded-2xl p-3.5 space-y-1.5 text-right">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-cyan-300 flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                        <span>معاينة النص المنطوق بعد التنظيف (دون تغيير النص الأصلي المحفوظ — يحتفظ بالكلام قبل «:» والروابط والتوقيتات):</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {naturalBreathing && singleVoiceSpokenPreview.breathingPauseCount > 0 && (
                          <span className="text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 px-2 py-0.5 rounded-lg flex items-center gap-1">
                            <Wind className="w-3 h-3 text-cyan-400" />
                            <span>تأثيرات التنفس الطبيعي مفعّلة ({singleVoiceSpokenPreview.breathingPauseCount} وقفة ...)</span>
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {singleVoiceSpokenPreview.spokenText.length} حرف منطوق
                        </span>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-white font-medium leading-relaxed bg-slate-950/80 p-2.5 rounded-xl border border-white/10 break-words">
                      {singleVoiceSpokenPreview.spokenText}
                    </p>
                    {singleVoiceSpokenPreview.styleDirective && (
                      <p className="text-[10px] text-slate-400 truncate">
                        <b className="text-slate-200">توجيه الأسلوب المنفصل عن النص:</b> {singleVoiceSpokenPreview.styleDirective}
                      </p>
                    )}
                  </div>
                )}
                
                <AnimatePresence>
                  {error && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-red-500/15 p-4 rounded-2xl flex items-center gap-3 text-red-200 border border-red-400/40"
                    >
                      <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
                      <p className="text-sm font-medium">{error}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Action Button with Real Chunk Progress, Cancel, and Audio Downloads */}
              <div className="pt-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-grow md:flex-grow-0">
                  <button
                    onClick={handleSpeak}
                    disabled={isLoading}
                    className="flex-grow md:flex-grow-0 min-w-[260px] relative h-16 studio-neon-gradient text-white rounded-3xl font-bold text-base flex items-center justify-center transition-all active:scale-95 disabled:opacity-90 overflow-hidden shadow-lg shadow-indigo-500/25 cursor-pointer"
                  >
                    {isLoading && chunkProgress && (
                      <motion.div
                        className="absolute inset-0 bg-gradient-to-r from-cyan-500 to-indigo-600 z-0"
                        initial={{ width: 0 }}
                        animate={{
                          width: `${Math.max(15, Math.round((chunkProgress.current / Math.max(1, chunkProgress.total)) * 100))}%`,
                        }}
                        transition={{ ease: 'easeOut', duration: 0.25 }}
                      />
                    )}

                    <div className="relative z-10 flex items-center gap-3 px-6">
                      {isLoading ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span className="text-xs sm:text-sm">
                            {chunkProgress
                              ? `المقطع ${chunkProgress.current} من ${chunkProgress.total}${loadingStatusText ? ` — ${loadingStatusText}` : ''}`
                              : loadingStatusText || 'جاري توليد الصوت...'}
                          </span>
                        </>
                      ) : isPlaying ? (
                        <>
                          <Volume2 className="w-5 h-5 animate-pulse text-cyan-200" />
                          <span>يتم التشغيل الآن...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5 fill-white" />
                          <span>
                            {activeClonedVoice
                              ? `توليد وتشغيل النص ببصمتي (${activeClonedVoice.name})`
                              : `توليد بصوت (${selectedNarrator.name})`}
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  {isLoading && (
                    <button
                      type="button"
                      onClick={cancelSpeakGeneration}
                      className="h-14 px-5 rounded-3xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-md"
                    >
                      <X className="w-4 h-4" />
                      <span>إلغاء الطلب</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button 
                    onClick={() => handleSave()}
                    disabled={!activeAudioBase64}
                    className="h-14 px-5 rounded-3xl bg-slate-900 hover:bg-slate-800 text-white border border-white/15 transition-all flex items-center gap-2 text-xs sm:text-sm font-bold disabled:opacity-30 cursor-pointer"
                    title="حفظ في سجل التوليدات السابقة بالمتصفح"
                  >
                    <Save className="w-4 h-4 text-cyan-400" />
                    <span>حفظ في السجل</span>
                  </button>

                  <button 
                    onClick={() => activeAudioBase64 && handleDownload(activeAudioBase64, selectedNarrator.name, undefined, 'wav')}
                    disabled={!activeAudioBase64}
                    className="h-14 px-4 rounded-3xl bg-slate-900 hover:bg-slate-800 text-white border border-cyan-400/30 transition-all flex items-center justify-center gap-1.5 text-xs font-bold disabled:opacity-30 cursor-pointer"
                    title="تحميل كملف صوتي قياسي غير مضغوط عالي الجودة"
                  >
                    <Download className="w-4 h-4 text-cyan-300" />
                    <span>تحميل بجودة قياسية</span>
                  </button>

                  <button 
                    onClick={() => activeAudioBase64 && handleDownload(activeAudioBase64, selectedNarrator.name, undefined, 'mp3')}
                    disabled={!activeAudioBase64}
                    className="h-14 px-4 rounded-3xl bg-indigo-600 hover:bg-indigo-500 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-bold disabled:opacity-30 cursor-pointer"
                    title="تحميل كملف صوتي مضغوط للنشر"
                  >
                    <Download className="w-4 h-4" />
                    <span>تحميل بصيغة مضغوطة</span>
                  </button>
                </div>
              </div>
              </motion.div>
            </div>
          )}

          {/* TAB 2: MULTI-SPEAKER DIALOGUE STUDIO */}
          {activeTab === 'dialogue' && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="studio-glass rounded-[40px] shadow-2xl border border-indigo-400/20 p-6 sm:p-8 space-y-8"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-cyan-500/15 text-cyan-400 rounded-xl border border-cyan-400/30">
                      <Film className="w-5 h-5" />
                    </div>
                    <h2 className="text-xl font-bold text-white">استوديو الحوار والسيناريو الدرامي</h2>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    أضف شخصيات أو أصواتك المقتربة ولهجات عربية مختلفة لكل سطر، أو اكتب فكرة المشهد ليقوم الذكاء الاصطناعي بتأليف الحوار وتوزيع الأدوار تلقائياً
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {clonedVoices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => applyAllDialogueLinesWithClonedVoice(activeClonedVoiceId || clonedVoices[0].id)}
                      className="px-3.5 py-2 bg-purple-600/30 hover:bg-purple-600/50 text-purple-100 border border-purple-400/30 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                      title="تعيين الصوت المقترب النشط لجميع أسطر الحوار لقراءة السيناريو بالكامل"
                    >
                      <FileAudio className="w-3.5 h-3.5 text-purple-300" />
                      <span>تطبيق الصوت المقترب ({(activeClonedVoice || clonedVoices[0]).name}) على كل الأسطر</span>
                    </button>
                  )}
                  <button
                    onClick={() => loadSampleScene(SAMPLE_SCENES[1])}
                    className="px-3.5 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 text-xs font-bold rounded-xl transition-all border border-cyan-400/30 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    <span>مشهد الحارة والفتوات</span>
                  </button>
                  <button
                    onClick={() => loadSampleScene(SAMPLE_SCENES[2])}
                    className="px-3.5 py-2 bg-slate-900/80 hover:bg-slate-800 text-slate-200 text-xs font-bold rounded-xl transition-all border border-white/10 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-cyan-400" />
                    <span>حوار عربي مشترك</span>
                  </button>
                  <button
                    onClick={() => loadSampleScene(SAMPLE_SCENES[0])}
                    className="px-3.5 py-2 bg-slate-900/80 hover:bg-slate-800 text-slate-200 text-xs font-bold rounded-xl transition-all border border-white/10 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Ghost className="w-3.5 h-3.5 text-purple-400" />
                    <span>مشهد رعب</span>
                  </button>
                </div>
              </div>

              {/* DIALOGUE INPUT MODE SWITCHER & STUDIO */}
              <div className="bg-slate-950/85 text-white rounded-3xl p-5 sm:p-6 space-y-5 shadow-xl border border-indigo-400/20">
                {/* Mode Selector Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                  <div className="flex flex-wrap items-center gap-2 bg-slate-900/90 p-1 rounded-2xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        playUISound('click');
                        setDialogueInputMode('full_script');
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                        dialogueInputMode === 'full_script'
                          ? 'studio-neon-gradient text-white shadow-md'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <FileText className="w-4 h-4" />
                      <span>إدخال نص المشهد بالكامل أو رفع ملف نصي (مع الشخصيات والتوقيت)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playUISound('click');
                        setDialogueInputMode('ai_idea');
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                        dialogueInputMode === 'ai_idea'
                          ? 'studio-neon-gradient text-white shadow-md'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Wand2 className="w-4 h-4" />
                      <span>تأليف المشهد بالذكاء الاصطناعي من فكرة</span>
                    </button>
                  </div>

                  {/* Strict Colon Rule Badge */}
                  <div className="flex items-center gap-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-3 py-1.5 rounded-xl text-[11px] font-bold">
                    <Check className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>قاعدة النقطتين (:): يُفصل اسم المتحدث قبل (:) للشخصيات المعروفة أو عند تفعيل خيار تقسيم السطور كحوار</span>
                  </div>
                </div>

                {dialogueInputMode === 'full_script' ? (
                  <div className="space-y-5">
                    {/* STEP 1: PARTICIPATING CHARACTERS & CASTING TABLE */}
                    <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-4 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                            <Users className="w-4 h-4 text-cyan-400" />
                            <span>1. الشخصيات المشاركة في المشهد وتوزيع الأصوات ({characterCastings.length})</span>
                          </h3>
                          <p className="text-[11px] text-slate-300 mt-0.5">
                            اختر الشخصيات المشاركة مسبقاً أو الصق النص ليتم استخراج كل اسم قبل النقطتين (:) تلقائياً وتحديد صوته ولهجته
                          </p>
                        </div>

                        {/* Quick Pre-select Character Add Row */}
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={newCastCharacterName}
                            onChange={(e) => setNewCastCharacterName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && addParticipatingCharacter()}
                            placeholder="اسم الشخصية في النص (مثال: أحمد، سارة)..."
                            className="bg-slate-950/90 border border-white/15 focus:border-cyan-400 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-400 outline-none w-48 sm:w-56"
                          />
                          <select
                            value={newCastVoiceKey}
                            onChange={(e) => setNewCastVoiceKey(e.target.value)}
                            className="bg-slate-950/90 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white outline-none cursor-pointer"
                          >
                            {clonedVoices.length > 0 && (
                              <optgroup label="أصوات مقتربة من عينة" className="text-black">
                                {clonedVoices.map(cv => (
                                  <option key={cv.id} value={`cloned:${cv.id}`} className="text-black">
                                    صوت مقترب: {cv.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="شخصيات الاستوديو" className="text-black">
                              {PERSONAS.map(p => (
                                <option key={p.id} value={p.id} className="text-black">
                                  {p.name}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                          <button
                            type="button"
                            onClick={() => addParticipatingCharacter()}
                            className="px-3 py-1.5 studio-neon-gradient text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة للمشهد</span>
                          </button>
                        </div>
                      </div>

                      {/* Quick Preset Character Chips to Pre-Select */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] text-slate-400 ml-1">إضافة سريعة للشخصيات المشاركة:</span>
                        {clonedVoices.map(cv => (
                          <button
                            key={cv.id}
                            type="button"
                            onClick={() => addParticipatingCharacter(cv.name, `cloned:${cv.id}`)}
                            className="text-[10px] bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-400/30 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>{cv.name} (خامة مقتربة)</span>
                          </button>
                        ))}
                        {PERSONAS.filter(p =>
                          ['aser', 'sara', 'tarek', 'khadija', 'grandpa_mahmoud', 'dr_sameh', 'layla', 'omar', 'mariam'].includes(p.id)
                        ).map(p => {
                          const shortLabel = p.name.split('(')[0].trim();
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => addParticipatingCharacter(shortLabel, p.id)}
                              className="text-[10px] bg-white/10 hover:bg-white/20 text-slate-200 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3 text-cyan-400" />
                              <span>{shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Participating Characters Mapping Grid */}
                      {characterCastings.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2">
                          {characterCastings.map((cast) => {
                            const selectedVoiceVal = cast.clonedVoiceId
                              ? `cloned:${cast.clonedVoiceId}`
                              : cast.persona;
                            return (
                              <div
                                key={cast.characterName}
                                className="bg-slate-950/80 border border-white/10 rounded-xl p-3 flex flex-col gap-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="px-2.5 py-1 rounded-lg studio-neon-gradient text-white text-xs font-bold truncate">
                                      {cast.characterName}:
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => insertCharacterCueIntoScript(cast.characterName)}
                                      className="text-[10px] bg-white/10 hover:bg-white/20 text-slate-200 px-2 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 flex-shrink-0"
                                      title="إدراج سطر جديد لهذه الشخصية مع التوقيت في مربع النص بالأسفل"
                                    >
                                      <Plus className="w-3 h-3 text-cyan-400" />
                                      <span>إدراج سطر في النص</span>
                                    </button>
                                  </div>

                                  {characterCastings.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => removeParticipatingCharacter(cast.characterName)}
                                      className="p-1 text-slate-400 hover:text-red-400 transition cursor-pointer"
                                      title="إزالة من قائمة التوزيع"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  {/* Voice / Cloned Voice Picker */}
                                  <select
                                    value={selectedVoiceVal}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val.startsWith('cloned:')) {
                                        const cId = val.replace('cloned:', '');
                                        const cv = clonedVoices.find(v => v.id === cId);
                                        if (cv) {
                                          updateCharacterCast(cast.characterName, {
                                            clonedVoiceId: cv.id,
                                            persona: cv.recommendedPersona,
                                            dialect: cv.recommendedDialect,
                                            tone: cv.recommendedTone,
                                          });
                                        }
                                      } else {
                                        updateCharacterCast(cast.characterName, {
                                          clonedVoiceId: undefined,
                                          persona: val as Persona,
                                        });
                                      }
                                    }}
                                    className="bg-slate-900 border border-white/15 rounded-lg px-2 py-1.5 text-[11px] font-bold text-white outline-none cursor-pointer truncate"
                                  >
                                    {clonedVoices.length > 0 && (
                                      <optgroup label="أصوات مقتربة من عينة" className="text-black">
                                        {clonedVoices.map(cv => (
                                          <option key={cv.id} value={`cloned:${cv.id}`} className="text-black">
                                            صوت مقترب: {cv.name}
                                          </option>
                                        ))}
                                      </optgroup>
                                    )}
                                    <optgroup label="شخصيات الاستوديو" className="text-black">
                                      {PERSONAS.map(p => (
                                        <option key={p.id} value={p.id} className="text-black">
                                          {p.name}
                                        </option>
                                      ))}
                                    </optgroup>
                                  </select>

                                  {/* Dialect Picker */}
                                  <select
                                    value={cast.dialect}
                                    onChange={(e) =>
                                      updateCharacterCast(cast.characterName, {
                                        dialect: e.target.value as Dialect,
                                      })
                                    }
                                    className="bg-slate-900 border border-white/15 rounded-lg px-2 py-1.5 text-[11px] font-bold text-white outline-none cursor-pointer truncate"
                                  >
                                    {DIALECTS.map(d => (
                                      <option key={d.id} value={d.id} className="text-black">
                                        {d.name} ({d.country})
                                      </option>
                                    ))}
                                  </select>

                                  {/* Tone Picker */}
                                  <select
                                    value={cast.tone}
                                    onChange={(e) =>
                                      updateCharacterCast(cast.characterName, {
                                        tone: e.target.value as Tone,
                                      })
                                    }
                                    className="bg-slate-900 border border-white/15 rounded-lg px-2 py-1.5 text-[11px] font-bold text-white outline-none cursor-pointer truncate"
                                  >
                                    {TONES.map(t => (
                                      <option key={t.id} value={t.id} className="text-black">
                                        {t.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* STEP 2: FULL SCENE TEXT EDITOR & SCRIPT FILE UPLOAD */}
                    <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                            <FileText className="w-4 h-4 text-cyan-400" />
                            <span>2. نص المشهد الحواري بالكامل أو رفع ملف نصي</span>
                            {scriptFileName && (
                              <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded-lg font-mono">
                                {scriptFileName}
                              </span>
                            )}
                          </h3>
                          <p className="text-[11px] text-slate-300 mt-0.5">
                            اكتب كل جملة في سطر بصيغة <b className="text-white font-mono">اسم الشخصية (00:05): الجملة المنطوقة</b> — يُفصل اسم الشخصية قبل (:) دون حذف جمل تحتوي على نقطتين عاديتين
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="file"
                            id="dialogue-script-file-upload"
                            accept=".txt,.srt,.vtt,.docx,.pdf"
                            onChange={handleDialogueScriptFileUpload}
                            className="hidden"
                          />
                          <label
                            htmlFor="dialogue-script-file-upload"
                            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border border-white/15"
                          >
                            {isParsingScriptFile ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                                <span>جاري قراءة ملف المشهد...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                                <span>رفع ملف نصي للمشهد (نصي / ترجمة / مستند)</span>
                              </>
                            )}
                          </label>

                          <button
                            type="button"
                            onClick={() => {
                              playUISound('click');
                              const sampleTemplate =
                                `طارق (00:00): يا رجالة، الخطة هتبدأ بالظبط في الميعاد ومفيش مجال لأي غلطة!\n` +
                                `آسر (00:05): متقلقش يا معلم طارق، أنا مأمن البوابة الشرقية بالكامل.\n` +
                                `سارة (00:10): وأنا راجعت أجهزة الاتصال، الإشارة واضحة وجاهزين للتحرك فوراً!`;
                              setFullScriptText(sampleTemplate);
                              parseFullScriptAndExtractCast(sampleTemplate);
                            }}
                            className="px-3 py-2 bg-white/10 hover:bg-white/20 text-slate-200 rounded-xl text-xs font-bold transition cursor-pointer"
                          >
                            تجربة قالب نصي بالتوقيت
                          </button>

                          {fullScriptText.trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                playUISound('delete');
                                setFullScriptText('');
                                setScriptFileName(null);
                                setScriptParseFeedback(null);
                              }}
                              className="px-3 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                              title="حذف نص المشهد بالكامل"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف النص</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <textarea
                        value={fullScriptText}
                        onChange={(e) => setFullScriptText(e.target.value)}
                        rows={6}
                        placeholder={`اكتب أو الصق نص المشهد بالكامل هنا...\nمثال:\nأحمد (00:00): السلام عليكم يا شباب، جاهزين نبدأ التصوير؟\nسارة (00:04): أيوة يا أحمد، الكاميرات والإضاءة كلها جاهزة.\nطارق (00:09): يلا بينا نبدأ المشهد الأول على بركة الله!`}
                        className="w-full bg-slate-950/90 border border-white/15 focus:border-cyan-400 rounded-2xl p-4 text-sm sm:text-base text-white placeholder:text-slate-500 outline-none leading-relaxed resize-y"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-slate-300">
                            الصيغ المدعومة قبل النقطتين: <code className="text-cyan-300 font-mono">أحمد (00:05):</code> أو <code className="text-cyan-300 font-mono">[00:05 - 00:09] سارة:</code> أو <code className="text-cyan-300 font-mono">00:12 طارق:</code>
                          </div>
                          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={forceDialogueSplit}
                              onChange={(e) => setForceDialogueSplit(e.target.checked)}
                              className="accent-cyan-400 w-3.5 h-3.5 rounded cursor-pointer"
                            />
                            <span>تفسير كل سطر يحتوي على نقطتين (:) كاسم شخصية وحوار حتى لو لم يكن الاسم مسجلاً مسبقاً</span>
                          </label>
                        </div>

                        <button
                          type="button"
                          onClick={() => parseFullScriptAndExtractCast()}
                          disabled={!fullScriptText.trim()}
                          className="px-5 py-2.5 studio-neon-gradient text-white rounded-xl text-xs sm:text-sm font-bold transition disabled:opacity-50 cursor-pointer flex items-center gap-2 shadow-lg shadow-indigo-500/25"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>تحليل نص المشهد وتوزيع الجمل والشخصيات والتوقيتات</span>
                        </button>
                      </div>

                      {scriptParseFeedback && (
                        <div className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                          <span>{scriptParseFeedback}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl studio-neon-gradient text-white">
                          <Wand2 className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold flex items-center gap-2">
                            <span>مولّد المشاهد والحوارات التلقائي بالذكاء الاصطناعي</span>
                          </h3>
                          <p className="text-[11px] text-slate-300">
                            اكتب فكرة المشهد في سطر واحد، وسيقوم التطبيق بتأليف الحوار واختيار الشخصيات واللهجات والمشاعر لكل سطر تلقائياً
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 bg-slate-900 px-3 py-1.5 rounded-xl border border-white/10">
                        <span className="text-[11px] text-slate-300">عدد الأسطر:</span>
                        {[3, 4, 6].map(num => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => { playUISound('click'); setDialogueSceneLinesCount(num); }}
                            className={`px-2 py-0.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                              dialogueSceneLinesCount === num ? 'studio-neon-gradient text-white' : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={dialogueTopic}
                        onChange={(e) => setDialogueTopic(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleGenerateAIScene()}
                        placeholder="اكتب فكرة المشهد هنا... (مثال: خناقة في حارة شعبية بين فتوة وشاب جدع، أو نقاش طريف بين مصري وسعودي)"
                        className="flex-grow bg-slate-900 border border-white/15 focus:border-cyan-400 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white placeholder:text-slate-400 outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleGenerateAIScene}
                        disabled={isGeneratingAIScene || !dialogueTopic.trim()}
                        className="px-5 py-3 rounded-2xl studio-neon-gradient text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer flex-shrink-0 shadow-lg shadow-indigo-500/25"
                      >
                        {isGeneratingAIScene ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>جاري تأليف المشهد...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" />
                            <span>توليد المشهد وتوزيع الأدوار</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Quick Idea Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] text-slate-400 ml-1">أفكار سريعة:</span>
                      {[
                        'مواجهة حادة في حارة شعبية بين المعلم وشاب جدع بلهجة الحواري',
                        'حوار كوميدي طريف بين صديق مصري وصديق سعودي في مقهى',
                        'مشهد رعب وغموض في قصر مهجور ليلاً مع ظهور صوت مرعب',
                        'عتاب درامي مؤثر بين زوجين في لحظة صراحة',
                      ].map((idea, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            playUISound('click');
                            setDialogueTopic(idea);
                          }}
                          className="text-[10px] bg-white/10 hover:bg-white/20 text-slate-200 px-2.5 py-1 rounded-full transition cursor-pointer"
                        >
                          {idea}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <AnimatePresence>
                {error && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-red-500/15 p-4 rounded-2xl flex items-center gap-3 text-red-200 border border-red-400/40"
                  >
                    <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
                    <p className="text-sm font-medium">{error}</p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Dialogue Lines Timeline */}
              <div className="space-y-4">
                {dialogueLines.map((line, index) => {
                  const currentP = PERSONAS.find(p => p.id === line.persona) || PERSONAS[0];
                  const lineClonedVoice = line.clonedVoiceId
                    ? clonedVoices.find(v => v.id === line.clonedVoiceId) || null
                    : null;
                  const currentD = DIALECTS.find(d => d.id === (line.dialect || 'cairo')) || DIALECTS[0];
                  const lineRegion = currentD.region;
                  return (
                    <motion.div 
                      key={line.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-slate-900/75 border border-white/10 rounded-3xl p-5 space-y-4 relative group hover:border-cyan-400/35 transition-all"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 text-xs font-bold flex items-center justify-center font-mono tabular-nums">
                            {index + 1}
                          </span>

                          {/* Editable Non-Spoken Character Name & Timestamp Badges (Before Colon) */}
                          <div
                            className="flex items-center gap-1.5 bg-slate-950 text-white px-2.5 py-1 rounded-xl border border-white/15"
                            title="اسم الشخصية وتوقيت الجملة قبل النقطتين (لا يتم نطقهما إطلاقاً)"
                          >
                            <input
                              type="text"
                              value={line.speakerName ?? ''}
                              onChange={(e) => updateDialogueLine(line.id, { speakerName: e.target.value })}
                              placeholder={lineClonedVoice ? lineClonedVoice.name : currentP.name.split('(')[0].trim()}
                              className="bg-transparent text-xs font-bold text-white placeholder:text-slate-400 outline-none w-20 sm:w-24"
                            />
                            <span className="text-white/30">|</span>
                            <input
                              type="text"
                              dir="ltr"
                              value={line.timestampLabel ?? ''}
                              onChange={(e) => {
                                const rawTs = e.target.value;
                                const parsedSec = parseSingleTimestampToSeconds(rawTs.split('-')[0] || rawTs);
                                updateDialogueLine(line.id, {
                                  timestampLabel: rawTs,
                                  startTimeSec: parsedSec,
                                });
                              }}
                              placeholder="00:00"
                              className="bg-white/10 rounded px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-cyan-300 placeholder:text-slate-500 outline-none w-14 text-center"
                              title="توقيت بداية الجملة (مثال: 00:05) — لا يُنطق"
                            />
                            <span className="text-cyan-400 font-bold text-xs">:</span>
                          </div>

                          {/* Speaker Voice Selector (supports Cloned Voices + Built-in Personas) */}
                          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-sm ${
                            lineClonedVoice
                              ? 'bg-purple-500/15 border-purple-400/30'
                              : 'bg-slate-950/85 border-white/10'
                          }`}>
                            {lineClonedVoice ? (
                              <FileAudio className="w-4 h-4 text-purple-400" />
                            ) : (
                              <currentP.icon className="w-4 h-4 text-cyan-400" />
                            )}
                            <select
                              value={lineClonedVoice ? `cloned:${lineClonedVoice.id}` : line.persona}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.startsWith('cloned:')) {
                                  const cId = val.replace('cloned:', '');
                                  const cv = clonedVoices.find(v => v.id === cId);
                                  if (cv) {
                                    updateDialogueLine(line.id, {
                                      clonedVoiceId: cv.id,
                                      persona: cv.recommendedPersona,
                                      tone: cv.recommendedTone,
                                      dialect: cv.recommendedDialect,
                                    });
                                  }
                                } else {
                                  updateDialogueLine(line.id, {
                                    clonedVoiceId: undefined,
                                    persona: val as Persona,
                                  });
                                }
                              }}
                              className="text-xs font-bold text-white bg-transparent outline-none cursor-pointer"
                            >
                              {clonedVoices.length > 0 && (
                                <optgroup label="أصوات مقتربة من عينة" className="text-black">
                                  {clonedVoices.map(cv => (
                                    <option key={cv.id} value={`cloned:${cv.id}`} className="text-black">
                                      صوت مقترب: {cv.name} ({cv.genderAndAge})
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              <optgroup label="شخصيات محددة" className="text-black">
                                {PERSONAS.filter(p => ['aser', 'sara', 'tarek', 'khadija', 'omar', 'mariam', 'grandpa_mahmoud', 'dr_sameh', 'layla', 'john_us'].includes(p.id)).map(p => (
                                  <option key={p.id} value={p.id} className="text-black">{p.name}</option>
                                ))}
                              </optgroup>
                              <optgroup label="شخصيات درامية وخيالية" className="text-black">
                                {PERSONAS.filter(p => ['criminal_male', 'criminal_female', 'demon', 'robot'].includes(p.id)).map(p => (
                                  <option key={p.id} value={p.id} className="text-black">{p.name}</option>
                                ))}
                              </optgroup>
                              <optgroup label="أصوات عامة" className="text-black">
                                {PERSONAS.filter(p => ['male', 'female', 'boy', 'girl', 'forties_male', 'forties_female', 'elderly'].includes(p.id)).map(p => (
                                  <option key={p.id} value={p.id} className="text-black">{p.name}</option>
                                ))}
                              </optgroup>
                            </select>
                          </div>

                          {/* Custom Searchable Dialect & Region Dropdown for this Dialogue Line */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => {
                                playUISound('dropdown');
                                if (openDialogueDialectLineId === line.id) {
                                  setOpenDialogueDialectLineId(null);
                                  setDialogueDialectSearchQuery('');
                                } else {
                                  setOpenDialogueDialectLineId(line.id);
                                  setDialogueDialectSearchQuery('');
                                }
                              }}
                              className="flex items-center gap-2 bg-slate-950/85 hover:bg-slate-800 px-3 py-1.5 rounded-xl border border-cyan-400/25 shadow-sm transition-all cursor-pointer"
                              title="اختر اللهجة أو ابحث فورياً في جميع اللهجات واللغات"
                            >
                              <currentD.icon className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                              <span className="text-[11px] text-slate-400 font-semibold">
                                {DIALECT_REGIONS.find(r => r.id === lineRegion)?.shortName} ·
                              </span>
                              <span className="text-xs font-bold text-white max-w-[180px] sm:max-w-[230px] truncate">
                                {currentD.name}
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-slate-400 transition-transform flex-shrink-0 ${
                                  openDialogueDialectLineId === line.id ? 'rotate-180' : ''
                                }`}
                              />
                            </button>

                            <AnimatePresence>
                              {openDialogueDialectLineId === line.id && (
                                <motion.div
                                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                  className="absolute z-50 top-full mt-2 right-0 w-[320px] sm:w-[390px] bg-slate-950 border border-indigo-400/30 rounded-2xl shadow-2xl overflow-hidden p-3 max-h-[380px] flex flex-col"
                                >
                                  {/* Instant Search Bar for Dialogue Line */}
                                  <div className="space-y-2 mb-2.5 flex-shrink-0">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[10px] font-bold text-slate-300">
                                        اختيار وبحث اللهجة للسطر #{index + 1}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenDialogueDialectLineId(null);
                                          setDialogueDialectSearchQuery('');
                                        }}
                                        className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                                        title="إغلاق القائمة"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <div className="relative">
                                      <Search className="w-3.5 h-3.5 text-cyan-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                      <input
                                        type="text"
                                        autoFocus
                                        value={dialogueDialectSearchQuery}
                                        onChange={(e) => setDialogueDialectSearchQuery(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Escape') {
                                            setOpenDialogueDialectLineId(null);
                                            setDialogueDialectSearchQuery('');
                                          } else if (e.key === 'Enter') {
                                            const matches = filterDialectsSmart(dialogueDialectSearchQuery, lineRegion);
                                            if (matches.length > 0) {
                                              playUISound('click');
                                              updateDialogueLine(line.id, { dialect: matches[0].id });
                                              setOpenDialogueDialectLineId(null);
                                              setDialogueDialectSearchQuery('');
                                            }
                                          }
                                        }}
                                        placeholder="ابحث في كل اللهجات واللغات (مثال: حواري، سعودي، شامي، فرنسي)..."
                                        className="w-full bg-slate-900 border border-white/15 focus:border-cyan-400 rounded-xl pr-9 pl-7 py-2 text-xs font-bold text-white placeholder:text-slate-400 outline-none transition-all"
                                      />
                                      {dialogueDialectSearchQuery && (
                                        <button
                                          type="button"
                                          onClick={() => setDialogueDialectSearchQuery('')}
                                          className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                                          title="مسح البحث"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>

                                    {/* Quick Category Switcher inside Dialogue Line Popover */}
                                    {!dialogueDialectSearchQuery.trim() && (
                                      <div className="flex flex-wrap gap-1 pt-0.5">
                                        {DIALECT_REGIONS.map(reg => {
                                          const isRegActive = lineRegion === reg.id;
                                          return (
                                            <button
                                              key={reg.id}
                                              type="button"
                                              onClick={() => {
                                                playUISound('click');
                                                updateDialogueLine(line.id, { dialect: reg.defaultDialect });
                                              }}
                                              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                                isRegActive
                                                  ? 'studio-neon-gradient text-white'
                                                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300'
                                              }`}
                                            >
                                              {reg.shortName}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>

                                  {/* Filtered Dialect Results Grouped by Sub-Category */}
                                  <div className="overflow-y-auto space-y-2 pr-0.5">
                                    {(() => {
                                      const isSearchingAll = Boolean(dialogueDialectSearchQuery.trim());
                                      const filteredList = filterDialectsSmart(dialogueDialectSearchQuery, lineRegion);

                                      if (filteredList.length === 0) {
                                        return (
                                          <div className="py-6 text-center space-y-1.5">
                                            <p className="text-xs font-bold text-slate-400">
                                              لا توجد لهجة أو لغة مطابقة لـ "{dialogueDialectSearchQuery}"
                                            </p>
                                            <button
                                              type="button"
                                              onClick={() => setDialogueDialectSearchQuery('')}
                                              className="text-[11px] text-cyan-400 underline font-bold cursor-pointer"
                                            >
                                              عرض لهجات القسم الحالي
                                            </button>
                                          </div>
                                        );
                                      }

                                      const subGroups = Array.from(new Set(filteredList.map(d => d.subCategory)));
                                      return subGroups.map(subCat => {
                                        const items = filteredList.filter(d => d.subCategory === subCat);
                                        const regionObj = DIALECT_REGIONS.find(r => r.id === items[0]?.region);
                                        return (
                                          <div key={subCat} className="space-y-1">
                                            <div className="px-2.5 py-1 text-[10px] font-bold text-cyan-300 bg-cyan-500/10 rounded-lg flex items-center justify-between">
                                              <span>
                                                {isSearchingAll && regionObj ? `${regionObj.shortName} · ${subCat}` : subCat}
                                              </span>
                                              <span className="text-[9px] text-slate-400 font-mono tabular-nums">{items.length}</span>
                                            </div>
                                            {items.map(d => {
                                              const itemRegion = DIALECT_REGIONS.find(r => r.id === d.region);
                                              return (
                                                <button
                                                  key={d.id}
                                                  type="button"
                                                  onClick={() => {
                                                    playUISound('click');
                                                    updateDialogueLine(line.id, { dialect: d.id });
                                                    setOpenDialogueDialectLineId(null);
                                                    setDialogueDialectSearchQuery('');
                                                  }}
                                                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl transition-all text-right cursor-pointer ${
                                                    currentD.id === d.id ? 'studio-neon-gradient text-white' : 'text-slate-200 hover:bg-white/10'
                                                  }`}
                                                >
                                                  <div className="flex items-center gap-2 min-w-0">
                                                    <d.icon className={`w-3.5 h-3.5 flex-shrink-0 ${currentD.id === d.id ? 'text-white' : 'text-cyan-400'}`} />
                                                    <span className="font-medium text-xs truncate">{d.name}</span>
                                                  </div>
                                                  <span className={`text-[10px] flex-shrink-0 ${currentD.id === d.id ? 'text-white/90' : 'text-slate-400'}`}>
                                                    {isSearchingAll && itemRegion ? `${itemRegion.shortName} · ${d.country}` : d.country}
                                                  </span>
                                                </button>
                                              );
                                            })}
                                          </div>
                                        );
                                      });
                                    })()}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Tone Selector */}
                          <div className="flex items-center gap-2 bg-slate-950/85 px-3 py-1.5 rounded-xl border border-white/10 shadow-sm">
                            <Wind className="w-3.5 h-3.5 text-cyan-400" />
                            <select
                              value={line.tone}
                              onChange={(e) => updateDialogueLine(line.id, { tone: e.target.value as Tone })}
                              className="text-xs font-medium text-white bg-transparent outline-none cursor-pointer"
                            >
                              {TONES.map(t => (
                                <option key={t.id} value={t.id} className="text-black">{t.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Line Actions (Mic Dictation + Preview + Delete) */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleMicrophoneDictation(line.id)}
                            disabled={isTranscribingMic}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                              isRecordingMic && activeMicTarget === line.id
                                ? 'bg-red-600 text-white border-red-600 animate-pulse'
                                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/30'
                            }`}
                            title="إملاء صوتي بالميكروفون لهذا السطر"
                          >
                            {isTranscribingMic && activeMicTarget === line.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isRecordingMic && activeMicTarget === line.id ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Mic className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">
                              {isRecordingMic && activeMicTarget === line.id ? 'إيقاف' : 'إملاء'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => previewDialogueLine(line)}
                            disabled={line.isGenerating || isGeneratingDialogue || !line.text.trim()}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-400/30 rounded-xl text-xs font-bold transition-all disabled:opacity-40 cursor-pointer"
                            title="تجربة هذا السطر منفرداً (يتم نطق ما بعد النقطتين فقط)"
                          >
                            {line.isGenerating ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current" />
                            )}
                            <span>تجربة السطر</span>
                          </button>

                          {dialogueLines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDialogueLine(line.id)}
                              className="p-1.5 text-slate-400 hover:text-red-400 transition-colors rounded-lg cursor-pointer"
                              title="حذف هذا السطر"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span>الجملة المنطوقة فقط (بعد النقطتين :):</span>
                          {line.startTimeSec !== undefined && (
                            <span className="font-mono tabular-nums text-cyan-300 font-bold">
                              بداية النطق عند الثانية: {line.startTimeSec} ث
                            </span>
                          )}
                        </div>
                        <textarea
                          value={line.text}
                          onChange={(e) => {
                            const rawVal = e.target.value;
                            const splitCheck = splitDialogueColonLine(rawVal);
                            if (splitCheck.hasColonPrefix && (splitCheck.speakerName || splitCheck.timestampLabel)) {
                              updateDialogueLine(line.id, {
                                text: splitCheck.spokenBody,
                                speakerName: splitCheck.speakerName || line.speakerName,
                                timestampLabel: splitCheck.timestampLabel || line.timestampLabel,
                                startTimeSec: splitCheck.startTimeSec ?? line.startTimeSec,
                              });
                            } else {
                              updateDialogueLine(line.id, { text: rawVal });
                            }
                          }}
                          placeholder={`اكتب الجملة المنطوقة لـ (${line.speakerName || currentP.name}) هنا (إذا كتبت "الاسم والتوقيت: الجملة" سيتم فصل الاسم والتوقيت تلقائياً وعدم نطقهما)...`}
                          className="w-full bg-transparent text-lg font-medium text-white leading-relaxed outline-none resize-none placeholder:text-slate-500"
                          rows={2}
                        />
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Add New Line Button */}
              <div className="flex justify-center">
                <button
                  onClick={addDialogueLine}
                  className="flex items-center gap-2 px-6 py-3 bg-slate-900/90 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold transition-all border border-white/15 hover:border-cyan-400/40 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-cyan-400" />
                  <span>إضافة سطر حوار جديد للمشهد</span>
                </button>
              </div>

              {/* Status Message */}
              {dialogueProgressText && (
                <div className="p-4 bg-cyan-500/15 border border-cyan-400/30 rounded-2xl flex items-center gap-3 text-xs font-bold text-cyan-300 animate-pulse">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{dialogueProgressText}</span>
                </div>
              )}

              {/* Timing Synchronization Mode Bar (Timeline Timestamp Sync vs Sequential Merge) */}
              <div className="bg-slate-900/80 border border-white/10 rounded-3xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Gauge className="w-4 h-4 text-cyan-400" />
                    <span>نظام التعامل مع توقيتات الجمل عند دمج الصوت النهائي للمشهد:</span>
                  </span>
                  <p className="text-[11px] text-slate-300">
                    {dialogueTimingMode === 'timeline_sync'
                      ? 'المزامنة الزمنية للتوقيت: يبدأ كل سطر في التوقيت المكتوب قبل النقطتين عبر ضبط فواصل الصمت تلقائياً.'
                      : 'الدمج المتتالي السلس: يتم دمج الجمل متتالية بفاصل زمني ثابت مع إبقاء التوقيت كمرجع مرئي.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-2xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        playUISound('click');
                        setDialogueTimingMode('timeline_sync');
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        dialogueTimingMode === 'timeline_sync'
                          ? 'studio-neon-gradient text-white shadow-sm'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      مزامنة زمنية مع التوقيت المكتوب
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playUISound('click');
                        setDialogueTimingMode('sequential');
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        dialogueTimingMode === 'sequential'
                          ? 'studio-neon-gradient text-white shadow-sm'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      دمج متتالي سلس
                    </button>
                  </div>

                  {dialogueTimingMode === 'sequential' && (
                    <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-2xl border border-white/10">
                      <span className="text-[11px] font-bold text-slate-300">الفاصل:</span>
                      <input
                        type="range"
                        min="0.15"
                        max="1.2"
                        step="0.05"
                        dir="ltr"
                        value={sequentialPauseSec}
                        onChange={(e) => setSequentialPauseSec(parseFloat(e.target.value))}
                        className="w-20 accent-cyan-400 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-cyan-300 font-mono tabular-nums">
                        {sequentialPauseSec.toFixed(2)} ث
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Full Dialogue Generation Button */}
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <button
                  onClick={generateFullDialogue}
                  disabled={isGeneratingDialogue}
                  className="flex-grow md:flex-grow-0 min-w-[300px] h-16 studio-neon-gradient text-white rounded-3xl font-bold text-base flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-indigo-500/25 cursor-pointer"
                >
                  {isGeneratingDialogue ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>جاري تسجيل ودمج الحوار كاملاً...</span>
                    </>
                  ) : (
                    <>
                      <Film className="w-5 h-5" />
                      <span>
                        {dialogueTimingMode === 'timeline_sync'
                          ? 'توليد السيناريو كاملاً (مزامنة مع التوقيت + نطق ما بعد النقطتين فقط)'
                          : 'توليد السيناريو كاملاً (دمج متتالي + نطق ما بعد النقطتين فقط)'}
                      </span>
                    </>
                  )}
                </button>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => handleSave('مشهد درامي متكامل')}
                    disabled={!activeAudioBase64}
                    className="h-14 px-6 rounded-3xl bg-slate-900 hover:bg-slate-800 text-white border border-white/15 transition-all flex items-center gap-2 text-sm font-bold disabled:opacity-30 cursor-pointer"
                  >
                    <Save className="w-5 h-5 text-cyan-400" />
                    <span>حفظ المشهد في المكتبة</span>
                  </button>

                  {/* Export Sample Rate Selector + Download Scene */}
                  <div className="flex items-center gap-1.5 bg-slate-900/90 p-1.5 rounded-3xl border border-white/10">
                    <div
                      className="flex items-center bg-slate-950 rounded-2xl p-1 border border-white/10"
                      title="اختر دقة التصدير الصوتي للمشهد قبل التحميل"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          playUISound('click');
                          setExportSampleRate(24000);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                          exportSampleRate === 24000
                            ? 'studio-neon-gradient text-white shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        24 كيلوهرتز
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playUISound('click');
                          setExportSampleRate(48000);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                          exportSampleRate === 48000
                            ? 'studio-neon-gradient text-white shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        48 كيلوهرتز
                      </button>
                    </div>

                    <button
                      onClick={() => activeAudioBase64 && handleDownload(activeAudioBase64, 'مشهد-حواري-مصري')}
                      disabled={!activeAudioBase64}
                      className="h-11 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white transition-all flex items-center justify-center gap-1.5 text-xs font-bold disabled:opacity-30 cursor-pointer"
                      title={`تحميل المشهد بدقة ${exportSampleRate === 48000 ? '48 كيلوهرتز' : '24 كيلوهرتز'}`}
                    >
                      <Download className="w-4 h-4" />
                      <span>تحميل المشهد</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 3: CURATED SCENES & SCRIPTS LIBRARY */}
          {activeTab === 'scenes' && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="studio-glass rounded-[40px] shadow-2xl border border-indigo-400/20 p-8 space-y-6"
            >
              <div className="pb-4 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-cyan-500/15 text-cyan-400 rounded-xl border border-cyan-400/30">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-white">مكتبة النماذج والسيناريوهات الجاهزة للتجربة</h2>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  اختر أي نموذج أو مشهد جاهز، وسيتم تحميله فوراً في الاستوديو لتجربته بضغطة زر واحدة
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {SAMPLE_SCENES.map((scene) => (
                  <div
                    key={scene.id}
                    className="studio-glass-card rounded-3xl p-6 flex flex-col justify-between gap-5 transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 px-2.5 py-1 rounded-full">
                          {scene.genre}
                        </span>
                        <span className="text-xs text-slate-400 font-medium">
                          {scene.type === 'dialogue' ? 'سيناريو حواري متعدد' : 'تسجيل فردي'}
                        </span>
                      </div>

                      <h3 className="font-bold text-base text-white">{scene.title}</h3>
                      <p className="text-xs text-slate-300 leading-relaxed">{scene.description}</p>
                    </div>

                    <button
                      onClick={() => loadSampleScene(scene)}
                      className="w-full py-3 studio-neon-gradient text-white rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>تحميل هذا المشهد وتجربته الآن</span>
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* 3 SPECIALIZED STUDIOS BELOW MAIN SCREEN: AUDIOBOOK STUDIO, PODCAST STUDIO, TRANSCRIPT STUDIO */}
          <StudioVOHubs
            defaultDialect={selectedDialect}
            recordings={recordings}
            onGenerateSingleSegmentTTS={handleGenerateHubSegmentTTS}
            onLoadAudioToMainPlayer={(audioB64, title) => loadAudioToPlayer(audioB64, title, true)}
            onDownloadAudioFile={(audioB64, fileName, format = 'wav') =>
              handleDownload(audioB64, fileName, undefined, format === 'mp3' ? 'mp3' : 'wav')
            }
            onOpenFullDialogueStudio={() => {
              playUISound('click');
              setActiveTab('dialogue');
            }}
          />

          {/* DOCKED ADVANCED AUDIO PLAYER */}
          <AnimatePresence>
            {activeAudioBase64 && (
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 30 }}
                className="fixed bottom-6 left-4 right-4 md:left-auto md:right-auto md:max-w-3xl md:w-full md:translate-x-1/2 md:right-1/2 z-40 bg-slate-950/95 text-white rounded-[32px] p-5 shadow-2xl shadow-black/60 border border-indigo-400/30 backdrop-blur-2xl"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        onClick={togglePlayPause}
                        className="w-12 h-12 rounded-2xl studio-neon-gradient text-white flex items-center justify-center flex-shrink-0 transition-transform active:scale-95 shadow-md shadow-indigo-500/30 cursor-pointer"
                      >
                        {isPlaying ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white" />}
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold truncate text-white">{activeAudioTitle || 'التسجيل الحالي'}</h4>
                          {isPlaying && (
                            <div className="flex items-center gap-0.5">
                              <motion.div animate={{ height: [4, 14, 4] }} transition={{ repeat: Infinity, duration: 0.5 }} className="w-0.5 bg-cyan-400 rounded-full" />
                              <motion.div animate={{ height: [8, 18, 8] }} transition={{ repeat: Infinity, duration: 0.5, delay: 0.1 }} className="w-0.5 bg-indigo-400 rounded-full" />
                              <motion.div animate={{ height: [6, 12, 6] }} transition={{ repeat: Infinity, duration: 0.5, delay: 0.2 }} className="w-0.5 bg-purple-400 rounded-full" />
                            </div>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-300 font-mono">
                          {formatTime(currentTime)} / {formatTime(duration)} • السرعة {performanceSliders.speedLevel.toFixed(2)} • الدقة {exportSampleRate === 48000 ? '48 كيلوهرتز' : '24 كيلوهرتز'}
                        </p>
                        {activeGenerationMeta && (
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                            المحرك: {getArabicEngineLabel(activeGenerationMeta.engine)} • النموذج: {getArabicModelLabel(activeGenerationMeta.model)} • الخامة: {getArabicVoiceTimbreLabel(activeGenerationMeta.voiceName)}
                            {activeGenerationMeta.warnings && activeGenerationMeta.warnings.length > 0 && (
                              <span className="text-amber-300 mr-2">⚠️ {activeGenerationMeta.warnings.join(' | ')}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <button
                        onClick={() => {
                          playUISound('click');
                          setShowEqualizer(prev => !prev);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all border cursor-pointer ${
                          showEqualizer || eqBass !== 0 || eqMid !== 0 || eqTreble !== 0 || acousticEffect !== 'none'
                            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:text-white'
                        }`}
                        title="فتح أو إغلاق ميزان الصوت وفلاتر الاستوديو"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">ميزان الصوت والفلاتر</span>
                        <span className="sm:hidden">الميزان</span>
                        {(eqBass !== 0 || eqMid !== 0 || eqTreble !== 0 || acousticEffect !== 'none') && (
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                        )}
                      </button>

                      <button
                        onClick={toggleMute}
                        className="p-2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                        title={isMuted ? 'إلغاء الكتم' : 'كتم الصوت'}
                      >
                        {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                      </button>

                      <button
                        onClick={() => handleSave()}
                        className="p-2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                        title="حفظ في المكتبة"
                      >
                        <Save className="w-5 h-5" />
                      </button>

                      {/* Docked Player Sample Rate Switch + Audio Download */}
                      <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-white/10">
                        <button
                          type="button"
                          onClick={() => {
                            playUISound('click');
                            setExportSampleRate(24000);
                          }}
                          className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                            exportSampleRate === 24000
                              ? 'studio-neon-gradient text-white'
                              : 'text-slate-300 hover:text-white'
                          }`}
                          title="دقة تصدير 24 كيلوهرتز (قياسية للويب والبودكاست)"
                        >
                          24 ك.هـ
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playUISound('click');
                            setExportSampleRate(48000);
                          }}
                          className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                            exportSampleRate === 48000
                              ? 'studio-neon-gradient text-white'
                              : 'text-slate-300 hover:text-white'
                          }`}
                          title="دقة تصدير 48 كيلوهرتز (للبث والمونتاج والمنصات الاحترافية)"
                        >
                          48 ك.هـ
                        </button>
                        <button
                          onClick={() => handleDownload(activeAudioBase64, activeAudioTitle || 'تسجيل-صوتي', undefined, 'wav')}
                          className="px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                          title={`تحميل بجودة قياسية (${exportSampleRate === 48000 ? '48 كيلوهرتز' : '24 كيلوهرتز'})`}
                        >
                          <Download className="w-3 h-3" />
                          <span>قياسي</span>
                        </button>
                        <button
                          onClick={() => handleDownload(activeAudioBase64, activeAudioTitle || 'تسجيل-صوتي', undefined, 'mp3')}
                          className="px-2 py-0.5 rounded-lg bg-indigo-500/25 text-indigo-200 hover:bg-indigo-500/40 text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                          title="تحميل بصيغة مضغوطة"
                        >
                          <Download className="w-3 h-3" />
                          <span>مضغوط</span>
                        </button>
                      </div>

                      <button
                        onClick={() => handleShare(activeAudioBase64, activeAudioTitle || 'صوت-مصر')}
                        className="p-2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                        title="مشاركة"
                      >
                        <Share2 className="w-5 h-5" />
                      </button>

                      <button
                        onClick={() => {
                          playUISound('click');
                          if (audioRef.current) {
                            audioRef.current.pause();
                          }
                          setActiveAudioBase64(null);
                        }}
                        className="p-2 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                        title="إغلاق المشغل الصوتي"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Scrubber Range */}
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={duration || 100}
                      step={0.1}
                      dir="ltr"
                      value={currentTime}
                      onChange={(e) => handleSeek(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                    />
                  </div>

                  {/* 3-Band Studio Equalizer & Acoustic Filters */}
                  <AnimatePresence>
                    {showEqualizer && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden pt-2 border-t border-white/10"
                      >
                        <div className="bg-slate-900/90 rounded-2xl p-3.5 space-y-3.5 border border-white/10 relative">
                          {/* Equalizer Header, Studio Presets & Prominent Close Button */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                              <Activity className="w-3.5 h-3.5 text-cyan-400" />
                              <span>ميزان الترددات وفلاتر الاستوديو (تُحفظ تلقائياً عند التحميل)</span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => applyEqualizerPreset(0, 0, 0)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                  eqBass === 0 && eqMid === 0 && eqTreble === 0
                                    ? 'studio-neon-gradient text-white'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                                }`}
                              >
                                طبيعي متوازن
                              </button>
                              <button
                                type="button"
                                onClick={() => applyEqualizerPreset(4, 1, 2)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                  eqBass === 4 && eqMid === 1 && eqTreble === 2
                                    ? 'studio-neon-gradient text-white'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                                }`}
                              >
                                بودكاست دافئ
                              </button>
                              <button
                                type="button"
                                onClick={() => applyEqualizerPreset(2, 3, 5)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                  eqBass === 2 && eqMid === 3 && eqTreble === 5
                                    ? 'studio-neon-gradient text-white'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                                }`}
                              >
                                إذاعي نقي
                              </button>
                              <button
                                type="button"
                                onClick={() => applyEqualizerPreset(6, -1, 3)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                  eqBass === 6 && eqMid === -1 && eqTreble === 3
                                    ? 'studio-neon-gradient text-white'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                                }`}
                              >
                                سينمائي عميق
                              </button>
                              {(eqBass !== 0 || eqMid !== 0 || eqTreble !== 0 || acousticEffect !== 'none') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    applyEqualizerPreset(0, 0, 0);
                                    setAcousticEffect('none');
                                  }}
                                  className="px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 flex items-center gap-1 cursor-pointer"
                                  title="إعادة ضبط الترددات والفلاتر"
                                >
                                  <RotateCcw className="w-2.5 h-2.5" />
                                  <span>تصفير الكل</span>
                                </button>
                              )}

                              {/* Explicit Equalizer Close Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  playUISound('click');
                                  setShowEqualizer(false);
                                }}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-red-500/25 hover:bg-red-500 text-red-200 hover:text-white border border-red-500/30 flex items-center gap-1 transition-all cursor-pointer"
                                title="إغلاق لوحة الإيكولايزر"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>إغلاق</span>
                              </button>
                            </div>
                          </div>

                          {/* Studio Acoustic Filters */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                            {ACOUSTIC_EFFECTS.map(fx => {
                              const active = acousticEffect === fx.id;
                              return (
                                <button
                                  key={fx.id}
                                  type="button"
                                  onClick={() => {
                                    playUISound('click');
                                    setAcousticEffect(fx.id);
                                  }}
                                  className={`flex items-center gap-2 p-2 rounded-xl border text-right transition-all cursor-pointer ${
                                    active
                                      ? 'studio-neon-gradient text-white border-cyan-400/50 shadow-sm'
                                      : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
                                  }`}
                                >
                                  <fx.icon className="w-4 h-4 flex-shrink-0" />
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-bold truncate">{fx.name}</div>
                                    <div className={`text-[9px] truncate ${active ? 'text-white/85' : 'text-slate-400'}`}>{fx.desc}</div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* 3 Sliders: Bass, Mid, Treble */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                            {/* BASS SLIDER */}
                            <div className="bg-white/5 rounded-xl p-2.5 border border-white/5 flex flex-col gap-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-slate-200">الترددات العميقة</span>
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/40 text-cyan-300 font-bold">
                                  {eqBass > 0 ? `+${eqBass}` : eqBass} ديسيبل
                                </span>
                              </div>
                              <input
                                type="range"
                                min={-12}
                                max={12}
                                step={0.5}
                                dir="ltr"
                                value={eqBass}
                                onChange={(e) => setEqBass(parseFloat(e.target.value))}
                                className="w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                              />
                              <div className="flex justify-between text-[9px] text-slate-400">
                                <span>عمق وتضخيم (200 هرتز)</span>
                                <span dir="ltr">-12 / +12</span>
                              </div>
                            </div>

                            {/* MID SLIDER */}
                            <div className="bg-white/5 rounded-xl p-2.5 border border-white/5 flex flex-col gap-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-slate-200">الترددات المتوسطة</span>
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/40 text-emerald-400 font-bold">
                                  {eqMid > 0 ? `+${eqMid}` : eqMid} ديسيبل
                                </span>
                              </div>
                              <input
                                type="range"
                                min={-12}
                                max={12}
                                step={0.5}
                                dir="ltr"
                                value={eqMid}
                                onChange={(e) => setEqMid(parseFloat(e.target.value))}
                                className="w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                              />
                              <div className="flex justify-between text-[9px] text-slate-400">
                                <span>دفء وحضور الصوت (1 كيلوهرتز)</span>
                                <span dir="ltr">-12 / +12</span>
                              </div>
                            </div>

                            {/* TREBLE SLIDER */}
                            <div className="bg-white/5 rounded-xl p-2.5 border border-white/5 flex flex-col gap-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-slate-200">الترددات العالية</span>
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/40 text-amber-400 font-bold">
                                  {eqTreble > 0 ? `+${eqTreble}` : eqTreble} ديسيبل
                                </span>
                              </div>
                              <input
                                type="range"
                                min={-12}
                                max={12}
                                step={0.5}
                                dir="ltr"
                                value={eqTreble}
                                onChange={(e) => setEqTreble(parseFloat(e.target.value))}
                                className="w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-amber-400"
                              />
                              <div className="flex justify-between text-[9px] text-slate-400">
                                <span>نقاء ولمعان الحروف (3.5 كيلوهرتز)</span>
                                <span dir="ltr">-12 / +12</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* List of Saved Clips (Browser-Persisted History) */}
          <div className="space-y-6 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <History className="w-5 h-5 text-cyan-400" />
                <h2 className="font-bold text-lg text-white">سجل التوليدات السابقة والتسجيلات المحفوظة في المتصفح</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex items-center bg-slate-900/90 border border-indigo-400/20 rounded-xl p-1 gap-1 shadow-xs"
                  title="اختر دقة التصدير الصوتي قبل التحميل (24 كيلوهرتز أو 48 كيلوهرتز)"
                >
                  <span className="text-[10px] font-bold text-slate-300 px-1.5">دقة التحميل:</span>
                  <button
                    type="button"
                    onClick={() => {
                      playUISound('click');
                      setExportSampleRate(24000);
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                      exportSampleRate === 24000
                        ? 'studio-neon-gradient text-white shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    24 كيلوهرتز
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playUISound('click');
                      setExportSampleRate(48000);
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                      exportSampleRate === 48000
                        ? 'studio-neon-gradient text-white shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    48 كيلوهرتز
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleExportStudioBackup}
                  className="text-xs font-bold bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-indigo-400/25 px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  title="تصدير نسخة احتياطية كاملة للتسجيلات وعينات الأصوات بدون أي مفاتيح سرية"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  <span>تصدير نسخة احتياطية</span>
                </button>
                <input
                  type="file"
                  id="studio-backup-import"
                  accept=".json,application/json"
                  onChange={handleImportStudioBackup}
                  className="hidden"
                />
                <label
                  htmlFor="studio-backup-import"
                  className="text-xs font-bold bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-indigo-400/25 px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  title="استيراد ملف نسخة احتياطية لاستعادة التسجيلات والأصوات المقتربة"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  <span>استيراد نسخة احتياطية</span>
                </label>
                <div className="text-[10px] font-bold tracking-widest text-cyan-300 bg-indigo-500/20 border border-indigo-400/25 px-3 py-1.5 rounded-full">
                  {recordings.length} كليب محفوظ
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <AnimatePresence mode="popLayout">
                {recordings.map((rec) => (
                  <motion.div
                    layout
                    key={rec.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="studio-glass-card rounded-[28px] p-6 flex flex-col gap-6 group transition-all"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-grow min-w-0">
                        {editingId === rec.id ? (
                          <div className="flex gap-2">
                            <input 
                              autoFocus
                              value={newName}
                              onChange={(e) => setNewName(e.target.value)}
                              className="bg-slate-900 border border-cyan-400/40 text-white rounded-xl px-4 py-2 text-sm w-full outline-none"
                              onKeyDown={(e) => e.key === 'Enter' && confirmRename()}
                            />
                            <button onClick={confirmRename} className="text-emerald-400 p-2 cursor-pointer"><Check className="w-5 h-5" /></button>
                            <button onClick={() => { playUISound('click'); setEditingId(null); }} className="text-red-400 p-2 cursor-pointer"><X className="w-5 h-5" /></button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-sm text-white truncate">{rec.name}</h4>
                            <button onClick={() => startEditing(rec)} className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-cyan-300 p-1 cursor-pointer">
                              <Edit2 className="w-3 h-3" />
                            </button>
                            {rec.isDialogue && (
                              <span className="text-[9px] bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 font-bold px-2 py-0.5 rounded-full">حوار مدمج</span>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-slate-300 mt-2 line-clamp-2 leading-relaxed">{rec.text}</p>
                        {rec.notes && (
                          <div className="mt-2 flex items-center gap-2">
                            <Settings2 className="w-3 h-3 text-cyan-400/60" />
                            <p className="text-[10px] text-slate-400 italic truncate">{rec.notes}</p>
                          </div>
                        )}
                        {rec.generationMeta && (
                          <div className="mt-2 pt-2 border-t border-white/10 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300">
                              <span className="bg-slate-900/90 border border-white/10 px-2 py-0.5 rounded-md">
                                المحرك: {getArabicEngineLabel(rec.generationMeta.engine)}
                              </span>
                              <span className="bg-slate-900/90 border border-white/10 px-2 py-0.5 rounded-md">
                                النموذج: {getArabicModelLabel(rec.generationMeta.model)}
                              </span>
                              <span className="bg-slate-900/90 border border-white/10 px-2 py-0.5 rounded-md">
                                الخامة: {getArabicVoiceTimbreLabel(rec.generationMeta.voiceName)}
                              </span>
                            </div>
                            {rec.generationMeta.warnings && rec.generationMeta.warnings.length > 0 && (
                              <div className="text-[10px] text-amber-200 bg-amber-500/15 border border-amber-400/30 px-2 py-1 rounded-lg">
                                ⚠️ {rec.generationMeta.warnings.join(' — ')}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <button 
                        onClick={() => {
                          playUISound('click');
                          loadAudioToPlayer(rec.audioBase64, rec.name, true, rec.generationMeta || null);
                        }}
                        className="w-12 h-12 rounded-2xl studio-neon-gradient text-white flex items-center justify-center hover:scale-105 active:scale-95 transition-all flex-shrink-0 cursor-pointer"
                      >
                        <Play className="w-5 h-5 fill-white" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-5 border-t border-white/10">
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => handleDownload(rec.audioBase64, rec.name, undefined, 'wav')}
                          className="text-cyan-300 hover:text-white transition-colors flex items-center gap-1 text-[11px] font-bold bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 px-2.5 py-1 rounded-lg cursor-pointer"
                          title={`تحميل بجودة قياسية (${exportSampleRate === 48000 ? '48 كيلوهرتز' : '24 كيلوهرتز'})`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>قياسي {exportSampleRate === 48000 ? '48 ك.هـ' : '24 ك.هـ'}</span>
                        </button>
                        <button
                          onClick={() => handleDownload(rec.audioBase64, rec.name, undefined, 'mp3')}
                          className="text-indigo-200 hover:text-white transition-colors flex items-center gap-1 text-[11px] font-bold bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/30 px-2.5 py-1 rounded-lg cursor-pointer"
                          title="تحميل بصيغة مضغوطة"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>مضغوط</span>
                        </button>
                        <button onClick={() => handleShare(rec.audioBase64, rec.name)} className="text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer" title="مشاركة"><Share2 className="w-4 h-4" /></button>
                        <button onClick={() => handleDelete(rec.id)} className="text-slate-400 hover:text-red-400 transition-colors cursor-pointer" title="حذف"><Trash2 className="w-4 h-4" /></button>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
                        {PERSONAS.find(p => p.id === rec.persona)?.name} • {DIALECTS.find(d => d.id === rec.dialect)?.name} • {TONES.find(t => t.id === rec.tone)?.name}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              
              {recordings.length === 0 && (
                <div className="col-span-full py-16 flex flex-col items-center justify-center text-slate-300 studio-glass rounded-[40px] border-2 border-dashed border-indigo-400/20">
                  <FileAudio className="w-16 h-16 mb-4 text-cyan-400/30" />
                  <p className="text-sm font-bold tracking-wide text-white">لا توجد توليدات محفوظة في السجل بعد</p>
                  <p className="text-xs text-slate-400 mt-1">اضغط على زر «حفظ في السجل» بعد توليد أي صوت لحفظه في المتصفح</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Word Limit Info Modal */}
      <AnimatePresence>
        {showWordLimitModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="studio-glass-card rounded-3xl p-6 md:p-8 max-w-md w-full space-y-6 shadow-2xl border border-indigo-400/30 text-right text-white"
            >
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-cyan-500/15 text-cyan-400 rounded-2xl border border-cyan-400/30">
                    <Type className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">سعة النص والكلمات المسموح بها</h3>
                    <p className="text-xs text-slate-300">تفاصيل الحد الأقصى للتوليد الصوتي في Studio VO</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowWordLimitModal(false)}
                  className="p-2 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="bg-slate-900/90 p-4 rounded-2xl space-y-2 border border-white/10">
                  <div className="flex justify-between items-center text-sm font-bold text-white">
                    <span>الحد المسموح به في المرة الواحدة:</span>
                    <span className="text-cyan-300 text-base font-extrabold">1,000 كلمة</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    يُسمح بكتابة حتى <b>1000 كلمة</b> في التوليد الواحد مع تقسيم ذكي تلقائي للنصوص الطويلة لضمان عدم انقطاع الصوت.
                  </p>
                </div>

                <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
                  <h4 className="font-bold text-white flex items-center gap-1.5">
                    💡 الإمكانات المتوفرة في Studio VO:
                  </h4>
                  <ul className="list-disc list-inside space-y-1.5 pr-1 text-slate-300">
                    <li><b>24 معلقاً مصرياً + معلقو اللهجات العربية:</b> لكل معلق هوية صوتية ثابتة وعينة سريعة.</li>
                    <li><b>6 سلايدرات أداء ديناميكية:</b> دفء، انفعال، سرعة، عمق، طبقة، وأداء درامي.</li>
                    <li><b>3 استوديوهات متخصصة:</b> Audiobook Studio، Podcast Studio، وTranscript Studio مع تصدير النصوص والترجمات.</li>
                    <li><b>بصمتي الصوتية:</b> تقريب النبرة وخامة الصوت من عينة مع معايرة ومقارنة فورية.</li>
                  </ul>
                </div>
              </div>

              <button
                onClick={() => setShowWordLimitModal(false)}
                className="w-full py-3.5 studio-neon-gradient text-white font-bold rounded-2xl text-sm transition-all shadow-md cursor-pointer"
              >
                فهمت ذلك، إغلاق
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* APK & Mobile Installation Modal */}
      <InstallAppModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        playUISound={playUISound}
      />

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Mobile Native Android Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B1228]/95 backdrop-blur-xl border-t border-indigo-400/20 px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_20px_rgba(0,0,0,0.4)]">
        <button
          onClick={() => { playUISound('click'); setActiveTab('single'); }}
          className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[10px] font-bold transition ${
            activeTab === 'single' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Mic2 className="w-4 h-4" />
          <span>Studio VO</span>
        </button>

        <button
          onClick={() => { playUISound('click'); setActiveTab('dialogue'); }}
          className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[10px] font-bold transition ${
            activeTab === 'dialogue' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>حوار سيناريو</span>
        </button>

        <button
          onClick={() => { playUISound('click'); setActiveTab('scenes'); }}
          className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[10px] font-bold transition ${
            activeTab === 'scenes' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>نماذج جاهزة</span>
        </button>

        <button
          onClick={() => { playUISound('click'); setShowInstallModal(true); }}
          className="flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl text-[10px] font-bold text-emerald-400"
        >
          <Smartphone className="w-4 h-4" />
          <span>تثبيت التطبيق</span>
        </button>
      </nav>

      {/* Footer */}
      <footer className="relative z-10 max-w-5xl mx-auto px-6 py-12 border-t border-indigo-400/15 text-slate-400">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8">
          <p className="text-xs font-bold tracking-widest text-slate-300">
            Studio VO • توليد صوتي فائق الواقعية بأعرق اللهجات العربية
          </p>
          <div className="flex flex-wrap items-center gap-6 text-[10px] tracking-wider font-black text-cyan-300/70">
            <span>تصدير 24 و 48 كيلوهرتز</span>
            <span>Audiobook Studio • Podcast Studio • Transcript Studio</span>
            <span>محرك صوتي عصبي فائق الواقعية</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
