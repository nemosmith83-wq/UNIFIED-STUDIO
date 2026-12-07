import React, { useState } from 'react';
import {
  X,
  Download,
  Smartphone,
  QrCode,
  Share2,
  Check,
  Copy,
  Sparkles,
  WifiOff,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface InstallAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  canNativeInstall?: boolean;
  isStandalone?: boolean;
  onTriggerNativeInstall?: () => Promise<void>;
  playUISound?: (type: any) => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  isOpen,
  onClose,
  canNativeInstall = false,
  isStandalone = false,
  onTriggerNativeInstall,
}) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'direct' | 'qr' | 'guide'>('direct');

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=12&color=070B19&bgcolor=ffffff&data=${encodeURIComponent(
    appUrl
  )}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const input = document.createElement('input');
      input.value = appUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Studio VO — منصة التعليق الصوتي العربي الاحترافية',
          text: 'توليد صوتي فائق الواقعية بأعرق اللهجات العربية مع استوديو الكتب الصوتية والبودكاست والتفريغ النصي',
          url: appUrl,
        });
      } catch {
        // User cancelled share
      }
    } else {
      handleCopyLink();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
          dir="rtl"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ duration: 0.2 }}
            className="studio-glass-card rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-cyan-500/30 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-l from-slate-950 via-indigo-950/90 to-slate-900 p-6 text-white relative border-b border-white/10">
              <button
                onClick={onClose}
                className="absolute top-5 left-5 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition-colors cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500 via-indigo-600 to-purple-600 flex items-center justify-center shadow-lg shadow-cyan-500/25 shrink-0 border border-white/15">
                  <Smartphone className="w-7 h-7 text-white" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-[11px] font-bold mb-1">
                    <Sparkles className="w-3 h-3" />
                    نسخة الهاتف وسطح المكتب المستقلة
                  </div>
                  <h2 className="text-xl font-black">تثبيت تطبيق Studio VO</h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    ثبّت الاستوديو كتطبيق مستقل على هاتفك أو حاسوبك بضغطة واحدة
                  </p>
                </div>
              </div>

              {/* Tabs */}
              <div className="grid grid-cols-3 gap-2 mt-5 bg-slate-950/70 p-1 rounded-xl border border-white/10">
                <button
                  onClick={() => setActiveTab('direct')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === 'direct'
                      ? 'bg-gradient-to-l from-cyan-500 to-indigo-600 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  تثبيت مباشر
                </button>
                <button
                  onClick={() => setActiveTab('qr')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === 'qr'
                      ? 'bg-gradient-to-l from-cyan-500 to-indigo-600 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  الرمز السريع للهاتف
                </button>
                <button
                  onClick={() => setActiveTab('guide')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === 'guide'
                      ? 'bg-gradient-to-l from-cyan-500 to-indigo-600 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  خطوات التثبيت
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 max-h-[70vh] overflow-y-auto bg-slate-950/60">
              {activeTab === 'direct' && (
                <div className="space-y-5">
                  {isStandalone ? (
                    <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center gap-3 text-emerald-200">
                      <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                      <div>
                        <p className="font-bold text-sm text-white">التطبيق مثبّت ويعمل بالفعل في الوضع المستقل!</p>
                        <p className="text-xs text-emerald-300 mt-0.5">
                          أنت تستخدم الآن نسخة التطبيق الكاملة المثبتة على جهازك.
                        </p>
                      </div>
                    </div>
                  ) : canNativeInstall ? (
                    <div className="p-5 rounded-2xl bg-gradient-to-l from-cyan-500/15 to-indigo-500/15 border border-cyan-400/30 text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-white flex items-center justify-center mx-auto shadow-md shadow-cyan-500/20">
                        <Download className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-white text-base">جهازك جاهز للتثبيت المباشر</h3>
                        <p className="text-xs text-slate-300 mt-1">
                          اضغط على الزر بالأسفل لإضافة أيقونة Studio VO إلى شاشتك الرئيسية وتشغيله كتطبيق كامل الشاشة.
                        </p>
                      </div>
                      <button
                        onClick={onTriggerNativeInstall}
                        className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-l from-cyan-500 via-indigo-600 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white font-black text-sm shadow-lg shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        تثبيت التطبيق على الجهاز الآن
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-slate-900/90 border border-white/10 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 flex items-center justify-center shrink-0 font-bold">
                          1
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-white">افتح الرابط في نافذة المتصفح المستقلة</h4>
                          <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                            إذا كنت تتصفح من داخل معاينة مضمّنة، افتح الرابط مباشرة في متصفح هاتفك لتفعيل زر التثبيت الفوري على الشاشة الرئيسية.
                          </p>
                        </div>
                      </div>
                      <a
                        href={appUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 px-4 rounded-xl bg-gradient-to-l from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        فتح التطبيق في نافذة مستقلة للتثبيت
                      </a>
                    </div>
                  )}

                  {/* Features grid */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-white/10 flex items-start gap-2.5">
                      <WifiOff className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-xs text-white">حفظ التسجيلات محلياً</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          استمع لمكتبة تسجيلاتك المحفوظة حتى بدون اتصال بالإنترنت
                        </p>
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-white/10 flex items-start gap-2.5">
                      <Smartphone className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-xs text-white">شاشة كاملة وسريعة</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          يعمل بأيقونة مستقلة على الهاتف بدون شريط عنوان المتصفح
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Share / Copy Link */}
                  <div className="pt-2 border-t border-white/10">
                    <label className="block text-xs font-bold text-slate-300 mb-2">
                      مشاركة رابط التطبيق المباشر مع هاتفك:
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={appUrl}
                        dir="ltr"
                        className="flex-1 bg-slate-900 border border-white/15 rounded-xl px-3 py-2.5 text-xs text-slate-200 select-all"
                      />
                      <button
                        onClick={handleCopyLink}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-100 text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">تم النسخ</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>نسخ</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={handleNativeShare}
                        className="px-3.5 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/30 text-cyan-200 text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                        title="مشاركة"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>مشاركة</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'qr' && (
                <div className="text-center space-y-4 py-2">
                  <div className="inline-block p-4 bg-white rounded-3xl border border-cyan-400/40 shadow-lg">
                    <img
                      src={qrImageUrl}
                      alt="رمز تثبيت التطبيق على الهاتف"
                      className="w-48 h-48 mx-auto rounded-xl"
                    />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-sm">امسح الرمز السريع بكاميرا هاتفك</h3>
                    <p className="text-xs text-slate-300 mt-1 max-w-xs mx-auto leading-relaxed">
                      وجّه كاميرا هاتفك نحو الرمز لفتح تطبيق Studio VO مباشرة على هاتفك وتثبيته على الشاشة الرئيسية.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'guide' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-bold text-xs flex items-center justify-center">
                        أ
                      </span>
                      <h4 className="font-bold text-sm text-white">التثبيت على هواتف أندرويد</h4>
                    </div>
                    <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                      <li>افتح رابط التطبيق في متصفح الهاتف.</li>
                      <li>اضغط على زر «تثبيت التطبيق» أعلى الصفحة، أو افتح قائمة المتصفح (⋮).</li>
                      <li>اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية».</li>
                      <li>ستظهر أيقونة Studio VO ضمن تطبيقات هاتفك فوراً.</li>
                    </ol>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 font-bold text-xs flex items-center justify-center">
                        ب
                      </span>
                      <h4 className="font-bold text-sm text-white">التثبيت على آيفون وآيباد</h4>
                    </div>
                    <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                      <li>افتح رابط التطبيق في متصفح سفاري على جهازك.</li>
                      <li>اضغط على أيقونة «مشاركة» في الشريط السفلي.</li>
                      <li>مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية».</li>
                      <li>اضغط «إضافة» في الزاوية العلوية ليظهر التطبيق على شاشتك.</li>
                    </ol>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
