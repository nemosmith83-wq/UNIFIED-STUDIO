import React, { useState, ChangeEvent } from 'react';
import {
  BookOpen,
  Radio,
  FileAudio,
  Upload,
  Play,
  Download,
  Loader2,
  Sparkles,
  Check,
  Plus,
  Trash2,
  Users,
  Volume2,
  FileText,
  ArrowLeft,
  Music,
} from 'lucide-react';
import { PERSONAS, DIALECTS, TONES } from './constants';
import { STUDIO_VO_NARRATORS } from './studioVOCatalog';
import type { Dialect, Persona, Recording, Tone } from './types';
import { concatenatePCM16Chunks, pcm16ToWavBlob, playUISound } from './audioDSP';
import { splitDialogueColonLine } from './textProcessing';

export type ActiveStudioHub = 'none' | 'audiobook' | 'podcast' | 'transcript';

export interface AudiobookCharacterCast {
  name: string;
  role: 'narrator' | 'character';
  description: string;
  persona: Persona;
  tone: Tone;
  dialect: Dialect;
}

export interface AudiobookSegment {
  id: string;
  speaker: string;
  role: 'narrator' | 'character';
  tone: Tone;
  text: string;
}

export interface AudiobookChapter {
  id: string;
  title: string;
  segments: AudiobookSegment[];
  audioBase64?: string;
  isGenerating?: boolean;
}

export interface TranscriptSegmentItem {
  id: number;
  startTime: string;
  endTime: string;
  speaker: string;
  text: string;
}

interface StudioVOHubsProps {
  defaultDialect: Dialect;
  recordings: Recording[];
  onGenerateSingleSegmentTTS: (params: {
    text: string;
    persona: Persona;
    tone: Tone;
    dialect: Dialect;
    extraPrompt?: string;
  }) => Promise<string>;
  onLoadAudioToMainPlayer: (audioBase64: string, title: string) => void;
  onDownloadAudioFile: (audioBase64: string, fileName: string, format?: 'wav' | 'mp3') => void;
  onOpenFullDialogueStudio: () => void;
}

const SAMPLE_AUDIOBOOK_TEXT = `الفصل الأول: سر القصر القديم
كان الليل هادئاً في شوارع القاهرة القديمة، والرياح الباردة تحرك أوراق الشجر أمام القصر المهجور. وقف طارق أمام البوابة الحديدية يتأمل النوافذ المظلمة.
طارق: أسر، انت متأكد إن الخريطة اللي لقيناها في مكتب جدي بتشير للقصر ده؟
آسر: أيوة يا طارق، كل العلامات والتواريخ بتطابق المكان ده بالظبط، بس لازم ندخل بهدوء من غير ما حد يحس بينا.
الجد محمود: خلي بالكم يا ولاد، القصر ده شايل أسرار عيلتنا من أكتر من سبعين سنة، والحقيقة مستنية اللي يفتح الباب الكبير.

الفصل الثاني: الغرفة السرية
خطا الجميع داخل الممر الطويل، وكان صوت خطواتهم يتردد في السكون، حتى لمحت سارة ضوءاً خافتاً يخرج من خلف المكتبة الخشبية.
سارة: شوفوا هناك! المكتبة دي وراها ممر سري، والشمعدان القديم لسه منور كأن حد كان هنا قبلنا بدقايق!
طارق: يلا بينا نقرب بحذر.. واضح إن الرحلة الحقيقية لسه بتبدأ دلوقتي.`;

const SAMPLE_PODCAST_SCRIPT = `طارق: أهلاً بكم مستمعينا في حلقة جديدة من بودكاست "أصوات المستقبل"، معكم طارق ومعي في الاستوديو الزميلة سارة والزميل آسر.
سارة: يا هلا فيك يا طارق وبكل المستمعين، حلقة النهاردة مميزة جداً لأننا بنتكلم عن ثورة التعليق الصوتي العربي بالذكاء الاصطناعي.
آسر: بالظبط يا سارة، المذهل دلوقتي إن الصوت بيطلع باللهجة الطبيعية كلمة بكلمة من غير أي إحساس آلي أو روبوتي!
طارق: خلونا نبدأ بأول سؤال مهم.. إزاي يقدر صانع المحتوى يختار النبرة المناسبة لجمهوره؟`;

/**
 * Local deterministic parser that splits a book into chapters and separates Narrator from Character lines
 * (Used both for instant preview and as fallback if AI endpoint is busy).
 */
export function parseAudiobookLocally(rawBookText: string, defaultDialect: Dialect): {
  bookTitle: string;
  characters: AudiobookCharacterCast[];
  chapters: AudiobookChapter[];
} {
  const lines = rawBookText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const chapterRegex = /^(?:الفصل|فصل|الباب|الجزء|Chapter)\s+[^\n:]{1,50}/i;
  const rawChapters: { title: string; lines: string[] }[] = [];
  let currentChapter: { title: string; lines: string[] } = {
    title: 'الفصل الأول: البداية',
    lines: [],
  };

  for (const line of lines) {
    if (chapterRegex.test(line)) {
      if (currentChapter.lines.length > 0) {
        rawChapters.push(currentChapter);
      }
      currentChapter = { title: line, lines: [] };
    } else {
      currentChapter.lines.push(line);
    }
  }
  if (currentChapter.lines.length > 0) {
    rawChapters.push(currentChapter);
  }

  const characterMap = new Map<string, AudiobookCharacterCast>();
  characterMap.set('الراوي', {
    name: 'الراوي',
    role: 'narrator',
    description: 'راوي الكتاب والسرد الوصفي (صوت ثابت وواضح طوال الفصول)',
    persona: 'tarek',
    tone: 'calm',
    dialect: defaultDialect,
  });

  const personaRotation: Persona[] = ['aser', 'sara', 'grandpa_mahmoud', 'khadija', 'dr_sameh', 'layla', 'omar'];
  let rotationIdx = 0;

  const pickPersonaForName = (speakerName: string): Persona => {
    const n = speakerName.trim();
    if (/طارق/.test(n)) return 'tarek';
    if (/أسر|اسر|آسر|أحمد|محمد|كريم/.test(n)) return 'aser';
    if (/سارة|ساره|نور|ياسمين|ريم|ندى/.test(n)) return 'sara';
    if (/خديجة|خديجه|فاطمة|أم|ام/.test(n)) return 'khadija';
    if (/جد|محمود|شيخ|عجوز/.test(n)) return 'grandpa_mahmoud';
    if (/دكتور|د\.|سامح/.test(n)) return 'dr_sameh';
    if (/ليلى|ليلي|مذيعة/.test(n)) return 'layla';
    const picked = personaRotation[rotationIdx % personaRotation.length];
    rotationIdx++;
    return picked;
  };

  const chapters: AudiobookChapter[] = rawChapters.map((ch, cIdx) => {
    const segments: AudiobookSegment[] = ch.lines.map((line, sIdx) => {
      const colonSplit = splitDialogueColonLine(line, {
        mode: 'dialogue',
        forceDialogueSplit: true,
      });

      if (colonSplit.hasColonPrefix && colonSplit.speakerName && colonSplit.speakerName !== 'الراوي') {
        const spk = colonSplit.speakerName.trim();
        if (!characterMap.has(spk)) {
          characterMap.set(spk, {
            name: spk,
            role: 'character',
            description: `شخصية حوارية في الكتاب (${spk})`,
            persona: pickPersonaForName(spk),
            tone: 'calm',
            dialect: defaultDialect,
          });
        }
        return {
          id: `ch_${cIdx + 1}_seg_${sIdx + 1}`,
          speaker: spk,
          role: 'character',
          tone: 'calm',
          text: colonSplit.spokenBody,
        };
      }

      return {
        id: `ch_${cIdx + 1}_seg_${sIdx + 1}`,
        speaker: 'الراوي',
        role: 'narrator',
        tone: 'calm',
        text: line,
      };
    });

    return {
      id: `chapter_${cIdx + 1}`,
      title: ch.title,
      segments,
    };
  });

  return {
    bookTitle: rawChapters[0]?.title || 'كتاب صوتي — Studio VO',
    characters: Array.from(characterMap.values()),
    chapters,
  };
}

export const StudioVOHubs: React.FC<StudioVOHubsProps> = ({
  defaultDialect,
  recordings,
  onGenerateSingleSegmentTTS,
  onLoadAudioToMainPlayer,
  onDownloadAudioFile,
  onOpenFullDialogueStudio,
}) => {
  const [activeHub, setActiveHub] = useState<ActiveStudioHub>('none');

  // ==================== 1. Audiobook Studio State ====================
  const [bookRawText, setBookRawText] = useState<string>(SAMPLE_AUDIOBOOK_TEXT);
  const [bookTitle, setBookTitle] = useState<string>('سر القصر القديم');
  const [bookCharacters, setBookCharacters] = useState<AudiobookCharacterCast[]>(() =>
    parseAudiobookLocally(SAMPLE_AUDIOBOOK_TEXT, defaultDialect).characters
  );
  const [bookChapters, setBookChapters] = useState<AudiobookChapter[]>(() =>
    parseAudiobookLocally(SAMPLE_AUDIOBOOK_TEXT, defaultDialect).chapters
  );
  const [isAnalyzingBook, setIsAnalyzingBook] = useState<boolean>(false);
  const [isGeneratingAllChapters, setIsGeneratingAllChapters] = useState<boolean>(false);
  const [audiobookStatusMsg, setAudiobookStatusMsg] = useState<string | null>(null);
  const [mergedAudiobookBase64, setMergedAudiobookBase64] = useState<string | null>(null);
  const [dialogueVoiceBoostInfo] = useState<boolean>(true);

  // ==================== 2. Podcast Studio State ====================
  const [podcastScript, setPodcastScript] = useState<string>(SAMPLE_PODCAST_SCRIPT);
  const [podcastHosts, setPodcastHosts] = useState<
    Array<{ name: string; persona: Persona; dialect: Dialect; tone: Tone }>
  >([
    { name: 'طارق', persona: 'tarek', dialect: defaultDialect, tone: 'calm' },
    { name: 'سارة', persona: 'sara', dialect: defaultDialect, tone: 'happy' },
    { name: 'آسر', persona: 'aser', dialect: defaultDialect, tone: 'excited' },
  ]);
  const [isGeneratingPodcast, setIsGeneratingPodcast] = useState<boolean>(false);
  const [podcastProgress, setPodcastProgress] = useState<string>('');
  const [podcastMergedAudio, setPodcastMergedAudio] = useState<string | null>(null);

  // ==================== 3. Transcript Studio State ====================
  const [transcriptFileName, setTranscriptFileName] = useState<string | null>(null);
  const [transcriptAudioBase64, setTranscriptAudioBase64] = useState<string | null>(null);
  const [transcriptAudioMime, setTranscriptAudioMime] = useState<string>('audio/wav');
  const [transcriptDurationSec, setTranscriptDurationSec] = useState<number>(20);
  const [isTranscribingStudio, setIsTranscribingStudio] = useState<boolean>(false);
  const [transcriptSegments, setTranscriptSegments] = useState<TranscriptSegmentItem[]>([
    {
      id: 1,
      startTime: '00:00',
      endTime: '00:04',
      speaker: 'المعلق',
      text: 'أهلاً بكم في استوديو التفريغ الصوتي الذكي من Studio VO.',
    },
    {
      id: 2,
      startTime: '00:04',
      endTime: '00:09',
      speaker: 'المعلق',
      text: 'ارفع أي ملف صوتي أو اختر تسجيلاً من مكتبتك ليتم تفريغه بالتوقيتات وتصديره كملف نصي أو مستند وورد أو ملف ترجمة بالتوقيت.',
    },
  ]);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);

  // ---------------- Audiobook Handlers ----------------
  const handleBookFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    playUISound('click');
    setAudiobookStatusMsg(`جاري قراءة ملف الكتاب (${file.name})...`);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      let extracted = '';
      if (ext === 'docx') {
        const mammoth = await import('mammoth');
        const arrayBuf = await file.arrayBuffer();
        const res = await mammoth.extractRawText({ arrayBuffer: arrayBuf });
        extracted = res.value;
      } else if (ext === 'pdf') {
        const arrayBuf = await file.arrayBuffer();
        const uint8 = new Uint8Array(arrayBuf);
        let binary = '';
        for (let i = 0; i < uint8.length; i += 8192) {
          binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + 8192)));
        }
        const b64 = window.btoa(binary);
        const resp = await fetch('/api/extract-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ base64: b64 }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'تعذر قراءة ملف PDF');
        extracted = data.text || '';
      } else {
        extracted = await file.text();
      }
      if (extracted.trim()) {
        setBookRawText(extracted.trim());
        const localParsed = parseAudiobookLocally(extracted.trim(), defaultDialect);
        setBookTitle(file.name.replace(/\.[^.]+$/, ''));
        setBookCharacters(localParsed.characters);
        setBookChapters(localParsed.chapters);
        setAudiobookStatusMsg(`تم استيراد الكتاب وتقسيمه إلى ${localParsed.chapters.length} فصول و${localParsed.characters.length} شخصيات.`);
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      setAudiobookStatusMsg(
        /[\u0600-\u06FF]/.test(msg) ? `تعذر قراءة الملف: ${msg}` : 'تعذر قراءة الملف المرفوع. يرجى التأكد من سلامة الملف.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleAnalyzeBookChaptersAndCast = async () => {
    if (!bookRawText.trim()) return;
    playUISound('click');
    setIsAnalyzingBook(true);
    setAudiobookStatusMsg('جاري تقسيم الكتاب إلى فصول وفصل الراوي عن الشخصيات واقتراح الأصوات الثابتة...');

    // First run instant local structure so the user immediately sees chapters
    const localResult = parseAudiobookLocally(bookRawText, defaultDialect);
    setBookCharacters(localResult.characters);
    setBookChapters(localResult.chapters);

    try {
      const resp = await fetch('/api/analyze-audiobook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: bookRawText, defaultDialect }),
      });
      const data = await resp.json();
      if (resp.ok && data?.analysis?.chapters?.length > 0) {
        const aiAnalysis = data.analysis;
        if (aiAnalysis.bookTitle) setBookTitle(aiAnalysis.bookTitle);
        if (Array.isArray(aiAnalysis.characters) && aiAnalysis.characters.length > 0) {
          setBookCharacters(
            aiAnalysis.characters.map((c: any) => ({
              name: String(c.name || 'الراوي'),
              role: c.role === 'narrator' || c.name === 'الراوي' ? 'narrator' : 'character',
              description: String(c.description || ''),
              persona: (PERSONAS.find((p) => p.id === c.suggestedPersona)?.id || 'tarek') as Persona,
              tone: (TONES.find((t) => t.id === c.suggestedTone)?.id || 'calm') as Tone,
              dialect: (DIALECTS.find((d) => d.id === c.suggestedDialect)?.id || defaultDialect) as Dialect,
            }))
          );
        }
        setBookChapters(
          aiAnalysis.chapters.map((ch: any, cIdx: number) => ({
            id: `chapter_${cIdx + 1}`,
            title: String(ch.title || `الفصل ${cIdx + 1}`),
            segments: Array.isArray(ch.segments)
              ? ch.segments.map((seg: any, sIdx: number) => ({
                  id: `ch_${cIdx + 1}_seg_${sIdx + 1}`,
                  speaker: String(seg.speaker || 'الراوي'),
                  role: seg.role === 'narrator' || seg.speaker === 'الراوي' ? 'narrator' : 'character',
                  tone: (TONES.find((t) => t.id === seg.tone)?.id || 'calm') as Tone,
                  text: String(seg.text || ''),
                }))
              : [],
          }))
        );
        setAudiobookStatusMsg('تم تحليل الكتاب بالذكاء الاصطناعي وتوزيع أصوات الراوي والشخصيات بنجاح!');
      } else {
        setAudiobookStatusMsg(`تم تقسيم الكتاب إلى ${localResult.chapters.length} فصول و${localResult.characters.length} شخصيات جاهزة للتوليد.`);
      }
    } catch {
      setAudiobookStatusMsg(`تم تقسيم الكتاب محلياً إلى ${localResult.chapters.length} فصول و${localResult.characters.length} شخصيات.`);
    } finally {
      setIsAnalyzingBook(false);
    }
  };

  const generateSingleChapterAudio = async (chapterIndex: number): Promise<string> => {
    const targetChapter = bookChapters[chapterIndex];
    if (!targetChapter || targetChapter.segments.length === 0) {
      throw new Error('الفصل لا يحتوي على جمل قابلة للتوليد');
    }

    setBookChapters((prev) =>
      prev.map((c, idx) => (idx === chapterIndex ? { ...c, isGenerating: true } : c))
    );

    try {
      const segAudioChunks: string[] = [];
      for (let i = 0; i < targetChapter.segments.length; i++) {
        const seg = targetChapter.segments[i];
        const cast =
          bookCharacters.find((c) => c.name === seg.speaker) ||
          bookCharacters.find((c) => c.role === 'narrator') || {
            name: 'الراوي',
            role: 'narrator',
            persona: 'tarek' as Persona,
            tone: 'calm' as Tone,
            dialect: defaultDialect,
          };

        setAudiobookStatusMsg(
          `جاري توليد "${targetChapter.title}" — المقطع ${i + 1} من ${targetChapter.segments.length} بصوت (${cast.name})...`
        );

        const fixedVoiceInstruction =
          cast.role === 'narrator'
            ? 'أداء راوي كتب صوتية محترف وهادئ، صوت واضح ومستقر، وصوت السرد والحوار دائماً في المقدمة بوضوح تام أعلى من أي خلفية'
            : `أداء تمثيلي لشخصية (${cast.name}) في كتاب صوتي، مع الحفاظ على ثبات طبقة الصوت ووضوح الحوار الكامل`;

        const pcmB64 = await onGenerateSingleSegmentTTS({
          text: seg.text,
          persona: cast.persona,
          tone: seg.tone || cast.tone,
          dialect: cast.dialect,
          extraPrompt: fixedVoiceInstruction,
        });
        segAudioChunks.push(pcmB64);
      }

      const chapterMergedB64 = concatenatePCM16Chunks(segAudioChunks, 0.45);
      setBookChapters((prev) =>
        prev.map((c, idx) =>
          idx === chapterIndex ? { ...c, audioBase64: chapterMergedB64, isGenerating: false } : c
        )
      );
      setAudiobookStatusMsg(`تم توليد "${targetChapter.title}" بنجاح!`);
      return chapterMergedB64;
    } catch (err: any) {
      setBookChapters((prev) =>
        prev.map((c, idx) => (idx === chapterIndex ? { ...c, isGenerating: false } : c))
      );
      setAudiobookStatusMsg(`تعذر توليد الفصل: ${err?.message || err}`);
      throw err;
    }
  };

  const handleGenerateAndMergeAllChapters = async () => {
    if (bookChapters.length === 0) return;
    playUISound('click');
    setIsGeneratingAllChapters(true);
    try {
      const chapterAudios: string[] = [];
      for (let i = 0; i < bookChapters.length; i++) {
        const existing = bookChapters[i].audioBase64;
        if (existing) {
          chapterAudios.push(existing);
        } else {
          const generated = await generateSingleChapterAudio(i);
          chapterAudios.push(generated);
        }
      }
      const fullBookPcm = concatenatePCM16Chunks(chapterAudios, 1.0);
      setMergedAudiobookBase64(fullBookPcm);
      onLoadAudioToMainPlayer(fullBookPcm, `كتاب صوتي كامل: ${bookTitle}`);
      setAudiobookStatusMsg(`تم توليد جميع الفصول (${bookChapters.length}) ودمجها في ملف كتاب صوتي واحد بنجاح!`);
      playUISound('success');
    } catch (err: any) {
      setAudiobookStatusMsg(`توقف توليد الكتاب الصوتي: ${err?.message || err}`);
    } finally {
      setIsGeneratingAllChapters(false);
    }
  };

  // ---------------- Podcast Studio Handlers ----------------
  const handleAnalyzePodcastScript = () => {
    playUISound('click');
    const lines = podcastScript
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const detectedHosts = new Map<string, { name: string; persona: Persona; dialect: Dialect; tone: Tone }>();
    const defaultPersonas: Persona[] = ['tarek', 'sara', 'aser', 'khadija', 'dr_sameh', 'layla'];
    let pIdx = 0;

    for (const line of lines) {
      const split = splitDialogueColonLine(line, { mode: 'dialogue', forceDialogueSplit: true });
      if (split.hasColonPrefix && split.speakerName) {
        const name = split.speakerName.trim();
        if (!detectedHosts.has(name)) {
          const existing = podcastHosts.find((h) => h.name === name);
          if (existing) {
            detectedHosts.set(name, existing);
          } else {
            detectedHosts.set(name, {
              name,
              persona: defaultPersonas[pIdx % defaultPersonas.length],
              dialect: defaultDialect,
              tone: 'calm',
            });
            pIdx++;
          }
        }
      }
    }

    if (detectedHosts.size > 0) {
      setPodcastHosts(Array.from(detectedHosts.values()));
      setPodcastProgress(`تم تحليل السيناريو واكتشاف ${detectedHosts.size} متحدثين وتوزيع الأدوار تلقائياً.`);
    } else {
      setPodcastProgress('استخدم الصيغة "اسم المذيع: الجملة" ليتم توزيع الأدوار تلقائياً.');
    }
  };

  const handleGeneratePodcastEpisode = async () => {
    if (!podcastScript.trim()) return;
    playUISound('click');
    setIsGeneratingPodcast(true);
    setPodcastProgress('جاري تحليل الحوار وتوليد أصوات المذيعين...');

    try {
      const lines = podcastScript
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const audioChunks: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        const split = splitDialogueColonLine(lines[i], {
          mode: 'dialogue',
          knownSpeakerNames: podcastHosts.map((h) => h.name),
          forceDialogueSplit: true,
        });
        const speakerName = split.speakerName || podcastHosts[0]?.name || 'المذيع';
        const spokenBody = split.hasColonPrefix ? split.spokenBody : lines[i];
        const host =
          podcastHosts.find((h) => h.name === speakerName) ||
          podcastHosts[i % Math.max(1, podcastHosts.length)] || {
            name: speakerName,
            persona: 'tarek' as Persona,
            dialect: defaultDialect,
            tone: 'calm' as Tone,
          };

        setPodcastProgress(`جاري توليد مداخلة (${host.name}) — السطر ${i + 1} من ${lines.length}...`);
        const chunkB64 = await onGenerateSingleSegmentTTS({
          text: spokenBody,
          persona: host.persona,
          tone: host.tone,
          dialect: host.dialect,
          extraPrompt: `أداء مذيع بودكاست حواري طبيعي وتلقائي بشخصية (${host.name})، كلام واضح كلمة بكلمة باللهجة المختارة`,
        });
        audioChunks.push(chunkB64);
      }

      const merged = concatenatePCM16Chunks(audioChunks, 0.35);
      setPodcastMergedAudio(merged);
      onLoadAudioToMainPlayer(merged, 'حلقة بودكاست مدمجة — Studio VO');
      setPodcastProgress(`تم توليد حلقة البودكاست (${lines.length} مداخلات حوارية) ودمجها بنجاح!`);
      playUISound('success');
    } catch (err: any) {
      setPodcastProgress(`فشل توليد البودكاست: ${err?.message || err}`);
    } finally {
      setIsGeneratingPodcast(false);
    }
  };

  // ---------------- Transcript Studio Handlers ----------------
  const handleTranscriptAudioUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    playUISound('click');
    setTranscriptError(null);
    setTranscriptFileName(file.name);
    setTranscriptAudioMime(file.type || 'audio/mpeg');

    try {
      const arrayBuf = await file.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < uint8.length; i += 8192) {
        binary += String.fromCharCode.apply(null, Array.from(uint8.subarray(i, i + 8192)));
      }
      const b64 = window.btoa(binary);
      setTranscriptAudioBase64(b64);

      // Estimate duration using Web Audio API
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
        setTranscriptDurationSec(Math.max(4, Math.round(decoded.duration)));
        audioCtx.close();
      } catch {
        setTranscriptDurationSec(30);
      }
    } catch (err: any) {
      setTranscriptError(`تعذر قراءة الملف الصوتي: ${err?.message || err}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectRecordingForTranscript = (rec: Recording) => {
    playUISound('click');
    setTranscriptError(null);
    setTranscriptFileName(`${rec.name}.wav`);
    const wavBlob = pcm16ToWavBlob(rec.audioBase64, { targetSampleRate: 24000, inputSampleRate: 24000 });
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const b64 = dataUrl.split(',')[1] || rec.audioBase64;
      setTranscriptAudioBase64(b64);
      setTranscriptAudioMime('audio/wav');
      const approxSec = Math.max(4, Math.round((rec.audioBase64.length * 0.75) / 48000));
      setTranscriptDurationSec(approxSec);
    };
    reader.readAsDataURL(wavBlob);
  };

  const handleRunTranscriptStudio = async () => {
    if (!transcriptAudioBase64) {
      setTranscriptError('يرجى رفع ملف صوتي أو اختيار تسجيل من مكتبتك أولاً.');
      return;
    }
    playUISound('click');
    setIsTranscribingStudio(true);
    setTranscriptError(null);

    try {
      const resp = await fetch('/api/transcribe-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64: transcriptAudioBase64,
          mimeType: transcriptAudioMime,
          durationSec: transcriptDurationSec,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'تعذر تفريغ الملف الصوتي');
      }
      if (Array.isArray(data.segments) && data.segments.length > 0) {
        setTranscriptSegments(data.segments);
        playUISound('success');
      } else {
        throw new Error('لم يتم العثور على جمل منطوقة في الملف الصوتي.');
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      setTranscriptError(
        /[\u0600-\u06FF]/.test(msg) ? msg : 'حدث خطأ أثناء التفريغ الصوتي. يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setIsTranscribingStudio(false);
    }
  };

  const exportTranscriptFile = (format: 'txt' | 'srt' | 'docx') => {
    playUISound('click');
    const baseName = (transcriptFileName || 'studio-vo-transcript').replace(/\.[^.]+$/, '');

    if (format === 'txt') {
      const txtContent = transcriptSegments
        .map((s) => `[${s.startTime} - ${s.endTime}] ${s.speaker}: ${s.text}`)
        .join('\n');
      const blob = new Blob([txtContent], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (format === 'srt') {
      const toSrtTimestamp = (mmss: string) => {
        const parts = mmss.trim().split(':');
        if (parts.length === 2) {
          return `00:${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')},000`;
        }
        return `${mmss},000`;
      };
      const srtContent = transcriptSegments
        .map(
          (s, idx) =>
            `${idx + 1}\n${toSrtTimestamp(s.startTime)} --> ${toSrtTimestamp(s.endTime)}\n${s.text}\n`
        )
        .join('\n');
      const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}.srt`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (format === 'docx') {
      // Word-compatible rich HTML document saved as .docx / .doc for instant opening in Microsoft Word & Google Docs
      const rowsHtml = transcriptSegments
        .map(
          (s) =>
            `<tr>
              <td style="padding:8px;border:1px solid #cbd5e1;font-family:monospace;">${s.startTime} - ${s.endTime}</td>
              <td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;">${s.speaker}</td>
              <td style="padding:8px;border:1px solid #cbd5e1;">${s.text}</td>
            </tr>`
        )
        .join('');

      const wordHtml = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40' dir='rtl'>
        <head><meta charset='utf-8'><title>${baseName}</title></head>
        <body style="font-family:'Cairo','Arial',sans-serif;direction:rtl;text-align:right;">
          <h2>تفريغ صوتي — Studio VO (${baseName})</h2>
          <table style="width:100%;border-collapse:collapse;margin-top:16px;">
            <thead>
              <tr style="background:#0f172a;color:#ffffff;">
                <th style="padding:8px;border:1px solid #cbd5e1;">التوقيت</th>
                <th style="padding:8px;border:1px solid #cbd5e1;">المتحدث</th>
                <th style="padding:8px;border:1px solid #cbd5e1;">النص المفرّغ</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>`;

      const blob = new Blob(['\ufeff', wordHtml], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}.docx`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  return (
    <section className="space-y-6 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">
            استوديوهات الإنتاج المتخصصة (Studio VO)
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            اختر أحد الاستوديوهات الثلاثة المتخصصة لفتح مساحة عمل الكتب الصوتية أو البودكاست أو التفريغ الصوتي بالتوقيتات
          </p>
        </div>
        {activeHub !== 'none' && (
          <button
            type="button"
            onClick={() => setActiveHub('none')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-400/30 text-xs font-bold transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>إغلاق الاستوديو الفرعي</span>
          </button>
        )}
      </div>

      {/* 3 Studio Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Audiobook Studio */}
        <div
          onClick={() => {
            playUISound('click');
            setActiveHub(activeHub === 'audiobook' ? 'none' : 'audiobook');
          }}
          className={`rounded-3xl p-6 transition-all cursor-pointer flex flex-col justify-between gap-5 border ${
            activeHub === 'audiobook'
              ? 'studio-glass-elevated studio-neon-border'
              : 'studio-glass hover:border-cyan-400/40'
          }`}
        >
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25">
              <BookOpen className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-white">Audiobook Studio — استوديو الكتب الصوتية</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              ارفع كتابك (نص أو ملف وورد أو بي دي إف)، ليقوم الاستوديو بتقسيمه إلى فصول، وفصل الراوي عن الشخصيات، واقتراح صوت ثابت لكل شخصية، ثم توليد كل فصل ودمجها في ملف كتاب صوتي واحد مع ضمان علو صوت الحوار دائماً.
            </p>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs font-bold text-cyan-300">
            <span>{activeHub === 'audiobook' ? 'الاستوديو مفتوح الآن' : 'فتح استوديو الكتب الصوتية'}</span>
            <ArrowLeft className="w-4 h-4" />
          </div>
        </div>

        {/* Card 2: Podcast Studio */}
        <div
          onClick={() => {
            playUISound('click');
            setActiveHub(activeHub === 'podcast' ? 'none' : 'podcast');
          }}
          className={`rounded-3xl p-6 transition-all cursor-pointer flex flex-col justify-between gap-5 border ${
            activeHub === 'podcast'
              ? 'studio-glass-elevated studio-neon-border'
              : 'studio-glass hover:border-purple-400/40'
          }`}
        >
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-500 to-fuchsia-600 flex items-center justify-center text-white shadow-lg shadow-purple-500/25">
              <Radio className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-white">Podcast Studio — استوديو البودكاست</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              حوار احترافي بين مذيعين أو أكثر. يحلل السيناريو ويوزع الأدوار تلقائياً، ويخصص لكل مذيع صوتاً وشخصية مستقلة، ويدعم الصيغة «اسم: جملة» مع توليد متعدد المتحدثين.
            </p>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs font-bold text-purple-300">
            <span>{activeHub === 'podcast' ? 'الاستوديو مفتوح الآن' : 'فتح استوديو البودكاست'}</span>
            <ArrowLeft className="w-4 h-4" />
          </div>
        </div>

        {/* Card 3: Transcript Studio */}
        <div
          onClick={() => {
            playUISound('click');
            setActiveHub(activeHub === 'transcript' ? 'none' : 'transcript');
          }}
          className={`rounded-3xl p-6 transition-all cursor-pointer flex flex-col justify-between gap-5 border ${
            activeHub === 'transcript'
              ? 'studio-glass-elevated studio-neon-border'
              : 'studio-glass hover:border-cyan-400/40'
          }`}
        >
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25">
              <FileAudio className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-white">Transcript Studio — استوديو التفريغ الصوتي</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              ارفع أي ملف صوتي ليقوم الاستوديو بتفريغه إلى نص عربي عالي الدقة مقسم بالتوقيتات الزمنية لكل جملة، مع تصدير فوري كملف نصي أو مستند وورد أو ملف ترجمة بالتوقيت.
            </p>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs font-bold text-cyan-300">
            <span>{activeHub === 'transcript' ? 'الاستوديو مفتوح الآن' : 'فتح استوديو التفريغ الصوتي'}</span>
            <ArrowLeft className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* WORKSPACE 1: AUDIOBOOK STUDIO                                         */}
      {/* ===================================================================== */}
      {activeHub === 'audiobook' && (
        <div className="studio-glass-elevated rounded-3xl p-6 sm:p-8 space-y-6 border border-cyan-500/30">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center text-cyan-300">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-white">Audiobook Studio — إنتاج الكتب والروايات الصوتية</h3>
                <p className="text-xs text-slate-400">
                  تقسيم ذكي للفصول، فصل الراوي عن الشخصيات، ثبات الأصوات حتى نهاية الكتاب، وأولوية مطلقة لوضوح صوت الحوار
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="file"
                id="audiobook-file-upload"
                accept=".txt,.docx,.pdf"
                onChange={handleBookFileUpload}
                className="hidden"
              />
              <label
                htmlFor="audiobook-file-upload"
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>رفع ملف كتاب (نصي أو وورد أو بي دي إف)</span>
              </label>

              <button
                type="button"
                onClick={handleAnalyzeBookChaptersAndCast}
                disabled={isAnalyzingBook || !bookRawText.trim()}
                className="px-4 py-2 rounded-xl studio-neon-gradient text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isAnalyzingBook ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري تقسيم الفصول والشخصيات...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>تحليل الكتاب وتقسيم الفصول والشخصيات</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {dialogueVoiceBoostInfo && (
            <div className="bg-indigo-950/70 border border-cyan-500/30 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs text-cyan-200">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                <span>
                  <b>قاعدة نقاء الكتب الصوتية:</b> يتم موازنة مستوى الصوت تلقائياً بحيث يكون صوت الراوي والحوار أعلى وأوضح دائماً (+6 ديسيبل أولوية لصوت الحوار) من أي خلفية موسيقية.
                </span>
              </div>
            </div>
          )}

          {/* Book Script Textarea */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300">
              نص الكتاب أو الرواية (اكتب &quot;الفصل الأول:...&quot; لتقسيم الفصول، واستخدم &quot;اسم الشخصية: الجملة&quot; للحوار):
            </label>
            <textarea
              value={bookRawText}
              onChange={(e) => setBookRawText(e.target.value)}
              rows={6}
              className="w-full bg-slate-950/80 border border-white/15 focus:border-cyan-400 rounded-2xl p-4 text-sm text-white placeholder:text-slate-500 outline-none leading-relaxed"
              placeholder="الصق نص الكتاب أو ارفع ملفاً نصياً أو مستند وورد أو بي دي إف..."
            />
          </div>

          {audiobookStatusMsg && (
            <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-xs font-bold text-cyan-200">
              {audiobookStatusMsg}
            </div>
          )}

          {/* Narrator & Character Voice Assignment Table (Consistent Voices to the End) */}
          <div className="space-y-3">
            <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" />
              <span>توزيع أصوات الراوي والشخصيات (يبقى صوت كل شخصية ثابتاً حتى نهاية الكتاب):</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {bookCharacters.map((char, idx) => (
                <div
                  key={char.name}
                  className="bg-slate-900/85 border border-white/10 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-white">{char.name}</span>
                    <span className="text-xs text-cyan-300 font-semibold">
                      {char.role === 'narrator' ? 'راوي الكتاب' : 'شخصية حوارية'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">الصوت المخصص:</label>
                      <select
                        value={char.persona}
                        onChange={(e) => {
                          const newPersona = e.target.value as Persona;
                          setBookCharacters((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, persona: newPersona } : c))
                          );
                        }}
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                      >
                        {PERSONAS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">اللهجة:</label>
                        <select
                          value={char.dialect}
                          onChange={(e) => {
                            const newDialect = e.target.value as Dialect;
                            setBookCharacters((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, dialect: newDialect } : c))
                            );
                          }}
                          className="w-full bg-slate-950 border border-white/15 rounded-xl px-2 py-1.5 text-xs text-white outline-none"
                        >
                          {DIALECTS.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">النبرة:</label>
                        <select
                          value={char.tone}
                          onChange={(e) => {
                            const newTone = e.target.value as Tone;
                            setBookCharacters((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, tone: newTone } : c))
                            );
                          }}
                          className="w-full bg-slate-950 border border-white/15 rounded-xl px-2 py-1.5 text-xs text-white outline-none"
                        >
                          {TONES.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Chapters List & Individual / Merged Generation */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="text-sm font-extrabold text-white">
                فصول الكتاب ({bookChapters.length} فصول مقسمة):
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateAndMergeAllChapters}
                  disabled={isGeneratingAllChapters || bookChapters.length === 0}
                  className="px-4 py-2 rounded-xl studio-neon-gradient text-white text-xs font-extrabold transition cursor-pointer flex items-center gap-2 shadow-lg shadow-indigo-500/25 disabled:opacity-50"
                >
                  {isGeneratingAllChapters ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري توليد ودمج جميع الفصول...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>توليد كل الفصول ودمجها في ملف كتاب صوتي واحد</span>
                    </>
                  )}
                </button>

                {mergedAudiobookBase64 && (
                  <button
                    type="button"
                    onClick={() => onDownloadAudioFile(mergedAudiobookBase64, `${bookTitle}-كتاب-صوتي-كامل`, 'wav')}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل الكتاب الصوتي المدمج</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {bookChapters.map((chapter, cIdx) => (
                <div
                  key={chapter.id}
                  className="bg-slate-900/75 border border-white/10 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h5 className="font-extrabold text-sm text-white">{chapter.title}</h5>
                      <p className="text-xs text-slate-400">
                        {chapter.segments.length} مقاطع سرد وحوار
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => generateSingleChapterAudio(cIdx)}
                        disabled={chapter.isGenerating || isGeneratingAllChapters}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 text-cyan-200 border border-cyan-400/30 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {chapter.isGenerating ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>جاري التوليد...</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>توليد هذا الفصل</span>
                          </>
                        )}
                      </button>

                      {chapter.audioBase64 && (
                        <>
                          <button
                            type="button"
                            onClick={() => onLoadAudioToMainPlayer(chapter.audioBase64!, chapter.title)}
                            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
                          >
                            استماع
                          </button>
                          <button
                            type="button"
                            onClick={() => onDownloadAudioFile(chapter.audioBase64!, chapter.title, 'wav')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 border border-emerald-400/30 text-xs font-bold transition cursor-pointer flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>تحميل الفصل</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {chapter.segments.map((seg) => (
                      <div
                        key={seg.id}
                        className="text-xs bg-slate-950/70 border border-white/5 rounded-xl p-2.5 flex items-start gap-2"
                      >
                        <span
                          className={`font-extrabold whitespace-nowrap shrink-0 ${
                            seg.role === 'narrator' ? 'text-cyan-400' : 'text-purple-400'
                          }`}
                        >
                          {seg.speaker}:
                        </span>
                        <span className="text-slate-200 leading-relaxed">{seg.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* WORKSPACE 2: PODCAST STUDIO                                           */}
      {/* ===================================================================== */}
      {activeHub === 'podcast' && (
        <div className="studio-glass-elevated rounded-3xl p-6 sm:p-8 space-y-6 border border-purple-500/30">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600/30 border border-purple-400/40 flex items-center justify-center text-purple-300">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-white">Podcast Studio — استوديو البودكاست وتعدد المتحدثين</h3>
                <p className="text-xs text-slate-400">
                  اكتب الحوار بصيغة «اسم: جملة»، وسيقوم الاستوديو بتحليل السيناريو وتوزيع الأدوار وتوليد حلقة متعددة المتحدثين
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAnalyzePodcastScript}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                <span>تحليل السيناريو وتوزيع المذيعين تلقائياً</span>
              </button>

              <button
                type="button"
                onClick={onOpenFullDialogueStudio}
                className="px-3.5 py-2 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 text-purple-200 border border-purple-400/30 text-xs font-bold transition cursor-pointer"
              >
                فتح محرر التزامن الزمني المتقدم
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300">
              سيناريو حلقة البودكاست (يدعم الصيغة &quot;اسم المذيع: الجملة&quot; لعدد غير محدود من المذيعين والضيوف):
            </label>
            <textarea
              value={podcastScript}
              onChange={(e) => setPodcastScript(e.target.value)}
              rows={6}
              className="w-full bg-slate-950/80 border border-white/15 focus:border-purple-400 rounded-2xl p-4 text-sm text-white placeholder:text-slate-500 outline-none leading-relaxed"
              placeholder="طارق: أهلاً بكم في حلقة اليوم...\nسارة: شكراً يا طارق، اليوم سنتحدث عن..."
            />
          </div>

          {/* Hosts Cast Grid */}
          <div className="space-y-3">
            <h4 className="text-sm font-extrabold text-white">أصوات وشخصيات المذيعين والضيوف:</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {podcastHosts.map((host, idx) => (
                <div
                  key={`${host.name}_${idx}`}
                  className="bg-slate-900/85 border border-white/10 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-white">{host.name}</span>
                    <span className="text-xs text-purple-300 font-semibold">مذيع / متحدث #{idx + 1}</span>
                  </div>
                  <div className="space-y-2">
                    <select
                      value={host.persona}
                      onChange={(e) => {
                        const p = e.target.value as Persona;
                        setPodcastHosts((prev) =>
                          prev.map((h, i) => (i === idx ? { ...h, persona: p } : h))
                        );
                      }}
                      className="w-full bg-slate-950 border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none"
                    >
                      {PERSONAS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={host.dialect}
                        onChange={(e) => {
                          const d = e.target.value as Dialect;
                          setPodcastHosts((prev) =>
                            prev.map((h, i) => (i === idx ? { ...h, dialect: d } : h))
                          );
                        }}
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-2 py-1.5 text-xs text-white outline-none"
                      >
                        {DIALECTS.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={host.tone}
                        onChange={(e) => {
                          const t = e.target.value as Tone;
                          setPodcastHosts((prev) =>
                            prev.map((h, i) => (i === idx ? { ...h, tone: t } : h))
                          );
                        }}
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-2 py-1.5 text-xs text-white outline-none"
                      >
                        {TONES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {podcastProgress && (
            <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-400/30 text-xs font-bold text-purple-200">
              {podcastProgress}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleGeneratePodcastEpisode}
              disabled={isGeneratingPodcast || !podcastScript.trim()}
              className="px-5 py-2.5 rounded-xl studio-neon-gradient text-white text-xs sm:text-sm font-extrabold transition cursor-pointer flex items-center gap-2 shadow-lg shadow-purple-500/25 disabled:opacity-50"
            >
              {isGeneratingPodcast ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري توليد حلقة البودكاست بتعدد المتحدثين...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>توليد حلقة البودكاست كاملة</span>
                </>
              )}
            </button>

            {podcastMergedAudio && (
              <>
                <button
                  type="button"
                  onClick={() => onDownloadAudioFile(podcastMergedAudio, 'podcast-episode-studio-vo', 'wav')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل بجودة قياسية غير مضغوطة</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadAudioFile(podcastMergedAudio, 'podcast-episode-studio-vo', 'mp3')}
                  className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل بصيغة مضغوطة للنشر</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* WORKSPACE 3: TRANSCRIPT STUDIO (TXT / DOCX / SRT Export)              */}
      {/* ===================================================================== */}
      {activeHub === 'transcript' && (
        <div className="studio-glass-elevated rounded-3xl p-6 sm:p-8 space-y-6 border border-cyan-500/30">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-600/30 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
                <FileAudio className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  Transcript Studio — تفريغ الملفات الصوتية بالتوقيتات
                </h3>
                <p className="text-xs text-slate-400">
                  ارفع ملفاً صوتياً لتفريغه إلى نص عربي دقيق مقسم بالتوقيتات لكل جملة، مع تصدير مباشر كملف نصي أو مستند وورد أو ملف ترجمة بالتوقيت
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="file"
                id="transcript-audio-upload"
                accept="audio/*"
                onChange={handleTranscriptAudioUpload}
                className="hidden"
              />
              <label
                htmlFor="transcript-audio-upload"
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>{transcriptFileName ? `الملف: ${transcriptFileName}` : 'رفع ملف صوتي من جهازك'}</span>
              </label>

              <button
                type="button"
                onClick={handleRunTranscriptStudio}
                disabled={isTranscribingStudio || !transcriptAudioBase64}
                className="px-4 py-2 rounded-xl studio-neon-gradient text-white text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isTranscribingStudio ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري التفريغ الصوتي بالتوقيتات...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>بدء التفريغ النصي الدقيق</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quick select from existing saved recordings */}
          {recordings.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400 font-bold">أو اختر تسجيلاً محفوظاً لتفريغه فوراً:</span>
              {recordings.slice(0, 4).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleSelectRecordingForTranscript(r)}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-white/10 font-semibold transition cursor-pointer"
                >
                  {r.name}
                </button>
              ))}
            </div>
          )}

          {transcriptError && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/30 text-xs font-bold text-red-200">
              {transcriptError}
            </div>
          )}

          {/* Export Buttons: TXT, DOCX, SRT */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/80 border border-white/10 rounded-2xl p-4">
            <span className="text-xs font-bold text-slate-200">
              الجمل المفرّغة بالتوقيتات ({transcriptSegments.length} جملة):
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportTranscriptFile('txt')}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-white/15 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>تصدير ملف نصي</span>
              </button>
              <button
                type="button"
                onClick={() => exportTranscriptFile('docx')}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600/30 hover:bg-blue-600/50 text-cyan-200 border border-cyan-400/30 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-cyan-300" />
                <span>تصدير مستند وورد</span>
              </button>
              <button
                type="button"
                onClick={() => exportTranscriptFile('srt')}
                className="px-3.5 py-1.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 border border-purple-400/30 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-purple-300" />
                <span>تصدير ملف ترجمة بالتوقيت</span>
              </button>
            </div>
          </div>

          {/* Timestamped Sentences Table */}
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {transcriptSegments.map((seg, idx) => (
              <div
                key={seg.id}
                className="bg-slate-900/75 border border-white/10 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono text-cyan-300 bg-slate-950 px-2.5 py-1 rounded-lg border border-white/10 tabular-nums" dir="ltr">
                    {seg.startTime} → {seg.endTime}
                  </span>
                  <input
                    type="text"
                    value={seg.speaker}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTranscriptSegments((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, speaker: val } : s))
                      );
                    }}
                    className="w-24 bg-slate-950 border border-white/10 rounded-lg px-2 py-1 text-xs font-bold text-purple-300 outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={seg.text}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTranscriptSegments((prev) =>
                      prev.map((s, i) => (i === idx ? { ...s, text: val } : s))
                    );
                  }}
                  className="flex-grow bg-slate-950/60 border border-white/10 focus:border-cyan-400 rounded-lg px-3 py-1.5 text-xs sm:text-sm text-white outline-none"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
