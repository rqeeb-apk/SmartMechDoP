import { OFFICIAL_LOGO_URL } from '../services/storage';

export type VideoFormat = 'reels_9_16' | 'feed_1_1' | 'landscape_16_9';
export type VideoThemeStyle = 'cyber_navy' | 'emerald_gold' | 'royal_cyan';

export interface PromoVideoScene {
  id: string;
  badge: string;
  headline: string;
  subtitle: string;
  narration: string;
  imageUrl: string;
}

export interface VideoFormatSpec {
  id: VideoFormat;
  width: number;
  height: number;
  label: string;
  subLabel: string;
  aspectCss: string;
}

export const VIDEO_FORMATS: Record<VideoFormat, VideoFormatSpec> = {
  reels_9_16: {
    id: 'reels_9_16',
    width: 720,
    height: 1280,
    label: 'عمودي 9:16 (Reels & TikTok)',
    subLabel: 'تيك توك، إنستغرام ريلز، حالات واتساب، شورتس',
    aspectCss: 'aspect-[9/16]',
  },
  feed_1_1: {
    id: 'feed_1_1',
    width: 960,
    height: 960,
    label: 'مربع 1:1 (Facebook & Instagram)',
    subLabel: 'منشورات وحملات فيسبوك وإنستغرام الممولة',
    aspectCss: 'aspect-square',
  },
  landscape_16_9: {
    id: 'landscape_16_9',
    width: 1280,
    height: 720,
    label: 'عرضي 16:9 (YouTube & Ads)',
    subLabel: 'إعلانات يوتيوب وصفحات الهبوط وفيسبوك',
    aspectCss: 'aspect-video',
  },
};

export const PROMO_ARTWORK_LIBRARY: { label: string; url: string }[] = [
  { label: 'واجهة الميكاترونكس 3D', url: '/assets/promo/hero_mechatronics_3d_1796850397117.jpg' },
  { label: 'استعراض المنصة الشامل', url: '/assets/promo/promo_platform_showcase_1796668908357.jpg' },
  { label: 'اسأل الدكتور الذكي', url: '/assets/promo/promo_ask_doctor_1796668907149.jpg' },
  { label: 'المختبر ثلاثي الأبعاد', url: '/assets/theme/card_lab_3d.png' },
  { label: 'تحليل PDF والملفات', url: '/assets/promo/promo_upload_analyze_1796668907466.jpg' },
  { label: 'قاعة المحاضرات الذكية', url: '/assets/theme/card_lecture_hall.png' },
  { label: 'باقات الاشتراك والتجربة', url: '/assets/promo/promo_pricing_pass_1796668908061.jpg' },
  { label: 'مركز الشروحات والفيديو', url: '/assets/promo/promo_video_center_1796668907023.jpg' },
  { label: 'مختبر الروبوتات', url: '/assets/theme/lab_robotics.png' },
  { label: 'المكتبة الهندسية', url: '/assets/theme/card_library.png' },
  { label: 'الحاسبات الهندسية', url: '/assets/theme/card_calculators.png' },
  { label: 'المشاريع التطبيقية', url: '/assets/theme/card_projects_robot.png' },
];

export const DEFAULT_YEMENI_AD_SCENES: PromoVideoScene[] = [
  {
    id: 'scene-1-hook',
    badge: 'منصة الميكاترونكس الأولى باليمن',
    headline: 'يا طالب الميكاترونكس.. مستقبلك الهندسي بدأ الآن!',
    subtitle: 'أول منصة تعليمية ذكية تجمع الذكاء الاصطناعي والمحاكاة 3D في مكان واحد',
    narration:
      'يا مهندس الميكاترونكس! تعبت من تشتت المراجع والمحاضرات المعقدة؟ منصة دكتور الميكاترونكس الذكي جمعت لك الجامعة كلها في جوالك!',
    imageUrl: '/assets/promo/hero_mechatronics_3d_1796850397117.jpg',
  },
  {
    id: 'scene-2-lectures',
    badge: 'شروحات تفاعلية بالسبورة والصوت',
    headline: 'قاعة المحاضرات الذكية والدكتور الذكي',
    subtitle: 'اسأل الدكتور في أي وقت وافهم القوانين والدوائر بالرسم التفاعلي خطوة بخطوة',
    narration:
      'عندك قاعة محاضرات ذكية بالسبورة التفاعلية، ومعك دكتورك الذكي يجاوبك ويشرح لك أي مسألة هندسية خطوة بخطوة في أي وقت.',
    imageUrl: '/assets/promo/promo_ask_doctor_1796668907149.jpg',
  },
  {
    id: 'scene-3-labs',
    badge: '8 مختبرات ثلاثية الأبعاد 3D',
    headline: 'المختبر ثلاثي الأبعاد ومحاكاة الدوائر',
    subtitle: 'طبّق تجارب الروبوتات، الأردوينو، التحكم، والإلكترونيات كأنك داخل المعمل',
    narration:
      'وبدل ما تدرس نظري بس، ادخل المختبر ثلاثي الأبعاد وجرّب الروبوتات، الأردوينو، التحكم، والدوائر الكهربائية كأنك في معمل حقيقي!',
    imageUrl: '/assets/theme/card_lab_3d.png',
  },
  {
    id: 'scene-4-summarize',
    badge: 'تلخيص فوري لملفات PDF والصور',
    headline: 'ارفع ملزمتك واحصل على الشرح والخلاصة',
    subtitle: 'تلخيص منظم، استخراج المعادلات، وحلول الاختبارات وتقييم المستوى',
    narration:
      'ارفع أي ملزمة أو ملف PDF أو صورة مسألة، والذكاء الاصطناعي يلخصها لك، ويستخرج القوانين، ويجهزك للاختبارات بثقة.',
    imageUrl: '/assets/promo/promo_upload_analyze_1796668907466.jpg',
  },
  {
    id: 'scene-5-tools',
    badge: 'المكتبة • الحاسبات • المشاريع',
    headline: 'كل أدوات المهندس بين يديك',
    subtitle: 'مكتبة كتب ميكاترونكس، حاسبات قوانين هندسية، ومشاريع تخرج تطبيقية',
    narration:
      'غير المكتبة الهندسية المتخصصة، والحاسبات الهندسية السريعة، وأفكار ومشاريع التخرج التطبيقية اللي تميزك بين زملاءك.',
    imageUrl: '/assets/promo/promo_platform_showcase_1796668908357.jpg',
  },
  {
    id: 'scene-6-pricing',
    badge: 'عرض الإطلاق للطلاب',
    headline: 'ابدأ تجربة مجانية 24 ساعة الآن!',
    subtitle: 'باقة الترم 6,000 ريال يمني • الباقة السنوية 10,000 ريال يمني فقط',
    narration:
      'والأجمل؟ تقدر تبدأ تجربة مجانية لمدة أربع وعشرين ساعة كاملة، وإذا عجبتك المنصة، اشتراك الترم بستة آلاف ريال والسنوي بعشرة آلاف ريال يمني بس!',
    imageUrl: '/assets/promo/promo_pricing_pass_1796668908061.jpg',
  },
  {
    id: 'scene-7-cta',
    badge: 'سجّل الآن وابدأ التفوق',
    headline: 'رحلتك نحو الاحتراف الهندسي تبدأ من هنا',
    subtitle: 'ادخل عبر dr-mechasmart.online وفعّل حسابك في دقائق',
    narration:
      'لا تضيع وقتك، ادخل الآن على موقع دكتور سمارت وابدأ رحلتك نحو الاحتراف الهندسي!',
    imageUrl: '/assets/promo/promo_video_center_1796668907023.jpg',
  },
];

interface VideoPalette {
  bgTop: string;
  bgBottom: string;
  grid: string;
  accent: string;
  secondary: string;
  cardBg: string;
  cardBorder: string;
  badgeBg: string;
  badgeText: string;
  ctaBg: string;
  ctaText: string;
}

const VIDEO_PALETTES: Record<VideoThemeStyle, VideoPalette> = {
  cyber_navy: {
    bgTop: '#040B1A',
    bgBottom: '#0B1E3B',
    grid: 'rgba(56, 189, 248, 0.08)',
    accent: '#38BDF8',
    secondary: '#F59E0B',
    cardBg: 'rgba(8, 22, 48, 0.84)',
    cardBorder: 'rgba(56, 189, 248, 0.45)',
    badgeBg: 'rgba(14, 165, 233, 0.2)',
    badgeText: '#7DD3FC',
    ctaBg: '#F59E0B',
    ctaText: '#040B1A',
  },
  emerald_gold: {
    bgTop: '#041418',
    bgBottom: '#092229',
    grid: 'rgba(16, 185, 129, 0.08)',
    accent: '#10B981',
    secondary: '#FBBF24',
    cardBg: 'rgba(6, 28, 32, 0.86)',
    cardBorder: 'rgba(251, 191, 36, 0.45)',
    badgeBg: 'rgba(16, 185, 129, 0.2)',
    badgeText: '#6EE7B7',
    ctaBg: '#FBBF24',
    ctaText: '#041418',
  },
  royal_cyan: {
    bgTop: '#050C24',
    bgBottom: '#0F2557',
    grid: 'rgba(125, 211, 252, 0.08)',
    accent: '#0EA5E9',
    secondary: '#38BDF8',
    cardBg: 'rgba(10, 24, 58, 0.86)',
    cardBorder: 'rgba(14, 165, 233, 0.5)',
    badgeBg: 'rgba(56, 189, 248, 0.22)',
    badgeText: '#E0F2FE',
    ctaBg: '#0EA5E9',
    ctaText: '#FFFFFF',
  },
};

export interface SceneTimelineSegment {
  scene: PromoVideoScene;
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export function computeSceneTimeline(
  scenes: PromoVideoScene[],
  totalDurationSec: number
): SceneTimelineSegment[] {
  if (!scenes.length) return [];
  const safeTotal = Math.max(totalDurationSec, scenes.length * 2.5);
  const weights = scenes.map((sc) => {
    const len = (sc.narration || sc.headline || '').trim().length;
    return Math.max(25, len);
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || scenes.length;

  let cursor = 0;
  return scenes.map((scene, index) => {
    const share = (weights[index] / totalWeight) * safeTotal;
    const startSec = cursor;
    const endSec = index === scenes.length - 1 ? safeTotal : cursor + share;
    cursor = endSec;
    return {
      scene,
      index,
      startSec,
      endSec,
      durationSec: Math.max(0.5, endSec - startSec),
    };
  });
}

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function preloadVideoAssets(
  scenes: PromoVideoScene[]
): Promise<Map<string, HTMLImageElement | null>> {
  const urls = Array.from(
    new Set([OFFICIAL_LOGO_URL, ...scenes.map((s) => s.imageUrl).filter(Boolean)])
  );
  const entries = await Promise.all(
    urls.map(async (u) => {
      const img = await loadCanvasImage(u);
      return [u, img] as const;
    })
  );
  return new Map(entries);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export interface FrameRenderOptions {
  format: VideoFormat;
  theme: VideoThemeStyle;
  timeline: SceneTimelineSegment[];
  currentTimeSec: number;
  totalDurationSec: number;
  assets: Map<string, HTMLImageElement | null>;
  showSubtitles: boolean;
  ctaUrlLabel?: string;
}

export function renderPromoVideoFrame(
  ctx: CanvasRenderingContext2D,
  opts: FrameRenderOptions
): void {
  const {
    format,
    theme,
    timeline,
    currentTimeSec,
    totalDurationSec,
    assets,
    showSubtitles,
    ctaUrlLabel = 'dr-mechasmart.online',
  } = opts;

  if (!timeline.length) return;
  const spec = VIDEO_FORMATS[format];
  const W = spec.width;
  const H = spec.height;
  const pal = VIDEO_PALETTES[theme];

  const clampedTime = Math.max(0, Math.min(totalDurationSec, currentTimeSec));
  const seg =
    timeline.find((s) => clampedTime >= s.startSec && clampedTime < s.endSec) ||
    timeline[timeline.length - 1];
  const sceneElapsed = Math.max(0, clampedTime - seg.startSec);
  const sceneProgress = Math.max(0, Math.min(1, sceneElapsed / seg.durationSec));
  const entrance = easeOutCubic(Math.min(1, sceneElapsed / 0.55));
  const fadeOut =
    seg.endSec - clampedTime < 0.25 && seg.index < timeline.length - 1
      ? Math.max(0.15, (seg.endSec - clampedTime) / 0.25)
      : 1;

  ctx.save();

  // 1. Deep Engineering Gradient Background
  const bgGrad = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bgGrad.addColorStop(0, pal.bgTop);
  bgGrad.addColorStop(1, pal.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle Animated Blueprint Grid
  const gridSpacing = format === 'reels_9_16' ? 56 : 64;
  const gridOffset = (clampedTime * 14) % gridSpacing;
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -gridSpacing + gridOffset; x < W + gridSpacing; x += gridSpacing) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = -gridSpacing + gridOffset * 0.5; y < H + gridSpacing; y += gridSpacing) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();

  // 3. Radial Ambient Glow
  const glow = ctx.createRadialGradient(
    W * 0.5,
    H * 0.35,
    20,
    W * 0.5,
    H * 0.35,
    Math.max(W, H) * 0.65
  );
  glow.addColorStop(0, `${pal.accent}24`);
  glow.addColorStop(0.55, `${pal.secondary}10`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 4. Top Story/Campaign Multi-Segment Progress Bars
  const padX = format === 'landscape_16_9' ? 48 : 36;
  const topBarY = format === 'reels_9_16' ? 28 : 24;
  const barGap = 8;
  const availBarW = W - padX * 2 - barGap * (timeline.length - 1);
  const segW = availBarW / timeline.length;

  timeline.forEach((s, idx) => {
    const bx = W - padX - (idx + 1) * segW - idx * barGap; // RTL order
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    drawRoundedRect(ctx, bx, topBarY, segW, 5, 3);
    ctx.fill();

    let fillRatio = 0;
    if (idx < seg.index) fillRatio = 1;
    else if (idx === seg.index) fillRatio = sceneProgress;

    if (fillRatio > 0) {
      ctx.fillStyle = pal.secondary;
      drawRoundedRect(ctx, bx + segW * (1 - fillRatio), topBarY, segW * fillRatio, 5, 3);
      ctx.fill();
    }
  });

  // 5. Top Brand Header Strip
  const headerY = topBarY + 24;
  const logoSize = format === 'landscape_16_9' ? 52 : 56;
  const logoX = W - padX - logoSize;
  const logoImg = assets.get(OFFICIAL_LOGO_URL);

  ctx.save();
  drawRoundedRect(ctx, logoX, headerY, logoSize, logoSize, 14);
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, logoX, headerY, logoSize, logoSize);
  } else {
    ctx.fillStyle = pal.accent;
    ctx.fillRect(logoX, headerY, logoSize, logoSize);
  }
  ctx.restore();

  ctx.strokeStyle = pal.secondary;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, logoX, headerY, logoSize, logoSize, 14);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${format === 'landscape_16_9' ? 22 : 24}px Tajawal, Cairo, sans-serif`;
  ctx.fillText('منصة دكتور الميكاترونكس الذكي', logoX - 14, headerY + 4);

  ctx.fillStyle = pal.accent;
  ctx.font = `700 ${format === 'landscape_16_9' ? 14 : 15}px Tajawal, Cairo, sans-serif`;
  ctx.fillText('التعليم الهندسي بالذكاء الاصطناعي والمحاكاة 3D', logoX - 14, headerY + 32);

  // Scene counter badge on left side of header
  const counterText = `${seg.index + 1} / ${timeline.length}`;
  ctx.save();
  ctx.direction = 'ltr';
  ctx.font = '700 14px monospace';
  const cw = ctx.measureText(counterText).width + 24;
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  drawRoundedRect(ctx, padX, headerY + 10, cw, 32, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#E2E8F0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(counterText, padX + cw / 2, headerY + 26);
  ctx.restore();

  // 6. Responsive Layout Coordinates for Media Viewport + Text Block + Footer CTA
  let mediaX = padX;
  let mediaY = headerY + logoSize + 24;
  let mediaW = W - padX * 2;
  let mediaH = 400;

  let textX = padX;
  let textY = 0;
  let textW = W - padX * 2;

  const footerH = format === 'landscape_16_9' ? 68 : 78;
  const footerY = H - footerH - 22;

  if (format === 'reels_9_16') {
    mediaH = 490;
    textY = mediaY + mediaH + 28;
  } else if (format === 'feed_1_1') {
    mediaH = 385;
    textY = mediaY + mediaH + 22;
  } else {
    // 16:9 Side-by-side split: Media on left, Text card on right (RTL friendly)
    const gap = 32;
    mediaW = Math.round((W - padX * 2 - gap) * 0.49);
    mediaH = footerY - mediaY - 24;
    mediaX = padX;
    textW = W - padX * 2 - gap - mediaW;
    textX = mediaX + mediaW + gap;
    textY = mediaY + 12;
  }

  // 7. Media Viewport Frame with Ken Burns Zoom/Pan + Scene Fade
  ctx.save();
  ctx.globalAlpha = fadeOut;
  const slideOffset = (1 - entrance) * 20;

  ctx.fillStyle = pal.cardBg;
  drawRoundedRect(ctx, mediaX, mediaY + slideOffset * 0.4, mediaW, mediaH, 24);
  ctx.fill();

  ctx.save();
  drawRoundedRect(ctx, mediaX, mediaY + slideOffset * 0.4, mediaW, mediaH, 24);
  ctx.clip();

  const sceneImg = assets.get(seg.scene.imageUrl);
  if (sceneImg) {
    const zoom = 1.0 + sceneProgress * 0.085;
    const panX = (seg.index % 2 === 0 ? 1 : -1) * (sceneProgress - 0.5) * 18;
    const imgRatio = sceneImg.naturalWidth / Math.max(1, sceneImg.naturalHeight);
    const boxRatio = mediaW / Math.max(1, mediaH);

    let drawW = mediaW;
    let drawH = mediaH;
    if (imgRatio > boxRatio) {
      drawH = mediaH * zoom;
      drawW = drawH * imgRatio;
    } else {
      drawW = mediaW * zoom;
      drawH = drawW / imgRatio;
    }
    const drawX = mediaX + (mediaW - drawW) / 2 + panX;
    const drawY = mediaY + slideOffset * 0.4 + (mediaH - drawH) / 2;
    ctx.drawImage(sceneImg, drawX, drawY, drawW, drawH);

    // Cinematic bottom vignette inside media box
    const vignette = ctx.createLinearGradient(0, mediaY + mediaH * 0.55, 0, mediaY + mediaH);
    vignette.addColorStop(0, 'rgba(4,11,26,0)');
    vignette.addColorStop(1, 'rgba(4,11,26,0.72)');
    ctx.fillStyle = vignette;
    ctx.fillRect(mediaX, mediaY, mediaW, mediaH);
  }

  // Animated Audio Equalizer Bars inside Media corner
  const eqBaseX = mediaX + 20;
  const eqBaseY = mediaY + mediaH - 20 + slideOffset * 0.4;
  for (let b = 0; b < 7; b++) {
    const wave =
      0.35 + 0.65 * Math.abs(Math.sin(clampedTime * 7.5 + b * 0.85));
    const barH = 8 + wave * 20;
    ctx.fillStyle = b % 2 === 0 ? pal.accent : pal.secondary;
    drawRoundedRect(ctx, eqBaseX + b * 8, eqBaseY - barH, 4.5, barH, 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, mediaX, mediaY + slideOffset * 0.4, mediaW, mediaH, 24);
  ctx.stroke();
  ctx.restore();

  // 8. Typography Block (Badge + Headline + Subtitle + Kinetic Narration)
  ctx.save();
  ctx.globalAlpha = entrance * fadeOut;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';

  const blockOffsetY = (1 - entrance) * 26;
  const rightEdge = textX + textW;
  let cursorY = textY + blockOffsetY;

  // Badge Pill
  if (seg.scene.badge) {
    ctx.font = `700 ${format === 'landscape_16_9' ? 17 : 18}px Tajawal, Cairo, sans-serif`;
    const bw = Math.min(textW, ctx.measureText(seg.scene.badge).width + 36);
    ctx.fillStyle = pal.badgeBg;
    drawRoundedRect(ctx, rightEdge - bw, cursorY, bw, 38, 12);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = pal.badgeText;
    ctx.textBaseline = 'middle';
    ctx.fillText(seg.scene.badge, rightEdge - 18, cursorY + 19);
    ctx.textBaseline = 'top';
    cursorY += 52;
  }

  // Headline
  const headFontSize = format === 'reels_9_16' ? 38 : format === 'feed_1_1' ? 34 : 33;
  ctx.font = `900 ${headFontSize}px Tajawal, Cairo, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  const headLines = wrapTextLines(ctx, seg.scene.headline, textW, 2);
  const headLH = Math.round(headFontSize * 1.32);
  headLines.forEach((line) => {
    ctx.fillText(line, rightEdge, cursorY);
    cursorY += headLH;
  });
  cursorY += 10;

  // Subtitle
  const subFontSize = format === 'reels_9_16' ? 23 : 21;
  ctx.font = `600 ${subFontSize}px Tajawal, Cairo, sans-serif`;
  ctx.fillStyle = '#CBD5E1';
  const subLines = wrapTextLines(ctx, seg.scene.subtitle, textW, 2);
  const subLH = Math.round(subFontSize * 1.45);
  subLines.forEach((line) => {
    ctx.fillText(line, rightEdge, cursorY);
    cursorY += subLH;
  });
  cursorY += 18;

  // Live Yemeni Narration Caption Strip (Synchronized with Scene)
  if (showSubtitles && seg.scene.narration) {
    const captionAvailH = footerY - cursorY - 16;
    if (captionAvailH >= 74) {
      const capFontSize = format === 'reels_9_16' ? 20 : 18;
      ctx.font = `700 ${capFontSize}px Tajawal, Cairo, sans-serif`;
      const capLines = wrapTextLines(ctx, `“${seg.scene.narration}”`, textW - 36, 3);
      const capH = Math.min(captionAvailH, capLines.length * Math.round(capFontSize * 1.52) + 26);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      drawRoundedRect(ctx, textX, cursorY, textW, capH, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Right Accent Bar
      ctx.fillStyle = pal.secondary;
      drawRoundedRect(ctx, rightEdge - 5, cursorY + 10, 5, capH - 20, 3);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      let lineY = cursorY + 14;
      capLines.forEach((ln) => {
        ctx.fillText(ln, rightEdge - 20, lineY);
        lineY += Math.round(capFontSize * 1.48);
      });
    }
  }
  ctx.restore();

  // 9. Persistent Bottom Sponsored CTA Banner
  ctx.save();
  ctx.fillStyle = pal.cardBg;
  drawRoundedRect(ctx, padX, footerY, W - padX * 2, footerH, 18);
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Left CTA Button Pill inside Footer
  const ctaW = format === 'landscape_16_9' ? 280 : 250;
  const ctaH = footerH - 20;
  const ctaX = padX + 12;
  const ctaY = footerY + 10;

  ctx.fillStyle = pal.ctaBg;
  drawRoundedRect(ctx, ctaX, ctaY, ctaW, ctaH, 12);
  ctx.fill();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.ctaText;
  ctx.font = `900 ${format === 'landscape_16_9' ? 18 : 17}px Tajawal, Cairo, sans-serif`;
  ctx.fillText('تجربة 24 ساعة مجاناً', ctaX + ctaW / 2, ctaY + ctaH / 2);

  // Right Domain & Pricing Summary
  const infoRightX = W - padX - 20;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${format === 'landscape_16_9' ? 21 : 19}px monospace`;
  ctx.direction = 'ltr';
  ctx.textAlign = 'right';
  ctx.fillText(ctaUrlLabel, infoRightX, footerY + footerH * 0.36);

  ctx.direction = 'rtl';
  ctx.fillStyle = pal.accent;
  ctx.font = `700 ${format === 'landscape_16_9' ? 15 : 14}px Tajawal, Cairo, sans-serif`;
  ctx.fillText('الترم 6,000 ر.ي • السنوي 10,000 ر.ي', infoRightX, footerY + footerH * 0.72);

  ctx.restore();
  ctx.restore();
}

export function base64ToAudioBlob(base64Data: string, mimeType = 'audio/wav'): Blob {
  const clean = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function decodeAudioBlob(
  blob: Blob,
  ctx?: AudioContext
): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const audioCtx = ctx || new window.AudioContext();
  const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  if (!ctx && audioCtx.state !== 'closed') {
    await audioCtx.close().catch(() => {});
  }
  return decoded;
}

/**
 * Schedules a subtle, warm electronic ambient underscore pad for sponsored ads
 * using pure Web Audio oscillators (no external copyrighted MP3 dependencies).
 */
export function scheduleAmbientBed(
  audioCtx: AudioContext,
  destination: AudioNode,
  startTime: number,
  durationSec: number
): () => void {
  const masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(0.0001, startTime);
  masterGain.gain.linearRampToValueAtTime(0.075, startTime + 0.8);
  masterGain.gain.setValueAtTime(0.075, Math.max(startTime + 0.9, startTime + durationSec - 1.2));
  masterGain.gain.linearRampToValueAtTime(0.0001, startTime + durationSec);

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(720, startTime);
  masterGain.connect(destination);
  filter.connect(masterGain);

  // Warm D-minor/major-9 chord tones (D3, A3, E4)
  const freqs = [146.83, 220.0, 329.63];
  const oscs: OscillatorNode[] = freqs.map((f, idx) => {
    const osc = audioCtx.createOscillator();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(f, startTime);
    const oscGain = audioCtx.createGain();
    oscGain.gain.setValueAtTime(idx === 0 ? 0.5 : 0.25, startTime);
    osc.connect(oscGain);
    oscGain.connect(filter);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.1);
    return osc;
  });

  return () => {
    oscs.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {}
    });
    try {
      filter.disconnect();
      masterGain.disconnect();
    } catch {}
  };
}

export function pickSupportedVideoMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: { mimeType: string; ext: 'mp4' | 'webm' }[] = [
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export interface ExportPromoVideoParams {
  format: VideoFormat;
  theme: VideoThemeStyle;
  scenes: PromoVideoScene[];
  audioBlob: Blob | null;
  includeAmbientBed: boolean;
  showSubtitles: boolean;
  monitorAudioWhileExporting?: boolean;
  onProgress?: (pct: number) => void;
  abortSignal?: AbortSignal;
}

export async function exportPromoVideoFile(
  params: ExportPromoVideoParams
): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; mimeType: string; durationSec: number }> {
  const {
    format,
    theme,
    scenes,
    audioBlob,
    includeAmbientBed,
    showSubtitles,
    monitorAudioWhileExporting = false,
    onProgress,
    abortSignal,
  } = params;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('متصفحك الحالي لا يدعم تصدير الفيديو المباشر (MediaRecorder). يرجى استخدام Chrome أو Edge الحديث.');
  }

  const spec = VIDEO_FORMATS[format];
  const offscreen = document.createElement('canvas');
  offscreen.width = spec.width;
  offscreen.height = spec.height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تهيئة محرك الرسم لتصدير الفيديو.');
  }

  const assets = await preloadVideoAssets(scenes);
  const audioCtx = new window.AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  let decodedVoice: AudioBuffer | null = null;
  if (audioBlob) {
    decodedVoice = await decodeAudioBlob(audioBlob, audioCtx);
  }

  const totalDurationSec = decodedVoice
    ? Math.max(decodedVoice.duration, 4)
    : Math.max(scenes.length * 4.5, 10);
  const timeline = computeSceneTimeline(scenes, totalDurationSec);

  const audioDest = audioCtx.createMediaStreamDestination();
  const canvasStream = offscreen.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = pickSupportedVideoMimeType();
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let voiceSource: AudioBufferSourceNode | null = null;
  let stopAmbient: (() => void) | null = null;
  let rafId = 0;
  let finished = false;

  const cleanup = () => {
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (voiceSource) {
      try {
        voiceSource.stop();
        voiceSource.disconnect();
      } catch {}
    }
    if (stopAmbient) stopAmbient();
    combinedStream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    if (audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
  };

  return await new Promise((resolve, reject) => {
    if (abortSignal?.aborted) {
      cleanup();
      reject(new Error('تم إلغاء التصدير.'));
      return;
    }

    const onAbort = () => {
      if (!finished) {
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {}
        cleanup();
        reject(new Error('تم إلغاء عملية التصدير.'));
      }
    };
    abortSignal?.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = (ev: any) => {
      cleanup();
      reject(new Error(ev?.error?.message || 'حدث خطأ أثناء تسجيل الفيديو.'));
    };

    recorder.onstop = () => {
      abortSignal?.removeEventListener('abort', onAbort);
      const outBlob = new Blob(chunks, { type: mimeType });
      cleanup();
      resolve({ blob: outBlob, ext, mimeType, durationSec: totalDurationSec });
    };

    // Draw first frame immediately before starting recorder
    renderPromoVideoFrame(ctx, {
      format,
      theme,
      timeline,
      currentTimeSec: 0,
      totalDurationSec,
      assets,
      showSubtitles,
    });

    const startAudioTime = audioCtx.currentTime + 0.08;
    if (decodedVoice) {
      voiceSource = audioCtx.createBufferSource();
      voiceSource.buffer = decodedVoice;
      const voiceGain = audioCtx.createGain();
      voiceGain.gain.setValueAtTime(1.0, startAudioTime);
      voiceSource.connect(voiceGain);
      voiceGain.connect(audioDest);
      if (monitorAudioWhileExporting) {
        voiceGain.connect(audioCtx.destination);
      }
      voiceSource.start(startAudioTime);
    }

    if (includeAmbientBed) {
      stopAmbient = scheduleAmbientBed(audioCtx, audioDest, startAudioTime, totalDurationSec);
    }

    recorder.start(250);
    const startWallMs = performance.now();

    const tick = () => {
      if (finished) return;
      const elapsedSec = (performance.now() - startWallMs) / 1000;
      const clamped = Math.min(totalDurationSec, elapsedSec);

      renderPromoVideoFrame(ctx, {
        format,
        theme,
        timeline,
        currentTimeSec: clamped,
        totalDurationSec,
        assets,
        showSubtitles,
      });

      const pct = Math.min(99, Math.round((clamped / totalDurationSec) * 100));
      onProgress?.(pct);

      if (elapsedSec >= totalDurationSec) {
        onProgress?.(100);
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
