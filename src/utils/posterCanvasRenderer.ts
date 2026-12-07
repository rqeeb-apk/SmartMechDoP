import { OFFICIAL_LOGO_URL } from '../services/storage';

export type PosterFormat = 'square' | 'story' | 'landscape';
export type PosterTheme = 'royal_navy' | 'clean_light' | 'deep_cyan';

export interface PosterRenderConfig {
  format: PosterFormat;
  theme: PosterTheme;
  number: string;
  category: string;
  headline: string;
  tagline: string;
  keyPoints: [string, string, string];
  ctaBadge: string;
  imageUrl: string;
  showPricingBar: boolean;
}

export const POSTER_DIMENSIONS: Record<PosterFormat, { width: number; height: number; label: string; sub: string }> = {
  square: { width: 1080, height: 1080, label: 'مربع (1080×1080)', sub: 'إنستغرام وفيسبوك' },
  story: { width: 1080, height: 1920, label: 'ستوري (1080×1920)', sub: 'واتساب ستيتس وريلز' },
  landscape: { width: 1200, height: 630, label: 'عرضي (1200×630)', sub: 'تويتر/X ولينكدإن' },
};

interface ThemePalette {
  bgStart: string;
  bgEnd: string;
  gridColor: string;
  glowColor: string;
  cardBg: string;
  cardBorder: string;
  titleColor: string;
  bodyColor: string;
  mutedColor: string;
  accentPrimary: string;
  accentSecondary: string;
  ctaBg: string;
  ctaText: string;
  bulletBg: string;
}

const PALETTES: Record<PosterTheme, ThemePalette> = {
  royal_navy: {
    bgStart: '#061224',
    bgEnd: '#0B1E3B',
    gridColor: 'rgba(56, 189, 248, 0.065)',
    glowColor: 'rgba(245, 158, 11, 0.16)',
    cardBg: 'rgba(13, 29, 56, 0.86)',
    cardBorder: 'rgba(212, 175, 55, 0.45)',
    titleColor: '#FFFFFF',
    bodyColor: '#E2E8F0',
    mutedColor: '#94A3B8',
    accentPrimary: '#F59E0B',
    accentSecondary: '#38BDF8',
    ctaBg: '#F59E0B',
    ctaText: '#061224',
    bulletBg: 'rgba(255, 255, 255, 0.045)',
  },
  clean_light: {
    bgStart: '#FFFFFF',
    bgEnd: '#F1F5F9',
    gridColor: 'rgba(14, 165, 233, 0.075)',
    glowColor: 'rgba(14, 165, 233, 0.12)',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(14, 165, 233, 0.35)',
    titleColor: '#0F172A',
    bodyColor: '#334155',
    mutedColor: '#64748B',
    accentPrimary: '#0EA5E9',
    accentSecondary: '#D97706',
    ctaBg: '#0EA5E9',
    ctaText: '#FFFFFF',
    bulletBg: 'rgba(14, 165, 233, 0.06)',
  },
  deep_cyan: {
    bgStart: '#030E1A',
    bgEnd: '#071F36',
    gridColor: 'rgba(16, 185, 129, 0.065)',
    glowColor: 'rgba(14, 165, 233, 0.2)',
    cardBg: 'rgba(6, 25, 46, 0.88)',
    cardBorder: 'rgba(56, 189, 248, 0.45)',
    titleColor: '#F8FAFC',
    bodyColor: '#CBD5E1',
    mutedColor: '#7DD3FC',
    accentPrimary: '#38BDF8',
    accentSecondary: '#10B981',
    ctaBg: '#38BDF8',
    ctaText: '#030E1A',
    bulletBg: 'rgba(56, 189, 248, 0.07)',
  },
};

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

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;

  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 2;
  }

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function wrapRtlLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Fill remaining words into last line cleanly with ellipsis if needed
        const rest = words.slice(i).join(' ');
        if (ctx.measureText(rest).width <= maxWidth) {
          current = rest;
        } else {
          let trimmed = rest;
          while (trimmed.length > 4 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
            trimmed = trimmed.slice(0, -1).trim();
          }
          current = `${trimmed}...`;
        }
        break;
      }
    }
  }

  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function drawBackgroundPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pal: ThemePalette
) {
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, pal.bgStart);
  bgGrad.addColorStop(1, pal.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient glow
  const glow = ctx.createRadialGradient(w * 0.25, h * 0.2, 20, w * 0.25, h * 0.2, Math.max(w, h) * 0.75);
  glow.addColorStop(0, pal.glowColor);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Precision engineering grid
  ctx.strokeStyle = pal.gridColor;
  ctx.lineWidth = 1;
  const step = 48;
  for (let gx = 0; gx < w; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += step) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Outer architectural frame border
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 24, 24, w - 48, h - 48, 28);
  ctx.stroke();
}

function drawBrandLockup(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  rightX: number,
  topY: number,
  logoSize: number,
  pal: ThemePalette
) {
  // Circular logo on the right
  const logoX = rightX - logoSize;
  ctx.save();
  ctx.beginPath();
  ctx.arc(logoX + logoSize / 2, topY + logoSize / 2, logoSize / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, logoX, topY, logoSize, logoSize);
  } else {
    ctx.fillStyle = pal.accentPrimary;
    ctx.fillRect(logoX, topY, logoSize, logoSize);
  }
  ctx.restore();

  ctx.strokeStyle = pal.accentPrimary;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(logoX + logoSize / 2, topY + logoSize / 2, logoSize / 2 + 2, 0, Math.PI * 2);
  ctx.stroke();

  // Brand title to the left of logo (RTL)
  const textRightX = logoX - 18;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';

  ctx.font = `800 ${Math.round(logoSize * 0.38)}px "Cairo", "Tajawal", sans-serif`;
  ctx.fillStyle = pal.titleColor;
  ctx.fillText('منصة دكتور الميكاترونكس الذكي', textRightX, topY + 6);

  ctx.font = `700 ${Math.round(logoSize * 0.22)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = pal.accentSecondary;
  ctx.fillText('DR-MECHASMART.ONLINE', textRightX, topY + logoSize * 0.56);
}

export async function renderPosterToCanvas(
  canvas: HTMLCanvasElement,
  config: PosterRenderConfig
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts
    }
  }

  const dims = POSTER_DIMENSIONS[config.format];
  canvas.width = dims.width;
  canvas.height = dims.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pal = PALETTES[config.theme];
  const [heroImg, logoImg] = await Promise.all([
    loadCanvasImage(config.imageUrl),
    loadCanvasImage(OFFICIAL_LOGO_URL),
  ]);

  drawBackgroundPattern(ctx, dims.width, dims.height, pal);

  if (config.format === 'landscape') {
    // 1200 x 630 two-column editorial split
    const padX = 56;
    const artX = padX;
    const artY = 56;
    const artW = 470;
    const artH = 518;

    if (heroImg) {
      drawImageCover(ctx, heroImg, artX, artY, artW, artH, 24);
    } else {
      ctx.fillStyle = pal.cardBg;
      drawRoundedRect(ctx, artX, artY, artW, artH, 24);
      ctx.fill();
    }
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, artX, artY, artW, artH, 24);
    ctx.stroke();

    const rightEdge = dims.width - padX;
    const colWidth = rightEdge - (artX + artW + 42);

    drawBrandLockup(ctx, logoImg, rightEdge, 58, 66, pal);

    // Service meta line
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = '700 20px "Cairo", sans-serif';
    ctx.fillStyle = pal.accentPrimary;
    ctx.fillText(`خدمة رقم ${config.number}  ·  ${config.category}`, rightEdge, 146);

    // Headline
    ctx.font = '800 36px "Cairo", "Tajawal", sans-serif';
    ctx.fillStyle = pal.titleColor;
    const headLines = wrapRtlLines(ctx, config.headline, colWidth, 2);
    headLines.forEach((line, idx) => {
      ctx.fillText(line, rightEdge, 184 + idx * 48);
    });

    const afterHeadY = 184 + headLines.length * 48 + 10;
    ctx.font = '600 21px "Cairo", "Tajawal", sans-serif';
    ctx.fillStyle = pal.mutedColor;
    const tagLines = wrapRtlLines(ctx, config.tagline, colWidth, 2);
    tagLines.forEach((line, idx) => {
      ctx.fillText(line, rightEdge, afterHeadY + idx * 30);
    });

    // Key points
    let bulletY = Math.max(afterHeadY + tagLines.length * 30 + 20, 345);
    ctx.font = '600 19px "Cairo", "Tajawal", sans-serif';
    for (const kp of config.keyPoints) {
      if (!kp.trim()) continue;
      ctx.fillStyle = pal.accentSecondary;
      ctx.fillText('◆', rightEdge, bulletY);
      ctx.fillStyle = pal.bodyColor;
      const lines = wrapRtlLines(ctx, kp, colWidth - 32, 1);
      ctx.fillText(lines[0] || kp, rightEdge - 28, bulletY);
      bulletY += 36;
    }

    // Bottom CTA bar
    const ctaY = 512;
    const ctaW = colWidth;
    const ctaH = 62;
    ctx.fillStyle = pal.ctaBg;
    drawRoundedRect(ctx, rightEdge - ctaW, ctaY, ctaW, ctaH, 16);
    ctx.fill();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 22px "Cairo", "Tajawal", sans-serif';
    ctx.fillStyle = pal.ctaText;
    const footerLabel = config.showPricingBar
      ? `${config.ctaBadge} · الترم 6,000 ريال | السنوي 10,000 ريال`
      : config.ctaBadge;
    const fittedCta = wrapRtlLines(ctx, footerLabel, ctaW - 32, 1)[0] || footerLabel;
    ctx.fillText(fittedCta, rightEdge - ctaW / 2, ctaY + ctaH / 2 + 1);
    return;
  }

  if (config.format === 'story') {
    // 1080 x 1920 vertical story poster
    const padX = 72;
    const rightEdge = dims.width - padX;
    const contentW = dims.width - padX * 2;

    drawBrandLockup(ctx, logoImg, rightEdge, 92, 88, pal);

    // Service index text on left side of top row
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.accentPrimary;
    ctx.fillText(`#${config.number}`, padX, 118);

    // Hero visual showcase
    const artY = 228;
    const artH = 620;
    if (heroImg) {
      drawImageCover(ctx, heroImg, padX, artY, contentW, artH, 32);
    } else {
      ctx.fillStyle = pal.cardBg;
      drawRoundedRect(ctx, padX, artY, contentW, artH, 32);
      ctx.fill();
    }
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, padX, artY, contentW, artH, 32);
    ctx.stroke();

    // Category line
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = '700 26px "Cairo", sans-serif';
    ctx.fillStyle = pal.accentPrimary;
    ctx.fillText(config.category, rightEdge, 890);

    // Headline
    ctx.font = '900 52px "Cairo", "Tajawal", sans-serif';
    ctx.fillStyle = pal.titleColor;
    const headLines = wrapRtlLines(ctx, config.headline, contentW, 2);
    headLines.forEach((line, idx) => {
      ctx.fillText(line, rightEdge, 940 + idx * 70);
    });

    // Tagline
    const tagY = 940 + headLines.length * 70 + 18;
    ctx.font = '600 30px "Cairo", "Tajawal", sans-serif';
    ctx.fillStyle = pal.mutedColor;
    const tagLines = wrapRtlLines(ctx, config.tagline, contentW, 2);
    tagLines.forEach((line, idx) => {
      ctx.fillText(line, rightEdge, tagY + idx * 44);
    });

    // 3 Feature rows
    let rowY = Math.max(tagY + tagLines.length * 44 + 44, 1215);
    for (const kp of config.keyPoints) {
      if (!kp.trim()) continue;
      ctx.fillStyle = pal.bulletBg;
      drawRoundedRect(ctx, padX, rowY, contentW, 92, 20);
      ctx.fill();
      ctx.strokeStyle = pal.cardBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.font = '800 28px "Cairo", sans-serif';
      ctx.fillStyle = pal.accentSecondary;
      ctx.fillText('◆', rightEdge - 24, rowY + 46);

      ctx.font = '700 26px "Cairo", "Tajawal", sans-serif';
      ctx.fillStyle = pal.bodyColor;
      const lines = wrapRtlLines(ctx, kp, contentW - 88, 2);
      if (lines.length === 1) {
        ctx.fillText(lines[0], rightEdge - 62, rowY + 46);
      } else {
        ctx.fillText(lines[0], rightEdge - 62, rowY + 30);
        ctx.fillText(lines[1], rightEdge - 62, rowY + 64);
      }
      rowY += 110;
    }

    // Optional Pricing Bar
    if (config.showPricingBar) {
      ctx.fillStyle = pal.cardBg;
      drawRoundedRect(ctx, padX, 1585, contentW, 74, 18);
      ctx.fill();
      ctx.strokeStyle = pal.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 25px "Cairo", "Tajawal", sans-serif';
      ctx.fillStyle = pal.accentPrimary;
      ctx.fillText('الترم الأول 6,000 ريال  ·  الترم الثاني 6,000 ريال  ·  السنوي 10,000 ريال', dims.width / 2, 1622);
    }

    // Main CTA Button Bar
    const ctaY = 1685;
    ctx.fillStyle = pal.ctaBg;
    drawRoundedRect(ctx, padX, ctaY, contentW, 96, 24);
    ctx.fill();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 32px "Cairo", "Tajawal", sans-serif';
    ctx.fillStyle = pal.ctaText;
    const fittedCta = wrapRtlLines(ctx, config.ctaBadge, contentW - 48, 1)[0] || config.ctaBadge;
    ctx.fillText(fittedCta, dims.width / 2, ctaY + 48);

    // Bottom link
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.mutedColor;
    ctx.fillText('https://dr-mechasmart.online', dims.width / 2, 1825);
    return;
  }

  // Default: 1080 x 1080 Square Poster (Instagram / Facebook)
  const padX = 64;
  const rightEdge = dims.width - padX;
  const contentW = dims.width - padX * 2;

  drawBrandLockup(ctx, logoImg, rightEdge, 54, 78, pal);

  // Left top category & number
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = pal.accentPrimary;
  ctx.fillText(`#${config.number}`, padX, 62);
  ctx.direction = 'rtl';
  ctx.font = '700 20px "Cairo", sans-serif';
  ctx.fillStyle = pal.mutedColor;
  ctx.fillText(config.category, padX + 165, 96);

  // Hero Visual Artwork Frame
  const artY = 158;
  const artH = 380;
  if (heroImg) {
    drawImageCover(ctx, heroImg, padX, artY, contentW, artH, 26);
  } else {
    ctx.fillStyle = pal.cardBg;
    drawRoundedRect(ctx, padX, artY, contentW, artH, 26);
    ctx.fill();
  }
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, padX, artY, contentW, artH, 26);
  ctx.stroke();

  // Headline
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = '900 42px "Cairo", "Tajawal", sans-serif';
  ctx.fillStyle = pal.titleColor;
  const headLines = wrapRtlLines(ctx, config.headline, contentW, 2);
  headLines.forEach((line, idx) => {
    ctx.fillText(line, rightEdge, 562 + idx * 56);
  });

  // Tagline
  const tagY = 562 + headLines.length * 56 + 10;
  ctx.font = '600 24px "Cairo", "Tajawal", sans-serif';
  ctx.fillStyle = pal.mutedColor;
  const tagLines = wrapRtlLines(ctx, config.tagline, contentW, 2);
  tagLines.forEach((line, idx) => {
    ctx.fillText(line, rightEdge, tagY + idx * 34);
  });

  // 3 Key Points
  let bulletY = Math.max(tagY + tagLines.length * 34 + 22, 745);
  ctx.font = '700 22px "Cairo", "Tajawal", sans-serif';
  for (const kp of config.keyPoints) {
    if (!kp.trim()) continue;
    ctx.fillStyle = pal.bulletBg;
    drawRoundedRect(ctx, padX, bulletY - 6, contentW, 44, 12);
    ctx.fill();

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = pal.accentSecondary;
    ctx.fillText('◆', rightEdge - 16, bulletY + 3);
    ctx.fillStyle = pal.bodyColor;
    const fitted = wrapRtlLines(ctx, kp, contentW - 60, 1)[0] || kp;
    ctx.fillText(fitted, rightEdge - 46, bulletY + 3);
    bulletY += 52;
  }

  // Bottom Footer CTA & Pricing Strip
  const footerY = 936;
  const footerH = 80;
  ctx.fillStyle = pal.ctaBg;
  drawRoundedRect(ctx, padX, footerY, contentW, footerH, 20);
  ctx.fill();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.ctaText;
  if (config.showPricingBar) {
    ctx.font = '900 24px "Cairo", "Tajawal", sans-serif';
    ctx.fillText(
      wrapRtlLines(ctx, config.ctaBadge, contentW - 40, 1)[0] || config.ctaBadge,
      dims.width / 2,
      footerY + 26
    );
    ctx.font = '700 18px "Cairo", "Tajawal", sans-serif';
    ctx.fillText(
      'الترم الأول 6,000 ريال  ·  الترم الثاني 6,000 ريال  ·  الاشتراك السنوي 10,000 ريال',
      dims.width / 2,
      footerY + 57
    );
  } else {
    ctx.font = '900 26px "Cairo", "Tajawal", sans-serif';
    ctx.fillText(
      wrapRtlLines(ctx, config.ctaBadge, contentW - 40, 1)[0] || config.ctaBadge,
      dims.width / 2,
      footerY + 41
    );
  }
}

export async function downloadPosterPng(config: PosterRenderConfig, filenameSlug: string): Promise<void> {
  const offscreen = document.createElement('canvas');
  await renderPosterToCanvas(offscreen, config);

  return new Promise((resolve) => {
    offscreen.toBlob(
      (blob) => {
        if (!blob) {
          resolve();
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `dr_mecha_${filenameSlug}_${config.format}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        resolve();
      },
      'image/png',
      1.0
    );
  });
}

export async function downloadCleanArtwork(imageUrl: string, filenameSlug: string): Promise<void> {
  try {
    const response = await fetch(imageUrl);
    const blob = await response.blob();
    const ext = blob.type.includes('png') ? 'png' : 'jpg';
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dr_mecha_art_${filenameSlug}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch {
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = `dr_mecha_art_${filenameSlug}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
