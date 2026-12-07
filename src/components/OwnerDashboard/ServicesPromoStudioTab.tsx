import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Download, Copy, Check, Search, Image as ImageIcon, Layers,
  RotateCcw, Upload, Share2, BookOpen, LayoutGrid, SlidersHorizontal,
  Loader2, Sparkles
} from 'lucide-react';
import {
  PLATFORM_SERVICES_CATALOG,
  PlatformServicePromo,
  ServiceCategory,
} from '../../data/platformServicesCatalog';
import {
  PosterFormat,
  PosterTheme,
  POSTER_DIMENSIONS,
  PosterRenderConfig,
  renderPosterToCanvas,
  downloadPosterPng,
  downloadCleanArtwork,
} from '../../utils/posterCanvasRenderer';

type SocialChannel = 'facebook' | 'instagram' | 'whatsapp';

const CATEGORIES: ('الكل' | ServiceCategory)[] = [
  'الكل',
  'الخدمات الأساسية',
  'التواصل والذكاء الاصطناعي',
  'المختبرات والمحاكاة',
  'الأدوات والمكتبة',
  'الباقات والمنصة',
];

export const ServicesPromoStudioTab: React.FC = () => {
  const [viewMode, setViewMode] = useState<'studio' | 'catalog'>('studio');
  const [selectedCategory, setSelectedCategory] = useState<'الكل' | ServiceCategory>('الكل');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>(PLATFORM_SERVICES_CATALOG[0].id);

  // Poster Studio controls
  const [posterFormat, setPosterFormat] = useState<PosterFormat>('square');
  const [posterTheme, setPosterTheme] = useState<PosterTheme>('royal_navy');
  const [showPricingBar, setShowPricingBar] = useState<boolean>(true);
  const [customHeadline, setCustomHeadline] = useState<string>('');
  const [customTagline, setCustomTagline] = useState<string>('');
  const [customPoints, setCustomPoints] = useState<[string, string, string]>(['', '', '']);
  const [customCta, setCustomCta] = useState<string>('');
  const [customImageUrl, setCustomImageUrl] = useState<string>('');

  // Social caption controls
  const [activeChannel, setActiveChannel] = useState<SocialChannel>('facebook');
  const [editableCaption, setEditableCaption] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Render & Download states
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isRenderingPreview, setIsRenderingPreview] = useState<boolean>(false);
  const [downloadingSingle, setDownloadingSingle] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [catalogDownloadingId, setCatalogDownloadingId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PLATFORM_SERVICES_CATALOG.filter((item) => {
      if (selectedCategory !== 'الكل' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.headline.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  const activeService: PlatformServicePromo = useMemo(() => {
    return (
      PLATFORM_SERVICES_CATALOG.find((s) => s.id === selectedServiceId) ||
      filteredServices[0] ||
      PLATFORM_SERVICES_CATALOG[0]
    );
  }, [selectedServiceId, filteredServices]);

  // Reset editable poster fields when switching service
  useEffect(() => {
    setCustomHeadline(activeService.headline);
    setCustomTagline(activeService.tagline);
    setCustomPoints([...activeService.keyPoints] as [string, string, string]);
    setCustomCta(activeService.ctaBadge);
    setCustomImageUrl('');
  }, [activeService]);

  // Sync editable social caption when switching service or channel
  useEffect(() => {
    setEditableCaption(activeService.socialCaptions[activeChannel]);
  }, [activeService, activeChannel]);

  const currentRenderConfig: PosterRenderConfig = useMemo(
    () => ({
      format: posterFormat,
      theme: posterTheme,
      number: activeService.number,
      category: activeService.category,
      headline: customHeadline || activeService.headline,
      tagline: customTagline || activeService.tagline,
      keyPoints: customPoints,
      ctaBadge: customCta || activeService.ctaBadge,
      imageUrl: customImageUrl || activeService.imageUrl,
      showPricingBar,
    }),
    [
      posterFormat,
      posterTheme,
      activeService,
      customHeadline,
      customTagline,
      customPoints,
      customCta,
      customImageUrl,
      showPricingBar,
    ]
  );

  // Live Canvas preview update
  useEffect(() => {
    if (viewMode !== 'studio') return;
    let cancelled = false;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;

    setIsRenderingPreview(true);
    const timer = setTimeout(() => {
      renderPosterToCanvas(canvas, currentRenderConfig)
        .catch((err) => console.error('Poster render error:', err))
        .finally(() => {
          if (!cancelled) setIsRenderingPreview(false);
        });
    }, 80);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [viewMode, currentRenderConfig]);

  const handleResetCopy = () => {
    setCustomHeadline(activeService.headline);
    setCustomTagline(activeService.tagline);
    setCustomPoints([...activeService.keyPoints] as [string, string, string]);
    setCustomCta(activeService.ctaBadge);
    setCustomImageUrl('');
  };

  const handleUploadCustomImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadActivePoster = async () => {
    setDownloadingSingle(true);
    try {
      await downloadPosterPng(currentRenderConfig, activeService.id);
    } finally {
      setDownloadingSingle(false);
    }
  };

  const handleDownloadBatchAll = async () => {
    if (batchProgress) return;
    const list = filteredServices.length > 0 ? filteredServices : PLATFORM_SERVICES_CATALOG;
    setBatchProgress({ current: 0, total: list.length });

    try {
      for (let i = 0; i < list.length; i++) {
        const srv = list[i];
        setBatchProgress({ current: i + 1, total: list.length });
        await downloadPosterPng(
          {
            format: posterFormat,
            theme: posterTheme,
            number: srv.number,
            category: srv.category,
            headline: srv.headline,
            tagline: srv.tagline,
            keyPoints: srv.keyPoints,
            ctaBadge: srv.ctaBadge,
            imageUrl: srv.imageUrl,
            showPricingBar,
          },
          srv.id
        );
        // Brief pause so the browser queues each PNG cleanly
        await new Promise((r) => setTimeout(r, 380));
      }
    } finally {
      setBatchProgress(null);
    }
  };

  const handleDownloadCatalogPoster = async (srv: PlatformServicePromo) => {
    setCatalogDownloadingId(srv.id);
    try {
      await downloadPosterPng(
        {
          format: posterFormat,
          theme: posterTheme,
          number: srv.number,
          category: srv.category,
          headline: srv.headline,
          tagline: srv.tagline,
          keyPoints: srv.keyPoints,
          ctaBadge: srv.ctaBadge,
          imageUrl: srv.imageUrl,
          showPricingBar,
        },
        srv.id
      );
    } finally {
      setCatalogDownloadingId(null);
    }
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2200);
  };

  return (
    <div className="space-y-6 text-[#0F172A] dark:text-slate-100">
      {/* Top Studio Header Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 text-right">
          <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 font-medium">
            <span>التسويق والنشر الاجتماعي</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{PLATFORM_SERVICES_CATALOG.length} خدمة متكاملة</span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-white flex items-center gap-2">
            <Share2 className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400 shrink-0" />
            <span>دليل خدمات المنصة واستوديو تصميم بوسترات النشر</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 max-w-3xl leading-relaxed">
            شرح تفصيلي لكل خدمة من خدمات المنصة مع نصوص تسويقية جاهزة وبوسترات مصممة بدقة عالية للتحميل والنشر المباشر على فيسبوك وإنستغرام وواتساب.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* View Mode Segmented Control */}
          <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('studio')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'studio'
                  ? 'bg-white dark:bg-amber-400 text-[#0F172A] dark:text-slate-950 shadow-sm'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>استوديو التصميم</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('catalog')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'catalog'
                  ? 'bg-white dark:bg-amber-400 text-[#0F172A] dark:text-slate-950 shadow-sm'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>الدليل الشامل ({filteredServices.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadBatchAll}
            disabled={Boolean(batchProgress)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-black whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {batchProgress ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="font-mono tabular-nums">
                  جاري التحميل ({batchProgress.current}/{batchProgress.total})
                </span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>تحميل كل البوسترات ({filteredServices.length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Category Filter & Search Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#0EA5E9] text-white dark:bg-cyan-500/20 dark:text-cyan-300 dark:border dark:border-cyan-400/50'
                  : 'bg-slate-100 dark:bg-slate-900 text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن خدمة أو ميزة..."
            className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-[#0F172A] dark:text-white focus:border-[#0EA5E9] focus:outline-none"
          />
        </div>
      </div>

      {/* VIEW MODE 1: INTERACTIVE DESIGN STUDIO + SERVICE EXPLANATION */}
      {viewMode === 'studio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Right Rail (in RTL): Services List */}
          <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-4 space-y-3 lg:sticky lg:top-20 max-h-[680px] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-[#0F172A] dark:text-white">
                قائمة خدمات المنصة
              </h3>
              <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                {filteredServices.length} خدمة
              </span>
            </div>

            {filteredServices.length === 0 ? (
              <div className="py-10 text-center space-y-2 text-xs text-[#64748B] dark:text-slate-400">
                <p>لا توجد خدمات مطابقة لبحثك.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('الكل');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0EA5E9] dark:text-amber-400 font-bold cursor-pointer"
                >
                  عرض جميع الخدمات
                </button>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto pr-1 flex-1">
                {filteredServices.map((srv) => {
                  const isSelected = activeService.id === srv.id;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => setSelectedServiceId(srv.id)}
                      className={`w-full text-right p-2.5 rounded-xl border transition-all flex items-center gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-[#E0F2FE]/60 dark:bg-slate-900 border-[#0EA5E9] dark:border-amber-400'
                          : 'bg-white dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-[#0EA5E9]/60 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                        {failedImages[srv.id] ? (
                          <ImageIcon className="w-5 h-5 text-slate-400" />
                        ) : (
                          <img
                            src={srv.imageUrl}
                            alt={srv.title}
                            referrerPolicy="no-referrer"
                            onError={() => setFailedImages((prev) => ({ ...prev, [srv.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400 font-medium">
                          <span className="font-mono tabular-nums text-[#0EA5E9] dark:text-amber-400 font-bold">
                            {srv.number}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{srv.category}</span>
                        </div>
                        <p className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                          {srv.title}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Left Main Workspace (in RTL): Explanation + Poster Canvas + Captions */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. Service Detailed Explanation Card */}
            <section className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="space-y-1 text-right">
                  <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 font-medium">
                    <span className="font-mono tabular-nums text-[#0EA5E9] dark:text-amber-400 font-bold">
                      خدمة رقم {activeService.number}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeService.category}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-white">
                    {activeService.title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => downloadCleanArtwork(customImageUrl || activeService.imageUrl, activeService.id)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
                  <span>تحميل الصورة الأصلية (بدون نص)</span>
                </button>
              </div>

              <div className="space-y-3 text-right">
                <div>
                  <h4 className="text-xs font-bold text-[#64748B] dark:text-slate-400 mb-1 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#0EA5E9] dark:text-cyan-400" />
                    <span>شرح الخدمة وفائدتها للطالب</span>
                  </h4>
                  <p className="text-sm text-[#334155] dark:text-slate-200 leading-relaxed">
                    {activeService.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs font-bold text-[#64748B] dark:text-slate-400 block mb-1">
                      آلية عمل الخدمة:
                    </span>
                    <p className="text-xs font-bold text-[#0284C7] dark:text-cyan-300 leading-relaxed">
                      {activeService.mechanism}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#64748B] dark:text-slate-400 block mb-1">
                      أبرز المميزات للتسويق:
                    </span>
                    <ul className="space-y-1 text-xs text-[#334155] dark:text-slate-300">
                      {activeService.keyPoints.map((kp, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="text-[#0EA5E9] dark:text-amber-400 font-bold">•</span>
                          <span>{kp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Interactive Poster Studio (Preview + Customizer) */}
            <section className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-black text-[#0F172A] dark:text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
                    <span>استوديو تصميم وتحميل صورة البوستر</span>
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    الدقة الفعلية للتصدير: {POSTER_DIMENSIONS[posterFormat].width} × {POSTER_DIMENSIONS[posterFormat].height} px (PNG)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadActivePoster}
                  disabled={downloadingSingle}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-black whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 cursor-pointer shadow-sm"
                >
                  {downloadingSingle ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري التصدير...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>تحميل البوستر للنشر (PNG)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Live High-Res Canvas Preview */}
                <div className="xl:col-span-6 flex flex-col items-center gap-3">
                  <div className="w-full rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-center relative min-h-[300px]">
                    {isRenderingPreview && (
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-bold flex items-center gap-1.5 z-10">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>تحديث المعاينة</span>
                      </div>
                    )}
                    <canvas
                      ref={previewCanvasRef}
                      className={`max-w-full rounded-lg shadow-lg ${
                        posterFormat === 'story' ? 'max-h-[480px] w-auto' : 'w-full h-auto'
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400 text-center">
                    معاينة حية مطابقة تماماً للصورة التي سيتم تحميلها بدقة {POSTER_DIMENSIONS[posterFormat].label}
                  </p>
                </div>

                {/* Customization Controls */}
                <div className="xl:col-span-6 space-y-4 text-right">
                  {/* Format Selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#475569] dark:text-slate-300 block">
                      مقاس البوستر حسب المنصة:
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['square', 'story', 'landscape'] as PosterFormat[]).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setPosterFormat(fmt)}
                          className={`p-2 rounded-xl border text-center transition-colors cursor-pointer ${
                            posterFormat === fmt
                              ? 'bg-[#E0F2FE] dark:bg-amber-400/15 border-[#0EA5E9] dark:border-amber-400 text-[#0284C7] dark:text-amber-300'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-[#475569] dark:text-slate-400'
                          }`}
                        >
                          <span className="text-[11px] font-black block font-mono tabular-nums">
                            {POSTER_DIMENSIONS[fmt].label}
                          </span>
                          <span className="text-[10px] opacity-80 block mt-0.5">
                            {POSTER_DIMENSIONS[fmt].sub}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Visual Theme Selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#475569] dark:text-slate-300 block">
                      قالب الألوان والتصميم:
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'royal_navy', label: 'كحلي وذهبي', dot: 'bg-[#0B1E3B] border-amber-400' },
                        { id: 'clean_light', label: 'أبيض وسماوي', dot: 'bg-white border-sky-500' },
                        { id: 'deep_cyan', label: 'داكن وسيان', dot: 'bg-[#030E1A] border-cyan-400' },
                      ].map((th) => (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => setPosterTheme(th.id as PosterTheme)}
                          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            posterTheme === th.id
                              ? 'bg-[#E0F2FE] dark:bg-cyan-500/15 border-[#0EA5E9] dark:border-cyan-400 text-[#0284C7] dark:text-cyan-300'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-[#475569] dark:text-slate-400'
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full border-2 shrink-0 ${th.dot}`} />
                          <span className="truncate">{th.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Editable Poster Text Fields */}
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#475569] dark:text-slate-300">
                        تخصيص نصوص البوستر:
                      </span>
                      <button
                        type="button"
                        onClick={handleResetCopy}
                        className="flex items-center gap-1 text-[11px] font-bold text-[#0EA5E9] dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>استعادة النص الافتراضي</span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#64748B] dark:text-slate-400 mb-1">
                        العنوان الرئيسي على الصورة:
                      </label>
                      <input
                        type="text"
                        value={customHeadline}
                        onChange={(e) => setCustomHeadline(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white focus:border-[#0EA5E9] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#64748B] dark:text-slate-400 mb-1">
                        العنوان الفرعي:
                      </label>
                      <input
                        type="text"
                        value={customTagline}
                        onChange={(e) => setCustomTagline(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-[#0F172A] dark:text-white focus:border-[#0EA5E9] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                        النقاط المختصرة الثلاث:
                      </label>
                      {customPoints.map((pt, idx) => (
                        <input
                          key={idx}
                          type="text"
                          value={pt}
                          onChange={(e) => {
                            const next: [string, string, string] = [...customPoints] as [string, string, string];
                            next[idx] = e.target.value;
                            setCustomPoints(next);
                          }}
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-[#0F172A] dark:text-white focus:border-[#0EA5E9] focus:outline-none"
                        />
                      ))}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#64748B] dark:text-slate-400 mb-1">
                        شريط الدعوة السفلي (CTA):
                      </label>
                      <input
                        type="text"
                        value={customCta}
                        onChange={(e) => setCustomCta(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white focus:border-[#0EA5E9] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2 text-xs font-bold text-[#334155] dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showPricingBar}
                          onChange={(e) => setShowPricingBar(e.target.checked)}
                          className="w-4 h-4 rounded text-[#0EA5E9]"
                        />
                        <span>إظهار شريط الأسعار (6,000 / 10,000 ريال)</span>
                      </label>

                      <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-slate-200 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#0EA5E9] dark:text-amber-400" />
                        <span>تبديل الصورة</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadCustomImage}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 3. Ready-to-Publish Social Media Post Copy */}
            <section className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-[#0F172A] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
                    <span>نصوص النشر الجاهزة لمواقع التواصل الاجتماعي</span>
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                    اختر المنصة وانسخ النص أو عدّل عليه مباشرة قبل النشر مع البوستر
                  </p>
                </div>

                <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold">
                  {[
                    { id: 'facebook', label: 'فيسبوك / لينكدإن' },
                    { id: 'instagram', label: 'إنستغرام / تيك توك' },
                    { id: 'whatsapp', label: 'واتساب / تيليجرام' },
                  ].map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setActiveChannel(ch.id as SocialChannel)}
                      className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        activeChannel === ch.id
                          ? 'bg-white dark:bg-amber-400 text-[#0F172A] dark:text-slate-950 shadow-sm'
                          : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={7}
                value={editableCaption}
                onChange={(e) => setEditableCaption(e.target.value)}
                className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-[#0F172A] dark:text-slate-100 leading-relaxed focus:border-[#0EA5E9] focus:outline-none"
              />

              <div className="flex items-center justify-between flex-wrap gap-3">
                <span className="text-[11px] text-[#64748B] dark:text-slate-400 font-mono tabular-nums">
                  طول النص: {editableCaption.length} حرف
                </span>

                <button
                  type="button"
                  onClick={() => handleCopyText(editableCaption, `caption_${activeService.id}_${activeChannel}`)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  {copiedId === `caption_${activeService.id}_${activeChannel}` ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>تم نسخ نص المنشور!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>نسخ نص المنشور</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: FULL SERVICES GUIDE & GALLERY */}
      {viewMode === 'catalog' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredServices.map((srv) => (
            <article
              key={srv.id}
              className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-24 h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                    {failedImages[srv.id] ? (
                      <ImageIcon className="w-6 h-6 text-slate-400" />
                    ) : (
                      <img
                        src={srv.imageUrl}
                        alt={srv.title}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [srv.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 text-right space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 font-medium">
                      <span className="font-mono tabular-nums text-[#0EA5E9] dark:text-amber-400 font-bold">
                        {srv.number}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{srv.category}</span>
                    </div>
                    <h3 className="text-base font-black text-[#0F172A] dark:text-white leading-snug">
                      {srv.title}
                    </h3>
                    <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                      {srv.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs text-[#334155] dark:text-slate-300">
                  {srv.keyPoints.map((pt, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <span className="text-[#0EA5E9] dark:text-amber-400 font-bold">◆</span>
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadCatalogPoster(srv)}
                  disabled={catalogDownloadingId === srv.id}
                  className="flex-1 min-w-[140px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-black whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {catalogDownloadingId === srv.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>تحميل البوستر</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyText(srv.socialCaptions.facebook, `cat_${srv.id}`)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-slate-200 whitespace-nowrap cursor-pointer"
                >
                  {copiedId === `cat_${srv.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ المنشور</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedServiceId(srv.id);
                    setViewMode('studio');
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0284C7] dark:text-cyan-300 whitespace-nowrap cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>تعديل</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
