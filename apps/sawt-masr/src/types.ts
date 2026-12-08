export type Persona = 'boy' | 'girl' | 'young_man' | 'young_woman' | 'elderly' | 'male' | 'female' | 'criminal_male' | 'forties_male' | 'criminal_female' | 'forties_female' | 'demon' | 'robot' | 'aser' | 'sara' | 'tarek' | 'khadija' | 'omar' | 'mariam' | 'grandpa_mahmoud' | 'dr_sameh' | 'layla' | 'john_us';

export type Tone =
  | 'calm'
  | 'angry'
  | 'scary'
  | 'happy'
  | 'sad'
  | 'excited'
  | 'fearful'
  | 'disappointed'
  | 'proud'
  | 'evil'
  | 'kind'
  | 'painful'
  | 'hurt'
  | 'sarcastic'
  | 'agonizing'
  | 'whispering'
  | 'crying'
  | 'shocked'
  | 'arrogant'
  | 'pleading'
  | 'exhausted'
  | 'nostalgic'
  | 'suspicious'
  | 'threatening'
  | 'hysterical'
  | 'romantic'
  | 'regretful'
  | 'commanding'
  | 'gloating';

export type DialectRegion =
  | 'egypt'
  | 'fusha'
  | 'modern_arabic'
  | 'gulf'
  | 'levant'
  | 'maghreb'
  | 'global_languages';

export type Dialect =
  // 1. اللهجة المصرية (منفصلة تماماً)
  | 'cairo'
  | 'shaabi_hawari'
  | 'baltageya_street'
  | 'saidi'
  | 'canal'
  | 'fallahi'
  | 'alexandrian'
  // 2. اللغة العربية الفصحى (منفصلة تماماً)
  | 'fusha'
  | 'fusha_news'
  // 3. لهجات عربية حديثة (أنماط الأداء العربي المعاصر)
  | 'white_arabic_podcast'
  | 'youth_social_trend'
  | 'commercial_promo_arabic'
  // 4. لهجات الخليج والعراق واليمن (قائمة مستقلة بالدول)
  | 'saudi_najdi'
  | 'saudi_hijazi'
  | 'saudi_sharqawi'
  | 'saudi_janoubi'
  | 'emirati'
  | 'kuwaiti'
  | 'qatari'
  | 'bahraini'
  | 'omani'
  | 'iraqi'
  | 'yemeni'
  // 5. لهجات بلاد الشام (قائمة مستقلة بالدول)
  | 'syrian_damascus'
  | 'syrian_aleppo'
  | 'lebanese'
  | 'jordanian'
  | 'palestinian'
  // 6. لهجات شمال أفريقيا والسودان (قائمة مستقلة بالدول)
  | 'moroccan'
  | 'algerian'
  | 'tunisian'
  | 'libyan'
  | 'sudanese'
  // 7. لغات عالمية (قائمة مستقلة للغات واللكنات العالمية)
  | 'american_english'
  | 'british_english'
  | 'french_lang'
  | 'spanish_lang'
  | 'german_lang'
  | 'italian_lang'
  | 'turkish_lang'
  | 'russian_lang'
  | 'hindi_lang'
  | 'japanese_lang';

export type SpeedLimit = 0.5 | 0.75 | 1 | 1.25 | 1.5;
export type AcousticEffect = 'none' | 'hall_reverb' | 'phone_call' | 'vintage_radio';
export type AudioReferenceMixMode = 'background' | 'intro' | 'outro';
export type ExportSampleRate = 24000 | 48000;

export interface TTSGenerationMeta {
  engine: string;
  model: string;
  voiceName: string;
  cached?: boolean;
  deduplicated?: boolean;
  requestId?: string;
  warnings?: string[];
  spokenPreview?: string;
  styleUsed?: string;
  timestamp?: number;
}

export interface AudioReferenceAnalysis {
  voiceCloneName?: string;
  genderAndAge?: string;
  baseVoice?: 'Charon' | 'Fenrir' | 'Kore' | 'Aoede' | 'Puck';
  voiceDesignDirective?: string;
  targetPitchHz?: number;
  pitchDetuneCents?: number;
  formantShiftCents?: number;
  spectralBandsDb?: number[];
  spectralMatchRatio?: number;
  summary: string;
  recommendedPersona: Persona;
  recommendedTone: Tone;
  recommendedDialect: Dialect;
  recommendedSpeed: SpeedLimit;
  styleDirective: string;
  eqPreset?: {
    bass: number;
    mid: number;
    treble: number;
    acousticEffect: AcousticEffect;
  };
  spokenSample?: string;
  analysisSource?: 'server_and_local' | 'local_only';
  analysisWarning?: string;
}

export interface ClonedVoiceProfile {
  id: string;
  name: string;
  genderAndAge: string;
  baseVoice: 'Charon' | 'Fenrir' | 'Kore' | 'Aoede' | 'Puck';
  voiceDesignDirective: string;
  styleDirective: string;
  targetPitchHz: number;
  autoLockPitch: boolean;
  pitchDetuneCents: number;
  formantShiftCents: number;
  spectralBandsDb: number[];
  spectralMatchRatio: number;
  referenceSampleBase64?: string;
  recommendedPersona: Persona;
  recommendedTone: Tone;
  recommendedDialect: Dialect;
  recommendedSpeed: SpeedLimit;
  eqPreset: {
    bass: number;
    mid: number;
    treble: number;
    acousticEffect: AcousticEffect;
  };
  summary: string;
  sourceFileName?: string;
  analysisSource?: 'server_and_local' | 'local_only';
  analysisWarning?: string;
  createdAt: number;
}

export interface Recording {
  id: string;
  name: string;
  text: string;
  notes?: string;
  audioBase64: string;
  timestamp: number;
  persona: Persona;
  clonedVoiceId?: string;
  clonedVoiceName?: string;
  tone: Tone;
  dialect: Dialect;
  speed: SpeedLimit;
  isDialogue?: boolean;
  generationMeta?: TTSGenerationMeta;
}

export interface DialogueLine {
  id: string;
  persona: Persona;
  clonedVoiceId?: string;
  tone: Tone;
  dialect?: Dialect;
  text: string;
  speakerName?: string;        // Character name before ':' (never spoken out loud)
  timestampLabel?: string;     // Timestamp before ':' e.g. "00:05" or "00:05 - 00:09" (never spoken out loud)
  startTimeSec?: number;       // Parsed start timestamp in seconds for timeline synchronization
  endTimeSec?: number;         // Optional parsed end timestamp in seconds
  audioBase64?: string;
  isGenerating?: boolean;
  generationMeta?: TTSGenerationMeta;
}

export interface CharacterCastMapping {
  characterName: string;
  persona: Persona;
  clonedVoiceId?: string;
  dialect: Dialect;
  tone: Tone;
}

export type DialogueTimingMode = 'timeline_sync' | 'sequential';

export interface SampleScene {
  id: string;
  title: string;
  genre: string;
  description: string;
  type: 'single' | 'dialogue';
  singleData?: {
    text: string;
    persona: Persona;
    tone: Tone;
    dialect: Dialect;
    notes?: string;
  };
  dialogueLines?: {
    persona: Persona;
    tone: Tone;
    dialect?: Dialect;
    text: string;
  }[];
}
