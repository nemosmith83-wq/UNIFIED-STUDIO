import {
  User,
  UserRound,
  UserCheck,
  Mic2,
  Radio,
  PhoneCall,
  AlertCircle,
  Skull,
  Angry,
  Sparkles,
  Wind,
  Baby,
  Heart,
  Zap,
  Smile,
  Frown,
  Trophy,
  Ghost,
  MapPin,
  Anchor,
  Sprout,
  Mountain,
  Flag,
  Clock,
  Briefcase,
  ShieldAlert,
  Flame,
  HeartHandshake,
  Activity,
  Bot,
  Globe,
  BookOpen,
} from 'lucide-react';
import type {
  Persona,
  Tone,
  DialectRegion,
  Dialect,
  SpeedLimit,
  AcousticEffect,
  SampleScene,
} from './types';

export const PERSONAS: { id: Persona; name: string; voice: string; icon: any; prompt?: string }[] = [
  // فئات أساسية
  { id: 'male', name: 'ذكر (عام)', voice: 'Charon', icon: User },
  { id: 'female', name: 'أنثى (عامة)', voice: 'Kore', icon: UserCheck },
  { id: 'young_man', name: 'شاب (صوت رجالي صريح)', voice: 'Charon', icon: Sparkles, prompt: 'بأسلوب ونبرة شاب ذكوري مفعم بالحيوية والشباب، بصوت رجالي واضح، حاد، وقوي بعيد تماماً عن أي نبرة أنثوية' },
  { id: 'young_woman', name: 'شابة (أنثوي رقيق)', voice: 'Aoede', icon: Sparkles, prompt: 'بأسلوب ونبرة شابة أنثوية حيوية ورقيقة' },
  { id: 'boy', name: 'طفل (ولد)', voice: 'Puck', icon: Baby, prompt: 'بصوت طفل ولد صغير مفعم بالمرح والنشاط' },
  { id: 'girl', name: 'طفلة (بنت)', voice: 'Puck', icon: Baby, prompt: 'بصوت طفلة بنت صغيرة بريئة ولطيفة' },
  { id: 'forties_male', name: 'رجل في الأربعينات', voice: 'Charon', icon: Briefcase, prompt: 'بأسلوب ونبرة رجل كاهل ناضج في الأربعينات من عمره، ذو صوت عميق ورصين وممتلئ بالثقة والوقار والجدية والخبرة الحياتية' },
  { id: 'forties_female', name: 'امرأة في الأربعينات', voice: 'Aoede', icon: Briefcase, prompt: 'بأسلوب ونبرة امرأة ناضجة هادئة في الأربعينات من عمرها، ذات صوت دافئ متزن ورصين، يملؤه الوقار والحكمة والسلام الداخلي وعمق التجربة' },
  { id: 'elderly', name: 'عجوز', voice: 'Fenrir', icon: UserRound, prompt: 'بصوت رجل مسن عجوز دافئ يملؤه الحنان والخبرة' },

  // شخصيات ثابته مسمّاة (Preset Named Characters)
  { id: 'aser', name: 'أسر (شاب 22 سنة - رجالي عصري)', voice: 'Charon', icon: User, prompt: 'بشخصية "أسر" (شاب يبلغ من العمر 22 سنة)، بصوت رجالي عصري، حاد، واضح، مليء بالحماس والشباب بعيد تماماً عن أي نبرة أنثوية' },
  { id: 'sara', name: 'سارة (شابة 24 سنة - رقيقة وعفوية)', voice: 'Aoede', icon: UserCheck, prompt: 'بشخصية "سارة" (شابة تبلغ من العمر 24 سنة)، بصوت أنثوي ناعم، رقيق، عالي العفوية وممتلئ بالحيوية والأناقة' },
  { id: 'tarek', name: 'طارق (رجل 35 سنة - صوت جهوري وإعلامي)', voice: 'Charon', icon: Briefcase, prompt: 'بشخصية "طارق" (رجل في الـ 35 من عمره)، بصوت رجالي جهوري عميق، واثق، إعلامي رخيم وممتلئ بالكاريزما والحضور' },
  { id: 'khadija', name: 'خديجة (امرأة 40 سنة - دافئة ورصينة)', voice: 'Kore', icon: Briefcase, prompt: 'بشخصية "خديجة" (امرأة في الـ 40 من عمرها)، بصوت أنثوي ناضج، دافئ، متزن ورصين يبعث على الطمأنينة والثقة' },
  { id: 'omar', name: 'عمر (طفل 8 سنوات - شقي ومرح)', voice: 'Puck', icon: Baby, prompt: 'بشخصية الطفل "عمر" (8 سنوات)، بصوت طفولي ذكوري شقي، مرح، سريع الإيقاع ومليء بالفضول والبهجة' },
  { id: 'mariam', name: 'مريم (طفلة 7 سنوات - بريئة ولطيفة)', voice: 'Puck', icon: Baby, prompt: 'بشخصية الطفلة "مريم" (7 سنوات)، بصوت طفولي أنثوي رقيق، بريء، لطيف للغاية وعالي الجاذبية' },
  { id: 'grandpa_mahmoud', name: 'الجد محمود (عجوز 70 سنة - حكيم ووقور)', voice: 'Fenrir', icon: UserRound, prompt: 'بشخصية "الجد محمود" (عجوز 70 سنة)، بصوت رجل مسن دافئ، بطيء الإيقاع، عميق، يملؤه الوقار والحكمة والخبرة الحياتية' },
  { id: 'dr_sameh', name: 'د. سامح (استشاري 52 سنة - أكاديمي وهادئ)', voice: 'Fenrir', icon: UserCheck, prompt: 'بشخصية "د. سامح" (رجل في الـ 52 من عمره)، بصوت أكاديمي جهوري فخم، هادئ، شديد الأناقة والرزانة والعلم' },
  { id: 'layla', name: 'ليلى (مذيعة 30 سنة - إلقاء فصيح ومتقن)', voice: 'Kore', icon: Mic2, prompt: 'بشخصية "ليلى" (30 سنة)، بصوت إذاعي احترافي، متوازن، مخارج حروفه متقنة للغاية مع تميز في الإلقاء الإخباري' },
  { id: 'john_us', name: 'جون (شاب أمريكي 28 سنة)', voice: 'Charon', icon: Globe, prompt: 'بشخصية "جون" (شاب أمريكي 28 سنة)، بصوت رجالي أمريكي طبيعي وعصري متقن للكنة الأمريكية' },

  // شخصيات درامية وخيالية
  { id: 'criminal_male', name: 'مجرم (صوت خشن/أجش)', voice: 'Fenrir', icon: ShieldAlert, prompt: 'بأسلوب ونبرة رجل مجرم ذو صوت خشن للغاية، أجش، جاف، غليظ، ومرعب يملؤه التهديد والشر والكاريزما الماكرة' },
  { id: 'criminal_female', name: 'امرأة مجرمة (صوت خشن)', voice: 'Kore', icon: ShieldAlert, prompt: 'بأسلوب ونبرة امرأة مجرمة شريرة غامضة ذات صوت خشن، أجش، حاد، وغليظ، يملؤها الدهاء والمكر والتهديد والغلظة الشريرة والغل' },
  { id: 'demon', name: 'جن / شيطان (فحيح وشر بمخارج غامضة)', voice: 'Fenrir', icon: Flame, prompt: 'بأسلوب ونبرة كائن مرعب غيبي أسطوري كجن أو شيطان، يتكلم بفحيح خفيف عميق يشبه فحيح الأفاعي مع همهمة مظلمة وصوت فخم أجش مهيب ومرعب ويملؤه الشر المحض والدهاء والمخارج الغامضة التي يلفها السواد الكلي والشر العظيم' },
  { id: 'robot', name: 'روبوت (رنة معدنية)', voice: 'Puck', icon: Bot, prompt: 'بأسلوب ونبرة روبوت آلي أو ذكاء اصطناعي، ذو إيقاع أحادي ثابت ومتقطع قليلاً، مع صدى معدني مصطنع وخالٍ من المشاعر البشرية العفوية' },
];

export const TONES: { id: Tone; name: string; prompt: string; icon: any }[] = [
  { id: 'calm', name: 'هادئ', prompt: 'بصوت هادئ ومطمئن', icon: Wind },
  { id: 'sarcastic', name: 'ساخر / متهكم', prompt: 'بنبرة ساخرة متهكمة ومستهزئة، فيها استخفاف لاذع وابتسامة جانبية ماكرة وتلاعب واضح بنغمة الكلام الساخرة', icon: Smile },
  { id: 'painful', name: 'متألم', prompt: 'بنبرة تتوجع وتتألم وتتنهد بشدة تحت وطأة الوجع، يقطع الكلام فيها الأنين والآهات والزفرات الحزينة ومتحشرج الصوت من الألم الجسدي الشديد', icon: Activity },
  { id: 'agonizing', name: 'ألم شديد / أنين وتوجع', prompt: 'بنبرة ألم شديد وتوجع عميق، صوت متحشرج متقطع بالأنين والآهات واللهاث كمن يعتصره الوجع الجسدي أو الروحي', icon: Flame },
  { id: 'gloating', name: 'شامت / متشفي', prompt: 'بنبرة شماتة وتشفي واضحة، صوت يملؤه الانتصار الخبيث والسخرية اللاذعة من الخصم', icon: Skull },
  { id: 'whispering', name: 'هامس / سري وغامض', prompt: 'بصوت هامس خافت وقريب جداً، نبرة سرية غامضة وحذرة كمن يبوح بسر خطير في الظلام', icon: Wind },
  { id: 'crying', name: 'باكي / منهار بالدموع', prompt: 'بصوت باكي منهار تغالبه الدموع والشهقات المتقطعة، نبرة مختنقة بالعبرات والحزن الشديد', icon: Frown },
  { id: 'shocked', name: 'مصدوم / مذهول', prompt: 'بنبرة مصدومة مذهولة ومندهشة بشدة، أنفاس متلاحقة وتوقفات قصيرة من هول المفاجأة وعدم التصديق', icon: AlertCircle },
  { id: 'arrogant', name: 'متكبر / مغرور ومتعالي', prompt: 'بنبرة متعالية مغرورة ومتكبرة، إلقاء بارد مليء بالاستعلاء والغرور والثقة المفرطة بالنفس', icon: Trophy },
  { id: 'pleading', name: 'متوسل / يستعطف ويرجو', prompt: 'بنبرة متوسلة ضارعة ومستعطفة، صوت ضعيف يرجو الرحمة والمساعدة بانكسار واستعطاف شديد', icon: HeartHandshake },
  { id: 'exhausted', name: 'مرهق / منهك ويلهث', prompt: 'بصوت مرهق للغاية ومنهك القوى، أنفاس ثقيلة متعبة وإيقاع بطيء متثاقل كمن استنفد كل طاقته', icon: Activity },
  { id: 'threatening', name: 'مهدد / وعيد خطير', prompt: 'بنبرة تهديد ووعيد باردة وخطيرة، صوت منخفض حاد وحازم يبعث الرهبة والخطر في كل حرف', icon: ShieldAlert },
  { id: 'suspicious', name: 'شاكّ / مرتاب ومتوجس', prompt: 'بنبرة مرتابة متوجسة يملؤها الشك والريبة والحذر والترقب في كل كلمة', icon: AlertCircle },
  { id: 'hysterical', name: 'هستيري / فاقد الأعصاب', prompt: 'بنبرة هستيرية منفعلة فاقدة للسيطرة على الأعصاب، تتأرجح بين الانفعال الحاد والارتباك الشديد', icon: Zap },
  { id: 'nostalgic', name: 'حنين واشتياق / شجن', prompt: 'بنبرة شجن دافئة مليئة بالحنين للماضي والاشتياق والذكريات العاطفية العميقة', icon: Heart },
  { id: 'romantic', name: 'رومانسي / عاطفي حالم', prompt: 'بنبرة عاطفية رومانسية دافئة وحالمة، صوت رخيم هادئ يفيض بالمشاعر الرقيقة والهمس الدافئ', icon: Heart },
  { id: 'regretful', name: 'نادم / حسرة وتأنيب ضمير', prompt: 'بنبرة ندم شديد وحسرة وتأنيب ضمير، صوت خفيض مثقل بالذنب والاعتذار الصادق', icon: Frown },
  { id: 'commanding', name: 'آمر / قيادي حازم', prompt: 'بنبرة قيادية آمرة وحازمة لا تقبل النقاش، صوت قوي جهوري حاسم ومسيطر', icon: Briefcase },
  { id: 'happy', name: 'سعيد', prompt: 'بصوت مبهج وسعيد ومليء بالحيوية', icon: Smile },
  { id: 'excited', name: 'متحمس', prompt: 'بصوت متحمس جداً وبسرعة', icon: Zap },
  { id: 'sad', name: 'حزين', prompt: 'بصوت حزين ومنكسر وممتلئ بالأثر العاطفي والدموع', icon: Heart },
  { id: 'angry', name: 'غاضب', prompt: 'بصوت غاضب ومنفعل جداً وصاخب وقاسٍ للغاية', icon: Angry },
  { id: 'scary', name: 'مرعب', prompt: 'بصوت مرعب غامض مخيف ويرتجف له البدن كأفلام الرعب والمآزق', icon: Skull },
  { id: 'fearful', name: 'خائف', prompt: 'بصوت خائف ومرتعب ومتقطع الأنفاس برعب شديد', icon: Ghost },
  { id: 'disappointed', name: 'خائب الأمل', prompt: 'بصوت خائب الأمل الحزين المكبوت', icon: Frown },
  { id: 'proud', name: 'فخور', prompt: 'بصوت فخور واثق من نفسه ومرفوع الهامة بوقار', icon: Trophy },
  { id: 'evil', name: 'شرير', prompt: 'بنبرة شريرة خبيثة ومستفزة، يملؤها المكر والدهاء والضحك الخافت المتواصل والتهديد والشر والعدائية واللؤم والخبث السافر الخطر', icon: Skull },
  { id: 'kind', name: 'طيب / حنون', prompt: 'بنبرة طيبة دافئة وحنونة للغاية، يملؤها اللطف ومشاعر السلام والصدق والمحبة والنقاء والابتسامة في الصوت والرحمة', icon: HeartHandshake },
  { id: 'hurt', name: 'مجروح / مكسور الخاطر', prompt: 'بنبرة حزينة للغاية ومكسورة ومنجرحة الخاطر بشدة، يغالبها البكاء وصوت مرتجف مهزوز يملؤه الأسى والخذلان الغائر وخيبة النية والألم النفسي المعنوي', icon: Frown },
];

export const DIALECT_REGIONS: {
  id: DialectRegion;
  name: string;
  shortName: string;
  description: string;
  defaultDialect: Dialect;
  icon: any;
}[] = [
  {
    id: 'egypt',
    name: 'اللهجات المصرية',
    shortName: 'مصر',
    description: 'قائمة اللهجات المصرية (قاهري، شعبي حواري، بلطجية وفتوات، صعيدي، إسكندراني، قناة، فلاحي)',
    defaultDialect: 'cairo',
    icon: MapPin,
  },
  {
    id: 'fusha',
    name: 'اللغة العربية الفصحى',
    shortName: 'الفصحى',
    description: 'قائمة مستقلة للغة العربية الفصحى التراثية والأدبية والإخبارية الحديثة بدون عامية',
    defaultDialect: 'fusha',
    icon: Flag,
  },
  {
    id: 'modern_arabic',
    name: 'لهجات عربية حديثة',
    shortName: 'عربية حديثة',
    description: 'أنماط الأداء العربي المعاصر (العربية البيضاء للبودكاست، لهجة الشباب وصناع المحتوى، والإعلانات التجارية)',
    defaultDialect: 'white_arabic_podcast',
    icon: Radio,
  },
  {
    id: 'gulf',
    name: 'لهجات الخليج والعراق واليمن',
    shortName: 'الخليج والعراق واليمن',
    description: 'قائمة دول الخليج المستقلة (السعودية، الإمارات، الكويت، قطر، البحرين، عُمان، العراق، اليمن)',
    defaultDialect: 'saudi_najdi',
    icon: Trophy,
  },
  {
    id: 'levant',
    name: 'لهجات بلاد الشام',
    shortName: 'بلاد الشام',
    description: 'قائمة دول الشام المستقلة (سوريا، لبنان، الأردن، فلسطين)',
    defaultDialect: 'syrian_damascus',
    icon: Sprout,
  },
  {
    id: 'maghreb',
    name: 'لهجات شمال أفريقيا',
    shortName: 'شمال أفريقيا',
    description: 'قائمة دول شمال أفريقيا المستقلة (المغرب، الجزائر، تونس، ليبيا، السودان)',
    defaultDialect: 'moroccan',
    icon: Mountain,
  },
  {
    id: 'global_languages',
    name: 'لغات عالمية',
    shortName: 'لغات عالمية',
    description: 'اللغات واللكنات العالمية الأصيلة (الإنجليزية الأمريكية والبريطانية، الفرنسية، الإسبانية، الألمانية، التركية، الإيطالية، الروسية، الهندية، واليابانية)',
    defaultDialect: 'american_english',
    icon: Globe,
  },
];

export const DIALECTS: { id: Dialect; region: DialectRegion; subCategory: string; country: string; name: string; prompt: string; icon: any }[] = [
  // 1. قائمة اللهجات المصرية (مقسمة فرعياً)
  { id: 'cairo', region: 'egypt', subCategory: 'الحضر والسواحل والوجه البحري', country: 'مصر', name: 'مصري قاهري (عامة)', prompt: 'باللهجة المصرية القاهرية العامية الطبيعية المعتادة', icon: MapPin },
  { id: 'alexandrian', region: 'egypt', subCategory: 'الحضر والسواحل والوجه البحري', country: 'مصر', name: 'مصري إسكندراني', prompt: 'باللهجة الإسكندرانية المصرية الساحلية المميزة بإيقاعها السريع ومفرداتها الإسكندرانية الأصيلة', icon: Anchor },
  { id: 'canal', region: 'egypt', subCategory: 'الحضر والسواحل والوجه البحري', country: 'مصر', name: 'مصري مدن القناة (بورسعيدي/إسماعيلاوي)', prompt: 'بلهجة مدن القناة (بورسعيد، إسماعيلية، سويس) المصرية المبهجة', icon: Anchor },
  { id: 'shaabi_hawari', region: 'egypt', subCategory: 'الحارة والدراما الشعبية المصرية', country: 'مصر', name: 'مصري شعبي — لهجة الحواري والمناطق الشعبية (ابن البلد)', prompt: 'بلهجة الحواري والمناطق الشعبية المصرية الأصيلة، بنبرة شعبية حارة وجريئة ومميزة بمدّات الكلام الشعبي وطريقة نطق أولاد البلد في الحارة المصرية', icon: Flame },
  { id: 'baltageya_street', region: 'egypt', subCategory: 'الحارة والدراما الشعبية المصرية', country: 'مصر', name: 'مصري حواري حاد — لهجة البلطجية والفتوات (شوارعي خشن)', prompt: 'بلهجة البلطجية والفتوات في الحواري الشعبية المصرية كما في الدراما والسينما المصرية، بصوت خشن أجش وممطوط في أواخر الكلمات، ونبرة شوارعية جريئة وقوية وحادة تملؤها السيطرة والسطوة والتحدي', icon: ShieldAlert },
  { id: 'saidi', region: 'egypt', subCategory: 'الأقاليم والريف والصعيد', country: 'مصر', name: 'مصري صعيدي', prompt: 'باللهجة الصعيدية المصرية الأصيلة القوية بمخارجها الصعيدية المميزة', icon: Mountain },
  { id: 'fallahi', region: 'egypt', subCategory: 'الأقاليم والريف والصعيد', country: 'مصر', name: 'مصري فلاحي (أرياف الدلتا)', prompt: 'باللهجة الفلاحي المصرية الريفية الدافئة الأصيلة', icon: Sprout },

  // 2. قائمة اللغة العربية الفصحى
  { id: 'fusha', region: 'fusha', subCategory: 'الفصحى التراثية والأدبية', country: 'الفصحى', name: 'العربية الفصحى (سرد أدبي وتراثي)', prompt: 'باللغة العربية الفصحى السليمة المشكولة وبنطق فصيح معبر ومخارج حروف واضحة وصحيحة تماشياً مع قواعد النحو والإلقاء الأدبي الرصين', icon: Flag },
  { id: 'fusha_news', region: 'fusha', subCategory: 'الفصحى الإعلامية والوثائقية', country: 'الفصحى', name: 'العربية الفصحى الحديثة (إخباري ووثائقي)', prompt: 'باللغة العربية الفصحى الإعلامية الحديثة الواضحة والرصينة كأصوات المذيعين والأفلام الوثائقية الاحترافية', icon: BookOpen },

  // 3. قائمة لهجات عربية حديثة
  { id: 'white_arabic_podcast', region: 'modern_arabic', subCategory: 'البودكاست والإعلام الرقمي المعاصر', country: 'عربي معاصر', name: 'العربية البيضاء المعاصرة (للبودكاست والإعلام الحديث)', prompt: 'باللهجة العربية البيضاء المعاصرة المهذبة والطبيعية، بأسلوب حواري دافئ وسلس يجمع بين الفصحى المبسطة والروح العصرية المفهومة في كل العالم العربي كما في أشهر برامج البودكاست والإعلام الرقمي الحديث', icon: Radio },
  { id: 'youth_social_trend', region: 'modern_arabic', subCategory: 'صناع المحتوى والسوشيال ميديا', country: 'جيل الشباب', name: 'لهجة الشباب وصناع المحتوى والسوشيال ميديا', prompt: 'بلهجة الشباب العرب المعاصرة وصناع المحتوى على السوشيال ميديا، بإيقاع سريع مفعم بالحيوية والحماس والعفوية العصرية القريبة من جيل الشباب', icon: Zap },
  { id: 'commercial_promo_arabic', region: 'modern_arabic', subCategory: 'الإعلانات التجارية والتسويق', country: 'إعلاني وتسويقي', name: 'لهجة الإعلانات التجارية والتسويق العصري (تعليق صوتي دعائي)', prompt: 'بأسلوب ولهجة الإعلانات التجارية والتسويق العصري الاحترافي، بنبرة جذابة مقنعة ومشرقة ذات إيقاع إعلاني مشوق وواضح يخطف انتباه المستمع فوراً', icon: Sparkles },

  // 4. قائمة لهجات الخليج والعراق واليمن
  { id: 'saudi_najdi', region: 'gulf', subCategory: 'لهجات المملكة العربية السعودية', country: 'السعودية', name: 'السعودية — لهجة نجدية (الرياض والوسطى)', prompt: 'باللهجة السعودية النجدية الأصيلة (أهل الرياض ومنطقة نجد) بنبرتها ومخارج حروفها النجدية الواضحة وإيقاعها الخليجي الطبيعي المتقن', icon: MapPin },
  { id: 'saudi_hijazi', region: 'gulf', subCategory: 'لهجات المملكة العربية السعودية', country: 'السعودية', name: 'السعودية — لهجة حجازية (جدة ومكة والمدينة)', prompt: 'باللهجة السعودية الحجازية العذبة (أهل جدة ومكة والمدينة المنورة) بنغمتها الحجازية المميزة ومخارج ألفاظها الدافئة', icon: MapPin },
  { id: 'saudi_sharqawi', region: 'gulf', subCategory: 'لهجات المملكة العربية السعودية', country: 'السعودية', name: 'السعودية — لهجة شرقاوية (الدمام والخبر والأحساء)', prompt: 'باللهجة السعودية الشرقاوية (أهل المنطقة الشرقية والدمام والأحساء) بإيقاعها الخليجي الشرقاوي الأصيل', icon: Anchor },
  { id: 'saudi_janoubi', region: 'gulf', subCategory: 'لهجات المملكة العربية السعودية', country: 'السعودية', name: 'السعودية — لهجة جنوبية (عسير والباحة وجازان)', prompt: 'باللهجة السعودية الجنوبية الأصيلة بنبرتها ومخارج حروفها الجنوبية المميزة', icon: Mountain },
  { id: 'emirati', region: 'gulf', subCategory: 'دول مجلس التعاون الخليجي', country: 'الإمارات', name: 'الإمارات — لهجة إماراتية (دبي وأبوظبي)', prompt: 'باللهجة الإماراتية الخليجية الأصيلة (أهل الإمارات ودبي وأبوظبي) مع نطق الجيم ياءً واللكنة الإماراتية المميزة والطبيعية', icon: Trophy },
  { id: 'kuwaiti', region: 'gulf', subCategory: 'دول مجلس التعاون الخليجي', country: 'الكويت', name: 'الكويت — لهجة كويتية', prompt: 'باللهجة الكويتية الخليجية الأصيلة المميزة بنغمتها ومخارج حروفها الكويتية الدرامية الطبيعية', icon: MapPin },
  { id: 'qatari', region: 'gulf', subCategory: 'دول مجلس التعاون الخليجي', country: 'قطر', name: 'قطر — لهجة قطرية', prompt: 'باللهجة القطرية الخليجية الأصيلة بنبرتها ومخارج ألفاظها القطرية الطبيعية', icon: MapPin },
  { id: 'bahraini', region: 'gulf', subCategory: 'دول مجلس التعاون الخليجي', country: 'البحرين', name: 'البحرين — لهجة بحرينية', prompt: 'باللهجة البحرينية الخليجية العذبة بإيقاعها البحريني الأصيل المميز', icon: Anchor },
  { id: 'omani', region: 'gulf', subCategory: 'دول مجلس التعاون الخليجي', country: 'سلطنة عُمان', name: 'سلطنة عُمان — لهجة عُمانية', prompt: 'باللهجة العُمانية الخليجية الأصيلة الهادئة والرصينة بمخارج حروفها العُمانية المميزة', icon: Mountain },
  { id: 'iraqi', region: 'gulf', subCategory: 'العراق واليمن', country: 'العراق', name: 'العراق — لهجة عراقية بغدادية', prompt: 'باللهجة العراقية البغدادية الأصيلة القوية والمعبرة بمخارج حروفها (مثل الگاف والچيم) وإيقاعها العراقي الدافئ', icon: MapPin },
  { id: 'yemeni', region: 'gulf', subCategory: 'العراق واليمن', country: 'اليمن', name: 'اليمن — لهجة يمنية (صنعاني / عدني)', prompt: 'باللهجة اليمنية الأصيلة العريقة بمخارج حروفها الواضحة ونبرتها اليمنية الطبيعية', icon: Mountain },

  // 5. قائمة لهجات بلاد الشام
  { id: 'syrian_damascus', region: 'levant', subCategory: 'الجمهورية العربية السورية', country: 'سوريا', name: 'سوريا — لهجة شامية دمشقية', prompt: 'باللهجة السورية الشامية الدمشقية الأصيلة العذبة بمخارجها ونغمتها الدمشقية الدافئة كما في الدراما السورية', icon: Sprout },
  { id: 'syrian_aleppo', region: 'levant', subCategory: 'الجمهورية العربية السورية', country: 'سوريا', name: 'سوريا — لهجة حلبية', prompt: 'باللهجة السورية الحلبية الأصيلة المميزة بإيقاعها ومخارج حروفها الحلبية الشهيرة', icon: Mountain },
  { id: 'lebanese', region: 'levant', subCategory: 'لبنان والأردن وفلسطين', country: 'لبنان', name: 'لبنان — لهجة لبنانية (بيروت)', prompt: 'باللهجة اللبنانية الشامية الرقيقة والأنيقة بإمالتها الصوتية ومخارج حروفها اللبنانية الطبيعية جداً', icon: Sprout },
  { id: 'jordanian', region: 'levant', subCategory: 'لبنان والأردن وفلسطين', country: 'الأردن', name: 'الأردن — لهجة أردنية (عمان)', prompt: 'باللهجة الأردنية الأصيلة الواضحة والرصينة بنبرتها ومخارج حروفها الأردنية الطبيعية', icon: MapPin },
  { id: 'palestinian', region: 'levant', subCategory: 'لبنان والأردن وفلسطين', country: 'فلسطين', name: 'فلسطين — لهجة فلسطينية (القدس ويافا)', prompt: 'باللهجة الفلسطينية الشامية الأصيلة الدافئة بمخارجها ونبرتها الفلسطينية المعبرة', icon: Flag },

  // 6. قائمة لهجات شمال أفريقيا والسودان
  { id: 'moroccan', region: 'maghreb', subCategory: 'دول المغرب العربي', country: 'المغرب', name: 'المغرب — الدارجة المغربية', prompt: 'بالدارجة المغربية الأصيلة بإيقاعها السريع المميز وتسكين الحروف ونطقها المغربي الطبيعي تماماً', icon: Mountain },
  { id: 'algerian', region: 'maghreb', subCategory: 'دول المغرب العربي', country: 'الجزائر', name: 'الجزائر — اللهجة الجزائرية (الدارجة)', prompt: 'باللهجة الجزائرية الدارجة الأصيلة بنبرتها القوية وإيقاعها الجزائري الطبيعي', icon: MapPin },
  { id: 'tunisian', region: 'maghreb', subCategory: 'دول المغرب العربي', country: 'تونس', name: 'تونس — اللهجة التونسية', prompt: 'باللهجة التونسية العذبة المميزة بإيقاعها ونبرتها التونسية السلسة والطبيعية', icon: Anchor },
  { id: 'libyan', region: 'maghreb', subCategory: 'دول المغرب العربي', country: 'ليبيا', name: 'ليبيا — اللهجة الليبية (طرابلسي / بنغازي)', prompt: 'باللهجة الليبية الأصيلة المعبرة بنبرتها ومخارج حروفها الليبية الطبيعية', icon: MapPin },
  { id: 'sudanese', region: 'maghreb', subCategory: 'وادي النيل والسودان', country: 'السودان', name: 'السودان — اللهجة السودانية', prompt: 'باللهجة السودانية الأصيلة الهادئة والطيبة والدافئة بمخارج حروفها وإيقاعها السوداني العذب', icon: HeartHandshake },

  // 7. قائمة لغات عالمية
  { id: 'american_english', region: 'global_languages', subCategory: 'اللغة الإنجليزية (الأمريكية والبريطانية)', country: 'الولايات المتحدة', name: 'الإنجليزية الأمريكية (نطق أمريكي أصيل)', prompt: 'باللغة الإنجليزية باللكنة الأمريكية الطبيعية الواضحة والنطق الأصيل', icon: Globe },
  { id: 'british_english', region: 'global_languages', subCategory: 'اللغة الإنجليزية (الأمريكية والبريطانية)', country: 'بريطانيا', name: 'الإنجليزية البريطانية (نطق لندني أصيل)', prompt: 'باللغة الإنجليزية باللكنة البريطانية اللندنية الأصيلة والأنيقة', icon: Globe },
  { id: 'french_lang', region: 'global_languages', subCategory: 'اللغات الأوروبية', country: 'فرنسا', name: 'الفرنسية (نطق باريسي أصيل)', prompt: 'باللغة الفرنسية الفصيحة بلكنة فرنسية باريسية أصلية وطبيعية', icon: Globe },
  { id: 'spanish_lang', region: 'global_languages', subCategory: 'اللغات الأوروبية', country: 'إسبانيا', name: 'الإسبانية (نطق إسباني أصيل)', prompt: 'باللغة الإسبانية بلكنة إسبانية طبيعية وواضحة ومعبرة', icon: Globe },
  { id: 'german_lang', region: 'global_languages', subCategory: 'اللغات الأوروبية', country: 'ألمانيا', name: 'الألمانية (نطق ألماني فصيح)', prompt: 'باللغة الألمانية الفصيحة بلكنة ألمانية أصلية واضحة ومتقنة', icon: Globe },
  { id: 'italian_lang', region: 'global_languages', subCategory: 'اللغات الأوروبية', country: 'إيطاليا', name: 'الإيطالية (نطق إيطالي أصيل)', prompt: 'باللغة الإيطالية الأصيلة بإيقاعها الموسيقي المعبر ونطقها الطبيعي', icon: Globe },
  { id: 'turkish_lang', region: 'global_languages', subCategory: 'اللغات الإقليمية والآسيوية والدولية', country: 'تركيا', name: 'التركية (نطق إسطنبول الأصيل)', prompt: 'باللغة التركية بلكنة إسطنبول الأصلية الواضحة والدرامية المتقنة', icon: Globe },
  { id: 'russian_lang', region: 'global_languages', subCategory: 'اللغات الإقليمية والآسيوية والدولية', country: 'روسيا', name: 'الروسية (نطق روسي أصيل)', prompt: 'باللغة الروسية الفصيحة بلكنة روسية أصلية واضحة وطبيعية', icon: Globe },
  { id: 'hindi_lang', region: 'global_languages', subCategory: 'اللغات الإقليمية والآسيوية والدولية', country: 'الهند', name: 'الهندية (نطق هندي أصيل)', prompt: 'باللغة الهندية الأصيلة بنطق واضح وطبيعي ومعبر', icon: Globe },
  { id: 'japanese_lang', region: 'global_languages', subCategory: 'اللغات الإقليمية والآسيوية والدولية', country: 'اليابان', name: 'اليابانية (نطق طوكيو الأصيل)', prompt: 'باللغة اليابانية القياسية بلكنة طوكيو الأصلية الواضحة والطبيعية', icon: Globe },
];

export const SPEEDS: { id: SpeedLimit; name: string; prompt: string }[] = [
  { id: 0.5, name: 'بطيء جداً', prompt: 'تحدث ببطء شديد جداً' },
  { id: 0.75, name: 'بطيء', prompt: 'تحدث ببطء ووضوح' },
  { id: 1, name: 'طبيعي', prompt: 'بسرعة طبيعية متزنة' },
  { id: 1.25, name: 'سريع', prompt: 'تحدث بسرعة ملحوظة' },
  { id: 1.5, name: 'سريع جداً', prompt: 'تحدث بسرعة شديدة جداً' },
];

export const SOUND_EFFECTS: { id: string; name: string; tag: string; icon: any }[] = [
  { id: 'pause_comma', name: 'وقفة خفيفة (،)', tag: '،', icon: Clock },
  { id: 'pause_ellipsis', name: 'وقفة تنفس طبيعي (...)', tag: '...', icon: Wind },
  { id: 'soft_sigh', name: 'تنهيدة خفيفة (...)', tag: '(تنهيدة خفيفة)', icon: Wind },
  { id: 'deep_breath', name: 'نفس طبيعي (...)', tag: '(نفس طبيعي)', icon: Wind },
  { id: 'pause_period', name: 'وقفة تامة (.)', tag: '.', icon: Clock },
  { id: 'pause_dash', name: 'تحول درامي (—)', tag: ' — ', icon: Zap },
  { id: 'laugh', name: 'ضحكة', tag: '(ضحكة)', icon: Smile },
  { id: 'sarcastic_laugh', name: 'ضحكة ساخرة', tag: '(ضحكة ساخرة)', icon: Smile },
  { id: 'pain_groan', name: 'آهة ألم وتوجع', tag: '(آهة ألم)', icon: Activity },
  { id: 'gasp', name: 'شهقة مفاجأة', tag: '(شهقة)', icon: AlertCircle },
  { id: 'sigh', name: 'تنهيدة حارة', tag: '(تنهيدة)', icon: Wind },
  { id: 'sad', name: 'بكاء ونحيب', tag: '(بكاء)', icon: Frown },
  { id: 'scary', name: 'صرخة', tag: '(صرخة)', icon: Ghost },
  { id: 'panting', name: 'لهاث وإرهاق', tag: '(لهاث)', icon: Activity },
  { id: 'whisper', name: 'همس خافت', tag: '(همس)', icon: Wind },
];

export const SAMPLE_SCENES: SampleScene[] = [
  {
    id: 'horror_scene',
    title: 'مواجهة في البيت المهجور',
    genre: 'رعب وتشويق (مصري)',
    description: 'سيناريو حوار درامي مرعب بين طارق وأسر داخل منزل مظلم في منتصف الليل.',
    type: 'dialogue',
    dialogueLines: [
      { persona: 'tarek', tone: 'scary', dialect: 'cairo', text: 'أسر.. متتحركش من مكانك! اسمع.. فيه صوت خطوات خفيفة جاية من آخر الممر!' },
      { persona: 'aser', tone: 'fearful', dialect: 'cairo', text: 'يا طارق بقولك ايه، تعالى نخرج من هنا فوراً، الشباك مفتوح والريح بتصفر برة بطريقة مش طبيعية!' },
      { persona: 'tarek', tone: 'scary', dialect: 'cairo', text: 'الباب الخارجي اتقفل بالمفتاح لوحده.. مفيش مفر قدامنا غير إننا نكمل!' },
      { persona: 'demon', tone: 'evil', dialect: 'fusha', text: 'مَن تجرأ ودخل مملكتي في هذا الليل البهيم؟ لن تغادروا هذا المكان أحياء!' }
    ]
  },
  {
    id: 'hara_baltageya_scene',
    title: 'مواجهة في الحارة الشعبية (فتوات وبلطجية)',
    genre: 'دراما شعبية وحواري (مصري)',
    description: 'مشهد درامي قوي بلهجة الحواري والبلطجية والمناطق الشعبية المصرية.',
    type: 'dialogue',
    dialogueLines: [
      { persona: 'criminal_male', tone: 'threatening', dialect: 'baltageya_street', text: 'اسمع ياض منك ليه.. الحارة دي ليها كبير واحد بس، واللي هيفكر يتخطى حدوده هنا هيزعل زعل كبير أوي!' },
      { persona: 'aser', tone: 'commanding', dialect: 'shaabi_hawari', text: 'لا فوق لنفسك يا معلم! إحنا ولاد حتة واحدة وبنفهَم في الأصول، بس ساعة الجد مابنخافش من أي حد على وش الأرض!' },
      { persona: 'criminal_male', tone: 'sarcastic', dialect: 'baltageya_street', text: 'طب خليك فاكر كلامك ده كويس.. عشان اللي جاي مافيهوش معلش يا بطل!' }
    ]
  },
  {
    id: 'arab_summit_dialogue',
    title: 'مجلس الأصدقاء العرب (تعدد اللهجات)',
    genre: 'حوار عربي مشترك',
    description: 'مشهد يجمع أصدقاء يتحدث كل منهم بلهجته الأصلية (سعودي، سوري، مغربي، ومصري) في حوار واحد.',
    type: 'dialogue',
    dialogueLines: [
      { persona: 'tarek', tone: 'happy', dialect: 'saudi_najdi', text: 'يا هلا والله بالشباب! الله يحييكم في الرياض، نورتوا المكان ويا مرحبا ألف.' },
      { persona: 'sara', tone: 'happy', dialect: 'syrian_damascus', text: 'تسلم يا طارق، كلك ذوق والله! القعدة معكم بترد الروح وبتشرح القلب.' },
      { persona: 'dr_sameh', tone: 'excited', dialect: 'moroccan', text: 'بارك الله فيك أخي طارق، تبارك الله عليكم هاد اللمة زوينة بزاف وما يتشبعش منها!' },
      { persona: 'aser', tone: 'happy', dialect: 'cairo', text: 'منورين يا جدعان والله! أحلى صحبة من المحيط للخليج، يلا بينا نبدأ السهرة الحلوة دي!' }
    ]
  },
  {
    id: 'family_comedy',
    title: 'جلسة عائلية وفازة الصالون',
    genre: 'كوميديا اجتماعية (مصري)',
    description: 'حوار مصري عفوي وممتع بين الأم خديجة وابنها الشقي عمر والجد محمود.',
    type: 'dialogue',
    dialogueLines: [
      { persona: 'khadija', tone: 'angry', dialect: 'cairo', text: 'عمر! تعالى هنا حالا.. مين اللي كسر فازة الكريستال اللي في الصالون؟' },
      { persona: 'omar', tone: 'fearful', dialect: 'cairo', text: 'والله يا ماما ما كنتش قاصد! دي الكورة خبطت في الترابيزة بالغلط وأنا بنشن على الجون!' },
      { persona: 'grandpa_mahmoud', tone: 'kind', dialect: 'cairo', text: 'خلاص يا خديجة، فداه ألف فازة.. المهم إن الولد سليم ومجراش ليه حاجة، تعالى يا عمر في حضن جدك.' }
    ]
  },
  {
    id: 'saudi_story',
    title: 'ترحيب ومجلس خليجي سعودي',
    genre: 'لهجات الخليج (سعودي)',
    description: 'إلقاء ترحيبي أصيل باللهجة السعودية النجدية بصوت طارق.',
    type: 'single',
    singleData: {
      persona: 'tarek',
      tone: 'proud',
      dialect: 'saudi_najdi',
      notes: 'بصوت رجالي سعودي فخم وواثق ومفعم بالكرم والترحيب',
      text: 'يا مرحبا وحياكم الله يا جماعة الخير، الساعة المباركة اللي جمعتنا فيكم اليوم، القهوة جاهزة والمجلس منور بوجودكم طال عمركم.'
    }
  },
  {
    id: 'levant_drama',
    title: 'صباح الياسمين الدمشقي',
    genre: 'لهجات الشام (سوري/لبناني)',
    description: 'مشهد دافئ باللهجة الشامية الدمشقية بصوت الشابة سارة.',
    type: 'single',
    singleData: {
      persona: 'sara',
      tone: 'kind',
      dialect: 'syrian_damascus',
      notes: 'بنبرة شامية دمشقية دافئة وحنونة',
      text: 'صباح الخير والياسمين، ما في أحلى من فنجان القهوة عالبلكون مع نسمات الصبح الحلوة وصوت فيروز عم يملي الحارة سلام ومحبة.'
    }
  },
  {
    id: 'fusha_narration',
    title: 'سرد روائي أدبي مشكول',
    genre: 'روايات وأدب فصيح',
    description: 'إلقاء نثري فصيح ومتقن للروايات والقصص بصوت الإعلامية ليلى.',
    type: 'single',
    singleData: {
      persona: 'layla',
      tone: 'calm',
      dialect: 'fusha',
      notes: 'إلقاء فصيح فخم بمخارج حروف دقيقة ومشكولة بالكامل مع تسكين أواخر الكلمات عند الوقف',
      text: 'سَكَنَ اللَّيْلْ، وَانْسَابَتْ نَسَمَاتُ الصَّبَاحِ الْأُولَى فَوْقَ أَسْطُحِ الْمَدِينَةِ الْعَتِيقَة، كَانَتْ عَيْنَاهُ تَتَأَمَّلَانِ الْأُفُقَ الْبَعِيدْ، بَاحِثًا عَنْ أَمَلٍ لَمْ يَنْطَفِئْ بَعْدُ رَغْمَ كُلِّ الْعَوَاصِفْ.'
    }
  }
];

export const ACOUSTIC_EFFECTS: { id: AcousticEffect; name: string; desc: string; icon: any }[] = [
  { id: 'none', name: 'طبيعي (استوديو معزول)', desc: 'صوت استوديو نقي مباشر', icon: Mic2 },
  { id: 'hall_reverb', name: 'صدى قاعة ومسرح', desc: 'صدى سينمائي ومسرحي عميق', icon: Sparkles },
  { id: 'phone_call', name: 'مكالمة هاتفية', desc: 'يحاكي صوت التليفون الحقيقي', icon: PhoneCall },
  { id: 'vintage_radio', name: 'راديو قديم', desc: 'طابع إذاعي كلاسيكي دافئ', icon: Radio },
];
