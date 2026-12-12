import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Video,
  Mic,
  Play,
  Pause,
  Download,
  Sparkles,
  RotateCcw,
  Upload,
  Music,
  Subtitles,
  Loader2,
  Check,
  Copy,
  AlertCircle,
  Film,
  Plus,
  Trash2,
  X,
  Volume2,
} from 'lucide-react';
import {
  VideoFormat,
  VideoThemeStyle,
  PromoVideoScene,
  VIDEO_FORMATS,
  PROMO_ARTWORK_LIBRARY,
  DEFAULT_YEMENI_AD_SCENES,
  computeSceneTimeline,
  preloadVideoAssets,
  renderPromoVideoFrame,
  base64ToAudioBlob,
  decodeAudioBlob,
  scheduleAmbientBed,
  exportPromoVideoFile,
  triggerBlobDownload,
} from '../../utils/promoVideoEngine';

interface PromoVideoStudioTabProps {
  ownerToken?: string | null;
}

type VoiceDialect = 'general_yemeni' | 'sanaani' | 'taizzi_adeni';
type VoiceStyle = 'enthusiastic_ad' | 'calm_mentor' | 'energetic_youth';
type VoiceName = 'Fenrir' | 'Puck' | 'Charon' | 'Kore' | 'Zephyr';
type DurationMode = 'short_25s' | 'medium_45s' | 'full_65s';

const VOICE_OPTIONS: { id: VoiceName; label: string; desc: string }[] = [
  { id: 'Fenrir', label: 'فهد (صوت إعلاني فخم)', desc: 'رجالي عميق ومؤثر للحملات الممولة' },
  { id: 'Puck', label: 'عمر (شبابي حماسي)', desc: 'نشيط ومناسب لريلز وتيك توك' },
  { id: 'Charon', label: 'د. صالح (وقور وهادئ)', desc: 'نبرة أستاذ جامعي موثوقة' },
  { id: 'Kore', label: 'أروى (صوت واضح ومشرق)', desc: 'صوت نسائي سلس وواضح' },
  { id: 'Zephyr', label: 'ياسمين (ودي وقريب)', desc: 'نبرة طبيعية دافئة' },
];

const AD_CAPTIONS = {
  meta_ad: `🚀 يا مهندس الميكاترونكس في اليمن.. كل ما تحتاجه للتفوق الهندسي صار في جوالك!

منصة دكتور الميكاترونكس الذكي تجمع لك:
🎓 قاعة المحاضرات الذكية بالسبورة التفاعلية والصوت
🤖 8 مختبرات ثلاثية الأبعاد (روبوتات، أردوينو، تحكم، دوائر كهربائية)
🧠 تلخيص فوري لملفات PDF وحل المسائل خطوة بخطوة
👨‍🏫 اسأل الدكتور الذكي في أي وقت
📚 المكتبة الهندسية + الحاسبات الهندسية + مشاريع التخرج

🎁 جرّب المنصة مجاناً لمدة 24 ساعة الآن!
💳 باقة الترم: 6,000 ريال يمني | الباقة السنوية: 10,000 ريال يمني فقط

👇 ابدأ رحلتك نحو الاحتراف الهندسي الآن:
https://dr-mechasmart.online

#الميكاترونكس #دكتور_الميكاترونكس_الذكي #هندسة_الميكاترونكس #طلاب_اليمن #تعليم_هندسي`,
};

function formatSecClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const PromoVideoStudioTab: React.FC<PromoVideoStudioTabProps> = ({ ownerToken }) => {
  const [scenes, setScenes] = useState<PromoVideoScene[]>(() =>
    DEFAULT_YEMENI_AD_SCENES.map((s) => ({ ...s }))
  );
  const [expandedSceneId, setExpandedSceneId] = useState<string>(DEFAULT_YEMENI_AD_SCENES[0].id);

  // Format & visual options
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('reels_9_16');
  const [videoTheme, setVideoTheme] = useState<VideoThemeStyle>('cyber_navy');
  const [showSubtitles, setShowSubtitles] = useState<boolean>(true);
  const [includeAmbientBed, setIncludeAmbientBed] = useState<boolean>(true);

  // Yemeni voiceover config
  const [dialectRegion, setDialectRegion] = useState<VoiceDialect>('general_yemeni');
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>('enthusiastic_ad');
  const [voiceName, setVoiceName] = useState<VoiceName>('Fenrir');
  const [durationMode, setDurationMode] = useState<DurationMode>('medium_45s');

  // Audio state
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioObjectUrl, setAudioObjectUrl] = useState<string | null>(null);
  const [audioDurationSec, setAudioDurationSec] = useState<number | null>(null);
  const [audioSourceLabel, setAudioSourceLabel] = useState<string>('');
  const [generatingScript, setGeneratingScript] = useState<boolean>(false);
  const [generatingVoice, setGeneratingVoice] = useState<boolean>(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  // Player state
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const assetsRef = useRef<Map<string, HTMLImageElement | null>>(new Map());
  const [assetsReadyTick, setAssetsReadyTick] = useState(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);

  // Playback audio refs
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const playbackVoiceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const playbackStopAmbientRef = useRef<(() => void) | null>(null);
  const playbackRafRef = useRef<number>(0);

  // Export state
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportedVideo, setExportedVideo] = useState<{
    blob: Blob;
    ext: 'mp4' | 'webm';
    durationSec: number;
  } | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const [copiedAdText, setCopiedAdText] = useState<boolean>(false);

  const totalDurationSec = useMemo(() => {
    if (audioDurationSec && audioDurationSec > 2) return audioDurationSec;
    return Math.max(scenes.length * 4.5, 10);
  }, [audioDurationSec, scenes.length]);

  const timeline = useMemo(
    () => computeSceneTimeline(scenes, totalDurationSec),
    [scenes, totalDurationSec]
  );

  const fullNarrationScript = useMemo(
    () => scenes.map((s) => s.narration.trim()).filter(Boolean).join(' '),
    [scenes]
  );

  // Manage object URL lifecycle
  useEffect(() => {
    return () => {
      if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
    };
  }, [audioObjectUrl]);

  // Preload scene artwork whenever imageUrl changes
  useEffect(() => {
    let active = true;
    preloadVideoAssets(scenes).then((map) => {
      if (!active) return;
      assetsRef.current = map;
      setAssetsReadyTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, [scenes]);

  // Draw canvas frame whenever idle state changes
  const drawCurrentFrame = useCallback(
    (timeSec: number) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const spec = VIDEO_FORMATS[videoFormat];
      if (canvas.width !== spec.width || canvas.height !== spec.height) {
        canvas.width = spec.width;
        canvas.height = spec.height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderPromoVideoFrame(ctx, {
        format: videoFormat,
        theme: videoTheme,
        timeline,
        currentTimeSec: timeSec,
        totalDurationSec,
        assets: assetsRef.current,
        showSubtitles,
      });
    },
    [videoFormat, videoTheme, timeline, totalDurationSec, showSubtitles]
  );

  useEffect(() => {
    if (!isPlaying) {
      drawCurrentFrame(currentTimeSec);
    }
  }, [isPlaying, currentTimeSec, assetsReadyTick, drawCurrentFrame]);

  const stopPlayback = useCallback(() => {
    if (playbackRafRef.current) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = 0;
    }
    if (playbackVoiceNodeRef.current) {
      try {
        playbackVoiceNodeRef.current.stop();
        playbackVoiceNodeRef.current.disconnect();
      } catch {}
      playbackVoiceNodeRef.current = null;
    }
    if (playbackStopAmbientRef.current) {
      playbackStopAmbientRef.current();
      playbackStopAmbientRef.current = null;
    }
    if (playbackCtxRef.current && playbackCtxRef.current.state !== 'closed') {
      playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
      exportAbortRef.current?.abort();
    };
  }, [stopPlayback]);

  const startPlayback = async (fromSec: number) => {
    stopPlayback();
    const startOffset = fromSec >= totalDurationSec - 0.15 ? 0 : Math.max(0, fromSec);
    setCurrentTimeSec(startOffset);

    try {
      const ctx = new window.AudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      playbackCtxRef.current = ctx;

      const remainingSec = Math.max(0.5, totalDurationSec - startOffset);
      const startAt = ctx.currentTime + 0.04;

      if (audioBlob) {
        const buffer = await decodeAudioBlob(audioBlob, ctx);
        if (startOffset < buffer.duration) {
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(ctx.destination);
          src.start(startAt, startOffset);
          playbackVoiceNodeRef.current = src;
        }
      }

      if (includeAmbientBed) {
        playbackStopAmbientRef.current = scheduleAmbientBed(
          ctx,
          ctx.destination,
          startAt,
          remainingSec
        );
      }

      setIsPlaying(true);
      const wallStart = performance.now();

      const frameLoop = () => {
        const elapsed = (performance.now() - wallStart) / 1000;
        const pos = Math.min(totalDurationSec, startOffset + elapsed);
        setCurrentTimeSec(pos);
        drawCurrentFrame(pos);

        if (pos >= totalDurationSec) {
          stopPlayback();
          setCurrentTimeSec(0);
          return;
        }
        playbackRafRef.current = requestAnimationFrame(frameLoop);
      };
      playbackRafRef.current = requestAnimationFrame(frameLoop);
    } catch (err: any) {
      stopPlayback();
      setStatusError(err?.message || 'تعذر تشغيل معاينة الفيديو.');
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback(currentTimeSec);
    }
  };

  const handleGenerateYemeniScript = async () => {
    if (!ownerToken) {
      setStatusError('جلسة المالك غير نشطة. يرجى تسجيل الدخول مجدداً.');
      return;
    }
    stopPlayback();
    setStatusError(null);
    setStatusSuccess(null);
    setGeneratingScript(true);

    try {
      const res = await fetch('/api/owner/promo-script', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          durationMode,
          dialectRegion,
          campaignGoal: 'إعلان ممول يشرح خدمات منصة دكتور الميكاترونكس الذكي للطلاب في اليمن',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.scenes)) {
        throw new Error(data.error || 'تعذر توليد السكريبت اليمني.');
      }

      setScenes((prev) =>
        data.scenes.map((sc: any, idx: number) => ({
          id: `ai-scene-${idx + 1}-${Date.now()}`,
          badge: sc.badge || prev[idx % prev.length]?.badge || 'منصة دكتور الميكاترونكس',
          headline: sc.headline || '',
          subtitle: sc.subtitle || '',
          narration: sc.narration || '',
          imageUrl:
            prev[idx]?.imageUrl ||
            PROMO_ARTWORK_LIBRARY[idx % PROMO_ARTWORK_LIBRARY.length].url,
        }))
      );
      setStatusSuccess('تم توليد سكريبت إعلاني جديد باللهجة اليمنية! يمكنك الآن توليد التعليق الصوتي.');
    } catch (err: any) {
      setStatusError(err?.message || 'حدث خطأ أثناء توليد السكريبت.');
    } finally {
      setGeneratingScript(false);
    }
  };

  const handleGenerateYemeniVoiceover = async () => {
    if (!ownerToken) {
      setStatusError('جلسة المالك غير نشطة. يرجى تسجيل الدخول مجدداً.');
      return;
    }
    if (fullNarrationScript.length < 10) {
      setStatusError('يرجى كتابة نص التعليق الصوتي في المشاهد قبل التوليد.');
      return;
    }

    stopPlayback();
    setStatusError(null);
    setStatusSuccess(null);
    setGeneratingVoice(true);

    try {
      const res = await fetch('/api/owner/promo-voiceover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({
          scriptText: fullNarrationScript,
          voiceStyle,
          voiceName,
          dialectRegion,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.audioBase64) {
        throw new Error(data.error || 'تعذر توليد التعليق الصوتي اليمني.');
      }

      const blob = base64ToAudioBlob(data.audioBase64, data.mimeType || 'audio/wav');
      const decoded = await decodeAudioBlob(blob);

      if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
      const nextUrl = URL.createObjectURL(blob);

      setAudioBlob(blob);
      setAudioObjectUrl(nextUrl);
      setAudioDurationSec(decoded.duration);
      setAudioSourceLabel(
        `تعليق يمني بالذكاء الاصطناعي (${VOICE_OPTIONS.find((v) => v.id === voiceName)?.label || voiceName})`
      );
      setCurrentTimeSec(0);
      setStatusSuccess(
        `تم توليد التعليق الصوتي اليمني بنجاح (${decoded.duration.toFixed(1)} ثانية) ومزامنته مع مشاهد الفيديو!`
      );
    } catch (err: any) {
      setStatusError(err?.message || 'فشل توليد التعليق الصوتي.');
    } finally {
      setGeneratingVoice(false);
    }
  };

  const handleUploadCustomAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopPlayback();
    setStatusError(null);
    setStatusSuccess(null);

    try {
      const decoded = await decodeAudioBlob(file);
      if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
      const nextUrl = URL.createObjectURL(file);
      setAudioBlob(file);
      setAudioObjectUrl(nextUrl);
      setAudioDurationSec(decoded.duration);
      setAudioSourceLabel(`ملف مرفوع: ${file.name}`);
      setCurrentTimeSec(0);
      setStatusSuccess(`تم تحميل ملف الصوت بنجاح (${decoded.duration.toFixed(1)} ثانية).`);
    } catch {
      setStatusError('تعذر قراءة الملف الصوتي. يرجى اختيار ملف WAV أو MP3 أو M4A صالح.');
    }
  };

  const handleExportVideo = async () => {
    stopPlayback();
    setStatusError(null);
    setStatusSuccess(null);
    setIsExporting(true);
    setExportProgress(0);
    setExportedVideo(null);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportPromoVideoFile({
        format: videoFormat,
        theme: videoTheme,
        scenes,
        audioBlob,
        includeAmbientBed,
        showSubtitles,
        onProgress: setExportProgress,
        abortSignal: controller.signal,
      });

      setExportedVideo({
        blob: result.blob,
        ext: result.ext,
        durationSec: result.durationSec,
      });
      const filename = `dr-mecha-yemeni-ad-${videoFormat}.${result.ext}`;
      triggerBlobDownload(result.blob, filename);
      setStatusSuccess(
        `تم تصدير فيديو الحملة بنجاح بصيغة ${result.ext.toUpperCase()} (${(result.blob.size / (1024 * 1024)).toFixed(2)} MB)!`
      );
    } catch (err: any) {
      setStatusError(err?.message || 'تعذر تصدير ملف الفيديو.');
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  };

  const updateSceneField = (id: string, patch: Partial<PromoVideoScene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleAddScene = () => {
    const idx = scenes.length + 1;
    const nextScene: PromoVideoScene = {
      id: `custom-scene-${Date.now()}`,
      badge: 'ميزة إضافية في المنصة',
      headline: `خدمة هندسية متقدمة #${idx}`,
      subtitle: 'وصف مختصر يظهر للمشاهد في الإعلان الممول',
      narration: 'ومع منصة دكتور الميكاترونكس الذكي، كل المواد الصعبة تصبح سهلة ومفهومة.',
      imageUrl: PROMO_ARTWORK_LIBRARY[idx % PROMO_ARTWORK_LIBRARY.length].url,
    };
    setScenes((prev) => [...prev, nextScene]);
    setExpandedSceneId(nextScene.id);
  };

  const handleRemoveScene = (id: string) => {
    if (scenes.length <= 2) return;
    setScenes((prev) => prev.filter((s) => s.id !== id));
  };

  const handleResetDefaults = () => {
    stopPlayback();
    setScenes(DEFAULT_YEMENI_AD_SCENES.map((s) => ({ ...s })));
    setExpandedSceneId(DEFAULT_YEMENI_AD_SCENES[0].id);
    setStatusSuccess('تمت استعادة المشاهد والسكريبت اليمني الافتراضي.');
    setStatusError(null);
  };

  const handleCopyAdCopy = () => {
    navigator.clipboard.writeText(AD_CAPTIONS.meta_ad).then(() => {
      setCopiedAdText(true);
      setTimeout(() => setCopiedAdText(false), 2000);
    });
  };

  return (
    <div className="space-y-6">
      {/* Studio Intro Header */}
      <div className="champagne-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-slate-200 dark:border-slate-700/70">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
            <Film className="w-6 h-6 text-[#0EA5E9] dark:text-sky-400" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A] dark:text-white">
              استوديو فيديو الحملات الممولة (تعليق صوتي يمني)
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-400 mt-1">
              أنشئ فيديو إعلاني احترافي يشرح خدمات منصة الدكتور الذكي بلهجة يمنية أصيلة، وصدّره فوراً بمقاسات تيك توك وريلز وفيسبوك ويوتيوب.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة السكريبت الافتراضي</span>
          </button>
        </div>
      </div>

      {/* Status Banners */}
      {statusError && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{statusError}</span>
          </div>
          <button onClick={() => setStatusError(null)} className="p-1 hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusSuccess && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusSuccess}</span>
          </div>
          <button onClick={() => setStatusSuccess(null)} className="p-1 hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main 12-Col Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT/START (7 Cols): Voiceover Generator + Scenes Editor */}
        <div className="xl:col-span-7 space-y-6">
          {/* Card 1: Yemeni Voiceover Studio */}
          <div className="champagne-card rounded-2xl p-5 border border-slate-200 dark:border-slate-700/70 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Mic className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400" />
                <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white">
                  1. إعداد وتوليد التعليق الصوتي اليمني
                </h3>
              </div>
              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-500/10 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">
                {fullNarrationScript.split(/\s+/).filter(Boolean).length} كلمة •{' '}
                {audioDurationSec ? `${audioDurationSec.toFixed(1)}ث` : `~${Math.round(totalDurationSec)}ث`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                  اللهجة اليمنية
                </label>
                <select
                  value={dialectRegion}
                  onChange={(e) => setDialectRegion(e.target.value as VoiceDialect)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white"
                >
                  <option value="general_yemeni">يمنية بيضاء (شاملة)</option>
                  <option value="sanaani">صنعانية أصيلة</option>
                  <option value="taizzi_adeni">تعزية / عدنية</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                  أسلوب الإلقاء الإعلاني
                </label>
                <select
                  value={voiceStyle}
                  onChange={(e) => setVoiceStyle(e.target.value as VoiceStyle)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white"
                >
                  <option value="enthusiastic_ad">إعلان ممول حماسي</option>
                  <option value="energetic_youth">شبابي سريع (Reels/TikTok)</option>
                  <option value="calm_mentor">نبرة دكتور خبير وموثوق</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                  المعلق الصوتي
                </label>
                <select
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value as VoiceName)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                  مدة السكريبت عند التوليد
                </label>
                <select
                  value={durationMode}
                  onChange={(e) => setDurationMode(e.target.value as DurationMode)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white"
                >
                  <option value="short_25s">سريع 25 ثانية (Reels)</option>
                  <option value="medium_45s">متوازن 45 ثانية (ممّول)</option>
                  <option value="full_65s">شرح تفصيلي 60 ثانية</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleGenerateYemeniVoiceover}
                disabled={generatingVoice || isExporting}
                className="px-4 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-60 text-white dark:bg-gradient-to-r dark:from-amber-500 dark:to-amber-600 dark:text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-md transition-all"
              >
                {generatingVoice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
                <span>
                  {generatingVoice
                    ? 'جاري توليد الصوت اليمني...'
                    : 'توليد التعليق الصوتي اليمني الآن'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleGenerateYemeniScript}
                disabled={generatingScript || generatingVoice}
                className="px-3.5 py-2.5 rounded-xl border border-sky-300 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-500/10 hover:bg-sky-100 dark:hover:bg-sky-500/20 disabled:opacity-60 text-[#0284C7] dark:text-sky-300 text-xs font-bold flex items-center gap-2 transition-colors"
              >
                {generatingScript ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>صياغة سكريبت يمني جديد</span>
              </button>

              <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5 transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>رفع تسجيل صوتي جاهز</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadCustomAudio}
                  className="hidden"
                />
              </label>
            </div>

            {/* Active Audio Preview Strip */}
            {audioObjectUrl && audioBlob && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{audioSourceLabel}</span>
                    {audioDurationSec && (
                      <span className="font-mono text-[11px] bg-emerald-500/15 px-2 py-0.5 rounded">
                        {audioDurationSec.toFixed(1)}s
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => triggerBlobDownload(audioBlob, 'dr-mecha-yemeni-voiceover.wav')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل الصوت فقط (WAV)</span>
                  </button>
                </div>
                <audio controls src={audioObjectUrl} className="w-full h-9" />
              </div>
            )}
          </div>

          {/* Card 2: Scenes Editor */}
          <div className="champagne-card rounded-2xl p-5 border border-slate-200 dark:border-slate-700/70 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Video className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400" />
                <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white">
                  2. مشاهد الفيديو والخدمات ({scenes.length} مشاهد)
                </h3>
              </div>
              <button
                type="button"
                onClick={handleAddScene}
                className="px-3 py-1.5 rounded-xl border border-sky-300 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-500/10 text-[#0284C7] dark:text-sky-300 text-xs font-bold flex items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-500/20"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة مشهد</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {timeline.map((seg) => {
                const sc = seg.scene;
                const isOpen = expandedSceneId === sc.id;
                return (
                  <div
                    key={sc.id}
                    className={`rounded-xl border transition-colors ${
                      isOpen
                        ? 'border-[#0EA5E9] dark:border-amber-500/60 bg-sky-50/40 dark:bg-slate-900/80'
                        : 'border-slate-200 dark:border-slate-700/60 bg-white/60 dark:bg-slate-900/40'
                    }`}
                  >
                    <div
                      onClick={() => {
                        setExpandedSceneId(sc.id);
                        if (!isPlaying) setCurrentTimeSec(seg.startSec + 0.15);
                      }}
                      className="p-3 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={sc.imageUrl}
                          alt={sc.headline}
                          className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[#0F172A] dark:text-slate-300">
                              #{seg.index + 1}
                            </span>
                            <span className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-white truncate">
                              {sc.headline || 'مشهد بدون عنوان'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#475569] dark:text-slate-400 truncate mt-0.5">
                            {sc.narration}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono font-bold text-[#0284C7] dark:text-amber-400">
                          {seg.durationSec.toFixed(1)}s
                        </span>
                        {scenes.length > 2 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveScene(sc.id);
                            }}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="حذف المشهد"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isOpen && (
                      <div className="px-3.5 pb-4 pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                              الشارة العلوية (Badge)
                            </label>
                            <input
                              type="text"
                              value={sc.badge}
                              onChange={(e) => updateSceneField(sc.id, { badge: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-[#0F172A] dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                              صورة خلفية المشهد
                            </label>
                            <select
                              value={sc.imageUrl}
                              onChange={(e) => updateSceneField(sc.id, { imageUrl: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-[#0F172A] dark:text-white"
                            >
                              {PROMO_ARTWORK_LIBRARY.map((art) => (
                                <option key={art.url} value={art.url}>
                                  {art.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                            العنوان الرئيسي في الفيديو
                          </label>
                          <input
                            type="text"
                            value={sc.headline}
                            onChange={(e) => updateSceneField(sc.id, { headline: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                            السطر التوضيحي
                          </label>
                          <input
                            type="text"
                            value={sc.subtitle}
                            onChange={(e) => updateSceneField(sc.id, { subtitle: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-[#0F172A] dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-400 mb-1">
                            التعليق الصوتي اليمني لهذا المشهد
                          </label>
                          <textarea
                            rows={2}
                            value={sc.narration}
                            onChange={(e) => updateSceneField(sc.id, { narration: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F172A] dark:text-white leading-relaxed"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT/END (5 Cols): Live Video Player + Campaign Format & Export */}
        <div className="xl:col-span-5 space-y-5 xl:sticky xl:top-4">
          <div className="champagne-card rounded-2xl p-5 border border-slate-200 dark:border-slate-700/70 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white">
                3. المعاينة الحية والتصدير للحملات
              </h3>
              <span className="text-[11px] font-mono font-bold text-[#0284C7] dark:text-amber-400">
                30 FPS HD
              </span>
            </div>

            {/* Aspect Ratio Selector */}
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(VIDEO_FORMATS) as VideoFormat[]).map((fmtKey) => {
                const f = VIDEO_FORMATS[fmtKey];
                const active = videoFormat === fmtKey;
                return (
                  <button
                    key={fmtKey}
                    type="button"
                    onClick={() => {
                      stopPlayback();
                      setVideoFormat(fmtKey);
                    }}
                    className={`p-2 rounded-xl border text-center transition-all ${
                      active
                        ? 'border-[#0EA5E9] bg-[#E0F2FE]/80 dark:border-amber-500 dark:bg-amber-500/15 text-[#0F172A] dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 text-[#475569] dark:text-slate-400'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold">
                      {fmtKey === 'reels_9_16' ? '9:16 عمودي' : fmtKey === 'feed_1_1' ? '1:1 مربع' : '16:9 عرضي'}
                    </div>
                    <div className="text-[10px] opacity-80 truncate mt-0.5">
                      {fmtKey === 'reels_9_16' ? 'تيك توك / ريلز' : fmtKey === 'feed_1_1' ? 'فيسبوك / إنستا' : 'يوتيوب / ويب'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Visual Style + Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'cyber_navy', label: 'كحلي تقني' },
                    { id: 'emerald_gold', label: 'زمردي ذهبي' },
                    { id: 'royal_cyan', label: 'سماوي ملكي' },
                  ] as { id: VideoThemeStyle; label: string }[]
                ).map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setVideoTheme(th.id)}
                    className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] transition-colors ${
                      videoTheme === th.id
                        ? 'bg-[#0EA5E9] text-white border-[#0EA5E9] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                        : 'border-slate-300 dark:border-slate-700 text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#0F172A] dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showSubtitles}
                    onChange={(e) => setShowSubtitles(e.target.checked)}
                    className="rounded accent-[#0EA5E9]"
                  />
                  <Subtitles className="w-3.5 h-3.5" />
                  <span>ترجمة</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#0F172A] dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeAmbientBed}
                    onChange={(e) => setIncludeAmbientBed(e.target.checked)}
                    className="rounded accent-[#0EA5E9]"
                  />
                  <Music className="w-3.5 h-3.5" />
                  <span>خلفية صوتية</span>
                </label>
              </div>
            </div>

            {/* Canvas Viewport Preview */}
            <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-center">
              <canvas
                ref={previewCanvasRef}
                className={`rounded-xl shadow-2xl max-w-full ${
                  videoFormat === 'reels_9_16'
                    ? 'max-h-[430px] w-auto'
                    : videoFormat === 'feed_1_1'
                      ? 'max-h-[360px] w-auto'
                      : 'w-full h-auto'
                }`}
              />
            </div>

            {/* Player Timeline Controls */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  disabled={isExporting}
                  className="w-10 h-10 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 flex items-center justify-center shrink-0 shadow transition-colors"
                  title={isPlaying ? 'إيقاف مؤقت' : 'تشغيل المعاينة'}
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                </button>

                <input
                  type="range"
                  min={0}
                  max={totalDurationSec}
                  step={0.05}
                  value={currentTimeSec}
                  onChange={(e) => {
                    const next = parseFloat(e.target.value);
                    if (isPlaying) {
                      startPlayback(next);
                    } else {
                      setCurrentTimeSec(next);
                    }
                  }}
                  className="w-full accent-[#0EA5E9] dark:accent-amber-500 cursor-pointer"
                />

                <span className="text-[11px] font-mono font-bold text-[#475569] dark:text-slate-300 shrink-0 tabular-nums">
                  {formatSecClock(currentTimeSec)} / {formatSecClock(totalDurationSec)}
                </span>
              </div>

              {!audioBlob && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3 py-1.5">
                  تلميح: اضغط "توليد التعليق الصوتي اليمني الآن" لدمج الصوت اليمني مع مشاهد الفيديو قبل التصدير.
                </p>
              )}
            </div>

            {/* Video Export Button & Progress */}
            <div className="pt-1 space-y-2.5">
              {!isExporting ? (
                <button
                  type="button"
                  onClick={handleExportVideo}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] hover:brightness-110 dark:from-amber-500 dark:to-amber-600 text-white dark:text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>تصدير وتحميل فيديو الإعلان ({VIDEO_FORMATS[videoFormat].width}×{VIDEO_FORMATS[videoFormat].height})</span>
                </button>
              ) : (
                <div className="rounded-xl border border-sky-300 dark:border-amber-500/40 bg-sky-50 dark:bg-slate-900 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F172A] dark:text-white">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0EA5E9] dark:text-amber-400" />
                      جاري تسجيل ودمج الصوت والفيديو...
                    </span>
                    <span className="font-mono tabular-nums">{exportProgress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#0EA5E9] dark:bg-amber-500 transition-all duration-150"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => exportAbortRef.current?.abort()}
                    className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    إلغاء التصدير
                  </button>
                </div>
              )}

              {exportedVideo && !isExporting && (
                <button
                  type="button"
                  onClick={() =>
                    triggerBlobDownload(
                      exportedVideo.blob,
                      `dr-mecha-yemeni-ad-${videoFormat}.${exportedVideo.ext}`
                    )
                  }
                  className="w-full py-2 px-3 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    إعادة تنزيل الفيديو المصدر ({exportedVideo.ext.toUpperCase()} •{' '}
                    {(exportedVideo.blob.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Sponsored Ad Caption Helper */}
          <div className="champagne-card rounded-2xl p-4 border border-slate-200 dark:border-slate-700/70 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                نص الإعلان الممول الجاهز للنشر (Facebook / TikTok / Instagram)
              </span>
              <button
                type="button"
                onClick={handleCopyAdCopy}
                className="px-2.5 py-1 rounded-lg bg-[#0EA5E9]/10 hover:bg-[#0EA5E9]/20 text-[#0284C7] dark:text-sky-300 text-[11px] font-bold flex items-center gap-1"
              >
                {copiedAdText ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedAdText ? 'تم النسخ' : 'نسخ النص'}</span>
              </button>
            </div>
            <pre className="text-[11px] text-[#475569] dark:text-slate-300 whitespace-pre-wrap font-sans leading-relaxed max-h-40 overflow-y-auto bg-slate-50 dark:bg-slate-900/70 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
              {AD_CAPTIONS.meta_ad}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
