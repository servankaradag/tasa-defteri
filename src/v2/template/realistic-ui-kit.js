/**
 * Realistic Editorial OS/App UI Drawing Kit (V4.0 — realistic-ui-kit.js)
 * ----------------------------------------------------------------------
 * Pure, deterministic HTML5 Canvas primitives (zero non-deterministic RNG calls).
 * Shared across registry.js, v37-documentary-pack.js & v37-pack-b-evergreen.js
 * for broadcast-grade iOS/macOS notifications, phone shells, SMS bubbles,
 * desktop browser/terminal windows, status pills, toggles, and segmented bars.
 *
 * Strict Editorial UI Color Discipline (NO neon Excel greens / traffic-light yellows).
 */

export const UI_PALETTE = {
  dark: {
    bg: '#0E1115',
    surface: '#161C25',
    surface2: '#1F2632',
    surfaceTop: '#1E2633',
    surfaceBottom: '#10151E',
    chromeBar: '#12161C',
    chromeInput: '#0B0E13',
    border: 'rgba(255, 255, 255, 0.14)',
    borderStrong: 'rgba(255, 255, 255, 0.22)',
    sheen: 'rgba(255, 255, 255, 0.14)',
    text: '#F3F4F6',
    muted: '#8E97A4',
    subtle: 'rgba(255, 255, 255, 0.06)',
    shadowAmbient: 'rgba(0, 0, 0, 0.58)',
    shadowContact: 'rgba(0, 0, 0, 0.44)',
    bubbleIn: '#232A34',
    bubbleInText: '#F3F4F6',
  },
  light: {
    bg: '#F4EFE6',
    surface: '#FFFFFF',
    surface2: '#F5F2EB',
    surfaceTop: '#FFFFFF',
    surfaceBottom: '#F8F5EE',
    chromeBar: '#EFECE4',
    chromeInput: '#FFFFFF',
    border: 'rgba(20, 20, 20, 0.08)',
    borderStrong: 'rgba(20, 20, 20, 0.14)',
    sheen: 'rgba(255, 255, 255, 0.85)',
    text: '#14171A',
    muted: '#5B6472',
    subtle: 'rgba(15, 23, 42, 0.05)',
    shadowAmbient: 'rgba(15, 23, 42, 0.14)',
    shadowContact: 'rgba(15, 23, 42, 0.09)',
    bubbleIn: '#ECEFF4',
    bubbleInText: '#14171A',
  },
  accents: {
    danger: '#E04848',
    dangerSoft: 'rgba(224, 72, 72, 0.15)',
    dangerBorder: 'rgba(224, 72, 72, 0.42)',
    amber: '#D99B26',
    amberSoft: 'rgba(217, 155, 38, 0.16)',
    amberBorder: 'rgba(217, 155, 38, 0.42)',
    iosBlue: '#3B82F6',
    iosBlueSoft: 'rgba(59, 130, 246, 0.14)',
    iosBlueBorder: 'rgba(59, 130, 246, 0.36)',
    sage: '#3D8F6B',
    sageSoft: 'rgba(61, 143, 107, 0.16)',
    sageBorder: 'rgba(61, 143, 107, 0.38)',
    slate: '#64748B',
    slateSoft: 'rgba(100, 116, 139, 0.18)',
  },
};

let _uiFrameTime = 0;
let _uiFrameDur = 4.5;

export function setUiFrameTime(tSec = 0, durSec = 4.5) {
  _uiFrameTime = Math.max(0, Number(tSec) || 0);
  _uiFrameDur = Math.max(0.4, Number(durSec) || 4.5);
}

export function getUiTheme(thOrIsLight) {
  const isLight = typeof thOrIsLight === 'boolean' ? thOrIsLight : Boolean(thOrIsLight?.isLight);
  return {
    isLight,
    ...(isLight ? UI_PALETTE.light : UI_PALETTE.dark),
    ...UI_PALETTE.accents,
  };
}

function uiFont(role, size, weight = 500) {
  if (role === 'mono') return `${weight} ${size}px "IBM Plex Mono", monospace`;
  if (role === 'display') return `${weight} ${size}px "Newsreader", Georgia, serif`;
  return `${weight} ${size}px "IBM Plex Sans", system-ui, sans-serif`;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function wrapUiText(ctx, text, maxW, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const cand = `${cur} ${words[i]}`;
    if (ctx.measureText(cand).width <= maxW) {
      cur = cand;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = words.slice(i).join(' ');
        if (ctx.measureText(rest).width <= maxW) {
          lines.push(rest);
        } else {
          let trimmed = words[i];
          for (let j = i + 1; j < words.length; j++) {
            const next = `${trimmed} ${words[j]}`;
            if (ctx.measureText(`${next}…`).width <= maxW) trimmed = next;
            else break;
          }
          lines.push(trimmed);
        }
        return lines;
      }
    }
  }
  lines.push(cur);
  return lines.slice(0, maxLines);
}

/**
 * Detects whether a borderColor / explicit accentVariant should render as a luminous
 * V4.3.1 Amber or Danger gradient border with subtle soft outer glow.
 */
export function detectAccentBorderVariant(borderColor, explicitVariant = '') {
  const v = String(explicitVariant || '').trim().toLowerCase();
  if (v === 'amber' || v === 'gold' || v === 'warning') return 'amber';
  if (v === 'danger' || v === 'red' || v === 'negative') return 'danger';
  if (v === 'none' || v === 'neutral') return '';
  const c = String(borderColor || '').trim().toLowerCase();
  if (!c) return '';
  if (
    c.includes('#e5a93c') ||
    c.includes('#d99b26') ||
    c.includes('#ffaa00') ||
    c.includes('#ffbe42') ||
    c.includes('#ffd166') ||
    c.includes('#c48112') ||
    c.includes('#d97706') ||
    c.includes('#f59e0b') ||
    /rgba?\(\s*(217|229|245|255|196)\s*,\s*(155|169|158|190|170|129)\s*,/.test(c)
  ) {
    return 'amber';
  }
  if (
    c.includes('#d93829') ||
    c.includes('#e04848') ||
    c.includes('#dc2626') ||
    c.includes('#f05545') ||
    c.includes('#ff6b6b') ||
    c.includes('#c92a1e') ||
    c.includes('#ef4444') ||
    /rgba?\(\s*(217|224|220|239|240|255|201)\s*,\s*(56|72|38|68|85|90|42)\s*,/.test(c)
  ) {
    return 'danger';
  }
  return '';
}

/**
 * Draws a luminous V4.3.1 diagonal gradient border (Amber or Danger) with understated outer glow.
 * Safe for ProRes 4444 alpha (keeps glow tight at 18px around card bounds).
 */
export function drawAccentGradientBorder(ctx, x, y, w, h, r, variant, opts = {}) {
  const isLight = Boolean(opts.isLight);
  const lineWidth = opts.borderWidth ?? 2.0;
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  let glowColor = 'transparent';

  if (variant === 'amber') {
    if (isLight) {
      grad.addColorStop(0, '#F59E0B');
      grad.addColorStop(0.5, '#D97706');
      grad.addColorStop(1, '#B45309');
    } else {
      grad.addColorStop(0, '#FFD166');
      grad.addColorStop(0.4, '#FFBE42');
      grad.addColorStop(1, '#D97706');
      glowColor = 'rgba(255, 190, 66, 0.28)';
    }
  } else if (variant === 'danger') {
    if (isLight) {
      grad.addColorStop(0, '#EF4444');
      grad.addColorStop(0.5, '#DC2626');
      grad.addColorStop(1, '#B91C1C');
    } else {
      grad.addColorStop(0, '#FF6B6B');
      grad.addColorStop(0.45, '#EF4444');
      grad.addColorStop(1, '#DC2626');
      glowColor = 'rgba(255, 90, 90, 0.26)';
    }
  } else {
    return false;
  }

  ctx.save();
  if (!isLight && opts.glow !== false) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = opts.glowBlur ?? 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }
  ctx.beginPath();
  ctx.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, r);
  ctx.strokeStyle = grad;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  // V5.0.1 Living Canvas: deterministic gliding border sheen highlight along the gradient perimeter
  if (!isLight) {
    const tNorm = ((_uiFrameTime * 0.26) % 1 + 1) % 1;
    const sheenPos = -0.15 + tNorm * 1.3;
    const sGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    const p0 = Math.max(0, Math.min(1, sheenPos - 0.14));
    const p1 = Math.max(0, Math.min(1, sheenPos));
    const p2 = Math.max(0, Math.min(1, sheenPos + 0.14));
    sGrad.addColorStop(p0, 'rgba(255, 255, 255, 0)');
    sGrad.addColorStop(p1, variant === 'amber' ? 'rgba(255, 248, 220, 0.72)' : 'rgba(255, 228, 230, 0.62)');
    sGrad.addColorStop(p2, 'rgba(255, 255, 255, 0)');
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, r);
    ctx.strokeStyle = sGrad;
    ctx.lineWidth = Math.max(1.8, lineWidth);
    ctx.stroke();
  }
  ctx.restore();
  return true;
}

/**
 * 1. drawElevatedSurface — Multi-layered realistic elevated glass/matte card surface (V4.3.1 Polish).
 */
export function drawElevatedSurface(ctx, x, y, w, h, opts = {}) {
  const ui = getUiTheme(opts.theme ?? opts.isLight ?? false);
  const r = opts.radius ?? 24;
  const shadowStrength = opts.shadowStrength ?? 1;
  const elevated = opts.elevated !== false;
  const accentVariant = detectAccentBorderVariant(opts.borderColor, opts.accentVariant);

  ctx.save();

  // Pass 1: Wide soft ambient shadow
  if (elevated && shadowStrength > 0) {
    ctx.save();
    ctx.shadowColor = ui.shadowAmbient;
    ctx.shadowBlur = Math.round(48 * shadowStrength);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(22 * shadowStrength);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = opts.fill || ui.surface;
    ctx.fill();
    ctx.restore();

    // Pass 2: Tight contact shadow
    ctx.save();
    ctx.shadowColor = ui.shadowContact;
    ctx.shadowBlur = Math.round(14 * shadowStrength);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(5 * shadowStrength);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = opts.fill || ui.surface;
    ctx.fill();
    ctx.restore();
  }

  // Pass 3: Subtle surface gradient fill (#1C232E -> #10141C on dark)
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (opts.fill) {
    ctx.fillStyle = opts.fill;
  } else {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, opts.surfaceTop || ui.surfaceTop);
    grad.addColorStop(1, opts.surfaceBottom || ui.surfaceBottom);
    ctx.fillStyle = grad;
  }
  ctx.fill();

  // Pass 4: Crisp 1px top inner glass highlight + subtle vertical top sheen
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  const topSheen = ctx.createLinearGradient(x, y, x, y + 4);
  topSheen.addColorStop(0, ui.isLight ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.08)');
  topSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topSheen;
  ctx.fillRect(x, y, w, 4);

  // Razor-crisp 1px glass edge along top inner rim (V5.0.1: 0.14 dark highlight + gliding specular sheen)
  const rimGrad = ctx.createLinearGradient(x, y + 1, x + w, y + 1);
  if (ui.isLight) {
    rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
    rimGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.92)');
    rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0.25)');
  } else {
    const glide = 0.18 + (((_uiFrameTime * 0.22) % 1 + 1) % 1) * 0.64;
    rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
    rimGrad.addColorStop(Math.max(0.05, glide - 0.16), 'rgba(255, 255, 255, 0.14)');
    rimGrad.addColorStop(glide, 'rgba(255, 255, 255, 0.30)');
    rimGrad.addColorStop(Math.min(0.95, glide + 0.16), 'rgba(255, 255, 255, 0.14)');
    rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0.05)');
  }
  ctx.fillStyle = rimGrad;
  ctx.fillRect(x + 2, y + 1, Math.max(0, w - 4), 1);

  // Optional left editorial accent strip
  if (opts.accentBarColor) {
    const barW = opts.accentBarWidth ?? 5;
    if (accentVariant === 'amber' && !ui.isLight) {
      const barGrad = ctx.createLinearGradient(x, y, x, y + h);
      barGrad.addColorStop(0, '#FFD166');
      barGrad.addColorStop(0.5, '#FFBE42');
      barGrad.addColorStop(1, '#D97706');
      ctx.fillStyle = barGrad;
    } else if (accentVariant === 'danger' && !ui.isLight) {
      const barGrad = ctx.createLinearGradient(x, y, x, y + h);
      barGrad.addColorStop(0, '#FF6B6B');
      barGrad.addColorStop(0.5, '#EF4444');
      barGrad.addColorStop(1, '#DC2626');
      ctx.fillStyle = barGrad;
    } else {
      ctx.fillStyle = opts.accentBarColor;
    }
    ctx.fillRect(x, y, barW, h);
  }
  ctx.restore();

  // Pass 5: Luminous gradient border (amber/danger) OR silver-ice top-lit glass perimeter (V5.0.1)
  if (accentVariant) {
    drawAccentGradientBorder(ctx, x, y, w, h, r, accentVariant, {
      isLight: ui.isLight,
      borderWidth: opts.borderWidth ?? 2.0,
      glow: opts.glow !== false,
      glowBlur: opts.glowBlur ?? 18,
    });
  } else if (!ui.isLight && !opts.borderColor) {
    const iceGrad = ctx.createLinearGradient(x, y, x, y + h);
    iceGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    iceGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.11)');
    iceGrad.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
    ctx.beginPath();
    ctx.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, r);
    ctx.strokeStyle = iceGrad;
    ctx.lineWidth = opts.borderWidth ?? 1.55;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.strokeStyle = opts.borderColor || ui.border;
    ctx.lineWidth = opts.borderWidth ?? 1.35;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * 2. drawPhoneShell — Realistic modern titanium frameless smartphone with Dynamic Island,
 * status bar (time, signal, Wi-Fi, battery), soft screen glass reflection, and Home Indicator.
 * Returns inner screen layout coordinates for callers.
 */
export function drawPhoneShell(ctx, x, y, w, h, opts = {}) {
  const isLightScreen = Boolean(opts.lightScreen);
  const outerR = Math.round(w * 0.125);
  const bezel = Math.max(12, Math.round(w * 0.036));
  const screenX = x + bezel;
  const screenY = y + bezel;
  const screenW = w - bezel * 2;
  const screenH = h - bezel * 2;
  const screenR = Math.max(20, outerR - bezel + 4);
  const timeStr = opts.time || '21:42';
  const batteryPct = clamp01(opts.batteryPct ?? 0.68);

  ctx.save();

  // Physical side hardware buttons (silent/volume left, power right)
  ctx.fillStyle = '#2B313B';
  ctx.beginPath();
  ctx.roundRect(x - 4, y + h * 0.19, 5, h * 0.045, 2);
  ctx.roundRect(x - 4, y + h * 0.26, 5, h * 0.08, 2);
  ctx.roundRect(x - 4, y + h * 0.36, 5, h * 0.08, 2);
  ctx.roundRect(x + w - 1, y + h * 0.27, 5, h * 0.11, 2);
  ctx.fill();

  // Deep ambient shadow + metallic titanium chassis
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 56;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 26;
  const frameGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  frameGrad.addColorStop(0, '#363D47');
  frameGrad.addColorStop(0.28, '#1E232B');
  frameGrad.addColorStop(0.7, '#2A303A');
  frameGrad.addColorStop(1, '#161A20');
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, outerR);
  ctx.fillStyle = frameGrad;
  ctx.fill();
  ctx.restore();

  // Crisp metallic outer rim highlight
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, w - 2, h - 2, outerR);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner black glass bezel lip
  ctx.beginPath();
  ctx.roundRect(screenX - 3, screenY - 3, screenW + 6, screenH + 6, screenR + 2);
  ctx.fillStyle = '#06080B';
  ctx.fill();

  // Screen surface clipped
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(screenX, screenY, screenW, screenH, screenR);
  ctx.clip();

  const screenGrad = ctx.createLinearGradient(screenX, screenY, screenX, screenY + screenH);
  if (opts.wallpaper === 'lockscreen') {
    screenGrad.addColorStop(0, '#121926');
    screenGrad.addColorStop(0.5, '#0F141D');
    screenGrad.addColorStop(1, '#090C11');
  } else if (isLightScreen) {
    screenGrad.addColorStop(0, '#F7F8FA');
    screenGrad.addColorStop(1, '#EFF1F5');
  } else {
    screenGrad.addColorStop(0, '#0D1117');
    screenGrad.addColorStop(1, '#131922');
  }
  ctx.fillStyle = screenGrad;
  ctx.fillRect(screenX, screenY, screenW, screenH);

  // Subtle ambient wallpaper bloom for lockscreen feel
  if (opts.wallpaper === 'lockscreen') {
    const bloom = ctx.createRadialGradient(
      screenX + screenW * 0.5,
      screenY + screenH * 0.28,
      10,
      screenX + screenW * 0.5,
      screenY + screenH * 0.28,
      screenW * 0.72
    );
    bloom.addColorStop(0, 'rgba(59, 130, 246, 0.14)');
    bloom.addColorStop(0.6, 'rgba(217, 155, 38, 0.05)');
    bloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(screenX, screenY, screenW, screenH);
  }

  // Dynamic Island pill at top center
  const diW = Math.round(screenW * 0.30);
  const diH = Math.max(22, Math.round(screenW * 0.054));
  const diX = screenX + (screenW - diW) / 2;
  const diY = screenY + 12;
  ctx.beginPath();
  ctx.roundRect(diX, diY, diW, diH, diH / 2);
  ctx.fillStyle = '#030406';
  ctx.fill();
  // Subtle camera lens glint inside Dynamic Island
  ctx.beginPath();
  ctx.arc(diX + diW - diH * 0.62, diY + diH / 2, Math.max(3, diH * 0.2), 0, Math.PI * 2);
  ctx.fillStyle = '#182234';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(diX + diW - diH * 0.62 - 1, diY + diH / 2 - 1, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(96, 165, 250, 0.55)';
  ctx.fill();

  // Status Bar (time on left, signal + Wi-Fi + battery on right)
  const sbColor = isLightScreen ? '#14171A' : 'rgba(243, 244, 246, 0.9)';
  const sbY = diY + diH / 2 + 1;
  ctx.font = uiFont('body', Math.max(14, Math.round(screenW * 0.036)), 600);
  ctx.fillStyle = sbColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(timeStr, screenX + 26, sbY);

  // Battery icon (rightmost)
  const batW = 26;
  const batH = 13;
  const batX = screenX + screenW - 26 - batW;
  const batY = sbY - batH / 2;
  ctx.strokeStyle = sbColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(batX, batY, batW, batH, 3.5);
  ctx.stroke();
  ctx.fillStyle = sbColor;
  ctx.fillRect(batX + batW + 1.5, batY + 3.5, 2.2, batH - 7);
  ctx.beginPath();
  ctx.roundRect(batX + 2.2, batY + 2.2, Math.max(3, (batW - 4.4) * batteryPct), batH - 4.4, 1.8);
  ctx.fillStyle = batteryPct <= 0.2 ? UI_PALETTE.accents.danger : sbColor;
  ctx.fill();

  // Signal bars (left of battery)
  const sigBaseX = batX - 34;
  for (let b = 0; b < 4; b++) {
    const bh = 4 + b * 2.5;
    ctx.fillStyle = b < 3 ? sbColor : isLightScreen ? 'rgba(20,23,26,0.28)' : 'rgba(243,244,246,0.32)';
    ctx.beginPath();
    ctx.roundRect(sigBaseX + b * 5.2, sbY + 5 - bh, 3.2, bh, 1);
    ctx.fill();
  }

  // Subtle diagonal glass screen glare
  const glare = ctx.createLinearGradient(screenX, screenY, screenX + screenW * 0.75, screenY + screenH * 0.45);
  glare.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
  glare.addColorStop(0.5, 'rgba(255, 255, 255, 0.01)');
  glare.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glare;
  ctx.fillRect(screenX, screenY, screenW, screenH);

  // Bottom Home Indicator pill
  const hiW = Math.round(screenW * 0.34);
  ctx.fillStyle = isLightScreen ? 'rgba(20, 23, 26, 0.32)' : 'rgba(243, 244, 246, 0.34)';
  ctx.beginPath();
  ctx.roundRect(screenX + (screenW - hiW) / 2, screenY + screenH - 16, hiW, 5, 3);
  ctx.fill();

  ctx.restore(); // end screen clip
  ctx.restore();

  return {
    screenX,
    screenY,
    screenW,
    screenH,
    contentTop: diY + diH + 22,
    contentBottom: screenY + screenH - 32,
    screenRadius: screenR,
  };
}

function drawAppSquircleIcon(ctx, x, y, size, kind = 'sms', suspicious = false) {
  const r = Math.round(size * 0.24);
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x, y + size);
  if (suspicious || kind === 'alert') {
    grad.addColorStop(0, '#E05656');
    grad.addColorStop(1, '#B83333');
  } else if (kind === 'cargo') {
    grad.addColorStop(0, '#E0A432');
    grad.addColorStop(1, '#B47B17');
  } else if (kind === 'bank') {
    grad.addColorStop(0, '#3B82F6');
    grad.addColorStop(1, '#2259B8');
  } else if (kind === 'mail') {
    grad.addColorStop(0, '#4B8BF5');
    grad.addColorStop(1, '#2D63C4');
  } else if (kind === 'shield') {
    grad.addColorStop(0, '#4A9E79');
    grad.addColorStop(1, '#2E6F53');
  } else {
    // sms default (editorial muted sage — never neon green!)
    grad.addColorStop(0, '#459B75');
    grad.addColorStop(1, '#2D7254');
  }
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, r);
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp inner white icon glyph
  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2, size * 0.052);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'cargo') {
    const bw = size * 0.44;
    const bh = size * 0.38;
    ctx.strokeRect(cx - bw / 2, cy - bh / 2 + 2, bw, bh);
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2, cy - bh / 2 + 2);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx + bw / 2, cy - bh / 2 + 2);
    ctx.stroke();
  } else if (kind === 'bank') {
    const bw = size * 0.46;
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2, cy - size * 0.08);
    ctx.lineTo(cx, cy - size * 0.24);
    ctx.lineTo(cx + bw / 2, cy - size * 0.08);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - bw * 0.34, cy - size * 0.02);
    ctx.lineTo(cx - bw * 0.34, cy + size * 0.16);
    ctx.moveTo(cx, cy - size * 0.02);
    ctx.lineTo(cx, cy + size * 0.16);
    ctx.moveTo(cx + bw * 0.34, cy - size * 0.02);
    ctx.lineTo(cx + bw * 0.34, cy + size * 0.16);
    ctx.moveTo(cx - bw / 2, cy + size * 0.21);
    ctx.lineTo(cx + bw / 2, cy + size * 0.21);
    ctx.stroke();
  } else if (kind === 'alert') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.22);
    ctx.lineTo(cx + size * 0.23, cy + size * 0.19);
    ctx.lineTo(cx - size * 0.23, cy + size * 0.19);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.06);
    ctx.lineTo(cx, cy + size * 0.05);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + size * 0.125, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'mail') {
    const bw = size * 0.48;
    const bh = size * 0.34;
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2 + 2, cy - bh / 2 + 2);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx + bw / 2 - 2, cy - bh / 2 + 2);
    ctx.stroke();
  } else {
    // SMS speech bubble glyph
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1, size * 0.26, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.12, cy + size * 0.14);
    ctx.lineTo(cx - size * 0.24, cy + size * 0.25);
    ctx.lineTo(cx + size * 0.02, cy + size * 0.17);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 3. drawOSNotificationBanner — Realistic iOS/Android lock-screen notification card.
 * Returns { linkBounds } when opts.link is rendered.
 */
export function drawOSNotificationBanner(ctx, x, y, w, h, opts = {}) {
  const ui = getUiTheme(opts.theme ?? opts.isLight ?? false);
  const suspicious = Boolean(opts.suspicious);
  const iconSize = Math.min(58, Math.max(42, Math.round(h * 0.42)));

  drawElevatedSurface(ctx, x, y, w, h, {
    theme: ui.isLight,
    radius: opts.radius ?? 22,
    shadowStrength: opts.shadowStrength ?? (suspicious ? 1.15 : 0.75),
    surfaceTop: suspicious
      ? ui.isLight
        ? '#FFF9F9'
        : '#23191D'
      : ui.isLight
        ? 'rgba(255,255,255,0.96)'
        : '#1E242D',
    surfaceBottom: suspicious
      ? ui.isLight
        ? '#FFF2F2'
        : '#191418'
      : ui.isLight
        ? 'rgba(248,246,241,0.96)'
        : '#171C24',
    borderColor: suspicious ? ui.dangerBorder : ui.borderStrong,
    borderWidth: suspicious ? 1.6 : 1.1,
    accentBarColor: suspicious ? ui.danger : null,
    accentBarWidth: 5,
  });

  const padX = 22;
  const iconX = x + padX + (suspicious ? 4 : 0);
  const iconY = y + Math.round((h - iconSize) / 2);
  drawAppSquircleIcon(ctx, iconX, iconY, iconSize, opts.iconKind || 'sms', suspicious);

  const tx = iconX + iconSize + 18;
  const tw = x + w - tx - 22;

  ctx.save();
  // Row 1: App/Sender name + right timestamp
  const appName = String(opts.appName || opts.sender || 'MESAJLAR').trim();
  const timeAgo = String(opts.timeAgo || 'şimdi').trim();
  ctx.font = uiFont('body', 17, 600);
  ctx.fillStyle = suspicious ? ui.danger : ui.muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(appName, tx, y + 28);

  ctx.font = uiFont('body', 16, 500);
  ctx.fillStyle = ui.muted;
  ctx.textAlign = 'right';
  ctx.fillText(timeAgo, x + w - 22, y + 28);

  // Row 2: Bold notification title
  const title = String(opts.title || '').trim();
  const titleFs = opts.titleSize ?? (w > 640 ? 25 : 21);
  let curY = y + 58;
  if (title) {
    ctx.font = uiFont('body', titleFs, 700);
    ctx.fillStyle = ui.text;
    ctx.textAlign = 'left';
    const tLines = wrapUiText(ctx, title, tw, 1);
    ctx.fillText(tLines[0] || title, tx, curY);
    curY += Math.round(titleFs * 1.28);
  }

  // Row 3: Body copy
  const body = String(opts.body || '').trim();
  if (body) {
    const bodyFs = opts.bodySize ?? (w > 640 ? 20 : 17);
    ctx.font = uiFont('body', bodyFs, 400);
    ctx.fillStyle = ui.isLight ? '#374151' : '#C5CCD6';
    ctx.textAlign = 'left';
    const maxBodyLines = opts.link ? 1 : 2;
    const bLines = wrapUiText(ctx, body, tw, maxBodyLines);
    bLines.forEach((ln) => {
      ctx.fillText(ln, tx, curY);
      curY += Math.round(bodyFs * 1.32);
    });
  }

  // Optional clickable URL pill at bottom
  let linkBounds = null;
  if (opts.link) {
    const linkStr = String(opts.link).trim();
    const linkFs = opts.linkSize ?? 17;
    ctx.font = uiFont('mono', linkFs, 500);
    const lw = Math.min(tw, ctx.measureText(linkStr).width + 20);
    const lh = 30;
    const ly = Math.min(y + h - lh - 12, curY - 10);
    ctx.fillStyle = suspicious ? ui.dangerSoft : ui.iosBlueSoft;
    ctx.beginPath();
    ctx.roundRect(tx, ly, lw, lh, 8);
    ctx.fill();

    ctx.fillStyle = suspicious ? '#FF8A8A' : ui.iosBlue;
    if (ui.isLight && suspicious) ctx.fillStyle = ui.danger;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(linkStr, tx + 10, ly + lh / 2);

    // Subtle underline
    const textW = Math.min(lw - 20, ctx.measureText(linkStr).width);
    ctx.strokeStyle = suspicious ? (ui.isLight ? ui.danger : '#FF8A8A') : ui.iosBlue;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tx + 10, ly + lh / 2 + 9);
    ctx.lineTo(tx + 10 + textW, ly + lh / 2 + 9);
    ctx.stroke();

    linkBounds = { x: tx, y: ly, w: lw, h: lh, rightX: tx + lw, cy: ly + lh / 2 };
  }

  ctx.restore();
  return { linkBounds };
}

/**
 * 4. drawSMSBubble — Realistic Messages app chat bubble with optional underlined URL & timestamp.
 * Returns { height, linkBounds }.
 */
export function drawSMSBubble(ctx, x, y, w, text, opts = {}) {
  const ui = getUiTheme(opts.theme ?? opts.isLight ?? false);
  const outgoing = Boolean(opts.outgoing);
  const suspicious = Boolean(opts.suspicious);
  const fs = opts.fontSize ?? 20;
  const padX = 20;
  const padY = 15;
  const innerW = w - padX * 2 - (suspicious ? 6 : 0);

  ctx.save();
  ctx.font = uiFont('body', fs, opts.bold ? 600 : 400);
  const lines = wrapUiText(ctx, text, innerW, opts.maxLines ?? 4);
  const lineH = Math.round(fs * 1.38);
  const hasSender = Boolean(opts.senderTag);
  const hasLink = Boolean(opts.link);
  const hasTime = Boolean(opts.time);
  const h =
    padY * 2 +
    (hasSender ? 24 : 0) +
    lines.length * lineH +
    (hasLink ? 40 : 0) +
    (hasTime ? 16 : 0);

  const radii = outgoing ? [20, 20, 6, 20] : [20, 20, 20, 6];
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radii);
  if (outgoing) {
    ctx.fillStyle = ui.iosBlue;
  } else if (suspicious) {
    ctx.fillStyle = ui.isLight ? '#FEF2F2' : '#23181C';
  } else {
    ctx.fillStyle = ui.bubbleIn;
  }
  ctx.fill();

  if (suspicious) {
    ctx.strokeStyle = ui.dangerBorder;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radii);
    ctx.clip();
    ctx.fillStyle = ui.danger;
    ctx.fillRect(x, y, 5, h);
    ctx.restore();
  }

  let curY = y + padY;
  const textX = x + padX + (suspicious ? 6 : 0);

  if (hasSender) {
    ctx.font = uiFont('mono', 13, 600);
    ctx.fillStyle = suspicious ? ui.danger : ui.amber;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(opts.senderTag), textX, curY);
    curY += 24;
  }

  ctx.font = uiFont('body', fs, opts.bold ? 600 : 400);
  ctx.fillStyle = outgoing ? '#FFFFFF' : ui.bubbleInText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((ln) => {
    ctx.fillText(ln, textX, curY);
    curY += lineH;
  });

  let linkBounds = null;
  if (hasLink) {
    const linkStr = String(opts.link);
    const lFs = Math.max(15, fs - 2);
    ctx.font = uiFont('mono', lFs, 500);
    const lTextW = Math.min(innerW - 18, ctx.measureText(linkStr).width);
    const pillW = Math.min(innerW, lTextW + 22);
    const pillH = 34;
    const pillY = curY + 4;
    ctx.fillStyle = ui.iosBlueSoft;
    ctx.beginPath();
    ctx.roundRect(textX, pillY, pillW, pillH, 9);
    ctx.fill();

    ctx.fillStyle = '#60A5FA';
    if (ui.isLight) ctx.fillStyle = '#2563EB';
    ctx.textBaseline = 'middle';
    ctx.fillText(linkStr, textX + 11, pillY + pillH / 2);

    ctx.strokeStyle = ui.isLight ? '#2563EB' : '#60A5FA';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(textX + 11, pillY + pillH / 2 + 9);
    ctx.lineTo(textX + 11 + lTextW, pillY + pillH / 2 + 9);
    ctx.stroke();

    linkBounds = { x: textX, y: pillY, w: pillW, h: pillH, rightX: textX + pillW, cy: pillY + pillH / 2 };
    curY += 40;
  }

  if (hasTime) {
    ctx.font = uiFont('mono', 13, 500);
    ctx.fillStyle = outgoing ? 'rgba(255,255,255,0.72)' : ui.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(String(opts.time), x + w - 16, y + h - 10);
  }

  ctx.restore();
  return { height: h, linkBounds };
}

/**
 * 5. drawBrowserWindow — Modern macOS browser or dark terminal window with top chrome,
 * subtle window controls, URL bar (SSL lock or danger indicator), and crisp elevated shadow.
 * Returns { contentX, contentY, contentW, contentH, urlBarBounds }.
 */
export function drawBrowserWindow(ctx, x, y, w, h, opts = {}) {
  const isTerminal = opts.mode === 'terminal';
  const ui = getUiTheme(isTerminal ? false : (opts.theme ?? opts.isLight ?? false));
  const r = opts.radius ?? 20;
  const barH = opts.barHeight ?? (isTerminal ? 46 : 56);

  drawElevatedSurface(ctx, x, y, w, h, {
    theme: ui.isLight,
    radius: r,
    shadowStrength: opts.shadowStrength ?? 1.05,
    surfaceTop: isTerminal ? '#0E1218' : ui.surfaceTop,
    surfaceBottom: isTerminal ? '#0A0D12' : ui.surfaceBottom,
    borderColor: opts.borderColor || ui.borderStrong,
  });

  ctx.save();
  // Clip top window bar
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();

  ctx.fillStyle = isTerminal ? '#161B23' : ui.chromeBar;
  ctx.fillRect(x, y, w, barH);

  // Subtle bottom divider under chrome bar
  ctx.fillStyle = ui.border;
  ctx.fillRect(x, y + barH - 1, w, 1);

  // 3 muted editorial macOS window dots (never overly saturated neon)
  const dotColors = ['#C85A5A', '#C99A45', '#5C7285'];
  const dotY = y + barH / 2;
  dotColors.forEach((col, i) => {
    ctx.beginPath();
    ctx.arc(x + 24 + i * 20, dotY, 6, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });

  let urlBarBounds = null;
  if (isTerminal) {
    ctx.font = uiFont('mono', 16, 500);
    ctx.fillStyle = ui.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.title || 'operator@panel — live'), x + w / 2, dotY);
  } else {
    // Recessed realistic URL bar
    const urlX = x + 98;
    const urlW = Math.max(180, w - 140);
    const urlH = 34;
    const urlY = y + (barH - urlH) / 2;
    ctx.beginPath();
    ctx.roundRect(urlX, urlY, urlW, urlH, 10);
    ctx.fillStyle = ui.chromeInput;
    ctx.fill();
    ctx.strokeStyle = opts.suspiciousUrl ? ui.dangerBorder : ui.border;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Lock or Warning icon on left of URL
    const iconCx = urlX + 20;
    const iconCy = urlY + urlH / 2;
    ctx.strokeStyle = opts.suspiciousUrl ? ui.danger : ui.sage;
    ctx.lineWidth = 1.6;
    if (opts.suspiciousUrl) {
      ctx.beginPath();
      ctx.moveTo(iconCx, iconCy - 6);
      ctx.lineTo(iconCx + 6.5, iconCy + 5.5);
      ctx.lineTo(iconCx - 6.5, iconCy + 5.5);
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.strokeRect(iconCx - 4.5, iconCy - 1, 9, 7);
      ctx.beginPath();
      ctx.arc(iconCx, iconCy - 1, 3.2, Math.PI, 0);
      ctx.stroke();
    }

    const urlStr = String(opts.url || '').trim();
    if (urlStr) {
      ctx.font = uiFont('mono', 16, 500);
      ctx.fillStyle = opts.suspiciousUrl ? ui.danger : ui.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(urlStr.slice(0, 62), urlX + 36, iconCy + 0.5);
    }

    urlBarBounds = { x: urlX, y: urlY, w: urlW, h: urlH };
  }

  ctx.restore();

  return {
    contentX: x,
    contentY: y + barH,
    contentW: w,
    contentH: h - barH,
    urlBarBounds,
  };
}

/**
 * 6. drawStatusPill — Minimal editorial UI status indicator pill.
 * Returns { width, height }.
 */
export function drawStatusPill(ctx, x, y, text, opts = {}) {
  const ui = getUiTheme(opts.theme ?? opts.isLight ?? false);
  const variant = opts.variant || 'neutral';
  const fs = opts.fontSize ?? 16;
  const label = String(text || '').trim();
  const hasDot = opts.dot !== false;

  const palette = {
    danger: { bg: ui.dangerSoft, border: ui.dangerBorder, fg: ui.danger },
    amber: { bg: ui.amberSoft, border: ui.amberBorder, fg: ui.amber },
    blue: { bg: ui.iosBlueSoft, border: ui.iosBlueBorder, fg: ui.iosBlue },
    sage: { bg: ui.sageSoft, border: ui.sageBorder, fg: ui.sage },
    neutral: { bg: ui.subtle, border: ui.borderStrong, fg: ui.muted },
  }[variant] || { bg: ui.subtle, border: ui.borderStrong, fg: ui.muted };

  ctx.save();
  ctx.font = uiFont('mono', fs, 600);
  const tw = ctx.measureText(label).width;
  const padX = opts.padX ?? 16;
  const dotSpace = hasDot ? 16 : 0;
  const pw = tw + padX * 2 + dotSpace;
  const ph = opts.height ?? Math.round(fs * 2.05);
  const align = opts.align || 'left';
  const px = align === 'center' ? x - pw / 2 : align === 'right' ? x - pw : x;
  const py = y - ph / 2;

  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, ph / 2);
  ctx.fillStyle = palette.bg;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (hasDot) {
    const pulse = opts.pulseT !== undefined ? 0.65 + 0.35 * Math.sin(opts.pulseT * 5.2) : 1;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.arc(px + padX + 4, y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = palette.fg;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = palette.fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + padX + dotSpace, y + 0.5);
  ctx.restore();

  return { width: pw, height: ph };
}

/**
 * 7. drawToggleSwitch — Realistic animated iOS toggle switch (onProgress: 0 = OFF, 1 = ON).
 */
export function drawToggleSwitch(ctx, x, y, w, h, onProgress, opts = {}) {
  const p = clamp01(onProgress);
  const ui = getUiTheme(opts.theme ?? opts.isLight ?? false);
  const r = h / 2;

  // Interpolate track color smoothly between OFF (slate/danger) and ON (muted editorial sage)
  const offRgb = opts.offDanger ? [120, 44, 48] : ui.isLight ? [185, 192, 204] : [58, 67, 80];
  const onRgb = [61, 143, 107]; // editorial muted sage #3D8F6B (zero neon green!)
  const rr = Math.round(offRgb[0] + (onRgb[0] - offRgb[0]) * p);
  const gg = Math.round(offRgb[1] + (onRgb[1] - offRgb[1]) * p);
  const bb = Math.round(offRgb[2] + (onRgb[2] - offRgb[2]) * p);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
  ctx.fill();

  // Inner track border
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Elevated circular white thumb
  const pad = Math.max(4, Math.round(h * 0.08));
  const thumbR = (h - pad * 2) / 2;
  const thumbCx = x + pad + thumbR + (w - pad * 2 - thumbR * 2) * p;
  const thumbCy = y + h / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(thumbCx, thumbCy, thumbR, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * 8. drawSegmentedBar — Modern horizontal segmented battery/attention bar (NO Excel neon green).
 */
export function drawSegmentedBar(ctx, x, y, w, h, level01, opts = {}) {
  const ui = getUiTheme(opts.theme ?? opts.isLight ?? false);
  const segments = Math.max(4, Math.min(20, opts.segments ?? 12));
  const gap = opts.gap ?? 10;
  const segW = (w - gap * (segments - 1)) / segments;
  const activeFloat = clamp01(level01) * segments;

  const fillCol =
    level01 <= 0.34 ? ui.danger : level01 <= 0.62 ? ui.amber : ui.sage;

  ctx.save();
  for (let i = 0; i < segments; i++) {
    const sx = x + i * (segW + gap);
    const fillFrac = clamp01(activeFloat - i);

    ctx.beginPath();
    ctx.roundRect(sx, y, segW, h, 8);
    ctx.fillStyle = ui.isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.08)';
    ctx.fill();

    if (fillFrac > 0.02) {
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.75 * fillFrac;
      ctx.beginPath();
      ctx.roundRect(sx, y, segW, h, 8);
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}
