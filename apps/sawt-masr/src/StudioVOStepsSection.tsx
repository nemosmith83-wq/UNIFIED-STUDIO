import React, { useState, useMemo } from 'react';
import {
  Volume2,
  Play,
  Loader2,
  Search,
  Sliders,
  Check,
  RotateCcw,
  Mic2,
  Sparkles,
  Filter,
  UserCheck,
  Globe,
  Flame,
  Gauge,
} from 'lucide-react';
import {
  STUDIO_VO_DIALECT_CARDS,
  STUDIO_VO_NARRATORS,
  ALL_NARRATOR_TAGS,
  DEFAULT_PERFORMANCE_SETTINGS,
  getWarmthDescription,
  getEmotionIntensityDescription,
  getSpeedDescription,
  getToneDepthDescription,
  getPitchDescription,
  getDramaticPerformanceDescription,
  getArabicVoiceTimbreLabel,
  buildStudioVOPerformancePrompt,
  type DialectCardId,
  type NarratorTag,
  type StudioVODialectCard,
  type StudioVONarrator,
  type StudioVOPerformanceSettings,
} from './studioVOCatalog';
import { DIALECTS } from './constants';
import type { Dialect, DialectRegion } from './types';
import { normalizeArabicSearch } from './textProcessing';

interface StudioVOStepsSectionProps {
  selectedDialectCardId: DialectCardId;
  selectedDialect: Dialect;
  selectedRegion: DialectRegion;
  selectedNarrator: StudioVONarrator;
  performanceSliders: StudioVOPerformanceSettings;
  previewingId: string | null;
  onSelectDialectCard: (card: StudioVODialectCard) => void;
  onSelectSubDialect: (dialect: Dialect, region: DialectRegion) => void;
  onSelectNarrator: (narrator: StudioVONarrator) => void;
  onChangeSliders: (updated: StudioVOPerformanceSettings) => void;
  onResetSliders: () => void;
  onPlaySamplePreview: (sampleId: string, sampleText: string, narrator: StudioVONarrator, dialect: Dialect) => void;
}

function DialectAvatarSVG({ motif, accentColor }: { motif: StudioVODialectCard['avatarMotif']; accentColor: string }) {
  return (
    <div
      className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${accentColor} p-0.5 shadow-lg shadow-indigo-950/50 flex-shrink-0`}
    >
      <div className="w-full h-full rounded-[14px] bg-slate-950/80 flex items-center justify-center text-cyan-300">
        {motif === 'pyramids' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <path d="M4 28L14 11L24 28H4Z" stroke="currentColor" strokeWidth="2" fill="rgba(56,189,248,0.18)" />
            <path d="M16 28L24 14L32 28H16Z" stroke="#a855f7" strokeWidth="2" fill="rgba(168,85,247,0.18)" />
            <circle cx="27" cy="9" r="2.5" fill="#38bdf8" />
          </svg>
        )}
        {motif === 'palm_swords' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <path d="M18 28V13" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M18 14C14 10 9 11 7 14" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
            <path d="M18 14C22 10 27 11 29 14" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
            <path d="M18 12C15 7 11 7 9 9" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M18 12C21 7 25 7 27 9" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M10 28H26" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
        {motif === 'jasmine' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <circle cx="18" cy="18" r="3.5" fill="#c084fc" />
            <path
              d="M18 7C20 11 20 14 18 15C16 14 16 11 18 7ZM18 29C20 25 20 22 18 21C16 22 16 25 18 29ZM7 18C11 16 14 16 15 18C14 20 11 20 7 18ZM29 18C25 16 22 16 21 18C22 20 25 20 29 18Z"
              stroke="currentColor"
              strokeWidth="1.8"
              fill="rgba(192,132,252,0.2)"
            />
          </svg>
        )}
        {motif === 'tigris' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <path d="M6 26V16L12 11L18 16V26" stroke="#fbbf24" strokeWidth="2" />
            <path d="M18 26V13L24 9L30 13V26" stroke="#38bdf8" strokeWidth="2" />
            <path d="M4 29C10 27 14 31 20 29C26 27 29 30 32 29" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
        {motif === 'sanaa_tower' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <rect x="10" y="9" width="16" height="20" rx="2" stroke="#fb7185" strokeWidth="2" />
            <path d="M10 15H26M10 21H26" stroke="#38bdf8" strokeWidth="1.6" />
            <circle cx="18" cy="12" r="1.5" fill="#fb7185" />
          </svg>
        )}
        {motif === 'cedar' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <path d="M18 7L10 16H15L9 23H27L21 16H26L18 7Z" stroke="#f472b6" strokeWidth="2" fill="rgba(244,114,182,0.18)" />
            <path d="M18 23V29" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        )}
        {motif === 'zellige' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <rect x="10" y="10" width="16" height="16" stroke="#818cf8" strokeWidth="2" />
            <rect x="10" y="10" width="16" height="16" transform="rotate(45 18 18)" stroke="#38bdf8" strokeWidth="2" />
          </svg>
        )}
        {motif === 'dhow_pearl' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <path d="M8 23L26 10V23H8Z" stroke="#38bdf8" strokeWidth="2" fill="rgba(56,189,248,0.18)" />
            <path d="M6 25H30L26 29H10L6 25Z" stroke="#a855f7" strokeWidth="2" />
          </svg>
        )}
        {motif === 'arabesque' && (
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <path d="M8 26C12 14 24 14 28 26" stroke="#c084fc" strokeWidth="2" strokeLinecap="round" />
            <path d="M12 22C15 15 21 15 24 22" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
            <circle cx="18" cy="11" r="2.2" fill="#38bdf8" />
          </svg>
        )}
      </div>
    </div>
  );
}

export const StudioVOStepsSection: React.FC<StudioVOStepsSectionProps> = ({
  selectedDialectCardId,
  selectedDialect,
  selectedRegion,
  selectedNarrator,
  performanceSliders,
  previewingId,
  onSelectDialectCard,
  onSelectSubDialect,
  onSelectNarrator,
  onChangeSliders,
  onResetSliders,
  onPlaySamplePreview,
}) => {
  const [selectedTag, setSelectedTag] = useState<NarratorTag | 'الكل'>('الكل');
  const [narratorSearch, setNarratorSearch] = useState<string>('');
  const [showAllDialectsNarrators, setShowAllDialectsNarrators] = useState<boolean>(false);

  const activeDialectCard = useMemo(
    () => STUDIO_VO_DIALECT_CARDS.find((c) => c.id === selectedDialectCardId) || STUDIO_VO_DIALECT_CARDS[0],
    [selectedDialectCardId]
  );

  const availableSubDialects = useMemo(() => {
    return DIALECTS.filter((d) => activeDialectCard.subDialects.includes(d.id));
  }, [activeDialectCard]);

  const filteredNarrators = useMemo(() => {
    const query = normalizeArabicSearch(narratorSearch);
    return STUDIO_VO_NARRATORS.filter((n) => {
      if (!showAllDialectsNarrators && n.dialectCardId !== selectedDialectCardId) {
        return false;
      }
      if (selectedTag !== 'الكل' && !n.tags.includes(selectedTag)) {
        return false;
      }
      if (query) {
        const hay = normalizeArabicSearch(`${n.name} ${n.title} ${n.description} ${n.tags.join(' ')}`);
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [selectedDialectCardId, selectedTag, narratorSearch, showAllDialectsNarrators]);

  const activeDialectObj = useMemo(
    () => DIALECTS.find((d) => d.id === selectedDialect) || DIALECTS[0],
    [selectedDialect]
  );

  const livePerformancePrompt = useMemo(
    () =>
      buildStudioVOPerformancePrompt({
        narrator: selectedNarrator,
        sliders: performanceSliders,
        dialectId: selectedDialect,
        dialectName: activeDialectObj.name,
        regionId: selectedRegion,
      }),
    [selectedNarrator, performanceSliders, selectedDialect, activeDialectObj, selectedRegion]
  );

  return (
    <div className="space-y-8">
      {/* ===================================================================== */}
      {/* STEP 1: اختر اللهجة (Dialect Cards with Avatar & Quick Audio Preview) */}
      {/* ===================================================================== */}
      <section className="studio-glass rounded-3xl p-5 sm:p-7 space-y-5 border border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl studio-neon-gradient text-white font-extrabold text-sm flex items-center justify-center shadow-md shadow-indigo-500/30 tabular-nums">
              1
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">الخطوة 1: اختر اللهجة العربية</h2>
              <p className="text-xs text-slate-400">
                اختر اللهجة الأساسية واستمع لمعاينة صوتية سريعة بطابع أهل البلد الأصيل
              </p>
            </div>
          </div>
          <div className="text-xs text-cyan-300 font-semibold">
            اللهجة النشطة: <span className="text-white font-bold">{activeDialectObj.name}</span>
          </div>
        </div>

        {/* Dialect Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {STUDIO_VO_DIALECT_CARDS.map((card) => {
            const isSelected = card.id === selectedDialectCardId;
            const previewKey = `dialect_preview_${card.id}`;
            const isPreviewLoading = previewingId === previewKey;
            const previewNarrator =
              STUDIO_VO_NARRATORS.find((n) => n.id === card.quickPreviewNarratorId) || STUDIO_VO_NARRATORS[0];

            return (
              <div
                key={card.id}
                onClick={() => onSelectDialectCard(card)}
                className={`rounded-2xl p-4 transition-all cursor-pointer flex flex-col justify-between gap-4 border ${
                  isSelected
                    ? 'bg-gradient-to-br from-indigo-950/90 via-slate-900/95 to-purple-950/80 border-cyan-400/60 shadow-lg shadow-indigo-500/20'
                    : 'bg-slate-900/60 hover:bg-slate-900/90 border-white/10 hover:border-indigo-400/40'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <DialectAvatarSVG motif={card.avatarMotif} accentColor={card.accentColor} />
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-extrabold text-base text-white">{card.name}</h3>
                          {isSelected && <Check className="w-4 h-4 text-cyan-400 flex-shrink-0" />}
                        </div>
                        <p className="text-xs text-cyan-300/90 font-medium mt-0.5">{card.badge}</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">{card.countryCode}</span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{card.shortDescription}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlaySamplePreview(previewKey, card.quickPreviewText, previewNarrator, card.defaultDialect);
                    }}
                    disabled={isPreviewLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {isPreviewLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري المعاينة...</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>معاينة صوتية سريعة</span>
                      </>
                    )}
                  </button>

                  <span className="text-xs font-bold text-slate-400">
                    {isSelected ? 'تم الاختيار' : 'اختر اللهجة'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Sub-Dialect Fine Selector for the Active Dialect Card */}
        {availableSubDialects.length > 1 && (
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-300 ml-2">التفرع الدقيق للهجة ({activeDialectCard.name}):</span>
            {availableSubDialects.map((sub) => {
              const active = sub.id === selectedDialect;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectSubDialect(sub.id, sub.region)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 border ${
                    active
                      ? 'studio-neon-gradient text-white border-cyan-400/50 shadow-sm'
                      : 'bg-slate-900/80 text-slate-300 border-white/10 hover:border-cyan-400/40 hover:text-white'
                  }`}
                >
                  {sub.name}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* STEP 2: اختر الصوت (Narrators Grid — 24 Egyptian + Regional + Tags)   */}
      {/* ===================================================================== */}
      <section className="studio-glass rounded-3xl p-5 sm:p-7 space-y-5 border border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl studio-neon-gradient text-white font-extrabold text-sm flex items-center justify-center shadow-md shadow-indigo-500/30 tabular-nums">
              2
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                الخطوة 2: اختر المعلق الصوتي ({filteredNarrators.length} صوت متاح)
              </h2>
              <p className="text-xs text-slate-400">
                كل معلق مربوط بهوية صوتية ثابتة (توجيه أداء ثابت + طبقة تردد بالهرتز + إيقاع) لضمان ثبات شخصيته في كل توليد
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAllDialectsNarrators((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                showAllDialectsNarrators
                  ? 'bg-indigo-600/30 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-900/70 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              {showAllDialectsNarrators ? 'عرض معلقي اللهجة المختارة فقط' : 'عرض جميع المعلقين (38 صوتاً)'}
            </button>
          </div>
        </div>

        {/* Search & Tag Filters */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Interactive Tag Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="w-4 h-4 text-cyan-400 ml-1" />
            <button
              type="button"
              onClick={() => setSelectedTag('الكل')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                selectedTag === 'الكل'
                  ? 'studio-neon-gradient text-white shadow-sm'
                  : 'bg-slate-900/80 text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              الكل
            </button>
            {ALL_NARRATOR_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedTag === tag
                    ? 'studio-neon-gradient text-white shadow-sm'
                    : 'bg-slate-900/80 text-slate-300 hover:text-white border border-white/10'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative min-w-[230px]">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={narratorSearch}
              onChange={(e) => setNarratorSearch(e.target.value)}
              placeholder="ابحث باسم المعلق أو نوع الأداء..."
              className="w-full bg-slate-950/80 border border-white/15 focus:border-cyan-400 rounded-xl pr-9 pl-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
            />
          </div>
        </div>

        {/* Narrator Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[540px] overflow-y-auto pr-1">
          {filteredNarrators.map((narrator) => {
            const isSelected = selectedNarrator.id === narrator.id;
            const sampleKey = `narrator_sample_${narrator.id}`;
            const isSampleLoading = previewingId === sampleKey;

            return (
              <div
                key={narrator.id}
                onClick={() => onSelectNarrator(narrator)}
                className={`rounded-2xl p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 border ${
                  isSelected
                    ? 'bg-gradient-to-br from-indigo-950/95 via-slate-900 to-purple-950/85 border-cyan-400/70 shadow-lg shadow-cyan-500/15'
                    : 'bg-slate-900/65 hover:bg-slate-900/95 border-white/10 hover:border-indigo-400/40'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm flex-shrink-0 ${
                          isSelected
                            ? 'studio-neon-gradient text-white shadow-md shadow-indigo-500/30'
                            : 'bg-slate-800 text-cyan-300 border border-white/10'
                        }`}
                      >
                        {narrator.name.slice(0, 1)}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-extrabold text-sm text-white">{narrator.name}</h3>
                          {isSelected && <UserCheck className="w-4 h-4 text-cyan-400" />}
                        </div>
                        <p className="text-xs text-cyan-300/90 font-medium">{narrator.title}</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                      {narrator.targetPitchHz} هرتز
                    </span>
                  </div>

                  {/* Two-sentence description */}
                  <p className="text-xs text-slate-300 leading-relaxed">{narrator.description}</p>

                  {/* Unboxed Metadata Tags with typographic separators */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-cyan-300/90 pt-1">
                    {narrator.tags.map((t, idx) => (
                      <React.Fragment key={t}>
                        {idx > 0 && <span aria-hidden="true" className="text-slate-600">·</span>}
                        <span className="font-semibold">{t}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/10">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlaySamplePreview(sampleKey, narrator.sampleText, narrator, narrator.defaultDialect);
                    }}
                    disabled={isSampleLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {isSampleLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري التحضير...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>استماع لعينة</span>
                      </>
                    )}
                  </button>

                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {getArabicVoiceTimbreLabel(narrator.geminiVoice)} · السرعة {narrator.defaultSpeed}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* STEP 3: اضبط الأداء (6 Sliders with Live Dynamic Arabic Descriptions) */}
      {/* ===================================================================== */}
      <section className="studio-glass rounded-3xl p-5 sm:p-7 space-y-5 border border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl studio-neon-gradient text-white font-extrabold text-sm flex items-center justify-center shadow-md shadow-indigo-500/30 tabular-nums">
              3
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">الخطوة 3: اضبط الأداء الصوتي الدقيق</h2>
              <p className="text-xs text-slate-400">
                ستة مؤشرات تحكم تتحول تلقائياً إلى تعليمات أداء إخراجية، مع معالجة صوتية حية للطبقة والدفء
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onResetSliders}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
            <span>إعادة ضبط القيم الافتراضية</span>
          </button>
        </div>

        {/* 6 Performance Sliders Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. دفء الصوت (Warmth) */}
          <div className="bg-slate-900/75 border border-white/10 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">1. دفء الصوت</span>
              <span className="text-xs font-mono text-cyan-300 font-bold tabular-nums">{performanceSliders.warmth}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              dir="ltr"
              value={performanceSliders.warmth}
              onChange={(e) =>
                onChangeSliders({ ...performanceSliders, warmth: Number(e.target.value) })
              }
              className="w-full studio-slider"
            />
            <p className="text-xs text-cyan-200/90 font-medium">
              {getWarmthDescription(performanceSliders.warmth)}
            </p>
          </div>

          {/* 2. قوة الانفعال (Emotion Intensity) */}
          <div className="bg-slate-900/75 border border-white/10 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">2. قوة الانفعال</span>
              <span className="text-xs font-mono text-cyan-300 font-bold tabular-nums">
                {performanceSliders.emotionIntensity}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              dir="ltr"
              value={performanceSliders.emotionIntensity}
              onChange={(e) =>
                onChangeSliders({ ...performanceSliders, emotionIntensity: Number(e.target.value) })
              }
              className="w-full studio-slider"
            />
            <p className="text-xs text-cyan-200/90 font-medium">
              {getEmotionIntensityDescription(performanceSliders.emotionIntensity)}
            </p>
          </div>

          {/* 3. السرعة (Speed) */}
          <div className="bg-slate-900/75 border border-white/10 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">3. السرعة والإيقاع</span>
              <span className="text-xs text-cyan-300 font-bold tabular-nums">
                {performanceSliders.speedLevel.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              dir="ltr"
              value={performanceSliders.speedLevel}
              onChange={(e) =>
                onChangeSliders({ ...performanceSliders, speedLevel: parseFloat(e.target.value) })
              }
              className="w-full studio-slider"
            />
            <p className="text-xs text-cyan-200/90 font-medium">
              {getSpeedDescription(performanceSliders.speedLevel)}
            </p>
          </div>

          {/* 4. عمق النبرة (Tone Depth) */}
          <div className="bg-slate-900/75 border border-white/10 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">4. عمق النبرة</span>
              <span className="text-xs font-mono text-cyan-300 font-bold tabular-nums">
                {performanceSliders.toneDepth}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              dir="ltr"
              value={performanceSliders.toneDepth}
              onChange={(e) =>
                onChangeSliders({ ...performanceSliders, toneDepth: Number(e.target.value) })
              }
              className="w-full studio-slider"
            />
            <p className="text-xs text-cyan-200/90 font-medium">
              {getToneDepthDescription(performanceSliders.toneDepth)}
            </p>
          </div>

          {/* 5. طبقة الصوت (Voice Pitch) */}
          <div className="bg-slate-900/75 border border-white/10 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">5. طبقة الصوت</span>
              <span className="text-xs text-cyan-300 font-bold tabular-nums">
                {performanceSliders.pitchLevel > 0 ? `+${performanceSliders.pitchLevel}` : performanceSliders.pitchLevel} سنت
              </span>
            </div>
            <input
              type="range"
              min={-100}
              max={100}
              step={5}
              dir="ltr"
              value={performanceSliders.pitchLevel}
              onChange={(e) =>
                onChangeSliders({ ...performanceSliders, pitchLevel: Number(e.target.value) })
              }
              className="w-full studio-slider"
            />
            <p className="text-xs text-cyan-200/90 font-medium">
              {getPitchDescription(performanceSliders.pitchLevel)}
            </p>
          </div>

          {/* 6. الأداء الدرامي (Dramatic Performance: من مناسب للسرد والأدب لـ مسرحي مبالغ) */}
          <div className="bg-slate-900/75 border border-white/10 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">6. الأداء الدرامي</span>
              <span className="text-xs font-mono text-cyan-300 font-bold tabular-nums">
                {performanceSliders.dramaticPerformance}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              dir="ltr"
              value={performanceSliders.dramaticPerformance}
              onChange={(e) =>
                onChangeSliders({ ...performanceSliders, dramaticPerformance: Number(e.target.value) })
              }
              className="w-full studio-slider"
            />
            <p className="text-xs text-cyan-200/90 font-medium">
              {getDramaticPerformanceDescription(performanceSliders.dramaticPerformance)}
            </p>
          </div>
        </div>

        {/* Generated Performance Directive Preview */}
        <div className="bg-slate-950/80 border border-white/10 rounded-2xl p-3.5 text-xs text-slate-300 space-y-1">
          <div className="flex items-center gap-1.5 text-cyan-300 font-bold">
            <Sliders className="w-3.5 h-3.5" />
            <span>توجيه الأداء وقواعد النطق المرسلة للموديل (تلقائي):</span>
          </div>
          <p className="text-slate-400 leading-relaxed line-clamp-2">{livePerformancePrompt}</p>
        </div>
      </section>
    </div>
  );
};
