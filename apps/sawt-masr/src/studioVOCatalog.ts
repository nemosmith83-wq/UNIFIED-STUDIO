import type { Dialect, DialectRegion, Persona, SpeedLimit, Tone } from './types';

export type NarratorTag =
  | 'وثائقي'
  | 'إعلاني'
  | 'درامي'
  | 'رجالي'
  | 'نسائي'
  | 'شبابي'
  | 'كبير السن'
  | 'طفل';

export const ALL_NARRATOR_TAGS: NarratorTag[] = [
  'وثائقي',
  'إعلاني',
  'درامي',
  'رجالي',
  'نسائي',
  'شبابي',
  'كبير السن',
  'طفل',
];

export type DialectCardId =
  | 'egypt'
  | 'saudi'
  | 'levant'
  | 'iraqi'
  | 'yemeni'
  | 'lebanese'
  | 'moroccan'
  | 'gulf'
  | 'fusha';

export interface StudioVODialectCard {
  id: DialectCardId;
  name: string;
  badge: string;
  countryCode: string;
  defaultDialect: Dialect;
  region: DialectRegion;
  subDialects: Dialect[];
  shortDescription: string;
  quickPreviewText: string;
  quickPreviewNarratorId: string;
  accentColor: string;
  avatarMotif: 'pyramids' | 'palm_swords' | 'jasmine' | 'tigris' | 'sanaa_tower' | 'cedar' | 'zellige' | 'dhow_pearl' | 'arabesque';
}

export interface StudioVONarrator {
  id: string;
  name: string;
  title: string;
  dialectCardId: DialectCardId;
  defaultDialect: Dialect;
  personaId: Persona;
  geminiVoice: 'Charon' | 'Fenrir' | 'Kore' | 'Aoede' | 'Puck';
  targetPitchHz: number;
  pitchDetuneCents: number;
  formantShiftCents: number;
  defaultSpeed: SpeedLimit;
  defaultTone: Tone;
  eqPreset: {
    bass: number;
    mid: number;
    treble: number;
  };
  tags: NarratorTag[];
  description: string; // Two sentences describing vocal timbre and ideal use cases
  sampleText: string;
  fixedPersonaPrompt: string; // Fixed character lock prompt so the narrator sounds identical every time
}

export interface StudioVOPerformanceSettings {
  warmth: number;              // 0 - 100 (دفء الصوت)
  emotionIntensity: number;    // 0 - 100 (قوة الانفعال)
  speedLevel: number;          // 0.5 - 1.5 (السرعة)
  toneDepth: number;           // 0 - 100 (عمق النبرة)
  pitchLevel: number;          // -100 - +100 (طبقة الصوت)
  dramaticPerformance: number; // 0 - 100 (الأداء الدرامي: من "مناسب للسرد والأدب" لـ "مسرحي مبالغ")
}

export const DEFAULT_PERFORMANCE_SETTINGS: StudioVOPerformanceSettings = {
  warmth: 65,
  emotionIntensity: 55,
  speedLevel: 1.0,
  toneDepth: 60,
  pitchLevel: 0,
  dramaticPerformance: 35,
};

export const STUDIO_VO_DIALECT_CARDS: StudioVODialectCard[] = [
  {
    id: 'egypt',
    name: 'اللهجة المصرية',
    badge: '24 معلقاً صوتياً',
    countryCode: 'مصر',
    defaultDialect: 'cairo',
    region: 'egypt',
    subDialects: ['cairo', 'alexandrian', 'saidi', 'shaabi_hawari', 'baltageya_street', 'canal', 'fallahi'],
    shortDescription: 'نبرة مصرية طبيعية حية تجمع بين خفة الظل والدفء الدرامي والوضوح الإعلاني، بلا تكلف أو تنوين فصيح.',
    quickPreviewText: 'أهلاً بيك في استوديو فويس أوفر.. هنا صوتك بيطلع طبيعي وواضح من أول كلمة، باللهجة المصرية الأصيلة من غير أي تصنع.',
    quickPreviewNarratorId: 'eg_tarek_doc',
    accentColor: 'from-cyan-500 to-blue-600',
    avatarMotif: 'pyramids',
  },
  {
    id: 'saudi',
    name: 'اللهجة السعودية',
    badge: 'نجدية وحجازية وخليجية',
    countryCode: 'السعودية',
    defaultDialect: 'saudi_najdi',
    region: 'gulf',
    subDialects: ['saudi_najdi', 'saudi_hijazi', 'saudi_sharqawi', 'saudi_janoubi'],
    shortDescription: 'إلقاء سعودي أصيل يجمع بين فخامة اللهجة النجدية وعذوبة الحجازية، مثالي للإعلانات الوطنية والبودكاست.',
    quickPreviewText: 'يا هلا والله وحياكم في استوديو فويس أوفر، صوتك يطلع باللهجة السعودية الأصيلة بنبرة واضحة وتأثير يوصل للقلب.',
    quickPreviewNarratorId: 'sa_nawaf_ad',
    accentColor: 'from-emerald-500 to-teal-600',
    avatarMotif: 'palm_swords',
  },
  {
    id: 'levant',
    name: 'اللهجة الشامية',
    badge: 'دمشقية وأردنية وفلسطينية',
    countryCode: 'الشام',
    defaultDialect: 'syrian_damascus',
    region: 'levant',
    subDialects: ['syrian_damascus', 'syrian_aleppo', 'jordanian', 'palestinian'],
    shortDescription: 'نغمة شامية دمشقية دافئة ومعبرة كما في الدراما السورية والدوبلاج الاحترافي والقصص الإنسانية.',
    quickPreviewText: 'يا مية أهلا وسهلا فيكم، هون الصوت بيطلع دافي وطبيعي باللهجة الشامية الحلوة متل ما بتحبوها تماماً.',
    quickPreviewNarratorId: 'sy_ghassan_drama',
    accentColor: 'from-violet-500 to-purple-600',
    avatarMotif: 'jasmine',
  },
  {
    id: 'iraqi',
    name: 'اللهجة العراقية',
    badge: 'بغدادية أصيلة',
    countryCode: 'العراق',
    defaultDialect: 'iraqi',
    region: 'gulf',
    subDialects: ['iraqi'],
    shortDescription: 'أصالة اللهجة العراقية البغدادية بمخارج حروفها المميزة (الگاف والچيم) وشجنها الدرامي والوثائقي العميق.',
    quickPreviewText: 'كل الهلا بيكم باستوديو فويس أوفر، صوت عراقي بغدادي أصيل وواضح يوصل الفكرة بكل دفء وإتقان.',
    quickPreviewNarratorId: 'iq_haider_doc',
    accentColor: 'from-amber-500 to-orange-600',
    avatarMotif: 'tigris',
  },
  {
    id: 'yemeni',
    name: 'اللهجة اليمنية',
    badge: 'صنعانية وعدنية',
    countryCode: 'اليمن',
    defaultDialect: 'yemeni',
    region: 'gulf',
    subDialects: ['yemeni'],
    shortDescription: 'نطق يمني عريق واضح المخارج، يجمع بين رصانة اللهجة الصنعانية وحيوية اللهجة العدنية في السرد والإعلان.',
    quickPreviewText: 'حياكم الله وبياكم، نسمعكم أحلى تعليق صوتي باللهجة اليمنية الأصيلة بنبرة صافية ومخارج حروف متقنة.',
    quickPreviewNarratorId: 'ye_hamza_doc',
    accentColor: 'from-rose-500 to-red-600',
    avatarMotif: 'sanaa_tower',
  },
  {
    id: 'lebanese',
    name: 'اللهجة اللبنانية',
    badge: 'بيروتية إعلامية',
    countryCode: 'لبنان',
    defaultDialect: 'lebanese',
    region: 'levant',
    subDialects: ['lebanese'],
    shortDescription: 'أناقة وانسيابية اللهجة اللبنانية البيروتية بإيقاعها الموسيقي الجذاب، مثالية للإعلانات التجارية والبرامج الحوارية.',
    quickPreviewText: 'أهلا وسهلا فيكن باستوديو فويس أوفر، صوت لبناني واضح وأنيق بيعطي إعلاناتكن ومشاريعكن لمسة احترافية مميزة.',
    quickPreviewNarratorId: 'lb_nadine_ad',
    accentColor: 'from-pink-500 to-fuchsia-600',
    avatarMotif: 'cedar',
  },
  {
    id: 'moroccan',
    name: 'اللهجة المغربية',
    badge: 'الدارجة المغاربية',
    countryCode: 'المغرب',
    defaultDialect: 'moroccan',
    region: 'maghreb',
    subDialects: ['moroccan', 'algerian', 'tunisian', 'libyan', 'sudanese'],
    shortDescription: 'الدارجة المغربية والمغاربية بإيقاعها الحيوي السريع ونطقها الطبيعي الأصيل للمحتوى الإعلاني والرقمي.',
    quickPreviewText: 'مرحبا بكم معانا في استوديو فويس أوفر، الصوت هنا كايخرج بالدارجة المغربية واضح وطبيعي كيف ما بغيتو.',
    quickPreviewNarratorId: 'ma_youssef_ad',
    accentColor: 'from-indigo-500 to-blue-700',
    avatarMotif: 'zellige',
  },
  {
    id: 'gulf',
    name: 'اللهجة الخليجية',
    badge: 'إماراتية وكويتية وقطرية',
    countryCode: 'الخليج',
    defaultDialect: 'emirati',
    region: 'gulf',
    subDialects: ['emirati', 'kuwaiti', 'qatari', 'bahraini', 'omani'],
    shortDescription: 'نبرة خليجية فخمة (إماراتية، كويتية، قطرية، بحرينية، عُمانية) تناسب المشاريع المؤسسية والدراما الخليجية.',
    quickPreviewText: 'يا مرحبا الساع في استوديو فويس أوفر، تعليق صوتي خليجي رصين وواضح يناسب أرقى الإعلانات والأعمال الوثائقية.',
    quickPreviewNarratorId: 'ae_rashed_doc',
    accentColor: 'from-sky-500 to-indigo-600',
    avatarMotif: 'dhow_pearl',
  },
  {
    id: 'fusha',
    name: 'العربية الفصحى',
    badge: 'وثائقي وأدبي وإخباري',
    countryCode: 'الفصحى',
    defaultDialect: 'fusha_news',
    region: 'fusha',
    subDialects: ['fusha', 'fusha_news', 'white_arabic_podcast', 'commercial_promo_arabic'],
    shortDescription: 'فصحى إعلامية ووثائقية وأدبية رصينة بمخارج حروف متقنة ووقف سليم بالسكون للكتب الصوتية والأفلام الوثائقية.',
    quickPreviewText: 'مرحباً بكم في استوديو فويس أوفر، حيث يجتمع البيان العربي الفصيح مع الأداء الصوتي البشري المتقن.',
    quickPreviewNarratorId: 'ar_majed_doc',
    accentColor: 'from-purple-500 to-indigo-600',
    avatarMotif: 'arabesque',
  },
];

// ============================================================================
// Step 2: Narrator Catalog — 24 Egyptian Narrators + Dedicated Regional Narrators
// Every narrator has a locked fixedPersonaPrompt, pitch/tempo calibration, tags, and 2-sentence bio
// ============================================================================
export const STUDIO_VO_NARRATORS: StudioVONarrator[] = [
  // ==================== 1 to 24: اللهجة المصرية (24 معلقاً) ====================
  {
    id: 'eg_tarek_doc',
    name: 'طارق المنشاوي',
    title: 'معلق وثائقي وإعلامي رخيم',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'tarek',
    geminiVoice: 'Charon',
    targetPitchHz: 128,
    pitchDetuneCents: -25,
    formantShiftCents: -15,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 3, mid: 1, treble: 1 },
    tags: ['وثائقي', 'إعلاني', 'رجالي'],
    description: 'صوت رجالي باريتون جهوري دافئ يتميز بالوقار والوضوح العالي في مخارج الحروف المصرية. مثالي للأفلام الوثائقية، الإعلانات المؤسسية الكبرى، والتقارير الإعلامية.',
    sampleText: 'في كل زاوية من شوارع القاهرة حكاية طويلة، وتاريخ بيتكتب من جديد كل يوم بصوت الناس.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "طارق المنشاوي": رجل مصري في الـ 36 من عمره، طبقة باريتون دافئة ورخيمة (128Hz)، إيقاع متزن وواثق، مخارج حروف قاهرية واضحة تماماً بدون أي تفخيم مصطنع.',
  },
  {
    id: 'eg_aser_youth',
    name: 'آسر عبد الرحمن',
    title: 'صوت شبابي إعلاني عصري',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'aser',
    geminiVoice: 'Charon',
    targetPitchHz: 148,
    pitchDetuneCents: 15,
    formantShiftCents: 10,
    defaultSpeed: 1,
    defaultTone: 'excited',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['إعلاني', 'شبابي', 'رجالي'],
    description: 'نبرة شبابية مصرية مفعمة بالحيوية والحماس والانطلاق العصري. الخيار الأول لإعلانات التطبيقات، السوشيال ميديا، والمحتوى الشبابي السريع.',
    sampleText: 'فرصتك الحقيقية بتبدأ النهاردة! خطوة واحدة هتغير طريقة شغلك وحياتك للأبد.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "آسر عبد الرحمن": شاب مصري 23 سنة، صوت رجالي شاب مشرق وحيوي (148Hz)، إيقاع نشيط وعفوي بلهجة قاهرية شبابية صافية.',
  },
  {
    id: 'eg_sara_ad',
    name: 'سارة الشافعي',
    title: 'معلقة إعلانات وسرد ناعم',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'sara',
    geminiVoice: 'Aoede',
    targetPitchHz: 225,
    pitchDetuneCents: 10,
    formantShiftCents: 10,
    defaultSpeed: 1,
    defaultTone: 'happy',
    eqPreset: { bass: 0, mid: 2, treble: 2 },
    tags: ['إعلاني', 'شبابي', 'نسائي'],
    description: 'صوت أنثوي مصري مشرق وعفوي يجمع بين الرقة والجاذبية الإعلانية الفورية. يناسب إعلانات العلامات التجارية، العناية والجمال، والرد الآلي الاحترافي.',
    sampleText: 'عشان كل لحظة حلوة تستاهل تفضل فاكراها، صممنا لك تجربة جديدة كلياً بتهتم بأدق تفاصيلك.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "سارة الشافعي": شابة مصرية 24 سنة، صوت أنثوي ناعم ومشرق (225Hz)، ابتسامة مسموعة في النبرة، وإلقاء قاهري سلس وطبيعي.',
  },
  {
    id: 'eg_khadija_drama',
    name: 'خديجة الراوي',
    title: 'راوية درامية وكتب صوتية',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'khadija',
    geminiVoice: 'Kore',
    targetPitchHz: 188,
    pitchDetuneCents: -10,
    formantShiftCents: -10,
    defaultSpeed: 1,
    defaultTone: 'nostalgic',
    eqPreset: { bass: 2, mid: 2, treble: 1 },
    tags: ['درامي', 'وثائقي', 'نسائي'],
    description: 'خامة صوتية نسائية ناضجة ودافئة تبعث على الطمأنينة والعمق الشعوري. مثالية لسرد الروايات، الكتب الصوتية، والأفلام الوثائقية الإنسانية.',
    sampleText: 'ساعات كلمة واحدة بتقدر تفتح أبواب كنا فاكرين إنها اتقفلت من سنين طويلة.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "خديجة الراوي": امرأة مصرية ناضجة 39 سنة، طبقة ألتو دافئة ومتزنة (188Hz)، إلقاء روائي هادئ وعميق الإحساس.',
  },
  {
    id: 'eg_mahmoud_elder',
    name: 'الجد محمود الحكيم',
    title: 'سرد تراثي وشخصية الأب والجد',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'grandpa_mahmoud',
    geminiVoice: 'Fenrir',
    targetPitchHz: 105,
    pitchDetuneCents: -45,
    formantShiftCents: -30,
    defaultSpeed: 0.75,
    defaultTone: 'kind',
    eqPreset: { bass: 3, mid: 1, treble: -1 },
    tags: ['درامي', 'كبير السن', 'رجالي'],
    description: 'صوت رجل مصري مسن يفيض بالحكمة والحنان والوقار وتجارب السنين. لا غنى عنه في الحكايات الشعبية، الدراما العائلية، والأدوار التاريخية.',
    sampleText: 'اسمع مني يا ابني، اللي يزرع الخير في طريق الناس لازم يلاقي النور مستنيه آخر الطريق.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "الجد محمود": رجل مصري مسن 70 سنة، صوت عميق ووقور وبطيء الإيقاع قليلاً (105Hz)، نبرة أبوية حنونة وحكيمة.',
  },
  {
    id: 'eg_sameh_doc',
    name: 'د. سامح الكيلاني',
    title: 'سرد علمي ووثائقي وأكاديمي',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'dr_sameh',
    geminiVoice: 'Fenrir',
    targetPitchHz: 116,
    pitchDetuneCents: -20,
    formantShiftCents: -15,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 3, mid: 2, treble: 1 },
    tags: ['وثائقي', 'كبير السن', 'رجالي'],
    description: 'نبرة أكاديمية رصينة وعميقة توحي بالثقة المطلقة والمعرفة الواسعة. مثالي للمحتوى الطبي، العلمي، التاريخي، والكتب الفكرية.',
    sampleText: 'الدراسات الحديثة بتأكد إن العقل البشري بيقدر يعيد تشكيل نفسه مع كل تجربة جديدة بنمر بيها.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "د. سامح الكيلاني": رجل مصري أكاديمي 52 سنة، طبقة جهورية هادئة ومثقفة (116Hz)، إيقاع متأنٍ وواضح.',
  },
  {
    id: 'eg_layla_broadcast',
    name: 'ليلى عزت',
    title: 'إلقاء إذاعي ووثائقي محترف',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'layla',
    geminiVoice: 'Kore',
    targetPitchHz: 196,
    pitchDetuneCents: 0,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['وثائقي', 'إعلاني', 'نسائي'],
    description: 'صوت إذاعي مصري متزن يتميز بنقاء مخارج الحروف والقدرة على التلوين بين الرسمي والودود. مناسب للتقارير الإخبارية والعروض التقديمية للشركات.',
    sampleText: 'أهلاً بحضراتكم في تغطية خاصة لأهم الأحداث والمشاريع اللي بتغير ملامح المستقبل في مصر.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "ليلى عزت": مذيعة مصرية 30 سنة، طبقة متوسطة صافية (196Hz)، انضباط إذاعي احترافي ووضوح تام في النطق.',
  },
  {
    id: 'eg_omar_child',
    name: 'عمر الصغير',
    title: 'صوت طفولي مرح للقصص والإعلانات',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'omar',
    geminiVoice: 'Puck',
    targetPitchHz: 268,
    pitchDetuneCents: 65,
    formantShiftCents: 45,
    defaultSpeed: 1,
    defaultTone: 'happy',
    eqPreset: { bass: -2, mid: 2, treble: 3 },
    tags: ['طفل', 'إعلاني', 'درامي'],
    description: 'صوت طفل مصري ذكي ومرح مفعم بالفضول والبهجة والحركة. مثالي لإعلانات منتجات الأطفال، الكرتون، والقصص التعليمية المصورة.',
    sampleText: 'ماما! شوفي أنا رسمت إيه النهاردة في المدرسة، الكل سقف لي وكان يوم جميل أوي!',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية الطفل "عمر": ولد مصري 8 سنوات، طبقة طفولية مشرقة ومرحة (268Hz)، عفوية وحيوية عالية.',
  },
  {
    id: 'eg_mariam_child',
    name: 'مريم الصغيرة',
    title: 'صوت طفلة بريئة لحكايات الأطفال',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'mariam',
    geminiVoice: 'Puck',
    targetPitchHz: 278,
    pitchDetuneCents: 80,
    formantShiftCents: 55,
    defaultSpeed: 1,
    defaultTone: 'kind',
    eqPreset: { bass: -2, mid: 2, treble: 3 },
    tags: ['طفل', 'درامي', 'نسائي'],
    description: 'صوت طفلة مصرية رقيقة وبريئة يجذب المستمع بعفويته ولطفه. رائع لأغاني وقصص قبل النوم، تطبيقات التعليم، والدبلجة الكرتونية.',
    sampleText: 'كان يا ما كان، كان فيه عصفورة صغيرة بتحب تطير فوق الشجر وتغني للشمس كل صباح.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية الطفلة "مريم": بنت مصرية 7 سنوات، طبقة طفولية ناعمة ورقيقة (278Hz)، نبرة بريئة ولطيفة.',
  },
  {
    id: 'eg_karem_cinema',
    name: 'كريم الدمنهوري',
    title: 'صوت تريلرات سينمائية وتشويق',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'forties_male',
    geminiVoice: 'Fenrir',
    targetPitchHz: 112,
    pitchDetuneCents: -30,
    formantShiftCents: -20,
    defaultSpeed: 1,
    defaultTone: 'scary',
    eqPreset: { bass: 4, mid: 1, treble: 1 },
    tags: ['درامي', 'إعلاني', 'رجالي'],
    description: 'خامة سينمائية عميقة ذات حضور طاغٍ تناسب البروموهات التشويقية وأفلام الإثارة. يمنح النصوص الدرامية والإعلانية هيبة وتشويقاً فورياً.',
    sampleText: 'لما الحقيقة بتستخبى ورا ألف باب مقفول.. مبيفضلش غير صوت واحد يقدر يكسر الصمت.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "كريم الدمنهوري": رجل مصري 42 سنة، طبقة باص-باريتون سينمائية عميقة (112Hz)، إلقاء مشوق وحازم.',
  },
  {
    id: 'eg_nour_podcast',
    name: 'نور الهدى',
    title: 'صوت بودكاست وحكي شبابي دافئ',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'young_woman',
    geminiVoice: 'Aoede',
    targetPitchHz: 214,
    pitchDetuneCents: -5,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 1, mid: 2, treble: 1 },
    tags: ['وثائقي', 'شبابي', 'نسائي'],
    description: 'نبرة حوارية قريبة من القلب تشبه حديث صديقة مثقفة في جلسة هادئة. مثالية للبودكاست، المحتوى النفسي والثقافي، والقصص الواقعية.',
    sampleText: 'أوقات كتير بننسى إن الراحة الحقيقية مش في السرعة، لكن في إننا نوقف لحظة ونسمع نفسنا.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "نور الهدى": شابة مصرية 26 سنة، صوت دافئ وحميمي قريب من الميكروفون (214Hz)، إلقاء بودكاست طبيعي.',
  },
  {
    id: 'eg_hassan_shaabi',
    name: 'المعلم حسن البلدي',
    title: 'أداء شعبي وحارة مصرية أصيلة',
    dialectCardId: 'egypt',
    defaultDialect: 'shaabi_hawari',
    personaId: 'criminal_male',
    geminiVoice: 'Fenrir',
    targetPitchHz: 118,
    pitchDetuneCents: -25,
    formantShiftCents: -15,
    defaultSpeed: 1,
    defaultTone: 'commanding',
    eqPreset: { bass: 3, mid: 2, treble: 0 },
    tags: ['درامي', 'رجالي', 'كبير السن'],
    description: 'صوت ابن البلد المصري الأصيل بنبرة الحارة الشعبية القوية والكاريزما الحاضرة. مصمم للمشاهد الدرامية الشعبية، الحوارات الواقعية، والإعلانات ذات الطابع البلدي.',
    sampleText: 'اسمع يا صاحبي، الأصول مابتتجزأش، وكلمة الجدع في حارتنا عقد مابيتكسرش أبداً.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "المعلم حسن البلدي": رجل مصري شعبي 45 سنة، صوت جهوري خشن قليلاً بلهجة أولاد البلد الأصيلة (118Hz)، حضور قوي.',
  },
  {
    id: 'eg_bakr_saidi',
    name: 'الشيخ بكر القناوي',
    title: 'أداء صعيدي أصيل وجهوري',
    dialectCardId: 'egypt',
    defaultDialect: 'saidi',
    personaId: 'forties_male',
    geminiVoice: 'Fenrir',
    targetPitchHz: 114,
    pitchDetuneCents: -30,
    formantShiftCents: -20,
    defaultSpeed: 1,
    defaultTone: 'proud',
    eqPreset: { bass: 3, mid: 2, treble: 1 },
    tags: ['درامي', 'وثائقي', 'رجالي'],
    description: 'نبرة صعيدية مصرية أصيلة تحمل الشموخ، الهيبة، وعمق مخارج الحروف الصعيدية. مثالية للدراما الصعيدية، السرد التراثي، والوثائقيات الإقليمية.',
    sampleText: 'أرض الصعيد الطيبة بتعرف أهلها، والكلمة عندنا ليها ميزان مايميلش مهما جار الزمان.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "بكر القناوي": رجل صعيدي مصري 48 سنة، صوت جهوري مهيب بلهجة صعيدية متقنة (114Hz)، إيقاع راسخ.',
  },
  {
    id: 'eg_marwan_alex',
    name: 'مروان الإسكندراني',
    title: 'إلقاء إسكندراني حيوي وسريع',
    dialectCardId: 'egypt',
    defaultDialect: 'alexandrian',
    personaId: 'young_man',
    geminiVoice: 'Charon',
    targetPitchHz: 146,
    pitchDetuneCents: 10,
    formantShiftCents: 5,
    defaultSpeed: 1.25,
    defaultTone: 'happy',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['إعلاني', 'شبابي', 'رجالي'],
    description: 'صوت شبابي بروح إسكندرية الساحلية، سريع البديهة، خفيف الظل، ومليء بالطاقة الإيجابية. رائع للإعلانات التجارية، الاسكتشات، ومحتوى السفر والمطاعم.',
    sampleText: 'يا باشا هوا بحري في إسكندرية يرد الروح، تعالى بس نشرب قهوتنا ع البحر وأنا أحكيلك كل حاجة!',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "مروان الإسكندراني": شاب إسكندراني 25 سنة، نبرة ساحلية حيوية ومبهجة (146Hz)، إيقاع رشيق.',
  },
  {
    id: 'eg_salma_story',
    name: 'سلمى الحكّاءة',
    title: 'سرد قصصي وروائي ساحر',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'forties_female',
    geminiVoice: 'Kore',
    targetPitchHz: 192,
    pitchDetuneCents: -5,
    formantShiftCents: -5,
    defaultSpeed: 1,
    defaultTone: 'romantic',
    eqPreset: { bass: 2, mid: 2, treble: 1 },
    tags: ['درامي', 'نسائي'],
    description: 'صوت دافئ حالم يمتلك قدرة عالية على رسم المشاهد والانفعالات في خيال المستمع. مصمم خصيصاً للروايات الصوتية، القصص العاطفية، والسرد الأدبي.',
    sampleText: 'كان المطر بيخبط على شباك الأوضة بهدوء، وهي ماسكة الجواب القديم وبتقرأ سطوره كأنها أول مرة.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "سلمى الحكّاءة": راوية مصرية 34 سنة، صوت دافئ شاعري وحساس (192Hz)، تلوين صوتي ناعم بين السرد والمشاعر.',
  },
  {
    id: 'eg_yassin_promo',
    name: 'ياسين فؤاد',
    title: 'معلق إعلانات تجارية حماسية',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'male',
    geminiVoice: 'Charon',
    targetPitchHz: 136,
    pitchDetuneCents: 0,
    formantShiftCents: 0,
    defaultSpeed: 1.25,
    defaultTone: 'excited',
    eqPreset: { bass: 2, mid: 2, treble: 3 },
    tags: ['إعلاني', 'رجالي', 'شبابي'],
    description: 'نبرة إعلانية حاسمة ومقنعة تخطف انتباه المستمع منذ الثانية الأولى. مثالي للعروض الترويجية، إعلانات التلفزيون والراديو، وحملات المبيعات.',
    sampleText: 'العرض الكبير بدأ دلوقتي! خصومات حقيقية وتوصيل لحد باب بيتك في أسرع وقت.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "ياسين فؤاد": معلق إعلاني مصري 31 سنة، صوت واضح ومشرق وحماسي (136Hz)، مخارج حروف حادة ونقية.',
  },
  {
    id: 'eg_farida_corp',
    name: 'فريدة منصور',
    title: 'صوت مؤسسي وتعليم إلكتروني',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'female',
    geminiVoice: 'Kore',
    targetPitchHz: 202,
    pitchDetuneCents: 5,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['وثائقي', 'إعلاني', 'نسائي'],
    description: 'إلقاء احترافي منظم وواضح يجمع بين اللباقة والرصانة المؤسسية. الخيار الأمثل لفيديوهات التدريب، المقررات التعليمية، وعروض الشركات.',
    sampleText: 'في الوحدة التعليمية دي، هنتعرف مع بعض خطوة بخطوة على أهم مهارات إدارة المشاريع الحديثة.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "فريدة منصور": مدربة ومعلقة مصرية 33 سنة، صوت صافٍ ومتزن (202Hz)، شرح واضح ومريح للأذن.',
  },
  {
    id: 'eg_adham_thriller',
    name: 'أدهم الصياد',
    title: 'تمثيل درامي، غموض، ورعب نفسي',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'criminal_male',
    geminiVoice: 'Fenrir',
    targetPitchHz: 108,
    pitchDetuneCents: -40,
    formantShiftCents: -25,
    defaultSpeed: 0.75,
    defaultTone: 'whispering',
    eqPreset: { bass: 4, mid: 1, treble: 0 },
    tags: ['درامي', 'رجالي'],
    description: 'صوت خفيض غامض يتقن الهمس الدرامي والتوتر النفسي المشوق. مثالي لقصص الغموض والجريمة، الروايات البوليسية، والمشاهد الليلية.',
    sampleText: 'الخطوات كانت بتقرب من الباب ببطء.. والساعة على الحيطة وقفت عند نص الليل بالظبط.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "أدهم الصياد": ممثل صوتي درامي مصري 38 سنة، طبقة عميقة خفيضة وغامضة (108Hz)، تحكم عالٍ في الأنفاس والوقفات.',
  },
  {
    id: 'eg_hana_social',
    name: 'هنا الزيني',
    title: 'صوت ريلز وتيك توك ومحتوى رقمي',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'young_woman',
    geminiVoice: 'Aoede',
    targetPitchHz: 232,
    pitchDetuneCents: 20,
    formantShiftCents: 15,
    defaultSpeed: 1.25,
    defaultTone: 'excited',
    eqPreset: { bass: 0, mid: 2, treble: 3 },
    tags: ['إعلاني', 'شبابي', 'نسائي'],
    description: 'صوت بناتي عصري سريع وعفوي يناسب إيقاع الفيديوهات القصيرة والريلز. يمنح المحتوى الرقمي والمراجعات طابعاً حيوياً غير متكلف.',
    sampleText: 'جماعة لازم تشوفوا المكان ده! التجربة هناك كانت فوق الخيال وكل تفصيلة معمولة بحب.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "هنا الزيني": صانعة محتوى مصرية 21 سنة، صوت شبابي أنثوي مشرق وسريع الإيقاع (232Hz)، عفوية تامة.',
  },
  {
    id: 'eg_sherif_sports',
    name: 'شريف الكابتن',
    title: 'تعليق رياضي وحماسي عالي الطاقة',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'young_man',
    geminiVoice: 'Charon',
    targetPitchHz: 142,
    pitchDetuneCents: 5,
    formantShiftCents: 5,
    defaultSpeed: 1.25,
    defaultTone: 'excited',
    eqPreset: { bass: 2, mid: 3, treble: 2 },
    tags: ['إعلاني', 'رجالي', 'شبابي'],
    description: 'طاقة صوتية عالية وحضور حماسي يشعل الأجواء في التقارير الرياضية والإعلانات التنافسية. يتميز بسرعة الإلقاء مع الحفاظ على وضوح كل كلمة.',
    sampleText: 'لحظة حاسمة في الدقيقة الأخيرة، والجمهور كله واقف على رجليه مستني هدف البطولة!',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "شريف الكابتن": معلق رياضي وإعلاني مصري 32 سنة، صوت قوي وحماسي عالي الطاقة (142Hz).',
  },
  {
    id: 'eg_amina_grandma',
    name: 'تيتة أمينة',
    title: 'صوت الجدة المصرية الدافئة والحكايات',
    dialectCardId: 'egypt',
    defaultDialect: 'fallahi',
    personaId: 'forties_female',
    geminiVoice: 'Kore',
    targetPitchHz: 174,
    pitchDetuneCents: -25,
    formantShiftCents: -20,
    defaultSpeed: 0.75,
    defaultTone: 'kind',
    eqPreset: { bass: 2, mid: 2, treble: -1 },
    tags: ['درامي', 'كبير السن', 'نسائي'],
    description: 'نبرة أمومة وحنان ريفي مصري أصيل يذكرنا بحكايات الجدات الدافئة. مثالية للقصص التراثية، الدراما الاجتماعية، والإعلانات العائلية.',
    sampleText: 'ربنا يجبر بخاطرك يا ضنايا ويجعل طريقك كله خير وبركة مطرح ما تروح.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "تيتة أمينة": سيدة مصرية مسنة حنونة 64 سنة، صوت دافئ وبطيء بمسحة ريفية طيبة (174Hz).',
  },
  {
    id: 'eg_ziad_tech',
    name: 'زياد التقني',
    title: 'شروحات تقنية ومراجعات ذكية',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'aser',
    geminiVoice: 'Charon',
    targetPitchHz: 140,
    pitchDetuneCents: 0,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['وثائقي', 'إعلاني', 'شبابي', 'رجالي'],
    description: 'أسلوب ذكي ومرتب في تقديم المعلومة التقنية والعلمية بدون ملل. مثالي لقنوات اليوتيوب التقنية، شروحات البرامج، والبودكاست المعرفي.',
    sampleText: 'النهاردة هنقارن بين أهم المميزات الجديدة بشكل عملي، عشان تختار الجهاز الأنسب لاستخدامك.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "زياد التقني": شاب مصري 27 سنة، صوت واضح ومقنع ومتزن الإيقاع (140Hz)، نبرة معرفية سلسة.',
  },
  {
    id: 'eg_dalila_mystery',
    name: 'دليلة الغامضة',
    title: 'أداء درامي حاد وشخصيات مركبة',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'criminal_female',
    geminiVoice: 'Kore',
    targetPitchHz: 178,
    pitchDetuneCents: -20,
    formantShiftCents: -15,
    defaultSpeed: 1,
    defaultTone: 'sarcastic',
    eqPreset: { bass: 2, mid: 2, treble: 1 },
    tags: ['درامي', 'نسائي'],
    description: 'خامة صوتية نسائية قوية وحادة تتقن أدوار الغموض، السخرية الدرامية، والشخصيات القيادية في الروايات والمسلسلات الإذاعية.',
    sampleText: 'كنت فاكرة إنك أذكى من كده بكتير.. بس واضح إن اللعبة دي أكبر من حساباتك.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "دليلة": ممثلة صوتية درامية مصرية 35 سنة، طبقة ألتو عميقة وواثقة وحادة النبرة (178Hz).',
  },
  {
    id: 'eg_fady_comedy',
    name: 'فادي الكوميديان',
    title: 'أداء كوميدي ساخر واسكتشات',
    dialectCardId: 'egypt',
    defaultDialect: 'cairo',
    personaId: 'young_man',
    geminiVoice: 'Puck',
    targetPitchHz: 158,
    pitchDetuneCents: 20,
    formantShiftCents: 15,
    defaultSpeed: 1,
    defaultTone: 'sarcastic',
    eqPreset: { bass: 0, mid: 3, treble: 2 },
    tags: ['درامي', 'إعلاني', 'شبابي', 'رجالي'],
    description: 'نبرة مصرية خفيفة الظل تتقن التوقيت الكوميدي والمفارقات الساخرة بأسلوب طبيعي. رائعة للإعلانات الفكاهية، الرسوم المتحركة، والمحتوى الترفيهي.',
    sampleText: 'يعني أنا أصحى ستة الصبح عشان أبدأ الدايت، وفي الآخر ألاقي صينية البشاميل مستنياني في المطبخ؟',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "فادي": شاب مصري كوميدي 28 سنة، صوت معبر وخفيف الظل وسريع التلوين (158Hz).',
  },

  // ==================== اللهجة السعودية ====================
  {
    id: 'sa_nawaf_ad',
    name: 'نواف العتيبي',
    title: 'معلق إعلاني ووثائقي سعودي (نجدي)',
    dialectCardId: 'saudi',
    defaultDialect: 'saudi_najdi',
    personaId: 'tarek',
    geminiVoice: 'Charon',
    targetPitchHz: 126,
    pitchDetuneCents: -15,
    formantShiftCents: -10,
    defaultSpeed: 1,
    defaultTone: 'proud',
    eqPreset: { bass: 3, mid: 2, treble: 1 },
    tags: ['إعلاني', 'وثائقي', 'رجالي'],
    description: 'صوت رجالي سعودي نجدي فخم وواثق يعكس الأصالة والحداثة في آنٍ واحد. مثالي للحملات الوطنية، إعلانات الشركات الكبرى، والأفلام الوثائقية السعودية.',
    sampleText: 'من قلب الرياض ننطلق بطموح يعانق السحاب، ونبني مستقبلنا بأيدينا خطوة ورا خطوة.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "نواف العتيبي": معلق سعودي نجدي 34 سنة، صوت رجالي جهوري دافئ (126Hz)، مخارج حروف نجدية أصيلة ومتزنة.',
  },
  {
    id: 'sa_reem_hijazi',
    name: 'ريم الحجازي',
    title: 'صوت إعلاني وسردي حجازي دافئ',
    dialectCardId: 'saudi',
    defaultDialect: 'saudi_hijazi',
    personaId: 'sara',
    geminiVoice: 'Aoede',
    targetPitchHz: 218,
    pitchDetuneCents: 5,
    formantShiftCents: 5,
    defaultSpeed: 1,
    defaultTone: 'happy',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['إعلاني', 'شبابي', 'نسائي'],
    description: 'نبرة سعودية حجازية عذبة ومشرقة تضفي ألفة وحيوية على الإعلانات والمحتوى الرقمي. تناسب قطاعات الضيافة، السياحة، والبودكاست الاجتماعي.',
    sampleText: 'يا هلا والله، نورتونا في جدة غير، حيث البحر والقهوة الطيبة والحكايات اللي ما تنتهي.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "ريم الحجازي": شابة سعودية حجازية 26 سنة، صوت أنثوي عذب ومشرق (218Hz) بلكنة أهل جدة والحجاز.',
  },
  {
    id: 'sa_faisal_drama',
    name: 'فيصل الدوسري',
    title: 'سرد درامي وتراثي سعودي عميق',
    dialectCardId: 'saudi',
    defaultDialect: 'saudi_najdi',
    personaId: 'grandpa_mahmoud',
    geminiVoice: 'Fenrir',
    targetPitchHz: 110,
    pitchDetuneCents: -35,
    formantShiftCents: -20,
    defaultSpeed: 0.75,
    defaultTone: 'calm',
    eqPreset: { bass: 4, mid: 1, treble: 0 },
    tags: ['درامي', 'وثائقي', 'كبير السن', 'رجالي'],
    description: 'خامة صوتية سعودية عميقة ووقورة تلائم القصص التاريخية والمجالس التراثية والسرد الملحمي. يمتاز بالهدوء والرزانة ووضوح النطق.',
    sampleText: 'تاريخنا محفور في رمال الصحراء، والوفاء والكرم طبع توارثناه أباً عن جد.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "فيصل الدوسري": رجل سعودي وقور 55 سنة، طبقة عميقة رزينة (110Hz)، إلقاء نجدي تراثي أصيل.',
  },

  // ==================== اللهجة الشامية (سوريا / الأردن / فلسطين) ====================
  {
    id: 'sy_ghassan_drama',
    name: 'غسان الدمشقي',
    title: 'أداء درامي ووثائقي شامي عريق',
    dialectCardId: 'levant',
    defaultDialect: 'syrian_damascus',
    personaId: 'tarek',
    geminiVoice: 'Charon',
    targetPitchHz: 124,
    pitchDetuneCents: -15,
    formantShiftCents: -10,
    defaultSpeed: 1,
    defaultTone: 'nostalgic',
    eqPreset: { bass: 3, mid: 2, treble: 1 },
    tags: ['درامي', 'وثائقي', 'رجالي'],
    description: 'صوت رجالي شامي دمشقي دافئ يحمل عبق الدراما السورية والقدرة العالية على الأداء التمثيلي والدوبلاج. مثالي للروايات، الوثائقيات، والأعمال الدرامية.',
    sampleText: 'الشام يا صديقي مو بس حجار وياسمين، الشام روح بتسكن فيك وين ما سافرت.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "غسان الدمشقي": ممثل ومعلق سوري دمشقي 38 سنة، طبقة باريتون دافئة وحساسة (124Hz) بلهجة شامية أصيلة.',
  },
  {
    id: 'sy_yasmine_levant',
    name: 'ياسمين الشام',
    title: 'سرد روائي ودوبلاج شامي ناعم',
    dialectCardId: 'levant',
    defaultDialect: 'syrian_damascus',
    personaId: 'sara',
    geminiVoice: 'Aoede',
    targetPitchHz: 222,
    pitchDetuneCents: 10,
    formantShiftCents: 5,
    defaultSpeed: 1,
    defaultTone: 'kind',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['درامي', 'إعلاني', 'نسائي', 'شبابي'],
    description: 'صوت أنثوي دمشقي رقيق وعذب يجمع بين شاعرية السرد وحيوية الإعلان. مثالي للدوبلاج، القصص الصوتية، وإعلانات الأسرة والجمال.',
    sampleText: 'يسعد صباحكن بكل خير، ما في أحلى من بداية يوم جديد بابتسامة وكلمة طيبة.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "ياسمين الشام": شابة سورية دمشقية 25 سنة، صوت أنثوي ناعم ورقيق (222Hz) بنغمة شامية طبيعية.',
  },

  // ==================== اللهجة العراقية ====================
  {
    id: 'iq_haider_doc',
    name: 'حيدر البغدادي',
    title: 'معلق وثائقي ودرامي عراقي أصيل',
    dialectCardId: 'iraqi',
    defaultDialect: 'iraqi',
    personaId: 'tarek',
    geminiVoice: 'Fenrir',
    targetPitchHz: 118,
    pitchDetuneCents: -20,
    formantShiftCents: -15,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 3, mid: 2, treble: 1 },
    tags: ['وثائقي', 'درامي', 'رجالي'],
    description: 'صوت رجالي عراقي بغدادي عميق يحمل الشجن والهيبة ووضوح المخارج العراقية الأصيلة. مثالي للوثائقيات التاريخية، السرد القصصي، والإعلانات العراقية.',
    sampleText: 'بغداد تبقى شامخة بأهلها وبدجلة الخير، وكل حكاية بيها إلها طعم ما ينسي.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "حيدر البغدادي": معلق عراقي 37 سنة، صوت جهوري دافئ بلهجة بغدادية أصيلة ومتقنة (118Hz).',
  },
  {
    id: 'iq_zahraa_ad',
    name: 'زهراء الرافدين',
    title: 'صوت إعلاني وسردي عراقي دافئ',
    dialectCardId: 'iraqi',
    defaultDialect: 'iraqi',
    personaId: 'khadija',
    geminiVoice: 'Kore',
    targetPitchHz: 194,
    pitchDetuneCents: 0,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'happy',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['إعلاني', 'نسائي', 'شبابي'],
    description: 'نبرة نسائية عراقية دافئة ومشرقة تمنح الإعلانات والقصص طابعاً حميمياً قريباً من الجمهور العراقي. ممتازة للمحتوى التجاري والثقافي.',
    sampleText: 'كل الهلا بيكم ويانا، اليوم جايبيلكم خدمة جديدة راح تسهل عليكم هواية تفاصيل.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "زهراء الرافدين": معلقة عراقية 28 سنة، صوت أنثوي متزن ودافئ بلهجة بغدادية طبيعية (194Hz).',
  },

  // ==================== اللهجة اليمنية ====================
  {
    id: 'ye_hamza_doc',
    name: 'حمزة الصنعاني',
    title: 'إلقاء يمني أصيل للوثائقيات والسرد',
    dialectCardId: 'yemeni',
    defaultDialect: 'yemeni',
    personaId: 'tarek',
    geminiVoice: 'Charon',
    targetPitchHz: 130,
    pitchDetuneCents: -10,
    formantShiftCents: -5,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 2, mid: 2, treble: 1 },
    tags: ['وثائقي', 'درامي', 'رجالي'],
    description: 'صوت رجالي يمني عريق يتميز بفصاحة المخارج ودفء النبرة الصنعانية والعدنية. مثالي للسرد التراثي، الوثائقيات، والحملات الإعلامية اليمنية.',
    sampleText: 'من أعالي جبال اليمن السعيد وقهوته الأصيلة، نحييكم بأطيب الكلمات وأصدق المشاعر.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "حمزة الصنعاني": معلق يمني 35 سنة، طبقة باريتون صافية بلهجة يمنية أصيلة وواضحة (130Hz).',
  },
  {
    id: 'ye_balqees_story',
    name: 'بلقيس اليمانية',
    title: 'سرد قصصي وإعلاني يمني مشرق',
    dialectCardId: 'yemeni',
    defaultDialect: 'yemeni',
    personaId: 'layla',
    geminiVoice: 'Kore',
    targetPitchHz: 198,
    pitchDetuneCents: 5,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'kind',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['إعلاني', 'وثائقي', 'نسائي'],
    description: 'صوت أنثوي يمني رصين وواضح المخارج يجمع بين الأصالة والاحترافية الإعلامية. مناسب للبرامج الثقافية، الإعلانات، والكتب الصوتية.',
    sampleText: 'أهلاً وسهلاً بكم جميعاً، نسعد بمشاركتكم أجمل القصص والتجارب الملهمة من أرض الحكمة.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "بلقيس اليمانية": معلقة يمنية 29 سنة، صوت أنثوي واضح ودافئ بلهجة يمنية أصيلة (198Hz).',
  },

  // ==================== اللهجة اللبنانية ====================
  {
    id: 'lb_nadine_ad',
    name: 'نادين البيروتية',
    title: 'صوت إعلاني وإعلامي لبناني أنيق',
    dialectCardId: 'lebanese',
    defaultDialect: 'lebanese',
    personaId: 'sara',
    geminiVoice: 'Aoede',
    targetPitchHz: 226,
    pitchDetuneCents: 15,
    formantShiftCents: 10,
    defaultSpeed: 1,
    defaultTone: 'happy',
    eqPreset: { bass: 0, mid: 2, treble: 3 },
    tags: ['إعلاني', 'شبابي', 'نسائي'],
    description: 'نبرة لبنانية بيروتية أنيقة ومفعمة بالحيوية والجاذبية الإعلامية. مثالية لإعلانات الموضة، السياحة، البرامج الترفيهية، والعلامات الفاخرة.',
    sampleText: 'كل تفصيلة صغيرة بتصنع فرق كبير، كرمال هيك اخترنالكن الأفضل دائماً.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "نادين البيروتية": معلقة إعلانية لبنانية 26 سنة، صوت أنثوي أنيق وموسيقي الإيقاع بلهجة بيروتية طبيعية (226Hz).',
  },
  {
    id: 'lb_جاد_podcast',
    name: 'جاد خوري',
    title: 'معلق بودكاست وإعلانات لبناني',
    dialectCardId: 'lebanese',
    defaultDialect: 'lebanese',
    personaId: 'aser',
    geminiVoice: 'Charon',
    targetPitchHz: 142,
    pitchDetuneCents: 5,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 2, mid: 2, treble: 2 },
    tags: ['إعلاني', 'وثائقي', 'شبابي', 'رجالي'],
    description: 'صوت رجالي لبناني عصري يجمع بين الدفء الحواري والأناقة الإذاعية. ممتاز للبودكاست، الإعلانات التجارية، والحوارات الإعلامية.',
    sampleText: 'أهلا فيكن بحلقة جديدة، اليوم رح نحكي عن أفكار بتغير نظرتنا للإبداع والعمل.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "جاد خوري": إعلامي لبناني 30 سنة، صوت رجالي عصري وسلس بلهجة لبنانية أصيلة (142Hz).',
  },

  // ==================== اللهجة المغربية ====================
  {
    id: 'ma_youssef_ad',
    name: 'يوسف المراكشي',
    title: 'تعليق إعلاني وشبابي بالدارجة المغربية',
    dialectCardId: 'moroccan',
    defaultDialect: 'moroccan',
    personaId: 'aser',
    geminiVoice: 'Charon',
    targetPitchHz: 144,
    pitchDetuneCents: 10,
    formantShiftCents: 5,
    defaultSpeed: 1,
    defaultTone: 'excited',
    eqPreset: { bass: 2, mid: 2, treble: 2 },
    tags: ['إعلاني', 'شبابي', 'رجالي'],
    description: 'نبرة مغربية حيوية وصادقة بالدارجة المغربية الأصيلة دون أي تكلف. مثالية للحملات الإعلانية في المغرب، المحتوى الشبابي، والبودكاست.',
    sampleText: 'مرحبا بكم الخوت! اليوم غادي نكتاشفو جميع تجربة جديدة غادي تعجبكم بزاف.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "يوسف المراكشي": شاب مغربي 27 سنة، صوت حيوي وواضح بالدارجة المغربية الأصيلة (144Hz).',
  },
  {
    id: 'ma_kenza_story',
    name: 'كنزة الفاسية',
    title: 'سرد وإعلانات بالدارجة المغربية الأنيقة',
    dialectCardId: 'moroccan',
    defaultDialect: 'moroccan',
    personaId: 'sara',
    geminiVoice: 'Aoede',
    targetPitchHz: 220,
    pitchDetuneCents: 5,
    formantShiftCents: 5,
    defaultSpeed: 1,
    defaultTone: 'happy',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['إعلاني', 'درامي', 'نسائي'],
    description: 'صوت أنثوي مغربي رقيق وواضح يجمع بين عذوبة الدارجة المغربية والاحترافية الإعلانية. رائع للقصص، الإعلانات، والتطبيقات الذكية.',
    sampleText: 'كل نهار هو فرصة جديدة باش نحققو أحلامنا ونعيشو لحظات زوينة مع اللي كنبغيو.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "كنزة الفاسية": شابة مغربية 25 سنة، صوت أنثوي عذب بالدارجة المغربية المتقنة (220Hz).',
  },

  // ==================== اللهجة الخليجية (الإمارات / الكويت / قطر / عُمان / البحرين) ====================
  {
    id: 'ae_rashed_doc',
    name: 'راشد المهيري',
    title: 'صوت مؤسسي ووثائقي إماراتي خليجي',
    dialectCardId: 'gulf',
    defaultDialect: 'emirati',
    personaId: 'tarek',
    geminiVoice: 'Charon',
    targetPitchHz: 125,
    pitchDetuneCents: -15,
    formantShiftCents: -10,
    defaultSpeed: 1,
    defaultTone: 'proud',
    eqPreset: { bass: 3, mid: 2, treble: 1 },
    tags: ['وثائقي', 'إعلاني', 'رجالي'],
    description: 'نبرة خليجية إماراتية رصينة وفخمة تعكس الثقة والريادة في المشاريع الحكومية والتجارية. ممتاز للأفلام الوثائقية، الإعلانات المؤسسية، والفعاليات الكبرى.',
    sampleText: 'يا مرحبا الساع في دار زايد، حيث يلتقي التراث الأصيل بصناعة المستقبل.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "راشد المهيري": معلق إماراتي خليجي 36 سنة، طبقة باريتون فخمة وواضحة بلهجة إماراتية أصيلة (125Hz).',
  },
  {
    id: 'kw_maryam_gulf',
    name: 'مريم الصباح',
    title: 'سرد درامي وإعلامي خليجي كويتي',
    dialectCardId: 'gulf',
    defaultDialect: 'kuwaiti',
    personaId: 'khadija',
    geminiVoice: 'Kore',
    targetPitchHz: 192,
    pitchDetuneCents: 0,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['درامي', 'إعلاني', 'نسائي'],
    description: 'صوت أنثوي خليجي كويتي متزن ودافئ يمتلك حضوراً إعلامياً ودرامياً مميزاً. يناسب البرامج الحوارية، السرد القصصي، والإعلانات الخليجية.',
    sampleText: 'مساكم الله بالخير جميعاً، يسعدنا نكون وياكم اليوم في رحلة صوتية مميزة.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "مريم الصباح": إعلامية خليجية كويتية 32 سنة، صوت أنثوي رصين ودافئ بلهجة كويتية طبيعية (192Hz).',
  },

  // ==================== العربية الفصحى ====================
  {
    id: 'ar_majed_doc',
    name: 'ماجد الفصيح',
    title: 'كبير معلقي الوثائقيات والكتب الصوتية',
    dialectCardId: 'fusha',
    defaultDialect: 'fusha_news',
    personaId: 'dr_sameh',
    geminiVoice: 'Fenrir',
    targetPitchHz: 115,
    pitchDetuneCents: -25,
    formantShiftCents: -15,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 3, mid: 2, treble: 1 },
    tags: ['وثائقي', 'درامي', 'رجالي'],
    description: 'صوت وثائقي فصيح من الطراز الرفيع، يتميز بفخامة الطبقة، دقة التشكيل، والوقف السليم بالسكون. مثالي للأفلام الوثائقية التاريخية والعلمية والكتب الصوتية.',
    sampleText: 'عَبْرَ قُرُونٍ طَوِيلَةْ، ظَلَّتِ الْحَضَارَةُ الْعَرَبِيَّةُ مَنَارَةً لِلْعِلْمِ وَالْمَعْرِفَةِ وَالْأَدَبْ.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "ماجد الفصيح": معلق وثائقي فصيح 44 سنة، طبقة باص-باريتون عميقة ومهيبة (115Hz)، إلقاء فصيح سليم مع تسكين أواخر الجمل عند الوقف.',
  },
  {
    id: 'ar_layla_fusha',
    name: 'ليلى الفصيحة',
    title: 'سرد أدبي وروائي وإخباري بالفصحى',
    dialectCardId: 'fusha',
    defaultDialect: 'fusha',
    personaId: 'layla',
    geminiVoice: 'Kore',
    targetPitchHz: 195,
    pitchDetuneCents: 0,
    formantShiftCents: 0,
    defaultSpeed: 1,
    defaultTone: 'calm',
    eqPreset: { bass: 1, mid: 2, treble: 2 },
    tags: ['وثائقي', 'درامي', 'إعلاني', 'نسائي'],
    description: 'أداء فصيح متقن يجمع بين السلاسة الأدبية والوضوح الإذاعي. مثالي للروايات الفصيحة، الكتب الصوتية، والتقارير الإخبارية.',
    sampleText: 'فِي هُدُوءِ الْمَسَاءْ، تَنْسَابُ الْكَلِمَاتُ كَمَا يَنْسَابُ الضَّوْءُ بَيْنَ أَوْرَاقِ الشَّجَرْ.',
    fixedPersonaPrompt: 'ثبّت الهوية الصوتية على شخصية "ليلى الفصيحة": راوية ومذيعة فصحى 31 سنة، طبقة متوسطة نقية (195Hz)، مخارج حروف عربية فصيحة متقنة.',
  },
];

// ============================================================================
// Step 3: 6 Performance Sliders — Dynamic Level Descriptions & Prompt Builder
// ============================================================================
export function getWarmthDescription(val: number): string {
  if (val < 25) return 'نبرة صافية ومحايدة (مباشرة وحادة الوضوح)';
  if (val < 50) return 'دفء متوازن وطبيعي (مريح للاستماع اليومي)';
  if (val < 75) return 'صوت دافئ وحميمي (قريب من الميكروفون)';
  return 'دفء مخملي فائق (غني بالحنان والقرب الشعوري)';
}

export function getEmotionIntensityDescription(val: number): string {
  if (val < 25) return 'هادئ ومتحفظ (انفعال خفيف ومتزن)';
  if (val < 50) return 'تعبير طبيعي صادق (انفعال بشري تلقائي)';
  if (val < 75) return 'انفعال قوي ومعبر (تأثر واضح في النبرة)';
  return 'ذروة الانفعال العاطفي (مشحون بالحماس أو الشجن العميق)';
}

export function getArabicVoiceTimbreLabel(voice?: string): string {
  switch (voice) {
    case 'Charon':
      return 'خامة رجالية رخيمة ومتزنة';
    case 'Fenrir':
      return 'خامة رجالية عميقة وجهورية';
    case 'Puck':
      return 'خامة شبابية حيوية وخفيفة';
    case 'Kore':
      return 'خامة نسائية دافئة ومتزنة';
    case 'Aoede':
      return 'خامة نسائية ناعمة ومشرقة';
    default:
      return 'خامة صوتية بشرية طبيعية';
  }
}

export function getArabicEngineLabel(engine?: string): string {
  if (!engine) return 'محرك التوليد الصوتي العصبي';
  if (/gemini/i.test(engine)) return 'محرك التوليد الصوتي العصبي الأصيل';
  return /[\u0600-\u06FF]/.test(engine) ? engine : 'محرك التوليد الصوتي العصبي';
}

export function getArabicModelLabel(model?: string): string {
  if (!model) return 'النموذج الصوتي الاحترافي';
  if (model.includes('3.8')) return 'الجيل الصوتي فائق الواقعية';
  if (model.includes('2.5')) return 'النموذج الصوتي القياسي';
  return /[\u0600-\u06FF]/.test(model) ? model : 'النموذج الصوتي الاحترافي';
}

export function getSpeedDescription(val: number): string {
  if (val <= 0.65) return `بطيء ومتأنٍ جداً (${val.toFixed(2)} — للسرد التأملي)`;
  if (val < 0.92) return `هادئ ومتمهل (${val.toFixed(2)} — للكتب الصوتية والوثائقيات)`;
  if (val <= 1.08) return `إيقاع بشري طبيعي (${val.toFixed(2)} — سرعة المحادثة المعتادة)`;
  if (val <= 1.28) return `حيوي وسريع (${val.toFixed(2)} — للإعلانات والمنصات الرقمية)`;
  return `سريع وخاطف (${val.toFixed(2)} — إيقاع دعائي عالي الطاقة)`;
}

export function getToneDepthDescription(val: number): string {
  if (val < 25) return 'نبرة خفيفة ومشرقة (تركيز على النقاء العالي)';
  if (val < 50) return 'عمق متوسط متزن (حضور إذاعي طبيعي)';
  if (val < 75) return 'نبرة رخيمة وعميقة (رنين صدري واضح)';
  return 'عمق جهوري سينمائي (فخامة وهيبة صوتية قصوى)';
}

export function getPitchDescription(val: number): string {
  if (val <= -60) return `طبقة منخفضة وعميقة جداً (${val} سنت)`;
  if (val <= -20) return `طبقة أعمق قليلاً من المعتاد (${val} سنت)`;
  if (val < 20) return 'الطبقة الأصلية الطبيعية للمعلق (0 سنت)';
  if (val < 60) return `طبقة أكثر إشراقاً وارتفاعاً (+${val} سنت)`;
  return `طبقة حادة وعالية الحيوية (+${val} سنت)`;
}

export function getDramaticPerformanceDescription(val: number): string {
  if (val < 25) return 'مناسب للسرد والأدب (إلقاء روائي نقي وهادئ)';
  if (val < 50) return 'أداء طبيعي متزن (واقعي كالحوار اليومي)';
  if (val < 75) return 'تمثيل درامي معبر (تلوين صوتي سينمائي)';
  return 'مسرحي مبالغ (أداء تمثيلي استعراضي كامل الانفعال)';
}

/**
 * Converts the 6 performance sliders + narrator fixed identity + strict dialect pronunciation rules
 * into a unified performance directive for the Gemini TTS model.
 */
export function buildStudioVOPerformancePrompt(params: {
  narrator?: StudioVONarrator | null;
  sliders: StudioVOPerformanceSettings;
  dialectId: Dialect;
  dialectName: string;
  regionId: DialectRegion;
}): string {
  const { narrator, sliders, dialectId, dialectName, regionId } = params;

  const isColloquial = regionId !== 'fusha' && dialectId !== 'fusha' && dialectId !== 'fusha_news';
  const isEgyptian = regionId === 'egypt';

  const pronunciationLaw = isEgyptian
    ? `قاعدة النطق الصارمة: انطق النص باللهجة المصرية (${dialectName}) كلمة بكلمة كما هو مكتوب تماماً، بدون تحويل للفصحى وبدون تنوين أو إعراب نحوي، وبدون أي مؤثرات تخفي الكلام لأن الوضوح أهم من التأثير. استخدم أي تشكيل أو علامات ترقيم موجودة لضبط الإيقاع والوقفات.`
    : isColloquial
      ? `قاعدة النطق الصارمة: انطق النص بـ (${dialectName}) كلمة بكلمة كما هو مكتوب تماماً بطبيعية أهل البلد، بدون تحويل للفصحى أو تنوين، وبدون مؤثرات تطغى على وضوح الحروف لأن الوضوح أهم من التأثير. التزم بالتشكيل وعلامات الترقيم لضبط الإيقاع.`
      : `قاعدة النطق الصارمة: انطق النص بالعربية الفصحى السليمة (${dialectName}) كلمة بكلمة بوضوح تام، مع الالتزام بالتشكيل وعلامات الترقيم وتسكين أواخر الكلمات عند الوقف، وبدون أي مؤثرات تخفي نقاء الكلام.`;

  const narratorLock = narrator
    ? narrator.fixedPersonaPrompt
    : '';

  const sliderDirectives = [
    `دفء الصوت (${sliders.warmth}%): ${getWarmthDescription(sliders.warmth)}`,
    `قوة الانفعال (${sliders.emotionIntensity}%): ${getEmotionIntensityDescription(sliders.emotionIntensity)}`,
    `سرعة الإلقاء: ${getSpeedDescription(sliders.speedLevel)}`,
    `عمق النبرة (${sliders.toneDepth}%): ${getToneDepthDescription(sliders.toneDepth)}`,
    `طبقة الصوت: ${getPitchDescription(sliders.pitchLevel)}`,
    `الأداء الدرامي (${sliders.dramaticPerformance}%): ${getDramaticPerformanceDescription(sliders.dramaticPerformance)}`,
  ].join(' — ');

  return [narratorLock, sliderDirectives, pronunciationLaw].filter(Boolean).join(' | ');
}
